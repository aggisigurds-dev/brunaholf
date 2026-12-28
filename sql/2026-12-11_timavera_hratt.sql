-- Hrá gögn úr Tímaveru — ein röð per vinnufærslu, með öllu sem API-ið ber (Agnar 11.12.2026:
-- „Vill helst bara fá heildar hrá gögn inn sem síðan er hægt að filtera, sorta, sjá samantektir …
--  ef þarf, þá er hægt að láta mætinguna og tímakröfur lesa úr því frekar").
--
-- `timavera_entries` geymir aðeins dag/inn/út/klst. og lykillinn þar er samsettur (dagur|starfsmaður|verk|inn), svo
-- breytt færsla verður NÝ röð og gamla situr eftir þar til speglunin tekur hana. Hér er lykillinn auðkenni Tímaveru
-- sjálfrar: breytt færsla uppfærir SÖMU röð, breytingin fer í `saga`, og færsla sem hverfur úr Tímaveru fær `horfin`
-- í stað þess að týnast.
--
-- Skrif: netlify/functions/_timavera-hratt.js (kallað úr timavera-pull.js í hverri keyrslu, og POST action 'hratt').
-- Lestur: netlify/functions/timavera-gogn.js (aðeins innskráður stjórnandi) → síðan /timavera-gogn.html.
-- RLS Á og ENGAR reglur: aðeins service-role les og skrifar. Þetta eru starfsmannagögn.
--
-- AFTURKÖLLUN (taflan er ný, ekkert annað les hana enn):
--   drop view if exists public.v_timavera_faerslur;
--   drop table if exists public.timavera_hratt;
--   create policy "anon read worklogs" on public.timavera_worklogs for select to anon, authenticated using (true);

create table if not exists public.timavera_hratt (
  id                 bigint primary key,            -- auðkenni færslunnar í Tímaveru
  starfsmadur        text not null,
  starfsmadur_id     bigint,
  verk               text not null default '',
  verk_id            bigint,
  inn                timestamptz not null,          -- núverandi gildi (start_time)
  ut                 timestamptz,                   -- núverandi gildi (end_time); null = færslan er opin
  sek                integer,                       -- total_time
  inn_slegid         timestamptz,                   -- original_start_time: AÐEINS til þegar innstimplun var breytt
  ut_slegid          timestamptz,                   -- original_end_time:   AÐEINS til þegar útstimplun var breytt
  upphaflegt_verk_id bigint,                        -- original_project_id: til þegar færslan var færð milli verka
  buid_til_af        text,                          -- 'Employee' eða 'Company' (skrifstofan)
  stadsetning        boolean,                       -- hvort staðsetning fylgdi stimplun (ekki hvar)
  samthykkt          boolean not null default false,
  athugasemdir       jsonb not null default '[]'::jsonb,   -- [{texti, skrad, af, mynd}]
  dagur              date generated always as ((inn at time zone 'UTC')::date) stored,   -- Ísland = UTC allt árið
  klst               numeric(8,3) generated always as (round(sek / 3600.0, 3)) stored,
  fyrst_sed          timestamptz not null default now(),   -- fyrsta samstilling sem sá færsluna
  sidast_sed         timestamptz not null default now(),   -- síðasta samstilling þar sem Tímavera skilaði henni
  breytt_sed         timestamptz,                   -- síðast þegar samstilling sá tíma/verk breytast á LOKAÐRI færslu
  horfin             timestamptz,                   -- Tímavera skilar henni ekki lengur (eytt þar)
  saga               jsonb not null default '[]'::jsonb    -- [{sed, br:{reitur:[gamalt, nýtt]}}], mest 30
);

create index if not exists timavera_hratt_dagur_idx on public.timavera_hratt (dagur);
create index if not exists timavera_hratt_starfsmadur_dagur_idx on public.timavera_hratt (starfsmadur, dagur);

alter table public.timavera_hratt enable row level security;
revoke all on table public.timavera_hratt from anon, authenticated;

comment on table public.timavera_hratt is
  'Hrá gögn úr Tímaveru, ein röð per færslu (id = auðkenni Tímaveru). Skrif: _timavera-hratt.js. Lestur: /api/timavera-gogn (stjórnandi). RLS á, engar reglur. sql/2026-12-11_timavera_hratt.sql';

-- Sama lögun og timavera_entries, leidd af hráu gögnunum (án horfinna og opinna færslna). Ekkert les þetta view enn:
-- það er til svo hægt sé að bera gömlu töfluna saman við hráu gögnin og færa lesara yfir þegar Agnar ákveður.
-- EIN röð per entry_key (distinct on), eins og gamla taflan hegðar sér: sé sama færslan tvisvar í Tímaveru (sami
-- starfsmaður, verk og innstimplun upp á mínútu) telst hún einu sinni. Mælt 11.12.2026 á 38 mánuðum: viewið og gamla
-- taflan eru eins í 34 mánuðum; í fjórum (feb., apr., maí, jún. 2026) geymir gamla taflan 16 úreltar raðir, 104 klst.
-- (mest Fjarðagata 24.–27.2.2026, 12 raðir: upphaflega stimplunin OG leiðrétta færslan standa báðar).
create or replace view public.v_timavera_faerslur with (security_invoker = true) as
select distinct on (entry_key) entry_key, date, time_in, time_out, hours, employee, project, source_file, timavera_id
from (
  select to_char(h.dagur, 'YYYY-MM-DD') || '|' || lower(h.starfsmadur) || '|' || lower(h.verk) || '|' || to_char(h.inn at time zone 'UTC', 'HH24:MI') as entry_key,
         h.dagur                                        as date,
         to_char(h.inn at time zone 'UTC', 'HH24:MI')   as time_in,
         to_char(h.ut  at time zone 'UTC', 'HH24:MI')   as time_out,
         h.klst                                         as hours,
         h.starfsmadur                                  as employee,
         h.verk                                         as project,
         'timavera-hratt'::text                         as source_file,
         h.id                                           as timavera_id
  from public.timavera_hratt h
  where h.horfin is null and h.ut is not null and h.sek > 0
) x
order by entry_key, timavera_id desc;

revoke all on public.v_timavera_faerslur from anon, authenticated;

-- Gamla hrátaflan timavera_worklogs (267 færslur frá júlí 2026, hrá JSON með símanúmerum starfsmanna) bar regluna
-- „anon read worklogs" (using true): hver sem er með opinbera lykilinn gat lesið hana. Enginn framendi les hana
-- (leitað í brunaholf, slokkvitaeki og kjarna 11.12.2026); luna-bridge/timavera-fetch.js skrifar með service-role.
drop policy if exists "anon read worklogs" on public.timavera_worklogs;
