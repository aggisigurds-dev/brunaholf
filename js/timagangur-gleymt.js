/* timagangur-gleymt.js — „Mögulega gleymt“ á timagangur.html.
 * Ábendingarnar eru búnar til hér á biðlaranum úr verk[].manudir (hólf) — engin ný gögn frá /api/verkkaupar.
 * Staða hverrar ábendingar (yfirfarið / sent í Drög-stöð) lifir á þjóninum: /api/timagangur-merki, ekki í localStorage,
 * svo hún er eins á öllum vélum. Ekkert fer út úr húsi og engin krafa verður til hér: „Senda í Drög-stöð“ býr til punkt.
 * Fær verkfærin frá js/timagangur.js gegnum window.TG (verður að hlaðast á eftir henni).
 */
(function () {
  'use strict';
  var T = window.TG; if (!T) return;
  var h = T.h, add = T.add, ico = T.ico, empty = T.empty, $ = T.$, num = T.num, isNum = T.isNum;
  var API = '/api/timagangur-merki';

  var FL = {
    orukkad: { n: 'Órukkað', icon: 'i-alert', d: 'Unnið en hvorki á drögum né reikningi.' },
    athugun: { n: 'Þarf að skoða', icon: 'i-ask', d: 'Tímar vantar á drög, þarf að skoða.' },
    drog: { n: 'Gömul drög', icon: 'i-doc', d: 'Ósend drög sem hafa legið lengi.' },
    engin_drog: { n: 'Í gangi án draga', icon: 'i-clock', d: 'Núverandi mánuður: engin drög til enn.' }
  };
  var CHIPS = [['all', 'Allt óafgreitt'], ['orukkad', 'Órukkað'], ['athugun', 'Þarf að skoða'], ['drog', 'Gömul drög'], ['engin_drog', 'Í gangi án draga'], ['afgreitt', 'Yfirfarið/Sent']];
  var M = { map: {}, err: null };                       // merki af þjóninum: lykill → { stada, athugasemd, af, updated_at, … }
  var G = { filter: 'all', q: '', limit: 10, stay: {}, form: null, note: {}, busy: {}, errs: {}, msg: {}, focus: null, el: null, cache: null };

  /* ---------- þjónn ---------- */
  function errText(status, j) {
    if (j && typeof j.error === 'string' && j.error) return j.error;
    return status === 401 || status === 403 ? 'Skráðu þig inn í Brunahólf.' : 'Þjónninn svaraði með villu ' + status + '.';
  }
  function parse(r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (!r.ok) { var e = new Error(errText(r.status, j)); e.http = true; throw e; }
      return j;
    });
  }
  function down() { var e = new Error('Netsamband rofnaði — ekkert var vistað.'); e.http = true; throw e; }
  function load() {                                     // bregst aldrei: villan er geymd í M.err og sýnd í hlutanum
    return fetch(API, { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } })
      .then(parse, down)
      .then(function (j) {
        var map = {}; (j && Array.isArray(j.merki) ? j.merki : []).forEach(function (m) { if (m && m.lykill) map[m.lykill] = m; });
        M.map = map; M.err = null;
      })
      .catch(function (e) { M.err = (e && e.message) || 'Óþekkt villa.'; })
      .then(function () { G.stay = {}; G.form = null; G.busy = {}; G.errs = {}; G.msg = {}; });
  }
  function post(body) {
    return fetch(API, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
      .then(parse, down);
  }

  /* ---------- ábendingar úr hólfum ---------- */
  function prevMonth(m) { var y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1; if (mo < 1) { y--; mo = 12; } return y + '-' + (mo < 10 ? '0' : '') + mo; }
  function items(d) {
    if (G.cache && G.cache.d === d) return G.cache.list;
    var out = [], thr = d.nu ? prevMonth(d.nu) : null;
    d.verk.forEach(function (v) {
      var t = isNum(v.taxti) ? v.taxti : null;
      d.months.forEach(function (m) {
        var c = v.manudir[m]; if (!c) return;
        function push(fl, klst) { out.push({ lykill: v.verk + '|' + m + '|' + fl, flokkur: fl, v: v, m: m, klst: klst, kr: t == null ? null : klst * t, note: c.athugasemd || '', search: T.norm(v.verk + ' ' + (v.kunni || '')) }); }
        if (num(c.orukkad) > 0.05 && v.urskurdur === 'orukkad') push('orukkad', num(c.orukkad));
        if (num(c.orukkad) > 0.05 && v.urskurdur === 'thar_athugun') push('athugun', num(c.orukkad));
        if (num(c.drog) > 0.05 && thr && m < thr) push('drog', num(c.drog));
        if (num(c.igangi) > 0.05 && /^Engin drög til/.test(c.athugasemd || '')) push('engin_drog', num(c.igangi));
      });
    });
    out.sort(function (a, b) { return (b.kr == null ? -1 : b.kr) - (a.kr == null ? -1 : a.kr) || b.klst - a.klst; });
    G.cache = { d: d, list: out };
    return out;
  }
  function handled(it) { return !!M.map[it.lykill]; }
  function sumKlst(a) { return a.reduce(function (s, it) { return s + it.klst; }, 0); }
  function sumKr(a) { return a.reduce(function (s, it) { return s + (it.kr || 0); }, 0); }
  function rowsFor(d) {
    var q = T.norm(G.q), f = G.filter;
    var rows = items(d).filter(function (it) {
      if (q && it.search.indexOf(q) < 0) return false;
      var hd = handled(it), st = !!G.stay[it.lykill];
      if (f === 'afgreitt') return hd || st;
      return (f === 'all' || it.flokkur === f) && (!hd || st);
    });
    if (f === 'afgreitt') rows.sort(function (a, b) { return String((M.map[b.lykill] || {}).updated_at || '').localeCompare(String((M.map[a.lykill] || {}).updated_at || '')); });
    return rows;
  }

  /* ---------- aðgerðir ---------- */
  function act(it, action) {
    var key = it.lykill; if (G.busy[key]) return;
    var note = (G.note[key] || '').trim(), body;
    if (action === 'yfirfarid') body = { action: 'yfirfarid', lykill: key, klst: it.klst };
    else body = { action: 'punktur', lykill: key, verk: it.v.verk, manudur: it.m, klst: it.klst, virdi_net: it.kr == null ? null : Math.round(it.kr), flokkur: it.flokkur };
    if (note) body.athugasemd = note;
    G.busy[key] = action; delete G.errs[key]; delete G.msg[key]; paint();
    post(body).then(function (j) {
      if (!j || !j.merki) throw new Error('Þjónninn skilaði ekki merkinu — óvænt svar.');
      delete G.busy[key]; M.map[key] = j.merki; G.stay[key] = true; G.form = null; delete G.note[key];
      if (j.punktur && j.punktur.duplicate) G.msg[key] = 'Punktur fyrir þessa ábendingu var þegar til í Drög-stöð — enginn nýr var búinn til.';
      G.focus = { key: key, what: 'done' }; paint(); updateCounter();
    }).catch(function (e) {
      delete G.busy[key];
      G.errs[key] = { action: action, text: (action === 'yfirfarid' ? 'Tókst ekki að merkja yfirfarið: ' : 'Tókst ekki að senda í Drög-stöð: ') + ((e && e.message) || 'óþekkt villa.') };
      G.focus = { key: key, what: 'err' }; paint();
    });
  }
  function undo(it) {
    var key = it.lykill; if (G.busy[key]) return;
    G.busy[key] = 'afturkalla'; delete G.errs[key]; delete G.msg[key]; paint();
    post({ action: 'afturkalla', lykill: key }).then(function (j) {
      if (j && j.ok === false) throw new Error('Þjónninn hafnaði afturköllun.');
      var fyrra = M.map[key], hafdiPunkt = !!(fyrra && fyrra.stada === "punktur");
      delete G.busy[key]; delete M.map[key]; G.stay[key] = true;
      G.msg[key] = 'Afturkallað — ábendingin er aftur óafgreidd.' + (hafdiPunkt ? (j && j.punktur_eytt ? ' Punkturinn í Drög-stöð var fjarlægður.' : ' Punkturinn í Drög-stöð stendur áfram, því hann hefur þegar verið unninn þar.') : '');
      G.focus = { key: key, what: 'done' }; paint(); updateCounter();
    }).catch(function (e) {
      delete G.busy[key]; G.errs[key] = { action: 'afturkalla', text: 'Tókst ekki að afturkalla: ' + ((e && e.message) || 'óþekkt villa.') };
      G.focus = { key: key, what: 'err' }; paint();
    });
  }

  /* ---------- teikning ---------- */
  function aria(it, t) { return t + ': ' + it.v.verk + ', ' + T.mLong(it.m); }
  function cardEl(it) {
    var fl = FL[it.flokkur], key = it.lykill, mk = M.map[key], busy = G.busy[key], err = G.errs[key], form = G.form && G.form.key === key ? G.form.action : null;
    var li = h('li', { class: 'gl-i fl-' + it.flokkur + (mk ? ' done' : ''), 'data-k': key });
    add(li, h('div', { class: 'gl-top' }, [h('span', { class: 'gl-fl' }, [ico(fl.icon), fl.n]), h('span', { class: 'gl-m', text: T.mLong(it.m) + ' ' + it.m.slice(0, 4) })]));
    add(li, h('div', { class: 'gl-h' }, [h('span', { class: 'gl-t', text: it.v.verk }), it.v.kunni ? h('span', { class: 'gl-k', text: it.v.kunni }) : null]));
    add(li, h('div', { class: 'gl-n' }, [h('span', { text: T.fKlst(it.klst) + ' klst' }), h('span', { text: it.kr == null ? 'án taxta' : T.fKrS(it.kr) + ' án vsk' })]));
    add(li, h('p', { class: 'gl-a', text: it.note || fl.d }));
    var open = h('button', { type: 'button', class: 'btn ghost', 'data-fk': key + '#open', 'aria-haspopup': 'dialog', 'aria-label': aria(it, 'Opna verkið'), onclick: function (e) { T.openDrawer(it.v._i, it.m, e.currentTarget); } }, 'Opna verk');
    if (G.msg[key]) add(li, h('p', { class: 'gl-msg', role: 'status', text: G.msg[key] }));
    if (err) {
      add(li, h('div', { class: 'gl-err', role: 'alert', tabindex: '-1', 'data-fk': key + '#err' }, [ico('i-alert'), h('span', { text: err.text }),
        h('button', { type: 'button', class: 'btn ghost', 'data-fk': key + '#retry', onclick: function () { if (err.action === 'afturkalla') undo(it); else act(it, err.action); }, text: 'Reyna aftur' })]));
    }
    if (mk) {
      var punkt = mk.stada === 'punktur', who = mk.af ? ' af ' + mk.af : '', when = mk.updated_at ? ' ' + T.fDT(mk.updated_at) : '';
      var done = h('div', { class: 'gl-done', role: 'status', tabindex: '-1', 'data-fk': key + '#done' }, [ico(punkt ? 'i-doc' : 'i-check'), h('div', null, [
        h('b', { text: (punkt ? 'Sent í Drög-stöð' : 'Yfirfarið') + who + when }),
        mk.athugasemd ? h('span', { class: 'gl-note', text: '„' + mk.athugasemd + '“' }) : null,
        punkt ? h('span', { class: 'gl-note' }, ['Krafan er búin til þar. Engin krafa er búin til eða send héðan. ', h('a', { href: '/#drogstod', target: '_blank', rel: 'noopener', text: 'Opna Drög-stöð' })]) : null
      ])]);
      add(li, done);
      add(li, h('div', { class: 'gl-acts' }, [open, h('button', { type: 'button', class: 'btn ghost gl-undo', 'data-fk': key + '#undo', disabled: !!busy, 'aria-busy': busy ? 'true' : null, 'aria-label': aria(it, 'Afturkalla'), onclick: function () { undo(it); }, text: busy === 'afturkalla' ? 'Afturkalla …' : 'Afturkalla' })]));
    } else if (form) {
      var punktur = form === 'punktur', txt = punktur ? 'Senda í Drög-stöð' : 'Vista yfirfarið';
      var inp = h('input', { class: 'fld', type: 'text', maxlength: '200', 'data-fk': key + '#note', placeholder: 't.d. samið um fast verð', value: G.note[key] || '', disabled: !!busy,
        oninput: function () { G.note[key] = inp.value; },
        onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); act(it, form); } else if (e.key === 'Escape') { G.form = null; G.focus = { key: key, what: 'actions' }; paint(); } } });
      add(li, h('div', { class: 'gl-form' }, [
        h('label', null, [h('span', { text: 'Athugasemd (valfrjálst, ein lína)' }), inp]),
        punktur ? h('p', { class: 'gl-a', text: 'Býr til punkt í Drög-stöðinni. Engin krafa er búin til og ekkert er sent út.' }) : null,
        h('div', { class: 'gl-acts' }, [
          h('button', { type: 'button', class: 'btn', 'data-fk': key + '#ok', disabled: !!busy, 'aria-busy': busy ? 'true' : null, onclick: function () { act(it, form); }, text: busy ? (punktur ? 'Sendi …' : 'Vista …') : txt }),
          h('button', { type: 'button', class: 'btn ghost', 'data-fk': key + '#cancel', disabled: !!busy, onclick: function () { G.form = null; G.focus = { key: key, what: 'actions' }; paint(); }, text: 'Hætta við' })
        ])]));
    } else {
      add(li, h('div', { class: 'gl-acts' }, [
        h('button', { type: 'button', class: 'btn ghost', 'data-fk': key + '#yf', 'aria-label': aria(it, 'Merkja yfirfarið'), onclick: function () { G.form = { key: key, action: 'yfirfarid' }; G.focus = { key: key, what: 'note' }; paint(); }, text: 'Merkja yfirfarið' }),
        h('button', { type: 'button', class: 'btn', 'data-fk': key + '#pk', 'aria-label': aria(it, 'Senda í Drög-stöð'), onclick: function () { G.form = { key: key, action: 'punktur' }; G.focus = { key: key, what: 'note' }; paint(); }, text: 'Senda í Drög-stöð' }),
        open
      ]));
    }
    return li;
  }

  function kvKlst(a) { return T.fKlst(sumKlst(a)) + ' klst'; }
  function paint() {
    var d = T.S.data, E = G.el; if (!d || !E) return;
    var all = items(d), q = T.norm(G.q), base = all.filter(function (it) { return !q || it.search.indexOf(q) >= 0; });
    CHIPS.forEach(function (c) {
      var sel = base.filter(function (it) { return c[0] === 'afgreitt' ? handled(it) : (!handled(it) && (c[0] === 'all' || it.flokkur === c[0])); });
      var b = E.chips[c[0]]; b.setAttribute('aria-pressed', G.filter === c[0] ? 'true' : 'false');
      b.querySelector('.n').textContent = sel.length + ' · ' + kvKlst(sel);
    });
    var act0 = document.activeElement, fk = act0 && act0.getAttribute ? act0.getAttribute('data-fk') : null, selS = null, selE = null;
    if (fk && act0.tagName === 'INPUT') { selS = act0.selectionStart; selE = act0.selectionEnd; }
    var rows = rowsFor(d), shown = rows.slice(0, G.limit);
    empty(E.list); empty(E.more);
    E.sum.textContent = rows.length ? rows.length + (rows.length === 1 ? ' ábending' : ' ábendingar') + ' · ' + kvKlst(rows) + ' · ' + T.fKrS(sumKr(rows)) + ' án vsk' : '';
    if (!rows.length) {
      var none = G.filter === 'all' && !q ? 'Ekkert mögulega gleymt — allt er annaðhvort rukkað, á nýlegum drögum eða afgreitt.'
        : G.filter === 'afgreitt' ? 'Ekkert hefur verið yfirfarið eða sent enn.' : q ? 'Engar ábendingar passa við leitina.' : 'Engar ábendingar í þessum flokki.';
      E.list.appendChild(h('li', { class: 'gl-empty' }, h('p', { text: none })));
    }
    shown.forEach(function (it) { E.list.appendChild(cardEl(it)); });
    if (shown.length < rows.length) {
      E.more.appendChild(h('button', { type: 'button', class: 'btn ghost', onclick: function () { G.limit += 10; paint(); }, text: 'Sýna fleiri (' + (rows.length - shown.length) + ' eftir)' }));
      E.more.appendChild(h('button', { type: 'button', class: 'btn ghost', onclick: function () { G.limit = 9999; paint(); }, text: 'Sýna allar ' + rows.length }));
    }
    /* fókus: halda þeim sem var, eða færa á það sem aðgerðin kallar á */
    var want = null;
    if (G.focus) { var sel = { done: '#done', err: '#err', note: '#note', actions: '#yf' }[G.focus.what]; want = G.focus.key + sel; G.focus = null; }
    else if (fk) want = fk;
    if (want) {
      var el = null; Array.prototype.forEach.call(E.list.querySelectorAll('[data-fk]'), function (n) { if (n.getAttribute('data-fk') === want) el = n; });
      if (el) { el.focus({ preventScroll: !G.scrollOnFocus }); if (selS != null && el.setSelectionRange && want === fk) try { el.setSelectionRange(selS, selE); } catch (_) {} }
    }
  }

  function render(d) {
    var sec = h('section', { class: 'card', id: 'gleymt', 'aria-labelledby': 'h-gl' });
    add(sec, h('div', { class: 'sec-top' }, h('div', null, [h('h2', { class: 'sec-h', id: 'h-gl', text: 'Mögulega gleymt' }),
      h('p', { class: 'sec-s', text: 'Ábendingar úr mánuðum sem gætu verið óinnheimtir, stærstu fyrst. Merktu yfirfarið eða sendu í Drög-stöð, þar sem krafan er búin til. Ekkert er sent út héðan.' })])));
    var banner = h('div', { class: 'gl-banner' });
    if (M.err) {
      add(banner, h('div', { class: 'notice', role: 'alert' }, [ico('i-alert'), h('span', { text: 'Staða yfirferðar náðist ekki: ' + M.err + ' Ábendingarnar hér að neðan gætu þegar verið afgreiddar.' }),
        h('button', { type: 'button', class: 'btn ghost', text: 'Reyna aftur', onclick: function (e) { e.currentTarget.disabled = true; load().then(function () { G.cache = null; var n = render(T.S.data); sec.parentNode.replaceChild(n, sec); updateCounter(); }); } })]));
    }
    sec.appendChild(banner);
    var chips = h('div', { class: 'gl-chips', role: 'group', 'aria-label': 'Sía ábendingar' }), E = { chips: {} };
    CHIPS.forEach(function (c) {
      var b = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: function () { G.filter = c[0]; G.limit = 10; G.stay = {}; G.form = null; paint(); } }, [h('span', { text: c[1] }), h('span', { class: 'n' })]);
      E.chips[c[0]] = b; chips.appendChild(b);
    });
    var q = h('input', { class: 'fld', type: 'search', placeholder: 'Leita eftir verki eða kúnna', 'aria-label': 'Leita í ábendingum', autocomplete: 'off', value: G.q, oninput: function () { G.q = q.value; G.limit = 10; paint(); } });
    add(sec, h('div', { class: 'mx-bar' }, [chips, h('div', { class: 'srch' }, [ico('i-search'), q])]));
    E.sum = h('p', { class: 'mx-count', 'aria-live': 'polite' }); E.list = h('ul', { class: 'gl-l' }); E.more = h('div', { class: 'gl-more' });
    add(sec, [E.sum, E.list, E.more]);
    G.el = E; paint(); updateCounter();
    return sec;
  }

  function updateCounter() {
    var el = $('#gl-count'), d = T.S.data; if (!el || !d) return;
    var n = items(d).filter(function (it) { return !handled(it); }).length;
    empty(el);
    if (!n) { el.hidden = true; return; }
    var txt = n + (n % 10 === 1 && n % 100 !== 11 ? ' ábending bíður' : ' ábendingar bíða') + ' yfirferðar';
    add(el, [ico('i-clock'), h('button', { type: 'button', class: 'link', text: txt, onclick: function () { var s = $('#gleymt'); if (s) s.scrollIntoView({ behavior: T.REDUCED ? 'auto' : 'smooth', block: 'start' }); } }), M.err ? h('span', { text: ' (staða yfirferðar óþekkt)' }) : null]);
    el.hidden = false;
  }

  T.gleymt = { load: load, render: render, updateCounter: updateCounter };
})();
