// Forsíðumyndskeið nýja vefsins (vefur/) er minna í síma (verk cc44fd5a, 17.12.2026). Keyrsla: node --test test/vefur-hetja-simi.test.js
//
// AF HVERJU: img/hetja-eldur.mp4 er 14,7 MB og var sótt líka í síma (mælt: 15,4 MB á hverja heimsókn úr síma, 33 beiðnir). Agnar bað 16.11.2026
// um að myndskeiðið kvikni SJÁLFKRAFA — það stendur. Á mjóum skjá (≤ 700 px) leggur router.js 960 px útgáfuna (1,5 MB) í stað frumskrárinnar.
// Hér er varið: skráin er til og er lítil, síðan bendir á hana, forritið skiptir aðeins á mjóum skjá, og kemur skrá ekki heim er
// villu-hlustarinn (sem felur stöðvunartakkann) settur á NÝJU skrána — ekki þá gömlu sem var fjarlægð.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROT = path.join(__dirname, '..', 'vefur');
const HTML = fs.readFileSync(path.join(ROT, 'index.html'), 'utf8');
const ROUTER = fs.readFileSync(path.join(ROT, 'site', 'router.js'), 'utf8');

test('símaútgáfan er til, er H.264 (spilast alls staðar) og undir 3 MB; frumskráin er óbreytt (tölvur)', () => {
  const f = path.join(ROT, 'img', 'hetja-eldur-simi.mp4');
  const st = fs.statSync(f);
  assert.ok(st.size > 200 * 1024 && st.size < 3 * 1024 * 1024, 'stærð ' + st.size);
  const haus = fs.readFileSync(f).subarray(0, 4096).toString('latin1');
  assert.ok(/ftyp/.test(haus) && /avc1/.test(fs.readFileSync(f).subarray(0, 200000).toString('latin1')), 'mp4 með H.264');
  assert.ok(fs.statSync(path.join(ROT, 'img', 'hetja-eldur.mp4')).size > 10 * 1024 * 1024, 'frumskráin stendur');
});

test('index.html bendir á símaútgáfuna og myndskeiðið er enn sjálfspilandi (muted, loop, preload none)', () => {
  const m = /<video[^>]*data-hetja-video[^>]*>/.exec(HTML);
  assert.ok(m, 'fann myndskeiðið');
  assert.ok(/data-hetja-simi="img\/hetja-eldur-simi\.mp4"/.test(m[0]));
  assert.ok(/\bmuted\b/.test(m[0]) && /\bloop\b/.test(m[0]) && /preload="none"/.test(m[0]) && /\bplaysinline\b/.test(m[0]));
  assert.ok(/<source src="img\/hetja-eldur\.mp4"/.test(HTML), 'frumskrárnar standa fyrir tölvur');
});

test('router.js skiptir aðeins á mjóum skjá og áður en villu-hlustarinn er settur á síðustu uppsprettu', () => {
  const i = ROUTER.indexOf("v.getAttribute('data-hetja-simi')");
  assert.ok(i > 0);
  assert.ok(/matchMedia\('\(max-width: 700px\)'\)\.matches/.test(ROUTER.slice(i, i + 400)));
  assert.ok(i < ROUTER.indexOf("var kildur = v.querySelectorAll('source')"), 'skipt er á undan villu-hlustaranum');
  assert.ok(!/preload="auto"/.test(HTML.slice(HTML.indexOf('data-hetja-video') - 200, HTML.indexOf('data-hetja-video') + 200)));
});
