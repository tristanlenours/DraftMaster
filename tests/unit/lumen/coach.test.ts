import { describe, expect, it } from "vitest";

import type { LlmTextOptions } from "../../../src/companion/llm-router.ts";
import { createLumenCoach, MAX_IMAGE_LENGTH } from "../../../src/lumen/coach.ts";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

function setUp() {
  const calls: { system: string; user: string; options: LlmTextOptions }[] = [];
  const coach = createLumenCoach({
    ask: (system, user, options) => {
      calls.push({ system, user, options });
      return Promise.resolve({ success: true, content: "Garde.", provider: "DeepSeek" });
    },
  });
  return { calls, coach };
}

describe("Lumen coach", () => {
  it("lets the model think and hands it the whole situation", async () => {
    const { calls, coach } = setUp();
    const context = "x".repeat(20_000);
    await coach.answer("p", { question: "Que faire ?", context, history: [["Avant", "Oui"]] });
    expect(calls[0]?.user).toContain(context);
    expect(calls[0]?.user).toContain("Réponse : Oui");
    expect(calls[0]?.options.reasoning).toBe("low");
    expect(calls[0]?.options.image).toBeUndefined();
  });

  it("answers faster during a game than in a review", async () => {
    const { calls, coach } = setUp();
    await coach.answer("p", { question: "Que faire ?", context: "Partie en cours" });
    await coach.answer("p", { question: "Que faire ?", context: "Analyse rétrospective. Tour 3" });
    const [live, review] = calls.map((call) => call.options.hurryAfterMs ?? 0);
    expect(live).toBeLessThanOrEqual(12_000);
    expect(review).toBeGreaterThan(live ?? 0);
  });

  it("thinks harder about an opening hand", async () => {
    const { calls, coach } = setUp();
    await coach.answer("p", { question: "Que faire ?", context: "MAIN DE DÉPART À GARDER OU NON" });
    expect(calls[0]?.options.reasoning).toBe("medium");
  });

  it("passes on a screenshot", async () => {
    const { calls, coach } = setUp();
    await coach.answer("p", { question: "Que faire ?", image: PNG });
    expect(calls[0]?.options.image?.url).toBe(PNG);
  });

  it.each([
    "https://example.test/a.png",
    "data:image/svg+xml;base64,AAAA",
    "data:image/png;base64,<x>",
    `data:image/png;base64,${"A".repeat(MAX_IMAGE_LENGTH)}`,
    42,
  ])("refuses anything but a small PNG or JPEG", async (image) => {
    const { calls, coach } = setUp();
    await expect(coach.answer("p", { question: "Que faire ?", image })).rejects.toThrow(
      "Capture refusée.",
    );
    expect(calls).toHaveLength(0);
  });

  it("keeps a draft question for DeepSeek alone", async () => {
    const { calls, coach } = setUp();
    await coach.answer("p", { question: "Laquelle ?", draft: true });
    await coach.answer("p", { question: "Que faire ?" });
    expect(calls.map(({ options }) => options.primaryOnly)).toEqual([true, undefined]);
  });
});

describe("Lumen texts", () => {
  it("writes the story of a draft in one go, a deck brief in two", async () => {
    const { calls, coach } = setUp();
    await coach.write("p", { kind: "draft", facts: "DOSSIER", hint: "À CORRIGER : rien" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.user).toBe("DOSSIER\n\nÀ CORRIGER : rien");
    await coach.write("p", { kind: "deck", facts: "DECK" });
    expect(calls).toHaveLength(3);
    expect(calls[2]?.user).toContain("TA PREMIÈRE VERSION\nGarde.");
    expect(calls.every(({ options }) => options.primaryOnly)).toBe(true);
    expect(
      calls.every(
        ({ system }) =>
          system.includes("sauf les noms des cartes") || system.includes("Noms des cartes"),
      ),
    ).toBe(true);
  });

  it.each([
    { kind: "autre", facts: "x" },
    { kind: "toString", facts: "x" },
    { kind: "deck", facts: "  " },
    { facts: "x" },
  ])("refuses anything but a known text about real facts", async (input) => {
    const { calls, coach } = setUp();
    await expect(coach.write("p", input)).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});
