import { gzipSync } from "node:zlib";

import type {
  Device,
  EmailIdentity,
  LumenStore,
  Player,
  SessionKind,
  UploadedMatch,
} from "../../src/lumen/types.ts";

function without<K extends keyof UploadedMatch>(match: UploadedMatch, keys: readonly K[]) {
  const copy: Partial<UploadedMatch> = { ...match };
  for (const key of keys) Reflect.deleteProperty(copy, key);
  return copy as Omit<UploadedMatch, K>;
}

/** In-memory stand-in for Supabase, with the same scoping rules. */
export function createMemoryLumenStore(): LumenStore {
  const players = new Map<string, Player>();
  const sessions = new Map<
    string,
    { playerId: string; kind: SessionKind; expiresAt: Date; device: Device }
  >();
  const pairings = new Map<string, { playerId: string; expiresAt: Date }>();
  const matches = new Map<string, Map<string, UploadedMatch>>();
  const owned = (playerId: string) => matches.get(playerId) ?? new Map<string, UploadedMatch>();
  const done = () => Promise.resolve();

  return {
    findPlayer: (id) => Promise.resolve(players.get(id) ?? null),
    findPlayerByName: (name) =>
      Promise.resolve(
        [...players.values()].find(
          ({ displayName }) => displayName.toLowerCase() === name.toLowerCase(),
        ) ?? null,
      ),
    savePlayer(player) {
      players.set(player.id, player);
      return done();
    },
    deletePlayer(id) {
      players.delete(id);
      matches.delete(id);
      for (const [key, session] of sessions) if (session.playerId === id) sessions.delete(key);
      return done();
    },
    listSharingPlayers: () =>
      Promise.resolve([...players.values()].filter(({ shareStats }) => shareStats)),
    createSession({ tokenHash, playerId, kind, label, expiresAt }) {
      const device = { label, createdAt: new Date().toISOString() };
      sessions.set(tokenHash, { playerId, kind, expiresAt, device });
      return done();
    },
    findSessionPlayer(tokenHash, kind, now) {
      const session = sessions.get(tokenHash);
      const valid = session?.kind === kind && session.expiresAt > now;
      return Promise.resolve(valid ? (players.get(session.playerId) ?? null) : null);
    },
    deleteSession(tokenHash) {
      sessions.delete(tokenHash);
      return done();
    },
    listDevices: (playerId, now) =>
      Promise.resolve(
        [...sessions.values()]
          .filter((s) => s.playerId === playerId && s.kind === "device" && s.expiresAt > now)
          .map(({ device }) => device),
      ),
    deleteDevices(playerId) {
      for (const [key, session] of sessions)
        if (session.playerId === playerId && session.kind === "device") sessions.delete(key);
      return done();
    },
    createPairing(codeHash, playerId, expiresAt) {
      for (const [key, pairing] of pairings)
        if (pairing.playerId === playerId) pairings.delete(key);
      pairings.set(codeHash, { playerId, expiresAt });
      return done();
    },
    consumePairing(codeHash, now) {
      const pairing = pairings.get(codeHash);
      if (!pairing || pairing.expiresAt <= now) return Promise.resolve(null);
      pairings.delete(codeHash);
      return Promise.resolve(pairing.playerId);
    },
    saveMatches(playerId, uploaded) {
      const mine = owned(playerId);
      for (const match of uploaded)
        mine.set(match.id, {
          ...match,
          replay: match.replay ?? mine.get(match.id)?.replay ?? null,
        });
      matches.set(playerId, mine);
      return done();
    },
    listMatches: (playerId) =>
      Promise.resolve(
        [...owned(playerId).values()]
          .sort((a, b) => b.playedAt.localeCompare(a.playedAt))
          .map((match) => without(match, ["body", "replay"])),
      ),
    findMatch(playerId, id) {
      const match = owned(playerId).get(id);
      return Promise.resolve(match ? without(match, ["replay"]) : null);
    },
    findReplay: (playerId, id) => Promise.resolve(owned(playerId).get(id)?.replay ?? null),
  };
}

/** The "access token" of a link is the user id: enough to test what happens around it. */
export function createFakeIdentity(sent: { email: string; returnUrl: string }[] = []) {
  const identity: EmailIdentity = {
    sendLink(email, returnUrl) {
      sent.push({ email, returnUrl });
      return Promise.resolve();
    },
    verify: (accessToken) =>
      Promise.resolve(
        accessToken.startsWith("user-")
          ? { id: accessToken, email: `${accessToken}@example.test` }
          : null,
      ),
  };
  return identity;
}

export const gameId = (index: number) => index.toString(16).padStart(32, "0");

/** A game as Lumen uploads it. */
export function uploadedGame(index: number, changes: Readonly<Record<string, unknown>> = {}) {
  return {
    id: gameId(index),
    kind: "game",
    event: "CubeDraft_Powered_20261215",
    playedAt: new Date(Date.UTC(2026, 11, 20, 18, index)).toISOString(),
    result: "V",
    onPlay: true,
    turns: 14,
    colors: "UG",
    opponentColors: "WR",
    opponent: "",
    draftId: null,
    body: {
      cards: { "1": ["Island", "Île", 1], "2": ["Ouroboroid", "Ouroboroïde", 0] },
      hand: [1, 1, 2],
      actions: [
        [1, "PlayLand", 1],
        [7, "CastSpell", 2],
      ],
      deck: [1, 1, 2],
      side: [],
      topic: "Mana",
      note: "Garder une réponse.",
    },
    replay: gzipSync(
      JSON.stringify([
        {
          no: 1,
          me: true,
          frames: [
            {
              board: [
                {
                  id: 9,
                  card: 1,
                  side: "me",
                  tapped: false,
                  power: null,
                  tough: null,
                  damage: 0,
                  attack: false,
                  block: [],
                },
              ],
              hand: [1, 2],
              life: { me: 20, opp: 20 },
              events: ["Toi · terrain · Île"],
              phase: "Main1",
            },
          ],
        },
      ]),
    ).toString("base64"),
    ...changes,
  };
}
