// bok-banki.js — bankayfirlit bókhaldsins: innlestur, hak við hverja færslu og tenging við fylgiskjöl (03.12.2026).
//
//   GET  /api/bok-banki?ar=2026            → { reikningar, faerslur:[… tegund, stada_skjals, por], skjol:{id→stutt} }
//   GET  /api/bok-banki?ar=2026&snid=xlsx  → færslur sem vantar skjal eða skýringu (og tillögur), eitt blað á félag
//   POST { action:'flytja_inn', felag, skra_b64, profa? }          hreyfinga- eða kortayfirlit Landsbankans (.xlsx); tvítekning ómöguleg
//   POST { action:'skjal_slod', tx, ext } → undirrituð upphleðsluslóð; { action:'skjal_skra', tx, path, nafn }  nýtt skjal beint á færslu
//   POST { action:'tengja'|'hafna', tx, kostnadur_id }              staðfesta eða hafna pörun
//   POST { action:'merkja', tx, merking:'tharf_ekki'|'vantar'|null, nota? }
//
// Pörunin er reiknuð við hverja sókn úr gögnunum (ný skjöl parast sjálf); aðeins ákvarðanir notanda eru vistaðar.
// Engu er eytt og ekkert fer í bankann. Aðeins stjórnandi (sjá _bok.krefjastStjornanda).
'use strict';
const B = require('./_bok');
const K = require('./_bok-banki');
const S = require('./_bok-skjal');

const FELOG = [['slokkvitaeki', 'Slökkvitæki'], ['brunaholf', 'Brunahólf']];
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

async function setjaInn(felag, nafn, faerslur) {
  let nyjar = 0;
  const isb = faerslur.filter((f) => String(f.lykill).startsWith('isb|'));
  if (isb.length) {
    const dagar = isb.map((f) => f.bokunardagur).sort();
    const til = [];
    for (let o = 0; ; o += 1000) {
      const r = (await B.sb('bok_bankafaerslur?select=lykill&felag=eq.' + felag + '&lykill=like.isb*&bokunardagur=gte.' + dagar[0] + '&bokunardagur=lte.' + dagar[dagar.length - 1] + '&order=id&limit=1000&offset=' + o)) || [];
      til.push(...r.map((x) => x.lykill));
      if (r.length < 1000) break;
    }
    faerslur = K.samlykla(faerslur, til);
  }
  for (let i = 0; i < faerslur.length; i += 400) {
    const h = faerslur.slice(i, i + 400).map((f) => Object.assign({ felag, flutt_af: nafn }, f));
    const r = await B.sb('bok_bankafaerslur?on_conflict=lykill&select=id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify(h) });
    nyjar += (r || []).length;
  }
  return nyjar;
}

async function flytjaInnKort(b, nafn, y) {
  if (y.villa) return B.json(400, { error: y.villa });
  const til = (await B.sb('bank_reikningar?select=felag,numer&tegund=eq.kort')) || [];
  const rangt = y.kort.find((k) => til.some((t) => t.numer === k.numer && t.felag !== b.felag));
  if (rangt) return B.json(400, { error: rangt.numer + ' er þegar skráð á hitt félagið. Ekkert var lesið inn.' });
  const svar = { felag: b.felag, kort: y.kort, fjoldi: y.faerslur.length };
  if (b.profa) return B.json(200, Object.assign({ ok: true, profa: true }, svar));
  for (const k of y.kort) if (!til.some((t) => t.numer === k.numer)) await B.sb('bank_reikningar', { method: 'POST', body: JSON.stringify({ felag: b.felag, banki: y.banki || 'Landsbankinn', numer: k.numer, heiti: k.heiti, tegund: 'kort' }) });
  const nyjar = await setjaInn(b.felag, nafn, y.faerslur);
  return B.json(200, Object.assign({ ok: true, nyjar, til_adur: y.faerslur.length - nyjar }, svar));
}

async function flytjaInn(b, nafn) {
  if (!FELOG.some((x) => x[0] === b.felag)) return B.json(400, { error: 'Veldu félag' });
  const buf = Buffer.from(String(b.skra_b64 || ''), 'base64');
  if (buf.length < 500 || buf.length > 4e6) return B.json(400, { error: 'Skrána vantar eða hún er of stór' });
  const XLSX = require('xlsx');
  let radir;
  try { const wb = XLSX.read(buf, { type: 'buffer' }); radir = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null }); }
  catch (e) { return B.json(400, { error: 'Gat ekki lesið skrána sem Excel-skjal' }); }
  if (K.erIslandsbankiKort(radir)) return await flytjaInnKort(b, nafn, K.lesaKortayfirlitISB(radir));
  if (K.erKortayfirlit(radir)) return await flytjaInnKort(b, nafn, K.lesaKortayfirlit(radir));
  const y = K.erIslandsbankiReikn(radir) ? K.lesaYfirlitISB(radir) : K.lesaYfirlit(radir);
  if (y.villa) return B.json(400, { error: y.villa });
  const [til] = (await B.sb('bank_reikningar?select=felag&numer=eq.' + y.reikningur)) || [];
  if (til && til.felag !== b.felag) return B.json(400, { error: 'Reikningur ' + y.reikningur + ' er þegar skráður á hitt félagið. Ekkert var lesið inn.' });
  const inn = y.faerslur.filter((f) => f.upphaed > 0).reduce((s, f) => s + f.upphaed, 0), ut = y.faerslur.filter((f) => f.upphaed < 0).reduce((s, f) => s + f.upphaed, 0);
  const svar = { reikningur: y.reikningur, felag: b.felag, fjoldi: y.faerslur.length, fra: y.faerslur[0].bokunardagur, til: y.faerslur[y.faerslur.length - 1].bokunardagur,
    inn, ut, lokastada: y.faerslur[y.faerslur.length - 1].stada, kedjubrot: y.kedjubrot };
  if (b.profa) return B.json(200, Object.assign({ ok: true, profa: true }, svar));
  if (!til) await B.sb('bank_reikningar', { method: 'POST', body: JSON.stringify({ felag: b.felag, banki: y.banki || 'Landsbankinn', numer: y.reikningur }) });
  const nyjar = await setjaInn(b.felag, nafn, y.faerslur);
  return B.json(200, Object.assign({ ok: true, nyjar, til_adur: y.faerslur.length - nyjar }, svar));
}

exports.flytjaInn = flytjaInn;   // notað af bok-innholf (aðgangsstýringin er þar)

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
      const [f] = (await B.sb('bok_bankafaerslur?select=id,felag,upphaed,bokunardagur,motadili,motadili_kt,mynt,erlend_upphaed&id=eq.' + tx)) || [];
      if (!f) return B.json(404, { error: 'Færsla fannst ekki' });
      if (b.action === 'skjal_slod') return await S.slod(B, f, b);
      if (b.action === 'skjal_skra') return await S.skra(B, f, b, hl.nafn, event);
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
    const g = await K.safna(B.sb, ar);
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
