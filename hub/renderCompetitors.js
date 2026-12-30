/* hub/renderCompetitors.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderCompetitors

/* ====================== VERÐSAMANBURÐUR (competitor prices) ====================== */
function renderCompetitors(t){
  $view.innerHTML = `
    <div class="cmp-wrap">
      <div class="cmp-header">
        <div>
          <h1 class="cmp-h1">Verðsamanburður</h1>
          <div class="cmp-sub" id="cmp-meta">Sækir…</div>
        </div>
        <div class="cmp-controls">
          <button id="cmp-refresh" class="tv-btn" type="button">
            <span class="tv-refresh-icon">↻</span> <span class="tv-btn-label">Sækja</span>
          </button>
        </div>
      </div>

      <div class="cmp-kpis">
        <div class="tv-kpi"><div class="tv-kpi-l">Vörur með samanburð</div><div class="tv-kpi-v" id="cmp-kpi-cmp">—</div><div class="tv-kpi-x">slökkvitæki — án hleðslna</div></div>
        <div class="tv-kpi cmp-kpi-good"><div class="tv-kpi-l">Við erum ódýrastur</div><div class="tv-kpi-v" id="cmp-kpi-cheap">—</div><div class="tv-kpi-x">af <span id="cmp-kpi-cheap-of">—</span> vörum</div></div>
        <div class="tv-kpi"><div class="tv-kpi-l">Á miðri leið</div><div class="tv-kpi-v" id="cmp-kpi-mid">—</div><div class="tv-kpi-x">milli ódýrasta og dýrasta</div></div>
        <div class="tv-kpi cmp-kpi-bad"><div class="tv-kpi-l">Við erum dýrastur</div><div class="tv-kpi-v" id="cmp-kpi-dear">—</div><div class="tv-kpi-x">af <span id="cmp-kpi-dear-of">—</span> vörum</div></div>
      </div>

      <div class="tv-card cmp-ops-card">
        <div class="tv-card-head">
          <div class="tv-card-title">Tækifæri og áhættur</div>
          <div class="tv-card-sub">Sjálfvirkt greint úr verðgögnum — fjórar tegundir: ↗ tækifæri · ○ vörueyða · ⚠ áhætta</div>
        </div>
        <div class="cmp-ops" id="cmp-ops"></div>
      </div>

      <div class="tv-card">
        <div class="tv-card-head">
          <div class="tv-card-title">Verslunaraðilar (vörusala)</div>
          <div class="tv-card-sub">Smelltu á til að opna verslun</div>
        </div>
        <div class="cmp-vendor-grid" id="cmp-vendors"></div>
      </div>

      <h2 class="cmp-section-h">Vörusala — samanburður</h2>
      <div id="cmp-groups"></div>

      <h2 class="cmp-section-h">Þjónustuverð — hleðsla, yfirferð, förgun</h2>
      <div id="cmp-services"></div>

      <div class="tv-card">
        <div class="tv-card-head">
          <div class="tv-card-title">Birgjar — CO₂ og annað</div>
          <div class="tv-card-sub">Aðilar sem við kaupum af, ekki samkeppnisaðilar</div>
        </div>
        <div class="cmp-supplier-grid" id="cmp-suppliers"></div>
      </div>

      <div class="tv-card">
        <div class="tv-card-head">
          <div class="tv-card-title">Brunakerfis-þjónusta — samkeppnisaðilar</div>
          <div class="tv-card-sub">Þjónusta brunaviðvörunarkerfa fyrir húsfélög og fyrirtæki</div>
        </div>
        <div class="tv-table-wrap" id="cmp-alarm"></div>
      </div>

      <div class="tv-card">
        <div class="tv-card-head">
          <div class="tv-card-title">Hrá tafla — öll skráð vöruverð</div>
          <div class="tv-card-sub">Síðast uppfært þegar bridge keyrir, eða þegar ↻ Sækja smelltur</div>
        </div>
        <div class="tv-table-wrap"><table class="tv-table" id="cmp-raw-table"></table></div>
      </div>
    </div>
  `;
  bindEditButtons();

  const $refresh = document.getElementById('cmp-refresh');

  async function load(force){
    const $cmpm = document.getElementById('cmp-meta');
    const farinn = () => !$cmpm || !$cmpm.isConnected;   // 16.12.2026 (villa #8): notandinn fór meðan beðið var
    $cmpm.textContent = 'Sækir…';
    $refresh.disabled = true; $refresh.classList.add('loading');
    const cb = force ? ('?_=' + Date.now()) : '';
    try {
      const r = await fetch('/api/competitors' + cb);
      if (farinn()) return;
      if (!r.ok) {
        const e = await r.json().catch(()=>({error:'Villa'}));
        if (farinn()) return;
        document.getElementById('cmp-meta').innerHTML = `<span style="color:var(--red)">Villa: ${escapeHtml(e.error||('HTTP '+r.status))}</span>`;
        return;
      }
      const data = await r.json();
      if (farinn()) return;
      renderAll(data);
    } catch(err) {
      if (farinn()) return;
      document.getElementById('cmp-meta').innerHTML = `<span style="color:var(--red)">Villa: ${escapeHtml(err.message||String(err))}</span>`;
    } finally {
      $refresh.disabled = false; $refresh.classList.remove('loading');
    }
  }

  function renderAll(d){
    const last = d.last_scrape ? tvFormatTimestamp(d.last_scrape) : '—';
    document.getElementById('cmp-meta').innerHTML = `Síðast uppfært: ${escapeHtml(last)} · ${d.summary.total_competitor_rows} vöruverð · ${d.summary.total_service_rows} þjónustuverð · ${d.summary.total_vendors} verslunaraðilar · ${d.summary.total_suppliers} birgjar · ${d.summary.total_alarm_services} brunakerfis-aðilar`;

    document.getElementById('cmp-kpi-cmp').textContent     = d.summary.comparable;
    document.getElementById('cmp-kpi-cheap').textContent   = d.summary.we_cheapest;
    document.getElementById('cmp-kpi-cheap-of').textContent = d.summary.comparable;
    document.getElementById('cmp-kpi-mid').textContent     = d.summary.we_midrange;
    document.getElementById('cmp-kpi-dear').textContent    = d.summary.we_dearest;
    document.getElementById('cmp-kpi-dear-of').textContent  = d.summary.comparable;

    renderOpportunities(d.opportunities || []);
    renderVendors(d.vendors);
    renderGroups(d.product_groups || d.groups);
    renderServices(d.service_groups || []);
    renderSuppliers(d.suppliers || []);
    renderAlarmServices(d.alarm_services || []);
    renderRaw(d.raw);
  }

  function renderOpportunities(ops){
    const $el = document.getElementById('cmp-ops');
    if (!ops.length) { $el.innerHTML = '<div class="empty" style="margin:0">Engin greind tækifæri enn.</div>'; return; }
    const ICONS = { opportunity: '↗', risk: '⚠', gap: '○' };
    const order = { opportunity: 0, gap: 1, risk: 2 };
    ops.sort((a, b) => (order[a.kind]||9) - (order[b.kind]||9));
    $el.innerHTML = ops.map(op => `
      <div class="cmp-op cmp-op-${op.kind}">
        <div class="cmp-op-head">
          <span class="cmp-op-icon">${ICONS[op.kind] || '•'}</span>
          <div class="cmp-op-title">${escapeHtml(op.title)}</div>
        </div>
        <div class="cmp-op-detail">${escapeHtml(op.detail)}</div>
        <div class="cmp-op-action"><strong>Aðgerð:</strong> ${escapeHtml(op.action)}</div>
      </div>`).join('');
  }

  function renderServices(groups){
    const $el = document.getElementById('cmp-services');
    if (!groups.length) { $el.innerHTML = '<div class="empty">Engin þjónustuverð skráð.</div>'; return; }
    $el.innerHTML = groups.map(sg => {
      const all = sg.rows;
      const minP = Math.min(...all.map(r => r.price));
      const maxP = Math.max(...all.map(r => r.price));
      const span = Math.max(1, maxP - minP);
      return `
        <div class="tv-card cmp-group">
          <div class="cmp-group-head">
            <div class="cmp-group-title">${escapeHtml(sg.kind_label)}${sg.type_label && sg.type_label !== sg.kind_label ? ' — ' + escapeHtml(sg.type_label) : ''}</div>
            <div class="cmp-group-range">${formatKr(minP)} – ${formatKr(maxP)}</div>
          </div>
          ${all.map(r => {
            const ours = r.vendor === 'Slökkvitæki ehf';
            const widthPct = ((r.price - minP) / span * 100).toFixed(0);
            return `<div class="cmp-row ${ours ? 'cmp-row-ours' : ''}">
              <div class="cmp-vendor-cell">
                ${ours ? '<span class="cmp-badge-ours">Við</span>' : `<span class="cmp-vendor-tag">${escapeHtml(r.vendor)}</span>`}
                <span class="cmp-prod-name">${escapeHtml(r.size_label || '—')}${r.notes ? ' · ' + escapeHtml(r.notes) : ''}</span>
              </div>
              <div class="cmp-bar-cell"><div class="cmp-bar ${ours ? 'cmp-bar-ours' : ''}" style="width:${widthPct}%"></div></div>
              <div class="cmp-price-cell">${formatKr(r.price)}</div>
            </div>`;
          }).join('')}
        </div>`;
    }).join('');
  }

  function renderSuppliers(suppliers){
    const $el = document.getElementById('cmp-suppliers');
    if (!suppliers.length) { $el.innerHTML = '<div class="empty" style="margin:0">Engir birgjar skráðir.</div>'; return; }
    $el.innerHTML = suppliers.map(s => `
      <div class="cmp-supplier">
        <div class="cmp-supplier-head">
          <div class="cmp-supplier-name">${s.vendor_url ? `<a href="${escapeAttr(s.vendor_url)}" target="_blank" rel="noopener">${escapeHtml(s.vendor)} ↗</a>` : escapeHtml(s.vendor)}</div>
          <span class="cmp-supplier-cat">${escapeHtml(s.category||'')}</span>
        </div>
        ${s.description ? `<div class="cmp-supplier-desc">${escapeHtml(s.description)}</div>` : ''}
        <div class="cmp-supplier-meta">
          ${s.phone ? `<span>📞 ${escapeHtml(s.phone)}</span>` : ''}
          ${s.address ? `<span>📍 ${escapeHtml(s.address)}</span>` : ''}
        </div>
        ${s.market_position ? `<div class="cmp-supplier-pos"><strong>Staða:</strong> ${escapeHtml(s.market_position)}</div>` : ''}
        ${s.notes ? `<div class="cmp-supplier-notes">${escapeHtml(s.notes)}</div>` : ''}
      </div>`).join('');
  }

  function renderAlarmServices(services){
    const $el = document.getElementById('cmp-alarm');
    if (!services.length) { $el.innerHTML = '<div class="empty" style="margin:0">Engir brunakerfis-aðilar skráðir.</div>'; return; }
    const cap = (b) => b === true ? '✓' : b === false ? '—' : '?';
    $el.innerHTML = `
      <table class="tv-table cmp-alarm-table">
        <thead><tr>
          <th>Aðili</th><th>Þjónusta</th><th>Vörumerki</th>
          <th class="tv-center">Setja upp</th><th class="tv-center">Eftirlit</th>
          <th class="tv-center">Vakt</th><th class="tv-center">24/7</th><th class="tv-center">Leyfi</th>
          <th>Sími</th>
        </tr></thead>
        <tbody>
          ${services.map(s => `<tr>
            <td><strong>${s.vendor_url ? `<a href="${escapeAttr(s.vendor_url)}" target="_blank" rel="noopener">${escapeHtml(s.vendor)} ↗</a>` : escapeHtml(s.vendor)}</strong>
              ${s.notable_clients ? `<div class="cmp-alarm-sub">${escapeHtml(s.notable_clients)}</div>` : ''}</td>
            <td class="cmp-alarm-desc">${escapeHtml(s.description||'')}</td>
            <td>${escapeHtml(s.brands||'—')}</td>
            <td class="tv-center">${cap(s.has_install)}</td>
            <td class="tv-center">${cap(s.has_inspect)}</td>
            <td class="tv-center">${cap(s.has_monitoring)}</td>
            <td class="tv-center">${cap(s.has_24h)}</td>
            <td class="tv-center">${cap(s.has_license)}</td>
            <td>${escapeHtml(s.phone||'—')}</td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  }

  function renderVendors(vendors){
    const $el = document.getElementById('cmp-vendors');
    if (!vendors.length) { $el.innerHTML = '<div class="empty" style="margin:0">Engir samkeppnisaðilar skráðir.</div>'; return; }
    $el.innerHTML = vendors.map(v => {
      const host = v.url ? new URL(v.url, location.href).host.replace(/^www\./,'') : '';
      return `
        <a class="cmp-vendor" ${v.url ? `href="${escapeAttr(v.url)}" target="_blank" rel="noopener"` : ''}>
          <div class="cmp-vendor-name">${escapeHtml(v.vendor)}</div>
          <div class="cmp-vendor-host">${escapeHtml(host)}</div>
          <div class="cmp-vendor-stats">
            <span>${v.count} vörur</span>
            <span>meðaltal ${formatKr(v.avg)}</span>
          </div>
        </a>`;
    }).join('');
  }

  function renderGroups(groups){
    const $el = document.getElementById('cmp-groups');
    if (!groups.length) { $el.innerHTML = '<div class="empty">Engin samanburðargögn enn.</div>'; return; }
    $el.innerHTML = groups.map(g => {
      const ourPrice = g.our ? g.our.price : null;
      const allPrices = [...(g.our ? [ourPrice] : []), ...g.competitors.map(c => c.price)];
      const minP = Math.min(...allPrices);
      const maxP = Math.max(...allPrices);
      const span = Math.max(1, maxP - minP);

      const ourClass = g.our
        ? (g.our.price === minP ? 'cmp-cheapest' : g.our.price === maxP ? 'cmp-dearest' : 'cmp-mid')
        : '';

      const ourRow = g.our ? `
        <div class="cmp-row cmp-row-ours ${ourClass}">
          <div class="cmp-vendor-cell">
            <span class="cmp-badge-ours">Við</span>
            <span class="cmp-prod-name">${escapeHtml(g.our.name)}</span>
          </div>
          <div class="cmp-bar-cell"><div class="cmp-bar cmp-bar-ours" style="width:${((g.our.price - minP) / span * 100).toFixed(0)}%"></div></div>
          <div class="cmp-price-cell">${formatKr(g.our.price)}</div>
        </div>` : `
        <div class="cmp-row cmp-row-empty">
          <div class="cmp-vendor-cell"><em>Slökkvitæki ehf — engin samsvarandi vara skráð</em></div>
          <div></div><div></div>
        </div>`;

      const cmpRows = g.competitors.map(c => {
        const widthPct = ((c.price - minP) / span * 100).toFixed(0);
        const diffStr = c.diff_kr != null
          ? (c.diff_kr === 0 ? '±0' : c.diff_kr > 0 ? `+${formatKr(c.diff_kr)}` : `−${formatKr(-c.diff_kr)}`)
          : '';
        const diffPctStr = c.diff_pct != null
          ? (c.diff_pct === 0 ? '' : c.diff_pct > 0 ? ` (+${c.diff_pct.toFixed(1)}%)` : ` (${c.diff_pct.toFixed(1)}%)`)
          : '';
        const diffClass = c.diff_kr == null ? '' : (c.diff_kr > 0 ? 'cmp-diff-good' : c.diff_kr < 0 ? 'cmp-diff-bad' : '');
        return `
          <div class="cmp-row">
            <div class="cmp-vendor-cell">
              <span class="cmp-vendor-tag">${escapeHtml(c.vendor)}</span>
              ${c.url ? `<a class="cmp-prod-link" href="${escapeAttr(c.url)}" target="_blank" rel="noopener" title="Opna á vef">${escapeHtml(c.name)} ↗</a>` : `<span class="cmp-prod-name">${escapeHtml(c.name)}</span>`}
            </div>
            <div class="cmp-bar-cell"><div class="cmp-bar" style="width:${widthPct}%"></div></div>
            <div class="cmp-price-cell">${formatKr(c.price)} <span class="cmp-diff ${diffClass}">${diffStr}${diffPctStr}</span></div>
          </div>`;
      }).join('');

      return `
        <div class="tv-card cmp-group">
          <div class="cmp-group-head">
            <div class="cmp-group-title">${escapeHtml(g.type_label)} · ${escapeHtml(g.size_label)}</div>
            <div class="cmp-group-range">${formatKr(minP)} – ${formatKr(maxP)}</div>
          </div>
          ${ourRow}
          ${cmpRows || '<div class="cmp-row cmp-row-empty"><div class="cmp-vendor-cell"><em>Engin samkeppnisverð skráð.</em></div><div></div><div></div></div>'}
        </div>`;
    }).join('');
  }

  function renderRaw(rows){
    const html = `
      <thead>
        <tr>
          <th>Samkeppnisaðili</th>
          <th>Vara</th>
          <th>Tegund</th>
          <th>Stærð</th>
          <th class="tv-num">Verð m/vsk</th>
          <th>Slóð</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(r => {
          const sz = r.size_kg ? `${r.size_kg} kg` : r.size_l ? `${r.size_l} l` : '—';
          const link = r.product_url ? `<a href="${escapeAttr(r.product_url)}" target="_blank" rel="noopener">opna ↗</a>` : '';
          return `<tr>
            <td>${escapeHtml(r.vendor)}</td>
            <td class="tv-trunc" title="${escapeAttr(r.product_name)}">${escapeHtml(r.product_name)}</td>
            <td>${escapeHtml(r.product_type||'')}</td>
            <td>${escapeHtml(sz)}</td>
            <td class="tv-num">${formatKr(r.price_incl_vat)}</td>
            <td>${link}</td>
          </tr>`;
        }).join('')}
      </tbody>`;
    document.getElementById('cmp-raw-table').innerHTML = html;
  }

  function formatKr(n){
    if (n == null) return '—';
    return Math.round(Number(n)).toLocaleString('is-IS') + ' kr';
  }

  $refresh.addEventListener('click', () => load(true));
  load(false);
}
