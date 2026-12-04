// ajour-kragar.js — kragar sem voru skráðir í Ajour, per verkstað og mánuð (Agnar 04.12.2026).
//
// Kragar eru rukkaðir aukalega sem efni á tímaverkum. Efnislistinn (Gerð reikninga) les þetta og varar við ef
// kragar úr Ajour eru ekki komnir í efnið; takki setur þá inn á verðskrárverði. Ekkert er skrifað hér.
//
//   GET /api/ajour-kragar  → { kragar: { 'verk|YYYY-MM': { stk:{'Kragi 55mm':{n,price}}, ovist:[{texti,sn,staerd}], alls } } }
//
// Aðeins kláraðar skráningar (Done). Mánuður = hakdagur, annars framkvæmdardagur (sama og NLSH-uppgjörið).
// Landspítalinn er undanskilinn: þar eru einingaverð og kragar ekki rukkaðir sem efni.

const K = require('./_kragar.js');
const MATERIALS = require('../../js/gr-materials.js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = () => ({ apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` });
const SLEPPA = /nlsh|landssp[ií]tal/i;

async function sb(path) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: H(), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return r.json();
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });
  try {
    const sel = 'select=serial_number,project_name,subject,category_group,checked_date,execution_date';
    const [a, b, aliases] = await Promise.all([
      sb(`ajour_registrations?${sel}&registration_status=eq.Done&or=(subject.ilike.*krag*,subject.ilike.*collar*)&order=serial_number.asc,project_name.asc&limit=5000`),
      sb(`ajour_registrations?${sel}&registration_status=eq.Done&category_group=ilike.*krag*&order=serial_number.asc,project_name.asc&limit=5000`),
      sb('project_aliases?select=canonical_name,alias').catch(() => []),
    ]);
    const sed = new Set(); const rows = [];
    for (const r of [...a, ...b]) {
      if (SLEPPA.test(r.project_name || '')) continue;
      const key = `${r.serial_number}|${r.project_name}`; if (sed.has(key)) continue; sed.add(key); rows.push(r);
    }
    const alias = {}; for (const x of aliases || []) if (x && x.alias) alias[x.alias] = x.canonical_name;
    return json(200, { kragar: K.flokka(rows, alias, MATERIALS), skraningar: rows.length });
  } catch (e) {
    return json(502, { error: e.message });
  }
};

function cors() { return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type' }; }
function json(statusCode, payload) { return { statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors() }, body: JSON.stringify(payload) }; }

{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'ajour-kragar' }); }
