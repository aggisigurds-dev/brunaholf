// Próf (verk fe301f4a, liður 5): /api/krofur-yfirlit las aðeins bank_transactions, sem var síðast fyllt 15.06.2026, svo kröfur
// sem voru greiddar eftir það (en standa SENT í Payday) töldust ógreiddar í öllu sem les fallið (Jarvis, Afkastavakt, Fjármál).
// Nú er Bókhaldið (bok_bankafaerslur) aðalheimildin — K.bankaInnborganir, eins og Kröfu yfirlit, Skuldunautar og Hreyfingar.
// Handvirkt „merkt greitt“ (krofur_yfirlit_meta.paid) telst líka greitt. Gerviþjónn hermir PostgREST; ekkert fer í lifandi grunn.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const KY = require('../netlify/functions/krofur-yfirlit.js');

const reikn = (id, o) => Object.assign({ id, tilvisun: String(100 + id), source: 'payday', customer_name: 'Félag ' + id, kt_greidanda: '111111111' + (id % 10),
  hofudstoll: 1000, upphaed_total: 1000, status: 'SENT', gjalddagi: '2026-10-19', greidsla_date: null }, o);
const bok = (id, o) => Object.assign({ id, bokunardagur: '2026-10-30', motadili: 'Félag', motadili_kt: '1111111111', skyring: 'Reikningur', skyring_greidslu: null, tilvisunarnr: null, upphaed: 1000 }, o);

let GOGN = {}, FALLA = new Set();
global.fetch = async (url, opts = {}) => {
  assert.equal(String(opts.method || 'GET').toUpperCase(), 'GET', 'prófið má aðeins lesa');
  const t = new URL(url).pathname.split('/').pop();
  if (FALLA.has(t)) return { ok: false, status: 500, headers: { get: () => null }, json: async () => ({}), text: async () => 'bilun' };
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => GOGN[t] || [], text: async () => '' };
};
const saekja = async (q) => JSON.parse((await KY._innra({ httpMethod: 'GET', queryStringParameters: q || { year: '2026' } })).body);
const stada = (d) => Object.fromEntries(d.rows.map((r) => [r.tilvisun, [r.paid, r.bank_paid]]));

test('innborgun sem er aðeins í Bókhaldi (eftir 15.06) merkir SENT kröfu greidda í banka', async () => {
  GOGN = {
    invoices: [reikn(1, { kt_greidanda: '1111111111', upphaed_total: 1230000 })],
    bank_transactions: [{ kt_counterparty: '1111111111', amount: 5, trans_date: '2026-06-15', text: 'gamalt' }],   // endar 15.06
    bok_bankafaerslur: [bok(1, { upphaed: 1230000, tilvisunarnr: '0000101', bokunardagur: '2026-10-30' })],
  };
  const d = await saekja();
  assert.deepEqual(stada(d), { 101: [true, true] });
  assert.equal(d.summary.outstanding, 0);
  assert.equal(d.rows[0].bank_date, '2026-10-30');
  assert.match(d.rows[0].bank_text, /0000101/);
});

test('án Bókhalds-færslu helst krafan ógreidd (engin ágiskun)', async () => {
  GOGN = { invoices: [reikn(1, { kt_greidanda: '1111111111', upphaed_total: 1230000 })], bok_bankafaerslur: [bok(1, { upphaed: 3000000 })] };
  const d = await saekja();
  assert.deepEqual(stada(d), { 101: [false, false] });
  assert.equal(d.summary.outstanding, 1230000);
});

test('ein millifærsla í Bókhaldi fyrir tvær kröfur: báðar greiddar', async () => {
  GOGN = {
    invoices: [reikn(1, { kt_greidanda: '1111111111', upphaed_total: 1200000, gjalddagi: '2026-09-09' }), reikn(2, { kt_greidanda: '1111111111', upphaed_total: 800000, gjalddagi: '2026-09-07' })],
    bok_bankafaerslur: [bok(7, { upphaed: 2000000, bokunardagur: '2026-09-17' })],
  };
  const d = await saekja();
  assert.deepEqual(stada(d), { 101: [true, true], 102: [true, true] });
  assert.equal(d.summary.outstanding, 0);
});

test('gamla bank_transactions gildir enn fyrir dagsetningar á undan elstu Bókhalds-færslunni', async () => {
  GOGN = {
    invoices: [reikn(1, { kt_greidanda: '1111111111', upphaed_total: 2000, gjalddagi: '2026-03-10' })],
    bank_transactions: [{ kt_counterparty: '111111-1111', amount: 2000, trans_date: '2026-03-12', text: 'millifært' }],
    bok_bankafaerslur: [bok(1, { upphaed: 777, bokunardagur: '2026-09-01', motadili_kt: '9999999999' })],
  };
  const d = await saekja();
  assert.deepEqual(stada(d), { 101: [true, true] });
});

test('Bókhaldslestur bilar: viðvörun, ekkert hrun, bank_transactions dugar áfram', async () => {
  GOGN = {
    invoices: [reikn(1, { kt_greidanda: '1111111111', upphaed_total: 2000, gjalddagi: '2026-03-10' })],
    bank_transactions: [{ kt_counterparty: '1111111111', amount: 2000, trans_date: '2026-03-12', text: 'millifært' }],
  };
  FALLA = new Set(['bok_bankafaerslur']);
  try {
    const d = await saekja();
    assert.deepEqual(stada(d), { 101: [true, true] });
    assert.ok(d.warnings.some((w) => /bok_bankafaerslur/.test(w)));
  } finally { FALLA = new Set(); }
});

test('færsla án kennitölu eða með kennitölu annars greiðanda tengist ekki', async () => {
  GOGN = {
    invoices: [reikn(1, { kt_greidanda: '1111111111', upphaed_total: 5000 })],
    bok_bankafaerslur: [bok(1, { upphaed: 5000, motadili_kt: null }), bok(2, { upphaed: 5000, motadili_kt: '2222222222' })],
  };
  const d = await saekja();
  assert.deepEqual(stada(d), { 101: [false, false] });
});

test('handvirkt „merkt greitt“ í krofur_yfirlit_meta telst greitt; falin og ómerkt breytast ekki', async () => {
  GOGN = {
    invoices: [reikn(1, { upphaed_total: 1500000 }), reikn(2, { upphaed_total: 700 })],
    krofur_yfirlit_meta: [{ inv_key: 'payday|101', paid: true }, { inv_key: 'payday|102', paid: false }],
  };
  const d = await saekja();
  assert.deepEqual(stada(d), { 101: [true, false], 102: [false, false] });
  assert.equal(d.rows.find((r) => r.tilvisun === '101').paid_manual, true);
  assert.equal(d.summary.outstanding, 700);
  assert.equal(d.summary.paid, 1500000);
});

test('handvirkt greidd krafa tekur ekki þátt í samanlögðum greiðslum annarra', async () => {
  // C 400.000 (ógreidd) + B 600.000 (handmerkt greidd) = 1.000.000 = innborgunin, en innborgunin greiddi D (1.000.000).
  // Án útilokunar fyndist samsetningin C+B og C teldist greidd — röng tenging tekur raunverulega skuld úr summum.
  GOGN = {
    invoices: [reikn(1, { kt_greidanda: '1111111111', upphaed_total: 400000 }), reikn(2, { kt_greidanda: '1111111111', upphaed_total: 600000 }), reikn(3, { kt_greidanda: '1111111111', upphaed_total: 1000000 })],
    krofur_yfirlit_meta: [{ inv_key: 'payday|102', paid: true }],
    bok_bankafaerslur: [bok(1, { upphaed: 1000000 })],
  };
  const d = await saekja();
  assert.deepEqual(stada(d), { 101: [false, false], 102: [true, false], 103: [true, true] });
  assert.equal(d.summary.outstanding, 400000);
});
