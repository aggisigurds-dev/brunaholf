'use strict';
// _leidinni.cjs — EIN regla um „Á leiðinni inn“ (verk ea2565bb, 25.12.2026).
//
// SAMA SKRÁ, staf fyrir staf, í tveimur repóum: slokkvitaeki (yfirsyn.cjs → Þjónustuborðið) og brunaholf (fjarmal-yfirlit.js →
// Fjármála-yfirlit). Áður reiknaði hvort kerfi í sínu lagi og „sama tala“ var mæling, ekki trygging.
// BREYTING: breyttu skránni í BÁÐUM repóum og settu nýja fingrafarið í test/leidinni.test í báðum. Prófið fellur ef eintakið breytist.
//
// Hér er aðeins FLOKKUN OG SAMLAGNING á röðum sem kallandinn las. Ekkert net, enginn grunnur, engin nöfn.
//   Á leiðinni inn (m. vsk) = SL ógreitt + SL ósent + BH ógreitt + BH ósent + BH áunnið + ósótt tæki

const tala = (v) => Number(v) || 0;
// Summa fyrst, námundað einu sinni: eins og Kröfu yfirlitin sýna töluna.
const summa = (l, f) => Math.round((l || []).reduce((a, r) => a + tala(f(r)), 0));
const lag = (s) => String(s || '').trim().toLowerCase();

// SLÖKKVITÆKI — sama regla og Kröfu yfirlit Slökkvitækja (166: CG-S01 ógreitt, CG-S02 ósent).
//   solur: raðir úr solur þar sem greitt_med = reikningur. Greiddar, kreditnótur og kreditfærðar falla út hér.
//   drogIds: payday_id þeirra reikninga sem Payday telur enn drög. Þeir hafa ekki farið til kúnnans og teljast ekki ógreiddir.
//   maSenda: num úr v_krafa_ekki_send_adgerd. Krafa á bið er ekki „ósend“. null = sýnin las ekki og þá telst allt með.
function sl(solur, { drogIds = null, maSenda = null } = {}) {
  const kredit = new Set((solur || []).filter((s) => s.is_credit && s.credit_of != null).map((s) => String(s.credit_of)));
  const opnar = (solur || []).filter((s) => !s.paid_at && !s.is_credit && !kredit.has(String(s.id)));
  const iPayday = opnar.filter((s) => s.dk_invoice_id);
  const erDrag = (s) => !!(drogIds && drogIds.has(String(s.dk_invoice_id)));
  const ekkiSent = opnar.filter((s) => !['void', 'drog', 'draft'].includes(lag(s.status)) && !s.krafa_sent_at && !s.invoiced_at && !s.dk_invoice_id);
  const ma = (s) => !maSenda || maSenda.has(String(s.num));
  return {
    ogreitt: iPayday.filter((s) => !erDrag(s)),
    drog_payday: iPayday.filter(erDrag),
    osent: ekkiSent.filter(ma),
    osent_bid: ekkiSent.filter((s) => !ma(s)),
  };
}

// BRUNAHÓLF — raðir úr /api/krofu-yfirlit-bru. manudur = líðandi mánuður 'YYYY-MM'.
//   Drög líðandi mánaðar eru í „Áunnið“ (CG-03), ekki í „Ósent“. Faldar og kláraðar línur teljast hvergi.
function bh(ky, manudur) {
  const linur = (t) => ((t && t.debtors) || []).reduce((a, d) => a.concat(d.invoices || []), []).filter((i) => !i.hidden && !i.done);
  const drog = linur(ky && ky.tier2);
  const nuna = (i) => !!i.work_month && String(i.work_month) >= manudur;
  return { ogreitt: linur(ky && ky.tier1), drog_fyrri: drog.filter((i) => !nuna(i)), drog_nuna: drog.filter(nuna) };
}

// Tala sem Kröfu yfirlit skráði í cg_entries. Ónýt sé hún úr fyrri mánuði: 1. janúar færast desemberdrögin úr Áunnið í Ósent og
// gamla talan teldi þau aftur (mælt: 4,6 m).
function cg(radir, id, manudur) {
  const r = (radir || []).find((x) => x.id === id);
  if (!r || r.value == null || r.value === '' || !isFinite(+r.value)) return null;
  return { kr: Math.round(+r.value), updated_at: r.updated_at || null, fyrri_manudur: !!(r.updated_at && String(r.updated_at).slice(0, 7) < manudur) };
}

// „Ósent“ hjá Brunahólfi = CG-02 (drög liðinna mánaða + unnin vinna án draga, sem aðeins vafrinn getur reiknað). Vanti töluna, sé hún
// úr fyrri mánuði eða lægri en drögin, eru aðeins drögin talin og `heimild` segir frá því.
function osentBh(drogKr, cg02) {
  if (cg02 && !cg02.fyrri_manudur && cg02.kr >= drogKr) return { kr: cg02.kr, vinna_an_draga_kr: cg02.kr - drogKr, heimild: 'cg02' };
  return { kr: drogKr, vinna_an_draga_kr: null, heimild: !cg02 ? 'drog-vantar' : cg02.fyrri_manudur ? 'drog-fyrri-manudur' : 'drog-eldri-tala' };
}

// Ósótt tæki: verð verkbeiðninnar. Vanti það er tekinn jafn hlutur af sölunni (num án -V-viðskeytis).
const foreldri = (num) => String(num || '').replace(/-V\d+$/, '');
function verkKr(verk, systkini, solurNum) {
  if (tala(verk.verd) > 0) return tala(verk.verd);
  const p = foreldri(verk.num);
  return tala(solurNum && solurNum.get(p)) / ((systkini && systkini[p]) || 1);
}

// Heildin. Liður sem er null er ÓMÆLDUR: hann er nefndur í `vantar`, aldrei talinn sem 0 í þögn.
function samtals(lidir) {
  const L = { sl_ogreitt: null, sl_osent: null, bh_ogreitt: null, bh_osent: null, bh_aunnid: null, osott: null, ...lidir };
  const vantar = Object.keys(L).filter((k) => L[k] == null);
  return { kr: Object.keys(L).reduce((a, k) => a + tala(L[k]), 0), vantar };
}

module.exports = { sl, bh, cg, osentBh, verkKr, foreldri, summa, samtals };
