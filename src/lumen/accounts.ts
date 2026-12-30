import { createHash, randomBytes, randomInt } from "node:crypto";

import {
  LumenError,
  type EmailIdentity,
  type LumenStore,
  type Player,
  type SessionKind,
} from "./types.ts";

/** Shown until the player picks a name; nobody may keep or choose it. */
const UNNAMED = "Nouveau joueur";
const DAY_MS = 24 * 60 * 60 * 1000;
export const WEB_SESSION_MS = 90 * DAY_MS;
const DEVICE_SESSION_MS = 365 * DAY_MS;
const PAIRING_MS = 10 * 60 * 1000;
/** No 0/O, 1/I/L: the code is read on a screen and typed by hand. */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/u;

const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

/** Codes are shown as ABCD-EFGH; dashes, spaces and case do not matter when typed. */
const normalizeCode = (code: string) => code.toUpperCase().replace(/[^0-9A-Z]/gu, "");

const sameName = (a: string, b: string) => a.toLocaleLowerCase("fr") === b.toLocaleLowerCase("fr");

/** Tables, records and tournaments show this name: a player chooses it before anything else. */
export const hasName = (player: Player) => !sameName(player.displayName, UNNAMED);

function readName(value: unknown): string {
  const name = typeof value === "string" ? value.trim().replace(/\s+/gu, " ") : "";
  if (name.length < 1 || name.length > 40)
    throw new LumenError("Choisissez un nom de 1 à 40 caractères.");
  if (sameName(name, UNNAMED)) throw new LumenError("Choisissez un autre nom.");
  return name;
}

/** Sign-in by e-mail link on the site, then one-time codes to connect a Lumen device. */
export function createAccounts(dependencies: {
  readonly store: LumenStore;
  readonly identity: EmailIdentity;
  readonly now?: () => Date;
}) {
  const { store, identity } = dependencies;
  const now = dependencies.now ?? (() => new Date());

  async function openSession(playerId: string, kind: SessionKind, label: string) {
    const token = randomBytes(32).toString("base64url");
    const lifetime = kind === "web" ? WEB_SESSION_MS : DEVICE_SESSION_MS;
    await store.createSession({
      tokenHash: hash(token),
      playerId,
      kind,
      label,
      expiresAt: new Date(now().getTime() + lifetime),
    });
    return token;
  }

  return {
    async sendLink(email: unknown, returnUrl: string): Promise<void> {
      const address = typeof email === "string" ? email.trim().toLowerCase() : "";
      if (!EMAIL.test(address)) throw new LumenError("Adresse e-mail invalide.");
      await identity.sendLink(address, returnUrl);
    },

    /** Turns the proof carried by the e-mail link into a site session. */
    async signIn(accessToken: unknown): Promise<{ token: string; player: Player }> {
      const user =
        typeof accessToken === "string" && accessToken.length < 5000
          ? await identity.verify(accessToken)
          : null;
      if (!user) throw new LumenError("Lien expiré ou déjà utilisé. Demandez-en un nouveau.", 401);
      let player = await store.findPlayer(user.id);
      if (!player) {
        // The player renames themselves right after: never show the address to anyone.
        player = { id: user.id, displayName: UNNAMED, shareStats: false };
        await store.savePlayer(player);
      }
      return { token: await openSession(player.id, "web", ""), player };
    },

    findPlayer: (token: string | undefined, kind: SessionKind): Promise<Player | null> =>
      token ? store.findSessionPlayer(hash(token), kind, now()) : Promise.resolve(null),

    signOut: (token: string): Promise<void> => store.deleteSession(hash(token)),

    async updateProfile(player: Player, input: { displayName?: unknown; shareStats?: unknown }) {
      const updated: Player = {
        id: player.id,
        displayName:
          input.displayName === undefined ? player.displayName : readName(input.displayName),
        shareStats: typeof input.shareStats === "boolean" ? input.shareStats : player.shareStats,
      };
      if (!sameName(updated.displayName, player.displayName)) {
        const taken = await store.findPlayerByName(updated.displayName);
        if (taken && taken.id !== player.id)
          throw new LumenError("Ce nom est déjà pris. Choisissez-en un autre.", 409);
      }
      await store.savePlayer(updated);
      return updated;
    },

    listDevices: (player: Player) => store.listDevices(player.id, now()),
    disconnectDevices: (player: Player) => store.deleteDevices(player.id),
    deletePlayer: (player: Player) => store.deletePlayer(player.id),

    async createPairingCode(player: Player): Promise<string> {
      const code = Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]);
      const expiresAt = new Date(now().getTime() + PAIRING_MS);
      await store.createPairing(hash(code.join("")), player.id, expiresAt);
      return `${code.slice(0, 4).join("")}-${code.slice(4).join("")}`;
    },

    async pairDevice(code: unknown, label: unknown): Promise<{ token: string; player: Player }> {
      const typed = typeof code === "string" && code.length < 40 ? normalizeCode(code) : "";
      const playerId = typed ? await store.consumePairing(hash(typed), now()) : null;
      const player = playerId ? await store.findPlayer(playerId) : null;
      if (!player) throw new LumenError("Code inconnu ou expiré. Créez-en un nouveau.", 401);
      const name = typeof label === "string" ? label.trim().slice(0, 40) : "";
      return { token: await openSession(player.id, "device", name || "Lumen"), player };
    },
  };
}

export type Accounts = ReturnType<typeof createAccounts>;
