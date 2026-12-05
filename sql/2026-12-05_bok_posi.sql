-- 05.12.2026: posafærslur Teya í lokaðri töflu (aðeins þjónustulykill skrifar; innskráðir starfsmenn lesa).
-- Eldri taflan teya_faerslur (tóm) er látin ósnert.
create table public.bok_posafaerslur (like public.teya_faerslur including defaults including constraints including indexes);
alter table public.bok_posafaerslur enable row level security;
create policy bok_posafaerslur_starf_lesa on public.bok_posafaerslur for select to authenticated
  using (coalesce(auth.jwt() ->> 'rola', '') = any (array['Admin', 'Starfsmaður', 'Afgreiðsla']));
