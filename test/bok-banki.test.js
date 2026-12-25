// Bókhald — bankayfirlit: þáttun, flokkun og pörun (03.12.2026). Gögnin hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const K = require('../netlify/functions/_bok-banki');

const HAUS = ['Bókunardagur', 'Vaxtadagur', 'Mótaðili', 'Kennitala mótaðila', 'Skýring', 'Skýring greiðslu', 'Tilvísun', 'Tilvísunarnr.', 'Innlausnarbanki', 'Upphæð', 'Staða'];
const BLAD = (l) => [['Reikningur', '0111-26-000001'], ['Tímabil', 'x'], [], HAUS].concat(l);

test('Excel-raðtala og ISO-strengur gefa réttan bókunardag', () => {
  assert.strictEqual(K.dagur(46356.99990740741), '2026-12-01');
  assert.strictEqual(K.dagur('2026-03-19T00:00:00.000'), '2026-03-19');
  assert.strictEqual(K.dagur('5.1.2026'), '2026-01-05');
  assert.strictEqual(K.dagur(''), null);
});
test('yfirlit: elsta fremst, keðjan prófuð og lyklar einkvæmir', () => {
  const y = K.lesaYfirlit(BLAD([
    ['2026-01-03', '2026-01-03', 'B ehf.', '111111-1119', 'Reikningur', '', '', '', '0111', -200, 700],
    ['2026-01-02', '2026-01-02', 'A ehf.', '520417-2300', 'Millifært', '', '', '', '0111', -100, 900],
  ]));
  assert.strictEqual(y.reikningur, '0111-26-000001'); assert.strictEqual(y.kedjubrot, 0);
  assert.strictEqual(y.faerslur[0].bokunardagur, '2026-01-02'); assert.strictEqual(y.faerslur[1].motadili_kt, '1111111119');
  assert.notStrictEqual(y.faerslur[0].lykill, y.faerslur[1].lykill);
  assert.strictEqual(K.lesaYfirlit(BLAD([['2026-01-03', null, 'B', null, 'R', null, null, null, null, -200, 700], ['2026-01-02', null, 'A', null, 'R', null, null, null, null, -100, 5000]])).kedjubrot, 1);
  assert.match(K.lesaYfirlit([['eitthvað']]).villa, /reikningsnúmer/);
});
test('flokkun: laun, skattar, banki, kort og eigin millifærslur þurfa ekki reikning', () => {
  const t = (skyring, motadili, kt, upphaed) => K.tegundFaerslu({ skyring, motadili, motadili_kt: kt, upphaed: upphaed == null ? -1000 : upphaed });
  assert.strictEqual(t('Millifært', 'Brunahólf ehf.', '5204172300'), 'millifaersla');
  assert.strictEqual(t('Innborgun á greiðslukort', 'Brunahólf ehf.', '5204172300'), 'kortagreidsla');
  assert.strictEqual(t('Iðgjöld', 'X lífeyrissjóður', '4000000000'), 'laun');
  assert.strictEqual(t('Reikningur', 'Allianz Ísland hf.', '5000000000'), 'laun');
  assert.strictEqual(t('Virðisaukaskattur', 'Fjársýsla ríkisins', '5402697509'), 'skattar');
  assert.strictEqual(t('Færslugjöld', 'Landsbankinn hf.', '4710080280'), 'banki');
  assert.strictEqual(t('Millifært', 'Jón Jónsson', '0101019999'), 'einstaklingur');
  assert.strictEqual(t('Reikningur', 'Y ehf.', '4501001234'), 'skjal');
  assert.strictEqual(t('Reikningur', 'Y ehf.', '4501001234', 5000), 'innborgun');
});
test('rýni endurskoðanda: hitt félagið, einstaklingar, kort og tollur hverfa ekki sem „þarf ekki“', () => {
  const f = (o) => Object.assign({ felag: 'brunaholf', skyring: 'Millifært', motadili: 'X', motadili_kt: null, upphaed: -300000 }, o);
  assert.strictEqual(K.tegundFaerslu(f({ motadili_kt: '6005080400' })), 'tengt_felag');
  assert.strictEqual(K.tegundFaerslu(f({ motadili_kt: '6005080400', upphaed: 5000 })), 'tengt_felag');
  assert.strictEqual(K.tegundFaerslu(f({ motadili_kt: '5204172300' })), 'millifaersla');
  assert.strictEqual(K.tegundFaerslu(f({ motadili_kt: '0101019999', skyring: 'Reikningur' })), 'skjal');
  assert.strictEqual(K.tegundFaerslu(f({ motadili_kt: '0101019999', skyring_greidslu: 'Laun okt' })), 'laun');
  assert.strictEqual(K.tegundFaerslu(f({ motadili: 'Fjársýsla ríkisins', motadili_kt: '5402697509', skyring: 'Gr.frestur aðflutningsgjalda' })), 'skjal');
  assert.strictEqual(K.tegundFaerslu(f({ motadili: 'Fjársýsla ríkisins', motadili_kt: '5402697509', skyring: 'Eftirstöðvar innheimta' })), 'skattar_skyra');
  assert.strictEqual(K.tegundFaerslu(f({ motadili: 'Fjársýsla ríkisins', motadili_kt: '5402697509', skyring: 'Virðisaukaskattur' })), 'skattar');
  assert.strictEqual(K.stadaFaerslu(f({ motadili_kt: '0101019999' }), null), 'skyring');
  assert.strictEqual(K.stadaFaerslu(f({ skyring: 'Innborgun á greiðslukort' }), null), 'skyring');
  assert.strictEqual(K.stadaFaerslu(f({ motadili_kt: '6005080400', handvirk_merking: 'tharf_ekki' }), null), 'tharf_ekki');
});
const F = (id, o) => Object.assign({ id, felag: 'brunaholf', bokunardagur: '2026-03-10', upphaed: -1000, skyring: 'Reikningur', motadili: 'Efni ehf.', motadili_kt: '4501001234' }, o);
const S = (id, o) => Object.assign({ id, felag: 'brunaholf', tegund: 'reikningur', stada: 'nytt', tvitak_af: null, gjaldmidill: 'ISK', seljandi: 'Efni ehf.', seljandi_kt: '4501001234', dags: '2026-02-28', upphaed: 1000, reikningsnr: 'A-' + (7000 + id) }, o);

test('pörun: kennitala + upphæð; hvert skjal aðeins einu sinni og næsta dagsetning vinnur', () => {
  const p = K.para([F(1, { bokunardagur: '2026-02-10' }), F(2)], [S(10, { dags: '2026-01-31' }), S(11)], []);
  assert.deepStrictEqual(p.get(1).skjol, [10]); assert.deepStrictEqual(p.get(2).skjol, [11]); assert.strictEqual(p.get(2).hvernig, 'sjalfvirk');
  const q = K.para([F(1), F(2)], [S(10)], []);
  assert.strictEqual([q.get(1), q.get(2)].filter(Boolean).length, 1);
});
test('pörun: önnur kennitala parast aldrei; tvítök og hunsuð skjöl ekki heldur', () => {
  assert.strictEqual(K.para([F(1)], [S(10, { seljandi_kt: '9999999999' })], []).size, 0);
  assert.strictEqual(K.para([F(1)], [S(10, { tvitak_af: 3 }), S(11, { stada: 'hunsad' }), S(12, { tegund: 'tilbod' })], []).size, 0);
});
test('pörun: gamall jafnhár reikningur verður aðeins tillaga nema númerið stemmi', () => {
  const gamalt = S(10, { dags: '2025-11-20' });
  assert.strictEqual(K.para([F(1)], [gamalt], []).get(1).hvernig, 'tillaga');
  assert.strictEqual(K.para([F(1, { skyring_greidslu: String(7010) })], [gamalt], []).get(1).hvernig, 'sjalfvirk');
});
test('pörun: greiðsla fyrir allan mánuðinn, með seðilgjaldi, tengir alla reikninga mánaðarins', () => {
  const skjol = [1000, 2000, 3000, 4000, 5000, 6000, 7000].map((u, i) => S(10 + i, { upphaed: u, dags: '2026-02-' + String(i + 3).padStart(2, '0') }));
  const p = K.para([F(1, { upphaed: -28250, bokunardagur: '2026-03-15' })], skjol, []).get(1);
  assert.strictEqual(p.skjol.length, 7); assert.strictEqual(p.hvernig, 'sjalfvirk'); assert.match(p.rok, /02.2026.*250 kr/);
  assert.strictEqual(K.para([F(1, { upphaed: -29000, bokunardagur: '2026-03-15' })], skjol, []).size, 0);
});
test('pörun: skjal hins félagsins fær aldrei grænt hak af sjálfu sér', () => {
  const p = K.para([F(1)], [S(10, { felag: 'slokkvitaeki' })], []).get(1);
  assert.strictEqual(p.hvernig, 'tillaga'); assert.match(p.rok, /hitt félagið/);
  assert.strictEqual(K.para([F(1, { upphaed: -3000 })], [S(10, { upphaed: 1000 }), S(11, { upphaed: 2000, felag: 'slokkvitaeki' })], []).get(1).hvernig, 'tillaga');
  assert.strictEqual(K.para([F(1)], [S(10, { felag: null })], []).get(1).hvernig, 'sjalfvirk');
});
test('pörun: kortafærsla án nafnasamsvörunar verður aðeins tillaga', () => {
  const kort = F(1, { skyring: 'Úttekt með debetkorti', motadili: 'HAGKAUP SKEIFAN, **-2140', motadili_kt: null });
  assert.strictEqual(K.para([kort], [S(10, { seljandi: 'Hagkaup', seljandi_kt: null, dags: '2026-03-09' })], []).get(1).hvernig, 'sjalfvirk');
  assert.strictEqual(K.para([kort], [S(10, { seljandi: 'Allt annað', seljandi_kt: null, dags: '2026-03-09' })], []).get(1).hvernig, 'tillaga');
  assert.strictEqual(K.para([kort], [S(10, { seljandi: 'Allt annað', seljandi_kt: null, dags: '2026-01-09' })], []).size, 0);
});
test('pörun: ein greiðsla fyrir tvo reikninga; seðilgjald gefur tillögu', () => {
  const p = K.para([F(1, { upphaed: -3000 })], [S(10, { upphaed: 1000 }), S(11, { upphaed: 2000 })], []);
  assert.deepStrictEqual(p.get(1).skjol.slice().sort(), [10, 11]); assert.strictEqual(p.get(1).hvernig, 'sjalfvirk');
  const q = K.para([F(1, { upphaed: -1250 })], [S(10)], []);
  assert.strictEqual(q.get(1).hvernig, 'tillaga'); assert.match(q.get(1).rok, /munar 250/);
});
test('handvirk ákvörðun ræður: staðfest helst, hafnað pörun kemur ekki aftur', () => {
  assert.strictEqual(K.para([F(1)], [S(10)], [{ bank_tx_id: 1, kostnadur_id: 10, stada: 'hafnad' }]).size, 0);
  const p = K.para([F(1, { upphaed: -5 })], [S(10)], [{ bank_tx_id: 1, kostnadur_id: 10, stada: 'stadfest' }]);
  assert.strictEqual(p.get(1).hvernig, 'stadfest');
});
test('hakið: parað, tillaga, vantar eða þarf ekki', () => {
  assert.strictEqual(K.stadaFaerslu(F(1), { hvernig: 'sjalfvirk' }), 'parad');
  assert.strictEqual(K.stadaFaerslu(F(1), { hvernig: 'tillaga' }), 'tillaga');
  assert.strictEqual(K.stadaFaerslu(F(1), null), 'vantar');
  assert.strictEqual(K.stadaFaerslu(F(1, { handvirk_merking: 'tharf_ekki' }), null), 'tharf_ekki');
  assert.strictEqual(K.stadaFaerslu(F(1, { skyring: 'Laun', motadili_kt: null, motadili: null }), null), 'tharf_ekki');
});

require('node:test')('Íslandsbanki: núll fremst í tilvísun býr ekki til nýja færslu', () => {
  const a = require('node:assert'), K2 = require('../netlify/functions/_bok-banki');
  const til = ['isb|0528-26-006005|2026-10-22 11:07:16|4421|4712992439|0000276'];
  const inn = [{ lykill: 'isb|0528-26-006005|2026-10-22 11:07:16|4421|4712992439|276' }, { lykill: 'isb|0528-26-006005|2026-10-22 11:07:16|4421|4712992439|277' }, { lykill: 'kort|007' }];
  const ut = K2.samlykla(inn, til).map((f) => f.lykill);
  a.strictEqual(ut[0], til[0]);
  a.strictEqual(ut[1], inn[1].lykill);
  a.strictEqual(ut[2], 'kort|007');
});
