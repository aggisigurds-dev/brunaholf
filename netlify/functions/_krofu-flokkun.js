// _krofu-flokkun.js — EIN skilgreining á „ógreitt" og „ósent" fyrir Brunahólf.
//
// Notað af: krofu-yfirlit-bru.js (Kröfu yfirlit) og verkkaupar.js (Viðskiptavinir).
//
// Af hverju þetta er sér skrá (31.10.2026, allsherjar úttekt): tvítalningin frá 20.10
// (drög sem voru þegar komin í Payday töldust líka „ósent") var aðeins löguð í Kröfu
// yfirliti. Viðskiptavinir-síðan hélt eigin afriti af reglunum og sýndi 70,4 m.kr.
// „ógreitt" (Payday-drög og faldar kröfur taldar með) og 82,8 m.kr. „ósent" (41,3 m.kr.
// af því þegar í Payday) á meðan Kröfu yfirlit sagði 6,2 m.kr. Reglurnar búa nú hér og
// hvergi annars staðar — breyting á einum stað gildir á báðum síðum.

const digits = (s) => String(s || '').replace(/\D/g, '');
const lc = (s) => String(s || '').trim().toLowerCase();

// Status-flokkun (case-insensitive). Allt sem er hvorki greitt, kreditfært/
// cancelled né draft telst ÓGREITT (þ.m.t. Payday `SENT`).
const PAID = new Set(['greitt', 'greidd', 'greiddur', 'paid']);
const CREDIT = new Set(['kreditreikningur', 'kreditfærður', 'kreditfaerdur', 'credit', 'cancelled', 'cancel', 'reversed']);
const DRAFT = new Set(['drög', 'drog', 'draft']);
// invoice_drafts-staða sem þýðir að drögin eru EKKI ósend (reikningsfærð, ógild, sleppt, sameinuð).
const EKKI_OSENT = new Set(['invoiced', 'void', 'skipped', 'merged']);

/* Ó-rukkanleg „verk" í Tímaveru og gata/Ajour-verk (15.11.2026, sjálfvirk drög í drog-timar.js).
 * Reglan bjó í fimm afritum sem víkja hvert frá öðru: index.html NON_BILLABLE (×2), fjarmal-yfirlit.js NON_BILLABLE,
 * unbilled-hours.js (SQL) og field-app.js SKIP. Hér er SAMMENGI þeirra — strangara en hvert afrit, því sjálfvirk drög
 * mega frekar sleppa verki (það er stofnað handvirkt) en stofna drög á veikindi, frí eða eigin vinnu fyrirtækjanna.
 * GATA = isGata í index.html (5 afrit, öll eins): rukkað eftir götum/Ajour, aldrei eftir Tímaveru-tímum. EKKI `dalveg|hringbraut` úr
 * fjarmal-yfirlit.js — mælt 15.11.2026 á 174 verkheitum greip það Dalveg 18/24/26, Endurvinnsluna Dalvegi og Pizzuna Hringbraut,
 * sem eru tímaverk; aðeins Dalvegur 30 er gata-verk (og ber source 'timavera' í Verðskrá, svo nafnið verður að grípa það). */
const ORUKKANLEGT = /almennt|veikindi|veik|sick|work.?at.?home|heiman|kaffi|fundir|orlof|fr[ií]|p[aá]ska|jó?l|innr[ií]|sl[oö]kkvit|slokkvit|^brunah[óo]lf|brunahólf verkstæði/i;
const GATA = /landssp[ií]tal|landsspital|nlsh|heklu|dalvegur\s*30/i;

// Lykillinn sem krofur_yfirlit_meta (greitt/falið/sent) notar.
const invKey = (r) => `${r.source || 'x'}|${r.tilvisun || r.id}`;
const draftKey = (d) => `draftinv|${d.worksite_name}|${String(d.work_month || '')}`;

/* Verkstaður → greiðandi. Sami verkstaður („Landsspitalinn") er rukkaður af einum
 * greiðanda („ÞG verktakar ehf."). Handvirk tenging í customer_worksite_map gengur
 * fyrir ('manual' fremst), verðskráin fyllir í eyðurnar. kt greiðandans: kortið
 * sjálft, svo fyrri Payday-reikningar á sama nafni. */
function greidendur({ cwmap, pguide, invoices }) {
  const worksiteToPayer = new Map();  // lc(worksite) -> payer customer_name
  // 12.10.2026: kt og tilvísun verkstaðarins úr kortinu sjálfu (✎ Greiðandi í Kröfu yfirliti) — áður
  // kom kt AÐEINS úr fyrri Payday-reikningum á sama nafni, svo nýr greiðandi stóð kt-laus.
  const wsKt = new Map(), wsTilv = new Map();
  // 01.11.2026: öryggisfé (customer_worksite_map.retention_pct > 0) → prósentur sem Payday-reikningurinn má vera lægri um. Sjá sjalfvirkTenging.
  const wsHald = new Map();
  const cwRod = [...(cwmap || [])].sort((a, b) => (b.confidence === 'manual') - (a.confidence === 'manual'));
  for (const m of cwRod) {
    const w = lc(m.worksite_name), p = String(m.customer_name || '').trim();
    if (w && p && !worksiteToPayer.has(w)) {
      worksiteToPayer.set(w, p);
      if (digits(m.kt_greidanda)) wsKt.set(w, digits(m.kt_greidanda));
      if (String(m.tilvisun || '').trim()) wsTilv.set(w, String(m.tilvisun).trim());
      if (Number(m.retention_pct) > 0) wsHald.set(w, [...new Set([5, 10, Number(m.retention_pct)])]);
    }
  }
  for (const g of (pguide || [])) {
    const w = lc(g.worksite_name), p = String(g.customer_name || '').trim();
    if (w && p && !worksiteToPayer.has(w)) worksiteToPayer.set(w, p);
  }
  const payerKt = new Map();           // lc(customer_name) -> kt (digits)
  for (const inv of (invoices || [])) {
    const nm = lc(inv.customer_name), kt = digits(inv.kt_greidanda);
    if (nm && kt && !payerKt.has(nm)) payerKt.set(nm, kt);
  }
  return function resolvePayer(name) {
    const payer = worksiteToPayer.get(lc(name));
    if (!payer) return null;
    return { customer: payer, kt: wsKt.get(lc(name)) || payerKt.get(lc(payer)) || '', tilvisun: wsTilv.get(lc(name)) || '', hald: wsHald.get(lc(name)) || [] };
  };
}

/* Sjálfvirk tenging: ósend drög ↔ Payday-reikningur sem er þegar til.
 * Agnar 20.10.2026: „láta hina hverfa eða þær mergast þegar kerfið finnur kröfuna í Payday, svo það sé ekki að tvítelja".
 *
 * VANDINN (mældur): bókarinn býr reikninginn til í Payday eftir að drögin fóru „Sent í bókun" — kerfið veit þá ekki að þetta
 * er sami hluturinn (drögin bera ekki `payday_invoice_id`, aðeins þegar reikningurinn er sendur beint úr Gerð reikninga).
 *
 * REGLAN (ströng, því röng tenging felur raunveruleg drög): sama kennitala, upphæð innan 1 kr, Payday-röð með stöðuna SENT
 * eða PAID, gjalddagi ekki fyrr en vinnumánuður drags byrjar, hver Payday-röð tengist í mesta lagi EINUM drögum (elsta drög
 * fyrst), og röð sem hangir þegar á drögum (payday_invoice_id) er frátekin. Ekkert er skrifað — drögin detta aðeins úr Ósent.
 * Skilar Map: draftKey → Payday-röðin (invoices) sem drögin eiga.
 *
 * ÖRYGGISFÉ (Agnar 01.11.2026): „5-10 er ekki afsláttur heldur öryggismörk — við fáum það allt greitt þegar verkið er búið … við sendum
 * ekki kröfurnar úr okkar kerfi heldur Payday, þess vegna standa drögin eftir". Á verkstað með retention_pct > 0 í customer_worksite_map
 * (Landsspitalinn/ÞG) er Payday-reikningurinn (100 − p)% af uppgjörinu í drögunum: R-310, 319, 343, 352, 370 og 376 (apríl–sept 2026) eru
 * allir 95% upp á krónu (sept 3.827.435 → R-376 3.636.063). Þar passar reikningur líka þegar hann er 95% eða 90% (eða kortagildið) af
 * drögunum — enn með 1 kr vikmörkum og sömu skilyrðum að öðru leyti; aðrir verkstaðir passa aðeins á 100%. Mismunurinn er EKKI afsláttur:
 * hann fylgir tengingunni sem `haldid_eftir` (kr) svo hann týnist ekki — hann innheimtist þegar verkinu lýkur. */
/* „SENT Í BÓKUN" (16.12.2026, Agnar: „þau haldast í drög því það er annar sem gerir reikninginn … ekki alltaf sem hún matchar beint").
 * Mælt á 27 drögum merktum „Sent í bókun" (04.09–10.12.2026): gamla reglan fann 23; hin 4 voru tveir mánuðir á einum reikningi (2),
 * annar greiðandi (1) og önnur upphæð (1). Bókarinn dagsetur reikninginn oft aftur í mánaðarlok (allt að 25 d fyrir sendingu), svo
 * „eftir sendingu" er mælt á gjalddaga með 14 daga svigrúmi, og útgáfudagurinn má aldrei vera fyrir vinnumánuðinum.
 *
 * Með `metaBy` (krofur_yfirlit_meta eftir inv_key) gilda strangari reglur um sent drög: þau parast AÐEINS þegar einn reikningur kemur
 * til greina og ekkert annað sent drag á þann eina kost. Tvírætt parast aldrei — það verður tillaga (porunTillogur). Lítill munur
 * (0,1 %, mest 1.000 kr) parast aðeins á sent drag og einan kost. `wf_state.porun_hafnad` eru reikningar sem notandinn aftengdi; þeir
 * parast ekki aftur sjálfkrafa. Án `metaBy` ræður gamla röðin (elsta drög fyrst).
 * Reikningsfærð drög án payday_invoice_id halda sínum reikningi frá — annars grípur næsti mánuður á sömu upphæð hann. */
const dags10 = (x) => (x ? String(x).slice(0, 10) : '');
const metaDrags = (metaBy, d) => (metaBy && metaBy.get(draftKey(d))) || {};
const hafnadir = (mt) => new Set(((mt && mt.wf_state && mt.wf_state.porun_hafnad) || []).map(String));
const gilturDragi = (d) => d.payday_invoice_id == null && d.worksite_name && /^\d{4}-\d{2}$/.test(String(d.work_month || '')) && (+d.total_m_vsk || 0) > 0;
// Reikningurinn er ekki eldri en vinnumánuðurinn: gjalddaginn og (sé hann skráður) útgáfudagurinn.
const ekkiFyrirManud = (r, manudur) => String(r.gjalddagi || '') >= manudur && (!r.utgafudagur || dags10(r.utgafudagur) >= manudur);
const eftirSendingu = (r, mt) => !(mt && mt.sent && mt.sent_at)
  || dags10(r.gjalddagi || r.utgafudagur) >= new Date(Date.parse(dags10(mt.sent_at)) - 14 * DAGUR).toISOString().slice(0, 10);
const vikmorkSent = (amt) => Math.max(1, Math.min(1000, Math.round(amt * 0.001)));
function dragStadreyndir(d, resolvePayer) {
  const payer = (resolvePayer && (resolvePayer(d.worksite_name) || resolvePayer(d.customer_name))) || null;
  return { kt: digits(d.kennitala) || (payer && digits(payer.kt)) || '', amt: +d.total_m_vsk, manudur: d.work_month + '-01',
    faktorar: [1, ...((payer && payer.hald) || []).map((p) => 1 - p / 100)] };
}

// Með öryggisfé eru þrjár námundanir (haldið, net, heild Payday) og munurinn verður allt að 1,5 kr: þar gilda 2 kr (31.12.2026).
const passarUpphaed = (u, s) => s.faktorar.some((f) => Math.abs(u - s.amt * f) <= (f < 1 ? 2 : 1));

function sjalfvirkTenging({ drafts, invoices, resolvePayer, metaBy }) {
  const out = new Map();
  const frataekid = new Set((drafts || []).filter((d) => d.payday_invoice_id != null).map((d) => String(d.payday_invoice_id)));
  const paydayRodur = (invoices || []).filter((r) => lc(r.source) === 'payday' && /^(sent|paid)$/.test(lc(r.status)) && digits(r.kt_greidanda) && (+r.upphaed_total || 0) > 0 && r.gjalddagi);
  const radad = (drafts || []).filter(gilturDragi).sort((a, b) => String(a.work_month).localeCompare(String(b.work_month)));
  const kandidatar = radad.filter((d) => !EKKI_OSENT.has(String(d.status || '')));
  // Lausir reikningar á sömu kt sem uppfylla `passar`, elsti gjalddagi fyrst.
  const lausir = (d, s, passar) => {
    if (!s.kt) return [];
    const nei = hafnadir(metaDrags(metaBy, d));
    return paydayRodur
      .filter((r) => !frataekid.has(String(r.id)) && !nei.has(String(r.id)) && digits(r.kt_greidanda) === s.kt && ekkiFyrirManud(r, s.manudur) && passar(+r.upphaed_total))
      .sort((a, b) => String(a.gjalddagi).localeCompare(String(b.gjalddagi)));
  };
  const nakvaemir = (d, s) => lausir(d, s, (u) => passarUpphaed(u, s));
  const taka = (d, s, hit) => {
    frataekid.add(String(hit.id));
    const haldid = Math.round(s.amt - (+hit.upphaed_total));
    out.set(draftKey(d), haldid > 1 ? Object.assign({}, hit, { haldid_eftir: haldid }) : hit);
  };

  // 0. Reikningsfærð án payday-id halda sínum reikningi frá (koma ekki í svarið).
  for (const d of radad) {
    if (String(d.status || '') !== 'invoiced') continue;
    const hit = nakvaemir(d, dragStadreyndir(d, resolvePayer))[0];
    if (hit) frataekid.add(String(hit.id));
  }

  // 1. Sent í bókun: aðeins ótvírætt. 100 % upphæð gengur fyrir öryggisfjár-hlutfalli.
  const sendDrog = kandidatar.filter((d) => metaDrags(metaBy, d).sent);
  const kostir = (d) => {
    const s = dragStadreyndir(d, resolvePayer), c = nakvaemir(d, s);
    const heil = c.filter((r) => Math.abs((+r.upphaed_total) - s.amt) <= 1);
    return heil.length ? heil : c;
  };
  for (let breytt = true; breytt;) {
    breytt = false;
    for (const d of sendDrog) {
      if (out.has(draftKey(d))) continue;
      const c = kostir(d);
      if (c.length !== 1 || !eftirSendingu(c[0], metaDrags(metaBy, d))) continue;
      const keppir = sendDrog.some((x) => {
        if (x === d || out.has(draftKey(x))) return false;
        const k = kostir(x);
        return k.length === 1 && k[0] === c[0];
      });
      if (keppir) continue;
      taka(d, dragStadreyndir(d, resolvePayer), c[0]);
      breytt = true;
    }
  }
  // Það sem sent drag gæti enn átt er geymt — ósent drag má ekki hirða það.
  const geymt = new Set();
  for (const d of sendDrog) if (!out.has(draftKey(d))) for (const r of kostir(d)) geymt.add(String(r.id));

  // 2. Önnur ósend drög: eins og áður, elsta drög fyrst.
  for (const d of kandidatar) {
    if (metaDrags(metaBy, d).sent) continue;
    const s = dragStadreyndir(d, resolvePayer);
    const hit = nakvaemir(d, s).find((r) => !geymt.has(String(r.id)));
    if (hit) taka(d, s, hit);
  }

  /* ENDURGERÐUR REIKNINGUR (Agnar 14.12.2026, Tindasel: „kemur ennþá bara sent í bókun … samt er payday kominn").
   * Bókarinn setti drögin inn upp á krónu (R-389, 3.286.676), ógilti þau með kreditreikningi (R-395) og gaf út nýjan
   * reikning með breyttri upphæð (R-396, 2.958.008, greiddur 01.12). Regla 1 sá aðeins ógilta reikninginn með réttu upphæðinni,
   * svo drögin stóðu áfram „Sent í bókun" og töldust ógreidd. Mælt 14.12 á öllum ógiltum Payday-reikningum: endurgerði reikningurinn
   * er NÆSTA NÚMER á eftir kreditreikningnum, á sömu kt (Nesdekk 398→399, Krókur 393→394, Rafís 400→401, ÞG 298→299 …).
   * REGLAN (keyrir aðeins á drög sem regla 1 tengdi ekki, svo nákvæm SENT/PAID-pörun ræður alltaf):
   *  - akkeri: ÓGILTUR (CANCELLED) Payday-reikningur á sömu kt, upphæð drags ±1 kr, gjalddagi ekki fyrr en vinnumánuðurinn byrjar,
   *    sem á kreditpar (kreditPor) — hvert akkeri í mesta lagi einum drögum;
   *  - endurgerðin: Payday-reikningur númer (kredit + 1), sama kt, SENT eða PAID, jákvæður, 50–150 % af drögunum, ekki frátekinn.
   * Mismunurinn er EKKI öryggisfé: hann fer í `endurgerdur.mismunur`, aldrei í `haldid_eftir`. Aðeins reitir sem allir kallendur
   * sækja (source, status, tilvisun, kt, customer_name, upphaed_total, gjalddagi). Ekkert er skrifað. */
  const kp = kreditPor(invoices);
  const paydayNr = new Map();
  for (const r of invoices || []) if (lc(r.source) === 'payday' && /^\d+$/.test(tnorm(r.tilvisun))) paydayNr.set(tnorm(r.tilvisun), r);
  const akkeriTekid = new Set();
  for (const d of kandidatar) {
    if (out.has(draftKey(d))) continue;
    const { kt, amt, manudur } = dragStadreyndir(d, resolvePayer);
    if (!kt) continue;
    const erSent = !!metaDrags(metaBy, d).sent;
    if (erSent && kostir(d).length) continue;   // tvírætt — verður tillaga
    const akkeri = (invoices || [])
      .filter((r) => lc(r.source) === 'payday' && /cancel/.test(lc(r.status)) && !akkeriTekid.has(String(r.id)) && digits(r.kt_greidanda) === kt
        && Math.abs((+r.upphaed_total || 0) - amt) <= 1 && r.gjalddagi && String(r.gjalddagi) >= manudur && kp.has(invKey(r)))
      .sort((a, b) => String(a.gjalddagi).localeCompare(String(b.gjalddagi)))[0];
    if (!akkeri) continue;
    if (erSent && sendDrog.some((x) => { if (x === d || out.has(draftKey(x))) return false; const s = dragStadreyndir(x, resolvePayer);
      return s.kt === kt && Math.abs(s.amt - amt) <= 1 && String(akkeri.gjalddagi) >= s.manudur; })) continue;
    const kredit = kp.get(invKey(akkeri));
    const knr = tnorm(kredit.tilvisun);
    if (!/^\d+$/.test(knr)) continue;
    const ny = paydayNr.get(String(+knr + 1));
    if (!ny || frataekid.has(String(ny.id)) || hafnadir(metaDrags(metaBy, d)).has(String(ny.id)) || !/^(sent|paid)$/.test(lc(ny.status)) || digits(ny.kt_greidanda) !== kt) continue;
    const hlutfall = (+ny.upphaed_total || 0) / amt;
    if (!(hlutfall >= 0.5 && hlutfall <= 1.5)) continue;
    akkeriTekid.add(String(akkeri.id));
    frataekid.add(String(ny.id));
    out.set(draftKey(d), Object.assign({}, ny, { endurgerdur: { ogiltur: akkeri.tilvisun, kredit: kredit.tilvisun, mismunur: Math.round(amt - (+ny.upphaed_total)) } }));
  }

  // 4. Lítill munur (bókarinn námundar öðruvísi): aðeins sent drag, einn kostur og enginn keppinautur.
  const naerri = (d) => {
    const s = dragStadreyndir(d, resolvePayer);
    return lausir(d, s, (u) => Math.abs(u - s.amt) <= vikmorkSent(s.amt)).filter((r) => !geymt.has(String(r.id)));
  };
  for (const d of sendDrog) {
    if (out.has(draftKey(d)) || kostir(d).length) continue;
    const c = naerri(d);
    if (c.length !== 1 || !eftirSendingu(c[0], metaDrags(metaBy, d))) continue;
    if (sendDrog.some((x) => x !== d && !out.has(draftKey(x)) && naerri(x).includes(c[0]))) continue;
    frataekid.add(String(c[0].id));
    out.set(draftKey(d), Object.assign({}, c[0], { naerri: Math.round((+c[0].upphaed_total) - (+d.total_m_vsk)) }));
  }
  return out;
}

/* REIKNINGSFÆRÐ DRÖG ÁN PAYDAY-NÚMERS (24.12.2026): 55 af 77 drögum með stöðuna 'invoiced' bera ekki payday_invoice_id, svo ekkert sagði
 * hvaða verkstaður átti reikninginn. Tengt AÐEINS þegar nákvæmlega einn SENT/PAID Payday-reikningur kemur til greina (upphæð ±1 kr eða
 * öryggisfjár-hlutfall, sama kt sé hún þekkt, gjalddagi ekki fyrir vinnumánuðinum) og engin önnur drög eiga hann. Þar sem reikningurinn
 * bar líka worksite_match bar þeim saman (mælt á 27 pörum). Skilar Map: id reiknings → drögin. `fratekin`: id sem eiga þegar drög. */
function reikningsfaerdDrog({ drafts, invoices, resolvePayer, fratekin }) {
  const lausir = (invoices || []).filter((r) => lc(r.source) === 'payday' && /^(sent|paid)$/.test(lc(r.status)) && r.gjalddagi && !(fratekin && fratekin.has(String(r.id))));
  const ut = new Map(), tvitekid = new Set();
  for (const d of (drafts || []).filter(gilturDragi)) {
    if (String(d.status || '') !== 'invoiced' || !(+d.total_m_vsk > 1)) continue;
    const s = dragStadreyndir(d, resolvePayer);
    const c = lausir.filter((r) => ekkiFyrirManud(r, s.manudur) && (!s.kt || digits(r.kt_greidanda) === s.kt) && s.faktorar.some((f) => Math.abs((+r.upphaed_total || 0) - s.amt * f) <= 1));
    if (c.length !== 1) continue;
    const id = String(c[0].id);
    if (ut.has(id)) tvitekid.add(id); else ut.set(id, d);
  }
  for (const id of tvitekid) ut.delete(id);
  return ut;
}

/* TILLÖGUR fyrir sent drög sem parast ekki sjálfkrafa (og drög sem notandinn aftengdi): í mesta lagi þrír Payday-reikningar sem GÆTU
 * verið reikningurinn. Ekkert parast fyrr en ýtt er á „Þetta er reikningurinn". Tegundir:
 *   'sama'            sama kt og upphæð (fleiri en einn kemur til greina, eða dagsetningin passar ekki)
 *   'samanlagt'       einn reikningur = þetta drag + önnur sent drög sama greiðanda (`med`)
 *   'upphaed'         sama kt, önnur upphæð (50–200 % af dröginu)
 *   'annar_greidandi' sama upphæð á annarri kt, gjalddagi ekki meira en 14 d fyrir sendingu
 *   'payday_drog'     reikningurinn er enn drög í Payday — aðeins upplýsing, ekki parað */
const TEGUND_ROD = { sama: 0, samanlagt: 1, upphaed: 2, annar_greidandi: 3, payday_drog: 4 };
function porunTillogur({ drafts, invoices, resolvePayer, metaBy, tenging }) {
  const notad = new Set((drafts || []).filter((d) => d.payday_invoice_id != null).map((d) => String(d.payday_invoice_id)));
  for (const r of (tenging || new Map()).values()) if (r.id != null) notad.add(String(r.id));
  const rodur = (invoices || []).filter((r) => lc(r.source) === 'payday' && (+r.upphaed_total || 0) > 0 && !notad.has(String(r.id))
    && /^(sent|paid|draft|drög|drog)$/.test(lc(r.status)));
  const markmid = (drafts || []).filter((d) => {
    if (!gilturDragi(d)) return false;
    const mt = metaDrags(metaBy, d);
    return erSentIBokun(d, tenging, mt) || (hafnadir(mt).size > 0 && !mt.done && grunnOsent(d, tenging, mt));
  });
  const stad = new Map(markmid.map((d) => [d, dragStadreyndir(d, resolvePayer)]));
  const listar = new Map(markmid.map((d) => [d, []]));
  const lysa = (d) => ({ draft: draftKey(d), worksite: d.worksite_name, work_month: d.work_month, amount: +d.total_m_vsk });
  const stak = (tegund, r, drog, summa) => ({ tegund, invoice_id: r.id, tilvisun: r.tilvisun, status: r.status, amount: +r.upphaed_total,
    utgafudagur: r.utgafudagur || null, gjalddagi: r.gjalddagi || null, customer: r.customer_name || '', munur: Math.round((+r.upphaed_total) - summa),
    med: drog.map(lysa) });

  // Sameinaður reikningur: 2–4 drög sama greiðanda sem leggjast upp á krónu, og AÐEINS ein samsetning gerir það.
  const samanlagt = new Set();   // `drag|reikningur` — sami reikningur er þá ekki líka boðinn stakur
  for (const r of rodur) {
    if (!/^(sent|paid)$/.test(lc(r.status))) continue;
    const hopur = markmid.filter((d) => { const s = stad.get(d); return s.kt && s.kt === digits(r.kt_greidanda) && ekkiFyrirManud(r, s.manudur); }).slice(0, 10);
    let fundid = null, fjoldi = 0;
    for (let m = 3; m < (1 << hopur.length) && fjoldi < 2; m++) {
      const val = hopur.filter((_, i) => m & (1 << i));
      if (val.length < 2 || val.length > 4) continue;
      const summa = val.reduce((a, d) => a + stad.get(d).amt, 0);
      if (stad.get(val[0]).faktorar.some((f) => Math.abs((+r.upphaed_total) - summa * f) <= val.length)) { fundid = val; fjoldi++; }
    }
    if (fjoldi !== 1) continue;
    const summa = fundid.reduce((a, d) => a + stad.get(d).amt, 0);
    for (const d of fundid) {
      samanlagt.add(draftKey(d) + '|' + r.id);
      listar.get(d).push(stak('samanlagt', r, fundid.filter((x) => x !== d), summa));
    }
  }

  for (const d of markmid) {
    const s = stad.get(d), mt = metaDrags(metaBy, d), list = listar.get(d);
    if (!s.kt) continue;
    for (const r of rodur) {
      if (!ekkiFyrirManud(r, s.manudur) || samanlagt.has(draftKey(d) + '|' + r.id)) continue;
      const u = +r.upphaed_total, sama = digits(r.kt_greidanda) === s.kt;
      const nakv = s.faktorar.some((f) => Math.abs(u - s.amt * f) <= 1);
      if (/^(draft|drög|drog)$/.test(lc(r.status))) { if (sama && nakv) list.push(stak('payday_drog', r, [], s.amt)); }
      else if (sama && nakv) list.push(stak('sama', r, [], s.amt));
      else if (sama && u >= s.amt * 0.5 && u <= s.amt * 2 && eftirSendingu(r, mt)) list.push(stak('upphaed', r, [], s.amt));
      else if (!sama && Math.abs(u - s.amt) <= 1 && eftirSendingu(r, mt)) list.push(stak('annar_greidandi', r, [], s.amt));
    }
  }
  const out = new Map();
  for (const [d, list] of listar) {
    if (!list.length) continue;
    list.sort((a, b) => TEGUND_ROD[a.tegund] - TEGUND_ROD[b.tegund] || Math.abs(a.munur) - Math.abs(b.munur));
    out.set(draftKey(d), list.slice(0, 3));
  }
  return out;
}

/* TVÍTEKIN PAYDAY-DRÖG (Agnar 01.11.2026): „Eins og þetta — þú mátt reyna sameina". Tindasel/Deluxe Lodges: R-364 (SENT, 1.006.129 kr,
 * 55 daga gamall) og Payday-drög (R-PD-6bd6e3b2…, sama kt, sama upphæð, stofnað 01.11) birtust bæði — Ógreitt 1.006.129 OG Ósent 1.006.129,
 * þótt krafan sé ein. Drögin eru annar hlutur í Payday (annað uuid), ekki sama röðin, svo ekkert í gögnunum sjálfum tengir þau.
 *
 * REGLAN (ströng, því röng sameining felur raunveruleg drög): Payday-röð í stöðunni drög/Drög/DRAFT (ekki handvirkt merkt greitt) á sömu kt
 * og upphæð innan 1 kr og Payday-reikningur sem er ÓGREIDDUR (K.flokkaReikning = 'ogreitt', t.d. SENT) og sést í summum (ekki falinn, ekki
 * „📨 Krafa send"). Greiddur reikningur sameinar EKKI — samskonar upphæð á nýjum drögum gæti verið næsti mánuður í föstum reikningi. Hver
 * ógreiddur reikningur tekur í mesta lagi ein drög (elstu drög fyrst). Ekkert er skrifað eða eytt: drögin lifa í töflunni, detta aðeins úr
 * Ósent; verði reikningurinn greiddur/kreditfærður/falinn birtast þau aftur — þá er kominn tími til að horfa á þau.
 * Skilar Map: lykill drag-raðarinnar (invKey) → ógreidda Payday-röðin sem hún afritar.
 *
 * 16.11.2026 — tvær reglur til viðbótar (úttekt: Mannverk 10.634.769 kr stóð ÞRISVAR sem Payday-drög, falið handvirkt):
 *  (2) SAMA Payday-dragið sótt um tvær innsogsleiðir: sama kt, upphæð innan 1 kr og SAMI gjalddagi → elsta röðin stendur, hinar
 *      teljast ekki. Gjalddaginn verður að vera eins — fastur mánaðarreikningur ber sömu upphæð en annan gjalddaga og sameinast EKKI.
 *  (3) Payday-drag sem afritar ÓSEND eða send gerð-drög okkar (bókarinn stofnar reikninginn í Payday eftir „Senda í bókun" en sendir
 *      hann ekki strax): sama kt og upphæð innan 1 kr → gerð-drögin standa (þau bera Efnislistann), Payday-dragið telst ekki. Eitt á móti einu.
 *      Þarf `drafts` (+ `resolvePayer`, `tenging`); án þeirra gildir reglan ekki. Gildið í Map-inu er þá gervi-röð
 *      { source:'gerd-drog', tilvisun:'<verk>|<mánuður>' } — kallendur nota aðeins .has() og tilvísunina. */
function tvitekinPaydayDrog({ invoices, metaBy, drafts, resolvePayer, tenging }) {
  const out = new Map();
  const mtOf = (r) => (metaBy && metaBy.get(invKey(r))) || {};
  const upph = (r) => +r.upphaed_total || +r.hofudstoll || 0;
  const paydayRodur = (invoices || []).filter((r) => lc(r.source) === 'payday' && digits(r.kt_greidanda) && upph(r) > 0);
  const drog = paydayRodur.filter((r) => flokkaReikning(r, mtOf(r)) === 'drog').sort((a, b) => (+a.id || 0) - (+b.id || 0));
  const ogreidd = paydayRodur
    .filter((r) => flokkaReikning(r, mtOf(r)) === 'ogreitt' && iSummu(mtOf(r)))
    .sort((a, b) => String(a.gjalddagi || '').localeCompare(String(b.gjalddagi || '')));
  const tekid = new Set();
  for (const d of drog) {
    const kt = digits(d.kt_greidanda), amt = upph(d);
    const hit = ogreidd.find((r) => !tekid.has(String(r.id)) && digits(r.kt_greidanda) === kt && Math.abs(upph(r) - amt) <= 1);
    if (!hit) continue;
    tekid.add(String(hit.id));
    out.set(invKey(d), hit);
  }
  // (2) sama dragið um tvær innsogsleiðir — sama kt, upphæð ±1 kr, sami gjalddagi; elsta röðin (lægsta id) stendur.
  const sed = [];
  for (const d of drog) {
    if (out.has(invKey(d)) || !d.gjalddagi) continue;
    const kt = digits(d.kt_greidanda), amt = upph(d);
    const fyrri = sed.find((r) => digits(r.kt_greidanda) === kt && String(r.gjalddagi) === String(d.gjalddagi) && Math.abs(upph(r) - amt) <= 1);
    if (fyrri) out.set(invKey(d), fyrri); else sed.push(d);
  }
  // (3) Payday-drag sem afritar ósend gerð-drög okkar — eitt á móti einu, elstu gerð-drög fyrst.
  if (Array.isArray(drafts) && drafts.length) {
    const okkar = drafts
      .filter((x) => { const mt = (metaBy && metaBy.get(draftKey(x))) || {}; return (erOsent(x, tenging, mt) || erSentIBokun(x, tenging, mt)) && iSummu(mt); })
      .sort((a, b) => String(a.work_month || '').localeCompare(String(b.work_month || '')));
    const tekinD = new Set();
    for (const d of drog) {
      if (out.has(invKey(d))) continue;
      const kt = digits(d.kt_greidanda), amt = upph(d);
      const hit = okkar.find((x) => {
        if (tekinD.has(x)) return false;
        const s = dragStadreyndir(x, resolvePayer);
        return s.kt && s.kt === kt && passarUpphaed(amt, s);
      });
      if (!hit) continue;
      tekinD.add(hit);
      out.set(invKey(d), { id: null, source: 'gerd-drog', tilvisun: `${hit.worksite_name}|${hit.work_month}`, upphaed_total: +hit.total_m_vsk || 0, okkar_drog: draftKey(hit) });
    }
  }
  return out;
}

/* Flokkun einnar invoices-raðar: 'kredit' | 'greitt' | 'drog' | 'ogreitt'.
 * `mt` = krofur_yfirlit_meta-röðin (handvirkt merkt greitt telst greitt). */
function flokkaReikning(r, mt) {
  const st = lc(r.status);
  const amt = +r.upphaed_total || +r.hofudstoll || 0;
  if (CREDIT.has(st) || amt < 0) return 'kredit';
  if (PAID.has(st) || (mt && mt.paid)) return 'greitt';
  if (DRAFT.has(st)) return 'drog';
  return 'ogreitt';
}

/* Grunnurinn undir ósent: staðan er ekki invoiced/void/skipped/merged, engin Payday-röð hangir á drögunum
 * (payday_invoice_id eða sjálfvirk tenging), upphæð > 0, ekki handvirkt merkt greitt. `sent` er EKKI hér —
 * „Sent í bókun" er ekki lengur ósent (erOsent) en telst ógreitt þar til krafan parast (erSentIBokun). */
function grunnOsent(d, tenging, mt) {
  if (EKKI_OSENT.has(String(d.status || ''))) return false;
  if (d.payday_invoice_id != null) return false;
  if (d.merged_into) return false;
  if (tenging && tenging.has(draftKey(d))) return false;
  if (!((+d.total_m_vsk || 0) > 0)) return false;
  if (mt && mt.paid) return false;
  return true;
}

/* Er invoice_drafts-röð ÓSEND? Sama regla og þrep 2 í Kröfu yfirliti, nema drög merkt „Sent í bókun"
 * (krofur_yfirlit_meta.sent). Þau eru farin úr húsi til bókarans og eiga ekki heima í ósent. */
function erOsent(d, tenging, mt) {
  if (mt && mt.sent) return false;
  return grunnOsent(d, tenging, mt);
}

/* „Sent í bókun" en krafan er ekki komin inn í Payday (engin sjálfvirk pörun, ekkert payday_invoice_id,
 * ekki „Krafa send"). Telst með ógreiddu þar til pörunin tekur drögin út og Payday-röðin stendur ein eftir.
 * `done` (krafa send) er ekki hér — sú röð er þegar tekin úr summum. */
function erSentIBokun(d, tenging, mt) {
  if (!mt || !mt.sent || mt.done) return false;
  return grunnOsent(d, tenging, mt);
}

// Telst röðin í summum? Faldar raðir og „📨 Krafa send" (done) teljast ekki — sama og rollup í Kröfu yfirliti.
const iSummu = (mt) => !(mt && (mt.hidden || mt.done));

/* TVÍFARAR ÚR ÖÐRUM INNSOGUM (Agnar 03.11.2026, ÞG verktakar: „Taka tvítök"). Sami reikningur birtist tvisvar í „Kröfur sem við höfum
 * sent": Payday-röðin („310") og spegill hennar úr kröfuskrá Landsbankans (landsbankinn_krafnir, innsog 22.05.2026, „310.0", kt án
 * bandstriks). Mælt 03.11: 82 bankaraðir, allar 82 eiga Payday-tvífara með sömu kt + sama reikningsnúmeri + sama gjalddaga; 29 þeirra eru
 * hærri í bankanum (tilkynningar-/vanskilagjald), svo upphæðin er EKKI hluti af lyklinum. Payday-röðin ræður (hún ber núverandi stöðu —
 * bankaskráin er gömul mynd: „Ógreidd" 22.05 hjá Hrafnaskálanúpi þar sem Payday segir CANCELLED). Sama regla og krofur-yfirlit.js.
 * Handskráð röð úr Tekjur-skjalinu (tekjur_sheet_manual, án kt og reikningsnúmers) er tvífari þegar Payday-röð sama greiðanda ber sömu
 * upphæð OG sama greiðsludag (Reitir: „TEKJUR-NOV-GRIMSBAER" 8.772.244 greitt 19.12.2025 = R-227).
 * Ekkert er skrifað eða eytt — röðin dettur aðeins úr listum og summum. Skilar Set af invKey. */
const tnorm = (s) => String(s || '').trim().replace(/\.0+$/, '');
function tvifarar(invoices) {
  const pdNr = new Set(), pdGreitt = new Set();
  for (const r of invoices || []) {
    if (lc(r.source) !== 'payday') continue;
    if (digits(r.kt_greidanda) && tnorm(r.tilvisun)) pdNr.add(digits(r.kt_greidanda) + '|' + tnorm(r.tilvisun));
    if (r.greidsla_date) pdGreitt.add(lc(r.customer_name) + '|' + Math.round(+r.upphaed_total || 0) + '|' + r.greidsla_date);
  }
  const out = new Set();
  for (const r of invoices || []) {
    const s = lc(r.source);
    if (s === 'landsbankinn_krafnir' && pdNr.has(digits(r.kt_greidanda) + '|' + tnorm(r.tilvisun))) out.add(invKey(r));
    else if (s === 'tekjur_sheet_manual' && r.greidsla_date && pdGreitt.has(lc(r.customer_name) + '|' + Math.round(+r.upphaed_total || 0) + '|' + r.greidsla_date)) out.add(invKey(r));
  }
  return out;
}

/* KREDIT-PÖR: Payday ógildir reikning með kreditreikningi — reikningurinn fær CANCELLED, kreditreikningurinn CREDIT með mínus sömu
 * upphæð og SAMA gjalddaga (mælt 03.11 á öllum 45 pörum, t.d. ÞG 297/298 27.207.026). Í prófílnum voru það tvær „kredit"-línur sem
 * litu út eins og tvítak. Skilar Map: invKey ógilta reikningsins → kreditröðin (hver röð í mesta lagi í einu pari). */
function kreditPor(invoices) {
  const ogild = new Map();
  for (const r of invoices || []) {
    if (!/cancel/.test(lc(r.status)) || !((+r.upphaed_total || 0) > 0)) continue;
    const k = lc(r.customer_name) + '|' + Math.round(+r.upphaed_total) + '|' + (r.gjalddagi || '');
    (ogild.get(k) || ogild.set(k, []).get(k)).push(r);
  }
  const out = new Map();
  for (const c of invoices || []) {
    if (!((+c.upphaed_total || 0) < 0)) continue;
    const vid = (ogild.get(lc(c.customer_name) + '|' + Math.round(-c.upphaed_total) + '|' + (c.gjalddagi || '')) || []).find((r) => !out.has(invKey(r)));
    if (vid) out.set(invKey(vid), c);
  }
  return out;
}

/* KREDIT SEM BAKFÆRIR OPINN REIKNING — ein regla fyrir Skuldunauta og verkstaði. Payday ógildir reikninginn sem
 * kreditreikningur bakfærir, svo kreditið á FYRST við ógiltan reikning sama greiðanda á sömu upphæð (±1 kr, sami
 * gjalddagi gengur fyrir). Aðeins kredit sem á engan ógiltan reikning má jafna út opinn reikning eftir upphæð.
 * Mælt 16.12.2026: kredit fyrir ógiltan reikning var parað við endurgerða, ógreidda reikninginn, sem hvarf úr
 * útistandandi. Skilar Set af röðunum úr `opnir`. */
function kreditadirOpnir(invoices, opnir) {
  const upph = (r) => +r.upphaed_total || +r.hofudstoll || 0;
  const kt = (r) => digits(r.kt_greidanda);
  const kredit = (invoices || []).filter((r) => /credit|kredit/i.test(r.status || '') && upph(r) < 0 && kt(r));
  const ogiltir = (invoices || []).filter((r) => /cancel|afturk|felld|[óo]gild/i.test(r.status || '') && upph(r) > 0);
  const notad = new Set();
  const taka = (k, lika) => {
    const o = ogiltir.find((x) => !notad.has(x) && kt(x) === kt(k) && Math.abs(upph(x) + upph(k)) <= 1 && lika(x));
    if (o) notad.add(o);
    return !!o;
  };
  const munadarlaus = kredit.filter((k) => !taka(k, (o) => o.gjalddagi === k.gjalddagi)).filter((k) => !taka(k, () => true));
  const ut = new Set();
  for (const r of opnir || []) {
    const a = upph(r);
    const j = munadarlaus.findIndex((k) => kt(k) === kt(r) && Math.abs(a + upph(k)) <= Math.max(5000, a * 0.005));
    if (j >= 0) { munadarlaus.splice(j, 1); ut.add(r); }
  }
  return ut;
}

/* BANKATENGING (Agnar 05.12.2026: „tengir aðeins við [bókhaldið], svona til viðmiðunar og nánari staðfestingar … og kanski
 * bætir við checkmark, þegar atriði eru tengd").
 *
 * INNBORGANIR: `bok_bankafaerslur` (Bókhald, félag brunaholf, upphæð > 0) er aðalheimildin. Gamla `bank_transactions` endar
 * 15.06.2026 og gerði „líklega greitt" blint eftir það; hún er aðeins notuð fyrir dagsetningar á undan elstu Bókhalds-færslunni.
 *
 * MÁTUN — hver innborgun í mesta lagi EINU sinni, nákvæmasta parið fyrst (cost = mismunur):
 *  1. Greiddir Payday-reikningar (PAID) taka fyrst sína innborgun: sama kt, upphæð innan vikmarka, bankadagur innan ±10 d frá
 *     greiðsludegi Payday. Annars gripi ógreiddur reikningur næsta mánaðar greiðslu fyrri mánaðar (sama kúnni, svipuð upphæð).
 *  2. Ógreiddir: sama kt, −1 %/−5.000 kr til +8 %/+10.000 kr (dráttarvextir og kröfugjöld hækka greiðsluna), ekki fyrr en
 *     15 d fyrir gjalddaga — sama regla og áður í krofu-yfirlit-bru.
 *  3. Ógreiddur sem fann ekkert: NÁKVÆM upphæð (±1 kr) frá ÖÐRUM greiðanda, ekki fyrr en 60 d fyrir gjalddaga, aldrei slétt
 *     þúsund. Mælt 05.12.2026: kúnni greiddi systurfélaginu fyrir mistök og systurfélagið lagði upphæðina inn með skýringu
 *     um ranga kt. Merkt `annar_greidandi` svo það sjáist.
 * Ekkert er skrifað: tengingin er vísbending til staðfestingar (✓ Greitt hjá Agnari), ekki greiðsluskráning. */
const DAGUR = 864e5;
function bankaInnborganir(bok, gamalt) {
  const ny = (bok || []).filter((b) => (+b.upphaed || 0) > 0 && b.bokunardagur).map((b) => ({
    ref: 'bok#' + b.id, kt: digits(b.motadili_kt), amount: +b.upphaed, date: String(b.bokunardagur).slice(0, 10),
    nafn: b.motadili || '', text: [b.motadili, b.skyring_greidslu || b.skyring, b.tilvisunarnr].filter(Boolean).join(' · '),
  }));
  const fyrst = ny.reduce((m, b) => (!m || b.date < m ? b.date : m), null);
  const eldra = (gamalt || []).filter((b) => (+b.amount || 0) > 0 && b.trans_date && (!fyrst || String(b.trans_date).slice(0, 10) < fyrst))
    .map((b, i) => ({ ref: 'gamalt#' + i, kt: digits(b.kt_counterparty), amount: +b.amount, date: String(b.trans_date).slice(0, 10),
      nafn: '', text: b.text || b.description || '' }));
  return ny.concat(eldra);
}
const innanVikmarka = (bank, upph) => bank >= upph - Math.max(5000, upph * 0.01) && bank <= upph + Math.max(10000, upph * 0.08);
const ms = (d) => (d ? Date.parse(String(d).slice(0, 10)) : NaN);
function uthluta(por, notad, out) {
  por.sort((a, b) => a.cost - b.cost);
  for (const p of por) {
    if (out.has(p.lykill) || notad.has(p.b.ref)) continue;
    out.set(p.lykill, p.b); notad.add(p.b.ref);
  }
}
/* SAMANLAGÐAR GREIÐSLUR (16.12.2026): ein millifærsla fyrir fleiri en einn reikning sama greiðanda fannst aldrei, því hver
 * reikningur var borinn við eina bankafærslu. REGLAN er ströng, því röng tenging tekur raunverulega skuld úr summum: sama kt,
 * summa 2–6 reikninga = innborgunin upp á krónu (±1 kr), innborgunin ekki fyrr en 15 d fyrir gjalddaga hvers þeirra (eða
 * `passar(r, b)`), og AÐEINS ein samsetning gengur upp — tvær mögulegar er ágiskun og tengist ekki. Leitað í 12 elstu.
 * Innborgun sem þegar er notuð (`notad`) kemur ekki til greina. Skilar Map lykill → innborgun + { samanlogd: fjöldi }. */
function samanlagdarGreidslur(krofur, innborganir, { notad = new Set(), passar } = {}) {
  const ok = passar || ((r, b) => !r.gjalddagi || ms(b.date) >= ms(r.gjalddagi) - 15 * DAGUR);
  const eftirKt = new Map();
  for (const r of krofur || []) if (r.kt && r.amount > 0) (eftirKt.get(r.kt) || eftirKt.set(r.kt, []).get(r.kt)).push(r);
  for (const hopur of eftirKt.values()) hopur.sort((a, b) => String(a.gjalddagi || '').localeCompare(String(b.gjalddagi || '')));
  const ut = new Map();
  for (const b of innborganir || []) {
    if (!b.kt || notad.has(b.ref)) continue;
    const hopur = (eftirKt.get(b.kt) || []).filter((r) => !ut.has(r.lykill) && r.amount < b.amount && ok(r, b)).slice(0, 12);
    let fundid = null, fjoldi = 0;
    for (let m = 3; m < (1 << hopur.length) && fjoldi < 2; m++) {
      const val = hopur.filter((_, i) => m & (1 << i));
      if (val.length < 2 || val.length > 6) continue;
      if (Math.abs(val.reduce((a, r) => a + r.amount, 0) - b.amount) <= 1) { fundid = val; fjoldi++; }
    }
    if (fjoldi !== 1) continue;
    for (const r of fundid) ut.set(r.lykill, Object.assign({}, b, { samanlogd: fundid.length }));
    notad.add(b.ref);
  }
  return ut;
}

/* greidd: [{ lykill, kt, amount, greidsla_date }] · fratekid: [{ lykill, kt, amount, gjalddagi }] · ogreidd: sama snið ·
 * innborganir: bankaInnborganir().
 * fratekid = reikningar sem eru afgreiddir án Payday-greiðsludags (handmerkt ✓ Greitt, falin röð). Þeir taka sína innborgun
 * (sama kt, gjalddagi − 15 d … + 180 d, næsti dagur vinnur) Á UNDAN sýnilegum ógreiddum, svo greiðsla fyrri mánaðar sem Agnar
 * merkti greidda grípi ekki ógreiddan reikning næsta mánaðar. Ekkert birtist fyrir þá; þeir halda innborguninni frá.
 * Skilar { greidd, fratekid, ogreidd: Map lykill → innborgun (ogreidd + annar_greidandi) }. */
function bankaTenging({ greidd, fratekid, ogreidd, innborganir }) {
  const notad = new Set(), outG = new Map(), outF = new Map(), outO = new Map();
  const inn = innborganir || [];
  const porG = [];
  for (const r of greidd || []) {
    const gd = ms(r.greidsla_date); if (!r.kt || isNaN(gd)) continue;
    for (const b of inn) if (b.kt === r.kt && innanVikmarka(b.amount, r.amount) && Math.abs(ms(b.date) - gd) <= 10 * DAGUR)
      porG.push({ lykill: r.lykill, b, cost: Math.abs(b.amount - r.amount) + Math.abs(ms(b.date) - gd) / DAGUR });
  }
  uthluta(porG, notad, outG);
  for (const [k, b] of samanlagdarGreidslur((greidd || []).filter((r) => !outG.has(r.lykill) && r.greidsla_date), inn,
    { notad, passar: (r, b) => Math.abs(ms(b.date) - ms(r.greidsla_date)) <= 10 * DAGUR })) outG.set(k, b);
  const porF = [];
  for (const r of fratekid || []) {
    const gj = ms(r.gjalddagi); if (!r.kt || isNaN(gj)) continue;
    for (const b of inn) {
      const bd = ms(b.date);
      if (b.kt === r.kt && innanVikmarka(b.amount, r.amount) && bd >= gj - 15 * DAGUR && bd <= gj + 180 * DAGUR)
        porF.push({ lykill: r.lykill, b, cost: Math.abs(bd - gj) / DAGUR + Math.abs(b.amount - r.amount) / 1000 });
    }
  }
  uthluta(porF, notad, outF);
  const porO = [];
  for (const r of ogreidd || []) {
    const gj = ms(r.gjalddagi); if (!r.kt) continue;
    for (const b of inn) if (b.kt === r.kt && innanVikmarka(b.amount, r.amount) && (isNaN(gj) || ms(b.date) >= gj - 15 * DAGUR))
      porO.push({ lykill: r.lykill, b, cost: Math.abs(b.amount - r.amount) });
  }
  uthluta(porO, notad, outO);
  for (const [k, b] of samanlagdarGreidslur((ogreidd || []).filter((r) => !outO.has(r.lykill)), inn, { notad })) outO.set(k, b);
  const porA = [];
  for (const r of ogreidd || []) {
    if (outO.has(r.lykill) || !(r.amount > 0) || Math.round(r.amount) % 1000 === 0) continue;
    const gj = ms(r.gjalddagi);
    for (const b of inn) if (b.kt !== r.kt && Math.abs(b.amount - r.amount) <= 1 && (isNaN(gj) || ms(b.date) >= gj - 60 * DAGUR))
      porA.push({ lykill: r.lykill, b: Object.assign({}, b, { annar_greidandi: true }), cost: 0 });
  }
  // Sama innborgun gæti átt tvo reikninga á sömu upphæð frá öðrum greiðanda — þá er hún EKKI eignuð neinum (of óljóst).
  const fjoldi = new Map(); for (const p of porA) fjoldi.set(p.b.ref, (fjoldi.get(p.b.ref) || 0) + 1);
  uthluta(porA.filter((p) => fjoldi.get(p.b.ref) === 1), notad, outO);
  return { greidd: outG, fratekid: outF, ogreidd: outO };
}

/* ÓGREITT — EIN HEIMILD (24.12.2026). Reglan bjó í debtors.js (Skuldunautar) og fjórar aðrar síður höfðu hver sína: sama dag sýndu
 * Skuldunautar 5.969.053 kr, Verkstaðir 164.185 (gamla bankataflan dregin frá, óháð dagsetningu), Hreyfingar 10.140.380 (faldir taldir
 * með) og Kröfur & Tekjur 0 fyrir næsta ár. Allir lesarar kalla nú hingað; ný síða sem sýnir ógreitt á að gera það líka.
 *
 * REGLAN: Payday-staðan ræður. Reikningur er opinn þegar hann er hvorki greiddur, drög, ógiltur né kredit og upphæðin er yfir núlli.
 * Speglar úr kröfuskrá Landsbankans (tvifarar) teljast aldrei. Af opnum detta svo út: `uppgert` (✓ Greitt eða falið í Kröfu
 * yfirliti / Skuldunautum), kreditfærðir (kreditadirOpnir) og þeir sem fundust greiddir beint í banka (bankaTenging, sterk tenging).
 * Greiðsla frá öðrum greiðanda ('maybe') er aðeins vísbending og telst áfram ógreidd.
 *
 * invoices: ALLAR raðir (öll ár) — sía á ár hér tapar bæði eldri skuldum og kreditpörum. uppgert: Set af inv_key.
 * Skilar { stada: Map(id → { tegund: 'open'|'maybe'|'bank'|'credited'|'uppgert', banki }), opnir, ogreitt (raðirnar sem teljast),
 * kr (með vsk), an_vsk, n, tvifarar, kreditad, innborganir }. Röð sem er ekki í `stada` var aldrei opin. Skrifar ekkert. */
const erGreiddStada = (st) => !/[óo]grei|unpaid|partial|hluta/i.test(st) && /paid|greitt|greidd|greid/i.test(st);   // „ógreidd" inniheldur „greidd", UNPAID inniheldur „paid"
const erOgildStada = (st) => /cancel|afturk|felld|[óo]gild|void/i.test(st);
const erDragaStada = (st) => /draft|dr[öo]g/i.test(st);
const erKreditStada = (st) => /credit|kredit/i.test(st);
const medVsk = (r) => +r.upphaed_total || +r.hofudstoll || 0;
const anVsk = (r) => +r.hofudstoll || +r.upphaed_total || 0;
function utistandandi({ invoices, uppgert, bok, bank }) {
  const allir = invoices || [], merkt = uppgert || new Set();
  const innborganir = bankaInnborganir(bok, bank);
  const speglar = tvifarar(allir);
  const opnir = [], afgreiddir = [];
  for (const r of allir) {
    if (speglar.has(invKey(r))) continue;
    const st = lc(r.status), amt = medVsk(r);
    if (erKreditStada(st) && amt < 0) continue;
    if (erDragaStada(st) || erOgildStada(st) || erGreiddStada(st)) continue;
    if (amt <= 0) continue;
    (merkt.has(invKey(r)) ? afgreiddir : opnir).push(r);
  }
  // Kreditfærðir fara fyrst, svo þeir grípi enga innborgun; greiddir og handmerktir taka sína innborgun á undan opnum.
  const kreditad = kreditadirOpnir(allir.filter((r) => !speglar.has(invKey(r))), opnir);
  const lina = (r) => ({ lykill: r.id, kt: digits(r.kt_greidanda), amount: medVsk(r), gjalddagi: r.gjalddagi, greidsla_date: r.greidsla_date });
  const tenging = bankaTenging({
    greidd: allir.filter((r) => lc(r.source) === 'payday' && PAID.has(lc(r.status)) && r.greidsla_date && medVsk(r) > 0).map(lina),
    fratekid: afgreiddir.map(lina),
    ogreidd: opnir.filter((r) => !kreditad.has(r)).map(lina),
    innborganir,
  });
  const stada = new Map(), ogreitt = [];
  for (const r of afgreiddir) stada.set(r.id, { tegund: 'uppgert', banki: null });
  for (const r of opnir) {
    const b = kreditad.has(r) ? null : tenging.ogreidd.get(r.id) || null;
    const tegund = kreditad.has(r) ? 'credited' : b ? (b.annar_greidandi ? 'maybe' : 'bank') : 'open';
    stada.set(r.id, { tegund, banki: b });
    if (tegund === 'open' || tegund === 'maybe') ogreitt.push(r);
  }
  return { stada, opnir, ogreitt, tvifarar: speglar, kreditad, innborganir, n: ogreitt.length,
    kr: ogreitt.reduce((a, r) => a + medVsk(r), 0), an_vsk: ogreitt.reduce((a, r) => a + anVsk(r), 0) };
}

/* Greiðsludagur fyrir „Greitt ÁR''. Handmerkt greitt án greiðsludags: merkingardagurinn segir ekki hvenær var greitt, svo
 * eldri gjalddagi ræður (16.12.2026: sex kröfur frá 2022–2025, merktar 2026, töldust til ársins). */
function greidsluAr(r, mt, ar) {
  if (r.greidsla_date) return String(r.greidsla_date).slice(0, 10);
  const gj = String(r.gjalddagi || '').slice(0, 10);
  if (gj && gj.slice(0, 4) < ar) return gj;
  return String((mt && mt.paid_at) || gj).slice(0, 10);
}

/* Handvirkar merkingar í Kröfu yfirliti á reikningsröðum master-yfirlits Tímaveru (18.12.2026, Agnar: „uppfæra allt með stöðu
 * viðskiptavina Brunahólfs“). Master taldi reikning ógreiddan sem Kröfu yfirlit hafði merkt greiddan (Deluxe R-364: greitt 28.10 á
 * kt Slökkvitækis og áframsent, ekki í banka Brunahólfs) og taldi falda reikninga með (314, 360) — Viðskiptavinalistinn sýndi 9,4 m.
 * ógreitt, master 14,5 m. Sama regla og iSummu: merkt greitt = greitt; falið eða „Krafa send“ = utan summa (`falid`).
 * Breytir aðeins röðunum í minni, skrifar ekkert. `metaBy`: Map(inv_key → röð úr krofur_yfirlit_meta). */
function beitaHandvirkum(rows, metaBy) {
  for (const r of rows || []) {
    const mt = metaBy && metaBy.get(`payday|${r.nr}`);
    if (!mt || r.greitt) continue;
    if (mt.paid) { r.greitt = true; r.merkt_greitt = String(mt.paid_at || '').slice(0, 10) || true; }
    else if (mt.hidden || mt.done) r.falid = true;
  }
  return rows || [];
}

module.exports = { beitaHandvirkum, greidsluAr, digits, lc, PAID, CREDIT, DRAFT, EKKI_OSENT, ORUKKANLEGT, GATA, invKey, draftKey, greidendur, sjalfvirkTenging, porunTillogur, tvitekinPaydayDrog, flokkaReikning, grunnOsent, erOsent, erSentIBokun, iSummu, tvifarar, kreditPor, bankaInnborganir, bankaTenging, samanlagdarGreidslur, kreditadirOpnir, reikningsfaerdDrog, utistandandi, medVsk, anVsk, erGreiddStada, erOgildStada, erDragaStada, erKreditStada };
