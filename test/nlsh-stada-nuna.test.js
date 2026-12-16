// Próf: NLSH-reglan „staðan núna − staðan á síðasta efnislista" (Agnar 04.12.2026) — _nlsh-model.js og nlsh-stada.js.
// Stub-fetch hermir PostgREST og Google Sheets — ekkert fer í lifandi grunn.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../netlify/functions/_nlsh-model.js');
const S = require('../netlify/functions/nlsh-stada.js');

// ── Tilbúin gögn ───────────────────────────────────────────────────────────────────────────────────
const HAUS = ['Staðsettning', 'Verknúmer', 'Lengd', 'Breidd', 'Samtals m', 'Heild búið', 'sept'];
const BLAD = () => [
  ['', 'Frágangur raufa meðfram kontuðum stokkum i metrum*'], [], [], HAUS,
  ['6H2S-Norður', 323, 500, 400, 1.8, 1.8, 1.8],
  ['6H2S-Norður', '324', '300', '300', '1,2'],           // texti með kommu les líka
  ['6H2S-Center', '', 400, 350, 1.5],                    // án verknúmers
  ['6H2S-Center', '', 800, 400, ''],                     // ummál ófyllt → reiknað úr málum (2,4)
  ['', '', '', '', 0],                                   // auð lína
  ['lagfær', 4460, '', '', 0],                           // númer en engir metrar
  ['', 5221, 860, 430, 2.58],
  [],
  ['', '1x þettingar', '', '', 9.48],
  ['', 9999, 100, 100, 0.4],                             // neðan við samtölur — ekki lesið
];
const FROSINN = '2026-10';
const lokOkt = () => [
  // staða á síðasta senda efnislista (október, frosinn)
  { month: FROSINN, verk_nr: '2.7', lokatala: 299, stakar_man: 3, heilar_man: 1.5, upphaed_man: 12099, fryst_at: '2026-11-10T21:04:00Z', fryst_heimild: 'próf', teknar_fram: 0 },
  { month: FROSINN, verk_nr: '2.9', lokatala: 700, stakar_man: 10, heilar_man: 5, upphaed_man: 115320, fryst_at: '2026-11-10T21:04:00Z', fryst_heimild: 'próf', teknar_fram: 0 },
  { month: FROSINN, verk_nr: '1.2', lokatala: 834, stakar_man: 45, heilar_man: 45, upphaed_man: 2530080, fryst_at: '2026-11-10T21:04:00Z', fryst_heimild: 'próf', teknar_fram: 13 },
  { month: FROSINN, verk_nr: '3.1', lokatala: 611, stakar_man: 87, heilar_man: 43.5, upphaed_man: 424821, fryst_at: '2026-11-10T21:04:00Z', fryst_heimild: 'próf', teknar_fram: 0 },
  { month: FROSINN, verk_nr: '2.11', lokatala: 9.0, stakar_man: 1, heilar_man: 0.5, upphaed_man: 5766, fryst_at: '2026-11-10T21:04:00Z', fryst_heimild: 'próf', teknar_fram: 0 },
];
const heimur = (o = {}) => Object.assign({
  lok: lokOkt(),
  // Ajour í dag: kláraðar per flokk (allar, líka án dagsetningar)
  nu: [
    { category_group: 'Stál Ø110-160 LV', done_alls: 290, done_an_dags: 5, ekki_done: 19 },      // 9 færðar í aðra stærð eftir á
    { category_group: 'Loft Ø200-315 LV', done_alls: 709, done_an_dags: 14, ekki_done: 60 },
    { category_group: 'Gólf Ø 160-200', done_alls: 991, done_an_dags: 13, ekki_done: 58 },
    { category_group: 'Raf göt (Stk.)', done_alls: 2, done_an_dags: 0, ekki_done: 0 },
    { category_group: 'Raf raufar. (Metrar og Stk.)', done_alls: 199, done_an_dags: 4, ekki_done: 93 },
    { category_group: 'Raflagnaþéttingar, göt og raufar', done_alls: 331, done_an_dags: 30, ekki_done: 19 },
    { category_group: 'Annað', done_alls: 20, done_an_dags: 9, ekki_done: 60 },
  ],
  // gamla reglan: nýjar lokanir með dagsetningu per mánuð (myndi gefa 1.2 +159 í nóvember)
  manudir: [
    { manudur: '2026-10', category_group: 'Gólf Ø 160-200', nyjar: 35 },
    { manudur: '2026-11', category_group: 'Gólf Ø 160-200', nyjar: 159 },
    { manudur: '2026-12', category_group: 'Gólf Ø 160-200', nyjar: 18 },
    { manudur: '2026-11', category_group: 'Raflagnaþéttingar, göt og raufar', nyjar: 40 },
  ],
  raufar: [
    { serial_number: '323', registration_status: 'Done', checked_date: '2025-09-10', execution_date: null, subject: '500x400' },
    { serial_number: '324', registration_status: 'Done', checked_date: '2025-09-10', execution_date: null, subject: '300x300' },
    { serial_number: '4460', registration_status: 'Done', checked_date: '2026-03-02', execution_date: null, subject: '650mm*400mm' },   // í skrá með 0 → lesið gildir (2,1)
    { serial_number: '5221', registration_status: 'Done', checked_date: '2026-03-20', execution_date: null, subject: '860mm*430mm' },
    { serial_number: '11086', registration_status: 'Done', checked_date: '2026-10-20', execution_date: null, subject: 'óljóst' },     // utan skrár, yfirskrift 1,9
    { serial_number: '11679', registration_status: 'Done', checked_date: null, execution_date: null, subject: '500x400' },            // utan skrár, engin dagsetning → 1,8
    { serial_number: '9181', registration_status: 'Published', checked_date: null, execution_date: null, subject: '500x400' },       // ekki lokið
    { serial_number: '7000', registration_status: 'Done', checked_date: '2026-06-01', execution_date: null, subject: '500x400' },     // tvítak → telst ekki
  ],
  yfir: [{ serial_number: '11086', metrar: 1.9, athugasemd: null, updated_at: '2026-11-08T10:00:00Z' }],
  tvitok: [{ ajour_serial: 7000 }],
  drog: [],
  kv: {},
  blad: BLAD(),
  bladBilad: false,
}, o);

function stub(h) {
  const kall = [];
  const svar = (data, ok = true, status = 200) => ({ ok, status, json: async () => data, text: async () => (data == null ? '' : JSON.stringify(data)) });
  global.fetch = async (url, o = {}) => {
    const method = o.method || 'GET', body = o.body ? JSON.parse(o.body) : null;
    const u = new URL(String(url));
    if (u.hostname === 'sheets.googleapis.com') {
      kall.push({ tafla: 'google-sheets', method, body });
      if (h.bladBilad) return svar({ error: 'forbidden' }, false, 403);
      return svar({ valueRanges: [{ valueRange: { values: h.blad } }] });
    }
    const tafla = decodeURIComponent(u.pathname.replace('/rest/v1/', ''));
    const q = u.searchParams;
    kall.push({ tafla, method, url: String(url), body });
    if (tafla === 'google_oauth') return svar([{ id: 1, access_token: 'tóki', refresh_token: 'r', expires_at: '2099-01-01T00:00:00Z' }]);
    if (tafla === 'rpc/nlsh_stada') return svar([]);
    if (tafla === 'rpc/nlsh_stada_manudir') return svar(h.manudir.filter((r) => r.manudur + '-01' < body.p_til));
    if (tafla === 'rpc/nlsh_stada_nuna') return svar(h.nu);
    if (tafla === 'nlsh_manadarlok' && method === 'POST') {
      for (const r of body) { const i = h.lok.findIndex((x) => x.month === r.month && x.verk_nr === r.verk_nr); if (i >= 0) Object.assign(h.lok[i], r); else h.lok.push({ ...r }); }
      return svar(null);
    }
    if (tafla === 'nlsh_manadarlok' && method === 'DELETE') return svar(null);
    if (tafla === 'nlsh_manadarlok') {
      let r = h.lok;
      if (q.get('month')) r = r.filter((x) => 'eq.' + x.month === q.get('month'));
      if (q.get('fryst_at') === 'not.is.null') r = r.filter((x) => x.fryst_at);
      return svar(r.map((x) => ({ ...x })).sort((a, b) => a.month.localeCompare(b.month)));
    }
    if (tafla === 'ajour_registrations') return svar(h.raufar);
    if (tafla === 'nlsh_raufar_metrar') return svar(h.yfir);
    if (tafla === 'invoice_drafts') return svar(h.drog);
    if (tafla === 'invoices') return svar(h.invoices || []);
    if (tafla === 'customer_worksite_map') return svar(h.cwmap || []);
    if (tafla === 'pricing_guide') return svar([]);
    if (tafla === 'skr_skraningar') return svar(h.tvitok);
    if (tafla === 'app_kv' && method === 'POST') { h.kv[body.key] = body.value; return svar(null); }
    if (tafla === 'app_kv') { const k = (q.get('key') || '').replace(/^eq\./, ''); return svar(h.kv[k] ? [{ value: h.kv[k] }] : []); }
    throw new Error('óþekkt slóð ' + method + ' ' + tafla);
  };
  S._nullaMinni();
  return kall;
}
const skrif = (kall) => kall.filter((k) => k.method !== 'GET' && !/^rpc\//.test(k.tafla) && k.tafla !== 'google-sheets');
const lina = (P, man, vn) => P.skyrsla.manudir.find((m) => m.month === man).lines.find((l) => l.verk_nr === vn);

// ── Metraskráin ────────────────────────────────────────────────────────────────────────────────────
test('metraskrá: haus finnst, línur án verknúmers haldast, samtölulínur enda lesturinn', () => {
  const r = M.lesaMetraskra(BLAD());
  assert.deepEqual(r.map((x) => [x.verk, x.metrar]), [['323', 1.8], ['324', 1.2], [null, 1.5], [null, 2.4], ['4460', 0], ['5221', 2.58]]);
  assert.equal(r[0].rod, 5);                               // línunúmer á blaðinu
  assert.equal(r[2].stads, '6H2S-Center');
  assert.equal(M.skraSumma(r), 9.48);
});
test('metraskrá: enginn haus → null (ekki tóm skrá), innsláttarvilla yfir þaki telst ekki', () => {
  assert.equal(M.lesaMetraskra([['a', 'b'], [1, 2]]), null);
  assert.equal(M.lesaMetraskra(null), null);
  const r = M.lesaMetraskra([HAUS, ['', 500, 650, 400, 2100]]);
  assert.equal(r[0].metrar, 0); assert.equal(r[0].villa, true);
});
test('metraskrá: tómur eða hálfur lestur víkur fyrir síðasta lesna eintaki', () => {
  const geymt = { rows: M.lesaMetraskra(BLAD()), saekt_at: '2026-12-04T10:00:00Z' };
  assert.equal(M.veljaMetraskra(null, geymt, 'Google Sheets 403').lifandi, false);
  assert.equal(M.veljaMetraskra(null, geymt, 'Google Sheets 403').rows.length, 6);
  assert.equal(M.veljaMetraskra([], geymt, null).lifandi, false);
  const halft = M.veljaMetraskra([{ verk: '323', metrar: 1.8 }], geymt, null);     // 1,8 m á móti 9,48 m
  assert.equal(halft.lifandi, false); assert.match(halft.villa, /eintakið notað/);
  assert.equal(M.veljaMetraskra(geymt.rows, geymt, null).lifandi, true);
  assert.equal(M.veljaMetraskra(null, null, 'x'), null);
});
test('2.11: skráin ræður, Ajour utan skrár leggst ofan á, tvítök og ókláruð teljast ekki', () => {
  const skra = M.lesaMetraskra(BLAD());
  const rauf = (sn, done, o = {}) => Object.assign({ serial_number: sn, done, tvitak: false, yfirskrift: null, lesid: { metrar: 1.8 } }, o);
  const R = M.raufarStada([
    rauf('323', true, { lesid: { metrar: 9 } }),           // í skrá 1,8 → skráin ræður, ekki lesið 9
    rauf('4460', true, { lesid: { metrar: 2.1 } }),        // í skrá með 0 → lesið 2,1 gildir og telst utan skrár
    rauf('11086', true, { yfirskrift: 1.9 }),              // utan skrár → 1,9
    rauf('9181', false),                                   // ekki lokið
    rauf('7000', true, { tvitak: true }),                  // tvítak
  ], skra);
  assert.equal(R.skra_m, 9.48);
  assert.equal(R.utan_m, 4);                               // 2,1 + 1,9
  assert.equal(R.stada, 13.48);
  assert.equal(R.an_numers.length, 2); assert.equal(R.an_numers_m, 3.9);
  assert.deepEqual(R.rows.map((r) => [r.serial_number, r.skra_metrar, r.metrar]), [['323', 1.8, 1.8], ['4460', 0, 2.1], ['11086', null, 1.9], ['9181', null, 1.8], ['7000', null, 1.8]]);
  assert.deepEqual(R.ekki_i_ajour.map((s) => s.verk), ['324', '5221']);
  assert.equal(M.raufarStada([], null), null);             // engin skrá → null → gamla reglan gildir
});

// ── Leiðréttingar ──────────────────────────────────────────────────────────────────────────────────
test('leiðrétting: 1.2 fast −35; 3.1 fylgir síðasta vistaða efnislista, annars grunnur', () => {
  assert.equal(M.leidretting('1.2', '2026-11', []), -35);
  assert.equal(M.leidretting('2.5', '2026-11', []), 0);
  assert.equal(M.leidretting('3.1', '2026-11', lokOkt()), 119);                      // október ber enga talningu → grunnur
  const lok = [...lokOkt(), { month: '2026-11', verk_nr: '3.1', lokatala: 660, ajour_vid_vistun: 532 }];
  assert.equal(M.leidretting('3.1', '2026-12', lok), 128);                           // 660 − 532
  assert.equal(M.leidretting('3.1', '2026-11', lok), 119);                           // röð sama mánaðar telst ekki
});

// ── Reglan í heild ─────────────────────────────────────────────────────────────────────────────────
test('opinn mánuður: tillaga = staðan í lok mánaðar, upphæð = (hún − síðasti efnislisti) × stuðull × verð', async () => {
  const h = heimur(); stub(h);
  const P = await S._reikna('2026-11');
  const g = lina(P, '2026-11', '1.2');
  assert.equal(g.eftir_manud, 18);                         // dagsettar í desember — líka þótt beðið sé um nóvember einan
  assert.equal(g.ajour_nu, 973); assert.equal(g.leidr, -35); assert.equal(g.stada_nu, 938);   // 991 − 18 − 35
  assert.equal(g.tillaga, 938); assert.equal(g.regla, 'nu');
  assert.equal(g.delta, 104);                              // 938 − 834
  assert.equal(g.upphaed_man, 104 * 56224);
  assert.deepEqual(P.ajour_yfirlit, { done: 2542, raufar: 0, utan: 20 });   // „Annað" er utan samnings
  const raf = lina(P, '2026-11', '3.1');
  assert.equal(raf.ajour_nu, 532); assert.equal(raf.leidr, 119); assert.equal(raf.tillaga, 651); assert.equal(raf.delta, 40);
  assert.equal(raf.upphaed_man, Math.round(40 * 0.5 * 9766));
});
test('stærð breytt eftir á: gamli flokkurinn lækkar aldrei (Δ 0, vantar upp), nýi hækkar', async () => {
  const h = heimur(); stub(h);
  const P = await S._reikna('2026-11');
  const a = lina(P, '2026-11', '2.7'), b = lina(P, '2026-11', '2.9');
  assert.deepEqual([a.hra, a.tillaga, a.vantar, a.delta, a.upphaed_man], [290, 299, 9, 0, 0]);
  assert.equal(b.delta, 9); assert.equal(b.upphaed_man, Math.round(9 * 0.5 * 23064)); assert.equal(b.vantar, 0);
});
test('það sem vantar vinnst upp áður en nýtt rukkast — líka á næsta mánuði', async () => {
  const h = heimur(); const stal = () => h.nu.find((r) => /Ø110-160/.test(r.category_group));
  h.manudir.push({ manudur: '2026-12', category_group: 'Stál Ø110-160 LV', nyjar: 4 });
  stal().done_alls = 294; stub(h);                          // lok nóv. 290, í dag 294, síðasti listi 299
  let P = await S._reikna('2026-12');
  assert.deepEqual([lina(P, '2026-11', '2.7').delta, lina(P, '2026-12', '2.7').delta, lina(P, '2026-12', '2.7').vantar], [0, 0, 5]);
  h.manudir[h.manudir.length - 1].nyjar = 12; stal().done_alls = 302; stub(h);
  P = await S._reikna('2026-12');
  assert.deepEqual([lina(P, '2026-11', '2.7').delta, lina(P, '2026-12', '2.7').delta, lina(P, '2026-12', '2.7').vantar], [0, 3, 0]);
});
test('3.1 haldið uppi: vistun geymir bilið óbreytt, svo skorturinn vinnst upp', async () => {
  const h = heimur({ kv: { nlsh_metraskra: { rows: M.lesaMetraskra(BLAD()), saekt_at: '2026-12-04T10:00:00Z' } } });
  const raf = () => h.nu.find((r) => /^Raflagna/.test(r.category_group));
  raf().done_alls = 281; stub(h);                           // 482 + 119 = 601, síðasti listi 611
  let P = await S._reikna('2026-11');
  assert.deepEqual([lina(P, '2026-11', '3.1').tillaga, lina(P, '2026-11', '3.1').vantar], [611, 10]);
  await S._innra({ httpMethod: 'POST', body: JSON.stringify({ month: '2026-11', lines: [{ verk_nr: '3.1', lokatala: 611, ajour_nu: 482 }] }) });
  assert.equal(h.lok.find((r) => r.month === '2026-11' && r.verk_nr === '3.1').ajour_vid_vistun, 492);   // 611 − 119
  raf().done_alls = 285; stub(h);
  P = await S._reikna('2026-12');
  assert.deepEqual([lina(P, '2026-12', '3.1').delta, lina(P, '2026-12', '3.1').vantar], [0, 6]);
  raf().done_alls = 294; stub(h);
  P = await S._reikna('2026-12');
  assert.equal(lina(P, '2026-12', '3.1').delta, 3);
});
test('frosinn mánuður breytist ekki þótt Ajour og reglan segi annað', async () => {
  const h = heimur(); stub(h);
  const P = await S._reikna('2026-11');
  const okt = P.skyrsla.manudir.find((m) => m.month === FROSINN);
  assert.equal(okt.fryst, false);                          // aðeins fimm línur eru frosnar í prófgögnunum …
  for (const r of lokOkt()) {                              // … og hver þeirra stendur eins og hún var send
    const l = lina(P, FROSINN, r.verk_nr);
    assert.equal(l.fryst, true); assert.equal(l.regla, 'fryst');
    assert.equal(l.stada, r.lokatala); assert.equal(l.delta, r.stakar_man); assert.equal(l.delta_heilar, r.heilar_man); assert.equal(l.upphaed_man, r.upphaed_man);
  }
  h.nu.find((r) => /160-200/.test(r.category_group)).done_alls = 5000; stub(h);
  const P2 = await S._reikna('2026-11');
  assert.equal(lina(P2, FROSINN, '1.2').upphaed_man, 2530080);
  assert.equal(lina(P2, FROSINN, '1.2').stada, 834);
});
test('mánuðunum skipt: desember fær það sem er dagsett í desember; −35 og mismunurinn teljast EINU SINNI', async () => {
  const h = heimur(); stub(h);
  const P = await S._reikna('2026-12');
  assert.equal(lina(P, '2026-11', '1.2').delta, 104);
  assert.equal(lina(P, '2026-12', '1.2').delta, 18);
  assert.equal(lina(P, '2026-12', '1.2').upphaed_man, 18 * 56224);
  assert.equal(lina(P, '2026-12', '1.2').tillaga, 956);    // 991 − 35
  assert.equal(lina(P, '2026-11', '1.2').delta + lina(P, '2026-12', '1.2').delta, 122);   // staðan núna − síðasti listi
  // nóvember vistaður á 950 (12 af desemberlokunum teknar með) → desember fær hinar 6, ekki −35 aftur
  h.lok.push({ month: '2026-11', verk_nr: '1.2', lokatala: 950, ajour_vid_vistun: 985, teknar_fram: 12, updated_at: '2026-12-05T10:00:00Z' }); stub(h);
  const P2 = await S._reikna('2026-12');
  assert.equal(lina(P2, '2026-11', '1.2').delta, 116);     // 950 − 834
  assert.equal(lina(P2, '2026-12', '1.2').delta, 6);
});
test('3.1 með vinnu eftir mánaðamót: handtekin með í fyrri mánuð rukkast ekki aftur, annars á sínum mánuði', async () => {
  const heim = () => { const h = heimur({ kv: { nlsh_metraskra: { rows: M.lesaMetraskra(BLAD()), saekt_at: '2026-12-04T10:00:00Z' } } });
    h.manudir.push({ manudur: '2026-12', category_group: 'Raflagnaþéttingar, göt og raufar', nyjar: 5 }); return h; };
  const vista = async (h, lokatala) => { stub(h); await S._innra({ httpMethod: 'POST', body: JSON.stringify({ month: '2026-11', lines: [{ verk_nr: '3.1', lokatala, ajour_nu: 527 }] }) });
    stub(h); const P = await S._reikna('2026-12'); return [lina(P, '2026-11', '3.1').delta, lina(P, '2026-12', '3.1').delta, h.lok.find((r) => r.month === '2026-11' && r.verk_nr === '3.1')]; };
  const h0 = heim(); stub(h0);
  const P0 = await S._reikna('2026-11');
  assert.equal(lina(P0, '2026-11', '3.1').ajour_nu, 527); assert.equal(lina(P0, '2026-11', '3.1').tillaga, 646);   // 532 − 5 + 119
  const [n1, d1, r1] = await vista(heim(), 646);           // tillagan samþykkt
  assert.deepEqual([n1, d1, r1.ajour_vid_vistun, r1.teknar_fram], [35, 5, 527, 0]);
  const [n2, d2, r2] = await vista(heim(), 651);           // desemberverkin 5 sett á nóvember í höndunum
  assert.deepEqual([n2, d2, r2.ajour_vid_vistun, r2.teknar_fram], [40, 0, 532, 5]);
  const [n3, d3, r3] = await vista(heim(), 660);           // þau 5 + 9 handbætt umfram Ajour
  assert.deepEqual([n3, d3, r3.ajour_vid_vistun, r3.teknar_fram], [49, 0, 532, 5]);
});
test('2.11 metrar dagsettir eftir mánaðamót teljast á þeim mánuði', async () => {
  const h = heimur();
  h.raufar.push({ serial_number: '12000', registration_status: 'Done', checked_date: '2026-12-02', execution_date: null, subject: '500x400' });
  stub(h);
  const P = await S._reikna('2026-12');
  assert.equal(P.raufar.stada_nu, 17.08);                  // heildin núna: 15,28 + 1,8
  assert.equal(lina(P, '2026-11', '2.11').tillaga, 15.28); assert.equal(lina(P, '2026-11', '2.11').delta, 6.28);
  assert.equal(lina(P, '2026-12', '2.11').tillaga, 17.08); assert.equal(lina(P, '2026-12', '2.11').delta, 1.8);
});
test('seinni mánuður vistaður á undan: fyrri opni mánuðurinn fær ekkert (sama verk ekki á tveimur listum)', async () => {
  const h = heimur({ lok: [...lokOkt(), { month: '2026-12', verk_nr: '1.2', lokatala: 956, ajour_vid_vistun: 991, teknar_fram: 0, updated_at: '2026-12-20T10:00:00Z' }] }); stub(h);
  const P = await S._reikna('2026-12');
  assert.equal(lina(P, '2026-11', '1.2').regla, 'seinni');
  assert.equal(lina(P, '2026-11', '1.2').delta, 0);
  assert.equal(lina(P, '2026-12', '1.2').delta, 122);
});
test('3.1: bilið fylgir vistuðum efnislista — handbætt lokatala gengur ekki til baka í næsta mánuði', async () => {
  const h = heimur({ lok: [...lokOkt(), { month: '2026-11', verk_nr: '3.1', lokatala: 660, ajour_vid_vistun: 532, teknar_fram: 0, updated_at: '2026-12-05T10:00:00Z' }] });
  h.nu.find((r) => /^Raflagna/.test(r.category_group)).done_alls = 341; stub(h);   // 10 nýjar eftir vistun
  const P = await S._reikna('2026-12');
  assert.equal(lina(P, '2026-11', '3.1').delta, 49);       // 660 − 611
  assert.equal(lina(P, '2026-12', '3.1').tillaga, 670);    // 542 + (660 − 532)
  assert.equal(lina(P, '2026-12', '3.1').delta, 10);
});
test('2.11: staðan kemur úr metraskránni (með línum án verknúmers) + Ajour utan hennar', async () => {
  const h = heimur(); const kall = stub(h);
  const P = await S._reikna('2026-11');
  const l = lina(P, '2026-11', '2.11');
  // skrá 9,48 + utan skrár: 4460 (2,1 lesið) + 11086 (1,9 yfirskrift) + 11679 (1,8 lesið, engin dagsetning) = 15,28
  assert.equal(P.raufar.stada_nu, 15.28); assert.equal(l.tillaga, 15.28); assert.equal(l.regla, 'nu');
  assert.equal(l.delta, 6.28);                             // − 9,0 á síðasta efnislista
  assert.equal(l.upphaed_man, Math.round(6.28 * 0.5 * 11532));
  assert.equal(P.raufar.skra.lifandi, true); assert.equal(P.raufar.skra.an_numers.length, 2); assert.equal(P.raufar.skra.an_numers_m, 3.9);
  assert.equal(P.raufar.rows.find((r) => r.serial_number === '323').skra_metrar, 1.8);
  assert.equal(kall.filter((k) => k.tafla === 'google-sheets').length, 1);
  assert.deepEqual(kall.find((k) => k.tafla === 'google-sheets').body.dataFilters[0].gridRange.sheetId, 225827156);
  // lesna eintakið geymt (einu sinni) — annar lestur með óbreyttu blaði skrifar ekkert
  assert.equal(h.kv.nlsh_metraskra.rows.length, 6);
  const k2 = stub(h); await S._reikna('2026-11');
  assert.equal(skrif(k2).length, 0);
});
test('2.11: Google bregst → síðasta lesna eintak gildir; ekkert eintak → gamla reglan, staðan fer ekki í núll', async () => {
  const h = heimur({ bladBilad: true, kv: { nlsh_metraskra: { rows: M.lesaMetraskra(BLAD()), saekt_at: '2026-12-04T10:00:00Z' } } }); const kall = stub(h);
  const P = await S._reikna('2026-11');
  assert.equal(P.raufar.stada_nu, 15.28); assert.equal(P.raufar.skra.lifandi, false); assert.match(P.raufar.skra.villa, /403/);
  assert.equal(skrif(kall).length, 0);
  const h2 = heimur({ bladBilad: true }); stub(h2);
  const P2 = await S._reikna('2026-11');
  const l = lina(P2, '2026-11', '2.11');
  assert.equal(P2.raufar.stada_nu, null); assert.equal(l.regla, 'manudur');
  assert.equal(l.stada, 9); assert.equal(l.delta, 0);      // fyrri staða + 0 nýjar í nóvember — ekki 0 − 9
});
test('opinn mánuður Á UNDAN sendum mánuði heldur gömlu reglunni', async () => {
  const lok = lokOkt().map((r) => ({ ...r, month: '2026-11' }));   // nóvember sendur, október opinn
  const h = heimur({ lok }); stub(h);
  const P = await S._reikna('2026-11');
  const okt = lina(P, '2026-10', '1.2');
  assert.equal(okt.regla, 'manudur'); assert.equal(okt.tillaga, 35);   // 0 + 35 nýjar í október
  assert.equal(lina(P, '2026-11', '1.2').regla, 'fryst');
});
test('GET skrifar ekkert þegar blaðið er óbreytt; vistun geymir talningu Ajour; sendur mánuður er læstur', async () => {
  const h = heimur({ kv: { nlsh_metraskra: { rows: M.lesaMetraskra(BLAD()), saekt_at: '2026-12-04T10:00:00Z' } } }); let kall = stub(h);
  const r0 = await S._innra({ httpMethod: 'GET', queryStringParameters: { til: '2026-11' } });
  assert.equal(r0.statusCode, 200); assert.equal(skrif(kall).length, 0);
  kall = stub(h);
  const r1 = await S._innra({ httpMethod: 'POST', body: JSON.stringify({ month: '2026-11', lines: [{ verk_nr: '1.2', lokatala: 950 }, { verk_nr: '3.1', lokatala: 651 }, { verk_nr: '2.11', lokatala: 15.28 }] }) });
  assert.equal(r1.statusCode, 200);
  const vist = skrif(kall).filter((k) => k.tafla === 'nlsh_manadarlok');
  assert.equal(vist.length, 1);
  assert.deepEqual(vist[0].body.map((x) => [x.verk_nr, x.lokatala, x.ajour_vid_vistun, x.teknar_fram]), [['1.2', 950, 985, 12], ['3.1', 651, 532, 0], ['2.11', 15.28, null, 0]]);   // 1.2: 973 + 12 teknar fram
  assert.equal(lina(JSON.parse(r1.body), '2026-11', '1.2').delta, 116);
  kall = stub(h);
  const r2 = await S._innra({ httpMethod: 'POST', body: JSON.stringify({ month: FROSINN, lines: [{ verk_nr: '1.2', lokatala: 1 }] }) });
  assert.equal(r2.statusCode, 409); assert.equal(skrif(kall).length, 0);
});

// ── Gallar úr kóðarýni 04.12.2026 ──────────────────────────────────────────────────────────────────
test('3.1: endurvistun með óbreyttri tölu heldur talningunni — skráningar týnast ekki', async () => {
  const h = heimur({ kv: { nlsh_metraskra: { rows: M.lesaMetraskra(BLAD()), saekt_at: '2026-12-04T10:00:00Z' } } });
  const raf = () => h.nu.find((r) => /^Raflagna/.test(r.category_group));
  stub(h);
  await S._innra({ httpMethod: 'POST', body: JSON.stringify({ month: '2026-11', lines: [{ verk_nr: '3.1', lokatala: 651 }] }) });
  assert.equal(h.lok.find((r) => r.month === '2026-11' && r.verk_nr === '3.1').ajour_vid_vistun, 532);
  raf().done_alls = 343; stub(h);                                // 12 nýjar í Ajour eftir vistun
  assert.equal(lina(await S._reikna('2026-12'), '2026-12', '3.1').delta, 12);
  await S._innra({ httpMethod: 'POST', body: JSON.stringify({ month: '2026-11', lines: [{ verk_nr: '3.1', lokatala: 651 }, { verk_nr: '1.2', lokatala: 956 }] }) });
  assert.equal(h.lok.find((r) => r.month === '2026-11' && r.verk_nr === '3.1').ajour_vid_vistun, 532);   // óbreytt tala → óbreytt talning
  stub(h);
  assert.equal(lina(await S._reikna('2026-12'), '2026-12', '3.1').delta, 12);                            // ekki 0
});
test('3.1: talningin sem skjárinn sýndi gildir þegar ný tala er slegin inn', async () => {
  const h = heimur({ kv: { nlsh_metraskra: { rows: M.lesaMetraskra(BLAD()), saekt_at: '2026-12-04T10:00:00Z' } } }); stub(h);
  h.nu.find((r) => /^Raflagna/.test(r.category_group)).done_alls = 343;   // Ajour samstilltist meðan glugginn stóð opinn
  await S._innra({ httpMethod: 'POST', body: JSON.stringify({ month: '2026-11', lines: [{ verk_nr: '3.1', lokatala: 660, ajour_nu: 532 }] }) });
  assert.equal(h.lok.find((r) => r.month === '2026-11' && r.verk_nr === '3.1').ajour_vid_vistun, 532);
});
test('vistun: bregðist forreikningurinn er talningin ekki yfirskrifuð með null', async () => {
  const h = heimur({ lok: [...lokOkt(), { month: '2026-11', verk_nr: '3.1', lokatala: 640, ajour_vid_vistun: 500, teknar_fram: 0, updated_at: '2026-12-01T10:00:00Z' }] });
  const kall = stub(h);
  const fyrra = global.fetch;
  let n = 0;
  global.fetch = async (url, o) => { if (String(url).includes('rpc/nlsh_stada_nuna') && n++ === 0) return { ok: false, status: 503, json: async () => ({}), text: async () => 'nið' }; return fyrra(url, o); };
  await S._innra({ httpMethod: 'POST', body: JSON.stringify({ month: '2026-11', lines: [{ verk_nr: '3.1', lokatala: 645 }] }) });
  const vist = kall.filter((k) => k.tafla === 'nlsh_manadarlok' && k.method === 'POST');
  assert.equal(vist.length, 1); assert.equal('ajour_vid_vistun' in vist[0].body[0], false);
  assert.equal(h.lok.find((r) => r.month === '2026-11' && r.verk_nr === '3.1').ajour_vid_vistun, 500);
});
test('metraskrá: millifyrirsögn hunsuð, samtölulína blaðsins er mælistikan', () => {
  const blad = BLAD(); blad.splice(6, 0, ['', 'Samtals 5. hæð', '', '', 3.0]);
  const r = M.lesaMetraskra(blad);
  assert.equal(M.skraSumma(r), 9.48); assert.equal(r.kontroll, 9.48);
  assert.equal(M.veljaMetraskra(r, null, null).villa, null);
  const vant = M.lesaMetraskra(BLAD().map((x, i) => (i === 10 ? ['', 5221, 860, 430, ''] : x)));   // tómt ummál → reiknað 2,58: stemmir
  assert.equal(M.veljaMetraskra(vant, null, null).villa, null);
  const rangt = BLAD(); rangt[rangt.length - 2] = ['', '1x þettingar', '', '', 20];
  const g = { rows: M.lesaMetraskra(BLAD()), saekt_at: 'x' };
  const v = M.veljaMetraskra(M.lesaMetraskra(rangt), g, null);
  assert.equal(v.lifandi, false); assert.match(v.villa, /samtölulína blaðsins 20/);
});
test('2.11: „1234/1235" — ein lína, tvær skráningar: hvorug telst aftur úr Ajour', () => {
  const skra = M.lesaMetraskra([HAUS, ['', '1234/1235', 500, 400, 1.8], ['', '1x þettingar', '', '', 1.8]]);
  assert.deepEqual(skra.map((s) => [s.verk, s.adrir, s.metrar]), [['1234', ['1235'], 1.8]]);
  const rauf = (sn) => ({ serial_number: sn, done: true, tvitak: false, yfirskrift: null, lesid: { metrar: 1.8 } });
  const R = M.raufarStada([rauf('1234'), rauf('1235')], skra);
  assert.equal(R.stada, 1.8); assert.equal(R.utan_m, 0);
});

// ── Sendur mánuður tengdur Payday AÐEINS í útreikningi (16.12.2026) ───────────────────────────────
const KT = '1111111111';
const sendDrog = () => [{ id: 9, worksite_name: 'Landsspitalinn', work_month: '2026-11', status: 'draft', payday_invoice_id: null, kennitala: KT, customer_name: null,
  total_m_vsk: 1000000, materials_jsonb: [{ nlsh: true, verk_nr: '1.2', stakar: 104, qty: 104, rate_m_vsk: 56224 }] }];
const reikningur = (o = {}) => Object.assign({ id: 77, tilvisun: '900', source: 'payday', status: 'SENT', kt_greidanda: KT, customer_name: 'Verktaki ehf.',
  gjalddagi: '2026-12-09', upphaed_total: 950000, hofudstoll: 766129 }, o);
const KORT = [{ worksite_name: 'Landsspitalinn', customer_name: 'Verktaki ehf.', kt_greidanda: KT, confidence: 'manual', tilvisun: null, retention_pct: 5 }];

test('drög án payday_invoice_id sem tengjast SENT reikningi (95 %) frysta mánuðinn og geta um reikninginn', async () => {
  const h = heimur({ drog: sendDrog(), invoices: [reikningur()], cwmap: KORT });
  const kall = stub(h);
  const P = await S._reikna('2026-11');
  const man = P.skyrsla.manudir.find((m) => m.month === '2026-11');
  assert.equal(man.fryst, true);
  assert.match(man.fryst_heimild, /reikningsdrög #9 \(sent · Payday R-900\)/);
  assert.equal(man.sent.payday_tilvisun, '900');
  const g = lina(P, '2026-11', '1.2');
  assert.deepEqual([g.delta, g.upphaed_man], [104, 104 * 56224]);        // línur draganna, ekki 95 %
  const s = skrif(kall).filter((k) => k.tafla === 'nlsh_manadarlok');
  assert.equal(s.length, 1);
  assert.equal(P.regla.sidasti_sendi, '2026-11');
});
test('enginn tengdur reikningur, rangur status eða endurgerður reikningur: ekkert frystist', async () => {
  const endurgerd = [
    reikningur({ id: 71, tilvisun: '389', status: 'CANCELLED', upphaed_total: 1000000 }),
    reikningur({ id: 72, tilvisun: '395', status: 'CREDIT', upphaed_total: -1000000, hofudstoll: -806452 }),
    reikningur({ id: 73, tilvisun: '396', status: 'PAID', upphaed_total: 870000 }),      // ekki 100, 95 né 90 %: aðeins endurgerðarreglan nær honum
  ];
  for (const invoices of [[], [reikningur({ status: 'DRAFT' })], [reikningur({ upphaed_total: 940000 })], endurgerd]) {
    const kall = stub(heimur({ drog: sendDrog(), invoices, cwmap: KORT }));
    const P = await S._reikna('2026-11');
    const man = P.skyrsla.manudir.find((m) => m.month === '2026-11');
    assert.equal(man.fryst, false); assert.equal(man.sent, null);
    assert.equal(skrif(kall).filter((k) => k.tafla === 'nlsh_manadarlok').length, 0);
  }
});
