import { loadWorkshopAnalysis } from "./analysis.ts";
import { createHash, randomUUID } from "node:crypto";
import { readFile, mkdir, link, unlink, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  changeList,
  dismissedSuggestions,
  type Workshop,
  type WorkshopCard,
  type Change,
} from "./workshop.ts";

export class Conflict extends Error {}
type Version = Workshop & { base: string; revision: number };
export function createWorkshopStore(root: string, directory: string) {
  const seeds = new Map<string, Promise<Version>>();
  async function seed(cube: string): Promise<Version> {
    const raw = JSON.parse(
      await readFile(join(root, "data", "cubes", cube, "cubecobra-raw.json"), "utf8"),
    ) as {
      cards: {
        mainboard: {
          cmc?: number;
          tags?: string[];
          finish?: string;
          status?: string;
          notes?: string;
          colors?: string[];
          colorCategory?: string;
          type_line?: string;
          details: {
            cmc: number;
            colors: string[];
            set: string;
            collector_number: string;
            layout: string;
            language: string;
            rarity: string;
            artist: string;
            mtgo_id?: number;
            oracle_id: string;
            name: string;
            scryfall_id: string;
            image_normal: string;
            oracle_text?: string;
            type?: string;
          };
        }[];
      };
    };
    const cards = raw.cards.mainboard.map(({ details: d, ...row }): WorkshopCard => {
      if (!d.oracle_id || !d.name) throw new Error("Missing identity");
      return {
        oracleId: d.oracle_id,
        name: d.name,
        scryfallId: d.scryfall_id,
        setCode: d.set,
        collectorNumber: d.collector_number,
        lang: d.language,
        doubleFaced: ["transform", "modal_dfc", "double_faced_token", "reversible_card"].includes(
          d.layout,
        ),
        cmc: row.cmc ?? d.cmc,
        colors: row.colors ?? d.colors,
        metadata: {
          tags: row.tags?.join(", ") ?? "",
          status: row.status ?? "Not Owned",
          Finish: row.finish ?? "Non-foil",
          Notes: row.notes ?? "",
          Rarity: d.rarity,
          Artist: d.artist,
          "MTGO ID": String(d.mtgo_id ?? ""),
          "Color Category": row.colorCategory ?? "",
        },
        imageUrl: d.image_normal,
        typeLine: row.type_line ?? d.type ?? "",
        oracleText: d.oracle_text ?? "",
      };
    });
    const base = createHash("sha256")
      .update(JSON.stringify(cards.map((c) => [c.oracleId, c.scryfallId])))
      .digest("hex");
    return { base, revision: 0, cards, maybes: [], history: [] };
  }
  async function load(cube: string) {
    if (!/^[a-z0-9_]+$/u.test(cube)) throw new Error("Invalid cube");
    const initial = seeds.get(cube) ?? seed(cube);
    seeds.set(cube, initial);
    const start = await initial;
    const dir = join(directory, cube);
    let files: string[];
    try {
      files = await readdir(dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return start;
      throw error;
    }
    const revision = files.reduce(
      (max, f) => (/^\d+\.json$/u.test(f) ? Math.max(max, Number.parseInt(f, 10)) : max),
      0,
    );
    if (!revision) return start;
    const data = JSON.parse(
      await readFile(join(dir, `${String(revision)}.json`), "utf8"),
    ) as Version;
    if (data.revision !== revision || data.base !== start.base)
      throw new Conflict(
        "La liste CubeCobra a changé. Réconciliation requise avant de modifier le cube.",
      );
    // Older workshop revisions predate the printing metadata.
    const byId = new Map(start.cards.map((card) => [card.scryfallId, card]));
    return {
      ...data,
      cards: data.cards.map((card) =>
        card.setCode ? card : { ...byId.get(card.scryfallId), ...card },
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
      await readFile(join(root, "data", "cubes", cube, "cube-suggestions.json"), "utf8"),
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
      const model = models.get(cube) ?? loadWorkshopAnalysis(root, cube);
      models.set(cube, model);
      return { ...list, suggested, dismissed, analysis: (await model)(list.cards) };
    } catch {
      models.delete(cube);
      return { ...list, suggested, dismissed, analysis: null };
    }
  }
  return { load, save, describe, suggestions, directory };
}
