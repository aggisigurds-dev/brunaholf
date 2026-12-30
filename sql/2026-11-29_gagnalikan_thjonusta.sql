-- 2026-11-29 · GAGNALÍKANIÐ: kerfi + thjonusta — ein röð per stað og þjónustutegund
--
-- Agnar 29.11.2026: „þú mátt alveg endurskipuleggja grunninn, hunsa reglur og búa til nýjar reglur í staðinn …
-- það fara að bætast við fleiri tegundir af þjónustum."
--
-- Í dag er þjónustustaða þriggja tegunda geymd á þrjá ólíka vegu: slökkvitæki = boolean `fyrirtaeki.er_i_thjonustu` +
-- mánuður í blobbinu `app_settings.arsskodun_customers`; brunaviðvörunarkerfi = lykill í blobbinu `brunakerfi_customers`;
-- sprinkler/eldhús/annað = `stadur_kerfi.thjonustuadili ilike 'okkar%'`. Fjórða tegundin hefði þurft fjórðu leiðina.
--
-- Nýja líkanið (reglurnar í slokkvitaeki/docs/GAGNALIKAN.md):
--   kerfi               skráin yfir þjónustutegundir — GÖGN, ekki kóði. Ný tegund = ein röð hér.
--   thjonusta           ein röð per (staður, kerfi): í þjónustu, frá/til, tíðni, skoðunarmánuður með heimild. ÞETTA er sannleikurinn.
--   stadur_atburdir     fær dálkinn `kerfi` — hver atburður tilheyrir þjónustutegund.
--   v_thjonusta_stada   staðan per (staður, kerfi): síðasta skoðun, næsta, ár skýrslu/reiknings, ósamræmi.
--   v_stadur_stada      les nú mánuð slökkvitækja og stöðu brunakerfis úr thjonusta (blobbið aðeins varaleið).
--
-- BRÚIN YFIR Í GAMLA KERFIÐ (svo 40 plástrar haldi áfram að virka meðan þeir eru færðir):
--   kveikja á fyrirtaeki (er_i_thjonustu, deleted_at)  → thjonusta(slokkvitaeki)
--   kveikja á app_settings (diff á blobbunum tveimur)  → thjonusta.manudur / i_thjonustu (brunakerfi) + atburður
--   thjonusta_setja(...)  = skrifleiðin fram á við: skrifar thjonusta + atburð OG speglar í gömlu staðina, svo
--                           gamlir lesarar sjá það sama þar til þeir eru færðir. Kveikjurnar sjá spegilinn sem „óbreytt".
--   thjonusta_samstilla() á nóttunni (05:50) grípur það sem kveikjur misstu af. Allt idempotent.
-- Engin kveikja stöðvar nokkurn tímann vistun (ALLTAF LEYFA VISTUN): exception → return NEW.
--
-- AFTURKÖLLUN:
--   select cron.unschedule('thjonusta-samstilla');
--   drop trigger if exists trg_thjonusta_fra_fyrirtaeki on fyrirtaeki; drop trigger if exists trg_thjonusta_fra_blob on app_settings;
--   drop view if exists v_thjonusta_stada; -- v_stadur_stada: keyra útgáfuna úr 2026-11-29_stadur_stada.sql aftur
--   drop function if exists thjonusta_setja(bigint,text,boolean,integer,boolean,text,text); drop function if exists thjonusta_manudur_skra(bigint,text,integer,boolean,text,text);
--   drop function if exists thjonusta_fra_fyrirtaeki(); drop function if exists thjonusta_fra_blob(); drop function if exists thjonusta_samstilla(); drop function if exists oruggur_dagur(text);
--   alter table stadur_atburdir drop column kerfi; drop table thjonusta; drop table kerfi;
--
-- KEYRT LIVE 29.11.2026: gagnalikan_1_kerfi_thjonusta · gagnalikan_2_kveikjur_rpc · gagnalikan_2b_spegill_byr_til_faerslu · gagnalikan_3_views_cron
-- · gagnalikan_4_v_stadur_stada_les_thjonusta (viewið sjálft er í 2026-11-29_stadur_stada.sql) · gagnalikan_5_heimild_og_cascade (netvörður) · gagnalikan_6_sjalfgefid_fylgir_stad. Prófað á 1334 (eydd röð): blobb→kveikja→thjonusta
-- (7 handvirkt, atburður), RPC→thjonusta+blobbspegill (9, enginn tvítekinn atburður), hreinsað eftir á. Bakfyllt: slökkvitæki 1.309 raðir
-- (644 í þjónustu, 614 með mánuð, 39 handvirkt) · brunaviðvörunarkerfi 34 · vatnsúðakerfi 2 · slökkvikerfi eldhús 1.

-- ═══════════════════════════════════════════════════════════════════════════
-- HLUTI 1 — kerfi, thjonusta, bakfylling, kerfi á atburði
-- ═══════════════════════════════════════════════════════════════════════════
create or replace function public.oruggur_dagur(t text) returns date language plpgsql immutable as $$
begin
  if t is null or btrim(t) = '' then return null; end if;
  return t::timestamptz::date;
exception when others then
  begin return left(t,10)::date; exception when others then return null; end;
end $$;

create table if not exists public.kerfi (
  kodi            text primary key,                 -- slokkvitaeki · brunavidvorunarkerfi · vatnsudakerfi …
  heiti           text not null,
  sjalfstaed      boolean not null default true,    -- má kaupa sem sér þjónustu (fær röð í thjonusta); false = hluti af annarri
  hluti_af        text references public.kerfi(kodi),
  tidni_man       integer not null default 12,
  stadall         text,
  teymi           text,                             -- slokkvitaeki · brunakerfi · brunaholf (aðskildir starfsmannahópar, Agnar 30.07.2026)
  skyrslutegund   text,                             -- customer_documents.doc_type sem ber skýrslu þessa kerfis
  vidskiptategund text,                             -- solur/customer_documents.vidskiptategund sem ber reikning þessa kerfis
  rod             integer not null default 100,
  virkt           boolean not null default true,
  lysing          text
);
comment on table public.kerfi is 'Skráin yfir þjónustutegundir (29.11.2026). Ný tegund = ein röð hér, enginn kóði. sjalfstaed=false eru hlutar annarrar þjónustu (slöngukefli í slökkvitækjaheimsókn).';

insert into public.kerfi (kodi, heiti, sjalfstaed, hluti_af, tidni_man, stadall, teymi, skyrslutegund, vidskiptategund, rod) values
 ('slokkvitaeki',          'Slökkvitæki — árleg skoðun',          true,  null, 12, 'ÍST EN 3 · rg. 1068/2011', 'slokkvitaeki', 'uttektarskyrsla', 'uttekt',        10),
 ('brunavidvorunarkerfi',  'Brunaviðvörunarkerfi',                true,  null, 12, 'ÍST EN 54',                 'brunakerfi',   'brunakerfi',      'brunakerfi',    20),
 ('vatnsudakerfi',         'Vatnsúðakerfi (sprinkler)',           true,  null, 12, 'ÍST EN 12845',              'brunakerfi',   null,              'vatnsudakerfi', 30),
 ('slokkvikerfi_eldhus',   'Slökkvikerfi í eldhúsháfum',          true,  null, 12, 'ÍST EN 16282',              'brunakerfi',   null,              'slokkvikerfi',  40),
 ('neydarlysing',          'Neyðarlýsing og útljós',              true,  null, 12, 'ÍST EN 1838 · EN 50172',    'brunakerfi',   null,              null,            50),
 ('reyklosun',             'Reyklosun / reyklúgur',               true,  null, 12, 'EN 12101',                  'brunakerfi',   null,              null,            60),
 ('brunathettingar',       'Brunaþéttingar (Brunahólf)',          true,  null, 0,  'EN 1366',                   'brunaholf',    null,              null,            70),
 ('eldvarnaeftirlit',      'Eldvarnaeftirlit (opinbert)',         false, null, 0,  'lög 75/2000',               null,           null,              null,            80),
 ('slongukefli',           'Slöngukefli / brunaslöngur',          false, 'slokkvitaeki', 12, 'ÍST EN 671',       'slokkvitaeki', null,              null,            110),
 ('reykskynjarar',         'Reykskynjarar',                       false, 'slokkvitaeki', 12, 'ÍST EN 14604',     'slokkvitaeki', null,              null,            120),
 ('eldvarnarteppi',        'Eldvarnarteppi',                      false, 'slokkvitaeki', 12, 'EN 1869',          'slokkvitaeki', null,              null,            130),
 ('utljos',                'Útljós (hluti neyðarlýsingar)',       false, 'neydarlysing', 12, null,               'brunakerfi',   null,              null,            140),
 ('rymingaruppdrattur',    'Rýmingaruppdráttur',                  false, null, 0,  'ÍST 5010',                  null,           null,              null,            150),
 ('fjoldaskilti',          'Fjöldaskilti',                        false, null, 0,  null,                        null,           null,              null,            160),
 ('stigleidsla',           'Stigleiðsla',                         false, null, 12, 'EN 14384',                  'brunakerfi',   null,              null,            170)
on conflict (kodi) do nothing;

create table if not exists public.thjonusta (
  id              bigserial primary key,
  fyrirtaeki_id   bigint not null references public.fyrirtaeki(id) on delete cascade,  -- hörð eyðing staðar (110, 00-legacy 🗑️) tekur röðina með (gagnalikan_5)
  kerfi           text   not null references public.kerfi(kodi),
  i_thjonustu     boolean not null default true,
  fra             date,
  til             date,
  tidni_man       integer,                          -- null = tíðni kerfisins
  manudur         smallint check (manudur between 1 and 12),
  manudur_heimild text,                             -- handvirkt · skyrsla · reikningur · innflutt_blob · innflutt_stadur_kerfi
  manudur_sett_af text,
  manudur_sett_at timestamptz,
  samningur_id    bigint,
  verd_ar         numeric,
  athugasemd      text,
  uppruni         text,
  uppfaert_at     timestamptz not null default now(),
  uppfaert_af     text,
  constraint thjonusta_einkvaem unique (fyrirtaeki_id, kerfi)
);
create index if not exists thjonusta_kerfi_idx on public.thjonusta (kerfi, i_thjonustu);
comment on table public.thjonusta is 'EIN röð per (staður, kerfi) — sannleikurinn um hvaða þjónustu staður er í, frá hvenær, og skoðunarmánuð hennar með heimild (29.11.2026). Skrifað með thjonusta_setja(); gömlu leiðirnar (er_i_thjonustu, blobbin) renna inn með kveikjum þar til þær falla.';
alter table public.thjonusta enable row level security;
create policy thjonusta_lesa on public.thjonusta for select to authenticated using (true);
grant select on public.thjonusta, public.kerfi to authenticated;
alter table public.kerfi enable row level security;
create policy kerfi_lesa on public.kerfi for select to authenticated using (true);

-- kerfi á atburðina
alter table public.stadur_atburdir add column if not exists kerfi text not null default 'slokkvitaeki';
create index if not exists stadur_atburdir_kerfi_idx on public.stadur_atburdir (fyrirtaeki_id, kerfi, tegund);
update public.stadur_atburdir set kerfi = 'brunavidvorunarkerfi' where tegund in ('skyrsla_brunakerfi','skodun_brunakerfi') and kerfi = 'slokkvitaeki';
update public.stadur_atburdir set kerfi = case gogn->>'vidskiptategund' when 'brunakerfi' then 'brunavidvorunarkerfi' when 'vatnsudakerfi' then 'vatnsudakerfi' when 'slokkvikerfi' then 'slokkvikerfi_eldhus' else 'slokkvitaeki' end
 where tegund in ('reikningur','sala') and gogn->>'vidskiptategund' in ('brunakerfi','vatnsudakerfi','slokkvikerfi') and kerfi = 'slokkvitaeki';
update public.stadur_atburdir set kerfi = 'brunavidvorunarkerfi' where tegund = 'samningur' and gogn->>'thjonusta' = 'Brunakerfi' and kerfi = 'slokkvitaeki';

-- BAKFYLLING thjonusta — röðin skiptir máli (fyrsta heimild vinnur, on conflict do nothing)
-- 1. slökkvitæki: allir lifandi staðir; í þjónustu = fyrirtaeki.er_i_thjonustu; mánuður úr blobbinu
with blob as (select settings->'arsskodun_customers' b from app_settings order by id limit 1),
bl as (select f.id fid, case when jsonb_typeof(blob.b->(f.id::text))='object' then blob.b->(f.id::text) else '{}'::jsonb end v from fyrirtaeki f cross join blob where f.deleted_at is null)
insert into public.thjonusta (fyrirtaeki_id, kerfi, i_thjonustu, fra, til, manudur, manudur_heimild, manudur_sett_at, uppruni, uppfaert_af)
select f.id, 'slokkvitaeki', coalesce(f.er_i_thjonustu,false),
       coalesce(oruggur_dagur(bl.v->>'skrad_i_thjonustu_at'), case when coalesce(f.er_i_thjonustu,false) then f.created_at::date end),
       case when not coalesce(f.er_i_thjonustu,false) then oruggur_dagur(coalesce(bl.v->>'removed_from_service_at', bl.v->>'tekid_ur_thjonustu_at')) end,
       case when (bl.v->>'inspect_month') ~ '^\d+$' and (bl.v->>'inspect_month')::int between 1 and 12 then (bl.v->>'inspect_month')::int end,
       case when (bl.v->>'inspect_month') ~ '^\d+$' and (bl.v->>'inspect_month')::int between 1 and 12
            then case when coalesce((bl.v->>'inspect_month_manual')::boolean,false) then 'handvirkt' else 'innflutt_blob' end end,
       case when (bl.v->>'inspect_month') ~ '^\d+$' then now() end,
       'bakfylling 29.11.2026: fyrirtaeki.er_i_thjonustu + arsskodun_customers', 'bakfylling'
from fyrirtaeki f join bl on bl.fid = f.id
on conflict (fyrirtaeki_id, kerfi) do nothing;

-- 2. brunaviðvörunarkerfi: lykill í brunakerfi_customers = í þjónustu
with blob as (select settings->'brunakerfi_customers' bk from app_settings order by id limit 1)
insert into public.thjonusta (fyrirtaeki_id, kerfi, i_thjonustu, fra, manudur, manudur_heimild, manudur_sett_at, uppruni, uppfaert_af)
select f.id, 'brunavidvorunarkerfi', true, oruggur_dagur(e.v->>'last_inspected'),
       case when (e.v->>'inspect_month') ~ '^\d+$' and (e.v->>'inspect_month')::int between 1 and 12 then (e.v->>'inspect_month')::int end,
       case when (e.v->>'inspect_month') ~ '^\d+$' then 'innflutt_blob' end,
       case when (e.v->>'inspect_month') ~ '^\d+$' then now() end,
       'bakfylling 29.11.2026: brunakerfi_customers', 'bakfylling'
from blob, lateral jsonb_each(blob.bk) e(k,v) join fyrirtaeki f on f.id::text = e.k and f.deleted_at is null
where jsonb_typeof(e.v)='object'
on conflict (fyrirtaeki_id, kerfi) do nothing;

-- 3. hin sjálfstæðu kerfin úr stadur_kerfi þar sem við erum þjónustuaðilinn („okkar…")
insert into public.thjonusta (fyrirtaeki_id, kerfi, i_thjonustu, fra, verd_ar, manudur, manudur_heimild, uppruni, uppfaert_af)
select k.fyrirtaeki_id, k.kerfi, true, k.uppfaert::date, k.verd_ar,
       case when (k.smaatridi->>'skodunarmanudur') ~ '^\d+$' and (k.smaatridi->>'skodunarmanudur')::int between 1 and 12 then (k.smaatridi->>'skodunarmanudur')::int end,
       case when (k.smaatridi->>'skodunarmanudur') ~ '^\d+$' then 'innflutt_stadur_kerfi' end,
       'bakfylling 29.11.2026: stadur_kerfi.thjonustuadili='||k.thjonustuadili, 'bakfylling'
from stadur_kerfi k join kerfi ke on ke.kodi = k.kerfi and ke.sjalfstaed join fyrirtaeki f on f.id = k.fyrirtaeki_id and f.deleted_at is null
where k.thjonustuadili ilike 'okkar%'
on conflict (fyrirtaeki_id, kerfi) do nothing;

-- 4. virkir þjónustusamningar sem nefna kerfi
insert into public.thjonusta (fyrirtaeki_id, kerfi, i_thjonustu, fra, samningur_id, verd_ar, uppruni, uppfaert_af)
select distinct on (t.company_id, case when t.thjonusta ilike '%brunakerfi%' then 'brunavidvorunarkerfi' else 'slokkvitaeki' end)
       t.company_id, case when t.thjonusta ilike '%brunakerfi%' then 'brunavidvorunarkerfi' else 'slokkvitaeki' end, true, t.signed_at, t.id, t.upphaed_an_vsk,
       'bakfylling 29.11.2026: thjonustusamningar '||t.id, 'bakfylling'
from thjonustusamningar t join fyrirtaeki f on f.id = t.company_id and f.deleted_at is null
where t.status = 'virkur'
order by t.company_id, case when t.thjonusta ilike '%brunakerfi%' then 'brunavidvorunarkerfi' else 'slokkvitaeki' end, t.signed_at desc nulls last, t.id desc
on conflict (fyrirtaeki_id, kerfi) do update set samningur_id = coalesce(thjonusta.samningur_id, excluded.samningur_id), verd_ar = coalesce(thjonusta.verd_ar, excluded.verd_ar);

-- ═══════════════════════════════════════════════════════════════════════════
-- HLUTI 2 — skriffallið, kveikjurnar (brúin) og næturs-samstilling
-- ═══════════════════════════════════════════════════════════════════════════
-- Skráir mánuð á (staður, kerfi). Idempotent: óbreytt gildi skrifar ekkert og býr ekki til atburð.
create or replace function public.thjonusta_manudur_skra(p_fid bigint, p_kerfi text, p_manudur integer, p_handvirkt boolean, p_heimild text, p_af text)
returns void language plpgsql security definer set search_path = public as $$
declare g record; h text;
begin
  h := case when p_manudur is null then null when coalesce(p_handvirkt,false) then 'handvirkt' else coalesce(p_heimild,'innflutt_blob') end;
  select manudur, manudur_heimild into g from thjonusta where fyrirtaeki_id = p_fid and kerfi = p_kerfi;
  if not found then
    insert into thjonusta (fyrirtaeki_id, kerfi, i_thjonustu, manudur, manudur_heimild, manudur_sett_af, manudur_sett_at, uppruni, uppfaert_af)
    select p_fid, p_kerfi, case when p_kerfi='slokkvitaeki' then coalesce(f.er_i_thjonustu,false) else true end, p_manudur, h, p_af, now(), 'thjonusta_manudur_skra', p_af
    from fyrirtaeki f where f.id = p_fid
    on conflict (fyrirtaeki_id, kerfi) do nothing;
  elsif g.manudur is distinct from p_manudur or g.manudur_heimild is distinct from h then
    update thjonusta set manudur = p_manudur, manudur_heimild = h, manudur_sett_af = p_af, manudur_sett_at = now(), uppfaert_at = now(), uppfaert_af = p_af
    where fyrirtaeki_id = p_fid and kerfi = p_kerfi;
  else
    return;
  end if;
  insert into stadur_atburdir (fyrirtaeki_id, kerfi, tegund, dags, ar, manudur, heimild, heimild_tafla, heimild_id, skrad_af, gogn)
  values (p_fid, p_kerfi, case when coalesce(p_handvirkt,false) then 'yfirskrift_manudur' else 'manudur_breyting' end, current_date, extract(year from current_date)::int, p_manudur,
          coalesce(p_heimild,'handvirkt'), 'thjonusta', p_fid||':'||p_kerfi||':'||now()::text, p_af, jsonb_build_object('fyrri', g.manudur, 'fyrri_heimild', g.manudur_heimild))
  on conflict do nothing;
end $$;
revoke all on function public.thjonusta_manudur_skra(bigint,text,integer,boolean,text,text) from public, anon;

-- SKRIFLEIÐIN FRAM Á VIÐ. Skrifar thjonusta + atburð og speglar í gömlu staðina (fyrirtaeki.er_i_thjonustu, blobbin) svo gamlir
-- lesarar sjái það sama þar til þeir eru færðir. Kveikjurnar sjá spegilinn sem óbreytt gildi og gera ekkert.
create or replace function public.thjonusta_setja(p_fid bigint, p_kerfi text, p_i_thjonustu boolean default null, p_manudur integer default null,
                                                  p_handvirkt boolean default null, p_af text default null, p_athugasemd text default null)
returns public.thjonusta language plpgsql security definer set search_path = public as $$
declare r thjonusta; fyrri boolean; af text := coalesce(p_af, current_user); sid smallint; sjalfgefid boolean;
begin
  if not exists (select 1 from kerfi where kodi = p_kerfi) then raise exception 'óþekkt kerfi: %', p_kerfi; end if;
  select min(id) into sid from app_settings;
  select i_thjonustu into fyrri from thjonusta where fyrirtaeki_id = p_fid and kerfi = p_kerfi;
  -- sjálfgefið gildi nýrrar raðar fylgir stöðu staðarins (gagnalikan_6): slökkvitæki = er_i_thjonustu og ekki eytt; önnur kerfi false
  select case when p_kerfi = 'slokkvitaeki' then coalesce(f.er_i_thjonustu,false) and f.deleted_at is null else false end
    into sjalfgefid from fyrirtaeki f where f.id = p_fid;
  insert into thjonusta (fyrirtaeki_id, kerfi, i_thjonustu, fra, athugasemd, uppruni, uppfaert_af)
  values (p_fid, p_kerfi, coalesce(p_i_thjonustu, sjalfgefid, false), case when coalesce(p_i_thjonustu, sjalfgefid, false) then current_date end, p_athugasemd, 'thjonusta_setja', af)
  on conflict (fyrirtaeki_id, kerfi) do update set
    i_thjonustu = coalesce(p_i_thjonustu, thjonusta.i_thjonustu),
    fra = case when p_i_thjonustu and not thjonusta.i_thjonustu then current_date else thjonusta.fra end,
    til = case when p_i_thjonustu is false then current_date when p_i_thjonustu then null else thjonusta.til end,
    athugasemd = coalesce(p_athugasemd, thjonusta.athugasemd),
    uppfaert_at = now(), uppfaert_af = af;
  if p_i_thjonustu is not null and fyrri is distinct from p_i_thjonustu then
    insert into stadur_atburdir (fyrirtaeki_id, kerfi, tegund, dags, ar, heimild, heimild_tafla, heimild_id, skrad_af)
    values (p_fid, p_kerfi, case when p_i_thjonustu then 'thjonusta_byrjar' else 'thjonusta_haettir' end, current_date, extract(year from current_date)::int,
            'handvirkt', 'thjonusta', p_fid||':'||p_kerfi||':'||current_date::text, af)
    on conflict do nothing;
    -- speglar
    if p_kerfi = 'slokkvitaeki' then
      update fyrirtaeki set er_i_thjonustu = p_i_thjonustu where id = p_fid and er_i_thjonustu is distinct from p_i_thjonustu;
    elsif p_kerfi = 'brunavidvorunarkerfi' then
      if p_i_thjonustu then
        update app_settings set settings = jsonb_set(settings, array['brunakerfi_customers', p_fid::text],
          coalesce(settings->'brunakerfi_customers'->(p_fid::text), jsonb_build_object('co_id', p_fid)), true)
        where id = sid and not (coalesce(settings->'brunakerfi_customers','{}'::jsonb) ? p_fid::text);
      else
        update app_settings set settings = jsonb_set(settings, array['brunakerfi_customers'], (settings->'brunakerfi_customers') - p_fid::text)
        where id = sid and (coalesce(settings->'brunakerfi_customers','{}'::jsonb) ? p_fid::text);
      end if;
    end if;
  end if;
  if p_manudur is not null or p_handvirkt is not null then
    -- sama heimild og kveikjan reiknar úr speglinum: handvirkt → 'handvirkt', annars 'blob' (netvörður 29.11.: annars tvöfaldur atburður)
    perform thjonusta_manudur_skra(p_fid, p_kerfi, p_manudur, coalesce(p_handvirkt, false),
                                   case when coalesce(p_handvirkt,false) then 'handvirkt' else 'blob' end, af);
    -- spegillinn býr til blob-færsluna sé hún ekki til (2b): annars sæju gamlir lesarar ekki nýtt handvirkt val
    if p_kerfi = 'slokkvitaeki' then
      update app_settings set settings = jsonb_set(settings, array['arsskodun_customers', p_fid::text],
        coalesce(case when jsonb_typeof(settings->'arsskodun_customers'->(p_fid::text))='object' then settings->'arsskodun_customers'->(p_fid::text) end, jsonb_build_object('co_id', p_fid))
        || jsonb_build_object('inspect_month', coalesce(p_manudur,0), 'inspect_month_manual', (coalesce(p_handvirkt,false) and p_manudur is not null)), true)
      where id = sid;
    elsif p_kerfi = 'brunavidvorunarkerfi' then
      update app_settings set settings = jsonb_set(settings, array['brunakerfi_customers', p_fid::text],
        coalesce(case when jsonb_typeof(settings->'brunakerfi_customers'->(p_fid::text))='object' then settings->'brunakerfi_customers'->(p_fid::text) end, jsonb_build_object('co_id', p_fid))
        || jsonb_build_object('inspect_month', p_manudur), true)
      where id = sid;
    end if;
  end if;
  select * into r from thjonusta where fyrirtaeki_id = p_fid and kerfi = p_kerfi;
  return r;
end $$;
revoke all on function public.thjonusta_setja(bigint,text,boolean,integer,boolean,text,text) from public, anon;
grant execute on function public.thjonusta_setja(bigint,text,boolean,integer,boolean,text,text) to authenticated;

-- BRÚ 1: fyrirtaeki.er_i_thjonustu / deleted_at → thjonusta(slokkvitaeki). Stöðvar aldrei vistun.
create or replace function public.thjonusta_fra_fyrirtaeki() returns trigger language plpgsql security definer set search_path = public as $$
declare nu boolean;
begin
  nu := coalesce(NEW.er_i_thjonustu,false) and NEW.deleted_at is null;
  if TG_OP = 'INSERT' or nu is distinct from (coalesce(OLD.er_i_thjonustu,false) and OLD.deleted_at is null) then
    insert into thjonusta (fyrirtaeki_id, kerfi, i_thjonustu, fra, til, uppruni, uppfaert_af)
    values (NEW.id, 'slokkvitaeki', nu, case when nu then current_date end, case when not nu then current_date end, 'kveikja fyrirtaeki', 'kveikja')
    on conflict (fyrirtaeki_id, kerfi) do update set
      i_thjonustu = excluded.i_thjonustu,
      fra = case when excluded.i_thjonustu and not thjonusta.i_thjonustu then current_date else thjonusta.fra end,
      til = case when excluded.i_thjonustu then null else current_date end,
      uppfaert_at = now(), uppfaert_af = 'kveikja fyrirtaeki'
    where thjonusta.i_thjonustu is distinct from excluded.i_thjonustu;
    if TG_OP = 'UPDATE' then
      insert into stadur_atburdir (fyrirtaeki_id, kerfi, tegund, dags, ar, heimild, heimild_tafla, heimild_id, skrad_af)
      values (NEW.id, 'slokkvitaeki', case when nu then 'thjonusta_byrjar' else 'thjonusta_haettir' end, current_date, extract(year from current_date)::int,
              'fyrirtaeki', 'fyrirtaeki', NEW.id||':slokkvitaeki:'||current_date::text, current_user)
      on conflict do nothing;
    end if;
  end if;
  return NEW;
exception when others then
  return NEW;
end $$;
create or replace trigger trg_thjonusta_fra_fyrirtaeki after insert or update of er_i_thjonustu, deleted_at on public.fyrirtaeki
  for each row execute function public.thjonusta_fra_fyrirtaeki();

-- BRÚ 2: breytingar í blobbunum tveimur → thjonusta. Diff á lyklum, aðeins það sem breyttist. Stöðvar aldrei vistun.
create or replace function public.thjonusta_fra_blob() returns trigger language plpgsql security definer set search_path = public as $$
declare r record; o jsonb; n jsonb;
begin
  o := coalesce(OLD.settings->'arsskodun_customers','{}'::jsonb); n := coalesce(NEW.settings->'arsskodun_customers','{}'::jsonb);
  if o is distinct from n then
    for r in
      select e.key::bigint fid, e.value->>'inspect_month' nm, coalesce((e.value->>'inspect_month_manual')::boolean,false) nman
      from jsonb_each(n) e
      where e.key ~ '^\d+$' and jsonb_typeof(e.value)='object'
        and (e.value->'inspect_month' is distinct from o->e.key->'inspect_month' or e.value->'inspect_month_manual' is distinct from o->e.key->'inspect_month_manual')
        and exists (select 1 from fyrirtaeki f where f.id = e.key::bigint)
    loop
      perform thjonusta_manudur_skra(r.fid, 'slokkvitaeki', case when r.nm ~ '^\d+$' and r.nm::int between 1 and 12 then r.nm::int end, r.nman, 'blob', 'kveikja app_settings');
    end loop;
  end if;
  o := coalesce(OLD.settings->'brunakerfi_customers','{}'::jsonb); n := coalesce(NEW.settings->'brunakerfi_customers','{}'::jsonb);
  if o is distinct from n then
    -- lyklar sem bættust við = í þjónustu; lyklar sem hurfu = úr þjónustu
    for r in select e.key::bigint fid from jsonb_each(n) e where e.key ~ '^\d+$' and not (o ? e.key) and exists (select 1 from fyrirtaeki f where f.id = e.key::bigint) loop
      insert into thjonusta (fyrirtaeki_id, kerfi, i_thjonustu, fra, uppruni, uppfaert_af) values (r.fid, 'brunavidvorunarkerfi', true, current_date, 'kveikja app_settings', 'kveikja')
      on conflict (fyrirtaeki_id, kerfi) do update set i_thjonustu = true, til = null, uppfaert_at = now(), uppfaert_af = 'kveikja app_settings' where not thjonusta.i_thjonustu;
    end loop;
    for r in select e.key::bigint fid from jsonb_each(o) e where e.key ~ '^\d+$' and not (n ? e.key) loop
      update thjonusta set i_thjonustu = false, til = current_date, uppfaert_at = now(), uppfaert_af = 'kveikja app_settings' where fyrirtaeki_id = r.fid and kerfi = 'brunavidvorunarkerfi' and i_thjonustu;
    end loop;
    for r in select e.key::bigint fid, e.value->>'inspect_month' nm from jsonb_each(n) e
             where e.key ~ '^\d+$' and jsonb_typeof(e.value)='object' and e.value->'inspect_month' is distinct from o->e.key->'inspect_month'
               and exists (select 1 from fyrirtaeki f where f.id = e.key::bigint) loop
      perform thjonusta_manudur_skra(r.fid, 'brunavidvorunarkerfi', case when r.nm ~ '^\d+$' and r.nm::int between 1 and 12 then r.nm::int end, false, 'blob', 'kveikja app_settings');
    end loop;
  end if;
  return NEW;
exception when others then
  return NEW;
end $$;
create or replace trigger trg_thjonusta_fra_blob after update of settings on public.app_settings
  for each row execute function public.thjonusta_fra_blob();

-- Næturs-samstilling: það sem kveikjur misstu af. Gamla kerfið ræður þar til skrifararnir eru færðir (fyrirtaeki.er_i_thjonustu vinnur).
create or replace function public.thjonusta_samstilla() returns table (adgerd text, n bigint) language plpgsql security definer set search_path = public as $$
declare k bigint;
begin
  -- nýir staðir án slökkvitækja-raðar
  insert into thjonusta (fyrirtaeki_id, kerfi, i_thjonustu, fra, uppruni, uppfaert_af)
  select f.id, 'slokkvitaeki', coalesce(f.er_i_thjonustu,false), case when coalesce(f.er_i_thjonustu,false) then f.created_at::date end, 'samstilling', 'samstilling'
  from fyrirtaeki f where f.deleted_at is null and not exists (select 1 from thjonusta t where t.fyrirtaeki_id = f.id and t.kerfi = 'slokkvitaeki')
  on conflict do nothing;
  get diagnostics k = row_count; adgerd := 'ny_slokkvitaeki_rod'; n := k; return next;
  -- i_thjonustu sem víkur frá fyrirtaeki (lifandi staðir)
  update thjonusta t set i_thjonustu = (coalesce(f.er_i_thjonustu,false) and f.deleted_at is null),
         til = case when coalesce(f.er_i_thjonustu,false) and f.deleted_at is null then null else coalesce(t.til, current_date) end,
         uppfaert_at = now(), uppfaert_af = 'samstilling'
  from fyrirtaeki f where f.id = t.fyrirtaeki_id and t.kerfi = 'slokkvitaeki' and t.i_thjonustu is distinct from (coalesce(f.er_i_thjonustu,false) and f.deleted_at is null);
  get diagnostics k = row_count; adgerd := 'slokkvitaeki_i_thjonustu_leidrett'; n := k; return next;
  -- brunakerfi úr blobbinu
  with blob as (select settings->'brunakerfi_customers' bk from app_settings order by id limit 1)
  insert into thjonusta (fyrirtaeki_id, kerfi, i_thjonustu, fra, uppruni, uppfaert_af)
  select f.id, 'brunavidvorunarkerfi', true, current_date, 'samstilling', 'samstilling'
  from blob, lateral jsonb_each(blob.bk) e(key,v) join fyrirtaeki f on f.id::text = e.key and f.deleted_at is null
  where not exists (select 1 from thjonusta t where t.fyrirtaeki_id = f.id and t.kerfi = 'brunavidvorunarkerfi')
  on conflict do nothing;
  get diagnostics k = row_count; adgerd := 'ny_brunakerfi_rod'; n := k; return next;
  return;
end $$;
revoke all on function public.thjonusta_samstilla() from public, anon, authenticated;

-- ═══════════════════════════════════════════════════════════════════════════
-- HLUTI 3 — v_thjonusta_stada, v_stadur_stada les thjonusta, cron
-- ═══════════════════════════════════════════════════════════════════════════
create or replace view public.v_thjonusta_stada as
with sk as (  -- nýjasta skýrsla/skoðun per (staður, kerfi)
  select fyrirtaeki_id, kerfi, max(ar) ar, max(dags) dags,
         (array_agg(manudur order by ar desc nulls last, dags desc nulls last))[1] manudur,
         (array_agg(taeki_fjoldi order by ar desc nulls last, dags desc nulls last))[1] taeki
  from stadur_atburdir where tegund in ('skyrsla','skyrsla_brunakerfi','skodun_brunakerfi') and coalesce((gogn->>'is_duplicate')::boolean,false) = false
  group by 1,2
), sko as (
  select fyrirtaeki_id, kerfi, max(dags) dags from stadur_atburdir where tegund in ('skodun_slokkvitaeki','skodun_brunakerfi') group by 1,2
), rk as (  -- nýjasti reikningur/úttektarsala per (staður, kerfi) — búðarsala telur ekki
  select fyrirtaeki_id, kerfi, max(ar) ar, max(dags) dags,
         (array_agg(manudur order by ar desc nulls last, dags desc nulls last))[1] manudur
  from stadur_atburdir
  where (tegund = 'reikningur' and coalesce((gogn->>'is_duplicate')::boolean,false) = false)
     or (tegund = 'sala' and coalesce(gogn->>'vidskiptategund','') in ('uttekt','brunakerfi','vatnsudakerfi','slokkvikerfi') and coalesce((gogn->>'is_credit')::boolean,false) = false)
  group by 1,2
), sm as (
  select fyrirtaeki_id, kerfi, max(dags) dags from stadur_atburdir where tegund in ('postur','simtal') group by 1,2
)
select
  t.id as thjonusta_id, t.fyrirtaeki_id, f.nafn, f.kennitala, f.stadur_nr, f.customer_base_id,
  t.kerfi, ke.heiti as kerfi_heiti, ke.teymi,
  t.i_thjonustu, t.fra, t.til, coalesce(t.tidni_man, ke.tidni_man) as tidni_man,
  coalesce(t.manudur, sk.manudur, rk.manudur)::int as manudur,
  case when t.manudur is not null then t.manudur_heimild when sk.manudur is not null then 'skyrsla' when rk.manudur is not null then 'reikningur' end as manudur_heimild,
  t.manudur as manudur_skrad, sk.manudur as manudur_skyrsla, rk.manudur as manudur_reikningur,
  greatest(sk.dags, sko.dags) as sidasta_skodun,
  sk.ar as skyrsla_ar, sk.taeki as skyrsla_taeki, rk.ar as reikningur_ar,
  case when coalesce(t.manudur, sk.manudur, rk.manudur) is not null and coalesce(t.tidni_man, ke.tidni_man) > 0
       then make_date(coalesce(greatest(sk.ar, rk.ar), extract(year from current_date)::int - 1) + greatest(1, coalesce(t.tidni_man, ke.tidni_man) / 12), coalesce(t.manudur, sk.manudur, rk.manudur)::int, 1) end as naesta_skodun,
  case when greatest(sk.ar, rk.ar) >= extract(year from current_date)::int and sk.ar >= extract(year from current_date)::int then 'skodad'
       when rk.ar >= extract(year from current_date)::int then 'reikningur_an_skyrslu'
       else 'eftir' end as stada_ars,
  t.samningur_id, t.verd_ar, t.athugasemd, t.uppruni, t.uppfaert_at,
  array_remove(array[
    case when t.i_thjonustu and coalesce(t.manudur, sk.manudur, rk.manudur) is null then 'manudur_vantar' end,
    case when t.i_thjonustu and coalesce(greatest(sk.ar, rk.ar),0) < extract(year from current_date)::int - 1 then 'ekkert_i_2_ar' end,
    case when not t.i_thjonustu and greatest(sk.ar, rk.ar) >= extract(year from current_date)::int - 1 then 'skjal_an_thjonustu' end,
    case when t.i_thjonustu and f.deleted_at is not null then 'eytt_i_thjonustu' end,
    case when t.manudur is not null and sk.manudur is not null and t.manudur <> sk.manudur and t.manudur_heimild <> 'handvirkt' then 'manudur_vs_skyrsla' end
  ], null) as osamraemi
from thjonusta t
join fyrirtaeki f on f.id = t.fyrirtaeki_id
join kerfi ke on ke.kodi = t.kerfi
left join sk  on sk.fyrirtaeki_id = t.fyrirtaeki_id and sk.kerfi = t.kerfi
left join sko on sko.fyrirtaeki_id = t.fyrirtaeki_id and sko.kerfi = t.kerfi
left join rk  on rk.fyrirtaeki_id = t.fyrirtaeki_id and rk.kerfi = t.kerfi
left join sm  on sm.fyrirtaeki_id = t.fyrirtaeki_id and sm.kerfi = t.kerfi
where f.deleted_at is null;
comment on view public.v_thjonusta_stada is 'Staðan per (staður, kerfi) (29.11.2026): í þjónustu, mánuður með heimild, síðasta/næsta skoðun, ár skýrslu og reiknings, ósamræmi. Ný þjónustutegund birtist hér sjálfkrafa.';
grant select on public.v_thjonusta_stada to authenticated;

select cron.unschedule(jobname) from cron.job where jobname in ('thjonusta-samstilla','stadur-atburdir-bakfylla');
select cron.schedule('stadur-atburdir-bakfylla', '45 5 * * *', $$select count(*) from public.stadur_atburdir_bakfylla(); select public.stadur_atburdir_kerfi_merkja();$$);
select cron.schedule('thjonusta-samstilla',      '50 5 * * *', $$select count(*) from public.thjonusta_samstilla()$$);
