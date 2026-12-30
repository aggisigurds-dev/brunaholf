// Hreyfingaryfirlit bókhaldsins virðir handvirkt „✓ Greitt“ úr Kröfu yfirliti (15.12.2026, Agnar: „ósamræmi á hreyfingarlista“).
// Mælt þann dag: sami reikningur (Payday SENT, merktur greiddur handvirkt í krofur_yfirlit_meta) var greiddur á Hreyfingarlista verkkaupa en
// ógreiddur á Hreyfingaryfirliti bókhaldsins, svo staðan á sama fyrirtæki var tvær tölur. Prófið keyrir handlerinn með gervi-fetch á
// UPPDIKTUÐUM gögnum (engin raunveruleg kúnnanöfn eða upphæðir — repóið er opið).
'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL = 'https://x.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'x';
const H = require('../netlify/functions/hreyfingar');
const handler = H._innra || H.handler;

const KT = '5001010000';
const INV = [
  { id: 1, tilvisun: '101', kt_greidanda: KT, customer_name: 'Aðili A ehf.', utgafudagur: '2026-08-31', gjalddagi: '2026-09-07', hofudstoll: 800000, upphaed_total: 1000000, status: 'SENT', greidsla_date: null, source: 'payday' },
  { id: 2, tilvisun: '102', kt_greidanda: KT, customer_name: 'Aðili A ehf.', utgafudagur: '2026-11-18', gjalddagi: '2026-11-30', hofudstoll: 1600000, upphaed_total: 2000000, status: 'PAID', greidsla_date: '2026-12-01', source: 'payday' },
  { id: 3, tilvisun: '103', kt_greidanda: KT, customer_name: 'Aðili A ehf.', utgafudagur: '2026-11-20', gjalddagi: '2026-11-30', hofudstoll: 400000, upphaed_total: 500000, status: 'SENT', greidsla_date: null, source: 'payday' },
];

function gervifetch(meta) {
  return async (url) => {
    const u = String(url);
    const ok = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => JSON.stringify(b) });
    if (u.includes('/rest/v1/invoices')) return ok(INV);
    if (u.includes('/rest/v1/krofur_yfirlit_meta')) return meta === 'villa' ? { ok: false, status: 500, text: async () => 'boom', json: async () => ({}) } : ok(meta);
    return ok([]);   // bok_bankafaerslur: tómt
  };
}
async function keyra(meta) {
  const rett = global.fetch; global.fetch = gervifetch(meta);
  try {
    const r = await handler({ httpMethod: 'GET', headers: { host: 'x.invalid' }, queryStringParameters: {} });
    assert.equal(r.statusCode, 200);
    return JSON.parse(r.body).customers.find((c) => c.kt === KT);
  } finally { global.fetch = rett; }
}

test('án handvirkrar merkingar: SENT-reikningar teljast ógreiddir (óbreytt hegðun)', async () => {
  const c = await keyra([]);
  assert.equal(c.balance_today, 1000000 + 500000);          // 101 og 103 ógreiddir; 102 greiddur
  assert.equal(c.movements.filter((m) => m.via === 'handvirkt').length, 0);
});

test('handvirkt „✓ Greitt“ á SENT-reikning gefur greiðslulínu og stöðuna sem Hreyfingarlisti verkkaupa sýnir', async () => {
  const c = await keyra([{ inv_key: 'payday|101' }]);
  assert.equal(c.balance_today, 500000);                    // aðeins 103 er ógreiddur
  const g = c.movements.find((m) => m.via === 'handvirkt');
  assert.ok(g, 'handvirk greiðslulína vantar');
  assert.equal(g.kind, 'greidsla');
  assert.equal(g.ref, '101');
  assert.equal(g.delta, -1000000);
  assert.equal(g.date, '2026-09-07');                       // greiðsludagur óþekktur → gjalddagi, eins og í Hreyfingarlista verkkaupa
  assert.match(g.text, /Payday segir enn SENT/);
});

test('reikningur sem Payday segir greiddan fær EKKI aukagreiðslu þótt hann sé líka handmerktur', async () => {
  const c = await keyra([{ inv_key: 'payday|102' }]);
  assert.equal(c.movements.filter((m) => m.kind === 'greidsla' && m.ref === '102').length, 1);
  assert.equal(c.movements.find((m) => m.kind === 'greidsla' && m.ref === '102').via, 'payday');
  assert.equal(c.balance_today, 1500000);
});

test('lestur á meta bregst: Payday-staðan ein og sér ræður, síðan hrynur ekki', async () => {
  const c = await keyra('villa');
  assert.equal(c.balance_today, 1500000);
});

test('falinn reikningur er hvorki greiðsla né inneign; kredit umfram falda skuld er inneign (24.12.2026)', async () => {
  const kredit = (upph) => ({ id: 9, tilvisun: '109', kt_greidanda: KT, customer_name: 'Aðili A ehf.', utgafudagur: '2026-11-21', gjalddagi: '2026-11-30', hofudstoll: -upph / 1.25, upphaed_total: -upph, status: 'CREDIT', greidsla_date: null, source: 'payday' });
  const meta = [{ inv_key: 'payday|101', hidden: true }, { inv_key: 'payday|103', paid: true }];
  const svara = async (upph) => { INV.push(kredit(upph)); const rett = global.fetch; global.fetch = gervifetch(meta); try { return JSON.parse((await handler({ httpMethod: 'GET', headers: { host: 'x.invalid' }, queryStringParameters: {} })).body); } finally { global.fetch = rett; INV.pop(); } };
  const a = await svara(300000), c = a.customers.find((x) => x.kt === KT);
  assert.equal(c.balance_today, -300000); assert.equal(a.totals.inneign, 0, 'kúnninn skuldar enn 700.000 af falda reikningnum');
  assert.equal(c.paid, 2000000 + 500000); assert.equal(c.falid_kr, 1000000); assert.equal(c.falid_n, 1); assert.equal(c.n_payments, 2);
  assert.equal(a.totals.paid, 2500000); assert.equal(a.totals.falid_kr, 1000000);
  assert.equal((await svara(1200000)).totals.inneign, 200000);
});
