-- 06.12.2026: lesnar uppgjörsskýrslur Teya (söludagar: fjöldi og sala). Lokuð tafla, aðeins þjónustulykill.
create table public.bok_teya_skyrslur (
  vidhengi_id bigint primary key,
  received_at timestamptz,
  manadarleg boolean not null default false,
  greitt_dags date,
  dagar jsonb not null default '[]'::jsonb,
  villa text,
  created_at timestamptz not null default now()
);
alter table public.bok_teya_skyrslur enable row level security;
revoke all on public.bok_teya_skyrslur from anon, authenticated;
