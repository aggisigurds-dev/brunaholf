// ms-ingest-background.js — SCHEDULED (netlify.toml, á 2 tíma fresti):
// sækir slokkvitaeki@brunaholf.is INBOX + SENT beint úr Microsoft Graph inn í
// email_digest, svo hólfið þurfi ekki lengur Thunderbird-brúna (luna-bridge) á
// skrifstofuvélinni. Sama mynstur og gmail-ingest-background.
//
// ⚠️ ENGIN gervigreind, ENGIN Claude-tókn — hrein Graph API → Supabase upsert
// (dedupe á message_id). Áætlunin situr á ÞESSUM -background tvíbura, EKKI á
// ms-ingest sjálfu: Netlify svarar HTTP á áætluð föll með 403, og ms-ingest
// verður að vera áfram HTTP-kallanlegt (bakfylling + endurlestur). Kallar innri
// handler ms-ingest beint (ekkert HTTP-hopp).
const _mi = require('./ms-ingest'); const ingest = _mi._innra || _mi.handler;

const MAILBOX = (process.env.MS_MAILBOX || 'slokkvitaeki@brunaholf.is').trim();
const JOBS = [
  { folder: 'inbox' },
  { folder: 'sent' },
];
const DAYS = 3; // lítill gluggi per keyrslu; upsert á message_id gerir skörun skaðlausa

async function logRun(status, detail) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  const now = new Date().toISOString();
  try {
    await fetch(`${url}/rest/v1/automation_runs`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ job_name: 'ms-ingest', status, detail: String(detail || '').slice(0, 500), source: 'schedule', started_at: now, finished_at: now }),
    });
  } catch (_) { /* best-effort — logging má aldrei fella innsogið */ }
}

exports.handler = async () => {
  const ran = [];
  for (const j of JOBS) {
    const qs = { account: MAILBOX, days: String(DAYS) };
    if (j.folder === 'sent') qs.folder = 'sent';
    try {
      const res = await ingest({ httpMethod: 'GET', queryStringParameters: qs }, {});
      let body = {};
      try { body = JSON.parse((res && res.body) || '{}'); } catch (_) {}
      ran.push({ folder: j.folder.toUpperCase(), ok: body.ok !== false, upserted: body.upserted || 0, nyir: body.nyir,
        error: body.ok === false ? (body.error || 'villa') : null });
    } catch (e) {
      ran.push({ folder: j.folder.toUpperCase(), ok: false, error: String((e && e.message) || e) });
    }
  }
  const bad = ran.filter((r) => !r.ok).length;
  const total = ran.reduce((n, r) => n + (r.upserted || 0), 0);
  // Skrá ÞAÐ SEM BARST, ekki það sem var sent (sama og gmail-ingest-background):
  // `nyir` er null ef talning brást → „?" fremur en tala sem lýgur.
  const oviss = ran.some((r) => r.ok && (r.nyir === null || r.nyir === undefined));
  const nyirAlls = ran.reduce((n, r) => n + (r.nyir || 0), 0);
  const sundurlidun = ran.map((r) => r.folder + ':' + (!r.ok ? 'villa' : (r.nyir === null || r.nyir === undefined) ? '?' : r.nyir)).join(' ');
  const villa = (ran.find((r) => !r.ok) || {}).error;
  await logRun(bad ? 'error' : 'ok',
    `${MAILBOX}: ${(oviss ? '?' : nyirAlls)} nýir · ${total} óbreyttir · ${sundurlidun}` + (villa ? ' · ' + String(villa).slice(0, 160) : ''));
  return { statusCode: 200, body: JSON.stringify({ ok: bad === 0, mailbox: MAILBOX, ran }) };
};

// ── Vörður: meðan engin áætlun er skráð í netlify.toml er fallið aðeins ræst yfir HTTP → innskráning eða tóki (STRANGT).
//    ÞEGAR ÁÆTLUNIN ER VIRKJUÐ: taktu þennan vörð af í sömu breytingu (áætluð köll bera hvorki köku né tóka, og Netlify
//    lokar þá sjálft á HTTP). test/strangt-hlid.test.js fellur ef annað er gert án hins. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'ms-ingest-background', krefst: true }); }
