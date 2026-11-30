import { describe, expect, it } from "vitest";
import { DEFAULT_FORM, otherSeed, parseParams, randomSeed, type GenerateForm } from "./generateForm";

describe("parseParams", () => {
  it("round-trips a stored form", () => {
    const form: GenerateForm = {
      ...DEFAULT_FORM,
      variant: "custom_voice",
      speaker: "Vivian",
      styleInstruct: "Alegre",
      text: "Hola",
      sampling: { ...DEFAULT_FORM.sampling, temperature: "0.8", seed: "42" },
      stream: true,
    };
    expect(parseParams(JSON.stringify(form))).toEqual(form);
  });

  it("fills missing or mistyped fields with defaults and drops unknown sampling keys", () => {
    const parsed = parseParams(JSON.stringify({ variant: "base", text: 3, sampling: { seed: "1", evil: "x", top_k: 5 } }));
    expect(parsed).toEqual({ ...DEFAULT_FORM, sampling: { ...DEFAULT_FORM.sampling, seed: "1" } });
  });

  it("defaults every sampling field except seed", () => {
    expect(DEFAULT_FORM.sampling).toEqual({
      temperature: "0.9",
      top_p: "1.0",
      top_k: "50",
      repetition_penalty: "1.05",
      max_tokens: "8192",
    });
  });

  it.each([null, "", "not json", "[]", '{"variant":"nope"}'])("returns null for %s", (json) => {
    expect(parseParams(json)).toBeNull();
  });
});

describe("otherSeed", () => {
  it("retries until the seed differs", () => {
    const values = [7, 7, 9];
    expect(otherSeed("7", () => values.shift()!)).toBe(9);
  });
});

describe("randomSeed", () => {
  it("is an unsigned 32-bit integer", () => {
    const s = randomSeed();
    expect(Number.isInteger(s) && s >= 0 && s <= 2 ** 32 - 1).toBe(true);
  });
});
