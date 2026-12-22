import { describe, expect, it, vi } from "vitest";

import type { CardEvaluationInput } from "../../../src/domain/coaching/index.ts";
import {
  createFinalDeckCoach,
  type ExternalFinalDeckProposal,
} from "../../../src/coach-advice/final-deck-coach.ts";

function makePool(): CardEvaluationInput[] {
  return [
    ...Array.from({ length: 30 }, (_, index) => ({
      id: `red-${String(index)}`,
      name: index < 2 ? "Lightning Bolt" : `Red Spell ${String(index)}`,
      colors: ["R"] as const,
      staticScore: 50 - index / 10,
      cmc: index % 3 === 0 ? 2 : 1,
      manaCost: index % 3 === 0 ? "{1}{R}" : "{R}",
      typeLine: "Instant",
      isLand: false,
      oracleText: "Deal 3 damage to any target.",
    })),
    ...Array.from({ length: 15 }, (_, index) => ({
      id: `green-${String(index)}`,
      name: `Green Spell ${String(index)}`,
      colors: ["G"] as const,
      staticScore: 20,
      cmc: 4,
      manaCost: "{3}{G}",
      typeLine: "Creature",
      isLand: false,
    })),
  ];
}

function validExternalProposal(): ExternalFinalDeckProposal {
  return {
    maindeckCardInstanceIds: Array.from({ length: 24 }, (_, index) => `red-${String(index)}`),
    basicLands: { Plains: 0, Island: 0, Swamp: 0, Mountain: 16, Forest: 0 },
    strategy: "Mettre la pression des le premier tour puis finir au burn.",
    primaryColors: ["R"],
    splashColors: [],
    includedReasons: [
      {
        cardInstanceIds: ["red-0", "red-1"],
        reason: "Deux exemplaires de Bolt finissent les courses.",
      },
      { cardInstanceIds: ["red-2"], reason: "Cette menace maintient la pression." },
    ],
    excludedReasons: [
      { cardInstanceIds: ["green-0"], reason: "Le splash vert fragiliserait la mana." },
      { cardInstanceIds: ["green-1"], reason: "La courbe a quatre est deja pleine." },
    ],
    manaRationale: "Seize montagnes suffisent a cette courbe tres basse monocolore.",
    landCountRationale: "La courbe culmine principalement a deux manas.",
  };
}

describe("FinalDeckCoach", () => {
  it("valide une recommandation externe de 40 cartes et recalcule ses cinq axes localement", async () => {
    const generateJson = vi.fn().mockResolvedValue({
      success: true,
      content: validExternalProposal(),
      provider: "Gemini Flash",
      model: "gemini-test",
    });
    const coach = createFinalDeckCoach({ generateJson });

    const recommendation = await coach.recommend({
      cubeKey: "titou_tribal",
      snapshotId: "titou_tribal@test",
      pool: makePool(),
    });

    expect(recommendation.source).toBe("external");
    expect(recommendation.promptVersion).toBe("final-deck-coach@2");
    expect(recommendation.provider).toBe("Gemini Flash");
    expect(recommendation.maindeckCardInstanceIds).toHaveLength(24);
    expect(recommendation.sideboardCardInstanceIds).toHaveLength(21);
    expect(recommendation.totalCardCount).toBe(40);
    expect(recommendation.landCount).toBe(16);
    expect(Object.values(recommendation.evaluation.radar).every(Number.isFinite)).toBe(true);
  });

  it("montre des identifiants courts au modele et retrouve les instances du pool", async () => {
    const proposal = validExternalProposal();
    const pool = makePool().map((card) => ({ ...card, id: `titou_tribal:uuid:${card.id}` }));
    const short = (id: string) =>
      `c${String(pool.findIndex((card) => card.id.endsWith(`:${id}`)) + 1)}`;
    const shorten = (reasons: ExternalFinalDeckProposal["includedReasons"]) =>
      reasons.map((item) => ({ ...item, cardInstanceIds: item.cardInstanceIds.map(short) }));
    const generateJson = vi.fn().mockResolvedValue({
      success: true,
      content: {
        ...proposal,
        maindeckCardInstanceIds: proposal.maindeckCardInstanceIds.map(short),
        includedReasons: shorten(proposal.includedReasons),
        excludedReasons: shorten(proposal.excludedReasons),
      },
      provider: "DeepSeek",
    });

    const recommendation = await createFinalDeckCoach({ generateJson }).recommend({
      cubeKey: "titou_tribal",
      snapshotId: "titou_tribal@test",
      pool,
    });

    expect(generateJson.mock.calls[0]?.[1]).not.toContain("titou_tribal:uuid:");
    expect(recommendation.source).toBe("external");
    expect(recommendation.maindeckCardInstanceIds[0]).toBe("titou_tribal:uuid:red-0");
    expect(recommendation.excludedReasons[0]?.cardInstanceIds).toEqual([
      "titou_tribal:uuid:green-0",
    ]);
  });

  async function recommendFrom(change: Partial<ExternalFinalDeckProposal>) {
    const generateJson = vi.fn().mockResolvedValue({
      success: true,
      content: { ...validExternalProposal(), ...change },
      provider: "DeepSeek",
    });
    return createFinalDeckCoach({ generateJson }).recommend({
      cubeKey: "titou_tribal",
      snapshotId: "titou_tribal@test",
      pool: makePool(),
    });
  }
  const reds = (count: number) =>
    Array.from({ length: count }, (_, index) => `red-${String(index)}`);

  it("complete localement une liste bien choisie mais mal comptee", async () => {
    const result = await recommendFrom({
      maindeckCardInstanceIds: reds(19),
      excludedReasons: [{ cardInstanceIds: ["red-20"], reason: "Trop lente." }],
    });

    expect(result.source).toBe("external");
    // Best remaining cards in the deck colours, never one the Coach set aside.
    expect(result.maindeckCardInstanceIds).toEqual([...reds(20), "red-21", "red-22", "red-23"]);
    expect(result.basicLands).toEqual({ Plains: 0, Island: 0, Swamp: 0, Mountain: 17, Forest: 0 });
    expect(result.landCountRationale).toContain("17 terrains");
  });

  it("repartit les terrains de base selon les proportions du Coach", async () => {
    const result = await recommendFrom({
      primaryColors: ["R", "G"],
      basicLands: { Plains: 0, Island: 0, Swamp: 0, Mountain: 9, Forest: 3 },
    });

    expect(result.source).toBe("external");
    expect(result.basicLands).toEqual({ Plains: 0, Island: 0, Swamp: 0, Mountain: 12, Forest: 4 });
  });

  it("remplace une explication qui annonce un autre nombre de terrains", async () => {
    const wrong = await recommendFrom({ landCountRationale: "24 terrains au total." });
    expect(wrong.landCount).toBe(16);
    expect(wrong.landCountRationale).toBe("Le Coach retient 16 terrains pour cette courbe.");
    const right = await recommendFrom({ landCountRationale: "16 terrains, courbe basse." });
    expect(right.landCountRationale).toBe("16 terrains, courbe basse.");
  });

  it("refuse une liste qui recopie le pool au lieu de choisir", async () => {
    const result = await recommendFrom({
      maindeckCardInstanceIds: makePool()
        .slice(0, 40)
        .map((card) => card.id),
      basicLands: { Plains: 0, Island: 0, Swamp: 0, Mountain: 0, Forest: 0 },
      excludedReasons: [],
    });

    expect(result.source).toBe("fallback");
    expect(result.fallbackReason).toBe("INVALID_EXTERNAL_RECOMMENDATION");
  });

  it("rejette une carte fabriquee et rend le meme repli local legal", async () => {
    const invalid = validExternalProposal();
    const generateJson = vi.fn().mockResolvedValue({
      success: true,
      content: {
        ...invalid,
        maindeckCardInstanceIds: [...invalid.maindeckCardInstanceIds.slice(0, 23), "invented"],
      },
      provider: "DeepSeek",
      model: "deepseek-test",
    });
    const coach = createFinalDeckCoach({ generateJson });
    const request = {
      cubeKey: "titou_tribal",
      snapshotId: "titou_tribal@test",
      pool: makePool(),
    } as const;

    const invalidExternal = await coach.recommend(request);
    const unavailable = await createFinalDeckCoach().recommend(request);

    expect(invalidExternal.source).toBe("fallback");
    expect(invalidExternal.fallbackReason).toBe("INVALID_EXTERNAL_RECOMMENDATION");
    expect(invalidExternal.maindeckCardInstanceIds).not.toContain("invented");
    expect(invalidExternal.maindeckCardInstanceIds).toEqual(unavailable.maindeckCardInstanceIds);
    expect(invalidExternal.basicLands).toEqual(unavailable.basicLands);
    expect(invalidExternal.totalCardCount).toBe(40);
  });
});
