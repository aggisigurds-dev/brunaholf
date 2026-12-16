// app-state.js — cross-device state persistence for the hub.
//
// Stores the user's tab/button/UI state in app_kv so it follows them
// across browsers/devices instead of living only in localStorage.
//
//   GET  /api/app-state?key=hub_state   → { value, updated_at } or 404
//   POST /api/app-state                 body { key, value }

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const ALLOWED_KEYS = new Set([
  'hub_state',         // tabs + buttons + ui
  'kvittanir_templates',
  'multitool_settings', // ⚙️ Stillingar í Skjala-multitool (deilast milli vélanna 4)
  'ky_settings',        // Kröfu yfirlit: netfang bókara o.fl. sem allar vélar deila (05.09.2026)
  'cg_reports',         // Skýrslur (CG): notenda-skilgreindar skýrslur — sama eintak á öllum vélum (05.09.2026)
  // Mæting · verkstaðir: skýring við hverja röð (t.d. „veikur", „frí", „bíllinn
  // bilaði"). Lykill hverrar nótu er `YYYY-MM-DD|starfsmaður` og þær liggja undir
  // `value.ui`, svo `patch:{ui:{…}}` (hub_state_merge) skrifar EINA nótu í einu með
  // röð-læsingu — tvær vélar geta skrifað samtímis án þess að hvor yfirskrifi aðra.
  'maeting_notur',      // 23.09.2026 (Agnar: „texta lína hægra megin … vistist allstaðar")
  'timavera_gogn_syn',  // Tímavera · hrá gögn: tímabil, síur, röðun og sýn — eins á öllum vélum (11.12.2026, regla 15.10.2026)
  // Óvistuð drög (eyðublöð, brunakerfisskoðun, tilboð) — js/drog.js, eitt drag per value.ui[nafn] (16.12.2026).
  // Þau bera nöfn, heimilisföng og undirskrift: STRANGT hlið neðst, ólíkt hinum lyklunum.
  'bh_drog',
]);

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });

  if (event.httpMethod === 'GET') {
    const key = (event.queryStringParameters || {}).key || '';
    if (!ALLOWED_KEYS.has(key)) return json(400, { error: 'Unknown key' });
    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_kv?key=eq.${encodeURIComponent(key)}&select=value,updated_at`, {
      headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` },
    });
    if (!r.ok) return json(r.status, { error: (await r.text()).slice(0, 300) });
    const arr = await r.json();
    if (!arr.length) return json(404, { error: 'Not found' });
    return json(200, arr[0]);
  }

  if (event.httpMethod === 'POST') {
    let body;
    try { body = JSON.parse(event.body || '{}'); }
    catch { return json(400, { error: 'Invalid JSON' }); }
    const { key, value, patch } = body;
    if (!ALLOWED_KEYS.has(key)) return json(400, { error: 'Unknown key' });
    // Samstilling per lykil (05.09.2026): { key, patch:{ ui:{k:v|null}, top:{tabs:[…]} } } → RPC hub_state_merge
    // sameinar í EINNI færslu (row lock) svo 4 vélar yfirskrifi aldrei hver aðra. Skilar sameinaða gildinu.
    if (patch && typeof patch === 'object') {
      const rr = await fetch(`${SUPABASE_URL}/rest/v1/rpc/hub_state_merge`, {
        method: 'POST',
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_key: key, p_ui: (patch.ui && typeof patch.ui === 'object') ? patch.ui : {}, p_top: (patch.top && typeof patch.top === 'object') ? patch.top : {}, p_deep: (patch.deep && typeof patch.deep === 'object') ? patch.deep : {} }),
      });
      if (!rr.ok) return json(rr.status, { error: (await rr.text()).slice(0, 300) });
      const merged = await rr.json();
      return json(200, { value: merged, updated_at: new Date().toISOString(), merged: true });
    }
    if (value === undefined) return json(400, { error: 'Missing value' });

    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_kv?on_conflict=key`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify({ key, value, updated_at: new Date().toISOString() }),
    });
    if (!r.ok) return json(r.status, { error: (await r.text()).slice(0, 300) });
    const arr = await r.json();
    return json(200, arr[0] || { ok: true });
  }

  return json(405, { error: 'Method not allowed' });
};

function cors(){
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
  };
}
function json(statusCode, payload){ return resp(statusCode, JSON.stringify(payload), { 'content-type': 'application/json', ...cors() }); }
function resp(statusCode, body, headers){ return { statusCode, headers, body }; }

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
const erDrog = (event) => {
  if (event.httpMethod === 'GET') return (event.queryStringParameters || {}).key === 'bh_drog';
  const body = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || '{}');
  return JSON.parse(body).key === 'bh_drog';   // ólæsilegt meginmál → vörðurinn lokar (strangt)
};
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'app-state', krefst: erDrog }); }
