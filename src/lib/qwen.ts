// Qwen3-TTS catalog and request builder for mlx_audio/server.py `SpeechRequest`.
// Speakers/languages come from the models' config.json (talker_config.spk_id / codec_language_id).

export type Variant = "base" | "custom_voice" | "voice_design";

export const VARIANTS: { id: Variant; label: string; description: string }[] = [
  { id: "base", label: "Clonar voz", description: "Base: clona una voz a partir de un audio de referencia." },
  { id: "custom_voice", label: "Voz predefinida", description: "CustomVoice: 9 voces con control de emoción y estilo." },
  { id: "voice_design", label: "Diseñar voz", description: "VoiceDesign: crea una voz a partir de una descripción." },
];

export const MODELS: Record<Variant, string[]> = {
  base: ["mlx-community/Qwen3-TTS-12Hz-0.6B-Base-bf16", "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16"],
  custom_voice: [
    "mlx-community/Qwen3-TTS-12Hz-0.6B-CustomVoice-bf16",
    "mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-bf16",
  ],
  voice_design: ["mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16"],
};

export const SPEAKERS = [
  { id: "Vivian", note: "chino" },
  { id: "Serena", note: "chino" },
  { id: "Uncle_Fu", note: "chino" },
  { id: "Dylan", note: "chino, dialecto de Pekín" },
  { id: "Eric", note: "chino, dialecto de Sichuan" },
  { id: "Ryan", note: "inglés" },
  { id: "Aiden", note: "inglés" },
  { id: "Ono_Anna", note: "japonés" },
  { id: "Sohee", note: "coreano" },
] as const;

const LANGUAGES = [
  ["auto", "Automático"],
  ["spanish", "Español"],
  ["english", "Inglés"],
  ["french", "Francés"],
  ["german", "Alemán"],
  ["italian", "Italiano"],
  ["portuguese", "Portugués"],
  ["russian", "Ruso"],
  ["chinese", "Chino"],
  ["japanese", "Japonés"],
  ["korean", "Coreano"],
] as const;
const DIALECTS = [
  ["beijing_dialect", "Chino (dialecto de Pekín)"],
  ["sichuan_dialect", "Chino (dialecto de Sichuan)"],
] as const;

export const languagesFor = (variant: Variant) => (variant === "custom_voice" ? [...LANGUAGES, ...DIALECTS] : LANGUAGES);

export const SAMPLE_RATE = 24000;

// Defaults = Qwen3-TTS generation_config.json (same for every variant and size).
export const SAMPLING_FIELDS = [
  {
    key: "temperature",
    label: "Temperature",
    hint: "0–2",
    min: 0,
    max: 2,
    integer: false,
    default: "0.9",
    help: "Aleatoriedad. Más baja: voz más estable y monótona; más alta: más expresiva, pero puede trabarse o inventar sonidos.",
  },
  {
    key: "top_p",
    label: "Top P",
    hint: "0–1",
    min: 0,
    max: 1,
    integer: false,
    default: "1.0",
    help: "Solo elige entre los tokens que suman esta probabilidad. 1 = sin recorte; bajarlo hace la voz más conservadora.",
  },
  {
    key: "top_k",
    label: "Top K",
    hint: "entero ≥ 0",
    min: 0,
    max: 10_000,
    integer: true,
    default: "50",
    help: "Solo elige entre los K tokens más probables en cada paso. Menos = más predecible.",
  },
  {
    key: "repetition_penalty",
    label: "Repetition penalty",
    hint: "≥ 1",
    min: 1,
    max: 10,
    integer: false,
    default: "1.05",
    help: "Penaliza repetir sonidos y evita bucles. Al clonar con transcripción el servidor usa como mínimo 1.5.",
  },
  {
    key: "max_tokens",
    label: "Max tokens",
    hint: "entero > 0",
    min: 1,
    max: 100_000,
    integer: true,
    default: "8192",
    help: "Longitud máxima del audio: 12 tokens ≈ 1 s, así que 8192 ≈ 11 min. Si el audio se corta, súbelo.",
  },
  {
    key: "seed",
    label: "Seed",
    hint: "entero, reproducible",
    min: 0,
    max: 2 ** 32 - 1,
    integer: true,
    default: "",
    help: "Mismo seed y mismas opciones = mismo audio. Vacío: se usa uno aleatorio, que queda guardado en el historial.",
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
      throw new Error(`${f.label}: valor no válido (${f.hint}).`);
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
  if (!text) throw new Error("Escribe el texto a sintetizar.");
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
      if (!form.refAudioPath) throw new Error("Elige una voz de referencia.");
      body.ref_audio = form.refAudioPath;
      // Without ref_text the model clones from the speaker embedding only (no ICL).
      if (form.refText?.trim()) body.ref_text = form.refText.trim();
      break;
    case "custom_voice":
      if (!form.speaker) throw new Error("Elige una voz.");
      body.voice = form.speaker;
      if (instruct) body.instruct = instruct;
      break;
    case "voice_design":
      if (!instruct) throw new Error("Describe la voz que quieres crear.");
      body.instruct = instruct;
      break;
  }
  return body;
}

/** "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16" → "1.7B · bf16" */
export function modelLabel(id: string): string {
  const m = /-(\d+(?:\.\d+)?B)-[A-Za-z]+-([A-Za-z0-9]+)$/.exec(id);
  return m ? `${m[1]} · ${m[2]}` : id;
}
