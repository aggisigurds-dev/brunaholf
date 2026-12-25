/* hub/rgOpenEfniEditor.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ rgOpenEfniEditor
async function rgOpenEfniEditor(worksite, month){
  const fmt = n => Math.round(n||0).toLocaleString('is-IS');
  const wsNames = await bhWorksiteNames();
  openModal(`
    <div class="rg-calc-wrap">
      <div class="rg-calc-head">
        <div>
          <div class="rg-calc-title">📦 Efniskostnaður — ${escapeHtml(worksite)}</div>
          <div class="rg-calc-sub">${monthLabelStatic(month)} · Redder efni sem kemur á reikning verkkaupa</div>
        </div>
        <button type="button" class="rg-calc-close" id="efni-close">✕</button>
      </div>
      <div id="efni-body">Sækir…</div>
    </div>
  `);
  document.getElementById('efni-close').onclick = closeModal;

  let rows = [];
  try{
    const r = await fetch(`/api/redder-invoices?worksite=${encodeURIComponent(worksite)}&month=${encodeURIComponent(month)}`);
    if(!r.ok) throw new Error('HTTP '+r.status);
    rows = (await r.json()).rows || [];
  }catch(e){
    const body = document.getElementById('efni-body');
    if(body) body.innerHTML = `<div class="wc-empty">Villa: ${e.message||e}</div>`;
    return;
  }
  if(!document.getElementById('efni-body')) return;   // 16.12.2026 (villa #8): glugganum lokað meðan beðið var

  if(!rows.length){
    document.getElementById('efni-body').innerHTML = `<div class="wc-empty">Engir Redder reikningar fyrir ${escapeHtml(worksite)} í ${monthLabelStatic(month)}.</div>`;
    return;
  }

  let total = 0;
  const html = rows.map(inv => {
    const recharge = Number(inv.recharge_amount ?? inv.effective_m_vsk ?? inv.m_vsk) || 0;
    total += recharge;
    return `
      <div class="efni-card">
        <div class="efni-card-head">
          <div>
            <div class="efni-inv-nr"><label class="efni-pick"><input type="checkbox" class="efni-sel" data-inv="${inv.id}" title="Velja til að færa marga reikninga í einu"> #${escapeHtml(inv.invoice_nr)}</label> · ${inv.dagsetning || '—'}${inv.bundle_label?` · <span class="efni-bundle">⧉ ${escapeHtml(inv.bundle_label)}</span>`:''} ${redderPdfHlekkur(inv)}</div>
            <div class="efni-inv-raw">${escapeHtml(inv.worksite_raw || '')} · seljandi: ${escapeHtml(inv.salesperson || '—')}</div>
            <div class="efni-ws-row"><label>Verkstaður reikningsins</label><input list="efni-ws-list" class="efni-ws-inv" data-inv="${inv.id}" value="${escapeAttr(inv.worksite_match||'')}" placeholder="óparað — skrifaðu verkstað"><label class="efni-mo">Telst í mánuði<input type="month" class="efni-month-inv" data-inv="${inv.id}" value="${escapeAttr(inv.month_override || String(inv.dagsetning||'').slice(0,7))}" title="Efni keypt í lok mánaðar má telja með næsta mánuði — bókhaldsdagsetningin breytist ekki"></label><span class="efni-ws-st"></span></div>
          </div>
          <div class="efni-edit">
            <label>Endurkrafa (kr m. vsk)</label>
            <input type="number" data-efni-id="${inv.id}" data-efni-orig="${inv.m_vsk}" value="${recharge}" step="1">
          </div>
        </div>
        <div class="efni-inv-orig">Upphafleg Redder upphæð: ${fmt(inv.m_vsk)} kr m. vsk (${fmt(inv.an_vsk)} án vsk)</div>
        ${(inv.redder_line_items||[]).length ? `
          <table class="efni-lines">
            <thead><tr><th title="Haka við = línan fer EKKI á tengingu verkstaðarins (hvorki í endurkröfu né efnislista)">Ekki á teng.</th><th>Vörunr</th><th>Heiti</th><th title="Skildu autt til að línan fylgi verkstað reikningsins — eða settu annan verkstað til að skipta reikningnum">Á verkstað</th><th class="num">Magn</th><th class="num">Verð</th><th class="num">Afsl</th><th class="num">Samtals</th></tr></thead>
            <tbody>${inv.redder_line_items.map(li => `
              <tr class="${li.excluded?'efni-excl-row':''}">
                <td><input type="checkbox" class="efni-excl" data-line="${li.id}" data-inv="${inv.id}" ${li.excluded?'checked':''} title="Ekki á tengingunni"></td>
                <td>${escapeHtml(li.item_code||'')}</td>
                <td title="${escapeAttr(li.item_name||'')}">${escapeHtml(simplifyRedderName(li.item_name))}</td>
                <td><input list="efni-ws-list" class="efni-ws-line" data-line="${li.id}" data-inv="${inv.id}" value="${escapeAttr(li.worksite_override||'')}" placeholder="${escapeAttr(inv.worksite_match||'—')}" title="Autt = fylgir verkstað reikningsins"></td>
                <td class="num">${Number(li.magn||0)} ${escapeHtml(li.unit||'')}</td>
                <td class="num">${fmt(li.ein_verd)}</td>
                <td class="num">${li.afsl_pct||0}%</td>
                <td class="num">${fmt(li.upphaed)}</td>
              </tr>`).join('')}
            </tbody>
          </table>` : ''}
      </div>`;
  }).join('');

  document.getElementById('efni-body').innerHTML = `
    <datalist id="efni-ws-list">${wsNames.map(n=>`<option value="${escapeAttr(n)}">`).join('')}</datalist>
    <div class="efni-totals"><span>Samtals endurkrafa fyrir ${monthLabelStatic(month)}</span><strong id="efni-total">${fmt(total)} kr</strong></div>
    <div class="efni-bulk-bar" id="efni-bulk-bar" hidden><b id="efni-bulk-n">0 valdir</b><label>Á verkstað<input list="efni-ws-list" id="efni-bulk-ws" placeholder="verkstaður"></label><label>Í mánuð<input type="month" id="efni-bulk-month"></label><label>Samstæða<input id="efni-bulk-bundle" placeholder="t.d. Stórhöfði ágúst"></label><button type="button" class="rg-tool" id="efni-bulk-go">Beita á valda</button><span id="efni-bulk-st"></span></div>
    ${html}
    <div class="rg-calc-actions" style="margin-top:14px">
      <button type="button" class="rg-tool" id="efni-save">💾 Vista allar breytingar</button>
      <span id="efni-save-status" class="wc-save-status"></span>
    </div>
    <div class="rg-calc-hint">Breyting á "Endurkrafa" hefur áhrif á samtals efniskostnað í Reikningagerð. Upphafleg Redder upphæð er fast og breytist ekki — endurkrafan er bara það sem þú ætlar að rukka verkkaupa.</div>
  `;

  // Verkstaður reikningsins og einstakra lína (Agnar 03.09.2026: opna fyrir handvirka
  // leiðréttingu). Vistast STRAX; tóm lína fylgir verkstað reikningsins.
  const efniSave = async (body, el, okTxt) => {
    const st = el.parentElement.querySelector('.efni-ws-st') || document.getElementById('efni-save-status');
    el.disabled = true; if(st) st.textContent = '⏳';
    try{
      const r = await fetch('/api/redder-invoices', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
      const j = await r.json().catch(()=>({}));
      if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
      if(st){ st.textContent = okTxt; st.className = (st.className||'').replace(/ efni-ws-err/g,'') + ' efni-ws-ok'; }
      return true;
    }catch(e){ if(st){ st.textContent = '✗ ' + (e.message||e); st.className = (st.className||'') + ' efni-ws-err'; } return false; }
    finally{ el.disabled = false; }
  };
  document.querySelectorAll('input.efni-ws-inv').forEach(inp => {
    inp.onchange = async () => {
      const ws = inp.value.trim();
      const ok = await efniSave({ action:'set_worksite', invoice_id: Number(inp.dataset.inv), worksite: ws }, inp, ws ? '✓ vistað' : '✓ óparað');
      if(ok){ const inv = rows.find(r=>String(r.id)===inp.dataset.inv); if(inv) inv.worksite_match = ws || null;
        document.querySelectorAll('input.efni-ws-line[data-inv="'+inp.dataset.inv+'"]').forEach(x=>{ x.placeholder = ws || '—'; });
        if(ws && ws !== worksite){ const st = inp.parentElement.querySelector('.efni-ws-st'); if(st) st.textContent = '✓ færður á ' + ws + ' — hverfur héðan við næstu opnun'; } }
    };
  });
  document.querySelectorAll('input.efni-ws-line').forEach(inp => {
    inp.onchange = async () => {
      const ws = inp.value.trim();
      const ok = await efniSave({ action:'set_line_worksite', line_id: Number(inp.dataset.line), worksite: ws }, inp, ws ? '✓' : '✓ fylgir reikningi');
      if(ok){ const inv = rows.find(r=>String(r.id)===inp.dataset.inv); const li = ((inv&&inv.redder_line_items)||[]).find(l=>String(l.id)===inp.dataset.line); if(li) li.worksite_override = ws || null;
        inp.classList.toggle('efni-ws-moved', !!ws);
        const $s = document.getElementById('efni-save-status'); if($s){ $s.textContent = ws ? ('✓ lína færð á ' + ws) : '✓ lína fylgir reikningnum aftur'; $s.className = 'wc-save-status wc-save-ok'; } }
    };
  });
  // Mánuður per reikning + fjöldaaðgerðir: sameina marga reikninga á einn verkstað/mánuð
  // eða merkja þá sem samstæðu. Upprunalegu reikningarnir standa óbreyttir.
  document.querySelectorAll('input.efni-month-inv').forEach(inp => {
    inp.onchange = () => efniSave({ action:'set_month', invoice_id: Number(inp.dataset.inv), month: inp.value.trim() }, inp, inp.value ? '✓ mánuður' : '✓ eigin dags.');
  });
  const bulkBar = document.getElementById('efni-bulk-bar');
  const bulkSel = () => [...document.querySelectorAll('input.efni-sel:checked')].map(c => Number(c.dataset.inv));
  const bulkSync = () => { const n = bulkSel().length; if(bulkBar){ bulkBar.hidden = n === 0; const b = document.getElementById('efni-bulk-n'); if(b) b.textContent = n + (n===1?' valinn':' valdir'); } };
  document.querySelectorAll('input.efni-sel').forEach(c => c.onchange = bulkSync);
  const bulkGo = document.getElementById('efni-bulk-go');
  if(bulkGo) bulkGo.onclick = async () => {
    const ids = bulkSel(); if(!ids.length) return;
    const ws = (document.getElementById('efni-bulk-ws').value||'').trim();
    const mo = (document.getElementById('efni-bulk-month').value||'').trim();
    const bu = (document.getElementById('efni-bulk-bundle').value||'').trim();
    const st = document.getElementById('efni-bulk-st');
    if(!ws && !mo && !bu){ if(st) st.textContent = 'Fylltu út verkstað, mánuð eða samstæðu'; return; }
    bulkGo.disabled = true; if(st) st.textContent = '⏳ vista…';
    const jobs = [];
    if(ws) jobs.push({ action:'bulk_worksite', invoice_ids: ids, worksite: ws });
    if(mo) jobs.push({ action:'set_month', invoice_ids: ids, month: mo });
    if(bu) jobs.push({ action:'set_bundle', invoice_ids: ids, bundle: bu });
    try{
      for(const b of jobs){
        const r = await fetch('/api/redder-invoices', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(b) });
        const j = await r.json().catch(()=>({})); if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
      }
      if(st) st.textContent = '✓ ' + ids.length + ' reikningar uppfærðir — opna aftur til að sjá nýju skiptinguna';
    }catch(e){ if(st) st.textContent = '✗ ' + (e.message||e); }
    finally{ bulkGo.disabled = false; }
  };
  // live update total as user edits
  document.querySelectorAll('[data-efni-id]').forEach(el => {
    el.oninput = () => {
      let t = 0;
      document.querySelectorAll('[data-efni-id]').forEach(x => t += Number(x.value)||0);
      document.getElementById('efni-total').textContent = fmt(t) + ' kr';
    };
  });
  // Haka við línu = EKKI á tengingunni (Agnar 03.09.2026). Vistast strax; línan strikast
  // út; sé Endurkrafa sjálfgefin (engin handslegin tala) lækkar hún um línuna m. vsk.
  // Miðlarinn tekur línuna líka úr samantektinni (Kröfuyfirlit, Reikningagrid) og Gerð
  // reikninga sleppir henni í efnislista-útfyllingu.
  if(!document.getElementById('efni-excl-css')){ const st=document.createElement('style'); st.id='efni-excl-css'; st.textContent='.efni-ws-row{display:flex;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap} .efni-pick{display:inline-flex;align-items:center;gap:5px;cursor:pointer} .efni-pick input{width:15px;height:15px;accent-color:#8f6a1c} .efni-bundle{display:inline-block;padding:1px 7px;border-radius:3px;background:var(--warn-bg,#fbf3d9);border:1px solid #d9b25a;color:#8a6a1c;font-size:11px} .efni-mo{display:inline-flex;align-items:center;gap:6px;font-family:var(--font-mono,ui-monospace,monospace);font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)} .efni-mo input{height:30px;padding:0 8px;border:1px solid var(--edge);border-radius:4px;background:var(--input-bg,#f6f3ec);font:inherit;font-size:12.5px;letter-spacing:0;text-transform:none} .efni-bulk-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0;padding:10px 12px;border:1px solid #d9b25a;border-radius:6px;background:var(--warn-bg,#fbf3d9)} .efni-bulk-bar label{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#3e2c06} .efni-bulk-bar input{height:30px;padding:0 8px;border:1px solid var(--edge);border-radius:4px;background:#fff;font:inherit;font-size:12.5px;min-width:140px} .efni-bulk-bar #efni-bulk-st{font-size:11.5px;color:#3e2c06} .efni-ws-row label{font-family:var(--font-mono,ui-monospace,monospace);font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)} .efni-ws-row input{height:32px;padding:0 9px;border:1px solid var(--edge);border-radius:4px;background:var(--input-bg,#f6f3ec);font:inherit;font-size:13px;min-width:200px} .efni-ws-st{font-size:11.5px;color:var(--muted)} .efni-ws-st.efni-ws-ok{color:var(--green)} .efni-ws-st.efni-ws-err{color:var(--red)} input.efni-ws-line{width:130px;height:26px;padding:0 6px;border:1px dashed var(--edge);border-radius:4px;background:transparent;font:inherit;font-size:11.5px} input.efni-ws-line.efni-ws-moved{border-style:solid;border-color:#5a4410;background:var(--warn-bg,#fbf3d9);font-weight:600} .efni-excl-row td{opacity:.5;text-decoration:line-through} .efni-excl-row td:first-child{opacity:1;text-decoration:none} .efni-lines input.efni-excl{width:16px;height:16px;cursor:pointer}'; document.head.appendChild(st); }
  document.querySelectorAll('input.efni-excl').forEach(cb => {
    cb.onchange = async () => {
      const inv = rows.find(r => String(r.id) === cb.dataset.inv);
      const li = ((inv && inv.redder_line_items) || []).find(l => String(l.id) === cb.dataset.line);
      const tr = cb.closest('tr'); const want = cb.checked; cb.disabled = true;
      const $s = document.getElementById('efni-save-status');
      try{
        const r = await fetch('/api/redder-invoices', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ action:'exclude_line', line_id: Number(cb.dataset.line), excluded: want }) });
        const j = await r.json().catch(()=>({})); if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
        if(li) li.excluded = want; if(tr) tr.classList.toggle('efni-excl-row', want);
        if(inv && inv.recharge_amount == null){
          const an = Number(inv.an_vsk)||0, mv = Number(inv.m_vsk)||0, factor = an!==0 ? mv/an : 1.24;
          const exAn = (inv.redder_line_items||[]).filter(l=>l.excluded).reduce((a,l)=>a+(Number(l.upphaed)||0),0);
          // 18.11.2026: kreditreikningur (skilað efni) heldur mínustölunni — sama regla og virkUpphaed í redder-invoices.js
          const net = Math.round(mv - exAn*factor); const eff = mv < 0 ? Math.min(0, net) : Math.max(0, net); inv.effective_m_vsk = eff;
          const inp = document.querySelector('[data-efni-id="'+inv.id+'"]');
          if(inp){ inp.value = eff; inp.dataset.efniOrig = String(eff); inp.dispatchEvent(new Event('input')); }
        }
        if($s){ $s.textContent = want ? '✓ lína tekin af tengingunni' : '✓ lína aftur á tengingunni'; $s.className = 'wc-save-status wc-save-ok'; }
      }catch(e){
        cb.checked = !want;
        if($s){ $s.textContent = '✗ vistaðist ekki: ' + (e.message||e); $s.className = 'wc-save-status wc-save-err'; }
      }
      cb.disabled = false;
    };
  });

  document.getElementById('efni-save').onclick = async () => {
    const $s = document.getElementById('efni-save-status');
    $s.textContent = '… vistar';
    const inputs = document.querySelectorAll('[data-efni-id]');
    let ok = 0, fail = 0;
    for (const el of inputs) {
      const orig = Number(el.dataset.efniOrig);
      const val = Number(el.value)||0;
      // Only save if changed
      if (Math.abs(val - orig) < 0.5 && el.value === String(orig)) continue;
      try {
        const inv = rows.find(r => String(r.id) === el.dataset.efniId);
        const r = await fetch('/api/redder-invoices', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ ...inv, recharge_amount: val, line_items: undefined }),
        });
        if (r.ok) ok++; else fail++;
      } catch(e) { fail++; }
    }
    $s.textContent = fail ? `✗ ${ok} vistuð, ${fail} mistakast` : ok ? `✓ ${ok} vistuð` : '— engin breyting';
    $s.className = 'wc-save-status ' + (fail ? 'wc-save-err' : 'wc-save-ok');
  };
}
