// daily-health.js — dagleg heilsu-samantekt á gagnaleiðslum (pipeline health).
//
// Segir eiganda (Agnari) þegar gagnaleiðsla verður gömul eða samstilling klikkar,
// svo hann þurfi ekki að opna 🌅 Dagurinn til að sjá það. Reiknar ábendingar
// og — AÐEINS þegar sérstaklega beðið um — sendir þær í tölvupósti.
//
//   GET /api/daily-health            → reikna + skila JSON. SENDIR ENGAN póst.
//   GET /api/daily-health?dry=1       → sama (skýrt þurr-keyrsla).
//   GET /api/daily-health?send=1      → reikna + SENDA póst (ef ábendingar > 0).
//   GET /api/daily-health?send=1&force=1 → senda ALLTAF (líka „allt í lagi").
//
// ÖRYGGI: fallið er sofandi (dormant). Án ?send=1 sendir það ALDREI póst — svo
// óvart-innslag á endapunktinn getur ekki sent tölvupóst. Enginn tímaáætlun er
// skráð í netlify.toml; Agnar skoðar með ?dry og ákveður svo hvort á að tímasetja.
//
// Heimildir:
//   • /api/data-sources-status  — ferskleiki per gagnaból (last_import/newest_real/
//     age_days/status). Reiknað server-hlið; sótt hér yfir HTTP.
//   • automation_runs / automation_jobs — nýjasta keyrsla per starf: villa, viðvörun
//     („warn") eða engin keyrsla innan marka starfsins (_starfaaetlun.js) = flöggun.
//   • /api/gmail-send  — sendir gegnum tengt Gmail-pósthólf (POST account/to/
//     subject/html) fyrir ?send=1. (Var /api/email-send/Resend — 403 á
//     eldklar.is-léninu sem er óstaðfest hjá Resend, sjá gmail-send.js.)

// gmail-send krefst innskráningar eða tíma-tóka frá 15.11.2026 — þjónn án köku sendir tókann (hub-adgangar.js).
const { POSTUR_HAUS, posturToki } = require('./hub-adgangar');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Móttakandi + sendandi eru env-stýrðir; sjálfgildi eru ekki leyndarmál.
// 18.10.2026 (Agnar: „sendu frekar á aggisigurds@gmail.com“): viðvaranirnar fóru á brunaholf@brunaholf.is sem hann skoðar ekki, svo
// útrunnin Ajour-innskráning og 125 daga gömul bankabók sátu óséð. Gmail-pósthólfið er það sem hann les í símanum.
const ALERT_TO = process.env.HEALTH_ALERT_TO || 'aggisigurds@gmail.com';
// account = tengda Gmail-pósthólfið sem SENDIR (verður að hafa gmail.send heimild).
const ALERT_ACCOUNT = process.env.HEALTH_ALERT_ACCOUNT || 'eldklar@eldklar.is';
const ALERT_FROM = process.env.HEALTH_ALERT_FROM || 'Brunahólf <eldklar@eldklar.is>';

// Hve gömul nýjasta keyrslan má vera fer eftir áætlun hvers starfs.
const { hamark, aldreiKeyrtErEdlilegt } = require('./_starfaaetlun');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });

  const qs = event.queryStringParameters || {};
  const wantSend = qs.send === '1' || qs.send === 'true';
  const force = qs.force === '1' || qs.force === 'true';

  const origin = `https://${(event.headers && (event.headers.host || event.headers.Host)) || 'brunaholf.netlify.app'}`;
  const checked_at = new Date().toISOString();
  const alerts = [];

  // ---- (a) gagnaból: ferskleiki úr /api/data-sources-status -----------------
  let sources = [];
  try {
    const r = await fetch(`${origin}/api/data-sources-status`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    sources = Array.isArray(data.sources) ? data.sources : [];
    for (const s of sources) {
      // Banki: aldurinn er þess virka reiknings sem er lengst á eftir, svo hann er nefndur.
      const elstur = (s.reikningar || []).find((r) => r.virkur);
      const label = (s.label || s.key || 'gagnaból') + (elstur ? ` (${elstur.reikningur})` : '');
      const age = s.age_days;
      if (s.status === 'stale') {
        alerts.push(`🔴 ${label} ${ageTxt(age)} — uppfæra${hint(s)}`);
      } else if (s.status === 'aging') {
        alerts.push(`🟠 ${label} ${ageTxt(age)}`);
      } else if (s.status === 'unknown') {
        alerts.push(`🟠 ${label} — engin gögn / óþekkt staða`);
      }
    }
  } catch (e) {
    alerts.push(`🔴 gat ekki lesið gagna-ferskleika: ${errTxt(e)}`);
  }

  // ---- (b) sjálfvirkni: nýjasta keyrsla per starf ---------------------------
  let jobs = [];
  try {
    jobs = await enabledJobsWithLatestRun();
    const nowMs = Date.now();
    for (const j of jobs) {
      const label = j.label || j.name;
      const run = j.last_run;
      if (j.olesid) { alerts.push(`🟠 ${label} — náði ekki að lesa keyrslurnar`); continue; }
      if (!run) {
        if (!aldreiKeyrtErEdlilegt(j, nowMs)) alerts.push(`🟠 ${label} — aldrei keyrt`);
        continue;
      }
      if (String(run.status).toLowerCase() === 'error') {
        alerts.push(`🔴 ${label} villa${run.detail ? ': ' + trim(run.detail, 120) : ''}`);
        continue;
      }
      // Starfið er í lagi af því einhver vél skilaði árangri — en vél sem er föst
      // fær sína eigin gulu ábendingu. Annars þegir hún endalaust.
      for (const f of run.fastar || []) {
        const aldur = f.klstSidanILagi == null ? 'engin árangursrík keyrsla fannst'
          : f.klstSidanILagi >= 48 ? `föst í ${Math.floor(f.klstSidanILagi / 24)} daga`
          : `föst í ${f.klstSidanILagi} klst`;
        alerts.push(`🟠 ${label} — vélin „${f.source}" ${aldur}${f.detail ? ': ' + trim(f.detail, 110) : ''}`);
      }
      const fin = run.finished_at ? Date.parse(run.finished_at) : NaN;
      const ageH = isNaN(fin) ? null : (nowMs - fin) / 3600000;
      const max = hamark(j);
      if (ageH != null && max != null && ageH > max) {
        const d = Math.floor(ageH / 24);
        alerts.push(`🟠 ${label} — engin keyrsla í ${d >= 2 ? d + ' daga' : Math.floor(ageH) + ' klst'}`);
      } else if (/^warn/i.test(String(run.status))) {
        alerts.push(`🟠 ${label}${run.detail ? ': ' + trim(run.detail, 160) : ' — viðvörun'}`);
      }
    }
  } catch (e) {
    alerts.push(`🔴 gat ekki lesið sjálfvirkni-keyrslur: ${errTxt(e)}`);
  }

  const ok = alerts.length === 0;
  const summary = ok ? '✅ Allt í lagi' : `${alerts.length} ${alerts.length === 1 ? 'ábending' : 'ábendingar'}`;

  // ---- þurr-keyrsla (sjálfgefið): skila JSON, SENDA ENGAN póst ---------------
  if (!wantSend) {
    return json(200, {
      ok, checked_at, summary,
      alerts: ok ? ['✅ Allt í lagi'] : alerts,
      sources, jobs: jobs.map(slimJob),
      would_email: !ok || force,   // hvað ?send=1 myndi gera núna
    });
  }

  // ---- ?send=1: senda póst ---------------------------------------------------
  // Sjálfgefið sendum við AÐEINS þegar ábendingar eru til staðar (engin
  // dagleg „allt í lagi" spamma). ?force=1 sendir alltaf.
  if (ok && !force) {
    return json(200, {
      ok: true, sent: false, skipped: 'engar ábendingar (notaðu &force=1 til að senda samt)',
      checked_at, alerts: ['✅ Allt í lagi'],
    });
  }

  const subject = ok
    ? 'Brunahólf — dagleg heilsa: ✅ allt í lagi'
    : `Brunahólf — dagleg heilsa: ${alerts.length} ${alerts.length === 1 ? 'ábending' : 'ábendingar'}`;
  const html = buildHtml({ ok, alerts, sources, checked_at });

  try {
    // Fastur uppruni: tókinn má aldrei fara á hýsil sem kemur úr beiðninni (Host-haus) — netvörður 15.11.2026.
    const r = await fetch('https://brunaholf.netlify.app/api/gmail-send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [POSTUR_HAUS]: await posturToki() },
      body: JSON.stringify({ account: ALERT_ACCOUNT, from: ALERT_FROM, to: ALERT_TO, subject, html }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || data.error) {
      return json(502, { ok: false, sent: false, error: 'EMAIL_FAILED', detail: data, alerts });
    }
    return json(200, { ok: true, sent: true, to: ALERT_TO, id: data.id || null, alerts });
  } catch (e) {
    return json(502, { ok: false, sent: false, error: 'EMAIL_FAILED', message: errTxt(e), alerts });
  }
};

// ---- sjálfvirkni-lestur (speglar automations.js) ----------------------------
async function enabledJobsWithLatestRun() {
  const jobs = await fetchAll('automation_jobs',
    'select=name,label,schedule,enabled,created_at&enabled=eq.true&order=label.asc.nullslast,name.asc');
  // Fjögur í einu. Bregðist lesturinn er það sagt, ekki „aldrei keyrt".
  for (let i = 0; i < jobs.length; i += 4) {
    await Promise.all(jobs.slice(i, i + 4).map(async (j) => {
      try { j.last_run = await latestRun(j.name); }
      catch (_) { j.last_run = null; j.olesid = true; }
    }));
  }
  return jobs;
}

async function latestRun(jobName) {
  const q = `automation_runs?job_name=eq.${encodeURIComponent(jobName)}`
    + '&select=status,detail,finished_at,source&order=finished_at.desc.nullslast&limit=10';
  const r = await sbFetch(q, { headers: { Range: '0-9', 'Range-Unit': 'items' } });
  if (!r.ok) throw new Error(`automation_runs: ${r.status}`);
  const page = await r.json();
  if (!page.length) return null;
  // 19.09.2026 — TVÆR VÉLAR, EITT STARF. luna-bridge keyrir nú bæði á skrifstofuvél og heimavél; þær skrá til
  // skiptis og nýjasta röðin ein sagði „villa" þótt hin vélin hefði skilað árangri 4 mín áður (heimavélin les
  // Thunderbird sem enginn hefur opnað í viku). Starfið er í lagi ef EINHVER vél (source) skilaði árangri á
  // síðustu klukkustund; vélin sem mistókst er nefnd í detail en kveikir ekki rautt.
  const newest = page[0];
  const bad = (s) => /err|fail|villa/i.test(String(s || ''));

  // 19.09.2026 — VÉL SEM ER FÖST MÁ EKKI HVERFA Á BAK VIÐ FRÍSKAN TVÍBURA.
  // Reglan hér að neðan (önnur vél bjargar starfinu) gerði stöðuna græna og þá
  // barst ENGIN ábending — biluðu vélarinnar var aðeins getið inni í `detail`,
  // sem er ekki birt nema fyrir rauðar raðir. Mælt sama dag: `desktop` hafði
  // verið föst í 200 klst og sást hvergi af því `luna-bridge:skrifstofa` var
  // frísk. Hver vél fær því sinn eigin dóm, og hann fylgir starfinu út.
  const velar = new Map();
  for (const x of page) {
    const s = x.source || '?';
    if (!velar.has(s)) velar.set(s, { source: s, nyjast: x, sidastILagi: null });
    const v = velar.get(s);
    if (!v.sidastILagi && !bad(x.status)) v.sidastILagi = x;
  }
  const fastar = [];
  for (const v of velar.values()) {
    if (!bad(v.nyjast.status)) continue;
    // SPYRJA BEINT UM SÍÐASTA ÁRANGUR. Fyrsta útgáfa leitaði aðeins í sömu tíu
    // röðunum og að ofan og sagði því „hefur aldrei skilað árangri" um vél sem
    // hafði skilað árangri 27 sinnum sama sólarhring — villurnar hennar fylltu
    // einfaldlega úrtakið. Fjarvera í of litlu úrtaki er ekki staðreynd.
    let sidast = v.sidastILagi;
    if (!sidast) {
      try {
        const r = await sbFetch(`automation_runs?job_name=eq.${encodeURIComponent(jobName)}`
          + `&source=eq.${encodeURIComponent(v.source)}`
          + '&status=in.(ok,success,done)&select=finished_at&order=finished_at.desc.nullslast&limit=1',
          { headers: { Range: '0-0', 'Range-Unit': 'items' } });
        if (r.ok) sidast = (await r.json())[0] || null;
      } catch (_) { /* ómælt er betra en rangt */ }
    }
    fastar.push({
      source: v.source,
      detail: String(v.nyjast.detail || '').slice(0, 140),
      klstSidanILagi: sidast && sidast.finished_at
        ? Math.floor((Date.now() - (Date.parse(sidast.finished_at) || Date.now())) / 3600000)
        : null,
    });
  }

  if (bad(newest.status)) {
    const t0 = Date.parse(newest.finished_at) || Date.now();
    const okRun = page.find((x) => !bad(x.status) && x.source !== newest.source && (t0 - (Date.parse(x.finished_at) || 0)) < 3600000);
    if (okRun) return { ...okRun, fastar };
  }
  return { ...newest, fastar };
}

// ---- HTML-póstur ------------------------------------------------------------
function buildHtml({ ok, alerts, sources, checked_at }) {
  const when = new Date(checked_at).toLocaleString('is-IS');
  const rows = ok
    ? '<li style="margin:4px 0">✅ Allt í lagi — engin ábending.</li>'
    : alerts.map(a => `<li style="margin:4px 0">${esc(a)}</li>`).join('');
  const srcRows = (sources || []).map(s => {
    const dot = s.status === 'fresh' ? '🟢' : s.status === 'aging' ? '🟠' : s.status === 'stale' ? '🔴' : '⚪';
    return `<tr>
      <td style="padding:3px 10px 3px 0">${dot} ${esc(s.label || s.key || '')}</td>
      <td style="padding:3px 0;color:#555">${s.age_days == null ? '—' : esc(ageTxt(s.age_days))}</td>
    </tr>`;
  }).join('');
  return `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:15px;color:#111;max-width:560px">
    <h2 style="margin:0 0 4px">Brunahólf — dagleg heilsa</h2>
    <div style="color:#666;font-size:13px;margin-bottom:14px">${esc(when)}</div>
    <ul style="padding-left:18px;margin:0 0 18px">${rows}</ul>
    ${srcRows ? `<h3 style="margin:0 0 6px;font-size:14px">Gagnaból</h3>
    <table style="border-collapse:collapse;font-size:14px">${srcRows}</table>` : ''}
    <p style="color:#999;font-size:12px;margin-top:20px">Sjálfvirk samantekt úr Brunahólf-hubinu.</p>
  </div>`;
}

// ---- hjálparar --------------------------------------------------------------
function ageTxt(age) {
  if (age == null) return 'óþekkt aldur';
  if (age <= 0) return 'í dag';
  return `${age} ${age === 1 ? 'dags gömul' : 'daga gömul'}`;
}
function hint(s) { return s && s.file_hint ? ` (${s.file_hint})` : ''; }
function slimJob(j) {
  return { name: j.name, label: j.label || j.name, schedule: j.schedule || null, last_run: j.last_run || null };
}
function trim(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; }
function errTxt(e) { return String((e && e.message) || e); }
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function sbFetch(qs, opts = {}) {
  const headers = Object.assign(
    { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    opts.headers || {},
  );
  return fetch(`${SUPABASE_URL}/rest/v1/${qs}`, { ...opts, headers });
}
async function fetchAll(table, qs) {
  const out = []; let from = 0;
  for (;;) {
    const r = await sbFetch(`${table}?${qs}`, {
      headers: { Range: `${from}-${from + 999}`, 'Range-Unit': 'items' },
    });
    if (!r.ok) throw new Error(`${table}: ${r.status} ${(await r.text()).slice(0, 200)}`);
    const page = await r.json();
    out.push(...page);
    if (page.length < 1000) break;
    from += 1000;
  }
  return out;
}

function cors() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': 'content-type',
  };
}
function json(s, p) { return resp(s, JSON.stringify(p), { 'content-type': 'application/json', ...cors() }); }
function resp(statusCode, body, headers) { return { statusCode, headers, body }; }

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{
  const _V = require('./_vord');
  exports._innra = exports.handler;
  // 18.11.2026: ?send=1 sendir póst á eigandann. Skráningarstig varðarins (01.12.2026) hleypir óinnskráðum
  // lestri í gegn — hver sem er gæti annars látið kerfið senda sér heilsupóst (repóið er opinbert).
  // SENDING krefst því ALLTAF staðfestrar innskráningar eða tóka, óháð stiginu. Áætlaða vaktin (daily-health-background) kallar á
  // _innra og er ósnert; lestur án send er óbreyttur.
  // Athugunin situr UTAN við vafninginn: vafinn() fjarlægir ?_hubtoki= áður en fallið keyrir, svo inni í honum sæist gildur
  // tóki í slóð ekki. Forspurn (OPTIONS) er látin fara beint í vörðinn, sem svarar henni eins og áður.
  const vafid = _V.vafinn(exports._innra, { fall: 'daily-health' });
  const ytri = async (event, context) => {
    const qs = (event && event.queryStringParameters) || {};
    if (event && event.httpMethod !== 'OPTIONS' && (qs.send === '1' || qs.send === 'true')) {
      const h = await _V.hver(event);
      if (h.villa) return _V.hafnad(h.villa, event);
    }
    return vafid(event, context);
  };
  ytri._vord = vafid._vord;   // merkið sem segir að fallið sé vafið (test/vord.test.js les það)
  exports.handler = ytri;
}
