'use strict';
/* Staðfesting brunalokana (eydublod.html) í nýja skjalaútlitinu (30.12.2026). Skjalið fer til verkkaupa: „Sækja PDF", „Vista í skjalasafn"
   og „Prenta" skila því í nýja útlitinu, með hverjum texta sem gamla PDF-ið ber. Gamli vektorsmiðurinn (jsPDF + Carlito) og prentun
   síðunnar standa óbreytt sem varaleið: berist sniðið ekki, sé neyðarrofinn á eða bili teikningin verður skjalið til eins og áður.
   Vistun stoppar aldrei á útlitinu. Kóði síðunnar er keyrður í gervivafra; öll nöfn, númer og textar eru tilbúin. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const H = require('./_skjalasnid-hjalp.js');

const SIDA = fs.readFileSync(path.join(__dirname, '..', 'eydublod.html'), 'utf8').replace(/\r\n/g, '\n');
const SNID = fs.readFileSync(path.join(__dirname, '..', 'hub', 'skjalasnid.js'), 'utf8');
const SKR = [...SIDA.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).sort((a, b) => b.length - a.length)[0];
const HAUS = SKR.slice(0, SKR.lastIndexOf('/*', SKR.indexOf('ÁSTAND ═')));   // hjálparföll og FORMS: ekkert þar snertir síðuna
const fall = (n) => { const m = new RegExp('\\n(async )?function ' + n + '\\(').exec(SKR); assert.ok(m, 'fallið ' + n + ' fannst ekki í eydublod.html'); const e = SKR.indexOf('\n}', m.index); return SKR.slice(m.index, e + 2); };
const PDF_GAMLA = 'R0FNTEE=', PDF_NYJA = 'TllUVA==', MYND = 'data:image/png;base64,iVBORw0KGgo=';

// o.snid === false → sniðið barst ekki · o.gamalt → neyðarrofinn á · o.pdfKastar / o.smidKastar → nýja teikningin bilar · o.lokad → sprettigluggi lokaður
function sida(o) {
  o = o || {};
  const el = {}, kall = [], villur = [], gluggar = [], nidurhal = [], smidad = []; let prentad = 0, byggt = 0;
  const byId = (id) => el[id] || (el[id] = { id, textContent: '', className: '', disabled: false, value: '' });
  const window = { print: () => { prentad++; }, addEventListener() {}, removeEventListener() {}, Villuvakt: { skra: (s) => villur.push(s) },
    open: () => { if (o.lokad) return null; const g = { skrifad: [] }; g.document = { write: (t) => g.skrifad.push(t), close() {} }; gluggar.push(g); return g; } };
  if (o.gamalt) window.Vidmot = { lesa: (l, d) => (l === 'skjalasnid_gamalt' ? true : d) };
  const document = { title: 'Eyðublöð', getElementById: byId, body: { appendChild() {} }, createElement: () => ({ click() { nidurhal.push({ nafn: this.download, slod: this.href }); }, remove() {} }) };
  const c = vm.createContext({ window, document, console: { log() {}, warn() {} }, setTimeout, Promise, Date, Math, JSON, Object, Array, String, Number, RegExp, Error, Uint8Array,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'), Blob: function (hlutar, v) { this.staerd = hlutar[0].length; this.type = v.type; }, URL: Object.assign(function (u, b) { return new URL(u, b); }, { createObjectURL: (b) => 'blob:' + b.type + ':' + b.staerd, revokeObjectURL() {} }),
    location: { href: 'https://daemi.test/eydublod.html' }, alert: (t) => kall.push('alert:' + t),
    fetch: async (slod, v) => { kall.push({ slod, body: JSON.parse(v.body) }); return { ok: true, status: 200, json: async () => ({ ok: true, skjal_id: 'skjal-1', utgafa: 2, id: 7, public_url: 'https://daemi.test/x.pdf' }) }; } });
  vm.runInContext(HAUS, c);
  vm.runInContext('let form = FORMS[0], values = {}, skjalId = "", utgafa = 0, snid = null;' +
    'async function imageData(src){ return src ? (String(src).startsWith("data:") ? src : "' + MYND + '") : null; }' +
    'function imgDims(){ return Promise.resolve([1600, 900]); } function linubil(){ return 1.5; } function saveDraft(){} async function loadSafn(){} function paintForm(){}' +
    'async function buildPdf(){ __byggt(); return { save: (n) => __vistadGamalt(n), output: () => "data:application/pdf;base64,' + PDF_GAMLA + '" }; }', c);
  c.__byggt = () => { byggt++; }; c.__vistadGamalt = (n) => nidurhal.push({ nafn: n, gamalt: true });
  for (const n of ['pdfName', 'saekjaPdf', 'vista', 'printDoc', 'snidMyndir', 'snidPdfB64', 'saekjaSkra']) vm.runInContext(fall(n), c);
  if (o.snid !== false) {
    vm.runInContext(SNID, c);
    vm.runInContext('snid = skjalasnid();', c);
    const S = c.skjalasnid();
    S.pdf = async (html) => { smidad.push(html); if (o.pdfKastar) throw new Error('teikning bilaði (próf)'); return PDF_NYJA; };
    if (o.smidKastar) S.sida = () => { throw new Error('smíði bilaði (próf)'); };
  }
  const setja = (v) => { c.__v = JSON.stringify(Object.assign({}, GILDI, v || {})); vm.runInContext('values = Object.assign({}, form.defaults, JSON.parse(__v));', c); };
  setja(o.gildi);
  return { c, el, kall, villur, gluggar, nidurhal, smidad, setja, prentad: () => prentad, byggt: () => byggt, keyra: (k) => vm.runInContext(k, c) };
}
const GILDI = { stadur: 'Dæmigata 1, 101 Reykjavík', dagsetning: '2026-12-30', abyrgdarmadur: 'Starfsmaður A', leyfisnumer: '000000-0000', umraedir: 'Um ræðir allt húsið.',
  nidurstada: 'Að loknum framangreindum lagfæringum er það mat Brunahólfs ehf. að brunahólfun sé í samræmi við gildandi kröfur.' };
const TILVIK = [
  ['sjálfgefinn texti', {}],
  ['byggingar, feitletrun og eigin dagsetning', { stadur: 'Dæmigata 3-5-7, Dæmibær', dagsetningRaw: '30. desember 2026', hvadVarGert: 'Öll brunahólf voru brunaþétt **í kjallara og á 1. hæð.**\nFarið var yfir allar eldvarnarhurðir.', umraedir: 'Um ræðir byggingar 3, 5 og 7 samkvæmt teikningum af vef Dæmibæjar.' }],
  ['undirskrift og teikning', { sig: '/img/undirskrift-daemi.png', teikning: MYND, teikningTexti: 'Staðfesting nær yfir hvíta svæðið á teikningunni' }],
  ['teikning án texta', { teikning: MYND, teikningTexti: '' }],
  ['auðir reitir', { stadur: '', hvadVarGert: '', umraedir: '', nidurstada: '', kvedja: '', eftirlit: '' }],
  ['framandi stafir og merkingar í texta', { stadur: 'Dæmi & <synir> "ehf."', hvadVarGert: 'Þétt með ø160 – <b>ekki</b> feitletrað & búið.\nÞétt við Łódź-vegg.', login: 'Lög nr. 75/2000 <i>\nReglugerð "1067/2011"' }]
];
// Það sem gamla PDF-ið teiknar: form.pdf keyrt með upptökutólum í stað jsPDF.
async function gamlirTextar(s) {
  s.c.__ut = [];
  await s.keyra('(async () => { const ut = __ut, an = (t) => String(t == null ? "" : t).replace(/\\*\\*([^*]+)\\*\\*/g, "$1"), b = (g) => (t) => { if (t != null && t !== "") ut.push({ g, t: an(t) }); };' +
    'const P = { M: 72, CW: 451, PH: 842, LH: 1.5, doc: { addPage(){ ut.push({ g: "sida", t: "" }); } }, getY: () => 0, setY(){}, gap(){}, need(){}, rule(){}, image: async (x) => x, drawImage: (m) => ut.push({ g: "mynd", t: "" }),' +
    'textAt: b("haus"), para: b("mgr"), paras: (t) => lines(t).forEach(b("mgr")), bullets: (t) => lines(t).forEach(b("punktur")) }; await form.pdf(values, P); })()');
  return s.c.__ut;
}
const thett = (t) => String(t).replace(/\s+/g, '');
const nyttHtml = async (s) => { await s.keyra('(async () => { __html = form.snid(values, snid, await snidMyndir(values)); })()'); return s.c.__html; };

for (const [nafn, v] of TILVIK) {
  test('Staðfesting brunalokana · ' + nafn + ': nýja skjalið ber hvern texta sem gamla PDF-ið teiknar', async () => {
    const s = sida({ gildi: v }), gamalt = await gamlirTextar(s), html = await nyttHtml(s), g = s.c.JSON.parse(s.c.__v);
    const texti = thett(H.an(html)), dags = g.dagsetningRaw || '30/12/2026';
    assert.ok(gamalt.filter((x) => x.g === 'mgr').length >= 3, 'gamla skjalið var lesið');
    for (const x of gamalt) {
      if (x.g === 'sida' || x.g === 'mynd' || x.t === 'BRUNAHÓLF EHF.') continue;             // merkið stendur í hausnum í stað nafnsins
      if (x.t === 'Dagsetning: ' + dags) { assert.ok(html.includes('data-d="' + dags.replace(/"/g, '&quot;') + '"'), 'dagsetningin stendur í pillunni'); continue; }
      assert.ok(texti.includes(thett(x.t)), 'vantar í nýja skjalið (' + x.g + '): „' + x.t + '“');
    }
    // punktar gamla skjalsins eru punktar í því nýja, í sömu röð
    assert.deepStrictEqual([...html.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => H.afkoda(m[1])), gamalt.filter((x) => x.g === 'punktur').map((x) => x.t));
    // haus: yfirskrift, titill, leyfisnúmer og ábyrgðarmaður; aðeins merki Brunahólfs
    assert.ok(texti.includes(thett('Leyfisnúmer 000000-0000')) && texti.includes(thett('Ábyrgðarmaður: Starfsmaður A')));
    assert.ok(!/Slökkvitæki ehf/.test(html));
    assert.strictEqual(H.afkoda((/<title>([\s\S]*?)<\/title>/.exec(html) || [])[1] || ''), s.keyra('pdfName()'), 'titill skjalsins er skráarheitið');
    // síður: ein, og teikningin á sér síðu (eins og í gamla)
    const sidur = (html.match(/<div class="sida/g) || []).length, teikn = gamalt.some((x) => x.g === 'sida');
    assert.strictEqual(sidur, teikn ? 2 : 1);
    assert.strictEqual(/<img class="bh-tm"/.test(html), teikn, 'teikningin aðeins þegar hún er skráð');
    assert.strictEqual(/class="e us"><img /.test(html), !!g.sig, 'undirskriftarmynd aðeins þegar undirritað er');
    // texti notandans er aldrei túlkaður sem merking; **x** verður feitletrað
    assert.ok(!/<synir>|<b>ekki<\/b>|<i>/.test(html));
    if (/\*\*/.test(g.hvadVarGert || '')) assert.ok(html.includes('<b>í kjallara og á 1. hæð.</b>') && !html.includes('**'));
    assert.deepStrictEqual(s.villur, []);
  });
}

test('Staðfesting brunalokana: sú niðurstaða sem er feitletruð og skáletruð í gamla er auðkennd í nýja, og kveðjan stendur við undirritunina', async () => {
  const s = sida(), html = await nyttHtml(s);
  assert.ok(new RegExp('<p class="bh-bi">' + GILDI.nidurstada.replace(/[.]/g, '\\.') + '</p>').test(html));
  assert.ok(/<div class="un bh-mk"><div class="bh-kv">Með kveðju,<\/div><div class="l"><div class="e"><b>FH\. Brunahólf ehf\.<\/b>Starfsmaður A<\/div><\/div><\/div>/.test(html));
  assert.ok(/<h2>Hvað var gert<\/h2>/.test(html) && /<h2>Framkvæmd og gæðaviðmið<\/h2>/.test(html) && /<h2>Lög og reglugerðir sem unnið er eftir<\/h2>/.test(html) && /<h2>Eftirlit og gæðaeftirlit<\/h2>/.test(html));
});

test('Vista í skjalasafn: sama kall á /api/eydublod og áður, með PDF í nýja útlitinu', async () => {
  const s = sida({ gildi: { sig: '/img/undirskrift-daemi.png' } });
  await s.keyra('vista()');
  assert.strictEqual(s.kall.length, 1); const k = s.kall[0];
  assert.strictEqual(k.slod, '/api/eydublod');
  assert.deepStrictEqual(Object.keys(k.body), ['action', 'form_id', 'titill', 'stadur', 'dagsetning', 'gogn', 'fileName', 'contentBase64']);
  assert.strictEqual(k.body.action, 'save'); assert.strictEqual(k.body.form_id, 'yfirlysing-brunalokana'); assert.strictEqual(k.body.titill, 'Staðfesting brunalokana');
  assert.strictEqual(k.body.stadur, GILDI.stadur); assert.strictEqual(k.body.dagsetning, '2026-12-30');
  assert.strictEqual(k.body.fileName, 'Stadfesting_Dæmigata_1_30122026.pdf'.replace('30122026', '30122026'));
  assert.strictEqual(k.body.contentBase64, PDF_NYJA); assert.strictEqual(k.body.gogn.stadur, GILDI.stadur);
  assert.strictEqual(s.byggt(), 0, 'gamli smiðurinn var ekki ræstur'); assert.strictEqual(s.smidad.length, 1);
  assert.ok(/src="data:image\/png/.test(s.smidad[0]) && !/src="\/img\//.test(s.smidad[0]), 'myndir í PDF-leiðinni eru data:-slóðir');
  assert.strictEqual(s.keyra('skjalId'), 'skjal-1'); assert.strictEqual(s.keyra('utgafa'), 2);
  assert.ok(/Vistað sem útgáfa 2/.test(s.el.saveStatus.textContent));
  // næsta vistun ber skjal_id (ný útgáfa af sama skjali)
  await s.keyra('vista()');
  assert.strictEqual(s.kall[1].body.skjal_id, 'skjal-1');
});

test('Vista í skjalasafn · varaleiðin: snið berst ekki · neyðarrofi · smíðin bilar · teikningin bilar → gamla PDF-ið er vistað, aldrei stopp', async () => {
  for (const [hvada, o, villa] of [['snið berst ekki', { snid: false }, false], ['neyðarrofi', { gamalt: true }, false], ['smíðin bilar', { smidKastar: true }, true], ['teikningin bilar', { pdfKastar: true }, true]]) {
    const s = sida(o);
    await s.keyra('vista()');
    assert.strictEqual(s.kall.length, 1, hvada + ': vistað');
    assert.strictEqual(s.kall[0].body.contentBase64, PDF_GAMLA, hvada + ': gamla PDF-ið fór');
    assert.strictEqual(s.kall[0].body.fileName, 'Stadfesting_Dæmigata_1_30122026.pdf', hvada);
    assert.strictEqual(s.byggt(), 1, hvada);
    assert.deepStrictEqual(s.villur, villa ? ['skjalasnid_pdf_brast: Staðfesting brunalokana'] : [], hvada + ': bilun skráð');
    assert.ok(/Vistað sem útgáfa 2/.test(s.el.saveStatus.textContent), hvada);
  }
});

test('Sækja PDF: sama skráarheiti; nýja útlitið þegar það er til, annars gamla skjalið', async () => {
  const s = sida();
  await s.keyra('saekjaPdf()');
  assert.deepStrictEqual(s.nidurhal.map((x) => x.nafn), ['Stadfesting_Dæmigata_1_30122026.pdf']);
  assert.ok(/^blob:application\/pdf:/.test(s.nidurhal[0].slod)); assert.strictEqual(s.byggt(), 0);
  assert.strictEqual(s.el.btnDl.disabled, false); assert.strictEqual(s.el.btnDl.textContent, '⬇︎ Sækja PDF');
  for (const o of [{ snid: false }, { gamalt: true }, { pdfKastar: true }]) {
    const g = sida(o);
    await g.keyra('saekjaPdf()');
    assert.deepStrictEqual(g.nidurhal, [{ nafn: 'Stadfesting_Dæmigata_1_30122026.pdf', gamalt: true }]);
    assert.deepStrictEqual(g.kall, [], 'engin viðvörun');
  }
});

test('Prenta: skjalið opnast í prentglugga í nýja útlitinu; annars prentast síðan eins og áður', async () => {
  const s = sida({ gildi: { sig: '/img/undirskrift-daemi.png' } });
  s.keyra('printDoc()');
  assert.strictEqual(s.gluggar.length, 1); assert.strictEqual(s.prentad(), 0);
  const html = s.gluggar[0].skrifad.join('');
  assert.ok(/<title>Stadfesting_Dæmigata_1_30122026<\/title>/.test(html) && /window\.print\(\)/.test(html) && /class="sida/.test(html));
  assert.ok(html.includes('src="https://daemi.test/img/undirskrift-daemi.png"'), 'undirskriftin ber fulla slóð í prentglugganum');
  assert.strictEqual(s.c.document.title, 'Eyðublöð', 'titill síðunnar er ósnertur');
  for (const [hvada, o, villa] of [['snið berst ekki', { snid: false }, false], ['neyðarrofi', { gamalt: true }, false], ['smíðin bilar', { smidKastar: true }, true], ['sprettigluggi lokaður', { lokad: true }, false]]) {
    const g = sida(o);
    g.keyra('printDoc()');
    assert.strictEqual(g.prentad(), 1, hvada + ': window.print() einu sinni'); assert.strictEqual(g.gluggar.length, 0, hvada);
    assert.strictEqual(g.c.document.title, 'Stadfesting_Dæmigata_1_30122026', hvada + ': skráarheitið er titill síðunnar meðan prentað er, eins og áður');
    assert.deepStrictEqual(g.kall, [], hvada + ': engin viðvörun');
    assert.deepStrictEqual(g.villur, villa ? ['skjalasnid_pdf_brast: Staðfesting brunalokana'] : [], hvada);
  }
});

test('eydublod.html sækir skjalasniðið einu sinni við hleðslu og gamli smiðurinn stendur óbreyttur', () => {
  assert.ok(/s\.src = '\/hub\/skjalasnid\.js\?v=' \+ new Date\(\)\.toISOString\(\)\.slice\(0, 10\)\.replace\(\/-\/g, ''\)/.test(SKR), 'sniðið sótt með dagsetningu í slóð');
  assert.ok(/<script src="\/js\/vidmot\.js/.test(SIDA), 'viðmótsvalið (neyðarrofinn) er hlaðið');
  assert.ok(/pdf: async \(v, P\) => \{/.test(SKR) && /async function buildPdf\(lhOverride\)\{/.test(SKR) && /await form\.pdf\(values, pdfTools\(doc, lh\)\);/.test(SKR));
  assert.ok(/@media print/.test(SIDA), 'prentstílar síðunnar (varaleið prentunar) standa');
});

test('Staðfesting brunalokana · mjög löng upptalning: kortið skiptist í framhaldskort svo ekkert kort verði hærra en blaðið, og röðin helst', async () => {
  const linur = Array.from({ length: 60 }, (_, i) => 'Brunahólf ' + (i + 1) + ': farið var yfir allar lagnaleiðir, göt þétt með viðurkenndu brunaþéttiefni og merkt með dagsetningu og leyfisnúmeri.');
  const s = sida({ gildi: { hvadVarGert: linur.join('\n'), login: Array.from({ length: 70 }, (_, i) => 'Regla nr. ' + (i + 1) + '/2026').join('\n') } }), html = await nyttHtml(s);
  const kort = [...html.matchAll(/<h2>([^<]*)<\/h2>/g)].map((m) => H.afkoda(m[1]));
  assert.ok(kort.filter((k) => k === 'Hvað var gert, framhald').length >= 1, 'framhaldskort: ' + kort.join(' | '));
  assert.strictEqual(kort.filter((k) => k === 'Hvað var gert').length, 1);
  assert.ok(kort.includes('Lög og reglugerðir sem unnið er eftir, framhald'));
  assert.deepStrictEqual([...html.matchAll(/<p>(Brunahólf \d+): /g)].map((m) => m[1]), linur.map((_, i) => 'Brunahólf ' + (i + 1)), 'hver málsgrein einu sinni, í réttri röð');
  assert.strictEqual((html.match(/<li>Regla nr\. /g) || []).length, 70);
  // „Um ræðir" og niðurstaðan fylgja síðasta bútnum, einu sinni
  assert.strictEqual((html.match(/class="bh-bi"/g) || []).length, 1);
  assert.ok(html.lastIndexOf('<p>Brunahólf 60: ') < html.indexOf('class="bh-bi"'));
  // stutt skjal skiptist ekki
  assert.ok(!/<h2>[^<]*framhald<\/h2>/.test(await nyttHtml(sida())));
});
