import type { MtGColor } from "../cards/types.ts";

type ArchetypeCategory = "aggro" | "midrange" | "control" | "ramp" | "combo";

export interface DeckArchetype {
  readonly category: ArchetypeCategory;
  readonly primaryColors: readonly MtGColor[];
  readonly splashColors: readonly MtGColor[];
  readonly label: string;
  readonly description: string;
}

export interface KiviatRadarScores {
  readonly power: number;
  readonly synergy: number;
  readonly curve: number;
  readonly mana: number;
  readonly interaction: number;
}

type DeckTier = "S" | "A" | "B" | "C" | "D";

interface RadarTiers {
  readonly power: DeckTier;
  readonly synergy: DeckTier;
  readonly curve: DeckTier;
  readonly mana: DeckTier;
  readonly interaction: DeckTier;
}

export interface BasicLandCounts {
  readonly Plains: number;
  readonly Island: number;
  readonly Swamp: number;
  readonly Mountain: number;
  readonly Forest: number;
}

const BASIC_NAMES = {
  W: "Plains",
  U: "Island",
  B: "Swamp",
  R: "Mountain",
  G: "Forest",
} as const;

/** The oldest records count basic lands by colour letter; readers only know their names. */
export function namedBasicLands(counts: object | null | undefined): BasicLandCounts {
  const known = new Map<string, unknown>(Object.entries(counts ?? {}));
  const named = { Plains: 0, Island: 0, Swamp: 0, Mountain: 0, Forest: 0 };
  for (const [color, land] of Object.entries(BASIC_NAMES)) {
    const count = known.get(land) ?? known.get(color);
    if (typeof count === "number") named[land] = count;
  }
  return named;
}

export interface LeaderboardDeckCard {
  readonly instanceId: string;
  readonly name: string;
  readonly cmc: number;
  readonly typeLine: string;
  readonly colors: readonly MtGColor[];
  readonly isLand: boolean;
  readonly imageUrl?: string | undefined;
}

export interface LeaderboardEntry {
  readonly id: string;
  readonly rank?: number | undefined;
  readonly magicienSlug?: string | undefined;
  readonly playerName: string;
  readonly overallScore: number;
  readonly macroAxes: {
    readonly power: number;
    readonly synergy: number;
    readonly consistency: number;
  };
  readonly radar: KiviatRadarScores;
  readonly archetype: DeckArchetype;
  readonly draftDurationSeconds: number;
  readonly totalDurationSeconds: number;
  readonly seed: number;
  readonly cubeKey: string;
  readonly occurredAt: string;
  readonly isHomologated: boolean;
  readonly reports: {
    readonly walkthroughUrl: string;
    readonly boostersUrl: string;
  };
  readonly maindeckCards: readonly LeaderboardDeckCard[];
  readonly basicLands: BasicLandCounts;
}

interface EnrichedCard {
  readonly workshopPrint?: string;
  readonly setCode?: string;
  readonly collectorNumber?: string;
  readonly lang?: string;
  readonly doubleFaced?: boolean;
  readonly instanceId: string;
  readonly oracleId: string;
  readonly name: string;
  readonly manaCost?: string | undefined;
  readonly cmc: number;
  readonly typeLine: string;
  readonly types: readonly string[];
  readonly colors: readonly MtGColor[];
  readonly isLand: boolean;
  readonly staticScore: number;
  readonly isBomb?: boolean | undefined;
  readonly imageUrl?: string | undefined;
  readonly localImagePath?: string | undefined;
  readonly slug?: string | undefined;
  readonly frenchName?: string | undefined;
  readonly frenchText?: string | undefined;
  readonly frenchImageUrl?: string | undefined;
  readonly localFrenchImagePath?: string | undefined;
  readonly oracleText?: string | undefined;
  readonly howToPlay?: string | undefined;
}

interface FinalDeckSummary {
  readonly maindeckSpells: readonly EnrichedCard[]; // ~23 non-land spells
  readonly maindeckLands: readonly EnrichedCard[]; // ~17 lands
  readonly allMaindeck: readonly EnrichedCard[]; // 40 cards total
  readonly sideboard: readonly EnrichedCard[]; // ~22 cards
  readonly archetype: DeckArchetype;
  readonly overallScore: number;
  readonly overallTier: DeckTier;
  readonly radar: KiviatRadarScores;
  readonly radarTiers: RadarTiers;
  /** Kept as it was written; the site no longer reads it. */
  readonly audit: unknown;
  readonly macroAxes: {
    readonly power: number;
    readonly synergy: number;
    readonly consistency: number; // Courbe + Mana
  };
  readonly strengths: readonly string[];
  readonly weaknesses: readonly string[];
  readonly recommendations: readonly string[];
}

export interface AdminDraftSeatSummary {
  readonly seatId: number;
  readonly isBot: boolean;
  readonly botId: string;
  readonly botName: string;
  readonly title: string;
  readonly quote: string;
  readonly level: string;
  readonly preferredColors: readonly MtGColor[];
  readonly deck: FinalDeckSummary;
}

export interface AdminDraftEntry {
  readonly id: string;
  readonly sessionId: string;
  readonly seed: number;
  readonly cubeKey: string;
  readonly cubeName: string;
  readonly playerName: string;
  readonly startedAt: string;
  readonly completedAt: string;
  readonly draftDurationSeconds: number;
  readonly totalDurationSeconds: number;
  readonly reports: {
    readonly walkthroughUrl: string;
    readonly boostersUrl: string;
  };
  readonly seats: readonly AdminDraftSeatSummary[];
}
