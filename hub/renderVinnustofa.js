/* hub/renderVinnustofa.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderVinnustofa

/* ====================== VINNUSTOFA — action-first dashboard ====================== */
async function renderVinnustofa(t){
  $view.innerHTML = `
    <div class="vs-wrap">
      <div class="vs-hero">
        <h1>🎯 Vinnustofa</h1>
        <p class="vs-tag">Hvað þarf að gera núna — raðað eftir áhrifum á reksturinn</p>
      </div>
      <div class="vs-kpis" id="vs-kpis">Sækir…</div>
      <div class="vs-cols">
        <section class="vs-col" id="vs-bill-col"><div class="vs-loading">Sækir…</div></section>
        <section class="vs-col" id="vs-collect-col"><div class="vs-loading">Sækir…</div></section>
      </div>
      <section class="vs-card" id="vs-unbilled" style="margin-bottom:18px">
        <h2 class="vs-h2">⏱ Ósend klst (Tímavera án reiknings)</h2>
        <p class="vs-h2-sub">Klst skráðar í Tímavera mínus áætlaðar rukkaðar klst (eftir frádrag á efni). Smelltu á verkstað til að opna Workcenter.</p>
        <div id="vs-unbilled-list" class="vs-loading">Sækir…</div>
      </section>
      <section class="vs-card" id="vs-activity">
        <h2 class="vs-h2">📰 Nýleg starfsemi</h2>
        <div id="vs-activity-list" class="vs-loading">Sækir…</div>
      </section>
    </div>
  `;
  bindEditButtons();

  const fmt = n => Math.round(n||0).toLocaleString('is-IS');
  const $kpis = document.getElementById('vs-kpis');
  const $bill = document.getElementById('vs-bill-col');
  const $collect = document.getElementById('vs-collect-col');
  const $activity = document.getElementById('vs-activity-list');

  try{
    const [wsR, drR, rdR, ubR, dbR] = await Promise.all([
      cachedFetch('/api/worksites?year=combined'),
      cachedFetch('/api/invoice-drafts?status=overdue,draft').catch(() => null),
      cachedFetch('/api/redder-invoices').catch(() => null),
      cachedFetch('/api/unbilled-hours').catch(() => null),
      cachedFetch('/api/debtors').catch(() => null),
    ]);
    const ws = await wsR.json();
    // Útistandandi = /api/debtors, sama tala og Skuldunautar (16.12.2026). Náist hún ekki er ekkert sýnt, ekki 0.
    const ar = dbR && dbR.ok ? await dbR.json() : null;
    const drafts = drR && drR.ok ? (await drR.json()).rows || [] : [];
    const redder = rdR && rdR.ok ? (await rdR.json()) : { rows:[], summary:{} };
    const unbilled = ubR && ubR.ok ? (await ubR.json()) : { rows:[], summary:{} };

    // KPI numbers
    const totalUnpaid  = Number(ar?.totals?.outstanding_kr || 0);
    const totalDrafts  = drafts.reduce((a,d) => a + Number(d.total_m_vsk||0), 0);
    const draftsCount  = drafts.length;
    const efniTotal    = Number(redder.summary?.grand_total_m_vsk || 0);
    const efniCount    = (redder.rows||[]).length;
    $kpis.innerHTML = `
      <div class="vs-kpi vs-kpi-red">
        <div class="vs-kpi-l">🔴 Útistandandi skuldir</div>
        <div class="vs-kpi-v">${ar ? fmt(totalUnpaid) : '—'}</div>
        <div class="vs-kpi-x">${ar ? 'kr m. vsk · sama tala og Skuldunautar' : 'náði ekki í gögn'}</div>
      </div>
      <div class="vs-kpi vs-kpi-amber">
        <div class="vs-kpi-l">📤 Til að senda</div>
        <div class="vs-kpi-v">${fmt(totalDrafts)}</div>
        <div class="vs-kpi-x">${draftsCount} drög · sjá vinstri →</div>
      </div>
      <div class="vs-kpi vs-kpi-blue">
        <div class="vs-kpi-l">📦 Efnisk. á reikning</div>
        <div class="vs-kpi-v">${fmt(efniTotal)}</div>
        <div class="vs-kpi-x">${efniCount} Redder reikningar</div>
      </div>
      <div class="vs-kpi vs-kpi-green">
        <div class="vs-kpi-l">📈 Spá m. vsk</div>
        <div class="vs-kpi-v">${ar ? fmt(totalUnpaid + totalDrafts) : '—'}</div>
        <div class="vs-kpi-x">útistandandi + ósent</div>
      </div>
    `;

    // ===== Left column: Til að senda (top 8 drafts) =====
    const billItems = drafts.slice().sort((a,b) => Number(b.total_m_vsk||0) - Number(a.total_m_vsk||0)).slice(0, 8);
    $bill.innerHTML = `
      <h2 class="vs-h2">📤 Senda þessa reikninga næst</h2>
      <p class="vs-h2-sub">${draftsCount} drög samtals · raðað eftir upphæð</p>
      <div class="vs-items">
        ${billItems.length === 0
          ? '<div class="vs-empty">Engin ósend drög — allt í lagi 🎉</div>'
          : billItems.map(d => {
              const hrs = Number(d.hours_dagvinna || 0);
              const total = Number(d.total_m_vsk || 0);
              const tag = d.status === 'overdue' ? `<span class="vs-pill vs-pill-red">YFIR GJALDDAGA</span>` : `<span class="vs-pill vs-pill-amber">DRÖG</span>`;
              const customerStr = d.customer_name ? ` · ${escapeHtml(d.customer_name)}` : '';
              const sjTaxti = BhTaxtar.fyrir(null, [d]);   // drög án taxta: eldra verk 9.951, nýtt 10.951
              const dvRate = Number(d.rate_dagvinna) || sjTaxti.dv;
              const evRate = Number(d.rate_eftirvinna) || sjTaxti.ev;
              // Use trailing slash to bypass the 301 redirect and preserve query params cleanly
              const url = `/reikningur/?worksite=${encodeURIComponent(d.worksite_name)}&customer=${encodeURIComponent(d.customer_name||'')}&month=${encodeURIComponent(d.work_month)}&dv_hours=${hrs.toFixed(2)}&dv_rate=${dvRate}&ev_rate=${evRate}`;
              return `
                <div class="vs-item">
                  <div class="vs-item-head">
                    ${tag}
                    <strong>${escapeHtml(d.worksite_name)}</strong>
                    <span class="vs-item-meta">${monthLabelStatic(d.work_month)}${customerStr}</span>
                  </div>
                  <div class="vs-item-body">
                    <div class="vs-item-num"><div class="vs-item-num-l">Tímar</div><div class="vs-item-num-v">${hrs.toFixed(1)} klst</div></div>
                    <div class="vs-item-num"><div class="vs-item-num-l">Áætlað m. vsk</div><div class="vs-item-num-v vs-item-num-amount">${fmt(total)}</div></div>
                  </div>
                  <div class="vs-item-actions">
                    <a class="vs-btn vs-btn-primary" href="${url}" target="_blank" rel="noopener">📝 Búa til Efnislista</a>
                    <a class="vs-btn" href="${RG_PAYDAY_URL}" target="_blank" rel="noopener">💳 Payday</a>
                  </div>
                </div>`;
            }).join('')}
      </div>
    `;

    // ===== Right column: Innheimta (top 8 unpaid) =====
    const today = new Date();
    const skuldarar = (ar?.debtors||[]).filter(d => (d.outstanding_kr||0) > 0);
    const collectItems = skuldarar.slice(0, 8);
    $collect.innerHTML = `
      <h2 class="vs-h2">💰 Innheimta — ógreiddir reikningar</h2>
      <p class="vs-h2-sub">${ar ? `${skuldarar.length} skuldunautar · ${fmt(totalUnpaid)} kr` : 'náði ekki í skuldunauta'}</p>
      <div class="vs-items">
        ${collectItems.length === 0
          ? (ar ? '<div class="vs-empty">Allt greitt 🎉</div>' : '')
          : collectItems.map(d => {
              const opnir = (d.invoices||[]).filter(i => (i.outstanding||0) > 0);
              const oldest = opnir.map(i => i.gjalddagi).filter(Boolean).sort()[0];
              const daysOverdue = oldest ? Math.floor((today - new Date(oldest))/86400000) : null;
              const customer = d.customer || '';
              const gmailUrl = customer ? `https://mail.google.com/mail/u/0/?authuser=bokhald@brunaholf.is#search/from%3A${encodeURIComponent(customer.split(' ')[0].toLowerCase())}` : `https://mail.google.com/mail/?authuser=bokhald@brunaholf.is`;
              return `
                <div class="vs-item">
                  <div class="vs-item-head">
                    ${daysOverdue !== null && daysOverdue > 30 ? `<span class="vs-pill vs-pill-red">${daysOverdue}d</span>` : daysOverdue !== null && daysOverdue > 0 ? `<span class="vs-pill vs-pill-amber">${daysOverdue}d</span>` : ''}
                    <strong>${escapeHtml(customer || '—')}</strong>
                    <span class="vs-item-meta">${opnir.length} reikning${opnir.length===1?'ur':'ar'}</span>
                  </div>
                  <div class="vs-item-body">
                    <div class="vs-item-num"><div class="vs-item-num-l">Skuld</div><div class="vs-item-num-v vs-item-num-amount" style="color:var(--red-dark)">${fmt(d.outstanding_kr)}</div></div>
                    <div class="vs-item-num"><div class="vs-item-num-l">Elsti gjalddagi</div><div class="vs-item-num-v">${oldest ? oldest.split('-').reverse().join('/') : '—'}</div></div>
                  </div>
                  <div class="vs-item-actions">
                    <a class="vs-btn vs-btn-primary" href="${gmailUrl}" target="_blank" rel="noopener">📧 Senda áminningu</a>
                    <a class="vs-btn" href="${RG_PAYDAY_URL}" target="_blank" rel="noopener">💳 Payday</a>
                  </div>
                </div>`;
            }).join('')}
      </div>
    `;

    // ===== Recent activity =====
    const recent = [];
    for (const w of (ws.worksites||[])) {
      for (const inv of (w.invoices||[]).slice(0, 3)) {
        if (!inv.gjalddagi) continue;
        recent.push({
          date: inv.greidsla_date || inv.gjalddagi,
          kind: inv.greidsla_date ? 'paid' : 'invoiced',
          worksite: w.project,
          customer: (w.mapped_customers||[])[0] || '',
          amount: inv.amount,
          tilvisun: inv.tilvisun,
        });
      }
    }
    recent.sort((a,b) => String(b.date).localeCompare(String(a.date)));
    $activity.innerHTML = recent.length === 0 ? '<div class="vs-empty">Engin starfsemi.</div>' : recent.slice(0, 12).map(e => `
      <div class="vs-event">
        <span class="vs-event-date">${e.date ? e.date.split('-').reverse().join('/') : ''}</span>
        <span class="vs-event-icon">${e.kind === 'paid' ? '✅' : '📤'}</span>
        <span class="vs-event-text">
          ${e.kind === 'paid' ? 'Greitt' : 'Sent'} — <strong>${escapeHtml(e.worksite)}</strong>
          ${e.customer ? ' · '+escapeHtml(e.customer) : ''}
          <span class="vs-event-tilvisun">#${escapeHtml(String(e.tilvisun||''))}</span>
        </span>
        <span class="vs-event-amount">${fmt(e.amount)} kr</span>
      </div>
    `).join('');

    // ===== Unbilled hours panel =====
    const $unb = document.getElementById('vs-unbilled-list');
    const ubRows = (unbilled.rows||[]).filter(r => r.unbilled_hours > 5).slice(0, 15);
    const totalUnb = unbilled.summary?.total_unbilled_hours || 0;
    const sum = unbilled.summary || {};
    const totalTv  = Number(sum.total_tv_hours || 0);
    const totalBi  = Number(sum.total_est_billed_hours || 0);
    const netUb    = Number(sum.net_unbilled_hours || 0);
    if (!ubRows.length){
      $unb.innerHTML = '<div class="vs-empty">Engar ósendar klst — vel búið! 🎉</div>';
    } else {
      $unb.innerHTML = `
        <!-- Big equation: Tímavera − Áætl. rukkað = Eftirstöðvar -->
        <div class="vs-eq">
          <div class="vs-eq-cell">
            <div class="vs-eq-l">Tímavera klst skráðar</div>
            <div class="vs-eq-v">${totalTv.toFixed(0)}</div>
          </div>
          <div class="vs-eq-op">−</div>
          <div class="vs-eq-cell">
            <div class="vs-eq-l">Áætl. rukkað á reikningum</div>
            <div class="vs-eq-v">${totalBi.toFixed(0)}</div>
          </div>
          <div class="vs-eq-op">=</div>
          <div class="vs-eq-cell vs-eq-result ${netUb > 0 ? 'vs-eq-red' : 'vs-eq-green'}">
            <div class="vs-eq-l">${netUb > 0 ? 'Eftir að rukka' : 'Yfirrukkað (akstur+efni)'}</div>
            <div class="vs-eq-v">${netUb >= 0 ? '+' : ''}${netUb.toFixed(0)}</div>
            <div class="vs-eq-sub">${netUb > 0 ? '≈ ' + fmt(sum.estimated_unbilled_kr_an_vsk || 0) + ' kr án vsk' : ''}</div>
          </div>
        </div>
        <div style="overflow-x:auto"><table class="vs-unb-table">
          <thead><tr>
            <th>Verkstaður</th>
            <th class="num">Tímavera klst</th>
            <th class="num">Rukkað</th>
            <th class="num">Ósent klst</th>
            <th class="num">Ósent kr m. vsk</th>
            <th>Mánuðir með ósent</th>
          </tr></thead>
          <tbody>
            ${ubRows.map(r => {
              const monthsStr = (r.months||[]).map(monthLabelStatic).join(' · ');
              const kr = r.unbilled_kr_m_vsk || Math.round(r.unbilled_hours * (r.rate || 9951) * 1.24);
              const billed = Math.max(r.tv_hours - r.unbilled_hours, 0);
              return `
                <tr>
                  <td><button type="button" class="vs-unb-name" data-ub-ws="${escapeAttr(r.worksite)}">${escapeHtml(r.worksite)}</button></td>
                  <td class="num">${r.tv_hours.toFixed(1)}</td>
                  <td class="num" style="color:var(--muted-2)">${billed.toFixed(1)}</td>
                  <td class="num vs-unb-pos">${r.unbilled_hours.toFixed(1)}</td>
                  <td class="num vs-unb-pos">${fmt(kr)}</td>
                  <td style="font-size:10.5px;color:var(--muted-2)">${escapeHtml(monthsStr)}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table></div>
        <div style="font-size:11px;color:var(--muted);font-style:italic;margin-top:8px">
          Klst úr Tímavera vs ósent (úr invoice_drafts). Rukkað = mismunur. Mánuðir með ósent sýnir nákvæmlega hvaða (verkstaður, mánuður) hefur ekki verið sendur.
        </div>
      `;
      // Click worksite name → open Workcenter directly with data we have
      const today = new Date();
      const months = [];
      for(let i = 7; i >= 0; i--){
        const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
        months.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
      }
      $unb.querySelectorAll('[data-ub-ws]').forEach(b => {
        b.onclick = () => {
          const wsName = b.dataset.ubWs;
          if (typeof rgOpenWorkcenter === 'function') {
            rgOpenWorkcenter(wsName, ws.worksites, months);
          } else {
            state.ui.activeTab = 'reikningar'; save(); render();
          }
        };
      });
    }

  } catch(e) {
    $kpis.innerHTML = `<div class="vs-empty">Villa: ${e.message||e}</div>`;
  }
}
