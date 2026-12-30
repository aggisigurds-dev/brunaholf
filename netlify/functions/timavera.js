// timavera.js — Aggregated Tímavera report for the Brunahólf dashboard.
// Single endpoint that returns everything the page needs in one call so the
// "refresh" button is one fetch, not five.
//
// Query params:
//   year=2026   (default: current year)
//   weeks=12    (default: 12 weeks in the weekly trend)
//   topProjects=8  (default: 8 projects in stacked monthly chart)
//   flokkar=timavinna,fastur  (13.12.2026: aðeins þessir flokkar úr js/tima-flokkar.js; tómt = allir)
//   starfsmadur=<nafn>        (13.12.2026: aðeins þessi starfsmaður; tómt = allir)
// Svarið ber líka starfsmenn_allir og flokkar_klst (reiknað ÓSÍAÐ) svo síuröndin geti sýnt valkosti og fjölda.

const TF = require('../../js/tima-flokkar.js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (event.httpMethod !== 'GET')   return json(405, { error: 'Method not allowed' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env vars missing.' });

  const p = event.queryStringParameters || {};
  const year = parseInt(p.year || String(new Date().getFullYear()), 10);
  const weeksWindow = clamp(parseInt(p.weeks || '12', 10), 4, 26);
  const topN = clamp(parseInt(p.topProjects || '8', 10), 3, 20);
  const flokkar = String(p.flokkar || '').split(',').map((x) => x.trim()).filter((x) => TF.ROD.includes(x));
  const starfsmadur = String(p.starfsmadur || '').trim();

  try {
    const [rows, meta, kort] = await Promise.all([fetchAll(year), fetchMeta(), fetchKort()]);
    const allar = siaRadir(rows, { known: kort.known, aliasMap: kort.aliasMap });
    const sidad = siaRadir(allar, { flokkar, starfsmadur });
    // ÁRAMÓT (30.12.2026): séu vikur ársins færri en glugginn er vikugrafið (og „síðasti skráði dagur") fyllt með vikum fyrir áramót.
    // Ársölur, mánuðir og starfsmenn telja áfram aðeins árið.
    const adur = new Set(rows.map((r) => isoWeekKey(new Date(r.date + 'T00:00:00Z')))).size <= weeksWindow
      ? siaRadir(siaRadir(await fetchBil(dagsMinus(year + '-01-01', weeksWindow * 7), dagsMinus(year + '-01-01', 1)), { known: kort.known, aliasMap: kort.aliasMap }), { flokkar, starfsmadur })
      : [];
    const report = build(sidad, year, weeksWindow, topN, meta, adur);
    const fk = {}; for (const k of TF.ROD) fk[k] = 0;
    for (const r of allar) fk[r.flokkur] += Number(r.hours) || 0;
    for (const k of TF.ROD) fk[k] = round1(fk[k]);
    report.flokkar_klst = fk;
    report.starfsmenn_allir = [...new Set(allar.map((r) => r.employee).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'is'));
    report.sia = { flokkar, starfsmadur };
    return json(200, report);
  } catch (err) {
    return json(500, { error: err.message || String(err) });
  }
};

const fetchAll = (year) => fetchBil(`${year}-01-01`, `${year}-12-31`);
function dagsMinus(dags, n) { const d = new Date(dags + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); }
async function fetchBil(fra, til) {
  const out = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const url = `${SUPABASE_URL}/rest/v1/timavera_entries` +
      `?select=date,hours,employee,project` +
      `&date=gte.${fra}&date=lte.${til}` +
      `&order=date.asc,id.asc`;
    const r = await fetch(url, {
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Range': `${from}-${from + pageSize - 1}`,
        'Range-Unit': 'items',
      },
    });
    if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const page = await r.json();
    out.push(...page);
    if (page.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

async function fetchMeta() {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/timavera_meta?id=eq.1&select=*`, {
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
      },
    });
    if (!r.ok) return null;
    const arr = await r.json();
    return arr[0] || null;
  } catch { return null; }
}

// Verðskrá + kort + alias (sama smíð og timaveraMaster í verkkaupar.js). Bregðist kall → tómt; aldrei 500 út af þessu.
async function fetchKort() {
  const les = async (q) => {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${q}`, { headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}`, 'Range': '0-9999', 'Range-Unit': 'items' } });
      return r.ok ? await r.json() : [];
    } catch { return []; }
  };
  const [aliases, pg, map] = await Promise.all([
    les('project_aliases?select=canonical_name,alias'), les('pricing_guide?select=worksite_name'), les('customer_worksite_map?select=worksite_name'),
  ]);
  const aliasMap = {}; for (const a of aliases) if (a && a.alias) aliasMap[a.alias] = a.canonical_name;
  const canon = (n) => { const t = String(n || '').trim(); return t ? (aliasMap[t] || t) : null; };
  const known = new Set([...pg.map((x) => canon(x.worksite_name)), ...map.map((x) => canon(x.worksite_name))].filter(Boolean));
  return { aliasMap, known };
}

// Hreint (prófað í test/timavera-sia.test.js): setur flokkur á hverja röð (ef vantar) og síar eftir flokkum/starfsmanni.
function siaRadir(rows, opts) {
  const o = opts || {};
  const fl = (o.flokkar || []).filter((x) => TF.ROD.includes(x));
  const emp = String(o.starfsmadur || '').trim();
  const out = [];
  for (const r of rows || []) {
    const f = r.flokkur || TF.flokka(r.project, { known: o.known, aliasMap: o.aliasMap });
    if (fl.length && !fl.includes(f)) continue;
    if (emp && r.employee !== emp) continue;
    out.push(r.flokkur ? r : Object.assign({}, r, { flokkur: f }));
  }
  return out;
}

// adur: raðir frá því fyrir áramót — fara aðeins í vikugrafið, og í „síðasta skráða dag" meðan árið á enga færslu.
function build(rows, year, weeksWindow, topN, meta, adur = []) {
  // Latest date in the data — what we treat as "today"
  let latestDate = null;
  for (const r of rows) if (!latestDate || r.date > latestDate) latestDate = r.date;
  if (!latestDate) for (const r of adur) if (!latestDate || r.date > latestDate) latestDate = r.date;
  const today = latestDate;

  // Aggregates
  const byProject = new Map();          // project -> total hours
  const byProjectMonth = new Map();     // project -> { '01': h, '02': h, ... }
  const byProjectWeek = new Map();      // project -> { weekKey: h }
  const byStaff = new Map();            // staff -> { hours, days:Set }
  const todayStaff = new Map();         // staff -> hours (latest date)
  const todayProject = new Map();       // project -> hours (latest date)
  const monthsSet = new Set();
  const weeksSet = new Set();
  let total = 0;

  for (const r of rows) {
    const h = Number(r.hours) || 0;
    total += h;
    byProject.set(r.project, (byProject.get(r.project) || 0) + h);

    const d = new Date(r.date + 'T00:00:00Z');
    const mKey = String(d.getUTCMonth() + 1).padStart(2, '0');
    monthsSet.add(mKey);
    if (!byProjectMonth.has(r.project)) byProjectMonth.set(r.project, {});
    byProjectMonth.get(r.project)[mKey] = (byProjectMonth.get(r.project)[mKey] || 0) + h;

    const wKey = isoWeekKey(d);
    weeksSet.add(wKey);
    if (!byProjectWeek.has(r.project)) byProjectWeek.set(r.project, {});
    byProjectWeek.get(r.project)[wKey] = (byProjectWeek.get(r.project)[wKey] || 0) + h;

    const s = byStaff.get(r.employee) || { hours: 0, days: new Set() };
    s.hours += h;
    s.days.add(r.date);
    byStaff.set(r.employee, s);

    if (r.date === today) {
      todayStaff.set(r.employee, (todayStaff.get(r.employee) || 0) + h);
      todayProject.set(r.project, (todayProject.get(r.project) || 0) + h);
    }
  }

  const adurKlst = new Map();
  for (const r of adur) {
    const h = Number(r.hours) || 0, wKey = isoWeekKey(new Date(r.date + 'T00:00:00Z'));
    adurKlst.set(r.project, (adurKlst.get(r.project) || 0) + h);
    weeksSet.add(wKey);
    if (!byProjectWeek.has(r.project)) byProjectWeek.set(r.project, {});
    byProjectWeek.get(r.project)[wKey] = (byProjectWeek.get(r.project)[wKey] || 0) + h;
    if (r.date === today) {
      todayStaff.set(r.employee, (todayStaff.get(r.employee) || 0) + h);
      todayProject.set(r.project, (todayProject.get(r.project) || 0) + h);
    }
  }

  // Ordered axes
  const months = [...monthsSet].sort();
  const weeksAll = [...weeksSet].sort();
  const weeks = weeksAll.slice(-weeksWindow);

  // Project totals + ranking
  const projectTotals = [...byProject.entries()]
    .map(([project, hours]) => ({
      project,
      hours: round1(hours),
      share: total > 0 ? round1((hours / total) * 100) : 0,
    }))
    .sort((a, b) => b.hours - a.hours);

  const topProjectNames = projectTotals.slice(0, topN).map(p => p.project);

  // Monthly series for top projects + "Other"
  const monthly = {
    months,
    monthLabels: months.map(monthLabel),
    series: topProjectNames.map(project => ({
      project,
      data: months.map(m => round1(byProjectMonth.get(project)?.[m] || 0)),
    })),
    other: months.map(m => {
      let sum = 0;
      for (const [proj, mp] of byProjectMonth.entries()) {
        if (!topProjectNames.includes(proj)) sum += mp[m] || 0;
      }
      return round1(sum);
    }),
    totals: months.map(m => {
      let sum = 0;
      for (const mp of byProjectMonth.values()) sum += mp[m] || 0;
      return round1(sum);
    }),
  };

  // Weekly series for top projects (rétt eftir áramót eiga fá verk tíma á árinu: stærstu verkin fyrir áramót fylla upp í topN)
  const vikuVerk = topProjectNames.concat([...adurKlst.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p)
    .filter((p) => !topProjectNames.includes(p))).slice(0, topN);
  const weekly = {
    weeks,
    weekLabels: weeks.map(weekLabel),
    series: vikuVerk.map(project => ({
      project,
      data: weeks.map(w => round1(byProjectWeek.get(project)?.[w] || 0)),
    })),
    other: weeks.map(w => {
      let sum = 0;
      for (const [proj, wp] of byProjectWeek.entries()) {
        if (!vikuVerk.includes(proj)) sum += wp[w] || 0;
      }
      return round1(sum);
    }),
    totals: weeks.map(w => {
      let sum = 0;
      for (const wp of byProjectWeek.values()) sum += wp[w] || 0;
      return round1(sum);
    }),
  };

  // Staff totals
  const staffTotals = [...byStaff.entries()]
    .map(([employee, s]) => ({
      employee,
      hours: round1(s.hours),
      days: s.days.size,
      avg: round1(s.hours / s.days.size),
    }))
    .sort((a, b) => b.hours - a.hours);

  // Today
  const todayData = {
    date: today,
    by_staff: [...todayStaff.entries()]
      .map(([employee, hours]) => ({ employee, hours: round1(hours) }))
      .sort((a, b) => b.hours - a.hours),
    by_project: [...todayProject.entries()]
      .map(([project, hours]) => ({ project, hours: round1(hours) }))
      .sort((a, b) => b.hours - a.hours),
  };

  return {
    year,
    generated_at: new Date().toISOString(),
    last_import: meta ? meta.last_import : null,
    source_file: meta ? meta.source_file : null,
    summary: {
      total_hours:       round1(total),
      active_projects:   byProject.size,
      active_staff:      byStaff.size,
      today_hours:       round1(todayData.by_staff.reduce((a, s) => a + s.hours, 0)),
      today_date:        today,
      months_count:      months.length,
    },
    today: todayData,
    monthly,
    weekly,
    staff_totals: staffTotals,
    project_totals: projectTotals,
  };
}

function isoWeekKey(d) {
  // ISO week — Monday start. Returns 'YYYY-Www'.
  const target = new Date(d.valueOf());
  const day = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const fday = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - fday + 3);
  const week = 1 + Math.round((target - firstThursday) / (7 * 86400000));
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
function weekLabel(key) {
  // Convert YYYY-Www to a short label like "V21" (week 21)
  const m = key.match(/W(\d+)$/);
  return m ? `V${m[1]}` : key;
}
function monthLabel(m) {
  return ['','Jan','Feb','Mar','Apr','Maí','Jún','Júl','Ágú','Sep','Okt','Nóv','Des'][parseInt(m, 10)] || m;
}
function round1(n) { return Math.round(n * 10) / 10; }
function clamp(n, lo, hi) { if (isNaN(n)) return lo; return Math.max(lo, Math.min(hi, n)); }
function cors() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': 'content-type',
  };
}
function json(statusCode, payload) {
  return resp(statusCode, JSON.stringify(payload), { 'content-type': 'application/json', ...cors() });
}
function resp(statusCode, body, headers) { return { statusCode, headers, body }; }

exports._siaRadir = siaRadir;

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'timavera' }); }
