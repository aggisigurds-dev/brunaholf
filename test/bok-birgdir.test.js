// Bókhald — birgðaniðurbrot (03.12.2026). Gögnin hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../netlify/functions/_bok-birgdir');

const F = (o) => Object.assign({ id: 1, felag: 'slokkvitaeki', tegund: 'reikningur', stada: 'nytt', tvitak_af: null, gjaldmidill: 'ISK', seljandi_kt: '4501001234', upphaed: 1240, upphaed_an_vsk: 1000,
  linur: [{ lysing: 'Slökkvitæki duft 6 kg', vorunr: 'A1', magn: 4, einingarverd: 300, upphaed: 1000 }] }, o);
const V = [{ id: 7, nafn: 'Duftslökkvitæki 6 kg' }, { id: 8, nafn: 'Reykskynjari' }];

test('einingaverð = línuupphæð ÷ magn, ekki listaverðið á skjalinu', () => {
  assert.strictEqual(R.linuListi(F({}), [], [], V)[0].einingaverd, 250);
});
test('VSK-grunnur mældur á hverju skjali; stemmi hvorugt er engin upphæð lögð til', () => {
  assert.strictEqual(R.vskGrunnur(F({})).grunnur, 'an');
  const med = F({ linur: [{ lysing: 'x', magn: 2, upphaed: 1240 }] });
  assert.strictEqual(R.vskGrunnur(med).grunnur, 'med');
  assert.strictEqual(R.linuListi(med, [], [], V)[0].upphaed_an_vsk, 1000);
  const rangt = F({ linur: [{ lysing: 'x', magn: 2, upphaed: 600 }] });
  assert.strictEqual(R.vskGrunnur(rangt).grunnur, 'stemmir_ekki');
  const l = R.linuListi(rangt, [], [], V)[0];
  assert.strictEqual(l.upphaed_an_vsk, null);
  assert.strictEqual(R.linaVantar(Object.assign(l, { flokkun: 'lager', vara_id: 7 })), 'upphæð án VSK er óþekkt');
});
test('birgðir færast aðeins af gildum ISK-reikningum Slökkvitækis', () => {
  assert.strictEqual(R.faerAstaeda(F({})), null);
  assert.strictEqual(R.faerAstaeda(F({ felag: 'brunaholf' })), null);
  for (const o of [{ felag: null }, { tegund: 'kreditreikningur' }, { gjaldmidill: 'EUR' }, { tvitak_af: 3 }, { stada: 'hunsad' }]) assert.ok(R.faerAstaeda(F(o)), JSON.stringify(o));
});
test('vafrinn ræður ekki magni eða upphæð línu skjalsins; handbættar línur þurfa allt þrennt; færðar línur ósnertar', () => {
  const y = R.yfirfaraLinur(F({}), [{ nr: 0, flokkun: 'lager', vara_id: 7, magn: 999, upphaed_an_vsk: 1 }], [], V);
  assert.strictEqual(y.radir[0].magn, 4); assert.strictEqual(y.radir[0].upphaed_an_vsk, 1000); assert.strictEqual(y.radir[0].vara_id, 7);
  assert.ok(R.yfirfaraLinur(F({}), [{ nr: 5, flokkun: 'lager' }], [], V).villa);
  assert.ok(R.yfirfaraLinur(F({}), [{ nr: 0, flokkun: 'lager', vara_id: 99 }], [], V).villa);
  assert.ok(R.yfirfaraLinur(F({}), [{ nr: 1000, lysing: 'a', magn: 1 }], [], V).villa);
  assert.strictEqual(R.yfirfaraLinur(F({}), [{ nr: 0, flokkun: 'verk', vara_id: 7, uppfaera_kaupverd: true }], [], V).radir[0].vara_id, null);
  assert.strictEqual(R.yfirfaraLinur(F({}), [{ nr: 0, flokkun: 'kostnadur' }], [{ lina_nr: 0, faert_at: '2026-12-03', magn: 4, upphaed_an_vsk: 1000 }], V).radir.length, 0);
});
test('fyrri tenging sama vörunúmers er boðin, en ekkert valið sjálfkrafa; líkt nafn er aðeins tillaga', () => {
  const l = R.linuListi(F({}), [], [{ vorunr: 'a1', lysing: 'annað', vara_id: 8 }], V)[0];
  assert.strictEqual(l.munad, 8); assert.strictEqual(l.vara_id, null); assert.strictEqual(l.flokkun, null);
  assert.deepStrictEqual(R.likar('Reykskynjari 10 ára', V), [8]);
});
test('kortið forflokkar óvistaðar línur; vistuð flokkun ræður; kostnaðarkort gefur undirflokk-tillögu', () => {
  const bh = F({ felag: 'brunaholf' });
  const kortLager = [{ vorunr: 'A1', flokkun: 'lager', bh_vara_id: null, undirflokkur: null, studull: 1 }];
  const l = R.linuListi(bh, [], [], V, kortLager)[0];
  assert.strictEqual(l.flokkun, 'lager');           // forflokkað úr korti
  assert.strictEqual(l.ur_korti, true);
  assert.strictEqual(l.sjalfvirk, true);            // bh+kt+vörunúmer → finnst/stofnast við færslu
  assert.strictEqual(R.linaVantar(l, 'brunaholf'), null);
  const l2 = R.linuListi(bh, [{ lina_nr: 0, flokkun: 'kostnadur' }], [], V, kortLager)[0];
  assert.strictEqual(l2.flokkun, 'kostnadur');       // vistuð flokkun ræður yfir korti
  assert.strictEqual(l2.ur_korti, false);
  const kortKostn = [{ vorunr: 'A1', flokkun: 'kostnadur', bh_vara_id: null, undirflokkur: 'einnota', studull: 1 }];
  const l3 = R.linuListi(bh, [], [], V, kortKostn)[0];
  assert.strictEqual(l3.flokkun, 'kostnadur');
  assert.strictEqual(l3.undirflokkur_tillaga, 'einnota');
  assert.strictEqual(R.linuListi(bh, [], [], V)[0].flokkun, null); // ekkert kort → óbreytt
});
test('óheilt magn færist ekki', () => {
  assert.strictEqual(R.linaVantar({ flokkun: 'lager', vara_id: 7, magn: 1.5, upphaed_an_vsk: 10 }), 'magn þarf að vera heil tala');
});
test('Brunahólf: eigin reitur fyrir vöruna, sjálfvirk pörun á vörunúmeri og brotamagn leyft; auðkenni skránna blandast aldrei', () => {
  const bh = F({ felag: 'brunaholf' });
  const y = R.yfirfaraLinur(bh, [{ nr: 0, flokkun: 'lager', vara_id: 7 }], [], V);
  assert.strictEqual(y.radir[0].bh_vara_id, 7); assert.ok(!('vara_id' in y.radir[0]));
  assert.strictEqual(R.linuListi(bh, [{ lina_nr: 0, vara_id: 8, flokkun: 'lager' }], [], V)[0].vara_id, null);
  assert.strictEqual(R.linuListi(F({}), [{ lina_nr: 0, bh_vara_id: 8, flokkun: 'lager' }], [], V)[0].vara_id, null);
  const l = Object.assign(R.linuListi(bh, [], [], [])[0], { flokkun: 'lager' });
  assert.strictEqual(l.sjalfvirk, true); assert.strictEqual(R.linaVantar(l, 'brunaholf'), null);
  assert.strictEqual(R.linaVantar(Object.assign({}, l, { magn: 2.5 }), 'brunaholf'), null);
  assert.strictEqual(R.linaVantar(Object.assign({}, l, { sjalfvirk: false }), 'brunaholf'), 'vöru vantar');
});
