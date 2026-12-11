import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { t } from "@/lib/i18n";
import {
  installRuntime,
  isNoiseLogLine,
  killServer,
  localServerPort,
  runtimeStatus,
  serverReachable,
  serverRunning,
  startServer,
  type RuntimeStatus,
} from "@/lib/runtime";

const MAX_LOG_LINES = 500;
const HEALTH_INTERVAL_MS = 3000;

const append = (line: string) => (lines: string[]) => [...lines, line].slice(-MAX_LOG_LINES);

export type Runtime = ReturnType<typeof useRuntime>;

export function useRuntime(serverUrl: string) {
  const [status, setStatus] = useState<RuntimeStatus | null>(null);
  const [installLogs, setInstallLogs] = useState<string[]>([]);
  const [serverLogs, setServerLogs] = useState<string[]>([]);
  const [installing, setInstalling] = useState(false);
  const [serverUp, setServerUp] = useState(false);
  const [managed, setManaged] = useState(false);
  const [error, setError] = useState("");
  const autoStarted = useRef(false);

  const refresh = useCallback(async () => {
    const s = await runtimeStatus();
    setStatus(s);
    return s;
  }, []);

  const guard = useCallback(async (action: () => Promise<void>) => {
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const port = localServerPort(serverUrl);

  const start = useCallback(
    () =>
      guard(async () => {
        if (port === null) throw new Error(t().errors.localhostOnly);
        await startServer(port);
        setManaged(true);
      }),
    [guard, port],
  );

  const [restarting, setRestarting] = useState(false);

  // Also kills servers the app didn't start (orphans, or launched by hand), so "Stop" always works.
  const stop = useCallback(
    () =>
      guard(async () => {
        if (port === null) throw new Error(t().errors.localhostOnly);
        await killServer(port);
        setManaged(false);
        setServerUp(false);
      }),
    [guard, port],
  );

  const restart = useCallback(
    () =>
      guard(async () => {
        if (port === null) throw new Error(t().errors.localhostOnly);
        setRestarting(true);
        try {
          await killServer(port);
          setServerUp(false);
          await startServer(port);
          setManaged(true);
        } finally {
          setRestarting(false);
        }
      }),
    [guard, port],
  );

  const install = useCallback(
    () =>
      guard(async () => {
        setInstalling(true);
        try {
          await installRuntime();
        } finally {
          setInstalling(false);
        }
        const s = await refresh();
        if (s.engineVersion && port !== null && !(await serverReachable(serverUrl))) {
          await startServer(port);
          setManaged(true);
        }
      }),
    [guard, refresh, port, serverUrl],
  );

  useEffect(() => {
    const unlisten = [
      listen<string>("runtime-log", (e) => setInstallLogs(append(e.payload))),
      listen<string>("server-log", (e) => {
        if (!isNoiseLogLine(e.payload)) setServerLogs(append(e.payload));
      }),
    ];
    return () => unlisten.forEach((p) => void p.then((off) => off()));
  }, []);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const [up, running] = await Promise.all([serverReachable(serverUrl), serverRunning()]);
      if (alive) {
        setServerUp(up);
        setManaged(running);
      }
    };
    void tick();
    const id = setInterval(tick, HEALTH_INTERVAL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [serverUrl]);

  // On launch: if the engine is installed and nothing answers locally, start the server.
  useEffect(() => {
    if (autoStarted.current) return;
    autoStarted.current = true;
    void guard(async () => {
      const s = await refresh();
      if (s.engineVersion && port !== null && !(await serverReachable(serverUrl))) await start();
    });
  }, [guard, refresh, start, port, serverUrl]);

  const clearServerLogs = useCallback(() => setServerLogs([]), []);

  return {
    status,
    installLogs,
    serverLogs,
    clearServerLogs,
    installing,
    serverUp,
    managed,
    error,
    refresh,
    install,
    start,
    stop,
    restart,
    restarting,
    canManage: port !== null,
  };
}
