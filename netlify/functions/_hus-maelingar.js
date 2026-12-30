// _hus-maelingar.js — hrein föll fyrir rýmismælingar húsa (tafla hus_maelingar).
// Hver hæð ber rýmisraðir, mögulega geymda „SAMTALS“-röð og „SKRAD“-röð (skráð stærð hjá HMS, flokkur skrad_ytra).
'use strict';

const FLOKKAR = ['nytanlegt', 'skrad_ytra', 'aaetlad'];
const HAED_ROD = ['kjallari', '1_haed', '2_haed', '3_haed', '4_haed', '5_haed', 'ris', 'bilskur'];
const erSamtals = (r) => r.flokkur !== 'skrad_ytra' && String(r.rymi || '').trim().toUpperCase() === 'SAMTALS';
const erSkrad = (r) => r.flokkur === 'skrad_ytra';
const erRymi = (r) => !erSamtals(r) && !erSkrad(r);
const summa = (radir) => Math.round(radir.reduce((s, r) => s + (+r.m2 || 0), 0) * 100) / 100;
const rodun = (h) => { const i = HAED_ROD.indexOf(h); return i < 0 ? HAED_ROD.length : i; };

/* Mælt = summa rýmanna; meðan engin rýmisröð ber fermetra gildir geymda SAMTALS-röðin (t.d. áætlaður bílskúr).
 * Vanskráð = mælt nýtanlegt flatarmál (innanmál) er stærra en skráð ytra mál: þá getur skráningin ekki staðist. */
function haed(nafn, radir) {
  const rymi = radir.filter(erRymi), skrad = radir.filter(erSkrad), samt = radir.filter(erSamtals);
  const urSamtals = samt.length > 0 && !(summa(rymi) > 0);
  const maelt = urSamtals ? summa(samt) : rymi.length ? summa(rymi) : null;
  const grunnur = urSamtals ? samt : rymi;
  const sk = skrad.length ? summa(skrad) : null;
  const hlutfall = maelt != null && sk ? Math.round((maelt / sk) * 1000) / 10 : null;
  return { haed: nafn, rymi, skrad, samtals_rod: samt, ur_samtals: urSamtals, maelt, aaetlad: !grunnur.some((r) => r.flokkur === 'nytanlegt') && grunnur.some((r) => r.flokkur === 'aaetlad'),
    skrad_m2: sk, hlutfall, vanskrad: maelt != null && sk != null && maelt > sk };
}

/* Allar raðir → hús (flokkuð eftir heimilisfangi) með hæðum og samtölum. */
function husin(radir) {
  const m = new Map();
  for (const r of radir || []) {
    const h = m.get(r.heimilisfang) || { heimilisfang: r.heimilisfang, landnr: r.landnr || null, radir: [] };
    if (!h.landnr && r.landnr) h.landnr = r.landnr;
    h.radir.push(r); m.set(r.heimilisfang, h);
  }
  return [...m.values()].sort((a, b) => a.heimilisfang.localeCompare(b.heimilisfang, 'is')).map((h) => {
    const nofn = [...new Set(h.radir.map((r) => r.haed))].sort((a, b) => rodun(a) - rodun(b) || a.localeCompare(b, 'is'));
    const haedir = nofn.map((n) => haed(n, h.radir.filter((r) => r.haed === n)));
    const maelt = summa(haedir.map((x) => ({ m2: x.maelt }))), skrad = summa(haedir.map((x) => ({ m2: x.skrad_m2 })));
    return { heimilisfang: h.heimilisfang, landnr: h.landnr, haedir, maelt, skrad, hlutfall: skrad ? Math.round((maelt / skrad) * 1000) / 10 : null,
      vanskradar: haedir.filter((x) => x.vanskrad).map((x) => x.haed) };
  });
}

/* Innsláttur → reitir. Vistun er ALDREI stöðvuð: tómt nafn verður tómur strengur, ólæsileg tala verður 0. */
function reitir(b) {
  const ut = {};
  if (b.rymi !== undefined) ut.rymi = String(b.rymi == null ? '' : b.rymi).slice(0, 200);
  if (b.m2 !== undefined) { const n = Number(String(b.m2 == null ? '' : b.m2).replace(/\s/g, '').replace(',', '.')); ut.m2 = Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; }
  if (b.flokkur !== undefined) ut.flokkur = FLOKKAR.includes(b.flokkur) ? b.flokkur : 'nytanlegt';
  if (b.athugasemd !== undefined) ut.athugasemd = b.athugasemd == null ? null : String(b.athugasemd).slice(0, 1000);
  return ut;
}

module.exports = { FLOKKAR, husin, haed, reitir, erRymi, erSamtals, erSkrad, summa };
