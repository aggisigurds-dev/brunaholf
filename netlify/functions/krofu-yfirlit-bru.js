// krofu-yfirlit-bru.js — Kröfu yfirlit (þrepaskipt) fyrir Brunahólf.
//
//   GET /api/krofu-yfirlit-bru
//     → { generated_at, newest_timavera, tier1, tier2, draftKeys, poranir, greitt }
//   POST /api/krofu-yfirlit-bru  { action:'para'|'aftengja', drafts, invoice_id }  — sjá _krofu-porun.js
//
// Þrepaskipt kröfu-yfirlit í Slökkvitæki-stíl. Þessi endapunktur skilar tveimur
// efstu þrepunum (þriðja þrepið — óinnvoiceaðir Tímavera-tímar — er reiknað í
// vafranum úr /api/worksites):
//   • tier1  🔴 Ógreiddar kröfur  = allir reikningar sem eru ÓBORGAÐIR
//     (Payday `SENT` + Landsbanki `Ógreidd` + handvirkar) — EKKI greitt/kreditfært/
//     cancelled/draft. NB: gamla /api/debtors mátaði bara íslenska `ógreitt/ógreidd`
//     og sleppti þar með ÖLLUM Payday `SENT` (54 kröfur / ~159M) — það er lagað hér.
//   • tier2  🟡 Ósendar kröfur   = Payday `DRAFT`/`Drög` reikningar + vistuð
//     `invoice_drafts` úr Gerð Reikninga (síðustu mánuði) sem ekki eru enn send.
//
// Handvirkar merkingar (merkt greitt / fela) lifa í `krofur_yfirlit_meta`
// (inv_key = `<source>|<tilvisun>`), skrifað gegnum /api/krofur-yfirlit POST.
// paid=true eða hidden=true → dettur úr þrepi 1 (og úr summum).

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Reglurnar um ógreitt/ósent/sjálfvirka tengingu búa í _krofu-flokkun.js (sameiginlegt með verkkaupar.js / Viðskiptavinum).
const K = require('./_krofu-flokkun');
const { digits, lc } = K;
const { saekjaTvisvar } = require('./_lestur');

// Status-flokkun (PAID/CREDIT/DRAFT): sjá K.flokkaReikning í _krofu-flokkun.js. Allt sem er hvorki greitt,
// kreditfært/cancelled né draft telst ÓGREITT (þ.m.t. Payday `SENT`).

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });
  if (event.httpMethod === 'POST') { const ut = await require('./_krofu-porun').adgerd(event); return json(ut.status, ut.body); }
  if (event.httpMethod !== 'GET') return json(405, { error: 'GET eða POST' });

  let invoices, drafts, meta, bank, bok, cwmap, pguide;
  // Non-fatal read failures are recorded here and returned so the frontend can
  // warn the user that a total may be wrong (instead of silently dropping data).
  const warnings = [];
  // Heiti taflnanna sem brugðust, fyrir föll sem lesa tölurnar héðan (fjarmal-yfirlit, rekstrarreikningur, Þjónustuborðið): sé listinn
  // ekki tómur er tala héðan ekki nothæf þótt svarið sé 200.
  const brast = [];
  try {
    invoices = await fetchAll('invoices',
      'select=id,tilvisun,kt_greidanda,customer_name,gjalddagi,eindagi,hofudstoll,upphaed_total,status,source,greidsla_date,utgafudagur&order=id.asc');
    // invoice_drafts feed the „Ósendar kröfur" (tier2) totals — a failure hides real drafts.
    drafts = await fetchAll('invoice_drafts',
      'select=worksite_name,work_month,total_m_vsk,customer_name,kennitala,status,payday_invoice_id,tilvisun,merged_into&order=id.asc')
      .catch(() => { brast.push('invoice_drafts'); warnings.push('invoice_drafts lestur mistókst — ósendar drög gætu vantað í þrep 2'); return []; });
    // meta carries the manual greitt/falið/staðfest flags — without it, hidden or
    // paid krófur reappear and the outstanding totals are wrong.
    meta = await fetchAll('krofur_yfirlit_meta', 'select=inv_key,hidden,paid,paid_at,amount_override,note,confirmed,sent,done,sent_at,confirmed_at,done_at,confirmed_by,sent_by,done_by,wf_state,syna_alltaf&order=inv_key.asc')
      .catch(() => { brast.push('krofur_yfirlit_meta'); warnings.push('Merkingar á kröfum náðust ekki (krofur_yfirlit_meta) — faldar og greiddar kröfur teljast með og tölurnar eru rangar. Sæktu aftur'); return []; });
    // Bank cross-ref only flags likely-paid krófur (does not change the total) — still surface a failure.
    bank = await fetchAll('bank_transactions',
      'select=kt_counterparty,amount,trans_date,text,description&amount=gt.0&order=id.asc')
      .catch(() => { brast.push('bank_transactions'); warnings.push('bank_transactions lestur mistókst — „líklega greitt" bankamátun vantar'); return []; });
    // 05.12.2026: bankafærslur Bókhalds eru aðalheimild bankatengingarinnar (bank_transactions endar 15.06.2026).
    bok = await fetchAll('bok_bankafaerslur',
      'select=id,bokunardagur,motadili,motadili_kt,skyring,skyring_greidslu,tilvisunarnr,upphaed&felag=eq.brunaholf&upphaed=gt.0&order=id.asc')
      .catch(() => { brast.push('bok_bankafaerslur'); warnings.push('bok_bankafaerslur lestur mistókst — bankatenging (✓ í banka) vantar fyrir 2026'); return []; });
    // Worksite→payer map only affects grouping (optional) — record but stay resilient.
    cwmap = await fetchAll('customer_worksite_map',
      'select=customer_name,worksite_name,kt_greidanda,confidence,tilvisun,retention_pct&order=id.asc')
      .catch(() => { brast.push('customer_worksite_map'); warnings.push('Tengingar verkstaða við greiðendur náðust ekki (customer_worksite_map) — ógreitt gæti verið of hátt því greidd drög teljast þá með. Sæktu aftur'); return []; });
    // Verðskráin ber líka greiðanda per verkstað (Viðskiptavinir-flipinn skrifar hann þangað).
    // Án hennar tvístruðust mánuðir sama verkstaðar: sá sem hafði fengið greiðanda í
    // Efnislistanum lenti undir greiðandanum, hinn stóð eftir undir verkstaðarnafninu
    // (Agnar 04.09.2026: Stórhöfði 29 ágúst → Lagnaprýði, september eftir sem Stórhöfði).
    pguide = await fetchAll('pricing_guide', 'select=customer_name,worksite_name&order=worksite_name.asc')
      .catch(() => { brast.push('pricing_guide'); warnings.push('pricing_guide lestur mistókst — greiðanda-hópun gæti verið ónákvæm'); return []; });
  } catch (e) { return json(502, { error: e.message }); }

  // ---- worksite → payer resolution (rekstrarfélög / verkstaðir) -------------
  // Sami verkstaður (t.d. „Landsspitalinn") er rukkaður af einum greiðanda
  // („ÞG verktakar ehf."). invoice_drafts-raðir bera stundum verkstaðar-nafnið
  // og stundum greiðandann → þær tvístrast í tvo hópa. Hér er verkstaður leystur
  // í greiðanda svo öll drögin lendi undir sama greiðanda. kt greiðandans er
  // sótt úr `invoices` (customer_name → kt_greidanda) svo drögin geti sameinast
  // Payday-hópi greiðandans þegar við á.
  // 17.09.2026 (Agnar: „það vantar ennþá inn verkstaðina ... nafnið sem kemur í
  // tímaveru"): HIN áttin — greiðandi -> verkstaður. Aðeins þegar svarið er
  // ótvírætt; greiðandi með fleiri en einn verkstað fær ekkert, því ágiskun
  // setti rangt nafn á kröfuna (Reitir atvinnuhúsnæði á sjö verkstaði).
  const tolur = (s) => String(s || '').replace(/\D/g, '');
  const nafnLykill = (s) => lc(s).replace(/ehf\.?|hf\.?|slf\.?|\.|\s+/g, '');
  const einnAf = (rows, lykill) => {
    const m = new Map();
    for (const r of rows) {
      const k = lykill(r), w = String(r.worksite_name || '').trim();
      if (!k || !w) continue;
      if (!m.has(k)) m.set(k, w); else if (m.get(k) !== w) m.set(k, null);
    }
    return m;
  };
  const wsEftirKt = einnAf(cwmap, (r) => tolur(r.kt_greidanda));
  const wsEftirNafni = einnAf(cwmap.concat(pguide), (r) => nafnLykill(r.customer_name));
  const wsEftirPayday = new Map();
  // 19.12.2026 (📑 PDF-pakki, Agnar: „leyfðu mér að haka við hvað sem er"): Payday-röð fær líka verkstað + vinnumánuð draganna sem hanga á
  // henni (`pakki_skjol`), svo Efnislisti og Tímaskýrsla finnist fyrir kröfu sem er þegar send. Samreikningur á fleiri mánuði gefur fleiri pör.
  const skjolEftirPayday = new Map();
  const baetaSkjol = (id, ws, wm) => {
    if (id == null || !ws || !wm) return;
    const k = String(id), a = skjolEftirPayday.get(k) || skjolEftirPayday.set(k, []).get(k);
    if (!a.some((x) => x.ws === ws && x.wm === String(wm))) a.push({ ws, wm: String(wm) });
  };
  for (const d of drafts) if (d.payday_invoice_id != null && d.worksite_name) { wsEftirPayday.set(String(d.payday_invoice_id), d.worksite_name); baetaSkjol(d.payday_invoice_id, d.worksite_name, d.work_month); }
  const finnaVerkstad = (r) => {
    const dragid = wsEftirPayday.get(String(r.id));
    if (dragid) return { worksite: dragid, worksite_src: 'drag', pakki_skjol: skjolEftirPayday.get(String(r.id)) || null };
    const ktw = wsEftirKt.get(tolur(r.kt_greidanda));
    if (ktw) return { worksite: ktw, worksite_src: 'kt' };
    const nw = wsEftirNafni.get(nafnLykill(r.customer_name));
    if (nw) return { worksite: nw, worksite_src: 'nafn' };
    return { worksite: null, worksite_src: null };
  };
  // Verkstaður → greiðandi (handvirkt kort fyrst, verðskráin fyllir í eyður) — K.greidendur í _krofu-flokkun.js.
  const resolvePayer = K.greidendur({ cwmap, pguide, invoices });

  const metaBy = new Map(meta.map((m) => [m.inv_key, m]));
  const today = new Date().toISOString().slice(0, 10);
  const todayMs = Date.parse(today);

  // ---- sjálfvirk tenging: ósend drög ↔ Payday-reikningur sem er þegar til ------
  /* Agnar 20.10.2026: „láta hina hverfa eða þær mergast þegar kerfið finnur kröfuna í Payday, svo það sé ekki að tvítelja".
   *
   * VANDINN (mældur): bókarinn býr reikninginn til í Payday eftir að drögin fóru „Sent í bókun" — kerfið veit þá ekki að þetta er sami
   * hluturinn (drögin bera ekki `payday_invoice_id`, aðeins þegar reikningurinn er sendur beint úr Gerð reikninga). Rafís-drögin
   * (2.586.543 kr) og R-379 (sama kt, sama upphæð) töldust því BÆÐI — Ógreitt og Ósent — og Landspítali sýndi 7.918.494 kr í stað 3.959.247.
   *
   * REGLAN (ströng, því röng tenging felur raunveruleg drög): sama kennitala, upphæð innan 1 kr, Payday-röð með stöðuna SENT eða PAID,
   * gjalddagi ekki fyrr en vinnumánuður drags byrjar, hver Payday-röð tengist í mesta lagi EINUM drögum (elsta drög fyrst), og röð sem
   * hangir þegar á drögum (payday_invoice_id) er frátekin. Tengd drög LIFA áfram í töflunni (ekkert er eytt eða skrifað — þetta er GET);
   * þau detta aðeins úr Ósent svo upphæðin tvítelst ekki. Greiðandi-kt kemur úr drögunum sjálfum eða greiðandakortinu (resolvePayer).
   * Reglan sjálf býr í K.sjalfvirkTenging (_krofu-flokkun.js) og notar sama K.EKKI_OSENT og þrep 2 hér að neðan. */
  const sjalfvirkTenging = K.sjalfvirkTenging({ drafts, invoices, resolvePayer, metaBy });   // draft inv_key → Payday-röð (invoices)
  // Sent drög sem parast ekki sjálfkrafa fá tillögur og takkann „Þetta er reikningurinn" (K.porunTillogur).
  const tillogur = K.porunTillogur({ drafts, invoices, resolvePayer, metaBy, tenging: sjalfvirkTenging });
  for (const d of drafts) {                    // Payday-röðin fær verkstaðinn úr drögunum
    const hit = sjalfvirkTenging.get(K.draftKey(d));
    if (hit && !wsEftirPayday.has(String(hit.id))) { wsEftirPayday.set(String(hit.id), d.worksite_name); baetaSkjol(hit.id, d.worksite_name, d.work_month); }
  }

  // ---- tvítekin Payday-drög (01.11.2026): drög á sömu kt og upphæð og ÓGREIDDUR Payday-reikningur teljast ekki aftur sem ósend ----
  // Reglan: K.tvitekinPaydayDrog (_krofu-flokkun.js). Drögin lifa áfram í töflunni; reikningsröðin fær `sameinad_drog` svo sjáist hvað var sameinað.
  const tvitekin = K.tvitekinPaydayDrog({ invoices, metaBy, drafts, resolvePayer, tenging: sjalfvirkTenging });   // inv_key drags → röðin sem það afritar
  const sameinadVid = new Map();                                 // inv_key reiknings → [tilvísanir sameinaðra draga]
  for (const [dk, real] of tvitekin) {
    const rk = K.invKey(real), d = invoices.find((x) => K.invKey(x) === dk);
    (sameinadVid.get(rk) || sameinadVid.set(rk, []).get(rk)).push({ inv_key: dk, tilvisun: d ? d.tilvisun : null, amount: d ? (+d.upphaed_total || +d.hofudstoll || 0) : 0 });
  }

  // ---- bank cross-reference (sama og Skuldunautar/debtors.js) ---------------
  // Vísbending: reikningur sem enn er „ógreiddur" í Payday en fannst greiddur
  // beint í banka → líklega þegar greitt (skrifstofan gleymdi að merkja í Payday).
  // 05.12.2026: innborganir úr Bókhaldi (bok_bankafaerslur) + eldri bank_transactions — K.bankaInnborganir.
  const innborganir = K.bankaInnborganir(bok, bank);
  // Banka-mátun er gerð SÍÐAR í einni heildar-yfirferð (K.bankaTenging) — EKKI per röð —
  // svo ein bankafærsla sé aldrei eignuð tveimur reikningum (nákvæm match fyrst).

  // ---- classify invoices ----
  const t1 = [], t2 = [];
  const frateknar = [];   // afgreidd án Payday-greiðsludags — halda bankainnborgun frá (sjá banka-mátun)
  // Greiddar kröfur ársins (eftir greiðsludegi) sjást sér: þær eru í hvorugu þrepinu og hurfu annars alveg af síðunni.
  const ar = today.slice(0, 4), greiddar = [];
  const tvifarar = K.tvifarar(invoices);   // 03.11.2026: bankaspeglar Payday-reikninga („302.0" ↔ R-302) — Payday-röðin ræður (_krofu-flokkun.js)
  for (const r of invoices) {
    const amt = +r.upphaed_total || +r.hofudstoll || 0;
    if (amt === 0) continue;
    const key = K.invKey(r);
    if (tvifarar.has(key)) continue;
    const mt = metaBy.get(key) || {};
    const flokkur = K.flokkaReikning(r, mt);
    if (flokkur === 'kredit') continue;                       // kreditfært/cancelled/negative leg
    if (flokkur === 'greitt') {                               // Payday-greitt eða handvirkt merkt — ekki útistandandi
      // 05.12.2026: afgreitt án Payday-greiðsludags (handmerkt ✓ Greitt) heldur samt sinni bankainnborgun frá (K.bankaTenging fratekid)
      if (!(lc(r.source) === 'payday' && K.PAID.has(lc(r.status)) && r.greidsla_date)) frateknar.push({ lykill: key, kt: digits(r.kt_greidanda), amount: amt, gjalddagi: r.gjalddagi });
      const dags = K.greidsluAr(r, mt, ar);
      if (dags.startsWith(ar)) greiddar.push({ inv_key: key, tilvisun: r.tilvisun, source: r.source, kt: digits(r.kt_greidanda),
        customer: r.customer_name || '(óþekkt)', amount: mt.amount_override != null ? Number(mt.amount_override) : amt,
        dags, gjalddagi: r.gjalddagi, handvirkt: !K.PAID.has(lc(r.status)), hidden: !!mt.hidden, ...finnaVerkstad(r) });
      continue;
    }
    const isDraft = flokkur === 'drog';
    if (isDraft && tvitekin.has(key)) continue;               // afrit af ógreiddum Payday-reikningi (sjá hér að ofan) — ein krafa, ekki tvær
    // Falið (handvirkt) er EKKI sleppt lengur — við sendum röðina með `hidden:true`
    // svo framendinn geti (a) haldið henni falinni þvert á tæki og (b) sýnt hana
    // aftur með „👁 Sýna falin" hnappnum. Faldar raðir teljast ekki í summur.
    const dueMs = r.gjalddagi ? Date.parse(r.gjalddagi) : null;
    const row = {
      inv_key: key, id: r.id, tilvisun: r.tilvisun, source: r.source,
      kt: digits(r.kt_greidanda), customer: r.customer_name || '(óþekkt)',
      gjalddagi: r.gjalddagi, eindagi: r.eindagi, dueMs, days_overdue: dueMs != null ? Math.round((todayMs - dueMs) / 864e5) : null,
      amount: amt, note: mt.note || null, hidden: !!mt.hidden,
      confirmed: !!mt.confirmed, sent: !!mt.sent, done: !!mt.done, sent_at: mt.sent_at || null,
      confirmed_at: mt.confirmed_at || null, done_at: mt.done_at || null,
      confirmed_by: mt.confirmed_by || null, sent_by: mt.sent_by || null, done_by: mt.done_by || null,
      wf: mt.wf_state || null,
      ...finnaVerkstad(r),
      likely_paid: false, bank: null,        // fyllt í matchBank() hér að neðan
      sameinad_drog: sameinadVid.get(key) || null,
    };
    (isDraft ? t2 : t1).push(row);
  }

  // ---- invoice_drafts (Gerð Reikninga) → tier2: ÖLL ÓSEND, óháð aldri -------
  /* Mál #1143, samþykkt af Agnari 09.10.2026: „Kröfu yfirlit sýnir öll ósend drög
   * með upphæð, líka eldri en 3 mánaða (merkt með aldri)."
   *
   * HÉR VAR GILDRA SEM 3-MÁNAÐA GIRÐINGIN FALDI. Lykkjan sleppti aðeins `skipped`
   * og `merged` — EKKI `invoiced` né `void`, og ekki drögum sem bera
   * `payday_invoice_id`. Girðingin var því eina vörnin gegn því að þegar
   * reikningsfærð drög birtust sem ósend. MÆLT 11.10.2026 á 131 röð í
   * `invoice_drafts`: utan gluggans lágu 184.427.672 kr, en 110.603.143 kr af þeim
   * voru `invoiced` eða báru Payday-reikning. Hefði ég aðeins fjarlægt girðinguna
   * hefði Kröfu yfirlit sagt ~190 m kr útistandandi — talan hefði verið röng og
   * yfirlitið ónotandi.
   *
   * Þess vegna er ÓSENT nú skilgreint beint: staðan er ekki `invoiced`/`void`/
   * `skipped`/`merged` OG engin Payday-röð hangir á drögunum. Þá — og aðeins þá —
   * má aldurinn vera frjáls. MÆLT eftir breytingu: 76 ósend drög, 108.550.218 kr,
   * þar af 57 raðir (78.893.483 kr) sem sáust hvergi áður. Þær bera `work_month`,
   * svo viðmótið getur merkt aldurinn, og Agnar felur það sem ekki á við.
   *
   * `monthsAgo(3)` stendur eftir sem VIÐMIÐUN fyrir aldursmerkið, ekki sem sía. */
  const cutoff = monthsAgo(3);
  const EKKI_OSENT = K.EKKI_OSENT;
  const draftKeys = [];
  for (const d of drafts) {
    const wm = String(d.work_month || '');
    if (d.worksite_name && wm) draftKeys.push(`${d.worksite_name}|${wm}`);
    // Sameinað (Kröfu yfirlit „🔗 Sameina valdar") → drögin lifa áfram í töflunni
    // (draftKeys held óbreytt svo þrep 3 áætli ekki tímana aftur) en detta úr
    // þrepi 2 sjálfu svo upphæðin tvítelst ekki með nýja sameinaða drögunum.
    // 'merged' = mánuður sem rann inn í samreikning seinni mánaðarins (03.09.2026).
    // Sama meðferð og eldra 'skipped': röðin lifir, en dettur úr þrepi 2 svo
    // upphæðin tvítelst ekki á móti samreikningnum.
    if (EKKI_OSENT.has(String(d.status || ''))) continue;
    // 16.11.2026: mánuður sem rann inn í samreikning (merged_into) telst ALDREI sér, líka ef staðan fór aftur í 'draft' —
    // sama regla og K.erOsent (Viðskiptavinir), annars sýndu síðurnar tvær ólíkar tölur og upphæðin tvíteldist.
    if (d.merged_into) continue;
    // Payday-röð á drögunum = reikningurinn er farinn, hvað sem staðan segir.
    if (d.payday_invoice_id != null) continue;
    const amt = +d.total_m_vsk || 0;
    const key = `draftinv|${d.worksite_name}|${wm}`;
    // Sjálfvirk tenging (sjá hér að ofan): reikningurinn er til í Payday → drögin teljast ekki aftur sem ósend.
    if (sjalfvirkTenging.has(key)) continue;
    const mt = metaBy.get(key) || {};
    // syna_alltaf þarf ekki lengur að lyfta röð yfir girðinguna — hún er farin.
    if (amt <= 0) continue;
    if (mt.paid) continue;   // falið er sent áfram (hidden:true), bara greitt er sleppt
    // „Sent í bókun" er ekki ósent. Drögin færast í ógreitt (tier1) þar til sjálfvirk pörun
    // (hér að ofan, `continue`) finnur kröfuna sem verið er að setja inn — þá dettur dragið út
    // og aðeins Payday-röðin stendur eftir. `done` (krafa send) situr áfram í tier2 en utan summu.
    // Leysa verkstaðar-nafn í greiðanda svo öll drögin lendi undir sama greiðanda
    // (t.d. Landsspítalinn-drög → ÞG verktakar). Fellur til baka á upprunalega
    // nafnið ef enginn greiðandi finnst í customer_worksite_map.
    const payer = resolvePayer(d.worksite_name) || resolvePayer(d.customer_name);
    const bidurPorun = K.erSentIBokun(d, sjalfvirkTenging, mt);
    (bidurPorun ? t1 : t2).push({
      inv_key: key, id: null, tilvisun: null, source: 'gerd-drög',
      bidur_porun: bidurPorun,
      kt: (payer && payer.kt) || digits(d.kennitala),
      customer: (payer && payer.customer) || d.customer_name || d.worksite_name || '(verkstaður)',
      gjalddagi: null, days_overdue: null, amount: amt, note: mt.note || null, hidden: !!mt.hidden,
      confirmed: !!mt.confirmed, sent: !!mt.sent, done: !!mt.done, sent_at: mt.sent_at || null,
      confirmed_at: mt.confirmed_at || null, done_at: mt.done_at || null,
      confirmed_by: mt.confirmed_by || null, sent_by: mt.sent_by || null, done_by: mt.done_by || null,
      wf: mt.wf_state || null,
      worksite: d.worksite_name, work_month: wm,
      tillogur: tillogur.get(key) || null,
      // 12.10.2026: tilvísun á reikninginn (drögin fyrst, svo verkstaðurinn) — sýnd á spjaldinu og í Senda í bókun.
      // ATH: ekki 'tilvisun' — sá reitur er R-númerið á Payday-röðum og viðmótið birtir hann sem 'R-…'.
      tilvisun_reiknings: String(d.tilvisun || '').trim() || (payer && payer.tilvisun) || null,
      // Viðmótið merkir aldurinn (mál #1143). `gamalt` = eldra en 3 mánaða viðmiðun.
      draft_status: d.status || null, gamalt: !!(wm && wm < cutoff),
    });
  }

  // ---- banka-mátun (ein heildar-yfirferð) ----------------------------------
  // Nákvæm match fyrst; leyfi bankaupphæð allt að +8% hærri (dráttarvextir gera
  // greiðsluna oft aðeins hærri) en neðri mörk þétt. HVER bankafærsla notuð í
  // mesta lagi EINU SINNI — annars myndi ein greiðsla ranglega merkja tvo
  // reikninga (t.d. R-296 2.166.740 greip greiðslu R-306 2.268.025). Nákvæma
  // parið vinnur (cost 0), svo R-296 stendur réttilega eftir ómerkt.
  // 05.12.2026: reglan býr í K.bankaTenging (prófuð í test/krofu-flokkun-bankatenging.test.js). Greiddir Payday-reikningar
  // taka sína innborgun fyrst svo hún grípi ekki ógreiddan reikning sama kúnna; nákvæm upphæð frá öðrum greiðanda tengist
  // líka (t.d. systurfélag leggur inn greiðslu sem kúnni greiddi á ranga kt.) og er merkt annar_greidandi.
  const greiddPd = (invoices || []).filter((r) => lc(r.source) === 'payday' && K.PAID.has(lc(r.status)) && r.greidsla_date && (+r.upphaed_total || 0) > 0)
    .map((r) => ({ lykill: 'g' + r.id, kt: digits(r.kt_greidanda), amount: +r.upphaed_total, greidsla_date: r.greidsla_date }));
  const ogreiddRadir = t1.filter((row) => !row.hidden && !row.bidur_porun);   // falin röð og drög sem bíða pörunar grípa ekki bankagreiðslu
  // Falin röð grípur ekki ✓ en heldur sinni innborgun frá, eins og handmerkt greitt (frateknar).
  for (const row of t1) if (row.hidden && !row.bidur_porun) frateknar.push({ lykill: row.inv_key, kt: row.kt, amount: row.amount, gjalddagi: row.gjalddagi });
  const tenging = K.bankaTenging({
    greidd: greiddPd,
    fratekid: frateknar,
    ogreidd: ogreiddRadir.map((row) => ({ lykill: row.inv_key, kt: row.kt, amount: row.amount, gjalddagi: row.gjalddagi })),
    innborganir,
  });
  for (const row of ogreiddRadir) {
    const b = tenging.ogreidd.get(row.inv_key); if (!b) continue;
    row.likely_paid = true;
    row.bank = { amount: b.amount, date: b.date, text: b.text, nafn: b.nafn || null, annar_greidandi: !!b.annar_greidandi,
      samanlogd: b.samanlogd || 0, extra: b.samanlogd ? 0 : Math.max(0, Math.round(b.amount - row.amount)) };
  }
  for (const row of t1) delete row.dueMs;   // innra hjálparfelt — ekki í svari
  const bankNyjast = innborganir.reduce((m, b) => (!m || b.date > m ? b.date : m), null);

  // Paraðar, sem hægt er að rjúfa héðan: sjálfvirkar og þær sem voru staðfestar með takkanum (wf_state.porun).
  const rodEftirId = new Map(invoices.map((r) => [String(r.id), r]));
  const poranir = [];
  for (const d of drafts) {
    const dk = K.draftKey(d), skrad = ((metaBy.get(dk) || {}).wf_state || {}).porun;
    let inv = null, stofn = null;
    if (d.payday_invoice_id == null) { inv = sjalfvirkTenging.get(dk); stofn = inv && { via: 'sjalfvirkt', haldid_eftir: inv.haldid_eftir || 0 }; }
    else if (skrad && String(skrad.invoice_id) === String(d.payday_invoice_id)) { inv = rodEftirId.get(String(d.payday_invoice_id)); stofn = inv && { via: 'handvirkt', at: skrad.at || null, by: skrad.by || null }; }
    if (!stofn) continue;
    poranir.push({ draft: dk, worksite: d.worksite_name, work_month: d.work_month, draft_amount: +d.total_m_vsk || 0,
      invoice_id: inv.id, tilvisun: inv.tilvisun, amount: +inv.upphaed_total || 0, customer: inv.customer_name || '', ...stofn });
  }
  poranir.sort((a, b) => String(b.work_month).localeCompare(String(a.work_month)) || String(a.worksite).localeCompare(String(b.worksite), 'is'));
  greiddar.sort((a, b) => b.dags.localeCompare(a.dags) || String(b.tilvisun).localeCompare(String(a.tilvisun)));
  const greiddarSyn = greiddar.filter((r) => !r.hidden);

  const likely = t1.filter((r) => r.likely_paid && !r.hidden);
  return json(200, {
    generated_at: new Date().toISOString(),
    // Bankatengingin (✓ í banka): hvaðan og hve ný — svo viðmótið segi hvenær bankinn var síðast lesinn.
    banki: { heimild: (bok || []).length ? 'bok_bankafaerslur' : 'bank_transactions', nyjast: bankNyjast, innborganir: innborganir.length },
    newest_timavera: await newestTimavera().catch(() => { warnings.push('timavera_entries lestur mistókst — nýjasta Tímavera-dagsetning óþekkt'); return null; }),
    tier1: rollup(t1),
    tier2: rollup(t2),
    warnings,
    brast,
    // Öll faldar inv_keys (öll þrep, líka þrep-3 sem er reiknað í vafra) svo
    // framendinn haldi þeim falinni þvert á tæki/vafra — ekki bara í localStorage.
    hidden_keys: meta.filter((m) => m.hidden).map((m) => m.inv_key),
    // 16.11.2026: merkingar á þrep-3 röðum („Tími eftir": timavera|…, timavera-vidbot|…, nlsh|…, nlsh-vidbot|…). Þrep 3 er
    // reiknað í vafranum og las áður AÐEINS hidden_keys — „Sent í bókun", „Krafa send", „Staðfest" og minnispunktur
    // vistuðust í krofur_yfirlit_meta en hurfu af röðinni við næstu hleðslu, svo senda mátti tvisvar og röðin taldist áfram.
    meta_t3: meta.filter((m) => /^(timavera|nlsh)/.test(String(m.inv_key || '')) && (m.sent || m.done || m.confirmed || m.note || m.wf_state))
      .map((m) => ({ inv_key: m.inv_key, note: m.note || null, confirmed: !!m.confirmed, sent: !!m.sent, done: !!m.done,
        sent_at: m.sent_at || null, confirmed_at: m.confirmed_at || null, done_at: m.done_at || null,
        confirmed_by: m.confirmed_by || null, sent_by: m.sent_by || null, done_by: m.done_by || null, wf: m.wf_state || null })),
    draftKeys,
    poranir,
    greitt: { ar, n: greiddarSyn.length, kr: greiddarSyn.reduce((a, r) => a + r.amount, 0), rows: greiddar },
    // Drög sem þjónninn tengdi sjálfvirkt við Payday-reikning (detta úr Ósent, lifa í töflunni) — gagnsæi fyrir yfirferð.
    sjalfvirk_tenging: [...sjalfvirkTenging].map(([k, r]) => ({ draft: k, tilvisun: r.tilvisun, status: r.status, amount: +r.upphaed_total || 0, haldid_eftir: r.haldid_eftir || 0, endurgerdur: r.endurgerdur || null })),
    // Payday-drög sem voru sameinuð ógreiddum reikningi (detta úr Ósent, lifa í töflunni) — gagnsæi fyrir yfirferð.
    tvitekin_payday_drog: [...tvitekin].map(([k, r]) => ({ drog: k, reikningur: r.tilvisun, amount: +r.upphaed_total || +r.hofudstoll || 0 })),
    likely_paid: { n: likely.length, kr: likely.reduce((a, r) => a + r.amount, 0) },
    note: 'Ógreitt = ógreiddir Payday-reikningar auk draga sem eru merkt „Sent í bókun" og hafa ekki parast við kröfuna enn (bidur_porun). Þegar pörunin tekst dettur dragið út og aðeins krafan stendur eftir. Ósent = drög sem eru ekki send í bókun. likely_paid = fannst greitt í banka en enn ógreitt í Payday.',
  });
};

// Group rows by debtor (kt else name), sort debtors + rows by amount desc.
function rollup(rows) {
  const by = new Map();
  for (const r of rows) {
    const gk = r.kt || lc(r.customer);
    let g = by.get(gk);
    if (!g) by.set(gk, g = { kt: r.kt, customer: r.customer, invoices: [], outstanding_kr: 0, oldest_due: null });
    g.invoices.push(r);
    // Faldar raðir teljast ekki í summur. Sama gildir um „📨 Krafa send" (done): borðið
    // tekur þær úr Ósent, en summan hér taldi þær áfram — Fjármála-yfirlit og hliðarstiku-
    // merkið lásu því 15,1 m / 14 drög þegar borðið sjálft sagði 962 þús. / 3 (18.09.2026).
    if (r.hidden || r.done) continue;
    g.outstanding_kr += r.amount;
    if (r.gjalddagi && (!g.oldest_due || r.gjalddagi < g.oldest_due)) g.oldest_due = r.gjalddagi;
  }
  const debtors = [...by.values()].sort((a, b) => b.outstanding_kr - a.outstanding_kr);
  debtors.forEach((d) => d.invoices.sort((a, b) => b.amount - a.amount));
  const visibleRows = rows.filter((r) => !r.hidden && !r.done);
  return {
    debtors,
    total: debtors.reduce((a, d) => a + d.outstanding_kr, 0),
    n: visibleRows.length,
    debtor_count: debtors.filter((d) => d.outstanding_kr > 0).length,
  };
}

// ISO YYYY-MM, n mánuðum fyrr
const monthsAgo = require('../../js/manudir.js').fyrir;
async function newestTimavera() {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/timavera_entries?select=date&order=date.desc&limit=1`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  });
  if (!r.ok) return null;
  const rows = await r.json();
  return rows[0] ? rows[0].date : null;
}
// Hver lestur HÉR ber einkvæma röðun (&order=…): án hennar getur röð lent á tveimur síðum eða engri.
async function fetchAll(table, qs) {
  const out = []; let from = 0;
  for (;;) {
    const r = await saekjaTvisvar(`${SUPABASE_URL}/rest/v1/${table}?${qs}`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
        Range: `${from}-${from + 999}`, 'Range-Unit': 'items' },
    });
    if (!r.ok) throw new Error(`${table}: ${r.status} ${(await r.text()).slice(0, 200)}`);
    const page = await r.json();
    out.push(...page);
    if (page.length < 1000) break;
    from += 1000;
  }
  return out;
}
function cors() { return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' }; }
function json(s, p) { return resp(s, JSON.stringify(p), { 'content-type': 'application/json', ...cors() }); }
function resp(statusCode, body, headers) { return { statusCode, headers, body }; }

// ── Vörður: innskráning (hub_user) eða tóki, annars 401 — kröfugögn (STRANGT, sjá _vord.js). Þjónar á sama vef fá tókann
//    sjálfkrafa; Slökkvitæki sendir x-hub-toki. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'krofu-yfirlit-bru', krefst: true }); }
