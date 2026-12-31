import { getSupabaseClient } from "./supabase-client.ts";
import { getLeaderboard, rankLeaderboardEntries } from "./local-leaderboard.ts";
import { namedBasicLands } from "./record-types.ts";
import type { LeaderboardDeckCard, LeaderboardEntry } from "./record-types.ts";
import type { DeckArchetype, KiviatRadarScores } from "./record-types.ts";

interface MagicienProfileDto {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly nickname: string;
  readonly title: string;
  readonly quote: string;
  readonly level: string;
  readonly preferredColors: readonly string[];
  readonly avatarUrl: string;
  readonly totalDrafts: number;
  readonly bestScore: number;
  readonly trophiesCount: number;
}

interface DbDraftRecord {
  readonly id: string;
  readonly player_name: string;
  readonly overall_score: number;
  readonly archetype: DeckArchetype;
  readonly radar: KiviatRadarScores;
  readonly macro_axes: {
    readonly power: number;
    readonly synergy: number;
    readonly consistency: number;
  };
  readonly draft_duration_seconds: number;
  readonly total_duration_seconds: number;
  readonly seed: number;
  readonly cube_key: string;
  readonly is_homologated: boolean;
  readonly maindeck_cards: readonly LeaderboardDeckCard[];
  readonly basic_lands: object | null;
  readonly reports: {
    readonly walkthroughUrl: string;
    readonly boostersUrl: string;
  };
  readonly created_at: string;
}

interface DbMagicienProfile {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly nickname: string;
  readonly title: string;
  readonly quote: string;
  readonly level: string;
  readonly preferred_colors: readonly string[] | null;
  readonly avatar_url: string | null;
  readonly total_drafts: number | null;
  readonly best_score: number | null;
  readonly trophies_count: number | null;
}

const DEFAULT_MAGICIENS: readonly MagicienProfileDto[] = [
  {
    id: "nico",
    slug: "nico",
    name: "Nico",
    nickname: "Big Nixos",
    title: "Le Spike Impitoyable",
    quote: "Je prends ce qui gagne. Pas de sentiments en draft.",
    level: "elite",
    preferredColors: ["U", "B", "W"],
    avatarUrl: "https://api.dicebear.com/7.x/bottts/svg?seed=Nico&backgroundColor=0e1115",
    totalDrafts: 0,
    bestScore: 0,
    trophiesCount: 0,
  },
  {
    id: "cedric",
    slug: "cedric",
    name: "Cédric",
    nickname: "Jakko",
    title: "Meilleur Joueur de sa Génération",
    quote: "Un play propre, de la value, et la courbe parfaite. La base du beau jeu.",
    level: "elite",
    preferredColors: ["U", "R", "W"],
    avatarUrl: "https://api.dicebear.com/7.x/bottts/svg?seed=Cedric&backgroundColor=0e1115",
    totalDrafts: 0,
    bestScore: 0,
    trophiesCount: 0,
  },
  {
    id: "hugues",
    slug: "hugues",
    name: "Hugues",
    nickname: "HugE",
    title: "Turbo Rien / Le Johnny Osé",
    quote: "J'ai vu une combo avec cette saga et ce caillou. Si ça passe, c'est du génie !",
    level: "ambitious",
    preferredColors: ["U", "R", "G"],
    avatarUrl: "https://api.dicebear.com/7.x/bottts/svg?seed=Hugues&backgroundColor=0e1115",
    totalDrafts: 0,
    bestScore: 0,
    trophiesCount: 0,
  },
  {
    id: "remi",
    slug: "remi",
    name: "Rémi",
    nickname: "Le Rouxeleur",
    title: "Le Maître des Rouxelettes",
    quote: "Attends, je peux vraiment jouer ça ? C'est légal ? Bon, je prends quand même !",
    level: "medium",
    preferredColors: ["R", "G", "B"],
    avatarUrl: "https://api.dicebear.com/7.x/bottts/svg?seed=Remi&backgroundColor=0e1115",
    totalDrafts: 0,
    bestScore: 0,
    trophiesCount: 0,
  },
  {
    id: "papayou",
    slug: "papayou",
    name: "Papayou",
    nickname: "Papayourt",
    title: "Le Roi des Légendaires",
    quote: "Une légendaire, c'est toujours plus fort. Regarde cette illustration !",
    level: "ambitious",
    preferredColors: ["W", "G", "B"],
    avatarUrl: "https://api.dicebear.com/7.x/bottts/svg?seed=Papayou&backgroundColor=0e1115",
    totalDrafts: 0,
    bestScore: 0,
    trophiesCount: 0,
  },
  {
    id: "ivan",
    slug: "ivan",
    name: "Ivan",
    nickname: "Ivan le Grand",
    title: "Le Ramp Ultime & Gros Thons",
    quote: "Pourquoi payer 2 manas pour un 2/2 quand on peut poser un 8/8 piétinement tour 4 ?",
    level: "medium",
    preferredColors: ["G", "U", "R"],
    avatarUrl: "https://api.dicebear.com/7.x/bottts/svg?seed=Ivan&backgroundColor=0e1115",
    totalDrafts: 0,
    bestScore: 0,
    trophiesCount: 0,
  },
  {
    id: "theo",
    slug: "theo",
    name: "Théo",
    nickname: "Théo Reanimator",
    title: "Le Maître du Cimetière",
    quote: "Le cimetière est ma deuxième main. La défausse n'est qu'un début.",
    level: "elite",
    preferredColors: ["B", "U", "R"],
    avatarUrl: "https://api.dicebear.com/7.x/bottts/svg?seed=Theo&backgroundColor=0e1115",
    totalDrafts: 0,
    bestScore: 0,
    trophiesCount: 0,
  },
  {
    id: "titou",
    slug: "titou",
    name: "Tristan",
    nickname: "Titou",
    title: "L'Architecte du Cube & Maître Tribal",
    quote: "Chaque carte a son âme, chaque guilde a son histoire. Bienvenue dans mon cube.",
    level: "elite",
    preferredColors: ["W", "U", "B", "R", "G"],
    avatarUrl: "https://api.dicebear.com/7.x/bottts/svg?seed=Titou&backgroundColor=0e1115",
    totalDrafts: 0,
    bestScore: 0,
    trophiesCount: 0,
  },
];

function recordFromRow(row: DbDraftRecord): LeaderboardEntry {
  return {
    id: row.id,
    playerName: row.player_name,
    overallScore: row.overall_score,
    macroAxes: row.macro_axes,
    radar: row.radar,
    archetype: row.archetype,
    draftDurationSeconds: row.draft_duration_seconds,
    totalDurationSeconds: row.total_duration_seconds,
    seed: row.seed,
    cubeKey: row.cube_key,
    occurredAt: row.created_at,
    isHomologated: row.is_homologated,
    reports: row.reports,
    maindeckCards: row.maindeck_cards,
    basicLands: namedBasicLands(row.basic_lands),
  };
}

export async function getUnifiedLeaderboard(customPath?: string): Promise<LeaderboardEntry[]> {
  const supabase = customPath ? null : getSupabaseClient();
  if (supabase) {
    try {
      const response = await supabase
        .from("draft_records")
        .select("*")
        .order("overall_score", { ascending: false })
        .order("total_duration_seconds", { ascending: true })
        .limit(100);

      if (!response.error) {
        const rows = response.data as unknown as readonly DbDraftRecord[];
        if (rows.length > 0) {
          return rankLeaderboardEntries(rows.map(recordFromRow));
        }
      }
    } catch (err) {
      console.warn("⚠️ [Storage] Échec lecture Supabase leaderboard, repli local :", err);
    }
  }

  // Repli local JSON
  return getLeaderboard(customPath);
}

export async function getMagiciensProfilesWithStats(
  customPath?: string,
): Promise<MagicienProfileDto[]> {
  const supabase = customPath ? null : getSupabaseClient();
  if (supabase) {
    try {
      const response = await supabase
        .from("magiciens_profiles")
        .select("*")
        .order("best_score", { ascending: false });

      if (!response.error) {
        const rows = response.data as unknown as readonly DbMagicienProfile[];
        if (rows.length > 0) {
          return rows.map((row) => ({
            id: row.id,
            slug: row.slug,
            name: row.name,
            nickname: row.nickname,
            title: row.title,
            quote: row.quote,
            level: row.level,
            preferredColors: row.preferred_colors ?? [],
            avatarUrl:
              row.avatar_url ??
              `https://api.dicebear.com/7.x/bottts/svg?seed=${row.name}&backgroundColor=0e1115`,
            totalDrafts: row.total_drafts ?? 0,
            bestScore: row.best_score ?? 0,
            trophiesCount: row.trophies_count ?? 0,
          }));
        }
      }
    } catch (err) {
      console.warn("⚠️ [Storage] Échec lecture profils Supabase :", err);
    }
  }

  // Calcul dynamique des statistiques depuis le leaderboard local
  const localEntries = await getLeaderboard(customPath);
  return DEFAULT_MAGICIENS.map((m) => {
    const playerEntries = localEntries.filter(
      (e) =>
        e.playerName.toLowerCase().includes(m.name.toLowerCase()) ||
        e.playerName.toLowerCase().includes(m.slug.toLowerCase()) ||
        e.playerName.toLowerCase().includes(m.nickname.toLowerCase()),
    );
    const total = playerEntries.length;
    const best = total > 0 ? Math.max(...playerEntries.map((e) => e.overallScore)) : 0;
    const trophies = playerEntries.filter((e) => e.rank === 1).length;

    return {
      ...m,
      totalDrafts: total,
      bestScore: best,
      trophiesCount: trophies,
    };
  }).sort((a, b) => b.bestScore - a.bestScore);
}

export async function getDeckShareData(
  idOrSessionId: string,
  customPath?: string,
): Promise<LeaderboardEntry | null> {
  // The value comes from the address bar and enters a filter: no comma, dot or parenthesis.
  if (!/^[\w-]{1,128}$/u.test(idOrSessionId)) return null;
  const supabase = customPath ? null : getSupabaseClient();
  if (supabase) {
    try {
      const response = await supabase
        .from("draft_records")
        .select("*")
        .or(`id.eq.${idOrSessionId},session_id.eq.${idOrSessionId}`)
        .maybeSingle();

      const row = response.error ? null : (response.data as DbDraftRecord | null);
      if (row) return recordFromRow(row);
    } catch (err) {
      console.warn("⚠️ [Storage] Échec récupération share deck Supabase :", err);
    }
  }

  // Repli local
  const entries = await getLeaderboard(customPath);
  return entries.find((e) => e.id === idOrSessionId) ?? null;
}
