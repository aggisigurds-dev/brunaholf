-- 2026-12-09 · Athugasemd starfsfólks á posafærslu (Teya) sem engin sala fannst fyrir.
--
-- Agnar 09.12.2026: „bæta við í tímalínuna kl. 17:05 kortafærsla 3.990 kr sem hefur gleymst að skrá inn, svo maður
-- geti kanski skráð inn hvað það var þeir sem muna". Hreyfingarlistinn (slokkvitaeki 167) sýnir óskráðar
-- kortagreiðslur og starfsmaður skrifar hvað þetta var.
--
-- Hvers vegna nýr reitur en ekki `nota`: pörunin (brunaholf _bok-teya.js → breytingar) skrifar `nota` sjálf og þurrkar
-- hana við hverja endurpörun. `starfs_nota` snertir pörunin aldrei.
--
-- Réttindi: starfsfólk (JWT rola Admin/Starfsmaður/Afgreiðsla) má uppfæra AÐEINS `starfs_nota`. Pörun, upphæð, staða og
-- allt annað er áfram aðeins skrifað af þjóninum (service role). Hver og hvenær er stimplað af grunninum.

alter table public.bok_posafaerslur
  add column if not exists starfs_nota text,
  add column if not exists starfs_nota_af text,
  add column if not exists starfs_nota_tima timestamptz;

alter table public.bok_posafaerslur drop constraint if exists bok_posafaerslur_starfs_nota_lengd;
alter table public.bok_posafaerslur add constraint bok_posafaerslur_starfs_nota_lengd check (starfs_nota is null or char_length(starfs_nota) <= 500);

-- Aðeins athugasemdareiturinn er skrifanlegur fyrir innskráð starfsfólk.
revoke update on public.bok_posafaerslur from authenticated;
grant update (starfs_nota) on public.bok_posafaerslur to authenticated;

drop policy if exists bok_posafaerslur_starf_athugasemd on public.bok_posafaerslur;
create policy bok_posafaerslur_starf_athugasemd on public.bok_posafaerslur
  for update to authenticated
  using (coalesce(auth.jwt() ->> 'rola', '') = any (array['Admin', 'Starfsmaður', 'Afgreiðsla']))
  with check (coalesce(auth.jwt() ->> 'rola', '') = any (array['Admin', 'Starfsmaður', 'Afgreiðsla']));

-- Stimpill: hver (nafn úr hub_adgangar eftir sub „hub:<id>") og hvenær — aðeins þegar athugasemdin breytist.
create or replace function public.bok_posafaerslur_starfs_nota_stimpill() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  sub text := coalesce(auth.jwt() ->> 'sub', '');
  nafn text;
begin
  if new.starfs_nota is distinct from old.starfs_nota then
    if sub like 'hub:%' and substr(sub, 5) ~ '^\d+$' then
      select coalesce(nullif(h.nafn, ''), h.notandanafn) into nafn from public.hub_adgangar h where h.id = substr(sub, 5)::bigint;
    end if;
    new.starfs_nota := nullif(btrim(new.starfs_nota), '');
    -- Starfsmaður (JWT): nafnið úr hub_adgangar ræður. Þjónninn (Bókhald, service role, ekkert sub): nafnið sem fallið sendi heldur sér.
    new.starfs_nota_af := coalesce(nafn, case when sub <> '' then sub end, nullif(btrim(new.starfs_nota_af), ''), 'kerfið');
    new.starfs_nota_tima := now();
  end if;
  return new;
end $$;

drop trigger if exists bok_posafaerslur_starfs_nota_stimpill on public.bok_posafaerslur;
create trigger bok_posafaerslur_starfs_nota_stimpill before update on public.bok_posafaerslur
  for each row execute function public.bok_posafaerslur_starfs_nota_stimpill();

-- ── Afturköllun ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- drop trigger if exists bok_posafaerslur_starfs_nota_stimpill on public.bok_posafaerslur;
-- drop function if exists public.bok_posafaerslur_starfs_nota_stimpill();
-- drop policy if exists bok_posafaerslur_starf_athugasemd on public.bok_posafaerslur;
-- revoke update (starfs_nota) on public.bok_posafaerslur from authenticated;
-- grant update on public.bok_posafaerslur to authenticated;   -- fyrri staða (RLS lokaði samt á uppfærslu)
-- alter table public.bok_posafaerslur drop constraint if exists bok_posafaerslur_starfs_nota_lengd;
-- alter table public.bok_posafaerslur drop column if exists starfs_nota_tima, drop column if exists starfs_nota_af, drop column if exists starfs_nota;
