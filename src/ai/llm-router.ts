import https from "node:https";
import { StringDecoder } from "node:string_decoder";
import {
  aiModelLabel,
  DEFAULT_AI_MODEL,
  fastAnswerOptions,
  readAiProvider,
} from "../config/ai-provider.ts";

const httpsKeepAliveAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 30_000,
  maxSockets: 20,
  maxFreeSockets: 10,
});

export interface LlmResponse<T> {
  success: boolean;
  content: T | null;
  provider: string;
  model?: string;
  rawText?: string;
  error?: string;
  /** The answer came without thinking, because thinking took too long. */
  hurried?: boolean;
}

export interface LlmTextOptions {
  readonly maxTokens?: number;
  /** Lets the model think before answering: slower, better on multi-step questions. */
  readonly reasoning?: "low" | "medium" | "high";
  /** With `reasoning`: past this wait, a direct answer is asked too and the first one wins. */
  readonly hurryAfterMs?: number;
  /** Only the primary model sees it; the backup answers from the text alone. */
  readonly image?: { readonly url: string; readonly caption: string };
  /** Never hand the request to the backup model, even when the primary one fails. */
  readonly primaryOnly?: boolean;
}

const OPENROUTER_COOLDOWN_MS = 60_000;
const DEFAULT_GEMINI_MODEL = "gemini-4-helium";

interface Attempt<T> {
  readonly provider: string;
  readonly model: string;
  readonly run: () => Promise<T | null>;
}

function supportsThinkingBudget(model: string): boolean {
  return !/flash-lite/i.test(model);
}

export class LlmRouter {
  private geminiKeys: string[] = [];
  private geminiKeyCooldowns: Map<string, number> = new Map();
  private geminiModel = DEFAULT_GEMINI_MODEL;
  private openrouterModel = DEFAULT_AI_MODEL;
  private openrouterCooldownUntil = 0;
  private openrouterKey = "";

  constructor() {
    this.loadEnv();
  }

  private loadEnv() {
    this.geminiModel = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

    const rawGeminiKeys: string[] = [];
    // Prioritize GEMINI_API_KEY (primary / paid tier key) ahead of fallback pool keys.
    if (process.env.GEMINI_API_KEY) {
      rawGeminiKeys.push(...process.env.GEMINI_API_KEY.split(",").map((k) => k.trim()));
    }
    if (process.env.GEMINI_API_KEYS) {
      rawGeminiKeys.push(...process.env.GEMINI_API_KEYS.split(",").map((k) => k.trim()));
    }
    for (const [key, val] of Object.entries(process.env)) {
      if (key.startsWith("GEMINI_API_KEY_") && val) {
        rawGeminiKeys.push(...val.split(",").map((k) => k.trim()));
      }
    }

    const primary = readAiProvider();
    this.openrouterKey = primary.openrouterKey;
    this.openrouterModel = primary.model;

    // Deduplicate and retain only non-empty keys
    const unique = new Set<string>();
    for (const k of rawGeminiKeys) {
      if (k.length > 0) {
        unique.add(k);
      }
    }
    this.geminiKeys = Array.from(unique);
  }

  public hasConfiguredKeys(): boolean {
    return Boolean(this.geminiKeys.length > 0 || this.openrouterKey);
  }

  public getGeminiKeyCount(): number {
    return this.geminiKeys.length;
  }

  public getGeminiKeys(): readonly string[] {
    return this.geminiKeys;
  }

  public getGeminiModel(): string {
    return this.geminiModel;
  }

  public getAvailableGeminiKeyCount(): number {
    const now = Date.now();
    return this.geminiKeys.filter((k) => (this.geminiKeyCooldowns.get(k) ?? 0) <= now).length;
  }

  public markKeyCooldownForTesting(key: string, durationMs = 60_000): void {
    this.geminiKeyCooldowns.set(key, Date.now() + durationMs);
  }

  public clearKeysForTesting(): void {
    this.geminiKeys = [];
    this.geminiKeyCooldowns.clear();
    this.openrouterKey = "";
  }

  public hasAvailableGeminiKey(): boolean {
    const now = Date.now();
    return this.geminiKeys.some((k) => (this.geminiKeyCooldowns.get(k) ?? 0) <= now);
  }

  private getAvailableGeminiKeys(): string[] {
    const now = Date.now();
    // Always preserve priority order: primary key (index 0) is tried first unless in cooldown.
    return this.geminiKeys.filter((k) => (this.geminiKeyCooldowns.get(k) ?? 0) <= now);
  }

  private openrouterName(): string {
    return `${aiModelLabel(this.openrouterModel)} (OpenRouter)`;
  }

  /** A failing OpenRouter is set aside for a while, unless nothing can replace it. */
  private canUseOpenRouter(): boolean {
    return Boolean(
      this.openrouterKey &&
      (this.openrouterCooldownUntil <= Date.now() || !this.hasAvailableGeminiKey()),
    );
  }

  private noteOpenRouterFailure(status: number | undefined): void {
    console.warn("[LlmRouter] OpenRouter HTTP error:", status);
    // Credit, key, rate or outage problems will not fix themselves on the next call.
    if (status !== undefined && ([401, 402, 403, 429].includes(status) || status >= 500)) {
      this.openrouterCooldownUntil = Date.now() + OPENROUTER_COOLDOWN_MS;
    }
  }

  /** OpenRouter first, Gemini as the backup. */
  private async firstAnswer<T>(attempts: readonly Attempt<T>[]): Promise<LlmResponse<T>> {
    for (const { provider, model, run } of attempts) {
      try {
        const content = await run();
        if (content) return { success: true, content, provider, model };
      } catch (err: any) {
        console.warn(`[LlmRouter] ${provider} failed:`, err.message);
      }
    }
    return { success: false, content: null, provider: "None", error: "All LLM providers failed" };
  }

  private attempts<T>(
    askOpenRouter: () => Promise<T | null>,
    askGemini: () => Promise<T | null>,
  ): Attempt<T>[] {
    const list: Attempt<T>[] = [];
    if (this.canUseOpenRouter()) {
      list.push({
        provider: this.openrouterName(),
        model: this.openrouterModel,
        run: askOpenRouter,
      });
    }
    if (this.hasAvailableGeminiKey()) {
      list.push({ provider: "Gemini Flash", model: this.geminiModel, run: askGemini });
    }
    return list;
  }

  public async generateJson<T>(
    systemPrompt: string,
    userPrompt: string,
    { maxTokens = 1024, timeoutMs = 5000 }: { maxTokens?: number; timeoutMs?: number } = {},
  ): Promise<LlmResponse<T>> {
    return this.firstAnswer(
      this.attempts<T>(
        () => this.callOpenRouterJson<T>(systemPrompt, userPrompt, maxTokens, timeoutMs),
        () => this.callGeminiJson<T>(systemPrompt, userPrompt, maxTokens, timeoutMs),
      ),
    );
  }

  public async generateText(
    systemPrompt: string,
    userPrompt: string,
    options?: LlmTextOptions,
  ): Promise<LlmResponse<string>> {
    const pace = { hurried: false };
    const askPrimary = async () => {
      if (!options?.reasoning || options.hurryAfterMs === undefined)
        return this.callOpenRouterText(systemPrompt, userPrompt, options);
      const reply = await this.thinkOrHurry(systemPrompt, userPrompt, options);
      pace.hurried = reply.hurried;
      return reply.text;
    };
    const primary = {
      provider: this.openrouterName(),
      model: this.openrouterModel,
      run: askPrimary,
    };
    const answer = await this.firstAnswer(
      options?.primaryOnly
        ? this.openrouterKey
          ? [primary]
          : []
        : this.attempts(askPrimary, () => this.callGeminiText(systemPrompt, userPrompt)),
    );
    return pace.hurried ? { ...answer, hurried: true } : answer;
  }

  /** Thinking time varies tenfold between hosts: past the wait, a direct answer races it. */
  private async thinkOrHurry(
    systemPrompt: string,
    userPrompt: string,
    options: LlmTextOptions,
  ): Promise<{ readonly text: string | null; readonly hurried: boolean }> {
    const loser = new AbortController();
    const ask = (request: LlmTextOptions, hurried: boolean) =>
      this.callOpenRouterText(systemPrompt, userPrompt, request, loser.signal).then((text) => ({
        text,
        hurried,
      }));
    const thinking = ask(options, false);
    let timer: NodeJS.Timeout | undefined;
    const early = await Promise.race([
      thinking,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => {
          resolve(null);
        }, options.hurryAfterMs);
      }),
    ]);
    clearTimeout(timer);
    if (early?.text) return early;
    const quick = ask(
      { maxTokens: 2000, ...(options.image ? { image: options.image } : {}) },
      true,
    );
    const filled = async (reply: typeof thinking) => {
      const answer = await reply;
      if (!answer.text) throw new Error("empty answer");
      return answer;
    };
    const winner = await Promise.any([filled(thinking), filled(quick)]).catch(() => null);
    loser.abort();
    return winner ?? { text: null, hurried: false };
  }

  private async callGeminiJson<T>(
    systemPrompt: string,
    userPrompt: string,
    maxTokens: number,
    timeoutMs: number,
  ): Promise<T | null> {
    const keys = this.getAvailableGeminiKeys();
    for (const key of keys) {
      const perKeyTimeout = keys.length > 1 ? Math.min(timeoutMs, 5000) : timeoutMs;
      const outcome = await this.executeGeminiJsonRequest(
        key,
        systemPrompt,
        userPrompt,
        maxTokens,
        perKeyTimeout,
      );
      if (outcome.status === "success") return outcome.data as T;
      if (outcome.status === "quota_exceeded") {
        this.geminiKeyCooldowns.set(key, Date.now() + 600_000);
        console.warn(
          `[LlmRouter] Gemini quota exceeded (429) for key ...${key.slice(-6)}, cooling down for 10m. Trying next key.`,
        );
        continue;
      }
      if (outcome.status === "service_unavailable") {
        // An outage of the model is shared by every key.
        const delay = Math.max(120_000, outcome.retryAfterMs ?? 0);
        const cooldownUntil = Date.now() + delay;
        for (const k of this.geminiKeys) {
          this.geminiKeyCooldowns.set(
            k,
            Math.max(cooldownUntil, this.geminiKeyCooldowns.get(k) ?? 0),
          );
        }
        console.warn(
          `[LlmRouter] Gemini model unavailable, delaying next attempt by ${String(delay)}ms.`,
        );
        break;
      }
      this.geminiKeyCooldowns.set(key, Date.now() + 60_000);
      console.warn(
        `[LlmRouter] Gemini JSON request error for key ...${key.slice(-6)}. Cooling down 1m, trying next key.`,
      );
      continue;
    }
    return null;
  }

  private executeGeminiJsonRequest(
    key: string,
    systemPrompt: string,
    userPrompt: string,
    maxTokens: number,
    timeoutMs: number,
  ): Promise<{
    status: "success" | "quota_exceeded" | "service_unavailable" | "error" | "timeout";
    retryAfterMs?: number;
    data: unknown;
  }> {
    return new Promise((resolve) => {
      const payload = JSON.stringify({
        contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
          maxOutputTokens: maxTokens,
          ...(supportsThinkingBudget(this.geminiModel)
            ? { thinkingConfig: { thinkingBudget: 0 } }
            : {}),
        },
      });

      let timer: NodeJS.Timeout | null = null;

      const req = https.request(
        {
          hostname: "generativelanguage.googleapis.com",
          port: 443,
          path: `/v1beta/models/${this.geminiModel}:generateContent`,
          method: "POST",
          agent: httpsKeepAliveAgent,
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
            "Content-Length": Buffer.byteLength(payload),
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer | string) =>
            chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk),
          );
          res.on("end", () => {
            const body = Buffer.concat(chunks).toString("utf8");
            if (timer) clearTimeout(timer);
            if (res.statusCode === 200) {
              try {
                const data = JSON.parse(body);
                const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
                const cleaned = (text || "")
                  .trim()
                  .replace(/^```(?:json)?\s*/i, "")
                  .replace(/\s*```$/, "");
                resolve({ status: "success", data: JSON.parse(cleaned) });
              } catch (e: any) {
                console.warn("[LlmRouter] Gemini JSON parse error:", e?.message);
                resolve({ status: "error", data: null });
              }
            } else if (res.statusCode === 429) {
              resolve({ status: "quota_exceeded", data: null });
            } else if (res.statusCode === 503 || res.statusCode === 502 || res.statusCode === 504) {
              console.warn("[LlmRouter] Gemini service unavailable:", res.statusCode);
              const retry = res.headers["retry-after"] ?? "";
              const wait = /^\d+$/.test(retry)
                ? Number(retry) * 1000
                : Date.parse(retry) - Date.now();
              resolve({
                status: "service_unavailable",
                data: null,
                retryAfterMs: Number.isFinite(wait) ? Math.max(0, wait) : 0,
              });
            } else {
              console.warn("[LlmRouter] Gemini HTTP error:", res.statusCode, body.slice(0, 200));
              resolve({ status: "error", data: null });
            }
          });
        },
      );

      timer = setTimeout(() => {
        req.destroy();
        console.warn(`[LlmRouter] Gemini request timed out after ${String(timeoutMs)}ms`);
        resolve({ status: "timeout", data: null });
      }, timeoutMs);

      req.on("error", (err) => {
        clearTimeout(timer);
        console.warn(
          `[LlmRouter] Gemini request error: ${err.message} for key ...${key.slice(-6)}`,
        );
        resolve({ status: "error", data: null });
      });
      req.write(payload);
      req.end();
    });
  }

  private async callGeminiText(systemPrompt: string, userPrompt: string): Promise<string | null> {
    const keys = this.getAvailableGeminiKeys();
    for (const key of keys) {
      const outcome = await this.executeGeminiTextRequest(key, systemPrompt, userPrompt);
      if (outcome.status === "success") {
        return outcome.data;
      }
      if (outcome.status === "quota_exceeded") {
        this.geminiKeyCooldowns.set(key, Date.now() + 600_000);
        console.warn(
          `[LlmRouter] Gemini quota exceeded (429) for key ...${key.slice(-6)}, cooling down for 10m. Trying next key.`,
        );
        continue;
      }
      console.warn(
        `[LlmRouter] Gemini text request error for key ...${key.slice(-6)}. Trying next key.`,
      );
      continue;
    }
    return null;
  }

  private executeGeminiTextRequest(
    key: string,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<{ status: "success" | "quota_exceeded" | "error"; data: string | null }> {
    return new Promise((resolve) => {
      const payload = JSON.stringify({
        contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        generationConfig: {
          temperature: 0.2,
          ...(supportsThinkingBudget(this.geminiModel)
            ? { thinkingConfig: { thinkingBudget: 0 } }
            : {}),
        },
      });

      const req = https.request(
        {
          hostname: "generativelanguage.googleapis.com",
          port: 443,
          path: `/v1beta/models/${this.geminiModel}:generateContent`,
          method: "POST",
          agent: httpsKeepAliveAgent,
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
            "Content-Length": Buffer.byteLength(payload),
          },
        },
        (res) => {
          let body = "";
          const decoder = new StringDecoder("utf8");
          res.on("data", (c) => (body += decoder.write(c)));
          res.on("end", () => {
            if (res.statusCode === 200) {
              try {
                const data = JSON.parse(body);
                const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
                resolve({ status: "success", data: text || null });
              } catch {
                resolve({ status: "error", data: null });
              }
            } else if (res.statusCode === 429) {
              resolve({ status: "quota_exceeded", data: null });
            } else {
              resolve({ status: "error", data: null });
            }
          });
        },
      );

      req.on("error", () => {
        resolve({ status: "error", data: null });
      });
      req.setTimeout(10000, () => {
        req.destroy();
        resolve({ status: "error", data: null });
      });
      req.write(payload);
      req.end();
    });
  }

  private callOpenRouterJson<T>(
    systemPrompt: string,
    userPrompt: string,
    maxTokens: number,
    timeoutMs: number,
  ): Promise<T | null> {
    return new Promise((resolve) => {
      const payload = JSON.stringify({
        model: this.openrouterModel,
        ...fastAnswerOptions(this.openrouterModel),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.1,
        max_tokens: maxTokens,
      });

      let timer: NodeJS.Timeout | null = null;

      const req = https.request(
        {
          hostname: "openrouter.ai",
          port: 443,
          path: "/api/v1/chat/completions",
          method: "POST",
          agent: httpsKeepAliveAgent,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.openrouterKey}`,
            "Content-Length": Buffer.byteLength(payload),
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer | string) =>
            chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk),
          );
          res.on("end", () => {
            const body = Buffer.concat(chunks).toString("utf8");
            if (timer) clearTimeout(timer);
            if (res.statusCode === 200) {
              try {
                const data = JSON.parse(body);
                const text = data.choices?.[0]?.message?.content;
                const cleaned = (text || "")
                  .trim()
                  .replace(/^```(?:json)?\s*/i, "")
                  .replace(/\s*```$/, "");
                resolve(JSON.parse(cleaned));
              } catch {
                resolve(null);
              }
            } else {
              this.noteOpenRouterFailure(res.statusCode);
              resolve(null);
            }
          });
        },
      );

      timer = setTimeout(() => {
        req.destroy();
        console.warn(`[LlmRouter] OpenRouter request timeout after ${String(timeoutMs)} ms`);
        resolve(null);
      }, timeoutMs);

      req.on("error", (err) => {
        clearTimeout(timer);
        console.warn("[LlmRouter] OpenRouter socket error:", err.message);
        resolve(null);
      });
      req.write(payload);
      req.end();
    });
  }

  private callOpenRouterText(
    systemPrompt: string,
    userPrompt: string,
    { maxTokens = 6000, reasoning, image }: LlmTextOptions = {},
    signal?: AbortSignal,
  ): Promise<string | null> {
    return new Promise((resolve) => {
      const payload = JSON.stringify({
        model: this.openrouterModel,
        ...fastAnswerOptions(this.openrouterModel),
        ...(reasoning ? { reasoning: { effort: reasoning } } : {}),
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: image
              ? [
                  { type: "text", text: `${userPrompt}\n\n${image.caption}` },
                  { type: "image_url", image_url: { url: image.url } },
                ]
              : userPrompt,
          },
        ],
        temperature: 0.3,
        max_tokens: maxTokens,
      });

      const req = https.request(
        {
          hostname: "openrouter.ai",
          port: 443,
          path: "/api/v1/chat/completions",
          method: "POST",
          agent: httpsKeepAliveAgent,
          ...(signal ? { signal } : {}),
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.openrouterKey}`,
            "Content-Length": Buffer.byteLength(payload),
          },
        },
        (res) => {
          let body = "";
          const decoder = new StringDecoder("utf8");
          res.on("data", (c) => (body += decoder.write(c)));
          res.on("end", () => {
            if (res.statusCode === 200) {
              try {
                const data = JSON.parse(body);
                resolve(data.choices?.[0]?.message?.content || null);
              } catch {
                resolve(null);
              }
            } else {
              this.noteOpenRouterFailure(res.statusCode);
              resolve(null);
            }
          });
        },
      );

      req.on("error", () => {
        resolve(null);
      });
      req.setTimeout(reasoning ? 45_000 : 25_000, () => {
        req.destroy();
        resolve(null);
      });
      req.write(payload);
      req.end();
    });
  }
}
