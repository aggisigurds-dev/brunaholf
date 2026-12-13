/* Tímagreining (flipinn `timagreining`, 13.12.2026)
 * Agnar 13.12.2026: „alllt tímaveru greiningardótið er þar innnaní [Viðskiptavinum], það á að vera sér page, Tímagreiningin".
 * Allt sem stóð áður í Tímavera-flipa hvers greiðanda en var EKKI um greiðandann — öll Tímavera 2026 (allir starfsmenn, öll
 * verk), frávik (dagar yfir 13 klst á mann), „Gleymt að rukka?" og „Rukkað vs Tímavera per verkstað" — býr nú hér, einu sinni.
 * Gögn óbreytt: /api/timavera-pull?saga=1 (lifandi Tímavera, Admin) og /api/verkkaupar?rukkad_timar=1. Aðeins lestur.
 * Tímavera-samantekt hvers greiðanda er áfram í prófílnum hans (Viðskiptavinir → Tímar). */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kr = n => { const x = Math.round(Number(n) || 0); return (x < 0 ? '-' : '') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const klst = n => String(Math.round((Number(n) || 0) * 10) / 10).replace('.', ',');
  const dags = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : (s || ''); };
  const manTxt = m => m.slice(5) + '/' + m.slice(0, 4);
  const r1 = n => Math.round(n * 10) / 10;
  // Fastir verkstaðir (ekki tímavinna) — undanskildir í rukkunarsamanburði (Agnar 09.12): Landspítali, veikindi, Heklureitur, Dalvegur.
  const FASTIR = /landss?p[ií]tal|veikind|heklu\s*reit|dalvegur/i;
  const DAGTHAK = 13;   // klst/mann/dag sem telst frávik (líklega gleymt að stimpla út)

  const CSS = `
    .tg-wrap{max-width:1380px;margin:0 auto;padding:16px 16px 48px}
    .tg-top{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin:0 0 6px}
    .tg-top h1{margin:0;font-size:30px}
    .tg-sub{font-family:var(--font-mono,ui-monospace,monospace);font-size:12px;color:var(--muted);margin:0 0 14px}
    .tg-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:0 0 16px}
    .tg-kpis .boss-kpi{padding:10px 12px}
    .tg-kpis .k-label{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
    .tg-kpis .k-num{font-family:var(--font-display,Georgia,serif);font-size:24px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink);margin-top:2px}
    .tg-kpis .k-sub{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted);margin-top:2px}
    .tg-kpis .warn .k-num{color:#b5522a}.tg-kpis .ok .k-num{color:#2f7a4a}
    .tg-panel{margin:0 0 16px;overflow:hidden}
    .tg-body{padding:12px 18px 16px}
    .tg-h{display:flex;align-items:baseline;gap:10px;margin:0;font-family:var(--font-display,Georgia,serif);font-size:16px;font-weight:700}
    .tg-h small{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;font-weight:500;color:var(--muted);margin-left:auto}
    .tg-muted{color:var(--muted);font-size:12px;margin:0 0 8px}
    .tg-tbl{width:100%;border-collapse:collapse;font-size:13px}
    .tg-tbl th,.tg-tbl td{padding:5px 8px;border-bottom:1px solid var(--line,#ece7dc);text-align:left;vertical-align:top}
    .tg-tbl th{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600;position:sticky;top:0;background:var(--card,#fff)}
    .tg-tbl td.n,.tg-tbl th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
    .tg-tbl tr.vantar td{background:#fdf1ea}.tg-tbl tr.yfir td{background:#fff8e6}
    .tg-tbl tr.fleiri{display:none}.tg-tbl.allar tr.fleiri{display:table-row}
    .tg-scroll{max-height:520px;overflow:auto}
    .tg-filters{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px;align-items:center}
    .tg-filters select{font:inherit;font-size:13px;padding:6px 8px;border:1px solid var(--line,#d8d2c4);border-radius:6px;background:#fff;max-width:280px;min-height:36px}
    .tg-btn{border:1px solid var(--edge,#c9c2b3);background:#fff;border-radius:4px;padding:6px 12px;font:inherit;font-size:12.5px;cursor:pointer;color:var(--ink-2,#4a463f);min-height:36px}
    .tg-btn:hover{border-color:var(--gold-600,#a8801f)}
    .tg-sumline{font-size:13px;margin:0 0 8px}
    .tg-ok{color:#2f7a4a;font-weight:700}
    @media(max-width:700px){.tg-top h1{font-size:24px}.tg-body{padding:10px 10px 14px}.tg-tbl{font-size:12px}.tg-tbl th,.tg-tbl td{padding:4px 5px}}
  `;

  async function saekjaTimaveru() {
    if (window.__tv2026) return window.__tv2026;
    const from = '2026-01-01T00:00:00.000Z', to = new Date().toISOString();
    let j;
    try {
      const r = await fetch('/api/timavera-pull?saga=1&from=' + from + '&to=' + encodeURIComponent(to), { cache: 'no-store' });
      if (!r.ok) return null; j = await r.json(); if (!j || !Array.isArray(j.faerslur)) return null;
    } catch (_) { return null; }
    const rows = []; let h = 0;
    for (const f of j.faerslur) {
      const hrs = (Number(f.sek) || 0) / 3600; if (!(hrs > 0)) continue;
      rows.push({ date: String(f.inn || '').slice(0, 10), employee: f.starfsmadur || '—', verk: f.verk || '', hours: hrs }); h += hrs;
    }
    rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return (window.__tv2026 = { rows, hours: r1(h), n: rows.length });
  }
  async function saekjaRukkad() {
    if (window.__tvRukkad !== undefined) return window.__tvRukkad;
    try { const r = await fetch('/api/verkkaupar?rukkad_timar=1', { cache: 'no-store' }); window.__tvRukkad = r.ok ? await r.json() : null; }
    catch (_) { window.__tvRukkad = null; }
    return window.__tvRukkad;
  }

  // Rukkað vs Tímavera: (verkstaður, mánuður) með unna tíma en engin drög → „Gleymt að rukka?"; per verkstað samanburður.
  function rukkunarGreining(rows, j) {
    const alias = j.aliasMap || {}, inv = j.invoiced || {}, drf = j.drafted || {}, known = new Set(j.knownWs || []), rate = j.rateByWs || {};
    const dM = {}; for (const w in (j.draftMonths || {})) dM[w] = new Set(j.draftMonths[w]);
    const skipM = {}; for (const w in (j.skipMonths || {})) skipM[w] = new Set(j.skipMonths[w]);
    const rof = ws => Number(rate[ws]) || 9951;
    const tvWsM = {}, tvWs = {};
    for (const x of rows) {
      const ws = alias[x.verk] || x.verk;
      if (FASTIR.test(x.verk || '') || FASTIR.test(ws) || !known.has(ws)) continue;
      const m = (x.date || '').slice(0, 7); if (!/^\d{4}-\d{2}$/.test(m)) continue;
      tvWsM[ws + '|' + m] = (tvWsM[ws + '|' + m] || 0) + x.hours; tvWs[ws] = (tvWs[ws] || 0) + x.hours;
    }
    const gleymt = [];
    for (const k in tvWsM) {
      const i = k.lastIndexOf('|'), ws = k.slice(0, i), m = k.slice(i + 1), h = tvWsM[k];
      if (h < 2 || (dM[ws] && dM[ws].has(m))) continue;
      // rukkað SÍÐAR á Payday-reikningi á þennan verkstað? (drög sleppt en rukkað sér)
      const seinna = ((j.invoicesByWs || {})[ws] || []).find(v => String(v.dags || '') >= m + '-01') || null;
      gleymt.push({ ws, m, h: r1(h), kr: Math.round(h * rof(ws)), seinna, hvad: (skipM[ws] && skipM[ws].has(m)) ? 'drög sleppt (skipped)' : 'engin drög gerð' });
    }
    gleymt.sort((a, b) => (!!a.seinna - !!b.seinna) || (b.kr - a.kr));
    const allWs = new Set([...Object.keys(tvWs), ...[...Object.keys(inv), ...Object.keys(drf)].filter(w => known.has(w) && !FASTIR.test(w))]);
    const cmp = [...allWs].map(ws => {
      let v = 0;
      for (const k in tvWsM) { const i = k.lastIndexOf('|'); if (k.slice(0, i) !== ws) continue; const m = k.slice(i + 1); if (!(dM[ws] && dM[ws].has(m))) v += tvWsM[k]; }
      return { ws, tv: r1(tvWs[ws] || 0), rk: r1(inv[ws] || 0), dr: r1(drf[ws] || 0), vantar: r1(v) };
    }).filter(r => r.tv > 0 || r.rk > 0 || r.dr > 0).sort((a, b) => b.vantar - a.vantar);
    return { gleymt, opin: gleymt.filter(x => !x.seinna), cmp };
  }

  function fravik(fr) {
    const pd = new Map();
    for (const r of fr) { const k = r.employee + '|' + r.date; const o = pd.get(k) || { employee: r.employee, date: r.date, hours: 0, verk: new Set() }; o.hours += r.hours; o.verk.add(r.verk); pd.set(k, o); }
    return [...pd.values()].filter(o => o.hours > DAGTHAK).sort((a, b) => b.hours - a.hours);
  }

  function panel(nr, titill, undir, efni) {
    return '<section class="boss-panel tg-panel"><div class="boss-panel-head"><span class="boss-plate">' + nr + '</span><h2 class="tg-h">' + titill + (undir ? '<small>' + undir + '</small>' : '') + '</h2></div><div class="tg-body">' + efni + '</div></section>';
  }

  async function render(el) {
    if (!document.getElementById('tg-css')) { const s = document.createElement('style'); s.id = 'tg-css'; s.textContent = CSS; document.head.appendChild(s); }
    el.innerHTML = '<div class="tg-wrap"><div class="tg-top"><h1 class="boss-h1">Tímagreining 2026</h1></div>'
      + '<div class="tg-sub">Öll Tímavera ársins — allir starfsmenn, öll verk — borin saman við það sem var rukkað. Tímar einstaks greiðanda: Viðskiptavinir → greiðandi → Tímar.</div>'
      + '<div id="tg-efni"><div class="tg-muted">⏳ Sæki alla Tímaveru 2026 og rukkaða tíma…</div></div></div>';
    const box = el.querySelector('#tg-efni');
    const [data, rk] = await Promise.all([saekjaTimaveru(), saekjaRukkad()]);
    if (!box.isConnected) return;
    if (!data) { box.innerHTML = '<div class="tg-muted">Náði ekki í lifandi Tímaveru. Hún er læst við Admin-innskráningu — skráðu þig inn sem stjórnandi og reyndu aftur.</div>'; return; }
    const rows = data.rows;
    const G = rk ? rukkunarGreining(rows, rk) : null;
    const allirFravik = fravik(rows);
    const starfsmenn = new Set(rows.map(r => r.employee)).size, verkN = new Set(rows.map(r => r.verk).filter(Boolean)).size;
    const gKlst = G ? r1(G.opin.reduce((a, x) => a + x.h, 0)) : 0, gKr = G ? G.opin.reduce((a, x) => a + x.kr, 0) : 0;
    const kpi = (cls, l, v, sub) => '<div class="boss-kpi ' + cls + '"><div class="k-label">' + l + '</div><div class="k-num">' + v + '</div><div class="k-sub">' + sub + '</div></div>';
    const kpis = '<div class="tg-kpis">'
      + kpi('', 'Tímar 2026', klst(data.hours) + ' klst', data.n + ' færslur')
      + kpi('', 'Starfsmenn', String(starfsmenn), 'með skráðan tíma')
      + kpi('', 'Verk', String(verkN), 'verkheiti í Tímaveru')
      + (G ? kpi(G.opin.length ? 'warn' : 'ok', 'Gleymt að rukka?', G.opin.length ? '≈ ' + kr(gKr) + ' kr' : '✓ ekkert', G.opin.length ? G.opin.length + ' verkstaður·mánuður · ' + klst(gKlst) + ' klst' : 'allir unnir mánuðir eiga drög') : kpi('', 'Gleymt að rukka?', '—', 'samanburður náðist ekki'))
      + kpi(allirFravik.length ? 'warn' : 'ok', 'Frávik', String(allirFravik.length), 'dagar yfir ' + DAGTHAK + ' klst á mann')
      + '</div>';

    let gHtml = '<div class="tg-muted">Samanburður við rukkaða tíma náðist ekki (/api/verkkaupar?rukkad_timar=1).</div>', cHtml = gHtml;
    if (G) {
      gHtml = '<div class="tg-muted">Mánuðir þar sem unnið var (Tímavera) en ENGIN drög eru til. Mánuður sem á drög telst kominn í reikningagerð. ≈ Virði = tímar × dagvinnutaxti (án vsk). Föst verk (Landspítali, Heklureitur, Dalvegur, veikindi) undanskilin.</div>'
        + (G.gleymt.length ? '<div class="tg-scroll"><table class="tg-tbl"><thead><tr><th>Verkstaður</th><th>Mánuður</th><th class="n">Klst</th><th class="n">≈ Virði</th><th>Hvað gerðist</th></tr></thead><tbody>'
          + G.gleymt.map(x => '<tr class="' + (x.seinna ? 'yfir' : 'vantar') + '"><td>' + esc(x.ws) + '</td><td>' + manTxt(x.m) + '</td><td class="n">' + klst(x.h) + '</td><td class="n">' + kr(x.kr) + ' kr</td><td>'
            + (x.seinna ? '✓ rukkað síðar? reikn. ' + esc(x.seinna.nr) + ' (' + dags(x.seinna.dags) + ', ' + kr(x.seinna.upphaed) + ' kr, ' + (x.seinna.greitt ? 'greitt' : 'ógreitt') + ') · ' + x.hvad : '⚠ ' + x.hvad) + '</td></tr>').join('')
          + '</tbody></table></div>' : '<div class="tg-ok">✓ Allir unnir mánuðir eiga drög.</div>');
      cHtml = '<div class="tg-muted">Tímavera = unnir tímar · Rukkað = reikningsfært · Drög = ósent · Vantar = tímar í mánuðum án draga.</div>'
        + '<div class="tg-scroll"><table class="tg-tbl"><thead><tr><th>Verkstaður</th><th class="n">Tímavera</th><th class="n">Rukkað</th><th class="n">Drög</th><th class="n">Vantar</th></tr></thead><tbody>'
        + G.cmp.map(r => '<tr' + (r.vantar > Math.max(8, r.tv * 0.05) ? ' class="vantar"' : '') + '><td>' + esc(r.ws) + '</td><td class="n">' + klst(r.tv) + '</td><td class="n">' + klst(r.rk) + '</td><td class="n">' + klst(r.dr) + '</td><td class="n">' + (r.vantar > 0 ? klst(r.vantar) : '—') + '</td></tr>').join('')
        + '</tbody></table></div>';
    }

    const verkList = [...new Set(rows.map(r => r.verk).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'is'));
    const empList = [...new Set(rows.map(r => r.employee).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'is'));
    const monthList = [...new Set(rows.map(r => (r.date || '').slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();
    const sia = '<div class="tg-filters">'
      + '<select data-tg="verk" aria-label="Verk"><option value="all">Öll verk (' + verkList.length + ')</option><option value="timavinna">Tímavinnuverk (ekki föst)</option>'
        + verkList.map(v => '<option value="v:' + esc(v) + '">' + esc(v) + '</option>').join('') + '</select>'
      + '<select data-tg="emp" aria-label="Starfsmaður"><option value="all">Allir starfsmenn (' + empList.length + ')</option>' + empList.map(e => '<option value="' + esc(e) + '">' + esc(e) + '</option>').join('') + '</select>'
      + '<select data-tg="month" aria-label="Mánuður"><option value="all">Allir mánuðir</option>' + monthList.map(m => '<option value="' + m + '">' + manTxt(m) + '</option>').join('') + '</select>'
      + '<button type="button" class="tg-btn" data-tg-hreinsa>Hreinsa</button></div>';

    box.innerHTML = kpis
      + panel('01', '🧾 Gleymt að rukka?', G ? (G.opin.length ? G.opin.length + ' opnir · ' + klst(gKlst) + ' klst' : 'ekkert opið') : '', gHtml)
      + panel('02', '📊 Rukkað vs Tímavera per verkstað', G ? G.cmp.length + ' verkstaðir' : '', cHtml)
      + panel('03', '⏱ Færslur og frávik', 'síurnar gilda um bæði', sia + '<div data-tg-fravik></div><div data-tg-faerslur></div>');

    let fVerk = 'all', fEmp = 'all', fMon = 'all';
    const fravikEl = box.querySelector('[data-tg-fravik]'), resEl = box.querySelector('[data-tg-faerslur]');
    const teikna = () => {
      let fr = rows;
      if (fVerk === 'timavinna') fr = fr.filter(r => !FASTIR.test(r.verk || ''));
      else if (fVerk.indexOf('v:') === 0) { const v = fVerk.slice(2); fr = fr.filter(r => r.verk === v); }
      if (fEmp !== 'all') fr = fr.filter(r => r.employee === fEmp);
      if (fMon !== 'all') fr = fr.filter(r => (r.date || '').slice(0, 7) === fMon);
      let h = 0; for (const r of fr) h += r.hours;
      const langir = fravik(fr);
      fravikEl.innerHTML = langir.length
        ? '<h3 class="tg-h" style="font-size:14px;margin:4px 0 4px">⚠ Frávik — ' + langir.length + ' dag' + (langir.length === 1 ? 'ur' : 'ar') + ' yfir ' + DAGTHAK + ' klst á mann</h3>'
          + '<div class="tg-muted">Oftast gleymt að stimpla út eða tvískráning — athugaðu í Tímaveru.</div>'
          + '<div class="tg-scroll" style="max-height:320px;margin-bottom:14px"><table class="tg-tbl"><thead><tr><th>Dags.</th><th>Starfsmaður</th><th>Verk</th><th class="n">Klst/dag</th></tr></thead><tbody>'
          + langir.map(o => '<tr class="vantar"><td>' + dags(o.date) + '</td><td>' + esc(o.employee) + '</td><td>' + esc([...o.verk].join(', ')) + '</td><td class="n">' + klst(o.hours) + '</td></tr>').join('')
          + '</tbody></table></div>'
        : '<div class="tg-ok" style="margin:0 0 10px">✓ Enginn dagur yfir ' + DAGTHAK + ' klst á mann í þessu úrvali.</div>';
      const sad = fVerk !== 'all' || fEmp !== 'all' || fMon !== 'all';
      resEl.innerHTML = '<div class="tg-sumline"><b>' + fr.length + '</b> færslur · <b>' + klst(h) + '</b> klst' + (sad ? ' <span class="tg-muted">(síað)</span>' : '') + '</div>'
        + '<table class="tg-tbl" data-tg-tbl><thead><tr><th>Dags.</th><th>Starfsmaður</th><th>Verk</th><th class="n">Klst</th></tr></thead><tbody>'
        + fr.map((x, ix) => '<tr' + (ix >= 100 ? ' class="fleiri"' : '') + '><td>' + dags(x.date) + '</td><td>' + esc(x.employee) + '</td><td>' + esc(x.verk) + '</td><td class="n">' + klst(x.hours) + '</td></tr>').join('')
        + '</tbody></table>'
        + (fr.length > 100 ? '<button type="button" class="tg-btn" data-tg-allar style="margin-top:8px">Sýna allar ' + fr.length + '</button>' : '');
      const ab = resEl.querySelector('[data-tg-allar]');
      if (ab) ab.addEventListener('click', () => { const t = resEl.querySelector('[data-tg-tbl]'); const on = t.classList.toggle('allar'); ab.textContent = on ? 'Sýna færri' : 'Sýna allar ' + fr.length; });
    };
    box.querySelector('[data-tg="verk"]').addEventListener('change', e => { fVerk = e.target.value; teikna(); });
    box.querySelector('[data-tg="emp"]').addEventListener('change', e => { fEmp = e.target.value; teikna(); });
    box.querySelector('[data-tg="month"]').addEventListener('change', e => { fMon = e.target.value; teikna(); });
    box.querySelector('[data-tg-hreinsa]').addEventListener('click', () => {
      fVerk = fEmp = fMon = 'all'; box.querySelectorAll('[data-tg]').forEach(s => { s.value = 'all'; }); teikna();
    });
    teikna();
  }

  window.BhTimagreining = { render };
})();
