-- Veillée : parties, drafts et pannes envoyés par le client de jeu d'un joueur.
-- Mêmes comptes et même règle que Lumen : seul le serveur DraftMaster (service_role) y accède.
-- Supprimer un joueur supprime tout ce qu'il a envoyé.

create table if not exists public.veillee_reports (
  player_id uuid not null references public.lumen_players(id) on delete cascade,
  id text not null check (id ~ '^[0-9a-f]{32}$'),
  kind text not null check (kind in ('game', 'draft', 'crash')),
  -- Version du client, pour savoir si un défaut a été vu avant ou après sa correction.
  build text not null check (char_length(build) between 1 and 60),
  played_at timestamptz not null,
  -- Résumé lisible sans ouvrir le journal : résultat, note, moments signalés, fluidité, machine.
  summary jsonb not null default '{}'::jsonb,
  -- Journal brut, compressé en gzip puis encodé en base64.
  body text not null check (char_length(body) <= 1500000),
  updated_at timestamptz not null default now(),
  primary key (player_id, id)
);
create index if not exists idx_veillee_reports_updated on public.veillee_reports(updated_at);

-- Images des moments que le joueur a signalés, JPEG encodé en base64.
create table if not exists public.veillee_images (
  player_id uuid not null,
  report_id text not null,
  rank integer not null check (rank between 1 and 99),
  body text not null check (char_length(body) <= 1500000),
  primary key (player_id, report_id, rank),
  foreign key (player_id, report_id)
    references public.veillee_reports(player_id, id) on delete cascade
);

alter table public.veillee_reports enable row level security;
alter table public.veillee_images enable row level security;

revoke all on table public.veillee_reports, public.veillee_images from public, anon, authenticated;
grant select, insert, update, delete on table public.veillee_reports, public.veillee_images
  to service_role;
