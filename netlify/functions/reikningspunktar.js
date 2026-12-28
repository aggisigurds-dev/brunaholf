// reikningspunktar.js — Drög-stöð: innhólf fyrir reikningspunkta sem safnast yfir tíma
// áður en reikningur er sendur (Agnar 04.09.2026). Tafla `reikningspunktar`
// (sql/2026-09-05_reikningspunktar.sql). Sama byggingarmynstur og field-app.js.
//
//   GET  /api/reikningspunktar[?status=nytt,flokkad][&worksite=..][&month=YYYY-MM][&limit=N]
//        → { rows }                                   punktar, nýjustu fyrst
//   GET  /api/reikningspunktar?op=stada
//        → { verk:[{ws, wm, total, fixed, hours, customer, kt, checks{…}, ready, punktar, …}] }
//          gátlistinn per drög — REIKNAÐUR úr því sem er til (invoice_drafts, efnislisti_documents,
//          pricing_guide + customer_worksite_map, krofur_yfirlit_meta, Redder, punktar), aldrei geymdur
//   POST { action:'add', raw, source?, author?, client_id?, attachments?, worksite_name?, work_month? }
//        → { row } · sami client_id aftur → eldri röðin með duplicate:true
//   POST { action:'set', id, worksite_name?, work_month?, status?, ai? }       handvirk röðun / staða
//   POST { action:'apply', id, tegund, klst?, ev_klst?, efni:{label,price,qty}?, upphaed?,
//          customer_name?, kennitala?, worksite_name?, work_month? }
//        → skrifar í invoice_drafts (hluta-PATCH, býr til röð ef vantar), bætir nótulínu,
//          endurreiknar upphæð, merkir punktinn 'notad' með applied-afriti. EINA skrifleiðin í drögin.
//   POST { action:'delete', id }
//
// Reglur (sjá plan): punktur tapast aldrei (raw skrifast fyrst, óbreytt); gervigreind leggur til
// en skrifar aldrei — aðeins 'apply' snertir invoice_drafts, og aðeins þegar Agnar ýtir á ✓.
// Aðgangur: P.requireStaff — virkur um leið og HUB_STAFF_PASSWORD er sett (fail-open þangað til,
// eins og hubbinn sjálfur).

const P = require('./_portal');
const G = require('./_drogstod-gatlisti');
const { verktaxti } = require('./_verktaxti');   // taxti: Verðskrá → síðustu drög → sjálfgefinn

const SOURCES = ['hub', 'simi', 'postur', 'mynd', 'rodd'];
const STATUS = ['nytt', 'flokkad', 'notad', 'hafnad'];
const TEGUND = ['klst', 'efni', 'gjald', 'greidandi', 'upplysing', 'spurning'];
// Eitt sameiginlegt innhólf fyrir bæði félögin (Agnar 05.09.2026: „aðallega fyrir
// slokkvitaeki … en má alveg vera eitt sameiginlegt"). Fyrir Brunahólf er markið
// drög (verkstaður|mánuður) í invoice_drafts; fyrir Slökkvitæki er markið KÚNNI
// (fyrirtaeki.nafn í worksite_name, work_month valfrjálst) — reikningurinn sjálfur
// verður til í Slökkvitæki-appinu, svo 'apply' merkir punktinn aðeins notaðan þar.
const FELAG = ['brunaholf', 'slokkvitaeki'];

const isMonth = (s) => /^\d{4}-\d{2}$/.test(String(s || ''));
const lc = (s) => String(s || '').trim().toLowerCase();
const digits = (s) => String(s || '').replace(/\D/g, '');
const num = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
const r2 = (n) => Math.round(num(n) * 100) / 100;
const monthsAgo = require('../../js/manudir.js').fyrir;
function dmy(iso) { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; }

async function all(qs) {
  const r = await P.sbGet(qs);
  if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()).slice(0, 200));
  return r.json();
}
async function allPages(qs) {
  const out = []; const lim = 1000;
  for (let off = 0; ; off += lim) {
    const rows = await all(`${qs}&limit=${lim}&offset=${off}`);
    out.push(...rows);
    if (rows.length < lim) break;
  }
  return out;
}
async function del(path) {
  return fetch(`${P.SUPABASE_URL}/rest/v1/${path}`, { method: 'DELETE', headers: { apikey: P.SUPABASE_KEY, Authorization: 'Bearer ' + P.SUPABASE_KEY } });
}

// CORS a oll svor: soluborð Slokkvitaekis (annad len) saekir draft-korfuna med ?id= (patch 352, 05.09.2026).
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
// Nóta opin í tveimur tækjum: `adur` = textinn sem vafrinn byrjaði á, `nytt` = það sem hann sendir, `nu` = það sem stendur.
// Línur sem standa nú en voru hvorki í `adur` né `nytt` komu annars staðar frá og bætast aftan við.
function sameinaNotu(adur, nytt, nu) {
  const hrein = (s) => String(s || '').split('\n').map((l) => l.trim());
  if (String(nu || '') === adur || !String(nu || '').trim()) return nytt;
  const thekkt = new Set(hrein(adur).concat(hrein(nytt)));
  const annarra = String(nu).split('\n').filter((l) => l.trim() && !thekkt.has(l.trim()));
  return annarra.length ? [nytt.replace(/\s+$/, ''), ...annarra].filter(Boolean).join('\n') : nytt;
}
exports._sameinaNotu = sameinaNotu;

exports.handler = async (event) => {
  const r = await innri(event);
  if (r && typeof r === 'object') r.headers = Object.assign({}, r.headers || {}, CORS);
  return r;
};
async function innri(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' }, body: '' };
  if (!P.dbReady()) return P.json(500, { error: 'Supabase env missing' });
  const g = P.requireStaff(event); if (g) return g;
  try {
    if (event.httpMethod === 'GET') return await handleGet(event);
    if (event.httpMethod === 'POST') return await handlePost(event);
    return P.json(405, { error: 'Method not allowed' });
  } catch (e) {
    return P.json(500, { error: e.message || String(e) });
  }
};

// ── GET ────────────────────────────────────────────────────────────────────
async function handleGet(event) {
  const q = event.queryStringParameters || {};
  if (q.op === 'stada') return P.json(200, await stada());
  // Vörulisti Slökkvitækis fyrir draft-körfuna (05.09.2026) — sömu verð og söluborðið notar.
  if (q.op === 'vorur') return P.json(200, { vorur: await all('vorur?select=id,nafn,verd_an_vsk,vsk_prosenta,flokkur&virkt=eq.true&order=nafn&limit=2000') });
  // Hookurinn á endurrukkunaraðilann (Agnar 06.09.2026: „mun þetta koma inn eða einhvers konar viðvörun"):
  // söluborðið og brunakerfisskýrslan spyrja hér þegar kúnni er valinn. Skilar punktum með 🧾 sem
  // ekki hafa verið sendir í söluborð, á kúnna eftir nafni (worksite_name) og/eða kennitölu (karfa.kunni.kt
  // eða fyrirtaeki með sömu kt — kt = hver borgar, nafn = staðurinn).
  if (q.op === 'bidur') {
    const kt = digits(q.kt); const nafn = lc(q.kunni);
    if (!kt && !nafn) return P.json(400, { error: 'kt eða kunni vantar' });
    let nofn = new Set(); if (nafn) nofn.add(nafn);
    if (kt) {
      // 10.11.2026: `limit=2000` í einu kalli skilaði 1000 af 1.284 félögum (PostgREST-þak) án raðar, svo punktar sem
      // biðu félags utan þeirra 1000 komu aldrei upp við kennitölu. Flett með fastri röð.
      const fl = await allPages('fyrirtaeki?select=nafn,kennitala&deleted_at=is.null&order=id').catch(() => []);
      for (const f of fl) if (digits(f.kennitala) === kt && f.nafn) nofn.add(lc(f.nafn));
    }
    const rows = await all("reikningspunktar?select=id,felag,status,worksite_name,karfa,updated_at&felag=eq.slokkvitaeki&status=in.(nytt,flokkad)&karfa=not.is.null&order=updated_at.desc&limit=400");
    const out = []; let innkS = 0, salaS = 0, n = 0;
    for (const r of rows) {
      const k = r.karfa && typeof r.karfa === 'object' ? r.karfa : {};
      const list = Array.isArray(k.kostnadur) ? k.kostnadur : [];
      if (!list.length || k.sent_at) continue;
      const kk = (k.kunni && typeof k.kunni === 'object') ? k.kunni : {};
      const hit = nofn.has(lc(r.worksite_name)) || (kt && digits(kk.kt) === kt);
      if (!hit) continue;
      const entries = list.map((inv) => {
        let innk = 0, sala = 0;
        for (const l of (inv.lines || [])) { innk += num(l.qty) * num(l.cost); sala += num(l.qty) * num(l.sell); }
        return { id: inv.id, birgir: inv.birgir || '', nr: inv.nr || '', dags: inv.dags || null, kredit: !!inv.kredit, linur: (inv.lines || []).length, innkaup_an_vsk: Math.round(innk), endurkrafa_an_vsk: Math.round(sala), pdf: inv.pdf && inv.pdf.url ? inv.pdf.url : null };
      });
      const innk = entries.reduce((a, e) => a + e.innkaup_an_vsk, 0), sala = entries.reduce((a, e) => a + e.endurkrafa_an_vsk, 0);
      innkS += innk; salaS += sala; n += entries.length;
      out.push({ punktur: r.id, kunni: r.worksite_name || kk.nafn || null, kt: kk.kt || null, entries, innkaup_an_vsk: innk, endurkrafa_an_vsk: sala, updated_at: r.updated_at });
    }
    return P.json(200, { rows: out, samtals: { n, innkaup_an_vsk: innkS, endurkrafa_an_vsk: salaS } });
  }
  // Handskráðir kostnaðarreikningar úr körfum punktanna (06.09.2026) — Efniskostnaðar-síðan sýnir þá.
  if (q.op === 'kostnadur') {
    const rows = await all('reikningspunktar?select=id,felag,status,worksite_name,work_month,karfa,created_at,updated_at&karfa=not.is.null&order=updated_at.desc&limit=500');
    const out = [];
    for (const r of rows) {
      const k = r.karfa && typeof r.karfa === 'object' ? r.karfa : {};
      for (const inv of (Array.isArray(k.kostnadur) ? k.kostnadur : [])) {
        let innk = 0, sala = 0;
        for (const l of (inv.lines || [])) { innk += num(l.qty) * num(l.cost); sala += num(l.qty) * num(l.sell); }
        out.push({ punktur: r.id, felag: r.felag, status: r.status, kunni: r.worksite_name || (k.kunni && k.kunni.nafn) || null, work_month: r.work_month,
          id: inv.id, birgir: inv.birgir || '', nr: inv.nr || '', dags: inv.dags || null, afsl_pct: num(inv.afsl_pct), linur: (inv.lines || []).length,
          pdf: inv.pdf || null, kredit: !!inv.kredit, afhending: (inv.ai && inv.ai.afhending) || '', innkaup_an_vsk: Math.round(innk), endurkrafa_an_vsk: Math.round(sala), sent_at: k.sent_at || null, bokhald_at: inv.bokhald_at || null, updated_at: r.updated_at });
      }
    }
    return P.json(200, { rows: out });
  }
  // Einn punktur með körfu — söluborðið (patch 352) sækir hann þvert á lén með ?karfa=<id>.
  if (q.id) { const [row] = await all(`reikningspunktar?select=*&id=eq.${Number(q.id) || 0}`); return row ? P.json(200, { row }) : P.json(404, { error: 'Punktur fannst ekki' }); }

  const parts = ['select=*', 'order=created_at.desc'];
  if (q.status) {
    const st = String(q.status).split(',').map((s) => s.trim()).filter((s) => STATUS.includes(s));
    if (st.length === 1) parts.push(`status=eq.${st[0]}`);
    else if (st.length > 1) parts.push(`status=in.(${st.join(',')})`);
  }
  if (q.worksite) parts.push(`worksite_name=eq.${encodeURIComponent(q.worksite)}`);
  if (isMonth(q.month)) parts.push(`work_month=eq.${q.month}`);
  if (FELAG.includes(q.felag)) parts.push(`felag=eq.${q.felag}`);
  const lim = Math.min(1000, Math.max(1, parseInt(q.limit, 10) || 500));
  const rows = await all(`reikningspunktar?${parts.join('&')}&limit=${lim}`);
  return P.json(200, { rows });
}

// Gátlistinn per drög. Átta atriði, öll reiknuð (netfang reiknings og Payday-skráning bættust við í plani 006 —
// ómæld athugun er sleppt, aldrei sýnd rauð) — sé eitthvað rautt sést nákvæmlega hvað vantar áður en „Senda í bókun" á við.
async function stada() {
  const cutoff = monthsAgo(4);
  const [drafts, docs, pg, cwmap, meta, notes, aliases, redder, felog, info, payday] = await Promise.all([
    allPages(`invoice_drafts?select=worksite_name,work_month,status,source,total_m_vsk,fixed_total,customer_name,kennitala,hours_dagvinna,hours_eftirvinna,materials_total,notes,updated_at&work_month=gte.${cutoff}&order=work_month.desc`),
    allPages(`efnislisti_documents?select=worksite_name,work_month,doc_type,is_primary&work_month=gte.${cutoff}`).catch(() => []),
    all('pricing_guide?select=worksite_name,customer_name,kennitala').catch(() => []),
    allPages('customer_worksite_map?select=worksite_name,customer_name,netfang').catch(() => []),
    allPages('krofur_yfirlit_meta?select=inv_key,confirmed,sent,sent_at,paid,hidden').catch(() => []),
    allPages('reikningspunktar?select=id,felag,worksite_name,work_month,status,raw,ai,created_at,source&status=in.(nytt,flokkad)'),
    all('project_aliases?select=canonical_name,alias').catch(() => []),
    allPages(`redder_invoices?select=worksite_match,dagsetning,month_override,an_vsk&dagsetning=gte.${cutoff}-01`).catch(() => []),
    // Kúnnar Slökkvitækis — nöfn + kt fyrir SL-hlið stöðvarinnar (leitarlisti og auðkenning).
    allPages('fyrirtaeki?select=id,nafn,kennitala,athugasemdir&deleted_at=is.null&order=nafn').catch(() => []),
    allPages('customer_info?select=customer_name,invoice_email').catch(() => null),
    allPages('payday_vidskiptavinir?select=ssn,netfang').catch(() => null),
  ]);

  // Greiðanda-keðjan — sama og krofu-yfirlit-bru.js: handvirk tenging → Verðskrá.
  const amap = {}; for (const a of aliases) if (a && a.alias) amap[a.alias] = a.canonical_name;
  const payer = new Map(), payerKt = new Map();
  for (const m of cwmap) { const w = lc(m.worksite_name), p = String(m.customer_name || '').trim(); if (w && p && !payer.has(w)) payer.set(w, p); }
  for (const g of pg) {
    const w = lc(g.worksite_name), p = String(g.customer_name || '').trim();
    if (w && p && !payer.has(w)) payer.set(w, p);
    if (w && digits(g.kennitala)) payerKt.set(w, digits(g.kennitala));
  }
  // Redder án vsk per (verkstaður|mánuður) — month_override ræður eins og annars staðar.
  const redderBy = {};
  for (const inv of redder) {
    const ws = amap[inv.worksite_match] || inv.worksite_match; if (!ws) continue;
    const m = isMonth(inv.month_override) ? inv.month_override : String(inv.dagsetning || '').slice(0, 7);
    const k = lc(ws) + '|' + m; redderBy[k] = (redderBy[k] || 0) + num(inv.an_vsk);
  }
  const docBy = {};
  for (const d of docs) {
    const k = lc(d.worksite_name) + '|' + d.work_month;
    if (d.is_primary || /^efnislisti(_timabok)?_pdf$/.test(String(d.doc_type || ''))) docBy[k] = true;
  }
  const notesBy = {}; let unfiled = 0;
  const kunnarBy = {};                                   // Slökkvitæki: punktar per kúnna
  for (const n of notes) {
    if (n.felag === 'slokkvitaeki') {
      if (n.worksite_name) { const k = lc(n.worksite_name); (kunnarBy[k] = kunnarBy[k] || { kunni: n.worksite_name, ids: [] }).ids.push(n.id); }
      else unfiled++;
      continue;
    }
    if (n.worksite_name && isMonth(n.work_month)) { const k = lc(n.worksite_name) + '|' + n.work_month; (notesBy[k] = notesBy[k] || []).push(n.id); }
    else unfiled++;
  }
  const felagBy = new Map(felog.map((f) => [lc(f.nafn), f]));
  const kunnar = Object.values(kunnarBy).map((k) => {
    const f = felagBy.get(lc(k.kunni)) || null;
    return { kunni: k.kunni, punktar: k.ids.length, punktar_ids: k.ids, id: f ? f.id : null, kt: f ? digits(f.kennitala) : '', thekktur: !!f, athugasemdir: f ? (f.athugasemdir || '') : '' };
  }).sort((a, b) => b.punktar - a.punktar || a.kunni.localeCompare(b.kunni, 'is'));
  const metaBy = new Map(meta.map((m) => [m.inv_key, m]));
  // Netfang reiknings og Payday-skráning (plan 006). Tómur eða brostinn lestur er EKKI „vantar" — þá er athugunin ómæld og
  // sleppt úr gátlistanum (ekki sýnd rauð, ekki talin í ready), og nafn hennar fer í omaeld_athuganir.
  const omaeld = [];
  const infoOk = Array.isArray(info) && info.length > 0, paydayOk = Array.isArray(payday) && payday.length > 0;
  if (!infoOk || !paydayOk) omaeld.push('netfang');
  if (!paydayOk) omaeld.push('payday');
  const upp = G.uppflettingar({ info: infoOk ? info : [], payday: paydayOk ? payday : [], cwmap });

  const verk = [];
  for (const d of drafts) {
    if (!['draft', 'overdue'].includes(String(d.status || 'draft'))) continue;   // sameinað/sleppt/rukkað er ekki „í smíðum"
    const ws = d.worksite_name, wm = d.work_month; if (!ws || !isMonth(wm)) continue;
    const k = lc(ws) + '|' + wm;
    const mt = metaBy.get(`draftinv|${ws}|${wm}`) || {};
    if (mt.paid) continue;
    const hours = r2(num(d.hours_dagvinna) + num(d.hours_eftirvinna));
    const fixed = num(d.fixed_total), total = num(d.total_m_vsk), red = Math.round(redderBy[k] || 0);
    const customer = String(d.customer_name || payer.get(lc(ws)) || '').trim();
    const kt = digits(d.kennitala) || payerKt.get(lc(ws)) || '';
    const open = notesBy[k] || [];
    const checks = {
      timar: hours > 0 || fixed > 0,
      efni: fixed > 0 || red === 0 || num(d.materials_total) > 0,
      greidandi: !!(customer && kt),
      upphaed: total > 0,
      skjol: !!docBy[k],
      punktar: open.length === 0,
    };
    const ga = G.greidandaAthuganir({ customer, kt, ws }, upp);
    if (!omaeld.includes('netfang')) checks.netfang = ga.netfang;
    if (!omaeld.includes('payday')) checks.payday = ga.payday;
    verk.push({
      ws, wm, source: d.source, total, fixed, hours, hours_dv: r2(d.hours_dagvinna), hours_ev: r2(d.hours_eftirvinna),
      materials_total: Math.round(num(d.materials_total)), redder: red, customer, kt,
      checks, ready: Object.values(checks).every(Boolean), punktar: open.length, punktar_ids: open,
      confirmed: !!mt.confirmed, sent: !!mt.sent, sent_at: mt.sent_at || null, hidden: !!mt.hidden,
      notes: d.notes || '', updated_at: d.updated_at,
    });
  }
  // Tilbúin verk aftast (þau bíða bara sendingar), annars þau með flesta punkta fyrst, svo nýjast.
  verk.sort((a, b) => (a.ready - b.ready) || (b.punktar - a.punktar) || String(b.wm).localeCompare(String(a.wm)));
  return {
    generated_at: new Date().toISOString(), cutoff, verk, unfiled, omaeld_athuganir: omaeld, alls: verk.length, tilbuin: verk.filter((v) => v.ready).length,
    kunnar, kunnalisti: felog.map((f) => f.nafn).filter(Boolean),
    kunnaIds: Object.fromEntries(felog.filter((f) => f.nafn && f.id).map((f) => [f.nafn, f.id])),   // 🏢 prófíl-hlekkir (06.09.2026)
  };
}

// ── POST ───────────────────────────────────────────────────────────────────
async function handlePost(event) {
  let b;
  try { b = JSON.parse(event.body || '{}'); } catch { return P.json(400, { error: 'Invalid JSON' }); }
  const action = b.action || 'add';
  const now = new Date().toISOString();

  if (action === 'add') {
    const raw = String(b.raw || '').trim().slice(0, 4000);
    if (!raw && !(Array.isArray(b.attachments) && b.attachments.length)) return P.json(400, { error: 'Punkturinn er tómur' });
    if (b.client_id) {
      const ex = await all(`reikningspunktar?select=*&client_id=eq.${encodeURIComponent(String(b.client_id))}`);
      if (ex.length) return P.json(200, { row: ex[0], duplicate: true });
    }
    const row = {
      raw: raw || '(mynd)',
      felag: FELAG.includes(b.felag) ? b.felag : 'brunaholf',
      source: SOURCES.includes(b.source) ? b.source : 'hub',
      author: b.author ? String(b.author).trim().slice(0, 60) : null,
      client_id: b.client_id ? String(b.client_id).slice(0, 80) : null,
      attachments: Array.isArray(b.attachments) ? b.attachments.slice(0, 20) : [],
      status: 'nytt',
      worksite_name: b.worksite_name ? String(b.worksite_name).trim().slice(0, 200) : null,
      work_month: isMonth(b.work_month) ? b.work_month : null,
    };
    const r = await P.sbPost('reikningspunktar', row);
    if (!r.ok) return P.json(r.status, { error: (await r.text()).slice(0, 300) });
    const rows = await r.json();
    return P.json(200, { row: rows[0] });
  }

  if (action === 'set') {
    const id = Number(b.id); if (!id) return P.json(400, { error: 'id vantar' });
    const patch = { updated_at: now };
    if (b.worksite_name !== undefined) patch.worksite_name = b.worksite_name ? String(b.worksite_name).trim().slice(0, 200) : null;
    if (b.work_month !== undefined) patch.work_month = isMonth(b.work_month) ? b.work_month : null;
    if (b.status !== undefined) { if (!STATUS.includes(b.status)) return P.json(400, { error: 'status ógilt' }); patch.status = b.status; }
    if (b.felag !== undefined) { if (!FELAG.includes(b.felag)) return P.json(400, { error: 'felag ógilt' }); patch.felag = b.felag; }
    if (b.ai !== undefined) patch.ai = b.ai;
    if (b.raw !== undefined) patch.raw = String(b.raw).slice(0, 4000);   // krassblað — Agnar skrifar inn á punktinn (05.09.2026)
    const r = await P.sbPatch(`reikningspunktar?id=eq.${id}`, patch);
    if (!r.ok) return P.json(r.status, { error: (await r.text()).slice(0, 300) });
    const rows = await r.json();
    return P.json(200, { row: rows[0] || null });
  }

  // Viðhengi á punkt sem er þegar til (06.09.2026) — áður varð hver mynd/PDF sér punktur.
  if (action === 'attach') {
    const id = Number(b.id); if (!id) return P.json(400, { error: 'id vantar' });
    const a = b.attachment && typeof b.attachment === 'object' ? b.attachment : null;
    if (!a || !(a.url || a.drive_file_id)) return P.json(400, { error: 'viðhengi vantar' });
    const [note] = await all(`reikningspunktar?select=id,attachments&id=eq.${id}`);
    if (!note) return P.json(404, { error: 'Punktur fannst ekki' });
    const list = (Array.isArray(note.attachments) ? note.attachments : []).concat([{ drive_file_id: a.drive_file_id || null, title: String(a.title || 'skrá').slice(0, 120), url: String(a.url || '').slice(0, 400) }]).slice(-20);
    const r = await P.sbPatch(`reikningspunktar?id=eq.${id}`, { attachments: list, updated_at: now });
    if (!r.ok) return P.json(r.status, { error: (await r.text()).slice(0, 300) });
    const rows = await r.json();
    return P.json(200, { row: rows[0] || null });
  }

  if (action === 'delete') {
    const id = Number(b.id); if (!id) return P.json(400, { error: 'id vantar' });
    const r = await del(`reikningspunktar?id=eq.${id}`);
    return r.ok ? P.json(200, { ok: true }) : P.json(r.status, { error: (await r.text()).slice(0, 300) });
  }

  if (action === 'apply') return apply(b, now);
  if (action === 'karfa') return karfa(b, now);
  if (action === 'lesa_kostnad') return lesaKostnad(b, now);
  if (action === 'kost_til_korfu') return kostTilKorfu(b, now);
  if (action === 'kost_set') return kostSet(b, now);
  // Krass á kúnnann / verkið úr Valið-dálknum (05.09.2026) — sömu reitir og appið/Efnislistinn nota.
  // 16.12.2026 (8d0cbdfa): reiturinn var skrifaður yfir í heilu, svo gamall texti í einu tæki þurrkaði það sem hitt hafði
  // bætt við. Vafrinn sendir nú `adur` (textann sem hann byrjaði á); línur sem hafa bæst við síðan fylgja með.
  if (action === 'kunni_nota') {
    const nafn = String(b.nafn || '').trim(); if (!nafn) return P.json(400, { error: 'nafn vantar' });
    const sia = `fyrirtaeki?nafn=eq.${encodeURIComponent(nafn)}&deleted_at=is.null`;
    let athugasemdir = String(b.athugasemdir || '').slice(0, 4000);
    if (typeof b.adur === 'string') for (const rod of await all(`${sia}&select=athugasemdir`)) athugasemdir = sameinaNotu(b.adur, athugasemdir, rod.athugasemdir);
    const r = await P.sbPatch(sia, { athugasemdir });
    if (!r.ok) return P.json(r.status, { error: (await r.text()).slice(0, 300) });
    const rows = await r.json(); return P.json(200, { ok: true, n: rows.length, athugasemdir });
  }
  if (action === 'verk_nota') {
    const ws = String(b.worksite_name || '').trim(); if (!ws || !isMonth(b.work_month)) return P.json(400, { error: 'verk og mánuð vantar' });
    const sia = `invoice_drafts?worksite_name=eq.${encodeURIComponent(ws)}&work_month=eq.${b.work_month}`;
    let notes = String(b.notes || '').slice(0, 8000);
    if (typeof b.adur === 'string') for (const rod of await all(`${sia}&select=notes`)) notes = sameinaNotu(b.adur, notes, rod.notes);
    const r = await P.sbPatch(sia, { notes, updated_at: now });
    if (!r.ok) return P.json(r.status, { error: (await r.text()).slice(0, 300) });
    const rows = await r.json(); return P.json(200, { ok: true, n: rows.length, notes });
  }

  return P.json(400, { error: 'Óþekkt action' });
}

// Draft-karfa (Agnar 05.09.2026): „nýr flokkur — ekki venjuleg sala, ekki drög í solur, heldur
// bara draft-karfa sem flækist ekki í neitt fyrr en hún er kláruð í söluborði.“ Býr AÐEINS í
// reikningspunktar.karfa. Kúnninn er leystur úr worksite_name (fyrirtaeki.nafn) svo
// söluborðið fái id + kt + fastan afslátt; tölur reiknaðar hér líka svo flögur stemmi.
// ── Kostnaðarreikningar (06.09.2026) ─────────────────────────────────────
// lesa_kostnad: AI les birgjareikninginn (PDF eða mynd, sótt úr Supabase Storage) og fyllir
// birgi, nr., dags., afslátt og línur í 🧾-færsluna í körfunni. Claude fær skjalið SJÁLFT
// (document/image block) — engin OCR-keðja, skannaðir reikningar lesast líka. Skrifar aðeins
// í karfa.kostnadur[kid]; tölur eru síðan sýnilegar og ritanlegar á punktinum (Drög-stöð).
const KOST_MODEL = process.env.KOST_MODEL || process.env.PUNKTUR_MODEL || 'claude-sonnet-5';
const KOST_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['birgir', 'nr', 'dags', 'afsl_pct', 'afhending', 'kredit', 'lines', 'samtals_an_vsk', 'samtals_m_vsk', 'athugasemd'],
  properties: {
    kredit: { type: 'boolean', description: 'true ef skjalið er kreditnóta/kreditreikningur (vörum skilað, endurgreiðsla) — annars false' },
    birgir: { type: 'string', description: 'Nafn birgjans/seljanda (fyrirtækið sem gaf reikninginn út)' },
    afhending: { type: 'string', description: 'Afhendingarstaður/-heimilisfang eða verkheiti sem stendur á reikningnum (oft með litlum stöfum, t.d. „Brúarholt 4"), annars tómur strengur' },
    nr: { type: 'string', description: 'Reikningsnúmer eins og það stendur á reikningnum, annars tómur strengur' },
    dags: { type: 'string', description: 'Dagsetning reiknings YYYY-MM-DD, annars tómur strengur' },
    afsl_pct: { type: 'number', description: 'Afsláttarprósenta sem kaupandinn fékk (t.d. 30 fyrir 30%). 0 ef enginn afsláttur kemur fram.' },
    lines: {
      type: 'array', description: 'Vörulínur reikningsins. Flutningur/þjónustugjöld sem sér-línur ef þau eru á reikningnum.',
      items: {
        type: 'object', additionalProperties: false, required: ['desc', 'qty', 'unit_cost_ex_vat', 'disc_pct', 'unit_list_ex_vat', 'vsk_pct'],
        properties: {
          desc: { type: 'string', description: 'Vöruheiti/lýsing (vörunúmer má fylgja)' },
          qty: { type: 'number', description: 'Magn' },
          unit_cost_ex_vat: { type: 'number', description: 'Einingarverð ÁN vsk sem kaupandinn borgaði (eftir afslátt línu). ISK.' },
          disc_pct: { type: 'number', description: 'Afsláttarprósenta ÞESSARAR línu ef hún kemur fram (t.d. 30 eða 35), annars 0' },
          unit_list_ex_vat: { type: 'number', description: 'Einingarverð ÁN vsk FYRIR afslátt (listaverð) ef það kemur fram á reikningnum, annars 0' },
          vsk_pct: { type: 'number', description: 'VSK-prósenta línunnar (24 eða 11), 24 ef óljóst' },
        },
      },
    },
    samtals_an_vsk: { type: 'number', description: 'Samtals reiknings án vsk' },
    samtals_m_vsk: { type: 'number', description: 'Samtals reiknings með vsk' },
    athugasemd: { type: 'string', description: 'Stutt athugasemd ef eitthvað er óljóst (t.d. kreditnóta, gjaldmiðill ekki ISK, margar síður), annars tómur strengur' },
  },
};
async function lesaKostnad(b, now) {
  const id = Number(b.id); const kid = String(b.kid || '');
  if (!id || !kid) return P.json(400, { error: 'id og kid vantar' });
  const key = process.env.ANTHROPIC_API_KEY || '';
  if (!key) return P.json(503, { ok: false, error: 'ANTHROPIC_API_KEY vantar í Netlify' });
  const [note] = await all(`reikningspunktar?select=*&id=eq.${id}`);
  if (!note) return P.json(404, { error: 'Punktur fannst ekki' });
  const k = (note.karfa && typeof note.karfa === 'object') ? note.karfa : { lines: [] };
  const list = Array.isArray(k.kostnadur) ? k.kostnadur : [];
  const inv = list.find((x) => x && x.id === kid);
  if (!inv) return P.json(404, { error: 'Kostnaðarreikningur fannst ekki á punktinum' });
  const url = inv.pdf && inv.pdf.url;
  if (!url) return P.json(400, { ok: false, error: 'Ekkert PDF/mynd á reikningnum' });

  const rf = await fetch(url);
  if (!rf.ok) return P.json(502, { ok: false, error: 'Náði ekki skjalinu (' + rf.status + ')' });
  const buf = Buffer.from(await rf.arrayBuffer());
  if (buf.length > 20 * 1024 * 1024) return P.json(413, { ok: false, error: 'Skjalið er of stórt' });
  const title = String((inv.pdf && inv.pdf.title) || '');
  const isPdf = buf.slice(0, 4).toString() === '%PDF' || /\.pdf$/i.test(title);
  const mime = isPdf ? 'application/pdf' : (/\.png$/i.test(title) ? 'image/png' : /\.webp$/i.test(title) ? 'image/webp' : /\.gif$/i.test(title) ? 'image/gif' : 'image/jpeg');
  // Texti fyrst (pdf-parse, sömu vél og redder-read): margfalt hraðara en að láta líkanið horfa á síðurnar
  // (2 bls. = 23–30 s → 504). Skjalið sjálft (document/image block) aðeins þegar enginn texti finnst (skann/mynd).
  let pdfText = '';
  if (isPdf) { try { const d = await require('pdf-parse')(buf); pdfText = String((d && d.text) || ''); } catch (_) { pdfText = ''; } }
  const hasText = pdfText.replace(/\s/g, '').length >= 200;
  const block = hasText
    ? { type: 'text', text: 'TEXTI ÚR PDF-REIKNINGNUM „' + title + '":\n\n' + pdfText.slice(0, 40000) }
    : (isPdf
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') } }
      : { type: 'image', source: { type: 'base64', media_type: mime, data: buf.toString('base64') } });
  const system = 'Þú lest birgjareikning (kostnaðarreikning) sem Slökkvitæki ehf / Brunahólf ehf fékk frá seljanda og skilar honum sem JSON. '
    + 'Reglur: unit_cost_ex_vat = einingarverðið ÁN VSK sem KAUPANDINN borgaði (eftir afslátt). Ef reikningurinn sýnir listaverð og afslátt, gefðu afsl_pct = afsláttarprósentan og unit_cost_ex_vat = nettóverðið. '
    + 'Afsláttur getur verið mismunandi milli lína (t.d. 30% á einni, 35% á annarri) — gefðu disc_pct og unit_list_ex_vat PER LÍNU þegar reikningurinn sýnir „verð fyrir afslátt" eða afsláttarprósentu línunnar (oft í ítarupplýsingum neðst); afsl_pct í haus = algengasta línu-afslátturinn. '
    + 'Tölur í ISK án þúsundapunkta. Dagsetning YYYY-MM-DD (útgáfudagur reiknings, ekki gjalddagi). Taktu ALLAR vörulínur með, líka flutning og gjöld ef þau standa á reikningnum. Ekki búa neitt til sem ekki stendur á skjalinu. '
    + 'Svaraðu STUTT: desc = vöruheitið eins og það stendur (vörunúmer + heiti, ekkert meira), athugasemd hámark 20 orð, afhending aðeins heimilisfangið.';
  const ar = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: KOST_MODEL, max_tokens: 3000, system,
      messages: [{ role: 'user', content: [block, { type: 'text', text: 'Lestu þennan reikning og skilaðu JSON samkvæmt skemanu.' + (note.worksite_name ? ' Kaupandinn endurrukkar hann á kúnnann „' + note.worksite_name + '".' : '') }] }],
      output_config: { format: { type: 'json_schema', schema: KOST_SCHEMA } },
    }),
  });
  const aj = await ar.json().catch(() => ({}));
  if (!ar.ok) return P.json(502, { ok: false, error: 'AI: ' + ((aj.error && aj.error.message) || ar.status) });
  let out = null; let rawTxt = '';
  try { rawTxt = (aj.content || []).filter((c) => c.type === 'text').map((c) => c.text).join(''); out = JSON.parse(rawTxt); } catch (_) { out = null; }
  if (!out || !Array.isArray(out.lines)) {
    await P.log({ agent: 'drogstod', action: 'kostnadarreikningur_lestur_mistokst', felag: note.felag, target: 'punktur:' + id, status: 'villa', output: { stop: aj.stop_reason || null, sample: rawTxt.slice(0, 300), kid, title } });
    return P.json(502, { ok: false, error: 'AI skilaði ekki gildu JSON (' + (aj.stop_reason || 'óþekkt') + ')', sample: rawTxt.slice(0, 200) });
  }

  const afsl = num(out.afsl_pct) > 0 ? num(out.afsl_pct) : num(inv.afsl_pct);
  const lista = (cost, d) => (d >= 100 ? num(cost) : num(cost) / (1 - d / 100));
  // Þegar reikningurinn tilgreinir afslátt á EINHVERRI línu er „0" á hinum = enginn afsláttur (Securitas:
  // brunastrengur á fullu verði við hlið 30%-lína). Haus-afslátturinn gildir aðeins ef engin lína hefur sér-afslátt.
  const anyLineDisc = out.lines.some((l) => num(l.disc_pct) > 0);
  const lines = out.lines.slice(0, 80).map((l) => {
    const cost = Math.round(num(l.unit_cost_ex_vat) * 100) / 100;
    const d = num(l.disc_pct) > 0 ? num(l.disc_pct) : (anyLineDisc ? 0 : afsl);
    const qty = num(l.qty) || 1;
    // Listaverð af reikningnum má nota ef það stemmir við innkaup ÷ (1 − afsl.) — Securitas sýnir
    // LÍNU-heild fyrir afslátt (2 stk = tvöfalt), svo líka prófað deilt með magni. Annars reiknað.
    const exp = lista(cost, d); let sell = exp;
    const listShown = num(l.unit_list_ex_vat);
    if (listShown > 0 && exp > 0) for (const c of [listShown, listShown / qty]) { if (c > 0 && Math.abs(c - exp) / exp <= 0.03) { sell = c; break; } }
    sell = Math.round(sell * 100) / 100;
    // Kreditnóta: magn neikvætt svo innkaup/endurkrafa dragist frá; fer ekki sjálfkrafa í körfu (qty ≤ 0).
    const q = out.kredit ? -Math.abs(qty) : qty;
    return { desc: String(l.desc || '').slice(0, 200), qty: q, cost, disc_pct: d, disc_manual: d !== afsl, sell, sell_manual: false, vsk_pct: num(l.vsk_pct) || 24 };
  });
  inv.kredit = !!out.kredit;
  if (!inv.birgir && out.birgir) inv.birgir = String(out.birgir).slice(0, 120);
  if (!inv.nr && out.nr) inv.nr = String(out.nr).slice(0, 60);
  if (!inv.dags || inv.dags === now.slice(0, 10)) { if (/^\d{4}-\d{2}-\d{2}$/.test(String(out.dags || ''))) inv.dags = out.dags; }
  inv.afsl_pct = afsl;
  if (b.replace) { inv.lines = lines; if (out.birgir) inv.birgir = String(out.birgir).slice(0, 120); if (out.nr) inv.nr = String(out.nr).slice(0, 60); if (/^\d{4}-\d{2}-\d{2}$/.test(String(out.dags || ''))) inv.dags = out.dags; }
  else if (!(Array.isArray(inv.lines) && inv.lines.length)) inv.lines = lines; else inv.lines = inv.lines.concat(lines);
  inv.ai = { model: KOST_MODEL, at: now, samtals_an_vsk: num(out.samtals_an_vsk), samtals_m_vsk: num(out.samtals_m_vsk), athugasemd: String(out.athugasemd || '').slice(0, 300), linur: lines.length,
    afhending: String(out.afhending || '').slice(0, 160), leid: hasText ? 'texti' : (isPdf ? 'pdf-myndir' : 'mynd'),
    usage: aj.usage ? { in: aj.usage.input_tokens, out: aj.usage.output_tokens } : null };
  const patch = { karfa: Object.assign({}, k, { kostnadur: list, saved_at: now }), updated_at: now };
  const r = await P.sbPatch(`reikningspunktar?id=eq.${id}`, patch);
  if (!r.ok) return P.json(r.status, { error: (await r.text()).slice(0, 300) });
  await P.log({ agent: 'drogstod', action: 'kostnadarreikningur_lesinn', felag: note.felag, target: 'punktur:' + id, input: { kid, title },
    output: { birgir: inv.birgir, nr: inv.nr, linur: lines.length, afsl_pct: afsl, samtals_an_vsk: inv.ai.samtals_an_vsk }, by_who: b.by || null });
  return P.json(200, { ok: true, birgir: inv.birgir, nr: inv.nr, dags: inv.dags, afsl_pct: afsl, kredit: !!inv.kredit, linur: lines.length, samtals_an_vsk: inv.ai.samtals_an_vsk, samtals_m_vsk: inv.ai.samtals_m_vsk, afhending: inv.ai.afhending, athugasemd: inv.ai.athugasemd });
}
// kost_til_korfu: allar 🧾-línur punktsins í karfa.lines á SÖLUVERÐI (vara úr vörulista → okkar listaverð,
// handstillt söluverð → það, annars reiknað listaverð). Kreditnótur/línur með magn ≤ 0 sleppa. Sama og
// „🛒 Setja í körfu" í Drög-stöð gerir, en héðan getur söluborðið sótt þetta beint („Sækja í körfu").
// b.sent = merkja körfuna senda í söluborð (hverfur þá úr op=bidur og punkturinn sýnir ↗).
async function kostTilKorfu(b, now) {
  const id = Number(b.id); if (!id) return P.json(400, { error: 'id vantar' });
  const [note] = await all(`reikningspunktar?select=*&id=eq.${id}`);
  if (!note) return P.json(404, { error: 'Punktur fannst ekki' });
  const k = (note.karfa && typeof note.karfa === 'object') ? note.karfa : { lines: [] };
  const list = Array.isArray(k.kostnadur) ? k.kostnadur : [];
  if (!list.length) return P.json(400, { error: 'Engir kostnaðarreikningar á punktinum' });
  const vorur = await all('vorur?select=id,nafn,verd_an_vsk,vsk_prosenta&virkt=eq.true&limit=2000').catch(() => []);
  const norm = (s) => String(s || '').toLowerCase().replace(/co₂/g, 'co2').replace(/[.,·\-–—()\/]+/g, ' ').replace(/\s+/g, ' ').trim();
  const byName = new Map(); for (const v of vorur) byName.set(norm(v.nafn), v);
  const lines = (Array.isArray(k.lines) ? k.lines : []).filter((l) => !(l.kost_ref && String(l.kost_ref).startsWith('kost:')));
  let n = 0;
  for (const inv of list) {
    if (inv.kredit) continue;
    const ref = 'kost:' + inv.id; const hint = (inv.birgir || 'kostnaðarreikningur') + (inv.nr ? ' ' + inv.nr : '');
    for (const l of (inv.lines || [])) {
      const qty = num(l.qty); if (!(qty > 0)) continue;
      const v = l.sell_manual ? null : byName.get(norm(l.desc));
      lines.push(v
        ? { type: 'product', desc: v.nafn, qty, unit_price_ex_vat: num(v.verd_an_vsk), vsk_pct: num(v.vsk_prosenta) || 24, product_id: v.id, disc_pct: 0, kost_ref: ref, hint }
        : { type: 'product', desc: String(l.desc || '').slice(0, 200), qty, unit_price_ex_vat: num(l.sell), vsk_pct: num(l.vsk_pct) || 24, product_id: null, disc_pct: 0, kost_ref: ref, hint });
      n++;
    }
  }
  if (!n) return P.json(400, { error: 'Engar línur með magni (aðeins kreditnótur?)' });
  let ex = 0, vsk = 0;
  for (const l of lines) { const s = l.qty * l.unit_price_ex_vat * (1 - (l.disc_pct || 0) / 100); ex += s; vsk += s * l.vsk_pct / 100; }
  const d = num(k.discount_pct); if (d) { ex *= 1 - d / 100; vsk *= 1 - d / 100; }
  const exR = Math.round(ex), totR = Math.round(ex + vsk);
  let kunni = k.kunni || null;
  if (!kunni && note.worksite_name) {
    const f = await all(`fyrirtaeki?select=id,nafn,kennitala,afslattur_pct,netfang&nafn=eq.${encodeURIComponent(note.worksite_name)}&deleted_at=is.null&limit=1`).catch(() => []);
    kunni = f[0] ? { id: f[0].id, nafn: f[0].nafn, kt: f[0].kennitala || null, afslattur_pct: num(f[0].afslattur_pct), netfang: f[0].netfang || null } : { id: null, nafn: note.worksite_name, kt: null, afslattur_pct: 0 };
  }
  const karfa = Object.assign({}, k, { lines, kunni, auto: false, totals: { ex: exR, vsk: totR - exR, total: totR }, saved_at: now, sent_at: b.sent ? now : (k.sent_at || null) });
  const patch = { karfa, updated_at: now };
  if (note.status === 'nytt' && !note.ai) patch.status = 'flokkad';
  const r = await P.sbPatch(`reikningspunktar?id=eq.${id}`, patch);
  if (!r.ok) return P.json(r.status, { error: (await r.text()).slice(0, 300) });
  const row = (await r.json())[0] || null;
  await P.log({ agent: 'drogstod', action: b.sent ? 'kostnadur_saekt_i_soluborð' : 'kostnadur_i_korfu', felag: note.felag, target: 'punktur:' + id, output: { linur: n, total: totR, kunni: kunni && kunni.nafn }, by_who: b.by || null });
  return P.json(200, { ok: true, row, karfa, linur: n });
}
// kost_set: smáreitir á 🧾-færslu án þess að senda alla körfuna (Efniskostnaðar-listinn: „Í bókhald").
async function kostSet(b, now) {
  const id = Number(b.id); const kid = String(b.kid || '');
  if (!id || !kid) return P.json(400, { error: 'id og kid vantar' });
  const [note] = await all(`reikningspunktar?select=*&id=eq.${id}`);
  if (!note) return P.json(404, { error: 'Punktur fannst ekki' });
  const k = (note.karfa && typeof note.karfa === 'object') ? note.karfa : { lines: [] };
  const list = Array.isArray(k.kostnadur) ? k.kostnadur : [];
  const inv = list.find((x) => x && x.id === kid);
  if (!inv) return P.json(404, { error: 'Kostnaðarreikningur fannst ekki' });
  const pt = (b.patch && typeof b.patch === 'object') ? b.patch : {};
  if (pt.bokhald_at !== undefined) inv.bokhald_at = pt.bokhald_at ? String(pt.bokhald_at).slice(0, 40) : null;
  if (pt.bokhald_by !== undefined) inv.bokhald_by = pt.bokhald_by ? String(pt.bokhald_by).slice(0, 60) : null;
  if (pt.birgir !== undefined) inv.birgir = String(pt.birgir || '').slice(0, 120);
  if (pt.nr !== undefined) inv.nr = String(pt.nr || '').slice(0, 60);
  const r = await P.sbPatch(`reikningspunktar?id=eq.${id}`, { karfa: Object.assign({}, k, { kostnadur: list, saved_at: now }), updated_at: now });
  if (!r.ok) return P.json(r.status, { error: (await r.text()).slice(0, 300) });
  if (pt.bokhald_at !== undefined) await P.log({ agent: 'drogstod', action: pt.bokhald_at ? 'kostnadarreikningur_i_bokhald' : 'kostnadarreikningur_ur_bokhaldi', felag: note.felag, target: 'punktur:' + id, output: { kid, birgir: inv.birgir, nr: inv.nr }, by_who: pt.bokhald_by || null });
  return P.json(200, { ok: true, kostnadur: inv });
}

async function karfa(b, now) {
  const id = Number(b.id); if (!id) return P.json(400, { error: 'id vantar' });
  const [note] = await all(`reikningspunktar?select=*&id=eq.${id}`);
  if (!note) return P.json(404, { error: 'Punktur fannst ekki' });
  const n = (v) => { const x = Number(v); return isFinite(x) ? x : 0; };
  const inn = (b.karfa && typeof b.karfa === 'object') ? b.karfa : {};
  const lines = (Array.isArray(inn.lines) ? inn.lines : []).slice(0, 80).map((l) => ({
    type: l.type === 'service' ? 'service' : 'product', desc: String(l.desc || '').slice(0, 200), qty: n(l.qty),
    unit_price_ex_vat: n(l.unit_price_ex_vat), vsk_pct: n(l.vsk_pct) || 24, product_id: l.product_id ? Number(l.product_id) : null,
    disc_pct: n(l.disc_pct), hint: l.hint ? String(l.hint).slice(0, 120) : undefined, kost_ref: l.kost_ref ? String(l.kost_ref).slice(0, 60) : undefined,
  }));
  const ws = String(b.worksite_name || note.worksite_name || '').trim();
  let kunni = null;
  if (ws) {
    const f = await all(`fyrirtaeki?select=id,nafn,kennitala,afslattur_pct,netfang&nafn=eq.${encodeURIComponent(ws)}&deleted_at=is.null&limit=1`).catch(() => []);
    kunni = f[0] ? { id: f[0].id, nafn: f[0].nafn, kt: f[0].kennitala || null, afslattur_pct: n(f[0].afslattur_pct), netfang: f[0].netfang || null } : { id: null, nafn: ws, kt: null, afslattur_pct: 0 };
  }
  let ex = 0, vsk = 0;
  for (const l of lines) { const s = l.qty * l.unit_price_ex_vat * (1 - l.disc_pct / 100); ex += s; vsk += s * l.vsk_pct / 100; }
  const d = n(inn.discount_pct); if (d) { ex *= 1 - d / 100; vsk *= 1 - d / 100; }
  const exR = Math.round(ex), totR = Math.round(ex + vsk);
  const prev = (note.karfa && typeof note.karfa === 'object') ? note.karfa : {};
  // Kostnaðarreikningar (06.09.2026): birgjareikningar sem eru endurrukkaðir — innkaupsverð,
  // afsláttur okkar, söluverð (listaverð = innkaup ÷ (1 − afsl.)). Búa AÐEINS hér í körfunni.
  const kostnadur = (Array.isArray(inn.kostnadur) ? inn.kostnadur : []).slice(0, 20).map((inv) => ({
    id: String(inv.id || ('k' + Date.now().toString(36))).slice(0, 40), birgir: String(inv.birgir || '').slice(0, 120), nr: String(inv.nr || '').slice(0, 60),
    dags: /^\d{4}-\d{2}-\d{2}$/.test(String(inv.dags || '')) ? inv.dags : null, afsl_pct: n(inv.afsl_pct),
    pdf: inv.pdf && typeof inv.pdf === 'object' ? { drive_file_id: inv.pdf.drive_file_id || null, title: String(inv.pdf.title || '').slice(0, 120), url: String(inv.pdf.url || '').slice(0, 400) } : null,
    lines: (Array.isArray(inv.lines) ? inv.lines : []).slice(0, 80).map((l) => ({
      desc: String(l.desc || '').slice(0, 200), qty: n(l.qty), cost: n(l.cost), disc_pct: n(l.disc_pct), disc_manual: !!l.disc_manual, sell: n(l.sell), sell_manual: !!l.sell_manual, vsk_pct: n(l.vsk_pct) || 24,
    })),
    created_at: inv.created_at || now,
    kredit: !!inv.kredit, bokhald_at: inv.bokhald_at || null, bokhald_by: inv.bokhald_by ? String(inv.bokhald_by).slice(0, 60) : null,
    ai: inv.ai && typeof inv.ai === 'object' ? inv.ai : null,
  }));
  const k = { lines, kostnadur, discount_pct: d, athugasemd: String(inn.athugasemd || '').slice(0, 1000), auto: !!inn.auto, kunni,
    totals: { ex: exR, vsk: totR - exR, total: totR }, created_at: prev.created_at || now, saved_at: now, sent_at: b.sent ? now : (prev.sent_at || null) };
  const patch = { karfa: k, updated_at: now };
  if (ws && ws !== note.worksite_name) patch.worksite_name = ws;
  if (note.status === 'nytt' && !note.ai) patch.status = 'flokkad';
  const r = await P.sbPatch(`reikningspunktar?id=eq.${id}`, patch);
  if (!r.ok) return P.json(r.status, { error: (await r.text()).slice(0, 300) });
  const rowK = (await r.json())[0] || null;
  if (b.sent) await P.log({ agent: 'drogstod', action: 'karfa_send_i_soluborð', felag: note.felag, target: 'punktur:' + id, output: { linur: lines.length, total: k.totals.total, kunni: kunni && kunni.nafn }, by_who: b.by || null });
  return P.json(200, { ok: true, row: rowK, karfa: k });
}

// Skrifar punktinn í drögin — eina leiðin héðan inn í invoice_drafts. Hluta-PATCH
// (invoice-drafts.js gerir það sama: PATCH fyrst, INSERT aðeins ef röð vantar).
async function apply(b, now) {
  const id = Number(b.id); if (!id) return P.json(400, { error: 'id vantar' });
  const tegund = TEGUND.includes(b.tegund) ? b.tegund : 'upplysing';
  const [note] = await all(`reikningspunktar?select=*&id=eq.${id}`);
  if (!note) return P.json(404, { error: 'Punktur fannst ekki' });
  const ws = String(b.worksite_name || note.worksite_name || '').trim();
  const wm = isMonth(b.work_month) ? b.work_month : note.work_month;

  // Slökkvitæki: reikningurinn verður til í Slökkvitæki-appinu — hér er punkturinn
  // aðeins festur við kúnnann og merktur notaður (Agnar setti hann inn þar).
  if (note.felag === 'slokkvitaeki') {
    if (!ws) return P.json(400, { error: 'Veldu kúnna fyrst' });
    const applied = { felag: 'slokkvitaeki', kunni: ws, tegund, athugasemd: b.athugasemd ? String(b.athugasemd).slice(0, 300) : null };
    const nr = await P.sbPatch(`reikningspunktar?id=eq.${id}`, { status: 'notad', worksite_name: ws, work_month: isMonth(wm) ? wm : null, applied, applied_at: now, updated_at: now });
    if (!nr.ok) return P.json(nr.status, { error: (await nr.text()).slice(0, 300) });
    await P.log({ agent: 'drogstod', action: 'punktur_notadur', felag: 'slokkvitaeki', target: 'punktur:' + id, output: applied, by_who: b.by || null });
    return P.json(200, { ok: true, row: (await nr.json())[0] || null, applied });
  }
  if (!ws || !isMonth(wm)) return P.json(400, { error: 'Veldu verk og mánuð fyrst' });

  const filter = `worksite_name=eq.${encodeURIComponent(ws)}&work_month=eq.${encodeURIComponent(wm)}`;
  let [d] = await all(`invoice_drafts?select=*&${filter}`);
  if (!d) {
    // Ekkert drög enn → lágmarksröð svo punkturinn eigi heimili (source er NOT NULL).
    const r = await P.sbPost('invoice_drafts', { worksite_name: ws, work_month: wm, source: 'handvirkt', status: 'draft', updated_by: 'drog-stod' });
    if (!r.ok) return P.json(r.status, { error: 'Gat ekki stofnað drög: ' + (await r.text()).slice(0, 200) });
    d = (await r.json())[0];
  }
  const [pgRow] = await all(`pricing_guide?select=dagvinna_rate,eftirvinna_rate,vsk_pct&worksite_name=eq.${encodeURIComponent(ws)}`).catch(() => [null]);
  const pg = pgRow || {};
  const sj = await verktaxti(all, ws, pg, await all(`invoice_drafts?select=work_month,status,rate_dagvinna,rate_eftirvinna&worksite_name=eq.${encodeURIComponent(ws)}`));

  const patch = { updated_by: 'drog-stod' };
  const applied = { tegund, ws, wm };
  let recompute = false;
  if (tegund === 'klst') {
    const dv = r2(b.klst), ev = r2(b.ev_klst);
    if (!dv && !ev) return P.json(400, { error: 'Klukkustundir vantar' });
    patch.hours_dagvinna = r2(num(d.hours_dagvinna) + dv);
    patch.hours_eftirvinna = r2(num(d.hours_eftirvinna) + ev);
    patch.rate_dagvinna = num(d.rate_dagvinna) || sj.dv;
    patch.rate_eftirvinna = num(d.rate_eftirvinna) || sj.ev;
    applied.klst = dv; applied.ev_klst = ev; recompute = true;
  } else if (tegund === 'efni') {
    const e = b.efni || {};
    const label = String(e.label || note.raw).trim().slice(0, 120), price = Math.round(num(e.price)), qty = r2(e.qty) || 1;
    if (!label || !price) return P.json(400, { error: 'Efni þarf heiti og verð' });
    const line = { label, price, qty, total: Math.round(price * qty) };
    const mats = Array.isArray(d.materials_jsonb) ? d.materials_jsonb.slice() : [];
    mats.push(line);
    patch.materials_jsonb = mats;
    patch.materials_total = Math.round(mats.reduce((a, m) => a + num(m.total), 0));
    applied.efni = line; recompute = true;
  } else if (tegund === 'gjald') {
    const u = Math.round(num(b.upphaed));
    if (!u) return P.json(400, { error: 'Upphæð vantar' });
    patch.fixed_total = u; applied.fixed_total = u; recompute = true;
  } else if (tegund === 'greidandi') {
    if (b.customer_name) patch.customer_name = String(b.customer_name).trim().slice(0, 200);
    if (b.kennitala) patch.kennitala = digits(b.kennitala) || null;
    if (!patch.customer_name && !patch.kennitala) return P.json(400, { error: 'Greiðanda eða kennitölu vantar' });
    applied.customer_name = patch.customer_name || null; applied.kennitala = patch.kennitala || null;
  }
  if (recompute) {
    // Sama kjarna-reikningur og Efnislistinn: vinna + smáhlutagjald + staðfesting + efni,
    // afsláttur, vsk. Fast verð yfirríður og bakreiknar nettó.
    const dvH = patch.hours_dagvinna != null ? patch.hours_dagvinna : num(d.hours_dagvinna);
    const evH = patch.hours_eftirvinna != null ? patch.hours_eftirvinna : num(d.hours_eftirvinna);
    const dvR = patch.rate_dagvinna || num(d.rate_dagvinna) || sj.dv;
    const evR = patch.rate_eftirvinna || num(d.rate_eftirvinna) || sj.ev;
    const mat = patch.materials_total != null ? patch.materials_total : num(d.materials_total);
    const fixed = patch.fixed_total != null ? patch.fixed_total : num(d.fixed_total);
    const vsk = num(d.vsk_pct) || num(pg.vsk_pct) || 24;
    let net = dvH * dvR + evH * evR + num(d.smahlutagjald) + num(d.stadfesting) + mat;
    const disc = num(d.discount_pct); if (disc > 0) net = net * (1 - disc / 100);
    const total = fixed > 0 ? fixed : Math.round(net * (1 + vsk / 100));
    const netAn = fixed > 0 ? Math.round(fixed / (1 + vsk / 100)) : Math.round(net);
    patch.net_an_vsk = netAn; patch.vsk_amount = total - netAn; patch.total_m_vsk = total;
    applied.total_m_vsk = total;
  }
  // Nótulína svo sagan sjáist í Efnislistanum (innri athugasemd, fer ekki á PDF).
  const lina = `• ${dmy(now)} punktur${note.author ? ' (' + note.author + ')' : ''}: ${String(note.raw).replace(/\s+/g, ' ').slice(0, 220)}`;
  patch.notes = (d.notes ? String(d.notes).trimEnd() + '\n' : '') + lina;

  const pr = await P.sbPatch(`invoice_drafts?${filter}`, patch);
  if (!pr.ok) return P.json(pr.status, { error: 'Vistun í drög mistókst: ' + (await pr.text()).slice(0, 200) });
  const draft = (await pr.json())[0] || null;

  const nr = await P.sbPatch(`reikningspunktar?id=eq.${id}`, { status: 'notad', worksite_name: ws, work_month: wm, applied, applied_at: now, updated_at: now });
  const row = nr.ok ? (await nr.json())[0] : null;
  return P.json(200, { ok: true, draft, row, applied });
}

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'reikningspunktar' }); }
