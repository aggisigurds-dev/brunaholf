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
  { payday_id: 'aaa', number: '613', created_date: '2026-12-19', due_date: '2026-12-26', customer_name: 'E ehf.', kt: '6302161680',
    amount_ex: 48065, amount_total: 59600, status: 'SENT', paid_date: null, reference: 'R-001657' },
];
const SVAR_BH = [
  { id: 77, tilvisun: '901', customer_name: 'Bruni ehf.', kt_greidanda: '5204172300', utgafudagur: '2026-03-01', gjalddagi: '2026-03-15',
    hofudstoll: 1000, upphaed_total: 1240, status: 'PAID', greidsla_date: '2026-03-10', source: 'payday' },
];
const SVAR_SKJOL = [
  { id: 501, invoice_id: 77, tilvisun: '901', tegund: 'reikningur', skraarnafn: 'reikningur-901.pdf' },
  { id: 502, invoice_id: 77, tilvisun: '901', tegund: 'fylgiskjal', skraarnafn: 'Efnislisti.pdf' },
];
const SVAR_SOLUR_SKJOL = [{ id: 1670, num: 'R-001657', dk_invoice_id: 'aaa' }];
const SVAR_DOCS = [
  { id: 14291, invoice_number: 'R-001657', doc_type: 'reikningur', file_name: null, storage_path: 'samningar/R-001657.pdf', drive_file_id: null, is_duplicate: false },
  { id: 14290, invoice_number: 'R-001657', doc_type: 'brunakerfi', file_name: null, storage_path: 'samningar/skyrsla.pdf', drive_file_id: null, is_duplicate: false },
];
const SVAR_PAIRS = [{ solur_id: 1670, report_doc_id: 14290, invoice_doc_id: 14291, service_type: 'brunakerfi' }];

const sott = [];
let linuVilla = false, efni = null;
const fyrri = global.fetch;
global.fetch = async (url) => {
  const u = decodeURIComponent(String(url));
  sott.push(u);
  let body = [];
  if (u.includes('/payday_linur?') && linuVilla) return { ok: false, status: 500, headers: { get: () => null }, text: async () => 'bilað', json: async () => ({}) };
  if (u.includes('/payday_linur?')) body = [{ tilvisun: '901', linur: [{ lysing: 'Kragi 55mm', magn: 6 }], verk: 'Prófgata 1', efnislisti: efni }];
  if (u.includes('/payday_invoices_slokk?')) body = SVAR_SLOKK;
  else if (u.includes('/invoices?')) body = SVAR_BH;
  else if (u.includes('/payday_skjol?')) body = SVAR_SKJOL;
  else if (u.includes('/solur?') && u.includes('dk_invoice_id=in.')) body = SVAR_SOLUR_SKJOL;
  else if (u.includes('/solur?') && u.includes('num=in.')) body = SVAR_SOLUR_SKJOL;
  else if (u.includes('/customer_documents?') && u.includes('doc_type=eq.reikningur')) body = SVAR_DOCS.filter((d) => d.doc_type === 'reikningur');
  else if (u.includes('/customer_documents?') && u.includes('id=in.')) body = SVAR_DOCS.filter((d) => d.id === 14290);
  else if (u.includes('/document_pairs?')) body = SVAR_PAIRS;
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
  assert.strictEqual(j.radir[0].pdf_url, 'https://example.supabase.co/storage/v1/object/public/samningar/R-001657.pdf');
  assert.strictEqual(j.radir[0].fylgiskjol[0].nafn, 'Brunakerfi');
  assert.ok(sott.some((u) => u.includes('/payday_invoices_slokk?') && u.includes('created_date=gte.2026-01-01') && u.includes('created_date=lte.2026-12-31') && u.includes('order=id.asc')));
  assert.ok(sott.some((u) => u.includes('/customer_documents?')));
  assert.ok(sott.some((u) => u.includes('/document_pairs?')));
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
    assert.strictEqual(j.radir[0].pdf_url, '/api/payday-skjol?skra=501');
    assert.strictEqual(j.radir[0].fylgiskjol[0].nafn, 'Efnislisti.pdf');
    assert.ok(sott.some((u) => u.includes('/invoices?') && u.includes('select=id,') && u.includes('order=id.asc')));
    assert.ok(sott.some((u) => u.includes('/payday_skjol?')));
    assert.ok(!sott.some((u) => u.includes('/payday_invoices_slokk?')));
  }
});

test('Hrágagna-viðmótið sýnir Payday-töflu Slökkvitækja og sendir felag', () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/bokhald-hragogn.js'), 'utf8');
  assert.match(src, /slokkvitaeki: \[\['solur', 'Sölur úr appinu'\], \['stolpi', 'Stólpi \(eldra kerfið\)'\], \['teya', 'Teya posafærslur'\], \['reikningar', 'Reikningar \(Payday\)'\]/);
  assert.match(src, /tafla === 'banki' \|\| tafla === 'reikningar'/);
  assert.match(src, /payday_invoices_slokk/);
  assert.match(src, /\['pdf_url', 'Reikningur', 'skjol'\]/);
  assert.match(src, /\['fylgiskjol', 'Fylgiskjal', 'skjol'\]/);
  assert.match(src, /target="_blank" rel="noopener"/);
});

test('vörulínur Brunahólfs fylgja reikningnum; náist þær ekki standa upphæðirnar og svarið segir frá', async () => {
  let j = JSON.parse((await kalla({ tafla: 'reikningar', ar: '2026', felag: 'brunaholf' })).body);
  assert.strictEqual(j.radir[0].vorur, '6 × Kragi 55mm');
  assert.strictEqual(j.radir[0].verkstadur, 'Prófgata 1');
  efni = [{ lysing: 'Dagvinna', magn: 8.5, eining: 'klst' }, { lysing: 'Kítti', magn: 3 }];
  j = JSON.parse((await kalla({ tafla: 'reikningar', ar: '2026', felag: 'brunaholf' })).body);
  assert.strictEqual(j.radir[0].vorur, 'Dagvinna 8,5 klst · 3 × Kítti');
  efni = null;
  linuVilla = true;
  const svar = await kalla({ tafla: 'reikningar', ar: '2026', felag: 'brunaholf' });
  linuVilla = false;
  assert.strictEqual(svar.statusCode, 200);
  j = JSON.parse(svar.body);
  assert.strictEqual(j.radir[0].samtals, 1240);
  assert.strictEqual(j.linur_vantar, true);
});
