// timagreining-meta.js — Yfirferð á frávikum Tímagreiningar (13.12.2026).
// Agnar: „vil síðan geta flett á milli verka sem eru í vinnslu eða stemma ekki og að geta leiðrétt. Og merkt í lagi."
// Ein röð per frávik (úr „Gleymt að rukka?" eða „Rukkað vs Tímavera"): staða (i_vinnslu|i_lagi) + athugasemd (nota).
// Breytir ENGU í undirliggjandi gögnum (Tímavera, drög, reikningar) — þetta er aðeins yfirferðarminnið, eins og
// krofur_yfirlit_meta er fyrir Kröfu yfirlit. Lykill: '<ár>|g|<verkstaður>|<mánuður>' eða '<ár>|c|<verkstaður>'.
//
//   GET  /api/timagreining-meta?ar=2026                       → { rows:[{lykill,stada,nota,by,at}] }
//   POST /api/timagreining-meta  { lykill, ar, stada, nota, by } → { ok, meta }

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });

  if (event.httpMethod === 'POST') return save(event);
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });

  const ar = parseInt((event.queryStringParameters || {}).ar, 10) || new Date().getFullYear();
  const r = await sb(`timagreining_meta?select=lykill,stada,nota,by,at&ar=eq.${ar}`);
  if (!r.ok) return json(502, { error: `lestur: ${r.status} ${(await r.text()).slice(0, 200)}` });
  return json(200, { ar, rows: await r.json() });
};

async function save(event) {
  let body; try { body = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { error: 'Ógilt JSON' }); }
  const lykill = String(body.lykill || '').trim().slice(0, 200);
  if (!lykill) return json(400, { error: 'lykill vantar' });
  const ar = parseInt(body.ar, 10); if (!ar) return json(400, { error: 'ar vantar' });
  const stada = body.stada === 'i_lagi' ? 'i_lagi' : 'i_vinnslu';
  const patch = {
    lykill, ar, stada,
    nota: body.nota ? String(body.nota).trim().slice(0, 1000) : null,
    by: body.by ? String(body.by).trim().slice(0, 40) : null,
    at: new Date().toISOString(),
  };
  const r = await fetch(`${SUPABASE_URL}/rest/v1/timagreining_meta?on_conflict=lykill`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
      'content-type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(patch),
  });
  if (!r.ok) return json(502, { error: `vista: ${r.status} ${(await r.text()).slice(0, 200)}` });
  const out = await r.json();
  return json(200, { ok: true, meta: out[0] || patch });
}

function sb(path) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
}
function cors() {
  return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
}
function json(statusCode, payload) { return resp(statusCode, JSON.stringify(payload), { 'content-type': 'application/json', ...cors() }); }
function resp(statusCode, body, headers) { return { statusCode, headers, body }; }

// ── Vörður (sama mynstur og timavera.js) ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'timagreining-meta' }); }
