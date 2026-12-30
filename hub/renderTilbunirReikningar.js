/* hub/renderTilbunirReikningar.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderTilbunirReikningar

/* ====================== VINNUBÓK (manual per-cell editor: hours, invoice kr, Drive attach) ====================== */
// ===== Tilbúnir reikningar — list of saved invoice drafts (open / print) =====
async function renderTilbunirReikningar(t){
  const fmt = n => Math.round(Number(n)||0).toLocaleString('is-IS');
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const MN = ['jan.','feb.','mars','apríl','maí','júní','júlí','ágúst','sept.','okt.','nóv.','des.'];
  const mlabel = ym => { if(!ym||!/^\d{4}-\d{2}/.test(ym)) return ym||''; const [y,m]=ym.split('-'); return `${MN[+m-1]} ${y}`; };
  const dmy = s => { if(!s) return ''; const [y,m,d]=s.split('-'); return `${d}/${m}/${y}`; };

  $view.innerHTML = `
    <div class="gr-wrap">
      <div class="gr-head"><div>
        <h1 class="gr-h1">Tilbúnir reikningar <span class="gr-sub" id="tr-meta">Sækir…</span></h1>
        <div class="gr-sub-line">Allir vistaðir reikningar (Efnislisti). Opnaðu til að breyta, eða prentaðu beint.</div>
      </div></div>
      <div id="tr-host"><div class="gr-loading">Sæki gögn…</div></div>
    </div>
    <style>
      .tr-tbl{width:100%;border-collapse:collapse;font-size:13px;background:#fff;border:1px solid var(--border,var(--line));border-radius:12px;overflow:hidden;max-width:1100px}
      .tr-tbl th{text-align:left;padding:9px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);background:var(--tbl-header);border-bottom:1px solid var(--line)}
      .tr-tbl td{padding:9px 12px;border-bottom:1px solid var(--bg-2);vertical-align:middle}
      .tr-tbl tbody tr:hover{background:var(--tbl-header)}
      .tr-tbl .tv-btn{margin-right:4px}
      .tr-check{font-size:19px;font-weight:800;line-height:1;background:none;border:none;cursor:pointer;padding:2px 9px;border-radius:6px;color:var(--edge);transition:color .12s}
      .tr-check:hover{background:var(--bg-2);color:var(--muted-2)}
      .tr-check.done{color:var(--green)}
      .tr-row-done td{background:var(--green-bg)}
      .tr-row-done td:first-child{text-decoration:line-through;color:var(--muted)}
      .tr-tbl .tr-sort:hover{background:var(--bg-2)}
      .tr-tbl .tr-del{color:var(--red-line)}
      .tr-tbl .tr-del:hover{background:var(--red-bg);color:var(--red-dark)}
    </style>`;
  const host = document.getElementById('tr-host');
  let rows = [];
  try {
    const r = await fetch('/api/invoice-drafts');
    const j = r.ok ? await r.json() : { rows: [] };
    rows = (j.rows||[]).filter(d => Number(d.total_m_vsk) > 0);
  } catch(e){ host.innerHTML = `<div class="gr-loading">Villa við að sækja: ${esc(e.message||String(e))}</div>`; return; }
  const $meta = document.getElementById('tr-meta'); if($meta) $meta.textContent = `${rows.length} reikningar`;
  if(!rows.length){ host.innerHTML = '<div class="gr-loading">Engir vistaðir reikningar enn. Vistaðu reikning í „Gerð Reikninga".</div>'; return; }
  const keyOf = d => (d.worksite_name||'')+'|'+(d.work_month||'');
  const doneMap = (state.ui && state.ui.tr_done) || {};
  const cdate = s => { if(!s) return '—'; const d=new Date(s); if(isNaN(d)) return String(s).slice(0,10); return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear(); };
  // Default: nýjustu gerðu reikningar efst.
  let sortCol = 'created_at', sortDir = 'desc';
  const GET = { worksite_name:d=>String(d.worksite_name||''), customer_name:d=>String(d.customer_name||''), work_month:d=>String(d.work_month||''), total_m_vsk:d=>Number(d.total_m_vsk||0), status:d=>String(d.status||''), created_at:d=>String(d.created_at||'') };
  function paint(){
    const g = GET[sortCol] || GET.work_month;
    rows.sort((a,b)=>{ const x=g(a), y=g(b); const c = (typeof x==='number') ? (x-y) : String(x).localeCompare(String(y),'is'); return sortDir==='asc'?c:-c; });
    const arr = c => sortCol===c ? (sortDir==='asc'?' ▲':' ▼') : '';
    const th = (c,l,st='') => `<th class="tr-sort" data-sort="${c}" style="cursor:pointer;user-select:none;${st}">${l}${arr(c)}</th>`;
    host.innerHTML = `<table class="tr-tbl"><thead><tr>
        ${th('worksite_name','Verkstaður')}${th('customer_name','Verkkaupi')}${th('work_month','Mánuður')}${th('created_at','Gerður')}${th('total_m_vsk','Samtals m/vsk','text-align:right')}${th('status','Staða')}<th></th><th style="text-align:center" title="Hakaðu við þegar reikningurinn er kláraður / sendur">✓</th>
      </tr></thead><tbody>${rows.map((d,i)=>{ const done = !!doneMap[keyOf(d)]; return `
        <tr class="${done?'tr-row-done':''}">
          <td style="font-weight:600">${esc(d.worksite_name)}</td>
          <td>${esc(d.customer_name||'—')}</td>
          <td>${esc(mlabel(d.work_month))}</td>
          <td style="white-space:nowrap;color:var(--muted)" title="${esc(d.created_at||'')}">${cdate(d.created_at)}</td>
          <td style="text-align:right;font-variant-numeric:tabular-nums;font-weight:600">${fmt(d.total_m_vsk)} kr</td>
          <td>${esc(d.status||'draft')}</td>
          <td style="white-space:nowrap">
            <button class="tv-btn" data-tr-open="${i}" title="Opna í Gerð Reikninga til að breyta">✏️ Opna</button>
            <button class="tv-btn" data-tr-print="${i}" title="Prenta / vista sem PDF — notar vistaðar tölur, reiknar EKKI upp á nýtt">🖨 Prenta / PDF</button>
            <button class="tv-btn tr-del" data-tr-del="${i}" title="Eyða þessum reikningi">🗑</button>
          </td>
          <td style="text-align:center"><button class="tr-check${done?' done':''}" data-tr-check="${i}" title="${done?'Klárað — smelltu til að af-merkja':'Merkja sem klárað'}">✓</button></td>
        </tr>`; }).join('')}</tbody></table>`;
    host.querySelectorAll('.tr-sort').forEach(h=> h.onclick = ()=>{ const c=h.dataset.sort; if(sortCol===c){ sortDir = sortDir==='asc'?'desc':'asc'; } else { sortCol=c; sortDir = (c==='total_m_vsk'||c==='work_month'||c==='created_at')?'desc':'asc'; } paint(); });
    host.querySelectorAll('[data-tr-open]').forEach(b=> b.onclick = ()=>{ const d=rows[+b.dataset.trOpen]; window.__grPendingOpen=d.worksite_name; state.ui=state.ui||{}; state.ui.gr_month=d.work_month; state.ui.activeTab='gerdreikninga'; save(); render(); });
    host.querySelectorAll('[data-tr-print]').forEach(b=> b.onclick = ()=> printSavedInvoice(rows[+b.dataset.trPrint]));
    host.querySelectorAll('[data-tr-check]').forEach(b=> b.onclick = ()=>{ const d=rows[+b.dataset.trCheck], k=keyOf(d); state.ui=state.ui||{}; state.ui.tr_done=state.ui.tr_done||{}; const now=!state.ui.tr_done[k]; if(now) state.ui.tr_done[k]=true; else delete state.ui.tr_done[k]; b.classList.toggle('done',now); const tr=b.closest('tr'); if(tr) tr.classList.toggle('tr-row-done',now); save(); });
    host.querySelectorAll('[data-tr-del]').forEach(b=> b.onclick = async ()=>{
      const d = rows[+b.dataset.trDel];
      if(!confirm(`Eyða þessum reikningi?\n\n${d.worksite_name} — ${mlabel(d.work_month)}\n${fmt(d.total_m_vsk)} kr\n\nÞetta er ekki hægt að afturkalla.`)) return;
      b.disabled = true;
      try{
        const rr = await fetch(`/api/invoice-drafts?worksite=${encodeURIComponent(d.worksite_name)}&work_month=${encodeURIComponent(d.work_month)}`, { method:'DELETE' });
        if(!rr.ok) throw new Error('HTTP '+rr.status);
        const k = keyOf(d);
        if(state.ui&&state.ui.tr_done) delete state.ui.tr_done[k];
        if(state.ui&&state.ui.gr_date_text) delete state.ui.gr_date_text[k];
        rows.splice(rows.indexOf(d), 1);
        save();
        if($meta) $meta.textContent = `${rows.length} reikningar`;
        paint();
      }catch(e){ alert('Gat ekki eytt: '+(e.message||e)); b.disabled=false; }
    });
  }
  paint();
}
//§ snidDrogSida
// Vistuð reikningsdrög í nýja skjalaútlitinu (30.12.2026). EFNIÐ er það sama og printSavedInvoice skrifar hér að neðan: sömu línur, orð,
// tölur og skilyrði úr vistuðu röðinni, ekkert reiknað upp á nýtt. Breytist annað fallið verður hitt að fylgja (test/skjalasnid-prentdrog).
function snidDrogSida(S, d){
  const n = x => Number(x)||0, kr = x => Math.round(n(x)).toLocaleString('is-IS')+' kr.';
  const dmy = s => { if(!s) return ''; const [y,m,g]=s.split('-'); return `${g}/${m}/${y}`; };
  const radir = [], lina = (l,p,m,tot) => radir.push([l, p!=null?kr(p):'', m!=null&&m!==''?String(m):'', { h:'<b>'+S.esc(kr(tot))+'</b>' }]);
  const dvH=n(d.hours_dagvinna), dvR=n(d.rate_dagvinna), evH=n(d.hours_eftirvinna), evR=n(d.rate_eftirvinna);
  const km=n(d.akstur_km), fr=n(d.akstur_ferdir), gj=n(d.akstur_gjald), sma=n(d.smahlutagjald), stadf=n(d.stadfesting);
  if(dvH>0) lina('Dagvinna', dvR, dvH.toFixed(2), Math.round(dvR*dvH));
  if(evH>0) lina('Yfirvinna', evR, evH.toFixed(2), Math.round(evR*evH));
  if(km>0||fr>0||gj>0) radir.push({ fy:'Akstur' });
  if(km>0) lina('Ekinn km.', 186, km, km*186);
  if(fr>0) lina('Ekinn ferð', 4000, fr, fr*4000);
  if(gj>0) lina('Akstursgjald', gj, '1', gj);
  const mats = Array.isArray(d.materials_jsonb)?d.materials_jsonb:[], synd = mats.filter(m=>n(m.qty)>0||n(m.total)>0);
  if(synd.length) radir.push({ fy: mats.some(m=>m&&m.gat)?'Brunalokanir':'Efni' });
  synd.forEach(m => { const q=n(m.qty), p=n(m.price); lina(m.label, p, q%1?q.toFixed(2):String(q), n(m.total)||Math.round(p*q)); });
  if(sma>0||stadf>0) radir.push({ fy:'Aukagjöld' });
  if(sma>0) lina('Smáhlutagjald = hanskar, þurrkur o.fl.', null, (dvH+evH).toFixed(2), sma);
  if(stadf>0) lina('Staðfesting brunaþéttinga', null, '1', stadf);
  const ui = (typeof state!=='undefined' && state.ui) || {}, lykill = (d.worksite_name||'')+'|'+(d.work_month||''), net = n(d.net_an_vsk);
  const pct = (d.discount_pct!=null ? +d.discount_pct : ((ui.gr_discount && ui.gr_discount[lykill])||0)) || 0;
  if(pct) radir.push(['Afsláttur ('+pct+'%)', '', '', { h:'<b>'+S.esc('−'+kr(Math.round(net*pct/(100-pct))))+'</b>' }]);
  let fra='', til='';
  if(/^\d{4}-\d{2}/.test(d.work_month||'')){ const [y,m]=d.work_month.split('-').map(Number); fra=`${d.work_month}-01`; til=`${d.work_month}-${String(new Date(y,m,0).getDate()).padStart(2,'0')}`; }
  if(/^\d{4}-\d{2}-\d{2}/.test(String(d.period_from||'')) && /^\d{4}-\d{2}-\d{2}/.test(String(d.period_to||''))){ fra = String(d.period_from).slice(0,10); til = String(d.period_to).slice(0,10); }
  const kaupi = !!(d.customer_name || d.kennitala || d.heimilisfang);
  return S.sida({ heiti:'Efnislisti · '+(d.worksite_name||''), pilla:(ui.gr_date_text && ui.gr_date_text[lykill]) || (dmy(fra)+' til '+dmy(til)), eb:'Verðskrá / tilboð', titill:d.worksite_name||'', k:1,
    efni: S.adilar({ eb:'Verktaki', nafn:'Brunahólf ehf', linur:['Verkstaður: '+(d.worksite_name||'')] }, kaupi ? { eb:'Verkkaupi', nafn:d.customer_name||'', linur:[d.kennitala ? 'kt. '+d.kennitala : '', d.heimilisfang||''] } : null)
      + S.kort('Sundurliðun', S.tafla(['', ['Án vsk','r'], ['Magn','r'], ['Samtals','r']], radir, { kl:'bh-ef', breiddir:['','150px','120px','150px'] })
      + S.samtolur([['Samtals án vsk', kr(net)], ['Vsk', kr(d.vsk_amount)], ['Samtals með vsk', kr(d.total_m_vsk)]]), { nr:false }) });
}
//§ printSavedInvoice

// Prentar vistuð reikningsdrög — kallað úr Tilbúnum reikningum og úr sögu verks í Gerð reikninga.
async function printSavedInvoice(d){
  const fmt = n => Math.round(Number(n)||0).toLocaleString('is-IS');
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const MN = ['jan.','feb.','mars','apríl','maí','júní','júlí','ágúst','sept.','okt.','nóv.','des.'];
  const mlabel = ym => { if(!ym||!/^\d{4}-\d{2}/.test(ym)) return ym||''; const [y,m]=ym.split('-'); return `${MN[+m-1]} ${y}`; };
  const dmy = s => { if(!s) return ''; const [y,m,d]=s.split('-'); return `${d}/${m}/${y}`; };
  // NLSH-drögin geyma aðeins línur mánaðarins — skjalið með öllum mánuðum er í Efnislista · NLSH (08.10.2026,
  // Agnar: „pdf efnislistinn þarf að innihalda hina mánuðina líka").
  if(/landssp[ií]tal|nlsh/i.test(d && d.worksite_name || '') && typeof grOpenWorksite === 'function'){ grOpenWorksite('Landsspitalinn', d.work_month); return; }
  // Nýja skjalaútlitið fyrst (30.12.2026); bregðist það prentast gamla skjalið hér að neðan, óbreytt.
  if(typeof snidPrenta==='function' && snidPrenta('Vistuð drög', S => S.skjal({ titill:'Efnislisti — '+(d.worksite_name||'')+' — '+mlabel(d.work_month), sidur:[snidDrogSida(S, d)], css:snidBhCss() }))) return;
  const kr = n => fmt(n)+' kr.';
  const row = (l,p,m,tot)=>`<tr><td class="l">${esc(l)}</td><td class="p">${p!=null?kr(p):''}</td><td class="m">${m!=null&&m!==''?m:''}</td><td class="t">${kr(tot)}</td></tr>`;
  const dvH=Number(d.hours_dagvinna)||0, dvR=Number(d.rate_dagvinna)||0, evH=Number(d.hours_eftirvinna)||0, evR=Number(d.rate_eftirvinna)||0;
  const km=Number(d.akstur_km)||0, fr=Number(d.akstur_ferdir)||0, gj=Number(d.akstur_gjald)||0, sma=Number(d.smahlutagjald)||0, stadf=Number(d.stadfesting)||0;
  const mats = Array.isArray(d.materials_jsonb)?d.materials_jsonb:[];
  let fra='', til='';
  if(/^\d{4}-\d{2}/.test(d.work_month||'')){ const [y,m]=d.work_month.split('-').map(Number); const last=new Date(y,m,0).getDate(); fra=`${d.work_month}-01`; til=`${d.work_month}-${String(last).padStart(2,'0')}`; }
  // 16.11.2026: tímabil draganna gengur framar almanaksmánuðinum — samreikningur (Tindasel 29.10–09.11) prentaðist „01.11–30.11".
  if(/^\d{4}-\d{2}-\d{2}/.test(String(d.period_from||'')) && /^\d{4}-\d{2}-\d{2}/.test(String(d.period_to||''))){ fra = String(d.period_from).slice(0,10); til = String(d.period_to).slice(0,10); }
  let body='';
  if(dvH>0) body += row('Dagvinna', dvR, dvH.toFixed(2), Math.round(dvR*dvH));
  if(evH>0) body += row('Yfirvinna', evR, evH.toFixed(2), Math.round(evR*evH));
  if(km>0||fr>0||gj>0) body += '<tr class="sec"><td colspan="4">Akstur</td></tr>';
  if(km>0) body += row('Ekinn km.', 186, km, km*186);
  if(fr>0) body += row('Ekinn ferð', 4000, fr, fr*4000);
  if(gj>0) body += row('Akstursgjald', gj, '1', gj);
  const matRows = mats.filter(m=>(Number(m.qty)||0)>0||(Number(m.total)||0)>0).map(m=>{ const q=Number(m.qty)||0,p=Number(m.price)||0; return row(m.label,p,(q%1?q.toFixed(2):String(q)),Number(m.total)||Math.round(p*q)); }).join('');
  // Heklureits-Efnislisti (06.10.2026): línurnar eru brunalokanir per gatastærð (gat:true), ekki efni.
  if(matRows) body += '<tr class="sec"><td colspan="4">'+(mats.some(m=>m&&m.gat)?'Brunalokanir':'Efni')+'</td></tr>'+matRows;
  if(sma>0||stadf>0) body += '<tr class="sec"><td colspan="4">Aukagjöld</td></tr>';
  if(sma>0) body += row('Smáhlutagjald = hanskar, þurrkur o.fl.', null, (dvH+evH).toFixed(2), sma);
  if(stadf>0) body += row('Staðfesting brunaþéttinga', null, '1', stadf);
  const net=Number(d.net_an_vsk)||0, vsk=Number(d.vsk_amount)||0, total=Number(d.total_m_vsk)||0;
  const payer = [d.customer_name, d.kennitala?('kt. '+d.kennitala):'', d.heimilisfang].filter(Boolean).map(esc).join('<br>');
  const w = window.open('','_blank'); if(!w){ alert('Leyfðu sprettiglugga til að prenta.'); return; }
  // Lógóið fer inn sem data-URL (2026-09-02): sprettiglugginn hlóð myndinni
  // ekki alltaf eftir slóð og skjalið prentaðist þá án lógós — innfellt er
  // það alltaf með. Glugginn er opnaður FYRIR await svo sprettivörn grípi ekki.
  const logo = await bhLogoDataUrl();
  w.document.write(`<!DOCTYPE html><html lang="is"><head><meta charset="utf-8"><title>Efnislisti — ${esc(d.worksite_name)} — ${esc(mlabel(d.work_month))}</title>
    <style>body{font-family:'Times New Roman',Times,serif;color:#000;margin:32px 40px}
      @page{size:A4 portrait;margin:14mm}
      .top{margin-bottom:24px}
      .logo{width:170px;height:auto;display:block}.sub{font-style:italic;color:#555;margin:6px 0 0}
      .meta{margin-bottom:14px}.ws{font-weight:700}.cust{font-size:12px;margin-top:4px;line-height:1.45;color:#222}
      table{width:100%;border-collapse:collapse;font-size:13px}td{padding:3px 4px}
      thead td{font-style:italic;color:#555;text-align:right}thead td:first-child{text-align:left}
      td.l{text-align:left}td.p,td.m,td.t{text-align:right;white-space:nowrap}td.m{border-bottom:1px solid #000}
      tr.sec td{font-weight:700;padding-top:12px}
      tr.sub td{border-top:1px solid #000;padding-top:4px;text-align:right;font-style:italic;color:#555}tr.sub td.t{font-style:normal;color:#000}
      tr.grand td{border-top:1px solid #000;border-bottom:3px double #000;padding:6px 4px;text-align:right}tr.grand td.t{font-weight:700}
    </style></head><body>
    <div class="top">${logo?'<img src="'+logo+'" class="logo" alt="">':''}<div class="sub">Verðskrá / tilboð</div></div>
    <div class="meta"><div>${(()=>{const _k=(d.worksite_name||'')+'|'+(d.work_month||''),_t=(state.ui&&state.ui.gr_date_text&&state.ui.gr_date_text[_k])||'';return _t?esc(_t):(dmy(fra)+' til '+dmy(til));})()}</div><div class="ws">${esc(d.worksite_name)}</div>${payer?`<div class="cust">${payer}</div>`:''}</div>
    <table><thead><tr><td></td><td class="p">Án vsk</td><td class="m">Magn</td><td class="t">Samtals</td></tr></thead><tbody>
      ${body}
      ${(()=>{const _k=(d.worksite_name||'')+'|'+(d.work_month||''),_p=(d.discount_pct!=null?+d.discount_pct:((state.ui&&state.ui.gr_discount&&state.ui.gr_discount[_k])||0))||0; if(!_p) return ''; const _d=Math.round(net*_p/(100-_p)); return `<tr><td class="l">Afsláttur (${_p}%)</td><td class="p"></td><td class="m"></td><td class="t">−${kr(_d)}</td></tr>`;})()}
      <tr class="sub"><td colspan="3">Samtals án vsk</td><td class="t">${kr(net)}</td></tr>
      <tr class="sub"><td colspan="3">Vsk</td><td class="t">${kr(vsk)}</td></tr>
      <tr class="grand"><td colspan="3">Samtals með vsk</td><td class="t">${kr(total)}</td></tr>
    </tbody></table>
    <script>window.onload=function(){window.print();}<\/script></body></html>`);
  w.document.close();
}
