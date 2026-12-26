import type { IncomingMessage, ServerResponse } from "node:http";

import { readJsonBody, sendJson } from "../proxy-scans/http-common.ts";
import { DailyPickError, type DailyPick, type Input } from "./daily-pick.ts";

const PREFIX = "/api/daily-pick";
const MAX_BODY_BYTES = 4 * 1024;

export interface DailyPickHttpDependencies {
  readonly dailyPick: DailyPick;
  /** Picks and takes are signed by guild members: nothing is kept on an open site. */
  readonly canRecord: boolean;
  readonly log?: (message: string) => void;
}

/** HTTP adapter of the Pick du jour (`/api/daily-pick`). */
export function createDailyPickHttpHandler(dependencies: DailyPickHttpDependencies) {
  const { dailyPick, canRecord } = dependencies;
  const log = dependencies.log ?? console.error;

  const queries: Readonly<Record<string, (input: Input) => Promise<object>>> = {
    [PREFIX]: async (input) => ({ canRecord, ...(await dailyPick.today(input)) }),
    [`${PREFIX}/practice`]: (input) => dailyPick.practice(input),
  };
  const commands: Readonly<Record<string, (input: Input) => Promise<object>>> = {
    [PREFIX]: async (input) => ({
      result: await (canRecord ? dailyPick.pick(input) : dailyPick.preview(input)),
    }),
    [`${PREFIX}/take`]: async (input) => {
      if (!canRecord) throw new DailyPickError("Connexion à la guilde requise.", 403);
      return { result: await dailyPick.editTake(input) };
    },
    [`${PREFIX}/practice`]: async (input) => ({ result: await dailyPick.judgePractice(input) }),
  };

  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost");
    if (pathname !== PREFIX && !pathname.startsWith(`${PREFIX}/`)) return false;
    try {
      const routes = request.method === "GET" ? queries : commands;
      const route = Object.hasOwn(routes, pathname) ? routes[pathname] : undefined;
      if (!route) throw new DailyPickError("Adresse inconnue.", 404);
      let input: Input;
      if (request.method === "GET") {
        input = {
          ...Object.fromEntries(searchParams),
          member: request.headers["x-guild-member"],
        };
      } else if (request.method === "POST") {
        if (
          !request.headers["content-type"]?.startsWith("application/json") ||
          request.headers["sec-fetch-site"] === "cross-site"
        )
          throw new DailyPickError("Demande refusée.", 403);
        const body = await readJsonBody(request, MAX_BODY_BYTES).catch(() => null);
        if (body === null || typeof body !== "object" || Array.isArray(body))
          throw new DailyPickError("Demande illisible.");
        input = body as Input;
      } else throw new DailyPickError("Méthode refusée.", 405);
      sendJson(response, 200, { ok: true, ...(await route(input)) });
    } catch (error) {
      const known = error instanceof DailyPickError;
      if (!known) log(`[DailyPick] ${error instanceof Error ? error.message : String(error)}`);
      sendJson(response, known ? error.status : 500, {
        ok: false,
        error: known ? error.message : "Le Pick du jour est indisponible. Réessayez.",
      });
    }
    return true;
  };
}
