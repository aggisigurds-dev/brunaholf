/* hub/renderVidskiptavinir.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderVidskiptavinir
// 🏢 Viðskiptavinir — per-viðskiptavin reikningsstillingar (pricing_guide). 2026-08-08.
function renderVidskiptavinir(t) {
  // 16.10.2026 — endurhönnuð í Boss-útlitinu (Agnar: „Viðskiptavinir-síðan er rosalega ljót og takmörkuð" og
  // „komast inn á page sem ég get sett einhverjar upplýsingar um viðskiptavininn, eins og tölvupóstinn").
  // Listi greiðenda vinstra megin (leit á nafni/kennitölu), valið félag hægra megin: haus, KPI-röð, tengiliður og
  // skilmálar (vistast strax í customer_info), samningurinn (verðskrá per verkstað), ósendar kröfur, sendar kröfur,
  // samskipti úr pósthólfinu og minnispunktar. Gögn og vistun óbreytt: /api/pricing-guide, /api/verkkaupar(?name=).
  // Djúptenging: window.__bhOpna.nafn (🏢 nafn verkkaupa í Efnislistanum) velur félagið við opnun — síðubreyta, ekki vafralykill.
  if (!document.getElementById('vk-css')) {
    const s = document.createElement('style');
    s.id = 'vk-css';
    const V3 = 'body[data-skin="brunaholf"][data-tab="vidskiptavinir"]';
    s.textContent = `
      .vk-wrap{max-width:1380px;margin:0 auto;padding:16px 16px 48px}
      .vk-top{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin:0 0 14px}
      .vk-top .boss-h1{margin:0;font-size:30px}
      .vk-count{font-family:var(--font-mono,ui-monospace,monospace);font-size:12px;color:var(--muted);flex:1}
      .vk-grid{display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);gap:16px;align-items:start}
      /* Yfirlit efst (16.11.2026): samtölur allra greiðenda + nýjustu hreyfingar */
      .vk-yf{margin:0 0 16px;overflow:hidden;min-width:0}
      .vk-yf-h{flex-wrap:wrap;gap:8px 12px}
      .vk-yf-lina{flex:1;min-width:0;font-family:var(--font-mono,ui-monospace,monospace);font-size:12px;color:var(--muted)}
      .vk-yf-btn{border:1px solid var(--edge,#c9c2b3);background:#fff;border-radius:4px;padding:5px 12px;font:inherit;font-size:12px;cursor:pointer;color:var(--ink-2,#4a463f);min-height:30px}
      .vk-yf-btn:hover{border-color:var(--gold-600,#a8801f)}
      .vk-yf-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;padding:14px 18px 14px}
      .vk-yf-k{display:block;text-align:left;font:inherit;color:inherit;padding:10px 12px;min-width:0;margin:0}
      button.vk-yf-k{cursor:pointer}
      button.vk-yf-k:hover{box-shadow:0 0 0 1px var(--gold-600,#a8801f)}
      button.vk-yf-k.on{box-shadow:0 0 0 2px var(--gold,#c9a54a)}
      .vk-yf-k .k-label{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
      .vk-yf-k .k-num{font-family:var(--font-display,Georgia,serif);font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink);margin-top:2px;white-space:nowrap}
      .vk-yf-k .k-meta{font-size:11.5px;color:var(--muted);margin-top:4px;line-height:1.3}
      .vk-yf-k.osent .k-num{color:#b5522a}.vk-yf-k.ogreitt .k-num{color:#7a5a12}.vk-yf-k.greitt .k-num{color:#2f7a4a}
      .vk-yf-k .k-meta b{color:#b5522a;font-weight:600}
      .vk-yf-cols{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid var(--line,#e6e1d6)}
      .vk-yf-col{min-width:0;padding:12px 14px 12px 18px;border-left:1px solid var(--line,#e6e1d6)}
      .vk-yf-col:first-child{border-left:0}
      .vk-yf-col h3{margin:0 0 4px;font-family:var(--font-display,Georgia,serif);font-size:15px;font-weight:700;color:var(--ink);display:flex;align-items:baseline;gap:8px}
      .vk-yf-col h3 small{font-family:var(--font-mono,ui-monospace,monospace);font-size:10.5px;font-weight:500;color:var(--muted);margin-left:auto;white-space:nowrap}
      .vk-yf-r{display:block;width:100%;box-sizing:border-box;text-align:left;border:0;border-bottom:1px solid var(--line,#e6e1d6);background:transparent;padding:7px 4px;font:inherit;color:var(--ink,#161513);cursor:pointer;min-width:0}
      .vk-yf-r:hover{background:var(--bg-2,#ece7dc)}
      .vk-yf-r span{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .vk-yf-r .a{display:flex;align-items:center;gap:6px;font-size:13.5px}
      .vk-yf-r .a b{font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .vk-yf-r .a i{flex:none;font-style:normal;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;padding:1px 6px;border-radius:3px;font-variant-numeric:tabular-nums}
      .vk-yf-r .a i.ny{background:#1a1813;color:#e2c46f}.vk-yf-r .a i.os{background:#f6dcd8;color:#8a3b12}.vk-yf-r .a i.fj{background:var(--bg-2,#ece7dc);color:var(--ink-2,#4a463f)}
      .vk-yf-r .a i.gr{background:#dcefe2;color:#23613a}.vk-yf-r .a i.se{background:#fbf3d9;color:#7a5a12}
      .vk-yf-r .b{font-size:12.5px;color:var(--ink-2,#4a463f);margin-top:1px}
      .vk-yf-r .b .warn{color:#b5522a;font-weight:600}
      .vk-yf-r .c{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted,#6f685c);margin-top:1px}
      .vk-yf-col:not(.allt) .vk-yf-r.meira{display:none}
      .vk-yf-meira{border:0;background:transparent;color:var(--gold-700,#8a6a1c);font:inherit;font-size:12px;cursor:pointer;padding:8px 4px 0;text-decoration:underline;min-height:30px}
      .vk-yf-tomt{font-size:12.5px;color:var(--muted);padding:8px 4px}
      .vk-sia-chip{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;border:1px solid var(--gold-600,#a8801f);background:#fbf3d9;color:#5c4510;border-radius:4px;padding:5px 10px;font:inherit;font-size:12px;cursor:pointer;text-align:left}
      .vk-sia-chip[hidden]{display:none}.vk-sia-chip b{margin-left:auto;font-weight:700}
      @media(max-width:980px){.vk-yf-cols{grid-template-columns:minmax(0,1fr)}.vk-yf-col{border-left:0;border-top:1px solid var(--line,#e6e1d6);padding:12px 14px}.vk-yf-col:first-child{border-top:0}.vk-yf-kpis{grid-template-columns:repeat(2,minmax(0,1fr));padding:12px 14px}.vk-yf-k .k-num{font-size:19px}.vk-yf-k:last-child{grid-column:1/-1}.vk-yf-lina{flex-basis:100%;order:3}}
      .vk-list-panel,.vk-d,#vk-detail{min-width:0;max-width:100%}
      .vk-search{min-width:0}
      .vk-list-panel{position:sticky;top:12px;max-height:calc(100vh - 40px);display:flex;flex-direction:column;overflow:hidden}
      .vk-list-panel .boss-panel-head{flex-wrap:wrap;gap:8px 12px}
      .vk-allir{display:flex;align-items:center;gap:6px;width:100%;font-size:12px;color:var(--muted);cursor:pointer}.vk-allir .n{font-family:var(--font-mono,ui-monospace,monospace)}
      .vk-search{width:100%;box-sizing:border-box;height:36px;margin-top:4px}
      .vk-list{overflow:auto;flex:1;background:var(--card,#fff)}
      .vk-row{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line,#e6e1d6);background:transparent;padding:10px 16px;font:inherit;color:var(--ink,#161513);cursor:pointer}
      .vk-row:hover{background:var(--bg-2,#ece7dc)}
      .vk-row.sel{background:#1a1813;color:#f4f1ea;box-shadow:inset 3px 0 0 var(--gold,#c9a54a)}
      .vk-row .n{display:block;font-weight:700;font-size:14px;line-height:1.25}
      .vk-row .m{display:block;font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted,#6f685c);margin-top:2px}
      .vk-row.sel .m{color:#b9b19f}
      .vk-row .s{display:flex;gap:6px;flex-wrap:wrap;margin-top:5px}
      .vk-row .s span{font-family:var(--font-mono,ui-monospace,monospace);font-size:10.5px;padding:1px 7px;border-radius:3px;background:var(--bg-2,#ece7dc);color:var(--ink-2,#4a463f);font-variant-numeric:tabular-nums}
      .vk-row .s span.osent{background:#f6dcd8;color:#8a3b12}.vk-row .s span.ibokun{background:#e6eef5;color:#2c4a73}.vk-row .s span.ogreitt{background:#fbf3d9;color:#7a5a12}
      .vk-row.sel .s span{background:rgba(255,255,255,.12);color:#f4f1ea}
      .vk-row .ath{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:5px;padding:2px 8px;border-left:3px solid #d97706;background:#fdf4df;color:#6b4100;font-size:12px;line-height:1.35;text-align:left}
      .vk-row.sel .ath{background:rgba(255,255,255,.14);color:#fff}
      .vk-up-scroll.vk-hreyf-scroll{max-height:none}
      #vk-hreyf-body{clear:both}   /* ársvalið (float) klemmdi töfluna í 132 px í síma — upphæðirnar sáust ekki (16.12.2026) */
      @media(max-width:600px){.vk-hreyf-tbl,.vk-hreyf-tbl tbody{display:block}.vk-hreyf-tbl thead{display:none}.vk-hreyf-tbl tr{display:grid;grid-template-columns:80px minmax(0,1fr) auto;column-gap:8px;padding:7px 0;border-bottom:1px solid var(--line,#ece7dc)}.vk-tv-tbl.vk-hreyf-tbl td{padding:0;border:0;text-align:left;grid-row:2}.vk-tv-tbl.vk-hreyf-tbl td:nth-child(1){grid-row:1;grid-column:1}.vk-tv-tbl.vk-hreyf-tbl td:nth-child(2){grid-row:1;grid-column:2/4}.vk-tv-tbl.vk-hreyf-tbl td:nth-child(3),.vk-tv-tbl.vk-hreyf-tbl td:nth-child(4){grid-column:2}.vk-tv-tbl.vk-hreyf-tbl td:nth-child(5){grid-column:3;text-align:right;font-weight:700}.vk-hreyf-tbl td:nth-child(3):not(:empty)::before{content:"Debet ";color:var(--muted)}.vk-hreyf-tbl td:nth-child(4):not(:empty)::before{content:"Kredit ";color:var(--muted)}.vk-hreyf-tbl td:nth-child(5)::before{content:"Staða ";color:var(--muted);font-weight:400}}
      /* Efnislistar í síma: skjalið í eigin línu undir mánuði og verkstað (annars klipptist skráarheitið) */
      @media(max-width:600px){.vk-efl-tbl,.vk-efl-tbl tbody{display:block}.vk-efl-tbl thead{display:none}.vk-efl-tbl tr{display:flex;flex-wrap:wrap;column-gap:8px;padding:7px 0;border-bottom:1px solid var(--line,#ece7dc)}.vk-tv-tbl.vk-efl-tbl td{padding:0;border:0}.vk-tv-tbl.vk-efl-tbl td:last-child{flex-basis:100%;min-width:0;overflow-wrap:anywhere;padding-top:2px}.vk-efl-tbl a.vk-pdf{white-space:normal}}
      .vk-empty{padding:40px 20px;text-align:center;color:var(--muted);font-size:14px}
      .vk-d{overflow:hidden}
      .vk-dh{align-items:flex-start}
      .vk-dmynd:empty{display:none}.vk-dmynd .ky-wsm.ky-wsb{align-self:flex-start;margin-top:2px}
      .vk-dt{flex:1;min-width:0}
      .vk-name{margin:0;font-family:var(--font-display,Georgia,serif);font-size:26px;font-weight:800;line-height:1.1;letter-spacing:-.01em;color:var(--ink)}
      .vk-sub{font-family:var(--font-mono,ui-monospace,monospace);font-size:12px;color:var(--muted);margin-top:4px;display:flex;gap:10px;flex-wrap:wrap}
      .vk-dact{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
      /* Tímavera-flipi (08.12.2026) */
      .vk-tv-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:0 0 12px}
      .vk-tv-sum .boss-kpi{padding:10px 12px}
      .vk-tv-sum .k-label{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
      .vk-tv-sum .k-num{font-family:var(--font-display,Georgia,serif);font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink);margin-top:2px}
      .vk-tv-sum .k-sub{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted);margin-top:2px}
      .vk-tv-tbl{width:100%;border-collapse:collapse;font-size:13px}
      .vk-tv-tbl th,.vk-tv-tbl td{padding:5px 8px;border-bottom:1px solid var(--line,#ece7dc);text-align:left;vertical-align:top}
      .vk-tv-tbl th{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600}
      .vk-tv-tbl td.n,.vk-tv-tbl th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
      .vk-tv-tbl tfoot td{font-weight:700;border-top:2px solid var(--line,#d8d2c4);border-bottom:0}
      .vk-tv-tbl tr.vk-tv-fleiri{display:none}
      .vk-tv-tbl.allar tr.vk-tv-fleiri{display:table-row}
      .vk-tv-filters{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px;align-items:center}
      .vk-tv-filters select{font:inherit;font-size:13px;padding:5px 8px;border:1px solid var(--line,#d8d2c4);border-radius:6px;background:#fff;max-width:260px}
      .vk-tv-sumline{font-size:13px;margin:0 0 8px}
      .vk-tv-greining{border:1px solid var(--line,#e6e1d6);border-left:3px solid #b5522a;border-radius:6px;padding:8px 10px;margin:0 0 12px;background:#fdf7f3}
      .vk-tv-greining.ok{border-left-color:#2f7a4a;background:#f3faf5}
      .vk-tv-greining .g-h{font-weight:700;font-size:13px;margin-bottom:4px}
      .vk-tv-greining .g-line{font-size:13px;margin-bottom:6px}
      .vk-tv-tbl tr.vk-tv-flag td{background:#fdf1ea}
      .vk-tv-tbl tr.vk-tv-cmp-vantar td{background:#fdf1ea}
      .vk-tv-tbl tr.vk-tv-cmp-yfir td{background:#fff8e6}
      .vk-tv-rukkad-box{margin:0 0 4px}
      .vk-tv-cmp-det{margin:0 0 12px}
      .vk-tv-sum .greitt .k-num{color:#2f7a4a}.vk-tv-sum .ogreitt .k-num{color:#b5522a}
      .vk-up-scroll{max-height:440px;overflow:auto}
      .vk-up-det{margin:0 0 12px}.vk-up-det summary{cursor:pointer;font-weight:700;font-size:13px;padding:6px 0;color:var(--ink)}
      a.vk-pdf{text-decoration:none;white-space:nowrap}
      .vk-tv-tbl td.ok{color:#2f7a4a;white-space:nowrap}.vk-tv-tbl td.warn{color:#b5522a;white-space:nowrap}
      .vk-tv-cmp-det summary{cursor:pointer;font-weight:700;font-size:13px;padding:4px 0;color:var(--ink)}
      .vk-sec{padding:14px 18px 16px;border-top:1px solid var(--line,#e6e1d6)}
      .vk-sec-h{display:flex;align-items:center;gap:10px;margin:0 0 10px;font-family:var(--font-display,Georgia,serif);font-size:15px;font-weight:700;color:var(--ink)}
      .vk-sec-h small{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;font-weight:500;color:var(--muted);margin-left:auto}
      .vk-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px 12px}
      .vk-fact label{display:block;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-bottom:4px}
      .vk-fact input,.vk-fact select{width:100%;box-sizing:border-box;height:36px;padding:0 10px;border:1px solid var(--edge,#c9c2b3);border-radius:4px;background:#fff;font:inherit;font-size:13.5px;color:var(--ink);box-shadow:inset 0 1px 2px rgba(0,0,0,.06)}
      .vk-fact input:focus,.vk-fact select:focus{outline:2px solid var(--gold,#c9a54a);outline-offset:-1px}
      .vk-fact.wide{grid-column:span 2}
      .vk-pd{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin-top:10px;padding:8px 10px;border:1px dashed var(--edge,#c9c2b3);border-radius:4px;font-size:12.5px;color:var(--muted)}
      .vk-pd b{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.1em;text-transform:uppercase}
      .vk-pd span{display:inline-flex;align-items:center;gap:6px;color:var(--ink)}.vk-pd .vk-edit-btn{margin:0;padding:2px 8px}
      .vk-ws-an{opacity:.85;border-style:dashed}
      .vk-vs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;margin-top:8px}
      .vk-vs-kort{display:flex;flex-direction:column;gap:4px;padding:8px;border:1px solid var(--line-2,#d9d3c6);border-radius:6px;background:#fff;cursor:pointer;min-width:0}
      .vk-vs-kort:hover,.vk-vs-kort:focus-visible{border-color:var(--gold-600,#a8801f);outline:none}
      .vk-vs-kort .ky-wsm{width:100%;height:112px;border-radius:4px;pointer-events:none}
      .vk-vs-kort b{font-size:13.5px;line-height:1.2;overflow-wrap:anywhere}.vk-vs-kort small{font-size:11.5px;color:var(--muted)}
      .vk-stofna-d .vk-stofna{margin-top:10px}
      .vk-stofna-d summary{cursor:pointer;font-weight:600;font-size:13px}.vk-stofna-d summary small{font-weight:400;color:var(--muted);margin-left:6px}
      @media(max-width:600px){.vk-vs-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.vk-vs-kort .ky-wsm{height:84px}}
      .vk-st{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted);margin-left:10px}
      .vk-ws-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
      .vk-ws-item{background:var(--bg,#f4f1ea);border:1px solid var(--line-2,#d9d3c6);border-radius:4px;padding:11px 13px}
      .vk-ws-name{font-size:13.5px;font-weight:700;margin-bottom:6px;color:var(--ink)}
      .vk-rate-row{font-size:12px;color:var(--ink-2,#4a463f);margin:3px 0;display:flex;gap:6px;align-items:center}
      .vk-rate-row b{font-variant-numeric:tabular-nums}
      .vk-tag{display:inline-block;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;font-weight:600;border-radius:3px;padding:2px 7px;margin:4px 4px 0 0;background:#fff;border:1px solid var(--line-2,#d9d3c6);color:var(--ink-2)}
      .vk-tag-red{border-color:#e3b0a3;color:#8a3b12}.vk-tag-green{border-color:#b7d3c0;color:#2f7a4a}
      .vk-edit-btn{font:inherit;font-size:11.5px;padding:4px 10px;border:1px solid var(--edge,#c9c2b3);border-bottom-color:#a89f8c;border-radius:4px;background:linear-gradient(180deg,#fff,#efeae0);color:var(--ink);cursor:pointer;margin-top:8px}
      .vk-tbl{width:100%;border-collapse:collapse;font-size:12.5px}
      .vk-tbl th{text-align:left;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);padding:4px 8px;border-bottom:1px solid var(--line-2,#d9d3c6)}
      .vk-tbl td{padding:6px 8px;border-top:1px solid var(--line,#e6e1d6);vertical-align:top}
      .vk-tbl td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
      .vk-pill{display:inline-block;padding:1px 8px;border-radius:3px;font-family:var(--font-mono,ui-monospace,monospace);font-size:10.5px;font-weight:600;white-space:nowrap}
      .vk-pill.greitt{background:#dfeee4;color:#2f7a4a}.vk-pill.ogreitt{background:#fbf3d9;color:#7a5a12}.vk-pill.kredit{background:var(--bg-2,#ece7dc);color:var(--muted)}.vk-pill.osent{background:#f6dcd8;color:#8a3b12}.vk-pill.drog{background:#f6dcd8;color:#8a3b12}.vk-pill.ogilt{background:var(--bg-2,#ece7dc);color:var(--muted)}
      .vk-tbl .nr{font-family:var(--font-mono,ui-monospace,monospace);font-weight:600;white-space:nowrap}
      .vk-tbl .ws{display:block;font-size:11px;color:var(--muted)}
      .vk-tbl tr.ogilt td{color:var(--muted)}.vk-tbl tr.ogilt td.upp{text-decoration:line-through}
      .vk-tbl tr.vk-fleiri{display:none}.vk-tbl.allar tr.vk-fleiri{display:table-row}
      .vk-tbl .vk-gr-m{display:none}
      @media(max-width:600px){.vk-tbl .vk-gr-d{display:none}.vk-tbl .vk-gr-m{display:block}.vk-tbl td,.vk-tbl th{padding-left:5px;padding-right:5px}}
      .vk-mail{padding:7px 0;border-top:1px solid var(--line,#e6e1d6);font-size:12.5px}
      .vk-mail:first-of-type{border-top:0}
      .vk-mail .h{display:flex;gap:8px;flex-wrap:wrap;align-items:baseline}
      .vk-mail .who{font-weight:700;color:var(--ink)}
      .vk-mail .when{margin-left:auto;font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted)}
      .vk-mail .snip{color:var(--ink-2,#4a463f);margin-top:2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
      .vk-notes{width:100%;box-sizing:border-box;min-height:110px;padding:10px 12px;border:1px solid var(--edge,#c9c2b3);border-radius:4px;background:#fff;font:inherit;font-size:13.5px;line-height:1.5;color:var(--ink);resize:vertical;box-shadow:inset 0 1px 2px rgba(0,0,0,.06)}
      .vk-muted{color:var(--muted);font-size:12.5px}
      /* 20.10.2026 — flipar: Fjármál · Staðir & teikningar · Greining (Slökkvitæki-prófíllinn og Greiningin felld inn, ?bh=1) */
      .vk-tabs{display:flex;gap:6px;padding:12px 18px 0;border-bottom:1px solid var(--line,#e6e1d6);flex-wrap:wrap}
      .vk-tab{font:inherit;font-size:13.5px;font-weight:700;padding:9px 18px;border:1px solid var(--edge,#c9c2b3);border-bottom:0;border-radius:6px 6px 0 0;background:var(--bg-2,#ece7dc);color:var(--ink-2,#4a463f);cursor:pointer;margin-bottom:-1px}
      .vk-tab:hover{color:var(--ink,#161513)}
      .vk-tab.on{background:var(--card,#fff);color:var(--ink,#161513);box-shadow:inset 0 3px 0 var(--gold,#c9a54a)}
      .vk-tab .n{font-family:var(--font-mono,ui-monospace,monospace);font-size:10.5px;margin-left:7px;padding:1px 7px;border-radius:9px;background:rgba(0,0,0,.09)}
      .vk-pane[hidden]{display:none}
      .vk-frame-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 18px}
      .vk-frame-bar .vk-cap{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
      .vk-frame-bar input{flex:1;min-width:240px;height:36px;padding:0 10px;border:1px solid var(--edge,#c9c2b3);border-radius:4px;background:#fff;font:inherit;font-size:13.5px;color:var(--ink,#161513)}
      .vk-chip{font:inherit;font-size:12.5px;font-weight:700;padding:6px 12px;border:1px solid var(--edge,#c9c2b3);border-radius:4px;background:var(--bg-2,#ece7dc);color:var(--ink-2,#4a463f);cursor:pointer;text-align:left}
      .vk-chip small{font-weight:500;color:var(--muted,#6f685c);margin-left:6px}
      .vk-chip em{font-style:normal;margin-left:6px}
      .vk-chip.on{background:#1a1813;color:#f4f1ea;border-color:#1a1813;box-shadow:inset 0 -3px 0 var(--gold,#c9a54a)}
      .vk-chip.on small{color:#b9b19f}
      .vk-frame{display:block;width:100%;height:calc(100vh - 190px);min-height:680px;border:0;border-top:1px solid var(--line,#e6e1d6);background:#fff}
      .vk-stofna{padding:16px 18px 20px}
      .vk-stofna p{margin:0 0 12px}
      .vk-row .s span.stadir{background:#e3ecf7;color:#2c4a73}
      @media(max-width:980px){.vk-frame{height:78vh;min-height:520px}.vk-tab{padding:8px 12px;font-size:12.5px}}
      /* 16.11.2026 — röðun greiðenda, allur pósturinn, „Um verkið", Verk í samningsviðræðum */
      .vk-rod-row{display:flex;align-items:center;gap:8px;width:100%}
      .vk-rod-row label{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);flex:none}
      .vk-rod{flex:1;min-width:0;height:32px;padding:0 8px;border:1px solid var(--edge,#c9c2b3);border-radius:4px;background:#fff;font:inherit;font-size:12.5px;color:var(--ink)}
      .vk-rod-n{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted);white-space:nowrap}
      .vk-row .m .rk{color:var(--gold-700,#8a6a1c)}.vk-row.sel .m .rk{color:#e2c46f}
      .vk-mail .hf{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;padding:0 6px;border-radius:3px;background:var(--bg-2,#ece7dc);color:var(--muted)}
      .vk-mail .opna{display:inline-block;border:0;background:transparent;color:var(--gold-700,#8a6a1c);font:inherit;font-size:12px;cursor:pointer;padding:4px 0 0;text-decoration:underline;min-height:28px}
      .vk-mail .full{display:none;margin-top:6px;padding:10px 12px;border:1px solid var(--line-2,#d9d3c6);border-radius:4px;background:#fff;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.5;color:var(--ink);max-height:520px;overflow:auto}
      .vk-mail.opinn .full{display:block}.vk-mail.opinn .snip{display:none}
      .vk-mail .full .meta{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted);margin-bottom:8px;white-space:normal}
      .vk-mail .full .ath{font-size:11.5px;color:#7a5a12;margin-top:10px;white-space:normal;font-style:italic}
      .vk-mails:not(.allir) .vk-mail.meira{display:none}
      .vk-um{display:grid;grid-template-columns:minmax(120px,max-content) minmax(0,1fr);gap:7px 16px;margin:0;font-size:13px;line-height:1.45}
      .vk-um dt{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);padding-top:3px}
      .vk-um dd{margin:0;color:var(--ink);min-width:0;overflow-wrap:anywhere}
      .vk-um .warn{color:#b5522a;font-weight:600}
      .vk-um-krafa{margin-top:10px;padding:8px 11px;border-left:3px solid var(--gold,#c9a54a);background:#fbf3d9;font-size:12.5px;color:#5c4510;border-radius:0 4px 4px 0}
      .vk-um-krafa + .vk-um-krafa{margin-top:6px}
      @media(max-width:600px){.vk-um{grid-template-columns:minmax(0,1fr);gap:1px}.vk-um dd{margin-bottom:8px}}
      .vk-sv{margin:0 0 16px;overflow:hidden;min-width:0}
      .vk-sv-grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);border-top:1px solid var(--line,#e6e1d6)}
      .vk-sv-list{min-width:0;padding:6px 14px 12px 18px}
      .vk-sv-side{min-width:0;padding:10px 14px 12px 18px;border-left:1px solid var(--line,#e6e1d6);display:flex;flex-direction:column;gap:12px}
      .vk-sv-r{border-bottom:1px solid var(--line,#e6e1d6);padding:9px 2px}
      .vk-sv-r .a{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .vk-sv-r .a b{font-size:14px;min-width:0;overflow-wrap:anywhere}
      .vk-sv-r .a .gr{border:0;background:transparent;padding:0;font:inherit;font-size:12.5px;color:var(--gold-700,#8a6a1c);text-decoration:underline;cursor:pointer}
      .vk-sv-r .a .upp{font-family:var(--font-mono,ui-monospace,monospace);font-size:11.5px;color:var(--ink-2,#4a463f);font-variant-numeric:tabular-nums}
      .vk-sv-r .a .sp{flex:1}
      .vk-sv-st{height:30px;padding:0 6px;border:1px solid var(--edge,#c9c2b3);border-radius:4px;background:#fff;font:inherit;font-size:12px;font-weight:600}
      .vk-sv-st.s-fyrirspurn{background:#e3ecf7;color:#2c4a73}.vk-sv-st.s-tilbod_sent{background:#fbf3d9;color:#7a5a12}.vk-sv-st.s-i_vidraedum{background:#f6dcd8;color:#8a3b12}
      .vk-sv-st.s-samthykkt{background:#dfeee4;color:#2f7a4a}.vk-sv-st.s-hafnad{background:var(--bg-2,#ece7dc);color:var(--muted)}
      .vk-sv-r .b{font-size:12.5px;color:var(--ink-2,#4a463f);margin-top:4px}
      .vk-sv-r .c{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted,#6f685c);margin-top:3px;overflow-wrap:anywhere}
      .vk-sv-pk-btn,.vk-sv-x{border:0;background:transparent;padding:0;font:inherit;color:var(--gold-700,#8a6a1c);cursor:pointer;text-decoration:underline}
      .vk-sv-x{color:var(--muted);text-decoration:none;margin-left:4px}.vk-sv-x:hover{color:#b5522a}
      .vk-sv-r .pk{display:none;margin:8px 0 0;padding:0 0 0 10px;border-left:2px solid var(--line-2,#d9d3c6)}
      .vk-sv-r.opinn .pk{display:block}
      .vk-sv-r .pk p,.vk-sv-p{margin:0 0 6px;font-size:12.5px;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--ink)}
      .vk-sv-r .pk p small,.vk-sv-p small{font-family:var(--font-mono,ui-monospace,monospace);font-size:10.5px;color:var(--muted);margin-left:6px;white-space:nowrap}
      .vk-sv-inn{display:flex;gap:6px;align-items:flex-start;margin:6px 0 8px}
      .vk-sv-inn textarea{flex:1;min-width:0;box-sizing:border-box;padding:7px 9px;border:1px solid var(--edge,#c9c2b3);border-radius:4px;background:#fff;font:inherit;font-size:13px;line-height:1.4;resize:vertical;color:var(--ink)}
      .vk-sv-box h4{margin:0 0 6px;font-family:var(--font-display,Georgia,serif);font-size:14px;color:var(--ink)}
      .vk-sv-box h4 small,.vk-sv-till summary small{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;font-weight:500;color:var(--muted);margin-left:6px}
      .vk-sv-till summary,.vk-sv-lokid summary{cursor:pointer;font-weight:700;font-size:13px;padding:6px 0;color:var(--ink)}
      .vk-sv-t{padding:7px 0;border-top:1px solid var(--line,#e6e1d6);font-size:12.5px}
      .vk-sv-t .c{font-family:var(--font-mono,ui-monospace,monospace);font-size:10.5px;color:var(--muted);margin-top:2px;overflow-wrap:anywhere}
      .vk-sv-t-act{display:flex;gap:6px;margin-top:5px;flex-wrap:wrap}
      .vk-sv-lokid{margin-top:8px}.vk-sv-lokid .vk-sv-r{opacity:.65}
      .vk-sv-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:4px 10px;margin:0 18px 12px;padding:12px;border:1px dashed var(--edge,#c9c2b3);border-radius:4px;background:var(--bg,#f4f1ea)}
      .vk-sv-form .wide{grid-column:1/-1}
      .vk-sv-form textarea{width:100%;box-sizing:border-box;padding:9px 11px;background:#fff;border:1px solid var(--edge,#c9c2b3);border-radius:4px;font:inherit;font-size:14px;color:var(--ink);resize:vertical}
      .vk-sv-form .vk-actions{margin-top:6px;align-items:center}
      @media(max-width:980px){.vk-sv-grid{grid-template-columns:minmax(0,1fr)}.vk-sv-side{border-left:0;border-top:1px solid var(--line,#e6e1d6);padding:12px 14px}.vk-sv-list{padding:6px 14px 12px}.vk-sv-form{margin:0 14px 12px}}
      /* verkstaðar-glugginn (óbreyttur að virkni) */
      .vk-ov{position:fixed;inset:0;z-index:7100;background:rgba(6,8,16,.78);display:flex;align-items:flex-end;justify-content:center}
      @media(min-width:600px){.vk-ov{align-items:center}}
      .vk-mod{background:var(--card,#fff);border:1px solid var(--line-2,#d9d3c6);border-radius:8px 8px 0 0;padding:22px 18px;width:100%;max-width:520px;max-height:92vh;overflow-y:auto;box-sizing:border-box;color:var(--ink)}
      @media(min-width:600px){.vk-mod{border-radius:8px}}
      .vk-mod h3{font-family:var(--font-display,Georgia,serif);font-size:20px;font-weight:800;margin:0 0 16px;color:var(--ink)}
      .vk-sect-lbl{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;font-weight:600;color:var(--muted);letter-spacing:.1em;text-transform:uppercase;border-top:1px solid var(--line,#e6e1d6);padding-top:10px;margin:14px 0 10px}
      .vk-field{margin-bottom:11px}
      .vk-field label{display:block;font-size:11.5px;color:var(--muted);margin-bottom:4px;font-weight:600}
      .vk-field input,.vk-field select{width:100%;box-sizing:border-box;padding:9px 11px;background:#fff;border:1px solid var(--edge,#c9c2b3);border-radius:4px;color:var(--ink);font:inherit;font-size:14px}
      .vk-field input:read-only{background:var(--bg-2,#ece7dc);color:var(--muted)}
      .vk-row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .vk-toggle{display:flex;align-items:center;gap:10px;margin-bottom:11px}
      .vk-toggle label{font-size:13px;color:var(--ink-2);flex:1;cursor:pointer}
      .vk-actions{display:flex;gap:9px;margin-top:20px;flex-wrap:wrap}
      .vk-save{flex:1;padding:12px;border:1px solid #5a4410;border-radius:4px;background:var(--gold-face,linear-gradient(180deg,#f5d76e,#c9a54a 55%,#8f6a1c));color:#1e1502;font:inherit;font-weight:700;font-size:14px;cursor:pointer}
      .vk-cancel{padding:12px;background:transparent;color:var(--ink-2);border:1px solid var(--edge,#c9c2b3);border-radius:4px;font:inherit;font-size:14px;cursor:pointer}
      .vk-del{padding:12px;background:transparent;color:#8a3b12;border:1px solid #e3b0a3;border-radius:4px;font:inherit;font-size:14px;cursor:pointer}
      @media(max-width:980px){
        .vk-grid{grid-template-columns:minmax(0,1fr)}
        .vk-dh{flex-wrap:wrap}.vk-dact{width:100%;justify-content:flex-start}
        .vk-list-panel{position:static;max-height:calc(100vh - 94px);max-height:max(400px,calc(100dvh - 94px))}
        .vk-list-panel .boss-panel-head{flex:none}
        .vk-list-panel .vk-list{flex:0 1 auto;min-height:0;overflow-y:auto}
        .vk-list-panel .vk-row{overflow-wrap:anywhere}
        #vk-detail,.vk-list-panel{scroll-margin-top:88px}
        .vk-name{font-size:22px}
        .vk-fact.wide{grid-column:auto}
      }
      /* 13.12.2026 — peningarnir fyrst: ógreitt í hausnum */
      .vk-dhl{flex-wrap:wrap;gap:8px 12px}
      @media(max-width:600px){ .vk-dhl .vk-dact{width:100%;margin-left:0} .vk-dhl .vk-dact .boss-btn{flex:1;min-height:44px} }
      .vk-dhl .vk-dact{margin-left:auto}
      .vk-dh{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px 16px;padding:14px 18px 12px}
      .vk-dh .vk-dt{flex:1 1 260px}
      .vk-r1{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:4px 20px}
      .vk-tolur{font-size:13.5px;margin-top:6px;font-variant-numeric:tabular-nums}
      .vk-stada{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px}
      .vk-stada:empty{display:none}
      .vk-stada b{font-family:var(--font-display,Georgia,serif);font-size:28px;font-weight:700;line-height:1.1;white-space:nowrap;font-variant-numeric:tabular-nums}
      .vk-stada-l{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600}
      .vk-stada-g{font-size:12px;font-weight:600;color:#b5522a}
      .vk-tabs .vk-tab{padding:9px 11px;font-size:13px;white-space:nowrap}
      .vk-tabs .vk-tab .n{margin-left:5px}
      .vk-pane .vk-tv-sum{grid-template-columns:repeat(auto-fit,minmax(160px,1fr))}
      .vk-pane .vk-tv-sum .k-num{font-size:20px;white-space:nowrap}
      .vk-led{display:inline-block;width:9px;height:9px;border-radius:50%;flex:none}
      .vk-led.warn{background:#e8a100;box-shadow:0 0 7px rgba(232,161,0,.6),0 0 0 3px rgba(232,161,0,.15)}
      .vk-led.bad{background:#ef4444;box-shadow:0 0 7px rgba(239,68,68,.6),0 0 0 3px rgba(239,68,68,.15)}
      .vk-led.ok{background:#1fb257;box-shadow:0 0 7px rgba(31,178,87,.6),0 0 0 3px rgba(31,178,87,.15)}
      @media(max-width:600px){
        .vk-dh .vk-dt{flex-basis:100%}
        .vk-stada{width:100%}
        .vk-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:10px 10px 0}
        .vk-tabs .vk-tab{min-height:44px;padding:6px 3px;font-size:12.5px;white-space:normal}
        .vk-pane .vk-tv-sum{grid-template-columns:repeat(2,minmax(0,1fr))}
        .vk-pane .vk-tv-sum .boss-kpi{padding:10px 9px}
        .vk-pane .vk-tv-sum .k-num{font-size:16px}
        .vk-tab .n{display:inline-block;margin-left:4px}
      }
      /* 13.12.2026 (Agnar: „brunaholf v3 litirnir fyrir brunahólf þema" · „notast við design system v2 eða v3") — hönnunarkerfið
         Brunahólf V3: dökkblátt eingöngu á hausum, virkum flipa og valinni línu; ljóst efni; appelsínugult sem brún og aðalaðgerð.
         Brunahólfs-skinnið á Viðskiptavina-síðunni, alltaf ljóst — líka á dökku þema (Agnar: „hafðu frekar ljósan bakgrunn"). Boss heldur sínum litum. */
      /* dökkt þema: takkar og reitir prófílsins stóðu hvítir með ljósum stöfum (ólæsilegt) */
      html[data-theme="dark"] body[data-tab="vidskiptavinir"]:not([data-skin="brunaholf"]) .vk-wrap :is(.vk-edit-btn,.vk-yf-btn,.vk-rod,.vk-fact input,.vk-fact select,.vk-notes,.vk-vs-kort,.vk-tag,.vk-tv-greining,.vk-tv-filters select,.vk-sv-form textarea,.vk-field input,.vk-field select){background:var(--bg-2);color:var(--ink);border-color:var(--edge)}
      /* dökkt þema hubbsins: breyturnar sem það setur eru núllaðar í ljós gildi hér inni */
      html[data-theme="dark"] body[data-skin="brunaholf"][data-tab="vidskiptavinir"] :is(.vk-wrap,.vk-ov){--edge-deep:#a3b4cd;--gold-deep:#c2410c;--gold-ink:#c2410c;--red:#b42318;--green:#0b7a3b;--blue:#1f4a8a;--warn-bg:#fdf6e8;--red-bg:#fdeceb;--green-bg:#e7f7ee;--info-bg:#eef4fb;--blue-bg:#eef4fb;--strip-bg:linear-gradient(180deg,#f7f9fd,#eef3fb);--strip-shadow:inset 0 1px 0 #fff;--key-bg:linear-gradient(180deg,#fff,#eef3fb);--key-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(2,25,60,.14);--well-bg:linear-gradient(180deg,#eef3fb,#fff 55%);--well-shadow:inset 0 1px 3px rgba(2,25,60,.1);--kpi-bg:#f2f6fc;--kpi-shadow:none;--shadow:0 1px 2px rgba(2,25,60,.08);--shadow-sm:0 1px 2px rgba(2,25,60,.08);--page-bg:#e9f0fa}
      ${V3} main{background:#e9f0fa}
      ${V3} .vk-wrap, ${V3} .vk-ov{color-scheme:light;--tbl-header:#f2f6fc;--header-bg:#f2f6fc;--row-hover:#f2f6fc;--hover:#eef3fb;--selected:#e3edfd;--input-bg:#fff;--card-bg:#fff;--text:#0b1c3d;--muted-2:#51607d;--text-dim:#51607d;--ink:#0b1c3d;--ink-2:#334a70;--muted:#51607d;--line:#e3ebf6;--line-2:#dce5f2;--edge:#cdd9ea;--card:#fff;--bg:#f2f6fc;--bg-2:#eef3fb;--gold:#ff6702;--gold-600:#e25000;--gold-700:#b34105;--warn:#8f5500;--panel-bg:#fff;--border:#cdd9ea;--radius:7px;--radius-sm:7px;--panel-shadow:0 1px 2px rgba(2,25,60,.08);--font-display:Poppins,system-ui,sans-serif;--font-ui:Poppins,system-ui,sans-serif;--font-mono:Poppins,system-ui,sans-serif;font-family:Poppins,system-ui,-apple-system,"Segoe UI",sans-serif}
      ${V3} .vk-wrap{color:#0b1c3d}
      ${V3} .vk-wrap .boss-h1{color:#0b1c3d;text-shadow:none;font-weight:700}
      ${V3} .vk-wrap .boss-panel-head{background:linear-gradient(180deg,#123a6e,#071c3e);color:#fff;border-image:none;border-bottom:2px solid #ff6702;box-shadow:none}
      ${V3} .vk-wrap .boss-panel-title{color:#fff;text-shadow:none}
      ${V3} .vk-wrap .vk-name{color:#0b1c3d;text-shadow:none}
      ${V3} .vk-wrap .boss-panel-head :is(.vk-yf-lina,.vk-allir,.vk-rod-row,.vk-rod-row label,.vk-rod-row span){color:#c9d3e3}
      ${V3} .vk-wrap .vk-stada-g{color:#b42318}
      ${V3} .vk-wrap .boss-kpi{background:#f2f6fc;border:1px solid #dce5f2;border-image:none;border-radius:7px;box-shadow:none}
      ${V3} .vk-wrap .boss-kpi :is(.k-label,.k-sub,.k-meta){color:#51607d;text-shadow:none}
      ${V3} .vk-wrap .boss-kpi .k-num{color:#0b1c3d;text-shadow:none}
      ${V3} .vk-wrap .boss-kpi.greitt .k-num{color:#0b7a3b}
      ${V3} .vk-wrap .boss-kpi.ogreitt .k-num{color:#8f5500}
      ${V3} .vk-wrap .boss-kpi.osent .k-num{color:#b42318}
      ${V3} .vk-wrap button.vk-yf-k:hover{box-shadow:0 0 0 1px #ff6702}
      ${V3} .vk-wrap button.vk-yf-k.on{box-shadow:0 0 0 2px #ff6702}
      ${V3} .vk-wrap :is(.boss-btn.ivory,.vk-edit-btn,.vk-yf-btn){background:#fff;border:1px solid #cdd9ea;border-radius:7px;color:#334a70;box-shadow:none;text-shadow:none}
      ${V3} .vk-wrap .boss-panel-head :is(.boss-btn.ivory,.vk-yf-btn){background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.22);color:#fff}
      ${V3} .vk-wrap .vk-top #vk-new{background:linear-gradient(180deg,#c8500a,#b34105);border-color:#a53c04;color:#fff;font-weight:600}
      ${V3} .vk-ov .vk-save{background:linear-gradient(180deg,#c8500a,#b34105);border-color:#a53c04;color:#fff}
      ${V3} .vk-wrap .vk-tabs{background:#f2f6fc;border-bottom:1px solid #cdd9ea;gap:4px}
      ${V3} .vk-wrap .vk-tab{background:#fff;border-color:#cdd9ea;color:#334a70;border-radius:7px 7px 0 0;font-weight:600}
      ${V3} .vk-wrap .vk-tab .n{background:rgba(11,28,61,.08)}
      ${V3} .vk-wrap .vk-tab.on{background:linear-gradient(180deg,#123a6e,#0a2752);border-color:#071c3e;color:#fff;box-shadow:inset 0 -2px 0 #ff6702}
      ${V3} .vk-wrap .vk-tab.on .n{background:rgba(255,255,255,.18)}
      ${V3} .vk-wrap .vk-row .s span.osent{background:#fdecea;color:#b42318}
      ${V3} .vk-wrap .vk-row .s span.ogreitt{background:#fdf4df;color:#8f5500}
      ${V3} .vk-wrap .vk-row .s span.ibokun{background:#eaf0fe;color:#1d4ed8}
      ${V3} .vk-wrap .vk-row.sel{background:linear-gradient(180deg,#123a6e,#071c3e);color:#fff;box-shadow:inset 3px 0 0 #ff6702}
      ${V3} .vk-wrap .vk-row.sel .m{color:#c9d3e3}
      ${V3} .vk-wrap .vk-row.sel .s span{background:rgba(255,255,255,.14);color:#fff}
      ${V3} .vk-wrap .vk-yf-r .a i.ny{background:#123a6e;color:#fff}
      ${V3} .vk-wrap .vk-yf-r .a i.os{background:#fdecea;color:#b42318}
      ${V3} .vk-wrap .vk-yf-r .a i.gr{background:#eaf7ee;color:#0b7a3b}
      ${V3} .vk-wrap .vk-yf-r .a i.se{background:#fdf4df;color:#8f5500}
      ${V3} .vk-wrap :is(.vk-yf-r .b .warn,.vk-yf-k .k-meta b){color:#b42318}
      ${V3} .vk-wrap .vk-chip.on{background:#123a6e;border-color:#071c3e;color:#fff;box-shadow:inset 0 -3px 0 #ff6702}
      ${V3} .vk-wrap .vk-chip.on small{color:#c9d3e3}
      ${V3} .vk-wrap .vk-pill.greitt{background:#eaf7ee;color:#0b7a3b}
      ${V3} .vk-wrap .vk-pill.ogreitt{background:#fdf4df;color:#8f5500}
      ${V3} .vk-wrap .vk-pill.osent{background:#fdecea;color:#b42318}
      ${V3} .vk-wrap .vk-tv-tbl{font-size:12px}
      ${V3} .vk-wrap .vk-tv-tbl :is(th,td){padding:5px 5px}
      ${V3} .vk-wrap .vk-tv-tbl small, ${V3} .vk-wrap .vk-up-det summary small{font-size:11px}
      ${V3} .vk-wrap .vk-tv-tbl td.ok{color:#0b7a3b}
      ${V3} .vk-wrap .vk-tv-tbl td.warn{color:#8f5500}
      ${V3} .vk-wrap :is(.k-label,.vk-mail .hf,.vk-fact label,.vk-tv-tbl th,.vk-tbl th,.vk-tab .n,.vk-tag,.vk-pill,.vk-row .s span,.vk-yf-r .a i,.vk-pd b,.vk-sect-lbl){font-size:11px;letter-spacing:.05em}
    `;
    document.head.appendChild(s);
  }

  $view.innerHTML = '<div class="vk-wrap"><p class="vk-muted" style="padding:20px">Sæki…</p></div>';
  const wrap = $view.querySelector('.vk-wrap');
  let allRows = [];
  let VKSUMS = {};          // nafn → { osent, ogreitt, greitt_ar } úr /api/verkkaupar
  let biduEfsta = false;    // fyrsta félagið bíður eftir summunum (röðun eftir virkni, 16.12.2026)
  let vsLofor = null;       // verkstaðaskráin (BhVerkstadur.hlada) — sótt einu sinni á síðu; loforðið lætur spjöldin vita
  const VKDETAIL = {};      // nafn → smáatriði (sótt við fyrsta val)
  let valinn = null;        // nafn greiðandans sem er valinn
  let leit = '';

  // Þúsundapunktur handvirkt — toLocaleString('is-IS') gefur kommur á vél án is-IS (mælt 15.10.2026).
  const vkMoney = n => { const x = Math.round(Number(n)||0); return (x<0?'-':'') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g,'.'); };
  const fmtKr = vkMoney;
  const vkDate = s => { const m = String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : (s||''); };
  const vkMonth = s => { const m = String(s||'').match(/^(\d{4})-(\d{2})/); return m ? m[2]+'/'+m[1].slice(2) : (s||''); };
  const dig = v => String(v||'').replace(/\D/g,'');

  // Samtölur per greiðanda (ósent / ógreitt / greitt í ár) — merkin í listanum og KPI-röðin.
  async function loadSums(){
    try {
      const r = await fetch('/api/verkkaupar', { cache:'no-store' });
      const j = await r.json();
      if (r.ok && j.rows) { VKSUMS = {}; for (const x of j.rows) VKSUMS[x.name] = x; if (allRows.length) teiknaLista(); teiknaYfirlit(); }
    } catch (_) {}
    if (biduEfsta) veljaEfsta();   // náist summurnar ekki er fyrsti í stafrófsröð valinn, eins og áður
  }

  // ---------- Yfirlit efst (Agnar 16.11.2026: „samantekt efst, updates á verkum og samskiptum, nýtt um ný verk eða beiðnir") ----------
  // Flísarnar eru samtölur ALLRA greiðenda úr /api/verkkaupar (sömu tölur og Kröfu yfirlit); dálkarnir þrír koma úr
  // /api/verkkaupar?nytt=1 (Tímavera 14 d., póstur 14 d. sem tengist skráðum greiðanda, Payday 14 d., beiðnir af verkstað 30 d.).
  // Smellur á línu opnar greiðandann. Fela/Sýna og sían eru vidmot-lyklar (eins á öllum vélum).
  let VKNYTT = null, vkNyttVilla = '';
  async function loadNytt(){
    try {
      const r = await fetch('/api/verkkaupar?nytt=1', { cache:'no-store' });
      const j = await r.json();
      if (r.ok && j && j.talning) { VKNYTT = j; vkNyttVilla = ''; } else vkNyttVilla = (j && j.error) || ('HTTP ' + r.status);
    } catch (e) { vkNyttVilla = String(e.message || e); }
    teiknaYfirlit();
  }
  const vkKlst = n => String(Math.round((Number(n) || 0) * 10) / 10).replace('.', ',');
  // 13.12.2026 (Agnar: „stemmir ekkkkiii"): `ogreitt` frá þjóninum telur líka drög „Sent í bókun" sem eiga enga kröfu í Payday
  // (JÁVERK 4.459.020, Deluxe 3.286.676). Hér er ÓGREITT = ógreiddir reikningar (stemmir við Reikningar-flipann) og Í BÓKUN sér.
  // sendar kröfur greiðandans (ekki drög, ógiltar né kredit) + það sem er komið fram yfir eindaga — haus og „Um verkið" nota sömu tölu
  const vkKrofurSendar = d => {
    const idag = new Date().toISOString().slice(0, 10), summa = a => a.reduce((s, v) => s + (Number(v.upphaed_total) || 0), 0);
    const send = (d.krofur || []).filter(v => !['drog', 'ogilt', 'kredit'].includes(v.stada));
    return { send, sum: summa(send), gjf: summa(send.filter(v => { const e = String(v.eindagi || v.gjalddagi || '').slice(0, 10); return v.stada === 'ogreitt' && !v.falid && e && e < idag; })) };
  };
  const vkTolurTexti = d => {
    const i = d.info || {}, S = d.samtals || {}, K = vkKrofurSendar(d);
    return [
      K.send.length ? K.send.length + (K.send.length === 1 ? ' krafa' : ' kröfur') : 'Engin krafa send',
      K.send.length ? vkMoney(K.sum) + ' kr' : '',
      String(i.payment_terms || '').trim(),
      Number(i.retention_pct) > 0 ? Number(i.retention_pct) + '% verktrygging' : '',
      Number(S.osent) > 0 ? 'ósent ' + vkMoney(S.osent) + ' kr' : '',
      Number(S.i_bokun) > 0 ? 'í bókun ' + vkMoney(S.i_bokun) + ' kr' : ''
    ].filter(Boolean).join(' · ');
  };
  const vkOgr = x => Math.max(0, (Number((x || {}).ogreitt) || 0) - (Number((x || {}).i_bokun) || 0));
  const vkIso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const vkNaer = s => { const d = String(s || '').slice(0, 10); if (!d) return ''; const n = new Date(); if (d === vkIso(n)) return 'í dag';
    n.setDate(n.getDate() - 1); return d === vkIso(n) ? 'í gær' : d.slice(8, 10) + '.' + d.slice(5, 7) + '.'; };
  function teiknaYfirlit(){
    const el = wrap.querySelector('#vk-yf'); if (!el) return;
    const S = Object.values(VKSUMS || {}).filter(Boolean);
    const komid = S.length > 0;
    const sum = k => S.reduce((a, x) => a + (Number(x[k]) || 0), 0);
    const osent = sum('osent'), ibok = sum('i_bokun'), ogreitt = sum('ogreitt') - ibok, gjaldf = sum('gjaldfallid'), greittAr = sum('greitt_ar');
    const nOs = S.filter(x => x.osent > 0).length, nOg = S.filter(x => vkOgr(x) > 0).length, nAn = S.filter(x => x.an_greidanda).length;
    const N = VKNYTT, T = N && N.talning;
    const falid = !!vidmotLesa('vk_yf_falid', true);
    const sia = vidmotLesa('vk_sia', '');
    const tala = n => komid ? vkMoney(n) + ' kr' : '…';
    const lina = falid
      ? (komid ? 'Ósent ' + vkMoney(osent) + ' kr · ógreitt ' + vkMoney(ogreitt) + ' kr' : 'Sæki…') + (T ? ' · ' + T.verk_i_gangi + ' verk í gangi' + (T.ny_verk ? ' · ' + T.ny_verk + ' ný' : '') : '')
      : (N ? 'Vinna, póstur og greiðslur síðustu 14 daga · ný verk síðustu 45 daga' : (vkNyttVilla ? 'Næ ekki í nýjustu hreyfingar: ' + escapeHtml(vkNyttVilla) : 'Sæki nýjustu hreyfingar…'));
    let html = '<div class="boss-panel-head vk-yf-h"><span class="boss-plate">00</span><span class="boss-panel-title">Yfirlit</span><span class="vk-yf-lina">' + lina + '</span>'
      + '<button type="button" class="vk-yf-btn" id="vk-yf-fela">' + (falid ? 'Sýna ▾' : 'Fela ▴') + '</button></div>';
    if (!falid) {
      const flis = (kl, label, num, meta, lykill) => '<' + (lykill ? 'button type="button" data-vk-sia="' + lykill + '" title="Smelltu til að sjá aðeins þessa greiðendur í listanum"' : 'div')
        + ' class="boss-kpi vk-yf-k ' + kl + (lykill && sia === lykill ? ' on' : '') + '"><div class="k-label">' + label + '</div><div class="k-num">' + num + '</div><div class="k-meta">' + meta + '</div></' + (lykill ? 'button' : 'div') + '>';
      html += '<div class="vk-yf-kpis">'
        + flis('osent', 'Ósent · drög', tala(osent), komid ? nOs + (nOs === 1 ? ' greiðandi' : ' greiðendur') + (nAn ? ' · <b>' + nAn + ' án greiðanda</b>' : '') : '&nbsp;', 'osent')
        + flis('ogreitt', 'Ógreitt · sendar kröfur', tala(ogreitt), komid ? nOg + (nOg === 1 ? ' greiðandi' : ' greiðendur') + ' · ' + (gjaldf > 0 ? '<b>' + vkMoney(gjaldf) + ' kr fram yfir eindaga</b>' : 'ekkert fram yfir eindaga') + (ibok > 0 ? ' · + ' + vkMoney(ibok) + ' kr í bókun (engin krafa enn)' : '') : '&nbsp;', 'ogreitt')
        + flis('greitt', 'Greitt · 14 dagar', T ? vkMoney(T.greitt_14) + ' kr' : '…', (T ? T.greitt_14_n + (T.greitt_14_n === 1 ? ' greiðsla' : ' greiðslur') : '') + (komid ? (T ? ' · ' : '') + 'í ár ' + vkMoney(greittAr) + ' kr' : ''))
        + flis('', 'Verk í gangi', T ? String(T.verk_i_gangi) : '…', T ? vkKlst(T.klst_14) + ' klst síðustu 14 daga' : '&nbsp;')
        + flis('', 'Ný verk og beiðnir', T ? String(T.ny_verk + T.beidnir_opnar) : '…', T ? T.ny_verk + (T.ny_verk === 1 ? ' nýtt verk' : ' ný verk') + (T.verk_an_greidanda ? ' · <b>' + T.verk_an_greidanda + ' án greiðanda</b>' : '') + ' · ' + T.beidnir_opnar + (T.beidnir_opnar === 1 ? ' beiðni' : ' beiðnir') : '&nbsp;')
        + '</div>';
      if (N) {
        const dalkur = (titill, undir, radir, tomt) => {
          const SYNT = 4;
          const r = radir.map((x, i) => i >= SYNT ? x.replace('class="vk-yf-r"', 'class="vk-yf-r meira"') : x).join('');
          const fl = radir.length > SYNT ? '<button type="button" class="vk-yf-meira" data-vk-meira data-texti="Sýna alla (' + radir.length + ')">Sýna alla (' + radir.length + ')</button>' : '';
          return '<div class="vk-yf-col"><h3>' + titill + '<small>' + undir + '</small></h3>' + (r || '<div class="vk-yf-tomt">' + tomt + '</div>') + fl + '</div>';
        };
        const verk = (N.verk || []).map(v => {
          const hver = v.greidandi ? escapeHtml(v.greidandi) : '<b class="warn">greiðandi óskráður</b>';
          const vinna = v.sidast ? vkKlst(v.klst_14) + ' klst · ' + v.menn + (v.menn === 1 ? ' maður' : ' menn') + ' · síðast ' + vkNaer(v.sidast)
            : vkKlst(v.klst_45) + ' klst frá ' + vkNaer(v.fyrst) + ' · engin vinna síðustu 14 daga';
          return '<button type="button" class="vk-yf-r" data-vk-opna="' + escapeAttr(v.greidandi || v.verkstadur) + '"><span class="a"><b>' + escapeHtml(v.verkstadur) + '</b>'
            + (v.nytt ? '<i class="ny">NÝTT</i>' : '') + (v.osent ? '<i class="os">ósent ' + vkMoney(v.osent) + '</i>' : '') + '</span>'
            + '<span class="b">' + hver + (!v.verdskra ? ' · taxti óskráður' : '') + '</span><span class="c">' + vinna + '</span></button>';
        });
        const postur = (N.samskipti || []).map(m => '<button type="button" class="vk-yf-r" data-vk-opna="' + escapeAttr(m.greidandi || m.verkstadur) + '" title="' + escapeAttr(m.brot || '') + '"><span class="a"><b>'
          + (m.att === 'ut' ? '→ til ' + escapeHtml(m.netfang) : '← ' + escapeHtml(m.fra || m.netfang)) + '</b>' + (m.fjoldi > 1 ? '<i class="fj">' + m.fjoldi + ' póstar</i>' : '') + '</span>'
          + '<span class="b">' + escapeHtml(m.efni) + '</span><span class="c">' + escapeHtml(m.greidandi || m.verkstadur) + ' · ' + vkNaer(m.dags) + (m.kl ? ' ' + m.kl : '') + '</span></button>');
        const hreyf = [];
        for (const b of (N.beidnir || [])) hreyf.push({ d: b.dags, h: '<button type="button" class="vk-yf-r" data-vk-opna="' + escapeAttr(b.greidandi || b.verkstadur) + '"><span class="a"><b>'
          + (b.teg === 'verk' ? 'Nýtt verk skráð á staðnum' : 'Beiðni af verkstað') + '</b><i class="ny">' + (b.teg === 'verk' ? 'VERK' : 'BEIÐNI') + '</i></span><span class="b">' + escapeHtml(b.texti || '(enginn texti)') + '</span>'
          + '<span class="c">' + escapeHtml([b.verkstadur, b.hofundur].filter(Boolean).join(' · ')) + ' · ' + vkNaer(b.dags) + '</span></button>' });
        for (const k of (N.krofur || [])) hreyf.push({ d: k.dags, h: '<button type="button" class="vk-yf-r" data-vk-opna="' + escapeAttr(k.greidandi) + '"><span class="a"><b>' + escapeHtml(k.greidandi) + '</b>'
          + (k.teg === 'greidd' ? '<i class="gr">GREITT</i>' : '<i class="se">KRAFA SEND</i>') + '</span><span class="b">' + vkMoney(k.upphaed) + ' kr' + (k.nr ? ' · reikningur ' + escapeHtml(String(k.nr)) : '') + '</span>'
          + '<span class="c">' + vkNaer(k.dags) + '</span></button>' });
        hreyf.sort((a, b) => String(b.d).localeCompare(String(a.d)));
        html += '<div class="vk-yf-cols">'
          + dalkur('Verk', 'Tímavera · 14 dagar', verk, 'Engin vinna skráð síðustu 14 daga.')
          + dalkur('Samskipti', 'póstur · 14 dagar', postur, 'Enginn póstur frá eða til skráðra greiðenda síðustu 14 daga.')
          + dalkur('Kröfur og beiðnir', 'Payday · verkstaður', hreyf.map(x => x.h), 'Engar kröfur, greiðslur eða beiðnir síðustu 14 daga.')
          + '</div>';
      }
    }
    el.innerHTML = html;
    if (!el.__bundid) { el.__bundid = true; el.addEventListener('click', e => {
      if (e.target.closest('#vk-yf-fela')) { vidmotSetja('vk_yf_falid', !vidmotLesa('vk_yf_falid', true)); teiknaYfirlit(); return; }
      const sb = e.target.closest('[data-vk-sia]'); if (sb) { const v = sb.dataset.vkSia; vidmotSetja('vk_sia', vidmotLesa('vk_sia', '') === v ? '' : v); teiknaLista(); teiknaYfirlit(); return; }
      const m = e.target.closest('[data-vk-meira]'); if (m) { const on = m.closest('.vk-yf-col').classList.toggle('allt'); m.textContent = on ? 'Sýna færri' : m.dataset.texti; return; }
      const o = e.target.closest('[data-vk-opna]'); if (o && o.dataset.vkOpna) { leit = ''; const si = wrap.querySelector('#vk-search'); if (si) si.value = '';
        velja(o.dataset.vkOpna, { scroll: true }); const dc = wrap.querySelector('#vk-detail'); if (dc && window.innerWidth > 980) dc.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    }); }
  }

  function wsCard(w) {
    const evOk = w.eftirvinna_leyfid !== false;
    const threshold = w.eftirvinna_threshold_per_day != null ? Number(w.eftirvinna_threshold_per_day) : 8;
    const lunch = Number(w.lunch_fradrattur_h || 0);
    const srcLabel = w.source === 'ajour' ? 'Ajour' : w.source === 'fixed' ? 'Fast' : 'Tímavera';
    return `<div class="vk-ws-item">
      <div class="vk-ws-name">${escapeHtml(w.worksite_name)}</div>
      <div class="vk-rate-row"><span style="color:var(--muted)">Dagvinna</span><b>${fmtKr(w.dagvinna_rate)} kr/klst</b></div>
      ${evOk ? `<div class="vk-rate-row"><span style="color:var(--muted)">Yfirvinna</span><b>${fmtKr(w.eftirvinna_rate)} kr/klst</b> · þröskuldur ${threshold} klst</div>` : ''}
      <div style="margin-top:3px">
        ${!evOk ? '<span class="vk-tag vk-tag-red">Engin yfirvinna</span>' : ''}
        ${lunch > 0 ? `<span class="vk-tag">−${lunch} klst hádegi/dag</span>` : ''}
        ${w.verkfaeragjald ? '<span class="vk-tag vk-tag-green">Verkfæragjald</span>' : ''}
        <span class="vk-tag">${srcLabel}</span>
      </div>
      <button class="vk-edit-btn" data-vk-edit="${escapeAttr(w.worksite_name)}">✎ Breyta</button>
    </div>`;
  }

  function hopar(){
    const grouped = {};
    for (const r of allRows) { const k = r.customer_name || '(Óþekktur)'; (grouped[k] = grouped[k] || []).push(r); }
    // greiðendur með customer_info en enga verðskrá (t.d. nýr kúnni) — aðeins þeir sem eru skráðir, ekki allir í reikningum;
    // 03.11.2026: rofinn „Líka greiðendur sem eru aðeins í Payday" (vidmot vk_payday_allir, eins á öllum vélum) bætir hinum við
    const allir = vidmotLesa('vk_payday_allir', false);
    for (const n of Object.keys(VKSUMS)) if (VKSUMS[n] && (VKSUMS[n].skrad || (allir && VKSUMS[n].krofur_n > 0)) && !grouped[n]) grouped[n] = [];
    return grouped;
  }
  // kt: customer_info → verðskrá → listinn úr /api/verkkaupar (kort / Payday-reikningar, 03.11.2026 — áður stóðu 29 greiðendur kt-lausir í listanum)
  const kennitalaFyrir = (name, info) => (info && info.kennitala) || ((hopar()[name]||[]).find(w => w.kennitala)||{}).kennitala || (VKSUMS[name] && VKSUMS[name].kt) || '';
  const heimilisfangFyrir = (name, info) => (info && info.heimilisfang) || ((hopar()[name]||[]).find(w => w.heimilisfang)||{}).heimilisfang || '';

  // ---------- Röðun greiðenda (Agnar 16.11.2026: „Sorter á Greiðendur, nýjustu, tekjuhæstu, nýjasta virknin, með ógreitt") ----------
  // Valið er vidmot-lykill (vk_rod — eins á öllum vélum). Tölurnar koma úr /api/verkkaupar: sidasta_virkni / fyrsta_virkni
  // (reikningar + ósend drög + unnir tímar), tekjur_alls (sent, ekki kreditfært), ogreitt / gjaldfallid (sömu reglur og Kröfu yfirlit).
  // 16.12.2026 (Agnar: „default nýjustu með virkni efst og þa sem eru með athugasemnd vid utreikninga"): sjálfgefið eru greiðendur
  // með athugasemd á opnum útreikningi (ath_n) fremst og svo nýjasta virkni. Áður var sjálfgefið stafrófsröð.
  const RODUN = [['virkni_ath', 'Athugasemd + nýjasta virkni'], ['virkni', 'Nýjasta virkni'], ['nafn', 'Nafn (A–Ö)'], ['nyjustu', 'Nýjustu greiðendur'], ['tekjur', 'Tekjuhæstu'], ['ogreitt', 'Með ógreitt']];
  const rodLesa = () => { const r = vidmotLesa('vk_rod', 'virkni_ath'); return RODUN.some(x => x[0] === r) ? r : 'virkni_ath'; };
  const vkStutt = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + '.' + m[1].slice(2) : ''; };
  // Leit án broddstafa: „grensas" finnur „Grensásvegur", „skulagata" finnur „Skùlagata 26" (16.11.2026)
  const vkFold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ð/g, 'd').replace(/þ/g, 'th').replace(/æ/g, 'ae');
  // leitAn: þegar leitað er sigtar „Með ógreitt" ekki burt — þeir með ógreitt raðast efst, aðrir fyrir neðan (áður fann leitin ekkert utan síunnar)
  function rada(listi, leitAn){
    const r = rodLesa(), S = n => VKSUMS[n] || {}, nafn = (a, b) => a.localeCompare(b, 'is');
    const dagsNidur = k => (a, b) => String(S(b)[k] || '').localeCompare(String(S(a)[k] || '')) || nafn(a, b);   // tómt fer neðst
    if (r === 'virkni_ath') { const d = dagsNidur('sidasta_virkni'); return listi.slice().sort((a, b) => (S(b).ath_n > 0) - (S(a).ath_n > 0) || d(a, b)); }
    if (r === 'virkni') return listi.slice().sort(dagsNidur('sidasta_virkni'));
    if (r === 'nyjustu') return listi.slice().sort(dagsNidur('fyrsta_virkni'));
    if (r === 'tekjur') return listi.slice().sort((a, b) => (S(b).tekjur_alls || 0) - (S(a).tekjur_alls || 0) || nafn(a, b));
    if (r === 'ogreitt') return listi.filter(n => leitAn || (S(n).ogreitt || 0) > 0)
      .sort((a, b) => (S(b).gjaldfallid || 0) - (S(a).gjaldfallid || 0) || (S(b).ogreitt || 0) - (S(a).ogreitt || 0) || nafn(a, b));
    return listi;
  }
  function rodMerki(name){
    const r = rodLesa(), s = VKSUMS[name] || {};
    if (r === 'virkni' || r === 'virkni_ath') return s.sidasta_virkni ? 'síðast ' + vkStutt(s.sidasta_virkni) : 'engin virkni skráð';
    if (r === 'nyjustu') return s.fyrsta_virkni ? 'frá ' + vkMonth(s.fyrsta_virkni) : '';
    if (r === 'tekjur') return s.tekjur_alls ? 'tekjur ' + vkMoney(s.tekjur_alls) + ' kr' : '';
    if (r === 'ogreitt') return s.gjaldfallid ? vkMoney(s.gjaldfallid) + ' kr fram yfir eindaga' : '';
    return '';
  }

  // Pósthólfin í email_digest — merkt á hverjum pósti (áður stóð „úr brunaholf-pósthólfinu" þótt Eldklár-póstur fylgdi)
  const VK_HOLF = { 'eldklar@eldklar.is': 'Eldklár', 'bokhald@eldklar.is': 'Eldklár bókhald', 'brunaholf@brunaholf.is': 'Brunahólf',
    'bokhald@brunaholf.is': 'Brunahólf bókhald', 'slokkvitaeki@brunaholf.is': 'Slökkvitæki', 'brunaholfehf@gmail.com': 'Brunahólf (gmail)' };
  const holfNafn = a => VK_HOLF[String(a || '').toLowerCase()] || (a ? String(a).split('@')[0] : '');
  const vkHreintEfni = s => String(s || '').replace(/^\s*((re|sv|aw|fw|fwd|fs|tr)\s*:\s*)+/i, '').replace(/\s+/g, ' ').trim();
  const VK_MAN = ['jan.', 'feb.', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'sept.', 'okt.', 'nóv.', 'des.'];
  const manHeiti = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})/); return m ? VK_MAN[+m[2] - 1] + ' ' + m[1] : ''; };
  // Setningar úr minnispunktum sem bera kröfu eða viðvörun (KRAFA / ⚠ / TAXTI / MISRÆMI). Brotið við „. " á undan hástaf,
  // svo dagsetningar eins og 18.08.2026 brotna ekki. Engin lookbehind-regla — eldri Safari kastar þá setningarvillu.
  const lykilSetningar = txt => {
    const ut = [];
    for (const hluti of String(txt || '').split(/\s*\|\s*|\n+/)) {
      for (const s of hluti.replace(/([\wáðéíóúýþæöÁÐÉÍÓÚÝÞÆÖ)])\.\s+(?=[A-ZÁÐÉÍÓÚÝÞÆÖ⚠])/g, '$1.\u0001').split('\u0001')) if (/KRAFA|⚠|TAXTI|MISRÆMI/.test(s)) ut.push(s.trim());
    }
    return ut.slice(0, 4);
  };

  // ---------- „Um verkið" (Agnar 16.11.2026: „summary um hvað verkið er um") ----------
  // Samantekt úr því sem kerfið VEIT: verðskrá, sendum kröfum, ósendum drögum, efni úr Redder, kostnaði á stað og pósti.
  // Ekkert er ályktað eða skáldað — lína sem á sér enga heimild birtist ekki.
  function umVerkidHtml(name, d, i, S){
    const K = vkKrofurSendar(d), send = K.send;
    const drog = d.drog || [], pgR = hopar()[name] || [];
    const wsl = [...new Set([...pgR.map(w => w.worksite_name), ...(d.map || []).map(m => m.worksite_name), ...drog.map(x => x.worksite_name), ...send.map(v => v.worksite_match)].filter(Boolean))];
    const lin = [], L = (lbl, html) => { if (html) lin.push('<dt>' + lbl + '</dt><dd>' + html + '</dd>'); };
    L('Verkstaðir', wsl.length ? wsl.slice(0, 5).map(escapeHtml).join(' · ') + (wsl.length > 5 ? ' · og ' + (wsl.length - 5) + ' fleiri' : '') : '');
    const teg = [...new Set(pgR.map(w => w.source === 'ajour' ? 'gataverk (Ajour) — verð per gat' : w.source === 'fixed' ? 'fast verð'
      : (Number(w.dagvinna_rate) > 0 ? 'tímavinna á ' + fmtKr(w.dagvinna_rate) + ' kr/klst' : 'tímavinna — <span class="warn">taxti óskráður</span>')))];
    const sid = Object.entries(d.sidasti_taxti || {})[0];
    L('Samningur', teg.length ? teg.join(' · ') : sid ? 'engin verðskrá — síðast rukkað ' + fmtKr(sid[1].dv) + ' kr/klst (' + escapeHtml(sid[0]) + ')'
      : (wsl.length ? '<span class="warn">Engin verðskrá skráð</span>' : ''));
    const man = [...send.map(v => String(v.utgafudagur || v.gjalddagi || '').slice(0, 7)), ...drog.map(x => String(x.work_month || '').slice(0, 7))].filter(x => /^\d{4}-\d{2}$/.test(x)).sort();
    if (man.length) L('Tímabil', man[0] === man[man.length - 1] ? manHeiti(man[0]) : 'frá ' + manHeiti(man[0]) + ' til ' + manHeiti(man[man.length - 1]));
    const sentSum = K.sum, klst = drog.reduce((a, x) => a + (Number(x.hours) || 0), 0);
    const osent = Number(S.osent) || 0;
    L('Umfang', [send.length ? send.length + (send.length === 1 ? ' krafa send' : ' kröfur sendar') + ' · ' + vkMoney(sentSum) + ' kr' : 'Engin krafa send enn',
      osent > 0 ? 'ósent ' + vkMoney(osent) + ' kr' + (drog.length ? ' (' + drog.length + ' drög' + (klst ? ', ' + vkKlst(klst) + ' klst' : '') + ')' : '') : ''].filter(Boolean).join(' — '));
    const og = vkOgr(S), gjf = K.gjf;
    L('Staða', og > 0 ? '<span class="warn">Ógreitt ' + vkMoney(og) + ' kr</span>' + (gjf > 0 ? ' · þar af ' + vkMoney(gjf) + ' kr fram yfir eindaga' : '')
      : (send.length ? 'Allt sem hefur verið sent er greitt' : ''));
    // verk greiðandans í samningsviðræðum (SV-panelinn efst) — uppfærist þegar þau hlaðast (uppfaeraUmVerkid)
    const nfn = String(name).trim().toLowerCase(), stHeiti = st => (SV_STODUR.find(o => o[0] === st) || [, st])[1];
    const sam = ((SV && SV.samningar) || []).filter(s => String(s.greidandi || '').trim().toLowerCase() === nfn);
    if (sam.length) L('Samningsviðræður', sam.map(s => escapeHtml(s.heiti) + ' — <b>' + escapeHtml(stHeiti(s.stada)) + '</b>' + (s.upphaed ? ' · ' + vkMoney(s.upphaed) + ' kr' : '')
      + (s.naesta_skref ? ' · ➜ ' + escapeHtml(s.naesta_skref) : '')).join('<br>'));
    const ef = d.efni;
    if (ef && ef.an_vsk > 0) L('Efni í verkið', vkMoney(ef.an_vsk) + ' kr án vsk úr ' + ef.reikningar + (ef.reikningar === 1 ? ' Redder-reikningi' : ' Redder-reikningum')
      + (ef.helstu && ef.helstu.length ? '<br><span class="vk-muted">' + ef.helstu.map(h => escapeHtml(h.nafn) + ' (' + vkMoney(h.upp) + ')').join(' · ') + '</span>' : ''));
    const ko = d.kostnadur || [];
    if (ko.length) L('Kostnaður á stað', ko.slice(0, 4).map(k => escapeHtml([k.seljandi, k.reikningsnr ? 'nr. ' + k.reikningsnr : '', vkDate(k.dags)].filter(Boolean).join(' · '))
      + (k.upphaed ? ' — ' + vkMoney(k.upphaed) + ' kr' : '')).join('<br>'));
    const lys = drog.map(x => x.notes).find(Boolean);
    if (lys) L('Athugasemd draga', escapeHtml(lys));
    const efniPost = [];
    for (const m of (d.samskipti || [])) { const s = vkHreintEfni(m.subject); if (s && !efniPost.some(e => e.toLowerCase() === s.toLowerCase())) efniPost.push(s); if (efniPost.length >= 4) break; }
    if (efniPost.length) L('Pósturinn snýst um', efniPost.map(escapeHtml).join(' · '));
    const s1 = (d.samskipti || [])[0];
    if (s1) L('Síðustu samskipti', vkDate(s1.received_at) + ' · ' + escapeHtml(s1.sender_name || s1.sender_email || '') + ' — ' + escapeHtml(vkHreintEfni(s1.subject) || '(án efnis)'));
    const krofuLinur = lykilSetningar(i.general_notes);
    return '<div class="vk-sec" id="vk-um-sec"><div class="vk-sec-h"><span class="boss-plate">06</span>Um verkið <small>samantekt úr verðskrá, kröfum, drögum, efni og pósti</small></div>'
      + (lin.length ? '<dl class="vk-um">' + lin.join('') + '</dl>' : '<div class="vk-muted">Ekkert skráð enn um þennan greiðanda — engin verðskrá, kröfur, drög né póstur.</div>')
      + krofuLinur.map(s => '<div class="vk-um-krafa">' + escapeHtml(s) + '</div>').join('')
      + '<div style="margin-top:10px"><button type="button" class="vk-edit-btn" data-vk-nyttsv style="margin:0">＋ Skrá verk í samningsviðræður</button></div></div>';
  }
  // Samningsviðræðurnar hlaðast óháð prófílnum — þegar þær koma er „Um verkið" teiknað aftur fyrir valinn greiðanda
  function uppfaeraUmVerkid(){
    const sec = wrap.querySelector('#vk-um-sec'), d = valinn && VKDETAIL[valinn]; if (!sec || !d) return;
    const tmp = document.createElement('div'); tmp.innerHTML = umVerkidHtml(valinn, d, d.info || {}, d.samtals || {});
    const ny = tmp.firstElementChild; if (ny && sec.innerHTML !== ny.innerHTML) sec.replaceWith(ny);
  }

  // ---------- Samskipti — allur pósturinn (Agnar 16.11.2026: „ég myndi vilja sjá allann póstinn, ekki bara hluta") ----------
  // Útdrátturinn (snippet, 500 stafir) sést áfram í tveimur línum; „▾ Sýna allan póstinn" opnar meginmálið (body_preview) með
  // viðtakendum og viðhengjum. Innsogið geymir meginmál upp að 4.000 stöfum og ekkert úr HTML-póstum (34% póstanna 16.11.2026) —
  // pósturinn segir það sjálfur í stað þess að þykjast vera heill.
  function samskiptiHtml(d, kt, name){
    const M = d.samskipti || [], SYNT = 8;
    // Pörunin hér er varkár (verkstaður, nafn, þekkt netföng) — „🔎" opnar Póstleit fyrir greiðandann (djúptenging
    // __bhOpna.postleit_kt / postleit_q). Póstsaga á kt. þekkir AÐEINS félög í fyrirtaeki (staðir Slökkvitækis) — fyrir aðra
    // skilaði hún 0 póstum (Deluxe Lodges 16.11.2026 þótt 6 póstar sæjust hér). Þá er leitað á léni netfangsins (finnur póst
    // í báðar áttir: sendanda og viðtakanda), eða á netfanginu sjálfu ef lénið er almennt, eða á nafni án félagsforms.
    const ktD = String(kt || '').replace(/\D/g, ''), i = d.info || {};
    const ALMENN = /^(gmail|googlemail|hotmail|outlook|live|msn|yahoo|icloud|me|simnet|internet|visir|mi|talnet|vortex|isl|centrum|torg)\./i;
    const netf = [i.contact_email, i.invoice_email, d.payday && d.payday.netfang].filter(Boolean).flatMap(s => String(s).split(/[,;\s]+/))
      .map(s => s.trim().toLowerCase()).find(s => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(s) && !/@(brunaholf|eldklar|slokkvitaeki)\./.test(s));
    const len = netf ? netf.split('@')[1] : '';
    const leitarord = netf ? (ALMENN.test(len) ? netf : len) : String(name || '').replace(/[,.]?\s*\b(ehf|hf|slf|sf|ses|ohf)\b\.?\s*$/i, '').trim();
    const iSkra = ktD.length === 10 && (d.stadir || []).length > 0;
    const leitBtn = '<button type="button" class="vk-edit-btn" data-vk-postleit data-kt="' + (iSkra ? escapeAttr(kt) : '') + '" data-nafn="' + escapeAttr(leitarord) + '" style="margin:8px 0 0">'
      + (iSkra ? 'Allur póstur á kt. ' + escapeHtml(kt) + ' — Póstsaga' : 'Leita í öllum pósti að „' + escapeHtml(leitarord) + '"') + '</button>';
    const rad = M.map((m, ix) => {
      const full = String(m.body_preview || '');
      const vid = Array.isArray(m.attachment_names) ? m.attachment_names.filter(Boolean) : [];
      const meta = [m.to_addresses ? 'Til: ' + m.to_addresses : '', vid.length ? '📎 ' + vid.join(', ') : ''].filter(Boolean);
      const ath = d.postur_lokad ? 'Allur pósturinn sést aðeins innskráðum notanda — skráðu þig inn í Brunahólfs-hubbinn.'
        : !full ? 'Aðeins útdrátturinn er geymdur — meginmál þessa pósts (HTML) var ekki lesið inn í pósthólfs-innsoginu.'
        : (full.length >= 4000 ? 'Pósturinn er styttur við 4.000 stafi í innsoginu — restin er í pósthólfinu sjálfu.' : '');
      const texti = full || m.snippet || '';
      const hf = holfNafn(m.account);
      return '<div class="vk-mail' + (ix >= SYNT ? ' meira' : '') + '"><div class="h"><span class="who">' + escapeHtml(m.sender_name || m.sender_email || '—') + '</span>'
        + '<span>' + escapeHtml(m.subject || '(án efnis)') + '</span>' + (hf ? '<span class="hf">' + escapeHtml(hf) + '</span>' : '')
        + (vid.length ? '<span class="hf" title="' + escapeAttr(vid.join(', ')) + '">📎 ' + vid.length + '</span>' : '') + '<span class="when">' + vkDate(m.received_at) + '</span></div>'
        + (m.snippet ? '<div class="snip">' + escapeHtml(m.snippet) + '</div>' : '')
        + (texti ? '<button type="button" class="opna" data-vk-post>▾ Sýna allan póstinn</button>' : '')
        + '<div class="full">' + (meta.length ? '<div class="meta">' + meta.map(escapeHtml).join('<br>') + '</div>' : '') + escapeHtml(texti)
        + (ath ? '<div class="ath">' + ath + '</div>' : '') + '</div></div>';
    }).join('');
    const fj = M.length >= 40 ? '40 nýjustu póstar' : M.length + (M.length === 1 ? ' póstur' : ' póstar');
    return '<div class="vk-sec" style="border-top:0"><div class="vk-sec-h"><span class="boss-plate">03</span>Samskipti <small>' + (M.length ? fj + ' · ' : '') + 'úr pósthólfum Brunahólfs og Eldklárs</small></div>'
      + (M.length ? '<div class="vk-mails">' + rad + '</div>'
        + (M.length > SYNT ? '<button type="button" class="vk-edit-btn" data-vk-allirpostar data-texti="Sýna alla ' + M.length + '" style="margin:8px 8px 0 0">Sýna alla ' + M.length + '</button>' : '')
        : '<div class="vk-muted">Engir póstar fundust sem nefna verkstaðina eða greiðandann.</div>') + leitBtn + '</div>';
  }

  // ---------- Verk í samningsviðræðum + punktar (Agnar 16.11.2026: „statusupdate með verk í samningsviðræðum, og að ég
  // geti punktað eitthvað þarna inn líka") — /api/verkkaupar?samningar=1, töflurnar vk_samningar / vk_punktar (sjá
  // sql/2026-11-16_vk_samningar.sql). Allt á þjóninum (SAMSTILLT MILLI VÉLA); opnun/lokun kaflanna eru vidmot-lyklar.
  // Endurteiknað aðeins við eigin aðgerð (enginn poll) og innsláttur í gangi heldur sér gegnum endurteikningu (data-sv-keep).
  let SV = null, svVilla = '', svBreyta = null;
  const svOpin = new Set();
  const SV_STODUR = [['fyrirspurn', 'Fyrirspurn'], ['tilbod_sent', 'Tilboð sent'], ['i_vidraedum', 'Í viðræðum'], ['samthykkt', 'Samþykkt'], ['hafnad', 'Hafnað']];
  const svLokid = s => s === 'samthykkt' || s === 'hafnad';
  const svMe = () => { try { return typeof bhMe === 'function' ? bhMe() : ''; } catch (_) { return ''; } };
  async function loadSamningar(){
    try {
      const r = await fetch('/api/verkkaupar?samningar=1', { cache: 'no-store' });
      const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
      SV = j; svVilla = '';
    } catch (e) { svVilla = String(e.message || e); }
    teiknaSamninga();
    uppfaeraUmVerkid();
  }
  async function svPost(body){
    const r = await fetch('/api/verkkaupar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ hofundur: svMe() }, body)) });
    const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  }
  const svStodurValmynd = (gildi, attr) => '<select ' + attr + '>' + SV_STODUR.map(o => '<option value="' + o[0] + '"' + (o[0] === gildi ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>';
  function svForm(){
    const b = svBreyta; if (!b) return '';
    const v = k => escapeAttr(b[k] == null ? '' : String(b[k]));
    const nofn = Object.keys(hopar()).sort((a, c) => a.localeCompare(c, 'is'));
    return '<form class="vk-sv-form" data-sv-form>'
      + '<div class="vk-field wide"><label>' + (b.id ? 'Breyta verki' : 'Nýtt verk í samningsviðræðum') + ' — heiti</label><input name="heiti" data-sv-keep="f-heiti" value="' + v('heiti') + '" placeholder="t.d. Bæjarhraun 4 — eldvarnarhurð"></div>'
      + '<div class="vk-field"><label>Greiðandi</label><input name="greidandi" list="vk-sv-nofn" value="' + v('greidandi') + '" placeholder="má vera tómt"><datalist id="vk-sv-nofn">'
        + nofn.map(n => '<option value="' + escapeAttr(n) + '">').join('') + '</datalist></div>'
      + '<div class="vk-field"><label>Staða</label>' + svStodurValmynd(b.stada || 'i_vidraedum', 'name="stada"') + '</div>'
      + '<div class="vk-field"><label>Áætluð upphæð (kr)</label><input name="upphaed" inputmode="numeric" value="' + (b.upphaed ? vkMoney(b.upphaed) : '') + '" placeholder="t.d. 1.200.000"></div>'
      + '<div class="vk-field wide"><label>Næsta skref</label><input name="naesta_skref" value="' + v('naesta_skref') + '" placeholder="t.d. bíða svars fyrir 20.11. / hringja í tengilið"></div>'
      + (b.id ? '' : '<div class="vk-field wide"><label>Punktur</label><textarea name="punktur" rows="2" data-sv-keep="f-punktur" placeholder="Hvað var rætt, hvað var boðið…">' + escapeHtml(b.punktur || '') + '</textarea></div>')
      + '<input type="hidden" name="uppruni" value="' + v('uppruni') + '">'
      + '<div class="vk-actions wide"><button type="submit" class="vk-save">💾 Vista</button><button type="button" class="vk-cancel" data-sv-haetta>Hætta við</button>'
      + (b.id ? '<button type="button" class="vk-del" data-sv-eyda="' + b.id + '">Eyða verki</button>' : '') + '<span class="vk-st" data-sv-st></span></div></form>';
  }
  function svRod(s){
    const opin = svOpin.has(s.id), p = s.punktar || [], sid = p[0];
    const brot = sid ? String(sid.texti) : '';
    return '<div class="vk-sv-r' + (opin ? ' opinn' : '') + '"><div class="a"><b>' + escapeHtml(s.heiti) + '</b>'
      + (s.greidandi ? '<button type="button" class="gr" data-vk-opna="' + escapeAttr(s.greidandi) + '" title="Opna greiðandann">' + escapeHtml(s.greidandi) + '</button>' : '')
      + (s.upphaed ? '<span class="upp">' + vkMoney(s.upphaed) + ' kr</span>' : '') + '<span class="sp"></span>'
      + svStodurValmynd(s.stada, 'class="vk-sv-st s-' + escapeAttr(s.stada) + '" data-sv-stada="' + s.id + '" aria-label="Staða"')
      + '<button type="button" class="vk-edit-btn" data-sv-breyta="' + s.id + '" style="margin:0" title="Breyta heiti, greiðanda, upphæð eða næsta skrefi">✎</button></div>'
      + (s.naesta_skref ? '<div class="b">➜ ' + escapeHtml(s.naesta_skref) + '</div>' : '')
      + '<div class="c">' + (brot ? '„' + escapeHtml(brot.slice(0, 140)) + (brot.length > 140 ? '…' : '') + '" · ' : '') + 'uppfært ' + vkNaer(s.updated_at) + (s.updated_by ? ' · ' + escapeHtml(s.updated_by) : '')
      + ' · <button type="button" class="vk-sv-pk-btn" data-sv-pk="' + s.id + '">' + (opin ? 'Fela punkta ▴' : 'Punktar (' + p.length + ') ▾') + '</button></div>'
      + '<div class="pk">' + p.map(x => '<p>' + escapeHtml(x.texti) + '<small>' + vkNaer(x.created_at) + (x.hofundur ? ' · ' + escapeHtml(x.hofundur) : '')
        + ' <button type="button" class="vk-sv-x" data-sv-pkeyda="' + x.id + '" title="Eyða punkti">✕</button></small></p>').join('')
      + '<div class="vk-sv-inn"><textarea rows="1" data-sv-keep="p-' + s.id + '" data-sv-pkinn="' + s.id + '" placeholder="Nýr punktur… (Ctrl+Enter vistar)"></textarea>'
      + '<button type="button" class="vk-edit-btn" data-sv-pkvista="' + s.id + '" style="margin:0">＋ Punktur</button></div></div></div>';
  }
  function svPunktar(){
    const PK = (SV && SV.punktar) || [];
    return '<div class="vk-sv-box"><h4>Punktar <small>almennir · sjást á öllum vélum</small></h4>'
      + '<div class="vk-sv-inn"><textarea rows="2" data-sv-keep="almennt" data-sv-pkinn="" placeholder="Punktaðu hér… (Ctrl+Enter vistar)"></textarea>'
      + '<button type="button" class="vk-edit-btn" data-sv-pkvista="" style="margin:0">＋ Vista</button></div>'
      + (PK.length ? PK.slice(0, 12).map(x => '<p class="vk-sv-p">' + escapeHtml(x.texti) + '<small>' + vkNaer(x.created_at) + (x.hofundur ? ' · ' + escapeHtml(x.hofundur) : '')
        + ' <button type="button" class="vk-sv-x" data-sv-pkeyda="' + x.id + '" title="Eyða punkti">✕</button></small></p>').join('') : '<div class="vk-yf-tomt">Engir punktar enn.</div>')
      + '</div>';
  }
  function svTillogur(till){
    if (!till.length) return '';
    return '<details class="vk-sv-box vk-sv-till" data-sv-tilld' + (vidmotLesa('vk_sv_till_opid', true) ? ' open' : '') + '><summary>Tillögur úr pósti (' + till.length + ')'
      + '<small>tilboð, útboð og fyrirspurnir síðustu 60 daga — einn smellur skráir verkið</small></summary>'
      + till.map((t, ix) => '<div class="vk-sv-t"><b>' + escapeHtml(t.efni) + '</b><div class="c">'
        + escapeHtml([t.osvarad ? 'ÓSVARAÐ' : '', t.motadili ? (t.motadili.nafn || t.motadili.netfang) : '', t.greidandi ? '→ ' + t.greidandi : '', holfNafn(t.holf), vkNaer(t.sidast), t.fjoldi > 1 ? t.fjoldi + ' póstar' : ''].filter(Boolean).join(' · '))
        + '</div><div class="vk-sv-t-act">'
        + SV_STODUR.map(o => '<button type="button" class="vk-edit-btn" data-sv-skra="' + ix + '|' + o[0] + '" style="margin:0'
          + (o[0] === t.stada ? ';border-color:#5a4410;background:#f3dc95' : '') + '"' + (o[0] === t.stada ? ' aria-pressed="true"' : '')
          + '>' + o[1] + '</button>').join('')
        + '<button type="button" class="vk-edit-btn" data-sv-baeta="' + ix + '" style="margin:0">✎ Breyta fyrst</button>'
        + '<button type="button" class="vk-edit-btn" data-sv-hunsa="' + ix + '" style="margin:0" title="Tillagan birtist ekki aftur">✕ Hunsa</button></div></div>').join('')
      + '</details>';
  }
  function teiknaSamninga(){
    const el = wrap.querySelector('#vk-sv'); if (!el) return;
    const falid = !!vidmotLesa('vk_sv_falid', false);
    const L = (SV && SV.samningar) || [], virk = L.filter(s => !svLokid(s.stada)), lokid = L.filter(s => svLokid(s.stada));
    const till = (SV && SV.tillogur) || [];
    const aetlad = virk.reduce((a, s) => a + (Number(s.upphaed) || 0), 0);
    const sam = L.filter(s => s.stada === 'samthykkt').length, haf = L.filter(s => s.stada === 'hafnad').length;
    const osv = till.filter(t => t.osvarad).length;
    const lina = SV ? virk.length + ' verk í gangi' + (aetlad ? ' · áætlað ' + vkMoney(aetlad) + ' kr' : '') + (till.length ? ' · ' + till.length + (till.length === 1 ? ' tillaga' : ' tillögur') + ' úr pósti' : '')
      + (sam + haf >= 3 ? ' · unnið ' + Math.round(100 * sam / (sam + haf)) + ' % (' + sam + ' af ' + (sam + haf) + ')' : '')
      + (osv ? ' · ' + osv + ' ósvarað' : '')
      : (svVilla ? 'Næ ekki í samningsviðræðurnar: ' + escapeHtml(svVilla) : 'Sæki…');
    let h = '<div class="boss-panel-head vk-yf-h"><span class="boss-plate">SV</span><span class="boss-panel-title">Verk í samningsviðræðum</span><span class="vk-yf-lina">' + lina + '</span>'
      + '<button type="button" class="vk-yf-btn" data-sv-nytt>＋ Nýtt verk</button><button type="button" class="vk-yf-btn" data-sv-fela>' + (falid ? 'Sýna ▾' : 'Fela ▴') + '</button></div>';
    if (!falid) {
      h += svForm()
        + '<div class="vk-sv-grid"><div class="vk-sv-list">'
        + (virk.length ? virk.map(svRod).join('') : '<div class="vk-yf-tomt">' + (SV ? 'Ekkert verk í samningsviðræðum skráð. Ýttu á „＋ Nýtt verk" eða bættu við tillögu úr pósti.' : 'Sæki…') + '</div>')
        + (lokid.length ? '<details class="vk-sv-lokid"' + (vidmotLesa('vk_sv_lokid_opid', false) ? ' open' : '') + '><summary>Lokið — samþykkt og hafnað (' + lokid.length + ')</summary>' + lokid.map(svRod).join('') + '</details>' : '')
        + '</div><div class="vk-sv-side">' + svTillogur(till) + svPunktar() + '</div></div>';
    }
    const geymt = {};
    el.querySelectorAll('[data-sv-keep]').forEach(x => { if (x.value) geymt[x.dataset.svKeep] = x.value; });
    el.innerHTML = h;
    for (const k of Object.keys(geymt)) { const x = el.querySelector('[data-sv-keep="' + CSS.escape(k) + '"]'); if (x && !x.value) x.value = geymt[k]; }
    if (!el.__bundid) {
      el.__bundid = true;
      el.addEventListener('click', svSmellur);
      el.addEventListener('change', svBreyting);
      el.addEventListener('keydown', svLykill);
      el.addEventListener('submit', svSenda);
      el.addEventListener('toggle', svToggle, true);   // toggle bólar ekki — gripið á leiðinni niður
    }
  }
  async function svGera(body, btn){
    if (btn) btn.disabled = true;
    try { await svPost(body); await loadSamningar(); }
    catch (e) { alert('Villa: ' + (e.message || e)); if (btn) btn.disabled = false; }
  }
  async function svVistaPunkt(id, btn){
    const el = wrap.querySelector('#vk-sv'), ta = el && el.querySelector('[data-sv-pkinn="' + id + '"]');
    const texti = ta ? ta.value.trim() : '';
    if (!texti) { if (ta) ta.focus(); return; }
    btn.disabled = true;
    try { await svPost({ action: 'punktur', samningur_id: id ? Number(id) : null, texti }); ta.value = ''; if (id) svOpin.add(Number(id)); await loadSamningar(); }
    catch (e) { alert('Villa — punkturinn vistaðist ekki (textinn er enn í reitnum): ' + (e.message || e)); btn.disabled = false; }
  }
  async function svSmellur(e){
    const el = wrap.querySelector('#vk-sv'), t = e.target, nu = () => ((SV && SV.samningar) || []), TL = () => ((SV && SV.tillogur) || []);
    let b;
    if (t.closest('[data-sv-fela]')) { vidmotSetja('vk_sv_falid', !vidmotLesa('vk_sv_falid', false)); teiknaSamninga(); return; }
    if (t.closest('[data-sv-nytt]')) { svBreyta = {}; if (vidmotLesa('vk_sv_falid', false)) vidmotSetja('vk_sv_falid', false); teiknaSamninga(); const f = el.querySelector('[data-sv-form] [name=heiti]'); if (f) f.focus(); return; }
    if (t.closest('[data-sv-haetta]')) { svBreyta = null; teiknaSamninga(); return; }
    if ((b = t.closest('[data-sv-breyta]'))) { const s = nu().find(x => String(x.id) === b.dataset.svBreyta); if (s) { svBreyta = Object.assign({}, s); teiknaSamninga(); el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } return; }
    if ((b = t.closest('[data-sv-pk]'))) { const id = Number(b.dataset.svPk); if (svOpin.has(id)) svOpin.delete(id); else svOpin.add(id); teiknaSamninga(); return; }
    if ((b = t.closest('[data-sv-pkvista]'))) { await svVistaPunkt(b.dataset.svPkvista, b); return; }
    if ((b = t.closest('[data-sv-pkeyda]'))) { if (confirm('Eyða þessum punkti?')) await svGera({ action: 'punktur_eyda', id: Number(b.dataset.svPkeyda) }, b); return; }
    if ((b = t.closest('[data-sv-eyda]'))) { if (confirm('Eyða þessu verki úr samningsviðræðum? (Það geymist í grunninum, merkt eytt.)')) { svBreyta = null; await svGera({ action: 'samningur_eyda', id: Number(b.dataset.svEyda) }, b); } return; }
    if ((b = t.closest('[data-sv-baeta]'))) { const x = TL()[Number(b.dataset.svBaeta)]; if (x) {
      svBreyta = { heiti: x.efni, greidandi: x.greidandi || '', stada: x.stada, uppruni: x.uppruni,
        punktur: 'Úr pósti: ' + x.efni + (x.motadili ? ' — ' + (x.motadili.nafn || x.motadili.netfang) : '') + ' (' + vkDate(x.sidast) + ')' };
      teiknaSamninga(); el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } return; }
    if ((b = t.closest('[data-sv-skra]'))) { const [ix, st] = b.dataset.svSkra.split('|'); const x = TL()[Number(ix)]; if (!x) return;
      const rad = b.closest('.vk-sv-t'); if (rad) rad.querySelectorAll('button').forEach(k => { k.disabled = true; });   // tveir hraðir smellir mega ekki stofna tvær raðir
      await svGera({
        action: 'samningur', heiti: x.efni, greidandi: x.greidandi || '', stada: st, uppruni: x.uppruni,
        punktur: 'Úr pósti: ' + x.efni + (x.motadili ? ' — ' + (x.motadili.nafn || x.motadili.netfang) : '') + ' (' + vkDate(x.sidast) + ')' + (x.osvarad ? ' · ósvarað þegar skráð' : '') }, b);
      if (rad && rad.isConnected) rad.querySelectorAll('button').forEach(k => { k.disabled = false; });   // villa: raðið lifir, opnum aftur
      return; }
    if ((b = t.closest('[data-sv-hunsa]'))) { const x = TL()[Number(b.dataset.svHunsa)]; if (x) await svGera({ action: 'samningur', heiti: x.efni, stada: 'hunsad', uppruni: x.uppruni }, b); return; }
    if ((b = t.closest('[data-vk-opna]'))) { leit = ''; const si = wrap.querySelector('#vk-search'); if (si) si.value = '';
      velja(b.dataset.vkOpna, { scroll: true }); const dc = wrap.querySelector('#vk-detail'); if (dc && window.innerWidth > 980) dc.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  }
  async function svBreyting(e){
    const s = e.target.closest('[data-sv-stada]'); if (!s) return;
    s.disabled = true;
    try { await svPost({ action: 'samningur', id: Number(s.dataset.svStada), stada: s.value }); await loadSamningar(); }
    catch (err) { alert('Villa: ' + (err.message || err)); s.disabled = false; }
  }
  function svLykill(e){
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
    const ta = e.target.closest('[data-sv-pkinn]'); if (!ta) return;
    e.preventDefault();
    const btn = ta.parentElement.querySelector('[data-sv-pkvista]'); if (btn) svVistaPunkt(ta.dataset.svPkinn, btn);
  }
  function svToggle(e){
    const d = e.target; if (!d || d.tagName !== 'DETAILS') return;
    const k = d.classList.contains('vk-sv-lokid') ? 'vk_sv_lokid_opid' : d.hasAttribute('data-sv-tilld') ? 'vk_sv_till_opid' : '';
    if (k && !!vidmotLesa(k, k === 'vk_sv_till_opid') !== d.open) vidmotSetja(k, d.open);   // aðeins raunveruleg breyting fer á þjóninn
  }
  async function svSenda(e){
    const f = e.target.closest('[data-sv-form]'); if (!f) return;
    e.preventDefault();
    const fd = new FormData(f), b = {};
    for (const k of ['heiti', 'greidandi', 'stada', 'upphaed', 'naesta_skref', 'uppruni', 'punktur']) if (fd.has(k)) b[k] = String(fd.get(k) || '');
    const st = f.querySelector('[data-sv-st]'), btn = f.querySelector('.vk-save');
    if (btn) btn.disabled = true; if (st) { st.textContent = 'vista…'; st.style.color = ''; }
    try {
      await svPost(Object.assign({ action: 'samningur' }, svBreyta && svBreyta.id ? { id: svBreyta.id } : {}, b));
      svBreyta = null;
      f.querySelectorAll('[data-sv-keep]').forEach(x => { x.value = ''; });
      await loadSamningar();
    } catch (err) { if (st) { st.textContent = 'Villa: ' + (err.message || err); st.style.color = '#b5522a'; } if (btn) btn.disabled = false; }
  }

  // ---------- Listinn (vinstra megin) ----------
  function teiknaLista(){
    const grouped = hopar();
    const names = Object.keys(grouped).sort((a,b) => a.localeCompare(b,'is'));
    // 16.11.2026: leitin finnur líka eftir verkstað (verðskrá + kort, `verkstadir` úr /api/verkkaupar) og hunsar broddstafi.
    // Kt-leit aðeins þegar slegnar eru inn tölur — áður fann „Grensásvegur 10" hvern greiðanda með „10" í kennitölunni.
    const q = vkFold(leit.trim()), qd = /^[\d\s-]+$/.test(leit.trim()) ? dig(leit) : '';
    const verkFyrir = n => [...new Set([...(grouped[n] || []).map(w => w.worksite_name), ...((VKSUMS[n] || {}).verkstadir || [])].filter(Boolean))];
    const hittVerk = {};
    let synd = names.filter(n => {
      if (!q) return true;
      if (vkFold(n).includes(q) || (qd && dig(kennitalaFyrir(n)).includes(qd))) return true;
      const w = verkFyrir(n).find(x => vkFold(x).includes(q)); if (w) { hittVerk[n] = w; return true; }
      return false;
    });
    // 16.11.2026: sía úr yfirlitinu efst (vidmot vk_sia — eins á öllum vélum): aðeins greiðendur með ósent / ógreitt, hæsta upphæð efst
    const sia = vidmotLesa('vk_sia', '');
    const siaOn = sia === 'osent' || sia === 'ogreitt';
    if (siaOn) synd = synd.filter(n => ((VKSUMS[n] || {})[sia] || 0) > 0).sort((a, b) => (VKSUMS[b][sia] || 0) - (VKSUMS[a][sia] || 0));
    else synd = rada(synd, !!q);   // 16.11.2026: röðunin (vk_rod) — sían úr yfirlitinu ræður þegar hún er á
    const rod = rodLesa();
    const rs = wrap.querySelector('#vk-rod'); if (rs && rs.value !== rod) rs.value = rod;
    const rn = wrap.querySelector('#vk-rod-n'); if (rn) rn.textContent = (!siaOn && rod === 'ogreitt') ? synd.filter(n => ((VKSUMS[n] || {}).ogreitt || 0) > 0).length + ' með ógreitt' : '';
    const chip = wrap.querySelector('#vk-sia-chip');
    if (chip) { const on = sia === 'osent' || sia === 'ogreitt'; chip.hidden = !on; if (on) chip.innerHTML = 'Sía: aðeins greiðendur með ' + (sia === 'osent' ? 'ósent' : 'ógreitt') + ' (' + synd.length + ') <b>✕ sýna alla</b>'; }
    const list = wrap.querySelector('.vk-list'); if(!list) return;
    const html = synd.map(name => {
      const ws = grouped[name]; const kt = kennitalaFyrir(name); const s = VKSUMS[name] || {};
      const rk = siaOn ? '' : rodMerki(name);
      return `<button type="button" class="vk-row${name === valinn ? ' sel' : ''}" data-vk-sel="${escapeAttr(name)}">
        <span class="n">${escapeHtml(name)}</span>
        <span class="m">${s.an_greidanda ? '<b style="color:var(--warn,#b5522a)">án greiðanda</b> · ' : ''}${kt ? 'kt. ' + escapeHtml(kt) + ' · ' : ''}${s.skrad === false ? s.krofur_n + ' kröfur · aðeins í Payday' : Math.max(ws.length, s.worksites || 0) + ' verkst.'}${hittVerk[name] ? ' · 📍 ' + escapeHtml(hittVerk[name]) : ''}${rk ? ' · <span class="rk">' + escapeHtml(rk) + '</span>' : ''}</span>
        ${(s.osent || s.ogreitt || s.stadir) ? `<span class="s">${s.stadir ? '<span class="stadir">' + s.stadir + (s.stadir === 1 ? ' staður' : ' staðir') + (s.greining ? ' · greining' : '') + '</span>' : ''}${s.osent ? '<span class="osent">ósent ' + vkMoney(s.osent) + '</span>' : ''}${s.i_bokun ? '<span class="ibokun" title="Drög send í bókun — engin krafa í Payday enn">í bókun ' + vkMoney(s.i_bokun) + '</span>' : ''}${vkOgr(s) ? '<span class="ogreitt">ógreitt ' + vkMoney(vkOgr(s)) + '</span>' : ''}</span>` : ''}
        ${s.ath_n ? `<span class="ath" title="${escapeAttr((s.ath || []).join('\n'))}">📝 ${escapeHtml((s.ath && s.ath[0]) || 'athugasemd við útreikning')}${s.ath_n > 1 ? ' <b>+' + (s.ath_n - 1) + '</b>' : ''}</span>` : ''}
      </button>`;
    }).join('') || '<div class="vk-empty">Ekkert félag passar.</div>';
    if (list.innerHTML !== html) list.innerHTML = html;
    // 16.11.2026: verkstaðir taldir úr summunum (kort + verðskrá), ekki aðeins raðir í Verðskrá (sýndi 12 þótt kortið bæri tugi)
    const fjVerk = names.reduce((a, n) => a + Math.max((grouped[n] || []).length, (VKSUMS[n] || {}).worksites || 0), 0);
    const c = wrap.querySelector('.vk-count'); if (c) c.textContent = names.length + ' greiðendur · ' + Math.max(fjVerk, allRows.length) + ' verkstaðir';
    const ra = wrap.querySelector('#vk-allir'); if (ra) {
      ra.checked = !!vidmotLesa('vk_payday_allir', false);
      const n = Object.values(VKSUMS).filter(x => x && !x.skrad && x.krofur_n > 0).length;
      const sp = ra.parentElement.querySelector('.n'); if (sp) sp.textContent = n ? '(' + n + ')' : '';
    }
  }

  // ---------- Valið félag (hægra megin) ----------
  async function velja(name, { scroll, flipi } = {}){
    const fyrriValinn = valinn;
    valinn = name;
    teiknaLista();
    const col = wrap.querySelector('#vk-detail'); if(!col) return;
    const grouped = hopar(); const ws = grouped[name] || [];
    col.innerHTML = `<div class="boss-panel vk-d">
      <div class="boss-panel-head vk-dhl"><span class="boss-plate">02</span><span class="boss-panel-title">Greiðandi</span>
        <div class="vk-dact">
          <button type="button" class="boss-btn ivory" id="vk-hreyf" title="Hreyfingaryfirlit greiðandans í bókhaldi Brunahólfs">Hreyfingar</button>
          <button type="button" class="boss-btn ivory" data-vk-addws="${escapeAttr(name)}">＋ Verkstaður</button>
        </div>
      </div>
      <div class="vk-dh"><span class="vk-dmynd" id="vk-dmynd"></span>
        <div class="vk-dt">
          <div class="vk-r1"><h2 class="vk-name">${escapeHtml(name)}</h2><div class="vk-stada" id="vk-stada"></div></div>
          <div class="vk-tolur" id="vk-tolur"></div>
          <div class="vk-sub" id="vk-sub"></div>
        </div>
      </div>
      <div id="vk-vidvorun"></div>
      <div class="vk-tabs" role="tablist">
        <button type="button" class="vk-tab on" role="tab" data-vk-tab="uppgjor">Reikningar <span class="n">…</span></button>
        <button type="button" class="vk-tab" role="tab" data-vk-tab="samskipti">Samskipti <span class="n">…</span></button>
        <button type="button" class="vk-tab" role="tab" data-vk-tab="samningur">Samningur</button>
        <button type="button" class="vk-tab" role="tab" data-vk-tab="stadir">Staðir &amp; teikningar <span class="n">…</span></button>
        <button type="button" class="vk-tab" role="tab" data-vk-tab="timavera">Tímar</button>
        <button type="button" class="vk-tab" role="tab" data-vk-tab="greining">Greining</button>
      </div>
      <div class="vk-pane" id="vk-pane-uppgjor"><div class="vk-sec vk-muted">Sæki…</div></div>
      <div class="vk-pane" id="vk-pane-samskipti" hidden><div class="vk-sec vk-muted">Sæki…</div></div>
      <div class="vk-pane" id="vk-pane-samningur" hidden><div class="vk-sec vk-muted">Sæki…</div></div>
      <div class="vk-pane" id="vk-pane-stadir" hidden><div class="vk-sec vk-muted">Sæki…</div></div>
      <div class="vk-pane" id="vk-pane-timavera" hidden><div class="vk-sec vk-muted">Sæki…</div></div>
      <div class="vk-pane" id="vk-pane-greining" hidden><div class="vk-sec vk-muted">Sæki…</div></div>
    </div>`;
    col.querySelectorAll('[data-vk-edit]').forEach(btn => { const w = allRows.find(r => r.worksite_name === btn.dataset.vkEdit); if (w) btn.addEventListener('click', () => openModal(w, null)); });
    col.querySelectorAll('[data-vk-addws]').forEach(btn => btn.addEventListener('click', () => openModal(null, btn.dataset.vkAddws)));
    col.querySelectorAll('[data-vk-tab]').forEach(b => b.addEventListener('click', () => velduFlipa(col, b.dataset.vkTab)));
    velduFlipa(col, flipi || (fyrriValinn === name ? opinnFlipi : 'uppgjor'));
    if (scroll && window.innerWidth <= 980) col.scrollIntoView({ block: 'start', behavior: 'smooth' });
    await loadDetail(name, col.querySelector('.vk-d'), col);
  }

  async function loadDetail(name, box, col){
    let d = VKDETAIL[name];
    // 16.11.2026: prófíll sem var vistað í (taxti, netfang, kennitala) er merktur úreltur og sóttur aftur — áður sýndi hann
    // gömlu drögin/summurnar/samskiptin úr skyndiminni þar til síðan var endurhlaðin.
    if (d && d.__urelt) d = null;
    if (!d) {
      try {
        const r = await fetch('/api/verkkaupar?name=' + encodeURIComponent(name), { cache:'no-store' });
        d = await r.json();
        if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status));
        VKDETAIL[name] = d;
      } catch (e) {
        box.querySelectorAll('.vk-pane').forEach(p => { p.innerHTML = '<div class="vk-sec" style="color:#b42318;font-size:13px">Villa: ' + escapeHtml(e.message||String(e)) + '</div>'; });
        return;
      }
    }
    if (valinn !== name) return; // notandinn valdi annað félag á meðan
    const i = d.info || {}, S = d.samtals || {};
    // kennitala: customer_info → verðskrá → customer_worksite_map (kt_greidanda) — sama röð og Efnislistinn notar
    const kt = kennitalaFyrir(name, i) || d.kt || ((d.map||[]).find(m => m.kt_greidanda)||{}).kt_greidanda || '', addr = heimilisfangFyrir(name, i);
    const sub = col.querySelector('#vk-sub'); if (sub) sub.innerHTML = [kt ? 'kt. ' + escapeHtml(kt) : '', addr ? escapeHtml(addr) : '', i.contact_name ? 'Tengiliður: ' + escapeHtml(i.contact_name) : '', i.contact_email ? escapeHtml(i.contact_email) : '', (VKSUMS[name] || {}).fyrsta_virkni ? 'í viðskiptum síðan ' + vkDate(VKSUMS[name].fyrsta_virkni) : '', (VKSUMS[name] || {}).sidasta_virkni ? 'síðast ' + vkDate(VKSUMS[name].sidasta_virkni) : ''].filter(Boolean).map(x => '<span>' + x + '</span>').join('');
    // 13.12.2026 (Agnar: „leið þrír" — peningarnir fyrst): ógreitt stórt í hausnum og ein lína um samninginn. Yfirlit-flipinn er
    // farinn: sömu tölur standa hér, í Reikningar-flipanum (greitt, ósent, í bókun) og í Tíma-flipanum (tímar, virði á taxta).
    const K = vkKrofurSendar(d), ogr = vkOgr(S);
    const tolur = col.querySelector('#vk-tolur'); if (tolur) tolur.textContent = vkTolurTexti(d);
    const stada = col.querySelector('#vk-stada'); if (stada) stada.innerHTML = ogr > 0
      ? '<span class="vk-stada-l"><i class="vk-led ' + (K.gjf > 0 ? 'bad' : 'warn') + '"></i>Ógreitt</span><b>' + vkMoney(ogr) + ' kr</b>'
        + (K.gjf > 0 ? '<span class="vk-stada-g">þar af ' + vkMoney(K.gjf) + ' kr fram yfir eindaga</span>' : '')
      : (K.send.length ? '<span class="vk-stada-l"><i class="vk-led ok"></i>Ekkert ógreitt</span>' : '');
    // 03.11.2026 (Agnar: „setja sem profile mynd"): utanmynd verkstaðar greiðandans í haus prófílsins — sama vél og borðinn í Kröfu
    // yfirliti (js/verkstadur.js): besti verkstaðurinn með mynd; smellur opnar verkstaðagluggann (skipta um mynd, heimilisfang, teikningar).
    const dm = col.querySelector('#vk-dmynd'), VSV = window.BhVerkstadur;
    if (dm && VSV) {
      const wsl = [...new Set([...(hopar()[name] || []).map(w => w.worksite_name), ...(d.map || []).map(m => m.worksite_name), ...(d.drog || []).map(x => x.worksite_name)].filter(Boolean))];
      dm.innerHTML = VSV.bordi(wsl, name);
      dm.onclick = (ev) => { const b = ev.target.closest('.ky-wsm[data-wsm]'); if (b) VSV.opna(b.dataset.wsm, b.dataset.wsm, { wsl, titill: w => w, fyrirtaeki: name }); };
      if (!vsLofor) vsLofor = VSV.hlada();   // myndaskráin einu sinni á síðu — hlada() málar hausinn á staðnum
    }
    const hb = col.querySelector('#vk-hreyf'); if (hb) { hb.disabled = !kt; hb.title = kt ? 'Hreyfingaryfirlit greiðandans í bókhaldi Brunahólfs (kt. ' + kt + ')' : 'Kennitala vantar'; hb.onclick = () => { (window.__bhOpna = window.__bhOpna || {}).kt = kt; try{ window.state.ui.activeTab = 'hreyfingaryfirlit'; save({nav:true}); render(); }catch(_){ location.hash = '#hreyfingaryfirlit'; } }; }
    const krofur = d.krofur || [];
    const fact = (f, l, p, wide) => '<div class="vk-fact' + (wide ? ' wide' : '') + '"><label>' + l + '</label><input data-vk-field="' + f + '" value="' + escapeAttr(i[f] == null ? '' : String(i[f])) + '" placeholder="' + escapeAttr(p) + '"></div>';
    // 03.11.2026: kt/heimilisfang sem eru þekkt annars staðar (verðskrá, Payday) sjást sem ábending í tómum reit — ekki vistað fyrr en skrifað er
    const abending = (f, gildi, p) => (!i[f] && gildi) ? gildi + ' — úr verðskrá/Payday, ekki vistað hér' : p;
    // Greiðslumáti: sömu kóðar og greiðsluleiðin í verkstaðaspjaldinu (payday / bank-direct / mix); 'unknown' = óvíst
    const PM = [['', '— óvíst —'], ['payday', 'Krafa í banka (Payday)'], ['bank-direct', 'Millifærsla beint'], ['mix', 'Blanda: krafa + millifærsla']];
    const pm = i.payment_method === 'unknown' ? '' : String(i.payment_method || '');
    const pmSel = '<div class="vk-fact"><label>Greiðslumáti</label><select data-vk-field="payment_method">'
      + PM.map(o => '<option value="' + o[0] + '"' + (o[0] === pm ? ' selected' : '') + '>' + o[1] + '</option>').join('')
      + (pm && !PM.some(o => o[0] === pm) ? '<option value="' + escapeAttr(pm) + '" selected>' + escapeHtml(pm) + '</option>' : '') + '</select></div>';
    const tilvTd = v => v.stada === 'ogilt'
      ? '<span class="nr">' + escapeHtml(String(v.tilvisun || '—')) + ' ↔ ' + escapeHtml(String(v.kredit_tilvisun || '')) + '</span><span class="ws">ógiltur með kreditreikningi</span>' + (v.worksite_match ? '<span class="ws">' + escapeHtml(v.worksite_match) + '</span>' : '')
      : '<span class="nr">' + escapeHtml(String(v.tilvisun || '—')) + '</span>' + (v.worksite_match ? '<span class="ws">' + escapeHtml(v.worksite_match) + '</span>' : '');
    const stadaTxt = v => ({ greitt: 'greitt', kredit: 'kredit', drog: 'drög', ogilt: 'ógilt' })[v.stada] || 'ógreitt';
    // „Í Payday" (payday_vidskiptavinir — það sem reikningarnir fara á): sýnt aðeins þar sem það vantar eða stangast á; Nota = vista í prófílinn
    const pd = d.payday, nrm = s => String(s || '').toLowerCase().replace(/[^a-z0-9áðéíóúýþæö]/g, '');
    const pdAdr = pd ? [pd.heimilisfang, [pd.postnr, pd.baer].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '';
    const pdTill = [];
    if (pdAdr && nrm(pdAdr) !== nrm(i.heimilisfang)) pdTill.push(['heimilisfang', 'Heimilisfang', pdAdr]);
    if (pd && pd.netfang && ![i.invoice_email, i.contact_email].some(e => nrm(e) === nrm(pd.netfang))) pdTill.push(['invoice_email', 'Reikningspóstur', pd.netfang]);
    if (pd && pd.simi && nrm(pd.simi) !== nrm(i.contact_phone)) pdTill.push(['contact_phone', 'Sími', pd.simi]);
    const pdHtml = pdTill.length ? '<div class="vk-pd"><b>Í Payday</b>' + pdTill.map(t => '<span>' + t[1] + ': ' + escapeHtml(t[2]) + ' <button type="button" class="vk-edit-btn" data-vk-pd="' + t[0] + '" data-v="' + escapeAttr(t[2]) + '">Nota</button></span>').join('') + '</div>' : '';
    // Verkstaðir greiðandans í kortinu sem eiga enga verðskrá — sjást í samningnum með „＋ Skrá taxta" (áður: „Enginn verkstaður skráður")
    // 16.11.2026 (Agnar: „ég get ekki sett verðið inn hjá viðskiptavinunum" / „við erum búnir að senda reikninginn, svo
    // auðvitað er það þá verðið"): (1) verkstaðir úr kortinu, ósendum drögum OG sendum reikningum fá spjald; (2) spjaldið
    // sýnir taxtann sem var síðast rukkaður og „＋ Skrá taxta" forfyllir hann + kt + heimilisfang; (3) „＋ Skrá verkstað
    // og taxta" er ALLTAF til staðar — áður stóð aðeins „Enginn verkstaður skráður" og engin leið að skrá verð.
    // Verkstaður sem á verðskrá undir ÖÐRUM greiðanda er ekki boðinn hér (vistun myndi færa hann milli greiðenda).
    const iVerdskra = new Set(allRows.map(r => r.worksite_name));
    const sidTaxti = d.sidasti_taxti || {};
    const manTxt = m => /^\d{4}-\d{2}$/.test(String(m || '')) ? String(m).slice(5) + '/' + String(m).slice(0, 4) : '';
    const anVerdskrar = [...new Set([...(d.map || []).map(m => m.worksite_name), ...(d.drog || []).map(x => x.worksite_name), ...Object.keys(sidTaxti)].filter(w => w && !iVerdskra.has(w)))];
    const anKort = anVerdskrar.map(w => { const t = sidTaxti[w];
      return '<div class="vk-ws-item vk-ws-an"><div class="vk-ws-name">' + escapeHtml(w) + '</div><div class="vk-muted" style="font-size:12px">'
        + (t ? 'Engin verðskrá — síðast rukkað <b>' + fmtKr(t.dv) + ' kr/klst</b>' + (manTxt(t.work_month) ? ' (' + manTxt(t.work_month) + ')' : '') : 'Engin verðskrá skráð') + '</div>'
        + '<button class="vk-edit-btn" data-vk-skrataxta="' + escapeAttr(w) + '">＋ Skrá taxta</button></div>'; }).join('');
    const nyttKort = '<div class="vk-ws-item vk-ws-an"><div class="vk-muted" style="font-size:12px">' + (((hopar()[name] || []).length || anVerdskrar.length) ? 'Annar verkstaður hjá þessum greiðanda?' : 'Enginn verkstaður skráður enn.') + '</div>'
      + '<button class="vk-edit-btn" data-vk-skrataxta="">＋ Skrá verkstað og taxta</button></div>';
    // 16.11.2026: verkstaður með ósend drög en engan greiðanda — segja hvað vantar (ofan við flipana svo það sjáist alltaf)
    const vv = box.querySelector('#vk-vidvorun');
    if (vv) vv.innerHTML = d.an_greidanda ? '<div class="vk-sec" style="border-left:3px solid var(--warn,#b5522a)"><b>Enginn greiðandi skráður á þetta verk.</b> <span class="vk-muted">Drögin í Reikningar-flipanum fara ekki á reikning fyrr en greiðandi er valinn: opnaðu Kröfu yfirlit, finndu verkið og ýttu á „✎ Skrá kt." í haus spjaldsins.</span></div>' : '';
    box.querySelector('#vk-pane-samskipti').innerHTML = samskiptiHtml(d, kt, name);
    const sn = box.querySelector('[data-vk-tab="samskipti"] .n'); if (sn) { const m = (d.samskipti || []).length; sn.textContent = m >= 40 ? '40+' : String(m); }
    box.querySelector('#vk-pane-samningur').innerHTML = ''
      + '<div class="vk-sec" style="border-top:0"><div class="vk-sec-h"><span class="boss-plate">03</span>Samningurinn <small>taxtar og reglur per verkstað</small></div><div class="vk-ws-grid">' + ((hopar()[name]||[]).map(wsCard).join('') + anKort + nyttKort) + '</div></div>'
      + '<div class="vk-sec"><div class="vk-sec-h"><span class="boss-plate">04</span>Tengiliður og skilmálar <small>vistast strax þegar reit er lokað</small><span class="vk-st" data-vk-notes-st></span></div><div class="vk-facts">'
        + fact('contact_name','Tengiliður','Nafn þess sem tekur við reikningum')
        + fact('contact_email','Netfang','netfang@fyrirtaeki.is')
        + fact('contact_phone','Sími','000 0000')
        + fact('invoice_email','Reikningspóstur','ef annað en netfang tengiliðar')
        + fact('kennitala','Kennitala', abending('kennitala', kt, '000000-0000'))
        + fact('heimilisfang','Heimilisfang', abending('heimilisfang', addr, 'Gata 4, 200 Bær'), true)
        + fact('payment_terms','Greiðslufrestur','t.d. 30 dagar')
        + pmSel
        + fact('retention_pct','Verktrygging %','t.d. 5')
      + '</div>' + pdHtml + '</div>'
      + '<div class="vk-sec"><div class="vk-sec-h"><span class="boss-plate">05</span>Minnispunktar <small>hvað var samið um, hver samþykkir reikninga, sérstök skilyrði</small></div>'
        + '<textarea class="vk-notes" data-vk-notes placeholder="Skrifaðu hér…">' + escapeHtml(i.general_notes || '') + '</textarea>'
        + '<div style="margin-top:8px;display:flex;align-items:center;gap:8px"><button type="button" class="boss-btn ivory" data-vk-savenotes>Vista minnispunkta</button><span class="vk-st" data-vk-notes-st2></span></div></div>'
      + umVerkidHtml(name, d, i, S);
    // 16.11.2026: póstur opnast í heild / „Sýna alla" — einn hlustari á hvern kassa (varinn gegn tvítengingu)
    if (!box.__vkPostur) { box.__vkPostur = true; box.addEventListener('click', e => {
      const o = e.target.closest('[data-vk-post]'); if (o) { const m = o.closest('.vk-mail'); const on = m.classList.toggle('opinn'); o.textContent = on ? '▴ Fela póstinn' : '▾ Sýna allan póstinn'; return; }
      const a = e.target.closest('[data-vk-allirpostar]'); if (a) { const l = box.querySelector('.vk-mails'); const on = !!l && l.classList.toggle('allir'); a.textContent = on ? 'Sýna færri' : a.dataset.texti; return; }
      const pl = e.target.closest('[data-vk-postleit]'); if (pl) { const o = (window.__bhOpna = window.__bhOpna || {});
        if (pl.dataset.kt) o.postleit_kt = pl.dataset.kt; else o.postleit_q = pl.dataset.nafn;
        try { window.state.ui.activeTab = 'postleit'; save({ nav: true }); render(); } catch (_) { location.hash = '#postleit'; } return; }
      const ns = e.target.closest('[data-vk-nyttsv]'); if (ns) { svBreyta = { greidandi: valinn || '' };
        if (vidmotLesa('vk_sv_falid', false)) vidmotSetja('vk_sv_falid', false);
        teiknaSamninga(); const sv = wrap.querySelector('#vk-sv'); if (sv) sv.scrollIntoView({ block: 'start', behavior: 'smooth' });
        const f = wrap.querySelector('[data-sv-form] [name=heiti]'); if (f) setTimeout(() => { try { f.focus({ preventScroll: true }); } catch (_) {} }, 400); }
    }); }
    // 13.12.2026: það sem bíður rukkunar — ósend drög (okkar + Payday-drög) og drög í bókun — efst í Reikningar-flipanum
    const pdDrog = krofur.filter(v => v.stada === 'drog' && !v.falid && Number(v.upphaed_total) > 0);
    const greiddir = krofur.filter(v => v.stada === 'greitt');
    const drogRod = (verk, man, klst, upp, takki, ath) => '<tr><td>' + verk + '</td><td>' + man + '</td><td class="n">' + klst + '</td><td class="n">' + vkMoney(upp) + '</td><td>' + (ath || '') + '</td><td>' + (takki || '') + '</td></tr>';
    const efnTakki = x => '<button class="vk-edit-btn" data-vk-open="' + escapeAttr(x.worksite_name) + '" data-vk-month="' + escapeAttr(x.work_month) + '" style="margin:0">📄 Efnislisti</button>';
    const osendHtml = (d.drog || []).map(x => drogRod(escapeHtml(x.worksite_name), vkMonth(x.work_month), x.hours ? vkKlst(x.hours) : '—', x.total_m_vsk, efnTakki(x), 'drög í kerfinu'))
      .concat(pdDrog.map(v => { const tvi = greiddir.find(g => Math.abs(Number(g.upphaed_total) - Number(v.upphaed_total)) <= 1);
        return drogRod(escapeHtml(v.worksite_match || '—'), '—', '—', v.upphaed_total, '', 'drög í Payday' + (tvi ? ' · <b style="color:#b5522a">⚠ sama upphæð og reikn. ' + escapeHtml(String(tvi.tilvisun || '')) + ' sem er greiddur — líklega tvítak í Payday</b>' : '')); })).join('');
    const bokHtml = (d.i_bokun || []).map(x => drogRod(escapeHtml(x.worksite_name), vkMonth(x.work_month), x.hours ? vkKlst(x.hours) : '—', x.total_m_vsk, efnTakki(x), 'sent bókara · engin krafa í Payday')).join('');
    const drogHaus = '<table class="vk-tv-tbl"><thead><tr><th>Verkstaður</th><th>Mánuður</th><th class="n">Klst</th><th class="n">Upphæð</th><th>Staða</th><th></th></tr></thead><tbody>';
    col.__vkDrogHtml = (osendHtml ? '<div class="vk-sec"><div class="vk-sec-h">Ósent <small>' + vkMoney(S.osent) + ' kr · ekki farið úr húsi</small></div>' + drogHaus + osendHtml + '</tbody></table></div>' : '')
      + (bokHtml ? '<div class="vk-sec"><div class="vk-sec-h">Í bókun <small>' + vkMoney(S.i_bokun) + ' kr · sent bókara, krafan ekki komin í Payday</small></div>' + drogHaus + bokHtml + '</tbody></table>'
        + '<div class="vk-muted" style="font-size:12px;margin-top:4px">Tengist sjálfkrafa þegar Payday-reikningur með sömu kennitölu og upphæð (±1 kr) kemur inn. Sé reikningurinn með annarri upphæð þarf að tengja handvirkt í Kröfu yfirliti.</div></div>' : '');
    wireDetail(name, box);
    buaFlipa(name, d, col);
  }

  // ---------- Flipar: Fjármál · Staðir & teikningar · Greining (20.10.2026) ----------
  // Agnar: „öflugt company profile … mikið um teikningavinnu og greiningar — helst nota sömu vélina, hún skrái bara á annan
  // stað". Slökkvitæki-prófíllinn (#company/<id>) og Greiningin (#greining/<heimilisfang>) eru felld inn með ?bh=1 (felur
  // skel appsins). Þetta er SAMA vélin — Teikning, Búnaðargreining og Greining vista í sömu töflur, á STAÐINN (fyrirtaeki)
  // sem er tengdur greiðandanum á kennitölu. Staður sem vantar er stofnaður hér (POST /api/verkkaupar {action:'stofna_stad'}).
  const SLOKK = 'https://slokkvitaeki.netlify.app';
  let opinnFlipi = 'uppgjor';
  function rammi(slod, titill){
    const f = document.createElement('iframe');
    f.className = 'vk-frame'; f.src = slod; f.title = titill;
    f.setAttribute('allow', 'clipboard-write; fullscreen');     // smíðaður fyrst þegar flipinn er opnaður — ekki lazy (lazy-iframe hleðst ekki fyrr en hann sést)
    return f;
  }
  function velduFlipa(col, nafn){
    if (!col.querySelector('#vk-pane-' + nafn)) nafn = 'uppgjor';
    opinnFlipi = nafn;
    col.querySelectorAll('[data-vk-tab]').forEach(b => { const on = b.dataset.vkTab === nafn; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    col.querySelectorAll('.vk-pane').forEach(p => { p.hidden = p.id !== 'vk-pane-' + nafn; });
    const p = col.querySelector('#vk-pane-' + nafn);
    if (p && p._opna && !p._opnad) { p._opnad = true; p._opna(); }      // rammar eru smíðaðir fyrst þegar flipinn er opnaður
  }
  // 15.12.2026 (Agnar: „bættu við plús svo ég geti tengt þá við sjálfur"): ＋ á reikningsröð í Uppgjöri — velja drögin (Efnislistann) og tengja við reikninginn.
  // Sama skrifleið og Gerð reikninga notar: POST /api/invoice-drafts { payday_invoice_id, status:'invoiced' }. Aðeins ótengd drög greiðandans eru boðin.
  function vkTengjaDrog(name, d, col, invId, tilv){
    const L = (d.uppgjor && d.uppgjor.otengd_drog) || [];
    const old = document.getElementById('vk-tengja-ov'); if (old) old.remove();
    const ov = document.createElement('div'); ov.id = 'vk-tengja-ov';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px';
    const rows = L.map(x => '<button type="button" class="vk-edit-btn" data-id="' + escapeAttr(String(x.id)) + '" style="display:block;width:100%;text-align:left;margin:0 0 6px">' + escapeHtml(x.worksite_name || '—') + ' · ' + escapeHtml(vkMonth(x.work_month)) + ' · ' + vkKlst(x.timar) + ' klst · ' + vkMoney(x.total_m_vsk) + ' kr <small>(' + escapeHtml(x.status || '') + ')</small></button>').join('');
    ov.innerHTML = '<div style="background:#fff;color:#1a1a1a;border-radius:12px;max-width:560px;width:100%;max-height:80vh;overflow:auto;padding:16px 18px;box-shadow:0 10px 40px rgba(0,0,0,.35)">'
      + '<div style="font-weight:700;font-size:16px;margin-bottom:4px">Tengja Efnislista við reikning ' + escapeHtml(String(tilv || '')) + '</div>'
      + '<div class="vk-muted" style="font-size:12.5px;margin-bottom:10px">Veldu drögin sem reikningurinn var gerður úr. Tímarnir og efnið koma þá í Rukkaðir tímar og Efnislista-takkinn á reikninginn.</div>'
      + (rows || '<div class="vk-muted">Engin ótengd drög hjá þessum greiðanda.</div>')
      + '<div data-st style="font-size:12.5px;margin:6px 0"></div><div style="text-align:right"><button type="button" class="vk-edit-btn" data-loka style="margin:0">Loka</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', async e => {
      if (e.target === ov || e.target.closest('[data-loka]')) { ov.remove(); return; }
      const b = e.target.closest('button[data-id]'); if (!b) return;
      const x = L.find(y => String(y.id) === b.dataset.id); if (!x) return;
      const st = ov.querySelector('[data-st]'); st.style.color = ''; st.textContent = 'Tengi…';
      try {
        const r = await fetch('/api/invoice-drafts', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin',
          body: JSON.stringify({ id: x.id, worksite_name: x.worksite_name, work_month: x.work_month, payday_invoice_id: invId, status: 'invoiced', updated_by: 'Uppgjör ＋ Tengja (handvirkt)' }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
        const r2 = await fetch('/api/verkkaupar?name=' + encodeURIComponent(name), { cache: 'no-store' }); const nd = await r2.json();
        if (r2.ok && !nd.error) { VKDETAIL[name] = nd; buaFlipa(name, nd, col); }
        ov.remove();
      } catch (err) { st.style.color = '#b42318'; st.textContent = 'Tókst ekki: ' + (err.message || err); }
    });
  }
  function buaFlipa(name, d, col){
    const stadir = d.stadir || [], vh = d.verkstadir_heimili || [], info = d.info || {}, VSV = window.BhVerkstadur;
    // 03.11.2026 (Agnar: „er ekki hægt að láta greininguna geyma fyrirtækið bara í brunahólf, þau sem eru þarna"): verkstaðir greiðandans
    // eru fyrsta efnið — verðskrá, kort og drög. Mynd, heimilisfang, húsupplýsingar og teikningar (skjalasafn + Ajour) búa í verkstadur_info
    // í Brunahólfi; enginn staður í Slökkvitæki þarf til. Staðir í Slökkvitæki (tæki, þjónusta) birtast fyrir neðan ef þeir eru til.
    const wsAll = [...new Set([...(hopar()[name] || []).map(w => w.worksite_name), ...vh.map(x => x.worksite_name), ...(d.drog || []).map(x => x.worksite_name)].filter(Boolean))];
    const tn = col.querySelector('[data-vk-tab="stadir"] .n'); if (tn) tn.textContent = String(wsAll.length + stadir.length);
    // ---------- Uppgjör-flipi (09.12.2026) ----------
    // Agnar 09.12: „fara vel yfir allt í Brunahólf reikningunum og skrá inn í hvert fyrirtæki: hreyfingarlista, afrit af
    // reikningum, heildar Tímaveru-tíma, rukkaða tíma, rukkaðan efniskostnað og kostnaðarreikninga frá Redder." Gögnin koma
    // úr d.uppgjor (verkkaupar.js, reiknað lifandi: Payday · bankinn úr Bókhaldi · drög · Tímavera · Redder). Aðeins lestur.
    const pu = col.querySelector('#vk-pane-uppgjor');
    if (pu) {
      const U = d.uppgjor;
      const utn = col.querySelector('[data-vk-tab="uppgjor"] .n');
      if (!U || U.villa) {
        pu.innerHTML = '<div class="vk-sec vk-muted" style="border-top:0">Uppgjör náðist ekki' + (U && U.villa ? ': ' + escapeHtml(U.villa) : '') + '</div>' + (col.__vkDrogHtml || '');
        if (utn) utn.textContent = '';
        pu.querySelectorAll('[data-vk-open]').forEach(b => b.addEventListener('click', () => { if (typeof grOpenWorksite === 'function') grOpenWorksite(b.dataset.vkOpen, b.dataset.vkMonth); }));
      }
      else {
        const S = U.samtals || {};
        if (utn) utn.textContent = String(S.reikningar_n || 0);
        const kpi = (cls, l, v, sub) => '<div class="boss-kpi ' + cls + '"><div class="k-label">' + l + '</div><div class="k-num">' + v + '</div>' + (sub ? '<div class="k-sub">' + sub + '</div>' : '') + '</div>';
        const dmy = s => s ? vkDate(s) : '—';
        const kpis = [
          kpi('', 'Reikningsfært', vkMoney(S.reikningsfaert) + ' kr', (S.reikningar_n || 0) + ' reikningar · ' + vkMoney(S.reikningsfaert_net) + ' án vsk'),
          kpi('greitt', 'Greitt', vkMoney(S.greitt) + ' kr', S.payday_urelt ? '⚠ ' + S.payday_urelt + ' greitt í banka, ógreitt í Payday' : 'Payday + banki'),
          kpi('ogreitt', 'Ógreitt', vkMoney(S.ogreitt) + ' kr', [S.ogreitt_falid ? '+ ' + vkMoney(S.ogreitt_falid) + ' kr falið í Kröfu yfirliti' : '', S.oparad_innborgun ? 'ópöruð innborgun ' + vkMoney(S.oparad_innborgun) + ' kr' : ''].filter(Boolean).join(' · ')),
          kpi('', 'Tímavera', vkKlst(S.timavera_klst) + ' klst', vkKlst(S.timavera_klst_i_ar) + ' klst árið ' + S.timavera_ar),
          kpi('', 'Rukkaðir tímar', vkKlst(S.rukkadir_klst) + ' klst', S.reikningar_an_draga ? S.reikningar_an_draga + ' reikn. án draga (tímar óþekktir)' : 'úr drögum reikninganna'),
          kpi('', 'Rukkað efni', vkMoney(S.rukkad_efni) + ' kr', 'án vsk · úr drögum'),
          kpi('', 'Redder kostnaður', vkMoney(S.redder_an_vsk) + ' kr', (S.redder_n || 0) + ' reikn. · endurrukkað ' + vkMoney(S.redder_endurrukkad) + ' kr'),
        ].join('');
        const R = U.reikningar || [];
        const greiddCell = r => r.upphaed < 0 ? '<td class="vk-muted">kredit</td>'
          : r.banki ? '<td class="ok">✓ banki ' + dmy(r.banki.dags) + (r.payday_urelt ? ' <small>(Payday: ógreitt)</small>' : '') + '</td>'
          : r.greitt ? '<td class="ok">✓ Payday ' + dmy(r.payday_greitt) + '</td>'
          : r.falid ? '<td class="vk-muted">ógreitt · falið <small>(telst ekki)</small></td>'
          : '<td class="warn">⚠ ógreitt' + (r.gjalddagi ? ' <small>gjd. ' + dmy(r.gjalddagi) + '</small>' : '') + '</td>';
        const rRows = R.map(r => '<tr><td>' + dmy(r.utgafudagur) + '</td><td>' + escapeHtml(r.tilvisun || '—') + '</td><td>' + escapeHtml(r.verkstadur || '—') + '</td>'
          + '<td class="n">' + vkMoney(r.upphaed) + '</td>' + greiddCell(r)
          + '<td class="n">' + (r.drog ? vkKlst(r.drog.timar) + (r.drog.timar_aaetlad ? '*' : '') : '—') + '</td><td class="n">' + (r.drog && r.drog.efni ? vkMoney(r.drog.efni) : '—') + '</td>'
          + '<td>' + (() => {   // 11.12.2026: afrit úr okkar geymslu (payday_skjol) fyrst, annars beint úr Payday; 📎 = fylgiskjöl (Efnislisti o.fl.)
            const sk = r.skjol || [], rk = sk.find(x => x.tegund === 'reikningur'), fy = sk.filter(x => x.tegund === 'fylgiskjal');
            const af = rk ? rk.url : r.pdf;
            return (af ? '<a class="vk-pdf" href="' + escapeAttr(af) + '" target="_blank" rel="noopener">📄 Afrit</a>' : '')
              + (r.drog && r.drog.verkstadur && r.drog.manudur ? ' <button class="vk-edit-btn" data-vk-open="' + escapeAttr(r.drog.verkstadur) + '" data-vk-month="' + escapeAttr(r.drog.manudur) + '" style="margin:0" title="' + (fy.length ? 'Opnar ritilinn (Gerð reikninga) — býr til NÝTT skjal úr drögunum. Upprunalega PDF-ið er 📎 hér til hægri.' : 'Efnislistinn sem reikningurinn var gerður úr') + '">' + (fy.length ? '✎ Ritill' : '📄 Efnislisti') + '</button>' : '')
              + (!r.drog && r.upphaed > 0 && r.source === 'payday' && Number(r.id) > 0 ? ' <button class="vk-edit-btn" data-vk-tengja="' + escapeAttr(String(r.id)) + '" data-vk-tilv="' + escapeAttr(r.tilvisun || '') + '" style="margin:0" title="Tengja Efnislista (drög) við þennan reikning">＋ Efnislisti</button>' : '')
              + fy.map(x => ' <a class="vk-pdf" href="' + escapeAttr(x.url) + '" target="_blank" rel="noopener" title="' + escapeAttr(x.nafn || 'Fylgiskjal') + '">📎 ' + escapeHtml(String(x.nafn || 'Fylgiskjal').replace(/\.[a-z0-9]+$/i, '').slice(0, 28)) + '</a>').join('');
          })() + '</td></tr>').join('');
        const H = U.hreyfingar || [];
        // 14.12.2026 (Agnar: „inn í hverjum company profile" — sama ársía og Hreyfingaryfirlit bókhaldsins):
        // allt H er þegar sótt (ekkert nýtt netkall); ársían síar og reiknar stöðu við áramót í vafranum.
        const vkHreyfAr = (ar) => {
          const rs = ar ? H.filter(h => String(h.dags || '').slice(0, 4) === ar) : H;
          const opning = ar ? (H.filter(h => String(h.dags || '').slice(0, 4) < ar).slice(-1)[0] || null) : null;
          return { rows: rs, opening: opning ? opning.stada : 0, hasOpening: !!ar };
        };
        const vkHreyfRowsHtml = h => '<tr><td>' + dmy(h.dags) + '</td><td>' + escapeHtml(h.texti) + (h.pdf ? ' <a class="vk-pdf" href="' + escapeAttr(h.pdf) + '" target="_blank" rel="noopener">📄</a>' : '') + '</td>'
          + '<td class="n">' + (h.debet ? vkMoney(h.debet) : '') + '</td><td class="n">' + (h.kredit ? vkMoney(h.kredit) : '') + '</td><td class="n">' + vkMoney(h.stada) + '</td></tr>';
        const vkHreyfArList = [...new Set(H.map(h => String(h.dags || '').slice(0, 4)).filter(y => /^\d{4}$/.test(y)))].sort().reverse();
        // 16.12.2026 (Agnar: „Hreyfingarlistar oft ekki allir, vill allann hreyfingalistann"): sjálfgefið ALLT — áður aðeins yfirstandandi
        // ár, svo eldri færslur sáust ekki nema ársían væri færð. Ársían er áfram til staðar.
        const vkHreyfDefAr = '';
        const vkHreyfSelOpts = '<option value=""' + (vkHreyfDefAr === '' ? ' selected' : '') + '>Allt (síðan byrjun)</option>'
          + vkHreyfArList.map(y => '<option value="' + y + '"' + (y === vkHreyfDefAr ? ' selected' : '') + '>' + y + '</option>').join('');
        const vkHreyfInit = vkHreyfAr(vkHreyfDefAr);
        const hRows = vkHreyfInit.rows.map(vkHreyfRowsHtml).join('');
        const E = (d.efni && d.efni.listi) || [];
        const eRows = E.map(x => '<tr><td>' + dmy(x.dags) + '</td><td>' + escapeHtml(x.nr || '—') + '</td><td>' + escapeHtml(x.verkstadur || '—') + '</td><td class="n">' + vkMoney(x.an_vsk) + '</td><td class="n">' + (x.endurrukkad ? vkMoney(x.endurrukkad) : '—') + '</td><td>' + (x.afrit ? '<a class="vk-pdf" href="' + escapeAttr(x.afrit) + '" target="_blank" rel="noopener">📄 Afrit</a>' : '') + '</td></tr>').join('');
        // 16.12.2026 (Agnar: „Finna alla efnislista"): allir efnislistar greiðandans á einum stað (verkkaupar.js uppgjor.efnislistar)
        const EL = U.efnislistar || [];
        const elRows = EL.map(x => '<tr><td>' + escapeHtml(vkMonth(x.manudur) || '—') + '</td><td>' + escapeHtml(x.verkstadur || '—') + '</td><td>' + escapeHtml(x.tegund || '') + (x.reikn ? ' <small>' + escapeHtml(x.reikn) + '</small>' : '') + '</td><td>'
          + (x.url ? '<a class="vk-pdf" href="' + escapeAttr(x.url) + '" target="_blank" rel="noopener">📄 ' + escapeHtml(x.nafn) + '</a>'
            : x.ritill ? '<button class="vk-edit-btn" data-vk-open="' + escapeAttr(x.verkstadur) + '" data-vk-month="' + escapeAttr(x.manudur) + '" style="margin:0">✎ Ritill</button> <small>' + escapeHtml(x.nafn) + '</small>'
            : escapeHtml(x.nafn) + ' <small class="vk-muted">(skráin fannst ekki)</small>') + '</td></tr>').join('');
        const K = d.kostnadur || [];
        const kRows = K.map(k => '<tr><td>' + dmy(k.dags) + '</td><td>' + escapeHtml(k.seljandi || '—') + '</td><td>' + escapeHtml(k.reikningsnr || '—') + '</td><td class="n">' + vkMoney(k.upphaed) + '</td></tr>').join('');
        pu.innerHTML = '<div class="vk-sec" style="border-top:0"><div class="vk-tv-sum">' + kpis + '</div>'
          + '<div class="vk-muted" style="font-size:12px;margin:4px 0 0">Reiknað lifandi úr Payday, bankanum (Bókhald' + (U.banki_til ? ', nær til ' + dmy(U.banki_til) : '') + '), drögum, Tímaveru og Redder. Greitt = Payday segir greitt EÐA greiðsla fannst í banka (kt + upphæð). * = tímar áætlaðir úr Tímaveru-stöðu við vistun draga.</div></div>'
          + (col.__vkDrogHtml || '')
          + '<div class="vk-sec"><div class="vk-sec-h">Reikningar <small>' + R.length + ' · nýjast efst · 📄 afrit reiknings · 📎 fylgiskjöl úr Payday (Efnislisti o.fl.)</small></div>'
          + (R.length ? '<div class="vk-up-scroll"><table class="vk-tv-tbl"><thead><tr><th>Dags.</th><th>Nr.</th><th>Verkstaður</th><th class="n">Upphæð</th><th>Greitt</th><th class="n">Tímar</th><th class="n">Efni</th><th></th></tr></thead><tbody>' + rRows + '</tbody></table></div>' : '<div class="vk-muted">Engir reikningar á þessa kennitölu.</div>') + '</div>'
          + '<div class="vk-sec" data-vk-efl><details class="vk-up-det" open><summary>Efnislistar <small>' + (U.efnislistar_villa ? 'náðust ekki — opnaðu prófílinn aftur' : EL.length + ' skjöl · vistuð PDF, fylgiskjöl úr Payday og drög · nýjast efst') + '</small></summary>'
          + (EL.length ? '<div class="vk-up-scroll vk-hreyf-scroll"><table class="vk-tv-tbl vk-efl-tbl"><thead><tr><th>Mánuður</th><th>Verkstaður</th><th>Tegund</th><th>Skjal</th></tr></thead><tbody>' + elRows + '</tbody></table></div>' : '<div class="vk-muted">Enginn efnislisti fannst á verkstöðum greiðandans.</div>') + '</details></div>'
          + '<div class="vk-sec"><details class="vk-up-det" open><summary id="vk-hreyf-sum">Hreyfingarlisti <small id="vk-hreyf-meta">' + vkHreyfInit.rows.length + ' færslur · staða ' + vkMoney(vkHreyfInit.rows.length ? vkHreyfInit.rows[vkHreyfInit.rows.length - 1].stada : vkHreyfInit.opening) + ' kr</small>'
          + '<select id="vk-hreyf-ar" style="float:right;margin:0 0 0 10px;font:inherit;font-size:12.5px;padding:3px 7px;border:1px solid var(--line,#d8d2c4);border-radius:6px">' + vkHreyfSelOpts + '</select></summary>'
          + '<div id="vk-hreyf-body">' + (vkHreyfInit.rows.length || vkHreyfInit.hasOpening ? '<div class="vk-up-scroll vk-hreyf-scroll"><table class="vk-tv-tbl vk-hreyf-tbl"><thead><tr><th>Dags.</th><th>Skýring</th><th class="n">Debet</th><th class="n">Kredit</th><th class="n">Staða</th></tr></thead><tbody>'
            + (vkHreyfInit.hasOpening && vkHreyfInit.opening ? '<tr style="opacity:.7;font-style:italic"><td></td><td>Staða í upphafi árs</td><td></td><td></td><td class="n">' + vkMoney(vkHreyfInit.opening) + '</td></tr>' : '')
            + hRows + '</tbody></table></div>' : '<div class="vk-muted">Engar hreyfingar.</div>') + '</div>'
          + '<div class="vk-muted" style="font-size:12px;margin-top:4px">Fullt hreyfingaryfirlit bókhaldsins: „📒 Hreyfingar" efst í prófílnum.</div></details></div>'
          + '<div class="vk-sec"><details class="vk-up-det"' + (E.length ? ' open' : '') + '><summary>Kostnaðarreikningar frá Redder <small>' + E.length + ' reikn. · ' + vkMoney(S.redder_an_vsk) + ' kr án vsk · endurrukkað ' + vkMoney(S.redder_endurrukkad) + ' kr</small></summary>'
          + (E.length ? '<div class="vk-up-scroll"><table class="vk-tv-tbl"><thead><tr><th>Dags.</th><th>Nr.</th><th>Verkstaður</th><th class="n">Án vsk</th><th class="n">Endurrukkað</th><th></th></tr></thead><tbody>' + eRows + '</tbody></table></div>' : '<div class="vk-muted">Engir Redder-reikningar paraðir við verkstaði greiðandans.</div>') + '</details></div>'
          + (K.length ? '<div class="vk-sec"><details class="vk-up-det"><summary>Aðrir kostnaðarreikningar <small>' + K.length + ' · ' + vkMoney(S.kostnadur) + ' kr</small></summary><table class="vk-tv-tbl"><thead><tr><th>Dags.</th><th>Seljandi</th><th>Nr.</th><th class="n">Upphæð</th></tr></thead><tbody>' + kRows + '</tbody></table></details></div>' : '');
        pu.querySelectorAll('[data-vk-open]').forEach(b => b.addEventListener('click', () => { if (typeof grOpenWorksite === 'function') grOpenWorksite(b.dataset.vkOpen, b.dataset.vkMonth); }));
        pu.querySelectorAll('[data-vk-tengja]').forEach(b => b.addEventListener('click', () => vkTengjaDrog(name, d, col, Number(b.dataset.vkTengja), b.dataset.vkTilv)));
        // Ársían á Hreyfingarlistanum (14.12.2026) — allt H er þegar sótt, síað og endurteiknað hér, ekkert nýtt netkall.
        const vkHreyfSel = pu.querySelector('#vk-hreyf-ar');
        if (vkHreyfSel) {
          vkHreyfSel.addEventListener('click', e => e.stopPropagation());
          vkHreyfSel.addEventListener('change', () => {
            const ar = vkHreyfSel.value;
            const { rows, opening, hasOpening } = vkHreyfAr(ar);
            const body = pu.querySelector('#vk-hreyf-body');
            body.innerHTML = (rows.length || hasOpening) ? '<div class="vk-up-scroll vk-hreyf-scroll"><table class="vk-tv-tbl vk-hreyf-tbl"><thead><tr><th>Dags.</th><th>Skýring</th><th class="n">Debet</th><th class="n">Kredit</th><th class="n">Staða</th></tr></thead><tbody>'
              + (hasOpening && opening ? '<tr style="opacity:.7;font-style:italic"><td></td><td>Staða í upphafi árs</td><td></td><td></td><td class="n">' + vkMoney(opening) + '</td></tr>' : '')
              + rows.map(vkHreyfRowsHtml).join('') + '</tbody></table></div>' : '<div class="vk-muted">Engar hreyfingar.</div>';
            const meta = pu.querySelector('#vk-hreyf-meta');
            if (meta) meta.textContent = rows.length + ' færslur · staða ' + vkMoney(rows.length ? rows[rows.length - 1].stada : opening) + ' kr';
          });
        }
      }
    }
    // ---------- Tímar-flipi: Tímavera ÞESSA greiðanda (heildargreiningin er á síðunni Tímagreining síðan 13.12.2026) ----------
    const pt = col.querySelector('#vk-pane-timavera');
    // 10.12.2026 (Agnar: „hvar er tímaveru samantektin"): samantekt ÞESSA greiðanda efst í flipanum — úr d.timavera (verkkaupar.js:
    // timavera_entries paraðar við verkstaði hans gegnum project_aliases). Hrái ótengdi 2026-listinn og síurnar koma fyrir neðan.
    const tvSam = (() => {
      const T = d.timavera || {}, tot = T.totals || {};
      if (!tot.entries) return '<div class="vk-sec" style="border-top:0"><div class="vk-sec-h">Tímavera-samantekt — ' + escapeHtml(name) + '</div><div class="vk-muted">Engin Tímaveru-skráning á verkstaði þessa greiðanda (parað gegnum verkheiti og project_aliases — liggi tímarnir undir öðru verkheiti vantar alias).</div></div>';
      const by = T.byWorksite || [], be = T.byEmployee || [], bm = T.byMonth || [];
      const arNu = String(new Date().getFullYear());
      const kAr = Math.round(bm.filter(m => String(m.month).startsWith(arNu)).reduce((a, m) => a + (Number(m.hours) || 0), 0) * 10) / 10;
      const rs = [...new Set(by.map(w => w.rate))];
      const kp = [['', 'Heildartímar', vkKlst(tot.hours) + ' klst', tot.entries + ' færslur · ' + vkKlst(kAr) + ' klst árið ' + arNu],
        ['vk-tv-kpi', 'Virði á taxta', vkMoney(tot.worth) + ' kr', 'tímar × dagvinnutaxti, án vsk'],
        ['', 'Tímaverð', rs.length === 1 ? fmtKr(rs[0]) + ' kr/klst' : rs.length ? 'mismunandi' : '—', rs.length > 1 ? rs.map(r => fmtKr(r)).join(' · ') : 'dagvinna']]
        .map(k => '<div class="boss-kpi ' + k[0] + '"><div class="k-label">' + k[1] + '</div><div class="k-num">' + k[2] + '</div><div class="k-sub">' + k[3] + '</div></div>').join('');
      const tbl = (h, rows) => '<table class="vk-tv-tbl"><thead><tr>' + h + '</tr></thead><tbody>' + rows + '</tbody></table>';
      const ws = tbl('<th>Verkstaður</th><th class="n">Klst</th><th class="n">Taxti</th><th class="n">Virði</th>',
        by.map(w => '<tr><td>' + escapeHtml(w.worksite) + '</td><td class="n">' + vkKlst(w.hours) + '</td><td class="n">' + fmtKr(w.rate) + '</td><td class="n">' + vkMoney(w.worth) + '</td></tr>').join('')
        + '<tr style="font-weight:700"><td>Alls</td><td class="n">' + vkKlst(tot.hours) + '</td><td></td><td class="n">' + vkMoney(tot.worth) + '</td></tr>');
      const em = tbl('<th>Starfsmaður</th><th class="n">Klst</th><th class="n">Virði</th>', be.map(e => '<tr><td>' + escapeHtml(e.employee) + '</td><td class="n">' + vkKlst(e.hours) + '</td><td class="n">' + vkMoney(e.worth) + '</td></tr>').join(''));
      const mo = tbl('<th>Mánuður</th><th class="n">Klst</th><th class="n">Virði</th>', bm.map(m => '<tr><td>' + vkMonth(m.month) + '</td><td class="n">' + vkKlst(m.hours) + '</td><td class="n">' + vkMoney(m.worth) + '</td></tr>').join(''));
      return '<div class="vk-sec" style="border-top:0"><div class="vk-sec-h">Tímavera-samantekt — ' + escapeHtml(name) + ' <small>allir tímar á verkstaði greiðandans</small></div>'
        + '<div class="vk-tv-sum">' + kp + '</div>' + ws
        + '<details class="vk-up-det" style="margin-top:10px"><summary>Per starfsmaður <small>(' + be.length + ')</small></summary>' + em + '</details>'
        + '<details class="vk-up-det"><summary>Per mánuður <small>(' + bm.length + ')</small></summary>' + mo + '</details></div>';
    })();
    // 13.12.2026 (Agnar: „alllt tímaveru greiningardótið er þar innnaní, það á að vera sér page, Tímagreiningin"): ótengdi
    // 2026-listinn, frávikin og „Rukkað vs Tímavera" fluttu á eigin síðu (flipinn timagreining, js/timagreining.js). Hér stendur
    // aðeins það sem er um ÞENNAN greiðanda.
    if (pt) {
      pt.innerHTML = tvSam + '<div class="vk-sec"><button type="button" class="boss-btn ivory" data-vk-tg>Opna Tímagreiningu</button>'
        + ' <span class="vk-muted" style="font-size:12px">öll Tímavera, frávik og „gleymt að rukka?" fyrir alla verkstaði</span></div>';
      const tgb = pt.querySelector('[data-vk-tg]');
      if (tgb) tgb.addEventListener('click', () => { try { window.state.ui.activeTab = 'timagreining'; save({ nav: true }); render(); } catch (_) { location.hash = '#timagreining'; } });
    }
    const ps = col.querySelector('#vk-pane-stadir'), pg = col.querySelector('#vk-pane-greining');
    if (!ps || !pg) return;
    const heimiliA = (stadir.find(s => s.heimilisfang) || {}).heimilisfang || (vh.find(x => x.heimilisfang) || {}).heimilisfang || info.heimilisfang || '';
    // — Staðir & teikningar —
    let grSyna = null;   // sett í Greiningar-hlutanum hér að neðan: smellur á verkstaðarspjald opnar hann þar
    const kortTexti = (w) => { const r = VSV && VSV.info ? VSV.info(w) : null; return escapeHtml((r && r.heimilisfang) || 'heimilisfang óskráð'); };
    ps.innerHTML = (wsAll.length && VSV
        ? '<div class="vk-sec" style="border-top:0"><div class="vk-sec-h">Verkstaðir <small>geymt í Brunahólfi — mynd, heimilisfang, teikningar og Ajour · smelltu til að opna</small></div><div class="vk-vs-grid">'
          + wsAll.map(w => '<div class="vk-vs-kort" role="button" tabindex="0" data-vk-vskort="' + escapeAttr(w) + '">' + VSV.smamynd(w, w) + '<b>' + escapeHtml(w) + '</b><small data-vk-vsadr>' + kortTexti(w) + '</small></div>').join('') + '</div></div>'
        : '')
      + (stadir.length
        ? (wsAll.length && VSV ? '<div class="vk-sec"><div class="vk-sec-h">Staðir í Slökkvitæki <small>tæki, þjónusta, skýrslur</small></div></div>' : '') + '<div data-vk-stadir></div>'
        : '<div class="vk-sec"><details class="vk-stofna-d"' + (wsAll.length && VSV ? '' : ' open') + '><summary>Stofna líka stað í Slökkvitæki <small>aðeins ef skrá á tæki eða þjónustu þar</small></summary><div data-vk-stofna-box></div></details></div>');
    const opnaKort = (k) => { if (!k || !grSyna) return; pg._opnad = true; velduFlipa(col, 'greining'); grSyna(k.dataset.vkVskort); };
    ps.addEventListener('click', e => opnaKort(e.target.closest('[data-vk-vskort]')));
    ps.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const k = e.target.closest('[data-vk-vskort]'); if (k) { e.preventDefault(); opnaKort(k); } } });
    if (vsLofor) vsLofor.then(() => ps.querySelectorAll('[data-vk-vskort]').forEach(k => { const s = k.querySelector('[data-vk-vsadr]'); if (s) s.innerHTML = kortTexti(k.dataset.vkVskort); }));
    if (stadir.length) {
      ps.querySelector('[data-vk-stadir]').innerHTML = '<div class="vk-frame-bar" data-vk-bar></div><div data-vk-ram></div>';
      const bar = ps.querySelector('[data-vk-bar]'), ram = ps.querySelector('[data-vk-ram]');
      const sjaStad = (id) => {
        const s = stadir.find(x => x.id === id) || stadir[0];
        bar.innerHTML = stadir.map(x => '<button type="button" class="vk-chip' + (x.id === s.id ? ' on' : '') + '" data-vk-stadur="' + x.id + '">' + escapeHtml(x.nafn || ('Staður ' + x.id))
          + (x.heimilisfang ? '<small>' + escapeHtml(x.heimilisfang) + '</small>' : '') + '<em>' + (x.teikning ? '🗺' : '') + (x.greining ? '🔎' : '') + '</em></button>').join('')
          + '<span style="flex:1"></span><a class="boss-btn ivory" target="_blank" rel="noopener" href="' + SLOKK + '/#company/' + s.id + '">↗ Opna í Slökkvitæki</a>';
        ram.innerHTML = ''; ram.appendChild(rammi(SLOKK + '/?bh=1#company/' + s.id, 'Slökkvitæki — ' + (s.nafn || s.id)));
      };
      bar.addEventListener('click', e => { const b = e.target.closest('[data-vk-stadur]'); if (b) sjaStad(+b.dataset.vkStadur); });
      ps._opna = () => sjaStad(stadir[0].id);
    } else {
      const wsn = vh.length === 1 ? vh[0].worksite_name : '';
      const nafnA = wsn ? name + ' — ' + wsn : name;
      // 31.10.2026 (úttekt): án kennitölu bjó „Stofna stað" til kennitölulausa röð sem loadDetail finnur ekki aftur, svo
      // takkinn birtist á ný og hver smellur bætti við tvífara (25 af 41 greiðanda voru kt-lausir). Þjónninn hafnar nú tómri
      // kt (400); hér er sagt hvað vantar í stað takka sem getur ekki gert það sem hann segist gera.
      const ktStofna = kennitalaFyrir(name, info) || d.kt || '';
      const ktTilStadar = String(ktStofna).replace(/\D/g, '').length === 10;
      ps.querySelector('[data-vk-stofna-box]').innerHTML = '<div class="vk-stofna">'
        + '<p class="vk-muted">' + (wsAll.length ? 'Verkstaðirnir hér að ofan duga fyrir mynd, heimilisfang og teikningar — þeir búa í Brunahólfi. ' : 'Enginn verkstaður er skráður á greiðandann — bættu við verkstað (＋ Verkstaður) svo mynd og teikningar geymist í Brunahólfi. ')
          + 'Staður í Slökkvitæki þarf aðeins ef skrá á tæki, þjónustu eða búnaðargreiningu þar.</p>'
        + (vh.length ? '<div class="vk-frame-bar" style="padding:0 0 12px"><span class="vk-cap">Verkstaður</span>' + vh.map(x => '<button type="button" class="vk-chip" data-vk-vh="' + escapeAttr(x.worksite_name) + '" data-vk-vha="' + escapeAttr(x.heimilisfang || '') + '">' + escapeHtml(x.worksite_name) + '</button>').join('') + '</div>' : '')
        + '<div class="vk-facts"><div class="vk-fact"><label>Nafn staðar</label><input data-vk-sn value="' + escapeAttr(nafnA) + '"></div>'
        + '<div class="vk-fact wide"><label>Heimilisfang (með póstnúmeri)</label><input data-vk-sh value="' + escapeAttr(heimiliA) + '" placeholder="Gata 4, 200 Bær"></div></div>'
        + (ktTilStadar
          ? '<div style="margin-top:12px;display:flex;align-items:center;gap:10px"><button type="button" class="boss-btn ivory" data-vk-stofna>＋ Stofna stað í Slökkvitæki</button><span class="vk-st" data-vk-stofna-st></span></div></div>'
          : '<div class="vk-muted" style="margin-top:12px">Kennitölu greiðandans vantar — skráðu hana í Fjármál-flipanum fyrst. Staðurinn er tengdur greiðandanum á kennitölu, og án hennar finnst hann ekki aftur.</div></div>');
      const btn = ps.querySelector('[data-vk-stofna]'), st = ps.querySelector('[data-vk-stofna-st]');
      ps.querySelectorAll('[data-vk-vh]').forEach(c => c.addEventListener('click', () => {
        ps.querySelector('[data-vk-sn]').value = name + ' — ' + c.dataset.vkVh;
        const hi = ps.querySelector('[data-vk-sh]'); hi.value = c.dataset.vkVha || (c.dataset.vkVh + ', '); hi.focus();
      }));
      if (btn) btn.addEventListener('click', async () => {
        const nafn = ps.querySelector('[data-vk-sn]').value.trim(), heimili = ps.querySelector('[data-vk-sh]').value.trim();
        if (!nafn) { st.textContent = '✗ nafn vantar'; st.style.color = '#b5522a'; return; }
        if (!/\d{3}/.test(heimili)) { st.textContent = '✗ heimilisfang með póstnúmeri vantar'; st.style.color = '#b5522a'; return; }
        if (!confirm('Stofna stað „' + nafn + '" (' + heimili + ') í Slökkvitæki undir ' + name + '?')) return;
        btn.disabled = true; st.textContent = '⏳'; st.style.color = '';
        try {
          const r = await fetch('/api/verkkaupar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'stofna_stad', customer_name: name, nafn, heimilisfang: heimili, kennitala: ktStofna }) });
          const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
          delete VKDETAIL[name]; if (VKSUMS[name]) VKSUMS[name].stadir = Math.max(1, (VKSUMS[name].stadir || 0));
          await velja(name, { flipi: 'stadir' });
        } catch (e) { st.textContent = '✗ ' + (e.message || e); st.style.color = '#b5522a'; btn.disabled = false; }
      });
    }
    // — Greining · verkstaðirnir (02.11.2026, Agnar: „setja húsnæðin í greiningu þarna, en ekki slökkvitækjagreiningu, heldur
    // aðalega að fá góðar teikningar, eða teikningarnar úr Ajour"). Sami panill og glugginn í Kröfu yfirliti (js/verkstadur.js):
    // mynd, heimilisfang, Ajour-vinnuteikningar og teikningar úr skjalasafni/kortasjá. Greining fasteignar í Slökkvitæki er
    // aðeins tengill. Greiðandi án verkstaðar fær gamla heimilisfangs-Greininguna hér að neðan.
    const wsl = wsAll;   // 03.11.2026: allir verkstaðir greiðandans (verðskrá + kort + drög), ekki aðeins kortið
    if (wsl.length && window.BhVerkstadur) {
      pg.innerHTML = '<div class="vk-gr-ws"><span class="vk-cap">Verkstaður</span>' + wsl.map(w => '<button type="button" class="vk-chip" data-vk-grws="' + escapeAttr(w) + '">' + escapeHtml(w) + '</button>').join('')
        + '<span style="flex:1"></span><a class="boss-btn ivory" data-vk-gut target="_blank" rel="noopener" href="' + SLOKK + '/#greining/' + encodeURIComponent(heimiliA) + '"' + (heimiliA ? '' : ' hidden') + '>↗ Greining fasteignar í Slökkvitæki</a></div><div class="vk-gr-panel" data-vk-grp></div>';
      const panel = pg.querySelector('[data-vk-grp]');
      const syna = (w) => {
        pg.querySelectorAll('[data-vk-grws]').forEach(b => b.classList.toggle('on', b.dataset.vkGrws === w));
        window.BhVerkstadur.teikna(panel, w, { innfellt: true });
      };
      pg.querySelector('.vk-gr-ws').addEventListener('click', e => { const b = e.target.closest('[data-vk-grws]'); if (b) syna(b.dataset.vkGrws); });
      pg._opna = () => syna(wsl[0]);
      grSyna = syna;
      velduFlipa(col, opinnFlipi);
      return;
    }
    // — Greining (Greining fasteignar fyrir heimilisfang) —
    pg.innerHTML = '<div class="vk-frame-bar"><span class="vk-cap">Heimilisfang</span><input data-vk-gaddr type="text" placeholder="Gata 4, 200 Bær" value="' + escapeAttr(heimiliA) + '">'
      + '<button type="button" class="boss-btn ivory" data-vk-greina>🔎 Greina</button><a class="boss-btn ivory" data-vk-gut target="_blank" rel="noopener" hidden>↗ Opna í Slökkvitæki</a></div><div data-vk-gram></div>';
    const inp = pg.querySelector('[data-vk-gaddr]'), gram = pg.querySelector('[data-vk-gram]'), lnk = pg.querySelector('[data-vk-gut]');
    const greina = () => {
      const a = inp.value.trim(); if (!a) { inp.focus(); return; }
      lnk.href = SLOKK + '/#greining/' + encodeURIComponent(a); lnk.hidden = false;
      gram.innerHTML = ''; gram.appendChild(rammi(SLOKK + '/?bh=1#greining/' + encodeURIComponent(a), 'Greining — ' + a));
    };
    pg.querySelector('[data-vk-greina]').addEventListener('click', greina);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') greina(); });
    pg._opna = () => { if (inp.value.trim()) greina(); };
    velduFlipa(col, opinnFlipi);      // flipinn sem notandinn valdi áður en gögnin komu
  }

  function wireDetail(name, box){
    const saveInfo = async (patch, st) => {
      try {
        const r = await fetch('/api/verkkaupar', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(Object.assign({ customer_name: name }, patch)) });
        const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
        if (VKDETAIL[name]) { VKDETAIL[name].info = j.info || Object.assign({}, VKDETAIL[name].info, patch);
          // netfang/kennitala breyta samskiptum, stöðum og hvort greiðandinn sést í listanum → sótt aftur við næstu opnun
          if (['contact_email','invoice_email','kennitala'].some(k => k in (patch || {}))) VKDETAIL[name].__urelt = true;
          const tl = wrap.querySelector('#vk-tolur'); if (tl && valinn === name) tl.textContent = vkTolurTexti(VKDETAIL[name]); }
        if (st) { st.textContent = '✓ vistað'; st.style.color = '#2f7a4a'; }
        try { loadSums(); } catch (_) {}
        teiknaLista();
        return true;
      } catch (e) { if (st) { st.textContent = '✗ ' + (e.message||e); st.style.color = '#b5522a'; } return false; }
    };
    box.querySelectorAll('[data-vk-field]').forEach(inp => {
      inp.addEventListener('change', () => { const st = box.querySelector('[data-vk-notes-st]'); if (st) { st.textContent = '⏳'; st.style.color = ''; } saveInfo({ [inp.dataset.vkField]: inp.value.trim() }, st); });
    });
    const btn = box.querySelector('[data-vk-savenotes]');
    if (btn) btn.addEventListener('click', async () => {
      const ta = box.querySelector('[data-vk-notes]'); const st = box.querySelector('[data-vk-notes-st2]');
      btn.disabled = true; if (st) { st.textContent = '⏳'; st.style.color = ''; }
      await saveInfo({ general_notes: ta.value }, st);
      btn.disabled = false;
    });
    box.querySelectorAll('[data-vk-open]').forEach(b => b.addEventListener('click', () => {
      if (typeof grOpenWorksite === 'function') grOpenWorksite(b.dataset.vkOpen, b.dataset.vkMonth);
    }));
    box.querySelectorAll('[data-vk-pd]').forEach(b => b.addEventListener('click', async () => {
      const f = b.dataset.vkPd, v = b.dataset.v, st = box.querySelector('[data-vk-notes-st]');
      b.disabled = true; if (st) { st.textContent = '⏳'; st.style.color = ''; }
      if (await saveInfo({ [f]: v }, st)) { const inp = box.querySelector('[data-vk-field="' + f + '"]'); if (inp) inp.value = v; const sp = b.parentElement; if (sp) sp.remove(); const p = box.querySelector('.vk-pd'); if (p && !p.querySelector('span')) p.remove(); }
      else b.disabled = false;
    }));
    box.querySelectorAll('[data-vk-skrataxta]').forEach(b => b.addEventListener('click', () => {
      // wireDetail sér hvorki d, kt né addr úr loadDetail — lesið úr VKDETAIL (sama svar) með sömu forgangsröð.
      const dd = VKDETAIL[name] || {}, ii = dd.info || {};
      const w = b.dataset.vkSkrataxta || '', t = (dd.sidasti_taxti || {})[w] || null, fy = (dd.taxti_fyrri || {})[w] || {};   // fy: ósend drög eða eldra verk
      const kt0 = kennitalaFyrir(name, ii) || dd.kt || ((dd.map || []).find(m => m.kt_greidanda) || {}).kt_greidanda || '', addr0 = heimilisfangFyrir(name, ii) || '';
      openModal(null, name, { worksite_name: w, dagvinna_rate: t ? t.dv : fy.dv, eftirvinna_rate: t ? (t.ev || BhTaxtar.yfirvinna(t.dv)) : fy.ev,
        kennitala: kt0 || (t && t.kennitala) || '', heimilisfang: addr0 || (t && t.heimilisfang) || '',
        skyring: t ? 'Taxtinn er forfylltur úr síðasta senda reikningi' + (t.work_month ? ' (' + String(t.work_month).slice(5) + '/' + String(t.work_month).slice(0, 4) + ')' : '') + ' — breyttu ef samið var um annað.' : '' });
    }));
    const allar = box.querySelector('[data-vk-allar]');
    if (allar) allar.addEventListener('click', () => { const t = box.querySelector('[data-vk-krofur]'); if (!t) return; const on = t.classList.toggle('allar'); allar.textContent = on ? 'Sýna 12 nýjustu' : 'Sýna allar ' + t.querySelectorAll('tbody tr').length; });
    box.querySelectorAll('[data-vk-edit]').forEach(btn => { const w = allRows.find(r => r.worksite_name === btn.dataset.vkEdit); if (w) btn.addEventListener('click', () => openModal(w, null)); });
  }

  // Grindin: teiknuð einu sinni; listinn og valið félag uppfærast hvort í sínu lagi (ekkert hopp við endursókn).
  function renderList(rows) {
    allRows = rows;
    if (!wrap.querySelector('.vk-grid')) {
      wrap.innerHTML = `
        <div class="vk-top"><h1 class="boss-h1">Viðskiptavinir</h1><span class="vk-count"></span><button type="button" class="boss-btn ivory" id="vk-new">＋ Bæta við verkstað</button></div>
        <section class="boss-panel vk-yf" id="vk-yf"></section>
        <section class="boss-panel vk-sv" id="vk-sv"></section>
        <div class="vk-grid">
          <aside class="boss-panel vk-list-panel">
            <div class="boss-panel-head"><span class="boss-plate">01</span><span class="boss-panel-title">Greiðendur</span><input type="search" class="boss-field vk-search" id="vk-search" placeholder="🔍 Leita — nafn, kennitala eða verkstaður" autocomplete="off">
              <div class="vk-rod-row"><label for="vk-rod">Raða</label><select class="vk-rod" id="vk-rod">${RODUN.map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join('')}</select><span class="vk-rod-n" id="vk-rod-n"></span></div>
              <label class="vk-allir"><input type="checkbox" id="vk-allir"> Líka greiðendur sem eru aðeins í Payday <span class="n"></span></label>
              <button type="button" class="vk-sia-chip" id="vk-sia-chip" hidden></button></div>
            <div class="vk-list"></div>
          </aside>
          <section id="vk-detail"><div class="boss-panel vk-d"><div class="vk-empty">Veldu greiðanda úr listanum.</div></div></section>
        </div>`;
      wrap.querySelector('#vk-new').addEventListener('click', () => openModal(null, null));
      wrap.querySelector('#vk-search').addEventListener('input', e => { leit = e.target.value; teiknaLista(); });
      wrap.querySelector('#vk-allir').addEventListener('change', e => { vidmotSetja('vk_payday_allir', !!e.target.checked); teiknaLista(); });
      wrap.querySelector('#vk-sia-chip').addEventListener('click', () => { vidmotSetja('vk_sia', ''); teiknaLista(); teiknaYfirlit(); });
      wrap.querySelector('#vk-rod').addEventListener('change', e => { vidmotSetja('vk_rod', e.target.value); teiknaLista(); });
      teiknaYfirlit();
      teiknaSamninga();
      wrap.querySelector('.vk-list').addEventListener('click', e => { const b = e.target.closest('[data-vk-sel]'); if (b) velja(b.dataset.vkSel, { scroll: true }); });
    }
    teiknaLista();
    if (valinn && !hopar()[valinn]) valinn = null;
    // Djúptenging úr Efnislistanum (nafn verkkaupa) — annars fyrsta félagið á breiðum skjá.
    let opna = null;
    let opnaKt = '';
    try { opna = (window.__bhOpna||{}).nafn || null; opnaKt = String((window.__bhOpna||{}).vk_kt || '').replace(/\D/g, ''); if (opna) delete window.__bhOpna.nafn; delete window.__bhOpna.vk_kt; } catch(_) {}
    if (opna) { const names = Object.keys(hopar()); const hit = names.find(n => n === opna) || names.find(n => n.toLowerCase() === opna.toLowerCase()) || (opnaKt.length === 10 ? names.find(n => String(kennitalaFyrir(n)).replace(/\D/g, '') === opnaKt) : null); leit = ''; const s = wrap.querySelector('#vk-search'); if (s) s.value = '';
      // Ekki á listanum (t.d. Payday-kúnni án verkstaðar í kortinu) — prófíllinn sækir samt eftir nafni (/api/verkkaupar?name=), svo hann er opnaður.
      velja(hit || opna, { scroll: true }); return; }
    if (valinn) velja(valinn);
    // 16.11.2026: fyrsti greiðandinn í RÖÐUNINNI sem er valin (áður alltaf sá fyrsti í stafrófsröð)
    // 16.12.2026: röðun eftir virkni þarf summurnar — áður en þær koma er ekkert valið (loadSums velur efsta)
    else if (window.innerWidth > 980) { if (Object.keys(VKSUMS).length) veljaEfsta(); else biduEfsta = true; }
  }
  function veljaEfsta(){ biduEfsta = false; const allir = Object.keys(hopar()).sort((a,b) => a.localeCompare(b,'is')); const first = rada(allir)[0] || allir[0]; if (first && !valinn) velja(first); }

  function openModal(w, defaultCustomer, forfyll) {
    const isNew = !w;
    const d = w || {
      worksite_name:'', customer_name: defaultCustomer||'',
      kennitala:'', heimilisfang:'',
      dagvinna_rate:BhTaxtar.DV, eftirvinna_rate:BhTaxtar.EV,   // ný verk (js/taxtar.js)
      eftirvinna_leyfid:true, eftirvinna_threshold_per_day:8,
      lunch_fradrattur_h:0, verkfaeragjald:false,
      smahlutagjald_per_h:137, vsk_pct:24, source:'timavera', notes:''
    };
    if (isNew && defaultCustomer) {
      const sib = allRows.find(r => r.customer_name === defaultCustomer && r.kennitala);
      if (sib) { d.kennitala = sib.kennitala||''; d.heimilisfang = sib.heimilisfang||''; }
    }
    // 16.11.2026: „＋ Skrá taxta" sendir það sem þegar er vitað (verkstaður, rukkaður taxti, kt, heimilisfang) — tóm gildi yfirskrifa ekkert.
    if (isNew && forfyll) for (const k of ['worksite_name','dagvinna_rate','eftirvinna_rate','kennitala','heimilisfang']) if (forfyll[k] != null && forfyll[k] !== '') d[k] = forfyll[k];
    const lunch = Number(d.lunch_fradrattur_h||0);
    const evOk = d.eftirvinna_leyfid !== false;

    const ov = document.createElement('div');
    ov.className = 'vk-ov';
    ov.innerHTML = `<div class="vk-mod">
      <h3>${isNew ? '+ Nýr verkstaður' : '✏️ ' + escapeHtml(d.worksite_name)}</h3>
      <div class="vk-sect-lbl">Viðskiptavinur</div>
      <div class="vk-field"><label>Nafn</label><input id="vkm-cn" value="${escapeHtml(d.customer_name||'')}"></div>
      <div class="vk-row2">
        <div class="vk-field"><label>Kennitala</label><input id="vkm-kt" value="${escapeHtml(d.kennitala||'')}" placeholder="000000-0000"></div>
        <div class="vk-field"><label>Heimilisfang</label><input id="vkm-addr" value="${escapeHtml(d.heimilisfang||'')}" placeholder="Gata 4, 200 Bær"></div>
      </div>
      ${!isNew ? '<p style="font-size:11px;color:var(--ink3);margin:0 0 6px">Kt. og heimilisfang uppfærist á öllum verkstöðum þessa viðskiptavinar.</p>' : ''}
      <div class="vk-sect-lbl">Verkstaður</div>
      <div class="vk-field"><label>Heiti verkstað${isNew?'ar':' (lykill)'}</label><input id="vkm-ws" value="${escapeHtml(d.worksite_name||'')}" ${!isNew?'readonly':''} placeholder="t.d. Fjarðagata"></div>
      <div class="vk-field"><label>Uppspretta</label><select id="vkm-src">
        <option value="timavera" ${d.source==='timavera'?'selected':''}>Tímavera (klst-miðað)</option>
        <option value="ajour" ${d.source==='ajour'?'selected':''}>Ajour (gata-miðað)</option>
        <option value="fixed" ${d.source==='fixed'?'selected':''}>Fast upphæð</option>
      </select></div>
      <div class="vk-sect-lbl">Taxtasetning</div>
      ${isNew && forfyll && forfyll.skyring ? '<p style="font-size:11px;color:var(--ink3);margin:0 0 6px">' + escapeHtml(forfyll.skyring) + '</p>' : ''}
      <div class="vk-row2">
        <div class="vk-field"><label>Dagvinna (kr/klst)</label><input id="vkm-dv" type="number" value="${d.dagvinna_rate||BhTaxtar.ELDRI_DV}"></div>
        <div class="vk-field"><label>VSK %</label><input id="vkm-vsk" type="number" value="${d.vsk_pct||24}"></div>
      </div>
      <div class="vk-toggle">
        <input type="checkbox" id="vkm-evok" ${evOk?'checked':''}>
        <label for="vkm-evok">Yfirvinna leyfð</label>
      </div>
      <div id="vkm-ev-wrap" ${!evOk?'style="display:none"':''}>
        <div class="vk-row2">
          <div class="vk-field"><label>Yfirvinna (kr/klst)</label><input id="vkm-ev" type="number" value="${d.eftirvinna_rate||BhTaxtar.yfirvinna(d.dagvinna_rate||BhTaxtar.ELDRI_DV)}"></div>
          <div class="vk-field"><label>Þröskuldur klst/dag (sjálfgefið 8)</label><input id="vkm-evth" type="number" step="0.5" value="${d.eftirvinna_threshold_per_day!=null?d.eftirvinna_threshold_per_day:8}"></div>
        </div>
      </div>
      <div class="vk-toggle">
        <input type="checkbox" id="vkm-lunchon" ${lunch>0?'checked':''}>
        <label for="vkm-lunchon">Hádegisfrádráttur á heilan vinnudag</label>
        <input type="number" id="vkm-lunch" step="0.25" min="0.25" value="${lunch>0?lunch:0.5}" style="width:70px;padding:5px 8px;background:var(--blue-deep);border:1px solid var(--blue-deep);border-radius:6px;color:var(--ink);font:inherit;${lunch>0?'':'display:none'}">
        <span id="vkm-lunchlbl" style="font-size:12px;color:var(--ink3);${lunch>0?'':'display:none'}">klst/dag</span>
      </div>
      <div class="vk-toggle">
        <input type="checkbox" id="vkm-vf" ${d.verkfaeragjald?'checked':''}>
        <label for="vkm-vf">Verkfæragjald (smáhlutagjald á klst)</label>
      </div>
      <div class="vk-actions">
        <button class="vk-save" id="vkm-save">💾 Vista</button>
        ${!isNew?'<button class="vk-del" id="vkm-del">🗑 Eyða</button>':''}
        <button class="vk-cancel" id="vkm-cancel">Hætta við</button>
      </div>
    </div>`;
    document.body.appendChild(ov);

    ov.querySelector('#vkm-evok').onchange = e => {
      ov.querySelector('#vkm-ev-wrap').style.display = e.target.checked ? '' : 'none';
    };
    const lunchCb = ov.querySelector('#vkm-lunchon');
    const lunchIn = ov.querySelector('#vkm-lunch');
    const lunchLbl = ov.querySelector('#vkm-lunchlbl');
    lunchCb.onchange = e => {
      lunchIn.style.display = e.target.checked ? '' : 'none';
      lunchLbl.style.display = e.target.checked ? '' : 'none';
    };

    ov.querySelector('#vkm-cancel').onclick = () => ov.remove();
    ov.addEventListener('click', e => { if(e.target===ov) ov.remove(); });

    // Skrifar kt og heimilisfang á systkinaverkstaði; skilar heitum þeirra sem ekki vistuðust.
    async function vkmSystkini(siblings, kt, addr) {
      const svor = await Promise.all(siblings.map(sib => fetch('/api/pricing-guide', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ worksite_name: sib.worksite_name, kennitala: kt, heimilisfang: addr }),
      }).then(r => r.ok, () => false)));
      return siblings.filter((_, i) => !svor[i]).map(sib => sib.worksite_name);
    }

    ov.querySelector('#vkm-save').onclick = async () => {
      const wsName = ov.querySelector('#vkm-ws').value.trim();
      const cName = ov.querySelector('#vkm-cn').value.trim();
      if (!wsName || !cName) { alert('Nafn viðskiptavinar og heiti verkstaðar er skylda'); return; }
      const kt = ov.querySelector('#vkm-kt').value.trim();
      const addr = ov.querySelector('#vkm-addr').value.trim();
      const evChecked = ov.querySelector('#vkm-evok').checked;
      const lOn = ov.querySelector('#vkm-lunchon').checked;
      const payload = {
        worksite_name: wsName, customer_name: cName,
        kennitala: kt, heimilisfang: addr,
        dagvinna_rate: Number(ov.querySelector('#vkm-dv').value)||null,
        eftirvinna_rate: evChecked ? (Number(ov.querySelector('#vkm-ev').value)||null) : null,
        eftirvinna_leyfid: evChecked,
        eftirvinna_threshold_per_day: evChecked ? (Number(ov.querySelector('#vkm-evth').value)||8) : null,
        lunch_fradrattur_h: lOn ? (Number(ov.querySelector('#vkm-lunch').value)||0.5) : 0,
        verkfaeragjald: ov.querySelector('#vkm-vf').checked,
        vsk_pct: Number(ov.querySelector('#vkm-vsk').value)||24,
        source: ov.querySelector('#vkm-src').value,
      };
      const btn = ov.querySelector('#vkm-save');
      btn.textContent = 'Vista…'; btn.disabled = true;
      try {
        let r = await fetch('/api/pricing-guide', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
        if (!r.ok) throw new Error((await r.json()).error || 'HTTP '+r.status);
        let fellu = [];
        // Propagate kt/heimilisfang to siblings of same customer
        if (!isNew && (kt !== (d.kennitala||'') || addr !== (d.heimilisfang||''))) {
          const siblings = allRows.filter(row => row.customer_name === d.customer_name && row.worksite_name !== wsName);
          fellu = await vkmSystkini(siblings, kt, addr);
        }
        // prófíll greiðandans er úreltur eftir nýjan/breyttan taxta — sóttur aftur þegar listinn endurhlaðst (16.11.2026)
        for (const n of [cName, d.customer_name]) if (n && VKDETAIL[n]) VKDETAIL[n].__urelt = true;
        if (fellu.length) {
          alert('"'+wsName+'" vistaðist, en kennitala og heimilisfang fóru ekki á:\n\n• '+fellu.join('\n• ')+'\n\nÝttu aftur á Vista til að reyna aftur.');
          btn.textContent = '💾 Vista'; btn.disabled = false; load();
          return;
        }
        ov.remove(); load();
      } catch(e) {
        btn.textContent = '⚠ Villa: '+(e.message||e); btn.disabled = false;
      }
    };

    ov.querySelector('#vkm-del')?.addEventListener('click', async () => {
      if (!confirm('Eyða "'+d.worksite_name+'" úr Viðskiptavinir? Þetta eyðir aðeins stillingum, ekki reikningadrögunum.')) return;
      try {
        const r = await fetch('/api/pricing-guide?worksite='+encodeURIComponent(d.worksite_name), { method:'DELETE' });
        if (!r.ok) throw new Error('HTTP '+r.status);
        ov.remove(); load();
      } catch(e) { alert('Villa: '+e.message); }
    });
  }

  async function load() {
    try {
      const res = await fetch('/api/pricing-guide');
      if (!res.ok) throw new Error('HTTP '+res.status);
      const data = await res.json();
      allRows = data.rows || [];
      renderList(allRows);
      loadSums();   // samtolur per greidanda (osent/ogreitt/greitt) i hausana
      const faldarYf = vidmotLesa('vk_yf_falid', true), faldarSv = vidmotLesa('vk_sv_falid', false);
      const losaYf = bhPlass(wrap, 'vk' + (faldarYf ? 'f' : ''), { '#vk-yf':0 }), losaSv = bhPlass(wrap, 'vk' + (faldarSv ? 'f' : ''), { '#vk-sv': faldarSv ? 0 : 760 });
      loadNytt().finally(losaYf);   // yfirlitið efst: verk, samskipti, kröfur og beiðnir (16.11.2026)
      loadSamningar().finally(losaSv);   // verk í samningsviðræðum + punktar (16.11.2026)
    } catch(e) {
      wrap.innerHTML = '<p style="color:var(--red-dark);padding:20px">Villa: '+escapeHtml(String(e.message||e))+'</p>';
    }
  }

  load();
}
