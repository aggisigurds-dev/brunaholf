// Próf: „Ógreidd" má aldrei teljast greidd (hlutstrengurinn „greidd") og ein millifærsla fyrir tvo reikninga finnst —
// í /api/krofur-yfirlit og /api/debtors. Gerviþjónn hermir PostgREST — ekkert fer í lifandi grunn.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const KY = require('../netlify/functions/krofur-yfirlit.js');
const D = require('../netlify/functions/debtors.js');

const reikn = (id, o) => Object.assign({ id, tilvisun: String(100 + id), source: 'payday', customer_name: 'Félag ' + id, kt_greidanda: '111111111' + (id % 10),
  hofudstoll: 1000, upphaed_total: 1000, status: 'SENT', gjalddagi: '2026-03-10', greidsla_date: null }, o);
let GOGN = {};
global.fetch = async (url, opts = {}) => {
  assert.equal(String(opts.method || 'GET').toUpperCase(), 'GET', 'prófið má aðeins lesa');
  const rows = GOGN[new URL(url).pathname.split('/').pop()] || [];
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => rows, text: async () => '' };
};
const saekja = async (mod, q) => JSON.parse((await mod._innra({ httpMethod: 'GET', queryStringParameters: q || {} })).body);

test('Ógreidd telst ekki greidd í kröfuyfirlitinu; Greidd og Greitt teljast', async () => {
  GOGN = { invoices: [reikn(1, { status: 'Ógreidd' }), reikn(2, { status: 'Ógreitt' }), reikn(3, { status: 'Greidd' }), reikn(4, { status: 'Greitt' }), reikn(5, { status: 'PAID' })] };
  const d = await saekja(KY, { year: '2026' });
  const stada = Object.fromEntries(d.rows.map((r) => [r.status, r.paid]));
  assert.deepEqual(stada, { 'Ógreidd': false, 'Ógreitt': false, Greidd: true, Greitt: true, PAID: true });
  assert.equal(d.summary.outstanding, 2000);
});

test('ein millifærsla fyrir tvo reikninga: báðir teljast greiddir í banka í báðum föllum', async () => {
  GOGN = {
    invoices: [reikn(1, { kt_greidanda: '1234567890', upphaed_total: 4111111 }), reikn(2, { kt_greidanda: '1234567890', upphaed_total: 1222222 })],
    bank_transactions: [{ kt_counterparty: '123456-7890', amount: 5333333, trans_date: '2026-04-17', text: 'millifærsla' }],
  };
  const k = await saekja(KY, { year: '2026' });
  assert.deepEqual(k.rows.map((r) => [r.paid, r.bank_paid]), [[true, true], [true, true]]);
  assert.equal(k.summary.outstanding, 0);
  const d = await saekja(D);
  assert.equal(d.totals.outstanding_kr, 0);
  assert.equal(d.totals.bank_paid_n, 2);
});

test('skuldunautar: spegill úr kröfuskrá Landsbankans tvítelst ekki við Payday-reikninginn', async () => {
  GOGN = { invoices: [reikn(1, { tilvisun: '302', kt_greidanda: '1234567890' }),
    reikn(2, { tilvisun: '302.0', source: 'landsbankinn_krafnir', status: 'Ógreidd', kt_greidanda: '123456-7890' })] };
  const d = await saekja(D);
  assert.equal(d.totals.outstanding_kr, 1000);
  assert.equal(d.totals.outstanding_n, 1);
});

test('skuldunautar: innborgun úr Bókhaldi tengist, en aldrei sama greiðslan og gerði fyrri reikninginn upp', async () => {
  const bok = [{ id: 1, motadili_kt: '1234567890', upphaed: 444444, bokunardagur: '2026-11-03', motadili: 'Félag', skyring: 'x' }];
  const gamall = reikn(1, { kt_greidanda: '1234567890', upphaed_total: 444444, status: 'PAID', gjalddagi: '2026-10-10', greidsla_date: '2026-11-03' });
  const nyr = reikn(2, { kt_greidanda: '1234567890', upphaed_total: 444444, gjalddagi: '2026-11-10' });
  GOGN = { invoices: [gamall, nyr], bok_bankafaerslur: bok };
  let d = await saekja(D);
  assert.equal(d.totals.outstanding_kr, 444444);              // greiðslan átti eldri reikninginn
  assert.equal(d.totals.bank_paid_n, 0);
  GOGN = { invoices: [nyr], bok_bankafaerslur: bok };
  d = await saekja(D);
  assert.equal(d.totals.bank_paid_n, 1);                      // án hans er hún vísbending um að nýi sé greiddur
  assert.equal(d.totals.outstanding_kr, 0);
});
