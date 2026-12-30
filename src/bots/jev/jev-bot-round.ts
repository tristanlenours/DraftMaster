import type { JevDecisionModel } from "../../coach-advice/coach-language-model.ts";
import type { CubeMetaDefinition } from "../../cubes/cube-meta-types.ts";
import type { CardEvaluationInput } from "../../domain/coaching/types.ts";
import type { FriendProfile } from "../friends/profiles.ts";
import {
  chooseWithJevBot,
  loadCubeCardsWithScores,
  type JevBotPickResult,
  type JevCubeCardInfo,
} from "./jev-bot-decision.ts";

/** Longest wait a table may owe to JEV; it usually answers in under half a second. */
const ROUND_TIMEOUT_MS = 2_000;
/** After a round without any answer, bots stop asking for a while: an outage must not slow every pick. */
const PAUSE_MS = 60_000;

export interface JevBotSeat<Seat extends number> {
  readonly seatId: Seat;
  /** Absent for the stand-in of a late player: JEV then plays without a personality. */
  readonly profile?: FriendProfile | undefined;
  readonly offeredCards: readonly CardEvaluationInput[];
  readonly priorPool: readonly CardEvaluationInput[];
}

export interface JevBotRound<Seat extends number> {
  readonly model: JevDecisionModel | undefined;
  readonly cubeKey: string;
  readonly cubeMeta?: CubeMetaDefinition | undefined;
  readonly packNumber: number;
  readonly pickNumber: number;
  readonly seats: readonly JevBotSeat<Seat>[];
  readonly now?: () => number;
}

const pausedUntil = new WeakMap<JevDecisionModel, number>();
const rosters = new Map<string, readonly JevCubeCardInfo[]>();

function rosterOf(cubeKey: string): readonly JevCubeCardInfo[] {
  let roster = rosters.get(cubeKey);
  if (!roster) {
    roster = loadCubeCardsWithScores(cubeKey);
    rosters.set(cubeKey, roster);
  }
  return roster;
}

/**
 * Asks JEV for every bot of a round at once. Seats missing from the answer keep their own
 * deterministic policy: without a key, on a timeout, or for the last card of a booster.
 */
export async function askJevBots<Seat extends number>(
  round: JevBotRound<Seat>,
): Promise<ReadonlyMap<Seat, JevBotPickResult>> {
  const picks = new Map<Seat, JevBotPickResult>();
  const { model } = round;
  const now = round.now ?? Date.now;
  const asked = round.seats.filter(({ offeredCards }) => offeredCards.length > 1);
  if (!model?.hasJevKey() || asked.length === 0 || (pausedUntil.get(model) ?? 0) > now()) {
    return picks;
  }
  const cubeCards = rosterOf(round.cubeKey);
  await Promise.all(
    asked.map(async ({ seatId, profile, offeredCards, priorPool }) => {
      const pick = await chooseWithJevBot({
        router: model,
        cubeMeta: round.cubeMeta,
        cubeCards,
        profile,
        packNumber: round.packNumber,
        pickNumber: round.pickNumber,
        direction: round.packNumber === 2 ? "right" : "left",
        offeredCards,
        priorPool,
        timeoutMs: ROUND_TIMEOUT_MS,
      });
      if (pick.usedJev) picks.set(seatId, pick);
    }),
  );
  if (picks.size === 0) pausedUntil.set(model, now() + PAUSE_MS);
  return picks;
}
