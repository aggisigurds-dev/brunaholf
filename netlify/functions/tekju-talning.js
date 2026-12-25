// tekju-talning.js — fjöldi og upphæð reikninga Slökkvitækis eftir mánuði og gerð (úttekt · brunakerfi · búðarsala),
// fyrir samanburðarskýrsluna á Heimdalli (25.12.2026).
//
//   GET /api/tekju-talning?ar=2026 → { ar, radir: [{ ar, manudur, gerd, fjoldi, kr }] }   árið ar og árið á undan, kr m. VSK
//
// Ein textaregla fyrir Stólpa og appið, svo árin séu sambærileg: reglan býr í grunnfallinu tekju_talning. AÐEINS LESTUR.
'use strict';
const B = require('./_bok');

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });
  const ar = String((event.queryStringParameters && event.queryStringParameters.ar) || '');
  if (!/^20\d\d$/.test(ar) || +ar < 2021 || +ar > new Date().getFullYear()) return B.json(400, { error: 'ar vantar eða er utan marka' });
  try {
    const radir = await B.sb('rpc/tekju_talning', { method: 'POST', body: JSON.stringify({ p_fra: +ar - 1, p_til: +ar }), signal: AbortSignal.timeout(9000) });
    if (!Array.isArray(radir) || !radir.length) return B.json(502, { error: 'Talningin skilaði engu' });
    return B.json(200, { ar: +ar, radir });
  } catch (e) {
    console.error('[tekju-talning]', String((e && e.message) || e).slice(0, 200));
    return B.json(502, { error: 'Talningin náðist ekki' });
  }
};

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'tekju-talning', stjornandi: true }); }
