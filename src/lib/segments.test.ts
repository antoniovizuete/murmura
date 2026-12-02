import { describe, expect, it } from "vitest";
import { splitText } from "./segments";

describe("splitText", () => {
  it("splits on blank lines, trims and drops empty paragraphs", () => {
    expect(splitText("  Uno.\nsigue\n\n\n  Dos. \r\n\r\nTres.\n \n")).toEqual(["Uno. sigue", "Dos.", "Tres."]);
  });

  it("splits long paragraphs at sentence boundaries", () => {
    const text = "Primera frase aquí. ¿Segunda frase? ¡Tercera frase! Cuarta.";
    expect(splitText(text, "es", 40)).toEqual(["Primera frase aquí. ¿Segunda frase?", "¡Tercera frase! Cuarta."]);
    expect(splitText("First one. Second one. Third one.", "en", 22)).toEqual(["First one. Second one.", "Third one."]);
  });

  it("keeps a single sentence longer than the limit whole", () => {
    const long = `${"palabra ".repeat(20).trim()}.`;
    expect(splitText(`${long} Corta.`, "es", 50)).toEqual([long, "Corta."]);
  });

  it("returns nothing for blank text", () => {
    expect(splitText(" \n\n ")).toEqual([]);
  });
});
