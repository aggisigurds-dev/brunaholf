// Tímagreining → „Hrá Tímavera-gögn“ (19.12.2026, Agnar: „tengdu hráa tímaveru linkinn inn á Tímagreiningu“).
// hraSlod býr til fyrirspurnina sem timavera-gogn.html les (t, fra, til, vk); prófað á móti sömu lesaSlod-reglum og síðan notar.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'timagreining.js'), 'utf8');
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(src, ctx);
const T = ctx.window.BhTimagreining._;

// Sama lestur og lesaSlod() í timavera-gogn.html: URLSearchParams, vk skipt á '|'.
const lesa = (s) => { const q = new URLSearchParams(s); return { t: q.get('t'), fra: q.get('fra'), til: q.get('til'), vk: q.has('vk') ? q.get('vk').split('|') : null }; };

test('yfirstandandi ár: t=arid, engin dagsetning, engin verkasía', () => {
  const s = T.hraSlod(2026, 2026, []);
  assert.strictEqual(s, 't=arid');
  assert.deepStrictEqual(lesa(s), { t: 'arid', fra: null, til: null, vk: null });
});

test('eldra ár: t=val með fra og til yfir allt árið', () => {
  const s = T.hraSlod(2025, 2026, []);
  assert.deepStrictEqual(lesa(s), { t: 'val', fra: '2025-01-01', til: '2025-12-31', vk: null });
});

test('verk: hráu heitin skila sér heil, líka með bili, íslenskum stöfum og &', () => {
  const heiti = ['Fjallaböðin Þjórsárdal', 'Hótel Rangá & Spa', 'Fjarðagata 13-15'];
  const s = T.hraSlod(2026, 2026, heiti);
  assert.deepStrictEqual(lesa(s).vk, heiti);
  assert.ok(!/\s/.test(s), 'engin óútskýrð bil í slóðinni');
});

test('verk: tvítök, tóm heiti og „(ekkert verk)“ detta út; lóðrétt strik fer ekki í sundur heiti', () => {
  const s = T.hraSlod(2026, 2026, ['A', 'A', '', null, '(ekkert verk)', 'B|C']);
  assert.deepStrictEqual(lesa(s).vk, ['A', 'B C']);
});

test('aðeins tómt/ógilt verkafylki gefur enga vk-síu', () => {
  assert.strictEqual(T.hraSlod(2026, 2026, undefined), 't=arid');
  assert.strictEqual(T.hraSlod(2026, 2026, ['', '(ekkert verk)']), 't=arid');
});

test('hráa síðan: t og dagsetningar sem hraSlod býr til eru leyfð gildi þar', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'timavera-gogn.html'), 'utf8');
  assert.match(html, /strengur\('t', \['thessi', 'sidasti', '3man', 'arid', 'allt', 'val'\]\)/);
  assert.match(html, /listi\('st'\); listi\('vk'\)/);
  assert.match(html, /if \(urSlod\) \{ S = hreinsaVal\(Object\.assign\(\{\}, SJALF, urSlod\)\); saekja\(\); \}/);   // slóðin vinnur gegn vistuðu vali
});

test('index.html: flipinn les window.__tvgSlod einu sinni og hengir við iframe-slóðina', () => {
  const idx = require('../tools/kljufa-hub.cjs').hubTexti();   // allur kóði hubbsins, líka hub/
  const i = idx.indexOf('function renderTimaveraGogn');
  assert.ok(i > 0);
  const f = idx.slice(i, i + 900);
  assert.match(f, /window\.__tvgSlod/);
  assert.match(f, /window\.__tvgSlod = ''/);                       // hreinsað eftir lestur
  assert.match(f, /\/timavera-gogn\.html\?v=' \+ Date\.now\(\) \+ tvgSlod/);
});
