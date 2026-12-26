import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { createWorkshopStore } from "../../src/cube-workshop/store.ts";
import { loadSnapshot } from "../../src/cubes/load-snapshot.ts";
import { loadActiveCubeSnapshot } from "../../src/cubes/load-active-snapshot.ts";
import { SoloDraftSession } from "../../src/solo-draft/solo-draft-session.ts";
import { decksToPrint } from "../../src/web/tournament-print.js";
import { getCardImageUrl } from "../../src/web/card-language.js";

const cubeKey = "papayou_cube";

it("keeps every Papayou printing and finish in the workshop and published snapshot", async () => {
  const snapshot = await loadActiveCubeSnapshot(process.cwd(), cubeKey);
  if (!snapshot.ok) throw Error(snapshot.error.message);
  expect(snapshot.value.source.shortId).toBe("1itq2");
  const { cards } = await createWorkshopStore(process.cwd(), "tests/fixtures/empty-workshop").load(
    cubeKey,
  );
  expect(cards).toHaveLength(817);
  const deck = decksToPrint({ payload: snapshot.value }, [{ cards }]);
  expect(deck.cards.map((c) => c.workshopPrint)).toEqual(cards.map((c) => c.scryfallId));
  expect(cards.filter((c) => c.doubleFaced)).toHaveLength(30);
  expect(cards.filter((c) => c.metadata?.Finish === "Foil")).toHaveLength(294);
  expect(cards.filter((c) => c.metadata?.Finish === "Etched")).toHaveLength(5);
  expect(cards.filter((c) => c.metadata?.Finish === "Non-foil")).toHaveLength(518);
  expect(cards.find((c) => c.name === "Miku, Lost but Singing")).toMatchObject({
    setCode: "sld",
    collectorNumber: "1597★",
    scryfallId: "844f3807-9258-452c-80cc-ad8ef6b6863f",
  });
  expect(cards.find((c) => c.name === "Time Warp")).toMatchObject({
    setCode: "sta",
    collectorNumber: "85",
    lang: "ja",
  });
  expect(
    snapshot.value.cards.map((c) => [
      c.oracleId,
      c.name,
      c.printingId,
      c.setCode,
      c.collectorNumber,
      c.finish,
      c.lang,
      c.doubleFaced,
    ]),
  ).toEqual(
    cards.map((c) => [
      c.oracleId,
      c.name,
      c.scryfallId,
      c.setCode,
      c.collectorNumber,
      c.metadata?.Finish,
      c.lang,
      c.doubleFaced,
    ]),
  );
  for (const card of snapshot.value.cards)
    expect(getCardImageUrl(card, "FR")).toContain(card.printingId);
});

it("replaces only the 19 PRM prints with the approved paper editions", async () => {
  const prior = await loadSnapshot("data/cubes/papayou_cube/2026-12-12.1.json");
  const current = await loadSnapshot("data/cubes/papayou_cube/2026-12-12.2.json");
  if (!prior.ok || !current.ok) throw Error("Missing Papayou snapshot");
  const replacements = [
    ["81918", "m21-314"],
    ["82814", "2xm-337"],
    ["83824", "znr-322"],
    ["83758", "znr-335"],
    ["81942", "m21-348"],
    ["78826", "eld-281"],
    ["82828", "2xm-341"],
    ["102233", "2x2-350"],
    ["102247", "2x2-355"],
    ["102259", "2x2-364"],
    ["91277", "mh2-314"],
    ["102269", "2x2-363"],
    ["92728", "afr-293"],
    ["65001", "phou-83"],
    ["102287", "2x2-386"],
    ["102289", "2x2-375"],
    ["91349", "mh2-321"],
    ["102347", "2x2-335"],
    ["82876", "2xm-333"],
  ];
  const changed: string[][] = [];
  for (const before of prior.value.cards) {
    const after = current.value.cards[before.sourceIndex];
    if (!after) throw Error(before.name);
    if (before.setCode !== "prm") {
      expect(after).toEqual({ ...before, instanceId: after.instanceId });
      continue;
    }
    expect(after).toMatchObject({
      oracleId: before.oracleId,
      finish: before.finish,
      lang: before.lang,
    });
    expect(after.printingId).not.toBe(before.printingId);
    changed.push([before.collectorNumber, after.setCode + "-" + after.collectorNumber]);
  }
  expect(changed).toEqual(replacements);
});

it("corrects 75 finishes and switches only Nicol Bolas to the matching foil print", async () => {
  const prior = await loadSnapshot("data/cubes/papayou_cube/2026-12-12.2.json");
  const current = await loadActiveCubeSnapshot(process.cwd(), cubeKey);
  if (!prior.ok || !current.ok) throw Error("Missing Papayou snapshot");
  const raw = JSON.parse(await readFile("data/cubes/papayou_cube/cubecobra-raw.json", "utf8")) as {
    cards: { mainboard: { cardID: string; details: { finishes: string[] } }[] };
  };
  let corrections = 0;
  let replacements = 0;
  for (const before of prior.value.cards) {
    const after = current.value.cards[before.sourceIndex];
    const row = raw.cards.mainboard[before.sourceIndex];
    if (!after || !row || !before.finish || !after.finish) throw Error(before.name);
    expect(row.cardID).toBe(after.printingId);
    expect(row.details.finishes).toContain(after.finish.toLowerCase().replace("-", ""));
    const expected = { ...before, instanceId: after.instanceId };
    if (before.printingId === "3374707f-c203-4a96-aa0d-eef3eca7c17a") {
      expect(after).toEqual({
        ...expected,
        setCode: "sld",
        collectorNumber: "1158",
        printingId: "cc36eb6d-ec33-47c0-a1c7-d02af1800a3a",
        finish: "Foil",
      });
      replacements++;
    } else if (row.details.finishes.includes(before.finish.toLowerCase().replace("-", ""))) {
      expect(after).toEqual(expected);
    } else {
      const finish = row.details.finishes.includes("etched")
        ? "Etched"
        : row.details.finishes.includes("foil")
          ? "Foil"
          : "Non-foil";
      expect(after).toEqual({ ...expected, finish });
      corrections++;
    }
  }
  expect(corrections).toBe(75);
  expect(replacements).toBe(1);
});

it("uses the published prints even outside workshop practice", async () => {
  const session = await SoloDraftSession.create({ cubeKey, playerName: "Test", seed: 42 });
  const state = session.getStateDto();
  expect(state.workshopRevision).toBeUndefined();
  const snapshot = await loadActiveCubeSnapshot(process.cwd(), cubeKey);
  if (!snapshot.ok) throw Error(snapshot.error.message);
  expect(state.currentBooster).toHaveLength(15);
  for (const card of state.currentBooster) {
    const original = snapshot.value.cards.find((c) => c.instanceId === card.instanceId);
    expect(card.workshopPrint).toBe(original?.printingId);
    expect(card.imageUrl).toContain(original?.printingId);
  }
});
