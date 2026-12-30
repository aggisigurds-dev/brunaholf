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
//   D) Unnir tímar: Tímavera-tímagjald ÞESSA mánaðar (klst × dagvinnutaxti m/vsk).
//
//   grand_total = A.heildar + B + C(osendar) + D
//   (A.heildar inniheldur nú þegar payday+osendar undirmengin — ekki tvítalið.)
//   C(timavera_eldri) er reiknað og skilað í svarinu til upplýsinga en EKKI
//   summað inn — brúttó tala sem dregur ekki frá þegar rukkað, gaf ranga
//   (of háa) heildar-pípu (sjá verkefnalisti 2026-08-08).
//
// GET /api/fjarmal-yfirlit[?month=YYYY-MM]  → JSON (service role, read-only).

const K = require('./_krofu-flokkun');
const { saekjaTvisvar } = require('./_lestur');
const L = require('./_leidinni.cjs');   // EIN regla um „Á leiðinni inn“, sama skrá og yfirsyn.cjs notar í slokkvitaeki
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

// Sótt allt með Range-blaðsíðun (PostgREST hámark 1000 per kall). qs verður að bera order á einkvæmum lykli ef raðirnar geta orðið
// fleiri en 1000: án þess getur röð lent á tveimur síðum eða engri.
async function sbAll(table, qs) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const r = await saekjaTvisvar(`${SUPABASE_URL}/rest/v1/${table}?${qs}`, {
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

  // „Ósent" (C1) kemur úr Kröfu yfirliti — RÆST STRAX svo kallið liggi samhliða
  // Supabase-lestrunum hér að neðan og bæti engum biðtíma við svartímann.
  // `.then(ok, err)` strax svo þetta verði aldrei óhöndluð höfnun þótt C1 falli.
  const kyPromise = (async () => {
    // Eigin host fyrst svo deploy-preview prófi SJÁLFA sig en ekki framleiðslu.
    const host = (event.headers && (event.headers.host || event.headers.Host)) || '';
    const base = host ? `https://${host}` : (process.env.URL || process.env.DEPLOY_URL || '');
    if (!base) throw new Error('fann ekki grunnslóð');
    const r = await saekjaTvisvar(`${base}/api/krofu-yfirlit-bru`, { headers: { 'cache-control': 'no-store' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (j && j.error) throw new Error(j.error);
    // Kröfu yfirlit svarar 200 þótt eigin lestur þess bregðist (síðan þar sýnir viðvörun). Hér væri talan röng: án verkstaðakortsins
    // leggjast greidd drög ofan á ógreitt (mælt 24.12.2026: 13,6 m í stað 5,97 m).
    if (!j || !j.tier1 || !j.tier2) throw new Error('óvænt snið');
    if ((j.brast || []).length) throw new Error('las ekki ' + j.brast.join(', '));
    return j;
  })().then(v => ({ ok: true, v }), e => ({ ok: false, e }));

  // Allir lestrar samhliða (24.12.2026): þeir fóru áður hver á eftir öðrum og svarið tók 2–4 s.
  // Bregðist lestur er engu svarað nema villunni: talan yrði annaðhvort of lág (reikningar vantar), of há (greitt eða falið telst með)
  // eða 0 sem lítur út eins og mæling. Mælt 20.12.2026: krofur_yfirlit_meta brást og ógreitt Brunahólfs varð tugum milljóna of hátt.
  const BRAST = [];
  const les = (heiti, loford) => loford.catch((e) => { BRAST.push(heiti); console.warn('[fjarmal-yfirlit]', heiti, e && e.message); return []; });
  const svaraVillu = () => json(503, { error: 'Náði ekki að lesa ' + BRAST.join(', ') + '. Engin tala er sýnd því hún yrði röng. Reyndu aftur eftir augnablik.', brast: BRAST });
  const tvFra = ymOf(addMonths(new Date(month + '-01T00:00:00Z'), -4)) + '-01';   // núverandi mánuður + 4 á undan (nóg fyrir „eldra"-áunnið)
  const [solur, maSendaRadir, paydayDrog, invoices, bokInn, bankInn, meta, drafts, tv, verk, fjLive, cgRows] = await Promise.all([
    les('sölur Slökkvitækis', sbAll('solur', 'select=id,samtals,greitt_med,paid_at,krafa_sent_at,invoiced_at,dk_invoice_id,is_credit,credit_of,created_at,status,num,customer_nafn&greitt_med=eq.reikningur&order=id.asc')),
    // 25.12.2026 (verk f6da76ab): krafa á bið er ekki „ósend“ — sama sýn og Kröfu yfirlit Slökkvitækja (CG-S02), Þjónustuborðið og Rekstrarreikningur.
    les('kröfur sem má senda', sbAll('v_krafa_ekki_send_adgerd', 'select=num&order=num.asc')),
    // Reikningur sem er enn drög í Payday hefur ekki farið til kúnnans: ekki „ógreiddur“ (sama og Kröfu yfirlit Slökkvitækja og Þjónustuborðið).
    // 25.12.2026: felld eða kreditfærð í Payday er ekki heldur krafa (R-000418, 39.638 kr. taldist ógreidd hér en ekki á Kröfu yfirliti).
    les('drög og felldar kröfur Slökkvitækis í Payday', sbAll('payday_invoices_slokk', 'select=payday_id&status=in.(DRAFT,CANCELLED,CREDIT)&order=payday_id.asc')),
    les('reikninga Brunahólfs', sbAll('invoices', 'select=upphaed_total,hofudstoll,status,source,tilvisun,id,kt_greidanda,customer_name,utgafudagur,gjalddagi,greidsla_date&order=id.asc')),
    les('bankafærslur', sbAll('bok_bankafaerslur', 'select=id,bokunardagur,motadili,motadili_kt,skyring,skyring_greidslu,tilvisunarnr,upphaed&felag=eq.brunaholf&upphaed=gt.0&order=id.asc')),
    les('eldri bankafærslur', sbAll('bank_transactions', 'select=kt_counterparty,amount,trans_date,text,description&amount=gt.0&order=id.asc')),
    les('merkingar á kröfum (greitt, falið)', sbAll('krofur_yfirlit_meta', 'select=inv_key,hidden,paid,sent,done&order=inv_key.asc')),
    les('reikningsdrög', sbAll('invoice_drafts', 'select=worksite_name,work_month,total_m_vsk,status,hours_dagvinna,hours_eftirvinna&order=id.asc')),
    les('tímafærslur', sbAll('timavera_entries', `select=date,hours,project&date=gte.${tvFra}&date=lt.${mEnd}&order=id.asc`)),
    // Verkstæðið + Afgreiðslan (ósk Agnars 8.8.): opin verk beint úr verkbeidnir.
    les('verkbeiðnir', sbAll('verkbeidnir', 'select=id,num,status,customer,verd&status=in.(received,inprogress,ready)&eytt_at=is.null&order=id.asc')),
    // Skýrslur í vinnslu: reiknað CLIENT-megin í slokkvitaeki-appinu (patch 304 —
    // verðvélin (153) býr þar; endursmíði hér væri drift-gildra) og gefið út í
    // fjarmal_live. Hér er talan aðeins LESIN.
    les('skýrslur í vinnslu', sbAll('fjarmal_live', 'select=key,kr,n,n2,list,updated_at')),
    // 15.12.2026 (Agnar: „þetta á allt að vera samræmt og rétt“): Kröfu yfirlit reiknar „Ósent“ (CG-02) = drög FYRRI mánaða + unnin vinna
    // án draga (þrep 3, reiknað í vafranum) og skrifar töluna í cg_entries (cgPushShared). Fjármála-yfirlit las áður ÖLL drög (líka líðandi
    // mánaðar, sem Kröfu yfirlit telur í Áunnið) og sýndi því aðra tölu undir sama heiti. Nú er talan SÚ SAMA og á Kröfu yfirliti.
    les('tölur Kröfu yfirlits', sbAll('cg_entries', 'select=id,value,updated_at&id=in.(CG-02,CG-03,CG-04)')),
  ]);
  if (BRAST.length) return svaraVillu();

  // ── A) Slökkvitæki-kröfur ────────────────────────────────────────────────
  // Reikningar sem á móti þeim hefur verið gefið kredit-nóta eru ekki lengur
  // óuppgerðar kröfur — sía þá út þótt paid_at sé tómt.
  const creditedSolurIds = new Set(solur.filter(s => s.is_credit && s.credit_of).map(s => s.credit_of));
  const A = { thessi_manudur: n0(), eldri: n0(), heildar: n0(), ogreitt_payday: n0(), osendar: n0(), osendar_bid: n0() };
  const slokk = L.sl(solur, { drogIds: new Set(paydayDrog.map((p) => String(p.payday_id))), maSenda: new Set(maSendaRadir.map((r) => String(r.num))) });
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
  }
  // Ógreitt og ósent: reglan er í _leidinni.cjs (sl), ein fyrir bæði kerfin.
  for (const [fata, radir] of [[A.ogreitt_payday, slokk.ogreitt], [A.osendar, slokk.osent], [A.osendar_bid, slokk.osent_bid]]) {
    fata.kr = L.summa(radir, (s) => s.samtals); fata.n = radir.length;
    fata.list = radir.map((s) => ({ label: s.customer_nafn || (s.num != null ? String(s.num) : '') || '—', sub: s.num != null ? String(s.num) : '', kr: Math.round(+s.samtals || 0) }));
  }

  // ── B) Brunahólf Payday-ógreitt (tier-1) ─────────────────────────────────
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
  const C_osendar = n0();
  const C_prior = n0(), C_cur = n0();    // drög liðinna mánaða (= Ósent í Kröfu yfirliti) · drög líðandi mánaðar (= Áunnið)
  const osent_heimild = 'krofu-yfirlit-bru';
  try {
    const kyRes = await kyPromise;                   // ræst efst — bíður sjaldnast
    if (!kyRes.ok) throw kyRes.e;
    const t2 = kyRes.v.tier2 || {};
    const rows = [];
    for (const d of (t2.debtors || [])) for (const iv of (d.invoices || [])) rows.push(iv);
    if (!rows.length && (t2.n || 0) > 0) throw new Error('tier2 skilaði engum röðum');
    // Skiptingin í liðna mánuði (Ósent) og líðandi (Áunnið) og sían á falið/klárað: _leidinni.cjs (bh), sama og Þjónustuborðið.
    const bh = L.bh(kyRes.v, month), nuna = new Set(bh.drog_nuna);
    for (const iv of bh.drog_fyrri.concat(bh.drog_nuna)) {
      const amt = +iv.amount || 0;
      if (amt <= 0) continue;
      const lina = {
        label: iv.worksite || iv.customer || '—',
        sub: iv.work_month || (iv.tilvisun != null ? 'drög ' + iv.tilvisun : 'drög'),
        kr: Math.round(amt),
      };
      add(C_osendar, amt, lina);
      add(nuna.has(iv) ? C_cur : C_prior, amt, { ...lina });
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
    // 24.12.2026: hér var varaleið sem reiknaði ósent sjálf og lagði „sent í bókun“-drög ofan á ógreitt, líka þau sem voru þegar orðin að
    // reikningi. Mælt á raungögnum: ógreitt Brunahólfs 47,99 m í stað 5,97 m. Svari Kröfu yfirlit ekki er engin tala sýnd.
    console.warn('[fjarmal-yfirlit] Kröfu yfirlit', e && e.message);
    return json(503, { error: 'Náði ekki í Kröfu yfirlit. Engin tala er sýnd því hún yrði röng. Reyndu aftur eftir augnablik.', brast: ['Kröfu yfirlit'] });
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
        const chunk = await sbAll('verklidur', `select=job_id,status&eytt_at=is.null&job_id=in.(${ids.slice(i, i + 80).join(',')})`);
        for (const u of chunk) { if (lc(u.status) !== 'eytt') liveUnits[u.job_id] = (liveUnits[u.job_id] || 0) + 1; }
      } catch (e) { BRAST.push('tæki á verkbeiðnum'); break; }   // án þeirra teldist verk á verkstæði ekki með
    }
    const parentNum = L.foreldri;
    const nums = [...new Set(verk.map((j) => parentNum(j.num)).filter(Boolean))];
    const saleByNum = new Map();
    for (let i = 0; i < nums.length; i += 60) {
      try {
        // encodeURIComponent á hvert gildi — verk-númer geta borið '#' sem
        // myndi annars klippa query-strenginn í sundur.
        const chunk = await sbAll('solur', `select=num,samtals&num=in.(${nums.slice(i, i + 60).map((n) => encodeURIComponent('"' + n + '"')).join(',')})`);
        for (const s of chunk) saleByNum.set(String(s.num), +s.samtals || 0);
      } catch (e) { BRAST.push('sölur á bak við verkbeiðnir'); break; }
    }
    if (BRAST.length) return svaraVillu();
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
      const kr = L.verkKr(j, sibs, saleByNum);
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
  [A.thessi_manudur, A.eldri, A.heildar, A.ogreitt_payday, A.osendar, A.osendar_bid, B, C_osendar, C_prior, C_cur, VERKST, AFGR].forEach(finalize);

  // „Ósent“ eins og Kröfu yfirlit sýnir það (CG-02). Talan kemur úr cg_entries (skrifuð af Kröfu yfirliti sjálfu); sundurliðunin er drög liðinna
  // mánaða héðan + mismunurinn = unnin vinna án draga (þrep 3, sem aðeins vafrinn getur reiknað). Vanti töluna, eða sé hún minni en drögin
  // (þá er hún eldri en drögin), er sagt frá því og aðeins drögin sýnd — aldrei gömul tala sem lítur út eins og ný.
  const cgNum = (id) => L.cg(cgRows, id, month);
  // MÁNAÐAMÓT (25.12.2026): 1. janúar færast desemberdrögin úr Áunnið yfir í Ósent, en CG-tölurnar eru frá desember þar til Kröfu yfirlit er
  // opnað. Ósent með drögunum + gamla Áunnið teldi þau tvisvar (mælt: 4,6 m). Tala sem var skráð í fyrri mánuði gildir því ekki.
  const fyrriMan = (x) => !!(x && x.fyrri_manudur);
  const cg2 = cgNum('CG-02');
  const osentBh = L.osentBh(C_prior.kr, cg2);
  let BRU_OSENT;
  if (osentBh.heimild === 'cg02') {
    const rest = osentBh.vinna_an_draga_kr;
    BRU_OSENT = {
      kr: cg2.kr, n: C_prior.n, heimild: 'kroufu-yfirlit-cg02', updated_at: cg2.updated_at,
      drog_kr: C_prior.kr, vinna_an_draga_kr: rest, aunnid_drog_kr: C_cur.kr, aunnid_drog_n: C_cur.n,
      list: rest > 0 ? C_prior.list.concat([{ label: 'Unnin vinna án draga (Tímavera / Landspítalinn)', sub: 'liðnir mánuðir · reiknað í Kröfu yfirliti', kr: rest }]) : C_prior.list,
    };
  } else {
    if (fyrriMan(cg2)) warnings.push('Ósent: talan í Kröfu yfirliti er frá fyrri mánuði — sýni aðeins drög liðinna mánaða. Opnaðu Kröfu yfirlit til að endurreikna.');
    else if (cg2) warnings.push('Ósent: talan í Kröfu yfirliti (' + cg2.kr + ' kr) er lægri en drög liðinna mánaða (' + C_prior.kr + ' kr) — hún er eldri en drögin. Opnaðu Kröfu yfirlit til að endurreikna.');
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
  // Áunnið er CG-03, EKKI spjöldin „Unnir tímar“ og „Unnið á Landspítala“ (Tímavera/NLSH) — þau eru önnur mæling og leggjast ekki við. Vanti CG-03 er það ómælt og
  // heildin merkt ófullkomin (aldrei 0); eldri en sólarhringur er merkt eins og á Þjónustuborðinu.
  // Mælt 20.12.2026 á lifandi gögnum í EINU kalli: allir fjórir liðir = /api/yfirsyn (BH-ósent ±1 kr námundun) — en
  // frá 25.12.2026 er reglan ein (_leidinni.cjs, sama skrá í báðum repóum), svo „sama tala“ er trygging á meðan bæði lesa sömu gögn.
  const cg3Skrad = cgNum('CG-03'), cg3Fyrri = fyrriMan(cg3Skrad);
  const cg3 = cg3Fyrri ? null : cg3Skrad;
  if (cg3Fyrri) warnings.push('Áunnið: talan í Kröfu yfirliti er frá fyrri mánuði og þau drög eru nú í Ósent. Opnaðu Kröfu yfirlit til að reikna Áunnið upp á nýtt.');
  const cg3Aldur = cg3 && cg3.updated_at ? Math.round((Date.now() - Date.parse(cg3.updated_at)) / 36e5 * 10) / 10 : null;
  const cg4 = cgNum('CG-04');   // „BH samtals í pípunni“ úr Kröfu yfirliti — óháð athugun á allri Brunahólfs-hliðinni
  const L_SL = A.ogreitt_payday.kr + A.osendar.kr;
  const L_BH = B.kr + BRU_OSENT.kr + (cg3 ? cg3.kr : 0);
  const LEIDINNI = {
    sl: { ogreitt: A.ogreitt_payday.kr, ogreitt_n: A.ogreitt_payday.n, osent: A.osendar.kr, osent_n: A.osendar.n, osent_bid: A.osendar_bid.kr, osent_bid_n: A.osendar_bid.n, samtals: L_SL },
    bh: {
      ogreitt: B.kr, ogreitt_n: B.n, osent: BRU_OSENT.kr, osent_n: BRU_OSENT.n, osent_heimild: BRU_OSENT.heimild,
      aunnid: cg3 ? cg3.kr : null, aunnid_updated_at: cg3 ? cg3.updated_at : null, aunnid_aldur_klst: cg3Aldur, aunnid_gamalt: !!(cg3Aldur != null && cg3Aldur > 24), aunnid_fyrri_manudur: cg3Fyrri,
      samtals: L_BH,
    },
    osott: { kr: AFGR.kr, n: AFGR.n, n2: AFGR.n2 },
    alls: L.samtals({ sl_ogreitt: A.ogreitt_payday.kr, sl_osent: A.osendar.kr, bh_ogreitt: B.kr, bh_osent: BRU_OSENT.kr, bh_aunnid: cg3 ? cg3.kr : null, osott: AFGR.kr }).kr,
    ofullkomid: !cg3,
    villur: [],   // brestur skilar 503 frá 24.12.2026; reiturinn stendur fyrir lesendur sem athuga hann
    // Víkur Brunahólfs-talan hér frá CG-04 (sem Kröfu yfirlit skrifaði) um meira en 1 kr er eitthvað ósamstætt — nýtt gagn síðan CG-04 var skrifað eða hálflesið svar.
    // Þá segir síðan það beint í stað „sama tala“; talan sjálf er áfram sýnd (villur fela hana).
    cg04: cg4 ? { kr: cg4.kr, munur: L_BH - cg4.kr, aldur_klst: cg4.updated_at ? Math.round((Date.now() - Date.parse(cg4.updated_at)) / 36e5 * 10) / 10 : null } : null,
    // Þjónustuborðið telur sömu tölu frá 25.12.2026 (L.osentBh í báðum kerfum), svo munurinn er enginn. Reiturinn stendur fyrir síðuna sem les hann.
    munur_bord_kr: 0,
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
