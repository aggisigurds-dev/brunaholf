// company-mail-upphitun-background.js — SCHEDULED (netlify.toml, á 15 mín fresti á daginn).
// Reiknar /api/company-mail (póstmerkin á „Fyrirtæki í þjónustu") fyrirfram og skrifar svarið í app_kv,
// svo enginn notandi bíði eftir 5–6 s reikningi (verk 80e8e089). Les póst, skrifar aðeins skyndiminnið.
// Áætlunin situr á þessum -background tvíbura: Netlify svarar HTTP á áætluð föll með 403 og
// company-mail verður að vera áfram kallanlegt úr vafranum.
const _cm = require('./company-mail'); const reikna = _cm._innra || _cm.handler; // óvarinn handler — vörðurinn (_vord) er fyrir HTTP

// Bilun er alltaf skráð, árangur á 6 klst. fresti (68 keyrslur á dag myndu annars fylla automation_runs).
const { skra } = require('./_keyrsluskra');

exports.handler = async () => {
  const started_at = new Date().toISOString();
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
  await skra('company-mail-upphitun', { status: villa ? 'error' : 'success', detail: villa, source: 'schedule', started_at, sjaldan: 6 });
  return { statusCode: villa ? 500 : 200, body: JSON.stringify(villa ? { ok: false, villa } : { ok: true }) };
};
