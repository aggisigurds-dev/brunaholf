// safnid.js — gögn Safnisins (verk 6055937e, 18.12.2026): listi yfir allt sem hefur verið smíðað (síður, greinar, listar).
//
//   GET /api/safnid → { byggt:'ÁÁÁÁ-MM-DD', faerslur:[{heiti,slod,tegund,efni,dags,stada}…] }
//
// Gögnin eru í app_kv['safnid'] (skrifuð af tools/safnid-byggja.cjs --senda) og fara ALDREI í opna repóið.
// LOKAÐ ÁN INNSKRÁNINGAR — sama staðfesting og odin.js: hub_user-kakan, undirrituð með session_secret úr hub_adgangar_stilling.
// Fellur LOKAÐ: engin kaka, ógild undirskrift, útrunnið, óvirkur notandi → 401; kerfið ekki sett upp → 503; gagnagrunnur
// svarar ekki → 502. Aðeins lestur; ekkert skrif er í boði um þetta fall.

const crypto = require('crypto');
const P = require('./_portal');

const COOKIE = 'hub_user';
function kokur(event) {
  const hra = (event.headers && (event.headers.cookie || event.headers.Cookie)) || '';
  const ut = {};
  String(hra).split(';').forEach((b) => {
    const i = b.indexOf('=');
    if (i < 1) return;
    try { ut[b.slice(0, i).trim()] = decodeURIComponent(b.slice(i + 1).trim()); } catch (e) { ut[b.slice(0, i).trim()] = ''; }
  });
  return ut;
}
async function notandi(event) {
  const tok = kokur(event)[COOKIE];
  if (typeof tok !== 'string' || tok.length < 20 || tok.length > 2000) return { villa: 401 };
  const i = tok.indexOf('.');
  if (i < 1) return { villa: 401 };
  const r = await P.sbGet('hub_adgangar_stilling?id=eq.1&pw_hash=not.is.null&select=session_secret,pw_changed_at');
  if (!r.ok) return { villa: 502 };
  const st = (await r.json())[0];
  if (!st || !st.session_secret) return { villa: 503 };
  const gogn = tok.slice(0, i);
  const rett = crypto.createHmac('sha256', st.session_secret).update(gogn).digest();
  const gefid = Buffer.from(tok.slice(i + 1), 'base64url');
  if (gefid.length !== rett.length || !crypto.timingSafeEqual(gefid, rett)) return { villa: 401 };
  let p;
  try { p = JSON.parse(Buffer.from(gogn, 'base64url').toString('utf8')); } catch (e) { return { villa: 401 }; }
  if (!p || typeof p.exp !== 'number' || p.exp < Math.floor(Date.now() / 1000)) return { villa: 401 };
  if (String(p.v || '') !== String(st.pw_changed_at || '')) return { villa: 401 };
  const uid = p.uid;
  if (typeof uid !== 'number' || !Number.isInteger(uid) || uid < 1) return { villa: 401 };
  const u = await P.sbGet(`hub_adgangar?id=eq.${uid}&select=id,nafn,rola,virkur`);
  if (!u.ok) return { villa: 502 };
  const n = (await u.json())[0];
  if (!n || !n.virkur) return { villa: 401 };
  return { nafn: String(n.nafn || '').slice(0, 40) };
}
const hafnad = (v) => (v === 503 ? P.json(503, { error: 'Innskráning starfsmanna er ekki sett upp' })
  : v === 502 ? P.json(502, { error: 'Innskráning náðist ekki' })
    : P.json(401, { error: 'Innskráning' }));

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return P.json(405, { error: 'Method not allowed' });
  if (!P.dbReady()) return P.json(500, { error: 'Supabase env missing' });
  let hver;
  try { hver = await notandi(event); } catch (e) { return hafnad(502); }
  // Innfelld síða í Slökkvitækis-appinu sendir ekki kökuna (SameSite=Lax milli vefja) heldur tíma-tóka frá appinu — eins og odin.js.
  if (hver.villa === 401) {
    try { const h = await require('./_vord').hver(event); if (h && h.via === 'toki') hver = h; } catch (e) { /* hver stendur */ }
  }
  if (hver.villa) return hafnad(hver.villa);
  try {
    const r = await P.sbGet('app_kv?key=eq.safnid&select=value');
    if (!r.ok) return P.json(502, { error: 'Gögn Safnisins náðust ekki' });
    const rad = (await r.json())[0];
    if (!rad || !rad.value) return P.json(404, { error: 'Safnið hefur ekki verið byggt enn' });
    return P.json(200, rad.value, { 'Cache-Control': 'no-store' });
  } catch (e) {
    return P.json(500, { error: e.message || String(e) });
  }
};
