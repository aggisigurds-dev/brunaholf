// Kröfur & Tekjur (24.12.2026): ógreitt Slökkvitækis er v_krafa_ogreidd, ekki hver reikningssala; náist sýnin ekki er talan ÓMÆLD (null), ekki 0.
// Kennitala með skástriki eða bandstriki parast við verkstaðinn. Öll gögn uppdiktuð.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../netlify/functions/krofur-yfirlit.js');

let bilad = false;
const sala = (id, samtals, o) => Object.assign({ id, num: 'R-' + id, customer_nafn: 'Kúnni', customer_kt: '3333333339', samtals, greitt_med: 'reikningur', invoiced_at: null, created_at: '2026-03-01T10:00:00Z' }, o);
const GOGN = {
  solur: [sala(1, 10000), sala(2, 20000), sala(3, 40000)],
  v_krafa_ogreidd: [{ id: 2, num: 'R-2', customer_nafn: 'Kúnni', customer_kt: '3333333339', samtals: 20000, dags: '2026-03-01', krafa_sent_at: '2026-03-01T10:00:00Z', dagar: 30, i_bid: false }],
  invoices: [{ id: 1, tilvisun: '1', source: 'payday', customer_name: 'Félag A ehf.', kt_greidanda: '111111-1119', status: 'SENT', upphaed_total: 124000, hofudstoll: 100000,
    utgafudagur: '2026-10-01', gjalddagi: '2026-10-15', eindagi: '2026-10-25', greidsla_date: null, worksite_match: null }],
  customer_worksite_map: [{ worksite_name: 'Gata 1', customer_name: 'Allt annað', kt_greidanda: '1111111119', confidence: 'manual' }],
};
global.fetch = async (url, opts = {}) => {
  assert.equal(String(opts.method || 'GET').toUpperCase(), 'GET', 'prófið má aðeins lesa');
  const t = new URL(url).pathname.split('/').pop();
  if (bilad && t === 'v_krafa_ogreidd') return { ok: false, status: 500, headers: { get: () => null }, json: async () => ({}), text: async () => 'bilun' };
  const rows = GOGN[t] || [];
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => rows, text: async () => '' };
};
const saekja = async (q) => { const r = await H._innra({ httpMethod: 'GET', headers: {}, queryStringParameters: q }); assert.equal(r.statusCode, 200, r.body); return JSON.parse(r.body); };

test('óinnheimt Slökkvitækis er v_krafa_ogreidd, sama tala öll árin', async () => {
  for (const year of ['2025', '2026', '2027']) {
    const d = await saekja({ year });
    assert.equal(d.slokk.uncollected_total, 20000); assert.deepEqual(d.slokk.uncollected.map((r) => r.id), [2]);
  }
});

test('náist sýnin ekki er talan null með viðvörun, aldrei 0', async () => {
  bilad = true;
  try {
    const d = await saekja({ year: '2026' });
    assert.equal(d.slokk.uncollected_total, null);
    assert.ok(d.warnings.some((w) => /v_krafa_ogreidd/.test(w)), JSON.stringify(d.warnings));
  } finally { bilad = false; }
});

test('kennitala með bandstriki parast við verkstaðinn', async () => {
  assert.equal((await saekja({ year: '2026' })).rows[0].worksite, 'Gata 1');
});
