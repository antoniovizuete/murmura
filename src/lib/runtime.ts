import { invoke } from "@tauri-apps/api/core";

export type RuntimeStatus = {
  /** Apple Silicon on macOS; always true on Windows. */
  supported: boolean;
  engine: string;
  uv: string | null;
  python: string | null;
  engineVersion: string | null;
  /** qwen-tts only: CUDA GPU name, or "cpu". */
  device: string | null;
};

export const runtimeStatus = () => invoke<RuntimeStatus>("runtime_status");
export const installRuntime = () => invoke<void>("install_runtime");
export const startServer = (port: number) => invoke<void>("start_server", { port });
/** Stops the app's server and any other engine server on `port`. Returns how many external ones were killed. */
export const killServer = (port: number) => invoke<number>("kill_server", { port });
export const serverRunning = () => invoke<boolean>("server_running");

/** Only a server on this machine can be managed by the app. Returns its port, or null if remote/invalid. */
export function localServerPort(serverUrl: string): number | null {
  try {
    const url = new URL(serverUrl);
    if (!["localhost", "127.0.0.1"].includes(url.hostname)) return null;
    return Number(url.port) || (url.protocol === "https:" ? 443 : 80);
  } catch {
    return null;
  }
}

export async function serverReachable(serverUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${serverUrl.replace(/\/+$/, "")}/v1/models`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * uvicorn access lines we don't want in the UI log: our own health checks, and 404s from
 * other local apps that probe common ports for LLM servers (Ollama, llama.cpp, ComfyUI…).
 */
export function isNoiseLogLine(line: string): boolean {
  return line.includes('"GET /v1/models ') || /" 404 Not Found$/.test(line.trimEnd());
}
