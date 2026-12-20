// Fjármála-yfirlit „Ósendar kröfur“ Brunahólfs = „Ósent“ (CG-02) á Kröfu yfirliti (15.12.2026).
// Mælt þann dag: Fjármála-yfirlit sýndi öll drög þrepi 2 (líka líðandi mánaðar) en Kröfu yfirlit sýndi drög LIÐINNA mánaða + unnin vinna
// án draga; drög líðandi mánaðar teljast þar í Áunnið. Prófið keyrir handlerinn með gervi-fetch á UPPDIKTUÐUM gögnum (engin raunveruleg
// kúnnanöfn eða upphæðir — repóið er opið) með sömu lögun og /api/krofu-yfirlit-bru og tryggir að talan sé sú sama og CG-02.
'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL = 'https://x.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'x';
const F = require('../netlify/functions/fjarmal-yfirlit');
const handler = F._innra || F.handler;

// tier2: drög liðinna mánaða 350.000 (3 drög, eitt án mánaðar eins og Payday-drög), líðandi mánaðar 730.000 (2 drög), eitt falið drag sem telst ekki.
const KY = {
  tier1: { debtors: [], total: 0, n: 0 },
  tier2: {
    total: 1080000, n: 5, debtor_count: 4,
    debtors: [
      { name: 'Aðili A', invoices: [{ worksite: 'Verkstaður A', work_month: '2026-10', amount: 200000 }, { worksite: 'Verkstaður B', work_month: '2026-11', amount: 100000 }] },
      { name: 'Aðili B', invoices: [{ customer: 'Aðili B', tilvisun: 'PD-1', amount: 50000 }] },
      { name: 'Aðili C', invoices: [{ worksite: 'Verkstaður D', work_month: '2026-12', amount: 700000 }, { worksite: 'Verkstaður E', work_month: '2026-12', amount: 30000 }] },
      { name: 'Aðili D', invoices: [{ worksite: 'Verkstaður F', work_month: '2026-06', amount: 999999, hidden: true }] },
    ],
  },
};

function gervifetch(cg) {
  return async (url) => {
    const u = String(url);
    const ok = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => JSON.stringify(b) });
    if (u.includes('/api/krofu-yfirlit-bru')) return ok(KY);
    if (u.includes('/rest/v1/cg_entries')) return ok(cg);
    return ok([]);                       // solur, invoices, drafts, meta, timavera, verk, fjarmal_live: tómt
  };
}
async function keyra(cg) {
  const rett = global.fetch; global.fetch = gervifetch(cg);
  try {
    const r = await handler({ httpMethod: 'GET', headers: { host: 'x.invalid' }, queryStringParameters: { month: '2026-12' } });
    assert.strictEqual(r.statusCode, 200, r.body);
    return JSON.parse(r.body);
  } finally { global.fetch = rett; }
}

test('Ósent = CG-02 úr Kröfu yfirliti, sundurliðað í drög liðinna mánaða + vinnu án draga', async () => {
  const d = await keyra([{ id: 'CG-02', value: '770000', updated_at: '2026-12-15T01:02:40Z' }, { id: 'CG-03', value: '900000', updated_at: '2026-12-15T01:02:39Z' }]);
  const o = d.bru_osent_ky;
  assert.strictEqual(o.kr, 770000, 'talan er SÚ SAMA og á Kröfu yfirliti');
  assert.strictEqual(o.heimild, 'kroufu-yfirlit-cg02');
  assert.strictEqual(o.drog_kr, 350000, 'drög liðinna mánaða, líka drag án mánaðar');
  assert.strictEqual(o.n, 3);
  assert.strictEqual(o.vinna_an_draga_kr, 420000);
  assert.strictEqual(o.list.reduce((a, x) => a + x.kr, 0), 770000, 'sundurliðunin stemmir við töluna');
  assert.strictEqual(o.aunnid_drog_kr, 730000, 'drög líðandi mánaðar eru í Áunnið, ekki í Ósent');
  assert.strictEqual(o.aunnid_drog_n, 2);
  assert.strictEqual(o.drog_kr + o.aunnid_drog_kr, d.bru_osendar.kr, 'tier2 = liðnir + líðandi mánuður: ekkert tvítalið, ekkert týnt, falin drög ekki með');
});

test('Vanti CG-02 eða sé hún eldri en drögin: aðeins drög liðinna mánaða og viðvörun, aldrei gömul tala sem lítur út eins og ný', async () => {
  const vantar = await keyra([]);
  assert.strictEqual(vantar.bru_osent_ky.heimild, 'adeins-drog');
  assert.strictEqual(vantar.bru_osent_ky.kr, 350000);
  assert.ok(vantar.warnings.some((w) => /CG-02/.test(w)));
  const gamalt = await keyra([{ id: 'CG-02', value: '1000', updated_at: '2026-12-01T00:00:00Z' }]);
  assert.strictEqual(gamalt.bru_osent_ky.heimild, 'adeins-drog');
  assert.ok(gamalt.warnings.some((w) => /eldri en drögin/.test(w)));
});

// „Á leiðinni inn“ efst á síðunni (20.12.2026, Agnar: „samantekt efst … ætti að matcha við yfirlitið á þjónustuborðinu“). Sömu liðir og
// á Þjónustuborðinu (slokkvitaeki yfirsyn.cjs): SL = ógreitt + ósent, BH = ógreitt + ósent (CG-02) + Áunnið (CG-03), ósótt tæki sér lína.
test('leidinni: BH tekur Áunnið úr CG-03 (ekki Áunnið-spjöldin), heildin = SL + BH + ósótt, línur og dálkar leggjast saman upp á krónu', async () => {
  const nu = new Date().toISOString();
  const d = await keyra([{ id: 'CG-02', value: '770000', updated_at: nu }, { id: 'CG-03', value: '900000', updated_at: nu }]);
  const L = d.leidinni;
  assert.strictEqual(L.bh.osent, 770000, 'BH ósent = CG-02, sama tala og spjaldið „Ósendar kröfur“');
  assert.strictEqual(L.bh.aunnid, 900000, 'Áunnið = CG-03');
  assert.strictEqual(L.bh.aunnid_gamalt, false);
  assert.strictEqual(L.bh.samtals, L.bh.ogreitt + L.bh.osent + L.bh.aunnid, 'BH-lína = ógreitt + ósent + áunnið');
  assert.strictEqual(L.sl.samtals, L.sl.ogreitt + L.sl.osent, 'SL-lína = ógreitt + ósent (ósótt tæki ekki lögð á félag, eins og á Þjónustuborðinu)');
  assert.strictEqual(L.alls, L.sl.samtals + L.bh.samtals + L.osott.kr, 'heildin = SL + BH + ósótt tæki');
  assert.strictEqual(L.ofullkomid, false);
  assert.strictEqual(L.sl.ogreitt, d.slokk.ogreitt_payday.kr); assert.strictEqual(L.sl.osent, d.slokk.osendar.kr);
  assert.strictEqual(L.bh.ogreitt, d.bru_payday_ogreitt.kr); assert.strictEqual(L.osott.kr, d.slokk_afgreidsla_osott.kr);
});

test('leidinni: vanti CG-03 er Áunnið ómælt og heildin merkt ófullkomin (aldrei 0); eldri en sólarhringur er merkt gamalt', async () => {
  const vantar = (await keyra([{ id: 'CG-02', value: '770000', updated_at: new Date().toISOString() }])).leidinni;
  assert.strictEqual(vantar.bh.aunnid, null, 'ómælt, ekki 0'); assert.strictEqual(vantar.ofullkomid, true);
  assert.strictEqual(vantar.bh.samtals, vantar.bh.ogreitt + vantar.bh.osent);
  const gamalt = (await keyra([{ id: 'CG-02', value: '770000', updated_at: new Date().toISOString() }, { id: 'CG-03', value: '900000', updated_at: '2000-01-01T00:00:00Z' }])).leidinni;
  assert.strictEqual(gamalt.bh.aunnid, 900000); assert.strictEqual(gamalt.bh.aunnid_gamalt, true, 'meira en sólarhrings gömul tala er merkt, ekki falin');
  assert.strictEqual(gamalt.ofullkomid, false);
});
