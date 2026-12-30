// Próf: Verkstaðarpanillinn nær í föll Slökkvitækis um brú sem ber innskráninguna áfram (16.12.2026, Verkefnalisti a66d3547).
// Keyrsla: node --test test/sl-bru.test.js
//
// AF HVERJU: landnr, hus-upplysingar, husmynd og teikn-mynd krefjast innskráningar og kakan fylgir ekki milli vefja —
// panillinn fékk 401 alls staðar (auðir rammar, „Sækja aftur" skilaði engu). Það sem má aldrei bila: aðeins þessi fjögur
// föll, aðeins hub_user-kakan fer áfram, svar Slökkvitækis (líka 401) kemur óbreytt, og panillinn kallar ekkert beint.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
let UT = [], SVAR = { status: 200, type: 'image/jpeg', body: Buffer.from([0xff, 0xd8, 0xff]) };
globalThis.fetch = async (url, opts = {}) => {
  if (String(url).startsWith('https://x.test/')) return { ok: true, status: 200, json: async () => [] };
  UT.push({ url: String(url), opts });
  return { ok: SVAR.status < 300, status: SVAR.status, headers: { get: () => SVAR.type }, arrayBuffer: async () => SVAR.body };
};
const F = require('../netlify/functions/sl-bru');
const kalla = async (queryStringParameters, auka = {}) => { UT = []; return F._innra(Object.assign({ httpMethod: 'GET', headers: {}, queryStringParameters }, auka)); };

test('teikn-mynd: kakan hub_user fer áfram (ekkert annað), mynd kemur til baka óbreytt', async () => {
  const r = await kalla({ f: 'teikn-mynd', url: '2009-12-03_1.tif.info', staerd: '400', _hubtoki: '1.ab' }, { headers: { cookie: 'annad=1; hub_user=abc.def; fleira=2' } });
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers['content-type'], 'image/jpeg');
  assert.deepEqual(Buffer.from(r.body, 'base64'), SVAR.body);
  assert.equal(UT.length, 1);
  assert.equal(UT[0].url, 'https://slokkvitaeki.netlify.app/.netlify/functions/teikn-mynd?url=2009-12-03_1.tif.info&staerd=400');
  assert.deepEqual(UT[0].opts.headers, { cookie: 'hub_user=abc.def' });
});

test('teikn-mynd án stærðar fær smækkaða forskoðun', async () => {
  await kalla({ f: 'teikn-mynd', url: 'x.info' });
  assert.match(UT[0].url, /staerd=1600/);
});

test('án innskráningar svarar Slökkvitæki 401 og það skilar sér — brúin opnar ekkert', async () => {
  SVAR = { status: 401, type: 'application/json', body: Buffer.from('{"error":"innskráning"}') };
  const r = await kalla({ f: 'landnr', leit: 'Efstaland 26' });
  assert.equal(r.statusCode, 401);
  assert.equal(UT[0].opts.headers.cookie, undefined);
});

test('husmynd er POST með meginmálinu; rangar leiðir og önnur föll fara ekkert út', async () => {
  SVAR = { status: 200, type: 'application/json', body: Buffer.from('{"ok":true}') };
  await kalla({ f: 'husmynd' }, { httpMethod: 'POST', body: '{"address":"Efstaland 26"}' });
  assert.equal(UT[0].url, 'https://slokkvitaeki.netlify.app/api/husmynd');
  assert.equal(UT[0].opts.body, '{"address":"Efstaland 26"}');
  for (const [q, m, code] of [[{ f: 'email-send' }, 'GET', 400], [{ f: '__proto__' }, 'GET', 400], [{}, 'GET', 400], [{ f: 'husmynd' }, 'GET', 405], [{ f: 'landnr' }, 'POST', 405]]) {
    const r = await kalla(q, { httpMethod: m });
    assert.equal(r.statusCode, code, JSON.stringify(q));
    assert.equal(UT.length, 0);
  }
});

test('panillinn kallar hvergi beint á föll Slökkvitækis', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'verkstadur.js'), 'utf8');
  assert.doesNotMatch(src, /fetch\(\s*SLOKK/);
  assert.doesNotMatch(src, /SLOKK \+ '\/(\.netlify|api)\//);
});
