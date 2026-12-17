/* js/vistun-taekja.js — litlar stillingar sem notandi VISTAR fylgja honum milli tækja (17.12.2026, Verkefnalisti 840ed3ce; regla 15.10.2026).
 *
 * Raunpróf í tveimur vöfrum sýndi að sjálfgefin undirskrift, PDF-sniðmát seljenda og logo reiknings lifðu aðeins í localStorage einnar
 * tölvu: vistað í einu tæki, ekki til í hinu. Þessi skrifta gefur þeim stað á þjóninum án þess að breyta því hvernig síðurnar lesa þau
 * (localStorage er áfram skyndiminnið sem þær lesa samstundis; þjónninn er sannleikurinn og skyndiminnið er uppfært úr honum).
 *
 *   BhVistun.notandi    stillingar EINS notanda (aðeins hann sér þær): { lesa, setja, hladaTilLs }  — app-state 'bh_notandi'
 *   BhVistun.sameiginlegt  gögn sem ALLIR nota:                        { lesa, setja, kort, hladaTilLs } — app-state 'bh_sameiginlegt'
 *
 *   lesa(nafn)                      Promise → gildið, eða null (sótt einu sinni á síðu; null líka ef þjónninn næst ekki)
 *   setja(nafn, gildi[, ekkiMerkja]) Promise → true AÐEINS þegar þjónninn tók við (null = eyða). false líka ef hann á nýrra gildi (svar `eldra`).
 *                                   Notandinn ýtti á takka: aldrei kallað í vakt. Breytingin er merkt óvistuð í localStorage þar til þjónninn tók við.
 *   setjaNanar(nafn, gildi[, ekkiMerkja]) Promise → { ok, astaeda } — astaeda: 'eldra' | 'innskraning' | 'stort' | 'hafnad' | 'net' (til að segja notandanum af hverju)
 *   kort()                          Promise → { <nafn>: gildi } öll gildi (sameiginlegt)
 *   hrar(ferskt)                    Promise → óunnin röð { <nafn>: { ts, t|v } } líka eyðingar (t = null); ferskt=true sækir aftur
 *   hladaTilLs(nafn, lsLykill, ms)  Promise (leysist alltaf, hám. `ms`): ef þjónninn á gildi sem er annað en localStorage[lsLykill] er því skipt
 *                                   út — síðan les svo skyndiminnið eins og áður. Ekkert á þjóninum → ekkert breytist (staðbundið gildi
 *                                   flyst EKKI sjálfkrafa upp; það gerist aðeins þegar notandinn vistar). EN: bíði óvistuð breyting á nafninu
 *                                   er localStorage ALDREI yfirskrifað — hún er send upp (með bakslagi) og þjónninn ræður ekki fyrr en hún er komin.
 *
 *   ohreint()                       { <nafn>: { ts, f?, n? } } — breytingar sem hafa ekki komist á þjóninn (sjá „Óvistaðar breytingar" neðar)
 *   flutta(nafn, lesaGildi)         Promise → 'ekkert' | 'bid' | 'ok' | 'eldra' | 'villa' — sendir óvistaða breytingu (með bakslagi)
 *   varid(nafn, tsThjonn)           true ef staðbundna gildið á að standa (óvistuð breyting, eða vistað hér eftir að svarið var tekið saman)
 *
 * Nýjasta tímastimpil ræður per nafn (ts). Þjónninn klemmir ts við sína klukku og hafnar eldri breytingu (`eldra`). Innfellt í Slökkvitæki-appinu (iframe) fylgir kakan ekki; þá sendir síðan starfsmannatákn
 * notandans (js/sb-starfstok.js), eins og drög (js/drog.js). Án innskráðs notanda eða næsta þjóns virkar síðan eins og áður, í þessu tæki.
 */
(function () {
  'use strict';
  if (window.BhVistun) return;
  var API = '/api/app-state';
  var innfellt = true;
  try { innfellt = window.self !== window.top; } catch (_) {}

  function kalla(slod, o) {
    if (!innfellt || typeof window.__sbToki !== 'function') return fetch(slod, o);
    return Promise.resolve(window.__sbToki()).catch(function () { return null; }).then(function (t) {
      if (t) o.headers = Object.assign({}, o.headers, { 'x-hub-sb': t });
      return fetch(slod, o);
    });
  }
  var lesaLs = function (k) { try { return localStorage.getItem(k); } catch (_) { return null; } };
  var skrifaLs = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) {} };

  // ── Óvistaðar breytingar (óháð rýni 17.12.2026) ─────────────────────────────────────────────────────────────────────────────
  // Misheppnuð vistun má ALDREI glatast við endurhleðslu. Áður var localStorage yfirskrifað með gildi þjónsins hvenær sem þau voru ólík, svo
  // breyting sem komst ekki upp hvarf við næstu opnun. Nú er hver vistun merkt í localStorage ('bh_vistun_ohreint:<lykill>' = { <nafn>: { ts, f?, n?
  // } }) ÁÐUR en hún fer af stað og merkið er aðeins fjarlægt þegar þjónninn tók við henni (eða á nýrra gildi: þá er breytingin úrelt):
  //   · á meðan merkið stendur er staðbundna gildið sannleikurinn — hladaTilLs/hladaSnidmat skrifa aldrei yfir það;
  //   · merkt breyting er send aftur með SÖMU ts (breytingartímanum, ekki endursendingartímanum — eldri breyting yfirskrifar aldrei nýrra) en með
  //     veldisbakslagi (f = fjöldi mistaka, n = ekki reynt fyrr en þá): 1 mín, 2 mín, 4 mín … 6 klst; 400/413 (sama gildi verður aldrei samþykkt) → 30 dagar.
  //     Þannig er ekki endurtekið POST á hverri síðuhleðslu þegar þjónninn hafnar sífellt; ný vistun notandans byrjar alltaf á núlli.
  var BAKSLAG_UPPHAF = 60000, BAKSLAG_HAMARK = 6 * 3600000, BAKSLAG_VARANLEGT = 30 * 86400000;

  function skopa(lykill) {
    var cache = null, p = null;
    var MERKI = 'bh_vistun_ohreint:' + lykill;
    var minni = {}, lsBilad = false;     // minni þessarar síðu: varnar ef localStorage er fullt/ólæsilegt
    var sidastSett = {};                 // nafn → ts síðustu vistunar Á ÞESSARI SÍÐU (ver gegn svari sem var tekið saman áður en hún fór af stað)
    function merkiLesa() {
      if (lsBilad) return JSON.parse(JSON.stringify(minni));
      try { var o = JSON.parse(lesaLs(MERKI) || 'null'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (_) { return {}; }
    }
    function merkiSkrifa(o) {
      minni = JSON.parse(JSON.stringify(o));
      try {
        if (Object.keys(o).length) localStorage.setItem(MERKI, JSON.stringify(o)); else localStorage.removeItem(MERKI);
        lsBilad = false;
      } catch (_) { lsBilad = true; }
    }
    function merkja(nafn, ts) { var o = merkiLesa(); o[nafn] = { ts: ts }; sidastSett[nafn] = ts; merkiSkrifa(o); }
    function merkiHreinsa(nafn, ts) { var o = merkiLesa(); if (o[nafn] && o[nafn].ts === ts) { delete o[nafn]; merkiSkrifa(o); } }
    function merkiVilla(nafn, ts, varanleg) {
      var o = merkiLesa(), m = o[nafn];
      if (!m || m.ts !== ts) return;    // ný vistun hefur tekið við merkinu
      m.f = (m.f || 0) + 1;
      m.n = Date.now() + (varanleg ? BAKSLAG_VARANLEGT : Math.min(BAKSLAG_UPPHAF * Math.pow(2, m.f - 1), BAKSLAG_HAMARK));
      merkiSkrifa(o);
    }
    // Á staðbundna gildið að standa? já ef breyting bíður þess að komast upp, eða ef hún var vistuð hér eftir að svar þjónsins (með ts) var tekið saman.
    function varid(nafn, tsThjonn) {
      if (merkiLesa()[nafn]) return true;
      return sidastSett[nafn] !== undefined && sidastSett[nafn] > (Number(tsThjonn) || 0);
    }

    function saekja(ferskt) {
      if (ferskt) { cache = null; p = null; }
      if (cache) return Promise.resolve(cache);
      if (p) return p;
      p = kalla(API + '?key=' + lykill, { cache: 'no-store' }).then(function (r) {
        if (r.status === 404) return { value: { ui: {} } };      // röðin er ekki til enn: ekkert vistað
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (j) { cache = (j && j.value && j.value.ui) || {}; return cache; })
        .catch(function () { p = null; return null; });         // næst ekki: ekki staðreynd að ekkert sé vistað — null, ekki {}
      return p;
    }
    function gildi(e) { return e && e.t !== undefined ? e.t : (e && e.v !== undefined ? e.v : null); }
    function lesa(nafn) { return saekja().then(function (ui) { if (!ui) return null; var g = gildi(ui[nafn]); return g === undefined ? null : g; }); }
    function kort() { return saekja().then(function (ui) { if (!ui) return null; var o = {}; Object.keys(ui).forEach(function (k) { var g = gildi(ui[k]); if (g != null) o[k] = g; }); return o; }); }

    // Ein send: → { st: 'ok' | 'eldra' | 'villa', astaeda, varanleg }. Hreyfir ekki merkið (það gera setjaNanar/flutta).
    function senda(nafn, g, ts) {
      var body = lykill === 'bh_notandi'
        ? { key: lykill, nafn: nafn, v: g == null ? null : g, ts: ts }
        : { key: lykill, patch: { ui: (function () { var u = {}; u[nafn] = { ts: ts, t: g == null ? null : g }; return u; })() } };
      return kalla(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: JSON.stringify(body).length < 30000 })
        .then(function (r) {
          if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
          return r.json();
        })
        .then(function (j) {
          // Þjónninn á nýrra gildi (eldra tæki / klukka á eftir): vistunin var EKKI tekin — það er mistök, ekki árangur.
          var eldra = !!(j && j.eldra && (j.eldra === true || (j.eldra.indexOf && j.eldra.indexOf(nafn) >= 0)));
          if (eldra) {
            var gild = lykill === 'bh_notandi' ? j.gildandi : (j.gildandi && j.gildandi[nafn]);
            if (cache && gild) cache[nafn] = gild;
            return { st: 'eldra', astaeda: 'eldra' };
          }
          if (cache) cache[nafn] = lykill === 'bh_notandi' ? { v: g, ts: ts } : { t: g, ts: ts };
          return { st: 'ok' };
        })
        .catch(function (e) {
          var s = e && e.status;
          return { st: 'villa', astaeda: s === 401 || s === 403 ? 'innskraning' : s === 413 ? 'stort' : s === 400 ? 'hafnad' : 'net', varanleg: s === 400 || s === 413 };
        });
    }
    // setjaNanar → { ok, astaeda } (astaeda: 'eldra' | 'innskraning' | 'stort' | 'hafnad' | 'net'); setja → true aðeins ef þjónninn tók við.
    // ekkiMerkja = true: kallandinn gat ekki skrifað gildið í localStorage (fullt) — þá er ekkert staðbundið til að verja og flutta myndi senda GAMLA gildið.
    function setjaNanar(nafn, g, ekkiMerkja) {
      var ts = Date.now();
      if (!ekkiMerkja) merkja(nafn, ts);   // merkt ÁÐUR en nokkuð fer af stað: næsta hleðsla sér óvistaða breytingu þótt síðan lokist núna
      return senda(nafn, g, ts).then(function (r) {
        if (ekkiMerkja) return { ok: r.st === 'ok', astaeda: r.astaeda || null };
        if (r.st === 'ok') merkiHreinsa(nafn, ts);
        else if (r.st === 'villa') merkiVilla(nafn, ts, r.varanleg);
        // 'eldra': merkið stendur; næsta samstilling sendir hana með sömu ts, fær 'eldra' aftur og tekur þá gildi þjónsins (breytingin er úrelt)
        return { ok: r.st === 'ok', astaeda: r.astaeda || null };
      });
    }
    function setja(nafn, g, ekkiMerkja) { return setjaNanar(nafn, g, ekkiMerkja).then(function (r) { return r.ok; }); }
    // Sendir óvistaða breytingu (ef einhver er og bakslagið leyfir): lesaGildi() skilar staðbundna gildinu (null/undefined = eytt).
    // → 'ekkert' (ekkert merki) | 'bid' (bakslag) | 'ok' | 'eldra' (þjónninn á nýrra: merkið fjarlægt, þjónninn ræður) | 'villa'
    function flutta(nafn, lesaGildi) {
      var m = merkiLesa()[nafn];
      if (!m) return Promise.resolve('ekkert');
      if (m.n && Date.now() < m.n) return Promise.resolve('bid');
      var g = lesaGildi(); if (g === undefined) g = null;
      return senda(nafn, g, m.ts).then(function (r) {
        if (r.st === 'ok') { merkiHreinsa(nafn, m.ts); return 'ok'; }
        if (r.st === 'eldra') { merkiHreinsa(nafn, m.ts); return 'eldra'; }
        merkiVilla(nafn, m.ts, r.varanleg); return 'villa';
      });
    }
    function hladaTilLs(nafn, lsLykill, ms) {
      var klar = Promise.resolve().then(function () {
        if (!merkiLesa()[nafn]) return true;
        // Óvistuð/misheppnuð staðbundin breyting ræður: reynd upp (með bakslagi) og aldrei yfirskrifuð af þjóninum.
        return flutta(nafn, function () { return lesaLs(lsLykill); }).then(function (r) { return r === 'eldra'; });
      }).then(function (taka) {
        if (!taka) return;
        return saekja().then(function (ui) {
          if (!ui) return;
          var e = ui[nafn], g = gildi(e);
          if (typeof g !== 'string' || !g) return;
          if (varid(nafn, e && e.ts)) return;       // breyting hér (óvistuð eða vistuð eftir að svarið var tekið saman) stendur
          if (lesaLs(lsLykill) !== g) skrifaLs(lsLykill, g);
        });
      }).catch(function () {});
      var bid = new Promise(function (r) { setTimeout(r, ms || 1500); });
      return Promise.race([klar, bid]);
    }
    return { lesa: lesa, setja: setja, setjaNanar: setjaNanar, kort: kort, hladaTilLs: hladaTilLs, hrar: saekja,
      ohreint: merkiLesa, flutta: flutta, varid: varid };
  }

  window.BhVistun = { notandi: skopa('bh_notandi'), sameiginlegt: skopa('bh_sameiginlegt') };
})();
