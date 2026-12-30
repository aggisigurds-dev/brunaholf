/* hub/renderWorksites.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderWorksites

function renderWorksites(t){
  $view.innerHTML = `
    <div class="ws-wrap">
      <div class="ws-header">
        <div>
          <h1 class="ws-h1">Verkstaðir <span class="ws-h1-year" id="ws-yr-label">—</span></h1>
          <div class="ws-sub" id="ws-meta">Sækir…</div>
        </div>
        <div class="ws-controls">
          <span id="ws-google-status" class="ws-google-pill">Google: tengist…</span>
          <select id="ws-year" class="tv-select"></select>
          <button id="ws-refresh" class="tv-btn" type="button">
            <span class="tv-refresh-icon">↻</span> Sækja
          </button>
        </div>
      </div>

      <div class="tv-kpis ws-kpis">
        <div class="tv-kpi"><div class="tv-kpi-l">Verkstaðir</div><div class="tv-kpi-v" id="ws-kpi-count">—</div><div class="tv-kpi-x">í ár</div></div>
        <div class="tv-kpi"><div class="tv-kpi-l">Heildartímar</div><div class="tv-kpi-v" id="ws-kpi-hours">—</div><div class="tv-kpi-x">klst · <span id="ws-kpi-ajour">—</span> skráningar</div></div>
        <div class="tv-kpi ws-kpi-warn"><div class="tv-kpi-l">Án reiknings</div><div class="tv-kpi-v" id="ws-kpi-no-inv">—</div><div class="tv-kpi-x">verkstaðir með tíma síðustu 12 mánuði og engan reikning</div></div>
        <div class="tv-kpi ws-kpi-good"><div class="tv-kpi-l">Reikningur sendur</div><div class="tv-kpi-v" id="ws-kpi-inv-total">—</div><div class="tv-kpi-x" id="ws-kpi-unpaid-x">— ógr.</div></div>
      </div>

      <div class="tv-card ws-actions-card" id="ws-actions-card" hidden>
        <div class="tv-card-head">
          <div class="tv-card-title">Næstu skref til að græna</div>
          <div class="tv-card-sub">Sjálfvirkt forgangsraðað eftir áhrifum (klst og kr)</div>
        </div>
        <div class="ws-actions-grid">
          <div>
            <div class="ws-actions-h">⚠ Vinna en enginn reikningur — útgefa</div>
            <div class="ws-actions-col" id="ws-actions-bill"></div>
            <div class="ws-actions-col" id="ws-actions-drog" style="margin-top:8px"></div>
          </div>
          <div>
            <div class="ws-actions-h">💰 Reikningur útgefinn en ógreitt — innheimta</div>
            <div class="ws-actions-col" id="ws-actions-collect"></div>
          </div>
        </div>
      </div>

      <div class="tv-card">
        <div class="ws-filter-bar">
          <input type="search" id="ws-q" placeholder="Leita í verkstöðum..." />
          <div class="ws-chips" id="ws-chips"></div>
        </div>
      </div>

      <div id="ws-list" class="ws-list"></div>
    </div>
  `;
  bindEditButtons();

  const $year = document.getElementById('ws-year');
  const $refresh = document.getElementById('ws-refresh');
  const $q = document.getElementById('ws-q');
  const $chips = document.getElementById('ws-chips');
  const currentYear = new Date().getFullYear();
  let selectedYear = currentYear;
  let activeFilter = 'all';
  let qVal = '';
  let lastData = null;

  for (let y = currentYear; y >= currentYear - 3; y--) {
    const opt = document.createElement('option');
    opt.value = String(y); opt.textContent = String(y);
    $year.appendChild(opt);
  }
  // Add combined option (current year + last year) for cross-year audit
  const combinedOpt = document.createElement('option');
  combinedOpt.value = 'combined'; combinedOpt.textContent = `${currentYear-1}+${currentYear}`;
  $year.appendChild(combinedOpt);
  $year.value = String(selectedYear);

  function renderChips(byStatus){
    const noInvoiceCount = lastData ? lastData.worksites.filter(w => w.an_reiknings).length : 0;   // sama fjöldi og sían sýnir
    const total = (byStatus.unreviewed||0)+(byStatus.review||0)+(byStatus.billing_in_progress||0)+(byStatus.invoiced||0)+(byStatus.not_billable||0);
    const opts = [
      ['all',           'Allt',                total],
      ['no_invoice',    '⚠ Án reiknings',      noInvoiceCount || 0],
      ['unreviewed',    'Óstaðfest',           byStatus.unreviewed||0],
      ['review',        'Í skoðun',            byStatus.review||0],
      ['billing_in_progress','Í reikningi',    byStatus.billing_in_progress||0],
      ['invoiced',      'Reikningur sendur',   byStatus.invoiced||0],
      ['not_billable',  'Ekki rukkanlegt',     byStatus.not_billable||0],
    ];
    $chips.innerHTML = opts.map(([id, label, n]) => `
      <button class="chip ${activeFilter===id?'active':''} ${id==='no_invoice'?'chip-warn':''}" data-filter="${id}">${escapeHtml(label)} <span class="chip-n">${n}</span></button>
    `).join('');
    $chips.querySelectorAll('button[data-filter]').forEach(b => b.addEventListener('click', () => {
      activeFilter = b.dataset.filter;
      $chips.querySelectorAll('button[data-filter]').forEach(x => x.classList.toggle('active', x === b));
      renderList();
    }));
  }

  function renderList(){
    if (!lastData) return;
    const $list = document.getElementById('ws-list');
    let rows = lastData.worksites.slice();
    if (activeFilter === 'no_invoice') {
      rows = rows.filter(w => w.an_reiknings);   // reglan er á þjóninum (worksites.js): sami listi og forsíðan telur
    } else if (activeFilter !== 'all') {
      rows = rows.filter(w => w.status.billing_status === activeFilter);
    }
    if (qVal) {
      const q = qVal.toLowerCase();
      rows = rows.filter(w => w.project.toLowerCase().includes(q));
    }
    if (!rows.length) { $list.innerHTML = '<div class="empty">Engir verkstaðir í þessum flokki.</div>'; return; }

    $list.innerHTML = rows.map(w => {
      const st = WS_STATUS_LABEL[w.status.billing_status] || WS_STATUS_LABEL.unreviewed;
      const monthly = Object.keys(w.monthly).sort();
      const maxM = Math.max(0.001, ...Object.values(w.monthly));
      const isNonBillable = w.rukkanlegt === false;   // eigið félag, veikindi, yfirbygging (js/tima-flokkar.js)
      const hasInvoice  = (w.invoice_count || 0) > 0 || (w.invoice_unpaid || 0) > 0;
      const fullyPaid   = hasInvoice && (w.invoice_unpaid || 0) === 0;
      const monthLabels = monthly.map(m => {
        const month = parseInt(m.slice(5,7),10);
        return ['','Jan','Feb','Mar','Apr','Maí','Jún','Júl','Ágú','Sep','Okt','Nóv','Des'][month] || m;
      });
      const monthBars = monthly.map((m, i) => {
        const h = w.monthly[m];
        const pct = (h / maxM * 100).toFixed(0);
        return `<div class="ws-cell ws-cell-bar" title="${monthLabels[i]}: ${h.toFixed(1)} klst">
          <div class="ws-mbar-fill" style="height:${pct}%"></div>
        </div>`;
      }).join('');
      const sentCells = monthly.map((m, i) => {
        const h = w.monthly[m];
        if (!h) return '<div class="ws-cell ws-cell-empty"></div>';
        if (isNonBillable) return '<div class="ws-cell ws-cell-na" title="Ekki rukkanlegt"></div>';
        if (hasInvoice) return `<div class="ws-cell ws-cell-ok" title="${monthLabels[i]}: reikningur sendur"></div>`;
        return `<div class="ws-cell ws-cell-warn" title="${monthLabels[i]}: vinna en enginn reikningur"></div>`;
      }).join('');
      const paidCells = monthly.map((m, i) => {
        const h = w.monthly[m];
        if (!h) return '<div class="ws-cell ws-cell-empty"></div>';
        if (isNonBillable) return '<div class="ws-cell ws-cell-na"></div>';
        if (!hasInvoice) return '<div class="ws-cell ws-cell-empty"></div>';
        if (fullyPaid) return `<div class="ws-cell ws-cell-ok" title="${monthLabels[i]}: greitt"></div>`;
        return `<div class="ws-cell ws-cell-warn" title="${monthLabels[i]}: reikningur enn ógreiddur"></div>`;
      }).join('');
      const monthHeaders = monthLabels.map(l => `<div class="ws-cell ws-cell-hdr">${l}</div>`).join('');
      const cardStateClass = isNonBillable ? 'ws-card-na'
        : !hasInvoice ? 'ws-card-warn'
        : !fullyPaid  ? 'ws-card-progress'
        : 'ws-card-done';

      return `
        <div class="ws-card ${cardStateClass}" data-project="${escapeAttr(w.project)}">
          <div class="ws-card-l">
            <div class="ws-card-head">
              <div class="ws-card-name">${escapeHtml(w.project)}</div>
              <span class="ws-status ${st.cls}" data-action="toggle-status">
                <span class="ws-status-icon">${st.icon}</span> ${escapeHtml(st.label)}
              </span>
            </div>
            <div class="ws-card-stats">
              <span><strong>${w.hours.toLocaleString('is-IS')}</strong> klst</span>
              <span>·</span>
              <span><strong>${w.days}</strong> dagar</span>
              <span>·</span>
              <span><strong>${w.staff_count}</strong> starfsmenn</span>
              <span>·</span>
              <span>${w.ajour_registrations ? `<strong>${w.ajour_registrations.toLocaleString('is-IS')}</strong> Ajour skráningar · ` : ''}${w.first} → ${w.last}</span>
            </div>
            <div class="ws-card-billing">
              ${hasInvoice
                ? `<span class="ws-bill-pill ws-bill-ok" title="Allar tölur án vsk. Ógreitt: sama regla og Skuldunautar, öll ár.">💰 ${w.invoice_count} reikning${w.invoice_count===1?'ur':'ar'} · ${(w.invoice_total).toLocaleString('is-IS')} kr án vsk ${w.invoice_unpaid>0 ? `<span class="ws-bill-unpaid">· ógr.: ${w.invoice_unpaid.toLocaleString('is-IS')} kr</span>` : ''}${w.retention_held>0 ? `<span class="ws-bill-retention" title="Áætlað geymslufé af reikningum verkstaðarins. Reikningurinn telst útistandandi í heild.">· þar af áætlað geymslufé: ${w.retention_held.toLocaleString('is-IS')} kr</span>` : ''}${w.bank_covered_hidden>0 ? `<span class="ws-bill-bank" title="Komin inn í banka en Payday ekki uppfært">· greitt í banka: ${w.bank_covered_hidden.toLocaleString('is-IS')} kr</span>` : ''}</span>`
                : (isNonBillable
                    ? '<span class="ws-bill-pill ws-bill-na">— ekki rukkanlegt</span>'
                    : '<span class="ws-bill-pill ws-bill-warn">⚠ enginn reikningur tengdur</span>')}
              <button class="ws-link-add" data-action="map-customer">+ Tengja viðskiptavin</button>
              ${w.mapped_customer_info && w.mapped_customer_info.length ? `<div class="ws-customers">
                ${w.mapped_customer_info.map(ci => {
                  const bits = [];
                  if (ci.payment_method) bits.push(`<span class="ws-ci-pm ws-ci-pm-${ci.payment_method.replace(/[^a-z]/gi,'')}">${escapeHtml(ci.payment_method)}</span>`);
                  if (ci.retention_pct && Number(ci.retention_pct) > 0) bits.push(`<span class="ws-ci-ret">${ci.retention_pct}% haldið</span>`);
                  if (ci.payment_terms) bits.push(`<span class="ws-ci-term">${escapeHtml(ci.payment_terms)}</span>`);
                  return `<span class="ws-ci" data-action="edit-customer" data-customer="${escapeAttr(ci.customer_name)}" title="${escapeAttr(ci.general_notes || 'Smelltu til að uppfæra')}"><strong>${escapeHtml(ci.customer_name)}</strong> ${bits.join(' ')}</span>`;
                }).join('')}
              </div>` : ''}
            </div>
            <div class="ws-pipeline">
              <div class="ws-pipe-row ws-pipe-row-hdr"><span class="ws-pipe-lbl"></span><div class="ws-pipe-cells">${monthHeaders}</div></div>
              <div class="ws-pipe-row"><span class="ws-pipe-lbl" title="Klukkutímar — vinna lokið">⏱ Vinna</span><div class="ws-pipe-cells">${monthBars}</div></div>
              <div class="ws-pipe-row"><span class="ws-pipe-lbl" title="Reikningur útgefinn">📤 Reikningur</span><div class="ws-pipe-cells">${sentCells}</div></div>
              <div class="ws-pipe-row"><span class="ws-pipe-lbl" title="Greiðsla móttekin">💰 Greitt</span><div class="ws-pipe-cells">${paidCells}</div></div>
            </div>
            <div class="ws-card-meta">
              ${w.email_count > 0 ? `<button class="ws-email-btn" data-action="show-emails">📧 ${w.email_count} póst${w.email_count===1?'ur':'ar'} tengjast</button>` : '<span class="ws-no-email">Engir tengdir póstar</span>'}
              ${w.status.drive_folder_url ? `<a href="${escapeAttr(w.status.drive_folder_url)}" target="_blank" rel="noopener" class="ws-link">📁 Drive mappa ↗</a>` : '<button class="ws-link-add" data-action="add-drive">+ Drive slóð</button>'}
              ${w.status.notes ? `<span class="ws-notes">📝 ${escapeHtml(w.status.notes.slice(0,100))}${w.status.notes.length>100?'…':''}</span>` : ''}
            </div>
            <div class="ws-emails" hidden>
              ${w.emails.map(e => `<div class="ws-email">
                <div class="ws-email-head">
                  <span class="ws-email-sender">${escapeHtml(e.sender)}</span>
                  <span class="ws-email-acct">${escapeHtml(e.account)}</span>
                  <span class="ws-email-when">${e.received_at ? new Date(e.received_at).toLocaleDateString('is-IS') : ''}</span>
                </div>
                <div class="ws-email-subj">${escapeHtml(e.subject)}</div>
                <div class="ws-email-snip">${escapeHtml(e.snippet)}</div>
              </div>`).join('')}
              ${w.email_count > w.emails.length ? `<div class="ws-email-more">(+${w.email_count - w.emails.length} fleiri ekki sýndir)</div>` : ''}
            </div>
          </div>
        </div>`;
    }).join('');

    // Wire up action buttons
    $list.querySelectorAll('[data-action="show-emails"]').forEach(b => b.addEventListener('click', e => {
      const card = e.target.closest('.ws-card');
      const block = card.querySelector('.ws-emails');
      block.hidden = !block.hidden;
      b.textContent = block.hidden ? b.textContent.replace('Fela','📧').replace(/^📧 /, '📧 ') : '📧 Fela póst' + (b.dataset.suffix||'');
    }));
    $list.querySelectorAll('[data-action="toggle-status"]').forEach(b => b.addEventListener('click', async e => {
      const card = e.target.closest('.ws-card');
      const project = card.dataset.project;
      const w = lastData.worksites.find(x => x.project === project);
      const cur = w.status.billing_status || 'unreviewed';
      const idx = WS_STATUS_ORDER.indexOf(cur);
      const next = WS_STATUS_ORDER[(idx + 1) % WS_STATUS_ORDER.length];
      if (!await updateStatus(project, { billing_status: next })) return;
      w.status.billing_status = next;
      renderList();
      // Refresh summary KPIs
      const counts = { unreviewed:0, review:0, billing_in_progress:0, invoiced:0, not_billable:0 };
      lastData.worksites.forEach(x => { counts[x.status.billing_status||'unreviewed']++; });
      lastData.summary.by_status = counts;
      renderSummary(lastData.summary);
      renderChips(counts);
    }));
    $list.querySelectorAll('[data-action="add-drive"]').forEach(b => b.addEventListener('click', async e => {
      const card = e.target.closest('.ws-card');
      const project = card.dataset.project;
      const url = prompt('Líma inn Google Drive slóð fyrir "'+project+'":');
      if (!url) return;
      if (!await updateStatus(project, { drive_folder_url: url })) return;
      const w = lastData.worksites.find(x => x.project === project);
      w.status.drive_folder_url = url;
      renderList();
    }));
    $list.querySelectorAll('[data-action="edit-customer"]').forEach(el => el.addEventListener('click', async e => {
      const cust = el.dataset.customer;
      // Get current info
      let cur = {};
      // Náist skráningin ekki er hætt við: tómir reitir hér myndu yfirskrifa það sem er skráð.
      try {
        const r = await fetch('/api/customer-info?name=' + encodeURIComponent(cust));
        if (!r.ok) throw new Error('HTTP ' + r.status);
        cur = (await r.json()).rows?.[0] || {};
      } catch (err) { alert('Næ ekki í skráninguna á '+cust+': '+err.message); return; }
      const method = prompt(`Greiðsluleið fyrir ${cust}\n("payday" / "bank-direct" / "mix" / blank)`, cur.payment_method || '');
      if (method === null) return;
      const retentionStr = prompt(`Öryggisfé (%) fyrir ${cust}\n(t.d. 10, 0, blank)`, String(cur.retention_pct || 0));
      if (retentionStr === null) return;
      const terms = prompt(`Greiðsluskilmálar fyrir ${cust}\n(t.d. "30 days net")`, cur.payment_terms || '');
      if (terms === null) return;
      const notes = prompt(`Athugasemd fyrir ${cust}`, cur.general_notes || '');
      if (notes === null) return;
      try {
        const r = await fetch('/api/customer-info', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({
            customer_name: cust,
            payment_method: method.trim() || null,
            retention_pct: parseFloat(retentionStr) || 0,
            payment_terms: terms.trim() || null,
            general_notes: notes.trim() || null,
          }),
        });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'HTTP ' + r.status);
        await load(true);
      } catch(err) { alert('Villa: '+err.message); }
    }));
    $list.querySelectorAll('[data-action="map-customer"]').forEach(b => b.addEventListener('click', async e => {
      const card = e.target.closest('.ws-card');
      const project = card.dataset.project;
      const customer = prompt('Heiti viðskiptavinar sem á að tengja við "'+project+'" (þeir reikningar verða tengdir þessum verkstað):');
      if (!customer || !customer.trim()) return;
      try {
        const r = await fetch('/api/customer-map', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ customer_name: customer.trim(), worksite_name: project }),
        });
        if (!r.ok) { alert('Villa: '+await r.text()); return; }
        await load(true);
      } catch(e){ alert('Villa: '+e.message); }
    }));
  }

  // Skilar true aðeins þegar þjónninn staðfesti; skjárinn breytist ekki fyrr.
  async function updateStatus(project_name, patch){
    try {
      const r = await fetch('/api/worksites', {
        method:'POST', headers:{'Content-Type':'application/json'},
        // „Bæði árin" er ekki ár í töflunni: þá fer skráningin á líðandi ár
        body: JSON.stringify({ project_name, year: selectedYear === 'combined' ? new Date().getFullYear() : selectedYear, ...patch }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'HTTP ' + r.status);
      return true;
    } catch (e) { alert('Vistaðist ekki: '+e.message); return false; }
  }

  function renderSummary(s){
    document.getElementById('ws-kpi-count').textContent = s.total_worksites;
    document.getElementById('ws-kpi-hours').textContent = s.total_hours.toLocaleString('is-IS');
    document.getElementById('ws-kpi-ajour').textContent = (s.total_ajour_registrations||0).toLocaleString('is-IS');
    document.getElementById('ws-kpi-no-inv').textContent = s.worksites_with_no_invoice || 0;
    document.getElementById('ws-kpi-inv-total').textContent = ((s.total_invoiced||0)/1e6).toFixed(1) + 'M kr';
    document.getElementById('ws-kpi-unpaid-x').textContent = 'án vsk · ' + ((s.total_unpaid_m_vsk||0)).toLocaleString('is-IS') + ' kr ógr. með vsk';
  }

  const fmtDags = d => d ? String(d).slice(0,10).split('-').reverse().join('.') : '—';
  function renderActions(){
    if (!lastData) return;
    // 24.12.2026: listarnir koma af þjóninum. „Enginn reikningur" telur síðustu 12 mánuði (sama tala og á forsíðu), falin verk sjást í einni línu;
    // ógreitt er sama regla og Skuldunautar og reikningur sem á engan verkstað í listanum fær eigin línu.
    const byName = new Map(lastData.worksites.map(w => [w.project, w]));
    const anReiknings = lastData.an_reiknings || [];
    const needsBilling = anReiknings.filter(a => !a.falid).map(a => ({ ...(byName.get(a.project) || {}), ...a }));
    const falin = anReiknings.filter(a => a.falid);
    const medDrog = lastData.worksites.filter(w => w.osend_drog).sort((a,b) => b.osend_drog.kr_m_vsk - a.osend_drog.kr_m_vsk);
    const needsCollection = lastData.worksites
      .filter(w => (w.invoice_unpaid||0) > 0)
      .sort((a,b) => (b.invoice_unpaid||0) - (a.invoice_unpaid||0));
    const anVerkstadar = lastData.an_verkstadar || [];
    const card = document.getElementById('ws-actions-card');
    if (!needsBilling.length && !needsCollection.length && !anVerkstadar.length && !medDrog.length) { card.hidden = true; return; }
    card.hidden = false;
    document.getElementById('ws-actions-bill').innerHTML = needsBilling.length ? needsBilling.map(w => `
      <a class="ws-action-item" href="#" data-jump="${escapeAttr(w.project)}">
        <span class="ws-action-name">${escapeHtml(w.project)}</span>
        <span class="ws-action-meta"><strong>${w.hours.toLocaleString('is-IS')}</strong> klst síðustu 12 mánuði · síðast ${fmtDags(w.last)}</span>
        ${w.osend_drog ? `<span class="ws-action-sub">ósend drög til (${escapeHtml(w.osend_drog.manudir.join(', '))})</span>` : ''}
        ${w.ajour_registrations ? `<span class="ws-action-sub">${w.ajour_registrations.toLocaleString('is-IS')} Ajour skráningar</span>` : ''}
      </a>
    `).join('') + (falin.length ? `<div class="ws-action-sub" style="padding:2px 4px">🙈 ${falin.length} falin í Kröfum & Tekjum: ${escapeHtml(falin.map(a => a.project + ' (' + a.hours.toLocaleString('is-IS') + ' klst)').join(', '))}</div>` : '') : '<div class="ws-action-empty">— Allt í lagi hér.</div>';
    // Verk sem hefur fengið reikning getur samt átt ósend drög (nýr mánuður) — þau mega ekki hverfa þótt verkið detti úr listanum að ofan.
    document.getElementById('ws-actions-drog').innerHTML = medDrog.length ? '<div class="ws-actions-h">📄 Ósend drög (með vsk)</div>' + medDrog.map(w => `
      <a class="ws-action-item" href="#" data-jump="${escapeAttr(w.project)}">
        <span class="ws-action-name">${escapeHtml(w.project)}</span>
        <span class="ws-action-meta">${w.osend_drog.kr_m_vsk.toLocaleString('is-IS')} kr · ${escapeHtml(w.osend_drog.manudir.join(', '))}</span>
      </a>`).join('') : '';
    document.getElementById('ws-actions-collect').innerHTML = needsCollection.length ? needsCollection.map(w => `
      <a class="ws-action-item" href="#" data-jump="${escapeAttr(w.project)}">
        <span class="ws-action-name">${escapeHtml(w.project)}</span>
        <span class="ws-action-meta"><strong>${w.invoice_unpaid_m_vsk.toLocaleString('is-IS')} kr</strong> ógr. með vsk · ${(w.invoices||[]).filter(i => i.ogreitt > 0).map(i => 'R-' + escapeHtml(String(i.tilvisun)) + (i.fjoldi_verkstada > 1 ? ' (óvíst hvaða verkstaður)' : '')).join(', ')}</span>
        ${w.mapped_customers && w.mapped_customers.length ? `<span class="ws-action-sub">${escapeHtml(w.mapped_customers.join(', '))}</span>` : ''}
      </a>
    `).join('') : (anVerkstadar.length ? '' : '<div class="ws-action-empty">— Engir reikningar í vanskilum 🎉</div>');
    const $innh = document.getElementById('ws-actions-collect');
    if (anVerkstadar.length) $innh.insertAdjacentHTML('beforeend', '<div class="ws-actions-h">Ógreitt utan verkstaðalistans</div>' + anVerkstadar.map(r => `
      <div class="ws-action-item" data-an-verkstadar="${escapeAttr(String(r.tilvisun))}">
        <span class="ws-action-name">R-${escapeHtml(String(r.tilvisun))} · ${escapeHtml(r.customer || '')}</span>
        <span class="ws-action-meta"><strong>${r.ogreitt_m_vsk.toLocaleString('is-IS')} kr</strong> ógr. með vsk · gjalddagi ${fmtDags(r.gjalddagi)}</span>
        <span class="ws-action-sub">${r.verkstadur ? escapeHtml(r.verkstadur) + ' (engir tímar á þessu ári)' : 'enginn verkstaður tengdur'}</span>
      </div>`).join(''));
    if (needsCollection.length || anVerkstadar.length) $innh.insertAdjacentHTML('beforeend', `<div class="ws-action-meta" style="padding:2px 4px">Samtals ${(lastData.summary.total_unpaid_m_vsk||0).toLocaleString('is-IS')} kr með vsk (${(lastData.summary.total_unpaid||0).toLocaleString('is-IS')} án vsk) · ${lastData.summary.total_unpaid_n||0} reikningar · sama tala og Skuldunautar</div>`);

    card.querySelectorAll('.ws-action-item[data-jump]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const proj = a.dataset.jump;
      const target = document.querySelector(`.ws-card[data-project="${CSS.escape(proj)}"]`);
      if (target) {
        target.scrollIntoView({behavior:'smooth', block:'center'});
        target.style.outline = '3px solid var(--gold)';
        setTimeout(() => target.style.outline = '', 1800);
      }
    }));
  }

  async function load(force){
    const $wsm = document.getElementById('ws-meta');
    const farinn = () => !$wsm || !$wsm.isConnected;   // 16.12.2026 (villa #8): notandinn fór meðan beðið var
    $wsm.textContent = 'Sækir…';
    $refresh.disabled = true; $refresh.classList.add('loading');
    try {
      const cb = force ? ('&_=' + Date.now()) : '';
      const r = await fetch(`/api/worksites?year=${selectedYear}${cb}`);
      if (farinn()) return;
      if (!r.ok) {
        const e = await r.json().catch(()=>({error:'Villa'}));
        if (farinn()) return;
        document.getElementById('ws-meta').innerHTML = `<span style="color:var(--red)">${escapeHtml(e.error||('HTTP '+r.status))}</span>`;
        return;
      }
      lastData = await r.json();
      if (farinn()) return;
      document.getElementById('ws-yr-label').textContent = lastData.summary.year;
      document.getElementById('ws-meta').textContent = `${lastData.summary.total_worksites} verkstaðir · ${lastData.summary.total_hours.toLocaleString('is-IS')} klst · ${(lastData.summary.total_ajour_registrations||0).toLocaleString('is-IS')} Ajour skráningar · ${lastData.summary.total_days} virkir dagar`;
      renderSummary(lastData.summary);
      renderChips(lastData.summary.by_status);
      renderActions();
      renderList();
    } finally {
      $refresh.disabled = false; $refresh.classList.remove('loading');
    }
  }

  $year.addEventListener('change', e => { selectedYear = e.target.value === 'combined' ? 'combined' : parseInt(e.target.value,10); load(false); });
  $refresh.addEventListener('click', () => load(true));
  $q.addEventListener('input', e => { qVal = e.target.value.trim(); renderList(); });

  // Google connection status + Tengja button
  let googleConnected = false;
  async function checkGoogle(){
    const pill = document.getElementById('ws-google-status');
    try {
      const r = await fetch('/api/google-auth?status=1');
      const d = await r.json();
      googleConnected = !!d.connected;
      if (googleConnected) {
        pill.className = 'ws-google-pill ws-google-on';
        pill.innerHTML = `✓ ${escapeHtml(d.user_email||'tengt')}`;
        pill.title = 'Smelltu til að endurnýja tengingu';
      } else if (d.expired) {
        // Token exists but Google rejected it — make it obvious it needs re-consent.
        pill.className = 'ws-google-pill ws-google-off';
        pill.innerHTML = '⚠ Google tenging útrunnin — tengja aftur';
        pill.title = 'Google hafnaði tókanum (útrunninn/afturkallaður). Smelltu til að tengja aftur.';
      } else {
        pill.className = 'ws-google-pill ws-google-off';
        pill.innerHTML = '✦ Tengja Google';
        pill.title = 'Veita aðgang að Drive og Gmail';
      }
      pill.onclick = async () => {
        const ar = await fetch('/api/google-auth?json=1');
        const j = await ar.json();
        if (j.url) window.location.href = j.url;
      };
      pill.style.cursor = 'pointer';
    } catch(e){
      pill.textContent = 'Google: villa';
    }
  }
  checkGoogle();

  // If we just came back from OAuth, show toast
  if (location.search.includes('google=ok')) {
    setTimeout(() => alert('Google tenging tókst! Drive-möppur birtast núna á hverjum verkstað.'), 300);
    history.replaceState({}, '', location.pathname + '?cb=ws');
  }

  // After each renderList, auto-search Drive folders for any worksite that doesn't have one set
  const origRenderList = renderList;
  renderList = async function(){
    origRenderList();
    if (!googleConnected || !lastData) return;
    const cards = document.querySelectorAll('.ws-card');
    for (const card of cards) {
      const project = card.dataset.project;
      const w = lastData.worksites.find(x => x.project === project);
      if (!w || w.status.drive_folder_url) continue;
      // Skip generic buckets
      if (/almennt|veikindi|sick|work at home/i.test(project)) continue;
      try {
        const core = project.split(/[\s,\-]+/).filter(p => p.length > 2).slice(0,2).join(' ');
        if (!core) continue;
        const r = await fetch('/api/drive-folders?q=' + encodeURIComponent(core) + '&limit=5');
        if (!r.ok) continue;
        const d = await r.json();
        if (!d.files || !d.files.length) continue;
        const folders = d.files.filter(f => f.is_folder).slice(0, 3);
        if (!folders.length) continue;
        // Inject into the meta row
        const meta = card.querySelector('.ws-card-meta');
        if (meta && !meta.querySelector('.ws-drive-hits')) {
          const span = document.createElement('span');
          span.className = 'ws-drive-hits';
          span.innerHTML = '📁 ' + folders.map(f =>
            `<a class="ws-drive-link" href="${escapeAttr(f.web_link)}" target="_blank" rel="noopener" data-folder-id="${escapeAttr(f.id)}" title="Smelltu hægri til að festa við þennan verkstað">${escapeHtml(f.name)} ↗</a>`
          ).join(' · ');
          meta.appendChild(span);
          // Right-click → save as the canonical Drive URL for this worksite
          span.querySelectorAll('.ws-drive-link').forEach(a => a.addEventListener('contextmenu', async (e) => {
            e.preventDefault();
            if (!confirm('Festa "'+a.textContent.replace(/ ↗$/,'')+'" sem Drive-möppu fyrir '+project+'?')) return;
            if (!await updateStatus(project, { drive_folder_url: a.href })) return;
            w.status.drive_folder_url = a.href;
            renderList();
          }));
        }
      } catch(e){ /* ignore individual misses */ }
    }
  };

  load(false);
}
