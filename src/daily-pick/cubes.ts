import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { CubeRegistry } from "../cubes/cube-registry.ts";
import { publishedCubeDirectory } from "../cubes/cube-directory.ts";
import type { PickCube } from "./daily-pick.ts";
import type { PackCard } from "./pack.ts";

interface RawEntry {
  readonly details?: {
    readonly oracle_id?: string;
    readonly name?: string;
    readonly type?: string;
    readonly elo?: number;
    readonly pickCount?: number;
  };
}

/** Reads the published cubes with the CubeCobra pick data stored next to each list. */
export function createPublishedCubes(
  projectRoot: string,
  isKnownCard: (oracleId: string) => Promise<boolean>,
) {
  let cubes: Promise<readonly PickCube[]> | undefined;
  const cards = new Map<string, Promise<readonly PackCard[]>>();

  async function readCubes(): Promise<readonly PickCube[]> {
    const registry = await CubeRegistry.loadAllCubes(resolve(projectRoot, "data", "cubes"));
    if (!registry.ok) throw new Error("Cube registry unavailable.");
    return registry.value.getAllCubes().map(({ cubeKey, name }) => ({ cubeKey, name }));
  }

  async function readCards(cubeKey: string): Promise<readonly PackCard[]> {
    const path = join(publishedCubeDirectory(projectRoot, cubeKey), "cubecobra-raw.json");
    const raw = JSON.parse(await readFile(path, "utf8")) as {
      readonly cards?: { readonly mainboard?: readonly RawEntry[] };
    };
    const list: PackCard[] = [];
    for (const { details } of raw.cards?.mainboard ?? []) {
      if (!details?.oracle_id || !details.name || details.type?.startsWith("Basic ")) continue;
      if (!(await isKnownCard(details.oracle_id))) continue;
      list.push({
        oracleId: details.oracle_id,
        name: details.name,
        elo: details.elo ?? null,
        pickCount: details.pickCount ?? 0,
      });
    }
    return list;
  }

  return {
    listCubes(): Promise<readonly PickCube[]> {
      cubes ??= readCubes().catch((error: unknown) => {
        cubes = undefined;
        throw error;
      });
      return cubes;
    },
    loadCards(cubeKey: string): Promise<readonly PackCard[]> {
      let list = cards.get(cubeKey);
      if (!list) {
        list = readCards(cubeKey);
        cards.set(cubeKey, list);
        list.catch(() => cards.delete(cubeKey));
      }
      return list;
    },
  };
}
