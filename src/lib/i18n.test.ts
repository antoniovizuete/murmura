import { describe, expect, it } from "vitest";
import { resolveLocale } from "./i18n";

describe("resolveLocale", () => {
  it.each([
    ["auto", "es-ES", "es"],
    ["auto", "es", "es"],
    ["auto", "en-US", "en"],
    ["auto", "fr-FR", "en"],
    ["es", "en-US", "es"],
    ["en", "es-ES", "en"],
  ] as const)("%s with system %s → %s", (pref, system, expected) => {
    expect(resolveLocale(pref, system)).toBe(expected);
  });
});
