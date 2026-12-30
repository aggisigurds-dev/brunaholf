/* hub/ensureNewTabs.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ ensureNewTabs

// Ensure newer tab definitions get auto-added to existing user state
// (called both during load from localStorage AND after sync replaces
// state with an older snapshot from the server).
function ensureNewTabs(s){
  if(!s || !Array.isArray(s.tabs)) return;
  if(!Array.isArray(s.bakendiLinks)) s.bakendiLinks = BAKENDI_LINK_SEED.map(x=>({...x}));
  ['verkkaupar','dagurinn','jarvis','stjornbord','leidsogn','gagnagrunnur','reikningatenglar','gerdreikninga','tilbunirReikningar','vinnubok','vinnustofa','verdskra','efniskostnadur','verdlisti','vorubirgdir','kvittanir','minverkefni','verkefnaskra','gogn','samthaetting','slokkvitaeki','okkarVerkefni','inbox','timavera','tvmaeting','verkstadapostur','verdsamanburdur','verkstadir','skuldunautar','skyrslur','skyrslustod','afkost','krofuyfirlit','drogstod','rekstrarskyrsla','rekstrarreikningur','fjarmalyfirlit','vidskiptavinir','krofur','hreyfingaryfirlit','bokhald','nlsh','ajour','turbopaint','pdftools','spurningar','sjalfvirkni','vefryni','skodanir','brunayfirlit','verkfaeri','eydublod','multitool','skraalisti','driveleit','postleit','bakendi','timaveragogn','timagreining'].forEach(id=>{
    if(!s.tabs.find(t=>t.id===id)){
      const d = DEFAULT_STATE.tabs.find(t=>t.id===id);
      if(d){
        // Tab order: reikningar → gerdreikninga → vinnubok → vinnustofa → verdskra → efniskostnadur
        let target;
        if(id === 'verkkaupar'){
          // Verkkaupar (ytri síða /verkkaupar.html) — fyrsti flipi í hliðarstiku.
          target = 0;
        } else if(id === 'dagurinn'){
          // Dagurinn is the landing page — pin it to the very front.
          target = 0;
        } else if(id === 'drogstod'){
          // Drög-stöð (innhólf reikningspunkta) situr beint á eftir Kröfu yfirliti.
          const idx = s.tabs.findIndex(t=>t.id==='krofuyfirlit');
          target = idx >= 0 ? idx + 1 : -1;
        } else if(id === 'jarvis'){
          // J.A.R.V.I.S. situr beint undir Dagurinn — yfirlitsborðið yfir allt.
          const idx = s.tabs.findIndex(t=>t.id==='dagurinn');
          target = idx >= 0 ? idx + 1 : 0;
        } else if(id === 'stjornbord'){
          // Stjórnborð sits right under Yfirlit (top of the sidebar).
          const idx = s.tabs.findIndex(t=>t.id==='yfirlit');
          target = idx >= 0 ? idx + 1 : 0;
        } else if(id === 'gagnagrunnur'){
          // Gagnagrunnur (Excel ↔ kerfi stemming) situr beint á eftir Leiðsögn.
          const idx = s.tabs.findIndex(t=>t.id==='leidsogn');
          const idx2 = s.tabs.findIndex(t=>t.id==='stjornbord');
          const idx3 = s.tabs.findIndex(t=>t.id==='yfirlit');
          target = idx >= 0 ? idx + 1 : (idx2 >= 0 ? idx2 + 1 : (idx3 >= 0 ? idx3 + 1 : -1));
        } else if(id === 'sjalfvirkni'){
          // Sjálfvirkni sits in the control-panel area, just above Bakendi
          // (else above Stillingar).
          const idx = s.tabs.findIndex(t=>t.id==='bakendi');
          const idx2 = s.tabs.findIndex(t=>t.id==='stillingar');
          target = idx >= 0 ? idx : (idx2 >= 0 ? idx2 : -1);
        } else if(id === 'postleit'){
          // Póstleit situr beint undir Drive-leit.
          const dIdx = s.tabs.findIndex(t=>t.id==='driveleit');
          target = dIdx >= 0 ? dIdx + 1 : -1;
        } else if(id === 'driveleit'){
          // Drive-leit situr beint undir Skráalista.
          const sIdx = s.tabs.findIndex(t=>t.id==='skraalisti');
          target = sIdx >= 0 ? sIdx + 1 : -1;
        } else if(id === 'ajour'){
          // Ajour situr beint undir Landsspítalanum.
          const nIdx = s.tabs.findIndex(t=>t.id==='nlsh');
          target = nIdx >= 0 ? nIdx + 1 : -1;
        } else if(id === 'tvmaeting'){
          // Mæting · verkstaðir situr beint undir Tímaveru.
          const tvIdx = s.tabs.findIndex(t=>t.id==='timavera');
          target = tvIdx >= 0 ? tvIdx + 1 : -1;
        } else if(id === 'vefryni'){
          // Vefrýni sits just above Bakendi (else above Stillingar).
          const idx = s.tabs.findIndex(t=>t.id==='bakendi');
          const idx2 = s.tabs.findIndex(t=>t.id==='stillingar');
          target = idx >= 0 ? idx : (idx2 >= 0 ? idx2 : -1);
        } else if(id === 'skodanir'){
          // Skoðanir sits just above Bakendi (else above Stillingar).
          const idx = s.tabs.findIndex(t=>t.id==='bakendi');
          const idx2 = s.tabs.findIndex(t=>t.id==='stillingar');
          target = idx >= 0 ? idx : (idx2 >= 0 ? idx2 : -1);
        } else if(id === 'brunayfirlit'){
          // Brunakerfi yfirlit situr rétt á eftir Skoðunum (sama skoðunar-flokkur).
          const idx = s.tabs.findIndex(t=>t.id==='skodanir');
          const bIdx = s.tabs.findIndex(t=>t.id==='bakendi');
          const sIdx = s.tabs.findIndex(t=>t.id==='stillingar');
          target = idx >= 0 ? idx + 1 : (bIdx >= 0 ? bIdx : (sIdx >= 0 ? sIdx : -1));
        } else if(id === 'verkstadapostur'){
          // Frá verkstað (Brunaþéttingar-appið) situr beint á eftir Mæting · verkstaðir.
          const idx = s.tabs.findIndex(t=>t.id==='tvmaeting');
          const idx2 = s.tabs.findIndex(t=>t.id==='timavera');
          target = idx >= 0 ? idx + 1 : (idx2 >= 0 ? idx2 + 1 : -1);
        } else if(id === 'turbopaint'){
          // TurboPaint (teikningar, iframe á kjarni.vercel.app) situr með daglegum tólum.
          const idx = s.tabs.findIndex(t=>t.id==='jarvis');
          const dIdx = s.tabs.findIndex(t=>t.id==='dagurinn');
          target = idx >= 0 ? idx + 1 : (dIdx >= 0 ? dIdx + 1 : -1);
        } else if(id === 'verkfaeri'){
          // Verkfæri (ytri tengill á verkfaeri.netlify.app) situr fyrir ofan Bakendi.
          const idx = s.tabs.findIndex(t=>t.id==='bakendi');
          const idx2 = s.tabs.findIndex(t=>t.id==='stillingar');
          target = idx >= 0 ? idx : (idx2 >= 0 ? idx2 : -1);
        } else if(id === 'eydublod'){
          // Eyðublöð sitja fyrir ofan Bakendi (eins og Skjala-multitool).
          const idx = s.tabs.findIndex(t=>t.id==='bakendi');
          const idx2 = s.tabs.findIndex(t=>t.id==='stillingar');
          target = idx >= 0 ? idx : (idx2 >= 0 ? idx2 : -1);
        } else if(id === 'multitool'){
          // Skjala-multitool situr fyrir ofan Bakendi.
          const idx = s.tabs.findIndex(t=>t.id==='bakendi');
          const idx2 = s.tabs.findIndex(t=>t.id==='stillingar');
          target = idx >= 0 ? idx : (idx2 >= 0 ? idx2 : -1);
        } else if(id === 'skraalisti'){
          // Skráalisti situr rétt á eftir Skjala-multitool (systurtól — sama mappa,
          // önnur spurning: „hvað er þarna og hvað vantar" í stað „flokkaðu þetta").
          const idx = s.tabs.findIndex(t=>t.id==='multitool');
          const bIdx = s.tabs.findIndex(t=>t.id==='bakendi');
          const sIdx = s.tabs.findIndex(t=>t.id==='stillingar');
          target = idx >= 0 ? idx + 1 : (bIdx >= 0 ? bIdx : (sIdx >= 0 ? sIdx : -1));
        } else if(id === 'verdlisti'){
          // Verðlisti (Redder-innkaup vs söluverð okkar, 16.10.2026) situr beint á eftir Efniskostnaði.
          const idx = s.tabs.findIndex(t=>t.id==='efniskostnadur');
          const bIdx = s.tabs.findIndex(t=>t.id==='bakendi');
          target = idx >= 0 ? idx + 1 : (bIdx >= 0 ? bIdx : -1);
        } else if(id === 'vorubirgdir'){
          // Vörubirgðir situr rétt á eftir Efniskostnaði (annars fyrir ofan Bakendi).
          const idx = s.tabs.findIndex(t=>t.id==='efniskostnadur');
          const bIdx = s.tabs.findIndex(t=>t.id==='bakendi');
          target = idx >= 0 ? idx + 1 : (bIdx >= 0 ? bIdx : -1);
        } else if(id === 'bakendi'){
          // Bakendi sits at the bottom, just above Stillingar.
          const idx = s.tabs.findIndex(t=>t.id==='stillingar');
          target = idx >= 0 ? idx : -1;
        } else if(id === 'gerdreikninga'){
          const idx = s.tabs.findIndex(t=>t.id==='reikningar');
          target = idx >= 0 ? idx + 1 : -1;
        } else if(id === 'tilbunirReikningar'){
          const idx = s.tabs.findIndex(t=>t.id==='gerdreikninga');
          target = idx >= 0 ? idx + 1 : -1;
        } else if(id === 'vinnubok'){
          const idx = s.tabs.findIndex(t=>t.id==='reikningar');
          target = idx >= 0 ? idx + 1 : -1;
        } else if(id === 'vinnustofa'){
          const idx = s.tabs.findIndex(t=>t.id==='vinnubok');
          const idx2 = s.tabs.findIndex(t=>t.id==='reikningar');
          target = idx >= 0 ? idx + 1 : (idx2 >= 0 ? idx2 + 1 : -1);
        } else if(id === 'verdskra'){
          const idx = s.tabs.findIndex(t=>t.id==='vinnustofa');
          const idx2 = s.tabs.findIndex(t=>t.id==='reikningar');
          target = idx >= 0 ? idx + 1 : (idx2 >= 0 ? idx2 + 1 : -1);
        } else if(id === 'efniskostnadur'){
          const idx = s.tabs.findIndex(t=>t.id==='verdskra');
          const idx2 = s.tabs.findIndex(t=>t.id==='vinnustofa');
          const idx3 = s.tabs.findIndex(t=>t.id==='reikningar');
          target = idx >= 0 ? idx + 1 : (idx2 >= 0 ? idx2 + 1 : (idx3 >= 0 ? idx3 + 1 : -1));
        } else if(id === 'reikningatenglar'){
          const idx = s.tabs.findIndex(t=>t.id==='tenglar');
          target = idx >= 0 ? idx + 1 : -1;
        } else if(id === 'pdftools'){
          // PDF verkfæri situr beint á eftir Reikningatenglum, fyrir ofan Reikningagerð.
          const idx = s.tabs.findIndex(t=>t.id==='reikningatenglar');
          const idx2 = s.tabs.findIndex(t=>t.id==='reikningar');
          target = idx >= 0 ? idx + 1 : (idx2 >= 0 ? idx2 : -1);
        } else if(id === 'skuldunautar'){
          // Skuldunautar right after Verkstaðir.
          const idx = s.tabs.findIndex(t=>t.id==='verkstadir');
          target = idx >= 0 ? idx + 1 : -1;
        } else if(id === 'skyrslur'){
          // Skýrslur (CG-útreikningaskýrslur) situr beint fyrir ofan Kröfu yfirlit.
          const idx = s.tabs.findIndex(t=>t.id==='krofuyfirlit');
          const idx2 = s.tabs.findIndex(t=>t.id==='skuldunautar');
          target = idx >= 0 ? idx : (idx2 >= 0 ? idx2 + 1 : -1);
        } else if(id === 'afkost'){
          // Afköst (afkastadashboard) situr beint á eftir Skýrslum, fyrir ofan Kröfu yfirlit.
          const idx = s.tabs.findIndex(t=>t.id==='skyrslur');
          const idx2 = s.tabs.findIndex(t=>t.id==='krofuyfirlit');
          const idx3 = s.tabs.findIndex(t=>t.id==='skuldunautar');
          target = idx >= 0 ? idx + 1 : (idx2 >= 0 ? idx2 : (idx3 >= 0 ? idx3 + 1 : -1));
        } else if(id === 'krofuyfirlit'){
          // Kröfu yfirlit right after Skuldunautar.
          const idx = s.tabs.findIndex(t=>t.id==='skuldunautar');
          const idx2 = s.tabs.findIndex(t=>t.id==='verkstadir');
          target = idx >= 0 ? idx + 1 : (idx2 >= 0 ? idx2 + 1 : -1);
        } else if(id === 'timagreining'){
          // Tímagreining (13.12.2026, js/timagreining.js) — greiningin sem bjó inni í Viðskiptavinum; beint á eftir Tímaveru.
          const idx = s.tabs.findIndex(t=>t.id==='timavera');
          target = idx >= 0 ? idx + 1 : -1;
        } else if(id === 'timaveragogn'){
          // Tímavera · hrá gögn (11.12.2026, /timavera-gogn.html sem hub-flipi) — beint á eftir Mæting · verkstaðir.
          const idx = s.tabs.findIndex(t=>t.id==='tvmaeting');
          const idx1 = s.tabs.findIndex(t=>t.id==='timavera');
          target = idx >= 0 ? idx + 1 : (idx1 >= 0 ? idx1 + 1 : -1);
        } else if(id === 'rekstrarskyrsla'){
          // Rekstrarskýrsla (18.11.2026, /rekstrarskyrsla.html sem hub-flipi) — beint á undan
          // Fjármála-yfirliti (else á eftir Kröfu yfirliti).
          const idx = s.tabs.findIndex(t=>t.id==='fjarmalyfirlit');
          const idx1 = s.tabs.findIndex(t=>t.id==='krofuyfirlit');
          target = idx >= 0 ? idx : (idx1 >= 0 ? idx1 + 1 : -1);
        } else if(id === 'rekstrarreikningur'){
          // Rekstrarreikningur (17.12.2026, /rekstrarreikningur.html sem hub-flipi) — beint á eftir Rekstrarskýrslu
          // (else á undan Fjármála-yfirliti).
          const idx = s.tabs.findIndex(t=>t.id==='rekstrarskyrsla');
          const idx1 = s.tabs.findIndex(t=>t.id==='fjarmalyfirlit');
          target = idx >= 0 ? idx + 1 : (idx1 >= 0 ? idx1 : -1);
        } else if(id === 'fjarmalyfirlit'){
          // Fjármála-yfirlit (app-síðan /fjarmalyfirlit.html sem hub-flipi)
          // situr beint á eftir Kröfu yfirliti (else Skuldunautar).
          const idx = s.tabs.findIndex(t=>t.id==='krofuyfirlit');
          const idx0 = s.tabs.findIndex(t=>t.id==='skuldunautar');
          target = idx >= 0 ? idx + 1 : (idx0 >= 0 ? idx0 + 1 : -1);
        } else if(id === 'vidskiptavinir'){
          // Viðskiptavinir situr beint á eftir Fjármála-yfirliti (else Kröfu yfirliti).
          const idx = s.tabs.findIndex(t=>t.id==='fjarmalyfirlit');
          const idx1 = s.tabs.findIndex(t=>t.id==='krofuyfirlit');
          target = idx >= 0 ? idx + 1 : (idx1 >= 0 ? idx1 + 1 : -1);
        } else if(id === 'krofur'){
          // Kröfur & Tekjur right after Viðskiptavinir (else Fjármála-yfirlit, else Kröfu yfirlit).
          const idx = s.tabs.findIndex(t=>t.id==='vidskiptavinir');
          const idx0 = s.tabs.findIndex(t=>t.id==='fjarmalyfirlit');
          const idx1 = s.tabs.findIndex(t=>t.id==='krofuyfirlit');
          const idx3 = s.tabs.findIndex(t=>t.id==='skuldunautar');
          const idx2 = s.tabs.findIndex(t=>t.id==='verkstadir');
          target = idx >= 0 ? idx + 1 : (idx0 >= 0 ? idx0 + 1 : (idx1 >= 0 ? idx1 + 1 : (idx3 >= 0 ? idx3 + 1 : (idx2 >= 0 ? idx2 + 1 : -1))));
        } else if(id === 'hreyfingaryfirlit'){
          // Hreyfingaryfirlit right after Skuldunautar (else after Verkstaðir).
          const idx = s.tabs.findIndex(t=>t.id==='skuldunautar');
          const idx2 = s.tabs.findIndex(t=>t.id==='verkstadir');
          target = idx >= 0 ? idx + 1 : (idx2 >= 0 ? idx2 + 1 : -1);
        } else if(id === 'nlsh'){
          // Landsspítalinn sits right after Verkstaðir.
          const idx = s.tabs.findIndex(t=>t.id==='verkstadir');
          target = idx >= 0 ? idx + 1 : -1;
        } else if(id === 'skyrslustod'){
          // Skýrslu-stöð situr beint á eftir Skýrslum (einangraður systurflipi, embed-hæfur).
          const idx = s.tabs.findIndex(t=>t.id==='skyrslur');
          const idx2 = s.tabs.findIndex(t=>t.id==='krofuyfirlit');
          target = idx >= 0 ? idx + 1 : (idx2 >= 0 ? idx2 : -1);
        } else if(id === 'bokhald'){
          // Bókhald (02.12.2026) situr beint á eftir Hreyfingaryfirliti.
          const idx = s.tabs.findIndex(t=>t.id==='hreyfingaryfirlit');
          target = idx >= 0 ? idx + 1 : s.tabs.findIndex(t=>t.id==='tenglar');
        } else {
          target = s.tabs.findIndex(t=>t.id==='tenglar');
        }
        if(target>=0) s.tabs.splice(target,0,JSON.parse(JSON.stringify(d))); else s.tabs.push(JSON.parse(JSON.stringify(d)));
      }
    }
  });
  // One-time: pull the two dashboards up to the very top (right under Yfirlit)
  // so they are easy to find. Older saved layouts dropped new tabs at the
  // bottom next to Tenglar, which is why Leiðsögn / Stjórnborð were "missing".
  // Guarded by a flag so it never fights a deliberate reorder the user makes.
  s.ui = s.ui || {};
  if(!s.ui._navPinV2){
    ['stjornbord','leidsogn'].forEach((id,k)=>{
      const i = s.tabs.findIndex(t=>t.id===id);
      if(i<0) return;
      const [tab] = s.tabs.splice(i,1);
      const yf = s.tabs.findIndex(t=>t.id==='yfirlit');
      s.tabs.splice((yf>=0?yf:0)+1+k, 0, tab);
    });
    s.ui._navPinV2 = true;
  }
  // One-time: pin Verkkaupar to the very top of the sidebar (Agnar's request).
  // Guarded so it never fights a later deliberate reorder.
  if(!s.ui._verkkauparPinV1){
    const i = s.tabs.findIndex(t=>t.id==='verkkaupar');
    if(i>0){ const [tab] = s.tabs.splice(i,1); s.tabs.unshift(tab); }
    s.ui._verkkauparPinV1 = true;
  }
  // One-time: TurboPaint used to be an external new-tab. Strip url/external
  // so the existing saved tab opens in-app (iframe), same as Eyðublöð.
  if(!s.ui._tpInAppV1){
    const tp = s.tabs.find(t=>t.id==='turbopaint');
    if(tp){ delete tp.url; delete tp.external; }
    s.ui._tpInAppV1 = true;
  }
  // One-time: pin TurboPaint with daily tools (after Jarvis / Dagurinn),
  // not down by NLSH — it will be used a lot from this hub.
  if(!s.ui._tpPinV1){
    const i = s.tabs.findIndex(t=>t.id==='turbopaint');
    if(i>=0){
      const [tab] = s.tabs.splice(i,1);
      const j = s.tabs.findIndex(t=>t.id==='jarvis');
      const d = s.tabs.findIndex(t=>t.id==='dagurinn');
      const target = j>=0 ? j+1 : (d>=0 ? d+1 : 1);
      s.tabs.splice(target, 0, tab);
    }
    s.ui._tpPinV1 = true;
  }
  // 07.10.2026 — Flokka-yfirlínur (Agnar: „svona flokka yfirlínur eins og á Slökkvitæki").
  // Einskiptis: ómerktu skillínurnar sem hann raðaði sjálfur fá heiti eftir fyrsta sýnilega
  // flipanum sem fylgir, og efsti hópurinn fær eigin línu. Röðin hans er ÓSNERT; heitin má
  // breyta með ✎ í Breyta-ham. Línur sem hann hefur þegar nefnt eru látnar í friði.
  if(!s.ui._flokkalinurV1){
    const th = (s.ui && s.ui.tab_hidden) || {};
    const falinn = t => !!(t.hidden || th[t.id]);
    const HEITI = { efniskostnadur:'Vinna', nlsh:'Vinna', tenglar:'Yfirlit', yfirlit:'Yfirlit',
      reikningar:'Verkstaðir', verkstadapostur:'Verkstaðir', skodanir:'Verkfæri', brunayfirlit:'Verkfæri',
      stjornbord:'Annað', slokkvitaeki:'Annað', inbox:'Annað', bakendi:'Kerfi', stillingar:'Kerfi' };
    let sidast = '';
    for(let i=0;i<s.tabs.length;i++){
      const t = s.tabs[i]; if(!t.sep || (t.label||'').trim()) continue;
      const naesti = s.tabs.slice(i+1).find(x=>!x.sep && !falinn(x));
      const h = naesti && HEITI[naesti.id];
      if(h && h !== sidast){ t.label = h; sidast = h; }   // tvær línur í röð fá ekki sama heiti
    }
    if(s.tabs.length && !s.tabs[0].sep && s.tabs.some(t=>t.sep && t.label)){
      s.tabs.unshift({ id:'sep-daglegt', sep:true, label:'Daglegt' });
    }
    s.ui._flokkalinurV1 = true;
    window.__flokkalinurNytt = true;   // → save() strax eftir ræsingu svo heitin fari á þjóninn (sjá eftir load)
  }
  // 08.10.2026 — tiltekt eftir síðu-yfirferð (Agnar: „já mátt laga"):
  //  • sami flipi tvisvar í listanum (okkarVerkefni var bæði falinn og sýnilegur) → fyrsta eintakið haldið;
  //  • Anni & Aggi (tóm, 0/0) og Spurningar (200-þak, ónotuð) faldar — má kveikja aftur með 👁 í Breyta-ham;
  //  • „Krófur & Tekjur" → „Kröfur & Tekjur".
  // 20.10.2026: Eyðublöð-flipinn heitir „Staðf. Brunalokana" (Agnar). Einu sinni; breytir aðeins sjálfgefna heitinu.
  if(!s.ui._eydublodNafnV1){
    const ey = (s.tabs||[]).find(t=>t.id==='eydublod');
    if(ey && ey.label==='Eyðublöð') ey.label = 'Staðf. Brunalokana';
    s.ui._eydublodNafnV1 = true;
    window.__flokkalinurNytt = true;   // sama vistun strax eftir ræsingu
  }
  if(!s.ui._tiltektV1){
    const sed = new Set();
    s.tabs = s.tabs.filter(t=>{ if(t.sep) return true; if(sed.has(t.id)) return false; sed.add(t.id); return true; });
    s.ui.tab_hidden = Object.assign({}, s.ui.tab_hidden || {});
    for(const id of ['okkarVerkefni','spurningar']){ const t = s.tabs.find(x=>x.id===id); if(t){ t.hidden = true; s.ui.tab_hidden[id] = true; } }
    const kr = s.tabs.find(t=>t.id==='krofur'); if(kr && kr.label==='Krófur & Tekjur') kr.label = 'Kröfur & Tekjur';
    // 11.12.2026: fyrra heitið „Tímavera · hrá gögn" komst ekki fyrir í hliðarstikunni (klipptist í „hrá g…").
    const tvg = s.tabs.find(t=>t.id==='timaveragogn'); if(tvg && tvg.label==='Tímavera · hrá gögn') tvg.label = 'Tímavera gögn';
    if(s.ui.activeTab==='okkarVerkefni' || s.ui.activeTab==='spurningar') s.ui.activeTab = 'yfirlit';
    s.ui._tiltektV1 = true;
    window.__flokkalinurNytt = true;   // sama vistun strax eftir ræsingu
  }
}
