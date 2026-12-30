import type { TournamentCoordinator } from "../tournaments/index.ts";

export interface TournamentLine {
  readonly tournamentId: string;
  readonly name: string;
  readonly status: string;
  readonly startedAt: string;
  readonly deck: string;
  readonly wins: number;
  readonly draws: number;
  readonly losses: number;
  /** Null while the tournament is running. */
  readonly rank: number | null;
  readonly players: number;
}

const LISTED = 40;
const normalize = (name: string) => name.trim().toLocaleLowerCase("fr-FR").replace(/\s+/gu, " ");

/** What an account did in the guild's tournaments, found by its name, which only it may carry. */
export function createTournamentResults(
  coordinator: Pick<TournamentCoordinator, "listTournaments" | "getTournament">,
) {
  // A tournament weighs a whole cube; one revision of it never changes.
  const known = new Map<string, { revision: number; lines: ReadonlyMap<string, TournamentLine> }>();

  async function linesOf(tournamentId: string, revision: number) {
    const cached = known.get(tournamentId);
    if (cached?.revision === revision) return cached.lines;
    const found = await coordinator.getTournament(tournamentId);
    if (!found.ok) throw new Error(found.error.message);
    const { name, status, startedAt, createdAt, participants, standings } = found.value;
    const lines = new Map(
      participants.flatMap((participant): [string, TournamentLine][] => {
        const standing = standings.find((row) => row.participantId === participant.participantId);
        if (!standing) return [];
        const { wins, draws, losses, competitiveRank } = standing;
        return [
          [
            participant.normalizedName,
            {
              tournamentId,
              name,
              status,
              startedAt: startedAt ?? createdAt,
              deck: participant.deck.name,
              wins,
              draws,
              losses,
              rank: status === "completed" ? competitiveRank : null,
              players: participants.length,
            },
          ],
        ];
      }),
    );
    known.set(tournamentId, { revision, lines });
    return lines;
  }

  return async (playerName: string): Promise<readonly TournamentLine[]> => {
    const listed = await coordinator.listTournaments({ status: "all", limit: LISTED });
    if (!listed.ok) throw new Error(listed.error.message);
    const started = listed.value.filter(({ status }) => status !== "preparation");
    for (const id of known.keys())
      if (!started.some(({ tournamentId }) => tournamentId === id)) known.delete(id);
    const all = await Promise.all(
      started.map(({ tournamentId, revision }) => linesOf(tournamentId, revision)),
    );
    return all
      .flatMap((lines) => lines.get(normalize(playerName)) ?? [])
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  };
}
