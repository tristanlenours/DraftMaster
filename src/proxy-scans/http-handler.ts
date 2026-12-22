import type { IncomingMessage, ServerResponse } from "node:http";
import { sendJson, type ProxyScansHttpDependencies, type ProxyRoute } from "./http-common.ts";
import { createArtRoute, handleProjects, handleLibrary } from "./http-community.ts";
import { createWorkshopRoute } from "./http-workshop.ts";
import {
  createUpscaleRoute,
  handleImage,
  handleSymbol,
  listFonts,
  serveFont,
} from "./http-assets.ts";
import {
  createEditionsRoute,
  createPrintsRoute,
  handleLookup,
  handleTokens,
} from "./http-scryfall.ts";
import { createCatalogRoutes } from "./http-catalog.ts";
import { createMpcSearchRoute, handleMpcImage } from "./http-mpc.ts";

export type { ProxyScansHttpDependencies } from "./http-common.ts";

const prefix = "/api/proxy-scans/";

export function createProxyScansHttpHandler(dependencies: Readonly<ProxyScansHttpDependencies>) {
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const workshop = createWorkshopRoute(dependencies, fetchImpl);
  const { catalog, override } = createCatalogRoutes(dependencies);
  const routes = new Map<string, ProxyRoute>([
    ["art", createArtRoute(dependencies)],
    ["projects", handleProjects],
    ["library", handleLibrary],
    ["workshop", workshop],
    ["translate", workshop],
    ["upscale", createUpscaleRoute()],
    ["tokens", handleTokens],
    ["lookup", handleLookup],
    ["catalog", catalog],
    ["prints", createPrintsRoute()],
    ["editions", createEditionsRoute()],
    ["image", handleImage],
    ["fonts", listFonts],
    ["mpc/search", createMpcSearchRoute(fetchImpl)],
    ["override", override],
  ]);
  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    const parsedUrl = new URL(request.url ?? "/", "http://draftmaster.local");
    if (!parsedUrl.pathname.startsWith(prefix)) return false;
    const path = parsedUrl.pathname.slice(prefix.length);
    const context = { request, response, parsedUrl, dependencies, fetchImpl };
    const route = routes.get(path);
    if (route) await route(context);
    else if (path.startsWith("symbol/")) await handleSymbol(context);
    else if (path.startsWith("fonts/")) await serveFont(context);
    else if (path.startsWith("mpc/image/")) await handleMpcImage(context);
    else sendJson(response, 404, { ok: false, error: "Endpoint proxy-scans introuvable." });
    return true;
  };
}
