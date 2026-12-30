/* hub/renderDagurinn.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderDagurinn

// 🌅 Dagurinn — heiðarleg byrjunarsíða. ENGIN fölsk „lifandi" merki:
// hvert ástand er RAUNVERULEGUR tímastimpill úr gagnagrunninum.
async function renderDagurinn(t){
  const today = new Date();
  const dayName = ['Sunnudagur','Mánudagur','Þriðjudagur','Miðvikudagur','Fimmtudagur','Föstudagur','Laugardagur'];
  const monthName = ['janúar','febrúar','mars','apríl','maí','júní','júlí','ágúst','september','október','nóvember','desember'];
  const dateTitle = dayName[today.getUTCDay()]+' '+today.getUTCDate()+'. '+monthName[today.getUTCMonth()]+' '+today.getUTCFullYear();
  $view.innerHTML = `
    <div class="rg-wrap dg-hq">
      <div class="dg-hero">
        <div class="dg-kicker">Stjórnstöð · Brunahólf</div>
        <h1>Dagurinn</h1>
        <div class="dg-date">${dateTitle}</div>
      </div>
      <div class="dg-section">
        <h2>Staða gagna</h2>
        <span id="dg-meta" role="status">Sækir…</span>
        <button id="dg-refresh" type="button"><span aria-hidden="true">↻</span> Sækja</button>
      </div>
      <div class="dg-counts" id="dg-counts" role="group" aria-label="Sía gagnalindir eftir stöðu"></div>
      <div id="dg-sync" class="dg-sync"><div class="dg-loading">Sækir…</div></div>

      <div id="dg-skv" class="dg-skv" style="display:none"></div>
      <div id="dg-sg" class="dg-skv" style="display:none"></div>

      <details id="dg-yf" class="dg-yf">
        <summary id="dg-yf-sum">Yfirlit yfir alla samstillingartakka</summary>
        <div id="dg-yf-body" class="dg-yf-body"><div class="dg-loading">Sækir…</div></div>
      </details>

      <h3 class="dg-h3">Tillögur að næstu skrefum</h3>
      <div id="dg-reco" class="dg-card"><div class="dg-loading">Sækir…</div></div>

      <div class="dg-grid">
        <div class="dg-col">
          <h3 class="dg-h3">Nýjustu póstar</h3>
          <div id="dg-mail" class="dg-card"><div class="dg-loading">Sækir…</div></div>
        </div>
        <div class="dg-col">
          <h3 class="dg-h3">Verkefni</h3>
          <div id="dg-todo" class="dg-card"></div>
        </div>
      </div>
    </div>
    <style>
      .dg-h3{font-size:14px;font-weight:700;margin:18px 0 9px;color:var(--text,var(--ink))}
      .dg-note{font-size:11px;font-weight:400;color:var(--text-dim,var(--muted))}
      .dg-loading{color:var(--text-dim,var(--muted));font-size:13px;padding:6px 2px}
      .dg-err{color:var(--red);font-size:13px;padding:6px 2px}
      .dg-sync{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
      .dg-srow{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:12px 14px;box-shadow:var(--shadow-sm)}
      .dg-srow-top{display:flex;align-items:center;gap:8px}
      .dg-dot{width:11px;height:11px;border-radius:50%;flex:none}
      .dg-dot.fresh{background:var(--green)}
      .dg-dot.aging{background:var(--warn)}
      .dg-dot.stale{background:var(--red)}
      .dg-dot.unknown{background:var(--muted-2)}
      .dg-srow-label{font-weight:600;font-size:13.5px;color:var(--ink)}
      .dg-srow-real{font-size:12.5px;color:var(--ink);margin-top:7px}
      .dg-srow-real b{font-weight:600}
      .dg-srow-sync{font-size:11px;color:var(--muted-2);margin-top:2px}
      .dg-mbox-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px}
      .dg-mbox{display:flex;align-items:center;gap:8px;background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:9px 12px;box-shadow:var(--shadow-sm)}
      .dg-mbox.bad{border-color:var(--red);background:var(--red-bg)}
      .dg-mbox-acct{font-weight:600;font-size:12.5px;color:var(--ink)}
      .dg-mbox-stat{font-size:11.5px;color:var(--muted-2);margin-left:auto;text-align:right}
      .dg-mbox.bad .dg-mbox-stat{color:var(--red);font-weight:600}
      .dg-card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:12px 14px;box-shadow:var(--shadow-sm)}
      .dg-list{list-style:none;margin:0;padding:0}
      .dg-list li{padding:8px 0;border-bottom:1px solid var(--border,var(--line));font-size:13px;color:var(--text,var(--ink))}
      .dg-list li:last-child{border-bottom:none}
      .dg-li-sub{display:block;font-size:11.5px;color:var(--text-dim,var(--muted));margin-top:2px}
      .dg-skv{margin:12px 0 0;padding:10px 14px;border:1px solid var(--red);background:var(--red-bg);border-radius:var(--radius-sm);font-size:13px;color:var(--red-dark);display:flex;gap:6px;flex-wrap:wrap;align-items:center}
      .dg-reco-act{cursor:pointer;color:var(--gold-deep);text-decoration:none;font-weight:600}
      .dg-reco-act:hover{text-decoration:underline}
      .dg-ok{color:var(--green);font-weight:600;font-size:13px}
      .dg-grp{font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--text-dim,var(--muted));font-weight:700;margin:10px 0 2px}
      .dg-grp:first-child{margin-top:0}
      .dg-m-from{font-weight:600}
      .dg-m-time{color:var(--text-dim,var(--muted));font-size:11.5px;float:right;font-weight:400}
      .dg-foot{margin-top:10px}
      .dg-foot a{color:var(--gold-deep,var(--blue-deep));text-decoration:none;font-weight:600;font-size:12.5px;cursor:pointer}
      .dg-foot a:hover{text-decoration:underline}
      .dg-grid{display:grid;grid-template-columns:1fr 1fr;gap:18px}
      @media (max-width:900px){.dg-grid{grid-template-columns:1fr}}
      /* Yfirlit yfir samstillingartakka (les-eingöngu tafla) */
      .dg-yf{margin:14px 0 0;background:var(--card);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow-sm)}
      .dg-yf>summary{cursor:pointer;padding:10px 14px;font-size:13px;font-weight:600;color:var(--ink)}
      .dg-yf-body{padding:0 14px 12px}
      .dg-yf-lede{font-size:12px;color:var(--text-dim,var(--muted));margin:0 0 8px;line-height:1.5}
      .dg-yf-wrap{overflow-x:auto}
      .dg-yf-t{width:100%;min-width:680px;border-collapse:collapse;font-size:12.5px}
      .dg-yf-t th{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.04em}
      .dg-yf-t td{padding:7px 8px;border-bottom:1px solid var(--border,var(--line));vertical-align:top;color:var(--ink)}
      .dg-yf-t tr.dg-yf-g td{background:var(--tbl-header,transparent);font-weight:600;padding-top:9px}
      .dg-yf-t code{font-family:var(--font-mono);font-size:11.5px;word-break:break-all}
      .dg-yf-sub,.dg-yf-n{display:block;font-size:11.5px;color:var(--muted-2);margin-top:2px;line-height:1.4}
      .dg-yf-live{font-weight:400;font-size:11.5px;color:var(--muted-2);margin-left:6px}
      .dg-yf-s{white-space:nowrap;font-weight:600}
      .dg-yf-s .dg-dot{display:inline-block;width:9px;height:9px;margin-right:6px;vertical-align:baseline}
      .dg-yf-s.fresh{color:var(--green)}
      .dg-yf-s.aging{color:var(--warn)}
      .dg-yf-s.stale{color:var(--red)}
      .dg-yf-s.unknown{color:var(--muted)}
      .dg-yf-t tr.dg-yf-u td{opacity:.72}
    </style>`;

  // ----- local helpers (mirror renderNLSH; kr/num/esc are NOT global) -----
  const num = n => (Math.round(n||0)).toLocaleString('is-IS');
  const kr  = n => num(n) + ' kr';
  const esc = s => escapeHtml(String(s==null?'':s));
  // dd.mm.yyyy
  const fmtDate = iso => {
    if(!iso) return '—';
    const d = new Date(iso); if(isNaN(d)) return '—';
    return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear();
  };
  // íslenskur afstæður tími úr tímastimpli
  const relTime = iso => {
    if(!iso) return 'óþekkt';
    const then = new Date(iso); if(isNaN(then)) return 'óþekkt';
    const days = Math.floor((Date.now() - then.getTime())/86400000);
    if(days <= 0) return 'í dag';
    if(days === 1) return 'í gær';
    return 'fyrir '+days+' dögum';
  };
  // af heilum dögum (úr age_days) → íslenska
  const relDays = age => {
    if(age == null) return 'óþekkt';
    if(age <= 0) return 'í dag';
    if(age === 1) return 'í gær';
    return 'fyrir '+age+' dögum';
  };
  const goTab = id => { state.ui = state.ui||{}; state.ui.activeTab = id; save(); render(); };

  const $meta    = document.getElementById('dg-meta');
  const $refresh = document.getElementById('dg-refresh');

  // ----- Yfirlit yfir ALLA samstillingartakka → endapunkt → staða (verkefnalisti fef57da1, 29/10/2026) -----
  // LESTRARYFIRLIT: engin lína hér keyrir samstillingu né kallar á endapunkt. Taflan er föst skrá tekin úr kóðanum
  // (index.html, js/hub-sync-buttons.js, netlify.toml, netlify/functions/*); lifandi ferskleiki hverrar gagnalindar
  // kemur úr SÖMU /api/data-sources-status-svari og spjöldin að ofan (engin aukakall).
  // ⚠️ Bættu nýjum takka/endapunkti við DG_SYNC_YFIRLIT þegar hann er smíðaður — annars sýnir Dagurinn gamla mynd.
  // k: takki | sjalfvirkt | tolva (enginn takki í hubbanum) · s: sjá DG_STADA.
  const DG_STADA = {
    virkar:    ['fresh',   'Virkar'],
    bru:       ['aging',   'Þarf brúartölvu'],
    ostadfest: ['aging',   'Mátun óstaðfest'],
    villandi:  ['stale',   'Villandi'],
    varaleid:  ['unknown', 'Varaleið'],
    urelt:     ['unknown', 'Úrelt']
  };
  const DG_SYNC_YFIRLIT = [
    {key:'timavera', label:'Tímavera klst', rows:[
      {k:'takki', t:'Samstilla Tímavera', st:'Gerð Reikninga · Vinnubók · Kröfu yfirlit · Landsspítalinn', ep:'/api/timavera-pull?days=30', sk:'timavera_entries (upsert + speglun)', s:'virkar', n:'Aðalleiðin. Speglun eyðir færslum sem Tímavera skilar ekki lengur.'},
      {k:'takki', t:'Samstilla (Mæting)', st:'Mæting', ep:'/api/timavera-pull?days=8–31', sk:'timavera_entries (upsert + speglun)', s:'virkar', n:'Sami endapunktur, valinn dagafjöldi.'},
      {k:'takki', t:'Djúp-samstilling', st:'Kröfu yfirlit', ep:'/api/timavera-pull?days=31–366', sk:'timavera_entries (upsert + speglun)', s:'virkar', n:'Speglar breyttar og eyddar færslur allt að 12 mánuði aftur; öryggisþak stöðvar ef meira en 30% yrði eytt.'},
      {k:'takki', t:'Tímavera API: Prófa tengingu · Prufa · Sækja færslur · Vista lykil', st:'Bakendi', ep:'/api/timavera-pull (?probe=1 · ?dry=1 · POST)', sk:'Prófa og Prufa skrifa ekkert; Sækja skrifar timavera_entries; Vista lykil skrifar app_kv', s:'virkar', n:'Hér er lykillinn vistaður og tengingin prófuð.'},
      {k:'takki', t:'Tímavera xlsx → timavera_entries', st:'Bakendi › Gagna-uppfærslur úr Drive', ep:'/api/timavera-ingest-drive', sk:'timavera_entries (upsert)', s:'urelt', n:'Skipt út fyrir timavera-pull (aðalheimild frá 15/07/2026). Les aðeins síðustu xlsx-skrá í Drive.'},
      {k:'sjalfvirkt', t:'Sjálfvirk sókn á 2 tíma fresti + næturspeglun 60 daga', st:'netlify.toml', ep:'timavera-pull-background · timavera-reconcile-background', sk:'timavera_entries', s:'virkar', n:'Sjálfvirkni-spjaldið „timavera-pull“ segir enn „virka daga 09:30 og 12:00 · cowork“ — rétt áætlun er í netlify.toml (15 */2 * * *).'},
      {k:'tolva', t:'timavera-bridge.js (skrapari á luna-bridge-tölvu)', st:'Tölva — enginn takki í hubbanum', ep:'— (ekki í þessu repói)', sk:'timavera_entries', s:'urelt', n:'RETIRED skv. netlify.toml; timavera-pull leysti hann af.'}
    ]},
    {key:'invoices', label:'Payday + krafnir', rows:[
      {k:'takki', t:'Samstilla Payday', st:'Gerð Reikninga · Kröfu yfirlit', ep:'/api/payday-pull', sk:'invoices (upsert á tilvisun + source); snertir aldrei worksite_match', s:'virkar', n:'Sækir beint úr Payday API.'},
      {k:'takki', t:'Payday xlsx → invoices', st:'Bakendi › Gagna-uppfærslur úr Drive', ep:'/api/payday-ingest-drive', sk:'invoices (upsert)', s:'urelt', n:'Sami upsert-lykill og payday-pull. Les aðeins síðustu xlsx-skrá í Drive.'},
      {k:'sjalfvirkt', t:'Sjálfvirk sókn kl. 07:00 og 15:00', st:'netlify.toml', ep:'payday-pull-background', sk:'invoices', s:'virkar', n:'Sjálfvirkni-spjaldið „payday-pull“ segir „daglega · cowork (bridge-vél)“ — keyrslan er í raun á Netlify tvisvar á dag.'}
    ]},
    {key:'bank', label:'Landsbankinn · Brunahólf', rows:[
      {k:'takki', t:'Flytja inn hreyfinga- eða kortayfirlit (.xlsx)', st:'Bókhald › Banki', ep:'/api/bok-banki (POST flytja_inn, felag=brunaholf)', sk:'bok_bankafaerslur (lykill — tvítekning ómöguleg)', s:'virkar', n:'Aðalleiðin frá 03.12.2026. Prufar skrána fyrst, svo vistast hún. Ekkert sjálfvirkt — nýtt yfirlit þarf að setja inn.'},
      {k:'takki', t:'Landsbanki — sækja hreyfingar úr Drive', st:'Bakendi › Gagna-uppfærslur úr Drive', ep:'/api/landsbanki-ingest-drive', sk:'bank_transactions (gamla taflan)', s:'urelt', n:'Gamla leiðin; síðast notuð 15.06.2026. Kassinn les ekki lengur þessa töflu.'}
    ]},
    {key:'islandsbanki', label:'Íslandsbanki · Slökkvitæki', rows:[
      {k:'takki', t:'Flytja inn hreyfinga- eða kortayfirlit', st:'Bókhald › Banki (félag Slökkvitæki)', ep:'/api/bok-banki (POST flytja_inn, felag=slokkvitaeki)', sk:'bok_bankafaerslur (lykill — tvítekning ómöguleg)', s:'virkar', n:'Allar færslur 2026 lesnar inn 08.12.2026. Ekkert sjálfvirkt — nýtt yfirlit þarf að setja inn.'}
    ]},
    {key:'teya', label:'Teya kortafærslur', rows:[
      {k:'takki', t:'Uppfæra (uppgjörspóstar Teya)', st:'Bókhald › Teya-uppgjör', ep:'/api/bok-teya (POST uppfaera)', sk:'bok_posafaerslur + bok_teya_skyrslur', s:'virkar', n:'Sækir nýjar uppgjörsskýrslur í bókhaldspóstinn (bokhald@eldklar.is), les þær og parar við sölur.'},
      {k:'takki', t:'Flytja inn færsluskýrslu (CSV)', st:'Bókhald › Teya-uppgjör · Innhólf bókhaldsins', ep:'/api/bok-teya (POST flytja_inn)', sk:'bok_posafaerslur (endurtekinn innlestur tvítelur aldrei)', s:'virkar', n:'EINA leiðin fyrir einstakar kortafærslur: CSV sótt í Teya-gáttina. Uppgjörsskýrslurnar í póstinum bera aðeins dagssamtölur.'},
      {k:'takki', t:'Sækja Teya færslur', st:'Bókhald (flipastika)', ep:'/api/bok-teya (POST flytja_inn)', sk:'bok_posafaerslur', s:'virkar', n:'Opnar glugga: 1) Færslur hjá Teya með réttum dögum, 2) velja CSV-skrána, 3) lesa inn. Sjálfvirk sókn virka daga kl. 12 og 17 er tímasett verk í Claude-appinu á heimavélinni (26.12.2026).'},
      {k:'sjalfvirkt', t:'Sjálfvirkur lestur uppgjörsskýrslna daglega kl. 13:30', st:'netlify.toml', ep:'bok-teya-uppfaera-background', sk:'bok_teya_skyrslur (dagssamtölur) + pörun', s:'virkar', n:'Teya sendir skýrsluna á bokhald@eldklar.is ~12:45 hvern virkan dag. Keyrslan skráist í automation_runs (bok-teya-uppfaera).'}
    ]},
    {key:'ajour', label:'Ajour skráningar', rows:[
      {k:'takki', t:'Samstilla Ajour', st:'Gerð Reikninga · Kröfu yfirlit · Landsspítalinn', ep:'Beiðni (automation_triggers) til brúartölvu; varaleið /api/nlsh-update', sk:'ajour_registrations (brúartölvan skrifar)', s:'bru', n:'Ajour á ekkert API: engin kveikt brúartölva, engin ný gögn. Svari engin tölva innan 100 sek. er aðeins síðasta Drive-skrá lesin og það sagt.'},
      {k:'takki', t:'Uppfæra gögn úr Drive', st:'Landsspítalinn', ep:'/api/nlsh-update → ajour-ingest-drive-background', sk:'ajour_registrations (upsert)', s:'villandi', n:'Les aðeins nýjustu AjourRegistrationData-skrá í Drive og sýnir „lokið“ þótt ekkert nýtt hafi komið. Notaðu Samstilla Ajour.'},
      {k:'takki', t:'Sækja úr Ajour (punktar per verkstað)', st:'Ajour', ep:'/api/ajour-yfirlit (POST) → brúartölva', sk:'app_kv (ajour_yfirlit)', s:'bru', n:'Önnur gögn en skráningarnar hér að ofan — punkta-talning per verkstað.'},
      {k:'sjalfvirkt', t:'Daglega kl. 06:45 (ajour-fetch) og á klukkustundar fresti (ajour-yfirlit)', st:'Task Scheduler á brúartölvu', ep:'— (luna-bridge skrifar úr tölvunni)', sk:'ajour_registrations · app_kv', s:'bru', n:'Sjálfvirkni-spjöld til fyrir bæði störfin.'}
    ]},
    {key:'redder', label:'Redder efnisreikningar', rows:[
      {k:'takki', t:'Samstilla Redder', st:'Gerð Reikninga · Kröfu yfirlit', ep:'Beiðni (automation_triggers) til brúartölvu; varaleið /api/redder-read', sk:'redder_invoices + línur', s:'bru', n:'Brúin les póstinn í Thunderbird og Redder. Svari engin tölva er Drive lesið og það sagt.'},
      {k:'takki', t:'Lesa Redder úr Drive (forskoðun, svo skrá)', st:'Efniskostnaður', ep:'/api/redder-read?dry=1 → /api/redder-read', sk:'Forskoðun skrifar ekkert; seinni smellur skrifar redder_invoices + línur', s:'virkar', n:'Les aðeins PDF-skjöl sem eru þegar komin í Drive.'},
      {k:'sjalfvirkt', t:'Sjálfvirkur lestur kl. 09:50, 13:50 og 17:50', st:'netlify.toml', ep:'redder-read-background', sk:'redder_invoices + línur (aðeins reikningar sem vantar)', s:'virkar', n:'Ekkert Sjálfvirkni-spjald vísar á þetta.'}
    ]},
    {key:'email', label:'Email digest', rows:[
      {k:'takki', t:'Sækja núna (Gmail úr skýi)', st:'Bakendi › Tölvupóstur', ep:'/api/gmail-ingest', sk:'email_digest (upsert á message_id)', s:'virkar', n:'Reiturinn „Prufa“ er hakaður sjálfgefið — ekkert vistast fyrr en hakið er tekið af.'},
      {k:'takki', t:'Tengja pósthólf (Google)', st:'Bakendi › Tölvupóstur', ep:'/api/google-auth', sk:'google_oauth (aðgangslykill)', s:'virkar', n:'Þarf til að skýið nái í Google-hólfin.'},
      {k:'sjalfvirkt', t:'Sjálfvirk sókn á 2 tíma fresti (inbox + sent)', st:'netlify.toml', ep:'gmail-ingest-background', sk:'email_digest', s:'virkar', n:'Sjálfvirkni-spjald „gmail-ingest“ til.'},
      {k:'tolva', t:'bridge.js (Thunderbird mbox á luna-bridge-tölvu)', st:'Tölva — enginn takki í hubbanum', ep:'— (ekki í þessu repói)', sk:'email_digest', s:'bru', n:'Eina leiðin fyrir @brunaholf.is (Office 365) hólfin; Sjálfvirkni-spjald „luna-bridge“ til.'},
      {k:'tolva', t:'Mail Pulse (Chrome-viðbót): Sync núna á þessum flipa', st:'Chrome-viðbót', ep:'/api/email-ingest-browser (POST, X-Brunaholf-Token)', sk:'email_digest (upsert á message_id)', s:'varaleid', n:'Virkar aðeins meðan Gmail eða Outlook er opið í Chrome.'}
    ]}
  ];
  // Teiknar yfirlitið. `srcs` = sources úr /api/data-sources-status (má vera tómt ef kallið klikkaði).
  function teiknaYfirlit(srcs){
    const box = document.getElementById('dg-yf-body'), sum = document.getElementById('dg-yf-sum');
    if(!box || !box.isConnected) return;
    const by = {}; (srcs||[]).forEach(s => { by[s.key] = s; });
    let nTakkar = 0, nUrelt = 0, nVillandi = 0;
    const body = DG_SYNC_YFIRLIT.map(g => {
      const s = by[g.key];
      let live = 'ferskleiki óþekktur';
      let dot = 'unknown';
      if(s){
        dot = s.status || 'unknown';
        live = 'nýjustu gögn '+fmtDate(s.newest_real)+(s.age_days!=null ? ' ('+relDays(s.age_days)+')' : '')
          + (s.last_import ? ' · sótt '+relTime(s.last_import) : '')
          + (s.inactive ? ' · ÓVIRKT: '+(s.inactive_reason||'engin sókn nýlega') : '');
      }
      const rows = g.rows.map(r => {
        const st = DG_STADA[r.s] || ['unknown', r.s];
        if(r.k === 'takki') nTakkar++;
        if(r.s === 'urelt') nUrelt++;
        if(r.s === 'villandi') nVillandi++;
        const tegund = r.k === 'sjalfvirkt' ? 'Sjálfvirkt — enginn takki' : '';
        return '<tr'+(r.s==='urelt' ? ' class="dg-yf-u"' : '')+'>'
          + '<td><b>'+esc(r.t)+'</b>'
          + '<span class="dg-yf-sub">'+esc([tegund, r.st].filter(Boolean).join(' · '))+'</span>'
          + (r.n ? '<span class="dg-yf-n">'+esc(r.n)+'</span>' : '')+'</td>'
          + '<td><code>'+esc(r.ep)+'</code></td>'
          + '<td>'+esc(r.sk)+'</td>'
          + '<td><span class="dg-yf-s '+st[0]+'"><span class="dg-dot '+st[0]+'"></span>'+esc(st[1])+'</span></td>'
          + '</tr>';
      }).join('');
      return '<tr class="dg-yf-g"><td colspan="4"><span class="dg-dot '+esc(dot)+'" style="display:inline-block;width:9px;height:9px;margin-right:6px"></span>'
        + esc(g.label)+'<span class="dg-yf-live">'+esc(live)+'</span></td></tr>'+rows;
    }).join('');
    if(sum) sum.textContent = 'Yfirlit yfir alla samstillingartakka — '+nTakkar+' takkar'
      + (nUrelt ? ', '+nUrelt+' úreltar leiðir' : '') + (nVillandi ? ', '+nVillandi+' villandi' : '');
    box.innerHTML = '<p class="dg-yf-lede">Hver takki → endapunktur → hvað hann skrifar → staða. Þetta er lestrar-yfirlit: ekkert hér keyrir samstillingu. '
      + 'Liturinn á gagnalindinni er ferskleiki gagnanna sjálfra (sami og spjöldin að ofan), ekki prófun á endapunktinum.</p>'
      + '<div class="dg-yf-wrap"><table class="dg-yf-t"><thead><tr><th>Takki</th><th>Endapunktur</th><th>Skrifar</th><th>Staða</th></tr></thead><tbody>'
      + body + '</tbody></table></div>';
  }

  async function load(){
    $meta.textContent = 'Sækir…';
    if($refresh) $refresh.disabled = true;
    // 16.12.2026 (villa #8): 14.10-vörnin náði aðeins fyrsta kallinu. Verkstaðakallið í Band B er líka hægt, og færi
    // notandinn þá af síðunni var #dg-mail horfið: innerHTML á null, bæði í try og í catch.
    const farinn = () => !$meta || !$meta.isConnected;

    // ---------- Skýrslu-vakt viðvörunarlína (birtist AÐEINS þegar vandi er) ----------
    (async ()=>{
      const box = document.getElementById('dg-skv');
      if(!box) return;
      try{
        const r = await fetch('/api/skyrslu-vakt');
        if(!r.ok) throw new Error('HTTP '+r.status);
        const j = await r.json();
        const c = j.counts || {};
        const n = (c.engin_skyrsla||0) + (c.olesanleg||0);
        if(!n){ box.style.display = 'none'; box.innerHTML = ''; return; }
        const m = (j.rows||[]).filter(x => (x.stada==='engin_skyrsla'||x.stada==='olesanleg') && (x.sites_i_felagi||0) > 1).length;
        box.innerHTML = '<span>🚨 <b>'+n+' staðir án gildrar úttektarskýrslu</b>'
          + (m ? ' (þar af '+m+' hjá rekstrarfélögum)' : '')
          + ' — </span><a class="dg-reco-act" id="dg-skv-open">opna Skýrslu-vakt →</a>';
        box.style.display = '';
        const a = document.getElementById('dg-skv-open'); if(a) a.onclick = ()=>goTab('bakendi');
      }catch(e){ box.style.display = 'none'; }
    })();

    // ---------- Gleymt að skrá í þjónustu (birtist AÐEINS þegar vandi er) ----------
    (async ()=>{
      const box = document.getElementById('dg-sg');
      if(!box) return;
      try{
        const r = await fetch('/api/service-gaps');
        if(!r.ok) throw new Error('HTTP '+r.status);
        const j = await r.json();
        const c = j.counts || {};
        const n = (c.linked_total||0) + (c.unlinked||0);
        if(!n){ box.style.display = 'none'; box.innerHTML = ''; return; }
        box.innerHTML = '<span>🕵️ <b>'+(c.linked_total||0)+' fyrirtæki með skjöl en ekki merkt í þjónustu</b>'
          + ((c.unlinked||0) ? ' + '+(c.unlinked||0)+' ótengd skjöl' : '')
          + ' — </span><a class="dg-reco-act" href="/thjonusta-gloppur.html" target="_blank" rel="noopener">opna sér-síðu →</a>';
        box.style.display = '';
      }catch(e){ box.style.display = 'none'; }
    })();

    // ---------- BAND A · Samstilling (the honest hero) ----------
    let sources = [], recentEmails = [], emailAccounts = [];
    const syncBox = document.getElementById('dg-sync');
    try{
      const r = await fetch('/api/data-sources-status');
      // 14.10.2026: flipinn getur verið farinn þegar svarið kemur (villuskrá #8, 34×: innerHTML á null) — þá er ekkert að teikna.
      if(!syncBox || !syncBox.isConnected) return;
      if(!r.ok) throw new Error('HTTP '+r.status);
      const j = await r.json();
      if(farinn()) return;
      sources = Array.isArray(j.sources) ? j.sources : [];
      recentEmails = Array.isArray(j.recent_emails) ? j.recent_emails : [];
      emailAccounts = Array.isArray(j.email_accounts) ? j.email_accounts : [];

      // Sama flokkun ræður bæði talningu og röð. Tölvupóstur hefur sérviðvörun frá öðrum degi.
      const status = s => s.key==='email' && s.age_days!=null && s.age_days>=2 ? 'stale'
        : ['stale','aging','fresh'].includes(s.status) ? s.status : 'unknown';
      const names = {stale:'Þarf uppfærslu',unknown:'Óþekkt',aging:'Fljótlega',fresh:'Í lagi'};
      const keys = Object.keys(names);
      sources = sources.slice().sort((a,b)=>keys.indexOf(status(a))-keys.indexOf(status(b)) || (b.age_days??-1)-(a.age_days??-1));
      const counts = document.getElementById('dg-counts');
      counts.innerHTML = keys.filter(k=>sources.some(s=>status(s)===k)).map(k=>
        `<button type="button" data-status="${k}" aria-pressed="false"><b>${sources.filter(s=>status(s)===k).length}</b>${names[k]}</button>`).join('');
      counts.onclick = e=>{
        const btn = e.target.closest('button'); if(!btn) return;
        const filter = btn.getAttribute('aria-pressed')==='true' ? '' : btn.dataset.status;
        counts.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.status===filter)));
        syncBox.querySelectorAll('.dg-srow').forEach(row=>row.hidden=!!filter && row.dataset.status!==filter);
        $meta.textContent = (filter ? syncBox.querySelectorAll('.dg-srow:not([hidden])').length+' af ' : '')+sources.length+' gagnalindir';
      };
      syncBox.innerHTML = sources.map(s=>{
        const st = status(s);
        const age = s.age_days;
        const emailWarn = s.key==='email' && age != null && age >= 2;
        const detail = [s.aukalina, emailWarn ? 'Sæktu Gmail í Bakenda með „Gmail úr skýi“. Fyrir @brunaholf.is þarf brúartölvuna.' : ''].filter(Boolean).map(x=>esc(x)).join('<br>');
        const source = esc(s.label||s.key||'Ónefnd gagnalind');
        const date = s.newest_real ? fmtDate(s.newest_real) : 'Óþekkt';
        const sync = s.last_import ? relTime(s.last_import) : 'óþekkt';
        return `<div class="dg-srow" data-status="${st}">
          <div class="dg-srow-top">
            <span class="dg-srow-label">${source}</span>
            <span class="dg-state">${names[st]}</span>
          </div>
          <div class="dg-srow-real">Nýjustu gögn <b>${esc(date)}</b>${age==null?'':' · '+esc(relDays(age))}</div>
          <div class="dg-srow-sync">Síðast samstillt ${esc(sync)}</div>
          ${detail ? `<details class="dg-more"${emailWarn?' open':''}><summary aria-label="Nánar um ${source}">Nánar</summary><div>${detail}</div></details>` : ''}
        </div>`;
      }).join('');
      if(!sources.length) syncBox.innerHTML = '<div class="dg-loading">Engar gagnalindir.</div>';
      $meta.textContent = sources.length+' gagnalindir';

      // ----- Pósthólf — áminning um hvaða pósthólf þarf að tengja -----
      // Sett sem systkini á eftir #dg-sync (ekki inni í grid-inu).
      const mailHostId = 'dg-mailboxes';
      let mailHost = document.getElementById(mailHostId);
      if(emailAccounts.length){
        if(!mailHost){
          mailHost = document.createElement('div');
          mailHost.id = mailHostId;
          mailHost.className = 'dg-mboxes';
          syncBox.insertAdjacentElement('afterend', mailHost);
        }
        const rows = emailAccounts.map(a=>{
          const st = a.status || 'not_connected';
          // grænn=fresh, gulur=aging, rauður=stale OG not_connected
          const dotCls = st==='fresh' ? 'fresh' : st==='aging' ? 'aging' : 'stale';
          const bad = (st==='stale' || st==='not_connected');
          let line;
          if(st==='fresh')           line = 'Tengt ✓ — nýjast '+esc(relTime(a.newest));
          else if(st==='aging')      line = esc(relTime(a.newest));
          else if(st==='stale')      line = '🔴 Ekki samstillt í '+esc(a.age_days)+' daga';
          else                       line = '🔴 Ekki tengt — tengja í Bakendi „☁️ Gmail úr skýi" (Google) eða Thunderbird (Office365)';
          return `<div class="dg-mbox${bad?' bad':''}">
            <span class="dg-dot ${dotCls}" title="${esc(st)}"></span>
            <span class="dg-mbox-acct">${esc(a.account)}</span>
            <span class="dg-mbox-stat">${line}</span>
          </div>`;
        }).join('');
        mailHost.innerHTML = '<h3 class="dg-h3" style="margin-top:16px">Pósthólf '
          + '<span class="dg-note"></span></h3>'
          + '<div class="dg-mbox-grid">'+rows+'</div>';
      } else if(mailHost){
        mailHost.remove();
      }
    }catch(e){
      if(farinn()) return;
      syncBox.innerHTML = '<div class="dg-err">Villa: '+esc(e.message||e)+'</div>';
      document.getElementById('dg-counts').replaceChildren();
      $meta.textContent = 'Villa við samstillingu';
    }

    // ---------- Yfirlit yfir alla samstillingartakka (föst skrá + ferskleikinn úr Band A) ----------
    try{ teiknaYfirlit(sources); }catch(e){ const yb = document.getElementById('dg-yf-body'); if(yb) yb.innerHTML = '<div class="dg-err">Villa: '+esc(e.message||e)+'</div>'; }

    // ---------- BAND B · Claude mælir með (reiknað úr Band A) ----------
    const recoBox = document.getElementById('dg-reco');
    try{
      const recs = [];
      // Uppfærslu-ábendingar úr ferskleika
      sources.filter(s=>s.status==='aging' || s.status==='stale' || (s.key==='email' && s.age_days>=2)).forEach(s=>{
        const when = s.newest_real ? relTime(s.newest_real) : (s.last_import ? relTime(s.last_import) : 'óþekkt');
        // 2026-07-30: vísanir uppfærðar á LIFANDI leiðirnar (sync-úttekt).
        // Gamla sjálfgefna vísunin benti á Drive-xlsx leiðina sem er RETIRED
        // fyrir Tímaveru, póstur benti á bridge-tölvuna þótt Gmail-ský sé til,
        // og Redder benti á ranga síðu.
        let hint = '→ Bakendi „🔄 Gagna-uppfærslur úr Drive"';
        if(s.key === 'timavera') hint = '→ Bakendi „🕒 Tímavera API" eða Mæting „🔄 Samstilla"';
        else if(s.key === 'invoices') hint = '→ Kröfu yfirlit „🔄 Samstilla Payday"';
        // 29/10/2026 (verkefnalisti fef57da1): Ajour og Redder bentu á Drive-leiðina; lifandi leiðin er brúartakkinn.
        else if(s.key === 'ajour') hint = '→ „↻ Samstilla Ajour" (Landsspítalinn, Gerð Reikninga eða Kröfu yfirlit) — þarf kveikta brúartölvu; „Uppfæra gögn úr Drive" les aðeins síðustu CSV-skrá';
        else if(s.key === 'email') hint = '→ Bakendi „☁️ Gmail úr skýi" — „⬇️ Sækja núna"';
        else if(s.key === 'bank' || s.key === 'islandsbanki') hint = '→ Bókhald › Banki — flytja inn nýtt hreyfinga- eða kortayfirlit (eða setja skrána í Innhólf bókhaldsins)';
        else if(s.key === 'teya') hint = '→ Bókhald › Teya-uppgjör — „Uppfæra" sækir nýjar uppgjörsskýrslur, eða flytja inn færsluskýrslu (CSV)';
        else if(s.key === 'redder') hint = '→ „↻ Samstilla Redder" (Gerð Reikninga eða Kröfu yfirlit); varaleið: Efniskostnaður „🔍 Lesa Redder úr Drive"';
        recs.push(`Uppfæra <b>${esc(s.label||s.key)}</b> (nýjustu gögn ${esc(when)}) <span class="dg-li-sub">${esc(hint)}</span>`);
      });
      // Verkstaðir án reiknings (sama endapunktur og Yfirlit notar)
      try{
        const wr = await fetch('/api/worksites?year=combined');
        if(wr.ok){
          const wj = await wr.json();
          const n = wj?.summary?.worksites_with_no_invoice || 0;
          if(n > 0){
            recs.push(`<b>${n}</b> verkstaðir án reiknings — gleymt að rukka? <a class="dg-reco-act" data-go="verkstadir">Sjá Verkstaðir →</a>`);
          }
        }
      }catch(_){ /* defensive — sleppum ef verkstaða-kall klikkar */ }
      if(farinn()) return;   // verkstaðakallið er hægt — #dg-reco og #dg-mail geta verið horfin

      if(recs.length){
        recoBox.innerHTML = '<ul class="dg-list">'+recs.map(x=>`<li>${x}</li>`).join('')+'</ul>';
      } else if(!sources.length || sources.some(s=>s.status!=='fresh')){
        recoBox.innerHTML = '<div class="dg-loading">Ekki tókst að staðfesta stöðu allra gagnalinda.</div>';
      } else {
        recoBox.innerHTML = '<div class="dg-ok">✓ Allt í góðu — engar aðgerðir í bið.</div>';
      }
      recoBox.querySelectorAll('[data-go]').forEach(a=> a.onclick = ()=> goTab(a.dataset.go));
    }catch(e){
      recoBox.innerHTML = '<div class="dg-err">Villa: '+esc(e.message||e)+'</div>';
    }

    // ---------- BAND C · Nýjustu póstar ----------
    const mailBox = document.getElementById('dg-mail');
    try{
      if(!recentEmails.length){
        mailBox.innerHTML = '<div class="dg-loading">Engir nýlegir póstar (eða e-mail samstilling úti).</div>';
      } else {
        const newest = recentEmails[0];
        const head = `<div class="dg-li-sub" style="margin-bottom:6px">${recentEmails.length} nýjustu — nýjasti ${esc(relTime(newest.received_at))}.</div>`;
        const list = '<ul class="dg-list">'+recentEmails.slice(0,5).map(m=>`
          <li><span class="dg-m-time">${esc(relTime(m.received_at))}</span>
            <span class="dg-m-from">${esc(m.from||'—')}</span>
            <span class="dg-li-sub">${esc(m.subject||'(án efnis)')}</span></li>`).join('')+'</ul>';
        mailBox.innerHTML = head + list + '<div class="dg-foot"><a data-go="inbox">→ Opna Inbox</a></div>';
        mailBox.querySelectorAll('[data-go]').forEach(a=> a.onclick = ()=> goTab(a.dataset.go));
      }
    }catch(e){
      mailBox.innerHTML = '<div class="dg-err">Villa: '+esc(e.message||e)+'</div>';
    }

    if($refresh) $refresh.disabled = false;
  }

  // ---------- BAND D · Verkefni (úr state — engin API) ----------
  function renderTodos(){
    const box = document.getElementById('dg-todo');
    if(!box) return;
    try{
      const groups = []; // {label, items:[text]}
      let openCount = 0;
      // Mín verkefni (checklist [{text,done,group}])
      const mv = (state.tabs||[]).find(x=>x.id==='minverkefni');
      if(mv && Array.isArray(mv.checklist)){
        const byGroup = {};
        mv.checklist.filter(it=>it && !it.done).forEach(it=>{
          const g = it.group || 'Mín verkefni';
          (byGroup[g] = byGroup[g] || []).push(it.text||'');
          openCount++;
        });
        Object.keys(byGroup).forEach(g=> groups.push({label:g, items:byGroup[g]}));
      }
      // Anni & Aggi (twoCol.{Aggi,Anni}.items [{text,done}])
      const ok = (state.tabs||[]).find(x=>x.id==='okkarVerkefni');
      if(ok && ok.twoCol){
        ['Anni','Aggi'].forEach(who=>{
          const items = (ok.twoCol[who] && Array.isArray(ok.twoCol[who].items)) ? ok.twoCol[who].items : [];
          const open = items.filter(it=>it && !it.done).map(it=>it.text||'');
          if(open.length){ groups.push({label:who, items:open}); openCount += open.length; }
        });
      }
      if(!groups.length){
        box.innerHTML = '<div class="dg-ok">✓ Engin opin verkefni.</div>';
        return;
      }
      // cap ~8 items across groups
      let shown = 0; const cap = 8; let html = '';
      for(const g of groups){
        if(shown >= cap) break;
        html += `<div class="dg-grp">${esc(g.label)}</div><ul class="dg-list">`;
        for(const it of g.items){
          if(shown >= cap) break;
          html += `<li>${esc(it)}</li>`;
          shown++;
        }
        html += '</ul>';
      }
      const more = openCount > shown ? ` <span class="dg-li-sub">(+${openCount-shown} til viðbótar)</span>` : '';
      box.innerHTML = `<div class="dg-li-sub" style="margin-bottom:6px">(${openCount} opin)${more}</div>`
        + html
        + '<div class="dg-foot"><a data-go="minverkefni">→ Mín verkefni</a></div>';
      box.querySelectorAll('[data-go]').forEach(a=> a.onclick = ()=> goTab(a.dataset.go));
    }catch(e){
      box.innerHTML = '<div class="dg-err">Villa: '+esc(e.message||e)+'</div>';
    }
  }

  if($refresh) $refresh.onclick = load;
  renderTodos();
  load();
}
