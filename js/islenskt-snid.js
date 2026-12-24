/* === ÍSLENSKT SNIÐ Á TÖLUM OG DAGSETNINGUM (24.12.2026) ===
 *
 * Af hverju: Chrome, Edge og Chromium (mælt 24.12.2026 á 149 og 159) kunna EKKI íslensku og falla
 * þegjandi í ensku: (23837).toLocaleString('is-IS') gefur "23,837", sem les eins og tæpir 24.
 * Um 80 köll í index.html treysta á íslenska sniðið, svo rótin er löguð hér á einum stað.
 *
 * Hvað: útkoman er MÆLD við hleðslu. Kunni vafrinn íslensku gerir skráin ekkert. Annars taka
 * föllin hér við köllum sem biðja um 'is' eða 'is-IS'. Köll á önnur mál, köll án máls og valkostir
 * sem skráin þekkir ekki (t.d. notation:'compact') fara óbreytt í gegn.
 *   1.234.567,8 · 12,5% · 1.234 kr. · 24.12.2026 · 24. desember 2026 kl. 16:05
 * Reikningurinn sjálfur (námundun, aukastafir, tímabelti) er vafrans: þýska sniðið er eins og það
 * íslenska nema nöfn mánaða og daga, "kr.", bilið á undan % og smáorðið "kl.".
 *
 * Röð: HLEÐST FYRST. js/dags-snid.js leggst ofan á og ræður áfram DD/MM/YYYY á sínum síðum
 * (ákvörðun Agnars 17.09.2026). Merkið __isISVarnagli er sett svo 379-is-IS-varnagli.js í
 * slokkvitaeki dragi sig í hlé verði þessi skrá sett þangað.
 *
 * ATH þegar tala er lesin TIL BAKA úr reit eða texta: punktur er þúsundaskil og komma aukastafir.
 * Próf: test/islenskt-snid.test.js.
 */
(() => {
  'use strict';
  if (window.__islensktSnid) return;
  window.__islensktSnid = true;
  window.__isISVarnagli = true;

  const NF = Intl.NumberFormat, DF = Intl.DateTimeFormat, GRUNNUR = 'de-DE';
  const proba = (f) => { try { return f(); } catch (_) { return ''; } };
  // Fyrsta málið í lista ræður, eins og í vafranum sjálfum.
  const erIslenska = (l) => { const m = Array.isArray(l) ? l[0] : l; return m != null && /^is(-|$)/i.test(String(m)); };
  const setja = (hlutur, nafn, value) => Object.defineProperty(hlutur, nafn, { value, configurable: true, writable: true });
  const saman = (hlutar) => hlutar.map((h) => h.value).join('');
  // Tilbúinn sniðmátari er endurnýttur: sama talan er sniðin þúsund sinnum í einni töflu.
  const geyma = (smida) => { const til = new Map(); return (o) => { const k = o ? JSON.stringify(o) : ''; let f = til.get(k); if (!f) { f = smida(o || {}); if (til.size < 200) til.set(k, f); } return f; }; };
  const vefja = (Raun, islenskur, nafn) => {
    const Nytt = function (mal, o) { return erIslenska(mal) && (islenskur.tharf(o)) ? islenskur.smida(o || {}) : new Raun(mal, o); };
    Nytt.prototype = Raun.prototype;
    Nytt.supportedLocalesOf = Raun.supportedLocalesOf.bind(Raun);
    setja(Nytt, 'name', nafn);
    Intl[nafn] = Nytt;
  };

  // ---------- TÖLUR ----------
  const tolurILagi = proba(() => (1234567.8).toLocaleString('is-IS')) === '1.234.567,8'
    && proba(() => new NF('is-IS', { style: 'percent', maximumFractionDigits: 1 }).format(0.125)).replace(/\s/g, '') === '12,5%';
  const grunnurILagi = proba(() => (1234567.8).toLocaleString(GRUNNUR)) === '1.234.567,8';

  if (!tolurILagi && grunnurILagi) {
    const tharf = (o) => !o || ((!o.notation || o.notation === 'standard') && o.currencyDisplay !== 'name' && o.unitDisplay !== 'long');
    const smida = (o) => {
      const mynt = o.style === 'currency', prosent = o.style === 'percent';
      const f = new NF(GRUNNUR, mynt ? Object.assign({}, o, { currencyDisplay: 'code' }) : o);
      if (mynt || prosent) {
        const hlutar = f.formatToParts.bind(f), kr = mynt && o.currencyDisplay !== 'code';
        const islenskir = (n) => hlutar(n)
          .filter((h) => !(prosent && h.type === 'literal'))
          .map((h) => (kr && h.type === 'currency' && h.value === 'ISK' ? { type: h.type, value: 'kr.' } : h));
        setja(f, 'formatToParts', islenskir);
        setja(f, 'format', (n) => saman(islenskir(n)));
      }
      const val = f.resolvedOptions();
      setja(f, 'resolvedOptions', () => Object.assign({}, val, { locale: 'is-IS' }));
      return f;
    };
    const tilbuinn = geyma(smida);
    [Number, typeof BigInt === 'function' ? BigInt : null].forEach((T) => {
      if (!T) return;
      const raun = T.prototype.toLocaleString;
      setja(T.prototype, 'toLocaleString', function toLocaleString(mal, o) {
        return erIslenska(mal) && tharf(o) ? tilbuinn(o).format(this.valueOf()) : raun.apply(this, arguments);
      });
    });
    vefja(NF, { tharf, smida }, 'NumberFormat');
  }

  // ---------- DAGSETNINGAR ----------
  const jan = new Date(Date.UTC(2026, 0, 15, 12));
  const manudur = (mal) => proba(() => new DF(mal, { month: 'long', timeZone: 'UTC' }).format(jan));
  if (manudur('is-IS') === 'janúar' || manudur(GRUNNUR) !== 'Januar') return;

  const MAN = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  const DAGAR = ['sunnudagur', 'mánudagur', 'þriðjudagur', 'miðvikudagur', 'fimmtudagur', 'föstudagur', 'laugardagur'];
  const EN_DAGAR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const stytta = (heiti, lengd) => (lengd === 'narrow' ? heiti[0].toUpperCase() : lengd === 'short' ? (heiti === 'maí' ? heiti : heiti.slice(0, 3) + '.') : heiti);
  // Aðeins heiti sem eru til á íslensku hér; annað dagatal eða heiti tímabeltis fer óbreytt í gegn.
  const tharfD = (o) => !o || (!o.era && !o.calendar && o.timeZoneName !== 'long' && !o.dayPeriod);

  const smidaD = (o0) => {
    let o = o0;
    // Þýska stutta og miðlungssniðið er "24.12.26" og tölur; það íslenska er "24.12.2026" og "24. des. 2026".
    if ((o.dateStyle === 'medium' || o.dateStyle === 'short') && !/^(long|full)$/.test(o.timeStyle || '')) {
      o = Object.assign({ day: 'numeric', month: o0.dateStyle === 'medium' ? 'short' : 'numeric', year: 'numeric' }, o0,
        o0.timeStyle ? { hour: '2-digit', minute: '2-digit' } : {}, o0.timeStyle === 'medium' ? { second: '2-digit' } : {});
      delete o.dateStyle; delete o.timeStyle;
    }
    const f = new DF(GRUNNUR, o), hlutar = f.formatToParts.bind(f), tz = f.resolvedOptions().timeZone;
    const manNr = new DF('en-US', { month: 'numeric', timeZone: tz }), dagNr = new DF('en-US', { weekday: 'short', timeZone: tz });
    const stillD = o.dateStyle, lm = o.month || stillD, lw = o.weekday || stillD;
    const islenskir = (d) => {
      const x = d === undefined ? new Date() : d;
      const p = hlutar(x);
      const medManudi = p.some((h) => h.type === 'month');
      return p.map((h, i) => {
        let v = h.value;
        if (h.type === 'month' && !/^\d+$/.test(v)) v = stytta(MAN[Number(manNr.format(x)) - 1], lm);
        else if (h.type === 'weekday') v = stytta(DAGAR[EN_DAGAR.indexOf(dagNr.format(x))], lw);
        else if (h.type === 'dayPeriod') v = /^a/i.test(v) ? 'f.h.' : 'e.h.';
        else if (h.type === 'literal') {
          v = v.replace(/^,? um $/, ' kl. ').replace(/\s*Uhr/, '').replace('Sekunde', 'sekúnda').replace('Tag', 'dagur');
          if (!medManudi && i && p[i - 1].type === 'weekday' && p[i + 1] && p[i + 1].type === 'day') v = ' ';
        }
        return { type: h.type, value: v };
      }).filter((h) => h.value !== '');
    };
    setja(f, 'formatToParts', islenskir);
    setja(f, 'format', (d) => saman(islenskir(d)));
    const val = f.resolvedOptions();
    setja(f, 'resolvedOptions', () => Object.assign({}, val, { locale: 'is-IS' }));
    return f;
  };
  const tilbuinnD = geyma(smidaD);

  // Hafi dags-snid.js (eða 148 í slokkvitaeki) hlaðist á undan ræður það áfram dagsetningunum.
  if (!window.__dagsSnidUppsett && !window.__dateFormatUnifyInstalled) {
    const DAGS = { weekday: 1, year: 1, month: 1, day: 1 }, TIMI = { hour: 1, minute: 1, second: 1, fractionalSecondDigits: 1 };
    const hefur = (o, lyklar) => Object.keys(lyklar).some((k) => o[k] !== undefined);
    const D = { year: 'numeric', month: 'numeric', day: 'numeric' }, T = { hour: '2-digit', minute: '2-digit', second: '2-digit' };
    // Sömu sjálfgildi og staðallinn: dagsetning bætist við vanti hana, tími bætist við vanti hann.
    const FOLL = {
      toLocaleDateString: (o) => (hefur(o, DAGS) ? {} : D),
      toLocaleTimeString: (o) => (hefur(o, TIMI) ? {} : T),
      toLocaleString: (o) => (hefur(o, DAGS) || hefur(o, TIMI) ? {} : Object.assign({}, D, T)),
    };
    Object.keys(FOLL).forEach((nafn) => {
      const raun = Date.prototype[nafn];
      setja(Date.prototype, nafn, function (mal, o) {
        if (!erIslenska(mal) || !tharfD(o) || isNaN(this)) return raun.apply(this, arguments);
        const still = o && (o.dateStyle || o.timeStyle);
        // dateStyle í toLocaleTimeString (og öfugt) er villa í staðlinum: vafrinn kastar henni sjálfur.
        if (still && ((nafn === 'toLocaleDateString' && o.timeStyle) || (nafn === 'toLocaleTimeString' && o.dateStyle))) return raun.apply(this, arguments);
        return tilbuinnD(still ? o : Object.assign({}, FOLL[nafn](o || {}), o)).format(this);
      });
    });
  }
  vefja(DF, { tharf: tharfD, smida: smidaD }, 'DateTimeFormat');
})();
