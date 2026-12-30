// veidin.js — 🎯 Veiðin: lifandi mælaborð endurheimtar-aðgerðarinnar.
// Backs veidin.html + hunt-kortin á jarvis.html.
//
//   GET /api/veidin  →  { baseline, nuna, delta, listar:{ amber, engin_skyrsla,
//                          rukkud_an_skyrslu, bundle_gloppur,
//                          systkini_kt, blob_graen, hud_buid_gloppa,
//                          drive_tvitok, skjol_an_ars } }        ~113 KB
//   GET /api/veidin?tolur=1 → { baseline, nuna, delta, tolur:true }  ~1,3 KB
//     Talningin er reiknuð Í SQL (count=exact + HEAD), engar raðir sóttar.
//     Notað af Jarvis og hubbinum, sem sýna FJÖLDA en aldrei listana sjálfa.
//   GET /api/veidin?tolur=uttektir → { ar, i_arsskodun, buid, eftir }  ein sýn (v_thjonustu_tolur), fyrir forsíðu hubbsins.
//
// 17.12.2026 — `listar.gleymd` (raðirnar á bak við „Gleymd félög", úr v_service_gaps: nafn, kennitala, ástæða) fylgir
//   fulla svarinu AÐEINS þegar kallarinn er innskráður starfsmaður (_vord.hver: hub_user-kaka eða gildur tóki).
//   Repóið er opið og /api/veidin er annars læsilegt án innskráningar, svo listinn sem sýnir nöfn og kennitölur
//   félaga er ekki sendur óinnskráðum. Svarið ber þá `adgangur:{starfsmadur:false}` svo síðan geti sagt „Innskráning
//   þarf"; bregðist lesturinn fyrir innskráðan kemur `villur:{gleymd:…}` (aldrei tómur listi sem „0").
//   ?tolur=1 snertir ekkert af þessu: engin innskráningarathugun, engin aukafyrirspurn.
//
// „nuna" les lifandi úr v_veidin_tolur · amber · engin_skyrsla · rukkud +
// hunt-sýnunum (sql/2026-08-31_v_veidin_hunt.sql). „baseline" er FÖST
// veiði-grunnlínan 2026-07-30 — staða um mánuði síðan, EKKI dagsins tala.
// Hunt-tölur eiga ENGA grunnlínu (nýtt skotmark). Read-only, service role.

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const { thekjaFra, arabil } = require('./_thekja');
const VL = require('../../js/veidi-listar.js');   // listar.gleymd: sama ástæðutexta og Jarvis-yfirlagið (UMD)

// Veiði-grunnlínan, tekin 2026-07-30 fyrir veiðina (STAÐREYNDIR §2).
// FAST — staða um mánuði síðan. Aldrei færa dags yfir á í dag; ný kort bætast við, grunnlínan stendur.
const BASELINE = {
  dags: '2026-07-30',
  stadir_i_thjonustu: 655,
  felog_i_thjonustu: 601,
  stadir_med_2026_skyrslu: 243,
  stadir_med_2025_skyrslu: 274,
  engin_skyrsla_25_26: 250,
  amber_felog: 28,
  rukkud_an_skyrslu: 45,          // þjónustustaðir með 2026-reikning en enga 2026-skýrslu
  stadir_med_samning: 144,
  felog_med_netfang: 409,
  skjol_an_ars: 336,
  skyrslur_2026: 294,
  skyrslur_2026_reviewed: 14,
  gleymd_felog: 56,
  // 📦 Bundle-pör eiga enga grunnlínu lengur: talningarreglan breyttist 17.12.2026 (_thekja.js telur reikninga á skrá),
  // svo gamla talan (69 / 153 / 7 úr sýninni einni) og ný tala eru ekki sama mælingin.
};

function cors(){ return { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'Content-Type', 'Access-Control-Allow-Methods':'GET,OPTIONS' }; }
function json(code, body, haus){ return { statusCode:code, headers:Object.assign({'Content-Type':'application/json'},cors(),haus||{}), body:JSON.stringify(body) }; }
function sbHeaders(extra){ return Object.assign({ apikey:SUPABASE_KEY, Authorization:`Bearer ${SUPABASE_KEY}` }, extra||{}); }
async function sbGet(path){
  const out=[];
  for(let from=0;;from+=1000){
    const r=await fetch(`${SUPABASE_URL}/rest/v1/${path}`,{ headers:sbHeaders({ Range:`${from}-${from+999}` }) });
    if(!r.ok) throw new Error('sbGet '+r.status+' '+(await r.text()).slice(0,140));
    const rows=await r.json().catch(()=>[]); out.push(...rows);
    if(rows.length<1000) break;
  }
  return out;
}

// _thekja flettir sjálft með limit/offset, svo engin Range-haus hér.
async function thekjuSaekja(path){
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: sbHeaders() });
  if(!r.ok) throw new Error('thekja '+r.status+' '+(await r.text()).slice(0,140));
  return r.json();
}

// Er kallarinn INNSKRÁÐUR starfsmaður? (hub_user-kaka eða gildur tóki — sama sannprófun og vörðurinn í _vord.js.)
// _vord.hver kastar aldrei; villa: 401 = ekki innskráður, 502/503 = tókst ekki að staðfesta (innskráningarþjónusta hæg
// eða ekki sett upp). Þak svo hægur Supabase haldi ekki svarinu. Sleppt úr ?tolur=1.
// ATH: vörðurinn fjarlægir `_hubtoki` úr slóðinni áður en hingað er komið; tókinn í HAUSNUM (x-hub-toki, sem
// hub-bru.js setur fyrir innfelldar síður) og kakan sjást áfram. Óþekkt = ekki innskráður (lokað þegar vafi).
const INNSKRANING_THAK_MS = 4000;
async function starfsmadur(event){
  let teljari;
  const thak = new Promise(res => { teljari = setTimeout(() => res({ villa: 502 }), INNSKRANING_THAK_MS); });
  try{
    const h = await Promise.race([ require('./_vord').hver(event), thak ]);
    return h && !h.villa ? { starfsmadur: true } : { starfsmadur: false, villa: (h && h.villa) || 401 };
  }catch(_){ return { starfsmadur: false, villa: 502 }; }
  finally{ clearTimeout(teljari); }
}

// Talning REIKNUÐ Í SQL — `Prefer: count=exact` + HEAD skilar aðeins hausnum
// („Content-Range: */213"), engum röðum. Þetta er munurinn á 34 KB og 0 bætum
// fyrir sömu töluna. Skilar null ef sýnin er ekki til, svo kallandinn geti
// fallið aftur á eldri leið í stað þess að birta 0 sem staðreynd.
async function sbCount(path){
  try{
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method:'HEAD', headers: sbHeaders({ Prefer:'count=exact' }),
    });
    if(!r.ok) return null;
    const n = parseInt(String(r.headers.get('content-range')||'').split('/')[1], 10);
    return Number.isFinite(n) ? n : null;
  }catch(_){ return null; }
}

// 💰 PENINGASÝNIRNAR (07.11.2026). Rannsóknarlotur fundu um 1,5 m.kr. sem lá úti og 133 staði
// sem bíða skoðunar. Sú leit var handvirk; mælingarnar eru nú sýnir sem endurreiknast og hanga
// hér, á sama stað og veiðin sem fyrir er — Agnar á ekki að þurfa að greina sama hlutinn tvisvar.
// Hver sýn ber `comment on view` með sínum gildrum (select obj_description('<sýn>'::regclass)).
// EKKERT þeirra hefur grunnlínu: ný skotmörk, og talan sjálf er markmiðið (niður í núll).
const PENINGASYNIR = [
  ['krafa_ekki_send',     'v_krafa_ekki_send'],       // breiða talan — SÖMU skilyrði og Vinnusamantektin (489)
  ['krafa_ekki_send_adgerd','v_krafa_ekki_send_adgerd'], // sá hluti sem má raunverulega senda
  ['kredit_an_endurgerdar','v_kredit_an_endurgerdar'],// kreditfært og aldrei endurgert
  ['verk_an_reiknings',   'v_verk_an_reiknings'],     // skýrsla til, enginn reikningur
  ['skodun_gleymd',       'v_skodun_gleymd'],         // lifandi tæki, skoðun gleymd
  ['taekjatolur_misraemi','v_taekjatolur_misraemi'],  // skýrsla og tækjaskrá stangast á
  ['skeytamidlun_vantar', 'v_skeytamidlun_vantar'],   // ógreitt og tóm skeytamiðlun
  // v_erindi_osvarad er VILJANDI EKKI HÉR (07.11.2026). Hún skilar 559 röðum en handmæling sama
  // dag gaf 9 raunverulega ósvaraða kúnna; hún er SÍA til að þrengja leit, ekki fundur. Tala sem
  // stendur á veiðiborði er lesin sem staðreynd, og 559 er það ekki. Sýnin stendur áfram í
  // grunninum með sinni viðvörun og spjaldið `postur` í Vinnusamantektinni mælir ósvarað í raun.
];
async function peningaTolur(){
  const out = {};
  await Promise.all(PENINGASYNIR.map(async ([lykill, syn]) => {
    out[lykill] = await sbCount(syn + '?select=*');   // null ef sýnin er ekki til
  }));
  return out;
}

// Aðeins tölurnar — enginn listi. Jarvis og hubburinn sýna FJÖLDA (spjöld,
// þrýstimæla, skotmörk); þeir lásu samt öll 113 KB af röðum til að fá þær.
// 09.09.2026: 95 KB af því voru fjórir listar sem Jarvis snertir aldrei
// (amber, engin_skyrsla, rukkud_an_skyrslu, bundle_gloppur). Fullur listi
// tilheyrir veidin.html — síðunni sem notandinn opnar sjálfur.
async function tolurHamur(){
  const curYear = new Date().getFullYear();
  // ⚠️ ALLTAF `select=*` í talningunni. `select=<dálkur>` skilar 400 ef dálkurinn
  //    heitir öðru nafni í sýninni (v_veidin_amber á `nafn`, ekki `felag`) — og
  //    sbCount kyngir því sem null. HEAD sækir engar raðir hvort eð er, svo `*`
  //    kostar ekkert og getur ekki brotnað á dálkanafni.
  // Pörin eru leiðrétt (_thekja.js): talið úr sýninni einni sagði hún 144 órukkaða þar sem 17 voru.
  const pörin = thekjaFra(thekjuSaekja, curYear).catch(() => null);
  const [tolur, huntRows, amberN, enginSkN, rukkudN, radir,
         systkiniN, blobN, hudN, driveN] = await Promise.all([
    sbGet('v_veidin_tolur?select=*'),
    sbGet('v_veidin_hunt_tolur?select=*').catch(() => []),
    sbCount('v_veidin_amber?select=*'),
    sbCount('v_veidin_engin_skyrsla?select=*'),
    sbCount('v_veidin_rukkud_an_skyrslu?select=*'),
    pörin,
    sbCount('v_veidin_systkini_kt?select=*'),
    sbCount('v_veidin_blob_graen?select=*'),
    sbCount('v_veidin_hud_buid_gloppa?select=*'),
    sbCount('v_veidin_drive_tvitok?select=*'),
  ]);
  const talan = (stada) => radir ? radir.filter(r => r.stada === stada).length : null;
  const porN = talan('klarad'), reiknN = talan('vantar_reikning'), skyrslaN = talan('vantar_skyrslu');
  const allsN = radir ? radir.length : null;                       // nefnari „Pör kláruð"
  // 💰 Peningasýnirnar (07.11.2026) — mælingar úr rannsóknarlotunum sem fundu um 1,5 m.kr.
  // Þær eru EINANGRAÐAR: `Promise.all` að ofan má ekki brotna þótt sýn vanti, og sbCount
  // skilar null í stað þess að birta 0 sem staðreynd. Engin grunnlína — nýtt skotmark.
  const pen = await peningaTolur();
  const t = tolur[0] || {};
  const hunt = huntRows[0] || {};
  const nuna = {
    dags: new Date().toISOString().slice(0, 10),
    stadir_i_thjonustu: t.stadir_i_thjonustu,
    felog_i_thjonustu: t.felog_i_thjonustu,
    stadir_med_2026_skyrslu: t.stadir_med_2026_skyrslu,
    stadir_med_2025_skyrslu: t.stadir_med_2025_skyrslu,
    engin_skyrsla_25_26: enginSkN,
    amber_felog: amberN,
    rukkud_an_skyrslu: rukkudN,
    stadir_med_samning: t.stadir_med_samning,
    felog_med_netfang: t.felog_med_netfang,
    skjol_an_ars: t.skjol_an_ars,
    skyrslur_2026: t.skyrslur_2026,
    skyrslur_2026_reviewed: t.skyrslur_2026_reviewed,
    gleymd_felog: t.gleymd_felog,
    bundle_por: porN,
    bundle_alls: allsN,
    bundle_reikn_vantar: reiknN,
    bundle_skyrsla_vantar: skyrslaN,
    systkini_kt: hunt.systkini_kt != null ? hunt.systkini_kt : systkiniN,
    blob_graen_an_skyrslu: hunt.blob_graen_an_skyrslu != null ? hunt.blob_graen_an_skyrslu : blobN,
    hud_buid_2026: hunt.hud_buid_2026,
    hud_buid_vs_skyrsla: hunt.hud_buid_vs_skyrsla != null ? hunt.hud_buid_vs_skyrsla : hudN,
    drive_2026_radir: hunt.drive_2026_radir,
    drive_2026_distinct: hunt.drive_2026_distinct,
    drive_tvitok: hunt.drive_tvitok != null ? hunt.drive_tvitok : driveN,
    ...pen,
  };
  const delta = {};
  for (const k of Object.keys(BASELINE)) {
    if (k === 'dags') continue;
    if (typeof nuna[k] === 'number') delta[k] = nuna[k] - BASELINE[k];
  }
  return json(200, { baseline: BASELINE, nuna, delta, tolur: true, bundle_ar: arabil(curYear) });
}

// Úttektir sem bíða — ein létt sýn, fyrir forsíðu hubbsins (24.12.2026). Sama tala og kortið í Slökkvitæki-appinu.
// Dálkarnir heita *_2026. Beri sýnin dálkinn `ar` ræður hann hvaða ár þeir lýsa; annars er það 2026. Svarið ber alltaf
// árið sem talan á við, svo óskoðaðir staðir 2026 sjást áfram sem 2026 eftir áramót: hvorki núllstilltir né sýndir sem nýtt ár.
async function uttektirHamur(){
  const t = (await sbGet('v_thjonustu_tolur?select=*'))[0] || {};
  const tala = (v) => v != null ? Number(v) : null;
  return json(200, { ar: Number(t.ar) || 2026, i_arsskodun: tala(t.i_arsskodun), buid: tala(t.buid_2026), eftir: tala(t.eftir_2026) });
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors() };
  if (event.httpMethod !== 'GET') return json(405, { error: 'GET only' });
  try {
    if ((event.queryStringParameters || {}).tolur === 'uttektir') return await uttektirHamur();
    if ((event.queryStringParameters || {}).tolur) return await tolurHamur();
    const curYear = new Date().getFullYear();
    // 17.12.2026: „Gleymd félög" — listinn sýnir nöfn og kennitölur, svo hann er sóttur AÐEINS ef kallarinn er innskráður
    // starfsmaður. Innskráningarathugunin og lesturinn fara samhliða hinum fyrirspurnunum (engin aukabið).
    const adgP = starfsmadur(event);
    const gleymdP = adgP.then(async (a) => {
      if (!a.starfsmadur) return null;
      try { return { rows: VL.gleymd(await sbGet('v_service_gaps?select=*')) }; }
      catch (e) { console.error('veidin: v_service_gaps', e && e.message); return { villa: 'lestur á v_service_gaps mistókst' }; }
    });
    const [tolur, amber, enginSk, rukkud, bundle, adg, gleymdSvar] = await Promise.all([
      sbGet('v_veidin_tolur?select=*'),
      sbGet('v_veidin_amber?select=*&order=sidasta_skodun.desc'),
      sbGet('v_veidin_engin_skyrsla?select=*&order=felag.asc.nullslast'),
      sbGet('v_veidin_rukkud_an_skyrslu?select=*&order=felag.asc.nullslast'),
      thekjaFra(thekjuSaekja, curYear),
      adgP,
      gleymdP,
    ]);
    const t = tolur[0] || {};
    // Hunt-listar: einangrað svo gamla veiðin brotni ekki ef sýn vantar.
    let hunt = {};
    let systkini = [], blobGraen = [], hudGloppa = [], driveTv = [], skjolAnArs = [];
    try {
      const [huntRows, sy, bl, hg, dt, sa] = await Promise.all([
        sbGet('v_veidin_hunt_tolur?select=*'),
        sbGet('v_veidin_systkini_kt?select=*&order=kennitala.asc,nafn.asc'),
        sbGet('v_veidin_blob_graen?select=*&order=nafn.asc'),
        sbGet('v_veidin_hud_buid_gloppa?select=*&order=nafn.asc'),
        sbGet('v_veidin_drive_tvitok?select=*&order=felag.asc.nullslast'),
        sbGet('v_veidin_skjol_an_ars?select=*&order=doc_id.asc'),
      ]);
      hunt = huntRows[0] || {};
      systkini = sy; blobGraen = bl; hudGloppa = hg; driveTv = dt; skjolAnArs = sa;
    } catch (_) { /* hunt er viðbót — eldri lyklar standa */ }
    // 💰 Peningasýnirnar (07.11.2026) — sérkall svo þær brotni ekki með hunt-blokkinni að ofan.
    const peningar = await peningaTolur();
    // 💰 Peningalistar (11.12.2026) — raðirnar á bak við peningatölurnar, fyrir popup á veidin.html
    // (Agnar: „hver samtala geti sýnt með popup hvað er innaní þeirri tölu"). Einangrað: bregðist sýn
    // standa hinar. Les-only; tolur-hamur (Jarvis) snertir þetta ekki, aðeins síðan sem notandinn opnar.
    let peningaListar = {};
    try {
      const [kredit, krafaAdg, krafaBreid, verkAnR, skodunGl, taekjaMis, skeytaV] = await Promise.all([
        sbGet('v_kredit_an_endurgerdar?select=*&order=samtals.desc.nullslast'),
        sbGet('v_krafa_ekki_send_adgerd?select=*&order=samtals.desc.nullslast'),
        sbGet('v_krafa_ekki_send?select=*&order=samtals.desc.nullslast'),
        sbGet('v_verk_an_reiknings?select=*&order=nafn.asc.nullslast'),
        sbGet('v_skodun_gleymd?select=*&order=taeki.desc.nullslast'),
        sbGet('v_taekjatolur_misraemi?select=*&order=mismunur.desc.nullslast'),
        sbGet('v_skeytamidlun_vantar?select=*&order=ogreiddir.desc.nullslast'),
      ]);
      peningaListar = { kredit_an_endurgerdar: kredit, krafa_adgerd: krafaAdg, krafa_breid: krafaBreid,
        verk_an_reiknings: verkAnR, skodun_gleymd: skodunGl, taekjatolur_misraemi: taekjaMis, skeytamidlun_vantar: skeytaV };
    } catch (_) { /* viðbót — peningatölurnar standa þótt listarnir vanti */ }
    // 📦 Bundle-pör frá 2026 til líðandi árs — sjá v_bundle_coverage. „gloppur" = ókláruð pör
    // (vantar reikning fyrst, svo vantar skýrslu, svo billed-via-Payday).
    const gOrder = { vantar_reikning: 0, vantar_skyrslu: 1, reikn_payday: 2 };
    const bundleGloppur = bundle.filter(b => b.stada !== 'klarad')
      .sort((a, b) => (gOrder[a.stada] - gOrder[b.stada])
        || String(a.felag || '').localeCompare(String(b.felag || ''), 'is'));
    const nuna = {
      dags: new Date().toISOString().slice(0, 10),
      stadir_i_thjonustu: t.stadir_i_thjonustu,
      felog_i_thjonustu: t.felog_i_thjonustu,
      stadir_med_2026_skyrslu: t.stadir_med_2026_skyrslu,
      stadir_med_2025_skyrslu: t.stadir_med_2025_skyrslu,
      engin_skyrsla_25_26: enginSk.length,
      amber_felog: amber.length,
      rukkud_an_skyrslu: rukkud.length,
      stadir_med_samning: t.stadir_med_samning,
      felog_med_netfang: t.felog_med_netfang,
      skjol_an_ars: t.skjol_an_ars,
      skyrslur_2026: t.skyrslur_2026,
      skyrslur_2026_reviewed: t.skyrslur_2026_reviewed,
      gleymd_felog: t.gleymd_felog,
      bundle_por: bundle.filter(b => b.stada === 'klarad').length,
      bundle_alls: bundle.length,
      bundle_reikn_vantar: bundle.filter(b => b.stada === 'vantar_reikning').length,
      bundle_skyrsla_vantar: bundle.filter(b => b.stada === 'vantar_skyrslu').length,
      systkini_kt: hunt.systkini_kt != null ? hunt.systkini_kt : systkini.length,
      blob_graen_an_skyrslu: hunt.blob_graen_an_skyrslu != null ? hunt.blob_graen_an_skyrslu : blobGraen.length,
      hud_buid_2026: hunt.hud_buid_2026,
      hud_buid_vs_skyrsla: hunt.hud_buid_vs_skyrsla != null ? hunt.hud_buid_vs_skyrsla : hudGloppa.length,
      drive_2026_radir: hunt.drive_2026_radir,
      drive_2026_distinct: hunt.drive_2026_distinct,
      drive_tvitok: hunt.drive_tvitok != null ? hunt.drive_tvitok : driveTv.length,
      ...peningar,
    };
    const delta = {};
    for (const k of Object.keys(BASELINE)) {
      if (k === 'dags') continue;
      if (typeof nuna[k] === 'number') delta[k] = nuna[k] - BASELINE[k];
    }
    const gleymdListi = gleymdSvar && gleymdSvar.rows ? gleymdSvar.rows : null;
    const adgangur = adg.starfsmadur ? { starfsmadur: true } : { starfsmadur: false, villa: adg.villa };
    const villur = gleymdSvar && gleymdSvar.villa ? { gleymd: gleymdSvar.villa } : null;
    return json(200, { baseline: BASELINE, nuna, delta, bundle_ar: arabil(curYear),   // árin sem pörin ná yfir
      listar: {
        amber, engin_skyrsla: enginSk, rukkud_an_skyrslu: rukkud, bundle_gloppur: bundleGloppur,
        systkini_kt: systkini, blob_graen: blobGraen, hud_buid_gloppa: hudGloppa,
        drive_tvitok: driveTv, skjol_an_ars: skjolAnArs,
        ...peningaListar,
        ...(gleymdListi ? { gleymd: gleymdListi } : {}),   // aðeins innskráðum
      },
      adgangur,
      ...(villur ? { villur } : {}),
    }, gleymdListi ? { 'Cache-Control': 'private, no-store' } : null);
  } catch (e) {
    return json(500, { error: String(e.message || e) });
  }
};

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'veidin' }); }
