import { artActivity } from "./art-activity.ts";
import { linkedTokens } from "./tokens.ts";
import { projects } from "./projects.ts";
import { communityCard } from "./community.ts";
import { Conflict, type createWorkshopStore } from "../cube-workshop/store.ts";
import { exportCsv, importCsv, fromPrint } from "../cube-workshop/cubecobra.ts";
import { InvalidChange, type WorkshopCard, type Change } from "../cube-workshop/workshop.ts";
import { translateCard } from "./translate.ts";
import { upscaleProxy } from "./gemini-upscale.ts";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";

import { cardNameToSlug } from "../cards/types.ts";
import {
  MPC_AUTOFILL_ORIGIN,
  buildMpcImageUrl,
  buildMpcSearchBody,
  isLocalMpcImagePath,
  isValidMpcIdentifier,
  normalizeMpcCards,
  normalizeMpcQuery,
  readMpcSearchIdentifiers,
  type MpcCandidate,
} from "./mpc-autofill.ts";
import { isAllowedScryfallImageUrl, selectBestProxyVariants } from "./print-selector.ts";
import type {
  ProxyCardFallbackInput,
  ProxyCardFrenchData,
  ProxyScanEntry,
  ProxyScansCatalog,
  ProxyScanVariant,
  ScryfallPrint,
} from "./types.ts";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const PRINTS_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_OVERRIDE_BODY_BYTES = 128 * 1024;
const SCRYFALL_HEADERS = {
  "User-Agent": "DraftMaster/1.0 (proxy-scans-studio; github.com/tristanlenours/DraftMaster)",
  Accept: "application/json",
};

const MPC_SOURCES_TTL_MS = 24 * 60 * 60 * 1000;
const MPC_SEARCH_TTL_MS = 60 * 60 * 1000;
const MPC_SEARCH_CACHE_LIMIT = 300;
const MPC_MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const MPC_HEADERS = {
  "User-Agent": "DraftMaster/1.0 (proxy-scans-studio; github.com/tristanlenours/DraftMaster)",
  Accept: "application/json",
  "Content-Type": "application/json",
};
const MANA_SYMBOL_CODE_PATTERN = /^[A-Z0-9]{1,10}$/u;
const PROXY_FONT_FILE_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}\.(woff2|woff|ttf|otf)$/u;
const FONT_CONTENT_TYPES: Readonly<Record<string, string>> = {
  woff2: "font/woff2",
  woff: "font/woff",
  ttf: "font/ttf",
  otf: "font/otf",
};

export interface ProxyScansHttpDependencies {
  readonly workshop?: ReturnType<typeof createWorkshopStore>;
  readonly allowChanges?: boolean;
  readonly translationKey?: string | undefined;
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

interface ScryfallSearchResponse {
  readonly data?: readonly ScryfallPrint[];
  readonly has_more?: boolean;
  readonly next_page?: string;
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(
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

function emptyCatalog(): ProxyScansCatalog {
  return {
    schemaVersion: 1,
    generatedAt: new Date(0).toISOString(),
    cardCount: 0,
    entries: {},
  };
}

function isValidVariant(value: unknown): value is ProxyScanVariant {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ProxyScanVariant>;
  return (
    typeof candidate.scryfallId === "string" &&
    candidate.scryfallId.length > 0 &&
    typeof candidate.pngUrl === "string" &&
    (isAllowedScryfallImageUrl(candidate.pngUrl) || isLocalMpcImagePath(candidate.pngUrl)) &&
    typeof candidate.largeUrl === "string" &&
    (isAllowedScryfallImageUrl(candidate.largeUrl) || isLocalMpcImagePath(candidate.largeUrl)) &&
    typeof candidate.lang === "string" &&
    typeof candidate.setCode === "string"
  );
}

function isValidFrenchPatch(value: unknown): value is Partial<ProxyCardFrenchData> {
  if (!value || typeof value !== "object") return false;
  const patch = value as Record<string, unknown>;
  for (const key of [
    "name",
    "typeLine",
    "rulesText",
    "flavorText",
    "backFaceName",
    "backFaceTypeLine",
    "backFaceRulesText",
  ]) {
    if (key in patch && patch[key] !== undefined && typeof patch[key] !== "string") {
      return false;
    }
  }
  return true;
}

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

async function fetchAllScryfallPrints(
  query: string,
  fetchImpl: typeof fetch,
): Promise<readonly ScryfallPrint[]> {
  const collected: ScryfallPrint[] = [];
  let nextUrl: string | undefined =
    `https://api.scryfall.com/cards/search?q=${encodeURIComponent(query)}&unique=prints&include_multilingual=true&include_extras=true`;
  let pageCount = 0;

  while (nextUrl && pageCount < 4) {
    pageCount += 1;
    const res = await fetchImpl(nextUrl, { headers: SCRYFALL_HEADERS });
    if (res.status === 404) {
      break;
    }
    if (!res.ok) {
      throw new Error(`Scryfall a répondu ${String(res.status)}`);
    }
    const payload = (await res.json()) as ScryfallSearchResponse;
    if (payload.data) {
      collected.push(...payload.data);
    }
    nextUrl = payload.has_more && payload.next_page ? payload.next_page : undefined;
  }

  return collected;
}

export function createProxyScansHttpHandler(dependencies: Readonly<ProxyScansHttpDependencies>) {
  let translationBusy = false;
  async function resolveWorkshopCard(
    id: string,
    printId: string,
    physical = false,
  ): Promise<WorkshopCard> {
    if (!UUID_PATTERN.test(id)) throw new InvalidChange("Identité de carte invalide.");
    const local = await dependencies.resolveCardFallback?.(id, null);
    if (physical && UUID_PATTERN.test(printId)) {
      const response = await fetchImpl("https://api.scryfall.com/cards/" + printId, {
        headers: SCRYFALL_HEADERS,
        signal: AbortSignal.timeout(12000),
      }).catch(() => null);
      if (response?.ok) {
        const card = fromPrint((await response.json()) as ScryfallPrint);
        if (card.oracleId !== id || card.scryfallId !== printId)
          throw new InvalidChange("Édition incompatible.");
        return card;
      }
      if (!local) throw new InvalidChange("Impression Scryfall introuvable.");
      // Offline swaps retain the catalog identity. The guild must pick an edition before export.
    }
    if (local)
      return {
        oracleId: id,
        name: local.name,
        typeLine: local.typeLine,
        oracleText: local.oracleText,
      };
    if (!UUID_PATTERN.test(printId))
      throw new InvalidChange("Recherchez cette carte sur Scryfall.");
    const result = await fetchImpl("https://api.scryfall.com/cards/" + printId, {
      headers: SCRYFALL_HEADERS,
      signal: AbortSignal.timeout(12000),
    });
    if (!result.ok) throw new InvalidChange("Carte Scryfall introuvable.");
    const print = (await result.json()) as ScryfallPrint;
    if (print.oracle_id !== id) throw new InvalidChange("Édition incompatible.");
    const face = print.card_faces?.[0] ?? print;
    return {
      oracleId: id,
      name: print.name,
      scryfallId: print.id,
      imageUrl: face.image_uris?.png ?? "",
      typeLine: face.type_line ?? "",
      oracleText: face.oracle_text ?? "",
      manaCost: face.mana_cost ?? "",
    };
  }
  let upscaleBusy = false;
  let nextUpscale = 0;
  const activity =
    dependencies.workshop && dependencies.allowChanges
      ? artActivity(dependencies.workshop.directory)
      : null;
  const fetchImpl = dependencies.fetchImpl ?? fetch;

  let cachedCatalog: { readonly mtimeMs: number; readonly data: ProxyScansCatalog } | null = null;
  let mpcSources: { readonly fetchedAt: number; readonly pks: readonly number[] } | null = null;
  const mpcSearchCache = new Map<
    string,
    { readonly fetchedAt: number; readonly candidates: readonly MpcCandidate[] }
  >();

  async function loadMpcSourcePks(): Promise<readonly number[]> {
    if (mpcSources && Date.now() - mpcSources.fetchedAt < MPC_SOURCES_TTL_MS) {
      return mpcSources.pks;
    }
    const res = await fetchImpl(`${MPC_AUTOFILL_ORIGIN}/2/sources/`, {
      headers: { "User-Agent": MPC_HEADERS["User-Agent"], Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`MPC Autofill a répondu ${String(res.status)} (sources)`);
    const payload = (await res.json()) as { results?: Record<string, { pk?: unknown }> };
    const pks = Object.values(payload.results ?? {})
      .map((source) => Number(source.pk))
      .filter((pk) => Number.isInteger(pk) && pk > 0);
    if (pks.length === 0) throw new Error("MPC Autofill n'a renvoyé aucune source.");
    mpcSources = { fetchedAt: Date.now(), pks };
    return pks;
  }

  async function searchMpc(
    query: string,
    language: string | null,
  ): Promise<readonly MpcCandidate[]> {
    const cacheKey = `${language ?? "*"}|${query}`;
    const cached = mpcSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < MPC_SEARCH_TTL_MS) return cached.candidates;

    const pks = await loadMpcSourcePks();
    const searchRes = await fetchImpl(`${MPC_AUTOFILL_ORIGIN}/2/editorSearch/`, {
      method: "POST",
      headers: MPC_HEADERS,
      body: JSON.stringify(buildMpcSearchBody(query, pks, language ? [language] : [])),
    });
    if (!searchRes.ok) throw new Error(`MPC Autofill a répondu ${String(searchRes.status)}`);
    const ids = readMpcSearchIdentifiers(await searchRes.json(), query);

    let candidates: readonly MpcCandidate[] = [];
    if (ids.length > 0) {
      const cardsRes = await fetchImpl(`${MPC_AUTOFILL_ORIGIN}/2/cards/`, {
        method: "POST",
        headers: MPC_HEADERS,
        body: JSON.stringify({ cardIdentifiers: ids }),
      });
      if (!cardsRes.ok)
        throw new Error(`MPC Autofill a répondu ${String(cardsRes.status)} (cartes)`);
      candidates = normalizeMpcCards(await cardsRes.json(), ids);
    }

    if (mpcSearchCache.size >= MPC_SEARCH_CACHE_LIMIT) {
      const oldest = mpcSearchCache.keys().next().value;
      if (oldest !== undefined) mpcSearchCache.delete(oldest);
    }
    mpcSearchCache.set(cacheKey, { fetchedAt: Date.now(), candidates });
    return candidates;
  }

  const printsCache = new Map<
    string,
    { readonly fetchedAt: number; readonly result: ReturnType<typeof selectBestProxyVariants> }
  >();

  async function loadCatalog(): Promise<ProxyScansCatalog> {
    try {
      const fileStat = await stat(dependencies.catalogPath);
      if (cachedCatalog?.mtimeMs === fileStat.mtimeMs) {
        return cachedCatalog.data;
      }
      const parsed = JSON.parse(
        await readFile(dependencies.catalogPath, "utf8"),
      ) as ProxyScansCatalog;
      cachedCatalog = { mtimeMs: fileStat.mtimeMs, data: parsed };
      return parsed;
    } catch {
      return emptyCatalog();
    }
  }

  async function saveCatalog(catalog: ProxyScansCatalog): Promise<void> {
    const tmpPath = `${dependencies.catalogPath}.${String(process.pid)}.tmp`;
    await writeFile(tmpPath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
    await rename(tmpPath, dependencies.catalogPath);
    const fileStat = await stat(dependencies.catalogPath);
    cachedCatalog = { mtimeMs: fileStat.mtimeMs, data: catalog };
  }

  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    const rawUrl = request.url ?? "/";
    const parsedUrl = new URL(rawUrl, "http://draftmaster.local");
    const pathname = parsedUrl.pathname;

    if (!pathname.startsWith("/api/proxy-scans/")) {
      return false;
    }

    if (pathname === "/api/proxy-scans/art") {
      if (!activity) {
        sendJson(response, 403, { ok: false, error: "Guilde indisponible." });
        return true;
      }
      try {
        if (request.method === "GET") {
          const stats = await activity.stats(
            parsedUrl.searchParams.get("oracleId"),
            request.headers["x-gallery-member"],
          );
          sendJson(response, 200, { ok: true, ...stats });
        } else if (
          request.method === "POST" &&
          request.headers["content-type"] === "application/json" &&
          request.headers["sec-fetch-site"] !== "cross-site"
        ) {
          await activity.update(await readJsonBody(request, 256 * 1024));
          sendJson(response, 200, { ok: true });
        } else sendJson(response, 405, { ok: false, error: "Requête invalide." });
      } catch (error) {
        sendJson(response, error instanceof InvalidChange ? 400 : 500, {
          ok: false,
          error: error instanceof InvalidChange ? error.message : "Activité indisponible.",
        });
      }
      return true;
    }
    if (pathname === "/api/proxy-scans/projects") {
      if (!dependencies.allowChanges || !dependencies.workshop) {
        sendJson(response, 403, { ok: false, error: "Connexion à la guilde requise." });
        return true;
      }
      try {
        const post =
          request.method === "POST" &&
          request.headers["content-type"] === "application/json" &&
          request.headers["sec-fetch-site"] !== "cross-site";
        if (!post && request.method !== "GET") throw new InvalidChange("Requête invalide.");
        const result = await projects(
          dependencies.workshop.directory,
          parsedUrl.searchParams,
          post ? await readJsonBody(request, 48 * 1024 * 1024) : undefined,
        );
        if (Buffer.isBuffer(result)) {
          response.writeHead(200, {
            "Content-Type": "image/png",
            "Cache-Control": "private, max-age=86400",
            "X-Content-Type-Options": "nosniff",
          });
          response.end(result);
        } else sendJson(response, 200, result);
      } catch (error) {
        sendJson(response, error instanceof InvalidChange ? 400 : 500, {
          ok: false,
          error:
            error instanceof InvalidChange
              ? error.message
              : "Projet indisponible ou trop volumineux.",
        });
      }
      return true;
    }
    if (pathname === "/api/proxy-scans/library") {
      if (!dependencies.allowChanges || !dependencies.workshop) {
        sendJson(response, 403, { ok: false, error: "Connexion à la guilde requise." });
        return true;
      }
      try {
        const entry = communityCard(
          dependencies.workshop.directory,
          parsedUrl.searchParams.get("oracleId") ?? "",
        );
        const id = parsedUrl.searchParams.get("image");
        if (request.method === "GET" && id) {
          const bytes = await entry.image(id);
          response.writeHead(200, {
            "Content-Type": "image/png",
            "Cache-Control": "private, max-age=86400",
            "X-Content-Type-Options": "nosniff",
          });
          response.end(bytes);
        } else if (request.method === "GET")
          sendJson(response, 200, { ok: true, records: await entry.list() });
        else if (
          request.method === "POST" &&
          request.headers["content-type"] === "application/json" &&
          request.headers["sec-fetch-site"] !== "cross-site"
        ) {
          const input = (await readJsonBody(request, 48 * 1024 * 1024)) as Record<string, unknown>;
          sendJson(response, 200, { ok: true, record: await entry.save(input) });
        } else sendJson(response, 405, { ok: false, error: "Requête invalide." });
      } catch (error) {
        sendJson(response, error instanceof InvalidChange ? 400 : 500, {
          ok: false,
          error:
            error instanceof InvalidChange
              ? error.message
              : "Bibliothèque indisponible. Vérifiez le PNG et le stockage.",
        });
      }
      return true;
    }

    if (pathname === "/api/proxy-scans/workshop" || pathname === "/api/proxy-scans/translate") {
      const cube = parsedUrl.searchParams.get("cube") ?? "";
      const translate = pathname.endsWith("/translate");
      const store = dependencies.workshop;
      try {
        if (
          !translate &&
          (!store ||
            ![
              "titou_tribal",
              "titou_arena_peasant_plus",
              "cedric_cube",
              "nico_candyshop",
              "hugues_pauper",
            ].includes(cube))
        )
          throw new InvalidChange("Cube inconnu.");
        if (!translate && store && request.method === "GET") {
          if (parsedUrl.searchParams.get("format") === "csv") {
            const list = await store.load(cube);
            const csv = exportCsv(list.cards);
            response.writeHead(200, {
              "Content-Type": "text/csv; charset=utf-8",
              "Cache-Control": "no-store",
              "Content-Disposition":
                'attachment; filename="' + cube + "-v" + String(list.revision) + '.csv"',
            });
            response.end(csv);
            return true;
          }
          sendJson(response, 200, {
            ok: true,
            editable: !!dependencies.allowChanges,
            list: await store.describe(cube, await store.load(cube)),
          });
          return true;
        }
        if (
          !dependencies.allowChanges ||
          request.method !== "POST" ||
          request.headers["content-type"] !== "application/json" ||
          request.headers["sec-fetch-site"] === "cross-site"
        ) {
          sendJson(response, 403, { ok: false, error: "Connexion à la guilde requise." });
          return true;
        }
        const body = (await readJsonBody(request, translate ? 4096 : 2 * 1024 * 1024)) as Record<
          string,
          unknown
        > | null;
        if (!body) throw new InvalidChange("Commande invalide.");
        const id = typeof body.oracleId === "string" ? body.oracleId : "";
        const printId = typeof body.scryfallId === "string" ? body.scryfallId : "";
        if (translate) {
          const key = dependencies.translationKey;
          if (!key) {
            sendJson(response, 503, {
              ok: false,
              error: "Traduction Gemini désactivée sur le serveur.",
            });
            return true;
          }
          if (translationBusy) {
            sendJson(response, 429, {
              ok: false,
              error: "Traduction en cours. Réessayez dans quelques secondes.",
            });
            return true;
          }
          translationBusy = true;
          try {
            const card = await resolveWorkshopCard(id, printId);
            const source = {
              name: card.name,
              typeLine: card.typeLine ?? "",
              oracleText: card.oracleText ?? "",
            };
            const french = await translateCard(source, key, fetchImpl);
            sendJson(response, 200, { ok: true, french, source });
          } finally {
            translationBusy = false;
          }
          return true;
        }
        if (!store || typeof body.base !== "string" || typeof body.revision !== "number")
          throw new InvalidChange("Révision manquante.");
        let change: Change;
        if (
          (body.action === "preview" || body.action === "import") &&
          typeof body.csv === "string"
        ) {
          const current = await store.load(cube);
          if (current.revision !== body.revision || current.base !== body.base)
            throw new Conflict("La liste a changé. Vérifiez à nouveau le fichier.");
          const result = await importCsv(body.csv, current.cards, fetchImpl);
          if (body.action === "preview") {
            sendJson(response, 200, {
              ok: true,
              count: result.cards.length,
              skipped: result.skipped,
            });
            return true;
          }
          change = { action: "import", cards: result.cards };
        } else if (body.action === "remove" && typeof body.slot === "number")
          change = { action: "remove", slot: body.slot };
        else if (body.action === "dismiss" || body.action === "withdraw") {
          const current = await store.load(cube);
          const source = body.action === "dismiss" ? await store.suggestions(cube) : current.maybes;
          const card = source.find((item) => item.oracleId === id);
          if (!card) throw new InvalidChange("Suggestion absente.");
          change = { action: body.action, card };
        } else if (
          body.action === "add" ||
          body.action === "edition" ||
          body.action === "maybe-edition" ||
          body.action === "maybe-add"
        ) {
          if (!UUID_PATTERN.test(printId) || !UUID_PATTERN.test(id))
            throw new InvalidChange("Édition manquante.");
          const current = await store.load(cube);
          let card = current.cards.find((c) => c.scryfallId === printId && c.setCode);
          card ??= await resolveWorkshopCard(id, printId, true);
          if (card.oracleId !== id || card.scryfallId !== printId)
            throw new InvalidChange("Édition incompatible.");
          if (body.action === "maybe-edition") {
            if (
              !current.maybes.some((item) => item.oracleId === id) &&
              !(await store.suggestions(cube)).some((item) => item.oracleId === id)
            )
              throw new InvalidChange("Suggestion absente.");
            change = { action: "maybe-edition", card };
          } else if (body.action === "maybe-add") change = { action: "suggest", card };
          else if (body.action === "add") change = { action: "add", card };
          else if (typeof body.slot === "number")
            change = { action: "edition", card, slot: body.slot };
          else throw new InvalidChange("Exemplaire manquant.");
        } else if (body.action === "undo") change = { action: "undo" };
        else if (
          body.action === "review" &&
          typeof body.exchange === "number" &&
          typeof body.author === "string" &&
          typeof body.comment === "string" &&
          (body.verdict === "keep" || body.verdict === "retry" || body.verdict === "cut")
        )
          change = {
            action: "review",
            exchange: body.exchange,
            author: body.author,
            comment: body.comment,
            verdict: body.verdict,
          };
        else if (body.action === "swap" && typeof body.slot === "number")
          change = {
            action: "swap",
            card: await resolveWorkshopCard(id, printId, true),
            slot: body.slot,
          };
        else if (body.action === "suggest")
          change = { action: body.action, card: await resolveWorkshopCard(id, printId) };
        else throw new InvalidChange("Commande inconnue.");
        sendJson(response, 200, {
          ok: true,
          editable: true,
          list: await store.describe(
            cube,
            await store.save(cube, body.base, body.revision, change),
          ),
        });
      } catch (error) {
        if (error instanceof InvalidChange || error instanceof Conflict)
          sendJson(response, error instanceof Conflict ? 409 : 400, {
            ok: false,
            error: error.message,
          });
        else
          sendJson(response, translate ? 502 : 500, {
            ok: false,
            error: translate
              ? "Traduction indisponible ou incohérente. Texte inchangé."
              : "Liste indisponible. Actualisez avant de réessayer.",
          });
      }
      return true;
    }

    if (pathname === "/api/proxy-scans/upscale") {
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
          if (
            typeof body?.image !== "string" ||
            !/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/u.test(body.image)
          ) {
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
      return true;
    }

    if (pathname === "/api/proxy-scans/tokens") {
      try {
        if (request.method !== "POST" || request.headers["content-type"] !== "application/json")
          throw new InvalidChange("Liste attendue.");
        sendJson(
          response,
          200,
          await linkedTokens(await readJsonBody(request, 65536), fetchImpl, SCRYFALL_HEADERS),
        );
      } catch (error) {
        sendJson(response, error instanceof InvalidChange ? 400 : 502, {
          ok: false,
          error: error instanceof InvalidChange ? error.message : "Jetons Scryfall indisponibles.",
        });
      }
      return true;
    }
    if (pathname === "/api/proxy-scans/lookup") {
      const name = parsedUrl.searchParams.get("name")?.trim() ?? "";
      if (request.method !== "GET" || name.length < 2 || name.length > 150) {
        sendJson(response, 400, { ok: false, error: "Nom attendu (2 à 150 caractères)." });
        return true;
      }
      try {
        const res = await fetchImpl(
          "https://api.scryfall.com/cards/named?fuzzy=" + encodeURIComponent(name),
          { headers: SCRYFALL_HEADERS },
        );
        if (res.status === 404) {
          sendJson(response, 404, {
            ok: false,
            error: "Nom inconnu ou ambigu. Précisez le nom anglais.",
          });
          return true;
        }
        if (!res.ok) throw new Error();
        const print = (await res.json()) as ScryfallPrint & { colors?: string[]; cmc?: number };
        const face = print.card_faces?.[0] ?? print;
        if (!print.oracle_id || !UUID_PATTERN.test(print.oracle_id)) throw new Error();
        sendJson(response, 200, {
          ok: true,
          card: {
            oracleId: print.oracle_id,
            slug: cardNameToSlug(print.name),
            name: print.name,
            scryfallId: print.id,
            setCode: print.set,
            collectorNumber: print.collector_number,
            lang: print.lang,
            doubleFaced: !!print.card_faces?.[1]?.image_uris,
            imageUrl: face.image_uris?.png ?? face.image_uris?.large,
            colors: print.colors ?? print.card_faces?.[0]?.colors ?? [],
            cmc: print.cmc,
            typeLine: face.type_line,
            manaCost: face.mana_cost,
            oracleText: face.oracle_text,
            power: face.power,
            toughness: face.toughness,
            loyalty: face.loyalty,
            presentInCubes: [],
          },
        });
      } catch {
        sendJson(response, 502, { ok: false, error: "Recherche Scryfall indisponible." });
      }
      return true;
    }

    // 1. GET /api/proxy-scans/catalog
    if (pathname === "/api/proxy-scans/catalog") {
      if (request.method !== "GET") {
        sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
        return true;
      }
      const catalog = await loadCatalog();
      sendJson(response, 200, { ok: true, catalog });
      return true;
    }

    // 2. GET /api/proxy-scans/prints?oracleId=<uuid>&name=<cardName>
    if (pathname === "/api/proxy-scans/prints") {
      if (request.method !== "GET") {
        sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
        return true;
      }

      const oracleIdParam = parsedUrl.searchParams.get("oracleId")?.trim() ?? "";
      const nameParam = parsedUrl.searchParams.get("name")?.trim() ?? "";
      const forceRefresh = parsedUrl.searchParams.get("refresh") === "1";

      const oracleId = UUID_PATTERN.test(oracleIdParam) ? oracleIdParam : null;
      if (!oracleId && !nameParam) {
        sendJson(response, 400, {
          ok: false,
          error: "Fournissez oracleId ou name pour rechercher les impressions.",
        });
        return true;
      }

      const fallbackFromCatalog = dependencies.resolveCardFallback
        ? await dependencies.resolveCardFallback(oracleId, nameParam || null)
        : null;

      const resolvedName = fallbackFromCatalog?.name ?? nameParam;
      const resolvedOracleId = fallbackFromCatalog?.oracleId ?? oracleId ?? "";
      const editions = parsedUrl.searchParams.get("editions") === "1";
      const cacheKey =
        (resolvedOracleId || resolvedName.toLowerCase()) + (editions ? ":editions" : "");
      const existingCached = printsCache.get(cacheKey);
      if (
        !forceRefresh &&
        existingCached &&
        Date.now() - existingCached.fetchedAt < PRINTS_CACHE_TTL_MS
      ) {
        sendJson(response, 200, { ok: true, ...existingCached.result, cached: true });
        return true;
      }

      const query = resolvedOracleId
        ? `oracleid:${resolvedOracleId} (lang:en OR lang:fr)`
        : `!"${resolvedName.split(" // ")[0]?.trim() ?? resolvedName}" (lang:en OR lang:fr)`;

      const fallbackInput: ProxyCardFallbackInput = fallbackFromCatalog ?? {
        oracleId: resolvedOracleId,
        slug: cardNameToSlug(resolvedName),
        name: resolvedName,
        typeLine: "",
        oracleText: "",
      };

      try {
        const prints = await fetchAllScryfallPrints(query, fetchImpl);
        const first = prints.find((p) => p.lang === "en") ?? prints[0];
        const selection = {
          ...selectBestProxyVariants(
            prints,
            fallbackFromCatalog || !first
              ? fallbackInput
              : {
                  ...fallbackInput,
                  name: first.name,
                  typeLine: first.type_line ?? "",
                  oracleText: first.oracle_text ?? "",
                },
          ),
          ...(editions
            ? {
                editions: prints
                  .filter(
                    (p) =>
                      p.oracle_id === resolvedOracleId &&
                      (p.image_uris ?? p.card_faces?.[0]?.image_uris),
                  )
                  .map((p) => ({
                    scryfallId: p.id,
                    lang: p.lang,
                    setCode: p.set,
                    collectorNumber: p.collector_number,
                    rarity: p.rarity,
                    doubleFaced: !!p.card_faces?.[1]?.image_uris,
                  })),
              }
            : {}),
        };
        printsCache.set(cacheKey, { fetchedAt: Date.now(), result: selection });
        sendJson(response, 200, { ok: true, ...selection, cached: false });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erreur Scryfall inconnue.";
        sendJson(response, 502, {
          ok: false,
          error: `Impossible de récupérer les prints Scryfall : ${message}`,
        });
      }
      return true;
    }

    // 3. GET /api/proxy-scans/image?url=<encodedScryfallUrl>
    if (pathname === "/api/proxy-scans/image") {
      if (request.method !== "GET") {
        sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
        return true;
      }

      const targetUrl = parsedUrl.searchParams.get("url")?.trim() ?? "";
      if (!isAllowedScryfallImageUrl(targetUrl)) {
        sendJson(response, 400, {
          ok: false,
          error:
            "URL d'image refusée : seules les images HTTPS officielles Scryfall sont autorisées.",
        });
        return true;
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
        return true;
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
          return true;
        }
        const buffer = Buffer.from(await remote.arrayBuffer());
        await mkdir(dependencies.imageCacheDir, { recursive: true });
        const tmpFile = `${cachedFile}.${String(process.pid)}.tmp`;
        await writeFile(tmpFile, buffer);
        await rename(tmpFile, cachedFile);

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
      return true;
    }

    // 3b. GET /api/proxy-scans/symbol/<CODE>.svg — Scryfall vector mana symbols, cached on disk.
    if (pathname.startsWith("/api/proxy-scans/symbol/")) {
      if (request.method !== "GET") {
        sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
        return true;
      }
      const fileName = pathname.slice("/api/proxy-scans/symbol/".length);
      const code = fileName.endsWith(".svg") ? fileName.slice(0, -4) : "";
      if (!MANA_SYMBOL_CODE_PATTERN.test(code)) {
        sendJson(response, 400, { ok: false, error: "Code de symbole de mana invalide." });
        return true;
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
        return true;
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
          return true;
        }
        const buffer = Buffer.from(await remote.arrayBuffer());
        if (!buffer.subarray(0, 512).toString("utf8").includes("<svg")) {
          sendJson(response, 502, { ok: false, error: "Réponse SVG invalide." });
          return true;
        }
        await mkdir(join(dependencies.imageCacheDir, "symbols"), { recursive: true });
        const tmpSymbol = `${cachedSymbol}.${String(process.pid)}.tmp`;
        await writeFile(tmpSymbol, buffer);
        await rename(tmpSymbol, cachedSymbol);
        response.writeHead(200, { ...svgHeaders, "Content-Length": buffer.byteLength });
        response.end(buffer);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erreur réseau.";
        sendJson(response, 502, { ok: false, error: `Symbole indisponible : ${message}` });
      }
      return true;
    }

    // 3c. GET /api/proxy-scans/fonts — lists the optional user-supplied card fonts.
    if (pathname === "/api/proxy-scans/fonts") {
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
      return true;
    }

    // 3d. GET /api/proxy-scans/fonts/<file> — serves one optional card font file.
    if (pathname.startsWith("/api/proxy-scans/fonts/")) {
      const fileName = pathname.slice("/api/proxy-scans/fonts/".length);
      const match = PROXY_FONT_FILE_PATTERN.exec(fileName);
      if (request.method !== "GET" || !match || !dependencies.fontsDir) {
        response.writeHead(404, { "Cache-Control": "no-store" });
        response.end();
        return true;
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
      return true;
    }

    // 3e. GET /api/proxy-scans/mpc/search?q=<card name>&lang=<EN|FR|...>
    if (pathname === "/api/proxy-scans/mpc/search") {
      if (request.method !== "GET") {
        sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
        return true;
      }
      const query = normalizeMpcQuery(parsedUrl.searchParams.get("q") ?? "");
      const rawLang = (parsedUrl.searchParams.get("lang") ?? "").trim().toUpperCase();
      const language = /^[A-Z]{2}$/u.test(rawLang) ? rawLang : null;
      if (query.length < 2) {
        sendJson(response, 400, { ok: false, error: "Indiquez le nom anglais de la carte." });
        return true;
      }
      try {
        const candidates = await searchMpc(query, language);
        sendJson(response, 200, { ok: true, query, candidates });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erreur MPC Autofill inconnue.";
        sendJson(response, 502, {
          ok: false,
          error: `Recherche MPC Autofill impossible : ${message}`,
        });
      }
      return true;
    }

    // 3f. GET /api/proxy-scans/mpc/image/<driveId>?size=thumb|full — cached on disk.
    if (pathname.startsWith("/api/proxy-scans/mpc/image/")) {
      if (request.method !== "GET") {
        sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
        return true;
      }
      const identifier = pathname.slice("/api/proxy-scans/mpc/image/".length);
      const size = parsedUrl.searchParams.get("size") === "full" ? "full" : "thumb";
      if (!isValidMpcIdentifier(identifier)) {
        sendJson(response, 400, { ok: false, error: "Identifiant MPC invalide." });
        return true;
      }
      const cacheFile = join(dependencies.imageCacheDir, "mpc", `${identifier}-${size}.jpg`);
      const imageHeaders = {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=604800, immutable",
        "X-Content-Type-Options": "nosniff",
      };
      try {
        const bytes = await readFile(cacheFile);
        response.writeHead(200, { ...imageHeaders, "Content-Length": bytes.byteLength });
        response.end(bytes);
        return true;
      } catch {
        // Cache miss: fetch from Google's public image endpoint.
      }
      try {
        const remote = await fetchImpl(buildMpcImageUrl(identifier, size), {
          headers: { "User-Agent": MPC_HEADERS["User-Agent"], Accept: "image/*" },
        });
        const contentType = remote.headers.get("content-type") ?? "";
        if (!remote.ok || !/^image\/(jpeg|png|webp)/u.test(contentType)) {
          sendJson(response, 502, {
            ok: false,
            error: `Image MPC indisponible (${String(remote.status)}).`,
          });
          return true;
        }
        const buffer = Buffer.from(await remote.arrayBuffer());
        if (buffer.byteLength === 0 || buffer.byteLength > MPC_MAX_IMAGE_BYTES) {
          sendJson(response, 502, { ok: false, error: "Image MPC vide ou trop lourde." });
          return true;
        }
        await mkdir(join(dependencies.imageCacheDir, "mpc"), { recursive: true });
        const tmpFile = `${cacheFile}.${String(process.pid)}.tmp`;
        await writeFile(tmpFile, buffer);
        await rename(tmpFile, cacheFile);
        response.writeHead(200, {
          ...imageHeaders,
          "Content-Type": contentType.split(";")[0] ?? "image/jpeg",
          "Content-Length": buffer.byteLength,
        });
        response.end(buffer);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erreur réseau.";
        sendJson(response, 502, { ok: false, error: `Image MPC indisponible : ${message}` });
      }
      return true;
    }

    // 4. POST /api/proxy-scans/override
    if (pathname === "/api/proxy-scans/override") {
      if (!dependencies.allowChanges || request.headers["sec-fetch-site"] === "cross-site") {
        sendJson(response, 403, { ok: false, error: "Connexion à la guilde requise." });
        return true;
      }
      if (request.method !== "POST") {
        sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
        return true;
      }

      try {
        const body = (await readJsonBody(request)) as Record<string, unknown>;
        const oracleId = typeof body.oracleId === "string" ? body.oracleId.trim() : "";
        if (!UUID_PATTERN.test(oracleId)) {
          sendJson(response, 400, { ok: false, error: "oracleId UUID invalide." });
          return true;
        }

        const catalog = await loadCatalog();
        const existing = catalog.entries[oracleId];
        const fallback = dependencies.resolveCardFallback
          ? await dependencies.resolveCardFallback(oracleId, null)
          : null;

        const nextClassic =
          body.classic !== undefined
            ? isValidVariant(body.classic)
              ? body.classic
              : null
            : (existing?.classic ?? null);

        if (body.classic !== undefined && !nextClassic) {
          sendJson(response, 400, { ok: false, error: "Variante classique invalide." });
          return true;
        }
        if (!nextClassic) {
          sendJson(response, 400, {
            ok: false,
            error: "Une variante classique valide est requise pour enregistrer cette carte.",
          });
          return true;
        }

        let nextOriginal: ProxyScanVariant | null = existing?.original ?? null;
        if ("original" in body) {
          if (body.original === null) {
            nextOriginal = null;
          } else if (isValidVariant(body.original)) {
            nextOriginal = body.original;
          } else {
            sendJson(response, 400, { ok: false, error: "Variante originale invalide." });
            return true;
          }
        }

        let nextFrench: ProxyCardFrenchData = existing?.french ?? {
          name:
            fallback?.frenchName ??
            fallback?.name ??
            (typeof body.name === "string" ? body.name : "Carte"),
          typeLine: fallback?.typeLine ?? "",
          rulesText: fallback?.frenchText ?? fallback?.oracleText ?? "",
          source: "custom",
          officialFrenchPrintExists: false,
        };

        if ("french" in body && body.french !== undefined) {
          if (!isValidFrenchPatch(body.french)) {
            sendJson(response, 400, { ok: false, error: "Données de texte français invalides." });
            return true;
          }
          const patch = body.french;
          const before = nextFrench;
          const patched: ProxyCardFrenchData = {
            ...nextFrench,
            ...(patch.name !== undefined ? { name: patch.name.trim() || nextFrench.name } : {}),
            ...(patch.typeLine !== undefined ? { typeLine: patch.typeLine.trim() } : {}),
            ...(patch.rulesText !== undefined ? { rulesText: patch.rulesText } : {}),
            ...(patch.flavorText !== undefined ? { flavorText: patch.flavorText } : {}),
            ...(patch.backFaceName !== undefined ? { backFaceName: patch.backFaceName } : {}),
            ...(patch.backFaceTypeLine !== undefined
              ? { backFaceTypeLine: patch.backFaceTypeLine }
              : {}),
            ...(patch.backFaceRulesText !== undefined
              ? { backFaceRulesText: patch.backFaceRulesText }
              : {}),
          };
          // Re-sending unchanged text (e.g. when only the print changes) must keep
          // its provenance, such as the official Wizards translation.
          const textChanged = (
            [
              "name",
              "typeLine",
              "rulesText",
              "flavorText",
              "backFaceName",
              "backFaceTypeLine",
              "backFaceRulesText",
            ] as const
          ).some((key) => (patched[key] ?? "") !== (before[key] ?? ""));
          nextFrench = textChanged ? { ...patched, source: "custom" } : before;
        }

        const resolvedName =
          existing?.name ??
          fallback?.name ??
          (typeof body.name === "string" && body.name.trim() ? body.name.trim() : nextFrench.name);
        const resolvedSlug =
          existing?.slug ??
          fallback?.slug ??
          (typeof body.slug === "string" && body.slug.trim()
            ? body.slug.trim()
            : cardNameToSlug(resolvedName));

        const updatedEntry: ProxyScanEntry = {
          oracleId,
          slug: resolvedSlug,
          name: resolvedName,
          french: nextFrench,
          classic: nextClassic,
          original: nextOriginal,
          curatedAt: new Date().toISOString(),
        };

        const nextEntries = { ...catalog.entries, [oracleId]: updatedEntry };
        const updatedCatalog: ProxyScansCatalog = {
          schemaVersion: 1,
          generatedAt: new Date().toISOString(),
          cardCount: Object.keys(nextEntries).length,
          entries: nextEntries,
        };

        await saveCatalog(updatedCatalog);
        sendJson(response, 200, { ok: true, entry: updatedEntry });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Requête invalide.";
        sendJson(response, 400, { ok: false, error: message });
      }
      return true;
    }

    sendJson(response, 404, { ok: false, error: "Endpoint proxy-scans introuvable." });
    return true;
  };
}
