'use strict';
/* Innsend brunakerfisskoðun (flipinn Skoðanir, „🖨 Prenta / PDF") í nýja skjalaútlitinu (30.12.2026). Glugginn á skjánum er óbreyttur;
   prenttakkinn opnar nú sérskjal í prentglugga. Skjalið verður að bera allt sem glugginn sýnir: reitina tólf, línu á hvert
   skoðunaratriði, athugasemdir, undirritun og hver skilaði. Bregðist nýja útlitið, eða loki vafrinn sprettiglugganum, prentast
   glugginn eins og áður (window.print). Öll gögn eru tilbúin. */
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const H = require('./_skjalasnid-hjalp.js');

const FOLL = ['escapeHtml', 'escapeAttr', 'snidBhCss', 'snidPrenta', 'snidSkodunSida'];
// renderSubmission, escH og fmtTs eru innri föll í renderSkodanir: sótt óbreytt úr hubbnum.
const innra = ['escH', 'fmtTs', 'renderSubmission'].map((n) => {
  const a = H.src.indexOf('  function ' + n + '(s){'), b = H.src.indexOf('\n  }', a);
  assert.ok(a > 0 && b > a, n + ' fannst ekki í hubbnum');
  return H.src.slice(a, b + 4);
}).join('\n');

const ATRIDI = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'a11', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'c1', 'c2', 'd1', 'd2', 'd3', 'd4'];
function skil(o) {
  o = o || {};
  const checks = {};
  ATRIDI.forEach((k) => { checks[k] = { state: 'ok' }; });
  Object.assign(checks, o.checks || { a11: { state: 'bad', note: 'Rafhlöður frá 2021, þarf að endurnýja' }, b7: { state: '', note: 'Engir hurðaseglar í húsinu' } });
  return { id: 'profun-1', submitted_at: '2026-12-15T14:32:10Z', signature_customer: o.undirskrift || '', submitter_name: 'Fulltrúi verkkaupa', submitter_email: 'synishorn@example.com',
    invite: o.invite || { verkkaupi: 'Dæmi ehf.', kennitala: '000000-0000', heimilisfang: 'Dæmigata 1', postnumer: '101 Reykjavík', tengilidur: 'Fulltrúi verkkaupa', simi: '000 0000' },
    form_data: o.form_data !== undefined ? o.form_data : { fields: Object.assign({ dagsetning: '2026-12-15', profunarsvid: 'Allt kerfið', tegund_kerfis: 'Rásaskipt kerfi', naesta_skodun: 'Desember 2027', profun_af: 'Starfsmaður A' }, o.fields || { athugasemdir: 'Skipta þarf um rafhlöður í stjórnstöð\nfyrir næstu skoðun.' }), checks } };
}
const TILVIK = {
  venjulegt: skil(),
  'allt í lagi, engar athugasemdir': skil({ checks: {}, fields: {} }),
  undirritað: skil({ undirskrift: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==' }),
  'tómt form': skil({ invite: {}, form_data: null }),
  'framandi stafir': skil({ invite: { verkkaupi: 'Dæmi <b>&</b> "synir" ehf.', kennitala: '000000-0000' }, checks: { a1: { state: 'bad', note: '<script>x</script> & meira' } }, fields: { athugasemdir: 'A < B & C > D' } }),
};

// Opnar gluggann í gervivafra og smellir á prenttakkann. Skilar gamla gluggaefninu, því sem fór í prentgluggann og hvort window.print var kallað.
function keyra(s, o) {
  o = o || {};
  const { c, villur } = H.samhengi({ foll: FOLL, gamalt: o.gamalt, snid: o.snid });
  const bolur = {}, takki = {}, gluggar = [], vidvaranir = []; let prentad = 0;
  c.$modal = { querySelector: (sel) => (sel === '#skodPrenta' ? takki : bolur) };
  c.btn = '';
  c.window.open = () => { if (o.lokad) { gluggar.push(null); return null; } const g = { skrifad: [] }; g.document = { write: (t) => g.skrifad.push(t), close() {} }; gluggar.push(g); return g; };
  c.window.print = () => { prentad++; };
  c.alert = (t) => vidvaranir.push(t);
  if (o.kastar) c.snidSkodunSida = () => { throw new Error('smíðin brást (próf)'); };
  vm.runInContext(innra, c);
  vm.runInContext('renderSubmission', c)(s);
  const gluggi = String(bolur.innerHTML || '');
  if (typeof takki.onclick === 'function') takki.onclick(); else if (/<button[^>]*onclick="window\.print\(\)"/.test(gluggi)) prentad++;   // gamli takkinn prentaði gluggann beint
  const g = gluggar.filter(Boolean)[0];
  return { gluggi, html: g ? g.skrifad.join('') : '', gluggar, prentad, vidvaranir, villur };
}
// Það sem gamli glugginn sýnir
const gReitir = (g) => [...g.matchAll(/<div><b>([^<]*):<\/b> ([^<]*)<\/div>/g)].map((m) => [H.afkoda(m[1]), H.afkoda(m[2])]);
const gRadir = (g) => H.trRadir('<body>' + (/<tbody>([\s\S]*?)<\/tbody>/.exec(g) || [])[1]).map((r) => r.reitir.map((x) => x.replace(/^✓ /, '')));
// Það sem nýja skjalið ber
const nReitir = (h) => [...((/<div class="gr">([\s\S]*?)<\/div><\/div>/.exec(h) || [])[1] + '</div>').matchAll(/<div><span>([\s\S]*?)<\/span><b>([\s\S]*?)<\/b><\/div>/g)].map((m) => [H.afkoda(m[1]), H.afkoda(m[2])]);
const nRadir = (h) => H.trRadir(h).filter((r) => r.reitir.length === 3 && r.reitir[0] !== 'Heiti').map((r) => r.reitir);

for (const [nafn, s] of Object.entries(TILVIK)) {
  test('Brunakerfi skoðun · ' + nafn + ': prentskjalið ber alla reiti, línur og texta sem glugginn sýnir', () => {
    const r = keyra(s);
    assert.ok(/class="sida/.test(r.html), 'nýja skjalið fór í prentgluggann');
    assert.strictEqual(r.gluggar.length, 1); assert.strictEqual(r.prentad, 0, 'glugginn sjálfur er ekki prentaður');
    assert.strictEqual(r.villur.length, 0);
    assert.strictEqual(gReitir(r.gluggi).length, 12);
    assert.deepStrictEqual(nReitir(r.html), gReitir(r.gluggi), 'reitirnir tólf');
    assert.strictEqual(gRadir(r.gluggi).length, 26);
    assert.deepStrictEqual(nRadir(r.html), gRadir(r.gluggi), 'lína á hvert skoðunaratriði: heiti, niðurstaða, athugasemd');
    const iLagi = gRadir(r.gluggi).filter((x) => x[1] === 'Í lagi').length;
    assert.strictEqual((r.html.match(/class="hak"/g) || []).length, iLagi, 'hak við hvert atriði sem er í lagi');
    const sidan = H.an(r.html), gamla = H.an(r.gluggi);
    const ath = s.form_data && s.form_data.fields && s.form_data.fields.athugasemdir;
    assert.strictEqual(sidan.includes('Athugasemdir:'), !!ath, 'athugasemdakaflinn birtist aðeins þegar athugasemd er skráð');
    if (ath) assert.ok(r.html.includes(ath.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')), 'athugasemdin stendur óbreytt, með línuskilum');
    for (const t of ['Undirritun verkkaupa', 'Skilað af', 'Fulltrúi verkkaupa', 'synishorn@example.com']) assert.ok(sidan.includes(t) && gamla.includes(t), 'vantar „' + t + '“');
    if (s.signature_customer) { assert.ok(r.html.includes('<img src="' + s.signature_customer + '"'), 'undirskriftin er í skjalinu'); assert.ok(!sidan.includes('— ekki undirritað —')); }
    else assert.ok(sidan.includes('— ekki undirritað —') && gamla.includes('— ekki undirritað —'));
    assert.ok(!/<script>x<\/script>/.test(r.html), 'texti úr forminu er aldrei keyrður');
    const vk = (s.invite || {}).verkkaupi || '';
    assert.strictEqual(H.afkoda((/<title>([\s\S]*?)<\/title>/.exec(r.html) || [])[1] || ''), 'Brunakerfi skoðun — ' + vk);
    assert.ok(sidan.includes('Brunakerfi skoðun'));
    assert.strictEqual((r.html.match(/window\.print\(\)/g) || []).length, 1, 'prentskriftan fylgir');
  });
}

test('Brunakerfi skoðun: glugginn á skjánum er óbreyttur nema prenttakkinn', () => {
  const r = keyra(TILVIK.venjulegt), g = r.gluggi;
  assert.ok(/<button id="skodPrenta"[^>]*>🖨 Prenta \/ PDF<\/button>/.test(g), 'takkinn heitir það sama');
  assert.ok(!/onclick="window\.print\(\)"/.test(g), 'takkinn prentar ekki gluggann beint lengur (annars prentaðist tvisvar)');
  assert.ok(g.includes('@media print { #skodPrintHide { display:none !important; } }'), 'prentstíll gluggans stendur fyrir varaleiðina');
});

test('Brunakerfi skoðun · varaleiðin: snið vantar · neyðarrofi · smíðin kastar · sprettigluggi lokaður → glugginn prentast eins og áður', () => {
  for (const [hvada, o] of [['snið vantar', { snid: false }], ['neyðarrofi', { gamalt: true }], ['smíðin kastar', { kastar: true }], ['sprettigluggi lokaður', { lokad: true }]]) {
    const r = keyra(TILVIK.venjulegt, o);
    assert.strictEqual(r.prentad, 1, hvada + ': window.print() einu sinni');
    assert.strictEqual(r.html, '', hvada + ': ekkert fór í prentglugga');
    assert.deepStrictEqual(r.vidvaranir, [], hvada + ': engin viðvörun, prentunin gekk');
    assert.strictEqual(r.villur.length, hvada === 'smíðin kastar' ? 1 : 0, hvada + ': ' + JSON.stringify(r.villur));
    if (hvada === 'smíðin kastar') assert.strictEqual(r.villur[0][0], 'skjalasnid_pdf_brast: Brunakerfi skoðun');
  }
});
