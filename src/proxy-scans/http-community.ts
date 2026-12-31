import { artActivity } from "./art-activity.ts";
import { InvalidChange } from "../cube-workshop/workshop.ts";
import { projects } from "./projects.ts";
import { communityCard } from "./community.ts";
import {
  readJsonBody,
  sendJson,
  type ProxyRequest,
  type ProxyRoute,
  type ProxyScansHttpDependencies,
} from "./http-common.ts";

export function createArtRoute(dependencies: ProxyScansHttpDependencies): ProxyRoute {
  const activity =
    dependencies.workshop && dependencies.allowChanges
      ? artActivity(dependencies.workshop.directory, dependencies.workshop.cloud)
      : null;

  return async function handleArt({ request, response, parsedUrl }: ProxyRequest): Promise<void> {
    if (!activity) {
      sendJson(response, 403, { ok: false, error: "Guilde indisponible." });
      return;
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
  };
}

export async function handleProjects({
  request,
  response,
  parsedUrl,
  dependencies,
}: ProxyRequest): Promise<void> {
  if (!dependencies.allowChanges || !dependencies.workshop) {
    sendJson(response, 403, { ok: false, error: "Connexion à la guilde requise." });
    return;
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
      dependencies.workshop.cloud,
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
        error instanceof InvalidChange ? error.message : "Projet indisponible ou trop volumineux.",
    });
  }
}

export async function handleLibrary({
  request,
  response,
  parsedUrl,
  dependencies,
}: ProxyRequest): Promise<void> {
  if (!dependencies.allowChanges || !dependencies.workshop) {
    sendJson(response, 403, { ok: false, error: "Connexion à la guilde requise." });
    return;
  }
  try {
    const entry = communityCard(
      dependencies.workshop.directory,
      parsedUrl.searchParams.get("oracleId") ?? "",
      dependencies.workshop.cloud,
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
}
