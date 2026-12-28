// ?fresh=1 endurreiknar svið. Það kastaði „P is not defined" á lifandi vef (17.12.2026), svo mælarnir sátu á gömlu minni.
const test = require('node:test');
const assert = require('node:assert');

test('endurreikningur sviðs skilar 200 en kastar ekki', async () => {
  process.env.SUPABASE_URL = 'http://supabase.prof';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof';
  delete process.env.ANTHROPIC_API_KEY;
  const gamla = globalThis.fetch;
  globalThis.fetch = async () => new Response('[]', { status: 200, headers: { 'content-type': 'application/json', 'content-range': '0-0/0' } });
  try {
    const fall = require('../netlify/functions/svid-status.js');
    const handler = fall._innra || fall.handler;
    const r = await handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { svid: 'por', fresh: '1' } });
    assert.strictEqual(r.statusCode, 200);
    assert.strictEqual(JSON.parse(r.body).cached, false);
  } finally { globalThis.fetch = gamla; }
});
