// Fjármála-yfirlit: lestur sem bregst má ALDREI verða að rangri tölu (24.12.2026).
//   node --test test/fjarmal-lestur-brestur.test.js
// AF HVERJU: 20.12.2026 brást lestur á krofur_yfirlit_meta undir álagi og ógreitt Brunahólfs varð um 40 m of hátt, án þess að sæist.
// Það sem má aldrei bila: (1) stakur brestur breytir engu, (2) bregðist kjarnalestur tvisvar kemur villa og engin tala,
//     Sama gildir svari Kröfu yfirlit ekki: varaleið sem reiknaði sjálf gaf 42 m of hátt á raungögnum (mælt 24.12.2026),
// (3) aukalestur sem bregst fellir ekki síðuna en segir frá, (4) listar sem geta farið yfir 1000 raðir bera fasta röðun.
// Gögnin eru TILBÚIN.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.SUPABASE_URL = 'https://x.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'x';
const F = require('../netlify/functions/fjarmal-yfirlit');
const handler = F._innra || F.handler;

const GOGN = {
  invoices: [
    { id: 1, tilvisun: '1', upphaed_total: 100000, status: 'SENT', source: 'payday', customer_name: 'Aðili A', utgafudagur: '2026-11-01', gjalddagi: '2026-11-15' },
    { id: 2, tilvisun: '2', upphaed_total: 900000, status: 'SENT', source: 'payday', customer_name: 'Aðili B', utgafudagur: '2026-11-01', gjalddagi: '2026-11-15' },
  ],
};
// brestur: { tafla: [fjöldi kalla sem bresta, staða eða Error] }
async function keyra(brestur = {}) {
  const koll = [], rett = global.fetch, warn = console.warn; console.warn = () => {};
  global.fetch = async (url) => {
    const u = String(url), t = (/\/rest\/v1\/(\w+)\?/.exec(u) || [])[1] || 'ky'; koll.push([t, u]);
    const b = brestur[t];
    if (b && koll.filter((k) => k[0] === t).length <= b[0]) { if (b[1] instanceof Error) throw b[1]; return { ok: false, status: b[1], json: async () => ({}), text: async () => 'upstream' }; }
    const svar = t === 'ky' ? { tier1: { debtors: [] }, tier2: { debtors: [], total: 0, n: 0 } } : (GOGN[t] || []);
    return { ok: true, status: 200, json: async () => svar, text: async () => JSON.stringify(svar) };
  };
  try {
    const r = await handler({ httpMethod: 'GET', headers: { host: 'x.invalid' }, queryStringParameters: { month: '2026-12' } });
    return { stada: r.statusCode, d: JSON.parse(r.body), koll };
  } finally { global.fetch = rett; console.warn = warn; }
}
const fjoldi = (r, t) => r.koll.filter((k) => k[0] === t).length;
const KJARNI = ['solur', 'invoices', 'bok_bankafaerslur', 'bank_transactions', 'krofur_yfirlit_meta'];

test('stakur brestur í kjarnalestri er reyndur aftur og talan er sú sama', async () => {
  const rett = await keyra(); assert.equal(rett.stada, 200); assert.equal(rett.d.bru_payday_ogreitt.kr, 1000000, 'mælirinn sér tölu');
  for (const t of KJARNI) for (const v of [503, 429, new Error('socket hang up')]) {
    const r = await keyra({ [t]: [1, v] });
    assert.equal(r.stada, 200, t); assert.equal(fjoldi(r, t), 2, t + ' lesin aftur');
    assert.equal(r.d.grand_total, rett.d.grand_total, t); assert.deepEqual(r.d.warnings, rett.d.warnings, t);
  }
});

test('bregðist kjarnalestur tvisvar kemur villa með ástæðu og engin tala', async () => {
  for (const t of KJARNI) {
    const r = await keyra({ [t]: [9, 500] });
    assert.equal(r.stada, 503, t); assert.match(r.d.error, /Náði ekki að lesa /); assert.equal(r.d.brast.length, 1);
    assert.equal(r.d.grand_total, undefined); assert.equal(r.d.bru_payday_ogreitt, undefined);
    assert.equal(fjoldi(r, t), 2, 'mest tvær tilraunir');
  }
});

test('Kröfu yfirlit: stakur brestur breytir engu, tvöfaldur gefur villu og enga tölu', async () => {
  const rett = await keyra(), einu = await keyra({ ky: [1, 502] }), tvisvar = await keyra({ ky: [9, 502] });
  assert.equal(einu.stada, 200); assert.equal(einu.d.grand_total, rett.d.grand_total); assert.equal(fjoldi(einu, 'ky'), 2);
  assert.equal(tvisvar.stada, 503); assert.deepEqual(tvisvar.d.brast, ['Kröfu yfirlit']); assert.equal(tvisvar.d.bru_payday_ogreitt, undefined);
});

test('villa í fyrirspurninni sjálfri (400) er ekki endurtekin', async () => {
  const r = await keyra({ solur: [9, 400] });
  assert.equal(r.stada, 503); assert.equal(fjoldi(r, 'solur'), 1);
});

test('aukalestur sem bregst fellir ekki síðuna en segir frá; liðir heildarinnar merkja hana ófullkomna', async () => {
  for (const [t, iHeild] of [['timavera_entries', false], ['invoice_drafts', false], ['fjarmal_live', false], ['verkbeidnir', true], ['cg_entries', true]]) {
    const r = await keyra({ [t]: [9, 500] });
    assert.equal(r.stada, 200, t); assert.ok(r.d.warnings.some((w) => w.startsWith(t + ' lestur mistókst')), t);
    assert.equal(r.d.leidinni.villur.includes(t), iHeild, t);
  }
});

test('listar sem geta farið yfir 1000 raðir bera fasta röðun, svo blaðsíður skarist ekki', async () => {
  const r = await keyra();
  for (const t of [...KJARNI, 'timavera_entries', 'invoice_drafts', 'verkbeidnir']) assert.match(r.koll.find((k) => k[0] === t)[1], /[?&]order=(id|inv_key)\.asc/, t);
});
