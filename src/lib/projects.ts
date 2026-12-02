import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_FORM, parseParams, type GenerateForm } from "./generateForm";
import type { Generation } from "./generations";

export type Project = { id: number; name: string; /** GenerateForm JSON */ settings: string; createdAt: string };
export type Segment = { id: number; position: number; text: string; takeId: number | null };
/** What save_segments takes: the full ordered list; `id` undefined for new segments. */
export type SegmentInput = { id?: number; text: string };
export type SegmentStatus = "pending" | "done" | "stale";

export const listProjects = () => invoke<Project[]>("list_projects");
export const createProject = (name: string, settings: GenerateForm) =>
  invoke<Project>("create_project", { name, settings: JSON.stringify({ ...settings, text: "" }) });
export const updateProject = (id: number, name: string, settings: GenerateForm) =>
  invoke<Project>("update_project", { id, name, settings: JSON.stringify({ ...settings, text: "" }) });
export const deleteProject = (id: number) => invoke<void>("delete_project", { id });
export const listSegments = (projectId: number) => invoke<Segment[]>("list_segments", { projectId });
export const saveSegments = (projectId: number, segments: SegmentInput[]) =>
  invoke<Segment[]>("save_segments", { projectId, segments });
export const chooseTake = (segmentId: number, takeId: number) => invoke<void>("choose_take", { segmentId, takeId });
export const listTakes = (projectId: number) => invoke<Generation[]>("list_takes", { projectId });
/** Returns the files written. */
export const exportProject = (projectId: number, dir: string, opts: { numbered: boolean; joined: boolean; gapMs: number }) =>
  invoke<string[]>("export_project", { projectId, dir, ...opts });

/** Stored settings, or the defaults if unreadable. */
export const projectSettings = (p: Project): GenerateForm => parseParams(p.settings) ?? DEFAULT_FORM;

/** stale = the chosen take was generated from a different text (the segment was edited afterwards). */
export function segmentStatus(s: Segment, takes: Map<number, Generation>): SegmentStatus {
  if (s.takeId === null) return "pending";
  return takes.get(s.takeId)?.text.trim() === s.text.trim() ? "done" : "stale";
}

const inputs = (segments: Segment[]): SegmentInput[] => segments.map(({ id, text }) => ({ id, text }));

/** Splits segment `i` at `offset`; the first part keeps the id (and takes). No-op if a side would be empty. */
export function splitAt(segments: Segment[], i: number, offset: number): SegmentInput[] {
  const out = inputs(segments);
  const head = out[i].text.slice(0, offset).trim();
  const tail = out[i].text.slice(offset).trim();
  if (!head || !tail) return out;
  out.splice(i, 1, { id: out[i].id, text: head }, { text: tail });
  return out;
}

/** Merges segment `i` with the next one; the merged segment keeps the first id. */
export function mergeNext(segments: Segment[], i: number): SegmentInput[] {
  const out = inputs(segments);
  if (i + 1 >= out.length) return out;
  out.splice(i, 2, { id: out[i].id, text: `${out[i].text.trim()} ${out[i + 1].text.trim()}` });
  return out;
}

/** Moves segment `i` by `delta` (−1 up, +1 down), clamped to the list. */
export function moveSegment(segments: Segment[], i: number, delta: number): SegmentInput[] {
  const out = inputs(segments);
  const j = Math.min(out.length - 1, Math.max(0, i + delta));
  const [item] = out.splice(i, 1);
  out.splice(j, 0, item);
  return out;
}

export function replaceText(segments: Segment[], i: number, text: string): SegmentInput[] {
  const out = inputs(segments);
  out[i] = { ...out[i], text };
  return out;
}

export function removeSegment(segments: Segment[], i: number): SegmentInput[] {
  return inputs(segments).filter((_, k) => k !== i);
}

export function appendTexts(segments: Segment[], texts: string[]): SegmentInput[] {
  return [...inputs(segments), ...texts.map((text) => ({ text }))];
}

export type QueueState = "queued" | "running" | { error: string };

/**
 * Generates `ids` strictly one after another (one local GPU). A failure marks that segment and moves on;
 * aborting stops after the current request without reporting it as an error.
 */
export async function runQueue(
  ids: number[],
  one: (id: number, signal: AbortSignal) => Promise<void>,
  on: (id: number, state: QueueState | "ok") => void,
  signal: AbortSignal,
): Promise<void> {
  ids.forEach((id) => on(id, "queued"));
  for (const id of ids) {
    if (signal.aborted) return;
    on(id, "running");
    try {
      await one(id, signal);
      on(id, "ok");
    } catch (e) {
      if (signal.aborted) return;
      on(id, { error: e instanceof Error ? e.message : String(e) });
    }
  }
}
