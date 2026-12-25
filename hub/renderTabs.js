/* hub/renderTabs.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderTabs
function renderTabs(){
  const lay = bhLayout();
  // Þema-sviss (boss↔brunahólf): sannleikur í vidmot, eins á öllum vélum (15.10.2026).
  // localStorage er aðeins skyndiminni fyrir <body>-skriftuna svo ekkert blikki.
  try{ var _sk=vidmotLesa('bh_skin',null); if(_sk==='boss'||_sk==='brunaholf'){ var _w=(_sk==='brunaholf');
    if((document.body.getAttribute('data-skin')==='brunaholf')!==_w){ if(_w)document.body.setAttribute('data-skin','brunaholf'); else document.body.removeAttribute('data-skin'); try{localStorage.setItem('bh_skin_v1',_sk);}catch(_){ } }
    if(window.__bhSkinPaint) window.__bhSkinPaint(); } }catch(_){}
  $tabs.classList.toggle('layout-h', lay==='horizontal');
  const lay$ = document.getElementById('layout');
  lay$.classList.toggle('compact', lay==='compact');
  lay$.classList.toggle('horizontal', lay==='horizontal');
  const brand = (lay!=='horizontal' && lay!=='compact') ? `
    <div class="sb-brand">
      <div class="sb-word">Brunahólf</div>
      <button class="sb-skin" id="sbSkinToggle" type="button" onclick="bhCycleSkin()" title="Skipta um þema: 🎩 Boss ↔ 🔷 Brunahólf">${document.body.getAttribute('data-skin')==='brunaholf'?'🔷':'🎩'}</button>
    </div>` : '';
  // Fótur hliðarstiku (Boss-þema): plata með upphafsstöfum + nafn notandans
  // (bh_me — sama gildi og „👤 Ég" á Kröfu yfirliti). Smellur → breyta nafni.
  const _me = (typeof bhMe==='function' ? bhMe() : '') || '';
  const _ini = _me ? _me.split(/\s+/).map(w=>w[0]||'').join('').slice(0,2).toUpperCase() : '?';
  const foot = lay==='horizontal' ? '' : `<div class="sb-foot" id="sb-foot" title="Hver ert þú? Smelltu til að breyta"><span class="ini">${escapeHtml(_ini)}</span><span class="nm">${_me?escapeHtml(_me):'velja nafn'}</span></div>`;
  // Sýnileiki flipa (18.09.2026): `tabs` er fylki sem fer upp Í HEILU LAGI — vél með eldra
  // eintak (eða sem ensureNewTabs breytti við ræsingu) yfirskrifaði 👁/🙈-val Agnars, svo
  // Sjálfvirkni „hélst ekki sýnileg". Valið býr nú í map-lyklinum ui.tab_hidden sem
  // sameinast per flipa (deep-merge); fylkið hlýðir honum hér.
  { const th = (state.ui && state.ui.tab_hidden) || null; if(th) for(const t of state.tabs){ if(t.id in th){ const h = !!th[t.id]; if(!!t.hidden !== h) t.hidden = h; } } }
  // 19.10.2026: röðin kemur úr skjalinu (sjá HLIÐARSTIKA v2 að ofan), ekki úr state.tabs.
  const listi = stikaListi();
  // 03.11.2026 Aðgangsstýring: innskráður starfsmaður (eða admin í „Skoða sem") sér aðeins flipana sína — engar flokkalínur.
  const _adg = (typeof window.hubAdgSidur === 'function') ? window.hubAdgSidur() : null;
  const visible = listi.filter(t => state.ui.editMode || t.sep || !stikaFalinn(t) || t.id==='stillingar').filter(t => !_adg || (!t.sep && _adg.has(t.id)));
  if(lay==='horizontal'){
    $tabs.innerHTML = visible.map(t=> t.sep
      ? `<span class="tab-sep-h" data-id="${t.id}" data-sep="1"></span>`
      : `<button class="tab ${state.ui.activeTab===t.id?'active':''}" data-id="${t.id}">
        <span>${t.icon||'•'}</span><span>${escapeHtml(tabNafn(t))}</span>
      </button>
    `).join('');
  } else if(state.ui.editMode || lay==='compact'){
    // Breyta-hamur og þétt (compact) útlit: flöt teikning svo drag / ✎ / ✕ virki
    // og flokkar krumpist ekki niður í aðeins ör (nafnið er falið í compact).
    $tabs.innerHTML = brand + visible.map(t=> t.sep
      ? `<div class="tab-sep" data-id="${t.id}" data-sep="1">${t.label?`<span class="sep-label">${escapeHtml(t.label)}</span>`:''}<span class="sep-line"></span></div>`
      : bhTabVHtml(t)
    ).join('') + foot;
  } else {
    // Venjulegur hamur: flokkar í samanbrjótanlegum kössum. Fyrsti flokkur
    // (Daglegt) alltaf opinn; hinir ▸/▾ + fjöldi; virki flokkurinn opnast.
    const COLL = bhGrpColl();
    let activeGrp = null, _g = null;
    for(const t of visible){ if(t.sep) _g=t.id; else if(t.id===state.ui.activeTab){ activeGrp=_g; break; } }
    let html = brand, i = 0;
    while(i<visible.length && !visible[i].sep){ html += bhTabVHtml(visible[i]); i++; }
    let first = true;
    while(i<visible.length){
      const sep = visible[i++]; const items = [];
      while(i<visible.length && !visible[i].sep){ items.push(visible[i++]); }
      const gid = sep.id;
      const canColl = !first;
      // "annað má vera collapsed" (Agnar): flokkar fyrir neðan Daglegt eru sjálfgefið
      // samanbrotnir þar til val er skráð; virki flokkurinn opnast þó alltaf.
      const _stored = COLL[gid];
      const coll = canColl && gid!==activeGrp && (_stored===undefined ? true : !!_stored);
      const cnt = items.reduce((s,t)=> s + (parseInt((window.BH_TAB_COUNTS||{})[t.id],10)||0), 0);
      html += `<div class="sb-grp${canColl?' collapsible':''}${coll?' collapsed':''}${first?' sb-grp-daily':''}" data-grp="${escapeAttr(gid)}">`
        + `<div class="tab-sep${canColl?' sep-coll':''}" data-id="${escapeAttr(gid)}" data-sep="1">`
        + (canColl?`<span class="sep-caret" aria-hidden="true">▸</span>`:``)
        + `<span class="sep-label">${sep.label?escapeHtml(sep.label):''}</span>`
        + `<span class="sep-line"></span>`
        + (canColl&&cnt?`<span class="sep-count">${cnt}</span>`:``)
        + `</div>`
        + `<div class="sb-grp-items">` + items.map(bhTabVHtml).join('') + `</div>`
        + `</div>`;
      first = false;
    }
    $tabs.innerHTML = html + foot;
  }
  { const sf = document.getElementById('sb-foot'); if(sf) sf.addEventListener('click', ()=>{
      const v = prompt('Hver ert þú? (nafnið skráist á vinnuflæði-skref)', (typeof bhMe==='function'?bhMe():'')||'');
      if(v==null) return; if(typeof bhSetMe==='function') bhSetMe(v); renderTabs(); if(window.bhLcdTick) window.bhLcdTick();
    }); }
  $tabs.querySelectorAll('[data-id]:not([data-sep])').forEach(el=>{
    el.addEventListener('click',()=>{
      const _lt = state.tabs.find(x=>x.id===el.dataset.id);
      if(_lt && _lt.url){ window.open(_lt.url, '_blank', 'noopener'); return; } // ytri tengill (t.d. Verkfæri) → opnast í nýjum flipa, skiptir ekki um view
      // 01.10.2026 — sama flipi aftur má ekki kalla render(): það tæmir $view,
      // drepur í-loftinu sóknir (__synKynslod) og hoppar á topp síðunnar.
      if(state.ui.activeTab===el.dataset.id){
        document.getElementById('layout').classList.remove('open');
        return;
      }
      state.ui.activeTab=el.dataset.id; save({nav:true}); render();
      document.getElementById('layout').classList.remove('open'); // close mobile drawer
    });
    // Pre-warm cache on hover/touch/focus so heavy tabs feel instant on click
    const warmMap = {
      vinnubok:   ['/api/worksites?year=combined','/api/invoice-drafts','/api/efnislisti-docs'],
      gerdreikninga: ['/api/worksites?year=combined','/api/pricing-guide','/api/invoice-drafts','/api/redder-invoices'],
      krofuyfirlit: ['/api/debtors'],
      fjarmalyfirlit: ['/api/fjarmal-yfirlit'],
      reikningar: ['/api/worksites?year=combined','/api/invoice-drafts','/api/efnislisti-docs','/api/redder-invoices','/api/pricing-guide','/api/unbilled-hours'],
      verdskra:   ['/api/pricing-guide','/api/hole-rates'],
      vinnustofa: ['/api/worksites?year=combined','/api/unbilled-hours','/api/invoice-drafts','/api/debtors'],
      verkstadir: ['/api/worksites?year=combined'],
    };
    const warmFor = id => { const u = warmMap[id]; if (u) for (const x of u) { try { cachedFetch(x).catch(() => {}); } catch {} } };
    ['mouseenter','touchstart','focus','mousedown'].forEach(ev => {
      el.addEventListener(ev, () => warmFor(el.dataset.id), { passive: true });
    });
  });
  // Samanbrjótanlegir flokkar (venjulegur hamur): smellur á flokkshaus opnar/lokar.
  if(!state.ui.editMode){
    $tabs.querySelectorAll('.sb-grp.collapsible > .tab-sep.sep-coll').forEach(h=>{
      h.addEventListener('click', ()=>{
        const g = h.closest('.sb-grp'); if(!g) return;
        const on = !g.classList.contains('collapsed');
        g.classList.toggle('collapsed', on);
        bhGrpSetColl(g.dataset.grp, on);
      });
    });
  }
  // Raða í hliðastiku: í ✎ Breyta-ham má draga flipa til að endurraða (vistast).
  if(state.ui.editMode){
    $tabs.querySelectorAll('[data-id]').forEach(el=>{
      const _t = listi.find(x=>x.id===el.dataset.id);
      // Flokkalína / dauf lína (skil): ✎ endurnefna (líka tvísmellur) + ✕ fjarlægja. Ekki hide-toggle.
      // 07.10.2026: ✎-takki svo endurnefning virki í síma (tvísmellur er ekki til á snertiskjá).
      // 19.10.2026: allt skrifast í stiku-skjalið (stikaVista), aldrei í state.tabs.
      if(_t && _t.sep){
        if(!el.querySelector('.sep-x')){
          const nefna = ()=>{
            const lbl = prompt('Heiti flokks (tómt = bara dauf lína):', _t.label||''); if(lbl===null) return;
            const rod = stikaRodUr(stikaListi()); const e = rod.find(x=>x.id===_t.id); if(e) e.sep = lbl.trim();
            stikaVista(rod); renderTabs(); };
          const p = document.createElement('span');
          p.className='sep-tool sep-edit'; p.textContent='✎'; p.title='Breyta heiti flokks';
          p.addEventListener('click', e=>{ e.stopPropagation(); e.preventDefault(); nefna(); });
          el.appendChild(p);
          const x = document.createElement('span');
          x.className='sep-tool sep-x'; x.textContent='✕'; x.title='Fjarlægja línu';
          x.addEventListener('click', e=>{ e.stopPropagation(); e.preventDefault();
            stikaVista(stikaRodUr(stikaListi()).filter(t=>t.id!==_t.id)); renderTabs(); });
          el.appendChild(x);
          el.title='✎ breyta heiti · dragðu til að færa · ✕ fjarlægja';
          el.addEventListener('dblclick', e=>{ e.stopPropagation(); nefna(); });
        }
      }
      // Faldar síður birtast daufar í Breyta-ham svo hægt sé að sýna þær aftur.
      if(_t && _t.hidden) el.style.opacity = '0.45';
      // Fela / Sýna síðu (ekki Stillingar, ekki skil).
      if(_t && !_t.sep && _t.id!=='stillingar' && !el.querySelector('.tab-hidetog')){
        const tog = document.createElement('span');
        tog.className = 'tab-hidetog';
        tog.textContent = _t.hidden ? '🙈' : '👁';
        tog.title = _t.hidden ? 'Sýna síðu' : 'Fela síðu';
        tog.style.cssText = 'margin-left:auto;cursor:pointer;font-size:13px;padding:0 4px;flex:0 0 auto';
        tog.addEventListener('click', e=>{
          e.stopPropagation(); e.preventDefault();
          _t.hidden = !_t.hidden;
          state.ui.tab_hidden = Object.assign({}, state.ui.tab_hidden || {}, { [_t.id]: !!_t.hidden });   // sjá athugasemd við `visible`
          if(_t.hidden && state.ui.activeTab===_t.id){ const fv = state.tabs.find(x=>!x.hidden && x.id!==_t.id); if(fv) state.ui.activeTab = fv.id; }
          save(); render();
        });
        el.appendChild(tog);
      }
      el.setAttribute('draggable','true');
      el.style.cursor = 'grab';
      el.addEventListener('dragstart', e=>{ e.dataTransfer.setData('text/plain', el.dataset.id); e.dataTransfer.effectAllowed='move'; el.style.opacity='0.4'; });
      el.addEventListener('dragend', ()=>{ el.style.opacity = (_t && _t.hidden) ? '0.45' : ''; });
      el.addEventListener('dragover', e=>{ e.preventDefault(); e.dataTransfer.dropEffect='move'; el.style.outline='2px solid var(--accent,var(--red))'; el.style.outlineOffset='-2px'; });
      el.addEventListener('dragleave', ()=>{ el.style.outline=''; });
      el.addEventListener('drop', e=>{
        e.preventDefault(); el.style.outline='';
        const src = e.dataTransfer.getData('text/plain'), dst = el.dataset.id;
        if(!src || src===dst) return;
        const arr = stikaRodUr(stikaListi());
        const si = arr.findIndex(t=>t.id===src); if(si<0) return;
        const [moved] = arr.splice(si,1);
        const di = arr.findIndex(t=>t.id===dst);
        arr.splice(di<0?arr.length:di, 0, moved);
        stikaVista(arr); renderTabs();
      });
    });
    // „➕ Bæta daufri línu" — setur ný skil (dauf lína) fyrir ofan Stillingar;
    // dragðu upp til að flokka. Vistast í state.tabs → /api/app-state (samstillt).
    if(!$tabs.querySelector('.tab-addsep')){
      const add = document.createElement('button');
      add.className='tab-addsep'; add.type='button'; add.textContent='➕ Nýr flokkur / lína';
      add.title='Flokkalína með heiti (gull) — tómt heiti = dauf lína. Dragðu hana svo á réttan stað.';
      add.onclick = ()=>{
        const lbl = prompt('Heiti flokks (tómt = bara dauf lína):', ''); if(lbl===null) return;
        const sep = { id:'sep-'+Date.now().toString(36), sep:lbl.trim() };
        const rod = stikaRodUr(stikaListi());
        const si = rod.findIndex(t=>t.id==='stillingar');
        rod.splice(si<0?rod.length:si, 0, sep);
        stikaVista(rod); renderTabs();
        const nel = $tabs.querySelector('[data-id="'+sep.id+'"]'); if(nel && nel.scrollIntoView) nel.scrollIntoView({block:'center'});
      };
      $tabs.appendChild(add);
    }
  }
}
