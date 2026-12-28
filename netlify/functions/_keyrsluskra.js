// _keyrsluskra.js — ein lína í automation_runs fyrir áætluð störf, svo dagleg heilsa sjái að þau keyri.
// Systurskrá: slokkvitaeki/netlify/functions/_keyrsluskra.cjs.
//   skra('starf', { status, detail, started_at, source, sjaldan })
// sjaldan = klst.: starf sem keyrir oft á dag skráir árangur aðeins þegar síðasta lína er eldri en það (eða var villa).
// Villa er alltaf skráð. Skráningin fellir aldrei keyrsluna.
'use strict';

async function skra(starf, { status = 'success', detail = null, started_at, source = 'netlify', sjaldan = 0 } = {}) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return false;
  const h = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  const nu = new Date().toISOString();
  try {
    if (sjaldan && status === 'success') {
      const r = await fetch(`${url}/rest/v1/automation_runs?job_name=eq.${encodeURIComponent(starf)}&select=status,finished_at&order=finished_at.desc.nullslast&limit=1`, { headers: h });
      const sid = r.ok ? (await r.json())[0] : null;
      if (sid && sid.status === 'success' && Date.now() - Date.parse(sid.finished_at) < sjaldan * 3600000 - 60000) return false;
    }
    const r = await fetch(`${url}/rest/v1/automation_runs`, {
      method: 'POST', headers: { ...h, Prefer: 'return=minimal' },
      body: JSON.stringify({ job_name: starf, status, detail: detail == null ? null : String(detail).slice(0, 500), source, started_at: started_at || nu, finished_at: nu }),
    });
    return !!r.ok;
  } catch (e) {
    console.error('[keyrsluskra]', starf, String((e && e.message) || e));
    return false;
  }
}

module.exports = { skra };
