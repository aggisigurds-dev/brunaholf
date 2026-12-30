// _gata-magn.js — magn í gata-drögum eftir Ajour. Hreinar reiknireglur, engin netköll.
//
// Agnar 04.12.2026: „Heklureitur á ekki að festast í drafts, heldur telja sjálfkrafa þann mánuðinn".
// Orsökin: lifandi talan frá 26.11. gilti aðeins um líðandi mánuð, svo við mánaðamótin féll nóvember aftur í eintakið sem
// hafði verið vistað um miðjan mánuð.
//
// Notað af _gata-drog.js (sjálfvirka starfið) og gata-uppgjor.js ?drog=1 (Efnislisti · göt) — EIN regla á báðum stöðum.

const VSK_PCT = 24;
const num = (v) => Number(v) || 0;
const lykill = (m) => `${num(m.size_min_mm)}-${num(m.size_max_mm)}`;

// Magn einnar stærðar. q = vistað magn, a0/a1 = kláruð göt í Ajour við vistun / núna, o0/o1 = ókláruð við vistun / núna.
function magn(q, a0, a1, o0, o1) {
  if (a0 == null) return Math.max(q, a1);        // eldri lína án Ajour-viðmiðs
  const d = q - a0;                              // handvirk leiðrétting þegar vistað var
  if (d <= 0) return Math.max(0, a1 + d);        // óhreyfð lína fylgir Ajour; frádráttur helst
  // Bætt við í höndunum (oftast seinkomin göt fyrri mánaðar): leggst ofan á talninguna. Hafi ókláruðum götum sömu stærðar
  // fækkað telst viðbótin hafa verið þau, svo gat sem var bætt við áður en það merktist klárað tvírukkist ekki.
  return a1 + Math.max(0, d - Math.max(0, num(o0) - num(o1)));
}

// Flutt göt: kláruð í ÖÐRUM mánuði og bætt á þessi drög (reiturinn `flutt` á gatalínunni). Þau eru aldrei ókláruð göt
// þessa mánaðar, svo þau gleypast ekki þótt ókláruðum fækki. Aldrei fleiri en handvirka viðbótin sjálf.
const fluttI = (m) => ((!m || m.ajour == null) ? 0 : Math.max(0, Math.min(num(m.flutt), num(m.qty) - num(m.ajour))));

// Sama formúla og calc() í Efnislista · göt (index.html, openHeklureitur).
function summa(linur, stadf) {
  const net = linur.reduce((a, m) => a + num(m.total), 0) + stadf;
  const vsk = Math.round(net * VSK_PCT / 100);
  return { net, vsk, total: net + vsk, got: linur.reduce((a, m) => a + num(m.qty), 0) };
}

const gatLinur = (d) => ((d && Array.isArray(d.materials_jsonb)) ? d.materials_jsonb : []).filter((m) => m && m.gat);

// Ástæða þess að drögin eru EKKI talin upp (null = þau fylgja Ajour).
function frosid(d, meta) {
  if (!d) return 'engin drög';
  if (!['draft', 'overdue'].includes(String(d.status || ''))) return 'staða: ' + d.status;
  if (d.payday_invoice_id != null) return 'reikningur í Payday';
  if (d.merged_into || (Array.isArray(d.merged_from) && d.merged_from.length)) return 'samreiknað';
  if (meta && (meta.confirmed || (meta.wf_state && meta.wf_state.confirmed))) return 'staðfest';
  if (meta && meta.done) return 'krafa send';
  if (meta && meta.sent) return 'sent í bókun';
  if (meta && meta.hidden) return 'falið í Kröfu yfirliti';
  if (/🔒/.test(String(d.notes || ''))) return '🔒 í athugasemd';
  const mats = Array.isArray(d.materials_jsonb) ? d.materials_jsonb : [];
  if (mats.some((m) => !(m && m.gat)) || ['hours_dagvinna', 'hours_eftirvinna', 'akstur_km', 'akstur_ferdir', 'akstur_gjald', 'smahlutagjald', 'discount_pct'].some((k) => num(d[k]))) return 'drögin bera aðra liði en göt';
  if (num(d.fixed_total) > 0 && Math.abs(num(d.fixed_total) - summa(mats, num(d.stadfesting)).total) > 1) return 'fast verð sett í höndunum';
  return null;
}

// Tómt svar frá Ajour má aldrei núlla drög sem voru talin úr Ajour.
function tomtSvar(d, uppgjor) {
  const adur = gatLinur(d).reduce((a, m) => a + num(m.ajour), 0);
  return adur > 0 && !((uppgjor && uppgjor.holes) || []).length;
}

// Drög (eða null) + svar gata-uppgjor (holes, all_rates) → línur og samtölur eins og þær eiga að standa núna.
function sameina(d, uppgjor) {
  const verd = new Map(((uppgjor && uppgjor.all_rates) || []).map((r) => [lykill(r), r]));
  const ajour = new Map(((uppgjor && uppgjor.holes) || []).map((h) => [lykill(h), num(h.stakar)]));
  const vistad = new Map(gatLinur(d).map((m) => [lykill(m), m]));
  const opin = (uppgjor && uppgjor.opnar_staerdir) || {};
  const lyklar = [...new Set([...vistad.keys(), ...ajour.keys()])].sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  const linur = [];
  for (const k of lyklar) {
    const r = verd.get(k), m = vistad.get(k), a1 = ajour.get(k) || 0;
    if (!r) { if (m) linur.push(m); continue; }  // stærð sem er horfin úr verðskránni: vistaða línan stendur
    const o1 = num(opin[k]);
    const f = fluttI(m);
    const q = m ? magn(num(m.qty) - f, m.ajour == null ? null : num(m.ajour), a1, m.opin, o1) + f : a1;
    if (!(q > 0) && !(a1 > 0)) continue;         // qty 0 með Ajour > 0 lifir: það er handvirk útilokun
    linur.push({ gat: true, label: r.label, size_label: r.size_label, size_min_mm: num(r.size_min_mm), size_max_mm: num(r.size_max_mm),
      price: num(r.rate_an_vsk), qty: q, total: Math.round(q * num(r.rate_an_vsk)), ajour: a1, opin: o1, ...(f > 0 ? { flutt: f } : {}) });
  }
  const stadf = num(d && d.stadfesting);
  return { linur, stadf, ...summa(linur, stadf) };
}

const mynd = (linur) => linur.map((m) => `${lykill(m)}:${num(m.qty)}:${m.ajour == null ? '' : num(m.ajour)}:${num(m.opin)}:${num(m.flutt)}:${num(m.price)}`).sort().join('|');
const breytt = (d, s) => mynd(gatLinur(d)) !== mynd(s.linur) || num(d.total_m_vsk) !== s.total;

module.exports = { VSK_PCT, magn, summa, gatLinur, frosid, tomtSvar, sameina, breytt };
