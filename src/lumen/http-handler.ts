import type { IncomingMessage, ServerResponse } from "node:http";

import { readJsonBody, sendJson } from "../proxy-scans/http-common.ts";
import { WEB_SESSION_MS, type Accounts } from "./accounts.ts";
import type { LumenCoach } from "./coach.ts";
import { computeDecks, computeStats, dayOf } from "./stats.ts";
import { LumenError, type LumenStore, type MatchSummary, type Player } from "./types.ts";
import { readReplay, readUpload } from "./upload.ts";
import { toMatch, VEILLEE_EVENT, type FindCard } from "../veillee/matches.ts";
import { readReport, type VeilleeReport } from "../veillee/reports.ts";

const SITE = "/api/lumen/site";
const DEVICE = "/api/lumen/device";
const COOKIE = "dm_player";
/** A page loads dozens of files at once: one look-up serves them all. */
const SESSION_CACHE_MS = 60_000;
const MAX_CACHED_SESSIONS = 5_000;
const MAX_SMALL_BODY = 64 * 1024;
const MAX_FACTS_BODY = 256 * 1024;
const MAX_UPLOAD_BODY = 6 * 1024 * 1024;
/** One game of Veillée with the pictures of the moments its player pointed out. */
const MAX_REPORT_BODY = 11 * 1024 * 1024;
/** A question and its screenshot: a full 1600 px capture stays under this even uncompressed. */
const MAX_QUESTION_BODY = 8 * 1024 * 1024;
const PERIODS: Readonly<Record<string, number>> = { "7": 7, "30": 30, "90": 90 };

type Input = Readonly<Record<string, unknown>>;

export interface LumenHttpDependencies {
  /** Undefined when durable storage is not configured: nothing is ever kept in memory instead. */
  readonly accounts: Accounts | undefined;
  readonly store: LumenStore | undefined;
  readonly coach: LumenCoach;
  /** Names the cards of a game of Veillée, which only sends their identity. */
  readonly loadCards: () => Promise<FindCard>;
  /** Public address of the site, the only place an e-mail link may lead to. */
  readonly siteUrl: string;
  /** False when too many attempts came from this client. */
  readonly allowAttempt: (request: IncomingMessage) => boolean;
  readonly log?: (message: string) => void;
  readonly now?: () => Date;
}

function readCookie(request: IncomingMessage): string | undefined {
  return new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{20,100})(?:;|$)`, "u").exec(
    request.headers.cookie ?? "",
  )?.[1];
}

function readBearer(request: IncomingMessage): string | undefined {
  return /^Bearer ([\w-]{20,100})$/u.exec(request.headers.authorization ?? "")?.[1];
}

async function readInput(request: IncomingMessage, limit: number): Promise<Input> {
  if (!request.headers["content-type"]?.startsWith("application/json"))
    throw new LumenError("Demande refusée.", 403);
  const body = await readJsonBody(request, limit).catch(() => null);
  if (body === null || typeof body !== "object" || Array.isArray(body))
    throw new LumenError("Demande illisible.");
  return body as Input;
}

/**
 * HTTP adapter of Lumen. `device` serves the companion on a player's PC and only trusts its own
 * token, so it can sit outside the guild password. `site` serves the pages and their cookie.
 */
export function createLumenHttpHandlers(dependencies: LumenHttpDependencies) {
  const log = dependencies.log ?? console.error;
  const now = dependencies.now ?? (() => new Date());

  function storage() {
    const { accounts, store } = dependencies;
    if (!accounts || !store)
      throw new LumenError("Le stockage des parties n'est pas configuré.", 503);
    return { accounts, store };
  }

  function limitAttempts(request: IncomingMessage): void {
    if (!dependencies.allowAttempt(request))
      throw new LumenError("Trop de tentatives. Réessayez dans quelques minutes.", 429);
  }

  function setCookie(request: IncomingMessage, response: ServerResponse, token: string): void {
    const https = request.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
    const age = token ? Math.floor(WEB_SESSION_MS / 1000) : 0;
    const cookie = (path: string, value: string, seconds: number) =>
      `${COOKIE}=${value}; Path=${path}; Max-Age=${String(seconds)}; HttpOnly; SameSite=Lax${https}`;
    // The first version only covered the API: its cookie would hide the new one.
    response.appendHeader("Set-Cookie", [cookie("/", token, age), cookie("/api/lumen/", "", 0)]);
  }

  const sessions = new Map<string, { player: Promise<Player | null>; until: number }>();
  /** Sessions are read again after any change to an account. */
  const forgetSessions = () => {
    sessions.clear();
  };

  let visitsFail = false;
  /** In the background: a log that does not answer never closes the site, and is reported once. */
  function noteVisit(player: Player): void {
    dependencies.store?.noteVisit(player.id, now()).catch((error: unknown) => {
      if (!visitsFail) log(`[Visites] ${error instanceof Error ? error.message : String(error)}`);
      visitsFail = true;
    });
  }

  /** Who is browsing the site, or null. Rejects when the storage does not answer. */
  function currentPlayer(request: IncomingMessage): Promise<Player | null> {
    const token = readCookie(request);
    if (!token || !dependencies.accounts) return Promise.resolve(null);
    const time = now().getTime();
    const known = sessions.get(token);
    if (known && known.until > time) return known.player;
    const player = dependencies.accounts.findPlayer(token, "web");
    if (sessions.size >= MAX_CACHED_SESSIONS) sessions.clear();
    sessions.set(token, { player, until: time + SESSION_CACHE_MS });
    // Only a real player is remembered, never a failure or a refusal.
    player.then(
      (found) => {
        if (found) noteVisit(found);
        else sessions.delete(token);
      },
      () => {
        sessions.delete(token);
      },
    );
    return player;
  }

  async function signOut(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const token = readCookie(request);
    setCookie(request, response, "");
    if (!token || !dependencies.accounts) return;
    await dependencies.accounts.signOut(token);
    forgetSessions();
  }

  /** The signed-in player, or another one who shares their results. */
  async function readableOwner(player: Player, requested: string | null): Promise<Player> {
    if (!requested || requested === player.id) return player;
    const owner = await storage().store.findPlayer(requested);
    if (!owner?.shareStats) throw new LumenError("Ces parties ne sont pas partagées.", 403);
    return owner;
  }

  function keepRequested(matches: readonly MatchSummary[], query: URLSearchParams) {
    const days = PERIODS[query.get("period") ?? ""];
    const since = days ? new Date(now().getTime() - days * 24 * 60 * 60 * 1000).toISOString() : "";
    const event = query.get("event") ?? "";
    const source = query.get("source") ?? "";
    return matches.filter(
      (match) =>
        match.playedAt >= since &&
        (event === "" || match.event === event) &&
        (source === "" || match.event.startsWith(VEILLEE_EVENT) === (source === "veillee")),
    );
  }

  /** The report is already kept: a game this page cannot show never makes the device send it again. */
  async function showReport(playerId: string, report: VeilleeReport): Promise<void> {
    let match;
    try {
      match = toMatch(report, await dependencies.loadCards());
    } catch (error) {
      log(`[Veillée] ${report.id}: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    if (match) await storage().store.saveMatches(playerId, [match]);
  }

  async function site(
    request: IncomingMessage,
    response: ServerResponse,
    path: string,
    query: URLSearchParams,
  ): Promise<object> {
    const isRead = request.method === "GET";
    if (
      isRead &&
      path !== "/me" &&
      path !== "/players" &&
      path !== "/matches" &&
      !path.startsWith("/matches/")
    )
      throw new LumenError("Adresse inconnue.", 404);
    const { accounts, store } = storage();
    if (!isRead && request.headers["sec-fetch-site"] === "cross-site")
      throw new LumenError("Demande refusée.", 403);
    const input = isRead ? {} : await readInput(request, MAX_SMALL_BODY);
    const route = `${request.method ?? ""} ${path}`;

    if (route === "POST /email") {
      limitAttempts(request);
      await accounts.sendLink(input.email, `${dependencies.siteUrl}/matchs`);
      return {};
    }
    if (route === "POST /session") {
      limitAttempts(request);
      const { token, player } = await (input.accessToken === undefined
        ? accounts.signInWithPassword(input.email, input.password)
        : accounts.signIn(input.accessToken));
      setCookie(request, response, token);
      return { player };
    }

    const token = readCookie(request);
    const player = await accounts.findPlayer(token, "web");
    if (route === "GET /me")
      return player ? { player, devices: await accounts.listDevices(player) } : { player: null };
    if (!player || !token) throw new LumenError("Connectez-vous pour voir vos parties.", 401);

    if (route === "POST /sign-out") {
      await signOut(request, response);
      return {};
    }
    if (route === "POST /profile") {
      const updated = await accounts.updateProfile(player, input);
      forgetSessions();
      return { player: updated };
    }
    if (route === "POST /password") {
      limitAttempts(request);
      await accounts.changePassword(player, token, input.current, input.next);
      forgetSessions();
      return {};
    }
    if (route === "POST /pairing") return { code: await accounts.createPairingCode(player) };
    if (route === "POST /disconnect-devices") {
      await accounts.disconnectDevices(player);
      return {};
    }
    if (route === "POST /forget") {
      await accounts.deletePlayer(player);
      forgetSessions();
      setCookie(request, response, "");
      return {};
    }
    if (route === "GET /players")
      return {
        players: (await store.listSharingPlayers())
          .filter(({ id }) => id !== player.id)
          .map(({ id, displayName }) => ({ id, displayName })),
      };

    const [, section, id, part] = path.split("/");
    if (isRead && section === "matches") {
      const owner = await readableOwner(player, query.get("player"));
      if (id === undefined) {
        const all = await store.listMatches(owner.id);
        const matches = keepRequested(all, query);
        return {
          events: [...new Set(all.map(({ event }) => event))].sort(),
          matches: matches.map((match) => ({ ...match, day: dayOf(match.playedAt) })),
          stats: computeStats(matches),
          decks: computeDecks(matches),
        };
      }
      if (part === undefined) {
        const match = await store.findMatch(owner.id, id);
        if (!match) throw new LumenError("Partie introuvable.", 404);
        // Notes are personal, even when the results are shared.
        return owner.id === player.id
          ? { match }
          : { match: { ...match, body: { ...match.body, topic: "", note: "" } } };
      }
      if (part === "replay") {
        const replay = await store.findReplay(owner.id, id);
        return { turns: replay === null ? [] : readReplay(replay) };
      }
    }
    throw new LumenError("Adresse inconnue.", 404);
  }

  async function device(request: IncomingMessage, path: string): Promise<object> {
    const { accounts, store } = storage();
    if (request.method !== "POST") throw new LumenError("Méthode refusée.", 405);
    if (path === "/pair") {
      limitAttempts(request);
      const input = await readInput(request, MAX_SMALL_BODY);
      const { token, player } = await accounts.pairDevice(input.code, input.label);
      return { token, player: player.displayName, id: player.id };
    }
    // Checked before the body is read: strangers cannot make the server buffer uploads.
    const player = await accounts.findPlayer(readBearer(request), "device");
    if (!player) throw new LumenError("Cet appareil n'est plus connecté à DraftMaster.", 401);
    if (path === "/me") return { player: player.displayName, id: player.id };
    if (path === "/veillee") {
      const report = readReport(await readInput(request, MAX_REPORT_BODY));
      await store.saveReport(player.id, report);
      await showReport(player.id, report);
      return { saved: report.id };
    }
    if (path === "/matches") {
      const uploaded = readUpload((await readInput(request, MAX_UPLOAD_BODY)).matches);
      await store.saveMatches(player.id, uploaded);
      return { saved: uploaded.length };
    }
    if (path === "/write")
      return dependencies.coach.write(player.id, await readInput(request, MAX_FACTS_BODY));
    if (path === "/coach")
      return dependencies.coach.answer(player.id, await readInput(request, MAX_QUESTION_BODY));
    throw new LumenError("Adresse inconnue.", 404);
  }

  function handle(
    prefix: string,
    run: (
      request: IncomingMessage,
      response: ServerResponse,
      path: string,
      query: URLSearchParams,
    ) => Promise<object>,
  ) {
    return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
      const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost");
      if (!pathname.startsWith(`${prefix}/`)) return false;
      try {
        const answer = await run(request, response, pathname.slice(prefix.length), searchParams);
        sendJson(response, 200, { ok: true, ...answer });
      } catch (error) {
        const known = error instanceof LumenError;
        if (!known) log(`[Lumen] ${error instanceof Error ? error.message : String(error)}`);
        sendJson(response, known ? error.status : 500, {
          ok: false,
          error: known ? error.message : "Service indisponible. Réessayez dans un instant.",
        });
      }
      return true;
    };
  }

  return {
    currentPlayer,
    signOut,
    site: handle(SITE, site),
    device: handle(DEVICE, (request, _response, path) => device(request, path)),
  };
}
