import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Play, Save, Square } from "lucide-react";
import { Section } from "@/components/Section";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { encodeWav, mixToMono, peaks, sliceSeconds } from "@/lib/audioEdit";
import { t } from "@/lib/i18n";
import { SAMPLE_RATE } from "@/lib/qwen";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  /** Extra guidance under the waveform. */
  note?: string;
  /** Read once on mount; remount (key) to edit another audio. */
  load: () => Promise<ArrayBuffer>;
  onSave: (wav: Blob) => Promise<void>;
  onClose: () => void;
};

const BARS = 160;
const seconds = (s: number) => `${s.toFixed(2)} s`;
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Trims an audio. Decodes at the model's 24 kHz and hands back the selection as a mono WAV. */
export function AudioTrimmer({ title, note, load, onSave, onClose }: Props) {
  const s = t();
  const tr = s.trimmer;
  const rootRef = useRef<HTMLDivElement>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const [samples, setSamples] = useState<Float32Array | null>(null);
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [playhead, setPlayhead] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => rootRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), []);

  useEffect(() => {
    let cancelled = false;
    const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
    ctxRef.current = ctx;
    (async () => {
      try {
        const decoded = await ctx.decodeAudioData(await load());
        if (cancelled) return;
        const mono = mixToMono(Array.from({ length: decoded.numberOfChannels }, (_, c) => decoded.getChannelData(c)));
        const buffer = ctx.createBuffer(1, mono.length, SAMPLE_RATE);
        buffer.getChannelData(0).set(mono);
        bufferRef.current = buffer;
        setSamples(mono);
        setRange([0, mono.length / SAMPLE_RATE]);
      } catch (e) {
        if (!cancelled) setError(t().trimmer.readError(errorMessage(e)));
      }
    })();
    return () => {
      cancelled = true;
      sourceRef.current = null;
      void ctx.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once; the parent remounts via key
  }, []);

  const bars = useMemo(() => (samples ? peaks(samples, BARS) : []), [samples]);
  const duration = samples ? samples.length / SAMPLE_RATE : 0;
  const [start, end] = range;
  const unchanged = start <= 0 && end >= duration;

  function stop() {
    const source = sourceRef.current;
    sourceRef.current = null;
    source?.stop();
    setPlayhead(null);
  }

  async function play() {
    const ctx = ctxRef.current;
    if (!ctx || !bufferRef.current) return;
    stop();
    await ctx.resume();
    const source = ctx.createBufferSource();
    source.buffer = bufferRef.current;
    source.connect(ctx.destination);
    source.onended = () => {
      if (sourceRef.current === source) stop();
    };
    const t0 = ctx.currentTime;
    source.start(0, start, end - start);
    sourceRef.current = source;
    const tick = () => {
      if (sourceRef.current !== source) return;
      setPlayhead(start + ctx.currentTime - t0);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  async function save() {
    if (!samples) return;
    stop();
    setSaving(true);
    setError("");
    try {
      await onSave(encodeWav(sliceSeconds(samples, SAMPLE_RATE, start, end), SAMPLE_RATE));
      onClose();
    } catch (e) {
      setError(s.common.couldNotSave(errorMessage(e)));
      setSaving(false);
    }
  }

  return (
    <div ref={rootRef} className="scroll-my-6">
      <Section
        title={title}
        description={tr.hint}
      >
        {!samples ? (
          error ? null : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> {tr.loading}
            </p>
          )
        ) : (
          <>
            <div className="relative flex h-20 items-center gap-px rounded-md border bg-muted/30 px-1" aria-hidden>
              {bars.map((p, i) => {
                const t = ((i + 0.5) / BARS) * duration;
                return (
                  <div
                    key={i}
                    className={cn("flex-1 rounded-full", t >= start && t <= end ? "bg-primary" : "bg-muted-foreground/25")}
                    style={{ height: `${Math.max(2, p * 100)}%` }}
                  />
                );
              })}
              {playhead !== null && (
                <div className="absolute inset-y-0 w-px bg-destructive" style={{ left: `${(playhead / duration) * 100}%` }} />
              )}
            </div>
            <Slider
              aria-label={tr.selection}
              min={0}
              max={duration}
              step={0.01}
              minStepsBetweenThumbs={10}
              value={range}
              onValueChange={(v) => {
                stop();
                setRange([v[0], v[1]]);
              }}
            />
            <div className="flex items-center gap-4 text-xs text-muted-foreground tabular-nums">
              <span>{tr.start} {seconds(start)}</span>
              <span>{tr.end} {seconds(end)}</span>
              <span className="font-medium text-foreground">{tr.duration} {seconds(end - start)}</span>
              <span className="ml-auto">{tr.of} {seconds(duration)}</span>
            </div>
            {note && <p className="line-clamp-2 text-xs text-muted-foreground">{note}</p>}
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          {playhead !== null ? (
            <Button variant="outline" onClick={stop} className="mr-auto">
              <Square className="size-4" />
              {s.common.stop}
            </Button>
          ) : (
            <Button variant="outline" onClick={play} disabled={!samples} className="mr-auto">
              <Play className="size-4" />
              {tr.listen}
            </Button>
          )}
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {s.common.cancel}
          </Button>
          <Button onClick={save} disabled={!samples || unchanged || saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {tr.save}
          </Button>
        </div>
      </Section>
    </div>
  );
}
