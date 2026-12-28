// Hvaða skjöl „Senda í bókun" býður og hakar (js/bokun-skjol.js) og hvenær speglaður Payday-reikningur er endurnýjaður.
// Gervigögn eingöngu. Run: node --test test/bokun-skjol.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { velja, vidhengiNafn } = require('../js/bokun-skjol');
const { _endurnyjanir } = require('../netlify/functions/payday-reikningur-spegla-background');

let n = 0;
const skjal = (doc_type, added_at, extra = {}) => Object.assign(
  { doc_type, added_at, drive_file_id: 'sb:prof/' + (++n), title: 'Verk A - Efnislisti - Nóvember 2026.pdf' }, extra);
const hakad = (ut) => ut.skjol.filter((d) => d._hakad).map((d) => d.drive_file_id);

test('Payday-reikningurinn er aldrei viðhengi heldur viðvörun', () => {
  const efn = skjal('efnislisti_timabok_pdf', '2026-12-05T10:00:00Z');
  const r = skjal('payday_reikningur', '2026-12-07T10:00:00Z', { title: 'Payday reikningur R-900' });
  const ut = velja([r, efn]);
  assert.deepEqual(ut.skjol.map((d) => d.drive_file_id), [efn.drive_file_id]);
  assert.deepEqual(ut.reikningar, [r]);
});

test('aðeins ein útgáfa Efnislistans er hökuð: sú nýjasta, hinar standa óhakaðar', () => {
  const gamall = skjal('efnislisti_pdf', '2026-10-01T10:00:00Z');
  const nyr = skjal('efnislisti_timabok_pdf', '2026-10-02T10:00:00Z');
  const ut = velja([gamall, nyr]);
  assert.deepEqual(hakad(ut), [nyr.drive_file_id]);
  assert.equal(ut.skjol.find((d) => d.drive_file_id === gamall.drive_file_id)._ath, 'eldri útgáfa');
});

test('aðalskjalið ræður þótt nýrri útgáfa sé til', () => {
  const adal = skjal('efnislisti_timabok_pdf', '2026-10-01T10:00:00Z', { is_primary: true });
  const nyr = skjal('efnislisti_pdf', '2026-10-02T10:00:00Z');
  const ut = velja([nyr, adal]);
  assert.deepEqual(hakad(ut), [adal.drive_file_id]);
  assert.equal(ut.skjol[0].drive_file_id, adal.drive_file_id);
});

test('tímaskýrslan fer ekki tvisvar: óhökuð þegar samsetta skjalið er nýrra, hökuð annars', () => {
  const tima = skjal('timabok_pdf', '2026-11-01T10:00:00Z', { title: 'Verk A - Tímaskýrsla - Nóvember 2026.pdf' });
  const samsett = skjal('efnislisti_timabok_pdf', '2026-11-02T10:00:00Z');
  assert.deepEqual(hakad(velja([tima, samsett])), [samsett.drive_file_id]);
  const eldriSamsett = skjal('efnislisti_timabok_pdf', '2026-10-31T10:00:00Z');
  assert.equal(hakad(velja([tima, eldriSamsett])).length, 2);
  const stakur = skjal('efnislisti_pdf', '2026-11-03T10:00:00Z');
  assert.equal(hakad(velja([tima, stakur])).length, 2);
});

test('nákvæm tvítök felld út; aðalskjals-merkta eintakið lifir', () => {
  const a = skjal('efnislisti_timabok_pdf', '2026-11-01T10:00:00Z', { is_primary: true });
  const b = skjal('efnislisti_timabok_pdf', '2026-11-02T10:00:00Z');
  assert.deepEqual(velja([a, b]).skjol.map((d) => d.drive_file_id), [a.drive_file_id]);
});

test('sama upphlaðna skjalið og aðalskjalið er ekki hakað; annað viðhengi er hakað', () => {
  const adal = skjal('vidhengi', '2026-09-04T10:00:00Z', { title: 'Uppgjör ágúst (1).pdf', is_primary: true });
  const sama = skjal('efnislisti', '2026-09-03T10:00:00Z', { title: 'Uppgjör ágúst.pdf' });
  const annad = skjal('vidhengi', '2026-09-03T10:00:00Z', { title: 'mynd (2).jpg' });
  const annad2 = skjal('vidhengi', '2026-09-02T10:00:00Z', { title: 'mynd (1).jpg' });
  assert.deepEqual(hakad(velja([sama, annad, annad2, adal])), [adal.drive_file_id, annad.drive_file_id, annad2.drive_file_id]);
});

test('skrá merkt sem reikningur er óhökuð; innri skjöl og skjöl án skráar sjást ekki', () => {
  const inv = skjal('invoice', '2026-07-04T10:00:00Z', { title: 'skra.xlsx' });
  const innra = skjal('innra', '2026-07-04T10:00:00Z');
  const tom = skjal('efnislisti', '2026-07-04T10:00:00Z', { drive_file_id: '' });
  const ut = velja([inv, innra, tom]);
  assert.deepEqual(ut.skjol.map((d) => d.drive_file_id), [inv.drive_file_id]);
  assert.equal(ut.skjol[0]._hakad, false);
});

test('viðhengi heldur réttri endingu', () => {
  assert.equal(vidhengiNafn({ title: 'Efnislisti verk.xlsx' }), 'Efnislisti verk.xlsx');
  assert.equal(vidhengiNafn({ title: 'Efnislisti verk.PDF' }), 'Efnislisti verk.pdf');
  assert.equal(vidhengiNafn({ title: 'Verk 01.02', storage_path: 'a/b/c.png' }), 'Verk 01.02.png');
  assert.equal(vidhengiNafn({ title: '', doc_type: 'timabok_pdf' }), 'Tímaskýrsla.pdf');
});

const reikn = (id, tilvisun, status, upph, kt = '0000000001') => ({
  id, tilvisun: String(tilvisun), status, upphaed_total: upph, kt_greidanda: kt, customer_name: 'Greiðandi ' + kt, gjalddagi: '2026-10-31', source: 'payday',
});
const spegl = (r) => [{ worksite_name: 'Verk A', work_month: '2026-10', title: 'Payday reikningur R-' + r }];

test('ógiltur speglaður reikningur fær endurgerða reikninginn (næsta númer á eftir kreditreikningi)', () => {
  const inv = [reikn(1, 10, 'CANCELLED', 1000), reikn(2, 14, 'CREDIT', -1000), reikn(3, 15, 'PAID', 700)];
  assert.deepEqual([..._endurnyjanir({ spegladir: spegl(10), invoices: inv, verk: new Map() })], [['Verk A|2026-10', '15']]);
});

test('ekkert giskað: gildur reikningur, vantar kredit, önnur kt eða of ólík upphæð', () => {
  const run = (rows, ref = 10) => _endurnyjanir({ spegladir: spegl(ref), invoices: rows, verk: new Map() }).size;
  assert.equal(run([reikn(1, 10, 'SENT', 1000)]), 0);
  assert.equal(run([reikn(1, 10, 'CANCELLED', 1000), reikn(3, 15, 'PAID', 700)]), 0);
  assert.equal(run([reikn(1, 10, 'CANCELLED', 1000), reikn(2, 14, 'CREDIT', -1000), reikn(3, 15, 'PAID', 700, '0000000002')]), 0);
  assert.equal(run([reikn(1, 10, 'CANCELLED', 1000), reikn(2, 14, 'CREDIT', -1000), reikn(3, 15, 'PAID', 100)]), 0);
});

test('pörunin sem gildir núna ræður yfir ógiltum spegli', () => {
  const inv = [reikn(1, 10, 'CANCELLED', 1000), reikn(2, 20, 'SENT', 1000)];
  const verk = new Map([['Verk A|2026-10', { tilvisun: '20' }]]);
  assert.deepEqual([..._endurnyjanir({ spegladir: spegl(10), invoices: inv, verk })], [['Verk A|2026-10', '20']]);
});

test('index.html hleður reglunum og glugginn notar þær', () => {
  const html = require('../tools/kljufa-hub.cjs').hubTexti();   // allur kóði hubbsins, líka hub/
  assert.match(html, /<script src="\/js\/bokun-skjol\.js\?v=/);
  assert.match(html, /window\.bhBokunSkjol\.velja\(/);
  assert.match(html, /window\.bhBokunSkjol\.vidhengiNafn\(/);
});
