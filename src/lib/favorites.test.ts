import { describe, expect, it } from "vitest";
import { favoritesFor, matchesQuery, favoriteTarget, voiceKey, seedForVoice, type FavoriteSeed } from "./favorites";
import { DEFAULT_FORM } from "./generateForm";
import type { Generation } from "./generations";

const fav = (voice: string, seed: string, isDefault = false): FavoriteSeed => ({
  id: 1,
  voice,
  seed,
  label: "",
  isDefault,
  generationId: null,
});

describe("voiceKey", () => {
  it("keys cloned and preset voices, not designed ones", () => {
    expect(voiceKey({ variant: "base", refId: "3", speaker: "" })).toBe("ref:3");
    expect(voiceKey({ variant: "base", refId: "", speaker: "Vivian" })).toBeNull();
    expect(voiceKey({ variant: "custom_voice", refId: "3", speaker: "Vivian" })).toBe("speaker:Vivian");
    expect(voiceKey({ variant: "voice_design", refId: "3", speaker: "Vivian" })).toBeNull();
  });
});

describe("seedForVoice", () => {
  const form = (refId: string, seed: string) => ({ ...DEFAULT_FORM, refId, sampling: { ...DEFAULT_FORM.sampling, seed } });
  const favs = [fav("ref:3", "5"), fav("ref:3", "9", true), fav("ref:4", "7")];
  it("uses the new voice's default favourite", () => {
    expect(seedForVoice(form("4", "1"), form("3", "1"), favs).sampling.seed).toBe("9");
  });
  it("goes back to Random when the old seed was a favourite of the old voice", () => {
    expect(seedForVoice(form("4", "7"), form("5", "7"), favs).sampling.seed).toBe("");
  });
  it("keeps a typed seed when the new voice has no default", () => {
    const next = form("5", "1");
    expect(seedForVoice(form("4", "1"), next, favs)).toBe(next);
  });
});

describe("favoriteTarget", () => {
  const gen = (params: string | null) => ({ params }) as Generation;
  it("reads voice and seed from the stored form", () => {
    const params = JSON.stringify({ ...DEFAULT_FORM, refId: "3", sampling: { seed: "42" } });
    expect(favoriteTarget(gen(params))).toEqual({ voice: "ref:3", seed: "42" });
  });
  it("is null without params, voice or seed", () => {
    expect(favoriteTarget(gen(null))).toBeNull();
    expect(favoriteTarget(gen(JSON.stringify({ ...DEFAULT_FORM, variant: "voice_design", sampling: { seed: "1" } })))).toBeNull();
    expect(favoriteTarget(gen(JSON.stringify({ ...DEFAULT_FORM, refId: "3" })))).toBeNull();
  });
});

describe("favoritesFor", () => {
  const gen = (refId: string, seed: string) =>
    ({ params: JSON.stringify({ ...DEFAULT_FORM, refId, sampling: { seed } }) }) as Generation;
  it("matches favourites by voice and seed, once each", () => {
    const favs = [fav("ref:3", "42"), { ...fav("ref:4", "42"), id: 2 }, { ...fav("ref:3", "7"), id: 3 }];
    expect(favoritesFor([gen("3", "42"), gen("3", "42"), gen("5", "7")], favs)).toEqual([favs[0]]);
    expect(favoritesFor([{ params: null } as Generation], favs)).toEqual([]);
  });
});

describe("matchesQuery", () => {
  it("ignores case, accents and surrounding spaces", () => {
    expect(matchesQuery("Cálida", " cali ")).toBe(true);
    expect(matchesQuery("Narración", "NARRA")).toBe(true);
    expect(matchesQuery("Cálida", "fría")).toBe(false);
    expect(matchesQuery("x", "")).toBe(true);
  });
});
