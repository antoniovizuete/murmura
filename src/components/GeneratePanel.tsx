import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Eraser,
  ChevronRight,
  Dices,
  Download,
  Info,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Sparkles,
  Square,
} from "lucide-react";
import type { Page } from "@/App";
import { MiniPlayer } from "@/components/MiniPlayer";
import { Section } from "@/components/Section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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
import { notify } from "@/lib/notify";
import { createPcmPlayer } from "@/lib/pcmPlayer";
import {
  buildSpeechRequest,
  languagesFor,
  modelLabel,
  SAMPLE_RATE,
  SAMPLING_FIELDS,
  SPEAKERS,
  VARIANTS,
  type Variant,
} from "@/lib/qwen";
import { referenceAudioPath, type Reference } from "@/lib/references";
import type { Settings } from "@/lib/settings";
import { synthesize, synthesizeStream } from "@/lib/speech";
import { cn } from "@/lib/utils";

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
};

/** `load` is lazy so a restored history entry is only fetched when played. */
/** One of the two takes from "Generar con alternativa", not saved until chosen. */
type Choice = { seq: number; blob: Blob; seed: string; meta: NewGeneration };

/** `text` is what was synthesized, which may differ from the textarea by now. */
type Result = { seq: number; text: string; load: () => Promise<Blob>; bytes: number; generation: Generation | null };

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

function Help({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={`Ayuda: ${label}`} className="text-muted-foreground hover:text-foreground">
          <Info className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="left" className="max-w-64">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}

function SimpleSelect({
  value,
  onChange,
  placeholder,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  options: readonly (readonly [string, string])[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map(([id, label]) => (
          <SelectItem key={id} value={id}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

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
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [saveStatus, setSaveStatus] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(true);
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

  function changeVariant(v: Variant) {
    // Dialects only exist for CustomVoice.
    onFormChange((f) => ({
      ...f,
      variant: v,
      language: languagesFor(v).some(([id]) => id === f.language) ? f.language : "auto",
    }));
  }

  async function generate(alternative = false) {
    setBusy(true);
    setError("");
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      const interval = Number(form.streamingInterval);
      // Alternatives are generated in parallel without streaming (two streams can't share the speakers).
      const stream = form.stream && !alternative;
      if (stream && !(interval > 0)) throw new Error("El intervalo de streaming debe ser mayor que 0.");
      if (variant === "base" && !selectedRef) throw new Error("Elige una voz de referencia.");
      // An explicit seed makes every history entry reproducible with "Restaurar".
      const seed = sampling.seed?.trim() || String(randomSeed());
      const seeds = alternative ? [seed, String(otherSeed(seed))] : [seed];
      const forms = seeds.map((s): GenerateForm => ({ ...form, stream, sampling: { ...sampling, seed: s } }));
      const refAudioPath = selectedRef ? await referenceAudioPath(selectedRef.id) : undefined;
      const bodyFor = (used: GenerateForm) =>
        buildSpeechRequest({
          variant,
          model,
          text: used.text,
          language: used.language,
          refAudioPath,
          refText: used.useTranscript ? selectedRef?.refText : undefined,
          speaker: used.speaker,
          instruct: variant === "voice_design" ? used.voiceDescription : used.styleInstruct,
          sampling: used.sampling,
          stream: used.stream,
          streamingInterval: interval,
        });
      const bodies = forms.map(bodyFor);
      const voice =
        variant === "base" ? (selectedRef?.name ?? "Clon") : variant === "custom_voice" ? form.speaker : "Voz diseñada";
      // Captured now so choosing later isn't affected by edits made in the meantime.
      const metaFor = (used: GenerateForm): NewGeneration => ({
        text: used.text.trim(),
        variant,
        voice,
        model,
        params: JSON.stringify(used),
      });

      setResult(null);
      setChoices(null);
      setSaveStatus("");
      if (alternative) {
        const blobs = await Promise.all(bodies.map((b) => synthesize(settings.serverUrl, b, abort.signal)));
        setChoices(forms.map((used, i) => ({ seq: ++seqRef.current, blob: blobs[i], seed: used.sampling.seed!, meta: metaFor(used) })));
        notifyIfAway("Alternativas listas", "Escucha A y B en Generar y elige una.");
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
      notifyIfAway("Audio listo", forms[0].text.trim());
    } catch (e) {
      if (!abort.signal.aborted) {
        setError(errorMessage(e));
        notifyIfAway("No se pudo generar el audio", errorMessage(e));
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
      setSaveStatus(`No se guardó en el historial: ${errorMessage(e)}`);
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
      if (path) setSaveStatus(`Guardado en ${path}`);
    } catch (e) {
      setSaveStatus(`No se pudo guardar: ${errorMessage(e)}`);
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
                <span className="flex-1">El servidor no responde.</span>
                <Button variant="outline" size="sm" onClick={() => onNavigate("runtime")}>
                  Ir a Entorno
                </Button>
              </div>
            )}

            <Section
              title="Voz"
              description={VARIANTS.find((v) => v.id === variant)?.description}
              action={<Badge variant="outline">{modelLabel(model)}</Badge>}
            >
              <Tabs value={variant} onValueChange={(v) => changeVariant(v as Variant)}>
                <TabsList className="w-full">
                  {VARIANTS.map((v) => (
                    <TabsTrigger key={v.id} value={v.id}>
                      {v.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              {variant === "base" &&
                (references.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => onNavigate("voices")}
                    className="flex items-center justify-between rounded-lg border border-dashed px-4 py-3 text-left text-sm hover:bg-muted/50"
                  >
                    <span>
                      <span className="font-medium">No hay voces guardadas.</span>{" "}
                      <span className="text-muted-foreground">Añade una para clonarla.</span>
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </button>
                ) : (
                  <Field label="Voz de referencia">
                    <SimpleSelect
                      value={form.refId}
                      onChange={(refId) => set({ refId })}
                      placeholder={form.refId ? "La voz ya no existe; elige otra" : "Elige una voz"}
                      options={references.map((r) => [String(r.id), r.name] as const)}
                    />
                    {selectedRef && (
                      <p className="line-clamp-2 text-xs text-muted-foreground italic">«{selectedRef.refText}»</p>
                    )}
                  </Field>
                ))}

              {variant === "custom_voice" && (
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Voz">
                    <SimpleSelect
                      value={form.speaker}
                      onChange={(speaker) => set({ speaker })}
                      placeholder="Elige una voz"
                      options={SPEAKERS.map((s) => [s.id, `${s.id.replace("_", " ")} · ${s.note}`] as const)}
                    />
                  </Field>
                  <Field label="Emoción o estilo (opcional)" htmlFor="style">
                    <Input
                      id="style"
                      placeholder="Very happy and excited."
                      value={form.styleInstruct}
                      onChange={(e) => set({ styleInstruct: e.target.value })}
                    />
                  </Field>
                </div>
              )}

              {variant === "voice_design" && (
                <Field label="Descripción de la voz" htmlFor="design">
                  <Textarea
                    id="design"
                    rows={3}
                    placeholder="A cheerful young female voice with high pitch and energetic tone."
                    value={form.voiceDescription}
                    onChange={(e) => set({ voiceDescription: e.target.value })}
                  />
                </Field>
              )}
            </Section>

            <Section
              title="Texto"
              action={
                <div className="w-44">
                  <SimpleSelect value={form.language} onChange={(language) => set({ language })} options={languagesFor(variant)} />
                </div>
              }
            >
              <Textarea
                id="text"
                aria-label="Texto a sintetizar"
                rows={7}
                placeholder="Escribe lo que quieres que diga la voz…"
                value={form.text}
                onChange={(e) => set({ text: e.target.value })}
              />
              <p className="-mt-2 text-right text-xs text-muted-foreground tabular-nums">{form.text.length} caracteres</p>
            </Section>

          </div>
        </div>

        <footer className="shrink-0 border-t bg-background">
          <div className="mx-auto flex max-w-3xl items-center gap-4 px-8 py-3">
            <div className="grid min-w-0 flex-1 gap-1">
              {!busy && shownText && (
                <p className="line-clamp-2 text-sm" title={shownText}>
                  {shownText}
                </p>
              )}
              {busy ? (
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Generando…
                </span>
              ) : choices ? (
                <div className="grid gap-2">
                  <p className="text-xs text-muted-foreground">Escucha las dos y elige la que se guarda en el historial.</p>
                  {choices.map((c, i) => (
                    <div key={c.seq} className="flex items-center gap-3">
                      <Badge variant="outline" className="w-6 justify-center">
                        {"AB"[i]}
                      </Badge>
                      <MiniPlayer
                        load={() => Promise.resolve(c.blob)}
                        label={`Reproducir alternativa ${"AB"[i]}`}
                        className="flex-1"
                        barClassName="w-auto flex-1"
                        duration={formatDuration(durationSeconds(c.blob.size))}
                      />
                      <span className="text-xs text-muted-foreground tabular-nums">seed {c.seed}</span>
                      <Button size="sm" variant="outline" onClick={() => choose(c)}>
                        <Check className="size-4" />
                        Elegir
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
                    label="Reproducir resultado"
                    className="flex-1"
                    barClassName="w-auto flex-1"
                    duration={formatDuration(durationSeconds(result.bytes))}
                  />
                  <Button variant="outline" size="sm" onClick={saveResult} disabled={!result.generation}>
                    <Download className="size-4" />
                    Guardar…
                  </Button>
                </div>
              ) : (
                !error && <span className="text-sm text-muted-foreground">El audio generado aparecerá aquí.</span>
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
              <Button variant="outline" onClick={stop}>
                <Square className="size-4" />
                Detener
              </Button>
            ) : (
              <Button
                variant="ghost"
                onClick={clear}
                disabled={!form.text && !result && !choices && !error}
                title="Borra el texto y el audio; mantiene la voz y las opciones"
              >
                <Eraser className="size-4" />
                Limpiar
              </Button>
            )}
            {!busy && (
              <div className="flex">
                <Button className="rounded-r-none" onClick={() => generate()}>
                  <Sparkles className="size-4" />
                  Generar
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      className="rounded-l-none border-l border-primary-foreground/20 px-2"
                      aria-label="Más formas de generar"
                    >
                      <ChevronDown className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" side="top">
                    <DropdownMenuItem onSelect={() => generate(true)}>
                      <Copy className="size-4" />
                      Generar con alternativa
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>
        </footer>
      </div>

      <aside
        aria-label="Opciones avanzadas"
        className={cn("flex shrink-0 flex-col border-l bg-muted/30", advancedOpen ? "w-80" : "w-12")}
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b px-2">
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-expanded={advancedOpen}
            aria-label={advancedOpen ? "Plegar opciones avanzadas" : "Mostrar opciones avanzadas"}
            title={advancedOpen ? "Plegar opciones avanzadas" : "Opciones avanzadas"}
            onClick={() => setAdvancedOpen((o) => !o)}
          >
            {advancedOpen ? <PanelRightClose className="size-4" /> : <PanelRightOpen className="size-4" />}
          </Button>
          {advancedOpen && <span className="text-sm font-medium">Opciones avanzadas</span>}
        </div>

        {advancedOpen && (
          <div className="grid flex-1 content-start gap-5 overflow-y-auto p-4 select-text">
            {variant === "base" && (
              <div className="flex items-start gap-2">
                <Checkbox
                  id="useTranscript"
                  className="mt-0.5"
                  checked={form.useTranscript}
                  onCheckedChange={(c) => set({ useTranscript: c === true })}
                />
                <Label htmlFor="useTranscript" className="font-normal">
                  Usar la transcripción
                </Label>
                <Help label="Usar la transcripción">
                  Clonado ICL: el modelo recibe el audio de referencia y su transcripción, y la copia es más fiel (acento,
                  ritmo). Sin ella solo se copia el timbre. La transcripción debe coincidir con el audio.
                </Help>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              {SAMPLING_FIELDS.map((f) => (
                <div key={f.key} className={cn("grid gap-2", f.key === "seed" && "col-span-2")}>
                  <div className="flex items-center gap-1">
                    <Label htmlFor={f.key}>{f.label}</Label>
                    <Help label={f.label}>
                      {f.help}
                      {f.default && ` Por defecto: ${f.default}.`}
                    </Help>
                  </div>
                  <div className="flex gap-1.5">
                    <Input
                      id={f.key}
                      inputMode="decimal"
                      placeholder={f.key === "seed" ? "aleatorio" : f.default}
                      value={sampling[f.key] ?? ""}
                      onChange={(e) => onFormChange((s) => ({ ...s, sampling: { ...s.sampling, [f.key]: e.target.value } }))}
                    />
                    {f.key === "seed" && (
                      <Button
                        variant="outline"
                        size="icon"
                        className="shrink-0"
                        aria-label="Seed aleatorio"
                        title="Seed aleatorio"
                        onClick={() => onFormChange((s) => ({ ...s, sampling: { ...s.sampling, seed: String(randomSeed()) } }))}
                      >
                        <Dices className="size-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-3 border-t pt-4">
              <div className="flex items-center gap-2">
                <Checkbox id="stream" checked={form.stream} onCheckedChange={(c) => set({ stream: c === true })} />
                <Label htmlFor="stream" className="font-normal">
                  Streaming
                </Label>
                <Help label="Streaming">
                  Reproduce el audio mientras se genera, sin esperar al final. El resultado se guarda igual en el historial.
                </Help>
              </div>
              {form.stream && (
                <div className="grid gap-2">
                  <div className="flex items-center gap-1">
                    <Label htmlFor="interval">Intervalo (s)</Label>
                    <Help label="Intervalo">
                      Cada cuántos segundos de audio envía el servidor un fragmento. Más bajo: empieza a sonar antes, con
                      más riesgo de cortes. Por defecto: 0.5.
                    </Help>
                  </div>
                  <Input
                    id="interval"
                    inputMode="decimal"
                    value={form.streamingInterval}
                    onChange={(e) => set({ streamingInterval: e.target.value })}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
