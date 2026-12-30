import { verify, createPublicKey, randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { readFileSync, statSync, mkdirSync, renameSync, writeFileSync, rmSync } from "node:fs";
import { runInNewContext } from "node:vm";

const key = createPublicKey({
  type: "spki",
  format: "der",
  key: Buffer.from("MCowBQYDK2VwAyEAdCMgOjlezvR+hcRzCGTR0kzvf6cY9IfkrN3RQ1OU7rM=", "base64"),
});
const limit = 1024 * 1024;
const home = join(process.env.LOCALAPPDATA || homedir(), "MTGCoachDraft");
const seed = new URL("./v1.json", import.meta.url);
export const endpoint = "https://draftmaster-production.up.railway.app/api/mtgcoachdraft/v1";

export function openPacket(text) {
  if (Buffer.byteLength(text) > limit) throw Error("Oversize packet");
  const { payload, signature } = JSON.parse(text);
  if (
    typeof payload !== "string" ||
    !verify(null, Buffer.from(payload), key, Buffer.from(signature, "base64"))
  )
    throw Error("Bad signature");
  const { name, abi, revision, code } = JSON.parse(payload);
  if (
    name !== "MTGCoachDraft" ||
    abi !== 1 ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    typeof code !== "string"
  )
    throw Error("Unsupported packet");
  const api = runInNewContext(
    code + "\nMTGCoachDraft",
    {},
    { timeout: 1000, contextCodeGeneration: { strings: false, wasm: false } },
  );
  const card = { id: "0", name: "test", oracleId: "test", colors: [], staticScore: 21 };
  const probe = api.table({
    cubeKey: "test",
    cards: [card],
    scoringProfile: {},
    synergyProfile: { archetypes: [] },
  })([], [0]);
  if (
    probe[0]?.score !== 21 ||
    probe[0]?.rank !== 1 ||
    api.answerDraftRequest(
      { v: 1, id: "test", calibration: "arena-powered@1", items: [] },
      () => undefined,
    ).id !== "test"
  )
    throw Error("Incompatible engine");
  return { revision, api, code };
}

export function select(cache = home) {
  let active;
  for (const file of [seed, join(cache, "v1.json")]) {
    try {
      if (statSync(file).size > limit) continue;
      const candidate = openPacket(readFileSync(file, "utf8"));
      if (!active || candidate.revision > active.revision) active = candidate;
    } catch {
      /* Missing/corrupt copies are never executed. */
    }
  }
  if (!active) throw Error("MTGCoachDraft unavailable");
  return active;
}

// Only the separate updater makes a public GET. No user id, tokens, picks or guide.
export async function update(cache = home, download = fetch, site = endpoint) {
  const response = await download(site, { redirect: "error", signal: AbortSignal.timeout(6000) });
  if (!response.ok || !response.body) throw Error("Update unavailable");
  const chunks = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    if (size > limit) throw Error("Oversize packet");
    chunks.push(part);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  const next = openPacket(text);
  mkdirSync(cache, { recursive: true });
  // Both clients may start together. Serialize promotion and recheck revision under the lock.
  const lock = join(cache, "install.lock");
  const temp = join(cache, randomUUID() + ".tmp");
  if (statExistsAndStale(lock)) rmSync(lock, { force: true });
  writeFileSync(lock, "", { flag: "wx" });
  try {
    if (next.revision <= select(cache).revision) return false;
    writeFileSync(temp, text, { flag: "wx" });
    renameSync(temp, join(cache, "v1.json"));
    return true;
  } finally {
    rmSync(lock, { force: true });
    rmSync(temp, { force: true });
  }
}
function statExistsAndStale(file) {
  const stat = statSync(file, { throwIfNoEntry: false });
  return stat && Date.now() - stat.mtimeMs > 60000;
}
