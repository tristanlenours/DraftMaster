import { it, expect } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { artActivity } from "../../../src/proxy-scans/art-activity.ts";
import { InvalidChange } from "../../../src/cube-workshop/workshop.ts";

it("replaces a member's ballot, aggregates simultaneous confirmations, rejects a bad sheet atomically", async () => {
  const dir = await mkdtemp(join(tmpdir(), "activity-test-"));
  try {
    const art = artActivity(dir),
      member = randomUUID(),
      oracleId = randomUUID(),
      a = randomUUID(),
      b = randomUUID();
    const vote = { action: "vote", member, oracleId, print: a };
    await art.update(vote);
    await art.update(vote);
    expect((await art.stats(oracleId, null)).votes).toEqual({ [a]: 1 });
    await art.update({ ...vote, print: b });
    const line = { oracleId, print: a, quantity: 3 };
    const batch = { action: "printed", items: [line] };
    await Promise.all([art.update(batch), art.update(batch)]);
    await expect(
      art.update({ ...batch, items: [line, { ...line, quantity: -1 }] }),
    ).rejects.toThrow(InvalidChange);
    expect(await artActivity(dir).stats(oracleId, member)).toEqual({
      mine: b,
      votes: { [b]: 1 },
      copies: { [a]: 6 },
    });
    expect(await art.stats(oracleId, randomUUID())).toEqual({
      mine: null,
      votes: { [b]: 1 },
      copies: { [a]: 6 },
    });
    await art.update({ ...vote, print: null });
    expect((await art.stats(oracleId, member)).votes).toEqual({});
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
