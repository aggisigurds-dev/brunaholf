// Próf fyrir K.beitaHandvirkum í netlify/functions/_krofu-flokkun.js — keyrt með `node --test test/krofu-flokkun-handvirkt-master.test.js`.
// Agnar 18.12.2026: master-yfirlit Tímaveru taldi 14,5 m. ógreitt en Viðskiptavinalistinn 9,4 m. — munurinn var handvirkar merkingar
// Kröfu yfirlits (R-364 merkt greidd, R-314 og R-360 falin). Gervigögn eftir raunverulegum röðum, ekkert fer í lifandi grunn.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../netlify/functions/_krofu-flokkun.js');

const rod = (nr, upphaed, extra) => Object.assign({ nr, upphaed, greitt: false }, extra || {});
const meta = (o) => new Map(Object.entries(o));

test('merkt greitt í Kröfu yfirliti telst greitt (Deluxe R-364: greitt á kt Slökkvitækis, ekki í banka Brunahólfs)', () => {
  const r = K.beitaHandvirkum([rod('364', 1006129)], meta({ 'payday|364': { paid: true, paid_at: '2026-12-11T10:00:00Z' } }));
  assert.equal(r[0].greitt, true);
  assert.equal(r[0].merkt_greitt, '2026-12-11');
  assert.equal(r[0].falid, undefined);
});

test('falið eða „Krafa send“ er utan ógreidds, ekki greitt (R-314, R-360)', () => {
  const r = K.beitaHandvirkum([rod('314', 495018), rod('360', 3500000), rod('500', 1000)],
    meta({ 'payday|314': { hidden: true }, 'payday|360': { hidden: true }, 'payday|500': { done: true } }));
  assert.deepEqual(r.map((x) => [x.greitt, x.falid]), [[false, true], [false, true], [false, true]]);
});

test('greitt vinnur falið; reikningur sem er þegar greiddur í banka er látinn í friði', () => {
  const r = K.beitaHandvirkum([rod('1', 10), rod('2', 20, { greitt: true, banki: '2026-10-30' })],
    meta({ 'payday|1': { paid: true, hidden: true }, 'payday|2': { hidden: true } }));
  assert.equal(r[0].greitt, true);
  assert.equal(r[0].falid, undefined);
  assert.equal(r[1].falid, undefined);
  assert.equal(r[1].banki, '2026-10-30');
});

test('engin merking = óbreytt; tómt meta og vantar-fylki brjóta ekkert', () => {
  const a = [rod('9', 5)];
  assert.deepEqual(K.beitaHandvirkum(a, new Map()), [rod('9', 5)]);
  assert.deepEqual(K.beitaHandvirkum(a, null), [rod('9', 5)]);
  assert.deepEqual(K.beitaHandvirkum(undefined, new Map()), []);
});
