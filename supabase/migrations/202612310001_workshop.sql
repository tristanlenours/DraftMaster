begin;
create table public.workshop_documents (
  scope text not null,
  folder text not null,
  name text not null,
  body text not null check (jsonb_typeof(body::jsonb) = 'object'),
  version integer not null default 1 check (version > 0),
  primary key (scope, folder, name)
);
alter table public.workshop_documents enable row level security;
revoke all on public.workshop_documents from anon, authenticated, public;
grant select, insert, update, delete on public.workshop_documents to service_role;
commit;
