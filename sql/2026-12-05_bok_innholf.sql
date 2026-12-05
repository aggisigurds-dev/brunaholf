-- Innhólf bókhaldsins (05.12.2026). Keyrt sem migration `bok_innholf`. Aðeins þjónustulykill (bok-innholf.js).
create table public.bok_innholf (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  nafn text not null,
  mime text,
  staerd integer not null,
  storage_path text not null unique,
  sha256 text not null,
  skyring text,
  tegund text not null default 'annad',
  stada text not null default 'bidur' check (stada in ('bidur','tilbuid')),
  nidurstada text,
  hofundur text,
  lokid_at timestamptz,
  lokid_af text,
  deleted_at timestamptz
);
create unique index bok_innholf_sha_virk on public.bok_innholf (sha256) where deleted_at is null;
alter table public.bok_innholf enable row level security;
revoke all on public.bok_innholf from anon, authenticated;
revoke all on sequence public.bok_innholf_id_seq from anon, authenticated;
