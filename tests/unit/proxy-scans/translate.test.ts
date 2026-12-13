import { it, expect } from "vitest";
import { verifyTranslation } from "../../../src/proxy-scans/translate.ts";
const french = {
  name: "Essai",
  typeLine: "Artefact",
  rulesText: "{T} : Ajoutez {U}. Piochez 2 cartes.",
};
it("requires the same symbols, quantities and paragraphs in a translation", () => {
  const source = "{T}: Add {U}. Draw 2 cards.";
  expect(verifyTranslation(source, french)).toMatchObject(french);
  for (const rulesText of [
    french.rulesText.replace("{U}", "{R}"),
    french.rulesText.replace("2", "3"),
    "",
    french.rulesText + "\nBonus",
  ]) {
    expect(() => verifyTranslation(source, { ...french, rulesText })).toThrow();
  }
});
