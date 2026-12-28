// Próf: „Teya raun“ og mismunurinn sjást líka á síma (16.12.2026, Verkefnalisti 12ba9ff2).
// Keyrsla: node --test test/teya-raun-simi.test.js
//
// AF HVERJU: undir 700 px var dálkurinn falinn með display:none, svo mismunurinn milli posans og kortasölunnar sást
// aðeins í tölvu. Nú fær hann eigin línu undir hverjum degi.
// VERK_INDEX=<slóð> keyrir prófið á annarri útgáfu af index.html (t.d. origin/main fyrir lagfæringu — á þá að falla).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = require('../tools/kljufa-hub.cjs').hubTexti(process.env.VERK_INDEX || path.join(__dirname, '..', 'index.html'));   // allur kóði hubbsins, líka hub/

// Síma-reglurnar fyrir dagatöfluna: @media-blokkin sem byrjar á .kf-dhead,.kf-drow
function simaReglur() {
  const i = SRC.indexOf('@media(max-width:700px){.kf-dhead,.kf-drow');
  assert.ok(i > 0, 'síma-blokk dagatöflunnar finnst');
  let d = 0, j = SRC.indexOf('{', i);
  for (; j < SRC.length; j++) { if (SRC[j] === '{') d++; else if (SRC[j] === '}' && --d === 0) break; }
  const blokk = SRC.slice(SRC.indexOf('{', i) + 1, j).replace(/\/\*[\s\S]*?\*\//g, '');
  return [...blokk.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ val: m[1].split(',').map((x) => x.trim()), still: m[2] }));
}

function teyaReitur() {
  const i = SRC.indexOf('    const teya = r=>{');
  assert.ok(i > 0, 'teya-reiturinn finnst');
  const j = SRC.indexOf('\n    };\n', i);
  const ctx = { kr: (n) => Math.round(n) + ' kr' };
  vm.runInNewContext(SRC.slice(i, j + 7) + 'this.__teya = teya;', ctx);
  return ctx.__teya;
}

test('dálkurinn er ekki falinn á dagaröðunum í síma', () => {
  const falid = simaReglur().filter((r) => /display\s*:\s*none/.test(r.still)).flatMap((r) => r.val);
  assert.ok(!falid.includes('.kf-drow span:nth-child(6)'), falid.join(' · '));
  assert.ok(!falid.includes('.kf-drow .kf-dteya'));
});

test('í síma fær „Teya raun“ eigin línu í fullri breidd með merkingu', () => {
  const reglur = simaReglur();
  const reitur = reglur.find((r) => r.val.includes('.kf-drow .kf-dteya'));
  assert.ok(reitur && /grid-column\s*:\s*1\s*\/\s*-1/.test(reitur.still), 'full breidd');
  const merki = reglur.find((r) => r.val.includes('.kf-drow .kf-dteya::before'));
  assert.ok(merki && /content\s*:\s*'Teya raun'/.test(merki.still), 'merkingin sést þegar hausinn vantar');
});

test('allar þrjár útgáfur reitsins bera klasann og mismunurinn sést með formerki', () => {
  const teya = teyaReitur();
  const utan = teya({ teya: null, card: 100 });
  const stemmir = teya({ teya: 1000, card: 1000, teya_n: 2 });
  const haerri = teya({ teya: 1500, card: 1000, teya_n: 2 });
  const laegri = teya({ teya: 800, card: 1000, teya_n: 2 });
  for (const h of [utan, stemmir, haerri, laegri]) assert.match(h, /class="kf-dteya[ "]/);
  assert.match(stemmir, /1000 kr ✓/);
  assert.match(haerri, /\+500 kr/);
  assert.match(laegri, /−200 kr/);
});
