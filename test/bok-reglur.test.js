// Bókhald — innlestrarreglur (02.12.2026): seljandi og/eða vörutexti → undirflokkur.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const B = require('../netlify/functions/_bok');
const UF = new Set(['bilar', 'byggingavorur', 'til_urskurdar']);

test('seljandi + vara er sértækust (rod 20), vara hjá öllum 30, seljandi einn 40', () => {
  const a = B.yfirfaraReglu({ seljandi_kt: '551211-0290', seljandi: 'Húsasmiðjan', texti: ' innfelld  ljós ', undirflokkur: 'til_urskurdar' }, UF).regla;
  assert.deepStrictEqual(a, { heiti: 'Húsasmiðjan · „innfelld ljós“', seljandi_kt: '5512110290', texti: 'innfelld ljós', undirflokkur: 'til_urskurdar', rod: 20, virk: true });
  assert.strictEqual(B.yfirfaraReglu({ texti: 'gjafakort', undirflokkur: 'til_urskurdar' }, UF).regla.rod, 30);
  assert.strictEqual(B.yfirfaraReglu({ texti: 'gjafakort', undirflokkur: 'til_urskurdar' }, UF).regla.heiti, 'Allir seljendur · „gjafakort“');
  const s = B.yfirfaraReglu({ seljandi_kt: '4407250150', undirflokkur: 'bilar' }, UF).regla;
  assert.strictEqual(s.rod, 40); assert.strictEqual(s.texti, null);
  assert.ok(a.rod < 30 && 30 < s.rod && s.rod < 50, 'reglur notanda vinna upphafsreglurnar (rod 50)');
});
test('regla þarf seljanda eða vörutexta og gildan undirflokk', () => {
  assert.match(B.yfirfaraReglu({ undirflokkur: 'bilar' }, UF).villa, /seljanda, vörutexta/);
  assert.match(B.yfirfaraReglu({ texti: 'x', undirflokkur: 'bilar' }, UF).villa, /minnst 2 stafir/);
  assert.match(B.yfirfaraReglu({ texti: 'dekk', undirflokkur: 'einka' }, UF).villa, /undirflokk/);
  assert.match(B.yfirfaraReglu({ texti: 'dekk' }, UF).villa, /undirflokk/);
  assert.match(B.yfirfaraReglu({ seljandi_kt: '12345', undirflokkur: 'bilar' }, UF).villa, /10 tölustafir/);
  assert.match(B.yfirfaraReglu({ texti: 'a'.repeat(81), undirflokkur: 'bilar' }, UF).villa, /80 stafir/);
});
test('algildisstafir (% og _) í vörutexta eru hreinsaðir — regla getur ekki orðið „allt“', () => {
  assert.strictEqual(B.yfirfaraReglu({ texti: '50%_a', undirflokkur: 'bilar' }, UF).regla.texti, '50 a');
  assert.match(B.yfirfaraReglu({ texti: '%%', undirflokkur: 'bilar' }, UF).villa, /seljanda, vörutexta/);
});
