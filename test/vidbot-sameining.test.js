// Próf: viðbótartímar samreiknings (16.12.2026) — js/vidbot-regla.js + /api/invoice-drafts (sameina_vidbot).
// Stub-fetch hermir PostgREST í minni; ekkert fer í lifandi grunn. Öll nöfn og tölur eru tilbúnar.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const VB = require('../js/vidbot-regla.js');
const ID = require('../netlify/functions/invoice-drafts.js');
const D = require('../netlify/functions/drog-timar.js');

const WS = 'Verk A';
const stimpill = '2026-09-01T10:00:00.000001+00:00';
let nF = 0;
const faersla = (date, hours, employee = 'starfsm') => ({ id: ++nF, date, hours, employee, project: WS, time_in: '08:00', time_out: '' });
const fjarhaed = (klst) => { const net = klst * 10000 + 137 * klst, vsk = Math.round(net * 0.24); return { net_an_vsk: net, vsk_amount: vsk, total_m_vsk: net + vsk }; };
const rod = (id, work_month, klst, extra) => Object.assign({
  id, worksite_name: WS, work_month, source: 'timavera', status: 'draft', customer_name: 'Greiðandi ehf.', kennitala: '000000-0000',
  hours_dagvinna: klst, hours_eftirvinna: 0, rate_dagvinna: 10000, rate_eftirvinna: 15000, akstur_km: 0, akstur_ferdir: 0, akstur_gjald: 0,
  smahlutagjald: 137 * klst, stadfesting: 0, materials_jsonb: [], materials_total: 0, discount_pct: 0, payday_invoice_id: null,
  merged_from: null, merged_into: null, merge_snapshot: null, period_from: null, period_to: null, fixed_total: null,
  timavera_klst_vid_vistun: null, notes: null, updated_at: stimpill, updated_by: 'próf',
}, fjarhaed(klst), extra || {});

// Júlí (10 klst) rann inn í ágúst (30 klst eigin) → samreikningurinn er 40 klst. Tímavera júlí segir nú 12,5.
function heimur(aug) {
  const snapshot = Object.assign({ hours_dagvinna: 30, hours_eftirvinna: 0, smahlutagjald: 137 * 30, stadfesting: 0, materials_jsonb: [], materials_total: 0,
    akstur_km: 0, akstur_ferdir: 0, akstur_gjald: 0, notes: null, status: 'draft', period_from: null, period_to: null }, fjarhaed(30));
  return {
    drog: [
      rod(1, '2026-07', 10, { status: 'merged', merged_into: '2026-08' }),
      rod(2, '2026-08', 40, Object.assign({ timavera_klst_vid_vistun: 30, merge_snapshot: snapshot,
        merged_from: [Object.assign({ work_month: '2026-07', hours: 10, stadfesting: 0 }, fjarhaed(10))] }, aug || {})),
    ],
    entries: [faersla('2026-07-02', 8), faersla('2026-07-03', 2), faersla('2026-07-30', 2.5),
      faersla('2026-08-04', 8), faersla('2026-08-05', 8), faersla('2026-08-06', 8), faersla('2026-08-07', 6)],
    meta: [], invoices: [],
    pricing: [{ worksite_name: WS, source: 'timavera', dagvinna_rate: 10000, eftirvinna_rate: 15000, smahlutagjald_per_h: null, vsk_pct: 24, customer_name: 'Greiðandi ehf.' }],
    kv: [], bilun: null,
  };
}

function stub(h) {
  const skrif = [];
  const svar = (data, status = 200) => ({ ok: status < 300, status, json: async () => data, text: async () => JSON.stringify(data) });
  const listi = (s) => [...s.slice(1, -1).matchAll(/"((?:[^"\\]|\\.)*)"|([^,]+)/g)].map((m) => (m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : m[2]));
  const sia = (radir, u) => radir.filter((r) => [...u.searchParams].every(([k, v]) => {
    if (['select', 'order', 'limit', 'on_conflict'].includes(k)) return true;
    if (v.startsWith('eq.')) return String(r[k]) === v.slice(3);
    if (v.startsWith('in.')) return listi(v.slice(3)).includes(String(r[k]));
    if (v === 'is.null') return r[k] == null;
    if (v.startsWith('gte.')) return String(r[k]) >= v.slice(4);
    if (v.startsWith('lt.')) return String(r[k]) < v.slice(3);
    throw new Error('óþekkt sía ' + k + '=' + v);
  }));
  const toflur = { invoice_drafts: 'drog', timavera_entries: 'entries', krofur_yfirlit_meta: 'meta', invoices: 'invoices', pricing_guide: 'pricing', app_kv: 'kv' };
  global.fetch = async (url, o = {}) => {
    const u = new URL(String(url)), method = o.method || 'GET', tafla = u.pathname.replace('/rest/v1/', '');
    const body = o.body ? JSON.parse(o.body) : null;
    await new Promise((r) => setImmediate(r));   // svo samtímis köll fléttist eins og á neti
    if (method === 'GET') {
      if (tafla === 'project_aliases' || tafla === 'customer_worksite_map') return svar([]);
      if (!toflur[tafla]) throw new Error('óþekkt tafla ' + tafla);
      return svar(structuredClone(sia(h[toflur[tafla]], u)));
    }
    skrif.push({ method, tafla, body, qs: u.search });
    if (tafla !== 'invoice_drafts') throw new Error('óvænt skrif ' + method + ' ' + tafla);
    if (h.bilun && h.bilun(method, u)) return svar({ message: 'bilun' }, 500);
    if (method === 'PATCH') {
      const hittar = sia(h.drog, u);
      for (const r of hittar) Object.assign(r, structuredClone(body));
      return svar(structuredClone(hittar));
    }
    if (method === 'POST') {
      if (h.drog.some((d) => d.worksite_name === body.worksite_name && d.work_month === body.work_month)) return svar([]);
      const ny = Object.assign({ id: 100 + h.drog.length, payday_invoice_id: null, merged_from: null, merged_into: null, fixed_total: null }, structuredClone(body));
      h.drog.push(ny);
      return svar([ny]);
    }
    throw new Error('óvænt ' + method);
  };
  return skrif;
}

const kalla = async (method, q, body) => {
  const r = await ID._innra({ httpMethod: method, queryStringParameters: q || {}, body: body ? JSON.stringify(body) : undefined });
  return { status: r.statusCode, j: JSON.parse(r.body) };
};
const skoda = (manudur) => kalla('GET', { vidbot: '1', worksite: WS, work_month: manudur });
const sameina = (manudur, p) => kalla('POST', {}, { action: 'sameina_vidbot', worksite_name: WS, work_month: manudur, mode: p.mode, klst: p.nyir_klst, updated_by: 'Próf' });
const finna = (h, m, ws = WS) => h.drog.find((d) => d.worksite_name === ws && d.work_month === m);
const klstAlls = (h) => h.drog.filter((d) => d.status !== 'merged').reduce((a, d) => a + d.hours_dagvinna + d.hours_eftirvinna, 0);

test('forskoðun skrifar ekkert; sameining bætir nýju tímunum í samreikninginn og upprunamánuðinn, án tvítalningar', async () => {
  const h = heimur(); const skrif = stub(h);
  const { j: p } = await skoda('2026-07');
  assert.equal(p.mode, 'inn'); assert.equal(p.nyir_klst, 2.5); assert.equal(skrif.length, 0, 'GET má aldrei skrifa');
  const adur = structuredClone(finna(h, '2026-08'));
  const r = await sameina('2026-07', p);
  assert.equal(r.status, 200); assert.equal(r.j.ok, true);
  const jul = finna(h, '2026-07'), agu = finna(h, '2026-08');
  assert.equal(agu.hours_dagvinna, 42.5); assert.equal(agu.smahlutagjald, 137 * 40 + Math.round(137 * 2.5));
  assert.equal(agu.net_an_vsk, adur.net_an_vsk + 25000 + Math.round(137 * 2.5));
  assert.equal(agu.total_m_vsk, adur.total_m_vsk + r.j.vidbot_m_vsk);
  assert.equal(agu.merged_from[0].hours, 12.5);
  assert.deepEqual(agu.merge_snapshot, adur.merge_snapshot, 'tímar júlí eiga ekki heima í mynd ágúst');
  assert.equal(jul.status, 'merged'); assert.equal(jul.hours_dagvinna, 12.5); assert.equal(jul.timavera_klst_vid_vistun, 12.5);
  assert.match(agu.updated_by, /Próf · viðbót 2.5 klst \(2026-07\)/);
  assert.equal(agu.notes, null, 'ekkert prentast óumbeðið á Efnislista samreikningsins');
});

test('endurtekin sameining: ekkert nýtt, engin skrif; „Aftengja" á eftir heldur öllum tímunum nákvæmlega einu sinni', async () => {
  const h = heimur(); const skrif = stub(h);
  const { j: p } = await skoda('2026-07');
  await sameina('2026-07', p);
  const n = skrif.length;
  assert.equal((await skoda('2026-07')).j.mode, 'ekkert');
  const aftur = await sameina('2026-07', p);
  assert.equal(aftur.status, 409); assert.equal(skrif.length, n);
  assert.equal(klstAlls(h), 42.5, 'Tímavera júlí 12,5 + ágúst 30');
  await kalla('POST', {}, { action: 'unmerge', worksite_name: WS, work_month: '2026-08' });
  assert.equal(finna(h, '2026-07').hours_dagvinna, 12.5); assert.equal(finna(h, '2026-08').hours_dagvinna, 30);
  assert.equal(klstAlls(h), 42.5);
});

test('tvísmellur (tvö samtímis köll): tímarnir bætast aðeins einu sinni', async () => {
  const h = heimur(); stub(h);
  const { j: p } = await skoda('2026-07');
  const [a, b] = await Promise.all([sameina('2026-07', p), sameina('2026-07', p)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal(finna(h, '2026-08').hours_dagvinna, 42.5); assert.equal(finna(h, '2026-07').hours_dagvinna, 12.5);
});

test('viðbót í samreikningsmánuðinum sjálfum fer líka í mynd „Aftengja"', async () => {
  const h = heimur(); h.entries = h.entries.filter((e) => e.date !== '2026-07-30'); h.entries.push(faersla('2026-08-28', 3)); stub(h);
  assert.equal((await skoda('2026-07')).j.mode, 'ekkert');
  const { j: p } = await skoda('2026-08');
  assert.equal(p.mode, 'inn'); assert.equal(p.nyir_klst, 3);
  assert.equal((await sameina('2026-08', p)).status, 200);
  const agu = finna(h, '2026-08');
  assert.equal(agu.hours_dagvinna, 43); assert.equal(agu.merge_snapshot.hours_dagvinna, 33); assert.equal(agu.timavera_klst_vid_vistun, 33);
  assert.equal((await skoda('2026-08')).j.mode, 'ekkert');
  await kalla('POST', {}, { action: 'unmerge', worksite_name: WS, work_month: '2026-08' });
  assert.equal(finna(h, '2026-08').hours_dagvinna, 33); assert.equal(klstAlls(h), 43);
});

test('sendur í Payday: samreikningurinn óbreyttur, viðbótin í nýtt ósent drag; næsta viðbót fer í sama drag, svo „viðbót 2"', async () => {
  const h = heimur({ payday_invoice_id: 555, status: 'invoiced' }); const skrif = stub(h);
  const upphaf = structuredClone(h.drog);
  const { j: p } = await skoda('2026-07');
  assert.equal(p.mode, 'nytt'); assert.equal(p.astaeda, 'kominn í Payday'); assert.equal(p.drag.nytt, true); assert.equal(skrif.length, 0);
  assert.equal((await sameina('2026-07', p)).status, 200);
  assert.deepEqual(h.drog.slice(0, 2), upphaf, 'hvorki samreikningurinn né upprunamánuðurinn hreyfist');
  const vb = finna(h, '2026-07', WS + ' · viðbót');
  assert.equal(vb.status, 'draft'); assert.equal(vb.source, 'vidbot'); assert.equal(vb.payday_invoice_id, null);
  assert.equal(vb.hours_dagvinna, 2.5); assert.equal(vb.stadfesting, 0); assert.equal(vb.kennitala, '000000-0000');
  assert.equal(vb.total_m_vsk, fjarhaedVidbot(2.5));
  assert.match(vb.notes, /Viðbót við reikning fyrir júlí og ágúst 2026/);
  assert.equal((await skoda('2026-07')).j.mode, 'ekkert', 'sömu tímar aldrei tvisvar');

  h.entries.push(faersla('2026-07-31', 1));
  const { j: p2 } = await skoda('2026-07');
  assert.equal(p2.mode, 'nytt'); assert.equal(p2.drag.nytt, false); assert.equal(p2.nyir_klst, 1);
  await sameina('2026-07', p2);
  assert.equal(finna(h, '2026-07', WS + ' · viðbót').hours_dagvinna, 3.5);
  assert.equal(h.drog.length, 3);

  h.meta.push({ inv_key: `draftinv|${WS} · viðbót|2026-07`, sent: true });   // fyrra viðbótardragið farið í bókun
  h.entries.push(faersla('2026-07-29', 1.5));
  const { j: p3 } = await skoda('2026-07');
  assert.equal(p3.drag.worksite_name, WS + ' · viðbót 2'); assert.equal(p3.nyir_klst, 1.5);
  await sameina('2026-07', p3);
  assert.equal(finna(h, '2026-07', WS + ' · viðbót').hours_dagvinna, 3.5);
  assert.equal(finna(h, '2026-07', WS + ' · viðbót 2').hours_dagvinna, 1.5);
  assert.deepEqual(h.drog.slice(0, 2), upphaf);
});
function fjarhaedVidbot(klst) { const net = Math.round(klst * 10000 + Math.round(137 * klst)); return net + Math.round(net * fjarhaed(40).vsk_amount / fjarhaed(40).net_an_vsk); }

test('allar læsingar gefa nýtt drag: reikningsfærður, í bókun, Krafa send, greiddur, sjálfvirk Payday-pörun, fast verð', async () => {
  const daemi = [
    [{ status: 'invoiced' }, null, null, 'reikningsfærður'],
    [null, { sent: true }, null, 'sendur í bókun'],
    [null, { done: true }, null, 'merktur „Krafa send"'],
    [null, { paid: true }, null, 'merktur greiddur'],
    [null, null, { id: 9, source: 'payday', status: 'SENT', kt_greidanda: '0000000000', upphaed_total: fjarhaed(40).total_m_vsk, gjalddagi: '2026-09-10', tilvisun: '1' }, 'kominn í Payday'],
    [{ fixed_total: 500000 }, null, null, 'með samið fast verð'],
  ];
  for (const [aug, meta, reikningur, astaeda] of daemi) {
    const h = heimur(aug); if (meta) h.meta.push(Object.assign({ inv_key: `draftinv|${WS}|2026-08` }, meta)); if (reikningur) h.invoices.push(reikningur);
    stub(h);
    const { j: p } = await skoda('2026-07');
    assert.equal(p.mode, 'nytt', astaeda); assert.equal(p.astaeda, astaeda);
  }
});

test('viðbótarlínan sjálf merkt send: forskoðunin varar við', async () => {
  const h = heimur(); h.meta.push({ inv_key: `timavera-vidbot|${WS}|2026-07`, sent: true }); stub(h);
  const { j: p } = await skoda('2026-07');
  assert.equal(p.linan_merkt, 'Sent í bókun'); assert.equal(p.mode, 'inn');
});

// Lifandi dæmið með tilbúnum tölum: allt tímabilið var sótt á samreikninginn (40 klst = júlí 12,5 + ágúst 27,5),
// en júlíröðin stendur enn í 10. Mánaðarsamanburðurinn einn bauð 2,5 klst aftur.
function faerdir(aug) {
  const h = heimur(aug);
  h.entries = h.entries.filter((e) => e.date !== '2026-08-07').concat([faersla('2026-08-07', 3.5)]);   // ágúst 27,5
  return h;
}
test('tímar sem samreikningurinn ber þegar (færðir milli mánaða) eru ekki boðnir aftur — sendur og ósendur', async () => {
  for (const aug of [{ payday_invoice_id: 555, status: 'invoiced' }, {}]) {
    const h = faerdir(aug); const skrif = stub(h);
    for (const m of ['2026-07', '2026-08']) {
      const { j: p } = await skoda(m);
      assert.equal(p.mode, 'ekkert', m);
      assert.equal((await sameina(m, { mode: aug.status ? 'nytt' : 'inn', nyir_klst: 2.5 })).status, 409, m);
    }
    assert.equal(skrif.length, 0);
  }
});

test('lögmæt viðbót í sama dæmi er boðin, en aðeins upp að þakinu og aðeins einu sinni', async () => {
  for (const dags of ['2026-07-31', '2026-08-28']) {   // ný færsla í júlí eða í ágúst
    const h = faerdir({ payday_invoice_id: 555, status: 'invoiced' }); h.entries.push(faersla(dags, 1)); stub(h);
    const { j: p } = await skoda('2026-07');
    assert.equal(p.mode, 'nytt', dags); assert.equal(p.nyir_klst, 1, dags);
    assert.equal((await sameina('2026-07', p)).status, 200);
    for (const m of ['2026-07', '2026-08']) assert.equal((await skoda(m)).j.mode, 'ekkert', dags + ' ' + m);
    assert.equal(finna(h, '2026-07', WS + ' · viðbót').hours_dagvinna + finna(h, '2026-08').hours_dagvinna, 41, 'rukkað = Tímavera');
  }
});

test('þakið dreifist á mánuðina: samanlagt aldrei meira en Tímavera umfram samreikninginn, viðbótardrög talin', () => {
  const samr = rod(3, '2026-08', 46, { merged_from: [{ work_month: '2026-06', hours: 6 }, { work_month: '2026-07', hours: 10 }], timavera_klst_vid_vistun: 30 });
  const jun = rod(1, '2026-06', 6, { status: 'merged', merged_into: '2026-08' }), jul = rod(2, '2026-07', 10, { status: 'merged', merged_into: '2026-08' });
  const tv = (m) => { const k = { '2026-06': 4.5, '2026-07': 12, '2026-08': 31 }[m]; return { total: k, net: k }; };   // 47,5 á móti 46
  assert.deepEqual(VB.nyirTimar([jun, jul, samr], samr, tv), { '2026-08': 1, '2026-07': 0.5, '2026-06': 0 });
  const vb = rod(4, '2026-08', 1, { worksite_name: WS + ' · viðbót', timavera_klst_vid_vistun: 31 });
  assert.deepEqual(VB.nyirTimar([jun, jul, samr, vb], samr, tv), { '2026-08': 0, '2026-07': 0.5, '2026-06': 0 });
});

test('úrelt staðfesting (klst eða leið breyttist) → 409 með nýrri áætlun, ekkert skrifað', async () => {
  const h = heimur(); const skrif = stub(h);
  const { j: p } = await skoda('2026-07');
  h.entries.push(faersla('2026-07-31', 1));
  const a = await sameina('2026-07', p);
  assert.equal(a.status, 409); assert.equal(a.j.breytt, true); assert.equal(a.j.aetlun.nyir_klst, 3.5);
  finna(h, '2026-08').payday_invoice_id = 1;   // sent á meðan glugginn var opinn
  const b = await sameina('2026-07', a.j.aetlun);
  assert.equal(b.status, 409); assert.equal(b.j.aetlun.mode, 'nytt');
  assert.equal(skrif.length, 0);
});

test('bili seinni skrifin er upprunamánuðurinn settur til baka (engir tímar týnast)', async () => {
  const h = heimur(); h.bilun = (m, u) => m === 'PATCH' && u.searchParams.get('id') === 'eq.2' && u.searchParams.has('updated_at'); stub(h);
  const upphaf = structuredClone(h.drog);
  const { j: p } = await skoda('2026-07');
  const r = await sameina('2026-07', p);
  assert.equal(r.status, 502);
  assert.equal(finna(h, '2026-07').hours_dagvinna, 10); assert.equal(finna(h, '2026-07').timavera_klst_vid_vistun, upphaf[0].timavera_klst_vid_vistun);
  assert.equal(finna(h, '2026-08').hours_dagvinna, 40);
  h.bilun = null; stub(h);
  assert.equal((await skoda('2026-07')).j.nyir_klst, 2.5);
});

test('keðja (júní → júlí → ágúst): viðbót júní fer upp alla keðjuna og telst einu sinni', async () => {
  const h = heimur();
  h.drog[0] = rod(1, '2026-07', 16, { status: 'merged', merged_into: '2026-08', merged_from: [{ work_month: '2026-06', hours: 6, net_an_vsk: 0, total_m_vsk: 0 }] });
  h.drog[1] = rod(2, '2026-08', 46, { timavera_klst_vid_vistun: 30, merged_from: [{ work_month: '2026-07', hours: 16, net_an_vsk: 0, total_m_vsk: 0 }] });
  h.drog.push(rod(3, '2026-06', 6, { status: 'merged', merged_into: '2026-07' }));
  h.entries = h.entries.filter((e) => e.date !== '2026-07-30').concat([faersla('2026-06-03', 8)]);
  stub(h);
  const { j: p } = await skoda('2026-06');
  assert.equal(p.mode, 'inn'); assert.equal(p.nyir_klst, 2); assert.equal(p.samreikningur.work_month, '2026-08');
  await sameina('2026-06', p);
  assert.equal(finna(h, '2026-06').hours_dagvinna, 8); assert.equal(finna(h, '2026-07').hours_dagvinna, 18);
  assert.equal(finna(h, '2026-08').hours_dagvinna, 48); assert.equal(finna(h, '2026-07').merged_from[0].hours, 8);
  assert.equal(finna(h, '2026-08').merged_from[0].hours, 18);
  for (const m of ['2026-06', '2026-07', '2026-08']) assert.equal((await skoda(m)).j.mode, 'ekkert', m);
});

test('tímabil samreikningsins víkkar svo Tímaskýrslan nái nýju færslunum', async () => {
  const h = heimur({ period_from: '2026-07-02', period_to: '2026-08-07' });
  h.entries.push(faersla('2026-08-31', 4)); stub(h);
  const { j: p } = await skoda('2026-08');
  await sameina('2026-08', p);
  assert.equal(finna(h, '2026-08').period_to, '2026-08-31'); assert.equal(finna(h, '2026-08').period_from, '2026-07-02');
});

test('venjuleg drög, gata-verk og viðbótardrög sjálf fá enga sameiningu', async () => {
  const h = heimur(); h.drog = [rod(5, '2026-07', 10)]; stub(h);
  assert.equal((await skoda('2026-07')).j.mode, 'ekkert');
  assert.equal((await kalla('GET', { vidbot: '1', worksite: 'Heklu reitur', work_month: '2026-07' })).status, 409);
  assert.equal((await kalla('GET', { vidbot: '1', worksite: WS + ' · viðbót', work_month: '2026-07' })).status, 409);
});

test('drog-timar dregur ekki alla Tímaveruna inn í drög mánaðar sem á viðbótardrag', async () => {
  const h = heimur();
  h.drog = [rod(1, '2026-08', 10), rod(2, '2026-08', 2, { worksite_name: WS + ' · viðbót', source: 'vidbot' })];
  stub(h);
  const ut = await D.keyra({ dry: true, now: new Date('2026-08-20T12:00:00Z') });
  assert.equal(ut.uppfaerd, 0);
  assert.deepEqual(Object.fromEntries(ut.linur.map((l) => [l.ws, l.sleppt])), { [WS]: 'viðbótardrag til', [WS + ' · viðbót']: 'ekki Tímaveru-drag (vidbot)' });
});

test('reglan: nöfn, talning og viðmið viðbótardraga þótt tímunum þar sé breytt í höndunum', () => {
  assert.equal(VB.nafn(WS, 1), 'Verk A · viðbót'); assert.equal(VB.grunnur('Verk A · viðbót 2'), WS); assert.equal(VB.grunnur(WS), null);
  const samr = rod(2, '2026-08', 40, { merged_from: [{ work_month: '2026-07', hours: 10 }] });
  assert.equal(VB.eiginKlst(samr), 30);
  const jul = rod(1, '2026-07', 10, { status: 'merged', merged_into: '2026-08' });
  const vb = rod(3, '2026-07', 1, { worksite_name: WS + ' · viðbót', timavera_klst_vid_vistun: 12.5 });   // lækkað úr 2,5 í 1
  assert.equal(VB.talid([jul, samr, vb], jul), 12.5);
  assert.equal(VB.talid([jul, samr, Object.assign({}, vb, { status: 'void' })], jul), 10, 'ógilt viðbótardrag tekur ekkert');
  assert.equal(VB.manadaHeiti(['2026-07', '2026-08']), 'júlí og ágúst 2026');
});

// ── 17.12.2026 (Agnar: „Öll drög/efnislistar eiga að vera opin og sjúga inn alveg þangað til ég ýti á staðfesta") ──
// drog-timar áfangi 2: ósendur samreikningur tekur nýja Tímaveru-tíma inn SJÁLFUR, með sömu reglu og „Sameina viðbót".
const KF = require('../netlify/functions/_krofu-flokkun');
const NU = new Date('2026-08-20T12:00:00Z');
const REITIR = ['hours_dagvinna', 'hours_eftirvinna', 'smahlutagjald', 'net_an_vsk', 'vsk_amount', 'total_m_vsk', 'timavera_klst_vid_vistun'];

test('drog-timar: nýir tímar sogast inn í samreikning — nákvæmlega sama útkoma og „Sameina viðbót"', async () => {
  const h = heimur(); const skrif = stub(h);
  const ut = await D.keyra({ dry: false, now: NU });
  assert.equal(ut.villur, 0, JSON.stringify(ut.linur));
  assert.equal(ut.samreikningar.skodud, 1); assert.equal(ut.samreikningar.uppfaerd, 1);
  const lina = ut.linur.find((l) => l.samreikningur);
  assert.equal(lina.nyir_klst, 2.5); assert.equal(lina.manudur, '2026-07');
  assert.equal(finna(h, '2026-08').hours_dagvinna, 42.5);
  assert.match(finna(h, '2026-08').updated_by, /drog-timar \(viðbót 2.5 klst, sjálfvirkt\)/);
  const h2 = heimur(); stub(h2);
  await sameina('2026-07', (await skoda('2026-07')).j);
  for (const m of ['2026-07', '2026-08']) for (const k of REITIR) assert.equal(finna(h, m)[k], finna(h2, m)[k], m + ' ' + k);
  assert.deepEqual(finna(h, '2026-08').merged_from, finna(h2, '2026-08').merged_from);
  assert.deepEqual(finna(h, '2026-08').merge_snapshot, finna(h2, '2026-08').merge_snapshot);
  assert.equal(finna(h, '2026-07').status, 'merged');
  assert.ok(skrif.every((s) => s.method === 'PATCH'), 'engin ný drög stofnuð');
});

test('drog-timar: önnur keyrsla breytir engu (tímarnir teljast einu sinni) og „Aftengja" heldur öllum tímunum', async () => {
  const h = heimur(); const skrif = stub(h);
  await D.keyra({ dry: false, now: NU });
  const n = skrif.length;
  const ut2 = await D.keyra({ dry: false, now: NU });
  assert.equal(skrif.length, n, 'engin skrif í annarri keyrslu'); assert.equal(ut2.samreikningar.uppfaerd, 0);
  assert.equal(klstAlls(h), 42.5);
  await kalla('POST', {}, { action: 'unmerge', worksite_name: WS, work_month: '2026-08' });
  assert.equal(finna(h, '2026-07').hours_dagvinna, 12.5); assert.equal(finna(h, '2026-08').hours_dagvinna, 30);
});

test('drog-timar: viðbót í tveimur mánuðum samreiknings — samanlagt nákvæmlega Tímavera, hvor einu sinni', async () => {
  const h = heimur(); h.entries.push(faersla('2026-08-10', 4));   // júlí +2,5 og ágúst +4
  const skrif = stub(h);
  const ut = await D.keyra({ dry: false, now: NU });
  assert.equal(ut.villur, 0, JSON.stringify(ut.linur));
  assert.equal(klstAlls(h), 46.5, 'Tímavera júlí 12,5 + ágúst 34');
  assert.equal(finna(h, '2026-08').hours_dagvinna, 46.5); assert.equal(finna(h, '2026-07').hours_dagvinna, 12.5);
  const n = skrif.length;
  await D.keyra({ dry: false, now: NU });
  assert.equal(skrif.length, n);
});

test('drog-timar dry-run: áætlun án skrifa', async () => {
  const h = heimur(); const skrif = stub(h);
  const adur = structuredClone(h.drog);
  const ut = await D.keyra({ dry: true, now: NU });
  assert.equal(skrif.length, 0); assert.deepEqual(h.drog, adur);
  assert.equal(ut.linur.find((l) => l.samreikningur).nyir_klst, 2.5);
});

test('drog-timar: samreikningur sem Agnar hefur læst er ósnertur (📌 staðfest, falið, 🔒tímar)', async () => {
  const lasar = {
    'wf_state.confirmed': (h) => h.meta.push({ inv_key: KF.draftKey(finna(h, '2026-08')), wf_state: { confirmed: true } }),
    'confirmed': (h) => h.meta.push({ inv_key: KF.draftKey(finna(h, '2026-08')), confirmed: true }),
    'falið': (h) => h.meta.push({ inv_key: KF.draftKey(finna(h, '2026-08')), hidden: true }),
    'upprunamánuður staðfestur': (h) => h.meta.push({ inv_key: KF.draftKey(finna(h, '2026-07')), confirmed: true }),
    '🔒tímar': (h) => { finna(h, '2026-08').notes = '🔒tímar'; },
  };
  for (const [nafn, laesa] of Object.entries(lasar)) {
    const h = heimur(); laesa(h); const skrif = stub(h);
    const ut = await D.keyra({ dry: false, now: NU });
    assert.equal(skrif.length, 0, nafn + ': ekkert skrifað'); assert.equal(ut.samreikningar.uppfaerd, 0, nafn);
    assert.ok(ut.linur.some((l) => l.samreikningur && l.sleppt), nafn + ': ástæða skráð');
  }
});

test('drog-timar: samreikningur sem er farinn (sendur, Krafa send, Payday, fast verð) fær ENGA sjálfvirka viðbót né nýtt drag', async () => {
  const farnir = {
    'sent í bókun': (h) => h.meta.push({ inv_key: KF.draftKey(finna(h, '2026-08')), sent: true }),
    'Krafa send': (h) => h.meta.push({ inv_key: KF.draftKey(finna(h, '2026-08')), done: true }),
    'Payday': (h) => { finna(h, '2026-08').payday_invoice_id = 7; },
    'fast verð': (h) => { finna(h, '2026-08').fixed_total = 500000; },
  };
  for (const [nafn, fara] of Object.entries(farnir)) {
    const h = heimur(); fara(h); const skrif = stub(h); const fjoldi = h.drog.length;
    const ut = await D.keyra({ dry: false, now: NU });
    assert.equal(skrif.length, 0, nafn + ': ekkert skrifað'); assert.equal(h.drog.length, fjoldi, nafn + ': engin ný drög');
    assert.equal(ut.samreikningar.uppfaerd, 0, nafn);
  }
});

test('drog-timar: bregðist seinna skrifið er fyrra skrifið sett til baka og villan skráð', async () => {
  const h = heimur(); h.bilun = (m, u) => m === 'PATCH' && u.searchParams.get('id') === 'eq.2' && u.searchParams.has('updated_at'); stub(h);
  const upphaf = structuredClone(h.drog);
  const ut = await D.keyra({ dry: false, now: NU });
  assert.equal(ut.villur, 1); assert.equal(ut.samreikningar.uppfaerd, 0);
  for (const m of ['2026-07', '2026-08']) for (const k of REITIR) assert.equal(finna(h, m)[k], finna({ drog: upphaf }, m)[k], m + ' ' + k);
});
