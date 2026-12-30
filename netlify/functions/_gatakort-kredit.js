// _gatakort-kredit.js — hrein reikniregla „Ekki brunaveggur“-kreditsins á gatakorti (11.12.2026).
//
// Göt eru valin á Apex-gatakortinu (kjarni /kjarni/skraning/kort, hnappurinn „Ekki brunaveggur“). Valið býr í
// skr_verk.stillingar.ekkiBv = { grunnur:{lettur,hurd,vafi}, inn, ut } (aðeins Ajour-raðnúmer; kortið er opið án innskráningar
// og má aldrei bera verð). Þetta fall reiknar krónurnar: hvert valið gat fær reikninginn sem það fór á og verðið sem það var rukkað á.
//
// Reglur verksins (reikningatímabil, verðskrár eldri tímabila, göt sem færðust milli reikninga) eru EKKI í kóðanum — repóið er
// opinbert. Þær búa í app_kv (lykill gatakort_kredit_<verk>, lokuð fyrir anon) og fallið les þær með þjónustulyklinum:
//   { vinna_efni_til:'YYYY-MM-DD', vinna_efni_texti, timabil:[{til, reikningur, verdskra?, ekki_sent?}], faert:{nr:reikningur},
//     verdskrar:{ nafn:{ fra_mm, verd:{ bilByrjun: kr } } } }
//   - Gat fylgir fyrsta tímabili sem `til` nær yfir framkvæmdadaginn (skr_skraningar.framkvaemt_til). Fyrir vinna_efni_til og
//     þann dag var rukkað í einni línu: gatið fær ekkert gatverð, listaverð er aðeins viðmið.
//   - Verð = hole_size_rates verkstaðarins, nema tímabilið nefni verdskra: þá ræður hún frá fra_mm (vanti bil þar: verð óséð → null).
//   - Aðeins kláruð göt (stada 'done') í „Gat Ø …“-flokki eru verðlögð; opin göt og aðrir flokkar eru taldir sér.
'use strict';

const VSK = 0.24;
const FLOKKAR = { lettur: 'Léttur veggur í geymslu', hurd: 'Við dyraop í léttum vegg', vafi: 'Vafi: léttur við steyptan', inn: 'Bætt við á kortinu' };

function staerd(heiti) {
  const m = /^Gat\s*Ø\s*(\d+)\s*-\s*(\d+)/i.exec(String(heiti || ''));
  return m ? { lo: +m[1], hi: +m[2], merki: `${m[1]}-${m[2]}` } : null;
}
function timabil(reglur, d, nr) {
  if (d <= reglur.vinna_efni_til) return null;
  const t = (reglur.timabil || []).find((x) => d <= x.til);
  if (!t) return { reikningur: 'Utan tímabila', ekki_sent: true };
  const faert = (reglur.faert || {})[String(nr)];
  return faert ? { ...t, reikningur: faert } : t;
}
// Stærðarbil Ajour falla ekki alltaf á verðskrána (t.d. „1700-1799“): miðja bilsins ræður.
const midja = (s) => (s.lo + s.hi) / 2;
function listaverd(rates, s) {
  const m = midja(s), r = rates.find((x) => m >= x.min && m <= x.max + 0.999);
  return r ? r.verd : null;
}
function verd(reglur, rates, s, t) {
  const vs = t.verdskra && (reglur.verdskrar || {})[t.verdskra];
  if (!vs || s.lo < vs.fra_mm) return listaverd(rates, s);
  const bil = 10 + 50 * Math.floor((midja(s) - 10) / 50);   // 610-659 → 610, „1700-1799“ → 1710
  return (vs.verd || {})[String(bil)] ?? null;
}

/**
 * @param skr    [{ nr, stada, dags:'YYYY-MM-DD'|null, flokkur:'Gat Ø 110-159' }]
 * @param ekkiBv { grunnur:{lettur:[],hurd:[],vafi:[]}, inn:[], ut:[] }
 * @param rates  [{ min, max, verd }]  (hole_size_rates verkstaðarins)
 * @param reglur sjá efst
 */
function reikna(skr, ekkiBv, rates, reglur) {
  const e = ekkiBv || {}, gr = e.grunnur || {};
  const flokkurAf = new Map();
  for (const k of ['lettur', 'hurd', 'vafi']) for (const n of gr[k] || []) flokkurAf.set(n, k);
  const ut = new Set((e.ut || []).filter((n) => flokkurAf.has(n)));
  const inn = new Set((e.inn || []).filter((n) => !flokkurAf.has(n)));
  const val = new Set([...flokkurAf.keys()].filter((n) => !ut.has(n)));
  for (const n of inn) { val.add(n); flokkurAf.set(n, 'inn'); }
  const eftirNr = new Map(skr.map((r) => [r.nr, r]));

  const linur = new Map(), vinnaEfni = new Map(), opid = [], ekkiGat = [], verdVantar = [], dagsVantar = [], fannst = [], ekkiSent = new Set();
  const hopar = {}; for (const k of Object.keys(FLOKKAR)) hopar[k] = { heiti: FLOKKAR[k], val: 0, verdlagt: 0, an_vsk: 0, vinna_efni: 0, annad: 0 };
  for (const n of [...val].sort((a, b) => a - b)) {
    const r = eftirNr.get(n), fl = flokkurAf.get(n), h = hopar[fl]; h.val++;
    if (!r) { fannst.push(n); h.annad++; continue; }
    const s = staerd(r.flokkur);
    if (!s) { ekkiGat.push({ nr: n, flokkur: r.flokkur }); h.annad++; continue; }
    if (r.stada !== 'done') { opid.push({ nr: n, staerd: s.merki, stada: r.stada }); h.annad++; continue; }
    if (!r.dags) { dagsVantar.push(n); h.annad++; continue; }
    const t = timabil(reglur, r.dags, n);
    if (!t) {
      const lv = listaverd(rates, s), k = s.merki, x = vinnaEfni.get(k) || { staerd: k, lo: s.lo, fjoldi: 0, listaverd: lv, nr: [] };
      x.fjoldi++; x.nr.push(n); vinnaEfni.set(k, x); h.vinna_efni++; continue;
    }
    const v = verd(reglur, rates, s, t);
    if (v == null) { verdVantar.push({ nr: n, staerd: s.merki, dags: r.dags, reikningur: t.reikningur }); h.annad++; continue; }
    if (t.ekki_sent) ekkiSent.add(t.reikningur);
    const k = `${t.reikningur}|${s.merki}|${v}`, x = linur.get(k) || { reikningur: t.reikningur, staerd: s.merki, lo: s.lo, verd: v, fjoldi: 0, an_vsk: 0, nr: [], flokkar: {} };
    x.fjoldi++; x.an_vsk += v; x.nr.push(n); x.flokkar[fl] = (x.flokkar[fl] || 0) + 1; linur.set(k, x);
    h.verdlagt++; h.an_vsk += v;
  }
  const rod = (reglur.timabil || []).map((t) => t.reikningur), ri = (rk) => { const i = rod.indexOf(rk); return i < 0 ? 999 : i; };
  const ll = [...linur.values()].sort((a, b) => ri(a.reikningur) - ri(b.reikningur) || a.reikningur.localeCompare(b.reikningur) || a.lo - b.lo);
  const eftirReikningi = {};
  for (const x of ll) { const y = eftirReikningi[x.reikningur] || (eftirReikningi[x.reikningur] = { fjoldi: 0, an_vsk: 0, ekki_sent: ekkiSent.has(x.reikningur) }); y.fjoldi += x.fjoldi; y.an_vsk += x.an_vsk; }
  const anVsk = ll.reduce((a, x) => a + x.an_vsk, 0), ve = [...vinnaEfni.values()].sort((a, b) => a.lo - b.lo);
  const sent = ll.filter((x) => !ekkiSent.has(x.reikningur)).reduce((a, x) => a + x.an_vsk, 0);
  return {
    samtals: { val: val.size, grunnur: flokkurAf.size - inn.size, tekin_ur: ut.size, baett_vid: inn.size },
    hopar,
    kredit: { fjoldi: ll.reduce((a, x) => a + x.fjoldi, 0), an_vsk: anVsk, vsk: Math.round(anVsk * VSK), m_vsk: Math.round(anVsk * (1 + VSK)),
      a_sendum_reikningum_an_vsk: sent, linur: ll, eftir_reikningi: eftirReikningi },
    vinna_og_efni: { skyring: reglur.vinna_efni_texti || '', fjoldi: ve.reduce((a, x) => a + x.fjoldi, 0),
      listaverd_an_vsk: ve.reduce((a, x) => a + (x.listaverd || 0) * x.fjoldi, 0), eftir_staerd: ve },
    ekki_verdlagt: { opin: opid, ekki_gat: ekkiGat, verd_vantar: verdVantar, dags_vantar: dagsVantar, finnst_ekki: fannst },
    tekin_ur: [...ut].sort((a, b) => a - b), baett_vid: [...inn].sort((a, b) => a - b),
  };
}

module.exports = { reikna, timabil, verd, staerd, VSK };
