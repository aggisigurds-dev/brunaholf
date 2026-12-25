/* hub/renderTvMaeting.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderTvMaeting

async function renderTvMaeting(t){
  const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const WD = ['Sunnudagur','Mánudagur','Þriðjudagur','Miðvikudagur','Fimmtudagur','Föstudagur','Laugardagur'];
  const MN = ['jan','feb','mar','apr','maí','jún','júl','ágú','sep','okt','nóv','des'];
  const dayLbl = iso => { const d=new Date(iso+'T00:00:00'); if(isNaN(d)) return iso;
    const today=new Date(); today.setHours(0,0,0,0);
    const diff=Math.round((today-d)/864e5);
    const base=WD[d.getDay()]+' '+d.getDate()+'. '+MN[d.getMonth()];
    return diff===0?('Í dag — '+base):diff===1?('Í gær — '+base):base; };
  const hf = n => (Math.round((Number(n)||0)*100)/100).toLocaleString('is-IS');
  state.ui.tvm_days = state.ui.tvm_days || 8;

  /* ── Skýringarreitur við hverja röð (Agnar 23.09.2026) ──────────────────────
     „texta lína hægra megin sem er hægt að setja inn skýringu á t.d. fjarvist.
     Svo það vistist og saveist allstaðar."

     Nóturnar liggja í app_kv undir lyklinum `maeting_notur`, og hver nóta er
     eitt stak undir `value.ui` með lykilinn `YYYY-MM-DD|starfsmaður`. Vistun fer
     um `patch:{ui:{…}}` → RPC hub_state_merge, sem sameinar EINA nótu inn í
     röðina með röð-læsingu. Þess vegna geta fjórar vélar skrifað samtímis án
     þess að nokkur nóta glatist — sama leið og hub_state notar.

     Reiturinn er í sömu línu og tímarnir, hægra megin (margin-left:auto). */
  const notaLykill = (dags, nafn) => dags + '|' + String(nafn || '').trim().toLowerCase();
  // Lokaður dagur má ekki fela neitt: hausinn telur þá sem vantar í Tímaveru og skráðar skýringar.
  const dagMerki = (day, rows) => {
    const inni = day.staff.map(s=>String(s.employee).toLowerCase());
    const vantar = [...new Set((rows||[]).filter(e=>e.entry_date===day.date).map(e=>String(e.employee||'').toLowerCase()).filter(n=>!inni.includes(n)))];
    const skyr = [...inni, ...vantar].filter(n => TVM_NOTUR && TVM_NOTUR[notaLykill(day.date, n)]).length;
    return (vantar.length ? '<span style="color:var(--red)">' + vantar.length + ' ekki í Tímaveru</span> · ' : '')
      + (skyr ? '<span style="color:var(--ink)">📝 ' + skyr + (skyr === 1 ? ' skýring' : ' skýringar') + '</span> · ' : '');
  };
  const notaReitur = (dags, nafn) => {
    const k = notaLykill(dags, nafn);
    const v = (TVM_NOTUR && TVM_NOTUR[k]) || '';
    return '<input class="tvm-nota" data-k="' + esc(k) + '" value="' + esc(v) + '" maxlength="180" ' +
      'placeholder="Skýring — t.d. veikur, frí, seinkun…" ' +
      'title="Skýring á þessari mætingu. Vistast strax og sést á öllum tækjum." ' +
      'style="margin-left:auto;flex:0 1 300px;min-width:180px;height:32px;padding:0 10px;border:1px solid var(--line-2);' +
      'border-left:3px solid ' + (v ? 'var(--gold-deep)' : 'var(--line-2)') + ';border-radius:var(--radius-sm);' +
      'background:var(--card);color:var(--ink);font:inherit;font-size:12.5px;outline:none">';
  };

  $view.innerHTML = `
    <div style="max-width:860px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:6px">
        <div>
          <div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">TÍMAVERA · SÍÐUSTU ${state.ui.tvm_days} DAGAR</div>
          <h1 style="margin:0;font-family:var(--font-display);font-size:30px;font-weight:700;letter-spacing:.2px;color:var(--ink)">Mæting · verkstaðir</h1>
          <div style="font-size:12px;color:var(--muted);margin-top:4px" id="tvm-meta">Hvenær starfsmenn mættu og hættu — beint úr Tímaveru · Sæki…</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap" id="tvm-range">
          ${[3,8,14,31].map(n=>`<button data-d="${n}" type="button" style="padding:7px 13px;border-radius:var(--radius-sm);cursor:pointer;font:inherit;font-size:12.5px;font-weight:600;${n===state.ui.tvm_days?'border:1px solid var(--navy-dark);background:var(--navy-dark);color:#fff':'border:1px solid var(--line-2);background:var(--card);color:var(--ink-2)'}">${n} d.</button>`).join('')}
          <button id="tvm-sync" type="button" title="Sækja nýjustu tímafærslur beint úr Tímaveru API" style="padding:7px 13px;border-radius:var(--radius-sm);cursor:pointer;font:inherit;font-size:12.5px;font-weight:600;border:1px solid var(--navy-dark);background:var(--navy-dark);color:#fff">↻ Samstilla</button>
          <button id="tvm-refresh" type="button" style="padding:7px 13px;border-radius:var(--radius-sm);cursor:pointer;font:inherit;font-size:12.5px;font-weight:600;border:1px solid var(--line-2);background:var(--card);color:var(--ink-2)">↻</button>
          <button id="tvm-share" type="button" title="Afrita tengil á staka Mætingarsíðu — viðtakandinn sér aðeins þessa síðu (engin hliðarstika, aðeins lestur)" style="padding:7px 13px;border-radius:var(--radius-sm);cursor:pointer;font:inherit;font-size:12.5px;font-weight:600;border:1px solid var(--line-2);background:var(--card);color:var(--ink-2)">Deila síðu</button>
        </div>
      </div>
      <div id="tvm-list"><div style="padding:32px;text-align:center;color:var(--muted-2)">Sæki mætingu…</div></div>
    </div>`;

  async function load(){
    const list = $view.querySelector('#tvm-list'); const meta = $view.querySelector('#tvm-meta');
    try{
      const r = await fetch('/api/timavera-dagar?days='+state.ui.tvm_days, {cache:'no-store'});
      const d = await r.json();
      await tvmSaekjaNotur();   // skýringarnar (app_kv) — sóttar áður en raðirnar eru teiknaðar
      // 💬 Athugasemdir úr Brunaþéttingar-appinu (veikur / seint / fjarverandi) per dag+starfsmaður
      const fr = await fetch('/api/field-app?op=entries&days='+(state.ui.tvm_days+1)+'&kind=maeting&shares=0', {cache:'no-store'}).catch(()=>null);
      const fj = fr && fr.ok ? await fr.json().catch(()=>({rows:[]})) : {rows:[]};
      const FM = {}; for(const e of (fj.rows||[])){ const k = e.entry_date+'|'+String(e.employee||'').toLowerCase(); (FM[k] = FM[k]||[]).push(e); }
      const fmChip = e => { const sick = /veik/i.test(e.category||''); return '<span style="display:inline-block;background:'+(sick?'var(--red-bg)':'var(--warn-bg)')+';color:'+(sick?'var(--red)':'var(--warn)')+';border:1px solid '+(sick?'var(--red-line)':'var(--warn-line)')+';border-radius:3px;padding:2px 9px;margin:2px 3px 0 0;font-size:11.5px;font-weight:600">💬 '+esc(e.category||'athugasemd')+(e.note?': '+esc(e.note):'')+' <span style="opacity:.65">· '+esc(e.author||'')+'</span></span>'; };
      if(!r.ok || d.error) throw new Error(d.error||('HTTP '+r.status));
      if(meta) meta.textContent = 'Hvenær starfsmenn mættu og hættu — beint úr Tímaveru · síðustu '+d.days_back+' dagar';
      // Ferskleika-viðvörun: gögnin ná bara að lokum nýjustu útflutningsskrárinnar
      // úr Tímaveru — ef nýjasta færslan er >1 dags gömul segjum við það hreint út
      // (samstilling flytur bara skrána sem er til; hún býr ekki til nýja daga).
      let staleBanner = '';
      // 19.10.2026 (Agnar: „Mæting sér tímana, en heldur því samt fram að seinustu gögnin séu frá föstudegi"):
      // newest_entry er nýjasta LOKAÐA færslan í timavera_entries; opnar færslur dagsins koma beint úr Tímaveru-API
      // og eru í d.days. Sé dagur með færslum nýrri en newest_entry (í dag, allir inni) er ekkert gamalt — þá segjum
      // við hvar lokaðar færslur enda í stað þess að hrópa „3 daga gömul" fyrir ofan 10 manns í vinnu.
      const nyjastiDagur = (d.days||[]).map(x => x && x.date).filter(Boolean).sort().pop() || null;
      if (d.newest_entry) {
        const nd = new Date(d.newest_entry+'T00:00:00'); const t0 = new Date(); t0.setHours(0,0,0,0);
        const ageD = Math.round((t0-nd)/864e5);
        const liveNyrra = !!(nyjastiDagur && nyjastiDagur > d.newest_entry);
        if (ageD > 1 && liveNyrra) {
          staleBanner = '<div style="background:var(--card);border:1px solid var(--line);border-radius:12px;padding:9px 15px;margin-bottom:12px;font-size:12px;color:var(--muted);line-height:1.5">'+
            'ℹ️ Lokaðar færslur ná til <b>'+esc(dayLbl(d.newest_entry))+'</b> · færslur frá '+esc(dayLbl(nyjastiDagur))+' eru lifandi úr Tímaveru og fara í tímatöfluna við útstimplun.</div>';
        } else if (ageD > 1) {
          staleBanner = '<div style="background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:12px;padding:11px 15px;margin-bottom:12px;font-size:12.5px;color:var(--warn);line-height:1.5">'+
            '⚠️ <b>Nýjustu Tímaveru-gögnin eru frá '+esc(dayLbl(d.newest_entry))+' ('+ageD+' daga gömul).</b> '+
            (d.source_file ? 'Nýjasta útflutningsskráin („'+esc(d.source_file)+'") nær bara þangað — ' : '')+
            'smelltu á <b>🔄 Samstilla</b> hér að ofan — það sækir nýjustu færslurnar beint úr Tímaveru API.</div>';
        }
      }
      if(!(d.days||[]).length){ list.innerHTML = staleBanner + '<div style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:26px;text-align:center;color:var(--muted-2);font-style:italic">Engar tímafærslur á tímabilinu</div>'; return; }
      // Gull þema (mockup 05): fasta taflan → flex-wrap raðir — nafn ·
      // „07:51 → 15:31 · 4,09 klst" (mætti grænt, hætti rautt á tímanum
      // sjálfum) · verkstaðapillur undir. Engin lárétt rennsla lengur.
      const opnirDagar = new Set([...list.querySelectorAll('details.tvm-dagur[open]')].map(x=>x.dataset.dagur));
      list.innerHTML = staleBanner + d.days.map((day,i)=>`
        <details class="tvm-dagur" data-dagur="${esc(day.date)}"${i===0 || opnirDagar.has(String(day.date)) ? ' open' : ''} style="background:var(--card);border:1px solid var(--line);border-radius:var(--radius);margin-bottom:12px;overflow:hidden;box-shadow:var(--shadow-sm)">
          <summary style="padding:11px 18px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;border-bottom:1px solid var(--line);background:var(--tbl-header)">
            <div style="font-family:var(--font-display);font-weight:600;color:var(--ink);font-size:15px;letter-spacing:.2px">${esc(dayLbl(day.date))}</div>
            <div style="font-size:12px;color:var(--muted);font-weight:600" class="ky-num">${dagMerki(day, fj.rows)}${day.staff.length} starfsm. · ${day.open_count?`<span style="color:var(--green)">${day.open_count} inni núna</span> · `:''}<span style="color:var(--ink)">${hf(day.total_hours)} klst${day.open_count?' hingað til':''}</span></div>
          </summary>
          ${day.staff.map(s=>`
            <div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;padding:9px 18px;border-top:1px solid var(--line)">
              <span style="font-weight:600;color:var(--ink);text-transform:capitalize;min-width:140px">${esc(s.employee)}</span>
              <span class="ky-num" style="white-space:nowrap;font-weight:600"><span style="color:var(--green)">${esc(s.in||'—')}</span> <span style="color:var(--muted-2)">→</span> ${s.open?'<span style="color:var(--green)">í vinnu</span>':`<span style="color:var(--red)">${esc(s.out||'—')}</span>`} <span style="color:var(--muted);font-weight:500"> · ${hf(s.hours)} klst${s.open?' hingað til':''}</span></span>
              <span style="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:3px;margin-top:1px">${s.projects.map(p=>{
                // Lita-kóðun verkstaða (ósk Agnars 2026-07-17): Slökkvitæki sér,
                // veikindi rautt, annað hlutlaust — nú á þemabreytum.
                const pn = String(p.project||'');
                const c = /veikindi|sick/i.test(pn) ? ['var(--red-bg)','var(--red)']
                      : /slökkvit|slokkvit/i.test(pn) ? ['var(--info-bg)','var(--blue)']
                      : ['var(--bg-2)','var(--ink-2)'];
                return `<span style="display:inline-block;background:${c[0]};color:${c[1]};border-radius:3px;padding:2px 9px;margin:1px 3px 1px 0;font-size:11.5px;white-space:nowrap;font-weight:600">${esc(pn)} <span style="opacity:.65" class="ky-num">${hf(p.hours)}klst${p.in?' · '+esc(p.in)+'–'+(p.open?'í vinnu':esc(p.out||'?')):''}</span></span>`;
              }).join('')}</span>
              ${notaReitur(day.date, s.employee)}
              ${(FM[day.date+'|'+String(s.employee).toLowerCase()]||[]).length ? '<span style="flex:1 1 100%;display:flex;flex-wrap:wrap">'+(FM[day.date+'|'+String(s.employee).toLowerCase()]||[]).map(fmChip).join('')+'</span>' : ''}
            </div>`).join('')}
          ${[...new Set((fj.rows||[]).filter(e=>e.entry_date===day.date && !day.staff.some(s=>String(s.employee).toLowerCase()===String(e.employee||'').toLowerCase())).map(e=>String(e.employee||'')))].map(n=>`
            <div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;padding:9px 18px;border-top:1px solid var(--line)">
              <span style="font-weight:600;color:var(--ink);text-transform:capitalize;min-width:140px">${esc(n)}</span>
              <span style="font-size:12px;color:var(--red);font-weight:600">ekki í Tímaveru</span>
              ${notaReitur(day.date, n)}
              <span style="flex:1 1 100%;display:flex;flex-wrap:wrap">${(FM[day.date+'|'+n.toLowerCase()]||[]).map(fmChip).join('')}</span>
            </div>`).join('')}
        </details>`).join('');
    }catch(e){
      list.innerHTML = '<div style="padding:26px;color:var(--red);background:#fff;border:1px solid var(--red-line);border-radius:12px">Gat ekki sótt mætingu: '+esc(e.message||String(e))+'</div>';
    }
  }
  // Skýringarreitirnir: vistast við blur/Enter. Ein nóta í einu um hub_state_merge,
  // svo samtímis skrif frá öðru tæki yfirskrifa ekki hinar nóturnar.
  $view.addEventListener('change', async e => {
    const inp = e.target.closest && e.target.closest('input.tvm-nota'); if(!inp) return;
    const k = inp.dataset.k; if(!k) return;
    const gildi = inp.value.trim();
    if(gildi === (TVM_NOTUR[k] || '')) return;
    inp.style.borderLeftColor = 'var(--muted-2)';
    try{
      await tvmVistaNotu(k, gildi);
      inp.style.borderLeftColor = gildi ? 'var(--gold-deep)' : 'var(--line-2)';
      inp.title = 'Vistað ' + new Date().toLocaleTimeString('is-IS',{hour:'2-digit',minute:'2-digit'}) + ' — sést á öllum tækjum.';
    }catch(err){
      inp.style.borderLeftColor = 'var(--red)';
      inp.title = 'Vistaðist EKKI: ' + (err.message||err);
      alert('Skýringin vistaðist ekki: ' + (err.message||err));
    }
  });
  $view.addEventListener('keydown', e => {
    const inp = e.target.closest && e.target.closest('input.tvm-nota');
    if(inp && e.key === 'Enter'){ e.preventDefault(); inp.blur(); }
  });
  $view.querySelectorAll('#tvm-range [data-d]').forEach(b=>b.addEventListener('click',()=>{ state.ui.tvm_days=+b.dataset.d; save(); render(); }));
  const rf = $view.querySelector('#tvm-refresh'); if(rf) rf.addEventListener('click', load);
  // Tímavera samstillt annars staðar (annar takki / annar gluggi) → endurhlaða listann hér.
  if(window.__tvmSync) document.removeEventListener('hub-sync-done', window.__tvmSync);
  window.__tvmSync = ev => { if(ev && ev.detail && ev.detail.wf==='timavera' && document.getElementById('tvm-list')) load(); };
  document.addEventListener('hub-sync-done', window.__tvmSync);
  // 🔗 Deilanlegur tengill á stöku síðuna /maeting.html (aðeins lestur, engin hliðarstika).
  const sh = $view.querySelector('#tvm-share');
  if(sh) sh.addEventListener('click', async () => {
    const url = location.origin + '/maeting.html';
    let ok = false;
    try{ await navigator.clipboard.writeText(url); ok = true; }catch(_){
      try{ const ta=document.createElement('textarea'); ta.value=url; ta.style.cssText='position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); ok=document.execCommand('copy'); ta.remove(); }catch(__){}
    }
    const orig = 'Deila síðu';
    sh.textContent = ok ? '✓ Hlekkur afritaður' : url;
    setTimeout(() => { sh.textContent = orig; }, ok ? 2500 : 12000);
  });
  // 🔄 Samstilla — beintengingin við Tímaveru API (timavera-pull, 2026-07-10):
  // sækir vinnufærslur síðustu daga beint frá api.timavera.is og upsertar í
  // timavera_entries — enginn xlsx-export/bridge lengur nauðsynlegur.
  const sy = $view.querySelector('#tvm-sync');
  if (sy) sy.addEventListener('click', async () => {
    const orig = sy.textContent;
    sy.disabled = true; sy.textContent = '… Samstilli';
    try {
      const days = Math.max(state.ui.tvm_days || 8, 8);
      const r = await fetch('/api/timavera-pull?days=' + days, { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status));
      sy.textContent = '✓ ' + (d.upserted != null ? d.upserted + ' færslur' : 'Búið');
      // láta alla „Samstilla Tímavera" takka (og aðra flipa/glugga) vita — sjá hub-sync-buttons.js
      try{ if(window.HubSync) HubSync.announce('timavera','done','✓ samstillt núna · '+(d.upserted != null ? d.upserted : 0)+' færslur'); }catch(_){}
      await load();
    } catch (e) {
      sy.textContent = '⚠ Villa';
      alert('Samstilling mistókst: ' + (e.message || e) + '\n\nEf API-lykillinn er ekki skráður: Bakendi → „🕒 Tímavera API — beintenging".');
    } finally {
      sy.disabled = false;
      setTimeout(() => { sy.textContent = orig; }, 4000);
    }
  });
  load();
}
