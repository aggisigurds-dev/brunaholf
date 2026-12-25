/* hub/renderEfniskostnadur.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderEfniskostnadur

/* ====================== EFNISKOSTNAÐUR (Redder material costs per worksite/month) ====================== */
async function renderEfniskostnadur(t){
  $view.innerHTML = `
    <div class="rg-wrap">
      <div class="rg-header">
        <div>
          <div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">REDDER · ENDURKRÖFNUN</div>
          <h1 class="rg-h1">Efniskostnaður <span class="rg-sub" id="ef-meta">Sækir…</span></h1>
          <div class="rg-sub" style="margin-top:4px">Redder reikningar — efni sem fer á reikning hjá verkkaupa</div>
        </div>
        <div class="rg-controls">
          <a class="rg-tool" id="ef-verdlisti-btn" href="#verdlisti" onclick="event.preventDefault();efOpnaFlipa('verdlisti')" title="Verðlisti — innkaup okkar, afsláttur, fullt verð og söluverð per vöru (eigin síða)">📋 Verðlisti →</a>
          <select id="ef-f-month" class="ef-filter"><option value="">Allir mánuðir</option></select>
          <select id="ef-f-ws" class="ef-filter"><option value="">Allir verkstaðir</option></select>
          <a class="rg-tool" href="https://mail.google.com/mail/u/0/?authuser=bokhald@brunaholf.is#search/from%3Aredder.is" target="_blank" rel="noopener">📧 Redder í Gmail</a>
          <a class="rg-tool" href="https://drive.google.com/drive/search?q=redder" target="_blank" rel="noopener">📁 Redder í Drive</a>
          <button class="rg-tool" id="ef-read-btn" title="Les Redder PDF-a úr Drive-möppunni og skráir nýja í gagnagrunn">🔍 Lesa Redder úr Drive</button>
        </div>
      </div>

      <div class="rg-kpis">
        <div class="rg-kpi" id="ef-kpi-listi" role="button" tabindex="0" title="Smelltu til að sjá hvern reikning: númer, dagsetningu og hvort hann er tengdur verkstað" style="cursor:pointer"><div class="rg-kpi-l">Reikningar í gagnagrunni</div><div class="rg-kpi-v" id="ef-k-count">—</div><div class="rg-kpi-x">Redder PDFs vistaðir · smella = listi</div></div>
        <div class="rg-kpi rg-kpi-hero"><div class="rg-kpi-l">Heildarefniskostnaður m. vsk</div><div class="rg-kpi-v" id="ef-k-total">—</div><div class="rg-kpi-x">til endurkrafninga</div></div>
        <div class="rg-kpi rg-kpi-warn" id="ef-kpi-otengt" role="button" tabindex="0" title="Smelltu til að sjá ótengdu reikningana og tengja þá" style="cursor:pointer"><div class="rg-kpi-l">Án verkstaðs</div><div class="rg-kpi-v" id="ef-k-noworksite">—</div><div class="rg-kpi-x">þarf að tengja · smella = listi</div></div>
        <div class="rg-kpi"><div class="rg-kpi-l">Verkstaðir með efnisinnkaup</div><div class="rg-kpi-v" id="ef-k-sites">—</div><div class="rg-kpi-x">unique worksites</div></div>
      </div>

      <div id="ef-table-host"></div>
      <div id="ef-kost-host"></div>
    </div>
    <datalist id="ef-ws-datalist"></datalist>
  `;

  const readBtn = document.getElementById('ef-read-btn');
  if (readBtn) readBtn.onclick = () => efReadRedder(t, readBtn);
  efKostnadarYfirlit();   // handskráðir kostnaðarreikningar (aðrir birgjar) úr Drög-stöð — 06.09.2026

  try {
    const [r, wsR] = await Promise.all([
      fetch('/api/redder-invoices'),
      fetch('/api/worksites?year=combined').catch(()=>null),
    ]);
    // 17.11.2026 (villur #21, Verkefnalisti f19c0503): notandinn gat farið af síðunni á meðan beðið var — þá eru hólfin
    // horfin og hver skrif hér á eftir (líka í catch) köstuðu „Cannot set properties of null" (unhandledrejection, 39×).
    if (!document.getElementById('ef-meta')) return;
    if(!r.ok) throw new Error('HTTP '+r.status);
    const { rows, summary } = await r.json();
    const fmt = n => Math.round(n||0).toLocaleString('is-IS');

    // Master worksite-name list (verkefnalisti a12d429a — manual linking picker),
    // union of the app-wide worksite grid and whatever's already used here so
    // renaming/relinking always offers at least the names already in use.
    let wsNames = [];
    try { const wsd = wsR && wsR.ok ? await wsR.json() : {worksites:[]}; wsNames = (wsd.worksites||[]).map(w=>w.project).filter(Boolean); } catch(_){}
    const invWsRaw = inv => inv.worksite_match || null;
    wsNames = [...new Set(wsNames.concat(rows.map(invWsRaw).filter(Boolean)))].sort((a,b)=>a.localeCompare(b,'is'));
    document.getElementById('ef-ws-datalist').innerHTML = wsNames.map(n=>`<option value="${escapeAttr(n)}">`).join('');

    // Normalised month/worksite per invoice (reused for filtering + grouping).
    const invMonth = inv => inv.dagsetning ? String(inv.dagsetning).slice(0,7) : '(óþekkt)';
    const invWs = inv => inv.worksite_match || '(ótengt)';

    // Populate filter dropdowns from the data (months newest-first, worksites alpha).
    const months = [...new Set(rows.map(invMonth))].sort().reverse();
    const sites  = [...new Set(rows.map(invWs))].sort((a,b)=>a.localeCompare(b,'is'));
    const $fMonth = document.getElementById('ef-f-month');
    const $fWs = document.getElementById('ef-f-ws');
    $fMonth.insertAdjacentHTML('beforeend', months.map(m=>`<option value="${escapeAttr(m)}">${escapeHtml(monthLabelStatic(m))}</option>`).join(''));
    $fWs.insertAdjacentHTML('beforeend', sites.map(s=>`<option value="${escapeAttr(s)}">${escapeHtml(s)}</option>`).join(''));

    // Manual worksite linking (verkefnalisti a12d429a): "🔗 Tengja" on an invoice
    // sets JUST that invoice's worksite_match (no aliasing — the raw text on
    // unlinked invoices is often just a contact tag, not a real site-name
    // variant, so learning an alias from it would misfile future invoices).
    // "✏️" on a GROUP header bulk-renames every invoice currently under that
    // worksite name AND teaches project_aliases, since that name already
    // passed through the parser as a real (if misspelled) site name.
    async function efSetInvoiceWorksite(invoiceNr, newName){
      const resp = await fetch('/api/redder-invoices', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ invoice_nr: invoiceNr, worksite_match: newName }),
      });
      if(!resp.ok) throw new Error('HTTP '+resp.status+': '+(await resp.text()).slice(0,150));
      const inv = rows.find(x=>x.invoice_nr===invoiceNr);
      if(inv) inv.worksite_match = newName;
    }
    async function efRenameGroup(oldName, newName){
      const resp = await fetch('/api/redder-invoices', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ action:'rename_worksite', from: oldName, to: newName, learn_alias: true }),
      });
      if(!resp.ok) throw new Error('HTTP '+resp.status+': '+(await resp.text()).slice(0,150));
      for(const inv of rows) if(inv.worksite_match === oldName) inv.worksite_match = newName;
    }
    // One inline "picker" open at a time — replaces the trigger's slot with a
    // datalist-backed text input + ✓/✕, restores the button on cancel/error.
    function efOpenPicker(slot, current, onSave){
      slot.innerHTML = `<span style="display:inline-flex;gap:4px;align-items:center" onclick="event.stopPropagation()">
        <input type="text" list="ef-ws-datalist" value="${escapeAttr(current||'')}" placeholder="Verkstaður…"
          style="font-size:11px;padding:3px 6px;width:170px;border:1px solid var(--border);border-radius:4px" class="ef-ws-input">
        <button type="button" class="rg-tool ef-ws-ok" style="padding:2px 8px;font-size:11px">✓</button>
        <button type="button" class="rg-tool ef-ws-x" style="padding:2px 8px;font-size:11px">✕</button>
      </span>`;
      const $inp = slot.querySelector('.ef-ws-input');
      $inp.focus(); $inp.select();
      const restore = (label) => { slot.innerHTML = `<button type="button" class="rg-tool ef-ws-trigger" style="padding:2px 8px;font-size:11px">${label}</button>`; };
      slot.querySelector('.ef-ws-x').onclick = (e) => { e.stopPropagation(); restore(slot.dataset.efLabel); };
      const commit = async () => {
        const val = $inp.value.trim();
        if(!val || val===current){ restore(slot.dataset.efLabel); return; }
        const $ok = slot.querySelector('.ef-ws-ok');
        $ok.disabled = true; $ok.textContent = '⏳';
        try{
          await onSave(val);
          if(!wsNames.includes(val)){ wsNames.push(val); wsNames.sort((a,b)=>a.localeCompare(b,'is')); document.getElementById('ef-ws-datalist').innerHTML = wsNames.map(n=>`<option value="${escapeAttr(n)}">`).join(''); }
          renderTable();
        }
        catch(e){ alert('Villa: '+(e.message||e)); restore(slot.dataset.efLabel); }
      };
      slot.querySelector('.ef-ws-ok').onclick = (e) => { e.stopPropagation(); commit(); };
      $inp.addEventListener('keydown', e => { if(e.key==='Enter') commit(); if(e.key==='Escape') restore(slot.dataset.efLabel); });
    }
    // Delegated (host element survives re-renders — only its innerHTML changes
    // on filter/save) so this binds once regardless of how many times renderTable() runs.
    document.getElementById('ef-table-host').addEventListener('click', (e) => {
      const trigger = e.target.closest('.ef-ws-trigger');
      if(!trigger) return;
      e.preventDefault(); e.stopPropagation();   // don't toggle the parent <details>
      const slot = trigger.closest('.ef-ws-slot');
      if(!slot) return;
      const old = slot.dataset.efOld || '';
      if(slot.dataset.efSlot === 'group'){
        efOpenPicker(slot, old, (newVal) => efRenameGroup(old, newVal));
      } else if(slot.dataset.efSlot === 'inv'){
        const nr = slot.dataset.efInvoice;
        efOpenPicker(slot, old, (newVal) => efSetInvoiceWorksite(nr, newVal));
      }
    });

    // 15.10.2026 (Agnar: „þarna í reikningar í gagnagrunni sýnt reikningana sem eru tengdir, hvenær þeir eru
    // dagsettir og reikningsnúmer og hvort þeir séu tengdir"): smellur á KPI-kortið opnar reikningalista —
    // númer · dagsetning · verkstaður (tengdur/ótengdur) · upphæð · uppruni · PDF — með 🔗 Tengja á ótengdum
    // (sami ef-ws-slot/efOpenPicker-vélbúnaður og hópatöflunni). „Án verkstaðs"-kortið opnar sama lista síaðan.
    let efListi = null;   // null | 'allir' | 'tengdir' | 'otengdir'
    const efListiHtml = (filtered) => {
      if(!efListi) return '';
      const sort = [...filtered].sort((a,b)=> String(b.dagsetning||'').localeCompare(String(a.dagsetning||'')) || String(b.invoice_nr||'').localeCompare(String(a.invoice_nr||'')));
      const nT = sort.filter(i=>i.worksite_match).length, nO = sort.length - nT;
      const syn = efListi==='tengdir' ? sort.filter(i=>i.worksite_match) : efListi==='otengdir' ? sort.filter(i=>!i.worksite_match) : sort;
      const chip = (v,l,n) => `<button type="button" class="rg-tool ef-listi-chip" data-listi="${v}" style="padding:3px 10px;font-size:11px${efListi===v?';background:var(--navy-dark);color:#fff;border-color:var(--navy-dark)':''}">${l} <span style="opacity:.7">${n}</span></button>`;
      const dags = d => d ? String(d).slice(8,10)+'.'+String(d).slice(5,7)+'.'+String(d).slice(0,4) : '—';
      const rowHtml = inv => {
        const ws = inv.worksite_match;
        const slot = `<span class="ef-ws-slot" data-ef-slot="inv" data-ef-invoice="${escapeAttr(inv.invoice_nr)}" data-ef-old="${escapeAttr(ws||'')}" data-ef-label="${ws?'✏️':'🔗 Tengja'}"><button type="button" class="rg-tool ef-ws-trigger" style="padding:2px 8px;font-size:11px">${ws?'✏️':'🔗 Tengja'}</button></span>`;
        const pdf = inv.drive_file_id ? `<a class="rg-tool" href="/api/skjal?id=${encodeURIComponent(inv.drive_file_id)}" target="_blank" rel="noopener" style="padding:2px 7px;font-size:11px" title="Opna PDF">📄</a>` : '';
        return `<tr style="border-top:1px solid var(--line)${ws?'':';background:#fffbeb'}">
          <td style="padding:5px 8px;font-family:var(--font-mono);font-size:12px">${escapeHtml(inv.invoice_nr||'')}</td>
          <td style="padding:5px 8px;white-space:nowrap">${dags(inv.dagsetning)}</td>
          <td style="padding:5px 8px">${ws ? '<span style="color:var(--ok,#16a34a);font-weight:600">✓</span> '+escapeHtml(ws) : '<span style="color:var(--warn);font-weight:600">⚠ ótengt</span>'+(inv.worksite_raw?` <span style="color:var(--muted);font-size:11px">„${escapeHtml(inv.worksite_raw)}"</span>`:'')}</td>
          <td style="padding:5px 8px;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums">${fmt(inv.m_vsk)} kr</td>
          <td style="padding:5px 8px;font-size:11px;color:var(--muted-2)">${escapeHtml(inv.source==='redder_mail'?'póstur':inv.source==='gdrive'?'Drive':(inv.source||''))}${(inv.redder_line_items&&inv.redder_line_items.length)?'':' · engar línur'}</td>
          <td style="padding:5px 8px;white-space:nowrap">${slot} ${pdf}</td></tr>`;
      };
      return `<div class="wc-card" style="margin-bottom:16px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <h3 style="margin:0">🧾 Reikningar í gagnagrunni <span style="font-weight:400;color:var(--muted);font-size:12px">· ${syn.length} sýndir</span></h3>
          <div style="display:flex;gap:6px;flex-wrap:wrap">${chip('allir','Allir',sort.length)}${chip('tengdir','✓ Tengdir',nT)}${chip('otengdir','⚠ Ótengdir',nO)}<button type="button" class="rg-tool ef-listi-chip" data-listi="" style="padding:3px 10px;font-size:11px">✕ Loka</button></div>
        </div>
        <div style="overflow-x:auto;margin-top:10px;max-height:520px;overflow-y:auto">
          <table style="width:100%;border-collapse:collapse;font-size:12.5px">
            <thead><tr style="color:var(--muted-2);font-size:10.5px;text-transform:uppercase;letter-spacing:1px;position:sticky;top:0;background:var(--card)">
              <th style="text-align:left;padding:4px 8px">Reikningur</th><th style="text-align:left;padding:4px 8px">Dags.</th><th style="text-align:left;padding:4px 8px">Verkstaður</th><th style="text-align:right;padding:4px 8px">M. vsk</th><th style="text-align:left;padding:4px 8px">Uppruni</th><th></th>
            </tr></thead>
            <tbody>${syn.map(rowHtml).join('') || '<tr><td colspan="6" style="padding:12px;color:var(--muted);font-style:italic">Enginn reikningur í þessari síu.</td></tr>'}</tbody>
          </table>
        </div>
      </div>`;
    };
    const efListiOpna = (mode) => { efListi = (efListi===mode) ? null : mode; renderTable(); if(efListi){ const h=document.getElementById('ef-table-host'); if(h) h.scrollIntoView({behavior:'smooth',block:'start'}); } };
    const $kL = document.getElementById('ef-kpi-listi'), $kO = document.getElementById('ef-kpi-otengt');
    if($kL) $kL.onclick = () => efListiOpna('allir');
    if($kO) $kO.onclick = () => efListiOpna('otengdir');
    document.getElementById('ef-table-host').addEventListener('click', (e) => {
      const c = e.target.closest('.ef-listi-chip'); if(!c) return;
      e.preventDefault(); e.stopPropagation();
      efListi = c.dataset.listi || null; renderTable();
    });

    const renderTable = () => {
    if(!document.getElementById('ef-meta')) return;   // 14.10.2026: flipinn farinn áður en gögnin komu (villuskrá #21, 34×)
    const fMonth = $fMonth.value, fWs = $fWs.value;
    const filtered = rows.filter(inv => (!fMonth || invMonth(inv)===fMonth) && (!fWs || invWs(inv)===fWs));

    // KPIs reflect the current filter selection.
    const total = filtered.reduce((a,inv)=>a+Number(inv.m_vsk||0),0);
    const filterOn = !!(fMonth || fWs);
    document.getElementById('ef-meta').textContent = filterOn ? `${filtered.length} af ${rows.length} reikningum` : `${rows.length} reikningar`;
    document.getElementById('ef-k-count').textContent = filtered.length;
    document.getElementById('ef-k-total').textContent = fmt(total);
    document.getElementById('ef-k-noworksite').textContent = filtered.filter(r => !r.worksite_match).length;
    document.getElementById('ef-k-sites').textContent = new Set(filtered.map(r => r.worksite_match).filter(Boolean)).size;

    // Group filtered invoices by worksite × month
    const groups = {};
    for (const inv of filtered) {
      const month = invMonth(inv);
      const ws = invWs(inv);
      const k = `${ws}|${month}`;
      if (!groups[k]) groups[k] = { worksite: ws, month, invoices: [], total_m_vsk: 0 };
      groups[k].invoices.push(inv);
      groups[k].total_m_vsk += Number(inv.m_vsk || 0);
    }
    const groupRows = Object.values(groups).sort((a,b) => b.month.localeCompare(a.month) || b.total_m_vsk - a.total_m_vsk);

    // Mánaðarrammar (15.10.2026): hver mánuður í sínum ramma með samtölu, fjölda reikninga og verkstaða,
    // og hve margir eru ótengdir; verkstaðalínurnar innan rammans, stærsta fyrst, ótengt gult.
    const efManudir = (gr, itemFn) => {
      const man = [];
      for (const g of gr) { let m = man.find(x => x.month === g.month); if (!m) { m = { month: g.month, groups: [], total: 0, n: 0, otengt: 0 }; man.push(m); } m.groups.push(g); m.total += g.total_m_vsk; m.n += g.invoices.length; if (g.worksite === '(ótengt)') m.otengt += g.invoices.length; }
      const opnirMan = new Set([...document.querySelectorAll('details.ef-man[open]')].map(x=>x.dataset.man));
      return man.map((m,i) => `
        <details class="ef-man" data-man="${escapeAttr(m.month)}"${i===0 || fMonth || fWs || opnirMan.has(m.month) ? ' open' : ''}>
          <summary class="ef-man-h">
            <div><span class="ef-man-t">${escapeHtml(monthLabelStatic(m.month))}</span><span class="ef-man-m">${m.n} ${m.n===1?'reikningur':'reikningar'} · ${m.groups.filter(g=>g.worksite!=='(ótengt)').length} verkstaðir${m.otengt ? ` · <span style="color:var(--warn);font-weight:600">${m.otengt} ótengd${m.otengt>1?'ir':'ur'}</span>` : ''}</span></div>
            <div class="ef-man-amt">${fmt(m.total)} kr<small>m. vsk</small></div>
          </summary>
          ${m.groups.map(itemFn).join('')}
        </details>`).join('');
    };

    const html = `
      <div class="rg-forecast" style="background:linear-gradient(135deg,var(--blue-bg) 0%,var(--blue-bg) 100%);border-color:var(--blue-bg)">
        <div class="rg-forecast-head">
          <div>
            <div class="rg-forecast-title" style="color:var(--blue-deep)">Efni per verkstaður & mánuður</div>
            <div class="rg-forecast-sub" style="color:var(--blue-deep)">Smelltu á línu til að sjá hvert efni og kostnað</div>
          </div>
        </div>
        <div class="rg-forecast-list" style="max-height:none;display:block">
          ${groupRows.length === 0
            ? '<div class="wc-empty">Engir Redder reikningar fyrir þessa síu.</div>'
            : efManudir(groupRows, g => `
              <details class="rg-fc-item${g.worksite==='(ótengt)'?' ef-otengt':''}">
                <summary>
                  <span class="rg-fc-tag" style="${g.worksite==='(ótengt)' ? 'background:#fef3c7;color:#92400e' : 'background:var(--blue-bg);color:var(--blue-deep)'}">${g.worksite==='(ótengt)' ? '⚠ ótengt' : '✓ tengt'}</span>
                  <span class="rg-fc-item-name">${escapeHtml(g.worksite)}</span>
                  ${g.worksite!=='(ótengt)' ? `<span class="ef-ws-slot" data-ef-slot="group" data-ef-old="${escapeAttr(g.worksite)}" data-ef-label="✏️" title="Endurnefna þennan verkstað alls staðar (t.d. sameina misstafaða tvítöku)"><button type="button" class="rg-tool ef-ws-trigger" style="padding:2px 6px;font-size:11px">✏️</button></span>` : ''}
                  <span class="rg-fc-item-cust">${g.invoices.length} ${g.invoices.length===1?'reikningur':'reikningar'}</span>
                  <span class="rg-fc-item-month"></span>
                  <span class="rg-fc-item-hrs"></span>
                  <span class="rg-fc-item-amt">${fmt(g.total_m_vsk)} kr</span>
                </summary>
                <div class="rg-fc-math">
                  ${g.invoices.map(inv => `
                    <div style="margin:8px 0;padding:10px;background:#fff;border-radius:6px;border:1px solid var(--border)">
                      <div style="display:flex;justify-content:space-between;align-items:center;font-weight:600;font-size:12px">
                        <span>Reikningur #${escapeHtml(inv.invoice_nr)} · ${inv.dagsetning || '—'} ${redderPdfHlekkur(inv)}
                          <span class="ef-ws-slot" data-ef-slot="inv" data-ef-invoice="${escapeAttr(inv.invoice_nr)}" data-ef-old="${escapeAttr(inv.worksite_match||'')}" data-ef-label="${inv.worksite_match?'↪ Breyta':'🔗 Tengja við verkstað'}" style="margin-left:8px;font-weight:400"><button type="button" class="rg-tool ef-ws-trigger" style="padding:2px 6px;font-size:11px" title="${inv.worksite_match?'Færa þennan reikning á annan verkstað':'Tengja við verkstað handvirkt'}">${inv.worksite_match?'↪ Breyta':'🔗 Tengja við verkstað'}</button></span>
                        </span>
                        <span>${fmt(inv.m_vsk)} kr m. vsk</span>
                      </div>
                      <div style="font-size:11px;color:var(--muted);margin-top:2px">${escapeHtml(inv.worksite_raw || '')} · seljandi: ${escapeHtml(inv.salesperson || '—')}</div>
                      ${(inv.redder_line_items||[]).length ? `
                        <table style="width:100%;margin-top:8px;font-size:11px;border-collapse:collapse">
                          <thead><tr style="color:var(--muted-2);font-weight:600">
                            <th style="text-align:left;padding:4px">Vörunr</th>
                            <th style="text-align:left;padding:4px">Heiti</th>
                            <th style="text-align:right;padding:4px">Magn</th>
                            <th style="text-align:right;padding:4px">Verð</th>
                            <th style="text-align:right;padding:4px">Afsl</th>
                            <th style="text-align:right;padding:4px">Samtals</th>
                          </tr></thead>
                          <tbody>
                            ${inv.redder_line_items.map(li => `
                              <tr>
                                <td style="padding:3px 4px;color:var(--muted-2)">${escapeHtml(li.item_code||'')}</td>
                                <td style="padding:3px 4px">${escapeHtml(li.item_name||'')}</td>
                                <td style="padding:3px 4px;text-align:right">${Number(li.magn||0)} ${escapeHtml(li.unit||'')}</td>
                                <td style="padding:3px 4px;text-align:right">${fmt(li.ein_verd)}</td>
                                <td style="padding:3px 4px;text-align:right">${li.afsl_pct||0}%</td>
                                <td style="padding:3px 4px;text-align:right;font-weight:600">${fmt(li.upphaed)}</td>
                              </tr>
                            `).join('')}
                          </tbody>
                        </table>
                      ` : '<div style="font-size:11px;color:var(--muted);font-style:italic;margin-top:4px">Engar línur skráðar enn — bara samtalan.</div>'}
                    </div>
                  `).join('')}
                </div>
              </details>
            `)}
        </div>
      </div>

      <div class="wc-card" style="margin-top:20px">
        <h3>📥 Bæta við Redder reikningum</h3>
        <ol style="font-size:13px;color:var(--text);padding-left:18px;line-height:1.7">
          <li>Redder-reikningar detta sjálfkrafa í Drive-möppuna <a href="https://drive.google.com/drive/folders/1GXs9fVXfl_nU2L8xBy_aDIKdiev8lgIt" target="_blank">Reikningar — Redder</a> (úr bókhald@brunaholf.is).</li>
          <li>Smelltu á <strong>🔍 Lesa Redder úr Drive</strong> hér að ofan — kerfið les hverja PDF (Reikningur nr. · Dagsetning · „Vegna … umb …" · upphæðir) og skráir nýja í gagnagrunn.</li>
          <li>Reikningar án verkstaðs birtast undir „Án verkstaðs" — hægt að tengja handvirkt síðar.</li>
        </ol>
        <div style="font-size:11px;color:var(--muted);margin-top:10px;font-style:italic">
          Sama tafla og luna-bridge/redder.js skrifar í (dedup á Reikningsnúmeri) — leiðirnar tvær rekast ekki á.
        </div>
      </div>
    `;
    document.getElementById('ef-table-host').innerHTML = efListiHtml(filtered) + html;
    }; // end renderTable

    $fMonth.addEventListener('change', renderTable);
    $fWs.addEventListener('change', renderTable);
    renderTable();
  } catch(e) {
    const efMeta = document.getElementById('ef-meta');   // horfið ef notandinn fór af síðunni — þá ekkert að segja
    if (efMeta) efMeta.textContent = 'Villa: '+(e.message||e);
  }
}
