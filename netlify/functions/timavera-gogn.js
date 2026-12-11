// timavera-gogn.js — hrá gögn úr Tímaveru fyrir síðuna /timavera-gogn.html (Agnar 11.12.2026: „heildar hrá gögn inn
// sem síðan er hægt að filtera, sorta, sjá samantektir").
//
//   GET /api/timavera-gogn?fra=YYYY-MM-DD&til=YYYY-MM-DD
//     → { ok, fra, til, radir:[…], umfang:{ fyrst, sidast, fjoldi }, samstillt }
//       radir = raðir úr `timavera_hratt` (ein per færslu í Tímaveru) með dagur innan [fra, til], í tímaröð.
//       umfang = hvað taflan nær yfir alls. samstillt = hvenær Tímavera skilaði síðast færslu.
//   Sjálfgefið tímabil: fyrsti dagur síðasta mánaðar til dagsins í dag. Mest 800 dagar í einu kalli.
//
// AÐEINS LESTUR. Aðgangur: innskráður stjórnandi (hub_user-kakan). Þetta eru starfsmannagögn: stimplanir, breytingar og
// athugasemdir hvers starfsmanns. Ekki innskráður → 401, innskráður en ekki stjórnandi (eða tóki úr appinu) → 403.
// Taflan sjálf er lokuð (RLS á, engar reglur), svo þetta fall er eina leiðin að henni. Skrif: _timavera-hratt.js.

const V = require('./_vord');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DALKAR = 'id,dagur,starfsmadur,verk,verk_id,inn,ut,sek,klst,inn_slegid,ut_slegid,upphaflegt_verk_id,buid_til_af,stadsetning,samthykkt,athugasemdir,fyrst_sed,sidast_sed,breytt_sed,horfin,saga';
const MEST_DAGAR = 800;

const svar = (status, body) => ({
  statusCode: status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  body: JSON.stringify(body),
});

async function sb(path, init = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, ...(init.headers || {}) },
  });
}
// Síðuskipt sókn; `qs` ber order= með fastri röð svo síðuskipting hvorki tvítelji né sleppi.
async function allt(qs) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const r = await sb(`timavera_hratt?${qs}`, { headers: { Range: `${fra}-${fra + 999}`, 'Range-Unit': 'items' } });
    if (!r.ok) throw new Error(`timavera_hratt ${r.status}: ${(await r.text()).slice(0, 160)}`);
    const sida = await r.json();
    ut.push(...sida);
    if (sida.length < 1000) return ut;
  }
}
async function eitt(qs) {
  const r = await sb(`timavera_hratt?${qs}&limit=1`);
  if (!r.ok) return null;
  return (await r.json())[0] || null;
}
async function fjoldi() {
  const r = await sb('timavera_hratt?select=id', { method: 'HEAD', headers: { Prefer: 'count=exact', Range: '0-0', 'Range-Unit': 'items' } });
  const m = /\/(\d+)$/.exec((r.headers && r.headers.get && r.headers.get('content-range')) || '');
  return m ? Number(m[1]) : null;
}

const DAGS = /^\d{4}-\d{2}-\d{2}$/;
const gildurDagur = (s) => DAGS.test(String(s || '')) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));

// Tímabilið úr fyrirspurninni, eða sjálfgefið. → { fra, til } eða { villa }
function timabil(q, nu) {
  const idag = (nu || new Date()).toISOString().slice(0, 10);
  const d = new Date(idag + 'T00:00:00Z');
  const sjalfFra = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
  const fra = q.fra == null || q.fra === '' ? sjalfFra : String(q.fra);
  const til = q.til == null || q.til === '' ? idag : String(q.til);
  if (!gildurDagur(fra) || !gildurDagur(til)) return { villa: 'fra og til eiga að vera YYYY-MM-DD' };
  if (til < fra) return { villa: 'til má ekki vera á undan fra' };
  if ((Date.parse(til) - Date.parse(fra)) / 86400e3 > MEST_DAGAR) return { villa: `Mest ${MEST_DAGAR} dagar í einu kalli` };
  return { fra, til };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return svar(405, { error: 'Aðeins GET' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return svar(500, { error: 'Supabase env vantar' });

  const hv = await V.hver(event);
  if (!hv || hv.villa) return svar(hv && (hv.villa === 502 || hv.villa === 503) ? hv.villa : 401, { error: 'Innskráning' });
  if (!hv.stjornandi) return svar(403, { error: 'Aðeins stjórnandi sér hrá gögn úr Tímaveru' });

  const t = timabil(event.queryStringParameters || {});
  if (t.villa) return svar(400, { error: t.villa });
  try {
    const [radir, fyrst, sidast, alls, ny] = await Promise.all([
      allt(`dagur=gte.${t.fra}&dagur=lte.${t.til}&select=${DALKAR}&order=inn.asc,id.asc`),
      eitt('select=dagur&order=dagur.asc'),
      eitt('select=dagur&order=dagur.desc'),
      fjoldi(),
      eitt('select=sidast_sed&order=sidast_sed.desc'),
    ]);
    return svar(200, {
      ok: true, fra: t.fra, til: t.til, radir,
      umfang: { fyrst: fyrst ? fyrst.dagur : null, sidast: sidast ? sidast.dagur : null, fjoldi: alls },
      samstillt: ny ? ny.sidast_sed : null,
    });
  } catch (e) {
    return svar(502, { error: String(e.message || e).slice(0, 200) });
  }
};
exports._timabil = timabil;
