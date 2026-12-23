-- Applied on 2026-12-22 using the project migration interface.
create table if not exists public.heimdall_settings (
 id integer primary key check (id=1),
 version integer not null default 1 check (version>0),
 config jsonb not null default '{}'::jsonb check (jsonb_typeof(config)='object'),
 updated_at timestamptz not null default now(), updated_by text
);
alter table public.heimdall_settings enable row level security;
revoke all on table public.heimdall_settings from public, anon, authenticated;
grant select, update on table public.heimdall_settings to service_role;
insert into public.heimdall_settings (id) values (1) on conflict do nothing;
