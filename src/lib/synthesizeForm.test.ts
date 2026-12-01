import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FORM, type GenerateForm } from "./generateForm";
import { synthesizeForm } from "./synthesizeForm";

vi.mock("./references", () => ({ referenceAudioPath: vi.fn().mockResolvedValue("/cache/ref-1.wav") }));

afterEach(() => vi.unstubAllGlobals());

const ref = { id: 1, name: "Marta", refText: "Hola, soy Marta.", format: "wav" as const };
const ctx = { serverUrl: "http://localhost:8000", model: "m", reference: ref };
const form: GenerateForm = { ...DEFAULT_FORM, text: " Buenos días. ", refId: "1", stream: true };
const posted = (f: ReturnType<typeof vi.fn>) => JSON.parse(f.mock.calls[0][1].body as string);

describe("synthesizeForm", () => {
  it("clones with the cached reference, never streams and records a random seed", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Blob(["RIFF"])));
    vi.stubGlobal("fetch", fetchMock);

    const { blob, meta } = await synthesizeForm(form, ctx);
    const body = posted(fetchMock);
    expect(body).toMatchObject({ model: "m", input: "Buenos días.", ref_audio: "/cache/ref-1.wav", ref_text: ref.refText, stream: false });
    expect(typeof body.seed).toBe("number");
    expect(blob.size).toBe(4);
    expect(meta).toMatchObject({ text: "Buenos días.", variant: "base", voice: "Marta", model: "m" });
    expect(JSON.parse(meta.params).sampling.seed).toBe(String(body.seed));
  });

  it("keeps an explicit seed", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("RIFF"));
    vi.stubGlobal("fetch", fetchMock);
    await synthesizeForm({ ...form, sampling: { ...form.sampling, seed: "42" } }, ctx);
    expect(posted(fetchMock).seed).toBe(42);
  });

  it("fails without a reference for cloning and surfaces server errors", async () => {
    await expect(synthesizeForm(form, { ...ctx, reference: undefined })).rejects.toThrow();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("boom", { status: 500 })));
    await expect(synthesizeForm(form, ctx)).rejects.toThrow(/500/);
  });

  it("propagates aborts", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("aborted", "AbortError")));
    await expect(synthesizeForm(form, ctx, AbortSignal.abort())).rejects.toThrow(/aborted/);
  });
});
