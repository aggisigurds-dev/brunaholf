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
 *   setja(nafn, gildi)              Promise → true þegar það er komið á þjóninn (null = eyða). Notandinn ýtti á takka: aldrei kallað í vakt.
 *   kort()                          Promise → { <nafn>: gildi } öll gildi (sameiginlegt)
 *   hrar(ferskt)                    Promise → óunnin röð { <nafn>: { ts, t|v } } líka eyðingar (t = null); ferskt=true sækir aftur
 *   hladaTilLs(nafn, lsLykill, ms)  Promise (leysist alltaf, hám. `ms`): ef þjónninn á gildi sem er annað en localStorage[lsLykill] er því skipt
 *                                   út — síðan les svo skyndiminnið eins og áður. Ekkert á þjóninum → ekkert breytist (staðbundið gildi
 *                                   flyst EKKI sjálfkrafa upp; það gerist aðeins þegar notandinn vistar).
 *
 * Nýjasta tímastimpil ræður per nafn (ts). Innfellt í Slökkvitæki-appinu (iframe) fylgir kakan ekki; þá sendir síðan starfsmannatákn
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

  function skopa(lykill, haus) {
    var cache = null, p = null;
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
    function setja(nafn, g) {
      var ts = Date.now();
      var body = lykill === 'bh_notandi'
        ? { key: lykill, nafn: nafn, v: g == null ? null : g, ts: ts }
        : { key: lykill, patch: { ui: (function () { var u = {}; u[nafn] = { ts: ts, t: g == null ? null : g }; return u; })() } };
      return kalla(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: JSON.stringify(body).length < 30000 })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) {
          if (cache) { if (j && j.eldra) cache[nafn] = j.gildandi; else cache[nafn] = lykill === 'bh_notandi' ? { v: g, ts: ts } : { t: g, ts: ts }; }
          return true;
        }).catch(function () { return false; });
    }
    function hladaTilLs(nafn, lsLykill, ms) {
      var klar = lesa(nafn).then(function (g) {
        if (typeof g !== 'string' || !g) return;
        if (lesaLs(lsLykill) !== g) skrifaLs(lsLykill, g);
      }).catch(function () {});
      var bid = new Promise(function (r) { setTimeout(r, ms || 1500); });
      return Promise.race([klar, bid]);
    }
    return { lesa: lesa, setja: setja, kort: kort, hladaTilLs: hladaTilLs, hrar: saekja };
  }

  window.BhVistun = { notandi: skopa('bh_notandi'), sameiginlegt: skopa('bh_sameiginlegt') };
})();
