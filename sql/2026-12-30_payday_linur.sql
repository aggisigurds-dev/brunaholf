-- Vörulínur Payday-reikninga Brunahólfs (hvað var selt). Fyllt af payday-pull, lesið af bok-hragogn. Keyrt 30.12.2026.
create table if not exists public.payday_linur (
  tilvisun text primary key,
  payday_uuid text,
  linur jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.payday_linur add column if not exists verk text;
-- efnislisti: sundurliðun úr fylgiskjali reikningsins (Efnislisti 2026), lesin einu sinni 30.12.2026 og aðeins sett þar sem summan stemmdi við reikninginn.
-- payday-pull snertir dálkinn ekki. Null = ekkert lesið; þá sýnir Heimdall reikningslínurnar sjálfar.
alter table public.payday_linur add column if not exists efnislisti jsonb;
alter table public.payday_linur enable row level security;
revoke all on public.payday_linur from anon, authenticated;
grant select, insert, update on public.payday_linur to service_role;
