// Lives outside netlify/functions/ on purpose — see nlsh-section-map.test.js.
//
// VIÐSKIPTAVINIR — efnislistar og hreyfingar undir öðru verkstaðarheiti (verk f940547c, 17.12.2026):
//   1. Efnislisti vistaður undir heiti sem greiðandinn á ekki (t.d. stutta heitið í stað fulla heitisins) sést á prófíl hans
//      AÐEINS ef heitið er alias (project_aliases) eða verkstaður greiðandans — annars hangir hann á engum prófíl. Prófið festir báðar hliðar.
//   2. Skjal á verkstað sem engum greiðanda er tengdur lendir aldrei á prófíl ANNARS greiðanda.
//   3. Hreyfingalistinn ber HVERN Payday-reikning greiðandans (greiddan, ógreiddan, ógiltan og kreditreikninginn) — enginn dettur út.
// Gögnin eru tilbúin (engin raunveruleg nöfn, kennitölur eða upphæðir).
//
// Keyrsla: node --test test/verkkaupar-efnislistar-heiti.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

const { handler } = require('../netlify/functions/verkkaupar');

const LEYND = 'prufuleyndarmal-efnislistar-heiti-0123456789';
const PW = '2026-11-01T00:00:00+00:00';
const GREIDANDI = 'Prufa Leigufélag ehf.', KT = '111111-1111';
const ANNAR = 'Prufa Annar ehf.', AKT = '222222-2222';

let GOGN;
function nyGogn() {
  GOGN = {
    pricing_guide: [],
    customer_info: [],
    customer_worksite_map: [
      { customer_name: GREIDANDI, worksite_name: 'Prufu Stóri Foss', kt_greidanda: KT, confidence: 'payday-tilvisun' },
      { customer_name: ANNAR, worksite_name: 'Prufu Annarsstaður', kt_greidanda: AKT, confidence: 'payday-tilvisun' },
    ],
    invoices: [
      { id: 1, source: 'payday', tilvisun: '10', customer_name: GREIDANDI, kt_greidanda: KT, upphaed_total: 1000, status: 'PAID', utgafudagur: '2026-02-01', greidsla_date: '2026-02-10', gjalddagi: '2026-02-15', worksite_match: 'Prufu Stóri Foss' },
      { id: 2, source: 'payday', tilvisun: '11', customer_name: GREIDANDI, kt_greidanda: KT, upphaed_total: 2000, status: 'SENT', utgafudagur: '2026-03-01', gjalddagi: '2026-03-15', worksite_match: 'Prufu Stóri Foss' },
      { id: 3, source: 'payday', tilvisun: '12', customer_name: GREIDANDI, kt_greidanda: KT, upphaed_total: 3000, status: 'CANCELLED', utgafudagur: '2026-04-01', gjalddagi: '2026-04-15' },
      { id: 4, source: 'payday', tilvisun: '13', customer_name: GREIDANDI, kt_greidanda: KT, upphaed_total: -3000, status: 'CREDIT', utgafudagur: '2026-04-01', gjalddagi: '2026-04-15' },
      { id: 5, source: 'payday', tilvisun: '14', customer_name: GREIDANDI, kt_greidanda: KT, upphaed_total: 4000, status: 'PAID', utgafudagur: '2026-05-01', greidsla_date: '2026-05-09', gjalddagi: '2026-05-15' },
      { id: 6, source: 'payday', tilvisun: '20', customer_name: ANNAR, kt_greidanda: AKT, upphaed_total: 500, status: 'PAID', utgafudagur: '2026-02-01', greidsla_date: '2026-02-10', gjalddagi: '2026-02-15', worksite_match: 'Prufu Annarsstaður' },
    ],
    invoice_drafts: [],
    krofur_yfirlit_meta: [],
    timavera_entries: [],
    project_aliases: [{ canonical_name: 'Prufu Stóri Foss', alias: 'Prufu Vegna Hlíð' }],
    fyrirtaeki: [],
    efnislisti_documents: [
      { worksite_name: 'Prufu Foss', work_month: '2026-02', drive_file_id: 'D1', title: 'Efnislisti Foss.xlsx', doc_type: 'efnislisti' },
      { worksite_name: 'Prufu Hlíð', work_month: '2026-01', drive_file_id: 'D2', title: 'Efnislisti Hlíð.xlsx', doc_type: 'efnislisti' },
      { worksite_name: 'Prufu Munaðarlaust', work_month: '2025-09', drive_file_id: 'D3', title: 'Efnislisti munaðarlaust.xlsx', doc_type: 'efnislisti' },
    ],
    payday_skjol: [],
  };
}
global.fetch = async (url) => {
  const u = new URL(url), tafla = u.pathname.split('/').pop();
  const svar = (body, status = 200) => ({ ok: status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
  if (tafla === 'hub_adgangar_stilling') return svar([{ session_secret: LEYND, pw_changed_at: PW }]);
  if (tafla === 'hub_adgangar') return svar([{ id: 1, virkur: true }]);
  if (tafla === 'fyrirtaeki') return svar([]);
  let rows = GOGN[tafla] || [];
  const cn = u.searchParams.get('customer_name'); if (cn && cn.startsWith('eq.')) rows = rows.filter((r) => r.customer_name === cn.slice(3));
  const kt = u.searchParams.get('kt_greidanda'); if (kt && kt.startsWith('in.')) rows = rows.filter((r) => kt.includes(r.kt_greidanda));
  return svar(rows);
};
const kaka = () => {
  const g = Buffer.from(JSON.stringify({ uid: 1, exp: Math.floor(Date.now() / 1000) + 600, v: PW })).toString('base64url');
  return { cookie: 'hub_user=' + g + '.' + crypto.createHmac('sha256', LEYND).update(g).digest('base64url') };
};
const prófill = async (nafn) => JSON.parse((await handler({ httpMethod: 'GET', headers: kaka(), queryStringParameters: { name: nafn } })).body);
const skjol = (d) => d.uppgjor.efnislistar.filter((x) => x.tegund === 'Efnislisti').map((x) => x.verkstadur + '|' + x.manudur).sort();

test('án aliasa sjást skjölin hvergi: „Prufu Foss“ og „Prufu Hlíð“ eru ekki verkstaðir greiðandans', async () => {
  nyGogn();
  const d = await prófill(GREIDANDI);
  assert.ok(!d.uppgjor.villa, d.uppgjor.villa);
  assert.deepEqual(skjol(d), [], 'skjöl undir ókunnum heitum hanga á engum prófíl');
});

test('með aliasa á verkstað greiðandans sjást báðir efnislistarnir á prófílnum', async () => {
  nyGogn();
  GOGN.project_aliases.push({ canonical_name: 'Prufu Stóri Foss', alias: 'Prufu Foss' }, { canonical_name: 'Prufu Stóri Foss', alias: 'Prufu Hlíð' });
  const d = await prófill(GREIDANDI);
  assert.deepEqual(skjol(d), ['Prufu Foss|2026-02', 'Prufu Hlíð|2026-01']);
  assert.ok(d.uppgjor.efnislistar.every((x) => !/Munaðarlaust|munaðarlaust/.test(x.nafn)), 'skjal verkstaðar án greiðanda fylgir ekki');
});

test('skjal á verkstað án greiðanda lendir aldrei á prófíl annars greiðanda (þótt aliasar bætist við)', async () => {
  nyGogn();
  GOGN.project_aliases.push({ canonical_name: 'Prufu Stóri Foss', alias: 'Prufu Foss' }, { canonical_name: 'Prufu Stóri Foss', alias: 'Prufu Hlíð' });
  const annar = await prófill(ANNAR);
  assert.deepEqual(skjol(annar), [], 'prófíll annars greiðanda fær engin af þessum skjölum');
  assert.ok(!annar.uppgjor.efnislistar.some((x) => /Foss|Hlíð|Munaðarlaust/.test(x.nafn)));
});

test('hreyfingalistinn ber hvern reikning greiðandans: greiddan, ógreiddan, ógiltan og kreditreikninginn', async () => {
  nyGogn();
  const d = await prófill(GREIDANDI);
  const nr = new Set(d.uppgjor.hreyfingar.map((h) => h.tilvisun).filter(Boolean));
  assert.deepEqual([...nr].sort(), ['10', '11', '12', '13', '14'], 'allir fimm reikningar greiðandans, enginn annar');
  const t = d.uppgjor.hreyfingar.map((h) => h.texti);
  assert.ok(t.includes('Reikningur 12 · ógiltur'));
  assert.ok(t.includes('Kreditreikningur 13 (ógildir 12)'));
  assert.equal(d.uppgjor.hreyfingar[d.uppgjor.hreyfingar.length - 1].stada, 2000, 'staðan er eini ógreiddi reikningurinn (R-11)');
});
