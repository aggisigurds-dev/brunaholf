// _teya-banki.js — Teya-uppgjör stemmt við innborganir á bankareikningi (16.12.2026, Verkefnalisti 12ba9ff2).
//
// Mælt 16.12.2026 á öllu árinu: Teya leggur inn sölu hvers söludags næsta bankadag að frádreginni þóknun;
// endurgreiðsla dregst af í heild; posaleigan (mánaðarreikningur Teya) dregst af einu uppgjöri í byrjun mánaðar.
// Greiðslur geta seinkað eða komið saman, svo dagar standa opnir þar til innborgun nær yfir þá.
// Kjörin (þóknun og posaleiga) eru viðskiptakjör og standa EKKI í repóinu (það er opinbert): app_kv 'teya_kjor' =
// { thoknun: hlutfall af sölu, posaleiga: krónur á mánuði }. Aðeins þjónustulykillinn les þá töflu.
// Lesaðeins: engin færsla er búin til né breytt.
'use strict';
const SK = require('./_bok-teya-skyrsla');

const VIKMORK = 3;          // aurarúnnun, kr
const BIDDAGAR = 4;         // söludagur svo nálægt enda bankagagnanna getur enn verið á leiðinni (helgi)

const dagurFra = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

/* Sala og endurgreiðslur hvers söludags: posaskráin, og uppgjörsskýrslurnar þar sem hún nær ekki til. */
function soludagar(posi, skyrslur) {
  const velta = SK.dagsvelta(skyrslur || [], posi || []);
  const ut = new Map();
  for (const [d, v] of velta) ut.set(d, { d, sala: v.sala, endurgr: 0 });
  for (const t of posi || []) {
    if (t.teya_stada !== 'SAMÞYKKT' || t.tegund !== 'REFUND') continue;
    const x = ut.get(t.faersludagur) || { d: t.faersludagur, sala: 0, endurgr: 0 };
    x.endurgr += Math.abs(Math.round(+t.upphaed));
    ut.set(t.faersludagur, x);
  }
  return [...ut.values()].sort((a, b) => a.d.localeCompare(b.d));
}

/* Fjöldi daga (fremst eða aftast í biðröðinni) sem innborgunin nær nákvæmlega yfir; 0 = enginn. */
function nar(bid, kr, aftanfra, fradrattur) {
  let s = 0;
  for (let k = 1; k <= bid.length; k++) {
    const x = bid[aftanfra ? bid.length - k : k - 1];
    s += x.tharf - x.lagt;
    if (Math.abs(s - fradrattur - kr) <= VIKMORK + k) return k;
  }
  return 0;
}

/* Kjörin úr grunninum. Vanti þau eða séu þau ógild er ekkert reiknað: betra en röng afstemming. */
async function lesaKjor(allt) {
  const r = await allt('app_kv', 'select=value&key=eq.teya_kjor');
  const v = (r && r[0] && r[0].value) || {};
  const thoknun = Number(v.thoknun), posaleiga = Number(v.posaleiga);
  if (!(thoknun > 0 && thoknun < 0.1) || !(posaleiga > 0)) throw new Error('Teya-kjörin vantar eða eru ógild (app_kv teya_kjor)');
  return { thoknun, posaleiga };
}

/* dagar: [{ d, sala, endurgr }] · innborganir: [{ d, kr }] (aðeins frá Teya) · bankTil: nýjasti dagur bankagagnanna.
 * kjor: { thoknun, posaleiga } (sjá lesaKjor).
 * → { dagar: [{ d, sala, endurgr, vaent, lagt, greitt_dags, stada: 'greitt'|'bidur'|'vantar', vantar }], yfirlit } */
function stemma({ dagar, innborganir, bankTil, kjor }) {
  const radir = (dagar || []).slice().sort((a, b) => a.d.localeCompare(b.d))
    .map((x) => ({ d: x.d, sala: x.sala, endurgr: x.endurgr || 0, vaent: Math.round(x.sala * (1 - kjor.thoknun)) - (x.endurgr || 0), tharf: 0, lagt: 0, greitt_dags: null }));
  const inn = (innborganir || []).slice().sort((a, b) => a.d.localeCompare(b.d));
  const bid = [];
  let i = 0, skuld = 0, posaleiga = 0, fyrirTimabil = 0, umfram = 0;
  const greida = (r, kr, d) => { r.lagt += kr; r.greitt_dags = d; };
  for (const dep of inn) {
    while (i < radir.length && radir[i].d < dep.d) {
      const r = radir[i++];
      // endurgreiðsla umfram sölu dagsins dregst af næstu dögum
      if (r.vaent <= 0) { skuld += -r.vaent; continue; }
      r.tharf = Math.max(0, r.vaent - skuld); skuld -= r.vaent - r.tharf;
      if (r.tharf > 0) bid.push(r);
    }
    if (!i) { fyrirTimabil += dep.kr; continue; }   // sala á undan posagögnunum
    let kr = dep.kr, k, aftan = false, leiga = 0;
    if (!(k = nar(bid, kr, false, 0))) {
      if ((k = nar(bid, kr, false, kjor.posaleiga))) leiga = kjor.posaleiga;
      else if ((k = nar(bid, kr, true, 0))) aftan = true;       // eldri dagur stendur eftir opinn (raunverulegur mismunur)
    }
    if (k) {
      const valdir = aftan ? bid.splice(bid.length - k, k) : bid.splice(0, k);
      valdir.forEach((r) => greida(r, r.tharf - r.lagt, dep.d));
      posaleiga += leiga;
      continue;
    }
    while (bid.length && kr > VIKMORK) {                          // seinkuð eða sameinuð greiðsla: elsti dagur fyrst
      const r = bid[0], g = Math.min(r.tharf - r.lagt, kr);
      greida(r, g, dep.d); kr -= g;
      if (r.tharf - r.lagt <= VIKMORK) bid.shift();
    }
    if (kr > VIKMORK) umfram += kr;
  }
  while (i < radir.length) { const r = radir[i++]; r.tharf = Math.max(0, r.vaent); }
  const mork = bankTil ? dagurFra(bankTil, -BIDDAGAR) : '';
  const ut = radir.map((r) => {
    const eftir = r.tharf - r.lagt;
    const stada = eftir <= VIKMORK ? 'greitt' : (!bankTil || r.d >= mork ? 'bidur' : 'vantar');
    return { d: r.d, sala: r.sala, endurgr: r.endurgr, vaent: r.vaent, lagt: r.lagt, greitt_dags: r.greitt_dags, stada, vantar: stada === 'greitt' ? 0 : eftir };
  });
  const s = (f) => ut.reduce((a, r) => a + f(r), 0);
  const yfirlit = {
    fra: ut.length ? ut[0].d : null, til: ut.length ? ut[ut.length - 1].d : null, bankTil: bankTil || null,
    sala: s((r) => r.sala), endurgreitt: s((r) => r.endurgr), thoknun: s((r) => r.sala - r.vaent - r.endurgr), posaleiga,
    lagt: inn.reduce((a, x) => a + x.kr, 0) - fyrirTimabil, fyrirTimabil, umfram,
    bidur: s((r) => (r.stada === 'bidur' ? r.vantar : 0)), vantar: s((r) => (r.stada === 'vantar' ? r.vantar : 0)),
  };
  return { dagar: ut, yfirlit };
}

/* Les gögnin og stemmir. `allt(tafla, qs)` skilar öllum röðum (síðuflett). Aðeins Teya-innborganir Slökkvitækja fara
 * út úr bankatöflunni; bankTil er nýjasta færsla reikningsins sem Teya lagði síðast inn á (annars mætti dagur sem
 * bankinn nær ekki til líta út fyrir að vanta). */
async function lesa(allt) {
  const [kjor, posi, skyrslur, teya] = await Promise.all([
    lesaKjor(allt),
    allt('bok_posafaerslur', 'select=faersludagur,upphaed,teya_stada,tegund&order=id'),
    allt('bok_teya_skyrslur', 'select=greitt_dags,manadarleg,dagar,villa,received_at&order=vidhengi_id'),
    allt('bok_bankafaerslur', 'select=bokunardagur,upphaed,reikningur&felag=eq.slokkvitaeki&motadili=ilike.Teya*&order=bokunardagur,id'),
  ]);
  let bankTil = null;
  if (teya.length) {
    const reikn = teya[teya.length - 1].reikningur;
    const sidast = await allt('bok_bankafaerslur', 'select=bokunardagur&felag=eq.slokkvitaeki&reikningur=eq.' + encodeURIComponent(reikn) + '&order=bokunardagur.desc&limit=1');
    bankTil = sidast.length ? sidast[0].bokunardagur : null;
  }
  return stemma({ dagar: soludagar(posi, skyrslur), innborganir: teya.map((t) => ({ d: t.bokunardagur, kr: Math.round(+t.upphaed) })), bankTil, kjor });
}

module.exports = { lesaKjor, soludagar, stemma, lesa };
