// Fjármála-yfirlit: lestur sem bregst má ALDREI verða að rangri tölu (24.12.2026).
//   node --test test/fjarmal-lestur-brestur.test.js
// AF HVERJU: 20.12.2026 brást lestur á krofur_yfirlit_meta undir álagi og ógreitt Brunahólfs varð um 40 m of hátt, án þess að sæist.
// Það sem má aldrei bila: (1) stakur brestur breytir engu, (2) bregðist lestur tvisvar kemur villa og engin tala, líka 0,
//     Sama gildir svari Kröfu yfirlit ekki: varaleið sem reiknaði sjálf gaf 42 m of hátt á raungögnum (mælt 24.12.2026),
// (3) sama gildir segi Kröfu yfirlit að eigin lestur hafi brugðist (það svarar 200), (4) listar yfir 1000 raðir skila sér allir.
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
async function keyra(brestur = {}, breyta = {}) {
  const koll = [], rett = global.fetch, warn = console.warn; console.warn = () => {};
  global.fetch = async (url, opt) => {
    const u = String(url), t = (/\/rest\/v1\/(\w+)\?/.exec(u) || [])[1] || 'ky'; koll.push([t, u]);
    const b = brestur[t];
    if (b && koll.filter((k) => k[0] === t).length <= b[0]) { if (b[1] instanceof Error) throw b[1]; return { ok: false, status: b[1], json: async () => ({}), text: async () => 'upstream' }; }
    let svar = t === 'ky' ? (breyta.ky || { tier1: { debtors: [] }, tier2: { debtors: [], total: 0, n: 0 }, brast: [] }) : ((breyta[t] || GOGN)[t] || breyta[t] || []);
    if (Array.isArray(svar)) { const m = /^(\d+)-(\d+)/.exec(((opt || {}).headers || {}).Range || ''); if (m) svar = svar.slice(+m[1], +m[2] + 1); }
    return { ok: true, status: 200, json: async () => svar, text: async () => JSON.stringify(svar) };
  };
  try {
    const r = await handler({ httpMethod: 'GET', headers: { host: 'x.invalid' }, queryStringParameters: { month: '2026-12' } });
    return { stada: r.statusCode, d: JSON.parse(r.body), koll };
  } finally { global.fetch = rett; console.warn = warn; }
}
const fjoldi = (r, t) => r.koll.filter((k) => k[0] === t).length;
const TOFLUR = ['solur', 'v_krafa_ekki_send_adgerd', 'invoices', 'bok_bankafaerslur', 'bank_transactions', 'krofur_yfirlit_meta', 'invoice_drafts', 'timavera_entries', 'verkbeidnir', 'fjarmal_live', 'cg_entries'];

test('stakur brestur er reyndur aftur og talan er sú sama', async () => {
  const rett = await keyra(); assert.equal(rett.stada, 200); assert.equal(rett.d.bru_payday_ogreitt.kr, 1000000, 'mælirinn sér tölu');
  for (const t of TOFLUR) for (const v of [503, 429, new Error('socket hang up')]) {
    const r = await keyra({ [t]: [1, v] });
    assert.equal(r.stada, 200, t); assert.equal(fjoldi(r, t), 2, t + ' lesin aftur');
    assert.equal(r.d.grand_total, rett.d.grand_total, t); assert.deepEqual(r.d.warnings, rett.d.warnings, t);
  }
});

test('bregðist lestur tvisvar kemur villa með ástæðu og engin tala', async () => {
  for (const t of TOFLUR) {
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

test('Kröfu yfirlit svarar 200 en segir eigin lestur hafa brugðist, eða svarið er hálft: villa, engin tala', async () => {
  const tomt = { debtors: [], total: 0, n: 0 };
  for (const ky of [{ tier1: tomt, tier2: tomt, brast: ['customer_worksite_map'] }, {}, { tier1: tomt }, { tier2: tomt }]) {
    const r = await keyra({}, { ky });
    assert.equal(r.stada, 503, JSON.stringify(ky).slice(0, 80)); assert.equal(r.d.grand_total, undefined);
  }
});

test('raðir 1001 og aftar skila sér', async () => {
  const invoices = Array.from({ length: 2300 }, (_, i) => ({ ...GOGN.invoices[0], id: i + 1, tilvisun: String(i + 1), upphaed_total: 1000, customer_name: 'Aðili ' + i }));
  const r = await keyra({}, { invoices });
  assert.equal(r.d.bru_payday_ogreitt.n, 2300); assert.equal(r.d.bru_payday_ogreitt.kr, 2300000);
});

test('síðan: villa í svari sýnir ástæðu og takka, aldrei tölur', async () => {
  const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
  const s = fs.readFileSync(path.join(__dirname, '..', 'fjarmalyfirlit.html'), 'utf8').replace(/\r\n/g, '\n');
  const kodi = s.slice(s.indexOf('  function villaHtml(t)'), s.indexOf('  // ---- Hvernig gengur reksturinn?'));
  for (const [svar, von] of [[async () => ({ error: 'Náði ekki <b>', brast: [] }), 'Náði ekki &lt;b>'], [async () => { throw new Error('ekki JSON'); }, 'villa 504']]) {
    const app = { innerHTML: '' }; let teiknad = 0;
    const w = vm.createContext({ API: '/api/x', Promise, Date, esc: (t) => String(t).replace(/</g, '&lt;'), render: () => { teiknad++; }, fyReksturHlada: () => {},
      document: { getElementById: () => app, querySelectorAll: () => [] }, fetch: async () => ({ status: 504, json: svar }) });
    vm.runInContext(kodi + '\nload();', w); await new Promise((ok) => setTimeout(ok, 20));
    assert.ok(app.innerHTML.includes(von), app.innerHTML); assert.ok(app.innerHTML.includes('Reyna aftur')); assert.equal(teiknad, 0);
  }
});

test('listar sem geta farið yfir 1000 raðir bera fasta röðun, svo blaðsíður skarist ekki', async () => {
  const r = await keyra();
  for (const t of TOFLUR.filter((t) => !['fjarmal_live', 'cg_entries'].includes(t))) assert.match(r.koll.find((k) => k[0] === t)[1], /[?&]order=(id|inv_key|num)\.asc/, t);
});

test('tæki eða sala á bak við verkbeiðni næst ekki: villa, ekki verkstæði upp á 0 kr', async () => {
  const verkbeidnir = [{ id: 7, num: 'R-1-V1', status: 'inprogress', customer: 'Aðili A', verd: 40000 }], verklidur = [{ job_id: 7, status: 'nytt' }];
  const rett = await keyra({}, { verkbeidnir, verklidur });
  assert.equal(rett.stada, 200); assert.equal(rett.d.slokk_verkstaedi.kr, 40000, 'mælirinn sér verkið');
  const r = await keyra({ verklidur: [9, 500] }, { verkbeidnir, verklidur });
  assert.equal(r.stada, 503); assert.deepEqual(r.d.brast, ['tæki á verkbeiðnum']); assert.equal(fjoldi(r, 'verklidur'), 2);
});

test('Kröfu yfirlit í vafranum: náist staða Landspítalans ekki fer engin tala í sameiginlega safnið og borðinn segir frá', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(s, /nlsh-stada\?til='\+encodeURIComponent\(CUR_MONTH\)[^\n]*nlFail=true/);
  assert.match(s, /if\(window\.cgPushShared && [^\n]*!state\.nlFailed/);
  assert.match(s, /if\(state\.nlFailed\) msgs\.push\(/);
});
