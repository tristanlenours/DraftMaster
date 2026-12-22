import { describe, it, expect } from "vitest";
import {
  generateCubeUpgradeProposals,
  generateCubeMaybeboard,
  generateCubeSuggestionsReport,
  type MaybeboardSuggestion,
} from "../../../src/cards/cube-upgrade-advisor.ts";
import type { CardFunctionalRole, MasterCatalogCard } from "../../../src/cards/types.ts";

describe("Cube Upgrade Advisor", () => {
  const mockTargetCard: MasterCatalogCard = {
    oracleId: "target-1",
    slug: "shocking-strike",
    name: "Shocking Strike",
    cmc: 2,
    colors: ["R"],
    colorIdentity: ["R"],
    typeLine: "Instant",
    types: ["Instant"],
    subtypes: [],
    oracleText: "Deal 2 damage to target creature.",
    isLand: false,
    keywords: [],
    producesColors: [],
    presentInCubes: ["titou_tribal"],
    powerScore: {
      score: 14,
      source: "untapped",
      harmonizationDegree: "native",
      confidence: 1,
      updatedAt: "2026-01-01T00:00:00Z",
    },
    objectiveAnalysis: {
      summary: "Weak removal",
      roles: ["situational_removal"],
      floorRating: 1,
      ceilingRating: 2,
      tempoImpact: "low",
      quadrantStrengths: { opening: 2, developing: 2, parity: 1, behind: 1 },
    },
    cubeAnalyses: {
      titou_tribal: {
        cubeKey: "titou_tribal",
        fit: "filler",
        tier: "F",
        archetypes: ["titou:tribal_goblins"],
        synergyTags: ["burn"],
        scoreModifier: 0,
        analysis: "Outdated removal spell.",
      },
    },
  };

  const mockTargetTribalAnalysis = {
    cubeKey: "titou_tribal",
    fit: "filler",
    tier: "F",
    archetypes: ["titou:tribal_goblins"],
    synergyTags: ["burn"],
    scoreModifier: 0,
    analysis: "Outdated removal spell.",
  } satisfies MasterCatalogCard["cubeAnalyses"][string];

  const mockCandidateUpgrade: MasterCatalogCard = {
    oracleId: "cand-1",
    slug: "lightning-bolt",
    name: "Lightning Bolt",
    cmc: 1,
    colors: ["R"],
    colorIdentity: ["R"],
    typeLine: "Instant",
    types: ["Instant"],
    subtypes: [],
    oracleText: "Lightning Bolt deals 3 damage to any target.",
    isLand: false,
    keywords: [],
    producesColors: [],
    presentInCubes: ["nico_candyshop"], // absent from titou_tribal
    powerScore: {
      score: 54,
      source: "untapped",
      harmonizationDegree: "native",
      confidence: 1,
      updatedAt: "2026-01-01T00:00:00Z",
    },
    objectiveAnalysis: {
      summary: "Premier burn spell",
      roles: ["premium_removal"],
      floorRating: 5,
      ceilingRating: 5,
      tempoImpact: "high",
      quadrantStrengths: { opening: 5, developing: 5, parity: 4, behind: 4 },
    },
    cubeAnalyses: {},
  };

  const mockPauperIllegalRare: MasterCatalogCard = {
    oracleId: "rare-1",
    slug: "fable-of-the-mirror-breaker",
    name: "Fable of the Mirror-Breaker",
    cmc: 3,
    colors: ["R"],
    colorIdentity: ["R"],
    typeLine: "Enchantment — Saga",
    types: ["Enchantment"],
    subtypes: ["Saga"],
    oracleText: "Create a 2/2 Goblin Shaman token...",
    isLand: false,
    keywords: [],
    producesColors: [],
    presentInCubes: ["nico_candyshop"],
    powerScore: {
      score: 50,
      source: "untapped",
      harmonizationDegree: "native",
      confidence: 1,
      updatedAt: "2026-01-01T00:00:00Z",
    },
    objectiveAnalysis: {
      summary: "Powerful saga",
      roles: ["engine", "card_advantage"],
      floorRating: 4,
      ceilingRating: 5,
      tempoImpact: "high",
      quadrantStrengths: { opening: 3, developing: 5, parity: 5, behind: 4 },
    },
    cubeAnalyses: {},
  };

  const mockMeta = {
    cubeKey: "titou_tribal",
    activeSnapshotId: "titou_tribal@test",
    archetypes: [
      {
        id: "titou:tribal_goblins",
        name: "Rakdos Gobelins Aggro & Burn",
        primaryColors: ["R"],
        splashColors: ["B"],
        creatureTypes: ["Goblin"],
        keyCards: [],
        supportCards: [],
      },
    ],
  };

  const mockRunContext = {
    generatedAt: "2026-09-20T00:00:00.000Z",
    catalog: {
      id: "test-catalog",
      version: "1",
      sha256: "catalog-hash",
      license: "test-license",
      method: "test-method",
    },
    releaseMetadata: {
      id: "test-releases",
      version: "1",
      sha256: "release-hash",
      license: "test-license",
      method: "test-method",
    },
    benchmarks: {
      id: "test-benchmarks",
      version: "1",
      sha256: "benchmark-hash",
      license: "test-license",
      method: "test-method",
    },
    cubeCobra: {
      id: "test-cubecobra",
      version: "1",
      sha256: "cubecobra-hash",
      license: "test-license",
      method: "test-method",
    },
  };

  describe("1-to-1 Upgrade Matching (Poste pour poste)", () => {
    it("suggests a strictly superior card of compatible color and lower/equal CMC", () => {
      const catalog = [mockTargetCard, mockCandidateUpgrade];
      const upgrades = generateCubeUpgradeProposals("titou_tribal", catalog, mockMeta);

      expect(upgrades).toHaveProperty("Shocking Strike");
      const proposal = upgrades["Shocking Strike"];
      expect(proposal).toBeDefined();
      if (!proposal) throw new Error("Expected proposal to be defined");
      expect(proposal.suggestedCard.name).toBe("Lightning Bolt");
      expect(proposal.scoreDelta).toBe(40); // 54 - 14
      expect(proposal.swapType).toBe("strict_upgrade");
      expect(proposal.reason).toMatch(/coût|mana|dégâts|retrait/i);
    });

    it("does not suggest cards that are already present in the cube", () => {
      const cardAlreadyInCube: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        presentInCubes: ["titou_tribal"],
      };
      const catalog = [mockTargetCard, cardAlreadyInCube];
      const upgrades = generateCubeUpgradeProposals("titou_tribal", catalog, mockMeta);

      expect(upgrades["Shocking Strike"]).toBeUndefined();
    });

    it("does not suggest cards of incompatible colors", () => {
      const blueCard: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        colors: ["U"],
        colorIdentity: ["U"],
      };
      const catalog = [mockTargetCard, blueCard];
      const upgrades = generateCubeUpgradeProposals("titou_tribal", catalog, mockMeta);

      expect(upgrades["Shocking Strike"]).toBeUndefined();
    });

    describe("slot-for-slot guardrails", () => {
      const multicolorTarget: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "multicolor-target",
        name: "Rakdos Removal",
        cmc: 2,
        colors: ["B", "R"],
        colorIdentity: ["B", "R"],
        powerScore: { ...mockTargetCard.powerScore, score: 15 },
      };
      const removalCandidate = (
        name: string,
        overrides: Partial<MasterCatalogCard> & { score?: number } = {},
      ): MasterCatalogCard => {
        const { score = 35, ...cardOverrides } = overrides;
        return {
          ...mockCandidateUpgrade,
          oracleId: `cand-${name}`,
          name,
          cmc: 2,
          powerScore: { ...mockCandidateUpgrade.powerScore, score },
          ...cardOverrides,
        };
      };

      it("never replaces a two-color card with a mono-color card", () => {
        const monoColorCandidate = removalCandidate("Efficient Red Removal", {
          colors: ["R"],
          colorIdentity: ["R"],
          score: 50,
        });

        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [multicolorTarget, monoColorCandidate],
          mockMeta,
        );

        expect(upgrades[multicolorTarget.name]).toBeUndefined();
      });

      it("replaces a two-color card with a card of the same color pair", () => {
        const goldCandidate = removalCandidate("Rakdos Charm Upgrade", {
          colors: ["R", "B"],
          colorIdentity: ["R", "B"],
        });

        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [multicolorTarget, goldCandidate],
          mockMeta,
        );

        expect(upgrades[multicolorTarget.name]?.suggestedCard.name).toBe(goldCandidate.name);
      });

      it("never replaces a mono-color card with a multicolor card", () => {
        const goldCandidate = removalCandidate("Gold Removal", {
          colors: ["B", "R"],
          colorIdentity: ["B", "R"],
          score: 50,
        });

        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [mockTargetCard, goldCandidate],
          mockMeta,
        );

        expect(upgrades[mockTargetCard.name]).toBeUndefined();
      });

      it("rejects a noncreature replacement two mana away from the slot", () => {
        const fourDrop = { ...mockTargetCard, cmc: 4 };
        const twoDrop = removalCandidate("Cheap Removal", { colors: ["R"], cmc: 2, score: 54 });
        const sixDrop = removalCandidate("Expensive Removal", { colors: ["R"], cmc: 6, score: 54 });

        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [fourDrop, twoDrop, sixDrop],
          mockMeta,
        );

        expect(upgrades[fourDrop.name]).toBeUndefined();
      });

      it("accepts a one-mana-more replacement only when the power gain is worth it", () => {
        // target score 14: +10 is not enough for a slower curve, +13 is.
        const marginal = removalCandidate("Marginal Three Drop", {
          colors: ["R"],
          cmc: 3,
          score: 25, // above the interesting-card floor, but only +11
        });
        const worthIt = removalCandidate("Worth It Three Drop", {
          colors: ["R"],
          cmc: 3,
          score: 27,
        });

        const rejected = generateCubeUpgradeProposals(
          "titou_tribal",
          [mockTargetCard, marginal],
          mockMeta,
        );
        const accepted = generateCubeUpgradeProposals(
          "titou_tribal",
          [mockTargetCard, worthIt],
          mockMeta,
        );

        expect(rejected[mockTargetCard.name]).toBeUndefined();
        expect(accepted[mockTargetCard.name]?.suggestedCard.name).toBe(worthIt.name);
        expect(accepted[mockTargetCard.name]?.reason).toMatch(/Un mana de plus/);
      });

      it("prefers a same-cost replacement over a comparable one-mana-more card", () => {
        const sameCost = removalCandidate("Same Cost Removal", {
          colors: ["R"],
          cmc: 2,
          score: 40,
        });
        const pricier = removalCandidate("Pricier Removal", { colors: ["R"], cmc: 3, score: 42 });

        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [mockTargetCard, pricier, sameCost],
          mockMeta,
        );

        expect(upgrades[mockTargetCard.name]?.suggestedCard.name).toBe(sameCost.name);
      });

      it("assigns each suggested card to a single slot", () => {
        const secondTarget: MasterCatalogCard = {
          ...mockTargetCard,
          oracleId: "target-2",
          name: "Other Weak Burn",
          powerScore: { ...mockTargetCard.powerScore, score: 12 },
        };
        const best = removalCandidate("Best Burn", { colors: ["R"], score: 50 });
        const second = removalCandidate("Second Burn", { colors: ["R"], score: 40 });

        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [mockTargetCard, secondTarget, best, second],
          mockMeta,
        );

        const suggested = Object.values(upgrades).map((u) => u.suggestedCard.name);
        expect(suggested.sort()).toEqual(["Best Burn", "Second Burn"]);
      });

      it("prefers a candidate sharing the slot's archetype synergies", () => {
        const synergyCandidate = removalCandidate("Burn Synergy Card", {
          colors: ["R"],
          score: 38,
          cubeAnalyses: {
            nico_candyshop: {
              cubeKey: "nico_candyshop",
              fit: "support",
              archetypes: [],
              synergyTags: ["burn"],
              scoreModifier: 0,
              analysis: "Burn payoff.",
            },
          },
        });
        const genericCandidate = removalCandidate("Generic Strong Card", {
          colors: ["R"],
          score: 40,
        });

        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [mockTargetCard, genericCandidate, synergyCandidate],
          mockMeta,
        );

        const proposal = upgrades[mockTargetCard.name];
        expect(proposal?.suggestedCard.name).toBe(synergyCandidate.name);
        expect(proposal?.rankingFactors).toContainEqual({ key: "synergy_overlap", points: 3 });
        expect(proposal?.rankingFactors.some((f) => f.key === "archetype_match")).toBe(true);
      });

      it("uses peer-cube oracle tags for a recent card analysed in none of our cubes", () => {
        const recentImport = removalCandidate("Recent Peer Burn", {
          colors: ["R"],
          score: 38,
          presentInCubes: [],
          cubeAnalyses: {},
        });
        const genericCandidate = removalCandidate("Generic Strong Card", {
          colors: ["R"],
          score: 40,
        });

        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [mockTargetCard, genericCandidate, recentImport],
          mockMeta,
          undefined,
          undefined,
          undefined,
          new Map([["recent peer burn", ["burn", "removal"]]]),
        );

        const proposal = upgrades[mockTargetCard.name];
        expect(proposal?.suggestedCard.name).toBe(recentImport.name);
        expect(proposal?.rankingFactors).toContainEqual({ key: "synergy_overlap", points: 3 });
      });

      it("rejects a creature from another tribe that cannot serve the slot's archetype", () => {
        const goblinTarget: MasterCatalogCard = {
          ...mockTargetCard,
          name: "Goblin Creature Slot",
          typeLine: "Creature — Goblin",
          types: ["Creature"],
          subtypes: ["Goblin"],
          oracleText: "Haste",
        };
        const elfCandidate = removalCandidate("Stronger Elf", {
          colors: ["R"],
          typeLine: "Creature — Elf",
          types: ["Creature"],
          subtypes: ["Elf"],
          oracleText: "Trample",
          score: 50,
        });

        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [goblinTarget, elfCandidate],
          mockMeta,
        );

        expect(upgrades[goblinTarget.name]).toBeUndefined();
      });
    });

    it("enforces Pauper legality when recommending for hugues_pauper", () => {
      const targetPauperCard: MasterCatalogCard = {
        ...mockTargetCard,
        presentInCubes: ["hugues_pauper"],
        cubeAnalyses: {
          hugues_pauper: {
            cubeKey: "hugues_pauper",
            fit: "filler",
            tier: "F",
            archetypes: [],
            synergyTags: [],
            scoreModifier: 0,
            analysis: "Underwhelming",
          },
        },
      };

      // mockPauperIllegalRare has rarity rare, not Pauper legal
      const catalog = [targetPauperCard, mockPauperIllegalRare];
      const pauperMeta = { cubeKey: "hugues_pauper", archetypes: [] };
      const upgrades = generateCubeUpgradeProposals("hugues_pauper", catalog, pauperMeta);

      expect(upgrades[targetPauperCard.name]).toBeUndefined();
    });

    it("prioritizes matching creature types in tribal cubes", () => {
      const goblinTarget: MasterCatalogCard = {
        ...mockTargetCard,
        name: "Raging Goblin",
        typeLine: "Creature — Goblin",
        types: ["Creature"],
        subtypes: ["Goblin"],
        cmc: 1,
        powerScore: { ...mockTargetCard.powerScore, score: 12 },
      };

      const nonTribalCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        name: "Monastery Swiftspear",
        typeLine: "Creature — Human Monk",
        types: ["Creature"],
        subtypes: ["Human", "Monk"],
        cmc: 1,
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 36 },
      };

      const goblinCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        name: "Goblin Guide",
        typeLine: "Creature — Goblin Scout",
        types: ["Creature"],
        subtypes: ["Goblin", "Scout"],
        cmc: 1,
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const catalog = [goblinTarget, nonTribalCandidate, goblinCandidate];
      const upgrades = generateCubeUpgradeProposals("titou_tribal", catalog, mockMeta);

      const goblinProposal = upgrades["Raging Goblin"];
      expect(goblinProposal).toBeDefined();
      if (!goblinProposal) throw new Error("Expected goblin proposal");
      // Should prefer Goblin Guide because of creature type alignment in titou_tribal
      expect(goblinProposal.suggestedCard.name).toBe("Goblin Guide");
    });

    it("prioritizes recent cards (<= 3 years old) over older cards when scores are comparable", () => {
      const olderCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        name: "Burst Lightning",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 38 },
      };
      const recentCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        name: "Play with Fire",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 37 },
      };
      const releaseMap = new Map([
        [
          "burst lightning",
          { firstPrintYear: 2009, isRecent: false, set: "ZEN", rarity: "common" },
        ],
        [
          "play with fire",
          { firstPrintYear: 2024, isRecent: true, set: "MID", rarity: "uncommon" },
        ],
      ]);

      const catalog = [mockTargetCard, olderCandidate, recentCandidate];
      const upgrades = generateCubeUpgradeProposals(
        "titou_tribal",
        catalog,
        mockMeta,
        undefined,
        releaseMap,
      );

      const proposal = upgrades["Shocking Strike"];
      expect(proposal).toBeDefined();
      expect(proposal?.suggestedCard.name).toBe("Play with Fire");
      expect(proposal?.isRecent).toBe(true);
      expect(proposal?.releaseYear).toBe(2024);
    });

    it("does not let recency outweigh a substantially stronger compatible card", () => {
      const strongerEstablishedCard: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "established-card",
        name: "Established Premium Removal",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 40 },
      };
      const weakerRecentCard: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "recent-card",
        name: "Recent Medium Removal",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 30 },
      };
      const releaseMap = new Map([
        ["established premium removal", { firstPrintYear: 2018, rarity: "rare" }],
        ["recent medium removal", { firstPrintYear: 2026, rarity: "rare" }],
      ]);

      const upgrades = generateCubeUpgradeProposals(
        "cedric_cube",
        [
          { ...mockTargetCard, presentInCubes: ["cedric_cube"] },
          strongerEstablishedCard,
          weakerRecentCard,
        ],
        { ...mockMeta, cubeKey: "cedric_cube" },
        undefined,
        releaseMap,
      );

      expect(upgrades[mockTargetCard.name]?.suggestedCard.name).toBe(strongerEstablishedCard.name);
    });

    it("does not recommend a replacement below the interesting-card score floor", () => {
      const lowQualityCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "low-quality-candidate",
        name: "Marginal Upgrade",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 24 },
      };

      const upgrades = generateCubeUpgradeProposals(
        "cedric_cube",
        [{ ...mockTargetCard, presentInCubes: ["cedric_cube"] }, lowQualityCandidate],
        { ...mockMeta, cubeKey: "cedric_cube" },
      );

      expect(upgrades[mockTargetCard.name]).toBeUndefined();
    });

    it("preserves artifact membership for artifact-synergy creatures", () => {
      const artifactTarget: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "artifact-target",
        name: "Artifact Synergy Target",
        cmc: 4,
        typeLine: "Artifact Creature — Construct",
        types: ["Artifact", "Creature"],
        subtypes: ["Construct"],
        oracleText: "Ward {2}.",
        presentInCubes: ["nico_candyshop"],
      };
      const genericCreature: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "generic-creature",
        name: "Generic Creature",
        cmc: 4,
        typeLine: "Creature — Human Artificer",
        types: ["Creature"],
        subtypes: ["Human", "Artificer"],
        presentInCubes: ["titou_tribal"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 45 },
      };
      const artifactCreature: MasterCatalogCard = {
        ...genericCreature,
        oracleId: "artifact-creature",
        name: "Artifact Creature",
        typeLine: "Artifact Creature — Golem",
        types: ["Artifact", "Creature"],
        subtypes: ["Golem"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const upgrades = generateCubeUpgradeProposals(
        "nico_candyshop",
        [artifactTarget, genericCreature, artifactCreature],
        { ...mockMeta, cubeKey: "nico_candyshop" },
      );

      expect(upgrades[artifactTarget.name]?.suggestedCard.name).toBe(artifactCreature.name);
    });

    it("preserves specialized permanent subtypes such as Equipment", () => {
      const equipmentTarget: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "equipment-target",
        name: "Equipment Target",
        cmc: 2,
        colors: [],
        colorIdentity: [],
        typeLine: "Artifact — Equipment",
        types: ["Artifact"],
        subtypes: ["Equipment"],
        oracleText: "Equipped creature gets +1/+1. Equip {1}.",
        presentInCubes: ["cedric_cube"],
      };
      const foodCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "food-candidate",
        name: "Food Candidate",
        cmc: 2,
        colors: [],
        colorIdentity: [],
        typeLine: "Artifact — Food",
        types: ["Artifact"],
        subtypes: ["Food"],
        oracleText: "When this artifact enters, draw a card.",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 45 },
      };
      const equipmentCandidate: MasterCatalogCard = {
        ...foodCandidate,
        oracleId: "equipment-candidate",
        name: "Equipment Candidate",
        typeLine: "Artifact — Equipment",
        subtypes: ["Equipment"],
        oracleText: "Equipped creature gets +2/+2. Equip {1}.",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const upgrades = generateCubeUpgradeProposals(
        "cedric_cube",
        [equipmentTarget, foodCandidate, equipmentCandidate],
        { ...mockMeta, cubeKey: "cedric_cube" },
      );

      expect(upgrades[equipmentTarget.name]?.suggestedCard.name).toBe(equipmentCandidate.name);
    });

    it("prefers the same rules function for noncreature spell replacements", () => {
      const manaTarget: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "mana-target",
        name: "Mana Ritual Target",
        cmc: 2,
        colors: ["B"],
        colorIdentity: ["B"],
        oracleText: "Add {B}{B}{B}.",
        presentInCubes: ["nico_candyshop"],
      };
      const unrelatedRemoval: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "unrelated-removal",
        name: "Unrelated Removal",
        cmc: 2,
        colors: ["B"],
        colorIdentity: ["B"],
        oracleText: "Destroy target creature.",
        presentInCubes: ["titou_tribal"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 45 },
      };
      const manaCandidate: MasterCatalogCard = {
        ...unrelatedRemoval,
        oracleId: "mana-candidate",
        name: "Mana Ritual Candidate",
        oracleText: "Add {B}{B}{B}{B}.",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const upgrades = generateCubeUpgradeProposals(
        "nico_candyshop",
        [manaTarget, unrelatedRemoval, manaCandidate],
        { ...mockMeta, cubeKey: "nico_candyshop" },
      );

      expect(upgrades[manaTarget.name]?.suggestedCard.name).toBe(manaCandidate.name);
    });

    it.each([
      ["blink", "Exile target creature you control, then return it to the battlefield."],
      ["card selection", "Draw a card, then scry 1."],
      ["counterspell", "Counter target spell."],
      ["discard", "Target player discards a card."],
      ["mana", "Add {G}{G}."],
      ["reanimation", "Return target creature card from your graveyard to the battlefield."],
      ["removal", "Destroy target creature."],
      ["tokens", "Create a 1/1 white Soldier creature token."],
    ])("preserves the %s Oracle function", (_label, oracleText) => {
      const target: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: `function-target-${_label}`,
        name: `Function Target ${_label}`,
        oracleText,
        presentInCubes: ["nico_candyshop"],
      };
      const incompatibleText =
        _label === "discard" ? "Destroy target creature." : "Target player discards a card.";
      const incompatible: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: `function-incompatible-${_label}`,
        name: `Function Incompatible ${_label}`,
        oracleText: incompatibleText,
        presentInCubes: ["titou_tribal"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 45 },
      };
      const compatible: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: `function-compatible-${_label}`,
        name: `Function Compatible ${_label}`,
        oracleText,
        presentInCubes: ["titou_tribal"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const upgrades = generateCubeUpgradeProposals(
        "nico_candyshop",
        [target, incompatible, compatible],
        { ...mockMeta, cubeKey: "nico_candyshop" },
      );

      expect(upgrades[target.name]?.suggestedCard.name).toBe(compatible.name);
    });

    it("does not treat a blink of your own creature as removal", () => {
      const blinkTarget: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "blink-target",
        name: "Weak Blink",
        oracleText:
          "Exile target creature you control. Return it to the battlefield under its owner's control.",
        presentInCubes: ["nico_candyshop"],
      };
      const removalCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "exile-removal",
        name: "Strong Exile Removal",
        oracleText: "Exile target creature or enchantment.",
        presentInCubes: ["titou_tribal"],
      };

      const upgrades = generateCubeUpgradeProposals(
        "nico_candyshop",
        [blinkTarget, removalCandidate],
        { ...mockMeta, cubeKey: "nico_candyshop" },
      );

      expect(upgrades[blinkTarget.name]).toBeUndefined();
    });

    it("never proposes to cut a card the cube's archetypes declare as key", () => {
      const nicoMeta = {
        ...mockMeta,
        cubeKey: "nico_candyshop",
        archetypes: [
          {
            id: "nico:twin",
            name: "Twin & Kiki Combo",
            primaryColors: ["R"],
            keyCards: ["declared-key"],
          },
        ],
      };
      const declaredKey: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "declared-key",
        name: "Declared Key Piece",
        presentInCubes: ["nico_candyshop"],
        cubeAnalyses: {},
      };
      const curatedKey: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "curated-key",
        name: "Curated Key Piece",
        presentInCubes: ["nico_candyshop"],
        cubeAnalyses: {
          nico_candyshop: {
            ...mockTargetTribalAnalysis,
            cubeKey: "nico_candyshop",
            archetypes: [],
            metaRole: "key",
          },
        },
      };
      const weakFiller: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "weak-filler",
        name: "Weak Filler",
        presentInCubes: ["nico_candyshop"],
        cubeAnalyses: {},
      };
      const strongerCandidates = [1, 2, 3].map((index): MasterCatalogCard => ({
        ...mockCandidateUpgrade,
        oracleId: `stronger-${String(index)}`,
        name: `Stronger Burn ${String(index)}`,
        presentInCubes: [],
      }));

      const upgrades = generateCubeUpgradeProposals(
        "nico_candyshop",
        [declaredKey, curatedKey, weakFiller, ...strongerCandidates],
        nicoMeta,
      );

      expect(Object.keys(upgrades)).toEqual(["Weak Filler"]);
    });

    describe("support cards of the cube's archetypes", () => {
      const nicoMeta = {
        ...mockMeta,
        cubeKey: "nico_candyshop",
        archetypes: [
          {
            id: "nico:storm",
            name: "Izzet Storm",
            primaryColors: ["R"],
            keyCards: [],
            supportCards: ["declared-support"],
          },
        ],
      };
      const nicoSlot = (
        oracleId: string,
        name: string,
        metaRole?: "support" | "neutral",
      ): MasterCatalogCard => ({
        ...mockTargetCard,
        oracleId,
        name,
        presentInCubes: ["nico_candyshop"],
        cubeAnalyses: {
          nico_candyshop: {
            ...mockTargetTribalAnalysis,
            cubeKey: "nico_candyshop",
            archetypes: [],
            ...(metaRole ? { metaRole } : {}),
          },
        },
      });
      const burn = (score: number): MasterCatalogCard => ({
        ...mockCandidateUpgrade,
        oracleId: `burn-${String(score)}`,
        name: `Burn ${String(score)}`,
        presentInCubes: [],
        powerScore: { ...mockCandidateUpgrade.powerScore, score },
      });
      const declaredSupport = nicoSlot("declared-support", "Declared Support Piece");
      const curatedSupport = nicoSlot("curated-support", "Curated Support Piece", "support");
      const filler = nicoSlot("filler", "Plain Filler", "neutral");

      it("does not cut a support card for a gain a filler slot would accept", () => {
        // Target 14 -> candidate 26: +12, above the same-curve minimum but not decisive.
        for (const slot of [declaredSupport, curatedSupport]) {
          const upgrades = generateCubeUpgradeProposals(
            "nico_candyshop",
            [slot, burn(26)],
            nicoMeta,
          );
          expect(upgrades[slot.name]).toBeUndefined();
        }
        const fillerUpgrades = generateCubeUpgradeProposals(
          "nico_candyshop",
          [filler, burn(26)],
          nicoMeta,
        );
        expect(fillerUpgrades[filler.name]?.suggestedCard.name).toBe("Burn 26");
      });

      it("cuts a support card for a decisive power gain", () => {
        // Target 14 -> candidate 30: +16.
        for (const slot of [declaredSupport, curatedSupport]) {
          const upgrades = generateCubeUpgradeProposals(
            "nico_candyshop",
            [slot, burn(30)],
            nicoMeta,
          );
          expect(upgrades[slot.name]?.suggestedCard.name).toBe("Burn 30");
        }
      });
    });

    it("never lists a key card among the cards a maybeboard entry replaces", () => {
      const nicoMeta = {
        ...mockMeta,
        cubeKey: "nico_candyshop",
        archetypes: [
          {
            id: "nico:reanimator",
            name: "Reanimator",
            primaryColors: ["R"],
            keyCards: ["declared-key"],
          },
        ],
      };
      const declaredKey: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "declared-key",
        name: "Declared Key Piece",
        presentInCubes: ["nico_candyshop"],
        cubeAnalyses: {},
      };
      const curatedKey: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "curated-key",
        name: "Curated Key Piece",
        presentInCubes: ["nico_candyshop"],
        cubeAnalyses: {
          nico_candyshop: {
            ...mockTargetTribalAnalysis,
            cubeKey: "nico_candyshop",
            archetypes: [],
            metaRole: "key",
          },
        },
      };
      const filler: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "filler",
        name: "Plain Filler",
        presentInCubes: ["nico_candyshop"],
        cubeAnalyses: {},
      };
      const candidate: MasterCatalogCard = { ...mockCandidateUpgrade, presentInCubes: [] };
      const catalog = [declaredKey, curatedKey, filler, candidate];
      const fillerProposal = generateCubeUpgradeProposals("nico_candyshop", catalog, nicoMeta)[
        filler.name
      ];
      if (!fillerProposal) throw new Error("expected a proposal for the filler slot");
      // Upgrades handed over by a caller (or an older report) may still target key pieces.
      const keyTargeting = Object.fromEntries(
        [declaredKey, curatedKey].map((key) => [
          key.name,
          {
            ...fillerProposal,
            targetCard: { ...fillerProposal.targetCard, oracleId: key.oracleId, name: key.name },
          },
        ]),
      );

      const maybeboard = generateCubeMaybeboard(
        "nico_candyshop",
        catalog,
        nicoMeta,
        undefined,
        undefined,
        undefined,
        undefined,
        { ...keyTargeting, [filler.name]: fillerProposal },
      );

      const replaced = maybeboard.flatMap((entry) =>
        (entry.replacesCards ?? []).map((target) => target.name),
      );
      expect(replaced).toEqual(["Plain Filler"]);
    });

    it("ignores reminder text and reads an additional mana ability as mana", () => {
      const manaDork: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "mana-dork",
        name: "Weak Mana Dork",
        colors: ["G"],
        colorIdentity: ["G"],
        typeLine: "Creature — Elf Druid",
        types: ["Creature"],
        subtypes: ["Elf", "Druid"],
        oracleText: "{T}: Add {G}.",
        presentInCubes: ["nico_candyshop"],
        objectiveAnalysis: { ...mockTargetCard.objectiveAnalysis, roles: [] },
        cubeAnalyses: {},
      };
      const earthbendDork: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "earthbend-dork",
        name: "Earthbend Dork",
        cmc: 2,
        colors: ["G"],
        colorIdentity: ["G"],
        typeLine: "Creature — Badger Mole",
        types: ["Creature"],
        subtypes: ["Badger", "Mole"],
        oracleText:
          "When this creature enters, earthbend 1. (Target land you control becomes a 0/0 creature with haste that's still a land. Put a +1/+1 counter on it. When it dies or is exiled, return it to the battlefield tapped.)\nWhenever you tap a creature for mana, add an additional {G}.",
        presentInCubes: [],
        objectiveAnalysis: { ...mockCandidateUpgrade.objectiveAnalysis, roles: [] },
      };

      const upgrades = generateCubeUpgradeProposals("nico_candyshop", [manaDork, earthbendDork], {
        ...mockMeta,
        cubeKey: "nico_candyshop",
        archetypes: [],
      });

      expect(upgrades[manaDork.name]?.suggestedCard.name).toBe(earthbendDork.name);
    });

    it.each([
      ["Aura", "Enchantment"],
      ["Class", "Enchantment"],
      ["Clue", "Artifact"],
      ["Equipment", "Artifact"],
      ["Food", "Artifact"],
      ["Map", "Artifact"],
      ["Saga", "Enchantment"],
      ["Treasure", "Artifact"],
      ["Vehicle", "Artifact"],
    ])("preserves the %s specialized subtype", (subtype, structuralType) => {
      const target: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: `subtype-target-${subtype}`,
        name: `Subtype Target ${subtype}`,
        colors: [],
        colorIdentity: [],
        typeLine: `${structuralType} — ${subtype}`,
        types: [structuralType],
        subtypes: [subtype],
        oracleText: "Ward {1}.",
        presentInCubes: ["cedric_cube"],
      };
      const incompatible: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: `subtype-incompatible-${subtype}`,
        name: `Subtype Incompatible ${subtype}`,
        colors: [],
        colorIdentity: [],
        typeLine: structuralType,
        types: [structuralType],
        subtypes: [],
        oracleText: "Ward {2}.",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 45 },
      };
      const compatible: MasterCatalogCard = {
        ...incompatible,
        oracleId: `subtype-compatible-${subtype}`,
        name: `Subtype Compatible ${subtype}`,
        typeLine: `${structuralType} — ${subtype}`,
        subtypes: [subtype],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const upgrades = generateCubeUpgradeProposals(
        "cedric_cube",
        [target, incompatible, compatible],
        { ...mockMeta, cubeKey: "cedric_cube" },
      );

      expect(upgrades[target.name]?.suggestedCard.name).toBe(compatible.name);
    });

    it("prioritizes cards featured in popular peer benchmark cubes", () => {
      const candidateA: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        name: "Standard Burn",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };
      const candidateB: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        name: "Benchmark Staple",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };
      const benchmarkMap = new Map([
        ["benchmark staple", ["The Pauper Cube", "MTGO Vintage Cube"]],
      ]);

      const catalog = [mockTargetCard, candidateA, candidateB];
      const upgrades = generateCubeUpgradeProposals(
        "titou_tribal",
        catalog,
        mockMeta,
        undefined,
        undefined,
        benchmarkMap,
      );

      const proposal = upgrades["Shocking Strike"];
      expect(proposal).toBeDefined();
      expect(proposal?.suggestedCard.name).toBe("Benchmark Staple");
      expect(proposal?.benchmarkCubes).toContain("The Pauper Cube");
    });

    it("prefers a candidate that preserves the target's functional role", () => {
      const removalTarget: MasterCatalogCard = {
        ...mockTargetCard,
        objectiveAnalysis: {
          ...mockTargetCard.objectiveAnalysis,
          roles: ["situational_removal"],
        },
      };
      const strongerButDifferentRole: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "different-role",
        name: "Raw Card Draw",
        cmc: 2,
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 38 },
        objectiveAnalysis: {
          ...mockCandidateUpgrade.objectiveAnalysis,
          roles: ["card_advantage"],
        },
      };
      const alignedRemoval: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "aligned-role",
        name: "Reliable Removal",
        cmc: 2,
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
        objectiveAnalysis: {
          ...mockCandidateUpgrade.objectiveAnalysis,
          roles: ["premium_removal"],
        },
      };

      const upgrades = generateCubeUpgradeProposals(
        "titou_tribal",
        [removalTarget, strongerButDifferentRole, alignedRemoval],
        mockMeta,
      );

      expect(upgrades[removalTarget.name]?.suggestedCard.name).toBe(alignedRemoval.name);
    });

    it("reads a -X/-X shrink as removal and a forced discard as discard", () => {
      const shrink: MasterCatalogCard = {
        ...mockTargetCard,
        oracleText: "Target creature gets -1/-1 until end of turn.",
        objectiveAnalysis: { ...mockTargetCard.objectiveAnalysis, roles: ["synergy_enabler"] },
      };
      const discard: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "forced-discard",
        name: "Forced Discard",
        oracleText:
          "Target opponent reveals their hand. You choose a card from it. That player discards that card.",
        objectiveAnalysis: {
          ...mockCandidateUpgrade.objectiveAnalysis,
          roles: ["synergy_enabler"],
        },
      };

      const upgrades = generateCubeUpgradeProposals(
        "titou_tribal",
        [shrink, discard, mockCandidateUpgrade],
        mockMeta,
      );

      expect(upgrades[shrink.name]?.suggestedCard.name).toBe(mockCandidateUpgrade.name);
    });

    it("generates structured meta added value analysis with pedagogical French summaries", () => {
      const releaseMap = new Map([
        ["lightning bolt", { firstPrintYear: 2024, isRecent: true, set: "MH3", rarity: "rare" }],
      ]);
      const benchmarkMap = new Map([["lightning bolt", ["MTGO Vintage Cube"]]]);

      const catalog = [mockTargetCard, mockCandidateUpgrade];
      const upgrades = generateCubeUpgradeProposals(
        "titou_tribal",
        catalog,
        mockMeta,
        undefined,
        releaseMap,
        benchmarkMap,
      );

      const proposal = upgrades["Shocking Strike"];
      expect(proposal?.metaAddedValue).toBeDefined();
      expect(proposal?.metaAddedValue.strategicRole).toBeTruthy();
      expect(proposal?.metaAddedValue.summary).toContain("Rakdos Gobelins Aggro & Burn");
      expect(proposal?.metaAddedValue.affectedArchetypes).toContain("Rakdos Gobelins Aggro & Burn");
      expect(proposal?.metaAddedValue.benchmarkPresence).toContain("MTGO Vintage Cube");
      expect(proposal?.metaAddedValue.releaseContext).toContain("2024");
    });
  });

  describe("AI Maybeboard Generation", () => {
    const cedricMeta = { ...mockMeta, cubeKey: "cedric_cube" };
    const cedricSlot = (name: string, score: number): MasterCatalogCard => ({
      ...mockTargetCard,
      oracleId: `${name}-slot`,
      name: `${name} Slot`,
      presentInCubes: ["cedric_cube"],
      powerScore: { ...mockTargetCard.powerScore, score },
      cubeAnalyses: {},
    });

    it("lists every card with a real added value instead of filling a fixed size", () => {
      const candidates = Array.from({ length: 4 }, (_, index): MasterCatalogCard => ({
        ...mockCandidateUpgrade,
        oracleId: `peer-staple-${String(index)}`,
        name: `Peer Staple ${String(index)}`,
        colors: ["W"],
        colorIdentity: ["W"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 40 - index },
      }));
      const benchmarkMap = new Map(
        candidates.slice(0, 2).map((card) => [card.name.toLowerCase(), ["Peer Cube"]] as const),
      );

      const maybeboard = generateCubeMaybeboard(
        "cedric_cube",
        candidates,
        cedricMeta,
        undefined,
        undefined,
        benchmarkMap,
      );

      expect(maybeboard.map((suggestion) => suggestion.card.name)).toEqual([
        "Peer Staple 0",
        "Peer Staple 1",
      ]);
    });

    it("drops a direct replacement whose gain is too small to be worth noting", () => {
      const marginal: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "marginal-upgrade",
        name: "Marginal Upgrade",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 25 },
      };
      const slot: MasterCatalogCard = {
        ...mockTargetCard,
        powerScore: { ...mockTargetCard.powerScore, score: 16 },
      };
      const catalog = [slot, marginal];
      const upgrades = generateCubeUpgradeProposals("titou_tribal", catalog, mockMeta);
      expect(upgrades[slot.name]?.scoreDelta).toBe(9);

      expect(
        generateCubeMaybeboard(
          "titou_tribal",
          catalog,
          mockMeta,
          undefined,
          undefined,
          undefined,
          undefined,
          upgrades,
        ),
      ).toEqual([]);
    });

    it("keeps a peer-cube card without a slot only when it would rank in the cube's tier A", () => {
      const cube = Array.from({ length: 20 }, (_, index) =>
        cedricSlot(`Rank ${String(index)}`, 50 - index),
      );
      const discovery = (name: string, score: number): MasterCatalogCard => ({
        ...mockCandidateUpgrade,
        oracleId: name,
        name,
        colors: ["W"],
        colorIdentity: ["W"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score },
      });
      const benchmarkMap = new Map([
        ["top discovery", ["Peer Cube"]],
        ["average discovery", ["Peer Cube"]],
      ]);

      const maybeboard = generateCubeMaybeboard(
        "cedric_cube",
        [...cube, discovery("Top Discovery", 50), discovery("Average Discovery", 36)],
        cedricMeta,
        undefined,
        undefined,
        benchmarkMap,
        undefined,
        {},
      );

      expect(maybeboard.map((suggestion) => suggestion.card.name)).toEqual(["Top Discovery"]);
    });

    it("caps the archetype bonus so a color shared by many archetypes is not favored", () => {
      const archetype = (id: string, colors: string[]) => ({
        id,
        name: id,
        primaryColors: colors,
        keyCards: [],
        supportCards: [],
      });
      const meta = {
        ...cedricMeta,
        archetypes: [
          archetype("red-1", ["R"]),
          archetype("red-2", ["R"]),
          archetype("red-3", ["R"]),
          archetype("red-4", ["R"]),
          archetype("red-5", ["R"]),
          archetype("green-1", ["G"]),
          archetype("green-2", ["G"]),
          archetype("green-3", ["G"]),
        ],
      };
      const discovery = (name: string, color: "R" | "G", score: number): MasterCatalogCard => ({
        ...mockCandidateUpgrade,
        oracleId: name,
        name,
        colors: [color],
        colorIdentity: [color],
        powerScore: { ...mockCandidateUpgrade.powerScore, score },
      });
      const benchmarkMap = new Map([
        ["red discovery", ["Peer Cube"]],
        ["green discovery", ["Peer Cube"]],
      ]);

      const maybeboard = generateCubeMaybeboard(
        "cedric_cube",
        [discovery("Red Discovery", "R", 41), discovery("Green Discovery", "G", 43)],
        meta,
        undefined,
        undefined,
        benchmarkMap,
        undefined,
        {},
      );

      expect(maybeboard.map((suggestion) => suggestion.card.name)).toEqual([
        "Green Discovery",
        "Red Discovery",
      ]);
      const archetypePoints = maybeboard.map(
        (suggestion) =>
          suggestion.rankingFactors.find((factor) => factor.key === "archetype_match")?.points,
      );
      expect(archetypePoints).toEqual([12, 12]);
    });

    it("honors maxSuggestions even when more direct replacements are available", () => {
      const secondCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "second-candidate",
        name: "Second Candidate",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const maybeboard = generateCubeMaybeboard(
        "titou_tribal",
        [mockTargetCard, mockCandidateUpgrade, secondCandidate],
        mockMeta,
        undefined,
        undefined,
        undefined,
        1,
      );

      expect(maybeboard).toHaveLength(1);
    });

    it("reserves part of the maybeboard for recent discoveries beyond direct replacements", () => {
      const targetFor = (name: string, color: "R" | "U" | "G"): MasterCatalogCard => ({
        ...mockTargetCard,
        oracleId: `${name}-target`,
        name: `${name} Target`,
        colors: [color],
        colorIdentity: [color],
        presentInCubes: ["cedric_cube"],
      });
      const candidateFor = (name: string, color: "R" | "U" | "G"): MasterCatalogCard => ({
        ...mockCandidateUpgrade,
        oracleId: `${name}-candidate`,
        name: `${name} Candidate`,
        colors: [color],
        colorIdentity: [color],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 40 },
      });
      const targets = [targetFor("Red", "R"), targetFor("Blue", "U"), targetFor("Green", "G")];
      const directCandidates = [
        candidateFor("Red", "R"),
        candidateFor("Blue", "U"),
        candidateFor("Green", "G"),
      ];
      const recentDiscovery: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "recent-discovery",
        name: "Recent Discovery",
        colors: ["W"],
        colorIdentity: ["W"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };
      const releaseMap = new Map<string, { firstPrintYear: number; rarity: string }>([
        ...directCandidates.map(
          (card) => [card.name.toLowerCase(), { firstPrintYear: 2020, rarity: "rare" }] as const,
        ),
        ["recent discovery", { firstPrintYear: 2026, rarity: "rare" }] as const,
      ]);
      const benchmarkMap = new Map([["recent discovery", ["Peer Cube"]]]);
      const catalog = [...targets, ...directCandidates, recentDiscovery];
      const meta = { ...mockMeta, cubeKey: "cedric_cube" };
      const upgrades = generateCubeUpgradeProposals(
        "cedric_cube",
        catalog,
        meta,
        undefined,
        releaseMap,
      );

      const maybeboard = generateCubeMaybeboard(
        "cedric_cube",
        catalog,
        meta,
        undefined,
        releaseMap,
        benchmarkMap,
        3,
        upgrades,
      );

      expect(maybeboard).toHaveLength(3);
      expect(maybeboard.map((suggestion) => suggestion.card.name)).toContain(recentDiscovery.name);
    });

    it("does not let the discovery reserve evict a substantially stronger established card", () => {
      const established: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "established-discovery",
        name: "Established Discovery",
        colors: ["W"],
        colorIdentity: ["W"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 40 },
      };
      const weakerRecent: MasterCatalogCard = {
        ...established,
        oracleId: "weaker-recent-discovery",
        name: "Weaker Recent Discovery",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 25 },
      };
      const releaseMap = new Map([
        ["established discovery", { firstPrintYear: 2020, rarity: "rare" }],
        ["weaker recent discovery", { firstPrintYear: 2026, rarity: "rare" }],
      ]);

      const maybeboard = generateCubeMaybeboard(
        "cedric_cube",
        [established, weakerRecent],
        { ...mockMeta, cubeKey: "cedric_cube" },
        undefined,
        releaseMap,
        new Map([
          ["established discovery", ["Peer Cube"]],
          ["weaker recent discovery", ["Peer Cube"]],
        ]),
        1,
      );

      expect(maybeboard.map((suggestion) => suggestion.card.name)).toEqual([established.name]);
    });

    it("uses a rolling three-year window anchored to the newest release metadata", () => {
      const releaseMap = new Map([
        ["lightning bolt", { firstPrintYear: 2023, rarity: "rare" }],
        ["recent discovery", { firstPrintYear: 2026, rarity: "rare" }],
      ]);
      const recentDiscovery: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "rolling-window-recent",
        name: "Recent Discovery",
        colors: ["W"],
        colorIdentity: ["W"],
      };

      const maybeboard = generateCubeMaybeboard(
        "cedric_cube",
        [mockCandidateUpgrade, recentDiscovery],
        { ...mockMeta, cubeKey: "cedric_cube" },
        undefined,
        releaseMap,
        new Map([
          ["lightning bolt", ["Peer Cube"]],
          ["recent discovery", ["Peer Cube"]],
        ]),
      );

      expect(maybeboard.find((item) => item.card.name === "Lightning Bolt")?.isRecent).toBe(false);
      expect(maybeboard.find((item) => item.card.name === "Recent Discovery")?.isRecent).toBe(true);
    });

    it("generates a ranked list of suggestions reinforcing cube archetypes", () => {
      const catalog = [mockTargetCard, mockCandidateUpgrade];
      const maybeboard: readonly MaybeboardSuggestion[] = generateCubeMaybeboard(
        "titou_tribal",
        catalog,
        mockMeta,
      );

      expect(maybeboard.length).toBeGreaterThan(0);
      const firstSuggestion = maybeboard[0];
      expect(firstSuggestion).toBeDefined();
      if (!firstSuggestion) throw new Error("Expected suggestion");
      expect(firstSuggestion.card.name).toBe("Lightning Bolt");
      expect(firstSuggestion.archetypes).toContain("titou:tribal_goblins");
      expect(firstSuggestion.rationale).toBeTruthy();
    });

    it("keeps creatures from the cube's declared tribes and excludes unrelated tribes", () => {
      const unrelatedMerfolk: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "merfolk-candidate",
        name: "Unrelated Merfolk",
        cmc: 2,
        typeLine: "Creature — Merfolk Scout",
        types: ["Creature"],
        subtypes: ["Merfolk", "Scout"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 50 },
      };
      const goblinCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "goblin-candidate",
        name: "Relevant Goblin",
        cmc: 2,
        typeLine: "Creature — Goblin Scout",
        types: ["Creature"],
        subtypes: ["Goblin", "Scout"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const maybeboard = generateCubeMaybeboard(
        "titou_tribal",
        [mockTargetCard, unrelatedMerfolk, goblinCandidate],
        mockMeta,
        undefined,
        undefined,
        new Map([
          ["unrelated merfolk", ["Peer Cube"]],
          ["relevant goblin", ["Peer Cube"]],
        ]),
      );
      const names = maybeboard.map((suggestion) => suggestion.card.name);

      expect(names).toContain("Relevant Goblin");
      expect(names).not.toContain("Unrelated Merfolk");
    });

    it("matches a tribal creature only to archetypes that support its creature type", () => {
      const goblinCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "focused-goblin-candidate",
        name: "Focused Goblin",
        cmc: 2,
        typeLine: "Creature — Goblin Scout",
        types: ["Creature"],
        subtypes: ["Goblin", "Scout"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };
      const metaWithWizard = {
        ...mockMeta,
        archetypes: [
          ...mockMeta.archetypes,
          {
            id: "titou:tribal_wizards",
            name: "Izzet Sorciers Spells & Tempo",
            primaryColors: ["R", "U"],
            creatureTypes: ["Wizard"],
            keyCards: [],
            supportCards: [],
          },
        ],
      };

      const maybeboard = generateCubeMaybeboard(
        "titou_tribal",
        [mockTargetCard, goblinCandidate],
        metaWithWizard,
        undefined,
        undefined,
        new Map([["focused goblin", ["Peer Cube"]]]),
      );
      const suggestion = maybeboard.find((item) => item.card.name === goblinCandidate.name);

      expect(suggestion?.archetypes).toEqual(["titou:tribal_goblins"]);
    });
  });

  describe("Full Suggestions Report", () => {
    it("exposes the advisor version, cube snapshot, and benchmark source coverage", () => {
      const catalog = [mockTargetCard, mockCandidateUpgrade];
      const benchmarkMap = new Map([
        ["lightning bolt", ["MTGO Vintage Cube"]],
        ["missing benchmark card", ["Tribal Synergy Cube"]],
      ]);
      const report = generateCubeSuggestionsReport(
        "titou_tribal",
        catalog,
        { ...mockMeta, activeSnapshotId: "titou_tribal@test" },
        undefined,
        undefined,
        benchmarkMap,
        mockRunContext,
      );

      expect(report.schemaVersion).toBe(2);
      expect(report.engineVersion).toBe("cube-upgrade-advisor@9");
      expect(report.snapshotId).toBe("titou_tribal@test");
      expect(report.generatedAt).toBe(mockRunContext.generatedAt);
      expect(report.sourceProvenance).toEqual({
        ...mockRunContext,
        recentWindow: { years: 3, referenceYear: null, earliestYear: null },
      });
      expect(report.sourceCoverage).toEqual({
        catalogCards: 2,
        availableCandidates: 1,
        benchmarkCards: 2,
        benchmarkCardsInCatalog: 1,
        missingBenchmarkCards: 1,
        benchmarkCoveragePercentage: 50,
      });
    });

    it("builds an integrated report with upgrades and maybeboard", () => {
      const catalog = [mockTargetCard, mockCandidateUpgrade];
      const report = generateCubeSuggestionsReport(
        "titou_tribal",
        catalog,
        mockMeta,
        undefined,
        undefined,
        undefined,
        mockRunContext,
      );

      expect(report.cubeKey).toBe("titou_tribal");
      expect(report.stats.totalUpgrades).toBe(1);
      expect(report.stats.totalMaybeboard).toBe(1);
      expect(report.upgrades["Shocking Strike"]).toBeDefined();
      expect(report.upgrades["Shocking Strike"]?.rankingFactors).toContainEqual({
        key: "power",
        points: 54,
      });
      const firstMaybe = report.maybeboard[0];
      expect(firstMaybe).toBeDefined();
      if (!firstMaybe) throw new Error("Expected maybeboard entry");
      expect(firstMaybe.card.name).toBe("Lightning Bolt");
    });

    it("reports diagnostic stats for recent upgrades and benchmark matches", () => {
      const releaseMap = new Map([
        ["lightning bolt", { firstPrintYear: 2024, isRecent: true, set: "MH3", rarity: "rare" }],
      ]);
      const benchmarkMap = new Map([["lightning bolt", ["MTGO Vintage Cube"]]]);
      const catalog = [mockTargetCard, mockCandidateUpgrade];
      const report = generateCubeSuggestionsReport(
        "titou_tribal",
        catalog,
        mockMeta,
        undefined,
        releaseMap,
        benchmarkMap,
        mockRunContext,
      );

      expect(report.stats.recentUpgradesCount).toBe(1);
      expect(report.stats.benchmarkMatchesCount).toBe(1);
      expect(report.stats.recentMaybeboardCount).toBe(1);
      expect(report.stats.directReplacementMaybeboardCount).toBe(1);
      expect(report.sourceProvenance.recentWindow).toEqual({
        years: 3,
        referenceYear: 2024,
        earliestYear: 2022,
      });
    });

    it("rejects reports without a bound snapshot or source provenance", () => {
      const catalog = [mockTargetCard, mockCandidateUpgrade];

      expect(() =>
        generateCubeSuggestionsReport(
          "titou_tribal",
          catalog,
          { ...mockMeta, activeSnapshotId: undefined },
          undefined,
          undefined,
          undefined,
          mockRunContext,
        ),
      ).toThrow("Missing active snapshot ID");
      expect(() =>
        generateCubeSuggestionsReport(
          "titou_tribal",
          catalog,
          mockMeta,
          undefined,
          undefined,
          undefined,
          undefined,
        ),
      ).toThrow("Missing source provenance");
    });

    it("strictly enforces tribal coherence on titou_tribal: never replaces a Dragon with a non-Dragon", () => {
      const mockDragonTarget: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "dragon-target",
        name: "Glorybringer",
        cmc: 5,
        typeLine: "Creature — Dragon",
        types: ["Creature"],
        subtypes: ["Dragon"],
        cubeAnalyses: {
          titou_tribal: {
            ...mockTargetTribalAnalysis,
            archetypes: ["titou:tribal_dragons"],
          },
        },
        powerScore: {
          score: 15,
          source: "untapped",
          harmonizationDegree: "native",
          confidence: 1,
          updatedAt: "2026-01-01T00:00:00Z",
        },
      };

      const mockHumanWarriorCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "human-cand",
        name: "Gladiolus Amicitia",
        cmc: 5,
        typeLine: "Legendary Creature — Human Warrior",
        types: ["Creature"],
        subtypes: ["Human", "Warrior"],
        powerScore: {
          score: 45,
          source: "untapped",
          harmonizationDegree: "native",
          confidence: 1,
          updatedAt: "2026-01-01T00:00:00Z",
        },
      };

      const mockDragonCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "dragon-cand",
        name: "Bonehoard Dracosaur",
        cmc: 5,
        typeLine: "Creature — Dinosaur Dragon",
        types: ["Creature"],
        subtypes: ["Dinosaur", "Dragon"],
        powerScore: {
          score: 40,
          source: "untapped",
          harmonizationDegree: "native",
          confidence: 1,
          updatedAt: "2026-01-01T00:00:00Z",
        },
      };

      // When both are available, non-Dragon is rejected despite higher raw power score
      const catalog = [mockDragonTarget, mockHumanWarriorCandidate, mockDragonCandidate];
      const metaWithDragons = {
        ...mockMeta,
        archetypes: [
          ...mockMeta.archetypes,
          {
            id: "titou:tribal_dragons",
            name: "Temur Dragons Ramp",
            primaryColors: ["R", "G", "U"],
            creatureTypes: ["Dragon"],
            keyCards: [],
            supportCards: [],
          },
        ],
      };
      const upgrades = generateCubeUpgradeProposals("titou_tribal", catalog, metaWithDragons);

      const proposal = upgrades.Glorybringer;
      expect(proposal).toBeDefined();
      expect(proposal?.suggestedCard.name).toBe("Bonehoard Dracosaur");
      expect(proposal?.suggestedCard.name).not.toBe("Gladiolus Amicitia");
    });

    it("preserves an explicitly named tribe on noncreature replacements", () => {
      const goblinSpellTarget: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "goblin-spell-target",
        name: "Goblin Spell Target",
        oracleText: "Goblin creatures you control get +1/+0 until end of turn.",
      };
      const strongerElfSpell: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "elf-spell-candidate",
        name: "Elf Spell Candidate",
        oracleText: "Elf creatures you control get +2/+2 until end of turn.",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 45 },
      };
      const goblinSpellCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "goblin-spell-candidate",
        name: "Goblin Spell Candidate",
        oracleText: "Goblin creatures you control get +2/+0 until end of turn.",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const upgrades = generateCubeUpgradeProposals(
        "titou_tribal",
        [goblinSpellTarget, strongerElfSpell, goblinSpellCandidate],
        mockMeta,
      );

      expect(upgrades[goblinSpellTarget.name]?.suggestedCard.name).toBe(goblinSpellCandidate.name);
    });

    it("preserves universal tribal glue instead of replacing a Changeling with an unrelated creature", () => {
      const changelingTarget: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "changeling-target",
        name: "Avian Changeling",
        cmc: 2,
        colors: ["W"],
        colorIdentity: ["W"],
        typeLine: "Creature — Shapeshifter",
        types: ["Creature"],
        subtypes: ["Shapeshifter"],
        oracleText: "Changeling (This card is every creature type.)",
        powerScore: { ...mockTargetCard.powerScore, score: 12 },
        cubeAnalyses: {
          titou_tribal: { ...mockTargetTribalAnalysis, archetypes: [] },
        },
      };
      const unrelatedCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "cat-candidate",
        name: "Ajani, Nacatl Pariah",
        cmc: 2,
        colors: ["W"],
        colorIdentity: ["W"],
        typeLine: "Legendary Creature — Cat Warrior",
        types: ["Creature"],
        subtypes: ["Cat", "Warrior"],
        oracleText: "When Ajani enters, create a Cat token.",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 49 },
      };
      const changelingCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "changeling-candidate",
        name: "Mirror Entity",
        cmc: 3,
        colors: ["W"],
        colorIdentity: ["W"],
        typeLine: "Creature — Shapeshifter",
        types: ["Creature"],
        subtypes: ["Shapeshifter"],
        oracleText: "Changeling (This card is every creature type.)",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const upgrades = generateCubeUpgradeProposals(
        "titou_tribal",
        [changelingTarget, unrelatedCandidate, changelingCandidate],
        mockMeta,
      );

      expect(upgrades[changelingTarget.name]?.suggestedCard.name).toBe("Mirror Entity");
    });

    it("does not treat an opposing tribal hoser as universal tribal glue", () => {
      const goblinTarget: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "goblin-lord-target",
        name: "Goblin Lord Target",
        typeLine: "Creature — Goblin Shaman",
        types: ["Creature"],
        subtypes: ["Goblin", "Shaman"],
        oracleText: "Other Goblins you control get +1/+1.",
      };
      const tribalHoser: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "tribal-hoser",
        name: "Tribal Hoser",
        cmc: 2,
        typeLine: "Creature — Phyrexian Carrier",
        types: ["Creature"],
        subtypes: ["Phyrexian", "Carrier"],
        oracleText:
          "As this creature enters, choose a creature type. Creatures of the chosen type your opponents control get -1/-1.",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 45 },
      };
      const goblinCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "goblin-candidate",
        name: "Goblin Candidate",
        cmc: 2,
        typeLine: "Creature — Goblin Warrior",
        types: ["Creature"],
        subtypes: ["Goblin", "Warrior"],
        oracleText: "Haste",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const upgrades = generateCubeUpgradeProposals(
        "titou_tribal",
        [goblinTarget, tribalHoser, goblinCandidate],
        mockMeta,
      );

      expect(upgrades[goblinTarget.name]?.suggestedCard.name).toBe(goblinCandidate.name);
    });

    it("preserves every produced mana color when replacing a land", () => {
      const fiveColorTarget: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "five-color-target",
        name: "Mana Confluence",
        cmc: 0,
        colors: [],
        colorIdentity: [],
        typeLine: "Land",
        types: ["Land"],
        subtypes: [],
        oracleText: "{T}, Pay 1 life: Add one mana of any color.",
        isLand: true,
        producesColors: ["W", "U", "B", "R", "G"],
        powerScore: { ...mockTargetCard.powerScore, score: 15 },
        objectiveAnalysis: {
          ...mockTargetCard.objectiveAnalysis,
          roles: ["mana_fixing"],
        },
      };
      const narrowCandidate: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "narrow-land",
        name: "Commercial District",
        cmc: 0,
        colors: [],
        colorIdentity: ["R", "G"],
        typeLine: "Land — Mountain Forest",
        types: ["Land"],
        subtypes: ["Mountain", "Forest"],
        oracleText: "{T}: Add {R} or {G}.",
        isLand: true,
        producesColors: ["R", "G"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 45 },
      };
      const fiveColorCandidate: MasterCatalogCard = {
        ...narrowCandidate,
        oracleId: "five-color-land",
        name: "City of Brass",
        colorIdentity: [],
        subtypes: [],
        oracleText: "{T}: Add one mana of any color.",
        producesColors: ["W", "U", "B", "R", "G"],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 35 },
      };

      const upgrades = generateCubeUpgradeProposals(
        "titou_tribal",
        [fiveColorTarget, narrowCandidate, fiveColorCandidate],
        mockMeta,
      );

      expect(upgrades[fiveColorTarget.name]?.suggestedCard.name).toBe("City of Brass");
    });

    it("rejects Power 9 and vintage fast mana for unpowered cubes", () => {
      const mockWeakSpell: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "weak-spell",
        name: "Aether Spellbomb",
        cmc: 1,
        colors: [],
        typeLine: "Artifact",
        types: ["Artifact"],
        subtypes: [],
      };

      const mockBlackLotus: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "p9-lotus",
        name: "Black Lotus",
        cmc: 0,
        colors: [],
        typeLine: "Artifact",
        types: ["Artifact"],
        subtypes: [],
        powerScore: {
          score: 55,
          source: "untapped",
          harmonizationDegree: "native",
          confidence: 1,
          updatedAt: "2026-01-01T00:00:00Z",
        },
      };

      const catalog = [mockWeakSpell, mockBlackLotus];
      const upgrades = generateCubeUpgradeProposals("titou_tribal", catalog, mockMeta);

      // Black Lotus must NOT be suggested for titou_tribal
      expect(upgrades["Aether Spellbomb"]).toBeUndefined();
    });

    it("allows Power 9 candidates for the canonical powered cube key", () => {
      const mockWeakArtifact: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "powered-target",
        name: "Weak Powered Artifact",
        cmc: 1,
        colors: [],
        colorIdentity: [],
        typeLine: "Artifact",
        types: ["Artifact"],
        subtypes: [],
        presentInCubes: ["nico_candyshop"],
        cubeAnalyses: {},
      };
      const mockBlackLotus: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "powered-lotus",
        name: "Black Lotus",
        cmc: 0,
        colors: [],
        colorIdentity: [],
        typeLine: "Artifact",
        types: ["Artifact"],
        subtypes: [],
        presentInCubes: [],
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 55 },
      };

      const upgrades = generateCubeUpgradeProposals(
        "nico_candyshop",
        [mockWeakArtifact, mockBlackLotus],
        { cubeKey: "nico_candyshop", archetypes: [] },
      );

      expect(upgrades["Weak Powered Artifact"]?.suggestedCard.name).toBe("Black Lotus");
    });

    it("strictly excludes cards already in the cube from both AI maybeboard and upgrade proposals", () => {
      const existingInCubeCard: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "already-in-cube",
        name: "Ragavan, Nimble Pilferer",
        presentInCubes: ["titou_tribal"],
        powerScore: {
          score: 55,
          source: "untapped",
          harmonizationDegree: "native",
          confidence: 1,
          updatedAt: "2026-01-01T00:00:00Z",
        },
      };

      const candidateNotInCube: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "not-in-cube",
        name: "Lightning Bolt",
        presentInCubes: ["nico_candyshop"],
        powerScore: {
          score: 50,
          source: "untapped",
          harmonizationDegree: "native",
          confidence: 1,
          updatedAt: "2026-01-01T00:00:00Z",
        },
      };

      const catalog = [mockTargetCard, existingInCubeCard, candidateNotInCube];

      // 1. In upgrades: existingInCubeCard cannot be a suggested upgrade
      const upgrades = generateCubeUpgradeProposals("titou_tribal", catalog, mockMeta);
      for (const proposal of Object.values(upgrades)) {
        expect(proposal.suggestedCard.name).not.toBe("Ragavan, Nimble Pilferer");
        expect(proposal.targetCard.name).not.toBe("Lightning Bolt");
      }

      // 2. In maybeboard: existingInCubeCard cannot be in maybeboard
      const maybeboard = generateCubeMaybeboard("titou_tribal", catalog, mockMeta);
      const maybeNames = maybeboard.map((m) => m.card.name);
      expect(maybeNames).not.toContain("Ragavan, Nimble Pilferer");
      expect(maybeNames).not.toContain("Shocking Strike");
      expect(maybeNames).toContain("Lightning Bolt");
    });
  });

  describe("Cross-cube tribal and combo awareness", () => {
    const archetype = (
      id: string,
      primaryColors: string[],
      creatureTypes: string[],
      category?: string,
    ) => ({
      id,
      name: id,
      primaryColors,
      creatureTypes,
      keyCards: [],
      supportCards: [],
      ...(category ? { category } : {}),
    });
    const tribalMeta = {
      ...mockMeta,
      archetypes: [
        ...mockMeta.archetypes,
        archetype("titou:tribal_elves", ["G"], ["Elf"]),
        archetype("titou:tribal_werewolves", ["R", "G"], ["Wolf", "Werewolf"]),
        archetype("titou:tribal_humans", ["W", "G"], ["Human"]),
      ],
    };
    const nicoAnalysis = (
      archetypes: string[],
      synergyTags: string[] = [],
    ): MasterCatalogCard["cubeAnalyses"][string] => ({
      cubeKey: "nico_candyshop",
      fit: "support",
      tier: "B+",
      archetypes,
      synergyTags,
      scoreModifier: 0,
      analysis: "Curated in Nico's cube.",
    });

    it("reads irregular tribal plurals such as Elves in a card's rules text", () => {
      const elfSpellTarget: MasterCatalogCard = {
        ...mockTargetCard,
        oracleId: "elf-spell-target",
        name: "Elf Spell Target",
        colors: ["G"],
        colorIdentity: ["G"],
        oracleText: "Elves you control get +1/+1 until end of turn.",
        cubeAnalyses: {
          titou_tribal: { ...mockTargetTribalAnalysis, archetypes: ["titou:tribal_elves"] },
        },
      };
      const spell = (name: string, oracleText: string, score: number): MasterCatalogCard => ({
        ...mockCandidateUpgrade,
        oracleId: name,
        name,
        colors: ["G"],
        colorIdentity: ["G"],
        oracleText,
        powerScore: { ...mockCandidateUpgrade.powerScore, score },
      });

      const upgrades = generateCubeUpgradeProposals(
        "titou_tribal",
        [
          elfSpellTarget,
          spell("Goblin Pump", "Goblins you control get +2/+2 until end of turn.", 45),
          spell("Elf Pump", "Elves you control get +2/+2 until end of turn.", 35),
        ],
        tribalMeta,
      );

      expect(upgrades[elfSpellTarget.name]?.suggestedCard.name).toBe("Elf Pump");
    });

    it("reads the tribe a creature's rules text supports in addition to its own type", () => {
      const wolfLord: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "human-wolf-lord",
        name: "Human Wolf Lord",
        cmc: 4,
        colors: ["G"],
        colorIdentity: ["G"],
        typeLine: "Creature — Human Shaman",
        types: ["Creature"],
        subtypes: ["Human", "Shaman"],
        oracleText: "At the beginning of your upkeep, create a 2/2 green Wolf creature token.",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 40 },
      };

      const maybeboard = generateCubeMaybeboard(
        "titou_tribal",
        [wolfLord],
        tribalMeta,
        undefined,
        undefined,
        new Map([["human wolf lord", ["Peer Cube"]]]),
        undefined,
        {},
      );

      expect(maybeboard[0]?.archetypes).toEqual(["titou:tribal_werewolves", "titou:tribal_humans"]);
    });

    it("does not read a tribe named only in reminder text", () => {
      const partyRogue: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "party-rogue",
        name: "Party Rogue",
        colors: ["W"],
        colorIdentity: ["W"],
        typeLine: "Creature — Rogue",
        types: ["Creature"],
        subtypes: ["Rogue"],
        oracleText:
          "Draw a card for each creature in your party. (Your party consists of up to one each of Cleric, Rogue, Warrior, and Wizard.)",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 45 },
      };
      const clericMeta = {
        ...mockMeta,
        archetypes: [archetype("titou:tribal_angels", ["W"], ["Angel", "Cleric"])],
      };

      expect(
        generateCubeMaybeboard(
          "titou_tribal",
          [partyRogue],
          clericMeta,
          undefined,
          undefined,
          new Map([["party rogue", ["Peer Cube"]]]),
          undefined,
          {},
        ),
      ).toEqual([]);
    });

    describe("combo-only pieces", () => {
      const comboMeta = { ...mockMeta, peerComboArchetypeIds: ["nico:storm_combo"] };
      const stormPiece: MasterCatalogCard = {
        ...mockCandidateUpgrade,
        oracleId: "storm-piece",
        name: "Storm Piece",
        powerScore: { ...mockCandidateUpgrade.powerScore, score: 45 },
        cubeAnalyses: {
          nico_candyshop: nicoAnalysis(["nico:vintage_staple", "nico:storm_combo"]),
        },
      };

      it("never proposes a card curated only for combo to a cube without a combo archetype", () => {
        const catalog = [mockTargetCard, stormPiece];

        expect(
          generateCubeUpgradeProposals("titou_tribal", catalog, comboMeta)[mockTargetCard.name],
        ).toBeUndefined();
        expect(
          generateCubeMaybeboard(
            "titou_tribal",
            catalog,
            comboMeta,
            undefined,
            undefined,
            new Map(),
          ),
        ).toEqual([]);
      });

      it("recognises a combo piece from its curated combo synergy tags", () => {
        const comboTagged: MasterCatalogCard = {
          ...stormPiece,
          oracleId: "combo-tagged",
          name: "Combo Tagged",
          cubeAnalyses: { nico_candyshop: nicoAnalysis(["nico:blink"], ["combo"]) },
        };

        expect(
          generateCubeUpgradeProposals("titou_tribal", [mockTargetCard, comboTagged], comboMeta)[
            mockTargetCard.name
          ],
        ).toBeUndefined();
      });

      it("keeps a combo piece that a peer benchmark of the cube already plays", () => {
        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [mockTargetCard, stormPiece],
          comboMeta,
          undefined,
          undefined,
          new Map([["storm piece", ["Tribal Synergy Cube"]]]),
        );

        expect(upgrades[mockTargetCard.name]?.suggestedCard.name).toBe("Storm Piece");
      });

      it("keeps a combo piece for a cube that declares a combo archetype", () => {
        const metaWithCombo = {
          ...comboMeta,
          archetypes: [...comboMeta.archetypes, archetype("titou:storm", ["R"], [], "combo")],
        };

        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [mockTargetCard, stormPiece],
          metaWithCombo,
        );

        expect(upgrades[mockTargetCard.name]?.suggestedCard.name).toBe("Storm Piece");
      });

      it("keeps an on-tribe combo piece in a tribal cube, where its creature type gives it a role", () => {
        const comboGoblin: MasterCatalogCard = {
          ...stormPiece,
          oracleId: "combo-goblin",
          name: "Combo Goblin",
          typeLine: "Creature — Goblin Shaman",
          types: ["Creature"],
          subtypes: ["Goblin", "Shaman"],
          oracleText: "Haste",
        };

        const maybeboard = generateCubeMaybeboard(
          "titou_tribal",
          [comboGoblin],
          comboMeta,
          undefined,
          undefined,
          new Map(),
          undefined,
          {},
        );

        expect(maybeboard.map((suggestion) => suggestion.card.name)).toEqual(["Combo Goblin"]);
      });

      it("keeps a card that also serves a non-combo archetype elsewhere", () => {
        const versatile: MasterCatalogCard = {
          ...stormPiece,
          oracleId: "versatile",
          name: "Versatile Piece",
          cubeAnalyses: {
            nico_candyshop: nicoAnalysis(["nico:storm_combo", "nico:boros_aggro"]),
          },
        };

        const upgrades = generateCubeUpgradeProposals(
          "titou_tribal",
          [mockTargetCard, versatile],
          comboMeta,
        );

        expect(upgrades[mockTargetCard.name]?.suggestedCard.name).toBe("Versatile Piece");
      });
    });

    describe("tribal discoveries", () => {
      const cube = Array.from({ length: 20 }, (_, index): MasterCatalogCard => ({
        ...mockTargetCard,
        oracleId: `tribal-slot-${String(index)}`,
        name: `Tribal Slot ${String(index)}`,
        powerScore: { ...mockTargetCard.powerScore, score: 30 - index },
      }));
      const goblin = (
        name: string,
        score: number,
        presentInCubes: string[],
      ): MasterCatalogCard => ({
        ...mockCandidateUpgrade,
        oracleId: name,
        name,
        cmc: 2,
        typeLine: "Creature — Goblin Warrior",
        types: ["Creature"],
        subtypes: ["Goblin", "Warrior"],
        oracleText: "Haste",
        presentInCubes,
        powerScore: { ...mockCandidateUpgrade.powerScore, score },
        objectiveAnalysis: { ...mockCandidateUpgrade.objectiveAnalysis, roles: ["beater"] },
      });

      it("keeps an on-tribe card curated in another of our cubes without a peer benchmark", () => {
        const genericCurated: MasterCatalogCard = {
          ...mockCandidateUpgrade,
          oracleId: "generic-curated",
          name: "Generic Curated Spell",
          powerScore: { ...mockCandidateUpgrade.powerScore, score: 40 },
        };

        const maybeboard = generateCubeMaybeboard(
          "titou_tribal",
          [
            ...cube,
            goblin("Curated Goblin", 40, ["nico_candyshop"]),
            goblin("Uncurated Goblin", 40, []),
            goblin("Modest Goblin", 24, ["nico_candyshop"]),
            genericCurated,
          ],
          mockMeta,
          undefined,
          undefined,
          new Map(),
          undefined,
          {},
        );

        expect(maybeboard.map((suggestion) => suggestion.card.name)).toEqual(["Curated Goblin"]);
        expect(maybeboard[0]?.role).toBe("archetype_payoff");
        expect(
          maybeboard[0]?.rankingFactors.find((factor) => factor.key === "tribal_coherence"),
        ).toBeDefined();
      });

      it("ranks an on-tribe card ahead of a slightly stronger off-tribe staple", () => {
        const maybeboard = generateCubeMaybeboard(
          "titou_tribal",
          [
            ...cube,
            goblin("Tribal Goblin", 38, ["nico_candyshop"]),
            {
              ...mockCandidateUpgrade,
              oracleId: "staple-spell",
              name: "Staple Spell",
              powerScore: { ...mockCandidateUpgrade.powerScore, score: 41 },
            },
          ],
          mockMeta,
          undefined,
          undefined,
          new Map([["staple spell", ["Peer Cube"]]]),
          undefined,
          {},
        );

        expect(maybeboard.map((suggestion) => suggestion.card.name)).toEqual([
          "Tribal Goblin",
          "Staple Spell",
        ]);
      });
    });

    it("labels a card matched by color only as a staple, not an archetype payoff", () => {
      const discovery = (name: string, roles: CardFunctionalRole[]): MasterCatalogCard => ({
        ...mockCandidateUpgrade,
        oracleId: name,
        name,
        oracleText: "Draw two cards.",
        objectiveAnalysis: { ...mockCandidateUpgrade.objectiveAnalysis, roles },
      });

      const maybeboard = generateCubeMaybeboard(
        "cedric_cube",
        [
          discovery("Generic Draw", ["card_advantage"]),
          discovery("Synergy Draw", ["synergy_payoff"]),
        ],
        { ...mockMeta, cubeKey: "cedric_cube" },
        undefined,
        undefined,
        new Map([
          ["generic draw", ["Peer Cube"]],
          ["synergy draw", ["Peer Cube"]],
        ]),
        undefined,
        {},
      );

      expect(
        Object.fromEntries(maybeboard.map((suggestion) => [suggestion.card.name, suggestion.role])),
      ).toEqual({ "Generic Draw": "staple", "Synergy Draw": "archetype_payoff" });
    });

    describe("EDHREC tribal separation and cross-color tribal freedom (v9)", () => {
      const chromaticMeta = {
        ...mockMeta,
        archetypes: [
          archetype("titou:tribal_werewolves", ["R", "G"], ["Wolf", "Werewolf"]),
          archetype("titou:tribal_vampires", ["B", "W", "R"], ["Vampire"]),
          archetype("titou:tribal_elves", ["G", "B"], ["Elf"]),
          archetype("titou:tribal_humans", ["W", "G"], ["Human"]),
        ],
      };

      it("admits off-color tribal cards with EDHREC synergy even below the generic Elo floor", () => {
        const chiefOfTheWilds: MasterCatalogCard = {
          ...mockCandidateUpgrade,
          oracleId: "chief-of-the-wilds",
          name: "Chief of the Wilds",
          cmc: 4,
          colors: ["B", "G"],
          colorIdentity: ["B", "G"],
          typeLine: "Legendary Creature — Wolf",
          types: ["Creature"],
          subtypes: ["Wolf"],
          oracleText:
            "Menace\nWhenever another Wolf you control enters, put two +1/+1 counters on Chief of the Wilds.",
          presentInCubes: [],
          powerScore: { ...mockCandidateUpgrade.powerScore, score: 18.6 },
        };
        const whiteVampire: MasterCatalogCard = {
          ...mockCandidateUpgrade,
          oracleId: "charismatic-conqueror",
          name: "Charismatic Conqueror",
          cmc: 2,
          colors: ["W"],
          colorIdentity: ["W"],
          typeLine: "Creature — Vampire Soldier",
          types: ["Creature"],
          subtypes: ["Vampire", "Soldier"],
          oracleText:
            "Vigilance\nWhenever an artifact or creature enters under an opponent's control untapped, they may tap it. If they don't, you create a 1/1 white Vampire creature token with lifelink.",
          presentInCubes: [],
          powerScore: { ...mockCandidateUpgrade.powerScore, score: 26 },
        };
        const edhrecMap = new Map([
          [
            "chief of the wilds",
            { tribes: ["Wolf", "Werewolf"], synergy: 0.78, isTopCommander: true },
          ],
          ["charismatic conqueror", { tribes: ["Vampire"], synergy: 0.52, isTopCommander: false }],
        ]);

        const maybeboard = generateCubeMaybeboard(
          "titou_tribal",
          [chiefOfTheWilds, whiteVampire],
          chromaticMeta,
          undefined,
          undefined,
          new Map(),
          undefined,
          {},
          edhrecMap,
        );

        expect(maybeboard.map((s) => s.card.name)).toEqual([
          "Chief of the Wilds",
          "Charismatic Conqueror",
        ]);
        expect(maybeboard[0]?.section).toBe("tribal");
        expect(maybeboard[0]?.tribes).toEqual(["Wolf"]);
        expect(maybeboard[0]?.archetypes).toContain("titou:tribal_werewolves");
        expect(maybeboard[0]?.edhrecSynergy).toBe(0.78);
        expect(maybeboard[1]?.section).toBe("tribal");
        expect(maybeboard[1]?.tribes).toEqual(["Vampire"]);
        expect(maybeboard[1]?.archetypes).toContain("titou:tribal_vampires");
      });

      it("separates tribal suggestions ahead of universal staples and ignores anti-tribe protection", () => {
        const katilda: MasterCatalogCard = {
          ...mockCandidateUpgrade,
          oracleId: "katilda",
          name: "Katilda, Dawnhart Prime",
          cmc: 2,
          colors: ["G", "W"],
          colorIdentity: ["G", "W"],
          typeLine: "Legendary Creature — Human Warlock",
          types: ["Creature"],
          subtypes: ["Human", "Warlock"],
          oracleText: "Protection from Werewolves. Human creatures you control have tap: add mana.",
          presentInCubes: [],
          powerScore: { ...mockCandidateUpgrade.powerScore, score: 20 },
        };
        const genericStaple: MasterCatalogCard = {
          ...mockCandidateUpgrade,
          oracleId: "generic-staple",
          name: "Generic Staple",
          cmc: 2,
          colors: ["R"],
          colorIdentity: ["R"],
          typeLine: "Instant",
          types: ["Instant"],
          subtypes: [],
          oracleText: "Deal 4 damage to any target.",
          presentInCubes: ["nico_candyshop"],
          powerScore: { ...mockCandidateUpgrade.powerScore, score: 45 },
        };
        const edhrecMap = new Map([
          ["katilda, dawnhart prime", { tribes: ["Human"], synergy: 0.58, isTopCommander: true }],
        ]);

        const maybeboard = generateCubeMaybeboard(
          "titou_tribal",
          [katilda, genericStaple],
          chromaticMeta,
          undefined,
          undefined,
          new Map([["generic staple", ["Peer Cube"]]]),
          undefined,
          {},
          edhrecMap,
        );

        expect(maybeboard.map((s) => [s.card.name, s.section, s.tribes])).toEqual([
          ["Katilda, Dawnhart Prime", "tribal", ["Human"]],
          ["Generic Staple", "universal", undefined],
        ]);
      });
    });
  });
});
