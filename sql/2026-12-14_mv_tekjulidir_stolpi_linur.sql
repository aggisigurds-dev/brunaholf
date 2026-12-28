-- 2026-12-14 — mv_tekjulidir_stolpi_linur
-- Agnar: "það vantar ennþá fyrri mánuðina inn í rekstrarskýrsluna" — mælt: v_tekjulidir_stolpi_linur
-- (sql/2026-12-13_v_tekjulidir_stolpi_linur.sql) mælist á 49-58 ms í beinu SQL (líka sem service_role,
-- `set role service_role; explain analyze ...`), en lifandi köll gegnum PostgREST tímdu ÍTREKAÐ út (>7s) —
-- bæði í röð og samhliða lestur (sjá slokkvitaeki/netlify/functions/tekjulidir.cjs git-sögu 13.12.2026).
-- Þrjár skýringar útilokaðar með mælingu: ekki tengjasafns-mettun, ekki RLS (service_role er bypassrls),
-- ekki fjarlægð (Netlify "dub" = Supabase "eu-west-1"). Orsökin liggur því í PostgREST/Supavisor-laginu
-- sjálfu undir álagi frá kerfinu í heild — utan seilingar þessa falls að laga beint.
--
-- LAUSN: gera viewið EFNISLEGT (MATERIALIZED) — lesturinn verður flöt röð-skönnun á fyrirfram reiknuðum
-- gögnum, engin sameining við lestur, svo PostgREST-lagið hefur ekkert flókið að plana/keyra.
create materialized view public.mv_tekjulidir_stolpi_linur as
select rl.id as rl_id, s.reikn_nr, s.dags, rl.lysing, rl.magn, rl.einingaverd, rl.afslattur_pct, rl.upphaed, rl.vorunumer, rl.thjonusta, rl.tegund,
  'oflokkad'::text as tegund_solu
from public.stolpi_reikningar s
join public.reikningslinur rl on regexp_replace(rl.reikningur_nr, '[^0-9]', '', 'g') = regexp_replace(s.reikn_nr, '[^0-9]', '', 'g')
where s.dags < '2026-05-01';

create unique index mv_tekjulidir_stolpi_linur_rl_id on public.mv_tekjulidir_stolpi_linur (rl_id);

revoke all on public.mv_tekjulidir_stolpi_linur from anon, authenticated;
grant select on public.mv_tekjulidir_stolpi_linur to service_role;

-- Endurnýjun: kallað úr reikningslestur_skra() eftir hverja línuskrift á tímabilinu sem viewið nær yfir
-- (sql/2026-12-14_reikningslestur_skra_refresh_mv.sql), svo viewið helst ferskt sjálfkrafa meðan
-- hleðsluáætlun-lesturinn er enn í gangi. Má líka keyra handvirkt: select public.refresh_tekjulidir_stolpi();
create or replace function public.refresh_tekjulidir_stolpi() returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  refresh materialized view concurrently public.mv_tekjulidir_stolpi_linur;
end $$;

-- Afturköllun: drop function if exists public.refresh_tekjulidir_stolpi();
--              drop materialized view if exists public.mv_tekjulidir_stolpi_linur;
--              (og fara aftur í v_tekjulidir_stolpi_linur í _tekjulidir-stolpi.cjs)
