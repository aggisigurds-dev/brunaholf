// Próf: Teya-uppgjör stemmt við bankainnborganir (16.12.2026, Verkefnalisti 12ba9ff2). Tilbúin gögn.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../netlify/functions/_teya-banki');

// Gervikjör: raunverulegu kjörin standa í grunninum (app_kv), ekki í repóinu.
const KJOR = { thoknun: 0.01, posaleiga: 1000 };
const net = (kr) => Math.round(kr * (1 - KJOR.thoknun));
const stemma = (g) => T.stemma({ ...g, kjor: KJOR });
const d = (dags, sala, endurgr) => ({ d: dags, sala, endurgr });
const inn = (dags, kr) => ({ d: dags, kr });
const stodur = (r) => r.dagar.map((x) => x.stada);

test('næsta bankadag að frádreginni þóknun: allt stemmir, síðasti dagurinn bíður', () => {
  const r = stemma({ dagar: [d('2026-03-02', 10000), d('2026-03-03', 20000), d('2026-03-04', 5000)],
    innborganir: [inn('2026-03-03', net(10000)), inn('2026-03-04', net(20000))], bankTil: '2026-03-04' });
  assert.deepEqual(stodur(r), ['greitt', 'greitt', 'bidur']);
  assert.equal(r.dagar[0].greitt_dags, '2026-03-03');
  assert.equal(r.yfirlit.vantar, 0);
  assert.equal(r.yfirlit.umfram, 0);
  assert.equal(r.yfirlit.bidur, net(5000));
  assert.equal(r.yfirlit.lagt, net(10000) + net(20000));
});

test('posaleigan dregin af uppgjörinu er ekki mismunur', () => {
  const r = stemma({ dagar: [d('2026-07-02', 60000), d('2026-07-03', 1000)],
    innborganir: [inn('2026-07-03', net(60000) - KJOR.posaleiga), inn('2026-07-06', net(1000))], bankTil: '2026-07-06' });
  assert.deepEqual(stodur(r), ['greitt', 'greitt']);
  assert.equal(r.yfirlit.posaleiga, KJOR.posaleiga);
  assert.equal(r.yfirlit.vantar + r.yfirlit.umfram, 0);
});

test('seinkuð og sameinuð greiðsla nær yfir marga daga', () => {
  const dagar = [d('2026-06-01', 40000), d('2026-06-02', 30000), d('2026-06-03', 20000)];
  const alls = net(40000) + net(30000) + net(20000);
  const r = stemma({ dagar, innborganir: [inn('2026-06-05', 25000), inn('2026-06-12', alls - 25000)], bankTil: '2026-06-20' });
  assert.deepEqual(stodur(r), ['greitt', 'greitt', 'greitt']);
  assert.equal(r.dagar[2].greitt_dags, '2026-06-12');
});

test('endurgreiðsla dregst af í heild', () => {
  const r = stemma({ dagar: [d('2026-08-20', 70000, 23000)], innborganir: [inn('2026-08-21', net(70000) - 23000)], bankTil: '2026-08-21' });
  assert.deepEqual(stodur(r), ['greitt']);
  assert.equal(r.yfirlit.umfram, 0);
});

test('raunverulegur mismunur stendur á sínum degi og smitast ekki á næstu daga', () => {
  const r = stemma({ dagar: [d('2026-09-01', 10000), d('2026-09-02', 20000), d('2026-09-03', 30000)],
    innborganir: [inn('2026-09-02', net(10000) - 2000), inn('2026-09-03', net(20000)), inn('2026-09-04', net(30000))], bankTil: '2026-09-20' });
  assert.deepEqual(stodur(r), ['vantar', 'greitt', 'greitt']);
  assert.equal(r.yfirlit.vantar, 2000);
  assert.equal(r.dagar[0].vantar, 2000);
});

test('innborgun á undan posagögnunum telst sér; án bankagagna er ekkert sagt vanta', () => {
  const r = stemma({ dagar: [d('2026-01-05', 4000)], innborganir: [inn('2026-01-02', 40000), inn('2026-01-06', net(4000))], bankTil: '2026-01-06' });
  assert.equal(r.yfirlit.fyrirTimabil, 40000);
  assert.equal(r.yfirlit.lagt, net(4000));
  const tomt = stemma({ dagar: [d('2026-01-05', 4000)], innborganir: [], bankTil: null });
  assert.deepEqual(stodur(tomt), ['bidur']);
  assert.equal(tomt.yfirlit.vantar, 0);
});

test('söludagar: posaskráin, endurgreiðslur sér, og uppgjörsskýrslan þar sem skráin nær ekki til', () => {
  const posi = [
    { faersludagur: '2026-08-20', upphaed: 70000, teya_stada: 'SAMÞYKKT', tegund: 'SALE' },
    { faersludagur: '2026-08-20', upphaed: -23000, teya_stada: 'SAMÞYKKT', tegund: 'REFUND' },
    { faersludagur: '2026-08-20', upphaed: 500, teya_stada: 'HAFNAÐ', tegund: 'SALE' },
  ];
  const skyrslur = [{ manadarleg: false, greitt_dags: '2026-08-24', villa: null, dagar: [{ dags: '2026-08-21', n: 1, sala: 9000 }] }];
  assert.deepEqual(T.soludagar(posi, skyrslur), [d('2026-08-20', 70000, 23000), d('2026-08-21', 9000, 0)]);
});

test('/api/teya-banki: aðeins Teya-línur úr bankanum, bankTil af reikningi Teya, og óinnskráður fær 401', async () => {
  process.env.SUPABASE_URL = 'https://x.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
  const kall = [];
  const upphaflegt = globalThis.fetch;
  const svar = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
  globalThis.fetch = async (url) => {
    const u = decodeURIComponent(String(url)); kall.push(u);
    if (u.includes('/app_kv?')) return svar([{ value: KJOR }]);
    if (u.includes('bok_posafaerslur')) return svar([{ faersludagur: '2026-03-02', upphaed: 10000, teya_stada: 'SAMÞYKKT', tegund: 'SALE' }]);
    if (u.includes('motadili=ilike.Teya*')) return svar([{ bokunardagur: '2026-03-03', upphaed: net(10000), reikningur: '0000-26-000001' }]);
    if (u.includes('bok_bankafaerslur')) return svar([{ bokunardagur: '2026-03-20' }]);
    return svar([]);
  };
  try {
    const H = require('../netlify/functions/teya-banki');
    const r = await H._innra({ httpMethod: 'GET', headers: {} });
    const j = JSON.parse(r.body);
    assert.equal(j.yfirlit.bankTil, '2026-03-20');
    assert.equal(j.yfirlit.vantar, 0);
    assert.deepEqual(j.dagar.map((x) => [x.d, x.stada]), [['2026-03-02', 'greitt']]);
    assert.ok(kall.filter((u) => u.includes('bok_bankafaerslur')).every((u) => u.includes('felag=eq.slokkvitaeki')));
    assert.ok(kall.some((u) => u.includes('reikningur=eq.0000-26-000001') && u.includes('limit=1') && !u.includes('limit=1000')));
    assert.ok(kall.some((u) => u.includes('/app_kv?select=value&key=eq.teya_kjor')));
    const lokad = await H.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: {} });
    assert.equal(lokad.statusCode, 401);
  } finally { globalThis.fetch = upphaflegt; }
});

test('án kjara í grunninum er ekkert reiknað', async () => {
  await assert.rejects(T.lesaKjor(async () => []), /teya_kjor/);
  await assert.rejects(T.lesaKjor(async () => [{ value: { thoknun: 5, posaleiga: 1000 } }]), /teya_kjor/);
  await assert.rejects(T.lesaKjor(async () => [{ value: { thoknun: 0.01 } }]), /teya_kjor/);
  assert.deepEqual(await T.lesaKjor(async () => [{ value: KJOR }]), KJOR);
});

// 16.12.2026: eldri skýrslur dagsettu sölu næsta bankadag. Helgarsala 19.–20. kom líka undir 22. og var talin tvisvar,
// svo falskt „vantar“ sást á seinni degi (tilbúnar tölur).
test('helgarsala sem skýrslan dagsetur á mánudegi telst ekki tvisvar', () => {
  const tx = (faersludagur, upphaed) => ({ faersludagur, upphaed, teya_stada: 'SAMÞYKKT', tegund: 'PAYMENT' });
  const posi = [tx('2026-06-19', 4000), tx('2026-06-19', 2000), tx('2026-06-20', 1000), tx('2026-06-24', 9000)];
  const skyrslur = [{ manadarleg: false, greitt_dags: '2026-06-23', villa: null, dagar: [{ dags: '2026-06-22', n: 3, sala: 7000 }] }];
  const dagar = T.soludagar(posi, skyrslur);
  assert.deepEqual(dagar.map((x) => x.d), ['2026-06-19', '2026-06-20', '2026-06-24']);
  const r = stemma({ dagar, innborganir: [inn('2026-06-22', net(6000)), inn('2026-06-23', net(1000)), inn('2026-06-25', net(9000))], bankTil: '2026-07-10' });
  assert.equal(r.yfirlit.vantar, 0);
  // Dagur sem færsluskrána vantar í raun (annar fjöldi eða upphæð) heldur sér.
  const annad = [{ manadarleg: false, greitt_dags: '2026-06-23', villa: null, dagar: [{ dags: '2026-06-22', n: 3, sala: 7500 }] }];
  assert.ok(T.soludagar(posi, annad).some((x) => x.d === '2026-06-22' && x.sala === 7500));
});
