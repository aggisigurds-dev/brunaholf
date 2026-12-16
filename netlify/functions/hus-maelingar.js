// hus-maelingar.js — rýmismælingar húsa (maelingar.html).
//   GET  /api/hus-maelingar                                   → { hus:[{heimilisfang, landnr, haedir[], maelt, skrad, hlutfall}] }
//   POST { action:'vista', id, rymi?, m2?, flokkur?, athugasemd? }
//   POST { action:'nytt', heimilisfang, landnr?, haed, rymi?, m2?, flokkur? }
//   POST { action:'eyda', id }         → skilar eyddu röðinni, svo viðmótið getur boðið „Afturkalla“
//   POST { action:'endurheimta', rad } → setur eydda röð inn aftur
// Geymda „SAMTALS“-röð hæðar er haldið réttri þegar rými breytast. Aðeins innskráðir (strangt hlið).
'use strict';

const H = require('./_hus-maelingar');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DALKAR = ['id', 'heimilisfang', 'landnr', 'haed', 'rymi', 'm2', 'flokkur', 'athugasemd', 'source', 'created_at'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const svar = (status, body) => ({ statusCode: status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
async function sb(path, opt = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...opt, headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'content-type': 'application/json', ...(opt.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error('hus_maelingar ' + r.status + ' ' + t.slice(0, 200));
  return t ? JSON.parse(t) : null;
}
const skila = { Prefer: 'return=representation' };

async function allar() {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const s = await sb(`hus_maelingar?select=*&order=heimilisfang,haed,created_at,id&limit=1000&offset=${fra}`);
    ut.push(...(s || []));
    if (!s || s.length < 1000) return ut;
  }
}

/* Geymda SAMTALS-röðin er aðeins uppfærð þegar hún ER summa rýmanna, þ.e. var það fyrir breytinguna. Sjálfstæð tala
 * (áætlun, eða mæling sem var skráð án rýma) er aldrei yfirskrifuð. */
async function samtalsStada(heimilisfang, haed) {
  const radir = await sb(`hus_maelingar?select=id,rymi,m2,flokkur&heimilisfang=eq.${encodeURIComponent(heimilisfang)}&haed=eq.${encodeURIComponent(haed)}`);
  const samt = radir.filter(H.erSamtals), rymi = radir.filter(H.erRymi);
  return { rod: rymi.length && samt.length === 1 && samt[0].flokkur !== 'aaetlad' ? samt[0] : null, summa: H.summa(rymi) };
}
async function medSamtolu(heimilisfang, haed, adgerd) {
  const fyrir = await samtalsStada(heimilisfang, haed);
  const afleidd = fyrir.rod && +fyrir.rod.m2 === fyrir.summa;
  const radir = await adgerd();
  if (afleidd && radir && radir.length && !H.erSamtals(radir[0])) {
    const eftir = await samtalsStada(heimilisfang, haed);
    if (eftir.rod && +eftir.rod.m2 !== eftir.summa) await sb(`hus_maelingar?id=eq.${eftir.rod.id}`, { method: 'PATCH', body: JSON.stringify({ m2: eftir.summa, updated_at: new Date().toISOString() }) });
  }
  return radir;
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: {}, body: '' };
  if (!SUPABASE_URL || !SUPABASE_KEY) return svar(500, { error: 'Supabase env vantar' });
  try {
    if (event.httpMethod === 'GET') return svar(200, { hus: H.husin(await allar()) });
    if (event.httpMethod !== 'POST') return svar(405, { error: 'Aðferð ekki leyfð' });
    let b; try { b = JSON.parse(event.body || '{}'); } catch (_) { return svar(400, { error: 'Ógilt JSON' }); }
    const nu = new Date().toISOString();
    if (b.action === 'vista' || b.action === 'eyda') {
      if (!UUID.test(String(b.id || ''))) return svar(400, { error: 'Auðkenni vantar' });
      const slod = `hus_maelingar?id=eq.${b.id}`;
      const [til] = (await sb(`${slod}&select=heimilisfang,haed`)) || [];
      if (!til) return svar(404, { error: 'Röðin finnst ekki' });
      const radir = await medSamtolu(til.heimilisfang, til.haed, () => (b.action === 'eyda' ? sb(slod, { method: 'DELETE', headers: skila })
        : sb(slod, { method: 'PATCH', headers: skila, body: JSON.stringify({ ...H.reitir(b), updated_at: nu }) })));
      if (!radir || !radir.length) return svar(404, { error: 'Röðin finnst ekki' });
      return svar(200, { ok: true, rad: radir[0] });
    }
    if (b.action === 'nytt' || b.action === 'endurheimta') {
      const g = b.action === 'endurheimta' ? (b.rad || {}) : b;
      const heimilisfang = String(g.heimilisfang || '').trim(), haed = String(g.haed || '').trim();
      if (!heimilisfang || !haed) return svar(400, { error: 'Heimilisfang og hæð þarf til að vita hvar rýmið á heima' });
      const ny = { ...H.reitir({ rymi: g.rymi || '', m2: g.m2 || 0, flokkur: g.flokkur, athugasemd: g.athugasemd }), heimilisfang, haed, landnr: g.landnr || null, source: g.source || 'handvirkt', updated_at: nu };
      if (b.action === 'endurheimta') for (const k of DALKAR) if (g[k] !== undefined) ny[k] = g[k];
      const [rad] = await medSamtolu(heimilisfang, haed, () => sb('hus_maelingar', { method: 'POST', headers: skila, body: JSON.stringify(ny) }));
      return svar(200, { ok: true, rad });
    }
    return svar(400, { error: 'action óþekkt' });
  } catch (e) {
    return svar(500, { error: String(e.message || e).slice(0, 300) });
  }
};

// ── Vörður: skrifar gögn, því hafnar það óauðkenndum (sjá _vord.js). ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'hus-maelingar', krefst: true }); }
