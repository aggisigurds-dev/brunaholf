// teya-banki.js — GET /api/teya-banki: Teya-uppgjör á móti innborgunum á bankareikning (16.12.2026, verk 12ba9ff2).
// Lesaðeins. Skilar samtölum, söludögum sem eru ekki komnir í banka og síðustu 30 söludögunum.
'use strict';
const T = require('./_teya-banki');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function allt(tafla, qs) {
  const ut = [];
  const eitt = /(^|&)limit=/.test(qs);
  for (let fra = 0; ; fra += 1000) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${tafla}?${qs}${eitt ? '' : `&limit=1000&offset=${fra}`}`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
    if (!r.ok) throw new Error(tafla + ' ' + r.status);
    const sida = await r.json();
    ut.push(...sida);
    if (eitt || sida.length < 1000) return ut;
  }
}

const json = (statusCode, body) => ({ statusCode, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': 'https://slokkvitaeki.netlify.app', 'access-control-allow-headers': 'x-hub-toki' }, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return json(204, {});
  if (event.httpMethod !== 'GET') return json(405, { error: 'Aðferð ekki leyfð' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });
  try {
    const r = await T.lesa(allt);
    const nyjust = r.dagar.slice(-30);
    const eldri = r.dagar.slice(0, -30).filter((x) => x.stada !== 'greitt');
    return json(200, { yfirlit: r.yfirlit, dagar: [...eldri, ...nyjust].reverse() });
  } catch (e) {
    return json(502, { error: String((e && e.message) || e).slice(0, 200) });
  }
};

// ── Vörður: innskráning eða tíma-tóki appsins (sjá _vord.js) ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'teya-banki', krefst: true }); }
