// Handler-próf fyrir /api/bok-hragogn: Slökkvitæki sækir payday_invoices_slokk, Brunahólf invoices óbreytt.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'prof-lykill';

const bok = require.resolve('../netlify/functions/_bok');
require.cache[bok] = { id: bok, filename: bok, loaded: true, exports: {
  krefjastStjornanda: async () => ({ nafn: 'Prófari' }),
  json: (status, body) => ({ statusCode: status, body: JSON.stringify(body) }),
  sbH: (extra) => Object.assign({ apikey: 'prof' }, extra || {}),
} };

const SVAR_SLOKK = [
  { number: '613', created_date: '2026-12-19', due_date: '2026-12-26', customer_name: 'E ehf.', kt: '6302161680',
    amount_ex: 48065, amount_total: 59600, status: 'SENT', paid_date: null, reference: 'R-001657' },
];
const SVAR_BH = [
  { tilvisun: '901', customer_name: 'Bruni ehf.', kt_greidanda: '5204172300', utgafudagur: '2026-03-01', gjalddagi: '2026-03-15',
    hofudstoll: 1000, upphaed_total: 1240, status: 'PAID', greidsla_date: '2026-03-10', source: 'payday' },
];

const sott = [];
const fyrri = global.fetch;
global.fetch = async (url) => {
  const u = String(url);
  sott.push(u);
  const slokk = u.includes('/payday_invoices_slokk?');
  const invoices = u.includes('/invoices?');
  const body = slokk ? SVAR_SLOKK : invoices ? SVAR_BH : [];
  return {
    ok: true, status: 200,
    headers: { get: (k) => (String(k).toLowerCase() === 'content-range' ? '0-' + (body.length - 1) + '/' + body.length : null) },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
};

const fall = require('../netlify/functions/bok-hragogn');
const kalla = (q) => (fall._innra || fall.handler)({ httpMethod: 'GET', queryStringParameters: q });

test.after(() => { global.fetch = fyrri; });

test('reikningar + felag slokkvitaeki sækir payday_invoices_slokk eftir created_date', async () => {
  sott.length = 0;
  const svar = await kalla({ tafla: 'reikningar', ar: '2026', felag: 'slokkvitaeki' });
  assert.strictEqual(svar.statusCode, 200);
  const j = JSON.parse(svar.body);
  assert.strictEqual(j.felag, 'slokkvitaeki');
  assert.strictEqual(j.tafla, 'reikningar');
  assert.strictEqual(j.radir[0].tilvisun, '613 · R-001657');
  assert.strictEqual(j.radir[0].an_vsk, 48065);
  assert.strictEqual(j.tekjur, 48065);
  assert.ok(sott.some((u) => u.includes('/payday_invoices_slokk?') && u.includes('created_date=gte.2026-01-01') && u.includes('created_date=lte.2026-12-31') && u.includes('order=id.asc')));
  assert.ok(!sott.some((u) => u.includes('/invoices?')));
});

test('reikningar án félags og með felag brunaholf heldur invoices-leiðinni', async () => {
  for (const q of [{ tafla: 'reikningar', ar: '2026' }, { tafla: 'reikningar', ar: '2026', felag: 'brunaholf' }]) {
    sott.length = 0;
    const svar = await kalla(q);
    assert.strictEqual(svar.statusCode, 200);
    const j = JSON.parse(svar.body);
    assert.strictEqual(j.felag, 'brunaholf');
    assert.strictEqual(j.radir[0].tilvisun, '901');
    assert.strictEqual(j.radir[0].uppruni, 'payday');
    assert.ok(sott.some((u) => u.includes('/invoices?') && u.includes('order=id.asc')));
    assert.ok(!sott.some((u) => u.includes('/payday_invoices_slokk?')));
  }
});

test('Hrágagna-viðmótið sýnir Payday-töflu Slökkvitækja og sendir felag', () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/bokhald-hragogn.js'), 'utf8');
  assert.match(src, /slokkvitaeki: \[\['solur', 'Sölur úr appinu'\], \['stolpi', 'Stólpi \(eldra kerfið\)'\], \['teya', 'Teya posafærslur'\], \['reikningar', 'Reikningar \(Payday\)'\]/);
  assert.match(src, /tafla === 'banki' \|\| tafla === 'reikningar'/);
  assert.match(src, /payday_invoices_slokk/);
});
