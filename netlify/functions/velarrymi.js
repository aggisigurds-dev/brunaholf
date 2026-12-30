// velarrymi.js — Slökkvitæki-mælarnir í Vélarrými (afkastavakt.html).
//
//   GET /api/velarrymi → { ok, dagar, sidur: { <mælir>: { n, ms, gn, grunnur, sidast } } }
//
// Fram til 17.12.2026 sóttu allir 15 mælarnir forsíðu appsins og sýndu því sömu töluna undir 15 nöfnum. Síða innan
// appsins verður ekki mæld héðan (annað lén, enginn aðgangur), en appið skráir sjálft hvenær gögn hverrar síðu eru
// komin í alvöru flipa notenda (hradamaelingar, patch 387). ms = miðgildi síðustu 30 daga, grunnur = miðgildi 60 daga
// þar á undan. Engin mæling → n: 0, aldrei ágiskun. Mælirinn horfir 5 s fram, svo tala nálægt 5000 er „minnst".
'use strict';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DAGAR = 30, GRUNN_DAGAR = 90, LAGMARK_GRUNNUR = 3;

// Mælir → sýnarheiti appsins (location.hash án auðkenna; sjá slóðaheiti í patch 218).
const SIDUR = {
  verkbord: ['bord', 'verkbord', 'verkefni'],
  sala: ['sala'],
  afgreidsla: ['counter', 'afgreidsla'],
  verkstaedi: ['workshop', 'verkstaedi'],
  vorur: ['vorur'],
  arsskodun: ['arsskodun'],
  brunakerfi: ['brunakerfi'],
  rekstrarfelog: ['rekstrarfelog'],
  allir: ['allir-vidsk'],
  drog: ['drog'],
  thjonustuverkstaedi: ['thjonustu-verkstaedi', 'thjonustuverkstaedi'],
  krofuyfirlit: ['krofu-yfirlit'],
  hreyfingarlisti: ['hreyfingarlisti'],
  birgdir: ['birgdir'],
  geymsla: ['geymsla'],
};

function midgildi(a) {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
}

function samantekt(radir, nu) {
  const skil = nu - DAGAR * 864e5;
  const ut = {};
  for (const [lykill, syn] of Object.entries(SIDUR)) {
    const minar = radir.filter((r) => syn.includes(r.syn) && Number(r.rest_sidast_ms) > 0);
    const nyjar = minar.filter((r) => Date.parse(r.at) >= skil);
    const eldri = minar.filter((r) => Date.parse(r.at) < skil);
    ut[lykill] = {
      n: nyjar.length,
      ms: midgildi(nyjar.map((r) => Number(r.rest_sidast_ms))),
      gn: eldri.length,
      grunnur: eldri.length >= LAGMARK_GRUNNUR ? midgildi(eldri.map((r) => Number(r.rest_sidast_ms))) : null,
      sidast: minar.reduce((a, r) => (r.at > a ? r.at : a), '') || null,
    };
  }
  return ut;
}

const HAUS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
  'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,OPTIONS' };
const json = (statusCode, obj) => ({ statusCode, headers: HAUS, body: JSON.stringify(obj) });

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: HAUS, body: '' };
  if (event.httpMethod !== 'GET') return json(405, { error: 'GET only' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });
  try {
    const nu = Date.now();
    const syn = Object.values(SIDUR).flat().join(',');
    const fra = new Date(nu - GRUNN_DAGAR * 864e5).toISOString();
    const radir = [];
    for (let off = 0; off < 20000; off += 1000) {            // PostgREST skilar mest 1000 röðum í kalli
      const r = await fetch(`${SUPABASE_URL}/rest/v1/hradamaelingar?select=at,syn,rest_sidast_ms&rest_n=gt.0&at=gte.${fra}&syn=in.(${syn})&order=at.desc,id.desc&limit=1000&offset=${off}`,
        { headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${SUPABASE_KEY}` } });
      if (!r.ok) throw new Error('Supabase ' + r.status);
      const sida = await r.json();
      radir.push(...sida);
      if (sida.length < 1000) break;
    }
    return json(200, { ok: true, dagar: DAGAR, sidur: samantekt(radir, nu) });
  } catch (e) {
    return json(502, { error: String(e.message || e) });
  }
};
exports.SIDUR = SIDUR;
exports.samantekt = samantekt;

// ── Vörður (innskráning hub_user eða tóki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'velarrymi' }); }
