// Local preview launcher: starts the web server on port 3210 without the guild
// password (SITE_PASSWORD forced empty), leaving .env untouched.
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const child = spawn(
  process.execPath,
  ["--no-warnings", "--experimental-strip-types", "scripts/serve-web.mjs"],
  {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, SITE_PASSWORD: "", PORT: "3210" },
  },
);
child.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
