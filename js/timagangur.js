/* timagangur.js — Gangurinn: hrá Tímavera ársins borin saman við drög, reikninga og greiðslur.
 * Aðeins lestur. Allt efni (verk, kúnnar, tölur, athugasemdir) kemur úr GET /api/verkkaupar?timavera_orukkad=1&ar=…
 * og fer í DOM með textContent. Engin ytri söfn: súlur, rönd og tákn eru HTML/CSS/SVG.
 * Engin sía eða stilling er geymd í localStorage (regla 15.10.2026: ekkert val bundið við eitt tæki).
 */
(function () {
  'use strict';
  var D = document;
  var Q = new URLSearchParams(location.search);
  var EMBED = Q.get('embed') === '1';
  var ENDPOINT = '/api/verkkaupar';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var MON = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  var MON3 = ['jan', 'feb', 'mar', 'apr', 'maí', 'jún', 'júl', 'ágú', 'sep', 'okt', 'nóv', 'des'];

  /* Fastar stöður. Röðin er röðin í röndinni, súlunum og fylkishólfunum. */
  var ORDER = ['rukkad', 'drog', 'samreiknad', 'athugun', 'orukkad', 'igangi'];
  var ST = {
    rukkad: { n: 'Rukkað', icon: 'i-check', d: 'Á drögum sem eru á sendum reikningi.' },
    drog: { n: 'Ósend drög', icon: 'i-doc', d: 'Á drögum sem hafa ekki verið send.' },
    samreiknad: { n: 'Samreiknað', icon: 'i-merge', d: 'Mánuður sem síðari reikningur tók með.' },
    athugun: { n: 'Þarf að skoða', icon: 'i-ask', d: 'Tímar vantar á drög, þarf að skoða.' },
    orukkad: { n: 'Órukkað', icon: 'i-alert', d: 'Unnið en hvorki á drögum né reikningi.' },
    igangi: { n: 'Í gangi', icon: 'i-clock', d: 'Núverandi mánuður sem enn má bæta við.' },
    blanda: { n: 'Blandað', icon: 'i-mix', d: 'Fleiri en ein staða í mánuðinum.' }
  };
  var CSSVAR = { rukkad: '--st-rukkad', drog: '--st-drog', samreiknad: '--st-sam', athugun: '--st-ath', orukkad: '--st-oruk', igangi: '--st-igangi' };

  /* Úrskurðir verks → röðun, nafn, tákn */
  var URSK = {
    orukkad: { rank: 0, n: 'Órukkað', icon: 'i-alert', t: 'Unnið en hvorki á drögum né reikningi.' },
    thar_athugun: { rank: 1, n: 'Þarf að skoða', icon: 'i-ask', t: 'Tímar vantar á drög, þarf að skoða. Rukkað virði nær þó virði unninna tíma (t.d. fast verð eða eldri tímar á reikningum verksins).' },
    i_drogum: { rank: 2, n: 'Í drögum', icon: 'i-doc', t: 'Allir tímar eru komnir á drög; hluti draganna hefur ekki verið sendur.' },
    igangi: { rank: 3, n: 'Í gangi', icon: 'i-clock', t: 'Núverandi mánuður er enn opinn — tímar geta bæst við.' },
    allt_rukkad: { rank: 4, n: 'Allt rukkað', icon: 'i-check', t: 'Allir unnir tímar eru á reikningi eða samreiknaðir.' }
  };
  var FILTERS = [['all', 'Allt'], ['orukkad', 'Órukkað'], ['thar_athugun', 'Þarf að skoða'], ['i_drogum', 'Í drögum'], ['igangi', 'Í gangi'], ['allt_rukkad', 'Allt rukkað']];
  var FLOKKUR = { timavinna: 'Tímavinna', utan_verdskrar: 'Utan verðskrár' };

  /* ---------- hjálparföll ---------- */
  function num(v) { v = +v; return isFinite(v) ? v : 0; }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function grp(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function fN(n, dec) {            // íslenskt snið 1.234,5 — ekki toLocaleString (fellur stundum í en-US)
    n = +n; if (!isFinite(n)) return '—';
    var neg = n < 0; var s = Math.abs(n).toFixed(dec || 0).split('.');
    return (neg ? '−' : '') + grp(s[0]) + (s[1] ? ',' + s[1] : '');
  }
  function fKlst(n) { n = Math.round(num(n) * 10) / 10; return fN(n, Number.isInteger(n) ? 0 : 1); }
  function fCell(n) { n = num(n); return n >= 100 ? fN(Math.round(n), 0) : fKlst(n); }
  function fKr(n) { return fN(Math.round(num(n)), 0) + ' kr'; }
  function fKrS(n) {
    n = num(n); var a = Math.abs(n);
    if (a >= 1e6) return fN(n / 1e6, 1).replace(/,0$/, '') + ' m.kr.';
    if (a >= 1e4) return fN(Math.round(n / 1000), 0) + ' þús. kr';
    return fKr(n);
  }
  function fPct(p) { p = num(p); if (p > 0 && p < 0.5) return '<1 %'; return fN(Math.round(p), 0) + ' %'; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fDate(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '.' + m[2] + '.' + m[1] : '—'; }
  function fDM(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '.' + m[2] + '.' : '—'; }
  function fTime(iso) { var d = new Date(iso); return isNaN(d) ? '' : pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function fDT(iso) { var d = new Date(iso); return isNaN(d) ? '—' : pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function sumP(p) { return ORDER.reduce(function (a, k) { return a + p[k]; }, 0); }
  function mIdx(m) { return parseInt(String(m).slice(5, 7), 10) - 1; }
  function mLong(m) { return MON[mIdx(m)] || String(m); }
  function verkOrd(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? ' verki' : ' verkum'); }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  function $(s, r) { return (r || D).querySelector(s); }
  function add(e, k) {
    if (k == null || k === false) return;
    if (Array.isArray(k)) { k.forEach(function (x) { add(e, x); }); return; }
    if (typeof k === 'string' || typeof k === 'number') { e.appendChild(D.createTextNode(String(k))); return; }
    e.appendChild(k);
  }
  function h(tag, props, kids) {
    var e = D.createElement(tag);
    if (props) for (var k in props) {
      var v = props[k]; if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    add(e, kids); return e;
  }
  function ico(id, cls) {
    var s = D.createElementNS(SVGNS, 'svg');
    s.setAttribute('class', 'ic' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true'); s.setAttribute('viewBox', '0 0 16 16');
    var u = D.createElementNS(SVGNS, 'use'); u.setAttribute('href', '#' + id); s.appendChild(u); return s;
  }
  function empty(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
  function swatch(state, cls) { return h('span', { class: (cls || 'sw') + ' fill-' + state, 'aria-hidden': 'true' }); }

  /* ---------- staða ---------- */
  var CUR_YEAR = new Date().getFullYear();
  var S = {
    data: null, year: parseInt(Q.get('ar'), 10) || CUR_YEAR, err: null, loading: false, loadedAt: 0,
    filter: 'all', q: '', flokkur: 'all', limit: 20, chart: 'bars', intro: true, mxLeft: null, mxPlaced: false, openI: null
  };

  /* ---------- gagnaundirbúningur ---------- */
  function partsOf(v, c) {   // fylkishólf: órukkað-hluti telst „órukkað“ aðeins í verki með úrskurðinn órukkað, annars „þarf að skoða“
    var o = num(c.orukkad), san = v.urskurdur === 'orukkad';
    return { rukkad: num(c.rukkad), drog: num(c.drog), samreiknad: num(c.samreiknad), athugun: san ? 0 : o, orukkad: san ? o : 0, igangi: num(c.igangi) };
  }
  function stateOf(p) {
    var ks = ORDER.filter(function (k) { return p[k] > 0.04; });
    return ks.length === 1 ? ks[0] : ks.length ? 'blanda' : null;
  }
  function prepare(d) {
    var months = (d.manudir && d.manudir.length) ? d.manudir.slice() : (function () { var a = []; for (var i = 1; i <= 12; i++) a.push(d.ar + '-' + pad(i)); return a; })();
    var verk = (d.verk || []).map(function (v, i) {
      var o = Object.assign({}, v);
      o._i = i;
      ['klst', 'rukkad', 'drog', 'samreiknad', 'orukkad', 'igangi', 'umfram'].forEach(function (k) { o[k] = num(o[k]); });
      o.manudir = o.manudir || {}; o.virdi = o.virdi || {}; o.reikningar = o.reikningar || []; o.athugasemdir = o.athugasemdir || [];
      o.urskurdur = URSK[o.urskurdur] ? o.urskurdur : 'i_drogum';
      var san = o.urskurdur === 'orukkad';
      o._oruk = san ? o.orukkad : 0;          // sannanlega órukkað
      o._ath = san ? 0 : o.orukkad;           // tímar vantar á drög → þarf að skoða
      var t = isNum(o.taxti) ? o.taxti : null;
      o._krOruk = t == null ? null : o._oruk * t;
      o._krAth = t == null ? null : o._ath * t;
      o._krMiss = t == null ? null : o.orukkad * t;
      o._search = norm(o.verk + ' ' + (o.kunni || ''));
      return o;
    });
    verk.sort(function (a, b) {
      var r = URSK[a.urskurdur].rank - URSK[b.urskurdur].rank; if (r) return r;
      var ka = a.urskurdur === 'thar_athugun' || a.urskurdur === 'orukkad' ? a.orukkad : a.klst;
      var kb = b.urskurdur === 'thar_athugun' || b.urskurdur === 'orukkad' ? b.orukkad : b.klst;
      return kb - ka || b.klst - a.klst;
    });
    verk.forEach(function (v, i) { v._i = i; });
    var hd = d.heild || {};
    var sum = function (k) { return verk.reduce(function (a, v) { return a + v[k]; }, 0); };
    var T = {
      rukkad: isNum(hd.rukkad) ? hd.rukkad : sum('rukkad'), drog: isNum(hd.drog) ? hd.drog : sum('drog'),
      samreiknad: isNum(hd.samreiknad) ? hd.samreiknad : sum('samreiknad'), igangi: isNum(hd.igangi) ? hd.igangi : sum('igangi'),
      umfram: isNum(hd.umfram) ? hd.umfram : sum('umfram')
    };
    var orukAll = isNum(hd.orukkad) ? hd.orukkad : sum('orukkad');
    T.orukkad = verk.reduce(function (a, v) { return a + v._oruk; }, 0);
    T.athugun = Math.max(0, orukAll - T.orukkad);
    T.rh = isNum(hd.klst_reikningshaeft) ? hd.klst_reikningshaeft : sumP(T);
    T.alls = isNum(hd.klst_alls) ? hd.klst_alls : null;
    var krOruk = isNum(hd.virdi_orukkad_net) ? hd.virdi_orukkad_net : verk.reduce(function (a, v) { return a + (v._krOruk || 0); }, 0);
    var krAth = isNum(hd.virdi_athugun_net) ? hd.virdi_athugun_net : verk.reduce(function (a, v) { return a + (v._krAth || 0); }, 0);
    var nOruk = isNum(hd.verk_orukkad_n) ? hd.verk_orukkad_n : verk.filter(function (v) { return v.urskurdur === 'orukkad'; }).length;
    var nAth = isNum(hd.verk_athugun_n) ? hd.verk_athugun_n : verk.filter(function (v) { return v.urskurdur === 'thar_athugun'; }).length;

    /* mánaðarsúlur: heildin úr manudir_samtals; órukkað skipt í „órukkað“ og „þarf að skoða“ eftir úrskurði verks */
    var ms = {}; (d.manudir_samtals || []).forEach(function (m) { ms[m.manudur] = m; });
    var mtot = months.map(function (m) {
      var s = ms[m], tr = 0, o = { rukkad: 0, drog: 0, samreiknad: 0, orukkad: 0, igangi: 0 };
      verk.forEach(function (v) {
        var c = v.manudir[m]; if (!c) return;
        o.rukkad += num(c.rukkad); o.drog += num(c.drog); o.samreiknad += num(c.samreiknad); o.orukkad += num(c.orukkad); o.igangi += num(c.igangi);
        if (v.urskurdur === 'orukkad') tr += num(c.orukkad);
      });
      var base = s ? { rukkad: num(s.rukkad), drog: num(s.drog), samreiknad: num(s.samreiknad), orukkad: num(s.orukkad), igangi: num(s.igangi) } : o;
      var p = { rukkad: base.rukkad, drog: base.drog, samreiknad: base.samreiknad, athugun: Math.max(0, base.orukkad - tr), orukkad: Math.min(tr, base.orukkad), igangi: base.igangi };
      p.total = sumP(p);
      p.m = m; return p;
    });
    return { raw: d, months: months, nu: d.nu_manudur || null, verk: verk, T: T, krOruk: krOruk, krAth: krAth, nOruk: nOruk, nAth: nAth, mtot: mtot, hd: hd, pen: d.peningar || null, gs: d.gagnastada || {}, annad: d.annad || [] };
  }

  /* ---------- sókn ---------- */
  var ctl = null;
  function load() {
    if (S.loading) return;
    S.loading = true; S.err = null;
    $('#app').classList.add('busy'); $('#app').setAttribute('aria-busy', 'true');
    $('#btn-refresh').disabled = true;
    var url = ENDPOINT + '?timavera_orukkad=1&ar=' + encodeURIComponent(S.year);
    var timer = null, aborted = false;
    ctl = ('AbortController' in window) ? new AbortController() : null;
    if (ctl) timer = setTimeout(function () { aborted = true; ctl.abort(); }, 45000);
    var pm = window.TG && TG.gleymt ? TG.gleymt.load() : Promise.resolve();   // merkin (yfirfarið/sent) sótt samhliða, bregst aldrei
    fetch(url, { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' }, signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        if (r.status === 401 || r.status === 403) { var e = new Error('auth'); e.kind = 'auth'; throw e; }
        if (!r.ok) { var e2 = new Error('http'); e2.kind = 'http'; e2.status = r.status; throw e2; }
        return r.json().catch(function () { var e3 = new Error('json'); e3.kind = 'json'; throw e3; });
      })
      .then(function (d) {
        if (!d || !Array.isArray(d.verk) || !d.heild) { var e = new Error('shape'); e.kind = 'shape'; throw e; }
        S.data = prepare(d); S.loadedAt = Date.now(); S.err = null;
      })
      .catch(function (e) { e = e || {}; if (aborted) e.kind = 'timeout'; else if (!e.kind) e.kind = 'net'; S.err = e; })
      .then(function () { return pm; })
      .then(function () {
        if (timer) clearTimeout(timer);
        S.loading = false; $('#btn-refresh').disabled = false; $('#app').classList.remove('busy');
        renderAll();
      });
  }

  /* ---------- tooltip ---------- */
  var tip = null, tipFor = null, lastPtr = 'mouse';
  function showTip(anchor, build) {
    empty(tip); build(tip); tip.hidden = false; tipFor = anchor; placeTip(anchor);
  }
  function placeTip(a) {
    var r = a.getBoundingClientRect(), w = tip.offsetWidth, hh = tip.offsetHeight;
    var x = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
    var y = r.top - hh - 8; if (y < 8) y = Math.min(r.bottom + 8, window.innerHeight - hh - 8);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function hideTip() { if (tip) { tip.hidden = true; } tipFor = null; }
  function bindTip(el, build, noTouchClick) {
    el.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') showTip(el, build); });
    el.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hideTip(); });
    el.addEventListener('pointerdown', function (e) { lastPtr = e.pointerType; });
    el.addEventListener('focus', function () { showTip(el, build); });
    el.addEventListener('blur', function () { if (tipFor === el) hideTip(); });
    if (!noTouchClick) el.addEventListener('click', function () { if (lastPtr === 'mouse') return; if (tipFor === el) hideTip(); else showTip(el, build); });
  }
  function tipRow(state, name, val) {
    return h('div', { class: 'tr' }, [h('i', { class: 'fill-' + state }), h('span', { text: name }), h('b', { text: val })]);
  }

  /* ---------- sameiginlegir byggingarkubbar ---------- */
  function segBar(parts, total, opt) {
    opt = opt || {};
    var vis = ORDER.filter(function (k) { return parts[k] > 0.04; });
    var el = h('div', { class: 'seg' + (opt.thin ? ' thin' : ''), role: 'group', 'aria-label': opt.label || 'Skipting' });
    vis.forEach(function (k) {
      var pc = total > 0 ? parts[k] / total * 100 : 0;
      var lab = ST[k].n + ': ' + fKlst(parts[k]) + ' klst (' + fPct(pc) + ')';
      var sg = h('span', { class: 'sg fill-' + k, style: '--v:' + parts[k], role: 'img', 'aria-label': lab, 'data-pc': fPct(pc) });
      if (!opt.thin) sg.appendChild(h('span', { class: 'sgl', text: fN(Math.round(pc), 0) + ' %' }));
      bindTip(sg, function (t) {
        add(t, h('div', { class: 'th', text: ST[k].n }));
        add(t, tipRow(k, fKlst(parts[k]) + ' klst', fPct(pc)));
        add(t, h('div', { class: 'tn', text: ST[k].d }));
      });
      el.appendChild(sg);
    });
    return el;
  }
  function fitLabels(root) {   // prentaðu hlutfall í blokk aðeins þegar það kemst fyrir
    Array.prototype.forEach.call(root.querySelectorAll('.seg .sg'), function (sg) {
      var l = sg.querySelector('.sgl'); if (l && l.offsetWidth + 4 > sg.clientWidth) l.parentNode.removeChild(l);
    });
  }
  function legend(parts, withVals) {
    var ul = h('ul', { class: 'leg' });
    ORDER.forEach(function (k) {
      if (parts && !(parts[k] > 0.04) && withVals !== 'all') return;
      ul.appendChild(h('li', null, [swatch(k), ico(ST[k].icon), h('span', { class: 'lt', text: ST[k].n }), withVals && parts ? h('span', { class: 'lv', text: fKlst(parts[k]) + ' klst' }) : null]));
    });
    return ul;
  }

  /* ---------- haus og tilkynningar ---------- */
  function renderHead() {
    var sub = empty($('#pg-sub')), d = S.data;
    if (d) {
      var gs = d.gs;
      var op = num(gs.opnar);
      add(sub, ['Hrá Tímavera til ', h('b', { text: fDM(gs.sidasti_dagur) }), ' · uppfært ', h('b', { text: fTime(d.raw.generated_at) || '—' }), op > 0 ? ' · ' + op + (op % 10 === 1 && op % 100 !== 11 ? ' opin stimplun' : ' opnar stimplanir') : '']);
    } else if (S.err) add(sub, 'Gögnin náðust ekki');
    else add(sub, 'Sæki gögn …');
    var slot = empty($('#yr-slot'));
    var years = []; for (var y = 2026; y <= Math.max(2026, CUR_YEAR); y++) years.push(y);
    if (years.indexOf(S.year) < 0) years.push(S.year);
    if (years.length > 1) {
      var sel = h('select', { class: 'yr', 'aria-label': 'Ár', onchange: function () { S.year = +sel.value; S.data = null; renderAll(); load(); } });
      years.forEach(function (yy) { sel.appendChild(h('option', { value: yy, text: yy, selected: yy === S.year })); });
      slot.appendChild(sel);
    } else slot.appendChild(h('span', { class: 'yr', text: String(S.year), 'aria-label': 'Ár ' + S.year }));
  }
  function renderNotice() {
    var n = empty($('#notice')), d = S.data; if (!d) return;
    var gs = d.gs, msgs = [];
    if (S.err) msgs.push('Endurhleðsla mistókst — sýni gögn sem voru sótt kl. ' + fTime(new Date(S.loadedAt).toISOString()) + '.');
    if (gs.sidast_sott) {
      var age = (Date.now() - new Date(gs.sidast_sott).getTime()) / 36e5;
      if (age > 24) msgs.push('Tímavera var síðast sótt ' + fDT(gs.sidast_sott) + ' — gögnin gætu verið gömul.');
    }
    msgs.forEach(function (m) { n.appendChild(h('div', { class: 'notice', role: 'status' }, [ico('i-alert'), h('span', { text: m })])); });
  }

  /* ---------- villur ---------- */
  function renderError() {
    var e = S.err, app = empty($('#app')), title, body, extra = [];
    if (e.kind === 'auth') {
      title = 'Skráðu þig inn í Brunahólf'; body = 'Síðan fær ekki gögnin án innskráningar. Skráðu þig inn og komdu svo aftur hingað.';
      extra.push(h('a', { class: 'btn', href: '/innskraning.html', target: EMBED ? '_top' : null, text: 'Skrá inn' }));
    } else if (e.kind === 'timeout') {
      title = 'Gögnin bárust ekki'; body = 'Þjónninn svaraði ekki innan 45 sekúndna. Reyndu að endurhlaða. Taki það aftur svona langan tíma þarf að skoða /api/verkkaupar.';
    } else if (e.kind === 'http') {
      title = 'Þjónninn svaraði með villu ' + e.status; body = 'Gögnin náðust ekki. Reyndu að endurhlaða. Haldi villan áfram er hún í þjóninum (/api/verkkaupar), ekki í tækinu þínu.';
    } else if (e.kind === 'shape' || e.kind === 'json') {
      title = 'Óvænt svar frá þjóninum'; body = 'Svarið vantar verk eða heildartölur. Reyndu að endurhlaða. Haldi þetta áfram þarf að skoða /api/verkkaupar?timavera_orukkad=1.';
    } else {
      title = 'Ekkert netsamband'; body = 'Beiðnin komst ekki til þjónsins. Athugaðu netsambandið og reyndu að endurhlaða.';
    }
    app.appendChild(h('section', { class: 'card msg', role: 'alert' }, [h('h2', { text: title }), h('p', { text: body }), h('div', null, extra.concat([h('button', { type: 'button', class: e.kind === 'auth' ? 'btn ghost' : 'btn', onclick: load, text: 'Endurhlaða' })]))]));
  }

  /* ---------- hetjan ---------- */
  function scrollToMx(filter) {
    S.filter = filter; S.limit = 9999; updateMatrix(true);
    var t = $('#fylki'); if (t) t.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
  }
  function heroEl(d) {
    var T = d.T, san = T.orukkad > 0.04, ath = T.athugun > 0.04 || d.nAth > 0;
    var card = h('section', { class: 'card hero' + (san ? ' has-oruk' : ''), id: 'hetja', 'aria-labelledby': 'h-hero' });
    add(card, h('h2', { class: 'hero-q', id: 'h-hero', text: 'Er eitthvað órukkað?' }));
    if (san) {
      add(card, h('p', { class: 'hero-fig' }, [h('span', { class: 'fn', text: fKlst(T.orukkad) }), h('span', { class: 'fu', text: 'klst órukkaðar' }), h('span', { class: 'fk', text: fKrS(d.krOruk) + ' án vsk' })]));
      add(card, h('p', { class: 'hero-line', text: 'Unnið í ' + verkOrd(d.nOruk) + ' án þess að tímarnir séu á drögum eða reikningi.' }));
    } else if (!ath) {
      add(card, h('div', { class: 'hero-ok' }, [ico('i-check'), h('p', { text: 'Ekkert órukkað — allar unnar klst eru á drögum eða reikningi.' })]));
    } else {
      add(card, h('p', { class: 'hero-fig' }, [h('span', { class: 'fn', text: '0' }), h('span', { class: 'fu', text: 'klst órukkaðar' })]));
      add(card, h('p', { class: 'hero-line', text: 'Ekkert verk er með unna tíma sem vantar bæði á drög og reikning. Verkin hér að neðan þarf samt að skoða.' }));
    }
    if (ath) {
      var inAth = d.verk.reduce(function (a, v) { return a + (v.urskurdur === 'thar_athugun' ? v._ath : 0); }, 0);
      var vir = isNum(d.krAth) && d.krAth > 0 ? ' (virði ' + fKrS(d.krAth) + ' án vsk)' : '';
      var line = Math.abs(T.athugun - inAth) < 0.05 || !d.nAth
        ? fKlst(T.athugun) + ' klst vantar á drög í ' + verkOrd(d.nAth) + vir + '.'
        : fKlst(T.athugun) + ' klst vantar á drög, þar af ' + fKlst(inAth) + ' klst í ' + verkOrd(d.nAth) + ' sem þarf að skoða' + vir + '.';
      add(card, h('div', { class: 'hero-ath' }, [ico('i-ask'), h('div', null, [
        h('p', null, [h('b', { text: 'Þarf að skoða: ' }), line]),
        h('p', { text: 'Tímar vantar á drög, en rukkað virði nær virði unninna tíma (t.d. fast verð eða eldri tímar). Hvert verk þarf að yfirfara sér.' })
      ])]));
    }
    if (window.TG && TG.gleymt) add(card, h('p', { class: 'hero-gl', id: 'gl-count', hidden: true }));
    var cta = h('div', { class: 'hero-cta' });
    if (san) cta.appendChild(h('button', { type: 'button', class: 'btn', onclick: function () { scrollToMx('orukkad'); }, text: 'Sjá órukkað í fylkinu' }));
    if (ath) cta.appendChild(h('button', { type: 'button', class: san ? 'btn ghost' : 'btn', onclick: function () { scrollToMx('thar_athugun'); }, text: 'Sjá það sem þarf að skoða' }));
    if (cta.firstChild) card.appendChild(cta);

    /* tall segmented bar: reikningshæfar klst skiptast í ≤ 6 parta */
    var parts = { rukkad: T.rukkad, drog: T.drog, samreiknad: T.samreiknad, athugun: T.athugun, orukkad: T.orukkad, igangi: T.igangi };
    var tot = sumP(parts) || 1;
    var sp = h('div', { class: 'hero-split' });
    add(sp, h('h3', null, ['Reikningshæfar klst ', h('span', { text: fKlst(T.rh) + ' klst' })]));
    add(sp, segBar(parts, tot, { label: 'Reikningshæfar klst eftir stöðu' }));
    add(sp, legend(parts, true));
    if (T.umfram > 0.04) add(sp, h('p', { class: 'seg-note', text: 'Auk þess er rukkað ' + fKlst(T.umfram) + ' klst umfram það sem Tímavera sýnir í mánuðunum (t.d. eldri tímar). Sú tala er ekki í röndinni.' }));
    card.appendChild(sp);
    return card;
  }

  /* ---------- flæðið ---------- */
  function flowEl(d) {
    var T = d.T, rh = T.rh || 1, pen = d.pen, hd = d.hd;
    var sec = h('section', { class: 'card', id: 'flaedi', 'aria-labelledby': 'h-flow' });
    add(sec, h('div', { class: 'sec-top' }, [h('div', null, [h('h2', { class: 'sec-h', id: 'h-flow', text: 'Frá unnum tímum til greiðslu' }), h('p', { class: 'sec-s', text: 'Hver áfangi sýnir það sem situr þar núna, sem hlutfall af reikningshæfum klst.' })])]));
    function stage(cls, label, val, unit, sub, pct, pctLabel) {
      var li = h('li', { class: 'stage ' + cls });
      add(li, h('span', { class: 'dot', 'aria-hidden': 'true' }));
      add(li, h('div', { class: 'sl', text: label }));
      add(li, h('div', { class: 'sv' }, [val, unit ? h('small', { text: ' ' + unit }) : null]));
      (Array.isArray(sub) ? sub : [sub]).forEach(function (t) { if (t) add(li, h('div', { class: 'ss', text: t })); });
      if (pct != null) add(li, h('div', { class: 'sp' }, [h('div', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: 'width:' + Math.max(0, Math.min(100, pct)).toFixed(1) + '%' })), h('span', { class: 'pc', text: pctLabel || fPct(pct) })]));
      return li;
    }
    var onInv = T.rukkad + T.samreiknad;
    var ol = h('ol', { class: 'flow' });
    ol.appendChild(stage('s-unn', 'Unnið í Tímaveru', fKlst(T.rh), 'klst', isNum(hd.virdi_unnid_net) ? 'virði ' + fKrS(hd.virdi_unnid_net) + ' án vsk' : '', 100));
    ol.appendChild(stage('s-drog', 'Í ósendum drögum', fKlst(T.drog), 'klst', pen && isNum(pen.osent_drog) ? [fKrS(pen.osent_drog) + ' með vsk í öllum ósendum drögum', 'líka föst verk'] : '', T.drog / rh * 100));
    ol.appendChild(stage('s-rukkad', 'Á reikningi', fKlst(onInv), 'klst', T.samreiknad > 0.04 ? 'þar af ' + fKlst(T.samreiknad) + ' klst samreiknaðar' : '', onInv / rh * 100));
    if (pen && isNum(pen.greitt) && isNum(pen.reikningsfaert) && pen.reikningsfaert > 0) {
      var gp = pen.greitt / pen.reikningsfaert * 100;
      ol.appendChild(stage('s-greitt', 'Greitt', fKrS(pen.greitt), 'með vsk', ['af ' + fKrS(pen.reikningsfaert) + ' reikningsfærðum · ' + fKrS(pen.ogreitt) + ' ógreitt', 'Allir reikningar ársins, líka föst verk'], gp, fPct(gp)));
    } else {
      ol.appendChild(stage('s-greitt', 'Greitt', h('span', { text: 'Ómælt' }), '', 'Peningagögnin (greitt og ógreitt) bárust ekki með svarinu.', null));
    }
    sec.appendChild(ol);

    var notes = h('ul', { class: 'flow-note' });
    var lead = h('li', { text: 'Utan flæðisins, ekki komið á drög eða reikning:' }); notes.appendChild(lead);
    if (T.orukkad > 0.04) notes.appendChild(h('li', null, [swatch('orukkad'), h('span', { text: fKlst(T.orukkad) + ' klst órukkaðar' + (d.nOruk ? ' í ' + verkOrd(d.nOruk) : '') })]));
    if (T.athugun > 0.04) notes.appendChild(h('li', null, [swatch('athugun'), h('span', { text: fKlst(T.athugun) + ' klst vantar á drög — þarf að skoða' + (d.nAth ? ' (' + d.nAth + ' verk)' : '') })]));
    if (T.igangi > 0.04) notes.appendChild(h('li', null, [swatch('igangi'), h('span', { text: fKlst(T.igangi) + ' klst í gangi (núverandi mánuður)' })]));
    if (notes.children.length === 1) { notes.appendChild(h('li', { text: 'Ekkert. Allar reikningshæfar klst eru á drögum eða reikningi.' })); }
    sec.appendChild(notes);

    var tiles = h('div', { class: 'tiles' });
    function tile(l, v, u, s) { return h('div', { class: 'tile' }, [h('div', { class: 'tl', text: l }), h('div', { class: 'tv' }, [v, u ? h('small', { text: ' ' + u }) : null])].concat((Array.isArray(s) ? s : [s]).map(function (t) { return t ? h('div', { class: 'ts', text: t }) : null; }))); }
    tiles.appendChild(tile('Allar klst í Tímaveru', T.alls != null ? fKlst(T.alls) : '—', 'klst', T.alls ? 'reikningshæft: ' + fPct(T.rh / T.alls * 100) : ''));
    tiles.appendChild(tile('Verk í Tímaveru', String(isNum(hd.verk_n) ? hd.verk_n : d.verk.length), '', d.nOruk + ' órukkað · ' + d.nAth + ' þarf að skoða'));
    tiles.appendChild(tile('Virði sem þarf að skoða', fKrS(d.krAth), '', 'tímar sem vantar á drög, án vsk'));
    // Ógreitt er óháð árinu (24.12.2026): sama tala og Skuldunautar. Annars stæði 0 kr 1. janúar.
    tiles.appendChild(pen && isNum(pen.ogreitt_alls) ? tile('Ógreitt', fKrS(pen.ogreitt_alls), '', ['Allir reikningar, öll ár · með vsk · sama tala og Skuldunautar', isNum(pen.ogreitt) && Math.abs(pen.ogreitt - pen.ogreitt_alls) >= 1 ? 'þar af gefið út ' + S.year + ': ' + fKrS(pen.ogreitt) : '', pen.banki_til ? 'banki lesinn til ' + fDM(pen.banki_til) : '']) : tile('Ógreitt', 'Ómælt', '', 'peningagögn vantar'));
    sec.appendChild(tiles);
    return sec;
  }

  /* ---------- mánaðarsúlur ---------- */
  function niceScale(v) {
    var raw = Math.max(v, 1) / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    var st = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p, n = Math.max(2, Math.ceil(v / st - 1e-9));
    return { step: st, n: n, max: st * n };
  }
  function monthTip(p, nu) {
    return function (t) {
      add(t, h('div', { class: 'th', text: mLong(p.m) + ' ' + p.m.slice(0, 4) + (p.m === nu ? ' · í gangi' : '') }));
      ORDER.forEach(function (k) { if (p[k] > 0.04) add(t, tipRow(k, ST[k].n, fKlst(p[k]) + ' klst')); });
      add(t, h('div', { class: 'tt' }, [h('span', { text: 'Samtals' }), h('span', { text: fKlst(p.total) + ' klst' })]));
    };
  }
  function monthsEl(d) {
    var sec = h('section', { class: 'card', id: 'manudir', 'aria-labelledby': 'h-man' });
    var tb = h('button', { type: 'button', class: 'btn ghost tbtn', 'aria-pressed': S.chart === 'table' ? 'true' : 'false', text: S.chart === 'table' ? 'Sýna sem súlur' : 'Sýna sem töflu', onclick: function () { S.chart = S.chart === 'table' ? 'bars' : 'table'; var n = monthsEl(d); sec.parentNode.replaceChild(n, sec); } });
    add(sec, h('div', { class: 'sec-top' }, [h('div', null, [h('h2', { class: 'sec-h', id: 'h-man', text: 'Tímar eftir mánuðum' }), h('p', { class: 'sec-s', text: 'Klst á reikningshæfum verkum. ' + (d.nu ? mLong(d.nu) + ' er í gangi.' : '') })]), tb]));
    var mt = d.mtot;
    if (S.chart === 'table') { sec.appendChild(monthsTable(d)); sec.appendChild(legend(null, null)); return sec; }
    var mx = Math.max.apply(null, mt.map(function (p) { return p.total; }).concat([1])), sc = niceScale(mx);
    var top = mt.reduce(function (a, p, i) { return p.total > mt[a].total ? i : a; }, 0);
    var wrap = h('div', { class: 'mc' + (S.intro && !REDUCED ? ' intro' : '') });
    var y = h('div', { class: 'mc-y', 'aria-hidden': 'true' });
    for (var i = 0; i <= sc.n; i++) y.appendChild(h('span', { style: 'bottom:' + (i / sc.n * 100) + '%', text: fN(sc.step * i, 0) }));
    var main = h('div', { class: 'mc-main' }), plot = h('div', { class: 'mc-plot' });
    for (var j = 0; j <= sc.n; j++) plot.appendChild(h('div', { class: 'mc-grid' + (j === 0 ? ' base' : ''), 'aria-hidden': 'true', style: 'bottom:' + (j / sc.n * 100) + '%' }));
    var cols = h('div', { class: 'mc-cols' }), colEls = [], tipFns = [];
    mt.forEach(function (p, idx) {
      var hp = p.total / sc.max * 100;
      var lastK = null; ORDER.forEach(function (k) { if (p[k] > 0.04) lastK = k; });
      var stack = h('span', { class: 'stack', style: '--h:' + hp.toFixed(2) + '%' });
      ORDER.forEach(function (k) { if (p[k] > 0.04) stack.appendChild(h('i', { class: 'fill-' + k + (k === lastK ? ' top' : ''), style: '--p:' + (p[k] / p.total * 100).toFixed(2) + '%' })); });
      var col = h('button', { type: 'button', class: 'mcol', 'aria-label': mLong(p.m) + (p.m === d.nu ? ' (í gangi)' : '') + ': ' + fKlst(p.total) + ' klst. ' + ORDER.filter(function (k) { return p[k] > 0.04; }).map(function (k) { return ST[k].n + ' ' + fKlst(p[k]); }).join(', ') }, [stack, idx === top && p.total > 0 ? h('span', { class: 'vtop', style: '--h:' + hp.toFixed(2) + '%', text: fKlst(p.total) + ' klst' }) : null]);
      bindTip(col, monthTip(p, d.nu), true);
      colEls.push(col); tipFns.push(monthTip(p, d.nu));
      cols.appendChild(col);
    });
    function pick(ev) {   // snerting: x-ið finnur súluna, líka á milli súlna og þegar fingur strýkst yfir
      var r = cols.getBoundingClientRect(), i = Math.max(0, Math.min(colEls.length - 1, Math.floor((ev.clientX - r.left) / r.width * colEls.length)));
      if (tipFor !== colEls[i]) showTip(colEls[i], tipFns[i]);
    }
    cols.addEventListener('pointerdown', function (ev) { if (ev.pointerType !== 'mouse') pick(ev); });
    cols.addEventListener('pointermove', function (ev) { if (ev.pointerType !== 'mouse' && ev.buttons) pick(ev); });
    plot.appendChild(cols); main.appendChild(plot);
    var lab = h('div', { class: 'mc-lab', 'aria-hidden': 'true' });
    mt.forEach(function (p) { lab.appendChild(h('span', { class: p.m === d.nu ? 'nu' : '' }, [h('span', { class: 'm1', text: MON3[mIdx(p.m)].charAt(0) }), h('span', { class: 'm3', text: MON3[mIdx(p.m)] })])); });
    main.appendChild(lab);
    wrap.appendChild(y); wrap.appendChild(main); sec.appendChild(wrap);
    sec.appendChild(legend(null, null));
    if (S.intro) setTimeout(function () { wrap.classList.remove('intro'); }, 900);
    return sec;
  }
  function monthsTable(d) {
    var wrap = h('div', { class: 'tbl-wrap' });
    var cols = ['Unnið'].concat(ORDER.map(function (k) { return ST[k].n; }));
    var t = h('table', { class: 'tbl rsp' });
    add(t, h('caption', { class: 'sr', text: 'Klst á reikningshæfum verkum eftir mánuðum og stöðu' }));
    var thead = h('thead', null), hr = h('tr', null);
    hr.appendChild(h('th', { scope: 'col', text: 'Mánuður' }));
    cols.forEach(function (c) { hr.appendChild(h('th', { scope: 'col', text: c })); });
    thead.appendChild(hr); t.appendChild(thead);
    var tb = h('tbody', null), tot = { total: 0 }; ORDER.forEach(function (k) { tot[k] = 0; });
    d.mtot.forEach(function (p) {
      var tr = h('tr', { role: 'row', class: p.m === d.nu ? 'nu' : '' });
      tr.appendChild(h('th', { scope: 'row', text: mLong(p.m) + (p.m === d.nu ? ' (í gangi)' : '') }));
      tr.appendChild(h('td', { role: 'cell', 'data-l': 'Unnið', text: p.total > 0 ? fKlst(p.total) : '—' }));
      ORDER.forEach(function (k) { tr.appendChild(h('td', { role: 'cell', 'data-l': ST[k].n, 'data-z': p[k] > 0.04 ? null : '1', text: p[k] > 0.04 ? fKlst(p[k]) : '—' })); tot[k] += p[k]; });
      tot.total += p.total; tb.appendChild(tr);
    });
    t.appendChild(tb);
    var tf = h('tfoot', null), fr = h('tr', null);
    fr.appendChild(h('td', { role: 'cell', text: 'Samtals' })); fr.appendChild(h('td', { role: 'cell', 'data-l': 'Unnið', text: fKlst(tot.total) }));
    ORDER.forEach(function (k) { fr.appendChild(h('td', { role: 'cell', 'data-l': ST[k].n, 'data-z': tot[k] > 0.04 ? null : '1', text: tot[k] > 0.04 ? fKlst(tot[k]) : '—' })); });
    tf.appendChild(fr); t.appendChild(tf);
    /* display:grid á símum fellir töflumerkinguna í sumum vöfrum: hlutverkin eru sett skýrt */
    t.setAttribute('role', 'table');
    [['thead,tbody,tfoot', 'rowgroup'], ['tr', 'row'], ['th[scope=col]', 'columnheader'], ['th[scope=row]', 'rowheader'], ['td', 'cell']].forEach(function (x) { Array.prototype.forEach.call(t.querySelectorAll(x[0]), function (e) { e.setAttribute('role', x[1]); }); });
    wrap.appendChild(t); return wrap;
  }

  /* ---------- verkstaða-fylkið ---------- */
  function visibleVerk(ignoreUrsk) {
    var d = S.data, q = norm(S.q);
    return d.verk.filter(function (v) {
      if (!ignoreUrsk && S.filter !== 'all' && v.urskurdur !== S.filter) return false;
      if (S.flokkur !== 'all' && v.flokkur !== S.flokkur) return false;
      if (q && v._search.indexOf(q) < 0) return false;
      return true;
    });
  }
  function cellEl(v, m) {
    var c = v.manudir[m], td = h('td', { class: 'mc-c', 'data-m': m });
    if (!c || num(c.klst) <= 0) { td.appendChild(h('span', { class: 'c e' }, h('span', { class: 'sr', text: mLong(m) + ': engir tímar' }))); return td; }
    var p = partsOf(v, c), st = stateOf(p) || 'rukkad';
    var el = h('span', { class: 'c f-' + st });
    if (st === 'blanda') {
      var tot = sumP(p), acc = 0, stops = [];
      ORDER.forEach(function (k) { if (p[k] > 0.04) { var w = p[k] / tot * 100; stops.push('var(' + CSSVAR[k] + ') ' + acc.toFixed(1) + '% ' + (acc + w).toFixed(1) + '%'); acc += w; } });
      el.style.setProperty('--g', 'linear-gradient(90deg,' + stops.join(',') + ')');
      el.appendChild(h('span', { class: 'bn', text: fCell(c.klst) }));
      el.appendChild(h('span', { class: 'sr', text: mLong(m) + ': blandað. ' + ORDER.filter(function (k) { return p[k] > 0.04; }).map(function (k) { return ST[k].n + ' ' + fKlst(p[k]) + ' klst'; }).join(', ') }));
    } else {
      el.appendChild(ico(ST[st].icon)); el.appendChild(h('span', { text: fCell(c.klst) }));
      el.appendChild(h('span', { class: 'sr', text: mLong(m) + ': ' + ST[st].n.toLowerCase() + ', ' + fKlst(c.klst) + ' klst' }));
    }
    td.appendChild(el); return td;
  }
  function groupHead(ursk, n, d) {
    var u = URSK[ursk], k = ursk === 'thar_athugun' ? 'athugun' : ursk;
    var t = h('tr', { class: 'gt-row' }, h('th', { colspan: String(d.months.length + 2), scope: 'colgroup' }, h('span', { class: 'gt-in' }, [ico(u.icon, 'k-' + k), h('span', { text: u.n }), h('span', { class: 'gn', text: String(n) })])));
    var r = h('tr', { class: 'mh-row' });
    r.appendChild(h('th', { class: 'vh0', scope: 'col' }, h('span', { class: 'sr', text: 'Verk' })));
    d.months.forEach(function (m) { r.appendChild(h('th', { class: 'mh' + (m === d.nu ? ' nu' : ''), scope: 'col', 'data-m': m, 'aria-label': mLong(m) + (m === d.nu ? ' (í gangi)' : ''), text: MON3[mIdx(m)] })); });
    r.appendChild(h('th', { class: 'sh', scope: 'col', text: 'Samt.' }));
    return [t, r];
  }
  function rowEl(v) {
    var d = S.data, u = URSK[v.urskurdur];
    var tr = h('tr', { class: 'rw' + (S.openI === v._i ? ' open' : ''), 'data-i': v._i });
    var btn = h('button', { type: 'button', class: 'vn', 'aria-haspopup': 'dialog', 'aria-label': v.verk + (v.kunni ? ', ' + v.kunni : '') + ', ' + u.n.toLowerCase() + '. Opna upplýsingar.' }, [h('span', { class: 'vt', text: v.verk, title: v.verk }), v.kunni ? h('span', { class: 'vk', text: v.kunni }) : null]);
    tr.appendChild(h('th', { class: 'vh', scope: 'row' }, btn));
    d.months.forEach(function (m) { tr.appendChild(cellEl(v, m)); });
    tr.appendChild(h('td', { class: 'sm', text: fKlst(v.klst) }));
    return tr;
  }
  function matrixSection(d) {
    var sec = h('section', { class: 'card', id: 'fylki', 'aria-labelledby': 'h-fylki' });
    add(sec, h('div', { class: 'sec-top' }, [h('div', null, [h('h2', { class: 'sec-h', id: 'h-fylki', text: 'Verkstaða eftir mánuðum' }), h('p', { class: 'sec-s', text: 'Eitt verk á línu, einn mánuður í dálki. Vandinn er efst. Smelltu á línu til að opna verkið.' })]), h('span', { class: 'mx-count', id: 'mx-count', 'aria-live': 'polite' })]));
    var bar = h('div', { class: 'mx-bar' }), chips = h('div', { class: 'chips', id: 'mx-chips', role: 'group', 'aria-label': 'Sía eftir stöðu' });
    bar.appendChild(chips);
    var fl = h('select', { class: 'fld', id: 'mx-fl', 'aria-label': 'Flokkur', onchange: function () { S.flokkur = fl.value; S.limit = 20; updateMatrix(); } });
    fl.appendChild(h('option', { value: 'all', text: 'Allir flokkar' }));
    var seen = {}; d.verk.forEach(function (v) { if (v.flokkur && !seen[v.flokkur]) { seen[v.flokkur] = 1; fl.appendChild(h('option', { value: v.flokkur, text: FLOKKUR[v.flokkur] || v.flokkur })); } });
    fl.value = S.flokkur;
    var q = h('input', { class: 'fld', id: 'mx-q', type: 'search', placeholder: 'Leita eftir verki eða kúnna', 'aria-label': 'Leita eftir verki eða kúnna', autocomplete: 'off', value: S.q, oninput: function () { S.q = q.value; S.limit = 20; updateMatrix(); } });
    bar.appendChild(h('div', { class: 'mx-find' }, [h('div', { class: 'srch' }, [ico('i-search'), q]), fl]));
    sec.appendChild(bar);
    sec.appendChild(h('p', { class: 'mx-hint' }, [ico('i-swipe'), h('span', { text: 'Strjúktu til hliðar til að sjá alla mánuði.' })]));
    sec.appendChild(h('div', { id: 'mx-host' }));
    return sec;
  }
  function updateMatrix(rebuildChips) {
    var d = S.data; if (!d) return;
    var chips = $('#mx-chips'); if (!chips) return;
    /* chips: teljarar fylgja leit og flokki, ekki stöðunni sjálfri */
    var base = visibleVerk(true), cnt = {}; base.forEach(function (v) { cnt[v.urskurdur] = (cnt[v.urskurdur] || 0) + 1; });
    var hasIg = d.verk.some(function (v) { return v.urskurdur === 'igangi'; });
    empty(chips);
    FILTERS.forEach(function (f) {
      if (f[0] === 'igangi' && !hasIg) return;
      var n = f[0] === 'all' ? base.length : (cnt[f[0]] || 0);
      var b = h('button', { type: 'button', class: 'chip', 'aria-pressed': S.filter === f[0] ? 'true' : 'false', onclick: function () { S.filter = f[0]; S.limit = 20; updateMatrix(); } }, [f[1], ' ', h('span', { class: 'n', text: String(n) })]);
      chips.appendChild(b);
    });
    var host = empty($('#mx-host')), rows = visibleVerk(false);
    var more = rows.length;
    $('#mx-count').textContent = rows.length + ' af ' + d.verk.length + ' verkum';
    if (!rows.length) {
      host.appendChild(h('div', { class: 'mx-wrap' }, h('div', { class: 'mx-empty' }, [h('p', { text: 'Engin verk passa við þessa síu.' }), h('button', { type: 'button', class: 'btn ghost', text: 'Hreinsa síur', onclick: function () { S.filter = 'all'; S.q = ''; S.flokkur = 'all'; var qi = $('#mx-q'); if (qi) qi.value = ''; var fi = $('#mx-fl'); if (fi) fi.value = 'all'; updateMatrix(); } })])));
      return;
    }
    var lim = (S.q || S.filter !== 'all' || S.flokkur !== 'all') ? 9999 : S.limit;
    var shown = rows.slice(0, lim);
    var wrap = h('div', { class: 'mx-wrap' }), sc = h('div', { class: 'mx-sc', tabindex: '-1' }), table = h('table', { class: 'mx' });
    add(table, h('caption', { class: 'sr', text: 'Verkstaða eftir verkum og mánuðum. Hólf sýna klst; staðan kemur fram í tákni, texta og lit.' }));
    var cg = h('colgroup'); cg.appendChild(h('col', { class: 'cv' })); for (var ci = 0; ci < d.months.length; ci++) cg.appendChild(h('col', { class: 'cm' })); cg.appendChild(h('col', { class: 'cs' })); table.appendChild(cg);
    var groups = {}, order = [];
    shown.forEach(function (v) { if (!groups[v.urskurdur]) { groups[v.urskurdur] = []; order.push(v.urskurdur); } groups[v.urskurdur].push(v); });
    order.forEach(function (u, gi) {
      var tb = h('tbody'); groupHead(u, rows.filter(function (v) { return v.urskurdur === u; }).length, d).forEach(function (r) { tb.appendChild(r); });
      groups[u].forEach(function (v) { tb.appendChild(rowEl(v)); });
      table.appendChild(tb);
    });
    sc.appendChild(table); wrap.appendChild(sc);
    if (shown.length < rows.length) {
      wrap.appendChild(h('div', { class: 'mx-more' }, [
        h('button', { type: 'button', class: 'btn ghost', text: 'Sýna fleiri (' + (rows.length - shown.length) + ' eftir)', onclick: function () { S.limit += 20; updateMatrix(); } }),
        h('button', { type: 'button', class: 'btn ghost', text: 'Sýna öll ' + rows.length, onclick: function () { S.limit = 9999; updateMatrix(); } })
      ]));
    }
    host.appendChild(wrap);
    function upd() {
      S.mxLeft = sc.scrollLeft;
      wrap.classList.toggle('scrolled', sc.scrollLeft > 2);
      wrap.classList.toggle('more-l', sc.scrollLeft > 2);
      wrap.classList.toggle('more-r', sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 2);
    }
    sc.addEventListener('scroll', upd, { passive: true });
    table.addEventListener('click', function (e) {
      var tr = e.target.closest ? e.target.closest('tr.rw') : null; if (!tr) return;
      var td = e.target.closest('td.mc-c'), btn = tr.querySelector('.vn');
      openDrawer(+tr.getAttribute('data-i'), td ? td.getAttribute('data-m') : null, btn);
    });
    /* skrunið byrjar í janúar (vandinn býr í liðnum mánuðum) og heldur stöðu þegar síur teikna töfluna upp á nýtt */
    if (sc.scrollWidth > sc.clientWidth + 2) {
      if (S.mxLeft != null) sc.scrollLeft = S.mxLeft;
      else {
        var vh = table.querySelector('.vh'), mh = table.querySelector('th.mh');
        if (vh && mh) {
          var nv = Math.max(1, Math.floor((sc.clientWidth - vh.offsetWidth) / mh.offsetWidth)), W = { orukkad: 6, athugun: 3, drog: 2, igangi: 1.5, rukkad: .4, samreiknad: .4 };
          var wt = d.months.map(function (m) {
            return shown.reduce(function (a, v) { var c = v.manudir[m]; if (!c || num(c.klst) <= 0) return a; var p = partsOf(v, c); return a + ORDER.reduce(function (b, k) { return b + (p[k] > 0.04 ? (W[k] || 0) : 0); }, 0); }, 0);
          });
          var best = 0, bw = -1;
          for (var st = 0; st + nv <= d.months.length; st++) { var sw = 0; for (var q = st; q < st + nv; q++) sw += wt[q]; if (sw > bw + 1e-9) { bw = sw; best = st; } }
          sc.scrollLeft = best * mh.offsetWidth;
        }
      }
    }
    upd();
  }

  /* ---------- annað í Tímaveru ---------- */
  function otherEl(d) {
    var ka = d.hd.klst_annad || {}, T = d.T;
    var rows = d.annad.filter(function (a) { return num(a.klst) > 0; }).sort(function (a, b) { return num(b.klst) - num(a.klst); });
    if (!rows.length) rows = Object.keys(ka).filter(function (k) { return num(ka[k]) > 0; }).map(function (k) { return { heiti: k, klst: ka[k] }; });   // án annad[]: lykillinn sjálfur, ekki giskað á heiti
    var annadSum = Object.keys(ka).reduce(function (a, k) { return a + num(ka[k]); }, 0) || rows.reduce(function (a, r) { return a + num(r.klst); }, 0);
    var sec = h('section', { class: 'card oth', id: 'annad', 'aria-labelledby': 'h-ann' });
    add(sec, h('div', { class: 'sec-top' }, [h('div', null, [h('h2', { class: 'sec-h', id: 'h-ann', text: 'Annað í Tímaveru' }), h('p', { class: 'sec-s', text: 'Tímar sem eru ekki reikningshæfir verkkaupar. Hér svo heildin stemmi.' })])]));
    if (T.alls != null) {
      var diff = T.alls - T.rh - annadSum;
      add(sec, h('p', { class: 'oth-eq' }, [h('b', { text: fKlst(T.alls) + ' klst' }), ' í Tímaveru alls = ', h('b', { text: fKlst(T.rh) }), ' reikningshæft + ', h('b', { text: fKlst(annadSum) }), ' annað' + (Math.abs(diff) > 0.5 ? ' (munur ' + fKlst(diff) + ' klst óflokkaður)' : '') + '.']));
    }
    var mx = Math.max.apply(null, rows.map(function (r) { return num(r.klst); }).concat([1])), ul = h('ul', { class: 'oth-l' });
    rows.forEach(function (r) {
      ul.appendChild(h('li', { class: 'oth-r' }, [h('span', { class: 'on', text: r.heiti || r.flokkur || '' }), h('span', { class: 'ov', text: fKlst(r.klst) + ' klst' }), h('span', { class: 'ob', 'aria-hidden': 'true' }, h('i', { style: 'width:' + (num(r.klst) / mx * 100).toFixed(1) + '%' }))]));
    });
    sec.appendChild(ul);
    return sec;
  }

  /* ---------- fótur: skýringarnar eru í timagangur.html, hér aðeins gagnastöðulínan ---------- */
  function footMeta(d) {
    var gs = d.gs, p = ['Gagnastaða: ' + (isNum(gs.faerslur) ? fN(gs.faerslur, 0) + ' færslur' : 'færslur ómældar')];
    if (gs.fyrsti_dagur) p.push('fyrsti dagur ' + fDate(gs.fyrsti_dagur));
    if (gs.sidasti_dagur) p.push('síðasti dagur ' + fDate(gs.sidasti_dagur));
    if (isNum(gs.horfnar)) p.push('horfnar færslur (Tímavera skilar þeim ekki lengur): ' + gs.horfnar);
    if (gs.sidast_sott) p.push('Tímavera sótt ' + fDT(gs.sidast_sott));
    if (d.raw.generated_at) p.push('reiknað ' + fDT(d.raw.generated_at));
    $('#fot-meta').textContent = p.join(' · ') + '.';
  }

  /* ---------- skúffan ---------- */
  var DR = { opener: null };
  function kvRow(state, label, val, sub, small) {
    return h('li', null, [state ? swatch(state, 'sw') : null, h('span', { class: 'kl' }, [label, small ? h('small', { text: small }) : null]), h('span', { class: 'kvv' }, [val, sub ? h('small', { text: sub }) : null])]);
  }
  function openDrawer(i, month, opener) {
    var d = S.data; if (!d) return;
    var v = d.verk[i]; if (!v) return;
    hideTip(); S.openI = i; DR.opener = opener || null;
    var u = URSK[v.urskurdur];
    $('#dr-title').textContent = v.verk;
    $('#dr-sub').textContent = v.kunni || 'Enginn kúnni skráður';
    var body = empty($('#dr-body'));
    /* flokkur, taxti, fast verð */
    var chips = h('div', { class: 'dr-chips' });
    if (v.flokkur) chips.appendChild(h('span', { class: 'pill', text: FLOKKUR[v.flokkur] || v.flokkur }));
    if (isNum(v.taxti)) chips.appendChild(h('span', { class: 'pill', text: 'Taxti ' + fN(v.taxti, 0) + ' kr/klst' }));
    if (isNum(v.fast_verd)) chips.appendChild(h('span', { class: 'pill', text: 'Fast verð ' + fKr(v.fast_verd) }));
    body.appendChild(chips);
    /* úrskurður */
    var big = v.urskurdur === 'orukkad' ? 'Órukkað: ' + fKlst(v.orukkad) + ' klst' + (v._krOruk != null ? ' · ' + fKrS(v._krOruk) + ' án vsk' : '')
      : v.urskurdur === 'thar_athugun' ? 'Þarf að skoða: ' + fKlst(v.orukkad) + ' klst vantar á drög' + (v._krMiss != null ? ' · ' + fKrS(v._krMiss) + ' án vsk' : '') : u.n;
    body.appendChild(h('div', { class: 'verdict k-' + v.urskurdur }, [ico(u.icon), h('h3', { text: big }), h('p', { text: u.t })]));
    /* tímar */
    var p = { rukkad: v.rukkad, drog: v.drog, samreiknad: v.samreiknad, athugun: v._ath, orukkad: v._oruk, igangi: v.igangi };
    var tm = h('div', null, [h('h3', { class: 'dr-h', text: 'Tímar' })]);
    tm.appendChild(segBar(p, sumP(p) || 1, { thin: true, label: 'Tímar verks eftir stöðu' }));
    var kv = h('ul', { class: 'kv big' });
    kv.appendChild(kvRow(null, h('b', { text: 'Unnið alls' }), h('b', { text: fKlst(v.klst) + ' klst' })));
    ORDER.forEach(function (k) { if (p[k] > 0.04) kv.appendChild(kvRow(k, ST[k].n, fKlst(p[k]) + ' klst', fPct(p[k] / (v.klst || 1) * 100))); });
    if (v.umfram > 0.04) kv.appendChild(kvRow(null, 'Rukkað umfram Tímaveru', fKlst(v.umfram) + ' klst', null, 'eldri tímar eða meira en Tímavera sýnir'));
    tm.appendChild(kv); body.appendChild(tm);
    /* virði */
    var vi = v.virdi, vv = h('div', null, [h('h3', { class: 'dr-h', text: 'Virði' })]), kv2 = h('ul', { class: 'kv' });
    if (isNum(vi.unnid_net)) kv2.appendChild(kvRow(null, 'Virði unninna tíma', fKr(vi.unnid_net), 'án vsk'));
    if (v._krMiss != null && v.orukkad > 0.04) kv2.appendChild(kvRow(null, v.urskurdur === 'orukkad' ? 'Virði órukkaðra tíma' : 'Virði tíma sem vantar á drög', fKr(v._krMiss), 'án vsk'));
    if (isNum(vi.drog_net) && vi.drog_net > 0) kv2.appendChild(kvRow(null, 'Í ósendum drögum', fKr(vi.drog_net), 'án vsk'));
    if (isNum(vi.rukkad_net)) kv2.appendChild(kvRow(null, 'Á reikningum verksins', fKr(vi.rukkad_net), 'án vsk', 'getur náð yfir efni og eldri tíma'));
    if (isNum(v.fast_verd)) kv2.appendChild(kvRow(null, 'Fast verð', fKr(v.fast_verd)));
    vv.appendChild(kv2);
    if (isNum(vi.hlutfall)) {
      vv.appendChild(h('p', { class: 'dr-note', text: 'Rukkað og í drögum samtals er ' + fPct(vi.hlutfall * 100) + ' af virði unninna tíma.' }));
      vv.appendChild(h('div', { class: 'meter', 'aria-hidden': 'true' }, h('i', { style: 'width:' + Math.max(0, Math.min(100, vi.hlutfall * 100)) + '%' })));
    }
    body.appendChild(vv);
    /* reikningar */
    var rk = h('div', null, [h('h3', { class: 'dr-h', text: 'Reikningar á verkið' })]);
    if (!v.reikningar.length) rk.appendChild(h('p', { class: 'dr-note', text: 'Engir reikningar á þetta verk í ár.' }));
    else {
      var tb = h('tbody');
      v.reikningar.forEach(function (r) {
        tb.appendChild(h('tr', null, [h('td', { text: r.nr }), h('td', { text: fDate(r.dags) }), h('td', { class: 'r', text: fKr(r.upphaed), title: isNum(r.hlutur) && r.hlutur < 1 ? 'Nær yfir áramót: ' + fPct(r.hlutur * 100) + ' tilheyra ' + S.year : null }), h('td', null, h('span', { class: 'st ' + (r.greitt ? 'ok' : 'no') }, [ico(r.greitt ? 'i-check' : 'i-clock'), r.greitt ? 'Greitt' : 'Ógreitt']))]));
      });
      var tbl = h('table', { class: 'inv' }, [h('thead', null, h('tr', null, [h('th', { text: 'Nr.' }), h('th', { text: 'Dags.' }), h('th', { class: 'r', text: 'Upphæð' }), h('th', { text: 'Staða' })])), tb]);
      rk.appendChild(h('div', { class: 'inv-w' }, tbl));
    }
    body.appendChild(rk);
    /* athugasemdir */
    if (v.athugasemdir.length) {
      var ul = h('ul', { class: 'notes' }); v.athugasemdir.forEach(function (a) { ul.appendChild(h('li', { text: a })); });
      body.appendChild(h('div', null, [h('h3', { class: 'dr-h', text: 'Athugasemdir' }), ul]));
    }
    /* mánuðir */
    var ml = h('ul', { class: 'mlist' }), hit = null;
    d.months.forEach(function (m) {
      var c = v.manudir[m]; if (!c || num(c.klst) <= 0) return;
      var pc = partsOf(v, c), st = stateOf(pc) || 'rukkad';
      var li = h('li', { class: m === month ? 'hl' : '', 'data-m': m });
      add(li, h('span', { class: 'mn', text: mLong(m) + (m === d.nu ? ' (í gangi)' : '') }));
      add(li, h('span', { class: 'mv', text: fKlst(c.klst) + ' klst' }));
      var ms = h('div', { class: 'ms' }, h('span', { class: 'st' }, [ico(ST[st].icon), ST[st].n]));
      if (st === 'blanda') ORDER.forEach(function (k) { if (pc[k] > 0.04) ms.appendChild(h('span', { class: 'st' }, [swatch(k, 'sw'), ST[k].n + ' ' + fKlst(pc[k])])); });
      li.appendChild(ms);
      if (c.athugasemd) li.appendChild(h('div', { class: 'ma', text: c.athugasemd }));
      if (m === month) hit = li;
      ml.appendChild(li);
    });
    body.appendChild(h('div', null, [h('h3', { class: 'dr-h', text: 'Mánuðir' }), ml]));
    /* sýna */
    var dr = $('#drawer'); dr.hidden = false; D.documentElement.classList.add('dr-open');
    var pg = $('#page'); if ('inert' in pg) pg.inert = true;
    var pn = $('#drawer-pn'); body.scrollTop = 0;
    pn.focus({ preventScroll: true });
    if (hit) setTimeout(function () { hit.scrollIntoView({ block: 'center' }); }, 60);
    Array.prototype.forEach.call(D.querySelectorAll('tr.rw.open'), function (r) { r.classList.remove('open'); });
    var row = D.querySelector('tr.rw[data-i="' + i + '"]'); if (row) row.classList.add('open');
  }
  function closeDrawer() {
    var dr = $('#drawer'); if (dr.hidden) return;
    dr.hidden = true; D.documentElement.classList.remove('dr-open');
    var pg = $('#page'); if ('inert' in pg) pg.inert = false;
    S.openI = null; Array.prototype.forEach.call(D.querySelectorAll('tr.rw.open'), function (r) { r.classList.remove('open'); });
    var o = DR.opener; DR.opener = null;
    if (o && D.contains(o)) o.focus({ preventScroll: true });
  }

  /* ---------- samsetning ---------- */
  function renderAll() {
    renderHead(); renderNotice();
    var app = empty($('#app')); app.setAttribute('aria-busy', 'false');
    $('#fotur').hidden = !S.data || !S.data.verk.length;
    if (!S.data) { if (S.err) renderError(); else app.appendChild(h('section', { class: 'card load' }, h('p', { text: 'Sæki ganginn …' }))); return; }
    var d = S.data;
    if (!d.verk.length) {
      app.appendChild(h('section', { class: 'card msg' }, [h('h2', { text: 'Engin verk í Tímaveru ' + S.year }), h('p', { text: 'Svarið var tómt. Veldu annað ár eða reyndu að endurhlaða.' })]));
      return;
    }
    app.appendChild(heroEl(d)); if (window.TG && TG.gleymt) app.appendChild(TG.gleymt.render(d)); app.appendChild(flowEl(d)); app.appendChild(monthsEl(d));
    app.appendChild(matrixSection(d)); app.appendChild(otherEl(d)); footMeta(d);
    updateMatrix(); fitLabels(app);
    S.intro = false;
  }

  function init() {
    tip = $('#tip');
    $('#btn-refresh').addEventListener('click', load);
    $('#dr-close').addEventListener('click', closeDrawer);
    $('#drawer').addEventListener('click', function (e) { if (e.target.hasAttribute && e.target.hasAttribute('data-close')) closeDrawer(); });
    D.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (!$('#drawer').hidden) closeDrawer(); else hideTip(); }
      if (e.key === 'Tab' && !$('#drawer').hidden) {   // varalag ef inert styður ekki
        var f = $('#drawer-pn').querySelectorAll('button,a[href],input,select,[tabindex="0"]'); if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (D.activeElement === first || D.activeElement === $('#drawer-pn'))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && D.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    D.addEventListener('pointerdown', function (e) { if (tipFor && !(e.target.closest && (e.target.closest('.mcol') || e.target.closest('.sg')))) hideTip(); });
    window.addEventListener('scroll', hideTip, { passive: true });
    var lastW = window.innerWidth, rsz = null;
    window.addEventListener('resize', function () {
      hideTip(); if (window.innerWidth === lastW) return; lastW = window.innerWidth;
      clearTimeout(rsz); rsz = setTimeout(function () {   // hlutfallsmerki í röndinni miðast við breidd blokkanna
        var old = $('#hetja'); if (old && S.data) { var n = heroEl(S.data); old.parentNode.replaceChild(n, old); fitLabels(n); if (window.TG && TG.gleymt) TG.gleymt.updateCounter(); }
      }, 200);
    });
    renderHead(); load();
  }
  window.TG = { S: S, h: h, add: add, ico: ico, empty: empty, $: $, num: num, isNum: isNum, fN: fN, fKlst: fKlst, fKr: fKr, fKrS: fKrS, fDate: fDate, fDT: fDT, mLong: mLong, norm: norm, verkOrd: verkOrd, openDrawer: openDrawer, REDUCED: REDUCED, EMBED: EMBED };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init); else init();
})();
