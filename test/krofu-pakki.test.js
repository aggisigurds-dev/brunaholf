// „📑 PDF-pakki til yfirferðar“ (19.12.2026): Efnislisti + Tímaskýrsla hverrar hakaðrar kröfu í eitt PDF með forsíðu.
// Prófið smíðar gervi-PDF í minni (pdf-lib) og sprautar þeim inn í staðinn fyrir Supabase/Drive — ekkert fer á net.
// pdf-lib er ekki sett upp á öllum vélum sem keyra prófin (Netlify setur það upp við byggingu): vanti það eru prófin sleppt.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

process.env.SUPABASE_URL = 'https://gervi.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'gervi';

let PL = null, P = null;
try { PL = require('pdf-lib'); P = require('../netlify/functions/krofu-pakki.js'); } catch (_) { /* sleppt hér að neðan */ }
const T = (nafn, a, b) => { const fn = b || a, o = b ? a : {}; return test(nafn, { skip: PL ? (o.skip || false) : 'pdf-lib er ekki uppsett á þessari vél' }, fn); };

const kollud = [];
global.fetch = async (url) => { kollud.push(String(url)); throw new Error('óvænt fetch: ' + url); };

const doc = (yfir) => Object.assign({ doc_type: 'efnislisti_pdf', title: 'X - Efnislisti - Nóvember 2026.pdf', drive_file_id: 'sb:x/y.pdf', is_primary: false, added_at: '2026-12-05T10:00:00Z' }, yfir);
// Texti á forsíðunni: pdf-lib skrifar hvern streng sem <hex> Tj í WinAnsi (latin1 fyrir íslensku stafina).
async function forsidaTexti(bytes) {
  const d = await PL.PDFDocument.load(bytes); const c = d.getPage(0).node.Contents();
  const straumar = c instanceof PL.PDFArray ? c.asArray().map((r) => d.context.lookup(r)) : [c];
  const txt = straumar.map((s) => Buffer.from(PL.decodePDFRawStream(s).decode()).toString('latin1')).join('\n');
  return [...txt.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)].map((m) => Buffer.from(m[1], 'hex').toString('latin1')).join('\n');
}
const pdfMed = async (sidur) => { const d = await PL.PDFDocument.create(); for (let i = 0; i < sidur; i++) d.addPage([300, 300]); return Buffer.from(await d.save()); };

// ── hreinsun inntaks ─────────────────────────────────────────────────────────────────────────────────────────────────────
T('hreinsaKrofur: tómt, of margt, ógildur mánuður, tvítök og tölur', () => {
  assert.ok(P._.hreinsaKrofur([]).villa);
  assert.ok(P._.hreinsaKrofur(undefined).villa);
  assert.ok(P._.hreinsaKrofur(Array.from({ length: P._.MEST_KROFUR + 1 }, (_, i) => ({ ws: 'V' + i, wm: '2026-11' }))).villa);
  assert.ok(P._.hreinsaKrofur([{ ws: 'A', wm: '2026-13' }]).villa);
  assert.ok(P._.hreinsaKrofur([{ ws: '', wm: '', kunni: '', nr: '' }]).villa);            // ekkert til að þekkja kröfuna á
  // „hvað sem er“ (19.12.2026): krafa án verkstaðar/mánaðar kemst með ef hún ber nafn eða R-númer; tvær slíkar eru ekki tvítak
  const h2 = P._.hreinsaKrofur([{ nr: 'R-404', kunni: 'Jáverk ehf.' }, { nr: 'R-405', kunni: 'Jáverk ehf.' }, { ws: 'Nesvellir 4', wm: '', nr: 'R-406' }]);
  assert.ok(!h2.villa); assert.strictEqual(h2.krofur.length, 3);
  assert.deepStrictEqual([h2.krofur[0].ws, h2.krofur[0].wm, h2.krofur[0].nr], ['', '', 'R-404']);
  const r = P._.hreinsaKrofur([{ ws: ' Nesvellir 4 ', wm: '2026-09', kunni: 'Reitir', upphaed: '198269', klst: 15.85 }, { ws: 'Nesvellir 4', wm: '2026-09' }, { ws: 'B', wm: '2026-10', upphaed: 'abc' }]);
  assert.strictEqual(r.krofur.length, 2);                                   // sama verk og mánuður tvisvar → einu sinni
  assert.deepStrictEqual(r.krofur[0], { ws: 'Nesvellir 4', wm: '2026-09', kunni: 'Reitir', nr: '', upphaed: 198269, klst: 15.85 });
  assert.strictEqual(r.krofur[1].upphaed, null);                            // ekki tala → ekkert prentað
});

// ── hvaða skjöl ──────────────────────────────────────────────────────────────────────────────────────────────────────────
T('veljaSkjol: samsetta skjalið dugir (Tímaskýrslan er í því), Payday-reikningur aldrei með', () => {
  const v = P._.veljaSkjol([
    doc({ doc_type: 'payday_reikningur', title: 'Payday reikningur R-396', added_at: '2026-12-10T00:00:00Z' }),
    doc({ doc_type: 'efnislisti_timabok_pdf', title: 'T - Efnislisti - Nóvember 2026.pdf', drive_file_id: 'sb:samsett.pdf' }),
    doc({ doc_type: 'innra', title: 'skjáskot.png' }),
  ]);
  assert.strictEqual(v.efn.drive_file_id, 'sb:samsett.pdf');
  assert.strictEqual(v.tima, null);
  assert.strictEqual(v.timaIEfn, true);
  assert.deepStrictEqual(v.vantar, []);
});

T('veljaSkjol: Efnislisti og Tímaskýrsla sitt í hvoru lagi → bæði', () => {
  const v = P._.veljaSkjol([
    doc({ doc_type: 'efnislisti_pdf', drive_file_id: 'sb:efn.pdf' }),
    doc({ doc_type: 'timabok_pdf', title: 'X - Tímaskýrsla - Nóvember 2026.pdf', drive_file_id: 'sb:tima.pdf', added_at: '2026-12-06T10:00:00Z' }),
  ]);
  assert.strictEqual(v.efn.drive_file_id, 'sb:efn.pdf');
  assert.strictEqual(v.tima.drive_file_id, 'sb:tima.pdf');
  assert.deepStrictEqual(v.vantar, []);
});

T('veljaSkjol: aðalskjalið ⭐ gengur fyrir; eldri útgáfur af samsetta skjalinu fylgja ekki', () => {
  const v = P._.veljaSkjol([
    doc({ doc_type: 'vidhengi', title: 'Uppgjör.pdf', drive_file_id: 'sb:adal.pdf', is_primary: true, added_at: '2026-12-01T10:00:00Z' }),
    doc({ doc_type: 'efnislisti_timabok_pdf', drive_file_id: 'sb:nytt.pdf', added_at: '2026-12-09T10:00:00Z' }),
    doc({ doc_type: 'efnislisti_timabok_pdf', drive_file_id: 'sb:gamalt.pdf', added_at: '2026-12-02T10:00:00Z' }),
  ]);
  assert.strictEqual(v.efn.drive_file_id, 'sb:adal.pdf');
});

T('veljaSkjol: Excel-Efnislisti fer ekki í pakkann og stendur sem „vantar“; ekkert skjal → báðir liðir vantar', () => {
  const x = P._.veljaSkjol([doc({ doc_type: 'efnislisti', title: 'Efnislisti nóv.xlsx', drive_file_id: 'AbcdefGhijklmnop' })]);
  assert.strictEqual(x.efn, null);
  assert.match(x.vantar[0], /XLSX/);
  assert.match(x.vantar[1], /Tímaskýrsla/);
  const t = P._.veljaSkjol([]);
  assert.strictEqual(t.vantar.length, 2);
});

// ── samsetningin ─────────────────────────────────────────────────────────────────────────────────────────────────────────
T('byggjaPakka: forsíða + skjöl hverrar kröfu í röð, blaðsíðutöl rétt, „vantar“ merkt', async () => {
  const skjol = {
    'Hrafnista Nesvellir 4|2026-09': [doc({ doc_type: 'efnislisti_timabok_pdf', drive_file_id: 'sb:a.pdf' })],                         // 2 síður (samsett)
    'Heklu reitur|2026-11': [doc({ doc_type: 'efnislisti_pdf', drive_file_id: 'sb:b1.pdf' }), doc({ doc_type: 'timabok_pdf', drive_file_id: 'sb:b2.pdf', title: 'H - Tímaskýrsla.pdf' })], // 3 + 1
    'Bugðufljót 9|2026-11': [],                                                                                                      // ekkert
  };
  const sidur = { 'sb:a.pdf': 2, 'sb:b1.pdf': 3, 'sb:b2.pdf': 1 };
  const deps = {
    lesaSkjol: async (ws, wm) => skjol[ws + '|' + wm] || [],
    saekjaBaeti: async (d) => pdfMed(sidur[d.drive_file_id]),
  };
  const krofur = [
    { ws: 'Hrafnista Nesvellir 4', wm: '2026-09', kunni: 'Reitir atvinnuhúsnæði ehf.', upphaed: 198269, klst: 15.85 },
    { ws: 'Heklu reitur', wm: '2026-11', kunni: 'ÞG verktakar ehf.', upphaed: 1234567, klst: 40 },
    { ws: 'Bugðufljót 9', wm: '2026-11', kunni: 'Karína ehf.', upphaed: 168190, klst: 12 },
  ];
  const r = await P._.byggjaPakka(krofur, deps, new Date('2026-12-19T12:00:00Z'));
  assert.ok(!r.tomt);
  assert.strictEqual(r.pageCount, 1 + 2 + 4);
  const [a, b, c] = r.linur;
  assert.deepStrictEqual([a.bls_fra, a.bls_til, a.efnislisti, a.timaIEfn, a.vantar.length], [2, 3, true, true, 0]);
  assert.deepStrictEqual([b.bls_fra, b.bls_til, b.efnislisti, b.timaskyrsla, b.vantar.length], [4, 7, true, true, 0]);
  assert.deepStrictEqual([c.bls_fra, c.bls_til, c.efnislisti], [0, 0, null]);
  assert.strictEqual(c.vantar.length, 2);
  // PDF-ið sjálft: opnast aftur og hefur 7 síður
  const aftur = await PL.PDFDocument.load(r.bytes);
  assert.strictEqual(aftur.getPageCount(), 7);
});

T('byggjaPakka: forsíðan ber nöfn, upphæðir, „VANTAR“ og staðfestingu yfirmanns (íslenskir stafir heilir)', async () => {
  const deps = { lesaSkjol: async () => [doc({ doc_type: 'efnislisti_timabok_pdf' })], saekjaBaeti: async () => pdfMed(2) };
  const tomt = { lesaSkjol: async () => [], saekjaBaeti: async () => pdfMed(1) };
  const r = await P._.byggjaPakka([{ ws: 'Hnjúkamói 9', wm: '2026-10', kunni: 'Þórður Ægisson ehf.', upphaed: 1503000, klst: 22.5 }], deps, new Date('2026-12-19T12:00:00Z'));
  const txt = await forsidaTexti(r.bytes);
  for (const s of ['Efnislistar og tímaskýrslur til yfirferðar', 'Staðfesting yfirmanns', 'Þórður Ægisson ehf.', 'Hnjúkamói 9', 'Október 2026', '1.503.000 kr', '19.12.2026', 'Bls.', 'Samþykkt'])
    assert.ok(txt.includes(s), 'forsíðan vantar: ' + s + '\n' + txt);
  const r2 = await P._.byggjaPakka([{ ws: 'A', wm: '2026-10', upphaed: 1000 }, { ws: 'Hnjúkamói 9', wm: '2026-10' }], { lesaSkjol: async (ws) => (ws === 'A' ? [] : [doc({ doc_type: 'efnislisti_timabok_pdf' })]), saekjaBaeti: async () => pdfMed(1) }, new Date());
  assert.ok((await forsidaTexti(r2.bytes)).includes('VANTAR'));
  assert.strictEqual((await P._.byggjaPakka([{ ws: 'A', wm: '2026-10' }], tomt, new Date())).tomt, true);
});

T('byggjaPakka: krafa án verkstaðar/mánaðar (t.d. Payday-krafa án drags) er með á forsíðunni sem „VANTAR“ — engin skjalaleit, hinar kröfurnar halda áfram', async () => {
  const leit = [];
  const deps = { lesaSkjol: async (ws, wm) => { leit.push(ws + '|' + wm); return [doc({ doc_type: 'efnislisti_timabok_pdf' })]; }, saekjaBaeti: async () => pdfMed(2) };
  const r = await P._.byggjaPakka([
    { ws: '', wm: '', kunni: 'Jáverk ehf.', nr: 'R-404', upphaed: 500000 },
    { ws: 'Nesvellir 4', wm: '', kunni: 'Reitir ehf.', nr: 'R-406', upphaed: 1000 },
    { ws: 'Nesvellir 4', wm: '2026-09', kunni: 'Reitir ehf.', nr: 'R-407', upphaed: 198269 },
  ], deps, new Date('2026-12-19T12:00:00Z'));
  assert.deepStrictEqual(leit, ['Nesvellir 4|2026-09']);                                     // aðeins sú sem á bæði verkstað og mánuð var flett upp
  assert.strictEqual(r.pageCount, 1 + 2);
  assert.match(r.linur[0].vantar.join(' '), /ekki tengd verkstað og mánuði/);
  assert.match(r.linur[1].vantar.join(' '), /Enginn vinnumánuður/);
  assert.strictEqual(r.linur[2].vantar.length, 0);
  const txt = await forsidaTexti(r.bytes);
  for (const s of ['Jáverk ehf.', 'Krafa R-404', 'Krafa R-406', 'VANTAR', '3 kröfur'])
    assert.ok(txt.includes(s), 'forsíðan vantar: ' + s + '\n' + txt);
  // allar kröfurnar án skjala → ekkert PDF (þjónninn svarar 422), forsíðan ein og sér er ekki pakki
  const bara = await P._.byggjaPakka([{ nr: 'R-404', kunni: 'Jáverk ehf.' }], deps, new Date());
  assert.strictEqual(bara.tomt, true);
  assert.strictEqual(P._.undirtexti({ nr: 'R-404', ws: '', wm: '' }), 'Krafa R-404');
  assert.strictEqual(P._.undirtexti({ nr: '', ws: 'Nesvellir 4', wm: '2026-09' }), 'Nesvellir 4 · September 2026');
});

T('byggjaPakka: samtalan á forsíðunni er summa SÝNDRA (afrúnnuðu) talnanna — Kröfu yfirlit geymir upphæðir með aurum (20.12.2026: 471.068 á móti 471.067)', async () => {
  const deps = { lesaSkjol: async () => [doc({ doc_type: 'efnislisti_timabok_pdf' })], saekjaBaeti: async () => pdfMed(1) };
  const r = await P._.byggjaPakka([
    { ws: 'Hrafnista Nesvellir 4', wm: '2026-09', kunni: 'Reitir atvinnuhúsnæði ehf.', upphaed: 198269.35 },
    { ws: 'Bugðufljót 9', wm: '2026-11', kunni: 'Karína ehf.', upphaed: 168190 },
    { ws: 'Hnjúkamói 9', wm: '2026-10', kunni: 'Framkvæmdafélagið Arnarhvoll ehf.', upphaed: 104608.38 },
  ], deps, new Date('2026-12-20T12:00:00Z'));
  const txt = await forsidaTexti(r.bytes);
  assert.ok(txt.includes('198.269 kr') && txt.includes('168.190 kr') && txt.includes('104.608 kr'), txt);
  assert.ok(txt.includes('samtals 471.067 kr m/vsk'), 'samtalan á að vera 198.269 + 168.190 + 104.608\n' + txt);
  assert.ok(!txt.includes('471.068'), txt);
});

T('byggjaPakka: skjal sem næst ekki eða er ekki PDF dettur út og kemur fram sem „vantar“ — hinar kröfurnar halda áfram', async () => {
  const deps = {
    lesaSkjol: async (ws) => [doc({ doc_type: 'efnislisti_timabok_pdf', drive_file_id: 'sb:' + ws + '.pdf' })],
    saekjaBaeti: async (d) => { if (d.drive_file_id === 'sb:Bilað.pdf') throw new Error('geymsla 404'); if (d.drive_file_id === 'sb:Rusl.pdf') return Buffer.from('ekki pdf'); return pdfMed(2); },
  };
  const r = await P._.byggjaPakka([{ ws: 'Gott', wm: '2026-11' }, { ws: 'Bilað', wm: '2026-11' }, { ws: 'Rusl', wm: '2026-11' }], deps, new Date());
  assert.strictEqual(r.pageCount, 3);
  assert.match(r.linur[1].vantar.join(' '), /náðist ekki/);
  assert.match(r.linur[2].vantar.join(' '), /ekki lesanleg PDF/);
  assert.strictEqual(r.linur[0].vantar.length, 0);
});

T('byggjaPakka: 12 kröfur komast á forsíðuna án þess að hún verði of löng (ein forsíða)', async () => {
  const deps = { lesaSkjol: async () => [doc({ doc_type: 'efnislisti_timabok_pdf' })], saekjaBaeti: async () => pdfMed(2) };
  const k = Array.from({ length: 12 }, (_, i) => ({ ws: 'Verk númer ' + (i + 1) + ' með frekar langt heiti á verkstað', wm: '2026-11', kunni: 'Fyrirtæki ' + (i + 1) + ' með mjög langt nafn ehf. og dótturfélag', upphaed: 1000000 + i, klst: 10 + i }));
  const r = await P._.byggjaPakka(k, deps, new Date());
  assert.strictEqual(r.pageCount, 1 + 24);
  assert.strictEqual(r.linur[11].bls_fra, 2 + 22);
});

// ── hlið ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
T('handler: án köku → 401 og grunnurinn er aldrei lesinn; GET → 405', async () => {
  kollud.length = 0;
  const s = await P.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ krofur: [{ ws: 'A', wm: '2026-11' }] }) });
  assert.strictEqual(s.statusCode, 401);
  assert.ok(!s.body.includes('base64'));
  assert.deepStrictEqual(kollud.filter((u) => u.includes('efnislisti_documents')), []);
  assert.strictEqual((await P.handler({ httpMethod: 'GET', headers: {} })).statusCode, 405);
});

// ── uppsetning í hubbnum (tengingar án nets) ─────────────────────────────────────────────────────────────────────────────
test('bokun-skjol.js er hlaðanlegt úr Netlify-fallinu (module.exports) og fallið er skráð í netlify.toml-vörðinn ef hann er til', () => {
  const bs = require('../js/bokun-skjol.js');
  assert.strictEqual(typeof bs.velja, 'function');
  assert.strictEqual(typeof bs.ending, 'function');
  const src = fs.readFileSync(path.join(__dirname, '..', 'netlify', 'functions', 'krofu-pakki.js'), 'utf8');
  assert.match(src, /require\('\.\.\/\.\.\/js\/bokun-skjol\.js'\)/);
});
