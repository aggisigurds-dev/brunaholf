// bok-bhskra.js — /api/bok-bhskra: birgðaskrá Brunahólfs (bh_vorur). Aðeins stjórnandi (03.12.2026).
//   GET                                                   → vörur með innkaupum og síðustu hreyfingum
//   POST { action:'vara', id?, nafn, vorunr?, birgi?, eining?, kostnadarverd?, virkt? }  → stofna / breyta
//   POST { action:'talning', id, magn, dags?, athugasemd? }                              → skrá talningu
// Snertir aldrei vorur (Slökkvitæki) né gömlu töfluna birgdir.
'use strict';
const B = require('./_bok');
const S = require('./_bok-bhskra');

async function allt() {
  const [vorur, hreyfingar] = await Promise.all([
    B.sb('bh_vorur?select=*&order=nafn&limit=2000'),
    B.sb('bh_vorur_hreyfingar?select=id,vara_id,dags,tegund,magn,einingaverd,birgdir_eftir,tilvisun,athugasemd,skrad_af,afturkallad_at&order=id.desc&limit=5000'),
  ]);
  return S.samantekt(vorur || [], hreyfingar || []);
}

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  try {
    if (event.httpMethod === 'GET') return B.json(200, await allt());
    if (event.httpMethod !== 'POST') return B.json(405, { error: 'Aðferð ekki leyfð' });
    let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (_) { return B.json(400, { error: 'Ógilt JSON' }); }
    if (b.action === 'vara') {
      const y = S.yfirfaraVoru(b);
      if (y.villa) return B.json(400, { error: y.villa });
      if (y.id) {
        const ut = await B.sb('bh_vorur?id=eq.' + y.id, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(Object.assign(y.vara, { updated_at: new Date().toISOString() })) });
        if (!ut || !ut.length) return B.json(404, { error: 'Varan fannst ekki' });
      } else await B.sb('bh_vorur', { method: 'POST', body: JSON.stringify(y.vara) });
      return B.json(200, Object.assign({ ok: true }, await allt()));
    }
    if (b.action === 'talning') {
      const y = S.yfirfaraTalningu(b);
      if (y.villa) return B.json(400, { error: y.villa });
      await B.sb('rpc/bh_vorur_talning', { method: 'POST', body: JSON.stringify({ p_vara: y.id, p_magn: y.magn, p_dags: y.dags, p_ath: y.athugasemd, p_hver: hl.nafn }) });
      return B.json(200, Object.assign({ ok: true }, await allt()));
    }
    if (b.action === 'handvirk') {
      const y = S.yfirfaraHandvirk(b);
      if (y.villa) return B.json(400, { error: y.villa });
      await B.sb('rpc/bh_vorur_handvirk', { method: 'POST', body: JSON.stringify({ p_vara: y.id, p_tegund: y.tegund, p_magn: y.magn, p_dags: y.dags, p_ath: y.athugasemd, p_hver: hl.nafn }) });
      return B.json(200, Object.assign({ ok: true }, await allt()));
    }
    return B.json(400, { error: 'action óþekkt' });
  } catch (e) {
    return B.json(500, { error: String(e.message || e).slice(0, 300) });
  }
};

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-bhskra', stjornandi: true }); }
