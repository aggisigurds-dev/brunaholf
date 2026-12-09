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
