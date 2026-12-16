// Próf: villur frá vélmennum eru ekki skráðar (16.12.2026, Verkefnalisti a66d3547). Keyrsla: node --test test/villur-velmenni.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
const SKRIF = [];
globalThis.fetch = async (url, init = {}) => {
  if ((init.method || 'GET') === 'POST') SKRIF.push(String(url));
  return { ok: true, status: 201, json: async () => [] };
};
const V = require('../netlify/functions/villur');
const senda = async vafri => {
  SKRIF.length = 0;
  const r = await V._innra({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ uppruni: 'slokkvitaeki', tegund: 'audlind', skilabod: 'Náði ekki í img', vafri }) });
  return { status: r.statusCode, j: JSON.parse(r.body), skrif: SKRIF.filter(u => u.endsWith('/rest/v1/villur')).length };
};

test('Google Read Aloud (vafrinn á villu #31) → 200 og ekkert skráð', async () => {
  const r = await senda('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36 (compatible; Google-Read-Aloud; +https://support.google.com/webmasters/answer/1061943)');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.skrif, 0);
});

test('venjulegur sími og prófunarvafri eru skráð eins og áður', async () => {
  for (const vafri of ['Mozilla/5.0 (Linux; Android 16; SM-S948B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36', 'Mozilla/5.0 (Windows NT 10.0) HeadlessChrome/158.0.0.0', '']) {
    const r = await senda(vafri);
    assert.strictEqual(r.skrif, 1, vafri || 'án vafra');
  }
});
