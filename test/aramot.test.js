// Áramót (24.12.2026): Uppgjör viðskiptavinar sýnir Tímaveru-tíma LÍÐANDI árs. Áður taldi `timavera_klst_2026` allt frá
// janúar 2026, svo tímar 2027 hefðu bæst við töluna „klst árið 2026". Keyrsla: node --test test/aramot.test.js
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const les = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const { _klstAArinu: klst } = require('../netlify/functions/verkkaupar.js');

const M = [{ month: '2025-12', hours: 7 }, { month: '2026-01', hours: 10.25 }, { month: '2026-12', hours: 5 }, { month: '2027-01', hours: 3.5 }];

test('tímar hvers árs teljast aðeins á því ári', () => {
  assert.equal(klst(M, 2026), 15.3);
  assert.equal(klst(M, 2027), 3.5);
  assert.equal(klst(M, 2028), 0);
  assert.equal(klst(null, 2026), 0);
});

test('svarið ber árið með tölunni og spjaldið les hvort tveggja', () => {
  const fn = les('netlify/functions/verkkaupar.js'), index = require('../tools/kljufa-hub.cjs').hubTexti();   // allur kóði hubbsins, líka hub/
  assert.match(fn, /timavera_ar: new Date\(\)\.getUTCFullYear\(\), timavera_klst_i_ar: klstAArinu\(tvM, new Date\(\)\.getUTCFullYear\(\)\)/);
  assert.ok(index.includes("vkKlst(S.timavera_klst_i_ar) + ' klst árið ' + S.timavera_ar"));
  assert.doesNotMatch(index, /klst árið 20\d\d/);
});
