import fs from "node:fs";
import type { ClientRequest } from "node:http";
import https from "node:https";
import { EventEmitter } from "node:events";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { LlmRouter } from "../../../src/companion/llm-router.ts";
import { loadLocalEnvFiles } from "../../../src/config/env-files.ts";

describe("Companion - LlmRouter Key Pool & Rotation", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEYS;
    delete process.env.GEMINI_API_KEY_1;
    delete process.env.GEMINI_API_KEY_2;
    delete process.env.GEMINI_MODEL;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_PREMIUM_API_KEY;
    delete process.env.JEV_API_KEY;
  });

  afterEach(() => {
    // Restore in place: replacing process.env would detach it from the real
    // environment that process.loadEnvFile writes to.
    vi.restoreAllMocks();
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) Reflect.deleteProperty(process.env, key);
    }
    Object.assign(process.env, originalEnv);
  });

  it("loads and deduplicates multiple Gemini keys with GEMINI_API_KEY prioritized first", () => {
    process.env.GEMINI_API_KEYS = "keyB, keyA, keyC";
    process.env.GEMINI_API_KEY = "keyA, keyD";
    process.env.GEMINI_API_KEY_EXTRA = "keyE";

    const router = new LlmRouter();
    expect(router.getGeminiKeyCount()).toBe(5);
    expect(router.getGeminiKeys()).toEqual(["keyA", "keyD", "keyB", "keyC", "keyE"]);
    expect(router.hasConfiguredKeys()).toBe(true);
    expect(router.hasAvailableGeminiKey()).toBe(true);
  });

  it("reads keys from process.env only, never from .env files on disk", () => {
    // Entry points load .env files explicitly (src/config/env-files.ts); the library
    // stays hermetic so tests never pick up a developer's real keys.
    const router = new LlmRouter();
    expect(router.getGeminiKeyCount()).toBe(0);
    expect(router.hasConfiguredKeys()).toBe(false);
    expect(router.hasJevKey()).toBe(false);
  });

  it("uses keys that an entry point loaded from env files", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "llm-env-"));
    try {
      fs.writeFileSync(path.join(dir, ".env.local"), "GEMINI_API_KEYS=local1,local2\n");
      fs.writeFileSync(path.join(dir, ".env"), "GEMINI_API_KEYS=base\nJEV_API_KEY=jev\n");
      loadLocalEnvFiles(dir);

      const router = new LlmRouter();
      expect(router.getGeminiKeyCount()).toBe(2);
      expect(router.hasJevKey()).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("handles per-key cooldowns: retains availability until all keys are cooling down", () => {
    process.env.GEMINI_API_KEYS = "key1, key2, key3";
    const router = new LlmRouter();

    expect(router.getGeminiKeyCount()).toBe(3);
    expect(router.getAvailableGeminiKeyCount()).toBe(3);
    expect(router.hasAvailableGeminiKey()).toBe(true);

    // Put key1 on cooldown
    router.markKeyCooldownForTesting("key1", 60_000);
    expect(router.getAvailableGeminiKeyCount()).toBe(2);
    expect(router.hasAvailableGeminiKey()).toBe(true);

    // Put key2 on cooldown
    router.markKeyCooldownForTesting("key2", 60_000);
    expect(router.getAvailableGeminiKeyCount()).toBe(1);
    expect(router.hasAvailableGeminiKey()).toBe(true);

    // Put key3 on cooldown -> all keys in cooldown
    router.markKeyCooldownForTesting("key3", 60_000);
    expect(router.getAvailableGeminiKeyCount()).toBe(0);
    expect(router.hasAvailableGeminiKey()).toBe(false);
  });

  it("loads JEV key and verifies JEV availability", () => {
    process.env.JEV_API_KEY = "test-jev-key";
    const router = new LlmRouter();
    expect(router.hasJevKey()).toBe(true);
    expect(router.hasConfiguredKeys()).toBe(true);
  });

  it("fails gracefully when calling Jev decision without keys", async () => {
    // When no env files or keys
    const router = new LlmRouter();
    router.clearKeysForTesting();

    const res = await router.callJevDecision("State", {
      choice: {
        type: "choice",
        instructions: "Pick one",
        criteria: { a: "First", b: "Second" },
      },
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("Aucune clé JEV ou OpenRouter");
  });

  it("always prioritizes the primary Gemini key across consecutive coaching calls instead of round-robin", async () => {
    process.env.GEMINI_API_KEY = "premium-key-1";
    process.env.GEMINI_API_KEYS = "premium-key-1, free-key-2, free-key-3";
    process.env.OPENROUTER_API_KEY = "openrouter-fallback";

    const sentRequests: { hostname: string; apiKey: string | undefined }[] = [];
    vi.spyOn(https, "request").mockImplementation((options: unknown, callback?: unknown) => {
      const opts = options as https.RequestOptions;
      const headers = (opts.headers ?? {}) as Record<string, string | undefined>;
      sentRequests.push({
        hostname: opts.hostname ?? "",
        apiKey: headers["x-goog-api-key"],
      });

      const req = Object.assign(new EventEmitter(), {
        write: vi.fn().mockReturnValue(true),
        setTimeout: vi.fn(),
        destroy: vi.fn(),
        end: vi.fn(() => {
          const res = Object.assign(new EventEmitter(), { statusCode: 200 });
          if (typeof callback === "function") {
            (callback as (r: unknown) => void)(res);
          }
          const pathStr = opts.path ?? "";
          const body = pathStr.includes("streamGenerateContent")
            ? `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Conseil coach" }] } }] })}\n\n`
            : JSON.stringify({
                candidates: [{ content: { parts: [{ text: '{"topPick":"Sol Ring"}' }] } }],
              });
          res.emit("data", Buffer.from(body));
          res.emit("end");
        }),
      }) as unknown as ClientRequest;
      return req;
    });

    const router = new LlmRouter();

    const json1 = await router.generateJson<{ topPick: string }>("sys", "usr");
    const json2 = await router.generateJson<{ topPick: string }>("sys", "usr");
    const text1 = await router.generateText("sys", "usr");
    const streamTokens: string[] = [];
    const stream1 = await router.streamChat([{ role: "user", content: "Bonjour" }], (t) =>
      streamTokens.push(t),
    );

    expect(json1.success).toBe(true);
    expect(json2.success).toBe(true);
    expect(text1.success).toBe(true);
    expect(stream1.success).toBe(true);
    expect(streamTokens.join("")).toBe("Conseil coach");

    expect(sentRequests).toEqual([
      { hostname: "generativelanguage.googleapis.com", apiKey: "premium-key-1" },
      { hostname: "generativelanguage.googleapis.com", apiKey: "premium-key-1" },
      { hostname: "generativelanguage.googleapis.com", apiKey: "premium-key-1" },
      { hostname: "generativelanguage.googleapis.com", apiKey: "premium-key-1" },
    ]);
  });

  it("falls back to secondary Gemini keys on 429 and to OpenRouter if all Gemini keys fail", async () => {
    process.env.GEMINI_API_KEY = "premium-key-1";
    process.env.GEMINI_API_KEYS = "premium-key-1, free-key-2";
    process.env.OPENROUTER_API_KEY = "openrouter-fallback";

    const sentRequests: { hostname: string; apiKey: string | undefined }[] = [];
    vi.spyOn(https, "request").mockImplementation((options: unknown, callback?: unknown) => {
      const opts = options as https.RequestOptions;
      const headers = (opts.headers ?? {}) as Record<string, string | undefined>;
      const apiKey = headers["x-goog-api-key"];
      sentRequests.push({ hostname: opts.hostname ?? "", apiKey });

      const req = Object.assign(new EventEmitter(), {
        write: vi.fn().mockReturnValue(true),
        setTimeout: vi.fn(),
        destroy: vi.fn(),
        end: vi.fn(() => {
          const res = Object.assign(new EventEmitter(), {
            statusCode: apiKey === "premium-key-1" ? 429 : 200,
          });
          if (typeof callback === "function") (callback as (r: unknown) => void)(res);
          if (apiKey === "premium-key-1") {
            res.emit("data", Buffer.from('{"error":{"code":429}}'));
            res.emit("end");
          } else if (apiKey === "free-key-2") {
            res.emit(
              "data",
              Buffer.from(
                JSON.stringify({
                  candidates: [{ content: { parts: [{ text: '{"topPick":"Lightning Bolt"}' }] } }],
                }),
              ),
            );
            res.emit("end");
          }
        }),
      }) as unknown as ClientRequest;
      return req;
    });

    const router = new LlmRouter();
    const res = await router.generateJson<{ topPick: string }>("sys", "usr", {
      preferBaseTier: true,
    });

    expect(res.success).toBe(true);
    expect(res.content?.topPick).toBe("Lightning Bolt");
    expect(sentRequests).toEqual([
      { hostname: "generativelanguage.googleapis.com", apiKey: "premium-key-1" },
      { hostname: "generativelanguage.googleapis.com", apiKey: "free-key-2" },
    ]);
  });

  it("defaults to gemini-4-hydrogen with thinkingBudget=0 and respects runtime GEMINI_MODEL changes", async () => {
    process.env.GEMINI_API_KEY = "premium-key-1";

    const capturedCalls: { path: string; body: Record<string, unknown> }[] = [];
    vi.spyOn(https, "request").mockImplementation((options: unknown, callback?: unknown) => {
      const opts = options as https.RequestOptions;
      let rawPayload = "";
      const req = Object.assign(new EventEmitter(), {
        write: vi.fn((chunk: string | Buffer) => {
          rawPayload += typeof chunk === "string" ? chunk : chunk.toString("utf8");
          return true;
        }),
        setTimeout: vi.fn(),
        destroy: vi.fn(),
        end: vi.fn(() => {
          capturedCalls.push({
            path: opts.path ?? "",
            body: JSON.parse(rawPayload) as Record<string, unknown>,
          });
          const res = Object.assign(new EventEmitter(), { statusCode: 200 });
          if (typeof callback === "function") (callback as (r: unknown) => void)(res);
          res.emit(
            "data",
            Buffer.from(
              JSON.stringify({
                candidates: [{ content: { parts: [{ text: '{"topPick":"Sol Ring"}' }] } }],
              }),
            ),
          );
          res.emit("end");
        }),
      }) as unknown as ClientRequest;
      return req;
    });

    const defaultRouter = new LlmRouter();
    expect(defaultRouter.getGeminiModel()).toBe("gemini-4-hydrogen");
    const defaultRes = await defaultRouter.generateJson<{ topPick: string }>("sys", "usr");
    expect(defaultRes.success).toBe(true);
    expect(defaultRes.model).toBe("gemini-4-hydrogen");

    process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
    const liteRouter = new LlmRouter();
    expect(liteRouter.getGeminiModel()).toBe("gemini-3.5-flash-lite");
    const liteRes = await liteRouter.generateJson<{ topPick: string }>("sys", "usr");
    expect(liteRes.success).toBe(true);
    expect(liteRes.model).toBe("gemini-3.5-flash-lite");

    expect(capturedCalls[0]?.path).toBe("/v1beta/models/gemini-4-hydrogen:generateContent");
    expect(
      (capturedCalls[0]?.body.generationConfig as Record<string, unknown>).thinkingConfig,
    ).toEqual({ thinkingBudget: 0 });

    expect(capturedCalls[1]?.path).toBe("/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect(
      (capturedCalls[1]?.body.generationConfig as Record<string, unknown>).thinkingConfig,
    ).toBeUndefined();
  });
});
