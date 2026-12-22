import { readFile, stat } from "node:fs/promises";
import { replaceFile, withFileLock } from "../storage/atomic-file.ts";
import { cardNameToSlug } from "../cards/types.ts";
import { isAllowedScryfallImageUrl } from "./print-selector.ts";
import { isLocalMpcImagePath } from "./mpc-autofill.ts";
import type {
  ProxyCardFallbackInput,
  ProxyCardFrenchData,
  ProxyScanEntry,
  ProxyScansCatalog,
  ProxyScanVariant,
} from "./types.ts";
import {
  readJsonBody,
  sendJson,
  UUID_PATTERN,
  type ProxyRequest,
  type ProxyScansHttpDependencies,
} from "./http-common.ts";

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

function patchFrench(
  nextFrench: ProxyCardFrenchData,
  patch: Partial<ProxyCardFrenchData>,
): ProxyCardFrenchData {
  const before = nextFrench;
  const patched: ProxyCardFrenchData = {
    ...nextFrench,
    ...(patch.name !== undefined ? { name: patch.name.trim() || nextFrench.name } : {}),
    ...(patch.typeLine !== undefined ? { typeLine: patch.typeLine.trim() } : {}),
    ...(patch.rulesText !== undefined ? { rulesText: patch.rulesText } : {}),
    ...(patch.flavorText !== undefined ? { flavorText: patch.flavorText } : {}),
    ...(patch.backFaceName !== undefined ? { backFaceName: patch.backFaceName } : {}),
    ...(patch.backFaceTypeLine !== undefined ? { backFaceTypeLine: patch.backFaceTypeLine } : {}),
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
  return textChanged ? { ...patched, source: "custom" } : before;
}

function resolveVariants(
  body: Record<string, unknown>,
  existing: ProxyScanEntry | undefined,
): Pick<ProxyScanEntry, "classic" | "original"> {
  if (body.classic !== undefined && !isValidVariant(body.classic)) {
    throw new Error("Variante classique invalide.");
  }
  const classic = body.classic ?? existing?.classic;
  if (!classic) {
    throw new Error("Une variante classique valide est requise pour enregistrer cette carte.");
  }
  if (!("original" in body)) return { classic, original: existing?.original ?? null };
  if (body.original !== null && !isValidVariant(body.original)) {
    throw new Error("Variante originale invalide.");
  }
  return { classic, original: body.original };
}

function buildEntry(
  oracleId: string,
  body: Record<string, unknown>,
  existing: ProxyScanEntry | undefined,
  fallback: ProxyCardFallbackInput | null,
): ProxyScanEntry {
  const variants = resolveVariants(body, existing);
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
      throw new Error("Données de texte français invalides.");
    }
    nextFrench = patchFrench(nextFrench, body.french);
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

  return {
    oracleId,
    slug: resolvedSlug,
    name: resolvedName,
    french: nextFrench,
    ...variants,
    curatedAt: new Date().toISOString(),
  };
}

export function createCatalogRoutes(dependencies: ProxyScansHttpDependencies) {
  let cachedCatalog: { readonly mtimeMs: number; readonly data: ProxyScansCatalog } | null = null;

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
    const content = `${JSON.stringify(catalog, null, 2)}\n`;
    await withFileLock(dependencies.catalogPath, () =>
      replaceFile(dependencies.catalogPath, content),
    );
    const fileStat = await stat(dependencies.catalogPath);
    cachedCatalog = { mtimeMs: fileStat.mtimeMs, data: catalog };
  }

  async function catalog({ request, response }: ProxyRequest): Promise<void> {
    if (request.method !== "GET") {
      sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
      return;
    }
    const catalog = await loadCatalog();
    sendJson(response, 200, { ok: true, catalog });
  }

  async function override({ request, response }: ProxyRequest): Promise<void> {
    if (!dependencies.allowChanges || request.headers["sec-fetch-site"] === "cross-site") {
      sendJson(response, 403, { ok: false, error: "Connexion à la guilde requise." });
      return;
    }
    if (request.method !== "POST") {
      sendJson(response, 405, { ok: false, error: "Méthode non autorisée." });
      return;
    }

    try {
      const body = (await readJsonBody(request)) as Record<string, unknown>;
      const oracleId = typeof body.oracleId === "string" ? body.oracleId.trim() : "";
      if (!UUID_PATTERN.test(oracleId)) {
        sendJson(response, 400, { ok: false, error: "oracleId UUID invalide." });
        return;
      }

      const catalog = await loadCatalog();
      const existing = catalog.entries[oracleId];
      const fallback = dependencies.resolveCardFallback
        ? await dependencies.resolveCardFallback(oracleId, null)
        : null;

      const updatedEntry = buildEntry(oracleId, body, existing, fallback);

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
  }

  return { catalog, override };
}
