// bok-bokari.js — lesaðgangur bókarans að fylgiskjölum eins félags á einu tímabili (07.12.2026).
//
//   GET /api/bok-bokari?t=<tóki>                    → { felag, kt, fra, til, rennur_ut, skjol:[…] }
//   GET /api/bok-bokari?t=<tóki>&csv=1              → listinn sem CSV (Excel)
//   GET /api/bok-bokari?t=<tóki>&skjal=<id>[&nidur=1] → 302 á 5 mín undirritaða slóð skjalsins (nidur=1: sækja í stað þess að opna)
//
// Engin innskráning: leynilegi tókinn í slóðinni er aðgangurinn (búinn til í bok-deiling.js, afturkallanlegur, rennur út).
// Hann nær aðeins til fylgiskjala ÞESSA félags á ÞESSU tímabili — skjal utan þess fæst ekki þótt id sé giskað.
// Les aðeins; skrifar ekkert nema talningu á skoðunum. Sýnir ekki pósthólf, athugasemdir, AI-reiti eða geymslu-slóðir.
'use strict';
const B = require('./_bok');
const D = require('./_bok-deiling');

const SUPABASE_URL = process.env.SUPABASE_URL;
const REITIR = 'id,dags,seljandi,seljandi_kt,reikningsnr,tegund,upphaed,upphaed_an_vsk,vsk,gjaldmidill,samantekt,storage_path,uppruni,uppruna_id,skra_nafn';
const SVAR = (code, body, extra) => ({ statusCode: code, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' }, extra || {}), body: JSON.stringify(body) });
const OGILT = () => SVAR(404, { error: 'Tengillinn gildir ekki lengur. Biddu Agnar um nýjan tengil.' });

async function allt(path) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const h = await B.sb(path + '&limit=1000&offset=' + fra);
    ut.push(...(h || []));
    if (!h || h.length < 1000) return ut;
  }
}
const kodaSlod = (s) => String(s).split('/').map(encodeURIComponent).join('/');

/* Skráin sem tilheyrir röðinni: { bucket, slod } eða null. Skjal lesið úr pósti (uppruni 'pv') liggur í fötunni postur-vidhengi. */
async function skraUr(f) {
  if (f.storage_path) return { bucket: 'kostnadur', slod: f.storage_path };
  if (f.uppruni === 'pv' && /^\d+$/.test(String(f.uppruna_id || ''))) {
    const [pv] = (await B.sb('postur_vidhengi?id=eq.' + f.uppruna_id + '&select=storage_path')) || [];
    if (pv && pv.storage_path) return { bucket: 'postur-vidhengi', slod: pv.storage_path };
  }
  return null;
}

async function skjolListi(r) {
  const rodir = await allt('kostnadur?select=' + REITIR + '&' + D.sia(r) + '&order=dags.asc.nullslast,id.asc');
  // Hvaða póstviðhengi eru raunverulega til í geymslunni (röð án skráar sýnist með „ekkert skjal“).
  const pvId = rodir.filter((f) => !f.storage_path && f.uppruni === 'pv' && /^\d+$/.test(String(f.uppruna_id || ''))).map((f) => f.uppruna_id);
  const til = new Set();
  for (let i = 0; i < pvId.length; i += 120) {
    (await B.sb('postur_vidhengi?select=id&storage_path=not.is.null&id=in.(' + pvId.slice(i, i + 120).join(',') + ')') || []).forEach((x) => til.add(String(x.id)));
  }
  return rodir.map((f) => D.skjalReitur(f, f.storage_path || (f.uppruni === 'pv' && til.has(String(f.uppruna_id)))));
}

async function skrifaTolu(r, reitir) {
  try { await B.sb('bok_deiling?id=eq.' + r.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(reitir) }); } catch (_) { /* talning má aldrei fella beiðni */ }
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return SVAR(405, { error: 'Aðferð ekki leyfð' });
  const p = event.queryStringParameters || {};
  if (!D.erToki(p.t)) return OGILT();
  try {
    const [r] = (await B.sb('bok_deiling?select=*&token=eq.' + p.t + '&limit=1')) || [];
    if (!r || D.stada(r, Date.now()) !== 'virkur') return OGILT();

    if (p.skjal != null) {
      const id = parseInt(p.skjal, 10);
      if (!Number.isInteger(id) || id < 1) return SVAR(400, { error: 'Ógilt skjal' });
      const [f] = (await B.sb('kostnadur?select=' + REITIR + '&id=eq.' + id + '&' + D.sia(r))) || [];   // sama sía og listinn: skjal utan tímabils fæst ekki
      if (!f) return SVAR(404, { error: 'Skjalið er ekki á þessum tengli' });
      const skra = await skraUr(f);
      if (!skra) return SVAR(404, { error: 'Skráin er ekki til í kerfinu — biddu Agnar um hana' });
      const s = await fetch(SUPABASE_URL + '/storage/v1/object/sign/' + skra.bucket + '/' + kodaSlod(skra.slod), {
        method: 'POST', headers: B.sbH({ 'content-type': 'application/json' }), body: JSON.stringify({ expiresIn: 300 }),
      });
      const sj = await s.json().catch(() => ({}));
      const slod = sj.signedURL || sj.signedUrl;
      if (!s.ok || !slod) return SVAR(502, { error: 'Gat ekki sótt skrána núna. Reyndu aftur.' });
      const endir = String(skra.slod).split('.').pop();
      const url = SUPABASE_URL + '/storage/v1' + slod + (p.nidur ? '&download=' + encodeURIComponent(D.skraarheiti(f, endir)) : '');
      await skrifaTolu(r, { sott_skjol: (r.sott_skjol || 0) + 1, skodad_at: new Date().toISOString() });
      return { statusCode: 302, headers: { location: url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow' }, body: '' };
    }

    const skjol = await skjolListi(r);
    if (p.csv) {
      await skrifaTolu(r, { skodad_at: new Date().toISOString() });
      return { statusCode: 200, body: D.csv(skjol), headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow',
        'content-disposition': 'attachment; filename="Fylgiskjol_' + r.felag + '_' + r.fra + '_' + r.til + '.csv"' } };
    }
    await skrifaTolu(r, { skodanir: (r.skodanir || 0) + 1, skodad_at: new Date().toISOString() });
    return SVAR(200, { felag: D.FELOG[r.felag], kt: D.KT[r.felag], fra: r.fra, til: r.til, rennur_ut: r.rennur_ut, heiti: r.heiti, skjol });
  } catch (e) {
    return SVAR(500, { error: 'Villa við að sækja skjölin. Reyndu aftur eftir smá stund.' });   // innri villutexti fer aldrei til ókunnugs
  }
};

// ── Vörður: opin af ásetningi aðeins með tóka í réttu sniði; tókinn sjálfur er sannprófaður hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-bokari', opidEf: (e) => D.erToki(((e && e.queryStringParameters) || {}).t) }); }
