// gagnagrunnur.js — flipinn „Gagnagrunnur" (🗄️) í hub-inum (11.12.2026).
// Stemmir Excel-reikningsyfirlitið á móti því sem komið er í kerfið, per ár.
// Gögn: GET /api/gagnagrunnur → { ar:[ { ar, excel_reikn, excel_kredit, kerfi_reikn,
//   k_uttekt, k_bud, k_brunak, k_ovisst, kerfi_tengt, skyrslur, hlekkir_daudir,
//   hlekkir_lifandi, hlekkir_oprofad, alls_skjol, full_par, par_med_taekjatolu,
//   samraemi_taeki, vantar_i_kerfi } ] }. Aðeins lestur — skrifar engin gögn.
// Útlit: Boss-þema (theme.css tokens --gold/--card/--line/--ink/--muted/--green/--red/
//   --blue/--navy). Þéttir, fjölbreyttir mælar í stíl Yfirlit-flipans.
(function () {
  'use strict';

  // ISK-stíll: engin aukastaf, þúsundapunktur (regex svo það virki á vél án is-IS).
  const fmt = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const pct = (a, b) => (b ? Math.round((Number(a) || 0) / b * 100) : 0);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // state / save / sýnar-kynslóð eru lexical globals í index.html (let/function),
  // ekki á window — náð bara með typeof-vörn (kastar ekki þótt þau vanti).
  const kynslod = () => { try { return (typeof __synKynslod === 'number') ? __synKynslod : null; } catch (_) { return null; } };
  const erUrelt = (gen) => { try { return (typeof gen === 'number') && (typeof synUrelt === 'function') && synUrelt(gen); } catch (_) { return false; } };
  const ggSel = () => { try { return (typeof state === 'object' && state && state.ui && state.ui.gg_ar) || null; } catch (_) { return null; } };
  const ggSetSel = (yr) => { try { if (typeof state === 'object' && state && state.ui) { state.ui.gg_ar = yr; if (typeof save === 'function') save(); } } catch (_) {} };

  function stilar() {
    if (document.getElementById('gg-stilar')) return;
    const s = document.createElement('style');
    s.id = 'gg-stilar';
    s.textContent = [
      '.gg-wrap{max-width:1180px;margin:0 auto;padding:4px 0 56px;color:var(--ink,#161513)}',
      '.gg-head{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;margin:6px 0 20px}',
      '.gg-kick{font-family:var(--font-mono,monospace);font-size:11px;letter-spacing:.18em;color:var(--gold-deep,#8f6a1c);font-weight:600}',
      '.gg-h1{font-family:var(--font-display,Georgia,serif);font-weight:800;font-size:30px;line-height:1.05;margin:3px 0 4px}',
      '.gg-sub{font-size:13px;color:var(--muted,#6f685c);max-width:620px}',
      '.gg-yrseg{display:flex;flex-wrap:wrap;max-width:100%;gap:4px;background:var(--bg-2,#ece7dc);border:1px solid var(--border,#cfc8b9);border-radius:11px;padding:4px}',
      '.gg-yr{appearance:none;border:0;background:transparent;font-family:var(--font-mono,monospace);font-weight:600;font-size:14px;color:var(--ink-2,#4a463f);padding:7px 15px;border-radius:8px;cursor:pointer;transition:.12s}',
      '.gg-yr:hover{background:rgba(201,165,74,.14)}',
      '.gg-yr.on{background:var(--navy,#161513);color:#f4efe2;box-shadow:0 1px 3px rgba(0,0,0,.25)}',
      // section heads
      '.gg-sh{display:flex;align-items:center;gap:10px;margin:26px 0 12px}',
      '.gg-sh .n{font-family:var(--font-mono,monospace);font-size:11px;font-weight:700;color:#fff;background:var(--navy,#161513);border-radius:5px;padding:2px 6px}',
      '.gg-sh .t{font-family:var(--font-display,Georgia,serif);font-weight:700;font-size:16px}',
      '.gg-sh .r{flex:1;height:1px;background:var(--line,#e6e1d6)}',
      '.gg-sh .m{font-size:11px;color:var(--muted,#6f685c)}',
      // top strip
      '.gg-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}',
      '.gg-kpi{background:var(--card,#fff);border:1px solid var(--line,#e6e1d6);border-radius:13px;padding:15px 16px;box-shadow:var(--kpi-shadow,0 1px 2px rgba(0,0,0,.05));display:flex;flex-direction:column;gap:3px;min-width:0}',
      '.gg-kpi .lbl{font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--muted,#6f685c);font-weight:600}',
      '.gg-kpi .num{font-family:var(--font-display,Georgia,serif);font-weight:800;font-size:30px;line-height:1;letter-spacing:-.01em}',
      '.gg-kpi .num small{font-family:var(--font-ui,system-ui);font-size:13px;font-weight:600;color:var(--muted,#6f685c);letter-spacing:0}',
      '.gg-kpi .ft{font-size:11.5px;color:var(--muted,#6f685c)}',
      '.gg-kpi.warn{border-color:#e4c892;background:linear-gradient(180deg,#fdf7e9,#fff)}',
      '.gg-kpi.warn .num{color:var(--red,#b5522a)}',
      '.gg-kpi.gauge{align-items:center;flex-direction:row;gap:14px}',
      // radial gauge
      '.gg-gauge{width:74px;height:74px;border-radius:50%;flex:0 0 auto;display:grid;place-items:center;position:relative}',
      '.gg-gauge::after{content:"";position:absolute;inset:9px;border-radius:50%;background:var(--card,#fff)}',
      '.gg-gauge .gv{position:relative;z-index:1;font-family:var(--font-mono,monospace);font-weight:700;font-size:17px;color:var(--ink,#161513)}',
      // card
      '.gg-card{background:var(--card,#fff);border:1px solid var(--line,#e6e1d6);border-radius:13px;padding:16px 18px;box-shadow:var(--kpi-shadow,0 1px 2px rgba(0,0,0,.05))}',
      // progress rows
      '.gg-prow{display:grid;grid-template-columns:52px 1fr auto;align-items:center;gap:12px;padding:9px 0;border-bottom:1px dashed var(--line,#e6e1d6)}',
      '.gg-prow:last-child{border-bottom:0}',
      '.gg-prow .yr{font-family:var(--font-mono,monospace);font-weight:700;font-size:14px;color:var(--ink-2,#4a463f)}',
      '.gg-bar{position:relative;height:22px;border-radius:7px;background:var(--bg-2,#ece7dc);overflow:hidden}',
      '.gg-bar>span{position:absolute;inset:0 auto 0 0;border-radius:7px;background:linear-gradient(90deg,var(--green,#2f7a4a),#3b946a)}',
      '.gg-bar.over>span{background:linear-gradient(90deg,var(--gold,#c9a54a),var(--accent,#b8892e))}',
      '.gg-bar .bt{position:absolute;inset:0;display:flex;align-items:center;padding:0 9px;font-size:11px;font-weight:700;color:var(--ink,#161513);text-shadow:0 0 3px #fff,0 0 2px #fff}',
      '.gg-pmeta{text-align:right;font-size:12px;min-width:150px}',
      '.gg-pmeta b{font-family:var(--font-mono,monospace)}',
      '.gg-pmeta .v{color:var(--red,#b5522a);font-weight:700}',
      // stacked composition
      '.gg-stk{display:flex;height:26px;border-radius:7px;overflow:hidden;border:1px solid var(--line,#e6e1d6)}',
      '.gg-stk>span{display:block;height:100%}',
      '.gg-seg-ut{background:var(--green,#2f7a4a)}',
      '.gg-seg-bud{background:var(--blue,#5980a6)}',
      '.gg-seg-br{background:var(--gold,#c9a54a)}',
      '.gg-seg-ov{background:#b8b0a1}',
      '.gg-legend{display:flex;flex-wrap:wrap;gap:12px;margin-top:11px;font-size:11.5px;color:var(--ink-2,#4a463f)}',
      '.gg-legend i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:5px;vertical-align:-1px}',
      '.gg-legend b{font-family:var(--font-mono,monospace);margin-left:4px}',
      // small tiles grid
      '.gg-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}',
      '.gg-tile{background:var(--card,#fff);border:1px solid var(--line,#e6e1d6);border-radius:12px;padding:13px 15px;box-shadow:var(--kpi-shadow,0 1px 2px rgba(0,0,0,.05))}',
      '.gg-tile .lbl{font-size:11px;letter-spacing:.03em;text-transform:uppercase;color:var(--muted,#6f685c);font-weight:600}',
      '.gg-tile .num{font-family:var(--font-display,Georgia,serif);font-weight:800;font-size:24px;line-height:1.05;margin-top:3px}',
      '.gg-tile .num small{font-family:var(--font-ui,system-ui);font-size:12px;font-weight:600;color:var(--muted,#6f685c)}',
      '.gg-tile .ft{font-size:11px;color:var(--muted,#6f685c);margin-top:2px}',
      '.gg-tile.red{border-color:#e6c2b4}.gg-tile.red .num{color:var(--red,#b5522a)}',
      // tri-match + note
      '.gg-tri{display:grid;grid-template-columns:auto 1fr;gap:18px;align-items:center}',
      '@media(max-width:560px){.gg-tri{grid-template-columns:1fr}}',
      '.gg-tri .big{font-family:var(--font-display,Georgia,serif);font-weight:800;font-size:34px;line-height:1}',
      '.gg-tri .big small{font-family:var(--font-ui,system-ui);font-size:15px;font-weight:600;color:var(--muted,#6f685c)}',
      '.gg-note{background:var(--bg-2,#ece7dc);border:1px solid var(--border,#cfc8b9);border-left:3px solid var(--gold,#c9a54a);border-radius:9px;padding:11px 14px;font-size:12.5px;color:var(--ink-2,#4a463f);line-height:1.5}',
      '.gg-note b{color:var(--ink,#161513)}',
      '.gg-empty{padding:50px 20px;text-align:center;color:var(--muted,#6f685c)}',
    ].join('\n');
    document.head.appendChild(s);
  }

  function sh(n, title, meta) {
    return '<div class="gg-sh"><span class="n">' + n + '</span><span class="t">' + title + '</span><span class="r"></span>' + (meta ? '<span class="m">' + meta + '</span>' : '') + '</div>';
  }

  // Top summary strip for the selected year.
  function stripHtml(row) {
    const tengtP = pct(row.kerfi_tengt, row.kerfi_reikn);
    const deg = Math.round(tengtP / 100 * 360);
    const vantarWarn = (Number(row.vantar_i_kerfi) || 0) > 0;
    return '' +
      '<div class="gg-kpi"><span class="lbl">Excel reikningar</span>' +
        '<span class="num">' + fmt(row.excel_reikn) + '</span>' +
        '<span class="ft">+ ' + fmt(row.excel_kredit) + ' kreditfærðir</span></div>' +
      '<div class="gg-kpi"><span class="lbl">Í kerfinu</span>' +
        '<span class="num">' + fmt(row.kerfi_reikn) + '<small> / ' + fmt(row.excel_reikn) + '</small></span>' +
        '<span class="ft">úttekt ' + fmt(row.k_uttekt) + ' · búð ' + fmt(row.k_bud) + ' · brunak. ' + fmt(row.k_brunak) + ' · óvíst ' + fmt(row.k_ovisst) + '</span></div>' +
      '<div class="gg-kpi ' + (vantarWarn ? 'warn' : '') + '"><span class="lbl">Vantar í kerfið</span>' +
        '<span class="num">' + (vantarWarn ? fmt(row.vantar_i_kerfi) : '0') + '</span>' +
        '<span class="ft">' + (vantarWarn ? 'Excel − kerfi — mest búðarsala sem var aldrei vísað inn' : 'kerfi ≥ Excel (hluti úr ári)') + '</span></div>' +
      '<div class="gg-kpi gauge"><div class="gg-gauge" style="background:conic-gradient(var(--gold,#c9a54a) ' + deg + 'deg, var(--line,#e6e1d6) 0)">' +
        '<span class="gv">' + tengtP + '%</span></div>' +
        '<div style="min-width:0"><span class="lbl">Tengt á fyrirtæki</span>' +
        '<div class="num" style="font-size:22px">' + fmt(row.kerfi_tengt) + '</div>' +
        '<span class="ft">af ' + fmt(row.kerfi_reikn) + ' í kerfinu</span></div></div>';
  }

  // Excel vs kerfi coverage bars, one per year.
  function coverageHtml(rows) {
    return rows.map((r) => {
      const p = pct(r.kerfi_reikn, r.excel_reikn);
      const over = p > 100;
      const w = Math.min(100, p);
      const vantar = Number(r.vantar_i_kerfi) || 0;
      return '<div class="gg-prow">' +
        '<span class="yr">' + r.ar + '</span>' +
        '<div class="gg-bar ' + (over ? 'over' : '') + '"><span style="width:' + w + '%"></span>' +
          '<span class="bt">' + fmt(r.kerfi_reikn) + ' / ' + fmt(r.excel_reikn) + ' · ' + p + '%</span></div>' +
        '<div class="gg-pmeta">' + (vantar > 0
          ? 'vantar <span class="v">' + fmt(vantar) + '</span>'
          : (over ? 'hluti úr ári' : '<b>fullt</b>')) + '</div>' +
        '</div>';
    }).join('');
  }

  // Composition stacked bars (búð/úttekt/brunak/óvíst of what's in the system).
  function compHtml(rows) {
    return rows.map((r) => {
      const tot = (Number(r.k_uttekt) || 0) + (Number(r.k_bud) || 0) + (Number(r.k_brunak) || 0) + (Number(r.k_ovisst) || 0);
      const w = (v) => (tot ? (Number(v) || 0) / tot * 100 : 0).toFixed(2) + '%';
      return '<div style="margin:0 0 15px">' +
        '<div style="display:flex;justify-content:space-between;font-size:12px;margin:0 0 5px">' +
          '<b style="font-family:var(--font-mono,monospace);font-size:13px">' + r.ar + '</b>' +
          '<span style="color:var(--muted,#6f685c)">' + fmt(tot) + ' í kerfinu</span></div>' +
        '<div class="gg-stk">' +
          '<span class="gg-seg-ut" style="width:' + w(r.k_uttekt) + '" title="Úttekt ' + fmt(r.k_uttekt) + '"></span>' +
          '<span class="gg-seg-bud" style="width:' + w(r.k_bud) + '" title="Búð ' + fmt(r.k_bud) + '"></span>' +
          '<span class="gg-seg-br" style="width:' + w(r.k_brunak) + '" title="Brunakerfi ' + fmt(r.k_brunak) + '"></span>' +
          '<span class="gg-seg-ov" style="width:' + w(r.k_ovisst) + '" title="Óvíst ' + fmt(r.k_ovisst) + '"></span>' +
        '</div></div>';
    }).join('') +
    '<div class="gg-legend">' +
      '<span><i style="background:var(--green,#2f7a4a)"></i>Úttekt</span>' +
      '<span><i style="background:var(--blue,#5980a6)"></i>Búð</span>' +
      '<span><i style="background:var(--gold,#c9a54a)"></i>Brunakerfi</span>' +
      '<span><i style="background:#b8b0a1"></i>Óvíst</span>' +
    '</div>';
  }

  // Small stat tiles for the selected year.
  function tilesHtml(r) {
    const tengtP = pct(r.kerfi_tengt, r.kerfi_reikn);
    const parP = pct(r.full_par, r.kerfi_reikn);
    return '' +
      '<div class="gg-tile"><span class="lbl">Tengt á fyrirtæki</span>' +
        '<div class="num">' + fmt(r.kerfi_tengt) + '<small> · ' + tengtP + '%</small></div>' +
        '<div class="ft">af ' + fmt(r.kerfi_reikn) + ' reikningum í kerfinu</div></div>' +
      '<div class="gg-tile"><span class="lbl">Skýrslur</span>' +
        '<div class="num">' + fmt(r.skyrslur) + '</div>' +
        '<div class="ft">af ' + fmt(r.alls_skjol) + ' skjölum alls</div></div>' +
      '<div class="gg-tile"><span class="lbl">Full pör</span>' +
        '<div class="num">' + fmt(r.full_par) + '<small> · ' + parP + '%</small></div>' +
        '<div class="ft">skýrsla ↔ reikningur · þekja af kerfinu</div></div>' +
      '<div class="gg-tile red"><span class="lbl">Dauðir hlekkir</span>' +
        '<div class="num">' + fmt(r.hlekkir_daudir) + '</div>' +
        '<div class="ft">lifandi ' + fmt(r.hlekkir_lifandi) + '</div></div>' +
      '<div class="gg-tile"><span class="lbl">Óprófaðir hlekkir</span>' +
        '<div class="num">' + fmt(r.hlekkir_oprofad) + '</div>' +
        '<div class="ft">bíða prófunar</div></div>';
  }

  // Tri-match (report = invoice = device count) — honest denominator.
  function triHtml(r) {
    const haveTk = Number(r.par_med_taekjatolu) || 0;
    const ok = Number(r.samraemi_taeki) || 0;
    const p = pct(ok, haveTk);
    return '<div class="gg-tri">' +
      '<div><div class="big">' + fmt(ok) + '<small> / ' + fmt(haveTk) + '</small></div>' +
        '<div style="font-size:11.5px;color:var(--muted,#6f685c);margin-top:4px">' + p + '% af pörum með tækjatölu</div></div>' +
      '<div class="gg-note">Aðeins <b>' + fmt(haveTk) + ' pör</b> bera tækjatölu skýrslunnar — þrísamræmið (tæki = skýrsla = reikningur) er reiknað af þeim, ekki af öllum ' +
        fmt(r.full_par) + ' pörunum. Full T=S=I-úttekt (þ.m.t. úttektartölur) er á Veiðinni / factcheck, ekki hér.</div>' +
    '</div>';
  }

  function draw(container, rows, sel) {
    const row = rows.find((x) => Number(x.ar) === Number(sel)) || rows[rows.length - 1];
    const yrBtns = rows.map((r) =>
      '<button type="button" class="gg-yr ' + (Number(r.ar) === Number(row.ar) ? 'on' : '') + '" data-gg-yr="' + r.ar + '">' + r.ar + '</button>'
    ).join('');

    container.innerHTML =
      '<div class="gg-wrap">' +
        '<div class="gg-head">' +
          '<div><div class="gg-kick">GAGNAGRUNNUR</div>' +
            '<h1 class="gg-h1">Excel \u2194 kerfi</h1>' +
            '<div class="gg-sub">Reikningsyfirlitið úr Excel borið saman við það sem komið er í kerfið \u00b7 valið ár: <b>' + row.ar + '</b></div></div>' +
          '<div class="gg-yrseg" id="gg-yrseg">' + yrBtns + '</div>' +
        '</div>' +

        sh('01', 'Valið ár \u2014 ' + row.ar, 'samantekt') +
        '<div class="gg-strip">' + stripHtml(row) + '</div>' +

        sh('02', 'Excel vs kerfi', 'þekja reikninga per ár') +
        '<div class="gg-card">' + coverageHtml(rows) + '</div>' +

        sh('03', 'Hvað er komið inn', 'skipting kerfisins per ár') +
        '<div class="gg-card">' + compHtml(rows) +
          '<div class="gg-note" style="margin-top:14px">Búð/úttekt-skiptingin er <b>af því sem komið er í kerfið</b> \u2014 Excel-skjalið sjálft ber ekki þá flokkun. ' +
          '„Vantar í kerfið" (Excel \u2212 kerfi) er að stærstum hluta <b>búðarsala sem var aldrei vísað inn</b>, ekki úttektir.</div></div>' +

        sh('04', 'Lykiltölur ' + row.ar, 'tenging \u00b7 skjöl \u00b7 hlekkir') +
        '<div class="gg-tiles">' + tilesHtml(row) + '</div>' +

        sh('05', 'Þrísamræmi', 'skýrsla = reikningur = tækjafjöldi \u00b7 ' + row.ar) +
        '<div class="gg-card">' + triHtml(row) + '</div>' +
      '</div>';

    const seg = container.querySelector('#gg-yrseg');
    if (seg) seg.addEventListener('click', (e) => {
      const b = e.target.closest('[data-gg-yr]');
      if (!b) return;
      const yr = Number(b.getAttribute('data-gg-yr'));
      ggSetSel(yr);
      draw(container, rows, yr);
    });
  }

  window.renderGagnagrunnur = function (t) {
    stilar();
    const container = document.getElementById('view');
    if (!container) return;
    const gen = kynslod();
    container.innerHTML = '<div class="gg-wrap"><div class="gg-empty">Sæki samantekt\u2026</div></div>';

    const sel = ggSel();

    const render = (rows) => {
      if (erUrelt(gen)) return; // sýn skipt út á meðan
      if (!Array.isArray(rows) || !rows.length) {
        container.innerHTML = '<div class="gg-wrap"><div class="gg-empty">Engin gögn.</div></div>';
        return;
      }
      rows.sort((a, b) => Number(a.ar) - Number(b.ar));
      // Sjálfgefið: nýjasta HEILA árið (ár < líðandi almanaksár).
      const nu = new Date().getFullYear();
      const heil = rows.filter((r) => Number(r.ar) < nu);
      const def = sel || (heil.length ? heil[heil.length - 1].ar : rows[rows.length - 1].ar);
      draw(container, rows, def);
    };

    if (window.__ggData) { render(window.__ggData); return; }
    fetch('/api/gagnagrunnur', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { window.__ggData = (d && Array.isArray(d.ar)) ? d.ar : []; render(window.__ggData); })
      .catch((e) => {
        if (erUrelt(gen)) return;
        container.innerHTML = '<div class="gg-wrap"><div class="gg-empty">Náði ekki í gögn \u2014 ' + esc(String(e && e.message || e)) + '</div></div>';
      });
  };

  // Sjálf-lækning: á beinni djúptengingu (#gagnagrunnur cold load) keyrir dispatcher-inn
  // render() áður en þessi defer-skrifta hleðst, svo „hleðst…" fallback-inn situr eftir.
  // Þegar skriftan loks hleðst: ef flipinn er valinn og fallback-inn sést, teikna strax.
  try {
    var _h = (location.hash || '').replace('#', '');
    var _vw = document.getElementById('view');
    var _virkur = _h === 'gagnagrunnur' || (typeof state !== 'undefined' && state && state.activeTab === 'gagnagrunnur');
    if (_vw && _virkur && !document.getElementById('gg-stilar') && /hleðst/.test(_vw.textContent || '')) {
      window.renderGagnagrunnur({ id: 'gagnagrunnur' });
    }
  } catch (e) { /* hljótt */ }
})();
