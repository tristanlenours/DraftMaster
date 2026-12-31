import type { VeilleeReport } from "../veillee/reports.ts";

/** A card as Lumen names it: English name, French name, and whether it is a land. */
export type LumenCard = readonly [en: string, fr: string, land: 0 | 1];

export type MatchResult = "V" | "D" | "N";

export interface MatchSummary {
  readonly id: string;
  readonly kind: "game" | "draft";
  readonly event: string;
  /** ISO date. */
  readonly playedAt: string;
  readonly result: MatchResult | null;
  readonly onPlay: boolean | null;
  readonly turns: number | null;
  /** Subset of "WUBRG", in that order. */
  readonly colors: string;
  readonly opponentColors: string;
  /** Opposing deck guessed or typed in Lumen; empty when unknown. */
  readonly opponent: string;
  readonly draftId: string | null;
}

export interface MatchBody {
  readonly cards: Readonly<Record<string, LumenCard>>;
  readonly hand?: readonly number[] | undefined;
  /** [turn, "PlayLand" | "CastSpell", card] */
  readonly actions?: readonly (readonly [number, string, number])[] | undefined;
  /** Of a game, or of a draft of Veillée once its deck is built. */
  readonly deck?: readonly number[] | undefined;
  readonly side?: readonly number[] | undefined;
  /** [booster, pick, pack, chosen] */
  readonly picks?:
    readonly (readonly [number, number, readonly number[], readonly number[]])[] | undefined;
  readonly topic: string;
  readonly note: string;
}

export interface MatchRecord extends MatchSummary {
  readonly body: MatchBody;
}

export interface UploadedMatch extends MatchRecord {
  /** Turn-by-turn JSON, gzip then base64. */
  readonly replay: string | null;
}

export interface Player {
  readonly id: string;
  readonly displayName: string;
  readonly shareStats: boolean;
}

export type SessionKind = "web" | "device";

export interface Device {
  readonly label: string;
  readonly createdAt: string;
}

export class LumenError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Durable storage of accounts and matches. Every read is scoped to one player. */
export interface LumenStore {
  findPlayer(id: string): Promise<Player | null>;
  /** Case does not matter. */
  findPlayerByName(displayName: string): Promise<Player | null>;
  savePlayer(player: Player): Promise<void>;
  /** Removes the player with every session, match and replay. */
  deletePlayer(id: string): Promise<void>;
  listSharingPlayers(): Promise<readonly Player[]>;
  /** Keeps the last visit of the day, for the owner of the site. */
  noteVisit(playerId: string, at: Date): Promise<void>;
  createSession(session: {
    readonly tokenHash: string;
    readonly playerId: string;
    readonly kind: SessionKind;
    readonly label: string;
    readonly expiresAt: Date;
  }): Promise<void>;
  findSessionPlayer(tokenHash: string, kind: SessionKind, now: Date): Promise<Player | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteOtherWebSessions(playerId: string, keptTokenHash: string): Promise<void>;
  listDevices(playerId: string, now: Date): Promise<readonly Device[]>;
  deleteDevices(playerId: string): Promise<void>;
  /** Replaces any earlier code of the same player. */
  createPairing(codeHash: string, playerId: string, expiresAt: Date): Promise<void>;
  /** Returns the player once; the code is then gone. */
  consumePairing(codeHash: string, now: Date): Promise<string | null>;
  saveMatches(playerId: string, matches: readonly UploadedMatch[]): Promise<void>;
  /** Newest first. */
  listMatches(playerId: string): Promise<readonly MatchSummary[]>;
  findMatch(playerId: string, id: string): Promise<MatchRecord | null>;
  findReplay(playerId: string, id: string): Promise<string | null>;
  /** What the Veillée game sent. The same report sent again replaces the earlier one. */
  saveReport(playerId: string, report: VeilleeReport): Promise<void>;
}

export interface VerifiedUser {
  readonly id: string;
  /** Accounts are shared with other sites: this one must have been given DraftMaster. */
  readonly allowed: boolean;
}

/** Proves who owns an account. Accounts are created by the owner of the site, never here. */
export interface EmailIdentity {
  /** Says nothing about addresses that have no account. */
  sendLink(email: string, returnUrl: string): Promise<void>;
  /** The verified user of a sign-in link, or null. */
  verify(accessToken: string): Promise<VerifiedUser | null>;
  /** Null when the address or the password is wrong. */
  checkPassword(email: string, password: string): Promise<VerifiedUser | null>;
  /** Asked again on every visit: withdrawing an access closes the sessions already open. */
  isAllowed(userId: string): Promise<boolean>;
  /** False, and nothing changed, when the current password is wrong. */
  changePassword(userId: string, current: string, next: string): Promise<boolean>;
}
