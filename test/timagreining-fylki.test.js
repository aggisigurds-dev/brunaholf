// Tímagreining → „Fyrirtæki × mánuðir“ (18.12.2026, Agnar: „raða 2026 fyrirtækjunum upp … Tímavera per mánuð og rukkaðir tímar per mánuð … til að
// finna misræmið“). Hrein föll úr js/timagreining.js (window.BhTimagreining._). Gögnin eru tilbúin og í sniði Gangverksins.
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

const reit = (o) => Object.assign({ klst: 0, rukkad: 0, drog: 0, samreiknad: 0, orukkad: 0, igangi: 0, umfram: 0 }, o);
const or = {
  manudir: ['2026-01', '2026-02', '2026-03'],
  verk: [
    { verk: 'Hreint verk', kunni: 'Greiðandi A ehf.', urskurdur: 'allt_rukkad', klst: 30, rukkad: 30, manudir: {
      '2026-01': reit({ klst: 10, rukkad: 10 }), '2026-02': reit({ klst: 20, rukkad: 20 }) } },
    { verk: 'Órukkað verk', kunni: 'Greiðandi B ehf.', urskurdur: 'orukkad', klst: 153, rukkad: 113.7, samreiknad: 29.6, orukkad: 9.7, manudir: {
      '2026-01': reit({ klst: 100, rukkad: 100, umfram: 4.5 }),
      '2026-02': reit({ klst: 153, rukkad: 113.7, samreiknad: 29.6, orukkad: 9.7, athugasemd: 'Tók með febrúar.' }),
      '2026-03': reit({ klst: 40, rukkad: 0, samreiknad: 40 }) } },
    { verk: 'Drög <b>verk</b>', kunni: 'C & D', urskurdur: 'i_drogum', klst: 12, rukkad: 0, manudir: { '2026-03': reit({ klst: 12, drog: 12 }) } },
  ],
};

test('reitur: flokkun eftir tölunum og tooltip með sundurliðun', () => {
  const f = T.fylkiReitur(or.verk[1].manudir['2026-02']);
  assert.strictEqual(f.cls, 'f-vantar');
  assert.strictEqual(f.frav, true);
  assert.match(f.titill, /Tímavera 153 klst/);
  assert.match(f.titill, /rukkað 113,7/);
  assert.match(f.titill, /samreiknað 29,6/);
  assert.match(f.titill, /órukkað 9,7/);
  assert.match(f.titill, /Tók með febrúar/);
  assert.strictEqual(T.fylkiReitur(or.verk[1].manudir['2026-03']).cls, 'f-sam');
  assert.strictEqual(T.fylkiReitur(or.verk[1].manudir['2026-03']).frav, false);   // samreiknað er ekki frávik
  assert.strictEqual(T.fylkiReitur(or.verk[1].manudir['2026-01']).cls, 'f-umfram');
  assert.strictEqual(T.fylkiReitur(reit({ klst: 5, igangi: 5 })).frav, false);   // í gangi er ekki frávik
  assert.strictEqual(T.fylkiReitur(undefined), null);
});

test('raðar verkstöðum: mest órukkað efst, frávik á undan hreinu', () => {
  const R = T.fylkiRodir(or);
  assert.deepStrictEqual(Array.from(R.rodir.map((r) => r.verk)), ['Órukkað verk', 'Drög <b>verk</b>', 'Hreint verk']);
  assert.strictEqual(R.rodir[2].frav, false);
});

test('HTML: Tímavera og rukkað í sama reit, tvær tölur; samtals á móti', () => {
  const F = T.fylkiHtml(or, { hamur: 'bad' });
  assert.strictEqual(F.alls, 3);
  assert.strictEqual(F.fravN, 2);
  assert.match(F.html, /<span class="f-tv">153<\/span><span class="f-rk">113,7<small>\+29,6<\/small><\/span>/);
  assert.match(F.html, />feb<\/th>/);
  // samtals febrúar = 20 + 153 = 173 Tímavera, 20 + 113,7 = 133,7 rukkað
  assert.match(F.html, /<tr class="samtals">[\s\S]*?<span class="f-tv">173<\/span><span class="f-rk">133,7<small>\+29,6<\/small>/);
});

test('hamir: aðeins Tímavera, aðeins rukkað, aðeins frávik', () => {
  assert.doesNotMatch(T.fylkiHtml(or, { hamur: 'tv' }).html, /f-rk/);
  const rk = T.fylkiHtml(or, { hamur: 'rk' }).html;
  assert.doesNotMatch(rk, /f-tv/);
  assert.match(rk, />113,7<small>\+29,6<\/small>/);
  const fr = T.fylkiHtml(or, { hamur: 'frav' }).html;
  assert.match(fr, />−9,7</);
  assert.match(fr, />drög 12</);
  assert.match(fr, />\+4,5</);
});

test('„aðeins verk með frávik“ felur hreinu línurnar og merkir samtöluna síaða', () => {
  const F = T.fylkiHtml(or, { hamur: 'bad', frav: true });
  assert.strictEqual(F.n, 2);
  assert.doesNotMatch(F.html, /Hreint verk/);
  assert.match(F.html, /Samtals \(síað\)/);
});

test('nöfn eru escapuð og tómt svar brýtur ekkert', () => {
  const F = T.fylkiHtml(or, {});
  assert.doesNotMatch(F.html, /<b>verk<\/b>/);
  assert.match(F.html, /Drög &lt;b&gt;verk&lt;\/b&gt;/);
  assert.match(F.html, /C &amp; D/);
  const E = T.fylkiHtml(null, { hamur: 'ónýtt' });
  assert.strictEqual(E.alls, 0);
  assert.match(E.html, /Samtals/);
});
