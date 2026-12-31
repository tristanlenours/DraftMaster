import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { request } from "node:http";
import { createInterface } from "node:readline";
import { test } from "node:test";
import assert from "node:assert/strict";

const { deploy } = JSON.parse(readFileSync("railway.json", "utf8"));
const [command, ...args] = deploy.startCommand.split(" ");
assert.equal(command, "node");
assert.ok(args.includes("--supabase-workshop"));
// Isolate process signals from external services. The live storage test is check-workshop-cloud.mjs.
const localArgs = args.filter((arg) => arg !== "--supabase-workshop");

for (const [signal, stalled] of [
  ["SIGINT", false],
  ["SIGTERM", false],
  ["SIGTERM", true],
]) {
  test(
    "web shutdown " + signal + (stalled ? " with stalled request" : ""),
    { timeout: 30000, skip: process.platform === "win32" },
    async (t) => {
      const child = spawn(process.execPath, localArgs, {
        env: { ...process.env, PORT: "0", NODE_ENV: "test" },
        stdio: ["ignore", "pipe", "inherit"],
      });
      t.after(() => child.kill("SIGKILL"));
      const exit = once(child, "exit");
      const lines = createInterface({ input: child.stdout });
      for await (const line of lines) {
        const match = line.match(/localhost:(\d+)/);
        if (!match) continue;
        if (signal === "SIGTERM") {
          // Wait for HTTP 100 Continue so the request is already in flight.
          const req = request({
            host: "127.0.0.1",
            port: Number(match[1]),
            path: "/api/auth/login",
            method: "POST",
            headers: { Expect: "100-continue", "Content-Length": 2 },
          });
          t.after(() => req.destroy());
          const ready = once(req, "continue");
          req.flushHeaders();
          await ready;
          const response = once(req, "response").catch((error) => [error]);
          const started = performance.now();
          child.kill(signal);
          for await (const message of lines) {
            if (message.includes("SIGTERM")) break;
          }
          if (stalled) {
            child.kill(signal);
            const [error] = await response;
            assert.equal(error.code, "ECONNRESET");
            assert.deepEqual(await exit, [1, null]);
            const elapsed = performance.now() - started;
            assert.ok(elapsed >= 9900 && elapsed < deploy.drainingSeconds * 1000, elapsed + " ms");
            return;
          }
          req.end("{}");
          const [res] = await response;
          if (res instanceof Error) throw res;
          let body = "";
          for await (const chunk of res) body += chunk;
          assert.equal(JSON.parse(body).ok, true);
          assert.equal(res.statusCode, 200);
        } else {
          child.kill(signal);
        }
        assert.deepEqual(await exit, [0, null]);
        return;
      }
      assert.fail("Server stopped before listening");
    },
  );
}
