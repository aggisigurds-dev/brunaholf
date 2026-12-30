/* hub/renderGerdReikninga.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderGerdReikninga

async function renderGerdReikninga(t){
  // Deep-link beint í Efnislista-ritilinn — ?grws=<verkstaður>&grwm=<YYYY-MM>[&review=1]#gerdreikninga.
  // Notað af yfirferd.html (Big Boss appinu): yfirmaður fær beinan hlekk á alvöru
  // formið í stað sér-ritils. review=1 kveikir ✓ Staðfesta / ↶ Hætta við í ritlinum.
  if(!window.__grDeepDone){
    window.__grDeepDone = true;
    try{
      const sp = new URLSearchParams(location.search);
      const dws = sp.get('grws'), dwm = sp.get('grwm');
      if(dws){
        window.__grPendingOpen = dws;
        window.__grReviewMode = sp.get('review') === '1';
        if(dwm && /^\d{4}-\d{2}$/.test(dwm)){ state.ui = state.ui || {}; state.ui.gr_month = dwm; }
        // Hleðslu-yfirlag: ritillinn opnast fyrst þegar load() hefur sótt gögnin
        // (nokkrar sekúndur) — án yfirlagsins blasir Gerð Reikninga-listinn við á
        // meðan og lítur út eins og rangur skjár (ábending Agnars 2026-08-08).
        // Fjarlægt í pending-open hooknum í load(); 20s öryggisnet ef eitthvað klikkar.
        const ov = document.createElement('div');
        ov.id = 'gr-deep-wait';
        ov.style.cssText = 'position:fixed;inset:0;z-index:8999;background:rgba(248,250,252,.97);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font-weight:700;font-size:16px;color:var(--ink-2)';
        ov.innerHTML = '<style>@keyframes grdwspin{to{transform:rotate(360deg)}}</style>'
          + '<div style="width:36px;height:36px;border-radius:50%;border:4px solid var(--edge);border-top-color:var(--ink);animation:grdwspin .8s linear infinite"></div>'
          + '<div>Sæki Efnislista…</div>'
          + `<div style="font-size:13px;font-weight:400;color:var(--muted)">${escapeHtml(dws)} · ${escapeHtml(dwm||'')}</div>`;
        document.body.appendChild(ov);
        setTimeout(()=>{ ov.remove(); }, 20000);
      }
    }catch(_){}
  }
  // Verðskrá efnis (GR_MATERIALS/GR_FLAT/matchVerdskra) býr nú á efsta stigi fyrir ofan þetta fall — 16.10.2026:
  // Verðlisti Efniskostnaðar (efVerdlistiByggja) les sömu pörun, svo hún má ekki vera læst inni í þessu falli.
  const GR_KM=186, GR_FERD=4000, GR_SMA=137, GR_STADF=20000;

  function isGata(name){ return /landsspítal|landsspital|nlsh|heklu|dalvegur 30/i.test(name||''); }
  // Þúsundaskil með punkti óháð vafra (15.10.2026): toLocaleString('is-IS') skilaði kommum
  // (2,740,507) í vöfrum sem bera ekki íslensk staðargögn — Efnislistinn sýndi þá blöndu.
  const fmt = n => { const v = Math.round(Number(n)||0); return (v < 0 ? '-' : '') + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  // Slökkvitæki ehf = okkar eigin innri tímar (ekki rukkað) → utan reikningagerðar.
  const NON_BILLABLE = /almennt|veikindi|sick|work at home|kaffi|fundir|orlof|frí|slökkvit|slokkvit/i;
  // Per-verkstaður greiðanda-yfirlýsing (nafn + kt + heimilisfang). pricing_guide
  // geymir aðeins customer_name, svo kt/heimilisfang greiðanda er skráð hér.
  const PAYER_OVERRIDE = {
    'Orkureitur': { name:'SAFÍR byggingar ehf.', kt:'551021-0680', addr:'Ármúla 27, 108 Reykjavík' },
    // Heklureitur (06.10.2026): greiðandi Payday-reikninga R206–R305 — forfylling í Heklureits-Efnislistanum.
    'Heklu reitur': { name:'Framkvæmdafélagið Laugavegur ehf.', kt:'680921-2020', addr:'' },
    'Heklureitur':  { name:'Framkvæmdafélagið Laugavegur ehf.', kt:'680921-2020', addr:'' },
  };
  // Heklureitur rukkast eftir fjölda kláraðra gata per gatastærð (eigin Efnislisti, openHeklureitur).
  const isHeklu = name => /heklu\s*reit/i.test(name||'');
  // Nýi Landsspítalinn — samningsskýrsla per mánuð (eigin Efnislisti, openNlshEfnislisti).
  const isNlsh = name => /landssp[ií]tal|nlsh/i.test(name||'');

  state.ui = state.ui || {};
  if(!/^\d{4}-\d{2}$/.test(state.ui.gr_month||'')) state.ui.gr_month = (d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0'))(new Date());
  // Sýn: spjöld (default) eða listi. Vistast í state.ui → /api/app-state (samstillist
  // milli tækja), EKKI localStorage.
  if(state.ui.gr_view!=='list') state.ui.gr_view = 'card';

  const LOGO_KEY = 'brunaholfReikningurLogo';
  const getLogo = () => { try { return localStorage.getItem(LOGO_KEY) || '/public/reikningur/brunaholf-logo.png'; } catch { return '/public/reikningur/brunaholf-logo.png'; } };
  if(window.BhVistun) BhVistun.sameiginlegt.hladaTilLs('logo_reiknings', LOGO_KEY, 0);   // 17.12.2026: logo af þjóninum í skyndiminnið (næsta PDF les það)

  const MNAMES = ['jan.','feb.','mars','apríl','maí','júní','júlí','ágúst','sept.','okt.','nóv.','des.'];
  const monthLabel = ym => { const [y,m]=ym.split('-'); return `${MNAMES[+m-1]} ${y}`; };
  const monthRange = ym => { const [y,m]=ym.split('-').map(Number); const last=new Date(y,m,0).getDate();
    return { fra:`${ym}-01`, til:`${ym}-${String(last).padStart(2,'0')}` }; };
  const dmy = s => { if(!s) return ''; const [y,m,d]=s.split('-'); return `${d}/${m}/${y}`; };

  $view.innerHTML = `
    <div class="gr-wrap">
      <div class="gr-head">
        <div>
          <h1 class="gr-h1">Gerð Reikninga <span class="gr-sub" id="gr-meta">Sækir…</span></h1>
          <div class="gr-sub-line">Mánaðamóta-reikningagerð · forútfylltur Efnislisti úr Tímavera klst + Verðskrá + Redder efni · breyttu tölum, vistaðu og prentaðu (PDF).</div>
          <div style="margin-top:8px;display:flex;gap:14px;flex-wrap:wrap">
            <span data-sync-workflow="timavera" data-sync-label="Tímavera"></span>
            <span data-sync-workflow="redder" data-sync-label="Redder"></span>
            <span data-sync-workflow="ajour" data-sync-label="Ajour"></span>
            <span data-sync-workflow="payday" data-sync-label="Payday"></span>
          </div>
        </div>
        <div class="gr-controls">
          <button class="tv-btn" id="gr-prev" type="button" title="Fyrri mánuður">←</button>
          <span class="gr-month" id="gr-month-lbl">${monthLabel(state.ui.gr_month)}</span>
          <button class="tv-btn" id="gr-next" type="button" title="Næsti mánuður">→</button>
          <button class="tv-btn" id="gr-refresh" type="button"><span class="tv-refresh-icon">↻</span> Sækja</button>
          <div class="gr-viewtog" id="gr-viewtog" role="group" title="Skipta um sýn — samstillist milli tækja">
            <button class="gr-vt" data-gr-view="card" type="button">▦ Spjöld</button>
            <button class="gr-vt" data-gr-view="list" type="button">☰ Listi</button>
          </div>
          <label class="gr-logo-btn" title="Setja inn logo (PNG) sem birtist efst til vinstri á reikningnum">🖼 Logo<input type="file" id="gr-logo-file" accept="image/png,image/jpeg" hidden></label>
        </div>
      </div>
      <div id="gr-host"><div class="gr-loading">Sæki gögn…</div></div>
      <div id="gr-pdflist"></div>
    </div>
    <style>
      .gr-wrap{padding:8px 0 60px;max-width:1180px;margin:0 auto}
      .grp-tbl{width:100%;border-collapse:collapse;font-size:13px;background:#fff;border:1px solid var(--border,var(--line));border-radius:12px;overflow:hidden;max-width:1000px}
      .grp-tbl th{text-align:left;padding:8px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);background:var(--tbl-header);border-bottom:1px solid var(--line)}
      .grp-tbl td{padding:8px 12px;border-bottom:1px solid var(--bg-2);vertical-align:middle}
      .grp-tbl tbody tr:hover{background:var(--tbl-header)}
      .grp-badge{display:inline-block;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:20px}
      .grp-badge.ef{background:var(--blue-bg);color:var(--blue-deep)}.grp-badge.tb{background:var(--warn-bg);color:var(--warn)}
      .gr-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:18px;flex-wrap:wrap}
      .gr-head>div:first-child{flex:1 1 320px;min-width:0}   /* stöðutextinn brotnar innan síns dálks í stað þess að ýta mánaðarvalinu niður um línu */
      .gr-h1{font-family:var(--font-display);font-size:30px;font-weight:600;letter-spacing:-.02em;margin:0}
      .gr-sub{font-size:13px;color:var(--muted,var(--muted));font-weight:400}
      .gr-sub-line{color:var(--muted,var(--muted));font-size:12.5px;margin-top:4px;max-width:760px}
      .gr-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .gr-viewtog{display:inline-flex;border:1px solid var(--border,var(--edge));border-radius:8px;overflow:hidden}
      .gr-viewtog .gr-vt{border:0;background:#fff;color:var(--ink-2);font:inherit;font-size:13px;padding:7px 11px;cursor:pointer}
      .gr-viewtog .gr-vt+.gr-vt{border-left:1px solid var(--border,var(--line))}
      .gr-viewtog .gr-vt.on{background:var(--edge-deep);color:#fff}
      .grl-wrap{overflow-x:auto;border-radius:12px;max-width:1000px}
      .grl-tbl{width:100%;border-collapse:collapse;font-size:13px;background:#fff;border:1px solid var(--border,var(--line));border-radius:12px;overflow:hidden;min-width:640px}
      .grl-tbl th{text-align:left;padding:8px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);background:var(--tbl-header);border-bottom:1px solid var(--line);white-space:nowrap}
      .grl-tbl td{padding:8px 12px;border-bottom:1px solid var(--bg-2);vertical-align:middle}
      .grl-tbl tbody tr:hover{background:var(--tbl-header)}
      .grl-tbl .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
      .gr-month{font-weight:700;font-size:14px;min-width:84px;text-align:center}
      .gr-logo-btn{display:inline-flex;align-items:center;gap:5px;padding:7px 12px;border:1px solid var(--border,var(--edge));border-radius:8px;cursor:pointer;font-size:13px;background:#fff}
      .gr-logo-btn:hover{background:var(--bg-2)}
      .gr-loading{padding:30px;color:var(--muted,var(--muted));font-style:italic}
      .gr-summary{display:flex;gap:14px;flex-wrap:wrap;background:var(--navy-dark);color:#fff;border-radius:14px;padding:16px 20px;margin-bottom:6px;box-shadow:0 4px 14px rgba(0,0,0,.22)}
      .gr-sum-cell{display:flex;flex-direction:column;gap:3px;min-width:140px}
      .gr-sum-l{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:rgba(255,255,255,.8);font-weight:600}
      .gr-sum-v{font-family:var(--font-display);font-size:26px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1}
      .gr-sum-v.gr-sum-warn{color:var(--warn-line)}
      .gr-section-h{font-family:var(--font-display);font-size:18px;font-weight:600;margin:22px 0 10px;display:flex;align-items:center;gap:8px}
      .gr-section-h .gr-count{font-size:12px;color:var(--muted,var(--muted));font-weight:400}
      .gr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:12px}
      .gr-card{background:#fff;border:1px solid var(--border,var(--line));border-radius:12px;padding:14px 16px;box-shadow:0 1px 2px rgba(15,23,42,.04);display:flex;flex-direction:column;gap:8px}
      .gr-card.gr-done{border-color:var(--green-line);background:linear-gradient(135deg,#fff 0%,var(--green-bg) 100%)}
      .gr-card.gr-gata{border-color:var(--red-bg);background:linear-gradient(135deg,#fff 0%,var(--red-bg) 100%)}
      .gr-card.gr-todo{border-left:4px solid var(--gold-500)}
      .gr-card.gr-todo.gr-done{border-left-color:var(--green-line)}
      .gr-pill-todo{background:var(--warn-bg);color:var(--warn)}
      .gr-dot{width:16px;height:16px;border-radius:50%;border:2px solid var(--edge);background:#fff;cursor:pointer;flex:none;padding:0;transition:transform .1s,box-shadow .1s}
      .gr-dot:hover{transform:scale(1.18)}
      .gr-dot.state-green{background:var(--green);border-color:var(--green)}
      .gr-dot.state-yellow{background:var(--gold-500);border-color:var(--warn)}
      .gr-dot.state-red{background:var(--red);border-color:var(--red-dark)}
      .gr-card-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
      .gr-card-name{font-weight:700;font-size:15px;line-height:1.25}
      .gr-card-cust{font-size:11.5px;color:var(--muted,var(--muted));margin-top:1px}
      .gr-pill{font-size:9.5px;font-weight:700;padding:2px 7px;border-radius:999px;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap}
      .gr-pill-draft{background:var(--warn-bg);color:var(--warn)}
      .gr-pill-saved{background:var(--green);color:#fff}
      .gr-card-figs{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--ink-2)}
      .gr-fig b{font-family:'SF Mono','JetBrains Mono',monospace;font-variant-numeric:tabular-nums}
      .gr-fig-l{color:var(--muted,var(--muted-2));font-size:10px;text-transform:uppercase;letter-spacing:.05em;display:block}
      .gr-card-actions{display:flex;gap:8px;margin-top:4px}
      .gr-btn{padding:7px 12px;border-radius:7px;font-size:12.5px;font-weight:600;border:1px solid var(--border,var(--edge));background:#fff;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
      .gr-btn:hover{background:var(--bg-2)}
      .gr-btn-primary{background:var(--edge-deep);color:#fff;border-color:var(--edge-deep)}
      .gr-btn-primary:hover{background:var(--blue);color:#fff}
      /* Editor modal */
      .gr-modal-bg{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding:24px;overflow:auto}
      .gr-modal{background:#fff;border-radius:12px;width:min(1080px,96vw);box-shadow:0 20px 60px rgba(0,0,0,.4);display:grid;grid-template-columns:380px 1fr;overflow:hidden;min-height:520px}
      .gr-form{padding:16px 18px;border-right:1px solid var(--border,var(--line));overflow-y:auto;max-height:88vh}
      .gr-prev{padding:18px;overflow-y:auto;max-height:88vh;background:var(--tbl-header)}
      .gr-mh{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
      .gr-mh h2{margin:0;font-size:17px;font-family:var(--font-display)}
      .gr-x{border:none;background:transparent;font-size:24px;cursor:pointer;color:var(--muted);line-height:1}
      .gr-st{font-size:11px;text-transform:uppercase;letter-spacing:1px;color:var(--muted);font-weight:600;margin:14px 0 6px;border-bottom:1px solid var(--border,var(--line));padding-bottom:3px}
      .gr-st:first-of-type{margin-top:0}
      .gr-f{margin-bottom:8px}
      .gr-f label{display:block;font-size:11.5px;font-weight:500;margin-bottom:2px;color:var(--ink-2)}
      .gr-f input,.gr-f textarea{width:100%;padding:6px 8px;font-size:13px;border:1px solid var(--border,var(--edge));border-radius:5px;font-family:inherit}
      .gr-r2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      .gr-r3{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:6px;align-items:end}
      .gr-mat-line{display:grid;grid-template-columns:1fr 74px 56px 26px;gap:5px 5px;align-items:center;margin-bottom:5px}
      .gr-mat-line input{padding:5px 6px;font-size:12px}
      .gr-mat-line .m-warn{grid-column:1 / -1;font-size:10.5px;color:var(--red-dark);background:var(--red-bg);border:1px solid var(--red-line);border-radius:5px;padding:3px 6px;margin-top:1px}
      .gr-mat-del{border:none;background:transparent;color:var(--red);cursor:pointer;font-size:15px}
      .gr-mat-add{display:flex;gap:6px;margin-top:6px}
      .gr-mat-add select{flex:1;padding:6px;font-size:12px;border:1px solid var(--border,var(--edge));border-radius:5px}
      .gr-redder-note{background:var(--blue-bg);border:1px solid var(--edge);border-radius:6px;padding:8px 10px;font-size:11.5px;color:var(--blue-deep);margin-bottom:8px}
      .gr-actions{display:flex;gap:8px;margin-top:16px;position:sticky;bottom:0;background:#fff;padding-top:10px;flex-wrap:wrap}
      /* Tímaskýrsla editable table */
      .tbk-tbl{border:1px solid var(--border,var(--line));border-radius:8px;overflow:hidden}
      .tbk-r{display:grid;grid-template-columns:130px 1fr 70px 70px 74px 30px;gap:6px;align-items:center;padding:4px 8px;border-bottom:1px solid var(--bg-2)}
      .tbk-r input{font:inherit;font-size:12px;padding:4px 6px;border:1px solid var(--border,var(--line));border-radius:6px;width:100%;box-sizing:border-box}
      .tbk-r .tbk-h-in{background:var(--warn-bg);border-color:var(--warn-line);text-align:right;font-variant-numeric:tabular-nums}
    .tbk-r.tbk-r8{grid-template-columns:130px 1fr 70px 70px 74px 56px 56px 30px}
    .tbk-verk .tbk-r{grid-template-columns:130px 1fr 70px 70px 74px 120px 30px}
    .tbk-verk .tbk-r.tbk-r8{grid-template-columns:130px 1fr 70px 70px 74px 56px 56px 110px 30px}
    .tbk-verkr{font-size:11px;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tbk-verkhaus{font-size:11.5px;color:var(--muted);padding:2px 8px 6px;line-height:1.35}
    .tbk-r .tbk-ro{text-align:right;font-variant-numeric:tabular-nums;font-size:12px;color:var(--ink-2);padding:4px 2px;white-space:nowrap}
    .tbk-r .tbk-ro.yf{color:var(--red);font-weight:600}
      .tbk-h{background:var(--tbl-header);font-size:10.5px;text-transform:uppercase;letter-spacing:.03em;color:var(--muted);font-weight:600}
      .tbk-h span{padding:2px 2px}
      .tbk-del{border:0;background:none;color:var(--red);cursor:pointer;font-size:14px;line-height:1;padding:2px}
      .tbk-del:hover{background:var(--red-bg);border-radius:5px}
      .tbk-tot{display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding:8px 10px;border-top:2px solid var(--ink);font-weight:700}
      .tbk-tot b{font-size:16px;font-variant-numeric:tabular-nums}
      .tbk-emp{margin-top:12px;border:1px solid var(--border,var(--line));border-radius:8px;overflow:hidden}
      .tbk-er{display:grid;grid-template-columns:1fr 90px 110px;gap:6px;padding:5px 10px;border-bottom:1px solid var(--bg-2);font-size:12.5px}
      .tbk-er span:nth-child(n+2){text-align:right;font-variant-numeric:tabular-nums}
      .tbk-eh{background:var(--tbl-header);font-size:10.5px;text-transform:uppercase;color:var(--muted);font-weight:600}
      /* Efnislisti document preview (mirrors /reikningur) */
      .gr-doc{background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.08);max-width:720px;margin:0 auto;padding:44px 50px;font-family:'Times New Roman',Times,serif;color:#000;font-size:13px}
      /* Haus (2026-09-02, ósk Agnars): aðeins lógó + „Verðskrá / tilboð" undir því — enginn „Brunahólf ehf." texti. */
      .gr-doc-top{margin-bottom:24px}
      .gr-doc-logo{width:170px;height:auto;display:block}
      .gr-doc h1{font-size:24px;margin:0;font-weight:700}
      .gr-doc .gr-doc-sub{font-size:13px;font-style:italic;color:#555;margin:6px 0 0}
      .gr-doc .gr-doc-meta{margin-bottom:14px}
      .gr-doc .gr-doc-vegna{font-size:12px;margin-top:6px;line-height:1.45;color:#222}
      .gr-doc .gr-doc-ws{font-weight:700}
      table.gr-efni{width:100%;border-collapse:collapse;font-size:12.5px}
      table.gr-efni td{padding:3px 4px;vertical-align:bottom}
      table.gr-efni thead td{font-style:italic;color:#555;text-align:right}
      table.gr-efni thead td:first-child{text-align:left}
      table.gr-efni td.l{text-align:left}
      table.gr-efni td.p,table.gr-efni td.m,table.gr-efni td.t{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
      table.gr-efni td.m{border-bottom:1px solid #000}
      table.gr-efni tr.sec td{font-weight:700;padding-top:12px}
      table.gr-efni tr.sub td{border-top:1px solid #000;padding-top:4px;text-align:right;font-style:italic;color:#555}
      table.gr-efni tr.sub td.t{font-style:normal;color:#000}
      table.gr-efni tr.grand td{border-top:1px solid #000;border-bottom:3px double #000;padding:6px 4px;text-align:right}
      table.gr-efni tr.grand td.t{font-weight:700}
      @media(max-width:860px){.gr-modal{grid-template-columns:1fr}.gr-prev{display:none}}
      /* ═══ Efnislisti — Boss-útlit (03.09.2026). Scoped á .gr-modal-bg.boss svo aðrar gr-modal síður haldist. ═══ */
      .gr-modal-bg.boss{background:rgba(5,5,5,.62);padding:18px}
      /* 15.10.2026 (Agnar: „geturdu breikkad adeins Efnislista gluggann"):
       * 1260 -> 1560 px. Tveir dalkar deila glugganum (eydublad 44% og
       * forskodun reikningsins), svo 1260 skildi eftir ~690 px fyrir
       * reikninginn sjalfan og linurnar brotnudu. 97vw heldur, svo thetta
       * breytir engu a minni skjaum og simahamurinn (max-width 1100) er
       * osnortinn. */
      .gr-modal-bg.boss .gr-modal{grid-template-columns:minmax(460px,44%) 1fr;grid-template-rows:auto auto 1fr;grid-template-areas:"hd hd" "form kpi" "form prev";width:min(1560px,97vw);max-height:94vh;border-radius:6px;background:var(--bg,#f4f1ea);border:1px solid #000;box-shadow:0 30px 80px rgba(0,0,0,.6);overflow:hidden}
      .gb-head{grid-area:hd;position:relative;display:flex;align-items:center;gap:14px;padding:11px 18px 13px;background:linear-gradient(180deg,#23211e,#0a0a09);color:#e8e2d3;border-bottom:1px solid #000}
      .gb-head::after{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:var(--gold-line,linear-gradient(90deg,#7a5a12,#f5d76e,#7a5a12))}
      .gb-title{font-family:var(--font-display,Georgia,serif);font-size:22px;font-weight:800;letter-spacing:-.01em;background:var(--gold-text,linear-gradient(180deg,#f5d76e,#b8892e));-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 1px 0 rgba(0,0,0,.9))}
      .gb-meta{font-size:12.5px;color:#b9b2a3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gb-meta b{color:#f1ecdf}
      .gb-plate{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.14em;padding:3px 8px;border-radius:2px;border:1px solid rgba(201,165,74,.5);color:#e2c46f;background:linear-gradient(180deg,#2a2823,#161513);white-space:nowrap}
      .gb-status{margin-left:auto;display:inline-flex;align-items:center;gap:7px;font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:#c6f5d3;background:linear-gradient(180deg,#2a7a45,#0f3a1f);border:1px solid #0a2a15;border-radius:14px;padding:4px 11px;white-space:nowrap;box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 2px 5px rgba(0,0,0,.7)}
      .gb-status .boss-led{width:8px;height:8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#d8ffe4,#4fc47a 45%,#1e7a3f);box-shadow:0 0 6px #4fc47a}
      .gb-status.unsaved{color:#fbf1d2;background:linear-gradient(180deg,#5a4410,#3e2c06);border-color:#2e2004}.gb-status.unsaved .boss-led{background:radial-gradient(circle at 35% 30%,#fff3b0,#c9a54a 45%,#8f6a1c);box-shadow:0 0 6px #c9a54a}
      .gb-head .gr-x{color:#e8e2d3;width:34px;height:34px;border:1px solid #000;border-radius:4px;background:linear-gradient(180deg,#2a2823,#161513);font-size:20px;box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 2px 4px rgba(0,0,0,.6);flex:none}
      .gb-kpi{grid-area:kpi;margin:14px 18px 0 0;padding:12px 16px;display:flex;align-items:center;gap:0;background:linear-gradient(180deg,#1c1b18,#0a0a09);border:1px solid #000;border-top:3px solid transparent;border-image:var(--gold-line,linear-gradient(90deg,#7a5a12,#f5d76e,#7a5a12)) 1;border-image-width:3px 0 0 0;border-radius:5px;color:#e8e2d3;box-shadow:var(--slab-shadow,0 16px 32px -12px rgba(0,0,0,.85))}
      .gb-kpi .k{display:flex;flex-direction:column;gap:5px;padding:0 20px 0 0;margin-right:20px;border-right:1px solid #3a372f}
      .gb-kpi .kl{font-family:var(--font-mono,ui-monospace,monospace);font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--gold-500,#c9a54a)}
      .gb-kpi .kv{font-family:var(--font-mono,ui-monospace,monospace);font-size:15px;font-weight:600;color:#f1ecdf;font-variant-numeric:tabular-nums;white-space:nowrap}
      .gb-kpi .k.total{margin-left:auto;margin-right:0;padding-right:0;border-right:0;align-items:flex-end}
      .gb-kpi .k.total .kv{font-family:var(--font-display,Georgia,serif);font-size:28px;font-weight:800;color:#f5d76e;text-shadow:0 1px 0 #000;letter-spacing:-.01em}
      .gb-tabs{display:none}
      .gr-modal-bg.boss .gr-form{grid-area:form;background:transparent;border-right:0;padding:14px 16px 0;max-height:calc(94vh - 68px);overflow-y:auto}
      .gr-modal-bg.boss .gr-prev{grid-area:prev;background:transparent;padding:14px 18px 18px 0;max-height:none;overflow-y:auto}
      .gr-modal-bg.boss .gr-doc{box-shadow:0 1px 2px rgba(22,21,19,.15),0 18px 36px -18px rgba(22,21,19,.5);border:1px solid var(--line-2,#d9d3c6)}
      /* .mm-* reglurnar (Sameina mánuði) voru HÉR til 15.10.2026 og eru nú í
       * css/theme.css. Ástæðan: þessi style-blokk er hluti af JS-STRENGNUM sem
       * teiknar Gerð reikninga. Reglurnar komust því í DOM-ið aðeins ef sá flipi
       * hafði verið opnaður — en openMergeMonthsModal er kallað af Kröfu yfirliti.
       * MÆLT 15.10.2026 á #krofuyfirlit: glugginn var til í DOM með réttum texta,
       * en position:static, breidd 0, og 0 mm-bg-reglur af 1148 skoðuðum.
       * Agnar sá því engan glugga, enga villu, ekkert — og sagði „Ég næ ekki að
       * sameina þessa 2". Stíll á ekki að hanga í flipa sem notar hann ekki.
       * ATH: engin bakstrik í þessari athugasemd — þau slíta strenginn. */
      .gb-athuga{display:none;margin:0 0 12px;padding:9px 12px;border:1px solid #d9b25a;border-radius:5px;background:linear-gradient(180deg,#fbf3d9,#f4e6b8);font-size:12.5px;color:#3e2c06;box-shadow:inset 0 1px 0 #fff}
      .gb-athuga.on{display:block}
      .gb-athuga .t{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.14em;color:#7a5a12;margin-bottom:5px}
      .gb-athuga .w{display:flex;align-items:center;gap:8px;padding:3px 0;cursor:pointer}.gb-athuga .w::after{content:"›";margin-left:auto;color:#7a5a12}
      .gb-sec{background:var(--card,#fff);border:1px solid var(--line-2,#cfc8b9);border-radius:5px;box-shadow:var(--panel-shadow,0 1px 2px rgba(22,21,19,.12),0 6px 10px -6px rgba(22,21,19,.2));margin-bottom:12px}
      .gb-sec-h{display:flex;align-items:center;gap:10px;padding:9px 12px;cursor:pointer;user-select:none;border-bottom:1px solid transparent;border-image:var(--gold-line,linear-gradient(90deg,#7a5a12,#f5d76e,#7a5a12)) 1;border-image-width:0 0 1px 0;background:linear-gradient(180deg,#fbf9f5,#f1ede4);border-radius:5px 5px 0 0}
      .gb-sec.collapsed .gb-sec-h{border-image:none;border-bottom-color:transparent;border-radius:5px}
      .gb-sec-t{font-family:var(--font-display,Georgia,serif);font-size:17px;font-weight:700;color:var(--ink,#161513);white-space:nowrap}
      .gb-sec-sub{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted,#6f685c);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
      .gb-sec-sum{margin-left:auto;font-family:var(--font-mono,ui-monospace,monospace);font-size:13px;font-weight:600;color:var(--ink,#161513);font-variant-numeric:tabular-nums;white-space:nowrap}
      .gb-caret{color:var(--muted-2,#8f8776);font-size:15px;transform:rotate(90deg);transition:transform .15s;flex:none}
      .gb-sec.collapsed .gb-caret{transform:rotate(0)}
      .gb-sec-b{padding:10px 12px 12px}.gb-sec.collapsed .gb-sec-b{display:none}
      .gb-sec .boss-plate{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;font-weight:600;letter-spacing:.14em;padding:2px 7px;border:1px solid #7a5a12;border-radius:2px;color:#3e2c06;text-shadow:0 1px 0 rgba(255,255,255,.45);background:linear-gradient(115deg,rgba(255,255,255,0) 35%,rgba(255,255,255,.6) 48%,rgba(255,255,255,0) 56%),linear-gradient(180deg,#f0d78a,#c9a54a 60%,#a87b1f);box-shadow:inset 0 1px 0 rgba(255,255,255,.8),inset 0 -1px 0 rgba(60,40,0,.4),0 1px 2px rgba(60,40,0,.3);flex:none}
      .gr-modal-bg.boss .gr-st{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.14em;color:var(--gold-800,#8f6a1c);border-bottom:0;margin:12px 0 5px;padding-bottom:0}
      .gb-sec-b > .gr-st:first-child{margin-top:0}
      .gr-modal-bg.boss .gr-f label{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#6f685c)}
      .gr-modal-bg.boss .gr-f input,.gr-modal-bg.boss .gr-f textarea,.gr-modal-bg.boss .gr-mat-line input,.gr-modal-bg.boss .gr-mat-add select,.gr-modal-bg.boss .tbk-r input{background:var(--input-bg,#f6f3ec);border:1px solid var(--edge,#c9c2b3);border-radius:4px;box-shadow:var(--well-shadow,inset 0 2px 3px rgba(22,21,19,.12));color:var(--ink,#161513)}
      .gr-modal-bg.boss #gr-fill-hours{border:1px solid #5a4410;border-top-color:#f7e6b8;border-bottom-color:#2e2004;border-radius:4px;background:var(--gold-face,linear-gradient(180deg,#f3dc95,#b8892e));color:#161513;font-weight:800;text-shadow:0 1px 0 rgba(255,255,255,.35);box-shadow:var(--gold-bevel-shadow,inset 0 1px 0 rgba(255,255,255,.55),0 2px 4px rgba(22,21,19,.4))}
      .gr-modal-bg.boss .gr-redder-note{background:linear-gradient(180deg,#eef3fb,#e3ebf7);border-color:#b9c9df;color:#2b4a72}
      .gr-modal-bg.boss .gr-btn{height:36px;border:1px solid var(--edge,#c9c2b3);border-bottom-color:#a89f8c;border-radius:4px;background:linear-gradient(180deg,#fff,#efebe2);color:var(--ink,#161513);font-weight:600;box-shadow:var(--key-shadow,0 1px 2px rgba(22,21,19,.2))}
      .gr-modal-bg.boss .gr-btn:hover{filter:brightness(1.04)}.gr-modal-bg.boss .gr-btn:active{filter:brightness(.96)}
      .gr-modal-bg.boss .gr-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;position:sticky;bottom:0;margin:6px -16px 0;padding:10px 16px 12px;background:linear-gradient(180deg,rgba(244,241,234,0),var(--bg,#f4f1ea) 28%);border-top:1px solid var(--line-2,#d9d3c6)}
      .gb-grp{display:inline-flex;border:1px solid var(--edge,#c9c2b3);border-radius:4px;overflow:hidden;box-shadow:var(--key-shadow,0 1px 2px rgba(22,21,19,.2))}
      .gb-grp .gr-btn{border:0;border-left:1px solid var(--edge,#c9c2b3);border-radius:0;box-shadow:none;height:36px}.gb-grp .gr-btn:first-child{border-left:0}
      .gb-grp.dark{border-color:#000;box-shadow:var(--obsidian-shadow,inset 0 1px 0 rgba(255,255,255,.18),0 3px 6px rgba(0,0,0,.7))}
      .gb-grp.dark .gr-btn{background:linear-gradient(180deg,#2a2823,#161513);color:#e8e2d3;border-left-color:#3a372f;text-shadow:0 -1px 0 rgba(0,0,0,.9);font-weight:700}
      .gb-row2{display:inline-flex;gap:8px;align-items:center}
      .gr-modal-bg.boss #gr-save{height:38px;padding:0 20px;border:1px solid #5a4410;border-top-color:#f7e6b8;border-bottom-color:#2e2004;border-radius:5px;background:var(--gold-face,linear-gradient(180deg,#f3dc95,#b8892e));color:#161513;font-weight:800;text-shadow:0 1px 0 rgba(255,255,255,.35);box-shadow:var(--gold-bevel-shadow,inset 0 1px 0 rgba(255,255,255,.55),inset 0 -2px 3px rgba(60,40,0,.45),0 3px 6px rgba(22,21,19,.45))}
      .gb-more{display:inline-flex;gap:6px;flex-wrap:wrap;margin-left:auto;align-items:center}
      .gb-more .gr-btn{background:transparent;border-color:transparent;color:var(--muted,#6f685c);box-shadow:none;height:32px;padding:0 8px}
      .gb-more .gr-btn:hover{background:var(--bg-2,#ece7dc)}
      .gr-modal-bg.boss .gr-tbk{margin-top:12px;border-top:0;padding:0;background:var(--input-bg,#f6f3ec);border:1px solid var(--edge,#c9c2b3);border-radius:4px;box-shadow:var(--well-shadow,inset 0 2px 3px rgba(22,21,19,.12))}
      .gr-modal-bg.boss .gr-tbk-head{padding:8px 10px;border-bottom:1px solid var(--line-2,#d9d3c6)}.gr-modal-bg.boss .gr-tbk-body{padding:6px 10px 10px}
      .gb-r2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      .gb-dates{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;margin-bottom:8px}.gb-dates>.gr-r2{flex:none}.gb-dates>.gr-f{flex:1 1 220px}
      .gb-dates>.gr-r2{display:flex;align-items:center;gap:2px;margin:0;height:38px;padding:0 6px 0 8px;border:1px solid var(--edge,#c9c2b3);border-radius:4px;background:var(--input-bg,#f6f3ec);box-shadow:var(--well-shadow,inset 0 2px 3px rgba(22,21,19,.12))}
      .gb-dates>.gr-r2>.gr-f{display:flex;align-items:center;margin:0}.gb-dates>.gr-r2>.gr-f>label{display:none}.gb-dates>.gr-r2>.gr-f>div{display:flex;align-items:center;gap:4px}
      .gb-dates>.gr-r2>.gr-f:first-child::after{content:"→";color:var(--muted,#6f685c);margin:0 4px;font-weight:600}.gb-dates>.gr-r2>.gr-f:first-child .gr-datepick{display:none}
      .gr-modal-bg.boss .gb-dates>.gr-r2 .gr-f input{border:0;background:transparent;box-shadow:none;width:98px;min-width:0;height:34px;padding:0 2px;font-family:var(--font-mono,ui-monospace,monospace);font-weight:600;text-align:center;font-variant-numeric:tabular-nums}
      .gr-modal-bg.boss .gb-dates .gr-datepick{border:0;background:transparent;box-shadow:none;padding:0 4px;cursor:pointer}
      .gr-modal-bg.boss .gb-dates>.gr-f{margin:0}.gr-modal-bg.boss .gb-dates>.gr-f>label{font-family:inherit;font-size:12.5px;letter-spacing:0;text-transform:none;color:var(--ink-2,#4a463f);font-weight:500;line-height:1.3}
      .gr-modal-bg.boss .gb-dates>.gr-f>label input[type=checkbox]{width:18px;height:18px;accent-color:#2f7a4a;flex:none}
      .gr-modal-bg.boss .gb-sec[data-sec="03"]{--mcols:minmax(0,1fr) 92px 60px 80px 24px}
      .gb-mhead{display:grid;grid-template-columns:var(--mcols);gap:6px;padding:0 0 4px}.gb-mhead span{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted,#6f685c)}.gb-mhead .r{text-align:right}
      .gr-modal-bg.boss .gr-mat-line{grid-template-columns:var(--mcols);gap:5px 6px;margin-bottom:6px}
      .gr-modal-bg.boss .gr-mat-line input{height:36px;font-size:13px;min-width:0;width:100%;box-sizing:border-box}.gr-modal-bg.boss .gr-mat-line .m-price,.gr-modal-bg.boss .gr-mat-line .m-qty{font-family:var(--font-mono,ui-monospace,monospace);font-weight:600;font-variant-numeric:tabular-nums}
      .gr-mat-line .m-sum{display:none}.gr-modal-bg.boss .gr-mat-line .m-sum{display:block;text-align:right;font-family:var(--font-mono,ui-monospace,monospace);font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--ink,#161513);white-space:nowrap}
      .gr-modal-bg.boss .gr-mat-line:has(.m-warn:not([hidden])) .m-price{background:#fbe9e7;border-color:#d9a59a;color:#7a2e1c}
      .gr-modal-bg.boss .gr-mat-line .m-warn{font-size:11px;border-radius:4px;padding:5px 8px;background:linear-gradient(180deg,#fbe9e7,#f6dcd8);border-color:#d9a59a;color:#7a2e1c}
      .gr-modal-bg.boss .gr-mat-del{border:0;background:transparent;color:var(--muted,#6f685c);font-size:18px;cursor:pointer}.gr-modal-bg.boss .gr-mat-del:hover{color:var(--red,#b5522a)}
      .gr-modal-bg.boss .gr-mat-add{gap:8px;margin-top:8px}.gr-modal-bg.boss .gr-mat-add select{flex:1;min-width:0;height:36px}
      .gr-modal-bg.boss #gr-mat-custom{height:36px;padding:0 12px;border:1px solid var(--edge,#c9c2b3);border-bottom-color:#a89f8c;border-radius:4px;background:linear-gradient(180deg,#fff,#efeae0);box-shadow:var(--key-shadow,inset 0 1px 0 #fff,0 2px 0 #cfc8b9);font:inherit;font-size:12.5px;font-weight:700;color:var(--ink,#161513);white-space:nowrap;cursor:pointer}
      .gr-modal-bg.boss .gb-redder{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:6px 14px;padding:10px 12px;margin-bottom:10px;border:1px solid #b9c9df;border-radius:5px;background:linear-gradient(180deg,#eef3fb,#e3ebf7);box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(22,21,19,.08);color:#2b4a72}
      .gb-redder .k{font-size:12px;font-weight:600;line-height:1.25}.gb-redder .v{font-family:var(--font-mono,ui-monospace,monospace);font-size:15px;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}.gb-redder .d{grid-column:1 / -1;font-size:11.5px;color:#4a5f7c;line-height:1.35}
      .gb-redder-open{height:32px;padding:0 12px;border:1px solid var(--edge,#c9c2b3);border-bottom-color:#a89f8c;border-radius:4px;background:linear-gradient(180deg,#fff,#efeae0);box-shadow:var(--key-shadow,inset 0 1px 0 #fff,0 2px 0 #cfc8b9);font:inherit;font-size:12px;font-weight:700;color:var(--ink,#161513);white-space:nowrap;cursor:pointer}.gb-redder-open:active{transform:translateY(1px);box-shadow:inset 0 1px 0 #fff,0 1px 0 #cfc8b9}
      .gr-modal-bg.boss .gb-check{display:flex;align-items:center;gap:10px;padding:9px 12px;margin:0 0 8px;border:1px solid var(--line-2,#d9d3c6);border-radius:5px;background:#fff;box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(22,21,19,.08),0 8px 16px -12px rgba(22,21,19,.4);cursor:pointer;font-size:13px;text-transform:none;letter-spacing:0}
      .gr-modal-bg.boss .gb-check input[type=checkbox]{width:18px;height:18px;margin:0;accent-color:#2f7a4a;flex:none}
      .gb-check .n{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-weight:600;color:var(--ink,#161513)}.gb-check .n small{font-size:11px;font-weight:400;color:var(--muted,#6f685c)}
      .gb-check .a{margin-left:auto;font-family:var(--font-mono,ui-monospace,monospace);font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--ink,#161513);white-space:nowrap}
      .gb-price{margin-top:12px}.gr-modal-bg.boss .gr-f label.gb-unit{font-family:inherit;font-size:inherit;letter-spacing:0;text-transform:none;margin-top:4px}
      .gr-modal-bg.boss .gr-f .gb-unit input,.gr-modal-bg.boss .gb-hrow .gb-unit input{border:0;background:transparent;box-shadow:none;width:84px;min-width:0;height:34px;padding:0 6px;font-family:var(--font-mono,ui-monospace,monospace);font-weight:600;font-variant-numeric:tabular-nums}
      .gb-price .gb-unit input{flex:1}
      .gb-athuga.on{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 12px}.gb-athuga .t{margin:0 4px 0 0}
      .gb-athuga .w{padding:4px 8px;background:#fff;border:1px solid #d9b25a;border-radius:4px;box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(22,21,19,.12)}.gb-athuga .w::after{margin-left:2px}
      .gb-kpi{box-shadow:var(--slab-shadow,0 16px 32px -12px rgba(0,0,0,.85)),inset 0 1px 0 rgba(255,255,255,.06)}.gb-kpi .k{border-right:1px solid #24221d;box-shadow:1px 0 0 #3f3c34}
      .gb-kpi .k.total .kl{color:#d9b25a}.gb-kpi .k.total .kv{background:var(--gold-text,linear-gradient(180deg,#f7e6b8 0%,#e2c064 45%,#b8892e 100%));-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;filter:drop-shadow(0 1px 0 rgba(0,0,0,.7))}
      @media(max-width:860px){.gb-r2,.gb-dates,.gb-price{grid-template-columns:1fr}.gb-dates{gap:8px}.gr-modal-bg.boss .gb-sec[data-sec="03"]{--mcols:minmax(0,1fr) 70px 46px 62px 20px}.gb-akstur{grid-template-columns:1fr 1fr auto;grid-template-areas:"l l s" "a b b";gap:8px}.gb-akstur>b{grid-area:l}.gb-akstur>.gb-unit:nth-of-type(1){grid-area:a}.gb-akstur>.gb-unit:nth-of-type(2){grid-area:b}.gb-akstur>.gb-hsum{grid-area:s}.gb-akstur .gb-unit span{overflow:visible}.gb-mhead,.gr-modal-bg.boss .gr-mat-line{gap:4px}.gr-modal-bg.boss .gb-redder{grid-template-columns:1fr auto}.gb-redder .d{grid-column:1 / -1}.gb-redder .k{max-width:none}.gb-athuga .w{width:100%}.gb-athuga .w::after{margin-left:auto}}
      .gb-notes-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0 4px;font-size:11.5px;color:var(--muted,#6f685c)}
      .gb-notes-btn{height:30px;padding:0 10px;border:1px solid var(--edge,#c9c2b3);border-bottom-color:#a89f8c;border-radius:4px;background:linear-gradient(180deg,#fff,#efeae0);box-shadow:var(--key-shadow,inset 0 1px 0 #fff,0 2px 0 #cfc8b9);font:inherit;font-size:12px;font-weight:700;color:var(--ink,#161513);cursor:pointer;white-space:nowrap}.gb-notes-btn:active{transform:translateY(1px)}
      .gb-notes-st{font-size:11.5px;color:var(--ink-2,#4a463f)}
      .gb-notes-imgs{display:flex;flex-wrap:wrap;gap:10px;margin:4px 0 2px}.gb-notes-imgs:empty{display:none}
      .gb-notes-imgs figure{position:relative;margin:0;width:112px}
      .gb-notes-imgs img{display:block;width:112px;height:80px;object-fit:cover;border:1px solid var(--line-2,#d9d3c6);border-radius:4px;background:#fff;box-shadow:0 1px 2px rgba(22,21,19,.12),0 8px 16px -12px rgba(22,21,19,.5);cursor:zoom-in}
      .gb-notes-imgs figcaption{font-family:var(--font-mono,ui-monospace,monospace);font-size:9.5px;color:var(--muted,#6f685c);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .gb-notes-imgs .x{position:absolute;top:-7px;right:-7px;width:20px;height:20px;border-radius:50%;border:1px solid #5a2f22;background:var(--red,#b5522a);color:#fff;font-size:13px;line-height:18px;padding:0;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.4)}
      .gr-modal-bg.boss #gr-notes.drop{outline:2px dashed var(--gold,#c9a54a);outline-offset:2px}
      .gr-modal-bg.boss .gb-manual-link,.gr-modal-bg.boss .gb-manual-link.gr-btn-primary{display:inline-block;background:none;border:0;box-shadow:none;padding:0;margin:-2px 0 8px;font:inherit;font-size:11.5px;color:var(--muted,#6f685c);text-decoration:underline dotted;cursor:pointer;text-align:left}.gr-modal-bg.boss .gb-manual-link.gr-btn-primary{color:var(--gold-deep,#8f6a1c);font-weight:700}.gr-modal-bg.boss .gb-manual-link .gb-lbl{font-weight:700}
      .gr-modal-bg.boss .gr-actions [hidden]{display:none !important}
      .gr-modal-bg.boss .gb-price{align-items:end}.gr-modal-bg.boss .gb-price .gr-f{margin-bottom:0}
      .gr-modal-bg.boss .gr-st.gb-notes-st-row{display:flex;align-items:center;gap:6px}
      .gr-modal-bg.boss .gb-notes-grow{margin-left:auto;width:28px;height:24px;padding:0;border:1px solid var(--edge,#c9c2b3);border-bottom-color:#a89f8c;border-radius:4px;background:linear-gradient(180deg,#fff,#efeae0);box-shadow:var(--key-shadow,inset 0 1px 0 #fff,0 2px 0 #cfc8b9);font:inherit;font-size:14px;line-height:1;color:var(--ink,#161513);cursor:pointer;text-transform:none;letter-spacing:0}
      .gr-modal-bg.boss .gb-notes-grow.more{border-color:#5a4410;background:var(--gold-face,linear-gradient(180deg,#f3dc95,#b8892e));color:#161513;font-weight:800}
      .gr-modal-bg.boss #gr-notes.big{min-height:160px;resize:vertical}
      .gr-modal-bg.boss .gb-field{margin:0 0 10px;padding:10px 12px;border:1px solid #d9b25a;border-radius:5px;background:linear-gradient(180deg,#fbf3d9,#f4e6b8);box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(22,21,19,.08);font-size:12.5px;color:#3e2c06}
      .gb-field .k{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#7a5a12;margin-bottom:6px;display:flex;gap:8px;align-items:center}.gb-field .k .n{margin-left:auto;letter-spacing:0;text-transform:none;font-size:11px}
      .gb-field .fl{padding:3px 0;border-top:1px dashed rgba(143,106,28,.35)}.gb-field .fl small{color:#7a5a12;margin-left:6px;font-size:11px}.gb-field .fl.p{white-space:pre-wrap}
      .gb-field .fb{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}.gb-field .fb .h{font-size:10.5px;color:#7a5a12;flex:1 1 100%}.gb-field .fb .h a{color:#7a5a12}
      .gr-modal-bg.boss .gb-kragar{background:linear-gradient(180deg,#fbfaf6,#f1ede3);border-color:var(--edge,#c9c2b3);color:#2b2a27}.gr-modal-bg.boss .gb-kragar.vantar{background:linear-gradient(180deg,#fbf3d9,#f4e6b8);border-color:#d9b25a;color:#3e2c06}
      .gb-field-btn{height:30px;padding:0 10px;border:1px solid #5a4410;border-top-color:#f7e6b8;border-bottom-color:#2e2004;border-radius:4px;background:var(--gold-face,linear-gradient(180deg,#f3dc95,#b8892e));font:inherit;font-size:12px;font-weight:800;color:#161513;cursor:pointer}.gb-field-btn.ivory{border-color:var(--edge,#c9c2b3);border-bottom-color:#a89f8c;background:linear-gradient(180deg,#fff,#efeae0);font-weight:700}.gb-field-btn[disabled]{opacity:.6;cursor:default}
      .gr-modal-bg.boss .gb-samr{display:inline-block;padding:1px 7px;margin-right:6px;border-radius:2px;border:1px solid #5a4410;background:var(--gold-face,linear-gradient(180deg,#f3dc95,#b8892e));color:#2e2004;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.08em}
      .gb-hours{margin-top:2px}
      .gb-hrow{display:grid;grid-template-columns:92px 1fr 1fr 96px;gap:10px;align-items:center;padding:5px 0}
      .gb-hrow b{font-size:13px;color:var(--ink,#161513)}.gb-hrow b span{display:block;font-size:10px;color:var(--warn,#8a6a1c);font-weight:400}
      .gb-hhead{padding:0 0 2px}.gb-hhead span{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted,#6f685c)}.gb-hhead .r{text-align:right}
      .gb-hsum{text-align:right;font-family:var(--font-mono,ui-monospace,monospace);font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--ink,#161513);white-space:nowrap}
      .gr-modal-bg.boss .gb-hrow input{width:100%;box-sizing:border-box;height:36px;padding:0 10px;font:inherit;font-size:14px;font-family:var(--font-mono,ui-monospace,monospace);font-weight:600;font-variant-numeric:tabular-nums}
      .gr-modal-bg.boss .gb-hrow input.gb-h{background:#fbf3d9;border-color:#d9b25a}
      .gb-yf{display:flex;align-items:center;gap:7px;margin:8px 0 0;padding:7px 10px;border:1px solid var(--line-2,#d9d3c6);border-radius:4px;background:var(--bg,#f4f1ea);font-size:12.5px;color:var(--ink-2,#4a463f);cursor:pointer}
      .gb-yf input[type=checkbox]{width:17px;height:17px;margin:0;accent-color:#8f6a1c;flex:none}
      .gr-modal-bg.boss .gb-yf input[type=text]{width:52px;height:28px;padding:0 6px;text-align:center;font-family:var(--font-mono,ui-monospace,monospace);font-weight:600;font-size:12.5px}
      .gb-yf.on{border-color:#d9b25a;background:var(--warn-bg,#fbf3d9);color:#3e2c06}
      .gb-yf.off input[type=text]{opacity:.45}
      .gb-hstrip{display:flex;align-items:center;gap:10px;margin:8px 0 2px;padding:7px 10px;border:1px solid var(--line-2,#d9d3c6);border-radius:4px;background:var(--bg-2,#ece7dc);font-size:12.5px;color:var(--ink-2,#4a463f)}
      .gb-hstrip.warn{background:linear-gradient(180deg,#fbf3d9,#f4e6b8);border-color:#d9b25a;color:#3e2c06}
      .gb-hstrip #gr-fill-hours{margin-left:auto;float:none;height:32px;padding:0 12px;font-size:12px;white-space:nowrap}
      .gb-akstur{margin-top:4px;border-top:1px dashed var(--line-2,#d9d3c6);padding-top:8px}.gb-gjald input{text-align:right}
      .gb-unit{display:flex;align-items:center;height:36px;border:1px solid var(--edge,#c9c2b3);border-radius:4px;background:var(--input-bg,#f6f3ec);box-shadow:var(--well-shadow,inset 0 2px 3px rgba(22,21,19,.12));padding:0 10px 0 0;overflow:hidden;margin:0}
      .gr-modal-bg.boss .gb-unit input{border:0;background:transparent;box-shadow:none;width:64px;min-width:0;height:34px;padding:0 8px;font-family:var(--font-mono,ui-monospace,monospace);font-weight:600}
      .gb-unit span{font-size:10.5px;color:var(--muted,#6f685c);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      @media(max-width:860px){.gb-hrow{grid-template-columns:78px 1fr 1fr 68px;gap:6px}.gb-hstrip{flex-wrap:wrap}.gb-hstrip #gr-fill-hours{margin-left:0;width:100%}.gb-unit input{width:84px}}
      .gb-tv{display:inline-flex;align-items:center;gap:6px;margin-left:8px}
      .gb-tv-link{font-family:var(--font-mono,ui-monospace,monospace);font-size:10.5px;color:var(--gold-800,#8f6a1c);cursor:pointer;text-decoration:underline dotted;white-space:nowrap}
      .gb-lightbox{position:fixed;inset:0;z-index:100050;background:rgba(5,5,5,.92);display:flex;align-items:center;justify-content:center;padding:20px;flex-direction:column;gap:12px;cursor:zoom-out}
      .gb-lightbox img{max-width:96vw;max-height:84vh;border:1px solid #3a372f;border-radius:4px;box-shadow:0 30px 80px rgba(0,0,0,.8);background:#fff}
      .gb-lightbox .c{color:#e8e2d3;font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;letter-spacing:.14em;text-transform:uppercase}
      @media(max-width:860px){
        .gr-modal-bg.boss{padding:0}
        .gr-modal-bg.boss .gr-modal{grid-template-columns:1fr;grid-template-rows:auto auto 1fr;grid-template-areas:"hd" "kpi" "main";width:100vw;max-height:100vh;height:100vh;border-radius:0;border:0}
        .gb-head{flex-wrap:wrap;gap:8px 10px;padding:10px 12px 12px}
        .gb-title{font-size:21px}.gb-meta{width:100%;order:5;white-space:normal}
        .gb-kpi{margin:0;border-radius:0;padding:8px 12px 0;flex-wrap:wrap;border-top:0}
        .gb-kpi .k{display:none}.gb-kpi .k.total{display:flex;flex-direction:row;align-items:baseline;justify-content:space-between;width:100%;margin:0;padding-bottom:8px}
        .gb-kpi .k.total .kv{font-size:24px}
        .gb-tabs{display:flex;width:100%;margin:0 -12px;width:calc(100% + 24px);background:var(--bg,#f4f1ea);border-top:1px solid #000}
        .gb-tabs button{flex:1;height:40px;border:0;background:transparent;font:inherit;font-size:13px;font-weight:700;color:var(--muted,#6f685c);border-bottom:3px solid transparent;display:inline-flex;align-items:center;justify-content:center;gap:6px}
        .gb-tabs button.active{color:var(--ink,#161513);border-image:var(--gold-line,linear-gradient(90deg,#7a5a12,#f5d76e,#7a5a12)) 1;border-image-width:0 0 3px 0}
        .gb-tabs .boss-chip{display:inline-flex;min-width:18px;height:18px;padding:0 5px;align-items:center;justify-content:center;border-radius:2px;border:1px solid #5a4410;background:var(--gold-face,linear-gradient(180deg,#f3dc95,#b8892e));color:#2e2004;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;font-weight:600}
        .gr-modal-bg.boss .gr-form,.gr-modal-bg.boss .gr-prev{grid-area:main;max-height:none;padding:12px 12px 0}
        .gr-modal-bg.boss .gr-prev{display:none;padding:12px}
        .gr-modal-bg.boss .gr-modal.show-prev .gr-prev{display:block}.gr-modal-bg.boss .gr-modal.show-prev .gr-form{display:none}
        .gr-modal-bg.boss .gr-doc{padding:22px 16px;max-width:none}
        .gr-modal-bg.boss .gr-actions{margin:6px -12px 0;padding:8px 12px 10px}
        .gb-grp{width:100%}.gb-grp .gr-btn{flex:1;justify-content:center;padding:0 4px;font-size:12px}
        .gb-row2{display:flex;width:100%}.gb-row2 #gr-save{flex:1;height:44px;font-size:15px}
        .gb-grp.dark{width:auto;flex:none}.gb-grp.dark .gr-btn{height:44px;min-width:52px;padding:0 10px}.gb-grp.dark .gb-lbl{display:none}
        .gb-more{width:100%;margin-left:0;justify-content:flex-start}
        .gb-sec-sub{display:none}.gb-sec.collapsed .gb-sec-sub{display:block;width:100%;margin-left:36px}
        .gb-sec-h{flex-wrap:wrap}
      }
      /* ═══ gb2 — Efnislisti snyrtur (15.10.2026, Agnar: „mockup af hvernig væri hægt að snyrta þetta").
       * Titilröð með Vista, Samantekt + forskoðun til hægri, Verkupplýsingar efst, kaflar 02–05 í flipum,
       * ein aðgerðaröð neðst. Aðeins .gb2 — NLSH og Heklureitur nota .gr-modal-bg.boss óbreytt.
       * ATH: engin bakstrik í þessum athugasemdum — blokkin er JS-strengur. */
      .gr-modal-bg.boss.gb2 .gr-modal{grid-template-columns:minmax(0,1fr) clamp(380px,32%,500px);grid-template-rows:auto auto auto minmax(0,1fr) auto;grid-template-areas:"hd hd" "tt tt" "form kpi" "form prev" "ft ft";height:94vh;max-height:94vh;border-radius:10px}
      .gr-modal-bg.boss.gb2 .gr-modal.prev-full{grid-template-columns:minmax(460px,44%) 1fr}
      .gb2 .gb-head{gap:12px;padding:10px 14px 13px 20px}
      .gb2 .gb-sep{width:1px;height:22px;background:#3a3732;flex:none}
      .gb2 .gb-crumb{display:flex;align-items:center;gap:8px;min-width:0;font-size:13.5px;color:#c8c1b1;white-space:nowrap}
      .gb2 .gb-crumb i{font-style:normal;color:#b0a898}.gb2 .gb-crumb b{color:#f4f1ea;font-weight:600}
      .gb2 .gb-plate{padding:4px 9px;border-radius:4px;border:1px solid #5a4410;color:#1e1502;font-weight:600;letter-spacing:.1em;background:var(--gold-face,linear-gradient(180deg,#f3dc95 0%,#d9b25a 14%,#b8892e 46%,#8f6a1c 52%,#a87b1f 74%,#cfa54a 92%,#e8cb7a 100%));box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -1px 2px rgba(60,40,0,.4)}
      .gb2 .gb-tt{grid-area:tt;display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;padding:16px 20px;background:linear-gradient(180deg,#faf8f4,#f1ede4);border-bottom:1px solid #d9d3c6}
      .gb2 .gb-h1{margin:0;font-family:var(--font-display,Georgia,serif);font-size:32px;font-weight:800;line-height:1;letter-spacing:-.02em;color:#161513}
      .gb2 .gb-tt .gb-meta{font-size:14px;color:#4a463f;white-space:normal;overflow:visible}.gb2 .gb-tt .gb-meta b{color:#161513}
      .gb2 .gb-sp{flex:1}
      .gb2 .gb-key{height:40px;padding:0 16px;border:1px solid #c9c2b3;border-bottom-color:#a89f8c;border-radius:8px;background:linear-gradient(180deg,#fff,#f1ede4);box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(22,21,19,.18),0 2px 0 rgba(22,21,19,.06);font:inherit;font-size:13.5px;font-weight:600;color:#161513;cursor:pointer;white-space:nowrap}
      .gb2 .gb-key:hover{filter:brightness(1.03)}.gb2 .gb-key[aria-pressed="true"]{background:linear-gradient(180deg,#f1ede4,#e6e1d6)}
      .gr-modal-bg.boss.gb2 #gr-save{height:40px;padding:0 26px;border-radius:8px;font-size:14px}
      .gr-modal-bg.boss.gb2 .gr-form{grid-area:form;max-height:none;min-height:0;overflow-y:auto;padding:16px 18px 20px 20px}
      .gr-modal-bg.boss.gb2 .gr-prev{grid-area:prev;min-height:0;max-height:none;overflow-y:auto;padding:0 20px 18px 0}
      .gb2 .gb-prev-h{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:14px;font-weight:600;color:#161513}
      .gr-modal-bg.boss.gb2 .gr-prev .gr-doc{zoom:.62}
      .gr-modal-bg.boss.gb2 .gr-modal.prev-full .gr-prev .gr-doc{zoom:1}
      .gb2 .gb-sec,.gb2 .gb-tabbox{position:relative;border:1px solid #cfc8b9;border-radius:10px;margin-bottom:16px}
      .gb2 .gb-sec::before,.gb2 .gb-tabbox::before,.gr-modal-bg.boss.gb2 .gb-kpi::before{content:"";position:absolute;left:16px;right:16px;top:0;height:2px;border-radius:0 0 2px 2px;z-index:1;background:var(--gold-line,linear-gradient(90deg,#7a5a12,#f5d76e,#7a5a12))}
      .gb2 .gb-sec-h{padding:12px 14px;border-image:none;border-bottom:1px solid #d9d3c6;border-radius:10px 10px 0 0}
      .gb2 .gb-sec.collapsed .gb-sec-h{border-bottom-color:transparent;border-radius:10px}
      .gb2 .gb-sec-b{padding:14px 16px 16px}
      .gb2 .gb-mbtn{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 10px;margin-left:auto;border:1px solid transparent;border-radius:6px;background:transparent;font:inherit;font-size:12.5px;font-weight:600;color:#4a463f;cursor:pointer;white-space:nowrap}
      .gb2 .gb-mbtn:hover{background:#ece7dc}.gr-modal-bg.boss.gb2 .gb-mbtn.gr-btn-primary{background:#ece7dc;border-color:#d9d3c6;color:#161513;box-shadow:none}
      .gb2 .gb-verk .gb-sec-sum{display:none}
      .gb2 .gb-vrow{display:flex;flex-wrap:wrap;gap:12px 14px}
      .gr-modal-bg.boss.gb2 .gb-vrow>.gr-f{flex:1 1 170px;min-width:0;margin:0}
      .gr-modal-bg.boss.gb2 .gb-vrow>.gr-f.gb-v-wide{flex:2 1 250px}
      .gr-modal-bg.boss.gb2 .gb-vrow .gr-f>label{display:block;margin:0 0 6px}
      .gb2 .gb-lh{letter-spacing:.02em;text-transform:none}
      .gr-modal-bg.boss.gb2 .gb-vrow .gr-f input{width:100%;box-sizing:border-box;height:40px;padding:0 12px;font-size:14px}
      .gb2 .gb-dates2{display:flex;align-items:center;gap:4px;height:40px;box-sizing:border-box;padding:0 4px 0 8px;border:1px solid var(--edge,#c9c2b3);border-radius:4px;background:var(--input-bg,#f6f3ec);box-shadow:var(--well-shadow,inset 0 2px 3px rgba(22,21,19,.12))}
      .gr-modal-bg.boss.gb2 .gb-vrow .gb-dates2 input{flex:1;width:auto;min-width:0;height:36px;padding:0 2px;border:0;background:transparent;box-shadow:none;text-align:center;font-family:var(--font-mono,ui-monospace,monospace);font-weight:600;font-variant-numeric:tabular-nums}
      .gb2 .gb-dash{color:#5f594e}
      .gb2 .gb-dates2 .gr-datepick{display:inline-flex;align-items:center;justify-content:center;width:30px;height:32px;padding:0;border:0;border-radius:6px;background:transparent;color:#5f594e;cursor:pointer;flex:none}
      .gb2 .gb-dates2 .gr-datepick:hover{background:#ece7dc;color:#161513}
      .gb2 .gb-manual{margin-top:14px;padding:14px;border:1px solid #e6e1d6;border-radius:8px;background:#f6f3ec}
      .gr-modal-bg.boss.gb2 .gb-dmode{margin:12px 0 0}
      .gr-modal-bg.boss.gb2 .gb-dmode>label{display:flex;align-items:center;gap:8px;font-family:inherit;font-size:13px;letter-spacing:0;text-transform:none;color:#4a463f;cursor:pointer}
      .gb2 .gb-dmode input[type=checkbox]{width:18px;height:18px;margin:0;accent-color:#8f6a1c}
      .gr-modal-bg.boss.gb2 .gb-dmode input[type=text]{margin-top:8px;height:38px;max-width:320px}
      .gb2 .gb-tabbox{background:var(--card,#fff);box-shadow:var(--panel-shadow,0 1px 2px rgba(22,21,19,.12),0 6px 10px -6px rgba(22,21,19,.2))}
      .gb2 .gb-tabbar{display:flex;flex-wrap:wrap;align-items:center;gap:2px;padding:2px 16px 0 6px;background:linear-gradient(180deg,#fbf9f5,#f1ede4);border-bottom:1px solid #d9d3c6;border-radius:10px 10px 0 0}
      .gb2 .gb-tab{position:relative;display:inline-flex;align-items:center;gap:8px;height:50px;padding:0 14px;border:0;background:transparent;font:inherit;font-size:14px;font-weight:600;color:#4a463f;cursor:pointer;white-space:nowrap}
      .gb2 .gb-tab i{font-style:normal;font-family:var(--font-mono,ui-monospace,monospace);font-size:10.5px;letter-spacing:.06em;color:#7a5a12}
      .gb2 .gb-tab:hover{color:#161513}.gb2 .gb-tab.on{color:#161513}
      .gb2 .gb-tab.on::after{content:"";position:absolute;left:10px;right:10px;bottom:-1px;height:3px;border-radius:2px;background:var(--gold-line,linear-gradient(90deg,#7a5a12,#f5d76e,#7a5a12))}
      .gb2 .gb-tc{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;box-sizing:border-box;border-radius:10px;background:#ece7dc;font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:#4a463f}
      .gb2 .gb-tc:empty{display:none}
      .gb2 .gb-tdot{width:8px;height:8px;border-radius:50%;background:#b5522a;box-shadow:0 0 0 3px rgba(181,82,42,.16)}.gb2 .gb-tdot[hidden]{display:none}
      .gb2 .gb-lock{color:#5f594e}
      .gb2 .gb-tsum{margin-left:auto;padding:8px 0;font-family:var(--font-mono,ui-monospace,monospace);font-size:14px;font-weight:600;color:#161513;font-variant-numeric:tabular-nums}
      .gb2 .gb-tabbox>.gb-sec{margin:0;border:0;border-radius:0 0 10px 10px;box-shadow:none;background:transparent}
      .gb2 .gb-tabbox>.gb-sec::before{display:none}
      .gb2 .gb-tabbox>.gb-sec>.gb-sec-h{display:none}
      .gb2 .gb-tabbox>.gb-sec>.gb-sec-b{display:block;padding:16px}
      .gb2 .gb-tabbox>.gb-sec:not(.gb-act){display:none}
      .gb2 .gb-hstrip{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;margin:0 0 14px;padding:12px 14px;border-radius:10px;border:1px solid #d9d3c6;background:#f6f3ec;color:#4a463f;font-size:13.5px}
      .gb2 .gb-hstrip .gb-hs-i{flex:none;color:#5f594e}
      .gb2 #gr-hstrip-t{flex:1 1 280px;min-width:0;display:flex;flex-direction:column;gap:3px}
      .gb2 #gr-hstrip-t b{font-size:14px;font-weight:600;color:#161513}
      .gb2 .gb-hs-d{font-family:var(--font-mono,ui-monospace,monospace);font-size:12.5px;line-height:1.5;color:#4a463f}
      .gb2 .gb-hstrip.ok{border-color:#c3dccb;background:#eef6f0;color:#1f4f31}.gb2 .gb-hstrip.ok .gb-hs-i{color:#2f7a4a}
      .gb2 .gb-hstrip.warn{border-color:#e8c98f;background:linear-gradient(180deg,#fdf7ea,#fbefd6);color:#161513}.gb2 .gb-hstrip.warn .gb-hs-i{color:#b5522a}
      .gr-modal-bg.boss.gb2 .gb-hstrip #gr-fill-hours{margin-left:auto;height:40px;padding:0 16px;border:1px solid #c9c2b3;border-bottom-color:#a89f8c;border-radius:8px;background:linear-gradient(180deg,#fff,#f1ede4);color:#161513;font-size:13px;font-weight:700;text-shadow:none;box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(22,21,19,.18)}
      .gb2 .gb-hhead{padding:0 0 6px}
      .gb2 .gb-hrow{grid-template-columns:110px minmax(0,1fr) minmax(0,1fr) 130px;gap:12px;padding:8px 0;border-bottom:1px solid #efebe3}
      .gr-modal-bg.boss.gb2 .gb-hrow input{height:40px}
      .gb2 .gb-hrow .gb-unit{height:40px}
      .gb2 .gb-hrow b{font-size:14px}
      .gb2 .gb-hsum{font-size:15px}
      .gb2 .gb-akstur{margin-top:0;border-top:0;padding-top:8px}
      .gb2 .gb-yf{margin:12px 0 0;padding:10px 12px;border-radius:8px}
      .gr-modal-bg.boss.gb2 .gr-tbk{margin-top:16px;background:#fff;border:1px solid #e6e1d6;border-radius:10px;box-shadow:none}
      .gr-modal-bg.boss.gb2 .gr-tbk-head{padding:10px 12px;font-size:14.5px;color:#161513;border-bottom:1px solid #e6e1d6}
      .gb2 .gr-tbk-sum{margin-left:6px;font-family:var(--font-mono,ui-monospace,monospace);font-size:12px;font-weight:500;color:#5f594e}
      .gb2 .gr-tbk-tools{gap:6px}
      .gb2 .gr-tbk-ic{width:36px;height:36px;border-radius:8px;border:1px solid #c9c2b3;border-bottom-color:#a89f8c;background:linear-gradient(180deg,#fff,#f1ede4);font-size:15px;box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(22,21,19,.14)}
      .gb2 #gr-tbk-expand{display:none}
      .gr-modal-bg.boss.gb2 .gr-tbk-body{margin:0;padding:0;max-height:min(48vh,500px);overflow:auto}
      .gb2 .gr-tbk-tbl{width:100%;max-width:none}
      .gb2 .gr-tbk-r{grid-template-columns:118px minmax(110px,1fr) 70px 70px 76px 34px;gap:8px;padding:5px 12px;border-bottom:1px solid #efebe3}
      .gb2 .gr-tbk-r.on{grid-template-columns:118px minmax(100px,1fr) 66px 66px 70px 64px 64px 34px}
      .gb2 .gr-tbk-r.head{position:sticky;top:0;z-index:1;padding:9px 12px;background:#f6f3ec;border-bottom:1px solid #e6e1d6;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.12em;color:#5f594e}
      .gr-modal-bg.boss.gb2 .gr-tbk-r input{height:34px;padding:0 8px;font-size:13px;border-radius:6px}
      .gb2 .gr-tbk-r input[data-tf="date"],.gb2 .gr-tbk-r input[data-tf="time_in"],.gb2 .gr-tbk-r input[data-tf="time_out"],.gb2 .gr-tbk-r input.num{font-family:var(--font-mono,ui-monospace,monospace);font-variant-numeric:tabular-nums}
      .gb2 .gr-tbk-r .dv,.gb2 .gr-tbk-r .yf{font-family:var(--font-mono,ui-monospace,monospace);font-size:13px}
      .gb2 .gr-tbk-r .yf{color:#8a4a1c;font-weight:600}
      .gb2 .gr-tbk-del{width:34px;height:34px;font-size:14px;color:#5f594e}
      .gb2 .gr-tbk-foot{margin:0;padding:10px 12px;border-top:1px solid #e6e1d6;background:#faf8f4;border-radius:0 0 10px 10px}
      .gb2 .gr-tbk-foot label,.gb2 #gr-tbk-thr{display:none}
      .gb2 .gr-tbk-foot .tot{font-family:var(--font-mono,ui-monospace,monospace);font-size:12.5px}
      .gr-modal-bg.boss.gb2 .gb-kpi{grid-area:kpi;position:relative;margin:16px 20px 14px 0;padding:0;display:flex;flex-direction:column;align-items:stretch;gap:0;background:var(--card,#fff);color:#161513;border:1px solid #cfc8b9;border-image:none;border-radius:10px;box-shadow:var(--panel-shadow,0 1px 2px rgba(22,21,19,.12),0 6px 10px -6px rgba(22,21,19,.2));overflow:hidden}
      .gb2 .gb-kh{display:flex;align-items:center;gap:10px;padding:12px 16px;background:linear-gradient(180deg,#fbf9f5,#f1ede4);border-bottom:1px solid #d9d3c6;font-family:var(--font-display,Georgia,serif);font-size:17px;font-weight:700}
      .gb2 .gb-kh span+span{margin-left:auto;font-family:var(--font-mono,ui-monospace,monospace);font-size:12px;font-weight:500;color:#5f594e}
      .gr-modal-bg.boss.gb2 .gb-kpi .k{flex-direction:row;align-items:baseline;justify-content:space-between;gap:10px;margin:0;padding:6px 16px;border:0;box-shadow:none}
      .gb2 .gb-kh+.k{padding-top:12px}
      /* 16.10.2026 (Verkefnaspjald Agnars): efnishlutfall í samantekt, Redder-línur + viðvörun í Efni, Hreyfingar-takki */
      .gb2 .gb-saga-h,.gb2 .gb-saga-r{display:grid;grid-template-columns:minmax(150px,1.4fr) .7fr .9fr .55fr 1.15fr 1.35fr 212px;gap:4px 12px;align-items:center;padding:8px 10px;border-top:1px solid #e6e1d6}
      .gb2 .gb-saga-h{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:#5f594e;border-top:0;padding-top:0}
      .gb2 .gb-saga-r.hasd{cursor:pointer}.gb2 .gb-saga-r.hasd:hover{background:#f6f3ec}
      .gb2 .gb-saga-r .c{font-size:12.5px;min-width:0;color:#161513}.gb2 .gb-saga-r .c small{display:block;font-family:var(--font-mono,ui-monospace,monospace);font-size:10.5px;color:#5f594e;font-weight:400}
      .gb2 .gb-saga-r .c .l{display:none}
      .gb2 .gb-saga-r .c.k,.gb2 .gb-saga-r .c.e,.gb2 .gb-saga-r .c.p,.gb2 .gb-saga-r .c.a{font-family:var(--font-mono,ui-monospace,monospace);font-variant-numeric:tabular-nums;white-space:nowrap}
      .gb2 .gb-saga-r .c.s{font-family:var(--font-mono,ui-monospace,monospace);font-size:11.5px;font-weight:600}
      .gb2 .gb-saga-r .c.s.ok{color:#2f7a4a}.gb2 .gb-saga-r .c.s.warn{color:#7a5a12}.gb2 .gb-saga-r .c.s.bad{color:#b5522a}.gb2 .gb-saga-r .c.s.drog{color:#5f594e}
      .gb2 .gb-saga-r .c.t{display:flex;gap:6px;white-space:nowrap;justify-content:flex-end}
      .gb2 .gb-saga-btn{height:28px;padding:0 9px;border:1px solid var(--edge,#c9c2b3);border-bottom-color:#a89f8c;border-radius:4px;background:linear-gradient(180deg,#fff,#efeae0);font:inherit;font-size:11.5px;font-weight:600;color:#161513;cursor:pointer}
      .gb2 .gb-saga-btn:disabled{opacity:.45;cursor:default}
      .gb2 .gb-saga-f{display:flex;justify-content:space-between;gap:10px 18px;flex-wrap:wrap;padding:10px;border-top:2px solid #cfc8b9;font-family:var(--font-mono,ui-monospace,monospace);font-size:12px;color:#161513}.gb2 .gb-saga-f .bad{color:#b5522a}
      .gb2 .gb-saga-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 10px 0;font-size:11px;color:#5f594e}
      .gb2 .gb-saga-bidur{padding:14px 10px;font-size:12.5px;color:#5f594e}
      .gb2 .gb-link{font:inherit;font-size:12.5px;font-weight:600;color:#161513;background:none;border:0;border-bottom:1px dotted #8f8776;padding:0 1px;cursor:pointer}.gb2 .gb-link:hover{color:#7a5a12}.gb2 .gb-link:disabled{opacity:.5;cursor:default}
      @media (max-width:860px){
        .gb2 .gb-saga-h{display:none}
        .gb2 .gb-saga-r{grid-template-columns:1fr 1fr 1fr;grid-template-areas:"m m s" "k e p" "a a t";padding:10px 8px}
        .gb2 .gb-saga-r .c.m{grid-area:m}.gb2 .gb-saga-r .c.k{grid-area:k}.gb2 .gb-saga-r .c.e{grid-area:e}.gb2 .gb-saga-r .c.p{grid-area:p}.gb2 .gb-saga-r .c.a{grid-area:a}.gb2 .gb-saga-r .c.s{grid-area:s;text-align:right}.gb2 .gb-saga-r .c.t{grid-area:t;justify-content:flex-end}
        .gb2 .gb-saga-r .c .l{display:block;font-family:var(--font-mono,ui-monospace,monospace);font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:#5f594e}
      }
      .gb2 .gb-tt .gb-meta .gb-custlink{font:inherit;font-size:inherit;color:#161513;font-weight:600;background:none;border:0;border-bottom:1px dotted #8f8776;padding:0 1px;cursor:pointer}
      .gb2 .gb-tt .gb-meta .gb-custlink:hover{color:#7a5a12;border-bottom-color:#7a5a12}
      .gr-modal-bg.boss.gb2 .gb-kpi .kv small.gb-pct{font-size:11px;font-weight:400;color:#b0a898;margin-left:7px;font-family:var(--font-mono,ui-monospace,monospace)}
      .gb2 .gb-redder-lines{grid-column:1/-1;display:flex;flex-direction:column;gap:3px;margin-top:4px;border-top:1px solid #c9d4e6;padding-top:7px}
      .gb2 .gb-redder-lines .rl{display:grid;grid-template-columns:1fr auto auto auto 28px;gap:4px 12px;align-items:center;font-size:12px;line-height:1.3}
      .gb2 .gb-redder-lines .rl .n small{color:#5f594e;font-size:11px}
      .gb2 .gb-redder-lines .rl .q,.gb2 .gb-redder-lines .rl .u,.gb2 .gb-redder-lines .rl .a{font-family:var(--font-mono,ui-monospace,monospace);font-variant-numeric:tabular-nums;white-space:nowrap}
      .gb2 .gb-redder-lines .rl .u{color:#5f594e}
      .gb2 .gb-redder-lines .rl.miss .n{color:#8a3b12;font-weight:600}
      .gb2 .gb-redder-lines .rl .ok{color:#2e7d32;text-align:center}
      .gb2 .gb-redder-lines .rl.dim{color:#5f594e;grid-template-columns:1fr}
      .gb2 .gb-redder-add{height:24px;width:28px;padding:0;border:1px solid #a89f8c;border-radius:4px;background:#fff;cursor:pointer;font-size:12px;line-height:1}
      .gb2 .gb-redder-add:hover{background:#f6f0e4}
      .gb2 .gb-redder-warn{grid-column:1/-1;margin-top:6px;padding:8px 10px;border-radius:4px;background:#fff3e6;border:1px solid #e3b98a;color:#7a3e0e;font-size:12px;display:flex;flex-direction:column;gap:5px}
      .gb2 .gb-redder-warn[hidden]{display:none}
      .gb2 .gb-redder-add-all{align-self:flex-start;height:28px;padding:0 10px;border:1px solid #c7893f;border-radius:4px;background:linear-gradient(180deg,#fff7ec,#f6e4c8);cursor:pointer;font-size:12px;font-weight:600;color:#5a2d05}
      .gr-modal-bg.boss.gb2 .gb-redder.warn{border-color:#e3b98a}
      @media (max-width:860px){ .gb2 .gb-redder-lines .rl{grid-template-columns:1fr auto 28px} .gb2 .gb-redder-lines .rl .u,.gb2 .gb-redder-lines .rl .q{display:none} }
      .gr-modal-bg.boss.gb2 .gb-kpi .kl{font-family:inherit;font-size:14px;letter-spacing:0;text-transform:none;color:#4a463f}
      .gr-modal-bg.boss.gb2 .gb-kpi .kv{font-size:14px;color:#161513}
      .gr-modal-bg.boss.gb2 .gb-kpi .k.net{margin-top:6px;padding-top:12px;border-top:1px solid #e6e1d6}
      .gr-modal-bg.boss.gb2 .gb-kpi .k.total{margin:12px 0 0;padding:16px;align-items:center;flex-wrap:wrap;border-top:2px solid transparent;border-image:var(--gold-line,linear-gradient(90deg,#7a5a12,#f5d76e,#7a5a12)) 1;border-image-width:2px 0 0 0;background:linear-gradient(160deg,#26241f 0%,#151412 40%,#0c0c0b 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
      .gr-modal-bg.boss.gb2 .gb-kpi .k.total .kl{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#c8c1b1}
      .gr-modal-bg.boss.gb2 .gb-kpi .k.total .kv{font-size:30px;background:linear-gradient(180deg,#fff3b0 0%,#f5d76e 38%,#e2c064 62%,#c9a54a 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 1px 0 rgba(0,0,0,.8))}
      .gr-modal-bg.boss.gb2 .gr-actions{grid-area:ft;position:static;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:0;padding:12px 20px;background:linear-gradient(180deg,#faf8f4,#f1ede4);border-top:1px solid #d9d3c6}
      .gb2 .gb-fl,.gb2 .gb-fr{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
      .gb2 .gb-fr{margin-left:auto}
      .gr-modal-bg.boss.gb2 .gr-actions .gr-btn{display:inline-flex;align-items:center;gap:7px;height:40px;padding:0 14px;border-radius:8px;font-size:13px}
      .gr-modal-bg.boss.gb2 .gr-actions .gr-btn.gb-obs{border:1px solid #0a0a09;background:linear-gradient(180deg,#3a3732 0%,#23211e 50%,#161513 51%,#1d1b18 100%);color:#f4f1ea;box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 -1px 0 rgba(0,0,0,.6),0 3px 6px rgba(22,21,19,.35)}
      .gb2 #gr-save-st{font-size:12px;color:#5f594e}
      @media(min-width:861px){.gb2 .gb-verk .gb-sec-sub{display:none}.gb2 .gb-verk .gb-caret{display:none}.gb2 .gb-verk .gb-sec-h{cursor:default}}
      @media(max-width:860px){
        .gr-modal-bg.boss.gb2 .gr-modal{grid-template-columns:1fr;grid-template-rows:auto auto auto minmax(0,1fr) auto;grid-template-areas:"hd" "tt" "kpi" "main" "ft";height:100vh;max-height:100vh;border-radius:0}
        .gr-modal-bg.boss.gb2 .gr-form,.gr-modal-bg.boss.gb2 .gr-prev{grid-area:main;padding:12px}
        .gr-modal-bg.boss.gb2 .gr-prev .gr-doc{zoom:1}
        .gb2 .gb-crumb,.gb2 .gb-sep,.gb2 #gb-prevfull,.gb2 .gb-prev-h,.gb2 .gb-kh{display:none}
        .gb2 .gb-tt{padding:10px 12px;gap:6px 10px}.gb2 .gb-h1{font-size:24px}.gb2 .gb-tt .gb-meta{order:3;width:100%;font-size:12.5px}
        .gr-modal-bg.boss.gb2 .gb-kpi{margin:0;border:0;border-bottom:1px solid #000;border-radius:0}
        .gr-modal-bg.boss.gb2 .gb-kpi .k{display:none}.gr-modal-bg.boss.gb2 .gb-kpi .k.total{display:flex;margin:0;padding:10px 12px}
        .gr-modal-bg.boss.gb2 .gb-kpi .k.total .kv{font-size:24px}
        .gb2 .gb-tabs{margin:0;width:100%}
        .gb2 .gb-tabbar{padding:0 6px}.gb2 .gb-tab{height:44px;padding:0 10px;font-size:13px}.gb2 .gb-tab i,.gb2 .gb-tsum{display:none}
        .gb2 .gb-hrow{grid-template-columns:78px 1fr 1fr 80px;gap:6px}
        .gr-modal-bg.boss.gb2 .gr-actions{flex-wrap:nowrap;overflow-x:auto;padding:8px 12px}.gb2 .gb-fl,.gb2 .gb-fr{flex-wrap:nowrap;flex:none}.gb2 .gb-fr{margin-left:0}
        .gb2 .gb-head{flex-wrap:nowrap;gap:8px;padding:8px 10px 11px}.gb2 .gb-title{font-size:19px}.gb2 .gb-status{padding:3px 8px;font-size:10px}
        .gb2 .gb-tabbar{flex-wrap:nowrap;overflow-x:auto}.gb2 .gb-tab{flex:none}
        .gb2 #gr-hstrip-t{flex:1 1 200px}
      }
    </style>
  `;

  const $host = document.getElementById('gr-host');
  const $meta = document.getElementById('gr-meta');

  let WS=[], PG={}, DRAFTS={}, REDDER={}, NLSH_MONTHLY={};
  // Verðskrá-sókn mistókst (net/500) → sjálfgefnir taxtar hefðu skekkt áætlanir.
  // ATH: aðgreint frá „engin verðskrá skráð" (tómt rows með 200) — banner + faldar
  // áætlanir birtast AÐEINS þegar sóknin sjálf klikkaði.
  let pgFailed = false;
  const grMoneyWarn = (msg) => `<div class="money-warn" style="display:flex;align-items:center;gap:9px;font-size:12.5px;color:var(--warn);margin:0 0 14px;padding:11px 15px;background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:12px;line-height:1.5"><span style="font-size:16px;flex-shrink:0">⚠</span><span>${escapeHtml(msg)}</span></div>`;

  document.getElementById('gr-prev').onclick = () => shiftMonth(-1);
  document.getElementById('gr-next').onclick = () => shiftMonth(1);
  document.getElementById('gr-refresh').onclick = () => load(true);
  // Sýn-toggle (spjöld/listi) — vistast í state.ui (samstillist milli tækja).
  document.querySelectorAll('#gr-viewtog .gr-vt').forEach(b => {
    b.classList.toggle('on', b.dataset.grView === (state.ui.gr_view || 'card'));
    b.onclick = () => {
      state.ui.gr_view = b.dataset.grView;
      try { save(); } catch {}
      document.querySelectorAll('#gr-viewtog .gr-vt').forEach(x => x.classList.toggle('on', x.dataset.grView === state.ui.gr_view));
      renderList();
    };
  });
  document.getElementById('gr-logo-file').onchange = (e) => {
    const f = e.target.files && e.target.files[0]; if(!f) return;
    const r = new FileReader();
    r.onload = async () => {
      let stadbundid = false;
      try { localStorage.setItem(LOGO_KEY, r.result); stadbundid = true; } catch {}
      // 17.12.2026 (verk 840ed3ce): logoið fylgir reikningunum í ÖLL tæki — líka á þjóninn (var „vistað í þessum vafra").
      // Óháð rýni 17.12.2026: setjaNanar merkir logoið óvistað þar til þjónninn tók við (hladaTilLs yfirskrifar það þá ekki við næstu hleðslu) og segir af hverju það mistókst.
      const sv = window.BhVistun ? await BhVistun.sameiginlegt.setjaNanar('logo_reiknings', r.result, !stadbundid) : { ok:false, astaeda:'net' };
      if(sv.ok) alert('Logo vistað — sést á reikningum í öllum tækjum.');
      else if(stadbundid) alert('Logo vistað í þessum vafra en komst EKKI á þjóninn'+({ stort:' (myndin er of stór — notaðu minni mynd, hám. ~450 KB)', innskraning:' (þú ert ekki innskráð(ur))', eldra:' (nýrra logo er til í öðru tæki)', hafnad:' (þjónninn hafnaði myndinni — notaðu PNG, JPEG, WebP eða GIF)' }[sv.astaeda]||'')+' — hin tækin sjá það ekki enn.');
      else alert('Of stór mynd fyrir vistun.');
    };
    r.readAsDataURL(f);
  };

  function shiftMonth(d){
    const [y,m] = state.ui.gr_month.split('-').map(Number);
    const nd = new Date(y, m-1+d, 1);
    state.ui.gr_month = `${nd.getFullYear()}-${String(nd.getMonth()+1).padStart(2,'0')}`;
    document.getElementById('gr-month-lbl').textContent = monthLabel(state.ui.gr_month);
    if(typeof save==='function') try{ save(); }catch{}
    renderList();
  }

  // Vistuð PDF-skjöl (Efnislisti + Tímaskýrsla) — generated PDFs stored in Drive.
  async function loadPdfList(){
    const box = document.getElementById('gr-pdflist'); if(!box) return;
    box.innerHTML = `<div class="gr-section-h">📄 Vistuð PDF-skjöl <span class="gr-count">sæki…</span></div>`;
    let rows = [];
    try{
      const r = await fetch('/api/efnislisti-docs');
      const j = r.ok ? await r.json() : { rows: [] };
      // 'vidhengi'/'efnislisti' = aðsend skjöl sem hengd eru á mánuðinn (t.d. Landsspítala-uppgjörið
      // sem er reikningurinn fyrir verkið) — þau vantaði í listann og sáust hvergi (lagað 03.09.2026).
      rows = (j.rows||[]).filter(d => ['efnislisti_pdf','efnislisti_timabok_pdf','timabok_pdf','innra','vidhengi','efnislisti'].includes(d.doc_type));
      // 🔒 innra viðhengi: sýnt hér (opna/sækja/eyða) en merkt — fer aldrei út.
      rows.forEach(d => {
        if(d.doc_type==='innra' && !/^🔒/.test(d.title||'')) d.title = '🔒 Innra (sendist ekki) · ' + (d.title||'');
        // Viðhengi og aðsend uppgjörsskjöl fara MEÐ skýrslu/kröfu — merkt svo það sjáist í listanum.
        else if((d.doc_type==='vidhengi' || d.doc_type==='efnislisti') && !/^📎/.test(d.title||'')) d.title = '📎 Viðhengi (fer með) · ' + (d.title||'');
      });
    }catch(e){ box.innerHTML = `<div class="gr-section-h">📄 Vistuð PDF-skjöl</div><div class="gr-loading">Villa: ${escapeHtml(e.message||String(e))}</div>`; return; }
    rows.sort((a,b)=> String(b.added_at||'').localeCompare(String(a.added_at||'')));
    // ⭐ Aðalskjal mánaðarins — skjalið sem birtist í Kröfuyfirliti (📄) og fer fremst
    // í „Senda í bókun". Ein merking per (verkstaður, mánuður); bakendinn hreinsar hinar.
    // 🔒 innra sendist aldrei og getur því ekki verið aðalskjal.
    const starBtn = d => d.doc_type === 'innra' ? '' :
      '<button class="tv-btn grp-star" data-fid="' + escapeHtml(d.drive_file_id) + '"'
      + ' data-ws="' + escapeHtml(d.worksite_name||'') + '" data-wm="' + escapeHtml(d.work_month||'') + '"'
      + ' data-on="' + (d.is_primary ? '1' : '') + '"'
      + ' title="' + (d.is_primary ? 'Aðalskjal mánaðarins — smelltu til að taka merkinguna af'
                                   : 'Merkja sem aðalskjal mánaðarins — það birtist í Kröfuyfirliti og fer fremst í bókun') + '"'
      + (d.is_primary ? ' style="color:var(--gold-deep);border-color:var(--gold)"' : '')
      + '>' + (d.is_primary ? '⭐' : '☆') + '</button> ';
    const dt = s => { if(!s) return '—'; const d=new Date(s); return isNaN(d)?String(s).slice(0,10):(String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear()); };
    const head = `<div class="gr-section-h">📄 Vistuð PDF-skjöl <span class="gr-count">${rows.length} skjöl · Efnislisti + Tímaskýrsla, geymd á Supabase (engin innskráning)</span></div>`;
    if(!rows.length){ box.innerHTML = head + `<div class="gr-loading" style="padding:14px">Engin vistuð PDF enn. Búðu til PDF með „📄 Vista PDF" í Efnislista eða Tímaskýrslu.</div>`; return; }
    box.innerHTML = head + `<table class="grp-tbl"><thead><tr>
        <th>Skjal</th><th>Verkstaður</th><th>Mánuður</th><th>Gert</th><th></th></tr></thead><tbody>
      ${rows.map(d=>{ const tb=d.doc_type==='timabok_pdf'; const att=(d.doc_type==='vidhengi'||d.doc_type==='efnislisti'); const url=bhDocUrl(d); const view=url; const dl=d.public_url?(d.public_url+(d.public_url.includes('?')?'&':'?')+'download='+encodeURIComponent(String(d.title||'skjal').replace(/\.pdf$/i,'')+'.pdf')):(d.drive_file_id&&!String(d.drive_file_id).startsWith('sb:')?`https://drive.google.com/uc?export=download&id=${d.drive_file_id}`:url); return `<tr data-fid="${escapeHtml(d.drive_file_id)}">
        <td><span class="grp-badge ${tb?'tb':'ef'}">${tb?'Tímaskýrsla':att?'Viðhengi':d.doc_type==='efnislisti_timabok_pdf'?'Efnisl. + Tímask.':'Efnislisti'}</span> ${d.is_primary?'<span title="Aðalskjal mánaðarins — birtist í Kröfuyfirliti og fer fremst í bókun" style="color:var(--gold-deep)">⭐</span> ':''}${escapeHtml(d.title||'')}</td>
        <td>${escapeHtml(d.worksite_name||'—')}</td>
        <td>${escapeHtml(d.work_month?monthLabel(d.work_month):'—')}</td>
        <td style="white-space:nowrap;color:var(--muted)">${dt(d.added_at)}</td>
        <td style="white-space:nowrap"><a class="tv-btn" href="${view}" target="_blank" rel="noopener">🔗 Opna</a> <a class="tv-btn" href="${dl}" target="_blank" rel="noopener"${d.public_url?' download':''}>⤓ Sækja</a> ${starBtn(d)}<button class="tv-btn grp-del" data-fid="${escapeHtml(d.drive_file_id)}" data-title="${escapeHtml(d.title||'')}" title="Eyða PDF (endurheimtanlegt)" style="color:var(--red-line);border-color:var(--red-line)">🗑</button></td>
      </tr>`; }).join('')}</tbody></table>`;
    // ☆/⭐ smellur → /api/efnislisti-docs set_primary. Tómt drive_file_id tekur
    // merkinguna af öllum skjölum mánaðarins (bakendinn hreinsar fyrst, setur svo).
    box.querySelectorAll('.grp-star').forEach(b=>b.addEventListener('click', async ()=>{
      const fid=b.dataset.fid, ws=b.dataset.ws, wm=b.dataset.wm;
      if(!fid||!ws||!wm){ alert('Þetta skjal vantar verkstað/mánuð — get ekki merkt það.'); return; }
      const af = b.dataset.on === '1';
      const fyrra = b.textContent; b.disabled=true; b.textContent='…';
      try{
        const r=await fetch('/api/efnislisti-docs',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action:'set_primary', worksite_name:ws, work_month:wm, drive_file_id: af ? '' : fid})});
        const j=await r.json().catch(()=>({}));
        if(!r.ok||j.error) throw new Error(j.error||('HTTP '+r.status));
        await loadPdfList();
      }catch(e){ alert('Tókst ekki að merkja aðalskjal: '+((e&&e.message)||e)); b.disabled=false; b.textContent=fyrra; }
    }));
    box.querySelectorAll('.grp-del').forEach(b=>b.addEventListener('click', async ()=>{
      const fid=b.dataset.fid; if(!fid) return;
      if(!confirm('Eyða þessu PDF?\n„'+(b.dataset.title||fid)+'"\n\nSkjalið hverfur af listanum (Drive-skjöl fara í ruslið, endurheimtanleg í 30 daga).')) return;
      b.disabled=true; b.textContent='…';
      try{
        const r=await fetch('/api/efnislisti-docs',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({drive_file_id:fid})});
        const j=await r.json().catch(()=>({}));
        if(!r.ok||j.error) throw new Error(j.error||('HTTP '+r.status));
        const tr=b.closest('tr'); if(tr) tr.remove();
      }catch(e){ alert('Tókst ekki að eyða: '+(e.message||e)); b.disabled=false; b.textContent='🗑'; }
    }));
  }
  window.__grReloadPdfList = loadPdfList;
  loadPdfList();

  function rateFor(name){
    const pg = PG[name] || {};
    const taxti = BhTaxtar.fyrir(pg, Object.values(DRAFTS).filter(d => d.worksite_name === name),
      Object.entries((WS.find(w => w.project === name) || {}).monthly || {}).filter(e => e[1] > 0).map(e => e[0]));   // Verðskrá → síðustu drög → sjálfgefið (js/taxtar.js)
    return {
      dv: taxti.dv,
      ev: taxti.ev,
      km: Number(pg.akstur_km_rate)||GR_KM,
      ferd: Number(pg.akstur_ferd_rate)||GR_FERD,
      sma: (pg.smahlutagjald_per_h == null ? GR_SMA : Number(pg.smahlutagjald_per_h)), // explicit 0 = ekkert smáhlutagjald (t.d. Fjallaböðin)
      vsk: Number(pg.vsk_pct)||24,
      stadf: pg.stadfesting_default !== false,
      customer: pg.customer_name || '',
      evOk: pg.eftirvinna_leyfid !== false,
      evThreshold: pg.eftirvinna_threshold_per_day != null ? Number(pg.eftirvinna_threshold_per_day) : 8,
      lunch: Number(pg.lunch_fradrattur_h || 0),
      vf: !!pg.verkfaeragjald,
    };
  }
  const monthHours = (w) => (w.monthly||{})[state.ui.gr_month] || 0;
  const draftFor = (name) => DRAFTS[`${name}|${state.ui.gr_month}`];

  async function load(force){
    // Instant launch: paint from the saved snapshot first (stale-while-revalidate)
    // so opening never blocks on the heavy /api/worksites fetch. „Sækja" (force)
    // skips the snapshot; the background fetch refreshes + re-saves it.
    let painted = false;
    if(!force){
      try{
        const snap = JSON.parse(localStorage.getItem('gr_snapshot_v1')||'null');
        if(snap && Array.isArray(snap.WS) && snap.WS.length){
          WS=snap.WS; PG=snap.PG||{}; DRAFTS=snap.DRAFTS||{}; REDDER=snap.REDDER||{}; NLSH_MONTHLY=snap.NLSH_MONTHLY||{};
          renderList(); painted = true; $meta.textContent = 'úr skyndiminni · uppfæri…';
        }
      }catch(_){}
    }
    if(!painted) $meta.textContent = 'Sækir…';
    try{
      const [wsR, pgR, drR, rdR, nlR, fdR, krR] = await Promise.all([
        cachedFetch('/api/worksites?year=combined', {force:!!force}),
        cachedFetch('/api/pricing-guide', {force:!!force}).catch(()=>null),
        cachedFetch('/api/invoice-drafts', {force:true}).catch(()=>null),
        cachedFetch('/api/redder-invoices', {force:!!force}).catch(()=>null),
        cachedFetch('/api/nlsh-dashboard', {force:!!force}).catch(()=>null),
        cachedFetch('/api/field-app?op=entries&days=400&shares=0', {force:true}).catch(()=>null),
        cachedFetch('/api/ajour-kragar', {force:!!force}).catch(()=>null),
      ]);
      const ws = wsR ? await wsR.json() : {worksites:[]};
      // Fail (net-villa → pgR null, eða HTTP-villa → !pgR.ok) er AÐGREINT frá
      // löglega tómri verðskrá (pgR.ok en rows:[]). Aðeins raunveruleg klikkun
      // kveikir bannerinn + felur áætlanirnar.
      pgFailed = !pgR || !pgR.ok;
      const pg = pgFailed ? {rows:[]} : await pgR.json();
      const dr = drR && drR.ok ? await drR.json() : {rows:[]};
      const rd = rdR && rdR.ok ? await rdR.json() : {rows:[]};
      // NLSH (Landsspítalinn) Ajour-based revenue per month → fold into estimate
      NLSH_MONTHLY = {};
      try { const nl = nlR && nlR.ok ? await nlR.json() : null;
        for(const m of ((nl&&nl.byMonth)||[])) NLSH_MONTHLY[m.month] = Number(m.revenue_m_vsk)||0;
      } catch(_){}
      WS = ws.worksites || [];
      PG = {}; for(const r of (pg.rows||[])) PG[r.worksite_name] = r;
      DRAFTS = {}; for(const d of (dr.rows||[])) DRAFTS[`${d.worksite_name}|${d.work_month}`] = d;
      REDDER = {};
      for(const r of (rd.rows||[])){
        const mo = (r.month_override || r.dagsetning || '').slice(0,7);   // faerdur a annan manud i Efniskostnadi
        const base = r.worksite_match;
        const lines = r.redder_line_items||[];
        // Lína má bera eigin verkstað (worksite_override, Efniskostnaðar-ritillinn
        // 03.09.2026) — þá fer hún þangað og safnreikningur skiptist á verkin.
        const hasOv = lines.some(l => String(l.worksite_override||'').trim());
        const bucket = ws => { const k = `${ws}|${mo}`; return (REDDER[k] = REDDER[k] || {an_vsk:0, lines:[]}); };
        if(base && !hasOv) bucket(base).an_vsk += Number(r.effective_an_vsk ?? r.an_vsk)||0;
        let linesAn = 0;
        for(const li of lines){
          const amt = Number(li.upphaed)||0; linesAn += amt;
          if(li.excluded) continue; // hakað „Ekki á tengingu" í Efniskostnaði
          const ws2 = String(li.worksite_override||'').trim() || base; if(!ws2) continue;
          const qty = Number(li.magn)||0;
          // Real buy-in unit cost = line total / qty (upphaed is AFTER afsláttur);
          // fall back to ein_verd if qty/total missing.
          const cost = qty>0 && li.upphaed!=null ? Math.round(amt/qty) : (Number(li.ein_verd)||0);
          const b = bucket(ws2);
          b.lines.push({ label: li.item_name||'Efni', cost, qty });
          if(hasOv) b.an_vsk += amt;
        }
        if(base && hasOv){ const rest = (Number(r.an_vsk)||0) - linesAn; if(rest > 0.5) bucket(base).an_vsk += rest; }
      }
      // Frá verkstað (Brunaþéttingar-appið): efni af lager + punktar per verkstað|mánuður → window.__FIELD
      try{ const fd = fdR && fdR.ok ? await fdR.json() : {rows:[]}; const F = {}; for(const e of (fd.rows||[])){ if(!e.worksite_name || !e.work_month) continue; const k = e.worksite_name+'|'+e.work_month; (F[k] = F[k] || {efni:[], punktar:[], kostn:[]}); if(e.kind==='efni') F[k].efni.push(e); else if(e.kind==='punktur') F[k].punktar.push(e); else if(e.kind==='kostnadur') F[k].kostn.push(e); } window.__FIELD = F; }catch(_){ window.__FIELD = window.__FIELD || {}; }
      // 🔥 Kragar í Ajour (04.12.2026): kragar eru rukkaðir aukalega sem efni — Efnislistinn varar við ef þeir gleymast
      try{ const kr = krR && krR.ok ? await krR.json() : null; if(kr && kr.kragar) window.__KRAGAR = kr.kragar; }catch(_){}
      // Persist a snapshot so the next open paints instantly (stale-while-revalidate).
      try{ localStorage.setItem('gr_snapshot_v1', JSON.stringify({WS,PG,DRAFTS,REDDER,NLSH_MONTHLY,ts:Date.now()})); }catch(_){}
      renderList();
      // Re-open editor directly when arriving from the "Tilbúnir reikningar" page.
      if(window.__grPendingOpen){ const pe = window.__grPendingOpen, pm = window.__grPendingMonth || undefined; window.__grPendingOpen = null; window.__grPendingMonth = null; try{ if(isHeklu(pe) || isNlsh(pe)) openGata(pe, pm); else openEditor(pe); }catch(_e){} }
      document.getElementById('gr-deep-wait')?.remove();
    }catch(e){
      document.getElementById('gr-deep-wait')?.remove();
      if(!painted){
        $host.innerHTML = `<div class="gr-loading">Villa: ${escapeHtml(e.message||String(e))}</div>`;
        $meta.textContent = 'Villa';
      } else {
        $meta.textContent = 'Sýni skyndiminni — ekki tókst að uppfæra';
      }
    }
  }

  function renderList(){
    const month = state.ui.gr_month;
    const sites = WS.filter(w => !NON_BILLABLE.test(w.project));
    const tim = sites.filter(w => !isGata(w.project) && (monthHours(w) > 0 || draftFor(w.project)));
    // Handvirkt stofnuð verk (Kröfu yfirlit → „➕ Stofna nýtt verk") eiga engan
    // Tímaveru-verkstað og sæjust því hvergi hér. Drög mánaðarins sem eiga ekki
    // WS-röð fá spjald samt, með 0 klst.
    { const haf = new Set(tim.map(w=>w.project));
      Object.values(DRAFTS).forEach(d=>{
        if(!d || !d.worksite_name || d.work_month !== month) return;
        if(haf.has(d.worksite_name) || isGata(d.worksite_name)) return;
        haf.add(d.worksite_name);
        tim.push({ project: d.worksite_name, monthly: {} });
      }); }
    tim.sort((a,b)=> monthHours(b)-monthHours(a));
    const gataNames = ['Landsspitalinn','Heklureitur','Dalvegur 30'];
    // 06.10.2026: Tímavera skrifar „Heklu reitur" (með bili) — bilið hunsað svo spjaldið beri sama nafn og drögin.
    const gata = gataNames.map(n => sites.find(w => isGata(w.project) && new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace('Landsspitalinn','landssp[ií]tal').replace('Heklureitur','heklu\\s*reitur'),'i').test(w.project)) || {project:(n==='Heklureitur'?'Heklu reitur':n), monthly:{}, mapped_customers:[], _synthetic:true});

    const card = (w, gataFlag) => {
      const name = w.project;
      const note = (state.ui.gr_card_notes || {})[name] || '';
      const r = rateFor(name);
      const cust = (PAYER_OVERRIDE[name] && PAYER_OVERRIDE[name].name) || r.customer || (w.mapped_customers||[])[0] || '';
      const hrs = monthHours(w);
      const d = draftFor(name);
      const est = !gataFlag ? Math.round(hrs * r.dv * (1+r.vsk/100)) : 0;
      const redder = (REDDER[`${name}|${month}`]||{}).an_vsk || 0;
      const saved = d && Number(d.total_m_vsk) > 0;
      const dotKey = `${name}|${month}`;
      state.ui.vb_review = state.ui.vb_review || {};
      const dot = state.ui.vb_review[dotKey];   // undefined | 'green' | 'yellow' | 'red'
      const dotTitle = dot==='green' ? 'Staðfest / tilbúið'
                     : dot==='yellow' ? 'Ágiskun — skoða betur'
                     : dot==='red' ? 'Þarfnast skoðunar'
                     : 'Smelltu til að merkja: grænt = tilbúið, gult = skoða, rautt = vantar';
      return `
        <div class="gr-card ${saved?'gr-done':''} ${gataFlag?'gr-gata':''} ${saved?'':'gr-todo'}">
          <div class="gr-card-top">
            <div style="display:flex;align-items:center;gap:8px">
              <button type="button" class="gr-dot ${dot?'state-'+dot:''}" data-gr-dot="${escapeAttr(dotKey)}" title="${dotTitle}"></button>
              <div><div class="gr-card-name">${escapeHtml(name)}</div>${cust?`<div class="gr-card-cust">${escapeHtml(cust)}</div>`:''}</div>
            </div>
            ${saved?`<span class="gr-pill gr-pill-saved">✓ ${fmt(d.total_m_vsk)}</span>`:`<span class="gr-pill gr-pill-todo">⏳ eftir</span>`}
          </div>
          <div class="gr-card-figs">
            ${gataFlag
              ? `<div class="gr-fig"><span class="gr-fig-l">Grunnur</span><b>Ajour</b></div>`
              : `<div class="gr-fig"><span class="gr-fig-l">Tímavera klst</span><b>${hrs.toFixed(1)}</b></div>
                 <div class="gr-fig"><span class="gr-fig-l">Taxti</span><b>${fmt(r.dv)}</b></div>
                 <div class="gr-fig"><span class="gr-fig-l">Áætlað m.vsk</span><b>${pgFailed?'⚠ óviss':(est?fmt(est):'—')}</b></div>
                 ${redder>0?`<div class="gr-fig"><span class="gr-fig-l">Redder efni</span><b>${fmt(redder)}</b></div>`:''}`}
          </div>
          <div class="gr-card-actions">
            ${gataFlag
              ? `<button class="gr-btn gr-btn-primary" data-gr-gata="${escapeAttr(name)}">${isHeklu(name)?'🧾 Efnislisti · göt':isNlsh(name)?'🧾 Efnislisti · NLSH':'📐 Ajour uppgjör'}</button>`
              : `<button class="gr-btn gr-btn-primary" data-gr-edit="${escapeAttr(name)}">🧾 Efnislisti</button>`}
          </div>
          <div class="gr-card-note"><textarea class="gr-note-in" data-gr-note="${escapeAttr(name)}" rows="2" placeholder="Athugasemd (vistast)…" style="width:100%;margin-top:8px;border:1px solid var(--border,var(--edge));border-radius:8px;padding:6px 8px;font:inherit;font-size:12px;resize:vertical;box-sizing:border-box">${escapeHtml(note)}</textarea></div>
        </div>`;
    };

    // Compact list row — same data + same data-attrs (dot/edit/gata) so the shared
    // event wiring below works for both views. Note is a 📝 hover-hint (edit in card view).
    const row = (w, gataFlag) => {
      const name = w.project;
      const note = (state.ui.gr_card_notes || {})[name] || '';
      const r = rateFor(name);
      const cust = (PAYER_OVERRIDE[name] && PAYER_OVERRIDE[name].name) || r.customer || (w.mapped_customers||[])[0] || '';
      const hrs = monthHours(w);
      const d = draftFor(name);
      const est = !gataFlag ? Math.round(hrs * r.dv * (1+r.vsk/100)) : 0;
      const redder = (REDDER[`${name}|${month}`]||{}).an_vsk || 0;
      const saved = d && Number(d.total_m_vsk) > 0;
      const dotKey = `${name}|${month}`;
      state.ui.vb_review = state.ui.vb_review || {};
      const dot = state.ui.vb_review[dotKey];
      return `<tr>
        <td><button type="button" class="gr-dot ${dot?'state-'+dot:''}" data-gr-dot="${escapeAttr(dotKey)}" title="Smelltu til að merkja: grænt/gult/rautt"></button></td>
        <td><div class="gr-card-name" style="font-size:13.5px">${escapeHtml(name)}${note?` <span title="${escapeAttr(note)}" style="cursor:help">📝</span>`:''}</div>${cust?`<div class="gr-card-cust">${escapeHtml(cust)}</div>`:''}</td>
        <td class="num">${gataFlag?'<span class="grp-badge tb">Ajour</span>':hrs.toFixed(1)}</td>
        <td class="num">${gataFlag?'—':fmt(r.dv)}</td>
        <td class="num">${gataFlag?'—':(pgFailed?'⚠':(est?fmt(est):'—'))}</td>
        <td class="num">${redder>0?fmt(redder):'—'}</td>
        <td>${d && d.status==='merged'
            ? `<span class="gr-pill" style="background:var(--bg-2);color:var(--muted);border:1px solid var(--line-2)" title="Rann inn í samreikning ${escapeAttr(monthLabel(d.merged_into||''))} — ekkert tapast">⧉ í samreikningi</span>`
            : (saved?`<span class="gr-pill gr-pill-saved">✓ ${fmt(d.total_m_vsk)}</span>${d.merged_from?` <span class="gr-pill" style="background:var(--gold-face,linear-gradient(180deg,#f3dc95,#b8892e));color:#2e2004;border:1px solid #5a4410" title="Samreikningur úr ${escapeAttr((d.merged_from||[]).map(x=>x.work_month).join(', '))} + þessum mánuði">⧉ samreikningur</span>`:''}`
                   :`<span class="gr-pill gr-pill-todo">⏳ eftir</span>`)}</td>
        <td>${d && d.status==='merged'
            ? `<button class="gr-btn" data-gr-unmerge="${escapeAttr(d.merged_into||'')}" data-gr-ws="${escapeAttr(name)}" title="Skila þessum mánuði úr samreikningnum">↩ Aftengja</button>`
            : (gataFlag?`<button class="gr-btn gr-btn-primary" data-gr-gata="${escapeAttr(name)}">${isHeklu(name)?'🧾 Efnislisti · göt':isNlsh(name)?'🧾 Efnislisti · NLSH':'📐 Uppgjör'}</button>`:`<button class="gr-btn gr-btn-primary" data-gr-edit="${escapeAttr(name)}">🧾 Efnislisti</button>`)}</td>
      </tr>`;
    };

    const isList = state.ui.gr_view === 'list';
    const GRL_HEAD = ['', 'Verkstaður', 'Klst', 'Taxti', 'Áætl. m.vsk', 'Redder', 'Staða', ''];
    const asTable = (items, gataFlag) => `<div class="grl-wrap"><table class="grl-tbl"><thead><tr>${GRL_HEAD.map((h,i)=>`<th class="${i>=2&&i<=5?'num':''}">${h}</th>`).join('')}</tr></thead><tbody>${items.map(w=>row(w,gataFlag)).join('')}</tbody></table></div>`;
    const asGrid  = (items, gataFlag) => `<div class="gr-grid">${items.map(w=>card(w,gataFlag)).join('')}</div>`;
    const sectionBody = (items, gataFlag) => isList ? asTable(items, gataFlag) : asGrid(items, gataFlag);

    // Month-total summary: sum of all saved drafts (total_m_vsk) for this month.
    let savedCount = 0, savedTotal = 0;
    for(const w of [...tim, ...gata]){
      const dd = draftFor(w.project);
      if(dd && Number(dd.total_m_vsk) > 0){ savedCount++; savedTotal += Number(dd.total_m_vsk); }
    }
    const pending = (tim.length + gata.length) - savedCount;

    // Áætluð unnin vinna í mánuðinum (óháð því hvort reikningur er vistaður):
    // Tímavera verkstaðir (klst × dagvinnutaxti m.vsk) + Landsspítalinn (Ajour-tekjur).
    let estTim = 0;
    for(const w of tim){ const rr = rateFor(w.project); estTim += Math.round(monthHours(w) * rr.dv * (1 + rr.vsk/100)); }
    const estNlsh = Math.round(NLSH_MONTHLY[month] || 0);
    const estTotal = estTim + estNlsh;

    $host.innerHTML = `
      ${pgFailed ? grMoneyWarn('Verðskrá náðist ekki — sjálfgefnir taxtar hefðu verið notaðir, svo áætlaðar upphæðir eru faldar (⚠ óviss) því þær gætu verið rangar. Ýttu á „↻ Sækja" til að reyna aftur.') : ''}
      <div class="gr-summary">
        <div class="gr-sum-cell"><span class="gr-sum-l">Áætlað unnið · ${monthLabel(month)}</span><span class="gr-sum-v" style="color:#a9c6e6" title="Tímavera verkstaðir ${fmt(estTim)} kr${estNlsh?(' + Landsspítalinn (Ajour) '+fmt(estNlsh)+' kr'):''}">${pgFailed?'⚠ óviss':fmt(estTotal)+' kr'}</span></div>
        <div class="gr-sum-cell"><span class="gr-sum-l">Vistað m. vsk · ${monthLabel(month)}</span><span class="gr-sum-v">${fmt(savedTotal)} kr</span></div>
        <div class="gr-sum-cell"><span class="gr-sum-l">Reikningar vistaðir</span><span class="gr-sum-v">${savedCount}</span></div>
        <div class="gr-sum-cell"><span class="gr-sum-l">Eftir að gera</span><span class="gr-sum-v ${pending>0?'gr-sum-warn':''}">${pending}</span></div>
      </div>
      <div class="gr-section-h">🧾 Tímavera verkstaðir <span class="gr-count">· ${tim.length} með klst í ${monthLabel(month)}</span></div>
      ${tim.length ? sectionBody(tim, false) : '<div class="gr-loading">Engin Tímavera klst skráð í þessum mánuði.</div>'}
      <div class="gr-section-h">📐 Gata verkefni (Ajour) <span class="gr-count">· NLSH · Heklureitur · Dalvegur 30</span></div>
      ${sectionBody(gata, true)}
    `;
    $meta.textContent = `${monthLabel(month)} · ${fmt(savedTotal)} kr vistað · ${pending} eftir`;
    $host.querySelectorAll('[data-gr-edit]').forEach(b=> b.onclick = ()=> { if(state.ui) state.ui.grReturnTo = null; openEditor(b.dataset.grEdit); });
    $host.querySelectorAll('[data-gr-gata]').forEach(b=> b.onclick = ()=> openGata(b.dataset.grGata));
    // ↩ Aftengja: skilar mánuðinum úr samreikningnum og setur seinni mánuðinn í fyrra horf.
    $host.querySelectorAll('[data-gr-unmerge]').forEach(b=> b.onclick = async ()=>{
      const ws = b.dataset.grWs, tm = b.dataset.grUnmerge;
      if(!tm){ alert('Veit ekki í hvaða samreikning þessi mánuður fór.'); return; }
      if(!confirm('Aftengja '+ws+' úr samreikningnum í '+monthLabel(tm)+'?\n\nMánuðirnir fara í fyrra horf og samreikningurinn hverfur.')) return;
      b.disabled = true; b.textContent = '⏳…';
      try{
        const r = await fetch('/api/invoice-drafts', { method:'POST', headers:{'content-type':'application/json'},
          body: JSON.stringify({ action:'unmerge', worksite_name: ws, work_month: tm, updated_by: 'gerd-reikninga' }) });
        const j = await r.json().catch(()=>({}));
        if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
        await load(true);
      }catch(e){ alert('Gat ekki aftengt: '+(e.message||e)); b.disabled = false; b.textContent = '↩ Aftengja'; }
    });
    // Per-worksite note box (saved to app-state, persists across months + devices).
    $host.querySelectorAll('[data-gr-note]').forEach(ta=> ta.addEventListener('change', ()=>{
      state.ui.gr_card_notes = state.ui.gr_card_notes || {};
      const v = ta.value.trim();
      if(v) state.ui.gr_card_notes[ta.dataset.grNote] = v; else delete state.ui.gr_card_notes[ta.dataset.grNote];
      save();
    }));
    // Status dot: cycle none → green → yellow → red → none. Shares state.ui.vb_review
    // with Vinnubók so a worksite/month marking stays in sync across both views.
    $host.querySelectorAll('[data-gr-dot]').forEach(btn=>{
      btn.onclick = (e)=>{
        e.stopPropagation();
        const key = btn.dataset.grDot;
        state.ui.vb_review = state.ui.vb_review || {};
        const cur = state.ui.vb_review[key];
        const next = cur==='green' ? 'yellow' : cur==='yellow' ? 'red' : cur==='red' ? undefined : 'green';
        if(next) state.ui.vb_review[key] = next; else delete state.ui.vb_review[key];
        save();
        btn.className = 'gr-dot' + (next ? ' state-'+next : '');
      };
    });
  }

  // 2026-08-05 (verkefnalisti 0138d239): Efnislistinn's dagvinna/eftirvinna
  // fields are only ever pulled from Tímabók when "📥 Fylla úr tímabók" is
  // clicked — the initial value (new draft) comes from monthHours(), a
  // cached Tímavera total that can silently drift out of sync with whatever
  // Tímabók has been edited to since. Rather than guess and auto-overwrite
  // (risking clobbering an intentional manual override), surface the
  // mismatch so it's visible instead of silently shipping two different
  // numbers on the invoice vs. Kröfuyfirlit's tímabók.
  // periodQS (03.09.2026): samreikningur ber saman við ALLT tímabilið; annars mánuðinn.
  // ATH fallið er UTAN openEditor — það má ekki lesa grPeriodQS beint (þá kastar það og
  // ATHUGA-viðvörunin þagnar), tímabilið kemur sem viðfang frá ritlinum.
  // 16.11.2026 (Agnar, Tindasel: „burtu með þetta" — strimillinn sagði „Tímabók 125,36 · Reikningur 165,36" á meðan
  // Tímaskýrslan fyrir neðan sýndi 165,36): `lif` = línurnar sem Tímaskýrslan í ritlinum SÝNIR núna. Séu þær til er borið
  // saman við ÞÆR — ekki við vistað eintak sem var enn óuppfært (samanburðurinn keyrði á undan vistuninni) né nýja sókn.
  // Það sem stendur í Tímaskýrslunni og það sem strimillinn ber saman við er þá alltaf sama talan.
  async function checkTimabokSync(name, month, curDvh, curEvh, periodQS, lif){
    const dvEl = document.getElementById('gr-dvh-sync');
    const evEl = document.getElementById('gr-evh-sync');
    if(!dvEl) return;
    dvEl.textContent = 'Ber saman við tímabók…';
    try{
      // Kröfuyfirlit's Tímaskýrsla lets Agnar hand-correct hours (state.ui.timabok_edits) —
      // that edited split is the "current tímabók" from his point of view. Only fall back to
      // a live /api/timabok fetch (raw Tímavera) when no such edit exists for this month, else
      // this would flag a false mismatch against numbers he deliberately overrode, and miss
      // the real case Agnar reported: Efnislisti happening to match raw while Tímabók (edited)
      // disagrees — exactly the "two different numbers" risk.
      const key = name+'|'+month;
      const savedEdit0 = (state.ui && state.ui.timabok_edits && state.ui.timabok_edits[key]) || null;
      // 16.11.2026: eintak sem nær ekki yfir samreikningstímabilið gildir ekki (sjá tbkEditGilt) — þá lifandi Tímavera.
      const savedEdit = tbkEditGilt(savedEdit0, month, (String(periodQS || '').match(/from=(\d{4}-\d{2}-\d{2})/) || [])[1]) ? savedEdit0 : null;
      let tbDv, tbEv, source;
      if (lif && Array.isArray(lif.rows) && lif.rows.length) {
        const t = tbkYfSplit(lif.rows, lif.yf || {on:false, thr:8});
        tbDv = Math.round((Number(t.dv)||0)*100)/100;
        tbEv = Math.round((Number(t.yf)||0)*100)/100;
        source = 'Tímaskýrslan í ritlinum';
      } else if (savedEdit && Array.isArray(savedEdit.rows)) {
        const t = tbkYfSplit(savedEdit.rows, savedEdit.yfirvinna || {on:false, thr:8});
        tbDv = Math.round((Number(t.dv)||0)*100)/100;
        tbEv = Math.round((Number(t.yf)||0)*100)/100;
        source = 'breytt tímabók';
      } else {
        const resp = await fetch(`/api/timabok?worksite=${encodeURIComponent(name)}&${periodQS || ('month=' + encodeURIComponent(month))}`);
        const data = await resp.json();
        if(!resp.ok) throw new Error(data.error || ('HTTP '+resp.status));
        const sp = data.split || {};
        tbDv = Math.round((Number(sp.hours_dagvinna)||0)*100)/100;
        tbEv = Math.round((Number(sp.hours_eftirvinna)||0)*100)/100;
        source = 'tímaveru.is';
      }
      /* 15.10.2026 — BAR SAMAN RANGA REITI.
       * Áður var dagvinna borin saman við dagvinnu og yfirvinna við yfirvinnu.
       * Strimillinn neðar prentar hins vegar tímabókar-DAGVINNUNA á móti HEILD
       * reikningsins, svo 3,32 klst munur á SKIPTINGU birtist Agnari sem
       * „Tímabók segir 273,75 — reikningur 273,74" og leit út eins og 0,01
       * námundun. Hann eyddi tíma í að elta hala sem var ekki til.
       *
       * Og frá sama degi setur `drog-timar` alla tíma í dagvinnu (Agnar vill
       * enga yfirvinnu) — nema drögin beri þegar yfirvinnu eða Verðskrá hafi
       * „Yfirvinna samkvæmt samningi" (yfirvinna_samningur, 15.11.2026: Fjallaböðin).
       * Héldi gamli samanburðurinn sér myndi hver einustu drög
       * loga rauð að eilífu, því tímabókin skiptir áfram við 8 klst/dag.
       *
       * Rétta spurningin er hvort SAMA VINNAN standi báðum megin — þ.e. heildin.
       * Skiptingin er framsetning, ekki staðreynd. Vikmörkin 0,02 kyngja
       * námundun á öðrum aukastaf (tímar geymast með tveimur) en nema allt sem
       * er raunverulegur munur. */
      const tbAlls  = Math.round((tbDv + tbEv) * 100) / 100;
      const curAlls = Math.round(((Number(curDvh)||0) + (Number(curEvh)||0)) * 100) / 100;
      const dvOk = Math.abs(tbAlls - curAlls) < 0.02;
      // Tölurnar sjálfar fyrir strimilinn í 02 (gb2): „Tímabók: X klst · Reikningur: Y klst"
      dvEl.dataset.tbdv = String(tbDv); dvEl.dataset.tbev = String(tbEv);
      dvEl.innerHTML = dvOk
        ? '<span style="color:var(--green)">✓ í takt við tímabók</span>'
        : `<span style="color:var(--red);font-weight:700" title="Tímabók (${escapeAttr(source)}) fyrir ${escapeAttr(name)} · ${escapeAttr(month)} sýnir ${tbAlls} klst alls núna">⚠️ tímabók: ${tbAlls} klst — 📥 til að uppfæra</span>`;
      /* Skiptingin ein og sér er ekki lengur viðvörunarefni. */
      if(evEl) evEl.innerHTML = '<span style="color:var(--green)">✓ í takt</span>';
    }catch(_){ dvEl.textContent = ''; }
  }

  // ===== Efnislisti editor (prefilled, editable, savable) =====
  function openEditor(name){
    // dd.mm.áááá ↔ ISO. Frá/Til reitirnir sýna íslenskt dagsetningarsnið; native
    // <input type="date"> sýnir US MM/DD/YYYY á en-US vöfrum. Gildin geymast ISO.
    // 16.10.2026 (Agnar: „má setja punktinn inn í þúsund 9.951"): Kr/klst, akstursgjald og fast verð birtast með
    // þúsundapunkti; geymda gildið er áfram hrá tala (parseNum les „9.951" sem 9951 og „9.951,5" sem 9951,5).
    const fmtInn = v => { const x = Number(v); if(!isFinite(x) || x === 0) return x === 0 ? '0' : ''; const r = Math.round(x*100)/100; const heil = Math.trunc(Math.abs(r)); const brot = Math.round((Math.abs(r)-heil)*100); return (r<0?'-':'') + String(heil).replace(/\B(?=(\d{3})+(?!\d))/g,'.') + (brot ? ',' + String(brot).padStart(2,'0').replace(/0$/,'') : ''); };
    const ymd = s => { const p=String(s||'').trim().split(/[./-]/); if(p.length===3){ const d=p[0].padStart(2,'0'), m=p[1].padStart(2,'0'), y=p[2]; if(/^\d{4}$/.test(y)&&+m>=1&&+m<=12&&+d>=1&&+d<=31) return `${y}-${m}-${d}`; } return ''; };
    const month = state.ui.gr_month;
    const r = rateFor(name);
    const d = draftFor(name);
    // Samreikningur milli mánaða (03.09.2026): tímabilið á drögunum ræður Frá/Til og
    // tímabókinni — annars mánaðamörkin eins og áður.
    const grPeriod = (d && d.period_from && d.period_to) ? { from: String(d.period_from).slice(0,10), to: String(d.period_to).slice(0,10) } : null;
    const grPeriodQS = grPeriod ? ('from=' + grPeriod.from + '&to=' + grPeriod.to) : ('month=' + encodeURIComponent(month));
    const { fra, til } = grPeriod ? { fra: grPeriod.from, til: grPeriod.to } : monthRange(month);
    const wObj = WS.find(w=>w.project===name) || {};
    const pgRow = PG[name] || {};
    const ov = PAYER_OVERRIDE[name] || {};
    const cust = (d && d.customer_name) || r.customer || ov.name || (wObj.mapped_customers||[])[0] || '';
    // 12.10.2026: greiðandi verkstaðarins úr customer_worksite_map (✎ Greiðandi í Kröfu yfirliti) — kt + tilvísun
    // forfyllast í ný drög (t.d. Áland 6 → Landspítali 500300-2130, tilvísun 21727).
    const wci = (wObj.mapped_customer_info||[]).find(m => !cust || String(m.customer_name||'').trim().toLowerCase() === String(cust).trim().toLowerCase()) || {};
    const custKt = (d && d.kennitala) || pgRow.kennitala || ov.kt || wci.kt_greidanda || '';
    const custTilv = (d && d.tilvisun) || wci.tilvisun || '';
    const custAddr = (d && d.heimilisfang) || pgRow.heimilisfang || ov.addr || '';
    // 09.09.2026 (ósk Agnars): netfang verkkaupa á sama stað og kt/heimilisfang,
    // svo reikningurinn eigi viðtakanda án þess að fletta upp annars staðar.
    // 16.11.2026: + netfang verkstaðarins úr customer_worksite_map (Áland 6 → einarvald@landspitali.is).
    const custEmail = (d && d.netfang) || wci.ws_netfang || pgRow.netfang || ov.email || '';
    const dateText = (state.ui && state.ui.gr_date_text && state.ui.gr_date_text[name+'|'+month]) || '';
    // 06.10.2026 (Agnar): „Vegna“-lína í Verk-boxinu — fer á skjalið AÐEINS ef eitthvað er skrifað.
    const vegna = (state.ui && state.ui.gr_vegna && state.ui.gr_vegna[name+'|'+month]) || '';
    // ⚠️ DRÖGIN RÁÐA, EKKI STAÐBUNDIN STAÐA (09.09.2026 — virk peningavilla).
    //
    // Áður las þetta AÐEINS úr state.ui[...|month]. Vél sem hafði ekki þann
    // undirlykil — annar starfsmaður, annar vafri, eða þessi vél áður en
    // þjóns-samstillingin lenti — sá afsláttarreitinn AUÐAN. Ýtti hún þá á Vista
    // skrifaði línan neðar `discount_pct: (state.ui...) || 0` NÚLL yfir raunverulega
    // afsláttinn á þjóninum, og kúnninn var rukkaður fullt verð.
    //
    // Nákvæmlega sviðsmyndin sem Agnar lýsti: yfirmaðurinn erlendis opnar
    // reikninginn, breytir einhverju smáu, ýtir á vista — og afslátturinn hverfur.
    // Athugasemdin við vistunina sagði alltaf „afsláttur vistast Á drögunum" —
    // skrifin voru rétt, lesturinn til baka var aldrei tengdur.
    //
    // gr_sma_off er spegilmyndin: smaOn er sjálfgefið TRUE, svo vél án
    // undirlykilsins kveikir aftur á smáhlutagjaldi sem var VILJANDI slökkt á,
    // og compute() skrifar gjaldið til baka á reikninginn.
    const smaOn = d
      ? Number(d.smahlutagjald || 0) > 0
      : !(state.ui && state.ui.gr_sma_off && state.ui.gr_sma_off[name+'|'+month]);
    const discPct = (d && Number(d.discount_pct) > 0)
      ? Number(d.discount_pct)
      : ((state.ui && state.ui.gr_discount && state.ui.gr_discount[name+'|'+month]) || '');
    const fixedTotal = d && d.fixed_total ? Number(d.fixed_total) : 0;
    // Prefill: saved draft wins; else compute from Tímavera + pricing-guide; materials from draft or Redder.
    const dvH = Math.round((d ? Number(d.hours_dagvinna)||0 : (monthHours(wObj)||0))*100)/100;
    const dvR = d && d.rate_dagvinna ? Number(d.rate_dagvinna) : r.dv;
    const evH = Math.round((d ? Number(d.hours_eftirvinna)||0 : 0)*100)/100;
    const evR = d && d.rate_eftirvinna ? Number(d.rate_eftirvinna) : r.ev;
    const km  = d ? Number(d.akstur_km)||0 : 0;
    const fr  = d ? Number(d.akstur_ferdir)||0 : 0;
    const gj  = d ? Number(d.akstur_gjald)||0 : 0;   // sér akstursgjald (05.09.2026)
    const stadfOn = d ? Number(d.stadfesting)>0 : r.stadf;
    // Aldrei sýna sjálfvirkar kerfis-athugasemdir á reikningi/skjali sem fer til
    // verkkaupa. „Handvirkt skráð í Vinnubók (…)" er audit-lína (updated_by/at geymir
    // það); hún er hreinsuð úr nótureitnum svo hún birtist hvorki í ritli, skjali né PDF.
    const notes = d ? String(d.notes||'').replace(/Handvirkt skráð í Vinn[au]bók\s*\([^)]*\)/gi,'').replace(/\n{2,}/g,'\n').trim() : '';
    let mats = [];
    if(d && Array.isArray(d.materials_jsonb) && d.materials_jsonb.length){
      mats = d.materials_jsonb.map(m=>({label:m.label||'', price:Number(m.price)||0, qty:Number(m.qty)||0, cost:Number(m.cost)||0}));
    } else {
      // First autofill from Redder → only recharge lines that match a Verðskrá
      // item (use that sale price). Unmatched consumables are covered by
      // smáhlutagjald/aukagjald, so they're skipped. Carry buy-in cost for the
      // margin warning.
      const rd = REDDER[`${name}|${month}`];
      if(rd && rd.lines.length){
        mats = rd.lines.map(l=>{
          const m = matchVerdskra(l.label);
          return m ? { label:l.label, price:m.price, qty:l.qty, cost:l.cost } : null;
        }).filter(Boolean);
      }
      // Efni af lager sem starfsmenn skráðu í Brunaþéttingar-appinu — á söluverði Verðskrár, eins og Redder
      const fld0 = (window.__FIELD||{})[`${name}|${month}`];
      if(fld0 && fld0.efni.length){ for(const e of fld0.efni){ const ex = mats.find(m=>m.label===e.item_label); if(ex) ex.qty += Number(e.qty)||0; else mats.push({label:e.item_label, price:Number(e.unit_price)||0, qty:Number(e.qty)||0, cost:0}); } }
      // Efniskostnaður verkstjóra (keypt efni) — á kostnaðarverði án vsk; álag bætir skrifstofan við (cost = innkaupsverð ber við söluverði)
      if(fld0 && (fld0.kostn||[]).length){ for(const e of fld0.kostn){ const p = Number(e.unit_price)||0; mats.push({label:e.item_label + (e.category ? ' · ' + e.category : ''), price:p, qty:Number(e.qty)||1, cost:p}); } }
    }
    const redderTotal = (REDDER[`${name}|${month}`]||{}).an_vsk || 0;
    // 🧰 Frá verkstað — kassi í 03 með því sem starfsmenn skráðu í appinu (efni + punktar)
    const fieldBoxHtml = () => { const F = (window.__FIELD||{})[name+'|'+month]; const K0 = F ? (F.kostn||[]) : []; if(!F || (!F.efni.length && !F.punktar.length && !K0.length)) return ''; const dm = d => String(d||'').slice(8,10)+'.'+String(d||'').slice(5,7);
      return '<div class="gb-field" id="gr-field-box"><div class="k">🧰 Frá verkstað <span class="n">' + F.efni.length + ' efni · ' + K0.length + ' sérkaup · ' +F.punktar.length + ' punktar</span></div>'
        + F.efni.map(e => '<div class="fl">' + escapeHtml(e.item_label||'') + ' <b>× ' + escapeHtml(String(e.qty||0)) + ' ' + escapeHtml(e.unit||'') + '</b><small>' + escapeHtml(e.author||'') + ' · ' + dm(e.entry_date) + (e.note ? ' · ' + escapeHtml(e.note) : '') + '</small></div>').join('')
        + K0.map(e => '<div class="fl">💳 ' + escapeHtml(e.item_label||'') + (e.category ? ' · ' + escapeHtml(e.category) : '') + ' <b>' + fmt((Number(e.qty)||1)*(Number(e.unit_price)||0)) + ' kr án vsk</b><small>' + escapeHtml(e.author||'') + ' · ' + dm(e.entry_date) + (e.note ? ' · ' + escapeHtml(e.note) : '') + '</small></div>').join('')
        + F.punktar.map(p => '<div class="fl p">📝 ' + escapeHtml(p.note||'') + '<small>' + escapeHtml(p.author||'') + ' · ' + dm(p.entry_date) + '</small></div>').join('')
        + '<div class="fb">' + (F.efni.length ? '<button type="button" class="gb-field-btn" id="gr-field-add">➕ Setja efnið í listann</button>' : '') + (K0.length ? '<button type="button" class="gb-field-btn" id="gr-field-kostn" title="Sérkaup á kostnaðarverði án vsk — bættu við álagi í verðinu">➕ Setja sérkaup í listann</button>' : '') +(F.punktar.length ? '<button type="button" class="gb-field-btn ivory" id="gr-field-notes">📝 Punktar í athugasemd</button>' : '') + '<span class="h">efnið fór sjálfkrafa í fyrstu forútfyllingu · úr <a href="/brunathettingar" target="_blank" rel="noopener">Brunaþéttingar-appinu</a></span></div></div>'; };
    // 🔥 Kragar í Ajour (Agnar 04.12.2026: „við rukkum aukalega í efniskostnað ef það er notast við kraga í Ajour,
    // kanski gleymist að setja þann kostnað inn í efnislistann undir efni"). Kragar per stærð úr kláruðum Ajour-
    // skráningum verkstaðarins í mánuðinum (/api/ajour-kragar). Gulur kassi ef þeir eru ekki allir í efninu; takkinn
    // setur magnið á verðskrárverði og hækkar aldrei línu sem er þegar með jafnmikið eða meira (enginn tvítalning).
    const kragar = (window.__KRAGAR||{})[name+'|'+month] || null;
    // Efnislína telst kragi af stærð X ef heitið nefnir kraga og fyrsta „NN mm" er X — Redder-línur heita t.d.
    // „Eldv.kragi 110mm 30mm hvítur" og „Eldvarnarkragi PCP - 55mm" (mælt 04.12.2026, Fjarðagata feb.), ekki „Kragi 110mm".
    const kragiMm = lbl => { const t = String(lbl||''); if(!/krag|collar/i.test(t)) return 0; const m = t.match(/(\d{2,3})\s*mm/i); return m ? Number(m[1]) : 0; };
    const kragaMm = l => parseInt(String(l).replace(/\D/g,''),10) || 0;
    const kragaIEfni = lines => { const o = {}; for(const m of lines){ const mm = kragiMm(m.label); if(mm) o[mm] = (o[mm]||0) + (Number(m.qty)||0); } return o; };
    const kragaVantar = (lines) => { if(!kragar) return []; const ie = kragaIEfni(lines || mats); return Object.entries(kragar.stk||{}).filter(([l,x]) => (ie[kragaMm(l)]||0) < x.n).map(([l,x]) => ({label:l, n:x.n, i:ie[kragaMm(l)]||0, price:x.price})); };
    const kragaBoxHtml = () => { if(!kragar || !kragar.alls) return ''; const st = Object.entries(kragar.stk||{}).sort((a,b) => parseInt(a[0].replace(/\D/g,''),10) - parseInt(b[0].replace(/\D/g,''),10)); const vant = kragaVantar(); const ovist = kragar.ovist||[];
      return '<div class="gb-field gb-kragar' + (vant.length ? ' vantar' : '') + '" id="gr-kraga-box"><div class="k">Kragar í Ajour <span class="n">' + kragar.alls + ' skráningar · ' + [vant.length ? vant.length + ' stærð' + (vant.length===1?'':'ir') + ' ekki í efni' : (st.length ? 'í efni ✓' : ''), ovist.length ? ovist.length + ' án verðs' : ''].filter(Boolean).join(' · ') + '</span></div>'
        + st.map(([l,x]) => { const v = vant.find(y => y.label===l); return '<div class="fl">' + escapeHtml(l) + ' <b>× ' + x.n + '</b><small>' + fmt(x.price) + ' kr/stk' + (v ? ' · í efni: ' + v.i : ' · í efni ✓ (' + (kragaIEfni(mats)[kragaMm(l)]||0) + ')') + '</small></div>'; }).join('')
        + ovist.map(o => '<div class="fl p">' + escapeHtml(o.texti||'') + '<small>' + (o.staerd ? o.staerd + ' mm ekki í verðskrá' : 'stærð ekki skráð') + (o.sn ? ' · nr. ' + escapeHtml(String(o.sn)) : '') + '</small></div>').join('')
        + '<div class="fb">' + (vant.length ? '<button type="button" class="gb-field-btn" id="gr-kraga-add">Setja kragana í efnið</button>' : '') + '<span class="h">Aðeins kláraðar skráningar. Skráningar án stærðar eða verðs eru ekki settar inn — metið þær sjálf.</span></div></div>'; };

    // Yfirferðar-hamur: opnað gegnum yfirferðar-hlekkinn (review=1) EÐA drögin
    // eru flögguð til yfirferðar. Snapshot af vistuðu drögunum tekið við opnun
    // svo ↶ Hætta við geti afturkallað ALLT sem gerðist í þessari opnun
    // (líka það sem var þegar 💾 vistað).
    const reviewOn = !!window.__grReviewMode || !!(d && d.review_requested);
    const revSnap = reviewOn && d ? JSON.parse(JSON.stringify(d)) : null;

    const bg = document.createElement('div');
    // gb2 (15.10.2026): snyrta útlitið — titilröð, samantekt til hliðar, flipar 02–05, ein aðgerðaröð.
    // Bundið við þennan glugga; NLSH- og Heklureits-Efnislistarnir halda .gr-modal-bg.boss óbreyttu.
    bg.className = 'gr-modal-bg boss gb2';
    const GB_CAL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>';
    const matSelect = `<select id="gr-mat-pick"><option value="">+ bæta efni úr Verðskrá…</option>${
      GR_MATERIALS.map(s=>`<optgroup label="${escapeAttr(s.section)}">${s.items.map((it,i)=>`<option value="${escapeAttr(it.label)}|${it.price}">${escapeHtml(it.label)} — ${fmt(it.price)} kr</option>`).join('')}</optgroup>`).join('')
    }</select>`;
    bg.innerHTML = `
      <div class="gr-modal">
        <header class="gb-head">
          <div class="gb-title">Brunahólf</div>
          <span class="gb-sep" aria-hidden="true"></span>
          <nav class="gb-crumb" aria-label="Staðsetning">Gerð reikninga<i>/</i><b>Efnislisti</b></nav>
          <span class="gb-plate">${d&&d.id?('DRÖG '+d.id):'NÝ DRÖG'}</span>
          <span class="gb-status${d&&d.updated_at?'':' unsaved'}" id="gr-hd-status"><i class="boss-led"></i><span id="gr-hd-status-t">${(()=>{const t=d&&d.updated_at?new Date(d.updated_at):null;return t&&!isNaN(t)?('vistað '+String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0')):'óvistað';})()}</span></span>
          <button class="gr-x" id="gr-close" type="button" title="Loka">×</button>
        </header>
        <div class="gb-tt">
          <h1 class="gb-h1">${escapeHtml(name)}</h1>
          <div class="gb-meta">${grPeriod?'<b class="gb-samr">⧉ SAMREIKNINGUR</b> ':''}${cust?'<button type="button" class="gb-custlink" id="gr-cust-open" title="Opna viðskiptavininn — tengiliður, netfang, kröfur, minnispunktar">🏢 '+escapeHtml(cust)+'</button> · ':''}${escapeHtml((()=>{ const M=['Janúar','Febrúar','Mars','Apríl','Maí','Júní','Júlí','Ágúst','September','Október','Nóvember','Desember']; const p=String(month||'').split('-'); return p.length===2&&M[+p[1]-1] ? M[+p[1]-1]+' '+p[0] : String(month||''); })())} ·${dmy(fra)}–${dmy(til)}${grPeriod&&d&&d.merged_from?' · úr '+escapeHtml((d.merged_from||[]).map(x=>x.work_month).join(' + '))+' + '+escapeHtml(month):''}</div>
          <span class="gb-sp"></span>
          <button type="button" class="gb-key" id="gb-prevfull" aria-pressed="false" title="Sýna reikninginn í fullri stærð við hlið eyðublaðsins">Stækka forskoðun</button>
          <button class="gr-btn gr-btn-primary" id="gr-save" type="button">Vista</button>
        </div>
        <div class="gb-kpi">
          <div class="gb-kh"><span>Samantekt</span><span id="gb-k-klst"></span></div>
          <div class="k"><span class="kl">Tími og akstur</span><span class="kv" id="gr-k-timi">—</span></div>
          <div class="k"><span class="kl">Efni</span><span class="kv" id="gr-k-efni">—</span></div>
          <div class="k"><span class="kl">Gjöld</span><span class="kv" id="gr-k-gjold">—</span></div>
          <div class="k net"><span class="kl">Án vsk</span><span class="kv" id="gr-k-net">—</span></div>
          <div class="k"><span class="kl">Vsk (${r.vsk}%)</span><span class="kv" id="gb-k-vsk">—</span></div>
          <div class="k total"><span class="kl">Samtals með vsk</span><span class="kv" id="gr-k-total">—</span></div>
          <div class="gb-tabs"><button type="button" class="active" data-gbtab="form">✎ Breyta <span class="boss-chip" id="gr-warn-n" style="display:none"></span></button><button type="button" data-gbtab="prev">Reikningur</button></div>
        </div>
        <div class="gr-form">
          <div class="gb-athuga" id="gr-athuga"></div>
          <section class="gb-sec gb-verk" data-sec="01">
            <div class="gb-sec-h"><span class="boss-plate">01</span><span class="gb-sec-t">Verkupplýsingar</span><span class="gb-sec-sub" id="gr-sub-01"></span><b class="gb-sec-sum" id="gr-sum-01"></b><button class="gb-mbtn" id="gr-manual-btn" type="button" title="Kennitala, heimilisfang, netfang og tilvísun verkkaupa á reikning">Reikningsupplýsingar${custKt?' · kt. '+escapeHtml(custKt):''}<span aria-hidden="true">▾</span></button><span class="gb-caret">›</span></div>
            <div class="gb-sec-b">
              <div class="gb-vrow">
                <div class="gr-f"><label for="gr-ws">Verkstaður</label><input id="gr-ws" value="${escapeAttr(name)}"></div>
                <div class="gr-f"><label for="gr-cust">Verkkaupi</label><input id="gr-cust" placeholder="Veldu verkkaupa…" autocomplete="off" value="${escapeAttr(cust)}"></div>
                <div class="gr-f gb-v-wide"><label for="gr-fra">Tímabil</label><div class="gb-dates2"><input type="text" id="gr-fra" value="${dmy(fra)}" placeholder="dd/mm/áááá" inputmode="numeric" maxlength="10" aria-label="Frá"><button type="button" class="gr-datepick" data-for="gr-fra" title="Veldu dagsetningu">${GB_CAL}</button><span class="gb-dash" aria-hidden="true">–</span><input type="text" id="gr-til" value="${dmy(til)}" placeholder="dd/mm/áááá" inputmode="numeric" maxlength="10" aria-label="Til"><button type="button" class="gr-datepick" data-for="gr-til" title="Veldu dagsetningu">${GB_CAL}</button></div></div>
                <div class="gr-f gb-v-wide"><label for="gr-vegna">Vegna <span class="gb-lh">· á reikning ef skrifað</span></label><input type="text" id="gr-vegna" value="${escapeAttr(vegna)}" placeholder="t.d. brunaþéttingar eftir lagnaleið, 3. hæð" autocomplete="off"></div>
              </div>
              <div id="gr-manual" class="gb-manual" style="${dateText?'':'display:none'}">
                <div class="gb-vrow">
                  <div class="gr-f"><label for="gr-kt">Kennitala</label><input id="gr-kt" value="${escapeAttr(custKt)}" placeholder="000000-0000"></div>
                  <div class="gr-f gb-v-wide"><label for="gr-addr">Heimilisfang</label><input id="gr-addr" value="${escapeAttr(custAddr)}" placeholder="Heimilisfang verkkaupa"></div>
                  <div class="gr-f gb-v-wide"><label for="gr-email">Netfang</label><input id="gr-email" type="email" value="${escapeAttr(custEmail)}" placeholder="netfang@verkkaupi.is" autocomplete="off"></div>
                  <div class="gr-f"><label for="gr-tilv">Tilvísun á reikning</label><input id="gr-tilv" value="${escapeAttr(custTilv)}" placeholder="t.d. pöntunarnúmer" autocomplete="off"></div>
                </div>
                <div class="gr-f gb-dmode"><label><input type="checkbox" id="gr-datemode" ${dateText?'checked':''}> Skrifa tímabilið sjálf/ur á reikninginn, t.d. „Maí 2026“</label><input type="text" id="gr-datetext" value="${escapeAttr(dateText)}" placeholder="t.d. Maí 2026" style="${dateText?'':'display:none'}"></div>
              </div>
            </div>
          </section>
          <div class="gb-tabbox">
            <div class="gb-tabbar" role="tablist" aria-label="Kaflar reikningsins">
              <button type="button" role="tab" class="gb-tab on" data-tab="02" aria-selected="true"><i>02</i>Tími og akstur<span class="gb-tdot" id="gb-tdot-02" title="Tímabók og reikningur stemma ekki" hidden></span></button>
              <button type="button" role="tab" class="gb-tab" data-tab="03" aria-selected="false"><i>03</i>Efni<span class="gb-tc" id="gb-tc-03"></span><span class="gb-tdot" id="gb-tdot-03" title="Redder-innkaup stemma ekki við efnislistann" hidden></span></button>
              <button type="button" role="tab" class="gb-tab" data-tab="04" aria-selected="false"><i>04</i>Gjöld og afsláttur<span class="gb-tc" id="gb-tc-04"></span></button>
              <button type="button" role="tab" class="gb-tab" data-tab="05" aria-selected="false"><i>05</i>Athugasemd<svg class="gb-lock" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-label="innri"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></button>
              <button type="button" role="tab" class="gb-tab" data-tab="06" aria-selected="false" title="Fyrri reikningar þessa verkstaðar — mánuður, upphæð, greiðslustaða, skjölin"><i>06</i>Fyrri reikningar<span class="gb-tc" id="gb-tc-06"></span><span class="gb-tdot" id="gb-tdot-06" title="Ógreiddur reikningur eldri en 30 daga" hidden></span></button>
              <b class="gb-tsum" id="gb-tsum"></b>
            </div>
          <section class="gb-sec" data-sec="02">
            <div class="gb-sec-h"><span class="boss-plate">02</span><span class="gb-sec-t">Tími &amp; akstur</span><span class="gb-sec-sub" id="gr-sub-02"></span><b class="gb-sec-sum" id="gr-sum-02"></b><span class="gb-caret">›</span></div>
            <div class="gb-sec-b">
          <div class="gb-hours">
            <div class="gb-hstrip" id="gr-hstrip"><svg class="gb-hs-i" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span id="gr-hstrip-t">Ber saman við tímabók…</span><button type="button" id="gr-fill-hours" class="gr-btn" title="Fylla dagvinnu/yfirvinnu úr tímabók (yfirvinna eftir ${r.evThreshold} klst/dag${r.lunch>0?' — '+r.lunch+' klst hádegismatur frádreginn':''}; helgar (lau/sun) allar yfirvinna)">Samræma við tímabók</button></div>
            <div class="gb-hrow gb-hhead"><span></span><span>Klst</span><span>Kr/klst</span><span class="r">Samtals</span></div>
            <div class="gb-hrow"><b>Dagvinna</b><input class="gb-h" type="text" inputmode="decimal" id="gr-dvh" value="${String(dvH).replace('.',',')}"><input type="text" inputmode="decimal" id="gr-dvr" value="${fmtInn(dvR)}"><span class="gb-hsum" id="gr-dv-sum">—</span></div>
            <div class="gb-hrow"><b>Yfirvinna${r.evOk?'':'<span style="font-size:10px;color:var(--warn);font-weight:400"> — ekki leyfð</span>'}</b><input class="gb-h" type="text" inputmode="decimal" id="gr-evh" value="${String(evH).replace('.',',')}"${r.evOk?'':' title="Yfirvinna ekki leyfð samkvæmt verðskrá"'}><input type="text" inputmode="decimal" id="gr-evr" value="${fmtInn(evR)}"${r.evOk?'':' disabled'}><span class="gb-hsum" id="gr-ev-sum">—</span></div>
            <div class="gb-hrow gb-akstur"><b>Akstur</b><label class="gb-unit"><input type="number" id="gr-km" value="${km}" step="10"><span>km × ${r.km}</span></label><label class="gb-unit"><input type="number" id="gr-ferd" value="${fr}" step="1"><span>ferðir × ${fmt(r.ferd)}</span></label><span class="gb-hsum" id="gr-akstur-sum">0</span></div>
            <div class="gb-hrow gb-gjald" title="Sér akstursgjald á þennan reikning — fast gjald í kr án vsk, til viðbótar við km og ferðir"><b>Akstursgjald</b><input type="text" inputmode="decimal" id="gr-gjald" value="${gj?fmtInn(gj):''}" placeholder="0"><span style="font-size:11px;color:var(--muted)">sér gjald · kr án vsk</span><span class="gb-hsum" id="gr-gjald-sum">${gj?fmt(gj):'—'}</span></div>
            <div class="gb-yf" id="gr-yf-row" title="Þegar hakað er reiknar tímabókin yfirvinnu á hvern starfsmann: tímar umfram þröskuldinn þann dag færast á yfirvinnu-taxta">
              <input type="checkbox" id="gr-yf-on">
              <label for="gr-yf-on" style="cursor:pointer">Reikna yfirvinnu af tímabók — tímar umfram</label>
              <input type="text" inputmode="decimal" id="gr-yf-thr" value="8">
              <label for="gr-yf-on" style="cursor:pointer">klst/dag hjá hverjum starfsmanni</label>
            </div>
            <div id="gr-dvh-sync" hidden>—</div><div id="gr-evh-sync" hidden></div>
          </div>
          <div class="gr-tbk" id="gr-tbk-panel">
            <div class="gr-tbk-head">
              <span class="gr-tbk-title">🕒 Tímaskýrsla <span class="gr-tbk-sum" id="gr-tbk-sum">—</span><span class="gb-tv" id="gr-tv-slot"></span></span>
              <span class="gr-tbk-tools">
                <button type="button" class="gr-tbk-ic" id="gr-tbk-add" title="Bæta línu">＋</button>
                <button type="button" class="gr-tbk-ic" id="gr-tbk-refetch" title="Endursækja úr tímaveru.is (hendir handvirkum breytingum)">🔄</button>
                <button type="button" class="gr-tbk-ic" id="gr-tbk-expand" title="Stækka tímaskýrsluna / minnka (Efnislistinn helst sýnilegur)">⤢</button>
                <button type="button" class="gr-tbk-ic" id="gr-tv-btn" title="Tímavera-skjáskot: frumtímarnir úr Tímaveru til að sannreyna — eitt per mánuð, innra viðhengi, sendist aldrei">🖼</button><input type="file" id="gr-tv-file" accept="image/*" style="display:none">
              </span>
            </div>
            <div class="gr-tbk-body" id="gr-tbk-body"><div class="gr-tbk-empty">Sæki tímafærslur…</div></div>
          </div>
            </div>
          </section>
          <section class="gb-sec" data-sec="03">
            <div class="gb-sec-h"><span class="boss-plate">03</span><span class="gb-sec-t">Efni</span><span class="gb-sec-sub" id="gr-sub-03"></span><b class="gb-sec-sum" id="gr-sum-03"></b><span class="gb-caret">›</span></div>
            <div class="gb-sec-b">
          ${(redderTotal>0||((REDDER[`${name}|${month}`]||{}).lines||[]).length)?`<div class="gr-redder-note gb-redder" id="gr-redder-box"><span class="k">Redder innkaup þennan mánuð</span><b class="v">${fmt(redderTotal)} kr</b><span class="d">án vsk · innkaupsverð eftir afslátt · smávara fellur undir smáhlutagjald</span><button type="button" class="gb-redder-open" id="gr-redder-open" title="Opna Redder-innkaup mánaðarins (Efniskostnaður)">Sýna innkaup ›</button><div class="gb-redder-lines" id="gr-redder-lines"></div><div class="gb-redder-warn" id="gr-redder-warn" hidden></div></div>`:''}
          ${fieldBoxHtml()}
          ${kragaBoxHtml()}
          <div class="gb-mhead"><span>Vara</span><span>Söluverð</span><span>Magn</span><span class="r">Samtals</span><span></span></div>
          <div id="gr-mats"></div>
          <div class="gr-mat-add">${matSelect} <button type="button" id="gr-mat-custom" class="gr-btn" title="Bæta við handvirkri efnislínu">✎ Sérlína</button></div>
            </div>
          </section>
          <section class="gb-sec" data-sec="04">
            <div class="gb-sec-h"><span class="boss-plate">04</span><span class="gb-sec-t">Gjöld &amp; verð</span><span class="gb-sec-sub" id="gr-sub-04"></span><b class="gb-sec-sum" id="gr-sum-04"></b><span class="gb-caret">›</span></div>
            <div class="gb-sec-b">
          <label class="gb-check"><input type="checkbox" id="gr-stadf" ${stadfOn?'checked':''}><span class="n">Staðfesting brunaþéttinga <small>fast · einu sinni</small></span><b class="a" id="gr-stadf-amt">${fmt(GR_STADF)}</b></label>
          <label class="gb-check"><input type="checkbox" id="gr-sma-on" ${smaOn?'checked':''}><span class="n">Smáhlutagjald <small id="gr-sma-hint">${r.sma} kr × klst (dv + ev) · sjálfvirkt</small></span><b class="a" id="gr-sma-amt">—</b></label>
          <div class="gb-r2 gb-price">
            <div class="gr-f"><label>Afsláttur af öllum reikningnum</label><label class="gb-unit" title="t.d. 10 = 10% — birtist sem lína á reikningnum"><input type="text" inputmode="decimal" id="gr-disc" value="${escapeAttr(String(discPct))}" placeholder="0"><span>% · birtist sem lína</span></label></div>
            <div class="gr-f"><label>Fast verð m/vsk</label><label class="gb-unit" title="Ef sett — yfirríður útreiknað verð (samningsverð með vsk)"><input type="text" inputmode="numeric" id="gr-fix" value="${escapeAttr(fixedTotal>0?fmtInn(Math.round(fixedTotal)):'')}" placeholder="—"><span>t.d. samningsverð</span></label></div>
          </div>
            </div>
          </section>
          <section class="gb-sec" data-sec="05">
            <div class="gb-sec-h"><span class="boss-plate">05</span><span class="gb-sec-t">Athugasemd</span><span class="gb-sec-sub" id="gr-sub-05">innri — birtist ekki á skýrslu</span><b class="gb-sec-sum" id="gr-sum-05"></b><span class="gb-caret">›</span></div>
            <div class="gb-sec-b">
          <div class="gr-st gb-notes-st-row">Athugasemd <span style="font-weight:400;color:var(--muted-2)">(innri — birtist EKKI á skýrslu/PDF)</span><button type="button" class="gb-notes-grow" id="gr-notes-grow" title="Stækka reitinn til að sjá allt sem er í honum">⤢</button></div>
          <div class="gr-f gb-notes-wrap"><textarea id="gr-notes" rows="2" placeholder="Innri minnispunktur — fer hvorki á reikning né PDF. Límdu skjáskot hér (Ctrl+V).">${escapeHtml(notes)}</textarea></div>
          <div class="gb-notes-tools"><span class="hint">Límdu skjáskot beint í reitinn (Ctrl+V / ⌘V, „Líma" á síma), dragðu það inn eða</span><button type="button" class="gb-notes-btn" id="gr-notes-img-btn" title="Velja mynd úr tölvu/síma — vistast sem innra viðhengi">📷 Bæta við mynd</button><input type="file" id="gr-notes-img-file" accept="image/*" multiple hidden><span class="gb-notes-st" id="gr-notes-st"></span></div>
          <div class="gb-notes-imgs" id="gr-notes-imgs"></div>
            </div>
          </section>
          <section class="gb-sec" data-sec="06">
            <div class="gb-sec-h"><span class="boss-plate">06</span><span class="gb-sec-t">Fyrri reikningar</span><span class="gb-sec-sub" id="gr-sub-06">allir mánuðir þessa verkstaðar nema sá opni</span><b class="gb-sec-sum" id="gr-sum-06"></b><span class="gb-caret">›</span></div>
            <div class="gb-sec-b"><div class="gb-saga" id="gr-saga"><div class="gb-saga-bidur">Sæki…</div></div></div>
          </section>
          </div>
        </div>
        <div class="gr-prev"><div class="gb-prev-h"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h6"/></svg><span>Reikningur · forskoðun</span></div><div class="gr-doc" id="gr-doc"></div></div>
        <div class="gr-actions">
          <div class="gb-fl">
            <button class="gr-btn" id="gr-vidhengi" type="button" title="Hengja skjal við mánuðinn sem FER MEÐ skýrslu/kröfu — t.d. uppgjörsskjal sem er reikningurinn fyrir verkið (PDF, mynd, xlsx … allt að 4 MB)"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/></svg>Viðhengi</button><input type="file" id="gr-vidhengi-file" style="display:none">
            <button class="gr-btn" id="gr-innra" type="button" title="Skrá sem er BARA fyrir okkur (mynd, PDF, hvað sem er, allt að 4 MB) — vistast með mánuðinum en sendist ALDREI með skýrslu eða kröfu"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>Innra viðhengi</button><input type="file" id="gr-innra-file" style="display:none">
            <button class="gr-btn" id="gr-timabok" type="button" title="Prenta tímabók (mæting starfsmanna) til að senda með reikningi"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>Tímabók</button>
            ${reviewOn ? `<button class="gr-btn" id="gr-confirm" type="button" style="background:var(--green);border-color:var(--green);color:#fff" title="Vista breytingarnar OG staðfesta yfirferðina — skrifstofan sér grænt „👔 Staðfest" á Kröfu yfirliti">✓ Staðfesta</button>
            <button class="gr-btn" id="gr-revert" type="button" style="border-color:var(--red-dark);color:var(--red-dark)" title="Afturkalla ALLAR breytingar úr þessari opnun (líka vistaðar) — drögin fara aftur í það sem þau voru þegar formið opnaðist">↶ Hætta við</button>` : ''}
            <span id="gr-save-st"></span>
          </div>
          <div class="gb-fr">
            <button class="gr-btn" id="gr-print" type="button" hidden>Prenta</button>
            <button class="gr-btn" id="gr-vinnuskjal" type="button" title="Vinnuskjal — efnislistinn OG tímaskýrslan á sama blaði, þjappað á eina A4-síðu" hidden>Vinnuskjal</button>
            <button class="gr-btn gb-obs" id="gr-savepdf" type="button" title="Vista sem PDF (geymt á Supabase, engin innskráning) — birtist neðst í „Vistuð PDF-skjöl" til að opna/sækja/senda">PDF</button>
            <button class="gr-btn gb-obs" id="gr-pdf2" type="button" title="Vista EITT PDF: Efnislisti á síðu 1 og Tímaskýrsla á síðu 2 (geymt á Supabase, birtist í „Vistuð PDF-skjöl")">PDF + tímaskýrsla</button>
            <button class="gr-btn" id="gr-close2" type="button">Loka</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(bg);
    // ── Óvistaðar breytingar (Agnar 03.09.2026: „passa upp á alla vistun") ────────
    // Ritillinn vistar EKKI sjálfkrafa. Áður sagði hausinn „vistað HH:MM" áfram þótt
    // reitum væri breytt eftir vistun, og „Loka" henti breytingunum þegjandi. Nú:
    // hver breyting kveikir „óvistað" á LED-inu, lokun spyr, og vafrinn varar við
    // við endurhleðslu. Tímaskýrslu-panellinn vistar sig sjálfur og telst ekki hér.
    let grDirty = false;
    const grMarkDirty = () => {
      if(grDirty) return;
      grDirty = true;
      const hs = document.getElementById('gr-hd-status'), ht = document.getElementById('gr-hd-status-t');
      if(hs && ht){ hs.classList.add('unsaved'); ht.textContent = 'óvistað — ýttu á 💾 Vista'; }
    };
    bg.addEventListener('input', e => { if(e.target.closest('#gr-tbk-panel')) return; if(e.target.matches('input,textarea,select')) grMarkDirty(); });
    bg.addEventListener('change', e => { if(e.target.closest('#gr-tbk-panel')) return; if(e.target.matches('input,textarea,select')) grMarkDirty(); });
    const grBeforeUnload = e => { if(!grDirty) return; e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', grBeforeUnload);
    const close = (force) => {
      if(grDirty && force !== true && !confirm('Óvistaðar breytingar á Efnislistanum tapast ef þú lokar núna.\n\nÝttu á „Hætta við" og svo 💾 Vista til að halda þeim.\n\nLoka samt?')) return;
      window.removeEventListener('beforeunload', grBeforeUnload);
      bg.remove();
      // Skila notandanum þangað sem hann opnaði Efnislistann (t.d. Kröfu yfirlit) svo
      // „Loka"/„×" skilji hann ekki eftir á Gerð Reikninga. grReturnTo er aðeins sett
      // þegar opnað er af öðrum flipa (grOpenWorksite) — annars stöndum við kyrr hér.
      if(state.ui && state.ui.grReturnTo){
        const rt = state.ui.grReturnTo; state.ui.grReturnTo = null;
        state.ui.activeTab = rt; save(); render();
      }
    };
    bg.addEventListener('click', e=>{ if(e.target===bg) close(); });
    document.getElementById('gr-close').onclick = () => close();
    document.getElementById('gr-close2').onclick = () => close();
    // Frá/Til: 📅 opnar native dagsetningarval (skilar dd.mm.áááá); snyrtir reitinn við blur.
    bg.querySelectorAll('.gr-datepick').forEach(b=>{
      b.onclick = () => {
        const t = document.getElementById(b.dataset.for); if(!t) return;
        const p = document.createElement('input'); p.type = 'date'; p.value = ymd(t.value) || '';
        p.style.cssText = 'position:fixed;left:-9999px;opacity:0'; document.body.appendChild(p);
        p.addEventListener('change', () => { if(p.value) t.value = dmy(p.value); p.remove(); }, { once:true });
        try{ p.showPicker(); }catch(_){ p.remove(); }
      };
    });
    ['gr-fra','gr-til'].forEach(id => { const t = document.getElementById(id); if(t) t.addEventListener('blur', () => { const iso = ymd(t.value); if(iso) t.value = dmy(iso); }); });
    checkTimabokSync(name, month, dvH, evH, grPeriodQS);
    // 16.11.2026: vistuð upphæð draganna ≠ það sem ritillinn reiknar úr reitunum → sagt strax við opnun, svo „Vista" breyti
    // ekki upphæð þegjandi (úttekt: Sómi vistað 240.000 en ritill 140.978; Sogavegur 92 vistað 1 kr en ritill 884.144).
    if(d && Number(d.total_m_vsk) > 0) setTimeout(() => { try{
      const st0 = document.getElementById('gr-save-st'); if(!st0 || st0.textContent) return;
      const vist = Math.round(Number(d.total_m_vsk)), reikn = Math.round(Number(compute().displayTotal) || 0);
      if(Math.abs(vist - reikn) > 2) st0.innerHTML = '<span style="color:var(--warn);font-weight:600" title="Upphæðin sem er vistuð á drögunum stemmir ekki við það sem reitirnir hér gefa. Vista skrifar töluna sem ritillinn reiknar.">ATH: vistuð drög ' + fmt(vist) + ' kr — ritillinn reiknar ' + fmt(reikn) + ' kr</span>';
    }catch(_){} }, 1800);
    document.getElementById('gr-manual-btn').onclick = () => {
      const m = document.getElementById('gr-manual');
      const show = m.style.display === 'none';
      m.style.display = show ? '' : 'none';
      document.getElementById('gr-manual-btn').classList.toggle('gr-btn-primary', show);
      if(show) document.getElementById('gr-kt').focus();
    };

    // ----- materials editable list -----
    const $mats = document.getElementById('gr-mats');
    function matRow(m){
      const div = document.createElement('div');
      div.className = 'gr-mat-line';
      div.dataset.cost = Number(m.cost)||0;  // Redder buy-in unit cost (0 = manual/unknown)
      div.innerHTML = `<input class="m-label" placeholder="Lýsing" value="${escapeAttr(m.label||'')}">
        <input class="m-price" type="number" placeholder="verð" value="${m.price||''}" step="1">
        <input class="m-qty" type="number" placeholder="magn" value="${m.qty||''}" step="1">
        <span class="m-sum">—</span><button class="gr-mat-del" type="button" title="Eyða">×</button>
        <div class="m-warn" hidden></div>`;
      div.querySelector('.gr-mat-del').onclick = () => { div.remove(); draw(); };
      div.querySelectorAll('input').forEach(i=> i.addEventListener('input', () => { updateWarn(div); draw(); }));
      updateWarn(div);
      return div;
    }
    // Warn when the price we charge is below what we paid Redder (margin loss).
    function updateWarn(div){
      const cost = Number(div.dataset.cost)||0;
      const price = Number(div.querySelector('.m-price').value)||0;
      const $w = div.querySelector('.m-warn');
      if(cost>0 && price>0 && price < cost){
        $w.hidden = false;
        $w.textContent = `⚠ Söluverð (${fmt(price)}) er lægra en innkaup hjá Redder (${fmt(cost)} kr/stk)`;
      } else { $w.hidden = true; $w.textContent=''; }
    }
    function addMat(m){ $mats.appendChild(matRow(m||{label:'',price:0,qty:0,cost:0})); }
    mats.forEach(addMat);
    document.getElementById('gr-mat-pick').onchange = (e)=>{
      const v = e.target.value; if(!v) return;
      const [label, price] = v.split('|');
      addMat({label, price:Number(price)||0, qty:1, cost:0}); e.target.value=''; draw();
    };
    // Custom (handvirkt) material line: blank label/price/qty the user fills in.
    const $custBtn = document.getElementById('gr-mat-custom');
    if($custBtn) $custBtn.onclick = ()=>{
      addMat({label:'', price:0, qty:1, cost:0}); draw();
      const last = $mats.querySelector('.gr-mat-line:last-child .m-label'); if(last) last.focus();
    };
    // 🏢 Viðskiptavinurinn (16.10.2026, Agnar: „ýta á viðskiptavininn og komast inn á page"): opnar Viðskiptavinir-flipann
    // með greiðandann valinn. Glugginn lokast; óvistuð drög spyrja fyrst.
    { const cb = document.getElementById('gr-cust-open'); if(cb) cb.onclick = () => {
        const nafn = String(((document.getElementById('gr-cust')||{}).value || cust || '')).trim(); if(!nafn) return;
        const st = document.getElementById('gr-hd-status');
        if(st && st.classList.contains('unsaved') && !confirm('Drögin eru óvistuð og glugginn lokast. Opna viðskiptavininn samt?')) return;
        (window.__bhOpna = window.__bhOpna || {}).nafn = nafn;
        try{ close(); }catch(_){}
        try{ window.state.ui.activeTab = 'vidskiptavinir'; save({nav:true}); render(); }catch(_){ location.hash = '#vidskiptavinir'; }
      }; }
    // ➕ Redder-lína í efnislistann: Verðskrár-samsvörun á söluverði, annars sérlína á innkaupsverði (Agnar breytir verðinu).
    { const rb = document.getElementById('gr-redder-box'); if(rb) rb.addEventListener('click', e => {
        const one = e.target.closest('.gb-redder-add'), all = e.target.closest('.gb-redder-add-all'); if(!one && !all) return;
        const rd0 = REDDER[`${name}|${month}`] || {lines:[]};
        const lines = all ? (rb.__vantar || []) : [rd0.lines[Number(one.dataset.ri)]].filter(Boolean);
        for(const l of lines){ const m = matchVerdskra(l.label); addMat({ label: m ? m.label : l.label, price: m ? m.price : (l.cost||0), qty: l.qty||1, cost: l.cost||0 }); }
        if(lines.length) draw();
      }); }

    function gatherMats(){
      const out = [];
      $mats.querySelectorAll('.gr-mat-line').forEach(row=>{
        const label = row.querySelector('.m-label').value.trim();
        const price = Number(row.querySelector('.m-price').value)||0;
        const qty = Number(row.querySelector('.m-qty').value)||0;
        const cost = Number(row.dataset.cost)||0;
        if(!label && !qty) return;
        out.push({ label, price, qty, cost, total: Math.round(price*qty) });
      });
      return out;
    }
    // Tolerant number parse — accepts comma OR dot decimals, optional thousands
    // dots, stray spaces/letters. Same result on every computer regardless of
    // the OS locale (the old type="number" inputs behaved differently per locale).
    const parseNum = v => {
      let s = String(v==null?'':v).trim().replace(/\s/g,'');
      if(s.indexOf(',')>-1 && s.indexOf('.')>-1) s = s.replace(/\./g,'').replace(',','.'); // 1.234,5 -> 1234.5
      else if(s.indexOf(',')===-1 && /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g,''); // 9.951 / 1.764.014 -> þúsundapunktar (16.10.2026)
      else s = s.replace(',','.');                                                          // 168,5   -> 168.5
      s = s.replace(/[^0-9.\-]/g,'');
      const n = parseFloat(s); return isFinite(n)?n:0;
    };
    const numv = id => { const el=document.getElementById(id); return el?parseNum(el.value):0; };

    function compute(){
      const dvH=numv('gr-dvh'),dvR=numv('gr-dvr'),evH=numv('gr-evh'),evR=numv('gr-evr');
      const km=numv('gr-km'),fr=numv('gr-ferd'),gj=document.getElementById('gr-gjald')?numv('gr-gjald'):0;
      const stadf = document.getElementById('gr-stadf').checked ? GR_STADF : 0;
      const smaH = dvH + evH;                 // smáhlutagjald á dagvinnu OG yfirvinnu
      const sma = (document.getElementById('gr-sma-on') && !document.getElementById('gr-sma-on').checked) ? 0 : Math.round(r.sma * smaH);
      const matLines = gatherMats();
      const matSum = matLines.reduce((a,m)=>a+m.total,0);
      const dvAmt=dvR*dvH, evAmt=evR*evH, kmAmt=km*r.km, frAmt=fr*r.ferd, gjAmt=Math.round(gj);
      const net0 = dvAmt+evAmt+kmAmt+frAmt+gjAmt+sma+stadf+matSum;
      const discPct = Math.max(0, Math.min(100, (function(){ const el=document.getElementById('gr-disc'); return el?parseNum(el.value):0; })()));
      const disc = discPct>0 ? Math.round(net0*discPct/100) : 0;
      const fixedEl = document.getElementById('gr-fix');
      const fixed = fixedEl ? parseNum(fixedEl.value) : 0;
      /* 15.10.2026 — FAST VERÐ SKILDI LIÐINA EFTIR.
       * Áður vék aðeins heildin fyrir fasta verðinu (`displayTotal`), en `net`
       * og `vsk` héldu áfram að vera línusumman. Prentleiðin les öll þrjú beint
       * úr vistuðu reitunum (sjá ~10897), svo reikningurinn stangaðist á við
       * sjálfan sig: Stangarhyl 3 og 3A júlí 2026 bar liði 1.270.137 + 304.833
       * = 1.574.970 en heild 1.250.000 — 324.970 kr sem gengu ekki upp.
       * Nú ræður fasta verðið ÖLLUM þremur: net = heild/1,24 og vsk er
       * mismunurinn, svo liðirnir leggjast alltaf í heildina upp á krónu.
       *
       * Og heildin er námunduð í heilar krónur í báðum greinum. `net0` er
       * fleytitala (klst × taxti), svo 28 af 37 lifandi drögum báru aura í
       * total_m_vsk — ISK ber enga aura og nákvæmur samanburður við Payday
       * féll á því. */
      let net, vsk, total;
      if (fixed > 0) {
        total = Math.round(fixed);
        net   = Math.round(total / (1 + r.vsk/100));
        vsk   = total - net;
      } else {
        net   = Math.round(net0 - disc);
        vsk   = Math.round(net * r.vsk/100);
        total = net + vsk;
      }
      const displayTotal = total;
      return {dvH,dvR,evH,evR,km,fr,gj,stadf,sma,matLines,matSum,dvAmt,evAmt,kmAmt,frAmt,gjAmt,net0,discPct,disc,net,vsk,total,fixed,displayTotal};
    }

    function draw(){
      const c = compute();
      document.getElementById('gr-sma-hint').textContent = (document.getElementById('gr-sma-on') && !document.getElementById('gr-sma-on').checked) ? 'Sleppt — ekki á reikningi' : `${r.sma} × ${(c.dvH+c.evH).toFixed(1)} (dv+ev) = ${fmt(c.sma)} kr`;
      const kr = n => fmt(n)+' kr.';
      const ws = document.getElementById('gr-ws').value.trim();
      const fra = ymd(document.getElementById('gr-fra').value), til = ymd(document.getElementById('gr-til').value);
      const pCust = document.getElementById('gr-cust').value.trim();
      const pKt   = (document.getElementById('gr-kt')   || {}).value ? document.getElementById('gr-kt').value.trim()   : '';
      const pAddr = (document.getElementById('gr-addr') || {}).value ? document.getElementById('gr-addr').value.trim() : '';
      const pTilv = ((document.getElementById('gr-tilv') || {}).value || '').trim();
      const payerBlock = (pCust||pKt||pAddr||pTilv)
        ? `<div class="gr-doc-cust">${escapeHtml(pCust)}${pKt?`<br>kt. ${escapeHtml(pKt)}`:''}${pAddr?`<br>${escapeHtml(pAddr)}`:''}${pTilv?`<br>Tilvísun: ${escapeHtml(pTilv)}`:''}</div>` : '';
      const pVegna = ((document.getElementById('gr-vegna') || {}).value || '').trim();
      const vegnaBlock = pVegna ? `<div class="gr-doc-vegna"><b>Vegna:</b> ${escapeHtml(pVegna)}</div>` : '';
      const row = (l,p,m,tot,md) => `<tr><td class="l">${escapeHtml(l)}</td><td class="p">${p!=null?kr(p):''}</td><td class="m">${m!=null&&m!==''?m:''}</td><td class="t">${kr(tot)}</td></tr>`;
      let matRows = c.matLines.filter(m=>m.qty>0||m.total>0).map(m=>row(m.label, m.price, (m.qty%1?m.qty.toFixed(2):String(m.qty)), m.total)).join('');
      if(!matRows) matRows = '';
      const notes = document.getElementById('gr-notes').value.trim();
      document.getElementById('gr-doc').innerHTML = `
        <div class="gr-doc-top">
          <img src="${escapeAttr(getLogo())}" class="gr-doc-logo" alt="" onerror="this.style.display='none'">
          <div class="gr-doc-sub">Verðskrá / tilboð</div>
        </div>
        <div class="gr-doc-meta"><div>${(()=>{const _dm=document.getElementById('gr-datemode'),_dt=document.getElementById('gr-datetext');return (_dm&&_dm.checked&&_dt&&(_dt.value||'').trim())?escapeHtml((_dt.value||'').trim()):(dmy(fra)+' til '+dmy(til));})()}</div><div class="gr-doc-ws">${escapeHtml(ws)}</div>${payerBlock}${vegnaBlock}</div>
        <table class="gr-efni">
          <thead><tr><td></td><td class="p">Án vsk</td><td class="m">Magn</td><td class="t">Samtals</td></tr></thead>
          <tbody>
            ${c.dvH>0?row('Dagvinna', c.dvR, c.dvH.toFixed(2).replace('.',','), c.dvAmt):''}
            ${c.evH>0?row('Yfirvinna', c.evR, c.evH.toFixed(2).replace('.',','), c.evAmt):''}
            ${(c.km>0||c.fr>0||c.gj>0)?'<tr class="sec"><td colspan="4">Akstur</td></tr>':''}
            ${c.km>0?row('Ekinn km.', r.km, c.km, c.kmAmt):''}
            ${c.fr>0?row('Ekinn ferð', r.ferd, c.fr, c.frAmt):''}
            ${c.gj>0?row('Akstursgjald', c.gj, '1', c.gjAmt):''}
            ${matRows?'<tr class="sec"><td colspan="4">Efni</td></tr>'+matRows:''}
            ${(c.sma>0||c.stadf>0)?'<tr class="sec"><td colspan="4">Aukagjöld</td></tr>':''}
            ${c.sma>0?row('Smáhlutagjald = hanskar, þurrkur o.fl.', r.sma, (c.dvH+c.evH).toFixed(2).replace('.',','), c.sma):''}
            ${c.stadf>0?row('Staðfesting brunaþéttinga', GR_STADF, '1', c.stadf):''}
            ${c.disc>0?`<tr><td class="l">Afsláttur (${c.discPct%1?c.discPct.toFixed(1):c.discPct}%)</td><td class="p"></td><td class="m"></td><td class="t">−${kr(c.disc)}</td></tr>`:''}
            <tr class="sub"><td colspan="3">Samtals án vsk</td><td class="t">${kr(c.net)}</td></tr>
            <tr class="sub"><td colspan="3">Vsk (${r.vsk}%)</td><td class="t">${kr(c.vsk)}</td></tr>
            <tr class="grand"><td colspan="3">Samtals með vsk${c.fixed>0?' <span style="font-size:10px;background:var(--warn-bg);color:var(--warn);padding:1px 5px;border-radius:3px;font-weight:normal">fast verð</span>':''}</td><td class="t">${kr(c.displayTotal)}</td></tr>
          </tbody>
        </table>
        `;
      if(bg.__bossSums) bg.__bossSums();
    }
    document.querySelectorAll('.gr-form input, .gr-form textarea').forEach(el=>{ el.addEventListener('input', draw); el.addEventListener('change', draw); });
    ['gr-dvr','gr-evr','gr-gjald','gr-fix'].forEach(id => { const el = document.getElementById(id); if(!el) return;
      el.addEventListener('blur', () => { if(!String(el.value).trim()) return; const v = parseNum(el.value); const t = fmtInn(id === 'gr-fix' ? Math.round(v) : v); if(el.value !== t) el.value = t; }); });
    draw();
    // ── Boss-útlit (03.09.2026): KPI-slab, kaflasummur 01–05, ATHUGA-kassi, símaflipar,
    //    fellanlegir kaflar og 🖼 Tímavera-skjáskot. Hangir á draw() gegnum bg.__bossSums.
    (function bossWire(){
      const modal = bg.querySelector('.gr-modal'); const mob = () => window.matchMedia('(max-width:860px)').matches;
      bg.querySelectorAll('.gb-sec').forEach(sec => {
        if(mob() && !['02','03'].includes(sec.dataset.sec)) sec.classList.add('collapsed');
        sec.querySelector('.gb-sec-h').addEventListener('click', e => { if(e.target.closest('button,input,select,textarea,a,label')) return; sec.classList.toggle('collapsed'); });
      });
      bg.querySelectorAll('.gb-tabs [data-gbtab]').forEach(b => b.addEventListener('click', () => {
        bg.querySelectorAll('.gb-tabs [data-gbtab]').forEach(x => x.classList.toggle('active', x === b));
        modal.classList.toggle('show-prev', b.dataset.gbtab === 'prev');
      }));
      const K = id => document.getElementById(id);
      // 16.10.2026 (Verkefnaspjald Agnars): Redder-innkaup verksins í Efni-flipanum. Lína telst „í lista" ef heiti hennar
      // (eða Verðskrár-samsvörun þess) finnst meðal efnislínanna. Viðvörun þegar línu vantar eða efni á reikningi er
      // lægra en innkaupin. Teiknað úr bossSums() svo kassinn fylgi hverri breytingu á listanum. Skilar fjölda viðvarana.
      const rdNorm = v => String(v||'').toLowerCase().replace(/\s+/g,' ').trim();
      function redderBox(c){
        const box = K('gr-redder-box'); const rd0 = REDDER[`${name}|${month}`]; if(!box || !rd0) return 0;
        const lines = rd0.lines || [];
        // Lína telst í listanum ef heiti hennar, Verðskrár-samsvörun þess, eða Verðskrár-samsvörun efnislínu ber saman —
        // eldri Redder-forútfyllingar bera innkaupaheitið (t.d. „Eldv. Málning ISO14001 Hvítt") en ekki Verðskrár-heitið.
        const lifandi = (c.matLines||[]).filter(m => m.qty > 0 || m.total > 0);
        const inList = new Set(lifandi.map(m => rdNorm(m.label)));
        const inVerd = new Set(lifandi.map(m => { const v = matchVerdskra(m.label); return v ? rdNorm(v.label) : ''; }).filter(Boolean));
        const vantar = lines.filter(l => { const m = matchVerdskra(l.label); const a = rdNorm(l.label), b = m ? rdNorm(m.label) : ''; return !(inList.has(a) || (b && (inList.has(b) || inVerd.has(b)))); });
        const L = K('gr-redder-lines');
        if(L){
          const html = lines.length ? lines.map((l, i) => { const m = matchVerdskra(l.label); const miss = vantar.includes(l);
            return '<div class="rl' + (miss ? ' miss' : '') + '"><span class="n">' + escapeHtml(l.label) + (m && rdNorm(m.label) !== rdNorm(l.label) ? '<small> → ' + escapeHtml(m.label) + '</small>' : '') + '</span><span class="q">× ' + String(l.qty||0).replace('.', ',') + '</span><span class="u">' + fmt(l.cost||0) + ' kr/ein</span><b class="a">' + fmt(Math.round((l.cost||0)*(l.qty||0))) + ' kr</b>' + (miss ? '<button type="button" class="gb-redder-add" data-ri="' + i + '" title="Setja línuna í efnislistann (söluverð Verðskrár ef hún finnst þar, annars innkaupsverð)">➕</button>' : '<span class="ok" title="Í efnislistanum">✓</span>') + '</div>'; }).join('')
            : '<div class="rl dim">Engar vörulínur í Redder-reikningnum — aðeins samtalan.</div>';
          if(L.innerHTML !== html) L.innerHTML = html;
        }
        const warns = [];
        if(vantar.length) warns.push('⚠ ' + vantar.length + (vantar.length === 1 ? ' Redder-lína er skráð á þetta verk en er ekki í efnislistanum' : ' Redder-línur eru skráðar á þetta verk en eru ekki í efnislistanum'));
        if((rd0.an_vsk||0) > 0 && c.matSum < (rd0.an_vsk||0)) warns.push('⚠ Efni á reikningi (' + fmt(c.matSum) + ' kr) er lægra en Redder-innkaupin (' + fmt(rd0.an_vsk) + ' kr)');
        const W = K('gr-redder-warn');
        if(W){ const html = warns.map(w => '<div>' + escapeHtml(w) + '</div>').join('') + (vantar.length ? '<button type="button" class="gb-redder-add-all">➕ Setja ' + (vantar.length === 1 ? 'línuna' : 'allar ' + vantar.length + ' línurnar') + ' í listann</button>' : ''); if(W.innerHTML !== html) W.innerHTML = html; W.hidden = !warns.length; }
        box.classList.toggle('warn', warns.length > 0);
        box.__vantar = vantar;
        return warns.length;
      }
      function bossSums(){
        const c = compute();
        const timi = c.dvAmt + c.evAmt + c.kmAmt + c.frAmt + c.gjAmt, gjold = c.sma + c.stadf - c.disc;
        if(K('gr-k-timi')){ K('gr-k-timi').textContent = fmt(timi) + ' kr'; K('gr-k-efni').textContent = fmt(c.matSum) + ' kr'; K('gr-k-gjold').textContent = fmt(gjold) + ' kr'; K('gr-k-net').textContent = fmt(c.net) + ' kr'; K('gr-k-total').textContent = fmt(c.displayTotal) + ' kr'; }
        { const v = K('gb-k-vsk'); if(v) v.textContent = fmt(c.vsk) + ' kr'; const kl = K('gb-k-klst'); if(kl) kl.textContent = String(Math.round((c.dvH + c.evH) * 100) / 100).replace('.', ',') + ' klst'; }
        const S = (n, v) => { const e = K('gr-sum-' + n); if(e) e.textContent = v; };
        S('02', fmt(timi)); S('03', fmt(c.matSum)); S('04', fmt(gjold));
        const sub = (n, v) => { const e = K('gr-sub-' + n); if(e) e.textContent = v; };
        const wsv = (K('gr-ws') || {}).value || '', custv = (K('gr-cust') || {}).value || '';
        sub('01', wsv.trim() + ' · ' + monthLabelStatic(month) + (custv.trim() ? ' · ' + custv.trim() : ' · verkkaupi vantar'));
        const fh = n => String(Math.round((n || 0) * 100) / 100).replace('.', ',');
        // Hlutföll af upphæð án vsk (ósk Agnars 04.09.2026: „sýna prósentuna þarna").
        const pctAf = v => (c.net > 0 && v > 0) ? ' · ' + Math.round((v / c.net) * 100) + '%' : '';
        sub('02', fh(c.dvH) + ' klst dv · ' + fh(c.evH) + ' ev · ' + (c.km || 0) + ' km' + (c.gj > 0 ? ' · gjald ' + fmt(c.gj) : '') + pctAf(c.dvAmt + c.evAmt));
        const SS = (id, v) => { const e = K(id); if(e && e.textContent !== v) e.textContent = v; };
        SS('gr-dv-sum', fmt(c.dvAmt)); SS('gr-ev-sum', fmt(c.evAmt)); SS('gr-akstur-sum', fmt(c.kmAmt + c.frAmt)); SS('gr-gjald-sum', c.gj > 0 ? fmt(c.gjAmt) : '—');
        bg.querySelectorAll('#gr-mats .gr-mat-line').forEach(l => { const p = Number((l.querySelector('.m-price') || {}).value) || 0, q = Number((l.querySelector('.m-qty') || {}).value) || 0; const e = l.querySelector('.m-sum'); const v = p && q ? fmt(p * q) : '—'; if(e && e.textContent !== v) e.textContent = v; });
        const stOn = K('gr-stadf') && K('gr-stadf').checked; SS('gr-stadf-amt', stOn ? fmt(typeof GR_STADF !== 'undefined' ? GR_STADF : 0) : '0');
        const smOn = K('gr-sma-on') && K('gr-sma-on').checked; SS('gr-sma-amt', smOn ? fmt(c.sma) : '0');
        // Tímabókar-strimillinn: ein setning úr sync-textanum sem checkTimabokSync skrifar
        try{ if(typeof yfSpegill === 'function') yfSpegill(); }catch(_){}
        const strip = K('gr-hstrip'), stripT = K('gr-hstrip-t');
        let hoursMis = false;
        if(strip && stripT){
          const dvS = (K('gr-dvh-sync') || {}).textContent || '', evS = (K('gr-evh-sync') || {}).textContent || '';
          const mm = dvS.match(/([0-9][0-9.,]*)\s*klst/); const tb = mm ? mm[1].replace('.', ',') : null; const rk = fh(c.dvH + c.evH);
          const mis = /⚠/.test(dvS) || /⚠/.test(evS);
          const bidur = /Ber saman/.test(dvS);
          hoursMis = mis;
          strip.classList.toggle('warn', mis);
          strip.classList.toggle('ok', !mis && /✓/.test(dvS));
          // gb2: heildin báðum megin og munurinn — samanburðurinn er á heild (sjá checkTimabokSync).
          const f2 = n => (Math.round((Number(n) || 0) * 100) / 100).toFixed(2).replace('.', ',');
          const se = K('gr-dvh-sync'); const tbDv = se && se.dataset.tbdv ? Number(se.dataset.tbdv) : null; const tbEv = se && se.dataset.tbev ? Number(se.dataset.tbev) : 0;
          if(bidur) stripT.textContent = 'Ber saman við tímabók…';
          else if(mis && tbDv != null) stripT.innerHTML = '<b>Tímabók og reikningur stemma ekki</b><span class="gb-hs-d">Tímabók: ' + f2(tbDv + tbEv) + ' klst · Reikningur: ' + f2(c.dvH + c.evH) + ' klst · munur ' + f2(Math.abs(tbDv + tbEv - c.dvH - c.evH)) + ' klst</span>';
          else if(mis) stripT.innerHTML = '<b>Tímabók segir ' + escapeHtml(tb || '?') + ' klst — reikningur ' + rk + '</b>' + (/⚠/.test(evS) ? '<span class="gb-hs-d">Yfirvinna: ' + escapeHtml(evS.replace(/[⚠️]/g,'').replace(/^\s*tímabók:\s*/i,'').trim()) + '</span>' : '');
          else if(/✓/.test(dvS)) stripT.textContent = 'Stemmir við tímabók' + (tbDv != null ? ' · ' + f2(tbDv + tbEv) + ' klst' : (tb ? ' · ' + tb + ' klst' : ''));
          else stripT.textContent = 'Tímabók ekki borin saman';
          const fb = K('gr-fill-hours'); if(fb) fb.style.display = mis ? '' : 'none';
        }
        sub('03', c.matLines.filter(m => m.qty > 0 || m.total > 0).length + ' línur · Redder + Verðskrá' + pctAf(c.matSum));
        sub('04', 'staðf. ' + (c.stadf ? '✓' : '–') + ' · smáhl. ' + (c.sma ? '✓' : '–') + ' · afsl. ' + (c.discPct || 0) + ' % · fast ' + (c.fixed > 0 ? fmt(c.fixed) : '—'));
        sub('05', ((K('gr-notes') || {}).value || '').trim().slice(0, 48) || 'innri — birtist ekki á skýrslu');
        const warns = [];
        // Tímabókar-misræmið birtist EINU sinni — í strimlinum efst í 02 og sem punktur á flipanum
        // (gb2, 15.10.2026). Áður stóð það líka hér í ATHUGA-kassanum.
        bg.querySelectorAll('.gr-mat-line .m-warn').forEach(w => { const t = w.textContent.replace(/⚠/g, '').trim(); if(!t || getComputedStyle(w).display === 'none') return; const row = w.closest('.gr-mat-line'); const nm = ((row && row.querySelector('.m-label') || {}).value || '').replace(/^Eldv\.?\s*/i, '').split(/\s+/).slice(0, 2).join(' '); const nums = t.match(/([0-9][0-9.,]*)[^0-9]+innkaup[^0-9]+([0-9][0-9.,]*)/i); warns.push({ sec: '03', t: nums && nm ? (nm + ': söluverð ' + nums[1] + ' undir innkaupi ' + nums[2]) : t }); });
        const box = K('gr-athuga');
        if(box){ box.classList.toggle('on', warns.length > 0); box.innerHTML = warns.length ? '<div class="t">ATHUGA · ' + warns.length + '</div>' + warns.map(w => '<div class="w" data-sec="' + w.sec + '"><span class="boss-plate" style="font-size:9px">' + w.sec + '</span><span>' + escapeHtml(w.t) + '</span></div>').join('') : ''; }
        const nWarn = warns.length + (hoursMis ? 1 : 0);
        const chip = K('gr-warn-n'); if(chip){ chip.textContent = nWarn ? String(nWarn) : ''; chip.style.display = nWarn ? '' : 'none'; }
        { const td = K('gb-tdot-02'); if(td) td.hidden = !hoursMis;
          SS('gb-tc-03', String(c.matLines.filter(m => m.qty > 0 || m.total > 0).length));
          SS('gb-tc-04', String((c.stadf ? 1 : 0) + (c.sma ? 1 : 0) + (c.discPct > 0 ? 1 : 0) + (c.fixed > 0 ? 1 : 0)));
          const efniPctTs = (c.net > 0 && c.matSum > 0) ? ' · ' + Math.round(100 * c.matSum / c.net) + '%' : ''; // 16.10 Agnar: „sýna 3% inn á efni svona bara fyrir okkur að sjá"
          const ts = { '02': fmt(timi) + ' kr', '03': fmt(c.matSum) + ' kr' + efniPctTs, '04': fmt(gjold) + ' kr', '05': '', '06': '' };
          SS('gb-tsum', ts[bg.__gbTab || '02'] || ''); }
        // 16.10.2026: efnishlutfall (efni / reikningur án vsk) í Samantekt og haus 03; Redder-kassinn + punktur á flipann.
        { const nRd = redderBox(c) || 0;
          const pct = c.net > 0 ? Math.round(100 * c.matSum / c.net) : 0;
          const ke = K('gr-k-efni'); if(ke){ const html = fmt(c.matSum) + ' kr<small class="gb-pct" title="Hlutfall efnis af reikningi án vsk">' + pct + '%</small>'; if(ke.innerHTML !== html) ke.innerHTML = html; }
          // Kragar í Ajour (04.12.2026): stærðir sem vantar í efnið — reiknað af línunum eins og þær standa núna
          const nKr = kragaVantar(c.matLines).length;
          const kbx = K('gr-kraga-box'); if(kbx) kbx.classList.toggle('vantar', nKr > 0);
          const vv = [nRd ? '⚠ Redder' : '', nKr ? '⚠ Kragar úr Ajour vantar' : ''].filter(Boolean).join(' · ');
          sub('03', (c.matSum > 0 ? pct + '% af reikningi án vsk' : '') + (vv ? (c.matSum > 0 ? ' · ' : '') + vv : ''));
          const td = K('gb-tdot-03'); if(td){ td.hidden = !(nRd || nKr); td.title = [nRd ? 'Redder-innkaup stemma ekki við efnislistann' : '', nKr ? 'Kragar úr Ajour eru ekki allir í efninu' : ''].filter(Boolean).join(' · '); } }
      }
      const bossSums0 = bossSums; let bsBusy = false; bossSums = function(){ if(bsBusy) return; bsBusy = true; try{ bossSums0(); } finally { bsBusy = false; } };
      bg.__bossSums = bossSums; bossSums();
      // ===== 06 Fyrri reikningar (16.10.2026, Agnar: „sjá fyrri reikninga þarna / eldri efnislista.. hreyfingarlistann,
      // hvaða mánuður það var, upphæð, hvenær gefinn út og hvort hann er greiddur" + „Dagvinnumagn, efniskostnað og
      // hlutfallsprósentu efnis af heild" + opna skjölin tvö). Heimildir: DRAFTS (invoice_drafts per verkstaður|mánuður),
      // /api/krofur-yfirlit?year= (SAMA greiðsluregla og Kröfu yfirlit: paid = Payday greitt EÐA bankapörun; kredit og
      // afturkallað undanskilið), /api/efnislisti-docs (PDF-skjölin). Payday-reikningur paraður við mánuð á upphæð
      // (±2 kr), annars á gjalddaga innan 60 daga frá mánaðarlokum. Reiknings-PDF: skjal doc_type 'invoice' ef til,
      // annars prentun okkar úr drögunum (printSavedInvoice) — Payday-PDF sjálft er ekki speglað í okkar kerfi.
      const SAGA_MAN = ['Janúar','Febrúar','Mars','Apríl','Maí','Júní','Júlí','Ágúst','September','Október','Nóvember','Desember'];
      const sagaMan = m => { const p = String(m||'').split('-'); return p.length >= 2 ? (SAGA_MAN[+p[1]-1] || p[1]) + ' ' + p[0] : String(m||''); };
      const sagaDags = s => { const x = String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/); return x ? x[3] + '/' + x[2] + '/' + x[1] : ''; };
      const sagaKlst = n => (Math.round((Number(n)||0)*100)/100).toString().replace('.', ',');
      const sagaEfni = d => { if(d && d.materials_total != null) return Number(d.materials_total)||0; const m = Array.isArray(d && d.materials_jsonb) ? d.materials_jsonb : []; return m.reduce((s, x) => s + Math.round((Number(x.price)||0) * (Number(x.qty)||0)), 0); };
      const sagaSS = (id, v) => { const e = K(id); if(e && e.textContent !== v) e.textContent = v; };
      window.__gbKy = window.__gbKy || {};
      async function sagaKrofur(years){
        const ut = [];
        for(const y of years){
          if(!window.__gbKy[y]){ window.__gbKy[y] = fetch('/api/krofur-yfirlit?year=' + y).then(r => r.ok ? r.json() : { rows: [] }).catch(() => ({ rows: [] })); }
          const j = await window.__gbKy[y]; ut.push(...((j && j.rows) || []));
        }
        return ut;
      }
      let sagaSott = false;
      async function teiknaSaga(opts){
        const host = K('gr-saga'); if(!host) return;
        const lett = !!(opts && opts.lett);
        const drogMan = Object.keys(DRAFTS).filter(k => k.startsWith(name + '|')).map(k => k.slice(name.length + 1)).filter(m => m && m !== month);
        const ar = new Set(drogMan.map(m => m.slice(0,4))); ar.add(String(new Date().getFullYear())); if(month) ar.add(month.slice(0,4));
        let krofur = [];
        if(!lett){ host.innerHTML = '<div class="gb-saga-bidur">Sæki greiðslustöðu úr Payday…</div>'; krofur = (await sagaKrofur([...ar])).filter(r => (r.worksite === name || (r.draft_match && r.draft_match.worksite === name)) && !r.cancelled && !r.credit && !r.excluded && !r.dup); }
        // 16.10.2026: r.worksite kemur úr customer_worksite_map eftir NAFNI greiðanda og getur verið annar verkstaður sama
        // greiðanda (Rekstrarfélag Kringlunnar → „Kringlan - Turn" meðan drögin heita „Kringlan"; R-355 ágúst sýndist „Drög · ósent").
        // draft_match (upphæðarpörun þjónsins við drög) telst því líka.
        // Pörun: 1) upphæð (±2 kr) yfir ÖLL drög verkstaðarins, opni mánuðurinn meðtalinn, svo hans reikningur lendi ekki
        // á öðrum mánuði; 2) gjalddagi sem er eftir mánaðarlok og innan 60 daga. Eitt par per reikning.
        const notadar = new Set(); const par = {};
        const allirMan = Object.keys(DRAFTS).filter(k => k.startsWith(name + '|')).map(k => k.slice(name.length + 1)).filter(Boolean).sort((a,b) => b.localeCompare(a));
        for(const m of allirMan){ const d = DRAFTS[name + '|' + m]; const tot = Math.round(Number(d.total_m_vsk)||0); if(!(tot > 0)) continue;
          const inv = krofur.find(r => !notadar.has(r.inv_key) && Math.abs(Math.round(r.amount) - tot) <= 2); if(inv){ notadar.add(inv.inv_key); par[m] = inv; } }
        for(const m of allirMan){ if(par[m]) continue; const [y, mo] = m.split('-').map(Number); const lok = new Date(y, mo, 0);
          const inv = krofur.find(r => { if(notadar.has(r.inv_key) || !r.gjalddagi) return false; const g = new Date(r.gjalddagi); const dagar = (g - lok) / 864e5; return dagar > 0 && dagar <= 60; }); if(inv){ notadar.add(inv.inv_key); par[m] = inv; } }
        const rows = drogMan.sort((a,b) => b.localeCompare(a)).map(m => ({ m, d: DRAFTS[name + '|' + m], inv: par[m] || null }));
        for(const r of krofur){ if(notadar.has(r.inv_key)) continue; const g = String(r.gjalddagi||''); const mm = g ? (Manudir.fyrir(1, g) || '') : (r.month || ''); if(mm && mm !== month) rows.push({ m: mm, d: null, inv: r }); }
        rows.sort((a,b) => b.m.localeCompare(a.m));
        const idag = new Date();
        const stada = r => {
          if(r.inv){ if(r.inv.paid) return { t: 'Greiddur ✓' + (r.inv.greidsla_date ? ' ' + sagaDags(r.inv.greidsla_date) : r.inv.bank_date ? ' ' + sagaDags(r.inv.bank_date) + ' (banki)' : ''), c: 'ok' };
            const dagar = r.inv.gjalddagi ? Math.round((idag - new Date(r.inv.gjalddagi)) / 864e5) : 0;
            return dagar > 0 ? { t: 'Ógreiddur · ' + dagar + ' dag' + (dagar === 1 ? 'ur' : 'ar') + ' fram yfir', c: dagar > 30 ? 'bad' : 'warn', dagar } : { t: 'Sendur · gjalddagi ' + sagaDags(r.inv.gjalddagi), c: 'warn' }; }
          const st = String(r.d && r.d.status || '');
          if(st === 'invoiced' || st === 'sent') return { t: 'Sendur (án Payday-pörunar)', c: 'warn' };
          if(st === 'merged') return { t: 'Í samreikningi', c: '' };
          if(st === 'skipped') return { t: 'Sleppt', c: '' };
          return { t: 'Drög · ósent', c: 'drog' };
        };
        const n = rows.length; const vanskil = rows.some(r => { const s = stada(r); return s.c === 'bad'; });
        sagaSS('gb-tc-06', n ? String(n) : ''); { const td = K('gb-tdot-06'); if(td) td.hidden = !vanskil; }
        if(lett) { if(!sagaSott) host.innerHTML = '<div class="gb-saga-bidur">' + (n ? n + ' fyrri mánuð' + (n === 1 ? 'ur' : 'ir') + ' — opnaðu flipann til að sækja greiðslustöðu.' : 'Engir fyrri mánuðir á þessum verkstað.') + '</div>'; return; }
        sagaSott = true;
        if(!n){ host.innerHTML = '<div class="gb-saga-bidur">Engir fyrri mánuðir á þessum verkstað.</div>'; return; }
        let sumKr = 0, sumOgr = 0, sumKlst = 0, sumEfni = 0, pctN = 0, pctS = 0;
        const html = rows.map(r => {
          const s = stada(r); const tot = r.d ? Math.round(Number(r.d.total_m_vsk)||0) : (r.inv ? Math.round(r.inv.amount) : 0);
          sumKr += tot; if(r.inv && !r.inv.paid) sumOgr += tot;
          let klst = '—', efni = '—', pct = '—';
          if(r.d){ const dv = Number(r.d.hours_dagvinna)||0, ev = Number(r.d.hours_eftirvinna)||0; klst = sagaKlst(dv) + (ev > 0 ? ' <small>(+' + sagaKlst(ev) + ' yfirv.)</small>' : ''); sumKlst += dv + ev;
            const e = sagaEfni(r.d), net = Number(r.d.net_an_vsk)||0; efni = fmt(e) + ' kr'; sumEfni += e; if(net > 0){ const p = Math.round(100 * e / net); pct = p + '%'; pctN++; pctS += p; } }
          const nr = r.inv ? ('nr. ' + escapeHtml(String(r.inv.tilvisun||'')) + (r.d && r.d.tilvisun ? ' · tilv. ' + escapeHtml(String(r.d.tilvisun)) : '')) : (r.d && r.d.tilvisun ? 'tilv. ' + escapeHtml(String(r.d.tilvisun)) : '');
          const gefinn = r.inv && r.inv.gjalddagi ? 'gjalddagi ' + sagaDags(r.inv.gjalddagi) : (r.d && r.d.updated_at ? 'vistað ' + sagaDags(r.d.updated_at) : '');
          return '<div class="gb-saga-r' + (r.d ? ' hasd' : '') + '" data-saga-m="' + escapeAttr(r.m) + '" title="' + (r.d ? 'Opna ' + escapeAttr(sagaMan(r.m)) : '') + '">'
            + '<div class="c m"><b>' + escapeHtml(sagaMan(r.m)) + '</b><small>' + (nr || '&nbsp;') + '</small></div>'
            + '<div class="c k"><span class="l">Klst</span>' + klst + '</div>'
            + '<div class="c e"><span class="l">Efni</span>' + efni + '</div>'
            + '<div class="c p"><span class="l">Efni %</span>' + pct + '</div>'
            + '<div class="c a"><span class="l">M. vsk</span><b>' + fmt(tot) + ' kr</b><small>' + escapeHtml(gefinn) + '</small></div>'
            + '<div class="c s ' + s.c + '">' + escapeHtml(s.t) + '</div>'
            + '<div class="c t"><button type="button" class="gb-saga-btn" data-saga-doc="' + escapeAttr(r.m) + '" title="Opna nýjasta Efnislista-PDF mánaðarins">📄 Efnislisti</button>'
            + '<button type="button" class="gb-saga-btn" data-saga-inv="' + escapeAttr(r.m) + '"' + (r.d ? '' : ' disabled') + ' title="' + (r.d ? 'Reikningurinn eins og við prentum hann úr drögunum' : 'Engin drög — reikningurinn er aðeins í Payday') + '">🧾 Reikningur</button></div>'
            + '</div>';
        }).join('');
        host.innerHTML = '<div class="gb-saga-h"><span>Mánuður</span><span>Klst</span><span>Efni</span><span>Efni %</span><span>Upphæð m. vsk</span><span>Staða</span><span></span></div>' + html
          + '<div class="gb-saga-f"><span>' + n + ' reikning' + (n === 1 ? 'ur' : 'ar') + ' · ' + fmt(sumKr) + ' kr rukkað' + (sumOgr > 0 ? ' · <b class="bad">' + fmt(sumOgr) + ' kr ógreitt</b>' : notadar.size ? ' · allt greitt' : ' · engin Payday-pörun') + '</span>'
          + '<span>' + sagaKlst(sumKlst) + ' klst · efni ' + fmt(sumEfni) + ' kr' + (pctN ? ' · meðalhlutfall ' + Math.round(pctS / pctN) + '%' : '') + '</span></div>'
          + '<div class="gb-saga-foot"><button type="button" class="gb-link" id="gr-hreyf"' + (custKt ? '' : ' disabled') + ' title="' + (custKt ? 'Hreyfingaryfirlit verkkaupa í bókhaldi Brunahólfs (kt. ' + escapeAttr(custKt) + ')' : 'Kennitala vantar á verkkaupa') + '">📒 Hreyfingaryfirlit verkkaupa ›</button><span class="gb-saga-src">Greiðslustaða: Payday-spegill + bankapörun, sama regla og Kröfu yfirlit</span></div>';
        tengjaHreyf();
        host.querySelectorAll('[data-saga-doc]').forEach(b => b.addEventListener('click', async e => { e.stopPropagation(); const m = b.dataset.sagaDoc; b.disabled = true;
          try{ const r = await fetch('/api/efnislisti-docs?worksite=' + encodeURIComponent(name) + '&month=' + encodeURIComponent(m)); const j = r.ok ? await r.json() : { rows: [] };
            const docs = (j.rows||[]).filter(x => /^efnislisti/.test(String(x.doc_type||'')) && (x.public_url || x.drive_file_id));
            docs.sort((a,b) => (b.doc_type === 'efnislisti_timabok_pdf') - (a.doc_type === 'efnislisti_timabok_pdf') || String(b.added_at||'').localeCompare(String(a.added_at||'')));
            const d0 = docs[0]; if(!d0){ alert('Ekkert Efnislista-PDF vistað fyrir ' + sagaMan(m) + '.'); return; }
            window.open(d0.public_url || ('/api/skjal?id=' + encodeURIComponent(d0.drive_file_id)), '_blank', 'noopener');
          }catch(err){ alert('Náði ekki í skjalalistann: ' + (err.message||err)); } finally { b.disabled = false; } }));
        host.querySelectorAll('[data-saga-inv]').forEach(b => b.addEventListener('click', async e => { e.stopPropagation(); const m = b.dataset.sagaInv; const d = DRAFTS[name + '|' + m];
          // 25.11.2026: speglaði Payday-reikningurinn (doc_type='payday_reikningur') er raunverulegi reikningurinn —
          // opnast hér fyrir eldri verk svo hann hverfi ekki; annars handvirkt tengdur 'invoice'; annars prentuð drög.
          try{ const r = await fetch('/api/efnislisti-docs?worksite=' + encodeURIComponent(name) + '&month=' + encodeURIComponent(m)); const j = r.ok ? await r.json() : { rows: [] }; const rows = j.rows || [];
            const inv = rows.find(x => x.doc_type==='payday_reikningur' && (x.public_url || x.drive_file_id)) || rows.find(x => x.doc_type==='invoice' && (x.public_url || x.drive_file_id));
            // sb:-hýst skjöl gegnum /api/skjal (inline); Drive/annað um public_url. (Agnar 25.11: „sést ekki".)
            if(inv){ const sb = String(inv.drive_file_id||'').startsWith('sb:'); window.open(sb ? ('/api/skjal?id=' + encodeURIComponent(inv.drive_file_id)) : (inv.public_url || ('/api/skjal?id=' + encodeURIComponent(inv.drive_file_id))), '_blank', 'noopener'); return; } }catch(_){}
          if(d) printSavedInvoice(d); }));
        host.querySelectorAll('.gb-saga-r.hasd').forEach(row => row.addEventListener('click', e => { if(e.target.closest('button')) return; const m = row.dataset.sagaM;
          const st = K('gr-hd-status'); if(st && st.classList.contains('unsaved') && !confirm('Drögin eru óvistuð og glugginn lokast. Opna ' + sagaMan(m) + ' samt?')) return;
          try{ close(); }catch(_){} grOpenWorksite(name, m); }));
      }
      function tengjaHreyf(){ const hb = document.getElementById('gr-hreyf'); if(!hb || hb.__bundinn) return; hb.__bundinn = true; hb.onclick = () => {
        const kt = String(((document.getElementById('gr-kt')||{}).value || custKt || '')).trim(); if(!kt) return;
        const st = document.getElementById('gr-hd-status');
        if(st && st.classList.contains('unsaved') && !confirm('Drögin eru óvistuð og glugginn lokast. Opna Hreyfingaryfirlit samt?')) return;
        (window.__bhOpna = window.__bhOpna || {}).kt = kt;
        try{ close(); }catch(_){}
        try{ window.state.ui.activeTab = 'hreyfingaryfirlit'; save({nav:true}); render(); }catch(_){ location.hash = '#hreyfingaryfirlit'; }
      }; }
      // gb2 flipar 02–05 (15.10.2026): einn kafli í einu í stað fimm kafla í röð.
      const gbSetTab = s => {
        bg.__gbTab = s;
        bg.querySelectorAll('.gb-tab').forEach(b => { const on = b.dataset.tab === s; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
        bg.querySelectorAll('.gb-tabbox > .gb-sec').forEach(x => x.classList.toggle('gb-act', x.dataset.sec === s));
        try{ bossSums(); }catch(_){}
        if(s === '06') teiknaSaga().catch(() => {});
      };
      bg.querySelectorAll('.gb-tab').forEach(b => b.addEventListener('click', () => gbSetTab(b.dataset.tab)));
      gbSetTab('02');
      teiknaSaga({ lett: true }).catch(() => {});
      { const ath = K('gr-athuga'); if(ath) ath.addEventListener('click', e => { const p = e.target.closest('.w'); if(p && /^0[2-5]$/.test(p.dataset.sec || '')) gbSetTab(p.dataset.sec); }); }
      { const pf = K('gb-prevfull'); if(pf) pf.addEventListener('click', () => { const on = !modal.classList.contains('prev-full'); modal.classList.toggle('prev-full', on); pf.setAttribute('aria-pressed', on ? 'true' : 'false'); pf.textContent = on ? 'Minnka forskoðun' : 'Stækka forskoðun'; }); }
      // Yfirvinnu-stýringin í 02 er spegill á fótinn í Tímaskýrslunni: hún skrifar
      // í #gr-tbk-yf / #gr-tbk-thr og lætur þeirra eigin change-atburði vinna verkið
      // (skipting per starfsmann, uppfærsla á dv/ev, vistun) — engin tvöföld rökfræði.
      const yfRow = K('gr-yf-row'), yfOn = K('gr-yf-on'), yfThr = K('gr-yf-thr');
      function yfSpegill(){
        if(yfBid) return;
        const g0 = (yfOn && yfOn.closest && yfOn.closest('.gr-modal-bg')) || bg;
        const st = g0 && typeof g0.__tbkGetYf === 'function' ? g0.__tbkGetYf() : null;
        const src = K('gr-tbk-yf'), thr = K('gr-tbk-thr');
        if(!yfOn || !yfRow) return;
        const on = st ? st.on : !!(src && src.checked);
        const thrVal = st ? String(st.thr) : (thr ? thr.value : null);
        if(yfOn.checked !== on) yfOn.checked = on;
        const nylegaSnert = (Date.now() - (typeof yfSnert === 'number' ? yfSnert : 0)) < 2500;
        if(thrVal != null && document.activeElement !== yfThr && !nylegaSnert && yfThr.value !== thrVal) yfThr.value = thrVal;
        yfRow.classList.toggle('on', on);
        yfRow.classList.toggle('off', !on);
        if(yfThr) yfThr.disabled = !on;
      }
      let yfSnert = 0, yfTof = null;   // sidasti innslattur i throskuldinn (spegillinn helst fra a medan)
      let yfBid = null;   // meðan skrifað er má spegillinn ekki lesa gamla gildið til baka
      function yfSkrifa(){
        const vil = { on: !!yfOn.checked, thr: (yfThr && yfThr.value) || '8' };
        yfBid = vil;
        // Finna gluggann ut fra reitnum sjalfum - closure-breytan getur bent a eldri glugga
        const glugginn = () => (yfOn.closest && yfOn.closest('.gr-modal-bg')) || bg;
        const beita = (eftir) => {
          const g = glugginn();
          if(g && typeof g.__tbkSetYf === 'function'){ g.__tbkSetYf(vil.on, vil.thr); yfBid = null; setTimeout(yfSpegill, 80); return; }
          if(eftir > 0){ setTimeout(() => beita(eftir - 1), 300); return; }   // panell ekki teiknaður enn
          yfBid = null;
        };
        beita(10);
      }
      // Smellurinn flettir stodunni i TIMABOKINNI sjalfri (ekki i reitnum): draw()/bossSums
      // keyra a input-atburdinum og endurstilltu reitinn adur en change komst ad, svo
      // tim' kom alltaf 'af'. Nu er lesid ur einu heimildinni og henni flett.
      if(yfOn){
        yfOn.addEventListener('click', (e) => {
          e.stopPropagation();
          const g = (yfOn.closest && yfOn.closest('.gr-modal-bg')) || bg;
          const st = g && typeof g.__tbkGetYf === 'function' ? g.__tbkGetYf() : { on: false, thr: 8 };
          yfOn.checked = !st.on;
          yfSkrifa();
        });
      }
      if(yfThr){
        const throskSkrifa = () => {
          yfSnert = Date.now();
          clearTimeout(yfTof);
          yfTof = setTimeout(() => {
            const g = (yfOn.closest && yfOn.closest('.gr-modal-bg')) || bg;
            const st = g && typeof g.__tbkGetYf === 'function' ? g.__tbkGetYf() : null;
            const v = (yfThr.value || '').trim();
            if(g && typeof g.__tbkSetYf === 'function' && v) g.__tbkSetYf(st ? st.on : yfOn.checked, v);
            yfSnert = Date.now();
          }, 500);
        };
        yfThr.addEventListener('input', throskSkrifa);
        yfThr.addEventListener('change', throskSkrifa);
      }
      if(yfRow){ yfRow.addEventListener('click', e => { if(e.target === yfThr) e.stopPropagation(); }); }
      const yfTimer = setInterval(yfSpegill, 700);
      setTimeout(() => clearInterval(yfTimer), 20000);
      yfSpegill();

      const mo = new MutationObserver(() => { try{ bossSums(); }catch(_){} }); const mats = K('gr-mats'); if(mats) mo.observe(mats, { childList: true, subtree: true, characterData: true });
      ['gr-dvh-sync','gr-evh-sync'].forEach(id => { const e = K(id); if(e) mo.observe(e, { childList: true, subtree: true, characterData: true }); });
      const ro = K('gr-redder-open'); if(ro) ro.addEventListener('click', () => { const f = ((K('gr-fra') || {}).value || '').match(/(\d{2})[./](\d{4})$/); const ym = f ? f[2] + '-' + f[1] : ''; if(typeof rgOpenEfniEditor !== 'function') return; rgOpenEfniEditor((K('gr-ws') || {}).value || '', ym); const mb = document.getElementById('modalBg'); if(mb){ mb.style.zIndex = '9500'; const o = new MutationObserver(() => { if(!mb.classList.contains('open')){ mb.style.zIndex = ''; o.disconnect(); } }); o.observe(mb, { attributes: true, attributeFilter: ['class'] }); } });
      K('gr-athuga').addEventListener('click', e => { const p = e.target.closest('.w'); if(!p) return; const sec = bg.querySelector('.gb-sec[data-sec="' + p.dataset.sec + '"]'); if(sec){ sec.classList.remove('collapsed'); sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
      // 🖼 Tímavera-skjáskot — eitt per (verkstað, mánuð), innra viðhengi (doc_type innra), sendist aldrei.
      const TV_PREFIX = 'Tímavera-skjáskot';
      let tvDoc = null;
      function tvRender(){ const sl = K('gr-tv-slot'); if(!sl) return; sl.innerHTML = tvDoc ? '<span class="gb-tv-link" id="gr-tv-open" title="Opna skjáskotið úr Tímaveru — frumtímarnir">🖼 Tímavera-skjáskot</span>' : ''; const o = K('gr-tv-open'); if(o) o.onclick = tvOpen; }
      function tvOpen(){ if(!tvDoc) return; const lb = document.createElement('div'); lb.className = 'gb-lightbox'; lb.innerHTML = '<div class="c">Tímavera · frumtímar · ' + escapeHtml(monthLabelStatic(month)) + ' · smelltu til að loka</div><img src="' + escapeAttr(tvDoc.public_url || '') + '" alt="Tímavera skjáskot">'; lb.onclick = () => lb.remove(); document.body.appendChild(lb); }
      // Nýja skjáskotið fyrst, það gamla út aðeins þegar hitt er staðfest (30.12.2026: áður var eytt á undan, svo misheppnuð sending skildi ekkert eftir).
      // Hvert skjáskot fær nýja slóð í pdf-store. Skilar false ef gamla skjalið situr eftir.
      async function tvSkipta(gamalt, gogn){
        const r = await fetch('/api/pdf-store', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(gogn) });
        const j = await r.json().catch(() => ({})), villa = j.error || j.recErr;   // recErr: skráin fór upp en skráðist ekki á verkið
        if(!r.ok || villa || !j.id) throw new Error(villa || ('HTTP ' + r.status));
        if(!gamalt || gamalt === j.id) return true;
        try{ return (await fetch('/api/efnislisti-docs', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ drive_file_id: gamalt }) })).ok; }catch(_){ return false; }
      }
      async function tvLoad(){ try{ const r = await fetch('/api/efnislisti-docs?doc_type=innra'); const j = r.ok ? await r.json() : { rows: [] }; tvDoc = (j.rows || []).find(x => x.worksite_name === name && x.work_month === month && String(x.title || '').startsWith(TV_PREFIX)) || null; }catch(_){ tvDoc = null; } tvRender(); }
      const tvBtn = K('gr-tv-btn'), tvFile = K('gr-tv-file');
      if(tvBtn && tvFile){
        tvBtn.onclick = () => { if(tvDoc && !confirm('Skjáskot úr Tímaveru er þegar til fyrir þennan mánuð.\nSkipta því út fyrir nýtt?')){ tvOpen(); return; } tvFile.click(); };
        tvFile.onchange = async (e) => {
          const f = e.target.files && e.target.files[0]; if(!f) return;
          const $st = K('gr-save-st'); if($st) $st.textContent = '⏳ Hleð Tímavera-skjáskoti…';
          try{
            if(f.size > 4 * 1024 * 1024) throw new Error('Skjáskotið er stærra en 4 MB');
            const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = () => rej(new Error('Gat ekki lesið skrána')); fr.readAsDataURL(f); });
            const eytt = await tvSkipta(tvDoc && tvDoc.drive_file_id, { fileName: TV_PREFIX + ' ' + month + ' · ' + f.name, contentBase64: b64, mimeType: f.type || 'image/png', worksite_name: name, work_month: month, doc_type: 'innra' });
            if($st) $st.textContent = eytt ? '🖼 Tímavera-skjáskot vistað (innra — sendist ekki)' : '⚠ Nýja skjáskotið er vistað en það gamla eyddist ekki — eyddu því í skjalalistanum';
            await tvLoad(); if(typeof window.__grReloadPdfList === 'function') window.__grReloadPdfList();
          }catch(err){ if($st) $st.textContent = '✗ ' + (err.message || err); }
          e.target.value = '';
        };
      }
      // 📎 Skjáskot í Athugasemd (Agnar 03.09.2026): líma/draga/📷 → innra viðhengi (sendist aldrei), smámyndir undir reitnum
      const NT_PREFIX = 'Athugasemd-skjáskot';
      let ntDocs = [];
      const ntSt = (t) => { const e = K('gr-notes-st'); if(e) e.textContent = t || ''; };
      function ntRender(){
        const box = K('gr-notes-imgs'); if(!box) return;
        box.innerHTML = ntDocs.map((d, i) => '<figure class="th" data-i="' + i + '"><img src="' + escapeAttr(d.public_url || '') + '" alt="skjáskot" loading="lazy"><figcaption>' + escapeHtml(String(d.title || '').replace(NT_PREFIX, '').replace(/^[\s·]+/, '').replace(/\.(png|jpe?g|webp|gif)$/i, '').slice(0, 30)) + '</figcaption><button type="button" class="x" title="Eyða skjáskoti">×</button></figure>').join('');
        const s5 = K('gr-sum-05'); if(s5) s5.textContent = ntDocs.length ? ('🖼 ' + ntDocs.length) : '';
        box.querySelectorAll('figure').forEach(fg => {
          const d = ntDocs[Number(fg.dataset.i)]; if(!d) return;
          fg.querySelector('img').onclick = () => { const lb = document.createElement('div'); lb.className = 'gb-lightbox'; lb.innerHTML = '<div class="c">Athugasemd · innra skjáskot · sendist ekki · smelltu til að loka</div><img src="' + escapeAttr(d.public_url || '') + '" alt="skjáskot">'; lb.onclick = () => lb.remove(); document.body.appendChild(lb); };
          fg.querySelector('.x').onclick = async () => { if(!confirm('Eyða þessu skjáskoti?')) return; try{ await fetch('/api/efnislisti-docs', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ drive_file_id: d.drive_file_id }) }); }catch(_){} await ntLoad(); if(typeof window.__grReloadPdfList === 'function') window.__grReloadPdfList(); };
        });
      }
      async function ntLoad(){ try{ const r = await fetch('/api/efnislisti-docs?doc_type=innra'); const j = r.ok ? await r.json() : { rows: [] }; ntDocs = (j.rows || []).filter(x => x.worksite_name === name && x.work_month === month && String(x.title || '').startsWith(NT_PREFIX)); }catch(_){ ntDocs = []; } ntRender(); }
      async function ntUpload(files){
        const list = [...(files || [])].filter(f => f && /^image\//.test(f.type));
        if(!list.length){ ntSt('Engin mynd í því sem kom — bara myndir vistast hér'); return; }
        for(const f of list){
          try{
            if(f.size > 4 * 1024 * 1024) throw new Error('Myndin er stærri en 4 MB — minnkaðu hana');
            ntSt('⏳ Vista skjáskot…');
            const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = () => rej(new Error('Gat ekki lesið myndina')); fr.readAsDataURL(f); });
            const d = new Date(), hh = String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0');
            const ext = ((f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')).replace(/[^a-z0-9]/gi, '');
            const generic = !f.name || /^(image|blob|skjáskot|screenshot)[^.]*\.(png|jpe?g|webp|gif)$/i.test(f.name);
            const fn = NT_PREFIX + ' ' + month + ' · ' + d.toISOString().slice(0, 10) + ' ' + hh + (generic ? '.' + ext : ' · ' + f.name);
            const r = await fetch('/api/pdf-store', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fileName: fn, contentBase64: b64, mimeType: f.type || 'image/png', worksite_name: name, work_month: month, doc_type: 'innra' }) });
            const j = await r.json().catch(() => ({})); if(!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
            ntSt('🔒 Skjáskot vistað — innra, sendist ekki með skýrslu');
          }catch(err){ ntSt('✗ ' + (err.message || err)); }
        }
        await ntLoad(); if(typeof window.__grReloadPdfList === 'function') window.__grReloadPdfList();
      }
      const ntTa = K('gr-notes'), ntBtn = K('gr-notes-img-btn'), ntFile = K('gr-notes-img-file');
      if(ntTa){
        ntTa.addEventListener('paste', (e) => { const cd = e.clipboardData; if(!cd) return; const imgs = [...(cd.items || [])].filter(it => it.kind === 'file' && /^image\//.test(it.type)).map(it => it.getAsFile()).filter(Boolean); if(!imgs.length) return; const hasText = [...(cd.types || [])].includes('text/plain') && String(cd.getData('text/plain') || '').trim(); if(!hasText) e.preventDefault(); ntUpload(imgs); });
        ntTa.addEventListener('dragover', (e) => { if([...((e.dataTransfer || {}).types || [])].includes('Files')){ e.preventDefault(); ntTa.classList.add('drop'); } });
        ntTa.addEventListener('dragleave', () => ntTa.classList.remove('drop'));
        ntTa.addEventListener('drop', (e) => { ntTa.classList.remove('drop'); const fl = (e.dataTransfer || {}).files; if(fl && fl.length){ e.preventDefault(); ntUpload(fl); } });
      }
      if(ntBtn && ntFile){ ntBtn.onclick = () => ntFile.click(); ntFile.onchange = (e) => { ntUpload(e.target.files); e.target.value = ''; }; }
      // ⤢ Stækka Athugasemdareitinn (Agnar 03.09.2026): sýnir allt sem er í honum; gull-merki þegar meira leynist en sést
      const ntGrow = K('gr-notes-grow');
      function ntFit(){
        if(!ntTa) return;
        const big = ntTa.classList.contains('big');
        if(big){ ntTa.style.height = 'auto'; ntTa.style.height = Math.max(160, ntTa.scrollHeight + 6) + 'px'; } else { ntTa.style.height = ''; }
        if(ntGrow){ const more = !big && ntTa.scrollHeight > ntTa.clientHeight + 2; ntGrow.classList.toggle('more', more); ntGrow.textContent = big ? '⤡' : '⤢'; ntGrow.title = big ? 'Minnka reitinn aftur' : (more ? 'Það er meira í reitnum en sést — stækka' : 'Stækka reitinn'); }
      }
      if(ntGrow && ntTa){ ntGrow.onclick = () => { ntTa.classList.toggle('big'); ntFit(); if(ntTa.classList.contains('big')) ntTa.focus(); }; ntTa.addEventListener('input', ntFit); setTimeout(ntFit, 80); }
      // 🧰 Frá verkstað: efni í listann (leggst við sömu línu ef hún er til) / punktar í innri athugasemd
      const fAdd = K('gr-field-add'); if(fAdd) fAdd.onclick = () => { const F = (window.__FIELD||{})[name+'|'+month]; if(!F) return; let n = 0; for(const e of F.efni){ const rows = [...bg.querySelectorAll('#gr-mats .gr-mat-line')]; const ex = rows.find(r => ((r.querySelector('.m-label')||{}).value||'') === e.item_label); if(ex){ const q = ex.querySelector('.m-qty'); q.value = (Number(q.value)||0) + (Number(e.qty)||0); } else { addMat({label:e.item_label, price:Number(e.unit_price)||0, qty:Number(e.qty)||0, cost:0}); } n++; } draw(); fAdd.textContent = '✓ ' + n + ' línur í listanum'; fAdd.disabled = true; };
      // 💳 Efniskostnaður verkstjóra: lína með sama texta og sama verði er ekki sett aftur (engin tvítalning við endurtekinn smell)
      const fKostn = K('gr-field-kostn'); if(fKostn) fKostn.onclick = () => { const F = (window.__FIELD||{})[name+'|'+month]; if(!F) return; let n = 0; const rows = () => [...bg.querySelectorAll('#gr-mats .gr-mat-line')]; for(const e of (F.kostn||[])){ const label = e.item_label + (e.category ? ' · ' + e.category : ''), p = Number(e.unit_price)||0; if(rows().some(r => ((r.querySelector('.m-label')||{}).value||'') === label && Number((r.querySelector('.m-price')||{}).value) === p)) continue; addMat({label, price:p, qty:Number(e.qty)||1, cost:p}); n++; } draw(); fKostn.textContent = n ? '✓ ' + n + ' línur í listanum' : '✓ allt komið í listann'; fKostn.disabled = true; };
      const kAdd = K('gr-kraga-add'); if(kAdd) kAdd.onclick = () => { if(!kragar) return; let n = 0; for(const [l,x] of Object.entries(kragar.stk||{}).sort((a,b) => kragaMm(a[0]) - kragaMm(b[0]))){ const mm = kragaMm(l); const rows = [...bg.querySelectorAll('#gr-mats .gr-mat-line')].filter(r => kragiMm((r.querySelector('.m-label')||{}).value) === mm); const til = rows.reduce((a,r) => a + (Number((r.querySelector('.m-qty')||{}).value)||0), 0); if(til >= x.n) continue; if(rows.length){ const q = rows[0].querySelector('.m-qty'); q.value = (Number(q.value)||0) + (x.n - til); } else { addMat({label:l, price:x.price, qty:x.n - til, cost:0}); } n++; } draw(); kAdd.textContent = n ? '✓ ' + n + ' stærðir lagaðar í efninu' : '✓ þegar í efninu'; kAdd.disabled = true; };
      const fNotes = K('gr-field-notes'); if(fNotes) fNotes.onclick =() => { const F = (window.__FIELD||{})[name+'|'+month]; if(!F) return; const ta = K('gr-notes'); if(!ta) return; const dm = d => String(d||'').slice(8,10)+'.'+String(d||'').slice(5,7); const add = F.punktar.map(p => '• ' + (p.note||'') + ' (' + (p.author||'') + ' ' + dm(p.entry_date) + ')').join('\n'); ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + add; ta.dispatchEvent(new Event('input')); fNotes.textContent = '✓ í athugasemd'; fNotes.disabled = true; };
      ntLoad();
      tvLoad();
    })();
    (function(){ const _dm=document.getElementById('gr-datemode'), _dt=document.getElementById('gr-datetext'); if(_dm&&_dt) _dm.addEventListener('change', ()=>{ _dt.style.display=_dm.checked?'':'none'; if(_dm.checked){ _dt.focus(); } draw(); }); })();

    // ----- Save -----
    const doSave = async (extra) => {
      const c = compute();
      { const _k=name+'|'+month, _dm=document.getElementById('gr-datemode'), _dtv=(document.getElementById('gr-datetext').value||'').trim(); state.ui=state.ui||{}; state.ui.gr_date_text=state.ui.gr_date_text||{}; if(_dm&&_dm.checked&&_dtv) state.ui.gr_date_text[_k]=_dtv; else delete state.ui.gr_date_text[_k]; state.ui.gr_vegna=state.ui.gr_vegna||{}; const _vg=((document.getElementById('gr-vegna')||{}).value||'').trim(); if(_vg) state.ui.gr_vegna[_k]=_vg; else delete state.ui.gr_vegna[_k]; state.ui.gr_sma_off=state.ui.gr_sma_off||{}; const _so=document.getElementById('gr-sma-on'); if(_so&&!_so.checked) state.ui.gr_sma_off[_k]=true; else delete state.ui.gr_sma_off[_k]; state.ui.gr_discount=state.ui.gr_discount||{}; const _dp=document.getElementById('gr-disc')?Math.max(0,Math.min(100,parseNum(document.getElementById('gr-disc').value))):0; if(_dp>0) state.ui.gr_discount[_k]=_dp; else delete state.ui.gr_discount[_k]; save(); }
      const $st = document.getElementById('gr-save-st');
      // 09.09.2026 — reitavíxl-vörn. Verkstaður / Verkkaupi / Kennitala eru þrír
      // textareitir hlið við hlið. Agnar sló verkkaupann í Verkstað og kennitöluna
      // í Verkkaupa (drag 322: worksite_name="Veislan - Veitingaeldhús ehf.",
      // customer_name="4212202040"). Kennitala í nafnreit er ALDREI rétt og fer á
      // reikning sem fer á kúnna — spurt er, ekki stöðvað (ALLTAF LEYFA VISTUN).
      {
        const erKt = v => /^\d{6}-?\d{4}$/.test(String(v || '').replace(/\s/g, ''));
        const wsV = (document.getElementById('gr-ws') || {}).value || '';
        const cuV = (document.getElementById('gr-cust') || {}).value || '';
        const rangt = [erKt(wsV) && 'Verkstaður', erKt(cuV) && 'Verkkaupi'].filter(Boolean);
        if (rangt.length && !confirm(
          'Kennitala stendur í reitnum „' + rangt.join('" og „') + '".\n\n' +
          'Kennitalan á heima í Kennitölu-reitnum — annars fer hún á reikninginn sem nafn.\n\n' +
          'Vista samt?')) { $st.textContent = 'Ekki vistað — athugaðu reitina'; return false; }
      }
      $st.textContent = 'Vistar…';
      const existing = draftFor(name);
      // 16.11.2026 — yfirskrifunarvörn. Þekki ritillinn ENGIN drög (listinn náðist ekki inn, eða drögin urðu til á þjóninum
      // eftir að síðan hlóðst — drog-timar stofnar þau sjálft) fór vistun án id og skrifaði yfir drögin eftir nafni + mánuði:
      // taxti sjálfgefinn, yfirvinna 0, efni úr Redder. Nú er spurt fyrst (ALLTAF LEYFA VISTUN — en meðvitað).
      if(!existing && !(extra && extra.force)){
        try{
          const wsNu = document.getElementById('gr-ws').value.trim();
          const cr = await fetch('/api/invoice-drafts?worksite=' + encodeURIComponent(wsNu), { cache:'no-store' });
          const til = cr.ok ? (((await cr.json()).rows) || []).find(x => x.work_month === month) : null;
          if(til && !confirm('Á þjóninum eru þegar til drög fyrir ' + wsNu + ' · ' + monthLabel(month) + ' (' + fmt(Math.round(Number(til.total_m_vsk)||0)) + ' kr'
            + (til.updated_by ? ', síðast vistuð af ' + til.updated_by : '') + ') sem þessi ritill sá ekki þegar hann opnaðist.\n\n'
            + 'Yfirskrifa þau með því sem stendur hér?\n(Hætta við = ekkert vistað; endurhladdu síðuna til að sjá drögin.)')){ $st.textContent = 'Ekki vistað — drög eru þegar til á þjóninum'; return false; }
        }catch(_){ /* náist ekki í þjóninn fer vistunin sína leið */ }
      }
      try{
        const rr = await fetch('/api/invoice-drafts', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify(Object.assign({
            // 09.09.2026 — AUÐKENNIÐ. Án þess þekkti þjónninn dragið á
            // worksite_name, sem er þessi ritanlegi reitur hér fyrir neðan.
            // Innsláttarvilla í honum bjó til NÝTT drag og gamla sat óbreytt
            // eftir — vistun sem leit út eins og gagnatap. Sjá haus-athugasemd
            // í netlify/functions/invoice-drafts.js.
            id: existing?.id || undefined,
            worksite_name: document.getElementById('gr-ws').value.trim(),
            work_month: month,
            customer_name: document.getElementById('gr-cust').value.trim() || null,
            kennitala: document.getElementById('gr-kt').value.trim() || null,
            heimilisfang: document.getElementById('gr-addr').value.trim() || null,
            netfang: (document.getElementById('gr-email')||{}).value ? document.getElementById('gr-email').value.trim() : null,
            tilvisun: ((document.getElementById('gr-tilv')||{}).value || '').trim() || null,
            source: existing?.source || 'timavera',
            hours_dagvinna: c.dvH, hours_eftirvinna: c.evH,
            // 05.10.2026: Tímaveru-tímar mánaðarins Á VISTUNARSTUNDU — Kröfu yfirlit telur nýja tíma frá þessu marki
            // 16.12.2026: viðbótardrag („… · viðbót") á enga Tímaveru undir sínu nafni — 0 hér léti lækkaða tíma koma aftur upp.
            ...(window.BhVidbot && window.BhVidbot.grunnur(name) ? {} : { timavera_klst_vid_vistun: Math.round((Number(monthHours(wObj))||0)*100)/100 }),
            rate_dagvinna: c.dvR, rate_eftirvinna: c.evR,
            akstur_km: c.km, akstur_ferdir: c.fr, akstur_gjald: c.gj,
            smahlutagjald: c.sma, stadfesting: c.stadf,
            materials_jsonb: c.matLines, materials_total: c.matSum,
            net_an_vsk: c.net, vsk_amount: c.vsk, total_m_vsk: c.displayTotal,
            // afsláttur vistast Á drögunum (ekki bara í UI-state) svo
            // endurprentun stemmi á öllum tækjum.
            //
            // 09.09.2026: LESIÐ ÚR REITNUM, ekki úr state.ui. Áður kom gildið úr
            // staðbundinni stöðu og varð 0 ef þessi vél hafði ekki undirlykilinn —
            // sem þurrkaði út raunverulegan afslátt á þjóninum þegar önnur vél
            // opnaði reikninginn og vistaði. Reiturinn er það sem notandinn sér;
            // hann er því eina rétta heimildin um hvað hann ætlaði að vista.
            discount_pct: (function(){
              var e = document.getElementById('gr-disc');
              if (!e) return (state.ui.gr_discount||{})[name+'|'+month] || 0;
              var v = parseNum(e.value);
              return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0;
            })(),
            fixed_total: numv('gr-fix') || null,
            // 16.11.2026: Frá/Til vistast á drögin þegar þau víkja frá mánaðamörkum — áður sást breytt tímabil í forskoðun og
            // PDF en hvarf við endurhleðslu. Sett aftur á mánuðinn → tímabilið hreinsað (nema samreikningur, þar ræður merge).
            ...(function(){
              const f = ymd((document.getElementById('gr-fra')||{}).value), t = ymd((document.getElementById('gr-til')||{}).value);
              if(!f || !t || f > t) return {};
              const mr = monthRange(month);
              if(f === mr.fra && t === mr.til){
                const samr = existing && Array.isArray(existing.merged_from) && existing.merged_from.length;
                return (existing && (existing.period_from || existing.period_to) && !samr) ? { period_from: null, period_to: null } : {};
              }
              return { period_from: f, period_to: t };
            })(),
            status: existing?.status || 'draft',
            notes: document.getElementById('gr-notes').value.trim() || null,
            updated_by: 'gerd-reikninga',
            // 06.09.2026: útgáfu-vörn — þjónninn hafnar (409) ef önnur vél breytti drögunum eftir að þau
            // voru opnuð hér; þá er spurt hvort eigi að yfirskrifa (ALLTAF LEYFA VISTUN — en meðvitað).
            expected_updated_at: existing?.updated_at || null,
          }, extra || {})),
        });
        if(rr.status === 409){
          const j = await rr.json().catch(()=>({})); const cur = j.current || {};
          const hv = cur.updated_by ? String(cur.updated_by) : 'önnur vél'; const hn = cur.updated_at ? new Date(cur.updated_at).toLocaleString('is-IS') : '';
          $st.textContent = 'Ekki vistað — breytt á annarri vél';
          if(confirm('Þessi drög breyttust á annarri vél ('+hv+(hn?' · '+hn:'')+') eftir að þú opnaðir þau.\n\nYfirskrifa með þínu eintaki? (Hætta við = endurhlaða síðuna og sjá þeirra útgáfu)')) return doSave(Object.assign({}, extra || {}, { force: true }));
          return;
        }
        if(!rr.ok) throw new Error('HTTP '+rr.status+': '+(await rr.text()).slice(0,120));
        const saved = await rr.json();
        DRAFTS[`${name}|${month}`] = saved;
        // Þjónninn segir frá ef hann þurfti að stofna nýtt drag af því upprunalega
        // fannst ekki. Áður gerðist það þögult og leit út eins og gagnatap.
        if (saved && saved.endurstofnad) {
          alert('Upprunalegu drögin fundust ekki (þeim var líklega eytt á annarri vél).\n\n' +
                'Vinnan þín var VISTUÐ í nýtt drag — ekkert tapaðist — en athugaðu listann: ' +
                'þar geta nú verið tvö drög fyrir þennan verkstað.');
        }
        $st.textContent = '✓ Vistað';
        grDirty = false;   // vistun tókst — hausinn má aftur segja „vistað"
        { const hs = document.getElementById('gr-hd-status'), ht = document.getElementById('gr-hd-status-t'); if(hs && ht){ const t = new Date(); ht.textContent = 'vistað ' + String(t.getHours()).padStart(2,'0') + ':' + String(t.getMinutes()).padStart(2,'0'); hs.classList.remove('unsaved'); } }
        renderList();
        return true;
      }catch(e){ $st.textContent = '✗ '+(e.message||e); return false; }
    };
    document.getElementById('gr-save').onclick = () => doSave();
    // Yfirferðar-takkarnir (sjá reviewOn/revSnap að ofan). Eftir Staðfesta /
    // Hætta við í appinu (review=1 hlekkur) er farið TIL BAKA á yfirferðar-
    // listann (history.back) svo yfirmaðurinn lendi ekki í Gerð Reikninga.
    const revDone = () => {
      if(window.__grReviewMode && history.length > 1){ history.back(); return; }
      close();
    };
    const $conf = document.getElementById('gr-confirm');
    if($conf) $conf.onclick = async () => {
      $conf.disabled = true;
      const ok = await doSave({
        review_confirmed_at: new Date().toISOString(),
        review_confirmed_by: bhMe() || 'yfirmaður',
      });
      $conf.disabled = false;
      if(ok) revDone();
    };
    const $revert = document.getElementById('gr-revert');
    if($revert) $revert.onclick = async () => {
      if(!revSnap){ revDone(); return; }   // engin vistuð drög við opnun — ekkert að afturkalla
      $revert.disabled = true;
      const $st = document.getElementById('gr-save-st');
      $st.textContent = 'Afturkallar…';
      try{
        // Skrifa snapshotið frá opnun til baka — aðeins reitirnir sem ritillinn
        // getur breytt (PATCH-leiðin í invoice-drafts.js snertir ekkert annað).
        const flds = ['customer_name','kennitala','heimilisfang','hours_dagvinna','hours_eftirvinna',
          'rate_dagvinna','rate_eftirvinna','akstur_km','akstur_ferdir','akstur_gjald','smahlutagjald','stadfesting',
          'materials_jsonb','materials_total','net_an_vsk','vsk_amount','total_m_vsk','discount_pct','fixed_total','status','notes'];
        const body = { worksite_name: revSnap.worksite_name, work_month: revSnap.work_month, updated_by:'yfirferd-revert' };
        for(const f of flds) if(revSnap[f] !== undefined) body[f] = revSnap[f];
        const rr = await fetch('/api/invoice-drafts', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
        if(!rr.ok) throw new Error('HTTP '+rr.status);
        DRAFTS[`${revSnap.worksite_name}|${revSnap.work_month}`] = await rr.json();
        renderList();
        revDone();
      }catch(e){ $st.textContent = '✗ '+(e.message||e); $revert.disabled = false; }
    };

    // Innfellda Tímaskýrslan setur þetta þegar hún er komin upp — Vinnuskjalið les
    // þá LIFANDI línurnar (líka óvistaðar handvirkar breytingar) í stað þeirra vistuðu.
    let grTbkLive = null;
    // ----- Print (open clean window) -----
    document.getElementById('gr-print').onclick = async () => {
      // Nýja skjalaútlitið (30.12.2026): sama síða og PDF-takkinn. Bregðist það prentast gamla skjalið hér að neðan.
      if(snidPrenta('Efnislisti til prentunar', S => S.skjal({ titill:'Efnislisti — '+name+' — '+monthLabel(month), sidur:[snidEfnislistiSida(S, grPdfData())], css:snidBhCss() }))) return;
      const w = window.open('', '_blank');
      if(!w){ alert('Leyfðu sprettiglugga til að prenta.'); return; }
      // Lógóið innfellt sem data-URL (2026-09-02): afrit forskoðunarinnar bar
      // slóð sem sprettiglugginn hlóð ekki alltaf (og display:none ef hún hafði
      // brugðist í forskoðun) — skjalið prentaðist þá lógólaust.
      const logo = await bhLogoDataUrl();
      const clone = document.getElementById('gr-doc').cloneNode(true);
      const im = clone.querySelector('.gr-doc-logo');
      if(im){ if(logo){ im.removeAttribute('style'); im.removeAttribute('onerror'); im.src = logo; } else im.remove(); }
      const docHtml = clone.innerHTML;
      w.document.write(`<!DOCTYPE html><html lang="is"><head><meta charset="utf-8"><title>Efnislisti — ${escapeHtml(name)} — ${monthLabel(month)}</title>
        <style>
          body{font-family:'Times New Roman',Times,serif;color:#000;margin:32px 40px}
          @page{size:A4 portrait;margin:14mm}
          .gr-doc-top{margin-bottom:24px}
          .gr-doc-logo{width:170px;height:auto;display:block}
          .gr-doc-sub{font-style:italic;color:#555;margin:6px 0 0}
          .gr-doc-meta{margin-bottom:14px}.gr-doc-ws{font-weight:700}.gr-doc-cust{font-size:12px;margin-top:4px;line-height:1.45;color:#222}.gr-doc-vegna{font-size:12px;margin-top:6px;line-height:1.45;color:#222}
          table.gr-efni{width:100%;border-collapse:collapse;font-size:13px}
          table.gr-efni td{padding:3px 4px}
          table.gr-efni thead td{font-style:italic;color:#555;text-align:right}
          table.gr-efni thead td:first-child{text-align:left}
          table.gr-efni td.l{text-align:left}
          table.gr-efni td.p,table.gr-efni td.m,table.gr-efni td.t{text-align:right;white-space:nowrap}
          table.gr-efni td.m{border-bottom:1px solid #000}
          table.gr-efni tr.sec td{font-weight:700;padding-top:12px}
          table.gr-efni tr.sub td{border-top:1px solid #000;padding-top:4px;text-align:right;font-style:italic;color:#555}
          table.gr-efni tr.sub td.t{font-style:normal;color:#000}
          table.gr-efni tr.grand td{border-top:1px solid #000;border-bottom:3px double #000;padding:6px 4px;text-align:right}
          table.gr-efni tr.grand td.t{font-weight:700}
        </style></head><body>${docHtml}<script>window.onload=function(){window.print();}<\/script></body></html>`);
      w.document.close();
    };

    // ----- Vinnuskjal: efnislisti + tímaskýrsla á einu blaði -----
    // Tímalínurnar eiga að vera ÞÆR SÖMU og sjást í innfelldu Tímaskýrslunni —
    // líka handvirkar breytingar sem eru ekki vistaðar. Panellinn setur því
    // grTbkLive hér að neðan. Bregðist hann (hann er í try/catch) lesum við
    // vistaða eintakið úr state, og sé ekkert vistað sækjum við beint úr
    // /api/timabok svo takkinn skili aldrei tómu blaði að óþörfu.
    document.getElementById('gr-vinnuskjal').onclick = async () => {
      const btn = document.getElementById('gr-vinnuskjal'); const old = btn.textContent;
      try {
        const live  = (typeof grTbkLive === 'function') ? grTbkLive() : null;
        const saved = ((state.ui||{}).timabok_edits||{})[name+'|'+month] || null;
        let rows = live ? live.rows : (saved && Array.isArray(saved.rows) ? saved.rows : null);
        let yf   = live ? live.yf   : (saved && saved.yfirvinna ? saved.yfirvinna : undefined);
        if(!rows && name && /^\d{4}-\d{2}$/.test(String(month))){
          btn.textContent = '⏳ Sæki tíma…'; btn.disabled = true;
          try {
            const ctrl = new AbortController(); const to = setTimeout(()=>ctrl.abort(), 15000);
            const resp = await fetch(`/api/timabok?worksite=${encodeURIComponent(name)}&${grPeriodQS}`, { signal: ctrl.signal });
            clearTimeout(to);
            const d = await resp.json().catch(()=>({}));
            if(resp.ok) rows = (d.rows||[]).map(r=>({ date:r.date||'', employee:r.employee||'', time_in:r.time_in||'', time_out:r.time_out||'', hours:Number(r.hours)||0, project:r.project||'' }));
          } catch(_e){ /* engir tímar — vinnuskjalið prentast samt með efnislistanum */ }
        }
        // Lógóið innfellt sem data-URL, sama og „🖨 Prenta / PDF" gerir: afrit
        // forskoðunarinnar ber slóð sem sprettiglugginn hlóð ekki alltaf (og
        // display:none ef hún hafði brugðist í forskoðun) — annars prentast
        // vinnuskjalið lógólaust.
        const logo = await bhLogoDataUrl();
        const clone = document.getElementById('gr-doc').cloneNode(true);
        const im = clone.querySelector('.gr-doc-logo');
        if(im){ if(logo){ im.removeAttribute('style'); im.removeAttribute('onerror'); im.src = logo; } else im.remove(); }
        printVinnuskjal(name, month, clone.innerHTML, rows||[], yf);
      } finally { btn.textContent = old; btn.disabled = false; }
    };

    // ----- Save as PDF (vector) → Google Drive → shows in "Vistuð PDF-skjöl" -----
    // Gögnin sem PDF-smiðirnir fá — sama fyrir „Vista PDF" og „PDF + Tímaskýrsla".
    const grPdfData = () => {
      const c = compute();
      const _dm=document.getElementById('gr-datemode'), _dt=document.getElementById('gr-datetext');
      const dateText = (_dm&&_dm.checked&&_dt&&(_dt.value||'').trim()) ? _dt.value.trim() : '';
      return {
        ws: document.getElementById('gr-ws').value.trim() || name,
        cust: document.getElementById('gr-cust').value.trim(),
        kt: (document.getElementById('gr-kt')||{}).value ? document.getElementById('gr-kt').value.trim() : '',
        addr: (document.getElementById('gr-addr')||{}).value ? document.getElementById('gr-addr').value.trim() : '',
        tilv: ((document.getElementById('gr-tilv')||{}).value || '').trim(),
        fra: ymd(document.getElementById('gr-fra').value), til: ymd(document.getElementById('gr-til').value),
        dateText, vegna: ((document.getElementById('gr-vegna')||{}).value||'').trim(), notes: document.getElementById('gr-notes').value.trim(),
        rate: { km:r.km, ferd:r.ferd, vsk:r.vsk, sma:r.sma, stadf:GR_STADF }, c,
      };
    };
    document.getElementById('gr-savepdf').onclick = async () => {
      const btn = document.getElementById('gr-savepdf'); const old = btn.textContent;
      btn.textContent = '⏳ Bý til PDF…'; btn.disabled = true;
      const $st = document.getElementById('gr-save-st');
      try {
        const res = await buildAndSaveEfnislistiPdf(name, month, grPdfData());
        $st.innerHTML = `<span class="pdf-vistad">✓ PDF vistað <a class="pv-btn" href="${res.webViewLink}" target="_blank" rel="noopener">Opna</a><a class="pv-btn" href="${res.downloadUrl}" target="_blank" rel="noopener">Sækja</a></span>`;
        if(typeof window.__grReloadPdfList==='function') window.__grReloadPdfList();
      } catch(e){ $st.textContent = '✗ '+(e.message||e); alert('Gat ekki vistað PDF: '+(e.message||e)); }
      finally { btn.textContent = old; btn.disabled = false; }
    };
    // 📎 Viðhengi (Agnar 03.09.2026: „festa uppgjörsskjalið inn á Landsspítala-efnislistann
    // sem reikninginn fyrir verkið"): skjal sem FER MEÐ skýrslu/kröfu — doc_type 'vidhengi',
    // sama fata og PDF-in, birtist í „Vistuð PDF-skjöl" og fylgir sendingu (ólíkt 'innra').
    document.getElementById('gr-vidhengi').onclick = () => document.getElementById('gr-vidhengi-file').click();
    document.getElementById('gr-vidhengi-file').onchange = async (e) => {
      const f = e.target.files && e.target.files[0]; if(!f) return;
      const $st = document.getElementById('gr-save-st'); $st.textContent = '⏳ Hleð viðhengi…';
      try{
        if(f.size > 4*1024*1024) throw new Error('Skráin er stærri en 4 MB — minnkaðu hana');
        const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = () => rej(new Error('Gat ekki lesið skrána')); fr.readAsDataURL(f); });
        const r = await fetch('/api/pdf-store', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ fileName: f.name, contentBase64: b64, mimeType: f.type || 'application/octet-stream', worksite_name: name, work_month: month, doc_type: 'vidhengi' }) });
        const j = await r.json().catch(()=>({})); if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
        $st.innerHTML = `<span class="pdf-vistad">📎 Viðhengi vistað <a class="pv-btn" href="${j.public_url}" target="_blank" rel="noopener">Opna</a><small>fer með skýrslu/kröfu</small></span>`;
        if(typeof window.__grReloadPdfList==='function') window.__grReloadPdfList();
      }catch(err){ $st.textContent = '✗ '+(err.message||err); }
      e.target.value = '';
    };
    // 🔒 Innra viðhengi (Agnar 03.09.2026): skrá sem er BARA fyrir okkur — vistuð með
    // mánaðardrögunum (efnislisti_documents, doc_type 'innra') en sendist ALDREI með
    // skýrslu/kröfu (sendiflæðið, Reikningagrid-📎 og Vinnubók sleppa 'innra').
    document.getElementById('gr-innra').onclick = () => document.getElementById('gr-innra-file').click();
    document.getElementById('gr-innra-file').onchange = async (e) => {
      const f = e.target.files && e.target.files[0]; if(!f) return;
      const $st = document.getElementById('gr-save-st'); $st.textContent = '⏳ Hleð innra viðhengi…';
      try{
        if(f.size > 4*1024*1024) throw new Error('Skráin er stærri en 4 MB — minnkaðu myndina');
        const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = () => rej(new Error('Gat ekki lesið skrána')); fr.readAsDataURL(f); });
        const r = await fetch('/api/pdf-store', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ fileName: f.name, contentBase64: b64, mimeType: f.type || 'application/octet-stream', worksite_name: name, work_month: month, doc_type: 'innra' }) });
        const j = await r.json().catch(()=>({})); if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
        $st.innerHTML = `<span class="pdf-vistad">🔒 Innra viðhengi vistað <a class="pv-btn" href="${j.public_url}" target="_blank" rel="noopener">Opna</a><small>sendist ekki með skýrslu</small></span>`;
        if(typeof window.__grReloadPdfList==='function') window.__grReloadPdfList();
      }catch(err){ $st.textContent = '✗ '+(err.message||err); }
      e.target.value = '';
    };
    // 📑 PDF + Tímaskýrsla (ósk Agnars 2026-09-02): EITT skjal — Efnislisti á
    // síðu 1, Tímaskýrsla (vistað eintak ef til, annars Tímavera) á síðu 2.
    document.getElementById('gr-pdf2').onclick = async () => {
      const btn = document.getElementById('gr-pdf2'); const old = btn.textContent;
      btn.textContent = '⏳ Bý til PDF…'; btn.disabled = true;
      const $st = document.getElementById('gr-save-st');
      try {
        const tb = await tbkLoadRows(name, month, grPeriod);
        if(!tb.rows.length && !confirm('Engar tímafærslur fundust fyrir þennan mánuð — búa samt til PDF með tómri Tímaskýrslu á síðu 2?')) return;
        const res = await buildAndSaveCombinedPdf(name, month, grPdfData(), tb.rows, tb.yf);
        $st.innerHTML = `<span class="pdf-vistad">✓ PDF (2 síður) vistað <a class="pv-btn" href="${res.webViewLink}" target="_blank" rel="noopener">Opna</a><a class="pv-btn" href="${res.downloadUrl}" target="_blank" rel="noopener">Sækja</a></span>`;
        if(typeof window.__grReloadPdfList==='function') window.__grReloadPdfList();
      } catch(e){ $st.textContent = '✗ '+(e.message||e); alert('Gat ekki vistað PDF: '+(e.message||e)); }
      finally { btn.textContent = old; btn.disabled = false; }
    };

    // Fill dagvinna/eftirvinna from the timebook using the overtime rule.
    document.getElementById('gr-fill-hours').onclick = async () => {
      const btn = document.getElementById('gr-fill-hours');
      // 16.11.2026: EIN uppspretta — Tímaskýrslan í ritlinum, með hakinu og þröskuldinum sem þar standa. Strimillinn ber
      // saman við hana, svo „Samræma" setur nákvæmlega þær tölur (áður sótti takkinn sína eigin skiptingu af þjóninum með
      // föstum 8 klst þröskuldi og setti yfirvinnu þótt hakið væri af eða þröskuldurinn annar).
      if(typeof bg.__tbkSamraema === 'function' && bg.__tbkSamraema()) return;
      const old = btn.textContent; btn.textContent = '⏳…'; btn.disabled = true;
      try {
        const resp = await fetch(`/api/timabok?worksite=${encodeURIComponent(name)}&${grPeriodQS}`);
        const data = await resp.json();
        if(!resp.ok) throw new Error(data.error || ('HTTP '+resp.status));
        const sp = data.split;
        if(!sp || (!sp.hours_dagvinna && !sp.hours_eftirvinna)){ alert(`Engar tímafærslur fyrir ${name} í ${monthLabel(month)}.`); return; }
        // 16.11.2026: sama regla og drog-timar og yfirvinnu-hakið — yfirvinna úr tímabók AÐEINS þegar hakið „Reikna yfirvinnu
        // af tímabók" er á (drögin bera yfirvinnu eða Verðskrá segir samningsbundna). Annars fer heildin í dagvinnu; áður
        // laumaði takkinn yfirvinnu á hrein drög (Síðumúli 21: +41 þús. kr) sem drog-timar hélt svo við.
        const yfHak = (typeof bg.__tbkGetYf === 'function') ? !!bg.__tbkGetYf().on : ((numv('gr-evh') > 0) || pgRow.yfirvinna_samningur === true);
        const spDv = Number(sp.hours_dagvinna)||0, spEv = Number(sp.hours_eftirvinna)||0;
        const newDvh = Math.round((yfHak ? spDv : spDv + spEv)*100)/100;
        const newEvh = Math.round((yfHak ? spEv : 0)*100)/100;
        document.getElementById('gr-dvh').value = String(newDvh).replace('.', ',');
        document.getElementById('gr-evh').value = String(newEvh).replace('.', ',');
        draw();
        checkTimabokSync(name, month, newDvh, newEvh, grPeriodQS);
      } catch(e){ alert('Gat ekki sótt tímabók: '+(e.message||e)); }
      finally { btn.textContent = old; btn.disabled = false; }
    };

    // Tímaskýrsla: open the editable staff-attendance sheet (edit hours → save + PDF).
    document.getElementById('gr-timabok').onclick = () => openTimabok(name, month);
    // Re-check sync status if the operator edits the hours by hand too.
    ['gr-dvh','gr-evh'].forEach(id => document.getElementById(id).addEventListener('change', () =>
      checkTimabokSync(name, month, numv('gr-dvh'), numv('gr-evh'), grPeriodQS, (typeof grTbkLive === 'function') ? grTbkLive() : null)));

    // ── Innfelld, lifandi-tengd Tímaskýrsla (compact + ⤢ stækkun til hægri) ──────
    // Breyti ég tíma í töflunni → tbkYfSplit reiknar dagvinnu/yfirvinnu → Dagvinna/
    // Yfirvinna-reitirnir uppfærast → draw() endurteiknar reikninginn samstundis.
    // Sami geymslustaður og Tímaskýrslu-modalinn (state.ui.timabok_edits[key]).
    try {
      ensureTbkPanelCss();
      const tbkKey = name+'|'+month;
      const tbkSaved0 = (state.ui && state.ui.timabok_edits && state.ui.timabok_edits[tbkKey]) || null;
      // 16.11.2026: eintak sem nær ekki yfir samreikningstímabilið er hunsað (tbkEditGilt) — lifandi Tímavera sótt í staðinn.
      const tbkSaved = tbkEditGilt(tbkSaved0, month, grPeriod && grPeriod.from) ? tbkSaved0 : null;
      let tbkRows = [];
      // 16.11.2026: án vistaðs vals fylgir yfirvinnu-hakið DRÖGUNUM (yfirvinna > 0) eða Verðskrá (yfirvinna_samningur). Áður
      // var það alltaf AF, svo ein línubreyting eða „🔄 Endursækja" setti yfirvinnu í 0 þegjandi (Fjallaböðin: −200 þús. kr).
      // HAKIÐ RÆÐUR (Agnar 16.11.2026: „ekki reglu, frekar bara hak þarna"): engin Verðskrár-regla þvingar það af eða á.
      // Vistað val notandans gildir; án þess er hakið á ef drögin bera þegar yfirvinnu (eða samningsbundin í Verðskrá).
      let tbkYf = (tbkSaved && tbkSaved.yfirvinna)
        ? { on: !!tbkSaved.yfirvinna.on, thr:(Number(tbkSaved.yfirvinna.thr)>0?Number(tbkSaved.yfirvinna.thr):8) }
        : { on: (evH > 0) || pgRow.yfirvinna_samningur === true, thr:8 };
      const tbkNum = s => Number(String(s).replace(',','.').replace(/[^\d.]/g,''))||0;
      grTbkLive = () => ({ rows: tbkRows, yf: { on: tbkYf.on, thr: tbkYf.thr } });
      const tbkSort = () => tbkRows.sort((a,b)=> String(b.date).localeCompare(String(a.date)) || String(a.employee).localeCompare(String(b.employee),'is'));
      const tbkPersist = () => { state.ui=state.ui||{}; state.ui.timabok_edits=state.ui.timabok_edits||{}; state.ui.timabok_edits[tbkKey]={ rows:tbkRows.map(r=>({...r})), yfirvinna:{on:tbkYf.on,thr:tbkYf.thr}, saved_at:new Date().toISOString() }; save(); };
      const tbkSync = persist => { const t=tbkYfSplit(tbkRows,tbkYf); const dv=document.getElementById('gr-dvh'), ev=document.getElementById('gr-evh'); if(dv) dv.value=String(Math.round(t.dv*100)/100).replace('.',','); if(ev) ev.value=String(Math.round(t.yf*100)/100).replace('.',','); if(typeof draw==='function') draw(); if(persist) tbkPersist(); if(typeof checkTimabokSync==='function') try{ checkTimabokSync(name, month, numv('gr-dvh'), numv('gr-evh'), grPeriodQS, { rows: tbkRows, yf: tbkYf }); }catch(_e){} };
      function paintTbk(){
        const body=document.getElementById('gr-tbk-body'); if(!body) return;
        const t=tbkYfSplit(tbkRows,tbkYf), rs=tbkRowSplit(tbkRows,tbkYf);
        const sum=document.getElementById('gr-tbk-sum'); if(sum) sum.textContent = tbkRows.length ? (_phr(t.total)+' klst'+(t.on?' · dv '+_phr(t.dv)+' · yf '+_phr(t.yf):'')) : 'engar línur';
        // Dagsetning sem DD/MM/ÁÁÁÁ texti (15.10.2026): <input type="date"> sýndi 09/23/2026 á en-US vöfrum.
        const rowsHtml = tbkRows.map((r,i)=>`<div class="gr-tbk-r${t.on?' on':''}"><input type="text" inputmode="numeric" maxlength="10" placeholder="dd/mm/áááá" value="${escapeAttr(r.date?dmy(r.date):'')}" data-tf="date" data-ti="${i}"><input type="text" value="${escapeAttr(r.employee)}" data-tf="employee" data-ti="${i}" placeholder="Nafn"><input type="text" value="${escapeAttr(r.time_in)}" data-tf="time_in" data-ti="${i}" placeholder="08:00"><input type="text" value="${escapeAttr(r.time_out)}" data-tf="time_out" data-ti="${i}" placeholder="16:00"><input type="text" inputmode="decimal" value="${escapeAttr(String(r.hours))}" data-tf="hours" data-ti="${i}" class="num">${t.on?`<span class="dv">${_phr(rs[i].dv)}</span><span class="yf">${rs[i].yf>0?_phr(rs[i].yf):''}</span>`:''}<button class="gr-tbk-del" data-td="${i}" title="Fjarlægja">✕</button></div>`).join('');
        body.innerHTML = `<div class="gr-tbk-tbl${t.on?' on':''}"><div class="gr-tbk-r head${t.on?' on':''}"><span>Dags.</span><span>Starfsm.</span><span>Inn</span><span>Út</span><span>Tímar</span>${t.on?'<span class="r">Dagv.</span><span class="r">Yfirv.</span>':''}<span></span></div>${rowsHtml||'<div class="gr-tbk-empty">Engar línur — bættu við með ＋.</div>'}</div><div class="gr-tbk-foot"><label><input type="checkbox" id="gr-tbk-yf" ${t.on?'checked':''}> Yfirvinna</label><input type="text" inputmode="decimal" id="gr-tbk-thr" value="${escapeAttr(tbkThrTxt(tbkYf.thr))}" ${t.on?'':'disabled'} title="klst/dag — umfram = yfirvinna"><span class="tot">Σ ${_phr(t.total)} klst${t.on?` → dagv <b>${_phr(t.dv)}</b> · yfirv <b>${_phr(t.yf)}</b>`:''}</span></div>`;
        // 16.11.2026 (Agnar: „ég er að lagfæra tímana inn á efnislistanum, en það vill ekki uppfærast í útreikninginn"): breyting á
        // INN eða ÚT uppfærði aðeins textann — TÍMAR stóðu óbreyttir, svo hvorki dagvinna, yfirvinna né upphæð hreyfðust.
        // Nú reiknast TÍMAR = ÚT − INN (tbkKlstMilli) þegar bæði eru gild klukka; beinn innsláttur í TÍMAR ræður áfram sjálfur.
        body.querySelectorAll('input[data-ti]').forEach(inp=> inp.addEventListener('change', ()=>{ const i=+inp.dataset.ti, f=inp.dataset.tf; tbkRows[i][f]= f==='hours'? tbkNum(inp.value) : f==='date' ? (ymd(inp.value) || tbkRows[i][f]) : inp.value;
          if(f==='time_in' || f==='time_out'){ const h = tbkKlstMilli(tbkRows[i].time_in, tbkRows[i].time_out); if(h != null) tbkRows[i].hours = h; }
          tbkSync(true); paintTbk(); }));
        body.querySelectorAll('[data-td]').forEach(b=> b.onclick=()=>{ tbkRows.splice(+b.dataset.td,1); tbkSync(true); paintTbk(); });
        const yfc=body.querySelector('#gr-tbk-yf'), thr=body.querySelector('#gr-tbk-thr');
        if(yfc) yfc.onchange=()=>{ tbkYf.on=yfc.checked; tbkSync(true); paintTbk(); };
        if(thr) thr.addEventListener('change', ()=>{ const v=tbkNum(thr.value); tbkYf.thr=v>0?v:8; tbkSync(true); paintTbk(); });
        // Strimillinn í 02 ber ALLTAF saman við það sem þessi tafla sýnir (16.11.2026) — líka eftir upphaflegu hleðsluna.
        if(tbkRows.length && typeof checkTimabokSync==='function') try{ checkTimabokSync(name, month, numv('gr-dvh'), numv('gr-evh'), grPeriodQS, { rows: tbkRows, yf: tbkYf }); }catch(_e){}
      }
      // Yfirvinnu-stillingin er sett HEDAN (kafli 02 speglar hana) - beint i tbkYf svo
      // endurteikning panelsins geti ekki etid breytinguna a leidinni.
      bg.__tbkSetYf = (on, thr) => { tbkYf.on = !!on; const v = tbkNum(thr); if(v > 0) tbkYf.thr = v; tbkSync(true); paintTbk(); };
      bg.__tbkGetYf = () => ({ on: !!tbkYf.on, thr: tbkYf.thr });
      // „Samræma við tímabók" (kafli 02): tímar reikningsins = þessi tafla, með hakinu og þröskuldinum hér. false = engar línur.
      bg.__tbkSamraema = () => { if(!tbkRows.length) return false; tbkSync(true); paintTbk(); return true; };
      if(tbkSaved && Array.isArray(tbkSaved.rows)){ tbkRows=tbkSaved.rows.map(r=>({...r})); tbkSort(); paintTbk(); }
      else if(name && /^\d{4}-\d{2}$/.test(String(month))){ fetch(`/api/timabok?worksite=${encodeURIComponent(name)}&${grPeriodQS}`).then(r=>r.json()).then(d=>{ tbkRows=(d.rows||[]).map(r=>({date:r.date||'',employee:r.employee||'',time_in:r.time_in||'',time_out:r.time_out||'',hours:Number(r.hours)||0})); tbkSort(); paintTbk(); }).catch(()=>{ const b=document.getElementById('gr-tbk-body'); if(b) b.innerHTML='<div class="gr-tbk-empty">Gat ekki sótt Tímaveru — bættu við með ＋.</div>'; }); }
      else { paintTbk(); }
      // ＋ vistar strax (03.09.2026): áður tapaðist ný lína ef gluggi var lokaður/endurhlaðinn áður en reitur var fylltur.
      { const a=document.getElementById('gr-tbk-add'); if(a) a.onclick=()=>{ tbkRows.unshift({date:(/^\d{4}-\d{2}$/.test(String(month))?month:'')+'-01',employee:'',time_in:'',time_out:'',hours:0}); paintTbk(); tbkPersist(); }; }
      // 16.11.2026 (Agnar: „ruslið uppfærist ekki"): 🔄 las aðeins timavera_entries í grunninum, og sjálfvirka sóknin (á 2 tíma
      // fresti) nær AÐEINS 3 daga aftur — leiðrétting í Tímaveru á eldri dögum (Tindasel 29.10–09.11) kom því aldrei inn, sama
      // hve oft var ýtt. Nú sækir 🔄 tímabil draganna BEINT úr Tímaveru fyrst (/api/timavera-pull speglar heila daga í glugganum:
      // breytt færsla færist, eydd hverfur) og les svo tímabókina. Náist ekki í Tímaveru er lesið úr grunninum og sagt frá því.
      { const rf=document.getElementById('gr-tbk-refetch'); if(rf) rf.onclick=async ()=>{
          if(!name||!/^\d{4}-\d{2}$/.test(String(month)) || rf.disabled) return;
          if(!confirm('Sækja tímafærslur þessa tímabils beint úr Tímaveru og henda handvirkum breytingum í töflunni?')) return;
          const sumEl = document.getElementById('gr-tbk-sum'), gamalt = rf.innerHTML;
          rf.disabled = true; rf.style.opacity = '.5'; if(sumEl) sumEl.textContent = 'sæki úr Tímaveru…';
          let athugasemd = '';
          try{
            const mr = grPeriod ? { fra: grPeriod.from, til: grPeriod.to } : monthRange(month);
            const til1 = new Date(mr.til + 'T00:00:00.000Z'); til1.setUTCDate(til1.getUTCDate() + 1);
            const nu = new Date(), til = til1 > nu ? nu : til1;
            const pr = await fetch('/api/timavera-pull?from=' + encodeURIComponent(mr.fra + 'T00:00:00.000Z') + '&to=' + encodeURIComponent(til.toISOString()), { cache:'no-store' });
            const pj = await pr.json().catch(()=>({}));
            if(!pr.ok || pj.ok === false) throw new Error(pj.error || ('HTTP ' + pr.status));
          }catch(e){ athugasemd = ' — náði ekki beint í Tímaveru (' + String((e && e.message) || e).slice(0, 60) + '), sýni það sem er í grunninum'; }
          try{
            const d = await fetch(`/api/timabok?worksite=${encodeURIComponent(name)}&${grPeriodQS}`, { cache:'no-store' }).then(r=>r.json());
            tbkRows=(d.rows||[]).map(r=>({date:r.date||'',employee:r.employee||'',time_in:r.time_in||'',time_out:r.time_out||'',hours:Number(r.hours)||0})); tbkSort(); tbkSync(true); paintTbk();
          }catch(_){ athugasemd = ' — gat ekki lesið tímabókina'; paintTbk(); }
          rf.disabled = false; rf.style.opacity = ''; rf.innerHTML = gamalt;
          const $st = document.getElementById('gr-save-st'); if($st) $st.textContent = athugasemd ? ('🔄' + athugasemd) : '🔄 Tímar sóttir úr Tímaveru ' + new Date().toLocaleTimeString('is-IS', { hour:'2-digit', minute:'2-digit' });
        }; }
      { const ex=document.getElementById('gr-tbk-expand'); if(ex) ex.onclick=()=>{ const m=bg.querySelector('.gr-modal'); if(m) m.classList.toggle('gr-tbk-open'); }; }
    } catch(_tbkErr){ /* innfellda tímaskýrslan mistókst — ritillinn virkar samt */ }
  }

  // ===== Heklureitur — Efnislisti · göt (Agnar 06.10.2026) =====
  // „Ný tegund af Efnislista sem á við bara fyrir Heklureit — reikningurinn/uppkastið bara út frá
  // fjölda kláraðra gata per mánuð, verðið úr google sheets skjalinu … engin tímaveru verð eða
  // efniskostnaður, gjaldið per gat felur bæði í sér." Magn = kláraðar brunalokanir (Done) í Ajour
  // í mánuðinum (/api/gata-uppgjor?klarad=1); verð = hole_size_rates scope 'heklureitur'.
  // Vistast sem venjuleg drög (invoice_drafts) — línurnar í materials_jsonb með gat:true,
  // materials_total 0 (enginn efniskostnaður) og fixed_total = samtala svo Kröfu yfirlit sýni fast verð.
  async function openHeklureitur(name, monthArg){
    // Mánuður: gefinn (mánaðarval í glugganum) eða mánuður Gerðar reikninga. Glugginn á eigið
    // mánaðarval (06.10.2026) — síðan stóð á ágúst og drög vistuðust á 0 kr fyrir mánuð án gata.
    const month = monthArg || state.ui.gr_month;
    const SIDASTI = (()=>{ const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()-1); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); })();
    const NUNA = (()=>{ const d = new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); })();
    const manVal = (()=>{ const out = []; const d = new Date(); d.setDate(1); for(let i = 0; i < 14; i++){ out.push(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')); d.setMonth(d.getMonth()-1); } if(!out.includes(month)) out.push(month); return out.sort().reverse(); })();
    const wsName = /^heklureitur$/i.test(String(name||'').trim()) ? 'Heklu reitur' : name;
    const VSK_PCT = 24;
    const { fra, til } = monthRange(month);
    let existing = DRAFTS[`${wsName}|${month}`];
    const payer = PAYER_OVERRIDE[wsName] || PAYER_OVERRIDE['Heklu reitur'] || {};
    const bg = document.createElement('div');
    bg.className = 'gr-modal-bg boss';
    bg.innerHTML = `
      <style>
        .hk-tbl{width:100%;border-collapse:collapse;font-size:13px}
        .hk-tbl th{font-family:var(--font-mono,ui-monospace,monospace);font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted,#6f685c);font-weight:600;text-align:right;padding:4px 6px;border-bottom:1px solid var(--line-2,#d9d3c6)}
        .hk-tbl th:first-child{text-align:left}
        .hk-tbl td{padding:5px 6px;border-bottom:1px solid var(--line,#e6e1d6);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
        .hk-tbl td.l{text-align:left;white-space:normal}
        .hk-tbl td.aj{color:var(--muted,#6f685c);font-family:var(--font-mono,ui-monospace,monospace);font-size:12px}
        .hk-tbl tr.hk-diff td.aj{color:#7a5a12;font-weight:700}
        .hk-tbl input{width:64px;text-align:right;padding:5px 6px;font:inherit;font-variant-numeric:tabular-nums;background:var(--input-bg,#f6f3ec);border:1px solid var(--edge,#c9c2b3);border-radius:4px;box-shadow:var(--well-shadow,inset 0 2px 3px rgba(22,21,19,.12))}
        .hk-tbl tr.hk-zero td{color:var(--muted-2,#8f8776)}
        .hk-tbl tfoot td{border-bottom:0;font-weight:700;padding-top:8px}
        .hk-x{border:0;background:transparent;color:var(--muted-2,#8f8776);cursor:pointer;font-size:15px;padding:0 2px}
        .hk-add{display:flex;gap:8px;align-items:center;margin-top:10px}
        .hk-add select{flex:1;min-width:0;height:34px;padding:0 8px;background:var(--input-bg,#f6f3ec);border:1px solid var(--edge,#c9c2b3);border-radius:4px;font:inherit;font-size:13px}
        .hk-src{font-size:12.5px;line-height:1.5;color:var(--ink-2,#4a463f);margin:0 0 10px;padding:9px 11px;border:1px solid var(--line-2,#d9d3c6);border-radius:5px;background:linear-gradient(180deg,#fbf9f5,#f1ede4)}
        .hk-src b{color:var(--ink,#161513)}
        .hk-days{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
        .hk-days span{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;padding:2px 7px;border-radius:10px;background:#fff;border:1px solid var(--line-2,#d9d3c6);color:var(--ink-2,#4a463f)}
        .hk-warn{font-size:12.5px;line-height:1.5;margin:10px 0 0;padding:8px 11px;border:1px solid #d9b25a;border-radius:5px;background:linear-gradient(180deg,#fbf3d9,#f4e6b8);color:#3e2c06}
        .hk-stale{border-color:#c0392b;background:linear-gradient(180deg,#fdecea,#f8d7d3);color:#7a1d14}
        .gr-modal-bg.boss #hk-save{height:38px;padding:0 20px;border:1px solid #5a4410;border-top-color:#f7e6b8;border-bottom-color:#2e2004;border-radius:5px;background:var(--gold-face,linear-gradient(180deg,#f3dc95,#b8892e));color:#161513;font-weight:800;text-shadow:0 1px 0 rgba(255,255,255,.35);box-shadow:var(--gold-bevel-shadow,inset 0 1px 0 rgba(255,255,255,.55),inset 0 -2px 3px rgba(60,40,0,.45),0 3px 6px rgba(22,21,19,.45))}
      </style>
      <div class="gr-modal">
        <header class="gb-head">
          <div class="gb-title">Efnislisti · göt</div>
          <span class="gb-plate">HEKLUREITUR</span>
          <div class="gb-meta">Brunalokanir eftir fjölda kláraðra gata · <b>${escapeHtml(wsName)}</b> · ${dmy(fra)}–${dmy(til)}
            <select id="hk-man" title="Mánuður" style="margin-left:8px;height:26px;border-radius:4px;border:1px solid #3a372f;background:#161513;color:#e8e2d3;font:inherit;font-size:12px;padding:0 6px">${manVal.map(m=>`<option value="${m}"${m===month?' selected':''}>${escapeHtml(monthLabel(m))}${m===NUNA?' (líðandi)':''}</option>`).join('')}</select></div>
          <span class="gb-status${existing&&existing.updated_at?'':' unsaved'}" id="hk-hd-status"><i class="boss-led"></i><span id="hk-hd-status-t">${(()=>{const t=existing&&existing.updated_at?new Date(existing.updated_at):null;return t&&!isNaN(t)?('vistað '+String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0')):'óvistað';})()}</span></span>
          <button class="gr-x" id="hk-close" type="button" title="Loka">×</button>
        </header>
        <div class="gb-kpi">
          <div class="k"><span class="kl">Göt</span><span class="kv" id="hk-k-got">—</span></div>
          <div class="k"><span class="kl">Stærðir</span><span class="kv" id="hk-k-st">—</span></div>
          <div class="k"><span class="kl">Án vsk</span><span class="kv" id="hk-k-net">—</span></div>
          <div class="k"><span class="kl">Vsk ${VSK_PCT}%</span><span class="kv" id="hk-k-vsk">—</span></div>
          <div class="k total"><span class="kl">Samtals með vsk</span><span class="kv" id="hk-k-total">—</span></div>
        </div>
        <div class="gr-form">
          <section class="gb-sec" data-sec="01">
            <div class="gb-sec-h"><span class="boss-plate">01</span><span class="gb-sec-t">Verkkaupi</span><span class="gb-sec-sub" id="hk-sub-01"></span><span class="gb-caret">›</span></div>
            <div class="gb-sec-b">
              <div class="gb-r2">
                <div class="gr-f"><label>Verkkaupi</label><input id="hk-cust" value="${escapeAttr((existing&&existing.customer_name)||payer.name||'')}"></div>
                <div class="gr-f"><label>Kennitala</label><input id="hk-kt" value="${escapeAttr((existing&&existing.kennitala)||payer.kt||'')}" placeholder="000000-0000"></div>
              </div>
              <div class="gb-r2">
                <div class="gr-f"><label>Heimilisfang</label><input id="hk-addr" value="${escapeAttr((existing&&existing.heimilisfang)||payer.addr||'')}" placeholder="Heimilisfang verkkaupa"></div>
                <div class="gr-f"><label>Netfang</label><input id="hk-email" type="email" value="${escapeAttr((existing&&existing.netfang)||'')}" placeholder="netfang@verkkaupi.is" autocomplete="off"></div>
              </div>
            </div>
          </section>
          <section class="gb-sec" data-sec="02">
            <div class="gb-sec-h"><span class="boss-plate">02</span><span class="gb-sec-t">Brunalokanir</span><span class="gb-sec-sub">kláruð göt úr Ajour · ${escapeHtml(monthLabel(month))}</span><b class="gb-sec-sum" id="hk-sum-02"></b><span class="gb-caret">›</span></div>
            <div class="gb-sec-b" id="hk-body"><div class="gr-loading">Sæki talningu úr Ajour…</div></div>
          </section>
          <div class="gr-actions">
            <button class="gr-btn" id="hk-save" type="button">💾 Vista drög</button>
            <div class="gb-grp"><button class="gr-btn" id="hk-pdf" type="button" title="Vista PDF (fer í „Vistuð PDF-skjöl", Kröfu yfirlit og bókun)">📄 Vista PDF</button><button class="gr-btn" id="hk-print" type="button">🖨 Prenta</button></div>
            <div class="gb-more"><button class="gr-btn" id="hk-reset" type="button" title="Setja magn aftur eins og Ajour segir">↺ Magn úr Ajour</button><button class="gr-btn" id="hk-close2" type="button">Loka</button></div>
            <span id="hk-st" style="font-size:12px;color:var(--muted);flex-basis:100%"></span>
          </div>
        </div>
        <div class="gr-prev"><div class="gr-doc" id="hk-doc"></div></div>
      </div>`;
    document.body.appendChild(bg);
    let dirty = false;
    const setDirty = (v) => { dirty = v; const s=document.getElementById('hk-hd-status'); if(s){ s.classList.toggle('unsaved', !!v || !(existing&&existing.updated_at)); } if(v){ const t=document.getElementById('hk-hd-status-t'); if(t) t.textContent='óvistað'; } };
    const close = (force) => { if(dirty && force!==true && !confirm('Óvistaðar breytingar á Efnislistanum tapast ef þú lokar núna.\n\nLoka samt?')) return; bg.remove(); };
    bg.addEventListener('click', e => { if(e.target===bg) close(); });
    document.getElementById('hk-close').onclick = () => close();
    document.getElementById('hk-close2').onclick = () => close();
    document.getElementById('hk-man').onchange = (e) => {
      const m = e.target.value;
      if(dirty && !confirm('Óvistaðar breytingar tapast ef þú skiptir um mánuð. Halda áfram?')){ e.target.value = month; return; }
      bg.remove(); openHeklureitur(name, m);
    };
    bg.querySelectorAll('.gb-sec-h').forEach(h => h.onclick = () => h.parentElement.classList.toggle('collapsed'));
    const $body = document.getElementById('hk-body');

    let data;
    try{
      const resp = await fetch(`/api/gata-uppgjor?worksite=${encodeURIComponent(wsName)}&month=${encodeURIComponent(month)}&klarad=1&drog=1`);
      data = await resp.json();
      if(!resp.ok) throw new Error(data.error || ('HTTP '+resp.status));
    }catch(e){
      $body.innerHTML = `<div class="hk-warn hk-stale">Gat ekki sótt talningu úr Ajour (${escapeHtml(e.message||String(e))}).</div>`;
      return;
    }
    // 04.12.2026: drögin geta hafa uppfærst á þjóninum (sjálfvirk talning) síðan síðan var hlaðin — nýjasta röðin ræður.
    const dr = data.drag || null;
    if(dr && (!existing || (existing.id === dr.id && existing.updated_at !== dr.updated_at))){
      try{
        const rod = (await fetch(`/api/invoice-drafts?worksite=${encodeURIComponent(wsName)}`, { cache:'no-store' }).then(r => r.ok ? r.json() : []));
        const ny = (Array.isArray(rod) ? rod : (rod.drafts||rod.rows||[])).find(d => d.id === dr.id);
        if(ny){
          existing = ny; DRAFTS[`${wsName}|${month}`] = ny;
          [['hk-cust','customer_name'],['hk-kt','kennitala'],['hk-addr','heimilisfang'],['hk-email','netfang']].forEach(([id,k]) => { const el = document.getElementById(id); if(el && ny[k]) el.value = ny[k]; });
        }
      }catch(_){ /* eldra eintakið stendur; vistun varar við árekstri (409) */ }
    }
    // Ósend drög fylgja Ajour (netlify/functions/_gata-magn.js); send og reikningsfærð halda vistuðu magni.
    let talidUpp = !!(dr && !dr.frosid && dr.breytt && existing && existing.id === dr.id);
    const allRates = (data.all_rates||[]).filter(r => r.rate_an_vsk > 0);
    const rateKey = r => `${r.size_min_mm}-${r.size_max_mm}`;
    const rateByKey = new Map(allRates.map(r => [rateKey(r), r]));
    const ajourByKey = {};
    for(const h of (data.holes||[])) ajourByKey[`${h.size_min_mm}-${h.size_max_mm}`] = Number(h.stakar)||0;

    // Línur: vistuð drög (gat-línur) ráða magni; annars Ajour. Ajour-talan sést alltaf til hliðar.
    const saved = existing && Array.isArray(existing.materials_jsonb) ? existing.materials_jsonb.filter(m => m && m.gat) : [];
    // Fyrsta opnun: (a) mánuður án nokkurra kláraðra gata (og án vistaðra gatalína) fyrir síðasta heila mánuð,
    // eða (b) líðandi mánuður meðan síðasti heili mánuður er ósendur → síðasti heili mánuður (sá sem á að rukka).
    const sidSendur = (d => !!(d && (d.payday_invoice_id || d.status === 'invoiced')))(DRAFTS[`${wsName}|${SIDASTI}`]);
    const tomur = !Object.values(ajourByKey).some(v => v > 0) && !saved.some(m => Number(m.qty) > 0);
    if(!monthArg && ((month < SIDASTI && tomur) || (month === NUNA && !sidSendur))){
      bg.remove();
      const w = await openHeklureitur(name, SIDASTI);
      const st = document.getElementById('hk-st');
      if(st && !st.textContent) st.textContent = (month === NUNA ? monthLabel(month)+' er ekki búinn' : 'Engin kláruð göt í '+monthLabel(month))+' — opnaði '+monthLabel(SIDASTI)+'. Annar mánuður: veldu í hausnum.';
      return w;
    }
    let qty = {};
    // Flutt göt (kláruð í öðrum mánuði, `flutt` á línunni) eru föst viðbót — haldast líka við „Magn úr Ajour".
    const flutt = {};
    const fromAjour = () => { const q = {}; for(const [k,v] of Object.entries(ajourByKey)) if(v>0) q[k] = v; for(const [k,v] of Object.entries(flutt)) q[k] = (q[k]||0) + v; return q; };
    const grunnur = talidUpp ? dr.linur : saved;
    for(const m of grunnur){ if(Number(m.flutt)>0) flutt[`${m.size_min_mm}-${m.size_max_mm}`] = Number(m.flutt); }
    if(grunnur.length){ for(const m of grunnur){ const k = `${m.size_min_mm}-${m.size_max_mm}`; if(rateByKey.has(k)) qty[k] = Number(m.qty)||0; } }
    else qty = fromAjour();
    const shownKeys = () => allRates.map(rateKey).filter(k => (qty[k]||0) > 0 || (ajourByKey[k]||0) > 0 || k in qty);

    const fr = data.ferskleiki || {};
    const fmtTs = s => { if(!s) return '—'; const t = new Date(s); if(isNaN(t)) return String(s); return dmy(t.toISOString().slice(0,10)) + ' kl. ' + String(t.getHours()).padStart(2,'0') + ':' + String(t.getMinutes()).padStart(2,'0'); };
    const dagar = Object.entries(data.by_day||{}).sort((a,b)=>a[0].localeCompare(b[0]));
    // Ferskleiki = nýjasta af samstillingu brúarinnar (app_kv ajour_radir_sync) og síðasta innlestri.
    const ferskt = [fr.last_sync, fr.last_import].filter(Boolean).sort().pop() || null;
    const stale = ferskt && (Date.now() - new Date(ferskt).getTime()) > 3*864e5 && til >= String(ferskt).slice(0,10);

    const lines = () => shownKeys().map(k => { const r = rateByKey.get(k); const q = Number(qty[k])||0; return { key:k, label:r.label, size_label:r.size_label, size_min_mm:r.size_min_mm, size_max_mm:r.size_max_mm, price:r.rate_an_vsk, qty:q, total:Math.round(q*r.rate_an_vsk), ajour: ajourByKey[k]||0, opin: (data.opnar_staerdir||{})[k]||0, flutt: Math.max(0, Math.min(flutt[k]||0, q - (ajourByKey[k]||0))) }; });
    // 02.11.2026 (Agnar: „setja hak í að rukka staðfestingu brunalokana"): ein lína GR_STADF (20.000 án vsk),
    // geymd í invoice_drafts.stadfesting og tekin með í fixed_total — sama og í Efnislista Tímaveru-verka.
    let stadf = !!(existing && Number(existing.stadfesting) > 0);
    const calc = () => { const ls = lines().filter(l => l.qty > 0); const st = stadf ? GR_STADF : 0; const net = ls.reduce((a,l)=>a+l.total,0) + st; const vsk = Math.round(net*VSK_PCT/100); return { ls, stadf: st, net, vsk, total: net+vsk, got: ls.reduce((a,l)=>a+l.qty,0) }; };

    const renderBody = () => {
      const ls = lines();
      const used = new Set(ls.map(l=>l.key));
      const opnar = data.opnar||[], unm = data.unmapped||[];
      $body.innerHTML = `
        <div class="hk-src${stale?' hk-stale':''}">
          Magn = <b>kláraðar brunalokanir</b> (Done) skráðar í Ajour ${escapeHtml(dmy(fra))}–${escapeHtml(dmy(til))}, verð úr Heklureits-verðskránni.
          <br>Ósend drög telja sjálf úr Ajour (á 2 tíma fresti) þar til þau eru send; handvirk leiðrétting á magni helst.${dr && dr.frosid ? ' <b>Þessi mánuður er festur:</b> '+escapeHtml(dr.frosid)+'.' : ''}
          ${stale?'<br><b>⚠ Gögnin úr Ajour eru gömul</b> — sæktu nýjustu skráningar áður en þú sendir.':''}
          <br>Síðast sótt úr Ajour: <b>${escapeHtml(fmtTs(ferskt))}</b> · nýjasta skráning: <b>${escapeHtml(fr.last_registration?dmy(fr.last_registration):'—')}</b>
          ${dagar.length?`<div class="hk-days">${dagar.map(([d,n])=>`<span>${escapeHtml(dmy(d).slice(0,5))} · ${n}</span>`).join('')}</div>`:''}
        </div>
        <table class="hk-tbl">
          <thead><tr><th>Gatastærð</th><th title="Kláruð göt í Ajour">Ajour</th><th>Magn</th><th>Einingaverð</th><th>Samtals án vsk</th><th></th></tr></thead>
          <tbody>${ls.length ? ls.map(l => `
            <tr class="${l.qty!==l.ajour?'hk-diff':''} ${l.qty?'':'hk-zero'}">
              <td class="l" title="${escapeAttr(l.label)}"><b>${escapeHtml(String(l.label).replace(/^Brunalokanir á stærðum\s*/,''))}</b></td>
              <td class="aj">${l.ajour||'–'}<small data-hk-fl title="Göt kláruð í öðrum mánuði og bætt á þennan reikning">${l.flutt?' +'+l.flutt+' flutt':''}</small></td>
              <td><input type="number" min="0" step="1" inputmode="numeric" data-hk-q="${l.key}" value="${l.qty||''}"></td>
              <td>${fmt(l.price)}</td>
              <td data-hk-t="${l.key}">${l.qty?fmt(l.total):'–'}</td>
              <td>${l.ajour?'':`<button type="button" class="hk-x" data-hk-rm="${l.key}" title="Fjarlægja línu">✕</button>`}</td>
            </tr>`).join('') : `<tr><td class="l" colspan="6" style="color:var(--muted)">Engin kláruð göt skráð í Ajour í ${escapeHtml(monthLabel(month))}.</td></tr>`}</tbody>
          <tfoot><tr><td class="l">Samtals</td><td class="aj">${ls.reduce((a,l)=>a+l.ajour,0)||'–'}</td><td id="hk-f-got"></td><td></td><td id="hk-f-net"></td><td></td></tr></tfoot>
        </table>
        <div class="hk-add"><select id="hk-add-sel"><option value="">＋ Bæta við gatastærð…</option>${allRates.filter(r=>!used.has(rateKey(r))).map(r=>`<option value="${rateKey(r)}">${escapeHtml(r.label)} — ${fmt(r.rate_an_vsk)} kr</option>`).join('')}</select></div>
        <label class="hk-stadf" style="display:flex;align-items:center;gap:10px;margin:10px 0 4px;padding:10px 12px;border:1px solid var(--line-2);border-radius:8px;cursor:pointer;font-size:13.5px"><input type="checkbox" id="hk-stadf" ${stadf?'checked':''} style="width:17px;height:17px;accent-color:var(--gold-600,#a8801f);flex:none"><span style="flex:1"><b>Rukka staðfestingu brunalokana</b></span><span style="color:var(--muted)">${fmt(GR_STADF)} kr án vsk</span></label>
        ${(data.samraemt||[]).length?`<div class="hk-src" style="margin-top:8px"><b>Fært á verðskrárbil:</b> ${data.samraemt.map(s=>escapeHtml(s.group)+' × '+s.stakar+' → '+escapeHtml(String(s.label||s.size_label).replace(/^Brunalokanir á stærðum\s*/,''))).join(', ')} <span style="color:var(--muted)">(miðja flokksins ræður bilinu)</span></div>`:''}
        ${opnar.length?`<div class="hk-warn"><b>Ekki kláruð í Ajour (ekki talin með):</b> ${opnar.map(o=>escapeHtml(o.group)+' × '+o.stakar).join(', ')}. Bættu við magni ef þau eiga að rukkast núna.</div>`:''}
        ${unm.length?`<div class="hk-warn"><b>Flokkur sem passar ekki við verðskrána:</b> ${unm.map(u=>escapeHtml(u.group)+' × '+u.stakar).join(', ')} — veldu rétta stærð í „Bæta við gatastærð" og settu magnið inn.</div>`:''}`;
      $body.querySelectorAll('[data-hk-q]').forEach(inp => inp.addEventListener('input', () => {
        const v = Math.max(0, Math.round(Number(inp.value)||0)); qty[inp.dataset.hkQ] = v;
        const l = lines().find(x=>x.key===inp.dataset.hkQ);
        const tr = inp.closest('tr'); if(tr && l){ tr.classList.toggle('hk-diff', l.qty!==l.ajour); tr.classList.toggle('hk-zero', !l.qty); const fl = tr.querySelector('[data-hk-fl]'); if(fl) fl.textContent = l.flutt?' +'+l.flutt+' flutt':''; }
        const cell = $body.querySelector(`[data-hk-t="${inp.dataset.hkQ}"]`); if(cell && l) cell.textContent = l.qty?fmt(l.total):'–';
        const st0 = document.getElementById('hk-st'); if(st0) st0.textContent = '';
        setDirty(true); refresh();
      }));
      $body.querySelectorAll('[data-hk-rm]').forEach(b => b.onclick = () => { delete qty[b.dataset.hkRm]; setDirty(true); renderBody(); refresh(); });
      const stb = document.getElementById('hk-stadf'); if(stb) stb.onchange = () => { stadf = stb.checked; setDirty(true); refresh(); };
      const sel = document.getElementById('hk-add-sel');
      sel.onchange = () => { if(!sel.value) return; qty[sel.value] = qty[sel.value] || 0; setDirty(true); renderBody(); refresh(); const inp = $body.querySelector(`[data-hk-q="${sel.value}"]`); if(inp) inp.focus(); };
    };

    const docHtml = (c) => {
      const cust = document.getElementById('hk-cust').value.trim(), kt = document.getElementById('hk-kt').value.trim(), addr = document.getElementById('hk-addr').value.trim();
      const kr = n => fmt(n)+' kr.';
      return `
        <div class="gr-doc-top"><img class="gr-doc-logo" src="${escapeAttr(getLogo())}" alt="" onerror="this.style.display='none'"><div class="gr-doc-sub">Verðskrá / tilboð</div></div>
        <div class="gr-doc-meta"><div>${dmy(fra)} til ${dmy(til)}</div><div class="gr-doc-ws">${escapeHtml(wsName)}</div>${[cust, kt?'kt. '+kt:'', addr].filter(Boolean).map(escapeHtml).join('<br>')}</div>
        <table class="gr-efni">
          <thead><tr><td></td><td class="p">Án vsk</td><td class="m">Magn</td><td class="t">Samtals</td></tr></thead>
          <tbody>
            <tr class="sec"><td colspan="4">Brunalokanir</td></tr>
            ${c.ls.map(l=>`<tr><td class="l">${escapeHtml(l.label)}</td><td class="p">${kr(l.price)}</td><td class="m">${l.qty}</td><td class="t">${kr(l.total)}</td></tr>`).join('') || '<tr><td class="l" colspan="4">—</td></tr>'}
            ${c.stadf?`<tr class="sec"><td colspan="4">Aukagjöld</td></tr><tr><td class="l">Staðfesting brunalokana</td><td class="p">${kr(c.stadf)}</td><td class="m">1</td><td class="t">${kr(c.stadf)}</td></tr>`:''}
            <tr class="sub"><td colspan="3">Samtals án vsk</td><td class="t">${kr(c.net)}</td></tr>
            <tr class="sub"><td colspan="3">Vsk (${VSK_PCT}%)</td><td class="t">${kr(c.vsk)}</td></tr>
            <tr class="grand"><td colspan="3">Samtals með vsk</td><td class="t">${kr(c.total)}</td></tr>
          </tbody>
        </table>`;
    };

    const refresh = () => {
      const c = calc();
      const set = (id, v) => { const e = document.getElementById(id); if(e) e.textContent = v; };
      set('hk-k-got', String(c.got)); set('hk-k-st', String(c.ls.length)); set('hk-k-net', fmt(c.net)); set('hk-k-vsk', fmt(c.vsk)); set('hk-k-total', fmt(c.total)+' kr');
      set('hk-f-got', String(c.got)); set('hk-f-net', fmt(c.net)); set('hk-sum-02', fmt(c.total)+' kr m.vsk');
      set('hk-sub-01', document.getElementById('hk-cust').value.trim());
      document.getElementById('hk-doc').innerHTML = docHtml(c);
      return c;
    };
    ['hk-cust','hk-kt','hk-addr','hk-email'].forEach(id => document.getElementById(id).addEventListener('input', () => { setDirty(true); refresh(); }));
    renderBody(); refresh();
    if(talidUpp){ const st = document.getElementById('hk-st'); if(st) st.textContent = `↺ Talið úr Ajour: ${dr.got_adur} → ${dr.got} göt síðan vistað. Vistast þegar þú vistar eða býrð til PDF (annars sjálfkrafa innan 2 klst).`; }

    // 02.11.2026 (Agnar: „gerist ekkert að ýta á magn úr ajour"): segja alltaf hvað gerðist — líka þegar magnið er þegar eins og Ajour.
    document.getElementById('hk-reset').onclick = () => {
      const fyrir = calc().got, ny = fromAjour(), st = document.getElementById('hk-st');
      const breytt = [...new Set([...Object.keys(qty), ...Object.keys(ny)])].filter(k => (Number(qty[k])||0) !== (ny[k]||0)).length;
      if(!breytt){ if(st) st.textContent = `Magnið er þegar eins og Ajour (${fyrir} kláruð göt) — engu breytt.`; return; }
      qty = ny; setDirty(true); renderBody(); const c = refresh();
      if(st) st.textContent = `↺ Magn sett eftir Ajour: ${fyrir} → ${c.got} göt (${breytt} ${breytt===1?'lína breyttist':'línur breyttust'}). Mundu að vista.`;
    };

    const pdfData = () => { const c = calc(); return { ws: wsName, cust: document.getElementById('hk-cust').value.trim(), kt: document.getElementById('hk-kt').value.trim(), addr: document.getElementById('hk-addr').value.trim(), fra, til, lines: c.ls, stadf: c.stadf, net: c.net, vsk: c.vsk, vskPct: VSK_PCT, total: c.total }; };
    const $st = document.getElementById('hk-st');
    const doSave = async (force) => {
      const c = calc();
      $st.textContent = 'Vistar…';
      const cur = DRAFTS[`${wsName}|${month}`];   // drög GLUGGA-mánaðarins (ekki endilega mánuður síðunnar)
      try{
        const rr = await fetch('/api/invoice-drafts', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({
          id: cur?.id || undefined,
          worksite_name: wsName, work_month: month,
          customer_name: document.getElementById('hk-cust').value.trim() || null,
          kennitala: document.getElementById('hk-kt').value.trim() || null,
          heimilisfang: document.getElementById('hk-addr').value.trim() || null,
          netfang: document.getElementById('hk-email').value.trim() || null,
          source: 'ajour',
          hours_dagvinna: 0, hours_eftirvinna: 0, rate_dagvinna: 0, rate_eftirvinna: 0,
          akstur_km: 0, akstur_ferdir: 0, akstur_gjald: 0, smahlutagjald: 0, stadfesting: c.stadf,
          // Lína með magn 0 en göt í Ajour vistast líka: það er handvirk útilokun sem sjálfvirka talningin á að virða.
          materials_jsonb: lines().filter(l => l.qty > 0 || l.ajour > 0).map(l => ({ gat:true, label:l.label, size_label:l.size_label, size_min_mm:l.size_min_mm, size_max_mm:l.size_max_mm, price:l.price, qty:l.qty, total:l.total, ajour:l.ajour, opin:l.opin, ...(l.flutt?{flutt:l.flutt}:{}) })),
          materials_total: 0,
          net_an_vsk: c.net, vsk_amount: c.vsk, total_m_vsk: c.total, fixed_total: c.total || null, discount_pct: 0,
          status: cur?.status || 'draft',
          updated_by: 'efnislisti-got',
          expected_updated_at: cur?.updated_at || null,
          force: force === true ? true : undefined,
        }) });
        if(rr.status === 409){
          const j = await rr.json().catch(()=>({})); const cu = j.current || {};
          $st.textContent = 'Ekki vistað — breytt á annarri vél';
          if(confirm('Þessi drög breyttust á annarri vél ('+(cu.updated_by||'önnur vél')+(cu.updated_at?' · '+new Date(cu.updated_at).toLocaleString('is-IS'):'')+') eftir að þú opnaðir þau.\n\nYfirskrifa með þínu eintaki?')) return doSave(true);
          return false;
        }
        if(!rr.ok) throw new Error('HTTP '+rr.status);
        const d = await rr.json();
        DRAFTS[`${wsName}|${month}`] = d; existing = d; talidUpp = false;
        setDirty(false);
        const t = new Date(); const tt = document.getElementById('hk-hd-status-t'); if(tt) tt.textContent = 'vistað '+String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0');
        document.getElementById('hk-hd-status')?.classList.remove('unsaved');
        $st.textContent = '✓ Vistað — '+fmt(c.total)+' kr m.vsk · birtist í Kröfu yfirliti undir Ósendar';
        renderList();
        return true;
      }catch(e){ $st.textContent = '✗ '+(e.message||e); return false; }
    };
    document.getElementById('hk-save').onclick = () => doSave();
    document.getElementById('hk-pdf').onclick = async () => {
      const btn = document.getElementById('hk-pdf'); const old = btn.textContent;
      btn.textContent = '⏳ Bý til PDF…'; btn.disabled = true;
      try{
        if(dirty || talidUpp){ const ok = await doSave(); if(!ok) return; }   // PDF og drög bera alltaf sömu tölu
        const res = await buildAndSaveGatEfnislistiPdf(wsName, month, pdfData());
        $st.innerHTML = `<span class="pdf-vistad">✓ PDF vistað <a class="pv-btn" href="${escapeAttr(res.webViewLink)}" target="_blank" rel="noopener">Opna</a><a class="pv-btn" href="${escapeAttr(res.downloadUrl)}" target="_blank" rel="noopener">Sækja</a></span>`;
        if(typeof window.__grReloadPdfList==='function') window.__grReloadPdfList();
      }catch(e){ $st.textContent = '✗ '+(e.message||e); alert('Gat ekki vistað PDF: '+(e.message||e)); }
      finally{ btn.textContent = old; btn.disabled = false; }
    };
    document.getElementById('hk-print').onclick = async () => {
      // Nýja skjalaútlitið (30.12.2026): sama síða og PDF-takkinn. Bregðist það prentast gamla skjalið hér að neðan.
      if(snidPrenta('Efnislisti (göt) til prentunar', S => S.skjal({ titill:bhPdfName('Efnislisti', { ws:wsName, month }).replace(/\.pdf$/,''), sidur:[snidGatEfnislistiSida(S, pdfData())], css:snidBhCss() }))) return;
      const w = window.open('', '_blank'); if(!w){ alert('Leyfðu sprettiglugga til að prenta.'); return; }
      const logo = await bhLogoDataUrl();
      const html = document.getElementById('hk-doc').innerHTML.replace(/src="[^"]*"/, logo ? `src="${logo}"` : 'src=""');
      w.document.write(`<!DOCTYPE html><html lang="is"><head><meta charset="utf-8"><title>${escapeHtml(bhPdfName('Efnislisti', { ws:wsName, month }).replace(/\.pdf$/,''))}</title>
        <style>body{font-family:'Times New Roman',Times,serif;color:#000;margin:32px 40px;font-size:13px}@page{size:A4 portrait;margin:14mm}
        .gr-doc-top{margin-bottom:24px}.gr-doc-logo{width:170px;height:auto;display:block}.gr-doc-sub{font-style:italic;color:#555;margin:6px 0 0}
        .gr-doc-meta{margin-bottom:14px;line-height:1.45}.gr-doc-ws{font-weight:700}
        table{width:100%;border-collapse:collapse;font-size:13px}td{padding:3px 4px;vertical-align:bottom}
        thead td{font-style:italic;color:#555;text-align:right}thead td:first-child{text-align:left}
        td.l{text-align:left}td.p,td.m,td.t{text-align:right;white-space:nowrap}td.m{border-bottom:1px solid #000}
        tr.sec td{font-weight:700;padding-top:12px}
        tr.sub td{border-top:1px solid #000;padding-top:4px;text-align:right;font-style:italic;color:#555}tr.sub td.t{font-style:normal;color:#000}
        tr.grand td{border-top:1px solid #000;border-bottom:3px double #000;padding:6px 4px;text-align:right}tr.grand td.t{font-weight:700}
</style></head><body>${html}
        <script>window.onload=function(){window.print();}<\/script></body></html>`);
      w.document.close();
    };
  }

  // ===== Nýi Landsspítalinn — Efnislisti · NLSH (Agnar 06.10.2026) =====
  // „Sérstakt Efnislista fyrir Nýja landsspítalann svo hún komi svipað út og fyrsta skjalið
  // [júlíblaðið] … ég þarf oft aðeins að lagfæra … hafðu Heildar lokanir / Stakar lokanir og
  // uppfærðu þar stöðuna í lok mánaðar en sýndu samt á vinnusvæðinu hver staðan er núna."
  // Gögn: /api/nlsh-stada (lokatölur per mánuð + tillaga). Vista = festir stöðu mánaðarins (allar línur) + drög „Landsspitalinn".
  // REGLAN (Agnar 04.12.2026: „miðumst alltaf við stöðu núna og hvað er búið að rukka áður og nýji efnislistinn er
  // munurinn þar á milli"): tillaga = STAÐAN NÚNA (kláraðar í Ajour í dag + föst leiðrétting, 1.2: −35; 2.11 úr
  // metraskrá stokka í Google Sheets) og nýr efnislisti = sú staða − staðan á síðasta efnislista.
  async function openNlshEfnislisti(name, monthArg){
    // Eitt nafn á drögunum: Kröfu yfirlit sendir „Landsspítalinn" (með í), Gerð reikninga „Landsspitalinn".
    const wsName = isNlsh(name) ? 'Landsspitalinn' : name;
    const NOW = (()=>{ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); })();
    const METRASKRA = 'https://docs.google.com/spreadsheets/d/1X46Cf11JCE_PMdA3C6LsOtlVbv6ZDlS53-9WLC-pezI/edit?gid=618326755#gid=618326755';
    const MAN_IS = ['Janúar','Febrúar','Mars','Apríl','Maí','Júní','Júlí','Ágúst','September','Október','Nóvember','Desember'];
    const manNafn = ym => { const [y,m]=String(ym).split('-'); return MAN_IS[+m-1]+' '+String(y).slice(2); };
    const manLang = ym => { const [y,m]=String(ym).split('-'); return MAN_IS[+m-1].toLowerCase()+' '+y; };
    const nextMan = ym => { const [y,m]=String(ym).split('-').map(Number); const d=new Date(y,m,1); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); };
    const manStutt = ym => { const [y,m]=String(ym).split('-'); return ['Jan','Feb','Mar','Apr','Maí','Jún','Júl','Ágú','Sep','Okt','Nóv','Des'][+m-1]+' '+String(y).slice(2); };
    const nf = (n, d) => { const x = Number(n)||0; return x.toLocaleString('is-IS', { minimumFractionDigits: d==null?0:d, maximumFractionDigits: d==null?2:d }); };
    const parseIs = v => { const s = String(v==null?'':v).trim().replace(/\s/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',', '.'); if(s==='') return null; const n = Number(s); return Number.isFinite(n) && n >= 0 ? n : null; };
    const manudirTil = () => { const out=[]; for(let d=new Date(2025,8,1); ; d.setMonth(d.getMonth()+1)){ const ym=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); out.push(ym); if(ym>=NOW) break; } return out; };
    let month = monthArg || state.ui.gr_month;
    if(!/^\d{4}-\d{2}$/.test(month||'') || month < '2025-09') month = NOW;

    // Skjalið (06.10.2026, útlit Agnars): hvítt blað, serif-titill, svartur haus valins mánaðar, strik í
    // auðum reitum, svört samtalslína og samtölukassi. Hver regla fær líka .gr-modal-bg.boss.nl-ef-forskeyti
    // svo þema appsins (mono-hástafir á th, Playfair á h1) máli ekki skjalið; prentglugginn notar sömu reglur.
    const NLE_DOC_CSS = (() => {
      const R = [
        ['.nd-head', 'display:flex;align-items:center;margin:0 0 12px'],
        ['.nd-logo', 'height:44px;width:auto;display:block;margin-right:22px'],
        ['.nd-tit', 'flex:1;min-width:0;border-left:1px solid #cfcfcf;padding-left:22px'],
        ['h1', "font-family:Georgia,'Times New Roman',serif;font-size:25px;font-weight:700;color:#1a1a1a;margin:0 0 4px;letter-spacing:-.01em;text-transform:none;line-height:1.15;background:none;-webkit-text-fill-color:#1a1a1a"],
        ['.nd-sub', 'font-size:11.5px;color:#666'],
        ['.nd-right', 'text-align:right;font-size:11.5px;color:#666;line-height:1.45;white-space:nowrap'],
        ['.nd-right b', "font-family:Georgia,'Times New Roman',serif;font-size:15px;color:#1a1a1a;font-weight:700"],
        ['.nd-rule', 'border-top:2.5px solid #111;margin:0 0 14px'],
        ['table', 'border-collapse:collapse;width:100%;white-space:nowrap;background:#fff'],
        ['th, td', "font-family:'Segoe UI',Calibri,Arial,Helvetica,sans-serif;padding:6px 5px;text-align:right;border:0;background:transparent;color:#1a1a1a;letter-spacing:0;text-transform:none;font-size:11px;font-weight:400;font-style:normal;line-height:1.25;box-shadow:none"],
        ['thead th', 'font-size:9px;font-weight:700;color:#555;text-transform:uppercase;letter-spacing:.05em;vertical-align:bottom;white-space:normal;border-bottom:1.5px solid #111'],
        ['thead th.sub, thead th.cur', 'white-space:nowrap'],
        ['thead th.grp', 'text-align:center;border-bottom:1px solid #9a9a9a'],
        ['thead th.grp + th.grp', 'border-left:8px solid #fff'],
        ['thead th.sub', 'text-transform:none;letter-spacing:0;font-size:10px;color:#555'],
        ['th.l, td.l', 'text-align:left'],
        ['thead th.cur', 'background:#1a1a1a;color:#fff'],
        ['th.sept, td.sept', 'background:#ececec'],
        ['td.cur', 'background:#f4f4f4'],
        ['td.b, td.vn', 'font-weight:700'],
        ['td.lab', 'color:#333'],
        ['td.dash', 'color:#b8b8b8'],
        ['tbody td', 'border-bottom:1px solid #e6e6e6'],
        ['tbody tr.grp td', 'border-top:2px solid #8a8a8a'],
        ['tfoot td', 'background:#111;color:#fff;font-weight:700;padding:8px 5px'],
        ['tfoot td.cur', 'background:#2b2b2b'],
        ['tfoot td.sept', 'background:#3a3a3a'],
        ['tfoot tr.nd-af td', 'background:#f2f2f2;color:#1a1a1a;font-weight:600;padding:5px 5px;border-bottom:1px solid #dcdcdc'],
        ['.nd-tot', 'margin:18px 0 0 auto;width:340px;border:1px solid #cfcfcf;border-top:3px solid #111;padding:14px 18px 12px;background:#fff'],
        ['.nd-tot .r', 'display:flex;justify-content:space-between;align-items:baseline;font-size:12px;color:#555;padding:2px 0'],
        ['.nd-tot .r + .r', 'margin-top:6px'],
        ['.nd-tot .big', "font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:700;color:#111"],
        ['.nd-tot .big small', "font-family:Georgia,'Times New Roman',serif;font-size:15px;font-weight:400;color:#111"],
        ['.nd-tot .an', 'font-size:13px;color:#1a1a1a'],
      ];
      const imp = body => body.split(';').filter(Boolean).map(d => d + ' !important').join(';');
      return R.map(([sel, body]) => sel.split(',').map(s => s.trim()).flatMap(s => ['.nle-doc ' + s, '.gr-modal-bg.boss.nl-ef .nle-doc ' + s]).join(',') + '{' + imp(body) + '}').join('\n');
    })();

    const bg = document.createElement('div');
    bg.className = 'gr-modal-bg boss nl-ef';
    bg.innerHTML = `
      <style>
        .gr-modal-bg.boss.nl-ef .gr-modal{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto auto auto;grid-template-areas:"hd" "kpi" "form" "prev";overflow-y:auto}
        .gr-modal-bg.boss.nl-ef .gr-prev,.gr-modal-bg.boss.nl-ef .nle-doc{min-width:0;max-width:100%}
        .gr-modal-bg.boss.nl-ef .gb-kpi{margin:14px 18px 0}
        .gr-modal-bg.boss.nl-ef .gr-form{max-height:none;overflow:visible;padding:14px 18px 0}
        .gr-modal-bg.boss.nl-ef .gr-prev{padding:4px 18px 22px;overflow:visible}
        .gr-modal-bg.boss.nl-ef #nle-ws{overflow-x:auto;-webkit-overflow-scrolling:touch}
        /* Sími (30.12.2026): grunnreglan setur grid-area:main á form og prev, en þetta rist á ekkert „main" —
           þá urðu til þrír dálkar (0 · 0 · 1132 px) og hausinn varð 24 px breiður. Mælt í 412 px. */
        @media(max-width:860px){
          .gr-modal-bg.boss.nl-ef .gr-modal{display:block}
          .gr-modal-bg.boss.nl-ef .gr-form{grid-area:form;min-width:0;padding:12px 12px 0}
          .gr-modal-bg.boss.nl-ef .gr-prev{grid-area:prev;display:block;min-width:0;padding:12px}
          .gr-modal-bg.boss.nl-ef .gb-kpi{margin:0}
          .gr-modal-bg.boss.nl-ef .gr-actions{margin:10px -12px 0}
          .gr-modal-bg.boss.nl-ef .nle-doc{padding:16px 14px}
          .gr-modal-bg.boss.nl-ef .nle-doc .nd-head{min-width:680px}
          .gr-modal-bg.boss.nl-ef .nle-doc .nd-tot{margin-left:0 !important;width:min(340px,100%) !important;position:sticky;left:0}
          .nl-ef .nle-note{overflow-wrap:anywhere}
          .nl-ef .nle-chk{margin-left:0;min-height:44px}
        }
        .nl-ef .nle-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 10px}
        .nl-ef .nle-bar select{height:34px;padding:0 8px;background:var(--input-bg,#f6f3ec);border:1px solid var(--edge,#c9c2b3);border-radius:4px;font:inherit;font-size:13px}
        .nl-ef .nle-note{font-size:12.5px;line-height:1.5;margin:0 0 10px;padding:8px 11px;border:1px solid var(--line-2,#d9d3c6);border-radius:5px;background:linear-gradient(180deg,#fbf9f5,#f1ede4);color:var(--ink-2,#4a463f)}
        .nl-ef .nle-warn{border-color:#d9b25a;background:linear-gradient(180deg,#fbf3d9,#f4e6b8);color:#3e2c06}
        .nl-ef .nle-bad{border-color:#c0392b;background:linear-gradient(180deg,#fdecea,#f8d7d3);color:#7a1d14}
        .nl-ef .nle-note button{margin-left:8px;height:26px;padding:0 10px;border:1px solid #8f6a1c;border-radius:4px;background:#fff;cursor:pointer;font:inherit;font-size:12px;font-weight:600}
        .nl-ef .nle-tbl{width:100%;border-collapse:collapse;font-size:12.5px;font-variant-numeric:tabular-nums}
        .nl-ef .nle-tbl th{font-family:var(--font-mono,ui-monospace,monospace);font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted,#6f685c);font-weight:600;text-align:right;padding:4px 6px;border-bottom:1px solid var(--line-2,#d9d3c6);white-space:nowrap}
        .nl-ef .nle-tbl th.l,.nl-ef .nle-tbl td.l{text-align:left}
        .nl-ef .nle-tbl td{padding:4px 6px;border-bottom:1px solid var(--line,#e6e1d6);text-align:right;white-space:nowrap}
        .nl-ef .nle-tbl td.mut{color:var(--muted,#6f685c)}
        .nl-ef .nle-tbl td.now{color:#1d5fa8;font-weight:600}
        .nl-ef .nle-tbl th.st,.nl-ef .nle-tbl td.st{background:rgba(201,165,74,.12)}
        .nl-ef .nle-tbl input{width:84px;text-align:right;padding:4px 6px;font:inherit;font-variant-numeric:tabular-nums;background:var(--input-bg,#f6f3ec);border:1px solid var(--edge,#c9c2b3);border-radius:4px;box-shadow:var(--well-shadow,inset 0 2px 3px rgba(22,21,19,.12))}
        .nl-ef .nle-tbl tr.nle-ed input{border-color:#8f6a1c;font-weight:700}
        .nl-ef .nle-tbl tfoot td{font-weight:700;border-bottom:0;padding-top:7px}
        .nl-ef .nle-tbl tfoot tr.nle-gat td{font-weight:600;color:var(--ink-2,#4a463f);padding-top:3px}
        .nl-ef .nle-note[hidden]{display:none}
        .nl-ef .nle-link{border:0;background:transparent;color:#1d5fa8;cursor:pointer;font:inherit;font-size:12px;font-weight:600;padding:0 0 0 6px}
        .nl-ef .nle-doc{background:#fff;border:1px solid var(--line-2,#d9d3c6);box-shadow:0 1px 2px rgba(22,21,19,.15),0 18px 36px -18px rgba(22,21,19,.5);padding:26px 28px;overflow-x:auto;font-family:'Segoe UI',Calibri,Arial,Helvetica,sans-serif;color:#1a1a1a}
        ${NLE_DOC_CSS}
        .nl-ef .nle-chk{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;cursor:pointer;margin-left:6px}
        .nl-ef .nle-chk input{width:16px;height:16px;accent-color:#8f6a1c}
        .nl-ef .rf-bg{position:fixed;inset:0;z-index:100001;background:rgba(10,10,9,.55);display:flex;align-items:center;justify-content:center;padding:16px}
        .nl-ef .rf{width:min(1100px,97vw);max-height:90vh;display:flex;flex-direction:column;background:var(--bg,#f4f1ea);border:1px solid #000;border-radius:6px;box-shadow:0 30px 80px rgba(0,0,0,.55);overflow:hidden}
        .nl-ef .rf-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 15px;background:linear-gradient(180deg,#1c1b18,#0a0a09);color:#e8e2d3}
        .nl-ef .rf-h b{font-family:var(--font-display,Georgia,serif);font-size:17px;color:#f5d76e}
        .nl-ef .rf-h select{height:30px;border-radius:4px;border:1px solid #3a372f;background:#161513;color:#e8e2d3;font:inherit;font-size:12.5px;padding:0 6px}
        .nl-ef .rf-b{padding:12px 15px;overflow:auto;background:var(--card,#fff)}
        .nl-ef .rf-b td.d{white-space:normal;max-width:420px;text-align:left;color:var(--ink-2,#4a463f)}
        .nl-ef .rf-a{display:flex;gap:9px;align-items:center;padding:10px 15px;border-top:1px solid var(--line-2,#d9d3c6)}
      </style>
      <div class="gr-modal">
        <header class="gb-head">
          <div class="gb-title">Efnislisti · NLSH</div>
          <span class="gb-plate">LANDSSPÍTALINN 5–6</span>
          <div class="gb-meta" id="nle-meta">Nýi Landsspítalinn Hringbraut · ${escapeHtml(manLang(month))}</div>
          <span class="gb-status unsaved" id="nle-hd-status"><i class="boss-led"></i><span id="nle-hd-status-t">sæki…</span></span>
          <button class="gr-x" id="nle-close" type="button" title="Loka">×</button>
        </header>
        <div class="gb-kpi">
          <div class="k"><span class="kl">Göt (stk) · raufar (m)</span><span class="kv" id="nle-k-st">—</span></div>
          <div class="k"><span class="kl">Heilar</span><span class="kv" id="nle-k-h">—</span></div>
          <div class="k"><span class="kl" id="nle-k-dl">Lokanir í mán.</span><span class="kv" id="nle-k-d">—</span></div>
          <div class="k"><span class="kl">Án vsk</span><span class="kv" id="nle-k-net">—</span></div>
          <div class="k total"><span class="kl" id="nle-k-tl">Upphæð í mánuði m. vsk</span><span class="kv" id="nle-k-t">—</span></div>
        </div>
        <div class="gr-form">
          <div class="nle-bar">
            <label style="font-size:12.5px;font-weight:600">Lok mánaðar <select id="nle-man">${manudirTil().map(m=>`<option value="${m}"${m===month?' selected':''}>${escapeHtml(manLang(m))}</option>`).join('')}</select></label>
            <button class="gr-btn" id="nle-tillaga" type="button" title="Setja tillöguna úr Ajour (með leiðréttingu) í reitina">↺ Tillaga úr Ajour</button>
            <button class="gr-btn" id="nle-metrar" type="button" title="2.11 — metrar úr metraskrá stokka og ummálum Ajour-skráninga">📐 2.11 metrar</button>
            <button class="gr-btn" id="nle-metraskra" type="button" title="Opna metraskrá stokka (Google Sheets) í aukaglugga">↗ Metraskrá stokka</button>
            <label class="nle-chk" title="Fyrri mánuðir sýna aðeins heilar á skjalinu — valinn mánuður heldur stökum og heilum"><input type="checkbox" id="nle-baraheil"> Fyrri mánuðir: aðeins heilar</label>
          </div>
          <div id="nle-notes"></div>
          <div id="nle-ws"><div class="gr-loading">Sæki stöðu Landsspítalans…</div></div>
          <div class="gr-actions">
            <button class="gr-btn" id="nle-save" type="button" style="height:38px;padding:0 20px;border:1px solid #5a4410;border-top-color:#f7e6b8;border-bottom-color:#2e2004;border-radius:5px;background:var(--gold-face,linear-gradient(180deg,#f3dc95,#b8892e));color:#161513;font-weight:800">💾 Vista stöðu og drög</button>
            <div class="gb-grp"><button class="gr-btn" id="nle-pdf" type="button">📄 Vista PDF</button><button class="gr-btn" id="nle-print" type="button">🖨 Prenta</button></div>
            <div class="gb-more"><button class="gr-btn" id="nle-close2" type="button">Loka</button></div>
            <span id="nle-st" style="font-size:12px;color:var(--muted);flex-basis:100%"></span>
          </div>
        </div>
        <div class="gr-prev"><div class="nle-doc" id="nle-doc"></div></div>
      </div>`;
    document.body.appendChild(bg);
    let dirty = false, D = null, DN = null;   // D = valinn mánuður, DN = staðan núna (líðandi mánuður)
    let autoMan = !monthArg, sendurFra = null;   // fyrsta opnun hoppar yfir senda (frosna) mánuði
    const $ = id => document.getElementById(id);
    const close = (force) => { if(dirty && force!==true && !confirm('Óvistaðar breytingar á stöðunni tapast ef þú lokar núna.\n\nLoka samt?')) return; bg.remove(); };
    bg.addEventListener('click', e => { if(e.target===bg) close(); });
    $('nle-close').onclick = () => close(); $('nle-close2').onclick = () => close();
    $('nle-metraskra').onclick = () => { window.open(METRASKRA, 'nlsh-metraskra', 'popup,width=1280,height=860'); };

    const draftOf = m => DRAFTS[`${wsName}|${m}`];
    const sendur = d => !!(d && (d.payday_invoice_id || d.status === 'invoiced'));

    // Líkanið: mánuðir úr þjóninum; VALINN mánuður endurreiknaður úr reitunum — nema hann sé
    // sendur og frosinn (Agnar 06.10.2026: „það má ekki breyta fyrri mánuðum eftir að hann er
    // sendur út"); þá gilda tölurnar sem voru sendar og leiðrétting fer í næsta mánuð sem mismunur.
    const fryst = () => !!(D && D.skyrsla.manudir[D.skyrsla.manudir.length-1].fryst);
    const model = () => {
      const S = D.skyrsla, man = S.manudir, valinn = man[man.length-1], fyrri = man.length>1 ? man[man.length-2] : null;
      const F = !!valinn.fryst;
      const rows = S.verk.map((v,i) => {
        const l = valinn.lines[i], p = fyrri ? fyrri.lines[i] : { stada:0, heilar:0, upphaed:0 };
        const nowL = DN ? DN.skyrsla.manudir[DN.skyrsla.manudir.length-1].lines[i] : null;
        if(F) return { v, i, l, p, sett: l.lokatala, st: l.stada, stud: l.studull, delta: l.delta, dH: l.delta_heilar, heilar: l.heilar, heild: l.upphaed, um: l.upphaed_man, now: nowL ? nowL.stada : null };
        const inp = $('nle-in-'+i); const sett = inp ? parseIs(inp.value) : (l.lokatala);
        const st = sett != null ? sett : l.tillaga;
        const stud = l.studull != null ? l.studull : (v.full ? 1 : 0.5);
        const delta = Math.round((st - p.stada)*1000)/1000, dH = Math.round(delta*stud*1000)/1000;
        const heilar = Math.round((p.heilar + dH)*1000)/1000, um = Math.round(dH*v.rate);
        return { v, i, l, p, sett, st, stud, delta, dH, heilar, heild: (p.upphaed||0) + um, um, now: nowL ? nowL.stada : null };
      });
      const T = rows.reduce((a,r)=>{ a.st+=r.st; a.h+=r.heilar; a.d+=r.delta; a.dH+=r.dH; a.heild+=r.heild; a.um+=r.um; return a; }, { st:0, h:0, d:0, dH:0, heild:0, um:0 });
      return { S, man, valinn, fyrri, rows, T };
    };

    const renderNotes = () => {
      const M = model(), out = [];
      // Ein vistuð lína gerir mánuðinn ekki vistaðan (04.12.2026: gólflína nóvember var vistuð ein).
      if(M.fyrri && !M.fyrri.fryst && (M.valinn.ny_regla ? M.fyrri.vistad < M.S.verk.length : !M.fyrri.vistad)) out.push(M.valinn.ny_regla
        ? `<div class="nle-note nle-warn"><b>${escapeHtml(manLang(M.fyrri.month))}</b> ${M.fyrri.vistad ? 'er aðeins vistaður að hluta' : 'er óvistaður'} — ${escapeHtml(manLang(month))} sýnir aðeins lokanir sem Ajour dagsetur eftir hann. Vistaðu hann fyrst svo listarnir leggist rétt saman.<button type="button" data-nle-goto="${M.fyrri.month}">Opna ${escapeHtml(manLang(M.fyrri.month))}</button></div>`
        : `<div class="nle-note nle-warn"><b>${escapeHtml(manLang(M.fyrri.month))}</b> hefur engar lokatölur vistaðar — tillaga úr Ajour notuð sem upphafsstaða mánaðarins.<button type="button" data-nle-goto="${M.fyrri.month}">Opna ${escapeHtml(manLang(M.fyrri.month))}</button></div>`);
      const d = draftOf(month);
      if(M.valinn.fryst){
        out.push(`<div class="nle-note">🔒 <b>${escapeHtml(manLang(month))} er sendur og læstur</b> — ${fmt(M.T.um)} kr m. vsk, eins og hann var sendur${M.valinn.fryst_heimild?` <span style="color:var(--muted)">(${escapeHtml(M.valinn.fryst_heimild)})</span>`:''}. Leiðréttingar fara í lokastöðu næsta mánaðar og mismunurinn rukkast þar.${month < NOW ? `<button type="button" data-nle-goto="${nextMan(month)}">Opna ${escapeHtml(manLang(nextMan(month)))}</button>` : ''}</div>`);
      } else if(M.valinn.sent || sendur(d)){
        const sent = M.valinn.sent ? M.valinn.sent.total_m_vsk : Math.round(Number(d.total_m_vsk)||0);
        const munur = M.T.um - sent;
        out.push(`<div class="nle-note ${Math.abs(munur)>500?'nle-bad':'nle-warn'}">Reikningur fyrir ${escapeHtml(manLang(month))} er sendur (${fmt(sent)} kr m. vsk) en mánuðurinn er ekki festur.${Math.abs(munur)>500?` Tölurnar hér gefa <b>${fmt(M.T.um)} kr</b> — munur <b>${munur>0?'+':''}${fmt(munur)} kr</b>.`:''} <button type="button" id="nle-frysta">🔒 Festa ${escapeHtml(manLang(month))} eins og hann stendur</button></div>`);
      }
      if(month >= NOW) out.push(`<div class="nle-note">${escapeHtml(manLang(month))} er ekki búinn — staðan er bráðabirgða þar til mánuðurinn klárast.</div>`);
      // Mánaðaskiptin (04.12.2026): það sem Ajour dagsetur eftir mánuðinn er ekki á listanum hans — sagt hve mikið.
      // Línur sem Ajour sýnir færri á en síðasti listi: fyrri talan stendur, ekkert í mínus (04.12.2026).
      const upp = M.valinn.fryst ? [] : M.rows.filter(r => r.l.vantar>0);
      if(upp.length){
        const st = upp.filter(r => !r.v.metrar).reduce((a,r) => a + r.l.vantar, 0), m = upp.filter(r => r.v.metrar).reduce((a,r) => a + r.l.vantar, 0);
        out.push(`<div class="nle-note">Ajour sýnir færri en síðasti listi á ${upp.map(r => escapeHtml(r.v.verk_nr)+' ('+nf(r.l.vantar)+(r.v.metrar?' m':'')+')').join(', ')} — alls ${[st ? nf(st)+' göt' : '', m ? nf(m)+' m' : ''].filter(Boolean).join(' og ')}. Þar stendur fyrri talan (ekkert í mínus) og það sem vantar vinnst upp áður en nýtt rukkast.</div>`);
      }
      const seinna = M.valinn.fryst ? [] : M.rows.filter(r => r.l.regla==='nu' && r.l.eftir_manud>0);
      if(seinna.length){
        const st = seinna.filter(r => !r.v.metrar).reduce((a,r) => a + r.l.eftir_manud, 0);
        const m = seinna.filter(r => r.v.metrar).reduce((a,r) => a + r.l.eftir_manud, 0);
        const kr = seinna.reduce((a,r) => a + Math.round(r.l.eftir_manud * r.stud * r.v.rate), 0);
        const tekid = seinna.reduce((a,r) => a + Math.min(Math.max(0, r.st - r.l.tillaga), r.l.eftir_manud), 0);
        out.push(`<div class="nle-note">Ajour dagsetur ${[st ? nf(st)+' lokanir' : '', m ? nf(m)+' m af raufum' : ''].filter(Boolean).join(' og ')} eftir lok mánaðarins ${escapeHtml(manLang(month))} (${fmt(kr)} kr m. vsk). Þær teljast á næsta mánuði og eru ekki í tillögunni hér.${tekid ? ' <b>'+nf(tekid)+' þeirra eru teknar með á þennan lista</b> með hærri tölu í reitnum.' : ''} Eigi þær að fara á þennan lista skrifarðu hærri stöðu í reitinn.<button type="button" data-nle-goto="${nextMan(month)}">Opna ${escapeHtml(manLang(nextMan(month)))}</button></div>`);
      }
      const rf = D.raufar || {}; const ol = rf.olesin || 0;
      // Metraskrá stokka (Google Sheets) náðist ekki lifandi → sagt hvaða eintak gildir (aldrei þögult).
      if(rf.skra && !rf.skra.lifandi && !M.valinn.fryst) out.push(`<div class="nle-note nle-warn">Metraskrá stokka náðist ekki úr Google Sheets${rf.skra.villa?` (${escapeHtml(rf.skra.villa)})`:''} — ${rf.skra.linur ? '2.11 notar síðasta lesna eintak'+(rf.skra.saekt_at?' frá '+escapeHtml(dmy(String(rf.skra.saekt_at).slice(0,10))):'') : '2.11 reiknast eftir gömlu reglunni (nýjar lokanir í mánuðinum)'}.</div>`);
      else if(rf.skra && rf.skra.villa && !M.valinn.fryst) out.push(`<div class="nle-note nle-warn">Metraskrá stokka: ${escapeHtml(rf.skra.villa)} — athugaðu blaðið.</div>`);
      if(rf.skra && (rf.skra.villur||[]).length && !M.valinn.fryst) out.push(`<div class="nle-note nle-warn">Metraskrá stokka: ${(rf.skra.villur||[]).map(x => 'lína '+x.rod+(x.verk?' (#'+escapeHtml(x.verk)+')':'')).join(', ')} ber yfir 50 m — innsláttarvilla? Telst 0 m þar til blaðið er lagað.</div>`);
      if(ol) out.push(`<div class="nle-note">2.11: ${ol} kláruð skráning${ol===1?'':'ar'} án lesanlegs ummáls — opnaðu <b>📐 2.11 metrar</b> og settu metrana inn.</div>`);
      $('nle-notes').innerHTML = out.join('');
      $('nle-notes').querySelectorAll('[data-nle-goto]').forEach(b => b.onclick = () => skiptaMan(b.dataset.nleGoto));
      const fb = $('nle-frysta');
      if(fb) fb.onclick = async () => {
        if(!confirm('Festa '+manLang(month)+' með '+fmt(model().T.um)+' kr m. vsk?\n\nEftir það breytist mánuðurinn ekki — leiðréttingar fara í næsta mánuð sem mismunur.')) return;
        fb.disabled = true; $('nle-st').textContent = 'Festi…';
        try{
          const r = await fetch('/api/nlsh-stada', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ action:'frysta', month }) });
          const j = await r.json(); if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
          D = j; dirty = false; $('nle-st').textContent = '🔒 '+manLang(month)+' festur';
          renderNotes(); renderWs(); refresh();
        }catch(e){ fb.disabled = false; $('nle-st').textContent = '✗ '+(e.message||e); }
      };
      const F = fryst();
      $('nle-save').disabled = F; $('nle-tillaga').disabled = F;
      $('nle-save').title = F ? 'Sendur mánuður er læstur — leiðréttu í næsta mánuði' : '';
    };

    const renderWs = () => {
      const M = model(), fy = M.fyrri ? manNafn(M.fyrri.month) : '—';
      // 04.12.2026 — dálkarnir sýna regluna: efnislisti fyrri mánaðar · Ajour núna · leiðrétting · staðan (reitur) · mismunur.
      const pm = n => (n>0?'+':'−')+nf(Math.abs(n));
      const eftir = r => (r.l.regla==='nu' && r.l.eftir_manud>0) ? r.l.eftir_manud : 0;
      const skipt = M.rows.some(r => eftir(r));   // einhver vinna er dagsett eftir valinn mánuð
      const ajT = r => (r.l.regla==='fryst' ? '·' : r.v.metrar ? (r.l.stada_nu!=null ? nf(r.l.stada_nu)+' m' : '—') : (r.l.ajour_nu!=null ? nf(r.l.ajour_nu) : '—'))
        + (eftir(r) ? ` <small style="color:var(--muted);font-weight:500" title="Dagsett í Ajour eftir mánaðamót — telst á næsta mánuði">(+${nf(eftir(r))} síðar)</small>` : '')
        + (r.l.vantar>0 ? ` <small style="color:#7a5a12;font-weight:600" title="Ajour sýnir færri en síðasti listi. Fyrri talan stendur (Δ 0) og þetta vinnst upp áður en nýtt rukkast.">(${nf(r.l.vantar)} vantar upp)</small>` : '');
      const tip = r => r.l.vantar>0 ? `Ajour sýnir ${nf(r.l.hra)} en síðasti listi ${nf(r.p.stada)} — fyrri talan stendur (Δ 0) og ${nf(r.l.vantar)} vinnast upp áður en nýtt rukkast`
        : r.l.regla==='nu' ? (r.v.metrar ? `Tillaga ${nf(r.l.tillaga)} m = metraskrá stokka + Ajour utan hennar${eftir(r)?', án '+nf(eftir(r))+' m sem eru dagsettir eftir mánaðamót':''}` : `Tillaga ${nf(r.l.tillaga)} = ${nf(r.l.ajour_nu)} kláraðar í Ajour ${eftir(r)?'í lok mánaðar ('+nf(eftir(r))+' dagsettar síðar ekki taldar)':'núna'}${r.l.leidr?' '+pm(r.l.leidr)+' leiðrétting':''}`)
        : r.l.regla==='seinni' ? 'Seinni mánuður er þegar vistaður með þessa línu — ekkert nýtt hér'
        : `Tillaga ${nf(r.l.tillaga)} = ${nf(r.p.stada)} + ${nf(r.l.ny_ajour||0)} nýjar í Ajour`;
      $('nle-ws').innerHTML = `<table class="nle-tbl">
        <thead><tr><th class="l">Verk</th><th class="l">Verkliður</th><th>Verð/heild</th><th title="Staðan á síðasta efnislista">Efnislisti ${escapeHtml(fy)}</th><th title="Kláraðar skráningar í Ajour í dag, án þeirra sem eru dagsettar eftir mánuðinn — 2.11: metrar úr metraskrá stokka">${skipt ? 'Ajour í lok mán.' : 'Ajour núna'}</th><th title="Föst leiðrétting á stöðu línunnar">Leiðr.</th><th class="st">Staða í lok ${escapeHtml(manNafn(month))}</th><th>Δ stakar</th><th>Δ heilar</th><th>Upphæð í ${escapeHtml(manNafn(month))}</th></tr></thead>
        <tbody>${M.rows.map(r => `<tr class="${r.sett!=null&&r.sett!==r.l.tillaga?'nle-ed':''}">
          <td class="l">${escapeHtml(r.v.verk_nr)}</td>
          <td class="l">${escapeHtml(r.v.label)}${r.stud===1?' <span style="color:#7a5a12;font-size:10.5px">1=1</span>':''}${r.v.metrar?` <button type="button" class="nle-link" data-nle-metrar="1" title="Metrar úr metraskrá stokka og ummálum Ajour-skráninga">📐 metrar</button>`:''}</td>
          <td>${fmt(r.v.rate)}</td>
          <td class="mut">${nf(r.p.stada)}</td>
          <td class="now">${ajT(r)}</td>
          <td class="mut">${r.l.leidr ? pm(r.l.leidr) : '·'}</td>
          <td class="st"><input id="nle-in-${r.i}" inputmode="decimal"${M.valinn.fryst?' disabled':''} value="${String(r.l.lokatala!=null?r.l.lokatala:r.l.tillaga).replace('.',',')}" placeholder="${escapeAttr(nf(r.l.tillaga))}" title="Heildarstaða í lok mánaðar — skrifaðu þína tölu. ${escapeAttr(tip(r))}"></td>
          <td data-nle-d="${r.i}">${r.delta?(r.delta>0?'+':'')+nf(r.delta):'·'}</td>
          <td data-nle-dh="${r.i}">${r.dH?nf(r.dH,1):'·'}</td>
          <td data-nle-um="${r.i}">${r.um?fmt(r.um):'·'}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td class="l" colspan="3">Samtals</td><td class="mut">${nf(M.rows.reduce((a,r)=>a+r.p.stada,0))}</td><td></td><td></td><td class="st" id="nle-f-st"></td><td id="nle-f-d"></td><td id="nle-f-dh"></td><td id="nle-f-um"></td></tr>
        <tr class="nle-gat"><td class="l" colspan="3">þar af göt (stk), án raufametra</td><td class="mut" id="nle-f-gp"></td><td></td><td></td><td class="st" id="nle-f-gst"></td><td id="nle-f-gd"></td><td id="nle-f-gdh"></td><td id="nle-f-gum"></td></tr></tfoot></table>
        <div id="nle-ajour" class="nle-note" style="margin:8px 0 0" hidden></div>
        <div style="font-size:11.5px;color:var(--muted);margin-top:6px">${escapeHtml((M.S.reglur||''))} Gula dálkinn festir Vista sem stöðu á efnislista mánaðarins; næsti efnislisti reiknast frá henni.</div>`;
      M.rows.forEach(r => { const inp = $('nle-in-'+r.i); if(inp) inp.addEventListener('input', () => { dirty = true; $('nle-hd-status-t').textContent='óvistað'; $('nle-hd-status').classList.add('unsaved'); refresh(); }); });
      $('nle-ws').querySelectorAll('[data-nle-metrar]').forEach(b => b.onclick = () => raufarGluggi());
    };

    // Hak „Fyrri mánuðir: aðeins heilar" (Agnar 06.10: „taka í burtu st. … svo hver mánuður sýnir bara
    // heil. þetta fer að vera svo langur listi"). Val → vidmot, eins á öllum vélum (sjálfgefið á).
    const BH_KEY = 'nle_bara_heilar';
    try{ $('nle-baraheil').checked = vidmotArfur(BH_KEY, BH_KEY, g => g !== '0') !== false; }catch(_){ $('nle-baraheil').checked = true; }
    const baraHeilar = () => !!$('nle-baraheil').checked;
    $('nle-baraheil').onchange = () => { try{ vidmotSetja(BH_KEY, baraHeilar()); }catch(_){} if(D) refresh(); };
    let LOGO = '';
    bhLogoDataUrl().then(d => { LOGO = d || ''; if(D) refresh(); }).catch(() => {});

    const docHtml = (M) => {
      const months = M.man, cur = months.length - 1, BH = baraHeilar();
      const prev = months.slice(0, cur);
      const [yy, mm] = month.split('-').map(Number), sidasti = new Date(yy, mm, 0).getDate();
      const manIs = MAN_IS[mm-1].toLowerCase();
      const stutt = ['jan.','feb.','mars','apr.','maí','júní','júlí','ágú.','sept.','okt.','nóv.','des.'][mm-1];
      const nR = BH ? 2 : 3;
      const tom = '<td class="dash">–</td>';
      // Haus: BH → tvær línur (hópar / Stakar·Heilar·mánuðir·st.·heil.); annars þrjár (mánuður yfir st.+heil.)
      const r1 = `<tr><th rowspan="${nR}" class="l">Verk nr.</th><th rowspan="${nR}" class="l">Verkliðir</th><th rowspan="${nR}">Fjöldi</th><th rowspan="${nR}">Ein.verð<br>m/vsk</th>`
        + `<th colspan="2" class="grp">Heildar lokanir</th>`
        + (prev.length ? `<th colspan="${BH ? prev.length : prev.length*2}" class="grp">${BH ? 'Heilar lokanir per mánuð' : 'Lokanir per mánuð'}</th>` : '')
        + `<th colspan="2"${BH ? '' : ' rowspan="2"'} class="grp cur">${escapeHtml(manNafn(month))}</th>`
        + `<th rowspan="${nR}">Upphæð heild<br>m/vsk</th><th rowspan="${nR}" class="sept">Upphæð í ${escapeHtml(stutt)}<br>m/vsk</th></tr>`;
      const r2 = BH
        ? `<tr><th class="sub">Stakar</th><th class="sub">Heilar</th>${prev.map(m => `<th class="sub">${escapeHtml(manStutt(m.month))}</th>`).join('')}<th class="sub cur">st.</th><th class="sub cur">heil.</th></tr>`
        : `<tr><th class="sub" rowspan="2">Stakar</th><th class="sub" rowspan="2">Heilar</th>${prev.map(m => `<th class="sub" colspan="2">${escapeHtml(manStutt(m.month))}</th>`).join('')}</tr>`
          + `<tr>${prev.map(() => '<th class="sub">st.</th><th class="sub">heil.</th>').join('')}<th class="sub cur">st.</th><th class="sub cur">heil.</th></tr>`;
      const hopur = vn => String(vn).split('.')[0];
      const body = M.rows.map((r, i) => {
        const ny = i > 0 && hopur(r.v.verk_nr) !== hopur(M.rows[i-1].v.verk_nr);
        const mc = prev.map(m => { const l = m.lines[r.i];
          const h = l.delta_heilar ? `<td>${nf(l.delta_heilar,1)}</td>` : tom;
          return BH ? h : (l.delta ? `<td>${nf(l.delta)}</td>` : tom) + h; }).join('');
        return `<tr${ny ? ' class="grp"' : ''}><td class="l vn">${escapeHtml(r.v.verk_nr)}</td><td class="l lab">${escapeHtml(r.v.label)}</td><td>${r.v.fjoldi!=null?fmt(r.v.fjoldi):''}</td><td>${fmt(r.v.rate)}</td>`
          + `<td>${r.st ? nf(r.st) : ''}</td><td class="b">${r.heilar ? nf(r.heilar,1) : ''}</td>${mc}`
          + `<td class="cur">${r.delta ? nf(r.delta) : ''}</td><td class="cur b">${r.dH ? nf(r.dH,1) : ''}</td>`
          + `<td>${fmt(r.heild)}</td><td class="sept b">${fmt(r.um)}</td></tr>`;
      }).join('');
      const footMan = prev.map(m => { const dH = m.lines.reduce((a,l) => a + (l.delta_heilar||0), 0);
        return (BH ? '' : `<td>${nf(m.totals.delta,1)}</td>`) + `<td>${nf(dH,1)}</td>`; }).join('');
      return `<div class="nd-head">${LOGO?`<img class="nd-logo" src="${LOGO}" alt="Brunahólf">`:''}
          <div class="nd-tit"><h1>Nýi Landsspítalinn Hringbraut</h1><div class="nd-sub">Landsspítalinn · 5.–6. hæð · Samtals kláraðir verkþættir per mánuð</div></div>
          <div class="nd-right"><b>Brunahólf ehf</b><br>Uppgjör ${escapeHtml(manIs)} ${yy}<br>${String(sidasti).padStart(2,'0')}/${String(mm).padStart(2,'0')}/${yy}</div></div>
        <div class="nd-rule"></div>
        <table><thead>${r1}${r2}</thead><tbody>${body}</tbody>
        <tfoot><tr><td></td><td class="l">Samtals Verk + Metrar</td><td></td><td></td><td>${nf(M.T.st)}</td><td>${nf(M.T.h,1)}</td>${footMan}<td class="cur">${nf(M.T.d,1)}</td><td class="cur">${nf(M.T.dH,1)}</td><td>${fmt(M.T.heild)}</td><td class="sept">${fmt(M.T.um)}</td></tr>
        ${nlshSkipting(M).map(g => `<tr class="nd-af"><td></td><td class="l">${g.label}</td><td></td><td></td><td>${nf(g.st)}</td><td>${nf(g.heilar,1)}</td>${g.man.map(x => (BH ? '' : `<td>${x.st ? nf(x.st) : '–'}</td>`) + `<td>${x.h ? nf(x.h,1) : '–'}</td>`).join('')}<td class="cur">${nf(g.d)}</td><td class="cur">${nf(g.dH,1)}</td><td>${fmt(g.heild)}</td><td class="sept">${fmt(g.um)}</td></tr>`).join('')}</tfoot></table>
        <div class="nd-tot"><div class="r"><span>Upphæð í ${escapeHtml(manIs)} með vsk</span><span class="big">${fmt(M.T.um)} <small>kr</small></span></div><div class="r"><span>án vsk</span><span class="an">${fmt(Math.round(M.T.um/1.24))} kr</span></div></div>`;
    };

    // Samanburður við Ajour (04.12.2026, Agnar: „svo maður sjái betur tölurnar á efnislistanum miðað við Ajour").
    // Aðeins á skjá, aðeins á opnum mánuði eftir nýju reglunni; hver jafna er reiknuð úr svari þjónsins.
    const samanburdur = (M, G, R) => {
      const box = $('nle-ajour'); if(!box) return;
      const rows = M.rows.filter(r => !r.v.metrar), Y = D && D.ajour_yfirlit;
      if(!Y || M.valinn.fryst || !M.valinn.ny_regla || rows.some(r => r.l.ajour_nu==null)){ box.hidden = true; return; }
      const s = f => Math.round(rows.reduce((a,r) => a + (Number(f(r))||0), 0)*1000)/1000;
      const aj = s(r => r.l.ajour_nu), leidr = s(r => r.l.leidr), upp = s(r => r.l.vantar), hand = Math.round((G.st - aj - leidr - upp)*1000)/1000, seinna = s(r => r.l.eftir_manud);
      const lidur = (n, t) => n ? ` ${n>0?'+':'−'} ${nf(Math.abs(n))} ${t}` : '';
      const leidrLidir = rows.filter(r => r.l.leidr).map(r => lidur(r.l.leidr, 'leiðrétting ('+escapeHtml(r.v.verk_nr)+' '+escapeHtml(r.v.label)+')')).join('');
      const L = [
        `<b>Göt á listanum ${nf(G.st)}</b> = ${nf(aj)} kláruð í Ajour ${seinna ? 'til loka mánaðarins' : 'í dag'}${leidrLidir}${lidur(upp,'haldið í fyrri tölu (vantar upp)')}${lidur(hand,'handbreytt')}. Auk þess ${nf(R.st)} m af raufum meðfram stokkum.`,
        `<b>Ajour „Done“ alls ${nf(Y.done)}</b> = ${nf(aj)}${lidur(seinna,'dagsett eftir mánuðinn')} + ${nf(Y.raufar)} raufaskráningar (á listanum í metrum) + ${nf(Y.utan)} utan samnings.`,
      ];
      // Göt mánaðarins á móti sendum lista á undan: nýtt í Ajour − það sem sá listi hafði umfram Ajour til þess tíma.
      if(M.fyrri && M.fyrri.fryst){
        const nytt = s(r => r.l.ny_ajour_hratt), fyrriListi = s(r => r.p.stada);
        const sjalf = s(r => ((M.S && D.regla && D.regla.leidrettingar[r.v.verk_nr])||{}).sjalf ? r.l.leidr : 0);
        const umfram = Math.round((fyrriListi - (aj - nytt) - sjalf)*1000)/1000;
        L.push(`<b>Göt í ${escapeHtml(manLang(month))}: ${G.d>0?'+':''}${nf(G.d)}</b> = ${nf(nytt)} dagsett í mánuðinum í Ajour${lidur(-umfram, umfram>0 ? 'sem sendi listinn á undan hafði umfram það sem Ajour sýnir nú til þess tíma' : 'sem vantaði á listann á undan')}${lidur(leidr - sjalf,'föst leiðrétting')}${lidur(upp,'mínuslínur settar í 0')}${lidur(hand,'handbreytt')}.`);
      }
      box.innerHTML = L.join('<br>'); box.hidden = false;
    };

    const refresh = () => {
      const M = model();
      M.rows.forEach(r => {
        const set = (k, v) => { const e = bg.querySelector(`[data-nle-${k}="${r.i}"]`); if(e) e.textContent = v; };
        set('d', r.delta?(r.delta>0?'+':'')+nf(r.delta):'·'); set('dh', r.dH?nf(r.dH,1):'·'); set('um', r.um?fmt(r.um):'·');
        const tr = $('nle-in-'+r.i)?.closest('tr'); if(tr) tr.classList.toggle('nle-ed', r.sett!=null && r.sett!==r.l.tillaga);
      });
      const s = (id, v) => { const e = $(id); if(e) e.textContent = v; };
      s('nle-f-st', nf(M.T.st)); s('nle-f-d', (M.T.d>0?'+':'')+nf(M.T.d)); s('nle-f-dh', nf(M.T.dH,1)); s('nle-f-um', fmt(M.T.um));
      const [G, R] = nlshSkipting(M);
      s('nle-k-st', nf(G.st)+' · '+nf(R.st)+' m'); s('nle-k-h', nf(M.T.h,1)); s('nle-k-dl', 'Göt · raufar í '+manNafn(month)); s('nle-k-d', (G.d>0?'+':'')+nf(G.d)+' · '+(R.d>0?'+':'')+nf(R.d)+' m');
      s('nle-f-gp', nf(G.st - G.d)); s('nle-f-gst', nf(G.st)); s('nle-f-gd', (G.d>0?'+':'')+nf(G.d)); s('nle-f-gdh', nf(G.dH,1)); s('nle-f-gum', fmt(G.um));
      samanburdur(M, G, R);
      s('nle-k-net', fmt(Math.round(M.T.um/1.24))); s('nle-k-tl', 'Upphæð í '+manNafn(month)+' m. vsk'); s('nle-k-t', fmt(M.T.um)+' kr');
      $('nle-doc').innerHTML = docHtml(M);
      return M;
    };

    async function hlada(){
      $('nle-st').textContent = '';
      $('nle-meta').textContent = 'Nýi Landsspítalinn Hringbraut · ' + manLang(month);
      $('nle-ws').innerHTML = '<div class="gr-loading">Sæki stöðu Landsspítalans…</div>';
      try{
        const sok = async m => { const r = await fetch('/api/nlsh-stada?til='+encodeURIComponent(m)); const j = await r.json(); if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status)); return j; };
        D = await sok(month); DN = D;   // 04.12.2026: staðan núna er í svarinu sjálfu (ajour_nu / stada_nu) — ein sókn
      }catch(e){ $('nle-ws').innerHTML = `<div class="nle-note nle-bad">Gat ekki sótt stöðuna (${escapeHtml(e.message||String(e))}).</div>`; return; }
      // Mánuður Gerðar reikninga getur staðið á sendum mánuði (ágúst) — þá opnast glugginn læstur og
      // ekkert er hægt að gera (Agnar 06.10: „það virkar ekki að ýta á efnislistann"). Við fyrstu opnun
      // er því hoppað áfram á fyrsta ósenda mánuðinn; handvirkt val á sendum mánuði sýnir hann læstan.
      if(autoMan){
        // Sjálfgefið = fyrsti mánuður sem er EKKI sendur (sá sem á að rukka), hvaða mánuð sem síðan stendur á:
        // síða á október → september ef hann er ósendur; síða á sendum ágúst → hoppa áfram.
        const fyrsti = D.skyrsla.manudir.find(m => !m.fryst);
        if(fyrsti && fyrsti.month !== month){ sendurFra = sendurFra || ('@' + month); month = fyrsti.month; $('nle-man').value = month; return hlada(); }
        if(!fyrsti && month < NOW){ sendurFra = sendurFra || month; month = nextMan(month); $('nle-man').value = month; return hlada(); }
      }
      autoMan = false;
      if(sendurFra){ const f = sendurFra; sendurFra = null; setTimeout(() => { if($('nle-st').textContent) return;
        $('nle-st').textContent = f[0] === '@'
          ? 'Opnaði '+manLang(month)+' — fyrsta mánuðinn sem er ekki sendur. Annar mánuður: „Lok mánaðar".'
          : '🔒 '+manLang(f)+' er sendur og læstur — opnaði '+manLang(month)+'. Fyrri mánuðir eru í „Lok mánaðar".'; }, 0); }
      dirty = false;
      const v = D.vistad_at ? new Date(D.vistad_at) : null;
      const nVist = D.skyrsla.manudir[D.skyrsla.manudir.length-1].vistad, hluti = nVist > 0 && nVist < D.skyrsla.verk.length;
      $('nle-hd-status-t').textContent = fryst() ? '🔒 sendur · læstur' : v && !isNaN(v) ? ((hluti ? nVist+(nVist===1?' lína vistuð ':' línur vistaðar ') : 'staða vistuð ')+String(v.getDate()).padStart(2,'0')+'/'+String(v.getMonth()+1).padStart(2,'0')+' '+String(v.getHours()).padStart(2,'0')+':'+String(v.getMinutes()).padStart(2,'0')) : 'staða óvistuð';
      $('nle-hd-status').classList.toggle('unsaved', (!v || hluti) && !fryst());
      renderNotes(); renderWs(); refresh();
    }
    const skiptaMan = (m) => { if(dirty && !confirm('Óvistaðar breytingar tapast ef þú skiptir um mánuð. Halda áfram?')) { $('nle-man').value = month; return; } autoMan = false; month = m; $('nle-man').value = m; hlada(); };
    $('nle-man').onchange = () => skiptaMan($('nle-man').value);
    // Reitirnir sýna alltaf tölu (vistuð lokatala, annars tillaga) — gráar „placeholder"-tölur litu út fyrir að vera
    // læstar (Agnar 07.10: „get ég samt ekki alveg breytt september heildar talningartölunum").
    $('nle-tillaga').onclick = () => { if(!D || fryst()) return; const L = D.skyrsla.manudir[D.skyrsla.manudir.length-1].lines; D.skyrsla.verk.forEach((v,i) => { const e = $('nle-in-'+i); if(e) e.value = String(L[i].tillaga).replace('.',','); }); dirty = true; $('nle-hd-status-t').textContent='óvistað'; refresh(); $('nle-st').textContent = 'Tillagan úr Ajour sett í reitina. Ýttu á Vista til að festa hana.'; };

    // 2.11 — aukagluggi: metrar per Ajour-skráningu. Metraskrá stokka (Google Sheets) í SÉR DÁLKI (Agnar 04.12.2026:
    // „lesa metrana … í sér dálk"); þar sem skráin ber tölu gildir hún, annars ummálið úr Description (leiðréttanlegt).
    // Línur skrárinnar án verknúmers eiga enga raufaskráningu í Ajour — taldar í stöðunni og sýndar neðst.
    function raufarGluggi(){
      if(!D) return;
      const rf = document.createElement('div'); rf.className = 'rf-bg'; bg.appendChild(rf);
      let sia = 'allt';   // staðan er heildin núna (ekki per mánuð) — mánaðarsían er til skoðunar
      const teikna = () => {
        const R = (D.raufar && D.raufar.rows) || [];
        const perMan = (D.raufar && D.raufar.per_man) || {};
        // Raðað eftir verknúmeri (Ajour-raðnúmeri), lægsta fyrst (Agnar 04.12.2026) — sama röð og í metraskránni.
        const nrAf = (r) => { const n = parseInt(String(r.serial_number || '').replace(/\D/g, ''), 10); return isNaN(n) ? Infinity : n; };
        const listi = R.filter(r => sia === 'allt' ? true : r.man === sia).sort((a, b) => nrAf(a) - nrAf(b) || String(a.serial_number).localeCompare(String(b.serial_number)));
        const sum = listi.filter(r=>r.done).reduce((a,r)=>a+(r.metrar||0),0);
        const manOpts = Object.keys(perMan).sort().reverse();
        const SK = (D.raufar && D.raufar.skra) || null, stNu = D.raufar ? D.raufar.stada_nu : null;
        const utanSkra = sia === 'allt' && SK ? [...(SK.ekki_i_ajour||[]), ...(SK.an_numers||[])] : [];
        const skraLina = x => `<tr><td class="l mut">${x.verk?escapeHtml(x.verk):'—'}</td><td class="l mut">ekki í Ajour</td>
              <td class="d">${escapeHtml([x.stads, (x.lengd&&x.breidd)?x.lengd+'×'+x.breidd:'', 'lína '+x.rod+' í metraskrá'].filter(Boolean).join(' · '))}</td>
              <td class="mut">—</td><td>${nf(x.metrar)} m</td><td>${nf(x.metrar)} m</td></tr>`;
        rf.innerHTML = `<div class="rf">
          <div class="rf-h"><b>2.11 · Frágangur raufa meðfram köntuðum stokkum</b><span style="font-size:12px;color:#b9b2a3">metraskrá stokka ræður · annars ummál úr Ajour (L+L+B+B)/1000</span>
            <select id="rf-sia" style="margin-left:auto"><option value="allt"${sia==='allt'?' selected':''}>Allir mánuðir</option>${[...new Set([month, ...manOpts])].sort().reverse().map(m=>`<option value="${m}"${m===sia?' selected':''}>${escapeHtml(manLang(m))}${perMan[m]!=null?' · '+nf(perMan[m])+' m':''}</option>`).join('')}</select></div>
          <div class="rf-b"><table class="nle-tbl"><thead><tr><th class="l">Nr.</th><th class="l">Lokið</th><th class="l">Lýsing í Ajour</th><th>Lesið</th><th title="Metrar úr metraskrá stokka (Google Sheets)">Metraskrá</th><th>Metrar</th></tr></thead><tbody>
            ${listi.map(r => `<tr><td class="l">${escapeHtml(r.serial_number)}</td><td class="l mut">${r.dags?escapeHtml(dmy(String(r.dags).slice(0,10))):'—'}${r.done?'':' · <i>ekki lokið</i>'}${r.tvitak?' · <i>tvítak</i>':''}</td>
              <td class="d">${escapeHtml(r.lysing||'— engin lýsing —')}</td>
              <td class="mut">${r.lesid?(r.lesid.lengd?escapeHtml(r.lesid.lengd+'×'+r.lesid.breidd)+' → ':'')+nf(r.lesid.metrar)+' m':'<span style="color:#c0392b">ólæsilegt</span>'}</td>
              <td class="${r.skra_metrar>0?'now':'mut'}">${r.skra_metrar!=null?nf(r.skra_metrar)+' m':'—'}</td>
              <td>${r.skra_metrar>0 ? `<span title="Úr metraskrá stokka — breytt þar">${nf(r.metrar)} m</span>` : `<input data-rf-sn="${escapeAttr(r.serial_number)}" inputmode="decimal" value="${r.yfirskrift!=null?String(r.yfirskrift).replace('.',','):''}" placeholder="${r.lesid?escapeAttr(nf(r.lesid.metrar)):'m'}" title="Auður reitur = lesið úr lýsingunni">`}</td></tr>`).join('') || (utanSkra.length ? '' : '<tr><td colspan="6" class="l mut">Engar 2.11-skráningar í þessum mánuði.</td></tr>')}
            ${utanSkra.length ? `<tr><td class="l" colspan="6" style="padding-top:12px;font-weight:700">Í metraskrá en ekki skráð sem raufar í Ajour — ${utanSkra.length} línur · ${nf(utanSkra.reduce((a,x)=>a+(x.metrar||0),0))} m (taldar í stöðunni)</td></tr>${utanSkra.map(skraLina).join('')}` : ''}
          </tbody><tfoot>${sia === 'allt' && SK && stNu != null
            ? `<tr><td class="l" colspan="5">Staða 2.11 núna = metraskrá ${nf(SK.samtals)} m + Ajour utan skrár ${nf(SK.utan_m)} m</td><td>${nf(stNu)} m</td></tr>`
            : `<tr><td class="l" colspan="5">Samtals (kláraðar)</td><td>${nf(sum)} m</td></tr>`}</tfoot></table></div>
          <div class="rf-a"><button class="gr-btn" id="rf-skra" type="button">↗ Metraskrá stokka (Google Sheets)</button><span id="rf-st" style="font-size:12px;color:var(--muted)"></span><button class="gr-btn" id="rf-loka" type="button" style="margin-left:auto">Loka</button></div></div>`;
        rf.querySelector('#rf-sia').onchange = e => { sia = e.target.value; teikna(); };
        rf.querySelector('#rf-skra').onclick = () => window.open(METRASKRA, 'nlsh-metraskra', 'popup,width=1280,height=860');
        rf.querySelector('#rf-loka').onclick = () => { rf.remove(); renderNotes(); renderWs(); refresh(); };
        rf.querySelectorAll('[data-rf-sn]').forEach(inp => inp.addEventListener('change', async () => {
          const st = rf.querySelector('#rf-st'); st.textContent = 'Vistar…';
          try{
            const r = await fetch('/api/nlsh-stada', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ action:'raufar', serial_number: inp.dataset.rfSn, metrar: parseIs(inp.value), month }) });
            const j = await r.json(); if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
            D = j; st.textContent = '✓ Vistað — 2.11 endurreiknað'; teikna();
          }catch(e){ st.textContent = '✗ '+(e.message||e); }
        }));
      };
      rf.addEventListener('click', e => { if(e.target === rf){ rf.remove(); renderNotes(); renderWs(); refresh(); } });
      teikna();
    }
    $('nle-metrar').onclick = () => raufarGluggi();

    // Vista: festir stöðu mánaðarins (allar línur — sýnda talan) + drög mánaðarins (nema sendur reikningur).
    $('nle-save').onclick = async () => {
      if(!D || fryst()) return;
      const M = model(), $st = $('nle-st'); $st.textContent = 'Vistar stöðu…';
      try{
        const r = await fetch('/api/nlsh-stada', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ month, lines: M.rows.map(x => ({ verk_nr: x.v.verk_nr, lokatala: x.st, ajour_nu: x.l.ajour_nu })) }) });   // ajour_nu: talningin sem talan var byggð á (3.1)
        const j = await r.json(); if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
        D = j; if(month === NOW) DN = j;
        { const t = new Date(); $('nle-hd-status-t').textContent = 'staða vistuð '+String(t.getDate()).padStart(2,'0')+'/'+String(t.getMonth()+1).padStart(2,'0')+' '+String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0'); $('nle-hd-status').classList.remove('unsaved'); }
      }catch(e){ $st.textContent = '✗ Staða vistaðist ekki: '+(e.message||e); return; }
      const M2 = model(), cur = draftOf(month);
      if(sendur(cur)){ dirty = false; $st.textContent = '✓ Staða í lok '+manLang(month)+' vistuð · drögin óbreytt (reikningur þegar sendur)'; renderNotes(); renderWs(); refresh(); return; }
      $st.textContent = 'Vistar drög…';
      try{
        const total = M2.T.um, net = Math.round(total/1.24);
        const rr = await fetch('/api/invoice-drafts', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({
          id: cur?.id || undefined, worksite_name: wsName, work_month: month,
          customer_name: cur?.customer_name || 'ÞG verktakar ehf.', kennitala: cur?.kennitala || '581198-2569',
          source: 'ajour', hours_dagvinna: 0, hours_eftirvinna: 0, rate_dagvinna: 0, rate_eftirvinna: 0,
          materials_jsonb: M2.rows.filter(x => x.dH).map(x => ({ nlsh:true, verk_nr:x.v.verk_nr, label:x.v.verk_nr+' '+x.v.label, qty:x.dH, price:Math.round(x.v.rate/1.24*100)/100, total:Math.round(x.um/1.24), rate_m_vsk:x.v.rate, stakar:x.delta })),
          materials_total: 0, net_an_vsk: net, vsk_amount: total - net, total_m_vsk: total, fixed_total: total || null, discount_pct: 0,
          status: cur?.status || 'draft', updated_by: 'efnislisti-nlsh', expected_updated_at: cur?.updated_at || null,
        }) });
        if(rr.status === 409){ $st.textContent = 'Staða vistuð · drögin EKKI — þeim var breytt á annarri vél. Lokaðu og opnaðu aftur.'; return; }
        if(!rr.ok) throw new Error('HTTP '+rr.status);
        DRAFTS[`${wsName}|${month}`] = await rr.json();
        dirty = false; renderList();
        $st.textContent = '✓ Staða í lok '+manLang(month)+' vistuð · drög '+fmt(total)+' kr m. vsk — birtast í Kröfu yfirliti undir Ósendar';
        renderNotes(); renderWs(); refresh();
      }catch(e){ $st.textContent = '✗ Staðan vistaðist en drögin ekki: '+(e.message||e); }
    };
    $('nle-pdf').onclick = async () => {
      if(!D) return;
      const btn = $('nle-pdf'), old = btn.textContent; btn.textContent = '⏳ Bý til PDF…'; btn.disabled = true;
      try{
        const res = await buildAndSaveNlshEfnislistiPdf(wsName, month, model(), { manNafn, manLang, baraHeilar: baraHeilar() });
        $('nle-st').innerHTML = `<span class="pdf-vistad">✓ PDF vistað <a class="pv-btn" href="${escapeAttr(res.webViewLink)}" target="_blank" rel="noopener">Opna</a><a class="pv-btn" href="${escapeAttr(res.downloadUrl)}" target="_blank" rel="noopener">Sækja</a></span>`;
        if(typeof window.__grReloadPdfList==='function') window.__grReloadPdfList();
      }catch(e){ $('nle-st').textContent = '✗ '+(e.message||e); alert('Gat ekki vistað PDF: '+(e.message||e)); }
      finally{ btn.textContent = old; btn.disabled = false; }
    };
    $('nle-print').onclick = () => {
      if(!D) return;
      // Nýja skjalaútlitið (30.12.2026): sama síða og PDF-takkinn. Bregðist það prentast gamla skjalið hér að neðan.
      if(snidPrenta('Efnislisti NLSH til prentunar', S => S.skjal({ titill:bhPdfName('Efnislisti', { ws:wsName, month }).replace(/\.pdf$/,''), sidur:[snidNlshSida(S, month, model(), { manNafn, manLang, baraHeilar: baraHeilar() })], css:snidBhCss() }))) return;
      const w = window.open('', '_blank'); if(!w){ alert('Leyfðu sprettiglugga til að prenta.'); return; }
      const css = [...bg.querySelectorAll('style')].map(s => s.textContent).join('\n');
      w.document.write(`<!DOCTYPE html><html lang="is"><head><meta charset="utf-8"><title>${escapeHtml(bhPdfName('Efnislisti', { ws: wsName, month }).replace(/\.pdf$/,''))}</title>
        <style>${css}\n@page{size:A4 landscape;margin:8mm}body{margin:0;background:#fff}.nle-doc{border:0;box-shadow:none;padding:0;overflow:visible;font-family:'Segoe UI',Calibri,Arial,sans-serif}.nle-doc th,.nle-doc td{font-size:8.5px !important;padding:4px 3px !important}.nle-doc thead th{font-size:7px !important}.nle-doc thead th.sub{font-size:7.5px !important}</style></head>
        <body><div class="nle-doc">${docHtml(model())}</div><script>window.onload=function(){window.print();}<\/script></body></html>`);
      w.document.close();
    };
    hlada();
  }

  // ===== Gata (Ajour) uppgjör =====
  async function openGata(name, monthArg){
    // monthArg: mánuður sem var smellt á annars staðar (Kröfu yfirlit „📄 Efnisl.") — gildir þá óbreyttur.
    if(isHeklu(name)) return openHeklureitur(name, monthArg);
    if(isNlsh(name)) return openNlshEfnislisti(name, monthArg);   // 06.10.2026 — gamla heildar-glugganum hér að neðan er ekki lengur náð fyrir NLSH
    const month = state.ui.gr_month;
    const isNLSH = /landssp[ií]tal|nlsh/i.test(name);
    const bg = document.createElement('div');
    bg.className = 'gr-modal-bg';
    bg.innerHTML = `<div class="gr-modal" style="grid-template-columns:1fr">
      <div class="gr-form" style="border:none;max-width:680px">
        <div class="gr-mh"><h2>Ajour uppgjör — ${escapeHtml(name)} · ${monthLabel(month)}</h2><button class="gr-x" id="gg-x" type="button">×</button></div>
        <div id="gg-body"><div class="gr-loading">Sæki…</div></div>
      </div></div>`;
    document.body.appendChild(bg);
    const close=()=>bg.remove();
    bg.addEventListener('click',e=>{if(e.target===bg)close();});
    document.getElementById('gg-x').onclick=close;
    const $b = document.getElementById('gg-body');
    // 2026-07-08: d hoisted out of the NLSH branch — the Dalvegur/Heklureitur
    // branch reads it too (savedBands restore) and threw "d is not defined",
    // killing the whole uppgjör modal for non-NLSH gata worksites.
    const d = draftFor(name);

    if(isNLSH){
      try{
        const resp = await fetch(`/api/nlsh-uppgjor?month=${encodeURIComponent(month)}`);
        const data = await resp.json();
        if(!resp.ok) throw new Error(data.error||('HTTP '+resp.status));
        const lines = data.lines||[];
        const totals = data.totals||{};
        const unmapped = data.unmapped||[];
        const estTotal = Number(totals.total_m_vsk)||0;
        // Prefer a previously-saved total; else the Ajour estimate.
        const startTotal = d && Number(d.total_m_vsk) ? Number(d.total_m_vsk) : estTotal;
        $b.innerHTML = `
          <div class="gr-redder-note">Áætlun úr Ajour: stakir SerialNumber / 2 × samningstaxti (kláraðir í ${monthLabel(month)}). <b>Yfirfarðu</b> og leiðréttu heildina áður en þú vistar — þetta er áætlun, ekki lokatala.</div>
          <table class="gr-efni" style="margin-bottom:12px">
            <thead><tr><td>Verk</td><td class="l">Verkliður</td><td class="m">stakar</td><td class="m">heilar</td><td class="p">verð/heild</td><td class="t">m.vsk</td></tr></thead>
            <tbody>${lines.map(l=>`<tr><td>${escapeHtml(l.verk_nr)}</td><td class="l">${escapeHtml(l.label)}</td><td class="m">${l.stakar}</td><td class="m">${l.heilar}</td><td class="p">${fmt(l.rate_m_vsk)}</td><td class="t">${fmt(l.amount_m_vsk)}</td></tr>`).join('')||'<tr><td colspan="6">Engin Ajour gögn fyrir þennan mánuð.</td></tr>'}</tbody>
          </table>
          ${unmapped.length?`<div class="gr-redder-note" style="background:var(--warn-bg);border-color:var(--red-line);color:var(--red-dark)">⚠ Óþekktir flokkar (ekki taldir með): ${unmapped.map(u=>escapeHtml(u.category_group)+' ('+u.stakar+')').join(', ')}</div>`:''}
          <div style="font-weight:700;margin:8px 0">Áætlað samtals m.vsk: ${fmt(estTotal)} kr</div>
          <div class="gr-f"><label>Samtals m. vsk (leiðréttanlegt)</label><input type="number" id="gg-amt" value="${startTotal||''}" step="1"></div>
          <div class="gr-actions"><button class="gr-btn gr-btn-primary" id="gg-save" type="button">💾 Vista</button><button class="gr-btn" id="gg-close" type="button">Loka</button><span id="gg-st" style="font-size:12px;color:var(--muted);align-self:center"></span></div>`;
      }catch(e){
        // Fall back to plain manual entry if the estimate endpoint fails.
        $b.innerHTML = `
          <div class="gr-redder-note">Gat ekki sótt Ajour-áætlun (${escapeHtml(e.message||String(e))}). Sláðu inn heildina handvirkt.</div>
          <div class="gr-f"><label>Samtals m. vsk</label><input type="number" id="gg-amt" value="${d?Number(d.total_m_vsk)||'':''}" step="1"></div>
          <div class="gr-actions"><button class="gr-btn gr-btn-primary" id="gg-save" type="button">💾 Vista</button><button class="gr-btn" id="gg-close" type="button">Loka</button><span id="gg-st" style="font-size:12px;color:var(--muted);align-self:center"></span></div>`;
      }
      document.getElementById('gg-close').onclick=close;
      document.getElementById('gg-save').onclick = () => saveGataTotal(name, Number(document.getElementById('gg-amt').value)||0, document.getElementById('gg-st'), close);
      return;
    }

    // Dalvegur 30 / Heklureitur → /api/gata-uppgjor (detailed Verðskrá form)
    try{
      const resp = await fetch(`/api/gata-uppgjor?worksite=${encodeURIComponent(name)}&month=${encodeURIComponent(month)}`);
      const data = await resp.json();
      if(!resp.ok) throw new Error(data.error||('HTTP '+resp.status));
      const holes = data.holes||[];
      const totals = data.totals||{};
      const kragi = (data.band_rates&&data.band_rates.kragi)||[];
      const bordi = (data.band_rates&&data.band_rates.bordi)||[];
      const VSK = 1.24;

      // Restore previously-saved band quantities from the draft (materials_jsonb).
      const savedBands = {};
      if(d && Array.isArray(d.materials_jsonb)){
        for(const m of d.materials_jsonb){ if(m && m.band_cat && m.size_mm!=null) savedBands[`${m.band_cat}|${m.size_mm}`] = Number(m.qty)||0; }
      }
      const qOf = (cat,mm) => savedBands[`${cat}|${mm}`]||'';

      const bandRowsHtml = (cat, arr) => arr.map(r=>`
        <tr>
          <td class="l">${escapeHtml(r.size_label)}</td>
          <td class="p">${fmt(r.rate_an_vsk)} kr</td>
          <td class="m"><input type="number" class="gg-qty" data-cat="${cat}" data-mm="${r.size_mm}" data-rate="${r.rate_an_vsk}" value="${qOf(cat,r.size_mm)}" min="0" step="1" style="width:62px;padding:4px 6px;text-align:right"></td>
          <td class="t" data-line="${cat}|${r.size_mm}">—</td>
        </tr>`).join('');

      $b.innerHTML = `
        <div class="gr-st" style="margin-top:0">Brunalokanir (göt) — úr Ajour</div>
        <table class="gr-efni" style="margin-bottom:14px">
          <thead><tr><td>Stærð</td><td class="m">stakar</td><td class="p">verð/stk án vsk</td><td class="t">samtals m.vsk</td></tr></thead>
          <tbody>${holes.map(h=>`<tr><td class="l">${escapeHtml(h.size_label||h.group||'')}</td><td class="m">${h.stakar||0}</td><td class="p">${fmt(h.rate_an_vsk)} kr</td><td class="t">${fmt(h.m_vsk)} kr</td></tr>`).join('')||'<tr><td colspan="4">Engin Ajour gögn.</td></tr>'}</tbody>
          <tfoot><tr class="sub"><td colspan="3">Göt samtals m.vsk</td><td class="t">${fmt(totals.holes_m_vsk)} kr</td></tr></tfoot>
        </table>

        <div class="gr-st">Eldvarnarkragi — magn handvirkt</div>
        <table class="gr-efni" style="margin-bottom:14px">
          <thead><tr><td>Stærð</td><td class="p">verð/stk án vsk</td><td class="m">magn</td><td class="t">samtals m.vsk</td></tr></thead>
          <tbody>${bandRowsHtml('kragi', kragi)}</tbody>
        </table>

        <div class="gr-st">Eldvarnar borði / band / háþenslukítti — magn handvirkt</div>
        <table class="gr-efni" style="margin-bottom:14px">
          <thead><tr><td>Stærð</td><td class="p">verð/stk án vsk</td><td class="m">magn</td><td class="t">samtals m.vsk</td></tr></thead>
          <tbody>${bandRowsHtml('bordi', bordi)}</tbody>
        </table>

        <div style="font-weight:700;margin:10px 0;line-height:1.7">
          Göt m.vsk: ${fmt(totals.holes_m_vsk)} kr<br>
          Bönd/Kragar m.vsk: <span id="gg-bands-total">0 kr</span><br>
          Samtals m.vsk: <span id="gg-total">${fmt(totals.holes_m_vsk)}</span> kr
        </div>
        <div class="gr-actions">
          <button class="gr-btn gr-btn-primary" id="gg-save" type="button">💾 Vista</button>
          <button class="gr-btn" id="gg-print" type="button">🖨 Prenta / PDF</button>
          <button class="gr-btn" id="gg-close" type="button">Loka</button>
          <span id="gg-st" style="font-size:12px;color:var(--muted);align-self:center"></span>
        </div>`;

      // Recompute per-line + band totals; returns {bands_m_vsk, total_m_vsk, lines}.
      const recalc = () => {
        let bands_an_vsk = 0;
        const lines = [];
        $b.querySelectorAll('.gg-qty').forEach(inp=>{
          const qty = Number(inp.value)||0;
          const rate = Number(inp.dataset.rate)||0;
          const cat = inp.dataset.cat, mm = Number(inp.dataset.mm);
          const an = qty*rate;
          const cell = $b.querySelector(`[data-line="${cat}|${mm}"]`);
          if(cell) cell.textContent = qty>0 ? fmt(Math.round(an*VSK))+' kr' : '—';
          if(qty>0){ bands_an_vsk += an; lines.push({ band_cat:cat, size_mm:mm, qty, rate_an_vsk:rate,
            label:(cat==='kragi'?'Eldvarnarkragi ':'Eldvarnar borði ')+inp.closest('tr').querySelector('.l').textContent }); }
        });
        const bands_m_vsk = Math.round(bands_an_vsk*VSK);
        const total_m_vsk = (Number(totals.holes_m_vsk)||0) + bands_m_vsk;
        const $bt=document.getElementById('gg-bands-total'); if($bt) $bt.textContent = fmt(bands_m_vsk)+' kr';
        const $t=document.getElementById('gg-total'); if($t) $t.textContent = fmt(total_m_vsk);
        return { bands_m_vsk, total_m_vsk, lines };
      };
      $b.querySelectorAll('.gg-qty').forEach(i=> i.addEventListener('input', recalc));
      recalc();

      document.getElementById('gg-close').onclick=close;
      document.getElementById('gg-save').onclick = () => {
        const c = recalc();
        saveGataTotal(name, c.total_m_vsk, document.getElementById('gg-st'), close, c.lines);
      };
      document.getElementById('gg-print').onclick = () => {
        const c = recalc();
        printGataDoc(name, month, holes, totals, c, kragi, bordi);
      };
    }catch(e){
      $b.innerHTML = `<div class="gr-loading">Villa: ${escapeHtml(e.message||String(e))}</div>`;
    }
  }

  // Printable detailed Verðskrá-form for Dalvegur/Heklureitur (göt + bönd/kragar).
  function printGataDoc(name, month, holes, totals, calc, kragi, bordi){
    // Nýja skjalaútlitið fyrst (30.12.2026); bregðist það prentast gamla skjalið hér að neðan, óbreytt.
    if(snidPrenta('Verðskrá — uppgjör', S => S.skjal({ titill:'Verðskrá — '+name+' — '+monthLabel(month), sidur:[snidGataUppgjorSida(S, { name, manudur: monthLabel(month), holes, totals, calc, kragi, bordi, fmt })], css:snidBhCss() }))) return;
    const VSK = 1.24;
    const qtyByKey = {}; for(const l of calc.lines) qtyByKey[`${l.band_cat}|${l.size_mm}`] = l;
    const bandTable = (cat, arr) => arr.map(r=>{
      const l = qtyByKey[`${cat}|${r.size_mm}`];
      if(!l) return '';
      return `<tr><td class="l">${escapeHtml(r.size_label)}</td><td class="p">${fmt(r.rate_an_vsk)} kr</td><td class="m">${l.qty}</td><td class="t">${fmt(Math.round(l.qty*r.rate_an_vsk*VSK))} kr</td></tr>`;
    }).join('');
    const kragiRows = bandTable('kragi', kragi);
    const bordiRows = bandTable('bordi', bordi);
    const logo = (()=>{ try { return localStorage.getItem('brunaholfLogo') || '/public/reikningur/brunaholf-logo.png'; } catch { return '/public/reikningur/brunaholf-logo.png'; } })();
    const w = window.open('', '_blank');
    if(!w){ alert('Leyfðu sprettiglugga til að prenta.'); return; }
    w.document.write(`<!DOCTYPE html><html lang="is"><head><meta charset="utf-8"><title>Verðskrá — ${escapeHtml(name)} — ${monthLabel(month)}</title>
      <style>
        body{font-family:'Times New Roman',Times,serif;color:#000;margin:30px 38px}
        .gd-top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #000;padding-bottom:10px;margin-bottom:16px}
        .gd-logo{max-width:150px;max-height:74px;object-fit:contain}
        h1{font-size:22px;margin:0}.gd-ws{font-weight:700;font-size:15px;margin-top:2px}.gd-sub{font-style:italic;color:#555;margin-top:3px}
        h2{font-size:14px;margin:18px 0 4px}
        table{width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:6px}
        td{padding:3px 5px}
        thead td{font-style:italic;color:#555;border-bottom:1px solid #000}
        td.l{text-align:left}td.p,td.m,td.t{text-align:right;white-space:nowrap}
        thead td.l{text-align:left}thead td.p,thead td.m,thead td.t{text-align:right}
        tr.sub td{border-top:1px solid #000;font-style:italic;color:#555}
        tr.sub td.t{font-style:normal;color:#000;font-weight:600}
        .gd-grand{margin-top:16px;border-top:2px solid #000;border-bottom:3px double #000;padding:8px 0;display:flex;justify-content:space-between;font-size:16px;font-weight:700}
        @media print{body{margin:12mm}}
      </style></head><body>
      <div class="gd-top">
        <div><h1>Verðskrá — uppgjör</h1><div class="gd-ws">${escapeHtml(name)} · ${monthLabel(month)}</div><div class="gd-sub">Brunahólf ehf · kláraðir verkþættir</div></div>
        <img class="gd-logo" src="${escapeAttr(logo)}" onerror="this.style.display='none'">
      </div>
      <h2>Brunalokanir (göt)</h2>
      <table>
        <thead><tr><td class="l">Stærð</td><td class="m">Einingar</td><td class="p">Einingaverð án vsk</td><td class="t">Samtals m.vsk</td></tr></thead>
        <tbody>${holes.map(h=>`<tr><td class="l">${escapeHtml(h.size_label||h.group||'')}</td><td class="m">${h.stakar||0}</td><td class="p">${fmt(h.rate_an_vsk)} kr</td><td class="t">${fmt(h.m_vsk)} kr</td></tr>`).join('')}</tbody>
        <tfoot><tr class="sub"><td colspan="3">Göt samtals m.vsk</td><td class="t">${fmt(totals.holes_m_vsk)} kr</td></tr></tfoot>
      </table>
      ${kragiRows?`<h2>Eldvarnarkragi</h2><table><thead><tr><td class="l">Stærð</td><td class="p">Einingaverð án vsk</td><td class="m">Einingar</td><td class="t">Samtals m.vsk</td></tr></thead><tbody>${kragiRows}</tbody></table>`:''}
      ${bordiRows?`<h2>Eldvarnar borði / band / háþenslukítti</h2><table><thead><tr><td class="l">Stærð</td><td class="p">Einingaverð án vsk</td><td class="m">Einingar</td><td class="t">Samtals m.vsk</td></tr></thead><tbody>${bordiRows}</tbody></table>`:''}
      ${calc.bands_m_vsk>0?`<table><tbody><tr class="sub"><td colspan="3">Bönd/Kragar samtals m.vsk</td><td class="t">${fmt(calc.bands_m_vsk)} kr</td></tr></tbody></table>`:''}
      <div class="gd-grand"><span>Samtals m.vsk</span><span>${fmt(calc.total_m_vsk)} kr</span></div>
      <script>window.onload=function(){window.print();}<\/script></body></html>`);
    w.document.close();
  }

  async function saveGataTotal(name, total, $st, close, bandLines){
    const month = state.ui.gr_month;
    const existing = draftFor(name);
    if($st) $st.textContent = 'Vistar…';
    try{
      const body = { worksite_name:name, work_month:month, source: existing?.source||'ajour',
        total_m_vsk: total, status: existing?.status||'draft', updated_by:'gerd-reikninga' };
      // Persist per-size Bönd/Kragar quantities so they reload next time.
      if(Array.isArray(bandLines)) body.materials_jsonb = bandLines;
      const rr = await fetch('/api/invoice-drafts', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify(body),
      });
      if(!rr.ok) throw new Error('HTTP '+rr.status);
      DRAFTS[`${name}|${month}`] = await rr.json();
      if($st) $st.textContent = '✓ Vistað';
      renderList();
      if(close) setTimeout(close, 600);
    }catch(e){ if($st) $st.textContent = '✗ '+(e.message||e); }
  }

  const losaPlass = bhPlass($view, 'gr', { '.gr-head':0, '#gr-host':900 });
  Promise.resolve(load()).finally(losaPlass);
}
