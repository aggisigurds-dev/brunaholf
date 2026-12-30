-- 19.12.2026 (Agnar beiðni #175: "bakfylla jan-maí fjöldi tækja af hverri týpu seld úr reikningum 2026")
--
-- Stólpa-tímabilið (05.01.–07.05.2026) er ekki í `solur`, svo "Ný slökkvitæki seld" á Rekstrarskýrslunni
-- (netlify/functions/_rekstur.js, slokkvitaeki(): ut.ny telur aðeins g.solur) vantar alveg þetta tímabil.
-- Þetta view flokkar söluLÍNUR mv_tekjulidir_stolpi_linur (nú þegar afmarkað [2026-01-01,2026-05-01) —
-- sjá sql/2026-12-14_mv_tekjulidir_stolpi_linur.sql) í SELD NÝ TÆKI eftir týpu, og skilur frá þjónustulínum
-- (Akstur/Yfirferð/Hleðsla/Uppsetning/Veggfesting/O-hringur/öryggisinnsigli/Ársskoðun brunakerfis o.fl. —
-- það er VIÐHALD á tæki sem er þegar til, ekki sala á nýju).
--
-- Mælt beint á línutexta 19.12.2026 (sjá bokhald-stolpi.cjs-athugasemd um sama Stólpa-orðalag):
--   Slökkvitæki Duft 6kg 92 stk · Léttvatn 6L 81 · Duft 2kg 71 · Skilti/merkingar 53 · Reykskynjari optískur 43 ·
--   CO2 2kg 17 · Eldvarnarteppi 16 · Reykskynjari MINI 15 · Reykskynjari samtengdur 13 · CO2 5kg 7 ·
--   Skyndihjálparpúði 7 · ABF 6L 1 · Kolsýrukútur (nýr) 1  → samtals 269 slökkvitæki + 71 annað.
--
-- Fyrirvari (sami og bokhald-stolpi.cjs): hrein textaleit á Stólpa-orðalagi þessa tímabils — nær ekki
-- yfir aðra orðanotkun. Afturköllun: drop view public.v_stolpi_taeki_seld;

create or replace view public.v_stolpi_taeki_seld with (security_invoker = true) as
with linur as (
  select reikn_nr, dags, lysing, magn, einingaverd, upphaed from mv_tekjulidir_stolpi_linur
),
flokkad as (
  select *,
    case
      when lysing ~* '^Slökkvitæki Léttvatn 6 ?ltr' or lysing ~* 'Léttvatnsstæki 6ltr' then 'Slökkvitæki Léttvatn 6L'
      when lysing ~* '^Slökkvitæki ABF' then 'Slökkvitæki ABF 6L'
      when lysing ~* '^Slökkvitæki Duft 6 ?kg' then 'Slökkvitæki Duft 6kg'
      when lysing ~* '^Slökkvitæki Duft 2 ?kg' then 'Slökkvitæki Duft 2kg'
      when lysing ~* '^Slökkvitæki Co2 2 ?kg' then 'Slökkvitæki CO2 2kg'
      when lysing ~* '^Slökkvitæki Co2 5 ?kg' then 'Slökkvitæki CO2 5kg'
      when lysing ~* '^Slökkvitæki' then 'Slökkvitæki (annað)'
      when lysing ~* '^Reykskynjari MINI' then 'Reykskynjari MINI'
      when lysing ~* '^Reykskynjarar? Samtengd' then 'Reykskynjari samtengdur'
      when lysing ~* '^Reykskynjari' then 'Reykskynjari optískur'
      when lysing ~* '^Eldvarnarteppi' then 'Eldvarnarteppi'
      when lysing ~* '^Skilti' then 'Skilti/merkingar'
      when lysing ~* 'Kolsýrukútur n[yý]r' then 'Kolsýrukútur (nýr)'
      when lysing ~* '^Skyndihjálparpúði' then 'Skyndihjálparpúði'
      else null
    end as taeki_tegund
  from linur
)
select
  extract(year from dags)::int as ar,
  extract(month from dags)::int as manudur,
  taeki_tegund,
  count(*)::int as linur_n,
  sum(magn)::numeric as stk_selt,
  sum(upphaed)::numeric as kr_an_vsk
from flokkad
where taeki_tegund is not null
group by 1, 2, 3
order by 1, 2, stk_selt desc;

revoke all on public.v_stolpi_taeki_seld from anon, authenticated;
grant select on public.v_stolpi_taeki_seld to service_role;
