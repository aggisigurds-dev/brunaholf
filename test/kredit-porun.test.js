// Próf: kreditreikningur bakfærir ÓGILTA reikninginn, ekki endurgerðan reikning á sömu upphæð. Skuldunautar, verkstaðir
// og Kröfu yfirlit eiga að sýna sömu ógreiddu töluna. Gerviþjónn hermir PostgREST — ekkert fer í lifandi grunn.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
delete process.env.HUB_STAFF_PASSWORD;
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../netlify/functions/debtors.js');
const W = require('../netlify/functions/worksites.js');
const BRU = require('../netlify/functions/krofu-yfirlit-bru.js');

let GOGN = {};
global.fetch = async (url, opts = {}) => {
  assert.equal(String(opts.method || 'GET').toUpperCase(), 'GET', 'prófið má aðeins lesa');
  const rows = GOGN[new URL(url).pathname.split('/').pop()] || [];
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => rows, text: async () => '' };
};
const saekja = async (mod, q) => JSON.parse((await mod._innra({ httpMethod: 'GET', queryStringParameters: q || {} })).body);

const r = (id, o) => Object.assign({ id, tilvisun: String(id), source: 'payday', customer_name: 'Félag A', kt_greidanda: '1111111119',
  hofudstoll: 800, upphaed_total: 1000, status: 'SENT', gjalddagi: '2026-11-27', greidsla_date: null, worksite_match: null }, o);
// 390 ógiltur og bakfærður með 393 (sami gjalddagi); 394 er endurgerði reikningurinn, ógreiddur.
const endurgert = () => [
  r(390, { status: 'CANCELLED', gjalddagi: '2026-12-02' }),
  r(393, { status: 'CREDIT', gjalddagi: '2026-12-02', hofudstoll: -800, upphaed_total: -1000 }),
  r(394),
];
const verk = (invoices) => ({ invoices, timavera_entries: [{ id: 1, project: 'Gata 1', hours: 1, date: '2026-11-01', employee: 'A' }],
  customer_worksite_map: [{ worksite_name: 'Gata 1', customer_name: 'Félag A', retention_pct: 0, confidence: 'auto' }] });

test('skuldunautar: endurgerður, ógreiddur reikningur er áfram útistandandi', async () => {
  GOGN = { invoices: endurgert() };
  const d = await saekja(D);
  assert.equal(d.totals.outstanding_kr, 1000);
  assert.equal(d.totals.credited_n, 0);
});

test('verkstaðir: sama regla — kredit fyrir ógiltan reikning snertir ekki þann endurgerða', async () => {
  GOGN = verk(endurgert());
  assert.equal((await saekja(W, { year: '2026' })).summary.total_unpaid, 800);
});

test('Skuldunautar og Kröfu yfirlit sýna sömu tölu', async () => {
  GOGN = { invoices: endurgert() };
  const d = await saekja(D);
  const bru = await saekja(BRU);
  assert.equal(bru.tier1.debtors.reduce((a, x) => a + x.outstanding_kr, 0), d.totals.outstanding_kr);
});

test('kredit sem á engan ógiltan reikning jafnar áfram út opinn reikning, einu sinni', async () => {
  GOGN = { invoices: [r(1), r(2), r(3, { status: 'CREDIT', hofudstoll: -800, upphaed_total: -1000 })] };
  const d = await saekja(D);
  assert.equal(d.totals.outstanding_kr, 1000);
  assert.equal(d.totals.credited_n, 1);
});

test('tvö kredit og einn ógiltur: annað fer á ógilta, hitt á opinn', async () => {
  GOGN = { invoices: [...endurgert(), r(395, { status: 'CREDIT', gjalddagi: '2026-12-05', hofudstoll: -800, upphaed_total: -1000 })] };
  const d = await saekja(D);
  assert.equal(d.totals.outstanding_kr, 0);
  assert.equal(d.totals.credited_n, 1);
});
