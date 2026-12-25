/* hub/renderHreyfingar.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderHreyfingar

/* ====================== VERÐSKRÁ (rate / pricing-guide editor) ====================== */
async function renderHreyfingar(t){
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const num = n => (Math.round(n||0)).toLocaleString('is-IS');
  const kr  = n => num(n) + ' kr';
  const krM = n => Math.abs(n)>=1e6 ? (Math.round(n/1e5)/10).toLocaleString('is-IS')+' m' : num(n);
  // Falin fyrirtæki: EINN vidmot-lykill per kt (hy_hidden.<kt> = true/false) svo tvær vélar sem fela sitt hvort
  // fyrirtækið yfirskrifi ekki hvor aðra; gamla localStorage-fylkið er aðeins einskiptis upphafsgildi.
  const HKEY = 'hy_hidden';
  const loadHidden = () => {
    try{
      const m = vidmotMengi(HKEY + '.');
      if(Object.keys(m).length || (state.ui && state.ui.vidmot && Object.keys(state.ui.vidmot).some(k => k.indexOf(HKEY + '.') === 0))) return new Set(Object.keys(m));
      return new Set(JSON.parse(localStorage.getItem(HKEY)||'[]'));
    }catch(_){ return new Set(); }
  };
  const saveHidden = (s, kt) => { try{ if(kt) vidmotSetja(HKEY + '.' + kt, s.has(kt)); }catch(_){} };
  let hidden = loadHidden();
  let showHidden = false;
  const balCol = b => b>1000 ? 'var(--red-dark)' : (b<-1000 ? 'var(--green)' : 'var(--blue-deep)');

  $view.innerHTML = `
    <div class="rg-wrap">
      <div class="rg-header">
        <div>
          <h1 class="rg-h1">Hreyfingaryfirlit <span class="rg-sub" id="hy-meta">Sækir…</span></h1>
          <div class="rg-sub-line">Viðskiptareikningur per fyrirtæki — reikningar (debet, m.vsk) og greiðslur (kredit). Staða = ógreiddir reikningar, eins og bókhaldið (Viðskiptakröfur). Bankainnborganir eru sýndar með til upplýsinga (breyta ekki stöðu).</div>
        </div>
        <div class="rg-controls">
          <select id="hy-year" style="padding:8px 11px;border:1px solid var(--border,var(--edge));border-radius:8px;font:inherit;font-size:13px">
            <option value="">Allt (síðan byrjun)</option>
            ${Array.from({length:4},(_,i)=>new Date().getFullYear()-i).map(y=>'<option value="'+y+'"'+(y===new Date().getFullYear()?' selected':'')+'>'+y+'</option>').join('')}
          </select>
          <input id="hy-search" type="search" placeholder="🔍 Leita…" style="padding:8px 11px;border:1px solid var(--border,var(--edge));border-radius:8px;font:inherit;font-size:13px;min-width:170px">
          <button id="hy-hidtoggle" class="tv-btn" type="button"></button>
          <button id="hy-refresh" class="tv-btn" type="button"><span class="tv-refresh-icon">↻</span> Sækja</button>
        </div>
      </div>
      <div id="hy-cards" class="nl-cards"></div>
      <h3 class="nl-h3">Staða per fyrirtæki <span class="nl-note">(rautt = skuldar okkur · grænt = inneign)</span></h3>
      <div id="hy-overview" class="hy-ov"></div>
      <h3 class="nl-h3">Viðskiptareikningar <span class="nl-note">(smelltu á fyrirtæki fyrir hreyfingar · 🙈 til að fela)</span></h3>
      <div id="hy-list"></div>
    </div>
    <style>
      .hy-ov{background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:10px;padding:12px 16px;box-shadow:0 1px 3px rgba(0,0,0,.05);margin-bottom:6px}
      .hy-ovr{display:grid;grid-template-columns:170px 1fr 110px;align-items:center;gap:10px;padding:3px 0;font-size:12.5px}
      .hy-ovr .nm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--text,var(--ink));font-weight:600;cursor:pointer}
      .hy-ovr .nm:hover{text-decoration:underline}
      .hy-ovbar{height:16px;border-radius:4px;min-width:2px}
      .hy-ovv{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
      .hy-c{background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:12px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,.05);overflow:hidden;transition:opacity .15s}
      .hy-c.hid{opacity:.5}
      .hy-ch{display:grid;grid-template-columns:1fr auto auto;gap:16px;align-items:center;padding:13px 16px;cursor:pointer}
      .hy-ch:hover{background:var(--row-hover,var(--tbl-header))}
      .hy-nm{font-weight:700;font-size:15px;color:var(--text,var(--ink))}
      .hy-nm .kt{font-weight:400;font-size:11px;color:var(--text-dim,var(--muted));margin-left:7px}
      .hy-sub{font-size:11.5px;color:var(--text-dim,var(--muted));margin-top:3px}
      .hy-stat{display:flex;gap:18px;text-align:right}
      .hy-stat .l{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:var(--text-dim,var(--muted))}
      .hy-stat .v{font-size:14px;font-weight:700;font-variant-numeric:tabular-nums;margin-top:1px}
      .hy-actions{display:flex;gap:6px;align-items:center}
      .hy-ic{border:none;background:var(--blue-bg);border-radius:7px;cursor:pointer;font-size:13px;padding:5px 9px;line-height:1}
      .hy-ic:hover{background:var(--blue-bg)}
      .hy-body{display:none;border-top:1px solid var(--border,var(--line));padding:14px 16px;background:var(--header-bg,var(--blue-bg))}
      .hy-c.open .hy-body{display:block}
      .hy-chart{background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:9px;padding:10px 12px 4px;margin-bottom:12px}
      .hy-chart svg{width:100%;height:auto;display:block;overflow:visible}
      .hy-leg{font-size:11px;color:var(--text-dim,var(--muted));margin-bottom:4px}
      .hy-leg b{font-weight:700}
      .hy-leg .dot{display:inline-block;width:9px;height:9px;border-radius:2px;margin:0 3px 0 10px;vertical-align:middle}
      table.hy-t{width:100%;border-collapse:collapse;font-size:12.5px;background:var(--card-bg,#fff);border-radius:8px;overflow:hidden}
      .hy-t th,.hy-t td{padding:7px 11px;border-bottom:1px solid var(--border,var(--line));text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
      .hy-t th{background:var(--header-bg,var(--bg-2));font-size:10px;text-transform:uppercase;letter-spacing:.03em;color:var(--text-dim,var(--muted));position:sticky;top:0}
      .hy-t td:first-child,.hy-t th:first-child,.hy-t td:nth-child(2),.hy-t th:nth-child(2){text-align:left}
      .hy-t tr:last-child td{border-bottom:none}
      .hy-tw{max-height:340px;overflow-y:auto;border:1px solid var(--border,var(--line));border-radius:8px}
      .hy-deb{color:var(--red-dark)}.hy-cre{color:var(--green)}
      .hy-hint{font-size:10.5px;color:var(--muted)}
      .hy-pdf{color:inherit;text-decoration:none;border-bottom:1px dotted var(--gold,#b8923a);cursor:pointer}.hy-pdf:hover{color:var(--gold,#b8923a)}
    </style>`;

  // cumulative invoiced vs paid line chart
  function dualLine(months){
    const m=months.filter(x=>x.ym);
    if(m.length<2) return '<div style="font-size:11px;color:var(--muted-2);padding:6px 2px">Of fáir mánuðir fyrir graf</div>';
    const W=560,H=120,P={l:4,r:4,t:10,b:18},iw=W-P.l-P.r,ih=H-P.t-P.b,n=m.length;
    const max=Math.max(1,...m.map(x=>Math.max(x.cum_invoiced,x.cum_paid)));
    const X=i=>P.l+iw*i/(n-1), Y=v=>P.t+ih-ih*(v/max);
    const path=(k)=>{let d='';m.forEach((x,i)=>d+=(i?'L':'M')+X(i).toFixed(1)+','+Y(x[k]).toFixed(1)+' ');return d;};
    const area=path('cum_invoiced')+'L'+X(n-1).toFixed(1)+','+Y(0).toFixed(1)+' L'+X(0).toFixed(1)+','+Y(0).toFixed(1)+' Z';
    const step=Math.max(1,Math.ceil(n/8));
    let xl='';m.forEach((x,i)=>{if(i%step===0||i===n-1){const[y,mo]=x.ym.split('-');xl+=`<text x="${X(i).toFixed(1)}" y="${H-5}" text-anchor="middle" fill="var(--muted-2)" font-size="9">${mo}.${y.slice(2)}</text>`;}});
    return `<svg viewBox="0 0 ${W} ${H}" role="img">
      <line x1="${P.l}" y1="${(P.t+ih).toFixed(1)}" x2="${W-P.r}" y2="${(P.t+ih).toFixed(1)}" stroke="var(--line)"/>
      <path d="${area}" fill="var(--red-dark)" opacity="0.07"/>
      <path d="${path('cum_invoiced')}" fill="none" stroke="var(--red-dark)" stroke-width="2" stroke-linejoin="round"/>
      <path d="${path('cum_paid')}" fill="none" stroke="var(--green)" stroke-width="2" stroke-linejoin="round"/>
      ${xl}</svg>`;
  }
  const KIND={reikningur:'🧾 Reikningur',kreditnota:'↩︎ Kreditnóta',kreditfaersla:'↩︎ Kreditfærsla'};
  // greiðslu-merki eftir uppruna (Payday / banki / hvort tveggja)
  const PAYLBL={payday:'💰 Greitt (Payday)',banki:'🏦 Innborgun (banki)','payday+banki':'💰 Greitt (Payday+banki)'};

  // Árssían (13.12.2026) — valið ár vistast á þjóninum (state.ui), eins á öllum vélum (regla 15.10.2026).
  (function(){
    const ySel=document.getElementById('hy-year');
    try{ const saved=(window.state&&state.ui&&state.ui.hy_year)||''; if(saved&&ySel.querySelector('option[value="'+saved+'"]')) ySel.value=saved; }catch(_){}
    ySel.addEventListener('change',()=>{ try{ state.ui.hy_year=ySel.value; save(); }catch(_){} load(); });
  })();

  async function load(){
    const meta=document.getElementById('hy-meta'); meta.textContent='Sækir…';
    const ySel=document.getElementById('hy-year'), ar=ySel?ySel.value:'';
    let d;
    try{ const r=await fetch('/api/hreyfingar'+(ar?('?ar='+encodeURIComponent(ar)):''),{cache:'no-store'}); d=await r.json(); if(d.error) throw new Error(d.error); }
    catch(e){ meta.textContent='Villa: '+e.message; return; }
    if(!meta.isConnected) return;   // 16.12.2026 (villa #8): notandinn fór meðan beðið var
    const T=d.totals||{};
    meta.textContent=T.customer_count+' fyrirtæki'+(ar?(' · hreyfingar '+ar):' · allt')+' · '+new Date(d.generated_at).toLocaleString('is-IS');

    document.getElementById('hy-cards').innerHTML=[
      `<div class="nl-card"><div class="nl-card-l">Reikningað ${ar||'í allt'}</div><div class="nl-card-v">${kr(T.invoiced)}</div></div>`,
      `<div class="nl-card"><div class="nl-card-l">Greitt (Payday) ${ar||'í allt'}</div><div class="nl-card-v" style="color:var(--green)">${kr(T.paid)}</div>${T.falid_n?`<div class="nl-card-s">${T.falid_n} ${T.falid_n===1?'falinn reikningur':'faldir reikningar'} · ${kr(T.falid_kr)} · ekki ${T.falid_n===1?'talinn':'taldir'} hér</div>`:''}</div>`,
      `<div class="nl-card"><div class="nl-card-l">Útistandandi staða í dag</div><div class="nl-card-v" style="color:var(--red-dark)">${kr(T.ogreitt??T.balance)}</div><div class="nl-card-s">${T.ogreitt_n??''} reikningar · sama tala og Skuldunautar · óháð árssíu${T.inneign?' · inneign kúnna '+kr(T.inneign):''}</div></div>`,
      `<div class="nl-card"><div class="nl-card-l">þar af í banka ${ar||'í allt'}</div><div class="nl-card-v" style="color:var(--blue)">${kr(T.bank_paid)}</div><div class="nl-card-s">kröfur + millifærslur</div></div>`,
    ].join('');

    // overview bars (top by |balance|)
    // Neikvæð staða er aðeins inneign ef hún stendur út af földum, ógreiddum reikningum kúnnans.
    const ov=[...d.customers].filter(c=>c.balance>1000||(c.balance<-1000&&c.balance_today+(c.falid_alls||0)<0)).sort((a,b)=>Math.abs(b.balance)-Math.abs(a.balance)).slice(0,15);
    const ovMax=Math.max(1,...ov.map(c=>Math.abs(c.balance)));
    document.getElementById('hy-overview').innerHTML = ov.map(c=>{
      const w=Math.round(Math.abs(c.balance)/ovMax*100), col=balCol(c.balance);
      return `<div class="hy-ovr"><div class="nm" data-kt="${c.kt}" title="${esc(c.name)}">${esc(c.name)}</div>
        <div><div class="hy-ovbar" style="width:${w}%;background:${col}"></div></div>
        <div class="hy-ovv" style="color:${col}">${kr(c.balance)}</div></div>`;
    }).join('') || '<div style="color:var(--muted-2);font-size:12px">Engar stöður</div>';
    document.querySelectorAll('#hy-overview .nm').forEach(el=>el.addEventListener('click',()=>{
      const c=document.querySelector('.hy-c[data-kt="'+el.dataset.kt+'"]');
      if(c){ c.classList.add('open'); c.scrollIntoView({behavior:'smooth',block:'center'}); }
    }));

    // customer cards
    const list=document.getElementById('hy-list');
    list.innerHTML=d.customers.map(c=>{
      const isHid=hidden.has(c.kt);
      const rows=c.movements.map(m=>{
        const isBank=m.kind==='banki', isPay=m.kind==='greidsla';
        const label0=isBank?'🏦 Innborgun (banki)':isPay?({handvirkt:'✋ Merkt greitt (dags óþekkt)',falid:'🙈 Falinn, ekki talinn með',bankatenging:'🏦 Greitt í banka'}[m.via]||'💰 Greitt (Payday)'):(KIND[m.kind]||m.kind);
        // 16.10.2026 (Agnar: „opna reikningana úr hreyfingarlistanum"): Payday-raðir með númeri verða hlekkur á
        // /api/payday-invoice-pdf?tilvisun=N (PDF-ið sjálft úr Payday, GET /invoices/{id}/pdf) — bæði tegund og tilvísun.
        const pdfHref=(!isBank && m.src==='payday' && m.ref && !/^#/.test(String(m.ref)))?('/api/payday-invoice-pdf?tilvisun='+encodeURIComponent(m.ref)):'';
        const lnk=(inner)=>pdfHref?`<a class="hy-pdf" href="${pdfHref}" target="_blank" rel="noopener" title="Opna reikning ${esc(m.ref)} (PDF úr Payday)">${inner}</a>`:inner;
        const label=isPay?label0:lnk(label0);
        const ref=isBank?`<span class="hy-hint">${esc(m.text||'banki')} · upplýsing</span>`:(m.ref?lnk((isPay?'R-':'')+esc(m.ref)):'');
        return `<tr${isBank?' style="opacity:.5"':''}>
          <td>${m.date ? m.date.split('-').reverse().join('/') : ''}</td>
          <td>${label}</td>
          <td>${ref}</td>
          <td class="hy-deb">${m.delta>0?kr(m.delta):''}</td>
          <td class="hy-cre">${m.delta<0?kr(Math.abs(m.delta)):''}</td>
          <td style="font-weight:600;color:${balCol(m.balance)}">${kr(m.balance)}</td>
        </tr>`;
      }).join('');
      // 13.12.2026: staða sem fylgdi inn í árið (?ar= virkt) — fremst í töflunni, svo árslistinn byrji ekki á núlli.
      const openRow=(ar&&c.opening_balance)?`<tr style="opacity:.7;font-style:italic"><td></td><td>Staða í upphafi ${esc(ar)}</td><td></td><td></td><td></td><td style="font-weight:600;color:${balCol(c.opening_balance)}">${kr(c.opening_balance)}</td></tr>`:'';
      return `<div class="hy-c${isHid?' hid':''}" data-kt="${c.kt}" data-name="${esc((c.name||'').toLowerCase())} ${c.kt}" data-hidden="${isHid?1:0}">
        <div class="hy-ch">
          <div><div class="hy-nm">${esc(c.name)}<span class="kt">${c.kt}</span></div>
            <div class="hy-sub">${c.n_invoices} reikningar · ${c.n_payments} greiðslur${c.falid_alls?' · 🙈 falið '+kr(c.falid_alls):''} · ${c.first_date ? c.first_date.split('-').reverse().join('/') : ''} → ${c.last_date ? c.last_date.split('-').reverse().join('/') : ''}</div></div>
          <div class="hy-stat">
            <div><div class="l">Reikningað</div><div class="v">${krM(c.invoiced)}</div></div>
            <div><div class="l">Greitt</div><div class="v" style="color:var(--green)">${krM(c.paid)}</div></div>
            <div><div class="l">🏦 þar af banki</div><div class="v" style="color:var(--blue)">${krM(c.bank_paid)}</div></div>
            <div><div class="l">${ar?'Staða í árslok':'Staða'}</div><div class="v" style="color:${balCol(c.balance)}">${kr(c.balance)}</div></div>
          </div>
          <div class="hy-actions">
            <button class="hy-ic hy-hide" type="button" title="${isHid?'Sýna':'Fela'} fyrirtæki">${isHid?'👁':'🙈'}</button>
            <span class="hy-ic hy-exp">▸</span>
          </div>
        </div>
        <div class="hy-body">
          <div class="hy-chart"><div class="hy-leg"><span class="dot" style="background:var(--red-dark)"></span>uppsafnað reikningað <b>${kr(c.invoiced)}</b><span class="dot" style="background:var(--green)"></span>uppsafnað greitt <b>${kr(c.paid)}</b>${c.credited?` · kreditnótur ${kr(c.credited)}`:''}</div>${dualLine(c.months)}</div>
          <div class="hy-tw"><table class="hy-t">
            <thead><tr><th>Dags</th><th>Tegund</th><th>Tilvísun / skýring</th><th>Debet</th><th>Kredit</th><th>Staða</th></tr></thead>
            <tbody>${openRow}${rows}</tbody></table></div>
        </div>
      </div>`;
    }).join('');

    function applyVis(){
      const q=(document.getElementById('hy-search').value||'').trim().toLowerCase();
      list.querySelectorAll('.hy-c').forEach(c=>{
        const isHid=c.dataset.hidden==='1';
        const matchQ=!q||c.dataset.name.includes(q);
        c.style.display = matchQ && (showHidden || !isHid) ? '' : 'none';
      });
      const hb=document.getElementById('hy-hidtoggle');
      hb.textContent=(showHidden?'🙈 Fela faldar':'👁 Sýna faldar')+' ('+hidden.size+')';
      hb.style.opacity=hidden.size?'1':'.5';
    }
    list.querySelectorAll('.hy-ch').forEach(h=>{
      const card=h.parentElement;
      h.addEventListener('click',e=>{
        if(e.target.closest('.hy-hide')) return;
        card.classList.toggle('open');
        h.querySelector('.hy-exp').textContent=card.classList.contains('open')?'▾':'▸';
      });
      h.querySelector('.hy-hide').addEventListener('click',e=>{
        e.stopPropagation();
        const kt=card.dataset.kt;
        if(hidden.has(kt)){ hidden.delete(kt); card.dataset.hidden='0'; card.classList.remove('hid'); h.querySelector('.hy-hide').textContent='🙈'; }
        else { hidden.add(kt); card.dataset.hidden='1'; card.classList.add('hid'); h.querySelector('.hy-hide').textContent='👁'; }
        saveHidden(hidden, kt); applyVis();
      });
    });
    document.getElementById('hy-search').oninput=applyVis;
    document.getElementById('hy-hidtoggle').onclick=()=>{ showHidden=!showHidden; applyVis(); };
    applyVis();
    // 16.10.2026: komið úr Efnislistanum (📒 Hreyfingar) — leita að kennitölunni og opna spjaldið hennar.
    try{ const kt0 = (window.__bhOpna||{}).kt || null; if(kt0){ delete window.__bhOpna.kt;
      const dig = v => String(v||'').replace(/\D/g,'');
      const card = [...list.querySelectorAll('.hy-c')].find(c => dig(c.dataset.kt) === dig(kt0));
      const s = document.getElementById('hy-search'); if(s){ s.value = card ? card.dataset.kt : kt0; applyVis(); }
      if(card){ card.style.display = ''; card.classList.add('open'); const ex = card.querySelector('.hy-exp'); if(ex) ex.textContent = '▾'; card.scrollIntoView({ block: 'start' }); }
    } }catch(_){}
  }
  document.getElementById('hy-refresh').addEventListener('click', load);
  load();
}
