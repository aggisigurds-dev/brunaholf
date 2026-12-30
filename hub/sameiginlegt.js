/* hub/sameiginlegt.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ b

function b(){ return Math.random().toString(36).slice(2,9); }
//§ bhPlass

// Frátekið pláss (28.12.2026): kassi sem fyllist þegar svar berst fær strax hæðina sem hann hafði síðast, svo það sem er fyrir neðan
// hoppi ekki. kassar = { '<veljari>': <hæð fyrir fyrstu opnun, px> }. Skilar falli sem losar plássið og man nýju hæðina — kallaðu á það
// þegar gögnin eru teiknuð. Losnar sjálft eftir 15 sek. Hæðin er skyndiminni þessa skjás (breiddin er í lyklinum), ekki stilling.
function bhPlass(rot, lykill, kassar){
  const LS = 'bh_plass_v1', br = Math.round(window.innerWidth / 40);
  const lesa = () => { try{ return JSON.parse(localStorage.getItem(LS)) || {}; }catch(_){ return {}; } };
  const minni = lesa(), hnutar = [];
  for(const v of Object.keys(kassar)){
    const el = rot && rot.querySelector(v); if(!el) continue;
    const k = lykill + '|' + v + '|' + br, h = minni[k] != null ? minni[k] : kassar[v];
    if(h > 0) el.style.minHeight = h + 'px';
    hnutar.push([el, k]);
  }
  let laust = false;
  const losa = () => {
    if(laust) return; laust = true; clearTimeout(timi);
    for(const [el] of hnutar) el.style.minHeight = '';
    const lifandi = hnutar.filter(([el]) => el.isConnected); if(!lifandi.length) return;
    const nu = lesa(); for(const [el, k] of lifandi) nu[k] = Math.ceil(el.getBoundingClientRect().height);
    try{ localStorage.setItem(LS, JSON.stringify(nu)); }catch(_){}
  };
  const timi = setTimeout(losa, 15000);
  return losa;
}
//§ cachedFetch

async function cachedFetch(url, opts){
  const force = opts && opts.force;
  const now = Date.now();
  const cached = window.__dataCache[url];
  if (!force && cached && (now - cached.ts) < DATA_CACHE_TTL_MS) {
    // Return a fake response-like object that supports .ok and .json()
    return {
      ok: cached.ok,
      status: cached.status,
      _cached: true,
      _cachedAt: cached.ts,
      json: async () => JSON.parse(cached.body),
      text: async () => cached.body,
    };
  }
  try {
    const r = await fetch(url);
    const body = await r.text();
    window.__dataCache[url] = { ok: r.ok, status: r.status, body, ts: now };
    window.__dataCacheTimestamps[url] = now;
    return {
      ok: r.ok,
      status: r.status,
      _cached: false,
      json: async () => JSON.parse(body),
      text: async () => body,
    };
  } catch(e){
    // Network error — return cached if we have one even if stale
    if (cached) {
      return {
        ok: cached.ok,
        status: cached.status,
        _cached: true,
        _stale: true,
        json: async () => JSON.parse(cached.body),
        text: async () => cached.body,
      };
    }
    return { ok: false, status: 0, json: async () => ({error:String(e)}), text: async () => String(e) };
  }
}
//§ dataCacheStatus

function dataCacheStatus(){
  // Returns array of {url, ts, ageSec} for display
  const now = Date.now();
  return Object.entries(window.__dataCacheTimestamps).map(([url, ts]) => ({
    url,
    ts,
    ageSec: Math.floor((now - ts) / 1000),
    label: new Date(ts).toLocaleTimeString('is-IS'),
  }));
}
//§ clearDataCache
function clearDataCache(){
  window.__dataCache = {};
  window.__dataCacheTimestamps = {};
}
//§ tabNafn

// 20.10.2026: Eyðublöð-flipinn heitir „Staðf. Brunalokana" — líka þótt samstillt staða þjónsins beri gamla heitið (aðeins birting).
function tabNafn(t){ return (t && t.id === 'eydublod' && t.label === 'Eyðublöð') ? 'Staðf. Brunalokana' : (t ? t.label : ''); }
//§ load
function load(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE));
    const parsed = JSON.parse(raw);
    const s = {
      tabs: parsed.tabs || DEFAULT_STATE.tabs,
      buttons: parsed.buttons || DEFAULT_STATE.buttons,
      ui: Object.assign({}, DEFAULT_STATE.ui, parsed.ui||{})
    };
    // migration: ensure maeting tab + buttons exist
    const defM = DEFAULT_STATE.tabs.find(t=>t.id==='maeting');
    let mTab = s.tabs.find(t=>t.id==='maeting');
    if(!mTab && defM){
      const idx = s.tabs.findIndex(t=>t.id==='verkefnastada');
      if(idx>=0) s.tabs.splice(idx,0,JSON.parse(JSON.stringify(defM))); else s.tabs.splice(1,0,JSON.parse(JSON.stringify(defM)));
      mTab = s.tabs.find(t=>t.id==='maeting');
    }
    // migrate old gviz URL to /pub?output=csv
    if(mTab && defM && mTab.sheetCsv && mTab.sheetCsv.includes('/gviz/tq')){
      mTab.sheetCsv = defM.sheetCsv;
    }
    if(mTab){
      const mbtns = DEFAULT_STATE.buttons.filter(b=>b.tab==='maeting');
      mbtns.forEach(b=>{ if(!s.buttons.find(x=>x.tab==='maeting' && x.label===b.label)) s.buttons.push(JSON.parse(JSON.stringify(b))); });
    }
    // migration: ensure new tabs exist for users with saved state
    ensureNewTabs(s);
    // migration: seed reikningatenglar curated buttons if user has none yet
    if(s.tabs.find(t=>t.id==='reikningatenglar') && !s.buttons.some(bn=>bn.tab==='reikningatenglar')){
      DEFAULT_STATE.buttons.filter(bn=>bn.tab==='reikningatenglar').forEach(bn=>s.buttons.push(JSON.parse(JSON.stringify(bn))));
    }
    // migration: ensure ui.layout / ui.uploadFolderId
    if(!s.ui.layout) s.ui.layout = 'sidebar';
    if(!s.ui.uploadFolderId || s.ui.uploadFolderId === '1MRleiwpQyqHzcSIfbbCUjPF7ujoXHd0U') s.ui.uploadFolderId = '1MRleiwpQyqHzcSIfbbCUjPF7ujoXHd0U';
    if(s.ui.appsScriptUrl===undefined) s.ui.appsScriptUrl = '';
    // migration: remove gamla 'verkefnalisti' (sheet-based) ef hann er enn til
    s.tabs = s.tabs.filter(t=>t.id!=='verkefnalisti');
    s.buttons = s.buttons.filter(b=>b.tab!=='verkefnalisti');
    // migration: ensure twoCol exists for okkarVerkefni
    const okTab = s.tabs.find(t=>t.id==='okkarVerkefni');
    if(okTab && !okTab.twoCol){
      okTab.twoCol = { Anni:{icon:'🦍', items:[]}, Aggi:{icon:'🐒', items:[]} };
    }
    // migration: place okkarVerkefni just below yfirlit if it's elsewhere
    // (08.10.2026: aðeins meðan síðan er sýnileg — falin síða á ekki að færast í hverri ræsingu)
    const okPos = s.tabs.findIndex(t=>t.id==='okkarVerkefni');
    const yfPos = s.tabs.findIndex(t=>t.id==='yfirlit');
    if(yfPos>=0 && okPos>=0 && okPos !== yfPos+1 && !(s.tabs[okPos].hidden || ((s.ui&&s.ui.tab_hidden)||{}).okkarVerkefni)){
      const [tab] = s.tabs.splice(okPos, 1);
      s.tabs.splice(yfPos+1, 0, tab);
    }
    return s;
  }catch(e){ return JSON.parse(JSON.stringify(DEFAULT_STATE)); }
}
//§ save
function save(opts){
  state.ui = state.ui || {};
  // Navigation-only saves (just switching which tab is open) must NOT bump the
  // shared structural timestamp or push to the server. Otherwise an idle/stale
  // computer re-uploads its OLD tab order on the next click and wipes a
  // rearrangement made on another computer — the "tabs go missing" bug.
  // The active tab is a per-device thing, so we keep it in localStorage only.
  if(opts && opts.nav){
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return;
  }
  state.ui.updated_at = new Date().toISOString();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  scheduleServerSync();
}
//§ vidmotLesa

/* ── VIÐMÓTSVAL — EITT fyrir allar vélar (REGLA 15.10.2026) ─────────────────────────────
 * Agnar: „ég vill ekki sjá neinstaðar neina slíka stillingu að það virki bara í einhverju ákveðnu
 * tæki". Hvert val notandans (sía, röðun, samanbrot, þema, hamur, kveikt/slökkt …) býr í EINUM
 * sameiginlegum geymslustað:  state.ui.vidmot = { <lykill>: { v:<gildi>, ts:<ms> } }
 *   • vidmotLesa(lykill, sjalfgefid)  — les gildið (sjalfgefid ef ekkert/null)
 *   • vidmotSetja(lykill, gildi)      — setur {v, ts:Date.now()} og save() → hub_state_merge sem
 *                                       deep-patch á EINUM undirlykli (hinir haldast). AÐEINS við
 *                                       raunverulegan smell/breytingu — aldrei í teikningu eða vakt.
 *   • vidmotMengi(forskeyti)          — { <afgangur lykils>: v } fyrir alla lykla með forskeyti og
 *                                       sönnu gildi (mengi geymast sem einn lykill per atriði,
 *                                       t.d. hy_hidden.<kt> = true — fylki sameinast ekki).
 *   • vidmotArfur(lykill, lsLykill, umbreyta) — EINSKIPTIS flutningur: ef vidmot á ekkert en gamli
 *                                       localStorage-lykillinn er til → gildið þaðan sem upphafsgildi
 *                                       (ekkert skrifað aftur í localStorage).
 * Sameining (_mergeIn): per undirlykli, HÆRRI ts vinnur — líka þótt þessi vél eigi lykilinn í
 * dirty-listanum (sama hugsun og layout_ts). Síður utan hubbsins nota js/vidmot.js (sama snið).
 * Stór gildi (myndir/data-URL) fara ALDREI hingað. */
function vidmotLesa(lykill, sjalfgefid){
  try{
    const e = state && state.ui && state.ui.vidmot && state.ui.vidmot[lykill];
    return (e && e.v !== undefined && e.v !== null) ? e.v : sjalfgefid;
  }catch(_){ return sjalfgefid; }
}
//§ vidmotSetja
function vidmotSetja(lykill, gildi){
  state.ui = state.ui || {};
  if(!_isMap(state.ui.vidmot)) state.ui.vidmot = {};
  state.ui.vidmot[lykill] = { v: (gildi === undefined ? null : gildi), ts: Date.now() };
  save();
}
//§ vidmotAllt
// Fyrir js/vidmot.js í iframe (sama lén): `state` er let-breyta og sést ekki sem window.state — þetta fall gerir það.
function vidmotAllt(){ return (state && state.ui && _isMap(state.ui.vidmot)) ? state.ui.vidmot : {}; }
//§ vidmotMengi
function vidmotMengi(forskeyti){
  const ut = {}; const m = state && state.ui && state.ui.vidmot;
  if(_isMap(m)) for(const k of Object.keys(m)){
    if(k.indexOf(forskeyti) === 0 && m[k] && m[k].v) ut[k.slice(forskeyti.length)] = m[k].v;
  }
  return ut;
}
//§ vidmotArfur
function vidmotArfur(lykill, lsLykill, umbreyta){
  const e = state && state.ui && state.ui.vidmot && state.ui.vidmot[lykill];
  if(e && e.v !== undefined && e.v !== null) return e.v;
  let g = null; try{ g = localStorage.getItem(lsLykill); }catch(_){ g = null; }
  if(g === null) return undefined;
  try{ return umbreyta ? umbreyta(g) : g; }catch(_){ return undefined; }
}
//§ _snapSynced
function _snapSynced(v){
  _synced = { ui: {}, top: {}, has: true };
  for(const k of Object.keys((v && v.ui) || {})) _synced.ui[k] = _J(v.ui[k]);
  for(const k of Object.keys(v || {})) if(k !== 'ui') _synced.top[k] = _J(v[k]);
  try{ localStorage.setItem(_SYNC_LS, JSON.stringify({ ui: _synced.ui, top: _synced.top })); }catch(_){}
}
//§ _buildPatch
// Lyklarnir sem ÞESSI vél hefur breytt síðan síðast var samstillt. Map-lyklar: aðeins breyttu undirlyklarnir (deep).
function _buildPatch(){
  const ui = {}, deep = {}, top = {}; const su = (state && state.ui) || {};
  // 25.12.2026: vafri sem hefur ALDREI séð stöðu þjónsins (nýr vafri, lesturinn féll, eða síðunni lokað áður en svarið barst) veit
  // ekki hvað er sjálfgefið og hvað notandinn valdi. Áður taldist þá ALLT breytt og sjálfgefnir flipar, hnappar og layout fóru yfir
  // þá vistuðu við lokun (mælt í loggum: 58 sinnum á sólarhring). Nú fer aðeins vidmot upp: það er til orðið við smell og ber eigin
  // tímastimpil, svo eldra gildi getur ekki skrifað yfir nýrra. Allt annað bíður fyrsta lesturs.
  const osed = !_synced.has;
  for(const k of Object.keys(su)){
    if(_PER_DEVICE.has(k) || k === 'updated_at' || (osed && k !== 'vidmot')) continue;
    const nuJ = _J(su[k]); if(_synced.ui[k] === nuJ) continue;
    let fyrra = null; try{ fyrra = _synced.ui[k] !== undefined ? JSON.parse(_synced.ui[k]) : null; }catch(_){ fyrra = null; }
    // vidmot (15.10.2026) fer ALLTAF sem deep-map — líka áður en fyrsta snapshot er til — svo ein vél með fáa
    // undirlykla skipti aldrei út öllu vali hinna vélanna með heilum ui-lykli.
    if(k === 'vidmot' && _isMap(su[k]) && !_isMap(fyrra)) fyrra = {};
    if(_isMap(su[k]) && _isMap(fyrra)){
      const d = {};
      for(const sk of Object.keys(su[k])) if(_J(su[k][sk]) !== _J(fyrra[sk])) d[sk] = su[k][sk];
      for(const sk of Object.keys(fyrra)) if(!(sk in su[k])) d[sk] = null;
      if(Object.keys(d).length) deep[k] = d;
    } else ui[k] = su[k];
  }
  for(const k of Object.keys(_synced.ui)){ if(_PER_DEVICE.has(k) || k === 'updated_at') continue; if(!(k in su)) ui[k] = null; }
  if(!osed) for(const k of Object.keys(state || {})){ if(k === 'ui') continue; if(_synced.top[k] !== _J(state[k])) top[k] = state[k]; }
  return { ui, deep, top };
}
//§ _mergeIn
// Tekur sameinaða þjóns-útgáfu inn — það sem þessi vél breytti (dirty) heldur sér, líka per undirlykil.
function _mergeIn(server, dirty){
  const res = { tabsChanged:false, uiChanged:false };
  if(!server || typeof server !== 'object') return res;
  state.ui = state.ui || {};
  const du = (dirty && dirty.ui) || {}, dd = (dirty && dirty.deep) || {}, dt = (dirty && dirty.top) || {};
  const sui = server.ui || {};
  // 15.10.2026 (Agnar, 5 tölvur): útlitsvalið er eitt fyrir allar vélar — nýjasti smellur (layout_ts) ræður, LÍKA þótt þessi
  // vél eigi eldri óstaðfesta breytingu á layout í dirty-listanum. Annars sendi vél með strandaðan dirty-lista gamla gildið
  // sitt aftur og aftur og hinar fjórar „breyttust til baka".
  if(sui.layout !== undefined && (+sui.layout_ts || 0) >= (+state.ui.layout_ts || 0)){
    if(state.ui.layout !== sui.layout){ state.ui.layout = sui.layout; res.uiChanged = true; }
    if(sui.layout_ts !== undefined) state.ui.layout_ts = sui.layout_ts;
  }
  // 15.10.2026 — vidmot: PER UNDIRLYKLI, hærri ts vinnur — LÍKA þótt þessi vél eigi undirlykilinn í dirty-listanum
  // (sama regla og layout_ts). Lykill sem þjónninn á ekki helst hér (fer upp í næsta patch); aldrei eytt héðan.
  if(_isMap(sui.vidmot)){
    const loc = _isMap(state.ui.vidmot) ? state.ui.vidmot : {};
    for(const sk of Object.keys(sui.vidmot)){
      const s = sui.vidmot[sk], l = loc[sk];
      if(!_isMap(s)) continue;
      if(!_isMap(l) || (+s.ts || 0) >= (+l.ts || 0)){ if(_J(l) !== _J(s)){ loc[sk] = s; res.uiChanged = true; } }
    }
    state.ui.vidmot = loc;
  }
  for(const k of Object.keys(sui)){
    if(_PER_DEVICE.has(k) || k === 'layout' || k === 'layout_ts' || k === 'vidmot' || (k in du)) continue;
    if(k in dd){
      // map: taka undirlykla þjónsins nema þá sem þessi vél breytti
      const loc = _isMap(state.ui[k]) ? state.ui[k] : {}; const srv = _isMap(sui[k]) ? sui[k] : {};
      let fyrra = {}; try{ fyrra = _synced.ui[k] ? (JSON.parse(_synced.ui[k]) || {}) : {}; }catch(_){ fyrra = {}; }
      for(const sk of Object.keys(srv)){ if(sk in dd[k]) continue; if(_J(loc[sk]) !== _J(srv[sk])){ loc[sk] = srv[sk]; res.uiChanged = true; } }
      for(const sk of Object.keys(loc)){ if(sk in dd[k]) continue; if(!(sk in srv) && (sk in fyrra)){ delete loc[sk]; res.uiChanged = true; } }
      state.ui[k] = loc;
      continue;
    }
    if(_J(state.ui[k]) !== _J(sui[k])){ state.ui[k] = sui[k]; res.uiChanged = true; }
  }
  for(const k of Object.keys(state.ui)){ if(_PER_DEVICE.has(k) || k === 'updated_at' || k === 'vidmot' || (k in du) || (k in dd)) continue; if(!(k in sui) && _synced.ui[k] !== undefined){ delete state.ui[k]; res.uiChanged = true; } }
  for(const k of Object.keys(server)){ if(k === 'ui' || (k in dt)) continue; if(_J(state[k]) !== _J(server[k])){ if(k === 'tabs') res.tabsChanged = true; state[k] = server[k]; } }
  if(res.tabsChanged) ensureNewTabs(state);
  return res;
}
//§ scheduleServerSync
function scheduleServerSync(){
  if(_syncTimer) clearTimeout(_syncTimer);
  _syncTimer = setTimeout(syncToServer, 800);
}
//§ flushSyncNow
function flushSyncNow(){
  // Kallað þegar síðan er að hverfa. Enginn tími fyrir kurteisi: sendum strax
  // með keepalive svo vafrinn klári beiðnina þótt flipinn sé farinn.
  try{
    if(_syncTimer){ clearTimeout(_syncTimer); _syncTimer = null; }
    /* Heilskrif (value: state) má AÐEINS fara þegar við höfum SÉÐ 404 og eigum
     * enga snapshot. Í öllum öðrum tilvikum fer patch — líka þegar við vitum
     * ekki enn hvað þjónninn á. `hub_state_merge` býr færsluna til ef hún
     * vantar (`if cur is null then cur := '{}'`), svo patch er öruggt svar líka
     * á tómum þjóni. Þar með er heilskrifa-leiðin nánast dauð — og það er
     * markmiðið: hún getur ekki lengur þurrkað út vinnu hinna vélanna. */
    const patch = (_serverHasRecord === false && !_synced.has) ? null : _buildPatch();
    if(patch && _tomtPatch(patch)) return;
    const body = JSON.stringify(patch ? { key:'hub_state', patch } : { key:'hub_state', value: state });
    fetch('/api/app-state', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body, keepalive: true,
    }).catch(()=>{});
    _flushad = true;
  }catch(_){}
}
//§ _reynaAftur
function _reynaAftur(){
  _syncMistokst = Math.min((_syncMistokst || 0) + 1, 6);
  if(_syncTimer) clearTimeout(_syncTimer);
  _syncTimer = setTimeout(syncToServer, Math.min(2000 * Math.pow(2, _syncMistokst - 1), 60000));
}
//§ syncToServer
async function syncToServer(){
  if(_syncInFlight || _pullInFlight) { _syncTimer = setTimeout(syncToServer, 1000); return; }
  if(!_synced.has && _serverHasRecord === null){   // staða þjónsins ósótt → sækja hana fyrst; hún sendir svo sjálf það sem eftir stendur
    await syncFromServer();
    if(_serverHasRecord === null) _reynaAftur();
    return;
  }
  _syncInFlight = true;
  try{
    /* Heilskrif (value: state) má AÐEINS fara þegar við höfum SÉÐ 404 og eigum
     * enga snapshot. Í öllum öðrum tilvikum fer patch — líka þegar við vitum
     * ekki enn hvað þjónninn á. `hub_state_merge` býr færsluna til ef hún
     * vantar (`if cur is null then cur := '{}'`), svo patch er öruggt svar líka
     * á tómum þjóni. Þar með er heilskrifa-leiðin nánast dauð — og það er
     * markmiðið: hún getur ekki lengur þurrkað út vinnu hinna vélanna. */
    const patch = (_serverHasRecord === false && !_synced.has) ? null : _buildPatch();
    if(patch && _tomtPatch(patch)){ setSyncBadge('synced'); return; }
    const r = await fetch('/api/app-state', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify(patch ? { key:'hub_state', patch } : { key:'hub_state', value: state }),
    });
    if(!r.ok) throw new Error('HTTP '+r.status);
    const j = await r.json().catch(()=>null);
    _serverHasRecord = true;
    const merged = j && j.value;
    if(merged && typeof merged === 'object'){
      const nuna = _buildPatch();
      const dirty = patch ? { ui: Object.assign({}, patch.ui, nuna.ui), deep: Object.assign({}, patch.deep, nuna.deep), top: Object.assign({}, patch.top, nuna.top) } : nuna;
      const res = _mergeIn(merged, dirty);
      _snapSynced(merged);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if(res.tabsChanged){ try{ if(typeof renderTabs === 'function') renderTabs(); }catch(e){} }
      // breyttist á meðan → senda aftur. ÖRYGGI (19.09.2026): sé afgangurinn NÁKVÆMLEGA sá sami og var að fara
      // upp hefur þjónninn þegar fengið hann — að senda hann aftur breytir engu og verður að endalausri lykkju
      // (sjá _J að ofan). Þá er hætt og sagt frá í console í stað þess að hamra á þjóninum.
      const eftir = _buildPatch();
      if(!_tomtPatch(eftir)){
        if(patch && _J(eftir) === _J(patch)){ _lykkjuTeljari = (_lykkjuTeljari || 0) + 1; } else _lykkjuTeljari = 0;
        if((_lykkjuTeljari || 0) < 3) scheduleServerSync();
        else console.warn('[hub-sync] sama patch þrisvar í röð — hætti að endursenda', Object.keys(eftir.ui||{}), Object.keys(eftir.deep||{}), Object.keys(eftir.top||{}));
      } else _lykkjuTeljari = 0;
    } else if(!patch){ _snapSynced(state); }
    setSyncBadge('synced');
    _syncMistokst = 0;
  }catch(e){
    // 09.09.2026: ÁÐUR var þetta allt — merkið varð „offline" og vinnan dó með
    // flipanum. Ekkert reyndi aftur. Eitt 500-svar frá Netlify eða kalt fall sem
    // svaraði of seint þýddi að breytingin komst aldrei á þjóninn, og notandinn
    // sá hana hverfa næst þegar hann opnaði á annarri vél.
    // Nú: endurtilraun með vaxandi bið (2 s → 4 → 8 → 16 → 32, hámark 60 s) þar
    // til hún kemst upp. Breytingin situr í localStorage á meðan, svo ekkert
    // glatast þótt endurtilraunin taki tíma.
    setSyncBadge('offline');
    _reynaAftur();
  }finally{
    _syncInFlight = false;
  }
}
//§ _armPoll
function _armPoll(){
  if(_pollTimer) return;
  _pollTimer = setInterval(() => { if(document.visibilityState === 'visible' && !_syncInFlight && !_pullInFlight) syncFromServer(); }, 60000);
}
//§ syncFromServer
async function syncFromServer(){
  if(_pullInFlight) return; _pullInFlight = true;
  try{
    const r = await fetch('/api/app-state?key=hub_state', { cache:'no-store' });
    if(r.status === 404){ // þjónninn á ekkert enn — þessi vél leggur til grunninn
      _serverHasRecord = false;
      if(state && state.tabs) scheduleServerSync();
      setSyncBadge('synced'); _armPoll();
      return;
    }
    if(!r.ok) throw new Error('HTTP '+r.status);
    const { value: server } = await r.json();
    _serverHasRecord = true;
    if(server && typeof server === 'object'){
      const prevTabsHash = JSON.stringify((state?.tabs||[]).map(t => t.id));
      // Engin snapshot (fyrsta lota á þessari vél, eða hreinsað) → þjónninn ræður öllu sem er
      // ekki per-vél. Annars ræður per-lykla dirty-listinn (líka eftir endurhleðslu).
      const dirty = _synced.has ? _buildPatch() : { ui:{}, deep:{}, top:{} };
      const res = _mergeIn(server, dirty);
      _snapSynced(server);
      try{ if(typeof applyDeepLinkTab === 'function') applyDeepLinkTab(); }catch(_){}
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      const newTabsHash = JSON.stringify((state?.tabs||[]).map(t => t.id));
      // Virki flipinn er AÐEINS endurteiknaður ef flipa-mengið breyttist (endurteikning í miðri
      // vinnu brýtur DOM-ið sem flipinn er að hlaða — „can't click“-gallinn). Annars bara stikan.
      if(prevTabsHash !== newTabsHash){ try{ renderActive(); }catch(e){} }
      else if(res.tabsChanged || res.uiChanged){ try{ if(typeof renderTabs === 'function') renderTabs(); }catch(e){} }
      const eftir = _buildPatch(); if(!_tomtPatch(eftir)) scheduleServerSync();   // það sem þessi vél á ósent
    }
    setSyncBadge('synced'); _armPoll();
  }catch(e){
    setSyncBadge('offline'); _armPoll();   // fyrsti lesturinn féll → reynt aftur á mínútu fresti (áður aldrei)
  }finally{
    _pullInFlight = false;
  }
}
//§ setSyncBadge
function setSyncBadge(mode){
  const el = document.getElementById('sync-badge');
  if(!el) return;
  if(mode === 'synced'){ el.textContent = '☁ synced'; el.className = 'sync-badge sync-ok'; }
  else if(mode === 'offline'){ el.textContent = '☁ offline'; el.className = 'sync-badge sync-warn'; }
}
//§ renderActive
// Helper used by sync to re-render the active tab after replacing state
function renderActive(){
  if(typeof renderTabs === 'function') renderTabs();
  if(typeof applyTheme === 'function') applyTheme(state?.ui?.theme || 'classic');
  if(typeof window.__renderTab === 'function') window.__renderTab();
}
//§ bhLayout
// 15.10.2026 (Agnar, 5 tölvur: „þetta á bara að vera eins alls staðar og haldast"): útlitsvalið er EITT fyrir allar vélar
// (state.ui.layout í hub_state). Nýjasti smellur ræður með layout_ts — sjá _mergeIn — svo vél með gamla óstaðfesta
// breytingu í dirty-listanum geti ekki skrifað yfir það sem var valið síðast á annarri vél.
function bhLayout(){ try{ localStorage.removeItem('bh_layout'); }catch(_){} const l = state.ui && state.ui.layout; return (l==='sidebar'||l==='compact'||l==='horizontal') ? l : 'sidebar'; }
//§ stikaDoc
function stikaDoc(){ const v = vidmotLesa(STIKA_LYKILL, null); return (v && Array.isArray(v.rod)) ? v : null; }
//§ stikaVista
function stikaVista(rod){
  vidmotSetja(STIKA_LYKILL, { rod: rod.filter(e => e && e.id).map(e => e.sep !== undefined ? { id:String(e.id), sep:String(e.sep||'') } : { id:String(e.id) }) });
}
//§ stikaFalinn
function stikaFalinn(t){ const th = state.ui && state.ui.tab_hidden; return (th && (t.id in th)) ? !!th[t.id] : !!t.hidden; }
//§ stikaListi
// Skjalið leyst upp í teiknanlegan lista: flipar úr skránni í röð skjalsins, flokkalínur sem {sep:true,label}.
function stikaListi(){
  const skra = new Map((state.tabs || []).filter(t => t && !t.sep).map(t => [t.id, t]));
  const doc = stikaDoc();
  const rod = doc ? doc.rod : (state.tabs || []).map(t => t.sep ? { id:t.id, sep:(t.label || '') } : { id:t.id });
  const ut = [], sed = new Set();
  for(const e of rod){
    if(!e || !e.id || sed.has(e.id)) continue;
    if(e.sep !== undefined){ sed.add(e.id); ut.push({ id:e.id, sep:true, label:String(e.sep || '') }); continue; }
    const t = skra.get(e.id); if(t){ sed.add(e.id); ut.push(t); }
  }
  const nyir = (state.tabs || []).filter(t => t && !t.sep && !sed.has(t.id) && t.id !== 'stillingar');
  const si = ut.findIndex(x => x.id === 'stillingar');
  if(nyir.length){ if(si >= 0) ut.splice(si, 0, ...nyir); else ut.push(...nyir); }
  if(!sed.has('stillingar') && skra.get('stillingar')) ut.push(skra.get('stillingar'));
  return ut;
}
//§ bhGrpColl
// Boss↔Brunahólf v3 — samanbrjótanlegir flokkar í hliðarstiku. Val geymt per
// flokkur í localStorage (bh_grp_coll_v1); virki flokkurinn opnast alltaf.
// Sannleikur í vidmot (state.ui) svo samanbrot sé eins á öllum vélum (15.10.2026);
// 1 = samanbrotinn, 0 = opinn (skýr), óskráður = sjálfgefið samanbrotinn.
function bhGrpColl(){ try{ var m=vidmotLesa('sb_grp_coll',null); return (m && typeof m==='object') ? m : {}; }catch(_){ return {}; } }
//§ bhGrpSetColl
function bhGrpSetColl(gid,on){ try{ var m=Object.assign({}, bhGrpColl()); m[gid]= on?1:0; vidmotSetja('sb_grp_coll', m); }catch(_){ } }
//§ bhTabVHtml
function bhTabVHtml(t){
  return `<button class="tab-v ${state.ui.activeTab===t.id?'active':''}" data-id="${escapeAttr(t.id)}" title="${escapeAttr(tabNafn(t))}">`
    + `<span class="ti">${t.icon||'•'}</span><span class="tn">${escapeHtml(tabNafn(t))}</span>`
    + `<span class="tc">${(window.BH_TAB_COUNTS||{})[t.id]||''}</span></button>`;
}
//§ activeTab
function activeTab(){
  // 03.11.2026: lokaður flipi (síðuval starfsmanns) opnast aldrei — fyrsti leyfði flipinn í staðinn.
  const _adg = (typeof window.hubAdgSidur === 'function') ? window.hubAdgSidur() : null;
  const ok = t => !t.sep && (!_adg || _adg.has(t.id));
  return state.tabs.find(t=>t.id===state.ui.activeTab && ok(t)) || state.tabs.find(ok) || state.tabs.find(t=>!t.sep) || state.tabs[0];
}
//§ buttonsFor
function buttonsFor(tabId){ return state.buttons.filter(b=>b.tab===tabId); }
//§ escapeHtml

function escapeHtml(s){ return (s||'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
//§ escapeAttr
function escapeAttr(s){ return escapeHtml(s); }
//§ redderPdfHlekkur
// Redder-reikningurinn sjálfur (05.10.2026, Agnar: „sjá skjölin úr efniskostnað eins og í Kostnaður í slokkvitaeki"):
// PDF-ið í Drive-möppunni opnast um /api/skjal — server-OAuth, engin Google-innskráning né reikningaveljari.
// Póst-haus án Drive-skrár (source redder_mail) fær hlutlausa línu í stað dauðs takka.
function redderPdfHlekkur(inv){
  if (inv && inv.drive_file_id) return `<a class="rg-tool" href="/api/skjal?id=${encodeURIComponent(inv.drive_file_id)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="margin-left:6px;padding:2px 7px;font-size:11px;font-weight:500" title="Opna PDF-reikninginn frá Redder í nýjum flipa">📄 Skoða reikning</a>`;
  return `<span style="margin-left:6px;font-size:11px;font-weight:400;color:var(--muted)" title="PDF-ið er ekki komið í Drive-möppuna — lesarinn sækir það sjálfkrafa">📄 PDF ekki komið</span>`;
}
//§ isReauthError

// ===== Google OAuth re-auth helpers (Drive token expires/revokes periodically) =====
// True when a failed API response looks like the Google connection needs renewing.
function isReauthError(status, errMsg){
  if(status === 401) return true;
  return /invalid_grant|token has been expired|revoked|not connected|refresh\s*4\d\d/i.test(errMsg||'');
}
//§ startGoogleReauth
// Send the user through the Google consent flow to mint a fresh refresh token.
async function startGoogleReauth(){
  try {
    const r = await fetch('/api/google-auth?json=1');
    const j = await r.json();
    if(j.url){ window.location.href = j.url; return; }
    alert('Gat ekki opnað Google tengingu.');
  } catch(e){ alert('Gat ekki opnað Google tengingu: '+(e.message||e)); }
}
//§ render

function render(){
  __synKynslod++;
  document.body.classList.toggle('editmode', !!state.ui.editMode);
  $editToggle.classList.toggle('on', !!state.ui.editMode);
  // 12.10.2026 — Agnar: „það kemur líka bara hætta, kannski fínt að geta ýtt á
  // vista frekar". Breytingar vistast jafnóðum, en „Hætta" las eins og „hætta
  // við" — og þá treystir maður ekki að neitt hafi vistast. Takkinn segir nú
  // það sem hann gerir.
  $editToggle.textContent = state.ui.editMode ? '✓ Vista' : '✎ Breyta';
  $editToggle.title = state.ui.editMode
    ? 'Vista og loka — breytingar á stikunni hafa þegar vistast, þetta sendir þær strax upp'
    : 'Breyta hliðarstikunni — raða, fela, nefna flokka';
  renderTabs();
  const t = activeTab();
  document.body.classList.toggle('wide-view', t.id === 'skyrslustod');   // full breidd fyrir skjalabordid
  $brandTitle.textContent = tabNafn(t);
  document.body.dataset.tab = t.id;
  // Brunahólf V3 á efninu (css/theme.css): síðurnar undir Daglegt og Vinna.
  document.body.toggleAttribute('data-v3', ['fjarmalyfirlit','krofuyfirlit','eydublod','tvmaeting','bokhald','efniskostnadur','nlsh','ajour','vidskiptavinir','timagreining','timavera','gerdreikninga'].includes(t.id));
  try{ if(window.cgSyncBanner) window.cgSyncBanner(); }catch(_){}
  if(t.id==='dagurinn') return renderDagurinn(t);
  if(t.id==='yfirlit') return renderYfirlit(t);
  if(t.id==='stjornbord') return renderStjornbord(t);
  if(t.id==='leidsogn') return renderLeidsogn(t);
  if(t.id==='gagnagrunnur') return (window.renderGagnagrunnur ? window.renderGagnagrunnur(t) : ($view.innerHTML = '<div style="padding:40px;text-align:center;color:var(--muted)">Gagnagrunnur hleðst…</div>'));
  if(t.id==='stillingar') return renderStillingar();
  if(t.id==='maeting') return renderMaeting(t);
  if(t.id==='kvittanir') return renderKvittanir(t);
  if(t.id==='slokkvitaeki') return renderSlokkvi(t);
  if(t.id==='okkarVerkefni') return renderOkkarVerkefni(t);
  if(t.id==='inbox') return renderInbox(t);
  if(t.id==='spurningar') return renderSpurningar(t);
  if(t.id==='timavera') return renderTimavera(t);
  if(t.id==='tvmaeting') return renderTvMaeting(t);
  if(t.id==='timaveragogn') return renderTimaveraGogn(t);
  if(t.id==='timagreining') return renderTimagreining(t);
  if(t.id==='ajour') return renderAjour(t);
  if(t.id==='driveleit') return renderDriveLeit(t);
  if(t.id==='postleit') return renderPostleit(t);
  if(t.id==='verkstadapostur') return renderVerkstadapostur(t);
  if(t.id==='verdsamanburdur') return renderCompetitors(t);
  if(t.id==='verkstadir') return renderWorksites(t);
  if(t.id==='skuldunautar') return renderSkuldunautar(t);
  if(t.id==='skyrslur') return renderSkyrslur(t);
  if(t.id==='afkost') return renderAfkost(t);
  if(t.id==='krofuyfirlit') return renderKrofuyfirlit(t);
  if(t.id==='drogstod') return renderDrogstod(t);
  if(t.id==='rekstrarskyrsla') return renderRekstrarskyrsla(t);
  if(t.id==='rekstrarreikningur') return renderRekstrarreikningur(t);
  if(t.id==='fjarmalyfirlit') return renderFjarmalyfirlit(t);
  if(t.id==='krofur') return renderKrofur(t);
  if(t.id==='hreyfingaryfirlit') return renderHreyfingar(t);
  if(t.id==='bokhald') return (window.renderBokhald ? window.renderBokhald(t, $view) : ($view.innerHTML = '<div class="rg-wrap"><div class="rg-sub">Bókhald hleðst…</div></div>'));
  if(t.id==='reikningar') return renderReikningagerd(t);
  if(t.id==='gerdreikninga') return renderGerdReikninga(t);
  if(t.id==='vidskiptavinir') return renderVidskiptavinir(t);
  if(t.id==='tilbunirReikningar') return renderTilbunirReikningar(t);
  if(t.id==='vinnubok') return renderVinnubok(t);
  if(t.id==='vinnustofa') return renderVinnustofa(t);
  if(t.id==='verdskra') return renderVerdskra(t);
  if(t.id==='nlsh') return renderNLSH(t);
  if(t.id==='turbopaint') return renderTurbopaint(t);
  if(t.id==='efniskostnadur') return renderEfniskostnadur(t);
  if(t.id==='verdlisti') return renderVerdlisti(t);
  if(t.id==='vefryni') return renderVefryni(t);
  if(t.id==='skodanir') return renderSkodanir(t);
  if(t.id==='brunayfirlit') return renderBrunakerfiYfirlit(t);
  if(t.id==='multitool') return renderMultitool(t);
  if(t.id==='skraalisti') return renderSkraalisti(t);
  if(t.id==='pdftools') return renderPdfTools(t);
  if(t.id==='eydublod') return renderEydublod(t);
  if(t.id==='jarvis') return renderJarvis(t);
  if(t.id==='bakendi') return renderBakendi(t);
  if(t.id==='skyrslustod') return renderSkyrslustod(t);
  if(t.id==='sjalfvirkni') return renderSjalfvirkni(t);
  if(t.id==='vorubirgdir') return renderVorubirgdir(t);
  if(t.id==='verkefnaskra') return renderVerkefnaskra(t);
  if(t.id==='reikningatenglar') return renderReikningatenglar(t);
  if(t.checklist!==undefined) return renderChecklist(t);
  if(t.sheetCsv!==undefined) return renderListTab(t);
  renderButtonTab(t);
}
//§ autoIcon

/* auto-icon picker based on label content */
function autoIcon(label, url){
  const t = (label||'').toLowerCase();
  const u = (url||'').toLowerCase();
  if(u.includes('timavera')) return '⏰';
  if(u.includes('ajour')) return '🛠';
  if(u.includes('payday')) return '💰';
  if(u.includes('keldan')) return '🔍';
  if(u.includes('slokkvitaeki.netlify')) return '🔥';
  if(u.includes('brunaholf.netlify')) return '🏠';
  if(u.includes('netlify')) return '🚀';
  if(u.includes('script.google')) return '⚙️';
  if(u.includes('drive.google')) return '📁';
  if(u.includes('docs.google.com/spreadsheets')) return '📊';
  if(u.includes('docs.google.com/document')) return '📄';
  if(u.includes('mail.google.com') || u.includes('@')) return '✉️';
  if(u.includes('claude.ai')) return '🤖';
  if(u.includes('github')) return '🐙';
  if(u.includes('redder')) return '🧾';
  if(t.includes('bokhald')) return '🧾';
  if(t.includes('reikning')) return '💳';
  if(t.includes('kennitala')) return '🔍';
  if(t.includes('mæting') || t.includes('vinnufærslur')) return '🟢';
  if(t.includes('verkstað')) return '🏗';
  if(t.includes('húsfélag')) return '🏢';
  if(t.includes('hreinsun')) return '🧹';
  if(t.includes('email') || t.includes('póst')) return '✉️';
  if(t.includes('forwarding') || t.includes('label')) return '🏷';
  if(t.includes('skýrsla') || t.includes('skjal')) return '📄';
  if(t.includes('python')) return '🐍';
  if(t.includes('api')) return '🔌';
  if(t.includes('verðlist')) return '🏷';
  if(t.includes('myndavél') || t.includes('mynd')) return '📷';
  if(t.includes('upload') || t.includes('hlaða')) return '⬆️';
  if(t.includes('download') || t.includes('sækja')) return '⬇️';
  if(t.includes('test') || t.includes('prufa')) return '🧪';
  if(t.includes('settings') || t.includes('stilling')) return '⚙️';
  if(t.includes('todo') || t.includes('verkefni')) return '✓';
  if(t.match(/^\d+$/)) return label; // just a number
  return null;
}
//§ buttonHtml

function buttonHtml(btn){
  const sub = btn.url ? new URL(btn.url, location.href).host.replace(/^www\./,'') : '';
  // priority: explicit btn.icon > autoIcon based on url/label > initials
  let ico = btn.icon || autoIcon(btn.label, btn.url);
  let icoIsEmoji = !!ico;
  if(!ico){
    ico = btn.initials || (btn.label||'?').slice(0,2).toUpperCase();
  }
  const size = btn.size || 'm';
  return `
    <a class="kbtn ${btn.color||'t-red'} size-${size}" href="${escapeAttr(btn.url||'#')}" target="_blank" rel="noopener" data-id="${btn.id}">
      <button class="drag" title="Færa" data-drag="${btn.id}">⋮⋮</button>
      <div class="ico ${icoIsEmoji?'ico-emoji':''}">${escapeHtml(ico)}</div>
      <div style="min-width:0;flex:1">
        <div class="lbl">${escapeHtml(btn.label)}</div>
      </div>
      <button class="edit" title="Breyta" data-edit="${btn.id}">✎</button>
    </a>
  `;
}
//§ loadSortable
function loadSortable(){
  if(window.Sortable) return Promise.resolve(window.Sortable);
  if(_sortableLoading) return _sortableLoading;
  _sortableLoading = new Promise((resolve,reject)=>{
    const s=document.createElement('script');
    s.src='https://cdnjs.cloudflare.com/ajax/libs/Sortable/1.15.2/Sortable.min.js';
    s.onload=()=>resolve(window.Sortable); s.onerror=reject;
    document.head.appendChild(s);
  });
  return _sortableLoading;
}
//§ wireDragSort

async function wireDragSort(force){
  if(!state.ui.editMode && !force) return;
  await loadSortable();
  document.querySelectorAll('main .grid').forEach(g=>{
    if(g._sortable) g._sortable.destroy();
    g._sortable = window.Sortable.create(g, {
      animation:160,
      handle:'.drag',
      draggable:'.kbtn',
      ghostClass:'sortable-ghost',
      dragClass:'sortable-drag',
      group:{name:'kbtns', pull:true, put:true},
      onEnd: (evt)=>{
        // if moved to different group container, update the group label of the button
        const moved = state.buttons.find(b=>b.id===evt.item.dataset.id);
        if(moved){
          // prefer explicit data-group (advanced tenglar), else read group title
          let newGroup = evt.to.dataset.group;
          if(!newGroup){
            const sec = evt.to.closest('.section');
            const gt = sec ? sec.querySelector('.group-title strong') : null;
            if(gt) newGroup = gt.textContent.trim().replace(/\s*\(\d+\)\s*$/,'').trim();
          }
          if(newGroup && newGroup!==moved.group) moved.group = newGroup;
        }
        // Build new order from DOM across all grids on the page
        const newOrder = [];
        document.querySelectorAll('main .kbtn[data-id]').forEach(el=>{
          const b = state.buttons.find(x=>x.id===el.dataset.id);
          if(b) newOrder.push(b);
        });
        // Append any buttons not in DOM (other tabs) to preserve them
        state.buttons.forEach(b=>{ if(!newOrder.find(x=>x.id===b.id)) newOrder.push(b); });
        state.buttons = newOrder;
        save();
      }
    });
  });
}
//§ renderButtonTab

function renderButtonTab(t){
  const btns = buttonsFor(t.id);
  if(btns.length===0){
    $view.innerHTML = `<div class="empty">Engir hnappar enn — ýttu á + til að bæta við.</div>`;
    bindEditButtons();
    return;
  }
  const groups = {};
  btns.forEach(b=>{ const g=b.group||'Almennt'; (groups[g]=groups[g]||[]).push(b); });
  const html = Object.keys(groups).map(g=>`
    <div class="section">
      <div class="group-title"><strong>${escapeHtml(g)}</strong><div class="line"></div></div>
      <div class="grid">
        ${groups[g].map(buttonHtml).join('')}
      </div>
    </div>
  `).join('');
  $view.innerHTML = html;
  bindEditButtons();
}
//§ safeHost

/* ============ REIKNINGATENGLAR — advanced, always-editable links ============ */
function safeHost(u){ try{ return new URL(u, location.href).host.replace(/^www\./,''); }catch{ return ''; } }
//§ rtTile

function rtTile(btn){
  const sub = btn.url ? safeHost(btn.url) : '';
  let ico = btn.icon || autoIcon(btn.label, btn.url);
  const icoIsEmoji = !!ico;
  if(!ico) ico = btn.initials || (btn.label||'?').slice(0,2).toUpperCase();
  const size = btn.size || 'm';
  const search = ((btn.label||'')+' '+sub+' '+(btn.group||'')).toLowerCase();
  return `
    <a class="kbtn ${btn.color||'t-red'} size-${size}" href="${escapeAttr(btn.url||'#')}" target="_blank" rel="noopener" data-id="${btn.id}" data-search="${escapeAttr(search)}">
      <button class="drag" title="Færa" data-drag="${btn.id}">⋮⋮</button>
      <div class="ico ${icoIsEmoji?'ico-emoji':''}">${escapeHtml(ico)}</div>
      <div style="min-width:0;flex:1">
        <div class="lbl">${escapeHtml(btn.label)}</div>
      </div>
      <button class="edit" title="Breyta" data-edit="${btn.id}">✎</button>
      <button class="copy" title="Afrita hlekk" data-copy="${btn.id}">⧉</button>
      <button class="del" title="Eyða" data-del="${btn.id}">🗑</button>
    </a>`;
}
//§ renderReikningatenglar

function renderReikningatenglar(t){
  const btns = buttonsFor(t.id);
  const groups = {};
  btns.forEach(bn=>{ const g=bn.group||'Almennt'; (groups[g]=groups[g]||[]).push(bn); });
  const gKeys = Object.keys(groups);
  const groupsHtml = gKeys.length ? gKeys.map(g=>`
    <div class="section" data-group="${escapeAttr(g)}">
      <div class="rt-group-head">
        <strong>${escapeHtml(g)}</strong>
        <span class="rt-count">${groups[g].length}</span>
        <button class="rt-openall" data-openall="${escapeAttr(g)}">↗ Opna allt</button>
        <span class="rt-line"></span>
      </div>
      <div class="grid" data-group="${escapeAttr(g)}">
        ${groups[g].map(rtTile).join('')}
      </div>
    </div>`).join('')
    : `<div class="empty">Engir tenglar enn — límdu hlekk hér að ofan.</div>`;

  $view.innerHTML = `
    <div class="rt-head">
      <div class="rt-hint">📨 Tenglar fyrir reikningagerð · dragðu ⋮⋮ til að raða · ✎ breyta · ⧉ afrita · 🗑 eyða</div>
      <div class="rt-tools">
        <input class="rt-search" id="rt-search" type="search" placeholder="🔎 Leita…" autocomplete="off">
        <button class="rt-add" id="rt-add">+ Bæta við tengli</button>
      </div>
    </div>
    <div class="rt-quickadd">
      <input id="rt-qa-url" type="url" placeholder="Límdu hlekk (https://…)">
      <input id="rt-qa-label" type="text" placeholder="Heiti (valkvætt)">
      <input id="rt-qa-group" type="text" placeholder="Hópur" list="rt-groups">
      <datalist id="rt-groups">${gKeys.map(g=>`<option value="${escapeAttr(g)}">`).join('')}</datalist>
      <button id="rt-qa-add">Bæta við</button>
    </div>
    ${groupsHtml}`;

  // full editor modal
  document.getElementById('rt-add').onclick = ()=> openButtonEditor(null);

  // quick-add by pasting a URL
  const qaAdd = ()=>{
    const urlEl = document.getElementById('rt-qa-url');
    const url = urlEl.value.trim();
    if(!url){ urlEl.focus(); return; }
    let label = document.getElementById('rt-qa-label').value.trim();
    const group = document.getElementById('rt-qa-group').value.trim() || 'Almennt';
    if(!label) label = safeHost(url) || url;
    state.buttons.push({id:b(), tab:'reikningatenglar', group, label, url, color:'t-blue', initials:''});
    save(); render();
  };
  document.getElementById('rt-qa-add').onclick = qaAdd;
  ['rt-qa-url','rt-qa-label','rt-qa-group'].forEach(id=>{
    const el = document.getElementById(id);
    if(el) el.addEventListener('keydown', e=>{ if(e.key==='Enter'){ e.preventDefault(); qaAdd(); } });
  });

  // live search filter
  const search = document.getElementById('rt-search');
  if(search) search.addEventListener('input', ()=>{
    const q = search.value.trim().toLowerCase();
    $view.querySelectorAll('.kbtn[data-search]').forEach(el=>{
      el.classList.toggle('rt-hidden', !!q && !el.dataset.search.includes(q));
    });
    $view.querySelectorAll('.section[data-group]').forEach(sec=>{
      const any = [...sec.querySelectorAll('.kbtn')].some(el=>!el.classList.contains('rt-hidden'));
      sec.style.display = any ? '' : 'none';
    });
  });

  // open every link in a group
  $view.querySelectorAll('[data-openall]').forEach(btn=> btn.addEventListener('click', e=>{
    e.preventDefault();
    (groups[btn.dataset.openall]||[]).forEach(bn=>{ if(bn.url) window.open(bn.url,'_blank','noopener'); });
  }));

  // edit / delete / copy / drag-noclick
  $view.querySelectorAll('[data-edit]').forEach(btn=> btn.addEventListener('click', e=>{ e.preventDefault(); e.stopPropagation(); openButtonEditor(btn.dataset.edit); }));
  $view.querySelectorAll('[data-del]').forEach(btn=> btn.addEventListener('click', e=>{
    e.preventDefault(); e.stopPropagation();
    const bn = state.buttons.find(x=>x.id===btn.dataset.del);
    if(bn && confirm('Eyða tengli „'+(bn.label||'')+'“?')){ state.buttons = state.buttons.filter(x=>x.id!==bn.id); save(); render(); }
  }));
  $view.querySelectorAll('[data-copy]').forEach(btn=> btn.addEventListener('click', async e=>{
    e.preventDefault(); e.stopPropagation();
    const bn = state.buttons.find(x=>x.id===btn.dataset.copy);
    if(bn && bn.url){ try{ await navigator.clipboard.writeText(bn.url); const o=btn.textContent; btn.textContent='✓'; setTimeout(()=>{btn.textContent=o;},1000); }catch(_){} }
  }));
  $view.querySelectorAll('[data-drag]').forEach(btn=> btn.addEventListener('click', e=>{ e.preventDefault(); e.stopPropagation(); }));

  // always-on drag reorder (no edit mode needed)
  wireDragSort(true);
}
//§ renderTurbopaint

/* ===== VEFRÝNI — visual review / annotation tool ============================
 * Screenshots of slokkvitæki shown as a deck (flip or scroll). Click a page to
 * drop a dot with a comment + optional pasted screenshot. "Senda í viðgerð"
 * hands the batch to Claude, who fixes each one and flips it to 🔵; Agnar then
 * marks 🟢 Samþykkt or 🟠 Þarfnast lagfæringar. Backed by /api/vefryni.
 * ========================================================================== */
// 📝 Eyðublöð — innfellt sem full-breidd síða (endurnýtir /eydublod.html).
// Skjalasmiðja: „Staðfesting brunalokana" er stafrétt eftirmynd af Word-
// frumritinu; textinn er skrifaður BEINT ofan í skjalið og vistast sem PDF í
// Supabase (`eydublod`-fatan + `eydublod_skjol`) með útgáfusögu.
// ?v= er ALLTAF ferskt: iframe-ar endurnýta vistað eintak án þess að spyrja
// þjóninn, svo Agnar sat fastur á gamalli útgáfu eftir deploy (2026-08-07).
// Síðan er ~60 KB — þungu skrárnar (letur, jsPDF) cachast áfram eðlilega.
function renderTurbopaint(t){
  const src = 'https://kjarni.vercel.app/kjarni/turbopaint';
  $view.innerHTML = '<iframe id="tp-embed" src="' + src + '" title="TurboPaint" allow="clipboard-read; clipboard-write" style="width:100%;border:0;display:block;background:var(--blue-deep)"></iframe>';
  const fit = () => { const f = document.getElementById('tp-embed'); if(!f) return; const top = f.getBoundingClientRect().top; f.style.height = Math.max(460, window.innerHeight - top) + 'px'; };
  fit();
  if(!window.__tpFitBound){ window.__tpFitBound = true; window.addEventListener('resize', () => { if(document.getElementById('tp-embed')) fit(); }); }
}
//§ renderEydublod
function renderEydublod(t){
  $view.innerHTML = '<iframe id="ey-embed" src="/eydublod.html?v=' + Date.now() + '" title="Staðf. Brunalokana" style="width:100%;border:0;display:block;background:var(--bg-2)"></iframe>';
  const fit = () => { const f = document.getElementById('ey-embed'); if(!f) return; const top = f.getBoundingClientRect().top; f.style.height = Math.max(460, window.innerHeight - top - 12) + 'px'; };
  fit();
  if(!window.__eyFitBound){ window.__eyFitBound = true; window.addEventListener('resize', () => { if(document.getElementById('ey-embed')) fit(); }); }
}
//§ renderBrunakerfiYfirlit
// 🔔 Brunakerfi yfirlit — /brunakerfi.html. STAÐA per stað, aðeins brunakerfi-PDF
// (verkefnalisti f11b2531). ?v= alltaf ferskt, sama gildra og Eyðublöð.
function renderBrunakerfiYfirlit(t){
  $view.innerHTML = '<iframe id="bky-embed" src="/brunakerfi.html?v=' + Date.now() + '" title="Brunakerfi yfirlit" style="width:100%;border:0;display:block;background:var(--blue-bg)"></iframe>';
  const fit = () => { const f = document.getElementById('bky-embed'); if(!f) return; const top = f.getBoundingClientRect().top; f.style.height = Math.max(460, window.innerHeight - top - 12) + 'px'; };
  fit();
  if(!window.__bkyFitBound){ window.__bkyFitBound = true; window.addEventListener('resize', () => { if(document.getElementById('bky-embed')) fit(); }); }
}
//§ renderTimagreining
// 🗃 Tímavera · hrá gögn — /timavera-gogn.html sem hub-flipi (Agnar 11.12.2026: „heildar hrá gögn inn sem síðan er
// hægt að filtera, sorta, sjá samantektir"). Sama iframe-mynstur og Rekstrarskýrsla; síðan ber eigin innskráningu
// (aðeins stjórnandi) og geymir val notandans sjálf (slóð + /api/app-state). ?v= alltaf ferskt.
// Tímagreining (13.12.2026, Agnar: „það á að vera sér page, Tímagreiningin") — býr í js/timagreining.js.
function renderTimagreining(t){
  const el = document.createElement('div'); $view.innerHTML = ''; $view.appendChild(el);
  const keyra = () => { if (window.BhTimagreining) window.BhTimagreining.render(el); else el.innerHTML = '<div style="padding:24px;color:var(--muted)">Tímagreiningin hleðst ekki (js/timagreining.js). Endurhlaðið síðuna.</div>'; };
  if (window.BhTimagreining) keyra(); else setTimeout(keyra, 600);
}
//§ renderTimaveraGogn
function renderTimaveraGogn(t){
  // Tímagreining (js/timagreining.js) getur opnað flipann með vali í slóðinni (t, fra, til, vk) — window.__tvgSlod, lesið einu sinni (19.12.2026).
  const tvgSlod = (typeof window.__tvgSlod === 'string' && window.__tvgSlod) ? '&' + window.__tvgSlod : ''; window.__tvgSlod = '';
  $view.innerHTML = '<iframe id="tvg-embed" src="/timavera-gogn.html?v=' + Date.now() + tvgSlod + '" title="Tímavera · hrá gögn" style="width:100%;border:0;display:block;background:var(--bg)"></iframe>';
  const fit = () => { const f = document.getElementById('tvg-embed'); if(!f) return; const top = f.getBoundingClientRect().top; f.style.height = Math.max(460, window.innerHeight - top) + 'px'; };
  fit();
  if(!window.__tvgFitBound){ window.__tvgFitBound = true; window.addEventListener('resize', () => { if(document.getElementById('tvg-embed')) fit(); }); }
}
//§ renderRekstrarskyrsla
// 📑 Rekstrarskýrsla — /rekstrarskyrsla.html sem hub-flipi (Agnar 18.11.2026: „Rekstrarskýrslu fyrir daginn,
// fyrir bæði félögin"). Sama iframe-mynstur og Fjármála-yfirlit; síðan sjálf ber V2-útlitið og eigin innskráningu
// (aðeins stjórnandi). ?v= alltaf ferskt.
function renderRekstrarskyrsla(t){
  $view.innerHTML = '<iframe id="rks-embed" src="/rekstrarskyrsla.html?embed=1&v=' + Date.now() + '" title="Rekstrarskýrsla" style="width:100%;border:0;display:block;background:#051430"></iframe>';
  const fit = () => { const f = document.getElementById('rks-embed'); if(!f) return; const top = f.getBoundingClientRect().top; f.style.height = Math.max(460, window.innerHeight - top) + 'px'; };
  fit();
  if(!window.__rksFitBound){ window.__rksFitBound = true; window.addEventListener('resize', () => { if(document.getElementById('rks-embed')) fit(); }); }
}
//§ renderRekstrarreikningur
// 📘 Rekstrarreikningur — /rekstrarreikningur.html sem hub-flipi (verk a6b632f1, 17.12.2026: rekstrar- og efnahagsreikningur hvors félags úr
// raunverulegum gögnum; aðeins lestur, aðeins stjórnandi). Sama iframe-mynstur og Rekstrarskýrslan; ?v= alltaf ferskt.
function renderRekstrarreikningur(t){
  $view.innerHTML = '<iframe id="rkr-embed" src="/rekstrarreikningur.html?embed=1&v=' + Date.now() + '" title="Rekstrarreikningur" style="width:100%;border:0;display:block;background:#051430"></iframe>';
  const fit = () => { const f = document.getElementById('rkr-embed'); if(!f) return; const top = f.getBoundingClientRect().top; f.style.height = Math.max(460, window.innerHeight - top) + 'px'; };
  fit();
  if(!window.__rkrFitBound){ window.__rkrFitBound = true; window.addEventListener('resize', () => { if(document.getElementById('rkr-embed')) fit(); }); }
}
//§ renderFjarmalyfirlit
// 💰 Fjármála-yfirlit — app-síðan /fjarmalyfirlit.html sem alvöru hub-flipi
// (ósk Agnars 8.8.). Sama mynstur og Eyðublöð/Multitool: innfellt í iframe svo
// síðan á sér EINN sannleik — hún lifir áfram óbreytt sem app-síða í
// slökkvitæki-öppunum og sem sjálfstæð slóð. ?v= alltaf ferskt (sama gildra og
// Eyðublöð lentu í 7.8.: iframe endurnýtti vistað eintak eftir deploy).
function renderFjarmalyfirlit(t){
  $view.innerHTML = '<iframe id="fjy-embed" src="/fjarmalyfirlit.html?v=' + Date.now() + '" title="Fjármála-yfirlit" style="width:100%;border:0;display:block;background:var(--ink)"></iframe>';
  const fit = () => { const f = document.getElementById('fjy-embed'); if(!f) return; const top = f.getBoundingClientRect().top; f.style.height = Math.max(460, window.innerHeight - top) + 'px'; };
  fit();
  if(!window.__fjyFitBound){ window.__fjyFitBound = true; window.addEventListener('resize', () => { if(document.getElementById('fjy-embed')) fit(); }); }
}
//§ renderSkraalisti
// 📋 Skráalisti — innfellt sem full-breidd síða (endurnýtir /skraalisti.html).
// Systurtól multitoolsins: sama Drive-mappa, önnur spurning — „hvað er þarna og
// hvað vantar" (talning + samanburður + útflutningur) í stað flokkunar.
function renderSkraalisti(t){
  $view.innerHTML = '<iframe id="sl-embed" src="/skraalisti.html?v='+Date.now()+'" title="Skráalisti" style="width:100%;border:0;display:block;background:var(--bg-2)"></iframe>';
  const fit = () => { const f = document.getElementById('sl-embed'); if(!f) return; const top = f.getBoundingClientRect().top; f.style.height = Math.max(460, window.innerHeight - top - 12) + 'px'; };
  fit();
  if(!window.__slFitBound){ window.__slFitBound = true; window.addEventListener('resize', () => { if(document.getElementById('sl-embed')) fit(); }); }
}
//§ renderMultitool

// 🗂️ Skjala-multitool — innfellt sem full-breidd síða (endurnýtir /multitool.html).
function renderMultitool(t){
  $view.innerHTML = '<iframe id="mt-embed" src="/multitool.html" title="Skjala-multitool" style="width:100%;border:0;display:block;background:var(--bg-2)"></iframe>';
  const fit = () => { const f = document.getElementById('mt-embed'); if(!f) return; const top = f.getBoundingClientRect().top; f.style.height = Math.max(460, window.innerHeight - top - 12) + 'px'; };
  fit();
  // Endur-passa hæð við gluggabreytingu (bindst aðeins einu sinni).
  if(!window.__mtFitBound){ window.__mtFitBound = true; window.addEventListener('resize', () => { if(document.getElementById('mt-embed')) fit(); }); }
}
//§ renderPdfTools
// 📄 PDF verkfæri — innfellt sem full-breidd síða (endurnýtir /pdftools.html).
// 2026-08-06: finna vistaðan reikning/skýrslu (patch 233/111 á slokkvitaeki-hliðinni
// — sama skrá og viðskiptavinurinn fékk send, ekki endursmíðuð), sameina PDF, ná í
// texta. Sjá netlify/functions/pdf-tools.js fyrir af hverju þetta endursmíðar EKKI
// reikninga/skýrslur sjálft (drift-áhætta milli tveggja aðskilinna renderera).
function renderPdfTools(t){
  $view.innerHTML = '<iframe id="pt-embed" src="/pdftools.html" title="PDF verkfæri" style="width:100%;border:0;display:block;background:var(--bg-2)"></iframe>';
  const fit = () => { const f = document.getElementById('pt-embed'); if(!f) return; const top = f.getBoundingClientRect().top; f.style.height = Math.max(460, window.innerHeight - top - 12) + 'px'; };
  fit();
  if(!window.__ptFitBound){ window.__ptFitBound = true; window.addEventListener('resize', () => { if(document.getElementById('pt-embed')) fit(); }); }
}
//§ renderJarvis
// 🧠 J.A.R.V.I.S. — HUD-ið innfellt sem full-hæðar síða (endurnýtir /jarvis.html,
// nákvæmlega eins og Skjala-multitool). `allow="microphone"` af því HUD-ið hlustar
// (getUserMedia + talgreining) — án þess þagnar kjarninn inni í iframe.
function renderJarvis(t){
  // Ragnarök-útlitið í Jarvis: sannleikurinn er vidmot (eins á öllum vélum, 15.10.2026); localStorage-eintakið er
  // AÐEINS skyndiminni fyrir <head>-skriftu jarvis.html og speglað hér. Rofinn í iframe-inu kallar í vidmotSetja hjá
  // þessum glugga (js/vidmot.js) og skrifar afritið → storage-atburðurinn litar rammann lifandi.
  try {
    let jvt = localStorage.getItem('jarvis_thema_v1') || '';
    const jvv = vidmotLesa('jarvis_thema_v1', null);
    if(jvv === 'ragnarok' || jvv === 'klassiskt'){ jvt = jvv; try{ localStorage.setItem('jarvis_thema_v1', jvv); }catch(_){} }
    document.body.setAttribute('data-jv-thema', jvt);
  } catch(_) {}
  if(!window.__jvThemaBound){
    window.__jvThemaBound = true;
    window.addEventListener('storage', e => { if(e.key === 'jarvis_thema_v1') document.body.setAttribute('data-jv-thema', e.newValue || ''); });
  }
  $view.innerHTML =
    '<iframe id="jv-embed" src="/jarvis.html" title="J.A.R.V.I.S." allow="microphone; fullscreen" allowfullscreen' +
    ' style="width:100%;border:0;display:block;background:' + (document.body.getAttribute('data-jv-thema') === 'ragnarok' ? '#020202' : 'var(--blue-deep)') + '"></iframe>';
  const fit = () => { const f = document.getElementById('jv-embed'); if(!f) return; const top = f.getBoundingClientRect().top; f.style.height = Math.max(460, window.innerHeight - top - 12) + 'px'; };
  fit();
  if(!window.__jvFitBound){ window.__jvFitBound = true; window.addEventListener('resize', () => { if(document.getElementById('jv-embed')) fit(); }); }
}
//§ renderSkyrslustod

// ── Skýrslu-stöð sem sinn eigin, einangraði flipi ────────────────────────────
// Fellur EIN inn í Slökkvitæki-appið gegnum /?embed=1#skyrslustod (embed-CSS felur
// topbar/tabs/fab sjálfkrafa). Endurnýtir NÁKVÆMLEGA sama borð og Bakendi með því
// að birta sömu element-id (bk-st-*) og kalla svo wireStation().
function renderSkyrslustod(t){
  if(!document.getElementById('st-pv-css')){
    const st = document.createElement('style'); st.id = 'st-pv-css';
    st.textContent = ''
      + '.st-pv{position:sticky;top:12px;align-self:start;display:flex;flex-direction:column;height:calc(100vh - 90px);'
      +   'border:1px solid var(--line-2,#d9d3c6);border-radius:12px;overflow:hidden;background:var(--card,#fff);box-shadow:0 1px 3px rgba(0,0,0,.08)}'
      + '.st-pv-head{display:flex;align-items:center;gap:7px;padding:8px 10px;border-bottom:1px solid var(--line-2,#d9d3c6);background:var(--bg-2,#ece7dc)}'
      + '.st-pv-count{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted)}'
      + '.st-pv-name{flex:1;min-width:0;font-size:12.5px;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '.st-pv-frame{flex:1;width:100%;border:0;background:#161513}'
      + '#bk-st-board tr.st-pv-on{outline:2px solid var(--gold,#c9a54a);outline-offset:-2px;background:var(--warn-bg,#fbf3d9)}'
      + '.por-cell{display:flex;flex-direction:column;gap:2px}'
      + '.por-cand{display:flex;align-items:center;gap:6px;padding:2px 4px;border-radius:5px;cursor:pointer}'
      + '.por-cand:hover{background:rgba(201,165,74,.12)}'
      + '.por-cand input[type=radio]{width:15px;height:15px;accent-color:#8f6a1c;flex:none;margin:0}'
      + '.por-cell.single input[type=radio]{display:none}'
      + '.por-cand .fn{font-size:11.5px;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:300px}'
      + '.por-cand:has(input:checked){background:rgba(47,122,74,.10)}'
      + '.por-cand:has(input:not(:checked)) .fn{opacity:.6}'
      + '@media(min-width:1100px){'
      +   '.st-cols.on{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(420px,1fr);gap:16px;align-items:start}'
      +   '.section.st-has-pv{max-width:none}'
      + '}'
      + '@media(max-width:1099px){.st-pv{position:static;height:70vh;margin-top:14px}}';
    document.head.appendChild(st);
  }
  const inpSel = 'padding:10px 12px;border:1px solid var(--line-2,var(--edge));border-radius:8px;font:inherit;font-size:13px;background:var(--input-bg,#fff);color:var(--ink,var(--ink))';
  $view.innerHTML = `
    <div class="section" style="max-width:none;padding:18px 24px">
      <div style="margin:0 0 14px">
        <div style="font-size:10.5px;font-weight:600;color:var(--blue);letter-spacing:2.5px;text-transform:uppercase">Brunahólf · Yfirferð</div>
        <h1 style="font-family:var(--font-display,inherit);font-size:26px;font-weight:700;color:var(--ink,var(--ink));margin:6px 0 6px;letter-spacing:.2px">📊 Skýrslu-stöð</h1>
        <p style="font-size:13.5px;color:var(--muted,var(--muted));line-height:1.6;margin:0;max-width:760px">
          Veldu fyrirtæki í þjónustu, opnaðu hverja <b>skýrslu/reikning</b> (📄) og settu <b>réttan stað + ár</b> — ýttu svo á <b>✓ Staðfest</b>. <b>PDF-ið ræður — ekki nafnið.</b> Augljós pörun er forfyllt sem gul tillaga.</p>
      </div>

      <div class="st-cols" id="st-cols">
      <div style="border-radius:12px;border:1px solid var(--line,var(--line));background:var(--card,#fff);box-shadow:0 1px 3px rgba(0,0,0,.05);padding:20px;display:flex;flex-direction:column;gap:16px">
        <div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center">
          <input id="bk-st-search" type="search" inputmode="search" autocomplete="off" placeholder="🔎 Leita að fyrirtæki eða kt…" style="${inpSel};min-width:190px;flex:1 1 190px">
          <select id="bk-st-company" style="${inpSel};min-width:300px;flex:1"><option value="">— sæki fyrirtæki… —</option></select>
          <button id="bk-st-reload" class="btn">↻ Sækja</button>
          <span style="width:1px;height:22px;background:var(--line);margin:0 2px"></span>
          <button id="bk-st-all-unmatched" class="btn" title="Sjá ALLAR ótengdar skýrslur/reikninga á einum stað (þvert á öll fyrirtæki)">🌍 Allar ótengdar</button>
          <button id="bk-st-all-dups" class="btn" title="Sjá öll skjöl sem eru flögguð sem tvítök — til að yfirfara">📑 Tvítök</button>
          <span id="bk-st-status" style="font-size:12.5px;color:var(--muted)"></span>
        </div>
        <!-- Rekstrarfélög: pörun eftir tækjafjölda (06.10.2026, Agnar: „para burtséð frá heitum / heimilisföngum") -->
        <div id="bk-rf-bar" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0 6px">
          <span style="font-size:12.5px;font-weight:700;color:var(--ink-2)">Rekstrarfélag · eftir tækjafjölda</span>
          <select id="bk-rf-kt" style="${inpSel};min-width:260px"><option value="">— veldu félag með marga staði —</option></select>
          <button id="bk-rf-run" class="btn" title="Telja tæki eftir tegund úr skýrslum, reikningum og tækjaskrá og para — nöfn og heimilisföng koma hvergi við sögu">⚖ Para eftir magni</button>
          <span id="bk-rf-status" style="font-size:12.5px;color:var(--muted)"></span>
        </div>
        <div id="bk-rf-panel" hidden></div>
        <div id="bk-st-board"></div>
      </div>
      <div class="st-pv" id="st-pv" hidden>
      <div class="st-pv-head">
        <button type="button" class="btn sm" id="st-pv-prev" title="Fyrra skjal">◀</button>
        <button type="button" class="btn sm" id="st-pv-next" title="Næsta skjal">▶</button>
        <span class="st-pv-count" id="st-pv-count"></span>
        <span class="st-pv-name" id="st-pv-name">Veldu skjal</span>
        <a class="btn sm" id="st-pv-open" target="_blank" rel="noopener" hidden>Opna ↗</a>
        <button type="button" class="btn sm" id="st-pv-close" title="Loka forskoðun">✕</button>
      </div>
        <iframe class="st-pv-frame" id="st-pv-frame" referrerpolicy="no-referrer" title="Forskoðun skjals"></iframe>
      </div>
      </div>
    </div>`;
  wireStation();
  wireStationPreview();
  wireRekstrarfelag();
}
//§ wireStationPreview

// ── Forskoðun til hliðar (Agnar 04.09.2026: „eins og í skjala multitool") ─────
// Listinn er lesinn BEINT úr borðinu við hvern smell, svo forskoðunin fylgir alltaf
// því sem sést (leit, sía, fyrirtæki) án þess að wireStation þurfi að vita af henni.
function wireStationPreview(){
  const pv = document.getElementById('st-pv'); if(!pv) return;
  const frame = document.getElementById('st-pv-frame');
  const nameEl = document.getElementById('st-pv-name');
  const countEl = document.getElementById('st-pv-count');
  const openEl = document.getElementById('st-pv-open');
  const board = document.getElementById('bk-st-board');
  const wrap = $view.querySelector('.section');
  let cur = null;   // { href, name }
  const links = () => [...board.querySelectorAll('a[href]')].filter(a => /\/api\/skjal\?id=|\/storage\/v1\/object\/public\//.test(a.getAttribute('href') || ''));
  const rowName = a => {
    const sib = a.nextElementSibling;   // Por-synin: skraarnafnid er beint a eftir hlekknum
    if(sib && sib.tagName === 'SPAN' && sib.textContent.trim()) return sib.textContent.trim().slice(0, 90);
    const tr = a.closest('tr'); const f = tr && tr.querySelector('.st-fname');
    return (f ? f.textContent : (tr ? tr.textContent : '')).trim().slice(0, 90) || 'skjal';
  };
  function show(a){
    const href = a.getAttribute('href'); if(!href) return;
    cur = { href, name: rowName(a) };
    pv.hidden = false;
    if(wrap) wrap.classList.add('st-has-pv');
    const cols = document.getElementById('st-cols'); if(cols) cols.classList.add('on');
    frame.src = href;
    nameEl.textContent = cur.name;
    openEl.hidden = false; openEl.href = href;
    const all = links(); const i = all.indexOf(a);
    countEl.textContent = i >= 0 ? (i + 1) + ' / ' + all.length : '';
    board.querySelectorAll('tr.st-pv-on').forEach(tr => tr.classList.remove('st-pv-on'));
    const tr = a.closest('tr'); if(tr) tr.classList.add('st-pv-on');
    try{ state.ui = state.ui || {}; state.ui.st_pv = true; save(); }catch(_){}
  }
  function step(d){
    const all = links(); if(!all.length) return;
    const at = cur ? all.findIndex(a => a.getAttribute('href') === cur.href) : -1;
    const nxt = all[Math.max(0, Math.min(all.length - 1, (at < 0 ? 0 : at + d)))];
    if(nxt){ show(nxt); nxt.scrollIntoView({ block: 'nearest' }); }
  }
  // Smellur á skjal-hlekk í borðinu → forskoðun (Ctrl/⌘/miðjusmellur fer í nýjan flipa).
  board.addEventListener('click', e => {
    const a = e.target.closest('a[href]'); if(!a || !board.contains(a)) return;
    if(e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    if(!/\/api\/skjal\?id=|\/storage\/v1\/object\/public\//.test(a.getAttribute('href') || '')) return;
    e.preventDefault(); show(a);
  });
  document.getElementById('st-pv-prev').onclick = () => step(-1);
  document.getElementById('st-pv-next').onclick = () => step(1);
  document.getElementById('st-pv-close').onclick = () => {
    pv.hidden = true; frame.src = 'about:blank'; cur = null;
    if(wrap) wrap.classList.remove('st-has-pv');
    const cols = document.getElementById('st-cols'); if(cols) cols.classList.remove('on');
    board.querySelectorAll('tr.st-pv-on').forEach(tr => tr.classList.remove('st-pv-on'));
    try{ state.ui = state.ui || {}; state.ui.st_pv = false; save(); }catch(_){}
  };
  document.addEventListener('keydown', e => {
    if(pv.hidden || state.ui.activeTab !== 'skyrslustod') return;
    if(e.target.matches('input,select,textarea')) return;
    if(e.key === 'ArrowDown'){ e.preventDefault(); step(1); }
    if(e.key === 'ArrowUp'){ e.preventDefault(); step(-1); }
    if(e.key === 'Escape') document.getElementById('st-pv-close').click();
  });
  // Fyrsta skjalið opnast sjálfkrafa ef forskoðunin var opin síðast.
  if(state.ui && state.ui.st_pv){
    const t0 = setInterval(() => { const all = links(); if(all.length){ clearInterval(t0); show(all[0]); } }, 400);
    setTimeout(() => clearInterval(t0), 12000);
  }
}
//§ renderInbox

function renderInbox(t){
  const btns = buttonsFor(t.id);
  const btnsHtml = btns.length ? `
    <div class="section">
      <div class="group-title"><strong>Fljótaðgangur</strong><div class="line"></div></div>
      <div class="grid">${btns.map(buttonHtml).join('')}</div>
    </div>` : '';

  const acctOptions = INBOX_ACCOUNTS
    .map(a => `<option value="${escapeAttr(a.value)}">${escapeHtml(a.label)}</option>`)
    .join('');

  $view.innerHTML = btnsHtml + `
    <div class="section">
      <div class="inbox-toolbar">
        <input type="search" id="inbox-q" placeholder="Leita í pósti — sendandi, efni, innihald..." autocomplete="off" />
        <div class="inbox-controls">
          <button type="button" class="chip active" data-filter="all">Allt</button>
          <button type="button" class="chip" data-filter="questions">⚠ Spurningar</button>
          <select id="inbox-acct" class="inbox-acct">${acctOptions}</select>
          <button type="button" class="chip" id="inbox-refresh" title="Endurnýja">↻</button>
        </div>
        <div class="inbox-status" id="inbox-status"></div>
      </div>
      <div id="inbox-feed" class="inbox-feed">
        <div class="empty">Sækir póst…</div>
      </div>
    </div>
  `;

  bindEditButtons();

  const $feed   = document.getElementById('inbox-feed');
  const $q      = document.getElementById('inbox-q');
  const $acct   = document.getElementById('inbox-acct');
  const $status = document.getElementById('inbox-status');
  let filter = 'all';
  let qVal = '';
  let acctVal = '';
  let debounce = null;
  let reqSeq = 0;

  function setActiveChip(btn){
    document.querySelectorAll('.inbox-controls .chip[data-filter]').forEach(b => {
      b.classList.toggle('active', b === btn);
    });
  }

  function formatWhen(iso){
    if(!iso) return '';
    try {
      const d = new Date(iso);
      const now = new Date();
      const sameDay = d.toDateString() === now.toDateString();
      if(sameDay){
        return d.toLocaleTimeString('is-IS', {hour:'2-digit', minute:'2-digit'});
      }
      return d.toLocaleDateString('is-IS', {month:'short', day:'numeric'}) +
        ' ' + d.toLocaleTimeString('is-IS', {hour:'2-digit', minute:'2-digit'});
    } catch(e){ return ''; }
  }

  function renderFeed(rows){
    if(!rows.length){
      $feed.innerHTML = '<div class="empty">Engin skilaboð fundust.</div>';
      return;
    }
    $feed.innerHTML = rows.map(row => {
      const sender = row.sender_name || row.sender_email || '(ókunn.)';
      const acctChip = row.account ? `<span class="ic-account">${escapeHtml(row.account)}</span>` : '';
      const tags = [];
      if(row.is_question)    tags.push('<span class="tag t-q">⚠ spurning</span>');
      if(row.has_attachment) tags.push(`<span class="tag t-att">📎 ${(row.attachment_names||[]).length||''}</span>`);
      return `
        <div class="inbox-card${row.is_question?' is-question':''}">
          <div class="ic-head">
            <span class="ic-sender">${escapeHtml(sender)}</span>
            ${acctChip}
            <span class="ic-when">${escapeHtml(formatWhen(row.received_at))}</span>
          </div>
          <div class="ic-subject">${escapeHtml(row.subject||'(engin efnislína)')}</div>
          <div class="ic-snippet">${escapeHtml(row.snippet||'')}</div>
          ${tags.length ? `<div class="ic-tags">${tags.join(' ')}</div>` : ''}
        </div>`;
    }).join('');
  }

  async function load(){
    const mine = ++reqSeq;
    $status.textContent = 'Sækir…';
    const params = new URLSearchParams({ filter, limit:'80' });
    if(qVal)    params.set('q', qVal);
    if(acctVal) params.set('account', acctVal);
    try {
      const r = await fetch('/api/inbox?' + params.toString());
      if(mine !== reqSeq) return; // stale response
      if(!r.ok){
        const e = await r.json().catch(()=>({error:'Villa við að sækja'}));
        $feed.innerHTML = `<div class="empty" style="color:var(--red)">${escapeHtml(e.error||('HTTP '+r.status))}</div>`;
        $status.textContent = '';
        return;
      }
      const data = await r.json();
      renderFeed(data.rows||[]);
      $status.textContent = (data.rows||[]).length + ' skilaboð';
    } catch(err){
      if(mine !== reqSeq) return;
      $feed.innerHTML = `<div class="empty" style="color:var(--red)">Villa: ${escapeHtml(err.message||String(err))}</div>`;
      $status.textContent = '';
    }
  }

  $q.addEventListener('input', e => {
    qVal = e.target.value.trim();
    if(debounce) clearTimeout(debounce);
    debounce = setTimeout(load, 250);
  });
  $acct.addEventListener('change', e => { acctVal = e.target.value; load(); });
  document.querySelectorAll('.inbox-controls .chip[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      filter = btn.dataset.filter;
      setActiveChip(btn);
      load();
    });
  });
  document.getElementById('inbox-refresh').addEventListener('click', load);

  load();
}
//§ tvResolve
// 19.10.2026 (Agnar sendi mynd: allar súlur og legend-kassar svartir): Chart.js teiknar á <canvas> og skilur
// EKKI var(--red) — ógildur litur verður svartur. DOM-stikurnar (starfsmenn) héldu lit því vafrinn leysir var()
// þar. Leysum breyturnar úr :root við hverja teikningu (þemað getur breyst) og skilum gildi sem canvas skilur.
function tvResolve(v){
  const m = /^var\((--[\w-]+)\)$/.exec(String(v || '').trim()); if (!m) return v;
  const c = getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim();
  return c || '#888888';
}
//§ tvAlpha
// Gegnsæ útgáfa fyrir fyllingu undir línu: #rrggbb → #rrggbb20, annars rgba() úr rgb().
function tvAlpha(c, hex2){
  c = tvResolve(c); if (/^#[0-9a-f]{6}$/i.test(c)) return c + hex2;
  const m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/i.exec(c); return m ? `rgba(${m[1]},${m[2]},${m[3]},${parseInt(hex2,16)/255})` : c;
}
//§ tvDestroyCharts
function tvDestroyCharts(){
  for (const k in _tvCharts) { try { _tvCharts[k].destroy(); } catch(e){} }
  _tvCharts = {};
}
//§ tvFormatHours

function tvFormatHours(h){
  if (h == null) return '—';
  return h >= 1000 ? Math.round(h).toLocaleString('is-IS') : (Math.round(h*10)/10).toLocaleString('is-IS');
}
//§ tvFormatTimestamp
function tvFormatTimestamp(iso){
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toLocaleString('is-IS', {dateStyle:'medium', timeStyle:'short'});
  } catch(e){ return iso; }
}
//§ tvSia

// ---------- Tímavera master-yfirlit (10.12.2026) ----------
// Agnar 10.12: „heildar Tímavera master yfirlit, að ég geti bara flett á milli verka, séð heild, hvað er sent fyrir".
// Öll verk ársins í einu: tímar (Tímavera) × það sem er sent (Payday + bankinn úr Bókhaldi), drög per mánuð.
// Gögn: GET /api/verkkaupar?timavera_master=1&ar= (reiknað á þjóni, aðeins lestur). Sjálfstætt: eigin CSS, eigið skyndiminni.
// Síur Tímaveru-síðunnar (13.12.2026, plans/004): flokkar úr js/tima-flokkar.js + starfsmaður. Vistað í state.ui → eins á öllum vélum.
function tvSia(){
  state.ui = state.ui || {};
  const s = state.ui.timavera_sia && typeof state.ui.timavera_sia === 'object' ? state.ui.timavera_sia : {};
  const leyfd = window.BhTimaFlokkar ? window.BhTimaFlokkar.ROD : [];
  return { flokkar: Array.isArray(s.flokkar) ? s.flokkar.filter(k => leyfd.includes(k)) : [], starfsmadur: typeof s.starfsmadur === 'string' ? s.starfsmadur : '' };
}
//§ renderSpurningar

function renderSpurningar(t){
  $view.innerHTML = `
    <div class="sp-wrap">
      <div class="sp-header">
        <div>
          <h1 class="sp-h1">Spurningar & Verkefni</h1>
          <div class="sp-sub" id="sp-meta">Sækir…</div>
        </div>
        <div class="sp-controls">
          <button id="sp-refresh" class="tv-btn" type="button">
            <span class="tv-refresh-icon">↻</span> Sækja
          </button>
        </div>
      </div>

      <div class="tv-kpis sp-kpis">
        <div class="tv-kpi sp-kpi-new"><div class="tv-kpi-l">Nýjar</div><div class="tv-kpi-v" id="sp-k-new">—</div><div class="tv-kpi-x">þurfa svar</div></div>
        <div class="tv-kpi"><div class="tv-kpi-l">Í vinnslu</div><div class="tv-kpi-v" id="sp-k-prog">—</div><div class="tv-kpi-x">í gangi</div></div>
        <div class="tv-kpi sp-kpi-high"><div class="tv-kpi-l">Hátt forgangur</div><div class="tv-kpi-v" id="sp-k-high">—</div><div class="tv-kpi-x">opnar + í vinnslu</div></div>
        <div class="tv-kpi sp-kpi-done"><div class="tv-kpi-l">Svarað</div><div class="tv-kpi-v" id="sp-k-done">—</div><div class="tv-kpi-x">klárað</div></div>
      </div>

      <div class="tv-card">
        <div class="ws-filter-bar">
          <input type="search" id="sp-q" placeholder="Leita í spurningum (sendandi, efni, snippet)..." />
          <div class="ws-chips" id="sp-chips"></div>
        </div>
      </div>

      <div id="sp-list" class="sp-list"></div>
    </div>
  `;
  bindEditButtons();

  const $refresh = document.getElementById('sp-refresh');
  const $q = document.getElementById('sp-q');
  const $chips = document.getElementById('sp-chips');
  let filterStatus = 'open';
  let qVal = '';
  let debounce;
  let lastData = null;

  function renderChips(counts){
    const opts = [
      ['open',         `Opnar`,           (counts.new||0)+(counts.in_progress||0)],
      ['new',          'Nýjar',           counts.new||0],
      ['in_progress',  'Í vinnslu',       counts.in_progress||0],
      ['snoozed',      'Frestaðar',       counts.snoozed||0],
      ['answered',     'Svarað',          counts.answered||0],
      ['dismissed',    'Frávísað',        counts.dismissed||0],
      ['all',          'Allt',            counts.total||0],
    ];
    $chips.innerHTML = opts.map(([id,label,n]) => `
      <button class="chip ${filterStatus===id?'active':''}" data-filter="${id}">${escapeHtml(label)} <span class="chip-n">${n}</span></button>
    `).join('');
    $chips.querySelectorAll('button[data-filter]').forEach(b => b.addEventListener('click', () => {
      filterStatus = b.dataset.filter;
      load();
    }));
  }

  function formatWhen(iso){
    if (!iso) return '';
    try {
      const d = new Date(iso);
      const now = new Date();
      const sameDay = d.toDateString() === now.toDateString();
      if (sameDay) return d.toLocaleTimeString('is-IS', {hour:'2-digit', minute:'2-digit'});
      return d.toLocaleDateString('is-IS', {month:'short', day:'numeric'}) + ' ' + d.toLocaleTimeString('is-IS', {hour:'2-digit', minute:'2-digit'});
    } catch(e){ return ''; }
  }

  async function updateAction(email_id, patch){
    await fetch('/api/email-tasks', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ email_id, ...patch }),
    });
  }

  function renderList(rows){
    const $list = document.getElementById('sp-list');
    if (!rows.length) { $list.innerHTML = '<div class="empty">Engar spurningar í þessum flokki.</div>'; return; }
    $list.innerHTML = rows.map(r => {
      const st = SP_STATUS[r.status] || SP_STATUS.new;
      const pr = SP_PRIORITY[r.priority] || SP_PRIORITY.normal;
      const sender = r.sender_name || r.sender_email || '(ókunn.)';
      return `
        <div class="sp-card ${st.cls}" data-email-id="${r.id}">
          <div class="sp-card-head">
            <span class="sp-status-pill ${st.cls}" data-action="cycle-status" title="Smelltu til að breyta">
              <span class="sp-icon">${st.icon}</span> ${escapeHtml(st.label)}
            </span>
            <span class="sp-pri-pill ${pr.cls}" data-action="cycle-priority" title="Smelltu til að breyta forgang">
              ${escapeHtml(pr.label)}
            </span>
            <span class="sp-sender">${escapeHtml(sender)}</span>
            <span class="sp-account">${escapeHtml(r.account||'')}</span>
            <span class="sp-when">${escapeHtml(formatWhen(r.received_at))}</span>
          </div>
          <div class="sp-subject">${escapeHtml(r.subject||'(engin efnislína)')}</div>
          <div class="sp-snippet">${escapeHtml(r.snippet||'')}</div>
          <div class="sp-actions">
            <button class="sp-act-btn" data-action="answered">✓ Svarað</button>
            <button class="sp-act-btn" data-action="in_progress">⋯ Í vinnslu</button>
            <button class="sp-act-btn" data-action="snoozed">⏸ Fresta</button>
            <button class="sp-act-btn" data-action="dismissed">× Vísa frá</button>
            <button class="sp-act-btn sp-act-add-note" data-action="add-note">📝 Athugasemd</button>
          </div>
          ${r.notes ? `<div class="sp-notes">📝 ${escapeHtml(r.notes)}</div>` : ''}
          ${r.linked_worksite ? `<div class="sp-linked">🏗 Verkstaður: ${escapeHtml(r.linked_worksite)}</div>` : ''}
        </div>`;
    }).join('');

    // Wire interactions
    const STATUS_CYCLE = ['new','in_progress','answered','dismissed','snoozed'];
    const PRIORITY_CYCLE = ['normal','high','low'];

    $list.querySelectorAll('[data-action="cycle-status"]').forEach(el => el.addEventListener('click', async e => {
      const card = e.target.closest('.sp-card');
      const id = parseInt(card.dataset.emailId, 10);
      const row = lastData.rows.find(r => r.id === id);
      const next = STATUS_CYCLE[(STATUS_CYCLE.indexOf(row.status)+1) % STATUS_CYCLE.length];
      await updateAction(id, { status: next });
      await load();
    }));
    $list.querySelectorAll('[data-action="cycle-priority"]').forEach(el => el.addEventListener('click', async e => {
      const card = e.target.closest('.sp-card');
      const id = parseInt(card.dataset.emailId, 10);
      const row = lastData.rows.find(r => r.id === id);
      const next = PRIORITY_CYCLE[(PRIORITY_CYCLE.indexOf(row.priority)+1) % PRIORITY_CYCLE.length];
      await updateAction(id, { priority: next });
      await load();
    }));
    $list.querySelectorAll('.sp-act-btn').forEach(btn => btn.addEventListener('click', async e => {
      const card = e.target.closest('.sp-card');
      const id = parseInt(card.dataset.emailId, 10);
      const action = btn.dataset.action;
      if (action === 'add-note') {
        const row = lastData.rows.find(r => r.id === id);
        const note = prompt('Athugasemd:', row.notes || '');
        if (note === null) return;
        await updateAction(id, { notes: note.trim() || null });
      } else {
        // Status shortcuts
        await updateAction(id, { status: action });
      }
      await load();
    }));
  }

  async function load(){
    const $spm = document.getElementById('sp-meta');
    const farinn = () => !$spm || !$spm.isConnected;   // 16.12.2026 (villa #8): notandinn fór meðan beðið var
    $spm.textContent = 'Sækir…';
    $refresh.disabled = true; $refresh.classList.add('loading');
    try {
      const params = new URLSearchParams({ status: filterStatus, limit: '200' });
      if (qVal) params.set('q', qVal);
      const r = await fetch('/api/email-tasks?' + params.toString());
      if (farinn()) return;
      if (!r.ok) {
        const e = await r.json().catch(()=>({error:'Villa'}));
        if (farinn()) return;
        document.getElementById('sp-meta').innerHTML = `<span style="color:var(--red)">${escapeHtml(e.error||'HTTP '+r.status)}</span>`;
        return;
      }
      lastData = await r.json();
      if (farinn()) return;
      const c = lastData.counts;
      document.getElementById('sp-k-new').textContent  = c.new||0;
      document.getElementById('sp-k-prog').textContent = c.in_progress||0;
      document.getElementById('sp-k-high').textContent = c.high_priority||0;
      document.getElementById('sp-k-done').textContent = c.answered||0;
      document.getElementById('sp-meta').textContent = `${lastData.count} sýnd · ${lastData.total} alls`;
      renderChips(c);
      renderList(lastData.rows);
    } finally {
      $refresh.disabled = false; $refresh.classList.remove('loading');
    }
  }

  $refresh.addEventListener('click', load);
  $q.addEventListener('input', e => {
    qVal = e.target.value.trim();
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(load, 250);
  });

  load();
}
//§ rgRateFor
function rgRateFor(project, monthly){
  // 1. Prefer rates from the pricing_guide table (live, editable per worksite)
  const pg = (window.__rgPricingGuide || {})[project];
  const drog = (window.__rgDrog || []).filter(d => d.worksite_name === project);
  // 2. Síðustu drög verksins, svo sjálfgefið (js/taxtar.js) — eldri verk utan Verðskrár halda sínum taxta
  if(window.BhTaxtar && ((pg && (pg.dagvinna_rate || pg.eftirvinna_rate)) || drog.length || monthly)){
    const t = BhTaxtar.fyrir(pg, drog, Object.keys(monthly || {}).filter(m => monthly[m] > 0)); return { dv: t.dv, ev: t.ev };
  }
  // 3. Fall back to the hardcoded map (only used until pricing_guide is loaded)
  return RG_RATES[project] || { dv: RG_DEFAULT_RATE_DV, ev: RG_DEFAULT_RATE_EV };
}
//§ loadDataSources

async function loadDataSources(){
  const $el = document.getElementById('rg-sources');
  if (!$el) return;
  try{
    const r = await fetch('/api/data-sources-status');
    if(!r.ok) throw new Error('HTTP '+r.status);
    const { sources } = await r.json();
    const statusColor = s => s==='fresh'?'var(--green)' : s==='aging'?'var(--red-dark)' : s==='stale'?'var(--red-dark)' : '#777';
    const statusLabel = s => s==='fresh'?'FERSKT' : s==='aging'?'ELDIST' : s==='stale'?'LIÐINN' : '?';
    $el.innerHTML = `
      <div class="rg-sources-head">
        <div>
          <div class="rg-sources-title">📊 Gögn í kerfinu</div>
          <div class="rg-sources-sub">Hve gömul eru gögnin? Smelltu á 📥 hjá uppruna til að sjá hvaða skrá á að uppfæra.</div>
        </div>
        <button type="button" class="rg-tool" id="rg-sources-refresh" title="Endurnýja allar gagnasíður">↻ Endurnýja</button>
      </div>
      <div class="rg-sources-grid">
        ${sources.map(s => `
          <div class="rg-source" title="${escapeAttr(s.file_hint||'')}">
            <div class="rg-source-head">
              <span class="rg-source-icon">${s.icon}</span>
              <span class="rg-source-label">${escapeHtml(s.label)}</span>
              <span class="rg-source-pill" style="background:${statusColor(s.status)}22;color:${statusColor(s.status)}">${statusLabel(s.status)}</span>
            </div>
            <div class="rg-source-meta">
              ${s.last_import
                ? `${s.age_days != null ? (s.age_days === 0 ? 'Í dag' : s.age_days + ' dagar síðan') : '?'} · ${(s.count==null?'?':s.count.toLocaleString('is-IS'))} færslur`
                : '<em>engin gögn enn</em>'}
            </div>
            <div class="rg-source-file">📥 ${escapeHtml(s.file_hint||'—')}</div>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('rg-sources-refresh').onclick = () => {
      clearDataCache();
      // Re-fire the page's main load + side panels
      if (typeof load === 'function') load();
      else { state.ui.activeTab = 'reikningar'; save(); render(); }
      loadDataSources();
      loadForecast();
    };
  }catch(e){
    $el.innerHTML = `<div class="vs-empty">Gat ekki sótt gagnasamantekt: ${escapeHtml(e.message||'')}</div>`;
  }
}
//§ loadForecast

async function loadForecast(){
  try{
    const r = await fetch('/api/invoice-drafts?status=overdue,draft');
    if(!r.ok) return;
    const { rows, summary } = await r.json();
    const fmt = n => Math.round(n||0).toLocaleString('is-IS');
    const set = (id, v) => { const el = document.getElementById(id); if(el) el.textContent = v; };
    const overdue = (summary.by_status||{}).overdue || 0;
    const draft   = (summary.by_status||{}).draft   || 0;
    const nOver   = rows.filter(r => r.status==='overdue').length;
    const nDraft  = rows.filter(r => r.status==='draft').length;
    const hrsOver = rows.filter(r => r.status==='overdue').reduce((a,r) => a + Number(r.hours_dagvinna||0), 0);
    const hrsDr   = rows.filter(r => r.status==='draft').reduce((a,r) => a + Number(r.hours_dagvinna||0), 0);
    set('rg-fc-overdue-v', fmt(overdue));
    set('rg-fc-overdue-n', `${nOver} línur · ${hrsOver.toFixed(0)} klst`);
    set('rg-fc-draft-v',   fmt(draft));
    set('rg-fc-draft-n',   `${nDraft} línur · ${hrsDr.toFixed(0)} klst`);
    set('rg-fc-total-v',   fmt(overdue + draft));

    // Build breakdown list with the math for each line
    const $list = document.getElementById('rg-forecast-list');
    if($list){
      $list.innerHTML = rows.slice(0, 30).map(r => {
        const hrs = Number(r.hours_dagvinna || 0);
        const rate = Number(r.rate_dagvinna || 0);
        const dvAmt = hrs * rate;
        const sma = Number(r.smahlutagjald || 0);
        const net = Number(r.net_an_vsk || 0);
        const vsk = Number(r.vsk_amount || 0);
        const total = Number(r.total_m_vsk || 0);
        const tagCls = r.status === 'overdue' ? 'rg-fc-tag-over' : 'rg-fc-tag-draft';
        const tagLabel = r.status === 'overdue' ? 'YFIR GJALDDAGA' : 'DRÖG';
        return `
          <details class="rg-fc-item">
            <summary>
              <span class="rg-fc-tag ${tagCls}">${tagLabel}</span>
              <span class="rg-fc-item-name">${escapeHtml(r.worksite_name)}</span>
              <span class="rg-fc-item-cust">${escapeHtml(r.customer_name || '—')}</span>
              <span class="rg-fc-item-month">${monthLabelStatic(r.work_month)}</span>
              <span class="rg-fc-item-hrs">${hrs.toFixed(1)} klst</span>
              <span class="rg-fc-item-amt">${fmt(total)} kr</span>
            </summary>
            <div class="rg-fc-math">
              <div class="rg-fc-math-line"><span>Tímavera klst (dagvinna)</span><span>${hrs.toFixed(2)} klst</span></div>
              <div class="rg-fc-math-line"><span>Verðtaxti</span><span>× ${fmt(rate)} kr/klst</span></div>
              <div class="rg-fc-math-line rg-fc-math-eq"><span>= Dagvinna</span><span>${fmt(dvAmt)} kr</span></div>
              <div class="rg-fc-math-line"><span>+ Smáhlutagjald (137 × ${hrs.toFixed(1)})</span><span>+ ${fmt(sma)} kr</span></div>
              <div class="rg-fc-math-line"><span>+ Akstur</span><span class="rg-fc-math-todo">— (handvirkt)</span></div>
              <div class="rg-fc-math-line"><span>+ Efni (Redder)</span><span class="rg-fc-math-todo">— (handvirkt)</span></div>
              <div class="rg-fc-math-line rg-fc-math-sub"><span>= Samtals án vsk</span><span>${fmt(net)} kr</span></div>
              <div class="rg-fc-math-line"><span>+ 24% VSK</span><span>+ ${fmt(vsk)} kr</span></div>
              <div class="rg-fc-math-line rg-fc-math-total"><span>= Samtals m. vsk (forecast)</span><span>${fmt(total)} kr</span></div>
              ${r.notes ? `<div class="rg-fc-math-note">${escapeHtml(r.notes)}</div>` : ''}
            </div>
          </details>`;
      }).join('') + (rows.length > 30 ? `<div class="rg-fc-more">+ ${rows.length - 30} fleiri línur — sjá invoice_drafts töflu</div>` : '');
    }
  }catch(e){
    const el = document.getElementById('rg-fc-total-v');
    if(el) el.textContent = 'villa';
  }
}
//§ rgOpenCalculator

/* ====================== REIKNINGAGERÐ — invoice calculator modal ====================== */
function rgOpenCalculator(project, allSites, months){
  const w = allSites.find(s => s.project === project);
  if(!w){ alert('Engin gögn fyrir verkstað: '+project); return; }

  // Default to the most recent month that has hours but no invoice — else
  // the latest month in window.
  const rgInvByMonth = (invs) => {
    const out = {};
    for(const inv of (invs||[])){
      if(!inv.gjalddagi) continue;
      const ym = String(inv.gjalddagi).slice(0,7);
      out[ym] = true;
    }
    return out;
  };
  const invByMonth = rgInvByMonth(w.invoices);
  let defaultMonth = months[months.length-1];
  for(let i = months.length-1; i >= 0; i--){
    const ym = months[i];
    const hr = (w.monthly||{})[ym] || 0;
    if(hr > 0 && !invByMonth[ym]) { defaultMonth = ym; break; }
  }
  const rates = rgRateFor(project, w.monthly);
  const fmt = n => Math.round(n||0).toLocaleString('is-IS');

  const html = `
    <div class="rg-calc-wrap">
      <div class="rg-calc-head">
        <div>
          <div class="rg-calc-title">Reikna næsta reikning</div>
          <div class="rg-calc-sub">${escapeHtml(project)} · viðskiptavinur ${escapeHtml((w.mapped_customers||[])[0]||'—')}</div>
        </div>
        <button type="button" class="rg-calc-close" id="rg-calc-close">✕</button>
      </div>

      <div class="rg-calc-row">
        <label>Mánuður
          <select id="rg-calc-month">
            ${months.map(ym => `<option value="${ym}" ${ym===defaultMonth?'selected':''}>${monthLabelStatic(ym)}</option>`).join('')}
          </select>
        </label>
        <div class="rg-calc-hours-display">
          Tímavera klst: <strong id="rg-calc-hours-total">—</strong>
        </div>
      </div>

      <table class="rg-calc-table">
        <tr>
          <td>Dagvinna</td>
          <td><input type="number" id="rg-calc-dv-rate" value="${rates.dv}" step="50"> kr/klst</td>
          <td>×</td>
          <td><input type="number" id="rg-calc-dv-hours" value="0" step="0.5"> klst</td>
          <td class="rg-calc-amt" id="rg-calc-dv-amt">0</td>
        </tr>
        <tr>
          <td>Yfirvinna</td>
          <td><input type="number" id="rg-calc-ev-rate" value="${rates.ev}" step="50"> kr/klst</td>
          <td>×</td>
          <td><input type="number" id="rg-calc-ev-hours" value="0" step="0.5"> klst</td>
          <td class="rg-calc-amt" id="rg-calc-ev-amt">0</td>
        </tr>
        <tr>
          <td>Akstur — km</td>
          <td>${RG_AKSTUR_KM_RATE.toLocaleString('is-IS')} kr/km</td>
          <td>×</td>
          <td><input type="number" id="rg-calc-km" value="0" step="10"> km</td>
          <td class="rg-calc-amt" id="rg-calc-km-amt">0</td>
        </tr>
        <tr>
          <td>Akstur — ferðir</td>
          <td>${RG_AKSTUR_FERD_RATE.toLocaleString('is-IS')} kr/ferð</td>
          <td>×</td>
          <td><input type="number" id="rg-calc-ferd" value="0" step="1"> ferðir</td>
          <td class="rg-calc-amt" id="rg-calc-ferd-amt">0</td>
        </tr>
        <tr>
          <td>Smáhlutagjald</td>
          <td>${RG_SMAHLUTAGJALD} kr/klst (dv+ev)</td>
          <td>×</td>
          <td><span id="rg-calc-sma-mult">0</span> klst</td>
          <td class="rg-calc-amt" id="rg-calc-sma-amt">0</td>
        </tr>
        <tr>
          <td>Staðfesting brunaþéttinga</td>
          <td>${RG_STADFESTING.toLocaleString('is-IS')} kr</td>
          <td colspan="2"><label><input type="checkbox" id="rg-calc-stadf"> innifalið</label></td>
          <td class="rg-calc-amt" id="rg-calc-stadf-amt">0</td>
        </tr>
        <tr>
          <td colspan="4">Efni (handfylla — kemur í v2)</td>
          <td><input type="number" id="rg-calc-efni" value="0" step="100"></td>
        </tr>
        <tr class="rg-calc-sub-row">
          <td colspan="4">Samtals án vsk</td>
          <td class="rg-calc-amt" id="rg-calc-net">0</td>
        </tr>
        <tr>
          <td colspan="4">VSK (${RG_VSK_PCT}%)</td>
          <td class="rg-calc-amt" id="rg-calc-vsk">0</td>
        </tr>
        <tr class="rg-calc-total-row">
          <td colspan="4">Samtals m. vsk</td>
          <td class="rg-calc-amt" id="rg-calc-total">0</td>
        </tr>
      </table>

      <div class="rg-calc-actions">
        <button type="button" class="rg-tool" id="rg-calc-copy-total" title="Afrita upphæð m. vsk">📋 Afrita upphæð</button>
        <button type="button" class="rg-tool" id="rg-calc-copy-all" title="Afrita allar línur">📋 Afrita allt</button>
        <a class="rg-tool" href="${RG_PAYDAY_URL}" target="_blank" rel="noopener">💳 Opna Payday</a>
      </div>
      <div class="rg-calc-hint">Tímavera klst koma sjálfkrafa fyrir valinn mánuð. Skipting milli dagvinnu/eftirvinnu er handvirk — flest verkefni eru bara dagvinna.</div>
    </div>
  `;
  openModal(html);

  // helpers
  const $ = id => document.getElementById(id);
  const num = id => Number($(id).value) || 0;
  const setAmt = (id, v) => $(id).textContent = fmt(v);

  function recompute(){
    const dv = num('rg-calc-dv-rate') * num('rg-calc-dv-hours');
    const ev = num('rg-calc-ev-rate') * num('rg-calc-ev-hours');
    const km = RG_AKSTUR_KM_RATE * num('rg-calc-km');
    const fr = RG_AKSTUR_FERD_RATE * num('rg-calc-ferd');
    const smaMult = num('rg-calc-dv-hours') + num('rg-calc-ev-hours');  // dagvinna + yfirvinna
    const sma = RG_SMAHLUTAGJALD * smaMult;
    const stadf = $('rg-calc-stadf').checked ? RG_STADFESTING : 0;
    const efni = num('rg-calc-efni');
    const net  = dv + ev + km + fr + sma + stadf + efni;
    const vsk  = Math.round(net * RG_VSK_PCT / 100);
    const total = net + vsk;
    setAmt('rg-calc-dv-amt', dv);
    setAmt('rg-calc-ev-amt', ev);
    setAmt('rg-calc-km-amt', km);
    setAmt('rg-calc-ferd-amt', fr);
    setAmt('rg-calc-sma-amt', sma);
    setAmt('rg-calc-stadf-amt', stadf);
    setAmt('rg-calc-net', net);
    setAmt('rg-calc-vsk', vsk);
    setAmt('rg-calc-total', total);
    $('rg-calc-sma-mult').textContent = smaMult.toFixed(1);
  }

  function loadMonth(){
    const ym = $('rg-calc-month').value;
    const hr = (w.monthly||{})[ym] || 0;
    $('rg-calc-hours-total').textContent = hr.toFixed(1) + ' klst';
    // Default: put all hours into dagvinna; user can split if needed
    $('rg-calc-dv-hours').value = hr.toFixed(2);
    $('rg-calc-ev-hours').value = 0;
    recompute();
  }

  $('rg-calc-month').onchange = loadMonth;
  ['rg-calc-dv-rate','rg-calc-dv-hours','rg-calc-ev-rate','rg-calc-ev-hours',
   'rg-calc-km','rg-calc-ferd','rg-calc-efni'].forEach(id => {
    $(id).oninput = recompute;
  });
  $('rg-calc-stadf').onchange = recompute;
  $('rg-calc-close').onclick = closeModal;
  $('rg-calc-copy-total').onclick = () => {
    const t = $('rg-calc-total').textContent;
    navigator.clipboard.writeText(t).then(() => {
      $('rg-calc-copy-total').textContent = '✓ Afritað';
      setTimeout(() => $('rg-calc-copy-total').textContent = '📋 Afrita upphæð', 1500);
    });
  };
  $('rg-calc-copy-all').onclick = () => {
    const ym = $('rg-calc-month').value;
    const lines = [
      `${project} — ${monthLabelStatic(ym)}`,
      `Dagvinna ${num('rg-calc-dv-hours').toFixed(1)} klst × ${fmt(num('rg-calc-dv-rate'))} = ${$('rg-calc-dv-amt').textContent}`,
      `Yfirvinna ${num('rg-calc-ev-hours').toFixed(1)} klst × ${fmt(num('rg-calc-ev-rate'))} = ${$('rg-calc-ev-amt').textContent}`,
      `Akstur km ${num('rg-calc-km')} = ${$('rg-calc-km-amt').textContent}`,
      `Akstur ferðir ${num('rg-calc-ferd')} = ${$('rg-calc-ferd-amt').textContent}`,
      `Smáhlutagjald = ${$('rg-calc-sma-amt').textContent}`,
      `Staðfesting = ${$('rg-calc-stadf-amt').textContent}`,
      `Efni = ${$('rg-calc-efni').value}`,
      `Samtals án vsk = ${$('rg-calc-net').textContent}`,
      `VSK ${RG_VSK_PCT}% = ${$('rg-calc-vsk').textContent}`,
      `Samtals m. vsk = ${$('rg-calc-total').textContent}`,
    ].join('\n');
    navigator.clipboard.writeText(lines).then(() => {
      $('rg-calc-copy-all').textContent = '✓ Afritað';
      setTimeout(() => $('rg-calc-copy-all').textContent = '📋 Afrita allt', 1500);
    });
  };

  loadMonth();
}
//§ monthLabelStatic
// Static month-label helper for use outside the closure
function monthLabelStatic(ym){
  const names = ['Jan','Feb','Mar','Apr','Maí','Jún','Júl','Ágú','Sep','Okt','Nóv','Des'];
  if(!/^\d{4}-\d{2}/.test(String(ym||''))) return String(ym||'');   // „(óþekkt)" o.þ.h. — ekki „undefined þekkt)" (08.10.2026)
  const [y,m] = ym.split('-');
  return `${names[parseInt(m,10)-1]} ${y.slice(2)}`;
}
//§ monthLabelFull
// Fullt mánaðarnafn + 4 stafa ár fyrir skráarnöfn: '2026-07' → 'Júlí 2026'.
function monthLabelFull(ym){
  const names = ['Janúar','Febrúar','Mars','Apríl','Maí','Júní','Júlí','Ágúst','September','Október','Nóvember','Desember'];
  const [y,m] = String(ym||'').split('-');
  const n = names[parseInt(m,10)-1];
  return n ? `${n} ${y}` : String(ym||'');
}
//§ simplifyRedderName

/* ====================== EFNI EDITOR (Redder line items for one worksite/month) ====================== */
// Simplify the raw Redder product text into a clean Eldvarnar-name for display.
// Unknown materials keep their original name so nothing is lost.
function simplifyRedderName(raw){
  const n = String(raw||'').toLowerCase();
  if(/silikon|silicon/.test(n))                           return 'Eldvarnar silikon';
  if(/h[áa]þe?n+slu|h[áa]þ.*k[íi]tti/.test(n))            return 'Eldvarnar háþennslukítti';
  if(/akr[íi]l/.test(n))                                   return 'Eldvarnar akríl';
  if(/þéttull|thettull|steinull/.test(n))                 return 'Eldvarnar þéttull';
  if(/m[áa]lning/.test(n))                                 return 'Eldvarnar málning';
  if(/r[úu]lla/.test(n))                                   return 'Eldvarnar rúlla';
  return raw || '';
}
//§ bhWorksiteNames
async function bhWorksiteNames(){
  if(window.__bhWsNames) return window.__bhWsNames;
  try{
    const r = await fetch('/api/worksites?year=combined');
    const j = r.ok ? await r.json() : { worksites: [] };
    window.__bhWsNames = [...new Set((j.worksites||[]).map(w=>w.project).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'is'));
  }catch(_){ window.__bhWsNames = []; }
  return window.__bhWsNames;
}
//§ grOpenWorksite

// Opna Gerð Reikninga (Efnislisti-ritil) fyrir tiltekinn verkstað/mánuð — notað
// af Kröfu yfirlit Ósendar-hnöppunum (state hér = global app state, ekki kröfu-view).
function grOpenWorksite(worksite, month){
  window.__grPendingOpen = worksite;
  state.ui = state.ui || {};
  // Muna hvaðan Efnislistinn var opnaður svo „Loka"/„×" skili notandanum til baka
  // (t.d. á Kröfu yfirlit) í stað þess að skilja hann eftir á Gerð Reikninga.
  // grOpenWorksite er AÐEINS kallað af Kröfu yfirlit „📄 Efnisl."-hnappinum.
  if(state.ui.activeTab && state.ui.activeTab !== 'gerdreikninga') state.ui.grReturnTo = state.ui.activeTab;
  if(month && /^\d{4}-\d{2}$/.test(month)){ state.ui.gr_month = month; window.__grPendingMonth = month; }   // sérgluggar (NLSH/Heklureitur) opna nákvæmlega þann mánuð
  // Hleðslu-yfirlag strax svo Gerð Reikninga-listinn blikki EKKI áður en ritillinn
  // opnast (sama yfirlag og djúptengingin notar; fjarlægt í pending-open hooknum í load()).
  try{
    if(!document.getElementById('gr-deep-wait')){
      const ov = document.createElement('div');
      ov.id = 'gr-deep-wait';
      ov.style.cssText = 'position:fixed;inset:0;z-index:8999;background:rgba(248,250,252,.97);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font-weight:700;font-size:16px;color:var(--ink-2)';
      ov.innerHTML = '<style>@keyframes grdwspin{to{transform:rotate(360deg)}}</style>'
        + '<div style="width:36px;height:36px;border-radius:50%;border:4px solid var(--edge);border-top-color:var(--ink);animation:grdwspin .8s linear infinite"></div>'
        + '<div>Sæki Efnislista…</div>'
        + '<div style="font-size:13px;font-weight:400;color:var(--muted)">'+escapeHtml(worksite||'')+(month?' · '+escapeHtml(month):'')+'</div>';
      document.body.appendChild(ov);
      setTimeout(()=>{ document.getElementById('gr-deep-wait')?.remove(); }, 20000);
    }
  }catch(_){}
  state.ui.activeTab = 'gerdreikninga';
  save(); render();
}
//§ matchVerdskra
function matchVerdskra(label){
  const n = grNorm(label);
  if(!n) return null;
  // 1) Unsized-material aliases first (akríl, þéttull, háþennslukítti, …).
  for(const a of GR_REDDER_ALIASES){
    if(a.test(n)){ const it = GR_FLAT.find(x=>x.label===a.label); if(it) return it; }
  }
  // 2) Size-aware token match — mm only constrains genuinely sized Verðskrá items.
  const mm = (n.match(/(\d{2,3})\s*mm/)||[])[1] || null;
  let best=null, bestScore=0;
  for(const it of GR_FLAT){
    const ni = grNorm(it.label);
    const sized = grIsSized(it.label);
    const itMm = (ni.match(/(\d{2,3})\s*mm/)||[])[1] || null;
    if(sized){ if(!mm || mm !== itMm) continue; }    // sized items require an exact mm match
    const toks = ni.split(' ').filter(t=>t.length>2 && !/^\d+$/.test(t) && !/mm$/.test(t));
    if(!toks.length) continue;
    let hit=0; for(const t of toks) if(n.includes(t)) hit++;
    let score = hit/toks.length;
    if(sized && mm===itMm) score += 0.5;             // matched size is a strong signal
    if(score>bestScore){ bestScore=score; best=it; }
  }
  return bestScore>=0.6 ? best : null;
}
//§ slProfilUrl
// ── Drög-stöð — sameiginlegt innhólf reikningspunkta (Slökkvitæki + Brunahólf) ──
// Agnar 04.-05.09.2026: „draft invoice station … notes, hints, clues … I can adjust,
// confirm some parts over time, then send". Þrjár reglur sem viðmótið stendur á:
//  1. Punktur tapast aldrei — skráður STRAX, biðröð í localStorage ef netið dettur út.
//  2. Gervigreindin leggur til (✨), skrifar aldrei; aðeins ✓ Agnars skrifar í drögin.
//  3. Gátlistinn er reiknaður úr því sem er til (invoice_drafts, skjöl, greiðandi …).
// Slökkvitæki-appið fellir flipann inn með /?embed=1#drogstod (sama og Fjármál gerir).
// 🏢 Fyrirtækjaprófíll Slökkvitækis (Agnar 06.09.2026: „linkaðu fyrirtækin inn á fyrirtækjaprófílinn").
// Inni í appi (?embed=1 í Fjármál/Boss) færist foreldrið á #companies/<id> (pappi 357 þar opnar prófílinn án
// endurhleðslu); í vafra opnast appið í nýjum flipa.
function slProfilUrl(id){ return 'https://slokkvitaeki.netlify.app/#company/' + id; }
//§ slOpnaProfil
function slOpnaProfil(id){
  const url = slProfilUrl(id);
  if (window.top !== window) {
    try { window.top.location.hash = '#company/' + id; return; } catch(_){}   // sami uppruni (hub í hub)
    // annar uppruni (Fjármál/Boss-appið): postMessage → pappi 357 opnar prófílinn og svarar með ack;
    // komi ekkert svar (gamalt app / annað foreldri) → nýr flipi.
    let ok = false;
    const onAck = e => { const d = e.data || {}; if (d.type === 'slokk-open-company-ack' && String(d.id) === String(id)) { ok = true; window.removeEventListener('message', onAck); } };
    window.addEventListener('message', onAck);
    try { window.parent.postMessage({ type: 'slokk-open-company', id: Number(id) }, '*'); } catch(_){}
    setTimeout(() => { window.removeEventListener('message', onAck); if (!ok) window.open(url, '_blank', 'noopener'); }, 900);
    return;
  }
  window.open(url, '_blank', 'noopener');
}
//§ slProfilChip
function slProfilChip(id, txt){
  if (!id) return '';
  return '<a class="ds-chip" href="' + slProfilUrl(id) + '" data-profil="' + id + '" title="Opna fyrirtækjaprófílinn í Slökkvitæki-appinu" style="text-decoration:none">🏢 ' + (txt || 'Prófíll') + ' ↗</a>';
}
//§ tvmSaekjaNotur
async function tvmSaekjaNotur(){
  try{
    const r = await fetch('/api/app-state?key=maeting_notur', { cache:'no-store' });
    if(r.status === 404){ TVM_NOTUR = {}; return TVM_NOTUR; }
    if(!r.ok) throw new Error('HTTP '+r.status);
    const j = await r.json();
    TVM_NOTUR = (j && j.value && j.value.ui) ? j.value.ui : {};
  }catch(e){ console.warn('[mæting] sæki nótur', e); }
  return TVM_NOTUR;
}
//§ tvmVistaNotu
async function tvmVistaNotu(lykill, texti){
  const gildi = String(texti || '').trim();
  const r = await fetch('/api/app-state', {
    method:'POST', headers:{'content-type':'application/json'},
    // null tekur nótuna út úr röðinni; hub_state_merge sér um samrunann.
    body: JSON.stringify({ key:'maeting_notur', patch:{ ui:{ [lykill]: gildi || null } } })
  });
  if(!r.ok) throw new Error('HTTP '+r.status+' '+(await r.text()).slice(0,120));
  if(gildi) TVM_NOTUR[lykill] = gildi; else delete TVM_NOTUR[lykill];
  return true;
}
//§ renderAfkost

// ── Afköst — performance dashboard (verkefnalisti add5560a / ea76fd48) ──────
// 14-day work-order/workshop/inspection throughput, weekly sales by channel,
// 3-month macro trend vs the prior 3 months. Reads /api/afkost (aggregates
// solur/verkbeidnir/uttaeki server-side — no new tables).
async function renderAfkost(t){
  // 14.10.2026: síðan býr í js/afkost.js (Boss-útlit, endursmíðaðar heimildir — sjá
  // netlify/functions/afkost.js). Gamla útgáfan hér að neðan er varaleið ef skráin hleðst ekki.
  if(window.AfkostSida && typeof AfkostSida.render === 'function') return AfkostSida.render($view);
  const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtKr = n => (Math.round(Number(n)||0)).toLocaleString('is-IS').replace(/,/g,'.') + ' kr';
  const fmtDay = iso => { const d=new Date(iso+'T00:00:00'); return isNaN(d)?iso:(String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')); };
  const pct = (now,prev) => { if(!prev) return now?'+∞':'±0%'; const p=Math.round((now-prev)/prev*100); return (p>0?'+':'')+p+'%'; };

  $view.innerHTML = `
    <div style="max-width:1100px;margin:0 auto;padding:4px">
      <div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">AFKASTA-YFIRLIT · 14 DAGAR</div>
      <h1 style="margin:0 0 4px;font-family:var(--font-display);font-size:30px;font-weight:700;letter-spacing:.2px;color:var(--ink)">Afköst</h1>
      <div id="ak-meta" style="font-size:12px;color:var(--muted);margin-bottom:18px">Sækir…</div>
      <div id="ak-body"></div>
    </div>`;

  function barsHtml(rows, keys, title){
    const max = Math.max(1, ...rows.flatMap(r=>keys.map(k=>+r[k.key]||0)));
    return `<div style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin-bottom:16px">
      <div style="font-size:13px;font-weight:800;color:var(--ink);margin-bottom:12px">${esc(title)}</div>
      <div style="display:flex;align-items:flex-end;gap:6px;height:120px">
        ${rows.map(r => `
          <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0">
            <div style="flex:1;display:flex;align-items:flex-end;gap:2px;width:100%;justify-content:center">
              ${keys.map(k => `<div title="${esc(k.label)}: ${r[k.key]}" style="width:${Math.floor(60/keys.length)}%;height:${Math.max(2,(+r[k.key]||0)/max*100)}%;background:${k.color};border-radius:2px 2px 0 0"></div>`).join('')}
            </div>
            <div style="font-size:9.5px;color:var(--muted-2);white-space:nowrap">${esc(r._label)}</div>
          </div>`).join('')}
      </div>
      <div style="display:flex;gap:14px;margin-top:10px;flex-wrap:wrap">
        ${keys.map(k=>`<div style="display:flex;align-items:center;gap:5px;font-size:11px;color:var(--ink-2)"><span style="width:9px;height:9px;border-radius:2px;background:${k.color};display:inline-block"></span>${esc(k.label)}</div>`).join('')}
      </div>
    </div>`;
  }

  function card(label, value, sub){
    return `<div style="flex:1 1 180px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px">
      <div style="font-size:10.5px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.04em">${esc(label)}</div>
      <div style="font-size:22px;font-weight:800;color:var(--ink);margin-top:4px">${esc(value)}</div>
      ${sub?`<div style="font-size:11px;color:var(--muted-2);margin-top:2px">${esc(sub)}</div>`:''}
    </div>`;
  }

  try{
    const r = await fetch('/api/afkost', {cache:'no-store'});
    const d = await r.json();
    if(!r.ok || d.error) throw new Error(d.error || ('HTTP '+r.status));
    const meta = $view.querySelector('#ak-meta');
    if(meta) meta.textContent = 'Síðast sótt ' + new Date(d.generated_at).toLocaleString('is-IS');

    const m = d.macro3m || {};
    const p = m.prev_period || {};
    // 2026-08-06 (Agnar: "thought it was done" — samanburðurinn við fyrri 3
    // mánuði sýndi rugl eins og +∞% því verkbeidnir/solur eiga bara sögu
    // aftur til apríl/maí — fyrra 3-mánaða tímabilið er að mestu leyti FYRIR
    // að gögnin voru til, ekki raunverulegur samanburður). Bakendinn merkir
    // þetta núna (`prev_period_insufficient`) — sýnum þá skýringu í stað
    // villandi prósentu.
    const cmpSub = m.prev_period_insufficient
      ? 'Ekki nóg saga enn til samanburðar'
      : null;
    const cmp = (now, prev) => cmpSub || (pct(now, prev) + ' frá fyrri 3 mán');
    const body = $view.querySelector('#ak-body');
    body.innerHTML = `
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:18px">
        ${card('Innkomnar verkbeiðnir · 3 mán', m.verkbeidnir_in||0, cmp(m.verkbeidnir_in,p.verkbeidnir_in))}
        ${card('Verkbeiðnum lokið · 3 mán', m.verkbeidnir_done||0, cmp(m.verkbeidnir_done,p.verkbeidnir_done))}
        ${card('Úttektir/brunakerfi · 3 mán', m.uttektir||0, cmp(m.uttektir,p.uttektir))}
        ${card('Sala samtals · 3 mán', fmtKr(m.sala_kr), cmp(m.sala_kr,p.sala_kr))}
      </div>

      ${barsHtml((d.daily14||[]).map(x=>({...x, _label:fmtDay(x.date)})),
        [{key:'verkbeidnir_in',label:'Innkomið',color:'var(--blue-deep)'},{key:'verkbeidnir_done',label:'Klárað á verkstæði',color:'var(--green)'}],
        '🛠 Verkbeiðnir — síðustu 14 daga')}

      ${barsHtml((d.daily14||[]).map(x=>({...x, _label:fmtDay(x.date)})),
        [{key:'uttektir',label:'Úttektarskýrslur',color:'var(--red)'},{key:'taeki_i_uttektum',label:'Tæki skoðuð',color:'var(--gold-500)'}],
        '🧯 Úttektir í vettvangsþjónustu — síðustu 14 daga')}

      ${barsHtml((d.weekly_sales||[]).map(x=>({...x, _label:fmtDay(x.week_start)})),
        [{key:'i_verslun_count',label:'Í verslun (fjöldi)',color:'var(--blue-deep)'},{key:'i_thjonustuferdum_count',label:'Í þjónustuferðum (fjöldi)',color:'var(--blue-deep)'}],
        '💰 Sölur eftir sölurás — vikulega, síðustu ~3 mánuði')}

      <div style="font-size:11px;color:var(--muted-2);margin-top:4px">
        "Í verslun" = sölur með uppruna <code>pos</code> · "Í þjónustuferðum" = <code>uttekt</code>/<code>brunakerfi</code> (sama flokkun og notuð er í Pörun/v_bundle_coverage).
        Verkbeiðni-teljarar miðast við <code>dropoff</code>/<code>pickup</code> dagsetningar á verkbeiðnum; úttektar-tækjafjöldi miðast við tæki með <code>last_insp</code> þann dag.
      </div>`;
  }catch(e){
    const body = $view.querySelector('#ak-body');
    if(body) body.innerHTML = '<div style="padding:20px;text-align:center;color:var(--red)">Villa: '+esc(e.message||e)+'</div>';
  }
}
//§ renderSjalfvirkni

async function renderSjalfvirkni(t){
  $view.innerHTML = `
    <div class="rg-wrap">
      <div class="rg-header">
        <div>
          <h1 class="rg-h1">Sjálfvirkni <span class="rg-sub" id="sv-meta">Sækir…</span></h1>
          <div class="rg-sub-line">Stjórnborð fyrir sjálfvirknina — hvaða ferli eru skráð, hvenær þau keyrðu síðast og með hvaða árangri. Afritaðu keyrsluskipun eða hlekk til að deila.</div>
        </div>
        <div class="rg-controls">
          <button id="sv-refresh" class="tv-btn" type="button"><span class="tv-refresh-icon">↻</span> Sækja</button>
        </div>
      </div>
      <div id="sv-cards" class="sv-cards"><div class="sv-loading">Sækir…</div></div>

      <h3 class="sv-h3">➕ Skrá nýja sjálfvirkni</h3>
      <div class="sv-form" id="sv-form">
        <input id="sv-f-name"     class="sv-in" type="text" placeholder="name (einkvæmt, t.d. ajour-nlsh)">
        <input id="sv-f-label"    class="sv-in" type="text" placeholder="Heiti (Sýnt á spjaldinu)">
        <input id="sv-f-command"  class="sv-in" type="text" placeholder="Skipun (t.d. run_workflow ajour-nlsh)">
        <input id="sv-f-schedule" class="sv-in" type="text" placeholder="Áætlun (t.d. tvisvar á dag / handvirkt)">
        <button id="sv-f-save" class="tv-btn" type="button">Skrá</button>
      </div>
      <div id="sv-form-msg" class="sv-form-msg"></div>
    </div>
    <style>
      .sv-h3{font-size:14px;font-weight:700;margin:20px 0 10px;color:var(--text,var(--ink))}
      .sv-loading{color:var(--text-dim,var(--muted));font-size:13px;padding:6px 2px}
      .sv-err{color:var(--red);font-size:13px;padding:6px 2px}
      .sv-empty{color:var(--text-dim,var(--muted));font-size:13px;padding:6px 2px}
      .sv-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px}
      .sv-card{background:var(--card-bg,#fff);border:1px solid var(--border,var(--line));border-radius:11px;padding:14px 16px;box-shadow:0 1px 3px rgba(0,0,0,.05)}
      .sv-card-top{display:flex;align-items:center;gap:9px}
      .sv-dot{width:12px;height:12px;border-radius:50%;flex:none;box-shadow:0 0 0 3px rgba(0,0,0,.04)}
      .sv-dot.success{background:var(--green)}
      .sv-dot.error{background:var(--red)}
      .sv-dot.running{background:var(--warn)}
      .sv-dot.none{background:var(--muted-2)}
      .sv-card-label{font-weight:700;font-size:14px;color:var(--text,var(--ink))}
      .sv-card-name{font-size:11px;color:var(--text-dim,var(--muted));margin-top:1px}
      .sv-card-desc{font-size:12.5px;color:var(--text,var(--ink));margin-top:9px}
      .sv-card-last{font-size:12.5px;color:var(--text,var(--ink));margin-top:9px}
      .sv-card-last b{font-weight:700}
      .sv-card-last.never{color:var(--text-dim,var(--muted))}
      .sv-card-detail{display:block;font-size:11.5px;color:var(--text-dim,var(--muted));margin-top:2px}
      .sv-card-sched{font-size:11.5px;color:var(--text-dim,var(--muted));margin-top:7px}
      .sv-card-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
      .sv-cbtn{font-size:12px;font-weight:600;border:1px solid var(--border,var(--edge));background:var(--card-bg,#fff);color:var(--text,var(--ink));border-radius:8px;padding:6px 10px;cursor:pointer}
      .sv-cbtn:hover{background:var(--hover,var(--blue-bg))}
      .sv-cbtn:disabled{opacity:.55;cursor:default}
      .sv-form{display:flex;flex-wrap:wrap;gap:9px;align-items:center}
      .sv-in{flex:1 1 180px;min-width:140px;font-size:13px;padding:8px 11px;border:1px solid var(--border,var(--edge));border-radius:8px;background:var(--card-bg,#fff);color:var(--text,var(--ink))}
      .sv-form-msg{font-size:12.5px;margin-top:8px;min-height:16px}
      .sv-form-msg.ok{color:var(--green);font-weight:600}
      .sv-form-msg.bad{color:var(--red);font-weight:600}
    </style>`;

  // ----- local helpers (mirror renderDagurinn; kr/num/esc are NOT global) -----
  const esc = s => escapeHtml(String(s==null?'':s));
  // íslenskur afstæður tími úr tímastimpli
  const relTime = iso => {
    if(!iso) return 'óþekkt';
    const then = new Date(iso); if(isNaN(then)) return 'óþekkt';
    const diff = Date.now() - then.getTime();
    const mins = Math.floor(diff/60000);
    if(mins < 1) return 'rétt í þessu';
    if(mins < 60) return 'fyrir '+mins+' mín';
    const hrs = Math.floor(mins/60);
    if(hrs < 24) return 'fyrir '+hrs+' klst';
    const days = Math.floor(hrs/24);
    if(days === 1) return 'í gær';
    return 'fyrir '+days+' dögum';
  };

  const $meta    = document.getElementById('sv-meta');
  const $refresh = document.getElementById('sv-refresh');
  const $cards   = document.getElementById('sv-cards');

  // copy helper with button-text feedback (mirrors the NLSH share button)
  async function copyToClipboard(btn, text, okLabel){
    const orig = btn.textContent;
    try{
      await navigator.clipboard.writeText(text);
      btn.textContent = okLabel || '✓ Afritað';
      setTimeout(()=>{ btn.textContent = orig; }, 1500);
    }catch(_){
      window.prompt('Afritaðu:', text);
    }
  }

  async function load(){
    $meta.textContent = 'Sækir…';
    if($refresh) $refresh.disabled = true;
    $cards.innerHTML = '<div class="sv-loading">Sækir…</div>';
    let jobs = [];
    try{
      const r = await fetch('/api/automations');
      if(!r.ok) throw new Error('HTTP '+r.status);
      const j = await r.json();
      jobs = Array.isArray(j.jobs) ? j.jobs : [];
    }catch(e){
      $cards.innerHTML = '<div class="sv-err">Villa: '+esc(e.message||e)+'</div>';
      $meta.textContent = 'Villa';
      if($refresh) $refresh.disabled = false;
      return;
    }

    if(!jobs.length){
      $cards.innerHTML = '<div class="sv-empty">Engin sjálfvirkni skráð enn — skráðu þá fyrstu hér að neðan.</div>';
    } else {
      $cards.innerHTML = jobs.map(job=>{
        const lr = job.last_run;
        const st = lr ? (lr.status || 'none') : 'none';
        const dotCls = /^(success|ok)$/.test(st) ? 'success' : /^warn/.test(st) ? 'running' : (st==='error'||st==='running') ? st : 'none';   // warn = gekk en eitthvað bíður (gult)
        let lastLine;
        if(lr){
          const det = lr.detail ? `<span class="sv-card-detail">${esc(lr.detail)}</span>` : '';
          const src = lr.source ? ' · '+esc(lr.source) : '';
          lastLine = `<div class="sv-card-last">Síðast keyrt: <b>${esc(relTime(lr.finished_at))}</b>${src}${det}</div>`;
        } else {
          lastLine = `<div class="sv-card-last never">Aldrei keyrt</div>`;
        }
        const desc  = job.description ? `<div class="sv-card-desc">${esc(job.description)}</div>` : '';
        const sched = job.schedule ? `<div class="sv-card-sched">⏱ ${esc(job.schedule)}</div>` : '';
        const cmd   = job.command || '';
        const cmdBtn = cmd
          ? `<button class="sv-cbtn" type="button" data-copy-cmd="${esc(cmd)}">📋 Afrita skipun</button>`
          : `<button class="sv-cbtn" type="button" disabled title="Engin skipun skráð">📋 Afrita skipun</button>`;
        return `<div class="sv-card">
          <div class="sv-card-top">
            <span class="sv-dot ${dotCls}" title="${esc(st)}"></span>
            <div>
              <div class="sv-card-label">${esc(job.label||job.name||'')}</div>
              <div class="sv-card-name">${esc(job.name||'')}</div>
            </div>
          </div>
          ${desc}
          ${lastLine}
          ${sched}
          <div class="sv-card-btns">
            ${cmdBtn}
            <button class="sv-cbtn" type="button" data-copy-link="${esc(job.name||'')}">🔗 Afrita hlekk</button>
          </div>
        </div>`;
      }).join('');
      // wire copy buttons
      $cards.querySelectorAll('[data-copy-cmd]').forEach(b=>{
        b.onclick = ()=> copyToClipboard(b, b.getAttribute('data-copy-cmd'), '✓ Skipun afrituð');
      });
      $cards.querySelectorAll('[data-copy-link]').forEach(b=>{
        const link = location.origin + '/#sjalfvirkni/' + b.getAttribute('data-copy-link');
        b.onclick = ()=> copyToClipboard(b, link, '✓ Hlekkur afritaður');
      });
    }
    $meta.textContent = jobs.length + (jobs.length===1 ? ' sjálfvirkni' : ' sjálfvirkni');
    if($refresh) $refresh.disabled = false;
  }

  // ---- skráningarform ----
  const $msg = document.getElementById('sv-form-msg');
  const $save = document.getElementById('sv-f-save');
  if($save) $save.onclick = async ()=>{
    const name     = (document.getElementById('sv-f-name').value||'').trim();
    const label    = (document.getElementById('sv-f-label').value||'').trim();
    const command  = (document.getElementById('sv-f-command').value||'').trim();
    const schedule = (document.getElementById('sv-f-schedule').value||'').trim();
    if(!name){ $msg.className='sv-form-msg bad'; $msg.textContent='Sláðu inn name (einkvæmt).'; return; }
    $save.disabled = true; $msg.className='sv-form-msg'; $msg.textContent='Skrái…';
    try{
      const r = await fetch('/api/automations', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ action:'register', job:{ name, label:label||name, command, schedule } })
      });
      const j = await r.json().catch(()=>({}));
      if(!r.ok || j.error) throw new Error(j.error || ('HTTP '+r.status));
      $msg.className='sv-form-msg ok'; $msg.textContent='✓ Skráð.';
      document.getElementById('sv-f-name').value='';
      document.getElementById('sv-f-label').value='';
      document.getElementById('sv-f-command').value='';
      document.getElementById('sv-f-schedule').value='';
      await load();
    }catch(e){
      $msg.className='sv-form-msg bad'; $msg.textContent='Villa: '+(e.message||e);
    }finally{ $save.disabled = false; }
  };

  if($refresh) $refresh.onclick = load;
  load();
}
//§ efVerdlistiByggja

// ===== 📋 Verðlisti Efniskostnaðar (16.10.2026) =====
// Agnar 15.10.2026: „sýna á Efniskostnaðar-síðunni hvað við kaupum vöruna á, afsláttinn, fulla verðið og
// söluverðið okkar hlið við hlið." Ein röð per vöru sem við kaupum hjá Redder (lykill = vörunúmer Redder,
// annars heitið), byggð úr SÖMU rows og síðan hleður þegar (/api/redder-invoices → redder_line_items) —
// ekkert nýtt kall, engin ný tafla.
//   Innkaup okkar = nýjasta kaupverð eftir afslátt (upphaed/magn; annars ein_verd × (1 − afsl_pct/100))
//   Fullt verð    = ein_verd (listaverð Redder, án vsk)
//   Söluverð      = js/gr-materials.js (window.GR_MATERIALS — EINA söluverðskráin) um matchVerdskra(heiti)
//   Álagning      = söluverð / innkaup − 1
// Röðun og sía vistast í hub_state (vidmotSetja → eins á öllum vélum, regla 15.10.2026); leitin er tímabundin.
function efVerdlistiByggja(rows){
  const vorur = new Map();
  for(const inv of (rows||[])){
    const d = inv.dagsetning ? String(inv.dagsetning).slice(0,10) : '';
    for(const li of (inv.redder_line_items||[])){
      const heiti = String(li.item_name||'').trim();
      if(!heiti) continue;
      const kodi = li.item_code ? String(li.item_code).trim() : '';
      const lykill = kodi || ('n:'+heiti.toLowerCase());
      let v = vorur.get(lykill);
      if(!v){ v = { lykill, kodi, heiti, unit: li.unit||'', kaup:0, magn:0, upph:0, fyrst:d, sidast:'', ein:0, afsl:0, inn:0, rith:{} }; vorur.set(lykill, v); }
      const magn = Number(li.magn)||0, ein = Number(li.ein_verd)||0, afsl = Number(li.afsl_pct)||0, upph = Number(li.upphaed)||0;
      v.kaup++; v.magn += magn; v.upph += upph; v.rith[heiti] = (v.rith[heiti]||0) + 1;
      if(d && (!v.fyrst || d < v.fyrst)) v.fyrst = d;
      if(d >= (v.sidast||'')){   // nýjasta kaupið ræður verðinu sem sýnt er
        v.sidast = d; v.heiti = heiti; if(li.unit) v.unit = li.unit;
        v.ein = ein; v.afsl = afsl;
        v.inn = (magn > 0 && upph > 0) ? upph/magn : ein*(1-afsl/100);
      }
    }
  }
  // Tvítök (Agnar 16.10.2026: „fjarlægðu tvítök úr verðlistanum"). Sama vörunúmer = sama vara (lykillinn að ofan);
  // annars sama heiti eftir normalíseringu: Eldv./Eldvarnar, Akríl/Akríll, „(25)"- og „~160"-skott, punktar og bil.
  // ISO14001-vörurnar halda sér AÐSKILDAR (annar birgir, annað verð) nema vörunúmerið sé eins — þær fá ⧉-merki.
  const efNorm = t => String(t||'').toLowerCase().replace(/\(\s*\d+\s*\)/g,' ').replace(/~\s*\d+/g,' ')
    .replace(/\beldv\.?\s*/g,'eldvarnar ').replace(/akr[íi]ll\b/g,'akríl').replace(/h[áa]þennslu|h[áa]þenslu/g,'háþenslu')
    .replace(/[^0-9a-záðéíóúýþæö]+/g,' ').replace(/\s+/g,' ').trim();
  const eftirHeiti = new Map();
  for(const v of [...vorur.values()]){
    const nk = efNorm(v.heiti);
    const fyrri = eftirHeiti.get(nk);
    if(!fyrri){ eftirHeiti.set(nk, v); continue; }
    const nyrri = (v.sidast||'') > (fyrri.sidast||'');          // nýjasta kaupið ræður verði/dagsetningu
    const grunn = nyrri ? v : fyrri, hitt = nyrri ? fyrri : v;
    grunn.kaup += hitt.kaup; grunn.magn += hitt.magn; grunn.upph += hitt.upph;
    if(hitt.fyrst && (!grunn.fyrst || hitt.fyrst < grunn.fyrst)) grunn.fyrst = hitt.fyrst;
    for(const h of Object.keys(hitt.rith)) grunn.rith[h] = (grunn.rith[h]||0) + hitt.rith[h];
    grunn.kodar = [...new Set([].concat(grunn.kodar||[grunn.kodi], hitt.kodar||[hitt.kodi]).filter(Boolean))];
    vorur.delete(hitt.lykill); eftirHeiti.set(nk, grunn);
  }
  const ut = [];
  for(const v of vorur.values()){
    const rl = Object.entries(v.rith).sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0],'is'));
    v.heiti = rl.length ? rl[0][0] : v.heiti;                        // algengasti rithátturinn er nafnið
    v.rithaettir = rl.map(x=>x[0]);
    if(!v.kodar) v.kodar = v.kodi ? [v.kodi] : [];
    v.kodi = v.kodar.join(' / ');
    const m = (typeof matchVerdskra === 'function') ? matchVerdskra(v.heiti) : null;
    v.sala = m ? (Number(m.price)||0) : null;
    v.salaHeiti = m ? m.label : '';
    v.salaEining = m ? (m.unit||'') : '';
    v.alagning = (m && v.inn > 0) ? (v.sala / v.inn - 1) : null;
    ut.push(v);
  }
  // Óviss tvítök: sama Verðskrár-pörun en annað vörunúmer/birgir — EKKI sameinað, merkt „⧉ sama og …" svo þær sjáist saman.
  // … og sama rúmmál/þyngd: 310 ml, 600 ml og 5 kg eru ólíkar vörur þótt pörunin sé sú sama (mm-stærðin er þegar í pöruninni).
  const rummal = v => (String(v.heiti||'').toLowerCase().replace(',','.').match(/\d+(?:\.\d+)?\s*(?:ml|kg|l)\b/g) || []).map(t=>t.replace(/\s+/g,'')).sort().join('+');
  const eftirParun = new Map();
  for(const v of ut) if(v.sala!==null){ const k = v.salaHeiti + '|' + rummal(v); const l = eftirParun.get(k) || []; l.push(v); eftirParun.set(k, l); }
  for(const l of eftirParun.values()) if(l.length > 1) for(const v of l) v.sama = l.filter(x=>x!==v).map(x=>x.heiti);
  return ut;
}
//§ efOpnaFlipa
// Skipta um flipa innan úr síðu (sama leið og 🏢/Hreyfingaryfirlit nota): activeTab + nav-save + render,
// hash sem varaleið. Hash-ið eitt dugar ekki þegar það stendur þegar á flipanum (enginn hashchange).
function efOpnaFlipa(id){
  try{ state.ui = state.ui || {}; state.ui.activeTab = id; save({nav:true}); render(); }
  catch(_){ location.hash = '#' + id; }
}
//§ renderVerdlisti
// 16.10.2026 (Agnar): Verðlistinn er eigin síða í hliðarstikunni (flipi `verdlisti`, beint á eftir
// Efniskostnaði) og Efniskostnaður ber tengil á hana. Sama efni og áður — ekkert modal lengur.
async function renderVerdlisti(t){
  $view.innerHTML = `
    <div class="rg-wrap">
      <div class="rg-header">
        <div>
          <div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">REDDER · VERÐSKRÁ EFNIS</div>
          <h1 class="rg-h1">Verðlisti <span class="rg-sub" id="vl-meta">Sækir…</span></h1>
          <div class="rg-sub" style="margin-top:4px">Innkaup okkar · afsláttur · fullt verð · söluverð okkar — hlið við hlið, ein röð per vöru sem við kaupum hjá Redder</div>
        </div>
        <div class="rg-controls">
          <a class="rg-tool" href="#efniskostnadur" onclick="event.preventDefault();efOpnaFlipa('efniskostnadur')" title="Redder-reikningarnir sjálfir, per verkstað og mánuð">📦 Efniskostnaður</a>
          <button type="button" class="rg-tool" id="vl-refresh" title="Sækja Redder-línurnar aftur">↻ Sækja</button>
        </div>
      </div>
      <div id="vl-host"><div class="ef-vl ef-vl-sida"><div class="ef-vl-tom">Sækir Redder-reikninga…</div></div></div>
    </div>`;
  const saekja = async (force) => {
    const meta = () => document.getElementById('vl-meta');
    try{
      const r = await cachedFetch('/api/redder-invoices', { force: !!force });
      if(!r || !r.ok) throw new Error('HTTP ' + (r && r.status));
      const { rows } = await r.json();
      const host = document.getElementById('vl-host'); if(!host) return;   // flipinn farinn áður en gögnin komu
      const vorur = efVerdlistiByggja(rows || []);
      host.innerHTML = efVerdlistiHtml(vorur, rows || []);
      efVerdlistiVirkja(host.querySelector('.ef-vl'), vorur);
      if(meta()) meta().textContent = `${vorur.length} vörur · ${(rows||[]).length} reikningar`;
    }catch(e){ if(meta()) meta().textContent = 'Villa: ' + (e.message || e); }
  };
  const rb = document.getElementById('vl-refresh'); if(rb) rb.onclick = () => saekja(true);
  saekja(false);
}
//§ efVerdlistiHtml
function efVerdlistiHtml(vorur, rows){
  const nAllt = vorur.length, nV = vorur.filter(v=>v.sala!==null).length, nAn = nAllt - nV;
  const nSam = vorur.reduce((a,v)=>a + Math.max(0,(v.rithaettir||[]).length-1,(v.kodar||[]).length-1), 0), nOviss = vorur.filter(v=>v.sama && v.sama.length).length;
  const rodunVal = EF_VL_DALKAR.flatMap(([k,l,a]) => a==='l'
    ? [[k+':asc', l+' A→Ö'], [k+':desc', l+' Ö→A']]
    : [[k+':desc', l+' ↓'], [k+':asc', l+' ↑']]);
  return `<div class="ef-vl ef-vl-sida">
    <div class="ef-vl-head">
      <span class="boss-plate">VERÐLISTI</span>
      <div class="ef-vl-title">
        <h2>📋 Redder-innkaup og söluverð okkar</h2>
        <div class="ef-vl-sub">${nAllt} vörur úr ${rows.length} Redder-reikningum · ${nV} í Verðskrá efnis${nSam ? ` · ${nSam} tvítök sameinuð` : ''}${nOviss ? ` · <span title="Sama Verðskrár-pörun en annað vörunúmer — ekki sameinað">${nOviss} óviss merkt ⧉</span>` : ''} · nýjasta kaupverðið per vöru, verð án vsk</div>
      </div>
    </div>
    <div class="ef-vl-bar">
      <input type="search" id="ef-vl-leit" class="ef-vl-leit" placeholder="Leita að vöru, vörunúmeri eða verðskrárheiti…" autocomplete="off">
      <div class="ef-vl-seg" id="ef-vl-sia">
        <button type="button" data-sia="allt">Allt <span>${nAllt}</span></button>
        <button type="button" data-sia="verdskra">Í verðskrá <span>${nV}</span></button>
        <button type="button" data-sia="an">Ekki í verðskrá <span>${nAn}</span></button>
      </div>
      <select id="ef-vl-rodun" class="ef-vl-rodun" title="Raða eftir">${rodunVal.map(([v,l])=>`<option value="${v}">${escapeHtml(l)}</option>`).join('')}</select>
    </div>
    <div class="ef-vl-scroll">
      <table class="ef-vl-tafla">
        <thead><tr>${EF_VL_DALKAR.map(([k,l,a])=>`<th data-k="${k}" class="${a==='r'?'r':''}" title="Raða eftir ${escapeAttr(l)}">${escapeHtml(l)}<span class="ef-vl-pila"></span></th>`).join('')}</tr></thead>
        <tbody id="ef-vl-body"></tbody>
        <tfoot id="ef-vl-fot"></tfoot>
      </table>
    </div>
    <div class="ef-vl-nota"><strong>Innkaup okkar</strong> = upphæð/magn á nýjasta Redder-reikningi (eftir afslátt). <strong>Fullt verð</strong> = listaverð Redder (ein_verd). <strong>Söluverð okkar</strong> = Verðskrá efnis (js/gr-materials.js) — „ekki í verðskrá" = smáhlutir sem fara ekki sem sér lína á reikning. <strong>Álagning</strong> = söluverð / innkaup − 1; rautt = selt undir innkaupsverði.</div>
  </div>`;
}
//§ efVerdlistiVirkja
function efVerdlistiVirkja(rot, vorur){
  if(!rot) return;
  const P = n => { const v = Math.round(Number(n)||0); return (v<0?'-':'') + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g,'.'); };
  const dags = d => d ? d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(0,4) : '—';
  const LYKLAR = EF_VL_DALKAR.map(d=>d[0]);
  // Val vistað í hub_state (regla 15.10.2026): röðun „dálkur:átt" og sía allt|verdskra|an. Leitin er tímabundin.
  let rodun = String(vidmotLesa('ef_vl_rodun', 'kaup:desc') || 'kaup:desc');
  if(!LYKLAR.includes(rodun.split(':')[0])) rodun = 'kaup:desc';
  let sia = String(vidmotLesa('ef_vl_sia', 'allt') || 'allt');
  if(!['allt','verdskra','an'].includes(sia)) sia = 'allt';
  let leit = '';
  const $body = rot.querySelector('#ef-vl-body'), $fot = rot.querySelector('#ef-vl-fot'), $leit = rot.querySelector('#ef-vl-leit'), $rod = rot.querySelector('#ef-vl-rodun');
  const perEin = /^(l[íi]ter|m)$/i;
  const alagningHtml = v => {
    if(v.alagning===null || !isFinite(v.alagning)) return '<span class="dauft">—</span>';
    // Verðskráin selur málningu per líter (og rúllubandið líka per metra) en Redder selur dunk/rúllu — álagning
    // á ósambærilegar einingar væri fölsk „tap"-merking (8 L dunkur 9.923 kr vs 2.500 kr/l → −75%).
    if(perEin.test(v.salaEining||'') && !perEin.test(String(v.unit||''))) return `<span class="ef-vl-al ein" title="Verðskráin er per ${escapeAttr(v.salaEining)} en kaupin per ${escapeAttr(String(v.unit||'stk').toLowerCase())} — ekki sambærilegt">per ${escapeHtml(v.salaEining)}</span>`;
    const p = Math.round(v.alagning*100);
    const kl = p < 0 ? 'tap' : p < 30 ? 'lag' : 'ok';
    return `<span class="ef-vl-al ${kl}" title="${p<0?'Selt undir innkaupsverði':'Söluverð / innkaup − 1'}">${p<0?'−':'+'}${Math.abs(p)}%</span>`;
  };
  // Flokkar (Agnar 16.10.2026: „kíttin efst, ull, eldvarnarband, málning, og Eldvarnarkraga stærðirnar í lokin").
  // Flokkað eftir Verðskrárliðnum sem varan parast við; óparaðar vörur í eigin flokki aftast.
  const FLOKKAR = [
    ['kitti','Kítti',        l => /akr[íi]l|k[íi]tti|silikon/i.test(l)],
    ['ull','Ull',            l => /steinull|þéttull/i.test(l)],
    ['band','Eldvarnarband', l => /^band|rúlla/i.test(l)],
    ['malning','Málning',    l => /m[áa]lning/i.test(l)],
    ['ror','Brunaþéttirör',  l => /brunaþéttirör/i.test(l)],
    ['kragi','Eldvarnarkragar — eftir stærð', l => /^kragi/i.test(l)],
  ];
  const flokkur = v => { if(v.sala===null) return FLOKKAR.length + 1; const i = FLOKKAR.findIndex(f => f[2](v.salaHeiti||'')); return i < 0 ? FLOKKAR.length : i; };
  const flokkHeiti = i => i < FLOKKAR.length ? FLOKKAR[i][1] : (i === FLOKKAR.length ? 'Annað í verðskrá' : 'Ekki í verðskrá');
  const mm = v => { const m = String(v.salaHeiti||v.heiti||'').match(/(\d{2,3})\s*mm/i); return m ? Number(m[1]) : 9999; };
  const teikna = () => {
    const [rk, ratt] = rodun.split(':');
    const q = leit.trim().toLowerCase();
    let l = vorur.filter(v => sia==='allt' || (sia==='verdskra' ? v.sala!==null : v.sala===null));
    if(q) l = l.filter(v => (v.heiti+' '+v.kodi+' '+v.salaHeiti).toLowerCase().includes(q));
    const gildi = v => rk==='vara' ? v.heiti.toLowerCase() : rk==='sidast' ? (v.sidast||'') : ((v[rk]===null||v[rk]===undefined) ? null : Number(v[rk]));
    const dir = ratt==='asc' ? 1 : -1;
    l.sort((a,b)=>{
      const fa = flokkur(a), fb = flokkur(b);
      if(fa !== fb) return fa - fb;                                   // flokkaröðin ræður fyrst
      if(fa < FLOKKAR.length && FLOKKAR[fa][0]==='kragi'){             // kragarnir alltaf eftir stærð (32 → 315 mm)
        const d = mm(a) - mm(b); if(d) return d;
      }
      const x = gildi(a), y = gildi(b);
      if(x===null && y===null) return a.heiti.localeCompare(b.heiti,'is');
      if(x===null) return 1; if(y===null) return -1;
      return ((x<y ? -1 : x>y ? 1 : 0) * dir) || a.heiti.localeCompare(b.heiti,'is');
    });
    let sidastiFl = -1;
    const flokkRod = f => { const i = l.filter(v=>flokkur(v)===f); const sum = i.reduce((a,v)=>a+v.upph,0); return `<tr class="ef-vl-flokkur ${f > FLOKKAR.length ? 'an' : ''}"><td colspan="8">${escapeHtml(flokkHeiti(f))}<small>${i.length} ${i.length===1?'vara':'vörur'} · keypt ${P(sum)} kr</small></td></tr>`; };
    $body.innerHTML = l.length ? l.map(v => { const f = flokkur(v); const haus = f !== sidastiFl ? flokkRod(f) : ''; sidastiFl = f; return haus + `<tr class="${v.sala===null?'an':''}">
      <td data-l="Vara"><div class="ef-vl-heiti">${escapeHtml(v.heiti)}</div><div class="ef-vl-meta">${v.kodi?`<code>${escapeHtml(v.kodi)}</code> · `:''}${v.sala!==null?`<span class="ef-vl-vs">Verðskrá: ${escapeHtml(v.salaHeiti)}</span>`:'<span class="ef-vl-ekki">— ekki í verðskrá</span>'}${(v.rithaettir||[]).length>1?` · <span class="ef-vl-rith" title="${escapeAttr(v.rithaettir.join(' · '))}">sameinað úr ${v.rithaettir.length} rithættum</span>`:''}${(v.sama||[]).length?` · <button type="button" class="ef-vl-sama" data-leit="${escapeAttr(v.salaHeiti)}" title="Sama Verðskrár-pörun en annað vörunúmer/birgir — ekki sameinað. Smelltu til að sjá þær saman: ${escapeAttr(v.sama.join(' · '))}">⧉ sama og ${v.sama.length===1?escapeHtml(v.sama[0]):v.sama.length+' aðrar'}</button>`:''}</div></td>
      <td class="r" data-l="Innkaup okkar"><strong>${P(v.inn)}</strong> kr${v.unit?`<small>/${escapeHtml(String(v.unit).toLowerCase())}</small>`:''}</td>
      <td class="r" data-l="Afsláttur">${v.afsl ? Math.round(v.afsl*10)/10+'%' : '0%'}</td>
      <td class="r" data-l="Fullt verð">${P(v.ein)} kr</td>
      <td class="r" data-l="Söluverð okkar">${v.sala!==null ? `<strong class="gull">${P(v.sala)}</strong> kr${v.salaEining?`<small>/${escapeHtml(v.salaEining)}</small>`:''}` : '<span class="dauft">—</span>'}</td>
      <td class="r" data-l="Álagning">${alagningHtml(v)}</td>
      <td class="r" data-l="Síðast keypt" title="${v.fyrst?'Fyrst keypt '+dags(v.fyrst):''}">${dags(v.sidast)}</td>
      <td class="r" data-l="Kaup" title="${v.kaup} línur á Redder-reikningum · ${P(v.magn)} ${escapeAttr(String(v.unit||'').toLowerCase())} alls">${v.kaup}<small>×</small> <span class="dauft">${P(v.magn)} ${escapeHtml(String(v.unit||'').toLowerCase())}</span></td>
    </tr>`; }).join('') : `<tr><td colspan="8" class="ef-vl-tom">Engin vara passar við leitina.</td></tr>`;
    const sumUpph = l.reduce((a,v)=>a+v.upph,0), sumKaup = l.reduce((a,v)=>a+v.kaup,0), lV = l.filter(v=>v.sala!==null).length;
    $fot.innerHTML = `<tr><td colspan="8"><span>${l.length} ${l.length===1?'vara':'vörur'} <small>· ${lV} í verðskrá · ${l.length-lV} ekki</small></span><span class="ef-vl-fot-sum">Samtals keypt <strong class="gull">${P(sumUpph)} kr</strong> <small>án vsk · ${sumKaup} línur</small></span></td></tr>`;
    rot.querySelectorAll('th[data-k]').forEach(th => { const on = th.dataset.k===rk; th.classList.toggle('on', on); th.querySelector('.ef-vl-pila').textContent = on ? (ratt==='asc'?'▲':'▼') : ''; });
    rot.querySelectorAll('#ef-vl-sia button').forEach(b => b.classList.toggle('on', b.dataset.sia===sia));
    if($rod && $rod.value !== rodun) $rod.value = rodun;
  };
  // Raunsmellur → vistað á þjón (hub_state ui.vidmot) — aldrei í lykkju eða vakt.
  rot.querySelector('thead').addEventListener('click', e => {
    const th = e.target.closest('th[data-k]'); if(!th) return;
    const k = th.dataset.k, [rk, ratt] = rodun.split(':');
    rodun = k===rk ? `${k}:${ratt==='asc'?'desc':'asc'}` : `${k}:${k==='vara'?'asc':'desc'}`;
    vidmotSetja('ef_vl_rodun', rodun); teikna();
  });
  if($rod) $rod.addEventListener('change', () => { rodun = $rod.value; vidmotSetja('ef_vl_rodun', rodun); teikna(); });
  rot.querySelector('#ef-vl-sia').addEventListener('click', e => {
    const b = e.target.closest('button[data-sia]'); if(!b || b.dataset.sia===sia) return;
    sia = b.dataset.sia; vidmotSetja('ef_vl_sia', sia); teikna();
  });
  if($leit) $leit.addEventListener('input', () => { leit = $leit.value; teikna(); });
  $body.addEventListener('click', e => { const b = e.target.closest('.ef-vl-sama'); if(!b) return; leit = b.dataset.leit || ''; if($leit) $leit.value = leit; teikna(); rot.querySelector('.ef-vl-scroll').scrollTop = 0; });
  teikna();
}
//§ efReadRedder

// Two-step Redder-lesari: first click PREVIEWS (dry) every PDF and shows the
// parsed fields so nothing wrong gets stored; the button then flips to
// „▶️ Skrá N í gagnagrunn" which pages through for real and reloads the tab.
async function efReadRedder(t, btn){
  const meta = document.getElementById('ef-meta');
  // Second click → write.
  if (btn && btn.dataset.mode === 'write') return efWriteRedder(t, btn);

  const orig = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Les…'; }
  let offset = 0, guard = 0, total = null, rows = [], errors = 0;
  try {
    while (guard++ < 200) {
      const r = await fetch(`/api/redder-read?dry=1&offset=${offset}&limit=6`);
      const j = await r.json().catch(()=>({}));
      if (!r.ok) throw new Error(j.error || ('HTTP '+r.status));
      rows = rows.concat(j.rows||[]); errors += j.errors||0;
      if (total == null && typeof j.total === 'number') total = j.total;
      if (meta) meta.textContent = `Forskoða Redder… ${rows.length}${total?('/'+total):''} lesnir`;
      if (j.nextOffset == null) break;
      offset = j.nextOffset;
    }
    const fmt = n => (n==null?'—':Math.round(n).toLocaleString('is-IS'));
    const host = document.getElementById('ef-table-host');
    if (host) host.innerHTML = `
      <div class="wc-card">
        <h3>🔍 Forskoðun — ${rows.length} Redder reikningar úr Drive${errors?(' · '+errors+' villur'):''}</h3>
        <div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead><tr style="color:var(--muted-2);font-weight:600;text-align:left">
            <th style="padding:5px 6px">Nr.</th><th style="padding:5px 6px">Dags</th>
            <th style="padding:5px 6px">Verkstaður</th><th style="padding:5px 6px">Tengiliður</th>
            <th style="padding:5px 6px">Efnislínur</th>
            <th style="padding:5px 6px;text-align:right">Án vsk</th><th style="padding:5px 6px;text-align:right">Vsk</th>
            <th style="padding:5px 6px;text-align:right">m. vsk</th></tr></thead>
          <tbody>${rows.map(x=>`<tr style="border-top:1px solid var(--border)">
            <td style="padding:4px 6px;font-family:JetBrains Mono,monospace">${escapeHtml(x.invoice_nr||'')}</td>
            <td style="padding:4px 6px">${escapeHtml(x.dagsetning||'—')}</td>
            <td style="padding:4px 6px">${escapeHtml(x.worksite_match||'⚠︎ óþekkt')}</td>
            <td style="padding:4px 6px">${escapeHtml(x.contact_person||'')}</td>
            <td style="padding:4px 6px;max-width:340px" title="${escapeAttr((x.lines||[]).map(l=>`${l.magn}× ${l.item_name}`).join('\n'))}">${(x.lines||[]).length?((x.lines.length+' línur: ')+escapeHtml(x.lines.map(l=>l.item_name).join(' · ').slice(0,80))+(x.lines.map(l=>l.item_name).join(' · ').length>80?'…':'')):'<span style="color:var(--muted)">engar</span>'}</td>
            <td style="padding:4px 6px;text-align:right">${fmt(x.an_vsk)}</td>
            <td style="padding:4px 6px;text-align:right">${fmt(x.vsk)}</td>
            <td style="padding:4px 6px;text-align:right;font-weight:600">${fmt(x.m_vsk)}</td></tr>`).join('')}</tbody>
        </table></div>
        <div style="font-size:11px;color:var(--muted);margin-top:8px">Yfirfarðu tölurnar. Ef eitthvað er skakkt, láttu Claude vita — annars smelltu „▶️ Skrá".</div>
      </div>`;
    if (meta) meta.textContent = `Forskoðun tilbúin — ${rows.length} reikningar`;
    if (btn) { btn.dataset.mode = 'write'; btn.textContent = `▶️ Skrá ${rows.length} í gagnagrunn`; }
  } catch (e) {
    if (meta) meta.textContent = 'Villa við forskoðun: ' + (e.message||e);
    if (btn) btn.textContent = orig || '🔍 Lesa Redder úr Drive';
  } finally {
    if (btn) btn.disabled = false;
  }
}
//§ efWriteRedder
async function efWriteRedder(t, btn){
  const meta = document.getElementById('ef-meta');
  btn.disabled = true; btn.textContent = '⏳ Skrái…';
  let offset = 0, guard = 0, indexed = 0, dupSkip = 0, errors = 0, total = null, lines = 0;
  try {
    while (guard++ < 200) {
      const r = await fetch(`/api/redder-read?offset=${offset}&limit=6`);
      const j = await r.json().catch(()=>({}));
      if (!r.ok) throw new Error(j.error || ('HTTP '+r.status));
      indexed += j.indexed||0; dupSkip += j.dupSkip||0; errors += j.errors||0; lines += j.linesWritten||0;
      if (total == null && typeof j.total === 'number') total = j.total;
      if (meta) meta.textContent = `Skrái Redder… ${indexed} skráðir`;
      if (j.nextOffset == null) break;
      offset = j.nextOffset;
    }
    if (meta) meta.textContent = `✓ Lokið: ${indexed} skráðir · ${lines} efnislínur (${dupSkip} þegar til)${errors?(' · '+errors+' villur'):''}`;
    setTimeout(() => { try { renderEfniskostnadur(t); } catch(_){} }, 900);
  } catch (e) {
    if (meta) meta.textContent = 'Villa við skráningu: ' + (e.message||e);
    btn.disabled = false; btn.textContent = '▶️ Skrá í gagnagrunn';
  }
}
//§ renderStjornbord

function renderStjornbord(t){
  const conn = [
    {label:'Verkefnaborð (Cowork)', sub:'verkefni & staða', url:COWORK_BOARD_URL, icon:'🗂'},
    {label:'Skjalaheiti', sub:'endurnefna úttektarskýrslur', url:'/skjalaheiti/', icon:'🏷'},
    {label:'Slökkvitæki appið', sub:'slokkvitaeki.netlify.app', url:'https://slokkvitaeki.netlify.app', icon:'🔥'},
    {label:'Tímavera', sub:'tímaskráning', url:'https://app.timavera.is/app', icon:'⏱'},
    {label:'Ajour', sub:'skráningar', url:'https://brunaholf.ajoursystem.net/construction', icon:'📐'},
    {label:'Payday', sub:'reikningar / laun', url:'https://app.payday.is/is/dashboard/', icon:'💸'},
    {label:'Keldan', sub:'kennitölu leit', url:'https://keldan.is/Fyrirtaeki/Leit', icon:'🔍'},
    {label:'Redder', sub:'innkaup', url:'https://redder.is', icon:'🛒'},
  ];
  const card = c => `
    <a class="sb-conn" href="${escapeAttr(c.url)}" target="_blank" rel="noopener">
      <span class="sb-conn-ico">${c.icon}</span>
      <span class="sb-conn-txt"><span class="sb-conn-label">${escapeHtml(c.label)}</span><span class="sb-conn-sub">${escapeHtml(c.sub)}</span></span>
      <span class="sb-conn-arrow">↗</span>
    </a>`;
  $view.innerHTML = `
    <style>
      .sb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
      .sb-conn{display:flex;align-items:center;gap:11px;padding:12px 14px;border:1px solid var(--line,var(--line));border-radius:12px;background:var(--card,#fff);text-decoration:none;color:inherit;transition:.12s}
      .sb-conn:hover{border-color:var(--accent,var(--blue-deep));transform:translateY(-1px);box-shadow:0 4px 14px rgba(0,0,0,.07)}
      .sb-conn-ico{font-size:22px;flex:0 0 auto;line-height:1}
      .sb-conn-txt{display:flex;flex-direction:column;min-width:0;flex:1}
      .sb-conn-label{font-weight:700;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .sb-conn-sub{font-size:11.5px;color:var(--muted,var(--muted))}
      .sb-conn-arrow{color:var(--muted,var(--muted-2));flex:0 0 auto}
      .sb-src-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
      .sb-src{border:1px solid var(--line,var(--line));border-radius:12px;padding:11px 13px;background:var(--card,#fff)}
      .sb-src-head{display:flex;align-items:center;gap:7px;margin-bottom:5px}
      .sb-src-label{font-weight:700;font-size:13px;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .sb-pill{font-size:10px;font-weight:800;padding:1px 7px;border-radius:99px;white-space:nowrap}
      .sb-src-meta{font-size:11.5px;color:var(--muted,var(--muted))}
      .sb-h{display:flex;align-items:center;gap:8px;margin:20px 2px 10px;font-weight:800;font-size:14px}
      .sb-h .ln{flex:1;height:1px;background:var(--line,var(--line))}
      .sb-mini{padding:4px 9px;border:1px solid var(--line,var(--line));border-radius:8px;background:var(--card,#fff);cursor:pointer;font:inherit;font-size:11.5px;color:var(--muted,var(--muted))}
    </style>

    <div class="section-head"><span class="num">01</span><span class="title">Stjórnborð</span><span class="rule"></span><span class="meta">allt á einum stað</span></div>

    <div class="sb-h">🔗 Tengingar &amp; kerfi<span class="ln"></span></div>
    <div class="sb-grid">${conn.map(card).join('')}</div>

    <div class="sb-h">📊 Gögn í kerfinu — hvað þarf að uppfæra<span class="ln"></span>
      <button type="button" class="sb-mini" id="sb-refresh">↻ Endurnýja</button></div>
    <div id="sb-sources"><div class="empty" style="padding:12px;color:var(--muted,var(--muted))">Sæki gagnastöðu…</div></div>

    <div class="sb-h">🗂 Verkefnaborð (Cowork)<span class="ln"></span></div>
    <div style="font-size:13px;color:var(--muted,var(--muted));margin:0 2px 10px">Verkefni sem þú úthlutar til Cowork — það vinnur þau daglega og uppfærir stöðuna á borðinu. (Lifandi staða hér kemur næst.)</div>
    <a class="sb-conn" style="max-width:340px" href="${escapeAttr(COWORK_BOARD_URL)}" target="_blank" rel="noopener"><span class="sb-conn-ico">🗂</span><span class="sb-conn-txt"><span class="sb-conn-label">Opna Verkefnaborð</span><span class="sb-conn-sub">Google Sheet · staða verkefna</span></span><span class="sb-conn-arrow">↗</span></a>
  `;
  loadStjornbordSources();
  const rb = document.getElementById('sb-refresh'); if(rb) rb.onclick = loadStjornbordSources;
}
//§ loadStjornbordSources

async function loadStjornbordSources(){
  const el = document.getElementById('sb-sources'); if(!el) return;
  el.innerHTML = '<div class="empty" style="padding:12px;color:var(--muted,var(--muted))">Sæki gagnastöðu…</div>';
  try{
    const r = await fetch('/api/data-sources-status');
    if(!r.ok) throw new Error('HTTP '+r.status);
    const { sources } = await r.json();
    const col = s => s==='fresh'?'var(--green)':s==='aging'?'var(--red-dark)':s==='stale'?'var(--red-dark)':'#777';
    const lab = s => s==='fresh'?'FERSKT':s==='aging'?'ELDIST':s==='stale'?'LIÐINN':'?';
    el.innerHTML = '<div class="sb-src-grid">' + (sources||[]).map(s => `
      <div class="sb-src" title="${escapeAttr(s.file_hint||'')}">
        <div class="sb-src-head"><span>${s.icon||'•'}</span><span class="sb-src-label">${escapeHtml(s.label)}</span>
          <span class="sb-pill" style="background:${col(s.status)}22;color:${col(s.status)}">${lab(s.status)}</span></div>
        <div class="sb-src-meta">${s.last_import ? ((s.age_days!=null ? (s.age_days===0?'Í dag':s.age_days+' dagar síðan') : '?') + ' · ' + (s.count==null?'?':s.count.toLocaleString('is-IS')) + ' færslur') : 'engin gögn enn'}</div>
      </div>`).join('') + '</div>';
  }catch(e){ el.innerHTML = '<div class="empty" style="padding:12px;color:var(--muted,var(--muted))">Náði ekki í gagnastöðu — skoðaðu aftur síðar.</div>'; }
}
//§ renderLeidsogn

function renderLeidsogn(t){
  $view.innerHTML = `
    <style>
      .leid-grp{margin:0 2px 12px}
      .leid-grp-h{font-size:11px;text-transform:uppercase;letter-spacing:1px;color:var(--muted,var(--muted));font-weight:800;margin-bottom:6px}
      .leid-chips{display:flex;flex-wrap:wrap;gap:6px}
      .leid-chip{padding:5px 11px;border:1px solid var(--line,var(--line));border-radius:999px;background:var(--card,#fff);cursor:pointer;font:inherit;font-size:12.5px;color:var(--ink,var(--ink));white-space:nowrap}
      .leid-chip.on{background:var(--blue-deep);border-color:var(--blue-deep);color:#fff;font-weight:700}
      .leid-row{display:flex;align-items:center;gap:11px;padding:10px 13px;border:1px solid var(--line,var(--line));border-radius:11px;background:var(--card,#fff);margin-bottom:7px}
      .leid-dot{width:11px;height:11px;border-radius:50%;flex:0 0 auto}
      .leid-main{flex:1;min-width:0}
      .leid-name,.leid-addr{display:block}
      .leid-name{font-weight:700;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .leid-addr{font-size:12px;color:var(--muted,var(--muted));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .leid-when{font-size:11px;color:var(--muted,var(--muted-2));flex:0 0 auto;white-space:nowrap}
      .leid-aka{flex:0 0 auto;padding:7px 12px;border-radius:9px;background:var(--green);color:#fff;text-decoration:none;font-weight:700;font-size:12.5px;white-space:nowrap}
      .leid-aka:hover{background:var(--green)}
      .leid-clear{padding:4px 10px;border:1px solid var(--line,var(--line));border-radius:8px;background:var(--card,#fff);cursor:pointer;font:inherit;font-size:11.5px;color:var(--muted,var(--muted))}
    </style>
    <div class="section-head"><span class="num">02</span><span class="title">Leiðsögn</span><span class="rule"></span><span class="meta">veldu síur → keyrðu</span></div>
    <div id="leid-filters"><div class="empty" style="padding:12px;color:var(--muted,var(--muted))">Sæki…</div></div>
    <div id="leid-count" style="display:flex;align-items:center;gap:10px;margin:12px 2px 10px;font-weight:700"></div>
    <div id="leid-list"></div>`;
  if(_leidData){ leidBuildFilters(); leidRenderList(); }
  // 21.09.2026 (úttekt): villusvar varð áður að tómum lista (og festist sem _leidData=[]). Nú: r.ok athugað, villa sést í listanum og næsta opnun reynir aftur.
  else fetch('/api/leidsogn',{cache:'no-store'}).then(r=>r.json().catch(()=>({})).then(d=>{ if(!r.ok||(d&&d.error)) throw new Error((d&&d.error)||('HTTP '+r.status)); return d; })).then(d=>{ _leidData=(d&&d.companies)||[]; leidBuildFilters(); leidRenderList(); })
    .catch(err=>{ const e=document.getElementById('leid-filters'); if(e) e.innerHTML='<div class="empty" style="padding:12px;color:var(--muted,var(--muted))">Náði ekki í leiðsögn-gögn.</div>';
      const l=document.getElementById('leid-list'); if(l) l.innerHTML='<div class="empty" style="padding:12px;color:#dc2626;font-weight:600">⚠ Náði ekki í leiðsögn-gögn ('+String((err&&err.message)||err).replace(/[&<>]/g,'')+') — listinn er EKKI tómur í raun. Opnaðu flipann aftur til að reyna á ný.</div>'; });
}
//§ leidBuildFilters
function leidBuildFilters(){
  const host = document.getElementById('leid-filters'); if(!host) return;
  const years = [...new Set(_leidData.map(c=>c.ar).filter(Boolean))].sort((a,b)=>b-a);
  const months = [...new Set(_leidData.map(c=>c.manudur))].filter(m=>m!=null).sort((a,b)=>a-b);
  const svaedi = [...new Set(_leidData.map(c=>c.svaedi).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'is'));
  const rfs = [...new Set(_leidData.map(c=>c.rekstrarfelag).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'is'));
  const grp = (h, key, items, lbl) => `
    <div class="leid-grp"><div class="leid-grp-h">${h}</div><div class="leid-chips" data-grp="${key}">
      ${items.map(v=>`<button class="leid-chip${_leidSel[key].has(String(v))?' on':''}" data-v="${escapeAttr(String(v))}">${escapeHtml(String(lbl(v)))}</button>`).join('')}
    </div></div>`;
  host.innerHTML =
    grp('Forgangur','forg',['red','orange','yellow','green'], v=>LEID_FORG[v].lbl) +
    grp('Ár','ar', years, v=>v) +
    grp('Mánuður','man', months, v=>LEID_MONTHS[v]||'?') +
    grp('Svæði','sv', svaedi, v=>v) +
    grp('Rekstrarfélag','rk', rfs, v=>v);
  host.querySelectorAll('.leid-chip').forEach(ch=>ch.onclick=()=>{
    const key = ch.closest('[data-grp]').dataset.grp, v = ch.dataset.v;
    if(_leidSel[key].has(v)) _leidSel[key].delete(v); else _leidSel[key].add(v);
    ch.classList.toggle('on');
    leidRenderList();
  });
}
//§ leidMatch
function leidMatch(c){
  if(_leidSel.forg.size && !_leidSel.forg.has(c.forg)) return false;
  if(_leidSel.ar.size && !_leidSel.ar.has(String(c.ar))) return false;
  if(_leidSel.man.size && !_leidSel.man.has(String(c.manudur))) return false;
  if(_leidSel.sv.size && !_leidSel.sv.has(c.svaedi)) return false;
  if(_leidSel.rk.size && !_leidSel.rk.has(c.rekstrarfelag)) return false;
  return true;
}
//§ leidRenderList
function leidRenderList(){
  const list = document.getElementById('leid-list'), cnt = document.getElementById('leid-count');
  if(!list) return;
  const rows = _leidData.filter(leidMatch);
  const anySel = _leidSel.forg.size||_leidSel.ar.size||_leidSel.man.size||_leidSel.sv.size;
  let extra = '';
  const withAddr = rows.filter(c=>c.heim);
  if(withAddr.length){
    const stops = withAddr.slice(0,10);
    const dest = encodeURIComponent(stops[stops.length-1].heim);
    const wp = stops.slice(0,-1).map(c=>encodeURIComponent(c.heim)).join('|');
    extra += ` <a class="leid-aka" href="https://www.google.com/maps/dir/?api=1&destination=${dest}${wp?'&waypoints='+wp:''}" target="_blank" rel="noopener" style="padding:5px 12px">🚗 Opna leiðina${withAddr.length>10?' (fyrstu 10)':''}</a>`;
  }
  if(anySel) extra += ` <button class="leid-clear" id="leid-clear">Hreinsa síur</button>`;
  if(cnt) cnt.innerHTML = `${rows.length} fyrirtæki` + extra;
  const clr = document.getElementById('leid-clear'); if(clr) clr.onclick=()=>{ _leidSel.forg.clear();_leidSel.ar.clear();_leidSel.man.clear();_leidSel.sv.clear();_leidSel.rk.clear(); leidBuildFilters(); leidRenderList(); };
  if(!rows.length){ list.innerHTML = '<div class="empty" style="padding:14px;color:var(--muted,var(--muted))">Engin fyrirtæki með þessar síur.</div>'; return; }
  list.innerHTML = rows.slice(0,400).map(c=>{
    const f = LEID_FORG[c.forg]||LEID_FORG.green;
    const addr = c.heim || '';
    const aka = addr ? 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(addr) : '';
    const rf = c.rekstrarfelag || '';
    const rfMail = rf ? (REKSTRAR_CONTACT[rf] || '') : '';
    return `<div class="leid-row">
      <span class="leid-dot" style="background:${f.c}" title="${f.lbl}"></span>
      <span class="leid-main"><span class="leid-name">${escapeHtml(c.nafn||'')}</span><span class="leid-addr">${escapeHtml(addr||'— vantar heimilisfang')}${rf?` · <b style="color:var(--blue-deep)">${escapeHtml(rf)}</b>`:''}</span></span>
      <span class="leid-when">${c.manudur?LEID_MONTHS[c.manudur]:''} ${c.ar||''}</span>
      ${rfMail?`<a class="leid-aka" style="background:var(--ink-2);padding:7px 10px" href="mailto:${escapeAttr(rfMail)}?subject=${encodeURIComponent('Slökkvitæki ehf — '+(c.nafn||''))}" title="Senda reikning á ${escapeAttr(rf)} (${escapeAttr(rfMail)})">✉</a>`:''}
      ${aka?`<a class="leid-aka" href="${escapeAttr(aka)}" target="_blank" rel="noopener">🚗 Aka</a>`:''}
    </div>`;
  }).join('') + (rows.length>400?`<div class="empty" style="padding:10px;color:var(--muted,var(--muted))">Sýni fyrstu 400 af ${rows.length} — þrengdu síurnar.</div>`:'');
}
//§ yfTala
function yfTala(n){ return (n === null || n === undefined || n === '' || !Number.isFinite(Number(n))) ? 'ómælt' : Number(n).toLocaleString('is-IS'); }
//§ yfDrog
// Drög að reikningum í mánuðinum sem er og þeim síðasta: aðeins raðir sem eru enn drög og ekki orðnar að reikningi í Payday.
function yfDrog(rows, nu){
  const ym = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0');
  const man = ym(nu), fyrri = ym(new Date(nu.getFullYear(), nu.getMonth()-1, 1));
  const opin = (rows||[]).filter(x => (x.status === 'draft' || x.status === 'overdue') && !x.payday_invoice_id && !x.merged_into);
  return { man, fyrri, manNafn: YF_MAN[+man.slice(5)-1], fyrriNafn: YF_MAN[+fyrri.slice(5)-1],
    nuna: opin.filter(x => x.work_month === man), sidast: opin.filter(x => x.work_month === fyrri) };
}
//§ renderListTab

function renderListTab(t){
  const btns = buttonsFor(t.id);
  const btnsHtml = btns.length ? `
    <div class="section">
      <div class="group-title"><strong>Fljótaðgangur</strong><div class="line"></div></div>
      <div class="grid">${btns.map(buttonHtml).join('')}</div>
    </div>` : '';

  if(!t.sheetCsv){
    $view.innerHTML = btnsHtml + `
      <div class="section">
        <h2>Listi</h2>
        <div class="empty">
          Engin Google Sheets tenging.<br><br>
          Opnaðu sheet í Google Sheets, veldu <b>File → Share → Publish to web</b>,
          veldu CSV, og límdu URL hér í Stillingar → ${escapeHtml(t.label)}.
        </div>
      </div>`;
    bindEditButtons();
    return;
  }

  $view.innerHTML = btnsHtml + `
    <div class="section">
      <h2>Listi <small style="float:right;font-weight:600">
        <button class="btn ghost" id="reloadCsv" style="padding:6px 10px">↻ Endurhlaða</button>
      </small></h2>
      <div id="csvHolder"><div class="empty">Hleður…</div></div>
    </div>`;
  bindEditButtons();
  document.getElementById('reloadCsv').onclick=()=>fetchCsv(t);
  fetchCsv(t);
}
//§ fetchCsv
async function fetchCsv(t){
  const holder = document.getElementById('csvHolder');
  if(!holder) return;
  holder.innerHTML = `<div class="empty">Hleður…</div>`;
  try{
    const r = await fetch(t.sheetCsv,{cache:'no-store'});
    if(!r.ok) throw new Error('HTTP '+r.status);
    const text = await r.text();
    const rows = parseCSV(text);
    if(rows.length===0){ holder.innerHTML = `<div class="empty">Tóm skrá.</div>`; return; }
    const head = rows[0];
    const body = rows.slice(1);
    const tbl = `<table class="tbl"><thead><tr>${head.map(h=>`<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
      <tbody>${body.map(r=>`<tr>${r.map(c=>`<td>${linkify(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    holder.innerHTML = tbl;
  }catch(err){
    holder.innerHTML = `<div class="empty">Tókst ekki að sækja gögn:<br>${escapeHtml(String(err.message||err))}<br><br>
      Staðfestu að sheet sé birt á neti (Publish to web → CSV).</div>`;
  }
}
//§ linkify
function linkify(s){
  if(!s) return '';
  const m = String(s).match(/^https?:\/\/\S+$/i);
  if(m) return `<a target="_blank" rel="noopener" href="${escapeAttr(s)}">↗ Opna</a>`;
  return escapeHtml(s);
}
//§ parseCSV
function parseCSV(text){
  const out=[]; let row=[]; let cur=''; let inQ=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(inQ){
      if(c==='"' && text[i+1]==='"'){ cur+='"'; i++; }
      else if(c==='"'){ inQ=false; }
      else cur+=c;
    } else {
      if(c==='"') inQ=true;
      else if(c===','){ row.push(cur); cur=''; }
      else if(c==='\n'){ row.push(cur); out.push(row); row=[]; cur=''; }
      else if(c==='\r'){ }
      else cur+=c;
    }
  }
  if(cur.length||row.length){ row.push(cur); out.push(row); }
  return out.filter(r=>r.length>1 || (r.length===1 && r[0].length));
}
//§ renderMaeting

function renderMaeting(t){
  const btns = buttonsFor(t.id);
  const btnsHtml = btns.length ? `
    <div class="section">
      <div class="group-title"><strong>Fljótaðgangur</strong><div class="line"></div></div>
      <div class="grid">${btns.map(buttonHtml).join('')}</div>
    </div>` : '';
  $view.innerHTML = btnsHtml + `
    <div class="section">
      <h2>Mæting í dag <small style="float:right;font-weight:600">
        <button class="btn ghost" id="reloadMaeting" style="padding:6px 10px">↻ Endurhlaða</button>
      </small></h2>
      <div id="maetingHolder"><div class="empty">Hleður…</div></div>
    </div>`;
  bindEditButtons();
  const reload = document.getElementById('reloadMaeting');
  if(reload) reload.onclick = ()=>fetchMaeting(t);
  fetchMaeting(t);
}
//§ fetchMaeting

async function fetchMaeting(t){
  const holder = document.getElementById('maetingHolder');
  if(!holder) return;
  holder.innerHTML = `<div class="empty">Hleður…</div>`;
  if(!t.sheetCsv){
    holder.innerHTML = `<div class="empty">Engin CSV slóð. Stilltu í Stillingar → Mæting.</div>`;
    return;
  }
  try{
    const r = await fetch(t.sheetCsv,{cache:'no-store'});
    if(!r.ok) throw new Error('HTTP '+r.status);
    const text = await r.text();
    const rows = parseCSV(text);
    if(rows.length<2){ holder.innerHTML = `<div class="empty">Engar færslur enn.<br><br>Bíður eftir næstu Tímavera-skoðun (kl 09:00 eða 17:00).</div>`; return; }
    const head = rows[0].map(h=>h.toLowerCase().trim());
    const idx = (k)=>head.indexOf(k);
    const iStatus=idx('status'), iName=idx('name'), iProj=idx('project'), iIn=idx('inn'), iOut=idx('ut'), iH=idx('hours'), iGps=idx('gps'), iNote=idx('note'), iAt=idx('scraped_at');
    const recs = rows.slice(1).map(r=>({
      status:(r[iStatus]||'').toLowerCase(),
      name:r[iName]||'', project:r[iProj]||'',
      inn:r[iIn]||'', ut:r[iOut]||'',
      hours:r[iH]||'', gps:(r[iGps]||'').toLowerCase(),
      note:r[iNote]||'', at:r[iAt]||''
    })).filter(x=>x.name);

    const maett = recs.filter(x=>x.status==='mætt' || (x.inn && !x.ut));
    const haett = recs.filter(x=>x.status==='hætt' || (x.inn && x.ut));
    const lastAt = recs.map(x=>x.at).filter(Boolean).sort().slice(-1)[0] || '';

    const card = (x)=>{
      const gpsBadge = x.gps==='yes' ? '🟢 GPS' : (x.gps==='no' ? '⚠️ GPS vantar' : '');
      const times = x.ut ? `${escapeHtml(x.inn)}–${escapeHtml(x.ut)}` : `frá ${escapeHtml(x.inn)}`;
      const hrs = x.hours ? ` · ${escapeHtml(x.hours)}t` : '';
      const noteHtml = x.note ? `<div class="sub" style="margin-top:4px;color:var(--red)">${escapeHtml(x.note)}</div>` : '';
      return `<div class="kbtn ${x.status==='mætt'?'t-green':'t-dark'}" style="cursor:default">
        <div class="ico">${escapeHtml((x.name||'?').slice(0,2).toUpperCase())}</div>
        <div style="min-width:0;flex:1">
          <div class="lbl">${escapeHtml(x.name)} <span style="font-weight:500;opacity:.85">@ ${escapeHtml(x.project)}</span></div>
          <div class="sub">${times}${hrs} ${gpsBadge?'· '+gpsBadge:''}</div>
          ${noteHtml}
        </div>
      </div>`;
    };

    const sec = (title, list, emoji) => list.length ? `
      <div class="section">
        <div class="group-title"><strong>${emoji} ${title} <span style="opacity:.7;font-weight:500">(${list.length})</span></strong><div class="line"></div></div>
        <div class="grid">${list.map(card).join('')}</div>
      </div>` : '';

    const updated = lastAt ? `<div class="helprow" style="margin-bottom:14px">Síðasta uppfærsla: <b>${escapeHtml(lastAt)}</b></div>` : '';
    holder.innerHTML = updated +
      sec('Mættir núna', maett, '🟢') +
      sec('Hættir í dag', haett, '🏁') +
      (maett.length+haett.length===0 ? `<div class="empty">Engar færslur í dag enn.</div>` : '');
  }catch(err){
    holder.innerHTML = `<div class="empty">Tókst ekki að sækja gögn:<br>${escapeHtml(String(err.message||err))}</div>`;
  }
}
//§ renderOkkarVerkefni

/* ====================== CHECKLIST ====================== */
/* ====================== ANNI & AGGI — tveir-dálka checklist ====================== */
function renderOkkarVerkefni(t){
  if(!t.twoCol) t.twoCol = { Anni:{icon:'🦍', items:[]}, Aggi:{icon:'🐒', items:[]} };
  const people = ['Anni','Aggi'];
  const totals = people.map(p => {
    const items = t.twoCol[p].items || [];
    return { p, total:items.length, done:items.filter(x=>x.done).length };
  });
  const grandTotal = totals.reduce((a,b)=>a+b.total,0);
  const grandDone = totals.reduce((a,b)=>a+b.done,0);
  const grandPct = grandTotal ? Math.round(grandDone/grandTotal*100) : 0;

  const colHtml = (p) => {
    const data = t.twoCol[p];
    const items = data.items || [];
    const grouped = {};
    items.forEach((it,i)=>{ const g = it.group || 'Almennt'; (grouped[g]=grouped[g]||[]).push({...it,_i:i}); });
    const groupBlocks = Object.keys(grouped).map(g=>`
      <div style="margin-bottom:14px">
        <div class="group-title" style="margin:10px 0 6px"><strong>${autoIcon(g,'')||''} ${escapeHtml(g)}</strong><div class="line"></div></div>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${grouped[g].map(it=>`
            <label class="kbtn ${it.done?'t-green':'t-dark'}" style="cursor:pointer;align-items:flex-start;padding:10px 12px">
              <input type="checkbox" data-okp="${p}" data-oki="${it._i}" ${it.done?'checked':''} style="width:20px;height:20px;margin:2px 0 0 0;accent-color:var(--red);flex:0 0 auto;cursor:pointer">
              <div style="min-width:0;flex:1">
                <div class="lbl" style="${it.done?'text-decoration:line-through;opacity:.7':''}">${escapeHtml(it.text||'')}</div>
                ${it.note?`<div class="sub">${escapeHtml(it.note)}</div>`:''}
                ${it.link?`<a href="${escapeAttr(it.link)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="display:inline-block;margin-top:6px;font-size:11px;color:var(--blue);font-weight:600;text-decoration:none">↗ ${escapeHtml((it.link||'').replace(/^https?:\/\//,'').replace(/\/.*$/,'').slice(0,40))}</a>`:''}
              </div>
              <button class="edit" data-okedit="${p}|${it._i}" title="Breyta">✎</button>
              <button class="edit" data-okdel="${p}|${it._i}" title="Eyða" style="right:36px">✕</button>
            </label>
          `).join('')}
        </div>
      </div>
    `).join('');
    const stat = totals.find(x=>x.p===p);
    const pct = stat.total ? Math.round(stat.done/stat.total*100) : 0;
    // Initials in a soft chip — no monkey emojis. Anni → AS (Annþór), Aggi → AS (Agnar).
    const initials = p === 'Anni' ? 'A' : 'A';
    const headerCol = p === 'Anni' ? 'var(--blue-deep)' : 'var(--red-dark)';
    const headerBg  = p === 'Anni' ? 'linear-gradient(135deg,var(--blue-bg) 0%,var(--blue-bg) 100%)' : 'linear-gradient(135deg,var(--red-bg) 0%,var(--red-line) 100%)';
    return `
      <div style="flex:1;min-width:280px">
        <div class="card" style="border-top:3px solid ${headerCol};margin-bottom:12px;box-shadow:0 1px 3px rgba(0,0,0,0.04),0 4px 12px rgba(0,0,0,0.05)">
          <div style="display:flex;align-items:center;gap:14px">
            <div style="width:44px;height:44px;border-radius:50%;background:${headerBg};color:${headerCol};display:flex;align-items:center;justify-content:center;font-family:var(--font-display);font-size:20px;font-weight:700">${initials}</div>
            <div style="flex:1">
              <div style="font-size:10.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;font-weight:600">${escapeHtml(p)}</div>
              <div style="font-family:var(--font-display);font-size:22px;font-weight:600;color:var(--ink);margin-top:2px;letter-spacing:-.01em">${stat.done} <span style="color:var(--muted-2);font-weight:400">/ ${stat.total}</span> <span style="font-size:12px;color:var(--muted);font-weight:400;font-family:var(--font-ui)">kláruð</span></div>
            </div>
            <div style="font-weight:700;color:${headerCol};font-size:20px;font-variant-numeric:tabular-nums">${pct}%</div>
          </div>
          <div style="height:6px;background:var(--bg-2);border-radius:3px;overflow:hidden;margin-top:12px">
            <div style="height:100%;width:${pct}%;background:${headerCol};transition:width .3s ease"></div>
          </div>
          <button class="btn primary" data-okadd="${p}" style="width:100%;margin-top:12px;padding:9px;font-size:13px;font-weight:500;background:${headerCol};border:none">+ Bæta við hjá ${escapeHtml(p)}</button>
        </div>
        ${items.length===0 ? '<div class="empty" style="padding:14px;font-size:12px">Engin verkefni</div>' : groupBlocks}
      </div>`;
  };

  $view.innerHTML = `
    <div class="section">
      <div class="card" style="display:flex;align-items:center;gap:14px">
        <div style="flex:1">
          <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1.4px;font-weight:700">Sameiginleg framvinda</div>
          <div style="font-size:24px;font-weight:800;color:var(--ink);margin-top:4px">${grandDone} / ${grandTotal}</div>
        </div>
        <div style="flex:2;height:10px;background:var(--input-bg);border-radius:6px;overflow:hidden;border:1px solid var(--line);min-width:120px">
          <div style="height:100%;width:${grandPct}%;background:linear-gradient(90deg,var(--red),var(--gold))"></div>
        </div>
        <div style="font-weight:800;color:var(--red);min-width:48px;text-align:right;font-size:20px">${grandPct}%</div>
      </div>
    </div>
    <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start">
      ${colHtml('Anni')}
      ${colHtml('Aggi')}
    </div>
  `;

  $view.querySelectorAll('input[type=checkbox][data-okp]').forEach(cb=>{
    cb.onchange = ()=>{
      const p = cb.dataset.okp; const i = +cb.dataset.oki;
      t.twoCol[p].items[i].done = cb.checked;
      save(); render();
    };
  });
  $view.querySelectorAll('[data-okadd]').forEach(b=>{
    b.onclick = (e)=>{ e.preventDefault(); editOkkarItem(t, b.dataset.okadd, -1); };
  });
  $view.querySelectorAll('[data-okedit]').forEach(b=>{
    b.onclick = (e)=>{ e.preventDefault(); const [p,i] = b.dataset.okedit.split('|'); editOkkarItem(t, p, +i); };
  });
  $view.querySelectorAll('[data-okdel]').forEach(b=>{
    b.onclick = (e)=>{
      e.preventDefault();
      const [p,i] = b.dataset.okdel.split('|');
      if(confirm('Eyða atriði?')){ t.twoCol[p].items.splice(+i,1); save(); render(); }
    };
  });
}
//§ editOkkarItem

function editOkkarItem(t, person, idx){
  const isNew = idx<0;
  const items = t.twoCol[person].items;
  const it = isNew ? {text:'',group:'',note:'',link:'',done:false} : items[idx];
  const otherPerson = person==='Anni'?'Aggi':'Anni';
  openModal(`
    <h2>${isNew?'Nýtt atriði hjá ':'Breyta atriði — '}${escapeHtml(person)}</h2>
    <label>Texti</label><input id="ok-text" value="${escapeAttr(it.text||'')}">
    <label>Hópur (valfrjálst)</label><input id="ok-group" value="${escapeAttr(it.group||'')}" placeholder="t.d. 🔥 Núna, App, Bokhald, Slökkvitæki">
    <label>Athugasemd (valfrjálst)</label><textarea id="ok-note">${escapeHtml(it.note||'')}</textarea>
    <label>Hlekkur (valfrjálst)</label><input id="ok-link" value="${escapeAttr(it.link||'')}" placeholder="https://...">
    <div class="helprow">URL á skjal, Drive mynd, email þráð, sheet, hvað sem er.</div>
    <div class="btn-row">
      <button class="btn ghost" id="ok-cancel">Hætta við</button>
      ${!isNew?`<button class="btn ghost" id="ok-move">→ Færa á ${escapeHtml(otherPerson)}</button>`:''}
      <button class="btn primary" id="ok-save">Vista</button>
    </div>
  `);
  document.getElementById('ok-cancel').onclick = closeModal;
  document.getElementById('ok-save').onclick = ()=>{
    const text = document.getElementById('ok-text').value.trim();
    if(!text){ alert('Vantar texta'); return; }
    const obj = { text,
      group: document.getElementById('ok-group').value.trim(),
      note:  document.getElementById('ok-note').value.trim(),
      link:  document.getElementById('ok-link').value.trim(),
      done: it.done||false };
    if(isNew) items.push(obj); else items[idx] = obj;
    save(); closeModal(); render();
  };
  const mv = document.getElementById('ok-move');
  if(mv) mv.onclick = ()=>{
    const moved = items.splice(idx,1)[0];
    t.twoCol[otherPerson].items.push(moved);
    save(); closeModal(); render();
  };
}
//§ renderVerkefnalisti

/* ====================== VERKEFNALISTI (legacy — sheet-based, hidden) ====================== */
function renderVerkefnalisti(t){
  const csv = t.sheetCsv || '';
  const edit = t.sheetEdit || 'https://docs.google.com/spreadsheets/d/12gzPOSP1td4J5D6Q34Ud2nGO3Zbs9yVgwAUQm3Mr8V4/edit';
  $view.innerHTML = `
    <div class="section">
      <div class="card" style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
        <div style="flex:1;min-width:200px">
          <h3 style="margin:0 0 4px;font-size:16px">📝 Sameiginlegur verkefnalisti</h3>
          <div class="helprow" style="margin:0">Anni & Aggi — bæði sjáið sömu lista. Vistað í Google Sheet.</div>
        </div>
        <a class="btn primary" href="${edit}" target="_blank" rel="noopener" style="text-decoration:none;padding:10px 14px">+ Bæta við</a>
        <button class="btn ghost" id="vl-reload" style="padding:10px 14px">↻ Endurhlaða</button>
      </div>
    </div>
    ${!csv ? `
      <div class="section"><div class="notice">
        ⚠️ Vantar CSV slóð. Opnaðu sheetið → <b>File → Share → Publish to web</b> → veldu CSV → afritaðu URL-ið → settu inn í Stillingar → Verkefnalisti.
        <br><br><a href="${edit}" target="_blank" rel="noopener" style="font-weight:700;color:var(--red-dark)">↗ Opna sheetið núna</a>
      </div></div>
    ` : '<div id="vl-board"><div class="empty">Hleður...</div></div>'}
  `;
  const rl = document.getElementById('vl-reload');
  if(rl) rl.onclick = ()=> fetchVerkefnalisti(t);
  if(csv) fetchVerkefnalisti(t);
}
//§ fetchVerkefnalisti

async function fetchVerkefnalisti(t){
  const holder = document.getElementById('vl-board');
  if(!holder) return;
  holder.innerHTML = '<div class="empty">Hleður...</div>';
  try{
    const r = await fetch(t.sheetCsv,{cache:'no-store'});
    if(!r.ok) throw new Error('HTTP '+r.status);
    const text = await r.text();
    const rows = parseCSV(text);
    if(rows.length<2){ holder.innerHTML = '<div class="empty">Tóm skrá. Bætið við verkefni í sheetinu.</div>'; return; }
    const head = rows[0].map(h=>h.toLowerCase().trim());
    const idx = (k)=>head.indexOf(k);
    const iT=idx('tími'), iF=idx('frá'), iTo=idx('til'), iFl=idx('flokkur'), iV=idx('verkefni'), iA=idx('athugasemd'), iL=idx('hlekkur'), iS=idx('staða');
    const all = rows.slice(1).map((r,i)=>({
      _row:i+2,
      tími:r[iT]||'', from:r[iF]||'', to:(r[iTo]||'').trim(),
      flokkur:r[iFl]||'Annað', verkefni:r[iV]||'', note:r[iA]||'',
      link:r[iL]||'', stada:(r[iS]||'Bíður').trim()
    })).filter(x=>x.verkefni);

    const isDone = (s)=> s.toLowerCase().includes('klár') || s.toLowerCase().includes('done');
    const total = all.length;
    const doneCount = all.filter(x=>isDone(x.stada)).length;
    const pct = total ? Math.round(doneCount/total*100) : 0;

    // group by flokkur
    const groups = {};
    all.forEach(it => { const g = it.flokkur||'Annað'; (groups[g]=groups[g]||[]).push(it); });

    const personChip = (p) => {
      const ic = p==='Anni'?'🦍':p==='Aggi'?'🐒':(p.toLowerCase().includes('báð')||p.toLowerCase().includes('both'))?'🦍🐒':'❓';
      const col = p==='Anni'?'var(--red)':p==='Aggi'?'var(--blue)':(p.toLowerCase().includes('báð'))?'var(--green)':'var(--muted)';
      return `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:99px;background:${col}1F;color:${col};font-size:10px;font-weight:700;letter-spacing:.3px">${ic} ${escapeHtml(p)}</span>`;
    };

    const stadaChip = (s) => {
      const x = s.toLowerCase();
      let col = 'var(--muted)';
      if(x.includes('vinnsl')) col='var(--red)';
      else if(x.includes('skoðun')) col='var(--blue)';
      else if(x.includes('klár')||x.includes('done')) col='var(--green)';
      return `<span style="font-size:10px;color:${col};font-weight:700">● ${escapeHtml(s)}</span>`;
    };

    const rowHtml = (it) => {
      const done = isDone(it.stada);
      const editLink = (t.sheetEdit||'https://docs.google.com') + '?gid=0&range=B' + it._row;
      return `
        <a href="${escapeAttr(editLink)}" target="_blank" rel="noopener" class="kbtn ${done?'t-green':'t-dark'}" style="text-decoration:none;color:inherit;align-items:flex-start;padding:11px 12px;cursor:pointer;${done?'opacity:.65':''}">
          <div class="ico ico-emoji" style="font-size:18px">${done?'✅':(autoIcon(it.flokkur,'')||'📌')}</div>
          <div style="min-width:0;flex:1">
            <div class="lbl" style="font-size:13.5px;line-height:1.35;${done?'text-decoration:line-through':''}">${escapeHtml(it.verkefni)}</div>
            ${it.note?`<div class="sub" style="margin-top:3px;line-height:1.4">${escapeHtml(it.note)}</div>`:''}
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px">
              ${personChip(it.to)}
              ${stadaChip(it.stada)}
              ${it.link?`<a target="_blank" rel="noopener" href="${escapeAttr(it.link)}" onclick="event.stopPropagation()" style="text-decoration:none;color:var(--blue);font-size:11px;font-weight:600">↗ Hlekkur</a>`:''}
              ${it.from?`<span style="font-size:10px;color:var(--muted)">frá ${escapeHtml(it.from)}</span>`:''}
            </div>
          </div>
        </a>`;
    };

    const groupHtml = Object.keys(groups).sort().map(g => {
      const items = groups[g];
      const gDone = items.filter(x=>isDone(x.stada)).length;
      return `
        <div class="section">
          <div class="group-title"><strong>${autoIcon(g,'')||'📌'} ${escapeHtml(g)} <span style="opacity:.6;font-weight:500">${gDone}/${items.length}</span></strong><div class="line"></div></div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${items.map(rowHtml).join('')}
          </div>
        </div>`;
    }).join('');

    holder.innerHTML = `
      <div class="section">
        <div class="card" style="display:flex;align-items:center;gap:14px">
          <div style="flex:1">
            <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1.4px;font-weight:700">Framvinda</div>
            <div style="font-size:24px;font-weight:800;color:var(--ink);margin-top:4px">${doneCount} / ${total} <span style="font-size:13px;color:var(--muted);font-weight:600">kláruð</span></div>
          </div>
          <div style="flex:2;height:10px;background:var(--input-bg);border-radius:6px;overflow:hidden;border:1px solid var(--line);min-width:120px">
            <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,var(--red),var(--gold))"></div>
          </div>
          <div style="font-weight:800;color:var(--red);min-width:48px;text-align:right;font-size:20px">${pct}%</div>
        </div>
      </div>
      ${groupHtml}
    `;
  }catch(err){
    holder.innerHTML = `<div class="empty">Tókst ekki að sækja:<br>${escapeHtml(String(err.message||err))}<br><br>Staðfestu að sheet sé birt á neti.</div>`;
  }
}
//§ renderSlokkvi

/* ====================== SLÖKKVITÆKI tab ====================== */
function renderSlokkvi(t){
  const btns = buttonsFor(t.id);
  const groups = {};
  btns.forEach(b=>{ const g=b.group||'Almennt'; (groups[g]=groups[g]||[]).push(b); });
  const groupHtml = Object.keys(groups).map(g=>`
    <div class="section">
      <div class="group-title"><strong>${escapeHtml(g)}</strong><div class="line"></div></div>
      <div class="grid">${groups[g].map(buttonHtml).join('')}</div>
    </div>
  `).join('');
  $view.innerHTML = `
    <div class="section">
      <div class="card">
        <h3 style="margin:0 0 8px">🔎 Keldan — kennitala upplettir</h3>
        <div class="helprow" style="margin:0 0 10px">Sláðu inn fyrirtækisnafn eða götuheiti húsfélags — fær lista af passandi fyrirtækjum með kennitölum.</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="slk-q" placeholder="t.d. Húsfélagið Bárugranda" style="flex:1;min-width:200px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--input-bg);color:var(--ink)">
          <button class="btn primary" id="slk-go" style="flex:0 0 auto;padding:10px 16px">Leita</button>
          <a class="btn ghost" target="_blank" rel="noopener" id="slk-open" href="https://keldan.is/Fyrirtaeki/Leit" style="flex:0 0 auto;padding:10px 16px;text-align:center;text-decoration:none">↗ Opna á Keldan</a>
        </div>
        <div id="slk-results" style="margin-top:12px"></div>
      </div>
    </div>
    ${groupHtml}
  `;
  const inp = document.getElementById('slk-q');
  const btn = document.getElementById('slk-go');
  const open = document.getElementById('slk-open');
  const out = document.getElementById('slk-results');
  const updateOpen = ()=>{ open.href = 'https://keldan.is/Fyrirtaeki/Leit?search=' + encodeURIComponent(inp.value.trim()); };
  inp.addEventListener('input', updateOpen);
  inp.addEventListener('keydown', e=>{ if(e.key==='Enter') btn.click(); });
  btn.onclick = ()=>{
    const q = inp.value.trim();
    if(!q){ out.innerHTML=''; return; }
    updateOpen();
    out.innerHTML = `
      <div class="empty" style="text-align:left">
        <div style="display:flex;align-items:center;gap:10px">
          <span style="font-size:24px">↗</span>
          <div style="flex:1">
            <div style="font-weight:700;color:var(--ink)">Smelltu hér til að opna Keldan með leitinni</div>
            <div class="helprow" style="margin-top:4px">Vegna CORS lagt á keldan.is get appið ekki dregið niðurstöðurnar beint inn — opnaðu nýtt tab og afritaðu kennitöluna handvirkt. Cowork agentinn (sjá Mín verkefni) getur batch-pollað ef þú vilt.</div>
          </div>
          <a class="btn primary" target="_blank" rel="noopener" href="${escapeAttr('https://keldan.is/Fyrirtaeki/Leit?search=' + encodeURIComponent(q))}" style="padding:10px 14px;text-decoration:none;flex:0 0 auto">Opna</a>
        </div>
      </div>`;
  };
  bindEditButtons();
}
//§ renderChecklist

function renderChecklist(t){
  if(!Array.isArray(t.checklist)) t.checklist = [];
  const items = t.checklist;
  const total = items.length;
  const done = items.filter(i=>i.done).length;
  const pct = total ? Math.round(done/total*100) : 0;
  const groups = {};
  items.forEach((it,i)=>{ const g=it.group||'Almennt'; (groups[g]=groups[g]||[]).push({...it,_i:i}); });
  const groupHtml = Object.keys(groups).map(g=>`
    <div class="section">
      <div class="group-title"><strong>${escapeHtml(g)}</strong><div class="line"></div></div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${groups[g].map(it=>`
          <label class="kbtn ${it.done?'t-green':'t-dark'}" style="cursor:pointer;align-items:flex-start;padding:10px 12px">
            <input type="checkbox" data-cli="${it._i}" ${it.done?'checked':''} style="width:20px;height:20px;margin:2px 0 0 0;accent-color:var(--red);flex:0 0 auto;cursor:pointer">
            <div style="min-width:0;flex:1">
              <div class="lbl" style="${it.done?'text-decoration:line-through;opacity:.7':''}">${escapeHtml(it.text||'')}</div>
              ${it.note?`<div class="sub">${escapeHtml(it.note)}</div>`:''}
              ${it.link?`<a href="${escapeAttr(it.link)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="display:inline-block;margin-top:6px;font-size:11px;color:var(--blue);font-weight:600;text-decoration:none">↗ ${escapeHtml((it.link||'').replace(/^https?:\/\//,'').replace(/\/.*$/,'').slice(0,40))}</a>`:''}
            </div>
            <button class="edit" data-editcli="${it._i}" title="Breyta">✎</button>
            <button class="edit" data-delcli="${it._i}" title="Eyða" style="right:36px">✕</button>
          </label>
        `).join('')}
      </div>
    </div>
  `).join('');
  $view.innerHTML = `
    <div class="section">
      <div class="card" style="display:flex;align-items:center;gap:14px">
        <div style="flex:1">
          <div style="font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:1.3px">Framvinda</div>
          <div style="font-size:22px;font-weight:800;color:var(--ink)">${done} / ${total}</div>
        </div>
        <div style="flex:2;height:10px;background:var(--navy);border-radius:6px;overflow:hidden;border:1px solid var(--line)">
          <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,var(--red),var(--gold))"></div>
        </div>
        <div style="font-weight:700;color:var(--gold);min-width:42px;text-align:right">${pct}%</div>
      </div>
    </div>
    ${items.length===0 ? `<div class="empty">Engin atriði enn — ýttu á + til að bæta við.</div>` : groupHtml}
  `;
  $view.querySelectorAll('input[type=checkbox][data-cli]').forEach(cb=>{
    cb.onchange = ()=>{ t.checklist[+cb.dataset.cli].done = cb.checked; save(); render(); };
  });
  $view.querySelectorAll('[data-editcli]').forEach(b=>{
    b.onclick = (e)=>{ e.preventDefault(); editChecklistItem(t, +b.dataset.editcli); };
  });
  $view.querySelectorAll('[data-delcli]').forEach(b=>{
    b.onclick = (e)=>{ e.preventDefault(); if(confirm('Eyða atriði?')){ t.checklist.splice(+b.dataset.delcli,1); save(); render(); } };
  });
}
//§ addChecklistItem

function addChecklistItem(t){ editChecklistItem(t, -1); }
//§ editChecklistItem

function editChecklistItem(t, idx){
  const isNew = idx<0;
  const it = isNew ? {text:'',group:'',note:'',link:'',done:false} : t.checklist[idx];
  openModal(`
    <h2>${isNew?'Nýtt atriði':'Breyta atriði'}</h2>
    <label>Texti</label><input id="cl-text" value="${escapeAttr(it.text||'')}">
    <label>Hópur (valfrjálst)</label><input id="cl-group" value="${escapeAttr(it.group||'')}" placeholder="t.d. 🔥 Núna strax, App, Bokhald">
    <label>Athugasemd (valfrjálst)</label><textarea id="cl-note">${escapeHtml(it.note||'')}</textarea>
    <label>Hlekkur (valfrjálst — skjal, mynd, email, sheet)</label>
    <input id="cl-link" value="${escapeAttr(it.link||'')}" placeholder="https://...">
    <div class="helprow">Hægt að líma URL á Google Doc, Drive mynd, Gmail þráð, sheet eða hvað sem er.</div>
    <div class="btn-row">
      <button class="btn ghost" id="cl-cancel">Hætta við</button>
      <button class="btn primary" id="cl-save">Vista</button>
    </div>
  `);
  document.getElementById('cl-cancel').onclick = closeModal;
  document.getElementById('cl-save').onclick = ()=>{
    const text = document.getElementById('cl-text').value.trim();
    if(!text){ alert('Vantar texta'); return; }
    const obj = { text,
      group: document.getElementById('cl-group').value.trim(),
      note:  document.getElementById('cl-note').value.trim(),
      link:  document.getElementById('cl-link').value.trim(),
      done: it.done||false };
    if(isNew) t.checklist.push(obj); else t.checklist[idx] = obj;
    save(); closeModal(); render();
  };
}
//§ loadPdfJs
function loadPdfJs(){
  if(window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if(_pdfjsLoading) return _pdfjsLoading;
  _pdfjsLoading = new Promise((resolve,reject)=>{
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.onload = ()=>{
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      resolve(window.pdfjsLib);
    };
    s.onerror = reject; document.head.appendChild(s);
  });
  return _pdfjsLoading;
}
//§ loadTemplates
function loadTemplates(){ try{return JSON.parse(localStorage.getItem(TEMPLATE_KEY)||'{}')}catch(e){return{}} }
//§ snidmatVilla
// 17.12.2026 (verk 840ed3ce): sniðmát seljenda (nafn → reitir) bjuggu AÐEINS í localStorage — vistað í einni tölvu, ekki til í hinni. Nú er
// hvert sniðmát röð á þjóninum (app-state 'bh_sameiginlegt', nafn 'pdf:<seljandi>', { ts, t }; eyðing er t:null) og localStorage er skyndiminnið
// sem allt hér les samstundis. Aðeins það sem breyttist í þessari saveTemplates-hrinu fer upp; nýjasti ts ræður.
// Óháð rýni 17.12.2026: misheppnuð vistun má aldrei glatast. Hver vistun er merkt óvistuð í localStorage (js/vistun-taekja.js: ohreint/flutta) þar til
// þjónninn tók við; á meðan yfirskrifar þjónninn aldrei staðbundna sniðmátið (áður gerði hann það við næstu hleðslu), misheppnuð vistun er send aftur með
// veldisbakslagi (ekki á hverri síðuhleðslu) og notandinn fær villu — saveTemplates skilar loforði (true = þjónninn tók við öllu).
function snidmatVilla(txt){ try{ if(typeof stikuBordi==='function') stikuBordi(txt, true); else alert(txt); }catch(_){ try{ alert(txt); }catch(__){} } }
//§ saveTemplates
function saveTemplates(t){
  const adur = loadTemplates();
  try{ localStorage.setItem(TEMPLATE_KEY, JSON.stringify(t)); }
  catch(e){ snidmatVilla('Sniðmátið vistaðist EKKI — geymsla vafrans er full eða lokuð.'); return Promise.resolve(false); }
  if(!window.BhVistun) return Promise.resolve(true);
  const verk = [];
  const senda = (n, g)=>{ verk.push(BhVistun.sameiginlegt.setjaNanar('pdf:'+n, g)); };   // merkt óvistað á meðan beðið er (sjá vistun-taekja.js)
  Object.keys(t).forEach(n=>{ if(JSON.stringify(adur[n]) !== JSON.stringify(t[n])) senda(n, t[n]); });
  Object.keys(adur).forEach(n=>{ if(!(n in t)) senda(n, null); });
  return Promise.all(verk).then(rs=>{
    const slaem = rs.filter(r=>!r.ok);
    if(slaem.length) snidmatVilla(SNIDMAT_VILLUR[slaem[0].astaeda] || SNIDMAT_VILLUR.net);
    return slaem.length === 0;
  });
}
//§ hladaSnidmat
async function hladaSnidmat(ferskt){
  if(!window.BhVistun || _tmplBusy) return false;
  if(!ferskt && Date.now() - _tmplSott < 30000) return false;
  _tmplBusy = true;
  _tmplSott = Date.now();   // líka þegar sóknin mistekst: ekki á hverri teikningu síðunnar meðan þjónninn er niðri (ferskt=true sleppir þessu)
  try{
    const V = BhVistun.sameiginlegt;
    // 1) óvistaðar/misheppnaðar breytingar fyrst (bakslagið er í V.flutta): komist þær upp er þjónninn jafn staðbundna; segi þjónninn að hann eigi nýrra
    //    gildi er breytingin úrelt og þjónninn ræður aftur; annars stendur staðbundna sniðmátið og þjónninn yfirskrifar það ekki (skref 2).
    for(const k of Object.keys(V.ohreint())){
      if(k.indexOf('pdf:') !== 0) continue;
      const n = k.slice(4);
      await V.flutta(k, ()=>{ const M = loadTemplates(); return (n in M) ? M[n] : null; });
    }
    const ui = await V.hrar(true);
    if(!ui) return false;           // þjónninn næst ekki: ekkert er breytt (tómt svar er ekki staðreynd)
    const L = loadTemplates(); let breytt = false;
    Object.keys(ui).forEach(k=>{
      if(k.indexOf('pdf:') !== 0) return;
      const n = k.slice(4), e = ui[k] || {}, t = e.t;
      if(V.varid(k, e.ts)) return;   // óvistuð (eða nýlega vistuð hér) breyting stendur — þjónninn yfirskrifar hana ekki
      if(t === null){ if(n in L){ delete L[n]; breytt = true; } return; }
      if(t && typeof t === 'object' && JSON.stringify(L[n]) !== JSON.stringify(t)){ L[n] = t; breytt = true; }
    });
    if(breytt){ try{ localStorage.setItem(TEMPLATE_KEY, JSON.stringify(L)); }catch(_){ breytt = false; } }
    Object.keys(L).forEach(n=>{ if(!(('pdf:'+n) in ui) && !V.varid('pdf:'+n)) V.setja('pdf:'+n, L[n]); });
    if(breytt && document.getElementById('kv-tmpls')) renderTemplates();
    return breytt;
  }catch(_){ return false; }
  finally{ _tmplBusy = false; }
}
//§ loadJsPdf
function loadJsPdf(){
  if(window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf);
  if(_jspdfLoading) return _jspdfLoading;
  const add = src => new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=rej; document.head.appendChild(s); });
  _jspdfLoading = add('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js')
    .then(()=> add('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js'))
    .then(()=> window.jspdf);
  return _jspdfLoading;
}
//§ bhLogoDataUrl
// 2026-09-02: sérsniðið lógó (localStorage) sem bregst fellur nú aftur á
// innbyggða Brunahólf-lógóið í stað þess að skila '' (skjalið prentaðist þá
// lógólaust). Notað af jsPDF-smiðunum OG prent-sprettigluggunum (innfellt).
async function bhLogoDataUrl(){
  if(_bhLogoData!==null) return _bhLogoData;
  const DEF = location.origin + '/public/reikningur/brunaholf-logo.png';
  let custom=''; try{ custom = localStorage.getItem('brunaholfReikningurLogo') || ''; }catch{}
  if(custom && custom[0]==='/') custom = location.origin + custom;
  const load = async url => {
    const r = await fetch(url); if(!r.ok) throw 0;
    const blob = await r.blob(); if(!/^image\//.test(blob.type||'')) throw 0;
    return await new Promise((res,rej)=>{ const fr=new FileReader(); fr.onload=()=>res(fr.result); fr.onerror=()=>rej(0); fr.readAsDataURL(blob); });
  };
  let out='';
  for(const u of [custom, DEF].filter(Boolean)){ try{ out = await load(u); if(out) break; }catch{} }
  _bhLogoData = out;
  return out;
}
//§ bhLogoFmt
// jsPDF addImage þarf rétt snið — sérsniðið lógó getur verið JPEG.
function bhLogoFmt(d){ return /^data:image\/jpe?g/i.test(d||'') ? 'JPEG' : 'PNG'; }
//§ bhSavePdfToDrive
// Upload a jsPDF doc to Drive + record it. Returns {drive_file_id, webViewLink, downloadUrl}.
async function bhSavePdfToDrive(doc, meta){
  const b64 = doc.output('datauristring').split(',')[1];   // strip "data:application/pdf;base64,"
  const r = await fetch('/api/efnislisti-pdf', { method:'POST', headers:{'content-type':'application/json'},
    body: JSON.stringify({ fileName: meta.fileName, contentBase64: b64, worksite_name: meta.worksite_name, work_month: meta.work_month, doc_type: meta.doc_type }) });
  const j = await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(j.error || ('HTTP '+r.status));
  return j;
}
//§ bhSavePdfToSupabase
// Upload a jsPDF doc to SUPABASE STORAGE + record it (no Google login needed).
// Returns { id, storage_path, public_url, title }. webViewLink/downloadUrl are
// aliased to public_url so callers written for the Drive path keep working.
async function bhSavePdfToSupabase(doc, meta){
  const b64 = doc.output('datauristring').split(',')[1];
  const r = await fetch('/api/pdf-store', { method:'POST', headers:{'content-type':'application/json'},
    body: JSON.stringify({ fileName: meta.fileName, contentBase64: b64, worksite_name: meta.worksite_name, work_month: meta.work_month, doc_type: meta.doc_type, overwrite: !!meta.overwrite }) });
  const j = await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(j.error || ('HTTP '+r.status));
  return Object.assign({ webViewLink: j.public_url, downloadUrl: j.download_url || j.public_url }, j);
}
//§ bhPdfName
// PDF-skráarnafn (Agnar 03.09.2026): "<Verkstaður> - <Tegund> - <Mánuður Ár>.pdf",
// t.d. „Fjallaböðin Þjórsárdal - Efnislisti - Júlí 2026.pdf". Greiðanda og kt er
// SLEPPT (voru í eldra nafninu). Vanti verkstað: "<Tegund> - <Mánuður Ár>.pdf".
function bhPdfName(kind, o){
  o = o || {};
  const ws = String(o.ws||'').trim();
  const parts = [];
  if(ws) parts.push(ws);
  parts.push(String(kind||'Skjal').trim());
  if(o.month) parts.push(monthLabelFull(o.month));
  return (parts.join(' - ')+'.pdf').replace(/[\\/:*?"<>|]/g,'-').replace(/\s{2,}/g,' ');
}
//§ bhMe
// „Hver er ég" — nafn notanda (Aggi/Anni …) geymt í localStorage, skráð á
// vinnuflæði-skref svo samstarfsmaðurinn sér hver gerði hvað.
// 25.12.2026 (verk 6d43937e): sé ekkert nafn valið á vélinni ræður innskráningin. Lota og óinnskráð vél skila tómu;
// aldrei nafn annars. Gælunöfnin eru þau sem verkefnaskráin og vinnuflæðið nota þegar.
function bhMe(){ try{
  const valid = (localStorage.getItem('bh_me')||'').trim(); if(valid) return valid;
  const a = window.__hubAdgangur, f = a && a.authed && a.user ? String(a.user.nafn||'').trim().split(/\s+/)[0] : '';
  return !f || f==='Lota' || f==='Claude' ? '' : ({'Agnar':'Aggi','Annþór':'Anni'}[f] || f);
}catch(_){ return ''; } }
//§ bhSetMe
function bhSetMe(v){ try{ localStorage.setItem('bh_me', String(v||'').trim().slice(0,40)); }catch(_){} }
//§ bhDocUrl
// View/download URL for a stored PDF doc row — Supabase public_url when present,
// else the legacy Google-Drive link. Works for both the full row and the reduced
// {id,title,url} shapes used on the Vinnubók/Gerð Reikninga grids.
function bhDocUrl(d){
  if(!d) return '';
  const u = d.public_url || d.url; if(u) return u;
  const fid = d.drive_file_id || d.id || '';
  if(!fid || String(fid).startsWith('sb:')) return '';
  return '/api/skjal?id='+encodeURIComponent(fid);
}
//§ ensureTbkPanelCss

/* ====================== Tímaskýrsla (Tímabók) — editable + PDF ====================== */
// Editable staff-attendance sheet per (worksite, month). Rows pull from /api/timabok
// but any hand-edits persist in state.ui.timabok_edits[worksite|month] (synced across
// devices via /api/app-state). Save as a Drive PDF from here too.
// 2026-07-08: gr-modal/tbk CSS-ið býr INNI í Gerð Reikninga-sniðmátinu og er
// því ekki til fyrr en sá flipi hefur verið teiknaður. Þegar Tímaskýrslan er
// opnuð beint úr Kröfu yfirliti (án þess að gerd hafi verið opnað) birtist
// modalið ÓSTÍLAÐ neðst í skjalinu — ósýnilegt ("takkinn virkar ekki").
// Þessi injector tryggir lágmarks-CSS-ið alltaf, einu sinni.
function ensureTbkPanelCss(){
  if(document.getElementById('_gr-tbk-css')) return;
  const st = document.createElement('style'); st.id = '_gr-tbk-css';
  st.textContent = `
    .gr-modal{position:relative}
    .gr-tbk{margin-top:14px;border-top:1px solid var(--line-2,var(--red-bg));padding-top:10px}
    .gr-tbk-head{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;font-weight:700;color:var(--ink-2,var(--ink-2))}
    .gr-tbk-sum{font-weight:500;color:var(--muted-2);font-size:11px}
    .gr-tbk-tools{display:flex;gap:4px}
    .gr-tbk-ic{border:1px solid var(--line-2,var(--edge));background:var(--card,#fff);border-radius:7px;width:26px;height:26px;cursor:pointer;font-size:13px;line-height:1;color:var(--ink-2)}
    .gr-tbk-ic:hover{background:var(--bg-2)}
    .gr-tbk-body{margin-top:8px;max-height:240px;overflow:auto}
    .gr-tbk-tbl{width:max-content;max-width:100%}
    .gr-tbk-r{display:grid;grid-template-columns:100px minmax(56px,132px) 42px 42px 48px 20px;gap:3px;align-items:center;padding:2px 0}
    .gr-tbk-r.on{grid-template-columns:92px minmax(50px,112px) 38px 38px 42px 38px 38px 16px}
    .gr-tbk-r.head{font-weight:700;color:var(--muted-2);font-size:9px;text-transform:uppercase;letter-spacing:.03em;padding-bottom:3px}
    .gr-tbk-r.head .r{text-align:right}
    .gr-tbk-r input{width:100%;box-sizing:border-box;padding:2px 4px;border:1px solid var(--line-2,var(--line));border-radius:5px;font:inherit;font-size:11px;background:var(--input-bg,#fff);min-width:0}
    .gr-tbk-r input.num{background:var(--warn-bg);border-color:var(--warn-line);text-align:right}
    .gr-tbk-r .dv,.gr-tbk-r .yf{text-align:right;font-variant-numeric:tabular-nums;color:var(--ink-2);font-size:11px}
    .gr-tbk-r .yf{color:var(--warn)}
    .gr-tbk-del{border:0;background:none;color:var(--edge);cursor:pointer;font-size:12px;padding:0}
    .gr-tbk-del:hover{color:var(--red)}
    .gr-tbk-empty{padding:10px;color:var(--muted-2);font-size:12px}
    .gr-tbk-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:11.5px;color:var(--ink-2)}
    .gr-tbk-foot input[type=text]{width:52px;padding:3px 5px;border:1px solid var(--line-2,var(--edge));border-radius:5px;font:inherit}
    .gr-tbk-foot .tot{margin-left:auto;color:var(--ink)}
    .gr-modal.gr-tbk-open{width:min(1280px,97vw);grid-template-columns:600px 1fr}
    .gr-modal.gr-tbk-open .gr-tbk-body{max-height:none}
    .gr-modal.gr-tbk-open .gr-tbk-r{grid-template-columns:120px minmax(140px,1fr) 62px 62px 70px 24px}
    .gr-modal.gr-tbk-open .gr-tbk-r.on{grid-template-columns:112px minmax(120px,1fr) 56px 56px 62px 56px 56px 20px}
    @media(max-width:900px){.gr-modal.gr-tbk-open{grid-template-columns:1fr;width:min(1080px,96vw)}}
  `;
  document.head.appendChild(st);
}
//§ ensureGrModalCss
function ensureGrModalCss(){
  if(document.getElementById('_gr-modal-css')) return;
  const st = document.createElement('style');
  st.id = '_gr-modal-css';
  st.textContent = `
    .gr-modal-bg{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding:24px;overflow:auto}
    .gr-modal{background:#fff;border-radius:12px;width:min(1080px,96vw);box-shadow:0 20px 60px rgba(0,0,0,.4);overflow:hidden}
    .gr-form{padding:16px 18px;overflow-y:auto;max-height:88vh}
    .gr-mh{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
    .gr-mh h2{margin:0;font-size:17px}
    .gr-x{border:none;background:transparent;font-size:24px;cursor:pointer;color:var(--muted);line-height:1}
    .gr-loading{padding:30px;color:var(--muted);font-style:italic}
    .gr-actions{display:flex;gap:8px;margin-top:16px;position:sticky;bottom:0;background:#fff;padding-top:10px;flex-wrap:wrap}
    .gr-btn{padding:7px 12px;border-radius:7px;font-size:12.5px;font-weight:600;border:1px solid var(--edge);background:#fff;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
    .gr-btn-primary{background:var(--edge-deep);color:#fff;border-color:var(--edge-deep)}
    .tbk-tbl{border:1px solid var(--line);border-radius:8px;overflow:hidden}
    .tbk-r{display:grid;grid-template-columns:130px 1fr 70px 70px 74px 30px;gap:6px;align-items:center;padding:4px 8px;border-bottom:1px solid var(--bg-2)}
    .tbk-r input{font:inherit;font-size:12px;padding:4px 6px;border:1px solid var(--line);border-radius:6px;width:100%;box-sizing:border-box}
    .tbk-r .tbk-h-in{background:var(--warn-bg);border-color:var(--warn-line);text-align:right;font-variant-numeric:tabular-nums}
    .tbk-r.tbk-r8{grid-template-columns:130px 1fr 70px 70px 74px 56px 56px 30px}
    .tbk-verk .tbk-r{grid-template-columns:130px 1fr 70px 70px 74px 120px 30px}
    .tbk-verk .tbk-r.tbk-r8{grid-template-columns:130px 1fr 70px 70px 74px 56px 56px 110px 30px}
    .tbk-verkr{font-size:11px;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tbk-verkhaus{font-size:11.5px;color:var(--muted);padding:2px 8px 6px;line-height:1.35}
    .tbk-r .tbk-ro{text-align:right;font-variant-numeric:tabular-nums;font-size:12px;color:var(--ink-2);padding:4px 2px;white-space:nowrap}
    .tbk-r .tbk-ro.yf{color:var(--red);font-weight:600}
    .tbk-h{background:var(--tbl-header);font-size:10.5px;text-transform:uppercase;letter-spacing:.03em;color:var(--muted);font-weight:600}
    .tbk-h span{padding:2px 2px}
    .tbk-del{border:0;background:none;color:var(--red);cursor:pointer;font-size:14px;line-height:1;padding:2px}
    .tbk-tot{display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding:8px 10px;border-top:2px solid var(--ink);font-weight:700}
    .tbk-tot b{font-size:16px;font-variant-numeric:tabular-nums}
    .tbk-tot.tbk-sub{border-top:1px solid var(--line);margin-top:4px;padding:4px 10px;font-weight:600;font-size:12.5px;color:var(--ink-2)}
    .tbk-tot.tbk-sub b{font-size:13.5px;color:var(--ink)}
    .tbk-yf{display:flex;align-items:center;gap:7px;margin-top:10px;font-size:13px;font-weight:600;color:var(--ink)}
    .tbk-yf input[type=checkbox]{width:16px;height:16px;accent-color:var(--red);cursor:pointer}
    .tbk-yf label{display:flex;align-items:center;gap:6px;cursor:pointer}
    .tbk-yf .thr{width:52px;font:inherit;font-size:12.5px;padding:4px 6px;border:1px solid var(--edge);border-radius:6px;text-align:right;font-variant-numeric:tabular-nums}
    .tbk-yf .thr:disabled{background:var(--bg-2);color:var(--muted-2)}
    .tbk-yf .hint{font-weight:400;font-size:11.5px;color:var(--muted)}
    .tbk-emp{margin-top:12px;border:1px solid var(--line);border-radius:8px;overflow:hidden}
    .tbk-er{display:grid;grid-template-columns:1fr 90px 110px;gap:6px;padding:5px 10px;border-bottom:1px solid var(--bg-2);font-size:12.5px}
    .tbk-er.tbk-er5{grid-template-columns:1fr 62px 84px 84px 96px}
    .tbk-er span:nth-child(n+2){text-align:right;font-variant-numeric:tabular-nums}
    .tbk-eh{background:var(--tbl-header);font-size:10.5px;text-transform:uppercase;color:var(--muted);font-weight:600}`;
  document.head.appendChild(st);
}
//§ openDriveFolderPicker

// 📂 Endurnýtanlegur Drive-möppuvals-gluggi (verkefnalisti-beiðni 2026-07-05):
// fletta úr rót / leita að nafni, opna undirmöppur, velja — onPick({id,name}).
function openDriveFolderPicker(onPick, opts){
  opts = opts || {};
  ensureGrModalCss();
  const bg=document.createElement('div');
  bg.className='gr-modal-bg';
  const pickTitle = opts.title ? String(opts.title) : '📂 Velja möppu úr Google Drive';
  bg.innerHTML=`<div class="gr-modal" style="display:block;width:min(560px,96vw);min-height:0"><div class="gr-form" style="width:100%;border-right:0">
    <div class="gr-mh"><h2>${String(pickTitle).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</h2><button class="gr-x" id="dfp-x" type="button">×</button></div>
    <div style="display:flex;gap:8px;margin-bottom:8px">
      <input id="dfp-q" placeholder="Leita að möppu…" style="flex:1;padding:9px 11px;border:1px solid var(--edge);border-radius:8px;font:inherit;font-size:13.5px">
      <button class="gr-btn" id="dfp-search" type="button">🔍 Leita</button>
    </div>
    <div id="dfp-crumbs" style="font-size:12px;color:var(--blue-deep);margin-bottom:6px;display:flex;gap:4px;flex-wrap:wrap;align-items:center"></div>
    <div id="dfp-list" style="border:1px solid var(--line);border-radius:10px;max-height:50vh;overflow-y:auto"><div class="gr-loading">Sæki möppur…</div></div>
  </div></div>`;
  document.body.appendChild(bg);
  const close=()=>bg.remove();
  bg.addEventListener('mousedown',e=>{ if(e.target===bg) close(); });
  bg.querySelector('#dfp-x').onclick=close;
  const $list=bg.querySelector('#dfp-list'), $crumbs=bg.querySelector('#dfp-crumbs'), $q=bg.querySelector('#dfp-q');
  const stack=[{id:'root',name:'Drifið mitt'}];
  // Optional: opna beint inni í tiltekinni möppu (opts.startId) svo notandi byrjar dýpra.
  if(opts.startId){ stack.push({ id:String(opts.startId), name: opts.startName ? String(opts.startName) : 'Valin mappa' }); }
  const esc2=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function paintCrumbs(){
    $crumbs.innerHTML = stack.map((s,i)=>`<span data-i="${i}" style="cursor:pointer;${i===stack.length-1?'font-weight:700;color:var(--ink)':''}">${esc2(s.name)}</span>`).join('<span style="color:var(--muted-2)">›</span>');
    $crumbs.querySelectorAll('[data-i]').forEach(el=>el.onclick=()=>{ stack.length=(+el.dataset.i)+1; browse(); });
  }
  function rows(files){
    if(!files.length) return '<div class="gr-loading" style="padding:14px">Engar möppur.</div>';
    return files.map(f=>`<div style="display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--bg-2)">
      <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px">📁 ${esc2(f.name)}</span>
      <button class="gr-btn" data-open="${esc2(f.id)}" data-name="${esc2(f.name)}" type="button" style="padding:4px 9px;font-size:11.5px">Opna ▸</button>
      <button class="gr-btn gr-btn-primary" data-pick="${esc2(f.id)}" data-name="${esc2(f.name)}" type="button" style="padding:4px 9px;font-size:11.5px">✓ Velja</button>
    </div>`).join('');
  }
  function wire(){
    $list.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{ stack.push({id:b.dataset.open,name:b.dataset.name}); browse(); });
    $list.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{ const p={id:b.dataset.pick,name:b.dataset.name}; close(); try{ onPick&&onPick(p); }catch(_){} });
  }
  async function browse(){
    paintCrumbs();
    $list.innerHTML='<div class="gr-loading">Sæki möppur…</div>';
    try{
      const cur=stack[stack.length-1];
      const r=await fetch('/api/drive-folders?parent='+encodeURIComponent(cur.id)+'&limit=100');
      const j=await r.json();
      if(j.error) throw new Error(j.error);
      const folders=(j.files||[]).filter(f=>f.is_folder).sort((a,b)=>String(a.name).localeCompare(String(b.name),'is'));
      $list.innerHTML=rows(folders);
      if(stack.length>1){
        $list.insertAdjacentHTML('afterbegin', `<div style="display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:2px solid var(--line);background:var(--tbl-header)">
          <span style="flex:1;font-size:12.5px;color:var(--ink-2)">Þessi mappa: <b>${esc2(cur.name)}</b></span>
          <button class="gr-btn gr-btn-primary" data-pick="${esc2(cur.id)}" data-name="${esc2(cur.name)}" type="button" style="padding:4px 9px;font-size:11.5px">✓ Velja þessa</button>
        </div>`);
      }
      wire();
    }catch(e){ $list.innerHTML='<div class="gr-loading">Villa: '+esc2(String(e&&e.message||e))+'</div>'; }
  }
  async function search(){
    const q=$q.value.trim(); if(!q) return browse();
    $crumbs.innerHTML='<span style="color:var(--muted)">Leitarniðurstöður — smelltu á „Opna ▸" til að fletta þaðan</span>';
    $list.innerHTML='<div class="gr-loading">Leita…</div>';
    try{
      const r=await fetch('/api/drive-folders?q='+encodeURIComponent(q)+'&limit=60');
      const j=await r.json(); if(j.error) throw new Error(j.error);
      $list.innerHTML=rows((j.files||[]).filter(f=>f.is_folder)); wire();
    }catch(e){ $list.innerHTML='<div class="gr-loading">Villa: '+esc2(String(e&&e.message||e))+'</div>'; }
  }
  bg.querySelector('#dfp-search').onclick=search;
  $q.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); search(); } });
  // Debounced live-leit meðan skrifað er (400ms); tómt → aftur í flettu-sýn.
  let _dfpT=null;
  $q.addEventListener('input',()=>{ clearTimeout(_dfpT); _dfpT=setTimeout(()=>{ (($q.value.trim())?search:browse)(); },400); });
  browse();
}
//§ openDrivePicker
// Endurnýtanlegt samheiti (verkefnalisti-beiðni 5606a0f5): openDrivePicker(onPick, opts)
// opts: { startId?, startName?, title? }. Skilar {id,name} um onPick.
function openDrivePicker(onPick, opts){ return openDriveFolderPicker(onPick, opts); }
//§ tbkKlstMilli

// Yfirvinnu-skipting (verkefnalisti-beiðni 2026-07-08): þegar „Yfirvinna" er
// hakað í Tímaskýrslunni telst hver dagur per starfsmann upp að þröskuldinum
// (sjálfgefið 8 klst/dag) sem dagvinna og allt umfram sem yfirvinna. Skiptingin
// er reiknuð á (starfsmaður, dagur) — margar færslur sama dag leggjast saman
// áður en þröskuldurinn er borinn við. Notað af modal + PDF + prenti.
// 16.11.2026 — vistað eintak Tímaskýrslu (state.ui.timabok_edits[verk|mánuður]) er ÓGILT fyrir samreikning þegar það nær
// ekki aftur fyrir upphaf mánaðarins þótt tímabil draganna geri það. Tindasel okt+nóv: eintak með nóvember einum (125 klst)
// réð samanburði, innfelldu Tímaskýrslunni og PDF síðu 2 á drögum upp á 152,84 klst — ein línubreyting hefði lækkað
// reikninginn um 425 þús. kr án viðvörunar. `fra` = period_from draganna (YYYY-MM-DD); venjulegur mánuður er alltaf gildur.
// Klukkustundir milli INN og ÚT („07:58", „7.58", „758", „16:50") með tveimur aukastöfum; yfir miðnætti leggst sólarhringur við.
// null ef annað hvort er ekki gild klukka — þá stendur TÍMAR-reiturinn eins og hann var.
function tbkKlstMilli(inn, ut){
  const kl = s => { const m = String(s == null ? '' : s).trim().match(/^(\d{1,2})[:.,]?(\d{2})$/); if(!m) return null; const h = +m[1], mi = +m[2]; return (h > 24 || mi > 59) ? null : h * 60 + mi; };
  const a = kl(inn), b = kl(ut); if(a == null || b == null) return null;
  let d = b - a; if(d < 0) d += 24 * 60;
  return Math.round(d / 60 * 100) / 100;
}
//§ tbkEditGilt
function tbkEditGilt(saved, month, fra){
  if(!saved || !Array.isArray(saved.rows)) return false;
  const m1 = String(month||'') + '-01';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(fra||'')) || !(String(fra) < m1)) return true;
  return saved.rows.some(r => r && r.date && String(r.date) < m1);
}
//§ tbkYfSplit
function tbkYfSplit(rows, yfCfg){
  const on = !!(yfCfg && yfCfg.on);
  const thr = (yfCfg && Number(yfCfg.thr) > 0) ? Number(yfCfg.thr) : 8;
  const byEmp = {}, byDay = {};
  let total = 0;
  for(const r of rows){
    const h = Number(r.hours)||0; total += h;
    const e = r.employee||'—';
    const em = (byEmp[e] = byEmp[e]||{ days:new Set(), hours:0, dv:0, yf:0 });
    em.hours += h; if(r.date) em.days.add(r.date);
    const k = e+'\u0001'+(r.date||'');
    (byDay[k] = byDay[k]||{ e, h:0 }).h += h;
  }
  let dv = 0, yf = 0;
  if(on){
    for(const k of Object.keys(byDay)){
      const d = byDay[k];
      const dvd = Math.min(d.h, thr), yfd = Math.max(0, d.h - thr);
      dv += dvd; yf += yfd;
      byEmp[d.e].dv += dvd; byEmp[d.e].yf += yfd;
    }
  } else {
    dv = total;
    for(const e of Object.keys(byEmp)) byEmp[e].dv = byEmp[e].hours;
  }
  return { on, thr, total, dv, yf, byEmp };
}
//§ tbkRowSplit
// Per-röð skipting (verkefnalisti 65adc9e7): dreifir dagvinnu/yfirvinnu dagsins
// niður á einstakar færslur. Innan sama (starfsmanns, dags) er röðunin eftir
// Inn-tíma (svo fyrstu tímar dagsins eru dagvinna) óháð birtingarröð — summa
// per dag stemmir alltaf við tbkYfSplit. Skilar fylki samsíða rows.
function tbkRowSplit(rows, yfCfg){
  const on = !!(yfCfg && yfCfg.on);
  const thr = (yfCfg && Number(yfCfg.thr) > 0) ? Number(yfCfg.thr) : 8;
  const out = rows.map(r=>({ dv: Number(r.hours)||0, yf: 0 }));
  if(!on) return out;
  const groups = {};
  rows.forEach((r,i)=>{ const k=(r.employee||'—')+'\u0001'+(r.date||''); (groups[k]=groups[k]||[]).push(i); });
  for(const k of Object.keys(groups)){
    const idx = groups[k].slice().sort((a,b)=> String(rows[a].time_in||'99:99').localeCompare(String(rows[b].time_in||'99:99')) || a-b);
    let used = 0;
    for(const i of idx){
      const h = Number(rows[i].hours)||0;
      const dv = Math.max(0, Math.min(h, thr - used));
      used += h;
      out[i].dv = dv; out[i].yf = h - dv;
    }
  }
  return out;
}
//§ tbkThrTxt
// „8" án aukastafa, „7,5" með — fyrir merkimiða.
function tbkThrTxt(thr){ return thr % 1 ? (Number(thr)).toLocaleString('is-IS') : String(thr); }
//§ tbkSavedYf
// Sjálfgefin yfirvinnu-stilling fyrir (verkstaður, mánuð) — það sem síðast var
// vistað í Tímaskýrslu-glugganum. PDF/prent utan gluggans nota þetta líka.
function tbkSavedYf(name, month){
  try{ return (((state.ui||{}).timabok_edits||{})[name+'|'+month]||{}).yfirvinna || null; }catch(_){ return null; }
}
//§ buildAndSaveTimabokPdf

// Build the Tímaskýrsla PDF (vector) and upload to Drive.
async function buildAndSaveTimabokPdf(name, month, rows, overwrite, yfCfg){
  const fileName = bhPdfName('Tímaskýrsla', { ws:name, month });
  // Geymt á Supabase (ekkert Google-innskráning) — sést strax í „Vistuð PDF-skjöl".
  const meta = { fileName, worksite_name:name, work_month:month, doc_type:'timabok_pdf', overwrite };
  // Nýja skjalaútlitið fyrst (30.12.2026); gamli teiknarinn hér að neðan er varaleiðin.
  const nytt = await snidPdfVista('Tímaskýrsla', S => S.skjal({ titill:'Tímaskýrsla — '+name, sidur:[snidTimabokSida(S, name, month, rows, yfCfg)], css:snidBhCss() }), meta);
  if(nytt) return nytt;
  const lib = await loadJsPdf();
  const logo = await bhLogoDataUrl();
  const doc = new lib.jsPDF({ unit:'pt', format:'a4', compress:true });
  doc.__playfair = await bhPdfPlayfair(doc);
  drawTimabokPage(doc, logo, name, month, rows, yfCfg);
  return bhSavePdfToSupabase(doc, meta);
}
//§ bhPdfPlayfair
async function bhPdfPlayfair(doc){
  try{
    if(_bhPlayfairTtf === null){
      const r = await fetch('https://fonts.gstatic.com/s/playfairdisplay/v40/nuFvD-vYSZviVYUb_rj3ij__anPXJzDwcbmjWBN2PKeiukDQ.ttf');
      if(!r.ok) throw new Error('HTTP '+r.status);
      const b = new Uint8Array(await r.arrayBuffer()); let s = '';
      for(let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
      _bhPlayfairTtf = btoa(s);
    }
    if(!_bhPlayfairTtf) return false;
    doc.addFileToVFS('PlayfairDisplay-Bold.ttf', _bhPlayfairTtf);
    doc.addFont('PlayfairDisplay-Bold.ttf', 'Playfair', 'bold');
    return true;
  }catch(_){ _bhPlayfairTtf = ''; return false; }
}
//§ bhPdfHaus
function bhPdfHaus(doc, logo, lina1, lina2){
  const W = doc.internal.pageSize.getWidth(), R = W - BH_PDF_L;
  if(logo){ try{ doc.addImage(logo, bhLogoFmt(logo), BH_PDF_L, 46, 144, 44); }catch{} }
  doc.setFont('times','bold'); doc.setFontSize(12.5); doc.setTextColor(26); doc.text('Brunahólf ehf', R, 61, { align:'right' });
  doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(110);
  if(lina1) doc.text(lina1, R, 74, { align:'right' });
  if(lina2) doc.text(lina2, R, 87, { align:'right' });
  doc.setDrawColor(17); doc.setLineWidth(1.4); doc.line(BH_PDF_L, 107, R, 107);
}
//§ bhPdfMerki
function bhPdfMerki(doc, txt, x, y, align){   // lítill grár hástafa-merkimiði („VERKSTAÐUR")
  doc.setFont('helvetica','bold'); doc.setFontSize(6.5); doc.setTextColor(110);
  try{ doc.setCharSpace(0.8); }catch(_){}
  doc.text(String(txt).toUpperCase(), x, y, align ? { align } : undefined);
  try{ doc.setCharSpace(0); }catch(_){}
}
//§ bhPdfTitill
function bhPdfTitill(doc, txt, y, maxW){   // heiti verkstaðar — skilar grunnlínu síðustu línu
  if(doc.__playfair) doc.setFont('Playfair','bold'); else doc.setFont('times','bold');
  doc.setFontSize(21); doc.setTextColor(26);
  const lines = doc.splitTextToSize(String(txt||''), maxW);
  doc.text(lines, BH_PDF_L, y);
  return y + (lines.length - 1) * 25;
}
//§ drawTimabokPage

// Teiknar Tímaskýrsluna á NÚVERANDI síðu skjalsins — deilt með samsetta PDF-inu
// (buildAndSaveCombinedPdf) svo ein teikning gildi fyrir bæði.
function drawTimabokPage(doc, logo, name, month, rows, yfCfg){
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), L = BH_PDF_L, R = W - L;
  const MAN = ['Janúar','Febrúar','Mars','Apríl','Maí','Júní','Júlí','Ágúst','September','Október','Nóvember','Desember'];
  const [yy, mm] = String(month||'').split('-');
  bhPdfHaus(doc, logo, 'Tímaskýrsla · fylgiskjal með reikningi', mm ? MAN[+mm-1]+' '+yy : monthLabelStatic(month));
  bhPdfMerki(doc, 'Mæting starfsmanna', L, 136);
  const ty = bhPdfTitill(doc, name, 161, R - L);
  const sorted = rows.slice().sort((a,b)=> String(a.date).localeCompare(String(b.date)) || String(a.employee).localeCompare(String(b.employee),'is'));
  // Yfirvinnu-skipting: sjálfgefið það sem var vistað með eintakinu (svo PDF
  // utan gluggans — t.d. endurprentun — noti sömu stillingu).
  if(yfCfg === undefined) yfCfg = tbkSavedYf(name, month);
  const t = tbkYfSplit(sorted, yfCfg);
  const dmy = s => { const p=String(s||'').split('-'); return p.length===3? `${p[2]}/${p[1]}/${p[0]}` : (s||''); };
  const rsPdf = tbkRowSplit(sorted, { on: t.on, thr: t.thr });   // per-röð ÐV/YF dálkar (65adc9e7)
  const nafn = e => String(e||'').replace(/(^|[\s-])(\p{Ll})/gu, (m, sp, ch) => sp + ch.toUpperCase());   // „lukasz“ → „Lukasz“ (aðeins birting)
  const hh = (txt, al) => ({ content: txt, styles: { halign: al || 'left' } });
  // Eitt blað þegar það kemst fyrir (Agnar 28.12.2026: síðasti starfsmaðurinn datt einn á nýtt blað). Línubilið er reiknað út frá
  // fjölda raða: fullt bil ef pláss er, annars þéttara, og letrið í 8 pt sem síðasta úrræði. Komist það samt ekki fyrir heldur
  // skýrslan fullu bili á fleiri blöðum og samantektin helst heil. Hæð raðar í autoTable = letur × 1,15 + bil uppi og niðri.
  const nEmp = Object.keys(t.byEmp).length, HAUS = 6.5 * 1.15 + 7, NEDST = 28;
  const fast = (ty + 30) + HAUS + 20 + (t.on ? 34 : 0) + 38 + 22 + HAUS + NEDST + 4;   // allt nema raðirnar sjálfar
  const kemst = (letur, bil, bilE) => fast + sorted.length * (letur * 1.15 + 2 * bil) + nEmp * (letur * 1.15 + 2 * bilE) <= H;
  let letur = 9, bil = 8.5, bilE = 7;
  for(const [l, minnst] of [[9, 3], [8, 2]]){
    let p = 8.5; while(p > minnst && !kemst(l, p, Math.min(7, p))) p -= 0.25;
    if(kemst(l, p, Math.min(7, p))){ letur = l; bil = p; bilE = Math.min(7, p); break; }
  }
  doc.autoTable({
    startY: ty + 30, theme:'plain',
    head: t.on
      ? [[hh('DAGSETNING'), hh('STARFSMAÐUR'), hh('INN','right'), hh('ÚT','right'), hh('DAGVINNA','right'), hh('YFIRVINNA','right'), hh('TÍMAR','right')]]
      : [[hh('DAGSETNING'), hh('STARFSMAÐUR'), hh('INN','right'), hh('ÚT','right'), hh('TÍMAR','right')]],
    body: sorted.map((r,i)=> t.on
      ? [dmy(r.date), nafn(r.employee), r.time_in||'', r.time_out||'', _phr(rsPdf[i].dv), rsPdf[i].yf>0?_phr(rsPdf[i].yf):'', _phr(r.hours)]
      : [dmy(r.date), nafn(r.employee), r.time_in||'', r.time_out||'', _phr(r.hours)]),
    headStyles: BH_PDF_HEAD, bodyStyles: { ...BH_PDF_BODY, fontSize:letur, cellPadding:{ top:bil, bottom:bil, left:0, right:0 } },
    columnStyles: t.on
      ? { 0:{ cellWidth:92 }, 1:{ cellWidth:'auto' }, 2:{ cellWidth:46, halign:'right' }, 3:{ cellWidth:50, halign:'right' }, 4:{ cellWidth:60, halign:'right' }, 5:{ cellWidth:60, halign:'right' }, 6:{ cellWidth:56, halign:'right', fontStyle:'bold' } }
      : { 0:{ cellWidth:133 }, 1:{ cellWidth:'auto' }, 2:{ cellWidth:60, halign:'right' }, 3:{ cellWidth:65, halign:'right' }, 4:{ cellWidth:79, halign:'right', fontStyle:'bold' } },
    margin:{ left:L, right:L, bottom:NEDST },
  });
  // Samtala: þykk lína undir töflunni, „Tímar alls" + stór serif-tala (yfirvinna sundurliðuð fyrir ofan)
  let y = (doc.lastAutoTable ? doc.lastAutoTable.finalY : ty + 60);
  if(y + 20 + (t.on ? 34 : 0) + 8 > H - NEDST){ doc.addPage(); y = 60; }
  doc.setDrawColor(17); doc.setLineWidth(1.4); doc.line(L, y, R, y);
  y += 20;
  const lbl = R - 120;
  if(t.on){
    doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(110);
    doc.text('Dagvinna', lbl, y, { align:'right' }); doc.setTextColor(34); doc.text(_phr(t.dv), R, y, { align:'right' }); y += 14;
    doc.setTextColor(110); doc.text('Yfirvinna (yfir '+tbkThrTxt(t.thr)+' klst/dag)', lbl, y, { align:'right' }); doc.setTextColor(34); doc.text(_phr(t.yf), R, y, { align:'right' }); y += 20;
  }
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(26); doc.text('Tímar alls', lbl, y, { align:'right' });
  doc.setFont('times','bold'); doc.setFontSize(16); doc.text(_phr(t.total), R, y + 1, { align:'right' });
  // Samantekt á starfsmann
  let y2 = y + 38;
  if(y2 + 22 + HAUS + nEmp * (letur * 1.15 + 2 * bilE) > H - NEDST){ doc.addPage(); y2 = 60; }   // samantektin er aldrei klofin
  doc.setFont('times','bold'); doc.setFontSize(12); doc.setTextColor(26); doc.text('Samantekt á starfsmann', L, y2);
  doc.setDrawColor(90); doc.setLineWidth(0.9); doc.line(L, y2 + 9, R, y2 + 9);
  const empRows = Object.keys(t.byEmp).sort((a,b)=>a.localeCompare(b,'is')).map(e=>{
    const m = t.byEmp[e];
    return t.on ? [nafn(e), String(m.days.size), _phr(m.dv), _phr(m.yf), _phr(m.hours)] : [nafn(e), String(m.days.size), _phr(m.hours)];
  });
  doc.autoTable({ startY: y2 + 22, theme:'plain',
    head: t.on ? [[hh('STARFSMAÐUR'), hh('DAGAR','right'), hh('DAGVINNA','right'), hh('YFIRVINNA','right'), hh('TÍMAR','right')]] : [[hh('STARFSMAÐUR'), hh('DAGAR','right'), hh('TÍMAR','right')]],
    body: empRows,
    headStyles: { ...BH_PDF_HEAD, lineWidth:{ bottom:0.5 }, lineColor:[200,200,200] }, bodyStyles: { ...BH_PDF_BODY, fontSize:letur, cellPadding:{ top:bilE, bottom:bilE, left:0, right:0 } },
    columnStyles: t.on
      ? { 1:{ cellWidth:50, halign:'right' }, 2:{ cellWidth:70, halign:'right' }, 3:{ cellWidth:70, halign:'right' }, 4:{ cellWidth:66, halign:'right', fontStyle:'bold' } }
      : { 1:{ cellWidth:60, halign:'right' }, 2:{ cellWidth:79, halign:'right', fontStyle:'bold' } },
    margin:{ left:L, right:L, bottom:NEDST } });
}
//§ buildAndSaveEfnislistiPdf

// Build the Efnislisti (invoice prep) PDF from the editor's computed numbers, upload to Drive.
async function buildAndSaveEfnislistiPdf(name, month, data, overwrite){
  const fileName = bhPdfName('Efnislisti', { ws:data.ws||name, month });
  const meta = { fileName, worksite_name:name, work_month:month, doc_type:'efnislisti_pdf', overwrite };
  // Nýja skjalaútlitið fyrst (30.12.2026). Skili það null (snið vantar · neyðarrofi · teikning brást) teiknar gamli teiknarinn hér að neðan.
  const nytt = await snidPdfVista('Efnislisti', S => S.skjal({ titill:'Efnislisti — '+(data.ws||name), sidur:[snidEfnislistiSida(S, data)], css:snidBhCss() }), meta);
  if(nytt) return nytt;
  const lib = await loadJsPdf();
  const logo = await bhLogoDataUrl();
  const doc = new lib.jsPDF({ unit:'pt', format:'a4', compress:true });
  doc.__playfair = await bhPdfPlayfair(doc);
  drawEfnislistiPage(doc, logo, data);
  return bhSavePdfToSupabase(doc, meta);
}
//§ buildAndSaveGatEfnislistiPdf

// Heklureitur — Efnislisti · göt (06.10.2026): brunalokanir per gatastærð, sama haus og Efnislistinn.
// Vistað sem efnislisti_pdf svo það birtist í „Vistuð PDF-skjöl", Kröfu yfirliti og fylgi bókun.
async function buildAndSaveGatEfnislistiPdf(name, month, data, overwrite){
  const fileName = bhPdfName('Efnislisti', { ws:data.ws||name, month });
  const meta = { fileName, worksite_name:name, work_month:month, doc_type:'efnislisti_pdf', overwrite };
  // Nýja skjalaútlitið fyrst (30.12.2026); gamli teiknarinn hér að neðan er varaleiðin.
  const nytt = await snidPdfVista('Efnislisti (göt)', S => S.skjal({ titill:'Efnislisti — '+(data.ws||name), sidur:[snidGatEfnislistiSida(S, data)], css:snidBhCss() }), meta);
  if(nytt) return nytt;
  const lib = await loadJsPdf();
  const logo = await bhLogoDataUrl();
  const doc = new lib.jsPDF({ unit:'pt', format:'a4', compress:true });
  drawGatEfnislistiPage(doc, logo, data);
  return bhSavePdfToSupabase(doc, meta);
}
//§ drawGatEfnislistiPage
function drawGatEfnislistiPage(doc, logo, data){
  const W = doc.internal.pageSize.getWidth();
  const dmy = s => { const p=String(s||'').split('-'); return p.length===3? `${p[2]}/${p[1]}/${p[0]}` : (s||''); };
  let y = 40;
  if(logo){ try{ doc.addImage(logo, bhLogoFmt(logo), 40, y, 150, 46); }catch{} }
  doc.setFont('helvetica','italic'); doc.setFontSize(11); doc.setTextColor(90); doc.text('Verðskrá / tilboð', 40, y+60);
  doc.setTextColor(20); doc.setFont('helvetica','normal');
  y += 80;
  doc.setFontSize(12.5); doc.text(dmy(data.fra)+' til '+dmy(data.til), 40, y);
  doc.setFont('helvetica','bold'); doc.setFontSize(16); doc.text(data.ws||'', 40, y+20);
  doc.setFont('helvetica','normal'); doc.setFontSize(11.5); doc.setTextColor(60);
  let by = y+38;
  if(data.cust){ doc.text(data.cust, 40, by); by+=15; }
  if(data.kt){ doc.text('kt. '+data.kt, 40, by); by+=15; }
  if(data.addr){ doc.text(data.addr, 40, by); by+=15; }
  if(data.vegna){ by += 4; const vl = doc.splitTextToSize('Vegna: '+data.vegna, 515); doc.text(vl, 40, by); by += 15*vl.length; }
  doc.setTextColor(20);
  const kr = n => _pkr(n);
  const bodyRows = [[{ content:'Brunalokanir', colSpan:4, styles:{ fontStyle:'bold', fillColor:[245,245,245], textColor:20 } }]];
  (data.lines||[]).forEach(l => bodyRows.push([l.label, kr(l.price), String(l.qty), kr(l.total)]));
  if(data.stadf > 0){   // 02.11.2026: hakið „Rukka staðfestingu brunalokana" í Efnislista · göt
    bodyRows.push([{ content:'Aukagjöld', colSpan:4, styles:{ fontStyle:'bold', fillColor:[245,245,245], textColor:20 } }]);
    bodyRows.push(['Staðfesting brunalokana', kr(data.stadf), '1', kr(data.stadf)]);
  }
  const foot = [
    [{content:'Samtals án vsk', colSpan:3, styles:{halign:'right',fontStyle:'italic'}}, {content:kr(data.net), styles:{halign:'right'}}],
    [{content:'Vsk ('+(data.vskPct||24)+'%)', colSpan:3, styles:{halign:'right',fontStyle:'italic'}}, {content:kr(data.vsk), styles:{halign:'right'}}],
    [{content:'Samtals með vsk', colSpan:3, styles:{halign:'right',fontStyle:'bold'}}, {content:kr(data.total), styles:{halign:'right',fontStyle:'bold'}}],
  ];
  doc.autoTable({
    startY: Math.max(by+8, y+40),
    head: [[ '', {content:'Án vsk',styles:{halign:'right'}}, {content:'Magn',styles:{halign:'right'}}, {content:'Samtals',styles:{halign:'right'}} ]],
    body: bodyRows, foot,
    styles:{ font:'helvetica', fontSize:12, cellPadding:4.5 },
    headStyles:{ fillColor:[255,255,255], textColor:90, fontStyle:'italic', fontSize:10.5, lineWidth:{bottom:0.5}, lineColor:[180,180,180] },
    footStyles:{ fillColor:[255,255,255], textColor:20, fontSize:12 },
    columnStyles:{ 1:{halign:'right'}, 2:{halign:'right'}, 3:{halign:'right'} },
    margin:{ left:40, right:40 },
  });
}
//§ buildAndSaveNlshEfnislistiPdf

// Nýi Landsspítalinn — Efnislisti · NLSH (06.10.2026): blaðið sem fer til ÞG/Landsspítalans, liggjandi
// A4 í útliti Agnars: lógó | serif-titill, svört lína, „Heildar lokanir" + „Heilar lokanir per mánuð",
// valinn mánuður með svörtum haus, strik í auðum reitum, svört samtalslína og samtölukassi.
// M = model() úr openNlshEfnislisti (sendir mánuðir frosnir). o.baraHeilar → fyrri mánuðir aðeins heilar.
async function buildAndSaveNlshEfnislistiPdf(name, month, M, o){
  const fileName = bhPdfName('Efnislisti', { ws:name, month });
  const meta = { fileName, worksite_name:name, work_month:month, doc_type:'efnislisti_pdf' };   // aldrei yfirskrifa sent skjal
  // Nýja skjalaútlitið fyrst (30.12.2026); gamli teiknarinn hér að neðan er varaleiðin.
  const nytt = await snidPdfVista('Efnislisti NLSH', S => S.skjal({ titill:'Efnislisti — '+name, sidur:[snidNlshSida(S, month, M, o)], css:snidBhCss() }), meta);
  if(nytt) return nytt;
  const lib = await loadJsPdf();
  const logo = await bhLogoDataUrl();
  const doc = new lib.jsPDF({ unit:'pt', format:'a4', orientation:'landscape', compress:true });
  drawNlshEfnislistiPage(doc, month, M, { ...(o||{}), logo });
  return bhSavePdfToSupabase(doc, meta);
}
//§ nlshSkipting
// Göt og raufametrar hvort í sínu lagi (04.12.2026, Agnar: „sýnt bara fjölda gata, það úr stokkar metrar, eða sýnt það
// aukalega"). Sama skipting á skjánum, í forskoðun/prentun og í PDF. Skilar [göt, raufar]; summurnar leggjast í Samtals.
function nlshSkipting(M){
  const r3 = x => Math.round(x*1000)/1000, cur = M.man.length - 1;
  const flokkur = (metrar, label) => {
    const R = M.rows.filter(r => !!r.v.metrar === metrar);
    const s = k => r3(R.reduce((a,r) => a + (Number(r[k])||0), 0));
    return { label, st:s('st'), heilar:s('heilar'), d:s('delta'), dH:s('dH'), heild:s('heild'), um:s('um'),
      man: M.man.slice(0, cur).map(m => ({ st: r3(R.reduce((a,r) => a + (Number(m.lines[r.i].delta)||0), 0)), h: r3(R.reduce((a,r) => a + (Number(m.lines[r.i].delta_heilar)||0), 0)) })) };
  };
  return [flokkur(false, 'þar af göt (stk)'), flokkur(true, 'þar af raufar (m)')];
}
//§ drawNlshEfnislistiPage
function drawNlshEfnislistiPage(doc, month, M, o){
  const W = doc.internal.pageSize.getWidth();
  const manNafn = o.manNafn || (ym => ym);
  const q = (x, d) => { const n = Number(x)||0; if(!n) return ''; return n.toLocaleString('is-IS', { minimumFractionDigits: d||0, maximumFractionDigits: d==null?2:d }); };
  const k0 = n => (Math.round(Number(n)||0)).toLocaleString('is-IS');
  const [yy, mm] = month.split('-').map(Number), sidasti = new Date(yy, mm, 0).getDate();
  const MAN_IS = ['janúar','febrúar','mars','apríl','maí','júní','júlí','ágúst','september','október','nóvember','desember'];
  const STUTT = ['jan.','feb.','mars','apr.','maí','júní','júlí','ágú.','sept.','okt.','nóv.','des.'];
  const manStutt = ym => { const [y, m] = String(ym).split('-'); return ['Jan','Feb','Mar','Apr','Maí','Jún','Júl','Ágú','Sep','Okt','Nóv','Des'][+m-1]+' '+String(y).slice(2); };
  // ── Haus ──
  let tx = 28;
  if(o.logo){ try{ doc.addImage(o.logo, bhLogoFmt(o.logo), 28, 20, 116, 36); tx = 176; }catch{} }
  if(tx > 28){ doc.setDrawColor(200); doc.setLineWidth(0.6); doc.line(160, 18, 160, 58); }
  doc.setFont('times','bold'); doc.setFontSize(19); doc.setTextColor(26); doc.text('Nýi Landsspítalinn Hringbraut', tx, 37);
  doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(102);
  doc.text('Landsspítalinn · 5.–6. hæð · Samtals kláraðir verkþættir per mánuð', tx, 51);
  doc.setFont('times','bold'); doc.setFontSize(11.5); doc.setTextColor(26); doc.text('Brunahólf ehf', W-24, 30, { align:'right' });
  doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(102);
  doc.text('Uppgjör '+MAN_IS[mm-1]+' '+yy, W-24, 42, { align:'right' });
  doc.text(String(sidasti).padStart(2,'0')+'/'+String(mm).padStart(2,'0')+'/'+yy, W-24, 53, { align:'right' });
  doc.setDrawColor(17); doc.setLineWidth(1.8); doc.line(24, 66, W-24, 66);
  // ── Tafla ──
  const cur = M.man.length - 1, BH = !!o.baraHeilar;
  const prev = M.man.slice(0, cur);
  const nR = BH ? 2 : 3;
  const D = '–', GRA = [184,184,184];
  const CUR_H = { fillColor:[26,26,26], textColor:255 }, SEPT = [236,236,236], CURB = [244,244,244];
  const fix = (t, extra) => ({ content: t.toUpperCase(), rowSpan: nR, styles: { valign:'bottom', ...(extra||{}) } });
  const grp = (t, cs, extra) => ({ content: t, colSpan: cs, styles: { halign:'center', lineWidth:{ bottom:0.5 }, lineColor:[150,150,150], ...(extra||{}) } });
  const sub = (t, extra) => ({ content: t, styles: { fontStyle:'bold', textColor:85, ...(extra||{}) } });
  const head = [[ fix('Verk nr.', { halign:'left' }), fix('Verkliðir', { halign:'left' }), fix('Fjöldi', { halign:'right' }), fix('Ein.verð\nm/vsk', { halign:'right' }),
    grp('HEILDAR LOKANIR', 2),
    ...(prev.length ? [grp(BH ? 'HEILAR LOKANIR PER MÁNUÐ' : 'LOKANIR PER MÁNUÐ', BH ? prev.length : prev.length*2)] : []),
    { ...grp(manNafn(month).toUpperCase(), 2, CUR_H), ...(BH ? {} : { rowSpan:2 }) },
    fix('Upphæð heild\nm/vsk', { halign:'right' }), fix('Upphæð í '+STUTT[mm-1]+'\nm/vsk', { halign:'right', fillColor:[226,226,226] }) ]];
  if(BH) head.push([ sub('Stakar', { halign:'right' }), sub('Heilar', { halign:'right' }), ...prev.map(m => sub(manStutt(m.month), { halign:'right' })), sub('st.', { halign:'right', ...CUR_H }), sub('heil.', { halign:'right', ...CUR_H }) ]);
  else {
    head.push([ { ...sub('Stakar', { halign:'right', valign:'bottom' }), rowSpan:2 }, { ...sub('Heilar', { halign:'right', valign:'bottom' }), rowSpan:2 }, ...prev.map(m => ({ ...sub(manStutt(m.month), { halign:'center' }), colSpan:2 })) ]);
    head.push([ ...prev.flatMap(() => [sub('st.', { halign:'right' }), sub('heil.', { halign:'right' })]), sub('st.', { halign:'right', ...CUR_H }), sub('heil.', { halign:'right', ...CUR_H }) ]);
  }
  const cell = (v, st) => ({ content: v, styles: st || {} });
  const tomt = () => cell(D, { textColor: GRA });
  const body = M.rows.map(r => [
    cell(r.v.verk_nr, { fontStyle:'bold', halign:'left' }), cell(r.v.label, { halign:'left', textColor:51 }),
    r.v.fjoldi!=null ? q(r.v.fjoldi) : '', k0(r.v.rate), q(r.st), cell(q(r.heilar, 1), { fontStyle:'bold' }),
    ...prev.flatMap(m => { const l = m.lines[r.i]; const h = l.delta_heilar ? q(l.delta_heilar, 1) : tomt();
      return BH ? [h] : [l.delta ? q(l.delta) : tomt(), h]; }),
    cell(q(r.delta), { fillColor: CURB }), cell(q(r.dH, 1), { fillColor: CURB, fontStyle:'bold' }),
    k0(r.heild), cell(k0(r.um), { fillColor: SEPT, fontStyle:'bold' }) ]);
  const hopur = vn => String(vn).split('.')[0];
  const nyHopur = M.rows.map((r, i) => i > 0 && hopur(r.v.verk_nr) !== hopur(M.rows[i-1].v.verk_nr));
  const foot = [[ '', cell('Samtals Verk + Metrar', { halign:'left' }), '', '', q(M.T.st), q(M.T.h, 1),
    ...prev.flatMap(m => { const dH = m.lines.reduce((a, l) => a + (l.delta_heilar||0), 0); return BH ? [q(dH, 1)] : [q(m.totals.delta, 1), q(dH, 1)]; }),
    cell(q(M.T.d, 1), { fillColor:[43,43,43] }), cell(q(M.T.dH, 1), { fillColor:[43,43,43] }), k0(M.T.heild), cell(k0(M.T.um), { fillColor:[58,58,58] }) ]];
  const AF = { fillColor:[242,242,242], textColor:26, fontStyle:'normal' };
  for(const g of nlshSkipting(M)) foot.push([ cell('', AF), cell(g.label, { ...AF, halign:'left' }), cell('', AF), cell('', AF), cell(q(g.st), AF), cell(q(g.heilar, 1), AF),
    ...g.man.flatMap(x => BH ? [cell(q(x.h, 1), AF)] : [cell(q(x.st), AF), cell(q(x.h, 1), AF)]),
    cell(q(g.d), AF), cell(q(g.dH, 1), AF), cell(k0(g.heild), AF), cell(k0(g.um), AF) ]);
  const nMon = (BH ? prev.length : prev.length*2) + 2;
  const lab = BH ? 108 : 78, fs = BH ? 7 : 5.4, fixW = 26 + lab + 26 + 34 + 34 + 34 + 52 + 50;
  const mw = Math.max(12, (W - 48 - fixW) / nMon);
  const colStyles = { 0:{ cellWidth:26 }, 1:{ cellWidth:lab }, 2:{ cellWidth:26 }, 3:{ cellWidth:34 }, 4:{ cellWidth:34 }, 5:{ cellWidth:34 } };
  for(let c = 0; c < nMon; c++) colStyles[6+c] = { cellWidth: mw };
  colStyles[6+nMon] = { cellWidth:52 }; colStyles[7+nMon] = { cellWidth:50 };
  doc.autoTable({
    startY: 76, head, body, foot, theme:'plain',
    styles:{ font:'helvetica', fontSize:fs, cellPadding:{ top:3.4, bottom:3.4, left:1.6, right:1.6 }, halign:'right', valign:'middle', textColor:26, overflow:'linebreak' },
    headStyles:{ fontStyle:'bold', fontSize: fs-1.3, textColor:85, fillColor:false, lineWidth:{ bottom:1.1 }, lineColor:[17,17,17] },
    bodyStyles:{ lineWidth:{ bottom:0.4 }, lineColor:[228,228,228] },
    footStyles:{ fillColor:[17,17,17], textColor:255, fontStyle:'bold', fontSize: BH ? fs-0.4 : fs-0.4, overflow:'visible' },
    columnStyles: colStyles,
    margin:{ left:24, right:24 },
    didDrawCell: (d) => {   // þykkari lína milli verkhópa (2.x · 1.x · 3.x)
      if(d.section === 'body' && nyHopur[d.row.index]){ doc.setDrawColor(150); doc.setLineWidth(0.9); doc.line(d.cell.x, d.cell.y, d.cell.x + d.cell.width, d.cell.y); }
    },
  });
  // ── Samtölukassi ──
  const bw = 250, bx = W - 24 - bw, by = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 420) + 16, bh = 52;
  doc.setDrawColor(207); doc.setLineWidth(0.6); doc.rect(bx, by, bw, bh);
  doc.setDrawColor(17); doc.setLineWidth(2.2); doc.line(bx, by, bx + bw, by);
  doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(85);
  doc.text('Upphæð í '+MAN_IS[mm-1]+' með vsk', bx + 12, by + 22);
  doc.setFont('times','normal'); doc.setFontSize(11); doc.setTextColor(17);
  const krW = doc.getTextWidth(' kr');
  doc.text(' kr', bx + bw - 12, by + 22, { align:'right' });
  doc.setFont('times','bold'); doc.setFontSize(17); doc.text(k0(M.T.um), bx + bw - 12 - krW, by + 22, { align:'right' });
  doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(85); doc.text('án vsk', bx + 12, by + 40);
  doc.setFontSize(10); doc.setTextColor(26); doc.text(k0(Math.round(M.T.um/1.24))+' kr', bx + bw - 12, by + 40, { align:'right' });
}
//§ buildAndSaveCombinedPdf

// Samsett PDF (ósk Agnars 2026-09-02): Efnislisti á síðu 1, Tímaskýrsla á síðu 2.
// Geymt sem efnislisti_pdf (pdf-store þekkir aðeins tvær tegundir) undir eigin
// titli — fer með í „Senda kröfu" viðhengin og birtist í „Vistuð PDF-skjöl".
async function buildAndSaveCombinedPdf(name, month, data, rows, yfCfg, overwrite){
  const fileName = bhPdfName('Efnislisti', { ws:data.ws||name, month }); // nafnið sem Agnar bað um — 2 síður samt
  // Eigin tegund (04.09.2026) svo samsetta skjalið sjáist sér í Kröfuyfirliti og skjalalistum.
  const meta = { fileName, worksite_name:name, work_month:month, doc_type:'efnislisti_timabok_pdf', overwrite };
  // Nýja skjalaútlitið fyrst (30.12.2026): efnislistinn fremst, tímaskýrslan á eftir. Gamli teiknarinn hér að neðan er varaleiðin.
  const nytt = await snidPdfVista('Efnislisti og tímaskýrsla', S => S.skjal({ titill:'Efnislisti — '+(data.ws||name), sidur:[snidEfnislistiSida(S, data), snidTimabokSida(S, name, month, rows, yfCfg)], css:snidBhCss() }), meta);
  if(nytt) return nytt;
  const lib = await loadJsPdf();
  const logo = await bhLogoDataUrl();
  const doc = new lib.jsPDF({ unit:'pt', format:'a4', compress:true });
  doc.__playfair = await bhPdfPlayfair(doc);
  drawEfnislistiPage(doc, logo, data);
  doc.addPage();
  drawTimabokPage(doc, logo, name, month, rows, yfCfg);
  return bhSavePdfToSupabase(doc, meta);
}
//§ tbkLoadRows
// Tímaskýrslu-raðir fyrir samsetta PDF-ið: vistað eintak (timabok_edits, sama
// og Tímabókar-glugginn sýnir) ef til, annars beint úr Tímaveru.
async function tbkLoadRows(name, month, period){
  const saved0 = (state.ui && state.ui.timabok_edits && state.ui.timabok_edits[name+'|'+month]) || null;
  const saved = tbkEditGilt(saved0, month, period && period.from) ? saved0 : null;   // 16.11.2026: sjá tbkEditGilt
  const yf = (saved && saved.yfirvinna)
    ? { on: !!saved.yfirvinna.on, thr: (Number(saved.yfirvinna.thr) > 0 ? Number(saved.yfirvinna.thr) : 8) }
    : { on:false, thr:8 };
  if(saved && Array.isArray(saved.rows)) return { rows: saved.rows.map(r=>({...r})), yf };
  if(!name || !/^\d{4}-\d{2}$/.test(String(month))) return { rows:[], yf };
  const qs = (period && period.from && period.to) ? ('from=' + period.from + '&to=' + period.to) : ('month=' + encodeURIComponent(month));
  const resp = await fetch(`/api/timabok?worksite=${encodeURIComponent(name)}&${qs}`);
  const j = await resp.json().catch(()=>({}));
  if(!resp.ok) throw new Error(j.error || ('HTTP '+resp.status));
  const rows = (j.rows||[]).map(r=>({ date:r.date||'', employee:r.employee||'', time_in:r.time_in||'', time_out:r.time_out||'', hours:Number(r.hours)||0, project:r.project||'' }));
  return { rows, yf };
}
//§ drawEfnislistiPage
// Teiknar Efnislistann á NÚVERANDI síðu skjalsins (deilt með samsetta PDF-inu).
// Útlit 06.10.2026 (Agnar, „Report redesign"): VERKSTAÐUR + heiti í Playfair · VERKKAUPI til hægri ·
// LIÐUR / EIN.VERÐ ÁN VSK / MAGN / SAMTALS ÁN VSK · hópar (Akstur/Efni/Aukagjöld) með serif-fyrirsögn ·
// samtölur til hægri með þykkri línu og stórri serif-upphæð.
function drawEfnislistiPage(doc, logo, data){
  const c = data.c, rt = data.rate;
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), L = BH_PDF_L, R = W - L;
  const dmy = s => { const p=String(s||'').split('-'); return p.length===3? `${p[2]}/${p[1]}/${p[0]}` : (s||''); };
  const kr = n => _pkr(n);
  const klst = h => _phr(h) + ' klst';
  const magn = q => { const n = Number(q)||0; return n % 1 ? n.toLocaleString('is-IS', { minimumFractionDigits:2, maximumFractionDigits:2 }) : n.toLocaleString('is-IS'); };
  // Haus (2026-09-02: lógóið; „Verðskrá / tilboð" + tímabil til hægri)
  bhPdfHaus(doc, logo, 'Verðskrá / tilboð', data.dateText || (dmy(data.fra)+' til '+dmy(data.til)));
  // Verkstaður (vinstri) og verkkaupi (hægri)
  bhPdfMerki(doc, 'Verkstaður', L, 138);
  const ty = bhPdfTitill(doc, data.ws||'', 163, (data.cust || data.kt) ? R - L - 200 : R - L);
  let ly = ty;
  if(data.vegna){   // „Vegna"-reiturinn (23e179a) — aðeins ef eitthvað er skrifað
    doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(102);
    const vl = doc.splitTextToSize('Vegna: '+data.vegna, (data.cust || data.kt) ? R - L - 200 : R - L);
    doc.text(vl, L, ly + 17); ly += 17 + 12 * (vl.length - 1);
  }
  let ry = 134;
  if(data.cust || data.kt || data.addr){
    bhPdfMerki(doc, 'Verkkaupi', R, ry, 'right'); ry += 17;
    if(data.cust){ doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(26); doc.text(data.cust, R, ry, { align:'right' }); ry += 14; }
    doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(102);
    if(data.kt){ doc.text('kt. '+data.kt, R, ry, { align:'right' }); ry += 13; }
    if(data.addr){ doc.text(data.addr, R, ry, { align:'right' }); ry += 13; }
  }
  if(data.tilv){ doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(102); doc.text('Tilvísun: '+data.tilv, R, ry, { align:'right' }); ry += 13; }   // 12.10.2026 (LSH 21727)
  // Línur
  const body = [], tvilit = {}, hopar = new Set();
  const sec = t => { hopar.add(body.length); body.push([{ content:t, colSpan:4 }]); };
  const line = (l, p, m, tot, feitt) => body.push([l, p!=null?kr(p):'', m!=null?m:'', feitt ? { content: kr(tot), styles:{ fontStyle:'bold' } } : kr(tot)]);
  if(c.dvH>0) line('Dagvinna', c.dvR, klst(c.dvH), c.dvAmt, true);
  if(c.evH>0) line('Yfirvinna', c.evR, klst(c.evH), c.evAmt, true);
  if(c.km>0||c.fr>0||c.gj>0) sec('Akstur');
  if(c.km>0) line('Ekinn km.', rt.km, magn(c.km), c.kmAmt);
  if(c.fr>0) line('Ekin ferð', rt.ferd, magn(c.fr), c.frAmt);
  if(c.gj>0) line('Akstursgjald', c.gj, '1', c.gjAmt);
  const mats = (c.matLines||[]).filter(m=>m.qty>0||m.total>0);
  if(mats.length){ sec('Efni'); mats.forEach(m=> line(m.label, m.price, magn(m.qty), m.total)); }
  if(c.sma>0||c.stadf>0) sec('Aukagjöld');
  if(c.sma>0){ tvilit[body.length] = ['Smáhlutagjald', ' (hanskar, þurrkur o.fl.)']; line('Smáhlutagjald (hanskar, þurrkur o.fl.)', rt.sma, klst(c.dvH+c.evH), c.sma); }
  if(c.stadf>0) line('Staðfesting brunaþéttinga', rt.stadf, '1', c.stadf);
  if(c.disc>0) body.push(['Afsláttur ('+(c.discPct%1?c.discPct.toFixed(1):c.discPct)+'%)', '', '', '−'+kr(c.disc)]);
  const hh = (txt, al) => ({ content: txt, styles: { halign: al || 'left' } });
  doc.autoTable({
    startY: Math.max(ly + 34, ry + 18), theme:'plain',
    head: [[hh('LIÐUR'), hh('EIN.VERÐ ÁN VSK','right'), hh('MAGN','right'), hh('SAMTALS ÁN VSK','right')]],
    body,
    headStyles: BH_PDF_HEAD, bodyStyles: BH_PDF_BODY,
    columnStyles:{ 0:{ cellWidth:'auto' }, 1:{ cellWidth:110, halign:'right' }, 2:{ cellWidth:72, halign:'right' }, 3:{ cellWidth:102, halign:'right' } },
    margin:{ left:L, right:L },
    didParseCell: d => {
      if(d.section !== 'body') return;
      if(hopar.has(d.row.index)){ Object.assign(d.cell.styles, { font:'times', fontStyle:'bold', fontSize:11, textColor:26, lineColor:[90,90,90], lineWidth:{ bottom:0.9 }, cellPadding:{ top:17, bottom:7, left:0, right:0 } }); }
      if(tvilit[d.row.index] && d.column.index === 0) d.cell.text = [''];
    },
    didDrawCell: d => {   // „Smáhlutagjald" dökkt + „(hanskar, þurrkur o.fl.)" grátt í sama reit
      const tv = d.section === 'body' && d.column.index === 0 && tvilit[d.row.index];
      if(!tv) return;
      const yT = d.cell.y + d.cell.height / 2 + 3.1;
      doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(34); doc.text(tv[0], d.cell.x, yT);
      const w = doc.getTextWidth(tv[0]); doc.setTextColor(130); doc.text(tv[1], d.cell.x + w, yT);
    },
  });
  // Samtölur til hægri
  let y = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 300) + 28;
  if(y > H - 90){ doc.addPage(); y = 70; }
  const X = R - 225;
  doc.setFont('helvetica','normal'); doc.setFontSize(8.5);
  doc.setTextColor(110); doc.text('Samtals án vsk', X, y); doc.setTextColor(34); doc.text(kr(c.net), R, y, { align:'right' });
  doc.setTextColor(110); doc.text('Vsk ('+rt.vsk+'%)', X, y + 20); doc.setTextColor(34); doc.text(kr(c.vsk), R, y + 20, { align:'right' });
  doc.setDrawColor(17); doc.setLineWidth(1.4); doc.line(X, y + 35, R, y + 35);
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(26);
  doc.text('Samtals með vsk' + (c.fixed>0 ? ' (fast verð)' : ''), X, y + 58);
  doc.setFont('helvetica','normal'); doc.setFontSize(8.5);
  const krW = doc.getTextWidth(' kr'); doc.text(' kr', R, y + 58, { align:'right' });
  doc.setFont('times','bold'); doc.setFontSize(17); doc.text((Math.round(Number(c.displayTotal)||0)).toLocaleString('is-IS'), R - krW, y + 58, { align:'right' });
  // Athugasemdin er INNRI (Agnar 03.09.2026) — prentast EKKI á PDF né forskoðun.
}
//§ printTimabok

// Print the (possibly edited) tímaskýrsla as HTML.
async function printTimabok(name, month, rows, yfCfg){
  // Nýja skjalaútlitið fyrst (30.12.2026); bregðist það prentast gamla skjalið hér að neðan, óbreytt.
  if(snidPrenta('Tímaskýrsla til prentunar', S => S.skjal({ titill:'Tímaskýrsla — '+name+' — '+monthLabelStatic(month), sidur:[snidTimabokPrentSida(S, name, month, rows, yfCfg)], css:snidBhCss() }))) return;
  const hr = n => _phr(n);
  const dmy = s => { const p=String(s||'').split('-'); return p.length===3? `${p[2]}/${p[1]}/${p[0]}` : (s||''); };
  if(yfCfg === undefined) yfCfg = tbkSavedYf(name, month);
  const sorted = rows.slice().sort((a,b)=> String(b.date).localeCompare(String(a.date)) || String(a.employee).localeCompare(String(b.employee),'is'));
  const t = tbkYfSplit(sorted, yfCfg);
  // Per-röð ÐV/YF (65adc9e7) — Map á röð-hlutina svo ekkert `_rs` mengist inn í vistuð gögn.
  const rsArr = tbkRowSplit(sorted, { on: t.on, thr: t.thr });
  const rsMap = new Map(sorted.map((r,i)=>[r, rsArr[i]]));
  const byDate = {}; for(const r of sorted){ (byDate[r.date]=byDate[r.date]||[]).push(r); }
  const dateRows = Object.keys(byDate).sort().reverse().map(d=>{
    const list = byDate[d]; const dayH = list.reduce((s,r)=>s+(Number(r.hours)||0),0);
    const dayDv = list.reduce((s,r)=>s+((rsMap.get(r)||{}).dv||0),0), dayYf = list.reduce((s,r)=>s+((rsMap.get(r)||{}).yf||0),0);
    return list.map((r,i)=>{
      const s = rsMap.get(r)||{dv:0,yf:0};
      return `<tr><td class="d">${i===0?dmy(d):''}</td><td>${escapeHtml(r.employee)}</td><td class="c">${escapeHtml(r.time_in)}</td><td class="c">${escapeHtml(r.time_out)}</td>${t.on?`<td class="r">${hr(s.dv)}</td><td class="r">${s.yf>0?hr(s.yf):''}</td>`:''}<td class="r">${hr(r.hours)}</td></tr>`;
    }).join('')
      + (t.on
        ? `<tr class="dsum"><td></td><td colspan="3">Samtals ${dmy(d)}</td><td class="r">${hr(dayDv)}</td><td class="r">${dayYf>0?hr(dayYf):''}</td><td class="r">${hr(dayH)}</td></tr>`
        : `<tr class="dsum"><td></td><td colspan="3">Samtals ${dmy(d)}</td><td class="r">${hr(dayH)}</td></tr>`);
  }).join('');
  const totHtml = t.on
    ? `<div class="tb-tot">Dagvinna: <b>${hr(t.dv)}</b> &nbsp;·&nbsp; Yfirvinna (yfir ${tbkThrTxt(t.thr)} klst/dag): <b>${hr(t.yf)}</b> &nbsp;·&nbsp; Tímar alls: <b>${hr(t.total)}</b></div>`
    : `<div class="tb-tot">Tímar alls: <b>${hr(t.total)}</b></div>`;
  const empHead = t.on
    ? `<tr><th>Starfsmaður</th><th class="r">Dagar</th><th class="r">Dagvinna</th><th class="r">Yfirvinna</th><th class="r">Tímar</th></tr>`
    : `<tr><th>Starfsmaður</th><th class="r">Dagar</th><th class="r">Tímar</th></tr>`;
  const empRows = Object.keys(t.byEmp).sort((a,b)=>a.localeCompare(b,'is')).map(e=>{
    const m = t.byEmp[e];
    return t.on
      ? `<tr><td>${escapeHtml(e)}</td><td class="r">${m.days.size}</td><td class="r">${hr(m.dv)}</td><td class="r">${hr(m.yf)}</td><td class="r">${hr(m.hours)}</td></tr>`
      : `<tr><td>${escapeHtml(e)}</td><td class="r">${m.days.size}</td><td class="r">${hr(m.hours)}</td></tr>`;
  }).join('');
  const win = window.open('', '_blank'); if(!win){ alert('Leyfðu sprettiglugga til að prenta.'); return; }
  const logo = await bhLogoDataUrl();   // innfellt data-URL (2026-09-02), sjá printSavedInvoice
  win.document.write(`<!DOCTYPE html><html lang="is"><head><meta charset="utf-8"><title>Tímaskýrsla — ${escapeHtml(name)} — ${monthLabelStatic(month)}</title>
    <style>body{font-family:'Times New Roman',Times,serif;color:#000;margin:30px 38px}
    .tb-top{display:flex;gap:20px;align-items:center;border-bottom:2px solid #000;padding-bottom:10px;margin-bottom:16px}
    .tb-logobox{width:240px;height:80px;display:flex;align-items:center;overflow:hidden;flex:0 0 auto}
    .tb-logobox img{max-width:100%;max-height:100%;object-fit:contain}
    h1{font-size:22px;margin:0}.tb-sub{font-style:italic;color:#555;margin-top:3px}.tb-ws{font-weight:700;font-size:15px;margin-top:2px}
    table{width:100%;border-collapse:collapse;font-size:12.5px}
    th{text-align:left;border-bottom:1px solid #000;padding:4px 5px;font-size:11px;text-transform:uppercase;color:#444}
    th.r,td.r{text-align:right;white-space:nowrap}th.c,td.c{text-align:center;white-space:nowrap}
    td{padding:3px 5px}td.d{font-weight:700;white-space:nowrap}
    tr.dsum td{border-bottom:1px solid #ccc;font-style:italic;color:#555}tr.dsum td.r{font-style:normal;color:#000;font-weight:600}
    .tb-tot{margin-top:16px;border-top:2px solid #000;padding-top:8px;font-size:14px}.tb-tot b{font-size:16px}
    .tb-emp{margin-top:22px}.tb-emp h2{font-size:14px;margin:0 0 6px}.tb-emp table{width:auto;min-width:280px}
    @media print{body{margin:12mm}}</style></head><body>
    <div class="tb-top"><div class="tb-logobox"><img src="${escapeAttr(logo)}" onerror="this.style.display='none'"></div>
      <div><h1>Tímaskýrsla</h1><div class="tb-sub">Mæting starfsmanna — fylgiskjal með reikningi</div><div class="tb-ws">${escapeHtml(name)} · ${monthLabelStatic(month)}</div></div></div>
    <table><thead><tr><th>Dagsetning</th><th>Starfsmaður</th><th class="c">Inn</th><th class="c">Út</th>${t.on?'<th class="r">Dagvinna</th><th class="r">Yfirvinna</th>':''}<th class="r">Tímar</th></tr></thead><tbody>${dateRows}</tbody></table>
    ${totHtml}
    <div class="tb-emp"><h2>Samantekt á starfsmann</h2><table><thead>${empHead}</thead><tbody>${empRows}</tbody></table></div>
    <script>window.onload=function(){window.print();}<\/script></body></html>`);
  win.document.close();
}
//§ printVinnuskjal

// ── Vinnuskjal: efnislisti + tímaskýrsla á EINU blaði (beiðni Agnars 2026-09-02)
// „🖨 Prenta / PDF" gefur efnislistann einan og „🖨 Prenta" í Tímaskýrslu-glugganum
// gefur tímana eina — starfsmaður á staðnum þurfti því tvö blöð. Vinnuskjalið setur
// bæði á sama blaðið og reynir að þjappa því á eina A4-síðu í tveimur þrepum:
//   1) tímalínurnar dreifast á 1–3 dálka eftir fjölda, svo langur listi verði
//      breiður í stað þess að verða langur,
//   2) fitOnePage() í prentglugganum mælir hæðina og minnkar allt með `zoom`
//      þar til það passar. `zoom` (ekki `transform:scale`) er notað VILJANDI:
//      það hefur áhrif á umbrotið sjálft, svo hæð síðunnar minnkar með efninu.
//      transform skilur eftir upphaflegu hæðina og býr þá til auða aukasíðu.
// Skalinn stoppar í 0,45 — neðar er þetta hvort eð er ólæsilegt og þá er réttara
// að leyfa annarri síðu að fljóta með en að prenta eitthvað sem enginn les.
function printVinnuskjal(name, month, docHtml, rows, yfCfg){
  // Nýja skjalaútlitið fyrst (30.12.2026); bregðist það prentast gamla skjalið hér að neðan, óbreytt.
  if(snidPrenta('Vinnuskjal', S => S.skjal({ titill:'Vinnuskjal — '+name+' — '+monthLabelStatic(month), sidur:[snidVinnuskjalSida(S, name, month, docHtml, rows, yfCfg)], css:snidBhCss() }))) return;
  const hr = n => _phr(n);
  const dmy = s => { const p=String(s||'').split('-'); return p.length===3? `${p[2]}/${p[1]}/${p[0]}` : (s||''); };
  if(yfCfg === undefined) yfCfg = tbkSavedYf(name, month);
  // Í tímaröð (öfugt við gluggann sem sýnir nýjast efst) — fylgiskjal sem er
  // lesið ofan frá og niður með mánuðinum.
  const sorted = (rows||[]).slice().sort((a,b)=> String(a.date).localeCompare(String(b.date)) || String(a.employee).localeCompare(String(b.employee),'is'));
  const t  = tbkYfSplit(sorted, yfCfg);
  const rs = tbkRowSplit(sorted, { on: t.on, thr: t.thr });
  const nCol = sorted.length > 44 ? 3 : sorted.length > 20 ? 2 : 1;
  const per  = Math.ceil(sorted.length / nCol) || 1;
  const thead = `<tr><th>Dags.</th><th>Starfsm.</th><th class="c">Inn</th><th class="c">Út</th>${t.on?'<th class="r">Dagv.</th><th class="r">Yfirv.</th>':''}<th class="r">Tímar</th></tr>`;
  const tables = [];
  for(let ci=0; ci<nCol; ci++){
    const slice = sorted.slice(ci*per, (ci+1)*per);
    if(!slice.length) continue;
    const body = slice.map((r,i)=>{
      const s = rs[ci*per + i] || { dv:0, yf:0 };
      // Dagsetning aðeins á fyrstu línu hvers dags — en alltaf efst í dálki.
      const showD = i===0 || String(r.date) !== String(slice[i-1].date);
      return `<tr><td class="d">${showD?dmy(r.date):''}</td><td>${escapeHtml(r.employee||'')}</td><td class="c">${escapeHtml(r.time_in||'')}</td><td class="c">${escapeHtml(r.time_out||'')}</td>${t.on?`<td class="r">${hr(s.dv)}</td><td class="r">${s.yf>0?hr(s.yf):''}</td>`:''}<td class="r">${hr(r.hours)}</td></tr>`;
    }).join('');
    tables.push(`<table class="vs-t"><thead>${thead}</thead><tbody>${body}</tbody></table>`);
  }
  const empHead = t.on
    ? `<tr><th>Starfsmaður</th><th class="r">Dagar</th><th class="r">Dagv.</th><th class="r">Yfirv.</th><th class="r">Tímar</th></tr>`
    : `<tr><th>Starfsmaður</th><th class="r">Dagar</th><th class="r">Tímar</th></tr>`;
  const empRows = Object.keys(t.byEmp).sort((a,b)=>a.localeCompare(b,'is')).map(e=>{
    const m = t.byEmp[e];
    return t.on
      ? `<tr><td>${escapeHtml(e)}</td><td class="r">${m.days.size}</td><td class="r">${hr(m.dv)}</td><td class="r">${hr(m.yf)}</td><td class="r">${hr(m.hours)}</td></tr>`
      : `<tr><td>${escapeHtml(e)}</td><td class="r">${m.days.size}</td><td class="r">${hr(m.hours)}</td></tr>`;
  }).join('');
  const totTxt = t.on
    ? `Dagvinna <b>${hr(t.dv)}</b> · Yfirvinna (yfir ${tbkThrTxt(t.thr)} klst/dag) <b>${hr(t.yf)}</b> · Tímar alls <b>${hr(t.total)}</b>`
    : `Tímar alls <b>${hr(t.total)}</b>`;
  const tbkBlock = sorted.length
    ? `<div class="vs-h2">Tímaskýrsla — mæting starfsmanna</div>
       <div class="vs-cols" style="grid-template-columns:repeat(${tables.length},1fr)">${tables.join('')}</div>
       <div class="vs-foot"><div class="vs-tot">${totTxt}</div>${empRows?`<table class="vs-emp"><thead>${empHead}</thead><tbody>${empRows}</tbody></table>`:''}</div>`
    : `<div class="vs-h2">Tímaskýrsla</div><div class="vs-none">Engar tímafærslur skráðar fyrir ${escapeHtml(monthLabelStatic(month))}.</div>`;
  // Sami haus og á efnislistanum, önnur undirlína — svo blaðið segi hvað það er.
  // Finnist undirlínan ekki (breyttist markupið?) stendur skjalið samt óskaddað.
  const efni = String(docHtml||'').replace(/(<div class="gr-doc-sub">)[^<]*(<\/div>)/, '$1Vinnuskjal — efnislisti og tímaskýrsla$2');
  const win = window.open('', '_blank'); if(!win){ alert('Leyfðu sprettiglugga til að prenta.'); return; }
  win.document.write(`<!DOCTYPE html><html lang="is"><head><meta charset="utf-8"><title>Vinnuskjal — ${escapeHtml(name)} — ${monthLabelStatic(month)}</title>
    <style>
      @page{size:A4 portrait;margin:10mm}
      html,body{margin:0;padding:0;background:#fff}
      body{font-family:'Times New Roman',Times,serif;color:#000}
      #vs-page{width:190mm;margin:0 auto}
      @media screen{ #vs-page{overflow:hidden;box-shadow:0 0 0 1px #ddd;margin:10mm auto} }
      /* Efnislistinn — sama útlit og „🖨 Prenta / PDF", örlítið þéttara. */
      .gr-doc-top{margin-bottom:14px}
      .gr-doc-logo{width:150px;height:auto;display:block}
      .gr-doc-sub{font-style:italic;color:#555;margin:5px 0 0}
      .gr-doc-meta{margin-bottom:10px}.gr-doc-ws{font-weight:700}
      .gr-doc-cust{font-size:11px;margin-top:3px;line-height:1.4;color:#222}
      table.gr-efni{width:100%;border-collapse:collapse;font-size:12px}
      table.gr-efni td{padding:2px 4px}
      table.gr-efni thead td{font-style:italic;color:#555;text-align:right}
      table.gr-efni thead td:first-child{text-align:left}
      table.gr-efni td.l{text-align:left}
      table.gr-efni td.p,table.gr-efni td.m,table.gr-efni td.t{text-align:right;white-space:nowrap}
      table.gr-efni td.m{border-bottom:1px solid #000}
      table.gr-efni tr.sec td{font-weight:700;padding-top:8px}
      table.gr-efni tr.sub td{border-top:1px solid #000;padding-top:3px;text-align:right;font-style:italic;color:#555}
      table.gr-efni tr.sub td.t{font-style:normal;color:#000}
      table.gr-efni tr.grand td{border-top:1px solid #000;border-bottom:3px double #000;padding:4px;text-align:right}
      table.gr-efni tr.grand td.t{font-weight:700}
      /* Tímaskýrslan */
      .vs-h2{margin:16px 0 5px;font-size:13px;font-weight:700;border-bottom:2px solid #000;padding-bottom:3px}
      .vs-cols{display:grid;gap:14px;align-items:start}
      table.vs-t{width:100%;border-collapse:collapse;font-size:10.5px}
      table.vs-t th{text-align:left;border-bottom:1px solid #000;padding:2px 4px;font-size:9px;text-transform:uppercase;color:#444;white-space:nowrap}
      table.vs-t td{padding:1.5px 4px;border-bottom:1px solid #eee}
      table.vs-t td.d{font-weight:700;white-space:nowrap}
      .vs-t th.r,.vs-t td.r,.vs-emp th.r,.vs-emp td.r{text-align:right;white-space:nowrap}
      .vs-t th.c,.vs-t td.c{text-align:center;white-space:nowrap}
      .vs-foot{display:flex;gap:20px;align-items:flex-start;justify-content:space-between;margin-top:8px;border-top:1px solid #000;padding-top:5px}
      .vs-tot{font-size:12px}.vs-tot b{font-size:13px}
      table.vs-emp{border-collapse:collapse;font-size:10px;min-width:230px}
      table.vs-emp th{text-align:left;border-bottom:1px solid #000;padding:1px 5px;font-size:9px;text-transform:uppercase;color:#444}
      table.vs-emp td{padding:1px 5px}
      .vs-none{font-style:italic;color:#555;font-size:12px}
    </style></head><body>
    <div id="vs-page"><div id="vs-in">${efni}${tbkBlock}</div></div>
    <script>
    (function(){
      var page=document.getElementById('vs-page'), inn=document.getElementById('vs-in');
      // Nothæf hæð A4 að frádregnum 10mm spássíum, með 2mm öryggisbili svo
      // námundun ýti okkur ekki yfir á blaðsíðu tvö. 1mm = 96/25.4 CSS px.
      var avail = 275 * (96/25.4);
      function hAt(k){ inn.style.zoom = k; return page.getBoundingClientRect().height; }
      function fitOnePage(){
        var full = hAt(1);
        if(full <= avail) return;                  // passar óskalað — snertum ekkert
        // Helmingunarleit: lo = minnkun sem VITAÐ er að passar, hi = sem passar ekki.
        // Hlutfallsleg fyrsta ágiskun styttir leitina (hæð og zoom eru nær línuleg),
        // og helmingunin skilar svo STÆRSTA skala sem kemst á blaðið — hrein
        // hlutfallsreikning ein og sér undirskýtur um ~10% og prentar óþarflega smátt.
        var lo=0.45, hi=1, k=Math.max(lo, Math.min(0.999, (avail/full)*0.99));
        for(var i=0;i<7;i++){
          if(hAt(k) <= avail) lo=k; else hi=k;
          k=(lo+hi)/2;
        }
        inn.style.zoom = lo;                       // lo passar alltaf (eða er gólfið)
      }
      window.onload = function(){
        try{ fitOnePage(); }catch(e){}
        setTimeout(function(){ window.print(); }, 80);
      };
    })();
    <\/script></body></html>`);
  win.document.close();
}
//§ renderKvittanir

function renderKvittanir(t){
  const folderId = state.ui.uploadFolderId || '1MRleiwpQyqHzcSIfbbCUjPF7ujoXHd0U';
  const ep = state.ui.appsScriptUrl || '';
  const wired = !!ep;
  const tmpls = loadTemplates();
  const tmplCount = Object.keys(tmpls).length;
  $view.innerHTML = `
    <div class="section">
      <div class="card">
        <h3 style="margin:0 0 8px">📷 Taka mynd af kvittun</h3>
        <div class="helprow" style="margin:0 0 10px">Notar myndavélina á símanum og hleður beint upp í Google Drive möppuna <b>"Kvittanir & myndir"</b>.</div>
        <input type="file" id="kv-cam" accept="image/*" capture="environment" style="display:none">
        <input type="file" id="kv-img" accept="image/*" multiple style="display:none">
        <div class="btn-row">
          <button class="btn primary" id="kv-cam-btn">📷 Taka mynd</button>
          <button class="btn" id="kv-img-btn">🖼 Velja úr safni</button>
        </div>
        <div id="kv-img-status" class="helprow" style="margin-top:10px"></div>
      </div>
    </div>

    <div class="section">
      <div class="card">
        <h3 style="margin:0 0 8px">📄 Hlaða inn PDF reikningi</h3>
        <div class="helprow" style="margin:0 0 10px">Drag-droppa PDF hér — appið les texta og lætur þig velja hvaða svæði eiga að skrifast í Sheets.</div>
        <div id="kv-drop" style="border:2px dashed var(--line);border-radius:14px;padding:32px 14px;text-align:center;color:var(--muted);background:var(--bg-2);cursor:pointer">
          <div style="font-size:36px;line-height:1">📥</div>
          <div style="margin-top:6px;font-weight:700;color:var(--ink-2)">Dragðu PDF skjal hingað</div>
          <div class="helprow">eða smelltu til að velja</div>
        </div>
        <input type="file" id="kv-pdf" accept="application/pdf" style="display:none">
        <div id="kv-pdf-area" style="margin-top:14px"></div>
      </div>
    </div>

    <div class="section">
      <div class="card">
        <h3 style="margin:0 0 8px">🧠 Vistuð sniðmát</h3>
        <div class="helprow" style="margin:0 0 8px">Appið lærir af þér — þegar þú velur reiti úr reikningi býður það sama uppsetningu næst.</div>
        <div id="kv-tmpls"><div class="empty">${tmplCount?tmplCount+' sniðmát vistuð':'Engin sniðmát enn'}</div></div>
      </div>
    </div>

    ${wired ? '' : `
      <div class="section"><div class="notice">
        <strong>⚠️ Apps Script endpoint ekki stillt.</strong> Til þess að upload virki þarft þú að deploya
        Code.gs sem fylgir með (sjá Stillingar → "Apps Script endpoint").
        Á meðan getur þú samt notað PDF lesturinn og fengið textann í stað þess að senda í Sheets.
      </div></div>
    `}
  `;
  // wire camera/gallery
  const camIn = document.getElementById('kv-cam'), imgIn = document.getElementById('kv-img');
  document.getElementById('kv-cam-btn').onclick = ()=> camIn.click();
  document.getElementById('kv-img-btn').onclick = ()=> imgIn.click();
  const handleImgs = async (files)=>{
    const status = document.getElementById('kv-img-status');
    if(!files || !files.length) return;
    if(!ep){ status.innerHTML = `<span style="color:var(--gold)">Apps Script ekki stillt — opnaðu Stillingar.</span>`; return; }
    status.textContent = 'Hleður upp '+files.length+' mynd(um)...';
    let ok=0, err=0;
    for(const f of files){
      try{
        const b64 = await fileToBase64(f);
        const r = await fetch(ep, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify({
          action:'upload_image', filename:f.name||('mynd_'+Date.now()+'.jpg'), mimeType:f.type||'image/jpeg', data:b64, folderId:folderId
        })});
        const j = await r.json();
        if(j.ok) ok++; else err++;
      }catch(e){ err++; }
    }
    status.innerHTML = `✓ ${ok} sent · ${err?'✕ '+err+' mistókust':''} <a target="_blank" href="https://drive.google.com/drive/folders/${folderId}">Opna möppu</a>`;
  };
  camIn.onchange = ()=> handleImgs(camIn.files);
  imgIn.onchange = ()=> handleImgs(imgIn.files);

  // wire PDF dropzone
  const drop = document.getElementById('kv-drop'), pdfIn = document.getElementById('kv-pdf');
  drop.onclick = ()=> pdfIn.click();
  ['dragenter','dragover'].forEach(ev=> drop.addEventListener(ev, e=>{e.preventDefault();drop.style.borderColor='var(--red)';drop.style.color='var(--red-2)'}));
  ['dragleave','drop'].forEach(ev=> drop.addEventListener(ev, e=>{e.preventDefault();drop.style.borderColor='var(--line)';drop.style.color='var(--muted)'}));
  drop.addEventListener('drop', e=>{ const f=e.dataTransfer.files[0]; if(f) handlePdf(f); });
  pdfIn.onchange = ()=>{ const f=pdfIn.files[0]; if(f) handlePdf(f); };

  // list templates
  renderTemplates();
}
//§ fileToBase64

async function fileToBase64(file){
  return new Promise((res,rej)=>{
    const r=new FileReader(); r.onload=()=>res(String(r.result).split(',')[1]); r.onerror=rej; r.readAsDataURL(file);
  });
}
//§ handlePdf

async function handlePdf(file){
  const area = document.getElementById('kv-pdf-area');
  area.innerHTML = `<div class="helprow">Les PDF (${escapeHtml(file.name)})...</div>`;
  try{
    await loadPdfJs();
    const buf = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({data:buf}).promise;
    const lines = [];
    for(let p=1; p<=pdf.numPages; p++){
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      let lastY = null;
      let curLine = '';
      tc.items.forEach(it=>{
        const y = Math.round(it.transform[5]);
        if(lastY!==null && Math.abs(y-lastY)>4){
          if(curLine.trim()) lines.push(curLine.trim());
          curLine = '';
        }
        curLine += it.str + ' ';
        lastY = y;
      });
      if(curLine.trim()) lines.push(curLine.trim());
    }
    showPdfFields(file.name, lines);
  }catch(e){
    area.innerHTML = `<div class="empty">Mistókst að lesa PDF: ${escapeHtml(String(e.message||e))}</div>`;
  }
}
//§ showPdfFields

function showPdfFields(filename, lines){
  const area = document.getElementById('kv-pdf-area');
  const tmpls = loadTemplates();
  // try to detect vendor from first lines
  const firstChunk = lines.slice(0,8).join(' \\ ').slice(0,200);
  // pick guesses for fields
  const guess = autoGuess(lines);
  // find template by vendor
  let useTmpl = null;
  for(const k in tmpls){ if(firstChunk.toLowerCase().includes(k.toLowerCase())){ useTmpl = tmpls[k]; break; } }
  const linesHtml = lines.map((l,i)=>`<div class="pdf-line" data-i="${i}" style="padding:6px 8px;border-radius:6px;cursor:pointer;line-height:1.4">${escapeHtml(l)}</div>`).join('');
  const fieldsHtml = PDF_FIELDS.map(f=>{
    const v = (useTmpl && useTmpl[f.key]) || guess[f.key] || '';
    return `
      <div style="margin-bottom:8px">
        <label style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.6px;font-weight:700">${f.label}</label>
        <div style="display:flex;gap:6px">
          <input data-fk="${f.key}" value="${escapeAttr(v)}" style="flex:1;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--input-bg);color:var(--ink)">
          <button class="btn ghost" data-pickfk="${f.key}" style="padding:8px 10px;flex:0 0 auto;font-size:11px">Velja úr texta</button>
        </div>
      </div>`;
  }).join('');
  area.innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div>
        <div class="group-title"><strong>Texti úr PDF</strong><div class="line"></div></div>
        <div id="pdf-lines" style="max-height:420px;overflow:auto;background:var(--navy);border:1px solid var(--line);border-radius:10px;padding:6px;font-size:12.5px;color:var(--ink-2)">${linesHtml}</div>
        <div class="helprow">Smelltu á línu eftir að þú smellir á "Velja úr texta" hjá reit.</div>
      </div>
      <div>
        <div class="group-title"><strong>Reikningsreitir</strong><div class="line"></div></div>
        ${fieldsHtml}
        <div class="btn-row" style="margin-top:12px">
          <button class="btn ghost" id="pdf-save-tmpl">Vista sniðmát</button>
          <button class="btn primary" id="pdf-send">Senda í Sheets</button>
        </div>
        <div id="pdf-status" class="helprow" style="margin-top:8px"></div>
      </div>
    </div>
  `;
  let pickingFor = null;
  area.querySelectorAll('[data-pickfk]').forEach(b=>{
    b.onclick = ()=>{ pickingFor = b.dataset.pickfk; b.textContent='Smelltu á línu...'; setTimeout(()=>{b.textContent='Velja úr texta'},4000); };
  });
  area.querySelectorAll('.pdf-line').forEach(el=>{
    el.onmouseenter = ()=>{ el.style.background = 'rgba(209,69,40,.18)'; };
    el.onmouseleave = ()=>{ el.style.background = ''; };
    el.onclick = ()=>{
      if(!pickingFor) return;
      const inp = area.querySelector(`[data-fk="${pickingFor}"]`);
      if(inp) inp.value = el.innerText.trim();
      pickingFor = null;
      area.querySelectorAll('[data-pickfk]').forEach(b=>b.textContent='Velja úr texta');
    };
  });
  document.getElementById('pdf-save-tmpl').onclick = ()=>{
    const vendor = area.querySelector('[data-fk="seljandi"]').value.trim();
    if(!vendor){ alert('Vantar seljanda til að vista sniðmát'); return; }
    const tmpls = loadTemplates();
    const obj = {};
    PDF_FIELDS.forEach(f=>{ obj[f.key] = area.querySelector(`[data-fk="${f.key}"]`).value.trim(); });
    tmpls[vendor] = obj;
    const vistad = saveTemplates(tmpls);
    renderTemplates();
    vistad.then(ok=>{ if(ok) alert('Sniðmát vistað fyrir "'+vendor+'"'); });   // villa er sýnd af saveTemplates sjálfri — „vistað" er aldrei sagt fyrr en þjónninn tók við
  };
  document.getElementById('pdf-send').onclick = async ()=>{
    const ep = state.ui.appsScriptUrl;
    const st = document.getElementById('pdf-status');
    if(!ep){ st.innerHTML = '<span style="color:var(--gold)">Apps Script endpoint ekki stillt — opnaðu Stillingar.</span>'; return; }
    const obj = {filename};
    PDF_FIELDS.forEach(f=>{ obj[f.key] = area.querySelector(`[data-fk="${f.key}"]`).value.trim(); });
    st.textContent = 'Sendi í Sheets...';
    try{
      const r = await fetch(ep, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify({action:'append_invoice', data:obj})});
      const j = await r.json();
      if(j.ok) st.innerHTML = '✓ Sent í Sheets. <a target="_blank" href="'+(j.sheetUrl||'#')+'">Opna</a>';
      else st.innerHTML = '<span style="color:var(--red-2)">Villa: '+escapeHtml(j.error||'óþekkt')+'</span>';
    }catch(e){ st.innerHTML = '<span style="color:var(--red-2)">Villa: '+escapeHtml(e.message)+'</span>'; }
  };
}
//§ autoGuess

function autoGuess(lines){
  const txt = lines.join('\n');
  const out = {};
  // kennitala (6+4 digits)
  let m = txt.match(/\b(\d{6}-?\d{4})\b/); if(m) out.kennitala = m[1].replace(/(\d{6})(\d{4})/,'$1-$2');
  // dagsetning (DD.MM.YYYY or DD/MM/YYYY)
  m = txt.match(/\b(\d{1,2}[\.\/]\d{1,2}[\.\/]\d{2,4})\b/); if(m) out.dagsetning = m[1];
  // reikningsnr
  m = txt.match(/reikning(?:s|ur)?\s*(?:nr\.?|n[uú]mer)?[:\s]*([A-Z0-9\-]+)/i); if(m) out.reikningsnr = m[1];
  // upphæð (Icelandic kr: 1.234,56 or 1234.56)
  m = txt.match(/(?:samtals|alls|t[oó]tal)[:\s]*(?:kr\.?\s*)?([\d\.,]+)/i); if(m) out.upphaed = m[1];
  // seljandi: first non-empty line
  out.seljandi = (lines[0]||'').slice(0,60);
  return out;
}
//§ renderTemplates

function renderTemplates(){
  try{ hladaSnidmat(); }catch(_){}   // sækir af þjóninum (mest á 30 s fresti) og teiknar aftur ef eitthvað breyttist
  const tmpls = loadTemplates();
  const holder = document.getElementById('kv-tmpls');
  if(!holder) return;
  const keys = Object.keys(tmpls);
  if(keys.length===0){ holder.innerHTML = '<div class="empty">Engin sniðmát enn</div>'; return; }
  holder.innerHTML = keys.map(k=>`
    <div class="kbtn t-dark" style="cursor:default">
      <div class="ico">🧠</div>
      <div style="min-width:0;flex:1">
        <div class="lbl">${escapeHtml(k)}</div>
        <div class="sub">${escapeHtml(Object.keys(tmpls[k]).filter(x=>tmpls[k][x]).join(', '))}</div>
      </div>
      <button class="edit" data-deltmpl="${escapeAttr(k)}" title="Eyða">✕</button>
    </div>
  `).join('');
  holder.querySelectorAll('[data-deltmpl]').forEach(b=>{
    b.onclick = ()=>{
      if(!confirm('Eyða sniðmáti?')) return;
      const t=loadTemplates(); delete t[b.dataset.deltmpl]; saveTemplates(t); renderTemplates();
    };
  });
}
//§ renderStillingar

function renderStillingar(){
  const tabsList = state.tabs.map(t=>`
    <div class="card tab-row" data-tabid="${t.id}" style="margin-bottom:8px;padding:10px 12px">
      <div style="display:flex;align-items:center;gap:10px">
        <button class="tab-drag" title="Færa" style="background:transparent;border:0;color:var(--muted);font-size:18px;cursor:grab;padding:0 4px;line-height:1">⋮⋮</button>
        <strong style="flex:1;${t.hidden?'color:var(--muted);text-decoration:line-through':''}">${escapeHtml(t.icon||'•')} ${escapeHtml(t.label)}</strong>
        <button class="btn ghost" data-vistab="${t.id}" title="${t.hidden?'Sýna':'Fela'}" style="padding:6px 10px;min-width:44px">${t.hidden?'🙈':'👁'}</button>
        <button class="btn ghost" data-edittab="${t.id}" style="padding:6px 10px">Breyta</button>
        ${state.tabs.length>1?`<button class="btn danger" data-deltab="${t.id}" style="padding:6px 10px">Eyða</button>`:''}
      </div>
      ${t.sheetCsv!==undefined ? `
        <label style="margin-top:8px">Google Sheets CSV URL</label>
        <input data-csv="${t.id}" value="${escapeAttr(t.sheetCsv||'')}" placeholder="https://docs.google.com/.../pub?output=csv">
        <div class="helprow">File → Share → <b>Publish to web</b> → veldu sheet og <b>Comma-separated values (.csv)</b>.</div>
      `:''}
    </div>
  `).join('');

  const lay = bhLayout();
  $view.innerHTML = `
    <div class="section">
      <h2>Útlit</h2>
      <div class="card">
        <label style="margin-top:0">Tabs uppsetning</label>
        <div class="btn-row" style="margin-top:6px">
          <button class="btn ${lay==='sidebar'?'primary':'ghost'}" data-lay="sidebar">⬅ Hliðarstika</button>
          <button class="btn ${lay==='compact'?'primary':'ghost'}" data-lay="compact">▮ Þröng (bara tákn)</button>
          <button class="btn ${lay==='horizontal'?'primary':'ghost'}" data-lay="horizontal">─ Lárétt (gamalt)</button>
        </div>
        <div class="helprow">Hliðarstika hentar best á tölvu / stærri skjáum. Á símanum opnast hún með ☰ takkanum. Valið gildir á öllum vélunum — nýjasta valið ræður.</div>
      </div>
    </div>
    <div class="section">
      <h2>Apps Script (Drive + Sheets tenging)</h2>
      <div class="card">
        <label>Web app URL (frá Apps Script deploy)</label>
        <input id="ep-url" value="${escapeAttr(state.ui.appsScriptUrl||'')}" placeholder="https://script.google.com/macros/s/.../exec">
        <label>Drive folder ID (myndir / kvittanir)</label>
        <input id="ep-folder" value="${escapeAttr(state.ui.uploadFolderId||'')}" placeholder="t.d. 1gnBtcwvlgr7sbr_gkE9D77tlNBYqsdMg">
        <div class="helprow">
          Settu upp <code>Code.gs</code> í Google Apps Script og deployaðu sem <b>Web app</b>
          (Execute as: Me, Access: Anyone). Afritaðu Exec URL-ið hér.
          <br><a target="_blank" href="https://script.google.com/home/projects/create">Opna Apps Script</a>
        </div>
        <div class="btn-row">
          <button class="btn ghost" id="ep-test">Prófa tengingu</button>
          <button class="btn primary" id="ep-save">Vista</button>
        </div>
        <div id="ep-status" class="helprow" style="margin-top:8px"></div>
      </div>
    </div>
    <div class="section">
      <h2>Tabs — röð & sýnileiki</h2>
      <div class="helprow" style="margin-bottom:10px">Dragðu ⋮⋮ til að endurraða · Smelltu 👁 til að fela (verður 🙈) · Faldir tabbar birtast ekki í hliðarstikan en upplýsingar þeirra haldast.</div>
      ${tabsList}
      <button class="btn primary" id="addTabBtn">+ Bæta við tab</button>
    </div>
    <div class="section">
      <h2>Útflutningur / innflutningur</h2>
      <div class="card">
        <div class="btn-row">
          <button class="btn" id="exportBtn">⬇ Sækja stillingar (JSON)</button>
          <button class="btn" id="importBtn">⬆ Hlaða inn JSON</button>
        </div>
        <div class="helprow">Vista uppsetninguna sem öryggisafrit eða færa á annan vafra.</div>
      </div>
    </div>
    <div class="section">
      <h2>Endurstilla</h2>
      <div class="card">
        <button class="btn danger" id="resetBtn">Endurstilla allt í sjálfgefið</button>
      </div>
    </div>`;
  $view.querySelectorAll('[data-lay]').forEach(b=>{
    b.onclick = ()=>{ state.ui.layout = b.dataset.lay; state.ui.layout_ts = Date.now(); save(); render(); };
  });
  document.getElementById('ep-save').onclick = ()=>{
    state.ui.appsScriptUrl = document.getElementById('ep-url').value.trim();
    state.ui.uploadFolderId = document.getElementById('ep-folder').value.trim();
    save();
    document.getElementById('ep-status').innerHTML = '✓ Vistað';
  };
  document.getElementById('ep-test').onclick = async ()=>{
    const url = document.getElementById('ep-url').value.trim();
    const st = document.getElementById('ep-status');
    if(!url){ st.innerHTML = '<span style="color:var(--gold)">Vantar URL</span>'; return; }
    st.textContent = 'Prufar...';
    try{
      const r = await fetch(url, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify({action:'ping'})});
      const j = await r.json();
      st.innerHTML = j.ok ? '✓ Tenging virkar — '+escapeHtml(j.user||'') : '<span style="color:var(--red-2)">Villa: '+escapeHtml(j.error||'')+'</span>';
    }catch(e){ st.innerHTML = '<span style="color:var(--red-2)">Villa: '+escapeHtml(e.message)+'</span>'; }
  };

  $view.querySelectorAll('[data-csv]').forEach(inp=>{
    inp.addEventListener('change', ()=>{
      const tab = state.tabs.find(t=>t.id===inp.dataset.csv);
      tab.sheetCsv = inp.value.trim();
      save();
    });
  });
  $view.querySelectorAll('[data-edittab]').forEach(btn=>{
    btn.onclick = ()=> openTabEditor(btn.dataset.edittab);
  });
  $view.querySelectorAll('[data-deltab]').forEach(btn=>{
    btn.onclick = ()=>{
      if(!confirm('Eyða þessum tab og öllum hnöppum innan hans?')) return;
      const id = btn.dataset.deltab;
      state.tabs = state.tabs.filter(t=>t.id!==id);
      state.buttons = state.buttons.filter(b=>b.tab!==id);
      if(state.ui.activeTab===id) state.ui.activeTab=state.tabs[0].id;
      save(); render();
    };
  });
  document.getElementById('addTabBtn').onclick = ()=> openTabEditor(null);

  // visibility toggle
  $view.querySelectorAll('[data-vistab]').forEach(btn=>{
    btn.onclick = ()=>{
      const id = btn.dataset.vistab;
      const tab = state.tabs.find(t=>t.id===id);
      if(!tab) return;
      tab.hidden = !tab.hidden;
      // if hiding current active tab, switch to yfirlit
      if(tab.hidden && state.ui.activeTab===id){
        const first = state.tabs.find(t=>!t.hidden && t.id!=='stillingar') || state.tabs[0];
        state.ui.activeTab = first.id;
      }
      save(); render();
    };
  });

  // drag-to-reorder
  loadSortable().then(()=>{
    const container = $view.querySelector('.section h2')?.parentElement;
    // find the wrapping div that contains all tab-row elements
    const rows = $view.querySelectorAll('.tab-row');
    if(!rows.length) return;
    const parent = rows[0].parentElement;
    if(parent._sortableTabs) parent._sortableTabs.destroy();
    parent._sortableTabs = window.Sortable.create(parent, {
      animation:160,
      handle:'.tab-drag',
      draggable:'.tab-row',
      ghostClass:'sortable-ghost',
      dragClass:'sortable-drag',
      onEnd: ()=>{
        const newOrder = Array.from(parent.querySelectorAll('.tab-row')).map(el => el.dataset.tabid);
        // 19.10.2026: skrifast í stiku-skjalið. Flokkalínurnar halda sæti sínu — flipasætin milli
        // þeirra fyllast í nýju röðinni (listinn hér sýnir ekki línurnar).
        const rod = stikaRodUr(stikaListi());
        const bid = newOrder.filter(id => rod.some(e => e.sep === undefined && e.id === id));
        const ny = []; let k = 0;
        for(const e of rod){ if(e.sep !== undefined){ ny.push(e); continue; } if(!bid.includes(e.id)){ ny.push(e); continue; } ny.push({ id: bid[k++] }); }
        stikaVista(ny);
      }
    });
  });
  document.getElementById('exportBtn').onclick = ()=>{
    const blob = new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download='brunaholf-stillingar.json'; a.click();
  };
  document.getElementById('importBtn').onclick = ()=>{
    const inp=document.createElement('input'); inp.type='file'; inp.accept='application/json';
    inp.onchange=async()=>{
      const f=inp.files[0]; if(!f) return;
      try{
        const txt=await f.text();
        const obj=JSON.parse(txt);
        if(!obj.tabs||!obj.buttons) throw new Error('Vantar tabs/buttons');
        state=obj; save(); render(); alert('Tókst.');
      }catch(e){ alert('Mistókst: '+e.message); }
    };
    inp.click();
  };
  document.getElementById('resetBtn').onclick = ()=>{
    if(confirm('Endurstilla allt? Þetta eyðir öllum sérsniðnum hnöppum og tabs.')){
      try{ vidmotSetja(STIKA_LYKILL, null); }catch(_){}   // 19.10.2026: stiku-skjalið líka í sjálfgefið
      localStorage.removeItem(STORAGE_KEY);
      state = load(); render();
    }
  };
}
//§ openModal
function openModal(html){
  $modalContent.innerHTML = html;
  $bg.classList.add('open');
}
//§ closeModal
function closeModal(){ $bg.classList.remove('open'); }
//§ openButtonEditor

function openButtonEditor(btnId){
  const isNew = !btnId;
  const btn = isNew
    ? {id:b(), tab:state.ui.activeTab==='stillingar'?'tenglar':state.ui.activeTab, group:'', label:'', url:'', color:'t-red', initials:''}
    : state.buttons.find(x=>x.id===btnId);
  if(!btn) return;
  const tabOpts = state.tabs.filter(t=>t.id!=='stillingar').map(t=>`<option value="${t.id}" ${t.id===btn.tab?'selected':''}>${escapeHtml(t.label)}</option>`).join('');
  openModal(`
    <h2>${isNew?'Nýr hnappur':'Breyta hnappi'}</h2>
    <label>Texti</label><input id="f-label" value="${escapeAttr(btn.label)}">
    <label>Hlekkur (URL)</label><input id="f-url" value="${escapeAttr(btn.url)}" placeholder="https://...">
    <div class="row">
      <div><label>Hópur</label><input id="f-group" value="${escapeAttr(btn.group||'')}" placeholder="t.d. Þjónustur"></div>
      <div><label>Tab</label><select id="f-tab">${tabOpts}</select></div>
    </div>
    <div class="row">
      <div><label>Upphafsstafir (að hámarki 2)</label><input id="f-init" maxlength="3" value="${escapeAttr(btn.initials||'')}"></div>
      <div>
        <label>Litur</label>
        <div class="sw" id="sw">
          ${COLORS.map(c=>`<button data-c="${c}" class="${c} ${c===btn.color?'sel':''}" style="background:${c==='t-red'?'var(--red)':c==='t-dark'?'var(--ink)':c==='t-gold'?'var(--red)':c==='t-green'?'var(--green)':'var(--blue)'}"></button>`).join('')}
        </div>
      </div>
    </div>
    <label>Stærð</label>
    <div class="sw" id="sz">
      ${['s','m','w','l','xl'].map(s=>{
        const lbl = s==='s'?'S':s==='m'?'M':s==='w'?'Breiður':s==='l'?'Stór':'XL';
        return `<button type="button" data-s="${s}" class="${(btn.size||'m')===s?'sel':''}" style="width:auto;height:auto;padding:6px 12px;border-radius:8px;background:var(--input-bg);color:var(--ink);font-weight:700;font-size:12px;border:2px solid transparent">${lbl}</button>`;
      }).join('')}
    </div>
    <div class="helprow"><b>S</b> kompakt · <b>M</b> sjálfgefið · <b>Breiður</b> tekur 2 dálka · <b>Stór</b> 2 dálka og hærri · <b>XL</b> heil röð</div>
    <div class="btn-row">
      <button class="btn ghost" id="cancelBtn">Hætta við</button>
      ${!isNew?`<button class="btn danger" id="delBtn">Eyða</button>`:''}
      <button class="btn primary" id="saveBtn">${isNew?'Bæta við':'Vista'}</button>
    </div>
  `);
  let chosen = btn.color || 't-red';
  let chosenSize = btn.size || 'm';
  document.querySelectorAll('#sw button').forEach(b=>{
    b.onclick = ()=>{ chosen=b.dataset.c; document.querySelectorAll('#sw button').forEach(x=>x.classList.remove('sel')); b.classList.add('sel'); };
  });
  document.querySelectorAll('#sz button').forEach(b=>{
    b.onclick = ()=>{ chosenSize=b.dataset.s; document.querySelectorAll('#sz button').forEach(x=>x.classList.remove('sel')); b.classList.add('sel'); };
  });
  document.getElementById('cancelBtn').onclick = closeModal;
  if(!isNew) document.getElementById('delBtn').onclick = ()=>{
    if(!confirm('Eyða hnappi?')) return;
    state.buttons = state.buttons.filter(x=>x.id!==btn.id);
    save(); closeModal(); render();
  };
  document.getElementById('saveBtn').onclick = ()=>{
    btn.label = document.getElementById('f-label').value.trim();
    btn.url = document.getElementById('f-url').value.trim();
    btn.group = document.getElementById('f-group').value.trim();
    btn.tab = document.getElementById('f-tab').value;
    btn.initials = document.getElementById('f-init').value.trim();
    btn.color = chosen;
    btn.size = chosenSize;
    if(!btn.label){ alert('Vantar texta'); return; }
    if(isNew) state.buttons.push(btn);
    save(); closeModal(); render();
  };
}
//§ openTabEditor

function openTabEditor(tabId){
  const isNew = !tabId;
  const t = isNew ? {id:'tab-'+b(), label:'', icon:'•'} : state.tabs.find(x=>x.id===tabId);
  if(!t) return;
  const curType = t.checklist!==undefined ? 'checklist' : (t.sheetCsv!==undefined ? 'list' : 'buttons');
  openModal(`
    <h2>${isNew?'Nýr tab':'Breyta tab'}</h2>
    <label>Nafn</label><input id="t-label" value="${escapeAttr(t.label)}">
    <div class="row">
      <div><label>Tákn</label><input id="t-icon" value="${escapeAttr(t.icon||'•')}" maxlength="3"></div>
      <div>
        <label>Tegund</label>
        <select id="t-type">
          <option value="buttons" ${curType==='buttons'?'selected':''}>Hnappar</option>
          <option value="list" ${curType==='list'?'selected':''}>Listi (Sheets CSV)</option>
          <option value="checklist" ${curType==='checklist'?'selected':''}>Checklist (verkefnalisti)</option>
        </select>
      </div>
    </div>
    <div class="btn-row">
      <button class="btn ghost" id="cancelTab">Hætta við</button>
      <button class="btn primary" id="saveTab">${isNew?'Bæta við':'Vista'}</button>
    </div>
  `);
  document.getElementById('cancelTab').onclick = closeModal;
  document.getElementById('saveTab').onclick = ()=>{
    const lbl = document.getElementById('t-label').value.trim();
    const icon = document.getElementById('t-icon').value.trim()||'•';
    const type = document.getElementById('t-type').value;
    if(!lbl){ alert('Vantar nafn'); return; }
    t.label = lbl; t.icon = icon;
    // reset to selected type
    delete t.sheetCsv; delete t.checklist;
    if(type==='list') t.sheetCsv='';
    if(type==='checklist') t.checklist = t.checklist || [];
    if(isNew){
      const i = state.tabs.findIndex(x=>x.id==='stillingar');
      if(i>=0) state.tabs.splice(i,0,t); else state.tabs.push(t);
    }
    save(); closeModal(); render();
  };
}
//§ bindEditButtons

function bindEditButtons(){
  $view.querySelectorAll('[data-edit]').forEach(btn=>{
    btn.addEventListener('click', e=>{
      e.preventDefault(); e.stopPropagation();
      openButtonEditor(btn.dataset.edit);
    });
  });
  $view.querySelectorAll('[data-drag]').forEach(btn=>{
    btn.addEventListener('click', e=>{ e.preventDefault(); e.stopPropagation(); });
  });
  $view.querySelectorAll('.kbtn').forEach(a=>{
    a.addEventListener('click', e=>{
      if(state.ui.editMode){ e.preventDefault(); openButtonEditor(a.dataset.id); }
    });
  });
  wireDragSort();
}
//§ stikuBordi

/* Lítill fastur borði — enginn toast-hjálpari er til í þessari skrá (sama og
 * cgVistunVilla gerir). Hann er ekki skraut: án hans er „vistað" ósýnilegt, og
 * það var einmitt vantraustið sem Agnar lýsti 12.10.2026. */
function stikuBordi(txt, villa){
  let b = document.getElementById('stiku-bordi');
  if(!b){ b = document.createElement('div'); b.id = 'stiku-bordi';
    b.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99999;padding:10px 16px;border-radius:10px;font-weight:700;font-size:13px;box-shadow:0 6px 24px rgba(0,0,0,.3);cursor:pointer;max-width:90vw;color:#fff';
    b.title = 'Smelltu til að loka'; b.onclick = ()=>b.remove(); document.body.appendChild(b); }
  b.style.background = villa ? '#b91c1c' : '#15803d';
  b.textContent = txt;
  clearTimeout(b._t);
  // Villan situr þar til smellt er — hún má ekki hverfa óséð. Staðfestingin fer sjálf.
  if(!villa) b._t = setTimeout(()=>{ try{ b.remove(); }catch(_){} }, 2600);
}
//§ applyDeepLinkTab

// Deep-link: open a tab straight from the URL — /#bakendi, or the clean
// /bakendi (Netlify rewrites it to index.html). Lets slökkvitæki link straight
// into the Bakendi / Skýrslu-stöð to fix a mismatch the moment it's spotted.
function applyDeepLinkTab(){
  let id = (location.hash || '').replace(/^#\/?/, '').split('/')[0].trim();
  if(!id){ id = (location.pathname || '').replace(/^\/+|\/+$/g, '').split('/')[0].trim(); }
  if(!id || !state.tabs) return false;
  const tab = state.tabs.find(t => t.id === id);
  if(!tab) return false;
  if(tab.url){ try{ window.open(tab.url, '_blank', 'noopener'); }catch(_){} return false; } // ytri tengill (t.d. Verkfæri) — opna, ekki skipta um view
  tab.hidden = false;
  state.ui = state.ui || {};
  if(state.ui.activeTab === id) return false; // þegar á flipanum — ekki render() sem tæmir $view
  state.ui.activeTab = id;
  return true;
}
//§ mirrorTabToHash

// Mirror activeTab → location.hash so the address bar always shows the
// current page. Lets users copy the URL to deep-link a colleague straight
// to the tab they're looking at. Preserves any /<sub-segment> already in
// the hash (e.g. #bakendi/52) so existing per-item deep-links keep working.
function mirrorTabToHash(){
  if(!state.ui || !state.ui.activeTab) return;
  const want = state.ui.activeTab;
  const cur  = (location.hash || '').replace(/^#\/?/, '');
  const head = cur.split('/')[0];
  if(head === want) return;
  try{ history.replaceState(null, '', '#' + want); }catch(_){}
}
//§ snidPdfVista

// ── NÝJA SKJALAÚTLITIÐ (30.12.2026, hub/skjalasnid.js) ──
// Agnar: eitt útlit á öll skjöl í kerfunum (útlit Heildarsamningsins). Skjölin eru smíðuð sem HTML (snid…Sida hér að neðan) og teiknuð
// í PDF með sniðinu. snidPdfVista teiknar og vistar með SAMA kalli og gamla leiðin (bhSavePdfToSupabase → /api/pdf-store: sama
// skráarheiti, doc_type og skilagildi). Hún skilar null þegar sniðið er ekki til, neyðarrofinn (viðmótsvalið skjalasnid_gamalt) er á
// eða teikningin brást: kallarinn teiknar þá með gamla jsPDF-teiknaranum sínum, sem stendur ÓBREYTTUR. Útlitið stoppar aldrei vistun
// né sendingu. Villa í VISTUNINNI sjálfri kastar áfram eins og áður: hún er ekki útlitsbilun og má ekki verða að annarri vistun.
async function snidPdfVista(hvad, smida, meta){
  let b64 = null;
  try {
    const S = (typeof skjalasnid === 'function') ? skjalasnid() : null;
    if(!S || !S.virkt()) return null;
    S.nytt();
    b64 = await S.pdf(await smida(S), { hvad });
    if(!b64 || typeof b64 !== 'string') throw new Error('PDF-ið kom tómt úr teikningunni.');
  } catch(e){
    try { skjalasnid().villa(hvad, e); } catch(_){ try { console.warn('[skjalasnid] ' + hvad, e); } catch(__){} }
    return null;
  }
  return bhSavePdfToSupabase({ output: () => 'data:application/pdf;base64,' + b64 }, meta);
}
//§ snidBhCss
// Stílar sem aðeins skjöl Brunahólfs þurfa, ofan á sniðið (forskeyti bh-).
function snidBhCss(){
  return [
    // Efnislistar: langt heiti brotnar innan síns dálks (ýtir aldrei tölunum út af kortinu); samtölukassinn rúmar „(fast verð)".
    '.tf.bh-ef td:first-child{overflow-wrap:anywhere}.tf.bh-ef+.sa>div{width:350px}',
    // Kort sem má ekki skipta milli síðna (samantekt á starfsmann): klasinn stendur FRAMAN við „kort", þá lætur snida() það í friði.
    '.heil.kort{break-inside:avoid}',
    // NLSH (liggjandi blað): haus í tveimur eða þremur línum með mánaðahópum, valinn mánuður appelsínugulur. --f (sett á töfluna) minnkar
    // letur og loft SAMAN þegar mánuðirnir eru margir; ekki zoom, því textalag PDF-skjalsins les leturstærðina úr stílnum.
    '.kort.bh-kb{overflow:hidden}',
    '.tf.bh-nl th,.tf.bh-nl td{padding:calc((2.6px + 2.4px*var(--k))*var(--f)) calc(6px*var(--f));font-size:calc(10.5px*var(--f))}',
    '.tf.bh-nl thead tr:first-child th:first-child,.tf.bh-nl td:first-child{padding-left:14px}.tf.bh-nl thead tr:first-child th:last-child,.tf.bh-nl td:last-child{padding-right:14px}',
    '.tf.bh-nl th{font-size:calc(9px*var(--f));letter-spacing:.04em;line-height:1.3;text-align:right;vertical-align:bottom;background:#0f2f5c;border-bottom:1px solid #0a244a}.tf.bh-nl th.l,.tf.bh-nl td.l{text-align:left}',
    '.tf.bh-nl th.g{text-align:center;vertical-align:middle;border-bottom:1px solid rgba(255,255,255,.3);border-left:1px solid rgba(255,255,255,.18)}',
    '.tf.bh-nl th.su{text-transform:none;white-space:nowrap;font-size:calc(9.5px*var(--f));color:#dbe6f6}.tf.bh-nl th.mi{text-align:center;border-left:1px solid rgba(255,255,255,.18)}',
    '.tf.bh-nl th.nu{background:#b34105;color:#fff;border-color:#b34105}',
    '.tf.bh-nl td{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.tf.bh-nl td.t{color:#b9c4d6}.tf.bh-nl td.nu{background:#fff4ec}.tf.bh-nl td.um{background:#eef4fc;font-weight:600;color:#0b1c3d}',
    '.tf.bh-nl tr.hp td{border-top:1.5px solid #9fb2cf}',
    '.tf.bh-nl tr.s td{background:#0f2f5c;color:#fff;font-weight:600;border-bottom:0}.tf.bh-nl tr.a td{background:#f6faff;color:#0b1c3d;border-bottom:1px solid #e3ebf6}.tf.bh-nl tbody tr:last-child td{border-bottom:0}',
    '.bh-sb .sa>div{width:370px}',
    // Prentskjöl (tímaskýrsla til prentunar, vinnuskjal, verðskrá-uppgjör): þéttari töflulínur, dagssamtala, samtölureitir undir töflu.
    '.tf.bh-th td{padding-top:calc(2.6px + 3px*var(--k));padding-bottom:calc(2.6px + 3px*var(--k))}',
    '.tf .bh-ds td{background:#f6faff;color:#4a5b7a;font-style:italic;border-bottom:1px solid #cdd9ea}.tf .bh-ds td.r{font-style:normal;font-weight:600;color:#0b1c3d}',
    '.bh-gt{background:#f6faff;border-top:1.5px solid #0b2851;border-radius:0 0 7px 7px}.bh-gt b{font-size:15px;font-weight:700;color:#0b1c3d}',
    // Vinnuskjal: þétt tímatafla (ein eða tvær hlið við hlið) og fótur með samantekt á starfsmann og samtölu tímanna.
    '.tf.bh-vt th,.tf.bh-ve th{padding-top:3px;padding-bottom:3px;font-size:9.5px}.tf.bh-vt td,.tf.bh-ve td{padding-top:1.8px;padding-bottom:1.8px;font-size:11px}.tf.bh-vt td:first-child{font-weight:600;color:#0b1c3d}',
    '.bh-vc{display:grid;grid-template-columns:1fr 1fr;align-items:start}.bh-vc>table+table{border-left:1px solid #cdd9ea}',
    '.tf.bh-v2{table-layout:fixed}.tf.bh-v2 th{padding-left:3px;padding-right:3px;letter-spacing:.03em;font-size:8.5px}.tf.bh-v2 td{padding-left:3px;padding-right:3px;font-size:10px}.tf.bh-v2.bh-v9 td{font-size:9px}',
    '.tf.bh-v2 th:first-child,.tf.bh-v2 td:first-child{padding-left:12px;white-space:nowrap}.tf.bh-v2 th:last-child,.tf.bh-v2 td:last-child{padding-right:12px}',
    '.bh-vf{display:grid;grid-template-columns:1fr 268px;align-items:stretch;background:#f6faff;border-top:1.5px solid #0b2851;border-radius:0 0 7px 7px}',
    '.bh-vs{display:flex;flex-direction:column;justify-content:center;gap:3px;padding:6px 16px;border-left:1px solid #cdd9ea;color:#4a5b7a}.bh-vs>div{display:flex;justify-content:space-between;gap:12px}',
    '.bh-vs b{color:#0b1c3d;font-weight:700;font-variant-numeric:tabular-nums}.bh-vs>div:last-child b{font-size:13.5px}',
    '.bh-vf .tf th{background:none;color:#4a5b7a;border-bottom:1px solid #cdd9ea}.bh-vf .tf tr:last-child td{border-bottom:0}',
    '.bh-st .sa{border-top:0}',
    // Innsend skoðun: athugasemdareitur í fullri breidd með línuskilum eins og þau voru slegin inn, og „ekki undirritað“.
    '.vi.bh-yf{margin:0;font-size:12px;white-space:pre-wrap}.vi.bh-yf b{display:inline;margin-right:8px}.un .l b.bh-ei{font-style:italic;font-weight:500;color:#6b7a95}',
  ].join('');
}
//§ snidEfnislistiSida
// Efnislisti verks í nýja skjalaútlitinu. EFNIÐ er það sama og drawEfnislistiPage teiknar: sömu línur, skilyrði, orð og tölur (sömu
// sniðföll, ekkert reiknað upp á nýtt); aðeins útlitið er nýtt. Breytist annað fallið verður hitt að fylgja (test/skjalasnid-efnislisti).
// Lesarinn netlify/functions/_efnislisti-lestur.js les línurnar úr vistaða PDF-inu: hver töflulína verður að vera heiti · ein.verð ·
// magn · samtals í sínum reitum. Athugasemdin er INNRI og prentast ekki.
function snidEfnislistiSida(S, data){
  const c = data.c, rt = data.rate, e = S.esc;
  const dmy = s => { const p=String(s||'').split('-'); return p.length===3? `${p[2]}/${p[1]}/${p[0]}` : (s||''); };
  const kr = n => _pkr(n);
  const klst = h => _phr(h) + ' klst';
  const magn = q => { const n = Number(q)||0; return n % 1 ? n.toLocaleString('is-IS', { minimumFractionDigits:2, maximumFractionDigits:2 }) : n.toLocaleString('is-IS'); };
  const radir = [];
  const sec = t => radir.push({ fy: t });
  const line = (l, p, m, tot, smatt) => radir.push([{ h: e(l) + (smatt ? '<small>' + e(smatt) + '</small>' : '') }, p!=null?kr(p):'', m!=null?m:'', { h: '<b>' + e(kr(tot)) + '</b>' }]);
  if(c.dvH>0) line('Dagvinna', c.dvR, klst(c.dvH), c.dvAmt);
  if(c.evH>0) line('Yfirvinna', c.evR, klst(c.evH), c.evAmt);
  if(c.km>0||c.fr>0||c.gj>0) sec('Akstur');
  if(c.km>0) line('Ekinn km.', rt.km, magn(c.km), c.kmAmt);
  if(c.fr>0) line('Ekin ferð', rt.ferd, magn(c.fr), c.frAmt);
  if(c.gj>0) line('Akstursgjald', c.gj, '1', c.gjAmt);
  const mats = (c.matLines||[]).filter(m=>m.qty>0||m.total>0);
  if(mats.length){ sec('Efni'); mats.forEach(m=> line(m.label, m.price, magn(m.qty), m.total)); }
  if(c.sma>0||c.stadf>0) sec('Aukagjöld');
  if(c.sma>0) line('Smáhlutagjald', rt.sma, klst(c.dvH+c.evH), c.sma, ' (hanskar, þurrkur o.fl.)');
  if(c.stadf>0) line('Staðfesting brunaþéttinga', rt.stadf, '1', c.stadf);
  if(c.disc>0) radir.push(['Afsláttur ('+(c.discPct%1?c.discPct.toFixed(1):c.discPct)+'%)', '', '', { h: '<b>' + e('−'+kr(c.disc)) + '</b>' }]);
  // Verkkaupi til hægri þegar eitthvað er skráð um hann; „Vegna" og (án verkkaupa) tilvísunin standa hjá verkstaðnum.
  const kaupi = !!(data.cust || data.kt || data.addr);
  const a = { eb:'Verktaki', nafn:'Brunahólf ehf', linur:['Verkstaður: '+(data.ws||''), data.vegna ? 'Vegna: '+data.vegna : '', (!kaupi && data.tilv) ? 'Tilvísun: '+data.tilv : ''] };
  const b = kaupi ? { eb:'Verkkaupi', nafn:data.cust||'', linur:[data.kt ? 'kt. '+data.kt : '', data.addr||'', data.tilv ? 'Tilvísun: '+data.tilv : ''] } : null;
  const samt = S.samtolur([['Samtals án vsk', kr(c.net)], ['Vsk ('+rt.vsk+'%)', kr(c.vsk)],
    ['Samtals með vsk' + (c.fixed>0 ? ' (fast verð)' : ''), (Math.round(Number(c.displayTotal)||0)).toLocaleString('is-IS') + ' kr']]);
  return S.sida({ heiti:'Efnislisti · '+(data.ws||''), pilla: data.dateText || (dmy(data.fra)+' til '+dmy(data.til)), eb:'Verðskrá / tilboð', titill: data.ws||'', k:1,
    efni: S.adilar(a, b) + S.kort('Sundurliðun', S.tafla(['Liður', ['Ein.verð án vsk','r'], ['Magn','r'], ['Samtals án vsk','r']], radir, { kl:'bh-ef', breiddir:['','150px','120px','150px'] }) + samt, { nr:false }) });
}
//§ snidGatEfnislistiSida
// Efnislisti · göt í nýja skjalaútlitinu. EFNIÐ er það sama og drawGatEfnislistiPage teiknar (sömu línur, orð og tölur).
function snidGatEfnislistiSida(S, data){
  const e = S.esc;
  const dmy = s => { const p=String(s||'').split('-'); return p.length===3? `${p[2]}/${p[1]}/${p[0]}` : (s||''); };
  const kr = n => _pkr(n);
  const radir = [{ fy:'Brunalokanir' }];
  (data.lines||[]).forEach(l => radir.push([l.label, kr(l.price), String(l.qty), { h: '<b>' + e(kr(l.total)) + '</b>' }]));
  if(data.stadf > 0){
    radir.push({ fy:'Aukagjöld' });
    radir.push(['Staðfesting brunalokana', kr(data.stadf), '1', { h: '<b>' + e(kr(data.stadf)) + '</b>' }]);
  }
  const kaupi = !!(data.cust || data.kt || data.addr || data.vegna);
  const b = kaupi ? { eb:'Verkkaupi', nafn:data.cust||'', linur:[data.kt ? 'kt. '+data.kt : '', data.addr||'', data.vegna ? 'Vegna: '+data.vegna : ''] } : null;
  const samt = S.samtolur([['Samtals án vsk', kr(data.net)], ['Vsk ('+(data.vskPct||24)+'%)', kr(data.vsk)], ['Samtals með vsk', kr(data.total)]]);
  return S.sida({ heiti:'Efnislisti · '+(data.ws||''), pilla: dmy(data.fra)+' til '+dmy(data.til), eb:'Verðskrá / tilboð', titill: data.ws||'', k:1,
    efni: S.adilar({ eb:'Verktaki', nafn:'Brunahólf ehf', linur:['Verkstaður: '+(data.ws||'')] }, b)
      + S.kort('Sundurliðun', S.tafla(['', ['Án vsk','r'], ['Magn','r'], ['Samtals','r']], radir, { kl:'bh-ef', breiddir:['','150px','120px','150px'] }) + samt, { nr:false }) });
}
//§ snidTimabokSida
// Tímaskýrslan (fylgiskjal með reikningi) í nýja skjalaútlitinu. EFNIÐ er það sama og drawTimabokPage teiknar: sömu línur í sömu röð
// (elst efst, svo eftir nafni), sömu nöfn (hástafur aðeins í birtingu), sömu tölur og sama yfirvinnuskipting (tbkYfSplit / tbkRowSplit).
// Breytist annað fallið verður hitt að fylgja (test/skjalasnid-timaskyrsla). Samantekt á starfsmann klofnar aldrei milli síðna
// (Agnar 28.12.2026): kortið er „heil kort". Eitt blað þegar það kemst fyrir: sniðið þéttir loftið og minnkar letrið um mest 10 %.
function snidTimabokSida(S, name, month, rows, yfCfg){
  const e = S.esc;
  const MAN = ['Janúar','Febrúar','Mars','Apríl','Maí','Júní','Júlí','Ágúst','September','Október','Nóvember','Desember'];
  const [yy, mm] = String(month||'').split('-');
  const sorted = rows.slice().sort((a,b)=> String(a.date).localeCompare(String(b.date)) || String(a.employee).localeCompare(String(b.employee),'is'));
  if(yfCfg === undefined) yfCfg = tbkSavedYf(name, month);
  const t = tbkYfSplit(sorted, yfCfg);
  const dmy = s => { const p=String(s||'').split('-'); return p.length===3? `${p[2]}/${p[1]}/${p[0]}` : (s||''); };
  const rs = tbkRowSplit(sorted, { on: t.on, thr: t.thr });
  const nafn = x => String(x||'').replace(/(^|[\s-])(\p{Ll})/gu, (m, sp, ch) => sp + ch.toUpperCase());
  const f = x => ({ h: '<b>' + e(x) + '</b>' });   // feitletruð tala (tímar alls á línu)
  const radir = sorted.map((r,i)=> t.on
    ? [dmy(r.date), nafn(r.employee), r.time_in||'', r.time_out||'', _phr(rs[i].dv), rs[i].yf>0?_phr(rs[i].yf):'', f(_phr(r.hours))]
    : [dmy(r.date), nafn(r.employee), r.time_in||'', r.time_out||'', f(_phr(r.hours))]);
  // Samtalan: án yfirvinnu er hún lokalína töflunnar; með yfirvinnu standa dagvinna og yfirvinna sundurliðuð fyrir ofan „Tímar alls".
  if(!t.on) radir.push({ kl:'al', c:['', '', '', 'Tímar alls', { h:'<span class="sx">' + e(_phr(t.total)) + '</span>' }] });
  const maeting = t.on
    ? S.tafla(['Dagsetning', 'Starfsmaður', ['Inn','c'], ['Út','c'], ['Dagvinna','r'], ['Yfirvinna','r'], ['Tímar','r']], radir, { kl:'tt', breiddir:['104px','','62px','62px','84px','84px','84px'] })
      + S.samtolur([['Dagvinna', _phr(t.dv)], ['Yfirvinna (yfir '+tbkThrTxt(t.thr)+' klst/dag)', _phr(t.yf)], ['Tímar alls', _phr(t.total)]])
    : S.tafla(['Dagsetning', 'Starfsmaður', ['Inn','c'], ['Út','c'], ['Tímar','r']], radir, { breiddir:['150px','','90px','90px','110px'] });
  const empRows = Object.keys(t.byEmp).sort((a,b)=>a.localeCompare(b,'is')).map(x=>{
    const m = t.byEmp[x];
    return t.on ? [nafn(x), String(m.days.size), _phr(m.dv), _phr(m.yf), f(_phr(m.hours))] : [nafn(x), String(m.days.size), f(_phr(m.hours))];
  });
  const samantekt = t.on
    ? S.tafla(['Starfsmaður', ['Dagar','c'], ['Dagvinna','r'], ['Yfirvinna','r'], ['Tímar','r']], empRows, { breiddir:['','90px','100px','100px','100px'] })
    : S.tafla(['Starfsmaður', ['Dagar','c'], ['Tímar','r']], empRows, { breiddir:['','110px','110px'] });
  return S.sida({ heiti:'Tímaskýrsla · '+(name||''), pilla: mm ? MAN[+mm-1]+' '+yy : monthLabelStatic(month), eb:'Tímaskýrsla · fylgiskjal með reikningi', titill: name, haegri:'<b>Brunahólf ehf</b>', k:0.35, buid:false,
    efni: S.kort('Mæting starfsmanna', maeting, { nr:false }) + S.kort('Samantekt á starfsmann', samantekt, { nr:false, heil:true }) });
}
//§ snidNlshSida
// Efnislisti · NLSH (mánaðaruppgjörið sem fer til verkkaupa, liggjandi A4) í nýja skjalaútlitinu. EFNIÐ er það sama og
// drawNlshEfnislistiPage teiknar: sömu verkliðir í sömu röð, sömu dálkar (o.baraHeilar → fyrri mánuðir aðeins heilar, annars stakar og
// heilar), sömu tölur úr M með sama talnasniði, strik í auðum mánaðarreitum, samtalslína og skipting í göt og raufar (nlshSkipting).
// Ekkert er reiknað upp á nýtt. Breytist annað fallið verður hitt að fylgja (test/skjalasnid-nlsh). Lesarinn (_efnislisti-lestur.js)
// þekkir skjalið á orðinu „verkþættir" í yfirskriftinni og les eina töflulínu á verklið: reitirnir verða að standa hver í sínum dálki.
// Samtölurnar eru síðustu línur töflunnar (ekki <tfoot>): skiptist taflan milli síðna fylgja þær síðustu verkliðunum.
function snidNlshSida(S, month, M, o){
  o = o || {};
  const e = S.esc;
  const manNafn = o.manNafn || (ym => ym);
  const q = (x, d) => { const n = Number(x)||0; if(!n) return ''; return n.toLocaleString('is-IS', { minimumFractionDigits: d||0, maximumFractionDigits: d==null?2:d }); };
  const k0 = n => (Math.round(Number(n)||0)).toLocaleString('is-IS');
  const [yy, mm] = month.split('-').map(Number), sidasti = new Date(yy, mm, 0).getDate();
  const MAN_IS = ['janúar','febrúar','mars','apríl','maí','júní','júlí','ágúst','september','október','nóvember','desember'];
  const STUTT = ['jan.','feb.','mars','apr.','maí','júní','júlí','ágú.','sept.','okt.','nóv.','des.'];
  const manStutt = ym => { const [y, m] = String(ym).split('-'); return ['Jan','Feb','Mar','Apr','Maí','Jún','Júl','Ágú','Sep','Okt','Nóv','Des'][+m-1]+' '+String(y).slice(2); };
  const cur = M.man.length - 1, BH = !!o.baraHeilar, prev = M.man.slice(0, cur), nR = BH ? 2 : 3, D = '–';
  const th = (v, kl, sp) => '<th' + (kl ? ' class="' + kl + '"' : '') + (sp || '') + '>' + v + '</th>';
  const td = (v, kl) => '<td' + (kl ? ' class="' + kl + '"' : '') + '>' + v + '</td>';
  const fix = (t, kl) => th(e(t.toUpperCase()).replace(/\n/g, '<br>'), kl, ' rowspan="' + nR + '"');
  // ── Haus: fastir dálkar ná yfir allar hauslínur; mánuðirnir í hópum ──
  const haus = '<thead><tr>' + fix('Verk nr.', 'l') + fix('Verkliðir', 'l') + fix('Fjöldi') + fix('Ein.verð\nm/vsk') +
    th('HEILDAR LOKANIR', 'g', ' colspan="2"') +
    (prev.length ? th(BH ? 'HEILAR LOKANIR PER MÁNUÐ' : 'LOKANIR PER MÁNUÐ', 'g', ' colspan="' + (BH ? prev.length : prev.length*2) + '"') : '') +
    th(e(manNafn(month).toUpperCase()), 'g nu', ' colspan="2"' + (BH ? '' : ' rowspan="2"')) +
    fix('Upphæð heild\nm/vsk') + fix('Upphæð í '+STUTT[mm-1]+'\nm/vsk') + '</tr>' +
    (BH
      ? '<tr>' + th('Stakar', 'su') + th('Heilar', 'su') + prev.map(m => th(e(manStutt(m.month)), 'su')).join('') + th('st.', 'su nu') + th('heil.', 'su nu') + '</tr>'
      : '<tr>' + th('Stakar', 'su', ' rowspan="2"') + th('Heilar', 'su', ' rowspan="2"') + prev.map(m => th(e(manStutt(m.month)), 'su mi', ' colspan="2"')).join('') + '</tr>' +
        '<tr>' + prev.map(() => th('st.', 'su') + th('heil.', 'su')).join('') + th('st.', 'su nu') + th('heil.', 'su nu') + '</tr>') + '</thead>';
  // ── Verkliðir, samtals, og göt og raufametrar hvort í sínu lagi. Reitur = [texti, klasi, feitletrað] ──
  const c = (t, kl, feitt) => [t == null ? '' : String(t), kl || '', !!feitt];
  const strik = () => c(D, 't');
  const hopur = vn => String(vn).split('.')[0];
  const radir = M.rows.map(r => [c(r.v.verk_nr, 'l', 1), c(r.v.label, 'l'), c(r.v.fjoldi!=null ? q(r.v.fjoldi) : ''), c(k0(r.v.rate)), c(q(r.st)), c(q(r.heilar, 1), '', 1),
    ...prev.flatMap(m => { const l = m.lines[r.i]; const h = l.delta_heilar ? c(q(l.delta_heilar, 1)) : strik(); return BH ? [h] : [l.delta ? c(q(l.delta)) : strik(), h]; }),
    c(q(r.delta), 'nu'), c(q(r.dH, 1), 'nu', 1), c(k0(r.heild)), c(k0(r.um), 'um')]);
  const samt = [[c(''), c('Samtals Verk + Metrar', 'l'), c(''), c(''), c(q(M.T.st)), c(q(M.T.h, 1)),
    ...prev.flatMap(m => { const dH = m.lines.reduce((a, l) => a + (l.delta_heilar||0), 0); return BH ? [c(q(dH, 1))] : [c(q(m.totals.delta, 1)), c(q(dH, 1))]; }),
    c(q(M.T.d, 1)), c(q(M.T.dH, 1)), c(k0(M.T.heild)), c(k0(M.T.um))]]
    .concat(nlshSkipting(M).map(g => [c(''), c(g.label, 'l'), c(''), c(''), c(q(g.st)), c(q(g.heilar, 1)),
      ...g.man.flatMap(x => BH ? [c(q(x.h, 1))] : [c(q(x.st)), c(q(x.h, 1))]), c(q(g.d)), c(q(g.dH, 1)), c(k0(g.heild)), c(k0(g.um))]));
  const tr = (r, kl) => '<tr' + (kl ? ' class="' + kl + '"' : '') + '>' + r.map(x => td(x[2] ? '<b>' + e(x[0]) + '</b>' : e(x[0]), x[1])).join('') + '</tr>';
  const bolur = radir.map((r, i) => tr(r, i > 0 && hopur(M.rows[i].v.verk_nr) !== hopur(M.rows[i-1].v.verk_nr) ? 'hp' : '')).join('') + samt.map((r, j) => tr(r, j ? 'a' : 's')).join('');
  // ── Dálkabreiddir (px við fulla stærð; heitisdálkurinn tekur afganginn). Hver dálkur fær grunnbreidd sniðsins eða það sem breiðasta
  //    talan í honum þarf (áætlað: tölustafur 6,9 px · punktur/komma 2,8 · annað 6 · feitt 3 % breiðara · loft 12 px). Kortið er 1041 px
  //    á liggjandi blaði: rúmist dálkarnir ekki með heitinu minnkar allt saman (--f), svo taflan fer aldrei út af kortinu. ──
  const tb = (t, feitt) => { let w = 0; for (const s of t) w += /\d/.test(s) ? 6.9 : /[.,]/.test(s) ? 2.8 : 6; return w * (feitt ? 1.03 : 1); };
  const GRUNN = [50, 0, 52, 62, 56, 56].concat(BH ? prev.map(() => prev.length > 6 ? 48 : 54) : prev.flatMap(() => [36, 42]), [50, 54, 92, 92]);
  const tharf = i => Math.max(0, ...radir.map(r => tb(r[i][0], r[i][2] || r[i][1] === 'um')), ...samt.map((r, j) => tb(r[i][0], j === 0)));
  const B = GRUNN.map((g, i) => i === 1 ? 0 : Math.max(g, Math.ceil(tharf(i) + 12 + (i === GRUNN.length - 1 ? 8 : 0))));
  const heiti = Math.max(200, Math.ceil(tharf(1) + 20));
  const f = Math.min(1, Math.floor(1041 / (B.reduce((a, x) => a + x, 0) + heiti) * 1000) / 1000);
  const taflan = '<table class="tf bh-nl" style="--f:' + f + '"><colgroup>' + B.map(x => '<col' + (x ? ' style="width:' + Math.round(x*f*10)/10 + 'px"' : '') + '>').join('') + '</colgroup>' +
    haus + '<tbody>' + bolur + '</tbody></table>';
  return S.sida({ ls:true, heiti:'Efnislisti · NLSH', pilla: String(sidasti).padStart(2,'0')+'/'+String(mm).padStart(2,'0')+'/'+yy,
    eb:'Landsspítalinn · 5.–6. hæð · Samtals kláraðir verkþættir per mánuð', titill:'Nýi Landsspítalinn Hringbraut',
    haegri:'<b>Brunahólf ehf</b>' + e('Uppgjör '+MAN_IS[mm-1]+' '+yy), k:0.5, buid:false,
    efni:'<div class="kort bh-kb">' + taflan + '<div class="bh-sb">' + S.samtolur([['án vsk', k0(Math.round(M.T.um/1.24))+' kr'], ['Upphæð í '+MAN_IS[mm-1]+' með vsk', k0(M.T.um)+' kr']]) + '</div></div>' });
}
//§ snidPrenta
// Prentskjal í nýja skjalaútlitinu (30.12.2026). Smíðar skjalið, opnar prentglugga, skrifar það þangað og prentar þegar letrið er komið
// og síðurnar hafa raðast. Skilar true þegar prentglugginn tók við skjalinu; false → kallarinn prentar gamla útlitið, sem stendur
// ÓBREYTT (snið vantar, neyðarrofinn skjalasnid_gamalt er á, eða smíðin kastaði: þá er bilunin skráð í Villuvakt). Skjalið er smíðað
// ÁÐUR en glugginn opnast, svo aldrei opnast tveir. Loki vafrinn sprettiglugganum er það ekki útlitsbilun: sama viðvörun og áður,
// nema kallarinn eigi prentleið sem þarf engan glugga (anGlugga = true): þá er skilað false og hann notar hana.
function snidPrenta(hvad, smida, anGlugga){
  let html = null;
  try {
    const S = (typeof skjalasnid === 'function') ? skjalasnid() : null;
    if(!S || !S.virkt()) return false;
    S.nytt();
    html = smida(S);
    if(!html || typeof html !== 'string' || html.indexOf('</body></html>') < 0) throw new Error('Skjalið kom tómt úr smíðinni.');
  } catch(e){
    try { skjalasnid().villa(hvad, e); } catch(_){ try { console.warn('[skjalasnid] ' + hvad, e); } catch(__){} }
    return false;
  }
  const win = window.open('', '_blank');
  if(!win){ if(anGlugga) return false; alert('Leyfðu sprettiglugga til að prenta.'); return true; }
  // Prentað þegar síðan er hlaðin og Poppins komið (annars prentast kerfisletur og síðuskiptin miðast við rangar hæðir), 150 ms síðar svo
  // röðun síðna ljúki. Leturskráin er sótt af netinu: hangi sú beiðni kviknar load aldrei, og þá er prentað samt eftir 4 sekúndur.
  const prenta = '<script>(function(){var b=0,p=function(){if(b)return;b=1;setTimeout(function(){window.print()},150)},f=function(){try{Promise.all(["400","500","600","700"].map(function(w){return document.fonts.load(w+" 12px Poppins","Þjónusta")})).then(p,p)}catch(e){p()}};if(document.readyState==="complete")f();else addEventListener("load",f);setTimeout(p,4000)})()<\/script>';
  win.document.write(html.replace('</body></html>', () => prenta + '</body></html>'));
  win.document.close();
  return true;
}
//§ snidTimabokPrentSida
// Tímaskýrsla til prentunar (printTimabok) í nýja skjalaútlitinu. EFNIÐ er það sama og gamla prentskjalið ber: nýjasti dagur efst,
// dagsetning á fyrstu línu hvers dags, samtala á hvern dag, dagvinna og yfirvinna þegar yfirvinna er á, samtala og samantekt á
// starfsmann. Sömu föll og sömu segðir (tbkYfSplit, tbkRowSplit, _phr); ekkert er reiknað upp á nýtt. Breytist annað fallið verður hitt
// að fylgja (test/skjalasnid-prentskjol).
function snidTimabokPrentSida(S, name, month, rows, yfCfg){
  const e = S.esc, hr = n => _phr(n);
  const dmy = s => { const p=String(s||'').split('-'); return p.length===3? `${p[2]}/${p[1]}/${p[0]}` : (s||''); };
  if(yfCfg === undefined) yfCfg = tbkSavedYf(name, month);
  const sorted = rows.slice().sort((a,b)=> String(b.date).localeCompare(String(a.date)) || String(a.employee).localeCompare(String(b.employee),'is'));
  const t = tbkYfSplit(sorted, yfCfg);
  const rsArr = tbkRowSplit(sorted, { on: t.on, thr: t.thr });
  const rsMap = new Map(sorted.map((r,i)=>[r, rsArr[i]]));
  const byDate = {}; for(const r of sorted){ (byDate[r.date]=byDate[r.date]||[]).push(r); }
  const f = x => ({ h: '<b>' + e(x) + '</b>' });
  const radir = [];
  Object.keys(byDate).sort().reverse().forEach(d=>{
    const list = byDate[d]; const dayH = list.reduce((s,r)=>s+(Number(r.hours)||0),0);
    const dayDv = list.reduce((s,r)=>s+((rsMap.get(r)||{}).dv||0),0), dayYf = list.reduce((s,r)=>s+((rsMap.get(r)||{}).yf||0),0);
    list.forEach((r,i)=>{
      const s = rsMap.get(r)||{dv:0,yf:0};
      const fremst = [i===0 ? f(dmy(d)) : '', r.employee||'', r.time_in||'', r.time_out||''];
      radir.push(t.on ? fremst.concat([hr(s.dv), s.yf>0?hr(s.yf):'', hr(r.hours)]) : fremst.concat([hr(r.hours)]));
    });
    radir.push({ kl:'bh-ds', c: t.on ? ['', 'Samtals '+dmy(d), '', '', hr(dayDv), dayYf>0?hr(dayYf):'', hr(dayH)] : ['', 'Samtals '+dmy(d), '', '', hr(dayH)] });
  });
  const reitur = (h, g) => '<div><span>' + e(h) + '</span><b>' + e(g) + '</b></div>';
  const samt = t.on
    ? '<div class="gi bh-gt" style="grid-template-columns:1fr 1.4fr 1fr">' + reitur('Dagvinna', hr(t.dv)) + reitur('Yfirvinna (yfir '+tbkThrTxt(t.thr)+' klst/dag)', hr(t.yf)) + reitur('Tímar alls', hr(t.total)) + '</div>'
    : '<div class="gi bh-gt" style="grid-template-columns:1fr">' + reitur('Tímar alls', hr(t.total)) + '</div>';
  const maeting = t.on
    ? S.tafla(['Dagsetning', 'Starfsmaður', ['Inn','c'], ['Út','c'], ['Dagvinna','r'], ['Yfirvinna','r'], ['Tímar','r']], radir, { kl:'tt bh-th', breiddir:['104px','','62px','62px','84px','84px','84px'] })
    : S.tafla(['Dagsetning', 'Starfsmaður', ['Inn','c'], ['Út','c'], ['Tímar','r']], radir, { kl:'tt bh-th', breiddir:['120px','','90px','90px','110px'] });
  const empRows = Object.keys(t.byEmp).sort((a,b)=>a.localeCompare(b,'is')).map(x=>{
    const m = t.byEmp[x];
    return t.on ? [x, String(m.days.size), hr(m.dv), hr(m.yf), f(hr(m.hours))] : [x, String(m.days.size), f(hr(m.hours))];
  });
  const samantekt = t.on
    ? S.tafla(['Starfsmaður', ['Dagar','r'], ['Dagvinna','r'], ['Yfirvinna','r'], ['Tímar','r']], empRows, { breiddir:['','100px','100px','100px','100px'] })
    : S.tafla(['Starfsmaður', ['Dagar','r'], ['Tímar','r']], empRows, { breiddir:['','110px','110px'] });
  return S.sida({ heiti:'Tímaskýrsla · '+(name||''), pilla: monthLabelStatic(month), eb:'Tímaskýrsla · fylgiskjal með reikningi', titill: name, haegri:'<b>Brunahólf ehf</b>', k:0.5, buid:false,
    efni: S.kort('Mæting starfsmanna', maeting + samt, { nr:false }) + S.kort('Samantekt á starfsmann', samantekt, { nr:false, heil:true }) });
}
//§ snidVinnuskjalSida
// Vinnuskjal (printVinnuskjal: efnislisti og tímaskýrsla á einu blaði fyrir starfsmann á staðnum) í nýja skjalaútlitinu.
// EFNISLISTINN kemur sem HTML úr forskoðun ritilsins (#gr-doc), eins og gamla skjalið fær hann, með óvistuðum breytingum: hér er hann
// LESINN úr því HTML-i, lína fyrir línu, og textinn fluttur óbreyttur yfir (ekkert reiknað, engu sleppt). Finnist ekki taflan, lína
// með öðrum fjölda reita, eða samtölurnar þrjár, kastar fallið og gamla skjalið prentast. test/skjalasnid-prentskjol gætir þess að
// forskoðunin sé í þeirri lögun sem lesið er úr. TÍMARNIR eru sömu línur og í gamla skjalinu, í tímaröð: ein tafla upp að 20 línum,
// annars tveir dálkar (þrír rúmast ekki með Poppins); yfir 92 línur skiptast þær á fleiri kort svo þær komist á síður.
function snidVinnuskjalSida(S, name, month, docHtml, rows, yfCfg){
  const e = S.esc, hr = n => _phr(n);
  const dmy = s => { const p=String(s||'').split('-'); return p.length===3? `${p[2]}/${p[1]}/${p[0]}` : (s||''); };
  // ── efnislistinn úr forskoðuninni ──
  const html = String(docHtml||'');
  const afk = s => String(s).replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const txt = h => afk(String(h||'').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
  const stak = re => { const m = re.exec(html); return m ? m[1] : ''; };
  const dags = txt(stak(/<div class="gr-doc-meta"[^>]*>\s*<div[^>]*>([\s\S]*?)<\/div>/));
  const ws = txt(stak(/<div class="gr-doc-ws"[^>]*>([\s\S]*?)<\/div>/)) || name || '';
  const kaupi = stak(/<div class="gr-doc-cust"[^>]*>([\s\S]*?)<\/div>/).split(/<br\s*\/?>/i).map(txt);
  const vegna = txt(stak(/<div class="gr-doc-vegna"[^>]*>([\s\S]*?)<\/div>/));
  const tafla = /<table class="gr-efni"[^>]*>([\s\S]*?)<\/table>/.exec(html);
  if(!tafla) throw new Error('Efnislistinn fannst ekki í forskoðuninni.');
  const trs = h => [...h.matchAll(/<tr([^>]*)>([\s\S]*?)<\/tr>/g)].map(m => ({ kl: (/class="([^"]*)"/.exec(m[1])||[])[1]||'', td: [...m[2].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(x => x[1]) }));
  const haus = trs(stak(/<table class="gr-efni"[^>]*>[\s\S]*?<thead[^>]*>([\s\S]*?)<\/thead>/))[0];
  const bolur = trs((/<tbody[^>]*>([\s\S]*?)<\/tbody>/.exec(tafla[1])||[])[1]||'');
  if(!haus || haus.td.length !== 4 || !bolur.length) throw new Error('Efnislistinn í forskoðuninni er ekki í þekktri lögun.');
  const radir = [], samt = [];
  for(const r of bolur){
    if(r.kl === 'sec' && r.td.length === 1) radir.push({ fy: txt(r.td[0]) });
    else if((r.kl === 'sub' || r.kl === 'grand') && r.td.length === 2) samt.push([txt(r.td[0].replace(/<span[^>]*>\s*fast verð\s*<\/span>/, '(fast verð)')), txt(r.td[1])]);
    else if(!r.kl && r.td.length === 4) radir.push([txt(r.td[0]), txt(r.td[1]), txt(r.td[2]), { h: '<b>' + e(txt(r.td[3])) + '</b>' }]);
    else throw new Error('Óþekkt lína í efnislistanum: ' + r.kl + ' (' + r.td.length + ' reitir).');
  }
  if(samt.length !== 3 || bolur[bolur.length-1].kl !== 'grand') throw new Error('Samtölur efnislistans fundust ekki.');
  const a = { eb:'Verktaki', nafn:'Brunahólf ehf', linur:['Verkstaður: '+ws, vegna] };
  const b = kaupi.some(Boolean) ? { eb:'Verkkaupi', nafn: kaupi[0], linur: kaupi.slice(1) } : null;
  const efni = S.kort('Sundurliðun', S.tafla([txt(haus.td[0]) || 'Liður', [txt(haus.td[1]),'r'], [txt(haus.td[2]),'r'], [txt(haus.td[3]),'r']], radir, { kl:'bh-ef bh-th', breiddir:['','150px','120px','150px'] }) + S.samtolur(samt), { nr:false });
  // ── tímarnir (sama röð, sömu föll og sömu segðir og í printVinnuskjal) ──
  if(yfCfg === undefined) yfCfg = tbkSavedYf(name, month);
  const sorted = (rows||[]).slice().sort((x,y)=> String(x.date).localeCompare(String(y.date)) || String(x.employee).localeCompare(String(y.employee),'is'));
  const t  = tbkYfSplit(sorted, yfCfg);
  const rs = tbkRowSplit(sorted, { on: t.on, thr: t.thr });
  const thaus = t.on ? ['Dags.', 'Starfsm.', ['Inn','c'], ['Út','c'], ['Dagv.','r'], ['Yfirv.','r'], ['Tímar','r']] : ['Dags.', 'Starfsm.', ['Inn','c'], ['Út','c'], ['Tímar','r']];
  const tveir = sorted.length > 20, PER = 46;
  // Tveir dálkar: hvor er 357 px. Breiddirnar eru mældar í Poppins (dagsetning 46/51 px, klukka 25/27 px við 9/10 px letur) svo dagsetning brotni aldrei;
  // nafnið fær afganginn og brotnar aðeins á orðabili.
  const breiddir = tveir ? (t.on ? ['64px','','32px','32px','35px','35px','44px'] : ['68px','','40px','40px','48px']) : (t.on ? ['104px','','70px','70px','90px','90px','90px'] : ['120px','','90px','90px','110px']);
  // Ein tímatafla úr línum [fra, til): dagsetningin stendur á fyrstu línu hvers dags og alltaf efst í töflunni.
  const ttafla = (fra, til) => S.tafla(thaus, sorted.slice(fra, til).map((r, i)=>{
    const s = rs[fra + i] || { dv:0, yf:0 }, sidasti = sorted[fra + i - 1];
    const fremst = [(i===0 || String(r.date) !== String(sidasti.date)) ? dmy(r.date) : '', r.employee||'', r.time_in||'', r.time_out||''];
    return t.on ? fremst.concat([hr(s.dv), s.yf>0?hr(s.yf):'', hr(r.hours)]) : fremst.concat([hr(r.hours)]);
  }), { kl:'tt bh-vt' + (tveir ? ' bh-v2' + (t.on ? ' bh-v9' : '') : ''), breiddir });
  const empRows = Object.keys(t.byEmp).sort((x,y)=>x.localeCompare(y,'is')).map(x=>{
    const m = t.byEmp[x];
    return t.on ? [x, String(m.days.size), hr(m.dv), hr(m.yf), hr(m.hours)] : [x, String(m.days.size), hr(m.hours)];
  });
  const reitur = (h, g) => '<div><span>' + e(h) + '</span><b>' + e(g) + '</b></div>';
  const fotur = '<div class="bh-vf">' + (empRows.length ? S.tafla(t.on ? ['Starfsmaður', ['Dagar','r'], ['Dagv.','r'], ['Yfirv.','r'], ['Tímar','r']] : ['Starfsmaður', ['Dagar','r'], ['Tímar','r']], empRows, { kl:'tt bh-ve' }) : '<div></div>') +
    '<div class="bh-vs">' + (t.on ? reitur('Dagvinna', hr(t.dv)) + reitur('Yfirvinna (yfir '+tbkThrTxt(t.thr)+' klst/dag)', hr(t.yf)) : '') + reitur('Tímar alls', hr(t.total)) + '</div></div>';
  let timar = '';
  if(!sorted.length) timar = S.kort('Tímaskýrsla', '<div class="tv"><p>' + e('Engar tímafærslur skráðar fyrir '+monthLabelStatic(month)+'.') + '</p></div>', { nr:false });
  else if(!tveir) timar = S.kort('Tímaskýrsla — mæting starfsmanna', ttafla(0, sorted.length) + fotur, { nr:false });
  else for(let i = 0; i < sorted.length; i += 2*PER){
    const n = Math.min(2*PER, sorted.length - i), per = Math.ceil(n/2), sidast = i + 2*PER >= sorted.length;
    timar += S.kort('Tímaskýrsla — mæting starfsmanna' + (i ? ', framhald' : ''), '<div class="bh-vc">' + ttafla(i, i+per) + (n > per ? ttafla(i+per, i+n) : '') + '</div>' + (sidast ? fotur : ''), { nr:false, heil:true });
  }
  return S.sida({ heiti:'Vinnuskjal · '+ws, pilla: dags, eb:'Vinnuskjal — efnislisti og tímaskýrsla', titill: ws, k:0, buid:false, efni: S.adilar(a, b) + efni + timar });
}
//§ snidGataUppgjorSida
// Verðskrá — uppgjör gataverks (printGataDoc í Gerð reikninga) í nýja skjalaútlitinu. EFNIÐ er það sama og gamla prentskjalið ber:
// göt eftir stærðum, kragar og borðar sem eitthvað er skráð á, og samtölurnar. Tölurnar koma úr sömu gögnum með sömu segðum og sama
// talnasniði (d.fmt er talnasnið kallarans); breytist annað fallið verður hitt að fylgja (test/skjalasnid-prentskjol).
function snidGataUppgjorSida(S, d){
  const e = S.esc, fmt = d.fmt, VSK = 1.24;
  const f = x => ({ h: '<b>' + e(x) + '</b>' });
  const qtyByKey = {}; for(const l of d.calc.lines) qtyByKey[`${l.band_cat}|${l.size_mm}`] = l;
  const bond = (cat, arr) => arr.map(r=>{
    const l = qtyByKey[`${cat}|${r.size_mm}`];
    if(!l) return null;
    return [r.size_label, fmt(r.rate_an_vsk)+' kr', String(l.qty), f(fmt(Math.round(l.qty*r.rate_an_vsk*VSK))+' kr')];
  }).filter(Boolean);
  const bondTafla = radir => S.tafla(['Stærð', ['Einingaverð án vsk','r'], ['Einingar','r'], ['Samtals m.vsk','r']], radir, { kl:'bh-th', breiddir:['','190px','120px','160px'] });
  const kragi = bond('kragi', d.kragi), bordi = bond('bordi', d.bordi);
  const got = d.holes.map(h => [h.size_label||h.group||'', String(h.stakar||0), fmt(h.rate_an_vsk)+' kr', f(fmt(h.m_vsk)+' kr')])
    .concat([{ kl:'al', c:['Göt samtals m.vsk', '', '', { h:'<span class="sx">' + e(fmt(d.totals.holes_m_vsk)+' kr') + '</span>' }] }]);
  const samt = (d.calc.bands_m_vsk>0 ? [['Bönd/Kragar samtals m.vsk', fmt(d.calc.bands_m_vsk)+' kr']] : []).concat([['Samtals m.vsk', fmt(d.calc.total_m_vsk)+' kr']]);
  return S.sida({ heiti:'Verðskrá — uppgjör · '+(d.name||''), pilla: d.manudur, eb:'Verðskrá — uppgjör', titill: d.name, haegri:'<b>Brunahólf ehf</b>kláraðir verkþættir', k:1, buid:false,
    efni: S.kort('Brunalokanir (göt)', S.tafla(['Stærð', ['Einingar','r'], ['Einingaverð án vsk','r'], ['Samtals m.vsk','r']], got, { kl:'bh-th', breiddir:['','120px','190px','160px'] }), { nr:false }) +
      (kragi.length ? S.kort('Eldvarnarkragi', bondTafla(kragi), { nr:false }) : '') +
      (bordi.length ? S.kort('Eldvarnar borði / band / háþenslukítti', bondTafla(bordi), { nr:false }) : '') +
      '<div class="kort bh-kb bh-st">' + S.samtolur(samt) + '</div>' });
}
//§ snidSkodunSida
// Innsend brunakerfisskoðun (flipinn Skoðanir, „Prenta / PDF") í nýja skjalaútlitinu. EFNIÐ er það sama og glugginn á skjánum sýnir:
// reitirnir tólf, ein lína á hvert skoðunaratriði (heiti = atriðalisti kallarans, niðurstaða, athugasemd), athugasemdir, undirritun
// verkkaupa og hver skilaði. mottekid er móttökutíminn eins og kallarinn sniður hann. Breytist glugginn verður þetta fall að fylgja
// (test/skjalasnid-skodun ber þau saman).
function snidSkodunSida(S, s, heiti, mottekid){
  const e = S.esc, inv = s.invite || {};
  const fields = (s.form_data && s.form_data.fields) || {};
  const checks = (s.form_data && s.form_data.checks) || {};
  const g = x => (x == null || x === '') ? '—' : String(x);
  const nidurstada = st => st === 'ok' ? { h: S.ilagi().h.replace(/Já$/, 'Í lagi') } : st === 'bad' ? { h: '<span class="ek">✗ Ólagi</span>' } : '—';
  const reitir = S.reitir([['Verkkaupi', g(inv.verkkaupi)], ['Kennitala', g(inv.kennitala)], ['Heimilisfang', g(inv.heimilisfang)], ['Póstnr', g(inv.postnumer)],
    ['Tengiliður', g(inv.tengilidur)], ['Sími', g(inv.simi)], ['Dags', g(fields.dagsetning)], ['Prófun', g(fields.profunarsvid)],
    ['Tegund kerfis', g(fields.tegund_kerfis)], ['Næsta skoðun', g(fields.naesta_skodun)], ['Prófun framkv. af', g(fields.profun_af)], ['Móttekið', g(mottekid)]]);
  const radir = Object.keys(heiti).map(k => { const c = checks[k] || {}; return [heiti[k], nidurstada(c.state), c.note || '']; });
  const undirritad = s.signature_customer ? String(s.signature_customer) : '';
  const undir = '<div class="un' + (undirritad ? '' : ' th2') + '"><div class="l">' +
    '<div' + (undirritad ? ' class="us"><img src="' + e(undirritad) + '" alt="Undirskrift">' : '>') + 'Undirritun verkkaupa' + (undirritad ? '' : '<b class="bh-ei">— ekki undirritað —</b>') + '</div>' +
    '<div>Skilað af<b>' + e(g(s.submitter_name)) + '</b>' + e(s.submitter_email || '') + '</div></div></div>';
  return S.sida({ heiti:'Brunakerfi skoðun · '+(inv.verkkaupi||''), felag:'sl', pilla: fields.dagsetning || '', eb:'Brunakerfi skoðun', titill: inv.verkkaupi || '', k:0, buid:false,
    efni: '<div class="kort bh-kb">' + reitir + '</div>' +
      '<div class="kort bh-kb">' + S.tafla(['Heiti', 'Niðurstaða', 'Athugasemd'], radir, { kl:'tt bh-th', breiddir:['','106px','276px'] }) + '</div>' +
      (fields.athugasemdir ? '<div class="vi bh-yf"><b>Athugasemdir:</b>' + e(fields.athugasemdir) + '</div>' : '') + undir });
}
