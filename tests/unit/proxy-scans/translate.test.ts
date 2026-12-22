import { it, expect } from "vitest";
import {
  readTranslationProviders,
  translateCard,
  verifyTranslation,
} from "../../../src/proxy-scans/translate.ts";
const french = {
  name: "Essai",
  typeLine: "Artefact",
  rulesText: "{T} : Ajoutez {U}. Piochez 2 cartes.",
};
it("requires the same symbols, quantities and paragraphs in a translation", () => {
  const source = "{T}: Add {U}. Draw 2 cards.";
  expect(verifyTranslation(source, french)).toMatchObject(french);
  for (const rulesText of [
    french.rulesText.replace("{U}", "{R}"),
    french.rulesText.replace("2", "3"),
    "",
    french.rulesText + "\nBonus",
  ]) {
    expect(() => verifyTranslation(source, { ...french, rulesText })).toThrow();
  }
});

const card = {
  name: "Trial",
  typeLine: "Artifact",
  oracleText: "{T}: Add {U}. Draw 2 cards.",
};
const openrouterReply = (value: unknown) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });
const geminiReply = (value: unknown) =>
  Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });

function fakeFetch(openrouter: () => Response, gemini: () => Response) {
  const calls: { host: string; body: Record<string, unknown> }[] = [];
  const request = ((url: string, init: { body: string }) => {
    const { host } = new URL(url);
    calls.push({ host, body: JSON.parse(init.body) as Record<string, unknown> });
    return Promise.resolve(host === "openrouter.ai" ? openrouter() : gemini());
  }) as unknown as typeof fetch;
  return { calls, request };
}
const providers = { openrouterKey: "or", geminiKey: "gem", model: "deepseek/test" };

it("translates with the configured OpenRouter model first", async () => {
  const { calls, request } = fakeFetch(
    () => openrouterReply(french),
    () => geminiReply(null),
  );
  expect(await translateCard(card, providers, request)).toEqual(french);
  expect(calls.map((call) => call.host)).toEqual(["openrouter.ai"]);
  expect(calls[0]?.body).toMatchObject({ model: "deepseek/test", reasoning: { enabled: false } });
});

it.each([
  ["an outage", () => new Response(null, { status: 503 })],
  ["altered symbols", () => openrouterReply({ ...french, rulesText: "{T} : Ajoutez {R}." })],
])("falls back to Gemini after %s", async (_reason, openrouter) => {
  const { calls, request } = fakeFetch(openrouter, () => geminiReply(french));
  expect(await translateCard(card, providers, request)).toEqual(french);
  expect(calls.map((call) => call.host)).toEqual([
    "openrouter.ai",
    "generativelanguage.googleapis.com",
  ]);
});

it("refuses a translation when no provider returns a faithful one", async () => {
  const wrong = { ...french, rulesText: "" };
  const { request } = fakeFetch(
    () => openrouterReply(wrong),
    () => geminiReply(wrong),
  );
  await expect(translateCard(card, providers, request)).rejects.toThrow("Traduction incomplète");
});

it("is available with either key and disabled without any", () => {
  expect(readTranslationProviders({})).toBeUndefined();
  expect(readTranslationProviders({ GEMINI_API_KEY: "a, b" })).toMatchObject({ geminiKey: "a" });
  expect(readTranslationProviders({ OPENROUTER_API_KEY: "or" })).toMatchObject({
    openrouterKey: "or",
  });
});
