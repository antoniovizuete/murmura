import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

type Props = { lines: string[]; empty: string; className?: string };

/** Terminal-style log that sticks to the bottom unless the user has scrolled up to read. */
export function LogView({ lines, empty, className }: Props) {
  const ref = useRef<HTMLPreElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    if (pinned.current) ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [lines]);

  return (
    <pre
      ref={ref}
      onScroll={(e) => {
        const el = e.currentTarget;
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}
      className={cn(
        "h-64 overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-zinc-300",
        className,
      )}
    >
      {lines.length ? lines.join("\n") : <span className="text-zinc-500">{empty}</span>}
    </pre>
  );
}
