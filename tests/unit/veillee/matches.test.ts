import { gzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { toMatch, type KnownCard } from "../../../src/veillee/matches.ts";
import type { VeilleeReport } from "../../../src/veillee/reports.ts";
import { gameId } from "../../helpers/lumen.ts";

const sheets = new Map<string, KnownCard>([
  ["elf", { name: "Elf", frenchName: "Elfe", colors: "G", land: false }],
  ["bolt", { name: "Bolt", frenchName: "", colors: "R", land: false }],
  ["grove", { name: "Grove", frenchName: "Bosquet", colors: "G", land: true }],
]);
const find = (id: string) => sheets.get(id);
const report = (
  kind: VeilleeReport["kind"],
  journal: string,
  summary: Readonly<Record<string, unknown>>,
): VeilleeReport => ({
  id: gameId(1),
  kind,
  build: "essai",
  playedAt: "2026-12-30T18:00:00.000Z",
  summary,
  body: gzipSync(journal).toString("base64"),
  images: [],
});
/** As the game writes it: one line per event, the decks by seat. */
const journal = (seat: number) =>
  [
    `Start(seed:1,decks:None,me:(${String(seat)}),engine:Some("phase [1]"))`,
    `By(player:"p",game:"${gameId(1)}",build:"essai",at:5,images:true)`,
    'Lists(level:Hard,decks:([("elf"),("elf"),("elf"),("bolt"),("basic-Green")],[("bolt")]))',
    "Said(at:3,seat:(0),message:Answer(id:(1),answer:(1),seq:1,choice:Attackers([((17),Player((1)))])))",
    "",
  ].join("\n");

describe("a game of Veillée", () => {
  const summary = {
    finished: true,
    won: true,
    turns: 9,
    word: "Belle partie",
    series: { draft: gameId(7), cube: "titou_tribal", foe: "Rémi" },
  };

  it("gives its deck, its result and the draft it comes from", () => {
    const match = toMatch(report("game", journal(0), summary), find);
    expect(match).toMatchObject({
      id: gameId(1),
      kind: "game",
      event: "Veillee_titou_tribal",
      result: "V",
      onPlay: null,
      turns: 9,
      colors: "G",
      opponentColors: "R",
      opponent: "Rémi",
      draftId: gameId(7),
      replay: null,
    });
    expect(match?.body.deck).toEqual([1, 1, 1, 2, 3]);
    expect(match?.body.cards).toEqual({
      "1": ["Elf", "Elfe", 0],
      "2": ["Bolt", "", 0],
      "3": ["Forest", "Forêt", 1],
    });
    expect(match?.body.note).toBe("Belle partie");
  });

  it("reads the deck of the player's own seat", () => {
    expect(toMatch(report("game", journal(1), summary), find)?.colors).toBe("R");
  });

  it("stays readable without decks nor series, as older versions send it", () => {
    const old = report("game", 'Start(seed:1,decks:Some(("a","b")),me:(0),engine:None)\n', {
      finished: true,
      won: null,
    });
    expect(toMatch(old, find)).toMatchObject({
      event: "Veillee",
      result: "N",
      colors: "",
      draftId: null,
      turns: null,
    });
  });

  it("is not listed when the player left before the end", () => {
    expect(toMatch(report("game", journal(0), { finished: false }), find)).toBeNull();
  });
});

describe("a draft of Veillée", () => {
  const detail = {
    picks: [
      { pack: ["elf", "bolt"], taken: "elf", advised: "bolt" },
      { pack: ["bolt"], taken: "bolt", advised: null },
      { pack: ["grove", "inconnue"], taken: "inconnue", advised: "grove" },
    ],
    deck: ["elf", "bolt"],
    basics: [0, 0, 0, 1, 2],
  };

  it("counts boosters and picks, and adds the basic lands to the deck", () => {
    const match = toMatch(
      report("draft", JSON.stringify({ detail }), { cube: "nico_candyshop" }),
      find,
    );
    expect(match).toMatchObject({
      kind: "draft",
      event: "Veillee_nico_candyshop",
      colors: "RG",
      result: null,
    });
    expect(match?.body.picks).toEqual([
      [1, 1, [1, 2], [1]],
      [1, 2, [2], [2]],
      [2, 1, [3, 4], [4]],
    ]);
    // A card without a sheet stays in its place, without a name.
    expect(match?.body.cards["4"]).toEqual(["", "", 0]);
    expect(match?.body.deck).toEqual([1, 2, 5, 6, 6]);
  });

  it("has nothing to show without a pick", () => {
    expect(toMatch(report("draft", '{"detail":{}}', {}), find)).toBeNull();
  });

  it("never lists a crash", () => {
    expect(toMatch(report("crash", "{}", {}), find)).toBeNull();
  });
});
