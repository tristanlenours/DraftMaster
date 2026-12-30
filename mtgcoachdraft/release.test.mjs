import { spawnSync } from "node:child_process";
import { generateKeyPairSync, sign } from "node:crypto";
import { pathToFileURL } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openPacket, select, update } from "./runtime.mjs";
const seed = readFileSync(new URL("./v1.json", import.meta.url), "utf8");
test("signature, offline seed, bad cache, replay and bounded download", async (t) => {
  const cache = mkdtempSync(join(tmpdir(), "mtg-test-"));
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  const engine = await openPacket(seed);
  const broken = seed.replace("MTGCoachDraft", "MTGCoachPlay");
  assert.throws(() => openPacket(broken));
  writeFileSync(join(cache, "v1.json"), broken);
  assert.equal((await select(cache)).revision, engine.revision);
  assert.equal(await update(cache, async () => new Response(seed)), false);
  await assert.rejects(update(cache, async () => new Response("x".repeat(1024 * 1024 + 1))));
  await assert.rejects(update(cache, async () => new Response(broken)));
  assert.equal((await select(cache)).revision, engine.revision);
});
test("a signed update activates at restart only and cannot be downgraded", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "mtg-install-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // Exercise an isolated installation, with a disposable trust root, even in CI.
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const source = readFileSync(new URL("./runtime.mjs", import.meta.url), "utf8");
  const pub = publicKey.export({ type: "spki", format: "der" }).toString("base64");
  const loader = join(dir, "runtime.mjs");
  writeFileSync(loader, source.replace(/MCowBQYDK2VwAyEA[\w+/=]+/, pub));
  const packet = (revision, code = openPacket(seed).code) => {
    const payload = JSON.stringify({ name: "MTGCoachDraft", abi: 1, revision, code });
    return JSON.stringify({
      payload,
      signature: sign(null, Buffer.from(payload), privateKey).toString("base64"),
    });
  };
  writeFileSync(join(dir, "v1.json"), packet(1));
  const client = await import(pathToFileURL(loader));
  const cache = join(dir, "MTGCoachDraft");
  const host = join(dir, "veillee.mjs");
  writeFileSync(host, readFileSync(new URL("./veillee.mjs", import.meta.url)));
  const active = client.select(cache);
  const cube = {
    cubeKey: "test",
    cards: [{ id: "0", name: "test", oracleId: "x", colors: [], staticScore: 21 }],
    scoringProfile: {},
    synergyProfile: { archetypes: [] },
  };
  const run = (pin) => {
    const child = spawnSync(process.execPath, [host, ...(pin ? ["--pinned"] : [])], {
      env: { ...process.env, LOCALAPPDATA: dir },
      input: (pin ? pin + "\n" : "") + JSON.stringify({ cube, prior: [], pack: [0] }) + "\n",
      encoding: "utf8",
    });
    assert.equal(child.status, 0, child.stderr);
    const [row] = JSON.parse(child.stdout);
    assert.equal(row.calibration, "community-cubes@1");
    assert.ok(row.why && row.engine && row.data.length === 64);
    return row.revision;
  };
  assert.equal(run(active.packet), 1);
  assert.equal(await client.update(cache, async () => new Response(packet(2))), true);
  assert.equal(run(active.packet), 1);
  assert.equal(run(), 2);
  assert.equal(active.revision, 1);
  assert.equal(client.select(cache).revision, 2);
  assert.equal(await client.update(cache, async () => new Response(packet(1))), false);
  await assert.rejects(client.update(cache, async () => new Response(packet(3, "invalid"))));
  await assert.rejects(client.update(cache, async () => new Response(null, { status: 503 })));
  assert.equal(client.select(cache).revision, 2);
});
