-- 2026-12-09  Nýir eignar-/kostnaðarflokkar á innkaup (ósk Agnars, beiðni #7)
-- Agnar valdi: verkfæri = BARA kostnaðarflokkur (engin eignaskrá), einnota = BARA kostnaður (engin birgðatalning).
-- Því er þetta HREIN viðbót í bok_undirflokkar (gögn, ekki skema). Engin birgðaskrá, enginn kóði.
--   • Verkfæri og áhöld  → rafmagnsverkfaeri (borvélar, sagir), smaverkfaeri (hamrar, tangir)
--   • Rekstrarvörur      → einnota (klútar, tuskur, bréf, skrúfur, einnota vörur úr Húsasmiðju/Redder)
-- Slökkvitæki-endursala (skynjarar, sjúkratöskur frá Öryggismiðstöð/Securitas/Bakvakt) fer í fyrirliggjandi
-- undirflokk 'vorur_endursala' — engin viðbót þar.
-- Dropdown í Færslum les bok_undirflokkar beint → birtast strax, engin birting (deploy) þarf.
--
-- Afturköllun:  delete from bok_undirflokkar where id in ('rafmagnsverkfaeri','smaverkfaeri','einnota');

insert into public.bok_undirflokkar (id, heiti, yfirflokkur, rod, nota) values
  ('rafmagnsverkfaeri', 'Rafmagnsverkfæri og vélar (borvélar, sagir)', 'Verkfæri og áhöld', 54, 'Borvélar, höggborvélar, sagir, slípirokkar o.fl. — kostnaður, ekki eignaskrá.'),
  ('smaverkfaeri',      'Smáverkfæri og handverkfæri (hamrar, tangir)', 'Verkfæri og áhöld', 55, 'Hamrar, tangir, skrúfjárn, hnífar, málbönd o.fl.'),
  ('einnota',          'Einnota rekstrarvörur (klútar, skrúfur, bréf)', 'Rekstrarvörur',      56, 'Blautklútar, tuskur, bréf, skrúfur, hanskar, einnota vörur — kostnaður, engin birgðatalning.')
on conflict (id) do nothing;

-- Viðbót: stærri verkfæri sem MÁ eignfæra (ósk Agnars). Skattaleg mörk (RSK, 41. gr. laga 90/2003):
-- rekstrarfjármuni UNDIR 250.000 kr má gjaldfæra að fullu á kaupári; YFIR 250.000 kr er skylt að eignfæra+fyrna.
-- Innri regla Agnars er strangari: stök vara ≥40.000 kr má setja í eignaryfirlit. 40.000–250.000 valkvætt, >250.000 skylda.
-- Afturköllun: delete from bok_undirflokkar where id = 'staerri_verkfaeri';
insert into public.bok_undirflokkar (id, heiti, yfirflokkur, rod, nota) values
  ('staerri_verkfaeri', 'Stærri verkfæri og tæki (eignfærð ≥40.000 kr)', 'Fyrnanlegar eignir (efnahagur)', 52,
   'Háþrýstidæla, þvottavél o.fl. Eignfært ≥40.000 (innri regla); skattaleg eignfærsluskylda fyrst >250.000 (41. gr. 90/2003).')
on conflict (id) do nothing;
