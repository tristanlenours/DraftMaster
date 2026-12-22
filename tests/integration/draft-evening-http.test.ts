import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it } from "vitest";

import { createRequestHandler } from "../../scripts/serve-web.mjs";
import { createFinalDeckCoach } from "../../src/coach-advice/final-deck-coach.ts";
import {
  createInMemoryTournamentStore,
  createTournamentCubeCatalog,
} from "../../src/tournaments/adapters.ts";
import {
  createTournamentCoordinator,
  type TournamentProjection,
} from "../../src/tournaments/index.ts";
import {
  createEveningClient,
  editPhysicalList,
  EVENING_CUBE as cube,
} from "../helpers/draft-evening.ts";
import {
  createTournamentSequence,
  createTournamentTestClock,
} from "../helpers/tournament-fixtures.ts";

let directory = "";
let server: Server;
let base = "";

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "dm-evening-"));
  server = createServer(
    createRequestHandler({
      authEnabled: false,
      isTestEnv: true,
      workshopDirectory: join(directory, "workshop"),
      multiplayerDraftPath: join(directory, "multi.json"),
      finalDeckCoach: createFinalDeckCoach(),
      tournamentCoordinator: createTournamentCoordinator({
        store: createInMemoryTournamentStore(),
        cubeCatalog: createTournamentCubeCatalog({ projectRoot: process.cwd() }),
        now: createTournamentTestClock().now,
        createId: createTournamentSequence("id"),
        createSeed: () => 42,
      }),
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});
afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(directory, { recursive: true, force: true });
});

it("enchaîne liste physique, draft à plusieurs, decks et tournoi", async () => {
  const { call, startDraft, draftEverything, finalizeDeck } = createEveningClient(base);
  const physical = await editPhysicalList(join(directory, "workshop"), 400);
  expect(await call(`/api/multiplayer/cube-list?cubeKey=${cube}`)).toMatchObject({
    list: { kind: "physical", revision: 1, cardCount: 400 },
  });

  const [alice = "", bob = ""] = (await startDraft(["Alice", "Bob"])).map((s) => s.resumeToken);
  // The physical list may keep evolving: the table keeps the one it started with.
  await physical.workshop.save(cube, physical.base, 1, { action: "remove", slot: 0 });
  const prints = new Set(physical.cards.map((card) => card.scryfallId));
  await draftEverything([alice, bob], (state, card) => {
    expect(state.workshopRevision).toBe(1);
    expect(prints.has(card.printingId)).toBe(true);
  });

  const fromDraft = (token: string) =>
    call<{ tournament: TournamentProjection; missingDecks: string[] }>(
      "/api/tournaments/from-draft",
      { method: "POST", token },
    );

  await expect(fromDraft(alice)).rejects.toThrow(/Finalisez/u);
  await finalizeDeck(alice);
  const first = await fromDraft(alice);
  expect(first.missingDecks).toEqual(["Bob"]);
  await expect(fromDraft(bob)).rejects.toThrow(/Finalisez/u);
  await finalizeDeck(bob);
  const { tournament, missingDecks } = await fromDraft(bob);

  expect(missingDecks).toEqual([]);
  expect(tournament.tournamentId).toBe(first.tournament.tournamentId);
  expect(tournament.cube?.payload.cards).toHaveLength(400);
  for (const { deck } of tournament.participants) {
    const spells = (deck.cards ?? []).reduce((sum, card) => sum + (card.count ?? 1), 0);
    const lands = Object.values(deck.basicLands ?? {}).reduce((sum, count) => sum + count, 0);
    expect(spells + lands).toBe(40);
    expect(deck.cards?.every((card) => card.imageUrl && card.typeLine)).toBe(true);
  }
  await expect(fromDraft("inconnu")).rejects.toThrow(/reprise/u);
}, 30_000);
