'use strict';
/* Tilboð í brunavarnir í sameign (public/tilbod/index.html, takkinn „Prenta") í nýja skjalaútlitinu (30.12.2026). Tvö skjöl: Uppsetning
   og Árleg yfirferð. Nýja skjalið er LESIÐ úr forskoðuninni sem tilboðsvélin teiknar (#preview), svo hver setning, hvert magn og hvert
   verð er það sama: ekkert er reiknað né orðað upp á nýtt. Forskoðunin og prentun síðunnar standa óbreytt sem varaleið: berist sniðið
   ekki, sé neyðarrofinn á, þekki lesturinn ekki eitthvað í forskoðuninni eða loki vafrinn sprettiglugganum prentast síðan eins og áður.
   Skrifta síðunnar er keyrð í gervivafra; öll nöfn, númer og verð eru tilbúin. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const H = require('./_skjalasnid-hjalp.js');

const SIDA = fs.readFileSync(path.join(__dirname, '..', 'public', 'tilbod', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const SNID = fs.readFileSync(path.join(__dirname, '..', 'hub', 'skjalasnid.js'), 'utf8');
const SKR = [...SIDA.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).sort((a, b) => b.length - a.length)[0];

const GILDI = { fyrirtaeki: 'Dæmi ehf.', kt: '000000-0000', fyrirtAdr: 'Dæmigötu 10, 101 Reykjavík', simi: '000 0000', netfang: 'daemi@daemi.test', tengilidur: 'Starfsmaður A', starf: 'þjónustustjóri',
  husfelag: 'Húsfélagið Dæmigötu 1', byggAdr: 'Dæmigata 1, 101 Reykjavík', tilbnr: '2026-001', dags: '2026-12-30', stiga: 3, ibudir: 31, haedir: 4 };

// Síðan í gervivafra: hvert stak er þolinmótt gervistak sem man innerHTML, gildi og hlustara.
function sida(o) {
  o = o || {};
  const el = {}, gluggar = [], villur = [], sott = []; let prentad = 0;
  const stak = (id) => { const s = { id, innerHTML: '', textContent: '', value: '', checked: false, style: {}, dataset: {}, hlust: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener(g, f) { (s.hlust[g] = s.hlust[g] || []).push(f); }, removeEventListener() {}, querySelectorAll: () => [], querySelector: () => null, setAttribute() {}, getAttribute: () => null, appendChild() {}, focus() {}, click() {} }; return s; };
  const byId = (id) => el[id] || (el[id] = stak(id));
  const window = { print: () => { prentad++; }, addEventListener() {}, Villuvakt: { skra: (s) => villur.push(s) },
    open: () => { if (o.lokad) return null; const g = { skrifad: [] }; g.document = { write: (t) => g.skrifad.push(t), close() {} }; gluggar.push(g); return g; } };
  if (o.gamalt) window.Vidmot = { lesa: (l, d) => (l === 'skjalasnid_gamalt' ? true : d) };
  const c = vm.createContext({ window, console: { log() {}, warn() {} }, setTimeout, clearTimeout, Promise, Date, Math, JSON, Object, Array, String, Number, RegExp, Error, isNaN, parseInt, parseFloat,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { search: '', href: 'https://daemi.test/public/tilbod/' },
    alert() {}, confirm: () => false, fetch: async () => ({ ok: false, status: 404, json: async () => ({}) }),
    document: { title: 'Tilboðsgerð', getElementById: byId, querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, body: stak('body'),
      createElement: (t) => { const s = stak('nytt-' + t); return s; },
      head: { appendChild: (s) => { if (!/skjalasnid/.test(String(s.src))) return; sott.push(s.src); setTimeout(() => { if (o.snid === false) { if (s.onerror) s.onerror(); return; } vm.runInContext(SNID, c); if (o.kastar) c.skjalasnid().sida = () => { throw new Error('bilun (próf)'); }; if (s.onload) s.onload(); }, 0); } } } });
  vm.runInContext(SKR, c);
  const stilla = (v) => { c.__v = JSON.stringify(Object.assign({}, GILDI, v || {})); vm.runInContext('state = Object.assign({}, defaultState, JSON.parse(__v)); render();', c); return el.preview.innerHTML; };
  const tilbuid = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };
  const prenta = () => { for (const f of el['btn-print'].hlust.click || []) f({}); };
  return { c, el, gluggar, villur, sott, stilla, tilbuid, prenta, prentad: () => prentad };
}
const thett = (t) => String(t).replace(/\s+/g, '');
const bolur = (html) => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
const innan = (html, re) => [...html.matchAll(re)].map((m) => H.afkoda(m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()));

const TILVIK = [
  ['Uppsetning · venjulegt hús með kjallara', { tegund: 'uppsetning' }],
  ['Uppsetning · einn stigagangur, ein íbúð, enginn kjallari', { tegund: 'uppsetning', stiga: 1, ibudir: 1, haedir: 2, kjallari: 'no' }],
  ['Uppsetning · stórt hús', { tegund: 'uppsetning', stiga: 8, ibudir: 96, haedir: 6 }],
  ['Árleg yfirferð · venjulegt hús', { tegund: 'samningur' }],
  ['Árleg yfirferð · einn stigagangur', { tegund: 'samningur', stiga: 1, ibudir: 6, haedir: 3 }],
  ['Uppsetning · engin jarðhæð, enginn kjallari, engin sérkjör', { tegund: 'uppsetning', jardhaed: 'no', kjallari: 'no', serkjor: 0 }],
  ['Uppsetning · tvö tæki á hæð, enginn uppsetningartími, enginn vsk.', { tegund: 'uppsetning', slokPer: 2, skynPer: 2, uppsKlst: 0, vVsk: 0 }],
  ['Uppsetning · óútfyllt og framandi stafir', { tegund: 'uppsetning', fyrirtaeki: 'Dæmi & <synir> "ehf."', husfelag: '', byggAdr: '', tengilidur: '', starf: '', kt: '', simi: '', netfang: '', fyrirtAdr: '', tilbnr: '2026-001' }],
  ['Árleg yfirferð · engin jarðhæð, enginn kjallari, lægri vsk.', { tegund: 'samningur', jardhaed: 'no', kjallari: 'no', vVsk: 11 }],
  ['Árleg yfirferð · núllverð og tvö tæki á hæð', { tegund: 'samningur', vAkstur: 0, vHurdir: 0, vNeydar: 0, slokPer: 2, skynPer: 2 }],
  ['Árleg yfirferð · óútfyllt og framandi stafir', { tegund: 'samningur', fyrirtaeki: 'Dæmi & <synir> ehf.', husfelag: '', byggAdr: '', tengilidur: '', starf: '', kt: '', simi: '', netfang: '', fyrirtAdr: '' }]
];

for (const [nafn, v] of TILVIK) {
  test('Tilboð sameignar · ' + nafn + ': prentskjalið ber hverja setningu, hvert magn og hvert verð forskoðunarinnar', async () => {
    const s = sida(); await s.tilbuid();
    const gamalt = s.stilla(v);
    assert.ok(/<h1 class="tilbod-title">TILBOÐ<\/h1>/.test(gamalt) && /<table class="verd">/.test(gamalt), 'forskoðunin var teiknuð');
    s.prenta();
    assert.strictEqual(s.gluggar.length, 1, 'einn prentgluggi (villur: ' + s.villur.join(',') + ')'); assert.strictEqual(s.prentad(), 0);
    const html = s.gluggar[0].skrifad.join(''), nytt = bolur(html), texti = thett(H.an(html));
    assert.ok(/class="sida/.test(html) && /window\.print\(\)/.test(html));
    // málsgreinar, punktar, undirfyrirsagnir og töflureitir: hver texti forskoðunarinnar stendur í nýja skjalinu
    for (const [hvad, re] of [['málsgrein', /<p\b[^>]*>([\s\S]*?)<\/p>/g], ['punktur', /<li>([\s\S]*?)<\/li>/g], ['undirfyrirsögn', /<h4\b[^>]*>([\s\S]*?)<\/h4>/g], ['dálkhaus', /<th>([\s\S]*?)<\/th>/g], ['reitur', /<td\b[^>]*>([\s\S]*?)<\/td>/g], ['feitletrað', /<strong>([\s\S]*?)<\/strong>/g]]) {
      for (const t of innan(gamalt, re)) { if (!t || t === 'Til:') continue; assert.ok(texti.includes(thett(t)), 'vantar ' + hvad + ': „' + t + '“'); }
    }
    // punktarnir eru jafnmargir og í sömu röð
    assert.deepStrictEqual(innan(nytt, /<li>([\s\S]*?)<\/li>/g), innan(gamalt, /<li>([\s\S]*?)<\/li>/g));
    // kaflarnir: sama númer og sama heiti, í röð
    const kaflar = innan(gamalt, /<h3 class="section-h">([\s\S]*?)<\/h3>/g);
    assert.ok(kaflar.length >= 6);
    assert.deepStrictEqual([...nytt.matchAll(/<div class="kh"><i>(\d+)<\/i> <h2>([^<]*)<\/h2>/g)].map((m) => m[1] + '. ' + H.afkoda(m[2])), kaflar);
    // verðtaflan: sömu línur; samtölurnar þrjár standa í samtölureit með sömu upphæðum
    const verd = H.trRadir('<body>' + /<table class="verd">([\s\S]*?)<\/table>/.exec(gamalt)[1]).filter((r) => r.reitir.length === 4);
    const linur = verd.filter((r) => !/subtotal|total/.test(r.kl || '')).slice(1), samt = verd.filter((r) => /subtotal|total/.test(r.kl || ''));
    assert.strictEqual(samt.length, 3);
    const nyTafla = H.trRadir('<body>' + /<table class="tf[^"]*"[^>]*>([\s\S]*?)<\/table>/.exec(nytt)[1]).filter((r) => r.reitir.length === 4);
    assert.deepStrictEqual(nyTafla.slice(1).map((r) => r.reitir), linur.map((r) => r.reitir), 'verðlínurnar');
    for (const r of samt) assert.ok(nytt.includes('<span>' + r.reitir[0].replace(/&/g, '&amp;') + '</span><b>' + r.reitir[3] + '</b>'), 'samtala: ' + r.reitir[0] + ' ' + r.reitir[3]);
    assert.ok(/<div class="r alls"><span>HEILDARTILBOÐ \(m\. vsk\.\)<\/span>/.test(nytt));
    // skýringarmyndin er sama teikningin
    const svg = /<svg[\s\S]*<\/svg>/.exec(gamalt)[0];
    assert.ok(html.includes(svg), 'skýringarmyndin fylgir óbreytt');
    const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);   // mynd sem er hærri en breið fær stærra hámark (eigin síða), annars er hún þétt
    assert.strictEqual(/<div class="bh-my bh-ha">/.test(nytt), +vb[2] > +vb[1], 'stærðarflokkur myndar (' + vb[1] + ' × ' + vb[2] + ')'); assert.strictEqual((nytt.match(/<div class="bh-my/g) || []).length, 1);
    // haus: tilboðsnúmer, dagsetning í pillu, seljandi og viðtakandi
    const dags = innan(gamalt, /Dagsetning: <strong>([\s\S]*?)<\/strong>/g)[0];
    assert.ok(dags && html.includes('data-d="' + dags + '"'), 'dagsetningin (' + dags + ') í pillunni');
    assert.ok(texti.includes(thett('Tilboð nr.: 2026-001')));
    assert.ok(/<div class="eb">Seljandi<\/div>/.test(nytt) && /<div class="eb">Til<\/div>/.test(nytt));
    // undirritun: báðir aðilar, auð lína fyrir dagsetningu húsfélagsins
    assert.strictEqual((nytt.match(/<div class="un">/g) || []).length, 1);
    assert.ok(/Dagsetning: <span class="autt"><\/span>/.test(nytt) && !/_{5,}/.test(nytt));
    // nöfn eru aldrei túlkuð sem merking
    assert.ok(!/<synir>/.test(html));
    assert.deepStrictEqual(s.villur, []);
  });
}

test('Tilboð sameignar: hausinn ber merki þess félags sem gerir tilboðið', async () => {
  const s = sida(); await s.tilbuid();
  s.stilla({ tegund: 'samningur', fyrirtaeki: 'Slökkvitæki ehf.' }); s.prenta();
  s.stilla({ tegund: 'samningur', fyrirtaeki: 'Brunahólf ehf.' }); s.prenta();
  const haus = (g) => /<header[\s\S]*?<\/header>/.exec(g.skrifad.join(''))[0];
  assert.ok(/Slökkvitæki ehf\./.test(haus(s.gluggar[0])), 'Slökkvitæki ehf. stendur við merkið');
  assert.ok(!/Slökkvitæki/.test(haus(s.gluggar[1])), 'Brunahólf: aðeins merkið');
});

test('Tilboð sameignar · varaleiðin: snið berst ekki · neyðarrofi · sniðið bilar · sprettigluggi lokaður → síðan prentast eins og áður', async () => {
  for (const [hvada, o, villa] of [['snið berst ekki', { snid: false }, false], ['neyðarrofi', { gamalt: true }, false], ['sniðið bilar', { kastar: true }, true], ['sprettigluggi lokaður', { lokad: true }, false]]) {
    const s = sida(o); await s.tilbuid();
    const gamalt = s.stilla({ tegund: 'uppsetning' });
    s.prenta();
    assert.strictEqual(s.prentad(), 1, hvada + ': window.print() einu sinni'); assert.strictEqual(s.gluggar.length, 0, hvada);
    assert.strictEqual(s.el.preview.innerHTML, gamalt, hvada + ': forskoðunin ósnert');
    assert.deepStrictEqual(s.villur, villa ? ['skjalasnid_pdf_brast: Tilboð sameignar'] : [], hvada);
  }
});

test('Tilboð sameignar: forskoðun sem lesturinn þekkir ekki fer í gömlu prentunina, aldrei hálft skjal', async () => {
  const s = sida(); await s.tilbuid();
  const gamalt = s.stilla({ tegund: 'samningur' });
  for (const [hvada, breytt] of [['óþekkt stak', gamalt.replace('<h3 class="section-h">2.', '<blockquote>Nýtt efni</blockquote><h3 class="section-h">2.')], ['texti utan staka', gamalt.replace('<h3 class="section-h">2.', 'Laus texti <h3 class="section-h">2.')],
    ['kafli úr röð', gamalt.replace('<h3 class="section-h">3.', '<h3 class="section-h">7.')], ['tafla með skakkar línur', gamalt.replace('<tr class="subtotal"><td>Samtals án vsk.</td><td></td>', '<tr class="subtotal"><td>Samtals án vsk.</td>')], ['óþekkt merking í texta', gamalt.replace('<li>Tilboð gildir', '<li><a href="#">x</a>Tilboð gildir')]]) {
    assert.notStrictEqual(breytt, gamalt, hvada + ': prófið breytti forskoðuninni');
    const fyrir = s.prentad(), gl = s.gluggar.length, v = s.villur.length;
    s.el.preview.innerHTML = breytt; s.prenta();
    assert.strictEqual(s.prentad(), fyrir + 1, hvada + ': síðan prentuð'); assert.strictEqual(s.gluggar.length, gl, hvada + ': enginn prentgluggi'); assert.strictEqual(s.villur.length, v + 1, hvada + ': bilunin skráð');
  }
});

test('Tilboð sameignar: sniðið er sótt einu sinni við hleðslu og teiknarar forskoðunarinnar eru óbreyttir', async () => {
  const s = sida(); await s.tilbuid();
  assert.strictEqual(s.sott.length, 1); assert.ok(/^\/hub\/skjalasnid\.js\?v=\d{8}$/.test(s.sott[0]), s.sott[0]);
  s.stilla({ tegund: 'uppsetning' }); s.prenta(); s.prenta();
  assert.strictEqual(s.sott.length, 1);
  assert.ok(/<script src="\/js\/vidmot\.js[^"]*"><\/script>/.test(SIDA), 'síðan sækir viðmótsvalið: án þess virkar neyðarrofinn ekki þar');
  assert.ok(/function renderSamningur\(\) \{/.test(SKR) && /function renderUppsetning\(\) \{/.test(SKR) && /function verdTableHtml\(p, vVsk\) \{/.test(SKR) && /@media print/.test(SIDA));
});
