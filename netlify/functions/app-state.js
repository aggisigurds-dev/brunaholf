// app-state.js — cross-device state persistence for the hub.
//
// Stores the user's tab/button/UI state in app_kv so it follows them
// across browsers/devices instead of living only in localStorage.
//
//   GET  /api/app-state?key=hub_state   → { value, updated_at } or 404 (lyklar í TOMT_GILDI: 200 með tómu gildi þegar röðin er ekki til)
//   POST /api/app-state                 body { key, value }

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const ALLOWED_KEYS = new Set([
  'hub_state',         // tabs + buttons + ui
  'kvittanir_templates',
  'multitool_settings', // ⚙️ Stillingar í Skjala-multitool (deilast milli vélanna 4)
  'ky_settings',        // Kröfu yfirlit: netfang bókara o.fl. sem allar vélar deila (05.09.2026)
  'cg_reports',         // Skýrslur (CG): notenda-skilgreindar skýrslur — sama eintak á öllum vélum (05.09.2026)
  // Mæting · verkstaðir: skýring við hverja röð (t.d. „veikur", „frí", „bíllinn
  // bilaði"). Lykill hverrar nótu er `YYYY-MM-DD|starfsmaður` og þær liggja undir
  // `value.ui`, svo `patch:{ui:{…}}` (hub_state_merge) skrifar EINA nótu í einu með
  // röð-læsingu — tvær vélar geta skrifað samtímis án þess að hvor yfirskrifi aðra.
  'maeting_notur',      // 23.09.2026 (Agnar: „texta lína hægra megin … vistist allstaðar")
  'timavera_gogn_syn',  // Tímavera · hrá gögn: tímabil, síur, röðun og sýn — eins á öllum vélum (11.12.2026, regla 15.10.2026)
  'bh_sameiginlegt',    // Lítil gögn sem notandi vistar og ALLIR nota: PDF-sniðmát seljenda og logo reiknings (17.12.2026, verk 840ed3ce). value.ui = { <nafn>: { ts, t } } — `patch.ui` sameinar eina færslu í einu. STRANGT hlið (innskráning/tóki) og aðeins nefndar færslur með stærðarþaki: sjá sameiginlegtSkrifa() neðar
  // 'bh_notandi' (stillingar eins notanda) er EKKI hér: það er aldrei sameiginleg röð, sjá notandi() neðar.
  // 'bh_drog' (óvistuð drög) er EKKI hér: það er aldrei sameiginleg röð, sjá drog() neðar.
]);

// ── Röð sem er ekki til enn (30.12.2026) ──────────────────────────────────────
// Röð í app_kv verður fyrst til við fyrstu vistun. Fyrir lyklana hér er „engin röð" eðlileg staða sem síður lesa við venjulega hleðslu, svo
// lestur svarar 200 með TÓMU gildi í stað 404 — eins og bh_notandi og bh_drog gera. Mælt 30.12.2026: hver síða hubbsins fékk 404 á
// ?key=bh_sameiginlegt (hladaSnidmat les röðina 2,5 s eftir hverja hleðslu og enginn hafði vistað sniðmát eða logo).
// Lykill fer AÐEINS hingað þegar ALLIR lesendur hans þola tómt 200-svar:
//   · bh_sameiginlegt → { ui: {} }: eini lesandinn er saekja() í js/vistun-taekja.js, sem breytti 404 þegar í { value: { ui: {} } }.
//   · cg_reports → []: eini lesandinn er renderSkyrslur (hub/renderSkyrslur.js), sem tekur aðeins við fylki með innihaldi; tómt fylki og 404
//     skilja sjálfgefnu skýrslurnar eftir óbreyttar. Röðin var ekki til 30.12.2026 og flipinn Skýrslur fékk 404 við hverja teikningu.
// hub_state má ALDREI fara hingað: samstilling hubbsins (syncFromServer í hub/sameiginlegt.js) les 404 sem „þjónninn á ekkert enn"
// (_serverHasRecord = false) og ákveður út frá því hvort heil staða eða aðeins breytingar fara upp.
// Hliðið er óbreytt: bh_sameiginlegt er strangt (krefst neðst), svo óinnskráður fær 401 áður en hingað er komið.
const TOMT_GILDI = new Map([
  ['bh_sameiginlegt', () => ({ ui: {} })],
  ['cg_reports', () => []],
]);

// ── Óvistuð drög (js/drog.js, 16.12.2026) ─────────────────────────────────────
// EIN RÖÐ PER INNSKRÁÐAN NOTANDA (app_kv 'bh_drog:<uid>'): drög bera nöfn og undirskrift, og „Hreinsa" hjá einum má
// aldrei snerta drag annars. Notandinn er lesinn úr undirritaðri köku eða, í innfelldri síðu appsins þar sem kakan
// fylgir ekki, úr hans eigin starfsmannatákni (haus x-hub-sb) — aldrei úr meginmáli eða slóð. Tíma-tókinn einn segir
// ekki hver notandinn er → 403.
// Glatað drag er ekki í boði: skrifi tæki yfir útgáfu sem það hefur ekki séð (`thekkt`), geymist hún sem „nafn~ts".
const DRAGNAFN = /^[a-z0-9:_-]{1,60}$/i;
const stadlad = (v) => Array.isArray(v) ? '[' + v.map(stadlad).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stadlad(v[k])).join(',') + '}'
    : JSON.stringify(v === undefined ? null : v);
const OPINBER_LYKILL = 'sb_publishable_YVpznM5EK01qOdevQwOcIg_rMjTkT7f';
// Sama tákn og appið notar sjálft á gagnagrunninn (sub 'hub:<uid>'); síðan fær það með postMessage (js/sb-starfstok.js).
// Hér er ekkert nýtt tákn búið til og það opnar aðeins drög eigandans.
async function uidUrStarfstoki(event) {
  const h = (event && event.headers) || {};
  const tok = String(h['x-hub-sb'] || '');
  if (!tok || tok.length > 2000) return null;
  const SBJWT = require('./_sb-jwt');
  let p = SBJWT.verifyStaffJwt(tok);
  if (!p) {
    // Undirskriftarleyndarmálið er ekki á þessum vef: Supabase sannreynir táknið (401 á ógildu eða útrunnu).
    // apikey er opinberi vafralykillinn (sami og í js/); það er Authorization-táknið sem er sannreynt.
    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_settings?select=id&limit=0`, { headers: { apikey: OPINBER_LYKILL, Authorization: `Bearer ${tok}` } });
    if (!r.ok) return null;
    p = SBJWT.lesaPayload(tok);
  }
  const m = /^hub:(\d+)$/.exec(String((p && p.sub) || ''));
  if (!m || p.role !== 'authenticated' || !SBJWT.ROLUR.includes(p.rola) || !(p.exp > Date.now() / 1000)) return null;
  const u = await fetch(`${SUPABASE_URL}/rest/v1/hub_adgangar?id=eq.${m[1]}&select=id,virkur`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
  if (!u.ok) return null;
  const n = (await u.json())[0];
  return n && n.virkur ? Number(n.id) : null;
}

const geymdDrog = (ui, nafn) => Object.keys(ui).filter((k) => k.startsWith(nafn + '~') && ui[k] && ui[k].g != null)
  .map((k) => ({ id: k, g: ui[k].g, ts: ui[k].ts })).sort((a, b) => b.ts - a.ts);

async function drog(event) {
  let hver = await require('./_vord').hver(event);
  if (!hver || !hver.uid) {
    const uid = await uidUrStarfstoki(event).catch(() => null);
    hver = uid ? { uid } : null;
  }
  if (!hver) return json(403, { error: 'ENGINN_NOTANDI', message: 'Drög fylgja innskráðum notanda.' });
  const rod = 'bh_drog:' + hver.uid;
  const H = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' };
  const lesa = async () => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_kv?key=eq.${encodeURIComponent(rod)}&select=value,updated_at`, { headers: H });
    if (!r.ok) throw new Error('app_kv ' + r.status);
    const a = await r.json();
    return (a[0] && a[0].value && a[0].value.ui) || {};
  };
  try {
    if (event.httpMethod === 'GET') return json(200, { value: { ui: await lesa() }, notandi: hver.uid });
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    let b;
    try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid JSON' }); }
    // Síða sem var opnuð fyrir annan notanda má ekki skrifa hans drög í röð þess sem nú er innskráður.
    if (b.notandi != null && Number(b.notandi) !== hver.uid) return json(409, { error: 'ANNAR_NOTANDI' });
    const nafn = String(b.nafn || '');
    if (!DRAGNAFN.test(nafn)) return json(400, { error: 'nafn vantar' });
    const ui = await lesa();
    const nu = Date.now(), ts = Number(b.ts) || nu;
    const cur = ui[nafn] && ui[nafn].g != null ? ui[nafn] : null;
    const id = String(b.id || ''), til = id.startsWith(nafn + '~') && ui[id] && ui[id].g != null ? ui[id] : null;
    const breyting = {};
    // Sama innihald er aldrei geymt tvisvar.
    const geyma = (rod) => { const s = stadlad(rod.g); if (!geymdDrog(ui, nafn).some((x) => stadlad(x.g) === s)) breyting[nafn + '~' + rod.ts] = rod; };
    if (b.adgerd === 'vista' && b.g !== undefined) {
      const thekkt = Array.isArray(b.thekkt) ? b.thekkt.map(Number) : [];
      if (cur && !thekkt.includes(Number(cur.ts)) && stadlad(cur.g) !== stadlad(b.g)) geyma(cur);
      breyting[nafn] = { g: b.g, ts };
    } else if (b.adgerd === 'geyma' && b.g != null) {
      geyma({ g: b.g, ts });
    } else if (b.adgerd === 'opna') {
      if (!til) return json(404, { error: 'Geymdu drögin fundust ekki' });
      if (cur && stadlad(cur.g) !== stadlad(til.g)) geyma(cur);
      breyting[nafn] = { g: til.g, ts: nu };
      breyting[id] = { g: null, ts: nu };
    } else if (b.adgerd === 'henda') {
      if (til) breyting[id] = { g: null, ts: nu };
    } else return json(400, { error: 'Óþekkt aðgerð' });
    let eftir = ui;
    if (Object.keys(breyting).length) {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/hub_state_merge`, { method: 'POST', headers: H,
        body: JSON.stringify({ p_key: rod, p_ui: breyting, p_top: {}, p_deep: {} }) });
      if (!r.ok) throw new Error('hub_state_merge ' + r.status);
      eftir = (await r.json()).ui || {};
    }
    const nyja = b.adgerd === 'opna' ? eftir[nafn] : null;
    return json(200, Object.assign({ ok: true, geymd: geymdDrog(eftir, nafn) }, nyja ? { g: nyja.g, ts: nyja.ts } : {}));
  } catch (e) {
    return json(502, { error: String((e && e.message) || e).slice(0, 200) });
  }
}

// ── Stillingar eins notanda (js/vistun-taekja.js, 17.12.2026, verk 840ed3ce) ───────────────────────────────────────────────
// Lítil gögn sem notandinn vistar og eiga að fylgja HONUM milli tækja án þess að vera sameiginleg — sjálfgefna undirskriftin hans (mynd).
// EIN RÖÐ PER INNSKRÁÐAN NOTANDA (app_kv 'bh_notandi:<uid>'), sama innskráningarkrafa og drögin: notandinn er lesinn úr undirritaðri köku eða
// starfsmannatákni, aldrei úr meginmáli eða slóð, svo enginn les eða skrifar undirskrift annars. Nýjasti ts ræður per nafn (eldra tæki
// yfirskrifar aldrei nýrra); stærðarþak svo röðin geti ekki bólgnað.
// Þök (óháð rýni 17.12.2026): gildi ≤ STILLING_MAX, nöfn per notanda ≤ STILLING_MAX_NOFN, röðin öll ≤ STILLING_RAD_MAX. `updated_at` er
// fráteknað (hub_state_merge skrifar það sjálft í ui) og telst ekki með.
// Tímastimpill: klukka tækis sem er á undan má ekki læsa nafninu. ts er aldrei geymdur framar en klukka ÞJÓNSINS (klemmdur við „núna"), svo
// tæki sem sendir ts eftir 10 daga setur aðeins „núna" og næsta lögmæta vistun kemst að. Röng/neikvæð/ótalin gildi → „núna".
const STILLINGANAFN = /^[a-z0-9_]{1,40}$/i, STILLING_MAX = 200000, STILLING_MAX_NOFN = 30, STILLING_RAD_MAX = 1000000, FRATEKID_NAFN = 'updated_at';
const tsKlemmt = (x, nu) => { const n = Number(x); return Number.isFinite(n) && n > 0 ? Math.min(n, nu) : nu; };
const nofnIRod = (ui) => Object.keys(ui).filter((k) => k !== FRATEKID_NAFN);
async function notandi(event) {
  let hver = await require('./_vord').hver(event);
  if (!hver || !hver.uid) {
    const uid = await uidUrStarfstoki(event).catch(() => null);
    hver = uid ? { uid } : null;
  }
  if (!hver) return json(403, { error: 'ENGINN_NOTANDI', message: 'Stillingar fylgja innskráðum notanda.' });
  const rod = 'bh_notandi:' + hver.uid;
  const H = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' };
  const lesa = async () => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_kv?key=eq.${encodeURIComponent(rod)}&select=value,updated_at`, { headers: H });
    if (!r.ok) throw new Error('app_kv ' + r.status);
    const a = await r.json();
    return (a[0] && a[0].value && a[0].value.ui) || {};
  };
  try {
    if (event.httpMethod === 'GET') return json(200, { value: { ui: await lesa() }, notandi: hver.uid });
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    let b;
    try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid JSON' }); }
    if (b.notandi != null && Number(b.notandi) !== hver.uid) return json(409, { error: 'ANNAR_NOTANDI' });
    const nafn = String(b.nafn || '');
    if (!STILLINGANAFN.test(nafn) || nafn === FRATEKID_NAFN) return json(400, { error: 'nafn vantar' });
    if (b.v === undefined) return json(400, { error: 'Missing v' });
    const gildi = b.v === null ? null : b.v;
    const gildisLengd = JSON.stringify(gildi).length;
    if (gildisLengd > STILLING_MAX) return json(413, { error: 'Of stórt gildi' });
    const nu = Date.now(), ts = tsKlemmt(b.ts, nu);
    const ui = await lesa();
    if (ui[nafn] && Number(ui[nafn].ts) > ts) return json(200, { ok: true, eldra: true, gildandi: ui[nafn] });   // nýrra gildi þegar á þjóninum: ekki yfirskrifað
    if (!(nafn in ui) && nofnIRod(ui).length >= STILLING_MAX_NOFN) return json(413, { error: 'Of mörg nöfn' });
    const afgangur = Object.assign({}, ui); delete afgangur[nafn];   // röðin án færslunnar sem er að koma í staðinn
    if (JSON.stringify(afgangur).length + gildisLengd > STILLING_RAD_MAX) return json(413, { error: 'Röðin er full' });
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/hub_state_merge`, { method: 'POST', headers: H,
      body: JSON.stringify({ p_key: rod, p_ui: { [nafn]: { v: gildi, ts } }, p_top: {}, p_deep: {} }) });
    if (!r.ok) throw new Error('hub_state_merge ' + r.status);
    return json(200, { ok: true, ts });
  } catch (e) {
    return json(502, { error: String((e && e.message) || e).slice(0, 200) });
  }
}

// ── Sameiginleg gögn: PDF-sniðmát og logo reiknings (bh_sameiginlegt; óháð rýni 17.12.2026) ───────────────────────────────────
// Röðin er sameiginleg ÖLLUM og logoið fer á reikninga viðskiptavina, svo hún er STRÖNG (krefst í _vord-hliðinu neðst: óauðkennd beiðni → 401)
// og skrif eru aðeins nefndar færslur — aldrei heil röð:
//   · aðeins { key, patch:{ ui:{ <nafn>:{ ts, t } } } }; `value`, patch.top, patch.deep og allt annað → 400 (heil-röð-skrif og p_top/p_deep gætu
//     yfirskrifað allt eða bætt við efstu lyklum í röðinni);
//   · nafn: `pdf:<seljandi>` (1–100 stafir, engir stýristafir) eða `logo_reiknings`; eyðing er `t:null` (eyðingarmerki), ekki `null` færsla;
//   · gildi: pdf = hlutur (ekki fylki) ≤ SAM_PDF_MAX stafir; logo = `data:image/(png|jpeg|webp|gif);base64,…` ≤ SAM_LOGO_MAX stafir;
//   · þök: ≤ SAM_BEIDNI_NOFN nöfn í beiðni, ≤ SAM_MAX_NOFN nöfn í röðinni, röðin öll ≤ SAM_RAD_MAX, beiðnin ≤ SAM_BEIDNI_MAX;
//   · nýjasti ts ræður PER FÆRSLU: tæki með eldri breytingu (ts < þess sem þjónninn á) yfirskrifar aldrei nýrra — færslan er sleppt og svarið
//     segir `eldra:[nöfn]` með `gildandi`; ts er klemmdur við klukku þjónsins (sjá tsKlemmt).
// Lestur og samanburður eru ekki ein færsla í gagnagrunni (hub_state_merge læsir aðeins sameininguna): tvær VISTANIR á sömu færslu í sömu millisekúndu
// geta enn skarast, en það er sama staða og hjá bh_notandi/bh_drog og skaðinn takmarkast við þá einu færslu.
const SAM_NAFN = /^(?:pdf:[^\u0000-\u001f\u007f]{1,100}|logo_reiknings)$/;
const SAM_LOGO = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const SAM_PDF_MAX = 20000, SAM_LOGO_MAX = 600000, SAM_BEIDNI_NOFN = 20, SAM_MAX_NOFN = 200, SAM_RAD_MAX = 1500000, SAM_BEIDNI_MAX = 1000000;
const erHlutur = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
function samGildiVilla(nafn, t) {
  if (t === null) return null;                                   // eyðingarmerki
  if (nafn === 'logo_reiknings') {
    if (typeof t !== 'string' || !SAM_LOGO.test(t)) return [400, 'logo þarf að vera mynd (data:image/png|jpeg|webp|gif;base64)'];
    return t.length > SAM_LOGO_MAX ? [413, 'Of stór mynd'] : null;
  }
  if (!erHlutur(t)) return [400, 'sniðmát þarf að vera hlutur'];
  return JSON.stringify(t).length > SAM_PDF_MAX ? [413, 'Of stórt sniðmát'] : null;
}
async function sameiginlegtSkrifa(event) {
  const raun = String(event.body || '');
  if (raun.length > SAM_BEIDNI_MAX) return json(413, { error: 'Of stór beiðni' });
  let b;
  try { b = JSON.parse(raun || '{}'); } catch { return json(400, { error: 'Invalid JSON' }); }
  if (!erHlutur(b)) return json(400, { error: 'Invalid JSON' });
  if (b.value !== undefined) return json(400, { error: 'HEIL_RODIN_BONNUD', message: 'Aðeins nefndar færslur (patch.ui) má skrifa.' });
  const p = b.patch;
  if (!erHlutur(p) || Object.keys(p).some((k) => k !== 'ui') || !erHlutur(p.ui)) return json(400, { error: 'Aðeins patch.ui er leyft' });
  const nofn = Object.keys(p.ui);
  if (!nofn.length || nofn.length > SAM_BEIDNI_NOFN) return json(400, { error: 'Fjöldi nafna í beiðni er ólöglegur' });
  const nu = Date.now(), inn = {};
  for (const n of nofn) {
    const e = p.ui[n];
    if (!SAM_NAFN.test(n)) return json(400, { error: 'Ólöglegt nafn: ' + n.slice(0, 40) });
    if (!erHlutur(e) || e.t === undefined) return json(400, { error: 'Færsla þarf { ts, t }: ' + n.slice(0, 40) });
    const v = samGildiVilla(n, e.t);
    if (v) return json(v[0], { error: v[1] });
    inn[n] = { ts: tsKlemmt(e.ts, nu), t: e.t };                 // ný færsla smíðuð frá grunni: engir aukalyklar komast með
  }
  const H = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' };
  try {
    const rl = await fetch(`${SUPABASE_URL}/rest/v1/app_kv?key=eq.bh_sameiginlegt&select=value`, { headers: H });
    if (!rl.ok) throw new Error('app_kv ' + rl.status);
    const a = await rl.json();
    const ui = (a[0] && a[0].value && a[0].value.ui) || {};
    const taka = {}, eldra = [], gildandi = {};
    for (const n of Object.keys(inn)) {
      const g = ui[n];
      if (erHlutur(g) && Number(g.ts) > inn[n].ts) { eldra.push(n); gildandi[n] = g; } else taka[n] = inn[n];   // nýrra til á þjóninum: ekki yfirskrifað
    }
    const tekin = Object.keys(taka);
    if (!tekin.length) return json(200, { ok: true, merged: false, eldra, gildandi });
    if (nofnIRod(ui).length + tekin.filter((n) => !(n in ui)).length > SAM_MAX_NOFN) return json(413, { error: 'Of margar færslur' });
    if (JSON.stringify(Object.assign({}, ui, taka)).length > SAM_RAD_MAX) return json(413, { error: 'Röðin er full' });
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/hub_state_merge`, { method: 'POST', headers: H,
      body: JSON.stringify({ p_key: 'bh_sameiginlegt', p_ui: taka, p_top: {}, p_deep: {} }) });
    if (!r.ok) return json(r.status, { error: (await r.text()).slice(0, 300) });
    const ts = {}; tekin.forEach((n) => { ts[n] = taka[n].ts; });
    return json(200, Object.assign({ ok: true, merged: true, ts, updated_at: new Date().toISOString() }, eldra.length ? { eldra, gildandi } : {}));
  } catch (e) {
    return json(502, { error: String((e && e.message) || e).slice(0, 200) });
  }
}

// Er beiðnin um tiltekinn lykil? Ólæsilegt meginmál er það ekki (almenna leiðin svarar 400).
function erLykill(event, lykill) {
  if (event.httpMethod === 'GET') return (event.queryStringParameters || {}).key === lykill;
  if (event.httpMethod !== 'POST') return false;
  try { return JSON.parse(event.body || '{}').key === lykill; } catch (_) { return false; }
}
const erDrog = (event) => erLykill(event, 'bh_drog');
const erNotandi = (event) => erLykill(event, 'bh_notandi');
const erSameiginlegt = (event) => erLykill(event, 'bh_sameiginlegt');
// Keepit-spjöld (_keepit.js): ein röð per spjald og notanda, sama innskráningarkrafa og drögin.
const erKeepit = (event) => erLykill(event, 'bh_keepit');
async function keepit(event) {
  const [status, svar] = await require('./_keepit').keepit(event, await require('./_vord').hver(event));
  return json(status, svar);
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });

  if (erDrog(event)) return drog(event);
  if (erNotandi(event)) return notandi(event);
  if (erKeepit(event)) return keepit(event);
  if (erSameiginlegt(event) && event.httpMethod === 'POST') return sameiginlegtSkrifa(event);   // lestur fer um almennu leiðina (hliðið krefst innskráningar)

  if (event.httpMethod === 'GET') {
    const key = (event.queryStringParameters || {}).key || '';
    if (!ALLOWED_KEYS.has(key)) return json(400, { error: 'Unknown key' });
    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_kv?key=eq.${encodeURIComponent(key)}&select=value,updated_at`, {
      headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` },
    });
    if (!r.ok) return json(r.status, { error: (await r.text()).slice(0, 300) });
    const arr = await r.json();
    if (!arr.length) {
      if (TOMT_GILDI.has(key)) return json(200, { value: TOMT_GILDI.get(key)(), updated_at: null });   // engin röð enn: tómt gildi, ekki villa (ekkert er skrifað)
      return json(404, { error: 'Not found' });
    }
    return json(200, arr[0]);
  }

  if (event.httpMethod === 'POST') {
    let body;
    try { body = JSON.parse(event.body || '{}'); }
    catch { return json(400, { error: 'Invalid JSON' }); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { error: 'Invalid JSON' });   // 'null' og fylki: áður TypeError → 502
    const { key, value, patch } = body;
    if (!ALLOWED_KEYS.has(key)) return json(400, { error: 'Unknown key' });
    // Samstilling per lykil (05.09.2026): { key, patch:{ ui:{k:v|null}, top:{tabs:[…]} } } → RPC hub_state_merge
    // sameinar í EINNI færslu (row lock) svo 4 vélar yfirskrifi aldrei hver aðra. Skilar sameinaða gildinu.
    if (patch && typeof patch === 'object') {
      const rr = await fetch(`${SUPABASE_URL}/rest/v1/rpc/hub_state_merge`, {
        method: 'POST',
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_key: key, p_ui: (patch.ui && typeof patch.ui === 'object') ? patch.ui : {}, p_top: (patch.top && typeof patch.top === 'object') ? patch.top : {}, p_deep: (patch.deep && typeof patch.deep === 'object') ? patch.deep : {} }),
      });
      if (!rr.ok) return json(rr.status, { error: (await rr.text()).slice(0, 300) });
      const merged = await rr.json();
      return json(200, { value: merged, updated_at: new Date().toISOString(), merged: true });
    }
    if (value === undefined) return json(400, { error: 'Missing value' });

    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_kv?on_conflict=key`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify({ key, value, updated_at: new Date().toISOString() }),
    });
    if (!r.ok) return json(r.status, { error: (await r.text()).slice(0, 300) });
    const arr = await r.json();
    return json(200, arr[0] || { ok: true });
  }

  return json(405, { error: 'Method not allowed' });
};

function cors(){
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
  };
}
function json(statusCode, payload){ return resp(statusCode, JSON.stringify(payload), { 'content-type': 'application/json', ...cors() }); }
function resp(statusCode, body, headers){ return { statusCode, headers, body }; }

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'app-state', krefst: (e) => erDrog(e) || erKeepit(e) || erNotandi(e) || erSameiginlegt(e) }); }
