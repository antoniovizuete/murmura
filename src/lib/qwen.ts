// Qwen3-TTS catalog and request builder for mlx_audio/server.py `SpeechRequest`
// (src-tauri/server/murmura_server.py accepts the same body on Windows).
// Speakers/languages come from the models' config.json (talker_config.spk_id / codec_language_id).
// Labels live in i18n.ts.
import { t } from "./i18n";
import { IS_WINDOWS } from "./platform";

export type Variant = "base" | "custom_voice" | "voice_design";

export const VARIANTS: Variant[] = ["base", "custom_voice", "voice_design"];

const MODEL_NAMES: Record<Variant, string[]> = {
  base: ["0.6B-Base", "1.7B-Base"],
  custom_voice: ["0.6B-CustomVoice", "1.7B-CustomVoice"],
  voice_design: ["1.7B-VoiceDesign"],
};

/** MLX conversions on the Mac; the original PyTorch weights for qwen-tts on Windows. */
const modelId = (name: string) =>
  IS_WINDOWS ? `Qwen/Qwen3-TTS-12Hz-${name}` : `mlx-community/Qwen3-TTS-12Hz-${name}-bf16`;

export const MODELS = Object.fromEntries(
  Object.entries(MODEL_NAMES).map(([variant, names]) => [variant, names.map(modelId)]),
) as Record<Variant, string[]>;

/** `lang` is the speaker's native language. */
export const SPEAKERS = [
  { id: "Vivian", lang: "chinese" },
  { id: "Serena", lang: "chinese" },
  { id: "Uncle_Fu", lang: "chinese" },
  { id: "Dylan", lang: "beijing_dialect" },
  { id: "Eric", lang: "sichuan_dialect" },
  { id: "Ryan", lang: "english" },
  { id: "Aiden", lang: "english" },
  { id: "Ono_Anna", lang: "japanese" },
  { id: "Sohee", lang: "korean" },
] as const;

const LANGUAGES = [
  "auto",
  "spanish",
  "english",
  "french",
  "german",
  "italian",
  "portuguese",
  "russian",
  "chinese",
  "japanese",
  "korean",
] as const;
const DIALECTS = ["beijing_dialect", "sichuan_dialect"] as const;

/** [id, localized label] pairs. */
export const languagesFor = (variant: Variant) =>
  (variant === "custom_voice" ? [...LANGUAGES, ...DIALECTS] : LANGUAGES).map((id) => [id, t().languages[id]] as const);

export const SAMPLE_RATE = 24000;

// Defaults = Qwen3-TTS generation_config.json (same for every variant and size).
export const SAMPLING_FIELDS = [
  {
    key: "temperature",
    label: "Temperature",
    min: 0,
    max: 2,
    integer: false,
    default: "0.9",
  },
  {
    key: "top_p",
    label: "Top P",
    min: 0,
    max: 1,
    integer: false,
    default: "1.0",
  },
  {
    key: "top_k",
    label: "Top K",
    min: 0,
    max: 10_000,
    integer: true,
    default: "50",
  },
  {
    key: "repetition_penalty",
    label: "Repetition penalty",
    min: 1,
    max: 10,
    integer: false,
    default: "1.05",
  },
  {
    key: "max_tokens",
    label: "Max tokens",
    min: 1,
    max: 100_000,
    integer: true,
    default: "8192",
  },
  {
    key: "seed",
    label: "Seed",
    min: 0,
    max: 2 ** 32 - 1,
    integer: true,
    default: "",
  },
] as const;

export type SamplingKey = (typeof SAMPLING_FIELDS)[number]["key"];
export type SamplingInput = Partial<Record<SamplingKey, string>>;

/** Empty fields are omitted so the server falls back to the model's generation_config. */
export function parseSampling(input: SamplingInput): Partial<Record<SamplingKey, number>> {
  const out: Partial<Record<SamplingKey, number>> = {};
  for (const f of SAMPLING_FIELDS) {
    const raw = input[f.key]?.trim();
    if (!raw) continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < f.min || n > f.max || (f.integer && !Number.isInteger(n))) {
      throw new Error(t().errors.invalidValue(f.label, t().sampling[f.key].hint));
    }
    out[f.key] = n;
  }
  return out;
}

export type SpeechForm = {
  variant: Variant;
  model: string;
  text: string;
  language: string;
  /** base */
  refAudioPath?: string;
  refText?: string;
  /** custom_voice */
  speaker?: string;
  /** custom_voice (optional style) / voice_design (required description) */
  instruct?: string;
  sampling: SamplingInput;
  stream: boolean;
  streamingInterval: number;
};

export function buildSpeechRequest(form: SpeechForm): Record<string, unknown> {
  const text = form.text.trim();
  if (!text) throw new Error(t().errors.noText);
  const instruct = form.instruct?.trim() || undefined;

  const body: Record<string, unknown> = {
    model: form.model,
    input: text,
    lang_code: form.language || "auto",
    ...parseSampling(form.sampling),
    stream: form.stream,
    response_format: form.stream ? "pcm" : "wav",
  };
  if (form.stream) body.streaming_interval = form.streamingInterval;

  switch (form.variant) {
    case "base":
      if (!form.refAudioPath) throw new Error(t().errors.noReference);
      body.ref_audio = form.refAudioPath;
      // Without ref_text the model clones from the speaker embedding only (no ICL).
      if (form.refText?.trim()) body.ref_text = form.refText.trim();
      break;
    case "custom_voice":
      if (!form.speaker) throw new Error(t().errors.noSpeaker);
      body.voice = form.speaker;
      if (instruct) body.instruct = instruct;
      break;
    case "voice_design":
      if (!instruct) throw new Error(t().errors.noDescription);
      body.instruct = instruct;
      break;
  }
  return body;
}
