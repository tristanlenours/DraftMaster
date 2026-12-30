/**
 * Copies what the players of Veillée sent into a local folder, for the analysis tool of the game.
 *
 *   node --no-warnings --experimental-strip-types scripts/export-veillee.mjs <folder> [--all]
 *
 * Only new or changed reports are read again, unless --all is given. Each report gives a
 * description (<id>.json), its raw journal (<id>.ron or <id>.txt) and its pictures (<id>.<rank>.jpg).
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

import { loadLocalEnvFiles } from "../src/config/env-files.ts";
import { openSupabaseServiceRoleClient } from "../src/storage/supabase-client.ts";

const PAGE = 50;
const MAX_JOURNAL_BYTES = 16 * 1024 * 1024;
const MARKER = "releve.json";
const ID = /^[0-9a-f]{32}$/u;

async function rows(query) {
  const { data, error } = await query;
  if (error) throw new Error(`Supabase : ${error.message}`);
  return data ?? [];
}

/** Writes beside then renames: an interrupted export never leaves half a file. */
async function put(path, content) {
  await writeFile(`${path}.tmp`, content);
  await rename(`${path}.tmp`, path);
}

async function readMarker(folder) {
  try {
    return JSON.parse(await readFile(join(folder, MARKER), "utf8")).until ?? "";
  } catch (error) {
    if (error.code === "ENOENT") return "";
    throw error;
  }
}

/** Returns how many reports were written. `client` holds the service role. */
export async function exportReports(client, folder, all = false) {
  await mkdir(folder, { recursive: true });
  let until = all ? "" : await readMarker(folder);
  let count = 0;
  for (let from = 0, since = until; ; from += PAGE) {
    let query = client
      .from("veillee_reports")
      .select(
        "id,player_id,kind,build,played_at,summary,body,updated_at,player:lumen_players(display_name)",
      )
      .order("updated_at")
      .order("id")
      .range(from, from + PAGE - 1);
    // Equal dates are read again: a report saved in the same instant is never missed.
    if (since) query = query.gte("updated_at", since);
    const page = await rows(query);
    for (const report of page) {
      if (!ID.test(report.id)) throw new Error("Identifiant inattendu.");
      // Two players never share a file, whatever identifiers their devices send.
      const name = `${String(report.player_id).slice(0, 8)}-${report.id}`;
      const images = await rows(
        client
          .from("veillee_images")
          .select("rank,body")
          .eq("player_id", report.player_id)
          .eq("report_id", report.id)
          .order("rank"),
      );
      const journal = gunzipSync(Buffer.from(report.body, "base64"), {
        maxOutputLength: MAX_JOURNAL_BYTES,
      });
      const file = `${name}.${report.kind === "game" ? "ron" : "txt"}`;
      await put(join(folder, file), journal);
      for (const { rank, body } of images)
        await put(join(folder, `${name}.${Number(rank)}.jpg`), Buffer.from(body, "base64"));
      // Last: the analysis only looks at reports that have their description.
      await put(
        join(folder, `${name}.json`),
        JSON.stringify(
          {
            id: report.id,
            kind: report.kind,
            build: report.build,
            playedAt: report.played_at,
            player: report.player?.display_name ?? "",
            journal: file,
            images: images.map(({ rank }) => `${name}.${Number(rank)}.jpg`),
            summary: report.summary,
          },
          null,
          2,
        ),
      );
      until = report.updated_at;
      count += 1;
    }
    if (page.length < PAGE) break;
  }
  await put(join(folder, MARKER), JSON.stringify({ until }));
  return count;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [folder, ...options] = process.argv.slice(2);
  if (!folder) {
    console.error("Usage : export-veillee.mjs <dossier> [--all]");
    process.exit(2);
  }
  loadLocalEnvFiles(resolve(dirname(fileURLToPath(import.meta.url)), ".."));
  try {
    const client = openSupabaseServiceRoleClient();
    const count = await exportReports(client, resolve(folder), options.includes("--all"));
    console.log(`${String(count)} envois relevés dans ${resolve(folder)}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
