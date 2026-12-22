import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequestHandler } from "../../scripts/serve-web.mjs";

const PASSWORD = "test-only-passcode";

describe("Login protection", () => {
  let server: Server;
  let baseUrl: string;

  const start = async (trustProxyHeaders: boolean) => {
    server = createServer(
      createRequestHandler({ authEnabled: true, sitePassword: PASSWORD, trustProxyHeaders }),
    );
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  };
  const login = (password: string, headers: Record<string, string> = {}) =>
    fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ password }),
    });

  beforeEach(() => start(true));
  afterEach(async () => {
    vi.useRealTimers();
    server.closeAllConnections();
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
  });

  it("refuses an oversized login body", async () => {
    expect((await login("x".repeat(100_000))).status).toBe(413);
  });

  it("blocks a client after ten failures, even with the right password, then recovers", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const attacker = { "X-Real-IP": "203.0.113.1" };
    for (let attempt = 0; attempt < 10; attempt++) {
      expect((await login("wrong", attacker)).status).toBe(401);
    }
    const blocked = await login(PASSWORD, attacker);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await blocked.json()).toMatchObject({ ok: false, error: expect.any(String) as string });

    expect((await login(PASSWORD, { "X-Real-IP": "203.0.113.2" })).status).toBe(200);
    vi.setSystemTime(Date.now() + 15 * 60_000 + 1);
    expect((await login(PASSWORD, attacker)).status).toBe(200);
  });

  it("forgets earlier failures after a successful login", async () => {
    for (let round = 0; round < 2; round++) {
      for (let attempt = 0; attempt < 9; attempt++) await login("wrong");
      expect((await login(PASSWORD)).status).toBe(200);
    }
  });

  it("ignores a client-supplied address when no proxy is trusted", async () => {
    server.closeAllConnections();
    server.close();
    await start(false);
    for (let attempt = 0; attempt < 10; attempt++) {
      await login("wrong", { "X-Real-IP": `203.0.113.${String(attempt)}` });
    }
    expect((await login(PASSWORD, { "X-Real-IP": "203.0.113.99" })).status).toBe(429);
  });

  it("marks the cookie Secure over HTTPS only", async () => {
    const https = { "X-Forwarded-Proto": "https" };
    expect((await login(PASSWORD, https)).headers.get("set-cookie")).toMatch(/; Secure$/u);
    expect((await login(PASSWORD)).headers.get("set-cookie")).not.toContain("Secure");
    const logout = await fetch(`${baseUrl}/api/auth/logout`, { method: "POST", headers: https });
    expect(logout.headers.get("set-cookie")).toMatch(/; Secure$/u);
  });
});
