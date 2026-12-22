import type { IncomingMessage, ServerResponse } from "node:http";

import { readJsonBody, sendJson } from "../proxy-scans/http-common.ts";
import type { GuildCubes } from "./guild-cubes.ts";
import { CreationError } from "./types.ts";

const MAX_BODY_BYTES = 8 * 1024;
const PREFIX = "/api/guild-cubes";

export interface GuildCubesHttpDependencies {
  readonly cubes: GuildCubes;
  /** Creating costs AI calls and changes what the whole guild sees: members only. */
  readonly allowChanges: boolean;
  readonly log?: (message: string) => void;
}

/** HTTP adapter of the guild cubes (`/api/guild-cubes`). */
export function createGuildCubesHttpHandler(dependencies: GuildCubesHttpDependencies) {
  const { cubes, allowChanges } = dependencies;
  const log = dependencies.log ?? console.error;

  type Command = (body: Readonly<Record<string, unknown>>) => Promise<Record<string, unknown>>;
  const commands: Readonly<Record<string, Command>> = {
    [`${PREFIX}/proposals`]: async (body) => ({ proposal: await cubes.propose(body) }),
    [PREFIX]: async (body) => ({ cube: await cubes.save(body) }),
    [`${PREFIX}/retire`]: async (body) => {
      await cubes.retire(typeof body.cubeKey === "string" ? body.cubeKey : "");
      return {};
    },
  };

  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    if (pathname !== PREFIX && !pathname.startsWith(`${PREFIX}/`)) return false;
    try {
      if (request.method === "GET" && pathname === PREFIX) {
        const canCreate = allowChanges && cubes.canCreate;
        sendJson(response, 200, {
          ok: true,
          canCreate,
          canRetire: allowChanges,
          cubes: await cubes.list(),
        });
        return true;
      }
      const command = Object.hasOwn(commands, pathname) ? commands[pathname] : undefined;
      if (!command || request.method !== "POST") throw new CreationError("Adresse inconnue.", 404);
      if (
        !allowChanges ||
        !request.headers["content-type"]?.startsWith("application/json") ||
        request.headers["sec-fetch-site"] === "cross-site"
      )
        throw new CreationError("Connexion à la guilde requise.", 403);
      const body = await readJsonBody(request, MAX_BODY_BYTES).catch(() => null);
      if (body === null || typeof body !== "object" || Array.isArray(body))
        throw new CreationError("Demande illisible.");
      sendJson(response, 200, { ok: true, ...(await command(body as Record<string, unknown>)) });
    } catch (error) {
      if (!(error instanceof CreationError))
        log(`[GuildCubes] ${error instanceof Error ? error.message : String(error)}`);
      const known = error instanceof CreationError;
      sendJson(response, known ? error.status : 500, {
        ok: false,
        error: known ? error.message : "Le cube n’a pas pu être traité. Réessayez.",
      });
    }
    return true;
  };
}
