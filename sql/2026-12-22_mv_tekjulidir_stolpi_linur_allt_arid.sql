-- 2026-12-22 — mv_tekjulidir_stolpi_linur nær yfir ALLT Stólpa-árið 2026 (var: dags < 2026-05-01).
-- Agnar: „Mátt reyna samræma allt“. Stólpi gaf út reikninga til 27.05.2026; Tekjuliðir og Bókhald (slokkvitaeki
-- _tekjulidir-stolpi.cjs, bokhald-stolpi.cjs) slepptu maí og sýndu lægri tölu en Rekstrarskýrslan.
-- Keyrt sem migration `mv_tekjulidir_stolpi_linur_allt_arid_2026`. v_stolpi_taeki_seld (háð mv-inu) endurgerð
-- óbreytt; réttindi óbreytt; reikningslestur_skra() endurnýjar nú mv-ið fyrir hvaða 2026-dag sem er.
do $$
declare v_def text; f_def text;
begin
  v_def := pg_get_viewdef('public.v_stolpi_taeki_seld'::regclass, true);
  drop view public.v_stolpi_taeki_seld;
  drop materialized view public.mv_tekjulidir_stolpi_linur;
  create materialized view public.mv_tekjulidir_stolpi_linur as
  select rl.id as rl_id, s.reikn_nr, s.dags, rl.lysing, rl.magn, rl.einingaverd, rl.afslattur_pct, rl.upphaed, rl.vorunumer, rl.thjonusta, rl.tegund,
    'oflokkad'::text as tegund_solu
  from public.stolpi_reikningar s
  join public.reikningslinur rl on regexp_replace(rl.reikningur_nr, '[^0-9]', '', 'g') = regexp_replace(s.reikn_nr, '[^0-9]', '', 'g')
  where s.dags >= '2026-01-01'::date;
  create unique index mv_tekjulidir_stolpi_linur_rl_id on public.mv_tekjulidir_stolpi_linur (rl_id);
  revoke all on public.mv_tekjulidir_stolpi_linur from public, anon, authenticated;
  grant all on public.mv_tekjulidir_stolpi_linur to service_role;
  grant select, insert, update, delete on public.mv_tekjulidir_stolpi_linur to stjori_lesari;
  execute 'create view public.v_stolpi_taeki_seld with (security_invoker=true) as ' || v_def;
  revoke all on public.v_stolpi_taeki_seld from public, anon, authenticated;
  grant all on public.v_stolpi_taeki_seld to service_role;
  grant select, insert, update, delete on public.v_stolpi_taeki_seld to stjori_lesari;
  select pg_get_functiondef('public.reikningslestur_skra'::regproc) into f_def;
  if position('v_dags < ''2026-05-01''' in f_def) = 0 then raise exception 'reikningslestur_skra: skilyrðið fannst ekki'; end if;
  execute replace(f_def, 'v_dags < ''2026-05-01''', 'v_dags >= ''2026-01-01''');
end $$;
