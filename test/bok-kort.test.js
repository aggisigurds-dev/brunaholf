// Bókhald — kreditkort og nýtt skjal á færslu (05.12.2026). Gögnin hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const K = require('../netlify/functions/_bok-banki');
const S = require('../netlify/functions/_bok-skjal');

const haus = ['Dagsetning', 'Söluaðili eða skýring', 'Söluaðilaflokkun', 'Erlend upphæð', 'Gjaldmiðill', 'Upphæð(ISK)', 'Nafn Korthafa', 'Kennitala Korthafa', 'Kortanúmer', 'Skýring', 'Inniheldur viðhengi', 'Kennitala söluaðila', 'Færsluauðkenni'];
const rad = (d, nafn, u, id, x) => Object.assign([d, nafn, 'Flokkur', null, 'ISK', u, 'Prufa Prufudóttir', '1111111111', '123456******9999', null, 'Nei', null, id], x || {});
const bok = [['Yfirlit'], [], [], haus,
  rad(46357.5487, 'ERLEND ÁSKRIFT', -1300, 'a1', { 3: -10, 4: 'USD', 10: 'Já' }),
  rad(46327.99990740741, 'Innborgun', 50000, 'a2'),
  rad('2026-11-29T21:59:43.000', 'Verslun ehf', -4000, 'a3', { 11: '5500000000' })];

test('kortayfirlit: dagur með klukku færist ekki, miðnætti lendir á réttum degi, kt korthafa er ekki geymd', () => {
  assert.ok(K.erKortayfirlit(bok));
  const y = K.lesaKortayfirlit(bok);
  assert.deepStrictEqual(y.faerslur.map((f) => f.bokunardagur), ['2026-11-02', '2026-11-29', '2026-12-01']);
  assert.strictEqual(y.kort[0].numer, 'Kort ··9999'); assert.strictEqual(y.kort[0].heiti, 'Kort Prufa ··9999');
  assert.ok(!JSON.stringify(y).includes('1111111111'));
  const e = y.faerslur[2]; assert.strictEqual(e.erlend_upphaed, -10); assert.strictEqual(e.mynt, 'USD'); assert.strictEqual(e.kvittun_i_banka, true); assert.strictEqual(e.lykill, 'kort|a1');
});

const f = (id, o) => Object.assign({ id, felag: 'brunaholf', reikningur: 'Kort ··9999', bokunardagur: '2026-11-02', motadili: 'Verslun ehf', upphaed: -4000 }, o);
test('greiðsla af reikningi parast 1:1 við innborgun á korti; óparuð greiðsla þarf enn skýringu', () => {
  const l = [f(1, { motadili: 'Innborgun', upphaed: 50000 }),
    f(2, { reikningur: '0100-26-000001', skyring: 'Innborgun á greiðslukort', upphaed: -50000 }),
    f(3, { reikningur: '0100-26-000001', skyring: 'Innborgun á greiðslukort', upphaed: -50000 })];
  K.merkjaKort(l);
  assert.deepStrictEqual(l.map((x) => K.stadaFaerslu(x, null)), ['tharf_ekki', 'tharf_ekki', 'skyring']);
});
test('bakfærsla þarf skýringu og reikningur á bakfærð kaup fær ekki hak; aðeins gjöld útgefanda eru bankakostnaður', () => {
  const l = [f(1, {}), f(2, { upphaed: 4000 }), f(3, { upphaed: 900, motadili: 'Önnur' }), f(4, { motadili: 'Árgjald korts', skyring: 'Kreditkort', upphaed: -2000 }), f(5, {}), f(6, { motadili: 'Vextir ehf', skyring: 'Verslun', upphaed: -100 })];
  K.merkjaKort(l);
  assert.deepStrictEqual(l.map((x) => K.stadaFaerslu(x, null)), ['skyring', 'skyring', 'skyring', 'tharf_ekki', 'vantar', 'vantar']);
  const b = [f(1, {}), f(2, { upphaed: 4000, bokunardagur: '2026-11-03' })];
  K.merkjaKort(b);
  assert.strictEqual(K.para(b, [skjal(7, {})], []).get(1).hvernig, 'tillaga');
});
test('endurgreiðsla á undan kaupum er ekki bakfærsla; óparuð innborgun á kort þarf skýringu', () => {
  const l = [f(1, { upphaed: 4000, bokunardagur: '2026-11-01' }), f(2, {}), f(3, { motadili: 'Innborgun', upphaed: 700 })];
  K.merkjaKort(l);
  assert.deepStrictEqual(l.map((x) => K.stadaFaerslu(x, null)), ['skyring', 'vantar', 'skyring']);
});
test('nýtt skjal: tillaga þar til lesið; grænt aðeins ef upphæð, tegund, mynt og félag stemma', () => {
  const x = f(1, {});
  const olesid = skjal(7, { tegund: 'annad', samantekt: 'Hlaðið upp á færslu. Ólesið' });
  const p = K.para([x], [olesid], [{ bank_tx_id: 1, kostnadur_id: 7, stada: 'tillaga' }]).get(1);
  assert.strictEqual(p.hvernig, 'tillaga'); assert.match(p.rok, /ólesið/); assert.strictEqual(K.stadaFaerslu(x, p), 'tillaga');
  assert.strictEqual(K.samraemi(x, skjal(7, {})), null);
  assert.match(K.samraemi(x, skjal(7, { upphaed: 3000 })), /upphæð/);
  assert.match(K.samraemi(x, skjal(7, { felag: 'slokkvitaeki' })), /hitt félagið/);
  assert.match(K.samraemi(x, skjal(7, { tegund: 'tilbod' })), /fylgiskjal/);
  assert.match(K.samraemi(x, skjal(7, { gjaldmidill: 'EUR' })), /mynt/);
  assert.match(K.samraemi(f(2, { upphaed: 4000 }), skjal(7, {})), /kreditreikning/);
});
const skjal = (id, o) => Object.assign({ id, felag: 'brunaholf', tegund: 'reikningur', dags: '2026-11-02', upphaed: 4000, gjaldmidill: 'ISK', seljandi: 'Verslun ehf' }, o);
test('kortakaup: erlend mynt parast við skjal í sömu mynt; gamall mánaðarreikningur fær ekki hak', () => {
  const e = f(1, { motadili: 'ERLEND ASKRIFT', upphaed: -1300, erlend_upphaed: -10, mynt: 'USD' });
  assert.strictEqual(K.para([e], [skjal(7, { upphaed: 10, gjaldmidill: 'USD', seljandi: 'Erlend ASKRIFT Inc' })], []).get(1).hvernig, 'sjalfvirk');
  assert.strictEqual(K.para([e], [skjal(7, { upphaed: 10, gjaldmidill: 'EUR' })], []).get(1), undefined);
  assert.strictEqual(K.para([f(2, {})], [skjal(8, { dags: '2026-10-02' })], []).get(2), undefined);
  assert.strictEqual(K.para([f(2, {})], [skjal(9, {})], []).get(2).hvernig, 'sjalfvirk');
});
test('nýtt skjal: aðeins slóð færslunnar; ólesin röð segir hvaðan tölurnar koma og ber engan VSK', () => {
  assert.ok(S.rettSlod('banki/5/1765000000000.pdf', 5));
  assert.ok(!S.rettSlod('banki/6/1765000000000.pdf', 5)); assert.ok(!S.rettSlod('banki/5/../x.pdf', 5)); assert.strictEqual(S.ending('a.exe'), null);
  const r = S.nyRod(f(5, {}), { path: 'banki/5/1765000000000.pdf' }, 'abc', Buffer.from('x'));
  assert.strictEqual(r.upphaed, 4000); assert.strictEqual(r.tegund, 'annad'); assert.strictEqual(r.vsk, undefined); assert.match(r.samantekt, /Ólesið/);
});
