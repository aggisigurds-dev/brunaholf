/* hub/renderYfirlit.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderYfirlit

function renderYfirlit(t){
  // ----- pull stats from state -----
  const checklistTabs = state.tabs.filter(x=>Array.isArray(x.checklist));
  const allTodos = checklistTabs.flatMap(t=>t.checklist||[]);
  const todosOpen = allTodos.filter(x=>!x.done).length;
  const nuna = new Date(), manNafn = YF_MAN[nuna.getMonth()];
  const epWired = !!state.ui.appsScriptUrl;

  // ----- HERO: greeting + key stat -----
  // Pick a greeting based on the local time of day.
  const hr = new Date().getHours();
  const greet =
    hr < 5  ? 'Góða nótt' :
    hr < 12 ? 'Góðan daginn' :
    hr < 18 ? 'Góðan dag' :
              'Gott kvöld';
  const dateLine = new Date().toLocaleDateString('is-IS',
    {weekday:'long', day:'numeric', month:'long', year:'numeric'});
  const heroHtml = `
    <div class="yf-hero">
      <div class="greet">
        <div class="eyebrow">${escapeHtml(dateLine)}</div>
        <div class="headline">${greet}, <em>Aggi</em></div>
        <div class="sub">${todosOpen} verkefni opin · drög að reikningum í ${manNafn}: <span id="yf-drog-n">…</span> · <span id="yf-uttektir-t">úttektir sem bíða</span>: <span id="yf-uttektir-n">…</span></div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Mæting í vinnu — núna</div>
        <div class="stat-num" id="yf-maett">·</div>
        <div class="stat-sub" id="yf-maett-sub">les úr Tímavera…</div>
      </div>
    </div>`;

  // ----- BAND · live state (mæting + kerfisstaða) -----
  const todayBand = `
    <div class="section-head">
      <span class="num">04</span>
      <span class="title">Í dag</span>
      <span class="rule"></span>
      <span class="meta">live state · neðar = greining</span>
    </div>
    <div class="yf-band">
      <div class="panel">
        <h3>Mæting í dag <span class="badge" id="yf-maett-badge">live</span></h3>
        <div id="yf-maeting-list"><div class="empty" style="padding:14px">Sæki…</div></div>
      </div>
      <div class="panel">
        <h3>Kerfisstaða</h3>
        <div style="display:flex;flex-direction:column;gap:8px;font-size:13px">
          <div style="display:flex;justify-content:space-between"><span>Apps Script tenging</span>
            <span style="color:${epWired?'var(--green)':'var(--gold-800)'};font-weight:700">${epWired?'✓ Tengt':'⚠ Ekki stillt'}</span></div>
          <div style="display:flex;justify-content:space-between"><span>Tímavera scraper</span><span id="yf-kerfis-cron" style="color:var(--muted);font-weight:700">? sæki…</span></div>
          <div style="display:flex;justify-content:space-between"><span>Póstur í kerfið</span><span id="yf-kerfis-postur" style="color:var(--muted);font-weight:700">? sæki…</span></div>
          <div style="display:flex;justify-content:space-between"><span>Ajour skráningar</span><span id="yf-kerfis-ajour" style="color:var(--muted);font-weight:700">? sæki…</span></div>
        </div>
      </div>
    </div>`;

  // ----- BAND 3 · next steps (todos + drög mánaðarins) -----
  const topTodos = allTodos.filter(x=>!x.done).slice(0,6);
  const nextStepsBand = `
    <div class="section-head">
      <span class="num">01</span>
      <span class="title">Næstu skref</span>
      <span class="rule"></span>
      <span class="meta">það sem ég þarf að gera</span>
    </div>
    <div class="yf-band">
      ${topTodos.length ? `
        <div class="panel">
          <h3>Næstu verkefni <span style="font-size:11px;color:var(--muted);font-weight:500;letter-spacing:.02em">${topTodos.length} af ${todosOpen}</span></h3>
          <div class="yf-list">
            ${topTodos.map(it=>`
              <div class="yf-list-item">
                <span class="dot"></span>
                <span class="txt">${escapeHtml(it.text||'')}</span>
                ${it.group?`<span class="meta">${escapeHtml(it.group)}</span>`:''}
              </div>
            `).join('')}
          </div>
        </div>` : ''}
      <div class="panel">
        <h3>Drög að reikningum <span id="yf-drog-m" style="font-size:11px;color:var(--red);font-weight:700;letter-spacing:.02em"></span></h3>
        <div class="yf-list" id="yf-drog-listi"><div class="empty" style="padding:14px">Sæki…</div></div>
        <button class="btn ghost" id="yf-go-drog" style="margin-top:10px;padding:5px 12px;font-size:11px">Opna alla ›</button>
      </div>
    </div>`;

  // ----- BAND · Útistandandi (óinnheimt + óbilluð vinna) -----
  // Útistandandi kemur úr /api/debtors — SAMA tala og Skuldunautar og J.A.R.V.I.S. (16.12.2026: áður lögð
  // saman úr verkstöðum, sem tvítaldi reikninga og sleppti merkingunum greitt/falið).
  // worksites_with_no_invoice eru verkstaðir með skráða vinnu en engan reikning (gleymt að rukka).
  const outstandingBand = `
    <div class="section-head">
      <span class="num">02</span>
      <span class="title">Útistandandi</span>
      <span class="rule"></span>
      <span class="meta">það sem á eftir að innheimta / rukka</span>
    </div>
    <div class="section">
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">
        <div class="tile tile-refined tile-warn" id="yf-uninnheimt" style="cursor:pointer" title="Smelltu til að opna Skuldunauta">
          <span class="lbl">Óinnheimt (ógreitt)</span>
          <span class="num" id="yf-uninnheimt-num">·<small> sæki…</small></span>
          <span class="ft" id="yf-uninnheimt-sub">sama tala og Skuldunautar</span>
        </div>
        <div class="tile tile-refined" id="yf-obilled" style="cursor:pointer" title="Smelltu til að opna Verkstaðir">
          <span class="lbl">Verkstaðir án reiknings</span>
          <span class="num" id="yf-obilled-num">·</span>
          <span class="ft">vinna síðustu 12 mánuði en enginn reikningur — gleymt að rukka?</span>
        </div>
      </div>
    </div>`;

  // ----- BAND 4 · hraðaðgangur (email + drive + þjónustur + gögn) -----
  const acctBtn = (cls, ico, label, sub, url) => `
    <a class="kbtn ${cls} size-s" href="${url}" target="_blank" rel="noopener" style="min-height:54px">
      <div class="ico">${ico}</div>
      <div style="min-width:0;flex:1"><div class="lbl" style="font-size:12.5px">${label}</div><div class="sub">${sub}</div></div>
    </a>`;
  const hradadgangur = `
    <div class="section-head">
      <span class="num">03</span>
      <span class="title">Hraðaðgangur</span>
      <span class="rule"></span>
      <span class="meta">tólin sem ég opna oftast</span>
    </div>
    <div class="yf-quick">
      <div class="sub-label">✉ Email · 6 reikningar</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">
        ${acctBtn('t-red','AG','aggisigurds@gmail.com','persónulegt','https://mail.google.com/mail/?authuser=aggisigurds@gmail.com')}
        ${acctBtn('t-red','BE','brunaholfehf@gmail.com','Slökkvitæki master','https://mail.google.com/mail/?authuser=brunaholfehf@gmail.com')}
        ${acctBtn('t-gold','BB','bokhald@brunaholf.is','Brunahólf reikningar','https://mail.google.com/mail/?authuser=bokhald@brunaholf.is')}
        ${acctBtn('t-gold','BE','bokhald@eldklar.is','Slökkvitæki reikningar','https://mail.google.com/mail/?authuser=bokhald@eldklar.is')}
        ${acctBtn('t-dark','BH','brunaholf@brunaholf.is','bréfaskipti','https://mail.google.com/mail/?authuser=brunaholf@brunaholf.is')}
        ${acctBtn('t-dark','EK','eldklar@eldklar.is','gamalt','https://mail.google.com/mail/?authuser=eldklar@eldklar.is')}
      </div>
    </div>
    <div class="yf-quick">
      <div class="sub-label">📁 Drive · 4 möppur</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
        ${acctBtn('t-blue','⭐','brunaholfehf@ Drive','Slökkvitæki master','https://drive.google.com/drive/?authuser=brunaholfehf@gmail.com')}
        ${acctBtn('t-blue','📁','aggisigurds@ Drive','Brunahólf master','https://drive.google.com/drive/?authuser=aggisigurds@gmail.com')}
        ${acctBtn('t-gold','EK','eldklar@ Drive','gamla — flytja','https://drive.google.com/drive/?authuser=eldklar@eldklar.is')}
        ${acctBtn('t-gold','OD','eldklar@ OneDrive','gamla — flytja','https://onedrive.live.com')}
      </div>
    </div>
    <div class="yf-quick">
      <div class="sub-label">🛠 Þjónustur & kerfi · 5 tól</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <a class="kbtn t-red size-l" href="https://slokkvitaeki.netlify.app" target="_blank" rel="noopener">
          <div class="ico">🔥</div>
          <div style="min-width:0;flex:1"><div class="lbl">Slökkvitæki appið</div><div class="sub">slokkvitaeki.netlify.app</div></div>
        </a>
        <a class="kbtn t-dark" href="https://app.timavera.is/app" target="_blank" rel="noopener">
          <div class="ico">TV</div>
          <div style="min-width:0;flex:1"><div class="lbl">Tímavera</div><div class="sub">tímaskráning</div></div>
        </a>
        <a class="kbtn t-gold" href="https://brunaholf.ajoursystem.net/construction" target="_blank" rel="noopener">
          <div class="ico">AJ</div>
          <div style="min-width:0;flex:1"><div class="lbl">Ajour</div><div class="sub">brunaholf.ajoursystem.net</div></div>
        </a>
        <a class="kbtn t-green" href="https://app.payday.is/is/dashboard/" target="_blank" rel="noopener">
          <div class="ico">PD</div>
          <div style="min-width:0;flex:1"><div class="lbl">Payday</div><div class="sub">reikningar / laun</div></div>
        </a>
        <a class="kbtn t-dark" href="https://keldan.is/Fyrirtaeki/Leit" target="_blank" rel="noopener">
          <div class="ico">KE</div>
          <div style="min-width:0;flex:1"><div class="lbl">Keldan</div><div class="sub">kennitölu leit</div></div>
        </a>
      </div>
    </div>
    <div class="yf-quick">
      <div class="sub-label">🔥 Slökkvitæki gagnasafn · 3 sheet</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">
        <a class="kbtn t-red size-l" href="https://docs.google.com/spreadsheets/d/1KQu-Y-ovGfCLwOmEpAy8NbFUKwtHIHt7BMJ3y07FFBI/edit" target="_blank" rel="noopener">
          <div class="ico">U6</div>
          <div style="min-width:0;flex:1">
            <div class="lbl">Úttektir 2026 — Áætlun</div>
            <div class="sub">áætlun ársins 2026 · Google Sheets</div>
          </div>
        </a>
        <a class="kbtn t-red size-l" href="https://docs.google.com/spreadsheets/d/134BtLc0gq3kH6-J6nz_VhF6xW3KY8tYXTLy0S32hzyY/edit" target="_blank" rel="noopener">
          <div class="ico">ÞA</div>
          <div style="min-width:0;flex:1">
            <div class="lbl">Þjónustuáætlun 2026 — Samningar</div>
            <div class="sub">samningar 2026 · Google Sheets</div>
          </div>
        </a>
        <a class="kbtn t-dark" href="https://docs.google.com/spreadsheets/d/1Yr6N2UPSddFJQKR542FbtP4ZsiGB8vf7vqevj7vqNMk/edit" target="_blank" rel="noopener">
          <div class="ico">BS</div>
          <div style="min-width:0;flex:1"><div class="lbl">Bera saman 2025 → 2026</div><div class="sub">samanburður · Google Sheets</div></div>
        </a>
      </div>
    </div>`;

  // 2026-05-20: reordered bands.
  //   1. Hero (greeting + key live stat)
  //   2. Næstu skref — what to DO today (todos + drög mánaðarins)
  //   3. Hraðaðgangur — the tools you click most (Email + Þjónustur + Drive + sheets)
  //   4. Í dag (live state) — Mæting + Kerfisstaða moved DOWN; informational, not actionable.
  //   Tiles-band removed — its counts are already in the hero sub-line.
  $view.innerHTML = heroHtml + nextStepsBand + outstandingBand + hradadgangur + todayBand;

  // ----- async: drög mánaðarins, úttektir sem bíða og kerfisstaða -----
  const yfSetja = (id, texti) => { const el = document.getElementById(id); if(el) el.textContent = texti; };
  const yfJson = url => fetch(url,{cache:'no-store'}).then(r=>{ if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); });
  yfJson('/api/invoice-drafts?status=draft,overdue').then(d=>{
    if(!Array.isArray(d.rows)) throw new Error('engar raðir');
    const D = yfDrog(d.rows, nuna), listi = D.nuna.concat(D.sidast);
    yfSetja('yf-drog-n', yfTala(D.nuna.length));
    yfSetja('yf-drog-m', `${D.nuna.length} í ${D.manNafn} · ${D.sidast.length} í ${D.fyrriNafn}`);
    const el = document.getElementById('yf-drog-listi'); if(!el) return;
    el.innerHTML = listi.length ? listi.slice(0,6).map((x,i)=>`
      <div class="yf-list-item" data-yf-drog="${i}" style="cursor:pointer" title="Opna í Gerð Reikninga">
        <span class="dot" style="background:var(--gold);box-shadow:0 0 0 3px rgba(212,162,79,.18)"></span>
        <span class="txt">${escapeHtml(x.worksite_name||'')}</span>
        <span class="meta">${escapeHtml(x.work_month === D.man ? D.manNafn : D.fyrriNafn)}</span>
      </div>`).join('') : `<div class="empty" style="padding:14px">Engin drög í ${D.fyrriNafn} eða ${D.manNafn}.</div>`;
    el.querySelectorAll('[data-yf-drog]').forEach(b=> b.onclick = ()=> grOpenWorksite(listi[+b.dataset.yfDrog].worksite_name, listi[+b.dataset.yfDrog].work_month));
  }).catch(()=>{
    yfSetja('yf-drog-n', 'ómælt'); yfSetja('yf-drog-m', 'ómælt');
    const el = document.getElementById('yf-drog-listi'); if(el) el.innerHTML = '<div class="empty" style="padding:14px">Náði ekki í drögin.</div>';
  });
  yfJson('/api/veidin?tolur=uttektir').then(d=>{ if(d.ar && d.ar !== nuna.getFullYear()) yfSetja('yf-uttektir-t', 'úttektir ' + d.ar + ' sem bíða enn'); yfSetja('yf-uttektir-n', yfTala(d.eftir)); }).catch(()=> yfSetja('yf-uttektir-n', 'ómælt'));
  yfJson('/api/data-sources-status').then(d=>{
    for(const [id, key] of [['yf-kerfis-postur','email'],['yf-kerfis-ajour','ajour']]){
      const x = (d.sources||[]).find(q=>q.key===key), el = document.getElementById(id); if(!el) continue;
      const dags = x && x.last_import ? new Date(x.last_import) : null;
      const ferskt = !!dags && x.status !== 'stale';
      el.textContent = dags ? `${ferskt ? '✓' : '⚠'} síðast ${dags.toLocaleDateString('is-IS')}` : 'ómælt';
      el.style.color = dags ? (ferskt ? 'var(--green)' : 'var(--warn)') : 'var(--muted)';
    }
  }).catch(()=>{ yfSetja('yf-kerfis-postur','ómælt'); yfSetja('yf-kerfis-ajour','ómælt'); });

  // ----- async: útistandandi (óinnheimt + óbilluð vinna) -----
  fetch('/api/debtors',{cache:'no-store'})
    .then(r=>r.json()).then(d=>{
      const T = d && d.totals; if(!T) throw new Error('engin gögn');
      const upn = document.getElementById('yf-uninnheimt-num');
      if(upn) upn.textContent = yfTala(T.outstanding_kr == null ? null : Math.round(T.outstanding_kr)) + (T.outstanding_kr == null ? '' : ' kr');
      const sub = document.getElementById('yf-uninnheimt-sub');
      if(sub) sub.textContent = yfTala(T.outstanding_n) + ' reikningar m. vsk · sama tala og Skuldunautar';
    }).catch(()=>{
      const upn = document.getElementById('yf-uninnheimt-num');
      if(upn) upn.textContent = 'ómælt';
      const sub = document.getElementById('yf-uninnheimt-sub');
      if(sub) sub.textContent = 'náði ekki í gögn';
    });
  fetch('/api/worksites?year=combined&tolur=1',{cache:'no-store'})
    .then(r=>r.json()).then(d=>{
      yfSetja('yf-obilled-num', yfTala(d && d.summary && d.summary.worksites_with_no_invoice));
    }).catch(()=> yfSetja('yf-obilled-num', 'ómælt'));
  const goUn = document.getElementById('yf-uninnheimt');
  if(goUn) goUn.onclick = ()=>{ state.ui.activeTab='skuldunautar'; save(); render(); };
  const goOb = document.getElementById('yf-obilled');
  if(goOb) goOb.onclick = ()=>{ state.ui.activeTab='verkstadir'; save(); render(); };

  // ----- async: pull mæting -----
  const maetingTab = state.tabs.find(x=>x.id==='maeting');
  if(maetingTab && maetingTab.sheetCsv){
    // 2026-07-30: /api/maeting var kallað hér en FALLAN ER EKKI TIL í repo-inu
    // — svarið var alltaf 403 og bandið gat aðeins prentað „Tókst ekki að sækja
    // mætingu." Nú les það /api/timavera-dagar (sama og Mæting·verkstaðir flipinn
    // og Fjármál-appið nota), sem stendur á timavera_entries — fyllt af Tímavera
    // API beintengingunni. Sniðið er varpað yfir í gamla records-formið svo
    // teikningin fyrir neðan haldist óbreytt.
    fetch('/api/timavera-dagar?days=3',{cache:'no-store'})
      .then(r=>r.json()).then(raw=>{
        // Farinn af forsíðunni áður en mætingin kom → ekkert að teikna (innerHTML á null kastaði, hér og í catch).
        if(!document.getElementById('yf-maeting-list')) return;
        const day = (raw && Array.isArray(raw.days) && raw.days[0]) || null;
        const today = new Date().toISOString().slice(0,10);
        const ageDaysReal = day ? Math.max(0, Math.round((Date.parse(today)-Date.parse(day.date))/864e5)) : null;
        const data = day ? {
          records: (day.staff||[]).map(e=>({
            name: e.employee,
            project: (e.projects&&e.projects[0]&&e.projects[0].project)||'',
            // hours VERÐUR að vera strengur — escapeHtml síðunnar gerir
            // (s||"").replace(…) og kastar á tölu (rótin að því að bandið féll
            // í catch þótt sóknin skilaði 200: TypeError í Array.map).
            inn: e.in||'', ut: e.out||'', hours: e.hours != null ? String(e.hours) : '',
            status: (e.in && !e.out && day.date===today) ? 'mætt' : 'hætt'
          })),
          last_scrape: raw.last_import || null,
          age_hours: ageDaysReal!=null ? ageDaysReal*24 : null,
          stale: ageDaysReal!=null && ageDaysReal >= 2
        } : null;
        if(!data || !data.records || data.records.length===0){
          document.getElementById('yf-maeting-list').innerHTML = '<div class="empty">Engar færslur enn í dag.</div>';
          document.getElementById('yf-maett').textContent = '0';
          document.getElementById('yf-maett-sub').textContent = 'engin færsla skráð';
          return;
        }
        const recs = data.records;
        const mætt = recs.filter(x=>x.status==='mætt' || (x.inn && !x.ut));
        const hætt = recs.filter(x=>x.status==='hætt' || (x.inn && x.ut));
        const lastScrape = data.last_scrape ? new Date(data.last_scrape) : null;
        const ageHours = data.age_hours != null ? data.age_hours : null;
        const stale = !!data.stale;

        // Hero stat-card: show 0 honestly, with stale warning if so
        document.getElementById('yf-maett').textContent = mætt.length;
        const subEl = document.getElementById('yf-maett-sub');
        if (stale) {
          const ageDays = Math.floor(ageHours / 24);
          subEl.innerHTML = `<span style="color:var(--red-dark);font-weight:700">⚠ Gögn ${ageDays} daga gömul</span> · scraper liggur niðri`;
        } else {
          subEl.textContent = mætt.length ? mætt.length+' í vinnu núna' : (hætt.length+' lokuðu deginum');
        }

        // Update Kerfisstaða live: replace hardcoded "✓ Virk" with derived state
        const ks = document.getElementById('yf-kerfis-cron');
        if (ks) {
          if (stale) {
            const d = Math.floor(ageHours / 24);
            ks.innerHTML = `<span style="color:var(--warn);font-weight:700">⚠ ${d}d síðan síðasta keyrsla</span>`;
          } else if (ageHours != null) {
            const h = Math.round(ageHours);
            ks.innerHTML = `<span style="color:var(--green);font-weight:700">✓ Virk · ${h}t síðan</span>`;
          } else {
            ks.innerHTML = `<span style="color:var(--muted);font-weight:700">? óþekkt</span>`;
          }
        }

        const show = mætt.length ? mætt : hætt.slice(0,8);
        const sectionLabel = mætt.length ? 'Núna í vinnu' : 'Hættu í dag';
        const staleBanner = stale
          ? `<div style="background:var(--red-bg);border:1px solid var(--red-line);color:var(--red-dark);border-radius:8px;padding:8px 12px;margin-bottom:10px;font-size:12.5px;font-weight:500">
              ⚠ Gögnin eru ${Math.floor(ageHours/24)} daga gömul — samstilltu í Bakendi „🕒 Tímavera API" eða á Mæting-flipanum („🔄 Samstilla").
            </div>` : '';
        document.getElementById('yf-maeting-list').innerHTML = staleBanner + `
          <div class="helprow" style="margin-bottom:8px">${sectionLabel} — ${show.length} ${mætt.length?'mætt':'færslur'} ${lastScrape?'· síðast '+lastScrape.toLocaleDateString('is-IS'):''}</div>
          <div class="grid">
            ${show.map(x=>`
              <div class="kbtn ${stale ? 't-dark' : (mætt.length?'t-green':'t-dark')}" style="cursor:default${stale?';opacity:.65':''}">
                <div class="ico">${escapeHtml((x.name||'?').slice(0,2).toUpperCase())}</div>
                <div style="min-width:0;flex:1">
                  <div class="lbl">${escapeHtml(x.name)} <span style="font-weight:500;opacity:.85">@ ${escapeHtml(x.project)}</span></div>
                  <div class="sub">${escapeHtml(x.ut?(x.inn+'–'+x.ut):'frá '+x.inn)}${x.hours?' · '+escapeHtml(x.hours)+'t':''} ${x.gps==='yes'?'🟢':x.gps==='no'?'⚠️':''}</div>
                </div>
              </div>
            `).join('')}
          </div>`;
      }).catch(()=>{
        const listi = document.getElementById('yf-maeting-list');
        if(!listi) return;
        listi.innerHTML = '<div class="empty">Tókst ekki að sækja mætingu — sjá Mæting·verkstaðir flipann.</div>';
        document.getElementById('yf-maett').textContent = '—';
      });
  } else {
    document.getElementById('yf-maeting-list').innerHTML = '<div class="empty">CSV slóð ekki stillt.</div>';
    document.getElementById('yf-maett').textContent = '—';
  }

  // ----- wire shortcuts -----
  const goM = document.getElementById('yf-go-maeting');
  if(goM) goM.onclick = ()=>{ state.ui.activeTab='maeting'; save(); render(); };
  const goD = document.getElementById('yf-go-drog');
  if(goD) goD.onclick = ()=>{ state.ui.gr_month = nuna.getFullYear()+'-'+String(nuna.getMonth()+1).padStart(2,'0'); state.ui.activeTab='gerdreikninga'; save(); render(); };

  bindEditButtons();
}
