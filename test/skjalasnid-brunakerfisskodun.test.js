'use strict';
/* Skoðunarskýrsla brunaviðvörunarkerfis (brunakerfi-skodun.html, „Prenta / PDF") í nýja skjalaútlitinu (30.12.2026). Prentskjalið ber allt sem
   formið ber: hvern reit, hverja línu og hvert hak. Autt form prentast með auðum reitum svo fylla megi út með penna. Tilbúin gögn. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const H = require('./_skjalasnid-hjalp.js');
const SIDA = fs.readFileSync(path.join(__dirname, '..', 'brunakerfi-skodun.html'), 'utf8'), SNID = fs.readFileSync(path.join(__dirname, '..', 'hub', 'skjalasnid.js'), 'utf8');
const lina = (re) => { const m = re.exec(SIDA); assert.ok(m, 'fannst ekki: ' + re); return m[0]; };
const KODI = [lina(/const BUNADUR = [^\n]*/), lina(/const HLJOD = [^\n]*/), lina(/const STOD = [^\n]*/), lina(/const ATH_GROUPS = [^\n]*/), lina(/function prentSkjal\(S, d\)\{[\s\S]*?\n\}/)].join('\n');
const smida = (d) => { const c = vm.createContext({ window: {}, document: {}, console, setTimeout, Promise, Date }); vm.runInContext(SNID, c); vm.runInContext(KODI, c); c.d = d; return vm.runInContext('prentSkjal(skjalasnid(), d)', c); };
// Hvert reitheiti og hvert auðkenni reits í forminu, lesið úr síðunni sjálfri: nýr reitur sem gleymist í prentskjalinu fellir prófið.
const REITIR = [...SIDA.matchAll(/<label for="((?:f|rb)_\w+)">([^<]+)<\/label><(?:input|textarea)/g)].map((m) => [m[1], H.afkoda(m[2])]);
function gogn(tomt) {
  const d = { f: {}, seg: {}, ath: {}, hljod: [], sig: '' };
  REITIR.forEach(([id], i) => { d.f[id] = tomt ? '' : id.endsWith('dags') ? '2026-11-15' : 'gildi<' + i + '>'; }); d.f.f_abendingar = tomt ? '' : 'Fyrsta lína\nönnur & lína';
  for (let i = 0; i < 7; i++) for (const k of ['samtals', 'ilagi', 'ekki', 'vantar']) d.f['bun_' + i + '_' + k] = tomt ? '' : String(100 + i * 10 + k.length);
  for (let i = 0; i < 5; i++) { d.f['hlj_' + i + '_db'] = tomt ? '' : (70 + i) + ' dB'; d.seg['hlj_' + i + '_ok'] = tomt ? '' : i % 2 ? 'bad' : 'ok'; }
  for (let i = 0; i < 7; i++) d.seg['stod_' + i] = tomt ? '' : ['ok', 'bad', 'na'][i % 3];
  for (const g of ['Reykskynjarar', 'Hitaskynjarar', 'Handboðar', 'BjöllurSírenur', 'Yfirlitsmynd']) d.ath['ath_' + g] = [['', '', '', '']];
  if (!tomt) { d.ath.ath_Reykskynjarar = [['12', 'A3', 'Díóða virkar ekki', 'við <stiga>'], ['', '', '', ''], ['13', '', 'Vantar', '']]; d.hljod = [['Gangur', '82', 'mælt við hurð'], ['', '', '']]; d.sig = 'data:image/png;base64,AAAA'; }
  return d;
}
test('Útfyllt form: hver reitur, lína og hak er á prentskjalinu', () => {
  const d = gogn(false), html = smida(d), t = H.an(html);
  assert.ok(REITIR.length >= 28, 'reitir lesnir úr síðunni: ' + REITIR.length); assert.match(html, /class="sida/); assert.match(html, /Slökkvitæki ehf/);
  for (const [id, heiti] of REITIR) { const v = d.f[id]; assert.ok(t.includes(v === '2026-11-15' ? '15.11.2026' : v), heiti + ' vantar'); }
  assert.match(t, /Fyrsta lína/); assert.match(t, /önnur & lína/); assert.ok(html.includes('data:image/png;base64,AAAA'), 'undirskriftin');
  const R = H.trRadir(html).map((r) => r.reitir);
  for (let i = 0; i < 7; i++) assert.ok(R.some((r) => r.join('|').endsWith([100 + i * 10 + 7, 100 + i * 10 + 5, 100 + i * 10 + 4, 100 + i * 10 + 6].join('|'))), 'búnaðarlína ' + i);
  const radir = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => (/class="hak"/.test(x[1]) ? '✓' : H.an('<body>' + x[1]))));
  assert.deepStrictEqual(radir.find((r) => r[0] === 'Spenna 24V'), ['Spenna 24V', '✓', '', '']); assert.deepStrictEqual(radir.find((r) => r[0] === 'Spenna 230V'), ['Spenna 230V', '', '✓', '']);
  assert.deepStrictEqual(radir.find((r) => r[0] === 'Staða rása í stöð'), ['Staða rása í stöð', '', '', '✓']); assert.deepStrictEqual(radir.find((r) => r[0] === 'Mesti umhverfishávaði'), ['Mesti umhverfishávaði', '71 dB', '', '✓']);
  assert.ok(R.some((r) => r.join('|') === '12|A3|Díóða virkar ekki|við <stiga>')); assert.ok(R.some((r) => r.join('|') === '13||Vantar|')); assert.ok(R.some((r) => r.join('|') === 'Gangur|82|mælt við hurð'));
  assert.match(t, /HMS 6\.038/); assert.match(t, /eldvarnareftirliti/); assert.doesNotMatch(t, /undefined|null/);
});
test('Autt form: öll heiti prentast með auðum reitum og ekkert er fundið upp', () => {
  const html = smida(gogn(true)), t = H.an(html);
  for (const [, heiti] of REITIR.filter(([id]) => id.startsWith('rb_'))) assert.ok(t.includes(heiti), heiti);
  assert.doesNotMatch(html.replace(/<style[\s\S]*?<\/style>/g, ''), /class="hak"/); assert.doesNotMatch(t, /undefined|null|Invalid/); assert.match(t, /Undirskrift skoðunarmanns/);
});
test('Prenttakkinn: nýja skjalið fyrst; vanti sniðið, bregðist það eða sé glugginn lokaður prentast formið eins og áður', () => {
  assert.match(SIDA, /\$\('printBtn'\)\.onclick=\(\)=>\{ if\(snid && snid\.prenta\('Skoðunarskýrsla brunaviðvörunarkerfis', S => prentSkjal\(S, prentGogn\(\)\), true\)\) return; window\.print\(\); \};/);
  assert.match(SIDA, /s\.src = '\/hub\/skjalasnid\.js\?v='/); assert.match(SIDA, /if\(undirskriftTom\(\)\) d\.sig = '';/);
});
