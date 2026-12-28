// Próf: NLSH öryggisfé = uppgjör mánaðar − Payday-reikningur (_nlsh-oryggisfe.js). Allar tölur og kennitölur eru tilbúnar.
// Stub-fetch hermir PostgREST — ekkert fer í lifandi grunn.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const { oryggisfe } = require('../netlify/functions/_nlsh-oryggisfe.js');
const S = require('../netlify/functions/nlsh-stada.js');

const KT = '111111-1111', ANNAR = '222222-2222';
const lok = (month, upphaed_man, fryst = true) => [
  // tvær línur per mánuð: uppgjörið er summa þeirra
  { month, verk_nr: '1.2', upphaed_man: upphaed_man - 1000, fryst_at: fryst ? '2030-12-01T00:00:00Z' : null },
  { month, verk_nr: '2.7', upphaed_man: 1000, fryst_at: fryst ? '2030-12-01T00:00:00Z' : null },
];
let naesta = 1;
const reikn = (tilvisun, month, upphaed_total, o = {}) => Object.assign({ id: 1000 + naesta++, tilvisun: String(tilvisun), source: 'payday', status: 'PAID',
  kt_greidanda: KT, customer_name: 'Prófverktaki ehf.', upphaed_total, utgafudagur: month + '-28', gjalddagi: month + '-28' }, o);
const drag = (id, work_month, total_m_vsk, o = {}) => Object.assign({ id, work_month, total_m_vsk, status: 'draft', payday_invoice_id: null, kennitala: KT, merged_into: null }, o);

function gogn() {
  const inv = {
    feb: reikn(10, '2030-02', 2000000),                                  // rukkaður að fullu
    mars: reikn(11, '2030-03', 400000),                                  // hangir á drögum
    apr: reikn(12, '2030-04', 2850000),                                  // 95 % upp á krónu
    mai: reikn(13, '2030-05', 950000),                                   // 95 % af drögunum, ekki af uppgjörinu
    junOgilt: reikn(20, '2030-06', 4000000, { status: 'CANCELLED' }),
    junKredit: reikn(21, '2030-06', -4000000, { status: 'CREDIT' }),
    junNy: reikn(22, '2030-06', 3799970),                                // endurgerður, námundaður um 30 kr
    agu: reikn(30, '2030-08', 760000, { status: 'SENT' }),
    laus: reikn(99, '2030-04', 123456),                                  // parast ekki við neinn mánuð
    annarKt: reikn(98, '2030-01', 950000, { kt_greidanda: ANNAR, customer_name: 'Allt annað ehf.' }),
  };
  inv.junNy.gjalddagi = inv.junOgilt.gjalddagi;
  return {
    inv,
    lokRows: [...lok('2030-01', 1000000), ...lok('2030-02', 2000000), ...lok('2030-03', 1000000), ...lok('2030-04', 3000000),
      ...lok('2030-05', 1005000), ...lok('2030-06', 4000000), ...lok('2030-07', 700000, false), ...lok('2030-08', 800000)],
    drafts: [drag(1, '2030-03', 1000000, { payday_invoice_id: inv.mars.id }), drag(2, '2030-05', 1000000, { status: 'invoiced' }),
      drag(3, '2030-08', 800000, { payday_invoice_id: inv.agu.id, kennitala: null })],
    invoices: Object.values(inv),
  };
}
const reikna = (g) => oryggisfe({ lokRows: g.lokRows, drafts: g.drafts, invoices: g.invoices, fyrsti: '2030-01' });
const man = (o, m) => o.manudir.find((l) => l.month === m);

test('haldið eftir = uppgjör − rukkað, lagt saman yfir mælda mánuði', () => {
  const o = reikna(gogn());
  assert.deepEqual(o.manudir.map((l) => [l.month, l.haldid]), [['2030-01', null], ['2030-02', 0], ['2030-03', 600000], ['2030-04', 150000],
    ['2030-05', 55000], ['2030-06', 200030], ['2030-07', null], ['2030-08', 40000]]);
  assert.equal(o.samtals, 390030);
  assert.equal(o.fravik_samtals, 655000);   // óskýrður munur er sýndur sér, ekki talinn sem öryggisfé
  assert.deepEqual(o.maeldir, ['2030-02', '2030-03', '2030-04', '2030-05', '2030-06', '2030-08']);
});

test('ómældur mánuður er null með ástæðu — aldrei 0; rukkað að fullu er mælt 0', () => {
  const o = reikna(gogn());
  assert.deepEqual(o.omaeldir, ['2030-01', '2030-07']);
  const jan = man(o, '2030-01'), jul = man(o, '2030-07');
  assert.equal(jan.haldid, null); assert.equal(jan.rukkad, null); assert.equal(jan.uppgjor, 1000000);
  assert.match(jan.astaeda, /enginn Payday-reikningur/);                  // reikningur annars greiðanda á 95 % telst ekki
  assert.equal(jul.uppgjor, null); assert.match(jul.astaeda, /enginn sendur efnislisti/);   // ófrosinn mánuður
  assert.equal(man(o, '2030-02').haldid, 0); assert.equal(man(o, '2030-02').astaeda, null);
});

test('frávik frá 0 % / 5 % er merkt; námundun endurgerðs reiknings ekki; óparaðir reikningar taldir upp', () => {
  const o = reikna(gogn());
  assert.deepEqual(o.manudir.filter((l) => l.fravik).map((l) => [l.month, l.hlutfall]), [['2030-03', 60], ['2030-05', 5.5]]);
  assert.deepEqual(man(o, '2030-06').reikningar, ['22']);                 // ógilti reikningurinn og kreditið teljast ekki
  assert.deepEqual(o.oparadir, ['99']);
});

test('drög sem hanga á ógiltum reikningi telja hann ekki', () => {
  const g = gogn(); g.inv.mars.status = 'CANCELLED';
  const o = reikna(g);
  assert.equal(man(o, '2030-03').haldid, null);
  assert.equal(o.samtals, 390030);
  assert.equal(o.fravik_samtals, 55000);
});

test('sami reikningur á tveimur mánuðum → hvorugur reiknaður', () => {
  const g = gogn(); g.drafts.push(drag(4, '2030-04', 3000000, { payday_invoice_id: g.inv.mars.id }));
  const o = reikna(g);
  for (const m of ['2030-03', '2030-04']) { assert.equal(man(o, m).haldid, null); assert.match(man(o, m).astaeda, /fleiri en einum mánuði/); }
});

test('engin frosin gögn → samtals null, ekki 0', () => {
  const o = oryggisfe({ lokRows: [], drafts: [], invoices: [], fyrsti: '2030-01' });
  assert.equal(o.samtals, null); assert.deepEqual(o.manudir, []);
});

// ── GET /api/nlsh-stada ────────────────────────────────────────────────────────────────────────────
function stub(g, { reikningarBila = false } = {}) {
  const skrif = [];
  const svar = (data, ok = true, status = 200) => ({ ok, status, json: async () => data, text: async () => JSON.stringify(data) });
  global.fetch = async (url, o = {}) => {
    const u = new URL(String(url));
    if (u.hostname !== 'stub.invalid') return svar({ error: 'lokað' }, false, 403);
    const tafla = decodeURIComponent(u.pathname.replace('/rest/v1/', ''));
    if ((o.method || 'GET') !== 'GET' && !/^rpc\//.test(tafla)) skrif.push(tafla);
    if (tafla === 'nlsh_manadarlok') return svar(g.lokRows.filter((r) => r.fryst_at || u.searchParams.get('fryst_at') !== 'not.is.null'));
    if (tafla === 'invoice_drafts') return svar(g.drafts);
    if (tafla === 'invoices') return reikningarBila ? svar({ message: 'bilað' }, false, 500) : svar(g.invoices);
    return svar([]);
  };
  S._nullaMinni();
  return skrif;
}
const get = async () => { const r = await S._innra({ httpMethod: 'GET', queryStringParameters: { til: '2030-08' } }); return { status: r.statusCode, d: JSON.parse(r.body) }; };

test('GET skilar öryggisfénu með skýrslunni og skrifar ekkert', async () => {
  const skrif = stub(gogn());
  const { status, d } = await get();
  assert.equal(status, 200);
  assert.equal(d.oryggisfe.samtals, 390030);
  assert.ok(!skrif.includes('invoices') && !skrif.includes('invoice_drafts'));
});

test('reikningar nást ekki → skýrslan kemur samt, öryggisféð er ómælt (villa), ekki 0', async () => {
  stub(gogn(), { reikningarBila: true });
  const { status, d } = await get();
  assert.equal(status, 200);
  assert.ok(d.skyrsla);
  assert.match(d.oryggisfe.villa, /invoices: 500/);
  assert.equal(d.oryggisfe.samtals, undefined);
});
