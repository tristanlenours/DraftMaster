import fs from "node:fs";
import type { ClientRequest } from "node:http";
import https from "node:https";
import { EventEmitter } from "node:events";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { LlmRouter, type LlmTextOptions } from "../../../src/companion/llm-router.ts";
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
    delete process.env.AI_MODEL;
    delete process.env.OPENROUTER_MODEL;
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

  it("falls back to secondary Gemini keys on 429", async () => {
    process.env.GEMINI_API_KEY = "premium-key-1";
    process.env.GEMINI_API_KEYS = "premium-key-1, free-key-2";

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
    const res = await router.generateJson<{ topPick: string }>("sys", "usr");

    expect(res.success).toBe(true);
    expect(res.content?.topPick).toBe("Lightning Bolt");
    expect(sentRequests).toEqual([
      { hostname: "generativelanguage.googleapis.com", apiKey: "premium-key-1" },
      { hostname: "generativelanguage.googleapis.com", apiKey: "free-key-2" },
    ]);
  });

  it("thinks and shows a screenshot when asked, and backs up with the text alone", async () => {
    process.env.GEMINI_API_KEY = "gemini";
    process.env.OPENROUTER_API_KEY = "plain";
    const image = { url: "data:image/png;base64,AAAA", caption: "Capture" };
    const calls = mockProviders(() => 500);
    await new LlmRouter().generateText("sys", "usr", { reasoning: "low", image });
    expect(calls[0]?.body).toMatchObject({
      reasoning: { effort: "low" },
      messages: [
        { role: "system", content: "sys" },
        {
          role: "user",
          content: [
            { type: "text", text: "usr\n\nCapture" },
            { type: "image_url", image_url: { url: image.url } },
          ],
        },
      ],
    });
    expect(calls[1]?.host).toBe(google);
    expect(JSON.stringify(calls[1]?.body)).not.toContain("AAAA");
  });

  /** Answers both providers; `openrouterStatus` simulates an OpenRouter failure. */
  function mockProviders(openrouterStatus: () => number) {
    const calls: { host: string; auth: string | undefined; body: Record<string, unknown> }[] = [];
    vi.spyOn(https, "request").mockImplementation((options: unknown, callback?: unknown) => {
      const opts = options as https.RequestOptions;
      const headers = (opts.headers ?? {}) as Record<string, string | undefined>;
      const google = opts.hostname === "generativelanguage.googleapis.com";
      let payload = "";
      return Object.assign(new EventEmitter(), {
        write: (body: string) => (payload += body),
        setTimeout: vi.fn(),
        destroy: vi.fn(),
        end: () => {
          const body = JSON.parse(payload) as Record<string, unknown>;
          calls.push({ host: opts.hostname ?? "", auth: headers.Authorization, body });
          const res = Object.assign(new EventEmitter(), {
            statusCode: google ? 200 : openrouterStatus(),
            headers: {},
          });
          if (typeof callback === "function") (callback as (r: unknown) => void)(res);
          const text = '{"topPick":"Bayou"}';
          const event = google
            ? { candidates: [{ content: { parts: [{ text }] } }] }
            : { choices: [{ message: { content: text }, delta: { content: text } }] };
          const streamed = body.stream === true || (opts.path ?? "").includes("stream");
          res.emit("data", Buffer.from((streamed ? "data: " : "") + JSON.stringify(event) + "\n"));
          res.emit("end");
        },
      }) as unknown as ClientRequest;
    });
    return calls;
  }
  const google = "generativelanguage.googleapis.com";

  it("asks DeepSeek first for every kind of answer, with the premium key and no reasoning", async () => {
    process.env.GEMINI_API_KEY = "gemini";
    process.env.OPENROUTER_API_KEY = "plain";
    process.env.OPENROUTER_PREMIUM_API_KEY = "premium";
    process.env.OPENROUTER_MODEL = "openrouter/auto";
    const calls = mockProviders(() => 200);
    const router = new LlmRouter();
    const results = [
      await router.generateJson("sys", "usr", { profile: "draft-pick@1" }),
      await router.generateJson("sys", "usr", { profile: "final-deck-coach@2" }),
      await router.generateText("sys", "usr"),
      await router.streamChat([{ role: "user", content: "Bonjour" }], () => undefined),
    ];
    expect(calls).toHaveLength(4);
    for (const [index, call] of calls.entries()) {
      expect(call).toMatchObject({
        host: "openrouter.ai",
        auth: "Bearer premium",
        body: {
          model: "deepseek/deepseek-v4.1-flash-1214",
          reasoning: { enabled: false },
          provider: { sort: "throughput", max_price: { prompt: 0.3, completion: 1.2 } },
        },
      });
      expect(results[index]).toMatchObject({
        success: true,
        provider: "DeepSeek V4.1 Flash (OpenRouter)",
      });
    }
  });

  it("uses the model named by AI_MODEL and shows it as the source", async () => {
    process.env.OPENROUTER_API_KEY = "plain";
    process.env.AI_MODEL = "vendor/other";
    const calls = mockProviders(() => 200);
    const router = new LlmRouter();
    const result = await router.generateJson("sys", "usr");
    expect(calls[0]?.body.model).toBe("vendor/other");
    expect(calls[0]?.body.provider).toEqual({ sort: "throughput" });
    expect(result).toMatchObject({ model: "vendor/other", provider: "vendor/other (OpenRouter)" });
    expect(router.getPrimaryProvider()).toBe("vendor/other (OpenRouter)");
  });

  it("falls back to Gemini, then leaves a failing OpenRouter aside for a minute", async () => {
    process.env.GEMINI_API_KEY = "gemini";
    process.env.OPENROUTER_API_KEY = "plain";
    let status = 402;
    const calls = mockProviders(() => status);
    const router = new LlmRouter();
    const pick = () => router.generateJson("sys", "usr", { profile: "draft-pick@1" });
    expect(await pick()).toMatchObject({ success: true, provider: "Gemini Helium" });
    expect(calls.map((call) => call.host)).toEqual(["openrouter.ai", google]);
    await pick();
    expect(calls.map((call) => call.host)).toEqual(["openrouter.ai", google, google]);
    status = 200;
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 61_000);
    expect(await pick()).toMatchObject({ provider: "DeepSeek V4.1 Flash (OpenRouter)" });
  });

  it("keeps trying OpenRouter when no Gemini key can take over", async () => {
    process.env.OPENROUTER_API_KEY = "plain";
    let status = 503;
    const calls = mockProviders(() => status);
    const router = new LlmRouter();
    expect((await router.generateJson("sys", "usr")).success).toBe(false);
    status = 200;
    expect((await router.generateJson("sys", "usr")).success).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it("leaves Gemini enough time within a draft pick when DeepSeek hangs", async () => {
    vi.useFakeTimers();
    try {
      process.env.GEMINI_API_KEY = "gemini";
      process.env.OPENROUTER_API_KEY = "plain";
      const router = new LlmRouter();
      const internals = router as unknown as {
        executeGeminiJsonRequest: (...args: unknown[]) => Promise<unknown>;
      };
      const backup = vi.fn().mockResolvedValue({ status: "success", data: { topPick: "Bayou" } });
      internals.executeGeminiJsonRequest = backup;
      vi.spyOn(https, "request").mockImplementation(
        () =>
          Object.assign(new EventEmitter(), {
            write: vi.fn(),
            end: vi.fn(),
            destroy: vi.fn(),
          }) as unknown as ClientRequest,
      );
      const pending = router.generateJson("s", "u", { profile: "draft-pick@1", timeoutMs: 5000 });
      await vi.advanceTimersByTimeAsync(3000);
      expect(await pending).toMatchObject({ success: true, content: { topPick: "Bayou" } });
      expect(backup.mock.calls[0]?.[4]).toBe(2000);
    } finally {
      vi.useRealTimers();
    }
  });

  it("defaults to gemini-4-helium with thinkingBudget=0 and respects runtime GEMINI_MODEL changes", async () => {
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
    expect(defaultRouter.getGeminiModel()).toBe("gemini-4-helium");
    const defaultRes = await defaultRouter.generateJson<{ topPick: string }>("sys", "usr");
    expect(defaultRes.success).toBe(true);
    expect(defaultRes.model).toBe("gemini-4-helium");

    process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
    const liteRouter = new LlmRouter();
    expect(liteRouter.getGeminiModel()).toBe("gemini-3.5-flash-lite");
    const liteRes = await liteRouter.generateJson<{ topPick: string }>("sys", "usr");
    expect(liteRes.success).toBe(true);
    expect(liteRes.model).toBe("gemini-3.5-flash-lite");

    expect(capturedCalls[0]?.path).toBe("/v1beta/models/gemini-4-helium:generateContent");
    expect(
      (capturedCalls[0]?.body.generationConfig as Record<string, unknown>).thinkingConfig,
    ).toEqual({ thinkingBudget: 0 });

    expect(capturedCalls[1]?.path).toBe("/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect(
      (capturedCalls[1]?.body.generationConfig as Record<string, unknown>).thinkingConfig,
    ).toBeUndefined();
  });

  it("keeps accents intact when a character is split between two network chunks", async () => {
    process.env.GEMINI_API_KEY = "gemini-key";
    process.env.OPENROUTER_API_KEY = "openrouter-key";
    process.env.JEV_API_KEY = "jev-key";
    const reply = "Créature piégée à l’épée";
    let openrouterDown = false;
    vi.spyOn(https, "request").mockImplementation((...args: unknown[]) => {
      const [options, callback] = args as [
        { hostname?: string; path?: string },
        (response: unknown) => void,
      ];
      const gemini = options.hostname?.includes("googleapis") ?? false;
      const event = gemini
        ? { candidates: [{ content: { parts: [{ text: reply }] } }] }
        : {
            decisions: { choice: { reason: reply } },
            choices: [{ delta: { content: reply }, message: { content: reply } }],
          };
      let body = "";
      return Object.assign(new EventEmitter(), {
        write: vi.fn((payload: string) => {
          body += payload;
          return true;
        }),
        setTimeout: vi.fn(),
        destroy: vi.fn(),
        end: vi.fn(() => {
          const response = Object.assign(new EventEmitter(), {
            statusCode: !gemini && openrouterDown ? 500 : 200,
          });
          callback(response);
          const streamed =
            (options.path?.includes("streamGenerateContent") ?? false) ||
            body.includes('"stream":true');
          const json = JSON.stringify(event);
          // One byte per chunk splits every accented character.
          for (const byte of Buffer.from(streamed ? `data: ${json}\n\n` : json)) {
            response.emit("data", Buffer.from([byte]));
          }
          response.emit("end");
        }),
      }) as unknown as ClientRequest;
    });

    const router = new LlmRouter();
    const messages = [{ role: "user" as const, content: "Bonjour" }];
    for (const down of [false, true]) {
      openrouterDown = down;
      let streamed = "";
      await router.streamChat(messages, (token) => {
        streamed += token;
      });
      expect(streamed).toBe(reply);
      expect((await router.generateText("sys", "usr")).content).toBe(reply);
    }
    openrouterDown = false;
    const decision = await router.callJevDecision("State", {
      choice: { type: "choice", instructions: "Pick one", criteria: { a: "A", b: "B" } },
    });
    expect(JSON.stringify(decision.content)).toContain(reply);
  });
});

describe("Thinking against the clock", () => {
  type Ask = (s: string, u: string, o: LlmTextOptions, signal: AbortSignal) => Promise<string | null>;
  function setUp(ask: Ask) {
    const router = new LlmRouter();
    router.clearKeysForTesting();
    const internals = router as unknown as { openrouterKey: string; callOpenRouterText: Ask };
    internals.openrouterKey = "key";
    internals.callOpenRouterText = ask;
    return router;
  }
  const options = { reasoning: "low", hurryAfterMs: 20 } as const;

  it("keeps the considered answer when it comes in time", async () => {
    const ask = vi.fn<Ask>(() => Promise.resolve("réfléchi"));
    const answer = await setUp(ask).generateText("s", "u", options);
    expect(answer.content).toBe("réfléchi");
    expect(answer.hurried).toBeUndefined();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("falls back to a direct answer and drops the late one", async () => {
    let late: AbortSignal | undefined;
    const router = setUp((_s, _u, o, signal) => {
      if (!o.reasoning) return Promise.resolve("rapide");
      late = signal;
      return new Promise(() => undefined);
    });
    const answer = await router.generateText("s", "u", options);
    expect(answer).toMatchObject({ success: true, content: "rapide", hurried: true });
    expect(late?.aborted).toBe(true);
  });

  it("asks directly when thinking came back empty, and fails when both do", async () => {
    const saved = setUp((_s, _u, o) => Promise.resolve(o.reasoning ? null : "rapide"));
    expect(await saved.generateText("s", "u", options)).toMatchObject({ content: "rapide" });
    const lost = setUp(() => Promise.resolve(null));
    expect((await lost.generateText("s", "u", options)).success).toBe(false);
  });
});

describe("Draft Helium backoff", () => {
  it("never asks the backup when the caller wants the primary model only", async () => {
    const r = new LlmRouter();
    r.clearKeysForTesting();
    const internals = r as unknown as {
      geminiKeys: string[];
      openrouterKey: string;
      openrouterCooldownUntil: number;
      callOpenRouterText: () => Promise<string | null>;
      callGeminiText: () => Promise<string | null>;
    };
    internals.geminiKeys = ["backup"];
    const primary = vi.fn(() => Promise.resolve<string | null>(null));
    const backup = vi.fn(() => Promise.resolve("secours"));
    internals.callOpenRouterText = primary;
    internals.callGeminiText = backup;
    expect((await r.generateText("s", "u", { primaryOnly: true })).success).toBe(false);
    internals.openrouterKey = "primary";
    internals.openrouterCooldownUntil = Date.now() + 60_000;
    expect((await r.generateText("s", "u", { primaryOnly: true })).success).toBe(false);
    expect(primary).toHaveBeenCalledTimes(1);
    expect(backup).not.toHaveBeenCalled();
    expect((await r.generateText("s", "u")).content).toBe("secours");
  });

  it("probes after transient outages, backs off on repeats and preserves quota cooldowns", async () => {
    vi.useFakeTimers();
    try {
      const r = new LlmRouter();
      r.clearKeysForTesting();
      const internals = r as unknown as {
        geminiKeys: string[];
        openrouterKey: string;
        executeGeminiJsonRequest: () => Promise<unknown>;
        callOpenRouterJson: () => Promise<unknown>;
      };
      internals.geminiKeys = ["limited", "primary"];
      internals.openrouterKey = "fallback";
      r.markKeyCooldownForTesting("limited", 600000);
      const request = vi
        .fn()
        .mockResolvedValueOnce({ status: "service_unavailable" })
        .mockResolvedValueOnce({ status: "service_unavailable" })
        .mockResolvedValueOnce({ status: "success", data: { ok: true } })
        .mockResolvedValueOnce({ status: "service_unavailable", retryAfterMs: 35000 });
      internals.executeGeminiJsonRequest = request;
      internals.callOpenRouterJson = () => Promise.resolve(null);
      const pick = () => r.generateJson("s", "u", { profile: "draft-pick@1" });
      await pick();
      await pick();
      expect(request).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(10000);
      await pick();
      expect(request).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(10000);
      expect(r.hasAvailableGeminiKey()).toBe(false);
      vi.advanceTimersByTime(10000);
      await pick();
      await pick();
      vi.advanceTimersByTime(34000);
      expect(r.hasAvailableGeminiKey()).toBe(false);
      vi.advanceTimersByTime(1000);
      expect(r.getAvailableGeminiKeyCount()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

it("preserves French characters across split UTF-8 chunks from either draft provider", async () => {
  const router = new LlmRouter();
  router.clearKeysForTesting();
  const state = router as unknown as { geminiKeys: string[]; openrouterKey: string };
  state.geminiKeys = ["test"];
  state.openrouterKey = "test";
  try {
    vi.spyOn(https, "request").mockImplementation((options: unknown, callback?: unknown) => {
      const google =
        (options as https.RequestOptions).hostname === "generativelanguage.googleapis.com";
      return Object.assign(new EventEmitter(), {
        write: vi.fn(),
        end: () => {
          const res = Object.assign(new EventEmitter(), { statusCode: 200 });
          if (typeof callback === "function") (callback as (r: unknown) => void)(res);
          const message = JSON.stringify({ reason: "à un joueur" });
          const bytes = Buffer.from(
            JSON.stringify(
              google
                ? { candidates: [{ content: { parts: [{ text: message }] } }] }
                : { choices: [{ message: { content: message } }] },
            ),
          );
          const i = bytes.indexOf("à") + 1;
          res.emit("data", bytes.subarray(0, i));
          res.emit("data", bytes.subarray(i));
          res.emit("end");
        },
      }) as unknown as ClientRequest;
    });
    for (const key of ["test", ""]) {
      state.openrouterKey = key;
      expect((await router.generateJson("s", "u", { profile: "draft-pick@1" })).content).toEqual({
        reason: "à un joueur",
      });
    }
  } finally {
    vi.restoreAllMocks();
  }
});
