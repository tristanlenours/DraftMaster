import { createHash } from "node:crypto";

import { assignRelativeTiers } from "../cards/relative-tier-engine.ts";
import { validateArchetypeSynergyProfileJson } from "../cubes/archetype-synergy-profile.ts";
import type {
  ArchetypeCardRoleDefinition,
  ArchetypeSynergyProfileDocument,
} from "../cubes/archetype-synergy-profile-types.ts";
import type { CubeDocument, CubePowerTier, MetaPacing } from "../cubes/cube-meta-types.ts";
import { validateCubeMetaJson } from "../cubes/cube-meta.ts";
import { validateCubeDocumentJson } from "../cubes/cube-registry.ts";
import { workshopCardFromRaw } from "../cube-workshop/raw-card.ts";
import { guildSnapshot } from "../cube-workshop/training.ts";
import { archetypeFit, type AssembledArchetype, type AssembledCube } from "./assemble.ts";
import { themeLabel } from "./themes.ts";
import type { ArchetypeCategory, CubeBrief, CubeConcept, LibraryCard } from "./types.ts";

export const PROVISIONAL_REASON =
  "Profil d’archétypes provisoire : écrit par l’IA à la création du cube, sans relecture.";

const MAYBEBOARD_SIZE = 40;

const POWER_TIERS: Readonly<Record<CubeBrief["power"], CubePowerTier>> = {
  pauper: "pauper",
  peasant: "peasant",
  synergy: "synergy_unpowered",
  vintage: "powered_vintage",
};

const PACE: Readonly<
  Record<MetaPacing, { turn: number; window: string; speed: number; text: string; deck: string }>
> = {
  blistering_fast: {
    turn: 3,
    window: "T1-T3",
    speed: 9,
    text: "Les parties se décident très tôt.",
    deck: "Beaucoup de jeux à un et deux manas, et des réponses aussi peu chères.",
  },
  aggro_favored: {
    turn: 3.5,
    window: "T2-T4",
    speed: 7.5,
    text: "Le premier à dérouler sa courbe prend l’avantage.",
    deck: "Une courbe basse et de quoi reprendre la main quand l’autre a commencé.",
  },
  balanced: {
    turn: 4,
    window: "T3-T5",
    speed: 6,
    text: "Agression, milieu de partie et contrôle ont chacun leur chance.",
    deck: "Des jeux aux tours 2 et 3, puis un plan clair pour gagner.",
  },
  midrange_attrition: {
    turn: 4.5,
    window: "T3-T6",
    speed: 5,
    text: "Les échanges s’enchaînent et les cartes à double usage font la différence.",
    deck: "Des réponses, de l’avantage de cartes et quelques menaces solides.",
  },
  control_combo_heavy: {
    turn: 5,
    window: "T4-T6",
    speed: 4.5,
    text: "Les parties laissent le temps de préparer un grand tour.",
    deck: "De quoi tenir jusqu’au tour 5, puis une vraie façon de conclure.",
  },
};

const CREATURES: Readonly<Record<ArchetypeCategory, readonly [number, number]>> = {
  aggro: [15, 18],
  midrange: [14, 17],
  control: [8, 12],
  ramp: [12, 16],
  combo: [10, 15],
};

export interface CubeFigures {
  readonly cards: number;
  readonly creaturePercentage: number;
  readonly interactionPercentage: number;
  readonly averageCmc: number;
  readonly fixingLands: number;
}

export function measureCube(cards: readonly LibraryCard[]): CubeFigures {
  const spells = cards.filter((card) => !card.isLand);
  const percentage = (count: number) => Math.round((count / spells.length) * 1000) / 10;
  return {
    cards: cards.length,
    creaturePercentage: percentage(spells.filter((card) => card.isCreature).length),
    interactionPercentage: percentage(spells.filter((card) => card.isInteraction).length),
    averageCmc:
      Math.round((spells.reduce((sum, card) => sum + card.cmc, 0) / spells.length) * 100) / 100,
    fixingLands: cards.length - spells.length,
  };
}

export interface GuildCubeInput {
  readonly cubeKey: string;
  readonly name: string;
  readonly owner: string;
  readonly at: string;
  readonly brief: CubeBrief;
  readonly concept: CubeConcept;
  readonly assembled: AssembledCube;
  readonly pool: readonly LibraryCard[];
  /** The model that wrote the profile, for provenance. */
  readonly provider: string;
}

function archetypeId(cubeKey: string, archetype: AssembledArchetype): string {
  return `${cubeKey}:${archetype.colors.join("").toLowerCase()}`;
}

function cardRole(
  card: LibraryCard,
  archetype: AssembledArchetype,
  provider: string,
): ArchetypeCardRoleDefinition {
  const isKey = archetype.keys.includes(card.oracleId);
  return {
    oracleId: card.oracleId,
    name: card.name,
    strength: isKey ? "key" : "support",
    roles: [
      isKey ? "payoff" : card.isInteraction ? "interaction" : card.isCreature ? "body" : "enabler",
    ],
    families: [isKey ? "moteur" : "soutien"],
    evidence: [
      archetype.inferred.has(card.oracleId)
        ? {
            source: "oracle_rule",
            detail: `Retenue par le moteur d’après ses étiquettes, pour ${archetype.name}.`,
          }
        : {
            source: "curated_inference",
            detail: `Choisie par ${provider} à la création du cube, pour ${archetype.name}. Non relue.`,
          },
    ],
    confidence: "D",
  };
}

function maybeboard(input: GuildCubeInput, ids: readonly string[]) {
  const { assembled, cubeKey, pool } = input;
  const inCube = new Set(assembled.cards.map((card) => card.oracleId));
  const tiers = new Map(
    assignRelativeTiers(pool.map(({ oracleId, name, score }) => ({ oracleId, name, score }))).map(
      ({ card, tier }) => [card.oracleId, tier],
    ),
  );
  return pool
    .filter((card) => !inCube.has(card.oracleId) && !card.isLand)
    .map((card) => {
      const served = assembled.archetypes.filter((arch) => archetypeFit(card, arch) >= 0.5);
      return { card, served, value: served.length * 6 + card.score };
    })
    .filter(({ served }) => served.length > 0)
    .sort((left, right) => right.value - left.value)
    .slice(0, MAYBEBOARD_SIZE)
    .map(({ card, served, value }) => ({
      card: {
        oracleId: card.oracleId,
        name: card.name,
        score: card.score,
        tier: tiers.get(card.oracleId) ?? "C",
        cmc: card.cmc,
        typeLine: card.typeLine,
        imageUrl: card.source.details.image_normal,
        colors: card.colors,
        set: card.source.details.set,
      },
      archetypes: served.map((arch) => ids[assembled.archetypes.indexOf(arch)] ?? cubeKey),
      role: "archetype_support",
      section: "universal",
      tribes: [],
      rationale: `Restée hors de la liste à la création. Sert ${served.map(({ name }) => name).join(", ")}.`,
      replacesCards: [],
      rankingScore: Math.round(value * 10) / 10,
    }));
}

function must<T>(
  result:
    { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: unknown },
): T {
  if (!result.ok) throw new Error(`Invalid guild cube file: ${JSON.stringify(result.error)}`);
  return result.value;
}

/** Writes a guild cube in the exact shape of a published one, checked by the same validators. */
export function guildCubeFiles(input: GuildCubeInput): ReadonlyMap<string, string> {
  const { assembled, at, brief, concept, cubeKey, name, owner } = input;
  const byId = new Map(assembled.cards.map((card) => [card.oracleId, card]));
  const ids = assembled.archetypes.map((archetype) => archetypeId(cubeKey, archetype));

  const mainboard = assembled.cards.map((card, index) => ({
    ...card.source,
    tags: assembled.archetypes
      .filter(({ keys, supports }) => [...keys, ...supports].includes(card.oracleId))
      .map((archetype) => archetype.name),
    status: "Not Owned",
    notes: "",
    board: "mainboard",
    index,
  }));
  const raw = JSON.stringify({
    id: cubeKey,
    shortId: cubeKey,
    name,
    owner: { username: owner },
    description: concept.description,
    cardCount: mainboard.length,
    dateLastUpdated: Date.parse(at),
    cards: { mainboard },
  });
  const snapshot = guildSnapshot({
    cubeKey,
    cubeName: name,
    revision: 1,
    at,
    cards: mainboard.map(workshopCardFromRaw),
  });

  const figures = measureCube(assembled.cards);
  const pace = PACE[concept.pacing];
  const meta = {
    schemaVersion: 1,
    cubeKey,
    name,
    owner,
    coachReadiness: { status: "partial", reason: PROVISIONAL_REASON },
    activeSnapshotId: snapshot.snapshotId,
    cardCount: figures.cards,
    powerTier: POWER_TIERS[brief.power],
    pacing: concept.pacing,
    description: concept.description,
    fundamentalTurn: {
      targetTurn: pace.turn,
      criticalWindow: pace.window,
      pacingDescription: pace.text,
      deckExpectation: pace.deck,
    },
    technicalAxes: {
      speedIndex: pace.speed,
      interactionDensityPercentage: figures.interactionPercentage,
      averageCmcEstimate: figures.averageCmc,
      fixingQuality: "custom",
    },
    philosophy: concept.philosophy,
    dominantMechanics: [
      ...new Set(assembled.archetypes.flatMap(({ themes }) => themes.map(themeLabel))),
    ].slice(0, 8),
    fixingDensityPercentage: Math.round((figures.fixingLands / figures.cards) * 1000) / 10,
    archetypes: assembled.archetypes.map((archetype, index) => ({
      id: ids[index] ?? cubeKey,
      name: archetype.name,
      primaryColors: archetype.colors,
      ...(archetype.tribe ? { creatureTypes: [archetype.tribe] } : {}),
      category: archetype.category,
      description: archetype.description,
      gameplan: archetype.gameplan,
      keyCards: archetype.keys,
      supportCards: archetype.supports,
      recommendedCreatureCount: CREATURES[archetype.category],
      recommendedRemovalCount: [3, 6],
    })),
    scoringProfile: {
      tribalSynergyMultiplier: assembled.archetypes.some(({ tribe }) => tribe) ? 1.5 : 0.6,
      comboSynergyMultiplier: 0.8,
      fixingPriorityBonus: 1.8,
      curveStrictness: 1.8,
    },
  } satisfies CubeDocument;

  const profile: ArchetypeSynergyProfileDocument = {
    schemaVersion: 1,
    modelVersion: "archetype-synergy@2",
    cubeKey,
    cubeSnapshotId: snapshot.snapshotId,
    provenance: {
      sourceRawSha256: createHash("sha256").update(raw, "utf8").digest("hex"),
      generatorVersion: "build-archetype-synergy-profiles@2",
    },
    archetypes: assembled.archetypes.map((archetype, index) => ({
      id: ids[index] ?? cubeKey,
      name: archetype.name,
      targetPoints: 14,
      requiredFamilies: [
        { id: "moteur", name: "Carte clé du plan", minimum: 1 },
        {
          id: "soutien",
          name: "Soutien du plan",
          minimum: Math.max(1, Math.min(5, archetype.supports.length)),
        },
      ],
      cards: [...archetype.keys, ...archetype.supports].flatMap((id) => {
        const card = byId.get(id);
        return card ? [cardRole(card, archetype, input.provider)] : [];
      }),
    })),
  };

  const suggestions = {
    schemaVersion: 2,
    engineVersion: "cube-creation@1",
    cubeKey,
    snapshotId: snapshot.snapshotId,
    generatedAt: at,
    upgrades: {},
    maybeboard: maybeboard(input, ids),
  };

  const metaText = JSON.stringify(meta);
  must(validateCubeDocumentJson(metaText));
  must(validateCubeMetaJson(metaText));
  const profileText = JSON.stringify(profile);
  must(validateArchetypeSynergyProfileJson(profileText));

  return new Map([
    ["cube.json", metaText],
    ["cube-meta.json", metaText],
    ["cubecobra-raw.json", raw],
    [`${snapshot.version}.json`, JSON.stringify(snapshot)],
    ["archetype-synergy-v1.json", profileText],
    ["cube-suggestions.json", JSON.stringify(suggestions)],
    [
      "creation.json",
      JSON.stringify({ at, brief, provider: input.provider, warnings: assembled.warnings }),
    ],
  ]);
}
