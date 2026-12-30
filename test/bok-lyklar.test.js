// Bókhaldslyklastýring (02.12.2026): hrein föll í _bok.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const B = require('../netlify/functions/_bok');

test('yfirfaraLykil: gildur lykill hreinsast, sjálfgefið virkur', () => {
  const y = B.yfirfaraLykil({ numer: ' 4330 ', heiti: '  Bifreiðakostnaður   rekstur ', flokkur: 'annar_rekstrarkostnadur', vsk_threp: '24 %', framtalslykill: '' }, new Set());
  assert.deepStrictEqual(y.lykill, { numer: '4330', heiti: 'Bifreiðakostnaður rekstur', flokkur: 'annar_rekstrarkostnadur', vsk_threp: 24, vsk_kodi: null, framtalslykill: null, virkur: true, rod: null, nota: null });
});
test('yfirfaraLykil: númer verður að vera 3–6 tölustafir — aldrei búið til', () => {
  for (const n of ['', 'A100', '12', '1234567', null, '43 30']) assert.ok(B.yfirfaraLykil({ numer: n, heiti: 'x' }).villa, String(n));
});
test('yfirfaraLykil: heiti, flokkur og VSK-þrep', () => {
  assert.match(B.yfirfaraLykil({ numer: '1000', heiti: ' ' }).villa, /Heiti vantar/);
  assert.match(B.yfirfaraLykil({ numer: '1000', heiti: 'Sala', flokkur: 'sala' }).villa, /Óþekktur flokkur/);
  assert.match(B.yfirfaraLykil({ numer: '1000', heiti: 'Sala', vsk_threp: 25.5 }).villa, /VSK-þrep/);
  assert.strictEqual(B.yfirfaraLykil({ numer: '1000', heiti: 'Sala', vsk_threp: 0 }).lykill.vsk_threp, 0);
  assert.strictEqual(B.yfirfaraLykil({ numer: '1000', heiti: 'Sala', vsk_threp: '11' }).lykill.vsk_threp, 11);
});
test('yfirfaraLykil: framtalslykill verður að vera til í skránni', () => {
  const fr = new Set(['1010']);
  assert.strictEqual(B.yfirfaraLykil({ numer: '1000', heiti: 'Sala', framtalslykill: '1010' }, fr).lykill.framtalslykill, '1010');
  assert.match(B.yfirfaraLykil({ numer: '1000', heiti: 'Sala', framtalslykill: '9999' }, fr).villa, /ekki í skránni/);
  assert.strictEqual(B.yfirfaraLykil({ numer: '1000', heiti: 'Sala', framtalslykill: '9999' }, null).lykill.framtalslykill, '9999', 'null = ekki athugað (innflutningur)');
});
test('yfirfaraLykil: virkur=false helst, nóta klippt', () => {
  const y = B.yfirfaraLykil({ numer: '1000', heiti: 'Sala', virkur: false, nota: 'x'.repeat(900), rod: '12' });
  assert.strictEqual(y.lykill.virkur, false); assert.strictEqual(y.lykill.nota.length, 400); assert.strictEqual(y.lykill.rod, 12);
});

test('thattaLista: tab, semíkomma, bil og gæsalappir; hauslína og tómar línur detta út', () => {
  const t = 'Lykill\tHeiti\n1000\tSeldar vörur\n"1100";"Seld þjónusta"\n\n4330  Bifreiðakostnaður\n4460 Ritföng og pappír\n7810;Bankareikningur;veltufjarmunir\n';
  const { lyklar, hafnad } = B.thattaLista(t);
  assert.deepStrictEqual(lyklar, [
    { numer: '1000', heiti: 'Seldar vörur', flokkur: null }, { numer: '1100', heiti: 'Seld þjónusta', flokkur: null },
    { numer: '4330', heiti: 'Bifreiðakostnaður', flokkur: null }, { numer: '4460', heiti: 'Ritföng og pappír', flokkur: null },
    { numer: '7810', heiti: 'Bankareikningur', flokkur: 'veltufjarmunir' }]);
  assert.strictEqual(hafnad.length, 0, 'hauslína án tölustafa er ekki talin höfnun');
  assert.strictEqual(B.thattaLista('rusl lína 12\n').hafnad.length, 1, 'lína með tölustöfum sem þáttast ekki er sýnd');
});
test('thattaLista: tvítekið númer hafnast, fyrsta línan stendur', () => {
  const { lyklar, hafnad } = B.thattaLista('1000;Sala\n1000;Önnur sala\n');
  assert.strictEqual(lyklar.length, 1); assert.strictEqual(lyklar[0].heiti, 'Sala');
  assert.match(hafnad[0].astaeda, /tvítekið/);
});
test('flokkar: hver flokkur einu sinni, bæði rekstur og efnahagur', () => {
  assert.strictEqual(new Set(B.FLOKKAR.map((f) => f.id)).size, B.FLOKKAR.length);
  assert.ok(B.FLOKKAR.some((f) => f.hluti === 'rekstur') && B.FLOKKAR.some((f) => f.hluti === 'efnahagur'));
});

test('yfirfaraLykil: VSK-kóði U/I + tala, annað hafnast', () => {
  assert.strictEqual(B.yfirfaraLykil({ numer: '1200', heiti: 'Sala', vsk_kodi: 'u2' }).lykill.vsk_kodi, 'U2');
  assert.match(B.yfirfaraLykil({ numer: '1200', heiti: 'Sala', vsk_kodi: 'X9' }).villa, /VSK-kóði/);
});
test('thattaLista: aukadálkar úr lyklalista bókhaldskerfis (VSK-kóði, %, skattlykill)', () => {
  const { lyklar, hafnad } = B.thattaLista(['1200\tSala vöru og þjónustu, efra þrep vsk\tRekstur\tU2\t24,00\t1017', '2103\tVörukaup án vsk\tRekstur\t\t\t2120', '3100;Laun;3030'].join('\n'));
  assert.deepStrictEqual(lyklar, [
    { numer: '1200', heiti: 'Sala vöru og þjónustu, efra þrep vsk', flokkur: null, vsk_kodi: 'U2', vsk_threp: 24, framtalslykill: '1017' },
    { numer: '2103', heiti: 'Vörukaup án vsk', flokkur: null, framtalslykill: '2120' },
    { numer: '3100', heiti: 'Laun', flokkur: null, framtalslykill: '3030' }]);
  assert.strictEqual(hafnad.length, 0);
});
