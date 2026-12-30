// Drög í Kröfu yfirliti → Payday Brunahólfs (30.12.2026). Gervigögn (kt, nöfn, upphæðir); netið er allt hermt, ekkert fer í Payday.
// Keyrsla: node --test test/payday-senda.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
process.env.PAYDAY_CLIENT_ID = 'c';
process.env.PAYDAY_CLIENT_SECRET = 's';
process.env.HUB_VORD_FRESTUR_MS = '300';
delete process.env.HUB_VORD_STIG;
delete process.env.URL;

const KT = '1111111119', LYKILL = 'draftinv|Prufugata 1|2026-12';
const PDF = async () => { const { PDFDocument } = require('pdf-lib'); const d = await PDFDocument.create(); d.addPage(); return Buffer.from(await d.save()); };
let DB, PD, KOLL, pdfBytes;
const svar = (j, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => j, text: async () => JSON.stringify(j), arrayBuffer: async () => j });

globalThis.fetch = async (input, init = {}) => {
  const u = new URL(String(input)), method = init.method || 'GET';
  if (u.host === 'api.payday.is') {
    if (/oauth|token/.test(u.pathname)) return svar({ accessToken: 't', expiresIn: 9999 });
    const slod = u.pathname.replace(/^\/api\/v1/, '');
    if (method === 'POST' && slod === '/invoices') {
      const form = init.body instanceof FormData;
      const data = JSON.parse(form ? init.body.get('data') : init.body);
      const hegdun = PD.svor.shift() || 'ok';
      KOLL.push({ data, skjal: form ? Buffer.from(await init.body.get('attachment1').arrayBuffer()) : null });
      if (hegdun === 'slitnar') { PD.invoices.push({ id: 'ny', number: 500, status: data.status, reference: data.reference, amountIncludingVat: 124000, customer: { ssn: KT } }); throw new Error('socket hang up'); }
      if (hegdun === 'xml') return svar({ message: 'Customer does not accept electronic invoices' }, 400);
      const ny = { id: 'ny', number: data.status === 'DRAFT' ? null : 500, status: data.status, reference: data.reference, amountIncludingVat: 124000, customer: { ssn: KT } };
      PD.invoices.push(ny);
      return svar(ny);
    }
    if (method === 'POST') throw new Error('óvænt skrif í Payday: ' + slod);
    if (slod === '/invoices') return PD.nidri ? svar({}, 500) : svar({ invoices: PD.invoices });
    if (slod.startsWith('/invoices/')) { const i = PD.invoices.find((x) => x.id === slod.slice(10)); return i ? svar(i) : svar({}, 404); }
    if (slod.startsWith('/customers/')) return svar(PD.customer);
    throw new Error('óþekkt ' + slod);
  }
  if (u.pathname.startsWith('/storage/')) return svar(pdfBytes);
  const tafla = u.pathname.replace('/rest/v1/', '');
  const passar = (r) => [...u.searchParams].every(([k, v]) => (v.startsWith('eq.') ? String(r[k]) === v.slice(3) : v.startsWith('lt.') ? String(r[k]) < v.slice(3) : true));
  const radir = DB[tafla] || (DB[tafla] = []);
  if (method === 'GET') return svar(radir.filter(passar).map((r) => ({ ...r })));
  const body = init.body ? JSON.parse(init.body) : null;
  if (tafla === 'rpc/ky_wf_merge') { const m = DB.krofur_yfirlit_meta[0]; m.wf_state = { ...m.wf_state, ...body.p_patch }; return svar(m.wf_state); }
  if (method === 'POST') { if (tafla === 'app_kv' && radir.some((r) => r.key === body.key)) return svar({}, 409); radir.push(body); return svar([body]); }
  const hit = radir.filter(passar);
  if (method === 'DELETE') { DB[tafla] = radir.filter((r) => !hit.includes(r)); return svar([]); }
  hit.forEach((r) => Object.assign(r, body));
  return svar(hit);
};

const F = require('../netlify/functions/payday-senda.js');
const kalla = async (b) => { const r = await F._innra({ httpMethod: 'POST', body: JSON.stringify({ inv_key: LYKILL, upphaed: 124000, kt: KT, ...b }) }); return { status: r.statusCode, ...JSON.parse(r.body) }; };
const STOFNA = { action: 'stofna', ham: 'drog', dags: '2099-12-31', gjalddagi: '2099-12-31', eindagi: '2100-01-15', skjol: ['sb:a.pdf'], by: 'Próf' };

test.beforeEach(async () => {
  pdfBytes = pdfBytes || await PDF();
  KOLL = [];
  PD = { invoices: [], svor: [], nidri: false, customer: { id: 'k1', ssn: KT, name: 'Prufa ehf.', email: 'bokhald@prufa.test', sendElectronicInvoices: true } };
  DB = {
    invoice_drafts: [{ id: 7, worksite_name: 'Prufugata 1', work_month: '2026-12', status: 'draft', kennitala: '111111-1119', customer_name: 'Prufa ehf.', net_an_vsk: 100000, total_m_vsk: 124000, payday_invoice_id: null }],
    krofur_yfirlit_meta: [{ inv_key: LYKILL, sent: false, wf_state: { confirmed: true } }],
    customer_worksite_map: [], payday_vidskiptavinir: [{ ssn: KT, payday_id: 'k1' }], app_kv: [],
    efnislisti_documents: [{ worksite_name: 'Prufugata 1', work_month: '2026-12', drive_file_id: 'sb:a.pdf', doc_type: 'efnislisti_timabok_pdf', title: 'a' },
      { worksite_name: 'Prufugata 1', work_month: '2026-12', drive_file_id: 'sb:b.pdf', doc_type: 'vidhengi', title: 'b' },
      { worksite_name: 'Prufugata 1', work_month: '2026-12', drive_file_id: 'sb:innra.pdf', doc_type: 'innra', title: 'innra' }],
  };
});

test('óinnskráður fær 401 og ekkert fer í Payday', async () => {
  const r = await F.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ inv_key: LYKILL, upphaed: 124000, ...STOFNA }) });
  assert.equal(r.statusCode, 401);
  assert.equal(KOLL.length, 0);
});

test('athuga stofnar ekkert og skilar greiðanda, upphæð og dagsetningum', async () => {
  const r = await kalla({ action: 'athuga' });
  assert.equal(r.status, 200, r.error);
  assert.equal(r.greidandi, 'Prufa ehf.');
  assert.equal(r.total, 124000);
  assert.deepEqual(r.vidvaranir, []);
  assert.equal(KOLL.length, 0);
  assert.equal(DB.app_kv.filter((x) => String(x.key).startsWith('payday_senda')).length, 0);
});

test('drög: DRAFT, ein lína án vsk, enginn póstur og enginn rafrænn reikningur, fylgiskjalið með', async () => {
  const r = await kalla(STOFNA);
  assert.equal(r.status, 200, r.error);
  const { data, skjal } = KOLL[0];
  assert.equal(data.status, 'DRAFT');
  assert.equal(data.sendEmail, false);
  assert.equal(data.createElectronicInvoice, false);
  assert.deepEqual(data.lines, [{ description: 'Útseld vinna og efni', quantity: 1, unitPriceExcludingVat: 100000, vatPercentage: 24, discountPercentage: 0 }]);
  assert.equal(data.reference, 'Prufugata 1');
  assert.equal(skjal.subarray(0, 4).toString(), '%PDF');
  const m = DB.krofur_yfirlit_meta[0];
  assert.equal(m.sent, true);
  assert.equal(m.wf_state.payday.stada, 'DRAFT');
  assert.equal(m.wf_state.confirmed, true, 'fyrri merki haldast');
  assert.equal(DB.app_kv.filter((x) => String(x.key).startsWith('payday_senda')).length, 0, 'frátekt losuð');
});

test('krafa: SENT með póst og rafrænum reikningi; hafni móttakandinn rafrænum fer hún án hans', async () => {
  PD.svor = ['xml'];
  const r = await kalla({ ...STOFNA, ham: 'krafa' });
  assert.equal(r.status, 200, r.error);
  assert.equal(KOLL.length, 2);
  assert.equal(KOLL[0].data.createElectronicInvoice, true);
  assert.equal(KOLL[1].data.createElectronicInvoice, false);
  assert.equal(KOLL[1].data.status, 'SENT');
  assert.equal(KOLL[1].data.sendEmail, true);
  assert.equal(r.an_rafraens, true);
});

test('tvö PDF eru sameinuð í eitt fylgiskjal; innra skjal kemst aldrei út', async () => {
  await kalla({ ...STOFNA, skjol: ['sb:a.pdf', 'sb:b.pdf'] });
  const { PDFDocument } = require('pdf-lib');
  assert.equal((await PDFDocument.load(KOLL[0].skjal)).getPageCount(), 2);
  DB.krofur_yfirlit_meta[0].wf_state = {}; PD.invoices = [];
  const r = await kalla({ ...STOFNA, skjol: ['sb:innra.pdf'] });
  assert.equal(r.status, 400);
  assert.equal(KOLL.length, 1);
});

test('bókarinn er þegar búinn að skrá sömu upphæð: stöðvað; ógiltur reikningur stöðvar ekki', async () => {
  PD.invoices = [{ id: 'g', number: 408, status: 'SENT', reference: 'annað', amountIncludingVat: 124001, customer: { ssn: KT } }];
  const r = await kalla(STOFNA);
  assert.equal(r.gate, 'til');
  assert.match(r.error, /R-408/);
  assert.equal(KOLL.length, 0);
  PD.invoices[0].status = 'CANCELLED';
  assert.equal((await kalla(STOFNA)).status, 200);
});

test('tveir smellir og endurtekning eftir óvíst svar stofna aldrei tvo reikninga', async () => {
  const tveir = await Promise.all([kalla(STOFNA), kalla(STOFNA)]);
  assert.deepEqual(tveir.map((x) => x.status).sort(), [200, 409]);
  assert.equal(KOLL.length, 1);
  // Tengingin slitnar en Payday bjó reikninginn til.
  PD.invoices = []; KOLL = []; DB.krofur_yfirlit_meta[0].wf_state = {}; PD.svor = ['slitnar'];
  assert.equal((await kalla(STOFNA)).gate, 'ovist');
  assert.equal((await kalla(STOFNA)).gate, 'fratekid', 'strax aftur: enn frátekið');
  DB.app_kv.find((x) => x.key === 'payday_senda|7').updated_at = '2020-01-01T00:00:00.000Z';
  assert.equal((await kalla(STOFNA)).gate, 'til', 'eftir 3 mín er gáð í Payday og reikningurinn fundinn');
  assert.equal(KOLL.length, 1);
});

test('náist ekki að gá í Payday fer ekkert og frátektin losnar', async () => {
  PD.nidri = true;
  const r = await kalla(STOFNA);
  assert.equal(r.status, 502);
  assert.equal(KOLL.length, 0);
  assert.equal(DB.app_kv.filter((x) => String(x.key).startsWith('payday_senda')).length, 0);
});

test('drögin sjálf stöðva: breytt upphæð, ósamræmi í vsk, tvær kennitölur, geymslufé, þegar tengt', async () => {
  const breyta = async (b, kall = {}) => { const g = { ...DB.invoice_drafts[0] }; Object.assign(DB.invoice_drafts[0], b); const r = await kalla({ ...STOFNA, ...kall }); DB.invoice_drafts[0] = g; return r.gate; };
  assert.equal(await breyta({}, { upphaed: 120000 }), 'breytt');
  assert.equal(await breyta({ net_an_vsk: 90000 }), 'upphaed');
  assert.equal(await breyta({ kennitala: null }, { kt: '' }), 'kt');
  assert.equal(await breyta({ payday_invoice_id: 5 }), 'tengt');
  assert.equal(await breyta({ merged_into: '2026-11' }), 'stada');
  DB.customer_worksite_map = [{ worksite_name: 'Prufugata 1', kt_greidanda: '222222-2229' }];
  assert.equal(await breyta({}), 'kt');
  DB.customer_worksite_map = [{ worksite_name: 'Prufugata 1', kt_greidanda: '111111-1119', retention_pct: 5 }];
  assert.equal(await breyta({}), 'geymslufe');
  assert.equal(KOLL.length, 0);
});

test('dagsetningar: mánaðarlok verksins, aldrei gjalddagi í fortíð; röng röð stöðvuð', async () => {
  assert.deepEqual(F.dagsetningar('2026-12', '2026-12-30'), { dags: '2026-12-31', gjalddagi: '2026-12-31', eindagi: '2027-01-15' });
  assert.deepEqual(F.dagsetningar('2026-11', '2026-12-30'), { dags: '2026-11-30', gjalddagi: '2026-12-30', eindagi: '2027-01-14' });
  assert.equal((await kalla({ ...STOFNA, eindagi: '2099-12-01' })).status, 400);
  assert.equal((await kalla({ ...STOFNA, dags: '2099-02-31' })).status, 400);
});
