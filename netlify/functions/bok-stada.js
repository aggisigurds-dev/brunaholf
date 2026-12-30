// bok-stada.js — GET /api/bok-stada?ar=2026 → gangur bókhaldsins: hlutfall tilbúið, bankagögn, lestur fylgiskjala og
// birgjar sem eiga greiðslur án skjals (03.12.2026). Aðeins lestur; aðeins stjórnandi.
'use strict';
const B = require('./_bok');
const K = require('./_bok-banki');
const S = require('./_bok-stada');

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });
  try {
    const p = event.queryStringParameters || {};
    const ar = Math.min(Math.max(parseInt(p.ar || String(new Date().getUTCFullYear()), 10) || 2026, 2020), 2100);
    const [g, innlestur, birgjar] = await Promise.all([
      K.safna(B.sb, ar),
      B.sb('rpc/bok_stada_innlestur', { method: 'POST', body: JSON.stringify({ p_ar: ar }) }),
      B.sb('bok_birgjar?select=kt,gatt_url&gatt_url=not.is.null'),
    ]);
    return B.json(200, S.reikna({ ar, reikningar: g.reikningar, faerslur: g.faerslur, innlestur, birgjar }));
  } catch (e) {
    return B.json(500, { error: String(e.message || e).slice(0, 300) });
  }
};

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-stada', stjornandi: true }); }
