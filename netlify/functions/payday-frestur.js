// payday-frestur.js — greiðslufrestur á sendri kröfu Brunahólfs í Payday (31.12.2026).
//
//   POST /api/payday-frestur  { action:'athuga', nr | num | id, eindagi:'ÁÁÁÁ-MM-DD' }
//        → les aðeins: reikningurinn, núverandi eindagi, hvað myndi breytast, hvað stöðvar. Breytir engu.
//   POST /api/payday-frestur  { action:'veita', nr | num | id, eindagi, stadfest_nr, stadfest_upphaed, astaeda? }
//        → færir eindaga kröfunnar í bankanum. stadfest_nr og stadfest_upphaed eru númer og upphæð úr forskoðuninni.
//
// Til þess að Agnar geti beðið lotu um frest þegar hann er ekki við tölvu: lotan kemst ekki inn á Payday-vefinn
// (lykilorð), en þessi leið notar API-lykla félagsins sem þegar eru í Netlify. Reglurnar eru í _payday-frestur.js
// (sama skrá og í slokkvitaeki). Hver tilraun er skráð í agent_logs.
'use strict';
const pull = require('./payday-pull.js');
const F = require('./_payday-frestur.js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function payday(slod, opts = {}) {
  const haus = { Accept: 'application/json', Authorization: `Bearer ${await pull.getAccessToken()}`, 'Api-Version': pull.API_VERSION };
  if (opts.body) haus['Content-Type'] = 'application/json';
  return fetch(pull.API_BASE + slod, { method: opts.method || 'GET', headers: haus, body: opts.body ? JSON.stringify(opts.body) : undefined, signal: AbortSignal.timeout(20000) });
}

async function skra(rod) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/agent_logs`, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'content-type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ agent: 'payday-frestur', ...rod }), signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('agent_logs ' + r.status);
}

const { keyra } = F.smida({ felag: 'brunaholf', payday, skra });

const svar = (s, b) => ({ statusCode: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, body: JSON.stringify(b) });
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return svar(405, { error: 'POST aðeins' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return svar(500, { error: 'Supabase env vantar' });
  // Neyðarrofi varðarins opnar öll föll; þetta breytir kröfum og lokast þá í staðinn (sama og payday-senda).
  if (require('./_vord').SLOKKT) return svar(503, { error: 'Innskráningarvörðurinn er óvirkur, svo ekki er hægt að breyta kröfum héðan' });
  let body; try { body = JSON.parse(event.body || '{}'); } catch (_) { return svar(400, { error: 'Ógilt JSON' }); }
  // Nafnið í atburðaskránni kemur úr innskráningunni, aldrei frá kallanda.
  let nafn = null;
  try { const h = await require('./_vord').hver(event); nafn = h && !h.villa ? h.nafn : null; } catch (_) { /* hliðið hefur þegar hleypt inn */ }
  try { return svar(200, await keyra(body, nafn || 'óstaðfestur')); }
  catch (e) { return svar(e.status || 502, { error: String((e && e.message) || e).slice(0, 500), gate: (e && e.gate) || null }); }
};

// ── Vörður: STRANGT og aðeins stjórnandi. Fallið breytir kröfu í banka, svo óinnskráður fær 401 og aðrir 403 (sjá _vord.js) ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'payday-frestur', krefst: true, stjornandi: true }); }
