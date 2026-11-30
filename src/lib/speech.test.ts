import { afterEach, describe, expect, it, vi } from "vitest";
import { pcmToWav, synthesize, synthesizeStream } from "./speech";

afterEach(() => vi.unstubAllGlobals());

describe("synthesize", () => {
  it("posts to /v1/audio/speech and surfaces server errors", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("Reference audio file not found", { status: 400 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(synthesize("http://localhost:8000/", { model: "m" })).rejects.toThrow(/400.*not found/);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/v1/audio/speech",
      expect.objectContaining({ method: "POST", body: '{"model":"m"}' }),
    );
  });
});

describe("synthesizeStream", () => {
  it("reassembles samples split across network chunks and returns a WAV", async () => {
    // Samples 1, -2, 300 as int16 LE, split at odd byte boundaries.
    const all = new Uint8Array(new Int16Array([1, -2, 300]).buffer);
    const chunks = [all.slice(0, 1), all.slice(1, 4), all.slice(4)];
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        chunks.forEach((ch) => c.enqueue(ch));
        c.close();
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body)));

    const got: number[] = [];
    const wav = await synthesizeStream("http://x", {}, 24000, (s) => got.push(...s));

    expect(got).toEqual([1, -2, 300]);
    expect(wav.size).toBe(44 + 6);
  });
});

describe("pcmToWav", () => {
  it("writes a mono 16-bit header with the right sizes and rate", async () => {
    const wav = pcmToWav([new Uint8Array(4), new Uint8Array(6)], 24000);
    const view = new DataView(await wav.arrayBuffer());
    const tag = (o: number) => String.fromCharCode(...new Uint8Array(view.buffer, o, 4));
    expect([tag(0), tag(8), tag(36)]).toEqual(["RIFF", "WAVE", "data"]);
    expect(view.getUint32(4, true)).toBe(36 + 10);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint32(40, true)).toBe(10);
  });
});
