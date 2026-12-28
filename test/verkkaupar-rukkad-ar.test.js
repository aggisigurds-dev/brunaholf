// /api/verkkaupar?rukkad_timar=1&ar= — tímabilið fylgir árinu (var harðkóðað 2026 þar til 13.12.2026).
const test = require('node:test');
const assert = require('node:assert');
const V = require('../netlify/functions/verkkaupar');

test('rukkadTimabil: 2026 og 2027', () => {
  assert.deepStrictEqual(V._rukkadTimabil(2026), { fraM: '2026-01', tilM: '2027-01', fra: '2026-01-01' });
  assert.deepStrictEqual(V._rukkadTimabil(2027), { fraM: '2027-01', tilM: '2028-01', fra: '2027-01-01' });
});
