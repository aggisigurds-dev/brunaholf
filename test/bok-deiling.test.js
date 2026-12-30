// Deilingartenglar bókhaldsins (07.12.2026). Gögnin hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const D = require('../netlify/functions/_bok-deiling');

const NU = Date.parse('2026-12-07T10:00:00Z');

test('nýr tengill: yfirferð á félagi, tímabili og gildistíma', () => {
  const g = D.yfirfaraNyjan({ felag: 'slokkvitaeki', fra: '2026-09-01', til: '2026-10-31', heiti: '  Prufa   bókari ' }, NU);
  assert.ok(g.rad && D.erToki(g.rad.token), 'tóki 43 stafir');
  assert.strictEqual(g.rad.heiti, 'Prufa bókari');
  assert.strictEqual(g.rad.rennur_ut, new Date(NU + 30 * 864e5).toISOString());
  assert.notStrictEqual(g.rad.token, D.yfirfaraNyjan({ felag: 'brunaholf', fra: '2026-01-01', til: '2026-12-31' }, NU).rad.token);
  [[{ felag: 'annad', fra: '2026-01-01', til: '2026-02-01' }, /félag/], [{ felag: 'brunaholf', fra: '2026-02-30', til: '2026-03-01' }, /Tímabilið/],
    [{ felag: 'brunaholf', fra: '2026-03-01', til: '2026-02-01' }, /á undan/], [{ felag: 'brunaholf', fra: '2020-01-01', til: '2026-02-01' }, /tvö ár/],
    [{ felag: 'brunaholf', fra: '2026-01-01', til: '2026-02-01', dagar: 400 }, /Gildistími/]].forEach(([inn, m]) => assert.match(D.yfirfaraNyjan(inn, NU).villa, m));
});

test('tóki: aðeins 43 stafa slembitóki er tekinn gildur; staða eftir afturköllun og fyrningu', () => {
  assert.ok(D.erToki(D.nyrToki()));
  ['', null, 'abc', 'x'.repeat(42), 'x'.repeat(44), 'a/b'.padEnd(43, 'x'), "x'; drop".padEnd(43, 'x')].forEach((t) => assert.strictEqual(D.erToki(t), false));
  assert.strictEqual(D.stada({ rennur_ut: new Date(NU + 1000).toISOString() }, NU), 'virkur');
  assert.strictEqual(D.stada({ rennur_ut: new Date(NU).toISOString() }, NU), 'runninn_ut');
  assert.strictEqual(D.stada({ rennur_ut: new Date(NU + 1e9).toISOString(), afturkallad_at: new Date(NU).toISOString() }, NU), 'afturkallad');
});

test('sía: eitt félag, tímabilið með síðasta degi, ekki hunsað eða tvítekið; skjal án dags fylgir móttökudegi', () => {
  const s = D.sia({ felag: 'brunaholf', fra: '2026-09-01', til: '2026-10-31' });
  assert.match(s, /^felag=eq\.brunaholf&/);
  assert.match(s, /tegund=in\.\(reikningur,kreditreikningur,kvittun,tollskjal\)/);
  assert.match(s, /stada=neq\.hunsad&tvitak_af=is\.null/);
  assert.match(s, /dags\.gte\.2026-09-01,dags\.lte\.2026-10-31/);
  assert.match(s, /dags\.is\.null,mottekid_at\.gte\.2026-09-01,mottekid_at\.lt\.2026-11-01/);
});

test('bókari sér ekkert innra; skráarheiti er öruggt; CSV hefur íslensk kommutölur og gæsalappir', () => {
  const f = { id: 7, dags: '2026-10-03', seljandi: 'Ólafur "Gísli" & Co; ehf', seljandi_kt: '4501012390', reikningsnr: 'A/12', tegund: 'reikningur', upphaed: 12400.5, upphaed_an_vsk: 10000, vsk: 2400.5,
    gjaldmidill: 'ISK', samantekt: 'Rör\nog fittings', account: 'eldklar@x.is', nota: 'innra', storage_path: 'a/b.pdf', ai: { x: 1 } };
  const r = D.skjalReitur(f, true);
  assert.deepStrictEqual(Object.keys(r).sort(), ['an_vsk', 'dags', 'hvad', 'id', 'kt', 'med_vsk', 'mynt', 'nr', 'seljandi', 'skra', 'tegund', 'vsk']);
  assert.strictEqual(r.hvad, 'Rör og fittings');
  assert.strictEqual(D.skraarheiti(f, 'PDF'), '2026-10-03_Olafur-Gisli-Co-ehf_A-12_nr7.pdf');
  assert.strictEqual(D.skraarheiti({ id: 1 }, '../x'), 'ondagsett_nr1.pdf');
  const c = D.csv([r]);
  assert.ok(c.startsWith('﻿Nr.;Dags.'));
  assert.match(c, /"Ólafur ""Gísli"" & Co; ehf"/);
  assert.match(c, /;12400,5;/);
});

test('CSV: texti sem byrjar á formúlustaf verður aldrei formúla í Excel; neikvæðar tölur haldast tölur', () => {
  const r = { id: 1, dags: '2026-10-03', seljandi: '=HYPERLINK("x")', kt: '', nr: '+1', tegund: 'Reikningur', an_vsk: -100, vsk: -24, med_vsk: -124, mynt: 'ISK', hvad: '@SUM(A1)', skra: true };
  const c = D.csv([r]);
  assert.match(c, /;"'=HYPERLINK\(""x""\)";/);
  assert.match(c, /;'\+1;/);
  assert.match(c, /;'@SUM\(A1\)/);
  assert.match(c, /;-100;-24;-124;/);
});

test('upphæð án VSK er reiknuð (með − VSK) þegar hún vantar á skjalinu; ekki giskað þegar VSK vantar líka', () => {
  const g = { id: 1, tegund: 'reikningur', upphaed: 40647, vsk: 7867, upphaed_an_vsk: null };
  assert.strictEqual(D.skjalReitur(g, true).an_vsk, 32780);
  assert.strictEqual(D.skjalReitur(Object.assign({}, g, { vsk: null }), true).an_vsk, null);
  assert.strictEqual(D.skjalReitur(Object.assign({}, g, { upphaed_an_vsk: 30000 }), true).an_vsk, 30000);
});
