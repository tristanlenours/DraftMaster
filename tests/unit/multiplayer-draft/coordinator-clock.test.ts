import { describe, expect, it } from "vitest";

import {
  createMultiplayerDraftCoordinator,
  type MultiplayerDraftCoordinator,
  type PlayerDraftView,
} from "../../../src/multiplayer-draft/index.ts";
import type { CoachLanguageModel } from "../../../src/coach-advice/coach-language-model.ts";
import { createFakeJev } from "../../helpers/jev.ts";
import {
  buildMultiplayerSnapshot,
  createMemoryMultiplayerDraftStore,
  createSequenceFactory,
  createTestClock,
} from "../../helpers/multiplayer-draft-fixtures.ts";

const GRACE_MS = 3_000;

async function startTable(
  names: readonly string[],
  pickSeconds?: number,
  botModel?: CoachLanguageModel,
) {
  const clock = createTestClock();
  const store = createMemoryMultiplayerDraftStore();
  const dependencies = {
    store,
    botModel,
    now: clock.now,
    createId: createSequenceFactory("participant"),
    createResumeToken: (requestId: string) => `resume-${requestId}`,
    createSessionId: () => "abcdef123456",
    createSeed: () => 42,
    loadSnapshot: () => Promise.resolve(buildMultiplayerSnapshot()),
  };
  const coordinator = createMultiplayerDraftCoordinator(dependencies);
  const seats: { participantId: string; resumeToken: string }[] = [];
  for (const [index, playerName] of names.entries()) {
    const joined = await coordinator.join({
      requestId: `join-${playerName}`,
      expectedRevision: index,
      playerName,
      ...(index === 0 ? { cubeKey: "titou_tribal" } : {}),
      ...(index === 0 && pickSeconds ? { pickSeconds } : {}),
    });
    if (!joined.ok) throw new Error(joined.error.message);
    seats.push(joined.value);
  }
  for (const [index, { resumeToken }] of seats.entries()) {
    const ready = await coordinator.setReady({
      requestId: `ready-${String(index)}`,
      expectedRevision: names.length + index,
      resumeToken,
      ready: true,
    });
    if (!ready.ok) throw new Error(ready.error.message);
  }
  const [alice, bob, chloe] = seats;
  if (!alice || !bob) throw new Error("Deux joueurs attendus.");
  return { clock, store, dependencies, coordinator, alice, bob, chloe };
}

async function view(
  coordinator: MultiplayerDraftCoordinator,
  resumeToken: string,
): Promise<Readonly<PlayerDraftView>> {
  const state = await coordinator.getPlayerState(resumeToken);
  if (!state.ok) throw new Error(state.error.message);
  return state.value;
}

let pickCount = 0;
async function pickFirst(coordinator: MultiplayerDraftCoordinator, resumeToken: string) {
  const state = await view(coordinator, resumeToken);
  const card = state.currentBooster[0];
  if (!card) throw new Error("Booster vide.");
  const result = await coordinator.submitPick({
    requestId: `pick-${String(++pickCount)}`,
    expectedRevision: state.revision,
    resumeToken,
    packNumber: state.packNumber,
    pickNumber: state.pickNumber,
    cardInstanceId: card.instanceId,
  });
  if (!result.ok) throw new Error(result.error.message);
  return card.instanceId;
}

describe("Chrono d'un draft multijoueur", () => {
  it("annonce le chrono du Salon et refuse une duree inconnue", async () => {
    const coordinator = createMultiplayerDraftCoordinator({
      store: createMemoryMultiplayerDraftStore(),
      now: createTestClock().now,
      createId: createSequenceFactory("participant"),
      createResumeToken: (requestId) => `resume-${requestId}`,
    });
    const command = { requestId: "join", expectedRevision: 0, playerName: "A", cubeKey: "x" };
    await expect(coordinator.join({ ...command, pickSeconds: 7 })).resolves.toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT", details: { field: "pickSeconds" } },
    });
    const joined = await coordinator.join({ ...command, pickSeconds: 60 });
    if (!joined.ok) throw new Error(joined.error.message);
    expect(joined.value.state.pickSeconds).toBe(60);
    const change = { expectedRevision: 1, resumeToken: joined.value.resumeToken, cubeKey: "y" };
    const without = await coordinator.changeCube({ ...change, requestId: "c", pickSeconds: null });
    expect(without).toMatchObject({ ok: true, value: { cubeKey: "y" } });
    expect(without.ok && without.value.pickSeconds).toBeUndefined();
  });

  it("laisse jouer jusqu'au bout du temps, puis choisit pour le seul retardataire", async () => {
    const { clock, coordinator, alice, bob, store } = await startTable(["Alice", "Bob"], 60);
    clock.advanceBy(10_000);
    expect(await view(coordinator, bob.resumeToken)).toMatchObject({
      pickSeconds: 60,
      remainingMs: 50_000,
    });
    const chosen = await pickFirst(coordinator, alice.resumeToken);
    const bobBooster = (await view(coordinator, bob.resumeToken)).currentBooster;

    clock.advanceBy(50_000 + GRACE_MS - 1);
    expect(await view(coordinator, bob.resumeToken)).toMatchObject({
      pickNumber: 1,
      remainingMs: 0,
    });
    clock.advanceBy(1);
    const after = await view(coordinator, bob.resumeToken);
    expect(after).toMatchObject({ pickNumber: 2, remainingMs: 60_000, heldByBot: false });
    expect(bobBooster.map(({ instanceId }) => instanceId)).toContain(after.pool[0]?.instanceId);
    const alicePool = (await view(coordinator, alice.resumeToken)).pool;
    expect(alicePool.map(({ instanceId }) => instanceId)).toEqual([chosen]);
    expect((await store.load())?.events.at(-1)).toMatchObject({
      type: "DraftRoundCommitted",
      automaticPicks: [bob.participantId],
    });
  });

  it("fait choisir JEV pour les bots et pour le retardataire, jamais pour un joueur present", async () => {
    const jev = createFakeJev((names) => names[0]);
    const { clock, coordinator, alice, bob, store } = await startTable(
      ["Alice", "Bob"],
      60,
      jev.model,
    );
    const chosen = await pickFirst(coordinator, alice.resumeToken);
    expect(jev.states).toHaveLength(0);
    clock.advanceBy(60_000 + GRACE_MS);
    const after = await view(coordinator, bob.resumeToken);
    expect(after.pickNumber).toBe(2);
    expect(jev.states).toHaveLength(7);
    const alicePool = (await view(coordinator, alice.resumeToken)).pool;
    expect(alicePool.map(({ instanceId }) => instanceId)).toEqual([chosen]);
    const round = (await store.load())?.events.at(-1);
    expect(round?.type === "DraftRoundCommitted" && round.jevSeats).toHaveLength(7);
  });

  it("ne regle qu'un Tour quand toute la table revient apres une longue pause", async () => {
    const { clock, coordinator, alice } = await startTable(["Alice", "Bob"], 45);
    clock.advanceBy(3_600_000);
    expect(await view(coordinator, alice.resumeToken)).toMatchObject({
      pickNumber: 2,
      remainingMs: 45_000,
      heldByBot: false,
    });
  });

  it("confie le siege au bot apres deux Tours manques, puis rend la main", async () => {
    const { clock, coordinator, alice, bob } = await startTable(["Alice", "Bob"], 45);
    for (let round = 0; round < 2; round += 1) {
      await pickFirst(coordinator, alice.resumeToken);
      clock.advanceBy(45_000 + GRACE_MS);
    }
    expect(await view(coordinator, bob.resumeToken)).toMatchObject({
      pickNumber: 3,
      heldByBot: true,
    });
    await pickFirst(coordinator, alice.resumeToken);
    const held = await view(coordinator, bob.resumeToken);
    expect(held).toMatchObject({ pickNumber: 4, waitingFor: ["Alice"] });
    expect(held.pool).toHaveLength(3);

    const command = {
      requestId: "pick-held",
      expectedRevision: held.revision,
      resumeToken: bob.resumeToken,
      packNumber: 1,
      pickNumber: 4,
      cardInstanceId: held.currentBooster[0]?.instanceId ?? "",
    };
    await expect(coordinator.submitPick(command)).resolves.toMatchObject({
      ok: false,
      error: { code: "SEAT_HELD_BY_BOT" },
    });
    await expect(
      coordinator.reclaimSeat({
        requestId: "reclaim",
        expectedRevision: held.revision,
        resumeToken: bob.resumeToken,
      }),
    ).resolves.toMatchObject({ ok: true, value: { heldByBot: false } });
    await pickFirst(coordinator, alice.resumeToken);
    expect(await view(coordinator, bob.resumeToken)).toMatchObject({ waitingFor: ["Bob"] });
  });

  it("ne laisse jamais une table entiere aux bots", async () => {
    const { clock, coordinator, alice, bob } = await startTable(["Alice", "Bob"], 45);
    for (let round = 0; round < 4; round += 1) {
      clock.advanceBy(45_000 + GRACE_MS);
      await view(coordinator, alice.resumeToken);
    }
    expect(await view(coordinator, alice.resumeToken)).toMatchObject({ heldByBot: false });
    expect(await view(coordinator, bob.resumeToken)).toMatchObject({ heldByBot: false });
  });

  it("n'impose rien sans chrono, meme apres une journee", async () => {
    const { clock, coordinator, alice, bob } = await startTable(["Alice", "Bob"]);
    await pickFirst(coordinator, alice.resumeToken);
    clock.advanceBy(86_400_000);
    const state = await view(coordinator, bob.resumeToken);
    expect(state).toMatchObject({ pickNumber: 1, pickSubmitted: false, waitingFor: ["Bob"] });
    expect(state.remainingMs).toBeUndefined();
  });
});

describe("Bot remplacant un joueur absent", () => {
  async function handOver(
    table: Awaited<ReturnType<typeof startTable>>,
    participantId = table.bob.participantId,
    requestId = "hand-over",
  ) {
    const { revision } = await view(table.coordinator, table.alice.resumeToken);
    return table.coordinator.handOverSeat({
      requestId,
      expectedRevision: revision,
      resumeToken: table.alice.resumeToken,
      participantId,
    });
  }

  it("refuse tant que le joueur donne signe de vie", async () => {
    const table = await startTable(["Alice", "Bob"]);
    table.clock.advanceBy(59_000);
    await view(table.coordinator, table.bob.resumeToken);
    table.clock.advanceBy(59_999);
    expect((await view(table.coordinator, table.alice.resumeToken)).absentees).toEqual([]);
    await expect(handOver(table)).resolves.toMatchObject({
      ok: false,
      error: { code: "SEAT_NOT_ABSENT" },
    });
  });

  it("debloque le Tour et continue sans attendre le joueur, sans chrono", async () => {
    const table = await startTable(["Alice", "Bob"]);
    await pickFirst(table.coordinator, table.alice.resumeToken);
    table.clock.advanceBy(60_000);
    expect((await view(table.coordinator, table.alice.resumeToken)).absentees).toEqual([
      { participantId: table.bob.participantId, displayName: "Bob" },
    ]);
    const handed = await handOver(table);
    expect(handed).toMatchObject({
      ok: true,
      value: { pickNumber: 2, absentees: [], seatsHeldByBot: ["Bob"], waitingFor: ["Alice"] },
    });
    await expect(handOver(table, undefined, "again")).resolves.toMatchObject({ ok: true });
    for (let pick = 1; pick < 45; pick += 1) {
      await pickFirst(table.coordinator, table.alice.resumeToken);
    }
    const bob = await view(table.coordinator, table.bob.resumeToken);
    expect(bob.status).toBe("deckbuilding");
    expect(new Set(bob.pool.map(({ instanceId }) => instanceId)).size).toBe(45);
    const events = (await table.store.load())?.events ?? [];
    expect(events.filter(({ type }) => type === "SeatHandedToBot")).toMatchObject([
      { participantId: table.bob.participantId, reason: "absence" },
    ]);
  });

  it("garde le choix deja confirme et attend les autres joueurs presents", async () => {
    const table = await startTable(["Alice", "Bob", "Chloe"]);
    const chosen = await pickFirst(table.coordinator, table.bob.resumeToken);
    table.clock.advanceBy(60_000);
    await view(table.coordinator, table.chloe?.resumeToken ?? "");
    // Bob a deja joue ce Tour : la table ne l'attend pas.
    await expect(handOver(table)).resolves.toMatchObject({
      ok: false,
      error: { code: "SEAT_NOT_ABSENT" },
    });
    await pickFirst(table.coordinator, table.alice.resumeToken);
    await pickFirst(table.coordinator, table.chloe?.resumeToken ?? "");
    const bob = await view(table.coordinator, table.bob.resumeToken);
    expect(bob.pool.map(({ instanceId }) => instanceId)).toEqual([chosen]);
  });

  it("refuse un joueur remplace, soi-meme ou un inconnu", async () => {
    const table = await startTable(["Alice", "Bob"]);
    table.clock.advanceBy(60_000);
    for (const [index, id] of [table.alice.participantId, "inconnu"].entries()) {
      await expect(handOver(table, id, `bad-${String(index)}`)).resolves.toMatchObject({
        ok: false,
        error: { code: "SEAT_NOT_ABSENT" },
      });
    }
    await handOver(table);
    const { revision } = await view(table.coordinator, table.bob.resumeToken);
    await expect(
      table.coordinator.handOverSeat({
        requestId: "revenge",
        expectedRevision: revision,
        resumeToken: table.bob.resumeToken,
        participantId: table.alice.participantId,
      }),
    ).resolves.toMatchObject({ ok: false, error: { code: "SEAT_HELD_BY_BOT" } });
  });

  it("laisse une minute a chacun apres un redemarrage du serveur", async () => {
    const table = await startTable(["Alice", "Bob"]);
    table.clock.advanceBy(600_000);
    const restarted = createMultiplayerDraftCoordinator(table.dependencies);
    expect((await view(restarted, table.alice.resumeToken)).absentees).toEqual([]);
    table.clock.advanceBy(60_000);
    expect((await view(restarted, table.alice.resumeToken)).absentees).toHaveLength(1);
  });
});
