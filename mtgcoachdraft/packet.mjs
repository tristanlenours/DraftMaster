import { createPublicKey, verify } from "node:crypto";
import { runInNewContext } from "node:vm";

const key = createPublicKey({
  type: "spki",
  format: "der",
  key: Buffer.from("MCowBQYDK2VwAyEAdCMgOjlezvR+hcRzCGTR0kzvf6cY9IfkrN3RQ1OU7rM=", "base64"),
});
const MAX_BYTES = 1024 * 1024;

/** Refuses a packet the installed applications would refuse: size, signature, contract. */
export function openPacket(text) {
  if (Buffer.byteLength(text) > MAX_BYTES) throw new Error("Oversize packet");
  const { payload, signature } = JSON.parse(text);
  if (
    typeof payload !== "string" ||
    typeof signature !== "string" ||
    !verify(null, Buffer.from(payload), key, Buffer.from(signature, "base64"))
  )
    throw new Error("Bad signature");
  const { name, abi, revision, code } = JSON.parse(payload);
  if (name !== "MTGCoachDraft" || abi !== 1 || !Number.isSafeInteger(revision) || revision < 1)
    throw new Error("Unsupported packet");
  const api = runInNewContext(
    `${code}\nMTGCoachDraft`,
    {},
    { timeout: 1000, contextCodeGeneration: { strings: false, wasm: false } },
  );
  if (typeof api.table !== "function" || typeof api.answerDraftRequest !== "function")
    throw new Error("Incompatible engine");
  return { revision };
}
