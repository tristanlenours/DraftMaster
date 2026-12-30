import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { loadCoachContext } from "../../../src/cubes/coach-context.ts";

const rootDir = resolve(process.cwd());

describe("CoachContext", () => {
  it("loads one snapshot-bound Titou context for Veillée and the cube pages", async () => {
    const loaded = await loadCoachContext(rootDir, "titou_tribal");

    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;

    const context = loaded.value;
    expect(context.contextVersion).toBe("coach-context@1");
    expect(context.cubeKey).toBe("titou_tribal");
    expect(context.snapshotId).toBe("titou_tribal@2026-02-24.1");
    expect(context.provenance.snapshotSha256).toMatch(/^[0-9a-f]{64}$/u);
    expect(context.provenance.profileSourceSha256).toMatch(/^[0-9a-f]{64}$/u);
    expect(context.provenance.archetypeModelVersion).toBe("archetype-synergy@2");
    expect(context.provenance.catalogCardCount).toBe(2559);

    const unresolved = context.snapshot.cards.filter(
      (card) => context.catalog.getCardByOracleId(card.oracleId) === undefined,
    );
    expect(unresolved).toEqual([]);

    const goblins = context.synergyProfile?.archetypes.find(
      (archetype) => archetype.id === "titou:tribal_goblins",
    );
    expect(goblins).toBeDefined();
    expect(goblins?.requiredFamilies?.map(({ id }) => id)).toEqual([
      "payoff",
      "support",
      "density",
    ]);

    const affinityByName = new Map(goblins?.affinities?.map((card) => [card.name, card]));
    expect(affinityByName.get("Pashalik Mons")?.families).toContain("support");
    expect(affinityByName.get("Skirk Prospector")?.families).toContain("density");
    expect(affinityByName.get("Goblin Grenade")?.roles).not.toContain("body");
    expect(affinityByName.get("Goblin Grenade")?.families).not.toContain("density");
    expect(affinityByName.get("Cabal Slaver")?.roles).not.toContain("body");
    expect(affinityByName.get("Cabal Slaver")?.families).not.toContain("density");

    const avacyn = context.catalog.getCardByName("Archangel Avacyn");
    expect(avacyn?.scryfallId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
    );
    expect(avacyn?.manaCost).toBe("{3}{W}{W}");
    expect(avacyn?.oracleText).toContain("transform Archangel Avacyn");

    const greenSunsZenith = context.catalog.getCardByName("Green Sun's Zenith");
    expect(greenSunsZenith).toMatchObject({ cmc: 1, manaCost: "{X}{G}" });
  });
});
