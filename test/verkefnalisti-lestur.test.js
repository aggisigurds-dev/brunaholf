// Verkefnalistinn stóð í limit=500 meðan verkin voru orðin 727: öll slepptu og elstu kláruðu hurfu þegjandi (25.12.2026).
// Keyrsla: node --test test/verkefnalisti-lestur.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
const ALLS = 1203;
let KOLL = [], BRESTUR = null;
globalThis.fetch = async (input, init = {}) => {
  const slod = String(input), range = (init.headers || {}).Range || '';
  KOLL.push({ slod, range });
  if (BRESTUR && range.startsWith(BRESTUR + '-')) return { ok: false, status: 503, text: async () => 'x', json: async () => ({}), headers: { get: () => '' } };
  let radir = Array.from({ length: ALLS }, (_, i) => ({ id: i, updated_at: '2026-12-25T00:00:00Z' }));
  if (range) { const [a, b] = range.split('-').map(Number); radir = radir.slice(a, b + 1); }
  if (/limit=1(&|$)/.test(slod)) radir = radir.slice(0, 1);
  return { ok: true, status: 200, json: async () => radir, text: async () => '', headers: { get: () => '0-0/' + ALLS } };
};
const { _innra } = require('../netlify/functions/verkefnalisti');
const saekja = (q) => { KOLL = []; return _innra({ httpMethod: 'GET', queryStringParameters: q || {}, headers: {} }); };

test('öll verkin koma, hvert um sig einu sinni, þótt þau séu fleiri en ein síða', async () => {
  const r = await saekja();
  const t = JSON.parse(r.body).tasks;
  assert.equal(r.statusCode, 200);
  assert.equal(new Set(t.map((x) => x.id)).size, ALLS);
  assert.equal(t.length, ALLS);
  assert.ok(KOLL.every((k) => /id\.asc/.test(k.slod)), 'einkvæm röðun, annars lendir röð á tveimur síðum');
});

test('bregðist ein síða kemur villa en ekki hálfur listi', async () => {
  BRESTUR = 500;
  const r = await saekja();
  BRESTUR = null;
  assert.equal(r.statusCode, 500);
});

test('stimpillinn er eitt lítið kall og ber fjölda og nýjustu breytingu', async () => {
  const r = await saekja({ stimpill: '1' });
  assert.equal(JSON.parse(r.body).stimpill, ALLS + '|2026-12-25T00:00:00Z');
  assert.equal(KOLL.length, 1);
});

test('síðan spyr um stimpil á undan listanum og sækir listann samt á 5 mínútna fresti', () => {
  const h = fs.readFileSync(path.join(__dirname, '..', 'verkefnalisti.html'), 'utf8');
  assert.match(h, /setInterval\(uppfaera, 45000\)/);
  assert.match(h, /st === sidastiStimpill && Date\.now\(\) - sidastSott < 300000/);
});
