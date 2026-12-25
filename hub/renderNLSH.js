/* hub/renderNLSH.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderNLSH

async function renderNLSH(t){
  // Fella-saman gluggana (ósk Agnars: „make every window collapsable"). Smellur á
  // <h3 class="nl-h3"> víxlar .nl-collapsed; ástand geymt í localStorage per fyrirsögn.
  // 15.10.2026: ástandið er í vidmot (nl_collapsed.<lykill>), eins á öllum vélum. Lykillinn er id fyrirsagnar ef
  // það er til, annars titilltextinn án <span class="nl-note"> (fyrsti textahnúturinn), klipptur í 40 stafi.
  // Gamla localStorage-mappið (textContent.slice(0,60)) er aðeins einskiptis upphafsgildi.
  const nlLykill = h => { let t = ''; try{ t = h.id || (h.firstChild && h.firstChild.nodeType === 3 ? h.firstChild.textContent : '') || ''; }catch(_){}
    t = String(t).trim(); if(!t) t = (h.textContent||'').trim(); return t.slice(0,40); };
  const nlEr = h => { const v = vidmotLesa('nl_collapsed.' + nlLykill(h), null); if(v !== null) return !!v;
    const g = (h.textContent||'').trim().slice(0,60); return !!(window.__nlCollapsedArfur && window.__nlCollapsedArfur[g]); };
  if(!window.__nlCollapseWired){
    window.__nlCollapseWired = true;
    let store; try{ store = JSON.parse(localStorage.getItem('nl_collapsed')||'{}')||{}; }catch(_){ store={}; }
    window.__nlCollapsedArfur = store;
    document.addEventListener('click', function(e){
      const h = e.target.closest && e.target.closest('h3.nl-h3');
      if(!h) return;
      const on = h.classList.toggle('nl-collapsed');
      try{ vidmotSetja('nl_collapsed.' + nlLykill(h), on); }catch(_){}
    }, false);
  }
  // Endurheimta samanfelld ástand eftir að NLSH-DOM er teiknað.
  setTimeout(function(){
    try{ document.querySelectorAll('h3.nl-h3').forEach(function(h){ h.classList.toggle('nl-collapsed', nlEr(h)); }); }catch(_){}
  }, 60);
  $view.innerHTML = `
    <div class="rg-wrap">
      <div class="rg-header">
        <div>
          <div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">NLSH · AJOUR + TÍMAVERA</div>
          <h1 class="rg-h1">Landsspítalinn (NLSH) <span class="rg-sub" id="nl-meta">Sækir…</span></h1>
          <div class="rg-sub-line">Tekjur, lokuð göt per viku, vinnustundir og afköst per starfsmann — úr Ajour (samningsverð per heild) + Tímavera.</div>
          <div style="margin-top:8px;display:flex;gap:14px;flex-wrap:wrap"><span data-sync-workflow="timavera" data-sync-label="Tímavera"></span><span data-sync-workflow="ajour" data-sync-label="Ajour"></span></div>
        </div>
        <div class="rg-controls">
          <button id="nl-update" class="tv-btn" type="button" title="Finnur nýjustu AjourRegistrationData skrána í Google Drive og les hana inn í gagnagrunninn — síðan endurnýjast talnaefnið sjálfkrafa">↻ Uppfæra gögn úr Drive</button>
          <button id="nl-share" class="tv-btn" type="button" title="Afrita hlekk á sjálfstæða síðu sem hægt er að senda starfsmanni">Deila síðu</button>
          <button id="nl-refresh" class="tv-btn" type="button"><span class="tv-refresh-icon">↻</span> Sækja</button>
        </div>
      </div>
      <div id="nl-ajour-ovirkt"></div>
      <div id="nl-cards" class="nl-cards"></div>
      <h3 class="nl-h3" id="skyrsla">📌 Mánaðarlokaskýrsla Landsspítalans <span class="nl-note">(veldu mánuð · sláðu inn lokatölur · Vista — sömu tölur á öllum vélum)</span></h3>
      <div id="nl-stada"></div>
      <h3 class="nl-h3">Svæði — áætlað vs Ajour (4.–5. hæð × S1–S4)</h3>
      <div id="nl-sections"></div>
      <h3 class="nl-h3">Göt kláruð per dag <span class="nl-note" id="nl-day-label"></span></h3>
      <div class="nl-day-range">
        ${[['this_week','Þessi vika'],['last_week','Síðasta vika'],['this_month','Þessi mánuður'],['last_month','Síðasti mánuður']].map(([k,l])=>`<button type="button" class="nl-range-btn" data-range="${k}">${l}</button>`).join('')}
      </div>
      <div id="nl-day" class="nl-tw"></div>
      <h3 class="nl-h3">Þróun per viku</h3>
      <div id="nl-charts" class="nl-charts"></div>
      <h3 class="nl-h3">Mánaðaruppgjör — rukkun per mánuð <span class="nl-note">(staða mánaðamóta − fyrri mánuður)</span></h3>
      <div id="nl-monthly"></div>
      <div class="nl-grid">
        <div class="nl-col">
          <h3 class="nl-h3">Tekjur &amp; göt per mánuð</h3>
          <div id="nl-month" class="nl-tw"></div>
          <details class="nl-week-details">
            <summary class="nl-h3" style="cursor:pointer;display:inline-block">Lokuð göt per viku</summary>
            <div id="nl-week" class="nl-tw"></div>
          </details>
        </div>
        <div class="nl-col">
          <h3 class="nl-h3">Per starfsmann <span class="nl-note">(smelltu á starfsmann fyrir viku/dag sundurliðun)</span></h3>
          <div id="nl-staff" class="nl-tw"></div>
          <div id="nl-staff-detail"></div>
        </div>
      </div>
      <h3 class="nl-h3">Frammistaða per starfsmann per viku <span class="nl-note" id="nl-perf-label"></span></h3>
      <div id="nl-perf" class="nl-tw"></div>
      <h3 class="nl-h3">Samningsstaða per verkliður</h3>
      <div id="nl-verk" class="nl-tw"></div>
      <h3 class="nl-h3">Skilaboð / minnispunktar <span class="nl-note">(stjórnandi ↔ starfsmaður)</span></h3>
      <div id="nl-notes" class="nl-notes"></div>
    </div>
    <style>
      .nl-charts{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:4px 0 8px}
      @media (max-width:980px){.nl-charts{grid-template-columns:1fr}}
      .nl-chart{background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:10px;padding:12px 14px 6px;box-shadow:0 1px 3px rgba(0,0,0,.05)}
      .nl-chart-t{font-size:12px;font-weight:700;color:var(--text,var(--ink));margin-bottom:2px}
      .nl-chart-lg{font-size:10.5px;color:var(--text-dim,var(--muted));margin-bottom:6px}
      .nl-chart-lg b{font-weight:700}
      .nl-chart svg{width:100%;height:auto;display:block;overflow:visible}
      .nl-chart .axis{stroke:var(--border,var(--line));stroke-width:1}
      .nl-chart .gl{stroke:var(--border,var(--line));stroke-width:1;stroke-dasharray:2 3}
      .nl-chart .lbl{fill:var(--text-dim,var(--muted));font-size:9px}
      .nl-chart rect.bar:hover{opacity:.78}
      .nl-grid{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:8px}
      @media (max-width:980px){.nl-grid{grid-template-columns:1fr}}
      .nl-h3{font-family:var(--font-display);font-size:16px;font-weight:600;letter-spacing:.2px;margin:16px 0 8px;color:var(--ink)}
      /* Fella glugga saman: smellur á fyrirsögn víxlar .nl-collapsed sem felur næsta stykki. */
      h3.nl-h3{cursor:pointer;user-select:none}
      h3.nl-h3::before{content:"▾ ";color:var(--muted-2);font-size:11px;font-weight:400}
      h3.nl-h3.nl-collapsed::before{content:"▸ "}
      h3.nl-h3.nl-collapsed + *{display:none!important}
      .nl-note{font-size:11px;font-weight:400;color:var(--text-dim,var(--muted))}
      .nl-tw{overflow-x:auto;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.06)}
      table.nl-t{width:100%;border-collapse:collapse;font-size:13px;background:var(--card-bg,#fff)}
      .nl-t th,.nl-t td{padding:8px 11px;border-bottom:1px solid var(--border,var(--line));text-align:right;white-space:nowrap}
      .nl-t th{background:var(--header-bg,var(--bg-2));font-size:10.5px;text-transform:uppercase;letter-spacing:.03em;color:var(--text-dim,var(--muted));position:sticky;top:0}
      .nl-t th:first-child,.nl-t td:first-child{text-align:left}
      .nl-t tr:last-child td{border-bottom:none}
      .nl-t tr:hover td{background:var(--row-hover,var(--tbl-header))}
      .nl-t tfoot td{font-weight:700;background:var(--header-bg,var(--bg-2));border-top:2px solid var(--border,var(--blue-bg))}
      .nl-bar{display:inline-block;height:9px;border-radius:4px;background:var(--navy);vertical-align:middle;min-width:2px}
      .nl-bar-bg{display:inline-block;width:90px;background:var(--bg-2);border-radius:4px;margin-right:6px;vertical-align:middle}
      .nl-pct{display:inline-block;min-width:34px}
      .nl-staff-row{cursor:pointer}
      .nl-staff-row:hover td{background:var(--blue-bg) !important}
      .nl-detail{margin-top:10px;background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:10px;padding:10px 12px;box-shadow:0 1px 3px rgba(0,0,0,.05)}
      .nl-detail-h{font-size:13px;font-weight:700;display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
      .nl-detail-x{border:none;background:var(--line);border-radius:6px;cursor:pointer;font:inherit;font-size:12px;padding:3px 9px}
      .nl-detail-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      @media (max-width:700px){.nl-detail-grid{grid-template-columns:1fr}}
      .nl-detail-t{font-size:11px;font-weight:700;color:var(--text-dim,var(--muted));text-transform:uppercase;letter-spacing:.03em;margin-bottom:4px}
      .nl-notes{max-width:780px}
      .nl-thread{max-height:340px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;margin-bottom:10px;padding:2px}
      .nl-msg{background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:9px;padding:8px 11px}
      .nl-msg-h{font-size:11px;color:var(--text-dim,var(--muted));margin-bottom:3px}
      .nl-msg-b{font-size:13px;white-space:pre-wrap;line-height:1.45;color:var(--text,var(--ink))}
      .nl-compose{display:flex;flex-direction:column;gap:6px;max-width:780px}
      .nl-note-author{padding:7px 10px;border:1px solid var(--border,var(--edge));border-radius:7px;font:inherit;font-size:13px;max-width:220px}
      .nl-note-body{padding:9px 11px;border:1px solid var(--border,var(--edge));border-radius:8px;font:inherit;font-size:13px;resize:vertical;min-height:70px}
      .nl-note-send{align-self:flex-start}
      .nl-day-range{display:flex;gap:6px;flex-wrap:wrap;margin:2px 0 10px}
      .nl-range-btn{padding:5px 12px;border-radius:7px;border:1px solid var(--border,var(--edge));background:var(--card-bg,#fff);color:var(--text,var(--ink));font:inherit;font-size:12px;font-weight:600;cursor:pointer}
      .nl-range-btn.active{background:var(--gold-deep,var(--blue-deep));color:#fff;border-color:var(--gold-deep,var(--blue-deep))}
      .nl-week-details summary::-webkit-details-marker{display:none}
      .nl-week-details summary:before{content:'▸ ';color:var(--text-dim,var(--muted))}
      .nl-week-details[open] summary:before{content:'▾ '}
      .nl-verk-ov{width:64px;padding:4px 6px;border:1px solid var(--line-2);border-radius:var(--radius-sm);font:inherit;font-size:12px;text-align:right;background:var(--input-bg)}
      /* Mockup 12: framgangs-súla við hlið % á samningsstöðu */
      .nl-pctbar{display:inline-block;width:56px;height:7px;border-radius:4px;background:var(--bg-2);overflow:hidden;margin-right:6px;vertical-align:middle}
      .nl-pctbar i{display:block;height:100%}
    </style>`;
  const num = n => (Math.round(n||0)).toLocaleString('is-IS');
  const kr  = n => num(n) + ' kr';
  const MON = ['jan','feb','mar','apr','maí','jún','júl','ágú','sep','okt','nóv','des'];
  const mLabel = ym => { const [y,m]=ym.split('-'); return MON[(+m)-1]+'. '+y; };
  const card = (l,v,s,col)=>`<div class="nl-card"${col?` style="border-top-color:${col}"`:''}><div class="nl-card-l">${l}</div><div class="nl-card-v"${col?` style="color:${col}"`:''}>${v}</div>${s?`<div class="nl-card-s">${s}</div>`:''}</div>`;
  function bar(v,max){ const w=max?Math.round(v/max*90):0; return `<span class="nl-bar-bg"><span class="nl-bar" style="width:${w}px"></span></span>`; }
  // weekly bars + cumulative line as inline SVG (no chart lib)
  function svgChart(rows,o){
    const W=560,H=190,P={l:6,r:6,t:10,b:20},iw=W-P.l-P.r,ih=H-P.t-P.b,n=rows.length||1;
    const bmax=Math.max(1,...rows.map(r=>+r[o.bar]||0)),lmax=Math.max(1,...rows.map(r=>+r[o.line]||0)),bw=iw/n;
    const step=Math.max(1,Math.ceil(n/9));
    let bars='',path='',xl='';
    rows.forEach((r,i)=>{
      const x=P.l+i*bw, bh=ih*((+r[o.bar]||0)/bmax);
      bars+=`<rect class="bar" x="${(x+bw*0.12).toFixed(1)}" y="${(P.t+ih-bh).toFixed(1)}" width="${Math.max(1,bw*0.76).toFixed(1)}" height="${bh.toFixed(1)}" fill="${o.barColor}" rx="1.5"><title>${r.week.replace('-W',' v')}: ${o.fmt(+r[o.bar]||0)} · uppsafnað ${o.fmt(+r[o.line]||0)}</title></rect>`;
      const cx=x+bw/2, ly=P.t+ih-ih*((+r[o.line]||0)/lmax);
      path+=`${i?'L':'M'}${cx.toFixed(1)},${ly.toFixed(1)} `;
      if(i%step===0||i===n-1) xl+=`<text class="lbl" x="${cx.toFixed(1)}" y="${H-5}" text-anchor="middle">${r.week.replace(/^\d+-W/,'v')}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" role="img"><line class="axis" x1="${P.l}" y1="${P.t+ih}" x2="${W-P.r}" y2="${P.t+ih}"/>${bars}<path d="${path}" fill="none" stroke="${o.lineColor}" stroke-width="2" stroke-linejoin="round"/>${xl}</svg>`;
  }
  const chartCard=(t,lg,svg)=>`<div class="nl-chart"><div class="nl-chart-t">${t}</div><div class="nl-chart-lg">${lg}</div>${svg}</div>`;
  // ISO week key — same algorithm as the backend so the matrix lines up.
  function isoWeekKey(d){
    const dt=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));
    const day=(dt.getUTCDay()+6)%7;
    dt.setUTCDate(dt.getUTCDate()-day+3);
    const firstThu=new Date(Date.UTC(dt.getUTCFullYear(),0,4));
    const week=1+Math.round(((dt-firstThu)/86400000-3+((firstThu.getUTCDay()+6)%7))/7);
    return dt.getUTCFullYear()+'-W'+String(week).padStart(2,'0');
  }
  // Monday–Sunday date range for an ISO week key ("2025-W38" → "15.09–21.09") —
  // ósk Agnars: sjá dagsetningar við hlið vikunúmera, ekki bara "v38".
  function isoWeekRange(weekKey){
    const m = /^(\d+)-W(\d+)$/.exec(weekKey||''); if(!m) return '';
    const y=+m[1], w=+m[2];
    const jan4=new Date(Date.UTC(y,0,4));
    const day0=(jan4.getUTCDay()+6)%7;
    const week1Mon=new Date(Date.UTC(y,0,4-day0));
    const mon=new Date(Date.UTC(week1Mon.getUTCFullYear(),week1Mon.getUTCMonth(),week1Mon.getUTCDate()+(w-1)*7));
    const sun=new Date(Date.UTC(mon.getUTCFullYear(),mon.getUTCMonth(),mon.getUTCDate()+6));
    const f=d=>String(d.getUTCDate()).padStart(2,'0')+'.'+String(d.getUTCMonth()+1).padStart(2,'0');
    return f(mon)+'–'+f(sun);
  }
  let nlDayRange = 'this_week';

  // --- Mánaðaruppgjör: month-end cumulative snapshots → charge = delta ---
  // byMonth (úr /api/nlsh-dashboard) gefur lifandi uppsafnaða stöðu FYRIR HVERN
  // mánuð sem til er gögn um — svo hægt er að festa (loka) HVAÐA fyrri mánuð
  // sem er, ekki bara núverandi, sem bakfyllir mánuði sem gleymdist að loka
  // (t.d. júní/júlí — ósk Agnars) án þess að þurfa að giska á töluna.
  async function loadMonthly(currentCum, canLock, byMonth){
    const box=document.getElementById('nl-monthly'); if(!box) return;
    const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    let snaps=[];
    try{ const r=await fetch('/api/nlsh-monthly'); const j=await r.json(); snaps=j.snapshots||[]; }catch(_){}
    const lockedMonths=new Set(snaps.map(s=>s.month));
    const now=new Date(), curM=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
    const rows=snaps.map(s=>({month:s.month,cum:+s.cumulative_m_vsk,note:s.note,locked:true}));
    // Bæta við ÖLLUM mánuðum úr byMonth sem eiga enga föstu (locked) færslu enn —
    // ekki bara núverandi mánuð — svo eldri ólokaðir mánuðir birtist líka.
    for(const m of (byMonth||[])){
      if(lockedMonths.has(m.month)) continue;
      rows.push({month:m.month, cum:Math.round(m.cum_revenue_m_vsk), note:m.month===curM?'lifandi staða':'ólokað — smelltu til að festa', locked:false});
    }
    // Núverandi mánuður án nokkurra kláraðra gata enn (byMonth tómt) — sýna samt.
    if(currentCum!=null && !lockedMonths.has(curM) && !rows.find(r=>r.month===curM)) rows.push({month:curM,cum:Math.round(currentCum),note:'lifandi staða',locked:false});
    rows.sort((a,b)=>a.month.localeCompare(b.month));
    const ML=['jan','feb','mar','apr','maí','jún','júl','ágú','sep','okt','nóv','des'];
    const ml=m=>{const p=m.split('-');return ML[+p[1]-1]+'. '+p[0];};
    let prev=null;
    const trs=rows.map(r=>{ const delta=prev==null?null:r.cum-prev; prev=r.cum;
      const lockBtn=r.locked?'':`<button type="button" class="tv-btn nl-lock-month" data-month="${r.month}" data-cum="${r.cum}" style="padding:2px 9px;font-size:11px">📸 Loka</button>`;
      return `<tr><td>${ml(r.month)}</td><td>${r.locked?num(r.cum):('<b>'+num(r.cum)+'</b> <span style=\"color:var(--muted-2);font-size:11px\">(ólæst)</span>')}</td><td style="font-weight:700">${delta==null?'<span style=\"color:var(--muted-2)\">—</span>':kr(delta)}</td><td style="color:var(--muted-2);font-size:11px;text-align:left">${esc(r.note||'')}</td><td>${lockBtn}</td></tr>`;
    }).join('');
    box.innerHTML=`<div class="nl-tw"><table class="nl-t">
      <thead><tr><th>Mánuður</th><th>Heildarstaða m.vsk</th><th>Til að rukka (Δ)</th><th>Athugasemd</th><th></th></tr></thead>
      <tbody>${trs}</tbody></table></div>
      <span class="nl-note">Smelltu „📸 Loka" á hvaða ólæstan mánuð sem er (líka eldri, gleymda) til að festa stöðuna — rukkun reiknast sem breyting frá fyrri mánuði.</span>`;
    box.querySelectorAll('.nl-lock-month').forEach(btn=>{
      btn.onclick=async()=>{ btn.disabled=true; btn.textContent='Vista…';
        try{ await fetch('/api/nlsh-monthly',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({month:btn.dataset.month,cumulative_m_vsk:Math.round(Number(btn.dataset.cum)),note:'Lokað af notanda'})}); }catch(_){}
        loadMonthly(currentCum,canLock,byMonth);
      };
    });
  }

  // --- shared notes / messages (manager ↔ staff) ---
  const NOTE_AUTHOR='Stjórnandi';
  function fmtTs(s){ const t=new Date(s); if(isNaN(t)) return ''; return t.toLocaleString('is-IS',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}); }
  async function loadNotes(){
    const box=document.getElementById('nl-notes'); if(!box) return;
    const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    let notes=[];
    try{ const r=await fetch('/api/nlsh-notes'); const j=await r.json(); if(j.error) throw 0; notes=j.notes||[]; }catch(_){}
    const keepA=(document.getElementById('nl-note-author')||{}).value;
    const keepB=(document.getElementById('nl-note-body')||{}).value;
    if(document.activeElement && document.activeElement.id==='nl-note-body') return; // don't clobber while typing
    box.innerHTML=`<div class="nl-thread" id="nl-thread">${notes.length?notes.map(n=>`<div class="nl-msg"><div class="nl-msg-h"><b>${esc(n.author)}</b> · ${fmtTs(n.created_at)}</div><div class="nl-msg-b">${esc(n.body)}</div></div>`).join(''):'<div style="color:var(--muted-2);font-size:12px;padding:6px">Engin skilaboð enn — skrifaðu fyrsta skilaboðið hér að neðan.</div>'}</div>
      <div class="nl-compose"><input id="nl-note-author" class="nl-note-author" placeholder="Nafn" value="${esc(keepA||NOTE_AUTHOR)}">
      <textarea id="nl-note-body" class="nl-note-body" placeholder="Skrifaðu skilaboð eða minnispunkt…">${esc(keepB||'')}</textarea>
      <button id="nl-note-send" class="tv-btn nl-note-send" type="button">Senda</button></div>`;
    const th=box.querySelector('#nl-thread'); if(th) th.scrollTop=th.scrollHeight;
    box.querySelector('#nl-note-send').onclick=async()=>{
      const author=(box.querySelector('#nl-note-author').value||'').trim()||'—';
      const body=(box.querySelector('#nl-note-body').value||'').trim();
      if(!body){ box.querySelector('#nl-note-body').focus(); return; }
      const btn=box.querySelector('#nl-note-send'); btn.disabled=true; btn.textContent='Sendi…';
      try{ await fetch('/api/nlsh-notes',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({author,body})}); }catch(_){}
      box.querySelector('#nl-note-body').value=''; loadNotes();
    };
  }

  async function load(){
    const minKynslod = __synKynslod;   // 18.09.2026 — sjá „Sýnar-kynslóð" við render()
    const meta=document.getElementById('nl-meta'); meta.textContent='Sækir…';
    let d;
    try{ const r=await fetch('/api/nlsh-dashboard?range='+encodeURIComponent(nlDayRange)); d=await r.json(); if(d.error) throw new Error(d.error); }
    catch(e){ if(synUrelt(minKynslod)) return; meta.textContent='Villa: '+e.message; return; }
    // Notandinn fór á aðra sýn meðan beðið var eftir svarinu (nlsh-dashboard er þungt).
    // $view hefur verið skrifað yfir, svo nl-cards / nl-charts / nl-day / nl-month /
    // nl-week / nl-staff eru öll horfin. Áður kastaði fyrsta skrifið hér að neðan
    // „Cannot set properties of null (setting 'innerHTML')" (villur-taflan, /#skyrslur).
    // Við hættum hljóðlega — og sleppum um leið loadMonthly() og mountNlshSections().
    if(synUrelt(minKynslod)) return;
    meta.textContent = d.only_done ? 'aðeins kláruð göt' : 'öll göt';
    document.querySelectorAll('.nl-range-btn').forEach(b=>b.classList.toggle('active', b.dataset.range===nlDayRange));
    const dayLbl={this_week:'þessa viku',last_week:'síðustu viku',this_month:'þennan mánuð',last_month:'síðasta mánuð'}[nlDayRange]||'síðustu 2 vikur';
    const dlEl=document.getElementById('nl-day-label'); if(dlEl) dlEl.textContent='('+dayLbl+')';

    document.getElementById('nl-cards').innerHTML = [
      card('Heildartekjur (m. vsk)', kr(d.totals.revenue_m_vsk), num(d.totals.heilar)+' heildir'),
      card('Göt kláruð', num(d.totals.holes), d.totals.unmapped_stakar?num(d.totals.unmapped_stakar)+' óflokkuð':''),
      card('Vinnustundir', num(d.totals.hours)+' klst', ''),
      card('Afköst', (d.totals.holes_per_hour!=null?Number(d.totals.holes_per_hour).toLocaleString('is-IS'):'—')+' göt/klst', '', 'var(--green)')
    ].join('');
    if (typeof window.mountNlshSections === 'function') window.mountNlshSections();

    // Weekly evolution charts (holes + revenue)
    const wk = d.byWeek || [];
    document.getElementById('nl-charts').innerHTML =
      chartCard('Göt per viku', '▮ vikuleg · — uppsafnað (<b>'+num(d.totals.holes)+'</b>)',
        svgChart(wk,{bar:'holes',line:'cum_holes',barColor:'var(--blue-bg)',lineColor:'var(--blue-deep)',fmt:num})) +
      chartCard('Tekjur per viku (m. vsk)', '▮ vikuleg · — uppsafnað (<b>'+kr(d.totals.revenue_m_vsk)+'</b>)',
        svgChart(wk,{bar:'revenue_m_vsk',line:'cum_revenue_m_vsk',barColor:'var(--warn-line)',lineColor:'var(--red)',fmt:kr}));

    // Göt kláruð per dag — síðustu 2 vikur (samfellt 14-daga gluggi)
    const day = d.byDay || [];
    const dMax = Math.max(1, ...day.map(x=>x.holes));
    const WD = ['su','má','þr','mi','fi','fö','la'];
    document.getElementById('nl-day').innerHTML = `<table class="nl-t">
      <thead><tr><th>Dagur</th><th>Göt kláruð</th><th></th><th>Tekjur m.vsk</th></tr></thead>
      <tbody>${day.map(x=>{
        const dt=new Date(x.date+'T00:00:00Z');
        const lbl=WD[dt.getUTCDay()]+'&nbsp;'+x.date.slice(8,10)+'.'+x.date.slice(5,7)+'.';
        const wknd=(dt.getUTCDay()===0||dt.getUTCDay()===6);
        return `<tr${wknd?' style="color:var(--muted-2);background:var(--bg-2)"':''}><td>${lbl}</td><td>${num(x.holes)}</td><td style="text-align:left">${bar(x.holes,dMax)}</td><td>${x.revenue_m_vsk?kr(x.revenue_m_vsk):'—'}</td></tr>`;
      }).join('')}</tbody>
      <tfoot><tr><td>Samtals (14 dagar)</td><td>${num(d.byDayTotal||0)}</td><td></td><td>${kr(d.byDayRevTotal||0)}</td></tr></tfoot></table>`;

    // Mánaðaruppgjör (snapshot-delta billing) — uses the live cumulative
    loadMonthly(d.totals.revenue_m_vsk, true, d.byMonth);

    // Per month
    document.getElementById('nl-month').innerHTML = `<table class="nl-t">
      <thead><tr><th>Mánuður</th><th>Göt</th><th>Tekjur m.vsk</th><th>Uppsafnað</th><th>Klst</th></tr></thead>
      <tbody>${d.byMonth.map(m=>`<tr><td>${mLabel(m.month)}</td><td>${num(m.holes)}</td><td>${kr(m.revenue_m_vsk)}</td><td>${kr(m.cum_revenue_m_vsk)}</td><td>${num(m.hours)}</td></tr>`).join('')}</tbody></table>`;

    // Per week (with bar)
    const wMax=Math.max(1,...d.byWeek.map(w=>w.holes));
    document.getElementById('nl-week').innerHTML = `<table class="nl-t">
      <thead><tr><th>Vika</th><th>Göt</th><th></th><th>Uppsafnað</th><th>Klst</th></tr></thead>
      <tbody>${d.byWeek.map(w=>`<tr><td>${w.week.replace('-W','&nbsp;v')} <span style="color:var(--muted-2);font-weight:400">${isoWeekRange(w.week)}</span></td><td>${num(w.holes)}</td><td style="text-align:left">${bar(w.holes,wMax)}</td><td>${num(w.cum_holes)}</td><td>${num(w.hours)}</td></tr>`).join('')}</tbody></table>`;

    // Per staff (clickable rows → per-week + per-day drill-down)
    document.getElementById('nl-staff').innerHTML = `<table class="nl-t">
      <thead><tr><th>#</th><th>Starfsmaður</th><th>Göt</th><th>Klst</th><th>Göt/klst</th></tr></thead>
      <tbody>${d.byStaff.map(s=>`<tr class="nl-staff-row" data-nr="${s.nr}" title="Smelltu fyrir sundurliðun"><td>${s.nr}</td><td>${s.name} <span style="color:var(--blue-bg)">▸</span></td><td>${num(s.holes)}</td><td>${num(s.hours)}</td><td>${s.holes_per_hour??'—'}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="2">Samtals</td><td>${num(d.totals.holes)}</td><td>${num(d.totals.hours)}</td><td>${d.totals.holes_per_hour??'—'}</td></tr></tfoot></table>`;
    const escH=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    function miniTbl(rows,key,fmtK,head){
      if(!rows.length) return '<div style="padding:10px;color:var(--muted-2);font-size:12px">Engin gögn</div>';
      return `<table class="nl-t"><thead><tr><th>${head}</th><th>Göt</th><th>Klst</th><th>Göt/klst</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${fmtK(r[key])}</td><td>${num(r.holes)}</td><td>${num(r.hours)}</td><td>${r.hours?Math.round(r.holes/r.hours*100)/100:'—'}</td></tr>`).join('')}</tbody></table>`;
    }
    function showStaffDetail(nr){
      const st=(d.byStaff||[]).find(s=>s.nr===nr)||{};
      const wks=(d.byStaffWeek||[]).filter(r=>r.nr===nr).sort((a,b)=>a.week.localeCompare(b.week));
      const days=(d.byStaffDay||[]).filter(r=>r.nr===nr).sort((a,b)=>a.date.localeCompare(b.date));
      const el=document.getElementById('nl-staff-detail');
      el.innerHTML=`<div class="nl-detail"><div class="nl-detail-h"><span>${escH(st.name||('Starfsmaður '+nr))} — ${num(st.holes)} göt · ${num(st.hours)} klst</span><button class="nl-detail-x" type="button">✕ Loka</button></div>
        <div class="nl-detail-grid">
          <div><div class="nl-detail-t">📆 Per viku</div><div class="nl-tw">${miniTbl(wks,'week',w=>w.replace(/^\d+-W/,'v'),'Vika')}</div></div>
          <div><div class="nl-detail-t">📅 Per dag</div><div class="nl-tw" style="max-height:300px;overflow-y:auto">${miniTbl(days,'date',dd=>dd.slice(5).replace('-','.'),'Dagur')}</div></div>
        </div></div>`;
      el.querySelector('.nl-detail-x').onclick=()=>{el.innerHTML='';};
      el.scrollIntoView({behavior:'smooth',block:'nearest'});
    }
    document.querySelectorAll('#nl-staff .nl-staff-row').forEach(tr=>tr.addEventListener('click',()=>showStaffDetail(+tr.dataset.nr)));

    // Performance matrix: staff × week (window = previous month + current
    // month, i.e. maí & júní right now), cell = göt / klst.
    const sw = d.byStaffWeek || [];
    const nameByNr = {}; (d.byStaff||[]).forEach(s=>{ nameByNr[s.nr]=s.name; });
    const _now = new Date();
    const wstart = new Date(_now.getFullYear(), _now.getMonth()-1, 1);
    const wkeys = []; const _seen = new Set();
    for(let dd=new Date(wstart); dd<=_now; dd.setDate(dd.getDate()+1)){
      const k=isoWeekKey(dd); if(!_seen.has(k)){ _seen.add(k); wkeys.push(k); }
    }
    const inWin = sw.filter(r=>wkeys.includes(r.week));
    const byNr = {};
    inWin.forEach(r=>{
      const o = byNr[r.nr] || (byNr[r.nr] = { tot:{holes:0,hours:0}, wks:{} });
      o.wks[r.week]=r; o.tot.holes+=r.holes; o.tot.hours+=r.hours;
    });
    const staffRows = Object.entries(byNr).sort((a,b)=>b[1].tot.holes-a[1].tot.holes);
    const MONL=['janúar','febrúar','mars','apríl','maí','júní','júlí','ágúst','september','október','nóvember','desember'];
    document.getElementById('nl-perf-label').textContent='— '+MONL[wstart.getMonth()]+' & '+MONL[_now.getMonth()]+' · göt / klst í hverri viku';
    const winTot = staffRows.reduce((a,[,o])=>{a.holes+=o.tot.holes;a.hours+=o.tot.hours;return a;},{holes:0,hours:0});
    document.getElementById('nl-perf').innerHTML = staffRows.length ? `<table class="nl-t">
      <thead><tr><th>Starfsmaður</th>${wkeys.map(w=>`<th title="${isoWeekRange(w)}">${w.replace(/^\d+-W/,'v')}<br><span style="font-weight:400;font-size:9px;color:var(--muted-2);text-transform:none">${isoWeekRange(w)}</span></th>`).join('')}<th>Samtals</th><th>Göt/klst</th></tr></thead>
      <tbody>${staffRows.map(([nr,o])=>`<tr><td>${nameByNr[nr]||('Starfsmaður '+nr)}</td>${
        wkeys.map(w=>{ const c=o.wks[w];
          if(!c||(!c.holes&&!c.hours)) return '<td style="color:var(--blue-bg)">·</td>';
          return `<td title="${c.holes} göt · ${c.hours} klst"><b>${c.holes||0}</b><span style="color:var(--muted-2)">/${Math.round(c.hours)||0}</span></td>`;
        }).join('')
      }<td><b>${o.tot.holes}</b><span style="color:var(--muted-2)">/${Math.round(o.tot.hours)}</span></td><td>${o.tot.hours?Math.round(o.tot.holes/o.tot.hours*100)/100:'—'}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Samtals</td>${wkeys.map(w=>{
        const t=inWin.filter(r=>r.week===w).reduce((a,r)=>{a.h+=r.holes;a.k+=r.hours;return a;},{h:0,k:0});
        return `<td><b>${t.h}</b><span style="color:var(--muted-2)">/${Math.round(t.k)}</span></td>`;
      }).join('')}<td><b>${winTot.holes}</b><span style="color:var(--muted-2)">/${Math.round(winTot.hours)}</span></td><td>${winTot.hours?Math.round(winTot.holes/winTot.hours*100)/100:'—'}</td></tr></tfoot></table>`
      : '<div style="padding:14px;color:var(--muted-2);font-size:13px">Engin gögn í þessum mánuðum.</div>';

    // Per verkliður (contract status) — markmiðið er PER TÍMABIL: þegar búið fer
    // yfir target sýnir "Markmið" þrepað (target–target×tier), ekki bara >100%
    // endalaust (ósk Agnars: "600x2=1200, % sé 917 af 1200"). "Handvirk
    // leiðrétting" leyfir að stilla stakar-töluna handvirkt (t.d. röng Ajour-
    // flokkun) — vistast í app_kv þar til hún er fjarlægð (sett á 0/tómt).
    document.getElementById('nl-verk').innerHTML = `<table class="nl-t">
      <thead><tr><th>Verk</th><th>Verkliður</th><th>Búið</th><th>Markmið</th><th>%</th><th>Heildir</th><th>Verð/heild</th><th>Tekjur m.vsk</th><th>Handvirk leiðr.</th></tr></thead>
      <tbody>${d.byVerk.map(v=>`<tr><td>${v.verk_nr}</td><td style="text-align:left">${v.label}</td><td>${num(v.stakar)}</td><td>${v.tier>1?(num(v.target)+'–'+num(v.eff_target)):num(v.target)}</td><td style="text-align:left;white-space:nowrap">${v.pct==null?'—':`<span class="nl-pctbar"><i style="width:${Math.min(100,v.pct)}%;background:${v.pct>=80?'var(--green)':v.pct>=50?'var(--gold)':'var(--red)'}"></i></span><span class="nl-pct" style="color:${v.pct>=80?'var(--green)':v.pct>=50?'var(--gold-deep)':'var(--red)'};font-weight:600">${v.pct}%</span>`}</td><td>${v.heilar}</td><td>${kr(v.rate_m_vsk)}</td><td>${kr(v.amount_m_vsk)}</td><td><input type="number" class="nl-verk-ov" data-verk="${v.verk_nr}" value="${v.override||''}" placeholder="0" title="Leiðréttir BÚIÐ (stakar) — t.d. -50 eða +50. Tómt/0 = engin leiðrétting."></td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="5">Samtals</td><td>${num(d.totals.heilar)}</td><td></td><td>${kr(d.totals.revenue_m_vsk)}</td><td></td></tr></tfoot></table>`;
    document.querySelectorAll('.nl-verk-ov').forEach(inp=>{
      inp.addEventListener('change', async ()=>{
        const verk_nr=inp.dataset.verk, delta=Number(inp.value)||0;
        inp.disabled=true;
        try{
          await fetch('/api/nlsh-dashboard',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({verk_nr,delta})});
          await load();
        }catch(_){ inp.disabled=false; }
      });
    });
  }
  document.getElementById('nl-refresh').onclick=()=>{ load(); if(window.__nlStadaReload) window.__nlStadaReload(); };
  // Mánaðarlokaskýrslan — sameiginleg eining (js/nlsh-stada.js), sama og á /nlsh.html.
  if(typeof window.mountNlshStada==='function') window.mountNlshStada();
  // Beint á #nlsh: render keyrir áður en defer-skriftan er komin — án þessa vantaði skýrsluna og öryggisféð.
  else document.addEventListener('DOMContentLoaded', ()=>{ if(window.mountNlshStada) window.mountNlshStada(); }, {once:true});
  document.querySelectorAll('.nl-range-btn').forEach(b=>{ b.onclick=()=>{ nlDayRange=b.dataset.range; load(); }; });
  // 🔄 Uppfæra gögn úr Drive: finna nýjustu Ajour-skrána → background-innlestur
  // → polla stöðuna → endurhlaða talnaefnið þegar state=done.
  const updBtn=document.getElementById('nl-update');
  if(updBtn) updBtn.onclick=async()=>{
    updBtn.disabled=true; const orig='🔄 Uppfæra gögn úr Drive';
    try{
      updBtn.textContent='🔍 Leita að nýjustu skrá…';
      const r=await fetch('/api/nlsh-update'); const d=await r.json();
      if(!r.ok||d.error) throw new Error(d.error||('HTTP '+r.status));
      updBtn.textContent='⏳ Les inn: '+(d.file||'').slice(0,34)+'…';
      const t0=Date.now();
      while(Date.now()-t0 < 14*60*1000){
        await new Promise(s=>setTimeout(s,3000));
        const sr=await fetch('/api/nlsh-update?status=1'); const st=await sr.json();
        if(st.state==='done'){ updBtn.textContent='✓ '+(st.upserted||0)+' raðir inn — endurnýja…'; await load(); break; }
        if(st.state==='error') throw new Error(st.error||'Innlestur mistókst');
        updBtn.textContent='⏳ '+(st.parsed||0)+' lesnar / '+(st.upserted||0)+' vistaðar…';
      }
      setTimeout(()=>{updBtn.textContent=orig;},4000);
    }catch(e){
      updBtn.textContent='⚠ '+String(e.message||e).slice(0,40);
      setTimeout(()=>{updBtn.textContent=orig;},6000);
    }finally{ updBtn.disabled=false; }
  };
  // ⚠ Ajour óvirkt (18.09.2026): Ajour kemur aðeins inn þegar brúartölva sækir það. Þegar
  // síðasta sókn bilaði (útrunnin innskráning) eða engin sókn hefur tekist í >80 klst
  // stendur það skýrt efst á síðunni — tölurnar fyrir neðan ná þá aðeins að „nýjast".
  const ajourOvirkt = async () => {
    const box = document.getElementById('nl-ajour-ovirkt'); if(!box) return;
    try{
      const d = await fetch('/api/data-sources-status',{cache:'no-store'}).then(r=>r.json());
      const a = (d.sources||[]).find(s=>s.key==='ajour');
      if(!a || !a.inactive){ box.innerHTML=''; return; }
      const dm = iso => { const x=new Date(iso); return isNaN(x)?'—':String(x.getDate()).padStart(2,'0')+'/'+String(x.getMonth()+1).padStart(2,'0'); };
      box.innerHTML = '<div style="background:var(--red-bg);border:1px solid var(--red-line);border-radius:12px;padding:12px 16px;margin:12px 0;font-size:13px;color:var(--red);line-height:1.5">'
        + '⚠️ <b>Ajour er óvirkt</b> — '+String(a.inactive_reason||'engin sókn nýlega').replace(/[<>&]/g,'')
        + '. Tölurnar hér ná aðeins til <b>'+dm(a.newest_real)+'</b>'+(a.last_import?' (síðast sótt '+dm(a.last_import)+')':'')
        + '. Smelltu á <b>↻ Samstilla Ajour</b> — ef engin brúartölva svarar þarf að kveikja á skrifstofu- eða heimatölvunni.</div>';
    }catch(_){ box.innerHTML=''; }
  };
  ajourOvirkt();
  if(window.__nlAjourSync) document.removeEventListener('hub-sync-done', window.__nlAjourSync);
  window.__nlAjourSync = ev => { if(ev && ev.detail && ev.detail.wf==='ajour' && document.getElementById('nl-cards')){ load(); ajourOvirkt(); } };
  document.addEventListener('hub-sync-done', window.__nlAjourSync);
  const shareBtn=document.getElementById('nl-share');
  if(shareBtn) shareBtn.onclick=async()=>{
    const url=location.origin+'/nlsh.html';
    try{ await navigator.clipboard.writeText(url); const o=shareBtn.textContent; shareBtn.textContent='✓ Hlekkur afritaður'; setTimeout(()=>shareBtn.textContent=o,2000); }
    catch(_){ window.prompt('Afritaðu hlekkinn og sendu starfsmanni:', url); }
  };
  load();
  loadNotes();
  clearInterval(window.__nlNotesPoll);
  // 09.09.2026: var an visibilityState-varnar og sotti /api/nlsh-notes a 15 s
  // fresti - 240 koll a klst ur einum opnum flipa, lika thegar enginn horfdi.
  // Sama vorn og linan 2166 hefur haft allan timann. 15 s -> 45 s og faldur
  // flipi kostar ekkert; ferskt er sott strax vid visibilitychange.
  window.__nlNotesPoll=setInterval(function(){ if(document.visibilityState==="visible") loadNotes(); },45000);
  document.addEventListener("visibilitychange", function(){ if(document.visibilityState==="visible") loadNotes(); });
}
