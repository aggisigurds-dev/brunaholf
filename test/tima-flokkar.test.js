// Ein flokkun Tímaveru-tíma (js/tima-flokkar.js, 13.12.2026): reglurnar mældar án netkalla.
const test = require('node:test');
const assert = require('node:assert');
const TF = require('../js/tima-flokkar.js');

const GOMUL = (v, known) => (/landss?p[ií]tal|veikind|heklu\s*reit|dalvegur/i.test(v) ? 'fastur' : (known.has(v) ? 'timavinna' : 'innra'));

test('raunveruleg verkheiti lenda í réttum flokki', () => {
  const known = new Set(['Verk A']);
  const vaent = {
    'Landsspitalinn': 'fastur', 'Heklu reitur': 'fastur', 'Dalvegur 30': 'fastur', 'Dalvegur 26': 'fastur', 'Dalvegur 18': 'fastur',
    '!!! Brunahólf Veikindi / Sick Leave': 'veikindi', '!!! Brunahólf Veikindi Barns / Sick Leave because of child': 'veikindi',
    'Brunahólf almennt': 'yfirbygging', 'Brunahólf work at home': 'yfirbygging', 'Slökkvitæki ehf': 'slokkvitaeki',
    'Verk A': 'timavinna', 'Óþekkt verk': 'utan_verdskrar', '': 'utan_verdskrar',
  };
  for (const [v, f] of Object.entries(vaent)) assert.strictEqual(TF.flokka(v, { known }), f, v);
  assert.strictEqual(TF.flokka(null, {}), 'utan_verdskrar');
  assert.strictEqual(TF.flokka('Verk A', { known: ['Verk A'] }), 'timavinna', 'known má vera fylki');
});

test('alias: Tímaveru-heiti parast við verðskrárheiti', () => {
  assert.strictEqual(TF.flokka('Fjörður', { aliasMap: { 'Fjörður': 'Fjarðagata' }, known: new Set(['Fjarðagata']) }), 'timavinna');
});

test('eldriTegund: sama og gamla regla Master-yfirlitsins, nema verk utan verðskrár teljast nú tímavinna', () => {
  const known = new Set(['Verk A']);
  const heiti = ['Landsspitalinn', 'Heklu reitur', 'Dalvegur 30', '!!! Brunahólf Veikindi / Sick Leave', 'Brunahólf almennt',
    'Brunahólf work at home', 'Slökkvitæki ehf', 'Verk A', 'Óþekkt verk'];
  for (const v of heiti) {
    const nytt = TF.eldriTegund(TF.flokka(v, { known }));
    const gamalt = GOMUL(v, known);
    if (v === 'Óþekkt verk') { assert.strictEqual(gamalt, 'innra'); assert.strictEqual(nytt, 'timavinna'); }
    else assert.strictEqual(nytt, gamalt, v);
  }
});

test('samantekt: flokkar, reikningshæft hlutfall, veikindadagar og mánuðir', () => {
  const known = new Set(['Verk A']);
  const rows = [
    { date: '2026-01-05', employee: 'A', verk: 'Verk A', hours: 8 },
    { date: '2026-01-06', employee: 'A', verk: 'Landsspitalinn', hours: 8 },
    { date: '2026-01-07', employee: 'A', verk: '!!! Brunahólf Veikindi / Sick Leave', hours: 4 },
    { date: '2026-01-07', employee: 'A', verk: '!!! Brunahólf Veikindi / Sick Leave', hours: 4 },
    { date: '2026-02-02', employee: 'B', verk: 'Brunahólf almennt', hours: 6 },
    { date: '2026-02-03', employee: 'B', verk: 'Slökkvitæki ehf', hours: 5 },
    { date: '2026-02-04', employee: 'B', verk: 'Óþekkt verk', hours: 5 },
    { date: '2026-02-05', employee: 'B', verk: 'Óþekkt verk', hours: 0 },
  ];
  const S = TF.samantekt(rows, { known });
  assert.strictEqual(S.heild.klst, 40);
  assert.deepStrictEqual(S.heild.flokkar, { timavinna: 8, utan_verdskrar: 5, fastur: 8, veikindi: 8, yfirbygging: 6, slokkvitaeki: 5 });
  assert.strictEqual(S.heild.reikningshaeft_klst, 21);
  assert.strictEqual(S.heild.reikningshaeft_pct, 53);
  const a = S.starfsmenn.find((s) => s.nafn === 'A');
  assert.strictEqual(a.klst, 24); assert.strictEqual(a.dagar, 3); assert.strictEqual(a.veikindadagar, 1); assert.strictEqual(a.reikningshaeft_pct, 67);
  assert.deepStrictEqual(S.manudir.map((m) => m.manudur), ['2026-01', '2026-02']);
  assert.deepStrictEqual(S.utan_verdskrar, [{ verk: 'Óþekkt verk', klst: 5, manudir: ['2026-02'] }]);
});

test('samantekt: tómt', () => {
  const S = TF.samantekt([], {});
  assert.strictEqual(S.heild.klst, 0); assert.strictEqual(S.heild.reikningshaeft_pct, 0);
  assert.deepStrictEqual(S.starfsmenn, []); assert.deepStrictEqual(S.manudir, []); assert.deepStrictEqual(S.utan_verdskrar, []);
});
