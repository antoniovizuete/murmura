import { describe, expect, it } from "vitest";
import { encodeWav, mixToMono, peaks, sliceSeconds } from "./audioEdit";

describe("mixToMono", () => {
  it("averages channels and passes mono through", () => {
    const mono = new Float32Array([0.5]);
    expect(mixToMono([mono])).toBe(mono);
    expect([...mixToMono([new Float32Array([1, 0]), new Float32Array([0, -1])])]).toEqual([0.5, -0.5]);
  });
});

describe("sliceSeconds", () => {
  const s = Float32Array.from({ length: 10 }, (_, i) => i);
  it("cuts by seconds and clamps to the track", () => {
    expect([...sliceSeconds(s, 10, 0.2, 0.5)]).toEqual([2, 3, 4]);
    expect([...sliceSeconds(s, 10, -1, 5)]).toEqual([...s]);
    expect(sliceSeconds(s, 10, 0.8, 0.3).length).toBe(0);
  });
});

describe("encodeWav", () => {
  it("writes a 16-bit mono WAV with clipped samples", async () => {
    const wav = new DataView(await encodeWav(new Float32Array([0, 1, -1, 2]), 24000).arrayBuffer());
    expect(wav.byteLength).toBe(44 + 8);
    expect(wav.getUint32(24, true)).toBe(24000);
    expect([0, 1, 2, 3].map((i) => wav.getInt16(44 + i * 2, true))).toEqual([0, 32767, -32768, 32767]);
  });
});

describe("peaks", () => {
  it("returns the max absolute value per bucket", () => {
    expect(peaks(new Float32Array([0.1, -0.9, 0.3, 0.2]), 2).map((p) => +p.toFixed(2))).toEqual([0.9, 0.3]);
  });
});
