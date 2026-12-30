-- 2026-11-29 · EIN HEIMILD UM STÖÐU STAÐAR — v_stadur_stada, v_stadur_osamraemi, stadur_atburdir
--
-- Tilefni (Agnar 29.11.2026, fullnaðarheimild): rekstrarfélög, ársskoðun, brunakerfisskoðun, þjónustugátt,
-- dagsetningar, mánuðir, skýrslur, reikningar og samskipti ráku í sundur af því að sama staðreyndin bjó á
-- fimm stöðum og hver lesari átti sína forgangsröð. Mælt 29.11.2026: 238 af 644 stöðum í þjónustu með tvö
-- eða fleiri ólík gildi á skoðunarmánuði eftir heimild; prófíll (199) las ekki reikningsmánuðinn sem listinn
-- (153) las; gáttin las v_next_inspection sem var sín eigin keðja.
--
-- Þetta skjal býr til:
--   1. stadur_atburdir            — atburðabókin (ledger): hver skoðun, skýrsla, reikningur, sala, samningur,
--                                   handvirk yfirskrift … ein röð, með uppruna. Bakfyllt úr núverandi töflum,
--                                   einkvæm á (tegund, heimild_tafla, heimild_id) svo bakfylling er endurkeyranleg.
--   2. stadur_atburdir_bakfylla() — idempotent bakfylling (cron á nóttunni).
--   3. v_stadur_stada             — EIN röð per lifandi stað: mánuður með heimild, ár skýrslu/reiknings, tæki,
--                                   brunakerfi, samningur, gátt, samskipti, og listi ósamræmis.
--                                   MÁNAÐARREGLAN (óbreytt regla 153, 16.07.2026 + 312, Agnar): handvirk yfirskrift >
--                                   geymt blob-gildi > nýjasta skýrsla > nýjasti úttektarreikningur. Tæki (next_insp)
--                                   eru ALDREI mánuðurinn (Agnar: „virk tæki hafa enga þýðingu … skýrsla og invoice
--                                   ráða alltaf") — þau standa til hliðar í manudur_taeki / manudur_agiskun.
--   4. v_stadur_osamraemi         — ein röð per (staður, ósamræmisflokkur): bakfyllingar- og lagfæringarlistinn.
--   5. v_next_inspection          — ENDURSKILGREINT sem lestur úr v_stadur_stada (gáttin og vikupósturinn lesa hana).
--   6. stadur_osamraemi_saga + stadur_osamraemi_maela() — dagleg talning per flokk (sést hvort rekur saman eða sundur).
--
-- AFTURKÖLLUN (í þessari röð):
--   select cron.unschedule('stadur-atburdir-bakfylla'); select cron.unschedule('stadur-osamraemi-maela');
--   drop view if exists v_stadur_osamraemi;
--   -- v_next_inspection: endurskapa gömlu skilgreininguna (hún er geymd neðst í þessu skjali, kafli R).
--   drop view if exists v_stadur_stada;
--   drop function if exists stadur_osamraemi_maela(); drop table if exists stadur_osamraemi_saga;
--   drop function if exists stadur_atburdir_bakfylla(); drop table if exists stadur_atburdir;
--
-- Engu er eytt, engri töflu breytt. Aðeins bætt við og eitt view endurskilgreint með sömu dálkum.
--
-- KEYRT LIVE 29.11.2026 í þremur Supabase-migrations: stadur_stada_ein_heimild · stadur_stada_bakfylla_fix_og_taeki_count
-- (út-breyta bakfylla() endurnefnd, taeki_count/count_source aftast) · stadur_stada_osammala_regla (reikningur mánuðinn
-- eftir skoðun er venja, ekki misræmi). Þessi skrá er LOKASTAÐAN. Bakfylling 29.11.: 8.772 atburðir.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Atburðabókin
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.stadur_atburdir (
  id             bigserial primary key,
  fyrirtaeki_id  bigint not null,
  tegund         text   not null,   -- skodun_slokkvitaeki · skodun_brunakerfi · skyrsla · skyrsla_brunakerfi · reikningur · sala · samningur
                                    -- · yfirskrift_manudur · ar_handvirkt · postur · thjonusta_byrjar · thjonusta_haettir
  dags           date,              -- dagsetning atburðar (null ef aðeins ár/mánuður er þekkt)
  ar             integer,
  manudur        smallint,
  heimild        text   not null,   -- skyrsla · reikningur · sala · taeki · blob · handvirkt · payday · stolpi · samningur · postur
  heimild_tafla  text   not null,   -- taflan sem röðin er lesin úr
  heimild_id     text   not null,   -- lykill þar (texti svo uuid/bigint/jsonb-lykill passi)
  upphaed        numeric,
  taeki_fjoldi   integer,
  gogn           jsonb,
  skrad_af       text,
  skrad_at       timestamptz not null default now(),
  constraint stadur_atburdir_einkvaemt unique (tegund, heimild_tafla, heimild_id)
);
create index if not exists stadur_atburdir_fid_idx on public.stadur_atburdir (fyrirtaeki_id, tegund, dags desc);
comment on table public.stadur_atburdir is 'Atburðabók staðar (29.11.2026): hver skoðun, skýrsla, reikningur, sala, samningur, handvirk yfirskrift. Bakfyllt með stadur_atburdir_bakfylla(); einkvæm á (tegund, heimild_tafla, heimild_id).';

alter table public.stadur_atburdir enable row level security;
drop policy if exists stadur_atburdir_lesa on public.stadur_atburdir;
create policy stadur_atburdir_lesa on public.stadur_atburdir for select to authenticated using (true);
grant select on public.stadur_atburdir to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Bakfylling — idempotent, keyrð á nóttunni
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.stadur_atburdir_bakfylla()
returns table (atburdur text, nyjar bigint)
language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  -- skýrslur (úttektarskýrslur og brunakerfisskýrslur úr Drive-hryggnum)
  insert into stadur_atburdir (fyrirtaeki_id, tegund, dags, ar, manudur, heimild, heimild_tafla, heimild_id, taeki_fjoldi, gogn)
  select d.fyrirtaeki_id, case when d.doc_type='brunakerfi' then 'skyrsla_brunakerfi' else 'skyrsla' end,
         d.doc_date, coalesce(d.year, extract(year from d.doc_date)::int),
         coalesce(a.inspect_month, extract(month from d.doc_date)::smallint),
         'skyrsla', 'customer_documents', d.id::text, coalesce(a.total_devices, d.skyrsla_taeki_alls),
         jsonb_build_object('drive_file_id', d.drive_file_id, 'file_name', d.file_name, 'is_duplicate', coalesce(d.is_duplicate,false))
  from customer_documents d left join arsskodun_report_facts a on a.source_doc_id = d.id
  where d.fyrirtaeki_id is not null and d.doc_type in ('uttektarskyrsla','brunakerfi')
  on conflict (tegund, heimild_tafla, heimild_id) do nothing;
  get diagnostics n = row_count; atburdur := 'skyrsla'; nyjar := n; return next;

  -- reikningar (skjöl)
  insert into stadur_atburdir (fyrirtaeki_id, tegund, dags, ar, manudur, heimild, heimild_tafla, heimild_id, upphaed, taeki_fjoldi, gogn)
  select d.fyrirtaeki_id, 'reikningur', coalesce(d.doc_date, u.invoice_date), coalesce(d.year, u.invoice_year),
         coalesce(u.inspect_month, extract(month from coalesce(d.doc_date, u.invoice_date))::smallint),
         'reikningur', 'customer_documents', d.id::text, d.amount, u.total_devices,
         jsonb_build_object('invoice_number', coalesce(d.invoice_number, u.invoice_number), 'vidskiptategund', d.vidskiptategund, 'is_duplicate', coalesce(d.is_duplicate,false))
  from customer_documents d left join uttekt_reikningur_facts u on u.doc_id = d.id
  where d.fyrirtaeki_id is not null and d.doc_type = 'reikningur'
  on conflict (tegund, heimild_tafla, heimild_id) do nothing;
  get diagnostics n = row_count; atburdur := 'reikningur'; nyjar := n; return next;

  -- sölur appsins (úttektarsölur og aðrar) — staðurinn er customer_id
  insert into stadur_atburdir (fyrirtaeki_id, tegund, dags, ar, manudur, heimild, heimild_tafla, heimild_id, upphaed, gogn)
  select s.customer_id, 'sala', s.created_at::date, extract(year from s.created_at)::int, extract(month from s.created_at)::smallint,
         'sala', 'solur', s.id::text, s.samtals,
         jsonb_build_object('num', s.num, 'vidskiptategund', s.vidskiptategund, 'status', s.status, 'is_credit', coalesce(s.is_credit,false), 'krafa_sent_at', s.krafa_sent_at)
  from solur s where s.customer_id is not null and coalesce(s.status,'') <> 'void'
  on conflict (tegund, heimild_tafla, heimild_id) do nothing;
  get diagnostics n = row_count; atburdur := 'sala'; nyjar := n; return next;

  -- skoðun slökkvitækja: einn atburður per (staður, dagsetning) úr last_insp tækjanna
  insert into stadur_atburdir (fyrirtaeki_id, tegund, dags, ar, manudur, heimild, heimild_tafla, heimild_id, taeki_fjoldi)
  select u.fyrirtaeki_id, 'skodun_slokkvitaeki', u.last_insp, extract(year from u.last_insp)::int, extract(month from u.last_insp)::smallint,
         'taeki', 'uttaeki', u.fyrirtaeki_id::text || ':' || u.last_insp::text, count(*)
  from uttaeki u where u.fyrirtaeki_id is not null and u.last_insp is not null and coalesce(u.status,'') <> 'urelt'
  group by u.fyrirtaeki_id, u.last_insp
  on conflict (tegund, heimild_tafla, heimild_id) do nothing;
  get diagnostics n = row_count; atburdur := 'skodun_slokkvitaeki'; nyjar := n; return next;

  -- brunakerfisskýrslur sem appið skrifar sjálft
  insert into stadur_atburdir (fyrirtaeki_id, tegund, dags, ar, heimild, heimild_tafla, heimild_id, gogn)
  select b.fyrirtaeki_id, 'skodun_brunakerfi', b.created_at::date, b.year, 'skyrsla', 'brunakerfi_skyrslur', b.id::text,
         jsonb_build_object('uttekt_nr', b.uttekt_nr, 'status', b.status, 'doc_id', b.doc_id)
  from brunakerfi_skyrslur b where b.fyrirtaeki_id is not null
  on conflict (tegund, heimild_tafla, heimild_id) do nothing;
  get diagnostics n = row_count; atburdur := 'skodun_brunakerfi'; nyjar := n; return next;

  -- þjónustusamningar
  insert into stadur_atburdir (fyrirtaeki_id, tegund, dags, ar, heimild, heimild_tafla, heimild_id, upphaed, gogn)
  select t.company_id, 'samningur', coalesce(t.signed_at, t.created_at::date), extract(year from coalesce(t.signed_at, t.created_at))::int,
         'samningur', 'thjonustusamningar', t.id::text, t.upphaed_an_vsk,
         jsonb_build_object('status', t.status, 'thjonusta', t.thjonusta, 'tidni_man', t.tidni_man, 'next_due', t.next_due)
  from thjonustusamningar t where t.company_id is not null
  on conflict (tegund, heimild_tafla, heimild_id) do nothing;
  get diagnostics n = row_count; atburdur := 'samningur'; nyjar := n; return next;

  -- handvirkar yfirskriftir úr blobbinu: mánuður sem Agnar valdi (inspect_month_manual) og „skoðað <ár>" án skjals
  insert into stadur_atburdir (fyrirtaeki_id, tegund, ar, manudur, heimild, heimild_tafla, heimild_id, gogn)
  select (e.k)::bigint, 'yfirskrift_manudur', null, (e.v->>'inspect_month')::smallint, 'handvirkt', 'app_settings.arsskodun_customers',
         e.k || ':inspect_month:' || (e.v->>'inspect_month'),
         jsonb_build_object('inspect_month_manual', true, 'month_src', e.v->>'month_src')
  from app_settings s, lateral jsonb_each(s.settings->'arsskodun_customers') e(k, v)
  where jsonb_typeof(e.v)='object' and e.k ~ '^\d+$' and (e.v->>'inspect_month_manual')::boolean
    and (e.v->>'inspect_month') ~ '^\d+$' and (e.v->>'inspect_month')::int between 1 and 12
  on conflict (tegund, heimild_tafla, heimild_id) do nothing;
  get diagnostics n = row_count; atburdur := 'yfirskrift_manudur'; nyjar := n; return next;

  insert into stadur_atburdir (fyrirtaeki_id, tegund, ar, heimild, heimild_tafla, heimild_id)
  select (e.k)::bigint, 'ar_handvirkt', (e.v->>'last_year_inspected')::int, 'blob', 'app_settings.arsskodun_customers',
         e.k || ':last_year_inspected:' || (e.v->>'last_year_inspected')
  from app_settings s, lateral jsonb_each(s.settings->'arsskodun_customers') e(k, v)
  where jsonb_typeof(e.v)='object' and e.k ~ '^\d+$' and (e.v->>'last_year_inspected') ~ '^\d{4}$'
  on conflict (tegund, heimild_tafla, heimild_id) do nothing;
  get diagnostics n = row_count; atburdur := 'ar_handvirkt'; nyjar := n; return next;

  -- þjónustusaga (efni úr skýrslum/reikningum/sölum: hlaðin, yfirfarin, ný per ár)
  insert into stadur_atburdir (fyrirtaeki_id, tegund, ar, heimild, heimild_tafla, heimild_id, taeki_fjoldi, gogn)
  select t.fyrirtaeki_id, 'thjonusta_taeki', t.ar, coalesce(t.heimild,'skyrsla'), 'thjonustusaga', t.id::text, t.taeki,
         jsonb_build_object('tegund', t.tegund, 'yfirfarin', t.yfirfarin, 'hladin', t.hladin, 'ny', t.ny, 'tilvisun', t.tilvisun)
  from thjonustusaga t where t.fyrirtaeki_id is not null
  on conflict (tegund, heimild_tafla, heimild_id) do nothing;
  get diagnostics n = row_count; atburdur := 'thjonusta_taeki'; nyjar := n; return next;
  return;
end $$;
revoke all on function public.stadur_atburdir_bakfylla() from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. v_stadur_stada — EIN röð per lifandi stað
-- ─────────────────────────────────────────────────────────────────────────────
create or replace view public.v_stadur_stada as
with blob as (
  select settings->'arsskodun_customers' b, settings->'brunakerfi_customers' bk from app_settings order by id limit 1
), bl as (
  select f.id fid,
         case when jsonb_typeof(blob.b->(f.id::text))='object' then blob.b->(f.id::text) else '{}'::jsonb end v,
         case when jsonb_typeof(blob.bk->(f.id::text))='object' then blob.bk->(f.id::text) else null end bv
  from fyrirtaeki f cross join blob
), th as (   -- thjonusta(slokkvitaeki) — SANNLEIKURINN um mánuð og þjónustustöðu síðan 29.11.2026; blobbið er varaleið fyrir raðir sem vantar
  select fyrirtaeki_id, i_thjonustu, manudur::int manudur, manudur_heimild from thjonusta where kerfi = 'slokkvitaeki'
), thb as (  -- thjonusta(brunavidvorunarkerfi)
  select fyrirtaeki_id, i_thjonustu, manudur::int manudur from thjonusta where kerfi = 'brunavidvorunarkerfi'
), thk as (  -- allar þjónustur staðarins
  select t.fyrirtaeki_id, array_agg(t.kerfi order by k.rod) filter (where t.i_thjonustu) thjonustur
  from thjonusta t join kerfi k on k.kodi = t.kerfi group by 1
), rf as (   -- nýjasta skýrslustaðreynd (ein röð per stað í dag; röðun ver gegn tvítökum) — sama og v_stadur_yfirlit.rf
  select distinct on (fyrirtaeki_id) fyrirtaeki_id, inspect_month, report_year, total_devices, source_doc_id,
         (select coalesce(sum(e.v::integer),0) from jsonb_each_text(coalesce(equipment,'{}'::jsonb)) e(k,v) where e.v ~ '^\d+$') eq_total
  from arsskodun_report_facts where fyrirtaeki_id is not null
  order by fyrirtaeki_id, report_year desc nulls last, parsed_at desc nulls last
), rfm as (  -- nýjasta skýrsla sem BER mánuð
  select distinct on (fyrirtaeki_id) fyrirtaeki_id, inspect_month::int inspect_month
  from arsskodun_report_facts where fyrirtaeki_id is not null and inspect_month between 1 and 12
  order by fyrirtaeki_id, report_year desc nulls last, parsed_at desc nulls last
), ri as (   -- nýjasti úttektarreikningur sem ber mánuð (kreditfærðir Stólpa-reikningar undanskildir)
  select distinct on (u.fyrirtaeki_id) u.fyrirtaeki_id, u.inspect_month::int inspect_month, u.invoice_year, u.invoice_number, u.total_devices
  from uttekt_reikningur_facts u
  where u.fyrirtaeki_id is not null and u.inspect_month between 1 and 12
    and not exists (select 1 from stolpi_reikningar s where s.reikn_nr = regexp_replace(u.invoice_number, '\D', '', 'g') and s.stada in ('kreditfaert','kreditreikningur'))
  order by u.fyrirtaeki_id, u.invoice_date desc nulls last, u.invoice_year desc nulls last
), rix as (  -- NÁKVÆMLEGA v_stadur_yfirlit.ri: nýjasti reikningur eftir ÁRI, kreditfærðir undanskildir — ber reikningsfacts_ar og tækin í taeki_count
  select distinct on (u.fyrirtaeki_id) u.fyrirtaeki_id, u.invoice_year, u.total_devices
  from uttekt_reikningur_facts u
  where u.fyrirtaeki_id is not null
    and not exists (select 1 from stolpi_reikningar s where s.reikn_nr = regexp_replace(u.invoice_number, '\D', '', 'g') and s.stada in ('kreditfaert','kreditreikningur'))
  order by u.fyrirtaeki_id, u.invoice_year desc nulls last
), riy as (
  select fyrirtaeki_id, max(invoice_year) ar, (array_agg(invoice_number order by invoice_date desc nulls last))[1] nr
  from uttekt_reikningur_facts where fyrirtaeki_id is not null group by 1
), dsk as (
  select fyrirtaeki_id, max(year) ar, count(*) n from customer_documents
  where doc_type='uttektarskyrsla' and fyrirtaeki_id is not null and not coalesce(is_duplicate,false) group by 1
), drk as (
  select fyrirtaeki_id, max(year) ar from customer_documents
  where doc_type='reikningur' and fyrirtaeki_id is not null and not coalesce(is_duplicate,false)
    and coalesce(vidskiptategund,'') not in ('brunakerfi','vatnsudakerfi') group by 1
), dbk as (
  select fyrirtaeki_id, max(year) ar, count(*) n from customer_documents
  where doc_type='brunakerfi' and fyrirtaeki_id is not null and not coalesce(is_duplicate,false) group by 1
), bks as (
  select fyrirtaeki_id, max(year) ar from brunakerfi_skyrslur where fyrirtaeki_id is not null group by 1
), sl as (
  select customer_id fid, max(created_at)::date sidast, max(extract(year from created_at))::int ar, count(*) n
  from solur where customer_id is not null and coalesce(status,'')<>'void' and coalesce(vidskiptategund,'') ilike '%uttekt%' group by 1
), tk as (
  select fyrirtaeki_id, count(*) n, max(last_insp) sidasta, min(next_insp) naesta,
         count(distinct extract(month from next_insp)) nm
  from uttaeki where fyrirtaeki_id is not null and coalesce(status,'')<>'urelt' group by 1
), pr as (
  select fyrirtaeki_id, max(year) filter (where status='klarad') klarad_ar from document_pairs
  where service_type='uttekt' and fyrirtaeki_id is not null group by 1
), sg as (
  select company_id, bool_or(status='virkur') virkur, max(signed_at) signed from thjonustusamningar where company_id is not null group by 1
), pu as (
  select base_id, count(*) n from portal_users where active group by 1
), bru_k as (
  select fyrirtaeki_id, bool_or(til_stadar='ja') til_stadar from stadur_kerfi where kerfi='brunavidvorunarkerfi' group by 1
), ktn as (
  select regexp_replace(kennitala,'\D','','g') k, count(*) n,
         count(*) filter (where stadur_nr is null) an_nr
  from fyrirtaeki where deleted_at is null and coalesce(kennitala,'')<>'' group by 1
), tvi as (
  select regexp_replace(kennitala,'\D','','g') k, coalesce(stadur_nr,1) nr from fyrirtaeki
  where deleted_at is null and coalesce(kennitala,'')<>'' group by 1,2 having count(*)>1
), m as (  -- geymdi mánuðurinn: thjonusta fyrst, blobbið varaleið (þau eru samstillt með kveikjum)
  select bl.fid,
    coalesce(th.manudur,
             case when (bl.v->>'inspect_month') ~ '^\d+$' and (bl.v->>'inspect_month')::int between 1 and 12 then (bl.v->>'inspect_month')::int end) bm,
    coalesce(th.manudur_heimild = 'handvirkt', coalesce((bl.v->>'inspect_month_manual')::boolean, false)) man,
    case when coalesce((bl.v->>'equipment_manual')::boolean,false)
         then (select coalesce(sum(e.v::integer),0) from jsonb_each_text(coalesce(bl.v->'equipment','{}'::jsonb)) e(k,v) where e.v ~ '^\d+$') end eq_manual
  from bl left join th on th.fyrirtaeki_id = bl.fid
), mm as (  -- ósammála = raunverulegt misræmi. Reikningur mánuðinn EFTIR skoðun er venjan (mælt 29.11.2026: 150 af 192), ekki misræmi.
  select m.fid,
    ( (m.bm is not null and rfm.inspect_month is not null and m.bm <> rfm.inspect_month)
      or (rfm.inspect_month is not null and ri.inspect_month is not null and ((ri.inspect_month - rfm.inspect_month + 12) % 12) not in (0,1))
      or (rfm.inspect_month is null and m.bm is not null and ri.inspect_month is not null and ((ri.inspect_month - m.bm + 12) % 12) not in (0,1)) ) osammala
  from m left join rfm on rfm.fyrirtaeki_id = m.fid left join ri on ri.fyrirtaeki_id = m.fid
)
select
  f.id                                   as fyrirtaeki_id,
  f.customer_base_id,
  f.kennitala,
  f.nafn,
  f.heimilisfang,
  f.stadur_nr,
  coalesce(f.er_i_thjonustu,false)       as er_i_thjonustu,
  coalesce(ktn.n,1) > 1                  as rekstrarfelag,
  coalesce(ktn.n,1)                      as felag_stadir,
  -- MÁNUÐURINN (ein regla, sjá haus)
  case when m.man and m.bm is not null then m.bm
       when m.bm is not null then m.bm
       else coalesce(rfm.inspect_month, ri.inspect_month) end            as manudur,
  case when m.man and m.bm is not null then 'handvirkt'
       when m.bm is not null then 'blob'
       when rfm.inspect_month is not null then 'skyrsla'
       when ri.inspect_month is not null then 'reikningur' end           as manudur_heimild,
  coalesce(case when m.man and m.bm is not null then m.bm when m.bm is not null then m.bm else coalesce(rfm.inspect_month, ri.inspect_month) end,
           extract(month from tk.naesta)::int)                          as manudur_agiskun,
  m.bm                                   as manudur_blob,
  m.man                                  as manudur_handvirkur,
  rfm.inspect_month                      as manudur_skyrsla,
  ri.inspect_month                       as manudur_reikningur,
  extract(month from tk.naesta)::int     as manudur_taeki,
  coalesce(mm.osammala,false)            as manudur_osammala,
  -- ÁRIN (víðu árin: skjöl + staðreyndir + sölur; facts-árin ein og sér eru aftast, fyrir 312/nextDateOf)
  greatest(dsk.ar, rf.report_year)       as skyrsla_ar,
  dsk.n                                  as skyrslur,
  rf.total_devices                       as skyrsla_taeki,
  greatest(riy.ar, drk.ar, sl.ar)        as reikningur_ar,
  riy.nr                                 as reikningur_nr,
  ri.total_devices                       as reikningur_taeki,
  sl.sidast                              as sala_sidast,
  sl.n                                   as uttektarsolur,
  pr.klarad_ar                           as par_klarad_ar,
  case when (bl.v->>'last_year_inspected') ~ '^\d{4}$' then (bl.v->>'last_year_inspected')::int end as ar_blob,
  case when greatest(pr.klarad_ar, dsk.ar, rf.report_year) >= extract(year from current_date)::int then 'skodad'
       when greatest(riy.ar, drk.ar, sl.ar) >= extract(year from current_date)::int then 'reikningur_an_skyrslu'
       else 'eftir' end                  as stada_ars,
  -- TÆKIN
  tk.n                                   as taeki_lifandi,
  tk.sidasta                             as taeki_sidasta_skodun,
  tk.naesta                              as taeki_naesta_skodun,
  coalesce(tk.nm,0) > 1                  as taeki_misjafnir_manudir,
  -- BRUNAKERFI (thjonusta fyrst, blobbið varaleið)
  coalesce(thb.i_thjonustu, bl.bv is not null) as bru_i_thjonustu,
  coalesce(thb.manudur, case when (bl.bv->>'inspect_month') ~ '^\d+$' then (bl.bv->>'inspect_month')::int end) as bru_manudur,
  greatest(dbk.ar, bks.ar)               as bru_skyrsla_ar,
  coalesce(bru_k.til_stadar,false)       as bru_kerfi_til_stadar,
  -- SAMNINGUR · GÁTT · SAMSKIPTI
  coalesce(sg.virkur,false)              as samningur_virkur,
  sg.signed                              as samningur_dags,
  coalesce(pu.n,0) > 0                   as i_gatt,
  sm.sidast                              as samskipti_sidast,
  sm.postar                              as samskipti_postar,
  -- ÓSAMRÆMI — flokkarnir sem v_stadur_osamraemi listar
  array_remove(array[
    case when coalesce(mm.osammala,false) then 'manudur_osammala' end,
    case when coalesce(f.er_i_thjonustu,false) and m.bm is null and rfm.inspect_month is null and ri.inspect_month is null then 'manudur_vantar' end,
    case when (bl.v->>'last_year_inspected') ~ '^\d{4}$' and (bl.v->>'last_year_inspected')::int > coalesce(greatest(dsk.ar, rf.report_year),0)
          and (bl.v->>'last_year_inspected')::int > coalesce(greatest(riy.ar, drk.ar, sl.ar),0) then 'ar_blob_an_skjals' end,
    case when (bl.v->>'last_year_inspected') ~ '^\d{4}$' and (bl.v->>'last_year_inspected')::int < coalesce(greatest(dsk.ar, rf.report_year),0) then 'ar_blob_a_eftir' end,
    case when coalesce(greatest(dsk.ar, rf.report_year),0) > coalesce(greatest(riy.ar, drk.ar, sl.ar),0) and greatest(dsk.ar, rf.report_year) >= 2024 then 'skyrsla_an_reiknings' end,
    case when coalesce(greatest(riy.ar, drk.ar, sl.ar),0) > coalesce(greatest(dsk.ar, rf.report_year),0) and greatest(riy.ar, drk.ar, sl.ar) >= 2024 then 'reikningur_an_skyrslu' end,
    case when coalesce(f.er_i_thjonustu,false) and tk.n is null then 'engin_taeki' end,
    case when coalesce(f.er_i_thjonustu,false) and tk.naesta < current_date then 'skodun_komin_a_tima' end,
    case when coalesce(tk.nm,0) > 1 then 'taeki_misjafnir_manudir' end,
    case when coalesce(f.er_i_thjonustu,false) and coalesce(f.kennitala,'') = '' then 'kt_vantar' end,
    case when coalesce(ktn.n,1) > 1 and f.stadur_nr is null then 'stadur_nr_vantar' end,
    case when tvi.k is not null then 'tvitak_kt_nr' end,
    case when dbk.n > 0 and not coalesce(thb.i_thjonustu, bl.bv is not null) then 'bru_skjal_an_merkis' end,
    case when coalesce(thb.i_thjonustu, bl.bv is not null) and dbk.n is null and bks.ar is null then 'bru_merki_an_skjals' end,
    case when coalesce(sg.virkur,false) and not coalesce(f.er_i_thjonustu,false) then 'samningur_an_thjonustu' end,
    case when coalesce(f.er_i_thjonustu,false) and (bl.v->>'removed_from_service_at') is not null and (bl.v->>'skrad_i_thjonustu_at') is null then 'blob_segir_ur_thjonustu' end,
    case when th.fyrirtaeki_id is not null and th.i_thjonustu is distinct from coalesce(f.er_i_thjonustu,false) then 'thjonusta_vs_fyrirtaeki' end
  ], null)                               as osamraemi,
  -- tækjafjöldi, NÁKVÆMLEGA formúla v_stadur_yfirlit: handvirkt > skýrsla > reikningur (eftir ári, án kreditfærðra)
  coalesce(m.eq_manual, nullif(rf.eq_total,0), nullif(rix.total_devices,0)::bigint) as taeki_count,
  case when m.eq_manual is not null then 'blob' when rf.eq_total > 0 then 'skyrsla' when rix.total_devices > 0 then 'reikningur' else 'ekkert' end as count_source,
  -- facts-árin ein og sér (= v_stadur_yfirlit.report_year / invoice_year) — 312 ber þau áfram sem report_year/invoice_year svo nextDateOf breytist ekki
  rf.report_year                         as skyrslufacts_ar,
  rix.invoice_year                       as reikningsfacts_ar,
  -- þjónusturnar (kerfi) sem staðurinn er í — úr thjonusta
  coalesce(thk.thjonustur, '{}'::text[]) as thjonustur,
  coalesce(cardinality(thk.thjonustur),0) as thjonustur_fjoldi
from fyrirtaeki f
join bl      on bl.fid = f.id
join m       on m.fid = f.id
join mm      on mm.fid = f.id
left join th    on th.fyrirtaeki_id = f.id
left join thb   on thb.fyrirtaeki_id = f.id
left join thk   on thk.fyrirtaeki_id = f.id
left join rf    on rf.fyrirtaeki_id = f.id
left join rfm   on rfm.fyrirtaeki_id = f.id
left join ri    on ri.fyrirtaeki_id = f.id
left join rix   on rix.fyrirtaeki_id = f.id
left join riy   on riy.fyrirtaeki_id = f.id
left join dsk   on dsk.fyrirtaeki_id = f.id
left join drk   on drk.fyrirtaeki_id = f.id
left join dbk   on dbk.fyrirtaeki_id = f.id
left join bks   on bks.fyrirtaeki_id = f.id
left join sl    on sl.fid = f.id
left join tk    on tk.fyrirtaeki_id = f.id
left join pr    on pr.fyrirtaeki_id = f.id
left join sg    on sg.company_id = f.id
left join pu    on pu.base_id = f.customer_base_id
left join bru_k on bru_k.fyrirtaeki_id = f.id
left join samskipti_tengd sm on sm.fyrirtaeki_id = f.id
left join ktn   on ktn.k = regexp_replace(coalesce(f.kennitala,''),'\D','','g') and coalesce(f.kennitala,'')<>''
left join tvi   on tvi.k = regexp_replace(coalesce(f.kennitala,''),'\D','','g') and tvi.nr = coalesce(f.stadur_nr,1)
where f.deleted_at is null;

comment on view public.v_stadur_stada is 'EIN röð per lifandi stað (29.11.2026): skoðunarmánuður með heimild (handvirkt > blob > skýrsla > reikningur; tæki aldrei), ár skýrslu/reiknings, tæki, brunakerfi, samningur, gátt, samskipti og listi ósamræmis. Allir lesarar eiga að lesa hana, ekki eigin keðju.';
grant select on public.v_stadur_stada to authenticated;  -- EKKI anon: fyrirtaeki sjálf er lokuð anon síðan ~24.11.2026; viewið ber kt, nafn, heimilisfang

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. v_stadur_osamraemi — ein röð per (staður, flokkur)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace view public.v_stadur_osamraemi as
select s.fyrirtaeki_id, s.nafn, s.kennitala, s.stadur_nr, s.er_i_thjonustu, s.rekstrarfelag, o.flokkur,
       s.manudur, s.manudur_heimild, s.manudur_blob, s.manudur_handvirkur, s.manudur_skyrsla, s.manudur_reikningur, s.manudur_taeki,
       s.skyrsla_ar, s.reikningur_ar, s.ar_blob, s.par_klarad_ar, s.taeki_lifandi, s.taeki_naesta_skodun,
       s.bru_i_thjonustu, s.bru_skyrsla_ar, s.samningur_virkur, s.i_gatt
from public.v_stadur_stada s, unnest(s.osamraemi) o(flokkur);
comment on view public.v_stadur_osamraemi is 'Lagfæringarlistinn: hver lína er einn staður með einn ósamræmisflokk úr v_stadur_stada.';
grant select on public.v_stadur_osamraemi to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. v_next_inspection — sömu dálkar, les nú v_stadur_stada (gáttin + vikupósturinn)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace view public.v_next_inspection as
select s.fyrirtaeki_id as site_id, s.customer_base_id as base_id, s.manudur::smallint as inspect_month
from public.v_stadur_stada s;
grant select on public.v_next_inspection to authenticated;  -- gáttin les hana með þjónslykli (gatt.cjs)

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Dagleg talning ósamræmis
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.stadur_osamraemi_saga (
  dags date not null, flokkur text not null, n integer not null, n_i_thjonustu integer not null,
  primary key (dags, flokkur)
);
alter table public.stadur_osamraemi_saga enable row level security;
drop policy if exists stadur_osamraemi_saga_lesa on public.stadur_osamraemi_saga;
create policy stadur_osamraemi_saga_lesa on public.stadur_osamraemi_saga for select to authenticated using (true);
grant select on public.stadur_osamraemi_saga to authenticated;

create or replace function public.stadur_osamraemi_maela()
returns integer language plpgsql security definer set search_path = public as $$
declare alls integer; fyrri integer;
begin
  insert into stadur_osamraemi_saga (dags, flokkur, n, n_i_thjonustu)
  select current_date, flokkur, count(*), count(*) filter (where er_i_thjonustu) from v_stadur_osamraemi group by flokkur
  on conflict (dags, flokkur) do update set n = excluded.n, n_i_thjonustu = excluded.n_i_thjonustu;
  insert into stadur_osamraemi_saga (dags, flokkur, n, n_i_thjonustu)
  select current_date, '_stadir_med_osamraemi', count(distinct fyrirtaeki_id), count(distinct fyrirtaeki_id) filter (where er_i_thjonustu) from v_stadur_osamraemi
  on conflict (dags, flokkur) do update set n = excluded.n, n_i_thjonustu = excluded.n_i_thjonustu;
  select n_i_thjonustu into alls from stadur_osamraemi_saga where dags = current_date and flokkur = '_stadir_med_osamraemi';
  select n_i_thjonustu into fyrri from stadur_osamraemi_saga where dags < current_date and flokkur = '_stadir_med_osamraemi' order by dags desc limit 1;
  -- heilsuspjaldið fær línu aðeins þegar talan breytist (vörður segir frá því sem er NÝTT, ekki lista)
  if fyrri is distinct from alls then
    insert into heilsuspjald (at, uppruni, flokkur, titill, texti, n, sidast_at)
    values (now(), 'stadur_stada', 'osamraemi', 'Staðir í þjónustu með ósamræmi: ' || alls,
            'v_stadur_osamraemi · áður ' || coalesce(fyrri::text, '—') || ' · flokkar í stadur_osamraemi_saga', alls, now());
  end if;
  return alls;
end $$;
revoke all on function public.stadur_osamraemi_maela() from public, anon, authenticated;

-- cron (pg_cron 1.6): bakfylling 05:45, talning 05:55 — eftir fyrirtaeki_virkni (05:30) og samskipti_tengd (05:35)
select cron.unschedule(jobname) from cron.job where jobname in ('stadur-atburdir-bakfylla','stadur-osamraemi-maela');
select cron.schedule('stadur-atburdir-bakfylla', '45 5 * * *', $$select count(*) from public.stadur_atburdir_bakfylla()$$);
select cron.schedule('stadur-osamraemi-maela',   '55 5 * * *', $$select public.stadur_osamraemi_maela()$$);

-- ─────────────────────────────────────────────────────────────────────────────
-- R. Gamla skilgreining v_next_inspection (til afturköllunar) — eins og hún var 29.11.2026
-- ─────────────────────────────────────────────────────────────────────────────
-- create or replace view public.v_next_inspection as
-- WITH blob AS (SELECT app_settings.settings -> 'arsskodun_customers' AS ac FROM app_settings WHERE app_settings.id = 1)
-- SELECT f.id AS site_id, f.customer_base_id AS base_id,
--   COALESCE((SELECT CASE WHEN ((b.ac -> f.id::text) ->> 'inspect_month') ~ '^[0-9]{1,2}$'
--                          AND ((b.ac -> f.id::text) ->> 'inspect_month')::integer BETWEEN 1 AND 12
--                         THEN ((b.ac -> f.id::text) ->> 'inspect_month')::integer END FROM blob b),
--            af.inspect_month::integer, vm.inspect_month::integer)::smallint AS inspect_month
-- FROM fyrirtaeki f
-- LEFT JOIN arsskodun_report_facts af ON af.fyrirtaeki_id = f.id
-- LEFT JOIN v_skodunar_manudur vm ON vm.fyrirtaeki_id = f.id
-- WHERE f.deleted_at IS NULL;
