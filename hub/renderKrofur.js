/* hub/renderKrofur.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderKrofur

async function renderKrofur(t){
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const num = n => (Math.round(Number(n)||0)).toLocaleString('is-IS');
  const kr  = n => num(n) + ' kr';
  const mlabel = (m) => { const [y,mo]=String(m||'').split('-'); return ['jan','feb','mar','apr','maí','jún','júl','ágú','sep','okt','nóv','des'][(+mo||1)-1]+' '+(y||''); };
  // 21.09.2026 (úttekt): sjálfgefið ár var fast '2026' — nú líðandi ár (og ár-listinn hér að neðan nær alltaf niður í 2024).
  let YEAR = (t && t._krofurYear) || String(new Date().getFullYear());
  let DATA = null, filter = 'all', q = '', moSel = null, moMode = 'invoiced', WSD = null, WSMETA = null;

  $view.innerHTML = `
    <div class="rg-wrap kf-wrap">
      <div class="rg-header">
        <div>
          <h1 class="rg-h1">Kröfur &amp; Tekjur <span class="rg-sub" id="kf-meta">Sækir…</span></h1>
          <div class="rg-sub-line">Yfirlit yfir kröfur beggja félaga — Payday + Landsbanki krossvísað við bankafærslur (eldri CSV) og það sem skráð er í Vinnubók/Reikningagerð. Smelltu á tölu til að sjá hvaðan hún kemur; fela eða leiðrétta má hverja kröfu.</div>
        </div>
        <div class="rg-controls">
          <select id="kf-year" style="padding:8px 11px;border:1px solid var(--border,var(--edge));border-radius:8px;font:inherit;font-size:13px">
            ${Array.from({length:Math.max(3,new Date().getFullYear()-2023)},(_,i)=>'<option>'+(new Date().getFullYear()-i)+'</option>').join('')}
          </select>
          <button id="kf-refresh" class="tv-btn" type="button"><span class="tv-refresh-icon">↻</span> Sækja</button>
        </div>
      </div>

      <h3 class="kf-sec" data-sec="months">Mánaðartekjur ${esc(YEAR)} <span class="kf-note">(smelltu á mánuð til að sjá hvaðan talan kemur)</span></h3>
      <div class="kf-chips" id="kf-motoggle" style="margin-bottom:10px"></div>
      <div id="kf-months" class="kf-months"></div>
      <div id="kf-mo-detail"></div>

      <h3 class="kf-sec" data-sec="bh">Brunahólf — kröfur <span class="kf-note">(Payday + Landsbanki · gjalddagi ${esc(YEAR)})</span></h3>
      <div id="kf-bh-cards" class="kf-cards"></div>
      <div id="kf-bh-detail"></div>

      <h3 class="kf-sec" data-sec="wsbill">Brunahólf verkstaðir — reikningsstaða <span class="kf-note" id="kf-wsbill-note"></span></h3>
      <div id="kf-wsbill"></div>

      <h3 class="kf-sec" data-sec="sl">Slökkvitæki — kröfur &amp; sala <span class="kf-note">(POS · Payday)</span></h3>
      <div id="kf-sl-cards" class="kf-cards"></div>

      <h3 class="kf-sec" data-sec="daily">Dagleg afgreiðsla — staðgreitt <span class="kf-note" id="kf-daily-note"></span></h3>
      <div id="kf-daily"></div>

      <h3 class="kf-sec" data-sec="unc">Óinnheimt í afgreiðslu <span class="kf-note" id="kf-unc-note"></span>
        <a class="kf-golink" href="https://slokkvitaeki.netlify.app/#krofu-yfirlit" target="_blank" rel="noopener">📤 Senda kröfur í heimabanka →</a></h3>
      <div id="kf-uncollected"></div>

      <h3 class="kf-sec" data-sec="ins">Ókláraðar ársskoðanir <span class="kf-note" id="kf-ins-note"></span>
        <a class="kf-golink" href="https://slokkvitaeki.netlify.app/#bilstjori" target="_blank" rel="noopener">🚗 Keyra / skoða í Slökkvitæki →</a></h3>
      <div id="kf-inspections"></div>

      <h3 class="kf-sec" data-sec="list">Kröfulisti Brunahólf <span class="kf-note" id="kf-list-note"></span></h3>
      <div class="kf-listctrl">
        <input id="kf-search" type="search" placeholder="🔍 Leita (kúnni, kt, nr)…" style="padding:8px 11px;border:1px solid var(--border,var(--edge));border-radius:8px;font:inherit;font-size:13px;min-width:220px">
        <div class="kf-chips" id="kf-chips"></div>
      </div>
      <div id="kf-list"></div>
    </div>
    <style>
      .kf-sec{margin:22px 0 10px;font-family:var(--font-display);font-size:17px;font-weight:600;letter-spacing:.2px;color:var(--ink)}
      .kf-sec[data-sec]{cursor:pointer;user-select:none}
      .kf-caret{display:inline-block;width:15px;color:var(--muted-2);font-size:12px;transition:transform .12s}
      .kf-sec.collapsed .kf-caret{transform:rotate(-90deg)}
      .kf-note{font-weight:400;font-size:12px;color:var(--text-dim,var(--muted))}
      .kf-golink{font-size:12px;font-weight:600;color:#fff;background:var(--navy-dark);padding:5px 12px;border-radius:var(--radius-sm);text-decoration:none;margin-left:10px;white-space:nowrap;display:inline-block;font-family:var(--font-ui)}
      .kf-golink:hover{background:var(--navy-2)}
      .kf-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
      .kf-card{background:var(--card);border:1px solid var(--line);border-top:3px solid var(--line-2);border-radius:var(--radius);padding:14px 16px;box-shadow:var(--shadow-sm);cursor:pointer;transition:border-color .08s;position:relative}
      .kf-card:hover{transform:none;border-color:var(--gold-deep);box-shadow:var(--shadow)}
      .kf-card.on{outline:2px solid var(--gold-deep);outline-offset:1px}
      .kf-card.static{cursor:default}
      .kf-card.static:hover{transform:none;box-shadow:0 1px 3px rgba(0,0,0,.05)}
      .kf-cl{font-size:10.5px;font-weight:600;text-transform:uppercase;letter-spacing:2px;color:var(--muted)}
      .kf-cv{font-family:var(--font-display);font-size:22px;font-weight:600;font-variant-numeric:tabular-nums;margin-top:6px;color:var(--ink)}
      .kf-cx{font-size:11px;color:var(--muted);margin-top:3px}  /* --muted-2 er fyrir placeholders, ekki gögn */
      .kf-cv.red{color:var(--red)}.kf-cv.green{color:var(--green)}.kf-cv.amber{color:var(--warn)}.kf-cv.blue{color:var(--blue-deep)}  /* 18.11.2026: --blue mældist 4,15:1 á hvítu */
      .kf-card .kf-exp{position:absolute;top:10px;right:12px;font-size:11px;color:var(--blue-deep)}  /* 18.11.2026: var(--blue-bg) er BAKGRUNNSlitur (#eef4fb) og var hér notaður sem letur á hvítu spjaldi — mældist 1,11:1, þ.e. ósýnilegt */
      .kf-detail{background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:12px;margin-top:12px;padding:6px 4px;box-shadow:0 1px 3px rgba(0,0,0,.05)}
      /* Mockup 08: mánaðar-TAFLA í stað spjalda — flex-raðir með klofinni súlu */
      .kf-months{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow-sm)}
      .kf-motbl{min-width:560px}
      .kf-mohead{display:flex;gap:14px;align-items:center;padding:8px 20px;background:var(--tbl-header);border-bottom:1px solid var(--line);font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600}
      .kf-mohead .kf-monum,.kf-mohead .kf-mo-l{font-size:9.5px;color:var(--muted);font-weight:600}
      .kf-mo{display:flex;gap:14px;align-items:center;padding:11px 20px;border-bottom:1px solid var(--line);cursor:pointer;background:var(--card);transition:background .08s}
      .kf-mo:hover{background:var(--row-hover)}
      .kf-mo.on{background:var(--bg-2)}
      .kf-mobar{flex:1 1 120px;min-width:80px;height:8px;border-radius:4px;background:var(--bg-2);overflow:hidden;display:flex}
      .kf-mobar i{display:block;height:100%}
      .kf-monum{width:110px;flex:0 0 auto;text-align:right;font-variant-numeric:tabular-nums;font-weight:600;font-size:12.5px;color:var(--ink);white-space:nowrap}
      .kf-mo-un{color:var(--red)}
      .kf-mototals{display:flex;gap:14px;align-items:center;padding:12px 20px;background:var(--navy-dark)}
      .kf-mototals .kf-monum{color:#fff;font-family:var(--font-display);font-size:14px}
      #kf-mo-detail{margin-top:10px}
      .kf-mod{background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:12px;padding:14px 16px;box-shadow:0 1px 3px rgba(0,0,0,.05)}
      .kf-mod h4{margin:0 0 4px;font-size:14px;font-weight:800}
      .kf-mod-cols{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:10px}
      @media(max-width:700px){.kf-mod-cols{grid-template-columns:1fr}}
      .kf-mod-col h5{margin:0 0 6px;font-size:12px;font-weight:700;color:var(--text-dim,var(--muted));text-transform:uppercase;letter-spacing:.04em;border-bottom:1px solid var(--border,var(--line));padding-bottom:4px}
      .kf-mod-r{display:flex;justify-content:space-between;gap:10px;font-size:12.5px;padding:3px 0;border-bottom:1px solid var(--bg-2,var(--blue-bg))}
      .kf-mod-r small{color:var(--text-dim,var(--muted))}
      .kf-mod-r b{font-variant-numeric:tabular-nums;white-space:nowrap}
      .kf-mod-tot{display:flex;justify-content:space-between;font-weight:800;font-size:13px;margin-top:6px;padding-top:6px;border-top:2px solid var(--border,var(--line))}
      .kf-wsright{display:flex;align-items:center;gap:6px;white-space:nowrap}
      .kf-wsact{display:inline-flex;gap:2px}
      .kf-wsact .kf-btn{padding:1px 4px;font-size:12px;line-height:1.4;background:transparent;border:1px solid var(--border,var(--line));border-radius:6px;cursor:pointer}
      .kf-wsact .kf-btn:hover{background:var(--bg-2,var(--blue-bg))}
      .kf-wsamt{width:76px;text-align:right;font:inherit;font-variant-numeric:tabular-nums;padding:1px 4px;border:1px solid var(--border,var(--line));border-radius:6px;background:var(--card-bg,#fff)}
      .kf-wshidden{margin-top:8px;font-size:12px}
      .kf-wshidden summary{cursor:pointer;color:var(--text-dim,var(--muted));padding:4px 0}
      .kf-dtable{background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.05)}
      .kf-dhead,.kf-drow{display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr 1fr 1fr;gap:8px;padding:8px 14px;align-items:center;font-size:12.5px;font-variant-numeric:tabular-nums}
      .kf-dhead{background:var(--bg-2,var(--blue-bg));font-weight:700;font-size:10.5px;text-transform:uppercase;letter-spacing:.03em;color:var(--text-dim,var(--muted))}
      .kf-drow{border-top:1px solid var(--bg-2,var(--bg-2))}
      .kf-drow span:not(:first-child),.kf-dhead span:not(:first-child){text-align:right}
      .kf-drow small{color:var(--text-dim,var(--muted-2))}
      .kf-dmut{color:var(--text-dim,var(--muted-2))}
      .kf-dbanki{display:block;font-size:11px;white-space:nowrap}
      @media(max-width:700px){.kf-dhead,.kf-drow{grid-template-columns:1.4fr 1fr 1fr}
        .kf-dhead span:nth-child(3),.kf-drow span:nth-child(3),.kf-dhead span:nth-child(5),.kf-drow span:nth-child(5),.kf-dhead span:nth-child(6){display:none}
        /* 16.12.2026 (12ba9ff2): „Teya raun“ fær eigin línu undir deginum — falinn dálkur sýndi aldrei mismuninn í síma */
        .kf-drow .kf-dteya{grid-column:1 / -1;display:flex;justify-content:flex-end;align-items:baseline;gap:8px;margin-top:-6px}
        .kf-drow .kf-dteya::before{content:'Teya raun';margin-right:auto;font-size:12px;color:var(--text-dim,var(--muted))}
        .kf-drow .kf-dteya small{font-size:13px;font-weight:700}
        .kf-drow .kf-dteya{flex-wrap:wrap}
        .kf-drow .kf-dteya .kf-dbanki{flex:0 0 100%;text-align:right;font-size:12px;font-weight:600}}
      .kf-mo-l{width:74px;flex:0 0 auto;font-size:12.5px;font-weight:600;color:var(--ink);text-transform:capitalize;white-space:nowrap}
      .kf-listctrl{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:10px}
      .kf-chips{display:flex;gap:6px;flex-wrap:wrap}
      .kf-chip{font-size:12px;font-weight:600;padding:5px 11px;border-radius:20px;border:1px solid var(--border,var(--edge));background:var(--card-bg,#fff);color:var(--text-dim,var(--muted));cursor:pointer}
      .kf-chip.on{background:var(--accent,var(--blue));color:#1e1502;border-color:var(--accent,var(--blue))}  /* 18.11.2026: hvítt á gulli mældist 3,16:1 — dökkt letur eins og á .boss-perotag */
      .kf-row{display:grid;grid-template-columns:1fr auto auto auto auto;gap:12px;align-items:center;background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:9px;margin-bottom:6px;padding:9px 13px}
      .kf-row.hidden-r{opacity:.5}
      .kf-rn{font-weight:700;font-size:13.5px;color:var(--text,var(--ink))}
      .kf-rn small{display:block;font-weight:400;font-size:11px;color:var(--text-dim,var(--muted));margin-top:1px}
      .kf-amt{font-weight:700;font-size:14px;font-variant-numeric:tabular-nums;text-align:right;min-width:110px}
      .kf-amt input{width:104px;text-align:right;font:inherit;font-size:13px;font-weight:700;border:1px solid var(--border,var(--edge));border-radius:6px;padding:4px 7px;font-variant-numeric:tabular-nums}
      .kf-amt small{display:block;font-weight:400;font-size:10px;color:var(--warn)}
      .kf-badge{display:inline-block;font-size:10.5px;font-weight:600;padding:2px 8px;border-radius:20px;white-space:nowrap}
      .kf-b-open{background:var(--red-bg);color:var(--red-dark)}.kf-b-paid{background:var(--green-bg);color:var(--green)}
      .kf-b-bank{background:var(--blue-bg);color:var(--blue)}.kf-b-overdue{background:var(--warn-bg);color:var(--warn)}
      .kf-b-credit{background:var(--blue-bg);color:var(--blue-deep)}
      .kf-b-flag{background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn-line)}
      .kf-row.flag-r{border-color:var(--warn-line);box-shadow:0 0 0 1px var(--warn-line) inset}
      .kf-note-l{font-size:10.5px;color:var(--warn);margin-top:2px}
      .kf-btn.on-flag{background:var(--warn-bg);color:var(--warn);border-color:var(--warn-line)}
      .kf-act{display:flex;gap:6px}
      .kf-btn{font-size:12px;padding:5px 9px;border-radius:7px;border:1px solid var(--border,var(--edge));background:var(--card-bg,#fff);color:var(--text-dim,var(--muted));cursor:pointer}
      .kf-btn:hover{background:var(--row-hover,var(--bg-2))}
      .kf-src{font-size:10.5px;color:var(--text-dim,var(--muted-2))}
      .kf-draft{font-size:10.5px;color:var(--green);margin-top:2px}
    </style>`;

  const $ = id => document.getElementById(id);

  async function save(inv_key, patch){
    try{
      const r = await fetch('/api/krofur-yfirlit', {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(Object.assign({action:'save', inv_key}, patch))});
      if(!r.ok) throw new Error(await r.text());
      // reflect locally without a full refetch
      const pools = [allar(), (DATA.slokk&&DATA.slokk.uncollected)||[], (DATA.slokk&&DATA.slokk.inspections&&DATA.slokk.inspections.companies)||[]];
      let row=null; for(const p of pools){ row = p.find(x=>x.inv_key===inv_key); if(row) break; }
      if(row){ if('hidden' in patch) row.hidden=patch.hidden; if('flagged' in patch) row.flagged=patch.flagged; if('amount_override' in patch){ row.amount_override=patch.amount_override==null?null:Number(patch.amount_override); row.amount = row.amount_override!=null?row.amount_override:row.base_amount; } if('note' in patch) row.note=patch.note; }
      recompute(); paint();
    }catch(e){ alert('Villa við vistun: '+(e.message||e)); }
  }

  // 24.12.2026: ógreitt er óháð árinu sem er valið. DATA.onnur_ar = ógreiddar kröfur með gjalddaga á öðru ári; án þeirra stæði 0 kr 1. janúar.
  const allar = () => (DATA.rows||[]).concat(DATA.onnur_ar||[]);
  const arId = r => String(r.gjalddagi||'').slice(0,4) || 'án gjalddaga';
  const arLina = rows => { const m={}; rows.forEach(r=>{ const k=arId(r); (m[k]=m[k]||[0,0])[0]++; m[k][1]+=r.amount; }); return Object.keys(m).sort().map(k=>`${k}: ${m[k][0]} · ${kr(m[k][1])}`).join(' · '); };

  // Recompute Brunahólf summary client-side so edits/hides update totals live.
  // Mirrors the endpoint: hidden + cancelled + credit-notes are excluded from totals.
  function recompute(){
    const today = DATA.today;
    const all = (DATA.rows||[]);
    const vis = all.filter(r=>!r.hidden && !r.excluded);
    const s = {count:vis.length, hidden_count:all.filter(r=>r.hidden).length, cancelled_count:all.filter(r=>r.cancelled&&!r.hidden).length, dup_count:all.filter(r=>r.dup&&!r.hidden).length, invoiced:0, paid:0, outstanding:0, outstanding_count:0, overdue:0, overdue_count:0, paid_count:0};
    for(const r of vis){
      s.invoiced += r.amount;
      if(r.paid){ s.paid += r.amount; s.paid_count++; }
    }
    for(const r of allar().filter(r=>!r.hidden && !r.excluded && !r.paid)){
      s.outstanding += r.amount; s.outstanding_count++;
      if(r.gjalddagi && r.gjalddagi < today){ s.overdue += r.amount; s.overdue_count++; }
    }
    DATA.summary = s;
  }

  function cards(){
    const s = DATA.summary||{};
    const C = (id,label,val,cls,extra) => `<div class="kf-card ${filter===id?'on':''}" data-filter="${id}"><span class="kf-exp">${filter===id?'▲ falið':'▾ sundurliðun'}</span><div class="kf-cl">${label}</div><div class="kf-cv ${cls}">${kr(val)}</div><div class="kf-cx">${extra}</div></div>`;
    const openCount = s.outstanding_count||0;   // ógreiddar kröfur allra ára
    const onnur = (DATA.onnur_ar||[]).filter(r=>!r.hidden && !r.paid);
    const arTexti = onnur.length ? ' · þar af frá öðrum árum: '+esc(arLina(onnur)) : '';
    const allOverdue = openCount>0 && (s.overdue_count||0)===openCount && s.overdue===s.outstanding;
    const odPct = s.outstanding ? Math.round((s.overdue/s.outstanding)*100) : 0;
    $('kf-bh-cards').innerHTML =
      C('all','Útgefið '+YEAR, s.invoiced, 'blue', (s.count||0)+' gildar kröfur'+(s.dup_count?` · ${s.dup_count} tvítekningar sleppt`:'')+(s.cancelled_count?` · ${s.cancelled_count} afturkallaðar`:'')+(s.hidden_count?` · ${s.hidden_count} falin`:'')) +
      C('paid','Greitt', s.paid, 'green', (s.paid_count||0)+' greiddar') +
      C('open','Útistandandi', s.outstanding, 'red', (openCount)+' ógreiddar kröfur, öll ár'+arTexti+(allOverdue?' · allt komið fram yfir gjalddaga':'')) +
      C('overdue','Útrunnið', s.overdue, 'amber', (s.overdue_count||0)+' af '+openCount+' ógreiddum'+(openCount?` · ${odPct}% af útistandandi`:'')+' komnar fram yfir gjalddaga');
    $('kf-bh-cards').querySelectorAll('.kf-card').forEach(c=> c.onclick=()=>{ const f=c.dataset.filter; filter = (filter===f && f!=='all')?'all':f; paint(); const el=$('kf-bh-detail'); if(el&&filter!=='all') el.scrollIntoView({behavior:'smooth',block:'nearest'}); });
  }

  // Inline breakdown right under the Brunahólf cards: tap a card → see exactly
  // which kröfur make up that total (so 26,6M „útistandandi" lists its 22 rows here,
  // not buried in the full kröfulista far down the page).
  function bhDetail(){
    const host = $('kf-bh-detail'); if(!host) return;
    if(filter==='all'){ host.innerHTML=''; return; }
    const today = DATA.today;
    let rows = (filter==='paid' ? (DATA.rows||[]) : allar()).filter(r=>!r.hidden && !r.excluded);
    if(filter==='open')       rows = rows.filter(r=>!r.paid);
    else if(filter==='overdue') rows = rows.filter(r=>r.overdue);
    else if(filter==='paid')  rows = rows.filter(r=>r.paid);
    else if(filter==='flag')  rows = allar().filter(r=>r.flagged);
    rows = rows.slice().sort((a,b)=>b.amount-a.amount);
    const tot = rows.reduce((t,r)=>t+r.amount,0);
    const title = {open:'Útistandandi — ógreiddar kröfur',overdue:'Útrunnið — komnar fram yfir gjalddaga',paid:'Greitt',flag:'Til skoðunar'}[filter]||'Kröfur';
    const tag = r => r.paid ? '<span style="color:var(--green);font-weight:700">✓ greitt</span>'
      : (r.gjalddagi&&r.gjalddagi<today ? '<span style="color:var(--red-dark);font-weight:700">● útrunnið</span>' : '<span style="color:var(--warn);font-weight:700">● ógreitt</span>');
    const list = rows.length ? rows.map(r=>`<div class="kf-mod-r"><span>${esc(r.customer_name||'—')} — ${tag(r)} <small>${esc(r.source||'')} ${esc(String(r.tilvisun||''))} · gjalddagi ${r.gjalddagi ? r.gjalddagi.split('-').reverse().join('/') : '—'}${r.kt?(' · '+esc(r.kt)):''}${r.bank_paid?' · 🏦 e.t.v. greitt í banka':''}</small></span><b>${kr(r.amount)}</b></div>`).join('') : '<div class="kf-note">Engar kröfur.</div>';
    host.innerHTML = `<div class="kf-mod"><h4>${title} <span class="kf-note">(${rows.length} kröfur · smelltu aftur á spjaldið til að loka)</span></h4>
      <div class="kf-note" style="margin-bottom:4px">✓ greitt / ● ógreitt / ● útrunnið sýnir stöðu hverrar kröfu · smelltu á nafn til að fletta í kröfulistanum að neðan</div>
      ${list}<div class="kf-mod-tot"><span>Samtals</span><span>${kr(tot)}</span></div></div>`;
    host.querySelectorAll('.kf-mod-r span').forEach((sp,i)=>{ sp.style.cursor='pointer'; sp.onclick=()=>{ q=String(rows[i].tilvisun||''); const si=$('kf-search'); if(si) si.value=q; list(); const el=$('kf-list'); if(el) el.scrollIntoView({behavior:'smooth',block:'nearest'}); }; });
  }

  function slokkCards(){
    const s = DATA.slokk;
    if(!s){ $('kf-sl-cards').innerHTML = '<div class="kf-card static"><div class="kf-cl">Slökkvitæki</div><div class="kf-cx">Engin sölugögn</div></div>'; return; }
    const slOgr = (s.uncollected||[]).filter(r=>!r.hidden);
    const C = (label,val,cls,extra) => `<div class="kf-card static"><div class="kf-cl">${label}</div><div class="kf-cv ${cls}">${kr(val)}</div><div class="kf-cx">${extra}</div></div>`;
    $('kf-sl-cards').innerHTML =
      C('Reikningur (kröfur út)', s.reikningur_sent, 'red', `${s.reikningur_count} sölur · ${s.uncollected_total==null?'ógreitt ómælt':'ógreitt '+kr(slOgr.reduce((t,r)=>t+r.amount,0))+' ('+slOgr.length+')'}`) +
      C('Staðgreitt (afgr.)', s.stadgreitt, 'green', `${s.stadgreitt_count} sölur`) +
      C('Greitt síðar', s.greitt_sidar, 'amber', `${s.greitt_sidar_count} sölur`) +
      C('Sala samtals', s.sala_total, 'blue', 'öll final sala '+YEAR);
  }

  // Shared flag/note/hide controls for a slokk line.
  function slActs(r, editable){
    return `<div class="kf-act">
      <button class="kf-btn ${r.flagged?'on-flag':''}" data-flag title="Merkja til skoðunar">${r.flagged?'⚠️':'⚠️ Merkja'}</button>
      <button class="kf-btn" data-note title="Athugasemd / áminning">📝</button>
      <button class="kf-btn" data-hide>${r.hidden?'👁':'🙈'}</button>
    </div>`;
  }
  function wireSl(container){
    container.querySelectorAll('[data-k]').forEach(el=>{
      const k = el.dataset.k;
      const find = ()=>{ for(const p of [(DATA.slokk&&DATA.slokk.uncollected)||[], (DATA.slokk&&DATA.slokk.inspections&&DATA.slokk.inspections.companies)||[]]){ const r=p.find(x=>x.inv_key===k); if(r) return r; } return null; };
      const fb=el.querySelector('[data-flag]'); if(fb) fb.onclick=()=>{ const r=find(); save(k,{flagged:!r.flagged}); };
      const hb=el.querySelector('[data-hide]'); if(hb) hb.onclick=()=>{ const r=find(); save(k,{hidden:!r.hidden}); };
      const nb=el.querySelector('[data-note]'); if(nb) nb.onclick=()=>{ const r=find(); const v=prompt('Athugasemd / áminning:', r.note||''); if(v!==null) save(k,{note:v.trim()}); };
      const amt=el.querySelector('[data-amt]'); if(amt) amt.addEventListener('change', ()=>{ const r=find(); const v=Number(String(amt.value).replace(/[^\d-]/g,'')); save(k,{amount_override:(v===r.base_amount)?null:v}); });
    });
  }

  function uncollected(){
    const u = (DATA.slokk&&DATA.slokk.uncollected)||[];
    const vis = u.filter(r=>!r.hidden);
    const tot = vis.reduce((t,r)=>t+r.amount,0);
    if(!DATA.slokk || DATA.slokk.uncollected_total==null){ $('kf-unc-note').textContent='ómælt'; $('kf-uncollected').innerHTML='<div class="kf-note" style="padding:8px">Náði ekki í ógreiddar kröfur Slökkvitækis. Ýttu á Sækja til að reyna aftur.</div>'; return; }
    $('kf-unc-note').textContent = `${vis.length} ógreiddar kröfur · ${kr(tot)} með vsk · staða úr Payday, öll ár`;
    if(!vis.length){ $('kf-uncollected').innerHTML='<div class="kf-note" style="padding:8px">Engar óinnheimtar reikningssölur.</div>'; return; }
    $('kf-uncollected').innerHTML = vis.map(r=>`<div class="kf-row ${r.flagged?'flag-r':''}" data-k="${esc(r.inv_key)}">
      <div class="kf-rn">${esc(r.customer_name)} ${r.flagged?'<span class="kf-badge kf-b-flag">⚠️ Skoða</span>':''}
        <small>R-${esc(String(r.num||''))} · ${String(r.created_at||'').slice(0,10).split('-').reverse().join('/')}${r.kt?(' · '+esc(r.kt)):''} ${r.krafa_sent?' · krafa send '+r.krafa_sent.split('-').reverse().join('/'):''}${r.dagar!=null?' · '+r.dagar+' dagar':''}${r.i_bid?' · í bið':''}</small>
        ${r.note?`<div class="kf-note-l">📝 ${esc(r.note)}</div>`:''}
      </div>
      <div class="kf-amt"><input type="text" value="${num(r.amount)}" data-amt></div>
      ${slActs(r,true)}
    </div>`).join('');
    wireSl($('kf-uncollected'));
  }

  function inspections(){
    const ins = DATA.slokk&&DATA.slokk.inspections;
    if(!ins){ $('kf-inspections').innerHTML=''; $('kf-ins-note').textContent=''; return; }
    const comp = (ins.companies||[]).filter(r=>!r.hidden);
    $('kf-ins-note').textContent = `${ins.overdue_companies} fyrirtæki · ${ins.overdue_equip} tæki komin fram yfir skoðun (óinnheimt/óunnin vinna)`;
    if(!comp.length){ $('kf-inspections').innerHTML='<div class="kf-note" style="padding:8px">Engar útrunnar ársskoðanir.</div>'; return; }
    const today = DATA.today;
    $('kf-inspections').innerHTML = comp.map(r=>{
      const veryOld = r.elsta && r.elsta < (today.slice(0,4)-1)+today.slice(4); // >~1 ár
      return `<div class="kf-row ${r.flagged?'flag-r':''}" data-k="${esc(r.inv_key)}">
      <div class="kf-rn">${esc(r.client)} ${r.flagged?'<span class="kf-badge kf-b-flag">⚠️ Skoða</span>':''}${veryOld?'<span class="kf-badge kf-b-overdue">>1 ár</span>':''}
        <small>${r.overdue_equip} tæki yfir skoðun · elsti gjalddagi ${r.elsta ? r.elsta.split('-').reverse().join('/') : '—'}${r.sidasta?(' · síðast skoðað '+r.sidasta.split('-').reverse().join('/')):''}</small>
        ${r.note?`<div class="kf-note-l">📝 ${esc(r.note)}</div>`:''}
      </div>
      <div class="kf-amt" style="min-width:70px"><b>${r.overdue_equip}</b><small>tæki</small></div>
      ${slActs(r,false)}
    </div>`;}).join('');
    wireSl($('kf-inspections'));
  }

  // Brunahólf worksites: which have invoices sent vs only unbilled Tímavera hours.
  // Persist a worksite-billing override (hide / edit estimate / note), keyed ws|<project>.
  async function saveWs(project, patch){
    const key='ws|'+project;
    try{
      const r=await fetch('/api/krofur-yfirlit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.assign({action:'save',inv_key:key},patch))});
      if(!r.ok) throw new Error(await r.text());
      WSMETA=WSMETA||{}; WSMETA[key]=Object.assign({}, WSMETA[key]||{}, patch);
      wsBilling();
    }catch(e){ alert('Villa við vistun: '+(e.message||e)); }
  }

  function wsBilling(){
    const host=$('kf-wsbill'); if(!host) return;
    if(!WSD){ host.innerHTML='<div class="kf-note" style="padding:8px">⏳ Sæki verkstaði úr Tímavera… <small>(getur tekið ~20 sek — þung fyrirspurn)</small></div>'; $('kf-wsbill-note').textContent=''; return; }
    if(WSMETA===null) WSMETA=Object.assign({}, (DATA&&DATA.wsMeta)||{});
    const metaOf=w=> WSMETA['ws|'+(w.project||'')]||{};
    const NB = /almennt|veikindi|sick|work at home|kaffi|fundir|orlof|frí|slökkvit|slokkvit/i;
    // Deduped billed total per worksite (drop Landsbanki .0 twins + cancelled/credit).
    const cleanTot=(invs)=>{ const pk=new Set(); (invs||[]).forEach(i=>{ if(!String(i.tilvisun).includes('.')) pk.add(String(i.tilvisun)); });
      let t=0; (invs||[]).forEach(i=>{ const st=String(i.status||'').toLowerCase(); if(st.includes('cancel')||st.includes('credit')||st.includes('kredit')||Number(i.amount)<0) return;
        if(String(i.tilvisun).includes('.') && pk.has(String(i.tilvisun).replace(/\.0+$/,''))) return; t+=Number(i.amount)||0; }); return t; };
    const RATE=9951*1.24;
    const all=(WSD.worksites||[]).filter(w=>!NB.test(w.project||'') && ((w.hours||0)>0 && w.rukkanlegt!==false || (w.invoice_count||0)>0))   // rukkanlegt: eigið félag og innri fötur út (js/tima-flokkar.js)
      .map(w=>({...w, _meta:metaOf(w), _t:cleanTot(w.invoices)}));
    const hiddenWs=all.filter(w=>w._meta.hidden);
    const shown=all.filter(w=>!w._meta.hidden);
    // Estimate for unbilled = manual override if set, else rough hours × rate.
    const estOf=w=> w._meta.amount_override!=null ? Number(w._meta.amount_override) : (w.hours||0)*RATE;
    const billed=shown.filter(w=>(w.invoice_count||0)>0).sort((a,b)=>b._t-a._t);
    const unbilled=shown.filter(w=>!(w.invoice_count||0) && (w.hours||0)>0).sort((a,b)=>estOf(b)-estOf(a));
    const estU=unbilled.reduce((t,w)=>t+estOf(w),0);
    // Reikningur sem hangir á fleiri en einum verkstað sama greiðanda telst einu sinni í heildinni.
    const bTot=cleanTot([...new Map(billed.flatMap(w=>w.invoices||[]).map(i=>[(i.source||'')+'|'+i.tilvisun,i])).values()]);
    $('kf-wsbill-note').textContent=`${billed.length} reikningað · ${unbilled.length} bara klst (≈ ${kr(estU)} óreikningað)`+(hiddenWs.length?` · ${hiddenWs.length} falið`:'');
    const acts=w=>`<span class="kf-wsact"><button class="kf-btn" data-ws-note="${esc(w.project)}" title="Minnispunktur">📝</button><button class="kf-btn" data-ws-hide="${esc(w.project)}" title="Fela / fjarlægja úr yfirliti">🙈</button></span>`;
    const noteL=w=> w._meta.note?`<div class="kf-note-l">📝 ${esc(w._meta.note)}</div>`:'';
    const uRow=w=>`<div class="kf-mod-r"><span>${esc(w.project)} <small>${(w.hours||0).toFixed(0)} klst${w.last?(' · síðast '+String(w.last).slice(0,10).split('-').reverse().join('/')):''}${w._meta.amount_override!=null?' · leiðrétt':''}</small>${noteL(w)}</span><span class="kf-wsright"><b>≈ <input class="kf-wsamt" type="text" value="${num(estOf(w))}" data-ws-amt="${esc(w.project)}"> kr</b>${acts(w)}</span></div>`;
    const bRow=w=>`<div class="kf-mod-r"><span>${esc(w.project)} <small>${(w.hours||0).toFixed(0)} klst · ${w.invoice_count} reikn.</small>${noteL(w)}</span><span class="kf-wsright"><b>${kr(w._t)}</b>${acts(w)}</span></div>`;
    const hRow=w=>`<div class="kf-mod-r" style="opacity:.6"><span>${esc(w.project)} <small>${(w.invoice_count||0)>0?w.invoice_count+' reikn.':(w.hours||0).toFixed(0)+' klst'}</small></span><span class="kf-wsright"><button class="kf-btn" data-ws-show="${esc(w.project)}" title="Sýna aftur">👁 Sýna</button></span></div>`;
    host.innerHTML=`<div class="kf-mod"><div class="kf-mod-cols">
      <div class="kf-mod-col"><h5>🔴 Bara Tímavera klst — óreikningað (${unbilled.length})</h5>${unbilled.length?unbilled.map(uRow).join(''):'<div class="kf-note">Ekkert óreikningað.</div>'}<div class="kf-mod-tot"><span>≈ áætlað verðmæti</span><span>${kr(estU)}</span></div></div>
      <div class="kf-mod-col"><h5>✅ Reikningað (${billed.length})</h5>${billed.map(bRow).join('')}<div class="kf-mod-tot"><span>Reikningað samtals</span><span>${kr(bTot)}</span></div></div>
    </div>${hiddenWs.length?`<details class="kf-wshidden"><summary>🙈 Falin verkstaði (${hiddenWs.length}) — smelltu til að sýna/endurheimta</summary>${hiddenWs.map(hRow).join('')}</details>`:''}<div class="kf-note" style="margin-top:6px">Klst úr Tímavera (2025+2026). „Óreikningað" = verkstaðir með skráðar klst en engan reikning. ≈ áætlað = klst × dagvinnutaxti m.vsk (gróft mat) — smelltu á töluna til að leiðrétta. 🙈 felur verkstað (t.d. innri vinnu / búið verk) úr yfirlitinu; 📝 bætir minnispunkti. Nákvæm reikningagerð er á <b>Gerð Reikninga</b>.</div></div>`;
    // Wire per-row actions.
    host.querySelectorAll('[data-ws-hide]').forEach(b=> b.onclick=()=> saveWs(b.dataset.wsHide,{hidden:true}));
    host.querySelectorAll('[data-ws-show]').forEach(b=> b.onclick=()=> saveWs(b.dataset.wsShow,{hidden:false}));
    host.querySelectorAll('[data-ws-note]').forEach(b=> b.onclick=()=>{ const p=b.dataset.wsNote; const cur=(WSMETA['ws|'+p]||{}).note||''; const v=prompt('Minnispunktur fyrir '+p+':', cur); if(v!==null) saveWs(p,{note:v.trim()||null}); });
    host.querySelectorAll('[data-ws-amt]').forEach(inp=> inp.addEventListener('change',()=>{ const p=inp.dataset.wsAmt; const w=all.find(x=>x.project===p); const v=Number(String(inp.value).replace(/[^\d-]/g,'')); const rough=Math.round((w&&w.hours||0)*RATE); saveWs(p,{amount_override:(v===rough||!v)?null:v}); }));
  }

  function dailyIncome(){
    const d = (DATA.slokk&&DATA.slokk.daily)||[];
    if(!d.length){ $('kf-daily').innerHTML='<div class="kf-note" style="padding:8px">Engin dagleg sala.</div>'; $('kf-daily-note').textContent=''; return; }
    const totCard = d.reduce((t,r)=>t+r.card,0), totCash = d.reduce((t,r)=>t+r.cash,0);
    $('kf-daily-note').textContent = `síðustu ${d.length} dagar · 💳 kort ${kr(totCard)} · 💵 reiðufé ${kr(totCash)}`;
    const head = `<div class="kf-dhead"><span>Dagur</span><span>💳 Kort</span><span>💵 Reiðufé</span><span>Staðgreitt</span><span>🧾 Reikn.</span><span>Teya raun</span></div>`;
    // Teya raun: kortavelta posans þann dag á móti kortasölu appsins. ✓ = stemmir, annars mismunurinn.
    const teya = r=>{
      if(r.teya==null) return '<span class="kf-dteya kf-dmut" title="Engin Teya-gögn fyrir þennan dag enn">—</span>';
      const bil = r.teya - r.card;
      // Banki: er uppgjör Teya fyrir söludaginn komið inn (að frádreginni þóknun og posaleigu)?
      const b = r.banki;
      const banki = !b ? '' : b.stada==='greitt' ? `<small class="kf-dbanki">í banka ${String(b.greitt_dags||'').slice(8,10)}.${String(b.greitt_dags||'').slice(5,7)} ✓</small>`
        : b.stada==='bidur' ? '<small class="kf-dbanki">bíður banka</small>' : `<small class="kf-dbanki" style="color:var(--red-dark)">vantar ${kr(b.vantar)} í banka</small>`;
      const hvadan = r.teya_heimild==='posi' ? 'færsluskýrslu posans' : 'uppgjörsskýrslu Teya';
      const titill = r.teya_heimild==='engin' ? 'Engin posafærsla þennan dag' : `${r.teya_n} kortagreiðslur úr ${hvadan}`;
      if(Math.abs(bil)<=1) return `<span class="kf-dteya" title="${titill}; stemmir við kortasöluna">${kr(r.teya)} ✓ ${banki}</span>`;
      return `<span class="kf-dteya" title="${titill}; mismunur við kortasöluna ${bil>0?'(posinn hærri)':'(salan hærri)'}">${kr(r.teya)} <small style="color:var(--red-dark)">${bil>0?'+':'−'}${kr(Math.abs(bil))}</small> ${banki}</span>`;
    };
    const body = d.map(r=>`<div class="kf-drow"><span><b>${esc(r.date)}</b> <small>${r.n} sölur</small></span><span>${r.card?kr(r.card):'—'}</span><span>${r.cash?kr(r.cash):'—'}</span><span><b>${kr(r.card+r.cash)}</b></span><span class="kf-dmut">${r.reikningur?kr(r.reikningur):'—'}</span>${teya(r)}</div>`).join('');
    $('kf-daily').innerHTML = `<div class="kf-dtable">${head}${body}</div>
      <div class="kf-note" style="margin-top:6px">💳 „Teya raun“ er kortaveltan samkvæmt posanum. ✓ þýðir að hún stemmir við kortasölu dagsins; rauð tala er mismunurinn (t.d. sala skráð með öðrum greiðslumáta eða greidd annan dag). „í banka" segir hvenær uppgjör dagsins kom inn á bankareikninginn (að frádreginni þóknun og posaleigu). „Reikn." = á reikning (ekki staðgreitt).</div>`;
  }

  function months(){
    $('kf-motoggle').innerHTML = [['invoiced','Útgefið'],['received','Innkomið'],['unpaid','Ógreitt']].map(([k,l])=>`<span class="kf-chip ${moMode===k?'on':''}" data-mm="${k}">${l}</span>`).join('');
    $('kf-motoggle').querySelectorAll('[data-mm]').forEach(c=> c.onclick=()=>{ moMode=c.dataset.mm; months(); });
    const bh = new Map((DATA.byMonth||[]).map(m=>[m.month,m]));
    const sl = new Map(((DATA.slokk&&DATA.slokk.byMonth)||[]).map(m=>[m.month,m]));
    const all = [...new Set([...bh.keys(), ...sl.keys()])].sort();
    // Ógreitt frá öðrum árum fær eigin línu: mánuðirnir eru valda árið, en skuldin er til þótt árið sé nýtt.
    const annadAr = [(DATA.onnur_ar||[]).filter(r=>!r.hidden&&!r.paid).reduce((t,r)=>t+r.amount,0),
      ((DATA.slokk&&DATA.slokk.uncollected)||[]).filter(r=>!r.hidden && String(r.created_at||'').slice(0,4)!==String(DATA.year)).reduce((t,r)=>t+r.amount,0)];
    if(!all.length && !annadAr[0] && !annadAr[1]){ $('kf-months').innerHTML='<div class="kf-note">Engin gögn.</div>'; return; }
    const pick = (b,s)=> moMode==='received' ? [b.received||0, s.stadgreitt||0]
                       : moMode==='unpaid'   ? [b.outstanding||0, s.ogreitt||0]
                       : [b.invoiced||0, s.revenue||0];
    // Mockup 08: „mánaðarspjöldin verða tafla" — raðir: mánuður · klofin súla
    // (navy Brunahólf / gull Slökkvitæki) · Brunahólf · Slökkvitæki · ógreitt,
    // og dálkasamtölur í navy röð neðst. Smell-á-mánuð drilldown helst óbreytt.
    let tBh=0, tSl=0, tUn=0;
    const rows = all.map(m=>{
      const b = bh.get(m)||{}, s = sl.get(m)||{};
      const [bhV, slV] = pick(b,s);
      const un = (b.outstanding||0) + (s.ogreitt||0);
      tBh+=bhV; tSl+=slV; tUn+=un;
      const sum = bhV+slV;
      const bhPct = sum>0 ? Math.round(bhV/sum*100) : 0;
      return `<div class="kf-mo ${moSel===m?'on':''}" data-mo="${m}" title="Smelltu til að sjá hvaðan talan kemur">
        <span class="kf-mo-l">${esc(mlabel(m))}</span>
        <span class="kf-mobar">${sum>0?`<i style="width:${bhPct}%;background:var(--navy)"></i><i style="width:${100-bhPct}%;background:var(--gold)"></i>`:''}</span>
        <span class="kf-monum ky-num">${bhV?kr(bhV):'—'}</span>
        <span class="kf-monum ky-num">${slV?kr(slV):'—'}</span>
        <span class="kf-monum kf-mo-un ky-num">${un?kr(un):'—'}</span>
      </div>`;
    }).join('');
    const head = `<div class="kf-mohead">
        <span class="kf-mo-l">Mánuður</span>
        <span class="kf-mobar" style="height:auto;background:none">Hlutfall félaga</span>
        <span class="kf-monum">Brunahólf</span>
        <span class="kf-monum">Slökkvitæki</span>
        <span class="kf-monum">Ógreitt</span>
      </div>`;
    const annad = (annadAr[0]||annadAr[1]) ? `<div class="kf-mo" style="cursor:default" title="Ógreiddar kröfur með gjalddaga á öðru ári">
        <span class="kf-mo-l">Önnur ár</span><span class="kf-mobar" style="background:none"></span>
        <span class="kf-monum ky-num">${moMode==='unpaid'&&annadAr[0]?kr(annadAr[0]):'—'}</span>
        <span class="kf-monum ky-num">${moMode==='unpaid'&&annadAr[1]?kr(annadAr[1]):'—'}</span>
        <span class="kf-monum kf-mo-un ky-num">${kr(annadAr[0]+annadAr[1])}</span>
      </div>` : '';
    tUn += annadAr[0]+annadAr[1]; if(moMode==='unpaid'){ tBh += annadAr[0]; tSl += annadAr[1]; }
    const totals = `<div class="kf-mototals">
        <span class="kf-mo-l" style="color:var(--gold)">Samtals</span>
        <span class="kf-mobar" style="background:none"></span>
        <span class="kf-monum ky-num">${kr(tBh)}</span>
        <span class="kf-monum ky-num">${kr(tSl)}</span>
        <span class="kf-monum ky-num">${tUn?kr(tUn):'—'}</span>
      </div>`;
    $('kf-months').innerHTML = `<div class="kf-motbl">${head}${annad}${rows}${totals}</div>`;
    $('kf-months').querySelectorAll('.kf-mo[data-mo]').forEach(el=> el.onclick=()=>{ moSel = (moSel===el.dataset.mo)?null:el.dataset.mo; months(); });
    moDetail();
  }

  // Drill-down: which invoices/sales make up a month's total (mode-aware).
  function moDetail(){
    const host = $('kf-mo-detail'); if(!host) return;
    if(!moSel){ host.innerHTML=''; return; }
    const mo = moSel, rec = moMode==='received', unp = moMode==='unpaid';
    let bhRows = (DATA.rows||[]).filter(r=> !r.hidden && !r.excluded && (rec
      ? (r.paid && r.greidsla_date && String(r.greidsla_date).slice(0,7)===mo)
      : unp ? (r.month===mo && !r.paid)
      : (r.month===mo)));
    bhRows.sort((a,b)=>b.amount-a.amount);
    const bhTot = bhRows.reduce((t,r)=>t+r.amount,0);
    let slRows = ((DATA.slokk&&DATA.slokk.sales)||[]).filter(r=> r.month===mo && (rec ? r.method!=='reikningur' : unp ? r.ogreitt : true));
    slRows.sort((a,b)=>b.amount-a.amount);
    const slTot = slRows.reduce((t,r)=>t+r.amount,0);
    const METH = {reikningur:'reikningur',stadgreitt:'staðgreitt',greitt_sidar:'greitt síðar'};
    // Clear paid/unpaid tag so you can see who has paid.
    const tag = (r)=> r.paid ? '<span style="color:var(--green);font-weight:700">✓ greitt</span>' : '<span style="color:var(--red-dark);font-weight:700">● ógreitt</span>';
    const bhList = bhRows.length ? bhRows.map(r=>`<div class="kf-mod-r"><span>${esc(r.customer_name||'—')} — ${tag(r)} <small>${esc(r.source||'')} ${esc(String(r.tilvisun||''))} · ${rec?('greitt '+(r.greidsla_date ? r.greidsla_date.split('-').reverse().join('/') : '')):('gjalddagi '+(r.gjalddagi ? r.gjalddagi.split('-').reverse().join('/') : ''))}</small></span><b>${kr(r.amount)}</b></div>`).join('') : '<div class="kf-note">Engar kröfur.</div>';
    const slList = slRows.length ? slRows.map(r=>`<div class="kf-mod-r"><span>${esc(r.customer||'—')} <small>R-${esc(String(r.num||''))} · ${METH[r.method]||esc(r.method||'')} · ${r.date ? r.date.split('-').reverse().join('/') : ''}</small></span><b>${kr(r.amount)}</b></div>`).join('') : '<div class="kf-note">Engar sölur.</div>';
    host.innerHTML = `<div class="kf-mod">
      <h4>${esc(mlabel(mo))} — ${rec?'innkomið (greitt í mánuðinum)':unp?'ógreitt (bíður greiðslu)':'útgefið'}</h4>
      <div class="kf-note">${rec?'Eftir greiðsludegi · Slökkvitæki staðgreitt':unp?'Ógreiddar kröfur mánaðarins · bæði félög, staða úr Payday':'Brunahólf eftir gjalddaga · Slökkvitæki eftir söludegi'} · ✓ greitt / ● ógreitt sýnir hver hefur borgað</div>
      <div class="kf-mod-cols">
        <div class="kf-mod-col"><h5>🔥 Brunahólf (${bhRows.length})</h5>${bhList}<div class="kf-mod-tot"><span>Samtals</span><span>${kr(bhTot)}</span></div></div>
        <div class="kf-mod-col"><h5>🧯 Slökkvitæki (${slRows.length})</h5>${slList}<div class="kf-mod-tot"><span>Samtals</span><span>${kr(slTot)}</span></div></div>
      </div></div>`;
  }

  function rowHtml(r){
    const badges = [];
    if(r.dup) badges.push('<span class="kf-badge kf-b-credit">Tvítekning · '+(r.source==='landsbankinn_krafnir'?'Landsbanki':'handskráð')+'</span>');
    else if(r.draft) badges.push('<span class="kf-badge kf-b-credit">Drög</span>');
    else if(r.cancelled) badges.push('<span class="kf-badge kf-b-credit">Afturkallað</span>');
    else if(r.credit) badges.push('<span class="kf-badge kf-b-credit">Kreditfært</span>');
    else if(r.bank_paid) badges.push('<span class="kf-badge kf-b-bank">Greitt í banka</span>');
    else if(r.paid_status) badges.push('<span class="kf-badge kf-b-paid">Greitt</span>');
    else if(r.paid_manual) badges.push('<span class="kf-badge kf-b-paid">Greitt (handmerkt)</span>');
    else if(r.overdue) badges.push('<span class="kf-badge kf-b-overdue">Útrunnið</span>');
    else badges.push('<span class="kf-badge kf-b-open">Útistandandi</span>');
    if(r.flagged) badges.unshift('<span class="kf-badge kf-b-flag">⚠️ Tvíkanna</span>');
    const ov = r.amount_override!=null;
    return `<div class="kf-row ${r.hidden?'hidden-r':''} ${r.flagged?'flag-r':''}" data-k="${esc(r.inv_key)}">
      <div class="kf-rn">${esc(r.customer_name||'—')}
        <small>${esc(r.source||'')} nr. ${esc(r.tilvisun||'')} · gjalddagi ${r.gjalddagi ? r.gjalddagi.split('-').reverse().join('/') : '—'}${r.kt?(' · '+esc(r.kt)):''}</small>
        ${r.note?`<div class="kf-note-l">📝 ${esc(r.note)}</div>`:''}
        ${r.bank_text?`<div class="kf-src">🏦 ${esc(r.bank_text)} (${r.bank_date ? r.bank_date.split('-').reverse().join('/') : ''})</div>`:''}
        ${r.draft_match?`<div class="kf-draft">✓ passar við Reikningagerð: ${esc(r.draft_match.worksite||'')} ${kr(r.draft_match.total)}</div>`:''}
      </div>
      <div>${badges.join(' ')}</div>
      <div class="kf-amt"><input type="text" value="${num(r.amount)}" data-amt> ${ov?'<small>leiðrétt</small>':''}</div>
      <div class="kf-act">
        <button class="kf-btn ${r.flagged?'on-flag':''}" data-flag title="Merkja til skoðunar">${r.flagged?'⚠️ Afmerkja':'⚠️ Merkja'}</button>
        <button class="kf-btn" data-hide>${r.hidden?'👁 Sýna':'🙈 Fela'}</button>
      </div>
    </div>`;
  }

  function list(){
    const today = DATA.today;
    let rows = allar();
    if(filter==='paid') rows = rows.filter(r=>!r.hidden && r.paid && !r.excluded);
    else if(filter==='open') rows = rows.filter(r=>!r.hidden && !r.paid && !r.excluded);
    else if(filter==='overdue') rows = rows.filter(r=>!r.hidden && !r.paid && !r.excluded && r.gjalddagi && r.gjalddagi<today);
    else if(filter==='flag') rows = rows.filter(r=>r.flagged);
    // 'all' shows everything incl. hidden (so they can be un-hidden)
    if(q){ const ql=q.toLowerCase(); rows = rows.filter(r=> (r.customer_name||'').toLowerCase().includes(ql) || String(r.tilvisun||'').includes(ql) || String(r.kt||'').includes(ql)); }
    const fnote = {all:'allar kröfur',paid:'greiddar',open:'útistandandi',overdue:'útrunnið',flag:'til skoðunar'}[filter];
    $('kf-list-note').textContent = `(${rows.length} · ${fnote} · smelltu á upphæð til að leiðrétta)`;
    $('kf-list').innerHTML = rows.length ? rows.map(rowHtml).join('') : '<div class="kf-note" style="padding:12px">Engar kröfur.</div>';
    $('kf-list').querySelectorAll('.kf-row').forEach(el=>{
      const k = el.dataset.k;
      const inp = el.querySelector('[data-amt]');
      inp.addEventListener('change', ()=>{ const v = Number(String(inp.value).replace(/[^\d-]/g,'')); const row=allar().find(x=>x.inv_key===k); const base=row?row.base_amount:0; save(k, {amount_override: (v===base||!v&&!base)?null:v}); });
      el.querySelector('[data-hide]').onclick = ()=>{ const row=allar().find(x=>x.inv_key===k); save(k,{hidden:!row.hidden}); };
      el.querySelector('[data-flag]').onclick = ()=>{ const row=allar().find(x=>x.inv_key===k); save(k,{flagged:!row.flagged}); };
    });
  }

  function chips(){
    const defs=[['all','Allar'],['open','Útistandandi'],['overdue','Útrunnið'],['flag','⚠️ Til skoðunar'],['paid','Greiddar']];
    $('kf-chips').innerHTML = defs.map(([k,l])=>`<span class="kf-chip ${filter===k?'on':''}" data-c="${k}">${l}</span>`).join('');
    $('kf-chips').querySelectorAll('.kf-chip').forEach(c=> c.onclick=()=>{ filter=c.dataset.c; paint(); });
  }

  function paint(){ cards(); bhDetail(); wsBilling(); slokkCards(); dailyIncome(); uncollected(); inspections(); months(); chips(); list(); }

  // Collapsible section headers — click a kf-sec to fold its content. State
  // persists per-section in localStorage; the golink inside a header still works.
  function setupCollapse(){
    // Samanbrot per kafla → vidmot (kf_collapsed.<sec>), eins á öllum vélum; gamla localStorage-mappið aðeins upphafsgildi.
    let arfur={}; try{ arfur=JSON.parse(localStorage.getItem('kf_collapsed')||'{}')||{}; }catch(_){}
    const er = key => { const v = vidmotLesa('kf_collapsed.'+key, null); return v === null ? !!arfur[key] : !!v; };
    $view.querySelectorAll('.kf-sec[data-sec]').forEach(h=>{
      const key=h.dataset.sec;
      if(!h.querySelector('.kf-caret')){ const c=document.createElement('span'); c.className='kf-caret'; c.textContent='▾'; h.insertBefore(c, h.firstChild); }
      const apply=(col)=>{ h.classList.toggle('collapsed', col); let el=h.nextElementSibling;
        while(el && !(el.classList&&el.classList.contains('kf-sec'))){ el.style.display = col?'none':''; el=el.nextElementSibling; } };
      apply(er(key));
      h.onclick=(e)=>{ if(e.target.closest('a')) return; const col=!er(key);
        try{ vidmotSetja('kf_collapsed.'+key, col); }catch(_){}
        apply(col); };
    });
  }

  async function load(){
    const minKynslod = __synKynslod;   // 18.09.2026 — sjá „Sýnar-kynslóð" við render()
    $('kf-meta').textContent='Sækir…';
    // Worksite billing status — parallel, non-blocking (heavier endpoint, ~20s).
    // cachedFetch reuses the copy the Dagurinn/Yfirlit landing tabs already fetched,
    // so this usually renders instantly instead of re-fetching for 20s.
    WSD=null; WSMETA=null; wsBilling();
    cachedFetch('/api/worksites?year=combined').then(r=>r.ok?r.json():null).then(d=>{ WSD=d||{worksites:[]}; wsBilling(); })
      .catch(e=>{ const h=$('kf-wsbill'); if(h) h.innerHTML='<div class="kf-note" style="padding:8px">Villa við að sækja verkstaði: '+esc(e&&e.message||e)+'</div>'; });
    try{
      const r = await fetch('/api/krofur-yfirlit?year='+encodeURIComponent(YEAR));
      // Notandinn getur verið kominn á aðra sýn meðan beðið var. Þá eru kf-hnútarnir
      // horfnir — hættum áður en svarið er lesið, ekki bara áður en það er teiknað.
      if(synUrelt(minKynslod)) return;
      if(r.status===401){ $('kf-meta').textContent='Innskráningu vantar'; $('kf-list').innerHTML='<div class="kf-note" style="padding:16px">Kröfuyfirlitið sést aðeins innskráðum. <a href="/adgangar.html?next='+encodeURIComponent(location.pathname+location.hash)+'" style="font-weight:700;text-decoration:underline">Skrá inn</a></div>'; return; }
      if(!r.ok) throw new Error(await r.text());
      DATA = await r.json();
      if(synUrelt(minKynslod)) return;
      $('kf-meta').textContent = `${(DATA.summary&&DATA.summary.count)||0} kröfur · uppfært núna`;
      paint();
    }catch(e){
      // Villuboðin eiga hvergi heima ef sýnin er farin — og $('kf-meta') er þá null.
      // Áður kastaði ÞESSI lína sjálf (villur-taflan: setting 'textContent').
      if(synUrelt(minKynslod)) return;
      $('kf-meta').textContent='Villa'; $('kf-list').innerHTML='<div class="kf-note" style="padding:12px">Villa: '+esc(e.message||e)+'</div>';
    }
  }

  $('kf-year').value = YEAR;
  $('kf-year').onchange = ()=>{ YEAR=$('kf-year').value; if(t)t._krofurYear=YEAR; load(); };
  $('kf-refresh').onclick = load;
  $('kf-search').addEventListener('input', e=>{ q=e.target.value.trim(); list(); });
  setupCollapse();
  load();
}
