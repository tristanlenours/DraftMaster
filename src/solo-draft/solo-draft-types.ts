import type { EnrichedCard, FinalDeckSummary } from "../simulation/detailed-simulation.ts";
import type { CoachContext, CoachContextResult } from "../cubes/coach-context.ts";
import type { CubeSnapshot } from "../cubes/validate-snapshot.ts";
import type {
  DeckArchetype,
  DeckTier,
  KiviatRadarScores,
  MidDraftReview,
  MtGColor,
  RadarTiers,
} from "../domain/coaching/types.ts";
import type { WheelSignalAnalysis } from "../domain/coaching/wheel-signals.ts";
import type { CoachLanguageModel } from "../coach-advice/coach-language-model.ts";

export type SoloDraftStatus = "drafting" | "deckbuilding" | "completed";

export interface BasicLandCounts {
  readonly Plains: number;
  readonly Island: number;
  readonly Swamp: number;
  readonly Mountain: number;
  readonly Forest: number;
}

export interface SoloDraftDeckRecommendation {
  readonly maindeckCardInstanceIds: readonly string[];
  readonly basicLands: BasicLandCounts;
  readonly archetype: DeckArchetype;
  readonly overallTier: DeckTier;
  readonly radarTiers: RadarTiers;
  readonly source?: "local" | "external" | "fallback" | undefined;
  readonly provider?: string | undefined;
  readonly model?: string | null | undefined;
  readonly strategy?: string | undefined;
  readonly manaRationale?: string | undefined;
  readonly landCountRationale?: string | undefined;
  readonly justification?: string | undefined;
}

import type { FriendProfile } from "../bots/friends/profiles.ts";

export interface SoloDraftSeatDto {
  readonly seatNumber: number;
  readonly id: string;
  readonly name: string;
  readonly botName?: string | undefined;
  readonly title: string;
  readonly role?: string | undefined;
  readonly quote?: string | undefined;
  readonly avatar: string;
  readonly isHuman: boolean;
  readonly level?: string | undefined;
}

export interface SoloDraftStartInput {
  readonly practice?: CubeSnapshot | undefined;
  readonly playerName: string;
  readonly cubeKey?: string | undefined;
  readonly seed?: number | undefined;
  readonly magicienSlug?: string | undefined;
  readonly explicitSessionId?: string | undefined;
  readonly randomizeSeats?: boolean | undefined;
  readonly seatAssignments?: readonly (FriendProfile | null)[] | undefined;
  readonly botIds?: readonly string[] | undefined;
  /** External advice provider; absent means deterministic engine only. */
  readonly languageModel?: CoachLanguageModel | undefined;
  /** Where cubes are read; absent means the published cubes of the project. */
  readonly loadContext?:
    ((cubeKey: string) => Promise<CoachContextResult<CoachContext>>) | undefined;
}

/** Minimal durable state of an in-progress Solo session; picks are replayed on restore. */
export interface SoloDraftPersistenceSnapshot {
  readonly practice?: CubeSnapshot;
  /** Only checked for saves without `botPicks`, whose replay depends on current data. */
  readonly practiceProfile?: string;
  /** The list as dealt: a cube published since then would deal other boosters. */
  readonly cubeSnapshot?: CubeSnapshot | undefined;
  /** Cards picked by seats 1 to 7, per round: card scores may have changed since. */
  readonly botPicks?: readonly (readonly string[])[] | undefined;
  /** Seats played by JEV, per round; absent when no bot used it. */
  readonly jevSeats?: readonly (readonly number[])[] | undefined;
  readonly sessionId: string;
  readonly seed: number;
  readonly playerName: string;
  readonly magicienSlug?: string | undefined;
  readonly cubeKey?: string | undefined;
  readonly humanPicks: readonly string[];
  readonly isHomologated?: boolean | undefined;
  readonly startedAtTimestamp?: number | undefined;
  readonly draftDurationSeconds?: number | undefined;
  readonly totalDurationSeconds?: number | undefined;
  /** The table as dealt (seat 0 is the human): replaying picks needs the same bots. */
  readonly seatAssignments?: readonly (FriendProfile | null)[] | undefined;
  /** Present once the deck is finalized: the result is never recomputed after that. */
  readonly lockedResult?: SoloLockedResult | undefined;
}

/** Wall of Records payload, identified by its session so publication is idempotent. */
export type SoloLeaderboardPayload = Omit<LeaderboardEntry, "id" | "rank"> & {
  readonly sessionId: string;
};

/**
 * Résultat verrouillé: the immutable outcome of a finalized deck plus the state of
 * the outputs derived from it, so a retry finishes them without recomputing.
 */
export interface SoloLockedResult {
  readonly result: SoloDraftFinalResult;
  readonly leaderboardEntryId: string;
  readonly leaderboardPayload: SoloLeaderboardPayload;
  readonly adminEntry: AdminDraftEntry;
  readonly publication: {
    readonly adminRecorded: boolean;
    readonly leaderboardPublished: boolean;
  };
}

export interface SoloDraftPickInput {
  readonly sessionId: string;
  readonly cardInstanceId: string;
}

export interface SoloDeckBuildInput {
  readonly sessionId: string;
  readonly maindeckCardInstanceIds: readonly string[];
  readonly basicLands?: Partial<BasicLandCounts> | undefined;
  readonly landCountRationale?: string | undefined;
  readonly publishToLeaderboard?: boolean | undefined;
}

export interface SoloDraftStateDto {
  readonly workshopRevision?: number;
  readonly sessionId: string;
  readonly seed: number;
  readonly cubeKey: string;
  readonly cubeName: string;
  readonly coachContext: {
    readonly contextVersion: "coach-context@1";
    readonly snapshotId: string;
    readonly archetypeModelVersion?: string | undefined;
  };
  readonly playerName: string;
  readonly magicienSlug?: string | undefined;
  readonly status: SoloDraftStatus;
  readonly roundIndex: number;
  readonly packNumber: 1 | 2 | 3;
  readonly pickNumber: number;
  readonly totalRounds: 45;
  readonly direction: "left" | "right";
  readonly nextBoosterFromBotName: string;
  readonly currentBooster: readonly EnrichedCard[];
  readonly playerPool: readonly EnrichedCard[];
  readonly elapsedSeconds: number;
  readonly isHomologated: boolean;
  readonly lastPickedCard?: EnrichedCard | undefined;
  readonly deckRecommendation?: SoloDraftDeckRecommendation | undefined;
  readonly seats?: readonly SoloDraftSeatDto[] | undefined;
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

export interface SoloDraftPickAdvice {
  readonly topPickId: string;
  readonly topPickName: string;
  readonly reason: string;
  readonly alternatives: readonly {
    readonly id: string;
    readonly name: string;
    readonly reason: string;
  }[];
  readonly provider?: string | undefined;
  readonly packReview?: MidDraftReview | undefined;
  readonly wheelSignals?: WheelSignalAnalysis | undefined;
}

export interface SoloDraftFinalResult {
  readonly sessionId: string;
  readonly playerName: string;
  readonly seed: number;
  readonly evaluation: FinalDeckSummary;
  readonly leaderboardEntry?: LeaderboardEntry | undefined;
  readonly isPublished: boolean;
  readonly isNewHighScore: boolean;
  readonly reports: {
    readonly walkthroughPath: string;
    readonly boostersPath: string;
    readonly walkthroughUrl: string;
    readonly boostersUrl: string;
  };
  readonly seats: readonly AdminDraftSeatSummary[];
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
