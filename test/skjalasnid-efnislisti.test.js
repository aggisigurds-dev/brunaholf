'use strict';
/* Efnislisti verka og gataverka í nýja skjalaútlitinu (30.12.2026).
   Þetta eru peningaskjöl: nýja skjalið verður að bera HVERN texta og HVERJA tölu sem gamli teiknarinn (drawEfnislistiPage,
   drawGatEfnislistiPage) ber, vistunin verður að vera sama kallið á /api/pdf-store, og bregðist nýja útlitið tekur gamli teiknarinn við.
   Lesarinn netlify/functions/_efnislisti-lestur.js (les efni og tíma úr vistaða PDF-inu) verður að lesa sömu línur úr nýja skjalinu.
   Öll gögn eru tilbúin. */
const test = require('node:test');
const assert = require('node:assert');
const H = require('./_skjalasnid-hjalp.js');
const L = require('../netlify/functions/_efnislisti-lestur.js');

const FOLL = ['snidPdfVista', 'snidBhCss', 'snidEfnislistiSida', 'snidGatEfnislistiSida', 'drawEfnislistiPage', 'drawGatEfnislistiPage', 'buildAndSaveEfnislistiPdf', 'buildAndSaveGatEfnislistiPdf'];

// ── tilbúin gögn, sama lögun og grPdfData() / pdfData() í hub/renderGerdReikninga.js ──
const reikna = (c) => {
  const x = Object.assign({ dvH: 0, dvR: 12900, evH: 0, evR: 18900, km: 0, fr: 0, gj: 0, stadf: 0, sma: 0, matLines: [], discPct: 0, fixed: 0 }, c);
  x.dvAmt = Math.round(x.dvH * x.dvR); x.evAmt = Math.round(x.evH * x.evR); x.kmAmt = Math.round(x.km * 190); x.frAmt = Math.round(x.fr * 6500); x.gjAmt = x.gj;
  x.matSum = x.matLines.reduce((a, m) => a + m.total, 0);
  x.net0 = x.dvAmt + x.evAmt + x.kmAmt + x.frAmt + x.gjAmt + x.matSum + x.sma + x.stadf;
  x.disc = Math.round(x.net0 * x.discPct / 100); x.net = x.net0 - x.disc; x.vsk = Math.round(x.net * 0.24); x.total = x.net + x.vsk;
  x.displayTotal = x.fixed > 0 ? x.fixed : x.total;
  return x;
};
const RATE = { km: 190, ferd: 6500, vsk: 24, sma: 275, stadf: 25000 };
const efni = (n) => Array.from({ length: n }, (_, i) => ({ label: 'Brunaþéttiefni nr. ' + (i + 1), price: 1000 + i * 150, qty: (i % 4) + 1, total: (1000 + i * 150) * ((i % 4) + 1) }));
const DAEMI = {
  stutt: { ws: 'Dæmigata 1', cust: 'Dæmi ehf.', kt: '000000-0000', addr: 'Dæmigata 1, 000 Dæmibær', tilv: '', fra: '2026-11-01', til: '2026-11-30', dateText: '', vegna: '', notes: 'innri nóta sem prentast aldrei',
    rate: RATE, c: reikna({ dvH: 8 }) },
  venjulegt: { ws: 'Dæmiturninn — 3. hæð', cust: 'Dæmi & synir ehf.', kt: '000000-0000', addr: 'Prófgata 7, 000 Prófbær', tilv: 'DÆMI-4471', fra: '2026-11-01', til: '2026-11-30', dateText: '', vegna: 'Brunaþéttingar í tæknirými', notes: '',
    rate: RATE, c: reikna({ dvH: 42.5, evH: 6.25, km: 124, fr: 3, gj: 4500, stadf: 25000, sma: Math.round(48.75 * 275),
      matLines: [{ label: 'Eldvarnarkítti 310 ml', price: 2490, qty: 14, total: 34860 }, { label: 'Steinull 50 mm (plata)', price: 1890, qty: 6.5, total: 12285 }, { label: 'Ónotuð lína', price: 500, qty: 0, total: 0 }] }) },
  afslattur: { ws: 'Dæmihöfn', cust: 'Dæmi ehf.', kt: '000000-0000', addr: '', tilv: '', fra: '2026-10-01', til: '2026-10-31', dateText: 'Vika 41 til 44', vegna: '', notes: '',
    rate: RATE, c: reikna({ dvH: 20, evH: 2, discPct: 7.5, matLines: efni(3) }) },
  fastverd: { ws: 'Dæmiskóli', cust: 'Dæmibær', kt: '', addr: 'Skólagata 2', tilv: '', fra: '2026-09-01', til: '2026-09-30', dateText: '', vegna: '', notes: '',
    rate: RATE, c: reikna({ dvH: 10, discPct: 10, fixed: 150000 }) },
  tomt: { ws: '', cust: '', kt: '', addr: '', tilv: 'T-1', fra: '2026-11-01', til: '2026-11-30', dateText: '', vegna: '', notes: '', rate: RATE, c: reikna({}) },
  framandi: { ws: 'Łódź-hús „Čapek“ – norðurálma', cust: 'Žiželka & Søn ehf.', kt: '000000-0000', addr: 'Þjóðgata 5', tilv: '', fra: '2026-11-01', til: '2026-11-30', dateText: '', vegna: 'Rör Ø110 <prófun> & frágangur', notes: '',
    rate: RATE, c: reikna({ dvH: 3, matLines: [{ label: 'Kragi Ø110 – „sérpöntun“ <b>', price: 6162, qty: 2, total: 12324 }] }) },
  langt: { ws: 'Dæmiturninn', cust: 'Dæmi ehf.', kt: '000000-0000', addr: 'Dæmigata 1', tilv: '', fra: '2026-11-01', til: '2026-11-30', dateText: '', vegna: '', notes: '',
    rate: RATE, c: reikna({ dvH: 160, evH: 31.5, km: 800, fr: 20, stadf: 25000, sma: Math.round(191.5 * 275), matLines: efni(70) }) },
};
const gat = (n, stadf) => {
  const lines = Array.from({ length: n }, (_, i) => { const price = 1500 + i * 700, qty = 3 + i * 2; return { label: 'Brunalokanir á stærðum Ø' + String(30 + i * 20).padStart(3, '0') + '-' + String(50 + i * 20).padStart(3, '0'), price, qty, total: price * qty }; });
  const net = lines.reduce((a, l) => a + l.total, 0) + (stadf || 0), vsk = Math.round(net * 0.24);
  return { ws: 'Dæmireitur — hús ' + n, cust: 'Dæmi verktakar ehf.', kt: '000000-0000', addr: 'Dæmigata 9, 000 Dæmibær', fra: '2026-11-01', til: '2026-11-30', lines, stadf: stadf || 0, net, vsk, vskPct: 24, total: net + vsk };
};
const GAT = { stutt: gat(1, 0), venjulegt: gat(6, 25000), langt: gat(60, 25000), tomt: Object.assign(gat(0, 0), { cust: '', kt: '', addr: '' }), vegna: Object.assign(gat(2, 0), { vegna: 'Lagnagöt í kjallara', vskPct: 0 }) };

const lag = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
// gamla skjalið teiknað með uppgerðar-jsPDF, nýja síðan smíðuð úr SÖMU gögnum
function badar(teikna, sida, data) {
  const { c } = H.samhengi({ foll: FOLL });
  const Doc = H.gerviJsPdf();
  const doc = new Doc({ unit: 'pt', format: 'a4' });
  c[teikna](doc, 'data:image/png;base64,AAAA', data);
  const S = c.skjalasnid();
  const html = S.skjal({ titill: 'Efnislisti', sidur: [c[sida](S, data)], css: c.snidBhCss() });
  return { doc, html, c };
}

for (const [nafn, data] of Object.entries(DAEMI)) {
  test('efnislisti verks · ' + nafn + ': nýja skjalið ber hvern texta og hverja línu þess gamla', () => {
    const { doc, html } = badar('drawEfnislistiPage', 'snidEfnislistiSida', data);
    const nytt = lag(H.an(html));
    for (const t of H.gamlirTextar(doc)) assert.ok(nytt.includes(lag(t)), 'vantar í nýja skjalið: „' + t + '“');
    // hver töflulína gamla skjalsins er til sem lína í því nýja, reit fyrir reit (sömu orð, sömu tölur)
    const nyjar = H.trRadir(html).map((r) => r.reitir.join(' | '));
    for (const r of doc.toflur[0].body) assert.ok(nyjar.includes(r.join(' | ')), 'línan vantar eða er breytt: ' + r.join(' | '));
    assert.strictEqual(H.trRadir(html).filter((r) => r.kl !== 'fy').length - 1, doc.toflur[0].body.filter((r) => r.length > 1).length, 'fjöldi lína');
    assert.strictEqual(H.trRadir(html).filter((r) => r.kl === 'fy').length, doc.toflur[0].body.filter((r) => r.length === 1).length, 'fjöldi flokka');
    assert.ok(!nytt.includes('innri nóta'), 'innri athugasemd má aldrei prentast');
    assert.ok(!/<b>\s*<b>|&lt;b&gt;<\/b>/.test(html.replace(/<style[\s\S]*?<\/style>/, '')) || nafn === 'framandi');
  });
}

test('efnislisti verks: samtölurnar eru þær sömu og í gamla skjalinu, í sömu röð', () => {
  const { html, c } = badar('drawEfnislistiPage', 'snidEfnislistiSida', DAEMI.venjulegt);
  const x = DAEMI.venjulegt.c;
  assert.deepStrictEqual(H.saRadir(html), [['Samtals án vsk', c._pkr(x.net)], ['Vsk (24%)', c._pkr(x.vsk)], ['Samtals með vsk', Math.round(x.displayTotal).toLocaleString('is-IS') + ' kr']]);
  const f = badar('drawEfnislistiPage', 'snidEfnislistiSida', DAEMI.fastverd).html;
  assert.deepStrictEqual(H.saRadir(f)[2], ['Samtals með vsk (fast verð)', (150000).toLocaleString('is-IS') + ' kr']);
  const a = badar('drawEfnislistiPage', 'snidEfnislistiSida', DAEMI.afslattur).html;
  assert.ok(H.trRadir(a).some((r) => r.reitir[0] === 'Afsláttur (7.5%)' && r.reitir[3] === '−' + c._pkr(DAEMI.afslattur.c.disc)), 'afsláttarlínan');
  assert.ok(H.an(a).includes('Vika 41 til 44'), 'frjáls dagsetningartexti ræður pillunni');
  assert.ok(!H.an(a).includes('01/10/2026'), 'tímabilið prentast ekki þegar frjáls texti er valinn (eins og í gamla)');
});

test('efnislisti verks: haus, aðilar og tóm svæði', () => {
  const v = badar('drawEfnislistiPage', 'snidEfnislistiSida', DAEMI.venjulegt).html;
  assert.ok(v.includes('<div class="pi" data-d="01/11/2026 til 30/11/2026">'));
  assert.ok(v.includes('<div class="eb">Verðskrá / tilboð</div><h1>Dæmiturninn — 3. hæð</h1>'));
  assert.ok(v.includes('<div class="eb">Verkkaupi</div><b>Dæmi &amp; synir ehf.</b><span>kt. 000000-0000<br>Prófgata 7, 000 Prófbær<br>Tilvísun: DÆMI-4471</span>'));
  assert.ok(H.an(v).includes('Vegna: Brunaþéttingar í tæknirými'));
  assert.ok(H.an(v).includes('Brunahólf ehf'));
  assert.ok(!/Slökkvitæki/.test(H.an(v)));
  const t = badar('drawEfnislistiPage', 'snidEfnislistiSida', DAEMI.tomt).html;
  assert.ok(!H.an(t).includes('Verkkaupi'), 'enginn verkkaupi skráður → ekkert Verkkaupa-kort (eins og í gamla)');
  assert.ok(!H.an(t).includes('kt.'), 'engin kennitala → engin kt.-lína');
  assert.ok(H.an(t).includes('Tilvísun: T-1'), 'tilvísun prentast þótt verkkaupa vanti (eins og í gamla)');
  assert.ok(!H.an(t).includes('Vegna:'));
  const f = badar('drawEfnislistiPage', 'snidEfnislistiSida', DAEMI.framandi).html;
  assert.ok(f.includes('Kragi Ø110 – „sérpöntun“ &lt;b&gt;'), 'HTML í heiti er texti, ekki mark');
  assert.ok(f.includes('<h1>Łódź-hús „Čapek“ – norðurálma</h1>'));
});

for (const [nafn, data] of Object.entries(GAT)) {
  test('efnislisti gataverks · ' + nafn + ': nýja skjalið ber hvern texta og hverja línu þess gamla', () => {
    const { doc, html } = badar('drawGatEfnislistiPage', 'snidGatEfnislistiSida', data);
    const nytt = lag(H.an(html));
    for (const t of H.gamlirTextar(doc)) assert.ok(nytt.includes(lag(t)), 'vantar í nýja skjalið: „' + t + '“');
    const nyjar = H.trRadir(html).map((r) => r.reitir.join(' | '));
    for (const r of doc.toflur[0].body) assert.ok(nyjar.includes(r.join(' | ')), 'línan vantar eða er breytt: ' + r.join(' | '));
    assert.deepStrictEqual(H.saRadir(html), doc.toflur[0].foot, 'samtölurnar þrjár, sömu orð og tölur');
    assert.deepStrictEqual(H.trRadir(html)[0].reitir, doc.toflur[0].head[0], 'dálkaheitin');
  });
}

test('lesarinn (_efnislisti-lestur.js) les sömu línur úr nýja skjalinu og því gamla, og summan stemmir við reikninginn', () => {
  for (const [nafn, data] of Object.entries(DAEMI)) {
    const { doc, html } = badar('drawEfnislistiPage', 'snidEfnislistiSida', data);
    const gamalt = L.lesaRadir(H.gamlarLesaraRadir(doc)), nytt = L.lesaRadir(H.lesaraRadir(html));
    assert.deepStrictEqual(nytt, gamalt, nafn + ': lesnar línur');
    assert.deepStrictEqual(L.velja([nytt], data.c.net), L.velja([gamalt], data.c.net), nafn + ': úrskurður lesarans');
  }
  // venjulegt skjal án afsláttar: lesarinn VELUR skjalið (summa línanna = upphæð án VSK)
  const v = L.velja([L.lesaRadir(H.lesaraRadir(badar('drawEfnislistiPage', 'snidEfnislistiSida', DAEMI.venjulegt).html))], DAEMI.venjulegt.c.net);
  assert.ok(v && v.hvernig === '=', 'venjulegt skjal á að stemma nákvæmlega');
  assert.deepStrictEqual(v.linur.find((l) => l.lysing === 'Dagvinna'), { lysing: 'Dagvinna', magn: 42.5, eining: 'klst' });
  assert.ok(v.linur.some((l) => l.lysing === 'Smáhlutagjald' && l.magn === 1), 'svigatextinn er hreinsaður burt og magnið verður 1');
  for (const [nafn, data] of Object.entries(GAT)) {
    const { doc, html } = badar('drawGatEfnislistiPage', 'snidGatEfnislistiSida', data);
    const gamalt = L.lesaRadir(H.gamlarLesaraRadir(doc)), nytt = L.lesaRadir(H.lesaraRadir(html));
    assert.deepStrictEqual(nytt, gamalt, 'gataverk ' + nafn + ': lesnar línur');
    assert.deepStrictEqual(L.velja([nytt], data.net), L.velja([gamalt], data.net), 'gataverk ' + nafn + ': úrskurður lesarans');
  }
  const g = L.velja([L.lesaRadir(H.lesaraRadir(badar('drawGatEfnislistiPage', 'snidGatEfnislistiSida', GAT.venjulegt).html))], GAT.venjulegt.net);
  assert.ok(g && g.linur[0].lysing === 'Göt Ø30-050 mm' && g.linur[0].magn === 3, 'gataverk: lesið og hreinsað');
});

// ── vistunin: sama kall, sama skráarheiti, sama skilagildi; varaleiðin í þremur tilvikum ──
const VAENT = { fileName: 'Dæmiturninn — 3. hæð - Efnislisti - Nóvember 2026.pdf', worksite_name: 'Dæmiverk', work_month: '2026-11', doc_type: 'efnislisti_pdf' };
async function vista(o, fn, data, yfir) {
  const s = H.samhengi(Object.assign({ foll: FOLL }, o));
  const svar = await s.c[fn || 'buildAndSaveEfnislistiPdf']('Dæmiverk', '2026-11', data || DAEMI.venjulegt, yfir);
  return Object.assign(s, { svar });
}

test('vistun í nýja útlitinu: sama kall á /api/pdf-store og áður, gamli teiknarinn ekki ræstur', async () => {
  const s = await vista({}, null, null, true);
  assert.strictEqual(s.kall.length, 1);
  assert.strictEqual(s.kall[0].slod, '/api/pdf-store');
  assert.strictEqual(s.kall[0].k.method, 'POST');
  assert.deepStrictEqual(s.kall[0].body, Object.assign({}, VAENT, { contentBase64: 'TllUVA==', overwrite: true, fileName: VAENT.fileName }));
  assert.deepStrictEqual(Object.keys(s.kall[0].body), ['fileName', 'contentBase64', 'worksite_name', 'work_month', 'doc_type', 'overwrite'], 'líkaminn er óbreyttur, reit fyrir reit');
  assert.strictEqual(s.teljari.loadJsPdf, 0, 'gamla jsPDF-leiðin á ekki að fara af stað');
  assert.strictEqual(s.teljari.pdf, 1);
  assert.deepStrictEqual(s.villur, []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.svar)), { webViewLink: 'https://daemi.test/skjal.pdf', downloadUrl: 'https://daemi.test/skjal.pdf', ok: true, id: 7, public_url: 'https://daemi.test/skjal.pdf' });
  assert.ok(s.c.sidastaHtml.includes('<h1>Dæmiturninn — 3. hæð</h1>') && s.c.sidastaHtml.includes('.bh-ef'), 'skjalið sem fór í teikningu er efnislistinn með sínum stílum');
});

test('varaleið 1 · sniðið vantar: gamli teiknarinn, sama kall og skilagildi', async () => {
  const s = await vista({ snid: false });
  assert.strictEqual(s.teljari.loadJsPdf, 1);
  assert.deepStrictEqual(s.kall[0].body, Object.assign({}, VAENT, { contentBase64: 'R0FNQUxU', overwrite: false }));
  assert.strictEqual(s.svar.webViewLink, 'https://daemi.test/skjal.pdf');
  assert.ok(s.skjol[0].toflur.length === 1 && s.skjol[0].textar.some((t) => t.t === 'Verðskrá / tilboð'), 'gamli teiknarinn teiknaði');
});

test('varaleið 2 · neyðarrofinn (skjalasnid_gamalt): gamla útlitið, nýja teikningin ekki ræst', async () => {
  const s = await vista({ gamalt: true });
  assert.strictEqual(s.teljari.pdf, 0);
  assert.strictEqual(s.teljari.loadJsPdf, 1);
  assert.strictEqual(s.kall.length, 1);
  assert.strictEqual(s.kall[0].body.contentBase64, 'R0FNQUxU');
  assert.deepStrictEqual(s.villur, [], 'rofinn er ekki bilun');
});

test('varaleið 3 · teikningin kastar: bilunin skráð, gamla útlitið vistað EINU SINNI', async () => {
  const s = await vista({ pdf: async () => { throw new Error('Efnislisti teiknaðist autt.'); } });
  assert.deepStrictEqual(s.villur, [['skjalasnid_pdf_brast: Efnislisti', 'Efnislisti teiknaðist autt.']]);
  assert.strictEqual(s.kall.length, 1);
  assert.deepStrictEqual(s.kall[0].body, Object.assign({}, VAENT, { contentBase64: 'R0FNQUxU', overwrite: false }));
  const t = await vista({ pdf: async () => '' });
  assert.strictEqual(t.kall[0].body.contentBase64, 'R0FNQUxU', 'tómt PDF úr teikningu er bilun, ekki skjal');
  assert.strictEqual(t.villur.length, 1);
});

test('villa í vistuninni sjálfri kastar eins og áður og vistar ekki tvisvar', async () => {
  await assert.rejects(() => vista({ svar: { ok: false, status: 409, error: 'Skjalið er þegar til' } }), /Skjalið er þegar til/);
  const s = H.samhengi({ foll: FOLL, svar: { ok: false, status: 500 } });
  await assert.rejects(() => s.c.buildAndSaveEfnislistiPdf('Dæmiverk', '2026-11', DAEMI.stutt), /HTTP 500/);
  assert.strictEqual(s.kall.length, 1, 'aðeins ein tilraun: bilun í vistun er ekki útlitsbilun');
  assert.strictEqual(s.teljari.loadJsPdf, 0);
});

test('gataverk: vistað í nýja útlitinu með sama kalli; varaleiðin virkar', async () => {
  const s = await vista({}, 'buildAndSaveGatEfnislistiPdf', GAT.venjulegt);
  assert.deepStrictEqual(s.kall[0].body, { fileName: 'Dæmireitur — hús 6 - Efnislisti - Nóvember 2026.pdf', contentBase64: 'TllUVA==', worksite_name: 'Dæmiverk', work_month: '2026-11', doc_type: 'efnislisti_pdf', overwrite: false });
  assert.strictEqual(s.teljari.loadJsPdf, 0);
  assert.ok(s.c.sidastaHtml.includes('Brunalokanir á stærðum Ø030-050'));
  const g = await vista({ pdf: async () => { throw new Error('x'); } }, 'buildAndSaveGatEfnislistiPdf', GAT.venjulegt);
  assert.strictEqual(g.kall[0].body.contentBase64, 'R0FNQUxU');
  assert.strictEqual(g.kall[0].body.fileName, 'Dæmireitur — hús 6 - Efnislisti - Nóvember 2026.pdf');
  assert.deepStrictEqual(g.villur, [['skjalasnid_pdf_brast: Efnislisti (göt)', 'x']]);
  assert.strictEqual((await vista({ snid: false }, 'buildAndSaveGatEfnislistiPdf', GAT.stutt)).kall[0].body.contentBase64, 'R0FNQUxU');
});
