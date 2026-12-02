import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { t } from "./i18n";
import { SAMPLE_RATE, type Variant } from "./qwen";

export type Generation = {
  id: number;
  /** UTC ISO 8601 */
  createdAt: string;
  text: string;
  variant: Variant;
  voice: string;
  model: string;
  bytes: number;
  /** JSON of the GenerateForm used (see parseParams); null for audios made before v0.2. */
  params: string | null;
  /** Set for project takes; null for the History. */
  segmentId: number | null;
};

export type NewGeneration = Pick<Generation, "text" | "variant" | "voice" | "model"> & {
  params: string;
  segmentId?: number;
};

/** IPC body for add_generation: u32 LE metadata length, metadata JSON, WAV bytes. */
export function encodeGenerationPayload(meta: NewGeneration, wav: Uint8Array): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(meta));
  const out = new Uint8Array(4 + json.length + wav.length);
  new DataView(out.buffer).setUint32(0, json.length, true);
  out.set(json, 4);
  out.set(wav, 4 + json.length);
  return out;
}

export const addGeneration = async (wav: Blob, meta: NewGeneration) =>
  invoke<Generation>("add_generation", encodeGenerationPayload(meta, new Uint8Array(await wav.arrayBuffer())));

export const listGenerations = () => invoke<Generation[]>("list_generations");

export const generationAudio = async (id: number) =>
  new Blob([await invoke<ArrayBuffer>("generation_audio", { id })], { type: "audio/wav" });

export const replaceGenerationAudio = async (id: number, wav: Blob) =>
  invoke<void>("replace_generation_audio", new Uint8Array(await wav.arrayBuffer()), {
    headers: { "generation-id": String(id) },
  });

export const deleteGenerations = (ids: number[]) => invoke<void>("delete_generations", { ids });

const exportGenerations = (items: { id: number; path: string }[]) => invoke<void>("export_generations", { items });

/** Our WAVs are 16-bit mono with a 44-byte header. */
export const durationSeconds = (bytes: number) => Math.max(0, bytes - 44) / (SAMPLE_RATE * 2);

export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "Marta Díaz", 2026-11-29 22:15 → "marta-diaz-20261129-2215.wav" (local time) */
export function suggestedFileName(voice: string, date = new Date(), suffix = ""): string {
  const slug =
    voice
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "audio";
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `${slug}-${stamp}${suffix}.wav`;
}

/** "Save as" dialog for one audio. Returns the path, or null if cancelled. */
export async function saveGeneration(g: Generation): Promise<string | null> {
  const path = await save({
    defaultPath: suggestedFileName(g.voice, new Date(g.createdAt)),
    filters: [{ name: "Audio WAV", extensions: ["wav"] }],
  });
  if (!path) return null;
  await exportGenerations([{ id: g.id, path }]);
  return path;
}

/** Folder dialog for several audios; the id suffix keeps names unique. Returns the folder, or null. */
export async function saveGenerationsToFolder(gs: Generation[]): Promise<string | null> {
  const dir = await open({ directory: true, title: t().history.pickFolder });
  if (!dir) return null;
  await exportGenerations(
    gs.map((g) => ({ id: g.id, path: `${dir}/${suggestedFileName(g.voice, new Date(g.createdAt), `-${g.id}`)}` })),
  );
  return dir;
}
