import { LOCALES, type LanguagePref } from "./i18n";
import { MODELS, type Variant } from "./qwen";

export type Settings = { language: LanguagePref; serverUrl: string; models: Record<Variant, string> };

export const DEFAULT_SETTINGS: Settings = {
  language: "auto",
  serverUrl: "http://localhost:8000",
  models: { base: MODELS.base[0], custom_voice: MODELS.custom_voice[0], voice_design: MODELS.voice_design[0] },
};

const KEY = "voiceclone.settings";

const validModel = (variant: Variant, value: unknown) =>
  typeof value === "string" && MODELS[variant].includes(value) ? value : DEFAULT_SETTINGS.models[variant];

export function loadSettings(storage: Pick<Storage, "getItem"> = localStorage): Settings {
  try {
    const raw: unknown = JSON.parse(storage.getItem(KEY) ?? "null");
    if (raw && typeof raw === "object") {
      const { language, serverUrl, models, model } = raw as Record<string, unknown>;
      const m = (models && typeof models === "object" ? models : {}) as Record<string, unknown>;
      return {
        language: LOCALES.includes(language as never) ? (language as LanguagePref) : "auto",
        serverUrl: typeof serverUrl === "string" && serverUrl ? serverUrl : DEFAULT_SETTINGS.serverUrl,
        models: {
          // `model` is the v1 single-model setting (always a Base model).
          base: validModel("base", m.base ?? model),
          custom_voice: validModel("custom_voice", m.custom_voice),
          voice_design: validModel("voice_design", m.voice_design),
        },
      };
    }
  } catch {
    // corrupt value: fall back to defaults
  }
  return DEFAULT_SETTINGS;
}

export function saveSettings(settings: Settings, storage: Pick<Storage, "setItem"> = localStorage) {
  storage.setItem(KEY, JSON.stringify(settings));
}
