// Pörun drögum „Sent í bókun" ↔ Payday (16.12.2026): örugg parast sjálf, óvíst verður tillaga, allt má rjúfa; greiddar
// kröfur ársins sjást. Gervigögn (kt, nöfn og upphæðir tilbúnar), netið allt hermt — ekkert fer í lifandi grunn.
// Keyrsla: node --test test/krofu-porun.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
process.env.HUB_VORD_FRESTUR_MS = '300';
delete process.env.HUB_VORD_STIG;
delete process.env.URL;

// ── örlítil eftirlíking af PostgREST ─────────────────────────────────────────────────────────────────────────────
let DB = {}, SKRIF = [];
const svar = (j) => ({ ok: true, status: 200, headers: new Headers(), json: async () => j, text: async () => JSON.stringify(j) });
globalThis.fetch = async (input, init = {}) => {
  const u = new URL(String(input));
  const tafla = u.pathname.replace('/rest/v1/', ''), method = init.method || 'GET';
  const passar = (r) => [...u.searchParams].every(([k, v]) => {
    if (v.startsWith('eq.')) return String(r[k]) === v.slice(3);
    if (v === 'is.null') return r[k] == null;
    return true;
  });
  if (method === 'GET') return svar((DB[tafla] || []).filter(passar).map((r) => ({ ...r })));
  SKRIF.push({ tafla, method, leit: u.search, body: init.body ? JSON.parse(init.body) : null });
  if (tafla === 'rpc/ky_wf_merge') {
    const { p_inv_key, p_patch } = JSON.parse(init.body);
    let m = DB.krofur_yfirlit_meta.find((x) => x.inv_key === p_inv_key);
    if (!m) DB.krofur_yfirlit_meta.push(m = { inv_key: p_inv_key });
    const wf = { ...(m.wf_state || {}) };
    for (const [k, v] of Object.entries(p_patch)) { if (v === null) delete wf[k]; else wf[k] = v; }
    m.wf_state = wf;
    return svar(wf);
  }
  if (tafla === 'invoice_drafts' && method === 'PATCH') {
    const hit = DB.invoice_drafts.filter(passar);
    for (const r of hit) Object.assign(r, JSON.parse(init.body));
    return svar(hit);
  }
  return svar([]);
};

const K = require('../netlify/functions/_krofu-flokkun.js');
const bru = require('../netlify/functions/krofu-yfirlit-bru.js');

const KT = '0101012220', ANNAR = '0202023330', NM = 'Prufufélag ehf.';
const pd = (id, nr, st, kr, ut, gj, extra) => Object.assign({ id, tilvisun: nr, source: 'payday', status: st, kt_greidanda: KT, customer_name: NM, upphaed_total: kr, utgafudagur: ut, gjalddagi: gj, greidsla_date: null }, extra || {});
const drog = (id, verk, man, kr, extra) => Object.assign({ id, worksite_name: verk, work_month: man, total_m_vsk: kr, customer_name: NM, kennitala: KT, status: 'draft', payday_invoice_id: null, merged_into: null, tilvisun: null }, extra || {});
const sent = (d, dags, extra) => Object.assign({ inv_key: K.draftKey(d), sent: true, sent_at: dags + 'T10:00:00Z', done: false, hidden: false, paid: false, wf_state: null }, extra || {});
const meta = (...m) => new Map(m.map((x) => [x.inv_key, x]));
const leysa = () => null;
const tengja = (drafts, invoices, metaBy) => K.sjalfvirkTenging({ drafts, invoices, resolvePayer: leysa, metaBy });
const tillogur = (drafts, invoices, metaBy) => {
  const tenging = tengja(drafts, invoices, metaBy);
  return K.porunTillogur({ drafts, invoices, resolvePayer: leysa, metaBy, tenging });
};

// ── sjálfvirk pörun: aðeins ótvírætt ─────────────────────────────────────────────────────────────────────────────
test('einn reikningur, sama greiðanda og upphæð, dagsettur aftur í mánaðarlok → parast', () => {
  const d = drog(1, 'Verk A', '2026-10', 500000);
  const t = tengja([d], [pd(10, '100', 'SENT', 500000, '2026-10-31', '2026-11-05')], meta(sent(d, '2026-11-09')));
  assert.equal(t.get(K.draftKey(d)).tilvisun, '100');
});

test('tveir reikningar koma til greina → ekkert parast, báðir verða tillögur', () => {
  const d = drog(1, 'Verk A', '2026-10', 500000);
  const inv = [pd(10, '100', 'SENT', 500000, '2026-10-20', '2026-11-05'), pd(11, '101', 'SENT', 500000, '2026-10-31', '2026-11-15')];
  const m = meta(sent(d, '2026-11-09'));
  assert.equal(tengja([d], inv, m).size, 0);
  const c = tillogur([d], inv, m).get(K.draftKey(d));
  assert.deepEqual(c.map((x) => [x.tegund, x.tilvisun]), [['sama', '100'], ['sama', '101']]);
});

test('reikningur gefinn út fyrir vinnumánuðinn parast ekki (fastur mánaðarreikningur fyrri mánaðar)', () => {
  const d = drog(1, 'Verk A', '2026-10', 500000);
  const inv = [pd(10, '100', 'PAID', 500000, '2026-09-30', '2026-10-15')];
  assert.equal(tengja([d], inv, meta(sent(d, '2026-10-12'))).size, 0);
  assert.equal(tengja([d], inv, meta()).size, 0, 'líka á ósendu dragi');
});

test('ósent eldra drag hirðir ekki reikning sem var beðið um fyrir sent drag', () => {
  const eldra = drog(1, 'Verk A', '2026-09', 500000), sentD = drog(2, 'Verk B', '2026-10', 500000);
  const inv = [pd(10, '100', 'SENT', 500000, '2026-10-31', '2026-11-05')];
  const t = tengja([eldra, sentD], inv, meta(sent(sentD, '2026-11-09')));
  assert.equal(t.has(K.draftKey(sentD)), true);
  assert.equal(t.has(K.draftKey(eldra)), false);
});

test('tvö send drög og einn reikningur → hvorugt parast', () => {
  const a = drog(1, 'Verk A', '2026-10', 500000), b = drog(2, 'Verk B', '2026-10', 500000);
  assert.equal(tengja([a, b], [pd(10, '100', 'SENT', 500000, '2026-10-31', '2026-11-05')], meta(sent(a, '2026-11-09'), sent(b, '2026-11-09'))).size, 0);
});

test('tvö send drög með sömu upphæð fá sitt hvorn þegar aðeins ein skipting gengur upp', () => {
  const sep = drog(1, 'Verk A', '2026-09', 500000), okt = drog(2, 'Verk A', '2026-10', 500000);
  const inv = [pd(10, '100', 'SENT', 500000, '2026-09-30', '2026-10-15'), pd(11, '101', 'SENT', 500000, '2026-10-31', '2026-11-15')];
  const t = tengja([sep, okt], inv, meta(sent(sep, '2026-10-12'), sent(okt, '2026-11-09')));
  assert.equal(t.get(K.draftKey(sep)).tilvisun, '100');
  assert.equal(t.get(K.draftKey(okt)).tilvisun, '101');
});

test('reikningsfærð drög án payday-id halda sínum reikningi frá næsta mánuði', () => {
  const eldri = drog(1, 'Verk A', '2026-09', 500000, { status: 'invoiced' }), nytt = drog(2, 'Verk A', '2026-10', 500000);
  const inv = [pd(10, '100', 'PAID', 500000, '2026-10-05', '2026-10-19')];   // septemberreikningur gefinn út í október
  assert.equal(tengja([eldri, nytt], inv, meta(sent(nytt, '2026-10-12'))).size, 0);
});

test('gjalddagi löngu fyrir sendingu → tillaga, ekki sjálfvirkt', () => {
  const d = drog(1, 'Verk A', '2026-09', 500000);
  const inv = [pd(10, '100', 'SENT', 500000, '2026-09-30', '2026-09-30')];
  const m = meta(sent(d, '2026-11-09'));
  assert.equal(tengja([d], inv, m).size, 0);
  assert.equal(tillogur([d], inv, m).get(K.draftKey(d))[0].tegund, 'sama');
});

test('lítill munur (≤0,1 %, mest 1.000 kr) parast á sent drag ef kosturinn er einn — annars ekki', () => {
  const d = drog(1, 'Verk A', '2026-10', 500000);
  const inv = [pd(10, '100', 'SENT', 500400, '2026-10-31', '2026-11-05')];
  const hit = tengja([d], inv, meta(sent(d, '2026-11-09'))).get(K.draftKey(d));
  assert.equal(hit.tilvisun, '100');
  assert.equal(hit.naerri, 400);
  assert.equal(tengja([d], inv, meta()).size, 0, 'ósent drag: upp á krónu eins og áður');
  const tveir = inv.concat([pd(11, '101', 'SENT', 499700, '2026-10-31', '2026-11-05')]);
  assert.equal(tengja([d], tveir, meta(sent(d, '2026-11-09'))).size, 0);
  assert.equal(tengja([d], [pd(12, '102', 'SENT', 500600, '2026-10-31', '2026-11-05')], meta(sent(d, '2026-11-09'))).size, 0, 'yfir 0,1 %');
});

test('aftengdur reikningur (porun_hafnad) parast ekki aftur en býðst sem tillaga', () => {
  const d = drog(1, 'Verk A', '2026-10', 500000);
  const inv = [pd(10, '100', 'SENT', 500000, '2026-10-31', '2026-11-05')];
  const m = meta(sent(d, '2026-11-09', { wf_state: { porun_hafnad: [10] } }));
  assert.equal(tengja([d], inv, m).size, 0);
  assert.equal(tillogur([d], inv, m).get(K.draftKey(d))[0].invoice_id, 10);
});

// ── tillögur ─────────────────────────────────────────────────────────────────────────────────────────────────────
test('tveir mánuðir á einum reikningi → „samanlagt" á báðum, ekkert sjálfvirkt', () => {
  const a = drog(1, 'Verk A', '2026-10', 500000), b = drog(2, 'Verk A', '2026-11', 120000);
  const inv = [pd(10, '100', 'SENT', 620000, '2026-11-30', '2026-12-05')];
  const m = meta(sent(a, '2026-12-01'), sent(b, '2026-12-01'));
  assert.equal(tengja([a, b], inv, m).size, 0);
  const c = tillogur([a, b], inv, m);
  assert.equal(c.get(K.draftKey(a))[0].tegund, 'samanlagt');
  assert.deepEqual(c.get(K.draftKey(a))[0].med.map((x) => x.draft), [K.draftKey(b)]);
  assert.equal(c.get(K.draftKey(a)).length, 1, 'sami reikningur ekki líka boðinn stakur');
  assert.equal(c.get(K.draftKey(b))[0].tilvisun, '100');
});

test('önnur upphæð og annar greiðandi → tillögur; ótengt drag fær enga', () => {
  const d = drog(1, 'Verk A', '2026-10', 500000);
  const inv = [pd(10, '100', 'SENT', 620000, '2026-10-31', '2026-11-05'), pd(11, '101', 'SENT', 500000, '2026-10-31', '2026-11-05', { kt_greidanda: ANNAR, customer_name: 'Annað ehf.' }),
    pd(12, '102', 'SENT', 4000000, '2026-10-31', '2026-11-05')];
  const m = meta(sent(d, '2026-11-09'));
  assert.equal(tengja([d], inv, m).size, 0);
  assert.deepEqual(tillogur([d], inv, m).get(K.draftKey(d)).map((x) => [x.tegund, x.tilvisun, x.munur]), [['upphaed', '100', 120000], ['annar_greidandi', '101', 0]]);
  assert.equal(tillogur([d], inv, meta()).size, 0, 'ekki sent í bókun → engin tillaga');
});

test('reikningurinn er enn drög í Payday → upplýsing, og upphæðin telst ekki tvisvar', () => {
  const d = drog(1, 'Verk A', '2026-10', 500000);
  const inv = [pd(10, 'PD-x', 'DRAFT', 500000, '2026-10-31', '2026-11-05')];
  const m = meta(sent(d, '2026-11-09'));
  assert.equal(tengja([d], inv, m).size, 0);
  assert.equal(tillogur([d], inv, m).get(K.draftKey(d))[0].tegund, 'payday_drog');
  const tvi = K.tvitekinPaydayDrog({ invoices: inv, metaBy: m, drafts: [d], resolvePayer: leysa, tenging: new Map() });
  assert.equal(tvi.has('payday|PD-x'), true);
});

// ── endapunkturinn ───────────────────────────────────────────────────────────────────────────────────────────────
const ar = new Date().getFullYear();
function setja() {
  SKRIF = [];
  DB = {
    invoices: [
      pd(10, '100', 'SENT', 620000, `${ar}-10-31`, `${ar}-11-05`),
      pd(11, '101', 'SENT', 300000, `${ar}-10-31`, `${ar}-11-05`),
      pd(20, '90', 'PAID', 111000, `${ar}-03-01`, `${ar}-03-10`, { greidsla_date: `${ar}-04-02` }),
      pd(21, '91', 'PAID', 222000, `${ar}-03-01`, `${ar}-03-10`, { greidsla_date: `${ar}-04-03` }),
      pd(22, '80', 'PAID', 999000, `${ar - 1}-03-01`, `${ar - 1}-03-10`, { greidsla_date: `${ar - 1}-04-02` }),
      pd(30, '110', 'DRAFT', 50000, `${ar}-10-31`, `${ar}-11-05`),
    ],
    invoice_drafts: [drog(1, 'Verk A', `${ar}-10`, 500000), drog(2, 'Verk B', `${ar}-10`, 300000), drog(3, 'Verk C', `${ar}-10`, 77000, { status: 'invoiced', payday_invoice_id: 99 })],
    krofur_yfirlit_meta: [], customer_worksite_map: [], pricing_guide: [], bank_transactions: [], bok_bankafaerslur: [], timavera_entries: [],
  };
  DB.krofur_yfirlit_meta.push(sent(DB.invoice_drafts[0], `${ar}-11-09`), sent(DB.invoice_drafts[1], `${ar}-11-09`), { inv_key: 'payday|91', hidden: true });
}
const lesa = async () => JSON.parse((await bru._innra({ httpMethod: 'GET', queryStringParameters: {}, headers: {} })).body);
const senda = async (body) => { const r = await bru._innra({ httpMethod: 'POST', headers: {}, body: JSON.stringify(body) }); return { s: r.statusCode, j: JSON.parse(r.body) }; };
const radir = (t) => t.debtors.flatMap((g) => g.invoices);
const A = `draftinv|Verk A|${ar}-10`, B = `draftinv|Verk B|${ar}-10`, C = `draftinv|Verk C|${ar}-10`;

test('GET: greiddar kröfur ársins með samtölu (faldar ekki taldar), tillögur á dragi sem bíður, paraðar listaðar', async () => {
  setja();
  const j = await lesa();
  assert.equal(j.greitt.ar, String(ar));
  assert.equal(j.greitt.n, 1);
  assert.equal(j.greitt.kr, 111000);
  assert.deepEqual(j.greitt.rows.map((r) => [r.tilvisun, r.hidden]), [['91', true], ['90', false]]);
  assert.equal(radir(j.tier1).find((r) => r.inv_key === A).tillogur[0].tilvisun, '100');
  assert.deepEqual(j.poranir.map((p) => [p.draft, p.tilvisun, p.via]), [[B, '101', 'sjalfvirkt']]);
  assert.equal(SKRIF.length, 0, 'lestur skrifar ekkert');
});

test('POST para → tengt og skráð; aftengja → eins og áður og parast ekki aftur', async () => {
  setja();
  const p = await senda({ action: 'para', drafts: [A], invoice_id: 10, by: 'Prufa' });
  assert.equal(p.s, 200);
  assert.equal(DB.invoice_drafts[0].payday_invoice_id, 10);
  assert.equal(DB.invoice_drafts[0].status, 'draft', 'staðan helst');
  assert.match(SKRIF.find((x) => x.method === 'PATCH').leit, /payday_invoice_id=is\.null/);
  assert.deepEqual([...new Set(SKRIF.map((x) => x.tafla))].sort(), ['invoice_drafts', 'rpc/ky_wf_merge']);
  let j = await lesa();
  assert.equal(radir(j.tier1).some((r) => r.inv_key === A), false);
  assert.equal(j.poranir.find((x) => x.draft === A).via, 'handvirkt');

  const a = await senda({ action: 'aftengja', drafts: [A], invoice_id: 10 });
  assert.equal(a.s, 200);
  assert.equal(DB.invoice_drafts[0].payday_invoice_id, null);
  j = await lesa();
  assert.equal(radir(j.tier1).find((r) => r.inv_key === A).tillogur[0].invoice_id, 10);
});

test('POST aftengja á sjálfvirkri pörun: ekkert skrifað í drögin, reikningurinn parast ekki aftur', async () => {
  setja();
  assert.equal((await senda({ action: 'aftengja', drafts: [B], invoice_id: 11 })).s, 200);
  assert.equal(SKRIF.some((x) => x.tafla === 'invoice_drafts'), false);
  const j = await lesa();
  assert.equal(j.poranir.some((x) => x.draft === B), false);
  assert.equal(radir(j.tier1).find((r) => r.inv_key === B).tillogur[0].tilvisun, '101');
});

test('POST neitar og skrifar ekkert: drög-reikningur, reikningur annarra draga, tenging sem var gerð annars staðar', async () => {
  setja();
  assert.equal((await senda({ action: 'para', drafts: [A], invoice_id: 30 })).s, 409);
  DB.invoice_drafts[2].payday_invoice_id = 10;
  assert.equal((await senda({ action: 'para', drafts: [A], invoice_id: 10 })).s, 409);
  assert.equal((await senda({ action: 'aftengja', drafts: [C], invoice_id: 10 })).s, 409);
  assert.equal((await senda({ action: 'para', drafts: [C], invoice_id: 11 })).s, 409);
  assert.equal((await senda({ action: 'eyda', drafts: [A], invoice_id: 10 })).s, 400);
  assert.equal(SKRIF.length, 0);
});

test('POST án innskráningar kemst ekki í gegnum hliðið', async () => {
  setja();
  const r = await bru.handler({ httpMethod: 'POST', headers: {}, queryStringParameters: {}, body: JSON.stringify({ action: 'para', drafts: [A], invoice_id: 10 }) });
  assert.notEqual(r.statusCode, 200);
  assert.equal(SKRIF.filter((x) => x.tafla !== 'agent_logs').length, 0);
});
