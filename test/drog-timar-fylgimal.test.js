// Fylgimál úr yfirferð drog-timar (15.11.2026): (1) síðuskiptur lestur Kröfu yfirlits ber einkvæma röðun,
// (2) netföng með + og & eru kóðuð í in.()-listanum. Gerviþjónn — ekkert fer í lifandi grunn.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const BRU = require('../netlify/functions/krofu-yfirlit-bru.js');
const CU = require('../netlify/functions/customer.js');

const slodir = [];
let GOGN = {};
global.fetch = async (url, opts = {}) => {
  assert.equal(String(opts.method || 'GET').toUpperCase(), 'GET', 'prófið má aðeins lesa');
  const u = new URL(url);
  u.sidulestur = !!(opts.headers && opts.headers.Range);
  slodir.push(u);
  const rows = GOGN[u.pathname.split('/').pop()] || [];
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => rows, text: async () => '' };
};

test('allir síðuskiptir lestrar Kröfu yfirlits bera einkvæma röðun', async () => {
  GOGN = {}; slodir.length = 0;
  const r = await BRU._innra({ httpMethod: 'GET', queryStringParameters: {} });
  assert.equal(r.statusCode, 200, r.body);
  const lyklar = { krofur_yfirlit_meta: 'inv_key.asc', pricing_guide: 'worksite_name.asc' };
  const lesnar = new Set();
  for (const u of slodir.filter((x) => x.sidulestur)) {
    const tafla = u.pathname.split('/').pop();
    lesnar.add(tafla);
    assert.equal(u.searchParams.get('order'), lyklar[tafla] || 'id.asc', tafla);
  }
  assert.equal(lesnar.size, 7);
});

test('netföng með + og & brjóta ekki síuna á síðasta pósti', async () => {
  GOGN = { customers_base: [{ id: 1, kennitala: null, contact_email: 'a+b&c@x.is' }], fyrirtaeki: [{ id: 2, nafn: 'S', netfang: 'venjulegt@x.is' }] };
  slodir.length = 0;
  const r = await CU._innra({ httpMethod: 'GET', queryStringParameters: { base: '1' } });
  assert.equal(r.statusCode, 200, r.body);
  const post = slodir.find((u) => u.pathname.endsWith('email_digest'));
  assert.equal(post.searchParams.get('sender_email'), 'in.("a+b&c@x.is","venjulegt@x.is")');
  assert.equal(post.searchParams.get('limit'), '200');
});
