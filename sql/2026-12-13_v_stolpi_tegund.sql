-- 13.12.2026 — v_stolpi_tegund: sölutegund hvers Stólpareiknings (úttekt · kerfi · búðarsala · óflokkað).
--
-- Hvers vegna: Agnar 13.12.2026 á Rekstrarskýrslunni: „geturðu sett inn skiptinguna milli úttekta og búðarsölu fyrir bæði
-- 2025 og 2026". Appið ber sölutegund á hverri sölu (solur.vidskiptategund); Stólpi geymir aðeins haus reikningsins.
-- Flokkunin er sótt þangað sem hún er þegar til, í þessari röð, og heimildin fylgir hverri röð:
--   1. reikningar_rename_log.flokkur — PDF-ið lesið (reikningar-rename.js: lína Akstur/Skýrslugerð = úttekt, 3xx = brunakerfi, annað = verslun)
--   2. customer_documents.vidskiptategund — reikningurinn er skjal í kerfinu
--   3. reikningslinur — línur lesnar: Akstur/Skýrslugerð = úttekt, annars búðarsala (regla Agnars 12.12.2026)
--   4. stolpi_reikningar.vidskiptategund
--   5. tengdur reikningur (kredit_tengsl): kreditnóta erfir tegund reikningsins sem hún bakfærir, og öfugt
--   6. staðgreiðslukennitala 999999-9999 án lesins reiknings = búðarsala (2025: 512 af 513 lesnum staðgreiðslureikningum voru verslun)
--   7. annars 'oflokkad' — reikningurinn hefur ekki verið lesinn; ALDREI giskað
--
-- Mælt við stofnun (upphæð með vsk, summan = stolpi_reikningar upp á krónu):
--   2025: úttektir 17.638.872 · kerfi 4.425.359 · búðarsala 21.110.452 · óflokkað 52.579 (6 raðir) = 43.227.262
--   2026 jan–maí: úttektir 7.262.950 · kerfi 2.023.895 · búðarsala 3.269.155 · óflokkað 6.132.365 (203 raðir, PDF ólesin) = 18.688.365
--
-- Uppfært sama dag: Stólpaútprentanir jan–maí 2026 í Drive (839 PDF í þremur möppum) lesnar með reikningar-rename
-- (action 'scan': skráir aðeins flokkun í reikningar_rename_log, engu breytt í Drive). Óflokkað 2026 fór úr 203 röðum í 8:
--   2026 jan–maí: úttektir 8.020.569 · kerfi 2.036.114 · búðarsala 8.075.935 · óflokkað 555.747 (8 raðir, PDF fannst ekki) = 18.688.365
--   2025 (eftir regluna „næst Stólpaupphæð“): úttektir 17.672.784 · kerfi 4.391.447 · búðarsala 21.110.452 · óflokkað 52.579 = 43.227.262
--
-- Ein röð per röð í stolpi_reikningar (engin margföldun: allar hliðartöflur eru þjappaðar á reikningsnúmer).
-- Engin nöfn né kennitölur. Lesið með service-role úr netlify/functions/rekstrarskyrsla.js (árshamur).
-- Afturköllun: drop view if exists public.v_stolpi_tegund;

create or replace view public.v_stolpi_tegund with (security_invoker = true) as
with lg as (
  select regexp_replace(coalesce(reikn_nr,''),'[^0-9]','','g') as nr, flokkur, updated_at,
         nullif(left(regexp_replace(coalesce(upphaed,''),'[^0-9]','','g'), 12),'')::numeric as upph
  from public.reikningar_rename_log where flokkur is not null
),
s as (
  select reikn_nr, dags, upphaed, tegund, kt10, vidskiptategund,
         regexp_replace(coalesce(reikn_nr,''),'[^0-9]','','g') as nr,
         regexp_replace(coalesce(kredit_tengsl,''),'[^0-9]','','g') as tnr
  from public.stolpi_reikningar
),
-- Fleiri en eitt lesið skjal getur borið sama reikningsnúmer (tvítök, kreditnóta merkt upprunalega númerinu, eða númer
-- lesið af röngu skjali: 107643 las 13.12 skjal upp á 235.915 kr þótt reikningurinn sé 193.600 kr). Skjalið sem er næst
-- Stólpaupphæðinni ræður; standi þau jöfn ræður nýjasti lesturinn.
l as (
  select distinct on (s.reikn_nr) s.reikn_nr, lg.flokkur
  from s join lg on lg.nr = s.nr and s.nr <> ''
  order by s.reikn_nr, abs(coalesce(lg.upph, 1e15) - round(abs(s.upphaed))) asc, lg.updated_at desc
),
cd as (
  select regexp_replace(coalesce(invoice_number,''),'[^0-9]','','g') as nr,
         case when bool_or(vidskiptategund = 'uttekt') then 'uttekt'
              when bool_or(vidskiptategund in ('brunakerfi','vatnsudakerfi','slokkvikerfi')) then 'kerfi'
              when bool_or(vidskiptategund = 'bud') then 'bud' end as tg
  from public.customer_documents
  where doc_type = 'reikningur' and invoice_number is not null group by 1
),
rl as (
  select regexp_replace(coalesce(reikningur_nr,''),'[^0-9]','','g') as nr,
         bool_or(lysing ~* 'akstur|sk[ýy]rsluger') as utt
  from public.reikningslinur group by 1
),
eigin as (
  select s.*,
    case when l.flokkur = 'slokkvitaeki' then 'uttekt' when l.flokkur = 'brunakerfi' then 'kerfi' when l.flokkur = 'verslun' then 'bud'
         when cd.tg is not null then cd.tg
         when rl.utt then 'uttekt' when rl.nr is not null then 'bud'
         when s.vidskiptategund = 'uttekt' then 'uttekt'
         when s.vidskiptategund in ('brunakerfi','vatnsudakerfi','slokkvikerfi') then 'kerfi'
         when s.vidskiptategund = 'bud' then 'bud' end as tg,
    case when l.flokkur in ('slokkvitaeki','brunakerfi','verslun') then 'reikningur lesinn'
         when cd.tg is not null then 'skjal í kerfinu'
         when rl.nr is not null then 'reikningslínur'
         when s.vidskiptategund in ('uttekt','brunakerfi','vatnsudakerfi','slokkvikerfi','bud') then 'stólpi' end as hm
  from s
  left join l  on l.reikn_nr = s.reikn_nr
  left join cd on s.nr <> '' and cd.nr = s.nr
  left join rl on s.nr <> '' and rl.nr = s.nr
),
tengt as (
  select distinct on (nr) nr, tg from eigin where tg is not null and nr <> '' order by nr
)
select e.reikn_nr, e.dags, e.upphaed, e.tegund,
  coalesce(e.tg, t.tg, case when e.kt10 = '9999999999' then 'bud' end, 'oflokkad') as tegund_solu,
  case when e.tg is not null then e.hm
       when t.tg is not null then 'tengdur reikningur'
       when e.kt10 = '9999999999' then 'staðgreiðslukennitala'
       else 'ólesinn' end as heimild
from eigin e
left join tengt t on e.tnr <> '' and t.nr = e.tnr;

revoke all on public.v_stolpi_tegund from anon, authenticated;
grant select on public.v_stolpi_tegund to service_role;
