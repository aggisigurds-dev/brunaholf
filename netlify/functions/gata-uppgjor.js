// gata-uppgjor.js — per-month invoice calc for generic-Verðskrá Gata verkefni
//   (Dalvegur 30 / Heklureitur — NOT NLSH which has its own contract).
//
// GET /api/gata-uppgjor?worksite=Dalvegur+30&month=2026-05
//   → { worksite, month, holes:[{size_label, stakar, rate_an_vsk, an_vsk, m_vsk}],
//       totals:{ holes_an_vsk, holes_m_vsk, bands_m_vsk_manual, total_m_vsk } }
//
// Uses Ajour `category_group` (format "Gat Ø NNN-NNN") joined to `hole_size_rates`
// (scope='generic'). Bönd/Kragar are NOT in Ajour for these worksites — they are
// entered manually on the per-month Excel sheet, so this endpoint returns them as
// optional override (`bands_m_vsk` query param) and otherwise omits them.

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const G = require('./_gata-magn');

// Which Ajour project_name strings map to which worksite.
// Dalvegur 30 in our reporting = several Ajour projects (the building is split in Ajour).
const WORKSITE_AJOUR_NAMES = {
  'Dalvegur 30':  ['Dalvegur 18B','Dalvegur 26','Dalvegur 30A'],
  'Heklureitur':  ['Heklureitur','Heklu reitur'],
};

// Verkstaður með EIGIN verðskrá í hole_size_rates (scope). Stærð sem vantar í hana
// fellur á 'generic'. Heklureitur: verðin úr Heklureitur_30.04.2026.xlsx (Agnar 06.10.2026,
// sql/2026-10-06_heklureitur_verdskra.sql) — gjaldið per gat felur í sér vinnu OG efni,
// og `notes` geymir lýsinguna sem fer á reikninginn („Brunalokanir á stærðum Ø00-31").
const WORKSITE_RATE_SCOPE = {
  'Heklureitur': 'heklureitur',
};
const gatLysing = (a, b) => `Brunalokanir á stærðum Ø${a === 0 ? '00' : a}-${b}`;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });

  const qs = event.queryStringParameters || {};
  const worksite = qs.worksite || 'Dalvegur 30';
  const month = qs.month || new Date().toISOString().slice(0,7);  // YYYY-MM
  const bandsOverride = qs.bands_m_vsk ? Number(qs.bands_m_vsk) : null;

  // Tolerant lookup so "Heklureitur" / "Heklu reitur" / different casing all resolve.
  let ajourNames = WORKSITE_AJOUR_NAMES[worksite];
  if (!ajourNames) {
    const norm = (s) => String(s).toLowerCase().replace(/\s+/g, '');
    const key = Object.keys(WORKSITE_AJOUR_NAMES).find((k) => norm(k) === norm(worksite));
    if (key) ajourNames = WORKSITE_AJOUR_NAMES[key];
  }
  if (!ajourNames) return json(400, { error: `Unknown worksite "${worksite}". Supported: ${Object.keys(WORKSITE_AJOUR_NAMES).join(', ')}` });
  const canonKey = Object.keys(WORKSITE_AJOUR_NAMES).find((k) => WORKSITE_AJOUR_NAMES[k] === ajourNames);
  const rateScope = WORKSITE_RATE_SCOPE[canonKey] || null;
  // ?klarad=1 → aðeins kláraðar brunalokanir (registration_status Done). Heklureits-Efnislistinn
  // rukkar „fjölda kláraðra gata per mánuð"; eldri kallarar (Dalvegur) telja áfram allt.
  // ?aunnid=1 → áunnið-hamur (25.11.2026): núverandi HEILD kláraðra gata (allir mánuðir) mínus rukkuð heild
  // per stærð × verð. Reiknar „eins og í efnislistanum" svo endurstærð göt skekki ekki (sjá neðar). Þvingar klarad.
  const aunnid = qs.aunnid === '1' || qs.aunnid === 'true';
  const klarad = aunnid || qs.klarad === '1' || qs.klarad === 'true';

  const monthStart = `${month}-01`;
  const [year, mm] = month.split('-').map(Number);
  const monthEndDate = new Date(year, mm, 1);
  const monthEnd = `${monthEndDate.getFullYear()}-${String(monthEndDate.getMonth()+1).padStart(2,'0')}-01`;

  // Fetch Ajour rows + rate table in parallel
  const fetchAll = async (table, qs) => {
    const out = [];
    let from = 0;
    while (true) {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${qs}`, {
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
                   Range: `${from}-${from+999}`, 'Range-Unit': 'items' },
      });
      if (!r.ok) throw new Error(`${table}: ${r.status} ${(await r.text()).slice(0,200)}`);
      const page = await r.json();
      out.push(...page);
      if (page.length < 1000) break;
      from += 1000;
    }
    return out;
  };

  const ajourFilter = `project_name=in.(${ajourNames.map(n => `"${n}"`).join(',')})`;
  const scopes = rateScope ? `scope=in.(generic,${rateScope})` : 'scope=eq.generic';
  // aunnid: engin mánaðarsía → `groupCounts`/`holes` verða NÚVERANDI HEILD. Annars venjuleg mánaðar-talning.
  const execBounds = aunnid ? '' : `&execution_date=gte.${monthStart}&execution_date=lt.${monthEnd}`;
  // Rukkuð drög verkstaðarins (aðeins aunnid): „Heklu" nær bæði „Heklureitur" og „Heklu reitur".
  const draftTok = String(canonKey || worksite).slice(0, 5);
  const [ajour, rates, bandRates, nyjast, seinast, syncKv, billedDrafts] = await Promise.all([
    fetchAll('skr_hub_skraningar',
      `select=category_group,execution_date,registration_status&${ajourFilter}${execBounds}&category_group=ilike.Gat*&order=serial_number.asc,project_name.asc,checklist_item.asc`),
    fetchAll('hole_size_rates', `select=scope,size_min_mm,size_max_mm,size_label,rate_an_vsk,notes&${scopes}&category=eq.hole&order=size_min_mm.asc`),
    fetchAll('hole_size_rates', `select=category,size_min_mm,size_label,rate_an_vsk&scope=eq.generic&category=in.(kragi,bordi)&order=category.asc,size_min_mm.asc`),
    // Ferskleiki gagnanna: síðasti innlestur + nýjasta skráning verkefnisins (óháð mánuði)
    fetchAll('skr_hub_skraningar', `select=imported_at&${ajourFilter}&order=imported_at.desc.nullslast&limit=1`).catch(() => []),
    fetchAll('skr_hub_skraningar', `select=execution_date&${ajourFilter}&order=execution_date.desc.nullslast&limit=1`).catch(() => []),
    // luna-bridge ajour-yfirlit.js skráir hvenær verkefnaraðir voru síðast samstilltar (líka þegar ekkert nýtt kom)
    fetchAll('app_kv', 'select=value&key=eq.ajour_radir_sync').catch(() => []),
    aunnid ? fetchAll('invoice_drafts', `select=work_month,status,total_m_vsk&worksite_name=ilike.*${draftTok}*`).catch(() => []) : Promise.resolve([]),
  ]);
  const syncInfo = ((syncKv[0] || {}).value || {})[canonKey] || null;

  // Build size → rate lookup — eigin verðskrá verkstaðarins gengur framar 'generic'
  const rateBySize = new Map();
  for (const r of rates) {
    const key = `${r.size_min_mm}-${r.size_max_mm}`;
    const fyrir = rateBySize.get(key);
    if (!fyrir || (rateScope && r.scope === rateScope)) rateBySize.set(key, r);
  }
  const lysingFor = (r) => (r.scope === rateScope && r.notes) ? r.notes : gatLysing(Number(r.size_min_mm), Number(r.size_max_mm));

  // Count stakar per category_group, then map to hole-size bucket via regex
  const groupCounts = {};
  const byDay = {};
  // Ókláraðar skráningar mánaðarins (klarad=1): ekki taldar, en sýndar svo ekkert gleymist
  // (apríl 2026: 5 skráningar enn opnar — Excel-skjalið taldi þær með).
  const opnar = {};
  for (const row of ajour) {
    if (klarad && row.registration_status !== 'Done') {
      const og = row.category_group || '';
      opnar[og] = (opnar[og] || 0) + 1;
      continue;
    }
    const g = row.category_group || '';
    groupCounts[g] = (groupCounts[g] || 0) + 1;
    if (row.execution_date) byDay[row.execution_date] = (byDay[row.execution_date] || 0) + 1;
  }

  const holes = [];
  let holes_an_vsk = 0;
  const unmapped = [];
  // 02.11.2026 (Agnar: „geturðu púslað þessu saman í verðskrána"): Ajour-flokkur sem passar ekki við
  // verðskrárbil (verðskráin er í 50 mm bilum, Ajour á t.d. „Gat Ø1210-1300" og „Gat Ø1700-1799") fer á
  // bilið sem MIÐJA flokksins lendir í: 1210-1300 → Ø1210-1259, 1700-1799 → Ø1710-1759. Sama og var gert
  // handvirkt í apríl (Excel-blaðið) og október. `samraemt` segir hvað var fært svo það sjáist í glugganum.
  const bilFyrirMidju = (lo, hi) => {
    const mid = (lo + hi) / 2;
    for (const r of rateBySize.values()) if (mid >= Number(r.size_min_mm) && mid < Number(r.size_max_mm) + 1) return r;
    return null;
  };
  const samraemt = [];
  const holeBy = new Map();   // eitt verðskrárbil = ein lína, þótt tveir Ajour-flokkar lendi á því
  for (const [group, stakar] of Object.entries(groupCounts)) {
    const m = group.match(/(\d{3,4})-(\d{3,4})/);
    if (!m) { unmapped.push({ group, stakar }); continue; }
    const lo = parseInt(m[1], 10), hi = parseInt(m[2], 10);
    const key = `${lo}-${hi}`;
    let rate = rateBySize.get(key);
    if (!rate) {
      rate = bilFyrirMidju(lo, hi);
      if (!rate) { unmapped.push({ group, stakar, parsed_size: key }); continue; }
      samraemt.push({ group, stakar, size_label: rate.size_label, label: lysingFor(rate) });
    }
    const bk = `${rate.size_min_mm}-${rate.size_max_mm}`;
    const h = holeBy.get(bk);
    if (h) { h.stakar += stakar; h.group += ' + ' + group; continue; }
    holeBy.set(bk, {
      group,
      size_label: rate.size_label,
      size_min_mm: Number(rate.size_min_mm),
      size_max_mm: Number(rate.size_max_mm),
      label: lysingFor(rate),
      rate_scope: rate.scope,
      stakar,
      rate_an_vsk: Number(rate.rate_an_vsk),
    });
  }
  for (const h of holeBy.values()) {
    h.an_vsk = h.stakar * h.rate_an_vsk;
    h.m_vsk = Math.round(h.an_vsk * 1.24);
    holes_an_vsk += h.an_vsk;
    holes.push(h);
  }
  holes.sort((a,b) => b.an_vsk - a.an_vsk);
  // Öll verð (eigin verðskrá ef til, annars generic) — Efnislistinn getur bætt við stærð handvirkt.
  const allRates = [...rateBySize.values()]
    .sort((a, b) => Number(a.size_min_mm) - Number(b.size_min_mm))
    .map((r) => ({ size_label: r.size_label, size_min_mm: Number(r.size_min_mm), size_max_mm: Number(r.size_max_mm),
      rate_an_vsk: Number(r.rate_an_vsk), label: lysingFor(r), rate_scope: r.scope }));

  const holes_m_vsk = Math.round(holes_an_vsk * 1.24);
  const bands_m_vsk = bandsOverride != null ? bandsOverride : 0;
  const total_m_vsk = holes_m_vsk + bands_m_vsk;

  // ── Áunnið (25.11.2026, Agnar: „notumst bara við verkin sem eru skráð per mánuð fyrir Heklureit").
  //    Áunnið sem á eftir að senda = OPIN drög (status 'draft') — Efnislistar mánaðarins sem eru ekki komnir í reikning.
  //    Allt sem er 'invoiced' er sent (og í reynd greitt). Eldri aðferðin (núv. gata-verðmæti − rukkað) var RÖNG og er
  //    fallin: reikningarnir bera líka bönd/kraga/metra/akstur, svo gata-verðmæti má ekki draga frá reikningsupphæð.
  //    Holes-verðmæti er hér AÐEINS til upplýsingar. `holes` er núverandi heild því aunnid-hamur sleppti mánaðarsíunni. ──
  let aunnidOut = null;
  if (aunnid) {
    const allDrafts = (billedDrafts || []).filter((d) => d && d.status !== 'skipped');
    const openDrafts = allDrafts.filter((d) => d.status === 'draft');
    const invoicedDrafts = allDrafts.filter((d) => d.status === 'invoiced');
    const sum = (arr) => arr.reduce((a, d) => a + (Number(d.total_m_vsk) || 0), 0);
    const invoicedMonths = invoicedDrafts.map((d) => d.work_month).filter(Boolean).sort();
    const current_got = holes.reduce((a, h) => a + (Number(h.stakar) || 0), 0);
    aunnidOut = {
      unsent_m_vsk: sum(openDrafts),                 // AÐAL: áunnið sem á eftir að senda = opin drög
      open_drafts: openDrafts
        .map((d) => ({ work_month: d.work_month, total_m_vsk: Number(d.total_m_vsk) || 0 }))
        .sort((a, b) => String(a.work_month).localeCompare(String(b.work_month))),
      invoiced_m_vsk: sum(invoicedDrafts),           // heild Efnislista sem komnir eru í reikning (gegnum Drög-stöð)
      invoiced_months: invoicedMonths,
      last_invoiced_month: invoicedMonths[invoicedMonths.length - 1] || null,
      current_value_m_vsk: holes_m_vsk,              // AÐEINS til upplýsingar: núverandi verðmæti allra kláraðra gata
      current_got,
    };
  }

  // Bönd/Kragar rate tables (kragi = Eldvarnarkragi, bordi = Eldvarnar borði/band).
  // Quantities are entered manually in the form (not in Ajour); these are the
  // unit prices the form multiplies against the entered magn.
  const kragar = bandRates.filter(r => r.category === 'kragi')
    .map(r => ({ size_label: r.size_label, size_mm: r.size_min_mm, rate_an_vsk: Number(r.rate_an_vsk) }));
  const bordar = bandRates.filter(r => r.category === 'bordi')
    .map(r => ({ size_label: r.size_label, size_mm: r.size_min_mm, rate_an_vsk: Number(r.rate_an_vsk) }));

  // Ókláruð göt per verðskrárbil — vistast með drögunum svo handvirk viðbót tvítelst ekki þegar þau klárast (_gata-magn.js).
  const opnar_staerdir = {};
  for (const [group, n] of Object.entries(opnar)) {
    const m = group.match(/(\d{3,4})-(\d{3,4})/);
    if (!m) continue;
    const lo = parseInt(m[1], 10), hi = parseInt(m[2], 10);
    const r = rateBySize.get(`${lo}-${hi}`) || bilFyrirMidju(lo, hi);
    if (r) { const k = `${Number(r.size_min_mm)}-${Number(r.size_max_mm)}`; opnar_staerdir[k] = (opnar_staerdir[k] || 0) + n; }
  }

  // ?drog=1 (04.12.2026) → hvernig vistuð drög mánaðarins teljast upp úr Ajour NÚNA, sama regla og sjálfvirka starfið
  // (_gata-magn.js). `frosid` = ástæðan þegar þau eru ekki talin upp (send, reikningsfærð …). Les aðeins.
  let drag = null;
  if (klarad && qs.drog === '1') {
    const nofn = encodeURIComponent(`(${[...new Set([worksite, ...ajourNames])].map(n => `"${n}"`).join(',')})`);
    const rod = (await fetchAll('invoice_drafts', `select=*&worksite_name=in.${nofn}&work_month=eq.${encodeURIComponent(month)}&order=updated_at.desc.nullslast`).catch(() => []))[0];
    if (rod) {
      const metaLykill = encodeURIComponent(`draftinv|${rod.worksite_name}|${rod.work_month}`);
      const meta = await fetchAll('krofur_yfirlit_meta', `select=sent,done,hidden,confirmed,wf_state&inv_key=eq.${metaLykill}`).catch(() => null);
      const uppgjor = { holes, all_rates: allRates, opnar_staerdir };
      const frosid = meta === null ? 'staða sendingar náðist ekki' : (G.frosid(rod, meta[0]) || (G.tomtSvar(rod, uppgjor) ? 'Ajour skilaði engum götum' : null));
      drag = { id: rod.id, updated_at: rod.updated_at, frosid };
      if (!frosid) {
        const s = G.sameina(rod, uppgjor);
        Object.assign(drag, { linur: s.linur, got: s.got, total: s.total, breytt: G.breytt(rod, s), got_adur: G.gatLinur(rod).reduce((a, m) => a + (Number(m.qty) || 0), 0) });
      }
    }
  }

  return json(200, {
    worksite,
    month,
    drag,
    ajour_projects: ajourNames,
    rate_scope: rateScope || 'generic',
    klarad,
    holes,
    aunnid: aunnidOut,
    all_rates: allRates,
    by_day: byDay,
    opnar: Object.entries(opnar).map(([group, stakar]) => ({ group, stakar })),
    opnar_staerdir,
    ferskleiki: { last_import: (nyjast[0] || {}).imported_at || null, last_registration: (seinast[0] || {}).execution_date || null, last_sync: (syncInfo && syncInfo.synced_at) || null },
    unmapped,
    samraemt,
    band_rates: { kragi: kragar, bordi: bordar },
    totals: {
      holes_an_vsk,
      holes_m_vsk,
      bands_m_vsk,
      bands_source: bandsOverride != null ? 'override' : 'not_provided',
      total_m_vsk,
    },
    note: 'Bönd/Kragar are not in Ajour for these worksites — quantities are entered manually in the form against band_rates. Pass ?bands_m_vsk=NNN to include a manual total.',
  });
};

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

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'gata-uppgjor' }); }
