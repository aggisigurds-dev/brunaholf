/* manudir.js — mánuður n mánuðum fyrr, sem 'ÁÁÁÁ-MM'. EIN heimild fyrir hubbinn og Netlify-föllin (UMD eins og gr-materials.js).
   24.12.2026: hver staður reiknaði þetta sjálfur með setMonth() á daginn í dag. Þann 31. hleypur dagsetningin þá yfir í næsta
   mánuð (31.12. mínus 3 = „31.09." = 1. október). Hér er aðeins reiknað með ár og mánuð, svo dagurinn skiptir engu.
     Manudir.fyrir(3)                → mánuðurinn fyrir þremur mánuðum
     Manudir.fyrir(1, '2026-07-31')  → '2026-06'   (null sé dagsetningin ógild) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Manudir = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function fyrir(n, dags) {
    var d = dags == null ? new Date() : new Date(dags);
    if (isNaN(d)) return null;
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1)).toISOString().slice(0, 7);
  }
  return { fyrir: fyrir };
});
