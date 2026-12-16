const test = require('node:test');
const assert = require('node:assert');
const K = require('../netlify/functions/_krofu-flokkun');
test('eldri handmerkt krafa telst ekki til ársins sem hún var merkt', () => {
  assert.strictEqual(K.greidsluAr({ gjalddagi: '2022-03-01' }, { paid_at: '2026-07-06' }, '2026'), '2022-03-01');
  assert.strictEqual(K.greidsluAr({ gjalddagi: '2026-02-01' }, { paid_at: '2026-03-05T10:00:00Z' }, '2026'), '2026-03-05');
  assert.strictEqual(K.greidsluAr({ gjalddagi: '2025-12-20', greidsla_date: '2026-01-04' }, {}, '2026'), '2026-01-04');
});
