// company-mail-upphitun-background.js — SCHEDULED (netlify.toml, á 15 mín fresti á daginn).
// Reiknar /api/company-mail (póstmerkin á „Fyrirtæki í þjónustu") fyrirfram og skrifar svarið í app_kv,
// svo enginn notandi bíði eftir 5–6 s reikningi (verk 80e8e089). Les póst, skrifar aðeins skyndiminnið.
// Áætlunin situr á þessum -background tvíbura: Netlify svarar HTTP á áætluð föll með 403 og
// company-mail verður að vera áfram kallanlegt úr vafranum.
const _cm = require('./company-mail'); const reikna = _cm._innra || _cm.handler; // óvarinn handler — vörðurinn (_vord) er fyrir HTTP

// Bilun er alltaf skráð, árangur á 6 klst. fresti (68 keyrslur á dag myndu annars fylla automation_runs).
const { skra } = require('./_keyrsluskra');

// Þrjár villur í röð (heppnuð keyrsla eftir villu er alltaf skráð, svo röðin er rétt): grunnurinn er að líkindum undir álagi
// og þetta er þyngsta endurtekna fyrirspurnin. Þá er reynt einu sinni á klukkustund þar til það gengur.
const VILLUR_I_ROD = 3, HVILD_MS = 60 * 60 * 1000;
async function iHvild() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    const r = await fetch(`${url}/rest/v1/automation_runs?job_name=eq.company-mail-upphitun&select=status,finished_at&order=finished_at.desc.nullslast&limit=${VILLUR_I_ROD}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) return false;
    const l = await r.json();
    return l.length === VILLUR_I_ROD && l.every((x) => x.status === 'error') && Date.now() - Date.parse(l[0].finished_at) < HVILD_MS - 60000;
  } catch (_) { return false; }
}

exports.handler = async () => {
  if (await iHvild()) return { statusCode: 200, body: JSON.stringify({ ok: true, hvild: true }) };
  const started_at = new Date().toISOString();
  let villa = null, skrad = false;
  try {
    const res = await reikna({ _upphitun: true, httpMethod: 'GET', queryStringParameters: { fresh: '1' } }, {});
    let body = {};
    try { body = JSON.parse((res && res.body) || '{}'); } catch (_) {}
    if (!res || res.statusCode >= 400 || body.error) villa = body.error || ('HTTP ' + (res && res.statusCode));
    else if (body.saga_villa) { villa = body.saga_villa; skrad = true; }   // company-mail skráði hana sjálf
    else if (body.degraded) villa = 'skert svar: ' + body.degraded_reason;
  } catch (e) {
    villa = String((e && e.message) || e);
  }
  if (!skrad) await skra('company-mail-upphitun', { status: villa ? 'error' : 'success', detail: villa, source: 'schedule', started_at, sjaldan: 6 });
  return { statusCode: villa ? 500 : 200, body: JSON.stringify(villa ? { ok: false, villa } : { ok: true }) };
};
