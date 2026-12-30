import { session, fingerprint } from "./runtime.mjs";
import { createInterface } from "node:readline";
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const { api, revision } = await session(lines);
let evaluate, data;
for await (const line of lines) {
  try {
    const { cube, prior, pack } = JSON.parse(line);
    if (cube) {
      evaluate = api.table(cube);
      data = fingerprint(cube);
    }
    process.stdout.write(
      JSON.stringify(evaluate(prior, pack).map((row) => ({ ...row, revision, data }))) + "\n",
    );
  } catch {
    process.stdout.write("null\n");
  }
}
