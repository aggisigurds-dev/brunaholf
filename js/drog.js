/* js/drog.js — óvistuð drög fylgja manni milli tækja (16.12.2026, Verkefnalisti 8d0cbdfa; regla Agnars 15.10.2026).
 *
 * Eyðublöð, brunakerfisskoðun og tilboð geymdu drögin AÐEINS í localStorage, svo það sem byrjað var á í símanum sást
 * ekki í tölvunni. Nú er vafrinn skyndiminni og þjónninn geymir drögin: app_kv 'bh_drog' um /api/app-state, eitt drag
 * per nafn (hub_state_merge sameinar undir röð-læsingu, svo tvö drög skrifast aldrei hvort yfir annað).
 *
 *   BhDrog.snert(lykill)                  notandinn er að skrifa: þetta tæki á nú nýjasta eintakið
 *   BhDrog.breytt(nafn, lykill)           kallað EFTIR að síðan skrifar localStorage[lykill] → sent með stuttri töf
 *   BhDrog.hreinsa(nafn, lykill)          eyðir hér og skilur eftir legstein á þjóni (gamalt eintak lifnar ekki við)
 *   await BhDrog.samstilla(nafn, lykill)  við opnun: true ef nýrra drag af þjóni kom í stað þess sem var hér
 *   BhDrog.stada = (nafn, tokst) => …     valfrjálst: síðan sýnir hvort drögin komust á þjóninn
 *
 * Hvert drag á þjóni: { g: <innihald|null>, ts: <ms> }. Nýrra ts ræður. Það sem víkur hér er geymt í <lykill>_fyrra.
 * Náist þjónninn ekki virkar síðan eins og áður (aðeins í þessu tæki) og reynir aftur við næstu breytingu eða opnun.
 */
(function () {
  'use strict';
  if (window.BhDrog) return;
  var API = '/api/app-state', KEY = 'bh_drog', TOF = 800;
  var bidur = {};   // nafn → { t: teljari, lykill }
  var rod = {};     // nafn → loforð: aðeins ein sending í einu per drag, svo eldra lendi aldrei á eftir nýrra
  var tsl = function (lykill) { return lykill + '__ts'; };
  var lesa = function (k) { try { return localStorage.getItem(k); } catch (_) { return null; } };
  var skrifa = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) {} };
  var ts = function (lykill) { return +lesa(tsl(lykill)) || 0; };
  var api = { stada: null };

  function snert(lykill) { skrifa(tsl(lykill), String(Math.max(Date.now(), ts(lykill) + 1))); }

  function senda(nafn, lykill) {
    var raw = lesa(lykill), g = null;
    if (raw != null) { try { g = JSON.parse(raw); } catch (_) { return Promise.resolve(false); } }
    var ui = {}; ui[nafn] = { g: g, ts: ts(lykill) };
    var body = JSON.stringify({ key: KEY, patch: { ui: ui } });
    var segja = function (ok) { if (typeof api.stada === 'function') { try { api.stada(nafn, ok); } catch (_) {} } return ok; };
    // keepalive lifir af að síðunni sé lokað, en vafrinn leyfir aðeins 64 KB þannig.
    return fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: body, keepalive: body.length < 60000 })
      .then(function (r) { return segja(r.ok); })
      .catch(function () { return segja(false); });
  }

  function iRod(nafn, lykill) {
    rod[nafn] = (rod[nafn] || Promise.resolve()).then(function () { return senda(nafn, lykill); });
    return rod[nafn];
  }

  function breytt(nafn, lykill) {
    snert(lykill);
    if (bidur[nafn]) clearTimeout(bidur[nafn].t);
    bidur[nafn] = { lykill: lykill, t: setTimeout(function () { delete bidur[nafn]; iRod(nafn, lykill); }, TOF) };
  }

  function hreinsa(nafn, lykill) { skrifa(lykill, null); breytt(nafn, lykill); }

  function taema() {
    Object.keys(bidur).forEach(function (n) { var b = bidur[n]; clearTimeout(b.t); delete bidur[n]; senda(n, b.lykill); });
  }

  function samstilla(nafn, lykill) {
    return fetch(API + '?key=' + KEY, { cache: 'no-store' })
      .then(function (r) { if (r.status === 404) return { value: {} }; if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) {
        var e = j && j.value && j.value.ui && j.value.ui[nafn];
        var herna = lesa(lykill), lts = ts(lykill), ets = e ? +e.ts || 0 : 0;
        if (e && ets > lts) {
          var nytt = e.g == null ? null : JSON.stringify(e.g);
          if (herna != null && herna !== nytt) skrifa(lykill + '_fyrra', herna);
          skrifa(lykill, nytt); skrifa(tsl(lykill), String(ets));
          return herna !== nytt;
        }
        // Þetta tæki á nýrra: óvistuð breyting, hreinsun sem náði ekki upp, eða drag frá því fyrir þessa breytingu.
        if (lts > ets || (!e && herna != null)) breytt(nafn, lykill);
        return false;
      })
      .catch(function () { return false; });
  }

  window.addEventListener('pagehide', taema);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') taema(); });

  api.snert = snert; api.breytt = breytt; api.hreinsa = hreinsa; api.samstilla = samstilla; api.taema = taema;
  window.BhDrog = api;
})();
