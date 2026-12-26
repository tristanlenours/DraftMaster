import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { CUBE_KEYS, CUBE_STRATEGIC_ADVICE } from "../../../src/web/cube-config.js";

const rootDir = resolve(import.meta.dirname, "../../..");

interface MasterCatalogJson {
  readonly cards: Record<
    string,
    {
      readonly name: string;
      readonly presentInCubes: readonly string[];
    }
  >;
}

interface RawCubeJson {
  readonly cards: {
    readonly mainboard: readonly {
      readonly details: {
        readonly oracle_id: string;
        readonly name: string;
      };
    }[];
  };
}

describe("Cube Strategic Advice Editorial Integrity", () => {
  it("covers all 6 community cubes with verified packages, signature combos, and kryptonites", async () => {
    const master = JSON.parse(
      await readFile(resolve(rootDir, "data/cards/master-cards.json"), "utf8"),
    ) as MasterCatalogJson;

    const cubeKeys = Object.values(CUBE_KEYS);
    expect(cubeKeys).toHaveLength(6);

    for (const cubeKey of cubeKeys) {
      const advice = CUBE_STRATEGIC_ADVICE[cubeKey];
      expect(advice, `missing CUBE_STRATEGIC_ADVICE for ${cubeKey}`).toBeDefined();
      expect(advice.keyPackages.length, `${cubeKey} keyPackages`).toBeGreaterThanOrEqual(4);
      expect(advice.signatureCombos.length, `${cubeKey} signatureCombos`).toBeGreaterThanOrEqual(5);
      expect(advice.kryptonites.length, `${cubeKey} kryptonites`).toBeGreaterThanOrEqual(3);

      const raw = JSON.parse(
        await readFile(resolve(rootDir, `data/cubes/${cubeKey}/cubecobra-raw.json`), "utf8"),
      ) as RawCubeJson;

      const rawNames = new Set<string>();
      for (const entry of raw.cards.mainboard) {
        rawNames.add(entry.details.name.toLowerCase());
        const canonical = master.cards[entry.details.oracle_id];
        if (canonical) rawNames.add(canonical.name.toLowerCase());
      }

      const catalogNames = new Set<string>(
        Object.values(master.cards)
          .filter((card) => card.presentInCubes.includes(cubeKey))
          .map((card) => card.name.toLowerCase()),
      );

      const references: readonly [string, string][] = [
        ...advice.keyPackages.flatMap((pkg) =>
          pkg.cards.map((name): [string, string] => [`package:${pkg.name}`, name]),
        ),
        ...advice.signatureCombos.flatMap((combo) => [
          ...combo.cards.map((name): [string, string] => [`combo:${combo.name}`, name]),
          ...combo.kryptonites.cards.map((name): [string, string] => [
            `combo-kryptonite:${combo.name}`,
            name,
          ]),
        ]),
        ...advice.kryptonites.flatMap((item) =>
          item.cards.map((name): [string, string] => [`kryptonite:${item.threat}`, name]),
        ),
      ];

      for (const [context, cardName] of references) {
        const key = cardName.toLowerCase();
        expect(
          rawNames.has(key),
          `${cubeKey} [${context}] missing from cubecobra-raw: ${cardName}`,
        ).toBe(true);
        expect(
          catalogNames.has(key),
          `${cubeKey} [${context}] missing from catalog: ${cardName}`,
        ).toBe(true);
      }
    }
  });
});
