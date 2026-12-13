-- 2026-12-13 — v_tekjulidir_stolpi_linur
-- Agnar: "tól sem getur lesið fyrri hluta ársins 2026 frá stólpa reikningunum til að fá skiptinguna á hvaðan
-- tekjurnar komu". "Tekjuliðir Slökkvitækis" (slokkvitaeki/netlify/functions/_tekjulidir.cjs) les aðeins `solur`
-- (appið), sem hefst fyrst T.SL_FRA='2026-05' — Jan-Apr 2026 sýndi þar ekkert. Þetta view fóðrar
-- slokkvitaeki/netlify/functions/_tekjulidir-stolpi.cjs, sem byggir "sýndar-sölur" fyrir þá mánuði úr
-- reikningslinur (þegar lesnar beint af Stólpa-PDF-um af hleðsluáætlun-vélinni, brunaholf/hledsluaaetlun.html).
--
-- Þrengt við [2026-01-01, 2026-05-01): Agnar bað sérstaklega um "fyrri hluta ársins 2026"; eldri ár (2023-2025)
-- eru tugþúsundir lína til viðbótar sem myndu hægja á /api/tekjulidir að óþörfu (8 s tímamörk í
-- brunaholf-hliðinni, tekjulidir.js). Sama view, breikka "where" síðar ef Agnar vill fyrri ár líka.
create or replace view public.v_tekjulidir_stolpi_linur with (security_invoker = true) as
select
  s.reikn_nr, s.dags, rl.lysing, rl.magn, rl.einingaverd, rl.afslattur_pct, rl.upphaed, rl.vorunumer, rl.thjonusta, rl.tegund,
  coalesce(vt.tegund_solu, 'oflokkad') as tegund_solu
from public.stolpi_reikningar s
join public.reikningslinur rl on regexp_replace(rl.reikningur_nr, '[^0-9]', '', 'g') = regexp_replace(s.reikn_nr, '[^0-9]', '', 'g')
left join public.v_stolpi_tegund vt on regexp_replace(vt.reikn_nr, '[^0-9]', '', 'g') = regexp_replace(s.reikn_nr, '[^0-9]', '', 'g')
where s.dags >= '2026-01-01' and s.dags < '2026-05-01';

revoke all on public.v_tekjulidir_stolpi_linur from anon, authenticated;
grant select on public.v_tekjulidir_stolpi_linur to service_role;

-- Afturköllun: drop view if exists public.v_tekjulidir_stolpi_linur;
