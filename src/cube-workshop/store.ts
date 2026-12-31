import { revisionName, type WorkshopCloud } from "../storage/workshop-cloud.ts";
import { loadWorkshopAnalysis } from "./analysis.ts";
import { createHash, randomUUID } from "node:crypto";
import { readFile, mkdir, link, unlink, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { createCubeDirectory, type CubeDirectory } from "../cubes/cube-directory.ts";
import { readCubeList } from "../cubes/cube-list.ts";
import { workshopCardFromRaw, type RawCubeRow } from "./raw-card.ts";
import {
  changeList,
  dismissedSuggestions,
  type Workshop,
  type WorkshopCard,
  type Change,
} from "./workshop.ts";

export class Conflict extends Error {}
type Version = Workshop & { base: string; revision: number };
interface Seed {
  readonly start: Version;
  /** Printings of the export and of its replacements, to complete older revisions. */
  readonly printings: ReadonlyMap<string | undefined, WorkshopCard>;
}

export function createWorkshopStore(
  root: string,
  directory: string,
  cubeDirectory: CubeDirectory = createCubeDirectory(root, directory),
  cloud?: WorkshopCloud,
  hydrate?: (cube: string) => Promise<void>,
) {
  const seeds = new Map<string, Promise<Seed>>();
  async function seed(cube: string): Promise<Seed> {
    await hydrate?.(cube);
    const list = await readCubeList<RawCubeRow>(cubeDirectory(cube));
    const exported = list.exported.map(workshopCardFromRaw);
    const cards = list.current.map(workshopCardFromRaw);
    // The fingerprint stays that of the export: lists already edited by the guild carry it.
    const base = createHash("sha256")
      .update(JSON.stringify(exported.map((c) => [c.oracleId, c.scryfallId])))
      .digest("hex");
    return {
      start: { base, revision: 0, cards, maybes: [], history: [] },
      printings: new Map([...exported, ...cards].map((card) => [card.scryfallId, card])),
    };
  }
  async function load(cube: string) {
    if (!/^[a-z0-9_]+$/u.test(cube)) throw new Error("Invalid cube");
    const initial = seeds.get(cube) ?? seed(cube);
    seeds.set(cube, initial);
    const { start, printings } = await initial.catch((error: unknown) => {
      seeds.delete(cube);
      throw error;
    });
    let data: Version;
    let revision: number;
    if (cloud) {
      const row = await cloud.latest("revisions/" + cube);
      if (!row) return start;
      data = JSON.parse(row.body) as Version;
      revision = Number.parseInt(row.name, 10);
      if (!Number.isSafeInteger(revision) || revision < 1 || row.name !== revisionName(revision))
        throw new Conflict("Révision invalide.");
    } else {
      const dir = join(directory, cube);
      let files: string[];
      try {
        files = await readdir(dir);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return start;
        throw error;
      }
      revision = files.reduce(
        (max, f) => (/^\d+\.json$/u.test(f) ? Math.max(max, Number.parseInt(f, 10)) : max),
        0,
      );
      if (!revision) return start;
      data = JSON.parse(await readFile(join(dir, `${String(revision)}.json`), "utf8")) as Version;
    }
    if (data.revision !== revision || data.base !== start.base)
      throw new Conflict(
        "La liste CubeCobra a changé. Réconciliation requise avant de modifier le cube.",
      );
    // Older workshop revisions predate the printing metadata.
    return {
      ...data,
      cards: data.cards.map((card) =>
        card.setCode ? card : { ...printings.get(card.scryfallId), ...card },
      ),
    };
  }
  async function save(cube: string, base: string, revision: number, change: Change) {
    const current = await load(cube);
    const stale = "La liste a changé. Actualisez-la avant de confirmer à nouveau.";
    if (base !== current.base || revision !== current.revision) throw new Conflict(stale);
    const data = {
      ...changeList(current, change, new Date().toISOString()),
      base,
      revision: revision + 1,
    };
    if (cloud) {
      if (
        !(await cloud.insert(
          "revisions/" + cube,
          revisionName(data.revision),
          JSON.stringify(data),
        ))
      )
        throw new Conflict(stale);
      return data;
    }
    const dir = join(directory, cube);
    await mkdir(dir, { recursive: true });
    const temp = join(dir, randomUUID() + ".tmp");
    await writeFile(temp, JSON.stringify(data), { flag: "wx", flush: true });
    try {
      // Publish a complete revision exactly once, including across simultaneous requests.
      await link(temp, join(dir, `${String(data.revision)}.json`));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Conflict(stale);
      throw error;
    } finally {
      await unlink(temp).catch(() => undefined);
    }
    return data;
  }
  const models = new Map<string, ReturnType<typeof loadWorkshopAnalysis>>();
  const candidates = new Map<string, Promise<WorkshopCard[]>>();
  async function loadSuggestions(cube: string) {
    const report = JSON.parse(
      await readFile(join(cubeDirectory(cube), "cube-suggestions.json"), "utf8"),
    ) as { maybeboard: { card: { name: string; oracleId: string; set?: string } }[] };
    const metadata = JSON.parse(
      await readFile(join(root, "data", "benchmarks", "card-release-metadata.json"), "utf8").catch(
        () => "{}",
      ),
    ) as Record<string, { rarity?: string; set?: string }>;
    return report.maybeboard.map(({ card }) => {
      const release = metadata[card.name.toLowerCase()];
      return {
        oracleId: card.oracleId,
        name: card.name,
        ...(card.set ? { setCode: card.set } : {}),
        metadata: { Rarity: release?.set === card.set ? (release?.rarity ?? "") : "" },
      };
    });
  }
  function suggestions(cube: string) {
    const refs =
      candidates.get(cube) ??
      loadSuggestions(cube).catch(() => {
        candidates.delete(cube);
        return [];
      });
    candidates.set(cube, refs);
    return refs;
  }
  async function describe(cube: string, list: Version) {
    const suggested = await suggestions(cube);
    const dismissed = [...dismissedSuggestions(list)];
    try {
      const model = models.get(cube) ?? loadWorkshopAnalysis(root, cube, cubeDirectory(cube));
      models.set(cube, model);
      return { ...list, suggested, dismissed, analysis: (await model)(list.cards) };
    } catch {
      models.delete(cube);
      return { ...list, suggested, dismissed, analysis: null };
    }
  }
  return { load, save, describe, suggestions, directory, cloud };
}
