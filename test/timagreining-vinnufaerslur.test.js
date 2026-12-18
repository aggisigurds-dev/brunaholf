// Tímagreining → „Vinnufærslur" (18.12.2026): færslur hópaðar mánuður → dagur, og orðalag stöðu mánaðar úr Gangverkinu.
// Hrein föll úr js/timagreining.js (window.BhTimagreining._). Gögnin eru tilbúin (engin raunveruleg nöfn).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'timagreining.js'), 'utf8');
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(src, ctx);
const T = ctx.window.BhTimagreining._;
const J = (x) => JSON.parse(JSON.stringify(x));   // fylki úr vm-samhengi hafa annað prototype

const rows = [
  { date: '2026-12-17', employee: 'Starfsmaður A', verk: 'Prufuverk 1', hours: 8, inn: '08:00', ut: '16:00' },
  { date: '2026-12-17', employee: 'Starfsmaður B', verk: 'Prufuverk 1', hours: 7.5, inn: '07:30', ut: '15:00' },
  { date: '2026-12-16', employee: 'Starfsmaður A', verk: 'Prufuverk 2', hours: 14, inn: '06:00', ut: '20:00' },
  { date: '2026-11-03', employee: 'Starfsmaður B', verk: 'Prufuverk 1', hours: 4, inn: '09:00', ut: '13:00' },
  { date: 'ónýt', employee: 'X', verk: 'Y', hours: 3 },
];
const opnar = [{ date: '2026-12-17', employee: 'Starfsmaður C', verk: 'Prufuverk 2', inn: '10:15', ut: '', hours: 0 }];

test('hópar færslur í mánuði og daga, nýjast efst', () => {
  const H = T.hopaFaerslur(rows, opnar);
  assert.deepStrictEqual(J(H.map((m) => m.manudur)), ['2026-12', '2026-11']);
  const des = H[0];
  assert.strictEqual(des.klst, 29.5);
  assert.strictEqual(des.n, 3);
  assert.strictEqual(des.opnar, 1);
  assert.strictEqual(des.starfsmenn, 2);
  assert.deepStrictEqual(J(des.dagar.map((d) => d.dagur)), ['2026-12-17', '2026-12-16']);
});

test('opin færsla („í gangi") sést á deginum en telst ekki í klst', () => {
  const d17 = T.hopaFaerslur(rows, opnar)[0].dagar[0];
  assert.strictEqual(d17.klst, 15.5);
  assert.strictEqual(d17.n, 2);
  assert.strictEqual(d17.opnar, 1);
  assert.strictEqual(d17.faerslur.length, 3);
  assert.ok(d17.faerslur.some((x) => x.opin && x.employee === 'Starfsmaður C'));
  // raðað eftir innstimplun
  assert.deepStrictEqual(J(d17.faerslur.map((x) => x.inn)), ['07:30', '08:00', '10:15']);
});

test('dagur yfir 13 klst á mann er merktur frávik', () => {
  const d16 = T.hopaFaerslur(rows, []).find((m) => m.manudur === '2026-12').dagar[1];
  assert.deepStrictEqual(J(d16.fravik), [{ starfsmadur: 'Starfsmaður A', klst: 14 }]);
});

test('staða mánaðar: dekkar ekki þegar Gangverkið segir órukkað', () => {
  const s = T.stadaManadar({ klst: 40, rukkad: 0, drog: 0, samreiknad: 0, orukkad: 40, igangi: 0, umfram: 0, athugasemd: 'Engin drög til fyrir mánuðinn.' });
  assert.strictEqual(s.cls, 'vantar');
  assert.match(s.txt, /Dekkar ekki — 40 klst vantar á efnislista/);
  assert.strictEqual(s.sub, 'Engin drög til fyrir mánuðinn.');
});

test('staða mánaðar: verk sem Gangverkið segir „þarf athugun" er gult, ekki rautt', () => {
  const s = T.stadaManadar({ klst: 30, rukkad: 0, drog: 0, samreiknad: 0, orukkad: 30, igangi: 0, umfram: 0, athugasemd: null }, 'thar_athugun');
  assert.strictEqual(s.cls, 'igangi');
  assert.match(s.txt, /^\? Þarf athugun — 30 klst ekki á efnislista/);
});

test('staða mánaðar: í gangi er ekki „dekkar ekki"', () => {
  const s = T.stadaManadar({ klst: 12.5, rukkad: 0, drog: 0, samreiknad: 0, orukkad: 0, igangi: 12.5, umfram: 0, athugasemd: null });
  assert.strictEqual(s.cls, 'igangi');
  assert.match(s.txt, /Í gangi — 12,5 klst/);
});

test('staða mánaðar: dekkar, með sundurliðun og umfram', () => {
  const s = T.stadaManadar({ klst: 60, rukkad: 50, drog: 0, samreiknad: 10, orukkad: 0, igangi: 0, umfram: 2.5, athugasemd: null });
  assert.strictEqual(s.cls, 'ok');
  assert.strictEqual(s.txt, '✓ Dekkar — rukkað 50 klst · samreiknað 10 klst · 2,5 klst umfram');
  assert.strictEqual(T.stadaManadar({ klst: 8, rukkad: 0, drog: 8, samreiknad: 0, orukkad: 0, igangi: 0, umfram: 0 }).txt, '✓ Dekkar — á efnislista, ósent 8 klst');
  assert.strictEqual(T.stadaManadar(null), null);
});

test('heiti mánaða, daga og klukka', () => {
  assert.strictEqual(T.manNafn('2026-12'), 'Desember 2026');
  assert.strictEqual(T.dagTxt('2026-12-17'), 'fim. 17.12.');
  assert.strictEqual(T.hm('2026-12-17T08:05:00.000000Z'), '08:05');
  assert.strictEqual(T.hm(null), '');
});
