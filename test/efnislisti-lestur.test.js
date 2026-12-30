// Sjálfvirkur lestur Efnislista (30.12.2026): aðeins skjöl sem stemma við upphæð reikningsins birtast. Öll gögn hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../netlify/functions/_efnislisti-lestur.js');

const R = (...r) => r.map((c) => [0, c]);
const LISTI = R(['Efnislisti', 'Prófgata 1'], ['Heiti', 'Einingaverð', 'Magn', 'Samtals'], ['Dagvinna Eldvarnatæknir', '10.000 kr.', '8,50', '85.000 kr.'],
  ['Eldvarnar akríl', '1.000 kr.', '3', '3.000 kr.'], ['Smáhlutagjald', '2.000 kr.', '1', '2.000 kr.'], ['Samtals án VSK', '90.000 kr.'], ['Samtals m. VSK', '111.600 kr.']);

test('tölur á íslensku og ensku sniði', () => {
  assert.deepStrictEqual(['1.234.567 kr.', '8,50', '2,600.5', '1.234,5', '−3', 'Ø55'].map(L.tala), [1234567, 8.5, 2600.5, 1234.5, -3, null]);
});
test('textabútar raðast í reiti eftir hnitum', () => {
  const b = (s, x, y, w) => ({ s, x, y, w, h: 10 });
  assert.deepStrictEqual(L.radir([b('3', 200, 50, 5), b('Kítti', 0, 50.5, 25), b('hvítt', 28, 50.5, 20), b('Titill', 0, 90, 30)]), [['Titill'], ['Kítti hvítt', '3']]);
});
test('Efnislisti sem stemmir skilar efni og tímum; samtölulínur teljast ekki með', () => {
  const v = L.velja([L.lesaRadir(LISTI)], 90000);
  assert.deepStrictEqual(v, { hvernig: '=', linur: [{ lysing: 'Dagvinna', magn: 8.5, eining: 'klst' }, { lysing: 'Eldvarnar akríl', magn: 3 }, { lysing: 'Smáhlutagjald', magn: 1 }] });
  assert.strictEqual(L.velja([L.lesaRadir(LISTI)], 81000).hvernig, '−10 % afsláttur');
});
test('skjal sem stemmir ekki, er tómt eða með ólesna línu er aldrei birt', () => {
  const l = L.lesaRadir(LISTI);
  assert.strictEqual(L.velja([l], 95500), null);
  assert.strictEqual(L.velja([l], 0), null);
  assert.strictEqual(L.velja([[]], 90000), null);
  assert.strictEqual(L.velja([[{ lysing: '?', magn: 1, samtals: 90000 }]], 90000), null);
  assert.strictEqual(L.velja([[{ lysing: 'Göt', magn: null, samtals: 90000 }]], 90000), null);
});
test('gatastærðatalning: verðskráin er ekki sala og borðar í vinstri dálki heita borðar', () => {
  const l = L.lesaRadir([[0, ['Gler', '5.000 kr.', '1', '5.000 kr.']], [1, ['Gatastærðir']], [1, ['Gatastærð', 'Einingaverð', 'Samtals']],
    [1, ['000-031 mm', '1.000 kr.', '4', '4.960 kr.', '1010-1059 mm']], [1, ['032-059 mm', '2.000 kr.', '0', '0 kr.', '1060-1109 mm']],
    [2, ['Gatastærðir']], [2, ['40.000 kr.', '0', '0 kr.']], [2, ['50.000 kr.', '1', '62.000 kr.']], [3, ['Bönd - Kragar']], [3, ['32mm', '2.652 kr.', '2', '6.577 kr.']]]);
  assert.deepStrictEqual(l.map((x) => [x.lysing, x.magn]), [['Göt Ø0-31 mm', 4], ['Göt Ø1060-1109 mm', 1], ['Eldvarnarborði/kítti 32mm', 2]]);
});
test('ósýnilegir stafir og gisinn texti hreinsast', () => {
  assert.strictEqual(L.hreinsa('K\u0000r\u0000agi 55mm'), 'Kragi 55mm');
  assert.strictEqual(L.hreinsa('Ø40-50 stálror'), 'Ø40-50 stálrör');
});

// ── Keyrslan sjálf með uppgerðum grunni ──
process.env.SUPABASE_URL = 'https://proof.invalid'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'x';
const F = require('../netlify/functions/efnislisti-lestur.js');
const skjolFall = require('../netlify/functions/payday-skjol-background.js');
const idag = new Date().toISOString().slice(0, 10);

async function medGrunni({ reikningar, skjol, lesnir = [], kv = [], linur = true }, fn) {
  const fyrri = global.fetch, lesaSkjal = L.lesaSkjal, vinna = skjolFall._vinnaReikning, skrif = [], sott = [];
  L.lesaSkjal = async () => L.lesaRadir(LISTI);
  skjolFall._vinnaReikning = async (i) => { sott.push(i.tilvisun); };
  global.fetch = async (url, o = {}) => {
    const u = decodeURIComponent(String(url));
    if (o.method) skrif.push([o.method, u, JSON.parse(o.body)]);
    const b = o.method === 'PATCH' ? (linur ? [{ tilvisun: '1' }] : []) : o.method ? null : u.includes('/invoices?') ? reikningar : u.includes('/payday_linur?') ? lesnir
      : u.includes('tegund=eq.fylgiskjal') ? skjol : u.includes('/app_kv?') ? kv : [];
    return { ok: true, status: 200, text: async () => (b === null ? '' : JSON.stringify(b)), arrayBuffer: async () => new ArrayBuffer(8) };
  };
  try { return await fn(skrif, sott); } finally { global.fetch = fyrri; L.lesaSkjal = lesaSkjal; skjolFall._vinnaReikning = vinna; }
}
const reikn = (t, h = 90000) => ({ id: t, tilvisun: String(t), hofudstoll: h, utgafudagur: idag, payday_uuid: 'u' + t });
const skjal = (t) => ({ id: t * 10, tilvisun: String(t), skraarnafn: 'listi.pdf', storage_path: `a/${t}.pdf` });

test('aðeins nýir reikningar frá 409 sem stemma eru vistaðir; 408 og eldri aldrei snertir', () => medGrunni({
  reikningar: [reikn(408), reikn(409), reikn(410, 77777), reikn(411), reikn(412)], skjol: [skjal(409), skjal(410), skjal(411)], lesnir: [{ tilvisun: '411' }],
}, async (skrif, sott) => {
  const u = await F.keyra();
  assert.deepStrictEqual([u.lesnir, u.stemma_ekki, u.an_skjals, u.villur], [['409'], ['410'], ['412'], []]);
  assert.ok(sott.includes('412') && !sott.includes('408') && !sott.includes('411'));
  const p = skrif.filter((s) => s[0] === 'PATCH');
  assert.strictEqual(p.length, 1);
  assert.match(p[0][1], /payday_linur\?tilvisun=eq\.409&efnislisti=is\.null/);
  assert.deepStrictEqual(Object.keys(p[0][2]), ['efnislisti']);
  assert.deepStrictEqual(skrif.find((s) => s[1].includes('app_kv'))[2].value, { stemma_ekki: { 410: '4100:77777' } });
}));
test('skjal sem stemmdi ekki er ekki lesið aftur fyrr en nýtt skjal kemur', () => medGrunni({
  reikningar: [reikn(410)], skjol: [skjal(410)], kv: [{ value: { stemma_ekki: { 410: '4100:90000' } } }],
}, async (skrif) => {
  assert.deepStrictEqual((await F.keyra()).stemma_ekki, ['410']);
  assert.strictEqual(skrif.filter((s) => s[0] === 'PATCH').length, 0);
}));
test('vanti reikningslínurnar er það sagt og reynt aftur næst', () => medGrunni({ reikningar: [reikn(409)], skjol: [skjal(409)], linur: false }, async () => {
  const u = await F.keyra();
  assert.deepStrictEqual([u.lesnir.length, u.villur.length], [0, 1]);
}));
test('fallið hafnar óinnskráðum', async () => {
  const s = await F.handler({ httpMethod: 'POST', headers: {}, queryStringParameters: {} });
  assert.ok([401, 403].includes(s.statusCode), String(s.statusCode));
});
