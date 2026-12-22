import { describe, expect, it } from "vitest";
import { aiModelLabel, DEFAULT_AI_MODEL, readAiProvider } from "../../../src/config/ai-provider.ts";

describe("AI provider setting", () => {
  it("uses DeepSeek V4.1 Flash with the premium key by default", () => {
    expect(
      readAiProvider({ OPENROUTER_API_KEY: "plain", OPENROUTER_PREMIUM_API_KEY: " premium " }),
    ).toEqual({ openrouterKey: "premium", model: DEFAULT_AI_MODEL });
    expect(aiModelLabel(DEFAULT_AI_MODEL)).toBe("DeepSeek V4.1 Flash");
  });

  it("accepts the plain key when the premium one is missing or blank", () => {
    expect(
      readAiProvider({ OPENROUTER_API_KEY: "plain", OPENROUTER_PREMIUM_API_KEY: "  " })
        .openrouterKey,
    ).toBe("plain");
    expect(readAiProvider({}).openrouterKey).toBe("");
  });

  it("changes model through AI_MODEL only, ignoring the former OPENROUTER_MODEL", () => {
    expect(readAiProvider({ OPENROUTER_MODEL: "openrouter/auto" }).model).toBe(DEFAULT_AI_MODEL);
    const { model } = readAiProvider({ AI_MODEL: "vendor/other" });
    expect(model).toBe("vendor/other");
    expect(aiModelLabel(model)).toBe("vendor/other");
  });
});
