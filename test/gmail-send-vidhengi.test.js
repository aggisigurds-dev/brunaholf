// gmail-send: óleyst viðhengi STÖÐVA sendinguna (422 ATTACHMENTS_FAILED) og enginn póstur fer til Gmail.
// Allt netið er hermt, svo ekkert er sent. Kemur í stað lifandi prófsendingar.
// Keyrsla: node --test test/gmail-send-vidhengi.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

const LEYND = 'prufuleyndarmal-vidhengi-0123456789';
let SENT = [], VANDAMAL = [], ANNAD = [], STOR = [], ofStort = false;
const svar = (status, j, buf) => ({
  ok: status >= 200 && status < 300, status, headers: new Headers(), json: async () => j,
  text: async () => JSON.stringify(j), arrayBuffer: async () => buf || new ArrayBuffer(0),
});
globalThis.fetch = async (input, init = {}) => {
  const url = String(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.startsWith('https://x.test/rest/v1/')) {
    const p = url.slice('https://x.test/rest/v1/'.length);
    if (p.startsWith('hub_adgangar_stilling')) return svar(200, [{ session_secret: LEYND, pw_changed_at: '2026-11-01T00:00:00+00:00' }]);
    if (p.startsWith('google_oauth')) return svar(200, [{ id: 1, user_email: 'prufa@example.test', refresh_token: 'r', access_token: 'a', expires_at: new Date(Date.now() + 3600e3).toISOString() }]);
    if (p.startsWith('app_problems')) { VANDAMAL.push(JSON.parse(init.body)[0]); return svar(201, {}); }
    return svar(200, []);
  }
  if (url.startsWith('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=multipart')) { STOR.push({ h: init.headers, b: init.body }); return svar(200, { id: 'm2', threadId: 't2' }); }
  if (ofStort && url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages/send')) return svar(413, { error: { code: 413, message: 'Request Entity Too Large' } });
  if (url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages/send')) { SENT.push(JSON.parse(init.body)); return svar(200, { id: 'm1', threadId: 't1' }); }
  if (url.includes('/drive/v3/files/finnst?')) return svar(200, {}, new TextEncoder().encode('%PDF-1.4 prufa').buffer);
  if (url.includes('/drive/v3/files/')) return svar(404, { error: 'notFound' });
  if (url === 'https://skrar.example.test/daud.pdf') return svar(404, {});
  ANNAD.push(url);
  return svar(500, {});
};

const { handler } = require('../netlify/functions/gmail-send');

const toki = () => {
  const m = Math.floor(Date.now() / 60000);
  return m + '.' + crypto.createHmac('sha256', LEYND).update('postur-senda|' + m).digest('hex');
};
async function senda(attachments, aukalega = {}) {
  SENT = []; VANDAMAL = []; ANNAD = []; STOR = [];
  const r = await handler({
    httpMethod: 'POST', headers: { 'x-postur-toki': toki() }, queryStringParameters: {},
    body: JSON.stringify({ account: 'prufa@example.test', to: ['vidtakandi@example.test'], subject: 'Prufa', html: '<p>prufa</p>', attachments, ...aukalega }),
  });
  return { status: r.statusCode, body: JSON.parse(r.body) };
}

test('ógilt driveId → 422 ATTACHMENTS_FAILED, ekkert sent, bilunin skráð', async () => {
  const r = await senda([{ filename: 'reikningur.pdf', driveId: 'ekkitil' }]);
  assert.equal(r.status, 422);
  assert.equal(r.body.error, 'ATTACHMENTS_FAILED');
  assert.equal(r.body.requested, 1);
  assert.equal(r.body.resolved, 0);
  assert.match(r.body.warnings.join(' '), /Drive HTTP 404/);
  assert.equal(SENT.length, 0);
  assert.equal(VANDAMAL.length, 1);
  assert.equal(VANDAMAL[0].kind, 'attachments_failed');
  assert.deepEqual(ANNAD, []);
});

test('dauð slóð, tómt innihald og óþekkt snið → 422 og ekkert sent', async () => {
  for (const a of [{ filename: 'a.pdf', url: 'https://skrar.example.test/daud.pdf' }, { filename: 'b.pdf', content: '' }, { filename: 'c.pdf', path: 'x/y' }]) {
    const r = await senda([a]);
    assert.equal(r.status, 422, JSON.stringify(a));
    assert.ok(r.body.warnings.length > 0, 'ástæða fylgir: ' + JSON.stringify(a));
    assert.equal(SENT.length, 0);
  }
});

test('eitt gott og eitt óleyst → 422; allowPartial sem strengur slekkur ekki á vörninni', async () => {
  const bedid = [{ filename: 'gott.pdf', driveId: 'finnst' }, { filename: 'vont.pdf', driveId: 'ekkitil' }];
  for (const aukalega of [{}, { allowPartial: 'nei' }]) {
    const r = await senda(bedid, aukalega);
    assert.equal(r.status, 422);
    assert.equal(r.body.resolved, 1);
    assert.equal(SENT.length, 0);
  }
});

test('leyst viðhengi fara í gegn: nákvæmlega ein (hermd) sending', async () => {
  const r = await senda([{ filename: 'gott.pdf', driveId: 'finnst' }, null]);
  assert.equal(r.status, 200);
  assert.equal(SENT.length, 1);
  assert.equal(VANDAMAL.length, 0);
});

test('Gmail segir póstinn of stóran fyrir venjulegu leiðina (413) → sami póstur fer einu sinni um upphleðsluleiðina', async () => {
  ofStort = true;
  try {
    const r = await senda([{ filename: 'stor.pdf', driveId: 'finnst' }]);
    assert.equal(r.status, 200);
    assert.equal(r.body.id, 'm2');
    assert.equal(STOR.length, 1);
    const mork = /multipart\/related; boundary="?([^"]+)"?/.exec(STOR[0].h['Content-Type'])[1];
    const hlutar = STOR[0].b.split('--' + mork);
    assert.equal(hlutar.length, 4);
    assert.match(hlutar[1], /application\/json/);
    assert.match(hlutar[2], /message\/rfc822[\s\S]*To: vidtakandi@example\.test[\s\S]*filename="stor\.pdf"/);
    assert.equal(hlutar[3].trim(), '--');
  } finally { ofStort = false; }
});

test('venjulegur póstur fer aldrei um upphleðsluleiðina, og aðrar villur ekki heldur', async () => {
  await senda([{ filename: 'gott.pdf', driveId: 'finnst' }]);
  assert.equal(SENT.length, 1);
  assert.equal(STOR.length, 0);
});
