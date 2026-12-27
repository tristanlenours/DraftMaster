import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  analysisForCube,
  hasFullAnalysis,
  isGenericText,
  MAYBEBOARD_VERDICTS,
  parseKnowledge,
  parseQuadrants,
  stalePartners,
  withCuratorNotes,
} from "../../../scripts/lib/card-knowledge.mjs";

const cubesDir = join(process.cwd(), "data", "cubes");
const readJson = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));

const NOTE = `# étude
@Goblin Bombardment
s|Transforme chaque créature en un point de dégât, sans payer de mana.
q|30 40 45 35
a|Le meilleur exutoire à sacrifices du cube, et une façon de finir la partie.
h|La poser avant les échanges, puis garder les créatures condamnées pour elle.
+|Blood Artist|Sacrifice|Deux points par créature au lieu d'un seul.
+|Absent Card|Sacrifice|Cette carte n'est pas dans le cube.
-|Disenchant|Retrait|Un seul sort défait tout le plan.
v|storm:il tombe à zéro avant de partir
`;
const context = {
  cubeNames: new Set(["Goblin Bombardment", "Blood Artist", "Disenchant"]),
  archetypeNames: new Map([["nico:storm_combo", "Storm"]]),
  isLand: false,
};

describe("studying a card", () => {
  it("turns a note into the analysis of one cube, without the partners it does not play", () => {
    const [note] = parseKnowledge(NOTE);
    const { dropped, ...analysis } = analysisForCube(note, "nico_candyshop", context);

    expect(note?.summary).toMatch(/^Transforme/u);
    expect(dropped).toEqual(["Absent Card"]);
    expect(analysis.pedagogy.keySynergies.map(({ cardName }) => cardName)).toEqual([
      "Blood Artist",
    ]);
    expect(analysis.pedagogy.matchups?.favorable).toEqual([
      "Storm : il tombe à zéro avant de partir",
    ]);
    expect(hasFullAnalysis(analysis)).toBe(true);
  });

  it("refuses a note without a partner in the cube", () => {
    const [note] = parseKnowledge(NOTE);

    expect(() =>
      analysisForCube(note, "nico_candyshop", {
        ...context,
        cubeNames: new Set(["Goblin Bombardment"]),
      }),
    ).toThrow(/no partner/u);
  });

  it("refuses lines it cannot read and strengths outside the scale", () => {
    expect(() => parseKnowledge("@Card\nz|clé inconnue")).toThrow(/unknown key/u);
    expect(() => parseQuadrants("5 30 30 30")).toThrow(/four numbers/u);
    expect(parseQuadrants("10 25 30 50")).toEqual({
      opening: 1,
      developing: 2.5,
      parity: 3,
      behind: 5,
    });
  });

  it("points out the partners that left the cube", () => {
    const [note] = parseKnowledge(NOTE);
    const analysis = analysisForCube(note, "nico_candyshop", context);

    expect(stalePartners(analysis, context.cubeNames)).toEqual([]);
    expect(stalePartners(analysis, new Set(["Blood Artist"]))).toEqual(["Disenchant"]);
  });
});

describe("maybeboard verdicts", () => {
  const suggestion = { card: { name: "Cloudgoat Ranger" }, rationale: "Calculée" };

  it("join a suggestion and leave the others as they were", () => {
    const curatorNote = { verdict: "tester", note: "Quatre corps pour cinq manas dans ce cube." };
    const other = { card: { name: "Other Card" }, rationale: "Calculée" };

    expect(
      withCuratorNotes([suggestion, other], { notes: { "Cloudgoat Ranger": curatorNote } }),
    ).toEqual([{ ...suggestion, curatorNote }, other]);
    expect(withCuratorNotes([suggestion], undefined)).toEqual([suggestion]);
  });

  it("are refused without a known verdict or a real sentence", () => {
    for (const curatorNote of [
      { verdict: "peut-être", note: "Quatre corps pour cinq manas dans ce cube." },
      { verdict: "tester", note: "Bien." },
    ])
      expect(() =>
        withCuratorNotes([suggestion], { notes: { "Cloudgoat Ranger": curatorNote } }),
      ).toThrow(/Cloudgoat Ranger/u);
  });

  it.each(readdirSync(cubesDir))("of %s are published with its suggestions", (cubeKey) => {
    const { notes } = readJson(join(cubesDir, cubeKey, "maybeboard-notes.json")) as {
      notes: Record<string, { verdict: string; note: string }>;
    };
    const { maybeboard } = readJson(join(cubesDir, cubeKey, "cube-suggestions.json")) as {
      maybeboard: { card: { name: string }; curatorNote?: { verdict: string; note: string } }[];
    };

    for (const { verdict, note } of Object.values(notes)) {
      expect(MAYBEBOARD_VERDICTS).toContain(verdict);
      expect(isGenericText(note), note).toBe(false);
    }
    for (const { card, curatorNote } of maybeboard)
      expect(curatorNote, card.name).toEqual(notes[card.name]);
  });
});
