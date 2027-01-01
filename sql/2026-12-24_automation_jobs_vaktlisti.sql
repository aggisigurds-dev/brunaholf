-- Vaktlistinn (automation_jobs): störf sem keyra sjálfkrafa en dagleg heilsa vissi ekki af.
-- Mælt 24.12.2026: 10 störf skráðu keyrslur án þess að vera á listanum og 8 skráðu ekkert. Mörkin per starf eru í
-- netlify/functions/_starfaaetlun.js, ekki hér.
--
-- KEYRIST EFTIR BIRTINGU beggja vefja (föllin skrá sig ekki fyrr). Skrifar aðeins í automation_jobs; engu er eytt.
-- Endurkeyranlegt. Lýsingartextar sem þegar eru til haldast; áætlunartexti og keyrandi eru leiðrétt.

insert into public.automation_jobs (name, label, description, schedule, runner, enabled) values
  ('drog-timar',                'Tímar á drög',                          'Færir nýja tíma á opin drög.',                                    'Á 2 klst. fresti (:25)',                       'netlify', true),
  ('timavera-reconcile',        'Tímavera — næturspeglun 60 daga',       'Nær breytingum sem eru gerðar löngu eftir á.',                    'Daglega 04:40',                                'netlify', true),
  ('payday-reikningur-spegla',  'Payday — spegill reikninga',            'Staða og greiðslur reikninga Brunahólfs.',                        'Daglega 07:20 og 15:20',                       'netlify', true),
  ('efnislisti-lestur',         'Efnislisti — lestur á nýjum reikningum', 'Les efni og tíma úr fylgiskjölum nýrra Brunahólfsreikninga (frá nr. 409) og birtir í Heimdalli þau sem stemma við upphæð.', 'Daglega 07:45 og 15:45', 'netlify', true),
  ('redder-read',               'Redder — lestur úr Drive',              'Les nýja efnisreikninga úr Drive.',                               'Daglega 09:50, 13:50 og 17:50',                'netlify', true),
  ('redder-bridge',             'Redder — úr pósti (brú)',               'Færir reikninga úr pósti í Drive.',                               'Á 30 mín. fresti (Task Scheduler)',            'luna-bridge', true),
  ('bok-lesa',                  'Bókhald — lestur fylgiskjala',          'Les ný fylgiskjöl úr pósti og Drive í kostnað.',                  'Daglega 06:05 og 14:05',                       'netlify', true),
  ('bok-teya-uppfaera',         'Teya — uppgjörsskýrslur',               'Sækir nýjar uppgjörsskýrslur úr pósti.',                          'Daglega 13:30',                                'netlify', true),
  ('company-mail-upphitun',     'Póstmerki á fyrirtækjum — upphitun',    'Reiknar póstmerkin fyrirfram. Árangur er skráður á 6 klst. fresti.', 'Á 15 mín. fresti 06–22',                    'netlify', true),
  ('daily-health',              'Dagleg heilsa — vaktin sjálf',          'Sendir ábendingar þegar eitthvað er að.',                         'Daglega 07:10',                                'netlify', true),
  ('skipanabord-vakt',          'Skipanaborð — morgun- og kvöldvakt',    'Mælir ljósin á Skipanaborðinu og skráir hvað versnaði. Sendir ekkert.', 'Daglega 07:20 og 21:20',                 'netlify', true),
  ('teya-faerslur',             'Teya — posafærslur sóttar í Chrome',    'Tímasett Claude-verk. Þarf gilda innskráningu á business.teya.com í Chrome.', 'Daglega 12:00 og 17:00 (þegar kveikt er á tölvunni)', 'claude (Heimatölva)', true),
  ('payday-sync-cron',          'Payday Slökkvitæki — greiðslur',        'Greiðslustaða og spegill reikninga Slökkvitækis.',                'Daglega 10:00 og 15:00',                       'netlify:slokkvitaeki', true),
  ('verkefnalisti-vision-cron', 'Verkefnalisti — lýsing skjámynda',      'Skrifar lýsingu á skjámyndum verka. Árangur er skráður á 6 klst. fresti.', 'Á 30 mín. fresti',                    'netlify:slokkvitaeki', true),
  ('sms-sjalfvirkt-cron',       'SMS — áminning um tilbúin tæki',        'Sendir aðeins ef kveikt er á því í stillingum.',                  'Daglega 10:00',                                'netlify:slokkvitaeki', true),
  ('trio-cron',                 'Tríó — tækjafjöldi borinn saman',       'Prófíll, skýrsla og reikningur borin saman.',                     'Daglega 06:00',                                'netlify:slokkvitaeki', true),
  ('einkaritari',               'Einkaritarinn — morgunyfirlit',         'Morgunyfirlit á Þjónustuborðinu.',                                'Daglega 06:45',                                'netlify:slokkvitaeki', true),
  ('radgjafinn',                'Ráðgjafinn — morgunráð',                'Morgunráð á Þjónustuborðinu.',                                    'Daglega 06:45',                                'netlify:slokkvitaeki', true),
  ('markmid-cron',              'Markmið — morgunmæling',                'Mælir öll mælanleg markmið.',                                     'Daglega 06:20',                                'netlify:slokkvitaeki', true),
  ('gatt-vikupostur',           'Þjónustugátt — vikuleg samantekt',      'Fer aðeins á félög með kveikt á rofanum.',                        'Mánudaga 07:00',                               'netlify:slokkvitaeki', true),
  ('postur-jafnodum',           'Póstur — drög jafnóðum',                'Semur drög að svörum. Ekkert er sent.',                           'Á 30 mín. fresti',                             'netlify:slokkvitaeki', true),
  ('grunnvakt',                 'Grunnvaktin — svarar kerfið?',          'Sendir póst beint þegar grunnur eða vefur svarar ekki tvisvar í röð. Árangur er skráður á 6 klst. fresti.', 'Á 15 mín. fresti', 'netlify:slokkvitaeki', true),
  ('ajour-vakandi',             'Ajour — innskráningu haldið vakandi',   'Skráir aðeins breytingar.',                                       'Skráir aðeins þegar staðan breytist', 'luna-bridge', true),
  ('lunabridge-watcher',        'Takkavaktin (LunaBridge-Watcher)',      'heartbeat.js endurræsir hana ef hún frýs og skráir það.',         'Skráir aðeins þegar vaktin frýs og þegar hún er aftur í lagi', 'luna-bridge', true)
on conflict (name) do update
  set label       = coalesce(nullif(automation_jobs.label, ''), excluded.label),
      description = coalesce(nullif(automation_jobs.description, ''), excluded.description),
      schedule    = excluded.schedule,
      runner      = excluded.runner;

-- Áætlunartextar sem voru orðnir rangir (réttar tímasetningar eru í netlify.toml).
update public.automation_jobs set schedule = 'Á 2 klst. fresti (:15)', runner = 'netlify'  where name = 'timavera-pull';
update public.automation_jobs set schedule = 'Daglega 07:00 og 15:00', runner = 'netlify'  where name = 'payday-pull';
update public.automation_jobs set schedule = 'Daglega 23:05, 01:05 og 05:05'               where name = 'storage-backup';

-- Athugun: select name, schedule, runner, enabled from public.automation_jobs order by name;   -- 31 röð

-- Til baka:
-- update public.automation_jobs set enabled = false where name in ('drog-timar','timavera-reconcile','payday-reikningur-spegla',
--   'redder-read','redder-bridge','bok-lesa','bok-teya-uppfaera','company-mail-upphitun','daily-health','payday-sync-cron',
--   'verkefnalisti-vision-cron','sms-sjalfvirkt-cron','trio-cron','einkaritari','radgjafinn','markmid-cron','gatt-vikupostur',
--   'postur-jafnodum','ajour-vakandi');
-- update public.automation_jobs set schedule = 'Virka daga kl. 09:30 og 12:00', runner = 'cowork (bridge-vél)' where name = 'timavera-pull';
-- update public.automation_jobs set schedule = 'Daglega', runner = 'cowork (bridge-vél)' where name = 'payday-pull';
-- update public.automation_jobs set schedule = 'Daglega 03:00' where name = 'storage-backup';
