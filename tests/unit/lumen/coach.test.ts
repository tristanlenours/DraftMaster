import { describe, expect, it } from "vitest";

import type { LlmTextOptions } from "../../../src/companion/llm-router.ts";
import { createLumenCoach, MAX_IMAGE_LENGTH } from "../../../src/lumen/coach.ts";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

function setUp() {
  const calls: { user: string; options: LlmTextOptions }[] = [];
  const coach = createLumenCoach({
    ask: (_system, user, options) => {
      calls.push({ user, options });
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
});
