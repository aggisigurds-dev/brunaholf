-- 2026-12-24 — mv_tekjulidir_stolpi_linur_eldra: Stólpa-línur 2023–2025 fyrir Tekjuliði Slökkvitækis (?ar=2025).
-- Sérstakt view svo mv_tekjulidir_stolpi_linur (2026; líka lesið af bokhald-stolpi og v_stolpi_taeki_seld) sé óbreytt.
create materialized view public.mv_tekjulidir_stolpi_linur_eldra as
select rl.id as rl_id, s.reikn_nr, s.dags, rl.lysing, rl.magn, rl.einingaverd, rl.afslattur_pct, rl.upphaed, rl.vorunumer, rl.thjonusta, rl.tegund,
  'oflokkad'::text as tegund_solu
from public.stolpi_reikningar s
join public.reikningslinur rl on regexp_replace(rl.reikningur_nr, '[^0-9]', '', 'g') = regexp_replace(s.reikn_nr, '[^0-9]', '', 'g')
where s.dags >= '2023-01-01' and s.dags < '2026-01-01';
create unique index mv_tekjulidir_stolpi_linur_eldra_rl_id on public.mv_tekjulidir_stolpi_linur_eldra (rl_id);
create index mv_tekjulidir_stolpi_linur_eldra_dags on public.mv_tekjulidir_stolpi_linur_eldra (dags, rl_id);
revoke all on public.mv_tekjulidir_stolpi_linur_eldra from anon, authenticated;
grant select on public.mv_tekjulidir_stolpi_linur_eldra to service_role;

create or replace function public.refresh_tekjulidir_stolpi() returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  refresh materialized view concurrently public.mv_tekjulidir_stolpi_linur;
  refresh materialized view concurrently public.mv_tekjulidir_stolpi_linur_eldra;
end $$;
-- reikningslestur_skra(): skilyrðið var v_dags >= '2026-01-01', er nú v_dags >= '2023-01-01'.
-- Afturköllun: endurskapa refresh-fallið án seinni línunnar og drop materialized view public.mv_tekjulidir_stolpi_linur_eldra.
