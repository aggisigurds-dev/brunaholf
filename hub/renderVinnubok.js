/* hub/renderVinnubok.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderVinnubok


async function renderVinnubok(t){
  $view.innerHTML = `
    <div class="rg-wrap">
      <div class="rg-header kyf-head">
        <div>
          <div class="boss-kicker">Reikningagerð · ${new Date().getFullYear()}</div>
          <h1 class="boss-h1" style="margin-top:6px">Vinnubók</h1>
          <div class="boss-sub">Verkstaðir × mánuðir · reikningur sendur · greitt · upphæð m/vsk · fylgiskjöl · <span class="rg-sub" id="vb-meta" style="display:inline;margin:0;font-size:inherit">Sækir…</span></div>
          <div class="boss-meta">Manual vinnusíða · breyttu reikningsupphæð per glugga, tengdu hvaða skjal sem er úr Drive (mappa verkstaðarins eða leit), fela verkstaði sem þú þarft ekki að skoða.</div>
        </div>
        <div class="rg-controls kyf-actions">
          <span data-sync-workflow="timavera" data-sync-label="Tímavera"></span>
          <button id="vb-refresh" class="boss-btn ivory" type="button"><span class="tv-refresh-icon">↻</span> Sækja</button>
          <button id="vb-month-back" class="boss-btn ivory" type="button" title="Bæta við eldri mánuði">← mánuður</button>
          <button id="vb-month-fwd" class="boss-btn ivory" type="button" title="Bæta við nýrri mánuði">mánuður →</button>
          <button id="vb-collapse-2025" class="boss-btn ivory" type="button" title="Fela 2025 mánuði">📅 Fela 2025</button>
          <span id="vb-hidden-inline" class="vb-hidden-inline" hidden></span>
          <div class="vb-layout-switch" role="group" aria-label="Velja útlit">
            <button type="button" class="vb-layout-btn" data-vb-layout="cards"   title="Spjöld">🃏</button>
            <button type="button" class="vb-layout-btn" data-vb-layout="table"   title="Tafla">📋</button>
            <button type="button" class="vb-layout-btn" data-vb-layout="minimal" title="Mínímal">⚪</button>
          </div>
          <div class="vb-filter" role="group" aria-label="Sía eftir merkingu">
            <button type="button" class="vb-filter-btn" data-vb-filter="" title="Sýna allt">Allt</button>
            <button type="button" class="vb-filter-btn" data-vb-filter="green" title="Aðeins grænir punktar">🟢</button>
            <button type="button" class="vb-filter-btn" data-vb-filter="yellow" title="Aðeins gulir punktar">🟡</button>
            <button type="button" class="vb-filter-btn" data-vb-filter="red" title="Aðeins rauðir punktar">🔴</button>
          </div>
          <button class="boss-btn obsidian vb-go-gerd" type="button" title="Opna Gerð Reikninga">🧾 Gerð Reikninga</button>
        </div>
      </div>
      <div class="kyf-cards" id="vb-kpis"></div>
      <div id="vb-grid-host"></div>

      <div class="vb-scratchpad">
        <div class="vb-pad-card">
          <div class="vb-pad-head">
            <h3>📝 Minnispunktar</h3>
            <div class="vb-pad-controls">
              <button type="button" class="vb-pad-btn" id="vb-pad-add-row">+ röð</button>
              <button type="button" class="vb-pad-btn" id="vb-pad-add-col">+ dálkur</button>
              <button type="button" class="vb-pad-btn" id="vb-pad-clear" style="margin-left:8px">Hreinsa allt</button>
            </div>
          </div>
          <div class="vb-pad-hint">Formúla: byrjaðu cellu á <code>=</code> (t.d. <code>=9951*289+137*289</code>) og blur-aðu til að reikna.</div>
          <div id="vb-pad-grid"></div>
        </div>
        <div class="vb-style-card">
          <div class="vb-pad-head">
            <h3>🎨 Stilla útlit</h3>
            <button type="button" class="vb-pad-btn" id="vb-style-reset" style="margin-left:8px">Resetta</button>
          </div>
          <div class="vb-pad-hint">Renndu sliderum til að breyta gluggastærð, letri o.fl. Vistast strax.</div>
          <div class="vb-style-rows" id="vb-style-rows"></div>
        </div>
        <div class="vb-calc-card">
          <div class="vb-pad-head">
            <h3>🧮 Reiknivél</h3>
          </div>
          <div class="vb-pad-hint">Sláðu inn dæmi og Enter til að reikna. Síðustu 8 útreikningar geymdir.</div>
          <input type="text" id="vb-calc-input" class="vb-calc-input" placeholder="t.d. 9951*289+137*289">
          <div id="vb-calc-result" class="vb-calc-result"></div>
          <ul id="vb-calc-history" class="vb-calc-history"></ul>
        </div>
      </div>
    </div>
    <style>
      .vb-grid{width:100%;border-collapse:separate;border-spacing:6px;font-size:12px;background:transparent;font-family:var(--font-ui)}
      .vb-grid th,.vb-grid td{padding:0;vertical-align:top;border-radius:12px}
      .vb-grid th{background:linear-gradient(180deg,var(--tbl-header) 0%,var(--bg-2) 100%);font-weight:700;padding:12px 16px;font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;color:var(--muted);text-align:center;border:1px solid var(--line);box-shadow:0 1px 2px rgba(0,0,0,.03)}
      .vb-row-name{padding:13px 16px;font-weight:700;background:var(--navy);min-width:175px;max-width:230px;line-height:1.3;position:sticky;left:0;z-index:5;color:#fff;font-size:13px;border:1px solid var(--edge-deep);box-shadow:2px 0 5px -2px rgba(15,23,42,.18)}
      .vb-row-name small{display:block;font-weight:500;color:rgba(255,255,255,.78);font-size:11px;margin-top:4px;letter-spacing:.01em}
      /* Larger, prominent worksite name + Drive-folder icon in the name cell */
      .vb-ws-name{display:block;font-size:16px;font-weight:800;line-height:1.25;letter-spacing:-.01em}
      .vb-folder-link{font-size:14px;line-height:1;text-decoration:none;margin-left:6px;border:none;background:transparent;cursor:pointer;padding:0;vertical-align:baseline;opacity:.9;transition:transform .12s,opacity .12s;display:inline-block}
      .vb-folder-link:hover{opacity:1;transform:scale(1.18)}
      .vb-folder-add{opacity:.55;filter:grayscale(.4)}
      .vb-folder-add:hover{opacity:1;filter:none}
      .vb-scan-btn.is-scanning{animation:vb-spin 1s linear infinite}
      @keyframes vb-spin{to{transform:rotate(360deg)}}
      /* One-click-confirm amount suggestion from a scanned Efnislisti file */
      .vb-suggest{display:flex;align-items:center;gap:5px;margin:3px 12px 0;padding:3px 6px;background:var(--blue-bg);border:1px solid var(--edge);border-radius:6px;font-size:10.5px;color:var(--blue-deep);flex-wrap:wrap}
      .vb-suggest-loading{justify-content:center;color:var(--muted);background:var(--tbl-header);border-color:var(--line);font-style:italic}
      .vb-suggest-amt{font-family:'SF Mono','JetBrains Mono','Roboto Mono',Menlo,monospace;font-feature-settings:'tnum' 1;font-weight:700;flex:1;white-space:nowrap}
      .vb-suggest-yes{border:none;background:var(--green);color:#fff;font-weight:700;border-radius:5px;padding:2px 7px;cursor:pointer;font-size:10.5px}
      .vb-suggest-yes:hover{background:var(--green)}
      .vb-suggest-no{border:1px solid var(--edge);background:#fff;color:var(--muted);border-radius:5px;padding:2px 6px;cursor:pointer;font-size:10.5px;line-height:1}
      .vb-suggest-no:hover{background:var(--red-bg);border-color:var(--red-line);color:var(--red-dark)}
      .vb-row-name .vb-hide-btn{color:rgba(255,255,255,.7);border-color:rgba(255,255,255,.3);background:rgba(255,255,255,.08)}
      .vb-row-name .vb-hide-btn:hover{background:rgba(255,255,255,.18);color:#fff;border-color:rgba(255,255,255,.6)}
      .vb-cell{min-width:155px;max-width:205px;padding:0;background:var(--card);overflow:hidden;border:1px solid var(--line);transition:box-shadow .15s,transform .1s;box-shadow:0 1px 2px rgba(15,23,42,.04)}
      .vb-cell:hover{box-shadow:0 4px 12px rgba(15,23,42,.08)}
      .vb-cell-has-hours{background:var(--red-bg);border-color:var(--line-2)}
      .vb-cell-has-invoice{background:var(--card);border-color:var(--green)}
      .vb-cell-mismatch{background:var(--warn-bg);border-color:var(--gold)}
      .vb-cell-corners{display:flex;justify-content:space-between;align-items:center;padding:6px 12px 2px;gap:6px;min-height:22px}
      .vb-corner{display:flex;flex-direction:row;align-items:baseline;gap:5px}
      .vb-corner-r{justify-content:flex-end}
      .vb-corner-label{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted-2);font-weight:600}
      .vb-corner-val{font-family:'SF Mono','JetBrains Mono','Roboto Mono',Menlo,monospace;font-feature-settings:'tnum' 1;font-size:12px;font-weight:600;color:var(--ink);line-height:1.1}
      .vb-corner-val.dim{color:var(--muted-2);font-weight:500}
      .vb-corner-sep{color:var(--edge);margin:0 4px;font-weight:400;font-size:11.5px}
      .vb-cell-main{padding:2px 12px 3px;display:flex;flex-direction:column;align-items:center;gap:0}
      .vb-amount-input{width:100%;padding:5px 10px;border:1.5px solid var(--edge);border-radius:6px;font-family:'SF Mono','JetBrains Mono','Roboto Mono',Menlo,monospace;font-feature-settings:'tnum' 1;font-size:14.5px;font-weight:700;text-align:center;background:#fff;color:var(--ink);transition:all .15s;letter-spacing:-.01em;height:32px;line-height:1}
      .vb-amount-input:hover{border-color:var(--muted-2)}
      .vb-amount-input:focus{border-color:var(--gold-deep);outline:none;box-shadow:0 0 0 3px rgba(180,141,76,.15)}
      .vb-amount-input::placeholder{color:var(--edge);font-weight:500;font-size:12px;letter-spacing:0}
      .vb-amount-currency{display:none}
      .vb-save-status{font-size:9.5px;color:var(--muted-2);text-align:center;height:0;font-weight:500;overflow:hidden;transition:height .15s}
      .vb-save-status:not(:empty){height:11px;margin-top:1px}
      .vb-save-status.vb-save-ok{color:var(--green);font-weight:600}
      .vb-save-status.vb-save-err{color:var(--red);font-weight:600}
      .vb-cell-bottom{padding:5px 12px 7px;border-top:1px solid rgba(203,213,225,.35);margin-top:auto;background:rgba(248,250,252,.5);font-size:11px;line-height:1.3}
      .vb-cell-bottom a,.vb-cell-bottom button{padding:3px 7px !important;font-size:11px !important;line-height:1.3 !important}

      /* Blue divider between worksite rows — clear visual separation */
      .vb-grid tbody tr + tr > td{border-top:3px solid var(--line-2) !important}
      [data-vb-layout="cards"] .vb-grid tbody tr + tr > td{border-top:3px solid var(--line-2) !important}
      [data-vb-layout="minimal"] .vb-grid tbody tr + tr > td{border-top:2px solid var(--edge) !important}

      /* Month header with sum below name — sticky at top */
      .vb-grid thead th{position:sticky;top:0;z-index:4}
      .vb-th-month{padding:8px 12px !important}
      .vb-th-name{font-size:12px;font-weight:700;letter-spacing:.06em;line-height:1.1}
      .vb-th-sum{font-family:'SF Mono','JetBrains Mono','Roboto Mono',Menlo,monospace;font-feature-settings:'tnum' 1;font-size:13px;font-weight:700;margin-top:3px;letter-spacing:0;text-transform:none;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
      [data-vb-layout="cards"] .vb-th-sum,
      [data-vb-layout="table"] .vb-th-sum{color:#fff}
      [data-vb-layout="cards"] .vb-grid thead th{background:var(--navy);color:#fff;border-color:var(--edge-deep);border-radius:8px}
      [data-vb-layout="minimal"] .vb-th-sum{color:var(--ink)}
      .vb-grid thead .vb-row-name{z-index:6}

      /* Totals row in tfoot — sticky at bottom of scroll container so always visible */
      .vb-totals-row td{background:var(--navy);color:#fff;font-weight:700;border-color:var(--edge-deep);box-shadow:0 -4px 10px -2px rgba(15,23,42,.18);position:sticky;bottom:0;z-index:4}
      .vb-totals-row .vb-row-name{background:var(--navy-dark);color:#fff;font-weight:800;text-transform:uppercase;letter-spacing:.05em;font-size:11px;border-color:var(--ink);left:0;z-index:6}
      .vb-totals-row .vb-total-cell{padding:10px 12px;text-align:center;font-family:'SF Mono','JetBrains Mono','Roboto Mono',Menlo,monospace;font-feature-settings:'tnum' 1;font-size:13.5px;letter-spacing:-.01em}
      .vb-totals-row .vb-total-sub{display:block;font-size:9.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.7);margin-top:2px}
      [data-vb-layout="minimal"] .vb-totals-row td{background:var(--ink) !important;color:#fff !important;border-radius:0;border:none;border-top:2px solid var(--ink)}
      [data-vb-layout="cards"] .vb-totals-row td{border-radius:8px}
      .vb-zero-num{color:var(--edge);font-weight:500}
      .vb-year-collapsed{min-width:44px !important;max-width:44px !important;padding:12px 6px;background:linear-gradient(180deg,var(--bg-2) 0%,var(--line) 100%);writing-mode:vertical-rl;text-orientation:mixed;cursor:pointer;text-align:center;color:var(--muted);font-size:11px;letter-spacing:.1em;font-weight:600;border:1px solid var(--edge)}
      .vb-year-collapsed:hover{background:linear-gradient(180deg,var(--blue-bg) 0%,var(--edge) 100%);color:var(--blue-deep);border-color:var(--blue-bg)}

      /* Hidden-worksites pill in the toolbar */
      .vb-hidden-inline{display:inline-flex;align-items:center;gap:8px;padding:6px 10px 6px 12px;background:var(--warn-bg);color:var(--warn);border-radius:8px;font-size:12px;font-weight:600;border:1px solid var(--warn-line);margin-left:4px}
      .vb-hidden-inline button{padding:3px 8px;border:1px solid var(--warn);background:#fff;border-radius:5px;cursor:pointer;font-size:11px;color:var(--warn);font-weight:600}
      .vb-hidden-inline button:hover{background:var(--warn-bg)}

      /* Layout switcher buttons */
      .vb-layout-switch{display:inline-flex;border:1px solid var(--edge);border-radius:8px;overflow:hidden;background:#fff;margin-left:8px}
      .vb-layout-btn{border:none;background:transparent;padding:7px 12px;cursor:pointer;font-size:14px;color:var(--muted);border-right:1px solid var(--line)}
      .vb-layout-btn:last-child{border-right:none}
      .vb-layout-btn:hover{background:var(--bg-2)}
      .vb-layout-btn.active{background:var(--navy-dark);color:#fff;font-weight:600}
      /* Review-dot filter chips */
      .vb-filter{display:inline-flex;border:1px solid var(--edge);border-radius:8px;overflow:hidden;background:#fff;margin-left:8px}
      .vb-filter-btn{border:none;background:transparent;padding:7px 10px;cursor:pointer;font-size:13px;color:var(--muted);border-right:1px solid var(--line);line-height:1}
      .vb-filter-btn:last-child{border-right:none}
      .vb-filter-btn:hover{background:var(--bg-2)}
      .vb-filter-btn.active{background:var(--navy-dark);color:#fff;font-weight:600}

      /* === Layout: TABLE === single rounded card, gradient header, zebra rows */
      [data-vb-layout="table"] .vb-grid{border-collapse:separate;border-spacing:0;background:var(--card);border-radius:var(--radius);overflow:hidden;box-shadow:var(--shadow-sm);border:1px solid var(--line)}
      [data-vb-layout="table"] .vb-grid th,
      [data-vb-layout="table"] .vb-grid td{border:none;border-bottom:1px solid var(--bg-2);border-radius:0;box-shadow:none}
      [data-vb-layout="table"] .vb-grid th{background:var(--navy);color:#fff;font-weight:700;padding:14px 12px}
      [data-vb-layout="table"] .vb-row-name{background:var(--navy);color:#fff;border-right:2px solid var(--edge-deep);box-shadow:2px 0 5px -2px rgba(15,23,42,.18)}
      [data-vb-layout="table"] .vb-row-name small{color:rgba(255,255,255,.78)}
      [data-vb-layout="table"] .vb-grid tbody tr:nth-child(even) .vb-cell{background:var(--tbl-header)}
      [data-vb-layout="table"] .vb-grid tbody tr:nth-child(even) .vb-row-name{background:var(--navy-2)}
      [data-vb-layout="table"] .vb-cell{background:#fff;border-right:1px solid var(--bg-2)}
      [data-vb-layout="table"] .vb-cell-has-invoice .vb-amount-input{color:var(--green);border-color:var(--green-line)}
      [data-vb-layout="table"] .vb-cell-mismatch{background:var(--warn-bg) !important}
      [data-vb-layout="table"] .vb-cell:hover{box-shadow:none;background:var(--hover) !important}

      /* === Layout: MINIMAL === no backgrounds, just lines and text */
      [data-vb-layout="minimal"] .vb-grid{border-collapse:collapse;background:transparent;border-spacing:0}
      [data-vb-layout="minimal"] .vb-grid th,
      [data-vb-layout="minimal"] .vb-grid td{border:none;border-bottom:1px solid var(--line);border-radius:0;box-shadow:none;background:transparent !important}
      [data-vb-layout="minimal"] .vb-grid th{padding:10px 12px;color:var(--muted);border-bottom:2px solid var(--edge)}
      [data-vb-layout="minimal"] .vb-row-name{font-size:13px;color:var(--ink);padding:14px 14px 14px 6px;border-right:none}
      [data-vb-layout="minimal"] .vb-cell{padding:8px 12px}
      [data-vb-layout="minimal"] .vb-corner-label{display:none}
      [data-vb-layout="minimal"] .vb-corner-val{font-size:11px;color:var(--muted-2);font-weight:500}
      [data-vb-layout="minimal"] .vb-amount-input{border:none;background:transparent;font-size:14px;padding:2px 0;border-bottom:1px dashed transparent}
      [data-vb-layout="minimal"] .vb-amount-input:hover{border-bottom-color:var(--edge)}
      [data-vb-layout="minimal"] .vb-amount-input:focus{border-bottom-color:var(--blue-deep);box-shadow:none}
      [data-vb-layout="minimal"] .vb-amount-currency{display:none}
      [data-vb-layout="minimal"] .vb-cell-bottom{padding:4px 0 0;border-top:none;background:transparent}
      [data-vb-layout="minimal"] .vb-cell:hover{box-shadow:none;background:var(--tbl-header) !important}

      /* Review-status dot — click to cycle: empty → yellow → red → empty */
      .vb-review-btn{width:14px;height:14px;padding:0;border-radius:50%;border:1.5px solid var(--edge);background:transparent;cursor:pointer;flex-shrink:0;transition:all .15s;box-shadow:inset 0 0 0 0 transparent}
      .vb-review-btn:hover{border-color:var(--muted-2);transform:scale(1.15)}
      .vb-review-btn.state-green{background:var(--green);border-color:var(--green);box-shadow:0 0 0 1px rgba(21,128,61,.25)}
      .vb-review-btn.state-yellow{background:var(--gold-400);border-color:var(--warn);box-shadow:0 0 0 1px rgba(217,119,6,.2)}
      .vb-review-btn.state-red{background:var(--red);border-color:var(--red-dark);box-shadow:0 0 0 1px rgba(185,28,28,.25)}

      /* === Scratchpad === */
      .vb-scratchpad{display:grid;grid-template-columns:2fr 1fr 1fr;gap:16px;margin-top:24px;padding-top:16px;border-top:1px dashed var(--edge);align-items:stretch;min-height:calc(100vh - 220px)}
      @media(max-width:1200px){.vb-scratchpad{grid-template-columns:1fr 1fr}}
      @media(max-width:780px){.vb-scratchpad{grid-template-columns:1fr}}
      .vb-pad-card,.vb-calc-card,.vb-style-card{background:#fff;border:1px solid var(--line);border-radius:10px;padding:14px 16px;box-shadow:0 1px 3px rgba(15,23,42,.04)}
      .vb-style-rows{display:flex;flex-direction:column;gap:10px;margin-top:6px}
      .vb-style-row{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center}
      .vb-style-row label{font-size:11.5px;font-weight:600;color:var(--ink-2)}
      .vb-style-row input[type=range]{width:100%;accent-color:var(--blue)}
      .vb-style-row .val{font-family:'SF Mono','JetBrains Mono',monospace;font-size:11px;color:var(--ink);font-weight:600;background:var(--bg-2);padding:2px 7px;border-radius:4px;min-width:42px;text-align:center}
      .vb-pad-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap}
      .vb-pad-head h3{margin:0;font-size:14px;color:var(--ink);font-weight:700}
      .vb-pad-hint{font-size:11px;color:var(--muted-2);margin-bottom:10px;line-height:1.4}
      .vb-pad-hint code{background:var(--bg-2);padding:1px 5px;border-radius:3px;font-family:'SF Mono','JetBrains Mono',monospace;font-size:10.5px;color:var(--ink-2)}
      .vb-pad-btn{padding:5px 10px;border:1px solid var(--edge);background:#fff;border-radius:5px;cursor:pointer;font-size:11px;color:var(--ink-2)}
      .vb-pad-btn:hover{background:var(--bg-2);border-color:var(--muted-2)}
      .vb-pad-table{width:100%;border-collapse:collapse;font-family:'SF Mono','JetBrains Mono','Roboto Mono',Menlo,monospace;font-size:12px;font-feature-settings:'tnum' 1}
      .vb-pad-table td{border:1px solid var(--line);padding:0;height:30px;vertical-align:middle}
      .vb-pad-table td:hover{background:var(--tbl-header)}
      .vb-pad-cell{display:block;padding:5px 8px;min-height:26px;outline:none;color:var(--ink)}
      .vb-pad-cell:focus{background:var(--blue-bg);box-shadow:inset 0 0 0 2px var(--blue)}
      .vb-pad-cell.is-formula{color:var(--green);font-weight:600}
      .vb-pad-cell.is-error{color:var(--red)}
      .vb-calc-input{width:100%;padding:8px 10px;border:1.5px solid var(--edge);border-radius:6px;font-family:'SF Mono','JetBrains Mono',monospace;font-size:13px;color:var(--ink);background:#fff}
      .vb-calc-input:focus{border-color:var(--blue);outline:none;box-shadow:0 0 0 3px rgba(59,130,246,.12)}
      .vb-calc-result{font-family:'SF Mono','JetBrains Mono',monospace;font-size:18px;font-weight:700;color:var(--green);text-align:right;padding:8px 10px 4px;min-height:30px}
      .vb-calc-result.is-error{color:var(--red);font-size:13px}
      .vb-calc-history{list-style:none;padding:0;margin:6px 0 0;max-height:200px;overflow-y:auto;border-top:1px dashed var(--line)}
      .vb-calc-history li{padding:6px 8px;border-bottom:1px solid var(--bg-2);font-family:'SF Mono','JetBrains Mono',monospace;font-size:11.5px;display:flex;justify-content:space-between;gap:8px;cursor:pointer}
      .vb-calc-history li:hover{background:var(--tbl-header)}
      .vb-calc-history li .expr{color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .vb-calc-history li .res{color:var(--green);font-weight:600;flex-shrink:0}

      /* Layout switcher */
      .vb-layout-switch{display:inline-flex;border:1px solid var(--edge);border-radius:8px;overflow:hidden;background:#fff;margin-left:8px}
      .vb-layout-btn{border:none;background:transparent;padding:7px 12px;cursor:pointer;font-size:14px;color:var(--muted);transition:all .15s;border-right:1px solid var(--line)}
      .vb-layout-btn:last-child{border-right:none}
      .vb-layout-btn:hover{background:var(--bg-2);color:var(--ink)}
      .vb-layout-btn.active{background:var(--navy-dark);color:#fff;font-weight:600}

      /* ===== Layout: TABLE (single card, gradient header, zebra rows) ===== */
      [data-layout="table"] .vb-grid{border-collapse:separate;border-spacing:0;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 4px 16px rgba(15,23,42,.08);border:1px solid var(--line)}
      [data-layout="table"] .vb-grid th,
      [data-layout="table"] .vb-grid td{border:none;border-bottom:1px solid var(--bg-2);border-radius:0;box-shadow:none}
      [data-layout="table"] .vb-grid th{background:var(--navy);color:#fff;font-weight:700;padding:14px 12px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;border-bottom:none}
      [data-layout="table"] .vb-row-name{background:var(--tbl-header);color:var(--ink);font-weight:700;font-size:13px;border-right:2px solid var(--line);box-shadow:none}
      [data-layout="table"] .vb-grid tbody tr:nth-child(odd) .vb-cell{background:#fff}
      [data-layout="table"] .vb-grid tbody tr:nth-child(even) .vb-cell{background:var(--tbl-header)}
      [data-layout="table"] .vb-grid tbody tr:nth-child(even) .vb-row-name{background:var(--bg-2)}
      [data-layout="table"] .vb-cell{background:#fff;border-right:1px solid var(--bg-2)}
      [data-layout="table"] .vb-cell-has-hours{background:#fff !important}
      [data-layout="table"] .vb-cell-has-invoice .vb-amount-input{color:var(--green);border-color:var(--green-line)}
      [data-layout="table"] .vb-cell-mismatch{background:var(--warn-bg) !important}
      [data-layout="table"] .vb-cell:hover{box-shadow:none;transform:none;background:var(--blue-bg) !important}
      [data-layout="table"] .vb-year-collapsed{background:var(--navy) !important;color:#fff !important;border:none}

      /* ===== Layout: MINIMAL (no colors, just lines and text) ===== */
      [data-layout="minimal"] .vb-grid{border-collapse:collapse;background:transparent;border-spacing:0}
      [data-layout="minimal"] .vb-grid th,
      [data-layout="minimal"] .vb-grid td{border:none;border-bottom:1px solid var(--line);border-radius:0;box-shadow:none;background:transparent !important}
      [data-layout="minimal"] .vb-grid th{padding:10px 12px;font-size:10.5px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.1em;border-bottom:2px solid var(--edge);text-align:right}
      [data-layout="minimal"] .vb-grid th:first-child{text-align:left}
      [data-layout="minimal"] .vb-row-name{font-weight:600;font-size:13px;color:var(--ink);padding:14px 14px 14px 6px;background:transparent !important;border-right:none;box-shadow:none}
      [data-layout="minimal"] .vb-row-name small{font-size:11px;color:var(--muted-2);margin-top:3px}
      [data-layout="minimal"] .vb-cell{padding:8px 12px;min-width:120px;max-width:160px}
      [data-layout="minimal"] .vb-cell-corners{padding:0 0 4px;justify-content:space-between}
      [data-layout="minimal"] .vb-corner-label{display:none}
      [data-layout="minimal"] .vb-corner-val{font-size:11px;color:var(--muted-2);font-weight:500}
      [data-layout="minimal"] .vb-cell-main{padding:0}
      [data-layout="minimal"] .vb-amount-input{border:none;background:transparent;font-size:14px;font-weight:600;padding:2px 0;text-align:right;color:var(--ink);border-bottom:1px dashed transparent}
      [data-layout="minimal"] .vb-amount-input:hover{border-bottom-color:var(--edge)}
      [data-layout="minimal"] .vb-amount-input:focus{border-bottom-color:var(--blue-deep);box-shadow:none;background:transparent}
      [data-layout="minimal"] .vb-amount-currency{display:none}
      [data-layout="minimal"] .vb-cell-bottom{padding:4px 0 0;border-top:none;background:transparent;font-size:10px;opacity:.7}
      [data-layout="minimal"] .vb-cell:hover{box-shadow:none;transform:none;background:var(--tbl-header) !important}
      [data-layout="minimal"] .vb-year-collapsed{background:transparent !important;color:var(--muted-2);border:none}
      .vb-cell-has-hours{background:var(--red-bg)}
      .vb-cell-has-invoice{background:var(--card)}
      .vb-cell-mismatch{background:var(--warn-bg)}
      .vb-line{display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;font-size:11.5px;color:var(--text-dim,var(--muted));gap:6px}
      .vb-line:last-of-type{margin-bottom:5px}
      .vb-line b{color:var(--text,var(--ink));font-weight:600;font-size:12.5px}
      .vb-input{width:82px;padding:6px 9px;border:1px solid var(--border,var(--edge));border-radius:4px;font:inherit;font-size:11.5px;text-align:right;background:#fff}
      .vb-input:focus{border-color:var(--accent,var(--blue));outline:none;box-shadow:0 0 0 2px rgba(10,132,255,.15)}
      .vb-attach{display:flex;align-items:center;gap:6px;margin-top:10px;font-size:11px;padding-top:9px;border-top:1px dashed var(--border,var(--blue-bg))}
      .vb-attach a{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--accent,var(--blue));text-decoration:none}
      .vb-attach a:hover{text-decoration:underline}
      .vb-attach-btn{padding:4px 8px;border:1px solid var(--border,var(--edge));border-radius:4px;background:transparent;font-size:11px;cursor:pointer;color:inherit}
      .vb-attach-btn:hover{background:var(--header-bg,var(--bg-2))}
      .vb-save-mini{font-size:10px;color:var(--text-dim,var(--muted));text-align:right;height:12px;margin-top:2px}
      .vb-save-ok{color:var(--green)}
      .vb-save-err{color:var(--red)}
      .vb-hidden-bar{padding:10px 14px;background:var(--header-bg,var(--bg-2));border-radius:6px;margin-bottom:10px;font-size:12px;color:var(--text-dim,var(--muted))}
      .vb-hide-btn{padding:3px 7px;font-size:11px;background:transparent;border:1px solid var(--border,var(--edge));border-radius:4px;cursor:pointer;color:inherit;float:right;margin-left:6px;opacity:.5}
      .vb-hide-btn:hover{background:var(--red-bg);border-color:#d99;opacity:1}
      .vb-zero{color:var(--text-dim,var(--muted));font-style:italic;opacity:.6}
      /* Drive search modal */
      .vb-modal-bg{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9000;display:flex;align-items:center;justify-content:center}
      .vb-modal{background:var(--card-bg,#fff);color:var(--text,var(--ink));border-radius:10px;width:min(720px,92vw);max-height:85vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.3)}
      .vb-modal-h{padding:14px 18px;border-bottom:1px solid var(--border,var(--blue-bg));font-weight:600;display:flex;align-items:center;justify-content:space-between}
      .vb-modal-x{background:transparent;border:none;font-size:22px;cursor:pointer;color:inherit}
      .vb-modal-body{padding:14px 18px;overflow-y:auto;flex:1}
      .vb-pick-tabs{display:flex;gap:6px;margin-bottom:12px}
      .vb-pick-tab{flex:1;padding:8px 10px;border:1px solid var(--border,var(--edge));border-radius:6px;background:transparent;color:inherit;font:inherit;font-size:13px;cursor:pointer;transition:all .12s}
      .vb-pick-tab:hover{background:var(--header-bg,var(--bg-2))}
      .vb-pick-tab.is-active{background:var(--blue);border-color:var(--blue);color:#fff;font-weight:600}
      .vb-crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-bottom:10px;font-size:12px}
      .vb-crumb{cursor:pointer;color:var(--accent,var(--blue));padding:2px 4px;border-radius:4px}
      .vb-crumb:hover{background:var(--header-bg,var(--bg-2));text-decoration:underline}
      .vb-crumb:last-of-type{font-weight:700;color:inherit;cursor:default}
      .vb-crumb-sep{color:var(--text-dim,var(--muted-2))}
      .vb-search-row{display:flex;gap:6px;margin-bottom:10px}
      .vb-search-row input{flex:1;padding:8px 10px;border:1px solid var(--border,var(--edge));border-radius:5px;font:inherit;background:#fff;color:inherit}
      .vb-file-li{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border:1px solid var(--border,var(--blue-bg));border-radius:5px;margin-bottom:6px;cursor:pointer;background:#fff;color:inherit}
      .vb-file-li:hover{background:var(--header-bg,var(--bg-2));border-color:var(--accent,var(--blue))}
      .vb-file-li small{color:var(--text-dim,var(--muted));font-size:11px;display:block;margin-top:3px}

      /* ═══ Boss-þema (2026-09-03) — fyrirmynd docs/design-boss/pages/vinnubok-boss.html ═══
         Taflan situr í panel með strip-haus („01 Verkstaðir × mánuðir" + litaskýring),
         rjóma-hausar í mono, hvítur frosinn nafndálkur með skugga, mono-upphæðir,
         hljóðlátir reitir; merkingarlitir: blár = rei sendur, grænn = greitt. */
      .rg-wrap .vb-panel{overflow:hidden}
      .rg-wrap .vb-panel-meta{font-size:12.5px;color:var(--ink-2)}
      .rg-wrap .vb-legend{margin-left:auto;display:flex;align-items:center;gap:14px;font-size:11px;color:var(--muted);flex-wrap:wrap}
      .rg-wrap .vb-legend span{display:flex;align-items:center;gap:5px}
      .rg-wrap .vb-legend i{width:14px;height:14px;border-radius:2px;border:1px solid var(--edge);background:#fff;font-style:normal;display:inline-block}
      .rg-wrap .vb-legend i.rei{border-color:#3c5f80;background:#5980a6}
      .rg-wrap .vb-legend i.paid{border-color:#0a2a15;background:#2f7a4a}
      .rg-wrap .vb-legend i.mis{border-color:var(--warn-line);background:var(--warn-bg)}
      .rg-wrap .vb-scroll-wrap{max-height:none !important}
      .rg-wrap [data-vb-layout="table"] .vb-grid{border:0;border-radius:0;box-shadow:none;background:transparent}
      .rg-wrap [data-vb-layout="table"] .vb-grid th{background:#faf8f4;color:var(--muted);font-family:var(--font-mono);font-size:9.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;padding:0 12px;height:40px;border-bottom:1px solid var(--line);border-left:1px solid var(--line);text-align:right}
      .rg-wrap [data-vb-layout="table"] .vb-th-name{font-size:9.5px;font-weight:700;letter-spacing:.14em}
      .rg-wrap [data-vb-layout="table"] .vb-th-sum{font-family:var(--font-mono);font-size:10px;color:var(--gold-deep);letter-spacing:0;text-transform:none;margin-top:3px}
      .rg-wrap [data-vb-layout="table"] .vb-row-name{background:#fff;color:var(--ink);border:0;border-right:1px solid var(--line-2);border-bottom:1px solid var(--line);box-shadow:3px 0 8px -6px rgba(0,0,0,.35);padding:10px 16px}
      .rg-wrap [data-vb-layout="table"] .vb-grid thead .vb-row-name{background:#faf8f4;font-family:var(--font-mono);font-size:9.5px;letter-spacing:.14em;color:var(--muted);text-align:left}
      .rg-wrap [data-vb-layout="table"] .vb-ws-name{font-size:13px;font-weight:700;color:var(--ink)}
      .rg-wrap [data-vb-layout="table"] .vb-row-name small{color:var(--muted);font-family:var(--font-mono);font-size:11px}
      .rg-wrap [data-vb-layout="table"] .vb-row-name .vb-hide-btn{color:var(--muted);border-color:var(--edge);background:transparent}
      .rg-wrap [data-vb-layout="table"] .vb-grid tbody tr:nth-child(even) .vb-cell,.rg-wrap [data-vb-layout="table"] .vb-grid tbody tr:nth-child(even) .vb-row-name{background:#fff}
      .rg-wrap [data-vb-layout="table"] .vb-cell{border-right:0;border-left:1px solid var(--line);border-bottom:1px solid var(--line);background:#fff}
      .rg-wrap [data-vb-layout="table"] .vb-cell:hover{background:var(--row-hover) !important;box-shadow:none}
      .rg-wrap [data-vb-layout="table"] .vb-cell-has-invoice .vb-amount-input{color:var(--green);border-color:transparent}
      .rg-wrap [data-vb-layout="table"] .vb-cell-mismatch{background:var(--warn-bg) !important}
      .rg-wrap .vb-amount-input{font-family:var(--font-mono);font-size:12.5px;font-weight:600;text-align:right;border:1px solid transparent;background:transparent;box-shadow:none;color:var(--ink);height:28px;border-radius:2px}
      .rg-wrap .vb-amount-input:hover{border-color:var(--edge)}
      .rg-wrap .vb-amount-input:focus{border-color:var(--gold-500);box-shadow:0 0 0 3px rgba(201,165,74,.22);background:#fff}
      .rg-wrap .vb-corner-label{color:var(--muted);letter-spacing:.14em;font-size:9px}
      .rg-wrap .vb-corner-val{font-family:var(--font-mono);color:var(--ink)}
      .rg-wrap .vb-corner-val.dim{color:var(--muted-2)}
      .rg-wrap .vb-corner-sep{color:var(--line-2)}
      .rg-wrap .vb-cell-bottom{background:transparent;border-top:1px solid var(--line)}
      .rg-wrap .vb-totals-row td{background:#faf8f4;color:var(--ink);border-color:var(--line);box-shadow:0 -1px 0 var(--line-2)}
      .rg-wrap .vb-totals-row .vb-row-name{background:#faf8f4;color:var(--muted);font-family:var(--font-mono);font-size:10px;letter-spacing:.14em;border-right:1px solid var(--line-2)}
      .rg-wrap .vb-totals-row .vb-total-sub,.rg-wrap .vb-totals-row .vb-row-name .vb-total-sub{color:var(--muted) !important}
      .rg-wrap .vb-totals-row .vb-total-cell{font-family:var(--font-mono);color:var(--ink);text-align:right}
      .rg-wrap .vb-year-collapsed{background:var(--strip-bg) !important;color:var(--muted) !important;border:1px solid var(--line)}
      .rg-wrap .vb-review-btn{border-color:var(--edge)}
      .rg-wrap .vb-review-btn.state-green{background:var(--green);border-color:var(--green);box-shadow:0 0 5px rgba(47,122,74,.5)}
      .rg-wrap .vb-review-btn.state-yellow{background:var(--gold-500);border-color:var(--gold-800);box-shadow:0 0 5px rgba(201,165,74,.5)}
      .rg-wrap .vb-review-btn.state-red{background:var(--red);border-color:#8a3d1e;box-shadow:0 0 5px rgba(181,82,42,.5)}
      .rg-wrap .vb-layout-switch{border:1px solid var(--line-2);border-radius:3px;background:var(--card);margin-left:0;overflow:hidden}
      .rg-wrap .vb-layout-btn{border-right:1px solid var(--line-2);color:var(--ink-2);padding:6px 12px;background:transparent}
      .rg-wrap .vb-layout-btn:hover{background:var(--hover);color:var(--ink)}
      .rg-wrap .vb-layout-btn.active{background:var(--ink);color:var(--on-dark)}
      .rg-wrap .vb-filter{display:inline-flex;border:1px solid var(--line-2);border-radius:3px;overflow:hidden;background:var(--card)}
      .rg-wrap .vb-filter-btn{border:0;border-left:1px solid var(--line-2);background:transparent;padding:6px 12px;cursor:pointer;color:var(--ink-2);font:inherit;font-size:12.5px;font-weight:600;box-shadow:none;border-radius:0}
      .rg-wrap .vb-filter-btn:first-child{border-left:0}
      .rg-wrap .vb-filter-btn.active{background:var(--ink);color:var(--on-dark)}
      .rg-wrap .vb-scratchpad{border-top:0;padding-top:0;margin-top:14px}
      .rg-wrap .vb-pad-card,.rg-wrap .vb-calc-card,.rg-wrap .vb-style-card{background:var(--panel-bg);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--panel-shadow);padding:14px 16px}
      .rg-wrap .vb-pad-head h3{font-family:var(--font-display);font-size:18px;font-weight:700;color:var(--ink);text-shadow:0 1px 0 #fff}
      .rg-wrap .vb-pad-hint{color:var(--muted)}
      .rg-wrap .vb-pad-hint code{background:#ebe6db;color:var(--ink-2);font-family:var(--font-mono)}
      .rg-wrap .vb-pad-btn{padding:0 11px;height:30px;font-size:12px;color:var(--ink)}
      .rg-wrap .vb-pad-table,.rg-wrap .vb-calc-input,.rg-wrap .vb-calc-result,.rg-wrap .vb-calc-history li,.rg-wrap .vb-style-row .val{font-family:var(--font-mono)}
      .rg-wrap .vb-pad-table td{border-color:var(--line)}
      .rg-wrap .vb-pad-table td:hover{background:var(--row-hover)}
      .rg-wrap .vb-pad-cell{color:var(--ink)}
      .rg-wrap .vb-pad-cell:focus{background:var(--info-bg);box-shadow:inset 0 0 0 2px var(--gold-500)}
      .rg-wrap .vb-pad-cell.is-formula,.rg-wrap .vb-calc-result,.rg-wrap .vb-calc-history li .res{color:var(--green)}
      .rg-wrap .vb-pad-cell.is-error,.rg-wrap .vb-calc-result.is-error{color:var(--red)}
      .rg-wrap .vb-calc-input{color:var(--ink)}
      .rg-wrap .vb-calc-input:focus{border-color:var(--gold-500);box-shadow:0 0 0 3px rgba(201,165,74,.22)}
      .rg-wrap .vb-calc-history{border-top-color:var(--line)}
      .rg-wrap .vb-calc-history li{border-bottom-color:var(--line)}
      .rg-wrap .vb-calc-history li .expr{color:var(--muted)}
      .rg-wrap .vb-style-row label{color:var(--ink-2)}
      .rg-wrap .vb-style-row input[type=range]{accent-color:var(--gold-600)}
      .rg-wrap .vb-style-row .val{background:#ebe6db;color:var(--ink)}
      .rg-wrap .vb-hidden-bar{background:var(--strip-bg);border:1px solid var(--line-2);border-radius:var(--radius-sm);color:var(--muted)}
      .rg-wrap .vb-suggest{background:var(--info-bg);border-color:var(--warn-line);color:#7a5a12}
      .rg-wrap .vb-suggest-yes{background:var(--green)}
      .rg-wrap .vb-pick-tab.is-active{background:var(--ink);border-color:var(--ink)}
      .rg-wrap .vb-attach a,.rg-wrap .vb-crumb{color:var(--gold-deep)}
      .rg-wrap .vb-input:focus{border-color:var(--gold-500);box-shadow:0 0 0 2px rgba(201,165,74,.2)}
      .rg-wrap .vb-attach-btn{border-color:var(--edge);background:var(--key-bg);color:var(--ink);border-radius:var(--radius-sm);box-shadow:var(--key-shadow);font-weight:600}
      .rg-wrap .vb-attach-btn[style*="dashed"]{background:var(--well-bg) !important;border:1px dashed #bfb7a6 !important;box-shadow:var(--well-shadow);color:var(--muted) !important}
      .rg-wrap .vb-cell{border-color:var(--line)}
      .rg-wrap .vb-cell-has-hours{background:var(--warn-bg)}
      .rg-wrap .vb-cell-has-invoice{border-color:var(--green-line)}
    </style>
  `;

  const $meta = document.getElementById('vb-meta');
  const $refresh = document.getElementById('vb-refresh');
  const $back = document.getElementById('vb-month-back');
  const $fwd = document.getElementById('vb-month-fwd');
  const $host = document.getElementById('vb-grid-host');
  { const g = document.querySelector('.vb-go-gerd'); if(g) g.addEventListener('click', ()=>{ state.ui.activeTab='gerdreikninga'; save({nav:true}); render(); }); }
  let data = null;

  // persisted state for vinnubok grid (month window, hidden worksites)
  state.ui = state.ui || {};
  if(typeof state.ui.vb_months_back !== 'number') state.ui.vb_months_back = 8;
  if(typeof state.ui.vb_months_fwd !== 'number') state.ui.vb_months_fwd = 0;
  if(!Array.isArray(state.ui.vb_hidden)) state.ui.vb_hidden = [];
  if(!Array.isArray(state.ui.vb_collapsed_years)) state.ui.vb_collapsed_years = [];
  if(!['cards','table','minimal'].includes(state.ui.vb_layout)) state.ui.vb_layout = 'table';
  if(!['','green','yellow','red'].includes(state.ui.vb_review_filter)) state.ui.vb_review_filter = '';

  const VB_URLS = ['/api/worksites?year=combined', '/api/invoice-drafts', '/api/efnislisti-docs'];

  function processResponses(ws, dr, ef){
    data = {
      worksites: ws.worksites || [],
      drafts: {},
      efnislisti: {},   // work documents (doc_type='efnislisti')
      invoices: {},     // invoice / reikningur documents (doc_type='invoice')
      scan: {},   // `${worksite}|${month}` → { amount, snippet, file, status } from folder scan
      rates: window.__rgPricingGuide || {},
    };
    for(const d of (dr.rows || [])){
      data.drafts[`${d.worksite_name}|${d.work_month}`] = d;
    }
    // rows ordered added_at desc → first per cell+type is the most recent
    for(const e of (ef.rows || [])){
      const k = `${e.worksite_name}|${e.work_month}`;
      if(e.doc_type === 'innra') continue; // 🔒 innra viðhengi — ekki kúnna-skjal
      const slot = e.doc_type === 'invoice' ? data.invoices : data.efnislisti;
      if(!slot[k]) slot[k] = { id: e.drive_file_id, title: e.title, url: e.public_url || null };
    }
  }

  const VB_LS_KEY = 'brunaholfVbCache_v1';
  const VB_LS_TTL = 30 * 60 * 1000; // 30 min disk cache (longer than in-memory)

  // Read cache synchronously (no await) — gives instant render if previous data
  // exists in memory OR localStorage. localStorage survives page reloads.
  function renderSkeleton(){
    const months = buildMonths();
    const cells = months.map(() => '<td class="vb-cell" style="opacity:.5"><div style="height:90px;background:linear-gradient(90deg,var(--bg-2) 0%,var(--line) 50%,var(--bg-2) 100%);background-size:200% 100%;animation:vb-shimmer 1.4s linear infinite"></div></td>').join('');
    const rows = Array.from({length:6}, () => `<tr><td class="vb-row-name" style="opacity:.5"><div style="height:14px;width:120px;background:var(--edge);border-radius:3px"></div></td>${cells}</tr>`).join('');
    $host.innerHTML = `
      <style>@keyframes vb-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}</style>
      <div class="vb-scroll-wrap" data-vb-layout="${state.ui.vb_layout || 'table'}" style="overflow-x:auto;max-height:calc(100vh - 220px);overflow-y:auto">
        <table class="vb-grid">
          <thead><tr><th class="vb-row-name">Verkstaður</th>${months.map(ym => `<th class="vb-th-month"><div class="vb-th-name">${monthLabel(ym)}</div></th>`).join('')}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  }
  function readCacheSync(){
    const cache = window.__dataCache || {};
    let hits = VB_URLS.map(u => cache[u]);
    if(hits.every(h => h && h.ok)){
      try { return hits.map(h => JSON.parse(h.body)); } catch {}
    }
    // Fallback: try localStorage (persists across page reloads)
    try {
      const raw = localStorage.getItem(VB_LS_KEY);
      if(!raw) return null;
      const blob = JSON.parse(raw);
      if(Date.now() - blob.ts > VB_LS_TTL) return null;
      return [blob.ws, blob.dr || {rows:[]}, blob.ef || {rows:[]}];
    } catch { return null; }
  }
  function writeCacheLS(ws, dr, ef){
    try {
      localStorage.setItem(VB_LS_KEY, JSON.stringify({ ws, dr, ef, ts: Date.now() }));
    } catch {}
  }

  async function load(opts){
    const force = opts && opts.force;
    let renderedFromCache = false;

    // 1. Instant render from cache if available (no spinner, no wait).
    if(!force){
      const cached = readCacheSync();
      if(cached){
        processResponses(cached[0], cached[1] || {rows:[]}, cached[2] || {rows:[]});
        render();
        renderedFromCache = true;
        $meta.textContent = `${data.worksites.length} verkstaðir · samstillir…`;
      } else {
        // No cache at all → show skeleton table so user sees structure immediately
        renderSkeleton();
        $meta.textContent = 'Sækir…';
      }
    } else {
      $meta.textContent = 'Sækir…';
    }
    $refresh.disabled = true;
    try{
      const [wsR, drR, efR] = await Promise.all([
        cachedFetch(VB_URLS[0], {force: true}),
        cachedFetch(VB_URLS[1], {force: true}).catch(() => null),
        cachedFetch(VB_URLS[2], {force: true}).catch(() => null),
      ]);
      const ws = wsR ? await wsR.json() : { worksites: [] };
      const dr = drR && drR.ok ? await drR.json() : { rows: [] };
      const ef = efR && efR.ok ? await efR.json() : { rows: [] };
      // Snapshot focus so user typing in an input doesn't lose place during re-render.
      const focused = document.activeElement;
      const focusKey = focused && focused.dataset && focused.dataset.vbSaveAmt;
      const selStart = focused && focused.selectionStart;
      processResponses(ws, dr, ef);
      writeCacheLS(ws, dr, ef);
      render();
      if(focusKey){
        const el = document.querySelector(`[data-vb-save-amt="${CSS.escape(focusKey)}"]`);
        if(el){ el.focus(); if(selStart != null) try { el.setSelectionRange(selStart, selStart); } catch {} }
      }
      $meta.textContent = `${data.worksites.length} verkstaðir · uppfært ${new Date().toLocaleTimeString('is-IS')}`;
    }catch(e){
      if(!renderedFromCache) $meta.textContent = 'Villa: '+(e.message||e);
      else $meta.textContent = `${data.worksites.length} verkstaðir · samstilling mistókst`;
    }finally{
      $refresh.disabled = false;
    }
  }

  function buildMonths(){
    const today = new Date();
    const out = [];
    const back = state.ui.vb_months_back || 8;
    const fwd  = state.ui.vb_months_fwd  || 0;
    for(let i = back - 1; i >= -fwd; i--){
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      out.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
    }
    return out;
  }
  function monthLabel(ym){
    const [y,m] = ym.split('-');
    const names = ['Jan','Feb','Mar','Apr','Maí','Jún','Júl','Ágú','Sep','Okt','Nóv','Des'];
    return `${names[parseInt(m,10)-1]} ${y.slice(2)}`;
  }
  function rateFor(project){
    const pg = (data.rates || {})[project];
    return {
      dv: Number(pg?.dagvinna_rate) || 9951,
      ev: Number(pg?.eftirvinna_rate) || 14927,
    };
  }
  function fmtIsk(n){ return n ? Math.round(n).toLocaleString('is-IS') : ''; }
  function isGata(name){
    return /landsspítal|landsspital|nlsh|heklu|dalvegur 30/i.test(name);
  }

  function render(){
    if(!data){ $host.innerHTML = ''; return; }
    const months = buildMonths();
    const hidden = new Set(state.ui.vb_hidden || []);
    const reviewFilter = state.ui.vb_review_filter || '';
    const reviewMap = state.ui.vb_review || {};
    const sites = (data.worksites || []).filter(w => {
      if(/almennt|veikindi|sick|work at home|kaffi|fundir/i.test(w.project)) return false;
      if(hidden.has(w.project)) return false;
      // When a dot filter is on, show only worksites with a matching dot in the visible months.
      if(reviewFilter) return months.some(ym => reviewMap[`${w.project}|${ym}`] === reviewFilter);
      const hasHours = months.some(ym => (w.monthly||{})[ym] > 0);
      const hasInvoiceDraft = months.some(ym => data.drafts[`${w.project}|${ym}`]);
      return hasHours || hasInvoiceDraft || (w.invoice_unpaid||0) > 0;
    });
    // Sort by latest month with activity (Tímavera klst OR a draft) — most recent first.
    const latestActivity = (w) => {
      let latest = '';
      for(const ym of Object.keys(w.monthly || {})){
        if((w.monthly[ym] || 0) > 0 && ym > latest) latest = ym;
      }
      for(const k of Object.keys(data.drafts)){
        if(!k.startsWith(w.project + '|')) continue;
        const m = k.split('|')[1];
        if(m > latest) latest = m;
      }
      return latest;  // '' if no activity
    };
    sites.sort((a,b) => {
      const la = latestActivity(a), lb = latestActivity(b);
      if(la !== lb) return lb.localeCompare(la);  // descending YYYY-MM
      return (b.hours||0) - (a.hours||0);
    });

    const hiddenCount = (state.ui.vb_hidden || []).length;
    const hiddenBar = '';
    // Render the "N faldir" pill in the toolbar instead of above the table
    const $hi = document.getElementById('vb-hidden-inline');
    if($hi){
      if(hiddenCount){
        $hi.hidden = false;
        $hi.innerHTML = `👁 ${hiddenCount} faldir <button type="button" id="vb-unhide-all">↻ Sýna alla</button>`;
      } else {
        $hi.hidden = true;
        $hi.innerHTML = '';
      }
    }

    // Determine which year-collapse buttons to show and which months to fold
    const collapsedYears = new Set(state.ui.vb_collapsed_years || []);
    const yearsInWindow = [...new Set(months.map(ym => ym.slice(0,4)))];
    // months becomes a mixed array: either "YYYY-MM" string or {collapsed_year: "2025"}
    const monthCells = [];
    let lastCollapsedYear = null;
    for(const ym of months){
      const year = ym.slice(0,4);
      if(collapsedYears.has(year)){
        if(lastCollapsedYear !== year){
          monthCells.push({ collapsed_year: year });
          lastCollapsedYear = year;
        }
      } else {
        monthCells.push(ym);
        lastCollapsedYear = null;
      }
    }

    // Per-month totals (sum of invoice amounts across all visible sites)
    const monthTotal = (ym) => {
      let sum = 0;
      for(const w of sites){
        const d = data.drafts[`${w.project}|${ym}`];
        if(d) sum += Number(d.total_m_vsk || 0);
      }
      return sum;
    };
    const grandTotal = monthCells.reduce((acc, mc) => acc + (typeof mc === 'string' ? monthTotal(mc) : 0), 0);

    // ── KPI-spjöldin fjögur (Boss, fyrirmynd docs/design-boss/pages/vinnubok-boss.html)
    // Allt reiknað úr gögnunum sem taflan hefur þegar: drög (total_m_vsk),
    // reikningsskjöl (data.invoices), Tímavera-tímar (w.monthly) og taxti.
    // VB-01 rukkað í ár · VB-02 með reikningsskjali · VB-03 misræmi · VB-04 eftir að rukka.
    (function renderVbKpis(){
      const host = document.getElementById('vb-kpis'); if(!host) return;
      const yr = String(new Date().getFullYear());
      const months = monthCells.filter(mc => typeof mc === 'string');
      let billedKr=0, billedN=0, billedSites=new Set();
      let docKr=0, docN=0;
      let misKr=0, misN=0;
      let todoKr=0, todoSites=new Set();
      const nowYm = new Date().toISOString().slice(0,7);
      const past = months.filter(m => m <= nowYm);
      const newest = past.length ? past[past.length-1] : null;
      for(const w of sites){
        const rates = rateFor(w.project);
        for(const ym of months){
          const key = `${w.project}|${ym}`;
          const d = data.drafts[key];
          const kr = d ? Number(d.total_m_vsk||0) : 0;
          const hours = (w.monthly||{})[ym] || 0;
          const estKr = !isGata(w.project) ? Math.round(hours * rates.dv * 1.24) : 0;
          if(kr > 0 && ym.slice(0,4) === yr){ billedKr += kr; billedN++; billedSites.add(w.project); }
          if(kr > 0 && data.invoices[key]){ docKr += kr; docN++; }
          if(kr > 0 && estKr > 0 && Math.abs(kr-estKr) > Math.max(estKr*0.1, 50000)){ misKr += Math.abs(kr-estKr); misN++; }
          if(newest && ym === newest && kr === 0 && estKr > 0){ todoKr += estKr; todoSites.add(w.project); }
        }
      }
      const pct = billedKr ? Math.round(docKr/billedKr*100) : 0;
      const kpi = (label,value,sub,cg,numColor,dark)=>
        `<div class="boss-kpi${dark?' dark':''}">
          <div class="k-head"><span class="k-label">${escapeHtml(label)}</span><span class="boss-tag">${cg}</span></div>
          <div class="k-num ky-num"${numColor?` style="color:${numColor}"`:''}>${Math.round(value).toLocaleString('is-IS').replace(/,/g,'.')}<span class="boss-kr">kr</span></div>
          <div class="k-meta">${escapeHtml(sub)}</div>
        </div>`;
      host.innerHTML =
        kpi('Rukkað '+yr, billedKr, billedN+' reikningar · '+billedSites.size+' verkstaðir', 'VB-01', '') +
        kpi('Með reikningsskjali', docKr, docN+' reikningar · '+pct+' % af rukkuðu', 'VB-02', 'var(--green)') +
        kpi('Misræmi v. tíma', misKr, misN+' gluggar · reikningur ≠ áætlun', 'VB-03', 'var(--red)') +
        kpi((newest?monthLabel(newest):'Nýjasti mán.')+' · eftir að rukka', todoKr, todoSites.size+' verkstaðir án reiknings', 'VB-04', '', true);
      if(window.bhSetTabCount) window.bhSetTabCount('vinnubok', sites.length);
    })();

    const html = `
      ${hiddenBar}
      <div class="boss-panel vb-panel">
        <div class="boss-panel-head">
          <span class="boss-plate">01</span>
          <span class="boss-panel-title">Verkstaðir × mánuðir</span>
          <span class="vb-panel-meta">${sites.length} verkstaðir</span>
          <span class="vb-legend"><span><i></i>óunnið</span><span><i class="rei"></i>rei sendur</span><span><i class="paid"></i>greitt</span><span><i class="mis"></i>misræmi</span></span>
        </div>
      <div class="vb-scroll-wrap" data-vb-layout="${state.ui.vb_layout || 'cards'}" style="overflow-x:auto;max-height:calc(100vh - 220px);overflow-y:auto">
        <table class="vb-grid">
          <thead>
            <tr>
              <th class="vb-row-name" style="text-align:left">Verkstaður</th>
              ${monthCells.map(mc =>
                typeof mc === 'string'
                  ? `<th class="vb-th-month"><div class="vb-th-name">${monthLabel(mc)}</div>${monthTotal(mc) > 0 ? `<div class="vb-th-sum">${monthTotal(mc).toLocaleString('is-IS')}</div>` : ''}</th>`
                  : `<th class="vb-year-collapsed" data-vb-expand-year="${mc.collapsed_year}" title="Smelltu til að sýna ${mc.collapsed_year} aftur">▶ ${mc.collapsed_year}</th>`
              ).join('')}
            </tr>
          </thead>
          <tbody>
            ${sites.map(w => renderRow(w, monthCells)).join('')}
          </tbody>
          <tfoot>
            <tr class="vb-totals-row">
              <td class="vb-row-name">
                Samtals m. vsk
                <span class="vb-total-sub" style="display:block;font-size:10px;font-weight:600;letter-spacing:.05em;text-transform:none;color:rgba(255,255,255,.85);margin-top:3px;font-family:'SF Mono','JetBrains Mono',monospace">${grandTotal > 0 ? grandTotal.toLocaleString('is-IS') + ' kr' : '—'}</span>
              </td>
              ${monthCells.map(mc =>
                typeof mc === 'string'
                  ? `<td class="vb-total-cell">${monthTotal(mc) > 0 ? monthTotal(mc).toLocaleString('is-IS') : '—'}<span class="vb-total-sub">m. vsk</span></td>`
                  : `<td class="vb-year-collapsed" data-vb-expand-year="${mc.collapsed_year}">…</td>`
              ).join('')}
            </tr>
          </tfoot>
        </table>
      </div>
      </div>
    `;
    $host.innerHTML = html;

    // wire cell events
    $host.querySelectorAll('[data-vb-save-amt]').forEach(input => {
      // Snapshot the value on focus so we can detect if the user actually changed it.
      // Without this, just tab-clicking through cells would save null and wipe data.
      input.addEventListener('focus', () => { input.dataset.vbInitial = input.value; });
      input.addEventListener('blur', () => {
        const initial = input.dataset.vbInitial;
        if (initial !== undefined && input.value === initial) return;  // no real change
        saveAmount(input);
      });
      input.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); input.blur(); } });
    });
    $host.querySelectorAll('[data-vb-attach]').forEach(btn => {
      btn.onclick = () => openDriveSearch(btn.dataset.vbAttach, 'efnislisti');
    });
    $host.querySelectorAll('[data-vb-attach-inv]').forEach(btn => {
      btn.onclick = () => openDriveSearch(btn.dataset.vbAttachInv, 'invoice');
    });
    // Review-status cycle: empty → yellow → red → empty
    $host.querySelectorAll('[data-vb-review]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.vbReview;
        state.ui.vb_review = state.ui.vb_review || {};
        const cur = state.ui.vb_review[key];
        // Cycle: none → green → yellow → red → none
        const next = cur === 'green' ? 'yellow' : cur === 'yellow' ? 'red' : cur === 'red' ? undefined : 'green';
        if(next) state.ui.vb_review[key] = next;
        else delete state.ui.vb_review[key];
        save();
        btn.className = 'vb-review-btn' + (next ? ' state-'+next : '');
        btn.title = next === 'green'  ? 'Staðfest / tilbúið'
                  : next === 'yellow' ? 'Ágiskun — skoða betur'
                  : next === 'red'    ? 'Þarfnast nánari skoðunar / sönnunar'
                  : 'Smelltu til að merkja: grænt = staðfest, gult = ágiskun, rautt = skoða betur';
      };
    });
    $host.querySelectorAll('[data-vb-hide]').forEach(btn => {
      btn.onclick = () => {
        const project = btn.dataset.vbHide;
        if(!state.ui.vb_hidden.includes(project)){
          state.ui.vb_hidden.push(project);
          save(); render();
        }
      };
    });
    const $unhide = document.getElementById('vb-unhide-all');
    if($unhide){
      $unhide.onclick = () => { state.ui.vb_hidden = []; save(); render(); };
    }
    // Link a Drive folder to the worksite (when none is set yet)
    $host.querySelectorAll('[data-vb-folder]').forEach(btn => {
      btn.onclick = async () => {
        const project = btn.dataset.vbFolder;
        const url = (prompt(`Límdu inn Drive-slóð á möppu fyrir „${project}":`) || '').trim();
        if(!url) return;
        const w = (data.worksites || []).find(x => x.project === project);
        try {
          const r = await fetch('/api/worksites', {
            method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify({ project_name: project, year: new Date().getFullYear(), drive_folder_url: url, updated_by: 'vinnubok' }),
          });
          if(!r.ok) throw new Error('HTTP '+r.status);
          if(w){ w.status = w.status || {}; w.status.drive_folder_url = url; }
          render();
        } catch(e){ alert('Tenging mistókst: '+(e.message||e)); }
      };
    });
    // Link the payer company's Payday ledger overview to the worksite
    $host.querySelectorAll('[data-vb-payday]').forEach(btn => {
      btn.onclick = async () => {
        const project = btn.dataset.vbPayday;
        const w = (data.worksites || []).find(x => x.project === project);
        const cur = (w && w.status && w.status.payday_url) || '';
        const url = (prompt(`Payday-slóð á greiðanda fyrir „${project}" (yfirlit / ledgerAccountStatement):`, cur) || '').trim();
        if(url === cur) return;  // unchanged / cancelled
        try {
          const r = await fetch('/api/worksites', {
            method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify({ project_name: project, year: new Date().getFullYear(), payday_url: url || null, updated_by: 'vinnubok' }),
          });
          if(!r.ok) throw new Error('HTTP '+r.status);
          if(w){ w.status = w.status || {}; w.status.payday_url = url || null; }
          render();
        } catch(e){ alert('Tenging mistókst: '+(e.message||e)); }
      };
    });
    // Scan the worksite's Drive folder → link Efnislistar to months + suggest amounts
    $host.querySelectorAll('[data-vb-scan]').forEach(btn => {
      btn.onclick = () => runScan(btn.dataset.vbScan, btn);
    });
    // Accept a scanned amount suggestion (writes it into the cell + persists)
    $host.querySelectorAll('[data-vb-accept]').forEach(btn => {
      btn.onclick = async () => {
        const key = btn.dataset.vbAccept;
        const sug = (data.scan || {})[key];
        if(!sug || !sug.amount) return;
        const input = $host.querySelector(`[data-vb-save-amt="${CSS.escape(key)}"]`);
        if(input){
          input.value = Number(sug.amount).toLocaleString('is-IS');
          await saveAmount(input);
        }
        delete data.scan[key];
        render();
      };
    });
    // Dismiss a suggestion without applying it
    $host.querySelectorAll('[data-vb-dismiss]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.vbDismiss;
        if(data.scan) delete data.scan[key];
        render();
      };
    });
    // Click a collapsed year column → expand it
    $host.querySelectorAll('[data-vb-expand-year]').forEach(el => {
      el.onclick = () => {
        const year = el.dataset.vbExpandYear;
        state.ui.vb_collapsed_years = (state.ui.vb_collapsed_years || []).filter(y => y !== year);
        save(); render();
      };
    });
  }

  function renderRow(w, monthCells){
    const cust = (w.mapped_customers || [])[0] || '';
    const rates = rateFor(w.project);
    const driveUrl = w.status?.drive_folder_url || '';
    const paydayUrl = w.status?.payday_url || '';
    const paydayLink = paydayUrl
      ? `<a class="vb-folder-link" href="${escapeAttr(paydayUrl)}" target="_blank" rel="noopener" title="Opna greiðanda í Payday${cust ? ' ('+escapeAttr(cust)+')' : ''}">💳</a><button type="button" class="vb-folder-link vb-payday-edit vb-folder-add" data-vb-payday="${escapeAttr(w.project)}" title="Breyta Payday-slóð greiðanda">✎</button>`
      : `<button type="button" class="vb-folder-link vb-folder-add" data-vb-payday="${escapeAttr(w.project)}" title="Tengja Payday-slóð greiðanda">💳</button>`;
    return `
      <tr>
        <td class="vb-row-name">
          <button type="button" class="vb-hide-btn" data-vb-hide="${escapeAttr(w.project)}" title="Fela verkstaðinn">×</button>
          <span class="vb-ws-name">${escapeHtml(w.project)}${driveUrl
            ? `<a class="vb-folder-link" href="${escapeAttr(driveUrl)}" target="_blank" rel="noopener" title="Opna Drive möppu verkstaðarins">📁</a><button type="button" class="vb-folder-link vb-scan-btn" data-vb-scan="${escapeAttr(w.project)}" title="Skanna Drive möppu eftir Efnislistum — tengir skjöl við rétta mánuði og les upphæð (m. vsk)">🔍</button>`
            : `<button type="button" class="vb-folder-link vb-folder-add" data-vb-folder="${escapeAttr(w.project)}" title="Tengja Drive möppu við verkstaðinn">🔗</button>`}${paydayLink}</span>
          <small>${escapeHtml(cust)}${rates.dv !== 9951 ? ' · '+rates.dv+' kr/klst' : ''}</small>
        </td>
        ${monthCells.map(mc =>
          typeof mc === 'string'
            ? renderCell(w, mc, rates)
            : `<td class="vb-year-collapsed" data-vb-expand-year="${mc.collapsed_year}" title="Smelltu til að sýna ${mc.collapsed_year}">…</td>`
        ).join('')}
      </tr>
    `;
  }

  function renderCell(w, ym, rates){
    const hours = (w.monthly || {})[ym] || 0;
    const estKr = !isGata(w.project) ? Math.round(hours * rates.dv * 1.24) : 0;
    const draftKey = `${w.project}|${ym}`;
    const draft = data.drafts[draftKey];
    const draftKr = draft ? Number(draft.total_m_vsk || 0) : 0;
    const ef = data.efnislisti[draftKey];
    const inv = data.invoices[draftKey];
    const sug = (data.scan || {})[draftKey];
    const sugAmount = sug && sug.amount ? Number(sug.amount) : 0;
    const showSug = sugAmount > 0 && sugAmount !== draftKr;
    const hasInvoice = draftKr > 0;
    const mismatch = hasInvoice && hours > 0 && Math.abs(draftKr - estKr) > Math.max(estKr * 0.1, 50000);
    const cls = ['vb-cell'];
    if(hours > 0) cls.push('vb-cell-has-hours');
    if(hasInvoice) cls.push('vb-cell-has-invoice');
    if(mismatch) cls.push('vb-cell-mismatch');

    const hoursStr = hours > 0 ? hours.toFixed(1).replace('.0','') + 't' : '—';
    const estStr = estKr > 0 ? fmtIskCompact(estKr) : '—';
    state.ui.vb_review = state.ui.vb_review || {};
    const reviewState = state.ui.vb_review[draftKey];  // undefined | 'green' | 'yellow' | 'red'
    const reviewLabel = reviewState === 'green'  ? 'Staðfest / tilbúið'
                      : reviewState === 'yellow' ? 'Ágiskun — skoða betur'
                      : reviewState === 'red'    ? 'Þarfnast nánari skoðunar / sönnunar'
                      : 'Smelltu til að merkja: grænt = staðfest, gult = ágiskun, rautt = skoða betur';

    return `
      <td class="${cls.join(' ')}" data-vb-cell="${escapeAttr(draftKey)}">
        <div class="vb-cell-corners">
          <div class="vb-corner">
            <span class="vb-corner-val ${hours > 0 ? '' : 'dim'}">${hoursStr}</span>
            <span class="vb-corner-sep">·</span>
            <span class="vb-corner-val dim">${estStr}</span>
          </div>
          <div class="vb-corner vb-corner-r">
            <button type="button" class="vb-review-btn ${reviewState ? 'state-'+reviewState : ''}" data-vb-review="${escapeAttr(draftKey)}" title="${reviewLabel}"></button>
            ${hasInvoice
              ? `<span style="background:var(--green);color:var(--card);font-size:9px;padding:1px 5px;border-radius:99px;font-weight:700;letter-spacing:.05em;text-transform:uppercase">✓</span>`
              : (hours > 0 ? `<span style="background:var(--warn-bg);color:var(--warn);font-size:9px;padding:1px 5px;border-radius:99px;font-weight:700;letter-spacing:.05em;text-transform:uppercase">eftir</span>` : '')
            }
          </div>
        </div>
        <div class="vb-cell-main">
          <input type="text" class="vb-amount-input" data-vb-save-amt="${escapeAttr(draftKey)}" readonly
                 title="Lesinn einn — upphæðin ræðst af Efnislistanum í Gerð reikninga. Vinnubók skrifaði áður heildina án liðanna."
                 value="${draftKr ? draftKr.toLocaleString('is-IS') : ''}" placeholder="—" inputmode="numeric">
          <div class="vb-amount-currency">kr m. vsk</div>
          <div class="vb-save-status" data-vb-status="${escapeAttr(draftKey)}"></div>
        </div>
        ${sug && sug.status === 'loading'
          ? `<div class="vb-suggest vb-suggest-loading">⏳ les skjal…</div>`
          : (showSug
            ? `<div class="vb-suggest" title="${escapeAttr(sug.snippet || 'Lesið úr Efnislista')}">
                 <span class="vb-suggest-amt">📄 ${sugAmount.toLocaleString('is-IS')}</span>
                 <button type="button" class="vb-suggest-yes" data-vb-accept="${escapeAttr(draftKey)}" title="Nota þessa upphæð (m. vsk)">nota ✓</button>
                 <button type="button" class="vb-suggest-no" data-vb-dismiss="${escapeAttr(draftKey)}" title="Hunsa tillögu">✕</button>
               </div>`
            : '')}
        <div class="vb-cell-bottom">
          ${ef
            ? `<div style="display:flex;align-items:center;gap:6px;font-size:11px">
                 <a href="${escapeAttr(bhDocUrl(ef))}" target="_blank" rel="noopener" title="${escapeAttr(ef.title || '')}" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--gold-deep);text-decoration:none;font-weight:500">📎 ${escapeHtml((ef.title || 'Efnislisti').replace(/\.(xlsx|pdf|docx)$/i, ''))}</a>
                 <button type="button" class="vb-attach-btn" data-vb-attach="${escapeAttr(draftKey)}" title="Skipta um skjal" style="padding:3px 7px;font-size:11px;border:1px solid var(--edge);background:var(--card);border-radius:5px;cursor:pointer;color:var(--muted)">↻</button>
               </div>`
            : `<button type="button" class="vb-attach-btn" data-vb-attach="${escapeAttr(draftKey)}" style="width:100%;padding:7px 10px;font-size:11px;border:1.5px dashed var(--edge);background:transparent;border-radius:6px;cursor:pointer;color:var(--muted);font-weight:500;transition:all .15s">+ Tengja skjal</button>`
          }
          ${inv
            ? `<div style="display:flex;align-items:center;gap:6px;font-size:11px;margin-top:5px">
                 <a href="${escapeAttr(bhDocUrl(inv))}" target="_blank" rel="noopener" title="Reikningur: ${escapeAttr(inv.title || '')}" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--green);text-decoration:none;font-weight:600">🧾 ${escapeHtml((inv.title || 'Reikningur').replace(/\.(xlsx|pdf|docx)$/i, ''))}</a>
                 <button type="button" class="vb-attach-btn" data-vb-attach-inv="${escapeAttr(draftKey)}" title="Skipta um reikning" style="padding:3px 7px;font-size:11px;border:1px solid var(--edge);background:var(--card);border-radius:5px;cursor:pointer;color:var(--muted)">↻</button>
               </div>`
            : `<button type="button" class="vb-attach-btn" data-vb-attach-inv="${escapeAttr(draftKey)}" style="width:100%;margin-top:5px;padding:6px 10px;font-size:11px;border:1.5px dashed var(--green-line);background:transparent;border-radius:6px;cursor:pointer;color:var(--green);font-weight:600;transition:all .15s">+ Tengja reikning</button>`
          }
        </div>
      </td>
    `;
  }

  function fmtIskCompact(n){
    if(!n) return '—';
    if(n >= 1000000) return (n/1000000).toFixed(n >= 10000000 ? 1 : 2).replace('.0','') + 'M';
    if(n >= 1000) return Math.round(n/1000) + 'k';
    return n.toString();
  }

  /* 15.10.2026 — Agnar: „ég er eiginlega hættur að nota vinnubók, vill helst
   * hafa kröfuyfirlit sem aðal."
   *
   * Þessi leið var EINA leiðin í kerfinu sem skrifaði `total_m_vsk` án þess að
   * snerta `net_an_vsk` og `vsk_amount`. Heildin varð því handslegna talan á
   * meðan liðirnir sátu eftir frá fyrri útreikningi, og prentleiðin les öll
   * þrjú beint úr reitunum. MÆLT: KELDUR júlí 2026 ber heild 5.975.052 en
   * liði sem leggjast í 4.425.633 (munur 1,55 m), og Súðavogur 7 júní 23.221 —
   * bæði `updated_by = vinnubok`.
   *
   * Kröfu yfirlit og Efnislistinn eru heimildin; Vinnubók er yfirlit. Reiturinn
   * er því lesinn einn og þetta fall skrifar ekkert. Fallið sjálft stendur
   * (kallað á þremur stöðum) svo ekkert brotni — það hættir bara strax. */
  async function saveAmount(input){
    return;   // Vinnubók skrifar ekki lengur — sjá athugasemd að ofan.
    const key = input.dataset.vbSaveAmt;
    const [worksite, month] = key.split('|');
    // ISK has no decimals — keep digits only. Robust against "." / spaces / "kr" /
    // stray chars so we never send NaN (JSON-encodes NaN to null, which wiped the
    // amount). "4.295.185 kr" -> 4295185 ; "" -> null.
    const digits = (input.value || "").replace(/[^0-9]/g, "");
    const newAmount = digits === "" ? null : parseInt(digits, 10);
    input.value = newAmount != null ? newAmount.toLocaleString("is-IS") : "";
    const $st = document.querySelector(`[data-vb-status="${CSS.escape(key)}"]`);
    if($st){ $st.textContent = 'Vistar…'; $st.className = 'vb-save-status'; }
    try {
      const existing = data.drafts[key];
      // source is NOT NULL in invoice_drafts — must supply it for INSERT case.
      // Use existing source if updating, otherwise auto-detect from worksite type.
      const source = existing?.source || (isGata(worksite) ? 'ajour' : 'timavera');
      const r = await fetch('/api/invoice-drafts', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({
          worksite_name: worksite,
          work_month: month,
          total_m_vsk: newAmount,
          source: source,
          status: existing?.status || 'draft',
          updated_by: 'vinnubok',
        }),
      });
      if(!r.ok){
        const errText = await r.text().catch(() => '');
        throw new Error('HTTP '+r.status+(errText ? ': '+errText.slice(0,120) : ''));
      }
      const saved = await r.json();
      data.drafts[key] = saved;
      // Immediate visual confirmation without a disruptive full re-render:
      // reflect the saved/has-invoice state on the cell (turns the amount green
      // in table layout) so it's clear the value stuck.
      const cell = input.closest('.vb-cell');
      if(cell) cell.classList.toggle('vb-cell-has-invoice', Number(saved.total_m_vsk || 0) > 0);
      if($st){ $st.textContent = '✓ vistað'; $st.className = 'vb-save-status vb-save-ok'; }
    } catch(e){
      if($st){ $st.textContent = '✗ '+(e.message||e); $st.className = 'vb-save-status vb-save-err'; }
    }
  }

  // Extract a Drive folder/file id from a pasted Drive URL.
  function driveFolderId(url){
    const s = String(url || '');
    let m = s.match(/\/folders\/([A-Za-z0-9_-]+)/);
    if(m) return m[1];
    m = s.match(/[?&]id=([A-Za-z0-9_-]+)/);
    if(m) return m[1];
    m = s.match(/\/d\/([A-Za-z0-9_-]+)/);
    return m ? m[1] : '';
  }

  // Scan a worksite's Drive folder: link the per-month Efnislisti (PDF preferred)
  // to the right month cell, then read each file's m. vsk total as a SUGGESTION
  // the user confirms with one click. Never overwrites amounts silently.
  async function runScan(project, btn){
    const w = (data.worksites || []).find(x => x.project === project);
    const folderId = driveFolderId(w?.status?.drive_folder_url || '');
    if(!folderId){ alert('Engin gild Drive-möppuslóð fyrir þennan verkstað.'); return; }
    if(btn) btn.classList.add('is-scanning');
    try {
      const r = await fetch(`/api/efnislisti-scan?folderId=${encodeURIComponent(folderId)}&worksite=${encodeURIComponent(project)}`);
      const res = await r.json();
      if(!r.ok) throw new Error(res.error || ('HTTP '+r.status));
      const months = (res.months || []).filter(m => m.pick);
      if(!months.length){
        if(btn) btn.classList.remove('is-scanning');
        alert(`Engin Efnislisti-skjöl fundust fyrir „${project}" (skoðaði ${res.folders_visited||0} möppur).`);
        return;
      }
      data.scan = data.scan || {};
      const toRead = [];
      for(const m of months){
        const pick = m.pick;
        const key = `${project}|${m.month}`;
        data.efnislisti[key] = { id: pick.id, title: pick.name };
        data.scan[key] = { status:'loading', file:{ id:pick.id, name:pick.name, mime:pick.mime } };
        toRead.push({ key, id: pick.id });
        // Persist the file↔month link (fire-and-forget)
        fetch('/api/efnislisti-docs', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ worksite_name: project, work_month: m.month, drive_file_id: pick.id, title: pick.name }),
        }).catch(()=>{});
      }
      render();  // show 📎 links + ⏳ placeholders right away
      // Read amounts with limited concurrency, refreshing as each lands.
      let idx = 0;
      async function worker(){
        while(idx < toRead.length){
          const job = toRead[idx++];
          let amount = null, snippet = '';
          try {
            const ar = await fetch(`/api/efnislisti-amount?id=${encodeURIComponent(job.id)}`);
            const ad = await ar.json();
            amount = ad.amount || null; snippet = ad.snippet || '';
          } catch(e){ /* leave amount null */ }
          const cur = data.scan[job.key] || {};
          data.scan[job.key] = { ...cur, status:'done', amount, snippet };
          render();
        }
      }
      await Promise.all([worker(), worker(), worker()]);
    } catch(e){
      if(isReauthError(null, e.message)){
        if(confirm('Google tenging er útrunnin (Drive aðgangur).\n\nTengja aftur núna?')) startGoogleReauth();
      } else {
        alert('Skönnun mistókst: '+(e.message||e));
      }
    } finally {
      const live = $host.querySelector(`[data-vb-scan="${CSS.escape(project)}"]`);
      if(live) live.classList.remove('is-scanning');
    }
  }

  // Extract a Drive folder id from a folder URL (…/folders/ID or ?id=ID).
  function driveFolderIdFromUrl(url){
    if(!url) return null;
    const m = String(url).match(/\/folders\/([A-Za-z0-9_-]+)/) || String(url).match(/[?&]id=([A-Za-z0-9_-]+)/);
    return m ? m[1] : null;
  }
  const niceMime = (m) => String(m||'')
    .replace('application/vnd.google-apps.','Google ')
    .replace('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','xlsx')
    .replace('application/vnd.openxmlformats-officedocument.wordprocessingml.document','docx')
    .replace('application/','').slice(0,28);

  // General document picker: attach ANY Drive file to a (worksite, month) cell.
  // Two modes — browse the worksite's Drive folder, or free-text search Drive.
  function openDriveSearch(cellKey, docType){
    docType = docType === 'invoice' ? 'invoice' : 'efnislisti';
    const isInv = docType === 'invoice';
    const [worksite, month] = cellKey.split('|');
    const w = (data.worksites || []).find(x => x.project === worksite);
    const rootFolderId = driveFolderIdFromUrl(w && w.status && w.status.drive_folder_url);
    const wrap = document.createElement('div');
    wrap.className = 'vb-modal-bg';
    wrap.innerHTML = `
      <div class="vb-modal" role="dialog">
        <div class="vb-modal-h">
          <span>${isInv ? 'Tengja reikning' : 'Tengja skjal'} — <b>${escapeHtml(worksite)}</b> · ${month}</span>
          <button type="button" class="vb-modal-x" data-vb-close>×</button>
        </div>
        <div class="vb-modal-body">
          <div class="vb-pick-tabs" role="group">
            ${rootFolderId ? `<button type="button" class="vb-pick-tab is-active" data-mode="browse">📁 Mappa verkstaðarins</button>` : ''}
            <button type="button" class="vb-pick-tab ${rootFolderId?'':'is-active'}" data-mode="search">🔍 Leita í Drive</button>
          </div>
          <div class="vb-search-row" id="vb-search-row" ${rootFolderId?'hidden':''}>
            <input type="text" id="vb-q" value="${escapeAttr(worksite)}" placeholder="Leita að skjali á nafni…">
            <button type="button" class="tv-btn" id="vb-go">Leita</button>
          </div>
          <div class="vb-crumbs" id="vb-crumbs" ${rootFolderId?'':'hidden'}></div>
          <div id="vb-results">${rootFolderId ? 'Hleð möppu…' : 'Sláðu inn leitarorð og smelltu „Leita".'}</div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener('click', e => { if(e.target === wrap) close(); });
    wrap.querySelector('[data-vb-close]').onclick = close;
    const $q = wrap.querySelector('#vb-q');
    const $go = wrap.querySelector('#vb-go');
    const $r = wrap.querySelector('#vb-results');
    const $crumbs = wrap.querySelector('#vb-crumbs');
    const $searchRow = wrap.querySelector('#vb-search-row');

    // Breadcrumb stack for folder browsing: [{id, name}]
    const stack = rootFolderId ? [{ id: rootFolderId, name: '📁 Verkstaðarmappa' }] : [];

    async function attachPick(id, name){
      try {
        const r = await fetch('/api/efnislisti-docs', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ worksite_name: worksite, work_month: month, drive_file_id: id, title: name, doc_type: docType }),
        });
        if(!r.ok) throw new Error('HTTP '+r.status);
        (isInv ? data.invoices : data.efnislisti)[cellKey] = { id, title: name };
        render();
        close();
      } catch(e){ alert('Tenging mistókst: '+(e.message||e)); }
    }

    function showReauth(){
      $r.innerHTML = `<div style="padding:10px;background:var(--warn-bg);border:1px solid var(--red-line);border-radius:6px;color:var(--red-dark)">
        ⚠ Google tenging er útrunnin — Drive aðgangur virkar ekki.
        <button type="button" class="tv-btn" id="vb-reauth" style="margin-top:8px">🔑 Tengja Google aftur</button></div>`;
      const rb = document.getElementById('vb-reauth'); if(rb) rb.onclick = startGoogleReauth;
    }

    // Render a list of Drive items: folders navigate, files attach.
    function renderItems(items, { allowFolders }){
      if(!items.length){ $r.innerHTML = '<i>Tómt — engin skjöl hér.</i>'; return; }
      const folders = allowFolders ? items.filter(f => f.is_folder) : [];
      const files = items.filter(f => !f.is_folder);
      $r.innerHTML =
        folders.map(f => `
          <div class="vb-file-li" data-nav='${escapeAttr(JSON.stringify({id:f.id, name:f.name}))}'>
            <div><div><b>📁 ${escapeHtml(f.name)}</b></div><small>mappa</small></div>
            <div><span class="vb-attach-btn">opna →</span></div>
          </div>`).join('') +
        files.map(f => `
          <div class="vb-file-li" data-pick='${escapeAttr(JSON.stringify({id:f.id, name:f.name}))}'>
            <div>
              <div><b>${escapeHtml(f.name)}</b></div>
              <small>${escapeHtml(niceMime(f.mime))} · ${f.modified ? new Date(f.modified).toLocaleDateString('is-IS') : ''}</small>
            </div>
            <div>
              ${f.web_link ? `<a href="${escapeAttr(f.web_link)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="font-size:11px;margin-right:6px">👁 sjá</a>` : ''}
              <span class="vb-attach-btn">tengja →</span>
            </div>
          </div>`).join('');
      $r.querySelectorAll('[data-pick]').forEach(el => {
        el.onclick = () => { const p = JSON.parse(el.dataset.pick); attachPick(p.id, p.name); };
      });
      $r.querySelectorAll('[data-nav]').forEach(el => {
        el.onclick = () => { const p = JSON.parse(el.dataset.nav); stack.push(p); browse(); };
      });
    }

    function renderCrumbs(){
      $crumbs.innerHTML = stack.map((s, i) =>
        `<span class="vb-crumb" data-crumb="${i}">${escapeHtml(s.name)}</span>${i < stack.length-1 ? '<span class="vb-crumb-sep">›</span>' : ''}`
      ).join('');
      $crumbs.querySelectorAll('[data-crumb]').forEach(el => {
        el.onclick = () => { stack.length = Number(el.dataset.crumb)+1; browse(); };
      });
    }

    async function browse(){
      renderCrumbs();
      const cur = stack[stack.length-1];
      $r.innerHTML = 'Hleð möppu…';
      try {
        const resp = await fetch('/api/drive-folders?parent='+encodeURIComponent(cur.id)+'&limit=100');
        const j = await resp.json();
        if(!resp.ok) throw new Error(j.error || ('HTTP '+resp.status));
        // folders first, then files, both newest-first (API already sorts by modified)
        const items = (j.files || []).sort((a,b) => (b.is_folder?1:0)-(a.is_folder?1:0));
        renderItems(items, { allowFolders: true });
      } catch(e){
        if(isReauthError(null, e.message)) showReauth();
        else $r.innerHTML = '<i style="color:var(--red)">Villa: '+(e.message||e)+'</i>';
      }
    }

    async function runSearch(){
      const q = $q.value.trim();
      if(!q) return;
      $r.innerHTML = 'Leitar…';
      try {
        const resp = await fetch('/api/drive-files-search?q='+encodeURIComponent(q));
        const j = await resp.json();
        if(!resp.ok) throw new Error(j.error || ('HTTP '+resp.status));
        renderItems((j.files || []).map(f => ({ ...f, is_folder:false })), { allowFolders: false });
      } catch(e){
        if(isReauthError(null, e.message)) showReauth();
        else $r.innerHTML = '<i style="color:var(--red)">Villa: '+(e.message||e)+'</i>';
      }
    }

    // Mode switching
    wrap.querySelectorAll('[data-mode]').forEach(tab => {
      tab.onclick = () => {
        wrap.querySelectorAll('[data-mode]').forEach(t => t.classList.toggle('is-active', t === tab));
        const browseMode = tab.dataset.mode === 'browse';
        $searchRow.hidden = browseMode;
        $crumbs.hidden = !browseMode;
        if(browseMode) browse(); else { $r.innerHTML = 'Sláðu inn leitarorð og smelltu „Leita".'; $q.focus(); }
      };
    });
    $go.onclick = runSearch;
    $q.addEventListener('keydown', e => { if(e.key === 'Enter') runSearch(); });

    // Start in the most useful mode: browse the folder if we have one, else search.
    if(rootFolderId) browse(); else runSearch();
  }

  // ===== Scratchpad: editable grid + calculator =====
  state.ui.vb_pad = state.ui.vb_pad || { rows: 6, cols: 4, cells: {} };
  // 2026-07-10 (verkefnalisti e812a962): vinnubókin á að vera MUN stærri og ná
  // niður síðuna — lyfta gömlu 6-raða sjálfgefnu upp í a.m.k. 16 raðir (einskiptis
  // per notanda; „+ röð" heldur áfram þaðan, „Hreinsa allt" byrjar líka á 16).
  if ((state.ui.vb_pad.rows || 0) < 16) { state.ui.vb_pad.rows = 16; }
  state.ui.vb_calc_history = state.ui.vb_calc_history || [];

  function safeEvalFormula(expr){
    let s = String(expr || '').trim();
    if(s.startsWith('=')) s = s.slice(1);
    s = s.replace(/[.\s ]/g, '').replace(/,/g, '.');  // strip thousand-dots, accept comma decimals
    if(!/^[\d+\-*/().]+$/.test(s)) return null;
    try { const v = Function('return '+s)(); return typeof v === 'number' && isFinite(v) ? v : null; }
    catch { return null; }
  }
  function fmtCalc(n){
    if(n == null || !isFinite(n)) return '—';
    return Math.round(n) === n ? n.toLocaleString('is-IS') : n.toLocaleString('is-IS', { maximumFractionDigits: 4 });
  }

  function renderPad(){
    const p = state.ui.vb_pad;
    const $g = document.getElementById('vb-pad-grid');
    if(!$g) return;
    let html = '<table class="vb-pad-table"><tbody>';
    for(let r = 0; r < p.rows; r++){
      html += '<tr>';
      for(let c = 0; c < p.cols; c++){
        const key = `${r}:${c}`;
        const raw = p.cells[key] || '';
        const isFormula = raw.startsWith('=');
        const display = isFormula
          ? (() => { const v = safeEvalFormula(raw); return v == null ? raw : fmtCalc(v); })()
          : raw;
        const cls = isFormula ? (safeEvalFormula(raw) == null ? 'vb-pad-cell is-error' : 'vb-pad-cell is-formula') : 'vb-pad-cell';
        html += `<td><span class="${cls}" contenteditable data-pad="${key}" data-raw="${escapeAttr(raw)}" title="${escapeAttr(raw)}">${escapeHtml(display)}</span></td>`;
      }
      html += '</tr>';
    }
    html += '</tbody></table>';
    $g.innerHTML = html;
    $g.querySelectorAll('[data-pad]').forEach(cell => {
      cell.addEventListener('focus', () => { cell.textContent = cell.dataset.raw || ''; });
      cell.addEventListener('blur', () => {
        const text = cell.textContent.trim();
        state.ui.vb_pad.cells[cell.dataset.pad] = text;
        save();
        renderPad();
      });
      cell.addEventListener('keydown', e => {
        if(e.key === 'Enter'){ e.preventDefault(); cell.blur(); }
      });
    });
  }
  renderPad();

  document.getElementById('vb-pad-add-row').onclick = () => { state.ui.vb_pad.rows = Math.min(state.ui.vb_pad.rows + 1, 60); save(); renderPad(); };
  document.getElementById('vb-pad-add-col').onclick = () => { state.ui.vb_pad.cols = Math.min(state.ui.vb_pad.cols + 1, 10); save(); renderPad(); };
  document.getElementById('vb-pad-clear').onclick = () => {
    if(!confirm('Hreinsa alla minnispunkta?')) return;
    state.ui.vb_pad = { rows: 16, cols: 4, cells: {} };
    save(); renderPad();
  };

  function renderCalcHistory(){
    const $u = document.getElementById('vb-calc-history');
    if(!$u) return;
    $u.innerHTML = (state.ui.vb_calc_history || []).slice(0, 8).map(h => `
      <li data-recall="${escapeAttr(h.expr)}">
        <span class="expr">${escapeHtml(h.expr)}</span>
        <span class="res">${escapeHtml(h.result)}</span>
      </li>
    `).join('');
    $u.querySelectorAll('[data-recall]').forEach(li => {
      li.onclick = () => {
        const $i = document.getElementById('vb-calc-input');
        $i.value = li.dataset.recall;
        $i.focus();
      };
    });
  }
  renderCalcHistory();

  const $calcIn = document.getElementById('vb-calc-input');
  const $calcRes = document.getElementById('vb-calc-result');
  function compute(){
    const expr = $calcIn.value.trim();
    if(!expr){ $calcRes.textContent = ''; $calcRes.className = 'vb-calc-result'; return; }
    const v = safeEvalFormula(expr);
    if(v == null){ $calcRes.textContent = '✗ ógild formúla'; $calcRes.className = 'vb-calc-result is-error'; return; }
    const r = fmtCalc(v);
    $calcRes.textContent = '= ' + r;
    $calcRes.className = 'vb-calc-result';
    state.ui.vb_calc_history = [{ expr, result: r }, ...(state.ui.vb_calc_history || []).filter(h => h.expr !== expr)].slice(0, 8);
    save();
    renderCalcHistory();
  }
  $calcIn.addEventListener('input', () => {
    // Live preview while typing (without saving to history)
    const expr = $calcIn.value.trim();
    if(!expr){ $calcRes.textContent = ''; return; }
    const v = safeEvalFormula(expr);
    if(v == null){ $calcRes.textContent = ''; return; }
    $calcRes.textContent = '= ' + fmtCalc(v);
    $calcRes.className = 'vb-calc-result';
  });
  $calcIn.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); compute(); } });

  // ===== Visual style controls (live tunables) =====
  const VB_STYLE_DEFAULTS = {
    inputFont:  { v: 14.5, min: 10,  max: 22, step: .5, label: 'Letur — Reikningsbox' },
    inputH:     { v: 32,   min: 22,  max: 60, step: 1,  label: 'Hæð — Reikningsbox' },
    cornerFont: { v: 12,   min: 9,   max: 18, step: .5, label: 'Letur — Klst/Áætl.' },
    cellMin:    { v: 155,  min: 110, max: 260,step: 5,  label: 'Breidd — Gluggi' },
    cellPadY:   { v: 5,    min: 0,   max: 16, step: 1,  label: 'Padding — Lóðrétt' },
    cellPadX:   { v: 12,   min: 4,   max: 22, step: 1,  label: 'Padding — Lárétt' },
    rowNameW:   { v: 175,  min: 120, max: 280,step: 5,  label: 'Breidd — Verkstaður' },
    nameFont:   { v: 16,   min: 12,  max: 26, step: .5, label: 'Letur — Verkstaður' },
    bSpacing:   { v: 6,    min: 0,   max: 14, step: 1,  label: 'Bil milli glugga' },
    rowGap:     { v: 3,    min: 0,   max: 12, step: 1,  label: 'Þykkt blárrar línu' },
  };
  state.ui.vb_styles = state.ui.vb_styles || {};

  function applyVbStyles(){
    let s = '';
    const v = (k) => state.ui.vb_styles[k] != null ? state.ui.vb_styles[k] : VB_STYLE_DEFAULTS[k].v;
    s += `.vb-scroll-wrap .vb-amount-input{font-size:${v('inputFont')}px !important;height:${v('inputH')}px !important;}`;
    s += `.vb-scroll-wrap .vb-corner-val{font-size:${v('cornerFont')}px !important;}`;
    s += `.vb-scroll-wrap .vb-cell{min-width:${v('cellMin')}px !important;max-width:${Math.round(v('cellMin')*1.32)}px !important;}`;
    s += `.vb-scroll-wrap .vb-cell-main{padding:${v('cellPadY')}px ${v('cellPadX')}px !important;}`;
    s += `.vb-scroll-wrap .vb-cell-corners{padding:${v('cellPadY')+2}px ${v('cellPadX')}px ${Math.max(0,v('cellPadY')-1)}px !important;}`;
    s += `.vb-scroll-wrap .vb-cell-bottom{padding:${v('cellPadY')+1}px ${v('cellPadX')}px ${v('cellPadY')+2}px !important;}`;
    s += `.vb-scroll-wrap .vb-row-name{min-width:${v('rowNameW')}px !important;max-width:${Math.round(v('rowNameW')*1.3)}px !important;}`;
    s += `.vb-scroll-wrap .vb-ws-name{font-size:${v('nameFont')}px !important;}`;
    s += `.vb-scroll-wrap .vb-grid{border-spacing:${v('bSpacing')}px !important;}`;
    s += `.vb-scroll-wrap .vb-grid tbody tr + tr > td{border-top-width:${v('rowGap')}px !important;}`;
    let tag = document.getElementById('vb-style-tag');
    if(!tag){ tag = document.createElement('style'); tag.id = 'vb-style-tag'; document.head.appendChild(tag); }
    tag.textContent = s;
  }

  function renderStyleControls(){
    const $rows = document.getElementById('vb-style-rows');
    if(!$rows) return;
    $rows.innerHTML = Object.entries(VB_STYLE_DEFAULTS).map(([k, def]) => {
      const val = state.ui.vb_styles[k] != null ? state.ui.vb_styles[k] : def.v;
      return `
        <div class="vb-style-row">
          <div>
            <label>${def.label}</label>
            <input type="range" min="${def.min}" max="${def.max}" step="${def.step}" value="${val}" data-vbstyle="${k}">
          </div>
          <span class="val" id="vbstyle-val-${k}">${val}</span>
        </div>
      `;
    }).join('');
    $rows.querySelectorAll('input[data-vbstyle]').forEach(inp => {
      inp.addEventListener('input', () => {
        const k = inp.dataset.vbstyle;
        const val = Number(inp.value);
        state.ui.vb_styles[k] = val;
        document.getElementById('vbstyle-val-'+k).textContent = val;
        applyVbStyles();
        // Debounce save
        clearTimeout(window.__vbStyleSaveT);
        window.__vbStyleSaveT = setTimeout(save, 300);
      });
    });
  }
  renderStyleControls();
  applyVbStyles();
  document.getElementById('vb-style-reset').onclick = () => {
    if(!confirm('Resetta öll útlitskontról?')) return;
    state.ui.vb_styles = {};
    save();
    renderStyleControls();
    applyVbStyles();
  };

  $refresh.onclick = () => load({force: true});
  $back.onclick = () => { state.ui.vb_months_back = Math.min((state.ui.vb_months_back||8) + 2, 24); save(); render(); };
  $fwd.onclick = () => { state.ui.vb_months_fwd = Math.min((state.ui.vb_months_fwd||0) + 1, 6); save(); render(); };
  document.getElementById('vb-collapse-2025').onclick = () => {
    state.ui.vb_collapsed_years = state.ui.vb_collapsed_years || [];
    const i = state.ui.vb_collapsed_years.indexOf('2025');
    if(i >= 0) state.ui.vb_collapsed_years.splice(i, 1);
    else state.ui.vb_collapsed_years.push('2025');
    const btn = document.getElementById('vb-collapse-2025');
    btn.textContent = state.ui.vb_collapsed_years.includes('2025') ? '📅 Sýna 2025' : '📅 Fela 2025';
    save(); render();
  };
  // set initial button label
  const $col = document.getElementById('vb-collapse-2025');
  if($col && (state.ui.vb_collapsed_years || []).includes('2025')) $col.textContent = '📅 Sýna 2025';
  // Layout switcher: mark active + wire clicks
  function syncLayoutBtns(){
    document.querySelectorAll('[data-vb-layout]').forEach(b => {
      if(b.tagName === 'BUTTON') b.classList.toggle('active', b.dataset.vbLayout === state.ui.vb_layout);
    });
  }
  syncLayoutBtns();
  document.querySelectorAll('button[data-vb-layout]').forEach(b => {
    b.onclick = () => {
      state.ui.vb_layout = b.dataset.vbLayout;
      save();
      syncLayoutBtns();
      render();
    };
  });
  // Review-dot filter chips: mark active + wire clicks
  function syncFilterBtns(){
    document.querySelectorAll('[data-vb-filter]').forEach(b =>
      b.classList.toggle('active', (b.dataset.vbFilter||'') === (state.ui.vb_review_filter||'')));
  }
  syncFilterBtns();
  document.querySelectorAll('[data-vb-filter]').forEach(b => {
    b.onclick = () => { state.ui.vb_review_filter = b.dataset.vbFilter || ''; save(); syncFilterBtns(); render(); };
  });
  load();
}
