import { describe, expect, it, vi } from "vitest";

import { createTournamentResults } from "../../../src/lumen/tournament-results.ts";
import type { TournamentCoordinator } from "../../../src/tournaments/index.ts";

const participant = (id: string, name: string) => ({
  participantId: id,
  displayName: name,
  normalizedName: name.toLowerCase(),
  deck: { name: `Deck de ${name}`, keyCards: [] },
});
const standing = (id: string, competitiveRank: number) => ({
  participantId: id,
  wins: 2,
  draws: 0,
  losses: 1,
  competitiveRank,
});
const tournament = (tournamentId: string, status: string, day: number) => ({
  tournamentId,
  name: tournamentId,
  status,
  revision: 3,
  createdAt: `2026-12-0${String(day)}T10:00:00.000Z`,
  startedAt: null,
  participants: [participant("a", "Alice"), participant("b", "Bob")],
  standings: [standing("a", 1), standing("b", 2)],
});

describe("Results of an account in tournaments", () => {
  it("lists its own lines, newest first, and reads each revision once", async () => {
    const all = [
      tournament("fini", "completed", 1),
      tournament("cours", "active", 2),
      tournament("prevu", "preparation", 3),
    ];
    const getTournament = vi.fn((id: string) =>
      Promise.resolve({ ok: true, value: all.find((one) => one.tournamentId === id) }),
    );
    const results = createTournamentResults({
      listTournaments: () => Promise.resolve({ ok: true, value: all }),
      getTournament,
    } as unknown as TournamentCoordinator);
    const lines = await results(" ALICE ");
    expect(lines.map(({ tournamentId, rank }) => [tournamentId, rank])).toEqual([
      ["cours", null],
      ["fini", 1],
    ]);
    expect(lines[0]).toMatchObject({ deck: "Deck de Alice", wins: 2, losses: 1, players: 2 });
    expect(await results("Carole")).toEqual([]);
    expect(getTournament).toHaveBeenCalledTimes(2);
  });
});
