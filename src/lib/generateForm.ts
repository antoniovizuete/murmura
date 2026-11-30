import { SAMPLING_FIELDS, VARIANTS, type SamplingInput, type Variant } from "./qwen";

/** Everything the Generate page needs to reproduce a generation (stored with each one in the history). */
export type GenerateForm = {
  variant: Variant;
  refId: string;
  useTranscript: boolean;
  speaker: string;
  styleInstruct: string;
  voiceDescription: string;
  language: string;
  text: string;
  sampling: SamplingInput;
  stream: boolean;
  streamingInterval: string;
};

export const DEFAULT_FORM: GenerateForm = {
  variant: "base",
  refId: "",
  useTranscript: true,
  speaker: "",
  styleInstruct: "",
  voiceDescription: "",
  language: "auto",
  text: "",
  sampling: Object.fromEntries(SAMPLING_FIELDS.filter((f) => f.default).map((f) => [f.key, f.default])),
  stream: false,
  streamingInterval: "0.5",
};

/** Same range the server accepts (0 … 2³²−1). */
export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/** A random seed guaranteed to differ from `seed`. */
export function otherSeed(seed: string, next = randomSeed): number {
  let s = next();
  while (String(s) === seed) s = next();
  return s;
}

/** Restores a stored form; unknown/invalid fields fall back to defaults. Null if unusable. */
export function parseParams(json: string | null | undefined): GenerateForm | null {
  if (!json) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!VARIANTS.some((v) => v.id === r.variant)) return null;

  const str = (k: keyof GenerateForm) => (typeof r[k] === "string" ? (r[k] as string) : (DEFAULT_FORM[k] as string));
  const bool = (k: keyof GenerateForm) => (typeof r[k] === "boolean" ? (r[k] as boolean) : (DEFAULT_FORM[k] as boolean));
  // Missing keys meant "model default" before v0.3, which is exactly DEFAULT_FORM.
  const sampling: SamplingInput = { ...DEFAULT_FORM.sampling };
  if (r.sampling && typeof r.sampling === "object") {
    const s = r.sampling as Record<string, unknown>;
    for (const f of SAMPLING_FIELDS) if (typeof s[f.key] === "string") sampling[f.key] = s[f.key] as string;
  }
  return {
    variant: r.variant as Variant,
    refId: str("refId"),
    useTranscript: bool("useTranscript"),
    speaker: str("speaker"),
    styleInstruct: str("styleInstruct"),
    voiceDescription: str("voiceDescription"),
    language: str("language"),
    text: str("text"),
    sampling,
    stream: bool("stream"),
    streamingInterval: str("streamingInterval"),
  };
}
