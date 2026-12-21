// On-demand Teya Færsluskýrsla-sókn (POST /api/bok-teya action saekja_faerslur).
// Keyrsla: node --test test/bok-teya-pickup.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');

const handlerPath = require.resolve('../netlify/functions/bok-teya');

function hreinsaEnv() {
  delete process.env.TEYA_PICKUP_WEBHOOK_URL;
  delete process.env.TEYA_PICKUP_WEBHOOK_SECRET;
}

test('saekjaFaerslur: vantar URL eða secret → 503, enginn webhook kallaður', async () => {
  hreinsaEnv();
  delete require.cache[handlerPath];
  const { saekjaFaerslur } = require('../netlify/functions/bok-teya');
  const gamlFetch = global.fetch;
  let kall = 0;
  global.fetch = async () => { kall++; return { status: 200 }; };
  try {
    const a = await saekjaFaerslur('Próf');
    assert.strictEqual(a.statusCode, 503);
    assert.match(JSON.parse(a.body).error, /TEYA_PICKUP_WEBHOOK_URL/);
    process.env.TEYA_PICKUP_WEBHOOK_URL = 'https://example.test/hook';
    const b = await saekjaFaerslur('Próf');
    assert.strictEqual(b.statusCode, 503);
    assert.match(JSON.parse(b.body).error, /TEYA_PICKUP_WEBHOOK_SECRET/);
    assert.strictEqual(kall, 0);
  } finally {
    global.fetch = gamlFetch;
    hreinsaEnv();
  }
});

test('saekjaFaerslur: POST með Bearer og JSON-bol; 2xx → { ok: true }; annað → villa', async () => {
  process.env.TEYA_PICKUP_WEBHOOK_URL = 'https://example.test/teya-pickup';
  process.env.TEYA_PICKUP_WEBHOOK_SECRET = 'leyndarmal-prof';
  delete require.cache[handlerPath];
  const { saekjaFaerslur } = require('../netlify/functions/bok-teya');
  const gamlFetch = global.fetch;
  const koll = [];
  global.fetch = async (url, opt) => {
    koll.push({ url, opt });
    return { status: koll.length === 1 ? 204 : 500 };
  };
  try {
    const ok = await saekjaFaerslur('Lota (Claude)');
    assert.strictEqual(ok.statusCode, 200);
    assert.deepStrictEqual(JSON.parse(ok.body), { ok: true });
    assert.strictEqual(koll[0].url, 'https://example.test/teya-pickup');
    assert.strictEqual(koll[0].opt.method, 'POST');
    assert.strictEqual(koll[0].opt.headers['Content-Type'], 'application/json');
    assert.strictEqual(koll[0].opt.headers.Authorization, 'Bearer leyndarmal-prof');
    const bol = JSON.parse(koll[0].opt.body);
    assert.strictEqual(bol.source, 'brunaholf');
    assert.strictEqual(bol.triggered_by, 'Lota (Claude)');
    assert.match(bol.requested_at, /^\d{4}-\d{2}-\d{2}T/);
    assert.ok(!JSON.stringify(ok).includes('leyndarmal-prof'));

    const villa = await saekjaFaerslur('Lota (Claude)');
    assert.strictEqual(villa.statusCode, 502);
    assert.match(JSON.parse(villa.body).error, /svaraði 500/);
    assert.ok(!JSON.stringify(villa).includes('leyndarmal-prof'));
  } finally {
    global.fetch = gamlFetch;
    hreinsaEnv();
  }
});
