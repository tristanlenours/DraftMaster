import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  principleFor,
  PRO_PLAYERS,
  PRO_SOURCES,
  PRO_VOICES,
  voicesFor,
  voicesForPack,
} from "../../../src/web/pro-voices.js";

const items = join(process.cwd(), "data", "cards", "items");
const catalog = new Set(
  readdirSync(items).map(
    (file) =>
      (JSON.parse(readFileSync(join(items, file), "utf8")) as { name: string }).name.split(
        " // ",
      )[0],
  ),
);

describe("voices of the pros", () => {
  it("only talk about cards of the catalog", () => {
    const unknown = PRO_VOICES.flatMap(({ cards }) => cards).filter((name) => !catalog.has(name));

    expect(unknown).toEqual([]);
  });

  it("all come from a dated public source signed by a known player", () => {
    for (const source of Object.values(PRO_SOURCES)) {
      expect(Object.keys(PRO_PLAYERS)).toContain(source.player);
      expect(source.date).toMatch(/^20\d{2}-\d{2}-\d{2}$/u);
      expect(Boolean(source.video) !== Boolean(source.url)).toBe(true);
      if (source.url) expect(source.url).toMatch(/^https:\/\//u);
    }
  });

  it("start a video at the right second and never pass a summary off as a quote", () => {
    for (const voice of PRO_VOICES) {
      const source = PRO_SOURCES[voice.source];
      expect(source, voice.source).toBeDefined();
      expect(Number.isInteger(voice.at), voice.say).toBe(Boolean(source?.video));
      expect(voice.say).not.toMatch(/[«»"“”]/u);
      expect(voice.say.length).toBeLessThanOrEqual(200);
      expect(voice.stance === null).toBe(voice.cards.length === 0);
    }
  });

  it("gives every player a voice", () => {
    const speaking = new Set(PRO_VOICES.map(({ source }) => PRO_SOURCES[source]?.player));

    expect([...speaking].sort()).toEqual(Object.keys(PRO_PLAYERS).sort());
  });
});

describe("choosing voices", () => {
  it("puts the most recent opinion first and keeps disagreements", () => {
    expect(voicesFor("Ragavan, Nimble Pilferer").map(({ stance }) => stance)).toEqual([
      "against",
      "for",
    ]);
  });

  it("recognises a double-faced card by its front", () => {
    expect(voicesFor("Turntimber Symbiosis // Turntimber, Serpentine Wood")).toHaveLength(1);
  });

  it("lets each card speak before one speaks twice, and never repeats a voice", () => {
    const pack = voicesForPack(["Karakas", "Sol Ring", "Mana Crypt", "Forest"]);

    expect(pack.map(({ name }) => name)).toEqual(["Karakas", "Sol Ring", "Karakas", "Sol Ring"]);
    expect(new Set(pack.map(({ voice }) => voice)).size).toBe(pack.length);
  });

  it("falls back on a principle that stays the same for a given pack", () => {
    expect(voicesForPack(["Forest"])).toEqual([]);
    expect(principleFor("2026-12-26")).toBe(principleFor("2026-12-26"));
    expect(principleFor("2026-12-26").cards).toEqual([]);
  });
});
