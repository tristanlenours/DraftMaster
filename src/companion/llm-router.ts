import https from "node:https";
import { StringDecoder } from "node:string_decoder";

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
}

export type LlmJsonProfile = "default" | "final-deck-coach@1" | "draft-pick@1";

export interface JevQuestionChoice {
  type: "choice";
  instructions: string;
  criteria: Record<string, string>;
}

export interface JevQuestionScore {
  type: "score";
  instructions: string;
  criteria: string[];
}

export interface JevQuestionNoul {
  type: "noul";
  instructions: string;
  criteria?: {
    false: string;
    true: string;
  };
}

export type JevQuestion = JevQuestionChoice | JevQuestionScore | JevQuestionNoul;

export interface JevChoiceAnswer {
  type: "choice";
  choice: string;
  probabilities: Record<string, number>;
  confidence: number;
}

export interface JevScoreAnswer {
  type: "score";
  score: number;
  legend: Record<string, string>;
  probabilities: Record<string, number>;
  confidence: number;
}

export interface JevNoulAnswer {
  type: "noul";
  noul: number;
}

export type JevAnswer = JevChoiceAnswer | JevScoreAnswer | JevNoulAnswer;

export interface JevDecisionResponse {
  model: string;
  answers: Record<string, JevAnswer>;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cost: number;
  };
  id: string;
  provider: string;
}

const DEFAULT_OPENROUTER_MODEL = "openrouter/auto";
const DRAFT_FALLBACK_MODEL = "deepseek/deepseek-v4.1-flash-1214";
const DEFAULT_GEMINI_MODEL = "gemini-4-helium";
const DEFAULT_JEV_MODEL = "~typesafe/jev-latest";

function supportsThinkingBudget(model: string): boolean {
  return !/flash-lite/i.test(model);
}

export class LlmRouter {
  private geminiKeys: string[] = [];
  private geminiKeyCooldowns: Map<string, number> = new Map();
  private draftOutageDelayMs = 10_000;
  private geminiModel = DEFAULT_GEMINI_MODEL;
  private openrouterModel = DEFAULT_OPENROUTER_MODEL;
  private jevModel = DEFAULT_JEV_MODEL;
  private openrouterKey = "";
  private jevKey = "";

  constructor() {
    this.loadEnv();
  }

  private loadEnv() {
    this.geminiModel = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
    this.openrouterModel = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL;
    this.jevModel = process.env.JEV_MODEL?.trim() || DEFAULT_JEV_MODEL;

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

    this.openrouterKey =
      process.env.OPENROUTER_API_KEY || process.env.OPENROUTER_PREMIUM_API_KEY || "";
    this.jevKey = process.env.JEV_API_KEY || "";

    if (!this.jevKey && this.openrouterKey) {
      this.jevKey = this.openrouterKey;
    }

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
    return Boolean(this.geminiKeys.length > 0 || this.openrouterKey || this.jevKey);
  }

  public hasJevKey(): boolean {
    return Boolean(this.jevKey);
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
    this.jevKey = "";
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

  public async generateJson<T>(
    systemPrompt: string,
    userPrompt: string,
    options?: {
      preferBaseTier?: boolean;
      maxTokens?: number;
      profile?: LlmJsonProfile;
      timeoutMs?: number;
    },
  ): Promise<LlmResponse<T>> {
    const isFinalDeckCoach = options?.profile === "final-deck-coach@1";
    const maxTokens = options?.maxTokens ?? (isFinalDeckCoach ? 2400 : 1024);
    const draftPick = options?.profile === "draft-pick@1";
    const preferGemini = draftPick || options?.preferBaseTier !== false;
    const jsonTimeoutMs = options?.timeoutMs ?? (isFinalDeckCoach ? 8000 : 5000);
    const deadline = Date.now() + jsonTimeoutMs;
    // Reserve time for a second provider within the coach's overall deadline.
    const primaryMs =
      draftPick && this.openrouterKey
        ? Math.min(5000, Math.ceil(jsonTimeoutMs * 0.6))
        : jsonTimeoutMs;

    // Prioritize Gemini (starting with the primary key) by default, with OpenRouter as fallback.
    if (preferGemini && this.hasAvailableGeminiKey()) {
      try {
        const gemRes = await this.callGeminiJson<T>(
          systemPrompt,
          userPrompt,
          maxTokens,
          primaryMs,
          draftPick && Boolean(this.openrouterKey),
        );
        if (gemRes) {
          return {
            success: true,
            content: gemRes,
            provider:
              draftPick && this.geminiModel === DEFAULT_GEMINI_MODEL
                ? "Gemini Helium"
                : "Gemini Flash",
            model: this.geminiModel,
          };
        }
      } catch (err: any) {
        console.warn("[LlmRouter] Gemini JSON failed, falling back to OpenRouter:", err.message);
      }
    }

    // Fallback (or explicit primary when preferBaseTier === false): OpenRouter
    const remainingMs = draftPick ? deadline - Date.now() : jsonTimeoutMs;
    if (this.openrouterKey && remainingMs > 0) {
      try {
        const deepRes = await this.callOpenRouterJson<T>(
          systemPrompt,
          userPrompt,
          maxTokens,
          remainingMs,
          draftPick,
        );
        if (deepRes) {
          return {
            success: true,
            content: deepRes,
            provider: draftPick ? "DeepSeek V4.1 Flash (OpenRouter)" : "OpenRouter (Auto)",
            model: draftPick ? DRAFT_FALLBACK_MODEL : this.openrouterModel,
          };
        }
      } catch (err: any) {
        console.warn("[LlmRouter] OpenRouter JSON failed, falling back to Gemini:", err.message);
      }
    }

    // Fallback to Gemini Flash only if not already tried above
    if (!preferGemini && this.hasAvailableGeminiKey()) {
      try {
        const gemRes = await this.callGeminiJson<T>(
          systemPrompt,
          userPrompt,
          maxTokens,
          jsonTimeoutMs,
        );
        if (gemRes) {
          return {
            success: true,
            content: gemRes,
            provider: "Gemini Flash",
            model: this.geminiModel,
          };
        }
      } catch (err: any) {
        console.error("[LlmRouter] Gemini JSON failed:", err.message);
      }
    }

    return { success: false, content: null, provider: "None", error: "All LLM providers failed" };
  }

  public async generateText(
    systemPrompt: string,
    userPrompt: string,
    options?: { preferBaseTier?: boolean; maxTokens?: number },
  ): Promise<LlmResponse<string>> {
    const maxTokens = options?.maxTokens ?? (options?.preferBaseTier ? 3000 : 6000);
    const preferGemini = options?.preferBaseTier !== false;

    // Prioritize Gemini (starting with the primary key) by default, with OpenRouter as fallback.
    if (preferGemini && this.hasAvailableGeminiKey()) {
      try {
        const gemRes = await this.callGeminiText(systemPrompt, userPrompt);
        if (gemRes) {
          return { success: true, content: gemRes, provider: "Gemini Flash" };
        }
      } catch (err: any) {
        console.warn("[LlmRouter] Gemini text failed, falling back to OpenRouter:", err.message);
      }
    }

    // Fallback (or explicit primary when preferBaseTier === false): OpenRouter
    if (this.openrouterKey) {
      try {
        const deepRes = await this.callOpenRouterText(systemPrompt, userPrompt, maxTokens);
        if (deepRes) {
          return { success: true, content: deepRes, provider: "DeepSeek V4.1 Flash (OpenRouter)" };
        }
      } catch (err: any) {
        console.warn("[LlmRouter] OpenRouter text failed, falling back to Gemini:", err.message);
      }
    }

    // Fallback to Gemini Flash only if not already tried above
    if (!preferGemini && this.hasAvailableGeminiKey()) {
      try {
        const gemRes = await this.callGeminiText(systemPrompt, userPrompt);
        if (gemRes) {
          return { success: true, content: gemRes, provider: "Gemini Flash" };
        }
      } catch (err: any) {
        console.error("[LlmRouter] Gemini text failed:", err.message);
      }
    }

    return { success: false, content: null, provider: "None", error: "All LLM providers failed" };
  }

  public async streamChat(
    messages: { role: "system" | "user" | "assistant"; content: string }[],
    onToken: (token: string) => void,
    options?: { preferBaseTier?: boolean; maxTokens?: number },
  ): Promise<{
    success: boolean;
    fullText: string;
    provider: "DeepSeek V4.1 Flash (OpenRouter)" | "Gemini Flash" | "None";
  }> {
    const maxTokens = options?.maxTokens ?? (options?.preferBaseTier ? 3000 : 6000);
    const preferGemini = options?.preferBaseTier !== false;

    // 1. Prioritize Gemini Flash SSE (primary key first) by default
    if (preferGemini && this.hasAvailableGeminiKey()) {
      try {
        const full = await this.streamGemini(messages, onToken);
        if (full && full.length > 0) {
          return { success: true, fullText: full, provider: "Gemini Flash" };
        }
      } catch (err: any) {
        console.warn("[LlmRouter] Gemini stream failed, falling back to OpenRouter:", err.message);
      }
    }

    // 2. Fallback (or explicit primary when preferBaseTier === false): OpenRouter SSE
    if (this.openrouterKey) {
      try {
        const full = await this.streamOpenRouter(messages, onToken, maxTokens);
        if (full && full.length > 0) {
          return { success: true, fullText: full, provider: "DeepSeek V4.1 Flash (OpenRouter)" };
        }
      } catch (err: any) {
        console.warn("[LlmRouter] OpenRouter stream failed:", err.message);
      }
    }

    // 3. Fallback Gemini SSE only if not already tried above
    if (!preferGemini && this.hasAvailableGeminiKey()) {
      try {
        const full = await this.streamGemini(messages, onToken);
        if (full && full.length > 0) {
          return { success: true, fullText: full, provider: "Gemini Flash" };
        }
      } catch (err: any) {
        console.error("[LlmRouter] Gemini stream fallback failed:", err.message);
      }
    }

    return { success: false, fullText: "", provider: "None" };
  }

  private async callGeminiJson<T>(
    systemPrompt: string,
    userPrompt: string,
    maxTokens = 2400,
    timeoutMs = 5000,
    singleAttempt = false,
  ): Promise<T | null> {
    const keys = this.getAvailableGeminiKeys();
    const perKeyTimeout = keys.length > 1 ? Math.min(timeoutMs, 5000) : timeoutMs;
    for (const key of singleAttempt ? keys.slice(0, 1) : keys) {
      const outcome = await this.executeGeminiJsonRequest(
        key,
        systemPrompt,
        userPrompt,
        maxTokens,
        perKeyTimeout,
      );
      if (outcome.status === "success") {
        if (singleAttempt) this.draftOutageDelayMs = 10_000;
        return outcome.data as T;
      }
      if (outcome.status === "quota_exceeded") {
        this.geminiKeyCooldowns.set(key, Date.now() + 600_000);
        console.warn(
          `[LlmRouter] Gemini quota exceeded (429) for key ...${key.slice(-6)}, cooling down for 10m. Trying next key.`,
        );
        continue;
      }
      if (outcome.status === "service_unavailable") {
        // A transient model outage is shared by all keys. Only probe on a later pick.
        const delay = Math.max(
          singleAttempt ? this.draftOutageDelayMs : 120_000,
          outcome.retryAfterMs ?? 0,
        );
        if (singleAttempt) this.draftOutageDelayMs = Math.min(120_000, this.draftOutageDelayMs * 2);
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

  private async streamGemini(
    messages: { role: "system" | "user" | "assistant"; content: string }[],
    onToken: (token: string) => void,
  ): Promise<string> {
    const keys = this.getAvailableGeminiKeys();
    let lastError: Error | null = null;
    for (const key of keys) {
      try {
        const fullText = await this.executeStreamGemini(key, messages, onToken);
        if (fullText) return fullText;
      } catch (err: any) {
        lastError = err;
        if (err.message && err.message.includes("429")) {
          this.geminiKeyCooldowns.set(key, Date.now() + 60_000);
          console.warn(
            `[LlmRouter] Gemini stream quota exceeded (429) for key ...${key.slice(-6)}, cooling down for 60s. Trying next key.`,
          );
          continue;
        }
      }
    }
    throw lastError || new Error("Gemini stream failed with all available keys");
  }

  private executeStreamGemini(
    key: string,
    messages: { role: "system" | "user" | "assistant"; content: string }[],
    onToken: (token: string) => void,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      let combined = "";
      for (const m of messages) {
        if (m.role === "system") combined += `[INSTRUCTIONS]: ${m.content}\n\n`;
        else if (m.role === "user") combined += `[JOUEUR]: ${m.content}\n`;
        else combined += `[COACH]: ${m.content}\n`;
      }

      const payload = JSON.stringify({
        contents: [{ parts: [{ text: combined }] }],
        generationConfig: {
          temperature: 0.3,
          ...(supportsThinkingBudget(this.geminiModel)
            ? { thinkingConfig: { thinkingBudget: 0 } }
            : {}),
        },
      });

      const req = https.request(
        {
          hostname: "generativelanguage.googleapis.com",
          port: 443,
          path: `/v1beta/models/${this.geminiModel}:streamGenerateContent?alt=sse`,
          method: "POST",
          agent: httpsKeepAliveAgent,
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
            "Content-Length": Buffer.byteLength(payload),
          },
        },
        (res) => {
          if (res.statusCode !== 200) {
            reject(new Error(`Gemini stream HTTP ${res.statusCode}`));
            return;
          }

          let fullText = "";
          let sseBuffer = "";
          // A character may be split between two network chunks.
          const decoder = new StringDecoder("utf8");

          res.on("data", (chunk) => {
            sseBuffer += decoder.write(chunk);
            const lines = sseBuffer.split("\n");
            sseBuffer = lines.pop() || "";

            for (const line of lines) {
              if (line.startsWith("data: ")) {
                const jsonStr = line.slice(6).trim();
                if (jsonStr) {
                  try {
                    const parsed = JSON.parse(jsonStr);
                    const token = parsed.candidates?.[0]?.content?.parts?.[0]?.text || "";
                    if (token) {
                      fullText += token;
                      onToken(token);
                    }
                  } catch {}
                }
              }
            }
          });

          res.on("end", () => {
            resolve(fullText);
          });
        },
      );

      req.on("error", reject);
      req.setTimeout(15000, () => {
        req.destroy();
        reject(new Error("Gemini stream timeout"));
      });
      req.write(payload);
      req.end();
    });
  }

  private callOpenRouterJson<T>(
    systemPrompt: string,
    userPrompt: string,
    maxTokens = 2000,
    timeoutMs = 10000,
    draftPick = false,
  ): Promise<T | null> {
    return new Promise((resolve) => {
      const payload = JSON.stringify({
        model: draftPick ? DRAFT_FALLBACK_MODEL : this.openrouterModel,
        ...(draftPick ? { reasoning: { enabled: false } } : {}),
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
              console.warn(
                "[LlmRouter] OpenRouter HTTP error:",
                res.statusCode,
                body.slice(0, 300),
              );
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
    maxTokens = 6000,
  ): Promise<string | null> {
    return new Promise((resolve) => {
      const payload = JSON.stringify({
        model: this.openrouterModel,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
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
              resolve(null);
            }
          });
        },
      );

      req.on("error", () => {
        resolve(null);
      });
      req.setTimeout(25000, () => {
        req.destroy();
        resolve(null);
      });
      req.write(payload);
      req.end();
    });
  }

  private streamOpenRouter(
    messages: { role: "system" | "user" | "assistant"; content: string }[],
    onToken: (token: string) => void,
    maxTokens = 6000,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const payload = JSON.stringify({
        model: this.openrouterModel,
        stream: true,
        messages,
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
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.openrouterKey}`,
            "Content-Length": Buffer.byteLength(payload),
          },
        },
        (res) => {
          if (res.statusCode !== 200) {
            reject(new Error(`OpenRouter stream HTTP ${res.statusCode}`));
            return;
          }

          let fullText = "";
          let sseBuffer = "";
          // A character may be split between two network chunks.
          const decoder = new StringDecoder("utf8");

          res.on("data", (chunk) => {
            sseBuffer += decoder.write(chunk);
            const lines = sseBuffer.split("\n");
            sseBuffer = lines.pop() || "";

            for (const line of lines) {
              if (line.startsWith("data: ")) {
                const jsonStr = line.slice(6).trim();
                if (jsonStr === "[DONE]") continue;
                if (jsonStr) {
                  try {
                    const parsed = JSON.parse(jsonStr);
                    const token = parsed.choices?.[0]?.delta?.content || "";
                    if (token) {
                      fullText += token;
                      onToken(token);
                    }
                  } catch {}
                }
              }
            }
          });

          res.on("end", () => {
            resolve(fullText);
          });
        },
      );

      req.on("error", reject);
      req.setTimeout(15000, () => {
        req.destroy();
        reject(new Error("OpenRouter stream timeout"));
      });
      req.write(payload);
      req.end();
    });
  }

  public async callJevDecision(
    state: string,
    questions: Record<string, JevQuestion>,
    options?: { model?: string; timeoutMs?: number },
  ): Promise<LlmResponse<JevDecisionResponse>> {
    const key = this.jevKey || this.openrouterKey;
    if (!key) {
      return {
        success: false,
        content: null,
        provider: "None",
        error: "Aucune clé JEV ou OpenRouter configurée",
      };
    }

    const model = options?.model || this.jevModel;
    const timeoutMs = options?.timeoutMs ?? 10_000;

    return new Promise((resolve) => {
      const payload = JSON.stringify({
        model,
        state,
        questions,
      });

      let timer: NodeJS.Timeout | null = null;

      const req = https.request(
        {
          hostname: "openrouter.ai",
          port: 443,
          path: "/api/alpha/decisions",
          method: "POST",
          agent: httpsKeepAliveAgent,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
            "Content-Length": Buffer.byteLength(payload),
          },
        },
        (res) => {
          let body = "";
          const decoder = new StringDecoder("utf8");
          res.on("data", (c) => (body += decoder.write(c)));
          res.on("end", () => {
            if (timer) clearTimeout(timer);
            if (res.statusCode === 200) {
              try {
                const data = JSON.parse(body) as JevDecisionResponse;
                resolve({
                  success: true,
                  content: data,
                  provider: data.provider || "TypeSafe (Jev)",
                  model: data.model || model,
                });
              } catch (e: any) {
                resolve({
                  success: false,
                  content: null,
                  provider: "TypeSafe (Jev)",
                  error: `Jev response JSON parse error: ${e?.message ?? "unknown"}`,
                });
              }
            } else {
              resolve({
                success: false,
                content: null,
                provider: "TypeSafe (Jev)",
                error: `Jev API error HTTP ${String(res.statusCode)}: ${body.slice(0, 300)}`,
              });
            }
          });
        },
      );

      timer = setTimeout(() => {
        req.destroy();
        resolve({
          success: false,
          content: null,
          provider: "TypeSafe (Jev)",
          error: `Jev request timeout after ${String(timeoutMs)} ms`,
        });
      }, timeoutMs);

      req.on("error", (err) => {
        clearTimeout(timer);
        resolve({
          success: false,
          content: null,
          provider: "TypeSafe (Jev)",
          error: `Jev socket error: ${err.message}`,
        });
      });

      req.write(payload);
      req.end();
    });
  }
}
