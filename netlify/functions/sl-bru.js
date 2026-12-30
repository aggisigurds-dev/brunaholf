// sl-bru.js — brú á fjögur föll Slökkvitækis sem Verkstaðarpanillinn notar (16.12.2026, Verkefnalisti a66d3547).
//
// AF HVERJU: panillinn (js/verkstadur.js) kallaði beint á landnr, hus-upplysingar, husmynd og teikn-mynd á
// slokkvitaeki.netlify.app. Þau krefjast nú innskráningar og kakan fylgir ekki milli vefja (SameSite=Lax), svo öll
// svöruðu 401: auðir rammar í stað teikninga (849 af 905 hæðamyndum eru teikn-mynd-slóðir) og „Sækja aftur" skilaði engu.
//
// Hér fer hub_user-kakan ÁFRAM í sama fall (sama leyndarmál á báðum vefjum). Slökkvitæki ræður sjálft hver kemst inn:
// án kökunnar kemur 401 þaðan eins og áður. Enginn lykill eða tóki er myntaður hér.
//   GET  /api/sl-bru?f=teikn-mynd&url=…        GET /api/sl-bru?f=landnr&leit=…
//   GET  /api/sl-bru?f=hus-upplysingar&heimilisfang=…      POST /api/sl-bru?f=husmynd  { address }
'use strict';

const SLOKK = 'https://slokkvitaeki.netlify.app';
const LEIDIR = {
  'teikn-mynd': { slod: '/.netlify/functions/teikn-mynd', method: 'GET' },
  landnr: { slod: '/.netlify/functions/landnr', method: 'GET' },
  'hus-upplysingar': { slod: '/.netlify/functions/hus-upplysingar', method: 'GET' },
  husmynd: { slod: '/api/husmynd', method: 'POST' },
};
const HAMARK = 4.4 * 1024 * 1024;   // svar falls má vera 6 MB og base64 bætir þriðjungi við

const villa = (statusCode, error) => ({ statusCode, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, body: JSON.stringify({ error }) });

exports.handler = async (event) => {
  const q = Object.assign({}, event.queryStringParameters || {});
  const f = String(q.f || ''); delete q.f; delete q._hubtoki;
  const L = Object.prototype.hasOwnProperty.call(LEIDIR, f) ? LEIDIR[f] : null;
  if (!L) return villa(400, 'Óþekkt fall');
  if (event.httpMethod !== L.method) return villa(405, L.method + ' eingöngu');

  const h = event.headers || {};
  const kaka = (String(h.cookie || h.Cookie || '').match(/(?:^|;\s*)(hub_user=[^;]+)/) || [])[1];
  // Smámynd nægir panelnum; heil skönnun getur verið mörg MB.
  if (f === 'teikn-mynd' && !q.staerd) q.staerd = '1600';
  const qs = new URLSearchParams(q).toString();
  const hausar = {};
  if (kaka) hausar.cookie = kaka;
  if (L.method === 'POST') hausar['content-type'] = 'application/json';

  let r, buf;
  try {
    r = await fetch(SLOKK + L.slod + (qs ? '?' + qs : ''), {
      method: L.method, headers: hausar,
      body: L.method === 'POST' ? (event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || '{}') : undefined,
      signal: AbortSignal.timeout(9500),
    });
    buf = Buffer.from(await r.arrayBuffer());
  } catch (_) {
    return villa(502, 'Náði ekki í Slökkvitæki');
  }
  if (buf.length > HAMARK) return villa(413, 'Myndin er of stór');
  return {
    statusCode: r.status,
    headers: {
      'content-type': r.headers.get('content-type') || 'application/octet-stream',
      'cache-control': f === 'teikn-mynd' && r.ok ? 'private, max-age=86400' : 'no-store',
    },
    body: buf.toString('base64'),
    isBase64Encoded: true,
  };
};

// ── Vörður (Powerplan lota 13): skráning á þessum vef; aðgangurinn sjálfur er athugaður í falli Slökkvitækis ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'sl-bru' }); }
