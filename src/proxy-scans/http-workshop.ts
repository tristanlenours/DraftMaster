import { Conflict, type createWorkshopStore } from "../cube-workshop/store.ts";
import { exportCsv, importCsv, fromPrint } from "../cube-workshop/cubecobra.ts";
import { isGuildCubeKey } from "../cubes/cube-directory.ts";
import { InvalidChange, type WorkshopCard, type Change } from "../cube-workshop/workshop.ts";
import { translateCard } from "./translate.ts";
import type { ScryfallPrint } from "./types.ts";
import type { ServerResponse } from "node:http";
import {
  readJsonBody,
  sendJson,
  UUID_PATTERN,
  SCRYFALL_HEADERS,
  type ProxyRequest,
  type ProxyRoute,
  type ProxyScansHttpDependencies,
} from "./http-common.ts";

type Store = ReturnType<typeof createWorkshopStore>;

type Command = Record<string, unknown>;

const PUBLISHED_CUBES: readonly string[] = [
  "titou_tribal",
  "titou_arena_peasant_plus",
  "cedric_cube",
  "papayou_cube",
  "nico_candyshop",
  "hugues_pauper",
];

function requireCube(store: Store | undefined, cube: string) {
  if (!store || !(PUBLISHED_CUBES.includes(cube) || isGuildCubeKey(cube)))
    throw new InvalidChange("Cube inconnu.");
  return store;
}

async function showWorkshop(
  store: Store,
  cube: string,
  { parsedUrl, response, dependencies }: ProxyRequest,
) {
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
    return;
  }
  sendJson(response, 200, {
    ok: true,
    editable: !!dependencies.allowChanges,
    list: await store.describe(cube, await store.load(cube)),
  });
  return;
}

function reportFailure(response: ServerResponse, error: unknown, translate: boolean) {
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

export function createWorkshopRoute(
  dependencies: ProxyScansHttpDependencies,
  fetchImpl: typeof fetch,
): ProxyRoute {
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

  async function translatePrint(id: string, printId: string, response: ServerResponse) {
    const providers = dependencies.translation;
    if (!providers) {
      sendJson(response, 503, {
        ok: false,
        error: "Traduction par IA désactivée sur le serveur.",
      });
      return;
    }
    if (translationBusy) {
      sendJson(response, 429, {
        ok: false,
        error: "Traduction en cours. Réessayez dans quelques secondes.",
      });
      return;
    }
    translationBusy = true;
    try {
      const card = await resolveWorkshopCard(id, printId);
      const source = {
        name: card.name,
        typeLine: card.typeLine ?? "",
        oracleText: card.oracleText ?? "",
      };
      const french = await translateCard(source, providers, fetchImpl);
      sendJson(response, 200, { ok: true, french, source });
    } finally {
      translationBusy = false;
    }
  }

  async function editionChange(
    store: Store,
    cube: string,
    body: Command,
    id: string,
    printId: string,
  ): Promise<Change> {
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
      return { action: "maybe-edition", card };
    } else if (body.action === "maybe-add") return { action: "suggest", card };
    else if (body.action === "add") return { action: "add", card };
    else if (typeof body.slot === "number") return { action: "edition", card, slot: body.slot };
    else throw new InvalidChange("Exemplaire manquant.");
  }

  async function parseChange(
    store: Store,
    cube: string,
    body: Command,
    id: string,
    printId: string,
  ): Promise<Change> {
    if (body.action === "remove" && typeof body.slot === "number")
      return { action: "remove", slot: body.slot };
    else if (body.action === "dismiss" || body.action === "withdraw") {
      const current = await store.load(cube);
      const source = body.action === "dismiss" ? await store.suggestions(cube) : current.maybes;
      const card = source.find((item) => item.oracleId === id);
      if (!card) throw new InvalidChange("Suggestion absente.");
      return { action: body.action, card };
    } else if (
      body.action === "add" ||
      body.action === "edition" ||
      body.action === "maybe-edition" ||
      body.action === "maybe-add"
    ) {
      return editionChange(store, cube, body, id, printId);
    } else if (body.action === "undo") return { action: "undo" };
    else if (
      body.action === "review" &&
      typeof body.exchange === "number" &&
      typeof body.author === "string" &&
      typeof body.comment === "string" &&
      (body.verdict === "keep" || body.verdict === "retry" || body.verdict === "cut")
    )
      return {
        action: "review",
        exchange: body.exchange,
        author: body.author,
        comment: body.comment,
        verdict: body.verdict,
      };
    else if (body.action === "swap" && typeof body.slot === "number")
      return {
        action: "swap",
        card: await resolveWorkshopCard(id, printId, true),
        slot: body.slot,
      };
    else if (body.action === "suggest")
      return { action: body.action, card: await resolveWorkshopCard(id, printId) };
    else throw new InvalidChange("Commande inconnue.");
  }

  async function saveChange(
    store: Store,
    cube: string,
    body: Command,
    id: string,
    printId: string,
    response: ServerResponse,
  ) {
    if (typeof body.base !== "string" || typeof body.revision !== "number")
      throw new InvalidChange("Révision manquante.");
    let change: Change;
    if ((body.action === "preview" || body.action === "import") && typeof body.csv === "string") {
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
        return;
      }
      change = { action: "import", cards: result.cards };
    } else change = await parseChange(store, cube, body, id, printId);
    sendJson(response, 200, {
      ok: true,
      editable: true,
      list: await store.describe(cube, await store.save(cube, body.base, body.revision, change)),
    });
  }

  return async (context) => {
    const { request, response, parsedUrl } = context;
    const cube = parsedUrl.searchParams.get("cube") ?? "";
    const translate = parsedUrl.pathname.endsWith("/translate");
    try {
      const store = translate ? null : requireCube(dependencies.workshop, cube);
      if (store && request.method === "GET") {
        await showWorkshop(store, cube, context);
        return;
      }
      if (
        !dependencies.allowChanges ||
        request.method !== "POST" ||
        request.headers["content-type"] !== "application/json" ||
        request.headers["sec-fetch-site"] === "cross-site"
      ) {
        sendJson(response, 403, { ok: false, error: "Connexion à la guilde requise." });
        return;
      }
      const body = (await readJsonBody(request, translate ? 4096 : 2 * 1024 * 1024)) as Record<
        string,
        unknown
      > | null;
      if (!body) throw new InvalidChange("Commande invalide.");
      const id = typeof body.oracleId === "string" ? body.oracleId : "";
      const printId = typeof body.scryfallId === "string" ? body.scryfallId : "";
      if (store) await saveChange(store, cube, body, id, printId, response);
      else await translatePrint(id, printId, response);
    } catch (error) {
      reportFailure(response, error, translate);
    }
  };
}
