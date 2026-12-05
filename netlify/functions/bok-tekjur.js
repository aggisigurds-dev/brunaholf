// bok-tekjur.js — samantektin efst í Bókhaldi: tekjur ársins, síðasta mánaðar og þessa mánaðar (05.12.2026).
//
//   GET /api/bok-tekjur → { maelt_at, felog: { slokkvitaeki, brunaholf } }   hvort félag sér, án VSK
//
// Tölurnar eru ÞÆR SÖMU og í „Tekjum í beinni“: reglurnar búa í slokkvitaeki (_tekjur.cjs, /api/tekjur-beint) og hér er
// aðeins gegnumstreymi með köku innskráðs stjórnanda. Náist þær ekki er svarið 502 með ástæðu, aldrei 0. AÐEINS LESTUR.
'use strict';
const B = require('./_bok');

const SL = () => (process.env.SLOKKVITAEKI_URL || 'https://slokkvitaeki.netlify.app').replace(/\/$/, '');
const tala = (v) => (v == null || !Number.isFinite(+v) ? null : Math.round(+v));
const unnid = (u, lykill) => { const v = u && u[lykill]; return v && typeof v === 'object' ? tala(v.samtals && v.samtals.kr) : tala(v); };

function stytta(x) {
  return { manudur: x.manudur, fyrri_man: x.fyrri_man, ar_fra: x.ar_fra, ar: tala(x.ar_til_dags), fyrri: tala(x.fyrri_manudur), nuna: tala(x.manudur_til_dags),
    unnid_fyrri: unnid(x.unnid, 'fyrri_manudur'), unnid_nuna: unnid(x.unnid, 'manudur_til_dags'), omaelt: x.omaelt || null };
}

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });
  const hra = (event.headers && (event.headers.cookie || event.headers.Cookie)) || '';
  const m = /(?:^|;\s*)hub_user=([^;]+)/.exec(String(hra));
  if (!m) return B.json(401, { error: 'Innskráning vantar' });
  try {
    const r = await fetch(SL() + '/api/tekjur-beint', { headers: { cookie: 'hub_user=' + m[1], accept: 'application/json' }, signal: AbortSignal.timeout(9000) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.slokkvitaeki || !j.brunaholf) return B.json(502, { error: 'Tekjurnar náðust ekki (' + r.status + ')' });
    return B.json(200, { maelt_at: j.maelt_at, felog: { slokkvitaeki: stytta(j.slokkvitaeki), brunaholf: stytta(j.brunaholf) } });
  } catch (e) {
    return B.json(502, { error: e && e.name === 'TimeoutError' ? 'Tekjurnar bárust ekki í tæka tíð' : 'Tekjurnar náðust ekki' });
  }
};

exports.stytta = stytta;

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-tekjur', stjornandi: true }); }
