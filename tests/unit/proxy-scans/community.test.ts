import { expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { communityCard } from "../../../src/proxy-scans/community.ts";
import { InvalidChange } from "../../../src/cube-workshop/workshop.ts";

it("keeps editions separate, deduplicates texts and rejects invalid proofs without publication", async () => {
  const dir = await mkdtemp(join(tmpdir(), "proofs-"));
  try {
    const card = communityCard(dir, "9c983eda-a956-4e56-aebd-021195116a9d");
    const entry = {
      print: "print1",
      edition: "MPS #15",
      key: "key",
      translation: { name: "Pétale", typeLine: "Artefact", rulesText: "{T}", flavorText: "" },
    };
    await card.save(entry);
    await card.save(entry);
    await card.save({ ...entry, print: "print2", edition: "TMP" });
    await expect(card.save({ ...entry, png: "YWJj" })).rejects.toThrow(InvalidChange);
    await expect(card.save({ ...entry, translation: { name: "" } })).rejects.toThrow(InvalidChange);
    expect(await card.list()).toHaveLength(2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
