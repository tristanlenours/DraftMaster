import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { replaceFile, withFileLock } from "../storage/atomic-file.ts";
import {
  MPC_AUTOFILL_ORIGIN,
  buildMpcImageUrl,
  buildMpcSearchBody,
  isValidMpcIdentifier,
  normalizeMpcCards,
  normalizeMpcQuery,
  readMpcSearchIdentifiers,
  type MpcCandidate,
} from "./mpc-autofill.ts";
import { sendJson, type ProxyRequest, type ProxyRoute } from "./http-common.ts";

const MPC_SOURCES_TTL_MS = 24 * 60 * 60 * 1000;
const MPC_SEARCH_TTL_MS = 60 * 60 * 1000;
const MPC_SEARCH_CACHE_LIMIT = 300;
const MPC_MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const MPC_HEADERS = {
  "User-Agent": "DraftMaster/1.0 (proxy-scans-studio; github.com/tristanlenours/DraftMaster)",
  Accept: "application/json",
  "Content-Type": "application/json",
};

export function createMpcSearchRoute(fetchImpl: typeof fetch): ProxyRoute {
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

  return async function handleSearch({
    request,
    response,
    parsedUrl,
  }: ProxyRequest): Promise<void> {
    if (request.method !== "GET") {
      sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
      return;
    }
    const query = normalizeMpcQuery(parsedUrl.searchParams.get("q") ?? "");
    const rawLang = (parsedUrl.searchParams.get("lang") ?? "").trim().toUpperCase();
    const language = /^[A-Z]{2}$/u.test(rawLang) ? rawLang : null;
    if (query.length < 2) {
      sendJson(response, 400, { ok: false, error: "Indiquez le nom anglais de la carte." });
      return;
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
  };
}

export async function handleMpcImage({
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
  const identifier = pathname.slice("/api/proxy-scans/mpc/image/".length);
  const size = parsedUrl.searchParams.get("size") === "full" ? "full" : "thumb";
  if (!isValidMpcIdentifier(identifier)) {
    sendJson(response, 400, { ok: false, error: "Identifiant MPC invalide." });
    return;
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
    return;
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
      return;
    }
    const buffer = Buffer.from(await remote.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > MPC_MAX_IMAGE_BYTES) {
      sendJson(response, 502, { ok: false, error: "Image MPC vide ou trop lourde." });
      return;
    }
    await mkdir(join(dependencies.imageCacheDir, "mpc"), { recursive: true });
    await withFileLock(cacheFile, () => replaceFile(cacheFile, buffer));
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
}
