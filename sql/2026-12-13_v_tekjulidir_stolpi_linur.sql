-- 2026-12-13 — v_tekjulidir_stolpi_linur
-- Agnar: "tól sem getur lesið fyrri hluta ársins 2026 frá stólpa reikningunum til að fá skiptinguna á hvaðan
-- tekjurnar komu". "Tekjuliðir Slökkvitækis" (slokkvitaeki/netlify/functions/_tekjulidir.cjs) les aðeins `solur`
-- (appið), sem hefst fyrst T.SL_FRA='2026-05' — allt fyrir það sýndi þar ekkert. Þetta view fóðrar
-- slokkvitaeki/netlify/functions/_tekjulidir-stolpi.cjs, sem byggir "sýndar-sölur" fyrir þá mánuði úr
-- reikningslinur (þegar lesnar beint af Stólpa-PDF-um af hleðsluáætlun-vélinni, brunaholf/hledsluaaetlun.html).
--
-- UPPHAFLEGA þrengt við [2026-01-01, 2026-05-01) ("fyrri hluti ársins 2026"); eldri ár voru enn ólesin þá.
--
-- BREIKKAÐ 13.12.2026 ("já getur þú það" — svar við að bæta eldri árum við): hleðsluáætlun-lesturinn er núna
-- búinn með ÖLL árin 2020-2026 (4.407/4.420 reikningar, 99,7% — 13 PDF læsast ekki, þurfa handvirkt). Því er
-- "where" breikkað í einfaldlega "allt fyrir T.SL_FRA" (< 2026-05-01), ekki aðeins 2026. Mælt áður en birt:
-- 9.675 línur, 3.136 reikningar, 90,6 m.kr. án vsk, 58 ms — öruggt, sama einfalda tveggja-taflna samtenging.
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
where s.dags < '2026-05-01';

revoke all on public.v_tekjulidir_stolpi_linur from anon, authenticated;
grant select on public.v_tekjulidir_stolpi_linur to service_role;

-- Afturköllun: drop view if exists public.v_tekjulidir_stolpi_linur; (eða fara aftur í [2026-01-01, 2026-05-01) where-ið)
