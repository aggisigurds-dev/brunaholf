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
-- Afturköllun: delete from bok_undirflokkar where id = 'staerri_verkfaeri';
insert into public.bok_undirflokkar (id, heiti, yfirflokkur, rod, nota) values
  ('staerri_verkfaeri', 'Stærri verkfæri og tæki (eignfærð ≥250.000 kr)', 'Fyrnanlegar eignir (efnahagur)', 52,
   'Háþrýstidæla, þvottavél o.fl. — lögbundin eignfærsluskylda >250.000 kr (41. gr. 90/2003): eignfært + fyrnt í efnahag.')
on conflict (id) do update set heiti = excluded.heiti, nota = excluded.nota;

-- Beiðni #9 (09.12): Agnar vill TVÖ eignaþrep. 40.000–249.999 kr = „smáeignir" skráðar fyrir okkur í
-- innra eignayfirlit (má lögum skv. gjaldfæra að fullu, svo hann dregur línuna út úr eignaflokki við
-- ársreikningagerð). ≥250.000 kr = raunveruleg fyrnanleg eign (staerri_verkfaeri hér að ofan).
-- Afturköllun: delete from bok_undirflokkar where id = 'smaeignir';
insert into public.bok_undirflokkar (id, heiti, yfirflokkur, rod, nota) values
  ('smaeignir', 'Smáeignir — verkfæri og tæki 40.000–249.999 kr', 'Smáeignir (innra eignayfirlit)', 51,
   'Innri skráning Agnars: stakur hlutur 40.000–249.999 kr má gjaldfæra að fullu (mörk 250.000, 41. gr. 90/2003) en er skráður hér til eignayfirlits. Dreginn út úr eignaflokki við ársreikningagerð.')
on conflict (id) do update set heiti = excluded.heiti, yfirflokkur = excluded.yfirflokkur, rod = excluded.rod, nota = excluded.nota;
