// bok-deiling.js — deilingartenglar fyrir bókara (07.12.2026, Agnar: „link sem ég get sent á bókarann … hún getur
// downloadað skjölunum úr því ef henni vantar“). Stjórnandahliðin: búa til, skoða og afturkalla tengla.
//
//   GET  /api/bok-deiling                              → { tenglar:[{id,heiti,felag,fra,til,stada,rennur_ut,skodanir,sott_skjol,skodad_at,slod}] }
//   POST /api/bok-deiling { action:'buatil', felag, fra, til, heiti?, dagar? }   → { ok, tengill:{…, slod} }
//   POST /api/bok-deiling { action:'afturkalla', id }  → { ok }
//
// Tengillinn sjálfur (lesaðgangur bókarans) er bok-bokari.js. Hér er ekkert sent úr húsi: Agnar afritar slóðina og
// sendir hana sjálfur. Aðeins stjórnandi (sjá _bok.krefjastStjornanda).
'use strict';
const B = require('./_bok');
const D = require('./_bok-deiling');

const VEFUR = process.env.BOKARI_VEFUR || 'https://brunaholf.netlify.app';
const slodUr = (r) => VEFUR + '/bokari.html?t=' + r.token;
const utKort = (r, nu) => ({ id: r.id, heiti: r.heiti, felag: r.felag, fra: r.fra, til: r.til, stada: D.stada(r, nu), rennur_ut: r.rennur_ut, skodanir: r.skodanir, sott_skjol: r.sott_skjol, skodad_at: r.skodad_at, buid_til_af: r.buid_til_af, slod: slodUr(r) });

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  try {
    const nu = Date.now();
    if (event.httpMethod === 'POST') {
      let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (_) { return B.json(400, { error: 'Ógilt JSON' }); }
      if (b.action === 'buatil') {
        const y = D.yfirfaraNyjan(b, nu);
        if (y.villa) return B.json(400, { error: y.villa });
        const [r] = await B.sb('bok_deiling', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(Object.assign({}, y.rad, { buid_til_af: hl.nafn })) });
        return B.json(200, { ok: true, tengill: utKort(r, nu) });
      }
      if (b.action === 'afturkalla') {
        const id = parseInt(b.id, 10);
        if (!Number.isInteger(id) || id < 1) return B.json(400, { error: 'id vantar' });
        const ut = await B.sb('bok_deiling?id=eq.' + id + '&afturkallad_at=is.null', { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ afturkallad_at: new Date().toISOString() }) });
        if (!ut || !ut.length) return B.json(404, { error: 'Tengill fannst ekki eða var þegar afturkallaður' });
        return B.json(200, { ok: true });
      }
      return B.json(400, { error: 'action óþekkt' });
    }
    if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });
    const rodir = (await B.sb('bok_deiling?select=*&order=id.desc&limit=60')) || [];
    return B.json(200, { tenglar: rodir.map((r) => utKort(r, nu)) });
  } catch (e) {
    return B.json(500, { error: String(e.message || e).slice(0, 300) });
  }
};

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-deiling', stjornandi: true }); }
