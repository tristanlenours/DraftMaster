import * as https from "node:https";
import { StringDecoder } from "node:string_decoder";

export type OpenRouterVisionOutcome =
  { readonly ok: true; readonly data: unknown } | { readonly ok: false };

/** Small I/O boundary: never return upstream bodies or credential-bearing errors. */
export function callOpenRouterVision(input: {
  readonly key: string;
  readonly model: string;
  readonly images: readonly string[];
  readonly mimeType: string;
  readonly prompt: string;
}): Promise<OpenRouterVisionOutcome> {
  return new Promise((settle) => {
    const resolve = (outcome: OpenRouterVisionOutcome) => {
      clearTimeout(deadline);
      settle(outcome);
    };
    const payload = JSON.stringify({
      model: input.model,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: input.prompt },
            ...input.images.map((image) => ({
              type: "image_url",
              image_url: { url: `data:${input.mimeType || "image/jpeg"};base64,${image}` },
            })),
          ],
        },
      ],
      response_format: { type: "json_object" },
      reasoning: { enabled: false },
      temperature: 0.1,
      max_tokens: input.images.length > 1 ? 4500 : 3000,
    });
    const request = https.request(
      {
        hostname: "openrouter.ai",
        port: 443,
        path: "/api/v1/chat/completions",
        method: "POST",
        headers: {
          Authorization: `Bearer ${input.key}`,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        },
      },
      (response) => {
        let body = "";
        const decoder = new StringDecoder("utf8");
        response.on("error", () => {
          resolve({ ok: false });
        });
        response.on("aborted", () => {
          resolve({ ok: false });
        });
        response.on("data", (chunk: Buffer | string) => {
          body += decoder.write(chunk);
          if (body.length > 1_000_000) {
            resolve({ ok: false });
            request.destroy();
          }
        });
        response.on("end", () => {
          if (response.statusCode !== 200) {
            resolve({ ok: false });
            return;
          }
          try {
            const parsed = JSON.parse(body) as {
              readonly choices?: readonly { readonly message?: { readonly content?: unknown } }[];
            } | null;
            const content = parsed?.choices?.[0]?.message?.content;
            if (typeof content !== "string" || !content.trim()) {
              resolve({ ok: false });
              return;
            }
            const data: unknown = JSON.parse(
              content
                .trim()
                .replace(/^```(?:json)?\s*/i, "")
                .replace(/\s*```$/, ""),
            );
            resolve({ ok: true, data });
          } catch {
            resolve({ ok: false });
          }
        });
      },
    );
    request.on("error", () => {
      resolve({ ok: false });
    });
    // A total deadline also covers DNS/connect stalls and slow response streams.
    const deadline = setTimeout(() => {
      resolve({ ok: false });
      request.destroy();
    }, 65_000);
    request.on("close", () => {
      resolve({ ok: false });
    });
    request.setTimeout(65_000, () => {
      resolve({ ok: false });
      request.destroy();
    });
    request.write(payload);
    request.end();
  });
}
