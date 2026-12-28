/* hub/renderTimavera.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderTimavera

function renderTimavera(t){
  $view.innerHTML = `
    <div class="tv-wrap">
      <div class="tv-header">
        <div>
          <h1 class="tv-h1">Tímavera <span class="tv-h1-year" id="tv-yr-label">—</span></h1>
          <div class="tv-sub" id="tv-meta">Sækir…</div>
        </div>
        <div class="tv-controls">
          <select id="tv-year" class="tv-select"></select>
          <button id="tv-refresh" class="tv-btn" type="button">
            <span class="tv-refresh-icon">↻</span> <span class="tv-btn-label">Sækja</span>
          </button>
        </div>
      </div>

      <div class="tv-sia" id="tv-sia"></div>

      <div class="tv-kpis">
        <div class="tv-kpi"><div class="tv-kpi-l">Heildartímar</div><div class="tv-kpi-v" id="tv-kpi-total">—</div><div class="tv-kpi-x" id="tv-kpi-total-x"></div></div>
        <div class="tv-kpi"><div class="tv-kpi-l">Virk verkstaði</div><div class="tv-kpi-v" id="tv-kpi-projects">—</div><div class="tv-kpi-x">í ár</div></div>
        <div class="tv-kpi"><div class="tv-kpi-l">Virkir starfsmenn</div><div class="tv-kpi-v" id="tv-kpi-staff">—</div><div class="tv-kpi-x">með skráðan tíma</div></div>
        <div class="tv-kpi"><div class="tv-kpi-l">Í dag</div><div class="tv-kpi-v" id="tv-kpi-today">—</div><div class="tv-kpi-x" id="tv-kpi-today-x"></div></div>
      </div>

      <div class="tv-card tv-card-wide" id="tvm-card"></div>

      <div class="tv-card tv-card-wide">
        <div class="tv-card-head">
          <div class="tv-card-title">Mánaðarlegir tímar — verkstaðir</div>
          <div class="tv-card-sub">Stafl rofnir niður eftir verkstöðum · smelltu á litla kassann í toppinum til að fela</div>
        </div>
        <div class="tv-chart-box"><canvas id="tv-monthly"></canvas></div>
      </div>

      <div class="tv-grid-2">
        <div class="tv-card">
          <div class="tv-card-head">
            <div class="tv-card-title">Í dag — eftir verkstöðum</div>
            <div class="tv-card-sub" id="tv-today-date">—</div>
          </div>
          <div class="tv-chart-box tv-chart-donut"><canvas id="tv-today-project"></canvas></div>
        </div>
        <div class="tv-card">
          <div class="tv-card-head">
            <div class="tv-card-title">Í dag — eftir starfsmönnum</div>
            <div class="tv-card-sub">Klukkutímar</div>
          </div>
          <div class="tv-staff-list" id="tv-today-staff"></div>
        </div>
      </div>

      <div class="tv-card tv-card-wide">
        <div class="tv-card-head">
          <div class="tv-card-title">Vikulegir tímar — verkstaðir (síðustu 12 vikur)</div>
          <div class="tv-card-sub">Lína fyrir hvern topp-verkstað</div>
        </div>
        <div class="tv-chart-box"><canvas id="tv-weekly"></canvas></div>
      </div>

      <div class="tv-grid-2">
        <div class="tv-card">
          <div class="tv-card-head">
            <div class="tv-card-title">Topp verkstaðir</div>
            <div class="tv-card-sub">Tímar á ári · % af heildar</div>
          </div>
          <div class="tv-table-wrap"><table class="tv-table" id="tv-proj-table"></table></div>
        </div>
        <div class="tv-card">
          <div class="tv-card-head">
            <div class="tv-card-title">Topp starfsmenn</div>
            <div class="tv-card-sub">Tímar · dagar · meðaltal á dag</div>
          </div>
          <div class="tv-table-wrap"><table class="tv-table" id="tv-staff-table"></table></div>
        </div>
      </div>
    </div>
  `;
  bindEditButtons();
  tvDestroyCharts();

  const $year = document.getElementById('tv-year');
  const $refresh = document.getElementById('tv-refresh');
  const currentYear = new Date().getFullYear();
  let selectedYear = currentYear;
  // Populate year selector (last 3 years).
  for (let y = currentYear; y >= currentYear - 3; y--) {
    const opt = document.createElement('option');
    opt.value = String(y); opt.textContent = String(y);
    $year.appendChild(opt);
  }
  $year.value = String(selectedYear);
  tvMaster(selectedYear);                                                        // master-yfirlit (10.12.2026)
  $year.addEventListener('change', () => tvMaster(Number($year.value) || currentYear));

  async function load(force){
    const $tvm = document.getElementById('tv-meta');
    const farinn = () => !$tvm || !$tvm.isConnected;   // 16.12.2026 (villa #8): notandinn fór meðan beðið var
    $tvm.textContent = 'Sækir…';
    $refresh.disabled = true; $refresh.classList.add('loading');
    const cb = force ? ('&_=' + Date.now()) : '';
    const SIA = tvSia();
    const siaQ = (SIA.flokkar.length ? '&flokkar=' + encodeURIComponent(SIA.flokkar.join(',')) : '') + (SIA.starfsmadur ? '&starfsmadur=' + encodeURIComponent(SIA.starfsmadur) : '');
    try {
      const r = await fetch(`/api/timavera?year=${selectedYear}${siaQ}${cb}`);
      if (farinn()) return;
      if (!r.ok) {
        const e = await r.json().catch(()=>({error:'Villa'}));
        if (farinn()) return;
        document.getElementById('tv-meta').innerHTML = `<span style="color:var(--red)">Villa: ${escapeHtml(e.error||('HTTP '+r.status))}</span>`;
        return;
      }
      const data = await r.json();
      if (farinn()) return;
      renderAll(data);
    } catch(err) {
      if (farinn()) return;
      document.getElementById('tv-meta').innerHTML = `<span style="color:var(--red)">Villa: ${escapeHtml(err.message||String(err))}</span>`;
    } finally {
      $refresh.disabled = false; $refresh.classList.remove('loading');
    }
  }

  function renderAll(d){
    document.getElementById('tv-yr-label').textContent = d.year;
    const importedAt = d.last_import ? tvFormatTimestamp(d.last_import) : '—';
    const file = d.source_file ? ` · ${escapeHtml(d.source_file)}` : '';
    const _siad = tvSia(); const _erSiad = _siad.flokkar.length || _siad.starfsmadur;
    document.getElementById('tv-meta').innerHTML = `Síðast uppfært: ${escapeHtml(importedAt)}${file}` + (_erSiad ? ' · <b>síað</b> — flísar, gröf og töflur sýna aðeins úrvalið' : '');
    teiknaSiu(d);

    // KPIs
    document.getElementById('tv-kpi-total').textContent     = tvFormatHours(d.summary.total_hours);
    document.getElementById('tv-kpi-total-x').textContent   = `klst · ${d.summary.months_count} mán`;
    document.getElementById('tv-kpi-projects').textContent  = d.summary.active_projects;
    document.getElementById('tv-kpi-staff').textContent     = d.summary.active_staff;
    document.getElementById('tv-kpi-today').textContent     = tvFormatHours(d.summary.today_hours);
    document.getElementById('tv-kpi-today-x').textContent   = d.summary.today_date ? d.summary.today_date : '—';
    // 19.10.2026 (Agnar: „Í dag · 82,4 · 2026-10-16" á mánudegi): today_date er síðasti dagur með LOKUÐUM
    // færslum, ekki endilega í dag. Merkjum spjaldið og kortin tvö eftir því — talan er rétt, merkið var rangt.
    { const iDag = new Date().toISOString().slice(0, 10); const er = d.summary.today_date === iDag;
      const l = document.getElementById('tv-kpi-today').parentElement.querySelector('.tv-kpi-l');
      if (l) l.textContent = er ? 'Í dag' : 'Síðasti skráði dagur';
      document.querySelectorAll('.tv-card-title').forEach(t => { const m = /^(Í dag|Síðasti dagur)( — .*)$/.exec(t.textContent); if (m) t.textContent = (er ? 'Í dag' : 'Síðasti dagur') + m[2]; }); }

    // Today date label
    document.getElementById('tv-today-date').textContent = d.today.date ? d.today.date : '—';

    // Monthly chart (stacked bars)
    if (!window.Chart) { setTimeout(()=>renderAll(d), 300); return; }
    renderMonthly(d.monthly);
    renderTodayProject(d.today);
    renderTodayStaff(d.today);
    renderWeekly(d.weekly);
    renderProjTable(d.project_totals);
    renderStaffTable(d.staff_totals);
  }

  // Síuröndin (13.12.2026): ein flaga per flokk (klst ársins, ósíað), „Reikningshæft", starfsmaður, Hreinsa.
  function teiknaSiu(d){
    const el = document.getElementById('tv-sia'); const TF = window.BhTimaFlokkar;
    if (!el || !TF) { if (el) el.innerHTML = ''; return; }
    const S = tvSia(), fk = d.flokkar_klst || {}, emps = d.starfsmenn_allir || [];
    const sama = (a, b) => a.length === b.length && a.every(x => b.includes(x));
    const chip = (attr, on, l) => '<button type="button" class="tvm-chip' + (on ? ' on' : '') + '" ' + attr + '>' + l + '</button>';
    el.innerHTML = '<div class="tvm-bar" style="margin:0 0 12px">'
      + chip('data-tvs="allt"', !S.flokkar.length, 'Allt')
      + chip('data-tvs="reikn"', sama(S.flokkar, TF.REIKNINGSHAEFT), 'Reikningshæft')
      + TF.ROD.filter(k => fk[k] > 0 || S.flokkar.includes(k)).map(k => chip('data-tvs-f="' + k + '"', S.flokkar.includes(k), escapeHtml(TF.HEITI[k]) + ' (' + tvFormatHours(fk[k] || 0) + ')')).join('')
      + '<select data-tvs-emp class="tv-select" aria-label="Starfsmaður" style="margin-left:auto"><option value="">Allir starfsmenn (' + emps.length + ')</option>'
      + emps.map(n => '<option value="' + escapeAttr(n) + '"' + (n === S.starfsmadur ? ' selected' : '') + '>' + escapeHtml(n) + '</option>').join('') + '</select>'
      + ((S.flokkar.length || S.starfsmadur) ? '<button type="button" class="tvm-chip" data-tvs="hreinsa">Hreinsa</button>' : '')
      + '</div>';
    if (el.__tvs) return; el.__tvs = true;
    const breyta = n => { state.ui.timavera_sia = n; save(); load(false); tvMaster(selectedYear); };
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-tvs],[data-tvs-f]'); if (!b) return;
      const S2 = tvSia(), TF2 = window.BhTimaFlokkar;
      if (b.dataset.tvs === 'allt') return breyta({ flokkar: [], starfsmadur: S2.starfsmadur });
      if (b.dataset.tvs === 'reikn') return breyta({ flokkar: TF2.REIKNINGSHAEFT.slice(), starfsmadur: S2.starfsmadur });
      if (b.dataset.tvs === 'hreinsa') return breyta({ flokkar: [], starfsmadur: '' });
      const k = b.dataset.tvsF; const f = S2.flokkar.includes(k) ? S2.flokkar.filter(x => x !== k) : S2.flokkar.concat(k);
      breyta({ flokkar: f, starfsmadur: S2.starfsmadur });
    });
    el.addEventListener('change', e => { if (e.target.matches('[data-tvs-emp]')) breyta({ flokkar: tvSia().flokkar, starfsmadur: e.target.value }); });
  }

  function renderMonthly(m){
    const labels = m.monthLabels;
    const series = m.series.map((s, i) => ({
      label: s.project,
      data: s.data,
      backgroundColor: TV_COL(i),
      borderColor: TV_COL(i),
      borderWidth: 0,
      stack: 'all',
    }));
    if (m.other.some(v => v > 0)) {
      series.push({ label:'Annað', data:m.other, backgroundColor:tvResolve(TV_OTHER), borderColor:tvResolve(TV_OTHER), borderWidth:0, stack:'all' });
    }
    const ctx = document.getElementById('tv-monthly');
    if (_tvCharts.monthly) _tvCharts.monthly.destroy();
    _tvCharts.monthly = new Chart(ctx, {
      type: 'bar',
      data: { labels, datasets: series },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode:'index', intersect:false },
        plugins: {
          legend: { position:'bottom', labels:{ usePointStyle:true, pointStyle:'rectRounded', font:{size:11} } },
          tooltip: {
            backgroundColor:'var(--ink)', titleColor:'#fff', bodyColor:'var(--blue-bg)', padding:10, cornerRadius:8,
            callbacks: {
              label: c => `${c.dataset.label}: ${tvFormatHours(c.parsed.y)} klst`,
              footer: items => {
                const tot = items.reduce((a,i)=>a + i.parsed.y, 0);
                return `Samtals: ${tvFormatHours(tot)} klst`;
              }
            }
          },
        },
        scales: {
          x: { stacked:true, grid:{ display:false }, ticks:{ font:{size:11} } },
          y: { stacked:true, grid:{ color:'rgba(0,0,0,.06)' }, ticks:{ font:{size:11}, callback: v => tvFormatHours(v) } },
        },
      },
    });
  }

  function renderTodayProject(t){
    const labels = t.by_project.map(x => x.project);
    const data   = t.by_project.map(x => x.hours);
    const colors = labels.map((_, i) => TV_COL(i));
    const ctx = document.getElementById('tv-today-project');
    if (_tvCharts.todayProj) _tvCharts.todayProj.destroy();
    _tvCharts.todayProj = new Chart(ctx, {
      type: 'doughnut',
      data: { labels, datasets: [{ data, backgroundColor:colors, borderColor:'#fff', borderWidth:2 }] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '60%',
        plugins: {
          legend: { position:'right', labels:{ usePointStyle:true, font:{size:11}, padding:10 } },
          tooltip: {
            backgroundColor:'var(--ink)', titleColor:'#fff', bodyColor:'var(--blue-bg)', padding:10, cornerRadius:8,
            callbacks: {
              label: c => `${c.label}: ${tvFormatHours(c.parsed)} klst`,
            },
          },
        },
      },
    });
  }

  function renderTodayStaff(t){
    const $el = document.getElementById('tv-today-staff');
    if (!t.by_staff.length) { $el.innerHTML = '<div class="empty" style="margin:0">Engin skráning í dag.</div>'; return; }
    const max = t.by_staff[0].hours || 1;
    $el.innerHTML = t.by_staff.map((s, i) => `
      <div class="tv-staff-row">
        <div class="tv-staff-name">${escapeHtml(s.employee)}</div>
        <div class="tv-staff-bar"><div class="tv-staff-fill" style="width:${(s.hours/max*100).toFixed(0)}%;background:${TV_PALETTE[i % TV_PALETTE.length]}"></div></div>
        <div class="tv-staff-val">${tvFormatHours(s.hours)}</div>
      </div>
    `).join('');
  }

  function renderWeekly(w){
    const labels = w.weekLabels;
    const series = w.series.map((s, i) => ({
      label: s.project,
      data: s.data,
      borderColor: TV_COL(i),
      backgroundColor: tvAlpha(TV_COL(i), '20'),
      borderWidth: 2,
      tension: 0.3,
      pointRadius: 3,
      pointHoverRadius: 5,
      fill: false,
    }));
    const ctx = document.getElementById('tv-weekly');
    if (_tvCharts.weekly) _tvCharts.weekly.destroy();
    _tvCharts.weekly = new Chart(ctx, {
      type: 'line',
      data: { labels, datasets: series },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode:'index', intersect:false },
        plugins: {
          legend: { position:'bottom', labels:{ usePointStyle:true, font:{size:11} } },
          tooltip: {
            backgroundColor:'var(--ink)', titleColor:'#fff', bodyColor:'var(--blue-bg)', padding:10, cornerRadius:8,
            callbacks: { label: c => `${c.dataset.label}: ${tvFormatHours(c.parsed.y)} klst` },
          },
        },
        scales: {
          x: { grid:{ display:false }, ticks:{ font:{size:11} } },
          y: { grid:{ color:'rgba(0,0,0,.06)' }, ticks:{ font:{size:11}, callback: v => tvFormatHours(v) }, beginAtZero:true },
        },
      },
    });
  }

  function renderProjTable(rows){
    const top = rows.slice(0, 15);
    const html = `
      <thead><tr><th>#</th><th>Verkstaður</th><th class="tv-num">Tímar</th><th class="tv-num">Hlutfall</th></tr></thead>
      <tbody>
        ${top.map((p,i)=>`
          <tr>
            <td class="tv-rank">${i+1}</td>
            <td class="tv-trunc" title="${escapeAttr(p.project)}">${escapeHtml(p.project)}</td>
            <td class="tv-num">${tvFormatHours(p.hours)}</td>
            <td class="tv-num"><span class="tv-pct" style="--p:${p.share}">${p.share.toFixed(1)}%</span></td>
          </tr>`).join('')}
      </tbody>`;
    document.getElementById('tv-proj-table').innerHTML = html;
  }

  function renderStaffTable(rows){
    const top = rows.slice(0, 15);
    const html = `
      <thead><tr><th>#</th><th>Starfsmaður</th><th class="tv-num">Tímar</th><th class="tv-num">Dagar</th><th class="tv-num">Meðaltal</th></tr></thead>
      <tbody>
        ${top.map((s,i)=>`
          <tr>
            <td class="tv-rank">${i+1}</td>
            <td>${escapeHtml(s.employee)}</td>
            <td class="tv-num">${tvFormatHours(s.hours)}</td>
            <td class="tv-num">${s.days}</td>
            <td class="tv-num">${s.avg.toFixed(1)}</td>
          </tr>`).join('')}
      </tbody>`;
    document.getElementById('tv-staff-table').innerHTML = html;
  }

  $year.addEventListener('change', e => { selectedYear = parseInt(e.target.value, 10); load(false); });
  $refresh.addEventListener('click', () => load(true));

  load(false);
}
