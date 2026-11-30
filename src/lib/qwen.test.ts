import { describe, expect, it } from "vitest";
import { buildSpeechRequest, languagesFor, modelLabel, MODELS, parseSampling, type SpeechForm } from "./qwen";

const base: SpeechForm = {
  variant: "base",
  model: MODELS.base[0],
  text: " Hola ",
  language: "spanish",
  refAudioPath: "/cache/ref-1.wav",
  refText: " Esto es mi voz. ",
  sampling: {},
  stream: false,
  streamingInterval: 0.5,
};

describe("buildSpeechRequest", () => {
  it("base with transcript → ICL clone, wav, no voice/instruct", () => {
    expect(buildSpeechRequest({ ...base, instruct: "ignored", speaker: "Ryan" })).toEqual({
      model: MODELS.base[0],
      input: "Hola",
      lang_code: "spanish",
      stream: false,
      response_format: "wav",
      ref_audio: "/cache/ref-1.wav",
      ref_text: "Esto es mi voz.",
    });
  });

  it("base without transcript omits ref_text (speaker-embedding clone)", () => {
    expect(buildSpeechRequest({ ...base, refText: "  " })).not.toHaveProperty("ref_text");
  });

  it("custom_voice sends voice and optional instruct, never ref audio", () => {
    const body = buildSpeechRequest({ ...base, variant: "custom_voice", speaker: "Vivian", instruct: " Muy alegre " });
    expect(body).toMatchObject({ voice: "Vivian", instruct: "Muy alegre" });
    expect(body).not.toHaveProperty("ref_audio");
    expect(buildSpeechRequest({ ...base, variant: "custom_voice", speaker: "Ryan" })).not.toHaveProperty("instruct");
  });

  it("voice_design requires a description", () => {
    expect(() => buildSpeechRequest({ ...base, variant: "voice_design" })).toThrow(/Describe/);
    expect(buildSpeechRequest({ ...base, variant: "voice_design", instruct: "Voz grave" })).toMatchObject({
      instruct: "Voz grave",
    });
  });

  it.each([
    ["empty text", { text: " " }],
    ["base without audio", { refAudioPath: "" }],
    ["custom_voice without speaker", { variant: "custom_voice" as const }],
  ])("rejects %s", (_, patch) => {
    expect(() => buildSpeechRequest({ ...base, ...patch })).toThrow();
  });

  it("streaming switches to pcm and sends the interval", () => {
    expect(buildSpeechRequest({ ...base, stream: true, streamingInterval: 0.32 })).toMatchObject({
      stream: true,
      response_format: "pcm",
      streaming_interval: 0.32,
    });
  });

  it("defaults language to auto", () => {
    expect(buildSpeechRequest({ ...base, language: "" })).toMatchObject({ lang_code: "auto" });
  });
});

describe("parseSampling", () => {
  it("omits empty fields and parses numbers", () => {
    expect(parseSampling({ temperature: "0.7", top_k: "", seed: " 42 " })).toEqual({ temperature: 0.7, seed: 42 });
  });

  it.each([
    { temperature: "abc" },
    { top_p: "1.5" },
    { top_k: "2.5" },
    { max_tokens: "0" },
    { seed: "-1" },
  ])("rejects %o", (input) => {
    expect(() => parseSampling(input)).toThrow();
  });
});

describe("languagesFor", () => {
  it("offers dialects only for custom_voice", () => {
    const ids = (v: Parameters<typeof languagesFor>[0]) => languagesFor(v).map(([id]) => id);
    expect(ids("custom_voice")).toContain("sichuan_dialect");
    expect(ids("base")).not.toContain("sichuan_dialect");
  });
});

describe("modelLabel", () => {
  it("shortens known ids and passes others through", () => {
    expect(modelLabel(MODELS.custom_voice[1])).toBe("1.7B · bf16");
    expect(modelLabel("some/other-model")).toBe("some/other-model");
  });
});
