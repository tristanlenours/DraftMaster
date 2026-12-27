import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createWorkshopStore } from "../../src/cube-workshop/store.ts";
import { createPublishedCubes } from "../../src/daily-pick/cubes.ts";
import { MIN_PICKS } from "../../src/daily-pick/pack.ts";

const cubeKey = "titou_arena_peasant_plus";
let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "peasant-list-"));
});
afterEach(async () => {
  await rm(directory, { recursive: true });
});

const load = (cube: string) => createWorkshopStore(process.cwd(), directory).load(cube);

async function readCube<T>(cube: string, file: string): Promise<T> {
  return JSON.parse(await readFile(join("data", "cubes", cube, file), "utf8")) as T;
}

describe("the Peasant list shown on the cards page", () => {
  it("holds exactly the cards of the active cube, each with a real printing", async () => {
    const { cardIndex } = await readCube<{ cardIndex: { oracleId: string }[] }>(
      cubeKey,
      "cube.json",
    );
    const { cards } = await load(cubeKey);

    expect(cards).toHaveLength(360);
    expect(cards.map((card) => card.oracleId).sort()).toEqual(
      cardIndex.map((card) => card.oracleId).sort(),
    );
    expect(cards.filter((card) => !card.scryfallId || !card.setCode || !card.imageUrl)).toEqual([]);
    expect(cards.map((card) => card.name)).toContain("Wooded Foothills");
    expect(cards.map((card) => card.name)).not.toContain("Slagwoods Bridge");
  });

  it("leaves every kept card at its place", async () => {
    const raw = await readCube<{ cards: { mainboard: { details: { oracle_id: string } }[] } }>(
      cubeKey,
      "cubecobra-raw.json",
    );
    const { cards } = await load(cubeKey);
    const moved = raw.cards.mainboard.filter(
      ({ details }, slot) => cards[slot]?.oracleId !== details.oracle_id,
    );

    expect(moved).toHaveLength(32);
  });

  it("keeps a list the guild already edited", async () => {
    const seed = await load(cubeKey);
    const edited = { ...seed, revision: 1, cards: seed.cards.slice(0, 3) };
    await mkdir(join(directory, cubeKey));
    await writeFile(join(directory, cubeKey, "1.json"), JSON.stringify(edited));

    expect((await load(cubeKey)).cards).toEqual(edited.cards);
    // Fingerprint of the CubeCobra export, stored in every revision saved before the replacements.
    expect(seed.base).toBe("9be81f998955f405d81dfa7691837787d4f8257a5e3f2d633ffa16423a20cc45");
  });

  it("does not touch the other cubes", async () => {
    const raw = await readCube<{ cards: { mainboard: { details: { oracle_id: string } }[] } }>(
      "titou_tribal",
      "cubecobra-raw.json",
    );

    expect((await load("titou_tribal")).cards.map((card) => card.oracleId)).toEqual(
      raw.cards.mainboard.map(({ details }) => details.oracle_id),
    );
  });
});

describe("the Peasant list dealt by the daily pick", () => {
  it("deals from the active cube, with enough picks to judge every new card", async () => {
    const { cardIndex } = await readCube<{ cardIndex: { oracleId: string }[] }>(
      cubeKey,
      "cube.json",
    );
    const { replacements } = await readCube<{
      replacements: { details: { oracle_id: string } }[];
    }>(cubeKey, "list-replacements.json");
    const incoming = new Set(replacements.map(({ details }) => details.oracle_id));
    const cards = await createPublishedCubes(process.cwd(), () => Promise.resolve(true)).loadCards(
      cubeKey,
    );

    expect(cards.map((card) => card.oracleId).sort()).toEqual(
      cardIndex.map((card) => card.oracleId).sort(),
    );
    const judged = cards.filter((card) => incoming.has(card.oracleId));
    expect(judged).toHaveLength(32);
    expect(judged.filter((card) => card.elo === null || card.pickCount < MIN_PICKS)).toEqual([]);
  });
});
