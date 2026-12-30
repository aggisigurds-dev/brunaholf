// /api/veidin: listi „Gleymd félög" aðeins fyrir innskráða starfsmenn (17.12.2026).
// Keyrsla: node --test test/veidin-gleymd-adgangur.test.js
//
// AF HVERJU: fimm Jarvis-kort opnast nú á lista. „Gleymd félög" kemur úr v_service_gaps og sýnir nöfn og kennitölur, og
// repóið er opið — /api/veidin er annars læsilegt án innskráningar. Listinn fylgir fulla svarinu því AÐEINS ef
// _vord.hver segir að kallarinn sé starfsmaður. Prófið staðfestir: innskráður fær listann; óinnskráður fær hvorki listann
// né neinar raðir úr v_service_gaps (sýnin er ekki einu sinni lesin); bilun í innskráningu er ekki sögð „Innskráning
// þarf"; bilun í lestri fyrir innskráðan er sögð villa; ?tolur=1 er jafnléttur og áður. Supabase og innskráning eru
// hermd með tilbúnum gögnum — ekkert net, engin kúnnagögn.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

process.env.SUPABASE_URL = 'https://supabase.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof-lykill';
process.env.HUB_VORD_STIG = 'slokkt';                       // vafði handlerinn sleppir í gegn; hliðið sjálft er prófað annars staðar
const FN = path.join(__dirname, '..', 'netlify', 'functions');
const V = require(path.join(FN, '_vord.js'));
const veidin = require(path.join(FN, 'veidin.js'));

const GLEYMD_RADIR = [
  { base_id: 501, nafn: 'Gleymt Prófunarfélag 1', kennitala: '5010101019', rekstrarfelag: null, skyrslur: 2, samningar: 0, nyjasta_ar: 2026, lifandi_stadir: 0 },
  { base_id: 502, nafn: 'Gleymt Prófunarfélag 2', kennitala: '5020202029', rekstrarfelag: 'Hópur', skyrslur: 0, samningar: 1, nyjasta_ar: 2019, lifandi_stadir: 3 },
];
const TOLUR = [{ stadir_i_thjonustu: 10, felog_i_thjonustu: 8, stadir_med_2026_skyrslu: 4, stadir_med_2025_skyrslu: 5, skyrslur_2026: 6,
  skyrslur_2026_reviewed: 1, skjol_an_ars: 0, stadir_med_samning: 3, felog_med_netfang: 7, gleymd_felog: 2 }];
const BUNDLE = [{ base_id: 3, felag: 'Prófunarfélag B', kt: '1111111119', rekstrarfelag: null, yr: new Date().getFullYear(), kind: 'uttekt',
  has_report: true, has_invoice: false, billed_payday: false, n_report: 1, report_fid: null, n_invoice: null, invoice_num: null, invoice_id: null, stada: 'vantar_reikning' }];

function svar(body, { ok = true, status = 200, haus = {} } = {}) {
  return { ok, status, headers: { get: (h) => haus[String(h).toLowerCase()] ?? null }, json: async () => body, text: async () => JSON.stringify(body) };
}
// Hermir PostgREST. `slodir` safnar hverri slóð sem var sótt.
function hermaSupabase({ gleymdBilar = false } = {}) {
  const slodir = [];
  globalThis.fetch = async (url, init = {}) => {
    const p = String(url).replace('https://supabase.invalid/rest/v1/', '');
    slodir.push((init.method || 'GET') + ' ' + p);
    if (init.method === 'HEAD') return svar(null, { haus: { 'content-range': '*/3' } });
    if (p.startsWith('v_service_gaps')) return gleymdBilar ? svar({ message: 'boom' }, { ok: false, status: 500 }) : svar(GLEYMD_RADIR);
    if (p.startsWith('v_veidin_tolur')) return svar(TOLUR);
    if (p.startsWith('v_bundle_coverage')) return svar(BUNDLE.filter((r) => p.includes('yr=eq.' + r.yr + '&')));
    return svar([]);
  };
  return slodir;
}
function hermaInnskraningu(utkoma) {
  const kall = { n: 0 };
  V.hver = async () => { kall.n++; if (utkoma instanceof Error) throw utkoma; return utkoma; };
  return kall;
}
const buaTil = (qs) => ({ httpMethod: 'GET', headers: {}, queryStringParameters: qs || {} });
const lesa = (r) => ({ kodi: r.statusCode, haus: r.headers, body: JSON.parse(r.body), texti: r.body });
const saektSyn = (slodir, nafn) => slodir.filter((s) => s.includes(nafn));

test('innskráður starfsmaður fær listar.gleymd með nafni, kennitölu og ástæðu — og allt annað óbreytt', async () => {
  const slodir = hermaSupabase();
  hermaInnskraningu({ via: 'kaka', nafn: 'Prófari', stjornandi: false });
  const r = lesa(await veidin._innra(buaTil()));
  assert.strictEqual(r.kodi, 200);
  assert.ok(Array.isArray(r.body.listar.gleymd), 'listar.gleymd vantar fyrir innskráðan');
  assert.strictEqual(r.body.listar.gleymd.length, 2);
  assert.strictEqual(r.body.listar.gleymd[0].nafn, 'Gleymt Prófunarfélag 1', 'nýjasta skjalaár fyrst');
  assert.strictEqual(r.body.listar.gleymd[0].kennitala, '5010101019');
  assert.match(r.body.listar.gleymd[0].astaeda, /2 skýrslur/);
  assert.match(r.body.listar.gleymd[1].astaeda, /Enginn af 3 stöðum félagsins er merktur „í þjónustu“/);
  assert.deepStrictEqual(r.body.adgangur, { starfsmadur: true });
  assert.strictEqual(r.body.villur, undefined);
  assert.strictEqual(r.haus['Cache-Control'], 'private, no-store', 'listi með nöfnum má ekki fara í sameiginlegt skyndiminni');
  assert.strictEqual(saektSyn(slodir, 'v_service_gaps').length, 1);
  // gömlu listarnir og talningin eru enn á sínum stað
  for (const k of ['amber', 'engin_skyrsla', 'rukkud_an_skyrslu', 'bundle_gloppur', 'systkini_kt', 'blob_graen', 'hud_buid_gloppa', 'drive_tvitok', 'skjol_an_ars']) {
    assert.ok(Array.isArray(r.body.listar[k]), 'listar.' + k + ' vantar');
  }
  assert.strictEqual(r.body.nuna.gleymd_felog, 2);
  assert.strictEqual(r.body.nuna.bundle_reikn_vantar, 1);
});

test('óinnskráður fær hvorki listann né eina röð úr v_service_gaps — sýnin er ekki einu sinni lesin', async () => {
  const slodir = hermaSupabase();
  hermaInnskraningu({ villa: 401 });
  const r = lesa(await veidin._innra(buaTil()));
  assert.strictEqual(r.kodi, 200);
  assert.strictEqual(r.body.listar.gleymd, undefined);
  assert.deepStrictEqual(r.body.adgangur, { starfsmadur: false, villa: 401 });
  assert.strictEqual(saektSyn(slodir, 'v_service_gaps').length, 0, 'v_service_gaps má ekki lesa fyrir óinnskráðan');
  assert.ok(!r.texti.includes('Gleymt Prófunarfélag') && !r.texti.includes('5010101019'), 'engin nöfn eða kennitölur úr gleymd-listanum');
  assert.notStrictEqual(r.haus['Cache-Control'], 'private, no-store', 'óinnskráð svar er óbreytt að hausum');
  assert.ok(Array.isArray(r.body.listar.amber), 'gömlu listarnir eru áfram opnir eins og áður — engin önnur aðgangsregla breytist');
});

test('innskráning næst ekki staðfest (502 eða kast) → ekki innskráður, en svarið segir að þetta var bilun, ekki skortur á innskráningu', async () => {
  for (const utkoma of [{ villa: 502 }, new Error('hrun')]) {
    const slodir = hermaSupabase();
    hermaInnskraningu(utkoma);
    const r = lesa(await veidin._innra(buaTil()));
    assert.strictEqual(r.kodi, 200);
    assert.strictEqual(r.body.listar.gleymd, undefined);
    assert.strictEqual(r.body.adgangur.starfsmadur, false);
    assert.strictEqual(r.body.adgangur.villa, 502);
    assert.strictEqual(saektSyn(slodir, 'v_service_gaps').length, 0);
  }
});

test('innskráður en lestur á v_service_gaps bregst → villur.gleymd, enginn tómur listi, restin af svarinu stendur', async () => {
  hermaSupabase({ gleymdBilar: true });
  hermaInnskraningu({ via: 'toki', nafn: 'þjónn', stjornandi: false });
  const orig = console.error; console.error = () => {};
  let r; try { r = lesa(await veidin._innra(buaTil())); } finally { console.error = orig; }
  assert.strictEqual(r.kodi, 200);
  assert.strictEqual(r.body.listar.gleymd, undefined);
  assert.deepStrictEqual(r.body.adgangur, { starfsmadur: true });
  assert.match(r.body.villur.gleymd, /v_service_gaps/);
  assert.ok(!r.texti.includes('boom'), 'villutexti úr grunninum fer ekki út');
  assert.ok(Array.isArray(r.body.listar.amber));
});

test('?tolur=1 er jafnlétt og áður: engin innskráningarathugun, engin lestur á v_service_gaps, sama lögun á svari', async () => {
  const slodir = hermaSupabase();
  const kall = hermaInnskraningu({ via: 'kaka', nafn: 'Prófari', stjornandi: false });
  const r = lesa(await veidin._innra(buaTil({ tolur: '1' })));
  assert.strictEqual(r.kodi, 200);
  assert.strictEqual(kall.n, 0, 'hver() má ekki kallast fyrir ?tolur=1');
  assert.strictEqual(saektSyn(slodir, 'v_service_gaps').length, 0);
  assert.deepStrictEqual(Object.keys(r.body).sort(), ['baseline', 'bundle_ar', 'delta', 'nuna', 'tolur']);
  assert.strictEqual(r.body.tolur, true);
  assert.strictEqual(r.body.listar, undefined);
  assert.strictEqual(r.body.nuna.gleymd_felog, 2);
});

test('vafði handlerinn (útgefni inngangurinn) skilar sama svari og innri handlerinn', async () => {
  hermaSupabase();
  hermaInnskraningu({ via: 'kaka', nafn: 'Prófari', stjornandi: false });
  const r = lesa(await veidin.handler(buaTil()));
  assert.strictEqual(r.kodi, 200);
  assert.strictEqual(r.body.listar.gleymd.length, 2);
});
