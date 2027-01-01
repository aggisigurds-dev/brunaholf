// skipanabord-stada.js — ljósin á Skipanaborðinu (01.01.2027). AÐEINS LESTUR, aðeins stjórnandi.
//
//   GET /api/skipanabord-stada → { sott, verk: { <id>: { litur, n, texti, svar? } }, bord: { litur, n, texti }, radlagt: [id],
//                                  vakt: { timi, versnad: [id] } | null, brast: [heimild] }
//
// Litirnir, mörkin og heimildirnar eru öll í _bordljos.js. Síðan er opin, svo tölurnar koma aðeins héðan, á eftir innskráningu.
// Svarið er geymt í 60 sek. í tilvikinu: borðið má standa opið á þremur vélum og síma án þess að þyngja grunninn.
'use strict';
const B = require('./_bok');
const L = require('./_bordljos');

const GEYMT_MS = 60000;
let geymt = null;

async function svara(kaka, nu) {
  if (geymt && nu - geymt.t < GEYMT_MS) return geymt.svar;
  const [safn, log] = await Promise.all([L.safna({ kaka, nu }), L.lesaLog().catch(() => [])]);
  const r = L.reikna(safn.gogn, nu);
  const svar = { sott: new Date(nu).toISOString(), ...r, radlagt: L.radlagt(r.verk), vakt: log[0] ? { timi: log[0].timi, versnad: log[0].versnad || [] } : null, brast: safn.brast, ms: safn.ms };
  if (!safn.brast.length) geymt = { t: nu, svar };   // svar með gati er aldrei geymt
  return svar;
}

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });
  const m = /(?:^|;\s*)hub_user=([^;]+)/.exec(String((event.headers && (event.headers.cookie || event.headers.Cookie)) || ''));
  if (!m) return B.json(401, { error: 'Innskráning vantar' });
  return B.json(200, await svara(m[1], Date.now()));
};

exports._hreinsa = () => { geymt = null; };

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'skipanabord-stada', stjornandi: true }); }
