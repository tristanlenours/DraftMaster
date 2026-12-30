import { describe, expect, it } from "vitest";

import {
  analyzeDraftMindset,
  CUBE_DRAFT_PRINCIPLES,
  evaluatePack,
  formatMindsetPromptBlock,
  isCheapInteraction,
  isEarlyRamp,
  isFixingLand,
  isFreeCard,
  type CardEvaluationInput,
} from "../../../src/domain/coaching/index.ts";
import { getUnifiedDraftAdvice } from "../../../src/coach-advice/draft-coach-service.ts";
import { buildDraftAdvicePrompt } from "../../../src/coach-advice/draft-advice-prompt.ts";
import {
  answerDraftRequest,
  CUBE_DRAFT_PRINCIPLES as ENGINE_PRINCIPLES,
  table,
  tableMindset,
} from "../../../src/mtgcoachdraft/index.ts";

function spell(
  id: string,
  name: string,
  colors: readonly ("W" | "U" | "B" | "R" | "G")[],
  cmc: number,
  staticScore = 36,
  extra: Partial<CardEvaluationInput> = {},
): CardEvaluationInput {
  return {
    id,
    name,
    colors,
    cmc,
    staticScore,
    isLand: false,
    ...extra,
  };
}

describe("Cube Draft Mindset (portable domain module)", () => {
  it("exposes all 9 concise French Cube drafting principles", () => {
    expect(CUBE_DRAFT_PRINCIPLES).toHaveLength(9);
    expect(ENGINE_PRINCIPLES).toBe(CUBE_DRAFT_PRINCIPLES);
    for (const principle of CUBE_DRAFT_PRINCIPLES) {
      expect(principle.title.length).toBeGreaterThan(5);
      expect(principle.summary.length).toBeGreaterThan(20);
    }
  });

  it("classifies free cards, early ramp, cheap interaction, and fixing lands", () => {
    expect(
      isFreeCard(
        spell("cascade", "Bloodbraid Elf", ["R", "G"], 4, 36, {
          oracleText: "Cascade (You may cast that card without paying its mana cost.)",
        }),
      ),
    ).toBe(false);
    expect(isFreeCard(spell("b1", "Mishra's Bauble", [], 0, 38))).toBe(true);
    expect(isFreeCard(spell("b2", "Gitaxian Probe", ["U"], 1, 36, { manaCost: "{U/P}" }))).toBe(
      true,
    );
    expect(
      isFreeCard({
        id: "b3",
        name: "Boseiju, Who Endures",
        colors: [],
        isLand: true,
        producesColors: ["G"],
        staticScore: 40,
        oracleText: "Channel — {1}{G}, Discard Boseiju: Destroy target artifact or enchantment.",
      }),
    ).toBe(true);
    expect(
      isFreeCard(
        spell("b4", "Snuff Out", ["B"], 4, 38, {
          oracleText:
            "If you control a Swamp, you may pay 4 life rather than pay this spell's mana cost.",
        }),
      ),
    ).toBe(true);

    expect(
      isEarlyRamp(
        spell("r1", "Llanowar Elves", ["G"], 1, 38, {
          producesColors: ["G"],
          oracleText: "{T}: Add {G}.",
        }),
      ),
    ).toBe(true);
    expect(isEarlyRamp(spell("r2", "Primeval Titan", ["G"], 6, 42))).toBe(false);

    expect(
      isCheapInteraction(
        spell("i1", "Fatal Push", ["B"], 1, 40, {
          oracleText: "Destroy target creature if it has mana value 2 or less.",
        }),
      ),
    ).toBe(true);
    expect(isCheapInteraction(spell("i2", "Murder", ["B"], 3, 25))).toBe(false);

    expect(
      isFixingLand({
        id: "l1",
        name: "Badlands",
        colors: [],
        isLand: true,
        producesColors: ["B", "R"],
        staticScore: 41,
      }),
    ).toBe(true);
  });

  it("flags free cards with zero opportunity cost when offered near the top", () => {
    const bauble = spell("bauble", "Mishra's Bauble", [], 0, 39);
    const filler = spell("filler", "Hill Giant", ["R"], 4, 24);
    const analysis = analyzeDraftMindset({
      priorPool: [],
      offeredCards: [bauble, filler],
      packNumber: 1,
      pickNumber: 3,
    });

    expect(analysis.signals.some((s) => s.id === "free-cards")).toBe(true);
    expect(analysis.primaryCue?.id).toBe("free-cards");
    expect(analysis.primaryCue?.message).toContain("Mishra's Bauble");
  });

  it("warns against heavy 4+ drops without ramp, but stays quiet with enough ramp", () => {
    const heavyPool = [
      spell("p1", "Red Four A", ["R"], 4, 36),
      spell("p2", "Red Four B", ["R"], 4, 36),
      spell("p3", "Red Five", ["R"], 5, 37),
      spell("p4", "Black Four", ["B"], 4, 37),
      spell("p5", "Black Two", ["B"], 2, 36),
    ];
    const topHeavy = spell("o1", "Glorybringer", ["R"], 5, 40);
    const cheapAlt = spell("o2", "Cut Down", ["B"], 1, 38, {
      oracleText: "Destroy target creature with total power and toughness 5 or less.",
    });

    const withoutRamp = analyzeDraftMindset({
      priorPool: heavyPool,
      offeredCards: [topHeavy, cheapAlt],
      packNumber: 2,
      pickNumber: 3,
    });
    expect(withoutRamp.signals.some((s) => s.id === "heavy-without-ramp")).toBe(true);
    expect(withoutRamp.primaryCue?.message).toContain("Cut Down");
    const oneRamp = analyzeDraftMindset({
      priorPool: [
        ...heavyPool,
        spell("ring", "Sol Ring", [], 1, 50, { oracleText: "{T}: Add {C}{C}." }),
      ],
      offeredCards: [topHeavy, cheapAlt],
      packNumber: 2,
      pickNumber: 3,
    });
    expect(oneRamp.primaryCue?.message).toContain("un seul accélérateur");
    expect(oneRamp.primaryCue?.title).not.toContain("sans accélération");

    const rampPool = [
      ...heavyPool,
      spell("rm1", "Mox Ruby", [], 0, 50, { producesColors: ["R"] }),
      spell("rm2", "Talisman", [], 2, 36, { producesColors: ["R", "B"] }),
    ];
    const withRamp = analyzeDraftMindset({
      priorPool: rampPool,
      offeredCards: [topHeavy, cheapAlt],
      packNumber: 2,
      pickNumber: 3,
    });
    expect(withRamp.signals.some((s) => s.id === "heavy-without-ramp")).toBe(false);
  });

  it("flags securing 2-color mana before splashing when dual count is low", () => {
    const rakdosPool = [
      spell("p1", "Bolt", ["R"], 1, 42),
      spell("p2", "Inti", ["R"], 2, 40),
      spell("p3", "Laelia", ["R"], 3, 39),
      spell("p4", "Thoughtseize", ["B"], 1, 44),
      spell("p5", "Push", ["B"], 1, 40),
      spell("p6", "Bowmasters", ["B"], 2, 45),
    ];
    const badlands: CardEvaluationInput = {
      id: "badlands",
      name: "Badlands",
      colors: [],
      isLand: true,
      producesColors: ["B", "R"],
      staticScore: 41,
    };
    const midSpell = spell("o2", "Mid Threat", ["R"], 3, 37);

    const evaluated = evaluatePack({
      packNumber: 2,
      pickNumber: 2,
      priorPool: rakdosPool,
      offeredCards: [badlands, midSpell],
    });
    const analysis = analyzeDraftMindset({
      priorPool: rakdosPool,
      offeredCards: [badlands, midSpell],
      evaluated,
      packNumber: 2,
      pickNumber: 2,
    });

    expect(analysis.signals.some((s) => s.id === "mana-before-splash")).toBe(true);
    expect(analysis.signals.find((s) => s.id === "mana-before-splash")?.message).toContain(
      "Badlands",
    );
  });

  it("flags saturated 3-drop slots and wheel discipline in early picks", () => {
    const saturatedPool = [
      spell("p1", "Three A", ["R"], 3, 36),
      spell("p2", "Three B", ["R"], 3, 36),
      spell("p3", "Three C", ["R"], 3, 36),
      spell("p4", "Three D", ["B"], 3, 36),
      spell("p5", "Three E", ["B"], 3, 36),
    ];
    const anotherThree = spell("o1", "Another Three", ["R"], 3, 38);
    const cheapSpell = spell("o2", "Chain Lightning", ["R"], 1, 37, {
      oracleText: "Chain Lightning deals 3 damage to any target.",
    });
    const heavyWheel = spell("o3", "Multicolor Four", ["R", "B"], 4, 36);

    const analysis = analyzeDraftMindset({
      priorPool: saturatedPool,
      offeredCards: [anotherThree, cheapSpell, heavyWheel],
      packNumber: 2,
      pickNumber: 4,
    });

    expect(analysis.signals.some((s) => s.id === "multi-spell-curve")).toBe(true);
    expect(analysis.signals.some((s) => s.id === "wheel-discipline")).toBe(true);
  });

  it("flags committing to one plan when tempted off-color mid-draft", () => {
    const gruulPool = [
      spell("p1", "Bolt", ["R"], 1, 42),
      spell("p2", "Ragavan", ["R"], 1, 46),
      spell("p3", "Inti", ["R"], 2, 40),
      spell("p4", "Elf", ["G"], 1, 38),
      spell("p5", "Bristly Bill", ["G"], 2, 41),
      spell("p6", "Questing Beast", ["G"], 4, 39),
    ];
    const onColor = spell("o1", "Chain Lightning", ["R"], 1, 38);
    const offColorBomb = spell("o2", "Force of Will", ["U"], 5, 47);

    const evaluated = evaluatePack({
      packNumber: 2,
      pickNumber: 4,
      priorPool: gruulPool,
      offeredCards: [onColor, offColorBomb],
    });
    const analysis = analyzeDraftMindset({
      priorPool: gruulPool,
      offeredCards: [onColor, offColorBomb],
      evaluated,
      packNumber: 2,
      pickNumber: 4,
    });

    expect(analysis.signals.some((s) => s.id === "commit-to-plan")).toBe(true);
  });

  it("formats a compact prompt block with principles and active signals", () => {
    const block = formatMindsetPromptBlock({
      primaryCue: {
        id: "free-cards",
        priority: 82,
        title: "Carte gratuite",
        message: "Mishra's Bauble fluidifie le deck.",
      },
      signals: [
        {
          id: "free-cards",
          priority: 82,
          title: "Carte gratuite",
          message: "Mishra's Bauble fluidifie le deck.",
        },
      ],
    });
    expect(block).toContain("PRINCIPES DE DRAFT CUBE");
    expect(block).toContain("SIGNAUX TACTIQUES DÉTECTÉS");
    expect(block).toContain("Mishra's Bauble");
  });
});

describe("MTGCoachDraft & DraftMaster mindset wiring", () => {
  it("keeps table() unchanged and exposes tableMindset() for MTGClient / Veillée", () => {
    const cube = {
      cubeKey: "test_cube",
      scoringProfile: {},
      synergyProfile: { archetypes: [] },
      cards: [
        { id: "0", oracleId: "c0", name: "Mishra's Bauble", colors: [], cmc: 0, staticScore: 40 },
        {
          id: "1",
          oracleId: "c1",
          name: "Hill Giant",
          colors: ["R"] as const,
          cmc: 4,
          staticScore: 22,
        },
      ],
    };
    const scores = table(cube)([], [0, 1]);
    expect(scores[0]?.score).toBe(40);
    expect(scores[0]?.rank).toBe(1);

    const mindset = tableMindset(cube)([], [0, 1]);
    expect(scores[0]?.cue).toBe(mindset.primaryCue?.title);
    expect(scores[1]?.cue).toBeUndefined();
    expect(mindset.primaryCue?.id).toBe("free-cards");
    expect(mindset.primaryCue?.cardIds).toEqual(["0"]);
  });

  it("only attaches mindset to answerDraftRequest when explicitly requested (ABI v1 compatible)", () => {
    const offered = [
      {
        id: 101,
        name: "Mishra's Bauble",
        note: 7.5,
        cmc: 0,
        manaCost: "{0}",
        colors: [],
        land: false,
        produces: [],
      },
      {
        id: 102,
        name: "Hill Giant",
        note: 3.0,
        cmc: 4,
        manaCost: "{3}{R}",
        colors: ["R"],
        land: false,
        produces: [],
      },
    ];
    const baseReq = {
      v: 1,
      id: "req-1",
      calibration: "arena-powered@1",
      items: [{ pack: 1, pick: 2, offered, pool: [] }],
    };

    const legacy = answerDraftRequest(baseReq, () => undefined);
    expect(legacy.items[0]?.mindset).toBeUndefined();

    const withMindset = answerDraftRequest({ ...baseReq, mindset: true }, () => undefined);
    expect(withMindset.items[0]?.mindset?.primaryCue?.id).toBe("free-cards");
    expect(withMindset.items[0]?.mindset?.primaryCue?.cardIds).toEqual(["101"]);
  });

  it("attaches mindset in DraftMaster getUnifiedDraftAdvice and draft prompt", async () => {
    const bauble = spell("bauble", "Mishra's Bauble", [], 0, 42);
    const giant = spell("giant", "Hill Giant", ["R"], 4, 24);
    const advice = await getUnifiedDraftAdvice({
      packCards: [bauble, giant],
      priorPool: [],
      packNumber: 1,
      pickNumber: 2,
      skipLlm: true,
    });
    expect(advice.mindset?.primaryCue?.id).toBe("free-cards");

    const prompt = buildDraftAdvicePrompt(
      [
        {
          grpId: 1,
          name: "Mishra's Bauble",
          manaCost: "{0}",
          cmc: 0,
          rarity: 2,
          colors: [],
          isLand: false,
          imageUrl: "",
          powerScore: 42,
        },
      ],
      [],
      1,
      2,
      { mindset: advice.mindset },
    );
    expect(prompt.system).toContain("PRINCIPES DE DRAFT CUBE");
    expect(prompt.user).toContain("RÉFLEXES CUBE DÉTECTÉS");
  });
});
