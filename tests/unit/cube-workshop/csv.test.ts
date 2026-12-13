import { test, expect } from "vitest";
import { createWorkshopStore } from "../../../src/cube-workshop/store.ts";
import { exportCsv, importCsv } from "../../../src/cube-workshop/cubecobra.ts";
const noNetwork = () => {
  throw Error("offline");
};
test("the published CubeCobra lists round-trip offline by printing, including duplicates", async () => {
  const store = createWorkshopStore(process.cwd(), "tests/fixtures/empty-workshop");
  for (const cube of [
    "titou_tribal",
    "cedric_cube",
    "hugues_pauper",
    "nico_candyshop",
    "titou_arena_peasant_plus",
  ]) {
    const { cards } = await store.load(cube);
    const csv = exportCsv(cards);
    expect(csv).toContain("Set,Collector Number");
    const result = await importCsv(csv, cards, noNetwork);
    expect(result.cards.map((c) => c.scryfallId)).toEqual(cards.map((c) => c.scryfallId));
    expect(exportCsv(result.cards)).toEqual(csv);
  }
});
test("reads quoted fields and rejects substitutions including custom art", async () => {
  const head = "\uFEFFname,Set,Collector Number,board,image URL,Notes\r\n";
  const first = '"Champion of the Parish",isd,6,mainboard,,"a, ""b""\nline"';
  const { cards } = await createWorkshopStore(process.cwd(), "tests/fixtures/empty-workshop").load(
    "titou_tribal",
  );
  const parsed = await importCsv(head + first + "\r\nOther,,,maybeboard,,", cards, noNetwork);
  expect(parsed.skipped).toBe(1);
  expect(parsed.cards[0]?.metadata.Notes).toBe('a, "b"\nline');
  for (const bad of [
    first.replace("Parish", "Wrong"),
    first.replace(",,", ",https://example.org/art,"),
    first.slice(0, -1),
    first.replace("isd,6", ","),
  ])
    await expect(importCsv(head + first + "\r\n" + bad, cards, noNetwork)).rejects.toThrow();
});
