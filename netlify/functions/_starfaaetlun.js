// _starfaaetlun.js — hve gömul nýjasta keyrsla hvers starfs má vera (klst) áður en daily-health kallar það gamalt.
//
// 24.12.2026: ein regla (24 klst) gilti um allt. Hún kallaði hálfsmánaðarlegt starf stopp hvern dag milli keyrslna, en
// þagði í sólarhring yfir starfi sem á að keyra á tveggja tíma fresti. Mörkin hér fylgja áætluninni í netlify.toml (cron í
// UTC = íslenskur tími): lengsta eðlilega bil + stutt svigrúm. Störf á 2 klst. fresti mega missa eina keyrslu.
// test/starfaaetlun.test.js les netlify.toml beggja repóa og fellur þegar áætlun breytist en mörkin ekki, eða þegar nýtt
// áætlað starf vantar hér.
'use strict';

const DAGLEGA = 24.25;   // starf sem sleppir úr degi sést á vaktinni kl. 07:10 sama morgun

// fall = heiti fallsins í netlify.toml (bh = brunaholf, sl = slokkvitaeki); án þess keyrir starfið á brúartölvu.
// max: null = keyrt með höndunum eða skráir aðeins breytingar. Aldurinn segir þá ekkert, en villa sést áfram.
const STORF = {
  'timavera-pull':              { max: 5, bh: 'timavera-pull-background' },
  'gmail-ingest':               { max: 5, bh: 'gmail-ingest-background' },
  'drog-timar':                 { max: 5, bh: 'drog-timar-background' },
  'timavera-reconcile':         { max: DAGLEGA, bh: 'timavera-reconcile-background' },
  'payday-pull':                { max: 16.5, bh: 'payday-pull-background' },
  'payday-reikningur-spegla':   { max: 16.5, bh: 'payday-reikningur-spegla-background' },
  'redder-read':                { max: 16.5, bh: 'redder-read-background' },
  'bok-lesa':                   { max: 16.5, bh: 'bok-lesa-aaetlun-background' },
  'bok-teya-uppfaera':          { max: DAGLEGA, bh: 'bok-teya-uppfaera-background' },
  'efnislisti-lestur':          { max: 16.5, bh: 'efnislisti-lestur-background' },
  'payday-skjol':               { max: 17 * 24 + 1, bh: 'payday-skjol-aaetlun-background' },
  'storage-backup':             { max: 18.5, bh: 'storage-backup-background' },
  'company-mail-upphitun':      { max: 13.5, bh: 'company-mail-upphitun-background', skrad: 6 },   // árangur skráður á 6 klst. fresti
  'daily-health':               { max: DAGLEGA, bh: 'daily-health-background' },
  'skipanabord-vakt':           { max: 14.5, bh: 'skipanabord-vakt-background' },

  'payday-sync-cron':           { max: 19.5, sl: 'payday-sync-cron' },
  'verkefnalisti-vision-cron':  { max: 7, sl: 'verkefnalisti-vision-cron', skrad: 6 },
  'sms-sjalfvirkt-cron':        { max: DAGLEGA, sl: 'sms-sjalfvirkt-cron' },
  'trio-cron':                  { max: DAGLEGA, sl: 'trio-cron' },
  'einkaritari':                { max: DAGLEGA, sl: 'einkaritari-cron' },
  'radgjafinn':                 { max: DAGLEGA, sl: 'radgjafinn-morgun' },
  'markmid-cron':               { max: DAGLEGA, sl: 'markmid-cron' },
  'gatt-vikupostur':            { max: 7 * 24 + 1, sl: 'gatt-vikupostur' },
  'postur-jafnodum':            { max: 1.5, sl: 'postur-jafnodum-cron' },
  'grunnvakt':                  { max: 7, sl: 'grunnvakt-cron', skrad: 6 },   // árangur skráður á 6 klst. fresti

  // Brúartölvurnar (luna-bridge, Task Scheduler)
  'ajour-fetch':                { max: DAGLEGA },
  'ajour-yfirlit':              { max: DAGLEGA },
  'ajour-teikningar':           { max: DAGLEGA },
  'luna-bridge':                { max: DAGLEGA },
  'redder-bridge':              { max: DAGLEGA },
  'skra-stada':                 { max: DAGLEGA },
  // Tímasett Claude-verk á heimatölvunni (kl. 12 og 17). Keyrir aðeins þegar kveikt er á henni, svo einn dagur má falla út.
  'teya-faerslur':              { max: 2 * DAGLEGA },
  'ajour-vakandi':              { max: null },
  'lunabridge-watcher':         { max: null },   // heartbeat.js skráir aðeins frost og bata
  'ajour-nlsh':                 { max: null },
  'felag-endurlestur':          { max: null },
};

// Starf sem er ekki í töflunni fær dagleg mörk nema áætlun þess segi „handvirkt".
function hamark(starf) {
  const s = STORF[starf.name];
  if (s) return s.max;
  return /handvirk/i.test(String(starf.schedule || '')) ? null : DAGLEGA;
}

// Starf án keyrslu: er það eðlilegt? Já ef það er keyrt með höndunum, eða skráð svo nýlega að fyrsta keyrslan er ekki komin.
function aldreiKeyrtErEdlilegt(starf, nu = Date.now()) {
  const max = hamark(starf);
  if (max == null) return true;
  const skrad = Date.parse(starf.created_at || '');
  return !isNaN(skrad) && (nu - skrad) / 3600000 <= max;
}

module.exports = { STORF, DAGLEGA, hamark, aldreiKeyrtErEdlilegt };
