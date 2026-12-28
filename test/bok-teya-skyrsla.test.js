// Uppgjörsskýrslur Teya (06.12.2026). Gögnin hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const S = require('../netlify/functions/_bok-teya-skyrsla');

const skyrsla = (linur, o) => ['Prufu Slökkvitæki ehf', (o && o.haus) || 'Uppgjörsskýrsla\tISK', 'Greitt þann', '5. mar. 2026', 'Sundurliðun', 'Eftir kortategund', 'Fjöldi færslna (stk.)\tSala', ...linur, 'Eftir útstöð'].join('\n');
const dagar = ['miðvikudagur, 4. mars 2026', 'Visa\t2\t1.500', 'MasterCard\t1\t12.000', 'fimmtudagur, 5. mars 2026', 'Visa\t1\t700'];

test('skýrsla: söludagar lagðir saman úr kortategundum og samtalan verður að stemma', () => {
  const y = S.lesaSkyrslu(skyrsla([...dagar, 'Samtals\t4\t14.200']));
  assert.deepStrictEqual(y.dagar, [{ dags: '2026-03-04', n: 3, sala: 13500 }, { dags: '2026-03-05', n: 1, sala: 700 }]);
  assert.deepStrictEqual([y.manadarleg, y.greitt_dags], [false, '2026-03-05']);
  // Mánaðaryfirlit: heildarsamtalan kemur á eftir samtölum kortategundanna.
  assert.strictEqual(S.lesaSkyrslu(skyrsla([...dagar, 'Samtals eftir kortategund', 'Visa\t3\t2.200', 'MasterCard\t1\t12.000', 'Samtals\t4\t14.200'], { haus: 'Uppgjörsyfirlit – mars 2026' })).manadarleg, true);
  assert.match(S.lesaSkyrslu(skyrsla([...dagar, 'Samtals\t5\t14.200'])).villa, /stemmir ekki/);
  assert.match(S.lesaSkyrslu(skyrsla([...dagar, 'Samtals\t4\t14.200']).replace('Slökkvitæki', 'Annað')).villa, /ekki Slökkvitækjum/);
});

test('samanburður: sama skýrsla tvisvar telst einu sinni, mánaðaryfirlit ræður, dagur án skýrslu er ekki frávik', () => {
  const d = (dags, n, sala) => ({ dags, n, sala });
  const dags = { manadarleg: false, greitt_dags: '2026-03-05', dagar: [d('2026-03-04', 2, 1000)] };
  const posi = [['2026-03-02', 50], ['2026-03-04', 400], ['2026-03-04', 600], ['2026-03-06', 90]].map(([k, u]) => ({ faersludagur: k, upphaed: u, tegund: 'PAYMENT', teya_stada: 'SAMÞYKKT' }));
  posi.push({ faersludagur: '2026-03-04', upphaed: 999, tegund: 'PAYMENT', teya_stada: 'HAFNAÐ' });
  let b = S.bera([dags, Object.assign({}, dags)], posi);
  assert.deepStrictEqual([b.stemma, b.fravik.length, b.nyjasti, b.posiTil], [1, 0, '2026-03-04', '2026-03-06']);
  b = S.bera([dags, { manadarleg: true, dagar: [d('2026-03-04', 3, 1500), d('2026-02-01', 1, 5)] }], posi);
  assert.deepStrictEqual(b.fravik, [{ dags: '2026-03-04', skyrsla_n: 3, skyrsla: 1500, posi_n: 2, posi: 1000 }]);
});

test('samanburður: dagur eftir að posaskránni lýkur er „á eftir“, ekki frávik; ólesnar nýlegar skýrslur eru taldar', () => {
  const posi = [{ faersludagur: '2026-03-04', upphaed: 1000, tegund: 'PAYMENT', teya_stada: 'SAMÞYKKT' }];
  const b = S.bera([{ received_at: '2026-03-09T12:00:00Z', dagar: [{ dags: '2026-03-04', n: 1, sala: 1000 }, { dags: '2026-03-06', n: 2, sala: 800 }] },
    { received_at: '2026-03-08T12:00:00Z', dagar: [], villa: 'x' }, { received_at: '2025-12-01T12:00:00Z', dagar: [], villa: 'x' }], posi);
  assert.deepStrictEqual([b.stemma, b.fravik.length, b.eftir.map((d) => d.dags), b.olesnar], [1, 0, ['2026-03-06'], 1]);
});

test('dagsvelta: færsluskráin ræður á heilum dögum, skýrslan annars; endurgreiðslur og hafnanir ekki taldar', () => {
  const d = (dags, n, sala) => ({ dags, n, sala });
  const skyrslur = [{ manadarleg: false, greitt_dags: '2026-03-07', dagar: [d('2026-03-04', 9, 9999), d('2026-03-06', 3, 700), d('2026-03-09', 1, 80)] }];
  const posi = [['2026-03-04', 400, 'PAYMENT', 'SAMÞYKKT'], ['2026-03-04', 600, 'PAYMENT', 'SAMÞYKKT'], ['2026-03-04', 50, 'REFUND', 'SAMÞYKKT'], ['2026-03-04', 999, 'PAYMENT', 'HAFNAÐ'], ['2026-03-06', 500, 'PAYMENT', 'SAMÞYKKT']]
    .map(([faersludagur, upphaed, tegund, teya_stada]) => ({ faersludagur, upphaed, tegund, teya_stada }));
  const v = S.dagsvelta(skyrslur, posi);
  assert.deepStrictEqual(v.get('2026-03-04'), { sala: 1000, n: 2, heimild: 'posi' });
  assert.deepStrictEqual(v.get('2026-03-06'), { sala: 700, n: 3, heimild: 'skyrsla' });   // síðasti dagur skrárinnar getur verið hálfur
  assert.deepStrictEqual(v.get('2026-03-09'), { sala: 80, n: 1, heimild: 'skyrsla' });
  assert.equal(v.has('2026-03-05'), false);
});

test('medTeya: óþekktur dagur er null (ekki núll); dagur með kortaveltu en enga sölu bætist við', () => {
  const sala = (date, card) => ({ date, card, cash: 0, reikningur: 0, n: 1 });
  const velta = new Map([['2026-03-04', { sala: 1000, n: 2, heimild: 'posi' }], ['2026-03-05', { sala: 300, n: 1, heimild: 'skyrsla' }], ['2026-01-01', { sala: 5, n: 1, heimild: 'posi' }]]);
  const ut = S.medTeya([sala('2026-03-06', 250), sala('2026-03-04', 1000)], velta);
  assert.deepStrictEqual(ut.map((r) => [r.date, r.card, r.n, r.teya]), [['2026-03-06', 250, 1, null], ['2026-03-05', 0, 0, 300], ['2026-03-04', 1000, 1, 1000]]);
});

test('medTeya: kortasala án nokkurrar posafærslu sýnir 0 innan Teya-tímabilsins, null utan þess', () => {
  const sala = (date, card) => ({ date, card, cash: 0, reikningur: 0, n: 1 });
  const posi = [['2026-03-02', 100], ['2026-03-06', 500]].map(([faersludagur, upphaed]) => ({ faersludagur, upphaed, tegund: 'PAYMENT', teya_stada: 'SAMÞYKKT' }));
  const v = S.dagsvelta([{ manadarleg: false, greitt_dags: '2026-03-10', dagar: [{ dags: '2026-03-09', n: 1, sala: 80 }] }], posi);
  assert.deepStrictEqual([v.fra, v.til], ['2026-03-02', '2026-03-09']);
  const ut = S.medTeya([sala('2026-03-10', 900), sala('2026-03-05', 700), sala('2026-03-04', 0), sala('2026-03-01', 300)], v);
  const af = Object.fromEntries(ut.map((r) => [r.date, [r.teya, r.teya_heimild]]));
  assert.deepStrictEqual(af['2026-03-05'], [0, 'engin']);
  assert.deepStrictEqual(af['2026-03-04'], [null, null]);   // hvorki kortasala né posi
  assert.deepStrictEqual(af['2026-03-10'], [null, null]);   // Teya-gögnin ná ekki þangað enn
  assert.deepStrictEqual(af['2026-03-01'], [null, null]);   // á undan Teya-gögnunum
});
