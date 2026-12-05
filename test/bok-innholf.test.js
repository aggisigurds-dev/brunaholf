// Innhólf bókhaldsins (05.12.2026). Gögnin hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const I = require('../netlify/functions/_bok-innholf');

const haus = 'Tegund greiðslu,Dagsetning,Tími,Heiti samnings,Greiðslumáti,Nafn posa,Auðkenni tækis,Staða,Upphæð';
const buf = (t) => Buffer.from(t, 'utf8');

test('posaskrá þekkist á hausnum, líka límd sem .csv; annar samningur verður „annað“ með skýringu', () => {
  const y = I.greina('x.csv', buf('﻿' + haus + '\nPAYMENT,2026-06-01,10:00:00,Prufu Slökkvitæki ehf,TERMINAL,Posi,abc,SAMÞYKKT,500'));
  assert.strictEqual(y.tegund, 'teya');
  assert.match(y.lysing, /1 færslur, 01\.06 – 01\.06/);
  const n = I.greina('x.csv', buf(haus + '\nPAYMENT,2026-06-01,10:00:00,Annað ehf,TERMINAL,Posi,abc,SAMÞYKKT,500'));
  assert.strictEqual(n.tegund, 'annad'); assert.match(n.lysing, /samningi/);
});

test('PDF og myndir bíða lesturs; óþekkt og brotin skrá fellur aldrei', () => {
  assert.strictEqual(I.greina('reikningur.PDF', buf('%PDF')).tegund, 'skjal');
  assert.strictEqual(I.greina('mynd.jpeg', buf('x')).tegund, 'skjal');
  assert.strictEqual(I.greina('limdur-texti.txt', buf('bara texti')).tegund, 'annad');
  assert.strictEqual(I.greina('brotin.xlsx', Buffer.from([1, 2, 3])).tegund, 'annad');
  assert.strictEqual(I.greina('ekkert', buf('x')).tegund, 'annad');
  assert.strictEqual(I.ending('A.b.XLSX'), 'xlsx');
});

test('tekjusamantektin: unnið Slökkvitækja er í samtals.kr, Brunahólfs er tala; ómælt verður aldrei 0', () => {
  const { stytta } = require('../netlify/functions/bok-tekjur');
  assert.strictEqual(stytta({ ar_til_dags: 10, unnid: { manudur_til_dags: { samtals: { kr: 7 } } } }).unnid_nuna, 7);
  assert.strictEqual(stytta({ unnid: { manudur_til_dags: 5 } }).unnid_nuna, 5);
  const t = stytta({ ar_til_dags: null, unnid: { omaelt: 'x' } });
  assert.deepStrictEqual([t.ar, t.unnid_nuna, t.unnid_fyrri], [null, null, null]);
});
