// Uppgjör greiðandans á verkkaupa (/api/verkkaupar?name=) tengir drög við ENDURGERÐAN reikning eins og Kröfu yfirlit (15.12.2026).
// Mælt þann dag á raunverulegu fyrirtæki: Tímavera 214,6 klst en „Rukkaðir tímar" 48,7 — 165,6 klst á endurgerðum reikningi (ógiltur +
// kredit + nýr númer á eftir, 10 % lægri upphæð) vantaði, því uppgjörið paraði drög aðeins eftir nákvæmri upphæð og drögin stóðu í
// „draft" án payday_invoice_id. K.sjalfvirkTenging sá tenginguna þegar (regla 14.12.2026); uppgjörið notaði hana ekki.
// Gögnin eru uppdiktuð (engin raunveruleg nöfn, kennitölur eða upphæðir — repóið er opið).
//
// Keyrsla: node --test test/verkkaupar-endurgerdur-timar.test.js
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
delete process.env.HUB_STAFF_PASSWORD;

const { handler } = require('../netlify/functions/verkkaupar');

const KT = '0101012220', NM = 'Prufufélag ehf.', VERK = 'Prufustaður';
const pd = (id, nr, st, kr, extra) => Object.assign({ id, source: 'payday', tilvisun: nr, status: st, customer_name: NM, kt_greidanda: KT, upphaed_total: kr, hofudstoll: Math.round(kr / 1.24), gjalddagi: '2026-11-30', utgafudagur: '2026-11-18', greidsla_date: null, worksite_match: null }, extra || {});
const drog = (id, man, kr, klst, extra) => Object.assign({ id, worksite_name: VERK, work_month: man, customer_name: NM, kennitala: KT, status: 'draft', total_m_vsk: kr, hours_dagvinna: klst, hours_eftirvinna: 0, materials_total: 0, payday_invoice_id: null }, extra || {});

let INV, DROG, SKJOL = [];
global.fetch = async (url) => {
  const u = new URL(url), tafla = u.pathname.split('/').pop();
  const svar = (b) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => b, text: async () => JSON.stringify(b) });
  if (tafla === 'invoices') return svar(INV);
  if (tafla === 'invoice_drafts') return svar(DROG);
  if (tafla === 'payday_skjol') return svar(SKJOL);
  if (tafla === 'pricing_guide') return svar([{ customer_name: NM, worksite_name: VERK, kennitala: '010101-2220', dagvinna_rate: 9000 }]);
  if (tafla === 'timavera_entries') return svar([{ date: '2026-11-03', hours: 100, employee: 'Prufa', project: VERK }]);
  return svar([]);
};
const uppgjor = async () => {
  const r = await handler({ httpMethod: 'GET', headers: {}, body: null, queryStringParameters: { name: NM } });
  assert.equal(r.statusCode, 200);
  const b = JSON.parse(r.body);
  assert.ok(b.uppgjor && !b.uppgjor.villa, 'uppgjör vantar: ' + JSON.stringify(b.uppgjor));
  return b.uppgjor;
};

// Drögin: 1.000.000 kr, 100 klst. Ógiltur reikningur upp á krónu (500), kredit (501), endurgerður reikningur 90 % (502, greiddur).
const KEDJA = () => [
  pd(1, '500', 'CANCELLED', 1000000),
  pd(2, '501', 'CREDIT', -1000000),
  pd(3, '502', 'PAID', 900000, { greidsla_date: '2026-12-01' }),
];

test('endurgerður reikningur (10 % lægri) fær tímana úr drögunum — Rukkaðir tímar lesast við Tímaveru', async () => {
  INV = KEDJA(); DROG = [drog(10, '2026-11', 1000000, 100)];
  const u = await uppgjor();
  const r = u.reikningar.find((x) => x.tilvisun === '502');
  assert.ok(r, 'reikningur 502 í uppgjöri');
  assert.ok(r.drog, '502 á að bera drögin');
  assert.equal(r.drog.timar, 100);
  assert.equal(u.samtals.rukkadir_klst, 100);
  assert.equal(u.samtals.reikningar_an_draga, 0);
});

test('endurgerður reikningur fær fylgiskjal (Efnislista) ógilta reikningsins; ótengd drög eru boðin í ＋', async () => {
  INV = KEDJA(); DROG = [drog(10, '2026-11', 1000000, 100), drog(12, '2026-09', 70000, 5)];
  SKJOL = [
    { id: 9, invoice_id: 1, tegund: 'fylgiskjal', skraarnafn: 'Efnislisti.pdf', staerd: 10 },
    { id: 8, invoice_id: 1, tegund: 'reikningur', skraarnafn: 'reikningur-500.pdf', staerd: 10 },
    { id: 7, invoice_id: 3, tegund: 'reikningur', skraarnafn: 'reikningur-502.pdf', staerd: 10 },
  ];
  const u = await uppgjor();
  const r = u.reikningar.find((x) => x.tilvisun === '502');
  const fy = r.skjol.filter((x) => x.tegund === 'fylgiskjal');
  assert.equal(fy.length, 1, 'Efnislistinn af ógilta reikningnum');
  assert.match(fy[0].nafn, /úr ógiltum 500/);
  assert.equal(r.skjol.filter((x) => x.tegund === 'reikningur').length, 1, 'ógilti reikningurinn sjálfur er ekki afritaður á þann nýja');
  assert.deepEqual(u.otengd_drog.map((x) => x.id), [12], 'aðeins ótengd drög í ＋ (10 er tengt 502)');
  SKJOL = [];
});

test('án endurgerðar (ógilt og kreditfært, enginn nýr reikningur) → engin ágiskun, drögin tengjast engu', async () => {
  INV = KEDJA().slice(0, 2); DROG = [drog(10, '2026-11', 1000000, 100)];
  const u = await uppgjor();
  assert.equal(u.samtals.rukkadir_klst, 0);
});

test('nákvæm upphæðarpörun virkar áfram: reikningur með sömu upphæð og drög (staða invoiced)', async () => {
  INV = [pd(3, '600', 'PAID', 500000, { greidsla_date: '2026-12-01' })];
  DROG = [drog(11, '2026-10', 500000, 40, { status: 'invoiced' })];
  const u = await uppgjor();
  assert.equal(u.samtals.rukkadir_klst, 40);
});

test('beint payday_invoice_id gengur fyrir tengingunni', async () => {
  INV = KEDJA(); DROG = [drog(10, '2026-11', 1000000, 100, { status: 'invoiced', payday_invoice_id: 3 })];
  const u = await uppgjor();
  assert.equal(u.samtals.rukkadir_klst, 100);
});
