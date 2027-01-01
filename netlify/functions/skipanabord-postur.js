// skipanabord-postur.js — póstar sem bíða eftir skjali, fyrir Skipanaborðið (01.01.2027).
//
//   GET /api/skipanabord-postur → { sott, alls, postar: [{ id, flokkur, heiti, fra, efni, dagar, drog }] }
//
// Agnar 01.01.2027: „það komi upp ábendingar eins og þegar það eru að koma inn beiðnir um skjöl/hreyfingarlista inn á
// pósthólfin, að ég geti startað einhverju þaðan“. Flokkunin og hvað er ósvarað er Anastasia (slokkvitaeki, /api/anastasia);
// hér er aðeins gegnumstreymi með köku innskráðs stjórnanda, og aðeins flokkarnir þar sem skjal er svarið (skill svara-posti).
// Síðan sjálf er opin: nöfn og efnislínur koma því aðeins héðan, á eftir innskráningu, og textinn í póstinum aldrei. AÐEINS LESTUR.
'use strict';
const B = require('./_bok');

const SL = () => (process.env.SLOKKVITAEKI_URL || 'https://slokkvitaeki.netlify.app').replace(/\/$/, '');
const SKJOL = { hreyfingarlisti: 'Hreyfingarlisti', reikningur_afrit: 'Afrit af reikningi', reikningur_spurt: 'Spurt um reikning', skyrsla_stadfesting: 'Skýrsla eða staðfesting' };
const stutt = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

const dagur = (ms) => Math.floor(ms / 86400000);   // almanaksdagur; Ísland er á UTC allt árið

function velja(j, nu) {
  return (j.postar || []).filter((p) => Object.hasOwn(SKJOL, p.flokkur) && Number(p.digest_id) > 0).map((p) => ({
    id: Number(p.digest_id), flokkur: p.flokkur, heiti: SKJOL[p.flokkur], fra: stutt((p.kunni && p.kunni.nafn) || p.fra, 60), efni: stutt(p.efni, 90),
    dagar: Math.max(0, dagur(nu) - dagur(Date.parse(p.barst))) || 0, drog: !!p.drog }));
}

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });
  const hra = (event.headers && (event.headers.cookie || event.headers.Cookie)) || '';
  const m = /(?:^|;\s*)hub_user=([^;]+)/.exec(String(hra));
  if (!m) return B.json(401, { error: 'Innskráning vantar' });
  try {
    const r = await fetch(SL() + '/api/anastasia', { headers: { cookie: 'hub_user=' + m[1], accept: 'application/json' }, signal: AbortSignal.timeout(9000) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !Array.isArray(j.postar)) return B.json(502, { error: 'Pósturinn náðist ekki (' + r.status + ')' });
    return B.json(200, { sott: j.sott || null, alls: j.postar.length, postar: velja(j, Date.now()) });
  } catch (e) {
    return B.json(502, { error: e && e.name === 'TimeoutError' ? 'Pósturinn barst ekki í tæka tíð' : 'Pósturinn náðist ekki' });
  }
};

exports.velja = velja;

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'skipanabord-postur', stjornandi: true }); }
