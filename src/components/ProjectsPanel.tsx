import { useCallback, useEffect, useRef, useState } from "react";
import { ask, open } from "@tauri-apps/plugin-dialog";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Combine,
  Download,
  FolderOpen,
  Loader2,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import type { Page } from "@/App";
import { AdvancedOptions } from "@/components/AdvancedOptions";
import { Field, SimpleSelect } from "@/components/formFields";
import { MiniPlayer } from "@/components/MiniPlayer";
import { Section } from "@/components/Section";
import { VoiceFields } from "@/components/VoiceFields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_FORM, type GenerateForm } from "@/lib/generateForm";
import { addGeneration, durationSeconds, formatDuration, generationAudio, type Generation } from "@/lib/generations";
import { t } from "@/lib/i18n";
import { notify } from "@/lib/notify";
import {
  appendTexts,
  chooseTake,
  createProject,
  deleteProject,
  exportProject,
  listProjects,
  listSegments,
  listTakes,
  mergeNext,
  moveSegment,
  projectSettings,
  removeSegment,
  replaceText,
  runQueue,
  saveSegments,
  segmentStatus,
  splitAt,
  updateProject,
  type Project,
  type QueueState,
  type Segment,
  type SegmentInput,
} from "@/lib/projects";
import { languagesFor } from "@/lib/qwen";
import type { Reference } from "@/lib/references";
import { splitText } from "@/lib/segments";
import type { Settings } from "@/lib/settings";
import { synthesizeForm } from "@/lib/synthesizeForm";
import { cn } from "@/lib/utils";

type Props = {
  settings: Settings;
  references: Reference[];
  serverUp: boolean;
  /** The Generate page is busy: one local GPU, so don't start the queue meanwhile. */
  blocked: boolean;
  onBusyChange: (busy: boolean) => void;
  onNavigate: (p: Page) => void;
  visible: boolean;
};

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Kept mounted while hidden (see App) so a running queue survives navigation.
export function ProjectsPanel(props: Props) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const refresh = useCallback(() => listProjects().then(setProjects), []);

  useEffect(() => {
    refresh().catch((e: unknown) => setError(errorMessage(e)));
  }, [refresh]);

  const project = projects.find((p) => p.id === openId);
  if (project) {
    return (
      <ProjectDetail
        key={project.id}
        {...props}
        project={project}
        onBack={() => {
          setOpenId(null);
          void refresh();
        }}
        onProjectChange={refresh}
      />
    );
  }
  return (
    <div className="flex-1 overflow-y-auto select-text">
      <div className="mx-auto grid max-w-3xl grid-cols-1 gap-6 px-8 py-6">
        <ProjectList projects={projects} onOpen={setOpenId} onChange={refresh} />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function ProjectList({
  projects,
  onOpen,
  onChange,
}: {
  projects: Project[];
  onOpen: (id: number) => void;
  onChange: () => Promise<void>;
}) {
  const s = t();
  const p = s.projects;
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function create() {
    setError("");
    try {
      const created = await createProject(name, DEFAULT_FORM);
      setName("");
      await onChange();
      onOpen(created.id);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function remove(project: Project) {
    if (!(await ask(p.confirmDelete(project.name), { kind: "warning" }))) return;
    try {
      await deleteProject(project.id);
      await onChange();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Section title={p.list} description={p.listDescription}>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <Input aria-label={p.name} placeholder={p.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" disabled={!name.trim()}>
          <Plus className="size-4" />
          {p.create}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {projects.length === 0 ? (
        <div className="rounded-lg border border-dashed px-4 py-6 text-center text-sm">
          <p className="font-medium">{p.empty}</p>
          <p className="text-muted-foreground">{p.emptyHint}</p>
        </div>
      ) : (
        <ul className="divide-y rounded-lg border">
          {projects.map((project) => (
            <li key={project.id} className="flex items-center gap-3 px-4 py-2.5">
              <button type="button" className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:underline" onClick={() => onOpen(project.id)}>
                {project.name}
              </button>
              <span className="text-xs text-muted-foreground tabular-nums">
                {new Date(project.createdAt).toLocaleDateString(s.dateLocale)}
              </span>
              <Button variant="outline" size="sm" onClick={() => onOpen(project.id)}>
                <FolderOpen className="size-4" />
                {p.open}
              </Button>
              <Button variant="ghost" size="icon" className="size-8" aria-label={s.common.delete} title={s.common.delete} onClick={() => void remove(project)}>
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function ProjectDetail({
  project,
  settings,
  references,
  serverUp,
  blocked,
  onBusyChange,
  onNavigate,
  visible,
  onBack,
  onProjectChange,
}: Props & { project: Project; onBack: () => void; onProjectChange: () => Promise<void> }) {
  const s = t();
  const p = s.projects;
  const [name, setName] = useState(project.name);
  const [form, setForm] = useState<GenerateForm>(() => projectSettings(project));
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [takes, setTakes] = useState<Generation[]>([]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [queue, setQueue] = useState<Record<number, QueueState>>({});
  const [running, setRunning] = useState(false);
  const [pasted, setPasted] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportOpts, setExportOpts] = useState({ numbered: true, joined: true, gapMs: "300" });
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const textareas = useRef(new Map<number, HTMLTextAreaElement>());
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  const reload = useCallback(async () => {
    const [segs, tks] = await Promise.all([listSegments(project.id), listTakes(project.id)]);
    setSegments(segs);
    setTakes(tks);
  }, [project.id]);

  useEffect(() => {
    reload().catch((e: unknown) => setError(errorMessage(e)));
  }, [reload]);
  useEffect(() => onBusyChange(running), [running, onBusyChange]);
  useEffect(() => () => abortRef.current?.abort(), []);

  // Settings are saved shortly after the last change.
  const firstSave = useRef(true);
  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    const id = setTimeout(() => {
      updateProject(project.id, name.trim() || project.name, form)
        .then(onProjectChange)
        .catch((e: unknown) => setError(errorMessage(e)));
    }, 400);
    return () => clearTimeout(id);
  }, [name, form]);

  const takeById = new Map(takes.map((g) => [g.id, g]));
  const model = settings.models[form.variant];
  const reference = references.find((r) => String(r.id) === form.refId);
  const textOf = (seg: Segment) => drafts[seg.id] ?? seg.text;
  // The list with unsaved edits applied, so split/merge/move never lose what's being typed.
  const live = segments.map((seg) => ({ ...seg, text: textOf(seg) }));
  const pending = live.filter((seg) => seg.text.trim() && segmentStatus(seg, takeById) !== "done");
  const totalSeconds = segments.reduce((n, seg) => n + (seg.takeId ? durationSeconds(takeById.get(seg.takeId)?.bytes ?? 0) : 0), 0);
  const queued = Object.values(queue);
  const finished = queued.filter((q) => q !== "queued" && q !== "running").length;
  const canGenerate = serverUp && !blocked && !running;

  async function save(next: SegmentInput[]) {
    setError("");
    try {
      setSegments(await saveSegments(project.id, next));
      setDrafts({});
      setTakes(await listTakes(project.id));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  function commitDraft(seg: Segment) {
    const text = drafts[seg.id];
    if (text === undefined || text === seg.text) return;
    void save(replaceText(live, segments.indexOf(seg), text));
  }

  async function generate(ids: number[]) {
    if (!canGenerate || ids.length === 0) return;
    setError("");
    setStatus("");
    // Save typed text first: what's generated must match what's stored.
    if (Object.keys(drafts).length) await save(live);
    const abort = new AbortController();
    abortRef.current = abort;
    setRunning(true);
    setQueue({});
    let failed = 0;
    const byId = new Map(live.map((seg) => [seg.id, seg]));
    try {
      await runQueue(
        ids,
        async (id, signal) => {
          const seg = byId.get(id);
          if (!seg) return;
          const { blob, meta } = await synthesizeForm({ ...form, text: seg.text }, { serverUrl: settings.serverUrl, model, reference }, signal);
          await addGeneration(blob, { ...meta, segmentId: id });
          await reload();
        },
        (id, state) => {
          if (typeof state === "object") failed++;
          setQueue((q) => {
            const next = { ...q, [id]: state as QueueState };
            if (state === "ok") delete next[id];
            return next;
          });
        },
        abort.signal,
      );
      if (!abort.signal.aborted && (!visibleRef.current || !document.hasFocus())) {
        void notify(p.notifyDone, p.notifyDoneBody(name, failed));
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
      if (abort.signal.aborted) setQueue((q) => Object.fromEntries(Object.entries(q).filter(([, v]) => typeof v === "object")));
    }
  }

  async function addPasted() {
    const texts = splitText(pasted, s.dateLocale);
    if (!texts.length) return;
    await save(appendTexts(live, texts));
    setPasted("");
  }

  async function removeAt(i: number) {
    if (segments[i].takeId !== null && !(await ask(p.confirmDeleteSegment, { kind: "warning" }))) return;
    void save(removeSegment(live, i));
  }

  async function doExport() {
    setError("");
    setStatus("");
    const dir = await open({ directory: true, title: s.history.pickFolder });
    if (!dir) return;
    try {
      const files = await exportProject(project.id, dir, {
        numbered: exportOpts.numbered,
        joined: exportOpts.joined,
        gapMs: Math.max(0, Math.round(Number(exportOpts.gapMs) || 0)),
      });
      setStatus(p.exported(files.length, dir));
      setExportOpen(false);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  function statusBadge(seg: Segment) {
    const q = queue[seg.id];
    if (q === "running")
      return (
        <Badge variant="outline" className="gap-1">
          <Loader2 className="size-3 animate-spin" />
          {p.status.running}
        </Badge>
      );
    if (q === "queued") return <Badge variant="outline">{p.status.queued}</Badge>;
    if (q && typeof q === "object")
      return (
        <Badge variant="destructive" title={q.error}>
          {p.status.error}
        </Badge>
      );
    const st = segmentStatus(seg, takeById);
    return (
      <Badge
        variant={st === "done" ? "secondary" : "outline"}
        className={cn(st === "stale" && "border-amber-500/50 text-amber-600")}
        title={st === "stale" ? p.staleHint : undefined}
      >
        {p.status[st]}
      </Badge>
    );
  }

  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto select-text">
          <div className="mx-auto grid max-w-3xl grid-cols-1 gap-6 px-8 py-6">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={onBack}>
                <ArrowLeft className="size-4" />
                {p.back}
              </Button>
              <Input aria-label={p.name} className="text-base font-semibold" value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            {!serverUp && (
              <div className="flex items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
                <AlertTriangle className="size-4 shrink-0 text-amber-600" />
                <span className="flex-1">{s.generate.serverDown}</span>
                <Button variant="outline" size="sm" onClick={() => onNavigate("settings")}>
                  {s.generate.goToRuntime}
                </Button>
              </div>
            )}

            <VoiceFields
              form={form}
              onFormChange={setForm}
              references={references}
              model={model}
              onNavigate={onNavigate}
              onOpenAdvanced={() => setAdvancedOpen((o) => !o)}
            />
            <Field label={p.language}>
              <SimpleSelect value={form.language} onChange={(language) => setForm((f) => ({ ...f, language }))} options={languagesFor(form.variant)} />
            </Field>

            <Section title={p.addText} description={p.addTextDescription}>
              <Textarea rows={4} aria-label={p.addText} placeholder={p.addTextPlaceholder} value={pasted} onChange={(e) => setPasted(e.target.value)} />
              <div className="flex justify-end">
                <Button variant="outline" size="sm" onClick={() => void addPasted()} disabled={!pasted.trim()}>
                  <Scissors className="size-4" />
                  {p.split}
                </Button>
              </div>
            </Section>

            <Section
              title={p.segments}
              description={segments.length ? p.total(segments.length, formatDuration(totalSeconds)) : p.noSegments}
              action={
                <div className="flex items-center gap-2">
                  {running && (
                    <span className="text-xs text-muted-foreground tabular-nums">{p.progress(finished, queued.length)}</span>
                  )}
                  {running ? (
                    <Button variant="outline" size="sm" onClick={() => abortRef.current?.abort()}>
                      <Square className="size-4" />
                      {s.common.stop}
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => void generate(pending.map((seg) => seg.id))} disabled={!canGenerate || pending.length === 0}>
                      <Sparkles className="size-4" />
                      {pending.length || !segments.length ? p.generateAll : p.allDone}
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => setExportOpen((o) => !o)} disabled={!segments.length} aria-expanded={exportOpen}>
                    <Download className="size-4" />
                    {p.export}
                  </Button>
                </div>
              }
            >
              {blocked && !running && <p className="text-xs text-muted-foreground">{p.busyElsewhere}</p>}

              {exportOpen && (
                <div className="grid gap-3 rounded-lg border bg-muted/30 p-4">
                  <div className="flex items-center gap-2">
                    <Checkbox id="exportNumbered" checked={exportOpts.numbered} onCheckedChange={(c) => setExportOpts((o) => ({ ...o, numbered: c === true }))} />
                    <Label htmlFor="exportNumbered" className="font-normal">
                      {p.exportNumbered}
                    </Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox id="exportJoined" checked={exportOpts.joined} onCheckedChange={(c) => setExportOpts((o) => ({ ...o, joined: c === true }))} />
                    <Label htmlFor="exportJoined" className="font-normal">
                      {p.exportJoined}
                    </Label>
                  </div>
                  {exportOpts.joined && (
                    <div className="flex items-center gap-3">
                      <Label htmlFor="exportGap" className="font-normal">
                        {p.gap}
                      </Label>
                      <Input id="exportGap" inputMode="numeric" className="w-24" value={exportOpts.gapMs} onChange={(e) => setExportOpts((o) => ({ ...o, gapMs: e.target.value }))} />
                    </div>
                  )}
                  <div className="flex justify-end">
                    <Button size="sm" onClick={() => void doExport()} disabled={!exportOpts.numbered && !exportOpts.joined}>
                      <FolderOpen className="size-4" />
                      {p.exportPick}
                    </Button>
                  </div>
                </div>
              )}

              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              {status && <p className="text-sm text-muted-foreground">{status}</p>}

              <ol className="grid gap-3">
                {live.map((seg, i) => {
                  const own = takes.filter((g) => g.segmentId === seg.id);
                  const chosen = seg.takeId ? takeById.get(seg.takeId) : undefined;
                  const busy = queue[seg.id] === "running" || queue[seg.id] === "queued";
                  return (
                    <li key={seg.id} className="grid gap-2 rounded-lg border p-3">
                      <div className="flex items-center gap-2">
                        <span className="w-6 text-sm font-medium text-muted-foreground tabular-nums">{i + 1}</span>
                        {statusBadge(segments[i])}
                        {chosen && (
                          <MiniPlayer
                            key={chosen.id}
                            load={() => generationAudio(chosen.id)}
                            label={p.play(i + 1)}
                            className="flex-1"
                            barClassName="w-auto flex-1"
                            duration={formatDuration(durationSeconds(chosen.bytes))}
                          />
                        )}
                        {own.length > 1 && (
                          <div className="w-28">
                            <SimpleSelect
                              value={String(seg.takeId ?? "")}
                              onChange={(v) => void chooseTake(seg.id, Number(v)).then(reload).catch((e: unknown) => setError(errorMessage(e)))}
                              placeholder={p.takes}
                              options={own.map((g, k) => [String(g.id), p.take(k + 1)] as const)}
                            />
                          </div>
                        )}
                        <div className="ml-auto flex">
                          <IconButton label={p.regenerate} disabled={!canGenerate || !seg.text.trim()} onClick={() => void generate([seg.id])}>
                            <RotateCcw className="size-4" />
                          </IconButton>
                          <IconButton
                            label={p.splitHere}
                            disabled={busy || running}
                            onClick={() => void save(splitAt(live, i, textareas.current.get(seg.id)?.selectionStart ?? 0))}
                          >
                            <Scissors className="size-4" />
                          </IconButton>
                          <IconButton label={p.mergeNext} disabled={running || i === live.length - 1} onClick={() => void save(mergeNext(live, i))}>
                            <Combine className="size-4" />
                          </IconButton>
                          <IconButton label={p.moveUp} disabled={running || i === 0} onClick={() => void save(moveSegment(live, i, -1))}>
                            <ArrowUp className="size-4" />
                          </IconButton>
                          <IconButton label={p.moveDown} disabled={running || i === live.length - 1} onClick={() => void save(moveSegment(live, i, 1))}>
                            <ArrowDown className="size-4" />
                          </IconButton>
                          <IconButton label={p.deleteSegment} disabled={running} onClick={() => void removeAt(i)}>
                            <Trash2 className="size-4" />
                          </IconButton>
                        </div>
                      </div>
                      <Textarea
                        ref={(el) => {
                          if (el) textareas.current.set(seg.id, el);
                          else textareas.current.delete(seg.id);
                        }}
                        rows={2}
                        aria-label={p.segmentText(i + 1)}
                        value={seg.text}
                        disabled={busy}
                        onChange={(e) => setDrafts((d) => ({ ...d, [seg.id]: e.target.value }))}
                        onBlur={() => commitDraft(segments[i])}
                      />
                    </li>
                  );
                })}
              </ol>
            </Section>
          </div>
        </div>
      </div>

      {advancedOpen && (
        <AdvancedOptions form={form} onFormChange={setForm} streaming={false} onClose={() => setAdvancedOpen(false)} />
      )}
    </>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button variant="ghost" size="icon" className="size-8" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {children}
    </Button>
  );
}
