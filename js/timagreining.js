/* Tímagreining (flipinn `timagreining`, 13.12.2026)
 * Agnar 13.12.2026: „alllt tímaveru greiningardótið er þar innnaní [Viðskiptavinum], það á að vera sér page, Tímagreiningin".
 * Öll Tímavera valins árs (allir starfsmenn, öll verk), nýting (reikningshæft hlutfall, veikindi, yfirbygging, vinna fyrir
 * Slökkvitæki ehf) per starfsmann og mánuð, „Gleymt að rukka?", „Rukkað vs Tímavera per verkstað" og frávik.
 * Gögn: /api/timavera-pull?saga=1 (lifandi Tímavera, Admin) og /api/verkkaupar?rukkad_timar=1&ar=. Aðeins lestur.
 * Flokkun verka: js/tima-flokkar.js (window.BhTimaFlokkar — EIN regla fyrir allar síður, plans/002).
 * 13.12.2026 (Agnar: „yfirleitt sami tímataxtinn allstaðar"): verk utan verðskrár teljast tímavinna á sjálfgefnum taxta og
 * koma með í „Gleymt að rukka?", merkt „utan verðskrár".
 * Val notandans (ár, síur) vistast í state.ui (timagreining_ar, timagreining_sia) — eins á öllum vélum (regla 15.10.2026).
 * Tímavera-samantekt hvers greiðanda er áfram í prófílnum hans (Viðskiptavinir → Tímar). */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kr = n => { const x = Math.round(Number(n) || 0); return (x < 0 ? '-' : '') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const klst = n => String(Math.round((Number(n) || 0) * 10) / 10).replace('.', ',');
  const dags = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : (s || ''); };
  const manTxt = m => m.slice(5) + '/' + m.slice(0, 4);
  const r1 = n => Math.round(n * 10) / 10;
  const DAGTHAK = 13;                 // klst/mann/dag sem telst frávik (líklega gleymt að stimpla út)
  const VIDMID_REIKNINGSHAEFT = 60;   // % — undir þessu verður flísin appelsínugul (viðmið, ekki regla; breyta hér)
  const VIDMID_STARFSMADUR = 50;      // % — starfsmaður með ≥ 40 klst og lægra hlutfall fær ábendingarlit
  const STUTT = { timavinna: 'Tímav.', utan_verdskrar: 'Utan verðskr.', fastur: 'Föst', veikindi: 'Veik.', yfirbygging: 'Yfirb.', slokkvitaeki: 'Slökkvit.' };

  const CSS = `
    .tg-wrap{max-width:1380px;margin:0 auto;padding:16px 16px 48px}
    .tg-top{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:0 0 6px}
    .tg-top h1{margin:0;font-size:30px}
    .tg-top select{font:inherit;font-size:14px;padding:6px 10px;border:1px solid var(--line,#d8d2c4);border-radius:6px;background:#fff;min-height:36px}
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
    .tg-tbl tr.samtals td{font-weight:700;border-top:2px solid var(--line,#d8d2c4)}
    .tg-tbl tr.fleiri{display:none}.tg-tbl.allar tr.fleiri{display:table-row}
    .tg-scroll{max-height:520px;overflow:auto}
    .tg-filters{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px;align-items:center;padding:10px 12px;border:1px solid var(--line,#e6e1d6);border-radius:8px;background:var(--card,#fff)}
    .tg-filters b{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-right:4px}
    .tg-filters select{font:inherit;font-size:13px;padding:6px 8px;border:1px solid var(--line,#d8d2c4);border-radius:6px;background:#fff;max-width:280px;min-height:36px}
    .tg-btn{border:1px solid var(--edge,#c9c2b3);background:#fff;border-radius:4px;padding:6px 12px;font:inherit;font-size:12.5px;cursor:pointer;color:var(--ink-2,#4a463f);min-height:36px}
    .tg-btn:hover{border-color:var(--gold-600,#a8801f)}
    .tg-sumline{font-size:13px;margin:0 0 8px}
    .tg-ok{color:#2f7a4a;font-weight:700}
    .tg-merki{font-size:11px;padding:1px 6px;border-radius:999px;background:#eef2f8;color:#465b80;white-space:nowrap}
    @media(max-width:700px){.tg-top h1{font-size:24px}.tg-body{padding:10px 10px 14px}.tg-tbl{font-size:12px}.tg-tbl th,.tg-tbl td{padding:4px 5px}.tg-filters select{max-width:100%;flex:1 1 140px}}
  `;

  // `state` er `let` efst í index.html: í sameiginlegu global-umfangi skriftanna en EKKI á window — því lesið með nafni.
  /* global state, save */
  const ui = () => { try { return (typeof state !== 'undefined' && state && state.ui) || null; } catch (_) { return null; } };
  const vista = (lykill, gildi) => { try { const u = ui(); if (!u) return; u[lykill] = gildi; if (typeof save === 'function') save(); } catch (_) {} };

  async function saekjaTimaveru(ar) {
    const C = (window.__tvAr = window.__tvAr || {});
    if (C[ar]) return C[ar];
    const nu = new Date().toISOString(), lok = (ar + 1) + '-01-01T00:00:00.000Z';
    const from = ar + '-01-01T00:00:00.000Z', to = lok < nu ? lok : nu;
    let j;
    try {
      const r = await fetch('/api/timavera-pull?saga=1&from=' + from + '&to=' + encodeURIComponent(to), { cache: 'no-store' });
      if (!r.ok) return null; j = await r.json(); if (!j || !Array.isArray(j.faerslur)) return null;
    } catch (_) { return null; }
    const rows = []; let h = 0;
    for (const f of j.faerslur) {
      const hrs = (Number(f.sek) || 0) / 3600; if (!(hrs > 0)) continue;
      const date = String(f.inn || '').slice(0, 10); if (date.slice(0, 4) !== String(ar)) continue;
      rows.push({ date, employee: f.starfsmadur || '—', verk: f.verk || '', hours: hrs }); h += hrs;
    }
    rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return (C[ar] = { rows, hours: r1(h), n: rows.length });
  }
  async function saekjaRukkad(ar) {
    const C = (window.__tvRukkadAr = window.__tvRukkadAr || {});
    if (C[ar] !== undefined) return C[ar];
    try { const r = await fetch('/api/verkkaupar?rukkad_timar=1&ar=' + ar, { cache: 'no-store' }); C[ar] = r.ok ? await r.json() : null; }
    catch (_) { C[ar] = null; }
    return C[ar];
  }

  // Rukkað vs Tímavera: (verkstaður, mánuður) með unna tíma en engin drög → „Gleymt að rukka?"; per verkstað samanburður.
  // Aðeins tímavinna (líka utan verðskrár, á sjálfgefnum taxta); föst verk, veikindi, yfirbygging og Slökkvitæki-vinna undanskilin.
  function rukkunarGreining(rows, j, fl, TF) {
    const inv = j.invoiced || {}, drf = j.drafted || {}, rate = j.rateByWs || {}, alias = j.aliasMap || {};
    const dM = {}; for (const w in (j.draftMonths || {})) dM[w] = new Set(j.draftMonths[w]);
    const skipM = {}; for (const w in (j.skipMonths || {})) skipM[w] = new Set(j.skipMonths[w]);
    const rof = ws => Number(rate[ws]) || TF.SJALFGEFINN_TAXTI;
    const tvWsM = {}, tvWs = {}, utan = new Set();
    for (const x of rows) {
      const f = fl(x.verk); if (TF.TIMAVINNA.indexOf(f) < 0) continue;
      const ws = alias[x.verk] || x.verk || '(ekkert verk)';
      if (f === 'utan_verdskrar') utan.add(ws);
      const m = (x.date || '').slice(0, 7); if (!/^\d{4}-\d{2}$/.test(m)) continue;
      tvWsM[ws + '|' + m] = (tvWsM[ws + '|' + m] || 0) + x.hours; tvWs[ws] = (tvWs[ws] || 0) + x.hours;
    }
    const gleymt = [];
    for (const k in tvWsM) {
      const i = k.lastIndexOf('|'), ws = k.slice(0, i), m = k.slice(i + 1), h = tvWsM[k];
      if (h < 2 || (dM[ws] && dM[ws].has(m))) continue;
      // rukkað SÍÐAR á Payday-reikningi á þennan verkstað? (drög sleppt en rukkað sér)
      const seinna = ((j.invoicesByWs || {})[ws] || []).find(v => String(v.dags || '') >= m + '-01') || null;
      gleymt.push({ ws, m, h: r1(h), kr: Math.round(h * rof(ws)), seinna, utan: utan.has(ws), hvad: (skipM[ws] && skipM[ws].has(m)) ? 'drög sleppt (skipped)' : 'engin drög gerð' });
    }
    gleymt.sort((a, b) => (!!a.seinna - !!b.seinna) || (b.kr - a.kr));
    const allWs = new Set([...Object.keys(tvWs), ...[...Object.keys(inv), ...Object.keys(drf)].filter(w => TF.TIMAVINNA.indexOf(fl(w)) >= 0)]);
    const cmp = [...allWs].map(ws => {
      let v = 0;
      for (const k in tvWsM) { const i = k.lastIndexOf('|'); if (k.slice(0, i) !== ws) continue; const m = k.slice(i + 1); if (!(dM[ws] && dM[ws].has(m))) v += tvWsM[k]; }
      return { ws, tv: r1(tvWs[ws] || 0), rk: r1(inv[ws] || 0), dr: r1(drf[ws] || 0), vantar: r1(v), utan: utan.has(ws) };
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
  const kpi = (cls, l, v, sub) => '<div class="boss-kpi ' + cls + '"><div class="k-label">' + esc(l) + '</div><div class="k-num">' + v + '</div><div class="k-sub">' + sub + '</div></div>';

  async function render(el) {
    if (!document.getElementById('tg-css')) { const s = document.createElement('style'); s.id = 'tg-css'; s.textContent = CSS; document.head.appendChild(s); }
    const TF = window.BhTimaFlokkar;
    if (!TF) { el.innerHTML = '<div style="padding:24px;color:var(--muted)">Flokkunin hleðst ekki (js/tima-flokkar.js). Endurhlaðið síðuna.</div>'; return; }
    const nuAr = new Date().getFullYear();
    const u = ui() || {};
    let ar = Number(u.timagreining_ar) || nuAr; if (ar > nuAr || ar < nuAr - 2) ar = nuAr;
    const arVal = '<select data-tg-ar aria-label="Ár">' + [nuAr, nuAr - 1, nuAr - 2].map(y => '<option value="' + y + '"' + (y === ar ? ' selected' : '') + '>' + y + '</option>').join('') + '</select>';
    el.innerHTML = '<div class="tg-wrap"><div class="tg-top"><h1 class="boss-h1">Tímagreining ' + ar + '</h1>' + arVal + '</div>'
      + '<div class="tg-sub">Öll Tímavera ársins — allir starfsmenn, öll verk — flokkuð og borin saman við það sem var rukkað. Tímar einstaks greiðanda: Viðskiptavinir → greiðandi → Tímar.</div>'
      + '<div id="tg-efni"><div class="tg-muted">⏳ Sæki alla Tímaveru ' + ar + ' og rukkaða tíma…</div></div></div>';
    el.querySelector('[data-tg-ar]').addEventListener('change', e => { vista('timagreining_ar', Number(e.target.value) || nuAr); render(el); });
    const box = el.querySelector('#tg-efni');
    const [data, rk] = await Promise.all([saekjaTimaveru(ar), saekjaRukkad(ar)]);
    if (!box.isConnected) return;
    if (!data) { box.innerHTML = '<div class="tg-muted">Náði ekki í lifandi Tímaveru. Hún er læst við Admin-innskráningu — skráðu þig inn sem stjórnandi og reyndu aftur.</div>'; return; }
    const known = new Set(rk ? rk.knownWs || [] : []), aliasMap = rk ? rk.aliasMap || {} : {};
    const flCache = new Map();
    const fl = v => { if (!flCache.has(v)) flCache.set(v, TF.flokka(v, { known, aliasMap })); return flCache.get(v); };
    const rows = data.rows.map(r => Object.assign({}, r, { flokkur: fl(r.verk) }));
    const G = rk ? rukkunarGreining(rows, rk, fl, TF) : null;
    const gKlst = G ? r1(G.opin.reduce((a, x) => a + x.h, 0)) : 0, gKr = G ? G.opin.reduce((a, x) => a + x.kr, 0) : 0;

    // ---- 01 Gleymt að rukka? (allt árið, óháð síum) ----
    let gHtml = '<div class="tg-muted">Samanburður við rukkaða tíma náðist ekki (/api/verkkaupar?rukkad_timar=1).</div>', cHtml = gHtml;
    if (G) {
      gHtml = '<div class="tg-muted">Mánuðir þar sem unnið var (Tímavera) en ENGIN drög eru til. Mánuður sem á drög telst kominn í reikningagerð. ≈ Virði = tímar × dagvinnutaxti (án vsk); verk utan verðskrár reiknast á sjálfgefnum taxta ' + kr(TF.SJALFGEFINN_TAXTI) + ' kr/klst. Föst verk, veikindi, yfirbygging og vinna fyrir Slökkvitæki ehf undanskilin.</div>'
        + (G.gleymt.length ? '<div class="tg-scroll"><table class="tg-tbl"><thead><tr><th>Verkstaður</th><th>Mánuður</th><th class="n">Klst</th><th class="n">≈ Virði</th><th>Hvað gerðist</th></tr></thead><tbody>'
          + G.gleymt.map(x => '<tr class="' + (x.seinna ? 'yfir' : 'vantar') + '"><td>' + esc(x.ws) + (x.utan ? ' <span class="tg-merki">utan verðskrár</span>' : '') + '</td><td>' + manTxt(x.m) + '</td><td class="n">' + klst(x.h) + '</td><td class="n">' + kr(x.kr) + ' kr</td><td>'
            + (x.seinna ? '✓ rukkað síðar? reikn. ' + esc(x.seinna.nr) + ' (' + dags(x.seinna.dags) + ', ' + kr(x.seinna.upphaed) + ' kr, ' + (x.seinna.greitt ? 'greitt' : 'ógreitt') + ') · ' + x.hvad : '⚠ ' + x.hvad) + '</td></tr>').join('')
          + '</tbody></table></div>' : '<div class="tg-ok">✓ Allir unnir mánuðir eiga drög.</div>');
      cHtml = '<div class="tg-muted">Tímavera = unnir tímar · Rukkað = reikningsfært · Drög = ósent · Vantar = tímar í mánuðum án draga. Aðeins tímavinna.</div>'
        + '<div class="tg-scroll"><table class="tg-tbl"><thead><tr><th>Verkstaður</th><th class="n">Tímavera</th><th class="n">Rukkað</th><th class="n">Drög</th><th class="n">Vantar</th></tr></thead><tbody>'
        + G.cmp.map(r => '<tr' + (r.vantar > Math.max(8, r.tv * 0.05) ? ' class="vantar"' : '') + '><td>' + esc(r.ws) + (r.utan ? ' <span class="tg-merki">utan verðskrár</span>' : '') + '</td><td class="n">' + klst(r.tv) + '</td><td class="n">' + klst(r.rk) + '</td><td class="n">' + klst(r.dr) + '</td><td class="n">' + (r.vantar > 0 ? klst(r.vantar) : '—') + '</td></tr>').join('')
        + '</tbody></table></div>';
    }

    // ---- Síur (gilda um flísar, nýtingu, mánuði, færslur og frávik) ----
    const verkList = [...new Set(rows.map(r => r.verk).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'is'));
    const empList = [...new Set(rows.map(r => r.employee).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'is'));
    const monthList = [...new Set(rows.map(r => (r.date || '').slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();
    const flN = {}; for (const r of rows) flN[r.flokkur] = (flN[r.flokkur] || 0) + 1;
    const sia = '<div class="tg-filters"><b>Síur</b>'
      + '<select data-tg="verk" aria-label="Verk eða flokkur"><option value="all">Öll verk (' + verkList.length + ')</option>'
        + '<option value="r:reikn">Reikningshæft (tímavinna + föst verk)</option>'
        + '<optgroup label="Flokkar">' + TF.ROD.filter(k => flN[k]).map(k => '<option value="f:' + k + '">' + esc(TF.HEITI[k]) + '</option>').join('') + '</optgroup>'
        + '<optgroup label="Verk">' + verkList.map(v => '<option value="v:' + esc(v) + '">' + esc(v) + '</option>').join('') + '</optgroup></select>'
      + '<select data-tg="emp" aria-label="Starfsmaður"><option value="all">Allir starfsmenn (' + empList.length + ')</option>' + empList.map(e => '<option value="' + esc(e) + '">' + esc(e) + '</option>').join('') + '</select>'
      + '<select data-tg="month" aria-label="Mánuður"><option value="all">Allir mánuðir</option>' + monthList.map(m => '<option value="' + m + '">' + manTxt(m) + '</option>').join('') + '</select>'
      + '<button type="button" class="tg-btn" data-tg-hreinsa>Hreinsa</button><span class="tg-muted" data-tg-siad style="margin:0"></span></div>';

    box.innerHTML = sia + '<div data-tg-kpis></div>'
      + panel('01', '🧾 Gleymt að rukka?', G ? (G.opin.length ? G.opin.length + ' opnir · ' + klst(gKlst) + ' klst · allt árið' : 'ekkert opið · allt árið') : '', gHtml)
      + '<div data-tg-nyting></div>'
      + panel('04', '📊 Rukkað vs Tímavera per verkstað', G ? G.cmp.length + ' verkstaðir · allt árið' : '', cHtml)
      + panel('05', '⏱ Færslur og frávik', 'síurnar gilda', '<div data-tg-fravik></div><div data-tg-faerslur></div>');

    const fyrri = u.timagreining_sia || {};
    const gilt = (v, leyfd) => (v && leyfd.indexOf(v) >= 0 ? v : 'all');
    let fVerk = gilt(fyrri.verk, ['r:reikn', ...TF.ROD.map(k => 'f:' + k), ...verkList.map(v => 'v:' + v)]);
    let fEmp = gilt(fyrri.emp, empList), fMon = gilt(fyrri.man, monthList);
    const selV = box.querySelector('[data-tg="verk"]'), selE = box.querySelector('[data-tg="emp"]'), selM = box.querySelector('[data-tg="month"]');
    selV.value = fVerk; selE.value = fEmp; selM.value = fMon;
    const kpiEl = box.querySelector('[data-tg-kpis]'), nyEl = box.querySelector('[data-tg-nyting]');
    const fravikEl = box.querySelector('[data-tg-fravik]'), resEl = box.querySelector('[data-tg-faerslur]'), siadEl = box.querySelector('[data-tg-siad]');
    const flDalkar = TF.ROD.filter(k => flN[k]);

    const teikna = () => {
      let fr = rows;
      if (fVerk === 'r:reikn') fr = fr.filter(r => TF.REIKNINGSHAEFT.indexOf(r.flokkur) >= 0);
      else if (fVerk.indexOf('f:') === 0) { const k = fVerk.slice(2); fr = fr.filter(r => r.flokkur === k); }
      else if (fVerk.indexOf('v:') === 0) { const v = fVerk.slice(2); fr = fr.filter(r => r.verk === v); }
      if (fEmp !== 'all') fr = fr.filter(r => r.employee === fEmp);
      if (fMon !== 'all') fr = fr.filter(r => (r.date || '').slice(0, 7) === fMon);
      const sad = fVerk !== 'all' || fEmp !== 'all' || fMon !== 'all';
      siadEl.textContent = sad ? 'Síað: flísar, nýting, mánuðir og færslur sýna aðeins úrvalið. „Gleymt að rukka?" og „Rukkað vs Tímavera" sýna alltaf allt árið.' : '';
      const S = TF.samantekt(fr, { known, aliasMap });
      const H = S.heild, F = H.flokkar, alls = H.klst || 0, hlut = k => (alls > 0 ? Math.round((F[k] || 0) / alls * 100) : 0);
      const starfsmenn = new Set(fr.map(r => r.employee)).size;
      const langir = fravik(fr);

      // Flísar
      kpiEl.innerHTML = '<div class="tg-kpis">'
        + kpi('', 'Tímar ' + ar + (sad ? ' (síað)' : ''), klst(alls) + ' klst', fr.length + ' færslur · ' + starfsmenn + ' starfsmenn')
        + kpi(H.reikningshaeft_pct < VIDMID_REIKNINGSHAEFT ? 'warn' : 'ok', 'Reikningshæft', H.reikningshaeft_pct + ' %', klst(H.reikningshaeft_klst) + ' klst · tímavinna + föst verk')
        + kpi('', TF.HEITI.timavinna, klst((F.timavinna || 0) + (F.utan_verdskrar || 0)) + ' klst', (F.utan_verdskrar ? klst(F.utan_verdskrar) + ' klst utan verðskrár' : 'allt í verðskrá'))
        + kpi('', TF.HEITI.fastur, klst(F.fastur) + ' klst', hlut('fastur') + ' % · Landspítali, Heklureitur, Dalvegur')
        + kpi('', TF.HEITI.veikindi, klst(F.veikindi) + ' klst', hlut('veikindi') + ' % af tímum')
        + kpi('', TF.HEITI.yfirbygging, klst(F.yfirbygging) + ' klst', hlut('yfirbygging') + ' % · almennt, heimavinna')
        + kpi('', TF.HEITI.slokkvitaeki, klst(F.slokkvitaeki) + ' klst', hlut('slokkvitaeki') + ' % af tímum')
        + (G ? kpi(G.opin.length ? 'warn' : 'ok', 'Gleymt að rukka?', G.opin.length ? '≈ ' + kr(gKr) + ' kr' : '✓ ekkert', G.opin.length ? G.opin.length + ' verkstaður·mánuður · ' + klst(gKlst) + ' klst · allt árið' : 'allir unnir mánuðir eiga drög') : kpi('', 'Gleymt að rukka?', '—', 'samanburður náðist ekki'))
        + kpi(langir.length ? 'warn' : 'ok', 'Frávik', String(langir.length), 'dagar yfir ' + DAGTHAK + ' klst á mann')
        + '</div>';

      // 02 Nýting per starfsmann + 03 Per mánuð
      const flHaus = flDalkar.map(k => '<th class="n" title="' + esc(TF.HEITI[k]) + '">' + esc(STUTT[k] || k) + '</th>').join('');
      const flSellur = o => flDalkar.map(k => '<td class="n">' + (o[k] ? klst(o[k]) : '—') + '</td>').join('');
      const stRows = S.starfsmenn.map(s => '<tr' + (s.klst >= 40 && s.reikningshaeft_pct < VIDMID_STARFSMADUR ? ' class="vantar"' : '') + '><td>' + esc(s.nafn) + '</td><td class="n">' + klst(s.klst) + '</td><td class="n">' + s.dagar + '</td><td class="n">' + klst(s.dagar ? s.klst / s.dagar : 0) + '</td><td class="n">' + s.reikningshaeft_pct + ' %</td><td class="n">' + (s.veikindadagar || '—') + '</td>' + flSellur(s.flokkar) + '</tr>').join('');
      const mnRows = S.manudir.map(m => '<tr><td>' + manTxt(m.manudur) + '</td><td class="n">' + klst(m.klst) + '</td><td class="n">' + m.reikningshaeft_pct + ' %</td>' + flSellur(m.flokkar) + '</tr>').join('')
        + (S.manudir.length > 1 ? '<tr class="samtals"><td>Samtals</td><td class="n">' + klst(alls) + '</td><td class="n">' + H.reikningshaeft_pct + ' %</td>' + flSellur(F) + '</tr>' : '');
      nyEl.innerHTML = panel('02', '👥 Nýting per starfsmann', S.starfsmenn.length + ' starfsmenn' + (sad ? ' · síað' : ''),
          '<div class="tg-muted">Reikningshæft = tímavinna (líka utan verðskrár) + föst verk. Veikindadagar = dagar með veikindafærslu. Appelsínugul lína = minnst 40 klst og undir ' + VIDMID_STARFSMADUR + ' % reikningshæft (ábending, ekki dómur).</div>'
          + (stRows ? '<div class="tg-scroll"><table class="tg-tbl"><thead><tr><th>Starfsmaður</th><th class="n">Klst</th><th class="n">Dagar</th><th class="n">Klst/dag</th><th class="n">Reikn.hæft</th><th class="n">Veik.dagar</th>' + flHaus + '</tr></thead><tbody>' + stRows + '</tbody></table></div>' : '<div class="tg-muted">Engar færslur í úrvalinu.</div>'))
        + panel('03', '📅 Per mánuð', S.manudir.length + ' mánuðir' + (sad ? ' · síað' : ''),
          mnRows ? '<div class="tg-scroll"><table class="tg-tbl"><thead><tr><th>Mánuður</th><th class="n">Klst</th><th class="n">Reikn.hæft</th>' + flHaus + '</tr></thead><tbody>' + mnRows + '</tbody></table></div>' : '<div class="tg-muted">Engar færslur í úrvalinu.</div>');

      // 05 Frávik + færslur
      let h = 0; for (const r of fr) h += r.hours;
      fravikEl.innerHTML = langir.length
        ? '<h3 class="tg-h" style="font-size:14px;margin:4px 0 4px">⚠ Frávik — ' + langir.length + ' dag' + (langir.length === 1 ? 'ur' : 'ar') + ' yfir ' + DAGTHAK + ' klst á mann</h3>'
          + '<div class="tg-muted">Oftast gleymt að stimpla út eða tvískráning — athugaðu í Tímaveru.</div>'
          + '<div class="tg-scroll" style="max-height:320px;margin-bottom:14px"><table class="tg-tbl"><thead><tr><th>Dags.</th><th>Starfsmaður</th><th>Verk</th><th class="n">Klst/dag</th></tr></thead><tbody>'
          + langir.map(o => '<tr class="vantar"><td>' + dags(o.date) + '</td><td>' + esc(o.employee) + '</td><td>' + esc([...o.verk].join(', ')) + '</td><td class="n">' + klst(o.hours) + '</td></tr>').join('')
          + '</tbody></table></div>'
        : '<div class="tg-ok" style="margin:0 0 10px">✓ Enginn dagur yfir ' + DAGTHAK + ' klst á mann í þessu úrvali.</div>';
      resEl.innerHTML = '<div class="tg-sumline"><b>' + fr.length + '</b> færslur · <b>' + klst(h) + '</b> klst' + (sad ? ' <span class="tg-muted">(síað)</span>' : '') + '</div>'
        + '<table class="tg-tbl" data-tg-tbl><thead><tr><th>Dags.</th><th>Starfsmaður</th><th>Verk</th><th>Flokkur</th><th class="n">Klst</th></tr></thead><tbody>'
        + fr.map((x, ix) => '<tr' + (ix >= 100 ? ' class="fleiri"' : '') + '><td>' + dags(x.date) + '</td><td>' + esc(x.employee) + '</td><td>' + esc(x.verk) + '</td><td>' + esc(STUTT[x.flokkur] || '') + '</td><td class="n">' + klst(x.hours) + '</td></tr>').join('')
        + '</tbody></table>'
        + (fr.length > 100 ? '<button type="button" class="tg-btn" data-tg-allar style="margin-top:8px">Sýna allar ' + fr.length + '</button>' : '');
      const ab = resEl.querySelector('[data-tg-allar]');
      if (ab) ab.addEventListener('click', () => { const t = resEl.querySelector('[data-tg-tbl]'); const on = t.classList.toggle('allar'); ab.textContent = on ? 'Sýna færri' : 'Sýna allar ' + fr.length; });
    };
    const geyma = () => vista('timagreining_sia', { verk: fVerk, emp: fEmp, man: fMon });
    selV.addEventListener('change', e => { fVerk = e.target.value; geyma(); teikna(); });
    selE.addEventListener('change', e => { fEmp = e.target.value; geyma(); teikna(); });
    selM.addEventListener('change', e => { fMon = e.target.value; geyma(); teikna(); });
    box.querySelector('[data-tg-hreinsa]').addEventListener('click', () => {
      fVerk = fEmp = fMon = 'all'; selV.value = selE.value = selM.value = 'all'; geyma(); teikna();
    });
    teikna();
  }

  window.BhTimagreining = { render };
})();
