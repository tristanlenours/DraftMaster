/**
 * Single setting for every text and photo AI call: OpenRouter with the model named
 * by `AI_MODEL`. Gemini is only the backup, when its keys are configured.
 * Jev decisions and the paid Gemini image upscale are separate services.
 */
export const DEFAULT_AI_MODEL = "deepseek/deepseek-v4.1-flash-1214";

/**
 * Fast, direct answers: no hidden reasoning, quickest hosts first. The quickest
 * DeepSeek hosts charge several times the usual rate, hence the ceiling (USD per
 * million tokens, the model's own peak rate). Other models have other rates.
 */
export function fastAnswerOptions(model: string) {
  return {
    reasoning: { enabled: false },
    provider: {
      sort: "throughput",
      ...(model === DEFAULT_AI_MODEL ? { max_price: { prompt: 0.3, completion: 1.2 } } : {}),
    },
  };
}

export interface AiProvider {
  /** Empty when OpenRouter is not configured. */
  readonly openrouterKey: string;
  readonly model: string;
}

type Environment = Readonly<Record<string, string | undefined>>;

function firstNonBlank(...values: readonly (string | undefined)[]): string | undefined {
  return values.map((value) => value?.trim()).find(Boolean);
}

export function readAiProvider(env: Environment = process.env): AiProvider {
  return {
    openrouterKey: firstNonBlank(env.OPENROUTER_PREMIUM_API_KEY, env.OPENROUTER_API_KEY) ?? "",
    model: firstNonBlank(env.AI_MODEL) ?? DEFAULT_AI_MODEL,
  };
}

export function aiModelLabel(model: string): string {
  return model === DEFAULT_AI_MODEL ? "DeepSeek V4.1 Flash" : model;
}
