// _bok-hragogn.js — hrátölur Bókhaldsins (19.12.2026, Agnar: „koma upp töflum með hrátölum, eins og bankafærslurnar, teya
// færslurnar, tekju reikningskráningar … svo þetta verði áreiðanlegt“). Hrein föll, engin sókn: bok-hragogn.js sækir.
//
// ENGIN NÝ TEKJUREGLA. flokkaSolu() er nákvæmlega reglan í _rekstur.js slokkvitaeki() (og _tekjur.cjs í slokkvitaeki):
//   telst = status 'final' OG ekki röð sem vísar (credit_of) á ógilda sölu · dagsetning = created_at frumsölu · upphaed_an_vsk.
// Prófið test/bok-hragogn.test.js ber summu hverrar mánaðar saman við R.arid() upp á krónu.
'use strict';

const VSK = 1.24;
const dagur = (v) => (v ? String(v).slice(0, 10) : null);
const tala = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const APP_FRA = '2026-05-04';
// raðir bera aurana óbreytta (2 aukastafir) svo summa hrátöflunnar = Rekstrarskýrslan upp á krónu; skjárinn rúnnar
const r2 = (x) => Math.round(tala(x) * 100) / 100;   // fyrsta lokaða sala í appinu (yfirtaka) — sama og rekstrarskyrsla.js

// Ein röð úr `solur` → telst hún í tekjum, á hvaða dag, og af hverju ekki. frum: Map id → frumsala.
function flokkaSolu(s, frum, voidIds) {
  const st = String(s.status || '');
  const kredit = s.is_credit === true || s.credit_of != null;
  const fs = s.credit_of != null ? frum.get(Number(s.credit_of)) : null;
  const dagTekna = dagur((fs || s).created_at);
  if (st === 'drog') return { telst: false, astaeda: 'Drög — ekki gefin út', dagTekna, kredit };
  if (st === 'void') return { telst: false, astaeda: kredit ? 'Bakfærð kreditnóta' : 'Bakfærð sala', dagTekna, kredit };
  if (st !== 'final') return { telst: false, astaeda: 'Staða „' + st + '“', dagTekna, kredit };
  if (s.credit_of != null && voidIds.has(Number(s.credit_of))) return { telst: false, astaeda: 'Kreditnóta á bakfærða sölu — salan er þegar úti', dagTekna, kredit };
  return { telst: true, astaeda: '', dagTekna, kredit };
}

// Allar sölur ársins í töfluformi + mánaðarsummur + brú frá Hreyfingarlistanum (m. VSK) yfir í tekjuregluna (án VSK).
function solurAr(ar, solur, voidIdsInn, frumsolur) {
  const voidIds = new Set((voidIdsInn || []).map(Number));
  const frum = new Map();
  for (const f of frumsolur || []) frum.set(Number(f.id), f);
  for (const f of solur || []) frum.set(Number(f.id), f);
  const ars = String(ar);
  const manudir = Array(12).fill(0);
  const radir = [];
  const bru = { solur_mvsk: 0, kredit_mvsk: 0, solur_an: 0, kredit_an: 0, ogild_kredit_an: 0, kredit_a_ogilda_an: 0, annad_ar_an: 0, n_solur: 0, n_kredit: 0 };
  for (const s of solur || []) {
    const k = flokkaSolu(s, frum, voidIds);
    const stofnud = dagur(s.created_at);
    const an = tala(s.upphaed_an_vsk), mvsk = tala(s.samtals);
    // Brúin miðast við það sem Hreyfingarlistinn telur: raðir STOFNAÐAR á árinu (hann þekkir ekki dagsetningu frumsölu).
    if (stofnud && stofnud.slice(0, 4) === ars) {
      const st = String(s.status || '');
      if (st === 'final' && s.is_credit !== true) { bru.solur_mvsk += mvsk; bru.solur_an += an; bru.n_solur++; }
      if (s.is_credit === true && (st === 'final' || st === 'void')) { bru.kredit_mvsk += mvsk; bru.kredit_an += an; bru.n_kredit++;
        if (st === 'void') bru.ogild_kredit_an += an;
        else if (s.credit_of != null && voidIds.has(Number(s.credit_of))) bru.kredit_a_ogilda_an += an;
        else if (k.dagTekna && k.dagTekna.slice(0, 4) !== ars) bru.annad_ar_an += an;
      }
    }
    const fs = s.credit_of != null ? frum.get(Number(s.credit_of)) : null;
    const iAri = (k.dagTekna && k.dagTekna.slice(0, 4) === ars) || (stofnud && stofnud.slice(0, 4) === ars);
    if (!iAri) continue;
    const telstIAri = k.telst && k.dagTekna && k.dagTekna.slice(0, 4) === ars;
    if (telstIAri) manudir[+k.dagTekna.slice(5, 7) - 1] += an;
    radir.push({ id: s.id, num: s.num || '', dags: stofnud, dags_tekna: k.dagTekna, vidskiptavinur: s.customer_nafn || '', kt: s.customer_kt || '',
      tegund: (fs && fs.vidskiptategund != null ? fs.vidskiptategund : s.vidskiptategund) || '',   // kreditnóta fylgir tegund frumsölu, eins og í Rekstrarskýrslunni
      greitt_med: s.greitt_med || '', stada: s.status || '', kredit: k.kredit, kredit_af: fs ? (fs.num || String(fs.id)) : (s.credit_of != null ? String(s.credit_of) : ''),
      an_vsk: r2(an), vsk: r2(s.vsk_upphaed), samtals: r2(mvsk), greitt: dagur(s.paid_at) || '', krafa_send: dagur(s.krafa_sent_at) || '',
      falin: s.hidden === true, telst: !!telstIAri, astaeda: telstIAri ? '' : (k.telst ? 'Telst í ' + (k.dagTekna || '').slice(0, 4) + ' (mánuði frumsölu)' : k.astaeda),
      pdf_url: null, fylgiskjol: [] });
  }
  radir.sort((a, b) => String(b.dags).localeCompare(String(a.dags)) || (b.id - a.id));
  const tekjur = Math.round(manudir.reduce((a, b) => a + b, 0));
  const nettoAn = bru.solur_an + bru.kredit_an;
  const brua = {
    solur_mvsk: Math.round(bru.solur_mvsk), n_solur: bru.n_solur, kredit_mvsk: Math.round(bru.kredit_mvsk), n_kredit: bru.n_kredit,
    netto_mvsk: Math.round(bru.solur_mvsk + bru.kredit_mvsk), vsk: Math.round((bru.solur_mvsk + bru.kredit_mvsk) - nettoAn), netto_an: Math.round(nettoAn),
    ogild_kredit_an: -Math.round(bru.ogild_kredit_an), kredit_a_ogilda_an: -Math.round(bru.kredit_a_ogilda_an), annad_ar_an: -Math.round(bru.annad_ar_an),
    tekjur,
  };
  // það sem brúin skýrir ekki (á að vera 0 — sýnt sem „annað“ svo enginn munur hverfi þegjandi)
  brua.oskyrt = brua.tekjur - (brua.netto_an + brua.ogild_kredit_an + brua.kredit_a_ogilda_an + brua.annad_ar_an);
  // krónurúnun hvers liðar (±2 kr.) fer í vsk-línuna, svo brúin leggist upp; stærri munur stendur sem „Óskýrt“
  if (brua.oskyrt && Math.abs(brua.oskyrt) <= 2) { brua.netto_an += brua.oskyrt; brua.vsk -= brua.oskyrt; brua.oskyrt = 0; }
  return { radir, manudir: manudir.map((x) => Math.round(x)), tekjur, bru: brua };
}

function stolpiAr(radirInn) {
  const manudir = Array(12).fill(0);
  const radir = (radirInn || []).map((r) => {
    const an = tala(r.upphaed) / VSK;
    const d = dagur(r.dags);
    if (d) manudir[+d.slice(5, 7) - 1] += an;
    return { reikn_nr: r.reikn_nr || '', tegund: r.tegund || '', dags: d, eftir_skipti: !!(d && d >= APP_FRA), nafn: r.nafn || '', kt: r.kt || '', tegund_solu: r.tegund_solu || '',
      samtals: r2(r.upphaed), an_vsk_aaetlad: r2(an), stada: r.stada || '', greitt: dagur(r.greitt_dags) || '', telst: true, astaeda: '' };
  }).sort((a, b) => String(b.dags).localeCompare(String(a.dags)) || String(b.reikn_nr).localeCompare(String(a.reikn_nr)));
  return { radir, manudir: manudir.map((x) => Math.round(x)), tekjur: Math.round(manudir.reduce((a, b) => a + b, 0)) };
}

function teyaAr(radirInn) {
  return (radirInn || []).map((r) => {
    const endurgr = String(r.tegund || '').toUpperCase() === 'REFUND';
    const u = Math.abs(tala(r.upphaed)) * (endurgr ? -1 : 1);
    return { dags: dagur(r.faersludagur), timi: r.timi ? String(r.timi).slice(0, 5) : '', tegund: endurgr ? 'Endurgreiðsla' : 'Greiðsla', greidslumati: r.greidslumati || '',
      posi: r.nafn_posa || '', upphaed: r2(u), parad_vid: r.matched_ref || '', stada: { parad: 'Parað við sölu', tillaga: 'Tillaga', nytt: 'Óparað' }[r.stada] || (r.stada || ''),
      fyrir_yfirtoku: !!(r.faersludagur && dagur(r.faersludagur) < APP_FRA), teya_stada: r.teya_stada || '', nota: r.starfs_nota || r.nota || '' };
  }).sort((a, b) => String(b.dags + b.timi).localeCompare(String(a.dags + a.timi)));
}

function bankiAr(radirInn) {
  return (radirInn || []).map((r) => ({ dags: dagur(r.bokunardagur), reikningur: r.reikningur || '', motadili: r.motadili || '', kt: r.motadili_kt || '',
    skyring: [r.skyring, r.skyring_greidslu].filter(Boolean).join(' · '), tilvisun: r.tilvisun || r.tilvisunarnr || '', upphaed: r2(r.upphaed), stada: r2(r.stada) }))
    .sort((a, b) => String(b.dags).localeCompare(String(a.dags)));
}

// Brunahólf: sama regla og bok-yfirlit.js (VSK-árið): source=payday með útgáfudag á árinu. Afrit krafna úr Landsbankanum
// (source landsbankinn_krafnir) eru SÖMU reikningarnir og teljast aldrei aftur.
function reikningarAr(ar, radirInn) {
  const ars = String(ar), manudir = Array(12).fill(0);
  const radir = (radirInn || []).map((r) => {
    const d = dagur(r.utgafudagur) || '';
    const telst = r.source === 'payday' && d.slice(0, 4) === ars;
    if (telst) manudir[+d.slice(5, 7) - 1] += tala(r.hofudstoll);
    return { id: r.id, dags: d, gjalddagi: dagur(r.gjalddagi) || '', tilvisun: r.tilvisun || '', vidskiptavinur: r.customer_name || '', kt: r.kt_greidanda || '',
      an_vsk: r2(r.hofudstoll), samtals: r2(r.upphaed_total), stada: r.status || '', greitt: dagur(r.greidsla_date) || '', uppruni: r.source || '', verkstadur: r.worksite_match || '', telst,
      astaeda: telst ? '' : r.source !== 'payday' ? 'Afrit kröfu úr Landsbankanum — sami reikningur er í Payday' : !d ? 'Enginn útgáfudagur (drög)' : 'Annað ár',
      pdf_url: null, fylgiskjol: [] };
  }).sort((a, b) => String(b.dags).localeCompare(String(a.dags)));
  return { radir, manudir: manudir.map((x) => Math.round(x)), tekjur: Math.round(manudir.reduce((a, b) => a + b, 0)) };
}

// Slökkvitæki: Payday-spegillinn payday_invoices_slokk, SAMA svarlögun og reikningarAr svo Hrágagna-taflan sé óbreytt.
// Tilvísun er Payday-númerið; reference (R-númer sölunnar) fylgir svo leit finni bæði. Speglinum er ekki treyst einum
// sem tekjuheimild — tekjur Slökkvitækis koma úr solur/Stólpa — en „telst“ hér merkir aðeins að útgáfudagur sé á árinu.
function paydaySlokkAr(ar, radirInn) {
  const ars = String(ar), manudir = Array(12).fill(0);
  const radir = (radirInn || []).map((r) => {
    const d = dagur(r.created_date) || '';
    const telst = !!(d && d.slice(0, 4) === ars);
    if (telst) manudir[+d.slice(5, 7) - 1] += tala(r.amount_ex);
    const nr = r.number || '', ref = r.reference || '';
    return { dags: d, gjalddagi: dagur(r.due_date) || '', tilvisun: nr && ref && nr !== ref ? nr + ' · ' + ref : (nr || ref),
      vidskiptavinur: r.customer_name || '', kt: r.kt || '', an_vsk: r2(r.amount_ex), samtals: r2(r.amount_total),
      stada: r.status || '', greitt: dagur(r.paid_date) || '', uppruni: 'payday', telst,
      astaeda: telst ? '' : !d ? 'Enginn útgáfudagur' : 'Annað ár',
      reference: ref, payday_id: r.payday_id || '', pdf_url: null, fylgiskjol: [] };
  }).sort((a, b) => String(b.dags).localeCompare(String(a.dags)));
  return { radir, manudir: manudir.map((x) => Math.round(x)), tekjur: Math.round(manudir.reduce((a, b) => a + b, 0)) };
}

const TEGUND_NAFN = { uttektarskyrsla: 'Úttektarskýrsla', brunakerfi: 'Brunakerfi', slokkvikerfi: 'Slökkvikerfi', stigleidsla: 'Stigleiðsla', samningur: 'Samningur', reikningur: 'Reikningur' };
function skjalNafn(d) { return (d && (d.file_name || d.skraarnafn)) || TEGUND_NAFN[d && d.doc_type] || (d && d.doc_type) || 'Fylgiskjal'; }
function opinberSlod(d, supabaseUrl) {
  if (!d) return null;
  if (d.storage_path) return String(supabaseUrl || '').replace(/\/$/, '') + '/storage/v1/object/public/' + String(d.storage_path).split('/').map(encodeURIComponent).join('/');
  if (d.drive_file_id && String(d.drive_file_id).indexOf('sb:') !== 0) return 'https://drive.google.com/file/d/' + encodeURIComponent(d.drive_file_id) + '/view';
  return null;
}

// Brunahólf: afrituð Payday-skjöl í payday_skjol. Reiknings-PDF úr afritinu, annars beint úr Payday ef source=payday.
function festaBhSkjol(radir, skjolInn) {
  const eftir = new Map();
  for (const s of skjolInn || []) {
    if (!s || s.tegund === 'kannad') continue;
    const id = Number(s.invoice_id);
    if (!eftir.has(id)) eftir.set(id, []);
    eftir.get(id).push(s);
  }
  for (const r of radir || []) {
    const skj = eftir.get(Number(r.id)) || [];
    const reik = skj.find((x) => x.tegund === 'reikningur');
    r.pdf_url = reik ? '/api/payday-skjol?skra=' + reik.id
      : (r.uppruni === 'payday' && r.tilvisun ? '/api/payday-invoice-pdf?tilvisun=' + encodeURIComponent(r.tilvisun) : null);
    r.fylgiskjol = skj.filter((x) => x.tegund === 'fylgiskjal').map((x) => ({ nafn: skjalNafn(x), url: '/api/payday-skjol?skra=' + x.id }));
  }
  return radir;
}

// Slökkvitæki: reiknings-PDF úr customer_documents (invoice_number = R-númer), fylgiskjöl úr document_pairs.report_doc_id.
// lykill(r) skilar { id, reference } — reikningar nota payday_id/reference, sölur nota solur.id/num.
function festaSlokkSkjol(radir, gogn, supabaseUrl, lykill) {
  const solur = gogn && gogn.solur || [];
  const docs = (gogn && gogn.docs || []).filter((d) => d && d.is_duplicate !== true);
  const pairs = gogn && gogn.pairs || [];
  const solByDk = new Map(), solByNum = new Map();
  for (const s of solur) {
    if (s.dk_invoice_id) solByDk.set(String(s.dk_invoice_id), s);
    if (s.num) solByNum.set(String(s.num), s);
  }
  const reikByNr = new Map();
  for (const d of docs) if (d.doc_type === 'reikningur' && d.invoice_number && !reikByNr.has(String(d.invoice_number))) reikByNr.set(String(d.invoice_number), d);
  const docById = new Map(docs.map((d) => [Number(d.id), d]));
  const porBySolu = new Map();
  for (const p of pairs) {
    const sid = Number(p.solur_id);
    if (!porBySolu.has(sid)) porBySolu.set(sid, []);
    porBySolu.get(sid).push(p);
  }
  for (const r of radir || []) {
    const k = lykill ? lykill(r) : { id: r.id, reference: r.reference || r.num, payday_id: r.payday_id };
    const sala = (k.payday_id && solByDk.get(String(k.payday_id))) || (k.reference && solByNum.get(String(k.reference))) || (k.id != null ? { id: k.id, num: k.reference } : null);
    const nr = (sala && sala.num) || k.reference || '';
    const reik = nr ? reikByNr.get(String(nr)) : null;
    r.pdf_url = opinberSlod(reik, supabaseUrl) || (nr ? 'https://slokkvitaeki.netlify.app/api/payday-reikningur-pdf?num=' + encodeURIComponent(nr) : null);
    const sid = sala && sala.id != null ? Number(sala.id) : (k.id != null ? Number(k.id) : null);
    const fylgi = [];
    const sed = new Set();
    for (const p of (sid != null ? porBySolu.get(sid) || [] : [])) {
      const d = p.report_doc_id != null ? docById.get(Number(p.report_doc_id)) : null;
      const url = opinberSlod(d, supabaseUrl);
      if (!d || !url || sed.has(Number(d.id))) continue;
      sed.add(Number(d.id));
      fylgi.push({ nafn: skjalNafn(d), url });
    }
    r.fylgiskjol = fylgi;
  }
  return radir;
}

// Hvað var selt, í einum streng: „2 × Duft 2 kg · Veggfesting“. Sama vara á fleiri línum er lögð saman; afsláttartexti línunnar er tekinn af.
// Tekur línur úr solur (desc/qty), reikningslinur (lysing/magn) og payday_linur (lysing/ath/magn). Aðeins til birtingar.
function vorutexti(linur) {
  const m = new Map(), klst = new Set();
  for (const l of Array.isArray(linur) ? linur : []) {
    if (!l) continue;
    const heiti = String(l.desc || l.lysing || l.ath || '').replace(/\s*·\s*[−-]\s*\d+(?:[.,]\d+)?\s*%\s*afsl\.?/gi, '').replace(/\s+/g, ' ').trim();
    if (heiti && l.eining === 'klst') klst.add(heiti);
    if (heiti) m.set(heiti, (m.get(heiti) || 0) + tala(l.qty != null ? l.qty : l.magn));
  }
  return [...m].map(([h, n]) => { const x = Math.round(n * 100) / 100; if (klst.has(h)) return h + ' ' + String(x).replace('.', ',') + ' klst'; return (x && x !== 1 ? String(x).replace('.', ',').replace('-', '−') + ' × ' : '') + h; }).join(' · ').slice(0, 1500);
}

module.exports = { vorutexti, flokkaSolu, solurAr, stolpiAr, teyaAr, bankiAr, reikningarAr, paydaySlokkAr, festaBhSkjol, festaSlokkSkjol, skjalNafn, opinberSlod, APP_FRA, VSK };
