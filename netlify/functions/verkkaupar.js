// verkkaupar.js — allt um EINN verkkaupa (greiðanda) á einum stað, fyrir Viðskiptavini-flipann.
// Agnar 04.09.2026: „þetta sýnir rosa takmarkað — sýna helstu samskiptaatriði, hver staðan er,
// hvað var samið um, tölvupóst og kennitölu, og listun á kröfunum sem við höfum sent þeim".
//
//   GET  /api/verkkaupar                 → { rows:[{ name, kt, worksites, osent, ogreitt, gjaldfallid, greitt_ar,
//                                                    tekjur_alls, sidasta_krafa, sidasta_virkni, fyrsta_virkni, … }] }
//   GET  /api/verkkaupar?name=<nafn>     → { info, worksites, krofur, drog, samskipti, samtals }
//   GET  /api/verkkaupar?nytt=1          → { verk, samskipti, krofur, beidnir, talning } — „Yfirlit" efst á síðunni (_vk-nytt.js)
//   GET  /api/verkkaupar?samningar=1     → { samningar, punktar, tillogur } — „Verk í samningsviðræðum" (16.11.2026)
//   POST /api/verkkaupar  { customer_name, ...customer_info reitir }  → upsert (m.a. general_notes)
//   POST /api/verkkaupar  { action:'samningur'|'samningur_eyda'|'punktur'|'punktur_eyda', … }  → vk_samningar / vk_punktar
//
// Heimildir: pricing_guide (samningurinn — taxtar, þröskuldur, gjöld), customer_info (kennitala,
// netfang, sími, greiðsluskilmálar, minnispunktar), invoices (kröfur sem hafa verið sendar),
// invoice_drafts (ósent), email_digest (samskipti sem nefna verkstaðina eða greiðandann),
// customer_worksite_map (verkstaðir sem eru tengdir handvirkt).

const KV = require('./_ktvorn');
const P = require('./_portal');
const BT = require('../../js/taxtar.js');   // taxti: Verðskrá → síðustu drög → sjálfgefinn
const crypto = require('crypto');
/* ── Innskráning (hub_user-kakan) — LOKAÐ ef hún vantar. Sama staðfesting og odin.js / postmoppur.js / vefur-efni.js.
 * 16.11.2026: P.requireStaff er ÓVIRKT í loftinu (HUB_STAFF_PASSWORD ekki sett, hleypir öllu í gegn — charlize 2475), svo
 * samningsviðræðurnar og allur pósturinn (body_preview) voru opin hverjum sem kunni slóðina. Hér fellur kerfið LOKAÐ:
 * engin kaka / ógild undirskrift / útrunnið / óvirkur notandi → 401; innskráning ekki sett upp → 503; grunnur svarar ekki → 502. */
async function notandi(event) {
  let tok = '';
  try { tok = String(P.parseCookies(event).hub_user || ''); } catch (e) { return { villa: 401 }; }
  const i = tok.indexOf('.');
  if (tok.length < 20 || tok.length > 2000 || i < 1) return { villa: 401 };
  const r = await P.sbGet('hub_adgangar_stilling?id=eq.1&pw_hash=not.is.null&select=session_secret,pw_changed_at');
  if (!r.ok) return { villa: 502 };
  const st = (await r.json())[0];
  if (!st || !st.session_secret) return { villa: 503 };
  const gogn = tok.slice(0, i);
  const rett = crypto.createHmac('sha256', st.session_secret).update(gogn).digest();
  const gefid = Buffer.from(tok.slice(i + 1), 'base64url');
  if (gefid.length !== rett.length || !crypto.timingSafeEqual(gefid, rett)) return { villa: 401 };
  let p;
  try { p = JSON.parse(Buffer.from(gogn, 'base64url').toString('utf8')); } catch (e) { return { villa: 401 }; }
  if (!p || typeof p.exp !== 'number' || p.exp < Math.floor(Date.now() / 1000)) return { villa: 401 };
  if (String(p.v || '') !== String(st.pw_changed_at || '')) return { villa: 401 };
  if (typeof p.uid !== 'number' || !Number.isInteger(p.uid) || p.uid < 1) return { villa: 401 };
  const u = await P.sbGet(`hub_adgangar?id=eq.${p.uid}&select=id,virkur`);
  if (!u.ok) return { villa: 502 };
  const n = (await u.json())[0];
  return n && n.virkur ? { ok: true } : { villa: 401 };
}
const lokad = (v) => json(v === 503 ? 503 : v === 502 ? 502 : 401, { error: v === 503 ? 'Innskráning starfsmanna er ekki sett upp' : v === 502 ? 'Innskráning náðist ekki' : 'Innskráning vantar', need_login: true });
// Ógreitt/ósent: SÖMU reglur og Kröfu yfirlit (krofu-yfirlit-bru.js) — búa í _krofu-flokkun.js.
const K = require('./_krofu-flokkun');
const N = require('./_vk-nytt');
const TF = require('../../js/tima-flokkar.js');   // ein flokkun Tímaveru-tíma (13.12.2026)
const ORUKKAD = require('./_timavera-orukkad');   // „Gangurinn“: hrá Tímavera vs rukkað (17.12.2026)

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const INFO_FIELDS = ['kennitala', 'payment_method', 'payment_terms', 'retention_pct', 'retention_notes',
  'contact_email', 'contact_phone', 'general_notes',
  // 16.10.2026 — Viðskiptavinir-síðan: tengiliður, reikningspóstur, heimilisfang (sql/2026-10-16_customer_info_tengilidur.sql)
  'contact_name', 'invoice_email', 'heimilisfang'];
// Persónulega pósthólfið er ALDREI hluti af samskiptum hér (sama regla og postleit.js, Agnar 18.09.2026).
const PERSONULEGT = 'aggisigurds@gmail.com';
const ekkiPersonulegt = '&account=not.ilike.' + encodeURIComponent(PERSONULEGT);

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '');
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });

  try {
    if (event.httpMethod === 'POST') return await save(event);
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
    const q = event.queryStringParameters || {};
    if (q.rukkad_timar) return await rukkadTimar(Number(q.ar) || new Date().getFullYear());
    if (q.timavera_master) return await timaveraMaster(Number(q.ar) || new Date().getFullYear());
    if (q.timavera_orukkad) return await timaveraOrukkad(Number(q.ar) || new Date().getFullYear());
    if (q.lifandi) return await lifandiListi(Number(q.ar) || new Date().getFullYear());
    if (q.nytt) return await nytt();
    if (q.samningar) { const h = await notandi(event); if (!h.ok) return lokad(h.villa); return await samningar(); }
    if (q.name) {
      // Meginmál pósta (body_preview), viðtakendur og viðhengi aðeins fyrir innskráðan notanda; annars útdrátturinn einn.
      const h = await notandi(event).catch(() => ({ villa: 502 }));
      return await detail(String(q.name).trim(), !!h.ok);
    }
    // Athugasemdatextinn (innri minnismiði) fylgir listanum aðeins innskráðum — fjöldinn (ath_n) alltaf.
    const h = await notandi(event).catch(() => ({ villa: 502 }));
    return await list(!!h.ok);
  } catch (e) {
    return json(500, { error: e.message || String(e) });
  }
};

const kr = (n) => Math.round(Number(n) || 0);
// kennitala → dddddd-dddd (sama snið og trigger normalize_kennitala skrifar í customer_info / fyrirtaeki / customers_base)
const normKt = (s) => { const d = String(s || '').replace(/\D/g, ''); return d.length === 10 ? d.slice(0, 6) + '-' + d.slice(6) : ''; };
/* 31.10.2026 (allsherjar úttekt): Viðskiptavinir sýndi 70,4 m.kr. „ógreitt" og 82,8 m.kr. „ósent" á meðan Kröfu yfirlit
 * sagði 6,2 m.kr. útistandandi. Þrjár ástæður, allar lagaðar með því að nota reglur Kröfu yfirlits (_krofu-flokkun.js):
 *   1. Payday-DRÖG (DRAFT/Drög) töldust ógreidd — þau eru ósend (eins og þrep 2 í Kröfu yfirliti).
 *   2. Handvirkar merkingar í krofur_yfirlit_meta voru hunsaðar: „merkt greitt" telst greitt, falið og „📨 Krafa send"
 *      teljast ekki í summum (röðin birtist áfram í smáatriðum, merkt falin).
 *   3. „Ósent" taldi drög sem eru þegar í Payday (payday_invoice_id eða sjálfvirk tenging á kt + upphæð) og
 *      reikningsfærð/ógild drög (invoiced/void/skipped/merged).
 * Kredit/afturköllun fyrst: kreditreikningur ber oft greiðsludag og reiknaðist annars sem NEIKVÆÐ greiðsla
 * („Greitt í ár −8,7 m.kr." hjá Eykt) — K.flokkaReikning tekur kredit fyrst. */
const stada = (v, mt) => {
  const f = K.flokkaReikning(v, mt);
  return (f === 'ogreitt' && v.greidsla_date) ? 'greitt' : f;   // greiðsludagur skráður = greitt
};
// Sama krafan getur komið úr báðum innsogum — teljum hverja (gjalddaga, upphæð) einu sinni.
function dedupe(list) {
  const seen = new Set();
  return list.filter((v) => { const k = (v.gjalddagi || '') + '|' + kr(v.upphaed_total) + '|' + (v.tilvisun || ''); if (seen.has(k)) return false; seen.add(k); return true; });
}

// 09.12.2026 (Agnar: „með Fjallaböðin höfum við rukkað svipað marga tíma og heildin í Tímaveru") — rukkaðir tímar per
// verkstað á völdu ári (?ar=, sjálfgefið yfirstandandi ár; 13.12.2026 — var harðkóðað 2026): tímar á REIKNINGSFÆRÐUM drögum (status 'invoiced'; merged-börn eru 'merged' og teljast ekki tvisvar).
// Viðmótið ber þetta saman við Tímaveru-tímana (úr lifandi listanum) og flaggar verkstaði þar sem rukkað víkur frá unnu.
// aliasMap fylgir svo viðmótið geti parað Tímaveru-verkheiti við worksite_name eins og billing gerir.
function rukkadTimabil(ar) { return { fraM: ar + '-01', tilM: (ar + 1) + '-01', fra: ar + '-01-01' }; }
async function rukkadTimar(ar) {
  const { fraM, tilM, fra } = rukkadTimabil(ar);
  const [drafts, aliases, pg, map, invs, allDrafts] = await Promise.all([
    // Til loka næsta árs: desember getur verið sameinaður janúarreikningi (merged_from) og telst þá á sitt ár — ORUKKAD.hluturArs.
    sbAll('invoice_drafts?select=worksite_name,work_month,status,hours_dagvinna,hours_eftirvinna,fixed_total,merged_from&work_month=gte.' + fraM + '&work_month=lt.' + (Number(ar) + 2) + '-01'),
    sb('project_aliases?select=canonical_name,alias'),
    sb('pricing_guide?select=worksite_name,dagvinna_rate,customer_name,kennitala'),
    sbAll('customer_worksite_map?select=worksite_name,customer_name,kt_greidanda'),
    sbAll('invoices?select=id,tilvisun,customer_name,kt_greidanda,upphaed_total,status,utgafudagur,greidsla_date,worksite_match&source=eq.payday&status=in.(PAID,SENT)&utgafudagur=gte.' + fra),
    sbAll('invoice_drafts?select=worksite_name,payday_invoice_id,total_m_vsk,kennitala,customer_name&total_m_vsk=gt.1'),
  ]);
  const aliasMap = {}; for (const a of aliases) if (a && a.alias) aliasMap[a.alias] = a.canonical_name;
  // „Rukkað" = invoiced (sent); „Drög" = ósend drög (pending) — til upplýsingar. ATH (09.12): tímareiturinn
  // (hours_dagvinna) getur verið 0 þótt drögin eigi upphæð (júní-Fjallaböðin: 2,5 m.kr. en 0 tímar), og drög geta
  // borið gamla uppblásna tölu. Því er „Vantar" EKKI reiknað úr tímum — heldur: mánuðir sem eiga ENGIN drög yfirleitt.
  // draftMonths: hvaða (verkstaður, mánuður) eiga billing-drög (hvaða staða sem er nema void/skipped). merged = í reikningi.
  const invoiced = {}, drafted = {}, draftMonths = {}, skipMonths = {};
  for (const d of drafts) {
    const st = String(d.status || ''), ws = d.worksite_name ? (aliasMap[d.worksite_name] || d.worksite_name) : null;
    if (!ws) continue;
    if (/^\d{4}-\d{2}$/.test(String(d.work_month || '')) && d.work_month < tilM) {
      if (st === 'void' || st === 'skipped') (skipMonths[ws] = skipMonths[ws] || new Set()).add(d.work_month);
      else (draftMonths[ws] = draftMonths[ws] || new Set()).add(d.work_month);
    }
    const h = ORUKKAD.hluturArs(d, ar).timar;
    if (!(h > 0)) continue;
    if (st === 'invoiced') invoiced[ws] = (invoiced[ws] || 0) + h;
    else if (st === 'draft' || st === 'overdue' || st === 'sent') drafted[ws] = (drafted[ws] || 0) + h;
  }
  const draftMonthsOut = {}; for (const ws of Object.keys(draftMonths)) draftMonthsOut[ws] = [...draftMonths[ws]];
  const skipMonthsOut = {}; for (const ws of Object.keys(skipMonths)) skipMonthsOut[ws] = [...skipMonths[ws]];
  // Þekktir rukkanlegir verkstaðir (verðskrá + kort) — svo innri verk (Brunahólf almennt, Slökkvitæki ehf) detti úr samanburði.
  const knownWs = [...new Set([...pg.map((p) => p.worksite_name), ...map.map((m) => m.worksite_name)].filter(Boolean).flatMap((w) => [w, aliasMap[w] || w]))];
  const rateByWs = {}; for (const p of pg) if (p.worksite_name && Number(p.dagvinna_rate) > 0) { rateByWs[p.worksite_name] = Number(p.dagvinna_rate); const c = aliasMap[p.worksite_name]; if (c && !rateByWs[c]) rateByWs[c] = Number(p.dagvinna_rate); }
  // 09.12.2026 (Agnar: „Fjallaböðin var sendur reikningur í júní"): sendir Payday-reikningar paraðir við verkstað, svo mánuður sem
  // drögin segja óunninn en var RUKKAÐUR á Payday-reikningi (337 júní-Fjallaböðin, 367 Stangarhyl) birtist sem „rukkað síðar á X".
  // Röð: worksite_match → drög með payday_invoice_id = reikningur → drög með sömu upphæð (±0,5 %, sama kt ef þekkt) → kúnni með einn verkstað.
  const invoicesByWs = kortleggjaReikninga(invs, allDrafts, pg, map, aliasMap).byWs;
  return json(200, { ar, aliasMap, invoiced, drafted, draftMonths: draftMonthsOut, skipMonths: skipMonthsOut, invoicesByWs, knownWs, rateByWs, generated_at: new Date().toISOString() });
}

// Payday-reikningur → verkstaður (09–10.12.2026). Röð: worksite_match → drög með payday_invoice_id = reikningur → drög með sömu
// upphæð (±0,5 %, sama kt ef þekkt) → kúnni sem á aðeins einn verkstað. Skilar { byWs: {verkstaður: [reikn.]}, opadir: [reikn.] }.
function kortleggjaReikninga(invs, allDrafts, pg, map, aliasMap = {}) {
  const dg = (s) => String(s || '').replace(/\D/g, '');
  const canon = (n) => { const t = String(n || '').trim(); return t ? (aliasMap[t] || t) : null; };
  const known = new Set([...pg.map((p) => canon(p.worksite_name)), ...map.map((m) => canon(m.worksite_name))].filter(Boolean));
  const custWs = new Map(), nameWs = new Map();
  for (const r of [...pg.map((p) => [p.kennitala, p.customer_name, p.worksite_name]), ...map.map((m) => [m.kt_greidanda, m.customer_name, m.worksite_name])]) {
    if (!r[2]) continue;
    const cw = canon(r[2]);
    if (dg(r[0])) (custWs.get(dg(r[0])) || custWs.set(dg(r[0]), new Set()).get(dg(r[0]))).add(cw);
    const nk = String(r[1] || '').trim().toLowerCase(); if (nk) (nameWs.get(nk) || nameWs.set(nk, new Set()).get(nk)).add(cw);
  }
  const usedD = new Set(), byWs = {}, opadir = [];
  for (const v of invs) {
    const upph = Math.round(Number(v.upphaed_total) || 0); if (!(upph > 0)) continue;
    const kt = dg(v.kt_greidanda);
    // worksite_match ræður aðeins ef það er skráður verkstaður (eftir alias); annars frjáls texti → reyna drög fyrst (10.12, Lífland 288).
    const wm = canon(v.worksite_match);
    let ws = wm && known.has(wm) ? wm : null, via = ws ? 'verkstaður' : null;
    if (!ws) { const d = allDrafts.find((x) => !usedD.has(x) && x.payday_invoice_id != null && Number(x.payday_invoice_id) === Number(v.id)); if (d) { usedD.add(d); ws = canon(d.worksite_name); via = 'drög'; } }
    if (!ws) { const d = allDrafts.find((x) => !usedD.has(x) && Math.abs(Math.round(Number(x.total_m_vsk) || 0) - upph) <= Math.max(2, upph * 0.005) && (!kt || !dg(x.kennitala) || dg(x.kennitala) === kt)); if (d) { usedD.add(d); ws = canon(d.worksite_name); via = 'upphæð'; } }
    if (!ws) { const s1 = (kt && custWs.get(kt)) || nameWs.get(String(v.customer_name || '').trim().toLowerCase()); if (s1 && s1.size === 1) { ws = [...s1][0]; via = 'kúnni'; } }
    if (!ws && wm) { ws = wm; via = 'verkstaður?'; }
    const row = { id: v.id, nr: String(v.tilvisun || '').replace(/\.0+$/, ''), dags: v.utgafudagur, gjalddagi: v.gjalddagi || null, upphaed: upph, kt,
      kunni: v.customer_name || null, greitt: v.status === 'PAID', payday_greitt: v.greidsla_date || null, via };
    if (!ws) { opadir.push(row); continue; }
    (byWs[ws] = byWs[ws] || []).push(row);
  }
  for (const w of Object.keys(byWs)) byWs[w].sort((a, b) => String(a.dags).localeCompare(String(b.dags)));
  return { byWs, opadir, notadirDrog: usedD };
}

// 10.12.2026 (Agnar: „heildar Tímavera master yfirlit, að ég geti flett á milli verka, séð heild, hvað er sent fyrir").
// Öll verk ársins: Tímaveru-tímar (timavera_entries, project_aliases) per mánuð og starfsmann, taxti og virði, greiðandi,
// drög per mánuð, og sendir Payday-reikningar (kortleggjaReikninga) með greiðslustöðu úr Payday OG bankanum (bok_bankafaerslur).
// Aðeins lestur. Föst verk (Landspítali, veikindi, Heklureitur, Dalvegur) merkt 'fastur', verk utan verðskrár/korts 'innra'.
async function timaveraMaster(ar) {
  const fra = ar + '-01-01', til = (ar + 1) + '-01-01';
  const [tv, aliases, pg, map, drafts, invs, bank] = await Promise.all([
    sbAll(`timavera_entries?select=date,hours,employee,project&date=gte.${fra}&date=lt.${til}&order=id.asc`),
    sb('project_aliases?select=canonical_name,alias'),
    sb('pricing_guide?select=worksite_name,dagvinna_rate,customer_name,kennitala'),
    sbAll('customer_worksite_map?select=worksite_name,customer_name,kt_greidanda'),
    sbAll('invoice_drafts?select=worksite_name,work_month,status,total_m_vsk,hours_dagvinna,hours_eftirvinna,payday_invoice_id,kennitala,customer_name,merged_into'),
    sbAll(`invoices?select=id,tilvisun,customer_name,kt_greidanda,upphaed_total,status,utgafudagur,gjalddagi,greidsla_date,worksite_match&source=eq.payday&status=in.(PAID,SENT)&utgafudagur=gte.${fra}&utgafudagur=lt.${til}`),
    sbAll(`bok_bankafaerslur?select=id,bokunardagur,upphaed,motadili_kt&felag=eq.brunaholf&upphaed=gt.0&bokunardagur=gte.${fra}`).catch(() => []),
  ]);
  const aliasMap = {}; for (const a of aliases) if (a && a.alias) aliasMap[a.alias] = a.canonical_name;
  const canon = (n) => { const t = String(n || '').trim(); return t ? (aliasMap[t] || t) : null; };
  const known = new Set([...pg.map((p) => canon(p.worksite_name)), ...map.map((m) => canon(m.worksite_name))].filter(Boolean));
  const rate = {}, kunni = {};
  for (const p of pg) { const c = canon(p.worksite_name); if (!c) continue; if (Number(p.dagvinna_rate) > 0 && !rate[c]) rate[c] = Number(p.dagvinna_rate); if (p.customer_name && !kunni[c]) kunni[c] = p.customer_name; }
  for (const m of map) { const c = canon(m.worksite_name); if (c && m.customer_name && !kunni[c]) kunni[c] = m.customer_name; }
  const r1 = (n) => Math.round(n * 10) / 10;
  // Bankinn: greiðsla per reikningur (kt + upphæð ±0,2 %, eftir útgáfudag − 3 d.)
  const bankUsed = new Set();
  const { byWs, opadir, notadirDrog } = kortleggjaReikninga(invs, drafts, pg, map, aliasMap);
  // 16.12.2026 (Agnar: „sjá heildar tíma á nýjustu verkin og hvað við höfum rukkað marga tíma"): drög sem K.sjalfvirkTenging tengir við sendan reikning
  // (líka ENDURGERÐAN reikning: ógiltur + kredit + nýr með breyttri upphæð, sbr. Tindasel 396) teljast á reikningi — annars sýndi taflan þá tíma órukkaða.
  const allirReikn = await sbAll('invoices?select=id,source,customer_name,kt_greidanda,upphaed_total,hofudstoll,status,utgafudagur,gjalddagi,tilvisun&source=eq.payday').catch(() => []);
  const tengdarLykl = new Set(flokkunarGrunnur({ pg, inv: allirReikn, drafts, map, meta: [] }).tenging.keys());
  const merkjaBanka = (r) => {
    if (!r.kt) return;
    const b = bank.find((x) => !bankUsed.has(x.id) && String(x.motadili_kt || '').replace(/\D/g, '') === r.kt && Math.abs(Number(x.upphaed) - r.upphaed) <= Math.max(2, r.upphaed * 0.002) && String(x.bokunardagur) >= String(r.dags || ''));
    if (b) { bankUsed.add(b.id); r.banki = String(b.bokunardagur).slice(0, 10); r.greitt = true; }
  };
  for (const w of Object.keys(byWs)) byWs[w].forEach(merkjaBanka);
  opadir.forEach(merkjaBanka);
  // 18.12.2026: handvirkar merkingar Kröfu yfirlits (greitt / falið) — sjá K.beitaHandvirkum. Bregðist lesturinn gildir áður reiknuð staða.
  const metaRodir = await sbAll('krofur_yfirlit_meta?select=inv_key,hidden,paid,paid_at,done').catch(() => []);
  const metaBy = new Map(metaRodir.map((m) => [m.inv_key, m]));
  for (const w of Object.keys(byWs)) K.beitaHandvirkum(byWs[w], metaBy);
  K.beitaHandvirkum(opadir, metaBy);
  // Tímavera per verkstaður
  const V = {};
  const verk = (ws) => (V[ws] = V[ws] || { verk: ws, klst: 0, faerslur: 0, manudir: {}, starfsmenn: {} });
  for (const e of tv) {
    const h = Number(e.hours) || 0; if (!(h > 0)) continue;
    const ws = aliasMap[e.project] || e.project || '(ekkert verk)';
    const o = verk(ws), m = String(e.date || '').slice(0, 7), emp = e.employee || '—';
    o.klst += h; o.faerslur++; o.manudir[m] = (o.manudir[m] || 0) + h; o.starfsmenn[emp] = (o.starfsmenn[emp] || 0) + h;
  }
  // Drög ársins per verkstaður/mánuð. payday_nr (18.12.2026): reikningsnúmer Payday-reikningsins sem drögin eru tengd (payday_invoice_id) —
  // aðeins til birtingar í Tímagreiningu („á reikningi R-369"); breytir hvorki a_reikningi né ósendum drögum.
  // Ógiltir/kreditaðir/óútgefnir Payday-reikningar gefa ekkert númer (drögin teljast þá ekki „á reikningi" í birtingunni).
  const nrById = new Map(allirReikn.filter((x) => !/^(CANCELLED|CREDIT|DRAFT)$/i.test(String(x.status || ''))).map((x) => [Number(x.id), String(x.tilvisun || '').replace(/\.0+$/, '')]));
  const drogBy = {};
  for (const d of drafts) {
    if (!d.worksite_name || !String(d.work_month || '').startsWith(String(ar))) continue;
    const c = canon(d.worksite_name);
    (drogBy[c] = drogBy[c] || []).push({ manudur: d.work_month, stada: d.status, upphaed: Math.round(Number(d.total_m_vsk) || 0),
      klst: r1((Number(d.hours_dagvinna) || 0) + (Number(d.hours_eftirvinna) || 0)), sameinad: !!d.merged_into, a_reikningi: notadirDrog.has(d) || tengdarLykl.has(K.draftKey(d)),
      payday_nr: d.payday_invoice_id != null ? (nrById.get(Number(d.payday_invoice_id)) || null) : null,
      ws: d.worksite_name });   // heiti draganna sjálfra — Gerð reikninga opnar efnislistann eftir nákvæmu heiti (Stórhöfða29 ≠ Stórhöfði 29)
  }
  for (const ws of [...Object.keys(byWs), ...Object.keys(drogBy)]) verk(ws);
  const listi = Object.values(V).map((o) => {
    const ws = o.verk, rt = rate[ws] || TF.SJALFGEFINN_TAXTI, inv = byWs[ws] || [], dr = (drogBy[ws] || []).sort((a, b) => String(a.manudur).localeCompare(String(b.manudur)));
    // Ósend drög = drög sem eru hvorki pöruð við reikning né frá mánuði sem síðari reikningur á verkið nær yfir (Stangarhyl júl+ágú = 367).
    const sidastaReikn = inv.reduce((m, x) => (String(x.dags || '').slice(0, 7) > m ? String(x.dags).slice(0, 7) : m), '');
    const ose = dr.filter((x) => !['invoiced', 'void', 'skipped', 'merged'].includes(String(x.stada)) && !x.sameinad && !x.a_reikningi && x.upphaed > 1 && (!sidastaReikn || String(x.manudur) > sidastaReikn));
    for (const x of dr) x.osent = ose.includes(x);
    // Flokkun: js/tima-flokkar.js. Verk utan verðskrár teljast tímavinna á sjálfgefnum taxta (Agnar 13.12.2026).
    const flokkur = TF.flokka(ws, { known, aliasMap });
    const tegund = TF.eldriTegund(flokkur);
    return {
      verk: ws, tegund, flokkur, kunni: kunni[ws] || null, taxti: rt, utan_verdskrar: flokkur === 'utan_verdskrar',
      klst: r1(o.klst), faerslur: o.faerslur, virdi: Math.round(o.klst * rt),
      manudir: Object.entries(o.manudir).sort().map(([m, h]) => ({ manudur: m, klst: r1(h) })),
      starfsmenn: Object.entries(o.starfsmenn).map(([n, h]) => ({ nafn: n, klst: r1(h) })).sort((a, b) => b.klst - a.klst),
      drog: dr, osent_drog: ose.reduce((a, x) => a + x.upphaed, 0),
      reikningar: inv, reikningsfaert: inv.reduce((a, x) => a + x.upphaed, 0),
      greitt: inv.filter((x) => x.greitt).reduce((a, x) => a + x.upphaed, 0),
      ogreitt: inv.filter((x) => !x.greitt && !x.falid).reduce((a, x) => a + x.upphaed, 0),
      ogreitt_falid: inv.filter((x) => !x.greitt && x.falid).reduce((a, x) => a + x.upphaed, 0),   // falið/„Krafa send“ í Kröfu yfirliti — ekki í ógreitt
    };
  }).sort((a, b) => b.klst - a.klst || b.reikningsfaert - a.reikningsfaert);
  const sum = (f, flt) => listi.filter(flt || (() => true)).reduce((a, x) => a + (f(x) || 0), 0);
  return json(200, {
    ar, verk: listi, opadir,
    heild: {
      klst: r1(sum((x) => x.klst)), klst_timavinna: r1(sum((x) => x.klst, (x) => x.tegund === 'timavinna')),
      virdi_timavinna: sum((x) => x.virdi, (x) => x.tegund === 'timavinna'),
      reikningsfaert: sum((x) => x.reikningsfaert) + opadir.reduce((a, x) => a + x.upphaed, 0),
      greitt: sum((x) => x.greitt) + opadir.filter((x) => x.greitt).reduce((a, x) => a + x.upphaed, 0),
      ogreitt: sum((x) => x.ogreitt) + opadir.filter((x) => !x.greitt && !x.falid).reduce((a, x) => a + x.upphaed, 0),
      ogreitt_falid: sum((x) => x.ogreitt_falid) + opadir.filter((x) => !x.greitt && x.falid).reduce((a, x) => a + x.upphaed, 0),
      osent_drog: sum((x) => x.osent_drog), verk_n: listi.length, opadir_n: opadir.length,
      klst_flokkar: TF.ROD.reduce((o, k) => { o[k] = r1(sum((x) => x.klst, (x) => x.flokkur === k)); return o; }, {}),
      banki_til: bank.length ? String(bank.reduce((m, b) => (String(b.bokunardagur) > m ? String(b.bokunardagur) : m), '')).slice(0, 10) : null,
    },
    generated_at: new Date().toISOString(),
  });
}

// 17.12.2026 (Agnar: „analyser úr hráu Tímaveru-innsoginu fyrir allt 2026, sjá hvort eitthvað sé órukkað“ + „sjá ganginn hjá Brunahólfi“):
// ?timavera_orukkad=1&ar=2026 — HRÁ Tímavera (timavera_hratt, ekki stóra taflan) per verk og mánuð borin saman við drög og reikninga.
// Aðeins lestur. Reiknireglan er í _timavera-orukkad.js (hrein föll, prófuð); hér er aðeins gagnaöflun. Sama aðgangsstig og timavera_master
// (opið): síðan er innfelld í Öpp-skelinni (annað lén) þar sem hub_user-kakan fylgir ekki.
// `gogn`: { master, nuna } sem kallandi hefur þegar sótt (lifandiListi) — svo sömu töflur séu ekki lesnar tvisvar.
async function timaveraOrukkad(ar, gogn = {}) {
  const fra = ar + '-01-01', til = (ar + 1) + '-01-01';
  const [raw, aliases, pg, map, drafts, invs, allirReikn, master, nuna] = await Promise.all([
    sbAll(`timavera_hratt?select=dagur,verk,klst,ut,horfin,sidast_sed&dagur=gte.${fra}&dagur=lt.${til}&order=id`),
    sb('project_aliases?select=canonical_name,alias'),
    sb('pricing_guide?select=worksite_name,dagvinna_rate,customer_name,kennitala'),
    sbAll('customer_worksite_map?select=worksite_name,customer_name,kt_greidanda'),
    sbAll('invoice_drafts?select=id,worksite_name,work_month,status,hours_dagvinna,hours_eftirvinna,total_m_vsk,net_an_vsk,fixed_total,payday_invoice_id,kennitala,customer_name,merged_into,merged_from,notes,materials_total,akstur_gjald,smahlutagjald,stadfesting&order=id'),
    // Reikningar til loka NÆSTA árs: desember rukkaður í janúar. ORUKKAD.reikningarArsins skilar aðeins þeim (og þeim hluta) sem á þetta ár.
    sbAll(`invoices?select=id,tilvisun,customer_name,kt_greidanda,upphaed_total,status,utgafudagur,gjalddagi,greidsla_date,worksite_match&source=eq.payday&status=in.(PAID,SENT)&utgafudagur=gte.${fra}&utgafudagur=lt.${ar + 2}-01-01`),
    sbAll('invoices?select=id,source,customer_name,kt_greidanda,upphaed_total,hofudstoll,status,utgafudagur,gjalddagi,tilvisun&source=eq.payday').catch(() => []),
    // Peningahliðin (reikningsfært/greitt/ógreitt úr Payday + banka) kemur úr Master-yfirlitinu; bregðist það er hún null — ekki giskað.
    gogn.master || timaveraMaster(ar).then((r) => JSON.parse(r.body)).catch(() => null),
    gogn.nuna || utistandandiNu().catch(() => null),   // ógreitt óháð ári, sama tala og Skuldunautar; null = ómælt
  ]);
  const aliasMap = {}; for (const a of aliases) if (a && a.alias) aliasMap[a.alias] = a.canonical_name;
  const canon = (n) => { const t = String(n || '').trim(); return t ? (aliasMap[t] || t) : null; };
  const known = new Set([...pg.map((p) => canon(p.worksite_name)), ...map.map((m) => canon(m.worksite_name))].filter(Boolean));
  const rate = {}, kunni = {};
  for (const p of pg) { const c = canon(p.worksite_name); if (!c) continue; if (Number(p.dagvinna_rate) > 0 && !rate[c]) rate[c] = Number(p.dagvinna_rate); if (p.customer_name && !kunni[c]) kunni[c] = p.customer_name; }
  for (const m of map) { const c = canon(m.worksite_name); if (c && m.customer_name && !kunni[c]) kunni[c] = m.customer_name; }
  const { byWs: byWsAllt, notadirDrog } = kortleggjaReikninga(invs, drafts, pg, map, aliasMap);
  const tenging = flokkunarGrunnur({ pg, inv: allirReikn, drafts, map, meta: [] }).tenging;
  const dragFyrir = new Map();   // id reiknings → drögin sem hann varð til úr
  const tengja = (id, d) => (dragFyrir.get(String(id)) || dragFyrir.set(String(id), []).get(String(id))).push(d);
  for (const d of drafts) { if (d.payday_invoice_id != null) tengja(d.payday_invoice_id, d); else { const r = tenging.get(K.draftKey(d)); if (r) tengja(r.id, d); } }
  for (const [id, d] of K.reikningsfaerdDrog({ drafts, invoices: allirReikn, resolvePayer: K.greidendur({ cwmap: map, pguide: pg, invoices: allirReikn }), fratekin: new Set(dragFyrir.keys()) })) tengja(id, d);
  const byWs = ORUKKAD.reikningarArsins(byWsAllt, ar, dragFyrir);
  // Greiðslustaða per reikning með banka-pörun Master-yfirlitsins (Payday segir SENT þótt bankinn hafi fengið greiðsluna).
  if (master && Array.isArray(master.verk)) {
    const g = new Map(); for (const v of master.verk) for (const x of v.reikningar || []) g.set(x.id, !!x.greitt);
    for (const ws of Object.keys(byWs)) for (const x of byWs[ws]) if (g.has(x.id)) x.greitt = g.get(x.id);
  }
  const tengdarLykl = new Set(tenging.keys());
  const nu = new Date();
  const nuManudur = nu.getFullYear() === ar ? ar + '-' + String(nu.getMonth() + 1).padStart(2, '0') : null;
  const res = ORUKKAD.greina({ ar, nuManudur, rawRows: raw, aliasMap, known, rate, kunni, drafts, byWs, notadirDrog, tengdarLykl });
  res.peningar = master && master.heild ? {
    reikningsfaert: master.heild.reikningsfaert, greitt: master.heild.greitt, ogreitt: master.heild.ogreitt,
    osent_drog: master.heild.osent_drog, banki_til: master.heild.banki_til || null,
    ogreitt_alls: nuna ? Math.round(nuna.U.kr) : null, ogreitt_alls_n: nuna ? nuna.U.n : null,   // öll ár
  } : null;
  res.generated_at = nu.toISOString();
  return json(200, res);
}

// EIN heimild um hvað er ógreitt (24.12.2026): sömu lestrar og sama regla og Skuldunautar (/api/debtors → K.utistandandi), öll ár, m. vsk.
async function utistandandiNu() {
  const [inv, meta, bok, bank] = await Promise.all([
    sbAll('invoices?select=id,tilvisun,kt_greidanda,customer_name,utgafudagur,gjalddagi,eindagi,hofudstoll,upphaed_total,status,greidsla_date,source,worksite_match&order=id.asc'),
    sbAll('krofur_yfirlit_meta?select=inv_key,paid,hidden&or=(paid.is.true,hidden.is.true)'),
    sbAll('bok_bankafaerslur?select=id,bokunardagur,motadili,motadili_kt,skyring,skyring_greidslu,tilvisunarnr,upphaed&felag=eq.brunaholf&upphaed=gt.0&order=id.asc'),
    sbAll('bank_transactions?select=kt_counterparty,amount,trans_date,text,description&amount=gt.0&order=id.asc'),
  ]);
  return { inv, meta, U: K.utistandandi({ invoices: inv, uppgert: new Set(meta.map((m) => String(m.inv_key))), bok, bank }) };
}

// ?lifandi=1&ar= — lifandi gögnin undir verkkaupar.html (24.12.2026). Síðan bar fastan lista frá 19.07.2026 og sagði 12,8 m.kr. útistandandi.
// Skilar reikningum per greiðanda (útgefnir á árinu + ALLT ógreitt óháð ári) og klst per verk. Aðeins lestur; handskráð gögn síðunnar
// (verkkaupi_crm, verkkaupi_manad) les hún sjálf og leggur ofan á.
//   reikningar[].stada: ogreitt (telst í Skuldunautum) · greitt (Payday) · banki (greiðsla fannst í banka) · merkt (✓ Greitt handvirkt) · falid
async function lifandiListi(ar) {
  const masterP = timaveraMaster(ar).then((r) => JSON.parse(r.body)), nunaP = utistandandiNu();
  const [master, nuna, gang, pg, map] = await Promise.all([
    masterP, nunaP, timaveraOrukkad(ar, { master: masterP, nuna: nunaP }).then((r) => JSON.parse(r.body)),
    sb('pricing_guide?select=worksite_name,customer_name,kennitala'),
    sbAll('customer_worksite_map?select=worksite_name,customer_name,kt_greidanda'),
  ]);
  const { inv, meta, U } = nuna;
  const merkt = new Set(meta.filter((m) => m.paid).map((m) => String(m.inv_key))), ogreitt = new Set(U.ogreitt.map((r) => r.id));
  const byKt = new Map(), ktNafns = new Map();
  for (const r of inv) {
    const kt = normKt(r.kt_greidanda), nafn = String(r.customer_name || '').trim(), st = U.stada.get(r.id), lykill = K.invKey(r);
    if (kt && nafn) ktNafns.set(nafnL(nafn), kt);
    const upph = K.medVsk(r);
    if (!(upph > 0) || U.tvifarar.has(lykill) || (st && st.tegund === 'credited')) continue;
    if (K.erOgildStada(r.status) || K.erKreditStada(r.status) || K.erDragaStada(r.status)) continue;
    const iAr = String(r.utgafudagur || r.gjalddagi || '').startsWith(ar + '-');
    if (!iAr && !ogreitt.has(r.id)) continue;
    const stada = ogreitt.has(r.id) ? 'ogreitt' : K.erGreiddStada(r.status) ? 'greitt' : st && st.tegund === 'bank' ? 'banki' : merkt.has(lykill) ? 'merkt' : 'falid';
    const id = kt || 'NAFN-' + nafnL(nafn);
    const g = byKt.get(id) || { kt: kt || null, nafn, reikningar: [] };
    if (nafn) g.nafn = nafn;
    g.reikningar.push({ inv_key: lykill, tilvisun: String(r.tilvisun || r.id).replace(/\.0+$/, ''), utgafudagur: r.utgafudagur || null, gjalddagi: r.gjalddagi || null, eindagi: r.eindagi || null,
      upphaed: Math.round(upph), stada, annad_ar: !iAr });
    byKt.set(id, g);
  }
  const greidendur = [...byKt.values()];
  for (const g of greidendur) g.reikningar.sort((a, b) => String(b.gjalddagi || '').localeCompare(String(a.gjalddagi || '')));
  // Klst per verk: heildin úr Tímavera-töflunni (öll verk með greiðanda), „eftir“ = klst sem eru ekki á reikningi samkvæmt Ganginum.
  const ktVerks = {}, samheiti = {};
  for (const a of await sb('project_aliases?select=canonical_name,alias').catch(() => [])) if (a && a.alias) (samheiti[a.canonical_name] = samheiti[a.canonical_name] || []).push(a.alias);
  for (const x of map) { const k = normKt(x.kt_greidanda); if (k && !ktVerks[x.worksite_name]) ktVerks[x.worksite_name] = k; }
  for (const x of pg) { const k = normKt(x.kennitala); if (k) ktVerks[x.worksite_name] = k; }
  const gangur = new Map((gang.verk || []).map((v) => [v.verk, v]));
  const verk = (master.verk || []).filter((v) => v.klst > 0 && ['timavinna', 'utan_verdskrar', 'fastur'].includes(v.flokkur)).map((v) => {
    const heiti = [v.verk, ...(samheiti[v.verk] || [])], g = gangur.get(v.verk), rk = (v.reikningar || []).map((x) => normKt(x.kt)).filter(Boolean);
    const kt = heiti.map((h) => ktVerks[h]).find(Boolean) || rk[rk.length - 1] || ktNafns.get(nafnL(v.kunni)) || null;
    const manudir = v.manudir.map((m) => {
      const c = g && g.manudir[m.manudur], eftir = c ? Math.round((c.drog + c.orukkad + c.igangi) * 10) / 10 : 0;
      return { m: Number(m.manudur.slice(5, 7)), klst: m.klst, eftir, eftir_kr: Math.round(eftir * (v.taxti || 0)) };
    });
    return { verk: v.verk, samheiti: heiti.slice(1), kt, kunni: v.kunni || null, flokkur: v.flokkur, klst: v.klst, manudir };
  });
  return json(200, { ar, greidendur, verk, ogreitt: { n: U.n, kr: Math.round(U.kr) }, generated_at: new Date().toISOString() });
}

// 16.12.2026: greiðendur sem eru aðeins Slökkvitækis (afritaðir staðir í kortinu, enginn Brunahólfs-slóð) — sjá _vk-nytt.js.
// Bregðist lesturinn á fyrirtaeki er enginn falinn (aldrei fela á ágiskun).
async function slokkvitaekiUt(gogn) {
  const kand = N.anBrunaholfsSlodar(gogn);
  const kts = [...new Set([...kand.values()].flatMap((s) => [...s]))].map(normKt).filter(Boolean);
  if (!kts.length) return new Set();
  const fy = await sb('fyrirtaeki?select=kennitala&deleted_at=is.null&er_i_thjonustu=is.true&kennitala=in.(' + kts.join(',') + ')&limit=1000').catch(() => null);
  return fy ? N.slokkvitaekiGreidendur(kand, fy.map((f) => f.kennitala)) : new Set();
}
const nafnL = (s) => String(s || '').trim().toLowerCase();
const ALIAS = (rows) => { const m = {}; for (const a of rows || []) if (a && a.alias) m[a.alias] = a.canonical_name; return m; };

async function list(innskradur) {
  const idag = new Date().toISOString().slice(0, 10);
  const [pg, info, inv, drafts, map, meta, timar, aliasRows] = await Promise.all([
    sb('pricing_guide?select=worksite_name,customer_name,kennitala'),
    sb('customer_info?select=customer_name,kennitala,contact_email,last_payment_at'),
    sbAll('invoices?select=id,source,customer_name,kt_greidanda,upphaed_total,hofudstoll,status,utgafudagur,gjalddagi,eindagi,greidsla_date,worksite_match,tilvisun'),
    sbAll('invoice_drafts?select=worksite_name,customer_name,kennitala,total_m_vsk,status,merged_into,merged_from,work_month,payday_invoice_id,notes'),
    sbAll('customer_worksite_map?select=customer_name,worksite_name,kt_greidanda,confidence,tilvisun,retention_pct'),
    sbAll('krofur_yfirlit_meta?select=inv_key,hidden,paid,done,sent,note,sent_at,wf_state'),
    // Virkni = líka unnir tímar (180 d.), ekki aðeins reikningar og drög (16.12.2026)
    sbAll('timavera_entries?select=date,project&date=gte.' + N.dagaFra(idag, 180) + '&order=date.desc,id.asc').catch(() => []),
    sb('project_aliases?select=canonical_name,alias').catch(() => []),
  ]);
  const { metaBy, tenging, tvitekin } = flokkunarGrunnur({ pg, inv, drafts, map, meta });
  const aliasMap = ALIAS(aliasRows);
  const canon = (p) => aliasMap[p] || p;
  const slokkvi = await slokkvitaekiUt({ pg, info, map, inv, drafts, unnin: timar.map((t) => canon(t.project)) });
  const bhMap = slokkvi.size ? map.filter((m) => !slokkvi.has(nafnL(m.customer_name))) : map;
  // verkstaður → greiðandi (verðskrá ræður, kortið fyllir í eyður)
  const wsOwner = {};
  for (const m of bhMap) if (m.worksite_name && m.customer_name) wsOwner[m.worksite_name] = m.customer_name;
  for (const p of pg) if (p.worksite_name && p.customer_name) wsOwner[p.worksite_name] = p.customer_name;

  const acc = {};
  // krofur_n: sendar kröfur (án tvífara) — viðmótið getur sýnt greiðendur sem eru aðeins í Payday (03.11.2026)
  // 16.11.2026 (Agnar: „Sorter á Greiðendur, nýjustu, tekjuhæstu, nýjasta virknin, með ógreitt"): tekjur_alls (sent og
  // ekki kreditfært), sidasta_virkni / fyrsta_virkni (reikningar + ósend drög). `sidustu_samskipti` var aldrei fyllt — fjarlægt.
  const get = (name) => (acc[name] = acc[name] || { name, kt: null, worksites: 0, osent: 0, ogreitt: 0, i_bokun: 0, gjaldfallid: 0, greitt_ar: 0, tekjur_alls: 0, sidasta_krafa: null, sidasta_virkni: null, fyrsta_virkni: null, skrad: false, stadir: 0, greining: false, krofur_n: 0 });
  const virkni = (a, d) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return; if (!a.sidasta_virkni || d > a.sidasta_virkni) a.sidasta_virkni = d; if (!a.fyrsta_virkni || d < a.fyrsta_virkni) a.fyrsta_virkni = d; };
  // skrad = greiðandinn er skráður viljandi (verðskrá eða customer_info) — ekki bara nefndur á reikningi; viðmótið sýnir aðeins þá
  const wsSet = {}; const addWs = (n, w) => { if (n && w) (wsSet[n] = wsSet[n] || new Set()).add(w); };
  for (const p of pg) if (p.customer_name) { const a = get(p.customer_name); a.worksites++; a.skrad = true; if (!a.kt && p.kennitala) a.kt = p.kennitala; addWs(p.customer_name, p.worksite_name); }
  // 16.11.2026: greiðandi sem Agnar skráði sjálfur með ✎ Greiðandi (confidence 'manual') er skráður viljandi — áður sást
  // hvorki Landspítali (Áland 6) né Istanbul Market (Grensásvegur 10) í listanum nema með Payday-rofanum, eða alls ekki.
  for (const m of bhMap) if (m.customer_name) { const a = get(m.customer_name); if (!a.kt && m.kt_greidanda) a.kt = m.kt_greidanda; addWs(m.customer_name, m.worksite_name); if (m.confidence === 'manual') a.skrad = true; }
  for (const i of info) if (i.customer_name) { const a = get(i.customer_name); if (i.kennitala) a.kt = i.kennitala; a.skrad = true; }
  // 16.11.2026: nöfn verkstaðanna fylgja svo leitin í listanum finni greiðanda eftir verkstað („Grensásvegur" → Istanbul Market)
  for (const n of Object.keys(wsSet)) { acc[n].worksites = Math.max(acc[n].worksites, wsSet[n].size); acc[n].verkstadir = [...wsSet[n]].slice(0, 40); }

  // 03.11.2026: reikningur á kt skráðs greiðanda telst honum þótt nafnið á reikningnum sé annað (Payday „Tilraunastöð Háskóla Íslands í
  // meinafræði" ↔ verðskrá „… að Keldum") — annars stóð prófíllinn kröfulaus. Aðeins þegar kt á einn skráðan greiðanda.
  const ktSkrad = new Map();
  for (const a of Object.values(acc)) { const k = normKt(a.kt); if (a.skrad && k) ktSkrad.set(k, ktSkrad.has(k) ? null : a.name); }
  const tvi = K.tvifarar(inv);   // bankaspeglar Payday-reikninga („310.0") og handskráðar Tekjur-raðir — sjá _krofu-flokkun.js
  const ar = new Date().getFullYear();
  for (const v of dedupe(inv.filter((x) => !tvi.has(K.invKey(x))))) {
    if (!v.customer_name) continue;
    const alt = !(acc[v.customer_name] && acc[v.customer_name].skrad) && ktSkrad.get(normKt(v.kt_greidanda));
    const a = get(alt || v.customer_name);
    if (!a.kt && v.source === 'payday' && normKt(v.kt_greidanda)) a.kt = normKt(v.kt_greidanda);   // kt úr Payday þegar skráin þegir
    const mt = metaBy.get(K.invKey(v));
    const s = stada(v, mt);
    const upp = kr(v.upphaed_total);
    if (s === 'greitt' && String(v.greidsla_date || v.gjalddagi || '').slice(0, 4) === String(ar)) a.greitt_ar += upp;
    if (s === 'ogreitt' && upp > 0 && K.iSummu(mt)) { a.ogreitt += upp; const ein = String(v.eindagi || v.gjalddagi || '').slice(0, 10); if (ein && ein < idag) a.gjaldfallid += upp; }   // komið fram yfir eindaga (16.11.2026, samantektin efst)
    if (s === 'drog' && upp > 0 && K.iSummu(mt) && !tvitekin.has(K.invKey(v))) a.osent += upp;   // Payday-drög = ósent (þrep 2 í Kröfu yfirliti) — nema afrit af ógreiddum reikningi
    if (s !== 'drog' && v.gjalddagi && (!a.sidasta_krafa || v.gjalddagi > a.sidasta_krafa)) a.sidasta_krafa = v.gjalddagi;
    if (s !== 'drog' && s !== 'kredit') a.krofur_n++;
    if ((s === 'greitt' || s === 'ogreitt') && upp > 0) a.tekjur_alls += upp;
    if (s !== 'kredit') virkni(a, String(v.utgafudagur || v.gjalddagi || '').slice(0, 10));
  }
  for (const d of drafts) {
    const mt = metaBy.get(K.draftKey(d));
    if (!K.iSummu(mt) || (!K.erOsent(d, tenging, mt) && !K.erSentIBokun(d, tenging, mt))) continue;
    // 16.11.2026: drög án greiðanda (hvorki á drögunum né í korti/verðskrá) sáust HVERGI í Viðskiptavinum — Sidumuli 21
    // (1.470.729 kr), NESDEKK og Gullslètta 18 stóðu aðeins í Kröfu yfirliti, svo ósent var 1,9 m.kr. lægra hér. Þau birtast nú
    // undir heiti verkstaðarins, merkt `an_greidanda`, eins og Kröfu yfirlit sýnir þau.
    const eigandi = d.customer_name || wsOwner[d.worksite_name];
    const name = eigandi || d.worksite_name;
    if (!name) continue;
    const a = get(name);
    // Sent í bókun er ekki ósent — sama upphæð telur með ógreiddu þar til krafan parast (erSentIBokun er ósatt þegar pörun er til).
    if (K.erOsent(d, tenging, mt)) a.osent += kr(d.total_m_vsk);
    // 13.12.2026: i_bokun = sá hluti ógreidds sem er drög „Sent í bókun" án kröfu í Payday — Viðskiptavinir sýna hann sér, svo
    // „Ógreitt" þar stemmir við reikningana sjálfa (Uppgjör). `ogreitt` heldur sinni merkingu (sama og Kröfu yfirlit).
    else if (K.erSentIBokun(d, tenging, mt)) { a.ogreitt += kr(d.total_m_vsk); a.i_bokun += kr(d.total_m_vsk); }
    else continue;
    if (/^\d{4}-\d{2}$/.test(String(d.work_month || ''))) virkni(a, d.work_month + '-15');
    if (!eigandi) a.an_greidanda = true;
  }
  // 16.12.2026: unnir tímar eru líka virkni (verk í gangi án reiknings sat neðst). Breytir ekki fyrsta_virkni.
  for (const t of timar) {
    const ws = canon(t.project), nafn = wsOwner[ws] || wsOwner[t.project] || (acc[ws] && acc[ws].an_greidanda ? ws : null);
    const a = nafn && acc[nafn], d = String(t.date || '').slice(0, 10);
    if (a && d <= idag && (!a.sidasta_virkni || d > a.sidasta_virkni)) a.sidasta_virkni = d;
  }
  // „Athugasemd við útreikninga": 📝 á opnum útreikningi (Kröfu yfirlit eða drögin) — viðmótið raðar þeim fremst
  const opin = drafts.filter((d) => { const mt = metaBy.get(K.draftKey(d)); return K.iSummu(mt) && (K.erOsent(d, tenging, mt) || K.erSentIBokun(d, tenging, mt)); })
    .map((d) => Object.assign({}, d, { greidandi: d.customer_name || wsOwner[d.worksite_name] || d.worksite_name }));
  for (const [nafn, l] of N.utreikningsAthugasemdir({ opin, meta, allDrafts: drafts, wsOwner, idag })) {
    const a = acc[nafn];
    if (!a) continue;
    a.ath_n = l.length;
    if (innskradur) a.ath = l.slice(0, 3).map((x) => x.texti);
  }
  // 16.11.2026: greiðandi með ógreitt eða ósent er ALLTAF í listanum (Rafís: 2.589.597 kr ógreitt sást aðeins með rofanum).
  for (const a of Object.values(acc)) if (a.osent + a.ogreitt > 0) a.skrad = true;
  // Staðir í Slökkvitæki (fyrirtaeki á sömu kennitölu) og hvort Búnaðargreining er vistuð — fyrir merkin í listanum (aukaatriði)
  try {
    // 16.11.2026: allir með kennitölu fá staðamerki, ekki aðeins `skrad` (22 greiðendur stóðu merkislausir þótt prófíllinn sýndi staðina)
    const kts = [...new Set(Object.values(acc).map((a) => normKt(a.kt)).filter(Boolean))];
    if (kts.length) {
      const fy = await sb('fyrirtaeki?select=id,kennitala&deleted_at=is.null&kennitala=in.(' + kts.join(',') + ')&limit=1000');
      const ids = fy.map((f) => f.id);
      const bg = ids.length ? await sb('bunadargreining?select=company_id&fjarlaegt_at=is.null&company_id=in.(' + ids.join(',') + ')').catch(() => []) : [];
      const medGr = new Set(bg.map((g) => g.company_id));
      for (const a of Object.values(acc)) { const k = normKt(a.kt); if (!k) continue; const mine = fy.filter((f) => f.kennitala === k); a.stadir = mine.length; a.greining = mine.some((f) => medGr.has(f.id)); }
    }
  } catch (_) { /* merkin eru aukaatriði */ }
  const rows = Object.values(acc).sort((a, b) => (b.osent + b.ogreitt) - (a.osent + a.ogreitt) || a.name.localeCompare(b.name, 'is'));
  return json(200, { rows, slokkvitaeki_falid: slokkvi.size, generated_at: new Date().toISOString() });
}

// „Yfirlit" efst á Viðskiptavinum (16.11.2026): verk í gangi og ný verk úr Tímaveru, póstur sem tengist skráðum greiðendum,
// kröfur sendar / greiðslur mótteknar í Payday og beiðnir af verkstað. Reglurnar búa í _vk-nytt.js (prófaðar þar); hér er aðeins sótt.
async function nytt() {
  const idag = new Date().toISOString().slice(0, 10);
  const fra45 = N.dagaFra(idag, 45), fra14 = N.dagaFra(idag, 14), fra30 = N.dagaFra(idag, 30);
  const [pg, info, map, drafts, meta, timar, postur, payday, pv, faerslur, invAll] = await Promise.all([
    sb('pricing_guide?select=worksite_name,customer_name,kennitala'),
    sb('customer_info?select=customer_name,kennitala,contact_email,invoice_email'),
    sbAll('customer_worksite_map?select=customer_name,worksite_name,kt_greidanda,confidence,netfang'),
    sbAll('invoice_drafts?select=worksite_name,customer_name,kennitala,total_m_vsk,status,merged_into,work_month,payday_invoice_id'),
    sbAll('krofur_yfirlit_meta?select=inv_key,hidden,paid,done,sent,sent_at,wf_state'),
    sbAll('timavera_entries?select=date,hours,employee,project&date=gte.' + fra45 + '&order=date.desc,id.asc'),
    sbAll('email_digest?select=id,account,folder,sender_name,sender_email,to_addresses,subject,snippet,received_at&received_at=gte.' + fra14 + 'T00:00:00Z' + ekkiPersonulegt + '&order=received_at.desc,id.asc').catch(() => []),
    sb('invoices?select=id,source,tilvisun,customer_name,kt_greidanda,upphaed_total,status,utgafudagur,gjalddagi,greidsla_date&source=eq.payday&or=(utgafudagur.gte.' + fra14 + ',greidsla_date.gte.' + fra14 + ',gjalddagi.gte.' + fra14 + ')&limit=500').catch(() => []),
    sb('payday_vidskiptavinir?select=ssn,netfang&netfang=not.is.null&limit=2000').catch(() => []),
    sb('field_entries?select=id,kind,worksite_name,author,employee,item_label,note,status,category,created_at&kind=in.(beidni,verk)&created_at=gte.' + fra30 + 'T00:00:00Z&order=created_at.desc&limit=60').catch(() => []),
    sbAll('invoices?select=id,source,customer_name,kt_greidanda,upphaed_total,hofudstoll,status,utgafudagur,gjalddagi,greidsla_date,worksite_match,tilvisun'),
  ]);
  // 16.12.2026: staðir sem eru aðeins Slökkvitækis draga ekki póst inn í yfirlit Brunahólfs
  const slokkvi = await slokkvitaekiUt({ pg, info, map, inv: invAll, drafts, unnin: timar.map((t) => t.project) });
  const bhMap = slokkvi.size ? map.filter((m) => !slokkvi.has(nafnL(m.customer_name))) : map;
  const wsOwner = {};
  for (const m of bhMap) if (m.worksite_name && m.customer_name) wsOwner[m.worksite_name] = m.customer_name;
  for (const p of pg) if (p.worksite_name && p.customer_name) wsOwner[p.worksite_name] = p.customer_name;
  // kt → skráður greiðandi (aðeins þegar kt á einn) — Payday-nafn og skráð nafn eru ekki alltaf eins
  const ktNafn = new Map();
  const setKt = (kt, nafn) => { const k = normKt(kt); if (!k || !nafn) return; ktNafn.set(k, ktNafn.has(k) && ktNafn.get(k) !== nafn ? null : nafn); };
  for (const i of info) setKt(i.kennitala, i.customer_name);
  for (const p of pg) setKt(p.kennitala, p.customer_name);
  for (const m of bhMap) setKt(m.kt_greidanda, m.customer_name);
  const nafnFyrirKt = (kt) => ktNafn.get(normKt(kt)) || null;
  // netföng: customer_info, netfang á verkstað í kortinu og Payday-viðskiptavinur á sömu kennitölu
  const netfong = [];
  for (const i of info) netfong.push({ netfang: [i.contact_email, i.invoice_email].filter(Boolean).join(' '), nafn: i.customer_name });
  for (const m of bhMap) if (m.netfang) netfong.push({ netfang: m.netfang, nafn: m.customer_name });
  for (const p of pv) { const n = nafnFyrirKt(p.ssn); if (n) netfong.push({ netfang: p.netfang, nafn: n }); }
  // ósend drög per verkstað — sömu reglur og listinn
  const { metaBy, tenging } = flokkunarGrunnur({ pg, inv: invAll, drafts, map, meta });
  const osentVerk = {};
  for (const d of drafts) { const mt = metaBy.get(K.draftKey(d)); if (K.erOsent(d, tenging, mt) && K.iSummu(mt) && d.worksite_name) osentVerk[d.worksite_name] = (osentVerk[d.worksite_name] || 0) + kr(d.total_m_vsk); }
  // nýtt verk = engin Tímaveru-færsla FYRIR 45 daga gluggann (ein smáfyrirspurn per verk í glugganum)
  const verkIGlugga = [...new Set(timar.map((t) => String(t.project || '').trim()).filter((p) => p && !N.INNRA.test(p)))];
  const eldri = await Promise.all(verkIGlugga.map((p) => sb('timavera_entries?select=id&project=eq.' + encodeURIComponent(p) + '&date=lt.' + fra45 + '&limit=1').then((r) => (r.length ? p : null)).catch(() => p)));
  const reikningar = payday.map((v) => Object.assign({}, v, { flokkur: stada(v, metaBy.get(K.invKey(v))) })).filter((v) => v.flokkur === 'greitt' || v.flokkur === 'ogreitt');
  const ut = N.smida({ idag, timar, eldriVerk: eldri.filter(Boolean), wsOwner, verdskra: pg.map((p) => p.worksite_name).filter(Boolean), osentVerk,
    netfong, postur, reikningar, nafnFyrirKt, faerslur });
  ut.generated_at = new Date().toISOString();
  return json(200, ut);
}

async function detail(name, medPost) {
  const enc = encodeURIComponent(name);
  const [infoRows, pg, map, inv, drafts, allPg, allMap, allInv, meta] = await Promise.all([
    sb(`customer_info?customer_name=eq.${enc}&select=*`),
    sb(`pricing_guide?customer_name=eq.${enc}&select=*`),
    sb(`customer_worksite_map?customer_name=eq.${enc}&select=*`),
    sb(`invoices?customer_name=eq.${enc}&select=*&order=gjalddagi.desc.nullslast&limit=200`),
    sbAll('invoice_drafts?select=*&order=work_month.desc'),
    // Sjálfvirka tengingin (drög ↔ Payday) þarf ALLT mengið, ekki bara þennan greiðanda: Payday-röð sem er frátekin
    // af öðrum drögum má ekki tengjast hér, og greiðandi verkstaðar getur heitið annað en `name`.
    sb('pricing_guide?select=worksite_name,customer_name'),
    sbAll('customer_worksite_map?select=customer_name,worksite_name,kt_greidanda,confidence,tilvisun,retention_pct'),
    sbAll('invoices?select=id,source,customer_name,kt_greidanda,upphaed_total,hofudstoll,status,utgafudagur,gjalddagi,tilvisun'),
    sbAll('krofur_yfirlit_meta?select=inv_key,hidden,paid,done,sent,sent_at,wf_state'),
  ]);
  const { metaBy, tenging, tvitekin } = flokkunarGrunnur({ pg: allPg, inv: allInv, drafts, map: allMap, meta });
  const info = infoRows[0] || { customer_name: name };
  // 16.10.2026 — kennitala greiðandans í sömu röð og Efnislistinn: customer_info → verðskrá → kort → drög;
  // 03.11.2026: → Payday-reikningar á sama nafni (29 af 41 prófíl stóðu kt-lausir þótt Payday vissi hana — Hreyfingar óvirkar, staðir fundust ekki)
  const kt = info.kennitala || (pg.find((p) => p.kennitala) || {}).kennitala || (map.find((m) => m.kt_greidanda) || {}).kt_greidanda
    || (drafts.find((d) => d.customer_name === name && d.kennitala) || {}).kennitala
    || normKt((inv.find((v) => v.source === 'payday' && v.kt_greidanda) || {}).kt_greidanda) || null;
  const ktN = normKt(kt);
  // Reikningar á sömu kt undir öðru nafni (Payday „Tilraunastöð Háskóla Íslands í meinafræði" ↔ verðskrá „… að Keldum") eiga heima hér líka
  let payday = null;   // greiðendaskrá Payday (payday_vidskiptavinir, payday-pull.js) — prófíllinn sýnir hana sem „Í Payday"
  if (ktN) {
    const [aKt, pdv] = await Promise.all([
      sb(`invoices?kt_greidanda=in.(${ktN},${ktN.replace('-', '')})&select=*&order=gjalddagi.desc.nullslast&limit=200`).catch(() => []),
      sb(`payday_vidskiptavinir?ssn=eq.${ktN.replace('-', '')}&select=*`).catch(() => []),
    ]);
    payday = pdv[0] || null;
    const ids = new Set(inv.map((v) => v.id));
    for (const v of aKt) if (!ids.has(v.id)) inv.push(v);
    inv.sort((a, b) => String(b.gjalddagi || '').localeCompare(String(a.gjalddagi || '')));
  }
  const wsNames = [...new Set([...pg.map((p) => p.worksite_name), ...map.map((m) => m.worksite_name)].filter(Boolean))];
  // 16.11.2026: prófíll „án greiðanda" heitir eftir verkstaðnum — drög hans án greiðanda eiga heima hér (sjá list()).
  const anGreidanda = (d) => !d.customer_name && String(d.worksite_name || '').trim().toLowerCase() === name.toLowerCase();
  const sami = (d) => String(d.customer_name || '').trim().toLowerCase() === name.toLowerCase() || (ktN && normKt(d.kennitala) === ktN) || anGreidanda(d);
  const aDrogum = (d) => { const mt = metaBy.get(K.draftKey(d)); return K.iSummu(mt) && (sami(d) || wsNames.includes(d.worksite_name)); };
  const drogKort = (d) => ({ worksite_name: d.worksite_name, work_month: d.work_month, total_m_vsk: kr(d.total_m_vsk), hours: Number(d.hours_dagvinna) || 0,
      notes: String(d.notes || '').trim().slice(0, 300),       // 16.11.2026: athugasemd draganna fer í „Um verkið"
      // 16.11.2026: hvað vantar á drögin SJÁLF til að senda (tools/osent-upplysingar.cjs les þetta). Aðeins heiti reita, engin gildi.
      heimilisfang: String(d.heimilisfang || '').trim(), vantar: N.vantarADrog(d) });
  const drog = drafts.filter((d) => aDrogum(d) && K.erOsent(d, tenging, metaBy.get(K.draftKey(d)))).map(drogKort);
  const iBokun = drafts.filter((d) => aDrogum(d) && K.erSentIBokun(d, tenging, metaBy.get(K.draftKey(d)))).map(drogKort);

  // Samskipti: póstar sem nefna verkstaðina eða greiðandann (email_digest = brunaholf-pósthólfið)
  const orParts = [];
  const like = (s) => `*${String(s).replace(/[*,()]/g, ' ').trim()}*`;
  // 11.11.2026: ilike þekkir ekki broddstafi (Sidumuli ≠ Síðumúli): sérhljóðar og d/ð/þ verða „_" (einn stafur) — nákvæmt nóg með götunúmerinu.
  const brodd = (s) => `*${String(s).replace(/[*,()%]/g, ' ').trim().replace(/[aeiouyádðþéíóúýæöàäâèêëìîïòôùüû]/gi, '_').replace(/\s+/g, ' ')}*`;
  // 16.11.2026 (Agnar: „ég sé ekkert í þessari bölvaðri samskiptasögu" — úttekt: 17 greiðendur fylltu 40-pósta þakið af
  // póstum ANNARRA): (1) aðeins sértæk verkstaðarheiti eru leitarorð — með tölustaf, tveimur orðum eða ≥ 10 stafa — því
  // „Mosó" varð `M_s_` og „Fjörður" greip allan Hafnarfjörð; almenna heitið „Brunaþéttingar" er aldrei leitarorð.
  // (2) Gata + húsnúmer leitar á stofni götunnar svo beygingin skipti ekki máli („Grensásvegur 10" finnur „Grensásvegi 10").
  // (3) Fyrsta orð nafnsins er ekki lengur leitarorð („Sigurður" greip alla Sigurða, „Auto" greip „Automatic reply") —
  // heila nafnið án félagsforms: í sendanda ef ≥ 4 stafir, í efnislínu aðeins ef ≥ 8.
  const sertaekt = (w) => { const s = String(w || '').trim(); return !/^brunaþéttingar?$/i.test(s) && (/\d/.test(s) || /\s/.test(s) || s.length >= 10); };
  // 16.11.2026 (mælt á Systur og makar / „Sidumuli 21"): mynstrið var `*S___m_* 21*` — stjarnan milli stofns og húsnúmers
  // hleypti HVERJU SEM ER á milli, svo „Co2 refill", Kringlan og Kassaborg fylltu 40-pósta þakið. Nú er endingin 0–2 stafir
  // (N.gotuMynstur): „Síðumúli 21" og „Síðumúla 21" finnast, texti með „21" einhvers staðar aftar ekki.
  for (const w of wsNames.filter(sertaekt).slice(0, 12)) { for (const p of (N.gotuMynstur(w) || [brodd(w)])) for (const f of ['subject', 'snippet', 'body_preview']) orParts.push(`${f}.ilike.${p}`); }
  const kjarni = name.replace(/[,.]?\s*\b(ehf|hf|slf|sf|ses|ohf)\b\.?\s*$/i, '').trim();
  if (kjarni.length >= 4) orParts.push(`sender_name.ilike.${like(kjarni)}`);
  if (kjarni.length >= 8) orParts.push(`subject.ilike.${like(kjarni)}`);
  // 16.11.2026 (Agnar: „tengingu við tölvupóstana" — Tindasel/Deluxe Lodges: raunveruleg samskipti við
  // sigurdur@deluxeiceland.is fundust ekki, því hvorki nafn né verkstaður birtast orðrétt í þræðinum, bara
  // netfangið. Þekkt netfang greiðandans (tengiliður eða reikningspóstur) er sterkari vísbending en texti-leit —
  // bætt við hér, ekki í staðinn fyrir hana. Dalbraut-16-dæmið (virkar vel) sýnir að verkstaða-nafnaleitin er
  // annars í lagi — þetta er viðbót fyrir þegar netfangið er þekkt en textinn ekki.
  // 16.11.2026: netföng úr ÖLLUM skrám sem þekkja greiðandann — customer_info, Payday-greiðendaskráin, netfang verkstaðar
  // (customer_worksite_map.netfang) og staðir í Slökkvitæki (fyrirtaeki.netfang) — áður aðeins customer_info (34 af 117).
  // Reitur með mörgum netföngum (komma, semikomma, bil) er klofinn; eigin pósthólf eru aldrei leitarorð.
  let stadaNetfong = [];
  if (ktN) stadaNetfong = (await sb(`fyrirtaeki?select=netfang&deleted_at=is.null&kennitala=eq.${ktN}&netfang=not.is.null&limit=20`).catch(() => [])).map((f) => f.netfang);
  const netfong = [...new Set([info.contact_email, info.invoice_email, payday && payday.netfang, ...map.map((m) => m.netfang), ...stadaNetfong]
    .filter(Boolean).flatMap((s) => String(s).split(/[,;\s]+/)).map((s) => s.trim().toLowerCase())
    .filter((s) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(s) && !/@(brunaholf|eldklar|slokkvitaeki)\./.test(s)))].slice(0, 8);
  for (const addr of netfong) {
    orParts.push(`sender_email.ilike.${like(addr)}`);
    orParts.push(`to_addresses.ilike.${like(addr)}`);
  }
  let samskipti = [];
  if (orParts.length) {
    // or-gildið VERÐUR að vera kóðað: „&" í verkstaðarheiti („Gjáhella 5 bil 107 & 110") klauf slóðina, PostgREST svaraði 400
    // og .catch gleypti villuna — síðan sagði „Engir póstar fundust" hjá Martim og Stálsmiðjunni.
    // 16.11.2026 (Agnar: „ég myndi vilja sjá allann póstinn, ekki bara hluta"): meginmálið (body_preview, allt að 4.000 stafir
    // í innsoginu), viðtakendur, viðhengi og pósthólf fylgja — prófíllinn opnar póstinn í heild. Persónulega hólfið síað út.
    const postDalkar = medPost ? 'to_addresses,subject,snippet,body_preview,has_attachment,attachment_names' : 'subject,snippet,has_attachment';
    samskipti = await sb(`email_digest?select=id,account,sender_name,sender_email,${postDalkar},received_at,folder&or=${encodeURIComponent('(' + orParts.join(',') + ')')}${ekkiPersonulegt}&order=received_at.desc&limit=40`).catch(() => []);
    // 13.12.2026: fjöldapóstur er ekki samskipti viðskiptavinar. Netfang ÞG var eitt af 50 og 138 viðtakendum tveggja
    // auglýsinga og þær sáust sem „síðustu samskipti" á prófílnum. Mælt sama dag á netföngum greiðenda: póstur frá þriðja
    // aðila hafði mest 11 viðtakendur, auglýsingarnar 50 og 138. Fjöldapóstur fer AÐEINS út þegar viðtakendalistinn er eina
    // ástæðan: nefni hann verkstaðinn eða nafnið, komi frá greiðandanum eða frá okkur, stendur hann. Aðeins hjá innskráðum
    // (viðtakendur eru ekki sóttir án innskráningar). Bregðist staðfestingin stendur listinn óbreyttur.
    const FJOLDAPOSTUR = 25;
    const fjoldiVidtakenda = (s) => new Set(String(s || '').toLowerCase().match(/[^\s<>,;"'()]+@[^\s<>,;"'()]+/g) || []).size;
    const fjolda = samskipti.filter((m) => !/@(brunaholf|eldklar|slokkvitaeki)\./i.test(m.sender_email || '') && fjoldiVidtakenda(m.to_addresses) >= FJOLDAPOSTUR).map((m) => m.id);
    if (fjolda.length) {
      const beint = orParts.filter((p) => !p.startsWith('to_addresses.'));
      const halda = await sb(`email_digest?select=id&id=in.(${fjolda.join(',')})&or=${encodeURIComponent('(' + beint.join(',') + ')')}`).catch(() => null);
      if (halda) {
        const med = new Set(halda.map((m) => m.id));
        samskipti = samskipti.filter((m) => !fjolda.includes(m.id) || med.has(m.id));
      }
    }
  }

  // 03.11.2026 (Agnar: „Taka tvítök"): bankaspeglar Payday-reikninga og handskráðar Tekjur-raðir detta út; kredit-par (ógiltur
  // reikningur + kreditreikningurinn hans) verður EIN lína „ógilt" í stað tveggja „kredit"-lína. Sjá K.tvifarar / K.kreditPor.
  const tvi = K.tvifarar(inv), por = K.kreditPor(inv);
  const parad = new Set([...por.values()].map((c) => K.invKey(c)));
  const inv2 = dedupe(inv.filter((v) => !tvi.has(K.invKey(v)) && !parad.has(K.invKey(v))));
  for (const v of inv2) {
    const mt = metaBy.get(K.invKey(v));
    v.stada = stada(v, mt);
    if (!K.iSummu(mt)) v.falid = true;      // falið eða „📨 Krafa send" í Kröfu yfirliti — sést, en telst ekki í summu
    if (v.stada === 'drog' && tvitekin.has(K.invKey(v))) v.falid = true;   // Payday-drög sem afrita ógreiddan reikning — sést, telst ekki (01.11.2026)
    const c = por.get(K.invKey(v));
    if (c) { v.stada = 'ogilt'; v.kredit_tilvisun = c.tilvisun; v.kredit_dags = c.greidsla_date || c.gjalddagi || null; }
  }
  // 16.11.2026 (Agnar: „ég verð að fá að sjá eldri efnislista"): þegar drögin verða að raunverulegum reikningi (staða
  // 'invoiced') missir kröfuröðin hér tengslin við verkstað+mánuð — síðan hafði því engan Efnislista-takka á sendum
  // reikningum, aðeins á ósendum drögum (05). Parað eftir sama greiðanda + upphæð innan 2 kr, eitt drög per reikning —
  // sama vikmörk og teiknaSaga notar í Reikningagerð „06 Fyrri reikningar".
  const invoicedDrafts = drafts.filter((d) => d.status === 'invoiced' && (sami(d) || wsNames.includes(d.worksite_name)) && (+d.total_m_vsk || 0) > 0);
  const draftUsed = new Set();
  // 15.12.2026 (Agnar: „ég vil sjá hvað ég á eftir að rukka og að ég sé með réttar upplýsingar"): drög sem K.sjalfvirkTenging hefur þegar tengt
  // við reikninginn (t.d. endurgerður reikningur: ógiltur + kredit + nýr með 10 % lægri upphæð) ganga á undan upphæðarpörun — annars sýndi
  // reikningurinn „án draga" og Rukkaðir tímar vantaði tímana þótt Kröfu yfirlit sæi tenginguna.
  const tengdVid = (d, v) => { const t = tenging.get(K.draftKey(d)); return !!t && String(t.id) === String(v.id); };
  const tengdDrog = drafts.filter((d) => (sami(d) || wsNames.includes(d.worksite_name)) && !['void', 'skipped'].includes(String(d.status || '')));
  for (const v of inv2) {
    if (v.stada === 'drog' || v.stada === 'ogilt' || v.falid) continue;
    const amt = kr(v.upphaed_total);
    if (!(amt > 0)) continue;
    const hit = tengdDrog.find((d) => !draftUsed.has(d) && tengdVid(d, v))
      || invoicedDrafts.find((d) => !draftUsed.has(d) && Math.abs(kr(d.total_m_vsk) - amt) <= 2);
    if (!hit) continue;
    draftUsed.add(hit);
    v.draft_match = { worksite_name: hit.worksite_name, work_month: hit.work_month };
  }
  // 16.11.2026 („Um verkið" + Agnar: „einhverjar upplýsingar eru hérna" — Vörubirgðir/Kostnaður): efni keypt í verkið.
  // Redder er eina áreiðanlega tengingin efnis við verkstaði Brunahólfs (sama og Efnislistinn): reikningar paraðir við
  // verkstaðinn + línur sem eru handfærðar á hann (worksite_override); lína handfærð á ANNAÐ verk telst ekki hér.
  // Kostnaður (kostnadur.tilvisun) er frjáls texti — ekki parað á hann, aðeins á fyrirtaeki_id (sjá neðar).
  let efni = null;
  const efnisVerk = [...new Set([...wsNames, ...drog.map((x) => x.worksite_name)].filter(Boolean))];
  if (efnisVerk.length) {
    try {
      const inList = encodeURIComponent(efnisVerk.map((w) => '"' + String(w).replace(/"/g, '') + '"').join(','));
      const [ri, handf] = await Promise.all([
        sb(`redder_invoices?select=id,dagsetning,invoice_nr,an_vsk,m_vsk,recharge_amount,drive_file_id,worksite_match&worksite_match=in.(${inList})&order=dagsetning.desc&limit=300`),
        sb(`redder_line_items?select=invoice_id,item_name,upphaed,excluded,worksite_override&worksite_override=in.(${inList})&limit=1000`),
      ]);
      const ids = ri.map((r) => r.id);
      const linur = ids.length ? await sb(`redder_line_items?select=invoice_id,item_name,upphaed,excluded,worksite_override&invoice_id=in.(${ids.join(',')})&limit=3000`) : [];
      const okkar = new Set(efnisVerk), idSet = new Set(ids);
      const gild = linur.filter((l) => !l.excluded && (!l.worksite_override || okkar.has(l.worksite_override)))
        .concat(handf.filter((l) => !l.excluded && !idSet.has(l.invoice_id)));
      if (gild.length) {
        const vorur = new Map(); let alls = 0;
        for (const l of gild) { const u = Number(l.upphaed) || 0; alls += u; const k = String(l.item_name || '').trim(); if (k) vorur.set(k, (vorur.get(k) || 0) + u); }
        const dags = ri.map((r) => String(r.dagsetning || '').slice(0, 10)).filter(Boolean).sort();
        // 09.12.2026: listi Redder-reikninganna fylgir (Uppgjör-flipinn) — númer, dags, upphæð, endurrukkað og Drive-afrit.
        const linSum = new Map(); for (const l of gild) linSum.set(l.invoice_id, (linSum.get(l.invoice_id) || 0) + (Number(l.upphaed) || 0));
        const listi = ri.filter((r) => linSum.has(r.id)).map((r) => ({ nr: r.invoice_nr || null, dags: String(r.dagsetning || '').slice(0, 10) || null,
          an_vsk: kr(linSum.get(r.id)), m_vsk: kr(r.m_vsk), endurrukkad: kr(r.recharge_amount), verkstadur: r.worksite_match || null,
          afrit: r.drive_file_id ? 'https://drive.google.com/file/d/' + encodeURIComponent(r.drive_file_id) + '/view' : null }));
        efni = { reikningar: new Set(gild.map((l) => l.invoice_id)).size, an_vsk: kr(alls), fyrst: dags[0] || null, sidast: dags[dags.length - 1] || null,
          endurrukkad: listi.reduce((a, x) => a + (x.endurrukkad || 0), 0), listi,
          helstu: [...vorur.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nafn, upp]) => ({ nafn, upp: kr(upp) })) };
      }
    } catch (_) { efni = null; }   // efnið er aukaatriði — prófíllinn opnast samt
  }
  const iSum = (v) => !v.falid && kr(v.upphaed_total) > 0;
  const samtals = {
    krofur: inv2.filter((v) => v.stada !== 'drog' && v.stada !== 'ogilt' && v.stada !== 'kredit').length,   // 16.11.2026: kreditreikningar teljast ekki (listinn sleppti þeim þegar)
    ogreitt: inv2.filter((v) => v.stada === 'ogreitt' && iSum(v)).reduce((a, v) => a + kr(v.upphaed_total), 0)
      + iBokun.reduce((a, d) => a + d.total_m_vsk, 0),
    greitt: inv2.filter((v) => v.stada === 'greitt').reduce((a, v) => a + kr(v.upphaed_total), 0),
    osent: drog.reduce((a, d) => a + d.total_m_vsk, 0)
      + inv2.filter((v) => v.stada === 'drog' && iSum(v)).reduce((a, v) => a + kr(v.upphaed_total), 0),
    verkstadir: wsNames.length,
    i_bokun: iBokun.reduce((a, d) => a + d.total_m_vsk, 0),   // 13.12.2026: hluti af ogreitt — drög í bókun, engin krafa í Payday enn
  };
  // Staðir í Slökkvitæki: fyrirtaeki á sömu kennitölu eða sama customers_base — þar búa teikningar, Greining, skjöl og tæki
  let stadir = [];
  if (ktN) {
    try {
      const base = await sb('customers_base?select=id&kennitala=eq.' + ktN).catch(() => []);
      const or = ['kennitala.eq.' + ktN].concat(base.length ? ['customer_base_id.in.(' + base.map((b) => b.id).join(',') + ')'] : []);
      stadir = await sb('fyrirtaeki?select=id,nafn,heimilisfang,kennitala,er_i_thjonustu&deleted_at=is.null&or=(' + or.join(',') + ')&order=id.asc&limit=40');
      const sIds = stadir.map((s) => s.id);
      if (sIds.length) {
        const [tb, bg] = await Promise.all([
          sb('teikning_bord?select=company_id&company_id=in.(' + sIds.join(',') + ')').catch(() => []),
          sb('bunadargreining?select=company_id&fjarlaegt_at=is.null&company_id=in.(' + sIds.join(',') + ')').catch(() => []),
        ]);
        for (const s of stadir) { s.teikning = tb.some((x) => x.company_id === s.id); s.greining = bg.some((x) => x.company_id === s.id); }
      }
    } catch (_) { stadir = []; }
  }
  // Kostnaður (birgjareikningar) sem er skráður beint á stað greiðandans (kostnadur.fyrirtaeki_id) — 8 af 265 færslum 16.11.2026
  const kostnadur = stadir.length ? await sb('kostnadur?select=id,seljandi,reikningsnr,dags,upphaed,samantekt,fyrirtaeki_id&fyrirtaeki_id=in.('
    + stadir.map((s) => s.id).join(',') + ')&order=dags.desc.nullslast&limit=20').catch(() => []) : [];
  const verkstadir_heimili = map.filter((m) => m.worksite_name).map((m) => ({ worksite_name: m.worksite_name, heimilisfang: m.heimilisfang || null }));
  // 16.11.2026 (Agnar: „eyða tvítökum, drafts, þegar payday er orðið tengt"): Payday-drögin sem eru staðfest
  // tvítekning af ógreiddum reikningi (tvitekin, sjá línu 191) sátu áfram í listanum með „falið í Kröfu yfirliti" —
  // Agnar vill þau alveg burt úr „06 Kröfur sem við höfum sent", ekki bara merkt. Summurnar breytast ekki (þær
  // slepptu þeim nú þegar), aðeins það sem birtist. v.falid heldur áfram að geta þýtt annað (handvirkt falið í
  // Kröfu yfirliti) — þær raðir eiga að sjást áfram, svo skilyrðið hér er sértækt við tvitekin-drögin.
  const krofurOut = inv2.filter((v) => !(v.stada === 'drog' && tvitekin.has(K.invKey(v))));
  // 16.11.2026 (Agnar: „við erum búnir að senda reikninginn, svo auðvitað er það þá verðið"): taxtinn sem var síðast
  // rukkaður per verkstað (nýjustu send drög með dagvinnutaxta) — „＋ Skrá taxta" forfyllir hann í stað sjálfgefins 9.951.
  // `drafts` er raðað nýjast fyrst, svo fyrsta hitt per verkstað er nýjasti mánuðurinn.
  const sidasti_taxti = {};
  for (const d of drafts) {
    if (!d.worksite_name || sidasti_taxti[d.worksite_name]) continue;
    if (!['invoiced', 'sent'].includes(String(d.status || '')) || !(Number(d.rate_dagvinna) > 0)) continue;
    if (!(sami(d) || wsNames.includes(d.worksite_name))) continue;
    sidasti_taxti[d.worksite_name] = { dv: Number(d.rate_dagvinna), ev: Number(d.rate_eftirvinna) || null, work_month: d.work_month,
      yfirvinna: (Number(d.hours_eftirvinna) || 0) > 0, kennitala: d.kennitala || null, heimilisfang: d.heimilisfang || null };
  }
  // 28.12.2026: verk utan Verðskrár sem á drög en engan sendan reikning — „＋ Skrá taxta" má ekki bjóða þeim taxta nýrra verka (js/taxtar.js).
  const taxti_fyrri = {};
  for (const w of new Set(drafts.filter((d) => d.worksite_name && (sami(d) || wsNames.includes(d.worksite_name))).map((d) => d.worksite_name)))
    if (!sidasti_taxti[w]) taxti_fyrri[w] = BT.fyrir(null, drafts.filter((d) => d.worksite_name === w));
  // 08.12.2026 (Agnar: „Tímavera-flipi + Tímar-reitur"): ÖLL Tímaveru-skráning greiðandans — hráar færslur úr
  // timavera_entries paraðar við verkstaðina hans gegnum project_aliases (sama vél og drög/timabok nota: aliasMap[project]||project),
  // með heildartímum og heildarvirði á taxta (dagvinna_rate per verkstað = „tímaverðið"). Aukaatriði: prófíllinn opnast þótt það bresti.
  let timavera = { entries: [], byWorksite: [], byEmployee: [], byMonth: [], totals: { hours: 0, worth: 0, entries: 0 }, rates: {} };
  if (wsNames.length) {
    try {
      const aliases = await sb('project_aliases?select=canonical_name,alias').catch(() => []);
      const aliasMap = {}; for (const a of aliases) if (a && a.alias) aliasMap[a.alias] = a.canonical_name;
      const wsSet = new Set(wsNames);
      // hrá project-heiti sem tilheyra greiðandanum: verkstaðurinn sjálfur (project án alias) + hvert alias sem bendir á hann
      const cand = new Set(wsNames);
      for (const a of aliases) if (a && a.alias && wsSet.has(a.canonical_name)) cand.add(a.alias);
      const candArr = [...cand].filter(Boolean);
      let faerslur = [];
      if (candArr.length) {
        const inList = candArr.map((w) => '"' + String(w).replace(/"/g, '') + '"').join(',');
        faerslur = await sbAll(`timavera_entries?select=date,hours,employee,project&project=in.(${encodeURIComponent(inList)})&order=date.desc,id.asc`).catch(() => []);
      }
      // Tímaverðið per verkstaður: verðskrá (dagvinna_rate) → síðast rukkaði taxti → síðustu drög → sjálfgefið, js/taxtar.js (sama röð og wsCard/„＋ Skrá taxta")
      const rateFor = (ws) => {
        const p = pg.find((x) => x.worksite_name === ws);
        if (p && Number(p.dagvinna_rate) > 0) return Number(p.dagvinna_rate);
        if (sidasti_taxti[ws] && Number(sidasti_taxti[ws].dv) > 0) return Number(sidasti_taxti[ws].dv);
        return (taxti_fyrri[ws] = BT.fyrir(null, drafts.filter((d) => d.worksite_name === ws), manudirWs[ws])).dv;
      };
      const manudirWs = {}; for (const r of faerslur) if (Number(r.hours) > 0) (manudirWs[aliasMap[r.project] || r.project] ||= []).push(String(r.date || '').slice(0, 7));
      const wsAgg = new Map(), empAgg = new Map(), monAgg = new Map();
      let hAll = 0, worthAll = 0;
      const ent = [];
      for (const r of faerslur) {
        const h = Number(r.hours) || 0;
        const ws = aliasMap[r.project] || r.project;
        const rate = rateFor(ws);
        const worth = Math.round(h * rate);
        hAll += h; worthAll += worth;
        ent.push({ date: r.date, employee: r.employee || '', worksite: ws, project: r.project, hours: h, rate, worth });
        const wa = wsAgg.get(ws) || { worksite: ws, hours: 0, worth: 0, rate, entries: 0 }; wa.hours += h; wa.worth += worth; wa.entries++; wsAgg.set(ws, wa);
        const ekey = r.employee || '—';
        const ea = empAgg.get(ekey) || { employee: ekey, hours: 0, worth: 0, entries: 0 }; ea.hours += h; ea.worth += worth; ea.entries++; empAgg.set(ekey, ea);
        const mk = String(r.date || '').slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(mk)) { const ma = monAgg.get(mk) || { month: mk, hours: 0, worth: 0, entries: 0 }; ma.hours += h; ma.worth += worth; ma.entries++; monAgg.set(mk, ma); }
      }
      const rates = {}; for (const [ws, a] of wsAgg) rates[ws] = a.rate;
      const r1 = (n) => Math.round(n * 10) / 10;
      // 09.12.2026 (Agnar: „flipinn mætti bara sýna hvað er sendur í raun í Tímaveru án þess að automaticly rugla í öllu"):
      // viðmótið sækir lifandi Tímaveru (?saga=1) þegar flipinn er opnaður og parar sjálft — spegillinn (billing) er ALDREI snertur.
      // Þessi reitir gefa því það sem þarf: project→verkstaður vörpun greiðandans, taxta per verkstað, og tímabilið til að sækja.
      const aliasMapOut = {}; for (const a of aliases) if (a && a.alias && wsSet.has(a.canonical_name)) aliasMapOut[a.alias] = a.canonical_name;
      const rateByWs = {}; for (const ws of wsNames) rateByWs[ws] = rateFor(ws);
      const dagar = faerslur.map((r) => r.date).filter((d) => /^\d{4}-\d{2}-\d{2}/.test(String(d))).sort();
      const fra = dagar.length ? dagar[0] : new Date(Date.now() - 550 * 86400e3).toISOString().slice(0, 10);
      timavera = {
        source: 'mirror',
        entries: ent,
        byWorksite: [...wsAgg.values()].map((a) => ({ ...a, hours: r1(a.hours) })).sort((a, b) => b.hours - a.hours),
        byEmployee: [...empAgg.values()].map((a) => ({ ...a, hours: r1(a.hours) })).sort((a, b) => b.hours - a.hours),
        byMonth: [...monAgg.values()].map((a) => ({ ...a, hours: r1(a.hours) })).sort((a, b) => b.month.localeCompare(a.month)),
        totals: { hours: r1(hAll), worth: worthAll, entries: ent.length },
        rates,
        worksites: wsNames,
        aliasMap: aliasMapOut,
        rateByWs,
        range: { from: fra + 'T00:00:00.000Z', to: new Date().toISOString() },
      };
    } catch (_) { /* aukaatriði */ }
  }
  // 09.12.2026 — UPPGJÖR greiðandans (Agnar: „fara vel yfir allt í Brunahólf reikningunum og skrá inn í hvert fyrirtæki:
  // hreyfingarlista, afrit af reikningum, heildar Tímaveru-tíma, heild rukkaða tíma, heild rukkaðan efniskostnað og heild
  // tilvísaða kostnaðarreikninga frá Redder"). Reiknað LIFANDI úr heimildunum — invoices (Payday) · bok_bankafaerslur (bankinn sem
  // Agnar hlóð upp í Bókhald) · invoice_drafts · timavera · redder — engin afrit í nýja töflu, ekkert skrifað.
  let uppgjor = null;
  try {
    const ktD = ktN ? ktN.replace('-', '') : '';
    const [bank, bankSidast] = await Promise.all([
      ktD ? sb(`bok_bankafaerslur?select=id,bokunardagur,upphaed,motadili,skyring,tilvisun&felag=eq.brunaholf&upphaed=gt.0&motadili_kt=in.(${ktD},${ktN})&order=bokunardagur.asc&limit=1000`).catch(() => []) : [],
      sb('bok_bankafaerslur?select=bokunardagur&felag=eq.brunaholf&order=bokunardagur.desc&limit=1').catch(() => []),   // hve langt bankaskráin nær (allt félagið)
    ]);
    const minus3 = (d) => { const t = new Date(d + 'T00:00:00Z'); if (isNaN(t)) return ''; t.setUTCDate(t.getUTCDate() - 3); return t.toISOString().slice(0, 10); };
    const bankUsed = new Set();
    // Drög greiðandans sem geta borið tíma/efni reiknings: tengd með payday_invoice_id = invoices.id, annars sama upphæð (±0,5 %).
    const fDrog = drafts.filter((d) => (sami(d) || wsNames.includes(d.worksite_name)) && !['void', 'skipped'].includes(String(d.status || '')) && kr(d.total_m_vsk) > 0);
    const drogUsed = new Set();
    const reik = inv2.filter((v) => v.stada !== 'drog' && v.stada !== 'ogilt').map((v) => {
      const upph = kr(v.upphaed_total), utg = String(v.utgafudagur || v.gjalddagi || '').slice(0, 10);
      let bk = null;
      if (upph > 0) {
        bk = bank.find((b) => !bankUsed.has(b.id) && Math.abs(Number(b.upphaed) - upph) <= Math.max(2, upph * 0.002) && (!utg || String(b.bokunardagur) >= minus3(utg))) || null;
        if (bk) bankUsed.add(bk.id);
      }
      let dr = null;
      if (upph > 0) {
        dr = fDrog.find((d) => !drogUsed.has(d) && d.payday_invoice_id != null && Number(d.payday_invoice_id) === Number(v.id))
          || fDrog.find((d) => !drogUsed.has(d) && tengdVid(d, v))   // 15.12.2026: sama tenging og Kröfu yfirlit (K.sjalfvirkTenging) — líka endurgerður reikningur með breyttri upphæð
          || fDrog.find((d) => !drogUsed.has(d) && String(d.status) === 'invoiced' && Math.abs(kr(d.total_m_vsk) - upph) <= Math.max(2, upph * 0.005))
          || fDrog.find((d) => !drogUsed.has(d) && Math.abs(kr(d.total_m_vsk) - upph) <= Math.max(2, upph * 0.005)) || null;
        if (dr) drogUsed.add(dr);
      }
      const hTimar = dr ? ((Number(dr.hours_dagvinna) || 0) + (Number(dr.hours_eftirvinna) || 0)) : 0;
      const tilv = String(v.tilvisun || '').replace(/\.0+$/, '');
      return {
        id: v.id, tilvisun: tilv || null, source: v.source || null, utgafudagur: utg || null, gjalddagi: v.gjalddagi || null,
        upphaed: upph, net: kr(v.hofudstoll) || Math.round(upph / 1.24), stada: v.stada,
        payday_greitt: v.greidsla_date || null,
        payday_status: v.status || null,                  // 15.12.2026: til að merkja „greitt handvirkt" (Payday segir SENT) rétt í Hreyfingarlistanum
        banki: bk ?{ dags: String(bk.bokunardagur).slice(0, 10), upphaed: kr(bk.upphaed) } : null,
        greitt: v.stada === 'greitt' || !!bk,
        falid: !!v.falid,                                // 13.12.2026: falið í Kröfu yfirliti — sést, telst ekki í summu (sama regla og samtals)
        payday_urelt: v.stada === 'ogreitt' && !!bk,      // Payday segir ógreitt en bankinn sýnir greiðslu
        pdf: v.source === 'payday' && tilv ? '/api/payday-invoice-pdf?tilvisun=' + encodeURIComponent(tilv) : null,
        verkstadur: v.worksite_match || (dr && dr.worksite_name) || (v.draft_match && v.draft_match.worksite_name) || null,
        drog: dr ? { verkstadur: dr.worksite_name, manudur: dr.work_month, timar: Math.round((hTimar || Number(dr.timavera_klst_vid_vistun) || 0) * 10) / 10,
          timar_aaetlad: !hTimar && Number(dr.timavera_klst_vid_vistun) > 0, efni: kr(dr.materials_total) } : null,
        // Endurgerður reikningur: ógilti reikningurinn sem hann leysti af hólmi (fylgiskjölin — Efnislistinn — hanga á honum, sjá hér að neðan)
        ogiltur_tilv: (() => { const t = dr && tengdVid(dr, v) ? tenging.get(K.draftKey(dr)) : null; return t && t.endurgerdur ? String(t.endurgerdur.ogiltur) : null; })(),
      };
    });
    // Hreyfingarlisti: reikningar (+), kreditreikningar (−), greiðslur (−: bankinn, annars Payday-greiðsludagur), ópöruð innborgun (−)
    const hreyf = [];
    for (const r of reik) {
      if (r.upphaed >= 0) hreyf.push({ dags: r.utgafudagur, texti: 'Reikningur ' + (r.tilvisun || ''), debet: r.upphaed, kredit: 0, pdf: r.pdf, tilvisun: r.tilvisun });
      else hreyf.push({ dags: r.utgafudagur, texti: 'Kreditreikningur ' + (r.tilvisun || ''), debet: 0, kredit: -r.upphaed, pdf: r.pdf, tilvisun: r.tilvisun });
      if (r.upphaed > 0 && r.greitt) {
        if (r.banki) hreyf.push({ dags: r.banki.dags, texti: 'Greiðsla (banki) — reikn. ' + (r.tilvisun || ''), debet: 0, kredit: r.banki.upphaed, banki: true });
        else {
          // 15.12.2026: línan sagði „Greitt skv. Payday" þótt Payday segði SENT og greiðslan væri handmerkt í Kröfu yfirliti (✓ Greitt) — sama regla
          // og Hreyfingaryfirlit bókhaldsins (hreyfingar.js). Payday-staðan er sögð hreint út svo listinn ljúgi ekki um uppruna greiðslunnar.
          const pdGreitt = /^paid$/i.test(String(r.payday_status || ''));
          hreyf.push({ dags: r.payday_greitt || r.gjalddagi || r.utgafudagur,
            texti: (pdGreitt ? 'Greitt skv. Payday' : 'Merkt greitt handvirkt') + ' — reikn. ' + (r.tilvisun || '')
              + (pdGreitt ? (r.payday_greitt ? '' : ' (dags óþekkt)') : ' (Payday: ' + (r.payday_status || 'ógreitt') + ' · dags óþekkt)'),
            debet: 0, kredit: r.upphaed });
        }
      }
    }
    // 16.12.2026 (Agnar: „vill allann hreyfingalistann"): ógiltur reikningur og kreditreikningurinn hans (nettó 0) voru hvorugur
    // í listanum. Nú báðir, eins og í Hreyfingaryfirliti bókhaldsins (hreyfingar.js) — summurnar í haus breytast ekki.
    const tnr = (v) => String(v.tilvisun || '').replace(/\.0+$/, '');
    const dgs = (v) => String(v.utgafudagur || v.gjalddagi || '').slice(0, 10) || null;
    const pdfAf = (v) => (v.source === 'payday' && tnr(v) ? '/api/payday-invoice-pdf?tilvisun=' + encodeURIComponent(tnr(v)) : null);
    const ogildir = inv2.filter((v) => v.stada === 'ogilt' && por.has(K.invKey(v)));
    for (const v of ogildir) {
      const c = por.get(K.invKey(v)), amt = kr(v.upphaed_total);
      hreyf.push({ dags: dgs(v), texti: 'Reikningur ' + tnr(v) + ' · ógiltur', debet: amt, kredit: 0, pdf: pdfAf(v), tilvisun: tnr(v), ogilt: true });
      hreyf.push({ dags: dgs(c), texti: 'Kreditreikningur ' + tnr(c) + ' (ógildir ' + tnr(v) + ')', debet: 0, kredit: amt, pdf: pdfAf(c), tilvisun: tnr(c), ogilt: true });
    }
    for (const b of bank) if (!bankUsed.has(b.id)) hreyf.push({ dags: String(b.bokunardagur).slice(0, 10), texti: 'Innborgun, ópöruð' + (b.skyring ? ' — ' + String(b.skyring).slice(0, 60) : ''), debet: 0, kredit: kr(b.upphaed), banki: true, oparad: true });
    hreyf.sort((a, b) => String(a.dags || '').localeCompare(String(b.dags || '')) || (b.debet - a.debet));
    // 14.12.2026: ÓPÖRUÐ innborgun er upplýsing, ekki hluti af stöðunni (sama regla og Hreyfingaryfirlit
    // bókhaldsins, hreyfingar.js: „Bank inflows ... are INFORMATIONAL — they do NOT change the staða").
    // Án þessa tvítaldist greiðsla sem Payday segir þegar greidda (fallback-kredit-línan hér fyrir ofan)
    // UM LEIÐ og bankafærslan hennar, af því magn-samsvörunin fann hana ekki (t.d. safnfærsla margra
    // reikninga í eina innborgun) — stöðu GG verk sýndi ranglega -17,2 m.kr. í stað réttu 0 kr. (mælt).
    let stada = 0; for (const h of hreyf) { if (!h.oparad) stada += (h.debet || 0) - (h.kredit || 0); h.stada = stada; }
    // 11.12.2026 — afrit úr Payday (payday-skjol-background): reikningurinn + fylgiskjöl (Efnislistar) festast á hvern reikning.
    // 15.12.2026 (Agnar: „og hvar eru andskotans efnislistarnir"): endurgerður reikningur fær fylgiskjölin (Efnislistann) af ógilta reikningnum sem hann
    // leysti af hólmi — bókarinn gaf nýja reikninginn út án viðhengis, Efnislistinn hékk áfram á þeim ógilta (sem er ekki sýndur sem reikningur).
    const ogiltId = (r) => { if (!r.ogiltur_tilv) return null; const o = inv2.find((x) => String(x.source || '').toLowerCase() === 'payday' && String(x.tilvisun) === String(r.ogiltur_tilv)); return o ? Number(o.id) : null; };
    const reikIds = [...new Set([
      ...reik.filter((r) => r.source === 'payday' && Number(r.id) > 0).map((r) => Number(r.id)),
      ...reik.map(ogiltId).filter((x) => x > 0),
    ])];
    const skjolRows = reikIds.length ? await sb(`payday_skjol?select=id,invoice_id,tegund,skraarnafn,staerd&tegund=neq.kannad&invoice_id=in.(${reikIds.join(',')})&order=tegund.desc,id.asc&limit=2000`).catch(() => []) : [];
    for (const r of reik) {
      r.skjol = skjolRows.filter((x) => Number(x.invoice_id) === Number(r.id))
        .map((x) => ({ id: x.id, tegund: x.tegund, nafn: x.skraarnafn, staerd: x.staerd, url: '/api/payday-skjol?skra=' + x.id }));
      const oid = ogiltId(r);
      if (oid) for (const x of skjolRows) if (Number(x.invoice_id) === oid && x.tegund === 'fylgiskjal') {
        r.skjol.push({ id: x.id, tegund: 'fylgiskjal', nafn: 'Efnislisti (gamli, úr ' + r.ogiltur_tilv + ') — ' + (x.skraarnafn || 'fylgiskjal'), staerd: x.staerd, url: '/api/payday-skjol?skra=' + x.id });
      }
    }
    // 16.12.2026 (Agnar: „Finna alla efnislista"): vistuðu efnislista-PDF-in (efnislisti_documents) sáust HVERGI á prófílnum.
    // Safnað: (a) vistuð skjöl á verkstöðum greiðandans, (b) fylgiskjöl úr Payday á öllum reikningum, líka ógiltum,
    // (c) drög sem bera efnislista en ekkert vistað skjal. Verkstaður sem tveir greiðendur deila: mánuður annars fer ekki hingað.
    const fold = (x) => String(x || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
    let efnislistar = [], efnislistar_villa = false;
    try {
      const ogiltar = ogildir.filter((v) => v.source === 'payday' && Number(v.id) > 0);
      const [skjol2, docs, aliasRows] = await Promise.all([
        ogiltar.length ? sb(`payday_skjol?select=id,invoice_id,tegund,skraarnafn&tegund=eq.fylgiskjal&invoice_id=in.(${ogiltar.map((v) => Number(v.id)).join(',')})&limit=1000`) : [],
        sbAll('efnislisti_documents?select=worksite_name,work_month,drive_file_id,title,doc_type,public_url&doc_type=in.(efnislisti,efnislisti_pdf,efnislisti_timabok_pdf,timabok_pdf,vidhengi,invoice)&order=work_month.desc,added_at.desc'),
        sb('project_aliases?select=canonical_name,alias'),
      ]);
      const aliasMap = {}; for (const a of aliasRows) if (a && a.alias) aliasMap[fold(a.alias)] = a.canonical_name;
      const lykill = (w) => fold(aliasMap[fold(w)] || w);
      const eiginDrog = drafts.filter((d) => (sami(d) || wsNames.includes(d.worksite_name)) && !['void', 'skipped'].includes(String(d.status || '')));
      const verkin = new Set([...wsNames, ...drafts.filter(sami).map((d) => d.worksite_name), ...reik.map((r) => r.verkstadur)]
        .filter((w) => w && !/^brunaþéttingar?$/i.test(String(w).trim())).map(lykill));
      // Á greiðandinn þennan mánuð? Nefndi drög annan greiðanda → nei. Sé verkstaðurinn skráður á annan (verðskrá/kort), eða aðeins
      // þekktur af eldri reikningi hans, þarf reikning hans á verkstaðinn gefinn út í mánuðinum eða næstu tveimur.
      const eigin = new Set([...wsNames, ...drafts.filter(sami).map((d) => d.worksite_name)].filter(Boolean).map(lykill));
      const adrir = new Set([...allPg, ...allMap].filter((r) => r.customer_name && String(r.customer_name).trim().toLowerCase() !== name.toLowerCase())
        .map((r) => lykill(r.worksite_name)));
      const manNr = (x) => Number(String(x).slice(0, 4)) * 12 + Number(String(x).slice(5, 7));
      const aHeima = (w, m) => {
        const dr = drafts.filter((d) => lykill(d.worksite_name) === w && String(d.work_month) === m && String(d.customer_name || '').trim());
        if (dr.length) return dr.some(sami);
        if (eigin.has(w) && !adrir.has(w)) return true;
        return reik.some((r) => r.verkstadur && lykill(r.verkstadur) === w && manNr(r.utgafudagur) - manNr(m) >= 0 && manNr(r.utgafudagur) - manNr(m) <= 2);
      };
      const med = new Set();
      for (const d of docs) {
        const w = lykill(d.worksite_name), m = String(d.work_month || '');
        if (!verkin.has(w) || !aHeima(w, m)) continue;
        med.add(w + '|' + m);
        const fid = String(d.drive_file_id || '');
        const teg = { efnislisti_timabok_pdf: 'Efnislisti + tímaskýrsla', timabok_pdf: 'Tímaskýrsla', vidhengi: 'Viðhengi' }[d.doc_type] || 'Efnislisti';
        efnislistar.push({ manudur: m, verkstadur: d.worksite_name, tegund: teg, nafn: d.title || teg,
          url: d.public_url || (fid && !fid.startsWith('sb:') ? '/api/skjal?id=' + encodeURIComponent(fid) : null) });
      }
      // (b) fylgiskjöl úr Payday: sýndir reikningar + ógiltir (fylgiskjal þeirra sást hvergi nema reikningurinn hafi verið endurgerður)
      const faFylgi = (v, rows, ogilt) => {
        for (const x of rows) if (Number(x.invoice_id) === Number(v.id) && x.tegund === 'fylgiskjal') {
          efnislistar.push({ manudur: String(v.utgafudagur || '').slice(0, 7), verkstadur: v.verkstadur || v.worksite_match || null,
            tegund: ogilt ? 'Fylgiskjal (ógiltur reikn.)' : 'Fylgiskjal úr Payday', nafn: x.skraarnafn || 'Fylgiskjal',
            url: '/api/payday-skjol?skra=' + x.id, reikn: String(v.tilvisun || '').replace(/\.0+$/, '') || null });
        }
      };
      for (const r of reik) faFylgi(r, skjolRows, false);
      for (const v of ogiltar) faFylgi(v, skjol2, true);
      // (c) drög með efnislista sem engin skrá er til um — opnast í ritlinum (Gerð reikninga)
      for (const d of eiginDrog) {
        const n = Array.isArray(d.materials_jsonb) ? d.materials_jsonb.length : 0;
        const m = String(d.work_month || '');
        if (!n || String(d.status) === 'merged' || med.has(lykill(d.worksite_name) + '|' + m)) continue;
        efnislistar.push({ manudur: m, verkstadur: d.worksite_name, tegund: 'Í drögum', nafn: n + (n === 1 ? ' efnislína' : ' efnislínur'), url: null, ritill: true });
      }
      efnislistar.sort((a, b) => String(b.manudur).localeCompare(String(a.manudur)) || String(a.verkstadur || '').localeCompare(String(b.verkstadur || ''), 'is'));
    } catch (_) { efnislistar = []; efnislistar_villa = true; }   // listinn er viðbót — uppgjörið stendur þótt hann bresti, en viðmótið segir það

    const s = (f) => reik.reduce((a, r) => a + (f(r) || 0), 0);
    const tvM = (timavera.byMonth || []);
    uppgjor = {
      reikningar: reik.sort((a, b) => String(b.utgafudagur || '').localeCompare(String(a.utgafudagur || ''))),
      // 15.12.2026 (Agnar: „bættu við plús svo ég geti tengt þá við sjálfur"): drög greiðandans sem enginn reikningur hefur tekið — ＋ á reikningsröð býður þau.
      otengd_drog: fDrog.filter((d) => !drogUsed.has(d) && d.payday_invoice_id == null && String(d.status) !== 'merged')
        .map((d) => ({ id: d.id, worksite_name: d.worksite_name, work_month: d.work_month, status: d.status || null, total_m_vsk: kr(d.total_m_vsk),
          timar: Math.round(((Number(d.hours_dagvinna) || 0) + (Number(d.hours_eftirvinna) || 0)) * 10) / 10 }))
        .sort((a, b) => String(b.work_month || '').localeCompare(String(a.work_month || ''))),
      hreyfingar: hreyf,
      efnislistar, efnislistar_villa,
      banki_til: bankSidast.length ? String(bankSidast[0].bokunardagur).slice(0, 10) : null,
      samtals: {
        reikningsfaert: s((r) => r.upphaed),                                   // m/vsk, kreditreikningar dregnir frá
        reikningsfaert_net: s((r) => (r.upphaed >= 0 ? r.net : -Math.abs(r.net))),
        greitt: s((r) => (r.upphaed > 0 && r.greitt ? r.upphaed : 0)),
        ogreitt: s((r) => (r.upphaed > 0 && !r.greitt && !r.falid ? r.upphaed : 0)),
        ogreitt_falid: s((r) => (r.upphaed > 0 && !r.greitt && r.falid ? r.upphaed : 0)),
        payday_urelt: reik.filter((r) => r.payday_urelt).length,
        reikningar_n: reik.filter((r) => r.upphaed > 0).length,
        oparad_innborgun: bank.filter((b) => !bankUsed.has(b.id)).reduce((a, b) => a + kr(b.upphaed), 0),
        timavera_klst: timavera.totals ? timavera.totals.hours : 0,
        // Líðandi ár (24.12.2026): áður taldi timavera_klst_2026 allt frá janúar 2026, svo tímar 2027 hefðu lent undir „árið 2026".
        // Gamli lykillinn stendur og ber aðeins 2026.
        timavera_ar: new Date().getUTCFullYear(), timavera_klst_i_ar: klstAArinu(tvM, new Date().getUTCFullYear()),
        timavera_klst_2026: klstAArinu(tvM, 2026),
        rukkadir_klst: Math.round(s((r) => (r.drog ? r.drog.timar : 0)) * 10) / 10,
        rukkad_efni: s((r) => (r.drog ? r.drog.efni : 0)),
        reikningar_an_draga: reik.filter((r) => r.upphaed > 0 && !r.drog).length,
        redder_an_vsk: efni ? efni.an_vsk : 0,
        redder_endurrukkad: efni ? (efni.endurrukkad || 0) : 0,
        redder_n: efni ? efni.reikningar : 0,
        kostnadur: (kostnadur || []).reduce((a, k) => a + kr(k.upphaed), 0),
      },
    };
  } catch (e) { uppgjor = { villa: String(e && e.message || e) }; }
  // an_greidanda: prófíllinn er verkstaður sem á ósend drög en engan skráðan greiðanda — viðmótið segir hvað vantar.
  const an_greidanda = !infoRows.length && !pg.length && !map.length && drafts.some((d) => anGreidanda(d) && !K.EKKI_OSENT.has(String(d.status || '')));
  return json(200, { info, kt, worksites: pg, map, krofur: krofurOut, drog, i_bokun: iBokun, samskipti, samtals, stadir, verkstadir_heimili, payday, sidasti_taxti, taxti_fyrri, an_greidanda,
    efni, kostnadur, timavera, uppgjor, postur_lokad: !medPost, generated_at: new Date().toISOString() });
}

async function save(event) {
  let b;
  try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid JSON' }); }
  if (SAMNINGA_AKTIONIR.has(b.action)) { const h = await notandi(event).catch(() => ({ villa: 502 })); if (!h.ok) return lokad(h.villa); return await samningsAdgerd(b); }
  const name = String(b.customer_name || '').trim();
  if (!name) return json(400, { error: 'customer_name vantar' });
  if (b.action === 'stofna_stad') return await stofnaStad(b, name);
  const row = { customer_name: name, updated_at: new Date().toISOString() };
  for (const f of INFO_FIELDS) if (b[f] !== undefined) row[f] = b[f] === '' ? null : b[f];
  const r = await fetch(`${SUPABASE_URL}/rest/v1/customer_info?on_conflict=customer_name`, {
    method: 'POST',
    headers: Object.assign(hdrs(), { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' }),
    body: JSON.stringify(row),
  });
  if (!r.ok) return json(r.status, { error: (await r.text()).slice(0, 300) });
  const rows = await r.json();
  return json(200, { ok: true, info: rows[0] || row });
}

// 20.10.2026 — „Stofna stað í Slökkvitæki" úr Viðskiptavinir-síðunni: ný röð í fyrirtaeki undir kennitölu greiðandans. Triggerar sjá um
// kennitölusnið, póstnúmer og tengingu við customers_base. Aldrei tvítekið: sama kt + sama heimilisfang skilar röðinni sem er til.
async function stofnaStad(b, customer) {
  const nafn = String(b.nafn || '').trim() || customer;
  const heimili = String(b.heimilisfang || '').trim();
  const ktN = normKt(b.kennitala);
  if (!/\d{3}/.test(heimili)) return json(400, { error: 'Heimilisfang með póstnúmeri vantar (t.d. „Sunnukriki 3, 270 Mosfellsbær")' });
  // 31.10.2026 (úttekt): tóm kt bjó til fyrirtaeki-röð án kennitölu sem detail() finnur ekki aftur (leitar eftir kt), svo takkinn
  // birtist á ný og hver smellur bætti við tvífara. Stofnum ekkert án kennitölu — viðmótið segir hvað vantar.
  if (!ktN) return json(400, { error: 'Kennitölu greiðandans vantar — skráðu hana fyrst svo staðurinn tengist réttu félagi.' });
  // 29.10.2026 (Krókur 77): sama regla og annars staðar (sjá _ktvorn.js). Áður var aðeins athugað nákvæmt heimilisfang
  // (lágstafir) á sömu kt — sama nafn með örlítið annað heimilisfang bjó til tvífara. Nú: sama NAFN eða sama heimilisfang
  // (gata+númer) á kt → röðin sem er til; annars nýr staður með næsta staðarnúmeri. Leitarvilla stofnar EKKERT.
  const row = { nafn, heimilisfang: heimili, er_i_thjonustu: false, athugasemdir: 'Stofnað úr Viðskiptavinir (Brunahólf) fyrir greiðandann ' + customer };
  const res = await KV.faTilStad({ sb: KV.makeSb((...a) => fetch(...a), SUPABASE_URL, SUPABASE_KEY), kt: ktN, thjonusta: false, row });
  if (!res.ok) return json(res.status || 502, { error: res.error });
  return json(200, { ok: true, id: (res.row || {}).id, existed: res.hvernig === 'reuse', astaeda: res.astaeda || null });
}

// ---------- Verk í samningsviðræðum (16.11.2026) ----------
// Agnar: „statusupdate með verk í samningsviðræðum, og að ég geti punktað eitthvað þarna inn líka".
// vk_samningar = verkin (staða, greiðandi, áætluð upphæð, næsta skref) · vk_punktar = punktar, tengdir verki eða almennir.
// Tillögur úr pósti: þræðir síðustu 45 daga með „tilboð" í efnislínu þar sem VIÐ sendum eða svöruðum (fréttabréf og tilboð
// birgja til okkar detta þá út), og sem eru ekki skráðir nú þegar (uppruni 'mail:<efni>' — líka hunsaðir og eyddir).
// Tillaga stofnar ekkert sjálf: Agnar velur „＋ Bæta við" (forfyllt form) eða „✕ Hunsa". Ekkert er eytt — deleted_at.
const STODUR = ['fyrirspurn', 'tilbod_sent', 'i_vidraedum', 'samthykkt', 'hafnad', 'hunsad'];
const SAMNINGA_AKTIONIR = new Set(['samningur', 'samningur_eyda', 'punktur', 'punktur_eyda']);
const { netfongIr } = N;

async function samningar() {
  const fra60 = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const [sam, uppr, pkt, post, info] = await Promise.all([
    sb('vk_samningar?select=id,heiti,greidandi,stada,upphaed,naesta_skref,uppruni,created_at,updated_at,updated_by&deleted_at=is.null&stada=neq.hunsad&order=updated_at.desc&limit=300'),
    sb('vk_samningar?select=uppruni&uppruni=not.is.null&limit=3000'),
    sb('vk_punktar?select=id,samningur_id,texti,hofundur,created_at&deleted_at=is.null&order=created_at.desc&limit=600'),
    sb('email_digest?select=id,account,sender_name,sender_email,to_addresses,subject,received_at&or=' + encodeURIComponent('(subject.ilike.*tilbo*,subject.ilike.*útboð*,subject.ilike.*utbod*,subject.ilike.*verðfyrirspurn*)') + ekkiPersonulegt
      + '&received_at=gte.' + fra60 + 'T00:00:00Z&order=received_at.desc&limit=400').catch(() => []),
    sb('customer_info?select=customer_name,contact_email,invoice_email').catch(() => []),
  ]);
  const kunniNetfangs = new Map();
  for (const i of info) for (const e of netfongIr([i.contact_email, i.invoice_email].join(' '))) if (!kunniNetfangs.has(e)) kunniNetfangs.set(e, i.customer_name);
  const skrad = new Set(uppr.map((r) => String(r.uppruni || '').toLowerCase()));
  const tillogur = N.tilbodsTillogur(post, { skrad, kunniNetfangs, hamark: 15 });
  const perVerk = new Map();
  for (const p of pkt) if (p.samningur_id) { const l = perVerk.get(p.samningur_id) || []; if (l.length < 30) l.push(p); perVerk.set(p.samningur_id, l); }
  return json(200, {
    samningar: sam.map((s) => Object.assign({}, s, { punktar: perVerk.get(s.id) || [] })),
    punktar: pkt.filter((p) => !p.samningur_id).slice(0, 40),
    tillogur, generated_at: new Date().toISOString(),
  });
}

async function samningsAdgerd(b) {
  const hofundur = String(b.hofundur || '').trim().slice(0, 40) || null;
  const nu = new Date().toISOString();
  const id = Number(b.id) || 0;
  if (b.action === 'samningur_eyda' || b.action === 'punktur_eyda') {
    if (!id) return json(400, { error: 'id vantar' });
    await skrifa('PATCH', `${b.action === 'samningur_eyda' ? 'vk_samningar' : 'vk_punktar'}?id=eq.${id}`, { deleted_at: nu });
    return json(200, { ok: true });
  }
  if (b.action === 'punktur') {
    const texti = String(b.texti || '').trim().slice(0, 4000);
    if (!texti) return json(200, { ok: true, tomt: true });   // ALLTAF LEYFA VISTUN: tómur punktur er ekki villa — bara ekkert skráð
    const samningur_id = Number(b.samningur_id) || null;
    const [p] = await skrifa('POST', 'vk_punktar', { texti, hofundur, samningur_id });
    if (samningur_id) await skrifa('PATCH', `vk_samningar?id=eq.${samningur_id}`, { updated_at: nu, updated_by: hofundur });
    return json(200, { ok: true, punktur: p || null });
  }
  // 'samningur': stofna (án id) eða uppfæra (með id) — aðeins reitir sem eru sendir breytast
  const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n) || null;
  const row = { updated_at: nu, updated_by: hofundur };
  if (b.heiti !== undefined) row.heiti = txt(b.heiti, 200);
  if (b.greidandi !== undefined) row.greidandi = txt(b.greidandi, 200);
  if (b.naesta_skref !== undefined) row.naesta_skref = txt(b.naesta_skref, 400);
  if (b.uppruni !== undefined) { const u = txt(b.uppruni, 300); row.uppruni = u ? u.toLowerCase() : null; }
  if (b.upphaed !== undefined) { const d = String(b.upphaed == null ? '' : b.upphaed).replace(/[^\d]/g, ''); row.upphaed = d ? Number(d) : null; }
  if (b.stada !== undefined) row.stada = STODUR.includes(b.stada) ? b.stada : 'i_vidraedum';
  if (!id) {
    // ALLTAF LEYFA VISTUN: verk án heitis fær nafn greiðandans, upphaf punktsins eða „Nýtt verk" — vistunin stöðvast aldrei
    if (!row.heiti) row.heiti = row.greidandi || txt(b.punktur, 80) || 'Nýtt verk';
    if (!row.stada) row.stada = 'i_vidraedum';
    const [s] = await skrifa('POST', 'vk_samningar', row);
    const texti = String(b.punktur || '').trim();
    if (s && texti) await skrifa('POST', 'vk_punktar', { texti: texti.slice(0, 4000), hofundur, samningur_id: s.id });
    return json(200, { ok: true, samningur: s || null });
  }
  if ('heiti' in row && !row.heiti) delete row.heiti;   // tómt heiti skrifar ekki yfir það sem fyrir er
  const [s] = await skrifa('PATCH', `vk_samningar?id=eq.${id}`, row);
  return json(200, { ok: true, samningur: s || null });
}

async function skrifa(method, qs, body) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${qs}`, { method, headers: Object.assign(hdrs(), { 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify(body) });
  if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()).slice(0, 200));
  return r.json();
}

// Sameiginlegur grunnur flokkunarinnar: meta eftir lykli + sjálfvirk tenging drög ↔ Payday (sama og Kröfu yfirlit).
function flokkunarGrunnur({ pg, inv, drafts, map, meta }) {
  const metaBy = new Map((meta || []).map((m) => [m.inv_key, m]));
  const resolvePayer = K.greidendur({ cwmap: map, pguide: pg, invoices: inv });
  const tenging = K.sjalfvirkTenging({ drafts, invoices: inv, resolvePayer, metaBy });
  // Payday-drög sem afrita ógreiddan reikning (01.11.2026), sama drag tvísótt eða ósend gerð-drög okkar (16.11.2026) — telja ekki sem ósend.
  const tvitekin = K.tvitekinPaydayDrog({ invoices: inv, metaBy, drafts, resolvePayer, tenging });
  return { metaBy, tenging, tvitekin };
}

function hdrs() { return { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }; }
// Síðuskipt lestur (Range per 1000) — sama mynstur og fetchAll í krofu-yfirlit-bru.js.
async function sbAll(qs) {
  const out = []; let from = 0;
  for (;;) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${qs}`, { headers: Object.assign(hdrs(), { Range: `${from}-${from + 999}`, 'Range-Unit': 'items' }) });
    if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()).slice(0, 200));
    const page = await r.json();
    out.push(...page);
    if (page.length < 1000) break;
    from += 1000;
  }
  return out;
}
async function sb(qs) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${qs}`, { headers: hdrs() });
  if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()).slice(0, 200));
  return r.json();
}
function resp(code, body, extra) { return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body }; }
function json(code, obj) { return resp(code, JSON.stringify(obj)); }

// Tímaveru-tímar á einu ári úr mánaðalistanum [{ month: 'ÁÁÁÁ-MM', hours }], einn aukastafur.
function klstAArinu(manudir, ar) {
  return Math.round((manudir || []).filter((m) => String(m.month).slice(0, 4) === String(ar)).reduce((a, m) => a + (Number(m.hours) || 0), 0) * 10) / 10;
}
exports._klstAArinu = klstAArinu;   // prófað í test/aramot.test.js
exports._rukkadTimabil = rukkadTimabil;   // prófað í test/verkkaupar-rukkad-ar.test.js
