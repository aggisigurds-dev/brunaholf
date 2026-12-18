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
  assert.strictEqual(s.hopur, 'orukkad');
  assert.match(s.txt, /Dekkar ekki — 40 klst vantar á efnislista/);
  assert.strictEqual(s.sub, 'Engin drög til fyrir mánuðinn.');
});

test('staða mánaðar: verk sem Gangverkið segir „þarf athugun" er gult, ekki rautt', () => {
  const s = T.stadaManadar({ klst: 30, rukkad: 0, drog: 0, samreiknad: 0, orukkad: 30, igangi: 0, umfram: 0, athugasemd: null }, 'thar_athugun');
  assert.strictEqual(s.cls, 'igangi');
  assert.strictEqual(s.hopur, 'tvisynt');
  assert.match(s.txt, /^\? Þarf athugun — 30 klst ekki á efnislista/);
});

test('staða mánaðar: órukkaðir tímar innan vikmarka (verkið „allt rukkað") eru tvísýnir, ekki rauðir', () => {
  const c = { klst: 50, rukkad: 49.3, drog: 0, samreiknad: 0, orukkad: 0.7, igangi: 0, umfram: 0, athugasemd: null };
  for (const u of ['allt_rukkad', 'i_drogum', 'igangi']) {
    const s = T.stadaManadar(c, u);
    assert.strictEqual(s.cls, 'igangi', u);
    assert.strictEqual(s.hopur, 'tvisynt', u);
    assert.match(s.txt, /^\? Tvísýnt — 0,7 klst ekki á efnislista, en innan vikmarka verksins/);
  }
  assert.strictEqual(T.stadaManadar(c, 'orukkad').hopur, 'orukkad');
});

test('staða mánaðar: í gangi er ekki „dekkar ekki"', () => {
  const s = T.stadaManadar({ klst: 12.5, rukkad: 0, drog: 0, samreiknad: 0, orukkad: 0, igangi: 12.5, umfram: 0, athugasemd: null });
  assert.strictEqual(s.cls, 'igangi');
  assert.strictEqual(s.hopur, 'igangi');
  assert.match(s.txt, /Í gangi — 12,5 klst/);
});

test('staða mánaðar: dekkar, með sundurliðun og umfram', () => {
  const s = T.stadaManadar({ klst: 60, rukkad: 50, drog: 0, samreiknad: 10, orukkad: 0, igangi: 0, umfram: 2.5, athugasemd: null });
  assert.strictEqual(s.cls, 'ok');
  assert.strictEqual(s.hopur, 'ok');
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

// „Gleymt að rukka?" á reglu Gangverksins — hver liður í EINUM hópi; tvísýnt og í gangi aldrei með órukkuðu.
const cell = (o) => Object.assign({ klst: 0, rukkad: 0, drog: 0, samreiknad: 0, orukkad: 0, igangi: 0, umfram: 0, athugasemd: null }, o);
const OR = { verk: [
  { verk: 'Verk A', flokkur: 'timavinna', taxti: 10000, urskurdur: 'orukkad', klst: 30, rukkad: 10, drog: 0, samreiknad: 0, orukkad: 20, igangi: 0,
    virdi: { hlutfall: 0.33 }, manudir: { '2026-05': cell({ klst: 10, rukkad: 10 }), '2026-06': cell({ klst: 20, orukkad: 20, athugasemd: 'Engin drög.' }) } },
  { verk: 'Verk B', flokkur: 'timavinna', taxti: 10000, urskurdur: 'thar_athugun', klst: 40, rukkad: 0, drog: 0, samreiknad: 0, orukkad: 40, igangi: 0,
    virdi: { hlutfall: 1.5 }, manudir: { '2026-02': cell({ klst: 40, orukkad: 40 }) } },
  { verk: 'Verk C', flokkur: 'timavinna', taxti: 10000, urskurdur: 'allt_rukkad', klst: 100, rukkad: 90, drog: 0, samreiknad: 9.5, orukkad: 0.5, igangi: 0,
    virdi: { hlutfall: 1 }, manudir: { '2026-08': cell({ klst: 90, rukkad: 90 }), '2026-09': cell({ klst: 9.5, samreiknad: 9.5 }), '2026-10': cell({ klst: 0.5, orukkad: 0.5 }) } },
  { verk: 'Verk D', flokkur: 'utan_verdskrar', taxti: 9000, urskurdur: 'igangi', klst: 8, rukkad: 0, drog: 0, samreiknad: 0, orukkad: 0, igangi: 8,
    virdi: { hlutfall: 0 }, manudir: { '2026-12': cell({ klst: 8, igangi: 8 }) } },
] };
const gamlaG = [
  { ws: 'Verk C', m: '2026-09', h: 9.5, kr: 95000, seinna: null, utan: false, hvad: 'drög sleppt (skipped)' },   // gamla reglan flaggar, Gangverkið: samreiknað
  { ws: 'Verk A', m: '2026-06', h: 20, kr: 200000, seinna: null, utan: false, hvad: 'engin drög gerð' },        // sami lykill og Gangverkið — ekki tvítalið
];
const gamlaC = [{ ws: 'Verk C', tv: 100, rk: 90, dr: 0, vantar: 9.5, utan: false }, { ws: 'Verk D', tv: 8, rk: 0, dr: 0, vantar: 8, utan: true }];

test('Gleymt að rukka: órukkað, tvísýnt og í gangi í sínum hópi, sami lykill og áður', () => {
  const L = J(T.flokkaGleymt(OR, gamlaG, gamlaC, 2026));
  const g = (h) => L.filter((x) => x.tegund === 'g' && x.hopur === h).map((x) => x.ws + ' ' + x.m);
  assert.deepStrictEqual(g('orukkad'), ['Verk A 2026-06']);
  assert.deepStrictEqual(g('tvisynt').sort(), ['Verk B 2026-02', 'Verk C 2026-09', 'Verk C 2026-10']);
  assert.deepStrictEqual(g('igangi'), ['Verk D 2026-12']);
  const a = L.find((x) => x.lykill === '2026|g|Verk A|2026-06');
  assert.strictEqual(a.kr, 200000);
  assert.strictEqual(a.klst, 20);
  assert.strictEqual(L.filter((x) => x.lykill === '2026|g|Verk A|2026-06').length, 1);
  assert.strictEqual(L.find((x) => x.lykill === '2026|g|Verk D|2026-12').kr, 72000);
});

test('Gleymt að rukka: gamla reglan ein og sér verður tvísýn með úrskurði Gangverksins', () => {
  const L = J(T.flokkaGleymt(OR, gamlaG, gamlaC, 2026));
  const c9 = L.find((x) => x.lykill === '2026|g|Verk C|2026-09');
  assert.strictEqual(c9.hopur, 'tvisynt');
  assert.strictEqual(c9.gamla, true);
  assert.match(c9.hvad, /^Gamla reglan: drög mánaðarins sleppt — Gangverkið: Dekkar — samreiknað 9,5 klst/);
  // ársheildin: Gangverkið á c-lið Verks C (0,5 klst innan vikmarka) — gamla c-liðurinn tvítelst ekki
  const cC = L.filter((x) => x.lykill === '2026|c|Verk C');
  assert.strictEqual(cC.length, 1);
  assert.strictEqual(cC[0].hopur, 'tvisynt');
  assert.strictEqual(L.find((x) => x.lykill === '2026|c|Verk A').hopur, 'orukkad');
  assert.strictEqual(L.find((x) => x.lykill === '2026|c|Verk B').hopur, 'tvisynt');
  // verk sem er í gangi skv. Gangverkinu fer í „Í gangi", ekki í Tvísýnt, þótt gamla ársheildin flaggi það
  assert.strictEqual(L.find((x) => x.lykill === '2026|c|Verk D').hopur, 'igangi');
});

test('Gleymt að rukka: verk sem Gangverkið þekkir ekki fellur samt í tvísýnt, aldrei í órukkað', () => {
  const L = J(T.flokkaGleymt(OR, [{ ws: 'Óþekkt verk', m: '2026-03', h: 5, kr: 50000, hvad: 'engin drög gerð' }], [], 2026));
  const x = L.find((i) => i.ws === 'Óþekkt verk');
  assert.strictEqual(x.hopur, 'tvisynt');
  assert.match(x.hvad, /ekki í Gangverkinu$/);
  assert.deepStrictEqual(J(T.flokkaGleymt(null, [], [], 2026)), []);
});
