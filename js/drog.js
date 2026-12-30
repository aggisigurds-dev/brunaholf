/* js/drog.js — óvistuð drög fylgja INNSKRÁÐUM NOTANDA milli tækja (16.12.2026, Verkefnalisti 8d0cbdfa; regla 15.10.2026).
 *
 * Eyðublöð, brunakerfisskoðun og tilboð geymdu drögin aðeins í localStorage. Nú geymir þjónninn þau líka: ein röð per
 * notanda (app_kv 'bh_drog:<uid>') um /api/app-state. GLATAÐ DRAG ER EKKI Í BOÐI:
 *   · skrifist annað innihald yfir drag sem tækið hefur ekki séð, geymir þjónninn hitt sem „geymt drag";
 *   · stika neðst sýnir geymd drög með „Opna" og „Henda" — ekkert hverfur nema notandinn hendi því eða hreinsi;
 *   · eldri drög án samstillingarsögu teljast óséð, svo hvorugt tækið vinnur hitt;
 *   · innfelld í Slökkvitæki-appinu fylgir kakan ekki; þá sendir síðan eigið starfsmannatákn notandans (js/sb-starfstok.js);
 *   · án innskráðs notanda eða náist þjónninn ekki virkar síðan eins og áður, í þessu tæki.
 *
 *   BhDrog.snert(lykill)                 notandinn er að skrifa (áður en síðan vistar með töf)
 *   BhDrog.breytt(nafn, lykill)          kallað EFTIR að síðan skrifar localStorage[lykill]
 *   BhDrog.hreinsa(nafn, lykill)         notandinn hreinsar formið
 *   BhDrog.vikja(nafn, lykill, o)        annað er opnað í reitnum (vistað skjal): ókláraða dragið víkur í geymslu, eyðist
 *                                        ekki. o.geyma === false þegar það er þegar vistað í skjalasafni.
 *   await BhDrog.samstilla(nafn, lykill) við opnun → { breytt } (true: teikna þarf aftur úr localStorage)
 *   BhDrog.syna(nafn, lykill, { lysa, opnad })   stikan með geymdum drögum
 *   BhDrog.stada = (nafn, tokst) => …    valfrjálst: síðan sýnir hvort drögin komust á þjóninn
 */
(function () {
  'use strict';
  if (window.BhDrog) return;
  var API = '/api/app-state', KEY = 'bh_drog', TOF = 800;
  var bidur = {}, rod = {}, utg = {}, tomt = {}, skrifar = {}, iLofti = {}, listar = {}, val = {}, sidast = 0, opid = null;
  var api = { stada: null };

  var lesa = function (k) { try { return localStorage.getItem(k); } catch (_) { return null; } };
  var skrifa = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) {} };
  var lesaJson = function (k, d) { try { return JSON.parse(lesa(k)) || d; } catch (_) { return d; } };
  var nyttTs = function () { sidast = Math.max(Date.now(), sidast + 1); return sidast; };

  // Fingrafar innihalds óháð röð lykla (jsonb í gagnagrunninum endurraðar þeim).
  function stadlad(v) {
    if (Array.isArray(v)) return '[' + v.map(stadlad).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stadlad(v[k]); }).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  function far(raw) {
    if (raw == null) return 'null';
    var s; try { s = stadlad(JSON.parse(raw)); } catch (_) { s = raw; }
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return s.length + ':' + (h >>> 0);
  }
  var sync = function (lykill) { return lesaJson(lykill + '__sync', null); };            // { ts, h } þess sem þjónninn og tækið voru sammála um
  var setSync = function (lykill, ts, raw) { skrifa(lykill + '__sync', JSON.stringify({ ts: ts, h: far(raw) })); };
  var ohreint = function (lykill) { var s = sync(lykill), raw = lesa(lykill); return s ? far(raw) !== s.h : raw != null; };
  var eigandi = function (lykill) { return lesa(lykill + '__eig'); };
  var stadbundin = function (lykill) { return lesaJson(lykill + '__geymt', []); };        // geymd drög sem eru aðeins hér
  var setStadbundin = function (lykill, L) { skrifa(lykill + '__geymt', L.length ? JSON.stringify(L) : null); };
  var segja = function (nafn, ok) { if (typeof api.stada === 'function') { try { api.stada(nafn, ok); } catch (_) {} } };

  var innfellt = true;
  try { innfellt = window.self !== window.top; } catch (_) {}
  // Innfelld: bætir starfsmannatákninu við hausana. Utan ramma fer kallið strax og óbreytt.
  function kalla(slod, o) {
    if (!innfellt || typeof window.__sbToki !== 'function') return fetch(slod, o);
    return Promise.resolve(window.__sbToki()).catch(function () { return null; }).then(function (t) {
      if (t) o.headers = Object.assign({}, o.headers, { 'x-hub-sb': t });
      return fetch(slod, o);
    });
  }

  function post(lykill, body) {
    var b = Object.assign({ key: KEY }, body);
    if (eigandi(lykill)) b.notandi = eigandi(lykill);
    var s = JSON.stringify(b);
    // keepalive lifir af að síðunni sé lokað, en vafrinn leyfir aðeins 64 KB þannig.
    return kalla(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: s, keepalive: s.length < 30000 })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function iRod(nafn, f) { rod[nafn] = (rod[nafn] || Promise.resolve()).then(f, f); return rod[nafn]; }

  function senda(nafn, lykill) {
    if (!ohreint(lykill)) return Promise.resolve(true);
    var raw = lesa(lykill), g = null;
    if (raw != null) { try { g = JSON.parse(raw); } catch (_) { return Promise.resolve(false); } }
    var s = sync(lykill), ts = nyttTs(), t0 = tomt[lykill] || 0;
    var thekkt = (s ? [s.ts] : []).concat(iLofti[nafn] || []);                             // útgáfur sem þetta tæki veit af
    (iLofti[nafn] = iLofti[nafn] || []).push(ts);
    var buid = function (ok) { iLofti[nafn] = iLofti[nafn].filter(function (x) { return x !== ts; }); segja(nafn, ok); return ok; };
    return post(lykill, { adgerd: 'vista', nafn: nafn, g: g, ts: ts, thekkt: thekkt }).then(function (j) {
      if ((tomt[lykill] || 0) === t0) setSync(lykill, ts, raw);                             // ekki ef reiturinn var tæmdur á meðan
      nyrListi(nafn, j.geymd);
      return buid(true);
    }).catch(function () { return buid(false); });
  }

  function haettaVid(nafn) { if (bidur[nafn]) { clearTimeout(bidur[nafn].t); delete bidur[nafn]; } }
  function snert(lykill) { utg[lykill] = (utg[lykill] || 0) + 1; skrifar[lykill] = true; }
  function breytt(nafn, lykill) {
    utg[lykill] = (utg[lykill] || 0) + 1; delete skrifar[lykill];
    haettaVid(nafn);
    bidur[nafn] = { lykill: lykill, t: setTimeout(function () { delete bidur[nafn]; iRod(nafn, function () { return senda(nafn, lykill); }); }, TOF) };
  }
  function hreinsa(nafn, lykill) {
    var s = sync(lykill);
    tomt[lykill] = (tomt[lykill] || 0) + 1;
    skrifa(lykill, null);
    skrifa(lykill + '__sync', JSON.stringify({ ts: s ? s.ts : 0, h: 'hreinsad' }));         // hreinsunin á eftir að ná á þjóninn
    breytt(nafn, lykill);
  }
  function sendaGeymd(nafn, lykill) {
    var x = stadbundin(lykill)[0];
    if (!x) return Promise.resolve(true);
    return post(lykill, { adgerd: 'geyma', nafn: nafn, g: x.g, ts: x.ts }).then(function (j) {
      setStadbundin(lykill, stadbundin(lykill).filter(function (y) { return y.ts !== x.ts; }));
      nyrListi(nafn, j.geymd);
      return sendaGeymd(nafn, lykill);
    }).catch(function () { return false; });
  }
  function vikja(nafn, lykill, o) {
    var raw = lesa(lykill), s = sync(lykill);
    haettaVid(nafn);
    utg[lykill] = (utg[lykill] || 0) + 1; tomt[lykill] = (tomt[lykill] || 0) + 1; delete skrifar[lykill];
    skrifa(lykill, null);
    if (o && o.geyma === false) {                       // þegar í skjalasafni: þjónninn þarf ekkert að geyma
      if (s) setSync(lykill, s.ts, null);
      return;
    }
    // Ókláraða dragið fer í geymslu: fyrst hér (sést strax í stikunni, lifir af netleysi), svo á þjóninn.
    skrifa(lykill + '__sync', null);
    if (raw == null) return;
    try {
      var g = JSON.parse(raw), F = far(raw);
      if (!stadbundin(lykill).some(function (x) { return far(JSON.stringify(x.g)) === F; })) setStadbundin(lykill, stadbundin(lykill).concat({ ts: nyttTs(), g: g }));
    } catch (_) { return; }
    iRod(nafn, function () { return sendaGeymd(nafn, lykill); });
  }

  function flytja(fra, til) {
    ['', '__sync', '__geymt'].forEach(function (e) { var v = lesa(fra + e); skrifa(til + e, v); skrifa(fra + e, null); });
  }
  function saekja() {
    return kalla(API + '?key=' + KEY, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function geymdUr(ui, nafn) {
    return Object.keys(ui).filter(function (k) { return k.indexOf(nafn + '~') === 0 && ui[k] && ui[k].g != null; })
      .map(function (k) { return { id: k, g: ui[k].g, ts: ui[k].ts }; }).sort(function (a, b) { return b.ts - a.ts; });
  }

  function samstilla(nafn, lykill) {
    var u0 = utg[lykill] || 0;
    return (rod[nafn] || Promise.resolve()).then(saekja).then(function (j) {
      var ui = (j.value && j.value.ui) || {}, uid = String(j.notandi), skipt = false, teikna = false;
      var fyrri = eigandi(lykill);
      if (fyrri && fyrri !== uid) {                       // annar notandi í sama vafra: hans drög til hliðar, mín fram
        haettaVid(nafn);
        flytja(lykill, lykill + '__u' + fyrri); flytja(lykill + '__u' + uid, lykill);
        skipt = true;
      }
      skrifa(lykill + '__eig', uid);
      nyrListi(nafn, geymdUr(ui, nafn));
      if (!skipt && ((utg[lykill] || 0) !== u0 || skrifar[lykill])) return { breytt: false, tengt: true };   // verið að skrifa
      var e = ui[nafn], ets = e ? +e.ts || 0 : 0, raw = lesa(lykill), s = sync(lykill);
      var eins = e && e.g != null && raw != null && far(JSON.stringify(e.g)) === far(raw);
      var naest = Promise.resolve();
      if (!ohreint(lykill)) {                             // ekkert óséð hér: þjónninn ræður
        if (e && (!s || ets !== s.ts)) {
          var nytt = e.g == null ? null : JSON.stringify(e.g);
          teikna = far(nytt) !== far(raw);
          skrifa(lykill, nytt); setSync(lykill, ets, nytt);
        }
      } else if (eins) setSync(lykill, ets, raw);
      else naest = iRod(nafn, function () { return senda(nafn, lykill); });   // þjónninn geymir hina útgáfuna
      return naest.then(function () { return iRod(nafn, function () { return sendaGeymd(nafn, lykill); }); })
        .then(function () { return { breytt: teikna || skipt, tengt: true }; });
    }).catch(function () { segja(nafn, false); return { breytt: false, tengt: false }; });
  }

  // Geymd drög: af þjóninum og þau sem hafa ekki komist þangað. Það sem er eins og reiturinn sjálfur er ekki sýnt.
  function listi(nafn, lykill) {
    var nu = far(lesa(lykill));
    return stadbundin(lykill).map(function (x) { return { id: 'her~' + x.ts, g: x.g, ts: x.ts }; }).concat(listar[nafn] || [])
      .filter(function (x) { return far(JSON.stringify(x.g)) !== nu; }).sort(function (a, b) { return b.ts - a.ts; });
  }
  function opnaGeymt(nafn, lykill, id) {
    haettaVid(nafn);
    return iRod(nafn, function () { return senda(nafn, lykill); }).then(function (ok) {
      if (!ok) return false;   // vistun þess sem er í reitnum tókst ekki: ekki skipta því út
      if (id.indexOf('her~') === 0) {
        var L = stadbundin(lykill), x = L.filter(function (y) { return 'her~' + y.ts === id; })[0];
        if (!x) return false;
        L = L.filter(function (y) { return y !== x; });
        var raw = lesa(lykill);
        if (raw != null && ohreint(lykill)) { try { L.push({ ts: nyttTs(), g: JSON.parse(raw) }); } catch (_) {} }
        setStadbundin(lykill, L);
        skrifa(lykill, JSON.stringify(x.g));
        breytt(nafn, lykill);
        return true;
      }
      return post(lykill, { adgerd: 'opna', nafn: nafn, id: id }).then(function (j) {
        tomt[lykill] = (tomt[lykill] || 0) + 1;
        var v = JSON.stringify(j.g);
        skrifa(lykill, v); setSync(lykill, j.ts, v);
        nyrListi(nafn, j.geymd);
        return true;
      });
    }).catch(function () { segja(nafn, false); return false; });
  }
  function henda(nafn, lykill, id) {
    if (id.indexOf('her~') === 0) {
      setStadbundin(lykill, stadbundin(lykill).filter(function (y) { return 'her~' + y.ts !== id; }));
      return Promise.resolve(true);
    }
    return post(lykill, { adgerd: 'henda', nafn: nafn, id: id }).then(function (j) { nyrListi(nafn, j.geymd); return true; })
      .catch(function () { segja(nafn, false); return false; });
  }

  function dags(ts) {
    var d = new Date(ts), t = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getDate() + '.' + (d.getMonth() + 1) + '. kl. ' + t(d.getHours()) + ':' + t(d.getMinutes());
  }
  function el(tag, css, texti) { var e = document.createElement(tag); e.style.cssText = css; if (texti != null) e.textContent = texti; return e; }
  // Stikan neðst: eitt geymt drag í línu, „Opna" og „Henda". Texti úr drögum fer aldrei sem HTML.
  // Listinn breyttist (svar þjóns): stikan teiknuð aftur ef hún tilheyrir þessu dragi.
  function nyrListi(nafn, L) {
    listar[nafn] = L || [];
    if (opid && opid.nafn === nafn) setTimeout(function () { if (opid && opid.nafn === nafn) syna(nafn, opid.lykill); }, 0);
  }
  function loka() { opid = null; var s = document.getElementById('bhDragStika'); if (s) s.remove(); }
  function syna(nafn, lykill, o) {
    if (o) val[nafn] = o;
    o = val[nafn] || {};
    opid = { nafn: nafn, lykill: lykill };
    var gomul = document.getElementById('bhDragStika');
    if (gomul) gomul.remove();
    var L = listi(nafn, lykill);
    if (!L.length) return;
    var s = el('div', 'position:fixed;left:8px;right:8px;bottom:8px;z-index:9999;max-width:640px;margin:0 auto;max-height:40vh;overflow:auto;background:#fff;color:#111;border:2px solid #b45309;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.25);padding:8px 12px;font:14px/1.4 system-ui,sans-serif');
    s.id = 'bhDragStika'; s.className = 'no-print';
    s.appendChild(el('div', 'font-weight:700', L.length === 1 ? 'Önnur drög eru geymd' : 'Geymd drög: ' + L.length));
    L.forEach(function (x) {
      var r = el('div', 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px');
      var hvad = ''; try { hvad = o.lysa ? String(o.lysa(x.g) || '') : ''; } catch (_) {}
      r.appendChild(el('span', 'flex:1;min-width:140px', (hvad ? '„' + hvad.slice(0, 80) + '“ · ' : '') + dags(x.ts)));
      var takki = function (heiti, f) {
        var b = el('button', 'min-height:44px;min-width:72px;padding:6px 14px;border:1px solid #111;border-radius:8px;background:#fff;color:#111;font:inherit;cursor:pointer', heiti);
        b.type = 'button'; b.addEventListener('click', f); r.appendChild(b);
      };
      takki('Opna', function () { opnaGeymt(nafn, lykill, x.id).then(function (ok) { if (ok && o.opnad) o.opnad(); syna(nafn, lykill); }); });
      takki('Henda', function () { if (window.confirm('Henda þessum drögum fyrir fullt og allt?')) henda(nafn, lykill, x.id).then(function () { syna(nafn, lykill); }); });
      s.appendChild(r);
    });
    document.body.appendChild(s);
  }

  function taema() {
    Object.keys(bidur).forEach(function (n) { var b = bidur[n]; clearTimeout(b.t); delete bidur[n]; senda(n, b.lykill); });
  }
  window.addEventListener('pagehide', taema);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') taema(); });

  api.snert = snert; api.breytt = breytt; api.hreinsa = hreinsa; api.vikja = vikja; api.samstilla = samstilla;
  api.listi = listi; api.opnaGeymt = opnaGeymt; api.henda = henda; api.syna = syna; api.loka = loka; api.taema = taema;
  window.BhDrog = api;
})();
