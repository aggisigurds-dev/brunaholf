// Bókhald — birgðaskrá Brunahólfs (03.12.2026). Gögnin hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const S = require('../netlify/functions/_bok-bhskra');

test('ótalin vara fær ekkert verðmæti; afturkölluð innkaup teljast ekki', () => {
  const g = S.samantekt([{ id: 1, nafn: 'a', birgdir: null, kostnadarverd: 100, virkt: true }, { id: 2, nafn: 'b', birgdir: 3, kostnadarverd: 50, virkt: true }],
    [{ vara_id: 1, tegund: 'innkaup', magn: 10, einingaverd: 100 }, { vara_id: 1, tegund: 'innkaup', magn: 5, einingaverd: 100, afturkallad_at: '2026-12-03' }]);
  assert.strictEqual(g.vorur[0].verdmaeti, null); assert.strictEqual(g.vorur[0].keypt_magn, 10);
  assert.strictEqual(g.verdmaeti, 150); assert.strictEqual(g.taldar, 1); assert.strictEqual(g.alls, 2);
});
test('ekkert metið gefur null, ekki 0', () => {
  assert.strictEqual(S.samantekt([], []).verdmaeti, null);
});
test('talning: núll er gilt, autt og neikvætt ekki; ný vara þarf heiti', () => {
  assert.strictEqual(S.yfirfaraTalningu({ id: 1, magn: '0' }).magn, 0);
  assert.strictEqual(S.yfirfaraTalningu({ id: 1, magn: '2,5' }).magn, 2.5);
  assert.strictEqual(S.yfirfaraTalningu({ id: 1, magn: '1.200' }).magn, 1200);
  assert.strictEqual(S.yfirfaraTalningu({ id: 1, magn: '2.5' }).magn, 2.5);
  assert.ok(S.yfirfaraTalningu({ id: 1, magn: '' }).villa); assert.ok(S.yfirfaraTalningu({ id: 1, magn: -1 }).villa);
  assert.ok(S.yfirfaraVoru({ nafn: ' ' }).villa); assert.strictEqual(S.yfirfaraVoru({ nafn: 'Efni' }).vara.nafn, 'Efni');
});
