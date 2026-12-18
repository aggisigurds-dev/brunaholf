// 18.12.2026 — „Gangurinn“: merki á mögulega gleymdum verkum (timagangur-merki.js). Öll gögn UPPDIKTUÐ, Supabase hermt í minni.
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'http://sb.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'x';
const F = require('../netlify/functions/timagangur-merki');

let merki, punktar, nextId, kall;
function endurstilla() { merki = new Map(); punktar = []; nextId = 100; kall = []; }
function body(init) { return init && init.body ? JSON.parse(init.body) : null; }
const json = (code, obj) => ({ ok: code < 300, status: code, json: async () => obj, text: async () => JSON.stringify(obj) });
global.fetch = async (url, init = {}) => {
  const u = new URL(url); const m = (init.method || 'GET').toUpperCase(); const t = u.pathname.replace('/rest/v1/', '');
  kall.push(m + ' ' + t + u.search);
  const eq = (k) => { const v = u.searchParams.get(k); return v && v.startsWith('eq.') ? decodeURIComponent(v.slice(3)) : null; };
  if (t === 'timagangur_merki') {
    if (m === 'GET') { const l = eq('lykill'); return json(200, l ? [...merki.values()].filter((x) => x.lykill === l) : [...merki.values()]); }
    if (m === 'POST') { const r = body(init); const fyrir = merki.get(r.lykill) || {}; const ny = { ...fyrir, ...r }; merki.set(r.lykill, ny); return json(201, [ny]); }
    if (m === 'DELETE') { merki.delete(eq('lykill')); return json(204, []); }
  }
  if (t === 'reikningspunktar') {
    if (m === 'GET') { const c = eq('client_id'), id = eq('id'); return json(200, punktar.filter((p) => (c ? p.client_id === c : id ? String(p.id) === id : true))); }
    if (m === 'POST') { const r = body(init); const p = { id: ++nextId, ...r }; punktar.push(p); return json(201, [p]); }
    if (m === 'DELETE') { const id = eq('id'); const st = eq('status'); const fyrr = punktar.length; punktar = punktar.filter((p) => !(String(p.id) === id && (!st || p.status === st))); return json(punktar.length < fyrr ? 200 : 204, []); }
  }
  return json(404, { error: 'óþekkt ' + t });
};
const kalla = (method, obj) => F._innra ? F._innra({ httpMethod: method, body: obj ? JSON.stringify(obj) : null, headers: {}, queryStringParameters: {} }) : null;
const lesaBody = (r) => JSON.parse(r.body);
const L = 'Verk Alfa 1|2026-03|orukkad';

test('lykill er þáttaður og ógildir lyklar hafna', () => {
  assert.deepEqual(F._parsaLykil(L), { verk: 'Verk Alfa 1', manudur: '2026-03', flokkur: 'orukkad' });
  assert.deepEqual(F._parsaLykil('A|B|2026-11|engin_drog'), { verk: 'A|B', manudur: '2026-11', flokkur: 'engin_drog' });
  for (const slaemt of ['', 'x', 'Verk|2026-13|orukkad', 'Verk|2026-03|annad', '|2026-03|orukkad', 'Verk|26-03|orukkad']) assert.equal(F._parsaLykil(slaemt), null, slaemt);
});

test('punkturinn lýsir því sem mælt var, án ágiskunar um ástæðu', () => {
  const t = F._punktTexti(F._parsaLykil(L), 11.3, 112446, 'Eftir símtal');
  assert.match(t, /Gangurinn mars 2026: Verk Alfa 1 — 11,3 klst órukkað \(um 112\.446 kr án vsk á taxta\)\. Athuga hvort á að rukka\./);
  assert.match(t, /\nEftir símtal$/);
});

test('GET skilar merkjum', async () => {
  endurstilla(); merki.set(L, { lykill: L, stada: 'yfirfarid' });
  const r = await kalla('GET');
  assert.equal(r.statusCode, 200); assert.equal(lesaBody(r).merki.length, 1);
});

test('yfirfarið vistast, athugasemd klippt og gildin hreinsuð; ógild beiðni hafnað', async () => {
  endurstilla();
  const r = await kalla('POST', { action: 'yfirfarid', lykill: L, athugasemd: '  Búið að tala við þá  ', klst: 11.3 });
  assert.equal(r.statusCode, 200);
  const m = lesaBody(r).merki;
  assert.equal(m.stada, 'yfirfarid'); assert.equal(m.athugasemd, 'Búið að tala við þá'); assert.equal(m.klst, 11.3); assert.equal(m.punktur_id, null);
  assert.equal(punktar.length, 0, 'yfirfarið býr aldrei til punkt');
  assert.equal((await kalla('POST', { action: 'yfirfarid', lykill: 'rugl' })).statusCode, 400);
  assert.equal((await kalla('POST', { action: 'eitthvad', lykill: L })).statusCode, 400);
});

test('punktur: býr til einn punkt í Drög-stöðinni, sami lykill aftur → duplicate án nýs punkts', async () => {
  endurstilla();
  const r1 = await kalla('POST', { action: 'punktur', lykill: L, klst: 11.3, virdi_net: 112446 });
  assert.equal(r1.statusCode, 200);
  const b1 = lesaBody(r1);
  assert.equal(b1.punktur.duplicate, false); assert.equal(b1.merki.stada, 'punktur'); assert.equal(b1.merki.punktur_id, b1.punktur.id);
  assert.equal(punktar.length, 1);
  const p = punktar[0];
  assert.match(p.raw, /um 112\.446 kr án vsk á taxta/, 'upphæð yfir 100.000 kr fylgir punktinum (lagað 18.12.2026: þak á klst hafnaði henni)');
  assert.equal(p.status, 'nytt'); assert.equal(p.felag, 'brunaholf'); assert.equal(p.worksite_name, 'Verk Alfa 1'); assert.equal(p.work_month, '2026-03'); assert.equal(p.client_id, 'gangurinn|' + L);
  const r2 = await kalla('POST', { action: 'punktur', lykill: L, klst: 11.3 });
  assert.equal(lesaBody(r2).punktur.duplicate, true); assert.equal(punktar.length, 1);
  assert.equal((await kalla('POST', { action: 'punktur', lykill: L, klst: 0 })).statusCode, 400);
});

test('punktur sem er þegar til í Drög-stöðinni (annað merki vantar) er endurnýttur, ekki tvítekinn', async () => {
  endurstilla(); punktar.push({ id: 7, client_id: 'gangurinn|' + L, status: 'nytt' });
  const b = lesaBody(await kalla('POST', { action: 'punktur', lykill: L, klst: 5 }));
  assert.equal(b.punktur.id, 7); assert.equal(b.punktur.duplicate, true); assert.equal(punktar.length, 1);
});

test('yfirfarið ofan á sendan punkt er hafnað (409) svo punktur verði ekki munaðarlaus', async () => {
  endurstilla();
  await kalla('POST', { action: 'punktur', lykill: L, klst: 11.3 });
  assert.equal((await kalla('POST', { action: 'yfirfarid', lykill: L })).statusCode, 409);
});

test('afturkalla: eyðir óhreyfðum punkti og merkinu; punktur sem er unninn stendur áfram', async () => {
  endurstilla();
  await kalla('POST', { action: 'punktur', lykill: L, klst: 11.3 });
  const r = lesaBody(await kalla('POST', { action: 'afturkalla', lykill: L }));
  assert.equal(r.ok, true); assert.equal(r.punktur_eytt, true); assert.equal(punktar.length, 0); assert.equal(merki.size, 0);

  const L2 = 'Verk Beta|2026-02|athugun';
  await kalla('POST', { action: 'punktur', lykill: L2, klst: 20 });
  punktar[0].status = 'flokkad';   // Agnar hefur unnið punktinn í Drög-stöðinni
  const r2 = lesaBody(await kalla('POST', { action: 'afturkalla', lykill: L2 }));
  assert.equal(r2.punktur_eytt, false); assert.equal(punktar.length, 1, 'unninn punktur er ekki snertur'); assert.equal(merki.size, 0);

  await kalla('POST', { action: 'yfirfarid', lykill: L });
  const r3 = lesaBody(await kalla('POST', { action: 'afturkalla', lykill: L }));
  assert.equal(r3.ok, true); assert.equal(merki.size, 0);
});

test('bilaður Supabase-lestur skilar villu, ekki tómu merki', async () => {
  endurstilla();
  const fyrr = global.fetch;
  global.fetch = async () => json(500, { message: 'niðri' });
  const r = await kalla('GET');
  global.fetch = fyrr;
  assert.equal(r.statusCode, 500); assert.match(lesaBody(r).error, /Supabase 500/);
});
