import { select, update } from "./runtime.mjs";
try {
  if (process.argv[2] === "--pin") process.stdout.write(select().packet);
  else await update();
} catch {
  process.exitCode = 1;
}
