/* tima-flokkar.js — EIN skilgreining á flokkum Tímaveru-tíma (13.12.2026, plans/002).
   Áður voru þrjár ólíkar reglur (Master í verkkaupar.js, Tímagreining, _vk-nytt.js) og „tímavinna" var ekki sama talan á tveimur síðum.
   Lesendur: js/timagreining.js (window.BhTimaFlokkar), netlify/functions/verkkaupar.js og timavera.js (require('../../js/tima-flokkar.js')).
   UMD eins og js/gr-materials.js. Nýtt fast verk = ein lína í REGLUR, ekkert annað. Hækka ?v= í index.html við breytingu.

   Flokkar (fyrsta regla sem passar ræður):
     veikindi      — veikindi starfsmanns eða barns
     slokkvitaeki  — vinna fyrir systurfélagið Slökkvitæki ehf
     yfirbygging   — almennt, heimavinna, fundir, verkstæði
     fastur        — einingaverk / föst verð (Landspítali, Heklureitur, Dalvegur) — rukkuð eftir magni, ekki tímum
     timavinna     — verkstaður í verðskrá eða korti (pricing_guide / customer_worksite_map)
     utan_verdskrar — annað verk: verk viðskiptavinar sem vantar í verðskrá. Agnar 13.12.2026: „yfirleitt sami tímataxtinn
                      allstaðar" — telst tímavinna á sjálfgefnum taxta (SJALFGEFINN_TAXTI) þar til hann skráir verkið. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BhTimaFlokkar = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const REGLUR = [
    ['veikindi', /veikind|sick/i],
    ['slokkvitaeki', /sl[öo]kkvit[æa]e?ki ehf/i],
    ['yfirbygging', /almennt|work at home|kaffi|fundir|brunahólf verkstæði/i],
    ['fastur', /landss?p[ií]tal|heklu\s*reit|dalvegur/i],
  ];
  const HEITI = {
    timavinna: 'Tímavinna',
    utan_verdskrar: 'Tímavinna utan verðskrár',
    fastur: 'Föst verk',
    veikindi: 'Veikindi',
    yfirbygging: 'Yfirbygging',
    slokkvitaeki: 'Fyrir Slökkvitæki ehf',
  };
  const ROD = ['timavinna', 'utan_verdskrar', 'fastur', 'veikindi', 'yfirbygging', 'slokkvitaeki'];
  const REIKNINGSHAEFT = ['timavinna', 'utan_verdskrar', 'fastur'];
  const TIMAVINNA = ['timavinna', 'utan_verdskrar'];   // rukkað eftir tímum
  const SJALFGEFINN_TAXTI = 9951;                       // kr/klst án vsk, sami og verkkaupar.js notaði áður sem varaleið

  const hefur = (known, v) => !!known && (typeof known.has === 'function' ? known.has(v) : Array.isArray(known) && known.indexOf(v) >= 0);

  /** verk: verkheiti úr Tímaveru. opts: { known: Set|Array (verkstaðir í verðskrá/korti, eftir alias), aliasMap: {alias: heiti} } */
  function flokka(verk, opts) {
    const o = opts || {};
    const t = String(verk == null ? '' : verk).trim();
    const c = (o.aliasMap && o.aliasMap[t]) || t;
    for (const [k, re] of REGLUR) if (re.test(t) || re.test(c)) return k;
    if (t && (hefur(o.known, c) || hefur(o.known, t))) return 'timavinna';
    return 'utan_verdskrar';
  }
  /** Eldri þrískipting Master-yfirlitsins (timavinna | fastur | innra) — varðveitt svo eldri lesendur brotni ekki. */
  function eldriTegund(flokkur) {
    if (TIMAVINNA.indexOf(flokkur) >= 0) return 'timavinna';
    if (flokkur === 'fastur' || flokkur === 'veikindi') return 'fastur';
    return 'innra';
  }

  const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
  const tomir = () => { const o = {}; for (const k of ROD) o[k] = 0; return o; };
  const namunda = (o) => { const u = {}; for (const k of Object.keys(o)) u[k] = r1(o[k]); return u; };
  const reikn = (fl) => REIKNINGSHAEFT.reduce((a, k) => a + (fl[k] || 0), 0);

  /** Hreint: rows [{ date:'ÁÁÁÁ-MM-DD', employee, verk, hours }] → heild, per starfsmann, per mánuð, verk utan verðskrár. */
  function samantekt(rows, opts) {
    const H = tomir(); let alls = 0;
    const S = new Map(), M = new Map(), U = new Map();
    for (const r of rows || []) {
      const h = Number(r.hours) || 0; if (!(h > 0)) continue;
      const f = r.flokkur || flokka(r.verk, opts);
      alls += h; H[f] += h;
      const nafn = r.employee || '—';
      const s = S.get(nafn) || { nafn, klst: 0, flokkar: tomir(), dagar: new Set(), veik: new Set() };
      s.klst += h; s.flokkar[f] += h; if (r.date) { s.dagar.add(r.date); if (f === 'veikindi') s.veik.add(r.date); }
      S.set(nafn, s);
      const m = String(r.date || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) { const x = M.get(m) || { manudur: m, klst: 0, flokkar: tomir() }; x.klst += h; x.flokkar[f] += h; M.set(m, x); }
      if (f === 'utan_verdskrar') { const v = String(r.verk || '(ekkert verk)'); const u = U.get(v) || { verk: v, klst: 0, manudir: new Set() }; u.klst += h; if (m) u.manudir.add(m); U.set(v, u); }
    }
    const rh = reikn(H);
    return {
      heild: { klst: r1(alls), reikningshaeft_klst: r1(rh), reikningshaeft_pct: pct(rh, alls), flokkar: namunda(H) },
      starfsmenn: [...S.values()].map((s) => ({
        nafn: s.nafn, klst: r1(s.klst), dagar: s.dagar.size, flokkar: namunda(s.flokkar),
        reikningshaeft_pct: pct(reikn(s.flokkar), s.klst), veikindadagar: s.veik.size,
      })).sort((a, b) => b.klst - a.klst),
      manudir: [...M.values()].map((x) => ({ manudur: x.manudur, klst: r1(x.klst), flokkar: namunda(x.flokkar), reikningshaeft_pct: pct(reikn(x.flokkar), x.klst) }))
        .sort((a, b) => a.manudur.localeCompare(b.manudur)),
      utan_verdskrar: [...U.values()].map((u) => ({ verk: u.verk, klst: r1(u.klst), manudir: [...u.manudir].sort() })).sort((a, b) => b.klst - a.klst),
    };
  }

  return { REGLUR, HEITI, ROD, REIKNINGSHAEFT, TIMAVINNA, SJALFGEFINN_TAXTI, flokka, eldriTegund, samantekt };
});
