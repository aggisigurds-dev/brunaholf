-- 2026-12-18 (Agnar, beidni #141: "Stólpi er bara jan-maí. Síðan nýja kerfið. 2026")
--
-- v_stolpi_flokkun (Stólpa-annállinn, reikningar_rename_log) nær aðeins yfir þann tíma sem Stólpi var í notkun —
-- fyrir 2026 er það 05.01.–07.05.2026, staðfest beint: `select min(dags),max(dags) from stolpi_reikningar
-- where extract(year from dags)=2026` -> 2026-01-05 / 2026-05-07, 612 raðir. Eftir það tekur nýja kerfið við og
-- þeir reikningar koma aldrei í Stólpa-annálinn. "Eftir ári" í Yfirsýn·Klára notaði thj_alls (úr v_stolpi_flokkun)
-- sem hluta af "heild" fyrir þjónustu-röðina (beidni #140), sem gaf 2026 aðeins 200 af heild — ranglega lágt, því
-- júní-desember vantar alveg úr þeirri tölu.
--
-- Lausn: v_gagnagrunnur (sem þegar telur customer_documents kerfisvítt, óháð uppruna — Stólpi-innlestur EÐA nýja
-- kerfið) fær tvo nýja dálka: k_uttekt_tengt og k_brunak_tengt (tengt-talning fyrir sömu flokka og núverandi
-- k_uttekt/k_brunak). Frontend notar nú (k_uttekt+k_brunak) sem nefnara og (k_uttekt_tengt+k_brunak_tengt) sem
-- teljara í stað v_stolpi_flokkun, svo 2026 fær rétta mynd af öllu árinu.
--
-- Dálkaröðun: nýju dálkarnir eru AFTAST — CREATE OR REPLACE VIEW leyfir ekki að endurraða né endurnefna
-- núverandi úttaksdálka (Postgres villa 42P16 ef reynt).

create or replace view public.v_gagnagrunnur with (security_invoker = true) as
with excel as (
  select extract(year from stolpi_reikningar.dags)::integer as ar,
    count(*) filter (where stolpi_reikningar.tegund <> 'kredit'::text or stolpi_reikningar.tegund is null) as excel_reikn,
    count(*) filter (where stolpi_reikningar.tegund = 'kredit'::text) as excel_kredit,
    count(*) as stolpi_alls,
    count(*) filter (where stolpi_reikningar.kt10 = '9999999999'::text) as stolpi_stadgreitt
  from stolpi_reikningar
  where stolpi_reikningar.dags is not null
  group by (extract(year from stolpi_reikningar.dags)::integer)
), docs as (
  select customer_documents.year as ar,
    count(*) filter (where customer_documents.doc_type = 'reikningur'::text) as kerfi_reikn,
    count(*) filter (where customer_documents.doc_type = 'reikningur'::text and customer_documents.vidskiptategund = 'uttekt'::text) as k_uttekt,
    count(*) filter (where customer_documents.doc_type = 'reikningur'::text and customer_documents.vidskiptategund = 'bud'::text) as k_bud,
    count(*) filter (where customer_documents.doc_type = 'reikningur'::text and customer_documents.vidskiptategund = 'brunakerfi'::text) as k_brunak,
    count(*) filter (where customer_documents.doc_type = 'reikningur'::text and (customer_documents.vidskiptategund is null or (customer_documents.vidskiptategund <> all (array['uttekt'::text, 'bud'::text, 'brunakerfi'::text])))) as k_ovisst,
    count(*) filter (where customer_documents.doc_type = 'reikningur'::text and customer_documents.fyrirtaeki_id is not null) as kerfi_tengt,
    count(*) filter (where customer_documents.doc_type = any (array['uttektarskyrsla'::text, 'brunakerfi'::text])) as skyrslur,
    count(*) filter (where customer_documents.link_ok is false) as hlekkir_daudir,
    count(*) filter (where customer_documents.link_ok is true) as hlekkir_lifandi,
    count(*) filter (where customer_documents.link_ok is null) as hlekkir_oprofad,
    count(*) as alls_skjol,
    count(*) filter (where customer_documents.doc_type = 'reikningur'::text and customer_documents.vidskiptategund = 'uttekt'::text and customer_documents.fyrirtaeki_id is not null) as k_uttekt_tengt,
    count(*) filter (where customer_documents.doc_type = 'reikningur'::text and customer_documents.vidskiptategund = 'brunakerfi'::text and customer_documents.fyrirtaeki_id is not null) as k_brunak_tengt
  from customer_documents
  where customer_documents.year is not null
  group by customer_documents.year
), uc as (
  select uttaeki.fyrirtaeki_id, count(*) as n from uttaeki group by uttaeki.fyrirtaeki_id
), par as (
  select dp.year as ar,
    count(*) filter (where dp.report_doc_id is not null and dp.invoice_doc_id is not null) as full_par,
    count(*) filter (where dp.report_doc_id is not null and dp.invoice_doc_id is not null and rd.skyrsla_taeki_alls is not null) as par_med_taekjatolu,
    count(*) filter (where dp.report_doc_id is not null and dp.invoice_doc_id is not null and rd.skyrsla_taeki_alls is not null and rd.skyrsla_taeki_alls = uc.n) as samraemi_taeki
  from document_pairs dp
    left join customer_documents rd on rd.id = dp.report_doc_id
    left join uc on uc.fyrirtaeki_id = dp.fyrirtaeki_id
  where dp.year is not null
  group by dp.year
)
select coalesce(e.ar, d.ar, p.ar) as ar,
  coalesce(e.excel_reikn, 0::bigint) as excel_reikn,
  coalesce(e.excel_kredit, 0::bigint) as excel_kredit,
  coalesce(d.kerfi_reikn, 0::bigint) as kerfi_reikn,
  coalesce(d.k_uttekt, 0::bigint) as k_uttekt,
  coalesce(d.k_bud, 0::bigint) as k_bud,
  coalesce(d.k_brunak, 0::bigint) as k_brunak,
  coalesce(d.k_ovisst, 0::bigint) as k_ovisst,
  coalesce(d.kerfi_tengt, 0::bigint) as kerfi_tengt,
  coalesce(d.skyrslur, 0::bigint) as skyrslur,
  coalesce(d.hlekkir_daudir, 0::bigint) as hlekkir_daudir,
  coalesce(d.hlekkir_lifandi, 0::bigint) as hlekkir_lifandi,
  coalesce(d.hlekkir_oprofad, 0::bigint) as hlekkir_oprofad,
  coalesce(d.alls_skjol, 0::bigint) as alls_skjol,
  coalesce(p.full_par, 0::bigint) as full_par,
  coalesce(p.par_med_taekjatolu, 0::bigint) as par_med_taekjatolu,
  coalesce(p.samraemi_taeki, 0::bigint) as samraemi_taeki,
  greatest(coalesce(e.excel_reikn, 0::bigint) - coalesce(d.kerfi_reikn, 0::bigint), 0::bigint) as vantar_i_kerfi,
  coalesce(e.stolpi_alls, 0::bigint) as stolpi_alls,
  coalesce(e.stolpi_stadgreitt, 0::bigint) as stolpi_stadgreitt,
  coalesce(d.k_uttekt_tengt, 0::bigint) as k_uttekt_tengt,
  coalesce(d.k_brunak_tengt, 0::bigint) as k_brunak_tengt
from excel e
  full join docs d on d.ar = e.ar
  full join par p on p.ar = coalesce(e.ar, d.ar)
where coalesce(e.ar, d.ar, p.ar) >= 2020 and coalesce(e.ar, d.ar, p.ar) <= 2030
order by (coalesce(e.ar, d.ar, p.ar));

-- Staðfest live (18.12.2026): k_uttekt/k_uttekt_tengt/k_brunak/k_brunak_tengt fyrir 2023-2026:
-- 2023: 579/547, 11/11 · 2024: 536/524, 13/13 · 2025: 703/664, 16/16 · 2026: 842/825, 26/26
-- "Eftir ári" þjónusta-röð: 2025 719 tengt 680 (94.6%), 2026 868 tengt 851 (98.0%) — nær núna öllu árinu,
-- ekki bara Stólpa-tímabilinu jan-maí.
