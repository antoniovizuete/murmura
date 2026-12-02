/** Longer paragraphs are split at sentence boundaries: Qwen3-TTS degrades on long inputs. */
export const MAX_CHARS = 500;

/** Packs sentences into chunks of at most `max` chars; a single longer sentence stays whole. */
function packSentences(sentences: string[], max: number): string[] {
  const out: string[] = [];
  let current = "";
  for (const s of sentences) {
    if (current && current.length + 1 + s.length > max) {
      out.push(current);
      current = s;
    } else {
      current = current ? `${current} ${s}` : s;
    }
  }
  if (current) out.push(current);
  return out;
}

/** Pasted text → segments: one per paragraph (blank-line separated), long ones split by sentences. */
export function splitText(text: string, locale = "es", max = MAX_CHARS): string[] {
  const segmenter = new Intl.Segmenter(locale, { granularity: "sentence" });
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .flatMap((p) =>
      p.length <= max
        ? [p]
        : packSentences(
            [...segmenter.segment(p)].map((s) => s.segment.trim()).filter(Boolean),
            max,
          ),
    );
}
