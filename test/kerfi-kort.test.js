// kerfi-kort: búðarsala telst ekki „skjal án staðar“. Netið er hermt.
const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

const SPURT = [];
globalThis.fetch = async (input) => {
  const url = decodeURIComponent(String(input));
  SPURT.push(url);
  const radir = url.includes('v_kerfi_kort') ? [{ id: 1, n_unlinked: 3 }, { id: 2, n_unlinked: 1 }]
    : url.includes('vidskiptategund=eq.bud') ? [{ customer_base_id: 1 }, { customer_base_id: 1 }] : [];
  return { ok: true, status: 200, headers: new Headers({ 'content-range': '0-0/7' }), json: async () => radir, text: async () => '' };
};

const K = require('../netlify/functions/kerfi-kort');

test('kortið dregur búðarsölu frá ótengdum skjölum hvers viðskiptavinar', async () => {
  const r = await K._innra({ httpMethod: 'GET', queryStringParameters: {} });
  assert.deepEqual(JSON.parse(r.body).customers.map((c) => c.n_unlinked), [1, 1]);
});

test('heildartalan „án staðar“ sleppir búðarsölu en heldur skjölum án tegundar', async () => {
  SPURT.length = 0;
  await K._innra({ httpMethod: 'GET', queryStringParameters: { counts: '1' } });
  const q = SPURT.filter((u) => u.includes('customer_documents') && u.includes('fyrirtaeki_id=is.null'));
  assert.equal(q.length, 1);
  assert.match(q[0], /or=\(vidskiptategund\.is\.null,vidskiptategund\.neq\.bud\)/);
});
