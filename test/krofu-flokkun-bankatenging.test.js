// Bankatenging Kröfu yfirlits við bankafærslur Bókhalds (05.12.2026). Gervigögn (tilbúnar kt og upphæðir) eftir mynstri mældra tilvika.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../netlify/functions/_krofu-flokkun.js');

const bok = (id, kt, upphaed, dagur, extra) => Object.assign({ id, motadili_kt: kt, upphaed, bokunardagur: dagur, motadili: 'Greiðandi ' + id }, extra || {});

test('nákvæm upphæð frá öðrum greiðanda (greitt á ranga kt.) tengist og er merkt annar_greidandi', () => {
  const inn = K.bankaInnborganir([bok(1157, '2222222229', 1013457, '2026-10-28', { motadili: 'Systurfélag ehf.', skyring_greidslu: 'Reikningur greiddur á ranga kt.' })], []);
  const t = K.bankaTenging({ greidd: [], ogreidd: [{ lykill: 'payday|1', kt: '3333333339', amount: 1013457, gjalddagi: '2026-09-07' }], innborganir: inn });
  const b = t.ogreidd.get('payday|1');
  assert.ok(b, 'tengist');
  assert.equal(b.annar_greidandi, true);
  assert.equal(b.date, '2026-10-28');
  assert.match(b.text, /ranga kt/);
});

test('sama kt: kröfugjöld ofan á upphæð tengjast', () => {
  const inn = K.bankaInnborganir([bok(841, '3333333339', 2913995, '2026-12-01')], []);
  const t = K.bankaTenging({ greidd: [], ogreidd: [{ lykill: 'ra', kt: '3333333339', amount: 2913000, gjalddagi: '2026-11-30' }], innborganir: inn });
  assert.equal(t.ogreidd.get('ra').amount, 2913995);
  assert.equal(t.ogreidd.get('ra').annar_greidandi, undefined);
});

test('greiddur reikningur tekur sína innborgun fyrst — ógreiddur reikningur næsta mánaðar grípur hana ekki', () => {
  const inn = K.bankaInnborganir([bok(1, '4444444449', 412345, '2026-11-20')], []);
  const t = K.bankaTenging({
    greidd: [{ lykill: 'rb', kt: '4444444449', amount: 412345, greidsla_date: '2026-11-20' }],
    ogreidd: [{ lykill: 'rc', kt: '4444444449', amount: 414362, gjalddagi: '2026-12-01' }],
    innborganir: inn,
  });
  assert.ok(t.greidd.has('rb'));
  assert.equal(t.ogreidd.has('rc'), false);
});

test('greiddur reikningur: bankadagur meira en 10 d frá greiðsludegi tengist ekki', () => {
  const inn = K.bankaInnborganir([bok(1, '111', 500000, '2026-10-01')], []);
  const t = K.bankaTenging({ greidd: [{ lykill: 'a', kt: '111', amount: 500000, greidsla_date: '2026-11-01' }], ogreidd: [], innborganir: inn });
  assert.equal(t.greidd.has('a'), false);
});

test('annar greiðandi: slétt þúsund tengist aldrei (of algeng upphæð)', () => {
  const inn = K.bankaInnborganir([bok(1, '999', 1000000, '2026-11-30')], []);
  const t = K.bankaTenging({ greidd: [], ogreidd: [{ lykill: 'x', kt: '123', amount: 1000000, gjalddagi: '2026-11-25' }], innborganir: inn });
  assert.equal(t.ogreidd.has('x'), false);
});

test('annar greiðandi: ein innborgun, tveir reikningar á sömu upphæð → hvorugur tengist', () => {
  const inn = K.bankaInnborganir([bok(1, '999', 123457, '2026-11-30')], []);
  const t = K.bankaTenging({ greidd: [], ogreidd: [
    { lykill: 'x', kt: '123', amount: 123457, gjalddagi: '2026-11-25' },
    { lykill: 'y', kt: '456', amount: 123457, gjalddagi: '2026-11-25' },
  ], innborganir: inn });
  assert.equal(t.ogreidd.size, 0);
});

test('sama kt: greiðsla meira en 15 d fyrir gjalddaga tengist ekki', () => {
  const inn = K.bankaInnborganir([bok(1, '111', 414362, '2026-11-05')], []);
  const t = K.bankaTenging({ greidd: [], ogreidd: [{ lykill: 'r', kt: '111', amount: 414362, gjalddagi: '2026-12-01' }], innborganir: inn });
  assert.equal(t.ogreidd.has('r'), false);
});

test('gamla bank_transactions gildir aðeins fyrir dagsetningar á undan Bókhaldi; útgreiðslur sleppa', () => {
  const inn = K.bankaInnborganir(
    [bok(1, '111', 100, '2026-01-02'), bok(2, '111', -50, '2026-02-01')],
    [{ kt_counterparty: '111', amount: 200, trans_date: '2025-12-30' }, { kt_counterparty: '111', amount: 300, trans_date: '2026-03-01' }],
  );
  assert.deepEqual(inn.map((b) => b.amount).sort((a, b) => a - b), [100, 200]);
});

test('hver innborgun aðeins einu sinni — nákvæmasta parið vinnur', () => {
  const inn = K.bankaInnborganir([bok(1, '111', 2234567, '2026-06-10')], []);
  const t = K.bankaTenging({ greidd: [], ogreidd: [
    { lykill: 'rd', kt: '111', amount: 2133282, gjalddagi: '2026-06-01' },
    { lykill: 're', kt: '111', amount: 2234567, gjalddagi: '2026-06-01' },
  ], innborganir: inn });
  assert.equal(t.ogreidd.has('re'), true);
  assert.equal(t.ogreidd.has('rd'), false);
});

test('handmerkt greitt (án Payday-greiðsludags) heldur sinni innborgun — ógreiddur reikningur næsta mánaðar fær ekki ✓', () => {
  const inn = K.bankaInnborganir([bok(1, '555', 500000, '2026-11-02')], []);
  const t = K.bankaTenging({
    greidd: [],
    fratekid: [{ lykill: 'okt', kt: '555', amount: 500000, gjalddagi: '2026-11-01' }],
    ogreidd: [{ lykill: 'nov', kt: '555', amount: 501200, gjalddagi: '2026-11-15' }],
    innborganir: inn,
  });
  assert.ok(t.fratekid.has('okt'));
  assert.equal(t.ogreidd.has('nov'), false);
});

test('frátekt nær ekki lengra en 180 d frá gjalddaga — gamall handmerktur reikningur étur ekki nýja innborgun', () => {
  const inn = K.bankaInnborganir([bok(1, '555', 500000, '2026-11-20')], []);
  const t = K.bankaTenging({
    greidd: [],
    fratekid: [{ lykill: 'gamall', kt: '555', amount: 500000, gjalddagi: '2026-01-01' }],
    ogreidd: [{ lykill: 'nov', kt: '555', amount: 500000, gjalddagi: '2026-11-15' }],
    innborganir: inn,
  });
  assert.equal(t.fratekid.has('gamall'), false);
  assert.ok(t.ogreidd.has('nov'));
});

// ── Samanlagðar greiðslur (16.12.2026) ────────────────────────────────────────────────────────────
const tveir = [
  { lykill: 'a', kt: '111', amount: 4111111, gjalddagi: '2026-04-10' },
  { lykill: 'b', kt: '111', amount: 1222222, gjalddagi: '2026-04-12' },
];

test('ein millifærsla fyrir tvo reikninga sama greiðanda tengir báða og merkir hana samanlagða', () => {
  const inn = K.bankaInnborganir([bok(1, '111', 5333333, '2026-04-17')], []);
  const t = K.bankaTenging({ greidd: [], ogreidd: tveir, innborganir: inn });
  assert.deepEqual([t.ogreidd.get('a').samanlogd, t.ogreidd.get('b').amount], [2, 5333333]);
});
test('greiddir reikningar sem voru greiddir í einni færslu fá ✓ báðir', () => {
  const inn = K.bankaInnborganir([bok(1, '111', 5333333, '2026-04-17')], []);
  const t = K.bankaTenging({ greidd: tveir.map((r) => ({ ...r, greidsla_date: '2026-04-17' })), ogreidd: [], innborganir: inn });
  assert.equal(t.greidd.size, 2);
});
test('samanlagt tengist EKKI: skakkar um meira en 1 kr, annar greiðandi, of snemmt eða tvær samsetningar mögulegar', () => {
  const reyna = (upph, kt, dagur, radir = tveir) =>
    K.bankaTenging({ greidd: [], ogreidd: radir, innborganir: K.bankaInnborganir([bok(1, kt, upph, dagur)], []) }).ogreidd.size;
  assert.equal(reyna(5333335, '111', '2026-04-17'), 0);
  assert.equal(reyna(5333333, '222', '2026-04-17'), 0);
  assert.equal(reyna(5333333, '111', '2026-03-01'), 0);
  const eins = [1, 2, 3].map((i) => ({ lykill: 'm' + i, kt: '111', amount: 100001, gjalddagi: '2026-04-10' }));
  assert.equal(reyna(200002, '111', '2026-04-17', eins), 0);
});
test('ein færsla sem passar við einn reikning gengur fyrir samlagningu og er aðeins notuð einu sinni', () => {
  const radir = [{ lykill: 'x', kt: '111', amount: 300000, gjalddagi: '2026-04-10' }, { lykill: 'y', kt: '111', amount: 100000, gjalddagi: '2026-04-10' },
    { lykill: 'z', kt: '111', amount: 200000, gjalddagi: '2026-04-10' }];
  const t = K.bankaTenging({ greidd: [], ogreidd: radir, innborganir: K.bankaInnborganir([bok(1, '111', 300000, '2026-04-17')], []) });
  assert.deepEqual([...t.ogreidd.keys()], ['x']);
});
