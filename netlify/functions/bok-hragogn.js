// bok-hragogn.js — hrátölur Bókhaldsins, eina töflu í einu (19.12.2026). AÐEINS LESTUR, aðeins stjórnandi.
//
//   GET /api/bok-hragogn?tafla=solur&ar=2026        sölur appsins (Slökkvitæki) + „telst í tekjum?“ + mánuðir + brú frá Hreyfingarlista
//   GET /api/bok-hragogn?tafla=stolpi&ar=2026       sölureikningar eldra kerfisins Stólpa (Slökkvitæki)
//   GET /api/bok-hragogn?tafla=teya&ar=2026         posafærslur Teya (Slökkvitæki)
//   GET /api/bok-hragogn?tafla=banki&ar=2026&felag=slokkvitaeki|brunaholf
//   GET /api/bok-hragogn?tafla=reikningar&ar=2026   sölureikningar Brunahólfs (Payday + afrit úr Landsbankanum)
//   GET /api/bok-hragogn?tafla=reikningar&ar=2026&felag=slokkvitaeki   Payday-spegill Slökkvitækja (payday_invoices_slokk)
//
// Reglurnar búa í _bok-hragogn.js og eru SÖMU og í Rekstrarskýrslunni (sölur) og VSK-árinu (Brunahólf). Lesið er í síðum
// (1000 raðir hver) og fjöldinn borinn við count=exact: vanti raðir er svarið 502, aldrei þögul of lág tala.
'use strict';
const B = require('./_bok');
const H = require('./_bok-hragogn');

const URL_ = () => process.env.SUPABASE_URL;
async function allt(tafla, qs) {
  const ut = [];
  let n = null;
  for (let fra = 0; ; fra += 1000) {
    const r = await fetch(URL_() + '/rest/v1/' + tafla + '?' + qs, { headers: B.sbH({ Range: fra + '-' + (fra + 999), 'Range-Unit': 'items', Prefer: 'count=exact' }) });
    if (!r.ok) throw new Error(tafla + ': ' + r.status + ' ' + (await r.text()).slice(0, 160));
    const cr = r.headers && r.headers.get ? r.headers.get('content-range') : '';
    const m = /\/(\d+)$/.exec(String(cr || ''));
    if (m) n = Number(m[1]);
    const sida = await r.json();
    ut.push(...sida);
    if (sida.length < 1000) break;
  }
  if (n != null && ut.length !== n) throw new Error(tafla + ': ' + ut.length + ' raðir lesnar af ' + n);
  return ut;
}

const LOT = 80;
const iLotum = async (gildi, saekja) => {
  const ut = [];
  const hrein = [...new Set((gildi || []).filter((x) => x != null && x !== ''))];
  for (let i = 0; i < hrein.length; i += LOT) ut.push(...await saekja(hrein.slice(i, i + LOT)));
  return ut;
};
const inList = (gildi) => gildi.map((x) => encodeURIComponent(String(x))).join(',');

async function bhSkjol(invoiceIds) {
  return iLotum(invoiceIds, (ids) => allt('payday_skjol', 'select=id,invoice_id,tilvisun,tegund,skraarnafn&tegund=neq.kannad&invoice_id=in.(' + ids.join(',') + ')&order=id.asc'));
}

async function slokkSkjol(soluIds, numer, paydayIds) {
  const [solurEftirId, solurEftirNum, solurEftirDk, reikDocs] = await Promise.all([
    iLotum(soluIds, (ids) => allt('solur', 'select=id,num,dk_invoice_id&id=in.(' + ids.join(',') + ')&order=id.asc')),
    iLotum(numer, (nr) => allt('solur', 'select=id,num,dk_invoice_id&num=in.(' + inList(nr) + ')&order=id.asc')),
    iLotum(paydayIds, (ids) => allt('solur', 'select=id,num,dk_invoice_id&dk_invoice_id=in.(' + inList(ids) + ')&order=id.asc')),
    iLotum(numer, (nr) => allt('customer_documents', 'select=id,invoice_number,doc_type,file_name,storage_path,drive_file_id,is_duplicate&doc_type=eq.reikningur&invoice_number=in.(' + inList(nr) + ')&order=id.asc')),
  ]);
  const solur = [];
  const sedSolu = new Set();
  for (const s of [...solurEftirId, ...solurEftirNum, ...solurEftirDk]) {
    if (sedSolu.has(Number(s.id))) continue;
    sedSolu.add(Number(s.id));
    solur.push(s);
  }
  const ids = solur.map((s) => Number(s.id)).filter((id) => id > 0);
  const pairs = await iLotum(ids, (lot) => allt('document_pairs', 'select=solur_id,report_doc_id,invoice_doc_id,service_type&solur_id=in.(' + lot.join(',') + ')&order=id.asc'));
  const reportIds = pairs.map((p) => p.report_doc_id).filter((id) => id != null);
  const reportDocs = await iLotum(reportIds, (lot) => allt('customer_documents', 'select=id,invoice_number,doc_type,file_name,storage_path,drive_file_id,is_duplicate&id=in.(' + lot.join(',') + ')&order=id.asc'));
  return { solur, docs: [...reikDocs, ...reportDocs], pairs };
}

// Vörulínur eru viðbót við tölurnar: náist þær ekki standa upphæðirnar samt og svarið ber linur_vantar svo síðan geti sagt frá því.
async function festaVorur(ut, saekja, lykill) {
  try {
    const eftir = new Map();
    for (const [k, l] of await saekja()) { if (!eftir.has(k)) eftir.set(k, []); eftir.get(k).push(...l); }
    for (const r of ut.radir) r.vorur = H.vorutexti(eftir.get(lykill(r)));
  } catch (_) { ut.linur_vantar = true; }
  return ut;
}

async function solur(ar) {
  const fraTs = ar + '-01-01T00:00:00Z', tilTs = (ar + 1) + '-01-01T00:00:00Z';
  // stofnaðar á árinu + kreditnótur síðar (teljast í mánuði frumsölunnar) — sama gluggi og rekstrarskyrsla.js saekjaAr
  const cols = 'select=linur,id,num,status,is_credit,credit_of,hidden,customer_nafn,customer_kt,vidskiptategund,greitt_med,upphaed_an_vsk,vsk_upphaed,samtals,created_at,paid_at,krafa_sent_at';
  const [rodin, voidRadir] = await Promise.all([
    allt('solur', cols + '&created_at=gte.' + fraTs + '&order=id.asc'),
    allt('solur', 'select=id&status=eq.void&order=id.asc'),
  ]);
  const hef = new Set(rodin.map((r) => Number(r.id)));
  const vantar = [...new Set(rodin.filter((r) => r.credit_of != null).map((r) => Number(r.credit_of)).filter((id) => Number.isInteger(id) && id > 0 && !hef.has(id)))];
  const frum = [];
  for (let i = 0; i < vantar.length; i += 150) frum.push(...await allt('solur', 'select=id,num,created_at,vidskiptategund&id=in.(' + vantar.slice(i, i + 150).join(',') + ')&order=id.asc'));
  const ut = H.solurAr(ar, rodin.filter((r) => String(r.created_at) < tilTs || r.credit_of != null), voidRadir.map((r) => r.id), frum);
  const skjol = await slokkSkjol(ut.radir.map((r) => r.id), ut.radir.map((r) => r.num), []);
  H.festaSlokkSkjol(ut.radir, skjol, URL_(), (r) => ({ id: r.id, reference: r.num }));
  await festaVorur(ut, async () => rodin.map((r) => [Number(r.id), Array.isArray(r.linur) ? r.linur : []]), (r) => Number(r.id));
  return Object.assign(ut, { felag: 'slokkvitaeki' });
}

async function stolpi(ar) {
  const q = 'dags=gte.' + ar + '-01-01&dags=lte.' + ar + '-12-31&order=dags.asc,reikn_nr.asc,upphaed.asc';
  const [rodin, tg] = await Promise.all([
    allt('stolpi_reikningar', 'select=reikn_nr,tegund,dags,nafn,kt,upphaed,stada,greitt_dags&' + q),
    allt('v_stolpi_tegund', 'select=reikn_nr,dags,upphaed,tegund_solu&' + q).catch(() => []),
  ]);
  const k = (r) => r.reikn_nr + '|' + r.dags + '|' + Number(r.upphaed);
  const tgKort = new Map(tg.map((r) => [k(r), r.tegund_solu]));
  const ut = H.stolpiAr(rodin.map((r) => Object.assign({}, r, { tegund_solu: tgKort.get(k(r)) || '' })));
  // Línurnar bera R-númer; öll Stólpanúmer eru sex stafa svo textabilið er líka talnabil.
  const nr = rodin.map((r) => String(r.reikn_nr)).filter((n) => /^\d{6}$/.test(n)).sort();
  await festaVorur(ut, async () => (nr.length ? await allt('reikningslinur', 'select=reikningur_nr,lysing,magn&reikningur_nr=gte.R-' + nr[0] + '&reikningur_nr=lte.R-' + nr[nr.length - 1] + '&order=reikningur_nr.asc,linu_nr.asc,id.asc') : [])
    .map((l) => [String(l.reikningur_nr).replace(/^R-/, ''), [l]]), (r) => String(r.reikn_nr));
  return Object.assign(ut, { felag: 'slokkvitaeki' });
}

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });
  const q = event.queryStringParameters || {};
  const nu = new Date().getFullYear();
  if (q.tafla === 'utgefnir') {
    const ar = q.ar === 'oll' ? 'oll' : Number(q.ar || nu);
    if (!['brunaholf', 'slokkvitaeki'].includes(q.felag) ||
      (ar !== 'oll' && (!Number.isInteger(ar) || ar < 2021 || ar > nu))) return B.json(400, {error:'Athugaðu félag og ár.'});
    try {
      const data = await require('./_bok-utgefnir').read(allt, q.felag, ar, URL_());
      return B.json(200, { ar, felag:q.felag, ...data });
    } catch (_) { return B.json(502, {error:'Ekki náðust allir útgefnir reikningar. Reyndu aftur.'}); }
  }
  const ar = Number(q.ar || nu);
  if (!Number.isInteger(ar) || ar < 2025 || ar > nu) return B.json(400, { error: 'Ár verður að vera 2025–' + nu });
  const fra = ar + '-01-01', til = ar + '-12-31';
  try {
    if (q.tafla === 'solur') return B.json(200, Object.assign({ tafla: 'solur', ar }, await solur(ar)));
    if (q.tafla === 'stolpi') return B.json(200, Object.assign({ tafla: 'stolpi', ar }, await stolpi(ar)));
    if (q.tafla === 'teya') {
      const r = await allt('bok_posafaerslur', 'select=faersludagur,timi,tegund,greidslumati,nafn_posa,upphaed,matched_ref,stada,teya_stada,nota,starfs_nota&faersludagur=gte.' + fra + '&faersludagur=lte.' + til + '&order=faersludagur.asc,timi.asc,id.asc');
      return B.json(200, { tafla: 'teya', ar, felag: 'slokkvitaeki', radir: H.teyaAr(r) });
    }
    if (q.tafla === 'banki') {
      if (q.felag !== 'slokkvitaeki' && q.felag !== 'brunaholf') return B.json(400, { error: 'Veldu félag' });
      const r = await allt('bok_bankafaerslur', 'select=bokunardagur,reikningur,motadili,motadili_kt,skyring,skyring_greidslu,tilvisun,tilvisunarnr,upphaed,stada&felag=eq.' + q.felag + '&bokunardagur=gte.' + fra + '&bokunardagur=lte.' + til + '&order=bokunardagur.asc,id.asc');
      return B.json(200, { tafla: 'banki', ar, felag: q.felag, radir: H.bankiAr(r) });
    }
    if (q.tafla === 'reikningar') {
      if (q.felag === 'slokkvitaeki') {
        const r = await allt('payday_invoices_slokk', 'select=payday_id,number,created_date,due_date,customer_name,kt,amount_ex,amount_total,status,paid_date,reference&created_date=gte.' + fra + '&created_date=lte.' + til + '&order=id.asc');
        const ut = H.paydaySlokkAr(ar, r);
        const skjol = await slokkSkjol([], ut.radir.map((x) => x.reference), ut.radir.map((x) => x.payday_id));
        H.festaSlokkSkjol(ut.radir, skjol, URL_(), (x) => ({ reference: x.reference, payday_id: x.payday_id }));
        return B.json(200, Object.assign({ tafla: 'reikningar', ar, felag: 'slokkvitaeki' }, ut));
      }
      const r = await allt('invoices', 'select=id,tilvisun,customer_name,kt_greidanda,utgafudagur,gjalddagi,hofudstoll,upphaed_total,status,greidsla_date,source,worksite_match&or=(utgafudagur.gte.' + fra + ',and(utgafudagur.is.null,gjalddagi.gte.' + fra + '))&or=(utgafudagur.lte.' + til + ',and(utgafudagur.is.null,gjalddagi.lte.' + (ar + 1) + '-01-31))&order=id.asc');
      const ut = H.reikningarAr(ar, r);
      H.festaBhSkjol(ut.radir, await bhSkjol(ut.radir.map((x) => x.id)));
      await festaVorur(ut, async () => {
        const linur = await allt('payday_linur', 'select=tilvisun,linur,verk,efnislisti&order=tilvisun.asc');
        const verk = new Map(linur.map((l) => [String(l.tilvisun), l.verk]));
        for (const x of ut.radir) x.verkstadur = verk.get(String(x.tilvisun)) || x.verkstadur;
        return linur.map((l) => [String(l.tilvisun), (l.efnislisti && l.efnislisti.length ? l.efnislisti : l.linur) || []]);
      }, (x) => String(x.tilvisun));
      return B.json(200, Object.assign({ tafla: 'reikningar', ar, felag: 'brunaholf' }, ut));
    }
    return B.json(400, { error: 'Óþekkt tafla' });
  } catch (e) {
    return B.json(502, { error: 'Hrátölurnar náðust ekki: ' + String((e && e.message) || e).slice(0, 200) });
  }
};

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-hragogn', stjornandi: true }); }
