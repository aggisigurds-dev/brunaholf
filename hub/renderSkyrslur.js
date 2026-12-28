/* hub/renderSkyrslur.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderSkyrslur

async function renderSkyrslur(t){
  const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtKr = n => (Math.round(Number(n)||0)).toLocaleString('is-IS').replace(/,/g,'.') + ' kr';
  const V = window.CG_VALUES || {};
  const val = id => Number((V[id]||{}).value)||0;
  const has = id => !!(V[id] && V[id].ts);
  const ago = ts => { if(!ts) return 'engin gögn enn'; const m=Math.round((Date.now()-ts)/60000);
    if(m<1) return 'rétt í þessu'; if(m<60) return m+' mín síðan'; const h=Math.round(m/60);
    if(h<24) return h+' klst síðan'; return Math.round(h/24)+' d. síðan'; };

  // Notenda-skilgreindar skýrslur (nafn + CG-id sem lögð eru saman). Vistað í localStorage.
  let reports; try{ reports = JSON.parse(localStorage.getItem('cg_reports')||'null'); }catch(_){ reports=null; }
  if(!Array.isArray(reports)) reports = [
    {name:'Óinnheimt virði — klárað en ógreitt', ids:['CG-01','CG-02','CG-03'], note:'Heildar-verðmæti sem er unnið/klárað en peningurinn ekki kominn í hús (óinnheimtar tekjur)'},
    {name:'Ógreitt — sent, bíður greiðslu', ids:['CG-01'], note:'Kröfur sendar en enn ógreiddar'},
    {name:'Ósent — bíður sendingar', ids:['CG-02'], note:'Liðnir mánuðir sem á eftir að senda sem kröfu (drög og vinna án draga)'},
    {name:'Áunnið í mánuðinum — klárað, ekki sent', ids:['CG-03'], note:'Vinna líðandi mánaðar sem er unnin en enn ekki send í bókun / komin í Payday (Tímavera-áætlun + ósend drög mánaðarins)'},
  ];
  window.__cgReports = reports;
  window.__cgSaveReports = ()=>{ try{ localStorage.setItem('cg_reports', JSON.stringify(reports)); }catch(_){} try{ fetch('/api/app-state',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ key:'cg_reports', value: reports })}).then(r=>{ if(!r.ok) throw new Error('HTTP '+r.status); cgVistunVilla(null); }).catch(cgVistunVilla); }catch(e){ cgVistunVilla(e); } };
  // 21.09.2026 (úttekt): samstillta try/catch-ið náði aldrei höfnuðu loforði og r.ok var aldrei lesið — vistun gat mistekist þegjandi.
  // Enginn toast-hjálpari er til í skránni → lítill fastur borði neðst; smellur lokar, næsta heppnaða vistun fjarlægir hann.
  function cgVistunVilla(e){
    let b = document.getElementById('cg-vistun-villa'); if(!e){ if(b) b.remove(); return; }
    if(!b){ b = document.createElement('div'); b.id = 'cg-vistun-villa'; b.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99999;background:#b91c1c;color:#fff;padding:11px 16px;border-radius:10px;font-weight:700;font-size:13px;box-shadow:0 6px 24px rgba(0,0,0,.3);cursor:pointer;max-width:90vw'; b.title = 'Smelltu til að loka'; b.onclick = ()=>b.remove(); document.body.appendChild(b); }
    b.textContent = '⚠ Skýrslan vistaðist EKKI á þjóninn ('+((e&&e.message)||e)+') — hún er aðeins í þessum vafra. Reyndu aftur.';
  }
  // 05.09.2026: skýrslurnar búa á þjóninum (app_kv cg_reports) — localStorage er aðeins skyndiminni.
  fetch('/api/app-state?key=cg_reports',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{
    if(j && Array.isArray(j.value) && j.value.length){ reports.splice(0, reports.length, ...j.value); try{ localStorage.setItem('cg_reports', JSON.stringify(reports)); }catch(_){} if(typeof render==='function') render(); }
  }).catch(()=>{});

  const focus = window.CG_FOCUS; window.CG_FOCUS = null;

  // Tenglar á staðina þar sem maður klárar/sendir → gerir skýrsluna að stjórnborði.
  const actionLinks = ids => {
    const tabs=[...new Set((ids||[]).map(id=>window.cgMeta(id).tab).filter(Boolean))];
    if(!tabs.length) return '';
    return tabs.map(tb=>{ const lbl=(((state||{}).tabs||[]).find(x=>x.id===tb)||{}).label||tb;
      return '<a onclick="state.ui.activeTab=\''+esc(tb)+'\';save();render()" style="cursor:pointer;font-size:11.5px;font-weight:700;color:var(--blue-deep);text-decoration:none;white-space:nowrap">→ '+esc(lbl)+'</a>';
    }).join('<span style="color:var(--edge);margin:0 3px"> · </span>');
  };

  const reportCard = (r,i) => {
    const missing = (r.ids||[]).filter(id=>!has(id));
    const total = (r.ids||[]).reduce((a,id)=>a+val(id),0);
    return '<div style="flex:1 1 260px;min-width:260px;border-radius:16px;padding:16px 18px;background:linear-gradient(180deg,#ffffff,var(--bg-2));box-shadow:0 1px 1px rgba(15,23,42,.05),0 10px 22px -12px rgba(15,23,42,.28);position:relative">'
      +'<button type="button" title="Eyða skýrslu" onclick="cgDeleteReport('+i+')" style="position:absolute;top:9px;right:11px;border:none;background:none;color:var(--muted-2);cursor:pointer;font-size:15px;line-height:1">✕</button>'
      +'<div style="font-size:11px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--muted);padding-right:16px">'+esc(r.name)+'</div>'
      +'<div style="font-size:26px;font-weight:800;color:var(--ink);margin:6px 0 2px;white-space:nowrap">'+fmtKr(total)+'</div>'
      +'<div style="font-size:11px;color:var(--muted-2);margin-bottom:9px">'+esc(r.note||'')+'</div>'
      +'<div style="display:flex;flex-wrap:wrap;gap:5px">'+(r.ids||[]).map(id=>{
          const m=window.cgMeta(id); const ok=has(id);
          return '<span onclick="cgOpen(\''+id+'\')" title="'+esc(m.formula||'')+'" style="cursor:pointer;font:700 10px ui-monospace,monospace;padding:3px 7px;border-radius:6px;'
            +(ok?'color:var(--blue-deep);background:var(--blue-bg);border:1px solid var(--edge)':'color:var(--warn);background:var(--warn-bg);border:1px solid var(--warn-line)')+'">'+esc(id)+(ok?'':' ⏳')+'</span>';
        }).join('')+'</div>'
      +(missing.length?'<div style="font-size:10.5px;color:var(--warn);margin-top:8px">⏳ Opnaðu upprunasíðuna til að sækja: '+esc(missing.join(', '))+'</div>':'')
      +'<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--bg-2);display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="font-size:10.5px;color:var(--muted-2)">Klára &amp; senda:</span>'+actionLinks(r.ids)+'</div>'
      +'</div>';
  };

  const regRows = (window.CG_REGISTRY||[]).map(c=>{
    const ok=has(c.id); const rec=V[c.id]||{};
    return '<tr id="cgrow-'+c.id+'"'+(focus===c.id?' class="cg-row-focus"':'')+' style="border-top:1px solid var(--bg-2)">'
      +'<td style="padding:11px 12px;white-space:nowrap"><span style="font:800 12px ui-monospace,monospace;color:var(--blue-deep);background:var(--blue-bg);border:1px solid var(--edge);border-radius:6px;padding:3px 7px">'+esc(c.id)+'</span></td>'
      +'<td style="padding:11px 12px;font-weight:700;color:var(--ink)">'+esc(c.label)+'</td>'
      +'<td style="padding:11px 12px;font-size:12.5px;color:var(--muted)">'+esc(c.formula)+'</td>'
      +'<td style="padding:11px 12px;text-align:right;font-weight:800;white-space:nowrap;color:'+(ok?'var(--ink)':'var(--warn)')+'">'+(ok?fmtKr(rec.value):'⏳ —')+'</td>'
      +'<td style="padding:11px 12px;font-size:11px;color:var(--muted-2);white-space:nowrap">'+esc(ago(rec.ts))+'</td>'
      +'<td style="padding:11px 12px;text-align:right;white-space:nowrap">'
        +(window.cgIsUser&&window.cgIsUser(c.id)?'<button type="button" title="Eyða handvöldu CG" onclick="cgDeleteUserCG(\''+esc(c.id)+'\')" style="border:1px solid var(--red-line);background:#fff;border-radius:9px;padding:6px 9px;font:inherit;font-size:12px;font-weight:700;color:var(--red-dark);cursor:pointer;margin-right:6px">✕</button>':'')
        +(c.url
            ? '<a href="'+esc(c.url)+'" target="_blank" rel="noopener" style="display:inline-block;border:1px solid var(--edge);background:#fff;border-radius:9px;padding:6px 11px;font:inherit;font-size:12px;font-weight:700;color:var(--ink-2);cursor:pointer;white-space:nowrap;text-decoration:none">Opna tengil →</a>'
            : (c.tab
                ? '<button type="button" onclick="state.ui.activeTab=\''+esc(c.tab)+'\';save();render()" style="border:1px solid var(--edge);background:#fff;border-radius:9px;padding:6px 11px;font:inherit;font-size:12px;font-weight:700;color:var(--ink-2);cursor:pointer;white-space:nowrap">Opna uppruna →</button>'
                : '<span style="color:var(--edge);font-size:12px">—</span>'))+'</td>'
      +'</tr>';
  }).join('');

  const staleAny = (window.CG_REGISTRY||[]).some(c=>!has(c.id));

  $view.innerHTML =
    '<div style="max-width:1180px;margin:0 auto;padding:6px 4px 60px">'
    +'<div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:4px">'
      +'<h1 style="margin:0;font-size:26px;font-weight:800;color:var(--ink)">📊 Skýrslur</h1>'
      +'<span style="font-size:13px;color:var(--muted)">Reikni-samantektir byggðar á CG-auðkennum</span></div>'
    +'<p style="margin:0 0 22px;font-size:13.5px;color:var(--muted);line-height:1.5">Hver samantektar-gluggi í hubbinu fær fast <b>CG-id</b> (Calculation Group). '
      +'Hér má leggja þau saman í skýrslur — t.d. ósendar/ógreiddar upphæðir — og smella á CG-id eða „Opna uppruna" til að fara á staðinn þar sem talan verður til. '
      +'Þessi síða er <b>samantekt</b> — allar breytingar (merkja greitt, fela, eða ef eitthvað var greitt/sent á annan hátt) eru gerðar á upprunasíðunni og talan hér fylgir sjálfkrafa. '
      +'Gildin uppfærast í hvert sinn sem upprunasíðan er opnuð.</p>'
    +'<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:0 0 12px"><h2 style="margin:0;font-size:16px;font-weight:800;color:var(--ink-2)">Skýrslur</h2>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap">'
      +'<button type="button" onclick="cgCaptureOn()" title="Kveiktu á upptöku, flettu að hvaða glugga sem er og smelltu á töluna til að bæta honum við" style="border:1px solid var(--warn);background:linear-gradient(180deg,var(--gold-400),var(--warn));color:#fff;border-radius:10px;padding:8px 14px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer">🎯 Bæta við CG</button>'
      +'<button type="button" onclick="cgAddManual()" title="Slá inn CG handvirkt (heiti + gildi + tengil) — fyrir tölur af öðrum síðum/öppum" style="border:1px solid var(--muted);background:#fff;color:var(--ink-2);border-radius:10px;padding:8px 14px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer">✍️ Handvirkt CG</button>'
      +'<a href="https://slokkvitaeki.netlify.app" target="_blank" rel="noopener" title="Opna Slökkvitæki-appið í nýjum flipa til að lesa töluna — bættu henni svo við með „Handvirkt CG"" style="display:inline-flex;align-items:center;border:1px solid var(--red);background:#fff;color:var(--red-dark);border-radius:10px;padding:8px 14px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;text-decoration:none">🔗 Slökkvitæki →</a>'
      +'<button type="button" onclick="cgAddReport()" style="border:1px solid var(--blue-deep);background:linear-gradient(180deg,var(--blue),var(--blue-deep));color:#fff;border-radius:10px;padding:8px 14px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer">➕ Ný skýrsla</button></div></div>'
    +'<div style="display:flex;flex-wrap:wrap;gap:14px;margin-bottom:30px">'+reports.map(reportCard).join('')+'</div>'
    +'<h2 style="margin:0 0 12px;font-size:16px;font-weight:800;color:var(--ink-2)">CG-skrá — merktir reikni-gluggar</h2>'
    +(staleAny?'<div style="font-size:12.5px;color:var(--warn);background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:10px;padding:9px 13px;margin-bottom:12px">⏳ Sum gildi vantar — opnaðu viðkomandi upprunasíðu einu sinni svo talan skráist (innbyggðu CG-01–04 fara í sameiginlega safnið og sjást þá á öllum tölvum).</div>':'')
    +'<div style="overflow-x:auto;border:1px solid var(--bg-2);border-radius:14px;background:#fff;box-shadow:0 10px 24px -18px rgba(15,23,42,.3)">'
      +'<table style="width:100%;border-collapse:collapse;font-size:13.5px">'
      +'<thead><tr style="background:var(--tbl-header);text-align:left;color:var(--muted);font-size:11px;letter-spacing:.06em;text-transform:uppercase">'
        +'<th style="padding:10px 12px">CG-id</th><th style="padding:10px 12px">Heiti</th><th style="padding:10px 12px">Útreikningur</th>'
        +'<th style="padding:10px 12px;text-align:right">Gildi</th><th style="padding:10px 12px">Uppfært</th><th style="padding:10px 12px"></th></tr></thead>'
      +'<tbody>'+regRows+'</tbody></table></div>'
    +'<p style="margin:18px 2px 0;font-size:12px;color:var(--muted-2);line-height:1.5">💡 Smelltu á <b>🎯 Bæta við CG</b> til að taka upp hvaða glugga sem er: flettu að honum í appinu og smelltu á töluna — hann verður að nýju CG-id sem þú getur sett í skýrslur hér. '
      +'Innbyggð CG (CG-01–04) uppfærast sjálfkrafa; handvalin CG geyma síðasta gildi (taktu upp aftur til að uppfæra).</p>'
    +'</div>';

  if(focus){ const el=document.getElementById('cgrow-'+focus); if(el){ el.scrollIntoView({behavior:'smooth',block:'center'}); setTimeout(()=>{ el.classList.remove('cg-row-focus'); },2600); } }
}
