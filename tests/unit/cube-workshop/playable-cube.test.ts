import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createPlayableCubes } from "../../../src/cube-workshop/playable-cube.ts";
import { createWorkshopStore } from "../../../src/cube-workshop/store.ts";
import { loadCoachContext } from "../../../src/cubes/coach-context.ts";

const cube = "titou_tribal";
let directory = "";

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "dm-playable-"));
});
afterEach(() => rm(directory, { recursive: true, force: true }));

async function loadContext(cubeKey: string) {
  const result = await loadCoachContext(process.cwd(), cubeKey);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

async function importList(size: number) {
  const workshop = createWorkshopStore(process.cwd(), directory);
  const list = await workshop.load(cube);
  await workshop.save(cube, list.base, list.revision, {
    action: "import",
    cards: list.cards.slice(0, size),
  });
  return workshop;
}

describe("Liste jouée par un Draft multijoueur", () => {
  it("joue la version publiée tant que la liste physique n'a pas été modifiée", async () => {
    const workshop = createWorkshopStore(process.cwd(), directory);
    const cubes = createPlayableCubes({ workshop, loadContext });
    const playable = await cubes.resolve(cube);
    expect(playable.list).toEqual({ kind: "published", cardCount: 545, reason: null });
    expect(playable.snapshot.source.provider).toBe("CubeCobra");
  });

  it("joue la dernière révision de la liste physique, avec ses éditions exactes", async () => {
    const workshop = await importList(400);
    const cubes = createPlayableCubes({ workshop, loadContext });
    const playable = await cubes.resolve(cube);
    expect(playable.list).toEqual({ kind: "physical", revision: 1, cardCount: 400 });
    expect(playable.snapshot.cards).toHaveLength(400);
    const context = await cubes.contextFor(cube, playable.snapshot);
    expect(context.snapshotId).toBe(playable.snapshot.snapshotId);
  });

  it("garde le contexte de la liste jouée quand la liste physique change ensuite", async () => {
    const workshop = await importList(400);
    const cubes = createPlayableCubes({ workshop, loadContext });
    const { snapshot } = await cubes.resolve(cube);
    const list = await workshop.load(cube);
    await workshop.save(cube, list.base, list.revision, { action: "remove", slot: 0 });
    expect((await cubes.resolve(cube)).list).toMatchObject({ revision: 2, cardCount: 399 });
    expect((await cubes.contextFor(cube, snapshot)).snapshotId).toBe(snapshot.snapshotId);
  });

  it("explique pourquoi une liste physique trop courte n'est pas jouée", async () => {
    const workshop = await importList(359);
    const cubes = createPlayableCubes({ workshop, loadContext });
    const { list, snapshot } = await cubes.resolve(cube);
    expect(list).toMatchObject({ kind: "published" });
    expect(list.kind === "published" && list.reason).toMatch(/360 cartes/u);
    expect(snapshot.source.provider).toBe("CubeCobra");
  });
});
