// Próf: kt + heimilisfang → einn staður (_spine.resolveSite). Tveir staðir á sama heimilisfangi → ekkert giskað.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../netlify/functions/_spine.js');

const stadur = (id, heimilisfang, letter) => ({ id, nafn: 'S' + id, addrkey: S.addrKeyLoose(heimilisfang), letter });

test('húsbókstafur sker úr milli staða á sama húsnúmeri', () => {
  const sites = [stadur(1, 'Prufuholt 50a', 'a'), stadur(2, 'Prufuholt 50d', 'd')];
  assert.equal(S.resolveSite('Félag - Prufuholti 50 D.pdf', sites, 'Prufuholti 50 D, 105 Bær').id, 2);
  assert.equal(S.resolveSite('Félag.pdf', sites, 'Prufuholt 50a').id, 1);
});

test('án bókstafs eða með sama heimilisfang á tveimur stöðum: ekkert giskað', () => {
  assert.equal(S.resolveSite('Félag.pdf', [stadur(1, 'Prufuholt 50a', 'a'), stadur(2, 'Prufuholt 50d', 'd')], 'Prufuholt 50'), null);
  assert.equal(S.resolveSite('Félag.pdf', [stadur(1, 'Prufuholt 6', ''), stadur(2, 'Prufuholt 6', '')], 'Prufuholt 6'), null);
});
