import { select } from "./runtime.mjs";
import { createInterface } from "node:readline";
const { api } = select();
let evaluate;
for await (const line of createInterface({ input: process.stdin })) {
  try {
    const { cube, prior, pack } = JSON.parse(line);
    if (cube) evaluate = api.table(cube);
    process.stdout.write(JSON.stringify(evaluate(prior, pack)) + "\n");
  } catch {
    process.stdout.write("null\n");
  }
}
