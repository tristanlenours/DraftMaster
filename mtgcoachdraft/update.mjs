import { update } from "./runtime.mjs";
try {
  await update();
} catch {
  process.exitCode = 1;
}
