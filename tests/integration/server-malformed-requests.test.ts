import { createServer, type Server } from "node:http";
import { connect, type AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRequestHandler } from "../../scripts/serve-web.mjs";

/** Raw sockets: `fetch` normalizes the malformed inputs these tests are about. */
function sendRaw(port: number, lines: readonly string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1", () => {
      socket.write(`${[...lines, "Connection: close"].join("\r\n")}\r\n\r\n`);
    });
    let received = "";
    socket.setTimeout(2_000, () => socket.destroy());
    socket.on("data", (chunk) => {
      received += chunk.toString("latin1");
    });
    socket.on("error", reject);
    socket.on("close", () => {
      resolve(received.split("\r\n")[0] ?? "");
    });
  });
}

describe("Malformed requests before authentication", () => {
  let server: Server;
  let port: number;

  beforeAll(async () => {
    server = createServer(
      createRequestHandler({ authEnabled: true, sitePassword: "test-only-passcode" }),
    );
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
  });

  it("ignores an undecodable cookie instead of crashing", async () => {
    const status = ["GET /api/auth/status HTTP/1.1", "Host: localhost", "Cookie: x=%"];
    expect(await sendRaw(port, status)).toBe("HTTP/1.1 200 OK");
    const api = ["GET /api/leaderboard HTTP/1.1", "Host: localhost", "Cookie: dm_auth=%"];
    expect(await sendRaw(port, api)).toBe("HTTP/1.1 401 Unauthorized");
  });

  it("answers an unparsable URL with 400", async () => {
    expect(await sendRaw(port, ["GET // HTTP/1.1", "Host: localhost"])).toBe(
      "HTTP/1.1 400 Bad Request",
    );
  });

  it("does not depend on the Host header to route a request", async () => {
    for (const path of ["/health", "/api/multiplayer/lobby", "/api/tournaments"]) {
      expect(await sendRaw(port, [`GET ${path} HTTP/1.1`, "Host: a b"])).toMatch(
        path === "/health" ? /^HTTP\/1\.1 200/u : /^HTTP\/1\.1 401/u,
      );
    }
  });
});
