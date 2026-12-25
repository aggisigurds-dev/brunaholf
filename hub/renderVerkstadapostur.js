/* hub/renderVerkstadapostur.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderVerkstadapostur

// ── Kröfu yfirlit — grouped-by-debtor AR overview (Slökkvitæki look) ────────
// READ-ONLY v1. Replicates Slökkvitæki's Kröfu yfirlit visually (metallic stat
// cards + gradient hero cards + white grouped debtor cards + aging pills +
// ky-abtn status chips), fed by brunaholf's /api/debtors, grouped/sorted by
// skuldunautur. No Payday write actions yet — that connection comes later.
// ── 🕒 Mæting · verkstaðir — hvenær starfsmenn mættu/hættu síðustu daga ──────
// Les /api/timavera-dagar (timavera_entries). Eitt spjald per dag, röð per
// starfsmann: 🟢 mætti (fyrsta inn) · 🔴 hætti (síðasta út) · klst · verkstaðir.
// ===== Frá verkstað — allt sem starfsmenn skrá í Brunaþéttingar-appinu (/brunathettingar) =====
// Efni af lager · punktar úr verkinu · mætingar-athugasemdir · beiðnir (field_entries) og
// „Deilt með verkstað" (field_shares: TurboPaint-borð, hlekkir). Staða: nýtt → 👁 séð → ✓ lokið.
async function renderVerkstadapostur(t){
  const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const MN = ['janúar','febrúar','mars','apríl','maí','júní','júlí','ágúst','september','október','nóvember','desember'];
  const pad = n => String(n).padStart(2,'0');
  const nowYM = () => { const d = new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1); };
  state.ui.fv_month = /^\d{4}-\d{2}$/.test(state.ui.fv_month||'') ? state.ui.fv_month : nowYM();
  const ml = ym => { const [y,m] = ym.split('-').map(Number); return (MN[m-1]||ym)+' '+y; };
  const shift = (ym,d) => { const [y,m] = ym.split('-').map(Number); const x = new Date(y, m-1+d, 1); return x.getFullYear()+'-'+pad(x.getMonth()+1); };
  const dmy = v => { const m = String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
  const hhmm = v => { const d = new Date(v); return isNaN(d) ? '' : pad(d.getHours())+':'+pad(d.getMinutes()); };
  const hf = n => (Math.round((Number(n)||0)*100)/100).toLocaleString('is-IS');
  const fmt = n => Math.round(Number(n)||0).toLocaleString('is-IS');
  const dt = v => { const d = new Date(v); return isNaN(d) ? '' : pad(d.getDate())+'/'+pad(d.getMonth()+1)+' '+pad(d.getHours())+':'+pad(d.getMinutes()); };
  // Samanfelld skráningarlína per verk: hver skráði, hvenær (síðasta breyting) og hversu margar eru nýjar. Færslur eru ein röð per atriði/dag/starfsmann.
  const fold = (list, inner) => { const last = list.slice().sort((a,b)=>String(b.updated_at||b.created_at).localeCompare(String(a.updated_at||a.created_at)))[0]; const nNew = list.filter(e=>(e.status||'new')==='new').length;
    return '<details style="border-top:1px solid var(--line)"><summary style="cursor:pointer;padding:6px 14px;font-size:12px;color:var(--muted)">'+list.length+(list.length===1?' skráning':' skráningar')+' · síðast '+esc(last.author||'')+' '+esc(dt(last.updated_at||last.created_at))+(nNew?' · <b style="color:var(--gold-deep)">🆕 '+nNew+' ný</b>':'')+'</summary>'+inner+'</details>'; };
  const CARD = 'background:var(--card);border:1px solid var(--line-2);border-radius:6px;box-shadow:var(--panel-shadow,0 1px 2px rgba(22,21,19,.12));margin-bottom:12px;overflow:hidden';
  const HEAD = 'display:flex;align-items:center;gap:10px;padding:10px 14px;background:linear-gradient(180deg,#faf8f3,#ece7dc);border-bottom:1px solid var(--line-2)';
  const PLATE = 'display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:20px;padding:0 6px;border-radius:2px;border:1px solid #5a4410;background:var(--gold-face,linear-gradient(180deg,#f3dc95,#b8892e));color:#2e2004;font-family:var(--font-mono);font-size:10px;font-weight:700';
  const TITLE = 'font-family:var(--font-display);font-size:16px;font-weight:700;color:var(--ink)';
  const KEY = 'height:30px;padding:0 10px;border:1px solid var(--edge);border-bottom-color:#a89f8c;border-radius:4px;background:linear-gradient(180deg,#fff,#efeae0);box-shadow:inset 0 1px 0 #fff,0 2px 0 #cfc8b9;font:inherit;font-size:12px;font-weight:700;color:var(--ink);cursor:pointer;white-space:nowrap';
  const chipCss = kind => kind==='red' ? 'background:var(--red-bg);color:var(--red-dark);border:1px solid var(--red-line)' : kind==='green' ? 'background:var(--green-bg,#dfeee4);color:var(--green);border:1px solid #bfd9c8' : kind==='blue' ? 'background:var(--info-bg,#e3ebf7);color:var(--blue);border:1px solid #b9c9df' : 'background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn-line)';
  const chip = (txt, kind) => '<span style="display:inline-block;border-radius:3px;padding:2px 8px;font-size:11.5px;font-weight:600;white-space:nowrap;'+chipCss(kind)+'">'+esc(txt)+'</span>';
  $view.innerHTML = '<div style="max-width:980px">'
    + '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px">'
    + '<div><div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">BRUNAÞÉTTINGAR · VERKSTAÐA-APPIÐ</div>'
    + '<h1 style="margin:0;font-family:var(--font-display);font-size:30px;font-weight:700;color:var(--ink)">Frá verkstað</h1>'
    + '<div style="font-size:12px;color:var(--muted);margin-top:4px">Efni af lager, punktar, mætingar-athugasemdir og beiðnir sem starfsmenn skrá í appinu · <a href="/brunathettingar" target="_blank" rel="noopener" style="color:var(--gold-deep);font-weight:700">opna appið ↗</a> · slóð fyrir starfsmenn: <b style="font-family:var(--font-mono);font-size:11.5px">brunaholf.netlify.app/brunathettingar</b></div></div>'
    + '<div style="display:flex;gap:6px;align-items:center"><button id="fv-prev" type="button" style="'+KEY+'">‹</button><b id="fv-ml" style="font-family:var(--font-display);font-size:18px;min-width:160px;text-align:center">'+esc(ml(state.ui.fv_month))+'</b><button id="fv-next" type="button" style="'+KEY+'">›</button><button id="fv-refresh" type="button" style="'+KEY+'" title="Sækja aftur">↻</button></div></div>'
    + '<div id="fv-body"><div style="padding:32px;text-align:center;color:var(--muted-2)">Sæki…</div></div></div>';
  const post = body => fetch('/api/field-app', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(body) }).then(async r => { const j = await r.json().catch(()=>({})); if(!r.ok || j.error) throw new Error(j.error||('HTTP '+r.status)); return j; });
  const entryRow = (e, main) => {
    const st = e.status || 'new';
    return '<div data-id="'+e.id+'" style="display:flex;gap:10px;align-items:flex-start;padding:8px 14px;border-top:1px solid var(--line);'+(st==='done'?'opacity:.55':'')+'">'
      + '<div style="flex:1;min-width:0">'+main+'<div style="font-family:var(--font-mono);font-size:10.5px;color:var(--muted);margin-top:3px">'+esc(dt(e.updated_at||e.created_at))+' · '+esc(e.author||'')+(st!=='new'?' · '+(st==='done'?'✓ lokið':'👁 séð'):'')+'</div></div>'
      + '<div style="display:flex;gap:4px;flex:none">'+(st==='new'?'<button type="button" data-st="seen" style="'+KEY+'" title="Merkja séð">👁</button>':'')+(st!=='done'?'<button type="button" data-st="done" style="'+KEY+'" title="Merkja lokið">✓</button>':'')+'<button type="button" data-del="'+e.id+'" style="'+KEY+';color:var(--red)" title="Eyða">×</button></div></div>';
  };
  async function load(){
    const body = $view.querySelector('#fv-body'); if(!body) return;
    const month = state.ui.fv_month;
    try{
      const r = await fetch('/api/field-app?op=entries&month='+month, {cache:'no-store'});
      const d = await r.json(); if(!r.ok || d.error) throw new Error(d.error||('HTTP '+r.status));
      const rows = d.rows||[], shares = d.shares||[];
      const efni = rows.filter(e=>e.kind==='efni'), punktar = rows.filter(e=>e.kind==='punktur'), maet = rows.filter(e=>e.kind==='maeting'), beid = rows.filter(e=>e.kind==='beidni'), kostn = rows.filter(e=>e.kind==='kostnadur'), nyverk = rows.filter(e=>e.kind==='verk');
      const byWs = list => { const m = {}; for(const e of list){ const k = e.worksite_name||'—'; (m[k] = m[k]||[]).push(e); } return m; };
      const efniWs = byWs(efni), punktWs = byWs(punktar);
      const wsNames = [...new Set([...Object.keys(efniWs), ...Object.keys(punktWs)])].sort((a,b)=>a.localeCompare(b,'is'));
      const nNew = rows.filter(e=>(e.status||'new')==='new').length;
      let h = '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">'+[['🧰 Efni af lager',efni.length],['💳 Sérkaup',kostn.length],['🆕 Ný verk',nyverk.length],['📝 Punktar',punktar.length],['💬 Mæting',maet.length],['📨 Beiðnir',beid.length],['🆕 Ólesið',nNew]].map(([l,n])=>'<div style="flex:1;min-width:120px;'+CARD+';margin:0;padding:10px 12px"><div style="font-family:var(--font-mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)">'+l+'</div><div style="font-family:var(--font-mono);font-size:20px;font-weight:600;color:var(--ink)">'+n+'</div></div>').join('')+'</div>';
      // 03 Efni + punktar per verkstað
      h += '<div style="'+CARD+'"><div style="'+HEAD+'"><span style="'+PLATE+'">01</span><span style="'+TITLE+'">Efni af lager & punktar</span><span style="margin-left:auto;font-size:12px;color:var(--muted)">per verkstað · fer sjálfkrafa í Efnislistann</span></div>';
      if(!wsNames.length) h += '<div style="padding:22px;text-align:center;color:var(--muted-2);font-style:italic">Ekkert skráð í '+esc(ml(month))+'</div>';
      for(const ws of wsNames){
        const ef = efniWs[ws]||[], pk = punktWs[ws]||[];
        const sum = ef.reduce((a,e)=>a+(Number(e.qty)||0)*(Number(e.unit_price)||0),0);
        h += '<div style="padding:10px 14px 4px;border-top:1px solid var(--line-2);display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--bg)"><b style="font-size:14px">'+esc(ws)+'</b><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--muted)">'+ef.length+' efni · '+fmt(sum)+' kr · '+pk.length+' punktar</span><button type="button" data-ws="'+esc(ws)+'" class="fv-open" style="'+KEY+';margin-left:auto">📄 Opna Efnislista</button></div>';
        let inner = '';
        for(const e of ef) inner += entryRow(e, '<b>'+esc(e.item_label)+'</b> <span class="ky-num">× '+hf(e.qty)+' '+esc(e.unit||'')+'</span> <span style="color:var(--muted)">· '+fmt(e.unit_price)+' kr</span>'+(e.note?'<div style="color:var(--ink-2);white-space:pre-wrap">'+esc(e.note)+'</div>':''));
        for(const e of pk) inner += entryRow(e, '📝 <span style="white-space:pre-wrap">'+esc(e.note||'')+'</span>');
        if(ef.length || pk.length) h += fold(ef.concat(pk), inner);
      }
      h += '</div>';
      // 💳 Efniskostnaður verkstjóra (keypt efni) per verkstað. Venjuleg verk → Efnislisti á kostnaðarverði án vsk;
      // verk á einingaverði (Landsspítali, Heklureitur) → aðeins „létt" yfirlit, fer ekki á reikning (Agnar 01.11.2026).
      const kostnWs = byWs(kostn), kostnNames = Object.keys(kostnWs).sort((a,b)=>a.localeCompare(b,'is'));
      const EINING = /landssp[ií]tal|nlsh|heklu\s*reit/i;
      const kSum = list => list.reduce((a,e)=>a+(Number(e.qty)||1)*(Number(e.unit_price)||0),0);
      h += '<div style="'+CARD+'"><div style="'+HEAD+'"><span style="'+PLATE+'">💳</span><span style="'+TITLE+'">Sérkaup verka · keypt efni</span><span style="margin-left:auto;font-size:12px;color:var(--muted)">samtals '+fmt(kSum(kostn))+' kr án vsk</span></div>';
      if(!kostnNames.length) h += '<div style="padding:22px;text-align:center;color:var(--muted-2);font-style:italic">Engin sérkaup skráð í '+esc(ml(month))+' — verkstjórar bæta þeim við í appinu undir verkinu</div>';
      for(const ws of kostnNames){
        const ks = kostnWs[ws], ein = EINING.test(ws);
        h += '<div style="padding:10px 14px 4px;border-top:1px solid var(--line-2);display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--bg)"><b style="font-size:14px">'+esc(ws)+'</b><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--muted)">'+ks.length+' færslur · '+fmt(kSum(ks))+' kr án vsk</span>'+chip(ein ? 'einingaverk — aðeins til yfirlits' : 'fer í Efnislistann', ein ? 'blue' : 'green')+(ein ? '' : '<button type="button" data-ws="'+esc(ws)+'" class="fv-open" style="'+KEY+';margin-left:auto">📄 Opna Efnislista</button>')+'</div>';
        let innerK = '';
        for(const e of ks) innerK += entryRow(e, '<b>'+esc(e.item_label)+'</b>'+(e.category?' '+chip(e.category,'blue'):'')+' <span class="ky-num">'+fmt((Number(e.qty)||1)*(Number(e.unit_price)||0))+' kr</span> <span style="color:var(--muted)">án vsk</span>'+(e.note?'<div style="color:var(--ink-2);white-space:pre-wrap">'+esc(e.note)+'</div>':''));
        h += fold(ks, innerK);
      }
      h += '</div>';
      // 🆕 Verk sem verkstjórar bættu við í appinu (fyrstur á staðinn að taka út verkið) — skrifstofan skráir þau í Tímaveru / Kröfu yfirlit
      h += '<div style="'+CARD+'"><div style="'+HEAD+'"><span style="'+PLATE+'">🆕</span><span style="'+TITLE+'">Ný verk frá verkstað</span><span style="margin-left:auto;font-size:12px;color:var(--muted)">skráðu verkið í Tímaveru / Kröfu yfirlit og merktu svo ✓</span></div>';
      h += nyverk.length ? nyverk.map(e => entryRow(e, '<b>'+esc(e.worksite_name||'')+'</b>'+(e.note?'<div style="color:var(--ink-2);white-space:pre-wrap">'+esc(e.note)+'</div>':''))).join('') : '<div style="padding:18px;text-align:center;color:var(--muted-2);font-style:italic">Engin ný verk</div>';
      h += '</div>';
      // 02 Mæting
      h += '<div style="'+CARD+'"><div style="'+HEAD+'"><span style="'+PLATE+'">02</span><span style="'+TITLE+'">Mætingar-athugasemdir</span><span style="margin-left:auto;font-size:12px;color:var(--muted)">birtast líka í Mæting · verkstaðir</span></div>';
      h += maet.length ? maet.map(e => entryRow(e, '<b style="text-transform:capitalize">'+esc(e.employee||'')+'</b> '+chip(e.category||'athugasemd', /veik/i.test(e.category||'')?'red':'warn')+(e.note?' <span style="color:var(--ink-2)">'+esc(e.note)+'</span>':''))).join('') : '<div style="padding:18px;text-align:center;color:var(--muted-2);font-style:italic">Engar athugasemdir</div>';
      h += '</div>';
      // 03 Beiðnir
      h += '<div style="'+CARD+'"><div style="'+HEAD+'"><span style="'+PLATE+'">03</span><span style="'+TITLE+'">Beiðnir til skrifstofu</span></div>';
      h += beid.length ? beid.map(e => entryRow(e, chip(e.category||'beiðni','blue')+(e.worksite_name?' '+chip(e.worksite_name,'muted'):'')+'<div style="color:var(--ink-2);white-space:pre-wrap;margin-top:2px">'+esc(e.note||'')+'</div>')).join('') : '<div style="padding:18px;text-align:center;color:var(--muted-2);font-style:italic">Engar beiðnir</div>';
      h += '</div>';
      // 04 Deilt með verkstað
      h += '<div style="'+CARD+'"><div style="'+HEAD+'"><span style="'+PLATE+'">04</span><span style="'+TITLE+'">Deilt með verkstað</span><span style="margin-left:auto;font-size:12px;color:var(--muted)">TurboPaint-borð, teikningar, hlekkir — birtast í appinu undir „Deilt"</span></div>';
      h += shares.map(sh => '<div style="display:flex;gap:10px;align-items:center;padding:8px 14px;border-top:1px solid var(--line)"><span>'+(sh.kind==='turbopaint'?'📐':'🔗')+'</span><div style="flex:1;min-width:0"><a href="'+esc(sh.url)+'" target="_blank" rel="noopener" style="font-weight:700;color:var(--gold-deep)">'+esc(sh.title)+'</a>'+(sh.note?'<div style="color:var(--ink-2);font-size:12.5px">'+esc(sh.note)+'</div>':'')+'<div style="font-family:var(--font-mono);font-size:10.5px;color:var(--muted)">'+esc(dmy(sh.created_at))+' · '+esc(sh.url).slice(0,80)+'</div></div><button type="button" data-shdel="'+sh.id+'" style="'+KEY+';color:var(--red)" title="Taka úr deilingu">×</button></div>').join('');
      h += '<div style="padding:12px 14px;border-top:1px solid var(--line-2);background:var(--bg);display:grid;grid-template-columns:1fr 1.6fr auto;gap:8px;align-items:end">'
        + '<label style="font-family:var(--font-mono);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)">Heiti<input id="fv-sh-title" placeholder="t.d. Stórhöfði 29 — 2. hæð" style="display:block;width:100%;height:36px;margin-top:4px;padding:0 10px;border:1px solid var(--edge);border-radius:4px;background:var(--input-bg,#f6f3ec);font:inherit;font-size:13px"></label>'
        + '<label style="font-family:var(--font-mono);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)">Slóð (TurboPaint-borð / hlekkur)<input id="fv-sh-url" placeholder="https://kjarni.vercel.app/kjarni/turbopaint…" style="display:block;width:100%;height:36px;margin-top:4px;padding:0 10px;border:1px solid var(--edge);border-radius:4px;background:var(--input-bg,#f6f3ec);font:inherit;font-size:13px"></label>'
        + '<button type="button" id="fv-sh-add" style="'+KEY+';height:36px;border-color:#5a4410;background:var(--gold-face,linear-gradient(180deg,#f3dc95,#b8892e));font-weight:800">📎 Deila</button></div></div>';
      body.innerHTML = h;
      body.querySelectorAll('.fv-open').forEach(b => b.addEventListener('click', () => grOpenWorksite(b.dataset.ws, month)));
      body.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', async () => { const id = Number(b.closest('[data-id]').dataset.id); try{ await post({ action:'update', id, status: b.dataset.st }); load(); }catch(e){ alert('Villa: '+e.message); } }));
      body.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => { if(!confirm('Eyða þessari skráningu?')) return; try{ await post({ action:'delete', id: Number(b.dataset.del) }); load(); }catch(e){ alert('Villa: '+e.message); } }));
      body.querySelectorAll('[data-shdel]').forEach(b => b.addEventListener('click', async () => { if(!confirm('Taka úr deilingu?')) return; try{ await post({ action:'share_delete', id: Number(b.dataset.shdel) }); load(); }catch(e){ alert('Villa: '+e.message); } }));
      const shAdd = body.querySelector('#fv-sh-add'); if(shAdd) shAdd.onclick = async () => { const title = body.querySelector('#fv-sh-title').value.trim(), url = body.querySelector('#fv-sh-url').value.trim(); if(!title || !url){ alert('Heiti og slóð vantar'); return; } try{ await post({ action:'share_add', title, url, kind: /turbopaint|kjarni/i.test(url) ? 'turbopaint' : 'link' }); load(); }catch(e){ alert('Villa: '+e.message); } };
    }catch(e){ body.innerHTML = '<div style="padding:24px;text-align:center;color:var(--red)">Villa: '+esc(e.message)+'</div>'; }
  }
  $view.querySelector('#fv-prev').onclick = () => { state.ui.fv_month = shift(state.ui.fv_month, -1); save(); $view.querySelector('#fv-ml').textContent = ml(state.ui.fv_month); load(); };
  $view.querySelector('#fv-next').onclick = () => { state.ui.fv_month = shift(state.ui.fv_month, 1); save(); $view.querySelector('#fv-ml').textContent = ml(state.ui.fv_month); load(); };
  $view.querySelector('#fv-refresh').onclick = load;
  load();
}
