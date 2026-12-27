import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import type { MasterCatalogCard } from "../../../src/cards/types.ts";

/**
 * Batch-written analyses can slip by one card when a card is skipped: every file stays valid, but
 * each text describes its neighbour. These checks compare the text with the card that carries it.
 */
const PLACEHOLDER = /^(?:Sélectionné pour |Carte de rang |Entrée dans le cube )/u;

/**
 * Written through scripts/card-knowledge.mjs, where each note carries the name of its card, then
 * reread card by card on 2026-12-27. These texts rarely repeat the name of their card.
 */
const KEYED_BY_NAME_CUBES: ReadonlySet<string> = new Set(["nico_candyshop", "papayou_cube"]);

/** Cubes whose analyses are all written: a card may no longer carry a generic sentence there. */
const FULLY_WRITTEN_CUBES: readonly string[] = [
  "cedric_cube",
  "hugues_pauper",
  "nico_candyshop",
  "papayou_cube",
  "titou_arena_peasant_plus",
  "titou_tribal",
];

/** Read and confirmed: the text describes the right card without ever naming it. */
const REVIEWED_WITHOUT_NAME: Readonly<Record<string, ReadonlySet<string>>> = {
  cedric_cube: new Set([
    "Basilisk Collar",
    "Chandra's Phoenix",
    "Dismissive Pyromancer",
    "Embereth Shieldbreaker",
    "Knight of the Ebon Legion",
    "Myr Battlesphere",
    "Nevinyrral's Disk",
    "Phyrexian Arena",
    "Plague Engineer",
    "Porcelain Legionnaire",
    "Serum Visions",
    "Sleight of Hand",
    "Solemn Simulacrum",
    "Spear of Heliod",
    "Thalia, Heretic Cathar",
    "The One Ring",
    "Timely Reinforcements",
    "Vizier of the Menagerie",
    "Worldspine Wurm",
  ]),
  hugues_pauper: new Set([
    "Alloy Myr",
    "Arcbound Tracker",
    "Armillary Sphere",
    "Bitterbow Sharpshooters",
    "Blood Ogre",
    "Bloodfell Caves",
    "Blossoming Sands",
    "Chartooth Cougar",
    "Cranial Plating",
    "Dismal Backwater",
    "Drossforge Bridge",
    "Elephant Guide",
    "Filigree Familiar",
    "Garruk's Companion",
    "Gathan Raiders",
    "Goblin Heelcutter",
    "Goldmire Bridge",
    "Gorehorn Minotaurs",
    "Grazing Gladehart",
    "Guardian of the Guildpact",
    "Havenwood Wurm",
    "Helica Glider",
    "Hungry Flames",
    "Immolating Souleater",
    "Irreverent Revelers",
    "Kitsune Blademaster",
    "Llanowar Visionary",
    "Mire Boa",
    "Nessian Asp",
    "Ornithopter of Paradise",
    "Perilous Myr",
    "Radiating Lightning",
    "Renegade Freighter",
    "River Boa",
    "Sakura-Tribe Elder",
    "Seraph of Dawn",
    "Serrated Arrows",
    "Sickleslicer",
    "Spelleater Wolverine",
    "Sphere of the Suns",
    "Splatter Thug",
    "Sylvok Lifestaff",
    "Tumble Magnet",
    "Ulamog's Crusher",
    "Vildin-Pack Outcast",
    "Viridian Longbow",
    "Vulshok Gauntlets",
    "Vulshok Morningstar",
    "Vulshok Sorcerer",
    "Wall of Roots",
    "Werebear",
  ]),
  titou_arena_peasant_plus: new Set([
    "Arni Slays the Troll",
    "Barbed Batterfist",
    "Behold the Unspeakable",
    "Blacksmith's Talent",
    "Case of the Gateway Express",
    "Environmental Scientist",
    "Foggy Swamp Spirit Keeper",
    "Gert and Old Lace, Runaways",
    "Go Nuts!",
    "Hunter's Talent",
    "Kappa Tech-Wrecker",
    "Legion Leadership",
    "Mechanized Ninja Cavalry",
    "Meltstrider's Resolve",
    "Michiko's Reign of Truth",
    "Oblivious Bookworm",
    "Patchwork Beastie",
    "Prosperous Innkeeper",
    "Ruin-Lurker Bat",
    "Rush of Inspiration",
    "Spider Manifestation",
    "Stampeding Scurryfoot",
    "Steadfast Unicorn",
    "Stubborn Burrowfiend",
    "The Mountain-king's Return",
    "Torch the Witness",
    "Uthros Psionicist",
  ]),
  titou_tribal: new Set([
    "Baleful Mastery",
    "Bloodmark Mentor",
    "Dragonlord's Servant",
    "Dragonmaster Outcast",
    "Fable of the Mirror-Breaker",
    "Master of the Wild Hunt",
    "Phyrexian Arena",
    "Pile On",
    "Preacher of the Schism",
    "Ruinous Path",
  ]),
};

const itemsDirectory = resolve("data/cards/items");

interface WrittenAnalysis {
  readonly cubeKey: string;
  readonly cardName: string;
  readonly analysis: string;
  readonly fullText: string;
}

async function readCards(): Promise<readonly MasterCatalogCard[]> {
  const files = (await readdir(itemsDirectory)).filter((file) => file.endsWith(".json"));
  return Promise.all(
    files.map(
      async (file) =>
        JSON.parse(await readFile(resolve(itemsDirectory, file), "utf8")) as MasterCatalogCard,
    ),
  );
}

async function readWrittenAnalyses(): Promise<readonly WrittenAnalysis[]> {
  return (await readCards()).flatMap((card) =>
    Object.entries(card.cubeAnalyses).flatMap(([cubeKey, { analysis, pedagogy }]) =>
      PLACEHOLDER.test(analysis)
        ? []
        : [
            {
              cubeKey,
              cardName: card.name,
              analysis,
              fullText: JSON.stringify([analysis, pedagogy]),
            },
          ],
    ),
  );
}

function shortNames(cardName: string): readonly string[] {
  return cardName.split(" // ").flatMap((face) => [face, face.split(",")[0] ?? face]);
}

function nameParts(cardName: string): readonly string[] {
  return [...shortNames(cardName), ...(cardName.match(/\p{Lu}[\p{L}'’-]{3,}/gu) ?? [])];
}

/** Longest card name that opens the text, if any. Short faces such as "Burn" are plain words. */
function openingName(text: string, names: ReadonlySet<string>): string | undefined {
  for (let length = Math.min(text.length, 45); length > 4; length -= 1) {
    const start = text.slice(0, length);
    if (names.has(start) && !/[\p{L}\p{N}']/u.test(text.charAt(length))) return start;
  }
  return undefined;
}

describe("cube analyses describe the card that carries them", () => {
  it("names its own card, unless a reader confirmed the text", async () => {
    const suspects = (await readWrittenAnalyses())
      .filter(({ cubeKey }) => !KEYED_BY_NAME_CUBES.has(cubeKey))
      .filter(({ cardName, fullText }) => !nameParts(cardName).some((n) => fullText.includes(n)))
      .filter(({ cubeKey, cardName }) => !REVIEWED_WITHOUT_NAME[cubeKey]?.has(cardName))
      .map(({ cubeKey, cardName }) => `${cubeKey}: ${cardName}`);

    expect(suspects).toEqual([]);
  });

  it("gives every card of a fully written cube its own analysis", async () => {
    const missing = (await readCards()).flatMap(({ name, presentInCubes, cubeAnalyses }) =>
      FULLY_WRITTEN_CUBES.filter((cubeKey) => {
        if (!presentInCubes.includes(cubeKey)) return false;
        const entry = cubeAnalyses[cubeKey];
        return !entry?.pedagogy || PLACEHOLDER.test(entry.analysis);
      }).map((cubeKey) => `${cubeKey}: ${name}`),
    );

    expect(missing).toEqual([]);
  });

  it("does not open with the name of another card", async () => {
    const analyses = await readWrittenAnalyses();
    const names = new Set(analyses.flatMap(({ cardName }) => shortNames(cardName)));
    const suspects = analyses.flatMap(({ cubeKey, cardName, analysis }) => {
      const opening = openingName(analysis, names);
      if (!opening || nameParts(cardName).some((name) => analysis.includes(name))) return [];
      return [`${cubeKey}: ${cardName} describes ${opening}`];
    });

    expect(suspects).toEqual([]);
  });

  it("does not give the same text to two cards of a cube", async () => {
    const owners = new Map<string, string[]>();
    for (const { cubeKey, cardName, analysis } of await readWrittenAnalyses()) {
      const key = `${cubeKey}: ${analysis}`;
      owners.set(key, [...(owners.get(key) ?? []), cardName]);
    }

    expect([...owners.values()].filter((cardNames) => cardNames.length > 1)).toEqual([]);
  });
});
