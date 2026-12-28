/* keepit-sync.js — Keepit-spjöld fylgja innskráðum notanda milli tækja (16.12.2026, Verkefnalisti 8d0cbdfa).
 *
 * localStorage er áfram vinnueintakið; þjónninn (/api/app-state, key bh_keepit) á eitt spjald per röð.
 * Reglur: ekkert hverfur nema notandinn eyði því sjálfur (eyðing er skráð sérstaklega, aldrei ályktuð af því að
 * spjald vanti); breyti tvö tæki sama spjaldi verða báðar útgáfurnar til; sýnir, merki og stillingar eru SAMEINUÐ
 * og það sem stóð í tækinu áður er geymt. Samstillt er þótt geymsla tækisins sé full. Náist ekki í þjóninn eða er
 * enginn innskráður virkar Keepit eins og áður, aðeins í tækinu.
 */
(function () {
  'use strict';
  var API = '/api/app-state', KEY = 'bh_keepit', LS = 'keepit:sync', LS_EYDA = 'keepit:eyda', LS_AFRIT = 'keepit:ui-afrit', HAMARK = 4500000;
  var host = null, s = lesStodu(), ivinnslu = null, aftur = false, teljari = null, stadaTexti = 'Geymsla: í þessu tæki';
  var heilt = true;   // komst spjaldasafnið síðast í localStorage?

  function lesa(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } }
  function lesStodu() {
    var v = lesa(LS);
    if (!v || !v.c) v = { uid: null, c: {}, eyda: [], ui: null };
    v.eyda = lesa(LS_EYDA) || v.eyda || [];
    return v;
  }
  // Staðan má aldrei vera á undan safninu í geymslu tækisins: annars teldist gamalt spjald eftir endurhleðslu nýjasta
  // útgáfan og yrði skrifað yfir þá réttu á þjóninum. Eyðingar sem bíða eru geymdar sér og alltaf.
  function geyma() {
    try { localStorage.setItem(LS_EYDA, JSON.stringify(s.eyda)); } catch (_) {}
    if (heilt) { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (_) {} }
  }
  function teikna() { heilt = host.teikna() !== false; }
  function fast(v) {
    if (Array.isArray(v)) return '[' + v.map(fast).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + fast(v[k]); }).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  function h(v) { var t = fast(v), x = 0; for (var i = 0; i < t.length; i++) x = (x * 31 + t.charCodeAt(i)) | 0; return t.length + ':' + x; }
  function eins(a, b) { return fast(a) === fast(b); }
  function afritAf(v) { return JSON.parse(JSON.stringify(v === undefined ? null : v)); }
  // Stillingar sem eiga að vera eins alls staðar — ekki leit og síur augnabliksins.
  function uiHluti(ui) { return afritAf({ settings: ui.settings, knownTags: ui.knownTags, savedViews: ui.savedViews, dark: !!ui.dark, sort: ui.sort }); }
  function segja(t) { stadaTexti = t; var e = document.getElementById('kSyncStada'); if (e) e.textContent = t; }
  function nyttId() { return 'k_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

  // ── sýnir, merki og stillingar: þríhliða sameining (grunnur = það sem tækið samstillti síðast) ──
  function sameinaLista(grunnur, hier, thar, lykill) {
    var kort = function (l) { var m = new Map(); (l || []).forEach(function (x) { m.set(lykill(x), x); }); return m; };
    var g = kort(grunnur), a = kort(hier), b = kort(thar), ut = [];
    new Set([...b.keys(), ...a.keys()]).forEach(function (k) {
      var x = a.get(k), y = b.get(k), z = g.get(k);
      if (x !== undefined && y !== undefined) {
        if (eins(x, y) || (z !== undefined && eins(x, z))) ut.push(y);
        else if (z !== undefined && eins(y, z)) ut.push(x);
        else ut.push(y, Object.assign({}, x, { id: nyttId(), name: ((x.name || '') + ' (hitt tækið)').trim() }));
      } else {
        var v = x !== undefined ? x : y;
        if (z === undefined || !eins(v, z)) ut.push(v);   // óbreytt frá grunni og horfið öðrum megin = eytt þar
      }
    });
    return ut;
  }
  function velja(grunnur, hier, thar, sjalfgefid) {
    if (eins(hier, thar)) return hier;
    if (grunnur !== undefined) return eins(hier, grunnur) ? thar : hier;
    return eins(thar, sjalfgefid) ? hier : thar;   // fyrsta samstilling: valið gildi gengur framar sjálfgefnu
  }
  function sameinaUi(grunnur, hier, thar, sj) {
    var g = grunnur || null, st = {};
    Object.keys(Object.assign({}, thar.settings, hier.settings)).forEach(function (k) {
      st[k] = velja(g ? (g.settings || {})[k] : undefined, (hier.settings || {})[k], (thar.settings || {})[k], (sj.settings || {})[k]);
    });
    return afritAf({
      settings: st,
      knownTags: sameinaLista(g && g.knownTags, hier.knownTags, thar.knownTags, function (x) { return x; }),
      savedViews: sameinaLista(g && g.savedViews, hier.savedViews, thar.savedViews, function (x) { return (x && x.id) || fast(x); }),
      dark: velja(g ? g.dark : undefined, hier.dark, thar.dark, sj.dark),
      sort: velja(g ? g.sort : undefined, hier.sort, thar.sort, sj.sort)
    });
  }
  // Það sem stóð í tækinu áður en sameinað var: í tækinu (5 síðustu) og með næstu sendingu á þjóninn.
  function geymaAfrit(ui) {
    try { localStorage.setItem(LS_AFRIT, JSON.stringify((lesa(LS_AFRIT) || []).concat({ ts: Date.now(), ui: ui }).slice(-5))); } catch (_) {}
    s.afrit = ui;
  }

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
    var finna = function (id) { return host.state().cards.findIndex(function (c) { return c.id === id; }); };
    listi.forEach(function (e) {
      if (e.id === '_ui' || s.eyda.indexOf(e.id) >= 0) return;
      var m = s.c[e.id], i = finna(e.id);
      // Spjald á þjóninum sem vantar hér er alltaf sótt aftur (t.d. ef safnið komst ekki í geymslu tækisins).
      if (m && e.ts <= m.ts && (e.eytt || i >= 0)) return;
      if (!e.eytt) { naekja.push(e); return; }
      // Eytt á hinu tækinu: hér fer það aðeins ef því hefur ekki verið breytt síðan síðast.
      if (i >= 0 && m && m.h === h(host.state().cards[i])) { host.state().cards.splice(i, 1); breytt = true; }
      s.c[e.id] = { h: '', ts: e.ts };
    });
    for (var n = 0; n < naekja.length; n += 3) {
      var hopur = naekja.slice(n, n + 3);
      var spjold = await sott(hopur.map(function (e) { return e.id; }));
      hopur.forEach(function (e) {
        var rod = spjold[e.id]; if (!rod || !rod.card) return;
        var cards = host.state().cards, i = finna(e.id), m = s.c[e.id], nytt = h(rod.card);
        if (i < 0) { cards.push(rod.card); breytt = true; }
        else if (m && m.h === h(cards[i])) { cards[i] = rod.card; breytt = true; }
        else if (h(cards[i]) !== nytt) return;   // bæði breytt: sendingin skilar hinni útgáfunni sem afriti
        s.c[e.id] = { h: nytt, ts: Number(rod.ts) || e.ts };
      });
    }
    var ui = listi.find(function (e) { return e.id === '_ui'; });
    if (ui && (!s.ui || ui.ts !== s.ui.ts)) {
      var rodUi = (await sott(['_ui']))._ui;
      if (rodUi && rodUi.card) {
        var hier = uiHluti(host.state().ui);
        var sam = sameinaUi(s.ui && s.ui.v, hier, rodUi.card, uiHluti(Object.assign({}, host.state().ui, host.sjalfgefid)));
        if (!eins(sam, hier)) { geymaAfrit(hier); Object.assign(host.state().ui, sam); breytt = true; }
        s.ui = { h: h(rodUi.card), ts: Number(rodUi.ts) || ui.ts, v: rodUi.card };
      }
    }
    if (breytt) teikna();   // fyrst safnið í geymslu tækisins, svo staðan
    geyma();
  }

  async function sendaBreytt() {
    var of = 0;
    for (var i = 0; i < host.state().cards.length; i++) {
      var c = host.state().cards[i], m = s.c[c.id], hc = h(c);
      if (m && m.h === hc) continue;
      if (!/^[a-z0-9_-]{1,60}$/i.test(String(c.id)) || JSON.stringify(c).length > HAMARK) { of++; continue; }
      var ts = Date.now();
      var r = await senda({ adgerd: 'vista', id: c.id, card: c, ts: ts, base: m ? m.ts : 0 });
      s.c[c.id] = { h: hc, ts: ts };
      if (r.arekstur) {
        host.state().cards.push(Object.assign({}, r.arekstur, { id: nyttId(), title: ((r.arekstur.title || '') + ' (hin útgáfan)').trim() }));
        teikna();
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
    var ui = uiHluti(host.state().ui), lui = h(ui);
    if (!s.ui && eins(ui, uiHluti(Object.assign({}, host.state().ui, host.sjalfgefid)))) s.ui = { h: lui, ts: 0, v: ui };
    else if (!s.ui || s.ui.h !== lui || s.afrit) {
      var tu = Date.now();
      await senda({ adgerd: 'vista', id: '_ui', card: ui, ts: tu, base: s.ui ? s.ui.ts : 0, fyrri: s.afrit || null });
      s.ui = { h: lui, ts: tu, v: ui };
      delete s.afrit;
    }
    geyma();
    return of;
  }

  async function lota() {
    var j = await kall(API + '?key=' + KEY);
    if (s.uid && j.notandi !== s.uid) { segja('Geymsla: í þessu tæki (spjöldin tilheyra öðrum notanda)'); return; }
    s.uid = j.notandi; geyma();
    // Eytt en ekki enn sent: gamalt eintak í geymslu tækisins má ekki lifna við.
    var state = host.state(), fjoldi = state.cards.length;
    state.cards = state.cards.filter(function (c) { return s.eyda.indexOf(c.id) < 0; });
    if (state.cards.length !== fjoldi) teikna();
    await saekja(j.listi || []);
    var of = await sendaBreytt();
    segja((of ? 'Samstillt, en ' + of + ' spjald er of stórt og er aðeins í þessu tæki'
      : 'Fylgir innskráðum notanda · samstillt ' + new Date().toTimeString().slice(0, 5))
      + (heilt ? '' : ' · geymsla tækisins er full, spjöldin geymast á þjóninum'));
  }

  function samstilla() {
    if (!host) return Promise.resolve();
    if (ivinnslu) { aftur = true; return ivinnslu; }
    ivinnslu = lota().catch(function (e) {
      segja(!heilt ? 'Geymsla tækisins er full og ekki næst að samstilla — nýjustu breytingar glatast við endurhleðslu'
        : e && (e.status === 401 || e.status === 403) ? 'Geymsla: í þessu tæki (skráðu þig inn til að samstilla)'
          : 'Geymsla: í þessu tæki (náði ekki í þjóninn — reynt aftur)');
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
    // `iGeymslu` = false þegar safnið komst ekki í localStorage: samstillt er engu að síður.
    vistad: function (iGeymslu) {
      heilt = iGeymslu !== false;
      if (heilt) geyma();
      if (eitthvadBreytt()) seinna();
    },
    eytt: function (ids) {
      ids.forEach(function (id) { if (s.eyda.indexOf(id) < 0) s.eyda.push(id); });
      geyma(); seinna();
    },
    // Hefur tækið samstillt við notanda? Þá nær eyðing líka til hinna tækjanna.
    samstillt: function () { return !!s.uid; },
    samstilla: samstilla
  };
})();
