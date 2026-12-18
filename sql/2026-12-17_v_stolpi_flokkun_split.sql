-- 17.12.2026 — v_stolpi_flokkun: skiptir thj_* upp í slökkvitæki og brunakerfi hvort fyrir sig, og
-- bætir við verslun_tengt (reiknað), svo YFIRSÝN-spjaldið „Reikningar í kerfið" (slokkvitaeki,
-- js/patches/556-yfirsyn-log.js) geti sýnt „Eftir ári" tvískipt (þjónusta/búðarsala) í stað einnar
-- hlutfallstölu kerfi_reikn/stolpi_alls sem fór yfir 100% fyrir 2025/2026 (Agnar 17.12.2026: appið
-- skráir núna búðarsölur og nýja reikninga beint, svo kerfi_reikn ber margfalt fleiri raðir en
-- Stólpa-talan fyrir þau ár — röng samanburðarstærð). Allir upprunalegu dálkarnir haldast óbreyttir
-- (thj_alls/thj_tengt/thj_an_stadar/thj_utan_kerfis eru enn summan slökkvitæki+brunakerfi).
--
-- Afturköllun: sjá sql/2026-12-12_v_stolpi_flokkun.sql fyrir upprunalegu útgáfuna (sama create or replace).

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
  (count(*) filter (where l.flokkur = 'verslun' and cd.nr is null))::int as verslun_utan_kerfis,
  (count(*) filter (where l.flokkur = 'verslun' and cd.nr is not null))::int as verslun_tengt,
  (count(*) filter (where l.flokkur = 'slokkvitaeki'))::int as uttekt_alls,
  (count(*) filter (where l.flokkur = 'slokkvitaeki' and cd.m_stad))::int as uttekt_tengt,
  (count(*) filter (where l.flokkur = 'brunakerfi'))::int as brunak_alls,
  (count(*) filter (where l.flokkur = 'brunakerfi' and cd.m_stad))::int as brunak_tengt
from l left join cd on cd.nr = l.nr
group by l.ar;

revoke all on public.v_stolpi_flokkun from anon, authenticated;
grant select on public.v_stolpi_flokkun to service_role;
