const test = require('node:test');
const assert = require('node:assert');
const { olesnir, redderStada } = require('../netlify/functions/_redderstada');

const NU = Date.parse('2026-12-31T12:00:00Z');
const statusFor = (a) => (a == null ? 'unknown' : a <= 1 ? 'fresh' : a <= 7 ? 'aging' : 'stale');
const postur = (nr, d) => ({ subject: 'Sölureikningur ' + nr, received_at: d });
const grunnur = { aldurLesara: 0, aldurReiknings: 16, statusFor, nu: NU };

test('allir reikningar inni (núll fremst í grunninum): grænt þótt síðasti reikningur sé 16 daga gamall', () => {
  const r = redderStada({ ...grunnur, postar: [postur('900001', '2026-12-15T12:00:00Z')], reikningar: [{ invoice_nr: '0900001' }] });
  assert.deepStrictEqual(r, { status: 'fresh', olesnir: [] });
});
test('ólesinn reikningur í pósti: rautt og númerið nefnt', () => {
  const r = redderStada({ ...grunnur, postar: [postur('900002', '2026-12-28T12:00:00Z')], reikningar: [{ invoice_nr: '0900001' }] });
  assert.deepStrictEqual(r, { status: 'stale', olesnir: ['900002'] });
});
test('reikningur yngri en 36 klst telst ekki ólesinn', () => {
  assert.deepStrictEqual(olesnir([postur('900003', '2026-12-31T08:00:00Z')], [], NU), []);
});
test('lesarinn stopp: aldur síðustu keyrslu ræður', () => {
  assert.strictEqual(redderStada({ ...grunnur, aldurLesara: 9, postar: [], reikningar: [] }).status, 'stale');
});
test('lestur brást: gamla reglan ræður, ekki grænt', () => {
  assert.deepStrictEqual(redderStada({ ...grunnur, postar: null, reikningar: [] }), { status: 'stale', olesnir: null });
});
