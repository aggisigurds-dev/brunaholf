// Hrátölur Bókhaldsins (19.12.2026): mánaðarsummur hrátöflunnar VERÐA að vera sömu tölur og Rekstrarskýrslan (R.arid) sýnir.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const H = require('../netlify/functions/_bok-hragogn');
const R = require('../netlify/functions/_rekstur');

const s = (id, o) => Object.assign({ id, num: 'R-' + id, status: 'final', is_credit: false, credit_of: null, upphaed_an_vsk: 1000, samtals: 1240, vsk_upphaed: 240, created_at: '2026-06-10T10:00:00Z' }, o);
const SOLUR = [
  s(1, {}),
  s(2, { created_at: '2026-07-02T10:00:00Z', upphaed_an_vsk: 5000, samtals: 6200 }),
  s(3, { is_credit: true, credit_of: 2, created_at: '2026-08-01T10:00:00Z', upphaed_an_vsk: -2000, samtals: -2480 }), // kredit fylgir júlí
  s(4, { status: 'void', created_at: '2026-07-05T10:00:00Z', upphaed_an_vsk: 3000, samtals: 3720 }),
  s(5, { is_credit: true, credit_of: 4, created_at: '2026-07-06T10:00:00Z', upphaed_an_vsk: -3000, samtals: -3720 }), // kredit á void-sölu
  s(6, { status: 'void', is_credit: true, credit_of: 1, created_at: '2026-06-11T10:00:00Z', upphaed_an_vsk: -1000, samtals: -1240 }),
  s(7, { status: 'drog', created_at: '2026-09-01T10:00:00Z' }),
  s(8, { is_credit: true, credit_of: 99, created_at: '2026-09-03T10:00:00Z', upphaed_an_vsk: -400, samtals: -496 }), // frumsala 2025
];
const FRUM = [{ id: 99, num: 'R-99', created_at: '2025-12-20T10:00:00Z' }];
const VOID = [4, 6];

test('hrátaflan leggst upp í mánuði Rekstrarskýrslunnar upp á krónu', () => {
  const h = H.solurAr(2026, SOLUR, VOID, FRUM);
  const g = { solur: SOLUR, voidIds: VOID, frumsolur: FRUM, timavera: [], pricing: [], ajour: [], holeRates: [], stolpi: [], vorur: [], verkbeidnir: [], verklidur: [], uttektir: [], paydaySl: [], sentMeta: [], drog: [], paydayBh: [] };
  const a = R.arid(2026, '2026-12-31', g);
  assert.deepStrictEqual(h.manudir, a.sl.tekjur.slice(0, 12));
  assert.strictEqual(h.tekjur, a.sl.tekjur[12]);
  assert.strictEqual(h.tekjur, 4000);   // 1000 + 5000 − 2000
});

test('hver röð fær já/nei og ástæðu; brúin skýrir muninn án afgangs', () => {
  const h = H.solurAr(2026, SOLUR, VOID, FRUM);
  const r = (id) => h.radir.find((x) => x.id === id);
  assert.strictEqual(r(3).telst, true); assert.strictEqual(r(3).dags_tekna, '2026-07-02');
  assert.match(r(5).astaeda, /bakfærða sölu/);
  assert.match(r(6).astaeda, /Bakfærð kreditnóta/);
  assert.match(r(7).astaeda, /Drög/);
  assert.match(r(8).astaeda, /2025/);
  assert.strictEqual(h.bru.oskyrt, 0);
  assert.strictEqual(h.bru.kredit_a_ogilda_an, 3000);
  assert.strictEqual(h.bru.ogild_kredit_an, 1000);
});

test('Teya: endurgreiðsla fær neikvætt formerki; fyrir yfirtöku merkt', () => {
  const t = H.teyaAr([{ tegund: 'REFUND', upphaed: 500, faersludagur: '2026-08-20', stada: 'nytt' }, { tegund: 'PAYMENT', upphaed: 900, faersludagur: '2026-02-01', stada: 'nytt' }]);
  assert.strictEqual(t.find((x) => x.tegund === 'Endurgreiðsla').upphaed, -500);
  assert.strictEqual(t.find((x) => x.tegund === 'Greiðsla').fyrir_yfirtoku, true);
});

test('Brunahólf: Landsbanka-afrit telst aldrei', () => {
  const r = H.reikningarAr(2026, [{ source: 'payday', utgafudagur: '2026-03-01', hofudstoll: 100 }, { source: 'landsbankinn_krafnir', utgafudagur: null, gjalddagi: '2026-03-10', hofudstoll: 100 }]);
  assert.strictEqual(r.tekjur, 100);
  assert.strictEqual(r.radir.filter((x) => x.telst).length, 1);
});

test('Slökkvitæki Payday-spegill: sama reikningalögun og Brunahólf', () => {
  const r = H.paydaySlokkAr(2026, [
    { number: '613', created_date: '2026-12-19', due_date: '2026-12-26', customer_name: 'E - fasteignafélag ehf.', kt: '6302161680',
      amount_ex: 48065, amount_total: 59600, status: 'SENT', paid_date: null, reference: 'R-001657' },
    { number: '10', created_date: '2026-03-01', due_date: '2026-03-10', customer_name: 'A ehf.', kt: '1111111119',
      amount_ex: 1000, amount_total: 1240, status: 'PAID', paid_date: '2026-03-05', reference: 'R-000010' },
    { number: '11', created_date: '2026-03-02', due_date: '2026-03-11', customer_name: 'A ehf.', kt: '1111111119',
      amount_ex: -200, amount_total: -248, status: 'CREDIT', paid_date: null, reference: 'R-000010' },
    { number: '9', created_date: '2025-12-31', due_date: '2026-01-07', customer_name: 'Gamalt ehf.', kt: '2222222229',
      amount_ex: 500, amount_total: 620, status: 'PAID', paid_date: '2026-01-02', reference: 'R-000009' },
  ]);
  assert.deepStrictEqual(Object.keys(r.radir[0]).sort(), ['an_vsk', 'astaeda', 'dags', 'fylgiskjol', 'gjalddagi', 'greitt', 'kt', 'payday_id', 'pdf_url', 'reference', 'samtals', 'stada', 'telst', 'tilvisun', 'uppruni', 'vidskiptavinur'].sort());
  const mars = r.radir.find((x) => x.dags === '2026-03-01');
  assert.strictEqual(mars.tilvisun, '10 · R-000010');
  assert.strictEqual(mars.vidskiptavinur, 'A ehf.');
  assert.strictEqual(mars.kt, '1111111119');
  assert.strictEqual(mars.an_vsk, 1000);
  assert.strictEqual(mars.samtals, 1240);
  assert.strictEqual(mars.stada, 'PAID');
  assert.strictEqual(mars.greitt, '2026-03-05');
  assert.strictEqual(mars.gjalddagi, '2026-03-10');
  assert.strictEqual(mars.uppruni, 'payday');
  assert.strictEqual(mars.telst, true);
  const kredit = r.radir.find((x) => x.stada === 'CREDIT');
  assert.strictEqual(kredit.an_vsk, -200);
  assert.strictEqual(kredit.telst, true);
  const gamalt = r.radir.find((x) => x.dags === '2025-12-31');
  assert.strictEqual(gamalt.telst, false);
  assert.match(gamalt.astaeda, /Annað ár/);
  assert.strictEqual(r.manudir[2], 800);
  assert.strictEqual(r.manudir[11], 48065);
  assert.strictEqual(r.tekjur, 48865);
  assert.strictEqual(r.radir[0].dags, '2026-12-19');
});

test('Brunahólf: PDF úr payday_skjol, annars Payday; fylgiskjöl sér', () => {
  const radir = H.reikningarAr(2026, [
    { id: 10, source: 'payday', tilvisun: '402', utgafudagur: '2026-11-01', hofudstoll: 100 },
    { id: 11, source: 'payday', tilvisun: '403', utgafudagur: '2026-11-02', hofudstoll: 200 },
    { id: 12, source: 'landsbankinn_krafnir', tilvisun: '403', utgafudagur: null, gjalddagi: '2026-11-10', hofudstoll: 200 },
  ]).radir;
  H.festaBhSkjol(radir, [
    { id: 459, invoice_id: 10, tegund: 'reikningur', skraarnafn: 'reikningur-402.pdf' },
    { id: 465, invoice_id: 10, tegund: 'fylgiskjal', skraarnafn: 'Heklureitur - Efnislisti - Nóvember 2026.pdf' },
    { id: 463, invoice_id: 10, tegund: 'fylgiskjal', skraarnafn: 'Heklureitur - Tímaskýrsla - Nóvember 2026.pdf' },
    { id: 1, invoice_id: 10, tegund: 'kannad', skraarnafn: null },
  ]);
  const a = radir.find((x) => x.tilvisun === '402');
  const b = radir.find((x) => x.id === 11);
  const c = radir.find((x) => x.id === 12);
  assert.strictEqual(a.pdf_url, '/api/payday-skjol?skra=459');
  assert.deepStrictEqual(a.fylgiskjol.map((x) => x.nafn), ['Heklureitur - Efnislisti - Nóvember 2026.pdf', 'Heklureitur - Tímaskýrsla - Nóvember 2026.pdf']);
  assert.strictEqual(b.pdf_url, '/api/payday-invoice-pdf?tilvisun=403');
  assert.deepStrictEqual(b.fylgiskjol, []);
  assert.strictEqual(c.pdf_url, null);
});

test('Slökkvitæki: PDF úr customer_documents og fylgiskjal úr document_pairs', () => {
  const radir = H.paydaySlokkAr(2026, [
    { payday_id: 'aaa', number: '613', created_date: '2026-12-19', reference: 'R-001657', amount_ex: 100, amount_total: 124, status: 'SENT' },
    { payday_id: 'bbb', number: '614', created_date: '2026-12-19', reference: 'R-009999', amount_ex: 50, amount_total: 62, status: 'SENT' },
  ]).radir;
  H.festaSlokkSkjol(radir, {
    solur: [{ id: 1670, num: 'R-001657', dk_invoice_id: 'aaa' }],
    docs: [
      { id: 14291, invoice_number: 'R-001657', doc_type: 'reikningur', file_name: null, storage_path: 'samningar/company_attachments/2031/R-001657.pdf', drive_file_id: 'drv1' },
      { id: 14290, invoice_number: 'R-001657', doc_type: 'uttektarskyrsla', file_name: null, storage_path: null, drive_file_id: 'drv-report' },
    ],
    pairs: [{ solur_id: 1670, report_doc_id: 14290, invoice_doc_id: 14291, service_type: 'uttekt' }],
  }, 'https://example.supabase.co', (r) => ({ reference: r.reference, payday_id: r.payday_id }));
  const med = radir.find((x) => x.reference === 'R-001657');
  const an = radir.find((x) => x.reference === 'R-009999');
  assert.strictEqual(med.pdf_url, 'https://example.supabase.co/storage/v1/object/public/samningar/company_attachments/2031/R-001657.pdf');
  assert.strictEqual(med.fylgiskjol[0].nafn, 'Úttektarskýrsla');
  assert.strictEqual(med.fylgiskjol[0].url, 'https://drive.google.com/file/d/drv-report/view');
  assert.strictEqual(an.pdf_url, 'https://slokkvitaeki.netlify.app/api/payday-reikningur-pdf?num=R-009999');
  assert.deepStrictEqual(an.fylgiskjol, []);
});

test('sölutegund hverrar raðar leggst upp í tegundir Rekstrarskýrslunnar', () => {
  const S = [s(1, { vidskiptategund: 'uttekt' }), s(2, { vidskiptategund: 'bud', upphaed_an_vsk: 700 }), s(3, { vidskiptategund: 'brunakerfi', upphaed_an_vsk: 300 }),
    s(4, { is_credit: true, credit_of: 1, vidskiptategund: 'bud', upphaed_an_vsk: -200, created_at: '2026-07-01T10:00:00Z' })];
  const h = H.solurAr(2026, S, [], []);
  const g = { solur: S, voidIds: [], frumsolur: [], timavera: [], pricing: [], ajour: [], holeRates: [], stolpi: [], vorur: [], verkbeidnir: [], verklidur: [], uttektir: [], paydaySl: [], sentMeta: [], drog: [], paydayBh: [] };
  const a = R.arid(2026, '2026-12-31', g);
  for (const k of ['uttekt', 'kerfi', 'bud']) {
    const sum = h.radir.filter((r) => r.telst && R.solutegund(r.tegund) === k).reduce((x, r) => x + r.an_vsk, 0);
    assert.strictEqual(sum, a.sl.tegundir[k][12], k);
  }
});

test('vorutexti: sama vara lögð saman, afsláttartexti af, magn 1 sleppt, allar þrjár línugerðir', () => {
  const { vorutexti } = require('../netlify/functions/_bok-hragogn');
  assert.strictEqual(vorutexti([{ qty: 1, desc: 'Hleðsla 6L · −10% afsl.' }, { qty: 1, desc: 'Hleðsla 6L · −10% afsl.' }, { qty: 1, desc: 'Teppi' }]), '2 × Hleðsla 6L · Teppi');
  assert.strictEqual(vorutexti([{ lysing: 'CO2 pr. kg', magn: 2.2 }, { lysing: '', ath: 'Aðeins athugasemd', magn: 1 }]), '2,2 × CO2 pr. kg · Aðeins athugasemd');
  assert.strictEqual(vorutexti([{ desc: 'Skil', qty: -3 }]), '−3 × Skil');
  assert.strictEqual(vorutexti(null), '');
});

test('payday-pull: verk úr „Vegna …“ í lýsingu, annars tilvísun; línur í réttri röð', () => {
  const { mapVerk, mapLinur } = require('../netlify/functions/payday-pull');
  assert.strictEqual(mapVerk({ reference: '123', description: 'Sjá fylgiskjöl\n\nVegna 123, Prófgata 1 \n' }), '123, Prófgata 1');
  assert.strictEqual(mapVerk({ reference: 'Prófgata 2', description: 'Sjá fylgiskjöl' }), 'Prófgata 2');
  assert.strictEqual(mapVerk({}), null);
  assert.deepStrictEqual(mapLinur([{ position: 2, description: 'B', quantity: 1 }, { position: 1, description: 'A', quantity: 2 }, { position: 3 }]).map((l) => l.lysing), ['A', 'B']);
});
