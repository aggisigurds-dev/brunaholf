// EIN heimild um hvað er ógreitt (24.12.2026): allar síður sem sýna ógreitt eiga að skila SÖMU tölu á sömu gögnum, óháð árinu sem er valið.
// Fyrir lagfæringuna sagði Skuldunautar 5,97 m.kr., Hreyfingar 10,1, Verkstaðir 0,2 og verkkaupar.html 12,8.
// Gerviþjónn hermir PostgREST (síur og síðuskipti); öll gögn uppdiktuð, ekkert fer í lifandi grunn.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = '../netlify/functions/';

const KT = { A: '1111111119', B: '2222222229', C: '3333333339', D: '4444444449' };
const reikn = (id, m, o = {}) => Object.assign({
  id, tilvisun: String(id), source: 'payday', customer_name: 'Félag A', kt_greidanda: KT.A, status: 'SENT', upphaed_total: m, hofudstoll: Math.round(m / 1.24),
  utgafudagur: '2026-10-01', gjalddagi: '2026-10-15', eindagi: '2026-10-25', greidsla_date: null, worksite_match: null,
}, o);
const GOGN = {
  invoices: [
    reikn(1, 124000),                                                                                     // telst
    reikn(2, 62000, { customer_name: 'Félag B', kt_greidanda: KT.B, utgafudagur: '2025-11-01', gjalddagi: '2025-11-15', eindagi: '2025-11-25' }),   // telst þótt hann sé frá eldra ári
    reikn(3, 31000, { customer_name: 'Félag C', kt_greidanda: KT.C }),                                    // telst; enginn verkstaður skráður
    reikn(4, 248000, { status: 'PAID', greidsla_date: '2026-10-14' }),
    reikn(5, 3720000, { customer_name: 'Félag B', kt_greidanda: KT.B }),                                  // falinn
    reikn(6, 186000, { customer_name: 'Félag B', kt_greidanda: KT.B }),                                   // merktur greiddur handvirkt
    reikn(7, 93000, { customer_name: 'Félag D', kt_greidanda: KT.D }),                                    // greiddur í banka
    reikn(8, 124000, { tilvisun: '1.0', source: 'landsbankinn_krafnir', status: 'Ógreidd' }),             // spegill af nr. 1
    reikn(9, 55800, { status: 'CANCELLED' }), reikn(10, -55800, { status: 'CREDIT' }),
    reikn(11, 74400, { status: 'DRAFT', gjalddagi: null }),
  ],
  krofur_yfirlit_meta: [{ inv_key: 'payday|5', hidden: true, paid: false }, { inv_key: 'payday|6', hidden: false, paid: true }],
  bok_bankafaerslur: [{ id: 1, felag: 'brunaholf', bokunardagur: '2026-10-20', motadili: 'Félag D', motadili_kt: KT.D, skyring: null, skyring_greidslu: null, tilvisunarnr: null, upphaed: 93000 }],
  bank_transactions: [{ id: 1, kt_counterparty: KT.A, amount: 9000000, trans_date: '2025-02-01', text: 'gömul innborgun', description: null }],   // má ekki dragast frá ógreiddu
  timavera_entries: [{ id: 1, project: 'Gata 1', hours: 10, date: '2026-10-01', employee: 'X' }],
  timavera_hratt: [{ id: 1, verk: 'Gata 1', dagur: '2026-10-01', klst: 10, ut: '2026-10-01T16:00:00Z', horfin: null, sidast_sed: '2026-10-01T17:00:00Z' }],
  customer_worksite_map: [{ worksite_name: 'Gata 1', customer_name: 'Félag A', kt_greidanda: KT.A, retention_pct: 0, confidence: 'auto' }],
  pricing_guide: [{ worksite_name: 'Gata 1', customer_name: 'Félag A', kennitala: KT.A, dagvinna_rate: 10000 }],
};
const OGREITT = 124000 + 62000 + 31000, FJOLDI = 3;

const passar = (gildi, op) => {
  const [, nei, h, v] = /^(not\.)?(\w+)\.(.*)$/.exec(op) || [];
  const s = gildi == null ? null : String(gildi);
  const r = h === 'eq' ? s === v : h === 'neq' ? s !== v : h === 'is' ? (v === 'null' ? s == null : s === v)
    : h === 'in' ? v.slice(1, -1).split(',').map((x) => x.replace(/"/g, '')).includes(s)
      : h === 'ilike' || h === 'like' ? false
        : s != null && ({ gt: (a, b) => a > b, gte: (a, b) => a >= b, lt: (a, b) => a < b, lte: (a, b) => a <= b })[h](isNaN(v) ? s : Number(s), isNaN(v) ? v : Number(v));
  return nei ? !r : r;
};
let BRESTUR = null;   // tafla sem svarar alltaf 500
global.fetch = async (url, opts = {}) => {
  assert.equal(String(opts.method || 'GET').toUpperCase(), 'GET', 'prófið má aðeins lesa');
  const u = new URL(url);
  // Fjármála-yfirlit spyr Kröfu yfirlit á sama vef: raunverulega fallið svarar hér, á sömu gögnum.
  if (u.pathname === '/api/krofu-yfirlit-bru') { const d = await kalla('krofu-yfirlit-bru'); return { ok: true, status: 200, json: async () => d, text: async () => JSON.stringify(d) }; }
  if (BRESTUR && u.pathname.endsWith('/' + BRESTUR)) return { ok: false, status: 500, headers: { get: () => null }, json: async () => ({}), text: async () => 'x' };
  let rows = GOGN[u.pathname.split('/').pop()] || [];
  for (const [k, v] of u.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue;
    if (k === 'or') { const kostir = v.slice(1, -1).split(',').map((x) => [x.slice(0, x.indexOf('.')), x.slice(x.indexOf('.') + 1)]); rows = rows.filter((r) => kostir.some(([d, op]) => passar(r[d], op))); continue; }
    if (rows.length && !rows.some((r) => k in r)) continue;
    rows = rows.filter((r) => passar(r[k], v));
  }
  const h = opts.headers || {}, m = /^(\d+)-(\d+)/.exec(h.Range || h.range || ''), alls = rows.length;
  if (m) rows = rows.slice(+m[1], +m[2] + 1);
  return { ok: true, status: 200, headers: { get: (x) => (x.toLowerCase() === 'content-range' ? `0-${Math.max(0, rows.length - 1)}/${alls}` : null) }, json: async () => rows, text: async () => JSON.stringify(rows) };
};
const kalla = async (fall, q = {}) => {
  const M = require(F + fall + '.js');
  const r = await (M._innra || M.handler)({ httpMethod: 'GET', headers: { host: 'x.invalid' }, queryStringParameters: q });
  assert.equal(r.statusCode, 200, fall + ': ' + r.body);
  return JSON.parse(r.body);
};

test('Skuldunautar: viðmiðið', async () => {
  const d = await kalla('debtors');
  assert.equal(d.totals.outstanding_kr, OGREITT); assert.equal(d.totals.outstanding_n, FJOLDI);
});

for (const ar of ['2025', '2026', '2027', 'combined']) {
  test('Verkstaðir ' + ar + ': sama tala, öll ár, líka reikningur án verkstaðar', async () => {
    const d = await kalla('worksites', { year: ar });
    assert.equal(d.summary.total_unpaid_m_vsk, OGREITT); assert.equal(d.summary.total_unpaid_n, FJOLDI);
    const sest = new Map();
    for (const w of d.worksites) for (const i of w.invoices || []) if (i.ogreitt_m_vsk > 0) sest.set(i.tilvisun, i.ogreitt_m_vsk);
    for (const i of d.an_verkstadar || []) if (i.ogreitt_m_vsk > 0) sest.set(i.tilvisun, i.ogreitt_m_vsk);
    assert.equal([...sest.values()].reduce((a, b) => a + b, 0), OGREITT, 'hver ógreiddur reikningur sést í einhverri línu');
    assert.ok((d.an_verkstadar || []).some((i) => i.tilvisun === '3'), 'reikningur án verkstaðar á eigin línu');
  });
}

for (const ar of ['2025', '2026', '2027']) {
  test('Kröfur & Tekjur ' + ar + ': ógreitt öll ár, líka í ?tolur=1; línurnar leggjast upp í töluna', async () => {
    const d = await kalla('krofur-yfirlit', { year: ar }), t = await kalla('krofur-yfirlit', { year: ar, tolur: '1' });
    assert.equal(d.summary.outstanding, OGREITT); assert.equal(t.summary.outstanding, OGREITT); assert.equal(d.summary.outstanding_count, FJOLDI);
    const linur = d.rows.concat(d.onnur_ar).filter((r) => !r.hidden && !r.excluded && !r.paid);
    assert.equal(linur.reduce((a, r) => a + r.amount, 0), OGREITT);
  });
}

test('Hreyfingar: sama tala; faldi reikningurinn sést en telst ekki', async () => {
  const d = await kalla('hreyfingar');
  assert.equal(d.totals.ogreitt, OGREITT); assert.equal(d.totals.ogreitt_n, FJOLDI);
  assert.match(JSON.stringify(d), /"via":"falid"/);
  const falid = d.customers.flatMap((c) => c.movements.filter((m) => m.via === 'falid').map((m) => [c, -m.delta]));
  const greitt = d.customers.flatMap((c) => c.movements).filter((m) => m.kind === 'greidsla' && m.via !== 'falid').reduce((a, m) => a - m.delta, 0);
  assert.equal(d.totals.paid, greitt, 'falinn reikningur er ekki greiðsla');
  assert.equal(d.totals.falid_kr, falid.reduce((a, [, kr]) => a + kr, 0)); assert.equal(d.totals.falid_n, falid.length); assert.ok(falid.length > 0);
});

// Viðskiptavinir og Kröfu yfirlit sýna reikning sem bankinn segir greiddan ÁFRAM sem ógreiddan þar til starfsmaður staðfestir hann
// (Kröfu yfirlit merkir hann likely_paid). Það er eini leyfði munurinn: BANKI hér, 0 kr í lifandi gögnum 24.12.2026.
const BANKI = 93000;
test('Viðskiptavinir (listinn): sama tala að viðbættum þeim sem bankinn segir greiddan en enginn hefur staðfest', async () => {
  const d = await kalla('verkkaupar');
  assert.equal(d.rows.reduce((a, r) => a + r.ogreitt, 0), OGREITT + BANKI);
});

for (const ar of ['2025', '2026', '2027']) {
  test('verkkaupar.html (?lifandi=1) ' + ar + ': sama tala, línurnar leggjast upp í hana, greitt og falið ekki talið', async () => {
    const d = await kalla('verkkaupar', { lifandi: '1', ar });
    assert.deepEqual(d.ogreitt, { n: FJOLDI, kr: OGREITT });
    const linur = d.greidendur.flatMap((g) => g.reikningar);
    assert.equal(linur.filter((r) => r.stada === 'ogreitt').reduce((a, r) => a + r.upphaed, 0), OGREITT);
    if (ar === '2026') assert.deepEqual(Object.fromEntries(linur.map((r) => [r.tilvisun, r.stada])), { 1: 'ogreitt', 2: 'ogreitt', 3: 'ogreitt', 4: 'greitt', 5: 'falid', 6: 'merkt', 7: 'banki' });
  });
  test('Gangurinn ' + ar + ': ógreitt óháð ári', async () => {
    const d = await kalla('verkkaupar', { timavera_orukkad: '1', ar });
    assert.equal(d.peningar.ogreitt_alls, OGREITT);
  });
}

test('Kröfu yfirlit: þrep 1 er sama tala, og bankagreiddi reikningurinn er merktur likely_paid', async () => {
  const d = await kalla('krofu-yfirlit-bru');
  const linur = d.tier1.debtors.flatMap((g) => g.invoices).filter((r) => !r.hidden);
  assert.equal(linur.filter((r) => !r.likely_paid).reduce((a, r) => a + r.amount, 0), OGREITT);
  assert.deepEqual(linur.filter((r) => r.likely_paid).map((r) => [r.tilvisun, r.amount]), [['7', BANKI]]);
});

test('Fjármála-yfirlit: ógreitt Brunahólfs er sama tala; greitt í banka, spegill og falið telst ekki', async () => {
  const d = await kalla('fjarmal-yfirlit');
  assert.equal(d.bru_payday_ogreitt ? d.bru_payday_ogreitt.kr : d.leidinni.bh.ogreitt, OGREITT);
});

test('bregðist tafla að baki Kröfu yfirliti segir það frá í brast, og Fjármála-yfirlit sýnir enga tölu', async () => {
  const F1 = require(F + 'fjarmal-yfirlit.js'), warn = console.warn; console.warn = () => {};
  try {
    for (const t of ['invoice_drafts', 'krofur_yfirlit_meta', 'bank_transactions', 'bok_bankafaerslur', 'customer_worksite_map', 'pricing_guide']) {
      BRESTUR = t;
      assert.deepEqual((await kalla('krofu-yfirlit-bru')).brast, [t]);
      const r = await F1._innra({ httpMethod: 'GET', headers: { host: 'x.invalid' }, queryStringParameters: {} });
      assert.equal(r.statusCode, 503, t + ': ' + r.body.slice(0, 120));
    }
  } finally { BRESTUR = null; console.warn = warn; }
  assert.deepEqual((await kalla('krofu-yfirlit-bru')).brast, []);
});
