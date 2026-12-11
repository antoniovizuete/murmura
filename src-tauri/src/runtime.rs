//! Detects and installs the Python runtime (uv → Python → venv → TTS engine) and launches the server.
//! Everything lives under the app data dir so it never touches the user's shell config or system Python.
//! Engine: mlx-audio on macOS (Apple Silicon only); elsewhere (Windows) the official qwen-tts package
//! behind `server/murmura_server.py`, which speaks the same HTTP API.

use std::{
    fs,
    io::{BufRead, BufReader, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    thread,
    time::Duration,
};

use serde::Serialize;

pub const PYTHON_VERSION: &str = "3.12";
const MLX: bool = cfg!(target_os = "macos");
const SUPPORTED: bool = !MLX || cfg!(target_arch = "aarch64");
const ENGINE: &str = if MLX { "mlx-audio" } else { "qwen-tts" };
const PACKAGES: &[&str] = if MLX { &["mlx-audio[tts,server]"] } else { &["qwen-tts", "fastapi", "uvicorn", "soundfile"] };
/// Prints the engine version and, for qwen-tts, the device it will run on.
const CHECK: &str = if MLX {
    "import fastapi, uvicorn, mlx_audio; from importlib.metadata import version; print(version('mlx-audio'))"
} else {
    "import fastapi, uvicorn, soundfile, torch; from importlib.metadata import version; print(version('qwen-tts')); \
     print(torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'cpu')"
};
const SERVER_SCRIPT: &str = include_str!("../server/murmura_server.py");
/// Part of the server's command line, to tell it apart from other servers on the port.
const SERVER_MARKER: &str = if MLX { "mlx_audio.server" } else { "murmura_server.py" };
const EXE: &str = std::env::consts::EXE_SUFFIX;

pub struct Paths {
    pub root: PathBuf,
}

impl Paths {
    fn bin_dir(&self) -> PathBuf {
        self.root.join("bin")
    }
    fn venv(&self) -> PathBuf {
        self.root.join("venv")
    }
    fn python(&self) -> PathBuf {
        if cfg!(windows) {
            self.venv().join("Scripts/python.exe")
        } else {
            self.venv().join("bin/python")
        }
    }
    /// Shared by the app-started server and any server launched by hand with `| tee -a`.
    pub fn server_log(&self) -> PathBuf {
        self.root.join("logs/server.log")
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// Apple Silicon on macOS; always true elsewhere (qwen-tts falls back to the CPU).
    pub supported: bool,
    pub engine: &'static str,
    pub uv: Option<String>,
    pub python: Option<String>,
    pub engine_version: Option<String>,
    /// qwen-tts only: the CUDA GPU name, or "cpu".
    pub device: Option<String>,
}

/// GUI apps don't inherit the shell PATH, so look in the usual install locations explicitly.
fn find_uv(paths: &Paths, home: Option<&Path>) -> Option<PathBuf> {
    let uv = format!("uv{EXE}");
    let mut candidates = vec![paths.bin_dir().join(&uv)];
    if let Some(h) = home {
        candidates.extend([h.join(".local/bin").join(&uv), h.join(".cargo/bin").join(&uv)]);
    }
    candidates.extend(["/opt/homebrew/bin/uv".into(), "/usr/local/bin/uv".into()]);
    candidates.into_iter().find(|p| p.is_file())
}

fn home() -> Option<PathBuf> {
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
}

/// `Command` that doesn't flash a console window on Windows.
fn command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd
}

fn stdout_of(cmd: &mut Command) -> Option<String> {
    let out = cmd.output().ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).trim().to_string())
}

pub fn status(paths: &Paths) -> Status {
    let py = paths.python();
    let python = py.is_file().then(|| stdout_of(command(&py).arg("--version"))).flatten();
    let check = python.as_ref().and_then(|_| stdout_of(command(&py).args(["-c", CHECK])));
    let mut lines = check.as_deref().unwrap_or_default().lines().map(str::to_owned);
    Status {
        supported: SUPPORTED,
        engine: ENGINE,
        uv: find_uv(paths, home().as_deref()).map(|p| p.display().to_string()),
        python,
        engine_version: lines.next(),
        device: lines.next(),
    }
}

fn pipe<F: Fn(String)>(reader: impl Read, on_line: &F) {
    for line in BufReader::new(reader).lines().map_while(Result::ok) {
        on_line(line);
    }
}

/// Runs to completion, forwarding stdout and stderr line by line.
fn run_logged<F: Fn(String) + Sync>(cmd: &mut Command, on_line: &F) -> Result<(), String> {
    let program = cmd.get_program().to_string_lossy().into_owned();
    let mut child = cmd
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("No se pudo ejecutar {program}: {e}"))?;
    let (out, err) = (child.stdout.take(), child.stderr.take());
    thread::scope(|s| {
        if let Some(out) = out {
            s.spawn(|| pipe(out, on_line));
        }
        if let Some(err) = err {
            pipe(err, on_line);
        }
    });
    let status = child.wait().map_err(|e| e.to_string())?;
    status.success().then_some(()).ok_or_else(|| format!("{program} terminó con {status}"))
}

fn uv_command(uv: &Path, paths: &Paths) -> Command {
    let mut cmd = command(uv);
    // Native TLS = system keychain, so corporate TLS proxies work.
    cmd.env("UV_NATIVE_TLS", "1").env("UV_PYTHON_INSTALL_DIR", paths.root.join("python"));
    cmd
}

/// Idempotent: installs whatever is missing and upgrades the engine.
pub fn install<F: Fn(String) + Sync>(paths: &Paths, log: F) -> Result<(), String> {
    if !SUPPORTED {
        return Err("mlx-audio necesita un Mac con Apple Silicon".into());
    }
    fs::create_dir_all(&paths.root).map_err(|e| e.to_string())?;

    let uv = match find_uv(paths, home().as_deref()) {
        Some(uv) => uv,
        None => {
            log("Instalando uv…".into());
            // UV_UNMANAGED_INSTALL: install into our dir without touching shell profiles.
            let mut installer = if cfg!(windows) {
                let mut c = command("powershell");
                c.args(["-NoProfile", "-ExecutionPolicy", "ByPass", "-Command", "irm https://astral.sh/uv/install.ps1 | iex"]);
                c
            } else {
                let mut c = command("/bin/sh");
                c.args(["-c", "/usr/bin/curl -LsSf https://astral.sh/uv/install.sh | /bin/sh"]);
                c
            };
            run_logged(installer.env("UV_UNMANAGED_INSTALL", paths.bin_dir()), &log)?;
            find_uv(paths, None).ok_or("uv no quedó instalado")?
        }
    };
    log(format!("uv: {}", uv.display()));

    if !paths.python().is_file() {
        log(format!("Creando entorno con Python {PYTHON_VERSION}…"));
        run_logged(uv_command(&uv, paths).args(["venv", "--python", PYTHON_VERSION]).arg(paths.venv()), &log)?;
    }

    log(format!("Instalando {}…", PACKAGES.join(", ")));
    let mut pip = uv_command(&uv, paths);
    pip.args(["pip", "install", "--upgrade", "--python"]).arg(paths.python());
    if !MLX {
        // uv picks the PyTorch build for the installed NVIDIA driver (CUDA), or the CPU one without it.
        pip.args(["--torch-backend", "auto"]);
    }
    run_logged(pip.args(PACKAGES), &log)?;
    log("Instalación completada.".into());
    Ok(())
}

/// Starts the engine's server on localhost; output is forwarded line by line from background threads.
pub fn spawn_server<F: Fn(String) + Send + Sync + Clone + 'static>(
    paths: &Paths,
    port: u16,
    on_line: F,
) -> Result<Child, String> {
    let mut cmd = command(paths.python());
    if MLX {
        cmd.args(["-m", "mlx_audio.server"]);
    } else {
        // Rewritten on every start so app updates ship server changes.
        let script = paths.root.join(SERVER_MARKER);
        fs::write(&script, SERVER_SCRIPT).map_err(|e| e.to_string())?;
        cmd.arg(script);
    }
    let mut child = cmd
        .args(["--host", "127.0.0.1", "--port", &port.to_string()])
        // Apps launched from Finder have cwd "/" (read-only); the server writes a relative `logs/` dir.
        .current_dir(&paths.root)
        .env("PYTHONUNBUFFERED", "1")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("No se pudo arrancar el servidor: {e}"))?;
    let readers: [Option<Box<dyn Read + Send>>; 2] = [
        child.stdout.take().map(|s| Box::new(s) as Box<dyn Read + Send>),
        child.stderr.take().map(|s| Box::new(s) as Box<dyn Read + Send>),
    ];
    for reader in readers.into_iter().flatten() {
        let f = on_line.clone();
        thread::spawn(move || pipe(reader, &f));
    }
    Ok(child)
}

/// Reads complete lines appended to `path` since `pos`; restarts from 0 if the file shrank (truncated).
fn read_new_lines(path: &Path, pos: &mut u64, partial: &mut Vec<u8>) -> Vec<String> {
    let Ok(mut f) = fs::File::open(path) else { return vec![] };
    let len = f.metadata().map(|m| m.len()).unwrap_or(0);
    if len < *pos {
        *pos = 0;
        partial.clear();
    }
    if len == *pos || f.seek(SeekFrom::Start(*pos)).is_err() {
        return vec![];
    }
    let mut buf = Vec::new();
    let Ok(n) = f.read_to_end(&mut buf) else { return vec![] };
    *pos += n as u64;
    partial.extend_from_slice(&buf);
    let Some(last_nl) = partial.iter().rposition(|&b| b == b'\n') else { return vec![] };
    let rest = partial.split_off(last_nl + 1);
    let lines = String::from_utf8_lossy(partial).lines().map(str::to_owned).collect();
    *partial = rest;
    lines
}

/// Follows the server log from its current end, forever, so the app sees servers it didn't start too.
pub fn follow_log<F: Fn(String)>(path: &Path, on_line: F) {
    let mut pos = fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    let mut partial = Vec::new();
    loop {
        thread::sleep(Duration::from_millis(500));
        read_new_lines(path, &mut pos, &mut partial).into_iter().for_each(&on_line);
    }
}

/// PIDs listening on `port` whose command line mentions `marker`, so we never kill another app's server.
fn listening_pids(port: u16, marker: &str) -> Vec<u32> {
    if cfg!(windows) {
        let script = format!(
            "Get-NetTCPConnection -State Listen -LocalPort {port} -ErrorAction SilentlyContinue | \
             ForEach-Object {{ Get-CimInstance Win32_Process -Filter \"ProcessId=$($_.OwningProcess)\" }} | \
             Where-Object {{ $_.CommandLine -like '*{marker}*' }} | ForEach-Object {{ $_.ProcessId }} | Sort-Object -Unique"
        );
        let out = stdout_of(command("powershell").args(["-NoProfile", "-Command", &script]));
        return out.unwrap_or_default().lines().filter_map(|l| l.trim().parse().ok()).collect();
    }
    let Some(out) = stdout_of(command("/usr/sbin/lsof").args(["-nP", "-t", &format!("-iTCP:{port}"), "-sTCP:LISTEN"]))
    else {
        return vec![]; // lsof exits 1 when nothing listens
    };
    out.lines()
        .filter_map(|l| l.trim().parse().ok())
        .filter(|pid: &u32| {
            stdout_of(command("/bin/ps").args(["-o", "command=", "-p", &pid.to_string()]))
                .is_some_and(|cmd| cmd.contains(marker))
        })
        .collect()
}

/// Windows has no SIGTERM for console processes: both signals end the whole process tree at once.
fn signal(pid: u32, sig: &str) {
    let pid = pid.to_string();
    let _ = if cfg!(windows) {
        command("taskkill").args(["/PID", &pid, "/T", "/F"]).status()
    } else {
        command("/bin/kill").args([sig, &pid]).status()
    };
}

/// Stops a server the app started. On Windows the venv's python.exe is a launcher with the real
/// interpreter as a child, so the whole tree goes.
pub fn kill_child(child: &mut Child) {
    if cfg!(windows) {
        signal(child.id(), "-KILL");
    }
    let _ = child.kill();
    let _ = child.wait();
}

/// Kills whatever engine server listens on `port`, even one the app didn't start (an orphan from a
/// crash, or one launched by hand): SIGTERM, then SIGKILL after 5 s. Returns how many were stopped.
pub fn kill_server(port: u16) -> Result<usize, String> {
    kill_listening(port, SERVER_MARKER, Duration::from_secs(5))
}

fn kill_listening(port: u16, marker: &str, grace: Duration) -> Result<usize, String> {
    let pids = listening_pids(port, marker);
    pids.iter().for_each(|&pid| signal(pid, "-TERM"));
    let deadline = std::time::Instant::now() + grace;
    while !listening_pids(port, marker).is_empty() {
        if std::time::Instant::now() >= deadline {
            pids.iter().for_each(|&pid| signal(pid, "-KILL"));
            thread::sleep(Duration::from_millis(300));
            if !listening_pids(port, marker).is_empty() {
                return Err(format!("No se pudo detener el servidor del puerto {port}"));
            }
            break;
        }
        thread::sleep(Duration::from_millis(100));
    }
    Ok(pids.len())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    fn tmp(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("voiceclone-rt-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn find_uv_prefers_app_bin_then_home() {
        let root = tmp("uv");
        let home = root.join("home");
        let paths = Paths { root: root.join("app") };
        let uv = format!("uv{EXE}");
        let home_uv = home.join(".local/bin").join(&uv);
        fs::create_dir_all(home_uv.parent().unwrap()).unwrap();
        fs::write(&home_uv, "").unwrap();
        assert_eq!(find_uv(&paths, Some(&home)), Some(home_uv));

        fs::create_dir_all(paths.bin_dir()).unwrap();
        fs::write(paths.bin_dir().join(&uv), "").unwrap();
        assert_eq!(find_uv(&paths, Some(&home)), Some(paths.bin_dir().join(&uv)));
    }

    #[cfg(unix)]
    #[test]
    fn run_logged_forwards_both_streams_and_reports_failure() {
        let lines = Mutex::new(Vec::new());
        let log = |l: String| lines.lock().unwrap().push(l);
        let err = run_logged(Command::new("/bin/sh").args(["-c", "echo out; echo err >&2; exit 3"]), &log).unwrap_err();
        assert!(err.contains("exit status: 3"), "{err}");
        let mut got = lines.into_inner().unwrap();
        got.sort();
        assert_eq!(got, ["err", "out"]);
    }

    #[cfg(unix)]
    #[test]
    fn server_runs_in_app_data_dir() {
        use std::os::unix::fs::PermissionsExt;
        let root = tmp("cwd");
        let paths = Paths { root: root.clone() };
        let python = paths.python();
        fs::create_dir_all(python.parent().unwrap()).unwrap();
        fs::write(&python, "#!/bin/sh\npwd -P\n").unwrap();
        fs::set_permissions(&python, fs::Permissions::from_mode(0o755)).unwrap();

        let (tx, rx) = std::sync::mpsc::channel();
        let mut child = spawn_server(&paths, 1, move |l| {
            let _ = tx.send(l);
        })
        .unwrap();
        child.wait().unwrap();
        let line = rx.recv_timeout(std::time::Duration::from_secs(5)).unwrap();
        assert_eq!(PathBuf::from(line), root.canonicalize().unwrap());
    }

    #[test]
    fn read_new_lines_handles_partial_lines_and_truncation() {
        let path = tmp("follow").join("server.log");
        let (mut pos, mut partial) = (0, Vec::new());
        assert!(read_new_lines(&path, &mut pos, &mut partial).is_empty());
        fs::write(&path, "a\nb").unwrap();
        assert_eq!(read_new_lines(&path, &mut pos, &mut partial), ["a"]);
        fs::write(&path, "a\nbc\n").unwrap();
        assert_eq!(read_new_lines(&path, &mut pos, &mut partial), ["bc"]);
        fs::write(&path, "new\n").unwrap();
        assert_eq!(read_new_lines(&path, &mut pos, &mut partial), ["new"]);
    }

    #[test]
    fn status_without_venv_reports_missing_python() {
        let s = status(&Paths { root: tmp("status") });
        assert_eq!((s.python, s.engine_version, s.device), (None, None, None));
    }

    #[cfg(unix)]
    /// A python listener whose argv carries `tag`, on a free port.
    fn listener(tag: &str) -> (Child, u16) {
        let port = std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
        let code = format!("import socket,time;s=socket.socket();s.bind(('127.0.0.1',{port}));s.listen();time.sleep(60)");
        let child = Command::new("python3").args(["-c", &code, tag]).spawn().unwrap();
        for _ in 0..50 {
            if std::net::TcpStream::connect(("127.0.0.1", port)).is_ok() {
                break;
            }
            thread::sleep(Duration::from_millis(100));
        }
        (child, port)
    }

    #[cfg(unix)]
    #[test]
    fn kill_listening_only_kills_matching_servers() {
        let (mut other, other_port) = listener("someone-else");
        assert_eq!(kill_listening(other_port, "murmura-test-server", Duration::from_secs(2)).unwrap(), 0);
        assert!(matches!(other.try_wait(), Ok(None)), "foreign server must survive");
        let _ = other.kill();

        let (mut ours, port) = listener("murmura-test-server");
        assert_eq!(kill_listening(port, "murmura-test-server", Duration::from_secs(2)).unwrap(), 1);
        let _ = ours.wait();
        assert!(std::net::TcpStream::connect(("127.0.0.1", port)).is_err());
        assert_eq!(kill_listening(port, "murmura-test-server", Duration::from_secs(2)).unwrap(), 0);
    }
}
