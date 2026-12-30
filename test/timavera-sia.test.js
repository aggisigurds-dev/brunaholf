// /api/timavera síur (13.12.2026): flokkar og starfsmaður — siaRadir mælt án netkalla.
const test = require('node:test');
const assert = require('node:assert');
const T = require('../netlify/functions/timavera');

const known = new Set(['Verk A']);
const rows = [
  { date: '2026-01-05', hours: 8, employee: 'A', project: 'Verk A' },
  { date: '2026-01-06', hours: 8, employee: 'A', project: 'Landsspitalinn' },
  { date: '2026-01-07', hours: 8, employee: 'B', project: '!!! Brunahólf Veikindi / Sick Leave' },
  { date: '2026-01-08', hours: 5, employee: 'B', project: 'Óþekkt verk' },
];

test('engin sía: allar raðir, hver með flokk', () => {
  const r = T._siaRadir(rows, { known });
  assert.strictEqual(r.length, 4);
  assert.deepStrictEqual(r.map((x) => x.flokkur), ['timavinna', 'fastur', 'veikindi', 'utan_verdskrar']);
});
test('flokkasía, ein og fleiri', () => {
  assert.deepStrictEqual(T._siaRadir(rows, { known, flokkar: ['timavinna'] }).map((x) => x.project), ['Verk A']);
  assert.strictEqual(T._siaRadir(rows, { known, flokkar: ['timavinna', 'fastur'] }).length, 2);
});
test('starfsmannssía og óþekktur flokkur', () => {
  assert.deepStrictEqual(T._siaRadir(rows, { known, starfsmadur: 'B' }).map((x) => x.employee), ['B', 'B']);
  assert.strictEqual(T._siaRadir(rows, { known, flokkar: ['bull'] }).length, 4);
});
test('röð sem ber flokk fyrir er ekki endurflokkuð', () => {
  const a = T._siaRadir(rows, { known });
  assert.strictEqual(T._siaRadir(a, { flokkar: ['veikindi'] }).length, 1);
});
