import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  Device,
  EmailIdentity,
  LumenStore,
  MatchRecord,
  MatchSummary,
  Player,
} from "./types.ts";

/** PostgREST never returns more rows than this in one answer. */
const PAGE = 1000;
const SUMMARY =
  "id,kind,event,played_at,result,on_play,turns,colors,opponent_colors,opponent,draft_id";

interface PlayerRow {
  readonly id: string;
  readonly display_name: string;
  readonly share_stats: boolean;
}
interface SummaryRow {
  readonly id: string;
  readonly kind: MatchSummary["kind"];
  readonly event: string;
  readonly played_at: string;
  readonly result: MatchSummary["result"];
  readonly on_play: boolean | null;
  readonly turns: number | null;
  readonly colors: string;
  readonly opponent_colors: string;
  readonly opponent: string;
  readonly draft_id: string | null;
}

const toPlayer = (row: PlayerRow): Player => ({
  id: row.id,
  displayName: row.display_name,
  shareStats: row.share_stats,
});
const toSummary = (row: SummaryRow): MatchSummary => ({
  id: row.id,
  kind: row.kind,
  event: row.event,
  playedAt: new Date(row.played_at).toISOString(),
  result: row.result,
  onPlay: row.on_play,
  turns: row.turns,
  colors: row.colors,
  opponentColors: row.opponent_colors,
  opponent: row.opponent,
  draftId: row.draft_id,
});

interface Reply {
  readonly data: unknown;
  readonly error: { readonly message: string } | null;
}
async function rows<T>(query: PromiseLike<Reply>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(`Supabase: ${error.message}`);
  return (data ?? []) as T[];
}

/** Accounts and matches in Supabase. The client must hold the service role key. */
export function createSupabaseLumenStore(client: SupabaseClient): LumenStore {
  const players = () => client.from("lumen_players");
  const sessions = () => client.from("lumen_sessions");
  const pairings = () => client.from("lumen_pairings");
  const matches = () => client.from("lumen_matches");
  const replays = () => client.from("lumen_replays");

  return {
    async findPlayer(id) {
      const [row] = await rows<PlayerRow>(players().select().eq("id", id));
      return row ? toPlayer(row) : null;
    },
    async findPlayerByName(displayName) {
      const pattern = displayName.replace(/[\\%_]/gu, "\\$&");
      const [row] = await rows<PlayerRow>(players().select().ilike("display_name", pattern));
      return row ? toPlayer(row) : null;
    },
    async savePlayer({ id, displayName, shareStats }) {
      await rows(
        players().upsert({ id, display_name: displayName, share_stats: shareStats }).select("id"),
      );
    },
    async deletePlayer(id) {
      await rows(players().delete().eq("id", id).select("id"));
    },
    async listSharingPlayers() {
      const found = await rows<PlayerRow>(
        players().select().eq("share_stats", true).order("display_name"),
      );
      return found.map(toPlayer);
    },
    async createSession({ tokenHash, playerId, kind, label, expiresAt }) {
      await rows(
        sessions()
          .insert({
            token_hash: tokenHash,
            player_id: playerId,
            kind,
            label,
            expires_at: expiresAt.toISOString(),
          })
          .select("kind"),
      );
    },
    async findSessionPlayer(tokenHash, kind, now) {
      const [row] = await rows<{ player: PlayerRow }>(
        sessions()
          .select("player:lumen_players(id,display_name,share_stats)")
          .eq("token_hash", tokenHash)
          .eq("kind", kind)
          .gt("expires_at", now.toISOString()),
      );
      return row ? toPlayer(row.player) : null;
    },
    async deleteSession(tokenHash) {
      await rows(sessions().delete().eq("token_hash", tokenHash).select("kind"));
    },
    async listDevices(playerId, now) {
      const found = await rows<{ label: string; created_at: string }>(
        sessions()
          .select("label,created_at")
          .eq("player_id", playerId)
          .eq("kind", "device")
          .gt("expires_at", now.toISOString())
          .order("created_at"),
      );
      return found.map((row): Device => ({ label: row.label, createdAt: row.created_at }));
    },
    async deleteDevices(playerId) {
      await rows(sessions().delete().eq("player_id", playerId).eq("kind", "device").select("kind"));
    },
    async createPairing(codeHash, playerId, expiresAt) {
      await rows(pairings().delete().eq("player_id", playerId).select("player_id"));
      await rows(
        pairings()
          .insert({
            code_hash: codeHash,
            player_id: playerId,
            expires_at: expiresAt.toISOString(),
          })
          .select("player_id"),
      );
    },
    async consumePairing(codeHash, now) {
      // One statement: two devices typing the same code cannot both get it.
      const [row] = await rows<{ player_id: string }>(
        pairings()
          .delete()
          .eq("code_hash", codeHash)
          .gt("expires_at", now.toISOString())
          .select("player_id"),
      );
      return row?.player_id ?? null;
    },
    async saveMatches(playerId, uploaded) {
      if (uploaded.length === 0) return;
      const updatedAt = new Date().toISOString();
      await rows(
        matches()
          .upsert(
            uploaded.map((match) => ({
              player_id: playerId,
              id: match.id,
              kind: match.kind,
              event: match.event,
              played_at: match.playedAt,
              result: match.result,
              on_play: match.onPlay,
              turns: match.turns,
              colors: match.colors,
              opponent_colors: match.opponentColors,
              opponent: match.opponent,
              draft_id: match.draftId,
              body: match.body,
              updated_at: updatedAt,
            })),
          )
          .select("id"),
      );
      const withReplay = uploaded.flatMap(({ id, replay }) =>
        replay === null ? [] : [{ player_id: playerId, match_id: id, body: replay }],
      );
      if (withReplay.length > 0) await rows(replays().upsert(withReplay).select("match_id"));
    },
    async listMatches(playerId) {
      const found: SummaryRow[] = [];
      for (;;) {
        const page = await rows<SummaryRow>(
          matches()
            .select(SUMMARY)
            .eq("player_id", playerId)
            .order("played_at", { ascending: false })
            .order("id")
            .range(found.length, found.length + PAGE - 1),
        );
        found.push(...page);
        if (page.length < PAGE) return found.map(toSummary);
      }
    },
    async findMatch(playerId, id) {
      const [row] = await rows<SummaryRow & { body: MatchRecord["body"] }>(
        matches().select(`${SUMMARY},body`).eq("player_id", playerId).eq("id", id),
      );
      return row ? { ...toSummary(row), body: row.body } : null;
    },
    async findReplay(playerId, id) {
      const [row] = await rows<{ body: string }>(
        replays().select("body").eq("player_id", playerId).eq("match_id", id),
      );
      return row?.body ?? null;
    },
  };
}

/** E-mail links from Supabase Auth. Its own session is dropped: the site keeps its cookie. */
export function createSupabaseIdentity(client: SupabaseClient): EmailIdentity {
  return {
    async sendLink(email, returnUrl) {
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: returnUrl, shouldCreateUser: true },
      });
      if (error) throw new Error(`Supabase Auth: ${error.message}`);
    },
    async verify(accessToken) {
      const { data, error } = await client.auth.getUser(accessToken);
      if (error || !data.user.email) return null;
      await client.auth.admin.signOut(accessToken, "local");
      return { id: data.user.id, email: data.user.email };
    },
  };
}
