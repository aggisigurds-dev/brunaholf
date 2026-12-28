// Lives outside netlify/functions/ on purpose — see nlsh-section-map.test.js.
//
// /api/lotur (10.12.2026): „Lotur 7 d“ á Agentanetinu stóð í 60 þegar þær voru 75, því tölurnar voru reiknaðar úr
// þeim röðum sem fylgdu svarinu (limit=60), og 42 þeirra voru tómar keyrslur tímasettu Arnold-vaktarinnar.
//
// Keyrsla: node --test test/lotur-talning.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
delete process.env.HUB_STAFF_PASSWORD;

const nu = Date.now();
const rod = (i, o) => Object.assign({ session_id: 's' + i, last_at: new Date(nu - i * 1000).toISOString(), turns: 5,
  agents_called: ['framendi'], kennitolur: [], kunni_skrifad: 0, got: [], summary: 'Lagað.' }, o);
const RADIR = [];
for (let i = 0; i < 75; i++) RADIR.push(rod(i, i < 17 ? { kennitolur: ['400000-0000'] } : {}));
for (let i = 75; i < 117; i++) RADIR.push(rod(i, { turns: 1, summary: i % 2 ? 'Biðröð tóm' : 'Biðröð tóm.', agents_called: ['arnold'] }));
RADIR.push(rod(117, { turns: 9, summary: 'Biðröð tóm — en teikningin var kláruð', agents_called: ['arnold'] }));   // vann verk: telst

// þrjár lotur með ólokið minni fá lokun: tvær gildar og ein sem var notuð aftur eftir lokunina
RADIR[0].minni_lokad_at = new Date(nu + 60000).toISOString();
RADIR[1].minni_lokad_at = new Date(nu + 60000).toISOString();
RADIR[2].minni_lokad_at = new Date(nu - 3600000).toISOString();

global.fetch = async (url) => {
  const p = new URL(url).searchParams;
  const off = parseInt(p.get('offset') || '0', 10), lim = Math.min(parseInt(p.get('limit') || '1000', 10), 1000);
  const sida = RADIR.slice(off, off + lim);
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(sida)), text: async () => '' };
};

const { _innra: handler } = require('../netlify/functions/lotur.js');

test('tölurnar ná yfir allt tímabilið þótt aðeins `limit` raðir fylgi, og tómar vaktir eru taldar sér', async () => {
  const r = await handler({ httpMethod: 'GET', queryStringParameters: { days: '7', limit: '60' }, headers: {} });
  assert.equal(r.statusCode, 200, r.body);
  const j = JSON.parse(r.body);
  assert.equal(j.rows.length, 60);
  assert.equal(j.tolur.lotur, 76);
  assert.equal(j.tolur.tomar_vaktir, 42);
  assert.equal(j.tolur.med_kt, 17);
  assert.equal(j.tolur.olokid, 15, 'lokaðar telja ekki; lota sem var notuð aftur telur');
  assert.equal(j.rows[0].olokid, false);
  assert.equal(j.rows[2].olokid, true);
  assert.equal(j.agentar.framendi.lotur, 75);
  assert.equal(j.agentar.arnold.lotur, 1, 'aðeins vaktin sem vann verk');
  assert.ok(j.tolur.i_dag >= 0 && j.tolur.i_dag <= j.tolur.lotur);
});
