// daily-health-background.js — SCHEDULED (netlify.toml, daglega 07:10).
//
// AF HVERJU ÞETTA ER TIL (19.09.2026):
// `daily-health.js` var skrifað til að segja Agnari þegar gagnaleiðsla fúnar eða
// samstilling klikkar. Það virkaði — og hefur aldrei sagt honum neitt, því í haus
// þess stóð: „Enginn tímaáætlun er skráð í netlify.toml". Það var byggt og aldrei
// tengt.
//
// Agnar sama dag: „Þetta er algjörlega klikkun að það sé ekki hægt að láta neitt
// virka lengur en í nokkrar klst." Fyrsta þurrkeyrsla á daily-health sýndi að
// hann hefur rétt fyrir sér og að kerfið VISSI það allan tímann:
//
//     🔴 Landsbankinn ledger 96 daga gömul
//     🔴 Redder efnisreikningar 8 daga gömul
//     🔴 Ajour — innskráning útrunnin (tvö störf)
//     🔴 Ajour skráningar 2 daga gamlar
//     🟠 tvö störf sem hafa aldrei keyrt
//
// Sjö raunveruleg vandamál sem enginn sá, af því vaktin var sofandi.
//
// ÁÆTLUNIN SITUR Á ÞESSUM TVÍBURA, EKKI Á daily-health SJÁLFU: Netlify svarar
// HTTP-beiðni á áætlað fall með 403, og daily-health verður að vera áfram
// kallanlegt (?dry=1 til að skoða án þess að senda). Sama mynstur og
// gmail-ingest-background.
//
// SENDIR AÐEINS ÞEGAR EITTHVAÐ ER AÐ. daily-health sendir ekki án ábendinga, svo
// dagur þar sem allt er í lagi er hljóður. Móttakandi ræðst af HEALTH_ALERT_TO í
// Netlify-umhverfinu — engin breyting á kóða þarf til að beina honum annað eða
// þagga hann (setjið HEALTH_ALERT_OFF=1).
const _dh = require('./daily-health'); const health = _dh._innra || _dh.handler; // lota 13: óvarinn handler — vörðurinn (_vord) er fyrir HTTP, ekki bein innri köll

const { skra } = require('./_keyrsluskra');

// 24.12.2026: vaktin sjálf skráir sig líka — annars sæist ekki að hún væri hætt.
exports.handler = async () => {
  const started_at = new Date().toISOString();
  const ut = await keyra();
  let b = {};
  try { b = JSON.parse(ut.body || '{}'); } catch (_) {}
  await skra('daily-health', { status: ut.statusCode >= 400 ? 'error' : 'success', started_at,
    detail: ut.statusCode >= 400 ? (b.error || '') + (b.message ? ': ' + (typeof b.message === 'string' ? b.message : JSON.stringify(b.message)) : '') : b.skipped || [b.summary, b.sent ? 'póstur sendur' : 'ekkert sent'].filter(Boolean).join(' · ') });
  return ut;
};

async function keyra() {
  if (process.env.HEALTH_ALERT_OFF === '1') {
    return { statusCode: 200, body: JSON.stringify({ ok: true, skipped: 'HEALTH_ALERT_OFF=1' }) };
  }
  const res = await health({ httpMethod: 'GET', queryStringParameters: { send: '1' }, headers: {} }, {});
  let body = {};
  try { body = JSON.parse((res && res.body) || '{}'); } catch (_) {}
  // 21.09.2026 (úttekt): þegar innra kallið bilar (EMAIL_FAILED = 502, eða önnur 4xx/5xx) má áætlaða keyrslan
  // ekki skrá sig „200 OK" í Netlify-loggnum — vaktin sem á að láta vita þagnaði þá sjálf án þess að nokkur sæi.
  const innerStatus = (res && res.statusCode) || 0;
  if (innerStatus >= 400 || body.ok === false) {
    console.error('[daily-health-background] vaktin mistókst:', innerStatus, body.error, body.message || '');
    return { statusCode: 500, body: JSON.stringify({ ok: false, sent: false, inner_status: innerStatus, error: body.error || ('daily-health ' + innerStatus), message: body.message || body.detail || null, summary: body.summary }) };
  }
  const fjoldi = Array.isArray(body.alerts) && body.sent ? body.alerts.length + (body.alerts.length === 1 ? ' ábending' : ' ábendingar') : null;
  return { statusCode: 200, body: JSON.stringify({ ok: body.ok !== false, sent: body.sent, summary: body.summary || fjoldi || 'engar ábendingar' }) };
}
