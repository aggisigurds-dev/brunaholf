// „▶️ Hefja" → Verkefnavaktin (10.12.2026). Vaktin vinnur verk á tölvu Agnars.
// Það sem má ALDREI bila:
//   1. aðeins innskráður stjórnandi fær skrifað `vakt` (án köku 401, starfsmaður eða tóki 403, ekkert skrifað);
//   2. 'update'-aðgerðin getur ekki sett `vakt`, og hreinsar það þegar verk er opnað aftur / sleppt / klárað;
//   3. samþykkið bindur efnið (hash) — fast gildi sem hin tvö eintök fallsins bera sig líka við;
//   4. birting aðeins á verki í yfirferð með grein vaktarinnar.
// Keyrsla: node --test test/verkefnalisti-vakt.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

const LEYND = 'prufuleyndarmal-vakt-0123456789';
const PW = '2026-11-01T00:00:00+00:00';
const ID = '11111111-2222-3333-4444-555555555555';
const NOTENDUR = { 1: { id: 1, nafn: 'Prufa Stjóri', notandanafn: 'ps', rola: 'Admin', virkur: true },
  2: { id: 2, nafn: 'Prufa Starfs', notandanafn: 'pst', rola: 'Starfsmaður', virkur: true } };
let RADIR, SKRIF;
const nytt = (verk = {}) => {
  RADIR = { verkefnalisti: [Object.assign({ id: ID, title: 'Prófverk', description: 'Lýsing', feedback: null, vefur: 'slokkvitaeki',
    status: 'beidni', assigned_agent: null, request_image_url: null, request_image_urls: ['https://x.example/y.png'], vakt: null }, verk)],
  afgreidsla: [], automation_triggers: [] };
  SKRIF = [];
};
const svar = (j, status = 200) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j), headers: { get: () => '' } });
globalThis.fetch = async (input, init = {}) => {
  const p = String(input).replace('https://x.test/rest/v1/', '');
  const tafla = p.split('?')[0];
  const method = init.method || 'GET';
  if (tafla === 'hub_adgangar_stilling') return svar([{ session_secret: LEYND, pw_changed_at: PW }]);
  if (tafla === 'hub_adgangar') return svar([NOTENDUR[Number(p.match(/id=eq\.(\d+)/)[1])]].filter(Boolean));
  if (tafla === 'agent_logs') return svar([]);
  if (method === 'GET') return svar(RADIR[tafla] || []);
  const body = JSON.parse(init.body);
  SKRIF.push({ tafla, method, body });
  if (method === 'PATCH') return svar((RADIR[tafla] || []).map((r) => Object.assign(r, body)));
  return svar([body]);
};

const F = require('../netlify/functions/verkefnalisti');
const VAKT = require('../netlify/functions/_vakt');
const V = require('../netlify/functions/_vord');

function kaka(uid) {
  const gogn = Buffer.from(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + 3600, v: PW })).toString('base64url');
  return 'hub_user=' + gogn + '.' + crypto.createHmac('sha256', LEYND).update(gogn).digest('base64url');
}
const kall = async (body, headers = {}) => {
  const r = await F.handler({ httpMethod: 'POST', headers, queryStringParameters: {}, body: JSON.stringify(body) });
  return { status: r.statusCode, body: JSON.parse(r.body) };
};
const stjori = { cookie: kaka(1) };

test('fast hash-gildi (sama og í slokkvitaeki og luna-bridge)', () => {
  assert.equal(VAKT.efnisHash({ title: 'Prófverk', description: 'Lýsing', feedback: null, vefur: 'slokkvitaeki', request_image_urls: ['https://x.example/y.png'] }),
    'db52ed7f0efe2691dc9f2024200fdfe9099330a3fbaaa993791fbdc4a9e37e08');
});

test('án innskráningar: 401 og ekkert skrifað, í öllum þremur aðgerðunum', async () => {
  for (const action of ['hefja', 'haetta', 'samthykkja_vakt']) {
    nytt();
    const r = await kall({ action, id: ID });
    assert.equal(r.status, 401, action);
    assert.equal(r.body.innskraning, true);
    assert.equal(SKRIF.length, 0, action + ' skrifaði');
  }
});

test('starfsmaður og tóki: 403, ekkert skrifað', async () => {
  nytt();
  assert.equal((await kall({ action: 'hefja', id: ID }, { cookie: kaka(2) })).status, 403);
  assert.equal((await kall({ action: 'hefja', id: ID }, { 'x-hub-toki': await V.myntaToki() })).status, 403);
  assert.equal(SKRIF.length, 0);
});

test('stjórnandi: Hefja setur verkið í biðröð vaktarinnar með samþykki bundnu efninu', async () => {
  nytt();
  const r = await kall({ action: 'hefja', id: ID }, stjori);
  assert.equal(r.status, 200);
  const s = SKRIF.find((x) => x.tafla === 'verkefnalisti').body;
  assert.equal(s.status, 'beidni');
  assert.equal(s.assigned_agent, 'vakt');
  assert.equal(s.vakt.af, 'Prufa');
  assert.equal(s.vakt.hash, VAKT.efnisHash(RADIR.verkefnalisti[0]));
});

test('verk án ákveðins vefs: spurt um vef; valinn vefur fer í hash-ið', async () => {
  nytt({ vefur: 'sameiginlegt' });
  const r = await kall({ action: 'hefja', id: ID }, stjori);
  assert.equal(r.status, 400);
  assert.equal(r.body.veljaVef, true);
  assert.equal(SKRIF.length, 0);
  const r2 = await kall({ action: 'hefja', id: ID, vefur: 'brunaholf' }, stjori);
  assert.equal(r2.status, 200);
  assert.equal(SKRIF[0].body.vefur, 'brunaholf');
  assert.equal(SKRIF[0].body.vakt.hash, VAKT.efnisHash(RADIR.verkefnalisti[0]));
});

test('update-aðgerðin getur ekki sett samþykki, og hreinsar það við beidni/sleppt/klarad', async () => {
  nytt();
  await kall({ action: 'update', id: ID, vakt: { hash: 'falsað' }, assigned_agent: 'vakt' });
  assert.ok(!('vakt' in SKRIF[0].body), 'vakt má aldrei koma úr beiðninni');
  for (const status of ['beidni', 'sleppt', 'klarad']) {
    nytt({ vakt: { hash: 'h' } });
    await kall({ action: 'update', id: ID, status });
    assert.equal(SKRIF[0].body.vakt, null, status);
  }
  nytt({ vakt: { hash: 'h', grein: 'vakt/abc' } });
  await kall({ action: 'update', id: ID, status: 'i_yfirferd', claude_notes: 'x' });
  assert.ok(!('vakt' in SKRIF[0].body), 'yfirferð heldur greininni');
});

test('samþykkja og birta: aðeins verk í yfirferð með grein vaktarinnar', async () => {
  for (const verk of [{ status: 'beidni', vakt: { grein: 'vakt/abc' } }, { status: 'i_yfirferd', vakt: null }, { status: 'i_yfirferd', vakt: { grein: 'master' } }]) {
    nytt(verk);
    assert.equal((await kall({ action: 'samthykkja_vakt', id: ID }, stjori)).status, 409);
    assert.equal(SKRIF.length, 0);
  }
  nytt({ status: 'i_yfirferd', assigned_agent: 'vakt', vakt: { hash: 'h', grein: 'vakt/abc123' } });
  assert.equal((await kall({ action: 'samthykkja_vakt', id: ID }, stjori)).status, 200);
  const verk = SKRIF.find((x) => x.tafla === 'verkefnalisti').body;
  assert.equal(verk.vakt.sameina.grein, 'vakt/abc123', 'samþykkið skrást áður en beiðnin fer');
  const trig = SKRIF.find((x) => x.tafla === 'automation_triggers').body;
  assert.equal(trig.workflow, 'verkefna-sameina');
  assert.deepEqual(trig.gogn, { verk_id: ID, grein: 'vakt/abc123', vefur: 'slokkvitaeki', afgreidsla_id: null });
  assert.ok(SKRIF.findIndex((x) => x.tafla === 'verkefnalisti') < SKRIF.findIndex((x) => x.tafla === 'automation_triggers'));
});
