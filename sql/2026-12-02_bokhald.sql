-- Bókhald (02.12.2026, Agnar): undirbúningskerfi fyrir VSK-skil og ársreikning beggja félaga.
-- Kerfið safnar fylgiskjölum, parar við banka og flokkar á lykla; bókari fer yfir og skilar. Kerfið skilar
-- ALDREI neinu til Skattsins. Félögin tvö eru alltaf aðskilin: felag = 'brunaholf' | 'slokkvitaeki'.
--
-- Allt hér er VIÐBÓT (add column if not exists / create table if not exists) — engu breytt, engu eytt.

-- ── 1. kostnadur verður fylgiskjalaskrá beggja félaga ────────────────────────────────────────────────
alter table public.kostnadur
  add column if not exists felag            text,            -- brunaholf | slokkvitaeki | null = óvíst
  add column if not exists uppruni          text not null default 'postur',  -- postur | pv | drive | vasinn | birgjasida | redder
  add column if not exists uppruna_id       text,            -- postur_vidhengi.id / Drive file id
  add column if not exists sha256           text,
  add column if not exists kaupandi         text,
  add column if not exists kaupandi_kt      text,
  add column if not exists seljandi_vsknr   text,
  add column if not exists upphaed_an_vsk   numeric,
  add column if not exists vsk_24           numeric,
  add column if not exists vsk_11           numeric,
  add column if not exists lykill           text,            -- bok_lyklar.numer (DK-grunnlykill)
  add column if not exists innskattur_fradrattarbaer boolean, -- null = óákveðið
  add column if not exists bank_tx_id       bigint,          -- bank_transactions.id (parað)
  add column if not exists drive_file_id    text,
  add column if not exists skraarheiti      text,            -- dags_nr_seljandi_kt_upphaed.pdf, reiknað úr röðinni
  add column if not exists uppfaerir_birgdir boolean,        -- null = erfir frá bok_birgjar
  add column if not exists tvitak_af        bigint;          -- id frumraðar ef sama skjal barst tvisvar
update public.kostnadur set felag = 'slokkvitaeki' where felag is null and account = 'eldklar@eldklar.is';
create index if not exists kostnadur_felag_dags_idx on public.kostnadur (felag, dags);
create index if not exists kostnadur_uppruni_idx on public.kostnadur (uppruni, uppruna_id);
create index if not exists kostnadur_sha_idx on public.kostnadur (sha256);
create index if not exists kostnadur_tvitak_idx on public.kostnadur (seljandi_kt, reikningsnr);

-- ── 2. Lyklar (grunnlyklanúmer DK), birgjar, bankareikningar, paranir, tímabil ───────────────────────
create table if not exists public.bok_lyklar (
  numer       text primary key,              -- DK-lykilnúmer
  heiti       text not null,
  flokkur     text,                          -- tekjur | vorunotkun | laun | rekstrarkostnadur | fjarmagn | eignir | skuldir | eigid_fe
  vsk_threp   numeric,                       -- sjálfgefið VSK-þrep lykils (24 | 11 | 0 | null)
  rod         integer,
  stadfest_af text,                          -- hver staðfesti númerið (dkPlus / bókari) — aldrei giskað
  created_at  timestamptz not null default now()
);
create table if not exists public.bok_birgjar (
  id          bigserial primary key,
  kt          text unique,                   -- 10 tölustafir
  nafn        text not null,
  vsknr       text,
  lykill      text,                          -- sjálfgefinn bókhaldslykill
  flokkur     text,                          -- sjálfgefinn flokkur í kostnadur
  gatt_url    text,                          -- þjónustusíða birgis (mínar síður) — aðeins tengill, engin lykilorð
  uppfaerir_birgdir boolean not null default false,  -- innkaup frá birgi fara í birgðatillögur
  nota        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table if not exists public.bank_reikningar (
  id          bigserial primary key,
  felag       text not null,                 -- brunaholf | slokkvitaeki
  banki       text,
  numer       text not null,                 -- banki-hb-reikningsnr
  heiti       text,
  lykill      text,
  virkur      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (felag, numer)
);
alter table public.bank_transactions add column if not exists reikningur_id bigint;
create table if not exists public.bok_paranir (
  id            bigserial primary key,
  felag         text not null,
  bank_tx_id    bigint,                      -- bank_transactions.id
  kostnadur_id  bigint,                      -- fylgiskjal (innkaup)
  sala_ref      text,                        -- 'solur:<id>' | 'invoices:<id>' (innborgun)
  upphaed       numeric,
  vissa         numeric,                     -- 0–1 úr pörunarvél
  stada         text not null default 'tillaga',  -- tillaga | stadfest | hafnad
  stadfest_af   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists bok_paranir_tx_idx on public.bok_paranir (bank_tx_id);
create index if not exists bok_paranir_kost_idx on public.bok_paranir (kostnadur_id);
create table if not exists public.bok_timabil (
  felag       text not null,
  timabil     text not null,                 -- '2026-09' = sep–okt (fyrri mánuður tvímánaðatímabils)
  stada       text not null default 'opid',  -- opid | til_yfirferdar | skilad
  skilad_at   timestamptz,
  skilad_af   text,
  tolur       jsonb,                         -- frystar tölur þegar bókari hefur skilað
  nota        text,
  updated_at  timestamptz not null default now(),
  primary key (felag, timabil)
);

-- Innlestrarreglur (Agnar 02.12.2026: „kerfið reyni að skera úr um hvað var keypt og á hvaða bókhaldslykil
-- hver vara tilheyrir … auðvelt fyrir mig að breyta, setja nýjar automatic innlestrarreglur“).
-- Regla = skilyrði (birgir og/eða texti/vörunúmer í línu) → lykill, flokkur, VSK-frádráttur, birgðir.
-- Lægsta `rod` vinnur. Hver lína í kostnadur.linur fær { lykill, lykill_ur: 'regla:<id>' | 'ai' | 'handvirkt' };
-- handvirk breyting er ALDREI yfirskrifuð af reglu.
create table if not exists public.bok_reglur (
  id            bigserial primary key,
  heiti         text not null,
  felag         text,                        -- null = bæði félög
  seljandi_kt   text,                        -- null = allir birgjar
  texti         text,                        -- hluti úr línulýsingu (ilike), null = öll lína
  vorunr        text,                        -- vörunúmer seljanda (nákvæmt), null = öll
  lykill        text,                        -- → bok_lyklar.numer
  flokkur       text,
  innskattur_fradrattarbaer boolean,         -- t.d. false á risnu / fólksbíl
  uppfaerir_birgdir boolean,
  rod           integer not null default 100,
  virk          boolean not null default true,
  buin_til_af   text,
  nota          text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists bok_reglur_kt_idx on public.bok_reglur (seljandi_kt) where virk;
alter table public.bok_reglur enable row level security;

-- ── 3. Aðgangur: aðeins þjónustulykill (föllin). Engin anon-stefna — birgjaskrá og bankagögn eru ekki opinber.
alter table public.bok_lyklar enable row level security;
alter table public.bok_birgjar enable row level security;
alter table public.bank_reikningar enable row level security;
alter table public.bok_paranir enable row level security;
alter table public.bok_timabil enable row level security;

-- ── 4. Sýn: raunveruleg innkaupaskjöl, tvítekningar síaðar (sami seljandi + reikningsnúmer = eitt skjal) ──
create or replace view public.v_bok_innkaup with (security_invoker = true) as
select distinct on (coalesce(k.seljandi_kt, 'x' || k.id::text), coalesce(nullif(regexp_replace(lower(k.reikningsnr), '[^0-9a-z]', '', 'g'), ''), 'x' || k.id::text))
  k.id, k.felag, k.uppruni, k.account, k.tegund, k.flokkur, k.lykill, k.seljandi, k.seljandi_kt, k.seljandi_vsknr,
  k.kaupandi, k.kaupandi_kt, k.reikningsnr, k.dags, k.gjalddagi, k.upphaed, k.upphaed_an_vsk, k.vsk, k.vsk_24, k.vsk_11,
  k.gjaldmidill, k.stada, k.ai_vissa, k.innskattur_fradrattarbaer, k.bank_tx_id, k.skraarheiti, k.storage_path, k.skra_nafn
from public.kostnadur k
where k.tegund in ('reikningur', 'kreditreikningur', 'kvittun', 'tollskjal')
  and k.tvitak_af is null
  and k.ai_villa is null
order by coalesce(k.seljandi_kt, 'x' || k.id::text),
         coalesce(nullif(regexp_replace(lower(k.reikningsnr), '[^0-9a-z]', '', 'g'), ''), 'x' || k.id::text),
         (k.stada = 'yfirfarid') desc, (k.vsk is not null) desc, k.id;

-- ── 5. Stillingar: Drive-mappan með bókhaldsreikningum (undirmöppur „Brunahólf 2026“ / „Slökkvitæki 2026“).
-- drive_reikningur (valfrjálst) = tengda Google-netfangið sem á möppuna; sjálfgefið fyrsti tengdi aðgangurinn.
insert into public.app_kv (key, value, updated_at)
values ('bok_stillingar', '{"drive_mappa":"1U0Xhh1wXP5qnKqr-Hsuah6WhvpCBpCzk"}'::jsonb, now())
on conflict (key) do nothing;

-- ── 6. Lyklastýring (02.12.2026): framtalslyklar RSK 1.04 + tenging bókhaldslykils við framtalsreit ──
-- bok_framtalslyklar: reitir skattframtals rekstraraðila. Aðeins reitir sem sáust í frumheimild Skattsins
-- fá stadfest = true; utgafa = tekjuárið sem eyðublaðið á við (reitir breytast milli ára).
create table if not exists public.bok_framtalslyklar (
  numer       text primary key,
  heiti       text not null,
  kafli       text,
  tegund      text,                          -- tekjur | gjold | eignir | skuldir | eigid_fe | skattur | annad
  formerki    text,
  utgafa      text,
  stadfest    boolean not null default false,
  heimild     text,
  rod         integer,
  created_at  timestamptz not null default now()
);
alter table public.bok_framtalslyklar enable row level security;
alter table public.bok_lyklar
  add column if not exists framtalslykill text,            -- → bok_framtalslyklar.numer
  add column if not exists virkur boolean not null default true,   -- lykli er aldrei eytt, aðeins gerður óvirkur
  add column if not exists nota text,
  add column if not exists updated_at timestamptz not null default now();

-- ── 7. VSK-kóði lykils (U2 = sala efra þrep, I1 = innkaup neðra þrep …), eins og í lyklalistum Reglu og DK.
alter table public.bok_lyklar add column if not exists vsk_kodi text;

-- ── 8. Undirflokkar (Agnar 02.12.2026: „þú mátt alveg búa til einhverja flokka, sem við finnum lykil á síðar“) ──
-- bok_undirflokkar: flokkur (yfirflokkur) + undirflokkur með TILLÖGU að framtalsreit; `lykill` er tómur þar til
-- bókhaldslykill er valinn. kostnadur.undirflokkur vísar hingað. Reglur eftir seljanda eru í bok_reglur
-- (undirflokkur, seljandi_kt / seljandi_nafn, texti) og þeim er beitt með bok_beita_reglum(): aðeins á skjöl sem
-- hafa ENGAN undirflokk, svo handvirkt val yfirskrifast aldrei. Upphafsgögnin (18 undirflokkar, 108 reglur) voru
-- sett inn með migration `bokhald_undirflokkar_2026_12_02`; þau eru gögn, ekki skema, og eru ekki endurtekin hér.
create table if not exists public.bok_undirflokkar (
  id            text primary key,
  heiti         text not null,
  yfirflokkur   text not null,
  framtalslykill text,
  lykill        text,
  rod           integer not null default 100,
  virkur        boolean not null default true,
  nota          text,
  created_at    timestamptz not null default now()
);
alter table public.bok_undirflokkar enable row level security;
alter table public.kostnadur add column if not exists undirflokkur text;
alter table public.bok_reglur add column if not exists undirflokkur text, add column if not exists seljandi_nafn text;

-- ── 9. Vörureglur (02.12.2026): regla á vöruheiti/vörunúmer, hjá einum seljanda eða öllum ──
-- undirflokkur_ur segir hvaðan flokkunin kom: 'regla:<id>', 'bakfall' eða 'handvirkt' (handvirkt er aldrei yfirskrifað).
-- rod: 20 = seljandi + vara, 30 = vara hjá öllum, 40 = seljandi einn (búið til af notanda), 50 = upphafsreglur.
alter table public.kostnadur add column if not exists undirflokkur_ur text;

create or replace function public.bok_beita_reglum() returns integer
language plpgsql security definer set search_path to 'public' as $function$
declare n integer := 0; m integer := 0;
begin
  -- Reglum er beitt á öll fylgiskjöl sem EKKI voru flokkuð handvirkt. Lægsta rod vinnur (sértækasta reglan).
  -- Texti reglunnar er leitað í samantekt skjalsins OG í vörulínum þess (lýsing og vörunúmer).
  with hitt as (
    select distinct on (k.id) k.id, r.undirflokkur, r.id as regla
    from kostnadur k join bok_reglur r on r.virk and r.undirflokkur is not null
      and (r.seljandi_kt is not null or r.seljandi_nafn is not null or r.texti is not null)
      and (r.seljandi_kt is null or r.seljandi_kt = k.seljandi_kt)
      and (r.seljandi_nafn is null or k.seljandi ilike r.seljandi_nafn)
      and (r.felag is null or r.felag = k.felag)
      and (r.texti is null or k.samantekt ilike '%' || r.texti || '%'
           or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(k.linur) = 'array' then k.linur else '[]'::jsonb end) l
                      where (l->>'lysing') ilike '%' || r.texti || '%' or (l->>'vorunr') ilike '%' || r.texti || '%'))
    where coalesce(k.undirflokkur_ur, '') <> 'handvirkt' and k.tegund in ('reikningur','kreditreikningur','kvittun','tollskjal')
    order by k.id, r.rod, r.id desc)
  update kostnadur k set undirflokkur = hitt.undirflokkur, undirflokkur_ur = 'regla:' || hitt.regla
    from hitt where hitt.id = k.id and (k.undirflokkur is distinct from hitt.undirflokkur or k.undirflokkur_ur is distinct from 'regla:' || hitt.regla);
  get diagnostics n = row_count;
  update kostnadur k set undirflokkur_ur = 'bakfall', undirflokkur = case k.flokkur when 'lager' then 'vorur_endursala' when 'efni' then 'brunathettiefni' when 'bill' then 'bilar'
      when 'hugbunadur' then 'hugbunadur' when 'verkstaedi' then 'verkstaedi' when 'verk' then 'undirverktakar' when 'rekstur' then 'annar_rekstur' else 'til_urskurdar' end
    where k.undirflokkur is null and k.tegund in ('reikningur','kreditreikningur','kvittun','tollskjal');
  get diagnostics m = row_count;
  return n + m;
end $function$;
revoke all on function public.bok_beita_reglum() from public, anon, authenticated;
grant execute on function public.bok_beita_reglum() to service_role;

-- ── 10. Bankayfirlit (03.12.2026): hreyfingar bankareikninga beggja félaga. Aðeins þjónustulykill (RLS án reglna).
-- Pörun við fylgiskjöl er reiknuð í bok-banki.js; aðeins ákvarðanir notanda vistast (bok_paranir.bank_tx_id → þessi tafla).
create table if not exists public.bok_bankafaerslur (
  id bigint generated always as identity primary key,
  felag text not null check (felag in ('brunaholf','slokkvitaeki')),
  reikningur text not null,
  bokunardagur date not null,
  vaxtadagur date,
  motadili text, motadili_kt text, skyring text, skyring_greidslu text, tilvisun text, tilvisunarnr text, innlausnarbanki text,
  upphaed bigint not null,
  stada bigint not null,
  lykill text not null unique,
  handvirk_merking text check (handvirk_merking in ('tharf_ekki','vantar')),
  nota text, merkt_af text, flutt_af text,
  created_at timestamptz not null default now()
);
create index if not exists bok_bankafaerslur_dags_idx on public.bok_bankafaerslur (felag, bokunardagur);
alter table public.bok_bankafaerslur enable row level security;
revoke all on public.bok_bankafaerslur from anon, authenticated;
