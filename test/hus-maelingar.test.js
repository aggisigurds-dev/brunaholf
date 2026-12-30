// Rýmismælingar húsa: samtölur, vanskráning, vistun og hliðið. Netið er hermt, gögnin tilbúin.
const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

const H = require('../netlify/functions/_hus-maelingar');

const ID = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const rad = (n, haed, rymi, m2, flokkur = 'nytanlegt') => ({ id: ID(n), heimilisfang: 'Prófgata 1', landnr: '000', haed, rymi, m2, flokkur });
let DB;
const upphaf = () => [rad(1, 'kjallari', 'Geymsla', 30), rad(2, 'kjallari', 'Herbergi', 20), rad(3, 'kjallari', 'SAMTALS', 50), rad(4, 'kjallari', 'SKRAD', 40, 'skrad_ytra'),
  rad(5, '1_haed', 'Stofa', 80), rad(6, '1_haed', 'SKRAD', 100, 'skrad_ytra'), rad(7, 'bilskur', 'SAMTALS', 20, 'aaetlad'), rad(8, 'bilskur', 'SKRAD', 25, 'skrad_ytra')];

globalThis.fetch = async (input, init = {}) => {
  const url = decodeURIComponent(String(input));
  const svar = (j) => ({ ok: true, status: 200, headers: new Headers(), json: async () => j, text: async () => (j == null ? '' : JSON.stringify(j)) });
  if (!url.startsWith('https://x.test/rest/v1/hus_maelingar')) return svar([]);
  const id = (url.match(/id=eq\.([0-9a-f-]+)/) || [])[1], haed = (url.match(/haed=eq\.([^&]+)/) || [])[1];
  const m = init.method || 'GET';
  if (m === 'GET') return svar(id ? DB.filter((r) => r.id === id) : haed ? DB.filter((r) => r.haed === haed) : DB);
  if (m === 'PATCH') { const r = DB.find((x) => x.id === id); if (r) Object.assign(r, JSON.parse(init.body)); return svar(r ? [{ ...r }] : []); }
  if (m === 'DELETE') { const i = DB.findIndex((x) => x.id === id); return svar(i < 0 ? [] : DB.splice(i, 1)); }
  const ny = { id: ID(99), ...JSON.parse(init.body) }; DB.push(ny); return svar([{ ...ny }]);
};

const F = require('../netlify/functions/hus-maelingar');
const post = async (body) => { const r = await F._innra({ httpMethod: 'POST', body: JSON.stringify(body) }); return { status: r.statusCode, body: JSON.parse(r.body) }; };

test('samtölur og vanskráning: mælt stærra en skráð er flaggað, áætlaður bílskúr notar SAMTALS-röðina', () => {
  const [h] = H.husin(upphaf());
  assert.deepEqual(h.haedir.map((x) => [x.haed, x.maelt, x.skrad_m2, x.vanskrad]), [['kjallari', 50, 40, true], ['1_haed', 80, 100, false], ['bilskur', 20, 25, false]]);
  assert.equal(h.haedir[2].aaetlad, true);
  assert.deepEqual([h.maelt, h.skrad, h.hlutfall], [150, 165, 90.9]);
  assert.deepEqual(h.vanskradar, ['kjallari']);
});

test('vistun er aldrei stöðvuð og komma er tekin sem tugabrot', () => {
  assert.deepEqual(H.reitir({ rymi: null, m2: '12,5', flokkur: 'bull' }), { rymi: '', m2: 12.5, flokkur: 'nytanlegt' });
  assert.equal(H.reitir({ m2: '' }).m2, 0);
  assert.equal(H.reitir({ m2: 'abc' }).m2, 0);
});

test('breyting, eyðing og endurheimt halda SAMTALS-röð hæðarinnar réttri', async () => {
  DB = upphaf();
  const samt = () => DB.find((r) => r.id === ID(3)).m2;
  assert.equal((await post({ action: 'vista', id: ID(1), m2: '35' })).status, 200);
  assert.equal(samt(), 55);
  const e = await post({ action: 'eyda', id: ID(2) });
  assert.equal(e.body.rad.rymi, 'Herbergi');
  assert.equal(samt(), 35);
  await post({ action: 'endurheimta', rad: e.body.rad });
  assert.equal(samt(), 55);
  assert.equal(DB.find((r) => r.id === ID(2)).rymi, 'Herbergi');
});

test('sjálfstæð SAMTALS-tala (áætluð eða mæld án rýma) lifir af nýtt rými, breytingu og eyðingu', async () => {
  for (const flokkur of ['aaetlad', 'nytanlegt']) {
    DB = upphaf();
    DB.find((r) => r.id === ID(7)).flokkur = flokkur;
    const bilskur = () => H.husin(DB)[0].haedir.find((x) => x.haed === 'bilskur');
    const samt = () => DB.find((r) => r.id === ID(7)).m2;
    const ny = await post({ action: 'nytt', heimilisfang: 'Prófgata 1', haed: 'bilskur', rymi: '', m2: 0 });
    assert.deepEqual([samt(), bilskur().maelt, bilskur().ur_samtals], [20, 20, true], flokkur);
    await post({ action: 'vista', id: ny.body.rad.id, m2: '5' });
    assert.deepEqual([samt(), bilskur().maelt], [20, 5], flokkur);
    await post({ action: 'eyda', id: ny.body.rad.id });
    assert.deepEqual([samt(), bilskur().maelt], [20, 20], flokkur);
  }
});

test('óinnskráður fær 401 og ekkert er skrifað', async () => {
  DB = upphaf();
  const r = await F.handler({ httpMethod: 'POST', headers: {}, queryStringParameters: {}, body: JSON.stringify({ action: 'eyda', id: ID(1) }) });
  assert.equal(r.statusCode, 401);
  assert.equal(DB.length, 8);
});
