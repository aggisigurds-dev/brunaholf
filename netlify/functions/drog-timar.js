// drog-timar.js — nýir Tímaveru-tímar fara SJÁLFIR inn í ósend drög mánaðarins (14.10.2026).
//
// Agnar 14.10.2026 (Skùlagata 26, okt '26 sýndi „＋ 16,1 klst nýir síðan vistað 12/10"): „Ég var að láta
// endurreikna en fór aftur í að vantaði tíma inn — ég vil bara að þetta fari sjálft inn innan þess mánaðar."
//
// Hvað gerist: fyrir hvert drag sem er (a) í vinnumánuði sem enn stendur (líka fyrri mánuður fyrstu 3 daga
// næsta mánaðar, því síðustu færslurnar koma á 2 tíma fresti), (b) ósent — status draft/overdue, ekkert
// payday_invoice_id, ekki samreiknað, (c) úr Tímaveru (source timavera) og (d) ekki á föstu verði — er gert
// NÁKVÆMLEGA það sem „📥 Fylla úr tímabók" + „💾 Vista" gera í Gerð Reikninga:
//   dagvinna/yfirvinna  = /api/timabok split (sama fall, sama regla: 8 klst/dag, helgar yfirvinna, hádegi Fjarðagötu)
//   smáhlutagjald       = taxti verðskrár (null → 137) × (dv+ev)  — aðeins ef dragið bar smáhlutagjald fyrir
//   akstur, staðfesting, efni, afsláttur = ÓBREYTT úr draginu
//   net / vsk / samtals = sama formúla og compute() í Gerð Reikninga
//   timavera_klst_vid_vistun = Tímaveru-klst mánaðarins NÚNA (svo Kröfu yfirlit telji nýja tíma frá þessu marki)
//
// Hvenær er EKKI snert: fast verð (fixed_total > 0), Ajour/gata-drög, send drög, og drög með
// „🔒tímar" í notes (Agnar vill handstýra tímunum). Breytist ekkert í Tímaveru (|Δ| < 0,05 klst) er ekkert vistað.
// SAMREIKNINGAR (17.12.2026) fá nýju tímana inn í ÁFANGA 2 (samreikningarInn, VB.aetlun) — áfangi 1 sleppir þeim enn.
// Allt er opið og sýgur inn þar til Agnar ýtir á 📌 Staðfesta (eða drögin fara: send/krafa send/Payday/falin).
// Lækki tímar í Tímaveru (leiðrétting, nætur-speglun) fylgir dragið líka niður — það speglar Tímaveru, hvora leið sem er.
//
//   GET  /api/drog-timar         → áætlunin, ekkert vistað — ALLTAF, með eða án ?dry=1 (15.11.2026: GET framkvæmir aldrei
//                                  verk; keyrslan stofnar nú drög, og fallið var opið hverjum sem kallaði)
//   POST /api/drog-timar         → keyrir (?dry=1 = áætlun; ?adeins=gata = aðeins Heklureitur)
//   Heklureits-drög (talin eftir götum úr Ajour, ekki tímum) fylgja Ajour í _gata-drog.js — sama keyrsla, 04.12.2026.
//   Hvort tveggja bak við starfsmanna-hliðið (P.requireStaff): áætlunin sýnir greiðendur, kt, upphæðir og tíma á veikindum.
// Áætlunin situr á drog-timar-background (netlify.toml, 10 mín eftir timavera-pull) — ALDREI hér (403 á HTTP).

// ── STOFNUN (15.11.2026, Agnar: „Fjallaböðin tímar og uppsafnað er ekki að koma sjálfkrafa inn í kröfuyfirlit. Mátt laga það
// varanlega") ── Starfið að ofan UPPFÆRÐI aðeins drög sem voru til, svo í nóvember (engin drög á neinu verki) var það aðgerðalaust
// (dry-run: skoðuð 0) og tímarnir sátu aðeins sem áætlun í „Tími eftir" — án yfirvinnu, Tímaskýrslu og Efnislista. Nú STOFNAR það
// fyrst drög LÍÐANDI mánaðar (aldrei eldri mánaðar) fyrir verk sem uppfylla ÖLL skilyrðin í stofnaDrog() — í dag aðeins verk í
// Verðskrá með dagvinnutaxta (Fjallaböðin, Fjarðagata, Orkureitur). Verk utan Verðskrár (t.d. Tindasel, Síðumúli 21) fá ekki
// sjálfvirk drög: taxtinn er verðákvörðun (rukkarinn 15.11: 8 af 86 drögum voru á 10.951/10.300, ekki sjálfgefnum 9.951).
// Stofnuð drög eru munuð í app_kv['drog_timar_stofnud'] og ALDREI stofnuð aftur — drög sem er eytt í Reikningalistanum lifna ekki við.
// Uppfærsluáfanginn sleppir líka drögum sem eru „📤 Send í bókun"/„📨 Krafa send" (meta sent/done) eða tengd Payday-reikningi
// (K.sjalfvirkTenging) — sein færsla má ekki breyta upphæð eftir að skjölin fóru.
//
// YFIRVINNA (yfirferð Lisbeth 15.11.2026): samningsbundin yfirvinna ræðst af Verðskrá `yfirvinna_samningur` (sjálfgefið AF,
// sql/2026-11-15_pricing_guide_yfirvinna_samningur.sql). EKKI eftirvinna_threshold_per_day / eftirvinna_leyfid — Viðskiptavinir-
// glugginn skrifar 8/true við hverja vistun, svo yfirvinna hefði laumast á hvert verk sem þar væri vistað.

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const timabok = require('./timabok');
const K = require('./_krofu-flokkun');
const P = require('./_portal');
const BT = require('../../js/taxtar.js');        // taxti: Verðskrá → síðustu drög → sjálfgefinn
const { verktaxti } = require('./_verktaxti');
const VB = require('../../js/vidbot-regla.js');   // viðbótartímar samreiknings — sama regla og Kröfu yfirlit

const MINNI = 'drog_timar_stofnud';   // app_kv-lykill: ["<verkstaður>|<YYYY-MM>", …] — drög sem þetta starf hefur stofnað

const GR_KM = 186, GR_FERD = 4000, GR_SMA = 137, GR_STADF = 20000;   // sömu fastar og Gerð reikninga (index.html)
const r2 = n => Math.round(n * 100) / 100;

// Mánuðir sem „standa": þessi mánuður, og sá fyrri fyrstu þrjá daga mánaðar (Ísland = UTC).
function manudirSemStanda(now) {
  const d = now || new Date();
  const ym = x => `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`;
  const ut = [ym(d)];
  if (d.getUTCDate() <= 3) { const f = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)); ut.push(ym(f)); }
  return ut;
}

async function sbGet(path) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
  if (!r.ok) throw new Error(`${path.split('?')[0]}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}
// Síðuskiptur lestur (PostgREST skilar mest 1000 röðum í einu). Slóðin VERÐUR að bera einkvæma röðun (order=id.asc),
// annars getur röð lent á tveimur síðum eða engri.
async function sbAll(path) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, Range: `${fra}-${fra + 999}`, 'Range-Unit': 'items' },
    });
    if (!r.ok) throw new Error(`${path.split('?')[0]}: ${r.status} ${(await r.text()).slice(0, 200)}`);
    const sida = await r.json();
    ut.push(...sida);
    if (sida.length < 1000) return ut;
  }
}
// PostgREST in.(…) með gildum sem bera bil, |, \, " og íslenska stafi.
const inLista = (gildi) => encodeURIComponent(`(${gildi.map((g) => `"${String(g).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',')})`);
// in.()-lestur í bútum svo slóðin verði aldrei of löng (2 lyklar á verk; 60 verk = 9,4 KB slóð í einu lagi).
async function sbInn(path, reitur, gildi, staerd = 40) {
  const ut = [];
  for (let i = 0; i < gildi.length; i += staerd) ut.push(...await sbGet(`${path}&${reitur}=in.${inLista(gildi.slice(i, i + staerd))}`));
  return ut;
}
const ktSnid = (k) => { const d = K.digits(k); return d.length === 10 ? `${d.slice(0, 6)}-${d.slice(6)}` : null; };
const naestiManudur = (man) => { const [y, m] = man.split('-').map(Number); const d = new Date(Date.UTC(y, m, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };

async function sbPatch(id, payload) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`invoice_drafts PATCH ${id}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return (await r.json())[0];
}

// PATCH með síu (t.d. updated_at-lás) — skilar öllum röðum sem hittust; tómt = enginn hitti (önnur vél var á undan).
async function sbPatchSia(sia, payload) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?${sia}`, {
    method: 'PATCH',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`invoice_drafts PATCH ${sia.split('&')[0]}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

async function sbUpsertKv(key, value) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/app_kv?on_conflict=key`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key, value, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(`app_kv ${key}: ${r.status} ${(await r.text()).slice(0, 200)}`);
}

// Sama formúla og compute() í Gerð Reikninga (index.html) — dv/ev koma úr tímabókinni, hitt úr draginu.
function reikna(d, pg, dvH, evH) {
  const sj = BT.fyrir(pg, [d]);   // drög án taxta: Verðskrá → sjálfgefið (eldra verk 9.951, nýtt 10.951)
  const dvR = Number(d.rate_dagvinna) || sj.dv;
  const evR = Number(d.rate_eftirvinna) || sj.ev;
  const kmR = Number(pg.akstur_km_rate) || GR_KM, ferdR = Number(pg.akstur_ferd_rate) || GR_FERD;
  const smaR = pg.smahlutagjald_per_h == null ? GR_SMA : Number(pg.smahlutagjald_per_h);
  const vskPct = Number(pg.vsk_pct) || 24;
  const km = Number(d.akstur_km) || 0, fr = Number(d.akstur_ferdir) || 0, gj = Math.round(Number(d.akstur_gjald) || 0);
  const stadf = Number(d.stadfesting) || 0;
  const sma = (Number(d.smahlutagjald) || 0) > 0 ? Math.round(smaR * (dvH + evH)) : 0;   // slökkt á draginu → áfram slökkt
  const mats = Array.isArray(d.materials_jsonb) ? d.materials_jsonb : [];
  const matSum = mats.length ? mats.reduce((a, m) => a + (Number(m.total) || Math.round((Number(m.price) || 0) * (Number(m.qty) || 0))), 0) : (Number(d.materials_total) || 0);
  const net0 = dvR * dvH + evR * evH + km * kmR + fr * ferdR + gj + sma + stadf + matSum;
  const discPct = Math.max(0, Math.min(100, Number(d.discount_pct) || 0));
  const disc = discPct > 0 ? Math.round(net0 * discPct / 100) : 0;
  // 15.11.2026: heilar krónur eins og compute() síðan 15.10.2026 („ISK ber enga aura" — 28 af 37 drögum báru aura í total_m_vsk).
  const net = Math.round(net0 - disc);
  const vsk = Math.round(net * vskPct / 100);
  return { dvH, evH, sma, net, vsk, total: net + vsk, matSum };
}

/* ÁFANGI 0 — stofna drög líðandi mánaðar. Verk fær drög AÐEINS ef ÖLL skilyrðin gilda (rukkarinn 15.11.2026):
 *   1. nafnið er nákvæmlega verkstaðurinn eins og /api/worksites reiknar hann (aliasMap[project] || project, eitt þrep) —
 *      annars teldist sami mánuður bæði í þrepi 2 (drögin) og þrepi 3 („Tími eftir") í Kröfu yfirliti;
 *   2. ≥ 1 klst í Tímaveru í mánuðinum;            3. engin invoice_drafts-röð fyrir verkstað+mánuð, í NEINNI stöðu;
 *   4. röð í Verðskrá (verk utan hennar: ástæðan er ó-rukkanlegt / gata / ekki í Verðskrá — K.ORUKKANLEGT er AÐEINS lesin
 *      fyrir verk utan Verðskrár, svo víð regla hennar (jól, frí, innri …) getur aldrei lokað raunverulegu verki);
 *   5. ekki gata (K.GATA = isGata hubbsins) og Verðskrá source 'timavera' eða tóm (ekki ajour, ekki fixed);
 *   6. dagvinnutaxti (> 0) í Verðskrá — taxti utan Verðskrár er verðákvörðun Agnars, ekki starfsins;
 *   7. ekki fast verð (Verðskrá fixed_amount, eða fixed_total á síðustu drögum verkstaðarins);
 *   8. engin krofur_yfirlit_meta-röð á draftinv|<ws>|<m>, og timavera|<ws>|<m> ekki falið (Agnar 06.08: falið = „á ekki að vera þarna");
 *   9. aldrei stofnað áður (app_kv MINNI) — eydd drög lifna ekki við;   10. greiðandi finnst;   11. samtala > 0
 *      (0 kr drög hverfa úr þrepi 2 OG 3 — sama gildra og Landsspítalinn í ágúst 2026).
 * Reitir eins og „📥 Fylla úr tímabók" + „💾 Vista" á nýjum drögum í Gerð reikninga (rateFor() í index.html): taxtar og heimilisfang
 * úr Verðskrá, greiðandi + kt + tilvísun eins og þrep 2 hópar (K.greidendur), smáhlutagjald á (taxti Verðskrár, 137 ef tómt),
 * staðfesting GR_STADF 20.000 nema stadfesting_default === false (regla ritilsins — ekki stadfesting_amount, sem ekkert viðmót skrifar),
 * akstur 0, efni tómt (Efnislistinn forfyllir Redder og efni af lager við opnun). Tímar úr tímabók: skipting hennar AÐEINS ef Verðskrá
 * ber yfirvinna_samningur, annars allt í dagvinnu (regla 15.10). Ekkert í notes — það prentast á Efnislistann.
 * Skrifað með INSERT … ignore-duplicates, ALDREI um /api/invoice-drafts (PATCH-fyrst + merge gæti yfirskrifað drög sem manneskja
 * vistaði á sömu mínútu). Minnið fær lykilinn á undan innsetningunni (eydd drög mega aldrei lifna við) og missir hann aftur ef
 * innsetningin bregst, svo næsta keyrsla reyni á ný. `stofnad` stendur aðeins á línu sem varð raunverulega til (eða, í dry, yrði til). */
async function stofnaDrog({ dry, man, PG, alltDrog, resolvePayer, minni, ut }) {
  const nm = naestiManudur(man);
  const [faerslur, aliases] = await Promise.all([
    sbAll(`timavera_entries?select=project,hours&date=gte.${man}-01&date=lt.${nm}-01&order=id.asc`),
    sbGet('project_aliases?select=canonical_name,alias').catch(() => []),
  ]);
  const aliasMap = {}; for (const a of aliases || []) if (a && a.alias) aliasMap[a.alias] = a.canonical_name;
  const klst = new Map();
  for (const r of faerslur) { const p = aliasMap[r.project] || r.project; if (p) klst.set(p, (klst.get(p) || 0) + (Number(r.hours) || 0)); }

  const tilDrog = new Set(), fastSidast = new Map();
  for (const d of [...alltDrog].sort((a, b) => String(a.work_month).localeCompare(String(b.work_month)))) {
    tilDrog.add(`${d.worksite_name}|${d.work_month}`);
    fastSidast.set(d.worksite_name, Number(d.fixed_total) > 0);   // síðustu drög verkstaðarins ráða
  }
  const verk = [...klst.entries()].filter(([p, h]) => h >= 1 && !tilDrog.has(`${p}|${man}`)).map(([p]) => p).sort((a, b) => a.localeCompare(b, 'is'));
  const metaLyklar = verk.flatMap((p) => [`draftinv|${p}|${man}`, `timavera|${p}|${man}`]);
  const meta = await sbInn('krofur_yfirlit_meta?select=inv_key,hidden', 'inv_key', metaLyklar);
  const metaBy = new Map(meta.map((m) => [m.inv_key, m]));

  for (const ws of verk) {
    const lykill = `${ws}|${man}`;
    const lina = { ws, m: man, klst: Math.round(klst.get(ws) * 100) / 100 };
    const pg = PG[ws];
    const src = pg ? String(pg.source || '') : '';
    let astaeda = null;
    if (!pg) astaeda = K.ORUKKANLEGT.test(ws) ? 'ó-rukkanlegt' : K.GATA.test(ws) ? 'gata-/Ajour-verk' : 'ekki í Verðskrá';
    else if (K.GATA.test(ws)) astaeda = 'gata-/Ajour-verk';
    else if (src && src !== 'timavera') astaeda = src === 'ajour' ? 'Ajour-verk' : src === 'fixed' ? 'fast verð (Verðskrá)' : `Verðskrá: ${src}`;
    else if (!(Number(pg.dagvinna_rate) > 0)) astaeda = 'enginn dagvinnutaxti í Verðskrá';
    else if (Number(pg.fixed_amount) > 0 || fastSidast.get(ws)) astaeda = 'fast verð';
    else if (metaBy.has(`draftinv|${lykill}`)) astaeda = 'merkt í Kröfu yfirliti (draftinv)';
    else if ((metaBy.get(`timavera|${lykill}`) || {}).hidden) astaeda = 'falið í Kröfu yfirliti';
    else if (minni.has(lykill)) astaeda = 'stofnað áður (eytt síðan?) — ekki stofnað aftur';
    const payer = astaeda ? null : resolvePayer(ws);
    if (!astaeda && !payer) astaeda = 'enginn greiðandi';
    if (astaeda) { ut.stofnun.push({ ...lina, sleppt: astaeda }); continue; }

    try {
      const svar = await (timabok._innra || timabok.handler)({ httpMethod: 'GET', queryStringParameters: { worksite: ws, month: man } });
      const tb = JSON.parse(svar.body || '{}');
      if (svar.statusCode !== 200) throw new Error('timabok: ' + (tb.error || svar.statusCode));
      const tvNu = r2(Number((tb.totals || {}).hours) || 0);
      const sp = tb.split || {};
      const spDv = Number(sp.hours_dagvinna) || 0, spEv = Number(sp.hours_eftirvinna) || 0;
      const medYfirvinnu = pg.yfirvinna_samningur === true;
      const dvH = r2(medYfirvinnu ? spDv : spDv + spEv), evH = r2(medYfirvinnu ? spEv : 0);
      const stadf = pg.stadfesting_default !== false ? GR_STADF : 0;
      const frae = { rate_dagvinna: Number(pg.dagvinna_rate), rate_eftirvinna: Number(pg.eftirvinna_rate) || null,
        akstur_km: 0, akstur_ferdir: 0, akstur_gjald: 0, smahlutagjald: 1, stadfesting: stadf, materials_jsonb: [], materials_total: 0, discount_pct: 0 };
      const c = reikna(frae, pg, dvH, evH);
      if (!(c.total > 0)) { ut.stofnun.push({ ...lina, sleppt: '0 kr' }); continue; }
      const kt = ktSnid(payer.kt) || ktSnid(pg.kennitala);
      const rod = {
        worksite_name: ws, work_month: man, source: 'timavera', status: 'draft',
        customer_name: payer.customer, kennitala: kt, heimilisfang: pg.heimilisfang || null, tilvisun: payer.tilvisun || null,
        hours_dagvinna: dvH, hours_eftirvinna: evH, rate_dagvinna: frae.rate_dagvinna, rate_eftirvinna: BT.fyrir(pg, []).ev,
        akstur_km: 0, akstur_ferdir: 0, smahlutagjald: c.sma, stadfesting: stadf,
        materials_jsonb: [], materials_total: 0, discount_pct: 0,
        net_an_vsk: c.net, vsk_amount: c.vsk, total_m_vsk: c.total,
        timavera_klst_vid_vistun: tvNu,
        updated_at: new Date().toISOString(), updated_by: 'drog-timar (stofnað úr Tímaveru)',
      };
      Object.assign(lina, { greidandi: payer.customer, kt, dv: dvH, ev: evH, total: c.total });
      if (!dry) {
        // Minnið FYRST (og lykillinn fer aðeins í minnið sem keyrslan heldur þegar skrifin tókust).
        await sbUpsertKv(MINNI, [...minni, lykill]);
        minni.add(lykill);
        let svarRod;
        try {
          const r = await fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?on_conflict=worksite_name,work_month`, {
            method: 'POST',
            headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' },
            body: JSON.stringify(rod),
          });
          if (!r.ok) throw new Error(`invoice_drafts INSERT: ${r.status} ${(await r.text()).slice(0, 200)}`);
          svarRod = await r.json();
        } catch (e) {
          // Innsetningin brást: lykillinn úr minninu aftur, svo næsta keyrsla reyni á ný (mánuðurinn má ekki lokast án draga).
          minni.delete(lykill);
          const hreinsad = await sbUpsertKv(MINNI, [...minni]).then(() => true, () => false);
          throw new Error(String(e.message || e) + (hreinsad ? '' : ' — og minnið náðist ekki að hreinsa: mánuðurinn er lokaður sjálfvirkri stofnun'));
        }
        if (!Array.isArray(svarRod) || !svarRod.length) {
          // Drög urðu til á sama tíma (manneskja vistaði). Áfangi 1 fer með þau eins og hver önnur drög sem eru til.
          ut.stofnun.push({ ...lina, sleppt: 'drög urðu til á sama tíma — stofnun sleppt' });
          continue;
        }
        lina.id = svarRod[0].id;
      }
      lina.stofnad = true;
      ut.stofnud++; ut.stofnun.push(lina);
    } catch (e) {
      ut.villur++; ut.stofnun.push({ ...lina, villa: String(e.message || e) });
    }
  }
}

async function keyra(opts) {
  const dry = !!(opts && opts.dry);
  const manudir = manudirSemStanda(opts && opts.now);   // `now` aðeins fyrir próf — keyrslan notar rauntíma
  // 16.12.2026 (Agnar: „drögin þurfa að uppfærast við nýja tíma … og séu opin þangað til maður ýtir á staðfesta"): uppfærslan nær til ALLRA opinna
  // draga síðustu 6 mánaða, ekki aðeins líðandi (+ fyrri fyrstu 3 dagana). Það sem læsir er 📌 Staðfesta, send/krafa send, falið eða Payday-tenging —
  // venjuleg „Vista" í Gerð reikninga læsir engu. `manudir` (stofnun nýrra draga) er óbreytt.
  const inMan = Array.from({ length: 7 }, (_, i) => { const d = (opts && opts.now) || new Date(); const f = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)); return `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, '0')}`; }).join(',');
  // Sameiginleg gögn beggja áfanga: Verðskrá, greiðendakort og reikningar (greiðandi, sjálfvirk tenging við Payday), öll drög.
  // Minnið er lesið SÉR: bregðist lesturinn má áfangi 0 ekki keyra (tómt minni lífgaði eydd drög), en áfangi 1 heldur áfram.
  const minniLestur = sbGet(`app_kv?select=value&key=eq.${MINNI}`).then((r) => ({ r }), (e) => ({ e }));
  const [pgRows, cwmap, reikningar, alltDrog] = await Promise.all([
    sbGet('pricing_guide?select=*').catch(() => []),
    sbGet('customer_worksite_map?select=customer_name,worksite_name,kt_greidanda,confidence,tilvisun,retention_pct'),
    sbAll('invoices?select=id,tilvisun,kt_greidanda,customer_name,gjalddagi,upphaed_total,status,source&order=id.asc'),
    sbAll('invoice_drafts?select=id,worksite_name,work_month,total_m_vsk,customer_name,kennitala,status,payday_invoice_id,merged_into,fixed_total&order=id.asc'),
  ]);
  const PG = {}; for (const p of pgRows) PG[p.worksite_name] = p;
  const resolvePayer = K.greidendur({ cwmap, pguide: pgRows, invoices: reikningar });
  const tenging = K.sjalfvirkTenging({ drafts: alltDrog, invoices: reikningar, resolvePayer });
  const ut = { manudir, stofnud: 0, stofnun: [], skodud: 0, uppfaerd: 0, obreytt: 0, sleppt: 0, villur: 0, linur: [], dry };

  // ÁFANGI 0 — stofna drög líðandi mánaðar (aldrei fyrri mánaðar, þótt hann standi fyrstu 3 dagana).
  const ml = await minniLestur;
  if (ml.e) { ut.villur++; ut.stofnun.push({ m: manudir[0], villa: 'stofnun sleppt — minnið (app_kv) náðist ekki að lesa: ' + String(ml.e.message || ml.e) }); }
  else {
    const minni = new Set(Array.isArray(ml.r[0] && ml.r[0].value) ? ml.r[0].value : []);
    try { await stofnaDrog({ dry, man: manudir[0], PG, alltDrog, resolvePayer, minni, ut }); }
    catch (e) { ut.villur++; ut.stofnun.push({ m: manudir[0], villa: 'stofnun: ' + String(e.message || e) }); }
  }

  // ÁFANGI 1 — uppfæra ósend Tímaveru-drög mánaðanna sem standa (líka þau sem voru stofnuð rétt í þessu).
  // Bregðist lesturinn skilar keyrslan samt því sem áfangi 0 gerði (skýrslan má ekki týna stofnuðum drögum).
  let drog, metaBy;
  try {
    drog = await sbGet(`invoice_drafts?select=*&work_month=in.(${inMan})&status=in.(draft,overdue)&payday_invoice_id=is.null&order=work_month.desc,worksite_name.asc`);
    const meta = await sbInn('krofur_yfirlit_meta?select=inv_key,sent,done,hidden,confirmed,wf_state', 'inv_key', drog.map((d) => K.draftKey(d)));
    metaBy = new Map(meta.map((m) => [m.inv_key, m]));
  } catch (e) {
    ut.villur++; ut.linur.push({ villa: 'uppfærsla: ' + String(e.message || e) });
    return ut;
  }
  ut.skodud = drog.length;
  for (const d of drog) {
    const lina = { id: d.id, ws: d.worksite_name, m: d.work_month };
    try {
      let astaeda = null;
      const mt = metaBy.get(K.draftKey(d)) || {};
      if (String(d.source || '') !== 'timavera') astaeda = 'ekki Tímaveru-drag (' + d.source + ')';
      else if (Number(d.fixed_total) > 0) astaeda = 'fast verð';
      else if (d.merged_into || (Array.isArray(d.merged_from) && d.merged_from.length)) astaeda = 'samreiknað';
      // 16.12.2026: hluti mánaðarins er á viðbótardragi (t.d. eftir „Aftengja") — að draga alla Tímaveruna inn tvíteldi hann.
      else if (VB.vidbotardrog(alltDrog, d.worksite_name, d.work_month).length) astaeda = 'viðbótardrag til';
      else if (/🔒\s*t[ií]mar/i.test(String(d.notes || ''))) astaeda = '🔒tímar í notes';
      else if (mt.confirmed || (mt.wf_state && mt.wf_state.confirmed)) astaeda = '📌 staðfest';
      else if (mt.sent || mt.done) astaeda = mt.done ? '📨 krafa send' : '📤 sent í bókun';
      else if (mt.hidden) astaeda = 'falið í Kröfu yfirliti';
      else if (tenging.has(K.draftKey(d))) astaeda = 'tengt Payday-reikningi';
      if (astaeda) { ut.sleppt++; ut.linur.push({ ...lina, sleppt: astaeda }); continue; }

      const svar = await (timabok._innra || timabok.handler)({ httpMethod: 'GET', queryStringParameters: { worksite: d.worksite_name, month: d.work_month } });
      const tb = JSON.parse(svar.body || '{}');
      if (svar.statusCode !== 200) throw new Error('timabok: ' + (tb.error || svar.statusCode));
      const tvNu = r2(Number((tb.totals || {}).hours) || 0);
      const vid = (d.timavera_klst_vid_vistun == null || d.timavera_klst_vid_vistun === '')
        ? r2((Number(d.hours_dagvinna) || 0) + (Number(d.hours_eftirvinna) || 0))   // eldri drög án viðmiðs: gamla reglan (Kröfu yfirlit)
        : Number(d.timavera_klst_vid_vistun);
      const delta = r2(tvNu - vid);
      if (Math.abs(delta) < 0.05) { ut.obreytt++; ut.linur.push({ ...lina, tv: tvNu, obreytt: true }); continue; }

      const sp = tb.split || {};
      /* 15.10.2026 — Agnar: „svo oft eitthvað 0.1 klst í yfirvinnu og vesen",
       * „það á ekki að vera yfirvinna þarna".
       *
       * Þetta starf skrifaði yfirvinnuna úr /api/timabok (8 klst/dag, helgar
       * allar yfirvinna) beint í drögin — ÓHÁÐ hakinu „Reikna yfirvinnu af
       * tímabók" í Efnislistanum. Hakið er sjálfgefið AF, svo Agnar slökkti
       * aftur og aftur á einhverju sem hann hafði aldrei kveikt á.
       * MÆLT 15.10.2026: Skùlagata 26 sept. bar yfirvinnu 1,26 klst með hakið
       * AF, og átta drög síðan í júní báru yfirvinnu — þar af 0,02 klst (rúm
       * mínúta) á Hvaleyrarbraut og Stórhöfða, rukkuð á yfirvinnutaxta.
       *
       * Nú fer HEILDIN í dagvinnu. Summan er sú sama (frádrættir tímabókar
       * haldast, t.d. hádegi Fjarðagötu) — aðeins skiptingin breytist.
       *
       * Agnar vill samt geta kveikt á yfirvinnu þegar hún á við („en þá samt
       * kanski fínt að ég geti samt kveikt á yfirvinnu í kerfinu 8klst+").
       * Þjónninn sér ekki hakið sjálft (það býr í state.ui.timabok_edits hjá
       * vafranum) — en hann sér AFLEIÐINGU þess: beri drögin yfirvinnu er
       * búið að kveikja á henni þar. Hún er því notuð sem merkið:
       *
       *   ev > 0 á drögunum  → Agnar hefur kveikt; starfið heldur áfram að
       *                        skipta eftir reglu tímabókarinnar (8 klst/dag).
       *   ev = 0             → hrein drög; allt fer í dagvinnu, alltaf.
       *
       * Þannig ræður hakið í raun, án nýs dálks, og starfið getur hvorki
       * laumað yfirvinnu inn á hrein drög né þurrkað út þá sem hann valdi. */
      // 15.11.2026: auk þess skiptir Verðskrá `yfirvinna_samningur` (sjálfgefið AF; í dag aðeins Fjallaböðin) — svo drög sem voru
      // stofnuð á degi án yfirvinnu (ev = 0) fái hana þegar hún kemur. Viltu ekki yfirvinnu á slíku verki: „🔒tímar" í notes.
      const yfirvinnaValin = (Number(d.hours_eftirvinna) || 0) > 0 || (PG[d.worksite_name] || {}).yfirvinna_samningur === true;
      const spDv = Number(sp.hours_dagvinna) || 0, spEv = Number(sp.hours_eftirvinna) || 0;
      const dvH = r2(yfirvinnaValin ? spDv : spDv + spEv);
      const evH = r2(yfirvinnaValin ? spEv : 0);
      // Drög án taxta: saga verksins ræður (síðustu drög, tímar í Tímaveru), ekki aðeins þetta eina drag.
      let dT = d;
      if (!(Number(d.rate_dagvinna) > 0)) {
        const t = await verktaxti(sbGet, d.worksite_name, PG[d.worksite_name], await sbGet(`invoice_drafts?select=work_month,status,rate_dagvinna,rate_eftirvinna&worksite_name=eq.${encodeURIComponent(d.worksite_name)}`));
        dT = { ...d, rate_dagvinna: t.dv, rate_eftirvinna: Number(d.rate_eftirvinna) || t.ev };
      }
      const c = reikna(dT, PG[d.worksite_name] || {}, dvH, evH);
      const payload = {
        hours_dagvinna: dvH, hours_eftirvinna: evH, smahlutagjald: c.sma,
        net_an_vsk: c.net, vsk_amount: c.vsk, total_m_vsk: c.total,
        timavera_klst_vid_vistun: tvNu,
        updated_at: new Date().toISOString(), updated_by: 'drog-timar (sjálfvirkt úr Tímaveru)',
      };
      Object.assign(lina, { tv_adur: vid, tv: tvNu, delta, dv: dvH, ev: evH, total_adur: Number(d.total_m_vsk) || 0, total: c.total });
      if (!dry) await sbPatch(d.id, payload);
      ut.uppfaerd++; ut.linur.push(lina);
    } catch (e) {
      ut.villur++; ut.linur.push({ ...lina, villa: String(e.message || e) });
    }
  }

  // ÁFANGI 2 — samreikningar (17.12.2026). Áfangi 1 sleppir þeim ('samreiknað'), svo viðbótartímar biðu þar til manneskja ýtti á „Sameina
  // viðbót". Nú sogast þeir inn sjálfir, með SÖMU reglu (js/vidbot-regla.js) og sama læsi og hnappurinn, þar til 📌 Staðfesta.
  try { await samreikningarInn({ dry, drog, PG, tenging, ut }); }
  catch (e) { ut.villur++; ut.linur.push({ villa: 'samreikningar: ' + String(e.message || e) }); }
  return ut;
}

/* ── Samreikningar sjúga inn nýja tíma (17.12.2026, Agnar: „Öll drög/efnislistar eiga að vera opin og sjúga inn alveg þangað til ég ýti á
 * staðfesta") ── Samreikningur er drag sem hefur tekið inn aðra mánuði (merged_from). Áfangi 1 snertir hann ekki (einn mánuður í einu), og
 * viðbótin var handvirk. Hér er farið yfir hvern ósendan samreikning síðustu 6 mánaða og nýjum Tímaveru-tímum bætt í hann (og upprunamánuðinn)
 * með VB.aetlun — sama reglan og „Sameina viðbót" í Kröfu yfirliti, svo talan verður alltaf sú sama og eftir smell.
 * Aðeins mode 'inn': sé samreikningurinn farinn (Payday, bókun, Krafa send, greiddur, reikningsfærður, fast verð) fæst mode 'nytt' og hér er EKKERT
 * gert — nýtt viðbótardrag stofnar manneskja. Læst eins og áfangi 1: 📌 staðfest, falið, „🔒tímar" í notes, tengt Payday. Skrif með updated_at-lás og
 * afturköllun ef seinna skrifið bregst (eins og invoice-drafts sameinaVidbot). dry → ekkert skrifað en áætlunin reiknuð á staðbundnu eintaki. */
async function samreikningarInn({ dry, drog, PG, tenging, ut }) {
  const kandidatar = (drog || []).filter((d) => String(d.source || '') === 'timavera' && !d.merged_into
    && Array.isArray(d.merged_from) && d.merged_from.length && !K.GATA.test(d.worksite_name) && !VB.grunnur(d.worksite_name));
  const yfirlit = { skodud: kandidatar.length, uppfaerd: 0, sleppt: 0 };
  ut.samreikningar = yfirlit;
  if (!kandidatar.length) return;
  const allt = await sbAll('invoice_drafts?select=*&order=id.asc');
  const nz = (v) => Number(v) || 0;
  for (const samr of kandidatar) {
    const ws = samr.worksite_name;
    const lina = { ws, m: samr.work_month, samreikningur: true };
    try {
      const wsDrog = allt.filter((d) => d.worksite_name === ws || VB.grunnur(d.worksite_name) === ws);
      const meta = await sbInn('krofur_yfirlit_meta?select=inv_key,sent,done,hidden,paid,confirmed,wf_state', 'inv_key', wsDrog.map((d) => K.draftKey(d)));
      const metaBy = new Map(meta.map((m) => [m.inv_key, m]));
      const merki = (d) => metaBy.get(K.draftKey(d)) || null;
      const manudir = VB.allirManudir(wsDrog, wsDrog.find((d) => d.id === samr.id) || samr);
      const keda = wsDrog.filter((d) => manudir.includes(d.work_month) && VB.grunnur(d.worksite_name) === null);
      let astaeda = null;
      if (/🔒\s*t[ií]mar/i.test(String(samr.notes || ''))) astaeda = '🔒tímar í notes';
      else if (keda.some((d) => { const mt = merki(d) || {}; return mt.confirmed || (mt.wf_state && mt.wf_state.confirmed); })) astaeda = '📌 staðfest';
      else if (keda.some((d) => (merki(d) || {}).hidden)) astaeda = 'falið í Kröfu yfirliti';
      if (astaeda) { yfirlit.sleppt++; ut.sleppt++; ut.linur.push({ ...lina, sleppt: astaeda }); continue; }

      // Tímavera hvers mánaðar samreikningsins SJÁLFS (from/to — month= á samreikningsmánuði spannar allt tímabilið).
      const tb = {};
      for (const man of manudir) {
        const [y, m] = man.split('-').map(Number);
        const svar = await (timabok._innra || timabok.handler)({ httpMethod: 'GET', queryStringParameters: {
          worksite: ws, from: `${man}-01`, to: `${man}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}` } });
        const b = JSON.parse(svar.body || '{}');
        if (svar.statusCode !== 200) throw new Error('timabok ' + man + ': ' + (b.error || svar.statusCode));
        tb[man] = b;
      }
      const tv = Object.fromEntries(manudir.map((man) => {
        const t = tb[man].totals || {};
        return [man, { total: nz(t.hours), net: nz(t.net), ev: nz((tb[man].split || {}).hours_eftirvinna) }];
      }));
      let baett = 0; const adur = nz(samr.total_m_vsk); let eftir = adur;
      // Nýjasti mánuður fyrst: VB.nyirTimar úthlutar þakinu þannig. Hver viðbót er sett á staðbundna eintakið áður en næsti mánuður er reiknaður.
      for (const man of manudir.slice().reverse()) {
        const plan = VB.aetlun({
          ws, manudur: man, drog: wsDrog, pg: PG[ws] || null, tv,
          dagar: [...new Set((tb[man].rows || []).map((r) => r.date).filter(Boolean))].sort(),
          merki, tengdur: (d) => tenging.has(K.draftKey(d)),
        });
        if (plan.mode === 'ekkert') continue;
        if (plan.mode !== 'inn') { yfirlit.sleppt++; ut.sleppt++; ut.linur.push({ ...lina, manudur: man, sleppt: 'samreikningurinn er ' + plan.astaeda + ' — viðbót ' + plan.nyir_klst + ' klst bíður (nýtt viðbótardrag er manneskju)' }); continue; }
        const stimpill = { updated_at: new Date().toISOString(), updated_by: 'drog-timar (viðbót ' + plan.nyir_klst + ' klst, sjálfvirkt)' };
        const fyrri = plan.breytingar.map((b) => ({ id: b.rod.id, upd: b.rod.updated_at,
          vals: Object.fromEntries(Object.keys(b.eftir).concat(['updated_at', 'updated_by']).map((k) => [k, b.rod[k] === undefined ? null : b.rod[k]])) }));
        if (!dry) {
          const gerdar = [];
          try {
            for (let i = 0; i < plan.breytingar.length; i++) {
              const sia = `id=eq.${encodeURIComponent(fyrri[i].id)}&updated_at=` + (fyrri[i].upd ? 'eq.' + encodeURIComponent(fyrri[i].upd) : 'is.null');
              const rader = await sbPatchSia(sia, Object.assign({}, plan.breytingar[i].eftir, stimpill));
              if (!rader.length) throw new Error('drögin breyttust á annarri vél');
              gerdar.push(i);
            }
          } catch (e) {
            for (const i of gerdar) { try { await sbPatchSia(`id=eq.${encodeURIComponent(fyrri[i].id)}`, fyrri[i].vals); } catch (_) { /* næsta keyrsla sér muninn */ } }
            throw e;
          }
        }
        plan.breytingar.forEach((b) => Object.assign(b.rod, b.eftir, stimpill));   // staðbundið eintak — næsti mánuður sér viðbótina
        baett++; eftir = nz((plan.drag || {}).total_eftir) || eftir;
        ut.linur.push({ ...lina, manudur: man, nyir_klst: plan.nyir_klst, dv: plan.dv, ev: plan.ev, total_adur: adur, total: eftir });
      }
      if (baett) { yfirlit.uppfaerd++; ut.uppfaerd++; } else ut.obreytt++;
    } catch (e) {
      ut.villur++; ut.linur.push({ ...lina, villa: String(e.message || e) });
    }
  }
}

/* HANDVIRK STOFNUN úr Kröfu yfirliti (16.11.2026, Agnar: „ég vill ekki þurfa að fara inn í gerð reikninga, vill geta klárað
 * allt bara í kröfuyfirlit"). „＋ Stofna drög" og „🔗 Sameina" á Tími eftir-röðum kalla hingað um /api/invoice-drafts
 * (action 'stofna_ur_timaveru'). Reiknireglan er SÚ SAMA og í áfanga 0 (reikna + skipting tímabókar), en Agnar ákveður með
 * smellinum — svo varnir sjálfvirkninnar gilda ekki: hvaða mánuður sem er, verk utan Verðskrár leyfð, minnið ekki spurt.
 * Taxti: Verðskrá → síðustu drög sama verks með taxta („sendur reikningur er verðið") → sjálfgefinn, 10.951 á ný verk (js/taxtar.js; merkt í svari).
 * Yfirvinna aðeins ef Verðskrá segir samningsbundna og leyfða; annars allt í dagvinnu. Staðfesting eftir reglu ritilsins.
 * Mánuður sem á drög fyrir (í hvaða stöðu sem er) er aldrei snertur — honum er skilað sem `til`. Gata-/Ajour-verk og fast
 * verð eru ekki stofnuð hér. INSERT … ignore-duplicates, svo samtímis vistun manneskju yfirskrifast ekki. */
async function stofnaHandvirkt({ worksite, months, by }) {
  const ws = String(worksite || '').trim();
  const man = [...new Set((months || []).map((m) => String(m).trim()).filter((m) => /^\d{4}-\d{2}$/.test(m)))].sort();
  if (!ws || !man.length) return { status: 400, error: 'worksite_name og a.m.k. einn mánuður (months) þarf' };
  if (K.GATA.test(ws)) return { status: 409, error: 'Gata-/Ajour-verk er gert upp eftir götum, ekki tímum — notaðu Efnislista · göt.' };
  const [pgRows, cwmap, reikningar, wsDrog] = await Promise.all([
    sbGet('pricing_guide?select=*').catch(() => []),
    sbGet('customer_worksite_map?select=customer_name,worksite_name,kt_greidanda,confidence,tilvisun,retention_pct'),
    sbAll('invoices?select=id,tilvisun,kt_greidanda,customer_name,gjalddagi,upphaed_total,status,source&order=id.asc'),
    sbGet(`invoice_drafts?select=id,work_month,status,rate_dagvinna,rate_eftirvinna,customer_name,kennitala,heimilisfang,netfang,tilvisun,fixed_total&worksite_name=eq.${encodeURIComponent(ws)}&order=work_month.desc`),
  ]);
  const pg = pgRows.find((p) => p.worksite_name === ws) || null;
  const src = pg ? String(pg.source || '') : '';
  if (src && src !== 'timavera') return { status: 409, error: src === 'ajour' ? 'Verkið er Ajour-verk í Verðskrá — gert upp eftir götum.' : 'Verkið er á föstu verði í Verðskrá — stofnaðu drögin í Efnislistanum.' };
  if (pg && Number(pg.fixed_amount) > 0) return { status: 409, error: 'Verkið er á föstu verði í Verðskrá — stofnaðu drögin í Efnislistanum.' };
  const payer = K.greidendur({ cwmap, pguide: pgRows, invoices: reikningar })(ws) || null;
  const fyrriGr = wsDrog.find((d) => d.customer_name) || null;
  const { dv: dvR, ev: evR, ur: taxtiUr } = await verktaxti(sbGet, ws, pg, wsDrog);
  const medYfirvinnu = !!pg && pg.yfirvinna_samningur === true && pg.eftirvinna_leyfid !== false;
  const stadf = ((pg ? pg.stadfesting_default : undefined) !== false) ? GR_STADF : 0;   // regla ritilsins (rateFor)
  const customer = (payer && payer.customer) || (fyrriGr && fyrriGr.customer_name) || (pg && pg.customer_name) || null;
  const kt = ktSnid(payer && payer.kt) || ktSnid(pg && pg.kennitala) || ktSnid(fyrriGr && fyrriGr.kennitala);
  const ut = { ok: true, worksite_name: ws, stofnud: [], til: [], sleppt: [], taxti_ur: taxtiUr, greidandi: customer };

  for (const m of man) {
    const fyrir = wsDrog.find((d) => d.work_month === m);
    if (fyrir) { ut.til.push({ m, id: fyrir.id, status: fyrir.status }); continue; }
    try {
      const svar = await (timabok._innra || timabok.handler)({ httpMethod: 'GET', queryStringParameters: { worksite: ws, month: m } });
      const tb = JSON.parse(svar.body || '{}');
      if (svar.statusCode !== 200) throw new Error('timabok: ' + (tb.error || svar.statusCode));
      const tvNu = r2(Number((tb.totals || {}).hours) || 0);
      if (!(tvNu > 0)) { ut.sleppt.push({ m, astaeda: 'engir tímar í Tímaveru' }); continue; }
      const sp = tb.split || {};
      const spDv = Number(sp.hours_dagvinna) || 0, spEv = Number(sp.hours_eftirvinna) || 0;
      const dvH = r2(medYfirvinnu ? spDv : spDv + spEv), evH = r2(medYfirvinnu ? spEv : 0);
      const frae = { rate_dagvinna: dvR, rate_eftirvinna: evR, akstur_km: 0, akstur_ferdir: 0, akstur_gjald: 0, smahlutagjald: 1,
        stadfesting: stadf, materials_jsonb: [], materials_total: 0, discount_pct: 0 };
      const c = reikna(frae, pg || {}, dvH, evH);
      if (!(c.total > 0)) { ut.sleppt.push({ m, astaeda: '0 kr' }); continue; }
      const rod = {
        worksite_name: ws, work_month: m, source: 'timavera', status: 'draft',
        customer_name: customer, kennitala: kt, heimilisfang: (pg && pg.heimilisfang) || (fyrriGr && fyrriGr.heimilisfang) || null,
        tilvisun: (payer && payer.tilvisun) || null, netfang: (fyrriGr && fyrriGr.netfang) || null,
        hours_dagvinna: dvH, hours_eftirvinna: evH, rate_dagvinna: dvR, rate_eftirvinna: evR,
        akstur_km: 0, akstur_ferdir: 0, smahlutagjald: c.sma, stadfesting: stadf,
        materials_jsonb: [], materials_total: 0, discount_pct: 0,
        net_an_vsk: c.net, vsk_amount: c.vsk, total_m_vsk: c.total,
        timavera_klst_vid_vistun: tvNu,
        updated_at: new Date().toISOString(), updated_by: (by ? String(by).slice(0, 40) + ' · ' : '') + 'stofnað í Kröfu yfirliti',
      };
      const r = await fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?on_conflict=worksite_name,work_month`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' },
        body: JSON.stringify(rod),
      });
      if (!r.ok) throw new Error(`invoice_drafts INSERT: ${r.status} ${(await r.text()).slice(0, 200)}`);
      const inn = await r.json();
      if (!Array.isArray(inn) || !inn.length) { ut.til.push({ m, status: 'draft', samtimis: true }); continue; }   // manneskja vistaði á sama augnabliki
      ut.stofnud.push({ m, id: inn[0].id, klst: r2(dvH + evH), dv: dvH, ev: evH, taxti: dvR, smahlutir: c.sma, stadfesting: stadf, total: c.total });
    } catch (e) {
      ut.sleppt.push({ m, astaeda: String(e.message || e) });
    }
  }
  // Minnið: handstofnuð drög sem er eytt síðar mega ekki lifna við í sjálfvirku stofnuninni. Bregðist þetta er það ekki villa.
  if (ut.stofnud.length) {
    try {
      const ml = await sbGet(`app_kv?select=value&key=eq.${MINNI}`);
      const minni = new Set(Array.isArray(ml[0] && ml[0].value) ? ml[0].value : []);
      for (const s of ut.stofnud) minni.add(`${ws}|${s.m}`);
      await sbUpsertKv(MINNI, [...minni]);
    } catch (_) { /* aukaatriði */ }
  }
  return ut;
}

exports.keyra = keyra;
exports.stofnaHandvirkt = stofnaHandvirkt;
exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
  const g = P.requireStaff(event); if (g) return g;
  const q = event.queryStringParameters || {};
  const dry = event.httpMethod === 'GET' || q.dry === '1' || q.dry === 'true';   // GET = alltaf áætlun
  // Heklureits-drög (gata) talin úr Ajour — _gata-drog.js. ?adeins=gata sleppir Tímaveru-hlutanum.
  const { keyraGata } = require('./_gata-drog');
  try {
    if (q.adeins === 'gata') return json(200, { gata: await keyraGata({ dry }) });
    const ut = await keyra({ dry });
    ut.gata = await keyraGata({ dry }).catch((e) => ({ villa: String(e.message || e) }));
    return json(200, ut);
  }
  catch (e) { return json(500, { error: String(e.message || e) }); }
};

function cors() { return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' }; }
function json(statusCode, payload) { return resp(statusCode, JSON.stringify(payload), { 'content-type': 'application/json', ...cors() }); }
function resp(statusCode, body, headers) { return { statusCode, headers, body }; }

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'drog-timar' }); }
