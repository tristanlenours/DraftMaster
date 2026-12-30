import { rolldown } from "rolldown";
import { openPacket } from "./runtime.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { sign } from "node:crypto";
const build = await rolldown({ input: "src/mtgcoachdraft/index.ts", platform: "neutral" });
const { output } = await build.generate({ format: "iife", name: "MTGCoachDraft", minify: true });
await build.close();
if (output.length !== 1 || output[0].imports.length) throw Error("Non-portable build");
const code = output[0].code;
const file = new URL("./v1.json", import.meta.url);
if (process.argv.includes("--sign")) {
  const key = readFileSync(join(homedir(), ".mtgcoachdraft", "signing.pem"));
  const payload = JSON.stringify({ name: "MTGCoachDraft", abi: 1, revision: Date.now(), code });
  const packet = JSON.stringify({
    payload,
    signature: sign(null, Buffer.from(payload), key).toString("base64"),
  });
  openPacket(packet);
  writeFileSync(file, packet + "\n");
}
const packet = openPacket(readFileSync(file, "utf8"));
if (packet.code !== code)
  throw Error("MTGCoachDraft changed. Run npm run coach:sign before publication.");
console.log("MTGCoachDraft", packet.revision, code.length);
