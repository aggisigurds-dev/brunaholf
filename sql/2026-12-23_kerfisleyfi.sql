-- Central license registry; apply ONLY to the owner's central database, never a customer copy.
begin;
create table if not exists public.kerfisleyfi (
  id uuid primary key,
  installation_id uuid not null unique,
  label text not null check (char_length(label) between 1 and 100),
  modules text[] not null check (cardinality(modules) between 1 and 5 and modules <@ array['kjarni','brunaholf','slokkvitaeki','heimdall','gatt']::text[]),
  state text not null check (state in ('active','paused')),
  expires_at timestamptz not null,
  credential_hash text not null check (credential_hash ~ '^[0-9a-f]{64}$'),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  created_by bigint not null,
  updated_at timestamptz not null default now(),
  updated_by bigint not null
);
create table if not exists public.kerfisleyfi_saga (
  id bigint generated always as identity primary key,
  license_id uuid not null references public.kerfisleyfi(id),
  action text not null check (action in ('insert','update')),
  actor bigint not null,
  at timestamptz not null default now(),
  snapshot jsonb not null
);
alter table public.kerfisleyfi enable row level security;
alter table public.kerfisleyfi_saga enable row level security;
revoke all on table public.kerfisleyfi, public.kerfisleyfi_saga from public, anon, authenticated, service_role;
grant select, insert, update on public.kerfisleyfi to service_role;
grant select, insert on public.kerfisleyfi_saga to service_role;
revoke all on sequence public.kerfisleyfi_saga_id_seq from public, anon, authenticated, service_role;
grant usage on sequence public.kerfisleyfi_saga_id_seq to service_role;
create or replace function public.kerfisleyfi_audit() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.kerfisleyfi_saga(license_id, action, actor, snapshot)
  values (new.id, lower(TG_OP), new.updated_by, to_jsonb(new) - 'credential_hash');
  return new;
end;
$$;
revoke all on function public.kerfisleyfi_audit() from public, anon, authenticated;
grant execute on function public.kerfisleyfi_audit() to service_role;
drop trigger if exists kerfisleyfi_audit on public.kerfisleyfi;
create trigger kerfisleyfi_audit after insert or update on public.kerfisleyfi
for each row execute function public.kerfisleyfi_audit();
commit;
