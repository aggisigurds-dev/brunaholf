// „Vinna en enginn reikningur" og ógreitt per verkstað (24.12.2026). Listinn taldi eigið félag, innri fötur og verk sem höfðu farið á reikning
// undir öðru nafni, og gamla bankataflan faldi ógreidda reikninga. Gerviþjónn hermir PostgREST; öll gögn uppdiktuð.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../netlify/functions/worksites.js');

const NU = new Date(), dagar = (n) => new Date(NU - n * 864e5).toISOString().slice(0, 10), AR = String(NU.getFullYear());
const timar = (project, hours, date) => ({ id: project + date, project, hours, date, employee: 'X' });
const reikn = (id, o) => Object.assign({ id, tilvisun: String(id), source: 'payday', customer_name: 'Félag A', kt_greidanda: '1111111119', status: 'PAID', upphaed_total: 124000, hofudstoll: 100000,
  utgafudagur: dagar(20), gjalddagi: dagar(10), eindagi: dagar(5), greidsla_date: dagar(3), worksite_match: null }, o);
const GOGN = {
  timavera_entries: [
    timar('Gata 1', 40, dagar(60)),        // reikningurinn varð til úr drögum þessa verkstaðar, þótt greiðandinn heiti annað
    timar('Gata 2', 30, dagar(60)),        // enginn reikningur: á að sjást
    timar('Gata 3', 25, dagar(60)),        // enginn reikningur en opin drög: á að sjást með drögunum
    timar('Gata 4', 20, dagar(60)),        // falið af starfsmanni
    timar('Gata 5', 15, dagar(500)),       // eldra en 12 mánuðir
    timar('Slökkvitæki ehf', 90, dagar(60)),   // eigið félag
    timar('Veikindi', 16, dagar(60)),      // ekki vinna fyrir neinn
  ],
  invoices: [reikn(1, { customer_name: 'Allt annað nafn ehf.' }),
    reikn(2, { customer_name: 'Félag B', kt_greidanda: '2222222229', status: 'SENT', greidsla_date: null, worksite_match: 'Gata 1' })],
  invoice_drafts: [
    { id: 11, worksite_name: 'Gata 1', work_month: dagar(60).slice(0, 7), status: 'invoiced', total_m_vsk: 124000, payday_invoice_id: 1, kennitala: null, customer_name: 'Félag A', merged_into: null },
    { id: 12, worksite_name: 'Gata 3', work_month: dagar(60).slice(0, 7), status: 'draft', total_m_vsk: 310000, payday_invoice_id: null, kennitala: null, customer_name: 'Félag C', merged_into: null },
  ],
  customer_worksite_map: ['1', '2', '3', '4', '5'].map((n) => ({ worksite_name: 'Gata ' + n, customer_name: 'Félag ' + n, confidence: 'manual', retention_pct: 0 })),
  krofur_yfirlit_meta: [{ inv_key: 'ws|Gata 4', hidden: true }],
  bank_transactions: [{ trans_date: '2024-01-01', amount: 5000000, text: 'gömul greiðsla', description: null, kt_counterparty: '2222222229' }],
};
global.fetch = async (url, opts = {}) => {
  assert.equal(String(opts.method || 'GET').toUpperCase(), 'GET', 'prófið má aðeins lesa');
  const u = new URL(url); let rows = GOGN[u.pathname.split('/').pop()] || [];
  // merkingarnar eru sóttar í tvennu lagi: greitt/falið á reikningum, og merki á drögum og verkstöðum
  if (/krofur_yfirlit_meta/.test(url)) rows = /inv_key\.like/.test(decodeURIComponent(url)) ? rows : [];
  return { ok: true, status: 200, headers: { get: (h) => (h.toLowerCase() === 'content-range' ? `0-${Math.max(0, rows.length - 1)}/${rows.length}` : null) }, json: async () => rows, text: async () => '' };
};
const saekja = async (year) => { const r = await W._innra({ httpMethod: 'GET', headers: {}, queryStringParameters: { year } }); assert.equal(r.statusCode, 200, r.body); return JSON.parse(r.body); };

test('án reiknings: tenging um drögin fyrst, eigið félag og veikindi út, opin drög fylgja, falið telst ekki, aðeins 12 mánuðir', async () => {
  const d = await saekja('combined');
  assert.deepEqual(d.an_reiknings.map((a) => [a.project, a.falid]), [['Gata 2', false], ['Gata 3', false], ['Gata 4', true]]);
  assert.equal(d.summary.worksites_with_no_invoice, 2);
  assert.deepEqual(d.an_reiknings.find((a) => a.project === 'Gata 3').osend_drog, { n: 1, kr_m_vsk: 310000, manudir: [dagar(60).slice(0, 7)] });
});

test('gömul innborgun í bank_transactions felur ekki ógreiddan reikning; upphæðir eru merktar með og án vsk', async () => {
  const w = (await saekja('combined')).worksites.find((x) => x.project === 'Gata 1');
  assert.equal(w.invoice_unpaid, 100000); assert.equal(w.invoice_unpaid_m_vsk, 124000); assert.equal(w.invoice_unpaid_count, 1);
  assert.deepEqual(w.invoices.map((i) => [i.tilvisun, i.tengt_um, i.ogreitt]).sort(), [['1', 'drög', 0], ['2', 'verkstaður', 100000]]);
});

test('listinn er sami hvaða ár sem er valið', async () => {
  const a = await saekja(AR), b = await saekja(String(+AR + 1));
  assert.equal(a.an_reiknings.length, 3); assert.deepEqual(a.an_reiknings, b.an_reiknings);
});
