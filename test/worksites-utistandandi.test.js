// Próf: heildartölur /api/worksites telja hvern reikning einu sinni og virða merkingarnar greitt/falið
// (krofur_yfirlit_meta). Gerviþjónn hermir PostgREST — ekkert fer í lifandi grunn.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../netlify/functions/worksites.js');

const reikn = (id, o = {}) => Object.assign({
  id, tilvisun: 'R-' + id, source: 'payday', customer_name: 'Félag A', hofudstoll: 1000, status: 'SENT',
  gjalddagi: '2026-10-01', greidsla_date: null, worksite_match: null, kt_greidanda: null,
}, o);

const GOGN = {
  timavera_entries: [
    { id: 1, project: 'Gata 1', hours: 10, date: '2026-09-01', employee: 'A' },
    { id: 2, project: 'Gata 2', hours: 5, date: '2026-09-02', employee: 'A' },
  ],
  invoices: [reikn(1), reikn(2, { hofudstoll: 500 }), reikn(3, { hofudstoll: 7000 }), reikn(4, { hofudstoll: 300, status: 'PAID' }),
    // R-5 er jafnaður út af kreditreikningnum R-6
    reikn(5, { hofudstoll: 20000, kt_greidanda: '1111111111' }), reikn(6, { hofudstoll: -20000, status: 'CREDIT', kt_greidanda: '1111111111' })],
  // sami greiðandi á báðum verkstöðum: hver reikningur hans hangir á báðum
  customer_worksite_map: [
    { worksite_name: 'Gata 1', customer_name: 'Félag A', retention_pct: 0, confidence: 'auto' },
    { worksite_name: 'Gata 2', customer_name: 'Félag A', retention_pct: 0, confidence: 'auto' },
  ],
  krofur_yfirlit_meta: [{ inv_key: 'payday|R-3' }],
  worksite_status: [], ajour_registrations: [], bank_transactions: [], project_aliases: [], email_digest: [], customer_info: [],
};

global.fetch = async (url, opts = {}) => {
  assert.equal(String(opts.method || 'GET').toUpperCase(), 'GET', 'prófið má aðeins lesa');
  const tafla = new URL(url).pathname.split('/').pop();
  const rows = GOGN[tafla];
  assert.ok(rows, 'óþekkt tafla: ' + tafla);
  return {
    ok: true, status: 200,
    headers: { get: (h) => (h.toLowerCase() === 'content-range' ? `0-${rows.length - 1}/${rows.length}` : null) },
    json: async () => rows, text: async () => '',
  };
};

async function saekja(q) {
  const r = await W._innra({ httpMethod: 'GET', queryStringParameters: q });
  assert.equal(r.statusCode, 200, r.body);
  return JSON.parse(r.body);
}

test('heildin telur hvern reikning einu sinni og sleppir þeim sem merktir eru greiddir, faldir eða kreditfærðir', async () => {
  const d = await saekja({ year: '2026' });
  assert.equal(d.summary.total_unpaid, 1500);      // R-1 + R-2; R-3 falinn/greiddur, R-4 PAID, R-5 kreditfærður
  assert.equal(d.summary.total_invoiced, 8800);    // sex línur, hver einu sinni (20.000 og -20.000 jafnast)
  // hver verkstaður sýnir áfram alla reikninga greiðandans, en merkti reikningurinn telst ekki ógreiddur
  for (const w of d.worksites) { assert.equal(w.invoice_count, 6); assert.equal(w.invoice_unpaid, 1500); }
});

test('?tolur=1 skilar sömu heildartölum', async () => {
  const d = await saekja({ year: '2026', tolur: '1' });
  assert.equal(d.summary.total_unpaid, 1500);
  assert.equal(d.summary.total_invoiced, 8800);
});
