import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import { CardCatalog, validateMasterCatalogJson } from "../../../src/cards/card-catalog.ts";
import {
  createUntappedScore,
  createCubeCobraScore,
  harmonize17LandsGihWr,
  harmonizeFallbackHeuristic,
} from "../../../src/cards/power-harmonizer.ts";
import { CubeMetaRegistry, validateCubeMetaJson } from "../../../src/cubes/cube-meta.ts";

const rootDir = process.cwd();

describe("Master Card & Cube Referential System", () => {
  describe("Power Harmonizer", () => {
    it("creates native Untapped score with 1.0 confidence and proper clamping", () => {
      const normal = createUntappedScore(38.4);
      expect(normal.score).toBe(38.4);
      expect(normal.source).toBe("untapped");
      expect(normal.harmonizationDegree).toBe("native");
      expect(normal.confidence).toBe(1.0);

      const high = createUntappedScore(60.0);
      expect(high.score).toBe(55.0);

      const low = createUntappedScore(0.5);
      expect(low.score).toBe(1.0);
    });

    it("harmonizes 17Lands GIH WR with calibrated_high degree", () => {
      // 55% WR baseline maps to 28.0 (Gold start)
      const baseline = harmonize17LandsGihWr(0.55);
      expect(baseline.score).toBe(28.0);
      expect(baseline.source).toBe("17lands_normalized");
      expect(baseline.harmonizationDegree).toBe("calibrated_high");
      expect(baseline.confidence).toBe(0.85);

      // 65% WR bomb maps to Fire tier (46.0)
      const bomb = harmonize17LandsGihWr(65.0);
      expect(bomb.score).toBe(46.0);
      expect(bomb.rawSourceScore).toBe(65.0);

      // 45% WR weak card maps to 10.0 (Bronze)
      const weak = harmonize17LandsGihWr(0.45);
      expect(weak.score).toBe(10.0);
    });

    it("records CubeCobra Elo without pretending Elo alone determines the score", () => {
      const score = createCubeCobraScore(1500, 36.4);
      expect(score.score).toBe(36.4);
      expect(score.rawSourceScore).toBe(1500);
      expect(score.source).toBe("cubecobra_elo");
      expect(score.harmonizationDegree).toBe("calibrated_medium");
      expect(score.confidence).toBe(0.6);
    });

    it("provides fallback heuristic scores with lower confidence", () => {
      const fallback = harmonizeFallbackHeuristic("gold", 1.5);
      expect(fallback.score).toBe(33.0);
      expect(fallback.source).toBe("expert_heuristic");
      expect(fallback.harmonizationDegree).toBe("fallback");
      expect(fallback.confidence).toBe(0.5);
    });
  });

  describe("Master Card Catalog Contract & Functionality", () => {
    it("loads and validates the reference master catalog", async () => {
      const filePath = resolve(rootDir, "data/cards/master-cards.json");
      const loadResult = await CardCatalog.fromFile(filePath);
      expect(loadResult.ok).toBe(true);

      if (loadResult.ok) {
        const catalog = loadResult.value;
        expect(catalog.totalCards).toBeGreaterThanOrEqual(545);

        // Check cards in Titou Tribal
        const titouCards = catalog.getCardsInCube("titou_tribal");
        expect(titouCards.length).toBeGreaterThanOrEqual(540);

        // Check cards in Nico Candyshop
        const nicoCards = catalog.getCardsInCube("nico_candyshop");
        expect(nicoCards.length).toBeGreaterThanOrEqual(5);

        // Lookup by name
        const solRing = catalog.getCardByName("Sol Ring");
        expect(solRing).toBeDefined();
        expect(solRing?.presentInCubes).not.toContain("titou_tribal");
        expect(solRing?.presentInCubes).toContain("nico_candyshop");
        expect(solRing?.powerScore.source).toBe("untapped");
        expect(solRing?.powerScore.score).toBe(54);

        const bolt = catalog.getCardByName("Lightning Bolt");
        expect(bolt).toBeDefined();
        expect(bolt?.presentInCubes).toContain("titou_tribal");
        expect(bolt?.presentInCubes).toContain("nico_candyshop");

        // Lookup archetype cards
        const angelCards = catalog.getCardsForArchetype("titou_tribal", "titou:tribal_angels");
        expect(angelCards.length).toBeGreaterThan(0);
      }
    });

    it("rejects schema violations in master catalog", () => {
      const invalidJson = JSON.stringify({
        schemaVersion: 1,
        generatedAt: "2026-09-05T00:00:00Z",
        cardCount: 1,
        cards: {
          invalid_card: {
            oracleId: "not-a-uuid",
            name: "Invalid",
          },
        },
      });
      const result = validateMasterCatalogJson(invalidJson);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("SCHEMA_VALIDATION_FAILED");
      }
    });
  });

  describe("Cube Meta Registry Contract & Functionality", () => {
    it("loads and validates the Titou Tribal cube meta definition", async () => {
      const filePath = resolve(rootDir, "data/cubes/titou_tribal/cube-meta.json");
      const loadResult = await CubeMetaRegistry.fromFile(filePath);
      expect(loadResult.ok).toBe(true);

      if (loadResult.ok) {
        const registry = loadResult.value;
        expect(registry.cubeKey).toBe("titou_tribal");
        expect(registry.meta.powerTier).toBe("synergy_unpowered");
        expect(registry.meta.scoringProfile.tribalSynergyMultiplier).toBe(2.2);

        const angelsArch = registry.getArchetype("titou:tribal_angels");
        expect(angelsArch).toBeDefined();
        expect(angelsArch?.keyCards.length).toBeGreaterThan(0);
      }
    });

    it("loads and validates Nico's Candyshop cube meta definition", async () => {
      const filePath = resolve(rootDir, "data/cubes/nico_candyshop/cube-meta.json");
      const loadResult = await CubeMetaRegistry.fromFile(filePath);
      expect(loadResult.ok).toBe(true);

      if (loadResult.ok) {
        const registry = loadResult.value;
        expect(registry.cubeKey).toBe("nico_candyshop");
        expect(registry.meta.powerTier).toBe("powered_vintage");
        expect(registry.meta.scoringProfile.comboSynergyMultiplier).toBe(2.5);

        const stormArch = registry.getArchetype("nico:storm_combo");
        expect(stormArch).toBeDefined();
        expect(stormArch?.category).toBe("combo");
      }
    });

    it("rejects invalid cube meta json", () => {
      const invalid = JSON.stringify({
        schemaVersion: 1,
        cubeKey: "invalid!",
        cardCount: 50, // min is 180
      });
      const result = validateCubeMetaJson(invalid);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("SCHEMA_VALIDATION_FAILED");
      }
    });
  });
});
