// _nlsh-model.js — hreinn hluti NLSH-uppgjörsins (engin netköll, engin skrif).
//
// REGLAN (Agnar 04.12.2026): „við getum ekki miðað algjörlega við Ajour per mánuð, því ég er oft að breyta
// stærðum eftirá, svo miðumst alltaf við stöðu núna og hvað er búið að rukka áður og nýji efnislistinn er
// munurinn þar á milli" · „Þá semsagt alltaf notast við síðasta mánuðs efnislista til að gera þann nýja".
//
//   nýr efnislisti = STAÐAN NÚNA − staðan á síðasta efnislista
//   staðan núna    = kláraðar skráningar í Ajour í dag (flokkurinn sem þær bera í dag, líka þær sem hafa
//                    enga dagsetningu) + föst leiðrétting línunnar;  2.11 = metraskráin (sjá neðar).
//
// LÍNA LÆKKAR ALDREI (Agnar 04.12.2026: „getum eiginlega ekki sett - í sumar af tölunum … breyta þeim í 0 og vona
// að þær vinnist upp"): sýni Ajour færri en síðasti listi stendur fyrri talan; það sem vantar vinnst upp áður en
// nýtt rukkast.
//
// MÁNAÐASKIPTIN (Agnar 04.12.2026: „Já, skipta mánuðum"): lokanir sem Ajour dagsetur eftir mánaðamót eru áunnar
// á þeim mánuði og dragast frá stöðunni á lista fyrri mánaðar (nlsh-stada.js, seinniUnnid). Listarnir leggjast
// saman í staðan núna − síðasti sendi listi.
//
// Gamla reglan (staða fyrri mánaðar + nýjar lokanir með dagsetningu í mánuðinum) taldi skráningu aftur þegar
// dagsetning hennar færðist milli mánaða og sá aldrei stærð sem var breytt eftir á. Hún gildir áfram aðeins
// fyrir opinn mánuð sem á SENDAN mánuð á eftir sér. Sendir (frosnir) mánuðir breytast aldrei.
'use strict';

// Föst leiðrétting á stöðu línu ofan á talningu Ajour (stök).
const LEIDR = {
  // Agnar 04.12.2026: „fast 35 mínus á 160-200 gólf til að fá rétta stöðu í lok mánaðar".
  '1.2': { fast: -35, heimild: 'Agnar 04.12.2026: fast −35 á gólf 160-200' },
  // 3.1 Raflagnaþéttingar: staðan á efnislistunum er hærri en fjöldi skráninga í Ajour (raufar eru þar í
  // metrum og stykkjum), svo föst tala dugar ekki. Bilið fylgir síðasta vistaða efnislista:
  // lokatala − talning Ajour við vistun. Grunnur = bilið við október 2026 (611 á efnislista, 492 kláraðar
  // í Ajour þá; mælt 04.12.2026) — notað þar til mánuður er vistaður með talningu.
  '3.1': { sjalf: true, grunnur: 119, heimild: 'bil efnislista og Ajour við síðustu vistun (grunnur okt. 2026: 611 − 492)' },
};

const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;

// 2.11 „Frágangur raufa meðfram köntuðum stokkum" er EINI liðurinn í metrum (Agnar 06.10.2026):
// hver Ajour-skráning ber ummál stokksins í Description („860mm*430mm", „800mm-350mm",
// „1,3 m") og metrarnir eru ummálið: (L+L+B+B)/1000 — t.d. 34 skráningar → 102 m.
function raufMetrar(desc) {
  const d = String(desc || '').replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\b\d{1,2}[-./]\d{1,2}[-./]\d{2,4}\b/g, ' ');   // dagsetningar („02-07-2026") eru ekki ummál
  const finna = (re) => { const out = []; let m; while ((m = re.exec(d))) out.push([+m[1], +m[2]]); return out; };
  // „860mm*430mm", „650 x 400", „850×400" ganga framar „800mm-350mm" / „240_250"
  let por = finna(/(\d{2,4})\s*(?:mm)?\s*[x×*X]\s*(\d{2,4})\s*(?:mm)?/g);
  if (!por.length) por = finna(/(\d{2,4})\s*(?:mm)?\s*[\-–_]\s*(\d{2,4})\s*(?:mm|m)?/g);
  por = por.filter(([a, b]) => a >= 20 && b >= 20);
  if (por.length) { const [a, b] = por[por.length - 1]; return { metrar: Math.round(2 * a + 2 * b) / 1000, lengd: a, breidd: b, adferd: 'ummál' }; }
  const mm = d.match(/(\d+(?:\.\d+)?)\s*(?:m\b|metr)/i);
  if (mm && +mm[1] > 0 && +mm[1] < 20) return { metrar: +mm[1], lengd: null, breidd: null, adferd: 'metrar' };
  return null;
}

// ── Metraskrá stokka (Google Sheets, Aðalskjal → flipinn „loftstokkar") ─────────────────────────────
// Haus: Staðsettning | Verknúmer | Lengd | Breidd | Samtals m | … Ein lína per stokk; línur án verknúmers
// eru stokkar sem voru mældir en eiga enga raufaskráningu í Ajour (mælt 04.12.2026: engin raufaskráning á
// milli #1265 og #3720). „Samtals m" er staðan (blaðið leggur hann saman í „1x þettingar", sem var rukkað);
// „Heild búið" og mánaðardálkarnir eru eldri saga blaðsins. Lesturinn endar á samtölulínunni „1x/2x þettingar"
// og summan er borin saman við hana (kontroll); annar texti í verknúmersdálki (millifyrirsögn) er hunsaður.
// Skilar null þegar hausinn finnst ekki (kallarinn notar þá síðasta lesna eintak — aldrei núll).
const METRAR_THAK = 50;   // einn stokkur er aldrei 50 m í ummál — innsláttarvilla (t.d. 2100 í stað 2,1)
function lesaMetraskra(values) {
  const V = Array.isArray(values) ? values : [];
  const txt = (c) => String(c == null ? '' : c).trim();
  const tala = (c) => {
    if (typeof c === 'number') return Number.isFinite(c) ? c : null;
    const s = txt(c).replace(/\s/g, '').replace(',', '.');
    if (s === '') return null;
    const n = Number(s); return Number.isFinite(n) ? n : null;
  };
  let h = -1, col = null;
  for (let i = 0; i < Math.min(V.length, 40) && h < 0; i++) {
    const r = (V[i] || []).map(txt);
    const iv = r.findIndex((c) => /^verkn[úu]mer/i.test(c));
    if (iv < 0) continue;
    const f = (re) => r.findIndex((c) => re.test(c));
    col = { verk: iv, stads: f(/^sta[ðd]set/i), lengd: f(/^(lengd|langhli)/i), breidd: f(/^(breidd|stutthli)/i), metrar: f(/^(samtals|umm[áa]l)/i) };
    h = i;
  }
  if (h < 0 || col.metrar < 0) return null;
  const rows = [];
  let kontroll = null;
  for (let i = h + 1; i < V.length; i++) {
    const r = V[i] || [];
    const hra = txt(r[col.verk]);
    if (/^\d+\s*x\b/i.test(hra) || /ettingar/i.test(hra)) { kontroll = tala(r[col.metrar]); break; }   // samtölublokkin neðst
    // Verknúmer: „1234", „#1234" eða „1234/1235" (einn stokkur, tvær skráningar → fyrra ber metrana, hitt telst dekkað)
    const nums = /^#?\s*\d+(\s*[\/,&+og\s]\s*#?\d+)*\s*$/i.test(hra) ? hra.match(/\d+/g) : null;
    if (hra && !nums) continue;                          // millifyrirsögn / texti í verknúmersdálki
    const verk = nums ? nums[0] : '';
    const L = col.lengd >= 0 ? tala(r[col.lengd]) : null, B = col.breidd >= 0 ? tala(r[col.breidd]) : null;
    let m = tala(r[col.metrar]);
    if (!(m > 0) && L > 0 && B > 0) m = Math.round(2 * L + 2 * B) / 1000;   // ummál ófyllt en málin til
    if (!verk && !(m > 0)) continue;                     // auð lína
    const villa = m > METRAR_THAK;
    rows.push({ rod: i + 1, stads: col.stads >= 0 ? txt(r[col.stads]) : '', verk: verk || null,
      ...(nums && nums.length > 1 ? { adrir: nums.slice(1) } : {}),
      lengd: L > 0 ? L : null, breidd: B > 0 ? B : null, metrar: m > 0 && !villa ? r3(m) : 0, ...(villa ? { villa: true } : {}) });
  }
  if (kontroll != null) Object.defineProperty(rows, 'kontroll', { value: r2(kontroll), enumerable: false });
  return rows;
}

// Samtala skrárinnar — notuð í vörnina gegn hálflesnu blaði.
const skraSumma = (rows) => r2((rows || []).reduce((a, r) => a + (Number(r.metrar) || 0), 0));

// Velur hvaða eintak metraskrárinnar gildir: lifandi lestur nema hann sé tómur eða grunsamlega lítill miðað
// við síðasta lesna eintak (hálft blað / rangur flipi) — þá gildir geymda eintakið og ástæðan fylgir.
function veljaMetraskra(lifandi, geymt, villa) {
  const g = geymt && Array.isArray(geymt.rows) && geymt.rows.length ? geymt : null;
  if (Array.isArray(lifandi) && lifandi.length) {
    const s = skraSumma(lifandi);
    // Samtölulína blaðsins sjálfs er mælistikan: víki lesturinn frá henni er eitthvað ólesið (eða lesið tvisvar).
    if (lifandi.kontroll != null && Math.abs(s - lifandi.kontroll) > 0.05) {
      const v = `lesturinn gaf ${s} m en samtölulína blaðsins ${lifandi.kontroll} m`;
      if (g) return { rows: g.rows, saekt_at: g.saekt_at || null, lifandi: false, villa: v + ' — síðasta eintak notað' };
      return { rows: lifandi, saekt_at: new Date().toISOString(), lifandi: true, villa: v };
    }
    if (g && s < skraSumma(g.rows) * 0.5) return { rows: g.rows, saekt_at: g.saekt_at || null, lifandi: false, villa: `lesturinn gaf ${s} m en síðasta eintak ${skraSumma(g.rows)} m — eintakið notað` };
    return { rows: lifandi, saekt_at: new Date().toISOString(), lifandi: true, villa: null };
  }
  if (g) return { rows: g.rows, saekt_at: g.saekt_at || null, lifandi: false, villa: villa || 'metraskráin náðist ekki' };
  return null;
}

// 2.11 — staðan núna í metrum.
//   raufar: [{serial_number, done, tvitak, yfirskrift, lesid:{metrar}|null}]  (ein per Ajour-skráningu)
//   skra:   raðir úr lesaMetraskra (eða null → ekkert lesið → skilar null og gamla reglan gildir)
// Metraskráin ræður þar sem hún ber tölu: allar línur hennar teljast (líka án verknúmers). Ofan á leggjast
// kláraðar Ajour-skráningar sem eru EKKI í skránni (yfirskrift, annars lesið ummál); tvítök teljast ekki.
function raufarStada(raufar, skra) {
  if (!Array.isArray(skra)) return null;
  const iSkra = new Map();   // verknúmer → metrar í skránni (lagt saman ef númerið er tvisvar)
  const dekkad = new Set(); // númer sem lína með metrum nær yfir (líka seinna númer í „1234/1235") — teljast ekki aftur úr Ajour
  for (const s of skra) {
    if (s.verk) iSkra.set(String(s.verk), r3((iSkra.get(String(s.verk)) || 0) + (Number(s.metrar) || 0)));
    if (Number(s.metrar) > 0) for (const n of [s.verk, ...(s.adrir || [])]) if (n) dekkad.add(String(n));
    for (const n of s.adrir || []) if (!iSkra.has(String(n))) iSkra.set(String(n), 0);
  }
  const ajourNr = new Set((raufar || []).map((r) => String(r.serial_number)));
  let utan = 0;
  const rows = (raufar || []).map((r) => {
    const sn = String(r.serial_number);
    const sm = iSkra.has(sn) ? iSkra.get(sn) : null;
    const eigin = r.yfirskrift != null ? Number(r.yfirskrift) : (r.lesid ? r.lesid.metrar : null);
    const urSkra = sm != null && sm > 0;
    const metrar = urSkra ? sm : eigin;
    if (!dekkad.has(sn) && r.done && !r.tvitak && metrar != null) utan += metrar;
    return { ...r, skra_metrar: sm, i_skra: sm != null, dekkad: dekkad.has(sn), metrar };
  });
  const skraM = skraSumma(skra);
  return {
    stada: r2(skraM + utan), skra_m: skraM, utan_m: r2(utan), rows,
    an_numers: skra.filter((s) => !s.verk),
    an_numers_m: r2(skra.filter((s) => !s.verk).reduce((a, s) => a + (Number(s.metrar) || 0), 0)),
    ekki_i_ajour: skra.filter((s) => s.verk && !ajourNr.has(String(s.verk))),
    villur: skra.filter((s) => s.villa),
  };
}

// Leiðrétting línu fyrir opinn mánuð `mo`:
//   lokRows: allar raðir nlsh_manadarlok ({month, verk_nr, lokatala, ajour_vid_vistun})
function leidretting(verk_nr, mo, lokRows) {
  const L = LEIDR[verk_nr];
  if (!L) return 0;
  if (L.fast != null) return L.fast;
  if (L.sjalf) {
    let best = null;
    for (const r of lokRows || []) {
      if (r.verk_nr !== verk_nr || !(r.month < mo) || r.lokatala == null || r.ajour_vid_vistun == null) continue;
      if (!best || r.month > best.month) best = r;
    }
    return best ? r2(Number(best.lokatala) - Number(best.ajour_vid_vistun)) : (L.grunnur || 0);
  }
  return 0;
}

module.exports = { LEIDR, raufMetrar, lesaMetraskra, skraSumma, veljaMetraskra, raufarStada, leidretting, r2, r3 };
