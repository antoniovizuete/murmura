import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Eraser,
  Download,
  Loader2,
  Sparkles,
  Square,
} from "lucide-react";
import type { Page } from "@/App";
import { MiniPlayer } from "@/components/MiniPlayer";
import { Section } from "@/components/Section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { otherSeed, randomSeed, type GenerateForm } from "@/lib/generateForm";
import {
  addGeneration,
  durationSeconds,
  formatDuration,
  generationAudio,
  saveGeneration,
  type Generation,
  type NewGeneration,
} from "@/lib/generations";
import { t } from "@/lib/i18n";
import { notify } from "@/lib/notify";
import { createPcmPlayer } from "@/lib/pcmPlayer";
import { languagesFor, SAMPLE_RATE } from "@/lib/qwen";
import { referenceAudioPath, type Reference } from "@/lib/references";
import type { Settings } from "@/lib/settings";
import { synthesize, synthesizeStream } from "@/lib/speech";
import { generationMeta, speechBody } from "@/lib/synthesizeForm";
import { AdvancedOptions } from "@/components/AdvancedOptions";
import { FavoriteSeedButton } from "@/components/FavoriteSeedButton";
import { VoiceFields } from "@/components/VoiceFields";
import { SimpleSelect } from "@/components/formFields";

type Props = {
  settings: Settings;
  references: Reference[];
  serverUp: boolean;
  form: GenerateForm;
  onFormChange: (update: (f: GenerateForm) => GenerateForm) => void;
  onNavigate: (p: Page) => void;
  onGenerated: () => void;
  onBusyChange: (busy: boolean) => void;
  /** Set by "Restaurar" in the history; a new object each time so restoring the same row again reloads it. */
  restored: { generation: Generation } | null;
  /** Whether the Generate page is on screen (notifications are skipped while the user is watching it). */
  visible: boolean;
  /** A project queue is running: one local GPU, so don't generate meanwhile. */
  blocked: boolean;
};

/** `load` is lazy so a restored history entry is only fetched when played. */
/** One of the two takes from "Generar con alternativa", not saved until chosen. */
type Choice = { seq: number; blob: Blob; seed: string; meta: NewGeneration };

/** `text` is what was synthesized, which may differ from the textarea by now. */
type Result = { seq: number; text: string; load: () => Promise<Blob>; bytes: number; generation: Generation | null };

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Kept mounted while hidden (see App) so an in-flight generation survives navigation.
export function GeneratePanel({
  settings,
  references,
  serverUp,
  form,
  onFormChange,
  onNavigate,
  onGenerated,
  onBusyChange,
  restored,
  visible,
  blocked,
}: Props) {
  const s = t();
  const g = s.generate;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [saveStatus, setSaveStatus] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const playerRef = useRef<ReturnType<typeof createPcmPlayer> | null>(null);
  const seqRef = useRef(0);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const notifyIfAway = (title: string, body?: string) => {
    if (!visibleRef.current || !document.hasFocus()) void notify(title, body);
  };

  useEffect(() => () => playerRef.current?.close(), []);
  useEffect(() => onBusyChange(busy), [busy, onBusyChange]);
  useEffect(() => {
    if (!restored) return;
    const g = restored.generation;
    setError("");
    setSaveStatus("");
    setChoices(null);
    setResult({ seq: ++seqRef.current, text: g.text, load: () => generationAudio(g.id), bytes: g.bytes, generation: g });
  }, [restored]);

  const set = (patch: Partial<GenerateForm>) => onFormChange((f) => ({ ...f, ...patch }));
  const { variant, sampling } = form;
  const selectedRef = references.find((r) => String(r.id) === form.refId);
  const model = settings.models[variant];
  const shownText = choices?.[0].meta.text ?? result?.text;

  async function generate(alternative = false) {
    setBusy(true);
    setError("");
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      const interval = Number(form.streamingInterval);
      // Alternatives are generated in parallel without streaming (two streams can't share the speakers).
      const stream = form.stream && !alternative;
      if (stream && !(interval > 0)) throw new Error(s.errors.badInterval);
      if (variant === "base" && !selectedRef) throw new Error(s.errors.noReference);
      // An explicit seed makes every history entry reproducible with "Restaurar".
      const seed = sampling.seed?.trim() || String(randomSeed());
      const seeds = alternative ? [seed, String(otherSeed(seed))] : [seed];
      const forms = seeds.map((s): GenerateForm => ({ ...form, stream, sampling: { ...sampling, seed: s } }));
      const ctx = { model, reference: selectedRef };
      const refAudioPath = selectedRef ? await referenceAudioPath(selectedRef.id) : undefined;
      const bodies = forms.map((used) => speechBody(used, ctx, refAudioPath));
      // Captured now so choosing later isn't affected by edits made in the meantime.
      const metaFor = (used: GenerateForm) => generationMeta(used, ctx);

      setResult(null);
      setChoices(null);
      setSaveStatus("");
      if (alternative) {
        const blobs = await Promise.all(bodies.map((b) => synthesize(settings.serverUrl, b, abort.signal)));
        setChoices(forms.map((used, i) => ({ seq: ++seqRef.current, blob: blobs[i], seed: used.sampling.seed!, meta: metaFor(used) })));
        notifyIfAway(g.notifyAlternatives, g.notifyAlternativesBody);
        return;
      }
      let blob: Blob;
      if (stream) {
        playerRef.current?.close();
        const player = createPcmPlayer(SAMPLE_RATE);
        playerRef.current = player;
        blob = await synthesizeStream(settings.serverUrl, bodies[0], SAMPLE_RATE, player.push, abort.signal);
      } else {
        blob = await synthesize(settings.serverUrl, bodies[0], abort.signal);
      }
      await store(++seqRef.current, blob, metaFor(forms[0]));
      notifyIfAway(g.notifyDone, forms[0].text.trim());
    } catch (e) {
      if (!abort.signal.aborted) {
        setError(errorMessage(e));
        notifyIfAway(g.notifyFailed, errorMessage(e));
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  /** Shows the audio and saves it in the history; it stays playable even if saving fails. */
  async function store(seq: number, blob: Blob, meta: NewGeneration) {
    const load = () => Promise.resolve(blob);
    setResult({ seq, text: meta.text, load, bytes: blob.size, generation: null });
    try {
      const generation = await addGeneration(blob, meta);
      setResult({ seq, text: meta.text, load, bytes: blob.size, generation });
      onGenerated();
    } catch (e) {
      setSaveStatus(g.notSavedToHistory(errorMessage(e)));
    }
  }

  /** Clears the text and the player; voice and advanced options are kept. */
  function clear() {
    set({ text: "" });
    setResult(null);
    setChoices(null);
    setError("");
    setSaveStatus("");
    playerRef.current?.close();
    playerRef.current = null;
  }

  function choose(c: Choice) {
    setChoices(null);
    void store(c.seq, c.blob, c.meta);
  }

  async function saveResult() {
    if (!result?.generation) return;
    setSaveStatus("");
    try {
      const path = await saveGeneration(result.generation);
      if (path) setSaveStatus(s.common.savedAt(path));
    } catch (e) {
      setSaveStatus(s.common.couldNotSave(errorMessage(e)));
    }
  }

  function stop() {
    abortRef.current?.abort();
    playerRef.current?.close();
    playerRef.current = null;
  }

  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto select-text">
          <div className="mx-auto grid max-w-3xl grid-cols-1 gap-6 px-8 py-6">
            {!serverUp && (
              <div className="flex items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
                <AlertTriangle className="size-4 shrink-0 text-amber-600" />
                <span className="flex-1">{g.serverDown}</span>
                <Button variant="outline" size="sm" onClick={() => onNavigate("settings")}>
                  {g.goToRuntime}
                </Button>
              </div>
            )}

            <VoiceFields
              form={form}
              onFormChange={onFormChange}
              references={references}
              model={model}
              onNavigate={onNavigate}
              onOpenAdvanced={() => setAdvancedOpen((o) => !o)}
            />

            <Section
              title={g.text}
              action={
                <div className="w-44">
                  <SimpleSelect value={form.language} onChange={(language) => set({ language })} options={languagesFor(variant)} />
                </div>
              }
            >
              <Textarea
                id="text"
                aria-label={g.textLabel}
                rows={7}
                placeholder={g.textPlaceholder}
                value={form.text}
                onChange={(e) => set({ text: e.target.value })}
              />
              <p className="-mt-2 text-right text-xs text-muted-foreground tabular-nums">{g.chars(form.text.length)}</p>
            </Section>

          </div>
        </div>

        {/* Raised action bar: generating is the main thing on this page. */}
        <footer className="shrink-0 border-t bg-muted/50 shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.25)]">
          <div className="mx-auto flex min-h-18 max-w-3xl items-center gap-4 px-8 py-3">
            <div className="grid min-w-0 flex-1 gap-1">
              {!busy && shownText && (
                <p className="line-clamp-2 text-sm" title={shownText}>
                  {shownText}
                </p>
              )}
              {busy ? (
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> {g.generatingEllipsis}
                </span>
              ) : choices ? (
                <div className="grid gap-2">
                  <p className="text-xs text-muted-foreground">{g.chooseHint}</p>
                  {choices.map((c, i) => (
                    <div key={c.seq} className="flex items-center gap-3">
                      <Badge variant="outline" className="w-6 justify-center">
                        {"AB"[i]}
                      </Badge>
                      <MiniPlayer
                        load={() => Promise.resolve(c.blob)}
                        label={g.playAlternative("AB"[i])}
                        className="flex-1"
                        barClassName="w-auto flex-1"
                        duration={formatDuration(durationSeconds(c.blob.size))}
                      />
                      <span className="text-xs text-muted-foreground tabular-nums">seed {c.seed}</span>
                      <Button size="sm" variant="outline" onClick={() => choose(c)}>
                        <Check className="size-4" />
                        {g.choose}
                      </Button>
                    </div>
                  ))}
                </div>
              ) : result ? (
                <div className="flex items-center gap-3">
                  <MiniPlayer
                    // Remount for each new result so the player loads the new audio.
                    key={result.seq}
                    load={result.load}
                    label={g.playResult}
                    className="flex-1"
                    barClassName="w-auto flex-1"
                    duration={formatDuration(durationSeconds(result.bytes))}
                  />
                  {result.generation && <FavoriteSeedButton generation={result.generation} />}
                  <Button variant="outline" size="sm" onClick={saveResult} disabled={!result.generation}>
                    <Download className="size-4" />
                    {g.saveAs}
                  </Button>
                </div>
              ) : (
                !error && <span className="text-sm text-muted-foreground">{g.placeholder}</span>
              )}
              {error ? (
                <p role="alert" className="truncate text-xs text-destructive" title={error}>
                  {error}
                </p>
              ) : (
                saveStatus && <p className="truncate text-xs text-muted-foreground">{saveStatus}</p>
              )}
            </div>
            {busy ? (
              <Button variant="outline" size="lg" onClick={stop}>
                <Square className="size-4" />
                {s.common.stop}
              </Button>
            ) : (
              <Button
                variant="ghost"
                onClick={clear}
                disabled={!form.text && !result && !choices && !error}
                title={g.clearTitle}
              >
                <Eraser className="size-4" />
                {s.common.clear}
              </Button>
            )}
            {!busy && (
              <div className="flex">
                <Button size="lg" className="rounded-r-none px-6 text-base" onClick={() => generate()} disabled={blocked}>
                  <Sparkles className="size-5" />
                  {g.generate}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="lg"
                      className="rounded-l-none border-l border-primary-foreground/20 px-2.5"
                      disabled={blocked}
                      aria-label={g.moreWays}
                    >
                      <ChevronDown className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" side="top">
                    <DropdownMenuItem onSelect={() => generate(true)}>
                      <Copy className="size-4" />
                      {g.withAlternative}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>
        </footer>
      </div>

      {advancedOpen && <AdvancedOptions form={form} onFormChange={onFormChange} onClose={() => setAdvancedOpen(false)} />}
    </>
  );
}
