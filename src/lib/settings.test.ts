import { describe, expect, it } from "vitest";
import { MODELS } from "./qwen";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from "./settings";

const memory = (value: string | null = null) => {
  let v = value;
  return { getItem: () => v, setItem: (_: string, next: string) => void (v = next) };
};

describe("settings", () => {
  it("round-trips saved values", () => {
    const s = memory();
    const settings: Settings = {
      language: "en",
      theme: "dark",
      serverUrl: "http://studio:9000",
      models: { base: MODELS.base[1], custom_voice: MODELS.custom_voice[1], voice_design: MODELS.voice_design[0] },
    };
    saveSettings(settings, s);
    expect(loadSettings(s)).toEqual(settings);
  });

  it("migrates the v1 single `model` into models.base", () => {
    const loaded = loadSettings(memory(JSON.stringify({ serverUrl: "http://x", model: MODELS.base[1] })));
    expect(loaded.models).toEqual({ ...DEFAULT_SETTINGS.models, base: MODELS.base[1] });
  });

  it("replaces unknown models with the variant default", () => {
    const loaded = loadSettings(memory(JSON.stringify({ models: { custom_voice: "mlx-community/gone" } })));
    expect(loaded.models.custom_voice).toBe(DEFAULT_SETTINGS.models.custom_voice);
  });

  it("replaces an unknown theme with system", () => {
    expect(loadSettings(memory(JSON.stringify({ theme: "sepia" }))).theme).toBe("system");
  });

  it("replaces an unknown language with auto", () => {
    expect(loadSettings(memory(JSON.stringify({ language: "fr" }))).language).toBe("auto");
  });

  it.each([null, "not json", "42", '{"serverUrl":1}'])("falls back to defaults for %s", (raw) => {
    expect(loadSettings(memory(raw))).toEqual(DEFAULT_SETTINGS);
  });
});
