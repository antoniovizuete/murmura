import { describe, expect, it } from "vitest";
import { durationSeconds, encodeGenerationPayload, formatDuration, suggestedFileName } from "./generations";

const date = new Date(2026, 10, 29, 9, 5);

describe("suggestedFileName", () => {
  it("slugifies the voice and appends a timestamp", () => {
    expect(suggestedFileName("Marta Díaz", date)).toBe("marta-diaz-20261129-0905.wav");
  });

  it("strips characters that are unsafe in file names", () => {
    expect(suggestedFileName("../Uncle_Fu: «feliz»", date)).toBe("uncle-fu-feliz-20261129-0905.wav");
  });

  it("falls back to 'audio' and supports a uniqueness suffix", () => {
    expect(suggestedFileName("¿?", date, "-7")).toBe("audio-20261129-0905-7.wav");
  });
});

describe("duration", () => {
  it("derives seconds from 16-bit mono 24 kHz WAV size", () => {
    expect(durationSeconds(44 + 48000 * 3)).toBe(3);
    expect(durationSeconds(10)).toBe(0);
  });

  it("formats m:ss", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(65.4)).toBe("1:05");
  });
});

describe("encodeGenerationPayload", () => {
  it("prefixes the UTF-8 metadata with its byte length", () => {
    const meta = { text: "canción", variant: "base" as const, voice: "v", model: "m", params: "{}" };
    const out = encodeGenerationPayload(meta, new Uint8Array([82, 73, 70, 70]));
    const len = new DataView(out.buffer).getUint32(0, true);
    expect(JSON.parse(new TextDecoder().decode(out.slice(4, 4 + len)))).toEqual(meta);
    expect([...out.slice(4 + len)]).toEqual([82, 73, 70, 70]);
  });
});
