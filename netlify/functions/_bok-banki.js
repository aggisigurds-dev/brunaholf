// _bok-banki.js — hrein föll bankayfirlita bókhaldsins (03.12.2026, Agnar: „þegar ég set bankayfirlitið inn þá þyrfti
// að koma checkmerki við hverja tölu hvort það sé skjal tengt“). Þáttun á hreyfingayfirliti Landsbankans (xlsx),
// flokkun færslna (á hún yfirleitt að hafa fylgiskjal?) og pörun við fylgiskjöl. Engin net- eða grunnköll hér.
'use strict';

const EIGIN_KT = new Set(['5204172300', '6005080400']);
const KT_FELAGS = { brunaholf: '5204172300', slokkvitaeki: '6005080400' };
const hrein = (s) => (s == null ? null : String(s).replace(/\s+/g, ' ').trim() || null);

/* Dagsetning úr reit: ISO-strengur eða Excel-raðtala (útflutningurinn ber 23:59:52 daginn á undan → námundað). */
function dagur(v) {
  if (typeof v === 'number' && v > 20000) return new Date(Math.round(v - 25569) * 86400000).toISOString().slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  const i = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(v || '').trim());
  return i ? i[3] + '-' + i[2].padStart(2, '0') + '-' + i[1].padStart(2, '0') : null;
}

const HAUS = { 'bókunardagur': 'bokunardagur', 'vaxtadagur': 'vaxtadagur', 'mótaðili': 'motadili', 'kennitala mótaðila': 'motadili_kt', 'skýring': 'skyring',
  'skýring greiðslu': 'skyring_greidslu', 'tilvísun': 'tilvisun', 'tilvísunarnr.': 'tilvisunarnr', 'innlausnarbanki': 'innlausnarbanki', 'upphæð': 'upphaed', 'staða': 'stada' };

/* radir = blaðið sem fylki af fylkjum. Skilar { reikningur, faerslur (elsta fyrst), kedjubrot } eða { villa }.
 * Keðjuprófið: staða fyrri færslu + upphæð = staða þeirrar næstu. Brot þýðir að línur vantar í skrána. */
function lesaYfirlit(radir) {
  const r = radir || [];
  const rn = r.find((x) => x && String(x[0] || '').trim().toLowerCase() === 'reikningur');
  const reikningur = rn ? String(rn[1] || '').trim() : '';
  if (!/^\d{4}-\d{2}-\d{6}$/.test(reikningur)) return { villa: 'Fann ekki reikningsnúmer efst í skránni. Er þetta hreyfingayfirlit úr netbanka Landsbankans?' };
  const hi = r.findIndex((x) => x && String(x[0] || '').trim().toLowerCase() === 'bókunardagur');
  if (hi < 0) return { villa: 'Fann ekki hauslínuna „Bókunardagur“' };
  const dalkur = {}; r[hi].forEach((h, i) => { const k = HAUS[String(h || '').trim().toLowerCase()]; if (k) dalkur[k] = i; });
  for (const k of ['bokunardagur', 'upphaed', 'stada']) if (dalkur[k] == null) return { villa: 'Dálk vantar: ' + k };
  const faerslur = [];
  for (const x of r.slice(hi + 1)) {
    if (!x || x[dalkur.bokunardagur] == null || x[dalkur.bokunardagur] === '') continue;
    const g = (k) => (dalkur[k] == null ? null : x[dalkur[k]]);
    const d = dagur(g('bokunardagur')), u = Math.round(+g('upphaed')), s = Math.round(+g('stada'));
    if (!d || !Number.isFinite(u) || !Number.isFinite(s)) return { villa: 'Ólæsileg lína í yfirlitinu: ' + JSON.stringify(x).slice(0, 120) };
    const kt = String(g('motadili_kt') || '').replace(/\D/g, '');
    faerslur.push({ reikningur, bokunardagur: d, vaxtadagur: dagur(g('vaxtadagur')), motadili: hrein(g('motadili')), motadili_kt: kt.length === 10 ? kt : null,
      skyring: hrein(g('skyring')), skyring_greidslu: hrein(g('skyring_greidslu')), tilvisun: hrein(g('tilvisun')), tilvisunarnr: hrein(g('tilvisunarnr')),
      innlausnarbanki: hrein(g('innlausnarbanki')), upphaed: u, stada: s });
  }
  if (!faerslur.length) return { villa: 'Engar færslur í skránni' };
  // Netbankinn skilar nýjustu efst; snúið svo elsta sé fremst.
  if (faerslur[0].bokunardagur >= faerslur[faerslur.length - 1].bokunardagur) faerslur.reverse();
  let kedjubrot = 0;
  for (let i = 1; i < faerslur.length; i++) if (faerslur[i - 1].stada + faerslur[i].upphaed !== faerslur[i].stada) kedjubrot++;
  faerslur.forEach((f) => { f.lykill = [f.reikningur, f.bokunardagur, f.upphaed, f.stada, f.motadili_kt || '', f.tilvisun || '', f.tilvisunarnr || ''].join('|'); });
  return { reikningur, faerslur, kedjubrot };
}

/* Tegund færslu: á hún að hafa fylgiskjal ('skjal') eða skýrist hún öðruvísi? */
const TEGUND_HEITI = { skjal: 'Á að hafa fylgiskjal', innborgun: 'Innborgun', millifaersla: 'Milli eigin reikninga og félaga', laun: 'Laun og launatengt',
  skattar: 'Skattar og opinber gjöld', banki: 'Bankakostnaður', kortagreidsla: 'Greiðsla á kreditkort: vantar kortayfirlit og kvittanir', einstaklingur: 'Til einstaklings: þarf skýringu',
  tengt_felag: 'Milli félaganna tveggja: þarf skýringu', skattar_skyra: 'Opinber innheimta: þarf skýringu' };
/* Þessar tegundir parast sjaldan við reikning en mega ALDREI hverfa sem „þarf ekki“ (rýni endurskoðanda 03.12.2026). */
const TARF_SKYRINGU = new Set(['tengt_felag', 'einstaklingur', 'kortagreidsla', 'skattar_skyra']);
function tegundFaerslu(f) {
  const s = (f.skyring || '').toLowerCase(), n = (f.motadili || '').toLowerCase(), kt = f.motadili_kt || '';
  if (/innborgun á greiðslukort/.test(s) || s === 'visa') return 'kortagreidsla';
  const g = (f.skyring_greidslu || '').toLowerCase();
  // Færsla við HITT félagið (tvær kennitölur, tvær VSK-skrár) er ekki millifærsla á milli eigin reikninga.
  if (EIGIN_KT.has(kt) && !/úttekt/.test(s)) return KT_FELAGS[f.felag] && kt !== KT_FELAGS[f.felag] ? 'tengt_felag' : 'millifaersla';
  if (f.upphaed > 0) return 'innborgun';
  if (/^(laun|orlof|greiðslubunki|félagsgjöld|iðgjöld|lífeyrissjóður)$/.test(s) || /lífeyr|stéttarfél|verkalýðs|efling|bandalag háskólam|allianz|versicherung|rafiðnaðarsamband|vélstjóra/.test(n)) return 'laun';
  if (/aðflutningsgj|(^| )toll/.test(s + ' ' + g)) return 'skjal';                       // innflutnings-VSK: tollskjalið þarf
  const opinber = /fjársýsla|ríkissjóðsinnheimtur|^skatturinn|sýslumaðurinn/.test(n);
  if (/sýslumaðurinn/.test(n) || /eftirstöðvar/.test(s) || (opinber && /kostnaður/.test(s) && -f.upphaed > 50000) || (/fjármagnstekj/.test(s + ' ' + g) && -f.upphaed > 100000)) return 'skattar_skyra';
  if (opinber || /skattur|staðgreiðsl|skatts á/.test(s)) return 'skattar';
  if (/innheimtukrafa - kostnaður|færslugjöld|vaxtaleiðrétting|útvextir|yfirdrátt/.test(s) || (kt === '4710080280' && /gjald|þóknun|vext/.test(s))) return 'banki';
  if (kt && +kt.slice(0, 2) <= 31) return /^(laun|orlof)/.test(g) ? 'laun' : /^(reikningur|innheimt)/.test(s) ? 'skjal' : 'einstaklingur';
  return 'skjal';
}

const ORD_SLEPPA = new Set(['ehf', 'ohf', 'hf', 'sf', 'slf', 'the', 'ltd', 'gmbh', 'co']);
const ord = (s) => String(s || '').toLowerCase().replace(/\*\*-?\d+/g, ' ').replace(/[^a-záðéíóúýþæö0-9]+/g, ' ').split(' ').filter((w) => w.length > 2 && !ORD_SLEPPA.has(w) && !/^\d+$/.test(w));
function nafnPassar(a, b) {
  const x = ord(a), y = ord(b);
  return x.some((w) => y.some((v) => v === w || (w.length > 4 && v.length > 4 && (v.startsWith(w) || w.startsWith(v)))));
}
// Skjal skráð á HITT félagið fær aldrei grænt hak af sjálfu sér (tvær kennitölur, tvær VSK-skrár); óþekkt félag telst ekki rangt.
const hittFelagid = (f, k) => !!f.felag && (k.felag === 'brunaholf' || k.felag === 'slokkvitaeki') && k.felag !== f.felag;
const HITT = ' · skjalið er skráð á hitt félagið';
const dagarMilli = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);   // jákvætt: a er á eftir b
const SKJALATEG = new Set(['reikningur', 'kvittun', 'tollskjal', 'kreditreikningur']);
const gildSkjal = (k) => SKJALATEG.has(k.tegund) && k.stada !== 'hunsad' && !k.tvitak_af && (k.gjaldmidill || 'ISK') === 'ISK' && k.upphaed;

function reikningsnrIFaerslu(f, k) {
  const nr = String(k.reikningsnr || '').replace(/\D/g, '').replace(/^0+/, '');
  if (nr.length < 4) return false;
  return [f.skyring_greidslu, f.tilvisunarnr, f.tilvisun].some((t) => String(t || '').split(/\D+/).some((h) => h.replace(/^0+/, '') === nr));
}

/* Finnur hlutmengi skjala (2–5) sem leggst upp í upphæðina. Skilar lista af lausnum (mest 2, svo vitað sé hvort hún er ein). */
function summuLausnir(kost, mark) {
  const lausnir = [];
  (function leita(i, valin, s) {
    if (lausnir.length > 1) return;
    if (valin.length >= 2 && Math.abs(s - mark) <= 1) { lausnir.push(valin.slice()); return; }
    if (valin.length >= 5) return;
    for (let j = i; j < kost.length; j++) { valin.push(kost[j]); leita(j + 1, valin, s + +kost[j].upphaed); valin.pop(); }
  })(0, [], 0);
  return lausnir;
}

/* Pörun. faerslur: bankafærslur með id; skjol: kostnadur-raðir; handvirkt: [{bank_tx_id, kostnadur_id, stada:'stadfest'|'hafnad'}].
 * Skilar Map(txId → { skjol:[id], hvernig:'stadfest'|'sjalfvirk'|'tillaga', rok }). Hvert skjal er notað einu sinni.
 * 'sjalfvirk' aðeins þegar upphæðin stemmir OG kennitala, reikningsnúmer eða nafn staðfestir; annars 'tillaga'. */
function para(faerslur, skjol, handvirkt) {
  const nidur = new Map(), notud = new Set(), hafnad = new Set();
  const eftirId = new Map(skjol.map((k) => [k.id, k]));
  (handvirkt || []).forEach((p) => {
    if (p.stada === 'hafnad') { hafnad.add(p.bank_tx_id + ':' + p.kostnadur_id); return; }
    if (p.stada !== 'stadfest' || !eftirId.has(p.kostnadur_id)) return;
    const x = nidur.get(p.bank_tx_id) || { skjol: [], hvernig: 'stadfest', rok: 'Tengt handvirkt' };
    x.skjol.push(p.kostnadur_id); nidur.set(p.bank_tx_id, x); notud.add(p.kostnadur_id);
  });
  const gild = skjol.filter(gildSkjal);
  const opnar = faerslur.filter((f) => !nidur.has(f.id) && f.upphaed < 0 && !f.handvirk_merking && ['skjal', 'einstaklingur', 'skattar', 'skattar_skyra', 'laun'].includes(tegundFaerslu(f)));
  const laus = (f, k) => !notud.has(k.id) && !hafnad.has(f.id + ':' + k.id);
  const innanTima = (f, k, fyrir, eftir) => { if (!k.dags) return false; const d = dagarMilli(f.bokunardagur, k.dags); return d <= fyrir && d >= -eftir; };
  // 0) Mánaðarviðskipti (Redder o.fl.): greiðslan er summa ALLRA reikninga seljandans í einum almanaksmánuði, stundum
  //    auk seðilgjalds. Prófað fyrst: annars tæki stök samsvörun eitt skjalið út úr mánuðinum.
  const manudir = new Map();
  gild.forEach((k) => { if (!k.seljandi_kt || !k.dags) return; const l = k.seljandi_kt + '|' + String(k.dags).slice(0, 7); if (!manudir.has(l)) manudir.set(l, []); manudir.get(l).push(k); });
  for (const f of opnar.slice().sort((a, b) => a.bokunardagur.localeCompare(b.bokunardagur))) {
    if (!f.motadili_kt) continue;
    const kostir = [];
    for (let aftur = 1; aftur <= 3; aftur++) {
      const d = new Date(Date.UTC(+f.bokunardagur.slice(0, 4), +f.bokunardagur.slice(5, 7) - 1 - aftur, 1)).toISOString().slice(0, 7);
      const hopur = (manudir.get(f.motadili_kt + '|' + d) || []).filter((k) => laus(f, k));
      if (hopur.length < 2) continue;
      const gjald = -f.upphaed - Math.round(hopur.reduce((s, k) => s + +k.upphaed, 0));
      if (gjald >= -2 && gjald <= 500) kostir.push({ hopur, gjald, d });
    }
    if (!kostir.length) continue;
    const v = kostir[0], hitt = v.hopur.some((k) => hittFelagid(f, k));
    nidur.set(f.id, { skjol: v.hopur.map((k) => k.id), hvernig: kostir.length === 1 && !hitt ? 'sjalfvirk' : 'tillaga',
      rok: 'Allir ' + v.hopur.length + ' reikningar seljandans í ' + v.d.slice(5) + '.' + v.d.slice(0, 4) + ' leggjast upp í upphæðina' + (v.gjald > 2 ? ' (+' + v.gjald + ' kr. seðilgjald)' : '') + (hitt ? HITT : '') });
    v.hopur.forEach((k) => notud.add(k.id));
  }
  // 1) Ein færsla ↔ eitt skjal með sömu upphæð. Öll pör stiguð fyrst, bestu úthlutuð fyrst.
  const por = [];
  const eftirUpph = new Map(); gild.forEach((k) => { const u = Math.round(+k.upphaed); if (!eftirUpph.has(u)) eftirUpph.set(u, []); eftirUpph.get(u).push(k); });
  for (const f of opnar) {
    const mark = -f.upphaed;
    for (const u of [mark, mark - 1, mark + 1]) for (const k of eftirUpph.get(u) || []) {
      const kt = !!f.motadili_kt && k.seljandi_kt === f.motadili_kt, nr = reikningsnrIFaerslu(f, k), nafn = nafnPassar(f.motadili, k.seljandi);
      const kort = /debetkort/i.test(f.skyring || ''), erlend = /erlend/i.test(f.skyring || '');
      if (!innanTima(f, k, kt || nr ? 150 : kort ? 7 : erlend ? 60 : 60, kt || nr ? 45 : kort ? 5 : 30)) continue;
      if (f.motadili_kt && k.seljandi_kt && !kt && !nr) continue;        // báðar kennitölur þekktar og ólíkar → ekki sami aðili
      if (!kt && !nr && !nafn && !kort) continue;
      const d = Math.abs(dagarMilli(f.bokunardagur, k.dags));
      const stig = (nr ? 400 : 0) + (kt ? 300 : 0) + (nafn ? 150 : 0) + (k.felag === f.felag ? 20 : 0) - d - Math.abs(u - mark) * 5;
      // Mánaðarlegar jafnháar greiðslur: án reikningsnúmers má gamall reikningur ekki fá grænt hak (reikningur mánaðarins gæti vantað).
      por.push({ f, k, stig, oruggt: nr || ((kt || nafn) && d <= 60), rok: [nr && 'reikningsnúmer', kt && 'kennitala', nafn && !kt && 'nafn', 'upphæð'].filter(Boolean).join(' + ') + ', ' + d + ' d. á milli' });
    }
  }
  por.sort((a, b) => b.stig - a.stig);
  for (const p of por) {
    if (nidur.has(p.f.id) || !laus(p.f, p.k)) continue;
    const hitt = hittFelagid(p.f, p.k);
    nidur.set(p.f.id, { skjol: [p.k.id], hvernig: p.oruggt && !hitt ? 'sjalfvirk' : 'tillaga', rok: p.rok + (hitt ? HITT : '') }); notud.add(p.k.id);
  }
  // 2) Ein greiðsla fyrir marga reikninga sama seljanda (innheimtukrafa / millifærsla á mánaðaryfirliti).
  const eftirKt = new Map(); gild.forEach((k) => { if (!k.seljandi_kt) return; if (!eftirKt.has(k.seljandi_kt)) eftirKt.set(k.seljandi_kt, []); eftirKt.get(k.seljandi_kt).push(k); });
  for (const f of opnar.slice().sort((a, b) => a.bokunardagur.localeCompare(b.bokunardagur))) {
    if (nidur.has(f.id) || !f.motadili_kt) continue;
    const kost = (eftirKt.get(f.motadili_kt) || []).filter((k) => laus(f, k) && innanTima(f, k, 90, 5))
      .sort((a, b) => String(b.dags).localeCompare(String(a.dags))).slice(0, 18);
    if (kost.length < 2) continue;
    const l = summuLausnir(kost, -f.upphaed);
    if (!l.length) continue;
    const hitt = l[0].some((k) => hittFelagid(f, k));
    nidur.set(f.id, { skjol: l[0].map((k) => k.id), hvernig: l.length === 1 && !hitt ? 'sjalfvirk' : 'tillaga', rok: l[0].length + ' reikningar sama seljanda leggjast upp í upphæðina' + (l.length > 1 ? ' (fleiri samsetningar koma til greina)' : '') + (hitt ? HITT : '') });
    l[0].forEach((k) => notud.add(k.id));
  }
  // 3) Sami aðili, upphæðin munar litlu (seðilgjald, vextir) → tillaga.
  for (const f of opnar) {
    if (nidur.has(f.id) || !f.motadili_kt) continue;
    const k = (eftirKt.get(f.motadili_kt) || []).filter((x) => laus(f, x) && innanTima(f, x, 90, 5))
      .map((x) => ({ x, m: -f.upphaed - Math.round(+x.upphaed) })).filter((y) => y.m >= -500 && y.m <= 1500).sort((a, b) => Math.abs(a.m) - Math.abs(b.m))[0];
    if (k) { nidur.set(f.id, { skjol: [k.x.id], hvernig: 'tillaga', rok: 'Sami aðili, munar ' + k.m + ' kr. (seðilgjald eða vextir?)' + (hittFelagid(f, k.x) ? HITT : '') }); notud.add(k.x.id); }
  }
  return nidur;
}

/* Staða færslu fyrir hakið: 'parad' | 'tillaga' | 'vantar' | 'skyring' | 'tharf_ekki'. */
function stadaFaerslu(f, p) {
  if (p && p.hvernig !== 'tillaga') return 'parad';
  if (f.handvirk_merking === 'tharf_ekki') return 'tharf_ekki';
  if (p) return 'tillaga';
  if (f.handvirk_merking === 'vantar') return 'vantar';
  const t = tegundFaerslu(f);
  return t === 'skjal' ? 'vantar' : TARF_SKYRINGU.has(t) ? 'skyring' : 'tharf_ekki';
}

/* Gögn bankasýnarinnar og Stöðunnar. sb = Supabase-kallið (_bok.sb), gefið inn svo einingin haldist prófanleg. */
const STUTT = 'id,felag,tegund,stada,tvitak_af,seljandi,seljandi_kt,reikningsnr,dags,upphaed,gjaldmidill,samantekt,tilvisun';
async function allt(sb, path) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const h = await sb(path + '&limit=1000&offset=' + fra);
    ut.push(...(h || []));
    if (!h || h.length < 1000) return ut;
  }
}
async function safna(sb, ar) {
  const [reikningar, faerslur, skjol, handvirkt] = await Promise.all([
    sb('bank_reikningar?select=id,felag,banki,numer,heiti&order=felag,numer'),
    allt(sb, 'bok_bankafaerslur?select=*&bokunardagur=gte.' + ar + '-01-01&bokunardagur=lt.' + (ar + 1) + '-01-01&order=bokunardagur,id'),
    // Skjöl frá hausti árið áður fylgja með: janúargreiðslur eru oft á desemberreikningum.
    allt(sb, 'kostnadur?select=' + STUTT + '&or=(dags.gte.' + (ar - 1) + '-09-01,dags.is.null)&order=id'),
    allt(sb, 'bok_paranir?select=bank_tx_id,kostnadur_id,stada&bank_tx_id=not.is.null&order=id'),
  ]);
  const por = para(faerslur, skjol || [], handvirkt);
  const notad = {};
  faerslur.forEach((f) => {
    const p = por.get(f.id) || null;
    f.tegund = tegundFaerslu(f); f.por = p; f.stada_skjals = stadaFaerslu(f, p); delete f.lykill;
    if (p) p.skjol.forEach((id) => { notad[id] = f.id; });
  });
  const skj = {};
  (skjol || []).forEach((k) => { if (k.tegund && ['reikningur', 'kvittun', 'tollskjal', 'kreditreikningur'].includes(k.tegund) && k.stada !== 'hunsad' && !k.tvitak_af) skj[k.id] = Object.assign({}, k, { tx: notad[k.id] || null, tvitak_af: undefined, stada: undefined }); });
  return { ar, reikningar: reikningar || [], faerslur, skjol: skj, tegundir: TEGUND_HEITI };
}

module.exports = { dagur, lesaYfirlit, tegundFaerslu, TEGUND_HEITI, nafnPassar, para, stadaFaerslu, summuLausnir, EIGIN_KT, safna };
