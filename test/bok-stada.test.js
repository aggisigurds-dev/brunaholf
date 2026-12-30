// Bókhald — Staðan (03.12.2026). Gögnin hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const S = require('../netlify/functions/_bok-stada');

let id = 0;
const F = (o) => Object.assign({ id: ++id, felag: 'brunaholf', reikningur: 'R1', bokunardagur: '2026-03-10', upphaed: -1000, tegund: 'skjal', stada_skjals: 'vantar', motadili: 'Efni ehf.', motadili_kt: '4501001234', por: null }, o);
const nu = new Date('2026-12-03T12:00:00Z');

test('tilbúið: skýringafærslur og tillögur teljast ekki tilbúnar; innborganir og „þarf ekki“ eru utan við', () => {
  const t = S.summa([F({ stada_skjals: 'parad', por: { hvernig: 'stadfest' } }), F({ stada_skjals: 'tillaga' }), F({}), F({ stada_skjals: 'skyring', upphaed: -2000 }),
    F({ stada_skjals: 'tharf_ekki', upphaed: -9000 }), F({ stada_skjals: 'parad', upphaed: 5000 })]);
  assert.strictEqual(t.alls.n, 4); assert.strictEqual(t.pct_kr, 20); assert.strictEqual(t.pct_n, 25); assert.strictEqual(t.tengd_pct_kr, 33); assert.strictEqual(t.stadfest_n, 1);
});
test('félögin haldast aðskilin og ekkert að mæla gefur null, ekki 0 eða 100 %', () => {
  const g = S.reikna({ ar: 2026, nu, reikningar: [{ felag: 'brunaholf', numer: 'R1' }], faerslur: [F({ stada_skjals: 'parad' })] });
  const [bh, sl] = g.felog;
  assert.strictEqual(bh.stada.pct_kr, 100); assert.strictEqual(sl.stada.pct_kr, null); assert.strictEqual(sl.faerslur_n, 0);
  assert.strictEqual(bh.manudir.length, 12); assert.strictEqual(sl.manudir.length, 8); assert.strictEqual(sl.manudir[0].man, '05');
  assert.strictEqual(bh.manudir[0].pct_kr, null); assert.strictEqual(bh.manudir[2].pct_kr, 100);
  assert.strictEqual(bh.reikningar[0].fra, '2026-03-10');
});
test('birgjalisti: aðeins lögaðilar með vöntun; einstaklingar og laun komast aldrei á hann; aðeins https-slóðir', () => {
  const l = S.birgjalisti([F({}), F({ upphaed: -500, bokunardagur: '2026-04-01' }), F({ stada_skjals: 'parad' }),
    F({ motadili_kt: '0101019999' }), F({ tegund: 'laun' }), F({ motadili_kt: '5501001234', stada_skjals: 'parad' }), F({ motadili_kt: '6501001234', upphaed: -99999 })],
  [{ kt: '4501001234', gatt_url: 'https://daemi.is/' }, { kt: '6501001234', gatt_url: 'javascript:alert(1)' }]);
  assert.deepStrictEqual(l.map((x) => x.kt), ['6501001234', '4501001234']);
  assert.strictEqual(l[1].vantar_n, 2); assert.strictEqual(l[1].vantar_kr, 1500); assert.strictEqual(l[1].alls_n, 3); assert.strictEqual(l[1].til, '2026-04-01');
  assert.strictEqual(l[0].url, null); assert.strictEqual(l[1].url, 'https://daemi.is/');
});
