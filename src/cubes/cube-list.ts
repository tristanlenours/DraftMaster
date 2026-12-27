import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The only field this module needs from a row of a CubeCobra export. */
interface ListRow {
  readonly details?: { readonly oracle_id?: string };
}

export interface CubeList<Row> {
  /** The CubeCobra export, as archived. */
  readonly exported: readonly Row[];
  /** The cards the cube plays: the export, with its declared replacements. */
  readonly current: readonly Row[];
}

async function readReplacements<Row>(cubeDirectory: string): Promise<ReadonlyMap<string, Row>> {
  let text: string;
  try {
    text = await readFile(join(cubeDirectory, "list-replacements.json"), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return new Map();
    throw error;
  }
  const { replacements } = JSON.parse(text) as {
    readonly replacements: readonly (Row & { readonly replaces: { readonly oracleId: string } })[];
  };
  return new Map(replacements.map((row) => [row.replaces.oracleId, row]));
}

/** Reads the main list of a cube. Every kept card stays at its place. */
export async function readCubeList<Row extends ListRow>(
  cubeDirectory: string,
): Promise<CubeList<Row>> {
  const raw = JSON.parse(await readFile(join(cubeDirectory, "cubecobra-raw.json"), "utf8")) as {
    readonly cards: { readonly mainboard: readonly Row[] };
  };
  const exported = raw.cards.mainboard;
  const replacements = await readReplacements<Row>(cubeDirectory);
  const current = exported.map((row) => replacements.get(row.details?.oracle_id ?? "") ?? row);
  return { exported, current };
}
