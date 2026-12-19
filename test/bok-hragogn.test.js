// Hrátölur Bókhaldsins (19.12.2026): mánaðarsummur hrátöflunnar VERÐA að vera sömu tölur og Rekstrarskýrslan (R.arid) sýnir.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const H = require('../netlify/functions/_bok-hragogn');
const R = require('../netlify/functions/_rekstur');

const s = (id, o) => Object.assign({ id, num: 'R-' + id, status: 'final', is_credit: false, credit_of: null, upphaed_an_vsk: 1000, samtals: 1240, vsk_upphaed: 240, created_at: '2026-06-10T10:00:00Z' }, o);
const SOLUR = [
  s(1, {}),
  s(2, { created_at: '2026-07-02T10:00:00Z', upphaed_an_vsk: 5000, samtals: 6200 }),
  s(3, { is_credit: true, credit_of: 2, created_at: '2026-08-01T10:00:00Z', upphaed_an_vsk: -2000, samtals: -2480 }), // kredit fylgir júlí
  s(4, { status: 'void', created_at: '2026-07-05T10:00:00Z', upphaed_an_vsk: 3000, samtals: 3720 }),
  s(5, { is_credit: true, credit_of: 4, created_at: '2026-07-06T10:00:00Z', upphaed_an_vsk: -3000, samtals: -3720 }), // kredit á void-sölu
  s(6, { status: 'void', is_credit: true, credit_of: 1, created_at: '2026-06-11T10:00:00Z', upphaed_an_vsk: -1000, samtals: -1240 }),
  s(7, { status: 'drog', created_at: '2026-09-01T10:00:00Z' }),
  s(8, { is_credit: true, credit_of: 99, created_at: '2026-09-03T10:00:00Z', upphaed_an_vsk: -400, samtals: -496 }), // frumsala 2025
];
const FRUM = [{ id: 99, num: 'R-99', created_at: '2025-12-20T10:00:00Z' }];
const VOID = [4, 6];

test('hrátaflan leggst upp í mánuði Rekstrarskýrslunnar upp á krónu', () => {
  const h = H.solurAr(2026, SOLUR, VOID, FRUM);
  const g = { solur: SOLUR, voidIds: VOID, frumsolur: FRUM, timavera: [], pricing: [], ajour: [], holeRates: [], stolpi: [], vorur: [], verkbeidnir: [], verklidur: [], uttektir: [], paydaySl: [], sentMeta: [], drog: [], paydayBh: [] };
  const a = R.arid(2026, '2026-12-31', g);
  assert.deepStrictEqual(h.manudir, a.sl.tekjur.slice(0, 12));
  assert.strictEqual(h.tekjur, a.sl.tekjur[12]);
  assert.strictEqual(h.tekjur, 4000);   // 1000 + 5000 − 2000
});

test('hver röð fær já/nei og ástæðu; brúin skýrir muninn án afgangs', () => {
  const h = H.solurAr(2026, SOLUR, VOID, FRUM);
  const r = (id) => h.radir.find((x) => x.id === id);
  assert.strictEqual(r(3).telst, true); assert.strictEqual(r(3).dags_tekna, '2026-07-02');
  assert.match(r(5).astaeda, /bakfærða sölu/);
  assert.match(r(6).astaeda, /Bakfærð kreditnóta/);
  assert.match(r(7).astaeda, /Drög/);
  assert.match(r(8).astaeda, /2025/);
  assert.strictEqual(h.bru.oskyrt, 0);
  assert.strictEqual(h.bru.kredit_a_ogilda_an, 3000);
  assert.strictEqual(h.bru.ogild_kredit_an, 1000);
});

test('Teya: endurgreiðsla fær neikvætt formerki; fyrir yfirtöku merkt', () => {
  const t = H.teyaAr([{ tegund: 'REFUND', upphaed: 500, faersludagur: '2026-08-20', stada: 'nytt' }, { tegund: 'PAYMENT', upphaed: 900, faersludagur: '2026-02-01', stada: 'nytt' }]);
  assert.strictEqual(t.find((x) => x.tegund === 'Endurgreiðsla').upphaed, -500);
  assert.strictEqual(t.find((x) => x.tegund === 'Greiðsla').fyrir_yfirtoku, true);
});

test('Brunahólf: Landsbanka-afrit telst aldrei', () => {
  const r = H.reikningarAr(2026, [{ source: 'payday', utgafudagur: '2026-03-01', hofudstoll: 100 }, { source: 'landsbankinn_krafnir', utgafudagur: null, gjalddagi: '2026-03-10', hofudstoll: 100 }]);
  assert.strictEqual(r.tekjur, 100);
  assert.strictEqual(r.radir.filter((x) => x.telst).length, 1);
});

test('sölutegund hverrar raðar leggst upp í tegundir Rekstrarskýrslunnar', () => {
  const S = [s(1, { vidskiptategund: 'uttekt' }), s(2, { vidskiptategund: 'bud', upphaed_an_vsk: 700 }), s(3, { vidskiptategund: 'brunakerfi', upphaed_an_vsk: 300 }),
    s(4, { is_credit: true, credit_of: 1, vidskiptategund: 'bud', upphaed_an_vsk: -200, created_at: '2026-07-01T10:00:00Z' })];
  const h = H.solurAr(2026, S, [], []);
  const g = { solur: S, voidIds: [], frumsolur: [], timavera: [], pricing: [], ajour: [], holeRates: [], stolpi: [], vorur: [], verkbeidnir: [], verklidur: [], uttektir: [], paydaySl: [], sentMeta: [], drog: [], paydayBh: [] };
  const a = R.arid(2026, '2026-12-31', g);
  for (const k of ['uttekt', 'kerfi', 'bud']) {
    const sum = h.radir.filter((r) => r.telst && R.solutegund(r.tegund) === k).reduce((x, r) => x + r.an_vsk, 0);
    assert.strictEqual(sum, a.sl.tegundir[k][12], k);
  }
});
