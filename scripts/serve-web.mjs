import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { productionWorkshop, verifyWorkshop } from "./workshop-volume.mjs";
import { createServer } from "node:http";
import { readFile, readdir, stat } from "node:fs/promises";
import { join, extname, resolve, relative, isAbsolute } from "node:path";
import { promisify } from "node:util";
import {
  brotliCompress as brotliCompressCallback,
  gzip as gzipCallback,
  constants as zlibConstants,
} from "node:zlib";
import { createHmac, timingSafeEqual } from "node:crypto";
import { loadLocalEnvFiles } from "../src/config/env-files.ts";
import {
  getUnifiedLeaderboard,
  getMagiciensProfilesWithStats,
  getDeckShareData,
} from "../src/storage/cloud-leaderboard.ts";
import {
  isSupabaseConfigured,
  getCleanUrl,
  getCleanKey,
  getSupabaseServiceRoleClient,
  openSupabaseServiceRoleClient,
} from "../src/storage/supabase-client.ts";
import { getAdminDrafts, getAdminDraftById } from "../src/storage/admin-drafts.ts";
import { CardCatalog } from "../src/cards/card-catalog.ts";
import { createDailyPick } from "../src/daily-pick/daily-pick.ts";
import { createPublishedCubes } from "../src/daily-pick/cubes.ts";
import { createDailyPickHttpHandler } from "../src/daily-pick/http-handler.ts";
import { createWorkshopStore } from "../src/cube-workshop/store.ts";
import { createGuildCubes } from "../src/cube-creation/guild-cubes.ts";
import { createGuildCubesHttpHandler } from "../src/cube-creation/http-handler.ts";
import { loadCardLibrary } from "../src/cube-creation/library.ts";
import {
  createCubeDirectory,
  guildCubesDirectory,
  GUILD_CUBE_PREFIX,
} from "../src/cubes/cube-directory.ts";
import { createProxyScansHttpHandler } from "../src/proxy-scans/http-handler.ts";
import { readTranslationProviders } from "../src/proxy-scans/translate.ts";
import { cardNameToSlug } from "../src/cards/types.ts";
import { LlmRouter } from "../src/ai/llm-router.ts";
import { createAccounts, hasName } from "../src/lumen/accounts.ts";
import { createLumenCoach } from "../src/lumen/coach.ts";
import { createLumenHttpHandlers } from "../src/lumen/http-handler.ts";
import { createCardFinder } from "../src/veillee/cards.ts";
import { createSupabaseIdentity, createSupabaseLumenStore } from "../src/lumen/supabase-store.ts";
import { getAccountHtml, getGatekeeperHtml } from "./gate-pages.mjs";

loadLocalEnvFiles();

const rootDir = process.cwd();
const webDir = resolve(rootDir, "src", "web");
const reportsDir = resolve(rootDir, "reports");
const brotliCompress = promisify(brotliCompressCallback);
const gzip = promisify(gzipCallback);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

// Only these subtrees of data/ are public; sessions, records and archives stay private.
const PUBLIC_DATA_PREFIXES = [
  "cubes/",
  "cards/master-cards.json",
  "cards/proxy-scans.json",
  "cards/images/",
];

const COMPRESSIBLE_EXTENSIONS = new Set([".html", ".css", ".js", ".mjs", ".json", ".svg"]);
const compressedAssetCache = new Map();

function isInside(root, candidate) {
  const rel = relative(root, candidate);
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
}

/**
 * Maps a decoded URL pathname to a file under an allowed root, or null.
 * Rejects any traversal segment after decoding (%2F, %5C, ..).
 */
function resolveStaticFile(pathname, roots) {
  if (pathname.includes("\0")) return null;
  const segments = pathname.split(/[/\\]+/);
  if (segments.some((segment) => segment === "..")) return null;

  let root;
  let relativePath;
  if (pathname.startsWith("/data/")) {
    relativePath = pathname.slice("/data/".length);
    if (!PUBLIC_DATA_PREFIXES.some((prefix) => relativePath.startsWith(prefix))) return null;
    root = roots.dataDir;
    if (relativePath.startsWith(`cubes/${GUILD_CUBE_PREFIX}`)) {
      relativePath = relativePath.slice("cubes/".length);
      root = roots.guildCubesDir;
    }
  } else if (pathname.startsWith("/reports/")) {
    relativePath = pathname.slice("/reports/".length);
    root = roots.reportsDir;
  } else {
    relativePath = pathname.slice(1);
    root = roots.webDir;
  }

  const filePath = resolve(root, relativePath);
  return isInside(root, filePath) ? filePath : null;
}

function pickEncoding(acceptEncoding) {
  const accepted = String(acceptEncoding ?? "");
  if (/\bbr\b/.test(accepted)) return "br";
  if (/\bgzip\b/.test(accepted)) return "gzip";
  return null;
}

async function getEncodedAsset(filePath, fileStat, encoding, content) {
  const key = `${filePath}:${encoding}`;
  const cached = compressedAssetCache.get(key);
  if (cached && cached.mtimeMs === fileStat.mtimeMs && cached.size === fileStat.size) {
    return cached.body;
  }
  const body =
    encoding === "br"
      ? await brotliCompress(content, {
          params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 9 },
        })
      : await gzip(content, { level: 9 });
  compressedAssetCache.set(key, { mtimeMs: fileStat.mtimeMs, size: fileStat.size, body });
  return body;
}

function parseAllowedOrigins(value) {
  return new Set(
    String(value ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
}

function computeAuthToken(password) {
  return createHmac("sha256", "draftmaster_guild_passcode_salt_2026")
    .update(password)
    .digest("hex");
}

function verifyAuthToken(candidateToken, password) {
  if (!candidateToken || typeof candidateToken !== "string" || !password) return false;
  const expectedToken = computeAuthToken(password);
  if (candidateToken.length !== expectedToken.length) return false;
  try {
    return timingSafeEqual(Buffer.from(candidateToken), Buffer.from(expectedToken));
  } catch {
    return false;
  }
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const pair of header.split(";")) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        // Cookies are client input: an undecodable one is ignored, never fatal.
      }
    }
  }
  return cookies;
}

const MAX_LOGIN_BODY_BYTES = 16 * 1024;
const MAX_LOGIN_FAILURES = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_TRACKED_LOGIN_CLIENTS = 10_000;

class BodyTooLargeError extends Error {}

async function readJsonBody(req, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new BodyTooLargeError();
    chunks.push(chunk);
  }
  if (size === 0) return {};
  const body = Buffer.concat(chunks).toString("utf8");
  const ctype = req.headers["content-type"] || "";
  if (ctype.includes("application/x-www-form-urlencoded")) {
    return Object.fromEntries(new URLSearchParams(body).entries());
  }
  return JSON.parse(body);
}

/** Counts failed logins per client over a fixed window that starts at the first failure. */
function createLoginLimiter() {
  const failures = new Map();
  const current = (client) => {
    const entry = failures.get(client);
    if (entry && entry.expiresAt <= Date.now()) {
      failures.delete(client);
      return undefined;
    }
    return entry;
  };
  return {
    /** Seconds to wait before the next attempt; 0 when the client may try now. */
    retryAfterSeconds(client) {
      const entry = current(client);
      if (!entry || entry.count < MAX_LOGIN_FAILURES) return 0;
      return Math.max(1, Math.ceil((entry.expiresAt - Date.now()) / 1000));
    },
    recordFailure(client) {
      const entry = current(client);
      if (entry) {
        entry.count++;
        return;
      }
      // Oldest first: the map stays bounded whatever the number of addresses.
      if (failures.size >= MAX_TRACKED_LOGIN_CLIENTS) failures.delete(failures.keys().next().value);
      failures.set(client, { count: 1, expiresAt: Date.now() + LOGIN_WINDOW_MS });
    },
    clear(client) {
      failures.delete(client);
    },
  };
}

function authCookie(req, value, maxAge) {
  const isHttps = req.socket.encrypted || req.headers["x-forwarded-proto"] === "https";
  return `dm_auth=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${isHttps ? "; Secure" : ""}`;
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
  });
  res.end(JSON.stringify(data));
}

export function createRequestHandler(options = {}) {
  const sitePassword =
    options.sitePassword !== undefined ? options.sitePassword : process.env.SITE_PASSWORD;
  const isTestEnv =
    options.isTestEnv !== undefined
      ? options.isTestEnv
      : Boolean(process.env.VITEST || process.env.NODE_ENV === "test");
  const authRequired =
    options.authEnabled !== undefined
      ? Boolean(options.authEnabled && sitePassword)
      : Boolean(sitePassword && !isTestEnv);
  // Railway's edge sets X-Real-IP; anywhere else the header is client input.
  const trustProxyHeaders =
    options.trustProxyHeaders ?? Boolean(process.env.RAILWAY_ENVIRONMENT_NAME);
  const loginLimiter = createLoginLimiter();
  const handlerReportsDir = resolve(options.reportsDirectory ?? reportsDir);
  const cloud = options.workshopCloud;
  const configuredWorkshopDirectory = options.workshopDirectory ?? process.env.CUBE_WORKSHOP_DIR;
  const workshopDirectory = resolve(configuredWorkshopDirectory ?? join(rootDir, ".cube-workshop"));
  const cubeDirectory = createCubeDirectory(rootDir, workshopDirectory);
  const staticRoots = {
    dataDir: resolve(rootDir, "data"),
    guildCubesDir: guildCubesDirectory(workshopDirectory),
    reportsDir: handlerReportsDir,
    webDir,
  };
  const allowedOrigins = parseAllowedOrigins(
    options.corsAllowedOrigins ?? process.env.CORS_ALLOWED_ORIGINS,
  );
  const adminDraftsPath = options.adminDraftsPath;
  const leaderboardPath = options.leaderboardPath;
  let catalogPromise;
  const loadCatalog = async () => {
    catalogPromise ??= CardCatalog.fromFileCached(
      resolve(rootDir, "data", "cards", "master-cards.json"),
    );
    const result = await catalogPromise;
    if (!result.ok) throw new Error(result.error.message);
    return result.value;
  };
  const llm = new LlmRouter();

  const cubeCreationAi =
    options.cubeCreationAi ??
    (!isTestEnv && llm.hasConfiguredKeys()
      ? (systemPrompt, userPrompt, limits) => llm.generateJson(systemPrompt, userPrompt, limits)
      : undefined);
  const guildCubes = createGuildCubes({
    workshopDirectory,
    cloud,
    loadLibrary: () => loadCardLibrary(rootDir),
    askAi: cubeCreationAi,
  });
  const workshop = createWorkshopStore(rootDir, workshopDirectory, cubeDirectory, cloud, guildCubes.hydrate);
  const guildCubesHandler = createGuildCubesHttpHandler({
    cubes: guildCubes,
    allowChanges: authRequired,
  });
  const dailyPickHandler = createDailyPickHttpHandler({
    dailyPick: createDailyPick({
      directory: join(workshopDirectory, "daily-picks"),
      cloud,
      ...createPublishedCubes(rootDir, async (oracleId) =>
        Boolean((await loadCatalog()).getCardByOracleId(oracleId)),
      ),
      now: options.dailyPickNow ?? (() => new Date()),
    }),
    canRecord: authRequired,
  });
  // Lumen, the Arena companion: private accounts and matches, only ever in Supabase.
  const lumenClient = isTestEnv ? null : getSupabaseServiceRoleClient();
  const lumenStore =
    options.lumenStore ?? (lumenClient ? createSupabaseLumenStore(lumenClient) : undefined);
  const lumenIdentity =
    options.lumenIdentity ??
    (lumenClient ? createSupabaseIdentity(lumenClient, openSupabaseServiceRoleClient) : undefined);
  const lumenAttempts = createLoginLimiter();
  // Everyone signs in with their own account. ACCOUNT_REQUIRED=0 goes back to the guild's password,
  // for as long as the players do not all have an account.
  const accountRequired =
    authRequired &&
    Boolean(lumenStore && lumenIdentity) &&
    (options.accountRequired ?? process.env.ACCOUNT_REQUIRED !== "0");
  const lumenHandlers = createLumenHttpHandlers({
    loadCards: async () => createCardFinder(await loadCatalog()),
    store: lumenStore,
    accounts:
      lumenStore && lumenIdentity
        ? createAccounts({ store: lumenStore, identity: lumenIdentity })
        : undefined,
    coach: createLumenCoach({
      ask:
        options.lumenAsk ??
        (!isTestEnv && llm.hasConfiguredKeys()
          ? (systemPrompt, userPrompt, limits) => llm.generateText(systemPrompt, userPrompt, limits)
          : undefined),
    }),
    siteUrl: (
      options.siteUrl ??
      process.env.SITE_URL ??
      (process.env.RAILWAY_PUBLIC_DOMAIN
        ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`
        : `http://localhost:${process.env.PORT || "3000"}`)
    ).replace(/\/+$/, ""),
    allowAttempt: (req) => {
      const client =
        (trustProxyHeaders && req.headers["x-real-ip"]) || req.socket.remoteAddress || "unknown";
      if (lumenAttempts.retryAfterSeconds(client) > 0) return false;
      lumenAttempts.recordFailure(client);
      return true;
    },
  });
  const proxyScansHandler = createProxyScansHttpHandler({
    catalogPath:
      options.proxyScansCatalogPath ?? resolve(rootDir, "data", "cards", "proxy-scans.json"),
    imageCacheDir:
      options.proxyScansImageCacheDir ?? resolve(rootDir, "data", "cards", "images", "proxy-cache"),
    fontsDir: options.proxyScansFontsDir ?? resolve(rootDir, "data", "fonts"),
    fetchImpl: options.proxyScansFetch,
    workshop,
    allowChanges: authRequired,
    translation:
      authRequired && process.env.PROXY_TRANSLATION_ENABLED !== "0"
        ? (options.proxyTranslation ?? readTranslationProviders())
        : undefined,
    upscaleKey:
      authRequired && process.env.PROXY_GEMINI_ENABLED === "1"
        ? process.env.GEMINI_API_KEY
        : undefined,
    resolveCardFallback: async (oracleId, name) => {
      try {
        const catalog = await loadCatalog();
        const card =
          (oracleId ? catalog.getCardByOracleId(oracleId) : undefined) ??
          (name ? catalog.getCardByName(name) : undefined);
        if (!card) return null;
        return {
          oracleId: card.oracleId,
          slug: card.slug ?? cardNameToSlug(card.name),
          name: card.name,
          typeLine: card.typeLine,
          oracleText: card.oracleText,
          ...(card.frenchName ? { frenchName: card.frenchName } : {}),
          ...(card.frenchText ? { frenchText: card.frenchText } : {}),
        };
      } catch {
        return null;
      }
    },
  });

  const LOCKS = {
    password: {
      status: 401,
      error: "Accès refusé : mot de passe de guilde requis.",
      page: getGatekeeperHtml,
    },
    email: {
      status: 401,
      error: "Accès refusé : connectez-vous à votre compte.",
      page: () => getAccountHtml("email"),
    },
    name: {
      status: 401,
      error: "Choisissez d'abord votre nom de joueur.",
      page: () => getAccountHtml("name"),
    },
    down: { status: 503, error: "Les comptes sont indisponibles. Réessayez dans un instant." },
  };
  // What each account page needs to do its work.
  const SIGN_IN_ROUTES = new Set(["/api/lumen/site/email", "/api/lumen/site/session"]);
  const NAME_ROUTES = new Set(["/api/lumen/site/profile", "/api/lumen/site/sign-out"]);

  /** What still separates this visitor from the site, or null. */
  async function findLock(req, pathname) {
    let player = null;
    if (accountRequired) {
      try {
        player = await lumenHandlers.currentPlayer(req);
      } catch (error) {
        console.error(`[Lumen] ${error instanceof Error ? error.message : String(error)}`);
        return LOCKS.down;
      }
    }
    if (player) return hasName(player) || NAME_ROUTES.has(pathname) ? null : LOCKS.name;
    // The account replaces the guild's password: one lock, never two.
    if (accountRequired) return SIGN_IN_ROUTES.has(pathname) ? null : LOCKS.email;
    return verifyAuthToken(parseCookies(req.headers.cookie).dm_auth, sitePassword)
      ? null
      : LOCKS.password;
  }

  function refuse(req, res, pathname, lock) {
    if (pathname.startsWith("/api/")) {
      sendJson(res, lock.status, { ok: false, error: lock.error });
      return;
    }
    // Navigation web HTML
    const ext = extname(pathname).toLowerCase();
    const isPageRequest = !ext || ext === ".html" || req.headers.accept?.includes("text/html");
    if (req.method === "GET" && isPageRequest && lock.page) {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(lock.page());
      return;
    }
    // Fichiers statiques et autres requêtes non autorisées
    res.writeHead(lock.status, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(
      lock.status === 401
        ? "401 Unauthorized - Accès réservé aux membres de la guilde"
        : `${lock.status} - ${lock.error}`,
    );
  }

  return async (req, res) => {
    let url;
    let pathname;
    try {
      // The Host header is client input and never needed for routing.
      url = new URL(req.url, "http://localhost");
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("400 Bad Request");
      return;
    }

    // CORS only for explicitly allowed origins; the web app itself is same-origin.
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Idempotency-Key");
    }

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    // ==========================================
    // EXEMPT PUBLIC ENDPOINTS (Health & Auth)
    // ==========================================

    if (pathname === "/api/mtgcoachdraft/v1" && req.method === "GET") {
      try {
        const packet = await readFile(new URL("../mtgcoachdraft/v1.json", import.meta.url));
        res.writeHead(200, {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=300",
          "Content-Length": packet.length,
        });
        res.end(packet);
      } catch {
        sendJson(res, 503, { error: "MTGCoachDraft indisponible" });
      }
      return;
    }

    // Healthchecks pour Railway et monitoring d'uptime
    if ((pathname === "/health" || pathname === "/health/live") && req.method === "GET") {
      sendJson(res, 200, {
        status: "ok",
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        supabaseConfigured: isSupabaseConfigured(),
        supabaseDiagnostics: {
          hasRawUrl: Boolean(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL),
          hasRawKey: Boolean(
            process.env.SUPABASE_SERVICE_ROLE_KEY ||
            process.env.SUPABASE_ANON_KEY ||
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
            process.env.SUPABASE_KEY,
          ),
          urlResolved: Boolean(getCleanUrl()),
          keyResolved: Boolean(getCleanKey()),
        },
      });
      return;
    }

    if (pathname === "/health/ready" && req.method === "GET") {
      sendJson(res, 200, {
        status: "ready",
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Auth status
    if (pathname === "/api/auth/status" && req.method === "GET") {
      const cookies = parseCookies(req.headers.cookie);
      const player = accountRequired
        ? await lumenHandlers.currentPlayer(req).catch(() => null)
        : null;
      const isAuthed = accountRequired
        ? Boolean(player && hasName(player))
        : !authRequired || verifyAuthToken(cookies.dm_auth, sitePassword);
      sendJson(res, 200, {
        ok: true,
        protectionEnabled: authRequired,
        authenticated: isAuthed,
        accountRequired,
        playerName: isAuthed && player ? player.displayName : null,
      });
      return;
    }

    // Auth login
    if (pathname === "/api/auth/login" && req.method === "POST") {
      try {
        const client =
          (trustProxyHeaders && req.headers["x-real-ip"]) || req.socket.remoteAddress || "unknown";
        const body = await readJsonBody(req, MAX_LOGIN_BODY_BYTES);
        const submitted = typeof body.password === "string" ? body.password.trim() : "";
        if (!authRequired) {
          sendJson(res, 200, { ok: true, message: "Protection inactive." });
          return;
        }

        const retryAfter = loginLimiter.retryAfterSeconds(client);
        if (retryAfter > 0) {
          res.setHeader("Retry-After", String(retryAfter));
          sendJson(res, 429, {
            ok: false,
            error: `Trop de tentatives. Réessaie dans ${Math.ceil(retryAfter / 60)} min.`,
          });
          return;
        }

        if (submitted && verifyAuthToken(computeAuthToken(submitted), sitePassword)) {
          loginLimiter.clear(client);
          const token = computeAuthToken(sitePassword);
          const maxAge = 30 * 24 * 60 * 60; // 30 jours
          const cookieHeader = authCookie(req, token, maxAge);

          if (req.headers.accept?.includes("text/html") && !req.headers["x-requested-with"]) {
            res.writeHead(302, {
              Location: "/",
              "Set-Cookie": cookieHeader,
            });
            res.end();
            return;
          }

          res.writeHead(200, {
            "Content-Type": "application/json; charset=utf-8",
            "Set-Cookie": cookieHeader,
          });
          res.end(JSON.stringify({ ok: true, message: "Accès déverrouillé avec succès." }));
          return;
        } else {
          loginLimiter.recordFailure(client);
          sendJson(res, 401, { ok: false, error: "Mot de passe de guilde incorrect." });
          return;
        }
      } catch (error) {
        if (error instanceof BodyTooLargeError) {
          res.setHeader("Connection", "close");
          sendJson(res, 413, { ok: false, error: "Requête trop volumineuse." });
          return;
        }
        sendJson(res, 400, { ok: false, error: "Requête invalide." });
        return;
      }
    }

    // Auth logout
    if (pathname === "/api/auth/logout" && (req.method === "POST" || req.method === "GET")) {
      res.appendHeader("Set-Cookie", authCookie(req, "", 0));
      // The cookie goes in any case; an unreachable storage only keeps an unusable session.
      if (accountRequired)
        await lumenHandlers.signOut(req, res).catch((error) => {
          console.error(`[Lumen] ${error instanceof Error ? error.message : String(error)}`);
        });
      if (req.method === "GET") {
        res.writeHead(302, { Location: "/" });
        res.end();
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, message: "Déconnexion effectuée." }));
      return;
    }

    // Lumen runs on a player's PC, without the guild cookie: its own token is the key.
    if (await lumenHandlers.device(req, res)) {
      return;
    }

    // ==========================================
    // GATEKEEPER PASSCODE ENFORCEMENT
    // ==========================================
    if (authRequired) {
      const lock = await findLock(req, pathname);
      if (lock) {
        refuse(req, res, pathname, lock);
        return;
      }
    }

    // ==========================================
    // API ENDPOINTS
    // ==========================================

    if (cloud && pathname.startsWith("/data/cubes/" + GUILD_CUBE_PREFIX)) {
      try {
        await guildCubes.hydrate(pathname.split("/")[3]);
      } catch {
        sendJson(res, 503, { ok: false, error: "Cube indisponible." });
        return;
      }
    }
    if (await guildCubesHandler(req, res)) {
      return;
    }
    if (await dailyPickHandler(req, res)) {
      return;
    }
    if (await lumenHandlers.site(req, res)) {
      return;
    }
    if (await proxyScansHandler(req, res)) {
      return;
    }

    // 0b. Panthéon & Profils des 8 Magiciens
    if (pathname === "/api/magiciens" && req.method === "GET") {
      try {
        const magiciens = await getMagiciensProfilesWithStats(leaderboardPath);
        sendJson(res, 200, { ok: true, magiciens });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err.message });
      }
      return;
    }

    // 0c. Consultation / Partage d'un Deck par ID
    if (pathname.startsWith("/api/deck/") && req.method === "GET") {
      const deckId = pathname.slice("/api/deck/".length);
      try {
        const deck = await getDeckShareData(deckId, leaderboardPath);
        if (!deck) {
          sendJson(res, 404, { ok: false, error: "Deck introuvable." });
          return;
        }
        sendJson(res, 200, { ok: true, deck });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err.message });
      }
      return;
    }

    // 1. Leaderboard (Supabase ou archives locales)
    if (pathname === "/api/leaderboard" && req.method === "GET") {
      try {
        const list = await getUnifiedLeaderboard(leaderboardPath);
        sendJson(res, 200, { ok: true, entries: list });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err.message });
      }
      return;
    }

    // 2. Draft Reports Directory
    if (pathname === "/api/reports" && req.method === "GET") {
      try {
        const files = await readdir(handlerReportsDir);
        const htmlReports = files
          .filter((f) => f.endsWith(".html"))
          .map((filename) => ({
            filename,
            url: `/reports/${encodeURIComponent(filename)}`,
            isBoosters: filename.endsWith("-boosters.html"),
          }));
        sendJson(res, 200, { ok: true, reports: htmlReports });
      } catch {
        sendJson(res, 200, { ok: true, reports: [] });
      }
      return;
    }

    // 2b. Admin Drafts List
    if (pathname === "/api/admin/drafts" && req.method === "GET") {
      try {
        const drafts = await getAdminDrafts(adminDraftsPath);
        sendJson(res, 200, { ok: true, drafts });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err.message });
      }
      return;
    }

    // 2c. Admin Draft Details by ID
    if (pathname.startsWith("/api/admin/drafts/") && req.method === "GET") {
      const draftId = pathname.slice("/api/admin/drafts/".length);
      try {
        const draft = await getAdminDraftById(draftId, adminDraftsPath);
        if (!draft) {
          sendJson(res, 404, { ok: false, error: "Draft non trouvé" });
          return;
        }
        sendJson(res, 200, { ok: true, draft });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err.message });
      }
      return;
    }

    if (pathname.startsWith("/api/")) {
      sendJson(res, 404, { ok: false, error: "Adresse inconnue." });
      return;
    }

    // ==========================================
    // STATIC FILE SERVING
    // ==========================================
    // Old addresses, with or without an identifier: the page has nothing to show for them.
    if (
      req.method === "GET" &&
      /^\/(?:draft|multi|tournaments|deck-lab)(?:\/|$)/iu.test(pathname)
    ) {
      res.writeHead(302, { Location: "/" });
      res.end();
      return;
    }

    const ext = extname(pathname).toLowerCase();
    const isAppRoute = !pathname.startsWith("/data/") && !pathname.startsWith("/reports/") && !ext;
    let filePath =
      isAppRoute || pathname === "/index.html"
        ? join(webDir, "index.html")
        : resolveStaticFile(pathname, staticRoots);

    const sendNotFound = () => {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("404 Not Found");
    };
    if (!filePath) {
      sendNotFound();
      return;
    }

    try {
      let fileStat = await stat(filePath);
      if (fileStat.isDirectory()) {
        filePath = join(filePath, "index.html");
        fileStat = await stat(filePath);
      }

      const fileExt = extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[fileExt] || "application/octet-stream";
      const isDynamicAsset = fileExt === ".html" || fileExt === ".js" || fileExt === ".css";
      // Revalidate app code on each load (cheap 304 via ETag) instead of re-downloading it.
      const cacheControl = isDynamicAsset ? "no-cache" : "public, max-age=3600";
      const encoding = COMPRESSIBLE_EXTENSIONS.has(fileExt)
        ? pickEncoding(req.headers["accept-encoding"])
        : null;
      const etag = `W/"${fileStat.size.toString(16)}-${Math.trunc(fileStat.mtimeMs).toString(16)}${encoding ? `-${encoding}` : ""}"`;
      const headers = {
        "Content-Type": contentType,
        "Cache-Control": cacheControl,
        ETag: etag,
        ...(COMPRESSIBLE_EXTENSIONS.has(fileExt) ? { Vary: "Accept-Encoding" } : {}),
      };

      if (req.headers["if-none-match"] === etag) {
        res.writeHead(304, headers);
        res.end();
        return;
      }

      const content = await readFile(filePath);
      const body = encoding
        ? await getEncodedAsset(filePath, fileStat, encoding, content)
        : content;
      res.writeHead(200, {
        ...headers,
        ...(encoding ? { "Content-Encoding": encoding } : {}),
        "Content-Length": body.length,
      });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch {
      sendNotFound();
    }
  };
}

const standalone = process.argv[1]?.endsWith("serve-web.mjs");
if (standalone && process.argv.includes("--build-cards")) {
  await import("./build-master-catalog.ts");
}

const startup = {};
if (standalone && process.env.RAILWAY_SERVICE_ID && !process.env.RAILWAY_VOLUME_MOUNT_PATH &&
    process.env.CUBE_WORKSHOP_DIR && !process.argv.includes("--supabase-workshop")) {
  throw new Error("No persistent workshop configured on Railway");
}
if (standalone && process.argv.includes("--supabase-workshop")) {
  startup.workshopCloud = await productionWorkshop();
  const source = process.env.RAILWAY_VOLUME_MOUNT_PATH ? process.env.CUBE_WORKSHOP_DIR : undefined;
  if (process.env.RAILWAY_VOLUME_MOUNT_PATH && !source) throw new Error("Missing volume source");
  const count = await verifyWorkshop(startup.workshopCloud, source);
  startup.workshopDirectory = await mkdtemp(join(tmpdir(), "guild-cache-"));
  console.log("[workshop] Supabase ready, verified revisions:", count);
}
const server = createServer(createRequestHandler(startup));

const PORT = parseInt(process.env.PORT || "3000", 10);

if (standalone) {
  let stopping = false;
  function shutdown(signal) {
    if (stopping) return;
    stopping = true;
    // Leave headroom before Railway's 15-second deadline.
    const deadline = setTimeout(() => {
      console.error("HTTP drain timed out");
      server.closeAllConnections();
      process.exitCode = 1;
    }, 10000);
    deadline.unref();
    server.close(() => {
      clearTimeout(deadline);
      console.log("HTTP server closed");
    });
    console.log(`Received ${signal}, draining HTTP requests`);
  }
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  server.listen(PORT, () => {
    console.log(`\n======================================================`);
    console.log(`  DraftMaster — Serveur Web Mobile-First Actif !`);
    if (process.env.SITE_PASSWORD) {
      console.log(`  🔒 Authentification de Guilde active (Passcode requis)`);
    } else {
      console.log(`  🔓 Mode libre (SITE_PASSWORD non défini)`);
    }
    console.log(`  Ouvrez l'application dans votre navigateur :`);
    console.log(`  👉 http://localhost:${server.address().port}`);
    console.log(`======================================================\n`);
  });
}

export { server };
