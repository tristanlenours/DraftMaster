import type { IncomingMessage, ServerResponse } from "node:http";
import type { createWorkshopStore } from "../cube-workshop/store.ts";
import type { TranslationProviders } from "./translate.ts";
import type { ProxyCardFallbackInput } from "./types.ts";

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const MAX_OVERRIDE_BODY_BYTES = 128 * 1024;
export const SCRYFALL_HEADERS = {
  "User-Agent": "DraftMaster/1.0 (proxy-scans-studio; github.com/tristanlenours/DraftMaster)",
  Accept: "application/json",
};

export interface ProxyScansHttpDependencies {
  readonly workshop?: ReturnType<typeof createWorkshopStore>;
  readonly allowChanges?: boolean;
  readonly translation?: TranslationProviders | undefined;
  readonly upscaleKey?: string | undefined;
  readonly catalogPath: string;
  readonly imageCacheDir: string;
  /**
   * Optional folder of user-supplied card fonts (e.g. `beleren-bold.woff2`,
   * `mplantin.woff2`). Files are never committed; missing files simply 404 and
   * the renderer falls back to the bundled open fonts.
   */
  readonly fontsDir?: string;
  readonly resolveCardFallback?: (
    oracleId: string | null,
    name: string | null,
  ) => Promise<ProxyCardFallbackInput | null>;
  readonly fetchImpl?: typeof fetch;
}

export interface ProxyRequest {
  readonly request: IncomingMessage;
  readonly response: ServerResponse;
  readonly parsedUrl: URL;
  readonly dependencies: Readonly<ProxyScansHttpDependencies>;
  readonly fetchImpl: typeof fetch;
}

export type ProxyRoute = (context: ProxyRequest) => Promise<void>;

export function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
}

export async function readJsonBody(
  request: IncomingMessage,
  limit = MAX_OVERRIDE_BODY_BYTES,
): Promise<unknown> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > limit) {
      throw new Error("Requête trop volumineuse.");
    }
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}
