// fjarmal-yfirlit.js — sameinuð fjármála-yfirsýn þvert á Slökkvitæki + Brunahólf.
// Ein síða (fjarmalyfirlit.html + Fjármál-appið) sem safnar saman „peningapípunni":
//
//   A) Slökkvitæki-kröfur (úr `solur`, greitt_med='reikningur', óuppgert) —
//      sama skilgreining og Kröfu yfirlit (patch 166):
//        · Þessi mánuður · Eldri ógreitt · Heildarkröfur (millisamtala)
//        · Ógreiddar í Payday (dk_invoice_id sett) · Ósendar kröfur (aldrei sendar)
//   B) Raun-ógreitt í Payday hjá Brunahólf (úr `invoices`, óborgaðir, sama tier-1
//      regla og krofu-yfirlit-bru: non-credit, ekki greitt, ekki falið).
//   C) Ósent — TEKIÐ BEINT úr Kröfu yfirliti: /api/krofu-yfirlit-bru → tier2,
//      allar raðir sem eru ekki `hidden`. Ein heimild, ekki endurreiknuð regla
//      (áður vék þetta spjald frá CG-02 — sjá athugasemd við C1).
//      (Eldri Tímavera-mánuðir eru áfram reiknaðir til upplýsinga en hvorki
//      birtir né í grand_total — sjá athugasemd við timavera_eldri.)
//   D) Áunnið Tímavera-tímagjald ÞESSA mánaðar (klst × dagvinnutaxti m/vsk).
//
//   grand_total = A.heildar + B + C(osendar) + D
//   (A.heildar inniheldur nú þegar payday+osendar undirmengin — ekki tvítalið.)
//   C(timavera_eldri) er reiknað og skilað í svarinu til upplýsinga en EKKI
//   summað inn — brúttó tala sem dregur ekki frá þegar rukkað, gaf ranga
//   (of háa) heildar-pípu (sjá verkefnalisti 2026-08-08).
//
// GET /api/fjarmal-yfirlit[?month=YYYY-MM]  → JSON (service role, read-only).

const K = require('./_krofu-flokkun');
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Dagvinnutaxti (sjálfgefinn) — 9.951 kr án vsk × 1,24 = m/vsk. Sama grunntala og
// „Áætlað unnið · mánuður" í Gerð Reikninga. Hægt að yfirskrifa með ?taxti=.
const DAGVINNA_MVSK_DEFAULT = Math.round(9951 * 1.24); // 12.339
// Tímar/reikningar sem EKKI eru rukkanlegir sem TÍMAGJALD:
//  · Slökkvitæki-innri + „Brunahólf almennt"/„work at home" (innri yfirbygging)
//  · Gata-verkefni sem eru rukkuð gegnum AJOUR (hola × taxti), EKKI tímagjald:
//    Landsspítalinn/NLSH, Dalvegur 30 og Heklureitur — annars tvítalið á móti
//    Ajour-tekjum / drögum.
//  · frí/orlof/veikindi.
const NON_BILLABLE = /sl[oö]kkvit|landssp[ií]|nlsh|hringbraut|dalveg|heklu|almennt|work.?at.?home|heiman|fr[ií]\b|orlof|veik|p[aá]ska|jó?l|innr[ií]/i;

function sbHeaders() { return { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }; }
const digits = (s) => String(s || '').replace(/\D/g, '');
const lc = (s) => String(s || '').trim().toLowerCase();

// Sótt allt með Range-blaðsíðun (PostgREST hámark 1000 per kall).
async function sbAll(table, qs) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${qs}`, {
      headers: { ...sbHeaders(), Range: `${from}-${from + 999}`, 'Range-Unit': 'items', Prefer: 'count=exact' },
    });
    if (!r.ok) throw new Error(`${table} ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const rows = await r.json();
    out.push(...rows);
    if (rows.length < 1000) break;
    if (from > 60000) break;
  }
  return out;
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (event.httpMethod !== 'GET') return json(405, { error: 'GET only' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });

  const qp = event.queryStringParameters || {};
  const now = new Date();
  const month = /^\d{4}-\d{2}$/.test(qp.month || '') ? qp.month : ymOf(now);
  const taxti = +qp.taxti > 0 ? Math.round(+qp.taxti) : DAGVINNA_MVSK_DEFAULT;
  const mStart = month + '-01';
  const mEnd = ymOf(addMonths(new Date(month + '-01T00:00:00Z'), 1)) + '-01';

  const warnings = [];
  const lVillur = [];   // lestrar sem „Á leiðinni inn“ (leidinni) byggir á og brugðust — þá er heildin ómæld, aldrei röng tala

  // „Ósent" (C1) kemur úr Kröfu yfirliti — RÆST STRAX svo kallið liggi samhliða
  // Supabase-lestrunum hér að neðan og bæti engum biðtíma við svartímann.
  // `.then(ok, err)` strax svo þetta verði aldrei óhöndluð höfnun þótt C1 falli.
  const kyPromise = (async () => {
    // Eigin host fyrst svo deploy-preview prófi SJÁLFA sig en ekki framleiðslu.
    const host = (event.headers && (event.headers.host || event.headers.Host)) || '';
    const base = host ? `https://${host}` : (process.env.URL || process.env.DEPLOY_URL || '');
    if (!base) throw new Error('fann ekki grunnslóð');
    const r = await fetch(`${base}/api/krofu-yfirlit-bru`, { headers: { 'cache-control': 'no-store' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (j && j.error) throw new Error(j.error);
    return j;
  })().then(v => ({ ok: true, v }), e => ({ ok: false, e }));

  let solur = [], invoices = [], drafts = [], meta = [], tv = [], verk = [], fjLive = [], cgRows = [], bokInn = [], bankInn = [];
  try {
    solur = await sbAll('solur', 'select=id,samtals,greitt_med,paid_at,krafa_sent_at,invoiced_at,dk_invoice_id,is_credit,credit_of,created_at,status,num,customer_nafn&greitt_med=eq.reikningur');
  } catch (e) { lVillur.push('solur'); warnings.push('solur lestur mistókst — Slökkvitæki-kröfur gætu vantað: ' + e.message); }
  try {
    invoices = await sbAll('invoices', 'select=upphaed_total,hofudstoll,status,source,tilvisun,id,kt_greidanda,customer_name,utgafudagur,gjalddagi,greidsla_date&order=id.asc');
  } catch (e) { lVillur.push('invoices'); warnings.push('invoices lestur mistókst — Brunahólf Payday-ógreitt gæti vantað: ' + e.message); }
  try {
    [bokInn, bankInn] = await Promise.all([
      sbAll('bok_bankafaerslur', 'select=id,bokunardagur,motadili,motadili_kt,skyring,skyring_greidslu,tilvisunarnr,upphaed&felag=eq.brunaholf&upphaed=gt.0&order=id.asc'),
      sbAll('bank_transactions', 'select=kt_counterparty,amount,trans_date,text,description&amount=gt.0&order=id.asc'),
    ]);
  } catch (e) { warnings.push('bankafærslur lestur mistókst — krafa sem er greidd í banka gæti talist ógreidd'); }
  try {
    drafts = await sbAll('invoice_drafts', 'select=worksite_name,work_month,total_m_vsk,status,hours_dagvinna,hours_eftirvinna');
  } catch (e) { warnings.push('invoice_drafts lestur mistókst — ósendir reikningar gætu vantað'); }
  try {
    meta = await sbAll('krofur_yfirlit_meta', 'select=inv_key,hidden,paid,sent,done');
  } catch (e) { lVillur.push('krofur_yfirlit_meta'); warnings.push('krofur_yfirlit_meta lestur mistókst — faldar og greiddar kröfur gætu talist með'); }   // mælt 20.12.2026: undir álagi sást þetta ekki og Brunahólf-ógreitt varð ~40 m of hátt
  try {
    // Tímavera: núverandi mánuður + 4 mánuðir á undan (nóg fyrir „eldra"-áunnið).
    const from = ymOf(addMonths(new Date(month + '-01T00:00:00Z'), -4)) + '-01';
    tv = await sbAll('timavera_entries', `select=date,hours,project&date=gte.${from}&date=lt.${mEnd}`);
  } catch (e) { warnings.push('timavera_entries lestur mistókst — áunnið tímagjald gæti vantað'); }
  try {
    // Verkstæðið + Afgreiðslan (ósk Agnars 8.8.): opin verk beint úr verkbeidnir.
    verk = await sbAll('verkbeidnir', 'select=id,num,status,customer,verd&status=in.(received,inprogress,ready)');
  } catch (e) { lVillur.push('verkbeidnir'); warnings.push('verkbeidnir lestur mistókst — verkstæði/afgreiðsla gæti vantað: ' + e.message); }
  try {
    // Skýrslur í vinnslu: reiknað CLIENT-megin í slokkvitaeki-appinu (patch 304 —
    // verðvélin (153) býr þar; endursmíði hér væri drift-gildra) og gefið út í
    // fjarmal_live. Hér er talan aðeins LESIN.
    fjLive = await sbAll('fjarmal_live', 'select=key,kr,n,n2,list,updated_at');
  } catch (e) { warnings.push('fjarmal_live lestur mistókst — skýrslur í vinnslu gæti vantað'); }
  try {
    // 15.12.2026 (Agnar: „þetta á allt að vera samræmt og rétt“): Kröfu yfirlit reiknar „Ósent“ (CG-02) = drög FYRRI mánaða + unnin vinna
    // án draga (þrep 3, reiknað í vafranum) og skrifar töluna í cg_entries (cgPushShared). Fjármála-yfirlit las áður ÖLL drög (líka líðandi
    // mánaðar, sem Kröfu yfirlit telur í Áunnið) og sýndi því aðra tölu undir sama heiti. Nú er talan SÚ SAMA og á Kröfu yfirliti.
    cgRows = await sbAll('cg_entries', 'select=id,value,updated_at&id=in.(CG-02,CG-03,CG-04)');
  } catch (e) { lVillur.push('cg_entries'); warnings.push('cg_entries lestur mistókst — Ósent sýnir aðeins drög liðinna mánaða: ' + e.message); }

  // ── A) Slökkvitæki-kröfur ────────────────────────────────────────────────
  // Reikningar sem á móti þeim hefur verið gefið kredit-nóta eru ekki lengur
  // óuppgerðar kröfur — sía þá út þótt paid_at sé tómt.
  const creditedSolurIds = new Set(solur.filter(s => s.is_credit && s.credit_of).map(s => s.credit_of));
  const A = { thessi_manudur: n0(), eldri: n0(), heildar: n0(), ogreitt_payday: n0(), osendar: n0() };
  for (const s of solur) {
    if (s.paid_at) continue;
    if (s.is_credit) continue;
    if (creditedSolurIds.has(s.id)) continue; // bakfærður með kredit-nótu
    if (s.status && !['final', 'sent'].includes(lc(s.status)) && lc(s.status) !== '') continue; // sleppa void/draft
    const amt = +s.samtals || 0;
    if (amt <= 0) continue;
    const inMonth = (s.created_at || '') >= mStart && (s.created_at || '') < mEnd;
    const num = s.num != null ? String(s.num) : '';
    const item = { label: s.customer_nafn || num || '—', sub: num, kr: Math.round(amt) };
    add(A.heildar, amt, item);
    add(inMonth ? A.thessi_manudur : A.eldri, amt, item);
    if (s.dk_invoice_id) add(A.ogreitt_payday, amt, item);
    if (!s.krafa_sent_at && !s.invoiced_at && !s.dk_invoice_id) add(A.osendar, amt, item);
  }

  // ── B) Brunahólf Payday-ógreitt (tier-1) ─────────────────────────────────
  const metaBy = new Map(meta.map((m) => [m.inv_key, m]));
  const DRAFT_ST = new Set(['drög', 'drog', 'draft']);
  // 24.12.2026: ein regla um ógreitt á öllum síðum (K.utistandandi). Kredit, speglar úr kröfuskrá Landsbankans og greiðslur sem fundust í banka fara frá.
  const B = n0();
  const U = K.utistandandi({ invoices, uppgert: new Set(meta.filter((m) => m.paid || m.hidden).map((m) => m.inv_key)), bok: bokInn, bank: bankInn });
  for (const r of U.ogreitt) add(B, K.medVsk(r), { label: r.customer_name || '—', sub: r.tilvisun != null ? String(r.tilvisun) : '', kr: Math.round(K.medVsk(r)) });

  // ── C1) Ósent — TEKIÐ BEINT ÚR KRÖFU YFIRLITI (ósk Agnars 11.09.2026:
  // „geturðu látið þessa samantölu draga frekar ósent úr kröfuyfirlit").
  //
  // Áður var þrep-2 reglan SKRIFUÐ UPP AFTUR hér, með athugasemd sem bað næsta
  // mann að muna að breyta báðum hliðum. Það entist ekki: 11.09.2026 sagði
  // Kröfu yfirlit 14.854.855 á 15 röðum en þetta spjald 14.996.115 á 16 —
  // austurströnd 2026-07 (141.260 kr) var falin í Kröfu yfirliti en sást hér,
  // því hliðarnar tvær flettu meta upp á ólíkum lyklum.
  //
  // Núna er aðeins EIN heimild: /api/krofu-yfirlit-bru skilar tier2 fullbúnu
  // með `hidden`-merkingunni sem borðið sjálft notar. Við leggjum saman sömu
  // raðir og spjaldið sýnir (allt sem er ekki hidden) — engin endurtekin regla.
  const cutoff = require('../../js/manudir.js').fyrir(3, now);
  const C_osendar = n0();
  const C_prior = n0(), C_cur = n0();    // drög liðinna mánaða (= Ósent í Kröfu yfirliti) · drög líðandi mánaðar (= Áunnið)
  let osent_heimild = 'krofu-yfirlit-bru';
  try {
    const kyRes = await kyPromise;                   // ræst efst — bíður sjaldnast
    if (!kyRes.ok) throw kyRes.e;
    const t2 = kyRes.v.tier2 || {};
    const rows = [];
    for (const d of (t2.debtors || [])) for (const iv of (d.invoices || [])) rows.push(iv);
    if (!rows.length && (t2.n || 0) > 0) throw new Error('tier2 skilaði engum röðum');
    for (const iv of rows) {
      if (iv.hidden || iv.done) continue;            // sama sía og spjaldið
      const amt = +iv.amount || 0;
      if (amt <= 0) continue;
      const lina = {
        label: iv.worksite || iv.customer || '—',
        sub: iv.work_month || (iv.tilvisun != null ? 'drög ' + iv.tilvisun : 'drög'),
        kr: Math.round(amt),
      };
      add(C_osendar, amt, lina);
      // Sama skipting og splitMon í Kröfu yfirliti: work_month >= líðandi mánuður → Áunnið; allt annað (líka án mánaðar) → Ósent.
      add(iv.work_month && String(iv.work_month) >= month ? C_cur : C_prior, amt, { ...lina });
    }
    // Sundurliðunin að ofan er okkar lesning á röðunum; SJÁLF TALAN kemur frá
    // Kröfu yfirliti sjálfu. Þannig getur spjaldið ekki rekið frá borðinu þótt
    // þrep-2 reglan breytist þar — það er einmitt það sem gerðist áður.
    if (t2.total != null) C_osendar.kr = Math.round(+t2.total || 0);
    if (t2.n != null) C_osendar.n = +t2.n || 0;
    // „Sent í bókun" er farið úr tier2 og situr í tier1 (bidur_porun) þar til krafan parast.
    // Sama upphæð á heima í ógreiddu hér, annars hverfur hún úr báðum spjöldum.
    const t1 = kyRes.v.tier1 || {};
    for (const d of (t1.debtors || [])) for (const iv of (d.invoices || [])) {
      if (!iv.bidur_porun || iv.hidden || iv.done) continue;
      const amt = +iv.amount || 0;
      if (amt <= 0) continue;
      add(B, amt, { label: iv.worksite || iv.customer || '—', sub: (iv.work_month || 'sent í bókun') + ' · bíður pörunar', kr: Math.round(amt) });
    }
  } catch (e) {
    // Kröfu yfirlit náðist ekki — fallum aftur á gömlu staðbundnu regluna svo
    // spjaldið standi ekki tómt, en SEGJUM frá: talan getur þá vikið frá CG-02.
    osent_heimild = 'staðbundin varaleið'; lVillur.push('Kröfu yfirlit (ósent)');
    warnings.push('Ósent: náði ekki í Kröfu yfirlit (' + e.message + ') — reiknað staðbundið, getur vikið frá CG-02.');
    C_osendar.kr = 0; C_osendar.n = 0; C_osendar.list = [];
    for (const d of drafts) {
      const wm = String(d.work_month || '');
      const amt = +d.total_m_vsk || 0;
      if (lc(d.status) === 'skipped') continue;
      if (amt <= 0 || wm < cutoff) continue;
      const mt = metaBy.get(`draftinv|${d.worksite_name}|${wm}`) || {};
      if (mt.paid || mt.hidden || mt.done) continue;
      if (mt.sent) { add(B, amt, { label: d.worksite_name || '—', sub: wm + ' · sent í bókun', kr: Math.round(amt) }); continue; }
      add(C_osendar, amt, { label: d.worksite_name || '—', sub: wm, kr: Math.round(amt) });
    }
    for (const r of invoices) {
      const st = lc(r.status);
      if (!DRAFT_ST.has(st)) continue;
      const amt = +r.upphaed_total || +r.hofudstoll || 0;
      if (amt <= 0) continue;
      const mt = metaBy.get(`${r.source || 'x'}|${r.tilvisun || r.id}`) || {};
      if (mt.paid || mt.hidden) continue;
      add(C_osendar, amt, { label: r.customer_name || '—', sub: r.tilvisun != null ? 'drög ' + r.tilvisun : 'drög', kr: Math.round(amt) });
    }
  }
  C_osendar.heimild = osent_heimild;

  // ── C2/D) Tímavera-áunnið (klst × taxti) — rukkanlegir verkstaðir ─────────
  const tvByMonth = {}; // 'YYYY-MM' → klst
  const tvByMonthProj = {}; // 'YYYY-MM' → { project → klst }
  for (const e of tv) {
    if (NON_BILLABLE.test(e.project || '')) continue;
    const ym = String(e.date || '').slice(0, 7);
    if (!ym) continue;
    const h = +e.hours || 0;
    tvByMonth[ym] = (tvByMonth[ym] || 0) + h;
    const proj = String(e.project || '—').trim() || '—';
    (tvByMonthProj[ym] || (tvByMonthProj[ym] = {}))[proj] = (tvByMonthProj[ym][proj] || 0) + h;
  }
  // Per-project listi mánaðar (klst × taxti), raðað eftir kr, cap 300.
  const projList = (ym) => {
    const m = tvByMonthProj[ym] || {};
    const list = Object.keys(m).map((p) => ({ label: p, sub: (Math.round(m[p] * 100) / 100) + ' klst', kr: Math.round(m[p] * taxti) }));
    list.sort((a, b) => b.kr - a.kr);
    return list.length > 300 ? list.slice(0, 300) : list;
  };
  const D = { klst: Math.round((tvByMonth[month] || 0) * 100) / 100, kr: Math.round((tvByMonth[month] || 0) * taxti), list: projList(month) };
  // 18.09.2026: hluti manadarins er THEGAR i drogum (Osent) eda sendum krofum (Payday).
  // An fradrattar taldist su vinna tvisvar i heildarpipunni (1,12 m i sept. 2026).
  // Vistadar klst a drogum manadarins dragast thvi fra i grand_total; spjaldid synir afram brutto.
  let iDrogumKlst = 0;
  for (const dr of drafts) {
    if (String(dr.work_month || '') !== month) continue;
    if (['skipped', 'merged', 'void'].includes(lc(dr.status))) continue;
    if (NON_BILLABLE.test(dr.worksite_name || '')) continue;
    iDrogumKlst += (+dr.hours_dagvinna || 0) + (+dr.hours_eftirvinna || 0);
  }
  iDrogumKlst = Math.min(iDrogumKlst, tvByMonth[month] || 0);
  D.i_drogum_klst = Math.round(iDrogumKlst * 100) / 100;
  D.i_drogum_kr = Math.round(iDrogumKlst * taxti);
  D.netto_kr = D.kr - D.i_drogum_kr;
  const tvEldriMonths = Object.keys(tvByMonth).filter((m) => m < month).sort();
  const timavera_eldri = {
    klst: Math.round(tvEldriMonths.reduce((s, m) => s + tvByMonth[m], 0) * 100) / 100,
    kr: Math.round(tvEldriMonths.reduce((s, m) => s + tvByMonth[m] * taxti, 0)),
    per_month: tvEldriMonths.map((m) => ({ month: m, klst: Math.round(tvByMonth[m] * 100) / 100, kr: Math.round(tvByMonth[m] * taxti), list: projList(m) })),
  };

  // ── A3) Verkstæðið (Verkröð) + Afgreiðslan (tilbúið ósótt) ────────────────
  // Verk = verkbeidnir; tæki = lifandi verklidur (status≠'eytt' — sama regla og
  // Verkröðin telur, patch 78). Virði per verk: samtals á tengdu sölunni
  // (num án -V-viðskeytis, sama parent-regla og pickup-checkout patch 121),
  // annars verkbeidnir.verd. AÐEINS til sýnis — fer EKKI í grand_total (ósótt
  // reikningssala er þegar inni í A.heildar, annað væri tvítalið).
  const VERKST = { kr: 0, n: 0, n2: 0, list: [] };
  const AFGR = { kr: 0, n: 0, n2: 0, list: [] };
  if (verk.length) {
    const ids = verk.map((j) => j.id).filter((x) => x != null);
    const liveUnits = {}; // job_id → n
    for (let i = 0; i < ids.length; i += 80) {
      try {
        const chunk = await sbAll('verklidur', `select=job_id,status&job_id=in.(${ids.slice(i, i + 80).join(',')})`);
        for (const u of chunk) { if (lc(u.status) !== 'eytt') liveUnits[u.job_id] = (liveUnits[u.job_id] || 0) + 1; }
      } catch (e) { warnings.push('verklidur lestur mistókst — tækjafjöldi gæti vantað'); break; }
    }
    const parentNum = (n) => String(n || '').replace(/-V\d+$/, '');
    const nums = [...new Set(verk.map((j) => parentNum(j.num)).filter(Boolean))];
    const saleByNum = new Map();
    for (let i = 0; i < nums.length; i += 60) {
      try {
        // encodeURIComponent á hvert gildi — verk-númer geta borið '#' sem
        // myndi annars klippa query-strenginn í sundur.
        const chunk = await sbAll('solur', `select=num,samtals&num=in.(${nums.slice(i, i + 60).map((n) => encodeURIComponent('"' + n + '"')).join(',')})`);
        for (const s of chunk) saleByNum.set(String(s.num), +s.samtals || 0);
      } catch (e) { /* verd-fallback dugar */ }
    }
    // verd = HLUTUR þessa verks (sannreynt 8.8.: R-000663-V1+V2 verd 8410+5200
    // = samtals 13610 á foreldrasölunni). Salan sjálf (samtals) er heild allra
    // systkiniverkanna — hún er aðeins notuð sem fallback, deilt jafnt, þegar
    // verd vantar. Annars tvíteldist salan á hverju verki.
    const sibs = {}; // parent → fjöldi verka
    for (const j of verk) { const p = parentNum(j.num); sibs[p] = (sibs[p] || 0) + 1; }
    for (const j of verk) {
      const target = lc(j.status) === 'ready' ? AFGR : VERKST;
      const taeki = liveUnits[j.id] || 0;
      if (lc(j.status) !== 'ready' && taeki === 0) continue; // öll tæki eydd → dettur af borðinu (regla Verkraðar)
      const p = parentNum(j.num);
      const kr = +j.verd > 0 ? +j.verd : (saleByNum.get(p) || 0) / (sibs[p] || 1);
      target.n += 1; target.n2 += taeki; target.kr += Math.round(kr);
      target.list.push({ label: j.customer || j.num || '—', sub: taeki + ' tæki', kr: Math.round(kr) });
    }
  }

  // ── A4) Skýrslur í vinnslu (úr fjarmal_live, gefið út af patch 304) ───────
  const fjRow = fjLive.find((r) => r.key === 'skyrslur_i_vinnslu');
  const SKYRSLUR = fjRow
    ? { kr: Math.round(+fjRow.kr || 0), n: +fjRow.n || 0, list: Array.isArray(fjRow.list) ? fjRow.list : [], updated_at: fjRow.updated_at || null }
    : null;

  // Raða + cap-a alla bucket-lista (kr desc, max 300).
  [A.thessi_manudur, A.eldri, A.heildar, A.ogreitt_payday, A.osendar, B, C_osendar, C_prior, C_cur, VERKST, AFGR].forEach(finalize);

  // „Ósent“ eins og Kröfu yfirlit sýnir það (CG-02). Talan kemur úr cg_entries (skrifuð af Kröfu yfirliti sjálfu); sundurliðunin er drög liðinna
  // mánaða héðan + mismunurinn = unnin vinna án draga (þrep 3, sem aðeins vafrinn getur reiknað). Vanti töluna, eða sé hún minni en drögin
  // (þá er hún eldri en drögin), er sagt frá því og aðeins drögin sýnd — aldrei gömul tala sem lítur út eins og ný.
  const cgNum = (id) => { const r = cgRows.find((x) => x.id === id); return r && isFinite(+r.value) ? { kr: Math.round(+r.value), updated_at: r.updated_at || null } : null; };
  const cg2 = cgNum('CG-02');
  let BRU_OSENT;
  if (cg2 && cg2.kr >= C_prior.kr) {
    const rest = cg2.kr - C_prior.kr;
    BRU_OSENT = {
      kr: cg2.kr, n: C_prior.n, heimild: 'kroufu-yfirlit-cg02', updated_at: cg2.updated_at,
      drog_kr: C_prior.kr, vinna_an_draga_kr: rest, aunnid_drog_kr: C_cur.kr, aunnid_drog_n: C_cur.n,
      list: rest > 0 ? C_prior.list.concat([{ label: 'Unnin vinna án draga (Tímavera / Landspítalinn)', sub: 'liðnir mánuðir · reiknað í Kröfu yfirliti', kr: rest }]) : C_prior.list,
    };
  } else {
    if (cg2) warnings.push('Ósent: talan í Kröfu yfirliti (' + cg2.kr + ' kr) er lægri en drög liðinna mánaða (' + C_prior.kr + ' kr) — hún er eldri en drögin. Opnaðu Kröfu yfirlit til að endurreikna.');
    else warnings.push('Ósent: Kröfu yfirlit hefur ekki skrifað töluna (CG-02) — sýni aðeins drög liðinna mánaða, vinna án draga vantar.');
    BRU_OSENT = {
      kr: C_prior.kr, n: C_prior.n, heimild: 'adeins-drog', updated_at: null,
      drog_kr: C_prior.kr, vinna_an_draga_kr: null, aunnid_drog_kr: C_cur.kr, aunnid_drog_n: C_cur.n, list: C_prior.list,
    };
  }


  // „Á leiðinni inn“ — SAMANTEKTIN EFST (Agnar 20.12.2026: „samantekt efst fyrir bæði félögin og heildartöluna … ætti að matcha við yfirlitið
  // á þjónustuborðinu“). Sömu fjórir liðir og „Á leiðinni inn“ á Þjónustuborðinu (slokkvitaeki yfirsyn.cjs), allt m. vsk, og SAMA flokkun:
  //   SL = ógreitt + ósent (Payday/sölur)   BH = ógreitt + ósent (CG-02) + Áunnið í mánuðinum (CG-03 af Kröfu yfirliti)
  //   Ósótt tæki (tilbúin í Afgreiðslu) er hvorki lagt á SL né BH á Þjónustuborðinu — hér er það sér lína svo hver tala finnist þar.
  // Áunnið er CG-03, EKKI Áunnið-spjöldin (Tímavera/NLSH) — þau eru önnur mæling og leggjast ekki við. Vanti CG-03 er það ómælt og
  // heildin merkt ófullkomin (aldrei 0); eldri en sólarhringur er merkt eins og á Þjónustuborðinu. Brást einhver lestur (lVillur)
  // er heildin ómæld með ástæðu. Mælt 20.12.2026 á lifandi gögnum í EINU kalli: allir fjórir liðir = /api/yfirsyn (BH-ósent ±1 kr námundun) — en
  // reglurnar eru tvær aðskildar útfærslur (BH-ósent, Payday-drög á SL, ósótt), svo „sama tala“ er mæling, ekki trygging; munur_bord_kr segir frá BH-ósent.
  const cg3 = cgNum('CG-03');
  const cg3Aldur = cg3 && cg3.updated_at ? Math.round((Date.now() - Date.parse(cg3.updated_at)) / 36e5 * 10) / 10 : null;
  const cg4 = cgNum('CG-04');   // „BH samtals í pípunni“ úr Kröfu yfirliti — óháð athugun á allri Brunahólfs-hliðinni
  const L_SL = A.ogreitt_payday.kr + A.osendar.kr;
  const L_BH = B.kr + BRU_OSENT.kr + (cg3 ? cg3.kr : 0);
  const LEIDINNI = {
    sl: { ogreitt: A.ogreitt_payday.kr, ogreitt_n: A.ogreitt_payday.n, osent: A.osendar.kr, osent_n: A.osendar.n, samtals: L_SL },
    bh: {
      ogreitt: B.kr, ogreitt_n: B.n, osent: BRU_OSENT.kr, osent_n: BRU_OSENT.n, osent_heimild: BRU_OSENT.heimild,
      aunnid: cg3 ? cg3.kr : null, aunnid_updated_at: cg3 ? cg3.updated_at : null, aunnid_aldur_klst: cg3Aldur, aunnid_gamalt: !!(cg3Aldur != null && cg3Aldur > 24),
      samtals: L_BH,
    },
    osott: { kr: AFGR.kr, n: AFGR.n, n2: AFGR.n2 },
    alls: L_SL + L_BH + AFGR.kr,
    ofullkomid: !cg3 || lVillur.length > 0,
    villur: lVillur.slice(),
    // Víkur Brunahólfs-talan hér frá CG-04 (sem Kröfu yfirlit skrifaði) um meira en 1 kr er eitthvað ósamstætt — nýtt gagn síðan CG-04 var skrifað eða hálflesið svar.
    // Þá segir síðan það beint í stað „sama tala“; talan sjálf er áfram sýnd (villur fela hana).
    cg04: cg4 ? { kr: cg4.kr, munur: L_BH - cg4.kr, aldur_klst: cg4.updated_at ? Math.round((Date.now() - Date.parse(cg4.updated_at)) / 36e5 * 10) / 10 : null } : null,
    // Þjónustuborðið (yfirsyn.cjs) telur í BH-ósent aðeins DRÖG liðinna mánaða; CG-02 telur líka unna vinnu án draga. Mismunurinn (>1 kr, þ.e. meira en
    // námundun) er sú vinna — hún er í þessari tölu en ekki á borðinu, og borðið sjálft merkir hana „víkur“. Núll þegar tölurnar eru sömu.
    munur_bord_kr: (BRU_OSENT.vinna_an_draga_kr > 1 ? BRU_OSENT.vinna_an_draga_kr : 0),
  };

  // timavera_eldri er brúttó (klst × taxti) og dregur ekki frá það sem þegar er
  // rukkað/sent — gaf ranga (of háa) mynd í Heildar-pípunni, því tekið út 2026-08-08.
  // Áfram skilað í svarinu til upplýsinga, bara ekki summað inn í grand_total.
  const grand_total = A.heildar.kr + B.kr + C_osendar.kr + D.netto_kr;

  return json(200, {
    generated_at: new Date().toISOString(),
    month, taxti_mvsk: taxti,
    slokk: A,
    slokk_verkstaedi: VERKST,
    slokk_afgreidsla_osott: AFGR,
    skyrslur_i_vinnslu: SKYRSLUR,
    bru_payday_ogreitt: B,
    bru_osendar: C_osendar,
    bru_osent_ky: BRU_OSENT,
    leidinni: LEIDINNI,
    timavera_eldri,
    timavera_manudur: D,
    grand_total,
    warnings,
  });
};

function n0() { return { kr: 0, n: 0, list: [] }; }
function add(o, amt, item) { o.kr += Math.round(amt); o.n += 1; if (item) o.list.push(item); }
function finalize(o) { if (o && Array.isArray(o.list)) { o.list.sort((a, b) => b.kr - a.kr); if (o.list.length > 300) o.list = o.list.slice(0, 300); } return o; }
function ymOf(d) { return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; }
function addMonths(d, k) { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + k); return x; }
function cors() { return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type' }; }
function json(s, p) { return resp(s, JSON.stringify(p), { 'content-type': 'application/json', ...cors() }); }
function resp(statusCode, body, headers) { return { statusCode, headers, body }; }

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'fjarmal-yfirlit' }); }
