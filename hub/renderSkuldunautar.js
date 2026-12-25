/* hub/renderSkuldunautar.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderSkuldunautar

async function renderSkuldunautar(t){
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const num = n => (Math.round(n||0)).toLocaleString('is-IS');
  const kr  = n => num(n) + ' kr';
  $view.innerHTML = `
    <div class="rg-wrap">
      <div class="rg-header">
        <div>
          <h1 class="rg-h1">Skuldunautar — hreyfingalisti <span class="rg-sub" id="sk-meta">Sækir…</span></h1>
          <div class="rg-sub-line">Ógreiddir reikningar (verk skráð í Payday + Landsbankakröfur) krossvísað við bankafærslur — bein bankainnborgun sem skilur eftir „Ógreitt“ er merkt sérstaklega.</div>
        </div>
        <div class="rg-controls">
          <input id="sk-search" type="search" placeholder="🔍 Leita að skuldunaut…" style="padding:8px 11px;border:1px solid var(--border,var(--edge));border-radius:8px;font:inherit;font-size:13px;min-width:200px">
          <button id="sk-refresh" class="tv-btn" type="button"><span class="tv-refresh-icon">↻</span> Sækja</button>
        </div>
      </div>
      <div id="sk-cards" class="nl-cards"></div>
      <div class="nl-grid">
        <div class="nl-col">
          <h3 class="nl-h3">Aldursgreining útistandandi</h3>
          <div id="sk-aging" class="nl-tw"></div>
        </div>
        <div class="nl-col">
          <h3 class="nl-h3">Útistandandi eftir árgangi (gjalddagi)</h3>
          <div id="sk-vintage" class="nl-tw"></div>
        </div>
      </div>
      <h3 class="nl-h3">Skuldunautar <span class="nl-note">(smelltu á línu fyrir reikninga · raðað eftir útistandandi)</span></h3>
      <div id="sk-list"></div>
    </div>
    <style>
      /* nl-* stílarnir bjuggu aðeins í <style> Landsspítala-flipans, svo þessi síða var óstíluð ein og sér */
      .nl-grid{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:8px}
      @media (max-width:980px){.nl-grid{grid-template-columns:1fr}}
      .nl-h3{font-family:var(--font-display);font-size:16px;font-weight:600;letter-spacing:.2px;margin:16px 0 8px;color:var(--ink)}
      .nl-note{font-size:11px;font-weight:400;color:var(--text-dim,var(--muted))}
      .nl-tw{overflow-x:auto;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.06)}
      table.nl-t{width:100%;border-collapse:collapse;font-size:13px;background:var(--card-bg,#fff)}
      .nl-t th,.nl-t td{padding:8px 11px;border-bottom:1px solid var(--border,var(--line));text-align:right;white-space:nowrap}
      .nl-t th{background:var(--header-bg,var(--bg-2));font-size:10.5px;text-transform:uppercase;letter-spacing:.03em;color:var(--text-dim,var(--muted))}
      .nl-t th:first-child,.nl-t td:first-child{text-align:left}
      .nl-t tfoot td{font-weight:700;background:var(--header-bg,var(--bg-2))}
      .nl-bar{display:inline-block;height:9px;border-radius:4px;background:var(--navy);vertical-align:middle;min-width:2px}
      .nl-bar-bg{display:inline-block;width:90px;background:var(--bg-2);border-radius:4px;margin-right:6px;vertical-align:middle}
      .sk-d{background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:10px;margin-bottom:8px;box-shadow:0 1px 3px rgba(0,0,0,.05);overflow:hidden}
      .sk-dh{display:grid;grid-template-columns:1fr auto auto auto;gap:14px;align-items:center;padding:11px 15px;cursor:pointer}
      .sk-dh:hover{background:var(--row-hover,var(--tbl-header))}
      .sk-dn{font-weight:700;font-size:14px;color:var(--text,var(--ink))}
      .sk-dn .sk-kt{font-weight:400;font-size:11px;color:var(--text-dim,var(--muted));margin-left:6px}
      .sk-dm{font-size:11px;color:var(--text-dim,var(--muted));margin-top:2px}
      .sk-dv{text-align:right;font-weight:700;font-size:15px;color:var(--red-dark)}
      .sk-dv small{display:block;font-weight:400;font-size:10.5px;color:var(--text-dim,var(--muted))}
      .sk-bank{text-align:right;font-size:11px;color:var(--text-dim,var(--muted))}
      .sk-caret{color:var(--blue-bg);font-size:13px}
      .sk-db{display:none;border-top:1px solid var(--border,var(--line));padding:0}
      .sk-d.open .sk-db{display:block}
      .sk-badge{display:inline-block;font-size:10.5px;font-weight:600;padding:2px 7px;border-radius:20px;white-space:nowrap}
      .sk-b-open{background:var(--red-bg);color:var(--red-dark)}
      .sk-b-bank{background:var(--green-bg);color:var(--green)}
      .sk-b-maybe{background:var(--warn-bg);color:var(--warn)}
      .sk-b-credited{background:var(--blue-bg);color:var(--blue-deep)}
      .sk-mk{border:1px solid var(--border,var(--blue-bg));background:#fff;border-radius:6px;padding:3px 7px;font-size:11.5px;cursor:pointer;margin-right:3px}
      .sk-mk:hover{background:var(--blue-bg)}
      .sk-mk[data-act=paid]:hover{background:var(--green-bg);border-color:var(--green-line);color:var(--green)}
      .sk-new{display:inline-block;font-size:9.5px;font-weight:700;color:var(--warn);background:var(--warn-bg);border-radius:10px;padding:1px 6px;margin-left:6px}
      .sk-cp{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 15px;background:var(--tbl-header);border-bottom:1px solid var(--border,var(--line));font-size:12px}
      .sk-cp-badge{display:inline-flex;align-items:center;gap:6px;font-weight:600;color:var(--blue-deep);background:var(--blue-bg);border:1px solid var(--blue-bg);border-radius:8px;padding:4px 9px}
      .sk-cp-delta{font-weight:600}
      .sk-confirm{border:1px solid var(--green-line);background:var(--green-bg);color:var(--green);border-radius:8px;padding:5px 11px;font-weight:600;font-size:12px;cursor:pointer}
      .sk-confirm:hover{background:var(--green-bg)}
      .sk-unconfirm{border:1px solid var(--border,var(--blue-bg));background:#fff;border-radius:8px;padding:4px 9px;font-size:11.5px;cursor:pointer;color:var(--muted)}
    </style>`;
  const badge = (s) => ({
    open:     '<span class="sk-badge sk-b-open">Útistandandi</span>',
    bank:     '<span class="sk-badge sk-b-bank">Greitt í banka?</span>',
    maybe:    '<span class="sk-badge sk-b-maybe">Kannski í banka</span>',
    credited: '<span class="sk-badge sk-b-credited">Kreditfært</span>',
  }[s] || s);
  const card = (l,v,s,col)=>`<div class="nl-card"><div class="nl-card-l">${l}</div><div class="nl-card-v"${col?` style="color:${col}"`:''}>${v}</div>${s?`<div class="nl-card-s">${s}</div>`:''}</div>`;

  async function load(){
    const meta=document.getElementById('sk-meta'); meta.textContent='Sækir…';
    let d;
    try{ const r=await fetch('/api/debtors',{cache:'no-store'}); d=await r.json(); if(d.error) throw new Error(d.error); }
    catch(e){ meta.textContent='Villa: '+e.message; return; }
    if(!meta.isConnected) return;   // 16.12.2026 (villa #8): notandinn fór meðan beðið var
    const T=d.totals||{};
    meta.textContent = T.debtor_count+' skuldunautar · '+new Date(d.generated_at).toLocaleString('is-IS');

    document.getElementById('sk-cards').innerHTML = [
      card('Útistandandi', kr(T.outstanding_kr), T.outstanding_n+' reikningar · '+T.debtor_count+' skuldunautar','var(--red-dark)'),
      card('Greitt í banka (stöðu ekki uppfærð)', kr(T.bank_paid_kr), T.bank_paid_n+' reikningar — líklega þegar greitt','var(--green)'),
      card('Kannski í banka', kr(T.maybe_kr), 'upphæð fannst frá öðrum greiðanda — staðfestu','var(--warn)'),
      card('Kreditfært', kr(T.credited_kr), T.credited_n+' reikningar bakfærðir','var(--blue-deep)'),
    ].join('');

    const aMax=Math.max(1,...(d.aging||[]).map(a=>a.kr));
    document.getElementById('sk-aging').innerHTML = `<table class="nl-t">
      <thead><tr><th>Aldur</th><th>Fjöldi</th><th>Upphæð</th><th></th></tr></thead>
      <tbody>${(d.aging||[]).map(a=>`<tr><td>${a.bucket}</td><td>${num(a.n)}</td><td>${kr(a.kr)}</td><td style="text-align:left"><span class="nl-bar-bg"><span class="nl-bar" style="width:${Math.round(a.kr/aMax*90)}px;background:var(--red-dark)"></span></span></td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Samtals</td><td>${num(T.outstanding_n)}</td><td>${kr(T.outstanding_kr)}</td><td></td></tr></tfoot></table>`;

    document.getElementById('sk-vintage').innerHTML = `<table class="nl-t">
      <thead><tr><th>Árgangur</th><th>Fjöldi</th><th>Upphæð</th></tr></thead>
      <tbody>${(d.vintages||[]).map(v=>`<tr><td>${v.year}</td><td>${num(v.n)}</td><td>${kr(v.kr)}</td></tr>`).join('')}</tbody></table>`;

    const list=document.getElementById('sk-list');
    list.innerHTML = (d.debtors||[]).map((db,i)=>{
      const invRows = db.invoices.map(inv=>{
        const od = inv.days_overdue==null?'—':(inv.days_overdue<0?(Math.abs(inv.days_overdue)+' d eftir'):(inv.days_overdue+' d'));
        const bankTxt = inv.bank?`<div style="font-size:10.5px;color:var(--muted)">${esc(inv.bank.text||'')} · ${kr(inv.bank.amount)} · ${inv.bank.date||''}</div>`:'';
        const mk = inv.inv_key?`<button class="sk-mk" data-key="${esc(inv.inv_key)}" data-act="paid" title="Merkja greitt (dettur af listanum)">✓ greitt</button><button class="sk-mk" data-key="${esc(inv.inv_key)}" data-act="hidden" title="Fela">🙈</button>`:'';
        return `<tr>
          <td>${inv.tilvisun?('R-'+esc(inv.tilvisun)):('#'+inv.id)}${inv.is_new?'<span class="sk-new">🆕 nýtt síðan staðfest</span>':''}<div style="font-size:10.5px;color:var(--blue-bg)">${esc(inv.source||'')}</div></td>
          <td>${inv.gjalddagi||'—'}</td>
          <td>${od}</td>
          <td style="text-align:right">${kr(inv.amount)}</td>
          <td>${badge(inv.status)}${bankTxt}</td>
          <td style="white-space:nowrap">${mk}</td>
        </tr>`;
      }).join('');
      const cp = db.checkpoint;
      const cpHtml = cp
        ? `<span class="sk-cp-badge">🔒 Staðfest ${kr(cp.confirmed_balance)}<small style="font-weight:400;color:var(--muted)"> · ${new Date(cp.confirmed_at).toLocaleDateString('is-IS')}${cp.confirmed_by?' · '+esc(cp.confirmed_by):''}</small></span>`
          + (cp.delta ? `<span class="sk-cp-delta" style="color:${cp.delta>0?'var(--red-dark)':'var(--green)'}">breyting síðan: ${cp.delta>0?'+':''}${kr(cp.delta)}</span>` : `<span class="sk-cp-delta" style="color:var(--green)">óbreytt síðan staðfest ✓</span>`)
          + (db.kt?`<button class="sk-unconfirm" data-kt="${db.kt}">↺ Af-staðfesta</button>`:'')
        : (db.kt?`<button class="sk-confirm" data-kt="${db.kt}" data-out="${db.outstanding_kr}">✓ Staðfesta stöðu núna (${kr(db.outstanding_kr)})</button><span style="color:var(--muted)">— festir þessa upphæð sem viðmið; nýir reikningar merkjast „nýtt síðan"</span>`:'<span style="color:var(--muted)">Engin kennitala — ekki hægt að staðfesta</span>');
      const bankLine = db.bank_inflow_kr>0?`bankainnborganir ${kr(db.bank_inflow_kr)}${db.last_inflow?' · síðast '+db.last_inflow:''}`:'engar bankafærslur';
      return `<div class="sk-d" data-i="${i}" data-name="${esc((db.customer||'').toLowerCase())} ${db.kt||''}">
        <div class="sk-dh">
          <div><div class="sk-dn">${esc(db.customer)}${db.kt?`<span class="sk-kt">${db.kt}</span>`:''}</div>
            <div class="sk-dm">${db.invoices.length} reikningar · elsti gjalddagi ${db.oldest_due ? db.oldest_due.split('-').reverse().join('/') : '—'}</div></div>
          <div class="sk-bank">${bankLine}</div>
          <div class="sk-dv">${kr(db.outstanding_kr)}<small>útistandandi</small></div>
          <div class="sk-caret">▸</div>
        </div>
        <div class="sk-db">
          <div class="sk-cp">${cpHtml}</div>
          <table class="nl-t">
          <thead><tr><th>Reikningur</th><th>Gjalddagi</th><th>Aldur</th><th style="text-align:right">Upphæð</th><th>Staða</th><th>Aðgerð</th></tr></thead>
          <tbody>${invRows}</tbody></table></div>
      </div>`;
    }).join('') || '<div style="padding:20px;color:var(--muted-2)">Engir skuldunautar 🎉</div>';

    list.querySelectorAll('.sk-dh').forEach(h=>h.addEventListener('click',()=>{
      const d=h.parentElement; d.classList.toggle('open');
      h.querySelector('.sk-caret').textContent = d.classList.contains('open')?'▾':'▸';
    }));
    const search=document.getElementById('sk-search');
    search.oninput=()=>{ const q=search.value.trim().toLowerCase();
      list.querySelectorAll('.sk-d').forEach(d=>{ d.style.display = !q || d.dataset.name.includes(q) ? '' : 'none'; });
    };

    // ---- Aðgerðir: merkja reikning greitt/fela + staðfesta/af-staðfesta stöðu ----
    async function post(payload){
      const r=await fetch('/api/debtors',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const j=await r.json().catch(()=>({})); if(!r.ok||j.error) throw new Error(j.error||('HTTP '+r.status)); return j;
    }
    const who = ()=> (bhMe() || null);   // 15.10.2026: bh_user/ky_user voru hvergi skrifaðir (skiluðu alltaf null) → bh_me
    list.querySelectorAll('.sk-mk').forEach(b=>b.addEventListener('click',async(e)=>{
      e.stopPropagation(); b.disabled=true; b.textContent='…';
      try{ await post({action:'mark', inv_key:b.dataset.key, [b.dataset.act]:true, by:who()}); await load(); }
      catch(err){ b.disabled=false; alert('Villa: '+err.message); }
    }));
    list.querySelectorAll('.sk-confirm').forEach(b=>b.addEventListener('click',async(e)=>{
      e.stopPropagation(); b.disabled=true; b.textContent='Staðfesti…';
      try{ await post({action:'confirm', kt:b.dataset.kt, confirmed_balance:+b.dataset.out, by:who()}); await load(); }
      catch(err){ b.disabled=false; alert('Villa: '+err.message); }
    }));
    list.querySelectorAll('.sk-unconfirm').forEach(b=>b.addEventListener('click',async(e)=>{
      e.stopPropagation(); if(!confirm('Af-staðfesta stöðupunkt þessa skuldunauts?')) return;
      try{ await post({action:'unconfirm', kt:b.dataset.kt}); await load(); }
      catch(err){ alert('Villa: '+err.message); }
    }));
  }
  document.getElementById('sk-refresh').addEventListener('click', load);
  load();
}
