'use strict';
/* Skjalasnið Brunahólfs (hub/skjalasnid.js) — 30.12.2026.
   Agnar: eitt útlit á öll skjöl í kerfunum. Sniðið er flutt úr Slökkvitæki-appinu (604 + teiknari 602) og stendur EITT í hubbnum.
   Hér er sannað: viðmótið er það sama og í 604, hausinn ber aðeins Brunahólfs-merkið, langsnið berst alla leið í stílana,
   neyðarrofinn les stillingu af þjóni (vidmotLesa / Vidmot) og textalagið umritar stafi sem Helvetica á ekki.
   Öll nöfn og tölur eru tilbúin. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { hubTexti, athuga } = require('../tools/kljufa-hub.cjs');

const SKRA = path.join(__dirname, '..', 'hub', 'skjalasnid.js');
const lesa = () => fs.readFileSync(SKRA, 'utf8');

// Skráin keyrð í tómu samhengi (eins og vörður hubbsins gerir) og fallið svo kallað með gervi-glugga.
function snid(o) {
  o = o || {};
  const window = Object.assign({}, o.window || {});
  const c = { window, document: o.document || {}, console: { log() {}, warn() {} }, setTimeout, Promise };
  if (o.vidmotLesa) c.vidmotLesa = o.vidmotLesa;
  vm.createContext(c);
  vm.runInContext(lesa(), c);
  return { S: c.skjalasnid(), c };
}

test('skráin er til, ber aðeins fallið skjalasnid á efsta stigi og er hlaðin í hubbnum', () => {
  const t = lesa().replace(/\r\n/g, '\n');
  assert.ok(/^\/\/§ skjalasnid\n/m.test(t), 'línan //§ skjalasnid vantar');
  const foll = [...t.matchAll(/^(?:async )?function\*? ?([\w$]+)\s*\(/gm)].map(m => m[1]);
  assert.deepStrictEqual(foll, ['skjalasnid'], 'aðeins eitt fall má standa í dálki 0');
  assert.ok(!/\n\}[^\n]*\n[\s\S]*\S/.test(t.slice(t.indexOf('function skjalasnid('))), 'stök } í dálki 0 má aðeins vera síðasta línan');
  assert.ok(hubTexti().includes('function skjalasnid('), 'index.html hleður ekki hub/skjalasnid.js (merkið /*§skjalasnid*/ eða skriftuna vantar)');
  assert.deepStrictEqual(athuga(path.join(__dirname, '..')), [], 'vörður hubbsins (kljufa-hub --athuga) er rauður');
});

test('skráin stendur ein: ekkert úr Slökkvitæki-appinu er sótt', () => {
  const t = lesa();
  assert.ok(!/BrunavarnaSamningur|AppSettings|logProblem/.test(t), 'vísar í einingu sem er ekki til í hubbnum');
  assert.ok(/data:image\/webp;base64,/.test(t), 'merkið verður að vera innfellt (data:)');
});

test('viðmótið er það sama og í 604', () => {
  const { S } = snid();
  for (const n of ['virkt', 'css', 'esc', 'thus', 'kr', 'les', 'nytt', 'kort', 'adilar', 'tafla', 'reitir', 'samtolur', 'texti', 'listi', 'hakalisti',
    'undirskrift', 'myndreitur', 'athugasemd', 'ilagi', 'hak', 'sida', 'skjal', 'snida', 'anSkrifta', 'pdf', 'pdfBlob']) assert.strictEqual(typeof S[n], 'function', n + ' vantar');
  assert.ok(S.strik && S.strik.h === '–');
  assert.ok(Array.isArray(S.VID_OKKUR));
  assert.strictEqual(S.kr(1234567), '1.234.567 kr');
  assert.strictEqual(S.kr(-500), '−500 kr');
  assert.strictEqual(S.esc('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
});

test('sama eintakið í hverju kalli', () => {
  const { S, c } = snid();
  assert.strictEqual(c.skjalasnid(), S);
  assert.strictEqual(c.window.Skjalasnid, S);
});

test('síða: hausinn ber aðeins Brunahólfs-merkið sjálfgefið; langsnið fær klasann ls', () => {
  const { S } = snid();
  const a = S.sida({ pilla: '01/11/2026', eb: 'Verðskrá / tilboð', titill: 'Dæmi ehf. <verk>', efni: '<div class="kort">x</div>' });
  assert.ok(/<div class="sida" data-k="1"/.test(a));
  assert.ok(/<img src="data:image\/webp;base64,[^"]+" alt="Brunahólf">/.test(a));
  assert.ok(!/Slökkvitæki/.test(a), 'hausinn má ekki bera nafn Slökkvitækis');
  assert.ok(a.includes('<h1>Dæmi ehf. &lt;verk&gt;</h1>'));
  assert.ok(a.includes('<div class="pi" data-d="01/11/2026">01/11/2026</div>'));
  const l = S.sida({ ls: true, eb: 'a', titill: 'b', efni: '' });
  assert.ok(/<div class="sida ls" /.test(l));
  assert.ok(/Slökkvitæki ehf\./.test(S.sida({ felag: 'sl', eb: 'a', titill: 'b' })), 'felag: sl ber enn nafnið');
  assert.ok(S.sida({ lesTexti: true, eb: 'a', titill: 'b' }).includes('data-pdf-texti="les"'));
});

test('stílarnir bera langsniðið og sniðið frá 604', () => {
  const { S } = snid();
  const css = S.css();
  assert.ok(css.includes('@page ls{size:A4 landscape;margin:0}'));
  assert.ok(css.includes('.sida.ls{page:ls;width:297mm;height:209.8mm}'));
  assert.ok(css.includes('.sida{--k:0;--z:1;width:210mm;height:296.8mm'));
  assert.ok(css.includes('.tf th{'));
  assert.ok(css.includes('.sa .alls{'));
});

test('einingar: tafla, kort, aðilar, samtölur', () => {
  const { S } = snid();
  S.nytt();
  const t = S.tafla(['Liður', ['Magn', 'r']], [{ fy: 'Efni' }, ['Kítti & <b>', '2'], { kl: 'al', c: ['', { h: '<span class="sx">3</span>' }] }], { breiddir: ['', '90px'], kl: 'tt' });
  assert.ok(t.startsWith('<table class="tf tt"><colgroup><col><col style="width:90px"></colgroup>'));
  assert.ok(t.includes('<th class="r">Magn</th>'));
  assert.ok(t.includes('<tr class="fy"><td colspan="2">Efni</td></tr>'));
  assert.ok(t.includes('<td>Kítti &amp; &lt;b&gt;</td><td class="r">2</td>'));
  assert.ok(t.includes('<tr class="al"><td></td><td class="r"><span class="sx">3</span></td></tr>'));
  assert.ok(S.kort('Sundurliðun', 'x', { nr: false }).startsWith('<div class="kort"><div class="kh"><h2>Sundurliðun</h2></div>x'));
  assert.ok(S.kort('A', 'x').includes('<i>1</i>'));
  const ad = S.adilar({ eb: 'Verktaki', nafn: 'Brunahólf ehf', linur: ['Verkstaður: Dæmi'] }, { eb: 'Verkkaupi', nafn: 'Dæmi ehf.', linur: ['kt. 000000-0000', '', 'Dæmigata 1'] });
  assert.ok(ad.includes('<b>Dæmi ehf.</b><span>kt. 000000-0000<br>Dæmigata 1</span>'));
  const sa = S.samtolur([['Samtals án vsk', '100 kr'], ['Vsk (24%)', '24 kr'], ['Samtals með vsk', '124 kr']]);
  assert.ok(sa.includes('<div class="r"><span>Vsk (24%)</span><b>24 kr</b></div>'));
  assert.ok(sa.includes('<div class="r alls"><span>Samtals með vsk</span><b>124 kr</b></div>'));
});

test('heilt skjal: stílar, síður, sjálfstillandi skrifta; stýritákn felld út; anSkrifta', () => {
  const { S } = snid();
  const h = S.skjal({ titill: 'Efnislisti — Dæmi', sidur: [S.sida({ eb: 'a', titill: 'b\u0007c', efni: '<div class="kort">x</div>' })], css: '.bh-x{color:red}' });
  assert.ok(h.startsWith('<!DOCTYPE html><html lang="is">'));
  assert.ok(h.includes('<title>Efnislisti — Dæmi</title>'));
  assert.ok(h.includes('.bh-x{color:red}'));
  assert.ok(h.includes('function snida(d)'));
  assert.ok(!h.includes('\u0007'), 'stýritákn fella SVG-teikninguna');
  const an = S.anSkrifta(h);
  assert.ok(!/<script/i.test(an) && an.includes('<div class="kort">x</div>'));
});

test('neyðarrofinn: sjálfgefið kveikt; skjalasnid_gamalt = true af þjóni slekkur', () => {
  assert.strictEqual(snid().S.virkt(), true, 'sjálfgefið kveikt');
  const lyklar = [];
  assert.strictEqual(snid({ vidmotLesa: (l, d) => { lyklar.push(l); return true; } }).S.virkt(), false, 'vidmotLesa (hubbinn)');
  assert.deepStrictEqual(lyklar, ['skjalasnid_gamalt']);
  assert.strictEqual(snid({ vidmotLesa: (l, d) => d }).S.virkt(), true);
  assert.strictEqual(snid({ window: { Vidmot: { lesa: (l, d) => l === 'skjalasnid_gamalt' } } }).S.virkt(), false, 'Vidmot (síður utan hubbsins)');
  assert.strictEqual(snid({ vidmotLesa: () => { throw new Error('state er ekki til'); } }).S.virkt(), true, 'villa í lestri slekkur ekki á sniðinu');
});

test('villa er skráð hjá Villuvakt og stoppar aldrei kallarann', () => {
  const skrad = [];
  const { S } = snid({ window: { Villuvakt: { skra: (s, e) => skrad.push([s, e && e.message]) } } });
  S.villa('Efnislisti', new Error('teiknaðist autt'));
  assert.deepStrictEqual(skrad, [['skjalasnid_pdf_brast: Efnislisti', 'teiknaðist autt']]);
  const b = snid({ window: { Villuvakt: { skra() { throw new Error('x'); } } } }).S;
  assert.doesNotThrow(() => b.villa('a', new Error('b')));
  assert.doesNotThrow(() => snid().S.villa('a', new Error('b')), 'engin Villuvakt');
});

// Textalagið er letrað með Helvetica (WinAnsi = cp1252), eins og gömlu jsPDF-skjölin. Lesarinn (_efnislisti-lestur.js) á að fá SÖMU stafi
// úr nýja skjalinu og því gamla: allt sem cp1252 á (strik, gæsalappir, Š/Ž, …) stendur óbreytt; aðeins stafir utan þess eru umritaðir.
test('textalagið: stafir cp1252 standa óbreyttir, stafir utan þess eru umritaðir', () => {
  const { S } = snid();
  assert.strictEqual(S.umrita('Þjónusta – æðislegt ÖRYGGI ð'), 'Þjónusta – æðislegt ÖRYGGI ð');
  assert.strictEqual(S.umrita('Dæmiturninn — 3. hæð „gæsalappir“ … ‚x‘ ’ • € Žiželka Šœ'), 'Dæmiturninn — 3. hæð „gæsalappir“ … ‚x‘ ’ • € Žiželka Šœ');
  assert.strictEqual(S.umrita('−1.200 kr'), '-1.200 kr', 'mínusmerkið (U+2212) er ekki í cp1252');
  assert.strictEqual(S.umrita('CO₂'), 'CO2');
  assert.strictEqual(S.umrita('Łódź Čapek ‐ ―'), 'Lódz Capek - -');
  assert.strictEqual(S.umrita('1\u00a0234\u202f5'), '1 234 5');
  assert.strictEqual(S.umrita('漢'), '?');
});

// Mælt í Chromium 30.12.2026: undir CSS zoom (sniðið velur --z 0,9–1 þegar síða er full) skilar getComputedStyle().fontSize ÓZOOMAÐRI
// stærð en getClientRects() zoomuðum hnitum. Textalagið var því letrað allt að 11 % of stórt á slíkum síðum (9 pt í stað 8,57 við z 0,952).
test('textalagið: leturstærðin fylgir zoom síðunnar, svo orðin í ósýnilega laginu eru jafnstór og á myndinni', () => {
  const t = lesa();
  assert.ok(/px0 = \(parseFloat\(st\.fontSize\) \|\| 12\) \* \(n\.parentElement\.currentCSSZoom \|\| 1\)/.test(t), 'leturstærð margfölduð með virku zoom einingarinnar (1 þar sem vafrinn kann það ekki)');
});

test('PDF-stillingar: síðumynd í hóflegri upplausn', () => {
  const { S } = snid();
  assert.ok(S.PDF.skali >= 2 && S.PDF.skali <= 3, 'skali');
  assert.ok(S.PDF.gaedi >= 0.8 && S.PDF.gaedi <= 0.95, 'gæði');
});

test('pdf(): bilun í teikningu kastar (kallarinn fer þá gömlu leiðina)', async () => {
  const { S } = snid({ window: {}, document: { createElement() { throw new Error('enginn rammi'); }, head: { appendChild() {} } } });
  await assert.rejects(() => S.pdf('<html></html>'));
});

// Gamli jsPDF-teiknarinn (varaleiðin) þarf autotable-viðbótina. Sæki sniðið jsPDF á sinn hátt á undan honum sér hleðari hubbsins
// „jsPDF er til" og sleppir viðbótinni: varaleiðin félli þá á doc.autoTable (mælt í vafra 30.12.2026). Því fer sniðið um hleðara síðunnar.
test('pdf(): jsPDF er sótt með hleðara síðunnar (loadJsPdf) þegar hann er til', async () => {
  let kollud = 0, skriftur = 0;
  const window = {};
  const c = { window, document: { createElement(t) { if (t === 'script') skriftur++; throw new Error('enginn rammi'); }, head: { appendChild() {} } }, console: { log() {}, warn() {} }, setTimeout, Promise,
    loadJsPdf: async () => { kollud++; window.jspdf = { jsPDF: function () {} }; return window.jspdf; } };
  vm.createContext(c);
  vm.runInContext(lesa(), c);
  await assert.rejects(() => c.skjalasnid().pdf('<html></html>'), /enginn rammi/);
  assert.strictEqual(kollud, 1, 'hleðari síðunnar var kallaður');
  assert.strictEqual(skriftur, 0, 'sniðið sótti jsPDF ekki sjálft');
});

test('pdf(): hleðari síðunnar sem bregst er bilun í teikningu, ekki þögn', async () => {
  const c = { window: {}, document: {}, console: { log() {}, warn() {} }, setTimeout, Promise, loadJsPdf: async () => { throw new Error('cdn niðri'); } };
  vm.createContext(c);
  vm.runInContext(lesa(), c);
  await assert.rejects(() => c.skjalasnid().pdf('<html></html>'), /cdn niðri/);
  const d = { window: {}, document: {}, console: { log() {}, warn() {} }, setTimeout, Promise, loadJsPdf: async () => ({}) };
  vm.createContext(d);
  vm.runInContext(lesa(), d);
  await assert.rejects(() => d.skjalasnid().pdf('<html></html>'), /PDF-einingunni/);
});

// Síðuskiptingin klýfur kort með töflu á línumörkum. Kort sem má ekki klofna (samantekt á starfsmann í tímaskýrslu) fær klasann
// „heil kort": skipta() í snida() tekur aðeins einingar sem BYRJA á „kort“, svo kortið flyst heilt á næstu síðu.
test('kort með heil:true klofnar ekki milli síðna', () => {
  const { S, c } = snid();
  assert.ok(S.kort('Samantekt', '<p>x</p>', { nr: false, heil: true }).startsWith('<div class="heil kort"><div class="kh"><h2>Samantekt</h2>'));
  assert.ok(S.kort('Venjulegt', '<p>x</p>', { nr: false }).startsWith('<div class="kort"><div class="kh">'));
  assert.ok(S.kort('', '<p>x</p>', { heil: true }).startsWith('<div class="heil kort"><p>'));
  assert.ok(/className\.indexOf\('kort'\) !== 0\) return false/.test(c.skjalasnid.toString()));
});

// FRÁVIK frá 604: ein prentleið fyrir skjöl sem opnast í prentglugga (hubbinn um snidPrenta, síður utan hans beint).
test('prenta: skjalið er skrifað einu sinni í prentglugga með prentskriftu aftast; neyðarrofi, smíðavilla og lokaður gluggi skila réttu', () => {
  const setja = (o) => {
    o = o || {}; const gluggar = [], vidvaranir = [], villur = [];
    const r = snid({ window: { open: () => { if (o.lokad) return null; const g = { skrifad: [], lokad: 0 }; g.document = { write: (t) => g.skrifad.push(t), close: () => g.lokad++ }; gluggar.push(g); return g; }, Villuvakt: { skra: (s) => villur.push(s) } }, vidmotLesa: o.gamalt ? () => true : undefined });
    r.c.alert = (t) => vidvaranir.push(t);
    return { S: r.S, gluggar, vidvaranir, villur };
  };
  const smida = (S) => S.skjal({ titill: 'Prufa — Dæmi ehf.', sidur: [S.sida({ heiti: 'Prufa', pilla: '30/12/2026', eb: 'Prufa', titill: 'Dæmi ehf.', efni: S.kort('Kort', S.texti('Texti')) })] });
  const a = setja();
  assert.strictEqual(a.S.prenta('Prufa', smida), true);
  assert.strictEqual(a.gluggar.length, 1); assert.strictEqual(a.gluggar[0].skrifad.length, 1); assert.strictEqual(a.gluggar[0].lokad, 1);
  const html = a.gluggar[0].skrifad[0], skriftur = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(/^<!DOCTYPE html>/.test(html) && /<\/script><\/body><\/html>$/.test(html));
  assert.strictEqual(skriftur.length, 2, 'röðunarskriftan og prentskriftan');
  assert.ok(/window\.print\(\)/.test(skriftur[1]) && !/window\.print\(\)/.test(skriftur[0]), 'prentað úr síðustu skriftunni, eftir röðun');
  assert.ok(/document\.fonts\.load/.test(skriftur[1]) && /setTimeout\(p,4000\)/.test(skriftur[1]), 'beðið eftir letri, þó aldrei lengur en 4 sekúndur');
  // neyðarrofi: ekkert smíðað, enginn gluggi
  const b = setja({ gamalt: true }); let kallad = 0;
  assert.strictEqual(b.S.prenta('Prufa', (S) => { kallad++; return smida(S); }), false);
  assert.strictEqual(kallad, 0); assert.strictEqual(b.gluggar.length, 0);
  // smíðin kastar eða skilar tómu: enginn gluggi, bilunin skráð
  for (const vont of [() => { throw new Error('x'); }, () => '', () => '<p>ekki heilt skjal</p>']) {
    const c = setja();
    assert.strictEqual(c.S.prenta('Prufa', vont), false);
    assert.strictEqual(c.gluggar.length, 0); assert.deepStrictEqual(c.villur, ['skjalasnid_pdf_brast: Prufa']);
  }
  // sprettigluggi lokaður: viðvörun og true (annars opnaði kallarinn annan glugga), nema kallarinn eigi leið án glugga
  const d = setja({ lokad: true });
  assert.strictEqual(d.S.prenta('Prufa', smida), true); assert.deepStrictEqual(d.vidvaranir, ['Leyfðu sprettiglugga til að prenta.']); assert.deepStrictEqual(d.villur, []);
  const e = setja({ lokad: true });
  assert.strictEqual(e.S.prenta('Prufa', smida, true), false); assert.deepStrictEqual(e.vidvaranir, []);
});
