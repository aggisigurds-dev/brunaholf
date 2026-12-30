/* hub/rgOpenWorkcenter.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ rgOpenWorkcenter

/* ====================== WORKCENTER (per-worksite hub modal) ====================== */
// Opens when you click a worksite name in the Reikningagerð grid.
// Shows + edits: pricing_guide rules, customer_info notes, hours by month,
// invoice history, recent emails.
async function rgOpenWorkcenter(project, allSites, months){
  const w = allSites.find(s => s.project === project);
  if(!w){ alert('Engin gögn fyrir verkstað: '+project); return; }
  const customer = (w.mapped_customers||[])[0] || '';
  const drive = w.status?.drive_folder_url || '';
  const fmt = n => n ? Math.round(n).toLocaleString('is-IS') : '';

  // Open shell modal with a loading state, then fetch pricing + customer info in parallel
  openModal(`
    <div class="wc-wrap">
      <div class="wc-head">
        <div>
          <div class="wc-title">${escapeHtml(project)}</div>
          <div class="wc-sub">${escapeHtml(customer || '—')}${drive ? ` · <a href="${escapeHtml(drive)}" target="_blank" rel="noopener">📁 Drive mappa</a>` : ''}</div>
        </div>
        <button type="button" class="rg-calc-close" id="wc-close">✕</button>
      </div>
      <div class="wc-body" id="wc-body">Sækir…</div>
    </div>
  `);
  document.getElementById('wc-close').onclick = closeModal;
  const $body = document.getElementById('wc-body');

  let pricing = {}, custInfo = {}, taxti = BhTaxtar.fyrir(null, []);
  try {
    const [pr, cr, dr] = await Promise.all([
      fetch(`/api/pricing-guide?worksite=${encodeURIComponent(project)}`).then(r => r.ok ? r.json() : ({})),
      customer ? fetch(`/api/customer-info?name=${encodeURIComponent(customer)}`).then(r => r.ok ? r.json() : ({})) : Promise.resolve({}),
      fetch(`/api/invoice-drafts?worksite=${encodeURIComponent(project)}`).then(r => r.ok ? r.json() : ({})).catch(() => ({})),
    ]);
    pricing = pr || {};
    taxti = BhTaxtar.fyrir(pricing, dr.rows, Object.keys(w.monthly || {}).filter(m => w.monthly[m] > 0));   // Verðskrá → síðustu drög → sjálfgefið
    custInfo = cr || {};
  } catch(e){ /* ignore — show empty editable form */ }

  // Hours per month from worksites data
  const hoursRows = months.map(ym => ({ ym, h: (w.monthly||{})[ym] || 0 })).filter(r => r.h > 0);
  const invoices = (w.invoices||[]).slice().sort((a,b) => (b.gjalddagi||'').localeCompare(a.gjalddagi||''));

  $body.innerHTML = `
    <div class="wc-grid">
      <section class="wc-card">
        <h3>💰 Reikningsreglur (pricing_guide)</h3>
        <div class="wc-row">
          <label>Source<select id="wc-src">
            <option value="timavera" ${(pricing.source||'timavera')==='timavera'?'selected':''}>timavera</option>
            <option value="ajour" ${pricing.source==='ajour'?'selected':''}>ajour</option>
            <option value="fixed" ${pricing.source==='fixed'?'selected':''}>fixed</option>
          </select></label>
        </div>
        <div class="wc-row">
          <label>Dagvinna kr/klst<input type="number" id="wc-dv" value="${pricing.dagvinna_rate ?? taxti.dv}" step="50"></label>
          <label>Yfirvinna kr/klst<input type="number" id="wc-ev" value="${pricing.eftirvinna_rate ?? taxti.ev}" step="50"></label>
        </div>
        <div class="wc-row">
          <label>Akstur km kr<input type="number" id="wc-km" value="${pricing.akstur_km_rate ?? 186}" step="10"></label>
          <label>Akstur ferð kr<input type="number" id="wc-fr" value="${pricing.akstur_ferd_rate ?? 4000}" step="100"></label>
        </div>
        <div class="wc-row">
          <label>Smáhlutagjald / dv klst<input type="number" id="wc-sma" value="${pricing.smahlutagjald_per_h ?? 137}" step="10"></label>
          <label>VSK %<input type="number" id="wc-vsk" value="${pricing.vsk_pct ?? 24}" step="1"></label>
        </div>
        <div class="wc-row">
          <label>Fixed amount (override)<input type="number" id="wc-fix" value="${pricing.fixed_amount ?? ''}" step="1000" placeholder="—"></label>
          <label>Retention %<input type="number" id="wc-ret" value="${pricing.retention_pct ?? 0}" step="1"></label>
        </div>
        <div class="wc-row">
          <label>Greiðslufrestur (dagar)<input type="number" id="wc-pt" value="${pricing.payment_terms_days ?? ''}" step="1" placeholder="—"></label>
          <label><input type="checkbox" id="wc-stadf" ${pricing.stadfesting_default?'checked':''}> Staðfesting brunaþéttinga sjálfvirkt</label>
        </div>
        <div class="wc-row">
          <label title="Sjálfvirk drög úr Tímaveru skipta tímum eftir tímabók: yfir 8 klst á dag á mann og helgar fara á yfirvinnutaxta. Án haks fer allt í dagvinnu."><input type="checkbox" id="wc-yfirv" ${pricing.yfirvinna_samningur?'checked':''}> Yfirvinna samkvæmt samningi</label>
        </div>
        <div class="wc-row wc-row-full">
          <label>Athugasemd<textarea id="wc-notes" rows="2" placeholder="—">${escapeHtml(pricing.notes || '')}</textarea></label>
        </div>
        <button type="button" class="rg-tool" id="wc-save-pricing">💾 Vista verðreglur</button>
        <span id="wc-save-pricing-status" class="wc-save-status"></span>
      </section>

      <section class="wc-card">
        <h3>👤 Viðskiptavinaupplýsingar (customer_info)</h3>
        ${customer ? `
          <div class="wc-row">
            <label>Greiðslumáti<select id="wc-pm">
              <option value="payday"      ${custInfo.payment_method==='payday'?'selected':''}>Payday</option>
              <option value="bank-direct" ${custInfo.payment_method==='bank-direct'?'selected':''}>Bank-direct</option>
              <option value="mix"         ${custInfo.payment_method==='mix'?'selected':''}>Mix</option>
              <option value="unknown"     ${(!custInfo.payment_method||custInfo.payment_method==='unknown')?'selected':''}>Óvíst</option>
            </select></label>
            <label>Retention %<input type="number" id="wc-ci-ret" value="${custInfo.retention_pct ?? 0}" step="1"></label>
          </div>
          <div class="wc-row">
            <label>Tölvupóstur<input type="email" id="wc-email" value="${escapeAttr(custInfo.contact_email || '')}" placeholder="—"></label>
            <label>Sími<input type="text" id="wc-phone" value="${escapeAttr(custInfo.contact_phone || '')}" placeholder="—"></label>
          </div>
          <div class="wc-row">
            <label>Greiðsluskilmálar<input type="text" id="wc-pt2" value="${escapeAttr(custInfo.payment_terms || '')}" placeholder="t.d. 30 days net"></label>
          </div>
          <div class="wc-row wc-row-full">
            <label>Almenn nóta<textarea id="wc-gnote" rows="2" placeholder="—">${escapeHtml(custInfo.general_notes || '')}</textarea></label>
          </div>
          <button type="button" class="rg-tool" id="wc-save-customer">💾 Vista viðskiptavin</button>
          <span id="wc-save-customer-status" class="wc-save-status"></span>
        ` : `<div class="wc-empty">Enginn viðskiptavinur tengdur — bættu við í customer_worksite_map.</div>`}
      </section>

      <section class="wc-card">
        <h3>⏱ Tímavera klst per mánuð</h3>
        <table class="wc-mini-table">
          ${hoursRows.length ? hoursRows.map(r => `<tr><td>${monthLabelStatic(r.ym)}</td><td class="num">${r.h.toFixed(1)} klst</td></tr>`).join('') : '<tr><td colspan="2" class="wc-empty">Engar klst á tímabilinu.</td></tr>'}
        </table>
      </section>

      <section class="wc-card">
        <h3>💳 Reikningar (${invoices.length})</h3>
        <table class="wc-mini-table">
          ${invoices.length ? `
            <thead><tr>
              <th>Gjalddagi</th><th>#</th>
              <th class="num">án vsk</th>
              <th class="num">m. vsk</th>
              <th>Staða</th>
              <th>Payday</th>
            </tr></thead>
            <tbody>
              ${invoices.slice(0, 15).map(i => {
                const amt = Number(i.amount) || 0;
                const guess_an  = Math.round(amt / 1.24);
                const guess_mvsk = Math.round(amt * 1.24);
                const looksMvsk = (amt % 1000) !== 0 && amt > 100000;
                const anVsk  = looksMvsk ? guess_an : amt;
                const mVsk   = looksMvsk ? amt      : guess_mvsk;
                const pdId   = i.payday_invoice_id;
                const pdLink = pdId
                  ? `<a href="https://app.payday.is/is/invoice/${pdId}/" target="_blank" rel="noopener" class="wc-pd-link" title="Opna í Payday">🔗 ${pdId}</a>`
                  : `<button type="button" class="wc-pd-link wc-pd-link-empty" data-pd-link="${i.id}" title="Tengja við Payday URL">+ tengja</button>`;
                return `
                  <tr>
                    <td>${i.gjalddagi || '—'}</td>
                    <td>#${escapeHtml(String(i.tilvisun||'').replace(/\.0$/,''))}</td>
                    <td class="num an-vsk">${fmt(anVsk)}</td>
                    <td class="num">${fmt(mVsk)}</td>
                    <td>${escapeHtml(i.status || '')}</td>
                    <td>${pdLink}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          ` : '<tr><td colspan="6" class="wc-empty">Engir reikningar tengdir.</td></tr>'}
        </table>
        <div style="font-size:10.5px;color:var(--muted-2);margin-top:8px;font-style:italic">án vsk / m. vsk samkvæmt 24% reglu. Smelltu "+ tengja" til að líma inn Payday URL — næst opnast reikningurinn beint úr töflunni.</div>
      </section>

      <section class="wc-card wc-card-full">
        <h3>🗒 Næstu skref / Athugasemdir</h3>
        <textarea id="wc-todo-notes" rows="4" class="wc-todo-textarea" placeholder="Hvað þarf að gera næst? T.d. 'Senda Mars reikning, fá staðfestingu á aksturskostnaði, kalla á Ívar v/staðfestingar...'">${escapeHtml(w.status?.notes || '')}</textarea>
        <button type="button" class="rg-tool" id="wc-save-todo">💾 Vista athugasemd</button>
        <span id="wc-save-todo-status" class="wc-save-status"></span>
      </section>
    </div>
  `;

  // Save handlers
  const savePricing = async () => {
    const $s = document.getElementById('wc-save-pricing-status');
    $s.textContent = '… vistar';
    const body = {
      worksite_name: project,
      customer_name: customer || null,
      source: document.getElementById('wc-src').value,
      dagvinna_rate: Number(document.getElementById('wc-dv').value) || null,
      eftirvinna_rate: Number(document.getElementById('wc-ev').value) || null,
      akstur_km_rate: Number(document.getElementById('wc-km').value) || null,
      akstur_ferd_rate: Number(document.getElementById('wc-fr').value) || null,
      smahlutagjald_per_h: document.getElementById('wc-sma').value === '' ? null : Number(document.getElementById('wc-sma').value), // keep an explicit 0 (= ekkert smáhlutagjald)
      vsk_pct: Number(document.getElementById('wc-vsk').value) || null,
      fixed_amount: document.getElementById('wc-fix').value ? Number(document.getElementById('wc-fix').value) : null,
      retention_pct: Number(document.getElementById('wc-ret').value) || 0,
      payment_terms_days: document.getElementById('wc-pt').value ? Number(document.getElementById('wc-pt').value) : null,
      stadfesting_default: document.getElementById('wc-stadf').checked,
      yfirvinna_samningur: document.getElementById('wc-yfirv').checked,   // 15.11.2026 — sjálfvirk drög (drog-timar) skipta tímum
      notes: document.getElementById('wc-notes').value || null,
      updated_by: 'workcenter',
    };
    try {
      const r = await fetch('/api/pricing-guide', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
      $s.textContent = r.ok ? '✓ Vistað' : '✗ Villa: '+r.status;
      $s.className = 'wc-save-status ' + (r.ok ? 'wc-save-ok' : 'wc-save-err');
    } catch(e){ $s.textContent = '✗ '+(e.message||e); $s.className='wc-save-status wc-save-err'; }
  };
  const saveCustomer = async () => {
    const $s = document.getElementById('wc-save-customer-status');
    $s.textContent = '… vistar';
    const body = {
      customer_name: customer,
      payment_method: document.getElementById('wc-pm').value,
      retention_pct: Number(document.getElementById('wc-ci-ret').value) || 0,
      contact_email: document.getElementById('wc-email').value || null,
      contact_phone: document.getElementById('wc-phone').value || null,
      payment_terms: document.getElementById('wc-pt2').value || null,
      general_notes: document.getElementById('wc-gnote').value || null,
    };
    try {
      const r = await fetch('/api/customer-info', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
      $s.textContent = r.ok ? '✓ Vistað' : '✗ Villa: '+r.status;
      $s.className = 'wc-save-status ' + (r.ok ? 'wc-save-ok' : 'wc-save-err');
    } catch(e){ $s.textContent = '✗ '+(e.message||e); $s.className='wc-save-status wc-save-err'; }
  };
  const saveTodo = async () => {
    const $s = document.getElementById('wc-save-todo-status');
    $s.textContent = '… vistar';
    const body = {
      project_name: project,
      year: new Date().getFullYear(),
      notes: document.getElementById('wc-todo-notes').value || null,
      updated_by: 'workcenter',
    };
    try {
      const r = await fetch('/api/worksites', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
      $s.textContent = r.ok ? '✓ Vistað' : '✗ Villa: '+r.status;
      $s.className = 'wc-save-status ' + (r.ok ? 'wc-save-ok' : 'wc-save-err');
    } catch(e){ $s.textContent = '✗ '+(e.message||e); $s.className='wc-save-status wc-save-err'; }
  };
  const $sp = document.getElementById('wc-save-pricing');
  if($sp) $sp.onclick = savePricing;
  const $sc = document.getElementById('wc-save-customer');
  if($sc) $sc.onclick = saveCustomer;
  const $st = document.getElementById('wc-save-todo');
  if($st) $st.onclick = saveTodo;

  // "+ tengja" Payday link button — prompts for URL and saves payday_invoice_id
  document.querySelectorAll('[data-pd-link]').forEach(b => {
    b.onclick = async () => {
      const invoiceId = b.dataset.pdLink;
      const url = prompt('Líma inn Payday URL fyrir þennan reikning\n(t.d. https://app.payday.is/is/invoice/4559218/):');
      if(!url) return;
      const m = url.match(/\/invoice\/(\d+)/);
      if(!m){ alert('Gat ekki fundið Payday reikningsnúmer í URL.\nFormat: https://app.payday.is/is/invoice/NNNNNN/'); return; }
      const paydayId = Number(m[1]);
      try{
        const r = await fetch('/api/invoice-edit', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ id: Number(invoiceId), payday_invoice_id: paydayId }),
        });
        if(!r.ok) throw new Error('HTTP '+r.status);
        // Replace button with link
        const a = document.createElement('a');
        a.href = `https://app.payday.is/is/invoice/${paydayId}/`;
        a.target = '_blank'; a.rel = 'noopener';
        a.className = 'wc-pd-link';
        a.textContent = `🔗 ${paydayId}`;
        b.parentNode.replaceChild(a, b);
      }catch(e){
        alert('Villa við að vista: '+(e.message||e));
      }
    };
  });
}
