import { test, expect } from "vitest";
import { editDocument } from "../../src/storage/workshop-cloud.ts";
test("reapplies a concurrent vote to the latest document", async () => {
  let version = 1;
  let total = 0;
  const read = () => Promise.resolve({ body: JSON.stringify({ total }), version });
  const write = (body: string, expected: number) => {
    if (expected !== version) return Promise.resolve(false);
    total = (JSON.parse(body) as { total: number }).total;
    version++;
    return Promise.resolve(true);
  };
  const vote = () =>
    editDocument(
      read,
      write,
      () => Promise.resolve({ total: 0 }),
      (d) => ({ total: d.total + 1 }),
    );
  await Promise.all([vote(), vote()]);
  expect(total).toBe(2);
});
test("does not turn a failed read into a new document", async () => {
  let saved = false;
  await expect(
    editDocument(
      () => Promise.reject(new Error("offline")),
      () => {
        saved = true;
        return Promise.resolve(true);
      },
      () => Promise.resolve({}),
      () => ({}),
    ),
  ).rejects.toThrow("offline");
  expect(saved).toBe(false);
});

import { createClient } from "@supabase/supabase-js";
import { createWorkshopCloud, revisionName } from "../../src/storage/workshop-cloud.ts";
import { inspectSource, verifyWorkshop } from "../../src/storage/workshop-volume.ts";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("rechecks every revision and refuses a changed or extended volume", async () => {
  const root = await mkdtemp(join(tmpdir(), "source-proof-"));
  try {
    await mkdir(join(root, "cube"));
    const document = '{"revision":1}';
    const path = join(root, "cube", "1.json");
    await writeFile(path, document);
    const entries = await inspectSource(root);
    const manifest = JSON.stringify({
      entries: entries.map(({ folder, name, hash }) => ({ folder, name, hash })),
    });
    let body = document;
    const store = {
      read: (folder: string) => Promise.resolve({ body: folder === "migration" ? manifest : body }),
    };
    expect(await verifyWorkshop(store, root)).toBe(1);
    body = "{}";
    await expect(verifyWorkshop(store, root)).rejects.toThrow("verification failed");
    body = document;
    await writeFile(path, document + " ");
    await expect(verifyWorkshop(store, root)).rejects.toThrow("changed");
    await writeFile(join(root, "unexpected"), "");
    await expect(inspectSource(root)).rejects.toThrow("Unmapped");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("revision order and conflict handling use scoped PostgREST operations", async () => {
  const requests: Request[] = [];
  const answers = [
    Response.json([{ name: revisionName(10), body: "{}", version: 1 }]),
    Response.json({ code: "23505" }, { status: 409 }),
    Response.json({ code: "42501" }, { status: 403 }),
    Response.json([{ name: "a" }]),
  ];
  const client = createClient("https://example.invalid", "local-test", {
    global: {
      fetch: (input, init) => {
        requests.push(new Request(input, init));
        const next = answers.shift();
        if (!next) throw new Error("Unexpected request");
        return Promise.resolve(next);
      },
    },
  });
  const cloud = createWorkshopCloud(client, "qa");
  expect(revisionName(9) < revisionName(10)).toBe(true);
  expect((await cloud.latest("revisions/cube"))?.name).toBe(revisionName(10));
  const params = new URL(requests[0]?.url ?? "").searchParams;
  expect(params.get("scope")).toBe("eq.qa");
  expect(params.get("folder")).toBe("eq.revisions/cube");
  expect(params.get("order")).toBe("name.desc");
  expect(await cloud.insert("a", "b", "{}")).toBe(false);
  await expect(cloud.insert("a", "b", "{}")).rejects.toMatchObject({ code: "42501" });
  expect(await cloud.names("a")).toEqual(["a"]);
});
