// _vk-nytt.js — „Yfirlit" efst á Viðskiptavinum: hvað er nýtt hjá greiðendum Brunahólfs (Agnar 16.11.2026:
// „settu samantekt efst, updates á verkum og samskiptum, nýtt um ný verk eða beiðnir").
//
// HREIN föll (engin net-köll) svo prófin geti mælt reglurnar; verkkaupar.js sækir gögnin og kallar smida().
//   verk       — Tímavera síðustu 14 daga per verkstað (klst, menn, síðast unnið), „nýtt" ef fyrsta færsla er innan 45 daga
//   samskipti  — póstur inn/út síðustu 14 daga sem tengist skráðum greiðanda (netfang, lén eða heiti verkstaðar í efnislínu)
//   krofur     — Payday: kröfur sendar og greiðslur mótteknar síðustu 14 daga
//   beidnir    — beiðnir og ný verk úr vettvangsappinu (field_entries kind beidni / verk)
// Engu er giskað: póstur sem tengist engum skráðum greiðanda birtist ekki, verk án greiðanda er merkt þannig.

const INNRA = /almennt|veikindi|sick|work at home|kaffi|fundir|slökkvitæki ehf|brunahólf verkstæði/i;
// Almenn póstlén — lén segir ekkert um hver á netfangið, aðeins nákvæmt netfang telst.
const ALMENN_LEN = new Set(['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'live.com', 'msn.com', 'icloud.com', 'me.com',
  'simnet.is', 'internet.is', 'mi.is', 'visir.is', 'centrum.is', 'islandia.is', 'talnet.is', 'proton.me', 'protonmail.com', 'vortex.is']);
const EIGIN_LEN = /(^|\.)(brunaholf\.is|eldklar\.is|slokkvitaeki\.is)$/i;

const lc = (s) => String(s == null ? '' : s).trim().toLowerCase();
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const kr = (n) => Math.round(Number(n) || 0);
const dagur = (s) => String(s || '').slice(0, 10);
const netfongUr = (s) => (String(s || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []).map(lc);
const len = (e) => lc(e).split('@')[1] || '';
const dagaFra = (idag, n) => { const d = new Date(idag + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const efniKjarni = (s) => lc(s).replace(/^((re|fw|fwd|fs|sv|vs|svar|áframsent)\s*:\s*)+/i, '').trim();
const SJALFVIRKT = /^(automatic reply|auto(-|\s)?reply|out of office|sjálfvirkt svar|accepted|declined|tentative|samþykkt|hafnað)\s*:/i;

/** Netfang/lén → greiðandi. pör: [{ netfang, nafn }] (netfang má vera listi aðskilinn með kommu/semíkommu/bili). */
function netfangaskra(por) {
  const netf = new Map(); const lenTil = new Map();
  for (const p of por || []) {
    if (!p || !p.nafn) continue;
    for (const e of netfongUr(p.netfang)) {
      if (!netf.has(e)) netf.set(e, p.nafn);
      const l = len(e);
      if (!l || ALMENN_LEN.has(l) || EIGIN_LEN.test(l)) continue;
      // lén sem fleiri en einn greiðandi notar (bókhaldsstofa, eignaumsjón) segir ekki hver á í hlut
      if (!lenTil.has(l)) lenTil.set(l, p.nafn); else if (lenTil.get(l) !== p.nafn) lenTil.set(l, null);
    }
  }
  return { finna: (e) => netf.get(lc(e)) || lenTil.get(len(e)) || null };
}

function verkYfirlit({ timar, eldriVerk, wsOwner, verdskra, osentVerk, idag }) {
  const fra14 = dagaFra(idag, 14), fra7 = dagaFra(idag, 7);
  const eig = new Map(Object.entries(wsOwner || {}).map(([k, v]) => [lc(k), v]));
  const vs = new Set([...(verdskra || [])].map(lc));
  const os = new Map(Object.entries(osentVerk || {}).map(([k, v]) => [lc(k), v]));
  const acc = new Map();
  for (const t of timar || []) {
    const p = String(t.project || '').trim(); if (!p || INNRA.test(p)) continue;
    const d = dagur(t.date); if (!d || d > idag) continue;
    const a = acc.get(p) || { verkstadur: p, klst_14: 0, klst_7: 0, klst_45: 0, sidast: '', fyrst: d, menn: new Set(), menn45: new Set() };
    a.klst_45 += Number(t.hours) || 0; if (t.employee) a.menn45.add(t.employee);
    if (d < a.fyrst) a.fyrst = d;
    if (d >= fra14) { a.klst_14 += Number(t.hours) || 0; if (t.employee) a.menn.add(t.employee); if (d > a.sidast) a.sidast = d; }
    if (d >= fra7) a.klst_7 += Number(t.hours) || 0;
    acc.set(p, a);
  }
  const eldri = new Set([...(eldriVerk || [])].map(lc));
  const out = [];
  for (const a of acc.values()) {
    const nytt = !eldri.has(lc(a.verkstadur));
    if (!a.sidast && !nytt) continue;                       // engin vinna síðustu 14 daga og ekki nýtt verk
    out.push({ verkstadur: a.verkstadur, greidandi: eig.get(lc(a.verkstadur)) || null, klst_14: r1(a.klst_14), klst_7: r1(a.klst_7),
      klst_45: r1(a.klst_45), menn: (a.sidast ? a.menn : a.menn45).size, sidast: a.sidast || null, nytt, fyrst: nytt ? a.fyrst : null,
      verdskra: vs.has(lc(a.verkstadur)), osent: kr(os.get(lc(a.verkstadur))) });
  }
  // ný verk efst, svo mest unnið
  return out.sort((x, y) => (y.nytt - x.nytt) || (y.klst_14 - x.klst_14) || x.verkstadur.localeCompare(y.verkstadur, 'is'));
}

function samskiptaYfirlit({ postur, skra, verkstadir, wsOwner, idag }) {
  const fra = dagaFra(idag, 14);
  // Aðeins SÉRTÆK verkstaðarheiti (sama regla og samskiptaleitin í prófílnum, verkkaupar.js): tölustafur, tvö orð eða ≥ 10 stafir.
  // Mælt 16.11.2026: verkstaður sem heitir „Brunaþéttingar" tengdi BYKO-póst með það orð í efnislínu við Hótel Lóu.
  const sertaekt = (s) => !/^brunaþéttingar?$/i.test(s) && (/\d/.test(s) || /\s/.test(s) || s.length >= 10);
  const vsNofn = [...new Set((verkstadir || []).map((v) => String(v || '').trim()).filter((v) => v.length >= 6 && !INNRA.test(v) && sertaekt(v)))]
    .sort((a, b) => b.length - a.length);
  const eig = new Map(Object.entries(wsOwner || {}).map(([k, v]) => [lc(k), v]));
  const out = []; const sed = new Map();
  for (const m of (postur || []).slice().sort((a, b) => String(b.received_at).localeCompare(String(a.received_at)))) {
    const d = dagur(m.received_at); if (!d || d < fra) continue;
    const ut = /sent/i.test(m.folder || '');
    const motadilar = ut ? netfongUr(m.to_addresses) : [lc(m.sender_email)];
    if (!ut && EIGIN_LEN.test(len(m.sender_email))) continue;            // okkar eigin póstur í innhólfi
    if (SJALFVIRKT.test(String(m.subject || '').trim())) continue;        // sjálfvirk svör og fundarboðssvör eru ekki samskipti
    let greidandi = null, netfang = null;
    for (const e of motadilar) { const g = skra.finna(e); if (g) { greidandi = g; netfang = e; break; } }
    if (!greidandi && erSlokkvitaekisHolf(m.account)) continue;           // 16.12.2026: verkstaðarheiti eitt dugar ekki úr Slökkvitækis-hólfi
    let verkstadur = null;
    const efni = lc(m.subject);
    for (const v of vsNofn) if (efni.includes(lc(v))) { verkstadur = v; break; }
    if (!greidandi && verkstadur) greidandi = eig.get(lc(verkstadur)) || null;
    if (!greidandi && !verkstadur) continue;                              // tengist engum skráðum — sýnum ekki
    const lykill = (greidandi || verkstadur) + '|' + efniKjarni(m.subject);
    const fyrri = sed.get(lykill);
    if (fyrri) { fyrri.fjoldi++; continue; }                              // sami þráður: nýjasta línan + fjöldi
    const lina = { id: m.id, dags: d, kl: String(m.received_at || '').slice(11, 16), att: ut ? 'ut' : 'inn',
      fra: ut ? null : (m.sender_name || m.sender_email || ''), netfang: netfang || motadilar[0] || '',
      efni: String(m.subject || '').trim() || '(ekkert efni)', brot: String(m.snippet || '').trim().slice(0, 140),
      greidandi, verkstadur, holf: m.account || '', fjoldi: 1 };
    sed.set(lykill, lina); out.push(lina);
  }
  return out;
}

/** krofur: Payday-raðir þegar flokkaðar af kallanda ({ flokkur:'greitt'|'ogreitt'|… }) — kredit og drög koma ekki hingað. */
function krofuYfirlit({ reikningar, nafnFyrirKt, idag }) {
  const fra = dagaFra(idag, 14);
  const out = [];
  for (const v of reikningar || []) {
    const nafn = (nafnFyrirKt && nafnFyrirKt(v.kt_greidanda)) || v.customer_name || '';
    const upp = kr(v.upphaed_total); if (upp <= 0) continue;
    const gr = dagur(v.greidsla_date);
    if (v.flokkur === 'greitt' && gr && gr >= fra && gr <= idag) out.push({ teg: 'greidd', dags: gr, greidandi: nafn, upphaed: upp, nr: v.tilvisun || '' });
    const ut = dagur(v.utgafudagur) || (dagur(v.gjalddagi) <= idag ? dagur(v.gjalddagi) : '');
    if (ut && ut >= fra && ut <= idag) out.push({ teg: 'send', dags: ut, greidandi: nafn, upphaed: upp, nr: v.tilvisun || '' });
  }
  return out.sort((a, b) => b.dags.localeCompare(a.dags) || (a.teg === 'greidd' ? -1 : 1));
}

function beidnaYfirlit({ faerslur, wsOwner, idag }) {
  const fra = dagaFra(idag, 30);
  const eig = new Map(Object.entries(wsOwner || {}).map(([k, v]) => [lc(k), v]));
  return (faerslur || []).filter((f) => dagur(f.created_at) >= fra)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .map((f) => ({ id: f.id, teg: f.kind === 'verk' ? 'verk' : 'beidni', dags: dagur(f.created_at), verkstadur: f.worksite_name || '',
      greidandi: eig.get(lc(f.worksite_name)) || null, hofundur: f.author || f.employee || '',
      texti: [f.item_label, f.note].filter(Boolean).join(' — ').slice(0, 160), stada: f.status || '', flokkur: f.category || '' }));
}

function smida(g) {
  const idag = g.idag || new Date().toISOString().slice(0, 10);
  const verk = verkYfirlit({ timar: g.timar, eldriVerk: g.eldriVerk, wsOwner: g.wsOwner, verdskra: g.verdskra, osentVerk: g.osentVerk, idag });
  const skra = netfangaskra(g.netfong);
  const verkstadir = [...new Set([...Object.keys(g.wsOwner || {}), ...verk.map((v) => v.verkstadur)])];
  const samskipti = samskiptaYfirlit({ postur: g.postur, skra, verkstadir, wsOwner: g.wsOwner, idag });
  const krofur = krofuYfirlit({ reikningar: g.reikningar, nafnFyrirKt: g.nafnFyrirKt, idag });
  const beidnir = beidnaYfirlit({ faerslur: g.faerslur, wsOwner: g.wsOwner, idag });
  const fra7 = dagaFra(idag, 7);
  const greidd = krofur.filter((k) => k.teg === 'greidd'), send = krofur.filter((k) => k.teg === 'send');
  const iGangi = verk.filter((v) => v.sidast);
  return {
    verk, samskipti, krofur, beidnir,
    talning: {
      verk_i_gangi: iGangi.length, klst_14: r1(iGangi.reduce((s, v) => s + v.klst_14, 0)),
      ny_verk: verk.filter((v) => v.nytt).length, verk_an_greidanda: verk.filter((v) => !v.greidandi).length,
      samskipti_7: samskipti.filter((s) => s.dags >= fra7).reduce((s, x) => s + x.fjoldi, 0),
      greitt_14: greidd.reduce((s, k) => s + k.upphaed, 0), greitt_14_n: greidd.length,
      sent_14: send.reduce((s, k) => s + k.upphaed, 0), sent_14_n: send.length,
      beidnir_opnar: beidnir.filter((b) => !b.stada || b.stada === 'new').length,
    },
    timabil: { fra_14: dagaFra(idag, 14), fra_45: dagaFra(idag, 45), til: idag },
  };
}

/** Gata + húsnúmer → ilike-mynstur (PostgREST: * = hvað sem er, _ = einn stafur) fyrir póstleit í prófíl greiðanda.
 *  Stofn götunnar (án tveggja síðustu stafa) + ending upp á 0, 1 eða 2 stafi + bil + húsnúmer — beygingin skiptir þá ekki máli
 *  („Grensásvegur/-vegi/-veg 10", „Síðumúli/-múla 21") en EKKERT annað má standa á milli. Sérhljóðar og d/ð/þ eru „_" því
 *  ilike þekkir ekki broddstafi („Sidumuli" í Tímaveru ↔ „Síðumúli" í pósti). Skilar null ef heitið er ekki gata + númer. */
function gotuMynstur(w) {
  const m = String(w || '').trim().match(/^(\S{6,})\s+(\d+\s?\w?)$/);
  if (!m) return null;
  const stofn = m[1].slice(0, -2).replace(/[*,()%]/g, ' ').replace(/[aeiouyádðþéíóúýæöàäâèêëìîïòôùüû]/gi, '_');
  const nr = m[2].replace(/[*,()%]/g, '');
  return ['', '_', '__'].map((e) => `*${stofn}${e} ${nr}*`);
}

/* 16.11.2026 — „Ertu með allar upplýsingar um þá sem eiga ósendar kröfur?" (Agnar). Hrein föll, engin netköll.
   vantarADrog: reitir sem vantar á drögin SJÁLF (heiti reita, aldrei gildi).
   greidandaGat: það sem vantar hjá einum greiðanda til að senda reikning — les svar /api/verkkaupar?name=. */
function vantarADrog(d) {
  const tomt = (v) => !String(v == null ? '' : v).trim();
  return [tomt(d && d.customer_name) && 'greiðandi', tomt(d && d.kennitala) && 'kennitala', tomt(d && d.heimilisfang) && 'heimilisfang'].filter(Boolean);
}
// Gata + húsnúmer í samanburðarhæfu formi: „Vesturvör 30B, 200 Kópavogur" og „Vesturvör 30B 200 Kópavogi" → „vestu 30".
function heimilisLykill(a) {
  const m = String(a || '').trim().toLowerCase().match(/^(\S+)\s+(\d+)/);
  return m ? m[1].slice(0, 5) + ' ' + m[2] : '';
}
function greidandaGat(p) {
  p = p || {};
  const info = p.info || {}; const pd = p.payday || null;
  const drog = p.drog || []; const kort = p.map || []; const verdskra = p.worksites || [];
  const verk = [...new Set(drog.map((x) => x.worksite_name).filter(Boolean))];
  const medTaxta = (w) => verdskra.some((r) => r.worksite_name === w && (Number(r.dagvinna_rate) > 0 || Number(r.fixed_amount) > 0 || r.source === 'ajour'));
  const kortNetfang = kort.some((m) => verk.includes(m.worksite_name) && String(m.netfang || '').trim());
  const pdHeim = pd && pd.heimilisfang ? [pd.heimilisfang, pd.postnr, pd.baer].filter(Boolean).join(' ') : '';
  const misraemi = [];
  for (const x of drog) {
    const a = heimilisLykill(x.heimilisfang); const b = heimilisLykill(pdHeim || info.heimilisfang);
    if (a && b && a !== b) misraemi.push({ verk: x.worksite_name, manudur: x.work_month, drog: x.heimilisfang, skrad: pdHeim || info.heimilisfang });
  }
  const ut = {
    kennitala: !!String(p.kt || info.kennitala || '').trim(),
    netfang: !!(String(info.invoice_email || '').trim() || (pd && String(pd.netfang || '').trim()) || kortNetfang),
    payday: !!pd,
    heimilisfang: !!(String(info.heimilisfang || '').trim() || pdHeim || drog.some((x) => String(x.heimilisfang || '').trim())),
    taxta_vantar: verk.filter((w) => !medTaxta(w)),
    drog_vantar: drog.filter((x) => (x.vantar || []).length).map((x) => ({ verk: x.worksite_name, manudur: x.work_month, vantar: x.vantar })),
    heimilisfang_misraemi: misraemi,
  };
  ut.i_lagi = ut.kennitala && ut.netfang && ut.payday && ut.heimilisfang && !ut.taxta_vantar.length && !ut.drog_vantar.length && !misraemi.length;
  return ut;
}

/* 16.12.2026 (Agnar: „Fullt af vidskiptavinum fra slokkvitæki eru inni hja brunaholf.. taka ut"): customer_worksite_map fékk staði
 * rekstrarfélaga og hótelkeðju Slökkvitækis afritaða (fyrirtaeki → kortið, 06/2026) án þess að Brunahólf hafi nokkurt verk hjá þeim.
 * Greiðandi er AÐEINS Slökkvitækis þegar hann á enga Brunahólfs-slóð (Payday-reikning, drög, verðskrá, customer_info, Tímaveru)
 * OG kennitalan er í þjónustu Slökkvitækis. Hvort tveggja verður að standast — annars er hann sýndur. */
const tolur = (s) => String(s || '').replace(/\D/g, '');
/** Greiðendur í kortinu sem eiga ENGA Brunahólfs-slóð → Map(nafn með lágstöfum → Set af kennitölum, aðeins tölustafir).
 *  `unnin` = verkstaðir (lágstafir, eftir alias) sem hafa Tímaveru-tíma. */
function anBrunaholfsSlodar({ pg, info, map, inv, drafts, unnin }) {
  const kand = new Map();
  for (const m of map || []) {
    const n = lc(m.customer_name); if (!n) continue;
    const k = kand.get(n) || kand.set(n, { kts: new Set(), ws: new Set() }).get(n);
    if (tolur(m.kt_greidanda).length === 10) k.kts.add(tolur(m.kt_greidanda));
    if (m.worksite_name) k.ws.add(lc(m.worksite_name));
  }
  const vinna = new Set([...(unnin || [])].map(lc));
  const ut = new Map();
  for (const [n, k] of kand) {
    const hann = (nafn, kt) => lc(nafn) === n || k.kts.has(tolur(kt));
    const slod = (pg || []).some((p) => hann(p.customer_name, p.kennitala))
      || (info || []).some((i) => hann(i.customer_name, i.kennitala))
      || (inv || []).some((v) => hann(v.customer_name, v.kt_greidanda))
      || (drafts || []).some((d) => hann(d.customer_name, d.kennitala) || (!lc(d.customer_name) && k.ws.has(lc(d.worksite_name))))
      || [...k.ws].some((w) => vinna.has(w));
    if (!slod) ut.set(n, k.kts);
  }
  return ut;
}
/** Kandidatarnir sem eru í þjónustu Slökkvitækis (thjonustuKt = kennitölur fyrirtaeki með er_i_thjonustu). */
function slokkvitaekiGreidendur(kandidatar, thjonustuKt) {
  const thj = new Set([...(thjonustuKt || [])].map(tolur));
  return new Set([...kandidatar].filter(([, kts]) => [...kts].some((k) => thj.has(k))).map(([n]) => n));
}
// Pósthólf Slökkvitækis/Eldklárs — tilboð og úttektarskýrslur þaðan eiga ekki heima á síðu Brunahólfs nema greiðandinn sé þekktur.
const erSlokkvitaekisHolf = (a) => /@eldklar\.is$|^slokkvitaeki@brunaholf\.is$/i.test(String(a || '').trim());

/* „Athugasemd við útreikninga" (Agnar 16.12.2026: „þa sem eru með athugasemnd vid utreikninga" efst): minnismiði á OPNUM útreikningi —
 * 📝 í Kröfu yfirliti (krofur_yfirlit_meta.note á draftinv|/timavera|) eða „05 Athugasemd" draganna sjálfra. Sjálfvirkar kerfislínur
 * og 🔒tímar-merkið eru ekki athugasemd. */
function hreinAthugasemd(s) {
  return String(s || '')
    .replace(/Handvirkt skráð í Vinn[au]bók\s*\([^)]*\)/gi, '')
    .replace(/^\s*Samreikningur \d{4}-\d{2}[^\n]*$/gmi, '')
    .replace(/🔒\s*tímar/gi, '')
    .replace(/\s+/g, ' ').trim();
}
/** opin = drög sem eru ósend eða í bókun, hvert með `greidandi`; allDrafts = öll drög (svo Tímavera-nóta á verki sem á þegar drög
 *  teljist ekki tvisvar). Skilar Map(greiðandi → [{ texti, uppruni, verk, manudur }]), nýjasti mánuður fremst. */
function utreikningsAthugasemdir({ opin, meta, allDrafts, wsOwner, idag }) {
  const metaBy = new Map((meta || []).map((m) => [m.inv_key, m]));
  const ut = new Map(); const sed = new Set();
  const baeta = (nafn, texti, uppruni, verk, manudur) => {
    const t = String(texti || '').replace(/\s+/g, ' ').trim();
    if (!nafn || !t || sed.has(nafn + '|' + t)) return;
    sed.add(nafn + '|' + t);
    (ut.get(nafn) || ut.set(nafn, []).get(nafn)).push({ texti: t.slice(0, 240), uppruni, verk, manudur });
  };
  const nota = (key) => { const m = metaBy.get(key); return m && !m.hidden && !m.done ? m.note : null; };
  for (const d of opin || []) {
    // samreikningur ber mánuðina sem runnu inn í hann — nótur á þeim fylgja
    const man = [d.work_month, ...(Array.isArray(d.merged_from) ? d.merged_from.map((x) => x && x.work_month) : [])].filter(Boolean);
    for (const m of man) for (const teg of ['draftinv', 'timavera']) baeta(d.greidandi, nota(teg + '|' + d.worksite_name + '|' + m), 'krofuyfirlit', d.worksite_name, m);
    baeta(d.greidandi, hreinAthugasemd(d.notes), 'drog', d.worksite_name, d.work_month);
  }
  // Nóta á áætlaðri Tímaveru-röð sem á engin drög enn (órukkað), síðustu 3 mánuðir.
  const meidDrog = new Set((allDrafts || []).map((d) => d.worksite_name + '|' + d.work_month));
  const fra = dagaFra(idag, 92).slice(0, 7);
  for (const m of meta || []) {
    const p = String(m.inv_key || '').split('|');
    if (p[0] !== 'timavera' || p.length !== 3 || p[2] < fra || meidDrog.has(p[1] + '|' + p[2])) continue;
    baeta((wsOwner || {})[p[1]], nota(m.inv_key), 'krofuyfirlit', p[1], p[2]);
  }
  for (const l of ut.values()) l.sort((a, b) => String(b.manudur).localeCompare(String(a.manudur)));
  return ut;
}

const OKKAR = /@(brunaholf|eldklar|slokkvitaeki)\.|^brunaholfehf@gmail\.com$/i;
const hreintEfni = (s) => String(s || '').replace(/^\s*((re|sv|aw|fw|fwd|fs|tr)\s*:\s*)+/i, '').replace(/\s+/g, ' ').trim();
const netfongIr = (s) => (String(s || '').match(/[^\s<>,;"'()]+@[^\s<>,;"'()]+\.[a-z]{2,}/gi) || []).map((x) => x.toLowerCase());

/** Tillögur að verkum úr pósti (færðar úr verkkaupar.js samningar()). post = email_digest raðir, NÝJASTI fyrst. */
function tilbodsTillogur(post, { skrad = new Set(), kunniNetfangs = new Map(), hamark = 15 } = {}) {
  // þræðir eftir hreinsaðri efnislínu; pósturinn kemur nýjastur fyrst, svo fyrsti póstur þráðar er sá nýjasti
  const thraedir = new Map();
  for (const m of post) {
    const efni = hreintEfni(m.subject);
    if (!efni) continue;
    const key = ('mail:' + efni.toLowerCase()).slice(0, 300);
    if (skrad.has(key)) continue;
    const fra = String(m.sender_email || '').toLowerCase();
    const fraOkkur = OKKAR.test(fra);
    let t = thraedir.get(key);
    if (!t) thraedir.set(key, t = { uppruni: key, efni, sidast: m.received_at, holf: m.account || '', fjoldi: 0, fraOkkur: false, nyjastFraOkkur: fraOkkur, motadili: null, tilAdila: null, bhHolf: false });
    t.fjoldi++;
    if (!erSlokkvitaekisHolf(m.account)) t.bhHolf = true;
    if (fraOkkur) { t.fraOkkur = true; if (!t.tilAdila) t.tilAdila = netfongIr(m.to_addresses).find((e) => !OKKAR.test(e)) || null; }
    else if (!t.motadili) t.motadili = { netfang: fra, nafn: m.sender_name || null };
  }
  // 16.12.2026 (Agnar: „Fullt af vidskiptavinum fra slokkvitæki eru inni hja brunaholf.. taka ut"): þráður sem er AÐEINS í
  // Slökkvitækis-hólfi (slokkvitaeki@ / eldklar@) er tilboð Slökkvitækis — nema mótaðilinn sé skráður greiðandi Brunahólfs.
  const okkarKunni = (t) => { const e = (t.motadili && t.motadili.netfang) || t.tilAdila; return !!(e && kunniNetfangs.has(e)); };
  // Útboð og verðfyrirspurnir sem enginn hefur svarað (aðeins Brunahólfs-hólf) → 'fyrirspurn', osvarad. Þak 5 svo útboðstilkynningar
  // og fréttabréf ýti ekki raunverulegum tilboðsþráðum út.
  const erUtbod = (t) => !t.fraOkkur && t.bhHolf && /útboð|utbod|verðfyrirspurn/i.test(t.efni);
  let osvOrd = 0;
  const valdir = [...thraedir.values()].filter((t) => (t.fraOkkur && (t.bhHolf || okkarKunni(t))) || erUtbod(t))
    .filter((t) => !erUtbod(t) || ++osvOrd <= 5);
  valdir.sort((a, b) => String(b.sidast).localeCompare(String(a.sidast)));
  return valdir.slice(0, hamark).map((t) => {
    const md = t.motadili || (t.tilAdila ? { netfang: t.tilAdila, nafn: null } : null);
    const osvarad = erUtbod(t);
    return { uppruni: t.uppruni, efni: t.efni, sidast: t.sidast, holf: t.holf, fjoldi: t.fjoldi, motadili: md,
      greidandi: (md && kunniNetfangs.get(md.netfang)) || null,
      stada: osvarad ? 'fyrirspurn' : (t.nyjastFraOkkur ? 'tilbod_sent' : 'i_vidraedum'), osvarad };
  });
}

module.exports = { OKKAR, hreintEfni, netfongIr, tilbodsTillogur, anBrunaholfsSlodar, slokkvitaekiGreidendur, erSlokkvitaekisHolf, hreinAthugasemd, utreikningsAthugasemdir, vantarADrog, greidandaGat, heimilisLykill, gotuMynstur, INNRA, ALMENN_LEN, netfangaskra, verkYfirlit, samskiptaYfirlit, krofuYfirlit, beidnaYfirlit, smida, dagaFra };
