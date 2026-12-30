/* hub/renderReikningagerd.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderReikningagerd

function renderReikningagerd(t){
  $view.innerHTML = `
    <div class="rg-wrap">
      <div class="rg-header">
        <div>
          <h1 class="rg-h1">Reikningagerð <span class="rg-sub" id="rg-meta">Sækir…</span></h1>
        </div>
        <div class="rg-controls">
          <select id="rg-window" class="tv-select">
            <option value="8" selected>Síðustu 8 mánuðir</option>
            <option value="6">Síðustu 6 mánuðir</option>
            <option value="12">Síðustu 12 mánuðir</option>
            <option value="ytd">Á þessu ári</option>
          </select>
          <button id="rg-refresh" class="tv-btn" type="button">
            <span class="tv-refresh-icon">↻</span> Sækja
          </button>
        </div>
      </div>

      <div class="rg-toolbar">
        <a class="rg-tool" href="${RG_PAYDAY_URL}" target="_blank" rel="noopener">
          <span class="rg-tool-icon">💳</span> Payday
        </a>
        <a class="rg-tool" href="${RG_LB_URL}" target="_blank" rel="noopener">
          <span class="rg-tool-icon">🏦</span> Landsbankinn (CSV)
        </a>
        <a class="rg-tool" href="${RG_AJOUR_URL}" target="_blank" rel="noopener">
          <span class="rg-tool-icon">🏗</span> Ajour
        </a>
        <a class="rg-tool" href="https://mail.google.com/mail/?authuser=bokhald@brunaholf.is" target="_blank" rel="noopener">
          <span class="rg-tool-icon">📧</span> bokhald@brunaholf.is
        </a>
        <a class="rg-tool" href="${RG_TIMAVERA_URL}" target="_blank" rel="noopener">
          <span class="rg-tool-icon">⏱</span> Tímavera
        </a>
        <a class="rg-tool" href="${RG_TEKJUR_URL}" target="_blank" rel="noopener">
          <span class="rg-tool-icon">📊</span> Tekjur sheet
        </a>
      </div>

      <div class="rg-kpis">
        <div class="rg-kpi"><div class="rg-kpi-l">Verkstaðir á tímabilinu</div><div class="rg-kpi-v" id="rg-k-count">—</div><div class="rg-kpi-x" id="rg-k-count-sub">—</div></div>
        <div class="rg-kpi rg-kpi-warn"><div class="rg-kpi-l">Tímar án reiknings</div><div class="rg-kpi-v" id="rg-k-no-inv">—</div><div class="rg-kpi-x">verkstaðir með klst og engan reikning</div></div>
        <div class="rg-kpi"><div class="rg-kpi-l">Reikningar (m. vsk)</div><div class="rg-kpi-v" id="rg-k-inv">—</div><div class="rg-kpi-x" id="rg-k-inv-sub">—</div></div>
        <div class="rg-kpi rg-kpi-warn"><div class="rg-kpi-l">Skuld eftir leiðr.</div><div class="rg-kpi-v" id="rg-k-unpaid">—</div><div class="rg-kpi-x">eftir retention + bank match</div></div>
      </div>

      <!-- Data freshness strip: when each source was last imported -->
      <div class="rg-sources" id="rg-sources">Sækir gagnasamantekt…</div>

      <!-- Revenue forecast banner: total of invoice_drafts (klst × rate × vsk that hasn't been billed yet) -->
      <div class="rg-forecast" id="rg-forecast">
        <div class="rg-forecast-head">
          <div>
            <div class="rg-forecast-title">Spá um tekjur úr óbilluðum tímum</div>
            <div class="rg-forecast-sub">Klst úr Tímavera × verðtaxti × 24% vsk — sjá hvernig reiknað er með því að smella á línu</div>
          </div>
          <button type="button" class="rg-tool" id="rg-forecast-toggle">Sýna sundurliðun ▾</button>
        </div>
        <div class="rg-forecast-totals">
          <div class="rg-fc-cell rg-fc-overdue"><div class="rg-fc-l">⏰ Yfir gjalddaga</div><div class="rg-fc-v" id="rg-fc-overdue-v">—</div><div class="rg-fc-x" id="rg-fc-overdue-n">—</div></div>
          <div class="rg-fc-cell rg-fc-draft"><div class="rg-fc-l">📅 Yfirstandandi (drög)</div><div class="rg-fc-v" id="rg-fc-draft-v">—</div><div class="rg-fc-x" id="rg-fc-draft-n">—</div></div>
          <div class="rg-fc-cell rg-fc-total"><div class="rg-fc-l">Samtals óbillað</div><div class="rg-fc-v" id="rg-fc-total-v">—</div><div class="rg-fc-x">spá m. vsk</div></div>
        </div>
        <div class="rg-forecast-list" id="rg-forecast-list" hidden></div>
      </div>

      <div id="rg-grid-host"></div>
    </div>
  `;
  bindEditButtons();

  const $win = document.getElementById('rg-window');
  const $refresh = document.getElementById('rg-refresh');
  const $host = document.getElementById('rg-grid-host');
  let lastData = null;

  // Gögnin í „rei"-merkinguna. Nótan á drögunum er vinnunóta (oft með reikningsnúmeri sem flokkunin les), svo merkingin skrifar aðeins nótu
  // þegar VITAÐ er að engin drög séu til (30.12.2026). drog = undefined: drögin náðust ekki.
  function rgReiGogn(worksite, work_month, status, drog){
    const ut = { worksite_name: worksite, work_month, status, updated_by: 'rg-grid-toggle' };
    if (Array.isArray(drog) && !drog.some(d => d.worksite_name === worksite && d.work_month === work_month))
      ut.notes = status === 'invoiced'
        ? 'Merkt sem rukkað handvirkt í Reikningagerð (bundlað í annan reikning eða sent of seint)'
        : 'Aftekið handvirkt merkingu';
    return ut;
  }
  function setMeta(s){
    const el = document.getElementById('rg-meta');
    if(el) el.textContent = s;
  }

  async function load(){
    setMeta('Sækir…');
    if($refresh){ $refresh.disabled = true; $refresh.classList.add('loading'); }
    try{
      const [r, drR, efR, pgR, rdR, ubR, adR] = await Promise.all([
        cachedFetch('/api/worksites?year=combined'),
        cachedFetch('/api/invoice-drafts?status=invoiced').catch(() => null),
        cachedFetch('/api/efnislisti-docs').catch(() => null),
        cachedFetch('/api/pricing-guide').catch(() => null),
        cachedFetch('/api/redder-invoices').catch(() => null),
        cachedFetch('/api/unbilled-hours').catch(() => null),
        cachedFetch('/api/invoice-drafts').catch(() => null),   // öll drög: síðasti taxti verks utan Verðskrár (rgRateFor)
      ]);
      // Build pricing_guide map → window-global so rgRateFor() can read it
      if (pgR && pgR.ok) {
        const { rows } = await pgR.json();
        window.__rgPricingGuide = {};
        for (const row of (rows||[])) {
          window.__rgPricingGuide[row.worksite_name] = row;
        }
      }
      if (adR && adR.ok) window.__rgDrog = (await adR.json()).rows || [];
      if(!r.ok) throw new Error('HTTP '+r.status);
      lastData = await r.json();
      // Build worksite → unbilled klst (running balance shown in last column)
      lastData.unbilled = {};
      if (ubR && ubR.ok) {
        const { rows } = await ubR.json();
        for (const x of (rows||[])) lastData.unbilled[x.worksite] = x.unbilled_hours;
      }
      // Build (worksite, month) → total Redder material cost (recharged onto invoice)
      lastData.efni_total = {};
      if (rdR && rdR.ok) {
        const { summary } = await rdR.json();
        for (const g of (summary?.by_worksite_month||[])) {
          lastData.efni_total[`${g.worksite}|${g.month}`] = g.total_m_vsk;
        }
      }
      // Build a map of (worksite, month) → manually billed
      lastData.manual_billed = {};
      if (drR && drR.ok) {
        const { rows } = await drR.json();
        for (const row of (rows||[])) {
          if (row.status === 'invoiced') {
            lastData.manual_billed[`${row.worksite_name}|${row.work_month}`] = true;
          }
        }
      }
      // Build a map of (worksite, month) → efnislisti drive file URL
      lastData.efnislisti = {};
      if (efR && efR.ok) {
        const { rows } = await efR.json();
        for (const row of (rows||[])) {
          if (row.doc_type === 'invoice') continue;  // invoices have their own slot in Vinnubók
          if (row.doc_type === 'innra') continue;    // 🔒 innra viðhengi — ekki kúnna-skjal
          const k = `${row.worksite_name}|${row.work_month}`;
          if (!lastData.efnislisti[k]) lastData.efnislisti[k] = [];
          lastData.efnislisti[k].push({ id: row.drive_file_id, title: row.title, url: row.public_url || null });
        }
      }
      // Bail out if a tab switch destroyed our DOM while the fetch was in flight
      if(!document.getElementById('rg-grid-host')) return;
      render();
      setMeta(`Uppfært ${new Date(lastData.generated_at).toLocaleTimeString('is-IS')} · ${lastData.summary.total_worksites} verkstaðir`);
    }catch(e){
      setMeta('Villa: '+(e.message||e));
    }finally{
      if($refresh){ $refresh.disabled = false; $refresh.classList.remove('loading'); }
    }
  }

  function buildMonthList(winVal = $win.value){
    const today = new Date();
    const out = [];
    if(winVal === 'ytd'){
      for(let m=0; m<=today.getMonth(); m++){
        out.push(`${today.getFullYear()}-${String(m+1).padStart(2,'0')}`);
      }
    } else {
      const n = parseInt(winVal, 10) || 8;
      for(let i=n-1; i>=0; i--){
        const d = new Date(today.getFullYear(), today.getMonth()-i, 1);
        out.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
      }
    }
    return out;
  }

  function monthLabel(ym){
    const [y,m] = ym.split('-');
    const names = ['Jan','Feb','Mar','Apr','Maí','Jún','Júl','Ágú','Sep','Okt','Nóv','Des'];
    return `${names[parseInt(m,10)-1]} ${y.slice(2)}`;
  }

  // Mánuðirnir í valinu eru reiknaðir úr sama lista og dálkahausarnir (24.12.2026: þar stóð fast „Okt–Maí"). Gildin (value) eru óbreytt.
  for(const o of $win.options){
    const m = buildMonthList(o.value), fra = monthLabel(m[0]), til = monthLabel(m[m.length-1]);
    o.textContent = `${o.textContent.trim()} (${fra === til ? fra : fra + '–' + til})`;
  }

  function bucketInvoicesByMonth(invoices){
    const out = {};
    for(const inv of (invoices||[])){
      if(!inv.gjalddagi) continue;
      const ym = String(inv.gjalddagi).slice(0,7);
      if(!out[ym]) out[ym] = { amount:0, count:0, anyPaid:false, allPaid:true, anyOpen:false };
      const amt = Number(inv.amount||0);
      out[ym].amount += amt;
      out[ym].count += 1;
      const paid = (/greidd|greitt/i.test(inv.status||'') && !/[óo]grei/i.test(inv.status||'')) || inv.greidsla_date;   // „Ógreidd" inniheldur „greidd"
      if(paid) out[ym].anyPaid = true; else out[ym].allPaid = false;
      if(/ógreidd|ógreitt|vanskil/i.test(inv.status||'')) out[ym].anyOpen = true;
    }
    return out;
  }

  function sourceIcon(project, hours, hasInvoices){
    if(RG_GATA_VERKEFNI.has(project) || /landsspítal|landsspital|nlsh|heklu|dalvegur 30/i.test(project)){
      return { icon:'🏗', cls:'rg-src-aj', title:'Ajour-byggt (Gata verkefni)' };
    }
    if(hours > 0){
      return { icon:'⏱', cls:'rg-src-tv', title:'Tímavera-byggt' };
    }
    return { icon:'💰', cls:'rg-src-fx', title:'Fast verð / annað' };
  }

  function isGata(project){
    return RG_GATA_VERKEFNI.has(project) || /landsspítal|landsspital|nlsh|^heklu/i.test(project);
  }

  function fmtIsk(n){ return n ? Math.round(n).toLocaleString('is-IS') : ''; }

  function rowLinks(w, months, invByMonth){
    const drive = w.status?.drive_folder_url || '';
    const project = w.project;
    const gmail = `https://mail.google.com/mail/u/0/?authuser=bokhald@brunaholf.is#search/${encodeURIComponent(project)}`;
    const gata = isGata(project);
    const projAttr = escapeAttr(project);
    const customer = (w.mapped_customers||[])[0] || '';
    const rates = rgRateFor(project, w.monthly);
    // Build /reikningur deep link with most-recent month-with-hours-but-no-invoice
    let efnisMonth = '', efnisHours = 0;
    for(let i = months.length-1; i >= 0; i--){
      const ym = months[i];
      const hr = (w.monthly||{})[ym] || 0;
      if(hr > 0 && !invByMonth[ym]){ efnisMonth = ym; efnisHours = hr; break; }
    }
    if(!efnisMonth && months.length){
      efnisMonth = months[months.length-1];
      efnisHours = (w.monthly||{})[efnisMonth] || 0;
    }
    const efnisUrl = `/reikningur?worksite=${encodeURIComponent(project)}&customer=${encodeURIComponent(customer)}&month=${encodeURIComponent(efnisMonth)}&dv_hours=${efnisHours.toFixed(2)}&dv_rate=${rates.dv}&ev_rate=${rates.ev}`;
    return `
      <a class="rg-link rg-link-pill" href="${efnisUrl}" target="_blank" rel="noopener" title="Opna Efnislista fyrir ${efnisMonth || 'nýjasta mánuð'}">📝</a>
      <button type="button" class="rg-link rg-link-btn" data-rg-calc="${projAttr}" title="Reikna næsta reikning">🧾</button>
      <a class="rg-link ${drive?'':'rg-link-empty'}" href="${escapeHtml(drive||'#')}" target="_blank" rel="noopener" title="Drive mappa">📁</a>
      <a class="rg-link" href="${gata?RG_AJOUR_URL:RG_TIMAVERA_URL}" target="_blank" rel="noopener" title="${gata?'Opna Ajour':'Opna Tímavera'}">${gata?'🏗':'⏱'}</a>
      <a class="rg-link" href="${RG_PAYDAY_URL}" target="_blank" rel="noopener" title="Opna Payday">💳</a>
      <a class="rg-link" href="${gmail}" target="_blank" rel="noopener" title="Leita í bokhald inbox">📧</a>
      <button type="button" class="rg-link rg-link-btn" data-rg-hide="${projAttr}" title="Fela verkstaðinn">👁</button>
    `;
  }

  // Hidden-project list lives in app state so it persists across devices
  function rgHidden(){
    state.ui = state.ui || {};
    if(!Array.isArray(state.ui.rg_hidden)) state.ui.rg_hidden = [];
    return state.ui.rg_hidden;
  }
  function rgHideProject(name){
    const arr = rgHidden();
    if(!arr.includes(name)){ arr.push(name); save(); render(); }
  }
  function rgUnhideAll(){
    state.ui.rg_hidden = []; save(); render();
  }

  function render(){
    if(!lastData){ $host.innerHTML = ''; return; }
    const months = buildMonthList();
    const hidden = new Set(rgHidden());
    const allSites = (lastData.worksites||[]).filter(w => {
      // skip noise buckets
      if(/almennt|veikindi|sick|work at home|kaffi|fundir/i.test(w.project)) return false;
      // only show sites with activity in window OR with invoices/skuldir
      const hasMonthHours = months.some(ym => (w.monthly||{})[ym] > 0);
      const invByMonth = bucketInvoicesByMonth(w.invoices);
      const hasMonthInv = months.some(ym => invByMonth[ym]);
      return hasMonthHours || hasMonthInv || (w.invoice_unpaid||0) > 0;
    });
    const hiddenInWindow = allSites.filter(w => hidden.has(w.project)).length;
    const sites = allSites.filter(w => !hidden.has(w.project));

    // split: regular (Tímavera) vs Gata verkefni
    const regular = sites.filter(w => !isGata(w.project));
    const gata    = sites.filter(w =>  isGata(w.project));

    // sort each block by hours desc
    regular.sort((a,b) => (b.hours||0) - (a.hours||0));
    gata.sort((a,b) => (b.hours||0) - (a.hours||0));

    // monthly totals across all visible sites
    const monthlyTotals = months.map(ym => {
      let sum = 0;
      for(const w of sites){
        const inv = bucketInvoicesByMonth(w.invoices)[ym];
        sum += inv?.amount || 0;
      }
      return sum;
    });

    const rowHtml = (w) => {
      const src = sourceIcon(w.project, w.hours||0, (w.invoice_count||0) > 0);
      const invByMonth = bucketInvoicesByMonth(w.invoices);
      const cust = (w.mapped_customers||[])[0] || '';
      const skuldir = w.invoice_unpaid || 0;
      const driveUrl = w.status?.drive_folder_url || '';

      return `
        <tr class="${isGata(w.project)?'rg-row-gata':''}">
          <td class="rg-col-drive">
            ${driveUrl
              ? `<a class="rg-drive" href="${escapeHtml(driveUrl)}" target="_blank" rel="noopener" title="Drive mappa">📁</a>`
              : `<span class="rg-drive rg-drive-empty" title="Engin Drive mappa">📁</span>`}
          </td>
          <td class="rg-col-src ${src.cls}" title="${src.title}">${src.icon}</td>
          <td class="rg-col-name"><button type="button" class="rg-name-link" data-rg-wc="${escapeAttr(w.project)}" title="Opna verkstöð / Workcenter">${escapeHtml(w.project)}</button><span class="rg-name-sub">${(w.hours||0).toFixed(0)} klst · ${(w.ajour_registrations||0)} skr.</span></td>
          <td class="rg-col-cust">${escapeHtml(cust)}</td>
          <td class="rg-col-skuldir">${fmtIsk(skuldir)}</td>
          ${months.map(ym => {
            const inv = invByMonth[ym];
            const amt = inv?.amount || 0;
            const rei = !!inv;
            const greitt = !!(inv && inv.allPaid && !inv.anyOpen);
            const monthHours = (w.monthly||{})[ym] || 0;
            // Highlight: hours logged this month but no invoice yet → needs invoicing
            const isAjour = isGata(w.project);
            const needsBill = monthHours > 0 && !rei && !isAjour;
            const cellCls = inv?.anyOpen ? ' rg-attn' : (needsBill ? ' rg-needs-bill' : '');
            // Always show hours when present, plus a rough kr estimate (hours × rate × 1.24)
            // so even months without an invoice surface their value at a glance.
            const rates = rgRateFor(w.project, w.monthly);
            const rateSource = (window.__rgPricingGuide||{})[w.project] ? 'pricing_guide' : (RG_RATES[w.project] ? 'hardcoded' : 'default');
            const estKr = !isAjour ? Math.round(monthHours * rates.dv * 1.24) : 0;
            const hoursLabel = !isAjour && monthHours > 0
              ? `<span class="rg-month-hrs" title="Tímavera klst · taxti ${rates.dv} kr/klst (${rateSource}) · áætluð: ${monthHours.toFixed(1)} × ${rates.dv} × 1.24 = ${fmtIsk(estKr)} kr m.vsk">${monthHours.toFixed(0)}t<span class="rg-month-est">≈${fmtIsk(estKr)}</span></span>`
              : '';
            const amtLabel = amt
              ? `<span class="rg-month-kr">${fmtIsk(amt)}</span>`
              : (hoursLabel ? '' : '<span class="rg-zero">–</span>');
            const cellInner = `${hoursLabel}${hoursLabel && amtLabel ? '<br>' : ''}${amtLabel}`;
            // Check if user has manually marked this month as billed (via override in invoice_drafts)
            const manualBilled = (lastData.manual_billed||{})[`${w.project}|${ym}`];
            const billedCls = manualBilled ? ' rg-billed-manual' : '';
            // Efnislisti docs linked for this (worksite, month) — show 📎 link to the first one
            const efDocs = (lastData.efnislisti||{})[`${w.project}|${ym}`] || [];
            const efLink = efDocs.length
              ? `<a class="rg-month-doc" href="${escapeAttr(bhDocUrl(efDocs[0]))}" target="_blank" rel="noopener" title="Efnislisti: ${escapeAttr(efDocs[0].title)}${efDocs.length>1?' (+'+(efDocs.length-1)+' fleiri)':''}" onclick="event.stopPropagation()">📎</a>`
              : '';
            // Redder material cost for this (worksite, month) — recharged onto customer invoice
            const efniKr = (lastData.efni_total||{})[`${w.project}|${ym}`] || 0;
            const efniLine = efniKr > 0
              ? `<div class="rg-month-efni" title="Efni úr Redder · smelltu til að breyta verðum"><button type="button" class="rg-efni-btn" data-rg-efni="${escapeAttr(w.project)}|${ym}">📦 ${fmtIsk(efniKr)}</button></div>`
              : '';
            return `
              <td class="rg-month${needsBill && !manualBilled?' rg-month-needs':''}${billedCls}" title="${needsBill?(monthHours.toFixed(1)+' klst skráðar — enginn reikningur'):''}">
                <div class="rg-month-amt ${cellCls}">${cellInner}</div>
                ${efniLine}
                <div class="rg-cb-row">
                  ${efLink}
                  <span class="rg-cb rg-cb-clickable ${rei||manualBilled?'rg-cb-ok':'rg-cb-no'}" data-rg-toggle-rei="${escapeAttr(w.project)}|${ym}" title="Smelltu til að merkja sem rukkað (bundlað í annan reikning eða sent of seint)">${rei||manualBilled?'☑':'☐'} rei</span>
                  <span class="rg-cb ${greitt?'rg-cb-ok':'rg-cb-no'}" title="${greitt?'Greitt':'Ógreitt'}">${greitt?'☑':'☐'} gr</span>
                </div>
              </td>`;
          }).join('')}
          <td class="rg-col-balance ${(lastData.unbilled||{})[w.project] > 0 && !isGata(w.project) ? 'rg-balance-unbilled' : ''}">${(() => {
            if (isGata(w.project)) return '<span class="rg-zero" title="Gata verkefni: rukkast eftir Ajour stakar, ekki Tímavera klst">⊘</span>';
            const ub = (lastData.unbilled||{})[w.project];
            if (ub == null) return '<span class="rg-zero">—</span>';
            const sign = ub > 0 ? '+' : '';
            return `${sign}${ub.toFixed(0)}t`;
          })()}</td>
          <td class="rg-col-links">${rowLinks(w, months, invByMonth)}</td>
        </tr>
      `;
    };

    const hiddenBar = hiddenInWindow
      ? `<div class="rg-hidden-bar">${hiddenInWindow} verkstaðir faldir <button type="button" id="rg-unhide-all" class="rg-tool" style="margin-left:8px">↻ Sýna aftur</button></div>`
      : '';

    const html = `
      ${hiddenBar}
      <table class="rg-grid">
        <thead>
          <tr>
            <th class="rg-col-drive"></th>
            <th class="rg-col-src"></th>
            <th class="rg-col-name">Verkstaður</th>
            <th class="rg-col-cust">Viðskiptavinur</th>
            <th class="rg-col-skuldir">Skuld</th>
            ${months.map(ym => `<th class="rg-month">${monthLabel(ym)}</th>`).join('')}
            <th class="rg-col-balance" title="Klst skráðar mínus áætl. rukkaðar (Tímavera − [reikningur − efni] / taxti)">Eftirst. klst</th>
            <th class="rg-col-links"></th>
          </tr>
        </thead>
        <tbody>
          ${regular.map(rowHtml).join('')}
          ${gata.length ? `<tr class="rg-section-row"><td colspan="${6+months.length+1}">Gata verkefni · Ajour</td></tr>` : ''}
          ${gata.map(rowHtml).join('')}
          <tr class="rg-totals-row">
            <td colspan="5" style="text-align:right">Samtals</td>
            ${monthlyTotals.map(t => `<td class="rg-month"><div class="rg-month-amt">${fmtIsk(t)}</div></td>`).join('')}
            <td></td>
          </tr>
        </tbody>
      </table>
    `;
    $host.innerHTML = html;

    // Wire hide/unhide + calculator buttons after innerHTML reset
    $host.querySelectorAll('[data-rg-hide]').forEach(b => {
      b.onclick = () => rgHideProject(b.dataset.rgHide);
    });
    $host.querySelectorAll('[data-rg-calc]').forEach(b => {
      b.onclick = () => rgOpenCalculator(b.dataset.rgCalc, allSites, months);
    });
    $host.querySelectorAll('[data-rg-wc]').forEach(b => {
      b.onclick = () => rgOpenWorkcenter(b.dataset.rgWc, allSites, months);
    });
    // Click on the 📦 efni button → open Redder-invoices editor for (worksite, month)
    $host.querySelectorAll('[data-rg-efni]').forEach(b => {
      b.onclick = () => {
        const [worksite, month] = b.dataset.rgEfni.split('|');
        rgOpenEfniEditor(worksite, month);
      };
    });
    // Click on the "rei" chip → mark month as manually billed (bundled / late-issue case)
    $host.querySelectorAll('[data-rg-toggle-rei]').forEach(b => {
      b.onclick = async () => {
        const [worksite, work_month] = b.dataset.rgToggleRei.split('|');
        const key = `${worksite}|${work_month}`;
        lastData.manual_billed = lastData.manual_billed || {};
        const currentlyBilled = !!lastData.manual_billed[key];
        const newStatus = currentlyBilled ? 'overdue' : 'invoiced';
        lastData.manual_billed[key] = !currentlyBilled;  // optimistic
        render();
        try {
          const r = await fetch('/api/invoice-drafts', {
            method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify(rgReiGogn(worksite, work_month, newStatus, window.__rgDrog)),
          });
          if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'HTTP ' + r.status);
        } catch(e) {
          // revert on error
          lastData.manual_billed[key] = currentlyBilled;
          render();
          alert('Merkingin vistaðist ekki (' + worksite + ' ' + work_month + '): ' + (e.message || e));
        }
      };
    });
    const $unhide = document.getElementById('rg-unhide-all');
    if($unhide) $unhide.onclick = rgUnhideAll;

    // KPIs
    document.getElementById('rg-k-count').textContent = sites.length;
    document.getElementById('rg-k-count-sub').textContent = `${regular.length} Tímavera · ${gata.length} Gata`;
    // 24.12.2026: hver reikningur einu sinni (sami reikningur getur hangið á fleiri en einum verkstað greiðandans); ógreitt = sama tala og Skuldunautar.
    document.getElementById('rg-k-no-inv').textContent = sites.filter(w => w.an_reiknings).length;
    const einstakir = new Map();
    for (const w of sites) for (const i of (w.invoices||[])) if (!i.annad_ar) einstakir.set(i.id, i);
    const texti = (id, haus, undir) => { const k = document.getElementById(id).parentElement; k.querySelector('.rg-kpi-l').textContent = haus; if (undir) k.querySelector('.rg-kpi-x').textContent = undir; };
    texti('rg-k-inv', 'Reikningar (án vsk)');
    document.getElementById('rg-k-inv').textContent = fmtIsk([...einstakir.values()].reduce((a,i) => a + (i.amount||0), 0));
    document.getElementById('rg-k-inv-sub').textContent = `${einstakir.size} reikningar`;
    texti('rg-k-unpaid', 'Ógreitt (með vsk)', 'öll verk og öll ár · sama tala og Skuldunautar');
    document.getElementById('rg-k-unpaid').textContent = fmtIsk((lastData.summary||{}).total_unpaid_m_vsk||0);
  }

  // expose for the calculator modal to use later
  window.__rgRender = render;

  $refresh.addEventListener('click', () => {
    clearDataCache();
    load();
    loadDataSources();
    loadForecast();
  });
  $win.addEventListener('change', () => { if(lastData) render(); });
  load();

  // Data freshness strip
  loadDataSources();
  // Forecast banner — fetch invoice_drafts and render summary + expandable breakdown
  loadForecast();
  document.getElementById('rg-forecast-toggle').onclick = () => {
    const $list = document.getElementById('rg-forecast-list');
    const $btn  = document.getElementById('rg-forecast-toggle');
    const hidden = $list.hasAttribute('hidden');
    if(hidden){ $list.removeAttribute('hidden'); $btn.textContent = 'Fela sundurliðun ▴'; }
    else      { $list.setAttribute('hidden',''); $btn.textContent = 'Sýna sundurliðun ▾'; }
  };
}
