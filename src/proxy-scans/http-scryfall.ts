import { linkedTokens } from "./tokens.ts";
import { InvalidChange } from "../cube-workshop/workshop.ts";
import { cardNameToSlug } from "../cards/types.ts";
import type { ProxyCardFallbackInput, ProxyScanVariant, ScryfallPrint } from "./types.ts";
import {
  isBorderlessPrint,
  rankPrintsByPopularity,
  selectBestProxyVariants,
  toProxyScanVariant,
} from "./print-selector.ts";
import {
  readJsonBody,
  sendJson,
  SCRYFALL_HEADERS,
  UUID_PATTERN,
  type ProxyRequest,
  type ProxyRoute,
} from "./http-common.ts";

const PRINTS_CACHE_TTL_MS = 15 * 60 * 1000;

interface ScryfallSearchResponse {
  readonly data?: readonly ScryfallPrint[];
  readonly has_more?: boolean;
  readonly next_page?: string;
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

export async function handleTokens({ request, response, fetchImpl }: ProxyRequest): Promise<void> {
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
}

const MAX_EDITIONS_PER_REQUEST = 75;

/** Frame, treatment and faces of exact printings, which never change once known. */
export function createEditionsRoute(): ProxyRoute {
  const known = new Map<string, ProxyScanVariant>();

  return async function handleEditions({ request, response, fetchImpl }: ProxyRequest) {
    if (request.method !== "POST" || request.headers["content-type"] !== "application/json") {
      sendJson(response, 405, { ok: false, error: "Liste d'éditions attendue." });
      return;
    }
    const body = await readJsonBody(request, 16 * 1024).catch(() => null);
    const ids = (body as { ids?: unknown } | null)?.ids;
    if (
      !Array.isArray(ids) ||
      ids.length === 0 ||
      ids.length > MAX_EDITIONS_PER_REQUEST ||
      !ids.every((id): id is string => typeof id === "string" && UUID_PATTERN.test(id))
    ) {
      sendJson(response, 400, { ok: false, error: "Entre 1 et 75 éditions attendues." });
      return;
    }
    try {
      const missing = [...new Set(ids)].filter((id) => !known.has(id));
      if (missing.length > 0) {
        const result = await fetchImpl("https://api.scryfall.com/cards/collection", {
          method: "POST",
          headers: { ...SCRYFALL_HEADERS, "Content-Type": "application/json" },
          body: JSON.stringify({ identifiers: missing.map((id) => ({ id })) }),
          signal: AbortSignal.timeout(15_000),
        });
        if (!result.ok) throw new Error(`Scryfall a répondu ${String(result.status)}`);
        const { data = [] } = (await result.json()) as ScryfallSearchResponse;
        for (const print of data) {
          const variant = toProxyScanVariant(print, 0, true);
          if (missing.includes(print.id) && variant.pngUrl) known.set(print.id, variant);
        }
      }
      sendJson(response, 200, {
        ok: true,
        editions: ids.flatMap((id) => known.get(id) ?? []),
      });
    } catch {
      sendJson(response, 502, { ok: false, error: "Éditions Scryfall indisponibles." });
    }
  };
}

export async function handleLookup({
  request,
  response,
  parsedUrl,
  fetchImpl,
}: ProxyRequest): Promise<void> {
  const name = parsedUrl.searchParams.get("name")?.trim() ?? "";
  if (request.method !== "GET" || name.length < 2 || name.length > 150) {
    sendJson(response, 400, { ok: false, error: "Nom attendu (2 à 150 caractères)." });
    return;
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
      return;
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
}

function selectPrints(
  prints: readonly ScryfallPrint[],
  fallbackInput: ProxyCardFallbackInput,
  hasFallback: boolean,
  editions: boolean,
  resolvedOracleId: string,
) {
  const first = prints.find((p) => p.lang === "en") ?? prints[0];
  const selection = {
    ...selectBestProxyVariants(
      prints,
      hasFallback || !first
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
          editions: rankPrintsByPopularity(
            prints.filter(
              (p) =>
                p.oracle_id === resolvedOracleId && (p.image_uris ?? p.card_faces?.[0]?.image_uris),
            ),
          ).map((p) => ({
            scryfallId: p.id,
            lang: p.lang,
            setCode: p.set,
            collectorNumber: p.collector_number,
            rarity: p.rarity,
            borderless: isBorderlessPrint(p),
            doubleFaced: !!p.card_faces?.[1]?.image_uris,
          })),
        }
      : {}),
  };
  return selection;
}

export function createPrintsRoute(): ProxyRoute {
  const printsCache = new Map<
    string,
    { readonly fetchedAt: number; readonly result: ReturnType<typeof selectBestProxyVariants> }
  >();

  return async function handlePrints({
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

    const oracleIdParam = parsedUrl.searchParams.get("oracleId")?.trim() ?? "";
    const nameParam = parsedUrl.searchParams.get("name")?.trim() ?? "";
    const forceRefresh = parsedUrl.searchParams.get("refresh") === "1";

    const oracleId = UUID_PATTERN.test(oracleIdParam) ? oracleIdParam : null;
    if (!oracleId && !nameParam) {
      sendJson(response, 400, {
        ok: false,
        error: "Fournissez oracleId ou name pour rechercher les impressions.",
      });
      return;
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
      return;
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
      const selection = selectPrints(
        prints,
        fallbackInput,
        Boolean(fallbackFromCatalog),
        editions,
        resolvedOracleId,
      );
      printsCache.set(cacheKey, { fetchedAt: Date.now(), result: selection });
      sendJson(response, 200, { ok: true, ...selection, cached: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur Scryfall inconnue.";
      sendJson(response, 502, {
        ok: false,
        error: `Impossible de récupérer les prints Scryfall : ${message}`,
      });
    }
  };
}
