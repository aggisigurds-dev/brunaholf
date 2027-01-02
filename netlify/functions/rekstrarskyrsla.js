// rekstrarskyrsla.js — Rekstrarskýrsla dagsins fyrir Slökkvitæki og Brunahólf (Agnar 18.11.2026).
//
//   GET /api/rekstrarskyrsla?dagur=YYYY-MM-DD   (sjálfgefið: í dag, UTC = Ísland)
//     → { dagur, timabil[7], sl{…}, bh{…}, badir{tekjur, inn}, rod[30], samanburdur{dag,vika,svika}, ferskleiki{…} }
//
// AÐEINS LESTUR. Reiknireglurnar búa í _rekstur.js (prófaðar í test/rekstrarskyrsla.test.js); hér er aðeins sótt.
// Aðgangur: innskráður stjórnandi (hub_user-kakan, rola Admin) — tekjur beggja félaga, sama og Tekjur í beinni.
// Ekki innskráður → 401, starfsmaður sem er ekki Admin → 403. Lokað föll mæld með curl eftir birtingu.

const crypto = require('crypto');
const R = require('./_rekstur.js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const COOKIE = 'hub_user';
const STJORNENDUR = ['Admin'];

const svar = (status, body) => ({
  statusCode: status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  body: JSON.stringify(body),
});

async function sb(path, init = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
}

// Síðuskipt sókn. `qs` VERÐUR að bera order= sem gefur fasta röð (annars getur síðuskipting tvítalið eða sleppt).
async function allt(tafla, qs) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const r = await sb(`${tafla}?${qs}`, { headers: { Range: `${fra}-${fra + 999}`, 'Range-Unit': 'items' } });
    if (!r.ok) throw new Error(`${tafla}: ${r.status} ${(await r.text()).slice(0, 160)}`);
    const sida = await r.json();
    ut.push(...sida);
    if (sida.length < 1000) return ut;
  }
}
async function eitt(tafla, qs) {
  const r = await sb(`${tafla}?${qs}&limit=1`);
  if (!r.ok) return null;
  const j = await r.json();
  return j[0] || null;
}

// ---- innskráning (sama og postmoppur.js / odin.js) ----
function kokur(event) {
  const hra = (event.headers && (event.headers.cookie || event.headers.Cookie)) || '';
  const ut = {};
  String(hra).split(';').forEach((b) => {
    const i = b.indexOf('=');
    if (i < 1) return;
    try { ut[b.slice(0, i).trim()] = decodeURIComponent(b.slice(i + 1).trim()); } catch (e) { ut[b.slice(0, i).trim()] = ''; }
  });
  return ut;
}
async function notandi(event) {
  const tok = kokur(event)[COOKIE];
  if (typeof tok !== 'string' || tok.length < 20 || tok.length > 2000) return { villa: 401 };
  const i = tok.indexOf('.');
  if (i < 1) return { villa: 401 };
  const r = await sb('hub_adgangar_stilling?id=eq.1&pw_hash=not.is.null&select=session_secret,pw_changed_at');
  if (!r.ok) return { villa: 502 };
  const st = (await r.json())[0];
  if (!st || !st.session_secret) return { villa: 503 };
  const gogn = tok.slice(0, i);
  const rett = crypto.createHmac('sha256', st.session_secret).update(gogn).digest();
  const gefid = Buffer.from(tok.slice(i + 1), 'base64url');
  if (gefid.length !== rett.length || !crypto.timingSafeEqual(gefid, rett)) return { villa: 401 };
  let p;
  try { p = JSON.parse(Buffer.from(gogn, 'base64url').toString('utf8')); } catch (e) { return { villa: 401 }; }
  if (!p || typeof p.exp !== 'number' || p.exp < Math.floor(Date.now() / 1000)) return { villa: 401 };
  if (String(p.v || '') !== String(st.pw_changed_at || '')) return { villa: 401 };
  const uid = p.uid;
  if (typeof uid !== 'number' || !Number.isInteger(uid) || uid < 1) return { villa: 401 };
  const u = await sb(`hub_adgangar?id=eq.${uid}&select=id,nafn,notandanafn,rola,virkur`);
  if (!u.ok) return { villa: 502 };
  const n = (await u.json())[0];
  if (!n || !n.virkur) return { villa: 401 };
  return { nafn: (String(n.nafn || '').trim().split(/\s+/)[0] || String(n.notandanafn || '') || 'Ónefndur').slice(0, 40), stjornandi: STJORNENDUR.includes(n.rola) };
}
const hafnad = (v) => (v === 503 ? svar(503, { villa: 'Innskráning starfsmanna er ekki sett upp' })
  : v === 502 ? svar(502, { villa: 'Innskráning náðist ekki' })
    : v === 403 ? svar(403, { villa: 'Aðeins stjórnandi sér rekstrarskýrsluna' })
      : svar(401, { villa: 'innskraning' }));

// opts.fra: sækja frá öðrum degi (rekstur-manudir.js: sex mánuðir aftur) · opts.bhAdeins: sleppa töflum Slökkvitækis (aðeins Brunahólf þarf)
async function saekja(d, opts = {}) {
  const fra = opts.fra || R.fyrstiDagur(d);
  const bhAdeins = !!opts.bhAdeins;
  const sl = (f) => (bhAdeins ? Promise.resolve([]) : f());          // LAT: aðeins kallað þegar SL-taflan er sótt (annars ræst sókn sem enginn hlustar á)
  const fraTs = `${fra}T00:00:00Z`;
  const ajourSia = `registration_status=eq.Done&project_name=not.like.*${encodeURIComponent(R.GATAKORT_ENDIR)}`
    + `&or=(execution_date.gte.${fra},checked_date.gte.${fra})`;
  const [solur, voidRadir, vorur, verkbeidnir, verklidur, uttektir, paydaySl, timavera, pricing, ajour, holeRates, sentMeta, drog, paydayBh,
    tvNyjast, tvInnlestur, ajInnlestur, pdSlNyjast] = await Promise.all([
    sl(() => allt('solur', `select=id,status,is_credit,credit_of,greitt_med,upphaed_an_vsk,created_at,paid_at,krafa_sent_at,linur&or=(created_at.gte.${fraTs},paid_at.gte.${fraTs},krafa_sent_at.gte.${fraTs})&order=id.asc`)),
    sl(() => allt('solur', 'select=id&status=eq.void&order=id.asc')),
    sl(() => allt('vorur', 'select=id,nafn,flokkur,virkt&order=id.asc')),
    sl(() => allt('verkbeidnir', 'select=id,status,created_at,pickup,eytt_at&eytt_at=is.null&order=id.asc')),
    sl(() => allt('verklidur', 'select=job_id,status,eytt_at&eytt_at=is.null&order=id.asc')),
    sl(() => allt('customer_documents', `select=doc_date,is_duplicate&doc_type=eq.uttektarskyrsla&source=eq.app&doc_date=gte.${fra}&order=id.asc`)),
    sl(() => allt('payday_invoices_slokk', `select=status,paid_date,amount_ex&status=eq.PAID&paid_date=gte.${fra}&order=id.asc`)),
    allt('timavera_entries', `select=date,hours,project&date=gte.${fra}&date=lte.${d}&order=id.asc`),
    allt('pricing_guide', 'select=worksite_name,dagvinna_rate,effective_from&order=worksite_name.asc,effective_from.asc.nullsfirst,dagvinna_rate.asc'),
    // sýnin hefur engan einkvæman lykil: raðað eftir ÖLLUM völdum dálkum svo síðurnar gefi alltaf sama mengi
    // 02.01.2027: síðurnar sóttar samhliða. Sex mánuðir eru 15–16 síður; í röð báru þær mestan hluta biðarinnar á Yfirsýnarröndinni.
    alltSamhlida('skr_hub_skraningar', `select=project_name,serial_number,category_group,execution_date,checked_date,registration_status&${ajourSia}`
      + '&order=project_name.asc,serial_number.asc,category_group.asc.nullsfirst,execution_date.asc.nullsfirst,checked_date.asc.nullsfirst'),
    allt('hole_size_rates', 'select=scope,size_min_mm,size_max_mm,rate_an_vsk&category=eq.hole&scope=in.(generic,heklureitur)&order=id.asc'),
    sl(() => allt('krofur_yfirlit_meta', `select=inv_key,sent,sent_at&sent=eq.true&sent_at=gte.${fraTs}&order=inv_key.asc`)),
    sl(() => allt('invoice_drafts', 'select=worksite_name,work_month,total_m_vsk&order=id.asc')),
    allt('invoices', `select=status,greidsla_date,hofudstoll&source=eq.payday&status=eq.PAID&greidsla_date=gte.${fra}&order=id.asc`),
    eitt('timavera_entries', 'select=date&order=date.desc'),
    eitt('timavera_entries', 'select=imported_at&imported_at=not.is.null&order=imported_at.desc'),
    eitt('skr_hub_skraningar', `select=imported_at&imported_at=not.is.null&project_name=not.like.*${encodeURIComponent(R.GATAKORT_ENDIR)}&order=imported_at.desc`),
    bhAdeins ? Promise.resolve(null) : eitt('payday_invoices_slokk', 'select=updated_at&order=updated_at.desc.nullslast'),
  ]);
  // Kreditnóta miðast við dagsetningu FRUMSÖLUNNAR (Agnar 22.11.2026). Nótan getur verið í glugganum en frumsalan fyrir hann, svo frumsölur
  // sem vantar í lesturinn eru sóttar sér. Bregðist það heldur nótan eigin degi og er talin í kreditAnFrumsolu (aldrei þögult).
  let frumsolur = [], frumsolurBrast = false;
  if (!bhAdeins) {
    try {
      const hef = new Set(solur.map((r) => Number(r.id)));
      const vantar = [...new Set(solur.filter((r) => r.credit_of != null).map((r) => Number(r.credit_of)).filter((id) => Number.isInteger(id) && id > 0 && !hef.has(id)))];
      for (let i = 0; i < vantar.length; i += 150) frumsolur.push(...await allt('solur', `select=id,created_at,paid_at,greitt_med&id=in.(${vantar.slice(i, i + 150).join(',')})&order=id.asc`));
    } catch (e) { frumsolurBrast = true; frumsolur = []; }
  }
  const gogn = { solur, voidIds: voidRadir.map((r) => r.id), frumsolur, vorur, verkbeidnir, verklidur, uttektir, paydaySl, timavera, pricing, ajour,
    holeRates, sentMeta, drog, paydayBh };
  const nyjastGreitt = paydayBh.reduce((a, r) => (r.greidsla_date && r.greidsla_date > a ? r.greidsla_date : a), '');
  // 21.11.2026 — BH-reikningar sem eru MERKTIR GREIDDIR í Kröfu yfirliti (krofur_yfirlit_meta.paid, t.d. millifærsla
  // framhjá Payday) en Payday telur ekki greidda töldust hvergi í „Greitt til okkar" — október vantaði R-378 Landspítala
  // og R-372 Mosfellsbæ (3,32 m án vsk; yfirferð Agnars á yfirsýnarröndinni 21.11). Þeir bætast nú við á paid_at, með
  // höfuðstól eins og Payday-greiðslurnar. Payday-PAID reikningar eru ekki taldir aftur. Viðbót: bili sóknin stendur
  // Payday-talan óbreytt. `nyjastGreitt` (ferskleiki Payday) er reiknað á undan, svo það lýsir áfram Payday einu.
  try {
    const merkt = await allt('krofur_yfirlit_meta', `select=inv_key,paid_at&paid=eq.true&paid_at=gte.${fraTs}&order=inv_key.asc`);
    const tilvAf = (m) => (/^payday\|(\d{1,12})$/.exec((m && m.inv_key) || '') || [])[1];
    const tilv = [...new Set(merkt.map(tilvAf).filter(Boolean))];
    if (tilv.length) {
      const inv = await allt('invoices', `select=id,tilvisun,hofudstoll,status,utgafudagur&source=eq.payday&tilvisun=in.(${tilv.join(',')})&order=id.asc`);
      const eftirTilv = new Map(inv.map((i) => [String(i.tilvisun), i]));
      // Rýni 21.11: aðeins SENT (ógreiddur í Payday — CANCELLED/CREDIT voru aldrei greiðsla) og merktur innan 120 daga frá
      // útgáfu. 06.07.2026 voru 7 reikningar frá 2022–25 merktir greiddir í einni tiltekt (30,5 m, 235–1.313 dögum eftir
      // útgáfu); paid_at þar er smellurinn, ekki greiðsludagurinn, og ætti ekki að teljast innborgun þann dag.
      const DAGUR_MS = 86400000;
      for (const m of merkt) {
        const i = eftirTilv.get(String(tilvAf(m) || ''));
        if (!i || i.status !== 'SENT' || !m.paid_at || !i.utgafudagur || !(Number(i.hofudstoll) > 0)) continue;
        const dagar = (Date.parse(String(m.paid_at).slice(0, 10)) - Date.parse(String(i.utgafudagur).slice(0, 10))) / DAGUR_MS;
        if (dagar >= 0 && dagar <= 120) paydayBh.push({ status: 'PAID', greidsla_date: String(m.paid_at).slice(0, 10), hofudstoll: i.hofudstoll });
      }
    }
  } catch (e) { /* sjá að ofan */ }
  return {
    gogn,
    ferskleiki: {
      timavera: { nyjast: tvNyjast && tvNyjast.date, innlestur: tvInnlestur && tvInnlestur.imported_at },
      // Sami dagur og talan (ajourDags): ekki hrátt max(execution_date). Það lenti á einni röð í
      // afritinu „NLSH … gatakort" (framkvaemt_fra) á meðan Landspítalinn telur checked_date.
      ajour: { nyjast: R.ajourNyjast(ajour), innlestur: ajInnlestur && ajInnlestur.imported_at },
      payday_sl: pdSlNyjast ? { samstillt: pdSlNyjast.updated_at } : null,
      payday_bh: { nyjasta_greidsla: nyjastGreitt || null },
      frumsolur_brast: frumsolurBrast,
    },
  };
}

// Árið (11.12.2026): heilt ár af Ajour er ~25–37 þús. raðir. Síðurnar eru taldar fyrst og sóttar SAMHLIÐA (8 í senn), annars
// fer sóknin yfir tímamörk fallsins. Föst röð (order=) er skilyrði eins og í allt().
async function alltSamhlida(tafla, qs) {
  const h = await sb(`${tafla}?${qs}`, { method: 'HEAD', headers: { Prefer: 'count=exact', Range: '0-0', 'Range-Unit': 'items' } });
  const cr = h && h.headers && typeof h.headers.get === 'function' ? h.headers.get('content-range') : '';
  const n = Number(String(cr || '').split('/')[1]);
  if (!h.ok || !Number.isFinite(n)) return allt(tafla, qs);   // talning brást → hæga leiðin, sama niðurstaða
  const byrjun = [];
  for (let f = 0; f < n; f += 1000) byrjun.push(f);
  const ut = [];
  for (let i = 0; i < byrjun.length; i += 8) {
    const sidur = await Promise.all(byrjun.slice(i, i + 8).map(async (f) => {
      const r = await sb(`${tafla}?${qs}`, { headers: { Range: `${f}-${f + 999}`, 'Range-Unit': 'items' } });
      if (!r.ok) throw new Error(`${tafla}: ${r.status} ${(await r.text()).slice(0, 160)}`);
      return r.json();
    }));
    sidur.forEach((s) => ut.push(...s));
  }
  return ut;
}

const AJOUR_FRA = '2025-03-12';   // elsta Done-skráning í skr_hub_skraningar (mælt 11.12.2026) — göt fyrir það eru ómæld
const APP_FRA = '2026-05-04';     // fyrsta lokaða sala í appinu (yfirtaka Slökkvitækis)

// Aðeins tekjutöflurnar, afmarkaðar við árið (Ajour líka að ofan, annars kæmi allt síðara ár með).
async function saekjaAr(ar, til, sundur = false) {
  const fra = `${ar}-01-01`, fraTs = `${fra}T00:00:00Z`;
  const ajourSia = `registration_status=eq.Done&project_name=not.like.*${encodeURIComponent(R.GATAKORT_ENDIR)}`
    + `&or=(and(execution_date.gte.${fra},execution_date.lte.${til}),and(checked_date.gte.${fra},checked_date.lte.${til}))`;
  const [solur, voidRadir, timavera, pricing, ajour, holeRates, stolpi] = await Promise.all([
    // engin efri mörk: kreditnóta á næsta ári telst í mánuði frumsölunnar (regla 22.11) og iTimabilum sér um rest
    allt('solur', `select=id,num,status,is_credit,credit_of,greitt_med,upphaed_an_vsk,samtals,vidskiptategund,created_at,paid_at,krafa_sent_at&created_at=gte.${fraTs}&order=id.asc`),
    allt('solur', 'select=id&status=eq.void&order=id.asc'),
    allt('timavera_entries', `select=date,hours,project&date=gte.${fra}&date=lte.${til}&order=id.asc`),
    allt('pricing_guide', 'select=worksite_name,dagvinna_rate,effective_from&order=worksite_name.asc,effective_from.asc.nullsfirst,dagvinna_rate.asc'),
    alltSamhlida('skr_hub_skraningar', `select=project_name,serial_number,category_group,execution_date,checked_date,registration_status&${ajourSia}`
      + '&order=project_name.asc,serial_number.asc,category_group.asc.nullsfirst,execution_date.asc.nullsfirst,checked_date.asc.nullsfirst'),
    allt('hole_size_rates', 'select=scope,size_min_mm,size_max_mm,rate_an_vsk&category=eq.hole&scope=in.(generic,heklureitur)&order=id.asc'),
    // sölutegund hvers Stólpareiknings úr sýninni v_stolpi_tegund (sömu raðir og stolpi_reikningar). Bregðist sýnin er taflan lesin
    // beint og allt talið óflokkað — heildin er þá rétt en skiptingin tóm, aldrei röng.
    allt('v_stolpi_tegund', `select=reikn_nr,dags,upphaed,tegund_solu&dags=gte.${fra}&dags=lte.${til}&order=dags.asc,reikn_nr.asc,upphaed.asc`)
      .catch(() => allt('stolpi_reikningar', `select=reikn_nr,dags,upphaed&dags=gte.${fra}&dags=lte.${til}&order=dags.asc,reikn_nr.asc,upphaed.asc`)),
  ]);
  let frumsolur = [];
  const hef = new Set(solur.map((r) => Number(r.id)));
  const vantar = [...new Set(solur.filter((r) => r.credit_of != null).map((r) => Number(r.credit_of)).filter((id) => Number.isInteger(id) && id > 0 && !hef.has(id)))];
  for (let i = 0; i < vantar.length; i += 150) frumsolur.push(...await allt('solur', `select=id,created_at,paid_at,greitt_med,vidskiptategund&id=in.(${vantar.slice(i, i + 150).join(',')})&order=id.asc`));
  return { sundur, solur, voidIds: voidRadir.map((r) => r.id), frumsolur, vorur: [], verkbeidnir: [], verklidur: [], uttektir: [], paydaySl: [],
    timavera, pricing, ajour, holeRates, sentMeta: [], drog: [], paydayBh: [], stolpi };
}

// Read-only: payment-date rather than issue-date, strictly PAID-coded Payday invoices.
async function greiddAr(ar, til, felag, les = allt) {
  const fra = ar + '-01-01';
  const sl = felag === 'slokkvitaeki';
  const ds = sl ? 'paid_date' : 'greidsla_date';
  const fields = sl ? 'number,paid_date,amount_ex,amount_total' : 'tilvisun,greidsla_date,hofudstoll,upphaed_total';
  const rows = await les(sl ? 'payday_invoices_slokk' : 'invoices',
    'select=' + fields + '&status=eq.PAID' + (sl ? '' : '&source=eq.payday') + '&' + ds + '=gte.' + fra + '&' + ds + '=lt.' + R.plusDagar(til,1) + '&order=id.asc');
  const kr = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  return rows.map(r => ({n:String((sl?r.number:r.tilvisun)??''),d:String(r[ds]).slice(0,10),gross:kr(sl?r.amount_total:r.upphaed_total),net:kr(sl?r.amount_ex:r.hofudstoll),src:'payday'}));
}

function fyrirvararAr(ar, til, ajourNyjast) {
  const f = [];
  if (`${ar}-12-31` >= APP_FRA) f.push('Slökkvitæki: sala úr appinu frá 04.05.2026 (tekjuregla). Fyrir það er salan úr eldra kerfinu Stólpa, sýnd í sér röð.');
  else f.push('Slökkvitæki: allt árið er úr eldra sölukerfinu Stólpa (appið tók við 04.05.2026).');
  f.push('Stólpi geymir aðeins heildarupphæð með vsk. Upphæð án vsk er áætluð sem upphæð ÷ 1,24.');
  f.push('Úttektir, brunakerfi og búðarsala: appið ber sölutegund hverrar sölu. Stólpareikningur er flokkaður eftir línum reikningsins (Akstur eða Skýrslugerð = úttekt); staðgreiðslukennitala án lesins reiknings telst búðarsala. Reikningar sem hafa ekki verið lesnir eru „óflokkað“.');
  if (`${ar}-01-01` < AJOUR_FRA) f.push('Göt úr Ajour (Landspítalinn, Heklureitur) ná aftur til 12.03.2025. Göt fyrr eru ómæld.');
  if (ajourNyjast && ajourNyjast < til) f.push('Göt úr Ajour ná til ' + ajourNyjast.slice(8, 10) + '.' + ajourNyjast.slice(5, 7) + '. Nýrri göt vantar.');
  f.push('Tímar Brunahólfs eru metnir á núgildandi dagvinnutaxta verkstaðar í Verðskrá. Eldri taxtar eru ekki geymdir eftir dögum.');
  return f;
}

exports._greiddAr = greiddAr; exports._saekjaAr = saekjaAr; exports._fyrirvararAr = fyrirvararAr;
exports._saekja = saekja; // fyrir staðbundna sannprófun gegn SQL (netlify dev:exec, engin innskráning þarf)
exports._notandi = notandi; exports._hafnad = hafnad; exports._svar = svar; exports._allt = allt; // rekstur-manudir.js notar sömu innskráningu og lestur

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return svar(405, { villa: 'Aðeins GET' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return svar(500, { villa: 'Supabase vantar' });
  let n;
  try { n = await notandi(event); } catch (e) { return hafnad(502); }
  if (n.villa) return hafnad(n.villa);
  if (!n.stjornandi) return hafnad(403);

  const qs = event.queryStringParameters || {};
  const idag = new Date().toISOString().slice(0, 10);
  // ?ar=YYYY — tekjur ársins mánuð fyrir mánuð (líðandi ár til dags og árið á undan; Ajour nær ekki lengra aftur)
  if (qs.ar != null) {
    const ar = Number(qs.ar), nuAr = Number(idag.slice(0, 4));
    if (!/^\d{4}$/.test(String(qs.ar)) || ar < nuAr - 1 || ar > nuAr) return svar(400, { villa: 'Ár utan bils (síðasta ár eða þetta ár)' });
    const maxTil = ar === nuAr ? idag : `${ar}-12-31`;
    const til = qs.til == null ? maxTil : String(qs.til);
    const dt = new Date(til+'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(til) || !til.startsWith(ar+'-') || til > maxTil || Number.isNaN(dt.getTime()) || dt.toISOString().slice(0,10)!==til) return svar(400,{villa:'Ógilt samanburðartímabil'});
    const felag = qs.greitt;
    if (felag != null && !['brunaholf','slokkvitaeki'].includes(felag)) return svar(400,{villa:'Ógilt félag'});
    try {
      const [g,greitt] = await Promise.all([saekjaAr(ar, til, qs.sundur === '1'),felag?greiddAr(ar,til,felag).catch(()=>null):null]);
      const ajourNy = R.ajourNyjast(g.ajour);
      return svar(200, { arsham: true, ...R.arid(ar, til, g), ...(felag?{greitt:{felag,radir:greitt}}:{}), idag, fyrirvarar: fyrirvararAr(ar, til, ajourNy),
        ferskleiki: { ajour: { nyjast: ajourNy } }, sott: new Date().toISOString(), notandi: n.nafn });
    } catch (e) {
      return svar(502, { villa: 'Gögn náðust ekki: ' + String(e.message || e).slice(0, 200) });
    }
  }
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(qs.dagur || '')) ? qs.dagur : idag;
  // ómögulegur dagur (t.d. 2026-06-31) fær ekki að reikna bull-tímabil
  const t = new Date(d + 'T00:00:00Z');
  if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== d) return svar(400, { villa: 'Ógild dagsetning' });
  if (d > idag || d < '2026-05-01') return svar(400, { villa: 'Dagur utan bils (01.05.2026 til dagsins í dag)' });

  try {
    const { gogn, ferskleiki } = await saekja(d);
    const s = R.skyrsla(d, gogn);
    return svar(200, { ...s, idag, sott: new Date().toISOString(), ferskleiki, notandi: n.nafn });
  } catch (e) {
    return svar(502, { villa: 'Gögn náðust ekki: ' + String(e.message || e).slice(0, 200) });
  }
};
