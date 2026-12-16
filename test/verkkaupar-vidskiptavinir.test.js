// Lives outside netlify/functions/ on purpose — see nlsh-section-map.test.js.
//
// VIÐSKIPTAVINIR (16.12.2026):
//   1. greiðandi sem er aðeins Slökkvitækis (afritaður staður í kortinu, engin Brunahólfs-slóð, kt í þjónustu) sést ekki —
//      en sé EITT skilyrðið óuppfyllt (reikningur, drög, verðskrá, Tímavera, kt ekki í þjónustu) stendur hann;
//   2. athugasemd á opnum útreikningi telst (ath_n) og textinn fylgir aðeins innskráðum;
//   3. unnir tímar eru virkni;
//   4. hreyfingalistinn ber ógiltan reikning OG kreditreikninginn (nettó 0);
//   5. efnislistar prófílsins: vistuð skjöl, fylgiskjöl (líka ógiltra) og drög án skjals — mánuður annars greiðanda fylgir ekki.
// Gögnin eru tilbúin (engin raunveruleg nöfn, kennitölur eða upphæðir).
//
// Keyrsla: node --test test/verkkaupar-vidskiptavinir.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

const N = require('../netlify/functions/_vk-nytt');
const { handler } = require('../netlify/functions/verkkaupar');

const LEYND = 'prufuleyndarmal-vidskiptavinir-0123456789';
const PW = '2026-11-01T00:00:00+00:00';
const idag = new Date().toISOString().slice(0, 10);
const dagar = (n) => N.dagaFra(idag, n);
const manudur = (n) => dagar(n).slice(0, 7);

const BRUNA = 'Prufa Verktaki ehf.', BKT = '111111-1111';
const SLOKKVI = 'Prufa Hotel', SKT = '222222-2222';
const ANNAR = 'Prufa Annar ehf.', AKT = '333333-3333';

let GOGN;
function nyGogn() {
  GOGN = {
    pricing_guide: [{ customer_name: BRUNA, worksite_name: 'Prufugata 7', kennitala: BKT, dagvinna_rate: 10000 }],
    customer_info: [],
    customer_worksite_map: [
      { customer_name: SLOKKVI, worksite_name: 'Prufa Hotel Miðbær', kt_greidanda: SKT, confidence: 'manual' },
      { customer_name: ANNAR, worksite_name: 'Deilireitur', kt_greidanda: AKT, confidence: 'payday-tilvisun' },
    ],
    invoices: [
      { id: 1, source: 'payday', tilvisun: '10', customer_name: BRUNA, kt_greidanda: BKT, upphaed_total: 1000, status: 'CANCELLED', utgafudagur: '2025-03-01', gjalddagi: '2025-03-15', worksite_match: null },
      { id: 2, source: 'payday', tilvisun: '11', customer_name: BRUNA, kt_greidanda: BKT, upphaed_total: -1000, status: 'CREDIT', utgafudagur: '2025-03-01', gjalddagi: '2025-03-15' },
      { id: 3, source: 'payday', tilvisun: '12', customer_name: BRUNA, kt_greidanda: BKT, upphaed_total: 500, status: 'PAID', utgafudagur: '2026-02-01', greidsla_date: '2026-02-10', gjalddagi: '2026-02-15', worksite_match: 'Prufugata 7' },
    ],
    invoice_drafts: [
      { id: 7, worksite_name: 'Prufugata 7', work_month: manudur(40), customer_name: BRUNA, kennitala: BKT, total_m_vsk: 700, status: 'draft', notes: 'Eftir að bæta við efni', materials_jsonb: [{ label: 'x' }] },
      { id: 8, worksite_name: 'Deilireitur', work_month: '2026-01', customer_name: ANNAR, kennitala: AKT, total_m_vsk: 0, status: 'invoiced' },
    ],
    krofur_yfirlit_meta: [{ inv_key: 'draftinv|Prufugata 7|' + manudur(40), note: 'Athuga tímana', hidden: false, sent: false, done: false, paid: false }],
    timavera_entries: [{ date: dagar(1), hours: 8, employee: 'A', project: 'Prufugata 7' }],
    project_aliases: [],
    fyrirtaeki: [{ id: 5, kennitala: SKT }],
    efnislisti_documents: [
      { worksite_name: 'Prufugata 7', work_month: '2026-02', drive_file_id: 'sb:a', title: 'Efnislisti febrúar.pdf', doc_type: 'efnislisti_pdf', public_url: 'https://x.test/a.pdf' },
      { worksite_name: 'Prufugata 7', work_month: '2026-01', drive_file_id: 'DRIVE1', title: 'Efnislisti janúar.xlsx', doc_type: 'efnislisti' },
      { worksite_name: 'Deilireitur', work_month: '2026-01', drive_file_id: 'DRIVE2', title: 'Annars manns.pdf', doc_type: 'efnislisti' },
    ],
    payday_skjol: [{ id: 91, invoice_id: 1, tegund: 'fylgiskjal', skraarnafn: 'Efnislisti gamli.pdf' }],
  };
}
global.fetch = async (url) => {
  const u = new URL(url), tafla = u.pathname.split('/').pop();
  const svar = (body, status = 200) => ({ ok: status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
  if (tafla === 'hub_adgangar_stilling') return svar([{ session_secret: LEYND, pw_changed_at: PW }]);
  if (tafla === 'hub_adgangar') return svar([{ id: 1, virkur: true }]);
  if (tafla === 'fyrirtaeki' && !/er_i_thjonustu=is\.true/.test(u.search)) return svar([]);
  let rows = GOGN[tafla] || [];
  if (tafla === 'payday_skjol') { const m = /invoice_id=in\.\(([^)]*)\)/.exec(decodeURIComponent(u.search)); rows = rows.filter((r) => m && m[1].split(',').map(Number).includes(r.invoice_id)); }
  // greiðanda-síurnar sem prófíllinn treystir á
  for (const k of ['customer_name']) { const v = u.searchParams.get(k); if (v && v.startsWith('eq.')) rows = rows.filter((r) => r[k] === v.slice(3)); }
  const kt = u.searchParams.get('kt_greidanda'); if (kt && kt.startsWith('in.')) rows = rows.filter((r) => kt.includes(r.kt_greidanda));
  return svar(rows);
};
const kaka = () => {
  const g = Buffer.from(JSON.stringify({ uid: 1, exp: Math.floor(Date.now() / 1000) + 600, v: PW })).toString('base64url');
  return { cookie: 'hub_user=' + g + '.' + crypto.createHmac('sha256', LEYND).update(g).digest('base64url') };
};
const kall = async (q, headers) => JSON.parse((await handler({ httpMethod: 'GET', headers: headers || {}, queryStringParameters: q || {} })).body);

test('listinn: Slökkvitækis-greiðandi án Brunahólfs-slóðar er tekinn út', async () => {
  nyGogn();
  const d = await kall();
  const nofn = d.rows.map((r) => r.name);
  assert.ok(nofn.includes(BRUNA));
  assert.ok(!nofn.includes(SLOKKVI), 'afritaður staður án verks má ekki birtast');
  assert.equal(d.slokkvitaeki_falid, 1);
});

test('listinn: eitt skilyrði óuppfyllt og greiðandinn stendur', async () => {
  for (const breyta of [
    () => { GOGN.fyrirtaeki = []; },                                                                                   // kt ekki í þjónustu
    () => { GOGN.timavera_entries.push({ date: dagar(2), project: 'Prufa Hotel Miðbær' }); },                          // unnið þar
    () => { GOGN.invoice_drafts.push({ worksite_name: 'Prufa Hotel Miðbær', work_month: '2026-05', total_m_vsk: 10, status: 'draft' }); },
    () => { GOGN.customer_info.push({ customer_name: SLOKKVI, kennitala: SKT }); },
  ]) {
    nyGogn(); breyta();
    const d = await kall();
    assert.ok(d.rows.some((r) => r.name === SLOKKVI), breyta.toString());
  }
});

test('listinn: athugasemd á opnum útreikningi og unnir tímar; textinn aðeins innskráðum', async () => {
  nyGogn();
  const opinn = (await kall()).rows.find((r) => r.name === BRUNA);
  assert.equal(opinn.ath_n, 2);
  assert.equal(opinn.ath, undefined, 'óinnskráður fær aðeins fjöldann');
  assert.equal(opinn.sidasta_virkni, dagar(1), 'Tímavera telst virkni');
  const inni = (await kall({}, kaka())).rows.find((r) => r.name === BRUNA);
  assert.deepEqual(inni.ath, ['Athuga tímana', 'Eftir að bæta við efni']);
});

test('prófíll: ógiltur reikningur og kreditreikningur eru báðir í hreyfingalistanum, staðan óbreytt', async () => {
  nyGogn();
  const U = (await kall({ name: BRUNA }, kaka())).uppgjor;
  assert.ok(U && !U.villa, U && U.villa);
  const t = U.hreyfingar.map((h) => h.texti);
  assert.ok(t.includes('Reikningur 10 · ógiltur'));
  assert.ok(t.includes('Kreditreikningur 11 (ógildir 10)'));
  assert.equal(U.hreyfingar[U.hreyfingar.length - 1].stada, 0);
  assert.equal(U.samtals.reikningsfaert, 500, 'summan í haus telur ekki parið');
});

test('prófíll: efnislistar — vistuð skjöl, fylgiskjal ógilts reiknings og drög án skjals', async () => {
  nyGogn();
  const U = (await kall({ name: BRUNA }, kaka())).uppgjor;
  assert.equal(U.efnislistar_villa, false);
  const e = U.efnislistar;
  assert.ok(e.some((x) => x.url === 'https://x.test/a.pdf'));
  assert.ok(e.some((x) => x.url === '/api/skjal?id=DRIVE1'), 'eldri Drive-skrá fer um /api/skjal');
  assert.ok(e.some((x) => x.url === '/api/payday-skjol?skra=91' && /ógiltur/.test(x.tegund)));
  assert.ok(e.some((x) => x.ritill && x.manudur === manudur(40)));
  assert.ok(!e.some((x) => /Annars manns/.test(x.nafn)), 'mánuður annars greiðanda fylgir ekki');
});

test('hreinsun athugasemda og Slökkvitækis-pósthólf', () => {
  assert.equal(N.hreinAthugasemd('Handvirkt skráð í Vinnubók (1.1.2026)\nSamreikningur 2026-10 + 2026-11 (x)\n🔒tímar'), '');
  assert.equal(N.hreinAthugasemd('Vantar efni'), 'Vantar efni');
  assert.ok(N.erSlokkvitaekisHolf('eldklar@eldklar.is'));
  assert.ok(N.erSlokkvitaekisHolf('slokkvitaeki@brunaholf.is'));
  assert.ok(!N.erSlokkvitaekisHolf('Brunaholf@brunaholf.is'));
  const s = N.samskiptaYfirlit({ idag, verkstadir: ['Prufugata 7'], wsOwner: {}, skra: N.netfangaskra([]), postur: [
    { id: 1, account: 'eldklar@eldklar.is', folder: 'SENT', to_addresses: 'x@prufa.test', subject: 'Úttekt Prufugata 7', received_at: idag + 'T10:00:00Z' },
    { id: 2, account: 'brunaholf@brunaholf.is', folder: 'SENT', to_addresses: 'x@prufa.test', subject: 'Verk Prufugata 7', received_at: idag + 'T11:00:00Z' },
  ] });
  assert.deepEqual(s.map((x) => x.id), [2]);
});

test('athugasemd: samreikningur ber nótu mánaðarins sem rann inn; Tímavera-nóta án draga telst', () => {
  const ut = N.utreikningsAthugasemdir({ idag: '2026-12-16', wsOwner: { B: 'Kaupandi B' },
    opin: [{ greidandi: 'A', worksite_name: 'Verk A', work_month: '2026-12', merged_from: [{ work_month: '2026-11' }] }],
    allDrafts: [{ worksite_name: 'Verk A', work_month: '2026-12' }, { worksite_name: 'Verk A', work_month: '2026-11' }],
    meta: [{ inv_key: 'timavera|Verk A|2026-11', note: 'ath nóv' }, { inv_key: 'timavera|B|2026-11', note: 'órukkað' },
      { inv_key: 'timavera|B|2025-01', note: 'gamalt' }, { inv_key: 'draftinv|Verk A|2026-12', note: 'falin', hidden: true }] });
  assert.deepEqual(ut.get('A').map((x) => x.texti), ['ath nóv']);
  assert.deepEqual(ut.get('Kaupandi B').map((x) => x.texti), ['órukkað']);
});
