// bok-banki.js — bankayfirlit bókhaldsins: innlestur, hak við hverja færslu og tenging við fylgiskjöl (03.12.2026).
//
//   GET  /api/bok-banki?ar=2026            → { reikningar, faerslur:[… tegund, stada_skjals, por], skjol:{id→stutt} }
//   GET  /api/bok-banki?ar=2026&snid=xlsx  → færslur sem vantar skjal eða skýringu (og tillögur), eitt blað á félag
//   POST { action:'flytja_inn', felag, skra_b64, profa? }          hreyfingayfirlit Landsbankans (.xlsx); tvítekning ómöguleg
//   POST { action:'tengja'|'hafna', tx, kostnadur_id }              staðfesta eða hafna pörun
//   POST { action:'merkja', tx, merking:'tharf_ekki'|'vantar'|null, nota? }
//
// Pörunin er reiknuð við hverja sókn úr gögnunum (ný skjöl parast sjálf); aðeins ákvarðanir notanda eru vistaðar.
// Engu er eytt og ekkert fer í bankann. Aðeins stjórnandi (sjá _bok.krefjastStjornanda).
'use strict';
const B = require('./_bok');
const K = require('./_bok-banki');

const FELOG = [['slokkvitaeki', 'Slökkvitæki'], ['brunaholf', 'Brunahólf']];
async function allt(path) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const h = await B.sb(path + '&limit=1000&offset=' + fra);
    ut.push(...(h || []));
    if (!h || h.length < 1000) return ut;
  }
}
const STUTT = 'id,felag,tegund,stada,tvitak_af,seljandi,seljandi_kt,reikningsnr,dags,upphaed,gjaldmidill,samantekt';

async function safna(ar) {
  const [reikningar, faerslur, skjol, handvirkt] = await Promise.all([
    B.sb('bank_reikningar?select=id,felag,banki,numer,heiti&order=felag,numer'),
    allt('bok_bankafaerslur?select=*&bokunardagur=gte.' + ar + '-01-01&bokunardagur=lt.' + (ar + 1) + '-01-01&order=bokunardagur,id'),
    // Skjöl frá hausti árið áður fylgja með: janúargreiðslur eru oft á desemberreikningum.
    allt('kostnadur?select=' + STUTT + '&or=(dags.gte.' + (ar - 1) + '-09-01,dags.is.null)&order=id'),
    allt('bok_paranir?select=bank_tx_id,kostnadur_id,stada&bank_tx_id=not.is.null&order=id'),
  ]);
  const por = K.para(faerslur, skjol || [], handvirkt);
  const notad = {};
  faerslur.forEach((f) => {
    const p = por.get(f.id) || null;
    f.tegund = K.tegundFaerslu(f); f.por = p; f.stada_skjals = K.stadaFaerslu(f, p); delete f.lykill;
    if (p) p.skjol.forEach((id) => { notad[id] = f.id; });
  });
  const skj = {};
  (skjol || []).forEach((k) => { if (k.tegund && ['reikningur', 'kvittun', 'tollskjal', 'kreditreikningur'].includes(k.tegund) && k.stada !== 'hunsad' && !k.tvitak_af) skj[k.id] = Object.assign({}, k, { tx: notad[k.id] || null, tvitak_af: undefined, stada: undefined }); });
  return { ar, reikningar: reikningar || [], faerslur, skjol: skj, tegundir: K.TEGUND_HEITI };
}

function excel(g) {
  const XLSX = require('xlsx');
  const wb = XLSX.utils.book_new();
  for (const [felag, heiti] of FELOG) {
    const r = g.faerslur.filter((f) => f.felag === felag && (f.stada_skjals === 'vantar' || f.stada_skjals === 'tillaga' || f.stada_skjals === 'skyring'));
    const haus = ['Dags.', 'Reikningur', 'Mótaðili', 'Kennitala', 'Skýring', 'Skýring greiðslu', 'Upphæð', 'Staða skjals', 'Tillaga', 'Athugasemd', 'Tegund'];
    const ws = XLSX.utils.aoa_to_sheet([haus].concat(r.map((f) => [new Date(f.bokunardagur + 'T00:00:00Z'), f.reikningur, f.motadili || '', f.motadili_kt || '', f.skyring || '', f.skyring_greidslu || '', f.upphaed,
      f.stada_skjals === 'vantar' ? 'Vantar skjal' : f.stada_skjals === 'skyring' ? 'Þarf skýringu eða yfirlit' : 'Tillaga, óstaðfest', f.por ? f.por.skjol.map((id) => { const k = g.skjol[id] || {}; return (k.seljandi || '') + ' ' + (k.reikningsnr || '') + ' ' + (k.dags || ''); }).join('; ') : '', f.nota || '', K.TEGUND_HEITI[f.tegund] || ''])));
    ws['!cols'] = [11, 15, 34, 12, 24, 20, 13, 24, 40, 30, 44].map((w) => ({ wch: w }));
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(r.length, 1), c: haus.length - 1 } }) };
    XLSX.utils.book_append_sheet(wb, ws, heiti);
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

async function flytjaInn(b, nafn) {
  if (!FELOG.some((x) => x[0] === b.felag)) return B.json(400, { error: 'Veldu félag' });
  const buf = Buffer.from(String(b.skra_b64 || ''), 'base64');
  if (buf.length < 500 || buf.length > 4e6) return B.json(400, { error: 'Skrána vantar eða hún er of stór' });
  const XLSX = require('xlsx');
  let radir;
  try { const wb = XLSX.read(buf, { type: 'buffer' }); radir = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null }); }
  catch (e) { return B.json(400, { error: 'Gat ekki lesið skrána sem Excel-skjal' }); }
  const y = K.lesaYfirlit(radir);
  if (y.villa) return B.json(400, { error: y.villa });
  const [til] = (await B.sb('bank_reikningar?select=felag&numer=eq.' + y.reikningur)) || [];
  if (til && til.felag !== b.felag) return B.json(400, { error: 'Reikningur ' + y.reikningur + ' er þegar skráður á hitt félagið. Ekkert var lesið inn.' });
  const inn = y.faerslur.filter((f) => f.upphaed > 0).reduce((s, f) => s + f.upphaed, 0), ut = y.faerslur.filter((f) => f.upphaed < 0).reduce((s, f) => s + f.upphaed, 0);
  const svar = { reikningur: y.reikningur, felag: b.felag, fjoldi: y.faerslur.length, fra: y.faerslur[0].bokunardagur, til: y.faerslur[y.faerslur.length - 1].bokunardagur,
    inn, ut, lokastada: y.faerslur[y.faerslur.length - 1].stada, kedjubrot: y.kedjubrot };
  if (b.profa) return B.json(200, Object.assign({ ok: true, profa: true }, svar));
  if (!til) await B.sb('bank_reikningar', { method: 'POST', body: JSON.stringify({ felag: b.felag, banki: 'Landsbankinn', numer: y.reikningur }) });
  let nyjar = 0;
  for (let i = 0; i < y.faerslur.length; i += 400) {
    const h = y.faerslur.slice(i, i + 400).map((f) => Object.assign({ felag: b.felag, flutt_af: nafn }, f));
    const r = await B.sb('bok_bankafaerslur?on_conflict=lykill&select=id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify(h) });
    nyjar += (r || []).length;
  }
  return B.json(200, Object.assign({ ok: true, nyjar, til_adur: y.faerslur.length - nyjar }, svar));
}

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  try {
    const p = event.queryStringParameters || {};
    if (event.httpMethod === 'POST') {
      let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (_) { return B.json(400, { error: 'Ógilt JSON' }); }
      if (b.action === 'flytja_inn') return await flytjaInn(b, hl.nafn);
      const tx = parseInt(b.tx, 10);
      if (!tx) return B.json(400, { error: 'tx vantar' });
      const [f] = (await B.sb('bok_bankafaerslur?select=id,felag,upphaed&id=eq.' + tx)) || [];
      if (!f) return B.json(404, { error: 'Færsla fannst ekki' });
      if (b.action === 'merkja') {
        const m = b.merking === 'tharf_ekki' || b.merking === 'vantar' ? b.merking : null;
        const br = { handvirk_merking: m, merkt_af: hl.nafn };
        if (Object.prototype.hasOwnProperty.call(b, 'nota')) br.nota = b.nota ? String(b.nota).slice(0, 400) : null;
        await B.sb('bok_bankafaerslur?id=eq.' + tx, { method: 'PATCH', body: JSON.stringify(br) });
        return B.json(200, { ok: true });
      }
      if (b.action !== 'tengja' && b.action !== 'hafna') return B.json(400, { error: 'action óþekkt' });
      const kid = parseInt(b.kostnadur_id, 10);
      const [k] = kid ? (await B.sb('kostnadur?select=id,upphaed&id=eq.' + kid)) || [] : [];
      if (!k) return B.json(404, { error: 'Skjal fannst ekki' });
      const stada = b.action === 'tengja' ? 'stadfest' : 'hafnad';
      const [er] = (await B.sb('bok_paranir?select=id&bank_tx_id=eq.' + tx + '&kostnadur_id=eq.' + kid)) || [];
      const rod = { felag: f.felag, bank_tx_id: tx, kostnadur_id: kid, upphaed: k.upphaed, stada, stadfest_af: hl.nafn, updated_at: new Date().toISOString() };
      await B.sb('bok_paranir' + (er ? '?id=eq.' + er.id : ''), { method: er ? 'PATCH' : 'POST', body: JSON.stringify(rod) });
      return B.json(200, { ok: true });
    }
    if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });
    const ar = Math.min(Math.max(parseInt(p.ar || String(new Date().getUTCFullYear()), 10) || 2026, 2020), 2100);
    const g = await safna(ar);
    if (p.snid === 'xlsx') {
      return { statusCode: 200, isBase64Encoded: true, body: excel(g).toString('base64'), headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'cache-control': 'no-store',
        'content-disposition': 'attachment; filename="Vantar_fylgiskjol_' + ar + '_' + new Date().toISOString().slice(0, 10) + '.xlsx"' } };
    }
    return B.json(200, g);
  } catch (e) {
    return B.json(500, { error: String(e.message || e).slice(0, 300) });
  }
};

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-banki', stjornandi: true }); }
