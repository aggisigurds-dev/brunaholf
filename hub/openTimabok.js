/* hub/openTimabok.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ openTimabok

async function openTimabok(name, month){
  ensureGrModalCss();
  const key = name+'|'+month;
  const bg = document.createElement('div');
  bg.className = 'gr-modal-bg';
  bg.innerHTML = `<div class="gr-modal" style="display:block;width:min(820px,96vw);min-height:0"><div class="gr-form" style="width:100%">
    <div class="gr-mh"><h2>🕒 Tímaskýrsla — ${escapeHtml(name)} · ${escapeHtml(monthLabelStatic(month))}</h2><button class="gr-x" id="tbk-x" type="button">×</button></div>
    <div style="font-size:12px;color:var(--muted);margin:2px 0 8px">Mæting starfsmanna — fylgiskjal með reikningi. Breyttu tímum beint í töflunni; „💾 Vista" geymir breytingar (samstillt milli tækja), „📄 Vista PDF" geymir á Supabase (engin innskráning).</div>
    <div id="tbk-body"><div class="gr-loading">Sæki tímafærslur…</div></div>
    <div class="gr-actions" style="margin-top:10px">
      <button class="gr-btn" id="tbk-refetch" type="button" title="Sækja tímafærslur aftur úr Tímaveru fyrir þennan mánuð (les gögnin sem þegar eru komin inn — sama uppspretta og efnislistinn, engin ný lifandi Tímavera-sókn). Hendir handvirkum breytingum mánaðarins.">🔄 Endursækja úr tímaveru.is</button>
      <button class="gr-btn" id="tbk-add" type="button">＋ Bæta línu</button>
      <button class="gr-btn gr-btn-primary" id="tbk-save" type="button">💾 Vista</button>
      <button class="gr-btn" id="tbk-pdf" type="button">📄 Vista PDF</button>
      <button class="gr-btn" id="tbk-print" type="button">🖨 Prenta</button>
      <button class="gr-btn" id="tbk-close" type="button">Loka</button>
      <span id="tbk-st" style="font-size:12px;color:var(--muted);align-self:center"></span>
    </div>
  </div></div>`;
  document.body.appendChild(bg);
  const close = ()=> bg.remove();
  bg.addEventListener('mousedown', e=>{ if(e.target===bg) close(); });
  document.getElementById('tbk-x').onclick = close;
  document.getElementById('tbk-close').onclick = close;
  const st = document.getElementById('tbk-st');

  let rows = [];
  const saved = (state.ui && state.ui.timabok_edits && state.ui.timabok_edits[key]) || null;
  // Yfirvinnu-stilling (☑ + þröskuldur klst/dag) — fylgir vistaða eintakinu.
  const yf = (saved && saved.yfirvinna)
    ? { on: !!saved.yfirvinna.on, thr: (Number(saved.yfirvinna.thr) > 0 ? Number(saved.yfirvinna.thr) : 8) }
    : { on: false, thr: 8 };
  const sortRows = ()=> rows.sort((a,b)=> String(b.date).localeCompare(String(a.date)) || String(a.employee).localeCompare(String(b.employee),'is'));
  // Taflan birtist STRAX (hangir aldrei); Tímavera er sótt í bakgrunni með tímamörkum
  // svo hægt kall eða teikni-villa festi ekki gluggann á „Sæki tímafærslur…".
  if(saved && Array.isArray(saved.rows)){
    rows = saved.rows.map(r=>({...r}));
    st.textContent = 'breytt eintak (vistað ' + (saved.saved_at? String(saved.saved_at).slice(0,10).split('-').reverse().join('/') : '') + ')';
    sortRows(); paint();
    // 16.11.2026: sé mánuðurinn samreikningur (þjónninn skilar þá `period`) og eintakið nær ekki yfir tímabilið, víkur það
    // fyrir lifandi Tímaveru — annars sýndi glugginn (og PDF-ið úr honum) aðeins seinni mánuðinn. Eintakinu er ekki eytt.
    if(name && /^\d{4}-\d{2}$/.test(String(month))) fetch(`/api/timabok?worksite=${encodeURIComponent(name)}&month=${encodeURIComponent(month)}`).then(r=>r.json()).then(data=>{
      if(!bg.isConnected || !data || !data.period || tbkEditGilt(saved, month, data.period.from)) return;
      rows = (data.rows||[]).map(r=>({ date:r.date||'', employee:r.employee||'', time_in:r.time_in||'', time_out:r.time_out||'', hours:Number(r.hours)||0, project:r.project||'' }));
      st.textContent = 'samreikningur ' + String(data.period.from).split('-').reverse().join('/') + '–' + String(data.period.to).split('-').reverse().join('/') + ' — sótt úr Tímaveru (eldra eintak náði aðeins yfir einn mánuð)';
      sortRows(); paint();
    }).catch(()=>{});
  } else if(!name || !/^\d{4}-\d{2}$/.test(String(month))){
    // Vantar verkstað/mánuð (t.d. Payday-drög án verkstaðar) → ekkert að sækja.
    st.textContent = 'vantar verkstað/mánuð — bættu við línum handvirkt (＋)';
    paint();
  } else {
    paint();   // tóm tafla strax svo glugginn sé nothæfur samstundis
    const _b0 = document.getElementById('tbk-body'); if(_b0) _b0.innerHTML = '<div class="gr-loading">Sæki tímafærslur…</div>';
    (async()=>{
      try{
        const ctrl = new AbortController(); const to = setTimeout(()=>ctrl.abort(), 15000);
        const resp = await fetch(`/api/timabok?worksite=${encodeURIComponent(name)}&month=${encodeURIComponent(month)}`, { signal: ctrl.signal });
        clearTimeout(to);
        const data = await resp.json().catch(()=>({}));
        if(!resp.ok) throw new Error(data.error||('HTTP '+resp.status));
        rows = (data.rows||[]).map(r=>({ date:r.date||'', employee:r.employee||'', time_in:r.time_in||'', time_out:r.time_out||'', hours:Number(r.hours)||0, project:r.project||'' }));
        sortRows();
      }catch(e){
        if(!bg.isConnected) return;   // notandi lokaði glugganum á meðan
        st.textContent = 'gat ekki sótt Tímaveru ('+(e&&e.name==='AbortError'?'timeout':escapeHtml(String(e&&e.message||e)))+') — bættu við handvirkt';
      }
      paint();
    })();
  }

  function paint(){
    const body = document.getElementById('tbk-body'); if(!body) return;
    try{
    const t = tbkYfSplit(rows, yf);
    // Per-röð ÐV/YF dálkar (verkefnalisti 65adc9e7): þegar Yfirvinna er hökuð
    // sýnir hver lína sína skiptingu — fyrstu klst dagsins (per starfsmann,
    // raðað eftir Inn-tíma) upp að þröskuldinum eru dagvinna, restin yfirvinna.
    const rs = tbkRowSplit(rows, { on: t.on, thr: t.thr });
    const rcls = t.on ? ' tbk-r8' : '';
    // 17.09.2026: project_aliases rúlla mörgum Tímaveru-verkstöðum upp í eitt nafn.
    // Dálkurinn birtist AÐEINS þegar línurnar koma úr fleiri en einum — annars
    // segir línan yfir töflunni hvaðan þær koma og útlitið helst óbreytt.
    const verkstadir = [...new Set(rows.map(r => (r.project||'').trim()).filter(Boolean))];
    const margirVerkst = verkstadir.length > 1;
    const head = `<div class="tbk-r tbk-h${rcls}"><span>Dagsetning</span><span>Starfsmaður</span><span>Inn</span><span>Út</span><span>Tímar</span>${margirVerkst?'<span>Verkstaður</span>':''}${t.on?'<span style="text-align:right">Dagv.</span><span style="text-align:right">Yfirv.</span>':''}<span></span></div>`;
    // 16.10.2026 (Agnar: „Dagsetningar snúa öfugt, vill hafa DD MM YYYY"): textareitur dd/mm/áááá í stað type="date",
    // sem teiknaði 10/15/2026 eftir tungumáli vafrans. Geymt gildi (rows[i].date) er áfram ISO áááá-mm-dd.
    const tbkDmy = v => { const m = String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(v||''); };
    const tbkYmd = v => { const p = String(v||'').trim().split(/[./-]/); if(p.length !== 3) return ''; const d = p[0].padStart(2,'0'), m = p[1].padStart(2,'0'), y = p[2].length === 2 ? '20' + p[2] : p[2]; if(!/^\d{4}$/.test(y) || +m < 1 || +m > 12 || +d < 1 || +d > 31) return ''; return y + '-' + m + '-' + d; };
    const rr = rows.map((r,i)=>`<div class="tbk-r${rcls}">
        <input type="text" inputmode="numeric" maxlength="10" placeholder="dd/mm/áááá" value="${escapeAttr(tbkDmy(r.date))}" data-f="date" data-i="${i}">
        <input type="text" value="${escapeAttr(r.employee)}" data-f="employee" data-i="${i}" placeholder="Nafn">
        <input type="text" value="${escapeAttr(r.time_in)}" data-f="time_in" data-i="${i}" placeholder="08:00">
        <input type="text" value="${escapeAttr(r.time_out)}" data-f="time_out" data-i="${i}" placeholder="16:00">
        <input type="text" inputmode="decimal" value="${escapeAttr(String(r.hours))}" data-f="hours" data-i="${i}" class="tbk-h-in">
        ${t.on?`<span class="tbk-ro">${_phr(rs[i].dv)}</span><span class="tbk-ro yf">${rs[i].yf>0?_phr(rs[i].yf):''}</span>`:''}
        ${margirVerkst?`<span class="tbk-verkr" title="Verkstaður í Tímaveru">${escapeHtml(r.project||'—')}</span>`:''}
        <button class="tbk-del" data-del="${i}" title="Fjarlægja línu">✕</button>
      </div>`).join('');
    const emp = Object.keys(t.byEmp).sort((a,b)=>a.localeCompare(b,'is')).map(e=>{
      const m = t.byEmp[e];
      return t.on
        ? `<div class="tbk-er tbk-er5"><span>${escapeHtml(e)}</span><span>${m.days.size} dagar</span><span>${_phr(m.dv)}</span><span>${_phr(m.yf)}</span><span>${_phr(m.hours)} klst</span></div>`
        : `<div class="tbk-er"><span>${escapeHtml(e)}</span><span>${m.days.size} dagar</span><span>${_phr(m.hours)} klst</span></div>`;
    }).join('');
    const empHead = t.on
      ? `<div class="tbk-er tbk-eh tbk-er5"><span>Starfsmaður</span><span>Dagar</span><span>Dagvinna</span><span>Yfirvinna</span><span>Tímar</span></div>`
      : `<div class="tbk-er tbk-eh"><span>Starfsmaður</span><span>Dagar</span><span>Tímar</span></div>`;
    body.innerHTML = `${verkstadir.length?`<div class="tbk-verkhaus">Úr Tímaveru: ${verkstadir.map(v=>escapeHtml(v)).join(' · ')}</div>`:''}<div class="tbk-tbl${margirVerkst?' tbk-verk':''}">${head}${rr||'<div class="gr-loading" style="padding:10px">Engar línur — bættu við með ＋.</div>'}</div>
      <div class="tbk-yf">
        <label><input type="checkbox" id="tbk-yf" ${t.on?'checked':''}> Yfirvinna</label>
        <input type="text" inputmode="decimal" class="thr" id="tbk-yf-thr" value="${escapeAttr(tbkThrTxt(yf.thr))}" ${t.on?'':'disabled'}>
        <span class="hint">klst/dag — tímar umfram teljast yfirvinna</span>
      </div>
      ${t.on?`<div class="tbk-tot tbk-sub"><span>Dagvinna</span><b>${_phr(t.dv)} klst</b></div>
      <div class="tbk-tot tbk-sub"><span>Yfirvinna (yfir ${tbkThrTxt(t.thr)} klst/dag)</span><b>${_phr(t.yf)} klst</b></div>`:''}
      <div class="tbk-tot"><span>Tímar alls</span><b>${_phr(t.total)} klst</b></div>
      ${emp?`<div class="tbk-emp">${empHead}${emp}</div>`:''}`;
    body.querySelectorAll('input[data-i]').forEach(inp=> inp.addEventListener('change',()=>{ const i=+inp.dataset.i, f=inp.dataset.f; rows[i][f] = f==='hours'? (Number(String(inp.value).replace(',','.').replace(/[^\d.]/g,''))||0) : f==='date' ? (tbkYmd(inp.value) || rows[i].date) : inp.value;
      // 16.11.2026: INN/ÚT breytt → TÍMAR reiknast upp á nýtt (sama regla og í Efnislistanum, tbkKlstMilli)
      if(f==='time_in'||f==='time_out'){ const h = tbkKlstMilli(rows[i].time_in, rows[i].time_out); if(h != null) rows[i].hours = h; }
      if(f==='hours'||f==='employee'||f==='date'||f==='time_in'||f==='time_out') paint(); }));
    body.querySelectorAll('[data-del]').forEach(b=> b.onclick=()=>{ rows.splice(+b.dataset.del,1); paint(); });
    const yfChk = body.querySelector('#tbk-yf'), yfThr = body.querySelector('#tbk-yf-thr');
    if(yfChk) yfChk.onchange = ()=>{ yf.on = yfChk.checked; paint(); };
    if(yfThr) yfThr.addEventListener('change', ()=>{ const v = Number(String(yfThr.value).replace(',','.').replace(/[^\d.]/g,'')); yf.thr = v>0? v : 8; paint(); });
    }catch(err){ body.innerHTML = `<div class="gr-loading">Villa við að teikna tímaskýrslu: ${escapeHtml(String(err&&err.message||err))}</div>`; }
  }

  document.getElementById('tbk-add').onclick = ()=>{ rows.unshift({ date:month+'-01', employee:'', time_in:'', time_out:'', hours:0 }); paint(); };
  document.getElementById('tbk-refetch').onclick = async ()=>{
    const btn = document.getElementById('tbk-refetch');
    if(!name || !/^\d{4}-\d{2}$/.test(String(month))){ st.textContent = 'Vantar verkstað/mánuð'; return; }
    if(!confirm('Endursækja tímafærslur úr gagnagrunni og henda handvirkum breytingum þessa mánaðar?')) return;
    btn.disabled = true; const old = btn.textContent; btn.textContent = '⏳ Sæki…';
    try{
      const ctrl = new AbortController(); const to = setTimeout(()=>ctrl.abort(), 15000);
      const resp = await fetch(`/api/timabok?worksite=${encodeURIComponent(name)}&month=${encodeURIComponent(month)}`, { signal: ctrl.signal });
      clearTimeout(to);
      const data = await resp.json().catch(()=>({}));
      if(!resp.ok) throw new Error(data.error||('HTTP '+resp.status));
      rows = (data.rows||[]).map(r=>({ date:r.date||'', employee:r.employee||'', time_in:r.time_in||'', time_out:r.time_out||'', hours:Number(r.hours)||0, project:r.project||'' }));
      // Clear saved local edits so the modal no longer shows "breytt eintak"
      if(state.ui && state.ui.timabok_edits) delete state.ui.timabok_edits[key];
      save();
      sortRows(); paint();
      st.textContent = '✓ endursótt'; setTimeout(()=>{ st.textContent=''; }, 2500);
    }catch(e){
      if(!bg.isConnected) return;
      st.textContent = 'Villa: '+(e&&e.name==='AbortError'?'timeout':escapeHtml(String(e&&e.message||e)));
    }finally{ btn.textContent=old; btn.disabled=false; }
  };
  document.getElementById('tbk-save').onclick = ()=>{
    state.ui = state.ui||{}; state.ui.timabok_edits = state.ui.timabok_edits||{};
    state.ui.timabok_edits[key] = { rows: rows.map(r=>({...r})), yfirvinna:{ on:yf.on, thr:yf.thr }, saved_at: new Date().toISOString() };
    save(); st.textContent = '✓ vistað'; setTimeout(()=>{ st.textContent=''; }, 2500);
  };
  document.getElementById('tbk-print').onclick = ()=> printTimabok(name, month, rows, { on:yf.on, thr:yf.thr });
  document.getElementById('tbk-pdf').onclick = async ()=>{
    const btn = document.getElementById('tbk-pdf'); const old = btn.textContent; btn.textContent='⏳ Bý til PDF…'; btn.disabled=true;
    try{
      // Persist the current edits first so the PDF and the saved copy match.
      state.ui = state.ui||{}; state.ui.timabok_edits = state.ui.timabok_edits||{};
      state.ui.timabok_edits[key] = { rows: rows.map(r=>({...r})), yfirvinna:{ on:yf.on, thr:yf.thr }, saved_at: new Date().toISOString() }; save();
      const res = await buildAndSaveTimabokPdf(name, month, rows, undefined, { on:yf.on, thr:yf.thr });
      st.innerHTML = `<span class="pdf-vistad">✓ Tímabók vistuð <a class="pv-btn" href="${res.webViewLink}" target="_blank" rel="noopener">Opna</a><a class="pv-btn" href="${res.downloadUrl}" target="_blank" rel="noopener">Sækja</a></span>`;
    }catch(e){ alert('Gat ekki vistað PDF: '+(e.message||e)); }
    finally{ btn.textContent=old; btn.disabled=false; }
  };
}
