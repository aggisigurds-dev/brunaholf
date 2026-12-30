/* taxtar.js — EIN regla um tímataxta verks þegar drög eða skráning eru forfyllt (28.12.2026, Agnar: „geturðu sett verðið
   10.951 án vsk sem default verðið á ný verk. x 50% fyrir yfirvinnu"). Lesendur: hubbið (window.BhTaxtar) og Netlify-föllin
   drog-timar, reikningspunktar og verkkaupar (require). UMD eins og js/vidbot-regla.js. Hækka ?v= í index.html við breytingu.

   Röðin: Verðskrá verksins → síðustu drög verksins með taxta → sjálfgefið. Sjálfgefni taxtinn er 10.951 á NÝ verk; verk sem á
   drög eða Tímaveru-tíma frá því fyrir NY_FRA er eldra verk og heldur 9.951. Taxti sem stendur á drögum eða í Verðskrá breytist aldrei hér.
   Mat á liðnum mánuðum (js/tima-flokkar.js, _rekstur.js, fjarmal-yfirlit.js, unbilled-hours.js) er viljandi áfram á 9.951. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BhTaxtar = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DV = 10951, EV = 16426;              // ný verk, kr/klst án vsk; EV = DV + 50% (16.426,5 → 16.426 eins og á verkunum sem Agnar skráði)
  const ELDRI_DV = 9951, ELDRI_EV = 14927;   // eldri verk án skráðs taxta
  const NY_FRA = '2026-12';
  const num = (v) => { const n = Number(v); return n > 0 ? n : 0; };
  const yfirvinna = (dv) => (num(dv) === ELDRI_DV ? ELDRI_EV : Math.floor(num(dv) * 1.5));

  /** pg: röð verksins úr pricing_guide (eða null). drog: raðir verksins úr invoice_drafts (eða []).
   *  manudir: mánuðir ('ÁÁÁÁ-MM') sem verkið á tíma í, ef þeir eru þekktir. Á þjóninum: netlify/functions/_verktaxti.js.
   *  Skilar { dv, ev, ur } þar sem ur = 'verdskra' | 'fyrri_drog' | 'sjalfgefinn'. */
  function fyrir(pg, drog, manudir) {
    const P = pg || {}, D = (drog || []).filter((d) => d && d.status !== 'void');
    const fyrri = D.filter((d) => num(d.rate_dagvinna)).sort((a, b) => String(b.work_month).localeCompare(String(a.work_month)))[0] || null;
    const eldra = !fyrri && (D.some((d) => d.work_month && String(d.work_month) < NY_FRA) || (manudir || []).some((m) => m && String(m) < NY_FRA));
    const dv = num(P.dagvinna_rate) || (fyrri ? num(fyrri.rate_dagvinna) : 0) || (eldra ? ELDRI_DV : DV);
    const ev = num(P.eftirvinna_rate) || (!num(P.dagvinna_rate) && fyrri ? num(fyrri.rate_eftirvinna) : 0) || yfirvinna(dv);
    return { dv, ev, ur: num(P.dagvinna_rate) ? 'verdskra' : fyrri ? 'fyrri_drog' : 'sjalfgefinn' };
  }
  return { DV, EV, ELDRI_DV, ELDRI_EV, NY_FRA, yfirvinna, fyrir };
});
