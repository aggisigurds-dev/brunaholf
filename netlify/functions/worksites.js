// worksites.js — Worksite billing audit for Brunahólf.
// For each project that appears in Tímavera data (per year), aggregate:
//   - hours, days, staff_count, first/last entry, monthly hours
//   - email mentions from email_digest (Brunaholf@brunaholf.is + others)
//   - manual billing status (from worksite_status table)
//
// Supports:
//   GET  /api/worksites?year=2026            → { generated_at, summary, worksites[] }  ~89 KB
//   GET  /api/worksites?year=2026&tolur=1    → { generated_at, summary, tolur:true }   ~0,3 KB
//        Aðeins heildartölurnar; sleppir líka email_digest- og customer_info-lestrinum
//        (per-verkstað gögn). Fyrir Jarvis/yfirlit sem sýna tölur en engan lista.
//   Peningatölur (24.12.2026): `invoice_*`, `total_*` og `amount` eru ÁN VSK, nema reitir sem enda á `_m_vsk`. Ógreitt kemur úr
//   K.utistandandi (_krofu-flokkun.js), sömu reglu og Skuldunautar, og er óháð árinu sem er valið. Reikningur sem á engan verkstað í
//   listanum er í `an_verkstadar[]`, svo `summary.total_unpaid_m_vsk` er alltaf sama talan og /api/debtors.
//   POST /api/worksites  body { project_name, year, billing_status?, notes?, drive_folder_url?, payday_url? }

const K = require('./_krofu-flokkun');
const TF = require('../../js/tima-flokkar.js');   // ein flokkun Tímaveru-tíma: eigið félag, veikindi og yfirbygging eru aldrei „án reiknings"

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });

  if (event.httpMethod === 'POST') return updateStatus(event);
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });

  const p = event.queryStringParameters || {};
  // ?tolur=1 — AÐEINS `summary`. Jarvis og hub-spjöldin sýna heildartölur
  // (verkstaðir, klst, rukkað, ógreitt); þau lásu samt öll 50 verkstaða-objectin
  // með reikningaröðum, póstum og tengiliðum — 89 KB — til að birta átta tölur.
  // Í þessum ham sleppum við líka tveimur AÐFÖNGUM sem aðeins per-verkstað-svarið
  // notar: email_digest (~9.200 raðir í ársglugganum, þyngsti lesturinn í fallinu)
  // og customer_info. Talningin sem eftir stendur er ÓBREYTT — sama útreikning,
  // bara ekki skilað út.
  const tolurMode = !!p.tolur;
  const yearParam = (p.year || String(new Date().getFullYear())).trim();
  // Range can be a single year or "combined" (current + previous)
  const now = new Date().getFullYear();
  let dateFrom, dateTo, statusYears, labelYear;
  if (yearParam === 'combined') {
    dateFrom = `${now - 1}-01-01`; dateTo = `${now}-12-31`;
    statusYears = [now - 1, now]; labelYear = `${now-1}+${now}`;
  } else {
    const y = parseInt(yearParam, 10) || now;
    dateFrom = `${y}-01-01`; dateTo = `${y}-12-31`;
    statusYears = [y]; labelYear = y;
  }
  // „Vinna en enginn reikningur" miðast við síðustu 12 mánuði, óháð árinu sem er valið (24.12.2026): sama tala á forsíðu og Verkstöðum.
  const iDag = new Date().toISOString().slice(0, 10);
  const fra12 = `${Number(iDag.slice(0, 4)) - 1}${iDag.slice(4)}`.replace(/-02-29$/, '-02-28');
  const timaSia = dateFrom <= iDag && dateTo >= fra12
    ? `date=gte.${dateFrom < fra12 ? dateFrom : fra12}&date=lte.${dateTo > iDag ? dateTo : iDag}`
    : `or=(and(date.gte.${dateFrom},date.lte.${dateTo}),and(date.gte.${fra12},date.lte.${iDag}))`;

  try {
    // Lestur sem má bregðast: talan stendur, en svarið segir frá því (warnings) í stað þess að þegja.
    const warnings = [];
    const mjukt = (p, tafla, afleiding) => p.catch(() => { warnings.push(`${tafla} lestur mistókst — ${afleiding}`); return []; });
    const [allarFaerslur, emails, statuses, allInvoices, ajourCounts, mappings, bankIn, customerInfos, uppgert, bok, drafts, pguide, dragaMeta] = await Promise.all([
      fetchAllPages(`timavera_entries?select=project,hours,date,employee&${timaSia}&order=date.asc`),
      // folder=neq.SENT — our own sent replies must not count as email mentions
      // Scope email mentions to the same year window as timavera/ajour (was: whole
      // ~30k-row table on every call → ~23s). received_at≥dateFrom cuts it to the
      // current 1–2 year window; email→worksite matching only needs in-window mail.
      tolurMode ? [] : fetchAllPages(`email_digest?select=id,account,sender_email,sender_name,subject,snippet,received_at&folder=neq.SENT&received_at=gte.${dateFrom}`),
      sb('worksite_status?select=*&order=year.asc,id.asc'),
      // ALLIR reikningar: ógreitt frá eldri árum og kreditpör týnast ef síað er á gjalddaga hér (síað á árið neðar).
      fetchAllPages(`invoices?select=*&order=gjalddagi.desc.nullslast`),
      fetchAjourCountsRange(dateFrom, dateTo),
      sb(`customer_worksite_map?select=*`),
      mjukt(fetchAllPages(`bank_transactions?select=trans_date,amount,text,description,kt_counterparty&amount=gt.0`), 'bank_transactions', 'eldri bankagreiðslur ekki krossaðar'),
      tolurMode ? [] : sb(`customer_info?select=*`),
      lesaUppgert(warnings),
      mjukt(fetchAllPages('bok_bankafaerslur?select=id,bokunardagur,motadili,motadili_kt,skyring,skyring_greidslu,tilvisunarnr,upphaed&felag=eq.brunaholf&upphaed=gt.0'),
        'bok_bankafaerslur', 'greiddar kröfur gætu talist ógreiddar'),
      mjukt(fetchAllPages('invoice_drafts?select=id,worksite_name,work_month,status,total_m_vsk,payday_invoice_id,kennitala,customer_name,merged_into'),
        'invoice_drafts', 'reikningar tengjast verkstað aðeins eftir nafni'),
      mjukt(sb('pricing_guide?select=worksite_name,customer_name'), 'pricing_guide', 'greiðandi verkstaðar gæti vantað'),
      mjukt(sb('krofur_yfirlit_meta?select=inv_key,paid,hidden,sent,sent_at,done,hafnad:wf_state->porun_hafnad&or=(inv_key.like.draftinv*,inv_key.like.ws*)&limit=1000'), 'krofur_yfirlit_meta', 'merkingar á drögum og verkstöðum vantar'),
    ]);
    const customerInfoByName = {};
    for (const ci of customerInfos) customerInfoByName[ci.customer_name] = ci;

    // Ógreitt: sama regla og Skuldunautar. Gamla bankataflan (bank_transactions, endar 15.06.2026) var dregin frá hér óháð
    // dagsetningu og taldi hverja færslu bæði eftir kt og nafni, svo 2,6 m.kr. ógreiddur reikningur sást sem greiddur.
    const U = K.utistandandi({ invoices: allInvoices, uppgert, bok, bank: bankIn });
    const ogreittId = new Set(U.ogreitt.map((r) => r.id));
    const innEftirKt = {};
    for (const b of U.innborganir) if (b.kt) innEftirKt[b.kt] = (innEftirKt[b.kt] || 0) + b.amount;
    // Speglar úr kröfuskrá Landsbankans eru sami reikningur og Payday-röðin og teljast ekki aftur.
    const reikningar = allInvoices.filter((r) => !U.tvifarar.has(K.invKey(r)));
    const aArinu = (r) => !r.gjalddagi || (r.gjalddagi >= dateFrom && r.gjalddagi <= dateTo);

    // project_aliases: rithættir sama verkstaðar renna saman (Agnar 03.09.2026: „Stórhöfða29"
    // vs „Stórhöfði 29" birtust sem tvö verk í Kröfuyfirliti). Sama kort og Ajour-talningin.
    const aliasRows = await sb('project_aliases?select=canonical_name,alias').catch(() => []);
    const aliasMap = {};
    for (const a of (aliasRows || [])) if (a && a.alias) aliasMap[a.alias] = a.canonical_name;
    const canon = (n) => { const t = String(n || '').trim(); return t ? (aliasMap[t] || t) : null; };
    const entries = allarFaerslur.filter((r) => r.date >= dateFrom && r.date <= dateTo);
    const sidustu12 = new Map();   // verkstaður → tímar síðustu 12 mánaða
    for (const r of allarFaerslur) {
      const h = Number(r.hours) || 0, p = aliasMap[r.project] || r.project;
      if (!(h > 0) || r.date < fra12 || r.date > iDag) continue;
      const a = sidustu12.get(p) || sidustu12.set(p, { project: p, hours: 0, first: r.date, last: r.date }).get(p);
      a.hours += h; if (r.date < a.first) a.first = r.date; if (r.date > a.last) a.last = r.date;
    }
    const byProject = new Map();
    for (const r of entries) {
      const p = aliasMap[r.project] || r.project;
      if (!byProject.has(p)) byProject.set(p, {
        project: p,
        hours: 0, days: new Set(), staff: new Set(),
        first: null, last: null,
        monthly: {},
      });
      const a = byProject.get(p);
      const h = Number(r.hours) || 0;
      a.hours += h;
      a.days.add(r.date);
      a.staff.add(r.employee);
      if (!a.first || r.date < a.first) a.first = r.date;
      if (!a.last  || r.date > a.last)  a.last  = r.date;
      const ym = r.date.slice(0, 7);
      a.monthly[ym] = (a.monthly[ym] || 0) + h;
    }

    // Email match — substring on subject + snippet (case-insensitive, drop short words)
    const projectsArr = [...byProject.values()].map(p => ({
      ...p,
      project_lc: p.project.toLowerCase(),
      core: foldIs(extractCore(p.project)),
    }));

    const emailsByProject = {};
    for (const e of emails) {
      const hay = foldIs((e.subject || '') + ' ' + (e.snippet || ''));
      if (!hay.trim()) continue;
      for (const p of projectsArr) {
        if (!p.core || p.core.length < 4) continue;
        if (hay.includes(p.core)) {
          (emailsByProject[p.project] = emailsByProject[p.project] || []).push({
            id: e.id,
            account: e.account,
            sender: e.sender_name || e.sender_email || '?',
            subject: e.subject || '(engin efnislína)',
            received_at: e.received_at,
            snippet: (e.snippet || '').slice(0, 200),
          });
        }
      }
    }

    const statusByProject = sameinaStodur(statuses, statusYears);

    // Build customer↔worksite mapping
    const mapByWorksite = {};
    // Handvirk tenging (confidence 'manual', t.d. ✎ Greiðandi í Kröfu yfirliti 12.10.2026) fremst —
    // mapped_customers[0] er greiðandinn sem ritillinn og þrep 3 nota.
    const mappingsRod = [...(Array.isArray(mappings) ? mappings : [])].sort((a, b) => (b.confidence === 'manual') - (a.confidence === 'manual'));
    for (const m of mappingsRod) {
      const w = canon(m.worksite_name); if (!w) continue;
      const listi = (mapByWorksite[w] = mapByWorksite[w] || []);
      // Tveir rithættir sama verkstaðar renna saman (aliasar) — sami greiðandi kemur þá aðeins einu sinni.
      if (!listi.some((x) => K.lc(x.customer_name) === K.lc(m.customer_name))) listi.push(m);
    }

    /* REIKNINGUR → VERKSTAÐUR (24.12.2026). Áður réð nafn greiðandans einu, svo reikningur hékk á öllum verkstöðum hans og reikningur á
     * verkstað utan kortsins hvergi. Röðin: 1. drögin sem reikningurinn varð til úr (payday_invoice_id), 2. sjálfvirka tengingin í
     * Kröfu yfirliti (sama kt og upphæð), 3. worksite_match, 4. reikningsfærð drög án Payday-númers þegar aðeins einn reikningur passar
     * (K.reikningsfaerdDrog), 5. nafn greiðandans í kortinu — þá á öllum verkstöðum hans, því ekkert segir hver þeirra á hann. Kreditreikningur fylgir reikningnum sem hann bakfærir, svo parið nettist á sama verkstað. */
    const dragaMerki = new Map(dragaMeta.map((m) => [m.inv_key, Object.assign({}, m, { wf_state: { porun_hafnad: m.hafnad } })]));
    const resolvePayer = K.greidendur({ cwmap: mappings, pguide, invoices: allInvoices });
    const tenging = K.sjalfvirkTenging({ drafts, invoices: allInvoices, metaBy: dragaMerki, resolvePayer });
    const urDrogum = new Map();
    const setja = (id, ws) => { const w = canon(ws); if (w) (urDrogum.get(String(id)) || urDrogum.set(String(id), new Set()).get(String(id))).add(w); };
    for (const d of drafts) if (d.payday_invoice_id != null) setja(d.payday_invoice_id, d.worksite_name);
    for (const d of drafts) { const r = tenging.get(K.draftKey(d)); if (r && !urDrogum.has(String(r.id))) setja(r.id, d.worksite_name); }
    const urReikningsfaerdum = K.reikningsfaerdDrog({ drafts, invoices: allInvoices, resolvePayer, fratekin: new Set(urDrogum.keys()) });
    for (const [lykill, kredit] of K.kreditPor(allInvoices)) {
      const r = reikningar.find((x) => K.invKey(x) === lykill), ws = r && (urDrogum.get(String(r.id)) || (r.worksite_match && new Set([canon(r.worksite_match)])));
      if (ws && !urDrogum.has(String(kredit.id))) urDrogum.set(String(kredit.id), ws);
    }
    const wsEftirKunna = new Map();   // lc(greiðandi) → Set(verkstaðir)
    for (const w of Object.keys(mapByWorksite)) for (const m of mapByWorksite[w]) {
      const c = K.lc(m.customer_name); if (c) (wsEftirKunna.get(c) || wsEftirKunna.set(c, new Set()).get(c)).add(w);
    }
    const known = new Set([...pguide.map((x) => canon(x.worksite_name)), ...Object.keys(mapByWorksite)].filter(Boolean));
    const erVerkstadur = (w) => known.has(w) || byProject.has(w) || sidustu12.has(w);   // worksite_match er stundum frjáls texti
    const verkstadirReiknings = new Map();   // id → { ws: Set, via }
    const invByWorksite = {};
    for (const r of reikningar) {
      const drog = urDrogum.get(String(r.id)), wm = canon(r.worksite_match), faerd = urReikningsfaerdum.get(String(r.id)), nafn = wsEftirKunna.get(K.lc(r.customer_name));
      const t = drog ? { ws: drog, via: 'drög' } : wm && erVerkstadur(wm) ? { ws: new Set([wm]), via: 'verkstaður' }
        : faerd ? { ws: new Set([canon(faerd.worksite_name)]), via: 'reikningsfærð drög' } : nafn ? { ws: nafn, via: 'greiðandi' } : { ws: new Set(), via: null };
      verkstadirReiknings.set(r.id, t);
      for (const w of t.ws) (invByWorksite[w] = invByWorksite[w] || []).push(r);
    }

    // Ósend drög per verkstað (sama regla og þrep 2 í Kröfu yfirliti). Falin drög teljast ekki.
    const osendDrog = {};
    for (const d of drafts) {
      const mt = dragaMerki.get(K.draftKey(d)), w = canon(d.worksite_name);
      if (!w || !K.iSummu(mt) || !K.erOsent(d, tenging, mt)) continue;
      const o = (osendDrog[w] = osendDrog[w] || { n: 0, kr_m_vsk: 0, manudir: [] });
      o.n++; o.kr_m_vsk += Math.round(Number(d.total_m_vsk) || 0); o.manudir.push(d.work_month);
    }

    /* VINNA EN ENGINN REIKNINGUR: verk viðskiptavinar með tíma síðustu 12 mánuði og engan gildan reikning frá því að sú vinna hófst.
     * Eigið félag, veikindi og yfirbygging (js/tima-flokkar.js) eru ekki krafa á neinn. Verkstaður sem er falinn í Kröfum & Tekjum
     * (krofur_yfirlit_meta 'ws|<verk>', 🙈) er afgreiddur: hann fylgir listanum með `falid` en telst ekki. */
    const flokkur = (verk) => TF.flokka(verk, { known, aliasMap });
    const gildur = (r) => { const st = K.lc(r.status); return K.medVsk(r) > 0 && !K.erOgildStada(st) && !K.erDragaStada(st) && !K.erKreditStada(st); };
    const anReiknings = [...sidustu12.values()]
      .filter((a) => round1(a.hours) > 0 && TF.REIKNINGSHAEFT.includes(flokkur(a.project))
        && !(invByWorksite[a.project] || []).some((r) => gildur(r) && String(r.utgafudagur || r.gjalddagi || '') >= a.first))
      .sort((a, b) => b.hours - a.hours)
      .map((a) => ({ project: a.project, hours: round1(a.hours), first: a.first, last: a.last, osend_drog: osendDrog[a.project] || null,
        falid: !!(dragaMerki.get('ws|' + a.project) || {}).hidden }));
    const anReikningsNofn = new Set(anReiknings.filter((a) => !a.falid).map((a) => a.project));

    // Heildartölurnar telja hvern reikning EINU sinni (16.12.2026): reikningur sem hangir á fleiri en einum verkstað tvítelst ekki.
    const rukkadIHeild = new Map();   // id → hofudstoll
    const worksites = projectsArr.map(p => {
      // Reikningar ársins, og auk þeirra allir ógreiddir frá öðrum árum: skuld hverfur ekki um áramót.
      const customerRet = {}; // customer -> retention_pct
      for (const m of (mapByWorksite[p.project] || [])) customerRet[K.lc(m.customer_name)] = Number(m.retention_pct || 0);
      const allirHer = invByWorksite[p.project] || [];
      const linkedInvoices = allirHer.filter(aArinu);
      const synilegir = allirHer.filter((i) => aArinu(i) || ogreittId.has(i.id));
      const invSum = linkedInvoices.reduce((a, i) => a + Number(i.hofudstoll || 0), 0);
      const opnir = allirHer.filter((i) => ogreittId.has(i.id));
      const unpaid = opnir.reduce((a, i) => a + K.anVsk(i), 0);
      // Áætlað geymslufé er aðeins til upplýsingar: reikningurinn er útistandandi í heild þar til hann er greiddur.
      const retentionHeld = Math.min(unpaid, linkedInvoices.reduce((a, i) => a + Math.max(0, Number(i.hofudstoll || 0)) * ((customerRet[K.lc(i.customer_name)] || 0) / 100), 0));
      // Greitt beint í banka en Payday segir enn ógreitt (sterk tenging: sama kt, upphæð og dagsetning).
      const bankaGreitt = allirHer.filter((i) => (U.stada.get(i.id) || {}).tegund === 'bank').reduce((a, i) => a + K.anVsk(i), 0);
      const bankaKt = new Set(linkedInvoices.map((i) => K.digits(i.kt_greidanda)).filter(Boolean));
      const bankPaid = [...bankaKt].reduce((a, kt) => a + (innEftirKt[kt] || 0), 0);
      const ajour = ajourCounts[p.project] || 0;
      for (const i of linkedInvoices) rukkadIHeild.set(i.id, Number(i.hofudstoll || 0));

      return {
        project: p.project,
        hours: round1(p.hours),
        days: p.days.size,
        staff_count: p.staff.size,
        first: p.first,
        last: p.last,
        monthly: p.monthly,
        email_count: (emailsByProject[p.project] || []).length,
        emails: (emailsByProject[p.project] || []).slice(0, 8),
        ajour_registrations: ajour,
        invoice_count:  linkedInvoices.length,
        invoice_total:  Math.round(invSum),
        invoice_unpaid: Math.round(unpaid),
        invoice_unpaid_m_vsk: Math.round(opnir.reduce((a, i) => a + K.medVsk(i), 0)),
        invoice_unpaid_count: opnir.length,
        invoice_unpaid_raw: Math.round(unpaid),
        retention_held: Math.round(retentionHeld),
        bank_covered_hidden: Math.round(bankaGreitt),
        bank_inflow_total: Math.round(bankPaid),
        flokkur: flokkur(p.project),
        rukkanlegt: TF.REIKNINGSHAEFT.includes(flokkur(p.project)),
        an_reiknings: anReikningsNofn.has(p.project),
        osend_drog: osendDrog[p.project] || null,
        retention_pct: customerRet[K.lc(((mapByWorksite[p.project] || [])[0] || {}).customer_name)] || 0,
        invoices: synilegir.map(i => ({
          id: i.id,
          tilvisun: i.tilvisun,
          customer: i.customer_name,
          gjalddagi: i.gjalddagi,
          amount: Number(i.hofudstoll || 0),
          status: i.status,
          greidsla_date: i.greidsla_date,
          ogreitt: ogreittId.has(i.id) ? Math.round(K.anVsk(i)) : 0,            // án vsk
          ogreitt_m_vsk: ogreittId.has(i.id) ? Math.round(K.medVsk(i)) : 0,
          annad_ar: !aArinu(i),
          tengt_um: verkstadirReiknings.get(i.id).via,                          // drög | verkstaður | reikningsfærð drög | greiðandi
          fjoldi_verkstada: verkstadirReiknings.get(i.id).ws.size,              // > 1: óvíst hver þeirra á hann
        })),
        mapped_customers: (mapByWorksite[p.project] || []).map(m => m.customer_name),
        mapped_customer_info: (mapByWorksite[p.project] || []).map(m => ({
          customer_name: m.customer_name,
          // 12.10.2026: kt + tilvísun verkstaðarins (✎ Greiðandi) — Efnislista-ritillinn forfyllir ný drög
          kt_greidanda: m.kt_greidanda || null, tilvisun: m.tilvisun || null,
          ...(customerInfoByName[m.customer_name] || {}),
          // 16.11.2026: netfang verkkaupa per verkstað (customer_worksite_map.netfang) — fer í ný drög
          ws_netfang: m.netfang || null,
        })),
        status: statusByProject[p.project] || {
          billing_status: 'unreviewed', notes: null, drive_folder_url: null,
          contract_url: null, payday_url: null, invoice_amount: null, invoice_date: null,
        },
      };
    }).sort((a, b) => b.hours - a.hours);

    // Ógreiddur reikningur sem á engan verkstað í listanum: annaðhvort finnst enginn, eða sá á enga tíma á árinu. Eigin lína, svo hann týnist ekki.
    const iLista = new Set(worksites.map((w) => w.project));
    const an_verkstadar = U.ogreitt.filter((r) => ![...verkstadirReiknings.get(r.id).ws].some((w) => iLista.has(w))).map((r) => ({
      id: r.id, tilvisun: r.tilvisun, customer: r.customer_name, gjalddagi: r.gjalddagi, status: r.status,
      ogreitt: Math.round(K.anVsk(r)), ogreitt_m_vsk: Math.round(K.medVsk(r)),
      verkstadur: [...verkstadirReiknings.get(r.id).ws].join(', ') || null,
    })).sort((a, b) => b.ogreitt - a.ogreitt);

    const summary = {
      year: labelYear,
      total_worksites: worksites.length,
      total_hours: round1(worksites.reduce((a, w) => a + w.hours, 0)),
      total_days: new Set(entries.map(r => r.date)).size,
      total_invoiced: Math.round([...rukkadIHeild.values()].reduce((a, v) => a + v, 0)),
      total_unpaid:   Math.round(U.an_vsk),      // án vsk, öll ár
      total_unpaid_m_vsk: Math.round(U.kr),       // sama tala og /api/debtors
      total_unpaid_n: U.n,
      unpaid_an_verkstadar: an_verkstadar.reduce((a, r) => a + r.ogreitt, 0),
      unpaid_an_verkstadar_n: an_verkstadar.length,
      total_ajour_registrations: worksites.reduce((a, w) => a + (w.ajour_registrations || 0), 0),
      worksites_with_no_invoice: anReikningsNofn.size,   // sami listi og an_reiknings[]: síðustu 12 mánuðir
      by_status: {
        unreviewed:           worksites.filter(w => w.status.billing_status === 'unreviewed').length,
        review:               worksites.filter(w => w.status.billing_status === 'review').length,
        billing_in_progress:  worksites.filter(w => w.status.billing_status === 'billing_in_progress').length,
        invoiced:             worksites.filter(w => w.status.billing_status === 'invoiced').length,
        not_billable:         worksites.filter(w => w.status.billing_status === 'not_billable').length,
      },
    };

    if (tolurMode) return json(200, { generated_at: new Date().toISOString(), summary, warnings, tolur: true });
    return json(200, { generated_at: new Date().toISOString(), summary, worksites, an_verkstadar, an_reiknings: anReiknings, warnings });
  } catch (e) {
    return json(500, { error: e.message || String(e) });
  }
};

// Lyklar reikninga sem skrifstofan hefur merkt greidda eða falið (krofur_yfirlit_meta). Taflan hefur ekkert
// `id`, svo hún er flett eftir inv_key — ekki gegnum fetchAllPages. Náist hún ekki telst ekkert uppgert.
async function lesaUppgert(warnings) {
  const ut = new Set();
  try {
    for (let offset = 0; ; offset += 1000) {
      const radir = await sb(`krofur_yfirlit_meta?select=inv_key&or=(paid.is.true,hidden.is.true)&order=inv_key.asc&limit=1000&offset=${offset}`);
      for (const r of radir) ut.add(String(r.inv_key));
      if (radir.length < 1000) break;
    }
  } catch (e) { warnings.push('krofur_yfirlit_meta lestur mistókst — handvirkt greiddar kröfur teljast ógreiddar'); }
  return ut;
}

// ÁRAMÓT (30.12.2026): ein röð er til per verk og ár. Áður réð síðasta röðin í heilu lagi og aðeins árin sem beðið var um voru lesin, svo
// Drive-mappa og Payday-slóð hurfu 1. janúar. Nú er sameinað reit fyrir reit (nýrra gildi ræður, null telst óskráð). Slóðirnar fylgja
// verkinu og erfast frá fyrri árum; rukkunarstaða, nótur og reikningsreitir gilda aðeins fyrir árin sem beðið er um. Tóm slóð ('') er
// slóð sem var tekin af: hún stöðvar erfðina og birtist sem null.
const SLODIR = ['drive_folder_url', 'payday_url'];
function sameinaStodur(radir, arin) {
  const ut = {}, hamark = Math.max(...arin), iBili = new Set(arin.map(Number));
  for (const r of (radir || []).slice().sort((a, b) => Number(a.year) - Number(b.year))) {
    if (Number(r.year) > hamark) continue;
    const o = ut[r.project_name] || (ut[r.project_name] = { billing_status: 'unreviewed', notes: null, drive_folder_url: null,
      contract_url: null, payday_url: null, invoice_amount: null, invoice_date: null });
    for (const k of Object.keys(r)) {
      if (r[k] == null || (!iBili.has(Number(r.year)) && !SLODIR.includes(k))) continue;
      if (k === 'billing_status' && r[k] === 'unreviewed') continue;   // sjálfgildi nýrrar raðar, ekki ákvörðun
      o[k] = r[k];
    }
  }
  for (const o of Object.values(ut)) for (const k of SLODIR) o[k] = o[k] || null;
  return ut;
}

async function updateStatus(event) {
  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch { return json(400, { error: 'Invalid JSON' }); }

  const { project_name, year } = body;
  if (!project_name || !year) return json(400, { error: 'project_name and year are required' });

  const allowed = ['billing_status','notes','drive_folder_url','contract_url','payday_url','invoice_amount','invoice_date','updated_by'];
  const payload = { project_name, year, updated_at: new Date().toISOString() };
  for (const k of allowed) if (body[k] !== undefined) payload[k] = body[k];
  for (const k of SLODIR) if (payload[k] === null) payload[k] = '';   // slóð tekin af: má ekki erfast aftur frá fyrra ári

  const r = await fetch(`${SUPABASE_URL}/rest/v1/worksite_status?on_conflict=project_name,year`, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify(payload),
  });
  if (!r.ok) return json(r.status, { error: (await r.text()).slice(0, 300) });
  const out = await r.json();
  return json(200, { ok: true, row: out[0] });
}

// Pull Ajour registration counts per project for a date range. Uses
// project_aliases so e.g. "NLSH 5-6. hæð" rolls up under "Landsspitalinn".
async function fetchAjourCountsRange(dateFrom, dateTo) {
  const [aliases, rows] = await Promise.all([
    sb('project_aliases?select=canonical_name,alias'),
    fetchAllPages(`ajour_registrations?select=project_name,execution_date&execution_date=gte.${dateFrom}&execution_date=lte.${dateTo}`),
  ]);
  const aliasMap = {};
  for (const a of aliases) aliasMap[a.alias] = a.canonical_name;
  const out = {};
  for (const r of rows) {
    const canonical = aliasMap[r.project_name] || r.project_name;
    out[canonical] = (out[canonical] || 0) + 1;
  }
  return out;
}

async function sb(path) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` },
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

async function fetchAllPages(path) {
  // 2026-08-13 afkastalagfæring: síðurnar voru sóttar Í RÖÐ (email_digest í
  // ársglugganum er ~9.200 raðir = ~10 síður × RTT ≈ meirihluti 5,5s
  // svartíma /api/worksites). Fyrsta síðan biður nú um count=exact og
  // afgangurinn er sóttur SAMHLIÐA — sama niðurstaða, ~2×RTT í stað N×RTT.
  const pageSize = 1000;
  // 2026-09-10 — EINKVÆM RÖÐUN ER SKILYRÐI FYRIR SAMHLIÐA SÍÐUM, ekki snyrtimennska.
  // Síðurnar hér að neðan eru sóttar SAMHLIÐA sem sjálfstæðar Range-beiðnir.
  // Án einkvæmrar röðunar lofar PostgREST engri fastri röð milli beiðna, svo
  // síða 2 og 3 geta skarast eða sleppt röðum. Það gerðist í reynd: lifandi
  // /api/worksites gaf total_ajour_registrations 12.742 -> 12.608 -> 12.588 í
  // þremur köllum í röð, en rétta talan fyrir 2026 er 13.182 (mælt í SQL sama
  // dag). Allar þrjár voru rangar og engin villa sást. Sama fall sækir
  // timavera_entries (order=date.asc — dagsetning er EKKI einkvæm) og invoices
  // (order=gjalddagi — ekki einkvæmt), þ.e. rukkunartölur.
  // Lausn: `id` er alltaf síðasti röðunarlykillinn. Allar fimm töflurnar sem
  // kalla hingað (ajour_registrations, timavera_entries, invoices,
  // bank_transactions, email_digest) hafa `id` sem frumlykil — staðfest.
  // Kalli einhver þetta á töflu án `id` fellur beiðnin með 400: hávær villa er
  // betri en þögul vantalning.
  const slod = (() => {
    const q = path.indexOf('?');
    const grunnur = q < 0 ? path : path.slice(0, q);
    const hlutar = q < 0 ? [] : path.slice(q + 1).split('&');
    const i = hlutar.findIndex((h) => h.startsWith('order='));
    if (i < 0) { hlutar.push('order=id.asc'); }
    else if (!hlutar[i].slice(6).split(',').some((k) => k === 'id' || k.startsWith('id.'))) {
      hlutar[i] = hlutar[i] + ',id.asc';
    }
    return grunnur + '?' + hlutar.join('&');
  })();
  const fetchPage = async (from, withCount) => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${slod}`, {
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Range': `${from}-${from + pageSize - 1}`,
        'Range-Unit': 'items',
        ...(withCount ? { 'Prefer': 'count=exact' } : {}),
      },
    });
    if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return { rows: await r.json(), contentRange: r.headers.get('content-range') || '' };
  };
  const first = await fetchPage(0, true);
  const out = first.rows.slice();
  // Content-Range: "0-999/9199" → heildarfjöldi á eftir skástrikinu.
  const total = parseInt((first.contentRange.split('/')[1] || ''), 10);
  if (!Number.isFinite(total) || total <= pageSize) {
    // Óþekkt heild (ólíklegt) → gamla röð-hegðunin sem öryggisnet.
    if (first.rows.length === pageSize) {
      let from = pageSize;
      while (true) {
        const p = await fetchPage(from, false);
        out.push(...p.rows);
        if (p.rows.length < pageSize) break;
        from += pageSize;
      }
    }
    return out;
  }
  const rest = [];
  for (let from = pageSize; from < total; from += pageSize) rest.push(from);
  const pages = await Promise.all(rest.map((f) => fetchPage(f, false)));
  for (const p of pages) out.push(...p.rows);
  return out;
}

// Pull the "core" identifying token from a project name — drop common prefixes
// and noise so substring matching against emails is more accurate.
// 11.11.2026: „Sidumuli 21" (Tímavera) fann ekki „Síðumúli 21" í pósti — brjóta niður broddstafi, ð→d, þ→th, æ→ae, ö→o.
function foldIs(s) {
  return String(s || '').toLowerCase()
    .replace(/þ/g, 'th').replace(/ð/g, 'd').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function extractCore(name) {
  if (!name) return '';
  let n = name.toLowerCase();
  // Drop sick-leave / "almennt" buckets — won't match real emails
  if (n.includes('veikindi') || n.includes('sick') || n.includes('almennt') || n.includes('work at home')) return '';
  // Strip leading "!!!", trailing /numbers
  n = n.replace(/^[!\s]+/, '').trim();
  // Take the most distinctive 2–3 words
  const parts = n.split(/[\s,\-]+/).filter(p => p && p.length > 2);
  return parts.slice(0, 2).join(' ');
}

function round1(n) { return Math.round(n * 10) / 10; }
function cors() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
  };
}
function json(statusCode, payload) {
  return resp(statusCode, JSON.stringify(payload), { 'content-type': 'application/json', ...cors() });
}
function resp(statusCode, body, headers) { return { statusCode, headers, body }; }

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports._sameinaStodur = sameinaStodur; exports.handler = _V.vafinn(exports.handler, { fall: 'worksites' }); }
