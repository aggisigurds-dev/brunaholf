// bok-skjal-lesa-background.js — les eitt skjal sem var hlaðið upp á færslu (05.12.2026).
// POST ?id=<kostnadur.id>. Aðeins stjórnandi (AI-lestur kostar). Aðeins ólesnar raðir með uppruni 'banki' eða 'innholf'.
// Sami seljandi + reikningsnúmer og eldra skjal: tengingin færist á eldra skjalið og nýja röðin merkist tvítak.
'use strict';
const B = require('./_bok');
const L = require('./_kostnadur-lesa');
const S = require('./_bok-skjal');
const K = require('./_bok-banki');

exports.handler = async (event) => {
  if ((await B.krefjastStjornanda(event)).svar) return;
  const id = parseInt(((event && event.queryStringParameters) || {}).id, 10);
  if (!id) return;
  const [k] = (await B.sb('kostnadur?select=id,felag,storage_path,skra_nafn,mime,uppruni,uppruna_id,ai&id=eq.' + id)) || [];
  if (!k || !['banki', 'innholf'].includes(k.uppruni) || k.ai) return;
  const br = {};
  try {
    const r = await fetch(process.env.SUPABASE_URL + '/storage/v1/object/' + S.BUCKET + '/' + k.storage_path, { headers: B.sbH() });
    if (!r.ok) throw new Error('Storage ' + r.status);
    const ai = await L.lesa({ fn: k.skra_nafn, mime: k.mime }, Buffer.from(await r.arrayBuffer()), k.uppruni === 'banki' ? 'Skjalinu var hlaðið upp á færslu í bókhaldi.' : 'Skjalið kom um innhólf bókhaldsins.');
    Object.assign(br, L.radUrAi(ai), { ai: { model: L.MODEL, lesid: new Date().toISOString() }, ai_villa: null });
    br.felag = L.felagUr(ai, k.felag);
    br.skraarheiti = L.skraarheiti(br, k.mime === 'application/pdf' ? 'pdf' : k.mime.split('/')[1]);
    const lyk = L.tvitakslykill(br);
    let frum = null;
    if (lyk) {
      const sami = (await B.sb('kostnadur?select=id,seljandi_kt,reikningsnr,upphaed,felag,tegund,stada,gjaldmidill&seljandi_kt=eq.' + br.seljandi_kt + '&tvitak_af=is.null&id=neq.' + id + '&order=id')) || [];
      frum = sami.find((x) => L.tvitakslykill(x) === lyk) || null;
      if (frum) br.tvitak_af = frum.id;
    }
    const [f] = k.uppruni !== 'banki' ? [] : (await B.sb('bok_bankafaerslur?select=id,felag,upphaed,mynt,erlend_upphaed&id=eq.' + parseInt(k.uppruna_id, 10))) || [];   // uppruna_id innhólfsskjals er ekki færslunúmer
    if (f) {
      // Grænt hak aðeins þegar lesturinn stemmir við færsluna; annars stendur pörunin áfram sem tillaga.
      const skjal = frum || Object.assign({ id }, br);
      const annars = frum ? (await B.sb('bok_paranir?select=id&kostnadur_id=eq.' + frum.id + '&stada=eq.stadfest&bank_tx_id=neq.' + f.id + '&limit=1')) || [] : [];
      const stemmir = !annars.length && !K.samraemi(f, skjal);
      await B.sb('bok_paranir?bank_tx_id=eq.' + f.id + '&kostnadur_id=eq.' + id + '&stada=eq.tillaga', { method: 'PATCH',
        body: JSON.stringify({ kostnadur_id: skjal.id, upphaed: skjal.upphaed, stada: stemmir ? 'stadfest' : 'tillaga', stadfest_af: stemmir ? 'lestur' : null, updated_at: new Date().toISOString() }) });
    }
  } catch (e) { br.ai_villa = String(e.message || e).slice(0, 400); delete br.ai; }
  await B.sb('kostnadur?id=eq.' + id, { method: 'PATCH', body: JSON.stringify(br) });
};

// ── Vörður: innskráning (hub_user) eða tóki — sjá _vord.js. Aðeins stjórnandi: fallið kostar AI-lestur. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-skjal-lesa-background', stjornandi: true }); }
