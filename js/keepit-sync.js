/* keepit-sync.js — Keepit-spjöld fylgja innskráðum notanda milli tækja (16.12.2026, Verkefnalisti 8d0cbdfa).
 *
 * localStorage er áfram vinnueintakið; þjónninn (/api/app-state, key bh_keepit) á eitt spjald per röð.
 * Reglur: ekkert hverfur nema notandinn eyði því sjálfur (eyðing er skráð sérstaklega, aldrei ályktuð af því að
 * spjald vanti); breyti tvö tæki sama spjaldi verða báðar útgáfurnar til. Náist ekki í þjóninn eða er enginn
 * innskráður virkar Keepit eins og áður, aðeins í tækinu.
 */
(function () {
  'use strict';
  var API = '/api/app-state', KEY = 'bh_keepit', LS = 'keepit:sync', HAMARK = 4500000;
  var host = null, s = lesStodu(), ivinnslu = null, aftur = false, teljari = null, stadaTexti = 'Geymsla: í þessu tæki';

  function lesStodu() {
    try { var v = JSON.parse(localStorage.getItem(LS)); if (v && v.c) return v; } catch (_) {}
    return { uid: null, c: {}, eyda: [], ui: null };
  }
  function geyma() { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (_) {} }
  function fast(v) {
    if (Array.isArray(v)) return '[' + v.map(fast).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + fast(v[k]); }).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  function h(v) { var t = fast(v), x = 0; for (var i = 0; i < t.length; i++) x = (x * 31 + t.charCodeAt(i)) | 0; return t.length + ':' + x; }
  // Stillingar sem eiga að vera eins alls staðar — ekki leit og síur augnabliksins.
  function uiHluti(ui) { return { settings: ui.settings, knownTags: ui.knownTags, savedViews: ui.savedViews, dark: !!ui.dark, sort: ui.sort }; }
  function segja(t) { stadaTexti = t; var e = document.getElementById('kSyncStada'); if (e) e.textContent = t; }
  function nyttId() { return 'k_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

  function kall(slod, body) {
    return fetch(slod, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {})
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) { var e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; throw e; }
          return j;
        });
      });
  }
  function senda(g) { return kall(API, Object.assign({ key: KEY, notandi: s.uid }, g)); }
  function sott(ids) { return kall(API + '?key=' + KEY + '&ids=' + ids.join(',')).then(function (j) { return j.spjold || {}; }); }

  async function saekja(listi) {
    var breytt = false, naekja = [];
    var state = host.state();
    var finna = function (id) { return state.cards.findIndex(function (c) { return c.id === id; }); };
    listi.forEach(function (e) {
      if (e.id === '_ui') return;
      var m = s.c[e.id];
      if ((m && e.ts <= m.ts) || s.eyda.indexOf(e.id) >= 0) return;
      if (!e.eytt) { naekja.push(e); return; }
      var i = finna(e.id);
      // Eytt á hinu tækinu: hér fer það aðeins ef því hefur ekki verið breytt síðan síðast.
      if (i >= 0 && m && m.h === h(state.cards[i])) { state.cards.splice(i, 1); breytt = true; s.c[e.id] = { h: '', ts: e.ts }; }
      else if (i >= 0) s.c[e.id] = { h: '', ts: e.ts };
      else s.c[e.id] = { h: '', ts: e.ts };
    });
    for (var n = 0; n < naekja.length; n += 3) {
      var hopur = naekja.slice(n, n + 3);
      var spjold = await sott(hopur.map(function (e) { return e.id; }));
      state = host.state();
      hopur.forEach(function (e) {
        var rod = spjold[e.id]; if (!rod || !rod.card) return;
        var i = finna(e.id), m = s.c[e.id], nytt = h(rod.card);
        if (i < 0) { state.cards.push(rod.card); breytt = true; }
        else if (m && m.h === h(state.cards[i])) { state.cards[i] = rod.card; breytt = true; }
        else if (h(state.cards[i]) !== nytt) return;   // bæði breytt: sendingin skilar hinni útgáfunni sem afriti
        s.c[e.id] = { h: nytt, ts: Number(rod.ts) || e.ts };
      });
    }
    var ui = listi.find(function (e) { return e.id === '_ui'; });
    if (ui && (!s.ui || ui.ts > s.ui.ts) && (!s.ui || s.ui.h === h(uiHluti(host.state().ui)))) {
      var rodUi = (await sott(['_ui']))._ui;
      if (rodUi && rodUi.card) {
        Object.assign(host.state().ui, rodUi.card);
        s.ui = { h: h(uiHluti(host.state().ui)), ts: Number(rodUi.ts) || ui.ts };
        breytt = true;
      }
    }
    geyma();
    if (breytt) host.teikna();
  }

  async function sendaBreytt() {
    var of = 0, state = host.state(), bettVid = false;
    for (var i = 0; i < state.cards.length; i++) {
      var c = state.cards[i], m = s.c[c.id], hc = h(c);
      if (m && m.h === hc) continue;
      if (JSON.stringify(c).length > HAMARK) { of++; continue; }
      var ts = Date.now();
      var r = await senda({ adgerd: 'vista', id: c.id, card: c, ts: ts, base: m ? m.ts : 0 });
      s.c[c.id] = { h: hc, ts: ts };
      if (r.arekstur) {
        var afrit = Object.assign({}, r.arekstur, { id: nyttId(), title: ((r.arekstur.title || '') + ' (hin útgáfan)').trim() });
        state.cards.push(afrit);
        bettVid = true;
      }
      geyma();
    }
    while (s.eyda.length) {
      var id = s.eyda[0], t = Date.now();
      await senda({ adgerd: 'eyda', id: id, ts: t });
      s.c[id] = { h: '', ts: t };
      s.eyda.shift();
      geyma();
    }
    var lui = h(uiHluti(state.ui));
    if (!s.ui && lui === h(uiHluti(Object.assign({}, state.ui, host.sjalfgefid)))) s.ui = { h: lui, ts: 0 };
    else if (!s.ui || s.ui.h !== lui) {
      var tu = Date.now();
      await senda({ adgerd: 'vista', id: '_ui', card: uiHluti(state.ui), ts: tu, base: s.ui ? s.ui.ts : 0 });
      s.ui = { h: lui, ts: tu };
    }
    geyma();
    if (bettVid) host.teikna();
    return of;
  }

  async function lota() {
    var j = await kall(API + '?key=' + KEY);
    if (s.uid && j.notandi !== s.uid) { segja('Geymsla: í þessu tæki (spjöldin tilheyra öðrum notanda)'); return; }
    s.uid = j.notandi; geyma();
    await saekja(j.listi || []);
    var of = await sendaBreytt();
    segja(of ? 'Samstillt, en ' + of + ' spjald er of stórt og er aðeins í þessu tæki'
      : 'Fylgir innskráðum notanda · samstillt ' + new Date().toTimeString().slice(0, 5));
  }

  function samstilla() {
    if (!host) return Promise.resolve();
    if (ivinnslu) { aftur = true; return ivinnslu; }
    ivinnslu = lota().catch(function (e) {
      segja(e && (e.status === 401 || e.status === 403) ? 'Geymsla: í þessu tæki (skráðu þig inn til að samstilla)' : 'Geymsla: í þessu tæki (náði ekki í þjóninn — reynt aftur)');
    }).then(function () {
      ivinnslu = null;
      if (aftur) { aftur = false; return samstilla(); }
    });
    return ivinnslu;
  }
  function seinna() { clearTimeout(teljari); teljari = setTimeout(samstilla, 1500); }
  function eitthvadBreytt() {
    if (!host) return false;
    var state = host.state();
    return s.eyda.length > 0 || state.cards.some(function (c) { var m = s.c[c.id]; return !m || m.h !== h(c); }) || !s.ui || s.ui.h !== h(uiHluti(state.ui));
  }

  window.KeepitSync = {
    byrja: function (g) {
      host = g;
      window.addEventListener('online', samstilla);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') samstilla(); });
      segja(stadaTexti);
      return samstilla();
    },
    vistad: function () { if (eitthvadBreytt()) seinna(); },
    eytt: function (ids) {
      ids.forEach(function (id) { if (s.eyda.indexOf(id) < 0) s.eyda.push(id); });
      geyma(); seinna();
    },
    samstilla: samstilla
  };
})();
