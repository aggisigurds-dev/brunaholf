-- 12.12.2026 — v_stolpi_flokkun: raunveruleg flokkun Stólpa-reikninga per ár.
--
-- Hvers vegna: YFIRSÝN-spjaldið „Reikningar í kerfið" (slokkvitaeki, js/patches/556-yfirsyn-log.js) áætlaði
-- þjónustureikninga sem „allt ekki-staðgreitt í Stólpa" og sýndi 1.684 eftir. Agnar 12.12.2026: „þetta eru allt
-- búðarsölur … það á alltaf að standa akstur eða skýrslugerð á ársskoðunarreikningum". Flokkurinn er þegar til í
-- reikningar_rename_log (reikningar-rename.js les línurnar: Akstur/Skýrslugerð = úttekt, 3xx/brunakerfi = brunakerfi,
-- annað = verslun). Viewið telur einkvæm reikningsnúmer (nýjasta röð) á móti customer_documents.
--
-- Mælt við stofnun: 2023 flokkað 1.301 (þjónusta 550: 477 með stað, 73 án staðar, 0 utan kerfis; verslun 751, 739 utan
-- kerfis) · 2024 flokkað 1.581 (þjónusta 390: 356 / 34 / 0; verslun 1.191, 1.080 utan kerfis) · 2025 aðeins 416 af
-- 1.514 flokkuð · 2026 234 af 612.
--
-- Aðeins talningar, engin kúnnagögn. Lesið með service-role úr netlify/functions/kerfisyfirlit.cjs (slokkvitaeki).
-- Afturköllun: drop view if exists public.v_stolpi_flokkun;

create or replace view public.v_stolpi_flokkun with (security_invoker = true) as
with hratt as (
  select regexp_replace(coalesce(reikn_nr,''),'[^0-9]','','g') as nr, ar, flokkur, updated_at
  from public.reikningar_rename_log
  where ar is not null
),
l as (
  select distinct on (nr) nr, ar, flokkur from hratt where nr <> '' order by nr, updated_at desc
),
cd as (
  select regexp_replace(coalesce(invoice_number,''),'[^0-9]','','g') as nr,
         bool_or(fyrirtaeki_id is not null) as m_stad
  from public.customer_documents where invoice_number is not null group by 1
)
select l.ar,
  count(*)::int as flokkad,
  (count(*) filter (where l.flokkur in ('slokkvitaeki','brunakerfi')))::int as thj_alls,
  (count(*) filter (where l.flokkur in ('slokkvitaeki','brunakerfi') and cd.m_stad))::int as thj_tengt,
  (count(*) filter (where l.flokkur in ('slokkvitaeki','brunakerfi') and cd.nr is not null and not cd.m_stad))::int as thj_an_stadar,
  (count(*) filter (where l.flokkur in ('slokkvitaeki','brunakerfi') and cd.nr is null))::int as thj_utan_kerfis,
  (count(*) filter (where l.flokkur = 'verslun'))::int as verslun_alls,
  (count(*) filter (where l.flokkur = 'verslun' and cd.nr is null))::int as verslun_utan_kerfis
from l left join cd on cd.nr = l.nr
group by l.ar;

revoke all on public.v_stolpi_flokkun from anon, authenticated;
grant select on public.v_stolpi_flokkun to service_role;
