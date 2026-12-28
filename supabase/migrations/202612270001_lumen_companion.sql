-- Lumen : comptes joueurs, appareils, parties Arena et replays.
-- Tables privées : seul le serveur DraftMaster (service_role) y accède. Le projet Supabase est
-- partagé avec d'autres sites, donc aucune politique n'est ouverte à anon ni à authenticated.

create table if not exists public.lumen_players (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  share_stats boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.lumen_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  player_id uuid not null references public.lumen_players(id) on delete cascade,
  kind text not null check (kind in ('web', 'device')),
  label text not null default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists idx_lumen_sessions_player on public.lumen_sessions(player_id, kind);

create table if not exists public.lumen_pairings (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  player_id uuid not null references public.lumen_players(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists idx_lumen_pairings_player on public.lumen_pairings(player_id);

create table if not exists public.lumen_matches (
  player_id uuid not null references public.lumen_players(id) on delete cascade,
  id text not null check (id ~ '^[0-9a-f]{32}$'),
  kind text not null check (kind in ('game', 'draft')),
  event text not null default '',
  played_at timestamptz not null,
  result text check (result is null or result in ('V', 'D', 'N')),
  on_play boolean,
  turns integer check (turns is null or turns between 0 and 500),
  colors text not null default '' check (colors ~ '^W?U?B?R?G?$'),
  opponent_colors text not null default '' check (opponent_colors ~ '^W?U?B?R?G?$'),
  opponent text not null default '',
  draft_id text,
  body jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (player_id, id)
);
create index if not exists idx_lumen_matches_played
  on public.lumen_matches(player_id, played_at desc);

-- Replay tour par tour, JSON compressé en gzip puis encodé en base64.
create table if not exists public.lumen_replays (
  player_id uuid not null,
  match_id text not null,
  body text not null,
  primary key (player_id, match_id),
  foreign key (player_id, match_id)
    references public.lumen_matches(player_id, id) on delete cascade
);

alter table public.lumen_players enable row level security;
alter table public.lumen_sessions enable row level security;
alter table public.lumen_pairings enable row level security;
alter table public.lumen_matches enable row level security;
alter table public.lumen_replays enable row level security;

revoke all on table public.lumen_players, public.lumen_sessions, public.lumen_pairings,
  public.lumen_matches, public.lumen_replays from public, anon, authenticated;
grant select, insert, update, delete on table public.lumen_players, public.lumen_sessions,
  public.lumen_pairings, public.lumen_matches, public.lumen_replays to service_role;
