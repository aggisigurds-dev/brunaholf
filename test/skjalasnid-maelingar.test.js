'use strict';
/* Rýmismæling (maelingar.html, takkinn „Prenta") í nýja skjalaútlitinu (30.12.2026). Síðan er utan hubbsins: hún sækir skjalasniðið
   sjálf og prentar mælinguna sem sérskjal í prentglugga. Skjalið verður að bera hverja línu og tölu sem gamla prentútgáfan (#prent) ber.
   Sé sniðið ekki komið, neyðarrofinn á, smíðin biluð eða sprettiglugginn lokaður prentast gamla útgáfan eins og áður (window.print).
   Síðan er keyrð í gervivafra; öll gögn eru tilbúin. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const H = require('./_skjalasnid-hjalp.js');

const SIDA = fs.readFileSync(path.join(__dirname, '..', 'maelingar.html'), 'utf8');
const SNID = fs.readFileSync(path.join(__dirname, '..', 'hub', 'skjalasnid.js'), 'utf8');
const skrifta = [...SIDA.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1];

const rymi = (n, m2) => ({ id: 'r' + n, rymi: n, m2 });
const HUS = [{ heimilisfang: 'Dæmigata 1, 101 Reykjavík', landnr: '000000', skrad: 764.5, maelt: 757.35, hlutfall: 99.1, haedir: [
  { haed: 'kjallari', skrad_m2: 142.5, maelt: 138.2, hlutfall: 97, vanskrad: false, rymi: [rymi('Geymsla 1', 42.1), rymi('Geymsla 2', 38.6), rymi('Tæknirými', 21.5), rymi('Gangur', 36)], skrad: [], samtals_rod: [] },
  { haed: '1_haed', skrad_m2: 186, maelt: 191.35, hlutfall: 102.9, vanskrad: true, rymi: [rymi('Anddyri', 24.35), rymi('Skrifstofa <1> & 2', 95), rymi('Kaffistofa', 32), rymi('Gangur', 40)], skrad: [], samtals_rod: [] },
  { haed: 'ris', aaetlad: true, skrad_m2: 64, maelt: 61.75, hlutfall: 96.5, vanskrad: false, rymi: [], ur_samtals: true, samtals_rod: [rymi('', 61.75)], skrad: [] },
  { haed: 'vidbygging', skrad_m2: null, maelt: 366.05, hlutfall: null, vanskrad: false, rymi: Array.from({ length: 30 }, (_, i) => rymi('Rými ' + (i + 1), 10 + i * 0.15)), skrad: [], samtals_rod: [] }] },
  { heimilisfang: 'Dæmigata 2, 101 Reykjavík', landnr: '', skrad: 100, maelt: 90, hlutfall: 90, haedir: [{ haed: '1_haed', skrad_m2: 100, maelt: 90, hlutfall: 90, vanskrad: false, rymi: [rymi('Salur', 90)], skrad: [], samtals_rod: [] }] }];

// Síðan í gervivafra. o.snid === false → skjalasniðið berst ekki · o.gamalt → neyðarrofinn á · o.lokad → sprettigluggi lokaður · o.kastar → sniðið bilar
async function sida(o) {
  o = o || {};
  const el = {}, hlust = {}, gluggar = [], villur = [], vidvaranir = [], sott = []; let prentad = 0;
  const byId = (id) => el[id] || (el[id] = { id, innerHTML: '', className: '' });
  const window = { print: () => { prentad++; }, Villuvakt: { skra: (s) => villur.push(s) },
    open: () => { if (o.lokad) return null; const g = { skrifad: [] }; g.document = { write: (t) => g.skrifad.push(t), close() {} }; gluggar.push(g); return g; } };
  if (o.gamalt) window.Vidmot = { lesa: (l, d) => (l === 'skjalasnid_gamalt' ? true : d) };
  const c = vm.createContext({ window, console: { log() {}, warn() {} }, setTimeout, Promise, Date, Math, JSON, Object, Array, String, Number, alert: (t) => vidvaranir.push(t),
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ hus: JSON.parse(JSON.stringify(o.hus || HUS)) }) }),
    document: { getElementById: byId, addEventListener: (g, f) => { (hlust[g] = hlust[g] || []).push(f); },
      createElement: () => ({}), head: { appendChild: (s) => { sott.push(s.src); setTimeout(() => { if (o.snid === false) { if (s.onerror) s.onerror(); return; } vm.runInContext(SNID, c); if (o.kastar) c.skjalasnid().sida = () => { throw new Error('bilun (próf)'); }; if (s.onload) s.onload(); }, 0); } } } });
  vm.runInContext(skrifta, c);
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
  const smella = async (takki) => { for (const f of hlust.click || []) await f({ target: { closest: () => Object.assign({ dataset: {}, classList: { contains: () => false } }, takki) } }); };
  return { el, smella, gluggar, villur, vidvaranir, sott, prentad: () => prentad };
}
const toflur = (html) => [...String(html).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').matchAll(/<table[^>]*>([\s\S]*?)<\/table>/g)].map((m) => H.trRadir('<body>' + m[1]).map((r) => r.reitir).filter((r) => r.length));
const lag = (t) => t.map((r) => r.map((x) => x.toLowerCase().replace(/\s+/g, ' ').trim()));

for (const [nafn, nr] of [['stórt hús með vanskráðri hæð, áætlaðri hæð og langri hæð', 0], ['lítið hús án landnúmers', 1]]) {
  test('Rýmismæling · ' + nafn + ': prentskjalið ber sömu töflur og tölur og gamla prentútgáfan', async () => {
    const s = await sida();
    if (nr) await s.smella({ dataset: { hus: String(nr) } });
    const gamalt = s.el.prent.innerHTML, h = HUS[nr];
    await s.smella({ id: 'prenta' });
    assert.strictEqual(s.gluggar.length, 1, 'einn prentgluggi'); assert.strictEqual(s.prentad(), 0, 'síðan sjálf er ekki prentuð');
    const html = s.gluggar[0].skrifad.join('');
    assert.ok(/class="sida/.test(html) && /window\.print\(\)/.test(html));
    const tg = toflur(gamalt), tn = toflur(html);
    assert.strictEqual(tg.length, 1 + h.haedir.length);
    assert.strictEqual(tn.length, tg.length, 'yfirlit og ein tafla á hæð');
    tg.forEach((t, i) => assert.deepStrictEqual(lag(tn[i]), lag(t), 'tafla ' + (i + 1)));
    // fyrirsagnir gömlu útgáfunnar (heimilisfang, hæðaheiti) og undirlínan (landnúmer, dagsetning) standa í nýja skjalinu
    const sidan = H.an(html), gamla = H.an(gamalt);
    for (const m of gamalt.matchAll(/<h[12]>([\s\S]*?)<\/h[12]>/g)) assert.ok(sidan.includes(H.afkoda(m[1])), 'vantar fyrirsögnina „' + H.afkoda(m[1]) + '“');
    const dags = (/Rýmismæling, ([\d.]+)/.exec(gamla) || [])[1];
    assert.ok(dags && html.includes('data-d="' + dags + '"'), 'dagsetningin (' + dags + ') stendur í pillunni');
    assert.ok(sidan.includes('Rýmismæling'));
    assert.strictEqual(sidan.includes('Landnúmer ' + h.landnr), !!h.landnr, 'landnúmer aðeins þegar það er skráð');
    assert.strictEqual((html.match(/vanskráð/g) || []).length, (gamalt.match(/vanskráð/g) || []).length, 'vanskráðar hæðir merktar');
    assert.strictEqual(H.afkoda((/<title>([\s\S]*?)<\/title>/.exec(html) || [])[1] || ''), 'Rýmismæling — ' + h.heimilisfang);
    assert.ok(!html.includes('Skrifstofa <1>'), 'heiti rýmis er aldrei túlkað sem merking');
    assert.deepStrictEqual(s.villur, []);
  });
}

test('Rýmismæling: skjalasniðið er sótt einu sinni þegar síðan hleðst, úr sömu skrá og hubbinn notar', async () => {
  const s = await sida();
  assert.strictEqual(s.sott.length, 1);
  assert.ok(/^\/hub\/skjalasnid\.js\?v=\d{8}$/.test(s.sott[0]), 'slóðin ber dagsetningu svo ný útgáfa berist: ' + s.sott[0]);
  await s.smella({ id: 'prenta' }); await s.smella({ id: 'prenta' });
  assert.strictEqual(s.sott.length, 1, 'ekki sótt aftur við prentun');
  assert.ok(/<script src="\/js\/vidmot\.js/.test(SIDA), 'viðmótsvalið (neyðarrofinn) er hlaðið á síðunni');
});

test('Rýmismæling · varaleiðin: snið berst ekki · neyðarrofi · sniðið bilar · sprettigluggi lokaður → gamla prentútgáfan prentast', async () => {
  for (const [hvada, o] of [['snið berst ekki', { snid: false }], ['neyðarrofi', { gamalt: true }], ['sniðið bilar', { kastar: true }], ['sprettigluggi lokaður', { lokad: true }]]) {
    const s = await sida(o);
    assert.ok(/<h1>Dæmigata 1, 101 Reykjavík<\/h1>/.test(s.el.prent.innerHTML), hvada + ': gamla prentútgáfan er enn teiknuð');
    await s.smella({ id: 'prenta' });
    assert.strictEqual(s.prentad(), 1, hvada + ': window.print() einu sinni');
    assert.strictEqual(s.gluggar.length, 0, hvada + ': enginn prentgluggi');
    assert.deepStrictEqual(s.vidvaranir, [], hvada + ': engin viðvörun');
    assert.deepStrictEqual(s.villur, hvada === 'sniðið bilar' ? ['skjalasnid_pdf_brast: Rýmismæling'] : [], hvada);
  }
});

test('Rýmismæling: ekkert hús valið → prenttakkinn prentar síðuna eins og áður og ekkert bilar', async () => {
  const s = await sida({ hus: [] });
  await s.smella({ id: 'prenta' });
  assert.strictEqual(s.prentad(), 1); assert.strictEqual(s.gluggar.length, 0); assert.deepStrictEqual(s.villur, []);
});
