import { describe, expect, it } from "vitest";

import { createSwissRound } from "../../../src/tournaments/internal/pairing.ts";
import type { TournamentRound } from "../../../src/tournaments/index.ts";
import { buildTournamentParticipant } from "../../helpers/tournament-fixtures.ts";

const AT = "2026-09-21T18:00:00.000Z";

/** Confirms every pending match with a varied but reproducible score. */
function playRound(round: TournamentRound): TournamentRound {
  return {
    ...round,
    status: "completed",
    completedAt: AT,
    matches: round.matches.map((match, index) => {
      if (match.status === "confirmed") return match;
      const roll = (index * 7 + round.roundNumber) % 3;
      const [gamesWonA, gamesWonB] = ([[2, 0] as const, [1, 1] as const, [0, 2] as const] as const)[
        roll as 0 | 1 | 2
      ];
      return {
        ...match,
        status: "confirmed" as const,
        resultVersions: [
          {
            version: 1,
            kind: "played" as const,
            gamesWonA,
            gamesWonB,
            drawnGames: 0,
            outcome: roll === 0 ? "a-win" : roll === 1 ? "draw" : "b-win",
            recordedAt: AT,
            requestId: "result",
            replacesVersion: null,
            reason: null,
          },
        ],
        currentResultVersion: 1,
      };
    }),
  };
}

describe("Swiss pairing at full capacity", () => {
  it.each([31, 32])("pairs %i players through five rounds without a rematch", (count) => {
    const participants = Array.from({ length: count }, (_, index) =>
      buildTournamentParticipant(
        `P${String(index + 1)}`,
        `Player ${String(index + 1)}`,
        `Deck ${String(index + 1)}`,
        index,
      ),
    );
    const rounds: TournamentRound[] = [];
    const startedAt = performance.now();
    for (let roundNumber = 1; roundNumber <= 5; roundNumber++) {
      let matchId = 0;
      const round = createSwissRound({
        tournamentId: "scale",
        roundNumber,
        sourceRevision: roundNumber,
        pairingSeed: 42,
        participants,
        standings: [],
        priorRounds: rounds,
        publishedAt: AT,
        requestId: "publish",
        createMatchId: () => `r${String(roundNumber)}-${String(++matchId)}`,
      });
      expect(round.pairingEvidence.cost.rematches).toBe(0);
      const seated = round.matches.flatMap(({ participantAId, participantBId }) =>
        participantBId === null ? [participantAId] : [participantAId, participantBId],
      );
      expect(new Set(seated).size).toBe(count);
      expect(seated).toHaveLength(count);
      rounds.push(playRound(round));
    }
    // The exhaustive search needed 15 s for round 2 alone and blocked the whole server.
    expect(performance.now() - startedAt).toBeLessThan(3_000);
  });
});
