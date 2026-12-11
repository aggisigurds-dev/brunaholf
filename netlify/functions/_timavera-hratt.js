// _timavera-hratt.js — hrá gögn úr Tímaveru → töfluna `timavera_hratt` (Agnar 11.12.2026: „heildar hrá gögn inn sem
// síðan er hægt að filtera, sorta, sjá samantektir … hægt að láta mætinguna og tímakröfur lesa úr því frekar").
//
// Ein röð per færslu, lykillinn er auðkenni Tímaveru sjálfrar. Þess vegna:
//   • breytt færsla uppfærir SÖMU röð og breytingin fer í `saga` ({sed, br:{reitur:[gamalt, nýtt]}}),
//   • breyttur tími eða verk á LOKAÐRI færslu stimplar `breytt_sed` (hvenær við sáum breytinguna),
//   • færsla sem Tímavera skilar ekki lengur fær `horfin` í stað þess að týnast.
// Tímavera segir ekki HVER breytti né hvenær. Með þessu vitum við a.m.k. á milli hvaða samstillinga það gerðist.
//
// Kallað úr timavera-pull.js: í hverri venjulegri keyrslu (á 2 klst. fresti og 60 daga næturspeglun) og úr
// POST {action:'hratt', from, to} (bakfylling eldri mánaða, snertir EKKI timavera_entries).
// HVÍTLISTI: símanúmer, hlutverk og innskráningartími starfsmanns fara aldrei í töfluna.
// Skema og afturköllun: sql/2026-12-11_timavera_hratt.sql. Próf: test/timavera-hratt.test.js.

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TAFLA = 'timavera_hratt';
const DALKAR = 'id,starfsmadur,starfsmadur_id,verk,verk_id,inn,ut,sek,inn_slegid,ut_slegid,upphaflegt_verk_id,buid_til_af,stadsetning,samthykkt,athugasemdir,dagur,breytt_sed,horfin,saga';
const SAGA_THAK = 30;
const BUNKI = 300;

const heil = (v) => { const n = Number(v); return v != null && v !== '' && Number.isSafeInteger(n) ? n : null; };
const ms = (s) => { if (!s) return null; const t = Date.parse(s); return Number.isNaN(t) ? null : t; };
const dagurAf = (iso) => new Date(ms(iso)).toISOString().slice(0, 10);

// Ein hrá færsla úr API-inu → röð í timavera_hratt (án samstillingardálkanna). null = ónothæf færsla.
function hraRod(w) {
  if (!w || typeof w !== 'object') return null;
  const id = heil(w.id);
  const starfsmadur = String((w.employee && w.employee.name) || '').trim();
  if (id == null || !starfsmadur || ms(w.start_time) == null) return null;
  return {
    id,
    starfsmadur,
    starfsmadur_id: heil(w.employee && w.employee.id),
    verk: String((w.project && w.project.name) || '').trim(),
    verk_id: heil(w.project && w.project.id),
    inn: w.start_time,
    ut: ms(w.end_time) == null ? null : w.end_time,
    sek: w.total_time == null || !Number.isFinite(Number(w.total_time)) ? null : Math.round(Number(w.total_time)),
    inn_slegid: ms(w.original_start_time) == null ? null : w.original_start_time,
    ut_slegid: ms(w.original_end_time) == null ? null : w.original_end_time,
    upphaflegt_verk_id: heil(w.original_project_id),
    buid_til_af: typeof w.created_by === 'string' ? w.created_by.slice(0, 40) : null,
    stadsetning: w.has_location === true ? true : (w.has_location === false ? false : null),
    samthykkt: w.approved === true,
    athugasemdir: (Array.isArray(w.work_log_comments) ? w.work_log_comments : []).map((c) => ({
      texti: String((c && c.comment) || '').slice(0, 2000),
      skrad: (c && c.created) || null,
      af: c && typeof c.created_by === 'string' ? c.created_by.slice(0, 40) : null,
      mynd: !!(c && (c.img_width || c.img_blurhash)),
    })),
  };
}

const TIMAR = ['inn', 'ut', 'inn_slegid', 'ut_slegid'];
const GILDI = ['starfsmadur', 'verk', 'verk_id', 'sek', 'upphaflegt_verk_id', 'buid_til_af', 'stadsetning', 'samthykkt'];
const TIMABREYTING = new Set(['inn', 'ut', 'sek', 'verk', 'verk_id', 'starfsmadur']);
const athLykill = (a) => JSON.stringify((Array.isArray(a) ? a : []).map((c) => [c && c.texti, ms(c && c.skrad)]));

// Hvað breyttist milli geymdrar raðar og nýsóttrar? → { br:{reitur:[gamalt, nýtt]}, timabreyting }
// Tímar eru bornir saman á millisekúndu (Postgres skilar öðru strengjasniði en Tímavera).
function munur(gamalt, nytt) {
  const br = {};
  for (const k of TIMAR) if (ms(gamalt[k]) !== ms(nytt[k])) br[k] = [gamalt[k] || null, nytt[k] || null];
  for (const k of GILDI) {
    const a = gamalt[k] == null ? null : gamalt[k], b = nytt[k] == null ? null : nytt[k];
    if (a !== b) br[k] = [a, b];
  }
  if (athLykill(gamalt.athugasemdir) !== athLykill(nytt.athugasemdir)) {
    br.athugasemdir = [(gamalt.athugasemdir || []).length, (nytt.athugasemdir || []).length];
  }
  // Opin færsla sem lokast er eðlilegur gangur, ekki breyting eftir á.
  const varLokud = gamalt.ut != null;
  return { br, timabreyting: varLokud && Object.keys(br).some((k) => TIMABREYTING.has(k)), varLokud };
}

// Hrein áætlun (engin netköll): hvað á að skrifa, hvað er óbreytt og hvað er horfið.
//   sott = raðir úr hraRod · til = Map(id → geymd röð) · win = { start, end } heilir dagar sem svarið þekur (eða null)
function aaetlun({ sott, til, win, nu, force }) {
  const skrifa = [], oSnert = [], sottIds = new Set();
  const taldir = { sott: sott.length, nyjar: 0, breyttar: 0, timabreytingar: 0, osnertar: 0, endurkomnar: 0, horfnar: 0 };
  for (const r of sott) {
    if (sottIds.has(r.id)) continue;
    sottIds.add(r.id);
    const g = til.get(r.id);
    if (!g) {
      skrifa.push({ ...r, sidast_sed: nu, breytt_sed: null, horfin: null, saga: [] });
      taldir.nyjar++;
      continue;
    }
    const m = munur(g, r);
    const breytt = Object.keys(m.br).length > 0;
    if (!breytt && g.horfin == null) { oSnert.push(r.id); taldir.osnertar++; continue; }
    let saga = Array.isArray(g.saga) ? g.saga : [];
    if (breytt && m.varLokud) saga = saga.concat([{ sed: nu, br: m.br }]).slice(-SAGA_THAK);
    skrifa.push({ ...r, sidast_sed: nu, breytt_sed: m.timabreyting ? nu : (g.breytt_sed || null), horfin: null, saga });
    if (breytt) taldir.breyttar++;
    if (m.timabreyting) taldir.timabreytingar++;
    if (g.horfin != null) taldir.endurkomnar++;
  }
  let horfnar = [], iGlugga = 0, stodvad = null;
  if (win) {
    for (const g of til.values()) {
      if (g.horfin != null || !g.dagur || g.dagur < win.start || g.dagur > win.end) continue;
      iGlugga++;
      if (!sottIds.has(g.id)) horfnar.push(g.id);
    }
    // Öryggisþak, sama hugsun og speglun timavera_entries: tómt eða hálfsótt svar má ekki merkja heilan glugga horfinn.
    if (horfnar.length && !force && (sott.length === 0 || (horfnar.length > 20 && horfnar.length > iGlugga * 0.3))) {
      stodvad = `${horfnar.length} af ${iGlugga} færslum í glugganum hefðu verið merktar horfnar — sleppt.`;
      horfnar = [];
    }
  }
  taldir.horfnar = horfnar.length;
  return { skrifa, oSnert, horfnar, taldir, stodvad };
}

// ---- Supabase ------------------------------------------------------------------------------------------------
async function sb(path, init = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
}
async function lesa(qs) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const r = await sb(`${TAFLA}?${qs}`, { headers: { Range: `${fra}-${fra + 999}`, 'Range-Unit': 'items' } });
    if (!r.ok) throw new Error(`${TAFLA} lestur ${r.status}: ${(await r.text()).slice(0, 160)}`);
    const sida = await r.json();
    ut.push(...sida);
    if (sida.length < 1000) return ut;
  }
}
const bunkar = (a, n) => { const ut = []; for (let i = 0; i < a.length; i += n) ut.push(a.slice(i, i + n)); return ut; };

// Sækir geymdu raðirnar sem svarið getur snert, ber saman og skrifar. Kastar villu ef Supabase hafnar.
//   logs = hrátt svar úr /worklogs · from/to = ISO-mörk fyrirspurnarinnar · win = heilir dagar innan þeirra
async function samstilla({ logs, from, to, win, force }) {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('Supabase env vantar');
  const nu = new Date().toISOString();
  const sott = [];
  let onothaefar = 0;
  for (const w of logs || []) { const r = hraRod(w); if (r) sott.push(r); else onothaefar++; }

  const dFra = new Date(ms(from) - 86400e3).toISOString().slice(0, 10);
  const dTil = new Date(ms(to) + 86400e3).toISOString().slice(0, 10);
  const til = new Map();
  for (const g of await lesa(`dagur=gte.${dFra}&dagur=lte.${dTil}&select=${DALKAR}&order=id.asc`)) til.set(Number(g.id), g);
  // Færsla sem var flutt á annan dag liggur utan dagagluggans í grunninum: sækja hana á auðkenni svo sagan haldist.
  const vantar = sott.map((r) => r.id).filter((id) => !til.has(id));
  for (const b of bunkar(vantar, 150)) {
    for (const g of await lesa(`id=in.(${b.join(',')})&select=${DALKAR}&order=id.asc`)) til.set(Number(g.id), g);
  }

  const a = aaetlun({ sott, til, win, nu, force });
  for (const b of bunkar(a.skrifa, BUNKI)) {
    const r = await sb(`${TAFLA}?on_conflict=id`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(b) });
    if (!r.ok) throw new Error(`${TAFLA} skrif ${r.status}: ${(await r.text()).slice(0, 200)}`);
  }
  for (const b of bunkar(a.oSnert, BUNKI)) {
    const r = await sb(`${TAFLA}?id=in.(${b.join(',')})`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ sidast_sed: nu }) });
    if (!r.ok) throw new Error(`${TAFLA} stimplun ${r.status}: ${(await r.text()).slice(0, 200)}`);
  }
  for (const b of bunkar(a.horfnar, BUNKI)) {
    const r = await sb(`${TAFLA}?id=in.(${b.join(',')})`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ horfin: nu }) });
    if (!r.ok) throw new Error(`${TAFLA} horfin ${r.status}: ${(await r.text()).slice(0, 200)}`);
  }
  return { ...a.taldir, onothaefar, stodvad: a.stodvad, gluggi: win || null };
}

module.exports = { hraRod, munur, aaetlun, samstilla, dagurAf, TAFLA };
