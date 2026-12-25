// _rekstrarreikningur.js — rekstrarreikningur (mánuður og ár) og efnahagsreikningur hvors félags úr raunverulegum gögnum
// (verk a6b632f1, Agnar 16.11.2026: „raunverulegar tekjutölur og kostnað. Sett upp sem rekstrar- og efnahagsreiknings formi.“).
//
// HREIN FÖLL — engin net- eða grunnköll. rekstrarreikningur.js sækir raðirnar (aðeins lestur) og kallar á rekstrarreikningur() hér.
// Reglan sem gildir alls staðar: ÓMÆLT ER ALDREI NÚLL OG ALDREI ÁGISKUN. Tala sem vantar er null með ástæðu (`skyr`), tala sem er mæld en
// ekki heil ber merki: `a` = áætlað, `ef` = efri mörk (kostnaður vantar), `laegri` = lægri mörk (skjöl eða línur vantar í summuna).
//
// TEKJUR — ein skilgreining, ekki ný regla:
//   • Slökkvitæki, appið = R.slokkvitaeki() úr _rekstur.js (solur final, upphaed_an_vsk, kreditnóta á mánuði FRUMSÖLUNNAR, nóta á ógilda
//     sölu úti) — sama og Tekjur í beinni og Rekstrarskýrslan. Prófað hér: Σ mánaða = Σ gildra sala.
//   • Slökkvitæki, Stólpi (eldra kerfi, til 07.05.2026) = stolpi_reikningar.upphaed ÷ 1,24. Reiknað frá 2025, ÁÆTLAÐ fyrir eldri ár (sjá STOLPI_SANNREYNT_FRA).
//   • Brunahólf = invoices source 'payday' status PAID eða SENT, hofudstoll (án vsk) eftir ÚTGÁFUDEGI (varaleið gjalddagi). CANCELLED og
//     CREDIT jafnast út í Payday (sama upphæð, sitt hvort formerki) og teljast hvorugt; endurútgáfan er SENT/PAID og telst. Salan í appinu
//     (solur) er Slökkvitækis — hún fer aldrei á Brunahólf.
// VÖRUNOTKUN (aðeins Slökkvitæki) = Σ magn × vorur.kostnadarverd á sölulínum sem tengjast áþreifanlegri vöru (ekki Þjónusta, Vinna og akstur,
//   Leiga), í mánuði frumsölunnar. Kostnaðarverðið er NÚVERANDI verð vörunnar (engin saga um verð er til). Verð með merkta ágiskun
//   (kostnadarverd_aaetlun) eða án skráðrar heimildar telst ÁÆTLAÐ. Línur sem ná ekki í vöruskrá eða vantar verð sjást sem „ótengdar“ og
//   gera töluna LÆGRI mörk. Brunahólf er ekki með vöruskrá í notkun: innkaup efnis fara beint í kostnað (flokkarnir Efni, Verk og Lager).
// ANNAR REKSTRARKOSTNAÐUR = v_bok_innkaup (kostnaðartaflan eftir tvítaka- og villusíu) án VSK eftir flokkum; Slökkvitæki: flokkurinn lager
//   er innkaup í BIRGÐIR (efnahagur) og er utan kostnaðar. Skjal án upphæðar án VSK og skjal í erlendum gjaldmiðli telst ekki (talið og sýnt).
// LAUN OG AFSKRIFTIR eru ekki í gögnunum: ómælt. Þar með er HAGNAÐUR ómældur — aðeins „mæld afkoma fyrir laun og afskriftir“ er sýnd, með ef.
'use strict';

const R = require('./_rekstur.js');

const VSK = 1.24;
const APP_FRA = '2026-05-04';          // fyrsta lokaða sala í appinu (yfirtaka Slökkvitækis)
const FELOG = ['slokkvitaeki', 'brunaholf'];
const HEITI_FELAGS = { slokkvitaeki: 'Slökkvitæki ehf.', brunaholf: 'Brunahólf ehf.' };
const THJONUSTU_FLOKKAR = ['Þjónusta', 'Vinna og akstur', 'Leiga'];   // sama mengi og EKKI_LAGERVARA í _bok-birgdir.js: ekki áþreifanlegar vörur
const MAN_HEITI = ['JAN', 'FEB', 'MAR', 'APR', 'MAÍ', 'JÚN', 'JÚL', 'ÁGÚ', 'SEP', 'OKT', 'NÓV', 'DES'];

// Tölusnið reiknað sjálft (toLocaleString('is-IS') getur fallið í en-US)
const isl = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const tala = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const kr = (v) => Math.round(v);
const dagur = (v) => (v ? String(v).slice(0, 10) : null);

// ---- hólf (frumur) ----
// Fruma: { kr: tala|null, a?, ef?, laegri?, na?, skyr? }. kr null + na = „á ekki við“ (sýnt „–“), kr null án na = ÓMÆLT.
const hola = (k, flagg) => Object.assign({ kr: k == null ? null : kr(k) }, flagg || {});
const omaeltHola = (skyr) => ({ kr: null, skyr });
const naHola = (skyr) => ({ kr: null, na: true, skyr });

// Ár = summa mældu mánaðanna. hluti = { maelt, alls } þegar einhver mánuður (sem á við) er ómældur — þá er árið EKKI heilt.
function arHola(frumur) {
  const maeld = frumur.filter((c) => c && c.kr != null);
  const naN = frumur.filter((c) => c && c.na).length;
  if (!maeld.length) {
    const fyrsta = frumur.find((c) => c && c.skyr);
    return frumur.length && naN === frumur.length ? naHola(fyrsta && fyrsta.skyr) : omaeltHola(fyrsta ? fyrsta.skyr : 'ómælt');
  }
  const h = { kr: kr(maeld.reduce((s, c) => s + c.kr, 0)) };
  if (maeld.some((c) => c.a)) h.a = true;
  if (maeld.some((c) => c.ef)) h.ef = true;
  if (maeld.some((c) => c.laegri)) h.laegri = true;
  const alls = frumur.length - naN;
  if (maeld.length < alls) h.hluti = { maelt: maeld.length, alls };
  return h;
}
function lina(id, heiti, rod, frumur, heimild, skyring) {
  const l = { id, heiti, rod, manudir: frumur, ar: arHola(frumur), heimild };
  if (skyring) l.skyring = skyring;
  return l;
}
// a − b − c … hólf fyrir hólf; ein ómæld/„á ekki við“ fruma → ómæld niðurstaða (aldrei þögult núll)
function reikna(...hlutar) {
  const [fyrst, ...hin] = hlutar;
  return fyrst.manudir.map((f, i) => {
    const allar = [f, ...hin.map((h) => h.manudir[i])];
    const vantar = allar.find((c) => !c || c.kr == null);
    if (vantar) return omaeltHola(vantar.skyr || 'ómælt');
    const h = { kr: kr(allar.slice(1).reduce((s, c) => s - c.kr, f.kr)) };
    // kostnaður sem er lægri mörk → afkoman er efri mörk (og öfugt)
    const fradregid = allar.slice(1);
    if (allar.some((c) => c.a)) h.a = true;
    if (f.ef || fradregid.some((c) => c.laegri)) h.ef = true;
    if (f.laegri || fradregid.some((c) => c.ef)) h.laegri = true;
    return h;
  });
}
const plus = (a, b) => a.manudir.map((f, i) => {
  const g = b.manudir[i];
  const omaelt = (c) => c.kr == null && !c.na;
  if (omaelt(f) || omaelt(g)) return omaeltHola((omaelt(f) ? f : g).skyr || 'ómælt');
  if (f.kr == null && g.kr == null) return f;
  const h = { kr: kr((f.kr || 0) + (g.kr || 0)) };
  if (f.a || g.a) h.a = true;
  if (f.laegri || g.laegri) h.laegri = true;
  return h;
});

// Upphæð m. vsk við hlið línu án vsk (sömu raðir, sömu mánuðir). Mánuður þar sem án-vsk-hólfið er ómælt eða m. vsk vantar → null;
// árið er null ef einhver mánuður sem á við vantar (aldrei hálf summa sýnd sem heil).
function mvskLina(frumur, mvsk) {
  if (!Array.isArray(mvsk)) return { manudir: frumur.map(() => null), ar: null };
  const manudir = frumur.map((c, i) => (c && c.na ? null : c && c.kr != null && mvsk[i] != null ? kr(mvsk[i]) : null));
  const vantar = frumur.some((c, i) => !(c && c.na) && manudir[i] == null);
  return { manudir, ar: vantar ? null : manudir.reduce((a, v) => a + (v || 0), 0) };
}

// ---- tímabil ----
// Mánuðir ársins til `til` (í dag á líðandi ári). { k:'2026-05', fra, til, heill, n:'MAÍ' }
function timabilAr(ar, til) {
  const t = [];
  for (let m = 0; m < 12; m++) {
    const fra = `${ar}-${String(m + 1).padStart(2, '0')}-01`;
    if (fra > til) break;
    const sid = new Date(Date.UTC(ar, m + 1, 0)).toISOString().slice(0, 10);
    t.push({ k: fra.slice(0, 7), fra, til: sid < til ? sid : til, heill: sid <= til, n: MAN_HEITI[m] });
  }
  return t;
}
const iManudi = (per, d) => (d ? per.findIndex((p) => d >= p.fra && d <= p.til) : -1);

// ---- Slökkvitæki: gildar sölur (sama val og R.slokkvitaeki) ----
// Röð telst ef status 'final' og hún vísar ekki á ógilda sölu (credit_of → void). Dagsetning = dagur FRUMSÖLUNNAR (kreditnóta fylgir henni).
function gildarSolur(g) {
  const voidIds = new Set((g.voidIds || []).map(Number));
  const frum = new Map();
  for (const s of g.frumsolur || []) frum.set(Number(s.id), s);
  for (const s of g.solur || []) frum.set(Number(s.id), s);
  const ut = [];
  for (const s of g.solur || []) {
    if (s.status !== 'final') continue;
    if (s.credit_of != null && voidIds.has(Number(s.credit_of))) continue;
    const fs = s.credit_of != null ? frum.get(Number(s.credit_of)) : null;
    ut.push({ s, dags: dagur((fs || s).created_at), fs });
  }
  return ut;
}

function tekjurSlokkvitaekiApp(per, g) {
  const f = tekjurSlokkvitaekiAppGrunnur(per, g);
  // fyrir APP_FRA er app-salan 0 m. vsk (salan var í Stólpa); annars ómæld ef m. vsk var ekki reiknuð
  if (!Array.isArray(f.mvsk)) f.mvsk = per.map((p) => (p.til < APP_FRA ? 0 : null));
  return f;
}
function tekjurSlokkvitaekiAppGrunnur(per, g) {
  const naMan = (p) => p.til < APP_FRA;
  if (per.every(naMan)) return per.map(() => naHola('Appið tók við sölunni 04.05.2026; fyrir það er salan í Stólpa'));
  if (!Array.isArray(g.solur)) return per.map((p) => (naMan(p) ? naHola('Appið tók við sölunni 04.05.2026; fyrir það er salan í Stólpa') : omaeltHola(g.villur && g.villur.solur ? 'lestur á sölum brást: ' + g.villur.solur : 'sölulesturinn vantar')));
  if (!g.solur.length) return per.map((p) => (naMan(p) ? naHola('Appið tók við sölunni 04.05.2026; fyrir það er salan í Stólpa') : omaeltHola('sölulesturinn skilaði engu (aðgangsregla eða lestur brást)')));
  const ut = R.slokkvitaeki(per, { solur: g.solur, voidIds: g.voidIds || [], frumsolur: g.frumsolur || [], vorur: g.vorur || [], verkbeidnir: [], verklidur: [], uttektir: [], paydaySl: [] });
  const frumur = per.map((p, i) => (p.til < APP_FRA ? naHola('Appið tók við sölunni 04.05.2026; fyrir það er salan í Stólpa') : hola(ut.tekjur[i])));
  // m. vsk (Agnar 23.12.2026: hetjukassar sýna m. vsk): solur.samtals; mánuður með sölu án samtals = ómæld m. vsk
  frumur.mvsk = per.map((p, i) => (p.til < APP_FRA ? 0 : ut.mvsk_vantar[i] ? null : kr(ut.tekjur_mvsk[i])));
  return frumur;
}
// Stólpi: aðeins heildarupphæð m. vsk → án vsk = ÷ 1,24 (sama regla og R.arid / Árið-flipinn í Bókhaldi).
// Mælt 25.12.2026 við reikningana sjálfa (reikningslestur.samtala): 2.099 af 2.131 reikningum frá 01.01.2025 eru lesnir með sömu
// heildarupphæð, allar línur bera 24 % vsk og munurinn er alls 90 kr. Talan er því reiknuð, ekki áætluð. Stólpi er lokaður, svo
// mælingin úreldist ekki. Fyrir eldri ár er aðeins þriðjungur reikninganna lesinn (517 af 1.605 árið 2024): þar stendur merkið.
const STOLPI_SANNREYNT_FRA = '2025-01-01';
function tekjurStolpi(per, rows, villa) {
  if (!Array.isArray(rows)) return per.map(() => omaeltHola('Stólpa-lesturinn brást' + (villa ? ': ' + villa : '')));
  const dagar = rows.map((r) => dagur(r.dags)).filter(Boolean).sort();
  const fyrsta = dagar[0], sidasta = dagar[dagar.length - 1];
  const summa = per.map(() => 0), mvsk = per.map(() => 0);
  for (const r of rows) { const i = iManudi(per, dagur(r.dags)); if (i >= 0) { summa[i] += tala(r.upphaed) / VSK; mvsk[i] += tala(r.upphaed); } }
  const frumur = per.map((p, i) => (fyrsta && p.til >= fyrsta && p.fra <= sidasta
    ? hola(summa[i], p.fra >= STOLPI_SANNREYNT_FRA
      ? { skyr: 'Án vsk reiknað sem upphæð m. vsk ÷ 1,24. Borið saman við reikningana sjálfa: allir með 24 % vsk' }
      : { a: true, skyr: 'Án vsk áætlað sem upphæð m. vsk ÷ 1,24 (Stólpi geymir ekki upphæð án vsk)' })
    : naHola('Engar færslur úr Stólpa í mánuðinum (eldra kerfið var notað til 07.05.2026)')));
  frumur.mvsk = mvsk.map(kr);   // Stólpi geymir upphæð m. vsk: hún er nákvæm, ekki áætluð
  return frumur;
}

// ---- Brunahólf: tekjur úr Payday ----
function tekjurBrunaholf(per, rows, villa) {
  const ut = { tekjur: null, an_utgafudags: 0, afrit: 0, kreditmunur: 0, drog: 0 };
  if (!Array.isArray(rows)) { ut.tekjur = per.map(() => omaeltHola('reikningalesturinn brást' + (villa ? ': ' + villa : ''))); return ut; }
  if (!rows.length) { ut.tekjur = per.map(() => omaeltHola('reikningalesturinn skilaði engu (aðgangsregla eða lestur brást)')); return ut; }
  const summa = per.map(() => 0), fjoldi = per.map(() => 0), mvsk = per.map(() => 0), mvskVantar = per.map(() => 0);
  let cancelled = 0, credit = 0;
  for (const r of rows) {
    if (r.source && r.source !== 'payday') continue;
    const st = String(r.status || '').toUpperCase();
    if (st === 'CANCELLED') { cancelled += tala(r.hofudstoll); continue; }
    if (st === 'CREDIT') { credit += tala(r.hofudstoll); continue; }
    if (st === 'DRAFT' || st === 'DRÖG') { ut.drog++; continue; }
    if (st !== 'PAID' && st !== 'SENT') continue;
    const d = dagur(r.utgafudagur) || dagur(r.gjalddagi);
    if (!r.utgafudagur && r.gjalddagi) ut.an_utgafudags++;
    const i = iManudi(per, d);
    if (i >= 0) {
      summa[i] += tala(r.hofudstoll); fjoldi[i]++;
      if (r.upphaed_total == null || r.upphaed_total === '' || !Number.isFinite(Number(r.upphaed_total))) mvskVantar[i]++;
      else mvsk[i] += Number(r.upphaed_total);
    }
  }
  ut.kreditmunur = kr(cancelled + credit);        // á að vera 0: hver ógiltur reikningur á kreditröð með sömu upphæð
  ut.tekjur = per.map((_, i) => hola(summa[i], { n: fjoldi[i] }));
  ut.mvsk = per.map((_, i) => (mvskVantar[i] ? null : kr(mvsk[i])));
  return ut;
}

// ---- vörunotkun (Slökkvitæki) ----
// Flokkun kostnaðarverðs vöru: 'vantar' | 'aaetlad' (ágiskun merkt) | 'skrad' (heimild skráð) | 'oskrad' (verð til, heimild óskráð)
function kostnadarflokkur(v) {
  if (!(tala(v && v.kostnadarverd) > 0)) return 'vantar';
  if (v.kostnadarverd_aaetlun) return 'aaetlad';
  if (v.kostnadarverd_heimild) return 'skrad';
  return 'oskrad';
}
const erThjonusta = (v) => THJONUSTU_FLOKKAR.includes(v && v.flokkur);

function vorunotkun(per, g) {
  const fyrirApp = 'Salan er í Stólpa (engar sölulínur með vörum): vörunotkun ómæld';
  if (per.every((p) => p.til < APP_FRA)) return { frumur: per.map(() => omaeltHola(fyrirApp)), sundurlidun: per.map(() => null) };
  if (!Array.isArray(g.solur) || !g.solur.length || !Array.isArray(g.vorur) || !g.vorur.length) {
    return { frumur: per.map((p) => omaeltHola(p.til < APP_FRA ? fyrirApp : 'sölur eða vöruskrá vantar í lestrinum')), sundurlidun: per.map(() => null) };
  }
  const kort = R.vorurKort(g.vorur);
  const n = per.length;
  const tom = () => ({ kostn: 0, skrad: 0, aaetlad: 0, oskrad: 0, linur_verdlagdar_kr: 0, otengt_n: 0, otengt_kr: 0, an_verds_n: 0, an_verds_kr: 0, thjonusta_kr: 0 });
  const m = per.map(tom);
  for (const { s, dags } of gildarSolur(g)) {
    const i = iManudi(per, dags);
    if (i < 0 || !Array.isArray(s.linur)) continue;
    for (const l of s.linur) {
      const q = R.solulinaMagn(l);
      if (!q) continue;
      const linuverd = q * tala(l.unit_price_ex_vat);
      const v = R.solulinaVara(l, kort);
      if (!v) { m[i].otengt_n++; m[i].otengt_kr += linuverd; continue; }
      if (erThjonusta(v)) { m[i].thjonusta_kr += linuverd; continue; }
      const fl = kostnadarflokkur(v);
      if (fl === 'vantar') { m[i].an_verds_n++; m[i].an_verds_kr += linuverd; continue; }
      const kostn = q * tala(v.kostnadarverd);
      m[i].kostn += kostn; m[i][fl] += kostn; m[i].linur_verdlagdar_kr += linuverd;
    }
  }
  const frumur = per.map((p, i) => {
    if (p.til < APP_FRA) return omaeltHola(fyrirApp);
    const x = m[i], flagg = {};
    if (x.aaetlad + x.oskrad > 0) flagg.a = true;
    if (x.otengt_n + x.an_verds_n > 0) flagg.laegri = true;
    const bit = [];
    if (flagg.a) bit.push(`áætlað kostnaðarverð ${isl(x.aaetlad)} kr., heimild óskráð ${isl(x.oskrad)} kr., skráð heimild ${isl(x.skrad)} kr.`);
    if (x.otengt_n) bit.push(`${x.otengt_n} sölulínur ná ekki í vöruskrá (línuverð ${isl(x.otengt_kr)} kr. án vsk) — kostnaðarverð ómælt`);
    if (x.an_verds_n) bit.push(`${x.an_verds_n} sölulínur með vöru án kostnaðarverðs`);
    return hola(x.kostn, Object.assign(flagg, { skyr: bit.join(' · ') || undefined }));
  });
  return { frumur, sundurlidun: m.map((x, i) => (per[i].til < APP_FRA ? null : x)) };
}

// ---- annar rekstrarkostnaður (kostnaðartaflan) ----
const FLOKKAR_KOSTNADAR = [
  ['verk', 'Verk (aðkeypt)'], ['efni', 'Efni'], ['verkstaedi', 'Verkstæði'], ['rekstur', 'Rekstur'], ['bill', 'Bíll'],
  ['hugbunadur', 'Hugbúnaður'], ['annad', 'Annað'], ['lager', 'Lagerinnkaup'], ['_ofl', 'Óflokkað'],
];
// rows = v_bok_innkaup. Slökkvitæki: lager utan kostnaðar (birgðir). Brunahólf: birgðir ótaldar → lager gjaldfært við kaup.
function kostnadur(per, rows, felag, villa) {
  const lagerIKostnadi = felag === 'brunaholf';
  if (!Array.isArray(rows)) {
    const f = per.map(() => omaeltHola('kostnaðarlesturinn brást' + (villa ? ': ' + villa : '')));
    return { flokkar: [], samtals: f, lager_minni: null, diag: { an_vsk_n: 0, an_vsk_m_vsk: 0, erlend_n: 0, ekki_kostnadur_n: 0, an_dags_n: 0, an_felags_n: 0 } };
  }
  const n = per.length;
  const diag = { an_vsk_n: 0, an_vsk_m_vsk: 0, erlend_n: 0, ekki_kostnadur_n: 0, an_dags_n: 0, an_felags_n: 0 };
  const eftir = {}; FLOKKAR_KOSTNADAR.forEach(([k]) => { eftir[k] = new Array(n).fill(0); });
  const vantar = per.map(() => ({ an_vsk_n: 0, an_vsk_m_vsk: 0, erlend_n: 0 }));
  for (const r of rows) {
    if (r.felag !== felag) { if (!r.felag && r.stada !== 'hunsad') diag.an_felags_n++; continue; }
    if (r.stada === 'hunsad') continue;
    if (r.flokkur === 'ekki_kostnadur') { diag.ekki_kostnadur_n++; continue; }
    const d = dagur(r.dags);
    if (!d) { diag.an_dags_n++; continue; }
    const i = iManudi(per, d);
    if (i < 0) continue;
    if (r.gjaldmidill && r.gjaldmidill !== 'ISK') { vantar[i].erlend_n++; diag.erlend_n++; continue; }
    if (r.upphaed_an_vsk == null || r.upphaed_an_vsk === '') { vantar[i].an_vsk_n++; vantar[i].an_vsk_m_vsk += tala(r.upphaed); diag.an_vsk_n++; diag.an_vsk_m_vsk += tala(r.upphaed); continue; }
    const fl = eftir[r.flokkur] ? r.flokkur : '_ofl';
    eftir[fl][i] += tala(r.upphaed_an_vsk);
  }
  const flokkar = FLOKKAR_KOSTNADAR.filter(([k]) => k !== 'lager' || lagerIKostnadi)
    .map(([k, heiti]) => ({ id: k, heiti, manudir: eftir[k].map((v) => hola(v)) }));
  const samtals = per.map((_, i) => {
    const s = flokkar.reduce((a, f) => a + f.manudir[i].kr, 0);
    const v = vantar[i], bit = [];
    if (v.an_vsk_n) bit.push(`${v.an_vsk_n} skjöl án upphæðar án vsk (${isl(v.an_vsk_m_vsk)} kr. m. vsk) eru ekki talin`);
    if (v.erlend_n) bit.push(`${v.erlend_n} skjöl í erlendum gjaldmiðli eru ekki talin`);
    return hola(s, bit.length ? { laegri: true, skyr: bit.join(' · ') } : {});
  });
  const lagerMinni = lagerIKostnadi ? null : eftir.lager.map((v) => hola(v));
  return { flokkar, samtals, lager_minni: lagerMinni, diag };
}

// ---- rekstrarreikningur eins félags ----
function reksturFelags(felag, per, g) {
  const L = [];
  if (felag === 'slokkvitaeki') {
    const appF = tekjurSlokkvitaekiApp(per, g), stolpiF = tekjurStolpi(per, g.stolpi, g.villur && g.villur.stolpi);
    const app = lina('tekjur_app', 'Sala í appinu, eftir kredit', 'undir', appF,
      'solur (status final, upphaed_an_vsk, kreditnóta á mánuði frumsölunnar, nóta á ógilda sölu úti) — _rekstur.js slokkvitaeki(), sama regla og Tekjur í beinni');
    const stolpi = lina('tekjur_stolpi', 'Sala úr Stólpa (eldra kerfi)', 'undir', stolpiF,
      'stolpi_reikningar.upphaed ÷ 1,24 (kreditnótur neikvæðar, kreditfærðir reikningar á móti); aðeins heildarupphæð m. vsk er til');
    const tek = lina('tekjur', 'Tekjur (sala eftir kredit)', 'samtals', plus(app, stolpi), 'Summa tveggja línanna að ofan');
    app.mvsk = mvskLina(app.manudir, appF.mvsk); stolpi.mvsk = mvskLina(stolpi.manudir, stolpiF.mvsk);
    tek.mvsk = mvskLina(tek.manudir, tek.manudir.map((_, i) => (appF.mvsk && stolpiF.mvsk && appF.mvsk[i] != null && stolpiF.mvsk[i] != null ? appF.mvsk[i] + stolpiF.mvsk[i] : null)));
    const vn = vorunotkun(per, g);
    const vor = lina('vorunotkun', 'Vörunotkun (kostnaðarverð seldra vara)', 'lina', vn.frumur,
      'solur.linur × vorur.kostnadarverd (núverandi verð, engin verðsaga); aðeins línur sem tengjast áþreifanlegri vöru. Kreditnóta dregur frá í mánuði frumsölunnar',
      'Þjónusta, akstur og leiga hafa ekki kostnaðarverð vöru; kostnaður þeirra er laun og rekstur (ómælt / í flokkum hér að neðan).');
    const kost = kostnadur(per, g.kostnadur, 'slokkvitaeki', g.villur && g.villur.kostnadur);
    L.push(app, stolpi, tek, vor);
    const fram = lina('framlegd', 'Framlegð', 'samtals', reikna(tek, vor), 'Tekjur − vörunotkun. Efri mörk ef einhverjar sölulínur ná ekki í vöruskrá');
    L.push(fram);
    L.push(...kostnadarlinur(per, kost, 'slokkvitaeki'));
    const ann = L[L.length - 1];
    L.push(lina('afkoma_maeld', 'Mæld afkoma fyrir laun og afskriftir', 'samtals', reikna(fram, ann), 'Framlegð − annar rekstrarkostnaður (mældur hluti). Hagnaður er EKKI reiknaður: laun og afskriftir vantar'));
    L.push(...omaeldLinur(per));
    return { heiti: HEITI_FELAGS[felag], linur: L, minni: kost.lager_minni ? [lina('lager_minni', 'Lagerinnkaup (í birgðir, ekki kostnaður)', 'minni', kost.lager_minni, 'v_bok_innkaup flokkur lager; færist í efnahag, vörunotkun er reiknuð úr sölunni')] : [], diag: kost.diag, sundurlidun_vorunotkunar: vn.sundurlidun };
  }
  const br = tekjurBrunaholf(per, g.paydayBh, g.villur && g.villur.paydayBh);
  const tek = lina('tekjur', 'Tekjur (reikningar Payday, eftir kredit)', 'samtals', br.tekjur,
    'invoices source payday, status PAID og SENT, hofudstoll (án vsk) eftir útgáfudegi; CANCELLED og CREDIT jafnast út og telja ekki');
  tek.mvsk = mvskLina(tek.manudir, br.mvsk);
  const vor = lina('vorunotkun', 'Vörunotkun', 'lina', per.map(() => naHola('Brunahólf er ekki með vöruskrá í notkun: efni og aðkeypt verk eru í kostnaði eftir flokkum')),
    'Engin vöruskrá með kostnaðarverði og sölu (bh_vorur er óundirbúin) — innkaup efnis færast beint í kostnað');
  const kost = kostnadur(per, g.kostnadur, 'brunaholf', g.villur && g.villur.kostnadur);
  L.push(tek, vor);
  L.push(...kostnadarlinur(per, kost, 'brunaholf'));
  const ann = L[L.length - 1];
  const fram = tek.manudir;
  L.push(lina('afkoma_maeld', 'Mæld afkoma fyrir laun og afskriftir', 'samtals', reikna({ manudir: fram }, ann), 'Tekjur − annar rekstrarkostnaður (mældur hluti). Hagnaður er EKKI reiknaður: laun og afskriftir vantar'));
  L.push(...omaeldLinur(per));
  return { heiti: HEITI_FELAGS[felag], linur: L, minni: [], diag: Object.assign({}, kost.diag, { tekjur_an_utgafudags_n: br.an_utgafudags, kreditmunur: br.kreditmunur, drog_n: br.drog }), sundurlidun_vorunotkunar: null };
}
function kostnadarlinur(per, kost, felag) {
  // Flokkur sem hefur engin skjöl allt árið er ekki sýndur (annars fylla núll-raðir töfluna); samtalan sér um að hann sé með ef skjöl koma
  const L = kost.flokkar.filter((f) => f.manudir.some((c) => c.kr !== 0)).map((f) => lina('kostn_' + f.id, f.heiti, 'undir', f.manudir, 'v_bok_innkaup (kostnadur eftir tvítaka- og villusíu), upphaed_an_vsk, eftir dagsetningu skjals'));
  L.push(lina('annar_kostnadur', 'Annar rekstrarkostnaður (úr kostnaðartöflu)', 'samtals', kost.samtals,
    felag === 'slokkvitaeki' ? 'Σ flokkanna; flokkurinn lager er utan kostnaðar (birgðir)' : 'Σ flokkanna; birgðir eru ótaldar svo lagerinnkaup eru gjaldfærð við kaup'));
  return L;
}
function omaeldLinur(per) {
  const o = (id, heiti, skyr, heimild) => lina(id, heiti, 'lina', per.map(() => omaeltHola(skyr)), heimild);
  return [
    o('laun', 'Laun og launatengd gjöld', 'ómælt: laun eru ekki í gögnum kerfisins', 'Engin launatafla til (mælt 17.12.2026); engin skráð forsenda'),
    o('afskriftir', 'Afskriftir', 'ómælt: engin eignaskrá eða fyrningaráætlun', 'Engin eignaskrá til; flokkarnir smaeignir/staerri_verkfaeri eru aðeins merking'),
    o('hagnadur', 'Hagnaður / (tap)', 'ómælt: laun og afskriftir vantar', 'Fæst þegar laun og afskriftir eru skráð'),
  ];
}

// ---- efnahagsreikningur ----
function eign(id, heiti, k, flagg, heimild, extra) { return Object.assign({ id, heiti, kr: k == null ? null : kr(k), heimild }, flagg || {}, extra || {}); }
const ometin = (id, heiti, skyr, heimild, extra) => Object.assign({ id, heiti, kr: null, skyr, heimild }, extra || {});

// Birgðir á kostnaðarverði: Σ birgdir × kostnadarverd á áþreifanlegum vörum. Vara með birgðir en án verðs er ÓVERÐLÖGÐ (talin, ekki núll).
function birgdirSlokkvitaeki(vorur) {
  if (!Array.isArray(vorur) || !vorur.length) return ometin('birgdir', 'Birgðir á kostnaðarverði', 'vöruskráin náðist ekki', 'vorur.birgdir × vorur.kostnadarverd');
  const x = { kr: 0, skrad: 0, aaetlad: 0, oskrad: 0, an_verds_n: 0, an_verds_stk: 0, voru_n: 0, neikvaett_n: 0 };
  for (const v of vorur) {
    if (erThjonusta(v)) continue;
    const stk = tala(v.birgdir);
    if (stk < 0) { x.neikvaett_n++; continue; }
    if (!(stk > 0)) continue;
    const fl = kostnadarflokkur(v);
    if (fl === 'vantar') { x.an_verds_n++; x.an_verds_stk += stk; continue; }
    const verd = stk * tala(v.kostnadarverd);
    x.kr += verd; x[fl] += verd; x.voru_n++;
  }
  const flagg = {};
  if (x.aaetlad + x.oskrad > 0) flagg.a = true;
  if (x.an_verds_n > 0) flagg.laegri = true;
  const bit = [`áætlað kostnaðarverð ${isl(x.aaetlad)} kr., heimild óskráð ${isl(x.oskrad)} kr., skráð heimild ${isl(x.skrad)} kr.`];
  if (x.an_verds_n) bit.push(`${x.an_verds_n} vörur (${isl(x.an_verds_stk)} stk.) á lager án kostnaðarverðs eru ekki taldar`);
  if (x.neikvaett_n) bit.push(`${x.neikvaett_n} vörur með neikvæða birgðastöðu eru ekki taldar`);
  return eign('birgdir', 'Birgðir á kostnaðarverði', x.kr, flagg, 'vorur.birgdir × vorur.kostnadarverd (áþreifanlegar vörur; Þjónusta, Vinna og akstur, Leiga eru ekki birgðir). Magn er síðasta skráða talning, ekki talning í dag', { skyr: bit.join(' · '), sundurlidun: { skrad: kr(x.skrad), aaetlad: kr(x.aaetlad), oskrad: kr(x.oskrad), an_verds_n: x.an_verds_n, an_verds_stk: kr(x.an_verds_stk), voru_n: x.voru_n } });
}
function birgdirBrunaholf(bhVorur) {
  const heimild = 'bh_vorur (birgðaskrá Brunahólfs)';
  if (!Array.isArray(bhVorur)) return ometin('birgdir', 'Birgðir á kostnaðarverði', 'birgðaskráin náðist ekki', heimild);
  const talid = bhVorur.filter((v) => v.talid_at);
  if (!talid.length) return ometin('birgdir', 'Birgðir á kostnaðarverði', `ómælt: birgðaskrá Brunahólfs (${bhVorur.length} vörur) hefur enga talningu og engin kostnaðarverð — 0 birgðir í skránni þýðir „ótalið“, ekki „ekkert á lager“`, heimild);
  const k = bhVorur.reduce((s, v) => s + Math.max(tala(v.birgdir), 0) * tala(v.kostnadarverd), 0);
  const an = bhVorur.filter((v) => tala(v.birgdir) > 0 && !(tala(v.kostnadarverd) > 0)).length;
  return eign('birgdir', 'Birgðir á kostnaðarverði', k, an ? { laegri: true } : {}, heimild, an ? { skyr: `${an} vörur á lager án kostnaðarverðs eru ekki taldar` } : {});
}

// Kröfur Slökkvitækis úr Payday-speglinum. Opin krafa = SENT röð, nema salan (solur.num = reference) sé ógild eða kreditfærð í appinu.
// Endurútgáfa: CANCELLED (+ CREDIT) með nýrri SENT/PAID undir sama reference er sama krafan endurgerð — hún telst aðeins sem sú nýja.
function krofurSlokkvitaeki(payday, solur) {
  if (!Array.isArray(payday)) return null;
  const sala = new Map(), kreditfaerd = new Set();
  for (const s of solur || []) {
    if (s.num != null) sala.set(String(s.num), s);
    if (s.status === 'final' && s.credit_of != null) kreditfaerd.add(Number(s.credit_of));
  }
  const eftirRef = new Map();
  for (const r of payday) { const k = String(r.reference || ''); if (!eftirRef.has(k)) eftirRef.set(k, []); eftirRef.get(k).push(r); }
  const nyrri = (a, b) => (dagur(a.created_date) || '') > (dagur(b.created_date) || '') || ((dagur(a.created_date) || '') === (dagur(b.created_date) || '') && tala(a.number) > tala(b.number));
  const ut = { opnar_n: 0, opnar_m_vsk: 0, opnar_an_vsk: 0, utilokad_ogild_n: 0, utilokad_ogild_m_vsk: 0, endurutgafur_n: 0, kreditfaerdar_an_endurutgafu_n: 0, kreditfaerdar_an_endurutgafu_an_vsk: 0, fyrst: null };
  for (const r of payday) {
    const st = String(r.status || '').toUpperCase();
    if (st === 'SENT') {
      const s = sala.get(String(r.reference || ''));
      if (s && (s.status === 'void' || kreditfaerd.has(Number(s.id)))) { ut.utilokad_ogild_n++; ut.utilokad_ogild_m_vsk += tala(r.amount_total); continue; }
      ut.opnar_n++; ut.opnar_m_vsk += tala(r.amount_total); ut.opnar_an_vsk += tala(r.amount_ex);
      const d = dagur(r.created_date); if (d && (!ut.fyrst || d < ut.fyrst)) ut.fyrst = d;
    } else if (st === 'CANCELLED') {
      const lifandi = (eftirRef.get(String(r.reference || '')) || []).some((x) => x !== r && ['SENT', 'PAID'].includes(String(x.status || '').toUpperCase()) && nyrri(x, r));
      if (lifandi) ut.endurutgafur_n++; else { ut.kreditfaerdar_an_endurutgafu_n++; ut.kreditfaerdar_an_endurutgafu_an_vsk += tala(r.amount_ex); }
    }
  }
  return ut;
}
// Ósendar kröfur Slökkvitækis = raðir sýnarinnar v_krafa_ekki_send_adgerd, sama heimild og Veiðin og borðin. Reglan var endurreiknuð hér
// til 24.12.2026 og taldi líka sölu sem er merkt í bið (5 sölur, 112.940 kr; sýnin 4, 85.516 kr). Náist sýnin ekki er línan ekki sýnd.
function osendarSlokkvitaeki(radir) {
  if (!Array.isArray(radir)) return null;
  return { n: radir.length, m_vsk: kr(radir.reduce((s, r) => s + tala(r.samtals), 0)) };
}

// Bankastaða: síðasta færsla hvers reiknings (röð: dagur, id). Staða er stada á þeirri færslu; keðjuprófið segir hvort bankalínurnar hanga saman.
const erKort = (r) => /^kort/i.test(String(r || ''));
const grimur = (r) => (erKort(r) ? String(r) : '··' + String(r).replace(/\D/g, '').slice(-4));
function bankastada(rows, felag) {
  const eftir = new Map();
  for (const r of rows || []) {
    if (r.felag !== felag) continue;
    if (!eftir.has(r.reikningur)) eftir.set(r.reikningur, []);
    eftir.get(r.reikningur).push(r);
  }
  const ut = [];
  for (const [rn, rs] of eftir) {
    rs.sort((a, b) => (dagur(a.bokunardagur) < dagur(b.bokunardagur) ? -1 : dagur(a.bokunardagur) > dagur(b.bokunardagur) ? 1 : tala(a.id) - tala(b.id)));
    const sid = rs[rs.length - 1];
    const kort = erKort(rn) || sid.stada == null;
    let brot = 0;
    for (let i = Math.max(1, rs.length - 25); i < rs.length; i++) if (rs[i - 1].stada != null && rs[i].stada != null && tala(rs[i - 1].stada) + tala(rs[i].upphaed) !== tala(rs[i].stada)) brot++;
    ut.push({ reikningur: grimur(rn), kort, sidasta_dags: dagur(sid.bokunardagur), stada: kort ? null : tala(sid.stada), faerslur: rs.length, kedjubrot_sidustu_25: brot });
  }
  return ut.sort((a, b) => String(a.reikningur).localeCompare(String(b.reikningur)));
}
const dagarMilli = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);

function efnahagur(idag, g) {
  const ut = { dags: idag, felog: {}, til_vidmidunar: [] };
  const bankaStada = (felag) => {
    if (!Array.isArray(g.bank)) return { eignir: ometin('handbaert_fe', 'Handbært fé (bankareikningar)', 'bankalesturinn brást' + (g.villur && g.villur.bank ? ': ' + g.villur.bank : ''), 'bok_bankafaerslur.stada'), skuld: null, reikningar: [] };
    const rn = bankastada(g.bank, felag);
    const sannir = rn.filter((r) => !r.kort);
    if (!sannir.length) return { eignir: ometin('handbaert_fe', 'Handbært fé (bankareikningar)', 'engin bankafærsla fyrir félagið', 'bok_bankafaerslur.stada'), skuld: null, reikningar: rn };
    const jakv = sannir.filter((r) => r.stada >= 0).reduce((s, r) => s + r.stada, 0);
    const neikv = sannir.filter((r) => r.stada < 0).reduce((s, r) => s + -r.stada, 0);
    const nyjast = sannir.reduce((m, r) => (r.sidasta_dags > m ? r.sidasta_dags : m), '');
    const gomul = sannir.filter((r) => dagarMilli(nyjast, r.sidasta_dags) > 14);
    const brot = sannir.filter((r) => r.kedjubrot_sidustu_25 > 0);
    const bit = [`síðasta færsla ${nyjast.split('-').reverse().join('.')}`];
    if (gomul.length) bit.push(`reikningar með eldri færslu en hinir (meira en 14 dögum): ${gomul.length} — síðasta færsla ${gomul.map((r) => r.sidasta_dags.split('-').reverse().join('.')).join(', ')}; staða þeirra er frá þeim degi`);
    if (brot.length) bit.push(`reikningar með brot í stöðukeðju síðustu 25 færslna: ${brot.length}`);
    const kortN = rn.filter((r) => r.kort).length;
    if (kortN) bit.push(`kortareikningar án stöðu í gögnunum (ómælt): ${kortN}`);
    return { eignir: eign('handbaert_fe', 'Handbært fé (bankareikningar)', jakv, {}, 'bok_bankafaerslur.stada: staða síðustu færslu hvers bankareiknings (Bókhald → Banki). Gamla bank_transactions er ekki notuð', { skyr: bit.join(' · '), nyjast, reikningar: rn }),
      skuld: neikv > 0 ? eign('yfirdrattur', 'Neikvæð staða bankareiknings (yfirdráttur)', neikv, {}, 'bok_bankafaerslur.stada < 0', { skyr: 'Reikningur með neikvæða stöðu í síðustu færslu' }) : null, reikningar: rn };
  };
  const bg = g.bankGamalt || {};
  const gamalt = FELOG.map((f) => (bg[f] ? `${HEITI_FELAGS[f]}: ${bg[f].split('-').reverse().join('.')}` : null)).filter(Boolean);
  ut.bankaathugasemd = gamalt.length ? `Gamla bankataflan (bank_transactions) endar: ${gamalt.join(' · ')}. Handbært fé er lesið úr bankafærslum Bókhalds, sem ná lengra.` : null;

  // --- Slökkvitæki ---
  const sl = [], slSk = [];
  sl.push(birgdirSlokkvitaeki(g.vorur));
  const k = krofurSlokkvitaeki(g.paydaySl, g.solur);
  if (!k) sl.push(ometin('krofur', 'Viðskiptakröfur (sendar, ógreiddar, m. vsk)', 'Payday-spegillinn (payday_invoices_slokk) náðist ekki', 'payday_invoices_slokk SENT'));
  else {
    const bit = [`${k.opnar_n} kröfur, án vsk ${isl(k.opnar_an_vsk)} kr.`];
    if (k.utilokad_ogild_n) bit.push(`${k.utilokad_ogild_n} SENT kröfur á kreditfærðar/ógildar sölur ekki taldar`);
    if (k.endurutgafur_n) bit.push(`${k.endurutgafur_n} endurútgáfur (CANCELLED + ný SENT/PAID) taldar einu sinni`);
    if (k.kreditfaerdar_an_endurutgafu_n) bit.push(`${k.kreditfaerdar_an_endurutgafu_n} kreditfærðar kröfur án endurútgáfu (${isl(k.kreditfaerdar_an_endurutgafu_an_vsk)} kr. án vsk) eru ekki kröfur lengur`);
    sl.push(eign('krofur', 'Viðskiptakröfur (sendar, ógreiddar, m. vsk)', k.opnar_m_vsk, {}, 'payday_invoices_slokk status SENT: kreditfærðar eða ógildar sölur (solur) ekki taldar; CANCELLED með nýrri SENT/PAID undir sama reference er endurútgáfa', { skyr: bit.join(' · '), fjoldi: k.opnar_n, an_vsk: kr(k.opnar_an_vsk) }));
  }
  sl.push(ometin('fastafjarmunir', 'Fastafjármunir (tæki, bílar, innréttingar)', 'ómælt: engin eignaskrá eða afskriftir', 'Engin eignaskrá til'));
  const b = bankaStada('slokkvitaeki');
  sl.push(b.eignir);
  if (b.skuld) slSk.push(b.skuld);
  slSk.push(ometin('viðskiptaskuldir', 'Viðskiptaskuldir (ógreiddir innkaupareikningar)', g.skuldaskyring || 'ómælt: engin greiðslustaða á innkaupareikningum', 'kostnadur (engin greiðslustaða)'));
  slSk.push(ometin('vsk', 'Virðisaukaskattur til greiðslu', 'ómælt hér: VSK-uppgjörið (reiknað, skilað, greitt) er í Bókhaldi → VSK-tímabil; innskattur vantar á skjöl án VSK-tölu svo skuldin yrði of há', 'bok-yfirlit (sjá Bókhald)'));
  slSk.push(ometin('laun_skuld', 'Ógreidd laun, launatengd gjöld og lán', 'ómælt: engin gögn', 'Engin gögn'));
  ut.felog.slokkvitaeki = { heiti: HEITI_FELAGS.slokkvitaeki, eignir: sl, skuldir: slSk, eigid_fe: ometin('eigid_fe', 'Eigið fé', 'ómælt: eignir og skuldir eru ekki allar mældar', 'Eignir − skuldir'), reikningar: b.reikningar };
  const o = osendarSlokkvitaeki(g.osendarSl);
  if (o) ut.til_vidmidunar.push({ felag: 'slokkvitaeki', id: 'osendar_krofur', heiti: 'Sölur á reikning þar sem krafan hefur ekki verið send (salan er í tekjum)', kr: o.m_vsk, fjoldi: o.n, skyr: 'Ekki í samtölu eigna: krafan er ósend', heimild: 'v_krafa_ekki_send_adgerd: sala á reikning, ógreidd, engin krafa send; kreditfærðar sölur og sölur í bið teljast ekki, m. vsk' });
  if (g.stolpiOpid && g.stolpiOpid.n) ut.til_vidmidunar.push({ felag: 'slokkvitaeki', id: 'stolpi_opid', heiti: 'Stólpi: reikningar merktir opnir við yfirtöku', kr: kr(g.stolpiOpid.kr), fjoldi: g.stolpiOpid.n, skyr: 'Ekki í samtölu eigna: greiðslustaða eftir yfirtöku er ekki skráð og óvíst að þeir tilheyri efnahag félagsins', heimild: 'stolpi_reikningar stada opid_vid_yfirtoku (opid_upphaed, m. vsk)' });

  // --- Brunahólf ---
  const bh = [], bhSk = [];
  bh.push(birgdirBrunaholf(g.bhVorur));
  if (!g.krofurBh || g.krofurBh.omaelt) bh.push(ometin('krofur', 'Viðskiptakröfur (sendar, ógreiddar, m. vsk)', 'Kröfu yfirlit Brunahólfs náðist ekki' + (g.krofurBh && g.krofurBh.omaelt ? ': ' + g.krofurBh.omaelt : ''), 'krofu-yfirlit-bru tier1'));
  else bh.push(eign('krofur', 'Viðskiptakröfur (sendar, ógreiddar, m. vsk)', g.krofurBh.kr_m_vsk, {}, 'krofu-yfirlit-bru tier 1 „Ógreiddar kröfur“ (ekki greitt, kreditfært, ógilt, drög eða falið) — sama tala og Kröfu yfirlit sýnir', { skyr: `${g.krofurBh.n} kröfur` + ((g.krofurBh.warnings || []).length ? ` · viðvaranir frá Kröfu yfirliti: ${g.krofurBh.warnings.join('; ')}` : ''), fjoldi: g.krofurBh.n }));
  bh.push(ometin('fastafjarmunir', 'Fastafjármunir (tæki, bílar, innréttingar)', 'ómælt: engin eignaskrá eða afskriftir', 'Engin eignaskrá til'));
  const c = bankaStada('brunaholf');
  bh.push(c.eignir);
  if (c.skuld) bhSk.push(c.skuld);
  bhSk.push(ometin('viðskiptaskuldir', 'Viðskiptaskuldir (ógreiddir innkaupareikningar)', g.skuldaskyring || 'ómælt: engin greiðslustaða á innkaupareikningum', 'kostnadur (engin greiðslustaða)'));
  bhSk.push(ometin('vsk', 'Virðisaukaskattur til greiðslu', 'ómælt hér: VSK-uppgjörið (reiknað, skilað, greitt) er í Bókhaldi → VSK-tímabil; innskattur vantar á skjöl án VSK-tölu svo skuldin yrði of há', 'bok-yfirlit (sjá Bókhald)'));
  bhSk.push(ometin('laun_skuld', 'Ógreidd laun, launatengd gjöld og lán', 'ómælt: engin gögn', 'Engin gögn'));
  ut.felog.brunaholf = { heiti: HEITI_FELAGS.brunaholf, eignir: bh, skuldir: bhSk, eigid_fe: ometin('eigid_fe', 'Eigið fé', 'ómælt: eignir og skuldir eru ekki allar mældar', 'Eignir − skuldir'), reikningar: c.reikningar };
  if (g.krofurBh && g.krofurBh.osent_kr != null) ut.til_vidmidunar.push({ felag: 'brunaholf', id: 'osent', heiti: 'Ósendar kröfur (drög, ekki reikningsfært)', kr: kr(g.krofurBh.osent_kr), fjoldi: g.krofurBh.osent_n || 0, skyr: 'Ekki í samtölu eigna: krafan er ósend', heimild: 'krofu-yfirlit-bru tier 2' });
  return ut;
}

// Greiðslustaða innkaupareikninga er ekki skráð; eina vísbendingin er pörun við bankagreiðslu (bank_tx_id eða bok_paranir). Er hún næstum engin
// er ekki hægt að sjá hvaða reikningar eru ógreiddir → viðskiptaskuldin er ÓMÆLD, og þekjan er sýnd í ástæðunni.
function skuldaskyring(rows, paraIds, idag) {
  const fra = new Date(Date.parse(idag + 'T00:00:00Z') - 120 * 86400000).toISOString().slice(0, 10);
  const par = new Set((paraIds || []).map(Number));
  let alls = 0, parad = 0;
  for (const r of rows || []) {
    if (r.tegund !== 'reikningur' || r.stada === 'hunsad' || !r.felag) continue;
    const d = dagur(r.dags);
    if (!d || d < fra || d > idag) continue;
    alls++;
    if (r.bank_tx_id != null || par.has(Number(r.id))) parad++;
  }
  if (!alls) return 'ómælt: engir innkaupareikningar síðustu 120 daga í gögnunum';
  return `ómælt: innkaupareikningar bera enga greiðslustöðu — aðeins ${parad} af ${alls} reikningum síðustu 120 daga eru paraðir við bankagreiðslu, svo ekki sést hverjir eru ógreiddir`;
}

// Summa mældra eigna (án ómældra liða) — merkt `hluti` því ómældir liðir eru alltaf til staðar
function eignirSamtals(eignir) {
  const maeldar = eignir.filter((e) => e.kr != null);
  const omaeldar = eignir.filter((e) => e.kr == null);
  return { kr: kr(maeldar.reduce((s, e) => s + e.kr, 0)), maeldar_n: maeldar.length, omaeldar: omaeldar.map((e) => e.heiti), hluti: omaeldar.length > 0 };
}

// ---- samsetning ----
// g = { solur, voidIds, frumsolur, vorur, stolpi, stolpiOpid, paydayBh, paydaySl, kostnadur, bank, bankGamalt, bhVorur, krofurBh, skuldaskyring, villur, fersk }
function rekstrarreikningur(ar, idag, g) {
  const til = idag.slice(0, 4) === String(ar) ? idag : `${ar}-12-31`;
  const per = timabilAr(ar, til);
  const gg = g || {};
  const reikn = {};
  for (const f of FELOG) reikn[f] = reksturFelags(f, per, gg);
  const eh = efnahagur(idag, gg);
  for (const f of FELOG) eh.felog[f].eignir_samtals = eignirSamtals(eh.felog[f].eignir);
  return {
    ar, idag, til,
    timabil: per.map((p) => ({ k: p.k, n: p.n, fra: p.fra, til: p.til, heill: p.heill })).concat([{ k: 'ar', n: String(ar), fra: `${ar}-01-01`, til, heill: til === `${ar}-12-31` }]),
    rekstur: reikn,
    efnahagur: eh,
    fersk: gg.fersk || {},
  };
}

module.exports = {
  VSK, APP_FRA, FELOG, THJONUSTU_FLOKKAR, timabilAr, gildarSolur, tekjurSlokkvitaekiApp, tekjurStolpi, tekjurBrunaholf, kostnadarflokkur, vorunotkun, kostnadur,
  krofurSlokkvitaeki, osendarSlokkvitaeki, bankastada, birgdirSlokkvitaeki, birgdirBrunaholf, efnahagur, eignirSamtals, reksturFelags, rekstrarreikningur, arHola, skuldaskyring,
};
