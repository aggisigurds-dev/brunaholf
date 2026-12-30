// Próf: hver útskattsfærsla Brunahólfs hefur hlekk á reikninginn sinn (16.12.2026, Verkefnalisti e75441a1).
// Keyrsla: node --test test/bok-yfirlit-hlekkur.test.js
//
// AF HVERJU: hlekkurinn var smíðaður úr invoices.payday_invoice_id, sem er tómur á öllum Payday-röðum speglsins, svo
// engin færsla hafði hlekk. Spegillinn ber auðkennið í payday_uuid. Gögnin hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert');

const RADIR = [
  { tilvisun: '901', customer_name: 'Prófun ehf', payday_uuid: '11111111-2222-3333-4444-555555555555', payday_invoice_id: null, utgafudagur: '2026-09-04', hofudstoll: 1000, upphaed_total: 1240 },
  { tilvisun: '902', customer_name: 'Annað ehf', payday_uuid: null, payday_invoice_id: null, utgafudagur: '2026-09-05', hofudstoll: 2000, upphaed_total: 2480 },
];
const SOLUR = [{ num: 'R-000901', customer_nafn: 'Prófun ehf', customer_id: 7, created_at: '2026-09-02', upphaed_an_vsk: 100, vsk_upphaed: 24, hidden: false }];
const spurt = [];
const bok = require.resolve('../netlify/functions/_bok');
require.cache[bok] = { id: bok, filename: bok, loaded: true, exports: {
  krefjastStjornanda: async () => ({ nafn: 'Prófari' }),
  json: (status, body) => ({ statusCode: status, body: JSON.stringify(body) }),
  sb: async (path) => {
    spurt.push(path);
    if (!/offset=0$/.test(path)) return [];
    if (path.startsWith('invoices?')) return RADIR;
    return path.startsWith('solur?select=num') ? SOLUR : [];
  },
} };
const fall = require('../netlify/functions/bok-yfirlit');

test('útskattsfærslur Brunahólfs bera hlekk á reikninginn úr Payday', async () => {
  const svar = await (fall._innra || fall.handler)({ httpMethod: 'GET', queryStringParameters: { ar: '2026', utskattur: '2026-09', felag: 'brunaholf' } });
  assert.strictEqual(svar.statusCode, 200);
  const { radir } = JSON.parse(svar.body);
  assert.deepStrictEqual(radir.map((r) => r.slod), [
    '/api/payday-invoice-pdf?tilvisun=901&uuid=11111111-2222-3333-4444-555555555555',
    '/api/payday-invoice-pdf?tilvisun=902',
  ]);
  assert.ok(spurt.some((p) => p.startsWith('invoices?') && p.includes('payday_uuid')), 'auðkennið er sótt');
});

// Sölur Slökkvitækja: hlekkurinn vísar á reikninginn (#sale/<num>), ekki á fyrirtækið (16.12.2026).
test('útskattsfærslur Slökkvitækja vísa á reikninginn sjálfan', async () => {
  const svar = await (fall._innra || fall.handler)({ httpMethod: 'GET', queryStringParameters: { ar: '2026', utskattur: '2026-09', felag: 'slokkvitaeki' } });
  assert.deepStrictEqual(JSON.parse(svar.body).radir.map((r) => r.slod), ['https://slokkvitaeki.netlify.app/#sale/R-000901']);
});
