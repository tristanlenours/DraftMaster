import { describe, expect, it } from "vitest";

import {
  createTournamentCoordinator,
  createTournamentFromDraft,
  type FinishedDraft,
} from "../../../src/tournaments/index.ts";
import { createInMemoryTournamentStore } from "../../../src/tournaments/adapters.ts";
import {
  buildTournamentCubeSnapshot,
  buildTournamentSourceSnapshot,
  createTournamentSequence,
  createTournamentTestClock,
} from "../../helpers/tournament-fixtures.ts";

const published = buildTournamentCubeSnapshot();
const source = buildTournamentSourceSnapshot();
const physical = {
  ...source,
  snapshotId: `${source.cubeKey}@2026-12-22.7`,
  source: { ...source.source, provider: "DraftMaster" as const, cubeRevision: 7 },
};

function createCoordinator() {
  return createTournamentCoordinator({
    store: createInMemoryTournamentStore(),
    cubeCatalog: {
      listCubes: () =>
        Promise.resolve({
          ok: true,
          value: [
            {
              cubeKey: published.cubeKey,
              cubeName: "Titou Tribal",
              activeSnapshotId: published.snapshotId,
            },
          ],
        }),
      loadSnapshot: () => Promise.resolve({ ok: true, value: published }),
    },
    now: createTournamentTestClock().now,
    createId: createTournamentSequence("id"),
    createSeed: () => 42,
  });
}

const lands = { Plains: 0, Island: 0, Swamp: 0, Mountain: 17, Forest: 0 };
const deck = (name: string) => ({
  name,
  cards: [{ oracleId: "bolt", name: "Lightning Bolt", count: 1 }],
  basicLands: lands,
});

function finishedDraft(names: readonly string[], unfinished: readonly string[] = []) {
  return {
    sessionId: "abcdef123456",
    startedAt: "2026-12-22T22:30:00.000Z",
    snapshot: physical,
    players: names.map((displayName) => ({
      displayName,
      deck: unfinished.includes(displayName) ? null : deck(`Deck de ${displayName}`),
    })),
  } satisfies FinishedDraft;
}

async function create(
  coordinator: ReturnType<typeof createCoordinator>,
  draft: Readonly<FinishedDraft>,
) {
  const result = await createTournamentFromDraft(coordinator, draft);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe("Tournoi créé depuis un Draft multijoueur", () => {
  it("inscrit les joueurs avec leurs decks et la liste réellement draftée", async () => {
    const { tournament, missingDecks } = await create(
      createCoordinator(),
      finishedDraft(["Alice", "Bob", "Chloé"]),
    );
    expect(missingDecks).toEqual([]);
    expect(tournament).toMatchObject({
      name: "Draft Titou Tribal du 22/12/2026",
      status: "preparation",
      format: "round-robin-three",
      plannedRoundCount: 3,
      cube: {
        cubeName: "Titou Tribal · liste physique v7",
        snapshotId: physical.snapshotId,
      },
    });
    expect(tournament.participants.map(({ displayName }) => displayName)).toEqual([
      "Alice",
      "Bob",
      "Chloé",
    ]);
    expect(tournament.participants[0]?.deck).toMatchObject({
      name: "Deck de Alice",
      cards: [{ name: "Lightning Bolt", count: 1 }],
      basicLands: { Mountain: 17 },
    });
  });

  it.each([
    [2, "round-robin", 1],
    [4, "round-robin", 3],
    [5, "swiss", 3],
    [8, "swiss", 3],
  ] as const)("propose un format jouable à %i", async (count, format, rounds) => {
    const names = Array.from({ length: count }, (_, index) => `Joueur ${String(index + 1)}`);
    const { tournament } = await create(createCoordinator(), finishedDraft(names));
    expect(tournament).toMatchObject({ format, plannedRoundCount: rounds });
  });

  it("rend le même tournoi à chaque joueur, puis complète les decks tardifs", async () => {
    const coordinator = createCoordinator();
    const names = ["Alice", "Bob"];
    const first = await create(coordinator, finishedDraft(names, ["Bob"]));
    expect(first.missingDecks).toEqual(["Bob"]);
    expect(first.tournament.participants[1]?.deck).toMatchObject({
      name: "Deck à compléter",
      cards: [],
    });

    const second = await create(coordinator, finishedDraft(names));
    expect(second.tournament.tournamentId).toBe(first.tournament.tournamentId);
    expect(second.missingDecks).toEqual([]);
    expect(second.tournament.participants[1]?.deck.name).toBe("Deck de Bob");

    const third = await create(coordinator, finishedDraft(names));
    expect(third.tournament.revision).toBe(second.tournament.revision);
    const list = await coordinator.listTournaments();
    expect(list.ok && list.value).toHaveLength(1);
  });

  it("ne remplace jamais un deck déjà déclaré dans le tournoi", async () => {
    const coordinator = createCoordinator();
    const { tournament } = await create(coordinator, finishedDraft(["Alice", "Bob"]));
    const alice = tournament.participants[0];
    if (!alice) throw new Error("Alice manque.");
    await coordinator.execute({
      type: "update-participant-deck",
      requestId: "edit",
      tournamentId: tournament.tournamentId,
      expectedRevision: tournament.revision,
      participantId: alice.participantId,
      deckName: "Version corrigée",
      cards: [{ name: "Shock", count: 1 }],
      basicLands: lands,
    });
    const again = await create(coordinator, finishedDraft(["Alice", "Bob"]));
    expect(again.tournament.participants[0]?.deck.name).toBe("Version corrigée");
  });

  it("conserve la liste physique quand la configuration est réenregistrée", async () => {
    const coordinator = createCoordinator();
    const { tournament } = await create(coordinator, finishedDraft(["Alice", "Bob"]));
    const saved = await coordinator.execute({
      type: "replace-setup",
      requestId: "rename",
      tournamentId: tournament.tournamentId,
      expectedRevision: tournament.revision,
      name: "Soirée de Noël",
      cubeKey: physical.cubeKey,
      format: "swiss",
      plannedRoundCount: 3,
      participants: tournament.participants.map((participant) => ({
        participantId: participant.participantId,
        displayName: participant.displayName,
        deckName: participant.deck.name,
      })),
    });
    expect(saved.ok && saved.value.cube?.snapshotId).toBe(physical.snapshotId);
  });
});
