// Próf: Heklureits-drög telja sjálf úr Ajour (_gata-magn.js, _gata-drog.js, gata-uppgjor ?drog=1), 04.12.2026.
// Stub-fetch hermir PostgREST — ekkert fer í lifandi grunn.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../netlify/functions/_gata-magn.js');
const D = require('../netlify/functions/_gata-drog.js');
const U = require('../netlify/functions/gata-uppgjor.js');

const NU = new Date('2026-12-04T10:00:00Z');
const VERD = [[32, 59, 3600], [60, 109, 5500], [110, 159, 8000], [210, 259, 13000], [310, 359, 18000], [360, 409, 20500], [660, 709, 35500], [760, 809, 40500], [1060, 1109, 55500]];
const rates = VERD.map(([a, b, v]) => ({ scope: 'heklureitur', size_min_mm: a, size_max_mm: b, size_label: `${a}-${b} mm`, rate_an_vsk: v, notes: `Brunalokanir á stærðum Ø${a}-${b}`, category: 'hole' }));
const gat = (a, b, stakar, man, status = 'Done') => Array.from({ length: stakar }, () => ({ project_name: 'Heklu reitur', category_group: `Gat Ø ${String(a).padStart(3, '0')}-${String(b).padStart(3, '0')}`, execution_date: `${man}-12`, registration_status: status }));
const lina = (a, b, qty, ajour = qty) => { const v = VERD.find((x) => x[0] === a)[2]; return { gat: true, label: 'x', size_label: `${a}-${b} mm`, size_min_mm: a, size_max_mm: b, price: v, qty, total: qty * v, ajour }; };
const drag = (id, work_month, materials, o = {}) => {
  const s = G.summa(materials, o.stadfesting || 0);
  return Object.assign({ id, worksite_name: 'Heklu reitur', work_month, source: 'ajour', status: 'draft', payday_invoice_id: null, merged_into: null, merged_from: null, notes: null,
    customer_name: 'Verkkaupi ehf.', kennitala: '000000-0000', heimilisfang: null, netfang: null, hours_dagvinna: 0, hours_eftirvinna: 0, akstur_km: 0, akstur_ferdir: 0, akstur_gjald: 0,
    smahlutagjald: 0, discount_pct: 0, stadfesting: 0, materials_jsonb: materials, total_m_vsk: s.total, fixed_total: s.total, updated_at: '2026-11-16T12:20:44.588+00:00' }, o);
};
// Tilbúin gögn: drög vistuð um miðjan mánuð (12 göt) og mánuðurinn í Ajour í lok hans (21 klárað + 2 ókláruð).
const novDrog = () => drag(349, '2026-11', [lina(32, 59, 2), lina(60, 109, 5), lina(110, 159, 1), lina(210, 259, 1), lina(310, 359, 3)]);
const novGot = () => [...gat(32, 59, 3, '2026-11'), ...gat(60, 109, 5, '2026-11'), ...gat(110, 159, 1, '2026-11'), ...gat(210, 259, 2, '2026-11'), ...gat(310, 359, 7, '2026-11'),
  ...gat(360, 409, 1, '2026-11'), ...gat(660, 709, 2, '2026-11'), ...gat(60, 109, 2, '2026-11', 'Published')];

function stub(h) {
  const kall = [];
  let nyttId = 900;
  const svar = (data) => ({ ok: true, status: 200, json: async () => data, text: async () => (data == null ? '' : JSON.stringify(data)) });
  global.fetch = async (url, o = {}) => {
    const method = o.method || 'GET', body = o.body ? JSON.parse(o.body) : null;
    const u = new URL(String(url));
    const tafla = decodeURIComponent(u.pathname.replace('/rest/v1/', ''));
    const q = u.searchParams;
    const eq = (k) => (q.get(k) || '').replace(/^eq\./, '');
    kall.push({ tafla, method, url: String(url), body });
    if (tafla === 'app_kv' && method === 'POST') { h.kv[body.key] = body.value; return svar(null); }
    if (tafla === 'app_kv') { const k = eq('key'); return svar(h.kv[k] ? [{ value: h.kv[k] }] : []); }
    if (tafla === 'invoice_drafts' && method === 'PATCH') {
      const d = h.drafts.find((x) => String(x.id) === eq('id'));
      if (!d || d.status !== eq('status') || d.updated_at !== eq('updated_at')) return svar([]);
      Object.assign(d, body); return svar([d]);
    }
    if (tafla === 'invoice_drafts' && method === 'POST') { const d = Object.assign({ id: ++nyttId, payday_invoice_id: null }, body); h.drafts.push(d); return svar([d]); }
    if (tafla === 'invoice_drafts') {
      let r = h.drafts;
      if (q.get('work_month')) r = r.filter((d) => d.work_month === eq('work_month'));
      return svar(r.map((d) => ({ ...d })));
    }
    if (tafla === 'invoices') return svar(h.invoices || []);
    if (tafla === 'customer_worksite_map') return svar([]);
    if (tafla === 'pricing_guide') return svar([]);
    if (tafla === 'krofur_yfirlit_meta') return svar(h.meta.filter((m) => (q.get('inv_key') || '').includes(m.inv_key)));
    if (tafla === 'hole_size_rates') return svar(q.get('category') === 'eq.hole' ? rates : []);
    if (tafla === 'skr_hub_skraningar') {
      if (q.get('select') !== 'category_group,execution_date,registration_status') return svar([]);
      const [fra] = q.getAll('execution_date').filter((x) => x.startsWith('gte.')).map((x) => x.slice(4));
      const [til] = q.getAll('execution_date').filter((x) => x.startsWith('lt.')).map((x) => x.slice(3));
      return svar(h.ajour.filter((r) => r.execution_date >= fra && r.execution_date < til));
    }
    throw new Error('óþekkt slóð ' + method + ' ' + tafla);
  };
  return kall;
}
const heimur = (o = {}) => Object.assign({ drafts: [novDrog(), drag(343, '2026-10', [lina(32, 59, 9)], { status: 'invoiced' })], ajour: [...novGot(), ...gat(60, 109, 4, '2026-12')], meta: [], kv: {} }, o);
const skrif = (kall) => kall.filter((k) => k.method !== 'GET');

test('magn: óhreyfð lína fylgir Ajour, handvirk leiðrétting helst', () => {
  assert.equal(G.magn(6, 6, 13), 13);   // óhreyft → Ajour
  assert.equal(G.magn(6, 6, 4), 4);     // líka niður
  assert.equal(G.magn(8, 5, 5), 8);     // 3 bætt við í höndunum (fyrri mánuður)
  assert.equal(G.magn(8, 5, 7), 10);    // ný göt mánaðarins bætast ofan á — viðbótin étst ekki upp
  assert.equal(G.magn(6, 4, 6, 2, 0), 6);  // viðbótin voru tvö ókláruð sem kláruðust: ekki tvítalið
  assert.equal(G.magn(7, 4, 5, 2, 1), 7);  // annað þeirra klárað
  assert.equal(G.magn(2, 3, 5), 4);     // einu sleppt viljandi: áfram sleppt
  assert.equal(G.magn(0, 3, 3), 0);
  assert.equal(G.magn(3, null, 2), 3);
});

test('frosid: send, reikningsfærð, aðrir liðir, fast verð og 🔒 eru ekki talin upp', () => {
  assert.equal(G.frosid(novDrog(), undefined), null);
  assert.equal(G.frosid(novDrog(), { sent: true }), 'sent í bókun');
  assert.equal(G.frosid(novDrog(), { done: true }), 'krafa send');
  assert.equal(G.frosid(novDrog(), { hidden: true }), 'falið í Kröfu yfirliti');
  assert.equal(G.frosid({ ...novDrog(), status: 'invoiced' }), 'staða: invoiced');
  assert.equal(G.frosid({ ...novDrog(), payday_invoice_id: 5 }), 'reikningur í Payday');
  assert.equal(G.frosid({ ...novDrog(), akstur_gjald: 4000 }), 'drögin bera aðra liði en göt');
  assert.equal(G.frosid({ ...novDrog(), fixed_total: 200000 }), 'fast verð sett í höndunum');
  assert.equal(G.frosid({ ...novDrog(), notes: '🔒 samið' }), '🔒 í athugasemd');
});

test('dry: nóvember 12 → 21 göt, desember yrði stofnaður, ekkert skrifað', async () => {
  const kall = stub(heimur());
  const ut = await D.keyraGata({ dry: true, now: NU });
  assert.equal(ut.villur, 0, JSON.stringify(ut.linur));
  assert.deepEqual(skrif(kall), []);
  const nov = ut.linur.find((l) => l.m === '2026-11');
  assert.equal(nov.got_adur, 12); assert.equal(nov.got, 21); assert.equal(nov.total_adur, 136028); assert.equal(nov.total, 359352);
  const des = ut.linur.find((l) => l.m === '2026-12');
  assert.equal(des.stofnad, true); assert.equal(des.got, 4); assert.equal(des.total, 27280);
});

test('keyrsla: uppfærir skilyrt, stofnar með minni á undan, önnur keyrsla breytir engu, eytt drag lifnar ekki', async () => {
  const h = heimur();
  const kall = stub(h);
  const ut = await D.keyraGata({ now: NU });
  assert.equal(ut.villur, 0, JSON.stringify(ut.linur));
  assert.equal(ut.uppfaerd, 1); assert.equal(ut.stofnud, 1);
  const nov = h.drafts.find((d) => d.id === 349);
  assert.equal(nov.total_m_vsk, 359352); assert.equal(nov.fixed_total, 359352); assert.equal(nov.net_an_vsk, 289800);
  assert.equal(G.summa(nov.materials_jsonb, 0).got, 21);
  assert.equal(h.drafts.find((d) => d.id === 343).total_m_vsk, G.summa([lina(32, 59, 9)], 0).total, 'reikningsfærð drög ósnert');
  const s = skrif(kall);
  const iMinni = s.findIndex((k) => k.tafla === 'app_kv'), iNy = s.findIndex((k) => k.tafla === 'invoice_drafts' && k.method === 'POST');
  assert.ok(iMinni >= 0 && iNy > iMinni);
  assert.match(s.find((k) => k.method === 'PATCH').url, /updated_at=eq\./);

  const k2 = stub(h);
  const ut2 = await D.keyraGata({ now: NU });
  assert.equal(ut2.uppfaerd, 0); assert.equal(ut2.stofnud, 0); assert.equal(ut2.obreytt, 2);
  assert.deepEqual(skrif(k2), []);

  h.drafts = h.drafts.filter((d) => d.work_month !== '2026-12');
  stub(h);
  const ut3 = await D.keyraGata({ now: NU });
  assert.equal(ut3.stofnud, 0);
});

test('staðfesting helst, sent í bókun er ósnert, tómt Ajour núllar ekki', async () => {
  const med = drag(349, '2026-11', novDrog().materials_jsonb, { stadfesting: 20000 });
  const h = heimur({ drafts: [med], kv: { gata_drog_stofnud: ['Heklu reitur|2026-12'] } });
  stub(h);
  await D.keyraGata({ now: NU });
  assert.equal(h.drafts[0].total_m_vsk, 384152);

  const h2 = heimur({ meta: [{ inv_key: 'draftinv|Heklu reitur|2026-11', sent: true }], kv: { gata_drog_stofnud: ['Heklu reitur|2026-12'] } });
  const k2 = stub(h2);
  const ut2 = await D.keyraGata({ now: NU });
  assert.equal(ut2.linur.find((l) => l.m === '2026-11').sleppt, 'sent í bókun');
  assert.deepEqual(skrif(k2), []);

  const h3 = heimur({ ajour: [], kv: {} });
  const k3 = stub(h3);
  const ut3 = await D.keyraGata({ now: NU });
  assert.equal(ut3.villur, 1);
  assert.deepEqual(skrif(k3), []);
});

test('handvirk viðbót lifir keyrslur; ókláruð göt sem klárast tvítelja ekki', async () => {
  // 3 bætt við Ø32-59 (engin ókláruð) og 2 við Ø60-109 (þar sem 2 eru ókláruð)
  const d = drag(349, '2026-11', [Object.assign(lina(32, 59, 6, 3), { opin: 0 }), Object.assign(lina(60, 109, 7, 5), { opin: 2 })]);
  const h = heimur({ drafts: [d], kv: { gata_drog_stofnud: ['Heklu reitur|2026-12'] } });
  stub(h);
  await D.keyraGata({ now: NU });
  const magnA = (x) => Object.fromEntries(h.drafts[0].materials_jsonb.map((m) => [m.size_min_mm, m.qty]))[x];
  assert.equal(magnA(32), 6); assert.equal(magnA(60), 7);
  h.ajour = h.ajour.map((r) => (r.execution_date.startsWith('2026-11') ? { ...r, registration_status: 'Done' } : r)).concat(gat(32, 59, 1, '2026-11'));
  stub(h);
  await D.keyraGata({ now: NU });
  assert.equal(magnA(32), 7); assert.equal(magnA(60), 7);
});

test('flutt göt haldast þótt ókláruð göt mánaðarins klárist', async () => {
  // 2 flutt á Ø60-109 þar sem 2 göt mánaðarins eru enn ókláruð
  const d = drag(349, '2026-11', [Object.assign(lina(60, 109, 7, 5), { opin: 2, flutt: 2 })]);
  const h = heimur({ drafts: [d], kv: { gata_drog_stofnud: ['Heklu reitur|2026-12'] } });
  stub(h);
  await D.keyraGata({ now: NU });
  const l = () => h.drafts[0].materials_jsonb.find((m) => m.size_min_mm === 60);
  assert.equal(l().qty, 7); assert.equal(l().flutt, 2);
  h.ajour = h.ajour.map((r) => (r.execution_date.startsWith('2026-11') ? { ...r, registration_status: 'Done' } : r));
  stub(h);
  await D.keyraGata({ now: NU });
  assert.equal(l().ajour, 7); assert.equal(l().qty, 9); assert.equal(l().flutt, 2);
  // lækkun í höndunum minnkar flutta fjöldann, aldrei fleiri flutt en viðbótin sjálf
  const s = G.sameina(drag(1, '2026-11', [Object.assign(lina(60, 109, 8, 7), { opin: 0, flutt: 2 })]), { all_rates: rates, holes: [{ size_min_mm: 60, size_max_mm: 109, stakar: 7 }] });
  assert.equal(s.linur[0].qty, 8); assert.equal(s.linur[0].flutt, 1);
});

test('gata-uppgjor ?drog=1: sama tala og starfið; send drög merkt fest', async () => {
  stub(heimur());
  const q = { worksite: 'Heklu reitur', month: '2026-11', klarad: '1', drog: '1' };
  const j = JSON.parse((await U._innra({ httpMethod: 'GET', queryStringParameters: q })).body);
  assert.equal(j.drag.id, 349); assert.equal(j.drag.frosid, null); assert.equal(j.drag.breytt, true); assert.equal(j.drag.got_adur, 12); assert.equal(j.drag.got, 21); assert.equal(j.drag.total, 359352);
  stub(heimur({ meta: [{ inv_key: 'draftinv|Heklu reitur|2026-11', sent: true }] }));
  const j2 = JSON.parse((await U._innra({ httpMethod: 'GET', queryStringParameters: q })).body);
  assert.equal(j2.drag.frosid, 'sent í bókun'); assert.equal(j2.drag.linur, undefined);
});
