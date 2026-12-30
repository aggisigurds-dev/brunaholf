// payday-skjol.js — afrit Payday-reikninga og fylgiskjala (Efnislistar o.fl.) sem payday-skjol-background sótti (11.12.2026).
//
//   GET /api/payday-skjol?kt=520417-2300   → { skjol: [...] } reikningar + fylgiskjöl greiðandans (án merkjaraða)
//   GET /api/payday-skjol?invoice=123      → sama fyrir einn reikning (invoices.id)
//   GET /api/payday-skjol?skra=<id>        → 302 á 5 mín undirritaða slóð í lokaða bucketinum payday-skjol
//   GET /api/payday-skjol?stada=1          → app_kv['payday_skjol'] + talning per tegund
// Les aðeins. Bucketinn er lokaður; skrár opnast eingöngu um undirritaða slóð héðan.
'use strict';
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = 'payday-skjol';
const sbH = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` };
const cors = () => ({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' });
const json = (s, p) => ({ statusCode: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors() }, body: JSON.stringify(p) });
const DALKAR = 'id,invoice_id,tilvisun,kt,customer_name,utgafudagur,tegund,skraarnafn,mime,staerd,saekt_at';

async function sb(path) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: sbH });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}
const ktMynd = (kt) => { const d = String(kt || '').replace(/\D/g, ''); return d.length === 10 ? [d, d.slice(0, 6) + '-' + d.slice(6)] : []; };

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };
  if (event.httpMethod !== 'GET') return json(405, { error: 'GET only' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env vantar' });
  const q = event.queryStringParameters || {};
  try {
    if (q.skra) {
      const id = parseInt(q.skra, 10);
      if (!id) return json(400, { error: 'skra=<id> vantar' });
      const [r] = await sb(`payday_skjol?select=storage_path,skraarnafn,tegund&id=eq.${id}&limit=1`);
      if (!r || r.tegund === 'kannad') return json(404, { error: 'Skráin fannst ekki' });
      const s = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/${BUCKET}/${r.storage_path.split('/').map(encodeURIComponent).join('/')}`, {
        method: 'POST', headers: { ...sbH, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 300 }),
      });
      const j = await s.json().catch(() => ({}));
      if (!s.ok || !j.signedURL) return json(502, { error: 'Gat ekki opnað skrána' });
      return { statusCode: 302, headers: { Location: `${SUPABASE_URL}/storage/v1${j.signedURL}`, 'Cache-Control': 'no-store', ...cors() }, body: '' };
    }
    if (q.stada) {
      const [kv] = await sb(`app_kv?select=value,updated_at&key=eq.payday_skjol&limit=1`);
      const rows = await sb(`payday_skjol?select=tegund,kt,staerd&limit=20000`);
      const t = {}; for (const r of rows) t[r.tegund] = (t[r.tegund] || 0) + 1;
      const kannadMed = rows.filter((r) => r.tegund === 'kannad' && Number(r.staerd) > 0).length;
      return json(200, { keyrsla: kv ? kv.value : null, uppfaert: kv ? kv.updated_at : null, talning: t, reikningar_med_fylgiskjol: kannadMed });
    }
    let filt = '';
    if (q.invoice) { const id = parseInt(q.invoice, 10); if (!id) return json(400, { error: 'invoice=<id>' }); filt = `invoice_id=eq.${id}`; }
    else if (q.kt) { const k = ktMynd(q.kt); if (!k.length) return json(400, { error: 'kt þarf 10 tölustafi' }); filt = `kt=in.(${k.join(',')})`; }
    else return json(400, { error: 'kt, invoice, skra eða stada vantar' });
    const skjol = await sb(`payday_skjol?select=${DALKAR}&${filt}&tegund=neq.kannad&order=utgafudagur.desc,tilvisun.desc,tegund.desc&limit=2000`);
    return json(200, { skjol: skjol.map((s) => ({ ...s, url: '/api/payday-skjol?skra=' + s.id })) });
  } catch (e) { return json(500, { error: String((e && e.message) || e) }); }
};

// ── Vörður: innskráning (hub_user) eða tóki — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'payday-skjol' }); }
