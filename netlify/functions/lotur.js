// lotur.js — lotuminni Agentakerfisins 2.0 (fasi 5, 04.11.2026). Les charlize_sessions sem
// Stop-hookurinn (tools/lotu-lok.cjs) skrifar í úr hverri Claude Code-lotu á öllum vélum.
//
//   GET /api/lotur?days=7&limit=60&repo=<repo>
//     → { since, rows:[{session_id,cwd,repo,machine,started_at,last_at,turns,agents_called,kennitolur,
//                       kunni_skrifad,got,summary,facts_written,olokid}],
//         agentar:{ <nafn>:{ lotur, sidast } },            // hvaða agentar voru kallaðir og hve oft
//         got:[{ ord, lotur, sidast }],                     // göt: síða/kt nefnd en enginn eigandi
//         tolur:{ lotur, med_kt, olokid, kunni_skrifad } }
//
// „Ólokið minni“ = lotan snerti kennitölu en skráði ekkert kúnnaminni (kunni_skrifad = 0) og hefur ekki verið lokað
// (minni_lokad_at + minni_lokad_nota: skráð, þegar til eða ekkert varanlegt).
// 10.12.2026: tölurnar voru reiknaðar úr þeim röðum sem fylgja svarinu, svo „Lotur 7 d“ stóð í 60 (þakið) þegar þær voru
// 75, og 42 þeirra voru tómar keyrslur tímasettu Arnold-vaktarinnar („Biðröð tóm“). Nú er allt tímabilið talið, tómu
// vaktirnar eru taldar sér (tolur.tomar_vaktir) og `limit` ræður aðeins hve margar raðir fylgja.
// Lesaðeins. Starfsmanna-session (P.requireStaff) eins og agent-logs.

const P = require('./_portal');

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET,OPTIONS' };

exports.handler = async (event) => {
  const r = await innri(event);
  if (r && typeof r === 'object') r.headers = Object.assign({}, r.headers || {}, CORS);
  return r;
};

// Tímasetta vaktin sem fann ekkert: eitt svar sem byrjar á „Biðröð tóm“. Vakt sem VINNUR verk telst áfram lota.
function erTomVakt(s) { return (s.turns || 0) <= 1 && /^\s*\**Biðröð tóm/i.test(s.summary || ''); }

// Yfirfarið og lokað (charlize_sessions.minni_lokad_at, 10.12.2026). Sé lotan notuð aftur eftir það telst hún aftur ólokin.
function minniLokad(s) { return !!s.minni_lokad_at && Date.parse(s.last_at) <= Date.parse(s.minni_lokad_at); }

async function innri(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'GET') return P.json(405, { error: 'Method not allowed' });
  if (!P.dbReady()) return P.json(500, { error: 'Supabase env missing' });
  const g = P.requireStaff(event); if (g) return g;
  try {
    const q = event.queryStringParameters || {};
    const days = Math.min(90, Math.max(0.1, parseFloat(q.days) || 7));
    const lim = Math.min(500, Math.max(1, parseInt(q.limit, 10) || 60));
    const since = new Date(Date.now() - days * 864e5).toISOString();
    const parts = [`last_at=gte.${since}`];
    if (q.repo && /^[\w.-]{1,40}$/.test(q.repo)) parts.push(`repo=eq.${encodeURIComponent(q.repo)}`);
    const allar = [];
    for (let fra = 0; fra < 20000; fra += 1000) {   // PostgREST skilar mest 1000 röðum í kalli
      const r = await P.sbGet(`charlize_sessions?select=*&${parts.join('&')}&order=last_at.desc,session_id.asc&limit=1000&offset=${fra}`);
      if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()).slice(0, 200));
      const sida = await r.json();
      allar.push(...sida);
      if (sida.length < 1000) break;
    }
    const raun = allar.filter(s => !erTomVakt(s));

    const agentar = {}, gotBy = {};
    const idag = new Date().toISOString().slice(0, 10);   // Ísland er á UTC allt árið
    const tolur = { lotur: raun.length, i_dag: raun.filter(s => String(s.last_at).slice(0, 10) === idag).length,
      tomar_vaktir: allar.length - raun.length, med_kt: 0, olokid: 0, kunni_skrifad: 0 };
    for (const s of raun) {
      const kt = Array.isArray(s.kennitolur) ? s.kennitolur.length : 0;
      s.olokid = kt > 0 && !(s.kunni_skrifad > 0) && !minniLokad(s);
      if (kt) tolur.med_kt++;
      if (s.olokid) tolur.olokid++;
      tolur.kunni_skrifad += s.kunni_skrifad || 0;
      for (const a of (s.agents_called || [])) {
        const e = agentar[a] || (agentar[a] = { lotur: 0, sidast: null });
        e.lotur++; if (!e.sidast || s.last_at > e.sidast) e.sidast = s.last_at;
      }
      for (const gt of (Array.isArray(s.got) ? s.got : [])) {
        const ord = ((gt && gt.ord) || []).join(' ').trim(); if (!ord) continue;
        const e = gotBy[ord] || (gotBy[ord] = { ord, sidast: null, session_ids: new Set() });
        e.session_ids.add(s.session_id);
        const ts = (gt && gt.ts) || s.last_at; if (!e.sidast || ts > e.sidast) e.sidast = ts;
      }
    }
    const got = Object.values(gotBy).map(e => ({ ord: e.ord, lotur: e.session_ids.size, sidast: e.sidast }))
      .sort((a, b) => b.lotur - a.lotur || (b.sidast > a.sidast ? 1 : -1));
    return P.json(200, { since, rows: raun.slice(0, lim), agentar, got, tolur });
  } catch (e) {
    return P.json(500, { error: e.message || String(e) });
  }
}

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'lotur' }); }
