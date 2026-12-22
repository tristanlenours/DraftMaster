import { upscaleProxy } from "./gemini-upscale.ts";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { replaceFile, withFileLock } from "../storage/atomic-file.ts";
import { isAllowedScryfallImageUrl } from "./print-selector.ts";
import {
  readJsonBody,
  sendJson,
  SCRYFALL_HEADERS,
  type ProxyRequest,
  type ProxyRoute,
} from "./http-common.ts";

const MANA_SYMBOL_CODE_PATTERN = /^[A-Z0-9]{1,10}$/u;
const PROXY_FONT_FILE_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}\.(woff2|woff|ttf|otf)$/u;
const FONT_CONTENT_TYPES: Readonly<Record<string, string>> = {
  woff2: "font/woff2",
  woff: "font/woff",
  ttf: "font/ttf",
  otf: "font/otf",
};

function inferImageExtension(url: string): string {
  const pathname = new URL(url).pathname.toLowerCase();
  if (pathname.endsWith(".png")) return ".png";
  if (pathname.endsWith(".webp")) return ".webp";
  return ".jpg";
}

function contentTypeForExtension(ext: string): string {
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

export function createUpscaleRoute(): ProxyRoute {
  let upscaleBusy = false;
  let nextUpscale = 0;

  return async function handleUpscale({
    request,
    response,
    dependencies,
    fetchImpl,
  }: ProxyRequest): Promise<void> {
    const key = dependencies.upscaleKey;
    if (
      request.method !== "POST" ||
      request.headers["content-type"] !== "application/json" ||
      request.headers["sec-fetch-site"] === "cross-site"
    ) {
      sendJson(response, 400, { ok: false });
    } else if (!key) {
      sendJson(response, 503, {
        ok: false,
        error:
          "IA désactivée. Vérifiez le mot de passe du site, PROXY_GEMINI_ENABLED et la clé Gemini côté serveur.",
      });
    } else if (upscaleBusy || Date.now() < nextUpscale) {
      sendJson(response, 429, {
        ok: false,
        error: "Une génération à la fois. Réessayez dans une minute.",
      });
    } else {
      upscaleBusy = true;
      try {
        const body = (await readJsonBody(request, 16 * 1024 * 1024)) as {
          image?: unknown;
        } | null;
        if (typeof body?.image !== "string" || !/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/u.test(body.image)) {
          sendJson(response, 400, { ok: false, error: "PNG attendu." });
        } else {
          nextUpscale = Date.now() + 60000;
          const image = await upscaleProxy(body.image, key, fetchImpl);
          sendJson(response, 200, { ok: true, image });
        }
      } catch {
        sendJson(response, 502, {
          ok: false,
          error: "Échec Gemini. Vérifiez la taille, le quota et l’accès à Gemini 3 Pro Image.",
        });
      } finally {
        upscaleBusy = false;
      }
    }
  };
}

export async function handleImage({
  request,
  response,
  parsedUrl,
  dependencies,
  fetchImpl,
}: ProxyRequest): Promise<void> {
  if (request.method !== "GET") {
    sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
    return;
  }

  const targetUrl = parsedUrl.searchParams.get("url")?.trim() ?? "";
  if (!isAllowedScryfallImageUrl(targetUrl)) {
    sendJson(response, 400, {
      ok: false,
      error: "URL d'image refusée : seules les images HTTPS officielles Scryfall sont autorisées.",
    });
    return;
  }

  const ext = inferImageExtension(targetUrl);
  const hash = createHash("sha256").update(targetUrl).digest("hex").slice(0, 32);
  const cachedFile = join(dependencies.imageCacheDir, `${hash}${ext}`);

  try {
    const bytes = await readFile(cachedFile);
    response.writeHead(200, {
      "Content-Type": contentTypeForExtension(ext),
      "Cache-Control": "public, max-age=604800, immutable",
      "Content-Length": bytes.byteLength,
    });
    response.end(bytes);
    return;
  } catch {
    // Cache miss: fetch from Scryfall CDN
  }

  try {
    const remote = await fetchImpl(targetUrl, {
      headers: {
        "User-Agent": SCRYFALL_HEADERS["User-Agent"],
        Accept: "image/png,image/jpeg,image/webp,*/*;q=0.8",
      },
    });
    if (!remote.ok) {
      sendJson(response, 502, {
        ok: false,
        error: `Scryfall CDN a répondu ${String(remote.status)}.`,
      });
      return;
    }
    const buffer = Buffer.from(await remote.arrayBuffer());
    await mkdir(dependencies.imageCacheDir, { recursive: true });
    await withFileLock(cachedFile, () => replaceFile(cachedFile, buffer));

    response.writeHead(200, {
      "Content-Type": contentTypeForExtension(ext),
      "Cache-Control": "public, max-age=604800, immutable",
      "Content-Length": buffer.byteLength,
    });
    response.end(buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur réseau.";
    sendJson(response, 502, {
      ok: false,
      error: `Téléchargement d'image impossible : ${message}`,
    });
  }
}

export async function handleSymbol({
  request,
  response,
  parsedUrl,
  dependencies,
  fetchImpl,
}: ProxyRequest): Promise<void> {
  const { pathname } = parsedUrl;
  if (request.method !== "GET") {
    sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
    return;
  }
  const fileName = pathname.slice("/api/proxy-scans/symbol/".length);
  const code = fileName.endsWith(".svg") ? fileName.slice(0, -4) : "";
  if (!MANA_SYMBOL_CODE_PATTERN.test(code)) {
    sendJson(response, 400, { ok: false, error: "Code de symbole de mana invalide." });
    return;
  }
  const svgHeaders = {
    "Content-Type": "image/svg+xml; charset=utf-8",
    "Cache-Control": "public, max-age=2592000, immutable",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    "X-Content-Type-Options": "nosniff",
  };
  const cachedSymbol = join(dependencies.imageCacheDir, "symbols", `${code}.svg`);
  try {
    const bytes = await readFile(cachedSymbol);
    response.writeHead(200, { ...svgHeaders, "Content-Length": bytes.byteLength });
    response.end(bytes);
    return;
  } catch {
    // Cache miss: fetch from Scryfall's symbol CDN.
  }
  try {
    const remote = await fetchImpl(`https://svgs.scryfall.io/card-symbols/${code}.svg`, {
      headers: { "User-Agent": SCRYFALL_HEADERS["User-Agent"], Accept: "image/svg+xml" },
    });
    if (!remote.ok) {
      sendJson(response, remote.status === 404 ? 404 : 502, {
        ok: false,
        error: `Symbole ${code} indisponible (${String(remote.status)}).`,
      });
      return;
    }
    const buffer = Buffer.from(await remote.arrayBuffer());
    if (!buffer.subarray(0, 512).toString("utf8").includes("<svg")) {
      sendJson(response, 502, { ok: false, error: "Réponse SVG invalide." });
      return;
    }
    await mkdir(join(dependencies.imageCacheDir, "symbols"), { recursive: true });
    await withFileLock(cachedSymbol, () => replaceFile(cachedSymbol, buffer));
    response.writeHead(200, { ...svgHeaders, "Content-Length": buffer.byteLength });
    response.end(buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur réseau.";
    sendJson(response, 502, { ok: false, error: `Symbole indisponible : ${message}` });
  }
}

export async function listFonts({ response, dependencies }: ProxyRequest): Promise<void> {
  let files: string[] = [];
  if (dependencies.fontsDir) {
    try {
      files = (await readdir(dependencies.fontsDir))
        .filter((name) => PROXY_FONT_FILE_PATTERN.test(name))
        .sort();
    } catch {
      files = [];
    }
  }
  sendJson(response, 200, { ok: true, files });
}

export async function serveFont({
  request,
  response,
  parsedUrl,
  dependencies,
}: ProxyRequest): Promise<void> {
  const { pathname } = parsedUrl;
  const fileName = pathname.slice("/api/proxy-scans/fonts/".length);
  const match = PROXY_FONT_FILE_PATTERN.exec(fileName);
  if (request.method !== "GET" || !match || !dependencies.fontsDir) {
    response.writeHead(404, { "Cache-Control": "no-store" });
    response.end();
    return;
  }
  try {
    const bytes = await readFile(join(dependencies.fontsDir, fileName));
    response.writeHead(200, {
      "Content-Type": FONT_CONTENT_TYPES[match[1] ?? ""] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=86400",
      "Content-Length": bytes.byteLength,
    });
    response.end(bytes);
  } catch {
    response.writeHead(404, { "Cache-Control": "no-store" });
    response.end();
  }
}
