import { invoke } from "@tauri-apps/api/core";

export type Reference = { id: number; name: string; refText: string; format: "wav" | "mp3" };

export const listReferences = () => invoke<Reference[]>("list_references");

export const addReference = (name: string, refText: string, sourcePath: string) =>
  invoke<Reference>("add_reference", { name, refText, sourcePath });

/** `sourcePath` null keeps the stored audio. */
export const updateReference = (id: number, name: string, refText: string, sourcePath: string | null) =>
  invoke<Reference>("update_reference", { id, name, refText, sourcePath });

export const referenceAudio = (id: number) => invoke<ArrayBuffer>("reference_audio", { id });

export const replaceReferenceAudio = async (id: number, wav: Blob) =>
  invoke<void>("replace_reference_audio", new Uint8Array(await wav.arrayBuffer()), {
    headers: { "reference-id": String(id) },
  });

export const deleteReference = (id: number) => invoke<void>("delete_reference", { id });

/** Writes the stored audio to the app cache and returns its path, for the server's `ref_audio`. */
export const referenceAudioPath = (id: number) => invoke<string>("reference_audio_path", { id });

export const VOICES_EXT = "murmura-voices";

/** Writes every voice to a single file; returns how many. */
export const exportReferences = (path: string) => invoke<number>("export_references", { path });

/** Voices already present (same name and audio) are skipped. */
export const importReferences = (path: string) =>
  invoke<{ imported: number; skipped: number }>("import_references", { path });
