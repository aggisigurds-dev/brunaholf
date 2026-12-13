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
--
-- LAGFÆRT SAMA DAG (mælt á lifandi /api/tekjulidir): upprunalega útgáfan bætti við `left join v_stolpi_tegund` til
-- að þvinga "kerfi"-sölur í flokk 05. v_stolpi_tegund er sjálft margfaldar CTEs/raðanir (reikningar_rename_log,
-- customer_documents, reikningslinur) og undir álagi (hledsluaaetlun-lesarinn skrifar samtímis) olli þessi auka-
-- samtenging "statement timeout" gegnum PostgREST (keyrði á 200ms í beinu SQL en tímdist út úr /api/tekjulidir —
-- mismunandi álag/role). Fjarlægt: viewið er nú aðeins tveggja-taflna samtenging, á að keyra á fáum ms óháð álagi.
-- Fín-flokkunin ("kerfi" → þvinguð í 05) er fyrirvari sem þegar stendur í _tekjulidir-stolpi.cjs — án hennar lenda
-- örfáar brunakerfi-línur í 15 (annað) í stað 05 fyrir þessa mánuði, EKKI villa á heildartölunni.
create or replace view public.v_tekjulidir_stolpi_linur with (security_invoker = true) as
select
  s.reikn_nr, s.dags, rl.lysing, rl.magn, rl.einingaverd, rl.afslattur_pct, rl.upphaed, rl.vorunumer, rl.thjonusta, rl.tegund,
  'oflokkad'::text as tegund_solu
from public.stolpi_reikningar s
join public.reikningslinur rl on regexp_replace(rl.reikningur_nr, '[^0-9]', '', 'g') = regexp_replace(s.reikn_nr, '[^0-9]', '', 'g')
where s.dags >= '2026-01-01' and s.dags < '2026-05-01';

revoke all on public.v_tekjulidir_stolpi_linur from anon, authenticated;
grant select on public.v_tekjulidir_stolpi_linur to service_role;

-- Afturköllun: drop view if exists public.v_tekjulidir_stolpi_linur;
