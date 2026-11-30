import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = { load: () => Promise<Blob>; label: string; className?: string; barClassName?: string; duration?: string };

// Only one row plays at a time.
let current: HTMLAudioElement | null = null;

/** Compact play/pause button with a progress bar; the audio is fetched on first play. */
export function MiniPlayer({ load, label, className, barClassName, duration }: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "paused">("idle");
  const [progress, setProgress] = useState(0);

  useEffect(
    () => () => {
      const audio = audioRef.current;
      if (!audio) return;
      audio.pause();
      URL.revokeObjectURL(audio.src);
    },
    [],
  );

  async function toggle() {
    let audio = audioRef.current;
    if (!audio) {
      setState("loading");
      try {
        audio = new Audio(URL.createObjectURL(await load()));
      } catch {
        setState("idle");
        return;
      }
      audio.ontimeupdate = () => setProgress(audio!.duration ? audio!.currentTime / audio!.duration : 0);
      audio.onpause = () => setState("paused");
      audio.onplay = () => setState("playing");
      audio.onended = () => setProgress(0);
      audioRef.current = audio;
    }
    if (audio.paused) {
      if (current && current !== audio) current.pause();
      current = audio;
      await audio.play();
    } else {
      audio.pause();
    }
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Button variant="outline" size="icon" className="size-7 shrink-0 rounded-full" aria-label={label} onClick={toggle}>
        {state === "loading" ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : state === "playing" ? (
          <Pause className="size-3.5" />
        ) : (
          <Play className="size-3.5" />
        )}
      </Button>
      <div className={cn("h-1 w-16 overflow-hidden rounded-full bg-muted", barClassName)}>
        <div className="h-full bg-primary transition-[width]" style={{ width: `${progress * 100}%` }} />
      </div>
      {duration && <span className="text-xs text-muted-foreground tabular-nums">{duration}</span>}
    </div>
  );
}
