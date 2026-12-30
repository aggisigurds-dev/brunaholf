// timavera-pull.js — pull work logs STRAIGHT from the Tímavera Customer API
// (api.timavera.is/api/v1, read-only Bearer key) and mirror them into
// `timavera_entries` — the CLOUD replacement for the desktop scraper +
// xlsx-from-Drive paths. Same dedupe key as luna-bridge/timavera-bridge.js
// (`date|employee.toLowerCase()|project.toLowerCase()|time_in`), so all three
// ingest paths are interchangeable with no duplicate rows.
//
// ⚠️ SNAPSHOT-REGLAN (2026-08-07, beiðni 0138d239 — „Efnislisti passar ekki við
// tímabók"). `entry_key` inniheldur `time_in`. Þegar vinnufærslu er BREYTT í
// tímaveru.is (t.d. innstimplun snyrt 07:28 → 07:30) reiknast NÝR entry_key, svo
// upsertið bjó til AÐRA röð og gamla sat eftir að eilífu — draugatímar sem
// tvítöldust í Efnislista/Kröfuyfirliti. Staðfest á Orkureit í júlí 2026:
// Tímavera sagði 61,46 klst, taflan sagði 84,25 (4 draugaraðir = 22,79 klst).
//
// Sóttur gluggi er því ekki lengur bara „bætt við" heldur SPEGLAÐUR: eftir
// upsertið er hverri `timavera-api`-röð innan gluggans sem er EKKI í svarinu
// eytt. Þar með gildir reglan sem Agnar setti — „miðast bara við núverandi stöðu
// í tímaveru þegar það er sótt". Breyting færir röð, eyðing í Tímaveru eyðir röð,
// og engir draugar verða eftir. Aðeins HEILIR dagar innan [from,to] eru speglaðir
// (hálfur dagur á jaðrinum gæti annars misst færslur sem svarið náði ekki yfir).
//
//   GET /api/timavera-pull?probe=1
//     → auth check only: GET /employees + /projects, returns counts + names,
//       NO DB write. Run this first after setting the key.
//
//   GET /api/timavera-pull?dry=1[&days=N]
//     → fetch + map worklogs (default 14 days back), return rows + what the
//       reconcile WOULD delete, NO write of any kind.
//
//   GET /api/timavera-pull?saga=1&from=YYYY-MM-DD&to=YYYY-MM-DD[&starfsmadur=nafn]   (28.11.2026)
//     → breytingasaga: hvenær hver færsla var raunverulega slegin inn, hver bjó hana til, hvort staðsetning
//       fylgdi og athugasemdir. Aðeins lestur, aðeins innskráður stjórnandi (fellur lokað), hvítlisti reita.
//
//   POST /api/timavera-pull {action:'hratt', from, to}   (11.12.2026)
//     → bakfylling hrárra gagna í `timavera_hratt` fyrir tímabilið. Snertir EKKI timavera_entries. Aðeins stjórnandi.
//       Venjulega keyrslan hér að neðan skrifar líka í `timavera_hratt` (_timavera-hratt.js), svo taflan helst fersk.
//
//   GET /api/timavera-pull[?days=N|&from=YYYY-MM-DD&to=YYYY-MM-DD]
//     → real run: fetch → map → upsert on_conflict=entry_key → spegla gluggann,
//       stamp timavera_meta, log automation_runs(job_name='timavera-pull').
//       &reconcile=0  slekkur á speglun (hreint viðbótar-upsert, gamla hegðunin).
//       &scope=all    speglar ALLAR raðir í glugganum, líka gömlu xlsx/Drive
//                     raðirnar — notist handvirkt til að hreinsa skörunina
//                     maí–júní 2026 þar sem báðar leiðirnar skrifuðu.
//       &force=1      hunsar öryggisþakið á fjölda eyddra raða.
//
//   POST /api/timavera-pull {action:'set-key', key:'tv_live_…'}
//     → store the API key server-side in app_kv['timavera_api_key'] (the
//       Bakendi card posts this — Agnar opens the 1Password share link and
//       pastes the key once). {action:'clear-key'} removes it.
//       Key resolution order: TIMAVERA_API_KEY env var → app_kv.
//
// API (confirmed from api.timavera.com/docs/tv-docs-2026/openapi.yaml):
//   GET {base}/worklogs?from=ISO&to=ISO  → [{ id, start_time, end_time,
//     total_time (sec, null while open), employee:{name}, project:{name}, … }]
//   Auth: `Authorization: Bearer tv_live_…`. No pagination (range-limited).
//   Iceland is UTC year-round, so UTC clock time == local wall time.
//
// Open (still running) entries are SKIPPED — they have no end_time/total_time
// yet; the next run picks them up once closed (same as the xlsx export).

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const API_BASE = (process.env.TIMAVERA_API_BASE || 'https://api.timavera.is/api/v1').replace(/\/+$/, '');

const H = require('./_timavera-hratt');

const JOB_NAME = 'timavera-pull';
const KV_KEY = 'timavera_api_key';
const BATCH = 400;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env vantar.' });

  if (event.httpMethod === 'POST') return handlePost(event);
  if (event.httpMethod !== 'GET') return json(405, { error: 'GET/POST only' });

  const p = event.queryStringParameters || {};
  const isProbe = p.probe === '1' || p.probe === 'true';
  const isDry = p.dry === '1' || p.dry === 'true';

  const apiKey = process.env.TIMAVERA_API_KEY || (await readKvKey());
  if (!apiKey) {
    return json(409, {
      error: 'Enginn Tímavera API-lykill. Límdu lykilinn (tv_live_…) inn í Bakendi „🕒 Tímavera API" kortið — hann geymist í app_kv.',
      need_key: true,
    });
  }

  // Date range: ?from/?to override, else ?days back from now (default 14, max 366).
  const days = clampInt(p.days, 14, 1, 366);
  const now = new Date();
  const from = isoOrNull(p.from) || new Date(now.getTime() - days * 86400e3).toISOString();
  const to = isoOrNull(p.to) || now.toISOString();

  try {
    if (isProbe) {
      const [emps, projs] = await Promise.all([tvGet(apiKey, '/employees'), tvGet(apiKey, '/projects')]);
      return json(200, {
        ok: true, probe: true,
        employees: emps.length,
        employee_names: emps.slice(0, 30).map(e => e.name),
        projects: projs.length,
        project_names: projs.slice(0, 30).map(pr => pr.name),
      });
    }

    // Breytingasaga (28.11.2026): ?saga=1&from=…&to=… skilar hráu stimplunum sem timavera_entries geymir EKKI —
    // hvenær færslan var raunverulega slegin inn (original_start_time/original_end_time), hver bjó hana til,
    // hvort staðsetning fylgdi og athugasemdir starfsmanns. AÐEINS LESTUR, skrifar hvergi. Krefst innskráðs
    // stjórnanda (hub_user-kakan) og fellur LOKAÐ: þetta eru starfsmannagögn, ekki rekstrartölur.
    if (p.saga === '1' || p.saga === 'true') {
      const hv = await require('./_vord').hver(event);
      if (!hv || hv.villa || !hv.stjornandi) {
        return json(hv && (hv.villa === 502 || hv.villa === 503) ? hv.villa : 401, { error: 'Innskráning stjórnanda' });
      }
      const hra = await tvGet(apiKey, '/worklogs?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to));
      const sia = String(p.starfsmadur || '').trim().toLowerCase();
      const faerslur = hra.map(sagaRod).filter((r) => r && (!sia || r.starfsmadur.toLowerCase().includes(sia)));
      return json(200, { ok: true, saga: true, from, to, sott: hra.length, faerslur });
    }

    const started = new Date().toISOString();
    const logs = await tvGet(apiKey, '/worklogs?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to));

    let openSkipped = 0, badSkipped = 0;
    const byKey = new Map();
    const openGuards = new Set();
    for (const w of logs) {
      const row = mapWorkLog(w);
      if (row && row.open) {
        openSkipped++;
        if (row.guard) openGuards.add(row.guard);
        continue;
      }
      if (!row) { badSkipped++; continue; }
      byKey.set(row.entry_key, row); // in-batch dedupe, last wins (same as bridge)
    }
    const rows = Array.from(byKey.values());

    // Speglunargluggi: aðeins dagar sem liggja HEILIR innan [from,to].
    const win = wholeDayWindow(from, to);
    const doReconcile = p.reconcile !== '0' && p.reconcile !== 'false' && !!win;
    const scopeAll = p.scope === 'all';
    const force = p.force === '1' || p.force === 'true';

    if (isDry) {
      const preview = doReconcile
        ? await findStale({ win, keys: byKey, openGuards, scopeAll })
        : null;
      return json(200, {
        ok: true, dry: true, from, to,
        fetched: logs.length, mapped: rows.length,
        open_skipped: openSkipped, bad_skipped: badSkipped,
        reconcile_window: win,
        would_delete: preview ? preview.stale.length : 0,
        // Samantekt per verkstað/mánuð — þetta er talan sem Efnislisti/tímabók
        // sýna, svo hana má bera beint saman við tímaveru.is áður en keyrt er í alvöru.
        would_delete_by_project: preview ? summarise(preview.stale) : [],
        would_delete_rows: preview ? preview.stale : [],
        window_rows: preview ? preview.total : 0,
        sample: rows.slice(0, 12),
      });
    }

    let upserted = 0;
    for (let i = 0; i < rows.length; i += BATCH) {
      const slice = rows.slice(i, i + BATCH);
      const u = await fetch(`${SUPABASE_URL}/rest/v1/timavera_entries?on_conflict=entry_key`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(slice),
      });
      if (!u.ok) throw new Error('Upsert ' + u.status + ': ' + (await u.text()).slice(0, 200));
      upserted += slice.length;
    }

    // Speglun: hendum þeim `timavera-api` röðum í glugganum sem Tímavera skilaði
    // EKKI — það eru breyttar/eyddar færslur sem entry_key-upsertið nær aldrei.
    let reconciled = 0, reconcileBlocked = null;
    if (doReconcile) {
      const { stale, total } = await findStale({ win, keys: byKey, openGuards, scopeAll });
      // Öryggisþak: hálfsótt eða tómt API-svar má ALDREI tæma glugga af gögnum.
      if (stale.length > 20 && stale.length > total * 0.3 && !force) {
        reconcileBlocked = `${stale.length} af ${total} röðum í glugganum hefðu verið eyddar (>30%) — sleppt. Keyrðu með &force=1 ef þetta er raunverulega rétt.`;
      } else if (stale.length) {
        reconciled = await deleteByIds(stale.map(s => s.id));
      }
    }

    // Hrá gögn (11.12.2026): sama svar fer óstytt í `timavera_hratt` (ein röð per færslu, breytingasaga, horfnar
    // færslur merktar). Þetta kemur Á EFTIR tímunum og í eigin try: bilun hér má aldrei fella timavera_entries.
    let hratt = null;
    try { hratt = await H.samstilla({ logs, from, to, win, force }); }
    catch (e) { hratt = { villa: String(e.message || e).slice(0, 200) }; }

    // Stamp timavera_meta like the desktop bridge + Drive path do.
    await fetch(`${SUPABASE_URL}/rest/v1/timavera_meta?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({ id: 1, last_import: new Date().toISOString(), source_file: 'timavera-api' }),
    }).catch(() => {});

    const detail = upserted + ' færslur (' + from.slice(0, 10) + '→' + to.slice(0, 10) + ')'
      + (reconciled ? ', ' + reconciled + ' úreltar hreinsaðar' : '')
      + (reconcileBlocked ? ', SPEGLUN STÖÐVUÐ' : '')
      + (hratt && hratt.villa ? ', HRÁ GÖGN BILUÐU: ' + hratt.villa.slice(0, 80)
        : hratt ? ', hrá gögn: ' + hratt.nyjar + ' nýjar, ' + hratt.breyttar + ' breyttar, ' + hratt.horfnar + ' horfnar' : '');
    await logRun({ status: reconcileBlocked || (hratt && (hratt.villa || hratt.stodvad)) ? 'warning' : 'success', detail, started_at: started });
    return json(200, {
      ok: true, from, to, fetched: logs.length, upserted,
      open_skipped: openSkipped, bad_skipped: badSkipped,
      reconcile_window: win, reconciled, reconcile_blocked: reconcileBlocked,
      hratt,
    });
  } catch (e) {
    const msg = String(e.message || e);
    if (!isProbe && !isDry) await logRun({ status: 'error', detail: msg.slice(0, 300), started_at: new Date().toISOString() }).catch(() => {});
    const code = /(^|\s)401\b/.test(msg) ? 401 : 500;
    return json(code, { error: msg, hint: code === 401 ? 'Lykillinn er rangur, útrunninn eða afturkallaður — límdu nýjan inn í Bakendi.' : undefined });
  }
};

// ---- POST: key management ----------------------------------------------------

async function handlePost(event) {
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { error: 'Ógilt JSON í body' }); }
  const action = body.action || '';

  if (action === 'set-key') {
    const key = String(body.key || '').trim();
    if (!/^tv_[A-Za-z0-9_\-]{8,}$/.test(key)) {
      return json(400, { error: 'Lykillinn á að byrja á „tv_" (t.d. tv_live_…) — athugaðu afritunina.' });
    }
    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_kv?on_conflict=key`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({ key: KV_KEY, value: { key }, updated_at: new Date().toISOString() }),
    });
    if (!r.ok) return json(500, { error: 'Gat ekki vistað lykilinn: ' + r.status });
    return json(200, { ok: true, saved: true });
  }

  if (action === 'clear-key') {
    await fetch(`${SUPABASE_URL}/rest/v1/app_kv?key=eq.${KV_KEY}`, {
      method: 'DELETE',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    });
    return json(200, { ok: true, cleared: true });
  }

  if (action === 'has-key') {
    const k = process.env.TIMAVERA_API_KEY || (await readKvKey());
    return json(200, { ok: true, has_key: !!k, source: process.env.TIMAVERA_API_KEY ? 'env' : (k ? 'app_kv' : null) });
  }

  // Bakfylling hrárra gagna (11.12.2026): { action:'hratt', from:'YYYY-MM-DD', to:'YYYY-MM-DD' } sækir tímabilið úr
  // Tímaveru og skrifar AÐEINS í timavera_hratt. timavera_entries (tímar á reikninga) er ósnert, svo eldri mánuði má
  // sækja án þess að speglunin eyði neinu þar. Aðeins innskráður stjórnandi; mest 100 dagar í kalli.
  if (action === 'hratt') {
    const hv = await require('./_vord').hver(event);
    if (!hv || hv.villa || !hv.stjornandi) {
      return json(hv && (hv.villa === 502 || hv.villa === 503) ? hv.villa : 401, { error: 'Innskráning stjórnanda' });
    }
    const from = isoOrNull(body.from), to = isoOrNull(body.to);
    if (!from || !to || to <= from) return json(400, { error: 'Vantar from og to (YYYY-MM-DD), to á eftir from' });
    if (Date.parse(to) - Date.parse(from) > 100 * 86400e3) return json(400, { error: 'Mest 100 dagar í einu kalli' });
    const apiKey = process.env.TIMAVERA_API_KEY || (await readKvKey());
    if (!apiKey) return json(409, { error: 'Enginn Tímavera API-lykill', need_key: true });
    try {
      const logs = await tvGet(apiKey, '/worklogs?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to));
      const hratt = await H.samstilla({ logs, from, to, win: wholeDayWindow(from, to), force: body.force === true });
      return json(200, { ok: true, from, to, hratt });
    } catch (e) {
      return json(500, { error: String(e.message || e).slice(0, 300) });
    }
  }

  return json(400, { error: 'Óþekkt action' });
}

async function readKvKey() {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_kv?key=eq.${KV_KEY}&select=value`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    });
    if (!r.ok) return null;
    const rows = await r.json();
    return (rows.length && rows[0].value && rows[0].value.key) || null;
  } catch (_) { return null; }
}

// ---- Tímavera API -------------------------------------------------------------

async function tvGet(apiKey, path) {
  // 21.09.2026 (úttekt): 15 s þak — hangandi Tímavera-API má ekki halda fallinu þar til Netlify drepur það
  // þegjandi. Mælt: heil keyrsla (líka 60 daga speglun) tekur mest 3 s. AbortError endar í catch handlersins.
  const r = await fetch(API_BASE + path, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    const txt = (await r.text()).slice(0, 200);
    throw new Error(`Tímavera ${r.status} á ${path.split('?')[0]}: ${txt}`);
  }
  const data = await r.json();
  if (!Array.isArray(data)) throw new Error('Óvænt svar frá Tímaveru (ekki fylki) á ' + path.split('?')[0]);
  return data;
}

// Map one API work log → a timavera_entries row (bridge-compatible).
// Returns { open: true, guard } for still-running entries (guard = the
// date|employee|project prefix whose rows the reconcile must NOT delete — the
// closed row from an earlier run is the only copy we have while the entry is
// being re-opened/edited), and null for unusable ones.
function mapWorkLog(w) {
  if (!w || typeof w !== 'object') return null;
  if (!w.end_time || w.total_time == null) return { open: true, guard: guardKey(w) };
  const employee = String((w.employee && w.employee.name) || '').trim();
  const project = String((w.project && w.project.name) || '').trim();
  if (!employee || !project) return null;
  const hours = Number(w.total_time) / 3600;
  if (!(hours > 0)) return null;
  const start = new Date(w.start_time);
  const end = new Date(w.end_time);
  if (isNaN(start.getTime())) return null;
  // Iceland = UTC year-round → UTC clock time is the local wall time,
  // matching the times in the Tímavera xlsx export (bridge path).
  const date = utcDate(start);
  const timeIn = utcHm(start);
  const timeOut = isNaN(end.getTime()) ? null : utcHm(end);
  return {
    entry_key: `${date}|${employee.toLowerCase()}|${project.toLowerCase()}|${timeIn}`,
    date,
    time_in: timeIn,
    time_out: timeOut,
    hours: Math.round(hours * 1000) / 1000,
    employee,
    project,
    source_file: 'timavera-api',
  };
}

// Ein hrá færsla → röð í breytingasögunni (?saga=1). HVÍTLISTI: aðeins það sem þarf til að sjá hvenær og hvernig
// færslan varð til. Símanúmer, hlutverk, innskráningartími og annað úr employee-hlutnum fer ALDREI út.
function sagaRod(w) {
  if (!w || typeof w !== 'object' || !w.start_time) return null;
  const starfsmadur = String((w.employee && w.employee.name) || '').trim();
  if (!starfsmadur) return null;
  return {
    id: w.id == null ? null : w.id,
    starfsmadur,
    verk: String((w.project && w.project.name) || '').trim(),
    inn: w.start_time,
    ut: w.end_time || null,
    sek: w.total_time == null ? null : Number(w.total_time),
    inn_slegid: w.original_start_time || null,
    ut_slegid: w.original_end_time || null,
    upphaflegt_verk_id: w.original_project_id == null ? null : w.original_project_id,
    buid_til_af: typeof w.created_by === 'string' ? w.created_by : null,
    stadsetning: w.has_location === true ? true : (w.has_location === false ? false : null),
    samthykkt: w.approved === true,
    athugasemdir: (Array.isArray(w.work_log_comments) ? w.work_log_comments : []).map((c) => ({
      texti: String((c && c.comment) || '').slice(0, 500),
      skrad: (c && c.created) || null,
      af: c && typeof c.created_by === 'string' ? c.created_by : null,
      mynd: !!(c && (c.img_width || c.img_blurhash)),
    })),
  };
}
exports._sagaRod = sagaRod;

// date|employee|project of a raw work log — the entry_key without `time_in`.
// Used to shield a group from the reconcile while one of its logs is open.
function guardKey(w) {
  const employee = String((w.employee && w.employee.name) || '').trim().toLowerCase();
  const project = String((w.project && w.project.name) || '').trim().toLowerCase();
  const start = new Date(w.start_time);
  if (!employee || !project || isNaN(start.getTime())) return null;
  return `${utcDate(start)}|${employee}|${project}`;
}

function utcDate(d) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}
function utcHm(d) {
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

// ---- Speglun (snapshot reconcile) ----------------------------------------------

// Þeir dagar sem liggja HEILIR innan [from,to], sem `{ start, end }` (báðir
// innifaldir, YYYY-MM-DD). Jaðardagur sem er aðeins hálf-sóttur er skilinn eftir:
// svarið nær ekki yfir hann allan, svo við megum ekki dæma raðir hans úreltar.
// Sjálfvirka keyrslan (days=3, á 2 tíma fresti) speglar þannig í gær og fyrradag,
// og dagurinn í dag hreinsast við fyrstu keyrslu á morgun.
function wholeDayWindow(fromIso, toIso) {
  const f = new Date(fromIso), t = new Date(toIso);
  if (isNaN(f.getTime()) || isNaN(t.getTime())) return null;
  const midnight = d => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  // Fyrsti heili dagur: dagur `from` ef hann byrjar á miðnætti, annars næsti.
  const fMid = midnight(f);
  const startMs = fMid === f.getTime() ? fMid : fMid + 86400e3;
  // Síðasti heili dagur: alltaf dagurinn á undan degi `to` — dagur `to` telst
  // aðeins heill ef `to` er miðnætti, og þá er það einmitt dagurinn á undan.
  const endMs = midnight(t) - 86400e3;
  if (endMs < startMs) return null;
  return { start: ymd(startMs), end: ymd(endMs) };
}

function ymd(ms) {
  const d = new Date(ms), p = n => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

// Raðir í glugganum sem Tímavera skilaði EKKI — þ.e. færslur sem hefur verið
// breytt (nýr entry_key) eða eytt þar. Hlífir hópum með opna færslu í gangi.
async function findStale({ win, keys, openGuards, scopeAll }) {
  const scope = scopeAll ? '' : '&source_file=eq.timavera-api';
  // 21.09.2026 (úttekt): limit=20000 skilaði aðeins fyrstu 1000 röðunum (PostgREST-þak) — langur gluggi
  // speglaðist því aðeins að hluta. Blaðað með Range (order=id svo síður skarist ekki); villa kastar áfram.
  const existing = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/timavera_entries` +
      `?select=id,entry_key,date,employee,project,time_in,hours,source_file` +
      `&date=gte.${win.start}&date=lte.${win.end}${scope}&order=id.asc`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, Range: `${from}-${from + 999}`, 'Range-Unit': 'items' } },
    );
    if (!r.ok) throw new Error('Speglunarlestur ' + r.status + ': ' + (await r.text()).slice(0, 200));
    const page = await r.json();
    existing.push(...page);
    if (page.length < 1000) break;
  }
  const stale = existing.filter(row => {
    if (keys.has(row.entry_key)) return false;
    const guard = `${row.date}|${String(row.employee || '').toLowerCase()}|${String(row.project || '').toLowerCase()}`;
    return !openGuards.has(guard);
  });
  return { stale, total: existing.length };
}

// Úreltu raðirnar dregnar saman per verkstað + mánuð, þyngsta fyrst.
function summarise(stale) {
  const by = new Map();
  for (const r of stale) {
    const k = `${r.project}|${String(r.date).slice(0, 7)}`;
    const cur = by.get(k) || { project: r.project, month: String(r.date).slice(0, 7), rows: 0, hours: 0 };
    cur.rows++;
    cur.hours += Number(r.hours) || 0;
    by.set(k, cur);
  }
  return Array.from(by.values())
    .map(v => ({ ...v, hours: Math.round(v.hours * 1000) / 1000 }))
    .sort((a, b) => b.hours - a.hours);
}

async function deleteByIds(ids) {
  let done = 0;
  for (let i = 0; i < ids.length; i += BATCH) {
    const slice = ids.slice(i, i + BATCH);
    const r = await fetch(`${SUPABASE_URL}/rest/v1/timavera_entries?id=in.(${slice.join(',')})`, {
      method: 'DELETE',
      headers: {
        apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
        Prefer: 'return=minimal',
      },
    });
    if (!r.ok) throw new Error('Speglunareyðing ' + r.status + ': ' + (await r.text()).slice(0, 200));
    done += slice.length;
  }
  return done;
}

// ---- Automation logging --------------------------------------------------------

async function logRun({ status, detail, started_at }) {
  await fetch(`${SUPABASE_URL}/rest/v1/automation_runs`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json', Prefer: 'return=minimal',
    },
    body: JSON.stringify([{
      job_name: JOB_NAME, status, detail: detail || null,
      source: 'netlify', started_at, finished_at: new Date().toISOString(),
    }]),
  }).catch(() => {});
}

// ---- Helpers -------------------------------------------------------------------

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}
function json(code, body) {
  return { statusCode: code, headers: { 'Content-Type': 'application/json', ...cors() }, body: JSON.stringify(body) };
}
function clampInt(v, def, lo, hi) {
  const n = parseInt(v, 10); if (!isFinite(n)) return def;
  return Math.max(lo, Math.min(hi, n));
}
function isoOrNull(v) {
  if (!v) return null;
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? null : d.toISOString();
}

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'timavera-pull' }); }
