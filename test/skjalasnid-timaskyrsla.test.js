'use strict';
/* Tímaskýrslan (fylgiskjal með reikningi) og samsetta skjalið (efnislisti + tímaskýrsla) í nýja skjalaútlitinu (30.12.2026).
   Nýja skjalið verður að bera hverja línu, hvert nafn og hverja tölu sem gamli teiknarinn (drawTimabokPage) ber, í sömu röð; vistunin
   er sama kallið á /api/pdf-store; og bregðist nýja útlitið tekur gamli teiknarinn við. Samantekt á starfsmann klofnar aldrei milli
   síðna (Agnar 28.12.2026). Öll gögn eru tilbúin. */
const test = require('node:test');
const assert = require('node:assert');
const H = require('./_skjalasnid-hjalp.js');
const L = require('../netlify/functions/_efnislisti-lestur.js');

const FOLL = ['snidPdfVista', 'snidBhCss', 'snidEfnislistiSida', 'snidTimabokSida', 'tbkSavedYf', 'drawTimabokPage', 'drawEfnislistiPage', 'buildAndSaveTimabokPdf', 'buildAndSaveCombinedPdf'];
const NAFN = 'Dæmiturninn — 3. hæð', MAN = '2026-11';
const TILVIK = {
  stutt: { rows: H.timar(3, 1), yf: { on: false, thr: 8 } },
  venjulegt: { rows: H.timar(8, 3), yf: { on: false, thr: 8 } },
  yfirvinna: { rows: H.timar(9, 4, true), yf: { on: true, thr: 8 } },
  yfirvinna75: { rows: H.timar(5, 2, true), yf: { on: true, thr: 7.5 } },
  langt: { rows: H.timar(30, 5, true), yf: { on: true, thr: 8 } },
  tomt: { rows: [], yf: { on: false, thr: 8 } },
  ofugrod: { rows: H.timar(6, 3).reverse().concat([{ date: '2026-11-02', employee: 'anna prófsdóttir', time_in: '', time_out: '', hours: 2.25 }]), yf: null },
  framandi: { rows: [{ date: '2026-11-03', employee: 'žaneta <b>próf</b> & co', time_in: '07:30', time_out: '15:45', hours: 8.25 }, { date: '', employee: '', time_in: '', time_out: '', hours: 0 }], yf: { on: false, thr: 8 } },
};
const lag = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();

function badar(tilvik, o) {
  const { c } = H.samhengi({ foll: FOLL });
  if (o && o.vistad) c.state.ui.timabok_edits = { [NAFN + '|' + MAN]: { yfirvinna: o.vistad } };
  const Doc = H.gerviJsPdf();
  const doc = new Doc({ unit: 'pt', format: 'a4' });
  const yf = o && 'yf' in o ? o.yf : tilvik.yf;
  c.drawTimabokPage(doc, 'data:image/png;base64,AAAA', NAFN, MAN, tilvik.rows, yf);
  const S = c.skjalasnid();
  const html = S.skjal({ titill: 'Tímaskýrsla', sidur: [c.snidTimabokSida(S, NAFN, MAN, tilvik.rows, yf)], css: c.snidBhCss() });
  return { doc, html, c };
}

for (const [nafn, tilvik] of Object.entries(TILVIK)) {
  test('tímaskýrsla · ' + nafn + ': sömu línur, nöfn og tölur og í gamla skjalinu, í sömu röð', () => {
    const { doc, html, c } = badar(tilvik);
    const nytt = lag(H.an(html));
    for (const t of H.gamlirTextar(doc)) assert.ok(nytt.includes(lag(t)), 'vantar í nýja skjalið: „' + t + '“');
    const [maeting, samantekt] = H.toflur(html);
    const on = !!(tilvik.yf && tilvik.yf.on);
    // mætingartaflan: hver lína gamla skjalsins, reit fyrir reit og í sömu röð (elst efst, svo eftir nafni)
    assert.deepStrictEqual(maeting.bolur.filter((r) => r.kl !== 'al').map((r) => r.reitir), doc.toflur[0].body);
    assert.deepStrictEqual(maeting.haus.map(lag), doc.toflur[0].head[0].map(lag), 'dálkaheiti mætingar');
    assert.strictEqual(maeting.haus.length, on ? 7 : 5);
    // samantektin: sömu starfsmenn, dagar og tímar
    assert.deepStrictEqual(samantekt.bolur.map((r) => r.reitir), doc.toflur[1].body);
    assert.deepStrictEqual(samantekt.haus.map(lag), doc.toflur[1].head[0].map(lag), 'dálkaheiti samantektar');
    // samtölur: sömu orð og tölur og gamla skjalið skrifar undir töfluna
    const alls = doc.textar[doc.textar.findIndex((t) => t.t === 'Tímar alls') + 1].t;
    if (on) {
      const dv = doc.textar[doc.textar.findIndex((t) => t.t === 'Dagvinna') + 1].t, yfir = doc.textar.find((t) => /^Yfirvinna \(yfir /.test(t.t)), yf = doc.textar[doc.textar.indexOf(yfir) + 1].t;
      assert.deepStrictEqual(H.saRadir(html), [['Dagvinna', dv], [yfir.t, yf], ['Tímar alls', alls]]);
      assert.ok(!maeting.bolur.some((r) => r.kl === 'al'));
    } else {
      assert.deepStrictEqual(maeting.bolur.filter((r) => r.kl === 'al').map((r) => r.reitir), [['', '', '', 'Tímar alls', alls]]);
      assert.deepStrictEqual(H.saRadir(html), []);
    }
    assert.strictEqual(alls, c._phr(tilvik.rows.reduce((a, r) => a + (Number(r.hours) || 0), 0)), 'heildartímar');
  });
}

test('tímaskýrsla: haus, heiti og félagið', () => {
  const { html } = badar(TILVIK.venjulegt);
  assert.ok(html.includes('<div class="pi" data-d="Nóvember 2026">'), 'mánuðurinn í pillunni');
  assert.ok(html.includes('<div class="eb">Tímaskýrsla · fylgiskjal með reikningi</div><h1>Dæmiturninn — 3. hæð</h1>'));
  assert.ok(html.includes('<div class="th"><b>Brunahólf ehf</b></div>'), 'nafn félagsins stendur sem texti, eins og í gamla hausnum');
  assert.ok(/<h2>Mæting starfsmanna<\/h2>/.test(html) && /<h2>Samantekt á starfsmann<\/h2>/.test(html));
  assert.ok(html.includes('data-k="0.35"') && html.includes('data-buid="0"'), 'þétt síða án „búið“-merkis, eins og á prufusíðunni');
  assert.ok(!/Slökkvitæki/.test(H.an(html)));
});

test('tímaskýrsla: samantekt á starfsmann klofnar aldrei milli síðna; mætingin má skiptast', () => {
  const { html } = badar(TILVIK.langt);
  const kort = [...html.matchAll(/<div class="([^"]*kort)"><div class="kh">(?:<i>\d+<\/i> )?<h2>([^<]*)<\/h2>/g)].map((m) => [m[2], m[1]]);
  assert.deepStrictEqual(kort, [['Mæting starfsmanna', 'kort'], ['Samantekt á starfsmann', 'heil kort']]);
  // síðuskiptingin (snida) klýfur aðeins einingar sem BYRJA á klasanum „kort“
  const { c } = H.samhengi({ foll: FOLL });
  assert.ok(/className\.indexOf\('kort'\) !== 0\) return false/.test(c.skjalasnid.toString()), 'forsenda: skipta() í sniðinu lætur „heil kort“ í friði');
  assert.ok(c.snidBhCss().includes('.heil.kort'));
});

test('tímaskýrsla: nöfn með hástaf (aðeins birting), HTML í nafni er texti, tómir reitir standa tómir', () => {
  const { html } = badar(TILVIK.framandi);
  const [maeting, samantekt] = H.toflur(html);
  assert.deepStrictEqual(maeting.bolur[0].reitir, ['', '', '', '', '0,00'].map((x, i) => (i === 1 ? '' : x)), 'röð án dagsetningar og nafns raðast fremst');
  assert.deepStrictEqual(maeting.bolur[1].reitir, ['03/11/2026', 'Žaneta <b>próf</b> & Co', '07:30', '15:45', '8,25']);
  assert.ok(html.includes('Žaneta &lt;b&gt;próf&lt;/b&gt; &amp; Co'), 'nafnið er texti, ekki mark');
  assert.deepStrictEqual(samantekt.bolur.map((r) => r.reitir[0]), ['—', 'Žaneta <b>próf</b> & Co']);
  const v = H.toflur(badar(TILVIK.yfirvinna).html)[0].bolur.map((r) => r.reitir);
  assert.ok(v.some((r) => r[1] === 'Łukasz Przykładowy') && v.some((r) => r[1] === 'Karl-Jóhann Prófsson'), 'hástafur í hverjum nafnlið, líka eftir bandstrik');
  assert.ok(v.some((r) => r[5] === '') && v.some((r) => r[5] === '2,50'), 'yfirvinnudálkurinn er tómur þegar engin yfirvinna er á línunni');
});

test('tímaskýrsla: yfirvinnustilling sem vantar er sótt í vistaða eintakið, eins og gamli teiknarinn gerir', () => {
  const { doc, html } = badar(TILVIK.yfirvinna75, { yf: undefined, vistad: { on: true, thr: 7.5 } });
  assert.ok(doc.textar.some((t) => t.t === 'Yfirvinna (yfir 7,5 klst/dag)'), 'forsenda: gamla skjalið notar vistuðu stillinguna');
  assert.strictEqual(H.saRadir(html)[1][0], 'Yfirvinna (yfir 7,5 klst/dag)');
  assert.deepStrictEqual(H.toflur(html)[0].bolur.map((r) => r.reitir), doc.toflur[0].body);
  const an = badar(TILVIK.yfirvinna75, { yf: undefined });   // ekkert vistað → engin yfirvinnuskipting
  assert.strictEqual(H.toflur(an.html)[0].haus.length, 5);
  assert.deepStrictEqual(H.toflur(an.html)[0].bolur.filter((r) => r.kl !== 'al').map((r) => r.reitir), an.doc.toflur[0].body);
});

test('tímaskýrsla: mánuður sem er ekki á sniðinu ÁÁÁÁ-MM fer í gegnum monthLabelStatic, eins og áður', () => {
  const { c } = H.samhengi({ foll: FOLL });
  const S = c.skjalasnid();
  const Doc = H.gerviJsPdf(), doc = new Doc({});
  c.drawTimabokPage(doc, null, 'Dæmi', '', [], null);
  const html = S.skjal({ sidur: [c.snidTimabokSida(S, 'Dæmi', '', [], null)] });
  const pilla = (/data-d="([^"]*)"/.exec(html) || [])[1];
  assert.ok(doc.textar.some((t) => t.t === H.afkoda(pilla)) || pilla === '', 'pillan ber sama mánaðartexta og gamli hausinn: „' + pilla + '“');
});

// ── vistunin ──
const DATA = { ws: 'Dæmiturninn', cust: 'Dæmi ehf.', kt: '000000-0000', addr: 'Dæmigata 1', tilv: '', fra: '2026-11-01', til: '2026-11-30', dateText: '', vegna: '', notes: '', rate: H.RATE,
  c: H.reikna({ dvH: 42.5, evH: 6.25, km: 124, matLines: [{ label: 'Eldvarnarkítti 310 ml', price: 2490, qty: 14, total: 34860 }] }) };
const ROWS = H.timar(8, 3, true), YF = { on: true, thr: 8 };

test('tímaskýrsla vistuð í nýja útlitinu: sama kall á /api/pdf-store og áður', async () => {
  const s = H.samhengi({ foll: FOLL });
  const svar = await s.c.buildAndSaveTimabokPdf(NAFN, MAN, ROWS, true, YF);
  assert.strictEqual(s.kall.length, 1);
  assert.deepStrictEqual(s.kall[0].body, { fileName: 'Dæmiturninn — 3. hæð - Tímaskýrsla - Nóvember 2026.pdf', contentBase64: 'TllUVA==', worksite_name: NAFN, work_month: MAN, doc_type: 'timabok_pdf', overwrite: true });
  assert.strictEqual(s.teljari.loadJsPdf, 0, 'gamli teiknarinn fer ekki af stað');
  assert.strictEqual(svar.webViewLink, 'https://daemi.test/skjal.pdf');
  assert.strictEqual(svar.downloadUrl, 'https://daemi.test/skjal.pdf');
  assert.ok(s.c.sidastaHtml.includes('<h2>Mæting starfsmanna</h2>') && s.c.sidastaHtml.includes('Yfirvinna (yfir 8 klst/dag)'));
  assert.strictEqual((s.c.sidastaHtml.match(/<div class="sida/g) || []).length, 1);
  // kallarinn í hub/openTimabok.js sendir overwrite = undefined
  const u = H.samhengi({ foll: FOLL });
  await u.c.buildAndSaveTimabokPdf(NAFN, MAN, ROWS, undefined, YF);
  assert.strictEqual(u.kall[0].body.overwrite, false);
});

test('tímaskýrsla · varaleiðin: snið vantar · neyðarrofi · teikning kastar → gamla útlitið, sama kall', async () => {
  const vaent = { fileName: 'Dæmiturninn — 3. hæð - Tímaskýrsla - Nóvember 2026.pdf', contentBase64: 'R0FNQUxU', worksite_name: NAFN, work_month: MAN, doc_type: 'timabok_pdf', overwrite: false };
  for (const [hvad, o, villur] of [['snið vantar', { snid: false }, 0], ['neyðarrofi', { gamalt: true }, 0], ['teikning kastar', { pdf: async () => { throw new Error('autt'); } }, 1]]) {
    const s = H.samhengi(Object.assign({ foll: FOLL }, o));
    const svar = await s.c.buildAndSaveTimabokPdf(NAFN, MAN, ROWS, false, YF);
    assert.deepStrictEqual(s.kall.map((k) => k.body), [vaent], hvad + ': eitt kall, gamla skjalið');
    assert.strictEqual(s.teljari.loadJsPdf, 1, hvad);
    assert.strictEqual(s.villur.length, villur, hvad + ': skráðar bilanir');
    assert.strictEqual(svar.webViewLink, 'https://daemi.test/skjal.pdf');
    assert.ok(s.skjol[0].toflur.length === 2 && s.skjol[0].textar.some((t) => t.t === 'Tímar alls'), hvad + ': gamli teiknarinn teiknaði');
  }
  const t = H.samhengi({ foll: FOLL, pdf: async () => { throw new Error('autt'); } });
  await t.c.buildAndSaveTimabokPdf(NAFN, MAN, ROWS, false, YF);
  assert.deepStrictEqual(t.villur, [['skjalasnid_pdf_brast: Tímaskýrsla', 'autt']]);
});

test('samsett skjal (efnislisti + tímaskýrsla) í nýja útlitinu: tvær síður í einu skjali, sama kall og áður', async () => {
  const s = H.samhengi({ foll: FOLL });
  const svar = await s.c.buildAndSaveCombinedPdf('Dæmiverk', MAN, DATA, ROWS, YF, true);
  assert.deepStrictEqual(s.kall.map((k) => k.body), [{ fileName: 'Dæmiturninn - Efnislisti - Nóvember 2026.pdf', contentBase64: 'TllUVA==', worksite_name: 'Dæmiverk', work_month: MAN, doc_type: 'efnislisti_timabok_pdf', overwrite: true }]);
  assert.strictEqual(s.teljari.loadJsPdf, 0);
  assert.strictEqual(svar.webViewLink, 'https://daemi.test/skjal.pdf');
  const h = s.c.sidastaHtml, sidur = h.split('<div class="sida').slice(1);
  assert.strictEqual(sidur.length, 2);
  assert.ok(sidur[0].includes('<div class="eb">Verðskrá / tilboð</div><h1>Dæmiturninn</h1>') && sidur[0].includes('Samtals með vsk'), 'efnislistinn er fremst');
  assert.ok(sidur[1].includes('<div class="eb">Tímaskýrsla · fylgiskjal með reikningi</div><h1>Dæmiverk</h1>'), 'tímaskýrslan ber heiti verksins (name), eins og áður');
  // kallarinn í hub/renderGerdReikninga.js sendir ekki overwrite
  const u = H.samhengi({ foll: FOLL });
  await u.c.buildAndSaveCombinedPdf('Dæmiverk', MAN, DATA, ROWS, YF);
  assert.strictEqual(u.kall[0].body.overwrite, false);
});

test('samsett skjal · varaleiðin: gamla útlitið með efnislista á bls. 1 og tímaskýrslu á bls. 2', async () => {
  const vaent = { fileName: 'Dæmiturninn - Efnislisti - Nóvember 2026.pdf', contentBase64: 'R0FNQUxU', worksite_name: 'Dæmiverk', work_month: MAN, doc_type: 'efnislisti_timabok_pdf', overwrite: false };
  for (const [hvad, o] of [['snið vantar', { snid: false }], ['neyðarrofi', { gamalt: true }], ['teikning kastar', { pdf: async () => { throw new Error('autt'); } }], ['tómt PDF', { pdf: async () => null }]]) {
    const s = H.samhengi(Object.assign({ foll: FOLL }, o));
    await s.c.buildAndSaveCombinedPdf('Dæmiverk', MAN, DATA, ROWS, YF, false);
    assert.deepStrictEqual(s.kall.map((k) => k.body), [vaent], hvad);
    assert.strictEqual(s.skjol[0].bls, 2, hvad + ': tvær síður í gamla skjalinu');
    assert.deepStrictEqual(s.skjol[0].toflur.map((t) => t.bls), [1, 2, 2], hvad + ': efnislisti á bls. 1, mæting og samantekt á bls. 2');
  }
  const t = H.samhengi({ foll: FOLL, pdf: async () => { throw new Error('autt'); } });
  await t.c.buildAndSaveCombinedPdf('Dæmiverk', MAN, DATA, ROWS, YF, false);
  assert.deepStrictEqual(t.villur, [['skjalasnid_pdf_brast: Efnislisti og tímaskýrsla', 'autt']]);
});

test('lesarinn les sömu efnislínur úr samsetta skjalinu, nýju og gömlu; tímaskýrslan bætir engri línu við', () => {
  const { c } = H.samhengi({ foll: FOLL });
  const S = c.skjalasnid();
  for (const [rows, yf] of [[ROWS, YF], [H.timar(8, 3), { on: false, thr: 8 }], [H.timar(30, 5, true), { on: true, thr: 8 }]]) {
    const Doc = H.gerviJsPdf(), doc = new Doc({});
    c.drawEfnislistiPage(doc, null, DATA); doc.addPage(); c.drawTimabokPage(doc, null, 'Dæmiverk', MAN, rows, yf);
    const html = S.skjal({ sidur: [c.snidEfnislistiSida(S, DATA), c.snidTimabokSida(S, 'Dæmiverk', MAN, rows, yf)], css: c.snidBhCss() });
    const gamalt = L.lesaRadir(H.gamlarLesaraRadir(doc)), nytt = L.lesaRadir(H.lesaraRadir(html));
    assert.deepStrictEqual(nytt, gamalt);
    assert.deepStrictEqual(L.velja([nytt], DATA.c.net), L.velja([gamalt], DATA.c.net));
    assert.strictEqual(L.velja([nytt], DATA.c.net).hvernig, '=', 'summan stemmir við upphæð án VSK');
    assert.deepStrictEqual(L.lesaRadir(H.lesaraRadir(S.skjal({ sidur: [c.snidTimabokSida(S, 'Dæmiverk', MAN, rows, yf)] }))), [], 'tímaskýrslan ein ber enga efnislínu');
  }
});
