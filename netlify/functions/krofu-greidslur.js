// krofu-greidslur.js — síðustu greiðslur úr Payday fyrir Kröfu yfirlit (lítill dálkur til hægri).
//
//   GET /api/krofu-greidslur?n=6
//     → { rows: [{ tilvisun, customer_name, upphaed_total, greidsla_date, banki:{amount,date,text}|null }], n, generated_at }
//
// Agnar 20.10.2026: „bæta við svo við sjáum síðustu payday greiðslur, dagsetningu og upphæð í frekar litlum dálk til hægri".
// Heimild: `invoices` með source='payday' OG status='PAID' (Payday-API skilar enskum hástöfum) — nýjasta greiðsludagsetning fyrst.
// Kreditreikningar (CREDIT) eru EKKI greiðslur (sjá minni: kreditreikningur ≠ greiðsla) og Landsbanka-kröfur ekki heldur —
// þetta eru greiðslur sem Payday sjálft skráir. Lesið eingöngu; engin skrif.

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function cors() { return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type' }; }
function json(statusCode, body) {
  return { statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors() }, body: JSON.stringify(body) };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });

  const qs = event.queryStringParameters || {};
  const n = Math.min(20, Math.max(1, parseInt(qs.n, 10) || 6));
  const url = SUPABASE_URL + '/rest/v1/invoices'
    + '?select=tilvisun,customer_name,upphaed_total,greidsla_date,kt_greidanda'
    + '&source=eq.payday&status=eq.PAID&greidsla_date=not.is.null&upphaed_total=not.is.null'
    + '&order=greidsla_date.desc,tilvisun.desc&limit=' + n;
  try {
    const r = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY } });
    if (!r.ok) return json(502, { error: 'Supabase ' + r.status });
    const hra = await r.json();
    // 05.12.2026 (Agnar: „tengir við Bókhald … bætir við checkmark þegar atriði eru tengd"): hver greiðsla parast við
    // innborgun í bok_bankafaerslur (sama kt, upphæð innan vikmarka, ±10 d frá greiðsludegi) — sama regla og Kröfu yfirlit
    // (_krofu-flokkun.bankaTenging). Bilar lesturinn fá raðirnar banki:null og listinn birtist eins og áður.
    let tenging = new Map();
    try {
      const dags = hra.map((x) => String(x.greidsla_date).slice(0, 10)).sort();
      if (dags.length) {
        const fra = new Date(Date.parse(dags[0]) - 12 * 864e5).toISOString().slice(0, 10);
        const til = new Date(Date.parse(dags[dags.length - 1]) + 12 * 864e5).toISOString().slice(0, 10);
        const br = await fetch(SUPABASE_URL + '/rest/v1/bok_bankafaerslur?select=id,bokunardagur,motadili,motadili_kt,skyring,skyring_greidslu,tilvisunarnr,upphaed'
          + '&felag=eq.brunaholf&upphaed=gt.0&bokunardagur=gte.' + fra + '&bokunardagur=lte.' + til + '&limit=1000',
          { headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY } });
        if (br.ok) {
          const K = require('./_krofu-flokkun.js');
          tenging = K.bankaTenging({
            greidd: hra.map((x, i) => ({ lykill: 'r' + i, kt: String(x.kt_greidanda || '').replace(/\D/g, ''), amount: Number(x.upphaed_total) || 0, greidsla_date: x.greidsla_date })),
            ogreidd: [],
            innborganir: K.bankaInnborganir(await br.json(), []),
          }).greidd;
        }
      }
    } catch (_) { tenging = new Map(); }
    const rows = hra.map((x, i) => {
      const b = tenging.get('r' + i);
      return {
        tilvisun: x.tilvisun == null ? null : String(x.tilvisun),
        customer_name: x.customer_name || '',
        upphaed_total: Number(x.upphaed_total) || 0,
        greidsla_date: x.greidsla_date,
        banki: b ? { amount: b.amount, date: b.date, text: b.text, samanlogd: b.samanlogd || 0 } : null,
      };
    });
    return json(200, { rows, n, generated_at: new Date().toISOString() });
  } catch (e) {
    return json(502, { error: String((e && e.message) || e) });
  }
};

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'krofu-greidslur' }); }
