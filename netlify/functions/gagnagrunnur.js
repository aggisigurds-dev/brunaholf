// gagnagrunnur.js — Gagnagrunnur-flipinn: stemmir Excel-reikningsyfirlit á móti kerfinu, per ár.
//   GET /api/gagnagrunnur → { ar: [ { ar, excel_reikn, excel_kredit, kerfi_reikn, k_uttekt, k_bud,
//     k_brunak, k_ovisst, kerfi_tengt, skyrslur, hlekkir_daudir, hlekkir_lifandi, hlekkir_oprofad,
//     alls_skjol, full_par, par_med_taekjatolu, samraemi_taeki, vantar_i_kerfi } ] }
// Les view v_gagnagrunnur (sql: v_gagnagrunnur migration). Aðeins samtölur — engin kúnnagögn.
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/v_gagnagrunnur?select=*&order=ar.asc`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    });
    if (!r.ok) return json(502, { error: 'view ' + r.status, detail: (await r.text()).slice(0, 200) });
    const rows = await r.json();
    return json(200, { ar: Array.isArray(rows) ? rows : [] });
  } catch (e) { return json(500, { error: String(e.message || e) }); }
};

function cors() { return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type' }; }
function json(statusCode, payload) { return { statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors() }, body: JSON.stringify(payload) }; }
