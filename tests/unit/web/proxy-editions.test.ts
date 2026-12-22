import { describe, expect, it } from "vitest";

import {
  canTranslateExact,
  createEditionBook,
  exactEntry,
} from "../../../src/web/proxy-editions.js";

const id = "f7314414-c2d2-48ed-af2c-764cf0207c62";
const edition = { scryfallId: id, frame: "2015", setCode: "inr", pngUrl: "https://example.test/x" };
const card = {
  name: "Champion of the Parish",
  scryfallId: id,
  workshopPrint: id,
  oracleText: "Whenever another Human enters…",
};
const french = { source: "official_scryfall_fr", rulesText: "À chaque fois qu'un autre humain…" };

describe("Éditions exactes imprimées en français", () => {
  it("garde le scan de l'édition et reprend son cadre et le texte français", () => {
    const entry = exactEntry(card, { french }, edition);
    expect(entry.french).toBe(french);
    expect(entry.classic).toMatchObject({
      scryfallId: id,
      frame: "2015",
      exactPrint: true,
      pngUrl: `https://cards.scryfall.io/png/front/f/7/${id}.png`,
    });
    expect(canTranslateExact(card, entry, edition)).toBe(true);
  });

  it("laisse le scan intact sans cadre connu ou sans texte français", () => {
    expect(canTranslateExact(card, { french }, undefined)).toBe(false);
    expect(canTranslateExact(card, { french: { rulesText: card.oracleText } }, edition)).toBe(
      false,
    );
    expect(canTranslateExact({}, { isFallback: true, french: {} }, edition)).toBe(false);
  });

  it("laisse le scan intact quand le cadre n'est pas remplaçable proprement", () => {
    const translate = (fields: object, typeLine = "Creature — Human") =>
      canTranslateExact({ ...card, typeLine }, { french }, { ...edition, ...fields });
    expect(translate({ frameEffects: ["legendary"] })).toBe(true);
    expect(translate({ frame: "2003" })).toBe(false);
    expect(translate({ borderless: true })).toBe(false);
    expect(translate({ frameEffects: ["inverted"] })).toBe(false);
    expect(translate({}, "Legendary Planeswalker — Ugin")).toBe(false);
    expect(translate({ backFace: { typeLine: "Legendary Planeswalker — Jace" } })).toBe(false);
  });

  it("ne demande chaque édition qu'une fois, et réessaie après une panne", async () => {
    let calls = 0;
    const book = createEditionBook(() => {
      calls += 1;
      return Promise.resolve(
        calls === 1
          ? Response.json({ ok: false, error: "panne" }, { status: 502 })
          : Response.json({ ok: true, editions: [edition] }),
      );
    });
    expect(await book.load([id])).toBe(false);
    expect(book.find(card)).toBeUndefined();
    expect(await book.load([id, id, undefined])).toBe(true);
    expect(await book.load([id])).toBe(false);
    expect(calls).toBe(2);
    expect(book.find(card)).toEqual(edition);
  });

  it("réutilise le catalogue partagé quand il contient déjà l'édition", () => {
    const book = createEditionBook(() => Promise.reject(new Error("inutile")));
    expect(book.find(card, { original: edition })).toBe(edition);
  });
});
