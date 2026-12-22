import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { ClientRequest, IncomingMessage } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fakeGemini = vi.hoisted(() => ({
  responses: [] as number[],
  paths: [] as string[],
  defaultStatus: 503,
  responseData: undefined as Record<string, unknown> | undefined,
  payloads: [] as string[],
  hosts: [] as string[],
  responseText: undefined as string | undefined,
  failure: undefined as "socket" | "timeout" | "deadline" | "truncated" | undefined,
  errorMarker: "UNAVAILABLE",
  authorization: [] as (string | undefined)[],
  splitBytes: false,
}));

vi.mock("node:https", () => ({
  Agent: class {
    readonly keepAlive = true;
  },
  request: vi.fn(
    (
      options: { path: string; hostname: string; headers?: { Authorization?: string } },
      onResponse: (response: IncomingMessage) => void,
    ): ClientRequest => {
      fakeGemini.hosts.push(options.hostname);
      fakeGemini.authorization.push(options.headers?.Authorization);
      fakeGemini.paths.push(options.path.replace(/key=[^&]+/u, "key=<redacted>"));
      const statusCode = fakeGemini.responses.shift() ?? fakeGemini.defaultStatus;
      let timeoutCallback: (() => void) | undefined;
      const request = Object.assign(new EventEmitter(), {
        setTimeout: vi.fn((_delay: number, callback: () => void) => {
          timeoutCallback = callback;
        }),
        write: vi.fn((payload: string) => {
          fakeGemini.payloads.push(payload);
        }),
        destroy: vi.fn(() => {
          request.emit("close");
        }),
        end: () => {
          queueMicrotask(() => {
            if (options.hostname === "openrouter.ai") {
              if (fakeGemini.failure === "socket") {
                request.emit("error", new Error("secret-sensitive-error"));
                return;
              }
              if (fakeGemini.failure === "timeout") {
                timeoutCallback?.();
                return;
              }
              if (fakeGemini.failure === "deadline") return;
            }
            const response = Object.assign(new EventEmitter(), { statusCode });
            onResponse(response as IncomingMessage);
            if (options.hostname === "openrouter.ai" && fakeGemini.failure === "truncated") {
              response.emit("aborted");
              return;
            }
            const body = Buffer.from(
              statusCode === 200
                ? options.hostname === "openrouter.ai"
                  ? JSON.stringify({
                      choices: [
                        {
                          message: {
                            content:
                              fakeGemini.responseText ??
                              JSON.stringify(
                                fakeGemini.responseData ?? {
                                  cards: [{ name: "Karakas", count: 1 }],
                                },
                              ),
                          },
                        },
                      ],
                    })
                  : JSON.stringify({
                      candidates: [
                        {
                          content: {
                            parts: [
                              {
                                text: JSON.stringify(
                                  fakeGemini.responseData ?? {
                                    archetype: "Azorius Tempo",
                                    cards: [{ name: "Karakas", count: 1 }],
                                    basicLands: {},
                                  },
                                ),
                              },
                            ],
                          },
                        },
                      ],
                    })
                : JSON.stringify({ error: { status: fakeGemini.errorMarker } }),
            );
            // One byte per chunk, as a slow network could deliver it.
            const chunks = fakeGemini.splitBytes
              ? [...body].map((byte) => Buffer.from([byte]))
              : [body];
            for (const chunk of chunks) response.emit("data", chunk);
            response.emit("end");
          });
        },
      });
      return request as unknown as ClientRequest;
    },
  ),
}));

import { GeminiDeckPhotoRecognizer } from "../../../src/deck-photos/deck-photo-recognition.ts";
import {
  nicoPhotoCorpus,
  readableNicoTitles,
} from "../../fixtures/deck-photos/nico-candyshop/manifest.ts";

describe("Gemini deck photo service fallback", () => {
  beforeEach(() => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    vi.stubEnv("OPENROUTER_PREMIUM_API_KEY", "");
    vi.stubEnv("DECK_PHOTO_OPENROUTER_MODEL", "");
    fakeGemini.responses.length = 0;
    fakeGemini.paths.length = 0;
    fakeGemini.payloads.length = 0;
    fakeGemini.responseData = undefined;
    fakeGemini.defaultStatus = 503;
    fakeGemini.hosts.length = 0;
    fakeGemini.responseText = undefined;
    fakeGemini.failure = undefined;
    fakeGemini.splitBytes = false;
    fakeGemini.errorMarker = "UNAVAILABLE";
    fakeGemini.authorization.length = 0;
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("prioritizes DeepSeek/OpenRouter and sends every actual image with independent model selection", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-openrouter");
    vi.stubEnv("OPENROUTER_MODEL", "openrouter/auto");
    fakeGemini.responses.push(200);
    fakeGemini.responseData = {
      tiles: [
        { tile: 1, titles: ["Réanimation", "Island"] },
        { tile: 2, titles: ["Reanimate", "Island", "Island"] },
      ],
    };
    const result = await new GeminiDeckPhotoRecognizer({
      geminiKeys: ["test-gemini"],
    }).recognizeDeck([Buffer.from("one"), Buffer.from("two")], "image/jpeg");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      provider: "openrouter",
      model: "deepseek/deepseek-v4.1-flash-1214",
      totalCount: 3,
      basicLands: { Island: 2 },
    });
    expect(result.value.cards).toEqual([expect.objectContaining({ name: "Reanimate", count: 1 })]);
    expect(fakeGemini.hosts).toEqual(["openrouter.ai"]);
    const payload = JSON.parse(fakeGemini.payloads[0] ?? "{}") as {
      model: string;
      messages: { content: unknown[] }[];
      response_format: unknown;
      reasoning: unknown;
    };
    expect(payload.model).toBe("deepseek/deepseek-v4.1-flash-1214");
    expect(payload.messages[0]?.content).toEqual(
      expect.arrayContaining([
        { type: "image_url", image_url: { url: "data:image/jpeg;base64,b25l" } },
        { type: "image_url", image_url: { url: "data:image/jpeg;base64,dHdv" } },
      ]),
    );
    expect(payload.response_format).toEqual({ type: "json_object" });
    expect(payload.reasoning).toEqual({ enabled: false });
    expect(fakeGemini.authorization).toEqual(["Bearer test-openrouter"]);
  });

  it.each(["socket", "timeout", "deadline", "truncated"] as const)(
    "falls back after an OpenRouter %s failure",
    async (failure) => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      vi.stubEnv("OPENROUTER_API_KEY", "test-openrouter");
      fakeGemini.failure = failure;
      fakeGemini.responses.push(200, 200);
      const pending = new GeminiDeckPhotoRecognizer({ geminiKeys: ["test-gemini"] }).recognizeDeck(
        Buffer.from("photo"),
        "image/jpeg",
      );
      await vi.advanceTimersByTimeAsync(failure === "deadline" ? 65_000 : 0);
      const result = await pending;
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.provider).toBe("gemini");
      expect(fakeGemini.hosts).toEqual(["openrouter.ai", "generativelanguage.googleapis.com"]);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("keeps OpenRouter-only failures sanitized and structured", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-openrouter");
    fakeGemini.failure = "socket";
    const result = await new GeminiDeckPhotoRecognizer({ geminiKeys: [] }).recognizeDeck(
      Buffer.from("photo"),
      "image/jpeg",
    );
    expect(result).toMatchObject({ ok: false, error: { code: "STORE_UNAVAILABLE" } });
    expect(JSON.stringify(result)).not.toMatch(/secret-sensitive-error|test-openrouter/);
  });

  it("never exposes upstream error bodies after both providers fail", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-openrouter");
    fakeGemini.errorMarker = "UPSTREAM_PRIVATE_MARKER";
    fakeGemini.responses.push(503);
    fakeGemini.defaultStatus = 400;
    const result = await new GeminiDeckPhotoRecognizer({
      geminiKeys: ["test-gemini"],
    }).recognizeDeck(Buffer.from("photo"), "image/jpeg");
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("UPSTREAM_PRIVATE_MARKER");
  });

  it("works with only the premium OpenRouter key and an explicit photo model", async () => {
    vi.stubEnv("OPENROUTER_PREMIUM_API_KEY", "test-premium");
    vi.stubEnv("DECK_PHOTO_OPENROUTER_MODEL", "deepseek/photo-vision");
    fakeGemini.responses.push(200);
    const result = await new GeminiDeckPhotoRecognizer({ geminiKeys: [] }).recognizeDeck(
      Buffer.from("photo"),
      "image/png",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({ provider: "openrouter", model: "deepseek/photo-vision" });
    expect(fakeGemini.hosts).toEqual(["openrouter.ai"]);
  });

  it("preserves unknown-only OpenRouter titles for editable review", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-openrouter");
    fakeGemini.responses.push(200);
    fakeGemini.responseData = { tiles: [{ tile: 1, titles: ["Malcolm, …"] }] };
    const result = await new GeminiDeckPhotoRecognizer({ geminiKeys: [] }).recognizeDeck(
      [Buffer.from("photo")],
      "image/jpeg",
    );
    expect(result).toMatchObject({
      ok: true,
      value: { provider: "openrouter", totalCount: 0, unverifiedTitles: ["Malcolm, …"] },
    });
    expect(fakeGemini.hosts).toEqual(["openrouter.ai"]);
  });

  it.each([401, 402, 429, 503])("falls back to Gemini after OpenRouter HTTP %i", async (status) => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-openrouter");
    fakeGemini.responses.push(status, 200);
    const result = await new GeminiDeckPhotoRecognizer({
      geminiKeys: ["test-gemini"],
      model: "gemini-test",
    }).recognizeDeck(Buffer.from("photo"), "image/jpeg");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({ provider: "gemini", model: "gemini-test" });
    expect(fakeGemini.hosts).toEqual(["openrouter.ai", "generativelanguage.googleapis.com"]);
  });

  it.each(["not json", "{}", '{"tiles":[{"tile":1,"titles":[]}]}'])(
    "falls back after an unusable OpenRouter response %s",
    async (text) => {
      vi.stubEnv("OPENROUTER_API_KEY", "test-openrouter");
      fakeGemini.responses.push(200, 200);
      fakeGemini.responseText = text;
      fakeGemini.responseData = { tiles: [{ tile: 1, titles: ["Réanimation"] }] };
      const result = await new GeminiDeckPhotoRecognizer({
        geminiKeys: ["test-gemini"],
      }).recognizeDeck([Buffer.from("photo")], "image/jpeg");
      expect(result.ok).toBe(true);
      expect(fakeGemini.hosts).toEqual(["openrouter.ai", "generativelanguage.googleapis.com"]);
    },
  );

  it("reports unavailable without credentials and does not send requests", async () => {
    const result = await new GeminiDeckPhotoRecognizer({ geminiKeys: [] }).recognizeDeck(
      Buffer.from("photo"),
      "image/jpeg",
    );
    expect(result).toMatchObject({ ok: false, error: { code: "STORE_UNAVAILABLE" } });
    expect(fakeGemini.hosts).toEqual([]);
  });

  it("uses the configured model first and changes model after a 503", async () => {
    fakeGemini.responses.push(503, 200);
    const recognizer = new GeminiDeckPhotoRecognizer({
      projectRoot: process.cwd(),
      geminiKeys: ["key-one", "key-two"],
      model: "gemini-3.6-flash",
    });

    const result = await recognizer.recognizeDeck(Buffer.from("photo"), "image/jpeg");

    expect(result.ok).toBe(true);
    expect(fakeGemini.paths).toHaveLength(2);
    expect(fakeGemini.paths[0]).toContain("/gemini-3.6-flash:");
    expect(fakeGemini.paths[1]).not.toContain("/gemini-3.6-flash:");
  });

  it("reports provider unavailability when all models return 503", async () => {
    const recognizer = new GeminiDeckPhotoRecognizer({
      projectRoot: process.cwd(),
      geminiKeys: ["key-one"],
      model: "gemini-3.6-flash",
    });

    const result = await recognizer.recognizeDeck(Buffer.from("photo"), "image/jpeg");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("STORE_UNAVAILABLE");
    expect(result.error.message).toMatch(/indisponible|503/iu);
    expect(result.error.message).not.toContain("Reconnaissance impossible");
  });

  it("reports a quota error after a 429 instead of generic recognition failure", async () => {
    fakeGemini.defaultStatus = 429;
    const recognizer = new GeminiDeckPhotoRecognizer({
      projectRoot: process.cwd(),
      geminiKeys: ["key-one"],
    });

    const result = await recognizer.recognizeDeck(Buffer.from("photo"), "image/jpeg");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("STORE_UNAVAILABLE");
    expect(result.error.message).toMatch(/quota|limite|429/iu);
    expect(fakeGemini.paths).toHaveLength(1);
  });

  it("transcribes regions without cube suggestions and keeps uncertain names out of the MTGA list", async () => {
    fakeGemini.responses.push(200);
    fakeGemini.responseData = {
      tiles: [
        {
          tile: 1,
          titles: [
            "Mana Vault",
            "Mana Vault",
            "Swords to Plowshares",
            "Réduire au s",
            "Ruisseau éclat…",
            "Jwari Ruin…",
            "Plains",
            "Plains",
          ],
        },
        { tile: 2, titles: ["Mana Vault", "Swords to Plowshares", "Plains"] },
      ],
      basicLands: { Island: 17 },
      cards: [{ name: "Giant Killer", count: 1 }],
      confidence: 0.99,
    };
    const recognizer = new GeminiDeckPhotoRecognizer({
      projectRoot: process.cwd(),
      geminiKeys: ["key-one"],
      model: "gemini-3.5-flash-lite",
    });
    const result = await recognizer.recognizeDeck(
      [Buffer.from("region-one"), Buffer.from("region-two")],
      "image/jpeg",
      {
        candidateCardNames: ["Giant Killer"],
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.cards).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Mana Vault", count: 1 }),
        expect.objectContaining({ name: "Swords to Plowshares", count: 1 }),
      ]),
    );
    expect(
      result.value.cards.some(
        (card) => card.name === "Giant Killer" || card.name === "Render Silent",
      ),
    ).toBe(false);
    expect(result.value.basicLands).toMatchObject({ Plains: 2, Island: 0 });
    expect(result.value.unverifiedTitles).toEqual([
      "Réduire au s",
      "Ruisseau éclat…",
      "Jwari Ruin…",
    ]);
    expect(
      result.value.cards.some((card) => ["Vivid Creek", "Jwari Disruption"].includes(card.name)),
    ).toBe(false);
    expect(result.value.confidence).toBeUndefined();
    const requestPayload = fakeGemini.payloads[0];
    expect(requestPayload).toBeDefined();
    const payload = JSON.parse(requestPayload ?? "") as {
      contents: { parts: { inlineData?: unknown; text?: string }[] }[];
    };
    expect(payload.contents[0]?.parts.filter((part) => part.inlineData)).toHaveLength(2);
    expect(payload.contents[0]?.parts.at(-1)?.text).not.toContain("Giant Killer");
    expect(payload.contents[0]?.parts.at(-1)?.text).not.toMatch(/estime leurs quantités/iu);
  });

  it("rejects a tiled response with no readable titles", async () => {
    fakeGemini.responses.push(200);
    fakeGemini.responseData = { tiles: [{ tile: 1, titles: [] }] };
    const recognizer = new GeminiDeckPhotoRecognizer({
      projectRoot: process.cwd(),
      geminiKeys: ["key-one"],
    });
    const result = await recognizer.recognizeDeck([Buffer.from("region")], "image/jpeg");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("INVALID_INPUT");
    expect(result.error.message).toMatch(/aucun titre/iu);
  });

  it("deduplicates canonical identities across English and French and counts translated basics conservatively", async () => {
    fakeGemini.responses.push(200);
    fakeGemini.responseData = {
      tiles: [
        {
          tile: 1,
          titles: [
            "Remue-méninges",
            "Brainstorm",
            "Île",
            "Île",
            "Île…",
            "Remue-méninges…",
            "Mox de chrome",
            "Carte inconnue",
          ],
        },
        { tile: 2, titles: ["Brainstorm", "Island", "Île", "Île"] },
      ],
    };
    const recognizer = new GeminiDeckPhotoRecognizer({ geminiKeys: ["test-key"] });
    const result = await recognizer.recognizeDeck(
      [Buffer.from("one"), Buffer.from("two")],
      "image/jpeg",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.cards.map((card) => [card.name, card.count])).toEqual(
      expect.arrayContaining([
        ["Brainstorm", 1],
        ["Chrome Mox", 1],
      ]),
    );
    expect(result.value.cards).toHaveLength(2);
    expect(result.value.basicLands.Island).toBe(3);
    expect(result.value.totalCount).toBe(5);
    expect(result.value.unverifiedTitles).toEqual(["Île…", "Remue-méninges…", "Carte inconnue"]);
  });

  it.each(nicoPhotoCorpus.photos)(
    "resolves the visible French titles of Nico photo $file",
    async (photo) => {
      const bytes = readFileSync(`tests/fixtures/deck-photos/nico-candyshop/${photo.file}`);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(photo.sha256);
      const expectedTitles = readableNicoTitles(photo.file);
      fakeGemini.responses.push(200);
      fakeGemini.responseData = {
        tiles: [
          {
            tile: 1,
            titles: [
              ...expectedTitles.map(([title]) => title),
              ...nicoPhotoCorpus.unverifiedTitles,
            ],
          },
        ],
      };
      const recognizer = new GeminiDeckPhotoRecognizer({ geminiKeys: ["test-key"] });
      const result = await recognizer.recognizeDeck([bytes], "image/jpeg", {
        cubeKey: nicoPhotoCorpus.cubeKey,
      });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.unverifiedTitles).toEqual([...nicoPhotoCorpus.unverifiedTitles]);
      expect(result.value.cards.map((card) => card.name).sort()).toEqual(
        expectedTitles.map(([, name]) => name).sort(),
      );
    },
  );

  it.each(["openrouter", "gemini"] as const)(
    "reads accented titles split between two %s network chunks",
    async (provider) => {
      if (provider === "openrouter") vi.stubEnv("OPENROUTER_API_KEY", "test-openrouter");
      const unknown = "Zéphyrîn çà où ëxquïs";
      fakeGemini.splitBytes = true;
      fakeGemini.defaultStatus = 200;
      fakeGemini.responseData = {
        tiles: [{ tile: 1, titles: ["Reanimate", unknown] }],
      };
      const result = await new GeminiDeckPhotoRecognizer({
        geminiKeys: ["test-gemini"],
      }).recognizeDeck([Buffer.from("photo")], "image/jpeg");
      if (!result.ok) throw new Error("La photo doit être lue.");
      expect(result.value.provider).toBe(provider);
      expect(result.value.unverifiedTitles).toEqual([unknown]);
    },
  );
});
