mod favorites;
mod generations;
mod projects;
mod references;
mod runtime;

use std::{
    fs,
    io::Write,
    path::PathBuf,
    process::Child,
    sync::{Arc, Mutex, MutexGuard},
    thread,
};

use references::Reference;
use rusqlite::Connection;
use generations::{ExportItem, Generation};
use projects::{Project, Segment, SegmentInput};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Emitter, Manager, RunEvent, State,
};

struct Db(Mutex<Connection>);
struct Server(Mutex<Option<Child>>);

fn lock<'a, T>(m: &'a Mutex<T>) -> Result<MutexGuard<'a, T>, String> {
    m.lock().map_err(|e| e.to_string())
}

fn runtime_paths(app: &AppHandle) -> Result<runtime::Paths, String> {
    Ok(runtime::Paths { root: app.path().app_data_dir().map_err(|e| e.to_string())? })
}

#[tauri::command]
fn list_references(db: State<Db>) -> Result<Vec<Reference>, String> {
    references::list(&*lock(&db.0)?)
}

#[tauri::command]
fn add_reference(db: State<Db>, name: String, ref_text: String, source_path: PathBuf) -> Result<Reference, String> {
    references::add(&*lock(&db.0)?, &name, &ref_text, &source_path)
}

#[tauri::command]
fn update_reference(
    db: State<Db>,
    id: i64,
    name: String,
    ref_text: String,
    source_path: Option<PathBuf>,
) -> Result<Reference, String> {
    references::update(&*lock(&db.0)?, id, &name, &ref_text, source_path.as_deref())
}

#[tauri::command]
fn reference_audio(db: State<Db>, id: i64) -> Result<Response, String> {
    Ok(Response::new(references::audio(&*lock(&db.0)?, id)?))
}

/// Raw WAV body; the reference id travels in the `reference-id` header.
#[tauri::command]
fn replace_reference_audio(db: State<Db>, request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err("Se esperaba el audio como binario".into());
    };
    let id = header_id(&request, "reference-id")?;
    references::replace_audio(&*lock(&db.0)?, id, body)
}

fn header_id(request: &Request<'_>, name: &str) -> Result<i64, String> {
    request
        .headers()
        .get(name)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .ok_or_else(|| format!("Falta la cabecera {name}"))
}

#[tauri::command]
fn list_favorite_seeds(db: State<Db>) -> Result<Vec<favorites::FavoriteSeed>, String> {
    favorites::list(&*lock(&db.0)?)
}

#[tauri::command]
fn add_favorite_seed(
    db: State<Db>,
    voice: String,
    seed: String,
    label: String,
    generation_id: Option<i64>,
) -> Result<(), String> {
    favorites::add(&*lock(&db.0)?, &voice, &seed, &label, generation_id)
}

#[tauri::command]
fn rename_favorite_seed(db: State<Db>, id: i64, label: String) -> Result<(), String> {
    favorites::rename(&*lock(&db.0)?, id, &label)
}

#[tauri::command]
fn set_default_favorite_seed(db: State<Db>, id: i64, on: bool) -> Result<(), String> {
    favorites::set_default(&*lock(&db.0)?, id, on)
}

#[tauri::command]
fn delete_favorite_seed(db: State<Db>, id: i64) -> Result<(), String> {
    favorites::delete(&*lock(&db.0)?, id)
}

#[tauri::command]
fn export_references(db: State<Db>, path: PathBuf) -> Result<usize, String> {
    references::export_file(&*lock(&db.0)?, &path)
}

#[tauri::command]
fn import_references(db: State<Db>, path: PathBuf) -> Result<references::ImportSummary, String> {
    references::import_file(&*lock(&db.0)?, &path)
}

#[tauri::command]
fn delete_reference(db: State<Db>, id: i64) -> Result<(), String> {
    references::delete(&*lock(&db.0)?, id)
}

#[tauri::command]
fn reference_audio_path(app: AppHandle, db: State<Db>, id: i64) -> Result<PathBuf, String> {
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("references");
    references::export_audio(&*lock(&db.0)?, id, &dir)
}

/// Raw IPC body (no JSON number arrays): see `generations::split_payload`.
#[tauri::command]
fn add_generation(db: State<Db>, request: Request<'_>) -> Result<Generation, String> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err("Se esperaba el audio como binario".into());
    };
    let (meta, audio) = generations::split_payload(body)?;
    generations::add(&*lock(&db.0)?, &meta, audio)
}

#[tauri::command]
fn list_generations(db: State<Db>) -> Result<Vec<Generation>, String> {
    generations::list(&*lock(&db.0)?)
}

#[tauri::command]
fn generation_audio(db: State<Db>, id: i64) -> Result<Response, String> {
    Ok(Response::new(generations::audio(&*lock(&db.0)?, id)?))
}

/// Raw WAV body; the generation id travels in the `generation-id` header.
#[tauri::command]
fn replace_generation_audio(db: State<Db>, request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err("Se esperaba el audio como binario".into());
    };
    let id = header_id(&request, "generation-id")?;
    generations::replace_audio(&*lock(&db.0)?, id, body)
}

#[tauri::command]
fn export_generations(db: State<Db>, items: Vec<ExportItem>) -> Result<(), String> {
    generations::export(&*lock(&db.0)?, &items)
}

#[tauri::command]
fn delete_generations(db: State<Db>, ids: Vec<i64>) -> Result<(), String> {
    generations::delete(&*lock(&db.0)?, &ids)
}

#[tauri::command]
fn list_projects(db: State<Db>) -> Result<Vec<Project>, String> {
    projects::list(&*lock(&db.0)?)
}

#[tauri::command]
fn create_project(db: State<Db>, name: String, settings: String) -> Result<Project, String> {
    projects::create(&*lock(&db.0)?, &name, &settings)
}

#[tauri::command]
fn update_project(db: State<Db>, id: i64, name: String, settings: String) -> Result<Project, String> {
    projects::update(&*lock(&db.0)?, id, &name, &settings)
}

#[tauri::command]
fn delete_project(db: State<Db>, id: i64) -> Result<(), String> {
    projects::delete(&*lock(&db.0)?, id)
}

#[tauri::command]
fn list_segments(db: State<Db>, project_id: i64) -> Result<Vec<Segment>, String> {
    projects::list_segments(&*lock(&db.0)?, project_id)
}

#[tauri::command]
fn save_segments(db: State<Db>, project_id: i64, segments: Vec<SegmentInput>) -> Result<Vec<Segment>, String> {
    projects::save_segments(&*lock(&db.0)?, project_id, &segments)
}

#[tauri::command]
fn choose_take(db: State<Db>, segment_id: i64, take_id: i64) -> Result<(), String> {
    projects::choose_take(&*lock(&db.0)?, segment_id, take_id)
}

/// Returns the files written.
#[tauri::command]
fn export_project(
    db: State<Db>,
    project_id: i64,
    dir: PathBuf,
    numbered: bool,
    joined: bool,
    gap_ms: u32,
) -> Result<Vec<PathBuf>, String> {
    projects::export(&*lock(&db.0)?, project_id, &dir, numbered, joined, gap_ms)
}

#[tauri::command]
fn list_takes(db: State<Db>, project_id: i64) -> Result<Vec<Generation>, String> {
    generations::list_takes(&*lock(&db.0)?, project_id)
}

#[tauri::command]
async fn runtime_status(app: AppHandle) -> Result<runtime::Status, String> {
    let paths = runtime_paths(&app)?;
    tauri::async_runtime::spawn_blocking(move || runtime::status(&paths)).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn install_runtime(app: AppHandle) -> Result<(), String> {
    let paths = runtime_paths(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        runtime::install(&paths, |line| {
            let _ = app.emit("runtime-log", line);
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

fn server_alive(slot: &mut Option<Child>) -> bool {
    match slot {
        Some(child) => matches!(child.try_wait(), Ok(None)),
        None => false,
    }
}

#[tauri::command]
fn start_server(app: AppHandle, server: State<Server>, port: u16) -> Result<(), String> {
    let mut slot = lock(&server.0)?;
    if server_alive(&mut slot) {
        return Ok(());
    }
    // Output goes to the log file; the follower thread started in `setup` emits it to the UI.
    let paths = runtime_paths(&app)?;
    let log_path = paths.server_log();
    fs::create_dir_all(log_path.parent().unwrap_or(&paths.root)).map_err(|e| e.to_string())?;
    // shortcut: truncated on every start instead of rotated, fine while one session's log stays small.
    let log = Arc::new(Mutex::new(fs::File::create(&log_path).map_err(|e| e.to_string())?));
    *slot = Some(runtime::spawn_server(&paths, port, move |line| {
        if let Ok(mut f) = log.lock() {
            let _ = writeln!(f, "{line}");
        }
    })?);
    Ok(())
}

#[tauri::command]
fn stop_server(server: State<Server>) -> Result<(), String> {
    if let Some(mut child) = lock(&server.0)?.take() {
        let _ = child.kill();
        let _ = child.wait();
    }
    Ok(())
}

/// Stops the app's own server and any other mlx-audio server on `port` (e.g. orphaned or started by hand).
#[tauri::command]
async fn kill_server(server: State<'_, Server>, port: u16) -> Result<usize, String> {
    stop_server(server)?;
    tauri::async_runtime::spawn_blocking(move || runtime::kill_server(port)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
fn server_running(server: State<Server>) -> Result<bool, String> {
    Ok(server_alive(&mut *lock(&server.0)?))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Server(Mutex::new(None)))
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            app.manage(Db(Mutex::new(references::open(&dir.join("references.db"))?)));
            let log_path = runtime::Paths { root: dir }.server_log();
            let handle = app.handle().clone();
            thread::spawn(move || {
                runtime::follow_log(&log_path, |line| {
                    let _ = handle.emit("server-log", line);
                })
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_references,
            add_reference,
            update_reference,
            reference_audio,
            replace_reference_audio,
            replace_generation_audio,
            delete_reference,
            export_references,
            list_favorite_seeds,
            add_favorite_seed,
            rename_favorite_seed,
            set_default_favorite_seed,
            delete_favorite_seed,
            import_references,
            reference_audio_path,
            add_generation,
            list_generations,
            generation_audio,
            export_generations,
            delete_generations,
            list_projects,
            create_project,
            update_project,
            delete_project,
            list_segments,
            save_segments,
            choose_take,
            list_takes,
            export_project,
            runtime_status,
            install_runtime,
            start_server,
            stop_server,
            kill_server,
            server_running
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // Don't leave an orphaned server holding the port and GPU memory.
            if let RunEvent::Exit = event {
                let _ = stop_server(app.state::<Server>());
            }
        });
}
