import { describe, expect, it } from "vitest";

import { decksToPrint } from "../../../src/web/tournament-print.js";

const print = (oracleId: string, printingId: string) => ({
  oracleId,
  printingId,
  name: oracleId,
  setCode: "tst",
  collectorNumber: "1",
  lang: "en",
  doubleFaced: false,
});
const cube = (provider: string) => ({
  payload: { source: { provider }, cards: [print("bolt", "bolt-a"), print("bolt", "bolt-b")] },
});
const deck = (cards: { name: string; oracleId?: string; count?: number }[]) => ({
  cards,
  basicLands: { Mountain: 8 },
});

describe("Impression des decks d'un tournoi", () => {
  it("imprime les éditions exactes de la liste physique, une par exemplaire", () => {
    const { cards, basicLands } = decksToPrint(cube("DraftMaster"), [
      deck([{ name: "Bolt", oracleId: "bolt" }]),
      deck([
        { name: "Bolt", oracleId: "bolt" },
        { name: "Ajoutée à la main", count: 2 },
      ]),
    ]);
    expect(cards.map((card) => card.workshopPrint)).toEqual(["bolt-a", "bolt-b", undefined]);
    expect(cards[2]).toMatchObject({ name: "Ajoutée à la main", count: 2 });
    expect(basicLands).toEqual({ Mountain: 16 });
  });

  it("laisse choisir l'image d'un cube publié et accepte un deck vide", () => {
    const published = decksToPrint(cube("CubeCobra"), [deck([{ name: "Bolt", oracleId: "bolt" }])]);
    expect(published.cards).toEqual([{ name: "Bolt", oracleId: "bolt" }]);
    expect(decksToPrint(null, [{}])).toEqual({ cards: [], basicLands: {} });
  });
});
