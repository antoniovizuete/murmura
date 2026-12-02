# Plan: Proyectos (texto troceado en varias generaciones)

**Created:** 2026-12-01 | **Status:** Draft | **Effort:** L | **Branch:** feat/projects

## Summary

New "Projects" page. A project holds a name and shared voice settings. Pasted text is split into ordered segments. "Generate all" synthesizes the segments one after another. Each segment can be regenerated, edited, or switched between takes. Export writes numbered WAVs and/or one joined WAV with a configurable gap. The point: when one sentence comes out wrong, only that segment is regenerated.

## Architecture Context

- **Generation flow today:** `GeneratePanel.generate()` (`src/components/GeneratePanel.tsx:190`) → `buildSpeechRequest` (`src/lib/qwen.ts:140`) → `synthesize` (`src/lib/speech.ts`) → `addGeneration` (raw IPC body, `src/lib/generations.ts:31`) → Rust `generations::add` stores the WAV BLOB in SQLite.
- **Database setup:** a single `references.db` connection (`Db(Mutex<Connection>)` in `src-tauri/src/lib.rs`). `references::open` runs each module's `migrate` (`references.rs:18`). Add `projects::migrate` there.
- **`GenerateForm`** (`src/lib/generateForm.ts`) already captures every setting, and `parseParams` restores it safely. A project's settings are a `GenerateForm` with `text: ""`, stored as JSON.
- **`GeneratePanel` is 627 lines.** The voice section (`:324`) and the advanced-options aside (`:528`) must be extracted so the project screen can reuse them.
- **No `PRAGMA foreign_keys`:** cascades must be explicit deletes inside a transaction.
- **Page mounting:** `App.tsx` keeps `GeneratePanel` mounted while hidden (`:136`); other pages mount on demand. A running queue must survive navigation, so its state lives in `App` (as the form does).
- ADR: segments get their own table with a stable id, and takes point to `segment_id` — `generation.segment_index` would attach takes to the wrong segment after a reorder, split or merge — rejected: `project_id + segment_index` on `generation`.

## Research Findings

- The research agents (repo, corporate, external best practices) were skipped: the codebase is small and already well known. Corporate knowledge does not apply to a personal repo.
- Server WAVs may not have a 44-byte header. `durationSeconds` assumes one, so concatenation must locate the `fmt `/`data` chunks rather than slice at 44.
- `encodeWav` (`src/lib/audioEdit.ts`) writes 16-bit mono WAVs. Trimmed takes stay compatible.
- `Intl.Segmenter` with `granularity: "sentence"` is available in WKWebView (Safari 14.1+), so no dependency is needed to split long paragraphs.
- Qwen3-TTS degrades on long inputs (troubleshooting docs), so paragraphs over ~500 chars are split at sentence boundaries.
- Errors from Rust are Spanish-only strings (an existing limitation). Keep the same style.

## Security Considerations

- **Export paths** come from the folder dialog only. The Rust side builds file names from a slug (`[a-z0-9-]`) plus the index, so there is no path traversal from the project name.
- **SQL:** parameterized queries only, as in `generations.rs`.
- No new network surface: same local mlx-audio server.

## Performance Considerations

- The queue is strictly sequential (one local GPU). It never runs in parallel with itself.
- The joined export loads all chosen takes in memory. That is fine for minutes of 24 kHz mono (~2.9 MB/min).
- Takes accumulate as BLOBs. Deleting a segment or project deletes its takes, and the take list lets the user delete unwanted ones.

## Open Questions

### Important (P2 — defaults applied unless the user says otherwise)

1. Should project takes appear in History? — Default: **no**, `list_generations` filters `segment_id IS NULL`.
2. Behaviour on a segment error during "Generate all"? — Default: **mark the segment as failed and continue**, then show a summary at the end.
3. Which segments does "Generate all" process? — Default: **pending or stale only** (no chosen take, or text edited after the take).
4. Can the Generate page run while the queue runs? — Default: **no**, a shared `busy` flag disables both.

## Steps

### Step 1: Project and segment storage (Rust)

- **Test:** `src-tauri/src/projects.rs` — create/list/rename/delete project. `save_segments` keeps ids that are sent, inserts new ones, deletes missing ones together with their takes, and stores `position` in the order sent. Deleting a project removes its segments and takes. `migrate` is idempotent.
- **Implement:** new `projects.rs` and `migrate` called from `references::open`; Tauri commands in `lib.rs`.
- **Code:**

```rust
"CREATE TABLE IF NOT EXISTS project (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    settings TEXT NOT NULL,              -- GenerateForm JSON, text = \"\"
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')));
 CREATE TABLE IF NOT EXISTS segment (
    id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL,
    position INTEGER NOT NULL, text TEXT NOT NULL, take_id INTEGER);"

#[derive(Deserialize)]
pub struct SegmentInput { pub id: Option<i64>, pub text: String }

/// The UI sends the full ordered list: edit/split/merge/move/delete are all one call.
pub fn save_segments(conn: &mut Connection, project: i64, items: &[SegmentInput]) -> Result<Vec<Segment>, String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    // 1. delete segments (and generation rows with that segment_id) whose id isn't in items
    // 2. upsert each item with position = index
    tx.commit().map_err(|e| e.to_string())?;
    list_segments(conn, project)
}
```

- **Constraint:** wrap every multi-statement change in a transaction. Reject a `SegmentInput.id` that belongs to another project.
- **Validation:** `cd src-tauri && cargo test projects`

### Step 2: Takes linked to segments

- **Test:** `generations.rs` — the migration adds a nullable `segment_id` (old databases keep working). `add` with a `segment_id` stores it. `list` excludes takes. `projects::choose_take` only accepts a take of that segment. Adding a take to a segment that has no `take_id` makes it the chosen one.
- **Implement:** `NewGeneration.segment_id: Option<i64>` (serde default). A `list_takes(project)` returning `Generation` plus `segment_id`. `choose_take` and `delete_generations` clear `take_id` when it points to a deleted take.
- **Code:**

```rust
if conn.prepare("SELECT segment_id FROM generation LIMIT 0").is_err() {
    conn.execute_batch("ALTER TABLE generation ADD COLUMN segment_id INTEGER")?;
}
// list(): ... FROM generation WHERE segment_id IS NULL ORDER BY id DESC
```

- **Depends on:** Step 1
- **Validation:** `cargo test generations projects`

### Step 3: WAV joining and project export (Rust)

- **Test:** `projects.rs` — `parse_wav` finds `fmt `/`data` past extra chunks (e.g. `LIST`). `join_wavs` inserts `gap_ms` of silence between takes and writes a valid header with the summed length. Mismatched sample rate or format → error. `export` writes `slug-01.wav…slug-NN.wav` (padding width = digits of the count) and/or `slug.wav`. A segment with no take → error naming its position.
- **Implement:** `export_project(project_id, dir, numbered: bool, joined: bool, gap_ms: u32)`.
- **Code:**

```rust
struct Pcm { sample_rate: u32, channels: u16, bits: u16, data: Vec<u8> }
fn parse_wav(bytes: &[u8]) -> Result<Pcm, String> { /* walk RIFF chunks: id(4) size(4 LE) body, pad to even */ }
fn join_wavs(parts: &[Pcm], gap_ms: u32) -> Result<Vec<u8>, String> {
    let silence = vec![0u8; (sample_rate as u64 * gap_ms as u64 / 1000) as usize * block_align];
    // header (44 bytes) + part0 + silence + part1 + ...
}
```

- **Constraint:** build file names from `slug(project.name)` in Rust (`[a-z0-9-]`, falling back to `"proyecto"`). Never use raw names in paths.
- **Depends on:** Step 2
- **Validation:** `cargo test projects`

### Step 4: Text splitting (TS)

- **Test:** `src/lib/segments.test.ts` — splits on blank lines and trims, dropping empty pieces. A paragraph over `MAX_CHARS` is split at sentence boundaries (es and en). A single sentence longer than the limit stays whole. CRLF is handled.
- **Implement:** `src/lib/segments.ts`
- **Code:**

```ts
export const MAX_CHARS = 500;
export function splitText(text: string, locale = "es"): string[] {
  const paragraphs = text.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const seg = new Intl.Segmenter(locale, { granularity: "sentence" });
  return paragraphs.flatMap((p) => (p.length <= MAX_CHARS ? [p] : packSentences([...seg.segment(p)].map((s) => s.segment.trim()))));
}
```

- **Validation:** `pnpm test segments`

### Step 5: Project API and segment status (TS)

- **Test:** `src/lib/projects.test.ts` — `segmentStatus(segment, takes)` returns `"pending" | "done" | "stale"` (stale = the chosen take's `text` ≠ the segment text after trimming). `splitAt(segments, i, offset)` and `mergeNext(segments, i)` return the new `SegmentInput[]`: on a split, the first part keeps the id; on a merge, the first id is kept and the texts are joined with a space.
- **Implement:** `src/lib/projects.ts` — `invoke` wrappers (`listProjects`, `createProject`, `renameProject`, `deleteProject`, `saveProjectSettings`, `saveSegments`, `listTakes`, `chooseTake`, `exportProject`) plus the pure helpers above. Settings are parsed with `parseParams`.
- **Code:**

```ts
export type Segment = { id: number; position: number; text: string; takeId: number | null };
export const segmentStatus = (s: Segment, takes: Map<number, Generation>) =>
  s.takeId === null ? "pending" : takes.get(s.takeId)?.text.trim() === s.text.trim() ? "done" : "stale";
```

- **Depends on:** Steps 1–3 (command names)
- **Validation:** `pnpm test projects`

### Step 6: Shared "synthesize one form" function

- **Test:** `src/lib/synthesizeForm.test.ts` — with `fetch` mocked: builds the request from `GenerateForm` plus the reference, fills a random seed when empty and returns the seed it used, and propagates server errors and aborts.
- **Implement:** move the body/meta building out of `GeneratePanel.generate()` (`:190-235`) into `src/lib/synthesizeForm.ts`. `GeneratePanel` calls it; behaviour is unchanged. The project queue uses it without streaming.
- **Code:**

```ts
export async function synthesizeForm(form: GenerateForm, ctx: { serverUrl: string; model: string; reference?: Reference }, signal?: AbortSignal)
  : Promise<{ blob: Blob; meta: NewGeneration }> { /* seed fill, buildSpeechRequest, synthesize, meta with params JSON */ }
```

- **Constraint:** existing `GeneratePanel` behaviour (alternatives, streaming, history) must stay identical. Run the full suite.
- **Validation:** `pnpm test && pnpm typecheck`

### Step 7: Extract voice and advanced-option components

- **Test:** none new (pure refactor). The existing suite and typecheck stay green.
- **Implement:** `src/components/VoiceFields.tsx` (from `GeneratePanel.tsx:324-399`) and `src/components/AdvancedOptions.tsx` (from `:528-627`), both driven by `form` + `onChange(patch)`. `GeneratePanel` uses them.
- **Visual — requires human verification:** the Generate page looks and behaves exactly as before.
- **Validation:** `pnpm test && pnpm typecheck`

### Step 8: Sequential generation queue

- **Test:** `src/hooks/useProjectQueue.test.ts` (or a pure `runQueue` in `src/lib/projects.ts` if the hook is hard to test) — processes segments in order, one at a time. It skips `done` segments. On an error it marks the segment as failed and continues. `stop()` aborts the current request and processes nothing more. Each result is stored with `segmentId`.
- **Implement:** `runQueue(segments, generateOne, onProgress, signal)` (pure, testable) plus a thin `useProjectQueue` held in `App` so it survives navigation. It shares the `busy` flag with `GeneratePanel` (open question 4).
- **Code:**

```ts
export async function runQueue(ids: number[], one: (id: number, signal: AbortSignal) => Promise<void>,
  on: (id: number, s: "running" | "ok" | { error: string }) => void, signal: AbortSignal) {
  for (const id of ids) {
    if (signal.aborted) return;
    on(id, "running");
    try { await one(id, signal); on(id, "ok"); }
    catch (e) { if (signal.aborted) return; on(id, { error: String(e) }); }
  }
}
```

- **Depends on:** Steps 5, 6
- **Validation:** `pnpm test projects`

### Step 9: Projects page

- **Test:** `src/lib/i18n.test.ts` — the `projects` keys exist in both `es` and `en` (enforced by the `Strings` type). Behaviour is covered by Steps 4–8.
- **Implement:**
  - `src/components/ProjectsPanel.tsx`:
    - list view: create, rename, delete with `ask`.
    - detail view:
      - header: name, settings toggle, Generate all / Stop, Export.
      - settings: `VoiceFields` + `AdvancedOptions`.
      - "Add text": a textarea that runs `splitText` and appends the pieces.
      - segment rows: index, inline textarea (saved on blur), status badge, `MiniPlayer` of the chosen take, Regenerate, a takes select, Split at cursor, Merge with next, ↑/↓, Delete.
      - export dialog: numbered/joined checkboxes and a gap in ms (default 300).
  - `App.tsx`: page `"projects"` (lucide `FolderOpen`) between Generate and History.
  - `i18n.ts`: `projects` section plus `app.pages.projects` in es/en.
- **Constraint:** add labels to the icon-only buttons (`aria-label`). Show the sum of take durations as the project's total duration.
- **Visual — requires human verification:** layout, the status badges, and the queue's progress (e.g. "3/12").
- **Validation:** `pnpm test && pnpm typecheck && pnpm tauri dev`

### Step 10: Docs

- **Implement:** `docs/guide/projects.md` (es) and `docs/en/guide/projects.md` (en), with the same slug in both locales (the language switcher depends on it). Add both to the "Modos/Modes" sidebar in `docs/.vitepress/config.ts`, and add a Projects bullet to the README features list.
- **Validation:** `pnpm docs:build` (no dead links)

## Acceptance Criteria

- [ ] Pasting 3 paragraphs creates 3 segments, and a 1,200-char paragraph is split at sentence boundaries.
- [ ] "Generate all" processes the pending segments in order and keeps running if the user navigates to another page.
- [ ] Regenerating one segment adds a take without touching the others, and the user can switch back to an earlier take.
- [ ] Editing a generated segment's text marks it stale, and "Generate all" regenerates only that segment.
- [ ] Export produces `slug-01.wav…` and/or `slug.wav` with the configured silence between segments, playable in QuickTime.
- [ ] History no longer shows project takes, and old databases migrate without data loss.
- [ ] All tests passing (`pnpm test`, `cargo test`), typecheck clean.

## Checklist (non-TDD cleanup)

- [ ] es/en strings complete
- [ ] Docs + README updated
- [ ] `GeneratePanel` behaviour unchanged after Steps 6–7 (manual smoke test: clone, preset, design, alternatives, streaming)

## Stories

Each story leaves `main` green and the app usable. Order: S1 → S2 → (S3 ∥ S4) → S5 → S6.

| # | Story | Steps | Depends on | Done when |
|---|-------|-------|------------|-----------|
| S1 | Storage for projects, segments and takes | 1, 2 | — | `cargo test` green; History unchanged on an old DB copy; takes don't appear in History |
| S2 | Project WAV export | 3 | S1 | `cargo test projects` covers chunk parsing, gaps, mismatches and naming |
| S3 | Text splitting + project API/status helpers | 4, 5 | S1 | `pnpm test segments projects` green |
| S4 | Generate page refactor (shared synth + extracted components) | 6, 7 | — | Suite green; manual smoke test of Generate identical (clone, preset, design, alternatives, streaming) |
| S5 | Queue + Projects page + i18n | 8, 9 | S2, S3, S4 | Acceptance criteria 1–5 verified in `pnpm tauri dev` |
| S6 | Docs es/en + README | 10 | S5 | `pnpm docs:build` with no dead links |

- **S4 has no dependencies** and can start in parallel with S1. It touches only the frontend, so there are no conflicts with S1–S3.
- **S5 is the biggest story.** If it grows, split it into S5a (list + detail view with manual per-segment generation) and S5b (queue: Generate all / Stop / progress).
- **Suggested commits:** one per story, using conventional commits (`feat(projects): …`, and `refactor(generate): …` for S4).
