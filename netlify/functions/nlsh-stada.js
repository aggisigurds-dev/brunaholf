// nlsh-stada.js — NLSH: stafræn útgáfa mánaðarlokaskýrslunnar til Landsspítalans.
//
//   GET  /api/nlsh-stada?til=2026-08          (sjálfgefið: síðasti heili mánuður)
//     → { month, …, lines[] (valinn mánuður í smáatriðum: Ajour-flokkar, í mánuðinum,
//         lokatala, ekki_done), unmapped[], totals{}, ekki_done, vistad_at, vistadir_manudir[],
//         skyrsla: { verk:[{verk_nr,label,fjoldi,rate,full,metrar}],
//                    manudir:[{month, lines:[{verk_nr, ajour_cum, lokatala, stada, heilar,
//                              upphaed, delta, delta_heilar, upphaed_man}], totals{}}] } }
//   POST /api/nlsh-stada  { month, lines:[{verk_nr, lokatala|null}] }
//     → vistar lokatölur (null = eyða → Ajour gildir) og skilar sama og GET.
//
// Agnar 02.09.2026: „bara total stöðuna í lok mánaðar … setja það inní töfluna sem
// reiknar rest." · 03.09.2026: „enable me to put in new month and add the final
// month's end numbers or change it" · „just try to replicate the report into more
// digital form."
//
// Þrjú lög:
//   1. AJOUR-TILLAGA (04.12.2026, Agnar: „miðumst alltaf við stöðu núna og hvað er búið að rukka áður og
//      nýji efnislistinn er munurinn þar á milli") — STAÐAN NÚNA: kláraðar skráningar í Ajour í dag per
//      verklið (SQL nlsh_stada_nuna; líka þær sem bera enga dagsetningu) + föst leiðrétting línunnar
//      (1.2: −35), 2.11 úr metraskrá stokka (Google Sheets). Nýr efnislisti = sú staða − staðan á síðasta
//      efnislista. Gamla reglan (nýjar lokanir með dagsetningu í mánuðinum, nlsh_stada_manudir) gildir
//      aðeins fyrir opinn mánuð sem á sendan mánuð á eftir sér; hún taldi skráningu aftur þegar dagsetning
//      færðist milli mánaða og sá ekki stærð sem var breytt eftir á.
//   2. LOKATALA — talan sem Agnar sendir, vistuð per mánuð+verklið í nlsh_manadarlok
//      (RLS, service_role). Auð = Ajour gildir. Metrar mega hafa aukastafi.
//   3. SKÝRSLAN — reiknuð eins og samningsblaðið: heilar, upphæð heild (heilar ×
//      verð/heild m. vsk), mánaðarmunur og upphæð í mánuði — per mánuð frá sept 2025.
//
// REGLUR BLAÐSINS — sannaðar úr Aðalskjali (júlí 2026, dálkar G/H): ALLT helmingað nema
// 2.2 og 1.2 (1 staka = 1 heild); 2.11 er í metrum (aukastafir) en helmingað samt; 3.1 og
// 1.3 helminguð. Reglur, verð, Fjöldi og kortlagning: VERK í nlsh-uppgjor.js (einn staður,
// samræmt 03.09.2026 — áður hafði hub-áætlunin full á 1.3 án rökstuðnings).

const { VERK, NLSH_NAMES, studull } = require('./nlsh-uppgjor.js');

// 2.11 „Frágangur raufa meðfram köntuðum stokkum" er EINI liðurinn í metrum (Agnar 06.10.2026). Lestur ummáls
// (raufMetrar), metraskráin og reglan „staðan núna − síðasti efnislisti" (04.12.2026) eru í _nlsh-model.js.
const M = require('./_nlsh-model.js');
const { raufMetrar } = M;
const O = require('./_nlsh-oryggisfe.js');
// Sama tengiregla drög ↔ Payday og í Kröfu yfirliti (16.12.2026): sendur mánuður frystist líka þegar bókarinn
// bjó reikninginn til í Payday og drögin bera ekkert payday_invoice_id.
const K = require('./_krofu-flokkun.js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = () => ({ apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'content-type': 'application/json' });
const FYRSTI_MANUDUR = '2025-09';   // verkið hófst sept 2025 — fyrsta dálkur blaðsins

// Reglur, verð og Fjöldi koma úr VERK í nlsh-uppgjor.js (reglur úr VERK — einn staður).
// Blaðið helmingar ALLT nema full-liðina (2.2, 1.2) — metrar (2.11) líka.
const RULE = Object.fromEntries(VERK.map(v => [v.verk_nr, v]));
const VERK_NR = new Set(VERK.map(v => v.verk_nr));
// Heilar safnast mánuð fyrir mánuð: Δ stakar × stuðull MÁNAÐARINS (gildisdagar í VERK —
// 2.2 heilt til júlí 2026, helmingað frá ágúst; gólf/hæðarskil 1=1).

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });

  if (event.httpMethod === 'POST') {
    let p = {};
    try { p = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { error: 'Ógilt JSON' }); }
    // 2.11 — handleiðrétting metra á einni skráningu (null = eyða → lesið úr Description)
    if (p.action === 'raufar') {
      const sn = String(p.serial_number || '').trim();
      if (!/^\d+$/.test(sn)) return json(400, { error: 'serial_number vantar' });
      try {
        if (p.metrar == null || p.metrar === '') {
          const r = await fetch(`${SUPABASE_URL}/rest/v1/nlsh_raufar_metrar?serial_number=eq.${sn}`, { method: 'DELETE', headers: H() });
          if (!r.ok) throw new Error(`eyða: ${r.status}`);
        } else {
          const n = Number(p.metrar);
          if (!Number.isFinite(n) || n < 0 || n > 50) return json(400, { error: 'ógildir metrar' });
          const r = await fetch(`${SUPABASE_URL}/rest/v1/nlsh_raufar_metrar?on_conflict=serial_number`, {
            method: 'POST', headers: { ...H(), Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify([{ serial_number: sn, metrar: Math.round(n * 1000) / 1000, athugasemd: p.athugasemd ? String(p.athugasemd).slice(0, 200) : null, updated_at: new Date().toISOString() }]) });
          if (!r.ok) throw new Error(`vista: ${r.status} ${(await r.text()).slice(0, 200)}`);
        }
      } catch (e) { return json(502, { error: e.message }); }
      return stada(String(p.month || '').trim() || sidastiManudur());
    }
    const month = String(p.month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) return json(400, { error: 'month verður að vera YYYY-MM' });
    // Sendur mánuður er læstur (Agnar 06.10.2026): „það má ekki breyta fyrri mánuðum eftir að hann
    // er sendur út … tek bara lokastöðuna og við sendum reikning fyrir mismuninum." Leiðrétting fer
    // í næsta opna mánuð — lokastaðan þar tekur hana upp sem mismun.
    try {
      const f = await fetch(`${SUPABASE_URL}/rest/v1/nlsh_manadarlok?month=eq.${month}&fryst_at=not.is.null&select=verk_nr&limit=1`, { headers: H() });
      if (f.ok && (await f.json()).length) return json(409, { error: `${month} er sendur og læstur — leiðréttu lokastöðuna í næsta mánuði; mismunurinn rukkast þar.`, fryst: true });
    } catch (_) { /* taflan án frystidálka — áfram */ }
    if (p.action === 'frysta') return frysta(month);
    const lines = Array.isArray(p.lines) ? p.lines : (p.verk_nr ? [p] : []);
    const upserts = [], eyda = [];
    const now = new Date().toISOString();
    // TEKNAR FRAM (07.10.2026, Agnar: „setja stöðuna í dag allt inn í september"): sá hluti lokatölunnar sem er umfram
    // tillögu mánaðarins og Ajour skráði EFTIR mánaðamót telst tekinn fram fyrir — næsti mánuður dregur hann frá svo
    // sama verk teljist ekki tvisvar. Venjuleg vistun (aðeins verk mánaðarins) gefur 0.
    let fyrir = null;
    try {
      const nuna = new Date().toISOString().slice(0, 7);
      const P0 = await reikna(nuna > month ? nuna : month);
      const M0 = P0.skyrsla.manudir, i0 = M0.findIndex(m => m.month === month);
      if (i0 >= 0) fyrir = Object.fromEntries(P0.skyrsla.verk.map((v, k) => [v.verk_nr, {
        tillaga: M0[i0].lines[k].tillaga,
        eftir: M0.slice(i0 + 1).reduce((a, m) => a + (Number(m.lines[k].ny_ajour_hratt) || 0), 0),
        ajour_nu: M0[i0].lines[k].ajour_nu,
        hra: M0[i0].lines[k].hra, vantar: M0[i0].lines[k].vantar,
        lokatala: M0[i0].lines[k].lokatala, ajour_vid_vistun: M0[i0].lines[k].ajour_vid_vistun,
      }]));
    } catch (_) { fyrir = null; }   // tekst ekki að reikna → teknar_fram 0 (eins og áður)
    for (const l of lines) {
      const verk_nr = String(l.verk_nr || '').trim();
      if (!VERK_NR.has(verk_nr)) return json(400, { error: `óþekktur verkliður: ${verk_nr}` });
      if (l.lokatala == null || l.lokatala === '') { eyda.push(verk_nr); continue; }
      const n = Number(l.lokatala);
      if (!Number.isFinite(n) || n < 0) return json(400, { error: `ógild lokatala fyrir ${verk_nr}` });
      const metrar = !!(RULE[verk_nr] || {}).metrar;
      const lok = metrar ? Math.round(n * 100) / 100 : Math.round(n);
      const f = fyrir && fyrir[verk_nr];
      const tf = f ? Math.max(0, Math.min(lok - (Number(f.tillaga) || 0), Number(f.eftir) || 0)) : 0;
      // ajour_vid_vistun: talning Ajour á línunni við vistun — næsti efnislisti ber sig saman við hana á
      // liðum þar sem staðan er ekki fjöldi skráninga (3.1). Röð: (1) óbreytt lokatala → vistaða talningin helst
      // (endurvistun eða vistun annarrar línu má ekki færa bilið og týna skráningum), (2) talningin sem skjárinn
      // sýndi þegar talan var slegin inn (l.ajour_nu), (3) talning þjónsins núna. 2.11 (metrar) ber enga.
      const metrarLina = !!(RULE[verk_nr] || {}).metrar;
      const klient = l.ajour_nu != null && l.ajour_nu !== '' && Number.isFinite(Number(l.ajour_nu)) ? Number(l.ajour_nu) : null;
      // Teknar fram (tf): lokatalan nær yfir lokanir sem Ajour dagsetur eftir mánaðamót → þær teljast með í talningunni
      // við vistun. Annars færi þær inn í bilið (3.1) og næsti mánuður rukkaði þær aftur.
      const talid = klient != null ? klient : (f && f.ajour_nu != null ? f.ajour_nu : null);
      // Lína sem var haldið uppi (Ajour sýnir færri en síðasti listi): það sem vantar telst með í talningunni.
      const haldid = f && f.vantar > 0 ? Math.min(f.vantar, Math.max(0, lok - f.hra)) : 0;
      const avv = metrarLina ? null
        : (f && f.ajour_vid_vistun != null && f.lokatala != null && Number(f.lokatala) === lok) ? Number(f.ajour_vid_vistun)
        : talid != null ? Math.round(talid + tf + haldid) : null;
      upserts.push({ month, verk_nr, lokatala: lok, teknar_fram: Math.round(tf * 100) / 100,
        ajour_vid_vistun: avv,
        athugasemd: l.athugasemd ? String(l.athugasemd).slice(0, 200) : null, updated_at: now });
    }
    // Forreikningurinn brást og skjárinn sendi enga talningu → dálkurinn er ekki sendur (vistuð talning helst).
    if (!fyrir && upserts.every(u => u.ajour_vid_vistun == null)) for (const u of upserts) delete u.ajour_vid_vistun;
    try {
      if (eyda.length) {
        const r = await fetch(`${SUPABASE_URL}/rest/v1/nlsh_manadarlok?month=eq.${month}&verk_nr=in.(${eyda.map(v => `"${v}"`).join(',')})`, { method: 'DELETE', headers: H() });
        if (!r.ok) throw new Error(`eyða: ${r.status} ${(await r.text()).slice(0, 200)}`);
      }
      if (upserts.length) {
        const r = await fetch(`${SUPABASE_URL}/rest/v1/nlsh_manadarlok?on_conflict=month,verk_nr`, {
          method: 'POST', headers: { ...H(), Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(upserts) });
        if (!r.ok) throw new Error(`vista: ${r.status} ${(await r.text()).slice(0, 200)}`);
      }
    } catch (e) { return json(502, { error: e.message }); }
    return stada(month);
  }

  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
  const qs = event.queryStringParameters || {};
  const month = String(qs.til || '').trim() || sidastiManudur();
  if (!/^\d{4}-\d{2}$/.test(month)) return json(400, { error: 'til verður að vera YYYY-MM' });
  return stada(month);
};

async function stada(month) {
  try {
    const P = await reikna(month);
    P.oryggisfe = await saekjaOryggisfe();   // á eftir reikna: sjálfvirk frysting þar telst með
    return json(200, P);
  } catch (e) { return json(502, { error: e.message }); }
}

// Uppsafnað öryggisfé yfir ALLA senda mánuði (óháð völdum mánuði) — sjá _nlsh-oryggisfe.js. Aðeins lestur.
// Bregðist lestur kemur { villa } — aldrei 0 úr hálfum gögnum.
async function saekjaOryggisfe() {
  try {
    const [lokRows, drafts, invoices] = await Promise.all([
      allar('nlsh_manadarlok?select=month,verk_nr,upphaed_man,fryst_at&fryst_at=not.is.null&order=month,verk_nr'),
      allar('invoice_drafts?worksite_name=ilike.*landssp*&select=id,work_month,status,payday_invoice_id,total_m_vsk,kennitala,merged_into&order=id'),
      allar('invoices?source=eq.payday&select=id,tilvisun,kt_greidanda,customer_name,gjalddagi,utgafudagur,upphaed_total,status,source&order=id'),
    ]);
    return O.oryggisfe({ lokRows, drafts, invoices, fyrsti: FYRSTI_MANUDUR });
  } catch (e) { return { villa: String((e && e.message) || e).slice(0, 200) }; }
}

// PostgREST klippir við 1000 raðir — lesið síðu fyrir síðu.
async function allar(slod) {
  const radir = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${slod}&limit=1000&offset=${offset}`, { headers: H() });
    if (!r.ok) throw new Error(`${slod.split('?')[0]}: ${r.status}`);
    const sida = await r.json();
    radir.push(...sida);
    if (sida.length < 1000) return radir;
  }
}

// Festir mánuðinn eins og hann stendur (handvirkt — t.d. reikningur sendur úr eldra flæði).
async function frysta(month) {
  try {
    const P = await reikna(month);
    const Man = P.skyrsla.manudir[P.skyrsla.manudir.length - 1];
    if (Man.fryst) return json(200, P);
    const now = new Date().toISOString();
    const r = await fetch(`${SUPABASE_URL}/rest/v1/nlsh_manadarlok?on_conflict=month,verk_nr`, {
      method: 'POST', headers: { ...H(), Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(Man.lines.map(l => ({ month, verk_nr: l.verk_nr, lokatala: l.stada, stakar_man: l.delta, heilar_man: l.delta_heilar,
        upphaed_man: l.upphaed_man, ajour_vid_vistun: l.ajour_vid_vistun != null ? l.ajour_vid_vistun : l.talning,
        fryst_at: now, fryst_heimild: 'Efnislisti NLSH — fest handvirkt', updated_at: now }))) });
    if (!r.ok) throw new Error(`frysta: ${r.status} ${(await r.text()).slice(0, 200)}`);
    return json(200, await reikna(month));
  } catch (e) { return json(502, { error: e.message }); }
}

async function reikna(month) {
  const [y, m] = month.split('-').map(Number);
  const fra = `${month}-01`;
  const til = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);   // fyrsti dagur næsta mánaðar
  // Nýjar lokanir per mánuð eru sóttar upp að LÍÐANDI mánuði líka þegar beðið er um eldri: listi liðins mánaðar
  // þarf að vita hvað var unnið eftir hann (sjá seinniUnnid).
  const nuMan = new Date().toISOString().slice(0, 7);
  const thakMan = nuMan > month ? nuMan : month;
  const thakTil = new Date(Date.UTC(+thakMan.slice(0, 4), +thakMan.slice(5), 1)).toISOString().slice(0, 10);

  let groups, manRows, lokRows, nuRows, skra = null, raufRows = [], raufYfir = [], drogRows = [], tvRows = [];
  {
    const nofn = `project_name=in.(${NLSH_NAMES.map(n => `"${n}"`).join(',')})`;
    const [g, mr, lr, rr, ry, dr, tv, nu, ms] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/rpc/nlsh_stada`, { method: 'POST', headers: H(), body: JSON.stringify({ p_names: NLSH_NAMES, p_fra: fra, p_til: til }) }),
      fetch(`${SUPABASE_URL}/rest/v1/rpc/nlsh_stada_manudir`, { method: 'POST', headers: H(), body: JSON.stringify({ p_names: NLSH_NAMES, p_til: thakTil }) }),
      fetch(`${SUPABASE_URL}/rest/v1/nlsh_manadarlok?select=month,verk_nr,lokatala,athugasemd,updated_at,stakar_man,heilar_man,upphaed_man,fryst_at,fryst_heimild,teknar_fram,ajour_vid_vistun&order=month`, { headers: H() }),
      fetch(`${SUPABASE_URL}/rest/v1/ajour_registrations?select=serial_number,registration_status,checked_date,execution_date,subject&${nofn}&category_group=ilike.Raufar*&limit=5000`, { headers: H() }),
      fetch(`${SUPABASE_URL}/rest/v1/nlsh_raufar_metrar?select=serial_number,metrar,athugasemd,updated_at&limit=5000`, { headers: H() }),
      fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?worksite_name=ilike.*landssp*&select=id,worksite_name,work_month,status,payday_invoice_id,total_m_vsk,materials_jsonb`, { headers: H() }),
      // Kort-merkt tvítök (skr_skraningar.ajour_gogn.tvitak_af) — innlestrar-tvítök sem mega ekki teljast í sjálfvirku raufa-tillögunni (16.11 innlestrargalli). Endurheimsóknir/lagfæringar án tvitak_af haldast.
      fetch(`${SUPABASE_URL}/rest/v1/skr_skraningar?verk_id=eq.4&ajour_gogn->>tvitak_af=not.is.null&eytt=not.is.true&ajour_serial=not.is.null&select=ajour_serial&limit=5000`, { headers: H() }),
      // STAÐAN NÚNA (04.12.2026): kláraðar skráningar per flokk eins og þær standa í dag — líka án dagsetningar.
      fetch(`${SUPABASE_URL}/rest/v1/rpc/nlsh_stada_nuna`, { method: 'POST', headers: H(), body: JSON.stringify({ p_names: NLSH_NAMES }) }),
      saekjaMetraskra(),   // 2.11: metraskrá stokka úr Google Sheets (annars síðasta lesna eintak) — kastar aldrei
    ]);
    for (const [r, n] of [[g, 'nlsh_stada'], [mr, 'nlsh_stada_manudir'], [lr, 'lokatölur'], [nu, 'nlsh_stada_nuna']]) {
      if (!r.ok) throw new Error(`${n}: ${r.status} ${(await r.text()).slice(0, 200)}`);
    }
    [groups, manRows, lokRows, nuRows] = await Promise.all([g.json(), mr.json(), lr.json(), nu.json()]);
    skra = ms;
    if (rr.ok) raufRows = await rr.json();
    if (ry.ok) raufYfir = await ry.json();   // taflan getur vantað í eldra umhverfi — þá bara Description
    if (dr.ok) drogRows = await dr.json();
    if (tv.ok) tvRows = await tv.json();      // tekst ekki að lesa → tómt (telur allt, eins og áður)
  }
  const tvitak = new Set(tvRows.map(r => String(r.ajour_serial)));

  // ── 2.11: metrar per skráningu og mánuð (fyrsta Done-dagsetning, sama og nlsh_stada_manudir) ──
  const yfir = new Map(raufYfir.map(r => [String(r.serial_number), r]));
  const raufBy = new Map();
  for (const r of raufRows) {
    const sn = String(r.serial_number);
    const e = raufBy.get(sn) || { serial_number: sn, done: false, dags: null, subject: null };
    if (r.registration_status === 'Done') e.done = true;
    const d = r.checked_date || r.execution_date;
    if (d && (!e.dags || d < e.dags)) e.dags = d;
    if (r.subject && !e.subject) e.subject = r.subject;
    raufBy.set(sn, e);
  }
  let raufar = [...raufBy.values()].map(e => {
    const lesid = raufMetrar(e.subject), y = yfir.get(e.serial_number);
    const metrar = y ? Number(y.metrar) : (lesid ? lesid.metrar : null);
    return { serial_number: e.serial_number, done: e.done, dags: e.dags, man: e.dags ? String(e.dags).slice(0, 7) : null,
      lysing: e.subject, lesid, yfirskrift: y ? Number(y.metrar) : null, athugasemd: y ? y.athugasemd : null, metrar,
      tvitak: tvitak.has(e.serial_number) };
  }).sort((a, b) => String(b.dags || '').localeCompare(String(a.dags || '')) || (+b.serial_number - +a.serial_number));
  // Metraskráin (04.12.2026, Agnar: „lesa metrana … í sér dálk"): hver skráning fær skra_metrar; þar sem skráin
  // ber tölu gildir hún, annars yfirskrift / lesið ummál. RS.stada = staða 2.11 núna (allar línur skrárinnar,
  // líka án verknúmers, + kláraðar Ajour-skráningar utan hennar). RS = null → skráin náðist hvergi.
  const RS = M.raufarStada(raufar, skra ? skra.rows : null);
  if (RS) raufar = RS.rows;
  const raufMan = new Map();   // month → metrar (Done) — tvítök (tvitak_af) teljast ekki
  for (const r of raufar) if (r.done && r.man && r.metrar != null && !r.tvitak) raufMan.set(r.man, (raufMan.get(r.man) || 0) + r.metrar);

  const verkAf = (group) => { const i = VERK.findIndex(v => v.test.test(group)); return i < 0 ? null : VERK[i].verk_nr; };

  // ── Valinn mánuður í smáatriðum (eins og áður) ──────────────────────────
  const lines = VERK.map(v => ({ verk_nr: v.verk_nr, label: v.label, groups: [], stakar_alls: 0, stakar_manudur: 0, ekki_done: 0 }));
  const idx = new Map(VERK.map((v, i) => [v.verk_nr, i]));
  const unmapped = [];
  let ekkiDone = 0;
  for (const g of groups) {
    const alls = Number(g.stakar_alls) || 0, man = Number(g.stakar_manudur) || 0, ed = Number(g.ekki_done) || 0;
    ekkiDone += ed;
    const vn = verkAf(g.category_group);
    if (!vn) { if (alls || man || ed) unmapped.push({ category_group: g.category_group, stakar_alls: alls, stakar_manudur: man, ekki_done: ed }); continue; }
    const L = lines[idx.get(vn)];
    L.groups.push(g.category_group); L.stakar_alls += alls; L.stakar_manudur += man; L.ekki_done += ed;
  }

  // ── Lokatölur: month → verk_nr → {lokatala, updated_at} ────────────────
  const lok = new Map();
  for (const r of lokRows) { if (!lok.has(r.month)) lok.set(r.month, new Map()); lok.get(r.month).set(r.verk_nr, r); }
  const vistadir = [...lok.entries()].map(([mo, mp]) => ({ month: mo, n: mp.size, updated_at: [...mp.values()].reduce((a, r) => (!a || r.updated_at > a) ? r.updated_at : a, null) }));

  // ── Skýrslan: allir mánuðir frá sept 2025 til valins mánaðar ───────────
  const manudir = [];
  for (let d = new Date(Date.UTC(2025, 8, 1)); ; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const mo = d.toISOString().slice(0, 7); manudir.push(mo); if (mo === month) break;
    if (manudir.length > 240) break; // varnagli
  }
  const nyjar = new Map();   // month → verk_nr → nýjar lokanir
  for (const r of manRows) {
    const vn = verkAf(r.category_group); if (!vn) continue;
    if (!nyjar.has(r.manudur)) nyjar.set(r.manudur, new Map());
    const mp = nyjar.get(r.manudur); mp.set(vn, (mp.get(vn) || 0) + (Number(r.nyjar) || 0));
  }
  // ── STAÐAN NÚNA per verklið (04.12.2026) ────────────────────────────────
  const ajourNu = new Map(VERK.map(v => [v.verk_nr, 0]));
  for (const r of nuRows) { const vn = verkAf(r.category_group); if (vn) ajourNu.set(vn, ajourNu.get(vn) + (Number(r.done_alls) || 0)); }
  // Sendur mánuður: payday_invoice_id, staðan invoiced — eða Payday-reikningur sem tengist drögunum í útreikningi.
  const tengd = await paydayTengingar(drogRows, lokRows);   // draft id → Payday-röð (invoices)
  const sendDrog = d => !!(d && (d.payday_invoice_id || d.status === 'invoiced' || tengd.has(d.id)));
  // Nýja reglan gildir fyrir opna mánuði EFTIR síðasta senda mánuð (frosinn, eða drög send með NLSH-línum).
  let sidastiFrosni = null;
  for (const r of lokRows) if (r.fryst_at && (!sidastiFrosni || r.month > sidastiFrosni)) sidastiFrosni = r.month;
  for (const d of drogRows) {
    if (sendDrog(d) && Array.isArray(d.materials_jsonb) && d.materials_jsonb.some(x => x && x.nlsh && x.verk_nr) && (!sidastiFrosni || d.work_month > sidastiFrosni)) sidastiFrosni = d.work_month;
  }
  // Seinni mánuður með vistaða lokatölu tók stöðuna: opinn mánuður á undan honum fær þá ekkert nýtt (tillaga = fyrri
  // staða), annars teldist sama verk á tveimur efnislistum.
  const sidastaLok = new Map();
  for (const r of lokRows) if (r.lokatala != null && (!sidastaLok.has(r.verk_nr) || r.month > sidastaLok.get(r.verk_nr))) sidastaLok.set(r.verk_nr, r.month);

  // ── UNNIÐ EFTIR MÁNUÐINN (04.12.2026, Agnar: „Já, skipta mánuðum") ────
  // Lokanir sem Ajour dagsetur á seinni mánuð (upp að líðandi) eru áunnar þar og dragast frá „stöðunni núna" á
  // lista fyrri mánaðar. Samtalan er óbreytt: listarnir leggjast saman í staðan núna − síðasti sendi listi.
  // Ódagsettar skráningar og stærðir sem var breytt eftir á lenda á fyrsta opna mánuðinum.
  const seinniUnnid = (vn, mo, metrar) => {
    let s = 0;
    if (metrar) { for (const [m2, x] of raufMan) if (m2 > mo && m2 <= thakMan) s += x; }
    else for (const [m2, mp] of nyjar) if (m2 > mo && m2 <= thakMan) s += mp.get(vn) || 0;
    return M.r2(s);
  };

  // ── Sendir mánuðir eru FROSNIR (Agnar 06.10.2026) ──────────────────────
  // Frosin röð (fryst_at) ber stakar/heilar/upphæð mánaðarins eins og þau voru send og er aldrei
  // endurreiknuð — hvorki eftir reglunni né Ajour. Sept 2025 – ágúst 2026 frystir úr senda blaðinu
  // (Landsspitalinn ágúst.xlsx; sql/2026-10-06_nlsh_fryst.sql). Næsti opni mánuður reiknast frá
  // lokastöðu síðasta senda mánaðar, svo leiðrétting kemur fram sem mismunur þar.
  // Sjálfvirk frysting: drög mánaðarins send (payday_invoice_id / invoiced / tengd Payday-reikningi) og bera
  // NLSH-línur (Efnislisti · NLSH vistar þær) → línur draganna eru það sem var sent og frystast.
  const drog = new Map(drogRows.map(d => [d.work_month, d]));
  const nyFrysting = [], nowIso = new Date().toISOString();
  const r3 = x => Math.round(x * 1000) / 1000;   // metrar (2.11) — engin fleytitöluslæða
  const cum = new Map(VERK.map(v => [v.verk_nr, 0]));
  const prevStada = new Map(VERK.map(v => [v.verk_nr, 0]));
  const prevHeilar = new Map(VERK.map(v => [v.verk_nr, 0]));
  const prevUpph = new Map(VERK.map(v => [v.verk_nr, 0]));
  const prevTF = new Map(VERK.map(v => [v.verk_nr, 0]));   // teknar fram í lokatölu fyrri mánaðar
  const skyrslaMan = [];
  for (const mo of manudir) {
    const ny = nyjar.get(mo) || new Map();
    const lm = lok.get(mo) || new Map();
    const d = drog.get(mo);
    const dSent = sendDrog(d);
    const dTengt = d ? tengd.get(d.id) : null;
    const dLin = dSent && Array.isArray(d.materials_jsonb) ? d.materials_jsonb.filter(x => x && x.nlsh && x.verk_nr) : [];
    const urDrogum = dLin.length > 0 && ![...lm.values()].some(r => r.fryst_at);
    const rows = VERK.map(v => {
      const vn = v.verk_nr;
      // nýjar lokanir í Ajour í mánuðinum (≥ 0) — 2.11 í METRUM úr ummálum, ekki fjöldi skráninga
      const nyHratt = v.metrar ? Math.round((raufMan.get(mo) || 0) * 100) / 100 : (ny.get(vn) || 0);
      // nýjar lokanir mánaðarins − það sem fyrri mánuður tók fram fyrir (sjá teknar_fram í POST)
      const nyMan = Math.max(0, Math.round((nyHratt - (prevTF.get(vn) || 0)) * 100) / 100);
      cum.set(vn, (cum.get(vn) || 0) + nyHratt);
      const ajour_cum = cum.get(vn);
      const eftirM = seinniUnnid(vn, mo, v.metrar);
      const ajourMan = v.metrar ? null : ajourNu.get(vn) - eftirM;   // talningin í lok mánaðarins
      const leidr = v.metrar ? null : M.leidretting(vn, mo, lokRows);
      const stadaNu = v.metrar ? (RS ? M.r2(RS.stada - eftirM) : null) : M.r2(ajourMan + leidr);
      const fyrriStada = prevStada.get(vn);
      // Talningin sem geymist með lokatölunni st: sé línunni haldið uppi (Ajour sýnir færri en síðasti listi) telst
      // það sem vantar með, svo bilið (3.1) haldist og skorturinn vinnist upp.
      const talningVid = (st) => v.metrar ? null : Math.round(ajourMan + Math.min(Math.max(0, fyrriStada - stadaNu), Math.max(0, st - stadaNu)));
      let s = lm.get(vn);
      if (urDrogum) {
        const x = dLin.find(l => String(l.verk_nr) === vn);
        const stakar = x ? Number(x.stakar) || 0 : 0, h = x ? Number(x.qty) || 0 : 0;
        s = { month: mo, verk_nr: vn, lokatala: r3(prevStada.get(vn) + stakar), stakar_man: stakar, heilar_man: h,
          upphaed_man: x ? Math.round(h * (Number(x.rate_m_vsk) || v.rate)) : 0, fryst_at: nowIso,
          ajour_vid_vistun: s && s.ajour_vid_vistun != null ? Number(s.ajour_vid_vistun) : talningVid(r3(fyrriStada + stakar)), teknar_fram: s && s.teknar_fram != null ? Number(s.teknar_fram) : 0,
          fryst_heimild: `reikningsdrög #${d.id} (sent${dTengt ? ' · Payday R-' + dTengt.tilvisun : ''})`, athugasemd: s ? s.athugasemd : null, updated_at: nowIso };
        nyFrysting.push(s);
      }
      const fryst = !!(s && s.fryst_at);
      const lokatala = s ? Number(s.lokatala) : null;
      // TILLAGA (04.12.2026, Agnar: „alltaf notast við síðasta mánuðs efnislista til að gera þann nýja"):
      // STAÐAN NÚNA — talning Ajour í dag (án þess sem er dagsett eftir mánuðinn) + leiðrétting línunnar (1.2: −35;
      // 3.1: bilið við síðasta vistaða efnislista; 2.11: metraskráin). Mismunurinn við stöðu fyrri mánaðar er nýi efnislistinn; hann má vera
      // neikvæður (stærð breytt eftir á: gamli flokkurinn lækkar, nýi hækkar).
      // Gamla reglan (06.10.2026: staða fyrri mánaðar + nýjar lokanir mánaðarins í Ajour) gildir áfram fyrir opinn
      // mánuð á undan sendum mánuði, og á 2.11 þegar metraskráin næst hvergi.
      const nyRegla = !fryst && stadaNu != null && (!sidastiFrosni || mo > sidastiFrosni);
      const seinni = nyRegla && (sidastaLok.get(vn) || '') > mo;
      // LÍNA LÆKKAR ALDREI (04.12.2026, Agnar: „getum eiginlega ekki sett - í sumar af tölunum … breyta þeim í 0 og
      // vona að þær vinnist upp"): sýni Ajour færri en síðasti listi stendur fyrri talan (Δ 0) og það sem vantar
      // vinnst upp áður en nýtt rukkast. Handslegin lægri tala gildir áfram.
      const hra = nyRegla ? (seinni ? fyrriStada : stadaNu) : fyrriStada + nyMan;   // staðan áður en gólfið er sett
      const tillaga = nyRegla ? Math.max(fyrriStada, hra) : hra;
      const vantar = M.r2(tillaga - hra);
      const regla = fryst ? 'fryst' : nyRegla ? (seinni ? 'seinni' : 'nu') : 'manudur';
      const st = lokatala != null ? lokatala : tillaga;
      const stud = studull(v, mo);
      const delta = fryst ? r3(Number(s.stakar_man) || 0) : r3(st - prevStada.get(vn));
      const delta_heilar = fryst ? r3(Number(s.heilar_man) || 0) : r3(delta * stud);
      const upphaed_man = fryst ? Math.round(Number(s.upphaed_man) || 0) : Math.round(delta_heilar * v.rate);
      const heilar = r3(prevHeilar.get(vn) + delta_heilar), upphaed = prevUpph.get(vn) + upphaed_man;
      prevStada.set(vn, st); prevHeilar.set(vn, heilar); prevUpph.set(vn, upphaed);
      prevTF.set(vn, s && s.teknar_fram != null ? Number(s.teknar_fram) || 0 : 0);
      return { verk_nr: vn, ajour_cum: Math.round(ajour_cum * 100) / 100, ny_ajour: nyMan, ny_ajour_hratt: nyHratt, teknar_fram: s && s.teknar_fram != null ? Number(s.teknar_fram) : 0, tillaga: Math.round(tillaga * 100) / 100, lokatala, stada: st, studull: stud, heilar, upphaed,
        delta, delta_heilar, upphaed_man, fryst,
        regla, ajour_nu: ajourMan, eftir_manud: eftirM, leidr, stada_nu: stadaNu, hra: M.r2(hra), vantar,
        talning: nyRegla ? talningVid(st) : ajourMan,
        ajour_vid_vistun: s && s.ajour_vid_vistun != null ? Number(s.ajour_vid_vistun) : null };
    });
    const t = rows.reduce((a, r) => { a.stakar += r.stada; a.heilar += r.heilar; a.upphaed += r.upphaed; a.delta += r.delta; a.upphaed_man += r.upphaed_man; return a; },
      { stakar: 0, heilar: 0, upphaed: 0, delta: 0, upphaed_man: 0 });
    const fr = rows.every(r => r.fryst);
    const fsr = fr ? [...lm.values()].concat(nyFrysting.filter(x => x.month === mo)).find(r => r.fryst_at) : null;
    skyrslaMan.push({ month: mo, lines: rows, totals: t, vistad: lm.size, fryst: fr, ny_regla: rows.some(r => r.regla === 'nu' || r.regla === 'seinni'),
      fryst_heimild: fsr ? fsr.fryst_heimild : null,
      sent: dSent ? { id: d.id, total_m_vsk: Math.round(Number(d.total_m_vsk) || 0), payday_invoice_id: d.payday_invoice_id || null,
        payday_tilvisun: dTengt ? dTengt.tilvisun : null } : null });
  }
  if (nyFrysting.length) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/nlsh_manadarlok?on_conflict=month,verk_nr`, {
      method: 'POST', headers: { ...H(), Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(nyFrysting) });
    if (!r.ok) throw new Error(`frysting: ${r.status} ${(await r.text()).slice(0, 200)}`);
  }
  const valinn = skyrslaMan[skyrslaMan.length - 1];
  for (const L of lines) { const r = valinn.lines[idx.get(L.verk_nr)]; L.lokatala = r.lokatala; L.stada = r.stada; L.heilar = r.heilar; }

  const sum = (arr, k) => arr.reduce((a, x) => a + (x[k] || 0), 0);
  return {
    month, fra, til_exclusive: til,
    vistad_at: (lok.get(month) ? [...lok.get(month).values()] : []).reduce((a, r) => (!a || r.updated_at > a) ? r.updated_at : a, null),
    vistadir_manudir: vistadir,
    lines, unmapped,
    totals: { stakar_alls: sum(lines, 'stakar_alls'), stakar_manudur: sum(lines, 'stakar_manudur'), unmapped_alls: sum(unmapped, 'stakar_alls') },
    ekki_done: ekkiDone,
    skyrsla: {
      verk: VERK.map(v => ({ verk_nr: v.verk_nr, label: v.label, rate: v.rate, fjoldi: v.target || null, full: studull(v, month) === 1, studull: studull(v, month), metrar: !!v.metrar })),
      manudir: skyrslaMan,
      reglur: 'Nýr efnislisti = staðan núna − staðan á síðasta efnislista. Lína lækkar aldrei: sýni Ajour færri en síðasti listi stendur fyrri talan (Δ 0) og það sem vantar vinnst upp áður en nýtt rukkast. Staðan núna = kláraðar skráningar í Ajour í dag + föst leiðrétting (1.2: −35); 2.11 í metrum úr metraskrá stokka. Lokanir sem Ajour dagsetur eftir mánaðamót teljast á þeim mánuði, ekki á listanum. Heild = stakar/2 nema gólf/hæðarskil (1=1). Sendir mánuðir eru frosnir eins og þeir voru sendir.',
    },
    // Kláraðar skráningar í Ajour núna, skiptar: Efnislistinn ber göt sín saman við „Done" í Ajour (raufar eru taldar
    // þar sem skráningar en á listanum í metrum; „utan" = flokkar sem eru ekki samningsliðir).
    ajour_yfirlit: {
      done: nuRows.reduce((a, r) => a + (Number(r.done_alls) || 0), 0),
      raufar: VERK.filter(v => v.metrar).reduce((a, v) => a + (ajourNu.get(v.verk_nr) || 0), 0),
      utan: nuRows.reduce((a, r) => a + (verkAf(r.category_group) ? 0 : Number(r.done_alls) || 0), 0),
    },
    regla: { heiti: 'stada-nuna', sidasti_sendi: sidastiFrosni,
      leidrettingar: Object.fromEntries(Object.entries(M.LEIDR).map(([k, x]) => [k, { fast: x.fast != null ? x.fast : null, sjalf: !!x.sjalf, heimild: x.heimild }])) },
    raufar: {
      rows: raufar,
      // Metraskráin: stada_nu = staða 2.11 núna; skra = eintakið sem gilti (lifandi úr Google Sheets, annars síðasta lesna).
      stada_nu: RS ? RS.stada : null,
      skra: skra && RS ? { lifandi: !!skra.lifandi, saekt_at: skra.saekt_at || null, villa: skra.villa || null, linur: skra.rows.length,
        samtals: RS.skra_m, utan_m: RS.utan_m, an_numers: RS.an_numers, an_numers_m: RS.an_numers_m, ekki_i_ajour: RS.ekki_i_ajour,
        kontroll: skra.rows.kontroll != null ? skra.rows.kontroll : null, villur: RS.villur } : { lifandi: false, villa: 'metraskráin náðist ekki og ekkert eintak er til', linur: 0 },
      per_man: Object.fromEntries([...raufMan.entries()].sort().map(([k, v]) => [k, Math.round(v * 100) / 100])),
      olesin: raufar.filter(r => r.done && r.metrar == null).length,
      tvitok: raufar.filter(r => r.tvitak).length,   // sleppt úr sjálfvirku tillögunni
    },
  };
}

// ── Drög ↔ Payday í útreikningi ──────────────────────────────────────────────────────────────────────
// Lesið AÐEINS þegar ófrosinn mánuður á drög sem eru ekki merkt send. Endurgerður reikningur (önnur upphæð en
// drögin) frystir ekkert sjálfkrafa. Bregðist lestur telst ekkert tengt — frysting er aldrei gerð á hálfum gögnum.
async function paydayTengingar(nlshDrog, lokRows) {
  const ut = new Map();
  const frosnir = new Set(lokRows.filter(r => r.fryst_at).map(r => r.month));
  const bida = nlshDrog.filter(d => !d.payday_invoice_id && d.status !== 'invoiced' && !frosnir.has(d.work_month));
  if (!bida.length) return ut;
  try {
    const [drafts, invoices, cwmap, pguide] = await Promise.all([
      allar('invoice_drafts?select=id,worksite_name,work_month,total_m_vsk,customer_name,kennitala,status,payday_invoice_id&order=id'),
      allar('invoices?select=id,tilvisun,kt_greidanda,customer_name,gjalddagi,hofudstoll,upphaed_total,status,source&order=id'),
      allar('customer_worksite_map?select=customer_name,worksite_name,kt_greidanda,confidence,tilvisun,retention_pct&order=id'),
      allar('pricing_guide?select=customer_name,worksite_name&order=worksite_name'),
    ]);
    const tenging = K.sjalfvirkTenging({ drafts, invoices, resolvePayer: K.greidendur({ cwmap, pguide, invoices }) });
    for (const d of bida) {
      const r = tenging.get(K.draftKey(d));
      if (r && !r.endurgerdur && Math.abs((Number(d.total_m_vsk) || 0) - (r.haldid_eftir || 0) - Number(r.upphaed_total)) <= 1) ut.set(d.id, r);
    }
  } catch (e) { console.warn('nlsh-stada: payday-tenging', e.message); }
  return ut;
}

// ── Metraskrá stokka (2.11) ─────────────────────────────────────────────────────────────────────────
// Aðalskjalið „Landsspítalinn" → flipinn „loftstokkar" (sheetId — flipinn má heita hvað sem er). Lesið lifandi
// með Google-tengingu hubbsins (6 s þak); bregðist það eða komi tómt/hálft blað gildir síðasta lesna eintak í
// app_kv['nlsh_metraskra'] (veljaMetraskra) — staðan fer aldrei í núll af því að blað náðist ekki.
const METRASKRA = { id: '1X46Cf11JCE_PMdA3C6LsOtlVbv6ZDlS53-9WLC-pezI', sheetId: 225827156, kv: 'nlsh_metraskra' };
let _msMinni = null;   // sami lestur dugar innan eins kalls (POST reiknar tvisvar)
async function saekjaMetraskra() {
  if (_msMinni && Date.now() - _msMinni.t < 20000) return _msMinni.v;
  const geymtP = fetch(`${SUPABASE_URL}/rest/v1/app_kv?key=eq.${METRASKRA.kv}&select=value`, { headers: H() })
    .then(r => (r.ok ? r.json() : [])).then(a => (a[0] && a[0].value) || null).catch(() => null);
  let lifandi = null, villa = null;
  try {
    const token = await Promise.race([require('./_google.js').freshAccessToken(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('Google-tóki svaraði ekki á 6 s')), 6000))]);
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 6000);
    try {
      const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${METRASKRA.id}/values:batchGetByDataFilter`, {
        method: 'POST', signal: ac.signal, headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ valueRenderOption: 'UNFORMATTED_VALUE',
          dataFilters: [{ gridRange: { sheetId: METRASKRA.sheetId, startRowIndex: 0, endRowIndex: 1000, startColumnIndex: 0, endColumnIndex: 14 } }] }) });
      if (!r.ok) throw new Error(`Google Sheets ${r.status}`);
      const j = await r.json();
      const values = ((((j.valueRanges || [])[0] || {}).valueRange) || {}).values;
      lifandi = M.lesaMetraskra(values);
      if (!lifandi || !lifandi.length) { lifandi = null; throw new Error('metraskráin las tóm eða hausinn fannst ekki'); }
    } finally { clearTimeout(tm); }
  } catch (e) { villa = String((e && e.message) || e).slice(0, 200); }
  const geymt = await geymtP;
  const v = M.veljaMetraskra(lifandi, geymt, villa);
  // Nýtt eintak geymt aðeins þegar skráin breyttist; bregðist skrifin er lesturinn samt gildur.
  if (v && v.lifandi && JSON.stringify(v.rows) !== JSON.stringify((geymt && geymt.rows) || null)) {
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/app_kv?on_conflict=key`, { method: 'POST', headers: { ...H(), Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ key: METRASKRA.kv, value: { rows: v.rows, saekt_at: v.saekt_at, samtals: M.skraSumma(v.rows) } }) });
    } catch (_) { /* eintakið er aðeins varaleið */ }
  }
  _msMinni = { t: Date.now(), v };
  return v;
}

function sidastiManudur() {
  const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
}
function cors() {
  return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
}
function json(statusCode, payload) { return resp(statusCode, JSON.stringify(payload), { 'content-type': 'application/json', ...cors() }); }
function resp(statusCode, body, headers) { return { statusCode, headers, body }; }

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
exports._reikna = reikna;                                  // próf
exports._nullaMinni = () => { _msMinni = null; };          // próf
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'nlsh-stada' }); }
