// company-mail-upphitun-background.js — SCHEDULED (netlify.toml, á 15 mín fresti á daginn).
// Reiknar /api/company-mail (póstmerkin á „Fyrirtæki í þjónustu") fyrirfram og skrifar svarið í app_kv,
// svo enginn notandi bíði eftir 5–6 s reikningi (verk 80e8e089). Les póst, skrifar aðeins skyndiminnið.
// Áætlunin situr á þessum -background tvíbura: Netlify svarar HTTP á áætluð föll með 403 og
// company-mail verður að vera áfram kallanlegt úr vafranum.
const _cm = require('./company-mail'); const reikna = _cm._innra || _cm.handler; // óvarinn handler — vörðurinn (_vord) er fyrir HTTP

// Aðeins bilun er skráð (68 keyrslur á dag myndu annars fylla automation_runs); aldur raðarinnar
// company_mail_v2_365 í app_kv sýnir að upphitunin gengur.
async function skraBilun(detail) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  const now = new Date().toISOString();
  try {
    await fetch(`${url}/rest/v1/automation_runs`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ job_name: 'company-mail-upphitun', status: 'error', detail: String(detail || '').slice(0, 500), source: 'schedule', started_at: now, finished_at: now }),
    });
  } catch (_) { /* skráning má ekkert fella */ }
}

exports.handler = async () => {
  let villa = null;
  try {
    const res = await reikna({ httpMethod: 'GET', queryStringParameters: { fresh: '1' } }, {});
    let body = {};
    try { body = JSON.parse((res && res.body) || '{}'); } catch (_) {}
    if (!res || res.statusCode >= 400 || body.error) villa = body.error || ('HTTP ' + (res && res.statusCode));
    else if (body.degraded) villa = 'skert svar: ' + body.degraded_reason;
  } catch (e) {
    villa = String((e && e.message) || e);
  }
  if (villa) await skraBilun(villa);
  return { statusCode: villa ? 500 : 200, body: JSON.stringify(villa ? { ok: false, villa } : { ok: true }) };
};
