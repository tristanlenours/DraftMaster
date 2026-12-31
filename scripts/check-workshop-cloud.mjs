import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openSupabaseServiceRoleClient } from "../src/storage/supabase-client.ts";
import { createWorkshopCloud, workshopBucket } from "../src/storage/workshop-cloud.ts";
import { createWorkshopStore, Conflict } from "../src/cube-workshop/store.ts";
import { productionWorkshop, verifyWorkshop } from "./workshop-volume.mjs";
import { projects } from "../src/proxy-scans/projects.ts";
import { communityCard } from "../src/proxy-scans/community.ts";
import { artActivity } from "../src/proxy-scans/art-activity.ts";
import { createDailyPick } from "../src/daily-pick/daily-pick.ts";
import { createPublishedCubes } from "../src/daily-pick/cubes.ts";
import { createGuildCubes } from "../src/cube-creation/guild-cubes.ts";

const production = await productionWorkshop();
await verifyWorkshop(production, process.argv[2]);
const client = openSupabaseServiceRoleClient();
const scope = "qa-" + randomUUID();
const cloud = createWorkshopCloud(client, scope);
const other = createWorkshopCloud(openSupabaseServiceRoleClient(), scope);
const root = process.cwd();
const dir = await mkdtemp(join(tmpdir(), "dm-cloud-test-"));
const cube = "titou_tribal";
const images = [];
try {
  const original = await createWorkshopStore(root, dir, undefined, production).load(cube);
  if (process.argv[2])
    assert.deepEqual(original, await createWorkshopStore(root, process.argv[2]).load(cube));
  console.log("Production read", original.revision, original.cards.length, original.history.length);
  const store = (c) => createWorkshopStore(root, dir, undefined, c);
  const initial = await store(cloud).load(cube);
  const results = await Promise.allSettled(
    [cloud, other].map((c) => store(c).save(cube, initial.base, 0, { action: "remove", slot: 0 })),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.ok(results.some((r) => r.reason instanceof Conflict));
  assert.equal((await store(other).load(cube)).revision, 1);
  console.log("Revision conflict OK");
  const oracleId = randomUUID(),
    print = randomUUID();
  const vote = { action: "printed", items: [{ oracleId, print, quantity: 1 }] };
  await Promise.all([cloud, other].map((c) => artActivity(dir, c).update(vote)));
  assert.equal((await artActivity(dir, cloud).stats(oracleId, null)).copies[print], 2);
  const published = createPublishedCubes(root, async () => true);
  const daily = (c) =>
    createDailyPick({
      cloud: c,
      directory: dir,
      ...published,
      now: () => new Date("2026-12-31T12:00Z"),
    });
  const pack = await daily(cloud).today({});
  await daily(cloud).pick({
    member: randomUUID(),
    oracleId: pack.cards[0],
    name: "QA",
    take: "test",
  });
  assert.equal((await daily(other).today({})).players, 1);
  console.log("Concurrent counters and daily pick OK");
  const card = communityCard(dir, oracleId, cloud);
  await card.save({
    print,
    edition: "test",
    key: "test",
    translation: { name: "QA", typeLine: "", rulesText: "", flavorText: "" },
  });
  assert.equal((await communityCard(dir, oracleId, other).list()).length, 1);
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0yQAAAAASUVORK5CYII=",
    "base64",
  );
  const front = createHash("sha256").update(bytes).digest("hex");
  images.push(scope + "/projects/" + front + ".png");
  const query = new URLSearchParams();
  assert.equal((await projects(dir, query, { png: bytes.toString("base64") }, cloud)).asset, front);
  const saved = await projects(
    dir,
    query,
    {
      name: "QA",
      cube,
      profile: {},
      offsets: {},
      items: [{ id: "a", name: "QA", quantity: 1, front, french: {}, edition: "ABC", lang: "fr" }],
    },
    cloud,
  );
  assert.equal((await projects(dir, query, undefined, other)).list[0].id, saved.id);
  assert.deepEqual(
    await projects(dir, new URLSearchParams({ asset: front }), undefined, other),
    bytes,
  );
  console.log("Library, project and private image OK");
  const key = "guilde_test";
  const doc = await readFile(join(root, "data/cubes", cube, "cube.json"), "utf8");
  await cloud.insert("created-cubes", key, JSON.stringify({ "cube.json": doc }));
  const guild = createGuildCubes({ workshopDirectory: dir, cloud: other });
  await guild.hydrate(key);
  assert.equal(await readFile(join(dir, "created-cubes", key, "cube.json"), "utf8"), doc);
  console.log("Guild cache OK");
} finally {
  if (images.length) {
    const { error } = await client.storage.from(workshopBucket).remove(images);
    if (error) throw error;
  }
  const { error } = await client.from("workshop_documents").delete().eq("scope", scope);
  if (error) throw error;
  await rm(dir, { recursive: true, force: true });
}
