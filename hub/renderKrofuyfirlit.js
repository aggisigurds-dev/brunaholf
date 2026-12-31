/* hub/renderKrofuyfirlit.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderKrofuyfirlit

async function renderKrofuyfirlit(t){
  const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // Merkið við minnispunkt; punktur sem þjónninn staðfesti ekki segir það þar til næsta vistun tekst.
  function kyPunktMerki(ovistad){ return ovistad ? '⚠ Ekki vistað' : '📝'; }
  const fmtKr = n => (Math.round(Number(n)||0)).toLocaleString('is-IS').replace(/,/g,'.') + ' kr';
  // Boss-þema: talan sjálf í mono/Playfair, „kr" sem lítill hali (.boss-kr).
  const fmtNum = n => (Math.round(Number(n)||0)).toLocaleString('is-IS').replace(/,/g,'.');
  const emptyBox = txt => `<div class="boss-panel kyf-empty"><span class="boss-medallion ghost">🔥</span><span>${esc(txt)}</span></div>`;
  const fmtDate = iso => { if(!iso) return '—'; const d=new Date(iso); if(isNaN(d)) return '—';
    return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear(); };
  const ktDigits = s => String(s||'').replace(/\D+/g,'');

  // Aldurs-tákn: grænt ≤30d · gull-blek 31–60d · terra >60d — mono „31D" (Boss).
  /* Aldurspilla á ÓSEND drög eldri en 3 mánaða (mál #1143, samþykkt 09.10.2026:
   * „líka eldri en 3 mánaða (merkt með aldri)"). Mánaðar-platan segir HVAÐA mánuður;
   * þessi segir HVE GAMALT, af því að „feb ’26" er ekki það sama og „8 mán ógreitt"
   * þegar 57 raðir koma inn í einu. Reiknað úr work_month, ekki úr gjalddaga —
   * ósend drög eiga engan gjalddaga. */
  function aldursPilla(workMonth){
    if(!workMonth) return '';
    const m = /^(\d{4})-(\d{2})$/.exec(String(workMonth));
    if(!m) return '';
    const man = (_now.getFullYear() - +m[1]) * 12 + (_now.getMonth() + 1 - +m[2]);
    if(man < 4) return '';
    const cls = man >= 12 ? 'ogreitt' : man >= 6 ? 'osent' : 'greitt';
    return '<span class="boss-badge ' + cls + ' ky-num" style="padding:1px 7px;font-size:10.5px" '
      + 'title="Vinnumánuðurinn er ' + esc(monthPeriod(workMonth)) + ' — ' + man + ' mánuðum eldri en þessi. Drögin eru ósend.">'
      + man + ' MÁN</span>';
  }
  function agingPill(days){
    if(days==null) return '';
    const cls = days>60 ? 'ogreitt' : days>30 ? 'osent' : 'greitt';
    return '<span class="boss-badge '+cls+' ky-num" style="padding:1px 7px;font-size:10.5px">'+days+'D</span>';
  }
  // ── Stöðulanan (19.10.2026, Agnar: „more visual status indicator … in kind of a
  // straight line downward the whole page") — EITT stöðumerki á hverja röð og hvern
  // fyrirtækjahaus, alltaf í sama dálki vinstra megin (.ky-st, CSS í css/theme.css).
  // Orðin og liturinn segja það sama; rautt er eina merkið sem kallar á viðbrögð.
  // Röðin hér er líka forgangsröðin fyrir hausinn (fyrsta sem finnst ræður).
  const KY_STODUR = {
    ogreitt: ['Ógreitt í Payday', 'Reikningur í Payday, gjalddagi liðinn'],
    liklega: ['Líklega greitt',   'Innborgun fannst í banka — staðfestu með ✓ Greitt'],
    payday:  ['Í Payday',         'Reikningur sendur úr Payday, bíður gjalddaga'],
    osent:   ['Ósent',            'Drög tilbúin, ekki send'],
    bokun:   ['Sent í bókun',     'Skjölin farin á bókarann. Telur með ógreiddu þar til krafan í Payday parast við drögin'],
    send:    ['Krafa send',       'Krafan merkt send — kemur í Ógreitt þegar Payday skilar henni'],
    timi:    ['Áunnið',           'Vinna líðandi mánaðar, engin drög enn'],
    drogaun: ['Áunnið',           'Drög líðandi mánaðar — færast í Ósent þegar mánuðurinn er liðinn'],
    eftir:   ['Ósent',            'Mánuðurinn er liðinn: unnið en engin drög til enn']
  };
  // Liðinn mánuður er ÓSENDUR, ekki áunninn (Agnar 04.12.2026: „nóv ætti núna að flokkast sem ósent").
  const kyLidinn = inv => !!(inv && inv.work_month && String(inv.work_month) < new Date().toISOString().slice(0,7));
  function kyStada(inv, tier){
    if(tier===1) return inv.bidur_porun ? 'bokun' : inv.likely_paid ? 'liklega' : (inv.days_overdue!=null && inv.days_overdue>0) ? 'ogreitt' : 'payday';
    // Agnar 05.12.2026: „ósent er liðinn mánuður, áunnið er núverandi mánuður". Drög líðandi mánaðar teljast í Áunnið
    // (splitMon í renderList) og merkið segir það sama — áður stóð „Ósent" á röðinni en upphæðin í Áunnið.
    if(tier===2) return sentMarked(inv) ? 'send' : inv.sent ? 'bokun' : (inv.work_month && !kyLidinn(inv)) ? 'drogaun' : 'osent';
    return kyLidinn(inv) ? 'eftir' : 'timi';
  }
  function kyStadaPilla(key){
    const s = KY_STODUR[key]; if(!s) return '';
    const cls = key==='eftir' ? 'osent' : key==='drogaun' ? 'timi' : key;
    return '<span class="ky-st ky-st-'+cls+'" title="'+esc(s[1])+'"><b></b>'+esc(s[0])+'</span>';
  }
  // (Merkið var líka á fyrirtækjahausnum — Agnar 19.10.2026: „Dont put it in front of the
  //  company name" — svo það er aðeins á röðunum.)
  // Aðgerðatakki 46×42 (Boss): fílabeins-lykill; filled=true → grænn lykill
  // (staðfest/sent/skjal til). Liturinn (color) er ekki notaður lengur — CSS ræður.
  function kyAbtn(cls,extra,glyph,label,color,title,filled){
    return '<button class="'+cls+' ky-abtn'+(filled?' on':'')+'" '+extra+' type="button" title="'+esc(title)+'">'+
      '<span>'+glyph+'</span><span>'+esc(label)+'</span></button>';
  }

  // ── Þrepaskipt (stepped) útgáfa: 3 þrep top→bottom + lifandi summu-spjöld ──
  // Reiknistærðfræði þreps 3 (Tímavera-áætlun) er tekin ÓBREYTT úr renderGerdReikninga.
  const isGata = name => /landsspítal|landsspital|nlsh|heklu|dalvegur 30/i.test(name||'');
  const NON_BILLABLE = /almennt|veikindi|sick|work at home|kaffi|fundir|orlof|frí|slökkvit|slokkvit/i;
  let PG = {};
  // Verðskrá → síðustu drög verksins → sjálfgefið (js/taxtar.js)
  const taxtiFyrir = name => BhTaxtar.fyrir(PG[name], Object.values(REVIEWS).filter(d => d.worksite_name === name),
    Object.keys(HOURS).filter(k => HOURS[k] > 0 && k.startsWith(name + '|')).map(k => k.slice(name.length + 1)));
  function rateFor(name){ const pg=PG[name]||{}; return { dv:taxtiFyrir(name).dv, vsk:Number(pg.vsk_pct)||24, customer:pg.customer_name||'' }; }

  const MNAMES = ['jan.','feb.','mars','apríl','maí','júní','júlí','ágúst','sept.','okt.','nóv.','des.'];
  const monthLbl = ym => { if(!ym) return ''; const [y,m]=String(ym).split('-'); return (MNAMES[+m-1]||m)+' '+y; };
  const dayMon = iso => { if(!iso) return ''; const d=new Date(iso); if(isNaN(d)) return ''; return d.getDate()+'. '+(MNAMES[d.getMonth()]||''); };
  // Stuttur mánaðar-stimpill fyrir röð-skönnun ("des ’25") + fullt tímabil ("Desember 2025").
  // Tekur bæði heilt ISO-dagsetningastreng OG YYYY-MM (þrep 3 vinnumánuð).
  const YR2 = ['jan','feb','mar','apr','maí','jún','júl','ágú','sep','okt','nóv','des'];
  const FULLMON = ['Janúar','Febrúar','Mars','Apríl','Maí','Júní','Júlí','Ágúst','September','Október','Nóvember','Desember'];
  const monthTag = v => { if(!v) return ''; const s=String(v); const d=new Date(s.length===7?s+'-01':s); if(isNaN(d)) return ''; return YR2[d.getMonth()]+' ’'+String(d.getFullYear()).slice(-2); };
  /* 15.10.2026 — Agnar: „Skráðu þá tímabilið sept-okt 26".
   * Samreikningur spannar fleiri en einn mánuð; merkið sýndi aðeins þann
   * seinni, svo reikningur sem nær yfir tvo mánuði leit út eins og eins
   * mánaðar reikningur. Sami ártalsstimpill er ekki endurtekinn:
   *   sama ár      → „sep–okt ’26"
   *   sitt hvort ár → „des ’25–jan ’26" */
  // 16.10.2026 (Agnar: „setja inn tímabilið sem er á tímaskýrslunum, því þarna er í raun ágúst tímar, en sent út í
  // september"): drögin sem röð á. Þrep 2 = sín eigin drög (worksite|work_month). Þrep 1 = payday_invoice_id → id,
  // annars sami verkstaður + sama upphæð (±2 kr) þegar aðeins EIN drög passa. Engin ágiskun annars (ekkert merki).
  const vinnuDrog = (inv, tier) => { try{
    if(tier === 2 && inv.worksite && inv.work_month) return REVIEWS[inv.worksite + '|' + inv.work_month] || null;
    if(tier !== 1) return null;
    const all = Object.values(REVIEWS || {}).filter(Boolean);
    const byId = inv.id != null ? all.find(d => d.payday_invoice_id != null && String(d.payday_invoice_id) === String(inv.id)) : null;
    if(byId) return byId;
    const ws = inv.worksite || (inv.draft_match && inv.draft_match.worksite) || ''; if(!ws) return null;
    const amt = Math.round(Number(inv.amount) || 0); if(!(amt > 0)) return null;
    const hits = all.filter(d => d.worksite_name === ws && Math.abs(Math.round(Number(d.total_m_vsk) || 0) - amt) <= 2);
    return hits.length === 1 ? hits[0] : null;
  }catch(_){ return null; } };
  // Tímabilsmerki: period_from/period_to úr drögunum, annars mánuðurinn allur. Gull þegar vinnumánuður ≠ reikningsmánuður.
  const periodTag = (inv, tier) => {
    const d = vinnuDrog(inv, tier); if(!d) return '';
    const wm = String(d.work_month || ''); const sidasti = wm ? String(new Date(+wm.slice(0,4), +wm.slice(5,7), 0).getDate()).padStart(2,'0') : '';
    const fra = String(d.period_from || (wm ? wm + '-01' : '')).slice(0,10), til = String(d.period_to || (wm ? wm + '-' + sidasti : '')).slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(fra) || !/^\d{4}-\d{2}-\d{2}$/.test(til)) return '';
    const dm = x => x.slice(8,10) + '/' + x.slice(5,7);
    const vinnuMan = fra.slice(0,7), reikMan = String(inv.gjalddagi || inv.work_month || '').slice(0,7);
    const misr = !!(reikMan && vinnuMan !== reikMan);
    return '<span class="boss-perotag' + (misr ? ' misr' : '') + '" title="Vinnutímabil skv. tímaskýrslu' + (misr ? ' — annar mánuður en reikningsmánuðurinn (' + esc(monthTag(reikMan + '-01')) + ')' : '') + '">Tímabil ' + dm(fra) + '–' + dm(til) + '</span>';
  };
  const monthTagSpan = ms => {
    const l = [...new Set((ms||[]).filter(Boolean))].sort();
    if(!l.length) return '';
    if(l.length === 1) return monthTag(l[0]);
    const f = l[0], s2 = l[l.length-1];
    const ar = x => String(x).slice(0,4), man = x => YR2[+String(x).slice(5,7)-1] || '';
    return ar(f) === ar(s2)
      ? man(f)+'–'+man(s2)+' ’'+ar(s2).slice(-2)
      : monthTag(f)+'–'+monthTag(s2);
  };
  const monthPeriod = v => { if(!v) return '—'; const s=String(v); const d=new Date(s.length===7?s+'-01':s); if(isNaN(d)) return '—'; return FULLMON[d.getMonth()]+' '+d.getFullYear(); };
  const isoM = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
  const _now = new Date();
  const CUR_MONTH = isoM(_now);
  const PREV_MONTH = isoM(new Date(_now.getFullYear(), _now.getMonth()-1, 1));
  // Sýna núverandi + 3 aftari mánuði af óinnheimtri vinnu (ekki bara 2) svo eldri
  // óreikningaðir mánuðir (t.d. júní) detti ekki þögult út — „Kröfur í vinnslu"
  // eiga að sýna öll verk með tímavera-tíma, líka eldri en fyrri mánuður.
  const MONTHS_BACK = 3;
  const WINDOW = Array.from({length: MONTHS_BACK + 1}, (_, k) => isoM(new Date(_now.getFullYear(), _now.getMonth() - k, 1)));

  // Falin/greidd merki — lifa í krofur_yfirlit_meta (bakendi). hiddenSet er líka
  // afritað í localStorage svo þrep-3 raðir (reiknaðar í vafra) haldast faldar
  // milli endurhleðslna; þrep 1/2 eru síuð af bakendanum sjálfum.
  const HKEY = 'ky_hidden_v1';
  let hiddenSet = new Set(); try{ hiddenSet = new Set(JSON.parse(localStorage.getItem(HKEY)||'[]')); }catch(_){}
  let serverHidden = new Set();   // faldar inv_keys frá bakenda (meta.hidden) — EKKI geymt í localStorage
  const paidSet = new Set();
  const persistHidden = () => { try{ localStorage.setItem(HKEY, JSON.stringify([...hiddenSet])); }catch(_){} };
  // Röð er falin ef bakendinn segir það (inv.hidden / serverHidden úr meta) EÐA
  // notandinn faldi hana núna (hiddenSet í localStorage). serverHidden er sótt í
  // hverri hleðslu svo þrep-3 (reiknað í vafra, hefur ekkert inv.hidden) haldist
  // falið þvert á tæki/vafra — það var ástæðan fyrir að faldar „poppuðu upp" hjá hinum.
  // 25.11.2026 (Agnar: „Já, laga það"): FALIÐ ER AÐEINS ÞAÐ SEM ÞJÓNNINN SEGIR. Staðbundna felan (hiddenSet, localStorage
  // ky_hidden_v1) lét sömu síðu sýna ólíkt Ósent/Samtals á ólíkum vélum (mælt: „Dalvegur 18", 185.160 kr, falin aðeins á vél
  // Agnars) og cg_entries flakkaði eftir því hvaða vél opnaði síðast — gegn reglu 15.10.2026. hiddenSet er nú aðeins LESIÐ til
  // að bjóða upp á að færa gamla staðbundna felu á þjóninn (borðinn .kyf-lokal-banner), aldrei til að fela.
  const invHidden = inv => !!(inv && (inv.hidden || serverHidden.has(inv.inv_key)));
  // Bjartsýnis-uppfærsla: setja hidden-flagg beint á in-memory röð (öll þrep).
  function setInvHidden(key, val){
    for(const bag of [state.data&&state.data.tier1, state.data&&state.data.tier2, state.tier3])
      for(const d of ((bag&&bag.debtors)||[])) for(const iv of (d.invoices||[])) if(iv.inv_key===key) iv.hidden = val;
  }
  // 10.09.2026 — invHidden() les FJÓRAR heimildir með OR. Gleymist ein þeirra reisir
  // renderList() feluna upp aftur í sömu andrá og hún var afvirkjuð, og aðeins HÖRÐ
  // endurhleðsla lagar það. Þess vegna er þetta EINA leiðin sem má breyta feluninni:
  // hún snertir allar heimildirnar í einu og er samhverf (falið ↔ ekki falið).
  function beitaHidden(key, falid){
    // 25.11.2026: ekkert skrifað í staðbundnu feluna lengur — aðeins hreinsað úr henni (þjónninn ræður)
    if(hiddenSet.delete(key)) persistHidden();
    if(falid) serverHidden.add(key); else serverHidden.delete(key);
    if(state.data){
      if(!Array.isArray(state.data.hidden_keys)) state.data.hidden_keys = [];
      const an = state.data.hidden_keys.filter(k => k !== key);
      state.data.hidden_keys = falid ? an.concat([key]) : an;
    }
    setInvHidden(key, falid);
  }
  // Vistar feluna OG LES SVARIÐ TIL BAKA. Bakendinn skilar röðinni eins og hún ER í
  // gagnagrunninum (Prefer: return=representation → { ok:true, meta:{ inv_key, hidden … } }),
  // svo við þurfum ekki að GISKA á að skrifin hafi skilað sér.
  //   { ok:false }                     → skrifin komust ekki á þjóninn.
  //   { ok:true, hidden, stadfest }    → `hidden` er ÞJÓNSGILDIÐ, ekki það sem við báðum um.
  // r.ok eitt og sér dugar ekki: 200 með óvæntum bol (t.d. villusíða frá Netlify) leit
  // áður út nákvæmlega eins og heppnuð vistun.
  async function vistaHidden(key, falid){
    let r;
    try{
      r = await fetch('/api/krofur-yfirlit',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({action:'save', inv_key:key, hidden:falid})});
    }catch(_){ return { ok:false }; }
    if(!r.ok) return { ok:false };
    const j = await r.json().catch(()=>null);
    const m = j && j.meta;
    // Ef svarið ber ekki meta.hidden (eldri útgáfa af fallinu) treystum við r.ok og notum
    // gildið sem við báðum um — skrifin fóru í gegn, við fáum bara enga staðfestingu á því.
    const fraThjoni = (m && typeof m.hidden === 'boolean') ? m.hidden : null;
    return { ok:true, hidden: fraThjoni === null ? falid : fraThjoni, stadfest: fraThjoni !== null };
  }

  /* 15.10.2026 — Agnar: „geturðu síðan leyft mér að haka við fleirri filters í
   * einu... eins og bæði ósent og tími eftir".
   *
   * Áður var tierFilter EINN strengur, svo þrepin útilokuðu hvert annað og
   * „Allt" var eina leiðin til að sjá tvö í einu — en hún dregur líka inn
   * þriðja þrepið sem hann vildi ekki sjá. Núna:
   *   company / likely → sjálfstæðir hamir (ein sýn í einu, óbreytt)
   *   tiers            → þrepin, og tierSel segir hver þeirra eru hökuð
   * „Allt" er því ekki lengur sérstakt ástand heldur „öll þrjú hökuð". */
  const state = { data:null, tier3:null, sort:'amount_desc', search:'', tierFilter:'company', tierSel:new Set(['t1','t2','t3']), newest:null, showHidden:false, pgFailed:false, wsFailed:false, nlFailed:false, t3ok:false, opid:{ porun:false, greitt:false } };
  // ── Sameina drög (tier 2): valstaða ──────────────────────────────────────
  let t2SelectMode = false;
  const t2Selected = new Map();  // inv_key → invoice object (tier-2 gerd-drög only)
  // ── 📑 PDF-pakki til yfirferðar (19.12.2026, Agnar: „hakað við nokkrar kröfur svo efnislistinn og tímablaðið komi fyrir hvert í eitt
  // pdf skjal … svo ég geti sent það til yfirmanns“). Hakið er vinnuval stundarinnar (eins og t2Selected), ekki staða gagna — ekkert
  // vistast. Röðin í Map er röðin sem hakað var; hún er röðin í PDF-inu. Smíðin: js/krofu-pakki.js + /api/krofu-pakki.
  const pakkiVal = new Map();    // inv_key → true
  let pakkiBusy = false, pakkiNidurst = null;
  // Efnislisti/Tímaskjal Drive-tenglar per „<verkstaður>|<mánuður>" (fyllt í load()).
  let EFDOCS = {};
  // invoice_drafts-raðir per „<verkstaður>|<mánuður>" — yfirferðar-staða (👔):
  // review_requested/review_confirmed_* dálkarnir, sjá yfirferd.html.
  let REVIEWS = {};
  // Tímavera-tímar + Redder-efniskostnaður per „<verkstaður>|<mánuður>" (fyrir Ósendar-reitina).
  let HOURS = {}, REDDER = {};

  $view.innerHTML = `
    <div class="kyf-wrap">
      <button class="kyf-mobile kyf-tools-toggle" type="button" aria-expanded="false">Verkfæri</button>
      <div class="kyf-head">
        <div>
          <div class="boss-kicker">Innheimta · ${FULLMON[_now.getMonth()]} ${_now.getFullYear()}</div>
          <h1 class="boss-h1" style="margin-top:6px">Kröfuyfirlit</h1>
          <div class="boss-sub" id="kyf-meta">Þrepaskipt kröfu-yfirlit — ógreitt → ósent → tími eftir · Sækir…</div>
          <div class="boss-meta" id="kyf-fresh">Síðasta uppfærsla: …</div>
        </div>
        <div class="kyf-actions kyf-print-hide">
          <div class="boss-labeled"><span class="lbl">Sýn</span><button class="val kyf-me" type="button" title="Hver ert þú? — nafnið er skráð á vinnuflæði-skref (staðfest/sent/klárt) svo hinn sér hver gerði hvað">👤 <span class="kyf-me-lbl"></span><span style="color:var(--muted);font-size:11px">▾</span></button></div>
          <button class="boss-btn ivory kyf-go-fjarmal" type="button" title="Opna Fjármála-yfirlit">💰 Fjármála-yfirlit</button>
          <button class="boss-btn obsidian kyf-go-gerd" type="button" title="Opna Gerð Reikninga">🧾 Gerð Reikninga</button>
        </div>
      </div>

      <div class="kyf-syncs kyf-print-hide">
        <span data-sync-workflow="payday" data-sync-label="Payday"></span>
        <span data-sync-workflow="timavera" data-sync-label="Tímavera"></span>
        <span data-sync-workflow="ajour" data-sync-label="Ajour"></span>
        <span data-sync-workflow="redder" data-sync-label="Redder"></span>
        <span class="hub-sync kyf-deep" title="Djúp-samstilling: sækir ALLAR vinnufærslur valda tímabilsins beint úr Tímaveru og speglar þær — færslur sem er breytt eða eytt í tímaveru.is uppfærast hér líka.&#10;&#10;Venjulegi „Samstilla Tímavera" takkinn nær 30 daga aftur og sjálfvirka keyrslan 2 síðustu daga (á 2 tíma fresti) + 60 daga á nóttunni. Breytingar á eldri mánuðum (t.d. júlí lagaður í september) nást ÞVÍ AÐEINS með þessum takka.&#10;&#10;Öryggisþak: ef yfir 30% raða gluggans myndu eyðast er speglun stöðvuð og það sýnt hér.">
          <select id="kyf-deep-days" title="Hve langt aftur á að spegla">
            <option value="31">1 mánuður</option>
            <option value="62">2 mánuðir</option>
            <option value="92" selected>3 mánuðir</option>
            <option value="183">6 mánuðir</option>
            <option value="366">12 mánuðir</option>
          </select>
          <button type="button" id="kyf-deep-btn">⏬ Djúp-samstilla Tímaveru</button>
          <span class="d"><span class="dot"></span><span class="txt" id="kyf-deep-txt">nær líka í breyttar eldri færslur</span></span>
        </span>
      </div>

      <div class="kyf-cards"></div>

      <div class="boss-panel kyf-toolbar kyf-print-hide">
        <input class="kyf-search boss-field" type="search" placeholder="Leita (viðskiptavinur · kt · R-nr)…">
        <button class="kyf-mobile kyf-pick" type="button" aria-pressed="false" title="Velja kröfur í PDF-pakka">PDF-val</button>
        <div class="boss-seg kyf-vfs">
          ${[['company','🏢 Fyrirtæki'],['all','Allt'],['t1','Ógreitt'],['likely','🏦 Líklega greitt'],['t2','Ósent'],['t3','Áunnið'],['greitt','✅ Greitt']].map(([k,label])=>
            `<button class="kyf-vf${k==='company'?' active':''}" data-vf="${k}" type="button">${label}</button>`).join('')}
        </div>
        <div class="kyf-right">
          <select class="kyf-sort boss-btn ivory sm" title="Raða">
            <option value="amount_desc">💰 Upphæð hæst</option>
            <option value="amount_asc">💰 Upphæð lægst</option>
            <option value="oldest_due">📅 Elsti gjalddagi</option>
            <option value="name">🔤 Nafn A–Ö</option>
          </select>
          <button class="kyf-new boss-btn gold sm" type="button" title="Stofna splunkunýtt verk handvirkt — verkstaður, greiðandi, klst og upphæð slegin inn frá grunni">➕ Stofna nýtt verk</button>
          <button class="kyf-print boss-btn ivory sm" type="button" title="Prenta stílhreint yfirlit (án stjórntækja)">🖨 Prenta</button>
          <button class="kyf-refresh boss-btn ivory sm" type="button">↻ Sækja</button>
          <button class="kyf-hidden-toggle boss-btn outline-gold sm" type="button" title="Sýna/fela faldar kröfur" style="display:none"></button>
        </div>
      </div>

      <div class="kyf-subrow">
      <details class="kyf-help boss-panel">
        <summary>❓ Hvað þýðir þetta? <span style="font-weight:500;color:var(--muted)">— smelltu til að opna skýringu</span></summary>
        <div class="kyf-help-body">
          <div style="font-weight:700;color:var(--ink);margin-bottom:4px">Þrepin þrjú</div>
          <div><b>🔴 Ógreiddar</b> — reikningar sem eru <b>sendir</b> en enn óborgaðir (Payday SENT + Landsbanki + handvirkir).</div>
          <div><b>🟡 Ósendar</b> — <b>liðnir mánuðir</b> sem á eftir að senda: drög, og unnin vinna sem á engin drög enn (enginn gjalddagi enn).</div>
          <div><b>⚪ Áunnið í mánuðinum</b> — vinna <b>líðandi mánaðar</b> sem er unnin en enn ekki send í bókun / komin í Payday (Tímavera-tímar × dagvinnutaxti m.vsk <b>+ ósend drög mánaðarins</b> = áætlaðar tekjur í pípunni).</div>
          <div style="font-weight:700;color:var(--ink);margin:10px 0 4px">💡 Pörun við Payday</div>
          <div>Drög sem eru <b>send í bókun</b> parast sjálf þegar <b>einn</b> Payday-reikningur kemur til greina (sami greiðandi, sama upphæð, ekki eldri en verkið). Annars birtast tillögur á röðinni með <b>Þetta er reikningurinn</b>. Allt parað sést neðst undir „Paraðar við Payday" með <b>↩ Aftengja</b>. Ekkert breytist í Payday.</div>
          <div style="font-weight:700;color:var(--ink);margin:10px 0 4px">Aldurs-litir (gjalddagi)</div>
          <div><span class="boss-badge greitt">grænt ≤30D</span> &nbsp;<span class="boss-badge osent">gull 31–60D</span> &nbsp;<span class="boss-badge ogreitt">terra &gt;60D</span> — hve langt síðan gjalddagi rann út.</div>
          <div style="font-weight:700;color:var(--ink);margin:10px 0 4px">🏦 Líklega þegar greitt</div>
          <div>Reikningur sem er enn „ógreiddur" í Payday <b>en fannst greiddur beint í banka</b> (sama kt + upphæð). Yfirfarðu og smelltu <b>✓ Greitt</b> til að staðfesta. „<b>+vextir</b>" = bankagreiðslan var hærri (dráttarvextir).</div>
        </div>
      </details>
      <!-- 20.10.2026 (Agnar: „síðustu payday greiðslur, dagsetningu og upphæð í frekar litlum dálk til hægri"): 5 nýjustu greiðslur
           (Payday, PAID) úr /api/krofu-greidslur. Fimm raðir frá fyrsta ramma (—) svo hæðin hoppar ekki þegar gögnin koma. -->
      <aside class="kyf-greidslur boss-panel" aria-label="Síðustu greiðslur í Payday">
        <div class="kg-h">Síðustu greiðslur · Payday</div>
        ${[0,1,2,3,4].map(()=>'<div class="kg-r"><span class="kg-d">—</span><span class="kg-n">&nbsp;</span><span class="kg-a">—</span></div>').join('')}
      </aside>
      </div>

      <div class="kyf-warn"></div>
      <div class="kyf-lp-banner"></div>
      <div class="kyf-lokal-banner"></div>

      <div class="kyf-t2-bar">
        <span class="kyf-t2-bar-lbl"></span>
        <button class="kyf-t2-combine-btn boss-btn gold sm" type="button">🔗 Sameina valdar →</button>
        <button class="kyf-t2-clear-btn boss-btn header sm" type="button">✗ Hreinsa</button>
      </div>
      <div class="kyf-list"></div>
      <!-- 19.12.2026: stikan er EFTIR listanum — sticky bottom heldur aðeins við neðri brún þegar hún er fyrir neðan sjónsviðið; fyrir ofan listann hvarf hún um leið og skrunað var framhjá henni. -->
      <div class="kyf-pk-bar" role="region" aria-label="PDF-pakki til yfirferðar">
        <span class="kyf-pk-lbl"></span>
        <button class="kyf-pk-go boss-btn gold sm" type="button">📑 Sækja PDF-pakka</button>
        <button class="kyf-pk-share boss-btn ivory sm" type="button" style="display:none">📤 Deila</button>
        <button class="kyf-pk-clear boss-btn header sm" type="button">✗ Hreinsa</button>
        <div class="kyf-pk-msg" aria-live="polite"></div>
      </div>
    </div>`;

  // Group flat tier-3 rows into debtor-cards { customer, kt, invoices, outstanding_kr, oldest_due }.
  // Farsímasýn sýnir sömu aðgerðir og PDF-val og tölvusýn. Ekki endurteikna listann
  // þegar skipt er um sýn, svo opnar raðir og óvistaður punktur haldist.
  const mobileWrap = $view.querySelector('.kyf-wrap');
  const toolsBtn = mobileWrap.querySelector('.kyf-tools-toggle');
  toolsBtn.onclick = () => {
    const open = mobileWrap.classList.toggle('kyf-tools-open');
    toolsBtn.setAttribute('aria-expanded', String(open));
    toolsBtn.textContent = open ? 'Loka' : 'Verkfæri';
  };
  const pickBtn = mobileWrap.querySelector('.kyf-pick');
  function showPick(show){
    mobileWrap.classList.toggle('kyf-picking', show);
    pickBtn.setAttribute('aria-pressed', String(show));
    pickBtn.textContent = show ? 'Ljúka vali' : 'PDF-val';
  }
  pickBtn.onclick = () => showPick(!mobileWrap.classList.contains('kyf-picking'));

  function groupTier3(rows){
    const by = new Map();
    for(const r of rows){
      const gk = r.kt || String(r.customer||'').toLowerCase();
      let g = by.get(gk);
      if(!g) by.set(gk, g = { kt:r.kt||'', customer:r.customer, invoices:[], outstanding_kr:0, oldest_due:null });
      g.invoices.push(r); g.outstanding_kr += r.amount;
    }
    const debtors = [...by.values()].sort((a,b)=>b.outstanding_kr-a.outstanding_kr);
    debtors.forEach(d=>d.invoices.sort((a,b)=>b.amount-a.amount));
    return { debtors, total:debtors.reduce((a,d)=>a+d.outstanding_kr,0), n:rows.length, debtor_count:debtors.length };
  }

  // Þrep 3 — reiknað í vafra úr /api/worksites (+ pricing-guide + nlsh-stada).
  /* Mál #1143 (b), samþykkt 09.10.2026: „drög merkt overdue fá nýja tíma reiknaða
   * inn eins og önnur". overdue = ÓRUKKAÐ (docs/ — Rukkunargögn merking), svo slík
   * drög eru ekki frágengin og viðbótartímar eftir vistun eiga að sjást eins og
   * á draft. Fast verð (fixed_total) stöðvar viðbótina áfram, eins og áður. */
  const OSEND_DROG = new Set(['draft', 'overdue']);

  async function computeTier3(){
    // Aðgreina raunverulega sóknar-villu (net/HTTP) frá löglega tómu svari svo
    // við föllum ekki hljóðlega á sjálfgefna taxta og sýnum rangar áætlanir.
    let pgFail=false, wsFail=false, nlFail=false;
    const [ws, pg, nl, rd] = await Promise.all([
      fetch('/api/worksites?year=combined',{cache:'no-store'}).then(r=>{ if(!r.ok) throw 0; return r.json(); }).catch(()=>{ wsFail=true; return {worksites:[]}; }),
      fetch('/api/pricing-guide',{cache:'no-store'}).then(r=>{ if(!r.ok) throw 0; return r.json(); }).catch(()=>{ pgFail=true; return {rows:[]}; }),
      // NLSH (04.12.2026): SAMA regla og Efnislisti · NLSH — /api/nlsh-stada (staðan núna − síðasti efnislisti).
      // Áður /api/nlsh-dashboard byMonth (Done eftir framkvæmdardegi × verð) — önnur regla sem gaf aðra tölu.
      fetch('/api/nlsh-stada?til='+encodeURIComponent(CUR_MONTH),{cache:'no-store'}).then(r=>{ if(!r.ok) throw 0; return r.json(); }).catch(()=>{ nlFail=true; return null; }),
      fetch('/api/redder-invoices',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null),
    ]);
    state.pgFailed = pgFail; state.wsFailed = wsFail; state.nlFailed = nlFail;
    // Tímar per (verkstaður|mánuður) úr öllum verkstöðum (fyrir Ósendar-reitina og taxtiFyrir — líka þótt Verðskrá bregðist).
    HOURS = {}; for(const w of (ws.worksites||[])) for(const [m,h] of Object.entries(w.monthly||{})) HOURS[w.project+'|'+m] = h;
    // Verðskrá náðist ekki → sjálfgefnir taxtar hefðu skekkt hverja
    // áætlun → EKKI sýna tilbúnar tölur; fela þrep 3 og láta bannerinn útskýra.
    if(pgFail){ PG = {}; return groupTier3([]); }
    PG = {}; for(const r of (pg.rows||[])) PG[r.worksite_name] = r;
    // Redder-efniskostnaður per (verkstaður|mánuður).
    REDDER = {}; for(const g of (((rd&&rd.summary)||{}).by_worksite_month||[])) REDDER[g.worksite+'|'+g.month] = g.total_m_vsk;
    const draftKeys = new Set((state.data && state.data.draftKeys) || []);
    const rows = [];
    const VB = window.BhVidbot, allDrog = Object.values(REVIEWS);
    for(const w of (ws.worksites||[])){
      if(NON_BILLABLE.test(w.project) || isGata(w.project)) continue;
      const r = rateFor(w.project);
      // Greiðandi ÚR GÖGNUM: customer_worksite_map (mapped_customers) fyrst — það er
      // raunverulegi greiðandinn (Dalvegur 30→Eykt ehf., Heklureitur→Framkvæmdafélagið
      // Laugavegur ehf.). Fallback á pricing-guide customer_name, svo verkstaðarnafnið.
      // Ef margir mapped_customers → tökum þann fyrsta (engin harðkóðuð tafla).
      const cust = (w.mapped_customers||[])[0] || r.customer || w.project;
      // 16.12.2026: mánuðir á samreikningi fylgja líka þótt þeir séu eldri en glugginn — annars hurfu viðbótartímarnir aftur
      // eftir 3 mánuði (júlíviðbótin sást ekki frá 1. desember).
      const eldri = VB ? allDrog.filter(d => d.worksite_name===w.project && VB.aSamreikningi(d) && !WINDOW.includes(d.work_month)).map(d => d.work_month) : [];
      for(const month of [...WINDOW, ...eldri]){
        const hours = (w.monthly||{})[month] || 0;
        if(hours<=0) continue;
        if(draftKeys.has(`${w.project}|${month}`)){
          // Drög vistuð INNAN mánaðarins frysta upphæðina við vistunardaginn — tímar sem
          // bætast við eftir það sáust hvergi í Kröfu yfirliti fyrr en vistað var aftur í
          // Gerð Reikninga (Agnar 18.09.2026: Áland 6 stóð í 33 klst, Tímavera sagði 187).
          // Mismunurinn fer því í „Tími eftir" sem viðbótarlína. Drög sem voru vistuð EFTIR
          // að mánuðinum lauk eru frágengin (hádegi/afsláttur dregin frá) → engin viðbót.
          const dr = REVIEWS[`${w.project}|${month}`];
          // 16.11.2026: mánuður sem rann inn í samreikning ('merged') — tímar sem bætast við í Tímaveru EFTIR sameininguna sáust
          // hvergi. 16.12.2026: líka samreikningsmánuðurinn sjálfur (drog-timar snertir hann aldrei, og sendur sást ekkert), og
          // línan ber takka sem sameinar viðbótina. Sama regla og þjónninn notar við sameininguna (js/vidbot-regla.js).
          if(VB && dr && VB.aSamreikningi(dr) && !(Number(dr.fixed_total)>0)){
            if(!['merged','draft','overdue','invoiced','sent'].includes(String(dr.status||''))) continue;
            const aDr = VB.eiginKlst(dr);
            const kd = VB.kedja(allDrog, w.project, month), samr = kd[kd.length-1];
            // Þak: aldrei meira en Tímavera allra mánaða samreikningsins umfram það sem hann og viðbótardrögin bera.
            const nyirM = VB.nyirTimar(allDrog, samr, m => ({ total: HOURS[w.project+'|'+m]||0, net: HOURS[w.project+'|'+m]||0 }))[month] || 0;
            if(aDr > 0 && nyirM >= VB.MIN_KLST){
              const txM = Number(samr.rate_dagvinna) > 0 ? Number(samr.rate_dagvinna) : r.dv;
              const estM = Math.round(nyirM * txM * (1 + r.vsk/100));   // gróf áætlun eins og aðrar línur; glugginn sýnir nákvæmu töluna
              if(estM > 0) rows.push({ inv_key:`timavera-vidbot|${w.project}|${month}`, id:null, tilvisun:null, source:'tímavera',
                kt:'', customer:cust, worksite:w.project, work_month:month, hours:nyirM,
                amount:estM, gjalddagi:null, days_overdue:null, partial: month===CUR_MONTH,
                vidbot:true, samr_vidbot:samr.work_month, samr_laest:kyLaest(samr), eftir_sameiningu:String(dr.merged_into ? samr.work_month : ''),
                vistad_klst:aDr, vistad_dags:String(dr.updated_at||'').slice(0,10) });
            }
            continue;
          }
          if(!dr || !OSEND_DROG.has(String(dr.status||'')) || Number(dr.fixed_total)>0) continue;
          const saved = (Number(dr.hours_dagvinna)||0) + (Number(dr.hours_eftirvinna)||0);
          // 05.10.2026 (Agnar: „…svo myndi byrja að telja þar"): drögin geyma Tímaveru-tíma mánaðarins á vistunarstundu
          // (timavera_klst_vid_vistun). Nýir tímar = Tímavera núna − Tímavera við vistun — talið FRÁ VISTUN, óháð
          // vistunardegi og óháð hádegis-/handfærslum á tímunum í drögunum sjálfum. Eldri drög án gildisins: gamla reglan.
          const tvVid = (dr.timavera_klst_vid_vistun==null || dr.timavera_klst_vid_vistun==='') ? null : Number(dr.timavera_klst_vid_vistun);
          let nyir;
          // Agnar sama dag: „væri síðan bara fínt að tímar færu bara beint inn í kröfuyfirlit, ég gæti þá bara falið ef
          // þess þarf" — eldri reglan (engin viðbót ef drögin voru vistuð eftir mánuðinn) faldi raunverulega tíma; nú
          // sjást þeir alltaf og hann felur ef þarf.
          if(tvVid!=null && Number.isFinite(tvVid)) nyir = hours - tvVid;
          else { if(!(saved>0)) continue; nyir = hours - saved; }   // drög án tíma (t.d. punktavirði) eru ekki tímadrög
          // Viðbótardrög mánaðarins (t.d. eftir „Aftengja") eru þegar tekin — annars sæjust sömu tímar tvisvar.
          if(VB && VB.vidbotardrog(allDrog, w.project, month).length) nyir = Math.round((hours - VB.talid(allDrog, dr))*100)/100;
          if(nyir < 0.5) continue;
          // 16.11.2026: nýir tímar áætlast á taxta DRAGANNA, ekki sjálfgefnum (Tindasel: 10.951 á drögunum, áætlunin reiknaði 9.951).
          const dvTaxti = Number(dr.rate_dagvinna) > 0 ? Number(dr.rate_dagvinna) : r.dv;
          const estN = Math.round(nyir * dvTaxti * (1 + r.vsk/100));
          if(estN<=0) continue;
          rows.push({ inv_key:`timavera-vidbot|${w.project}|${month}`, id:null, tilvisun:null, source:'tímavera',
            kt:'', customer:cust, worksite:w.project, work_month:month, hours:nyir,
            amount:estN, gjalddagi:null, days_overdue:null, partial: month===CUR_MONTH,
            vidbot:true, vistad_klst:saved, vistad_dags:String(dr.updated_at||'').slice(0,10) });
          continue;
        }
        const est = Math.round(hours * r.dv * (1 + r.vsk/100));
        if(est<=0) continue;
        rows.push({ inv_key:`timavera|${w.project}|${month}`, id:null, tilvisun:null, source:'tímavera',
          kt:'', customer:cust, worksite:w.project, work_month:month, hours,
          amount:est, gjalddagi:null, days_overdue:null, partial: month===CUR_MONTH });
      }
    }
    // Landsspítalinn (NLSH) — Ajour-tekjur úr byMonth sem eigin hópur.
    /* 09.10.2026 (Agnar, rétt áður en hann sendi september: „það virðist ekki passa alveg
     * miðað við sem er í drögum og tími eftir"). Þessi lykkja virti EKKI `draftKeys` eins og
     * Tímavera-lykkjan að ofan, svo mánuður með vistuðum drögum taldist TVISVAR:
     * einu sinni í þrepi 2 (drögin) og aftur hér sem „Tími eftir".
     * MÆLT þann dag á ÞG verktökum: drög sept. 3.827.435 kr (fast verð, vistað 09.10.) OG
     * Ajour-lína sept. 2.993.773 kr — samtals 6.821.208 kr fyrir sama mánuðinn. Októberlínan
     * (497.920 kr) var rétt, enda engin drög til á þeim mánuði.
     * Reglan er nú sú SAMA og fyrir Tímaveru: drög á mánuðinum → aðeins viðbótin sést, og
     * engin viðbót þegar reikningurinn er frágenginn (sendur) eða á föstu verði. */
    const nlshDraftKey = man => {
      for(const k of draftKeys){ const i = k.lastIndexOf('|');
        if(i > 0 && k.slice(i+1) === man && /landssp|nlsh/i.test(k.slice(0, i))) return k; }
      return null;
    };
    /* 04.12.2026 (Agnar: „miðumst alltaf við stöðu núna og hvað er búið að rukka áður og nýji efnislistinn er
     * munurinn þar á milli"): línan kemur úr /api/nlsh-stada — hver ósendur mánuður ber það sem Efnislisti · NLSH
     * myndi sýna (staðan núna − staðan á síðasta efnislista). Mánaðaskiptin (04.12.2026, „Já, skipta mánuðum"):
     * lokanir sem Ajour dagsetur eftir mánaðamót teljast á þeim mánuði; samtala opnu mánaðanna er óbreytt. Mánuður með drögum er sýndur
     * sem drögin (þrep 2) — viðbótarlína (`nlsh-vidbot|…`) verður ekki lengur til. */
    for(const m of ((nl && nl.skyrsla && nl.skyrsla.manudir) || [])){
      if(m.fryst || m.sent || !WINDOW.includes(m.month)) continue;
      const amt = Math.round(Number(m.totals && m.totals.upphaed_man)||0);
      if(amt<=0) continue;
      if(nlshDraftKey(m.month)) continue;
      rows.push({ inv_key:`nlsh|${m.month}`, id:null, tilvisun:null, source:'ajour',
        kt:'', customer:'ÞG verktakar ehf.', worksite:'Landsspítalinn', work_month:m.month,
        amount:amt, gjalddagi:null, days_overdue:null, partial: m.month===CUR_MONTH });
    }
    // 16.11.2026: raðir þreps 3 fá merkingar sínar af þjóninum (meta_t3) — „Sent í bókun", „Krafa send", „Staðfest" og
    // minnispunktur hurfu áður við hverja endurhleðslu, því röðin er reiknuð upp á nýtt og las aðeins hidden_keys.
    const t3m = new Map((((state.data||{}).meta_t3)||[]).map(m => [m.inv_key, m]));
    for(const r of rows){
      const m = t3m.get(r.inv_key); if(!m) continue;
      for(const k of ['confirmed','sent','done','sent_at','confirmed_at','done_at','confirmed_by','sent_by','done_by']) if(m[k] != null) r[k] = m[k];
      if(m.wf && typeof m.wf === 'object'){ r.wf = Object.assign({}, m.wf); r._wfSync = JSON.parse(JSON.stringify(m.wf)); }
      if(m.note && !r.note) r.note = m.note;
    }
    return groupTier3(rows);
  }

  // Remove hidden/paid invoices, drop empty debtors, recompute outstanding.
  function liveDebtors(debtors){
    const out = [];
    for(const d of (debtors||[])){
      const invs = (d.invoices||[]).filter(inv=>{
        if(paidSet.has(inv.inv_key)) return false;
        if(invHidden(inv)) return state.showHidden;   // faldar sjást AÐEINS þegar „Sýna falin" er á
        if(inv.done) return state.showHidden;          // 📨 Krafa send (grænt) = farin úr Ósent (Agnar 05.09.2026) — sést aðeins með „Sýna falin"
        return true;
      }).map(inv=> invHidden(inv) ? {...inv, _hidden:true} : (inv.done ? {...inv, _done:true} : inv));
      if(!invs.length) continue;
      // Faldar raðir (þegar sýndar) teljast EKKI í útistandandi summuna.
      out.push({ ...d, invoices:invs, outstanding_kr:invs.reduce((a,i)=> a + ((i._hidden||i._done)?0:i.amount), 0) });
    }
    return out;
  }
  const sumKr = debtors => debtors.reduce((a,d)=>a+d.outstanding_kr,0);
  const countN = debtors => debtors.reduce((a,d)=>a+d.invoices.length,0);

  function searchSort(debtors){
    const q = (state.search||'').trim().toLowerCase();
    const qd = q.replace(/\D/g,'');
    let arr = debtors;
    if(q){
      arr = [];
      for(const d of debtors){
        const nameHit = String(d.customer||'').toLowerCase().indexOf(q)!==-1;
        const ktHit = qd.length>=3 && ktDigits(d.kt).indexOf(qd)!==-1;
        let invs = d.invoices;
        if(!nameHit && !ktHit){
          invs = d.invoices.filter(inv=> String(inv.tilvisun||'').toLowerCase().indexOf(q)!==-1 || String(inv.worksite||'').toLowerCase().indexOf(q)!==-1);
        }
        if(!invs.length) continue;
        arr.push({ ...d, invoices:invs, outstanding_kr:invs.reduce((a,i)=>a+i.amount,0) });
      }
    }
    return arr.slice().sort((a,b)=>{
      if(state.sort==='amount_asc')  return (a.outstanding_kr||0)-(b.outstanding_kr||0);
      if(state.sort==='oldest_due')  return String(a.oldest_due||'9999').localeCompare(String(b.oldest_due||'9999'));
      if(state.sort==='name')        return String(a.customer||'').localeCompare(String(b.customer||''),'is');
      return (b.outstanding_kr||0)-(a.outstanding_kr||0); // amount_desc
    });
  }

  // Fjöldi aðila þegar sami greiðandi á bæði drög og mánuð án draga — talinn einu sinni.
  const adilaFj = (...listar) => new Set(listar.flat().map(d => ktDigits(d.kt) || String(d.customer||'').trim().toLowerCase())).size;

  // Töflur sem RÁÐA tölunni á spjaldinu. Brást lestur á þeim í /api/krofu-yfirlit-bru (reiturinn `brast`) er talan röng og spjaldið
  // segir „ómælt" (25.12.2026; sama regla og Fjármála-yfirlit og Þjónustuborðið). Bankafærslur breyta ekki tölunni. Greiðandatengingar
  // og verðskrá gera það: drög án kennitölu fá hana þaðan (K.greidendur) og án hennar teljast þegar rukkuð drög aftur með.
  function kyfOmaelt(cg, brast){
    const greidandi = ['customer_worksite_map','pricing_guide'];
    const rada = { 'CG-01':['krofur_yfirlit_meta'].concat(greidandi), 'CG-02':['krofur_yfirlit_meta','invoice_drafts'].concat(greidandi) };
    rada['CG-04'] = rada['CG-01'].concat(rada['CG-02']);
    return (rada[cg]||[]).some(t => (brast||[]).includes(t));
  }

  function renderCards(l1,l2,l3){
    // Boss-þema: KPI-spjöld með gull-línu efst, CG-plata í horni, Playfair-tala;
    // fjórða spjaldið er dökk slab með gulltölu. Litur segir stöðuna (terra ógreitt).
    // 03.12.2026 (Agnar: „hálf leiðinleg ennþá" — útlits-pússun, engin virkni breytt): hvert spjald fær
    // lítinn lit-punkt (.k-dot) sem endurómar merkingarlitinn af röðunum sjálfum (rautt/gull/blátt/gull-hetja)
    // svo spjöldin fjögur sjáist í sundur á svip, ekki bara á tölu-lit.
    const brast = (state.data && state.data.brast) || [];
    const kpi = (label,value,sub,numColor,cg,dark,accent)=>
      `<div class="boss-kpi${dark?' dark cg-hero':''}${accent?' k-acc-'+accent:''}">${cg&&!kyfOmaelt(cg,brast)?cgBadge(cg,value):''}
        <div class="k-head">${accent?'<span class="k-dot"></span>':''}<span class="k-label">${esc(label)}</span></div>
        <div class="k-num ky-num"${numColor?' style="color:'+numColor+'"':''}>${kyfOmaelt(cg,brast)?'ómælt':fmtNum(value)+'<span class="boss-kr">kr</span>'}</div>
        <div class="k-meta">${esc(kyfOmaelt(cg,brast)?'Gögn náðust ekki. Ýttu á „↻ Sækja"':sub)}</div>
      </div>`;
    const n1=countN(l1), n2=countN(l2), n3=countN(l3);
    const tot1=sumKr(l1), tot2=sumKr(l2), tot3=sumKr(l3);
    // Hausinn telur sömu raðir og spjöldin (05.12.2026: stóð „11 ósendar · 4 tími eftir" = þrep, en spjaldið „10 liðir").
    state.kyN = { n1, n2, n3 };
    { const _m = $view.querySelector('#kyf-meta'); if(_m && state.data) _m.textContent = n1+' ógreiddar · '+n2+' ósendar · '+n3+' áunnið · '+new Date(state.data.generated_at).toLocaleString('is-IS'); }
    const t3sub = state.newest ? ('til '+dayMon(state.newest)+' · '+n3+' liðir') : (n3+' liðir');
    $view.querySelector('.kyf-cards').innerHTML =
      kpi('Ógreitt', tot1, n1+' '+(n1===1?'krafa':'kröfur')+' · '+l1.length+' aðilar', 'var(--red)', 'CG-01', false, 'red') +
      kpi('Ósent', tot2, n2+' liðir · '+adilaFj(l2)+' aðilar', '', 'CG-02', false, 'gold') +
      kpi('Áunnið í mán.', tot3, t3sub, '', 'CG-03', false, 'blue') +
      kpi('Samtals í pípunni', tot1+tot2+tot3, 'ógreitt + ósent + áunnið', '', 'CG-04', true);
    // 29.10.2026 (664205fc): CG-01…04 fara líka í sameiginlega safnið (cg_entries) svo Skýrslur sjái þau á hverri tölvu.
    // Aðeins eftir FULLA hleðslu (t3ok = þrep 3 reiknað í þessari opnun) og þegar ekkert mistókst — annars færi hálf tala
    // í safnið (t.d. „Tími eftir" = 0 við fyrstu málun, eða tóm þrep 3 þegar verðskrá náðist ekki).
    if(window.cgPushShared && state.t3ok && state.data && state.tier3 && !state.pgFailed && !state.wsFailed && !state.nlFailed && !window.__KYF_VILLA
       && !((state.data.warnings||[]).length)){
      window.cgPushShared('CG-01', tot1); window.cgPushShared('CG-02', tot2);
      window.cgPushShared('CG-03', tot3); window.cgPushShared('CG-04', tot1+tot2+tot3);
    }
    if(window.bhSetTabCount) window.bhSetTabCount('krofuyfirlit', n1+n2+n3);
  }

  // „🔗 Sameina" — gulur hnappur á þrep-2 fyrirtækja-kort: sameinar ALLA mánuði
  // eins verkstaðar í einn efnislista og felur upprunalegu drögin (status:'skipped').
  // 16.11.2026 (Agnar: „ég þarf að geta sameinað nóv og okt, það var til en hefur dottið út" / „vill geta klárað allt bara í
  // kröfuyfirlit"): hnappurinn sá aðeins VISTUÐ drög, svo verk sem stóð sem „Tími eftir" (engin drög enn) var aldrei
  // sameinanlegt. Nú telst hver mánuður SAMA verkstaðar — vistuð drög eða Tími eftir-röð — og hnappurinn birtist þegar
  // verkið á tvo eða fleiri. Drögin sem vantar stofnast við sameininguna (/api/invoice-drafts stofna_ur_timaveru).
  // Drög sem eru þegar samreikningur (merged_from) eru ekki boðin aftur — ný sameining myndi týna uppruna-mánuðunum.
  const erTimaRod = i => !!i && String(i.inv_key||'').startsWith('timavera|') && !i.vidbot && !!i.worksite && !!i.work_month;
  // Viðbótartímar samreiknings (16.12.2026). kyLaest: af hverju samreikningnum verður ekki breytt (null = má) — aðeins til að
  // merkja takkann rétt; þjónninn metur það aftur við forskoðun og aftur við vistun (/api/invoice-drafts sameina_vidbot).
  function kyLaest(d){
    const VB = window.BhVidbot; if(!VB || !d) return null;
    const dk = 'draftinv|'+d.worksite_name+'|'+d.work_month;
    let merki = null;
    for(const bag of [state.data&&state.data.tier1, state.data&&state.data.tier2]) for(const g of ((bag&&bag.debtors)||[])) for(const iv of (g.invoices||[]))
      if(iv.inv_key===dk) merki = { sent: iv.sent || iv.bidur_porun, done: iv.done };
    return VB.laest(d, merki, ((state.data&&state.data.sjalfvirk_tenging)||[]).some(x => x.draft===dk));
  }
  const kyVidbotTakki = (inv) => ' · <button type="button" class="ky-vidbot-sameina" data-ws="'+esc(inv.worksite)+'" data-m="'+esc(inv.work_month)+'" title="'
    + esc(inv.samr_laest ? 'Samreikningurinn er '+inv.samr_laest+' — honum er ekki breytt. Viðbótin fer í nýtt ósent drag. Þú staðfestir áður en nokkuð er vistað.'
      : 'Bæta þessum tímum inn í samreikninginn. Þú sérð upphæðina og staðfestir áður en nokkuð er vistað.')
    + '" style="border:1px solid var(--gold-600,#b8892e);background:transparent;border-radius:6px;padding:1px 8px;font:inherit;font-size:11.5px;font-weight:600;color:var(--ink);cursor:pointer">'
    + (inv.samr_laest ? '＋ Nýtt drag fyrir viðbótina' : '⧉ Sameina inn') + '</button>';
  function sameinaBtn(t2inv, t3inv){
    const invs = (t2inv||[]).filter(i => !i._hidden && !i._done && i.source==='gerd-drög' && i.worksite && i.work_month);
    const timar = (t3inv||[]).filter(i => !i._hidden && !i._done && erTimaRod(i));
    const hopar = new Map();
    for(const i of [...invs.filter(i => !((REVIEWS[i.worksite+'|'+i.work_month]||{}).merged_from||[]).length), ...timar]){
      const h = hopar.get(i.worksite) || new Map(); if(!h.has(i.work_month)) h.set(i.work_month, i); hopar.set(i.worksite, h);
    }
    const fl = [...hopar.entries()].filter(([, m]) => m.size >= 2);
    if(fl.length) return fl.map(([ws, m]) => {
      const rod = [...m.values()].sort((a,b) => String(a.work_month).localeCompare(String(b.work_month)));
      const man = rod.map(i => (MNAMES[+String(i.work_month).slice(5)-1] || String(i.work_month).slice(5)).slice(0,3).toLowerCase()).join(' + ');
      return '<button class="kyf-sameina-all boss-btn gold sm" data-keys="'+rod.map(i => esc(i.inv_key)).join('~')+'" type="button" '
        +'title="Sameina '+esc(ws)+' ('+esc(man)+') í einn reikning — drög stofnast sjálf fyrir mánuði sem standa sem Tími eftir">🔗 Sameina '+esc(man)+(fl.length>1 ? ' · '+esc(ws) : '')+'</button>';
    }).join(' ');
    if(invs.length < 2) return '';
    const keys = invs.map(i => esc(i.inv_key)).join('~');
    return '<button class="kyf-sameina-all boss-btn gold sm" data-keys="'+keys+'" type="button" '
      +'title="Sameina alla mánuði í einn efnislista — upprunalegu drögin eru falin">🔗 Sameina</button>';
  }

  // „✓ Allar greiddar" — fjarlægt 2026-08-25 (verkefnalisti e66c62e2, Agnar:
  // þarf ekki þennan hnapp). Per-röð „Greitt" stendur.

  // ── 📨 Krafa send — handvirkt merki (ósk Agnars 2026-09-03) ───────────────
  // Gerir EKKERT annað en að verða grænt: enginn póstur, engin skrif í Payday,
  // ekkert API. Þetta er vísvitandi aðskilið frá „📤 Senda Kröfu" sem sendir
  // raunverulega póst á bókara.
  // 04.09.2026 (Agnar: „helst ekki inni milli tölva"): merkið bjó í localStorage og
  // fylgdi því einu tæki. Það býr núna í state.ui.ky_sent_mark sem samstillist á
  // þjóninn (/api/app-state) eins og aðrar hub-stillingar; gömlu tækis-merkin eru
  // flutt yfir í fyrsta sinn svo ekkert tapist.
  // Gömul merki (localStorage og hugsanlega gamalt state.ui) lesin í MINNI aðeins — flutt á þjóninn
  // við fyrstu hleðslu Kröfu yfirlits (sjá fetchAll) og aldrei skrifuð í state.ui aftur (06.09.2026).
  const SENTMARK = (function(){
    let old = {}; try{ old = JSON.parse(localStorage.getItem('ky_sent_mark')||'{}'); }catch(_){}
    const fra = (state.ui && state.ui.ky_sent_mark && typeof state.ui.ky_sent_mark === 'object') ? state.ui.ky_sent_mark : {};
    return Object.assign({}, old || {}, fra);
  })();
  const sentMarked = inv => !!(inv && (inv.done || SENTMARK[inv.inv_key] || (inv.wf && inv.wf.payday && inv.wf.payday.stada==='SENT')));
  // Stillingar Kröfu yfirlits sem allar vélar deila (app_kv: ky_settings) — t.d. netfang bókara.
  // localStorage er aðeins varaleið þegar þjónninn svarar ekki (05.09.2026: „hver einn og einasti
  // takki, hnappur, textabox … 100% synced“ — 4 vélar í sama rými).
  let KYSET = {};
  async function loadKySettings(){ try{ const r = await fetch('/api/app-state?key=ky_settings',{cache:'no-store'}); if(r.ok){ const j = await r.json(); if(j && j.value && typeof j.value==='object') KYSET = j.value; } }catch(_){} }
  // Birtingarheiti verkstada (18.09.2026, Agnar: "Borgarspitalinn fyrir framan Aland"): Timavera-nafnid er
  // LYKILL (drog, verdskra, porun) og ma ekki breytast - heitid er adeins synt. ky_settings.ws_display = { 'Áland 6': 'Borgarspítalinn' }.
  const wsDisp = nm => { const m = KYSET.ws_display || {}; const k = Object.keys(m).find(x => x.toLowerCase() === String(nm||'').trim().toLowerCase()); return (k && m[k]) ? (m[k] + ' · ' + nm) : nm; };
  // Mynd + teikningar verkstaðar (02.11.2026, Agnar: „vanti mynd þarna af heimilisfanginu … og teikningar af verkstaðnum").
  // Vélin býr í js/verkstadur.js (window.BhVerkstadur) — sami panill í Viðskiptavinir · Greining.
  const VS = () => window.BhVerkstadur || null;
  const loadVsi = () => { const v = VS(); if(v) v.hlada(); };
  const wsMynd = ws => { const v = VS(); return v ? v.smamynd(ws, ws ? wsDisp(ws) : '') : ''; };
  // Borðinn (02.11.2026, Agnar: „setja það í fyrirtækja bannerinn, og leyfa að ég skipti um mynd“): ein mynd per fyrirtæki,
  // fyrsti verkstaður þess sem á mynd. Nafnið opnar viðskiptavininn í Viðskiptavinum („ef ég ýti á fyrirtækjanafnið þá fari ég inn á company profile“).
  const wsAfInv = invs => [...new Set((invs||[]).map(i => i && (i.worksite || (i.draft_match && i.draft_match.worksite))).filter(Boolean))];
  const bannerMynd = invs => { const v = VS(), wsl = wsAfInv(invs); return (v && wsl.length) ? v.bordi(wsl, wsl.map(w => wsDisp(w)).join(', ')) : ''; };
  const openVerkstadur = (ws, wsl, fyrirtaeki) => { const v = VS(); if(v) v.opna(ws, wsDisp(ws), { wsl, titill: w => wsDisp(w), fyrirtaeki }); };
  const nafnTengill = (nafn, kt, birt) => `<a class="ky-name ky-name-lk" href="#vidskiptavinir" data-vk-nafn="${esc(nafn||'')}" data-vk-kt="${esc(ktDigits(kt||''))}" title="Opna ${esc(nafn||'')} í Viðskiptavinum">${esc(birt)}</a>`;
  function opnaVidskiptavin(nafn, kt){
    const o = (window.__bhOpna = window.__bhOpna || {}); o.nafn = nafn; o.vk_kt = kt || '';
    try{ window.state.ui.activeTab = 'vidskiptavinir'; save({nav:true}); render(); }catch(_){ location.hash = '#vidskiptavinir'; }
  }
  // ✎ Greiðandi á spjaldinu (12.10.2026, Agnar á Borgarspítalanum · Áland 6: „Kt. er 500300-2130 LSH og
  // númerið sem þarf að koma fram er 21727. geturðu leyft mér að breyta þessu þarna"). Greiðandi, kt og
  // tilvísun eru per VERKSTAÐ (customer_worksite_map) og fara líka á ósend drög hans — /api/customer-map.
  const ktFmt = s => { const d = ktDigits(s); return d.length === 10 ? d.slice(0,6) + '-' + d.slice(6) : String(s||''); };
  const greidTilv = invs => { for(const i of (invs||[])) if(i && i.tilvisun_reiknings) return String(i.tilvisun_reiknings); return ''; };   // ekki i.tilvisun = R-númer Payday
  function greidHaus(invs, cust, kt){
    const wsl = [...new Set((invs||[]).filter(i => i && i.worksite && (i.source === 'gerd-drög' || String(i.inv_key||'').startsWith('timavera|'))).map(i => i.worksite))];
    const tilv = greidTilv(invs);
    const tilvHtml = tilv ? `<span class="ky-kt" title="Tilvísun sem fer á reikninginn">Tilvísun ${esc(tilv)}</span>` : '';
    if(!wsl.length) return tilvHtml;
    const nafn = wsl.some(w => w.toLowerCase() === String(cust||'').trim().toLowerCase()) ? '' : String(cust||'');
    return tilvHtml + `<button type="button" class="ky-greid-btn" data-ws="${esc(wsl.join('~'))}" data-cust="${esc(nafn)}" data-kt="${esc(ktFmt(kt))}" data-tilv="${esc(tilv)}" title="Skrá greiðanda, kennitölu og tilvísun á reikning" style="border:1px solid var(--line-2);background:transparent;border-radius:6px;padding:1px 7px;font:inherit;font-size:11.5px;color:var(--muted);cursor:pointer">✎ ${kt ? 'Breyta' : 'Skrá kt.'}</button>`;
  }
  function openGreidandiForm(btn){
    const wsl = String(btn.dataset.ws||'').split('~').filter(Boolean); if(!wsl.length) return;
    const old = document.getElementById('ky-greid-modal'); if(old) old.remove();
    const w = document.createElement('div'); w.id = 'ky-greid-modal';
    w.style.cssText = 'position:fixed;inset:0;z-index:100080;background:rgba(10,10,9,.55);display:flex;align-items:center;justify-content:center;padding:16px';
    const inp = 'width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid var(--line-2);border-radius:8px;font:inherit;font-size:13.5px;background:var(--card,#fff);color:var(--ink)';
    const lbl = 'display:block;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin:12px 0 4px';
    const wsHtml = wsl.length > 1
      ? `<select id="ky-greid-ws" style="${inp}">${wsl.map(x => `<option value="${esc(x)}">${esc(wsDisp(x))}</option>`).join('')}</select>`
      : `<div style="font-size:14px;font-weight:600;color:var(--ink)">${esc(wsDisp(wsl[0]))}</div><input type="hidden" id="ky-greid-ws" value="${esc(wsl[0])}">`;
    w.innerHTML = `<div style="background:var(--card,#fff);border:1px solid var(--line-2);border-radius:14px;max-width:440px;width:100%;padding:18px 20px;box-shadow:0 24px 60px rgba(0,0,0,.4)">
      <div style="font-family:var(--font-display,inherit);font-size:19px;font-weight:700;color:var(--ink)">Greiðandi</div>
      <label style="${lbl}">Verkstaður</label>${wsHtml}
      <label style="${lbl}" for="ky-greid-cust">Greiðandi</label><input id="ky-greid-cust" style="${inp}" value="${esc(btn.dataset.cust||'')}" placeholder="t.d. Landspítali" autocomplete="off">
      <label style="${lbl}" for="ky-greid-kt">Kennitala</label><input id="ky-greid-kt" style="${inp}" value="${esc(btn.dataset.kt||'')}" placeholder="000000-0000" inputmode="numeric" autocomplete="off">
      <label style="${lbl}" for="ky-greid-tilv">Tilvísun á reikning</label><input id="ky-greid-tilv" style="${inp}" value="${esc(btn.dataset.tilv||'')}" placeholder="t.d. pöntunarnúmer" autocomplete="off">
      <div style="font-size:12px;color:var(--muted);margin-top:10px;line-height:1.45">Gildir fyrir verkstaðinn: ósend drög hans og öll ný. Reikningar sem eru komnir í Payday breytast ekki.</div>
      <div id="ky-greid-st" style="font-size:12.5px;margin-top:8px;min-height:16px"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px">
        <button type="button" id="ky-greid-cancel" style="padding:8px 14px;border:1px solid var(--line-2);border-radius:8px;background:transparent;font:inherit;font-size:13px;cursor:pointer;color:var(--ink)">Hætta við</button>
        <button type="button" id="ky-greid-save" style="padding:8px 16px;border:1px solid #1e5c37;border-radius:8px;background:linear-gradient(180deg,#3f9a61,#2f7a4a);color:#fff;font:inherit;font-size:13px;font-weight:700;cursor:pointer">Vista</button>
      </div></div>`;
    document.body.appendChild(w);
    const close = () => w.remove();
    w.addEventListener('click', e => { if(e.target === w) close(); });
    w.querySelector('#ky-greid-cancel').addEventListener('click', close);
    w.addEventListener('keydown', e => { if(e.key === 'Escape') close(); if(e.key === 'Enter' && e.target.tagName === 'INPUT') w.querySelector('#ky-greid-save').click(); });
    const kt = w.querySelector('#ky-greid-kt');
    kt.addEventListener('blur', () => { kt.value = ktFmt(kt.value); });
    (w.querySelector('#ky-greid-cust').value ? kt : w.querySelector('#ky-greid-cust')).focus();
    w.querySelector('#ky-greid-save').addEventListener('click', async ev => {
      const sb = ev.currentTarget, st = w.querySelector('#ky-greid-st');
      const body = { action:'greidandi', worksite_name: w.querySelector('#ky-greid-ws').value,
        customer_name: w.querySelector('#ky-greid-cust').value.trim(), kennitala: ktFmt(kt.value.trim()),
        tilvisun: w.querySelector('#ky-greid-tilv').value.trim(), by: bhMe() || '' };
      sb.disabled = true; st.style.color = 'var(--muted)'; st.textContent = 'Vista…';
      try{
        const r = await fetch('/api/customer-map', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(body) });
        const j = await r.json().catch(() => ({}));
        if(!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
        if(!body.customer_name && !j.map && !(j.drog||[]).length){ st.style.color = 'var(--red)'; st.textContent = 'Skrifaðu nafn greiðanda — verkstaðurinn á engan greiðanda enn.'; sb.disabled = false; return; }
        st.style.color = 'var(--green)'; st.textContent = '✓ Vistað' + ((j.drog||[]).length ? ' · ' + j.drog.length + ' drög uppfærð' : '');
        await fetchAll(); metaFromState(); renderList(); cacheStore();
        setTimeout(close, 600);
      }catch(e){ st.style.color = 'var(--red)'; st.textContent = '✗ ' + (e.message || e); sb.disabled = false; }
    });
  }
  const emailTo = () => { let lt=''; try{ lt = localStorage.getItem('email_to')||''; }catch(_){} return KYSET.email_to || lt || 'bokhald@brunaholf.is'; };
  async function setEmailTo(em){ em = String(em||'').trim(); if(!em || em===KYSET.email_to) return; KYSET.email_to = em; try{ localStorage.setItem('email_to', em); }catch(_){} try{ await fetch('/api/app-state',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ key:'ky_settings', value: KYSET })}); }catch(_){} }   // þjónn (krofur_yfirlit_meta.done) — gamla state-merkið gildir þar til það er flutt (05.09.2026)
  // toggleSentMark fjarlægt 05.09.2026 — merkið býr í krofur_yfirlit_meta.done (sjá act==='sentmark').

  function actChips(inv, tier){
    const k = esc(inv.inv_key);
    // Falin röð (sýnd í gegnum „Sýna falin") → 👁 Sýna (af-fela) í stað 🙈 Fela.
    if(inv._hidden){
      return kyAbtn('ky-act','data-act="unhide" data-key="'+k+'"','👁','Sýna','var(--green)','Sýna aftur — hætta að fela',false);
    }
    const hide = kyAbtn('ky-act','data-act="hide" data-key="'+k+'"','🙈','Fela','var(--muted)','Fela kröfu',false);
    if(tier===1){
      // Líklega-greitt raðir → auðkenna ✓ Greitt takkann (grænn hringur/púls) sem hnipp.
      const cls = 'ky-act'+(inv.likely_paid?' ky-nudge':'');
      const title = inv.likely_paid ? 'Fannst greitt í banka — staðfestu að merkja greitt' : 'Merkja sem greitt';
      const paid = kyAbtn(cls,'data-act="paid" data-key="'+k+'"','✓','Greitt','var(--green)',title,false);
      return paid + hide;
    }
    return hide;
  }

  // 2026-07-07: Per-fyrirtæki view — build ONLY the invoice-rows for a set of
  // invoices (same markup as renderDebtor's rows, reused by the company cards so
  // the class-based click/note/action wiring below picks them up automatically).
  // Ósendar-vinnuflæði (tier 2): tenglar á Efnislista/Tímaskjal + staða
  // ⚪ ósent → 🔵 staðfest → 🟢 sent á bókara → ✅ allt klárt. Birtist í ky-detail.
  // Áhrifatölur reitanna: Tímar (Tímavera) → dagvinna + smáhlutagjald + Redder-efni
  // → Efnislisti m.vsk. wf-yfirskriftir (handvirkt) ganga framar forfyllingu.
  function wfNums(inv){
    const ws=inv.worksite||'', wm=inv.work_month||'', wf=inv.wf||{};
    // Viðbótardrag („… · viðbót") á engar Tímaveru-færslur undir sínu nafni — tímarnir standa á drögunum sjálfum.
    const vbDr = (window.BhVidbot && window.BhVidbot.grunnur(ws)) ? REVIEWS[ws+'|'+wm] : null;
    const pg=PG[ws]||{};
    const rate = taxtiFyrir(ws).dv;
    const vsk = Number(pg.vsk_pct)||24;
    /* 15.10.2026 — Agnar: „stendur bara 6.43 tímar undir kringlunni núna".
     *
     * HOURS og REDDER eru uppflettingar á (verkstaður|mánuður). Eftir
     * samreikning spanna drögin FLEIRI mánuði, en röðin ber aðeins
     * seinni mánuðinn — svo merkin lásu 6,43 klst þar sem drögin sjálf
     * bera 40,28, og vinnuhlutfallið varð 16% í stað ~99%. Upphæðin var
     * alltaf rétt (hún kemur úr drögunum), en merkin undir henni sögðu
     * annað, og tvær tölur sem stangast á er það sama og engin tala.
     *
     * merged_from (úr invoice_drafts um REVIEWS) ber hvern uppruna-mánuð
     * með sínum klst, svo summan er mæld en ekki ágiskuð.
     *
     * Handvirk yfirskrift (wf.hours/wf.redder) stendur ÓSNERT — þar hefur
     * Agnar slegið inn tölu og hún gengur framar forfyllingu, eins og
     * annars staðar í þessum reitum. Þar með getur ekkert tvítalist. */
    const samr = ((REVIEWS[ws+'|'+wm]||{}).merged_from)||[];
    const samrKlst = samr.reduce((a,x)=>a+(Number(x.hours)||0),0);
    const samrRedder = samr.reduce((a,x)=>a+(Number(REDDER[ws+'|'+(x.work_month||'')])||0),0);
    const hours = inv.vidbot ? (Number(inv.hours)||0) : wf.hours!=null ? Number(wf.hours)
      : vbDr ? (Number(vbDr.hours_dagvinna)||0) + (Number(vbDr.hours_eftirvinna)||0) : ((Number(HOURS[ws+'|'+wm])||0) + samrKlst);
    const redder = wf.redder!=null ? Number(wf.redder) : ((Number(REDDER[ws+'|'+wm])||0) + samrRedder);
    const dagvinna = hours*rate, smahl = hours*137;
    const net = dagvinna + smahl + redder;
    const total = wf.efn_total!=null ? Number(wf.efn_total) : Math.round(net*(1+vsk/100));
    return { ws, wm, wf, rate, vsk, hours, redder, dagvinna, smahl, net, total };
  }
  // Reita-litur eftir stöðu: grár óunnið → blár vistað → grænn staðfest.
  function boxSt(st){ return st==='confirmed' ? {bd:'var(--green-line)',bg:'var(--green-bg)',dot:'var(--green)',lbl:'🟢 Staðfest'}
    : st==='saved' ? {bd:'var(--blue)',bg:'var(--blue-bg)',dot:'var(--blue-deep)',lbl:'🔵 Vistað'}
    : {bd:'var(--line)',bg:'#fff',dot:'var(--muted-2)',lbl:'⚪ Óunnið'}; }

  // Ósendar-vinnuflæði (tier 2) — compact hnappa-röð í Slökkvitæki-stíl (.ky-abtn):
  // 🕒 Tímask. + 📄 Efnisl. OPNA ritlana í Gerð Reikninga/Tímaskýrslu (ekki inline-vistun);
  // verða grænir þegar skjalið er til (úr EFDOCS). ✓ Staðfest/📤 Senda = merking hér.
  function wfStrip(inv, tier){
    // Tier 2 (ósent drög) OG tier 3 (⚪ Tími eftir) — svo hægt sé að byrja
    // reikninginn (Tímask./Efnisl. opna ritlana) beint af tíma-röðunum líka
    // (ósk Agnars: „add the box … in all places that have timaveru hours").
    if(tier!==2 && tier!==3) return '';
    const n = wfNums(inv), key = esc(inv.inv_key);
    const numIS = v => (Math.round(Number(v)||0)).toLocaleString('is-IS').replace(/,/g,'.');
    const hoursDisp = (Math.round(n.hours*100)/100).toString().replace('.',',');
    // Grænt = skjalið er TIL (búið til í Gerð Reikninga/Tímaskýrslu) — ekki inline-vistun.
    // 🔒 innra = innri viðhengi (skjáskot úr Athugasemd o.þ.h.) — sendast aldrei og
    // mega ekki verða 📄 Efnislista-tengillinn hér (var að gerast, lagað 04.09.2026).
    const _docs = ((n.ws&&n.wm) ? (EFDOCS[n.ws+'|'+n.wm]||[]) : []).filter(d=>d.doc_type!=='innra');
    const timDoc = _docs.find(d=>d.doc_type==='timabok_pdf');
    // ⭐ Aðalskjal mánaðarins gengur fyrir (t.d. Landsspítala-uppgjörið sem ER reikningurinn);
    // annars fyrsta skjalið sem er ekki tímaskýrsla. 📑 = samsett Efnislisti + Tímaskýrsla.
    const primDoc = _docs.find(d=>d.is_primary);
    const bothDoc = _docs.find(d=>d.doc_type==='efnislisti_timabok_pdf');
    // 16.12.2026: speglaði Payday-reikningurinn er ekki Efnislisti — hann er nýjastur og opnaðist áður á „📄 Efnislisti PDF".
    const efnDoc = primDoc || _docs.find(d=>d.doc_type!=='timabok_pdf' && d.doc_type!=='payday_reikningur');
    // Skjala-tenglar sitja sem lítil merki á horni takkans — taka ekkert pláss í röðinni.
    // (Tómu 17 px raufarnar sem héldu súlunum í línu gerðu bilin allt of löng — Agnar 05.09.2026.)
    const BADGE = 'position:absolute;top:-7px;z-index:2;font-size:11px;line-height:1;text-decoration:none;background:var(--card,#fff);border:1px solid var(--line-2);border-radius:99px;padding:2px 3px;box-shadow:0 1px 2px rgba(0,0,0,.18)';
    const bothLink = (bothDoc && bothDoc !== efnDoc)
      ? '<a href=' + JSON.stringify(bhDocUrl(bothDoc)) + ' target="_blank" rel="noopener" title="Efnislisti + Tímaskýrsla (2 síður)" style="' + BADGE + ';left:-7px">📑</a>'
      : '';
    const conf = !!n.wf.confirmed;
    // 👔 Yfirferð — flagga drögin til yfirferðar hjá yfirmanni (yfirferd.html /
    // The Big Boss appið). Aðeins á röðum sem eiga invoice_drafts-röð (REVIEWS).
    const rv = (n.ws&&n.wm) ? REVIEWS[n.ws+'|'+n.wm] : null;
    const rvOn = !!(rv && rv.review_requested);
    // Samið/fast verð í Efnislistanum ræður upphæðinni (Landspítala-uppgjörið er
    // dæmið: verkið á engan raunverulegan efnislista). Þá er gróf-áætlunin úr
    // klst × taxta + Redder villandi — hún fer, tímarnir standa eftir.
    const fastVerd = !!(rv && Number(rv.fixed_total) > 0);
    const rvConf = !!(rv && rv.review_confirmed_at);
    // INLINE á sömu línu og upphæðin — eins og Greitt/Fela chipparnir í þrepi 1
    // og 6-takka röðin í Slökkvitæki-viðmiðinu. Chipparnir fara gegnum SAMA
    // kyAbtn-smiðinn og actChips svo þeir eru pixel-eins (46×42 .ky-abtn).
    // ALDREI setja hér margin-left:auto, justify-content:flex-end, flex-wrap:wrap
    // eða flex-basis:100% — hvert þeirra þvingar klasann á sér línu aftur
    // (það var rótin að öllum fyrri umkvörtunum).
    const wfBtn=(box,act,icon,label,col,title,on)=>kyAbtn('ky-bx','data-box="'+box+'" data-act="'+act+'" data-key="'+key+'"',icon,label,col,title,on);
    const pdfLink=(url,t)=> url ? `<a href="${esc(url)}" target="_blank" rel="noopener" title="${t}" style="${BADGE};right:-7px">📄</a>` : '';
    const sentTrail = inv.sent ? `<span class="ky-rv ok" style="flex:0 0 auto;align-self:center">${(inv.sent_by?esc(inv.sent_by)+' · ':'')}${inv.sent_at?esc(fmtDate(inv.sent_at)):''}</span>` : '';
    // Litlu tölurnar (klst · efni · heild) — AÐEINS þegar eitthvað er reiknað;
    // annars bara takkar eins og í viðmiðinu (núll-línan var hávaði).
    const hasNums = (n.hours>0 || n.redder>0 || n.total>0);
    // 2026-07-08 (ósk Agnars): tölurnar sitja UNDIR takkaröðinni (ekki vinstra
    // megin) — ytri spanninn er dálkur (buttons-röð + tölulína) en er áfram
    // EITT inline-flex stykki í röðinni, svo GILDRA-reglurnar halda.
    // 2026-09-02 (ósk Agnars): hver tala situr UNDIR SÍNUM takka — 🕒 klst
    // undir Tímask., 🧱 efni · 📄 heild undir Efnisl. Textinn er absolute svo
    // hann breikkar ekki takkann; takkaröðin fær margin-bottom fyrir plássið.
    const cap = (txt,title)=> hasNums ? `<span class="ky-wf-cap" title="${title}">${txt}</span>` : '';
    const withCap = (btn,capHtml,badge)=> `<span style="position:relative;display:inline-flex;flex:0 0 auto">${btn}${capHtml}${badge||''}</span>`;
    const munur = Math.abs(Number(inv.amount||0) - Number(n.total||0)) > 500;
    // Hlutföll: vinna og efni sem hlutfall af upphæð raðarinnar ÁN vsk (Redder er án vsk).
    const heildAnVsk = (Number(inv.amount||0) || Number(n.total||0)) / (1 + (n.vsk/100));
    const efni = (rv && Number(rv.materials_total) > 0) ? Number(rv.materials_total) : n.redder;   // efnið á drögunum (Redder + lager + handvirkt), annars Redder
    const efniPct = heildAnVsk > 0 ? Math.round((efni / heildAnVsk) * 100) : null;
    const vinnaPct = (n.dagvinna > 0 && heildAnVsk > 0) ? Math.round((n.dagvinna / heildAnVsk) * 100) : null;
    const timCap = cap(`🕒 ${hoursDisp}${(!fastVerd && vinnaPct != null) ? `<br><b class="ky-pct">${vinnaPct}%</b>` : '<br><span class="ky-eining">klst</span>'}`,
      'Klukkustundir úr Tímaveru' + (fastVerd ? ' — fast verð ræður upphæðinni, svo hlutfall er ekki sýnt' : (vinnaPct != null ? ' — vinnan (klst × taxti) er ' + vinnaPct + '% af upphæð raðarinnar án vsk' : '')));
    // 🧱 0 sagði ekkert og stóð á nær hverri röð — efnis-talan birtist aðeins þegar efni er til.
    const efnCap = fastVerd ? '' : cap(`🧱 ${numIS(efni)}${efniPct != null ? `<br><b class="ky-pct">${efniPct}%</b>` : ''}`,
      'Efniskostnaður án vsk (efnið á Efnislistanum, annars Redder-innkaup mánaðarins)' + (efniPct != null ? ' — ' + efniPct + '% af upphæð raðarinnar án vsk' : ''));
    const sentTitle = esc('Sent í bókun' + (inv.sent_by ? ' af ' + inv.sent_by : '') + (inv.sent_at ? ' ' + fmtDate(inv.sent_at) : ''));
    const sentLine = inv.sent ? '📤 ' + esc(String(inv.sent_at ? fmtDate(inv.sent_at) : '').replace(/^(\d{2}\.\d{2}\.)20(\d{2})$/, '$1$2')) : '';
    const estCap = fastVerd ? (inv.sent ? `<span class="ky-wf-cap" title="${sentTitle}">${sentLine}</span>` : '') : cap(`≈ ${numIS(n.total)}${inv.sent ? '<br>' + sentLine : ''}`,
      'Gróf áætlun: klst × taxti + smáhlutagjald + Redder-efni, m/vsk. Hún þekkir hvorki staðfestingargjald, akstur, afslátt né efni á söluverði'
      + (munur ? ' — drögin sjálf segja ' + numIS(inv.amount) + ' og sú tala ræður.' : '.'));
    // Sendingardagsetningin situr sem tala undir Krafa send, í sömu línu og klst/efni/áætlun
    // (var sér lína undir röðinni — Agnar 05.09.2026: í eðlilega línu miðað við hitt).
    const rvHtml = rvConf
      ? `<span class="ky-rv ok" title="Yfirmaður staðfesti í yfirferð">👔 Staðfest · ${esc(rv.review_confirmed_by||'')} ${rv.review_confirmed_at?esc(fmtDate(rv.review_confirmed_at)):''}</span>`
      : rvOn ? `<span class="ky-rv wait" title="Bíður yfirferðar yfirmanns (The Big Boss appið)">👔 Í yfirferð</span>` : '';
    return `<span class="ky-wf-boxes" style="display:inline-flex;flex:0 0 301px;width:301px;flex-direction:column;align-items:flex-end;gap:3px">
      <span style="display:inline-flex;align-items:center;gap:9px;flex-wrap:nowrap;${(hasNums||inv.sent)?'margin-bottom:27px':''}">
        ${withCap(wfBtn('tim','opentim','🕒','Tímask.','var(--blue-deep)','Opna Tímaskýrslu',!!timDoc), timCap, pdfLink(timDoc?bhDocUrl(timDoc):null,'Opna Tímaskýrslu PDF'))}
        ${withCap(wfBtn('efn','openefn','📄','Efnisl.','var(--blue-deep)','Opna Efnislista í Gerð Reikninga',!!efnDoc), efnCap, pdfLink(efnDoc?bhDocUrl(efnDoc):null, primDoc ? ('⭐ Aðalskjal mánaðarins: ' + esc(primDoc.title||'')) : 'Opna Efnislista PDF') + bothLink)}
        ${/* 👔 Yfirferð — SLÖKKT í bili (ósk Agnars 2026-09-03). Bakendinn
             (invoice_drafts.review_*) og yfirferd.html standa óhreyfð; til að
             kveikja aftur: fjarlægja false&& hér. */''}
        ${false&&rv?wfBtn('rev','review','👔','Yfirferð','var(--blue-deep)',rvOn?'Taka úr yfirferð (afturkalla beiðni)':'Senda Efnislistann í yfirferð til yfirmanns (birtist í The Big Boss appinu)',rvOn):''}
        ${wfBtn('conf','confirm','✓','Staðfest','var(--green)',conf?'Staðfest — smelltu aftur til að af-staðfesta':'Staðfesta',conf)}
        ${withCap(wfBtn('send','send','📤',inv.sent?'Sent í bókun':'Senda í bókun','var(--green)',inv.sent?'Þegar sent í bókun':'Senda skjölin á bókarann — þú velur hvaða skjöl fara með',!!inv.sent), estCap)}
        ${wfBtn('mark','sentmark','📨',!sentMarked(inv)&&String(inv.inv_key).startsWith('draftinv|')?'Senda í Payday':'Krafa send','var(--green)',sentMarked(inv)?('Krafa merkt send'+(inv.done_by?' af '+esc(inv.done_by):'')+(inv.done_at?' '+fmtDate(inv.done_at):'')+' — smelltu til að afmerkja (vistast fyrir allar tölvur)'):(String(inv.inv_key).startsWith('draftinv|')?'Stofna drög í Payday, senda kröfu eða merkja aðeins að hún sé send':'Merkja að krafan sé send — verður grænt og vistast fyrir allar tölvur'),sentMarked(inv))}
      </span>
      ${rvHtml}
    </span>`;
  }

  // ── Kröfu-röð (þrep 1/2/3) — EIN smíð fyrir fyrirtækja-spjöld OG þrepa-lista (Boss) ──
  // ▸ · verkstaður/R-nr + mánaðar-plata (+ aldur á þrepi 1) · undirlína · minnispunktur
  // · mono-upphæð · vinnuflæðis-lyklar (þrep 2/3) · Greitt/Fela. Sundurliðun undir.
  // ── Pörun við Payday (16.12.2026): tillögur á drögum sem bíða, „Þetta er reikningurinn" og ↩ Aftengja ──
  const dagStutt = d => d ? String(d).slice(8,10)+'/'+String(d).slice(5,7) : '—';
  const porunSkyring = c => c.tegund==='sama' ? (Math.abs(c.munur)>1 ? 'öryggisfé '+fmtKr(Math.abs(c.munur))+' haldið eftir' : 'sama upphæð')
    : c.tegund==='samanlagt' ? 'einn reikningur fyrir þessi drög og '+(c.med||[]).map(m=>wsDisp(m.worksite)+' '+monthTag(m.work_month)).join(', ')
    : c.tegund==='annar_greidandi' ? 'sama upphæð en annar greiðandi: '+c.customer
    : (c.munur>0?'+':'−')+fmtKr(Math.abs(c.munur))+' miðað við drögin';
  function tillagaHtml(inv){
    const pd = inv.wf && inv.wf.payday;
    const iPayday = pd ? '<div class="ky-till ky-till-drog">'+(pd.stada==='DRAFT' ? '📝 Drög stofnuð í Payday '+dagStutt(pd.at)+'. Kláraðu þau í Payday.' : '📨 Krafa send úr kerfinu '+dagStutt(pd.at)+(pd.nr?' · R-'+esc(pd.nr):''))+'</div>' : '';
    return iPayday + (inv.tillogur||[]).filter(c=>!(pd && c.tegund==='payday_drog')).map(c=>{
      if(c.tegund==='payday_drog') return '<div class="ky-till ky-till-drog">📝 Komið í Payday sem drög ('+fmtKr(c.amount)+') en ekki sent — parast þegar bókarinn sendir reikninginn.</div>';
      const drog = [inv.inv_key, ...(c.med||[]).map(m=>m.draft)];
      return '<div class="ky-till"><span>💡 Payday <b>R-'+esc(c.tilvisun)+'</b> · '+fmtKr(c.amount)+' · '+dagStutt(c.utgafudagur||c.gjalddagi)+' · '+esc(porunSkyring(c))+'</span>'
        + '<button type="button" class="ky-para" data-drog="'+esc(JSON.stringify(drog))+'" data-inv="'+esc(c.invoice_id)+'">Þetta er reikningurinn</button></div>';
    }).join('');
  }
  const leitar = (...reitir) => { const q=(state.search||'').trim().toLowerCase(); return !q || reitir.some(r=>String(r||'').toLowerCase().indexOf(q)!==-1); };
  const foldHaus = (lykill, titill, fjoldi, heild, opid) => '<div class="ky-sec ky-fold" data-fold="'+lykill+'" role="button" tabindex="0" aria-expanded="'+opid+'">'
    + '<h2>'+esc(titill)+'</h2><span class="ky-sec-n">'+fjoldi+' '+(fjoldi===1?'krafa':'kröfur')+' · '+(opid?'▾ loka':'▸ sýna')+'</span>'
    + (heild==null ? '' : '<span class="ky-sec-total ky-num">'+fmtNum(heild)+' <span class="boss-kr">kr</span></span>')+'</div>';
  function porunSection(){
    const rows = ((state.data&&state.data.poranir)||[]).filter(r=>leitar(r.worksite, r.customer, 'r-'+r.tilvisun));
    if(!rows.length) return '';
    const opid = state.opid.porun;
    const lina = r => '<div class="ky-lina"><span class="t"><b>'+esc(wsDisp(r.worksite))+'</b> '+esc(monthTag(r.work_month))+' → R-'+esc(r.tilvisun)+' · '+fmtKr(r.amount)
      + ' <small>'+(r.via==='handvirkt' ? 'staðfest'+(r.by?' af '+esc(r.by):'')+(r.at?' '+dagStutt(r.at):'') : 'sjálfvirkt')
      + (r.haldid_eftir>0 ? ' · öryggisfé '+fmtKr(r.haldid_eftir) : (Math.abs(r.draft_amount-r.amount)>1 ? ' · drögin voru '+fmtKr(r.draft_amount) : ''))+'</small></span>'
      + '<button type="button" class="ky-aftengja" data-draft="'+esc(r.draft)+'" data-inv="'+esc(r.invoice_id)+'" title="Rjúfa pörunina — drögin fara aftur á sinn stað. Ekkert breytist í Payday.">↩ Aftengja</button></div>';
    return foldHaus('porun', '🔗 Paraðar við Payday', rows.length, null, opid) + (opid ? '<div class="boss-panel ky-linur">'+rows.map(lina).join('')+'</div>' : '');
  }
  // Greiddar kröfur ársins: hvorki í Ógreitt né Ósent, svo þær eiga sinn eigin kafla með samtölu.
  function greittSection(alltaf){
    const G = state.data && state.data.greitt; if(!G) return '';
    const rows = (G.rows||[]).filter(r=>(state.showHidden || !invHidden(r)) && leitar(r.customer, r.worksite, 'r-'+r.tilvisun, r.kt));
    const taldar = rows.filter(r=>!invHidden(r));
    const opid = alltaf || state.opid.greitt;
    let html = foldHaus('greitt', '✅ Greitt '+G.ar, taldar.length, taldar.reduce((a,r)=>a+r.amount,0), opid);
    if(!opid) return html;
    if(!rows.length) return html + emptyBox(state.search?'Ekkert passar við leit':'Engin greiðsla skráð í ár');
    const manudir = [...new Set(rows.map(r=>r.dags.slice(0,7)))];
    html += manudir.map(m=>{
      const l = rows.filter(r=>r.dags.slice(0,7)===m), s = l.filter(r=>!invHidden(r)).reduce((a,r)=>a+r.amount,0);
      return '<div class="boss-panel ky-linur"><div class="ky-man"><span>'+esc(monthPeriod(m))+' · '+l.length+'</span><span class="ky-num">'+fmtKr(s)+'</span></div>'
        + l.map(r=>'<div class="ky-lina"'+(invHidden(r)?' style="opacity:.5"':'')+'><span class="t"><span class="ky-num">'+dagStutt(r.dags)+'</span> · '+(r.source==='payday'?'R-':'')+esc(r.tilvisun||'')+' · <b>'+esc(r.customer)+'</b>'
          + (r.worksite?' <small>'+esc(wsDisp(r.worksite))+'</small>':'')+(r.handvirkt?' <small>merkt greitt</small>':'')+(invHidden(r)?' <small>falin, ekki talin</small>':'')+'</span><span class="k ky-num">'+fmtKr(r.amount)+'</span></div>').join('')
        + '</div>';
    }).join('');
    return html;
  }
  async function kyPorun(action, drog, invoiceId, btn){
    const texti = btn.textContent; btn.disabled = true; btn.textContent = 'Vista…';
    try{
      const r = await fetch('/api/krofu-yfirlit-bru', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ action, drafts: drog, invoice_id: invoiceId, by: bhMe()||'' }) });
      const j = await r.json().catch(()=>({}));
      if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
      kyTilkynna(action==='para' ? '✓ Parað við R-'+esc(j.tilvisun)+' — má aftengja neðst undir „Paraðar við Payday"' : '↩ Aftengt', false);
      await fetchAll(); metaFromState(); renderList(); cacheStore();
    }catch(e){ kyTilkynna('✗ '+esc(e.message||e), true); btn.disabled = false; btn.textContent = texti; }
  }

  function invRow(inv, tier, t2chk){
    if(tier===3 && inv.vidbot && t2DragLykill(inv.worksite, inv.work_month)) return '';   // sameinað drögunum (05.10.2026)
    // 17.09.2026: áður annaðhvort R-númer EÐA verkstaður, svo Payday-kröfur földu
    // alltaf verkstaðinn. Nú bæði — verkstaðurinn er það sem segir hvaða verk þetta er.
    const wsName = inv.worksite || (inv.draft_match && inv.draft_match.worksite) || '';
    const rnum = inv.tilvisun
      ? ('R-' + esc(inv.tilvisun) + (wsName ? '<span class="ky-wsname"> · ' + esc(wsDisp(wsName)) + '</span>' : ''))
      : (wsName ? esc(wsDisp(wsName)) : ('#' + esc(inv.id || '')));
    let sub;
    if(tier===3){
      // 16.11.2026: „＋ Stofna drög" beint á röðinni — verður að Ósendum drögum með raunverulegri upphæð, án ferðar í Gerð reikninga.
      const stofnaHtml = erTimaRod(inv)
        ? ' · <button type="button" class="ky-stofna-drog" data-ws="'+esc(inv.worksite)+'" data-m="'+esc(inv.work_month)+'" title="Stofna drög úr Tímaveru fyrir þennan mánuð: tímar × taxti verksins + smáhlutagjald. Akstur og efni bætirðu við á eftir." style="border:1px solid var(--gold-600,#b8892e);background:transparent;border-radius:6px;padding:1px 8px;font:inherit;font-size:11.5px;font-weight:600;color:var(--ink);cursor:pointer">＋ Stofna drög</button>'
        : '';
      sub = esc(monthLbl(inv.work_month)) + (inv.hours!=null ? ' · '+inv.hours.toFixed(inv.eftir_sameiningu?1:0).replace('.',',')+'t' : '') + (inv.partial && state.newest ? ' · til '+esc(dayMon(state.newest)) : '') + stofnaHtml
        + (inv.eftir_sameiningu ? ' · <b title="Þessi mánuður rann inn í samreikning '+esc(monthLbl(inv.eftir_sameiningu))+' með '+(Math.round((Number(inv.vistad_klst)||0)*10)/10).toLocaleString('is-IS')+' klst. Tímarnir hér bættust við í Tímaveru eftir það og eru ekki á reikningnum. Feldu röðina ef þeir eiga ekki að rukkast.">＋ tímar sem bættust við eftir sameiningu í '+esc(monthLbl(inv.eftir_sameiningu))+'</b>' : '')
        + (inv.samr_vidbot && !inv.eftir_sameiningu ? ' · <b title="Þessi mánuður er samreikningur. Tímarnir hér bættust við í Tímaveru eftir að hann var vistaður og eru ekki á honum.">＋ tímar sem bættust við á samreikningi</b>' : '')
        + (inv.samr_laest ? ' · <span style="color:var(--muted)">samreikningurinn er '+esc(inv.samr_laest)+'</span>' : '')
        + (inv.samr_vidbot ? kyVidbotTakki(inv) : '')
        + ((inv.vidbot && !inv.samr_vidbot && !inv.eftir_sameiningu) ?' · <b title="Drögin í Gerð Reikninga voru vistuð '+esc(fmtDate(inv.vistad_dags))+' með '+(Math.round((Number(inv.vistad_klst)||0)*10)/10).toLocaleString('is-IS')+' klst. Þetta eru tímarnir sem hafa bæst við í Tímaveru síðan — þeir eru ekki í drögunum. Meðan mánuðurinn stendur fara þeir sjálfir inn á 2 tíma fresti (drog-timar); eldri mánuði: opnaðu Gerð Reikninga, 📥 sæktu tímana og vistaðu.">＋ nýir tímar síðan drög voru vistuð '+esc(fmtDate(inv.vistad_dags))+'</b>' : '');
    } else {
      sub = esc(inv.source||'');
      if(inv.bidur_porun) sub += ' · bíður pörunar við kröfuna';
      // Viðbótardrag samreiknings: merkt svo það sjáist hvort er hvað (sendi samreikningurinn eða nýja ósenda dragið).
      const vbGr = window.BhVidbot && inv.source==='gerd-drög' ? window.BhVidbot.grunnur(inv.worksite) : null;
      if(vbGr){
        const kd = window.BhVidbot.kedja(Object.values(REVIEWS), vbGr, inv.work_month), s = kd[kd.length-1];
        const st = s ? kyLaest(s) : null;
        sub += ' · <b class="ky-vidbot-merki" title="Sérstakt ósent drag með tímum sem bættust við eftir samreikninginn. Samreikningurinn sjálfur er óbreyttur.">＋ Viðbót við samreikning'
          + (s ? ' '+esc(window.BhVidbot.manudirSamr(s).map(m=>monthLbl(m)).join(' + ')) : '') + (st ? ' (hann er '+esc(st)+')' : '') + '</b>';
      }
      if(tier===2 && inv.source==='gerd-drög'){
        const vb = vidbotFyrir(inv.worksite, inv.work_month);
        if(vb && vb.samr_vidbot) sub += ' · <b title="Tímar sem hafa bæst við í Tímaveru eftir að samreikningurinn var vistaður. Samreikningur uppfærist ekki sjálfkrafa.">＋ '+(Math.round((Number(vb.hours)||0)*10)/10).toLocaleString('is-IS')+' klst nýir á samreikningnum · ≈ '+fmtNum(vb.amount)+' kr</b>' + kyVidbotTakki(vb);
        else if(vb) sub += ' · <b title="Tímar sem hafa bæst við í Tímaveru síðan drögin voru vistuð '+esc(fmtDate(vb.vistad_dags))+' — þeir eru EKKI í drögunum enn. Meðan mánuðurinn stendur fara þeir SJÁLFIR inn á 2 tíma fresti (drog-timar, 10 mín eftir Tímaveru-sókn); eldri mánuði: opnaðu Gerð Reikninga, 📥 sæktu tímana og vistaðu. Viltu handstýra tímunum: skrifaðu 🔒tímar í athugasemd dragsins.">＋ '+(Math.round((Number(vb.hours)||0)*10)/10).toLocaleString('is-IS')+' klst nýir síðan vistað '+esc(fmtDate(vb.vistad_dags))+' · ≈ '+fmtNum(vb.amount)+' kr</b>';
      }
      // Heklureitur (04.12.2026): ósend drög telja sjálf úr Ajour (drog-timar → _gata-drog.js), líka eftir mánaðamót.
      if(tier===2 && inv.source==='gerd-drög' && !inv.sent && !inv.done && /heklu\s*reit/i.test(String(inv.worksite||''))) sub += ' · <b title="Magnið er kláruð göt mánaðarins í Ajour og uppfærist sjálfkrafa á 2 tíma fresti þar til drögin eru send. Handvirk leiðrétting á magni og staðfestingarhakið haldast.">⟳ telur sjálft úr Ajour</b>';
    }
    // Líklega-greitt vísbending (banka-krossvísun): grænn blær + skýringarlína.
    // 05.12.2026 (Agnar: „bætir við checkmark þegar atriði eru tengd"): ✓ + bankalínan úr Bókhaldi (bok_bankafaerslur), og
    // hver lagði inn þegar það er ANNAR greiðandi (t.d. systurfélag leggur inn greiðslu sem kúnni greiddi á ranga kt.).
    const lp = tier===1 && inv.likely_paid && inv.bank;
    const bankDags = d => d ? String(d).slice(0,10).split('-').reverse().join('/') : '';
    const bankLine = lp
      ? `<div class="ky-bank" title="${esc('Bankafærsla í Bókhaldi: '+(inv.bank.text||''))}">🏦 ✓ Fannst í banka — ${fmtKr(inv.bank.amount)} · ${esc(bankDags(inv.bank.date))}${inv.bank.annar_greidandi?' · <b>lagt inn af öðrum: '+esc(inv.bank.nafn||'?')+'</b>':''}${inv.bank.samanlogd?' · <b>ein færsla fyrir '+inv.bank.samanlogd+' reikninga</b>':''}${inv.bank.extra>0?' (+'+fmtKr(inv.bank.extra)+' vextir/gjöld)':''} — staðfestu með ✓ Greitt</div>`
      : '';
    // 01.11.2026: Payday-drög sem afrita þennan ógreidda reikning eru sameinuð hér (teljast ekki aftur sem ósend) — sýnt svo sjáist hvað hvarf.
    const sameinadLine = (tier===1 && inv.sameinad_drog && inv.sameinad_drog.length)
      ? `<div class="ky-bank" style="color:var(--muted,#8a7f6c);font-weight:500">🔗 Payday-drög á sömu upphæð sameinuð hér (${inv.sameinad_drog.map(d=>'R-'+esc(String(d.tilvisun||'drög').slice(0,11))).join(', ')}) — teljast ekki aftur sem ósend</div>`
      : '';
    // 10.11.2026 (Agnar: „setja aftur Efnislistann þangað sem var sendur svo ég sjái sundurliðunina"): sendur reikningur
    // (þrep 1) sem brúin tengdi sjálfvirkt við drög (sjalfvirk_tenging: draftinv|verkstaður|mánuður ↔ tilvísun) fær tengil á
    // PDF-ið sem var vistað með þeim drögum. Aðeins lestur — ekkert er skrifað og ekkert reiknað upp á nýtt.
    const _sjT = tier===1 ? (((state.data||{}).sjalfvirk_tenging)||[]).find(x=>String(x.tilvisun)===String(inv.tilvisun)) : null;
    const _sjK = _sjT ? String(_sjT.draft||'').split('|') : [];
    // 16.11.2026 (Agnar: „ég þarf að geta séð eldri efnislista, kveiktu á þeim aftur"): reikningur sem hangir á drögum um
    // payday_invoice_id (eða sami verkstaður + sama upphæð, ein drög) fær tengilinn líka — áður aðeins sjálfvirkt tengdir
    // reikningar, svo R-364 (Tindasel) og R-386 (Rafís) stóðu án Efnislista þótt PDF-ið væri til.
    const _vd = (tier===1 && _sjK.length!==3) ? vinnuDrog(inv, 1) : null;
    const _sjLykill = _sjK.length===3 ? (_sjK[1]+'|'+_sjK[2]) : ((_vd && _vd.worksite_name && _vd.work_month) ? (_vd.worksite_name+'|'+_vd.work_month) : '');
    const _sjDocs = (_sjLykill ? (EFDOCS[_sjLykill]||[]) : []).filter(d=>d.doc_type!=='innra' && d.doc_type!=='timabok_pdf' && d.doc_type!=='payday_reikningur' && bhDocUrl(d));
    const _sjDoc = _sjDocs.find(d=>d.is_primary) || _sjDocs.find(d=>/pdf/.test(d.doc_type||'')) || _sjDocs[0] || null;
    const sendPdfLine = _sjDoc
      ? `<div class="ky-bank"><a data-ky-sendpdf href="${esc(bhDocUrl(_sjDoc))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="${esc(_sjDoc.title||'Efnislisti')} — sundurliðunin sem fylgdi reikningnum" style="color:var(--blue-deep,#1d4f7a);font-weight:600;text-decoration:none">📄 Efnislisti · sundurliðun</a></div>`
      : '';
    // 25.11.2026 (Agnar: „downloada reikningum inn í kerfið til baka og festast á gamla efnislistann … sjálfkrafa við pörun"):
    // speglaði Payday-reikningurinn (payday-reikningur-spegla-background → efnislisti_documents doc_type='payday_reikningur')
    // birtist hér við hlið efnislistans svo parið haldist saman og hverfi ekki þegar röðin fer úr Ógreitt. Aðeins lestur.
    const _reikDoc = (_sjLykill ? (EFDOCS[_sjLykill]||[]) : []).find(d=>d.doc_type==='payday_reikningur' && bhDocUrl(d));
    // 25.11.2026 (Agnar: „sést ekki"): opna gegnum /api/skjal (samlægt, inline) þegar skjalið er Supabase-hýst (sb:) —
    // krossa-léns public_url Supabase hleðst niður í stað þess að birtast í appinu/símanum. Drive-skjöl halda sínum hlekk.
    const _reikHref = _reikDoc ? (String(_reikDoc.drive_file_id||'').startsWith('sb:') ? ('/api/skjal?id=' + encodeURIComponent(_reikDoc.drive_file_id)) : bhDocUrl(_reikDoc)) : '';
    const reikPdfLine = _reikDoc
      ? `<div class="ky-bank"><a href="${esc(_reikHref)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="${esc(_reikDoc.title||'Payday reikningur')} — reikningurinn eins og Payday gaf hann út, vistaður í kerfinu" style="color:var(--green-deep,#2e6b43);font-weight:600;text-decoration:none">🧾 Payday reikningur</a></div>`
      : '';
    // Mánaðar-plata (skönnun eftir mánuði) — úr gjalddaga, annars vinnumánuði (þrep 3).
    // Samreikningur: platan sýnir ALLA mánuðina sem reikningurinn nær yfir.
    const _mfMon = ((REVIEWS[(inv.worksite||'')+'|'+(inv.work_month||'')]||{}).merged_from||[]).map(x=>x.work_month);
    const mtag = (!inv.gjalddagi && _mfMon.length)
      ? monthTagSpan([..._mfMon, inv.work_month])
      : monthTag(inv.gjalddagi || inv.work_month);
    const mtagHtml = mtag ? `<span class="boss-monotag" title="Reikningsmánuður">${esc(mtag)}</span>` : '';
    const perHtml = periodTag(inv, tier);
    // Minnispunktur — dauf-strikaður reitur; 📝 fyllist þegar punktur er til.
    // Þrep 2: í EFRI línuna (inni í nafna-blokkinni) svo röðin styttist og takkarnir komist á skjáinn.
    const note = inv.note || '';
    const noteHtml = tier===2 ? '' : `<div class="ky-notewrap"><span class="ky-note-ic" style="${note||inv.note_ovistad?'':'opacity:.35'}">${kyPunktMerki(inv.note_ovistad)}</span><textarea class="ky-note" rows="1" data-key="${esc(inv.inv_key)}" placeholder="minnispunktur…">${esc(note)}</textarea></div>`;
    const noteInline = tier===2 ? `<div class="ky-notewrap" style="width:auto;margin-top:3px"><span class="ky-note-ic" style="font-size:10px;${note||inv.note_ovistad?'':'opacity:.35'}">${kyPunktMerki(inv.note_ovistad)}</span><textarea class="ky-note" rows="1" data-key="${esc(inv.inv_key)}" placeholder="minnispunktur…" style="font-size:10.5px">${esc(note)}</textarea></div>` : '';
    // Sundurliðun — opnast við smell á röð.
    const detailCells = [
      ['Gjalddagi', inv.gjalddagi ? inv.gjalddagi.split('-').reverse().join('/') : '—'],
      ['Eindagi', esc(inv.eindagi||'—')],
      ['Uppruni', esc(inv.source||'—')],
      ['Upphæð', fmtKr(inv.amount)],
      ['Tímabil', esc(monthPeriod(inv.gjalddagi || inv.work_month))],
    ].map(([l,v])=>`<div><div class="kd-l">${l}</div><div class="kd-v">${v}</div></div>`).join('');
    const bankDetail = (inv.bank)
      ? `<div class="ky-bank" style="margin-top:9px;font-size:11px">🏦 ✓ Tengt bankafærslu í Bókhaldi: ${fmtKr(inv.bank.amount)} · ${esc(String(inv.bank.date||'—').slice(0,10).split('-').reverse().join('/'))}${inv.bank.text?' · '+esc(inv.bank.text):''}${inv.bank.annar_greidandi?' <b>(annar greiðandi en á reikningnum)</b>':''}${inv.bank.samanlogd?' <b>(ein færsla fyrir '+inv.bank.samanlogd+' reikninga)</b>':''}${inv.bank.extra>0?' <span style="color:var(--warn)">(+'+fmtKr(inv.bank.extra)+' vextir/gjöld)</span>':''}</div>`
      : '';
    const gj = (tier===1&&inv.gjalddagi) ? `<span class="ky-num">${inv.gjalddagi.split('-').reverse().join('/')}</span> &nbsp;·&nbsp; ` : '';
    return `
      <div class="ky-invrow${tier===2?' ky-t2':''}">
        <div class="ky-row${lp?' ky-likely':''}" data-key="${esc(inv.inv_key)}"${(inv._hidden||inv._done)?' style="opacity:.5"':''}>
          ${pakkiHak(inv, inv.bidur_porun?2:tier)}${t2chk||''}<span class="ky-caret2">▸</span>${kyStadaPilla(kyStada(inv, tier))}
          <button class="kyf-mobile ky-more" type="button" aria-expanded="false" aria-label="Sundurliðun og aðgerðir"></button>
          <div class="ky-main">
            <div class="ky-ws"><span class="n">${rnum}</span>${mtagHtml}${perHtml}${tier===1?agingPill(inv.days_overdue):(tier===2&&inv.gamalt?aldursPilla(inv.work_month):'')}</div>
            <div class="ky-sub">${gj}${sub}</div>
            ${bankLine}
            ${sameinadLine}
            ${sendPdfLine}
            ${reikPdfLine}
            ${tillagaHtml(inv)}
            <span class="kyf-mobile ky-note-preview"></span>
            ${noteInline}
          </div>
          ${tier===2?'<span style="flex:1 1 0;min-width:0"></span>':''}
          ${noteHtml}
          <span class="ky-amt ky-num">${fmtNum(inv.amount)}<span class="boss-kr">kr</span></span>
          ${(tier===2||tier===3||inv.bidur_porun)?wfStrip(inv, inv.bidur_porun?2:tier):''}
          <div class="ky-actrow" style="display:flex;gap:6px;flex-shrink:0">${actChips(inv, inv.bidur_porun?2:tier)}</div>
        </div>
        <div class="ky-detail" style="display:none">
          <div style="display:flex;flex-wrap:wrap;gap:12px 28px">${detailCells}</div>
          ${bankDetail}
        </div>
      </div>`;
  }
  // 2026-07-07: Per-fyrirtæki view — build ONLY the invoice-rows for a set of
  // invoices (reused by the company cards so the class-based click/note/action
  // wiring below picks them up automatically).
  /* Gátmerki í sameina-ham (þrep 2) — AÐEINS á gerd-drög raðir sem eiga sitt
   * eigið worksite_name+work_month, ekki Payday-drög.
   *
   * 15.10.2026 — Agnar: „ég get ekkkert sameinað ennþáaa". Ákvörðunin bjó
   * afrituð inni í renderDebtor, sem AÐEINS þrepa-sýnin notar. Fyrirtækja-
   * sýnin fer um buildInvoiceRows, sem sendi fast tómt t2chk — svo hakreitirnir
   * birtust aldrei þar. MÆLT á lifandi vef: ✗ Hætta virkt, 8 .ky-tblock2,
   * 18 raðir, 0 .kyf-t2-chk. Reglan er ein, svo hún á að eiga einn stað. */
  function t2Hak(inv, tier){
    return (tier===2 && t2SelectMode && inv.source==='gerd-drög' && inv.worksite && inv.work_month)
      ? `<input type="checkbox" class="kyf-t2-chk" data-key="${esc(inv.inv_key)}" ${t2Selected.has(inv.inv_key)?'checked':''} onclick="event.stopPropagation()" style="width:15px;height:15px;cursor:pointer;flex-shrink:0;accent-color:var(--gold-600);margin-right:2px">`
      : '';
  }
  // 📑 PDF-pakki til yfirferðar (19.12.2026): HVER röð má haka við (Agnar: „leyfðu mér að haka við hvað sem er“) — líka kröfur sem eru
  // þegar í Payday og kröfur án verkstaðar/mánaðar. Efnislisti/Tímaskýrsla finnast í efnislisti_documents eftir verkstað + mánuði;
  // vanti þau stendur það á forsíðu PDF-sins („VANTAR“) í stað þess að reiturinn vanti.
  function pakkiHaegt(inv){ return !!(inv && inv.inv_key); }
  // Verkstaður + mánuður sem skjölin eru geymd undir. Drög bera hvort tveggja; Payday-krafa fær það úr dröginu sem hangir á henni
  // (pakki_skjol, getur verið fleiri en einn mánuður ef samreikningur); annars tómt → „VANTAR“ á forsíðunni.
  function pakkiSkjol(iv){
    if(iv.worksite && iv.work_month) return [{ ws: iv.worksite, wm: iv.work_month }];
    if(Array.isArray(iv.pakki_skjol) && iv.pakki_skjol.length) return iv.pakki_skjol.map(x=>({ ws: x.ws, wm: x.wm }));
    return [{ ws: iv.worksite || '', wm: '' }];
  }
  function pakkiHak(inv, tier){
    if(!pakkiHaegt(inv)) return '';
    return `<label class="kyf-pk-hak" title="Haka við til að setja Efnislista og Tímaskýrslu þessarar kröfu í PDF-pakka til yfirferðar"><input type="checkbox" class="kyf-pk-chk" data-key="${esc(inv.inv_key)}" ${pakkiVal.has(inv.inv_key)?'checked':''} aria-label="Velja kröfuna í PDF-pakka"></label>`;
  }
  // Hakreitur á fyrirtækjaspjaldinu: velur/afvelur allar hæfar kröfur þess (hálfhakað þegar aðeins sumar eru valdar).
  function pakkiCoHak(invs){
    const keys = (invs||[]).filter(pakkiHaegt).map(i=>i.inv_key);
    if(!keys.length) return '';
    const n = keys.filter(k=>pakkiVal.has(k)).length;
    return `<label class="kyf-pk-hak kyf-pk-hak-co" title="Haka við allar kröfur fyrirtækisins (${keys.length}) í PDF-pakka til yfirferðar"><input type="checkbox" class="kyf-pk-co" data-keys="${esc(JSON.stringify(keys))}" ${n===keys.length?'checked':''} ${(n>0&&n<keys.length)?'data-hluti="1"':''} aria-label="Velja allar kröfur fyrirtækisins í PDF-pakka"></label>`;
  }
  function buildInvoiceRows(invoices, tier){
    return (invoices||[]).map(inv=>invRow(inv, tier, t2Hak(inv, tier))).join('');
  }
  // 05.10.2026 (Agnar: „geturðu sameinað allt svona sem er í sama mánuði"): viðbótartímar (vidbot) fyrir verkstað|mánuð
  // sem á vistuð drög í Ósendar birtast INNI í drögunum („＋ N klst nýir síðan vistað …"), ekki sem sér lína í Tími eftir.
  // Upphæðin telst áfram í Tíma-heildinni (KPI, merki, samtals) — aðeins línan flyst.
  function t2DragLykill(ws, wm){
    for(const d of (((state.data||{}).tier2||{}).debtors||[])) for(const iv of (d.invoices||[]))
      if(iv.source==='gerd-drög' && !iv.hidden && !iv.done && iv.worksite===ws && iv.work_month===wm) return true;
    return false;
  }
  function vidbotFyrir(ws, wm){
    for(const d of ((state.tier3||{}).debtors||[])) for(const iv of (d.invoices||[]))
      if(iv.vidbot && iv.worksite===ws && iv.work_month===wm) return iv;
    return null;
  }

  // Per-fyrirtæki: eitt spjald per greiðanda með öll þrjú þrepin saman
  // (🔴 ógreitt · 🟡 ósent · ⚪ tími eftir). Sameinar l1/l2/l3 eftir kt (annars nafni).
  function renderCompanyView(l1,l2,l2cur,l3,l3old){
    const normName = s => String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
    // name → kt úr ÖLLUM þrepum sem HAFA kt, svo kt-lausar raðir (t.d.
    // NLSH-punktavirði skráð sem „ÞG verktakar ehf." án kt í ⚪ Áunnið-þrepinu)
    // sameinist rétta fyrirtæki í stað þess að lenda á sér-spjaldi.
    // 26.11.2026: l2cur = ósend drög líðandi mánaðar (bucket '2c') teljast með Áunnið en rendera sem þrep 2 (sameina-hakið).
    const nameToKt = new Map();
    for(const arr of [l1,l2,l2cur,l3,l3old]) for(const d of (arr||[])){ const kt=ktDigits(d.kt); const nn=normName(d.customer); if(kt && nn && !nameToKt.has(nn)) nameToKt.set(nn, kt); }
    const keyf = d => { const kt=ktDigits(d.kt); if(kt) return kt; const nn=normName(d.customer); return nameToKt.get(nn) || nn; };
    const map = new Map();
    const add = (arr,tier)=>{ for(const d of (arr||[])){ const k=keyf(d); let g=map.get(k);
      if(!g) map.set(k, g={ kt:d.kt||'', customer:d.customer, t:{} });
      if(!g.kt && d.kt) g.kt=d.kt; if(!g.customer && d.customer) g.customer=d.customer;
      g.t[tier]=d; } };
    add(l1,1); add(l2,2); add(l2cur,'2c'); add(l3,3); add(l3old,'3o');
    let companies = [...map.values()].map(g=>{
      const s1=g.t[1]?g.t[1].outstanding_kr:0, s2=(g.t[2]?g.t[2].outstanding_kr:0)+(g.t['3o']?g.t['3o'].outstanding_kr:0),
            s2c=g.t['2c']?g.t['2c'].outstanding_kr:0, s3=g.t[3]?g.t[3].outstanding_kr:0;
      return {...g, s1,s2,s2c,s3, sAun:s2c+s3, total:s1+s2+s2c+s3};
    });
    const q=(state.search||'').trim().toLowerCase(), qd=q.replace(/\D/g,'');
    if(q) companies = companies.filter(c=> String(c.customer||'').toLowerCase().indexOf(q)!==-1 || (qd.length>=3 && ktDigits(c.kt).indexOf(qd)!==-1));
    companies.sort((a,b)=>{
      if(state.sort==='amount_asc') return a.total-b.total;
      if(state.sort==='name') return String(a.customer||'').localeCompare(String(b.customer||''),'is');
      return b.total-a.total;
    });
    const total = companies.reduce((a,c)=>a+c.total,0);
    /* ☑ Velja — hakreita-hamurinn (Agnar 15.10.2026: „væri kanski bara fínt ef
     * það væru box sem ég get hakað í og ýtt á sameina síðan").
     *
     * Hamurinn var ALLUR til fyrir: `t2SelectMode` teiknar hakreit á hverja
     * gerd-drög röð í `buildInvoiceRows`, `t2Selected` safnar þeim og stikan
     * `.kyf-t2-bar` (í skel síðunnar, utan listans) ber „🔗 Sameina valdar →".
     * Kveikjan bjó hins vegar EINGÖNGU í þrepa-hausnum `section(2,…)` — og
     * „Per fyrirtæki" teiknar engan slíkan haus.
     * MÆLT 15.10.2026 á #krofuyfirlit: 1 `.ky-sec` í DOM, 0 `.kyf-t2-sel-toggle`.
     * Agnar er í þeirri sýn, svo hamurinn var óaðgengilegur — ekki óhannaður.
     * Sami takki og sömu klasar, svo smellarinn neðar bindur hann sjálfkrafa:
     * hann bindur á öllum `listEl` og hausinn er þar inni. */
    const selBtn = `<button class="kyf-t2-sel-toggle boss-btn ${t2SelectMode?'obsidian':'ivory'} sm" type="button" title="Haka í þau drög sem eiga að sameinast">${t2SelectMode?'✗ Hætta':'☑ Velja'}</button>`;
    const head = `<div class="ky-sec"><h2>Per fyrirtæki</h2><span class="ky-sec-n">${companies.length} fyrirtæki</span>${selBtn}<span class="ky-sec-total ky-num">${fmtNum(total)} <span class="boss-kr">kr</span></span></div>`+
      `<div class="ky-sec-sub">Ógreitt + ósent + áunnið í mánuðinum saman á hvert fyrirtæki.</div>`;
    if(!companies.length) return head + emptyBox(state.search?'Ekkert passar við leit':'Engin fyrirtæki');
    const badge=(cls,label,val)=> `<span class="boss-badge ${cls} ky-num">${label} ${fmtNum(val)} kr</span>`;
    // 05.10.2026: Tími eftir-blokk sem á aðeins línur sem eru sameinaðar drögunum (vidbot) birtist ekki tóm
    // 19.10.2026 (Agnar): þrepahausarnir „Ógreitt" og „Tími eftir" fara — stöðumerkið á
    // röðinni segir það sama.
    // 20.10.2026 (Agnar: „taka burt ósendar línuna, hálf óþarfi"): „Ósendar"-línan fer líka. Sameina-takkinn, sem bjó á henni,
    // flyst upp í hausinn við hlið merkjanna (sameinaBtn skilar tómu nema ≥2 drög séu sameinanleg, svo hann birtist aðeins þar sem hann á við).
    const tierBlock=(d,tier,title,led)=> (!d || (tier===3 && !buildInvoiceRows(d.invoices||[], tier))) ? '' : `
      <div class="${tier===2?'ky-tblock2':''}">
        ${buildInvoiceRows(d.invoices||[], tier)}
      </div>`;
    // Lit-rönd vinstra megin á spjaldinu (ósk-forgangur: ógreitt > ósent > áunnið) — sama
    // forgangsröð og stöðumerkin sjálf, svo spjaldið ber litinn á undan því að þú lesir röðina.
    const cardAcc = c => c.s1 ? 'ky-acc-red' : c.s2 ? 'ky-acc-gold' : c.sAun ? 'ky-acc-blue' : '';
    const body = companies.map(c=>`
      <div class="ky-card ${cardAcc(c)}">
        <div class="ky-card-head" role="button" tabindex="0" title="Smelltu til að opna/loka">
          <span class="ky-caret">▾</span>
          ${pakkiCoHak([...((c.t[1]||{}).invoices||[]), ...((c.t[2]||{}).invoices||[]), ...((c.t['3o']||{}).invoices||[]), ...((c.t['2c']||{}).invoices||[]), ...((c.t[3]||{}).invoices||[])])}
          ${bannerMynd([...((c.t[1]||{}).invoices||[]), ...((c.t[2]||{}).invoices||[]), ...((c.t['3o']||{}).invoices||[]), ...((c.t['2c']||{}).invoices||[]), ...((c.t[3]||{}).invoices||[])])}
          <div style="display:flex;flex-direction:column;gap:6px;min-width:0">
            <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">${nafnTengill(c.customer, c.kt, wsDisp(c.customer)||'(óþekkt)')}${c.kt?`<span class="ky-kt">kt ${esc(ktFmt(c.kt))}</span>`:''}${greidHaus([...((c.t[2]||{}).invoices||[]), ...((c.t['3o']||{}).invoices||[]), ...((c.t['2c']||{}).invoices||[]), ...((c.t[3]||{}).invoices||[])], c.customer, c.kt)}</div>
            <div class="ky-tags" style="margin-top:0">${c.s1?badge('ogreitt','Ógreitt',c.s1):''}${c.s2?badge('osent','Ósent',c.s2):''}${c.sAun?badge('','Áunnið',c.sAun):''}${sameinaBtn([...((c.t[2]||{}).invoices||[]), ...((c.t['2c']||{}).invoices||[])], [...((c.t['3o']||{}).invoices||[]), ...((c.t[3]||{}).invoices||[])])}</div>
          </div>
          <div class="ky-total"><div class="l">Samtals</div><div class="v ky-num">${fmtNum(c.total)} <span class="boss-kr">kr</span></div></div>
        </div>
        <div class="ky-card-rows" style="display:block">
          ${tierBlock(c.t[1],1,'Ógreitt','#b5522a')}
          ${tierBlock(c.t[2],2,'Ósendar','#c9a54a')}
          ${tierBlock(c.t['3o'],3,'Ósent (án draga)','#c9a54a')}
          ${tierBlock(c.t['2c'],2,'Áunnið (drög)','#8f8776')}
          ${tierBlock(c.t[3],3,'Áunnið (tímar)','#8f8776')}
        </div>
      </div>`).join('');
    return head + body;
  }

  function renderDebtor(db, tier, lidid){
    const nm = db.customer || '(óþekkt)';
    // Þrep 3: titillinn er greiðandinn → sýnum verkstað(i) sem undirlínu (úr gögnum).
    let metaHtml = db.kt ? `<span class="ky-kt">kt ${esc(ktFmt(db.kt))}</span>` : '';
    if(tier===3){
      const ws = [...new Set((db.invoices||[]).map(i=>i.worksite).filter(Boolean))];
      if(ws.length) metaHtml = `<span class="ky-kt">📍 ${ws.map(esc).join(' · ')}</span>`;
    }
    if(tier===2 || tier===3) metaHtml += greidHaus(db.invoices, db.customer, db.kt);
    let agBar = '';
    if(tier===1){
      let agG=0, agA=0, agR=0;
      (db.invoices||[]).forEach(inv=>{ const d=inv.days_overdue; const amt=inv.amount||0;
        if(d==null){ agG+=amt; } else if(d>90){ agR+=amt; } else if(d>30){ agA+=amt; } else { agG+=amt; } });
      const agTot = agG+agA+agR || 1;
      agBar = '<div class="ky-agebar">'+
        (agG?'<div style="width:'+(agG/agTot*100)+'%;background:var(--green)"></div>':'')+
        (agA?'<div style="width:'+(agA/agTot*100)+'%;background:var(--gold-500)"></div>':'')+
        (agR?'<div style="width:'+(agR/agTot*100)+'%;background:var(--red)"></div>':'')+
      '</div>';
    }
    const rows = buildInvoiceRows(db.invoices, tier);
    // Zero-balance debtors (e.g. everything netted to 0 after mark-paid) render
    // collapsed by default so they don't clutter the list; nonzero = expanded.
    const collapsed = (db.outstanding_kr||0) === 0;
    const cnt = `${(db.invoices||[]).length} ${tier===3?'liðir':(tier===2?'drög':'reikningar')}${tier===1?' · elsti gjalddagi '+(db.oldest_due ? db.oldest_due.split('-').reverse().join('/') : '—'):''}`;
    const dbAcc = tier===1 ? 'ky-acc-red' : (tier===2 || lidid) ? 'ky-acc-gold' : 'ky-acc-blue';
    return `
      <div class="ky-card ${dbAcc}">
        <div class="ky-card-head" role="button" tabindex="0" title="Smelltu til að opna/loka">
          <span class="ky-caret">${collapsed?'▸':'▾'}</span>
          ${bannerMynd(db.invoices)}
          <div style="display:flex;flex-direction:column;gap:4px;min-width:0">
            <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">${db.customer ? nafnTengill(db.customer, db.kt, nm) : `<span class="ky-name">${esc(nm)}</span>`}${metaHtml}</div>
            ${agBar}
            <div class="ky-kt">${cnt}</div>
          </div>
          <div style="margin-left:auto;display:flex;gap:10px;align-items:center">
            ${tier===2?sameinaBtn(db.invoices):''}
            <div class="ky-total" style="margin-left:0"><div class="l">${tier===3?(lidid?'Ósent, áætlað':'Áætlað'):(tier===2?'Ósent':'Útistandandi')}</div><div class="v ky-num">${fmtNum(db.outstanding_kr)} <span class="boss-kr">kr</span></div></div>
          </div>
        </div>
        <div class="ky-card-rows" style="display:${collapsed?'none':'block'}">${rows}</div>
      </div>`;
  }

  function section(tier, icon, title, subtitle, live, lidid){
    // lidid (aðeins þrep 2): liðnir mánuðir án draga — ósendir líka, rendera sem þrep 3 svo þeir haldi sínum aðgerðum.
    const l3o = lidid || [];
    const disp = searchSort(live), disp3 = searchSort(l3o);
    const total = sumKr(live)+sumKr(l3o), n = countN(live)+countN(l3o);
    const selBtn = tier===2
      ? `<button class="kyf-t2-sel-toggle boss-btn ${t2SelectMode?'obsidian':'ivory'} sm" type="button">${t2SelectMode?'✗ Hætta':'☑ Sameina'}</button>`
      : '';
    const led = tier===1?'#b5522a':tier===2?'#c9a54a':'#8f8776';
    const header = `<div class="ky-sec"><i class="boss-led" style="--led:${led};align-self:center"></i><h2>${esc(title)}</h2>`+
      `<span class="ky-sec-n">${n} ${n===1?'liður':'liðir'} · ${adilaFj(live, l3o)} ${adilaFj(live, l3o)===1?'aðili':'aðilar'}</span>`+
      selBtn+
      `<span class="ky-sec-total ky-num">${fmtNum(total)} <span class="boss-kr">kr</span></span></div>`+
      (subtitle?`<div class="ky-sec-sub">${esc(subtitle)}</div>`:'');
    const body = (disp.length||disp3.length)
      ? disp.map(d=>renderDebtor(d, tier)).join('') + disp3.map(d=>renderDebtor(d, 3, true)).join('')
      : emptyBox(state.search?'Ekkert passar við leit':'Engar kröfur');
    return header + body;
  }

  // Áunnið í mánuðinum (26.11.2026): einn haus yfir BÆÐI ósend drög líðandi mánaðar (þrep 2 — hakið/vinnuslár haldast)
  // OG Tímavera-áætlanir mánaðarins (þrep 3). Drögin rendera sem þrep 2 og tímarnir sem þrep 3 svo hvor um sig haldi sínum
  // aðgerðum; samtala/fjöldi leggst saman í hausnum.
  function aunnidSection(l2cur, l3live, subtitle){
    const d2 = searchSort(l2cur), d3 = searchSort(l3live);
    const total = sumKr(l2cur)+sumKr(l3live), n = countN(l2cur)+countN(l3live), adilar = l2cur.length+l3live.length;
    const header = `<div class="ky-sec"><i class="boss-led" style="--led:#8f8776;align-self:center"></i><h2>⚪ Áunnið í mánuðinum</h2>`+
      `<span class="ky-sec-n">${n} ${n===1?'liður':'liðir'} · ${adilar} ${adilar===1?'aðili':'aðilar'}</span>`+
      `<span class="ky-sec-total ky-num">${fmtNum(total)} <span class="boss-kr">kr</span></span></div>`+
      (subtitle?`<div class="ky-sec-sub">${esc(subtitle)}</div>`:'');
    const body = (d2.length||d3.length)
      ? d2.map(d=>renderDebtor(d,2)).join('') + d3.map(d=>renderDebtor(d,3)).join('')
      : emptyBox(state.search?'Ekkert passar við leit':'Ekkert áunnið í mánuðinum enn');
    return header + body;
  }

  // Gulur viðvörunar-borði: bakenda-`warnings` (mistókst lestur) + verðskrá/verkstaða
  // sem náðist ekki (áætlanir faldar). Tómt → enginn borði (happy path óbreyttur).
  function renderMoneyWarn(){
    const box = $view.querySelector('.kyf-warn'); if(!box) return;
    const msgs = [];
    for(const m of ((state.data && state.data.warnings) || [])) if(m) msgs.push(String(m));
    if(state.pgFailed) msgs.push('Verðskrá náðist ekki — sjálfgefnir taxtar hefðu verið notaðir, svo „Áunnið"-áætlanir eru faldar því þær gætu verið rangar.');
    else if(state.wsFailed) msgs.push('Verkstaða-gögn náðust ekki — „Áunnið"-áætlanir gætu verið ófullkomnar.');
    if(state.nlFailed) msgs.push('Staðan á Landspítalanum náðist ekki — hún vantar í „Áunnið" og „Samtals í pípunni". Ýttu á „↻ Sækja" til að reyna aftur.');
    if(!msgs.length){ box.innerHTML = ''; return; }
    box.innerHTML = '<div class="kyf-warnbox">'
      + msgs.map(m=>'<div style="display:flex;gap:8px;align-items:flex-start"><span style="font-size:15px;flex-shrink:0">⚠</span><span>'+esc(m)+'</span></div>').join('')
      + '</div>';
  }

  // ── Sameina drög (tier 2, rautt-depill nr.2) ────────────────────────────
  // Sticky borði (fastur hluti af $view.innerHTML, ekki endur-teiknaður af
  // renderList) sem sýnir fjölda/upphæð valinna gerd-drög og opnar staðfestingar-
  // gluggann. Kallað bæði úr checkbox-change og úr renderList() sjálfu.
  function updateCombineBar(){
    const bar = $view.querySelector('.kyf-t2-bar'); if(!bar) return;
    const show = t2SelectMode && t2Selected.size>0;
    bar.style.display = show ? 'flex' : 'none';
    if(!show) return;
    const lbl = bar.querySelector('.kyf-t2-bar-lbl');
    const total = [...t2Selected.values()].reduce((a,iv)=>a+(Number(iv.amount)||0),0);
    if(lbl) lbl.textContent = t2Selected.size+' drög valin · samtals '+fmtKr(total);
  }

  // ── 📑 PDF-pakki til yfirferðar: stikan, uppflettingin og hakreitirnir (19.12.2026) ─────────────────────────────────────────
  // Leitar í ÖLLUM þrepum (eins og findInv hér að neðan) og skilar röðinni ásamt greiðandanum, svo forsíða PDF-sins geti nefnt hann.
  function pakkiFinna(key){
    // tier1 líka: drög sem bíða pörunar við Payday-kröfu (bidur_porun) búa þar, undir greiðandanum.
    for(const bag of [state.data&&state.data.tier1, state.data&&state.data.tier2, state.tier3])
      for(const d of ((bag||{}).debtors||[])) for(const iv of (d.invoices||[])) if(iv.inv_key===key) return { iv, d };
    return null;
  }
  // Fyrirtækjahakið fylgir röðunum: allt hakað = hakað, sumt = hálft.
  function pakkiSamstilla(root){
    root.querySelectorAll('.kyf-pk-co').forEach(co=>{
      let keys = []; try{ keys = JSON.parse(co.dataset.keys||'[]'); }catch(_){}
      const n = keys.filter(k=>pakkiVal.has(k)).length;
      co.checked = keys.length>0 && n===keys.length; co.indeterminate = n>0 && n<keys.length;
    });
  }
  function pakkiHreinsaNidurstodu(){ if(pakkiNidurst && pakkiNidurst.url){ try{ URL.revokeObjectURL(pakkiNidurst.url); }catch(_){} } pakkiNidurst = null; }
  function updatePakkiBar(){
    const bar = $view.querySelector('.kyf-pk-bar'); if(!bar) return;
    for(const k of [...pakkiVal.keys()]) if(!pakkiFinna(k)) pakkiVal.delete(k);     // krafa sem hvarf úr listanum fer úr valinu
    const n = pakkiVal.size;
    bar.style.display = (n>0 || pakkiNidurst || pakkiBusy) ? 'flex' : 'none';
    const total = [...pakkiVal.keys()].reduce((a,k)=>{ const f=pakkiFinna(k); return a+(f?(Number(f.iv.amount)||0):0); },0);
    bar.querySelector('.kyf-pk-lbl').textContent = n ? (n+(n===1?' krafa valin':' kröfur valdar')+' · samtals '+fmtKr(total)) : '';
    const go = bar.querySelector('.kyf-pk-go');
    go.disabled = pakkiBusy || !n;
    go.textContent = pakkiBusy ? '⏳ Bý til PDF…' : '📑 Sækja PDF-pakka';
    go.title = n>12 ? 'Mest 12 kröfur í einum pakka' : 'Efnislisti og Tímaskýrsla hverrar valinnar kröfu í EITT PDF með forsíðu fyrir staðfestingu yfirmanns';
    const sh = bar.querySelector('.kyf-pk-share');
    sh.style.display = (pakkiNidurst && pakkiNidurst.ok && window.bhKrofuPakki && window.bhKrofuPakki.geturDeilt(pakkiNidurst.blob, pakkiNidurst.filename)) ? '' : 'none';
    const msg = bar.querySelector('.kyf-pk-msg');
    if(!pakkiNidurst){ msg.innerHTML = ''; return; }
    const vantar = (pakkiNidurst.vantar||[]).map(v=>'<div class="kyf-pk-vantar">⚠ <b>'+esc(v.krafa)+'</b>: '+esc(v.hvad)+'</div>').join('');
    msg.innerHTML = pakkiNidurst.ok
      ? '<div>✓ PDF-ið er sótt — '+esc(pakkiNidurst.yfirskrift)+' · <a href="'+esc(pakkiNidurst.url)+'" target="_blank" rel="noopener">Opna</a></div>'
        + (vantar ? '<div class="kyf-pk-vantar-h">Vantar í pakkann (stendur líka á forsíðunni):</div>'+vantar : '')
      : '<div class="kyf-pk-villa">✗ '+esc(pakkiNidurst.villa||'Tókst ekki')+'</div>'+vantar;
  }

  // Staðfestingar-gluggi: sýnir valin drög + samtölu, lætur notanda breyta heiti/
  // mánuði nýja sameinaða draganna. Á „🔗 Sameina": býr til EITT nýtt invoice_drafts
  // (worksite_name,work_month) drög með samtölunni, merkir svo öll upprunalegu
  // drögin status:'skipped' (þau lifa áfram — bara hverfa úr Ósendar-þrepi 2, sjá
  // krofu-yfirlit-bru.js) svo upphæðin tvítelst ekki.
  // ⧉ Samreikningur milli mánaða (Agnar 03.09.2026: „verk síðustu vikuna í mánuði og
  // fyrstu vikuna í þeim næsta"). Sami verkstaður, tveir eða fleiri mánuðir → EINN
  // reikningur á drögum SEINNI mánaðarins; hinir fá status 'merged' og lifa áfram
  // (Aftengja skilar öllu). Bakendinn (/api/invoice-drafts action:'merge') leggur
  // saman og dregur tvítöldu staðfestinguna frá — reiknað server-megin svo tvær
  // vélar geti ekki sent ósamhljóða tölur.
  async function openMergeMonthsModal(invs){
    const ws = invs[0].worksite;
    const months = [...new Set(invs.map(iv=>iv.work_month))].sort();
    const target = months[months.length-1];
    const full = m => REVIEWS[ws+'|'+m] || {};
    const stadfMonths = months.filter(m=>Number(full(m).stadfesting)>0);
    const stadfDup = stadfMonths.length>1
      ? months.reduce((a,m)=>a+(Number(full(m).stadfesting)||0),0) - Math.max(...months.map(m=>Number(full(m).stadfesting)||0))
      : 0;
    const sumTotal = invs.reduce((a,iv)=>a+(Number(iv.amount)||0),0);
    const vskF = (()=>{ const d=full(target); const n=Number(d.net_an_vsk)||0; return n>0 ? (Number(d.vsk_amount)||0)/n : 0.24; })();
    // 16.11.2026: mánuðir sem standa sem „Tími eftir" (engin drög enn) sameinast líka — drögin stofnast úr Tímaveru við „Sameina".
    const vantarDrog = invs.filter(erTimaRod).map(iv=>iv.work_month);
    const rowsHtml = months.map(m=>{
      const d = full(m), iv = invs.find(x=>x.work_month===m) || {};
      const h = ((Number(d.hours_dagvinna)||0)+(Number(d.hours_eftirvinna)||0)) || Number(iv.hours) || 0;
      const ny = vantarDrog.includes(m);
      return `<div class="mm-r"><span>${esc(monthLbl(m))}${ny?' <small style="color:var(--muted);font-weight:400">· Tími eftir, drög stofnast</small>':''}</span><span class="ky-num" style="color:var(--muted)">${h?h.toFixed(2).replace('.',','):'—'} klst</span><span class="ky-num" style="font-weight:700">${ny?'≈ ':''}${fmtKr(iv.amount||d.total_m_vsk)}</span></div>`;
    }).join('');
    const bg = document.createElement('div');
    bg.className = 'mm-bg';
    bg.innerHTML = `<div class="mm">
      <div class="mm-h"><b>⧉ Sameina mánuði í einn reikning</b><span>${esc(ws)}</span></div>
      <div class="mm-b">
        <div class="mm-list">${rowsHtml}</div>
        <div class="mm-f"><label>Tímabil reikningsins</label>
          <div class="mm-well"><input type="date" id="mm-from"><span>→</span><input type="date" id="mm-to"><span class="mm-hint" id="mm-hint">sæki dagsetningar…</span></div>
        </div>
        ${stadfDup>0 ? `<label class="mm-opt on" id="mm-stadf-l"><input type="checkbox" id="mm-stadf" checked><span><b>Staðfesting brunaþéttinga aðeins einu sinni</b><small>Hún stendur á ${stadfMonths.length} mánuðum. Sé hvor sendur í sínu lagi rukkast hún ${stadfMonths.length}×.</small></span><b class="ky-num">−${fmtKr(Math.round(stadfDup*(1+vskF)))}</b></label>` : ''}
        <div class="mm-tot"><span>${vantarDrog.length?'Áætlað samtals með vsk':'Samtals með vsk'}</span><b class="ky-num" id="mm-total">${fmtKr(sumTotal - (stadfDup>0?Math.round(stadfDup*(1+vskF)):0))}</b></div>
        ${vantarDrog.length ? `<div class="mm-note"><b>${vantarDrog.map(m=>esc(monthLbl(m))).join(' og ')}</b> ${vantarDrog.length>1?'eiga':'á'} engin drög enn. Þau stofnast úr Tímaveru við sameininguna á taxta verksins (Verðskrá, annars síðasti sendi reikningur) með smáhlutagjaldi — endanleg upphæð birtist á röðinni á eftir. Akstur og efni bætirðu við í Efnislistanum.</div>` : ''}
        <div class="mm-note">Mánuðirnir sem sameinast fá stöðuna <b>„í samreikningi"</b> — þeim er ekki eytt og hægt er að aftengja þá aftur. Reikningurinn lendir í <b>${esc(monthLbl(target))}</b>, tímaskýrslan nær yfir allt tímabilið.</div>
      </div>
      <div class="mm-a"><button type="button" class="boss-btn ivory" id="mm-cancel">Hætta við</button><button type="button" class="boss-btn gold" id="mm-ok">⧉ Sameina</button></div>
    </div>`;
    document.body.appendChild(bg);
    const $ = s => bg.querySelector(s);
    const close = () => bg.remove();
    bg.addEventListener('mousedown', e=>{ if(e.target===bg) close(); });
    $('#mm-cancel').onclick = close;
    // Sjálfgefið tímabil = fyrsta og síðasta tímafærsla verksins (ekki mánaðamörkin).
    const lastDay = (()=>{ const [y,mo]=target.split('-').map(Number); return new Date(y,mo,0).getDate(); })();
    $('#mm-from').value = months[0]+'-01';
    $('#mm-to').value = target+'-'+String(lastDay).padStart(2,'0');
    fetch(`/api/timabok?worksite=${encodeURIComponent(ws)}&from=${months[0]}-01&to=${target}-${String(lastDay).padStart(2,'0')}`)
      .then(r=>r.json()).then(j=>{
        const ds = (j.rows||[]).map(r=>r.date).filter(Boolean).sort();
        if(ds.length){ $('#mm-from').value = ds[0]; $('#mm-to').value = ds[ds.length-1]; $('#mm-hint').textContent = ds.length+' færslur'; }
        else $('#mm-hint').textContent = 'engar tímafærslur — stilltu sjálf/ur';
      }).catch(()=>{ $('#mm-hint').textContent = 'náði ekki í tíma — stilltu sjálf/ur'; });
    const recalc = () => {
      const once = !$('#mm-stadf') || $('#mm-stadf').checked;
      if($('#mm-stadf-l')) $('#mm-stadf-l').classList.toggle('on', once);
      $('#mm-total').textContent = fmtKr(sumTotal - (once && stadfDup>0 ? Math.round(stadfDup*(1+vskF)) : 0));
    };
    if($('#mm-stadf')) $('#mm-stadf').onchange = recalc;
    $('#mm-ok').onclick = async () => {
      const btn = $('#mm-ok'); btn.disabled = true; btn.textContent = '⏳ Sameinar…';
      let stofnad = null;
      try{
        if(vantarDrog.length){
          btn.textContent = '⏳ Stofna drög…';
          stofnad = await kyStofnaDrog(ws, vantarDrog);
          const komin = new Set([...(stofnad.stofnud||[]), ...(stofnad.til||[])].map(x=>x.m));
          const vantarEnn = (stofnad.sleppt||[]).filter(x=>!komin.has(x.m));
          if(vantarEnn.length) throw new Error('náði ekki að stofna drög fyrir ' + vantarEnn.map(x=>monthLbl(x.m)+' ('+x.astaeda+')').join(', '));
          btn.textContent = '⏳ Sameinar…';
        }
        const r = await fetch('/api/invoice-drafts', { method:'POST', headers:{'content-type':'application/json'},
          body: JSON.stringify({ action:'merge', worksite_name: ws, months,
            period_from: $('#mm-from').value || null, period_to: $('#mm-to').value || null,
            stadf_once: !$('#mm-stadf') || $('#mm-stadf').checked, updated_by: (typeof bhMe==='function' && bhMe()) || 'kröfuyfirlit' }) });
        const j = await r.json().catch(()=>({}));
        if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
        close();
        t2Selected.clear(); t2SelectMode = false;
        // Staðfestingin kemur STRAX — endurhleðslan á eftir getur tekið nokkrar sekúndur.
        kyTilkynna('⧉ <b>'+esc(ws)+'</b> sameinað í einn reikning ('+months.map(m=>esc(monthLbl(m))).join(' + ')+')'
          + ((j.combined && j.combined.total_m_vsk) ? ' — <b>'+fmtKr(j.combined.total_m_vsk)+'</b> m/vsk' : '') + '. Akstur og efni bætirðu við með 📄 Efnisl.' + kyTaxtaAth(stofnad));
        try{ await load(true); }catch(_){}
      }catch(e){
        // Hafi drög verið stofnuð en sameiningin brugðist standa þau sem venjuleg ósend drög — sýna þau strax.
        if(stofnad && (stofnad.stofnud||[]).length){ try{ await load(true); }catch(_){} }
        alert('Sameining mistókst: '+(e.message||e) + ((stofnad && (stofnad.stofnud||[]).length) ? '\n\nDrögin voru samt stofnuð og standa sem Ósent — reyndu Sameina aftur.' : ''));
        btn.disabled = false; btn.textContent = '⧉ Sameina';
      }
    };
  }

  // ── Drög beint úr Tíma eftir-röð (16.11.2026) ─────────────────────────────────────────────────────────────
  // Eitt kall á þjóninn, sem reiknar drögin með sömu reglu og sjálfvirka stofnunin. Skilar { stofnud, til, sleppt, taxti_ur }.
  async function kyStofnaDrog(ws, months){
    const r = await fetch('/api/invoice-drafts', { method:'POST', headers:{'content-type':'application/json'},
      body: JSON.stringify({ action:'stofna_ur_timaveru', worksite_name: ws, months, updated_by: (typeof bhMe==='function' && bhMe()) || 'kröfuyfirlit' }) });
    const j = await r.json().catch(()=>({}));
    if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
    return j;
  }
  const kyTaxtaAth = s => (s && (s.stofnud||[]).length && s.taxti_ur === 'sjalfgefinn')
    ? '<br><span style="opacity:.85">Athugaðu taxtann: verkið er hvorki í Verðskrá né á eldri reikningi, svo sjálfgefinn taxti, ' + fmtKr(s.stofnud[0].taxti) + '/klst, var notaður.</span>' : '';
  // Lítil tilkynning neðst á skjánum — hverfur sjálf, lokast við smell. Stöðvar ekkert (engin alert-gluggi).
  function kyTilkynna(html, villa){
    const gamalt = document.getElementById('ky-tilkynning'); if(gamalt) gamalt.remove();
    const el = document.createElement('div'); el.id = 'ky-tilkynning'; el.setAttribute('role','status');
    el.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:100090;max-width:min(680px,92vw);padding:12px 18px;border-radius:12px;'
      + 'background:#161513;color:#f5efe0;border:1px solid '+(villa?'#b5442f':'#b8892e')+';box-shadow:0 10px 30px rgba(0,0,0,.35);font-size:13.5px;line-height:1.45;cursor:pointer';
    el.innerHTML = html; el.title = 'Smelltu til að loka'; el.onclick = () => el.remove();
    document.body.appendChild(el);
    setTimeout(() => { if(el.isConnected) el.remove(); }, villa ? 15000 : 9000);
  }
  async function kyStofnaDrogSmellur(btn){
    const ws = btn.dataset.ws, m = btn.dataset.m; if(!ws || !m) return;
    const old = btn.textContent; btn.disabled = true; btn.textContent = '⏳ Stofna…';
    try{
      const s = await kyStofnaDrog(ws, [m]);
      const ny = (s.stofnud||[])[0];
      if(!ny && (s.sleppt||[]).length) throw new Error(s.sleppt[0].astaeda);
      btn.textContent = '✓ Stofnað';
      kyTilkynna(ny
        ? '＋ Drög stofnuð: <b>'+esc(ws)+'</b> · '+esc(monthLbl(m))+' — '+String(ny.klst).replace('.',',')+' klst × '+fmtNum(ny.taxti)+' kr'+(ny.stadfesting?' + staðfesting '+fmtNum(ny.stadfesting):'')+' = <b>'+fmtKr(ny.total)+'</b> m/vsk. Akstur og efni bætirðu við með 📄 Efnisl.'+kyTaxtaAth(s)
        : 'Drög voru þegar til fyrir <b>'+esc(ws)+'</b> · '+esc(monthLbl(m))+' — sýnd í Ósent.');
      try{ await load(true); }catch(_){}
    }catch(e){
      btn.disabled = false; btn.textContent = old;
      kyTilkynna('Gat ekki stofnað drög fyrir <b>'+esc(ws)+'</b>: '+esc(String(e.message||e)), true);
    }
  }

  // ── Viðbótartímar samreiknings (16.12.2026, Agnar: „Ef bætist við þá á að vera hægt að sameina það inn líka") ──
  // Forskoðun er GET (skrifar ekkert); „Sameina inn" / „Stofna nýtt drag" POST-ar það sem notandinn sá.
  async function kyVidbotSmellur(btn){
    const ws = btn.dataset.ws, m = btn.dataset.m; if(!ws || !m) return;
    const old = btn.textContent; btn.disabled = true; btn.textContent = '⏳ Reikna…';
    try{
      const r = await fetch('/api/invoice-drafts?vidbot=1&worksite='+encodeURIComponent(ws)+'&work_month='+encodeURIComponent(m), { cache:'no-store' });
      const p = await r.json().catch(()=>({}));
      if(!r.ok || !p.mode) throw new Error(p.error || ('HTTP '+r.status));
      kyVidbotGluggi(p, ws, m);
    }catch(e){ kyTilkynna('Gat ekki reiknað viðbótina fyrir <b>'+esc(ws)+'</b>: '+esc(String(e.message||e)), true); }
    finally{ btn.disabled = false; btn.textContent = old; }
  }
  function kyVidbotGluggi(p, ws, m, athugaAftur){
    const gamall = document.getElementById('ky-vidbot-modal'); if(gamall) gamall.remove();
    const kl = v => (Math.round((Number(v)||0)*100)/100).toLocaleString('is-IS') + ' klst';
    const bg = document.createElement('div'); bg.className = 'mm-bg'; bg.id = 'ky-vidbot-modal';
    const samr = p.samreikningur ? p.samreikningur.manudir.map(x=>monthLbl(x)).join(' + ') : '';
    const rod = (a, b, c, feitt) => `<div class="mm-r"><span>${a}</span><span class="ky-num" style="color:var(--muted)">${b}</span><span class="ky-num" style="font-weight:${feitt?'800':'700'}">${c}</span></div>`;
    let titill, efni, takki = '';
    if(p.mode === 'ekkert'){
      titill = 'Ekkert að sameina';
      efni = `<div class="mm-note" style="margin-top:0">${esc(p.astaeda||'')}</div>`;
    }else{
      const inn = p.mode === 'inn';
      titill = inn ? '⧉ Sameina viðbótina inn í samreikninginn' : '＋ Viðbótin fer í nýtt ósent drag';
      takki = inn ? '⧉ Sameina inn' : (p.drag.nytt ? '＋ Stofna nýtt drag' : '＋ Bæta við ósenda dragið');
      const nyLina = rod(`Nýir tímar í ${esc(monthLbl(m))} <small style="color:var(--muted)">· ${fmtKr(p.taxti)}/klst${p.ev>0?' · þar af '+kl(p.ev)+' yfirvinna':''}${p.smahlutir?' · smáhlutagjald '+fmtKr(p.smahlutir):''}${p.afslattur_pct>0?' · afsláttur '+String(p.afslattur_pct).replace('.', ',')+'%':''}</small>`, kl(p.nyir_klst), '+ '+fmtKr(p.vidbot_m_vsk));
      const skjal = (EFDOCS[ws+'|'+p.samreikningur.work_month]||[]).some(d => d.doc_type !== 'innra' && d.doc_type !== 'payday_reikningur');
      efni = (inn
          ? `<div class="mm-list">${rod('Samreikningur '+esc(samr)+' <small style="color:var(--muted)">· ósendur</small>', '', fmtKr(p.drag.total_adur))}${nyLina}</div>
             <div class="mm-tot"><span>Samreikningurinn verður með vsk</span><b class="ky-num">${fmtKr(p.drag.total_eftir)}</b></div>`
          : `<div class="mm-note" style="margin:0 0 12px">Samreikningurinn <b>${esc(samr)}</b> (${fmtKr(p.samreikningur.total)}) er <b>${esc(p.astaeda||'farinn')}</b> — honum er <b>ekki breytt</b>.</div>
             <div class="mm-list">${p.drag.nytt ? '' : rod('Ósent drag „'+esc(p.drag.worksite_name)+'"', '', fmtKr(p.drag.total_adur))}${nyLina}</div>
             <div class="mm-tot"><span>${p.drag.nytt?'Nýtt ósent drag':'Ósenda dragið verður'} „${esc(p.drag.worksite_name)}" · ${esc(monthLbl(m))}</span><b class="ky-num">${fmtKr(p.drag.total_eftir)}</b></div>`)
        + (p.linan_merkt ? '<div class="mm-note" style="color:var(--red)"><b>Athugaðu:</b> viðbótarlínan er merkt „'+esc(p.linan_merkt)+'". Sé hún þegar rukkuð, ekki vista.</div>' : '')
        + (inn && p.falinn ? '<div class="mm-note">Athugaðu: samreikningurinn er falinn í Kröfu yfirliti.</div>' : '')
        + (inn && p.stadfest ? '<div class="mm-note">Athugaðu: samreikningurinn er merktur ✓ Staðfest — upphæðin breytist.</div>' : '')
        + (inn && skjal ? '<div class="mm-note">Efnislistinn sem er þegar til uppfærist ekki sjálfkrafa — opnaðu 📄 Efnisl. og vistaðu PDF-ið aftur.</div>' : '');
    }
    bg.innerHTML = `<div class="mm"><div class="mm-h"><b>${titill}</b><span>${esc(wsDisp(ws))}</span></div>
      <div class="mm-b">${athugaAftur?'<div class="mm-note" style="margin:0 0 12px;color:var(--red)"><b>'+esc(athugaAftur)+'</b></div>':''}${efni}</div>
      <div class="mm-a"><button type="button" class="boss-btn ivory" id="kv-haetta">${takki?'Hætta við':'Loka'}</button>${takki?'<button type="button" class="boss-btn gold" id="kv-ok">'+takki+'</button>':''}</div></div>`;
    document.body.appendChild(bg);
    bg.addEventListener('mousedown', e=>{ if(e.target===bg) bg.remove(); });
    bg.querySelector('#kv-haetta').onclick = () => bg.remove();
    const ok = bg.querySelector('#kv-ok'); if(!ok) return;
    ok.onclick = async () => {
      ok.disabled = true; ok.textContent = '⏳ Vista…';
      try{
        const r = await fetch('/api/invoice-drafts', { method:'POST', headers:{'content-type':'application/json'},
          body: JSON.stringify({ action:'sameina_vidbot', worksite_name: ws, work_month: m, mode: p.mode, klst: p.nyir_klst,
            updated_by: (typeof bhMe==='function' && bhMe()) || 'kröfuyfirlit' }) });
        const j = await r.json().catch(()=>({}));
        if(r.status === 409 && j.aetlun){ kyVidbotGluggi(j.aetlun, ws, m, j.error); return; }
        if(!r.ok || !j.ok) throw new Error(j.error || ('HTTP '+r.status));
        bg.remove();
        kyTilkynna(j.mode === 'inn'
          ? '⧉ '+kl(j.nyir_klst)+' sameinaðar inn í samreikninginn <b>'+esc(ws)+'</b> — nú <b>'+fmtKr(j.drag.total_eftir)+'</b> m/vsk.'
          : '＋ '+kl(j.nyir_klst)+' komnar í ósent drag <b>'+esc(j.drag.worksite_name)+'</b> — <b>'+fmtKr(j.drag.total_eftir)+'</b> m/vsk. Samreikningurinn er óbreyttur.');
        try{ await load(true); }catch(_){}
      }catch(e){ ok.disabled = false; ok.textContent = takki; kyTilkynna('Vistun mistókst: '+esc(String(e.message||e)), true); }
    };
  }

  // ➕ Stofna nýtt verk (Agnar 04.09.2026: „þar getur maður sett allt inn handvirkt á
  // alveg nýtt verk"). Býr til invoice_drafts-röð frá grunni — verk sem er hvorki í
  // Tímaveru né Ajour. Röðin birtist í Ósendum (þrepi 2) um leið og upphæð er komin á
  // hana; „🧾 Efnislisti" opnar hana svo í ritlinum eins og hvert annað verk.
  function openNyttVerkModal(){
    const pgRows = PG || {};
    const wsNames = Object.keys(pgRows).sort((a,b)=>String(a).localeCompare(String(b),'is'));
    const debtors = [];
    for(const bag of [state.data&&state.data.tier1, state.data&&state.data.tier2])
      for(const d of ((bag&&bag.debtors)||[])) debtors.push(d);
    const ktByCust = new Map();
    for(const d of debtors) if(d.customer && d.kt && !ktByCust.has(d.customer)) ktByCust.set(d.customer, d.kt);
    for(const p of Object.values(pgRows)) if(p && p.customer_name && p.kennitala && !ktByCust.has(p.customer_name)) ktByCust.set(p.customer_name, p.kennitala);
    const custNames = [...new Set(Object.values(pgRows).map(p=>p&&p.customer_name).filter(Boolean)
      .concat(debtors.map(d=>d.customer).filter(Boolean)))].sort((a,b)=>String(a).localeCompare(String(b),'is'));

    const fld = 'width:100%;padding:8px 10px;border:1px solid var(--edge);border-radius:8px;font:inherit;font-size:14px;box-sizing:border-box;background:var(--input-bg,#f6f3ec);color:var(--ink)';
    const lbl = 'display:block;font-size:12px;font-weight:700;color:var(--ink-2);margin:0 0 3px';
    const hint = 'font-weight:400;color:var(--muted-2)';
    const grid2 = 'display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:11px';

    const bg = document.createElement('div');
    bg.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px';
    bg.innerHTML = '<div style="background:var(--card,#fff);border:1px solid var(--line-2);border-radius:14px;padding:20px 22px;width:min(560px,96vw);max-height:90vh;overflow:auto;box-shadow:0 24px 60px -14px rgba(0,0,0,.45)">'
      + '<div style="font-weight:800;font-size:17px;color:var(--ink);margin-bottom:2px">➕ Stofna nýtt verk</div>'
      + '<div style="font-size:12px;color:var(--muted-2);margin-bottom:14px">Handvirkt verk — hvorki úr Tímaveru né Ajour. Allt slegið inn hér; þú getur breytt öllu eftir á í Efnislistanum.</div>'
      + '<div style="' + grid2 + '">'
      +   '<div><label style="' + lbl + '">Verkstaður <span style="' + hint + '">· heiti verksins</span></label>'
      +     '<input id="_nv-ws" list="_nv-ws-list" placeholder="t.d. Skúlagata 26" style="' + fld + '" autocomplete="off">'
      +     '<datalist id="_nv-ws-list">' + wsNames.map(n=>'<option value="' + esc(n) + '"></option>').join('') + '</datalist></div>'
      +   '<div><label style="' + lbl + '">Mánuður</label>'
      +     '<input id="_nv-month" type="month" value="' + esc(CUR_MONTH) + '" style="' + fld + '"></div>'
      + '</div>'
      + '<div style="' + grid2 + '">'
      +   '<div><label style="' + lbl + '">Greiðandi <span style="' + hint + '">· hver borgar</span></label>'
      +     '<input id="_nv-cust" list="_nv-cust-list" placeholder="t.d. Húsfélagið …" style="' + fld + '" autocomplete="off">'
      +     '<datalist id="_nv-cust-list">' + custNames.map(n=>'<option value="' + esc(n) + '"></option>').join('') + '</datalist></div>'
      +   '<div><label style="' + lbl + '">Kennitala</label>'
      +     '<input id="_nv-kt" inputmode="numeric" placeholder="0000000000" style="' + fld + '"></div>'
      + '</div>'
      + '<div style="border-top:1px solid var(--line-2);margin:4px 0 12px"></div>'
      + '<div style="' + grid2 + '">'
      +   '<div><label style="' + lbl + '">Klst dagvinna</label><input id="_nv-dvh" inputmode="decimal" placeholder="0" style="' + fld + '"></div>'
      +   '<div><label style="' + lbl + '">Taxti dagvinnu</label><input id="_nv-dvr" inputmode="numeric" value="' + BhTaxtar.DV + '" style="' + fld + '"></div>'
      + '</div>'
      + '<div style="' + grid2 + '">'
      +   '<div><label style="' + lbl + '">Klst eftirvinna</label><input id="_nv-evh" inputmode="decimal" placeholder="0" style="' + fld + '"></div>'
      +   '<div><label style="' + lbl + '">Taxti eftirvinnu</label><input id="_nv-evr" inputmode="numeric" value="' + BhTaxtar.EV + '" style="' + fld + '"></div>'
      + '</div>'
      + '<div style="' + grid2 + '">'
      +   '<div><label style="' + lbl + '">Efniskostnaður <span style="' + hint + '">· án vsk</span></label><input id="_nv-mat" inputmode="numeric" placeholder="0" style="' + fld + '"></div>'
      +   '<div><label style="' + lbl + '">Fast verð m/vsk <span style="' + hint + '">· yfirríður</span></label><input id="_nv-fix" inputmode="numeric" placeholder="samningsverð" style="' + fld + '"></div>'
      + '</div>'
      + '<label style="' + lbl + '">Athugasemd</label>'
      + '<textarea id="_nv-notes" rows="2" placeholder="Hvað var gert, hvað var samið um…" style="' + fld + ';resize:vertical"></textarea>'
      + '<div id="_nv-sum" style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:13px;padding:10px 12px;border:1px solid var(--line-2);border-radius:10px;background:var(--bg-2)">'
      +   '<span style="font-size:12px;color:var(--muted)">Án vsk <b id="_nv-net" style="color:var(--ink-2)">0 kr</b> · vsk <b id="_nv-vsk" style="color:var(--ink-2)">0 kr</b></span>'
      +   '<span style="font-weight:800;font-size:18px;color:var(--ink)" id="_nv-tot">0 kr</span>'
      + '</div>'
      + '<div id="_nv-warn" style="display:none;margin-top:8px;font-size:12px;color:var(--warn)">Upphæð er 0 — verkið verður til en birtist ekki í Ósendum fyrr en upphæð er komin á það.</div>'
      + '<div id="_nv-err" style="display:none;margin-top:8px;font-size:12.5px;color:var(--red)"></div>'
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px;flex-wrap:wrap">'
      +   '<button id="_nv-x" type="button" style="padding:9px 16px;border:1px solid var(--edge);background:var(--card,#fff);border-radius:9px;cursor:pointer;font:inherit;font-weight:700;color:var(--ink-2)">Hætta við</button>'
      +   '<button id="_nv-save" type="button" style="padding:9px 16px;border:1px solid var(--edge);background:var(--card,#fff);border-radius:9px;cursor:pointer;font:inherit;font-weight:700;color:var(--ink)">💾 Stofna</button>'
      +   '<button id="_nv-open" type="button" style="padding:9px 18px;border:1px solid #1e5c37;background:linear-gradient(180deg,#3f9a61,#2f7a4a);color:#fff;border-radius:9px;cursor:pointer;font:inherit;font-weight:800">🧾 Stofna og opna Efnislista</button>'
      + '</div></div>';
    document.body.appendChild(bg);
    const $ = id => bg.querySelector('#' + id);
    const close = () => bg.remove();
    bg.addEventListener('click', e => { if(e.target === bg) close(); });
    $('_nv-x').onclick = close;

    const num = v => { const n = parseFloat(String(v==null?'':v).replace(/\s/g,'').replace(/\./g,'').replace(',','.')); return isFinite(n) ? n : 0; };
    const vskPct = () => { const p = pgRows[($('_nv-ws').value||'').trim()]; return Number(p && p.vsk_pct) || 24; };
    function tolur(){
      const dvH=num($('_nv-dvh').value), dvR=num($('_nv-dvr').value), evH=num($('_nv-evh').value), evR=num($('_nv-evr').value);
      const mat=num($('_nv-mat').value), fix=num($('_nv-fix').value), v=vskPct();
      const reikn = Math.round(dvH*dvR + evH*evR + mat);
      const total = fix > 0 ? Math.round(fix) : Math.round(reikn*(1+v/100));
      const net = fix > 0 ? Math.round(total/(1+v/100)) : reikn;
      return { dvH, dvR, evH, evR, mat, fix, v, net, total, vsk: total-net };
    }
    function mala(){
      const t = tolur();
      $('_nv-net').textContent = fmtKr(t.net);
      $('_nv-vsk').textContent = fmtKr(t.vsk);
      $('_nv-tot').textContent = fmtKr(t.total);
      $('_nv-warn').style.display = t.total > 0 ? 'none' : '';
    }
    ['_nv-dvh','_nv-dvr','_nv-evh','_nv-evr','_nv-mat','_nv-fix','_nv-ws'].forEach(id=> $(id).addEventListener('input', mala));
    // Þekktur verkstaður úr Verðskránni → greiðandi, kt og taxtar fyllast sjálf.
    // Verk utan Verðskrár: síðasti taxti úr eldri drögum, annars sjálfgefinn — nema taxtinn hafi verið sleginn inn.
    ['_nv-dvr','_nv-evr'].forEach(id => $(id).addEventListener('input', ()=>{ $(id).dataset.handvirkt = '1'; }));
    const fyllaTaxta = ()=>{
      const wsN = ($('_nv-ws').value||'').trim(); if(!wsN) return;
      const t = taxtiFyrir(wsN);
      if(!$('_nv-dvr').dataset.handvirkt) $('_nv-dvr').value = Math.round(t.dv);
      if(!$('_nv-evr').dataset.handvirkt) $('_nv-evr').value = Math.floor(t.ev);
      mala();
    };
    // Verðskrá og tímar hlaðast í bakgrunni: sé glugginn opnaður á undan þeim er taxtinn endurreiknaður þegar þau koma, og
    // Stofna bíður eftir þeim (mest 10 sek.) — annars fengi eldra verk taxta nýrra verka.
    const gognKlar = () => state.t3ok || Object.keys(HOURS).length > 0;
    const bidaGagna = (async ()=>{ for(let i=0; i<40 && !gognKlar() && bg.isConnected; i++) await new Promise(r=>setTimeout(r,250)); if(bg.isConnected) fyllaTaxta(); })();
    $('_nv-ws').addEventListener('change', ()=>{
      const wsN = ($('_nv-ws').value||'').trim();
      fyllaTaxta();
      const p = pgRows[wsN]; if(!p) { mala(); return; }
      if(p.customer_name && !$('_nv-cust').value) $('_nv-cust').value = p.customer_name;
      if(p.kennitala && !$('_nv-kt').value) $('_nv-kt').value = p.kennitala;
      if(Number(p.dagvinna_rate)>0) $('_nv-dvr').value = Math.round(Number(p.dagvinna_rate));
      if(Number(p.eftirvinna_rate)>0) $('_nv-evr').value = Math.round(Number(p.eftirvinna_rate));
      mala();
    });
    $('_nv-cust').addEventListener('change', ()=>{
      const kt = ktByCust.get(($('_nv-cust').value||'').trim());
      if(kt && !$('_nv-kt').value) $('_nv-kt').value = kt;
    });
    mala();
    setTimeout(()=>{ try{ $('_nv-ws').focus(); }catch(_){} }, 30);

    async function stofna(opnaRitil, btn){
      const ws = ($('_nv-ws').value||'').trim();
      const month = ($('_nv-month').value||'').trim();
      const villa = m => { const e=$('_nv-err'); e.textContent=m; e.style.display=''; };
      $('_nv-err').style.display = 'none';
      if(!ws){ villa('Verkstaður má ekki vera tómur.'); $('_nv-ws').focus(); return; }
      if(!/^\d{4}-\d{2}$/.test(month)){ villa('Veldu gildan mánuð.'); return; }
      const fyrri = btn.textContent; btn.disabled = true; btn.textContent = '⏳ Stofnar…';
      await bidaGagna;
      const t = tolur();
      try{
        const r = await fetch('/api/invoice-drafts', { method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({
            worksite_name: ws, work_month: month,
            customer_name: ($('_nv-cust').value||'').trim() || null,
            kennitala: ($('_nv-kt').value||'').replace(/\D/g,'') || null,
            source: 'handvirkt', status: 'draft',
            hours_dagvinna: t.dvH || null, hours_eftirvinna: t.evH || null,
            rate_dagvinna: t.dvR || null, rate_eftirvinna: t.evR || null,
            materials_total: t.mat || null,
            materials_jsonb: t.mat > 0 ? [{ label:'Efniskostnaður (handvirkt)', price: t.mat, qty: 1, total: t.mat }] : null,
            net_an_vsk: t.net, vsk_amount: t.vsk, total_m_vsk: t.total,
            fixed_total: t.fix > 0 ? Math.round(t.fix) : null,
            notes: ($('_nv-notes').value||'').trim() || null,
            updated_by: 'krofu-yfirlit',
          }) });
        const j = await r.json().catch(()=>({}));
        if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
      }catch(e){
        villa('Tókst ekki að stofna: ' + ((e&&e.message)||e));
        btn.disabled = false; btn.textContent = fyrri; return;
      }
      close();
      if(opnaRitil && typeof grOpenWorksite === 'function'){ grOpenWorksite(ws, month); return; }
      load(true);
    }
    $('_nv-save').onclick = e => stofna(false, e.currentTarget);
    $('_nv-open').onclick = e => stofna(true, e.currentTarget);
  }

  function openCombineModal(invs){
    if(!invs || invs.length<2) return;
    // Sami verkstaður, ólíkir mánuðir → samreikningur (nýja leiðin). Ólíkir verkstaðir
    // fara áfram gömlu leiðina: nýtt drög með samanlagðri upphæð.
    {
      const wsSet = new Set(invs.map(iv=>iv.worksite).filter(Boolean));
      const mSet = new Set(invs.map(iv=>iv.work_month).filter(Boolean));
      if(wsSet.size===1 && mSet.size===invs.length && invs.every(iv=>iv.worksite && iv.work_month)) return openMergeMonthsModal(invs);
    }
    const total = invs.reduce((a,iv)=>a+(Number(iv.amount)||0),0);
    const months = [...new Set(invs.map(iv=>iv.work_month).filter(Boolean))].sort();
    const defMonth = months[months.length-1] || CUR_MONTH;
    const wsNames = [...new Set(invs.map(iv=>iv.worksite).filter(Boolean))];
    const names = [...new Set(invs.map(iv=>iv.worksite||iv.customer).filter(Boolean))];
    // If all drafts share one worksite, keep that name (no "Sameinað:" prefix).
    const defName = wsNames.length===1 ? wsNames[0] : 'Sameinað: ' + names.join(' + ');
    const custs = [...new Set(invs.map(iv=>iv.customer).filter(Boolean))];
    const defCust = custs.length===1 ? custs[0] : custs.join(' / ');
    const kts = [...new Set(invs.map(iv=>iv.kt).filter(Boolean))];
    const defKt = kts.length===1 ? kts[0] : '';

    const bg=document.createElement('div');
    bg.style.cssText='position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px';
    const rowsHtml = invs.map(iv=>`<div style="display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid var(--bg-2);font-size:12.5px">
        <span style="color:var(--ink-2)">${esc(iv.worksite||iv.customer||'—')} <span style="color:var(--muted-2)">· ${esc(monthLbl(iv.work_month))}</span></span>
        <span class="ky-num" style="font-weight:700;color:var(--ink)">${fmtKr(iv.amount)}</span>
      </div>`).join('');
    bg.innerHTML=`<div style="background:#fff;border-radius:14px;padding:20px 22px;width:min(460px,96vw);max-height:88vh;overflow:auto;box-shadow:0 24px 60px -14px rgba(0,0,0,.45)">
      <div style="font-weight:800;font-size:16px;color:var(--ink);margin-bottom:2px">🔗 Sameina ${invs.length} drög</div>
      <div style="font-size:12px;color:var(--muted-2);margin-bottom:12px">Býr til eitt nýtt drög með samtals upphæð — upprunalegu drögin eru merkt „sameinað" og hverfa úr Ósendar-listanum.</div>
      <div style="background:var(--blue-bg);border:1px solid var(--bg-2);border-radius:10px;padding:8px 12px;margin-bottom:14px">${rowsHtml}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 2px 10px;border-bottom:1px solid var(--bg-2);margin-bottom:10px">
        <span style="font-weight:700;color:var(--ink-2);font-size:13px">Samtals</span>
        <span class="ky-num" style="font-weight:800;font-size:18px;color:var(--blue-deep)">${fmtKr(total)}</span>
      </div>
      <div style="margin-bottom:14px">
        <label style="display:block;font-size:12px;font-weight:700;color:var(--ink-2);margin:0 0 3px">Yfirrita heildarverð <span style="font-weight:400;color:var(--muted-2)">(valkvætt — ef samningsverð er annað en summan)</span></label>
        <input id="_cmb-fixed" type="number" min="0" placeholder="t.d. 1500000" style="width:100%;padding:8px 10px;border:1px solid var(--edge);border-radius:8px;font:inherit;font-size:14px;box-sizing:border-box">
      </div>
      <label style="display:block;font-size:12px;font-weight:700;color:var(--ink-2);margin:0 0 3px">Heiti nýja draganna</label>
      <input id="_cmb-name" value="${esc(defName)}" style="width:100%;padding:8px 10px;border:1px solid var(--edge);border-radius:8px;font:inherit;font-size:14px;box-sizing:border-box">
      <label style="display:block;font-size:12px;font-weight:700;color:var(--ink-2);margin:12px 0 3px">Mánuður</label>
      <input id="_cmb-month" type="month" value="${esc(defMonth)}" style="width:100%;padding:8px 10px;border:1px solid var(--edge);border-radius:8px;font:inherit;font-size:14px;box-sizing:border-box">
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px">
        <button id="_cmb-cancel" type="button" style="padding:9px 16px;border:1px solid var(--edge);background:#fff;border-radius:9px;cursor:pointer;font:inherit;font-weight:700;color:var(--ink-2)">Hætta</button>
        <button id="_cmb-confirm" type="button" style="padding:9px 18px;border:none;background:linear-gradient(135deg,var(--blue-deep),var(--blue-deep));color:#fff;border-radius:9px;cursor:pointer;font:inherit;font-weight:700">🔗 Sameina</button>
      </div>
    </div>`;
    document.body.appendChild(bg);
    const close=()=>bg.remove();
    bg.addEventListener('mousedown', e=>{ if(e.target===bg) close(); });
    document.getElementById('_cmb-cancel').onclick = close;
    document.getElementById('_cmb-confirm').onclick = async ()=>{
      const name = document.getElementById('_cmb-name').value.trim();
      const month = document.getElementById('_cmb-month').value.trim();
      const fixedRaw = document.getElementById('_cmb-fixed').value.trim();
      const fixedTotal = fixedRaw ? Math.round(Number(fixedRaw)) : 0;
      if(!name || !/^\d{4}-\d{2}$/.test(month)){ alert('Heiti og gildur mánuður (ÁÁÁÁ-MM) þarf að fylla út.'); return; }
      const btn = document.getElementById('_cmb-confirm');
      btn.disabled = true; btn.textContent = '⏳ Sameinar…';
      // Skref 1 — búa til nýja sameinaða drögið. Mistakist þetta hefur EKKERT
      // breyst enn (glugginn helst opinn svo notandi geti reynt aftur).
      try{
        // Sækja fulla draft-hlutinn (með klst, efni o.fl.) úr REVIEWS-kortinu.
        const fullDrafts = invs.map(iv => REVIEWS[(iv.worksite||'')+'|'+(iv.work_month||'')]).filter(Boolean);
        const sumDvH = fullDrafts.reduce((a,d)=>a+(Number(d.hours_dagvinna)||0),0);
        const sumEvH = fullDrafts.reduce((a,d)=>a+(Number(d.hours_eftirvinna)||0),0);
        const sumKm  = fullDrafts.reduce((a,d)=>a+(Number(d.akstur_km)||0),0);
        const sumFr  = fullDrafts.reduce((a,d)=>a+(Number(d.akstur_ferdir)||0),0);
        const sumSma = fullDrafts.reduce((a,d)=>a+(Number(d.smahlutagjald)||0),0);
        const sumStadf = fullDrafts.reduce((a,d)=>a+(Number(d.stadfesting)||0),0);
        const firstRated = fullDrafts.find(d=>Number(d.rate_dagvinna)>0) || {};
        // Sameina efnislista: leggja saman magn per nafni, endurkeyra verð × magn.
        const matMap = new Map();
        for(const d of fullDrafts){
          for(const m of (Array.isArray(d.materials_jsonb)?d.materials_jsonb:[])){
            if(!m.label) continue;
            const ex=matMap.get(m.label);
            if(ex){ ex.qty=(ex.qty||0)+(Number(m.qty)||0); ex.total=Math.round(ex.price*ex.qty); }
            else matMap.set(m.label,{label:m.label,price:Number(m.price)||0,qty:Number(m.qty)||0,total:Number(m.total)||0});
          }
        }
        const mergedMats=[...matMap.values()].filter(m=>m.qty>0||m.total>0);
        const matSum=mergedMats.reduce((a,m)=>a+m.total,0);
        const vsk = 24;
        const usedTotal = fixedTotal || total;
        const net = Math.round(usedTotal/(1+vsk/100));
        const r1 = await fetch('/api/invoice-drafts', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({
          worksite_name: name, work_month: month, customer_name: defCust||undefined, kennitala: defKt||undefined,
          source: 'combined', status: 'draft',
          hours_dagvinna: sumDvH||undefined, hours_eftirvinna: sumEvH||undefined,
          rate_dagvinna: Number(firstRated.rate_dagvinna)||undefined,
          rate_eftirvinna: Number(firstRated.rate_eftirvinna)||undefined,
          akstur_km: sumKm||undefined, akstur_ferdir: sumFr||undefined,
          smahlutagjald: sumSma||undefined, stadfesting: sumStadf||undefined,
          materials_jsonb: mergedMats.length?mergedMats:undefined, materials_total: matSum||undefined,
          total_m_vsk: usedTotal, net_an_vsk: net, vsk_amount: usedTotal-net,
          fixed_total: fixedTotal || null,
          notes: 'Sameinað úr: '+invs.map(iv=>(iv.worksite||iv.customer||'—')+' '+(iv.work_month||'')).join('; '),
        })});
        const j1 = await r1.json().catch(()=>({}));
        if(!r1.ok || j1.error) throw new Error((j1&&j1.error) || ('HTTP '+r1.status));
      }catch(err){
        alert('Sameining mistókst: '+((err&&err.message)||err));
        btn.disabled = false; btn.textContent = '🔗 Sameina';
        return;
      }
      // Skref 2 — merkja upprunalegu drögin „sameinað" (best-effort; nýja drögið
      // er þegar til, svo héðan í frá lokum við glugganum sama hvað gerist).
      // Sleppum sameinuðu dragunum sjálfu (same worksite+month = combined target)
      // svo við yfirskrifum það ekki með 'skipped'.
      const failed = [];
      for(const iv of invs){
        if(!iv.worksite || !iv.work_month) continue;
        if(iv.worksite===name && iv.work_month===month) continue;
        try{
          const rr = await fetch('/api/invoice-drafts', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({
            worksite_name: iv.worksite, work_month: iv.work_month, status: 'skipped',
            notes: 'Sameinað í: '+name+' ('+month+')',
          })});
          if(!rr.ok) failed.push(iv.worksite);
        }catch(_){ failed.push(iv.worksite); }
      }
      close();
      t2Selected.clear(); t2SelectMode = false;
      try{ await load(true); }catch(_){ /* handvirk „↻ Sækja" nær í nýjustu stöðu ef þetta klikkar */ }
      if(failed.length) alert('Nýja sameinaða drögin voru vistuð, en '+failed.length+' upprunaleg drög náðust ekki að merkja „sameinað": '+failed.join(', ')+'. Þau gætu því sýnst tvítalin — reyndu aftur eða merktu þau handvirkt.');
    };
  }
  function renderList(){
    const listEl = $view.querySelector('.kyf-list');
    if(!state.data){ listEl.innerHTML = emptyBox('Hleður kröfum…'); return; }
    renderMoneyWarn();
    // serverHidden endurnýjast í hverri hleðslu úr bakenda-meta (authoritative).
    serverHidden = new Set(state.data.hidden_keys || []);
    // „👁 Sýna falin (N)" hnappur — birtist aðeins ef eitthvað er falið.
    (function(){
      const btn = $view.querySelector('.kyf-hidden-toggle'); if(!btn) return;
      let hc = 0;
      for(const bag of [state.data&&state.data.tier1, state.data&&state.data.tier2, state.tier3])
        for(const d of ((bag&&bag.debtors)||[])) for(const iv of (d.invoices||[]))
          if(invHidden(iv) && !paidSet.has(iv.inv_key)) hc++;
      hc += (((state.data||{}).greitt||{}).rows||[]).filter(invHidden).length;
      if(hc===0 && !state.showHidden){ btn.style.display='none'; return; }
      btn.style.display='';
      const on = state.showHidden;
      btn.textContent = on ? ('🙈 Fela aftur ('+hc+')') : ('👁 Sýna falin ('+hc+')');
      btn.classList.toggle('on', on);
    })();
    const l1 = liveDebtors(((state.data.tier1)||{}).debtors || []);
    const l2 = liveDebtors(((state.data.tier2)||{}).debtors || []);
    const l3 = liveDebtors(((state.tier3)||{}).debtors || []);
    // Áunnið í mánuðinum (Agnar 26.11.2026): „Tími eftir" → „Áunnið í mánuðinum" = vinna LÍÐANDI mánaðar sem er unnin en
    // enn ekki send í bókun / komin í Payday. Ósent = ósend drög FYRIR UTAN líðandi mánuð. Ósend drög þessa mánaðar flytjast
    // því úr Ósent inn í Áunnið (við hlið Tímavera-áætlananna). Drögin eru RENDERUÐ ÁFRAM SEM ÞREP 2 (renderDebtor(_,2)) svo
    // sameina-hakið og vinnuslár haldist — aðeins flokkunin færist. Bakendinn tryggir að verkstaðar-mánuður sé annaðhvort
    // vistuð drög (þrep 2) EÐA Tímavera-áætlun (þrep 3), svo ekkert tvítelst.
    const CURMON = new Date().toISOString().slice(0,7);
    const splitMon = debtors => { const cur=[], prior=[];
      for(const d of (debtors||[])){ const ci=[], pi=[];
        for(const iv of (d.invoices||[])){ if(iv.work_month && String(iv.work_month) >= CURMON) ci.push(iv); else pi.push(iv); }
        if(ci.length) cur.push({...d, invoices:ci, outstanding_kr:ci.reduce((a,i)=>a+(i.amount||0),0)});
        if(pi.length) prior.push({...d, invoices:pi, outstanding_kr:pi.reduce((a,i)=>a+(i.amount||0),0)});
      } return {cur, prior}; };
    const _l2s = splitMon(l2);
    const l2sent = _l2s.prior;   // Ósent = fyrri mánuðir
    const l2aun  = _l2s.cur;     // ósend drög líðandi mánaðar → birtast í Áunnið
    // Sama skipting á þrepi 3 (04.12.2026): liðinn mánuður sem á engin drög enn (Tímavera eða Landspítalinn) er ÓSENDUR.
    const _l3s = splitMon(l3);
    const l3old = _l3s.prior, l3cur = _l3s.cur;
    renderCards(l1, l2sent.concat(l3old), l2aun.concat(l3cur));

    // Líklega-greitt banner (fjöldi/upphæð úr lifandi þrepi 1 svo tölur lækki þegar merkt er greitt).
    const likelyRows = l1.flatMap(d=>(d.invoices||[]).filter(i=>i.likely_paid));
    const lpN = likelyRows.length, lpKr = likelyRows.reduce((a,i)=>a+i.amount,0);
    const banner = $view.querySelector('.kyf-lp-banner');
    if(banner){
      banner.innerHTML = lpN>0
        ? `<div class="kyf-lpbox">
            <span style="font-size:18px">🏦</span>
            <span><b>${lpN} ${lpN===1?'krafa líklega þegar greidd':'kröfur líklega þegar greiddar'} (${fmtKr(lpKr)})</b> — fundust í banka en enn ógreiddar í Payday. Yfirfarðu og merktu greitt.
            <button class="kyf-show-likely boss-btn ivory sm" type="button" style="margin-left:6px">Sýna þessar →</button></span>
          </div>`
        : '';
    }

    // Gömul STAÐBUNDIN fela (25.11.2026): raðir í núverandi gögnum sem voru faldar aðeins í þessum vafra. Þær teljast nú með,
    // eins og á öllum öðrum vélum. Borðinn býður einn smell: fela þær á þjóninum (sama leið og 🙈 Fela, svarið lesið til baka)
    // eða sleppa þeim úr minni vélarinnar. Engin skrif á þjóninn nema við smell.
    const lokalBox = $view.querySelector('.kyf-lokal-banner');
    if(lokalBox){
      const strays = [], seen = new Set();
      for(const bag of [state.data&&state.data.tier1, state.data&&state.data.tier2, state.tier3])
        for(const d of ((bag&&bag.debtors)||[])) for(const iv of (d.invoices||[])){
          const k = iv.inv_key;
          if(!k || seen.has(k) || !hiddenSet.has(k) || iv.hidden || serverHidden.has(k)) continue;
          seen.add(k); strays.push({ key:k, kr:Number(iv.amount)||0, nafn: iv.customer || d.customer || iv.worksite || k });
        }
      if(!strays.length){ lokalBox.innerHTML = ''; }
      else {
        const kr = strays.reduce((a,s)=>a+s.kr,0);
        lokalBox.innerHTML = `<div class="kyf-lpbox">
            <span style="font-size:18px">🖥</span>
            <span><b>${strays.length} ${strays.length===1?'röð var falin':'raðir voru faldar'} aðeins á þessari vél (${fmtKr(kr)})</b> — ${esc(strays.slice(0,4).map(s=>s.nafn).join(', '))}${strays.length>4?' …':''}.
            Þær teljast nú með eins og á öllum vélum.
            <button class="kyf-lokal-fela boss-btn ivory sm" type="button" style="margin-left:6px">🙈 Fela á öllum vélum</button>
            <button class="kyf-lokal-syna boss-btn ivory sm" type="button" style="margin-left:4px">👁 Sýna þær</button>
            <span class="kyf-lokal-stada" style="margin-left:6px"></span></span>
          </div>`;
        const stada = lokalBox.querySelector('.kyf-lokal-stada'), takkar = lokalBox.querySelectorAll('button');
        lokalBox.querySelector('.kyf-lokal-fela').onclick = async () => {
          takkar.forEach(t=>t.disabled=true); stada.textContent = 'Vista…';
          let tokst = 0; const mistokst = [];
          for(const s of strays){
            const sv = await vistaHidden(s.key, true);
            if(sv.ok && sv.hidden === true){ beitaHidden(s.key, true); tokst++; } else mistokst.push(s.nafn);
          }
          if(mistokst.length){ stada.textContent = tokst+' falin · mistókst: '+mistokst.join(', '); takkar.forEach(t=>t.disabled=false); }
          renderList();
        };
        lokalBox.querySelector('.kyf-lokal-syna').onclick = () => {
          strays.forEach(s=>hiddenSet.delete(s.key)); persistHidden(); renderList();
        };
      }
    }

    // Aðeins líklega-greitt raðir (þrep 1).
    const onlyLikely = ds => ds.map(d=>{ const invs=(d.invoices||[]).filter(i=>i.likely_paid);
      return invs.length ? {...d, invoices:invs, outstanding_kr:invs.reduce((a,i)=>a+i.amount,0)} : null; }).filter(Boolean);

    const t3sub = 'Vinna líðandi mánaðar, unnin en enn ekki send í bókun / komin í Payday — Tímavera-tímar × dagvinnutaxti m.vsk + ósend drög mánaðarins'+
      (state.newest ? ' · til '+dayMon(state.newest)+' (hluti)' : '');
    let html = '';
    if(state.tierFilter==='greitt'){
      html += greittSection(true);
    } else if(state.tierFilter==='company'){
      html += renderCompanyView(l1, l2sent, l2aun, l3cur, l3old) + porunSection() + greittSection(false);
    } else if(state.tierFilter==='likely'){
      html += section(1,'🏦','Líklega þegar greitt','Enn ógreiddar í Payday en fundust greiddar í banka (sama kt + upphæð) — smelltu ✓ Greitt til að staðfesta.', onlyLikely(l1));
    } else {
      const show = k => state.tierSel.has(k);
      if(show('t1')) html += section(1,'🔴','Ógreiddar kröfur','Sendir reikningar sem eru enn óborgaðir — Payday SENT + Landsbanki + handvirkir.', l1);
      if(show('t2')) html += section(2,'🟡','Ósendar kröfur','Liðnir mánuðir sem á eftir að senda: drög og unnin vinna án draga (engir gjalddagar enn).', l2sent, l3old);
      if(show('t3')) html += aunnidSection(l2aun, l3cur, t3sub);
      html += porunSection() + greittSection(false);
    }
    listEl.innerHTML = html;
    listEl.querySelectorAll('.ky-fold').forEach(h=>{
      const toggle = ()=>{ const k = h.dataset.fold; if(k==='greitt' && state.tierFilter==='greitt') return; state.opid[k] = !state.opid[k]; renderList(); };
      h.addEventListener('click', toggle);
      h.addEventListener('keydown', e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); toggle(); } });
    });
    listEl.querySelectorAll('.ky-para').forEach(b=>b.addEventListener('click', e=>{ e.stopPropagation(); kyPorun('para', JSON.parse(b.dataset.drog), Number(b.dataset.inv), b); }));
    listEl.querySelectorAll('.ky-aftengja').forEach(b=>b.addEventListener('click', e=>{ e.stopPropagation(); kyPorun('aftengja', [b.dataset.draft], Number(b.dataset.inv), b); }));

    // „Sýna þessar" hnappur í banner → skipta á 🏦 síuna.
    const showLikelyBtn = banner && banner.querySelector('.kyf-show-likely');
    if(showLikelyBtn) showLikelyBtn.addEventListener('click', ()=>{
      state.tierFilter = 'likely';
      syncVfTakka();
      renderList();
    });

    // Collapsible cards: click header toggles its invoice rows + caret.
    listEl.querySelectorAll('.ky-card-head').forEach(h=>{
      h.setAttribute('aria-expanded', String(h.nextElementSibling.style.display !== 'none'));
      const toggle = ()=>{ const rowsEl = h.nextElementSibling; const car = h.querySelector('.ky-caret');
        if(!rowsEl) return; const open = rowsEl.style.display==='none';
        h.setAttribute('aria-expanded', String(open));
        rowsEl.style.display = open?'block':'none'; if(car) car.textContent = open?'▾':'▸'; };
      h.addEventListener('click', e=>{ if(e.target.closest('.ky-greid-btn, .ky-wsm, .ky-name-lk')) return; toggle(); });
      h.addEventListener('keydown', e=>{ if(e.target.closest('.ky-greid-btn, .ky-wsm, .ky-name-lk')) return; if(e.key==='Enter'||e.key===' '){ e.preventDefault(); toggle(); } });
    });
    listEl.querySelectorAll('.ky-greid-btn').forEach(b=>b.addEventListener('click', e=>{ e.stopPropagation(); openGreidandiForm(b); }));
    listEl.querySelectorAll('.ky-wsm[data-wsm]').forEach(b=>b.addEventListener('click', e=>{ e.stopPropagation(); const card = b.closest('.ky-card'), nm = card && card.querySelector('.ky-name'); openVerkstadur(b.dataset.wsm, String(b.dataset.wsl||'').split('~').filter(Boolean), nm ? nm.textContent.trim() : ''); }));
    listEl.querySelectorAll('.ky-name-lk').forEach(a=>a.addEventListener('click', e=>{ e.preventDefault(); e.stopPropagation(); opnaVidskiptavin(a.dataset.vkNafn, a.dataset.vkKt); }));
    listEl.querySelectorAll('.ky-stofna-drog').forEach(b=>b.addEventListener('click', e=>{ e.stopPropagation(); kyStofnaDrogSmellur(b); }));
    listEl.querySelectorAll('.ky-vidbot-sameina').forEach(b=>b.addEventListener('click', e=>{ e.stopPropagation(); kyVidbotSmellur(b); }));
    listEl.querySelectorAll('.kyf-sameina-all').forEach(b=>b.addEventListener('click',(e)=>{
      e.stopPropagation();
      const keys=(b.dataset.keys||'').split('~').filter(Boolean);
      if(!keys.length) return;
      const invs=keys.map(k=>findInv(k)).filter(Boolean);
      if(invs.length<2){ alert('Þarf a.m.k. 2 drög til að sameina.'); return; }
      openCombineModal(invs);
    }));
    // Feature 1 — smellur á röð opnar/lokar sundurliðun (ekki á reit/aðgerð).
    listEl.querySelectorAll('.ky-row').forEach(r=>r.addEventListener('click',(e)=>{
      if(e.target.closest('.ky-act, .ky-note, input, button:not(.ky-more), a')) return;
      const wrap = r.closest('.ky-invrow'); if(!wrap) return;
      const det = wrap.querySelector('.ky-detail'); if(!det) return;
      const open = det.style.display==='none';
      det.style.display = open ? 'block' : 'none';
      wrap.classList.toggle('open', open);
      r.querySelector('.ky-more').setAttribute('aria-expanded', String(open));
      if(open && r.querySelector('.ky-note')) growNote(r.querySelector('.ky-note'));
    }));
    // Feature 2 — minnispunktur vistast á blur/change (í krofur_yfirlit_meta).
    function growNote(inp){
      if(!inp.clientWidth) return;
      inp.style.height='auto';
      inp.style.height=Math.max(inp.scrollHeight + inp.offsetHeight - inp.clientHeight,18)+'px';
    }
    async function kyVistaPunkt(key, val){
      try{ return (await fetch('/api/krofur-yfirlit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'save', inv_key:key, note:val})})).ok; }catch(_){ return false; }
    }
    listEl.querySelectorAll('.ky-note').forEach(inp=>{
      const stop = e=>e.stopPropagation();
      inp.addEventListener('click', stop);
      inp.addEventListener('mousedown', stop);
      // Vex með textanum (textarea) — hæð = scrollHeight; keyrt strax fyrir vistaða punkta.
      const preview = inp.closest('.ky-row').querySelector('.ky-note-preview');
      const grow = ()=>{ preview.textContent = inp.value.trim(); growNote(inp); };
      grow();
      inp.addEventListener('input', grow);
      inp.addEventListener('keydown', e=>{
        e.stopPropagation();
        if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); inp.blur(); }
      });
      const save = async()=>{
        const key = inp.dataset.key; if(!key) return;
        const val = inp.value.trim();
        const ic = inp.parentElement && inp.parentElement.querySelector('.ky-note-ic');
        if(ic) ic.style.opacity = val ? '1' : '.22';
        const ok = await kyVistaPunkt(key, val);
        if(ic){ ic.textContent = kyPunktMerki(!ok); if(!ok) ic.style.opacity = '1'; }
        // Halda punkti í minni svo endur-render (fela/greitt) týni honum ekki fyrir næstu sókn.
        for(const bag of [state.data&&state.data.tier1, state.data&&state.data.tier2, state.tier3]){
          for(const d of ((bag&&bag.debtors)||[])) for(const iv of (d.invoices||[])) if(iv.inv_key===key){ iv.note = val||null; iv.note_ovistad = !ok; }
        }
      };
      inp.addEventListener('change', save);
      inp.addEventListener('blur', save);
    });
    // ── Sameina drög (tier 2) — ☑ Sameina haus-takki + gátmerki á röðum ─────
    listEl.querySelectorAll('.kyf-t2-sel-toggle').forEach(b=>b.addEventListener('click',(e)=>{
      e.stopPropagation();
      t2SelectMode = !t2SelectMode;
      if(!t2SelectMode) t2Selected.clear();
      renderList();
    }));
    listEl.querySelectorAll('.kyf-t2-chk').forEach(chk=>{
      const stop=e=>e.stopPropagation(); chk.addEventListener('click',stop); chk.addEventListener('mousedown',stop);
      chk.addEventListener('change', ()=>{
        const key = chk.dataset.key; if(!key) return;
        if(chk.checked){ const iv=findInv(key); if(iv) t2Selected.set(key, iv); }
        else t2Selected.delete(key);
        updateCombineBar();
      });
    });
    updateCombineBar();
    // ── 📑 PDF-pakki til yfirferðar: hakreitir á röðum og fyrirtækjaspjöldum (19.12.2026) ──
    // Merkimiðinn (label) stöðvar smell og lyklaborð svo röðin opnist ekki og spjaldið lokist ekki þegar hakað er.
    const pkStop = e=>e.stopPropagation();
    listEl.querySelectorAll('.kyf-pk-hak').forEach(l=>{ for(const ev of ['click','mousedown','keydown']) l.addEventListener(ev, pkStop); });
    listEl.querySelectorAll('.kyf-pk-chk').forEach(chk=>chk.addEventListener('change', ()=>{
      const key = chk.dataset.key; if(!key) return;
      if(chk.checked) pakkiVal.set(key, true); else pakkiVal.delete(key);
      pakkiHreinsaNidurstodu();
      pakkiSamstilla(listEl); updatePakkiBar();
    }));
    listEl.querySelectorAll('.kyf-pk-co').forEach(co=>{
      if(co.dataset.hluti) co.indeterminate = true;
      co.addEventListener('change', ()=>{
        let keys = []; try{ keys = JSON.parse(co.dataset.keys||'[]'); }catch(_){}
        for(const k of keys){ if(co.checked) pakkiVal.set(k, true); else pakkiVal.delete(k); }
        listEl.querySelectorAll('.kyf-pk-chk').forEach(c=>{ if(keys.includes(c.dataset.key)) c.checked = co.checked; });
        pakkiHreinsaNidurstodu();
        pakkiSamstilla(listEl); updatePakkiBar();
      });
    });
    updatePakkiBar();
    // 2026-07-08: .ky-act + .ky-bx fara gegnum EINN delegated listener á
    // listEl (festur einu sinni, lifir öll innerHTML-re-render af) — á síma
    // Agnars gerðu takkarnir stundum ekkert, sem bendir til að per-takka
    // wiring-passinn hafi ekki náð að festast (re-render/villa á milli).
    async function handleKyAct(b){
      const key = b.dataset.key, act = b.dataset.act;
      if(!key || b.disabled) return;
      b.disabled = true;
      // 👁 Sýna / 🙈 Fela — ein samhverf leið fyrir báðar áttir.
      if(act==='unhide' || act==='hide'){
        // 09.09.2026 — Agnar, miðja í reikningalotu: „nú get ég ekki unhide gamla verkið."
        // Skrifin komust alla leið (mælt: krofur_yfirlit_meta.hidden = false kl. 21:53:09),
        // en röðin hélst grá og „Sýna" gerði ekkert við hvern smell.
        //
        // ROTIN: renderList() byrjar á  serverHidden = new Set(state.data.hidden_keys)
        // — það er SKYNDIMYNDIN sem var sótt ÁÐUR en við skrifuðum. serverHidden.delete()
        // var því afturkallað í sömu andrá og renderList() keyrði, og invHidden() les
        // heimildirnar með OR — sú sem gleymdist vann alltaf. __KYF_CACHE (5 mín) hélt svo
        // gömlu skyndimyndinni þótt farið væri af flipanum: aðeins HÖRÐ endurhleðsla lagaði það.
        //
        // 10.09.2026: heimildirnar eru nú uppfærðar á EINUM stað (beitaHidden) — og það sem
        // meira er, við teiknum úr ÞVÍ SEM ÞJÓNNINN SVARAR, ekki úr því sem við báðum um.
        // Staðbundið gildi eftir skrif er ágiskun; svarið er staðreynd.
        const falid = (act==='hide');
        const sv = await vistaHidden(key, falid);
        if(!sv.ok){
          // Mistókst vistun má aldrei líta út eins og hún hafi tekist.
          b.disabled = false;
          alert(falid
            ? 'Náði ekki að fela — reyndu aftur.\n\nBreytingin komst EKKI á þjóninn.'
            : 'Náði ekki að afvirkja felunina — reyndu aftur.\n\nRöðin er enn falin á þjóninum.');
          return;
        }
        beitaHidden(key, sv.hidden);   // ← þjónsgildið, ekki óskin
        renderList();
        // Þjónninn geymdi annað en beðið var um (t.d. önnur vél skrifaði á sama augnabliki —
        // fjórar tölvur í sama rými). Röðin sýnir núna rétta stöðu; segjum frá svo enginn
        // haldi að smellurinn hafi virkað.
        if(sv.stadfest && sv.hidden !== falid){
          alert(falid
            ? 'Þjónninn geymdi röðina EKKI falda — hún er enn sýnileg.\n\nHugsanlega afvirkjaði önnur vél feluna á sama tíma. Listinn sýnir stöðuna á þjóninum.'
            : 'Þjónninn geymir röðina enn falda.\n\nHugsanlega faldi önnur vél hana á sama tíma. Listinn sýnir stöðuna á þjóninum.');
        }
        return;
      }
      // Hér stendur aðeins ✓ Greitt eftir (unhide/hide er afgreitt að ofan).
      if(act!=='paid'){ b.disabled = false; return; }
      b.classList.add('on');
      // 09.09.2026: villan var þögguð með catch(_){} — greitt leit út fyrir að hafa
      // vistast þótt kallið félli. Nú er svarið athugað og notandanum sagt frá.
      let okSvar = true;
      try{
        const r = await fetch('/api/krofur-yfirlit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'save', inv_key:key, paid:true})});
        okSvar = r.ok;
      }catch(_){ okSvar = false; }
      if(!okSvar){
        b.disabled = false; b.classList.remove('on');
        alert('Náði ekki að vista — reyndu aftur.\n\nBreytingin komst EKKI á þjóninn.');
        return;
      }
      paidSet.add(key); setTimeout(renderList, 260);
    }

    // ── Ósendar-vinnuflæði (lárétt skref-borð) ──────────────────────────────
    function wfPatchLocal(key, patch){
      // 16.11.2026: líka þrep 3 (state.tier3) — áður uppfærðist merkingin aðeins á þrepi 2, svo takkinn á Tími eftir-röð
      // varð ekki grænn fyrr en við endurhleðslu (og þá aðeins ef þjónninn skilaði henni, sjá meta_t3).
      // 30.12.2026: líka þrep 1, þar búa drög sem eru „Sent í bókun".
      for(const bag of [state.data && state.data.tier1, state.data && state.data.tier2, state.tier3])
        for(const d of ((bag||{}).debtors||[])) for(const iv of (d.invoices||[])) if(iv.inv_key===key) Object.assign(iv, patch);
    }
    // Leitar í ÖLLUM þrepum — „Tími eftir" (þrep 3: tímavera|…, nlsh|…) er reiknað í vafranum og býr í
    // state.tier3. Áður aðeins þrep 2 → 📄 Efnisl./🕒 Tímask. á Landsspítalanum gerðu ekkert (07.10.2026).
    function findInv(key){
      for(const bag of [state.data&&state.data.tier2, state.tier3, state.data&&state.data.tier1])
        for(const d of ((bag||{}).debtors||[])) for(const iv of (d.invoices||[])) if(iv.inv_key===key) return iv;
      return null;
    }
    // 06.09.2026: aðeins reitirnir sem ÞESSI vél breytti fara upp (wf_patch → RPC ky_wf_merge) —
    // Tímar á vél A þurrka þá ekki út Redder sem vél B setti. _wfSync = síðasta þekkta þjóns-útgáfa.
    async function persistWf(key, wf, by){
      const iv = findInv(key); const prev = (iv && iv._wfSync) || {}; const patch = {};
      for(const k of new Set([...Object.keys(wf||{}), ...Object.keys(prev)])){ const a = JSON.stringify(wf ? wf[k] : undefined), b = JSON.stringify(prev[k]); if(a !== b) patch[k] = (wf && wf[k] !== undefined) ? wf[k] : null; }
      if(!Object.keys(patch).length) return;
      try{
        const r = await fetch('/api/krofur-yfirlit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'save', inv_key:key, wf_patch:patch, by})});
        if(r.ok){ const j = await r.json().catch(()=>null); const nu = (j && j.wf_state && typeof j.wf_state === 'object') ? j.wf_state : Object.assign({}, prev, wf); if(iv){ iv._wfSync = JSON.parse(JSON.stringify(nu)); iv.wf = Object.assign({}, iv.wf, nu); } }
      }catch(_){}
    }
    async function refreshEfdocs(){
      try{ const er=await fetch('/api/efnislisti-docs'); const ej=er.ok?await er.json():{rows:[]}; const idx={};
        for(const d of (ej.rows||[])){ const k=(d.worksite_name||'')+'|'+(d.work_month||''); (idx[k]=idx[k]||[]).push(d); } EFDOCS=idx; }catch(_){}
    }
    const parseNum = s => { const v=String(s==null?'':s).replace(/\./g,'').replace(',','.').replace(/[^\d.]/g,''); return v===''?null:Number(v); };
    // ⚙️ Stilla-gluggi: breyta Tímum / Redder / Efnislista-heild / netfangi án þess að
    // hafa innsláttarreiti í sjálfri röðinni (röðin heldur hreinum hnöppum).
    function openWfEditor(iv, key){
      const n = wfNums(iv);
      const numIS = v => (Math.round(Number(v)||0)).toLocaleString('is-IS').replace(/,/g,'.');
      const hoursDisp = (Math.round(n.hours*100)/100).toString().replace('.',',');
      let to=emailTo();
      const bg=document.createElement('div');
      bg.style.cssText='position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px';
      const fld=(id,lbl,val,unit)=>`<label style="display:block;font-size:12px;font-weight:700;color:var(--ink-2);margin:10px 0 3px">${lbl}</label>
        <div style="display:flex;align-items:center;gap:6px"><input id="${id}" value="${esc(val)}" inputmode="decimal" style="flex:1;padding:8px 10px;border:1px solid var(--edge);border-radius:8px;font:inherit;font-size:14px;text-align:right">${unit?`<span style="font-size:12px;color:var(--muted);min-width:34px">${unit}</span>`:''}</div>`;
      bg.innerHTML=`<div style="background:#fff;border-radius:14px;padding:18px 20px;width:min(430px,96vw);box-shadow:0 24px 60px -14px rgba(0,0,0,.45)">
        <div style="font-weight:800;font-size:15px;color:var(--ink);margin-bottom:2px">⚙️ Stilla — ${esc(iv.customer||iv.worksite||'')}</div>
        <div style="font-size:12px;color:var(--muted-2);margin-bottom:6px">${esc(monthLbl(iv.work_month))} · Efnislisti reiknast úr Tímum × taxta + smáhluta + Redder + VSK — má yfirskrifa.</div>
        ${fld('_wf-h','🕒 Tímar',hoursDisp,'klst')}
        ${fld('_wf-r','🧱 Redder efni',numIS(n.redder),'kr')}
        ${fld('_wf-t','📄 Efnislisti heild',numIS(n.total),'kr m.vsk')}
        <div id="_wf-calc" style="font-size:11px;color:var(--muted-2);margin-top:6px"></div>
        <label style="display:block;font-size:12px;font-weight:700;color:var(--ink-2);margin:12px 0 3px">📤 Netfang bókara</label>
        <input id="_wf-to" value="${esc(to)}" style="width:100%;padding:8px 10px;border:1px solid var(--edge);border-radius:8px;font:inherit;font-size:14px">
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
          <button id="_wf-cancel" type="button" style="padding:9px 16px;border:1px solid var(--edge);background:#fff;border-radius:9px;cursor:pointer;font:inherit;font-weight:700;color:var(--ink-2)">Hætta</button>
          <button id="_wf-save" type="button" style="padding:9px 18px;border:none;background:linear-gradient(135deg,var(--blue-deep),var(--blue-deep));color:#fff;border-radius:9px;cursor:pointer;font:inherit;font-weight:700">💾 Vista</button>
        </div>
      </div>`;
      document.body.appendChild(bg);
      const close=()=>bg.remove();
      bg.addEventListener('mousedown',e=>{ if(e.target===bg) close(); });
      document.getElementById('_wf-cancel').onclick=close;
      const $h=document.getElementById('_wf-h'), $r=document.getElementById('_wf-r'), $t=document.getElementById('_wf-t'), $calc=document.getElementById('_wf-calc');
      const recalc=()=>{ const h=parseNum($h.value)||0, r=parseNum($r.value)||0; const dag=h*n.rate, sma=h*137, net=dag+r+sma; const tot=Math.round(net*(1+n.vsk/100));
        $calc.textContent=`= ${numIS(dag)} dagv. + ${numIS(sma)} smáhluta + ${numIS(r)} efni + ${n.vsk}% VSK = ${numIS(tot)} kr`;
        return tot; };
      let autoTot=recalc();
      $h.addEventListener('input',()=>{ autoTot=recalc(); $t.value=numIS(autoTot); });
      $r.addEventListener('input',()=>{ autoTot=recalc(); $t.value=numIS(autoTot); });
      document.getElementById('_wf-save').onclick=async()=>{
        iv.wf=Object.assign({},iv.wf);
        const h=parseNum($h.value), r=parseNum($r.value), t=parseNum($t.value);
        iv.wf.hours = h; iv.wf.redder = r;
        iv.wf.efn_total = (t!=null && Math.abs(t-recalc())>1) ? t : null;   // yfirskrift aðeins ef frábrugðið sjálfvirku
        try{ const em=document.getElementById('_wf-to').value.trim(); if(em) setEmailTo(em); }catch(_){}
        wfPatchLocal(key,{wf:iv.wf}); await persistWf(key, iv.wf); close(); renderList();
      };
    }
    // Litaður snúnings-status á hnapp meðan aðgerð keyrir (í stað „⏳"). Skilar
    // afturkalls-falli sem endurheimtir hnappinn ef aðgerð fellur.
    if(!document.getElementById('_ky-spin-css')){ const st=document.createElement('style'); st.id='_ky-spin-css'; st.textContent='@keyframes ky-spin{to{transform:rotate(360deg)}}'; document.head.appendChild(st); }
    function spinBtn(b){ const prev=b.innerHTML; b.disabled=true; b.style.opacity='.85';
      b.innerHTML='<span style="display:inline-block;width:18px;height:18px;border:2.5px solid rgba(20,24,34,.2);border-top-color:var(--blue-deep);border-radius:50%;animation:ky-spin .7s linear infinite"></span>';
      return ()=>{ b.innerHTML=prev; b.disabled=false; b.style.opacity=''; }; }
    // Reita-innslátt (Tímar / Redder / Efnislisti-heild / netfang) → wf_state.
    listEl.querySelectorAll('.ky-bf').forEach(inp=>{
      const stop=e=>e.stopPropagation(); inp.addEventListener('click',stop); inp.addEventListener('mousedown',stop);
      inp.addEventListener('change', async ()=>{
        const key=inp.dataset.key, f=inp.dataset.f; const iv=findInv(key); if(!iv) return;
        if(f==='to'){ setEmailTo(inp.value.trim()); return; }
        iv.wf = Object.assign({}, iv.wf);
        iv.wf[f] = parseNum(inp.value);
        await persistWf(key, iv.wf);
        renderList();   // uppfæra afleiddar tölur (Efnislisti samstillist við Tímar/Redder)
      });
    });
    // Reita-takkar: 🕒 Tímask. · 📄 Efnisl. · ✓ Staðfesta · ✏️ Breyta · 📤 Senda.
    async function handleKyBx(b){
      const key=b.dataset.key, box=b.dataset.box, act=b.dataset.act;
      if(b.disabled) return;
      let iv=findInv(key);
      if(!iv){ console.warn('[kyf] .ky-bx: inv fannst ekki fyrir', key); return; }
      iv.wf = Object.assign({}, iv.wf);
      // 🕒 Tímask. → Tímaskýrslu-ritill (sami og Gerð Reikninga notar).
      if(act==='opentim'){ if(typeof openTimabok==='function') openTimabok(iv.worksite, iv.work_month); return; }
      // 📄 Efnisl. → opnar Gerð Reikninga fyrir þennan verkstað/mánuð (þú vistar ÞAR).
      if(act==='openefn'){ if(typeof grOpenWorksite==='function') grOpenWorksite(iv.worksite, iv.work_month); return; }
      // 📨 Krafa send — handvirkt merki. Ekkert kall, ekkert póstur: við
      // skiptum um lit strax (engin endurteikning svo skrunstaðan haldist).
      if(act==='sentmark'){
        // 05.09.2026 (Agnar: „not synced between computers“): merkið býr í krofur_yfirlit_meta.done
        // á þjóninum — sama leið og Staðfest/Sent — ekki lengur í state.ui (sem hver tölva yfirskrifaði).
        if(iv.wf.payday && iv.wf.payday.stada==='SENT'){ kyTilkynna('Krafan er send'+(iv.wf.payday.nr?' · R-'+esc(iv.wf.payday.nr):'')+'. Hún parast við röðina þegar Payday er sótt.', false); return; }
        const on = !sentMarked(iv); const by = bhMe();
        // 30.12.2026 (Agnar: „tengja payday inn á brunaholf líka"): drög úr Gerð reikninga fara héðan beint í Payday, sem drög eða
        // send krafa (js/payday-senda.js → /api/payday-senda). „Merkja aðeins" er gamla merkið óbreytt; afmerking spyr einskis.
        if(on && iv.worksite && iv.work_month && String(key).startsWith('draftinv|') && typeof bhPaydayGluggi==='function'){
          const ws=iv.worksite, wm=iv.work_month;
          let skjol = EFDOCS[ws+'|'+wm] || [];
          try{ const fr = await fetch('/api/efnislisti-docs?worksite='+encodeURIComponent(ws)+'&month='+encodeURIComponent(wm), { cache:'no-store' }); const fj = fr.ok ? await fr.json() : null; if(fj && Array.isArray(fj.rows)) skjol = EFDOCS[ws+'|'+wm] = fj.rows; }catch(_){}
          const val = await bhPaydayGluggi({ inv_key:key, upphaed:iv.amount, kt:iv.kt, titill:(iv.customer||ws)+' · '+wsDisp(ws)+' · '+wm, skjol: window.bhBokunSkjol.velja(skjol).skjol, by });
          if(!val) return;
          iv = findInv(key) || iv;   // gögnin geta hafa verið sótt aftur á meðan glugginn var opinn
          if(val.stofnad){
            const s = val.stofnad, at = new Date().toISOString();
            wfPatchLocal(key, { sent:true, sent_at:at, sent_by:by, wf:Object.assign({}, iv.wf, { payday:{ id:s.id, nr:s.nr, stada:s.ham==='krafa'?'SENT':'DRAFT', at, by } }) });
            renderList();
            kyTilkynna(s.var_til ? esc(s.ath) : (s.ham==='krafa' ? '✓ Krafan er send'+(s.nr?' · R-'+esc(s.nr):'')+(s.netfang?' · póstur á '+esc(s.netfang):'')+(s.an_rafraens?' · án rafræns reiknings, móttakandinn tekur ekki við honum':'') : '✓ Drögin eru í Payday. Ekkert fór til viðskiptavinarins.')+(s.ath?' '+esc(s.ath):''), !!s.ath);
            fetch('/api/payday-pull').catch(()=>{}).then(()=>load(true));   // ný krafa parast við drögin strax
            return;
          }
        }
        iv.done = on; iv.done_by = on ? (by||null) : null; iv.done_at = on ? new Date().toISOString() : null;
        if(SENTMARK[key]) delete SENTMARK[key];
        b.classList.toggle('on', on);
        b.title = on ? 'Krafa merkt send — smelltu til að afmerkja (vistast fyrir allar tölvur)' : 'Merkja að krafan sé send — verður grænt og vistast fyrir allar tölvur';
        try{ const r = await fetch('/api/krofur-yfirlit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'save', inv_key:key, done:on, by})}); if(!r.ok) throw new Error('HTTP '+r.status); }
        catch(e){ alert('Tókst ekki að vista merkið: '+(e.message||e)); }
        renderList();   // röðin fer úr Ósent um leið (kemur aftur með „Sýna falin" / afmerkingu)
        return;
      }
      // 👔 Yfirferð — flagga/af-flagga drögin til yfirferðar hjá yfirmanni.
      // Skrifar á invoice_drafts (review_*-dálkana) sem yfirferd.html les.
      if(act==='review'){
        const ws=iv.worksite, wm=iv.work_month;
        const k=(ws||'')+'|'+(wm||''); const rv=REVIEWS[k];
        if(!rv){ alert('Enginn vistaður Efnislisti fyrir '+(ws||'—')+' '+(wm||'')+' — vistaðu fyrst í Gerð Reikninga (📄 Efnisl.).'); return; }
        const turnOn = !rv.review_requested;
        const undo = spinBtn(b);
        try{
          const body = turnOn
            ? { worksite_name: ws, work_month: wm, review_requested: true,
                review_requested_at: new Date().toISOString(), review_requested_by: bhMe()||null,
                review_confirmed_at: null, review_confirmed_by: null }
            : { worksite_name: ws, work_month: wm, review_requested: false,
                review_confirmed_at: null, review_confirmed_by: null };
          const r = await fetch('/api/invoice-drafts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
          if(!r.ok) throw new Error('HTTP '+r.status);
          REVIEWS[k] = await r.json(); cacheStore();
        }catch(e){ alert('Tókst ekki að merkja í yfirferð: '+(e.message||e)); }
        undo(); renderList(); return;
      }
      // ✓ Staðfest / ✏️ Breyta — merking á Ósendar-röðina í Kröfu yfirliti.
      // ✓ Staðfest er ROFI: smellur staðfestir, annar smellur af-staðfestir
      // (gamli ✏️ Breyta takkinn var óþarfi — Agnar 2026-09-03).
      if(act==='confirm' || act==='breyta'){
        if(iv.wf.confirmed){ iv.wf.confirmed=false; wfPatchLocal(key,{wf:iv.wf}); await persistWf(key, iv.wf); }
        else { const by=bhMe(); iv.wf.confirmed=true; iv.wf.confirmed_by=by; iv.wf.confirmed_at=new Date().toISOString(); wfPatchLocal(key,{wf:iv.wf}); await persistWf(key, iv.wf, by); }
        renderList(); return;
      }
      if(act==='send'){
        if(iv.sent && !confirm('Þegar sent í bókun. Senda aftur?')) return;
        const ws=iv.worksite||'', wm=iv.work_month||'', cust=iv.customer||ws;
        // 16.11.2026: „Senda í bókun" fer á BÓKARANN (ky_settings.email_to). Áður yfirskrifaði netfang kúnnans viðtakandann
        // (leif frá „senda á netfang fyrirtækis", 28.08) — Tindasel hefði farið á sigurdur@deluxeiceland.is með innri
        // Efnislista/Tímaskýrslu „til skráningar í Payday", og röðin merkt „Sent í bókun" þótt bókarinn fengi ekkert.
        // Netfang kúnnans er aðeins SÝNT í glugganum; viðtakandanum má breyta þar handvirkt.
        let to=emailTo(), kunnaNetfang='';
        if(cust){ try{ const ci=await fetch('/api/customer-info?name='+encodeURIComponent(cust)).then(r=>r.ok?r.json():null); if(ci&&ci.rows&&ci.rows[0]&&ci.rows[0].contact_email) kunnaNetfang=String(ci.rows[0].contact_email); }catch(_){} }
        // 19.10.2026 (Agnar: Kringlan 2026-10 sagði „Engin vistuð skjöl" þótt PDF-ið væri nývistað): EFDOCS er
        // sótt EINU SINNI við hleðslu síðunnar (og endurheimt úr skyndiminni), svo skjal sem var búið til eftir
        // það sást ekki fyrr en við endurhleðslu. Glugginn sækir nú ferskan lista fyrir þetta verk og mánuð;
        // skyndiminnið er aðeins bakfall ef sóknin bregst.
        let ferskt = null;
        if(ws && wm){ try{ const fr = await fetch('/api/efnislisti-docs?worksite='+encodeURIComponent(ws)+'&month='+encodeURIComponent(wm), { cache:'no-store' }); if(fr.ok){ const fj = await fr.json(); if(fj && Array.isArray(fj.rows)){ ferskt = fj.rows; EFDOCS[ws+'|'+wm] = fj.rows; } } }catch(_){ ferskt = null; } }
        // Gluggi í stað confirm (Agnar 04.09.2026): velja skjölin sem fara með.
        // 16.12.2026: hvað er í listanum og hvað er hakað ræðst í js/bokun-skjol.js (Payday-reikningur er aldrei viðhengi,
        // ein útgáfa Efnislistans hökuð, nákvæm tvítök felld út; 🔒 innri viðhengi fara ALDREI með).
        const val0 = window.bhBokunSkjol.velja(ferskt || ((ws&&wm)?(EFDOCS[ws+'|'+wm]||[]):[]));
        let docs = val0.skjol;
        const sjalfgefid = 'Góðan daginn,\n\nMeðfylgjandi Efnislisti/Tímaskýrsla fyrir '+(cust||ws||'')+(wm?' ('+wm+')':'')+' til skráningar í Payday.'
          // 12.10.2026: kt + tilvísun af spjaldinu (✎ Greiðandi) svo bókarinn setji þau á reikninginn (LSH: 21727)
          + ((iv.kt || iv.tilvisun_reiknings) ? '\n\n' + (iv.kt ? 'Greiðandi: ' + (cust||'') + ', kt. ' + ktFmt(iv.kt) : '') + (iv.kt && iv.tilvisun_reiknings ? '\n' : '') + (iv.tilvisun_reiknings ? 'Tilvísun á reikninginn: ' + iv.tilvisun_reiknings : '') : '');
        const val = await bhSendaBokunDialog({ ws, wm, cust, to, kunni: kunnaNetfang, amount: iv.amount, docs, reikningar: val0.reikningar, msg: sjalfgefid });
        if(!val) return;
        to = val.to;
        docs = val.docs;
        const by=bhMe();
        const restore=spinBtn(b);
        // 16.12.2026: rétt ending á viðhenginu — Excel-skrá fékk áður „.pdf" aftan við og opnaðist ekki hjá bókaranum.
        const attachments = docs.map(d=>{ const fn=window.bhBokunSkjol.vidhengiNafn(d); return d.public_url ? { filename:fn, url:d.public_url } : { filename:fn, driveId:d.drive_file_id }; });
        const docLinks = docs.length ? '<p>Skjöl:</p><ul>'+docs.map(d=>'<li><a href="'+esc(bhDocUrl(d))+'">'+esc(d.title||d.doc_type)+'</a></li>').join('')+'</ul>' : '';
        const subject = 'Efnislisti/Tímaskýrsla — '+(cust||ws||'')+(wm?(' '+wm):'');
        const msgHtml = String(val.msg || sjalfgefid).split(/\n{2,}/).map(p => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join('');
        const html = msgHtml + docLinks + '<p>Kveðja,<br>Brunahólf</p>';
        try{
          // 15.11.2026: gmail-send krefst innskráningar — bhPosturSenda (js/postur-bru.js) sendir beint, eða gegnum
          // Slökkvitæki-appið þegar flipinn er innfelldur þar (kakan fylgir ekki í iframe milli vefja).
          const ps=await bhPosturSenda({ account:'eldklar@eldklar.is', from:'Brunahólf <eldklar@eldklar.is>', to:[to], subject, html, attachments });
          const j=ps.json||{};
          if(!ps.ok) throw new Error((j&&(j.message||j.error))||('HTTP '+ps.status));
          // Pósturinn er FARINN. Vistist merkið ekki má það ekki hljóma eins og sendingin hafi brugðist (þá yrði sent aftur),
          // og ekki þegja: án merkisins sér drög-timar ekki að drögin fóru og sein Tímaveru-færsla gæti breytt upphæðinni.
          for(;;){
            try{
              const mr = await fetch('/api/krofur-yfirlit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'save', inv_key:key, sent:true, by})});
              if(!mr.ok) throw new Error('HTTP '+mr.status);
              wfPatchLocal(key, { sent:true, sent_at:new Date().toISOString(), sent_by:by });
              break;
            }catch(e){
              if(!confirm('Pósturinn fór til bókarans, en merkið „Sent í bókun“ vistaðist EKKI ('+(e.message||e)+').\n\nEkki senda póstinn aftur. Reyna aftur að vista merkið?')) break;
            }
          }
          renderList();
        }catch(err){ alert('Sending mistókst: '+((err&&err.message)||err)+'\n\n(Pósturinn fer um Gmail úr pósthólfinu eldklar@eldklar.is. Athugaðu Sent þar áður en þú sendir aftur.)'); restore(); }
        return;
      }
    }
    // Einn delegated listener — festur EINU SINNI á listEl (innerHTML-re-render
    // eyðir per-takka listener-um en ekki þessum). closest() ræður við smell á
    // icon/label inni í takkanum.
    if(!listEl._kyDelegated){
      listEl._kyDelegated = true;
      listEl.addEventListener('click', async (e)=>{
        const act = e.target.closest && e.target.closest('.ky-act');
        if(act && listEl.contains(act)){ e.stopPropagation(); await handleKyAct(act); return; }
        const bx = e.target.closest && e.target.closest('.ky-bx');
        if(bx && listEl.contains(bx)){ e.stopPropagation(); await handleKyBx(bx); return; }
      });
    }
  }


  // 🏦 „Senda í bókun" glugginn (Agnar 04.09.2026 — eins og í slokkvitaeki): sýnir hvert
  // er sent og lista yfir skjölin sem hanga á verkinu með hakreitum. Efnislisti/Tímaskýrsla
  // og 📎 viðhengi eru sjálfgefið hökuð; 🔒 innri viðhengi komast aldrei í listann.
  function bhSendaBokunDialog(o){
    return new Promise(resolve => {
      const esc2 = s => escapeHtml(String(s == null ? '' : s));
      const kr = n => Math.round(Number(n)||0).toLocaleString('is-IS');
      const teg = d => d.doc_type === 'timabok_pdf' ? ['Tímaskýrsla','var(--blue)']
                     : d.doc_type === 'efnislisti_timabok_pdf' ? ['Efnisl. + Tímask.','var(--green)']
                     : d.doc_type === 'vidhengi' || d.doc_type === 'efnislisti' ? ['Viðhengi','var(--gold-deep)']
                     : ['Efnislisti','var(--green)'];
      const old = document.getElementById('bh-bokun-modal'); if(old) old.remove();
      const w = document.createElement('div');
      w.id = 'bh-bokun-modal';
      w.style.cssText = 'position:fixed;inset:0;z-index:100080;background:rgba(10,10,9,.6);display:flex;align-items:center;justify-content:center;padding:18px';
      const rows = (o.docs||[]).map((d,i) => {
        const t = teg(d);
        const adal = d.is_primary ? '<span title="Aðalskjal mánaðarins" style="color:var(--gold-deep);flex:none">⭐</span>' : '';
        const snid = window.bhBokunSkjol.ending(d);   // 16.12.2026: skrá sem er ekki PDF segir það
        // 16.12.2026: hvers vegna skjal er EKKI hakað stendur undir heitinu (eldri útgáfa, sama skjal, merkt reikningur).
        const ath = d._ath ? '<span style="display:block;font-size:11px;color:var(--warn)">Ekki hakað: '+esc2(d._ath)+'</span>' : '';
        return '<label style="display:flex;align-items:center;gap:10px;padding:9px 11px;border-top:1px solid var(--line);cursor:pointer">'
          + '<input type="checkbox" class="bh-bokun-doc" data-i="'+i+'"'+(d._hakad===false?'':' checked')+' style="width:17px;height:17px;accent-color:#2f7a4a;flex:none">'
          + '<span style="display:inline-block;padding:1px 8px;border-radius:99px;font-size:10.5px;font-weight:700;white-space:nowrap;background:var(--bg-2);color:'+t[1]+'">'+t[0]+(snid==='pdf'?'':' · '+snid.toUpperCase())+'</span>'
          + adal
          + '<span style="flex:1;min-width:0;font-size:12.5px;line-height:1.35;color:var(--ink-2);overflow-wrap:anywhere" title="'+escapeAttr(d.title||'')+'">'+esc2(d.title||d.doc_type)+ath+'</span>'
          + '<a href="'+escapeAttr(bhDocUrl(d))+'" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="font-size:11.5px;color:var(--blue);text-decoration:none;flex:none">👁 opna</a>'
          + '</label>';
      }).join('');
      // 16.12.2026: reikningur sem er þegar til í Payday er aldrei viðhengi — hann er sýndur sem viðvörun, svo sami mánuður
      // verði ekki rukkaður tvisvar og svo það sjáist að reikningurinn ER gerður.
      const reikn = o.reikningar || [];
      const reiknNr = reikn.map(d => (String(d.title||'').match(/R-\d+/) || [String(d.title||'reikningur')])[0]).join(', ');
      const reiknBanner = reikn.length
        ? '<div id="bh-bokun-reikningur" style="margin:12px 18px 0;padding:10px 12px;border:1px solid var(--warn);border-radius:9px;font-size:12.5px;color:var(--ink)">'
          + '<b>⚠ Reikningur er þegar til í Payday: '+esc2(reiknNr)+'</b><br>Hann er vistaður á þennan verkstað og mánuð og fylgir ekki með. Sendu aðeins ef bæta á við reikningi.'
          + reikn.map(d => ' <a href="'+escapeAttr(String(d.drive_file_id||'').startsWith('sb:') ? '/api/skjal?id='+encodeURIComponent(d.drive_file_id) : bhDocUrl(d))+'" target="_blank" rel="noopener" style="color:var(--blue);white-space:nowrap">👁 opna reikninginn</a>').join('')
          + '</div>'
        : '';
      w.innerHTML = '<div style="background:var(--card,#fff);border:1px solid var(--line-2);border-radius:14px;max-width:560px;width:100%;max-height:88vh;overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.4)">'
        + '<div style="padding:16px 18px 12px;border-bottom:1px solid var(--line-2)">'
        +   '<div style="font-family:var(--font-display,inherit);font-size:19px;font-weight:700;color:var(--ink)">🏦 Senda í bókun'
        // SV-13: merki Svar-stöðvar (slokkvitaeki.netlify.app/#svarstod) — textinn sem fer héðan er kortlagður þar (08.10.2026)
        +   '<a href="https://slokkvitaeki.netlify.app/?sv=SV-13#svarstod" target="_blank" rel="noopener" title="Svar-stöð SV-13 — hér sést hvaðan textinn í þessum glugga kemur" style="display:inline-block;margin-left:8px;padding:0 5px;border:1px solid currentColor;border-radius:3px;font:700 9.5px/1.5 \'JetBrains Mono\',ui-monospace,monospace;letter-spacing:.06em;vertical-align:middle;opacity:.7;color:inherit;text-decoration:none">SV-13</a></div>'
        +   '<div style="font-size:13px;color:var(--muted);margin-top:3px">'+esc2(o.cust||o.ws||'')+(o.wm?' · '+esc2(o.wm):'')+(o.amount?' · <b style="color:var(--ink)">'+kr(o.amount)+' kr</b>':'')+'</div>'
        + '</div>'
        + reiknBanner
        + '<div style="padding:12px 18px 0">'
        +   '<label style="display:block;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin-bottom:4px">Sendist á</label>'
        +   '<input id="bh-bokun-to" value="'+escapeAttr(o.to||'')+'" style="width:100%;box-sizing:border-box;height:38px;padding:0 11px;border:1px solid var(--edge);border-radius:7px;background:var(--input-bg,#f6f3ec);font:inherit;font-size:13.5px;color:var(--ink)">'
        +   '<div style="font-size:11.5px;color:var(--muted);margin-top:5px">Innri póstur til bókarans.'+((o.kunni && String(o.kunni).trim().toLowerCase() !== String(o.to||'').trim().toLowerCase()) ? ' Netfang kúnnans ('+esc2(o.kunni)+') er ekki viðtakandi hér.' : '')+'</div>'
        + '</div>'
        + '<div style="padding:12px 18px 0">'
        +   '<label style="display:block;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin-bottom:4px">Skilaboð í póstinum</label>'
        +   '<textarea id="bh-bokun-msg" rows="4" style="width:100%;box-sizing:border-box;padding:9px 11px;border:1px solid var(--edge);border-radius:7px;background:var(--input-bg,#f6f3ec);font:inherit;font-size:13px;line-height:1.45;color:var(--ink);resize:vertical">'+esc2(o.msg||'')+'</textarea>'
        + '</div>'
        + '<div style="padding:14px 18px 0">'
        +   '<div style="display:flex;align-items:center;gap:8px;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)">Skjöl sem fylgja'
        +     (o.docs && o.docs.length ? '<button type="button" id="bh-bokun-all" style="margin-left:auto;border:0;background:transparent;color:var(--blue);font:inherit;font-size:11px;cursor:pointer;letter-spacing:0;text-transform:none">velja allt / ekkert</button>' : '')
        +   '</div>'
        +   (o.docs && o.docs.length
              ? '<div style="border:1px solid var(--line-2);border-radius:9px;margin-top:7px;overflow:hidden">'+rows+'</div>'
              : '<div style="margin-top:7px;padding:12px 14px;border:1px dashed var(--edge);border-radius:9px;font-size:12.5px;color:var(--warn)">Engin vistuð skjöl fyrir '+esc2(o.ws||'—')+' '+esc2(o.wm||'')+'. Búðu til PDF í Efnislistanum eða sendu án viðhengja.</div>')
        +   '<div style="font-size:11.5px;color:var(--muted);margin-top:8px">🔒 Innri viðhengi fara aldrei með — þau sjást hvorki hér né í póstinum.</div>'
        + '</div>'
        + '<div style="display:flex;gap:9px;justify-content:flex-end;padding:16px 18px 18px">'
        +   '<button type="button" id="bh-bokun-x" style="padding:9px 16px;border:1px solid var(--edge);border-radius:8px;background:var(--card);color:var(--ink-2);font:inherit;font-size:13px;cursor:pointer">Hætta við</button>'
        +   '<button type="button" id="bh-bokun-go" style="padding:9px 18px;border:1px solid #1e5c37;border-radius:8px;background:linear-gradient(180deg,#3f9a61,#2f7a4a);color:#fff;font:inherit;font-size:13px;font-weight:700;cursor:pointer">📤 Senda í bókun</button>'
        + '</div></div>';
      document.body.appendChild(w);
      const done = v => { w.remove(); resolve(v); };
      w.addEventListener('click', e => { if(e.target === w) done(null); });
      w.querySelector('#bh-bokun-x').onclick = () => done(null);
      const all = w.querySelector('#bh-bokun-all');
      if(all) all.onclick = () => { const cbs=[...w.querySelectorAll('.bh-bokun-doc')]; const on=cbs.some(c=>!c.checked); cbs.forEach(c=>c.checked=on); };
      w.querySelector('#bh-bokun-go').onclick = () => {
        const to = (w.querySelector('#bh-bokun-to').value||'').trim();
        if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)){ alert('Netfang lítur ekki rétt út.'); return; }
        const valdir = [...w.querySelectorAll('.bh-bokun-doc')].filter(c=>c.checked).map(c=>o.docs[Number(c.dataset.i)]).filter(Boolean);
        if(!valdir.length && (o.docs||[]).length && !confirm('Ekkert skjal valið — senda samt án viðhengja?')) return;
        if(reikn.length && !confirm('Reikningur ('+reiknNr+') er þegar til í Payday fyrir þennan mánuð.\n\nSenda samt í bókun?')) return;
        done({ to, docs: valdir, msg: ((w.querySelector('#bh-bokun-msg')||{}).value||'').trim() });
      };
      setTimeout(()=>{ const g=w.querySelector('#bh-bokun-go'); if(g) g.focus(); }, 30);
    });
  }

  // Stale-while-revalidate skyndiminni (lifir milli síðu-flakks). Þegar notandi
  // flakkar milli síðna og kemur til baka birtist síðasta útgáfa STRAX (engin
  // ~mín bið) og gögnin uppfærast hljóðlega í bakgrunni. TTL 5 mín; eldra en það
  // → sýnum cache samt en revalidate-um. „↻ Sækja" þvingar ferskt (force=true).
  const KYF_TTL = 5*60*1000;
  function cacheStore(){ try{ window.__KYF_CACHE = { data:state.data, tier3:state.tier3, efdocs:EFDOCS, reviews:REVIEWS, pg:PG, hours:HOURS, redder:REDDER, ts:(window.__KYF_VILLA?0:Date.now()) }; }catch(_){} }   // 21.09.2026 (úttekt): hálf hleðsla telst ekki fersk → næsta opnun sækir aftur
  // 21.09.2026 (úttekt): sýnileg viðvörun undir hausnum þegar skjöl/yfirferð náðust ekki (annars lítur allt út eins og skjöl vanti).
  function kyfVillaBordi(){
    let b = $view.querySelector('#kyf-villa'); const head = $view.querySelector('.kyf-head');
    if(!window.__KYF_VILLA){ if(b) b.remove(); return; }
    if(!b && head){ b = document.createElement('div'); b.id = 'kyf-villa'; b.className = 'kyf-warnbox'; b.style.cssText = 'margin:10px 0;font-weight:700'; head.insertAdjacentElement('afterend', b); }
    if(b) b.textContent = '⚠ Náði ekki í skjöl/yfirferð — ekki senda kröfur fyrr en þetta hleðst';
  }
  function metaFromState(){
    kyfVillaBordi();
    const meta = $view.querySelector('#kyf-meta'); if(!meta || !state.data) return;
    kyfBankiFresh();
    const ts = new Date(state.data.generated_at).toLocaleString('is-IS');
    // Eftir fyrstu málun ræður talning spjaldanna (renderCards → state.kyN), svo hausinn og CG-01–03 segi það sama.
    if(state.kyN){ const k = state.kyN; meta.textContent = k.n1+' ógreiddar · '+k.n2+' ósendar · '+k.n3+' áunnið · '+ts; return; }
    const t1n=(state.data.tier1||{}).n||0, t2n=(state.data.tier2||{}).n||0, t3n=(state.tier3||{}).n||0;
    meta.textContent = t1n+' ógreiddar · '+t2n+' ósendar · '+t3n+' tími eftir · '+ts;
  }
  async function fetchAll(){
    // krofu-yfirlit-bru + efnislisti-docs + invoice-drafts eru óháð → samhliða.
    loadKySettings().then(()=>{ try{ if(KYSET.ws_display && Object.keys(KYSET.ws_display).length) renderList(); }catch(_){} });   // stillingar (netfang bókara) af þjóninum, samhliða — ekki beðið
    loadVsi();   // myndir verkstaða — málaðar á staðnum þegar þær koma, ekki beðið
    const [bruR, efR, drR] = await Promise.all([
      fetch('/api/krofu-yfirlit-bru',{cache:'no-store'}).then(r=>r.json()),
      // 21.09.2026 (úttekt): bilun hér varð þegjandi að {rows:[]} — skjöl/yfirferð litu út fyrir að vanta. Nú merkt _villa og viðvörun sýnd (kyfVillaBordi).
      fetch('/api/efnislisti-docs').then(r=>r.ok?r.json():{rows:[],_villa:true}).catch(()=>({rows:[],_villa:true})),
      fetch('/api/invoice-drafts').then(r=>r.ok?r.json():{rows:[],_villa:true}).catch(()=>({rows:[],_villa:true})),
    ]);
    if(bruR && bruR.error) throw new Error(bruR.error);
    window.__KYF_VILLA = !!((efR&&efR._villa)||(drR&&drR._villa));
    state.data = bruR; state.newest = bruR.newest_timavera || null; state.t3ok = false;   // þrep 3 enn ekki endurreiknað → ekkert fer í sameiginlega CG-safnið fyrr en það er klárt
    for(const d of (((bruR||{}).tier2||{}).debtors||[])) for(const iv of (d.invoices||[])) iv._wfSync = JSON.parse(JSON.stringify(iv.wf||{}));   // þjóns-útgáfa wf per röð (wf_patch)
    const idx = {};
    for(const d of (efR.rows||[])){ const k=(d.worksite_name||'')+'|'+(d.work_month||''); (idx[k]=idx[k]||[]).push(d); }
    EFDOCS = idx;
    REVIEWS = {};
    for(const d of (drR.rows||[])) REVIEWS[(d.worksite_name||'')+'|'+(d.work_month||'')] = d;
    // FYRSTA MÁLNING STRAX með þrep 1+2 (+Ósendar-borðið) — ekki bíða eftir þunga
    // þrep-3 útreikningnum (worksites/nlsh/redder). Notandi sér listann miklu fyrr.
    metaFromState(); renderList();
    // Flutningur (05.09.2026): „Krafa send“-merki sem bjuggu í state.ui/localStorage fara á
    // þjóninn (krofur_yfirlit_meta.done) einu sinni og state-merkið er tæmt — svo allar tölvur sjái það sama.
    (async () => {
      const gamalt = Object.keys(SENTMARK || {}); if(!gamalt.length) return;
      const raðir = [].concat(...Object.values(bruR || {}).filter(Array.isArray)).filter(r => r && r.inv_key);
      for(const k of gamalt){
        const r = raðir.find(x => x.inv_key === k);
        if(r && r.done){ continue; }
        try{ const rr = await fetch('/api/krofur-yfirlit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'save', inv_key:k, done:true, by:'flutt úr tæki'})}); if(!rr.ok) return; if(r){ r.done = true; r.done_by = 'flutt úr tæki'; } }
        catch(_){ return; }   // netið úti → reyna næst
      }
      for(const k of gamalt) delete SENTMARK[k];
      if(state.ui && ('ky_sent_mark' in state.ui)){ delete state.ui.ky_sent_mark; save(); }   // → null í patch → eytt á þjóni
      try{ localStorage.removeItem('ky_sent_mark'); }catch(_){}
      renderList();
    })();
    // Þrep 3 (reiknað í vafra) + HOURS/REDDER í bakgrunni → endur-teikna þegar klárt.
    try{ state.tier3 = await computeTier3(); state.t3ok = true; }catch(_){ state.tier3 = groupTier3([]); state.t3ok = false; }
    metaFromState(); renderList();
    cacheStore();
  }
  // Síðustu greiðslur úr Payday (lítill dálkur til hægri, 20.10.2026). Aðeins spjaldið sjálft er uppfært (fimm fastar raðir,
  // sama hæð fyrir og eftir) og ekki oftar en á 20 s fresti nema notandinn ýti á ↻ Sækja. Bilar hljóðlega: spjaldið helst eins.
  let _grTs = 0, _grSeq = 0;
  async function saekjaGreidslur(force){
    const box = $view.querySelector('.kyf-greidslur'); if(!box) return;
    if(!force && Date.now() - _grTs < 20000) return;
    _grTs = Date.now();
    const seq = ++_grSeq;
    try{
      const r = await fetch('/api/krofu-greidslur?n=5', { cache:'no-store' });
      const d = await r.json();
      if(seq !== _grSeq) return;
      if(!r.ok || !Array.isArray(d.rows)) throw new Error(d.error || ('HTTP '+r.status));
      const rows = d.rows.slice(0, 5);
      const html = [0,1,2,3,4].map(i => {
        const x = rows[i];
        if(!x) return '<div class="kg-r"><span class="kg-d">—</span><span class="kg-n">&nbsp;</span><span class="kg-a">—</span></div>';
        const nafn = x.customer_name || '';
        // 05.12.2026: ✓ = greiðslan fannst sem innborgun í bankafærslum Bókhalds (krofu-greidslur parar á kt + upphæð + dag).
        const bk = x.banki;
        const tit = (x.tilvisun ? 'R-'+x.tilvisun+' · ' : '') + nafn + ' · greitt ' + fmtDate(x.greidsla_date) + ' · ' + fmtNum(x.upphaed_total) + ' kr'
          + (bk ? ' · ✓ í banka ' + fmtDate(bk.date) + ' · ' + fmtNum(bk.amount) + ' kr' + (bk.text ? ' · ' + bk.text : '') : ' · ekki fundið í bankafærslum Bókhalds');
        const merki = bk ? '<b style="color:var(--green);margin-right:3px" aria-label="Tengt bankafærslu">✓</b>' : '';
        return '<div class="kg-r" title="'+esc(tit)+'"><span class="kg-d">'+esc(fmtDate(x.greidsla_date))+'</span><span class="kg-n">'+esc(nafn)+'</span><span class="kg-a">'+merki+'<b class="kg-up">▲</b>'+fmtNum(x.upphaed_total)+' kr</span></div>';
      }).join('');
      const sig = html;
      if(box.dataset.sig === sig) return;           // ekkert breyttist → engin DOM-skrif
      box.dataset.sig = sig;
      box.innerHTML = '<div class="kg-h">Síðustu greiðslur · Payday</div>' + html;
    }catch(_){ _grTs = 0; }
  }

  // Heklureitur-staða (25.11.2026, Agnar „notumst bara við verkin sem eru skráð per mánuð fyrir Heklureit"): les-only.
  // ÁUNNIÐ (eftir að senda) = OPIN drög (óútgefnir Efnislistar) — ekki núv.gata-verðmæti − rukkað (sú aðferð var röng:
  // reikningarnir bera líka bönd/kraga/metra/akstur). Allt 'invoiced' er sent og greitt. TELUR EKKI í pípu-tölurnar (CG).
  // Heklureitur — áunnið (26.11.2026): sér les-only panelinn var fjarlægður. Hann duplíkeraði gerd-drögin „Framkvæmdafélagið
  // Laugavegur · Heklu reitur" sem birtast nú (eins og öll önnur vinna) sem venjulegt spjald í Áunnið-þrepinu. Göt/invoiced-sagan
  // er áfram í /api/gata-uppgjor?aunnid=1 og í Efnislistanum sjálfum. Þetta leysti „annað format"-athugasemd Agnars.

  async function load(force){
    saekjaGreidslur(!!force);
    const meta = $view.querySelector('#kyf-meta');
    const cache = (!force && window.__KYF_CACHE) || null;
    if(cache && cache.data){
      // Sýnum síðustu útgáfu STRAX.
      state.data = cache.data; state.tier3 = cache.tier3; EFDOCS = cache.efdocs||{}; REVIEWS = cache.reviews||{}; PG = cache.pg||PG;
      HOURS = cache.hours||{}; REDDER = cache.redder||{};
      state.newest = cache.data.newest_timavera || null;
      metaFromState(); renderList();
      if(Date.now()-cache.ts < KYF_TTL) return;   // nógu ferskt → sleppum netkalli
      // Annars: revalidate hljóðlega (engin spinner, síðan uppfærist þegar klárt).
      try{ await fetchAll(); metaFromState(); renderList(); }catch(_){}
      return;
    }
    if(meta) meta.textContent = 'Þrepaskipt kröfu-yfirlit — Sækir…';
    try{
      await fetchAll();
    }catch(e){
      if(meta) meta.textContent = 'Villa: '+e.message;
      const lst = $view.querySelector('.kyf-list'); if(lst) lst.innerHTML = '<div class="kyf-warnbox">Villa við að sækja kröfur: '+esc(e.message)+'</div>';
      return;
    }
    metaFromState();
    renderList();
  }

  // Wire controls.
  $view.querySelector('.kyf-sort').addEventListener('change', e=>{ state.sort = e.target.value; renderList(); });
  const searchInp = $view.querySelector('.kyf-search');
  searchInp.addEventListener('input', e=>{ state.search = e.target.value; renderList();
    const el = $view.querySelector('.kyf-search'); if(el){ el.focus(); } });
  /* Þrepa-takkarnir eru HÖK (má velja fleiri en eitt), hinir tveir eru hamir.
   * Smellur á þrep sem er þegar hakað tekur það AF — nema það sé það síðasta,
   * því tómur listi segir ekkert og lítur út eins og bilun. */
  function syncVfTakka(){
    $view.querySelectorAll('.kyf-vf').forEach(x=>{
      const k = x.dataset.vf;
      const virkur = (k==='company'||k==='likely'||k==='greitt') ? state.tierFilter===k
                   : k==='all' ? (state.tierFilter==='tiers' && state.tierSel.size===3)
                   : (state.tierFilter==='tiers' && state.tierSel.has(k));
      x.classList.toggle('active', virkur);
    });
  }
  $view.querySelectorAll('.kyf-vf').forEach(b=>b.addEventListener('click',()=>{
    const k = b.dataset.vf;
    if(k==='company' || k==='likely' || k==='greitt'){
      if(state.tierFilter===k) return;
      state.tierFilter = k;
    } else if(k==='all'){
      state.tierFilter = 'tiers';
      state.tierSel = new Set(['t1','t2','t3']);
    } else {
      if(state.tierFilter!=='tiers'){ state.tierFilter='tiers'; state.tierSel=new Set([k]); }
      else if(state.tierSel.has(k)){ if(state.tierSel.size>1) state.tierSel.delete(k); }
      else state.tierSel.add(k);
    }
    syncVfTakka();
    renderList();
  }));
  $view.querySelector('.kyf-refresh').addEventListener('click', ()=>load(true));
  { const nb = $view.querySelector('.kyf-new'); if(nb) nb.addEventListener('click', ()=> openNyttVerkModal()); }
  // Flakk-lyklar í hausnum (Boss): 💰 Fjármála-yfirlit (fílabein) · 🧾 Gerð Reikninga (obsidian).
  [['.kyf-go-fjarmal','fjarmalyfirlit'],['.kyf-go-gerd','gerdreikninga']].forEach(([sel,id])=>{
    const b = $view.querySelector(sel); if(b) b.addEventListener('click', ()=>{ state_ui_go(id); });
  });
  function state_ui_go(id){ try{ window.state.ui.activeTab = id; save({nav:true}); render(); }catch(_){ location.hash = '#'+id; } }
  { const pb = $view.querySelector('.kyf-print'); if(pb) pb.addEventListener('click', ()=>{
    document.body.classList.add('kyf-printing');
    const done = ()=>{ document.body.classList.remove('kyf-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(()=>{ try{ window.print(); }catch(_){ done(); } }, 50);
  }); }
  const hidToggle = $view.querySelector('.kyf-hidden-toggle');
  if(hidToggle) hidToggle.addEventListener('click', ()=>{ state.showHidden = !state.showHidden; renderList(); });
  // Sameina-borði (fastur hluti af $view — lifir renderList()-endurteikningu af).
  const t2CombineBtn = $view.querySelector('.kyf-t2-combine-btn');
  if(t2CombineBtn) t2CombineBtn.addEventListener('click', ()=>{
    if(!t2Selected.size) return;
    openCombineModal([...t2Selected.values()]);
  });
  const t2ClearBtn = $view.querySelector('.kyf-t2-clear-btn');
  if(t2ClearBtn) t2ClearBtn.addEventListener('click', ()=>{ t2Selected.clear(); renderList(); });
  // 📑 PDF-pakki til yfirferðar — stikan (fastur hluti af $view, lifir renderList()-endurteikningu af).
  const pkGo = $view.querySelector('.kyf-pk-go');
  if(pkGo) pkGo.addEventListener('click', async ()=>{
    if(pakkiBusy || !pakkiVal.size) return;
    const PK = window.bhKrofuPakki;
    if(!PK){ pakkiNidurst = { ok:false, villa:'Pakkasmíðin hleðst ekki (js/krofu-pakki.js) — endurhlaðið síðuna.', vantar:[] }; updatePakkiBar(); return; }
    // Röðin í PDF-inu er röðin sem hakað var (Map man innsetningarröð).
    const items = [];
    for(const key of pakkiVal.keys()){
      const f = pakkiFinna(key); if(!f) continue;
      const nr = f.iv.tilvisun ? 'R-'+f.iv.tilvisun : '';
      // Samreikningur á fleiri mánuði → ein lína á mánuð; upphæð og klst aðeins á fyrstu línunni svo samtalan tvítelst ekki.
      pakkiSkjol(f.iv).forEach((p, j)=>{
        items.push({ ws:p.ws, wm:p.wm, kunni:f.d.customer||'', nr, upphaed: j===0 ? f.iv.amount : null, klst: (j===0 && f.iv.work_month) ? wfNums(f.iv).hours : null });
      });
    }
    pakkiHreinsaNidurstodu(); pakkiBusy = true; updatePakkiBar();
    let res; try{ res = await PK.saekja(items); }catch(e){ res = { ok:false, villa:String((e&&e.message)||e), krofur:[] }; }
    pakkiBusy = false;
    if(res.ok){
      PK.nidurhal(res.blob, res.filename);
      pakkiNidurst = Object.assign({ ok:true, filename:res.filename, blob:res.blob, url:URL.createObjectURL(res.blob) }, PK.samantekt(res));
    } else {
      pakkiNidurst = { ok:false, villa:res.villa, vantar:PK.samantekt(res).vantar };
    }
    updatePakkiBar();
  });
  const pkShare = $view.querySelector('.kyf-pk-share');
  if(pkShare) pkShare.addEventListener('click', ()=>{ if(pakkiNidurst && pakkiNidurst.ok && window.bhKrofuPakki) window.bhKrofuPakki.deila(pakkiNidurst.blob, pakkiNidurst.filename); });
  const pkClear = $view.querySelector('.kyf-pk-clear');
  if(pkClear) pkClear.addEventListener('click', ()=>{ showPick(false); pakkiVal.clear(); pakkiHreinsaNidurstodu(); renderList(); updatePakkiBar(); });
  // „👤 Ég" — hver notandinn er (skráð á vinnuflæði-skref). Smellur → breyta.
  const meBtn = $view.querySelector('.kyf-me');
  const KY_TEAM = ['Annþór','Agnar','Hákon']; // 28.12.2026: Andri og Elías eru hættir (Agnar)
  const paintMe = ()=>{ const l=meBtn && meBtn.querySelector('.kyf-me-lbl'); if(l) l.textContent = bhMe() || 'velja nafn'; };
  paintMe();
  if(meBtn) meBtn.addEventListener('click', (ev)=>{
    ev.stopPropagation();
    const old=document.getElementById('_kyf-me-menu'); if(old){ old.remove(); return; }
    const cur=bhMe(); const rect=meBtn.getBoundingClientRect();
    const menu=document.createElement('div'); menu.id='_kyf-me-menu';
    menu.style.cssText=`position:fixed;top:${rect.bottom+4}px;left:${Math.max(8,Math.min(rect.left,window.innerWidth-170))}px;z-index:99999;background:#fff;border:1px solid var(--edge);border-radius:9px;box-shadow:0 10px 28px -8px rgba(20,25,40,.3);padding:5px;min-width:154px`;
    menu.innerHTML = KY_TEAM.map(n=>`<button data-n="${esc(n)}" type="button" style="display:block;width:100%;text-align:left;padding:8px 11px;border:0;background:${n===cur?'var(--blue-bg)':'#fff'};border-radius:6px;font:inherit;font-size:13px;font-weight:${n===cur?'700':'500'};color:var(--ink-2);cursor:pointer">${n===cur?'✓ ':''}${esc(n)}</button>`).join('')
      + `<button data-n="__other" type="button" style="display:block;width:100%;text-align:left;padding:7px 11px;margin-top:3px;border:0;border-top:1px solid var(--bg-2);background:#fff;font:inherit;font-size:12.5px;color:var(--muted);cursor:pointer">✏️ Annað nafn…</button>`;
    document.body.appendChild(menu);
    const close=()=>{ menu.remove(); document.removeEventListener('click',close); };
    setTimeout(()=>document.addEventListener('click',close),0);
    menu.querySelectorAll('button').forEach(bb=>bb.addEventListener('click',(e)=>{
      e.stopPropagation(); let v=bb.dataset.n;
      if(v==='__other'){ v=(prompt('Nafn:', cur)||'').trim(); if(!v){ close(); return; } }
      bhSetMe(v); paintMe(); close();
    }));
  });
  // Sjálfvirk endurnýjun þegar komið er aftur í flipann — svo hinn sér nýjustu
  // stöðu án þess að ýta á „Sækja". Þrengt við 20s svo alt-tab spammi ekki netið.
  if(window.__kyfFocus) window.removeEventListener('focus', window.__kyfFocus);
  let _lastFocusReval = 0;
  window.__kyfFocus = ()=>{ if(!$view.querySelector('.kyf-wrap')) return; const now=+new Date(); if(now-_lastFocusReval < 20000) return; _lastFocusReval=now;
    (async()=>{ try{ await fetchAll(); metaFromState(); renderList(); }catch(_){} })(); };
  window.addEventListener('focus', window.__kyfFocus);
  // 2026-08-05: "🔄 Uppfæra Payday stöðu" var sér-hnappur, úr takti við hina
  // þrjá samstillingar-hnappana (verkefnalisti 9ce102b7) — Payday er núna
  // bara enn eitt <span data-sync-workflow="payday"> í röðinni að ofan (sömu
  // "nýjast · sótt" ferskleikalínu og hin fá, sjá hub-sync-buttons.js). Sá
  // takki keyrir /api/payday-pull sjálfur og útvarpar 'hub-sync-done' þegar
  // lokið — hlustum á það hér til að endurhlaða þrepin (newly-paid invoices
  // detta út úr þrepi 1), nákvæmlega eins og gamli kyf-payday gerði.
  if(window.__kyfPaydaySync) document.removeEventListener('hub-sync-done', window.__kyfPaydaySync);
  window.__kyfPaydaySync = (e)=>{ if(!$view.querySelector('.kyf-wrap')) return; if(e.detail && e.detail.wf==='payday') load(true); };
  document.addEventListener('hub-sync-done', window.__kyfPaydaySync);

  // ⏬ Djúp-samstilling Tímaveru (ósk Agnars 2026-09-02). Venjulegi „Samstilla
  // Tímavera" takkinn (hub-sync-buttons.js) nær 30 daga aftur og sjálfvirka
  // speglunin 2 daga (á 2 tíma fresti) / 60 daga (nóttin). Færslum sem er BREYTT
  // í tímaveru.is lengra aftur náðist því aldrei í — Orkureitur júlí sat í 61,46
  // klst meðan Tímavera sýndi 76,14. Hér velur maður hve langt aftur er speglað
  // (allt að 12 mán.) og svarlínan sýnir glugga · fjölda · eyðingar · öryggisþak.
  (function wireDeepPull(){
    const btn = $view.querySelector('#kyf-deep-btn'); if(!btn) return;
    const sel = $view.querySelector('#kyf-deep-days'), txt = $view.querySelector('#kyf-deep-txt');
    const wrap = btn.closest('.kyf-deep'), dot = wrap.querySelector('.dot');
    btn.onclick = async ()=>{
      const days = parseInt(sel.value,10) || 92;
      const lbl = sel.options[sel.selectedIndex].textContent;
      if(!confirm('Djúp-samstilla Tímaveru '+lbl+' aftur?\n\nSækir allar vinnufærslur tímabilsins beint úr Tímaveru og speglar: breyttar færslur uppfærast, færslur sem er eytt þar hverfa hér. Tekur nokkrar sekúndur — lengri gluggar geta tekið lengri tíma.')) return;
      btn.disabled = true; const old = btn.textContent; btn.textContent = '… Samstilli '+lbl;
      dot.className = 'dot running'; wrap.classList.remove('ok','err'); txt.textContent = 'sæki '+days+' daga úr Tímaveru…';
      try{
        const r = await fetch('/api/timavera-pull?days='+days, {cache:'no-store'});
        const d = await r.json().catch(()=>({}));
        if(!r.ok || d.error) throw new Error(d.error || ('HTTP '+r.status));
        const w = d.reconcile_window;
        const win = w ? (w.start.split('-').reverse().join('/')+' → '+w.end.split('-').reverse().join('/')) : (String(d.from||'').slice(0,10)+' → '+String(d.to||'').slice(0,10));
        txt.textContent = '✓ '+win+' · '+(d.upserted||0)+' færslur'+(d.reconciled?' · '+d.reconciled+' úreltar eytt':'')+(d.reconcile_blocked?' · ⚠ speglun stöðvuð (öryggisþak)':'');
        dot.className = 'dot done'; wrap.classList.add('ok');
        if(d.reconcile_blocked) alert('Speglun stöðvuð (öryggisþak):\n\n'+d.reconcile_blocked);
        try{ document.dispatchEvent(new CustomEvent('hub-sync-done',{ detail:{ wf:'timavera-deep', label:'Tímavera', detail:txt.textContent } })); }catch(_){}
        load(true);
      }catch(e){ dot.className = 'dot error'; wrap.classList.add('err'); txt.textContent = '✗ '+(e.message||e); }
      finally{ btn.disabled = false; btn.textContent = old; }
    };
  })();

  // Síðasta uppfærsla — Tímavera · Ajour · Redder (prefer newest_real).
  (async function loadFreshness(){
    const el = $view.querySelector('#kyf-fresh'); if(!el) return;
    try{
      const r = await fetch('/api/data-sources-status',{cache:'no-store'});
      const d = await r.json();
      const by = {}; for(const s of (d.sources||[])) by[s.key] = s;
      const pick = k => { const s = by[k]; if(!s) return '—'; const v = s.newest_real || s.last_import; return v ? dayMon(v) : '—'; };
      el.textContent = 'Síðasta uppfærsla — Tímavera: '+pick('timavera')+' · Ajour: '+pick('ajour')+' · Redder: '+pick('redder')+' · Payday: '+pick('invoices');
      kyfBankiFresh();
    }catch(_){ el.textContent = ''; }
  })();
  // 05.12.2026: hve langt bankatengingin nær (nýjasta innborgun í Bókhaldi) — ✓ í banka sést ekki á greiðslum eftir þann dag.
  function kyfBankiFresh(){
    const el = $view.querySelector('#kyf-fresh'), bn = ((state.data||{}).banki||{}).nyjast;
    if(!el || !bn) return;
    let s = el.querySelector('.kyf-banki');
    if(!s){ s = document.createElement('span'); s.className = 'kyf-banki'; el.appendChild(s); }
    s.textContent = ' · Banki (Bókhald): '+dayMon(bn);
  }

  renderList(); // loading state
  const losaPlass = bhPlass($view, 'kyf', { '.kyf-head':0, '.kyf-cards': innerWidth > 1200 ? 132 : 0, '.kyf-toolbar': innerWidth > 1200 ? 107 : 0, '.kyf-warn':0, '.kyf-lp-banner':0, '.kyf-lokal-banner':0, '.kyf-list':600 });
  Promise.resolve(load()).finally(losaPlass);
  // takkaröðin brotnar í tvær línur þegar „nýjast · sótt“ textinn kemur — hann er óháður load()
  const losaSyncs = bhPlass($view, 'kyf', { '.kyf-syncs': innerWidth > 1200 ? 84 : 0 });
  Promise.resolve(window.HubSync && HubSync.stada ? HubSync.stada() : null).finally(() => setTimeout(losaSyncs, 700));
}
