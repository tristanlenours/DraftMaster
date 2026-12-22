import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { ClientRequest, IncomingMessage } from "node:http";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeGemini = vi.hoisted(() => ({
  responses: [] as number[],
  paths: [] as string[],
  defaultStatus: 503,
  responseData: undefined as Record<string, unknown> | undefined,
  payloads: [] as string[],
  splitBytes: false,
}));

vi.mock("node:https", () => ({
  Agent: class {
    readonly keepAlive = true;
  },
  request: vi.fn(
    (options: { path: string }, onResponse: (response: IncomingMessage) => void): ClientRequest => {
      fakeGemini.paths.push(options.path.replace(/key=[^&]+/u, "key=<redacted>"));
      const statusCode = fakeGemini.responses.shift() ?? fakeGemini.defaultStatus;
      const request = Object.assign(new EventEmitter(), {
        setTimeout: vi.fn(),
        write: vi.fn((payload: string) => {
          fakeGemini.payloads.push(payload);
        }),
        destroy: vi.fn(),
        end: () => {
          queueMicrotask(() => {
            const response = Object.assign(new EventEmitter(), { statusCode });
            onResponse(response as IncomingMessage);
            const body = Buffer.from(
              statusCode === 200
                ? JSON.stringify({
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
                : JSON.stringify({ error: { status: "UNAVAILABLE" } }),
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
    fakeGemini.responses.length = 0;
    fakeGemini.paths.length = 0;
    fakeGemini.payloads.length = 0;
    fakeGemini.responseData = undefined;
    fakeGemini.defaultStatus = 503;
    fakeGemini.splitBytes = false;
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

  it("reads accented titles split between two network chunks", async () => {
    const unknown = "Zéphyrîn çà où ëxquïs";
    fakeGemini.splitBytes = true;
    fakeGemini.defaultStatus = 200;
    fakeGemini.responseData = { tiles: [{ tile: 1, titles: ["Reanimate", unknown] }] };
    const result = await new GeminiDeckPhotoRecognizer({
      geminiKeys: ["test-gemini"],
    }).recognizeDeck([Buffer.from("photo")], "image/jpeg");
    if (!result.ok) throw new Error("La photo doit être lue.");
    expect(result.value.unverifiedTitles).toEqual([unknown]);
  });
});
