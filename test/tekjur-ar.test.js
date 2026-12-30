// Tekjur eftir ári (/api/tekjur-ar) — Slökkvitæki fylgir tekjureglunni (13.12.2026, yfirferð endurskoðanda).
// Áður taldi fallið ógildar sölur og drög, dró kreditnótur ekki frá og henti Stólpa eftir skiptidag: 2026 var 3.724.189 kr. of hátt.
'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL = 'http://sb.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'x';
const T = require('../netlify/functions/tekjur-ar');

function medGogn(g, f) {
  const upprunalegt = global.fetch;
  const kall = [];
  global.fetch = async (url) => {
    const u = String(url); kall.push(u);
    const t = /\/rest\/v1\/([a-z_]+)\?/.exec(u)[1];
    let radir = g[t] || [];
    if (t === 'solur' && /status=in\.\(final,void\)/.test(u)) radir = radir.filter((r) => r.status === 'final' || r.status === 'void');
    if (t === 'invoices' && /status=in\.\(PAID,SENT\)/.test(u)) radir = radir.filter((r) => r.status === 'PAID' || r.status === 'SENT');
    return { ok: true, json: async () => radir, text: async () => '' };
  };
  return f(kall).finally(() => { global.fetch = upprunalegt; });
}
const sala = (id, status, d, an, o) => Object.assign({ id, status, created_at: d + 'T10:00:00+00:00', upphaed_an_vsk: an, samtals: Math.round(an * 1.24), is_credit: false, credit_of: null }, o || {});

test('tekjur-ar: aðeins lokaðar sölur, kredit dregin frá á ári frumsölu, nóta á ógilda sölu úti, Stólpi allur', async () => {
  const g = {
    invoices: [
      { utgafudagur: '2026-03-01', upphaed_total: 1240, hofudstoll: 1000, source: 'payday', status: 'PAID' },
      { utgafudagur: '2026-04-01', upphaed_total: 9999, hofudstoll: 9999, source: 'payday', status: 'DRAFT' },      // drög: ekki talin (21.12.2026)
    ],
    stolpi_reikningar: [
      { dags: '2026-02-01', upphaed: 1240, tegund: 'reikningur' },
      { dags: '2026-05-06', upphaed: 620, tegund: 'reikningur' },          // eftir fyrsta söludag appsins: talinn samt
      { dags: '2026-03-01', upphaed: -124, tegund: 'kredit' },
      { dags: '2025-06-01', upphaed: 2480, tegund: 'reikningur' },
    ],
    solur: [
      sala(1, 'final', '2026-05-04', 1000),
      sala(2, 'final', '2026-06-01', 500),
      sala(3, 'final', '2026-07-01', -500, { is_credit: true, credit_of: 2 }),      // kredit á gilda sölu: dregst frá
      sala(4, 'void', '2026-07-02', 800),                                             // ógild: ekki talin
      sala(5, 'final', '2026-07-03', -800, { is_credit: true, credit_of: 4 }),      // nóta á ógilda sölu: úti
      sala(6, 'draft', '2026-08-01', 9999),                                           // drög: ekki talin
      sala(7, 'final', '2025-12-30', 300),
      sala(8, 'final', '2026-01-05', -300, { is_credit: true, credit_of: 7 }),      // kredit fylgir ári frumsölu (2025)
    ],
  };
  await medGogn(g, async (kall) => {
    const r = await T._innra({ httpMethod: 'GET' });
    assert.strictEqual(r.statusCode, 200);
    const b = JSON.parse(r.body);
    assert.ok(kall.some((u) => /solur\?.*status=in\.\(final,void\)/.test(u)), 'drög eru ekki sótt');
    assert.ok(kall.some((u) => /invoices\?.*status=in\.\(PAID,SENT\)/.test(u)), 'aðeins PAID/SENT Payday-reikningar sóttir fyrir Brunahólf');
    const y26 = b.years.find((y) => y.ar === 2026), y25 = b.years.find((y) => y.ar === 2025);
    // 2026: Stólpi (1240 + 620 − 124) ÷ 1,24 = 1400 · app 1000 + 500 − 500 = 1000
    assert.strictEqual(y26.slokk.an_vsk, 2400);
    assert.strictEqual(y26.slokk.m_vsk, 1736 + 1240);
    assert.strictEqual(y26.slokk.n, 2 + 2, 'tveir Stólpareikningar og tvær sölur; kredit er ekki reikningur');
    assert.strictEqual(y26.bru.an_vsk, 1000);
    // 2025: Stólpi 2000 · app 300 − 300 = 0
    assert.strictEqual(y25.slokk.an_vsk, 2000);
    assert.strictEqual(b.switch_date, '2025-12-30', 'fyrsti söludagur lokaðrar sölu (aðeins til skýringar)');
    assert.ok(/til dagsins í dag/.test(b.skyring) && !/hálft/.test(b.skyring));
  });
});
