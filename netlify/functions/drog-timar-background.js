// drog-timar-background.js — áætlaði tvíburinn (14.10.2026). Netlify svarar HTTP á áætluð föll með 403, svo
// áætlunin situr hér en ekki á drog-timar sjálfu (sjá viðvörunina í netlify.toml). Keyrir 10 mín eftir
// timavera-pull-background svo nýjustu færslurnar séu komnar inn áður en drögin eru fyllt.

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const { keyra } = require('./drog-timar');
const { keyraGata } = require('./_gata-drog');

exports.handler = async () => {
  const hafid = new Date().toISOString();
  let ut = null, villa = null;
  try { ut = await keyra({ dry: false }); }
  catch (e) { villa = String(e.message || e); }
  // Heklureitur (04.12.2026): ósend gata-drög fylgja Ajour. Keyrir líka þótt Tímaveru-hlutinn bregðist.
  let gata = null, gataVilla = null;
  try { gata = await keyraGata({ dry: false }); }
  catch (e) { gataVilla = String(e.message || e); }
  const gataLinur = gata ? gata.linur.filter(l => l.villa || l.stofnad || l.total_adur != null).map(l => l.villa ? `✗ ${[l.ws, l.m].filter(Boolean).join(' ')}: ${String(l.villa).slice(0, 160)}` : `${l.stofnad ? '＋ ' : ''}${l.ws} ${l.m} ${l.stofnad ? '' : l.got_adur + ' → '}${l.got} göt → ${Math.round(l.total).toLocaleString('is-IS')} kr`) : [];
  const gataTexti = gataVilla ? ` · göt: villa ${gataVilla.slice(0, 160)}` : gata ? ` · göt: ${gata.stofnud} stofnuð, ${gata.uppfaerd} uppfærð, ${gata.obreytt} óbreytt, ${gata.sleppt} sleppt, ${gata.villur} villur${gataLinur.length ? ' — ' + gataLinur.join('; ') : ''}` : '';
  console.log('[drog-timar-background] göt', gataVilla || JSON.stringify(gata));
  const breytt = ut ? ut.linur.filter(l => l.delta != null && !l.villa).map(l => `${l.ws} ${l.m} ${l.delta > 0 ? '+' : ''}${l.delta} klst → ${Math.round(l.total).toLocaleString('is-IS')} kr`) : [];
  // 15.11.2026: drög sem starfið STOFNAÐI (áfangi 0) — sjást í Sjálfvirkni-spjaldinu svo Agnar viti hvaðan þau komu.
  const stofnud = ut ? (ut.stofnun || []).filter(l => l.stofnad).map(l => `＋ ${l.ws} ${l.m} ${l.klst} klst → ${Math.round(l.total).toLocaleString('is-IS')} kr (${l.greidandi})`) : [];
  // Villur (stofnun eða uppfærsla) fara líka í detail — annars stæði „1 villur" án þess að nokkur sæi hver (yfirferð Lisbeth 15.11).
  const villuLinur = ut ? [...(ut.stofnun || []), ...(ut.linur || [])].filter(l => l.villa).map(l => `✗ ${[l.ws, l.m].filter(Boolean).join(' ')}: ${String(l.villa).slice(0, 160)}`) : [];
  console.log('[drog-timar-background]', villa || JSON.stringify({ stofnud: ut.stofnud, skodud: ut.skodud, uppfaerd: ut.uppfaerd, obreytt: ut.obreytt, sleppt: ut.sleppt, villur: ut.villur, breytt, stofnudLinur: stofnud, villuLinur }));
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/automation_runs`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        job_name: 'drog-timar', status: villa || (ut && ut.villur) || gataVilla || (gata && gata.villur) ? 'error' : 'ok', source: 'netlify',
        started_at: hafid, finished_at: new Date().toISOString(),
        detail: (villa ? villa : `${ut.stofnud || 0} drög stofnuð · ${ut.uppfaerd} uppfærð · ${ut.obreytt} óbreytt · ${ut.sleppt} sleppt · ${ut.villur} villur` + ((stofnud.length || breytt.length || villuLinur.length) ? ' — ' + [...stofnud, ...villuLinur, ...breytt].join('; ') : '')) + gataTexti,
      }),
    });
  } catch (_) {}
  return { statusCode: villa ? 500 : 200, body: JSON.stringify(ut || { villa }) };
};
