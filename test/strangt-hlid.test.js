// STRANGT HLIÐ (_vord.js { krefst }) — föll sem skrifa hafna óauðkenndum þótt vörðurinn sé á skráningarstigi.
//   1. án köku/tóka → 401 og ekkert kall á Google;
//   2. með köku eða tóka → eins og áður; -background tvíburarnir (bein köll um _innra) eins og áður;
//   3. köll luna-bridge haldast óbreytt;
//   4. Drive-auðkenni sannreynd áður en þau fara í Google-slóð.
// Keyrsla: node --test test/strangt-hlid.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
process.env.HUB_VORD_FRESTUR_MS = '500';
process.env.DKPLUS_API_KEY = 'gervi';
process.env.RESEND_API_KEY = 'gervi';   // gervilykill; netið er allt hermt, ekkert er sent
delete process.env.HUB_STAFF_PASSWORD;
delete process.env.HUB_VORD_STIG;
delete process.env.URL;

const LEYND = 'prufuleyndarmal-strangt-0123456789';
const PW = '2026-11-01T00:00:00+00:00';
const NOTENDUR = {
  1: { id: 1, nafn: 'Prufa Stjóri', notandanafn: 'ps', rola: 'Admin', virkur: true },
  2: { id: 2, nafn: 'Prufa Starfs', notandanafn: 'pst', rola: 'Starfsmaður', virkur: true },
};
let UT = [], LOG = [], DB_NIDRI = false, DB_HIK = 0;   // UT: allt sem fer til Google eða eigin falla
const ok = (j) => ({ ok: true, status: 200, headers: new Headers(), json: async () => j, text: async () => JSON.stringify(j), arrayBuffer: async () => new ArrayBuffer(0) });
const nidri = { ok: false, status: 500, json: async () => ({}), text: async () => '' };
globalThis.fetch = async (input, init = {}) => {
  const url = String(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.startsWith('https://x.test/rest/v1/')) {
    const p = url.slice('https://x.test/rest/v1/'.length);
    if (p.startsWith('agent_logs')) { LOG.push(JSON.parse(init.body)); return ok([]); }
    if (DB_NIDRI) return nidri;
    if (DB_HIK && p.startsWith('hub_adgangar_stilling')) { DB_HIK--; return nidri; }
    if (p.startsWith('hub_adgangar_stilling')) return ok([{ session_secret: LEYND, pw_changed_at: PW }]);
    if (p.startsWith('hub_adgangar?id=eq.')) { const n = NOTENDUR[Number(p.match(/id=eq\.(\d+)/)[1])]; return ok(n ? [n] : []); }
    if (p.startsWith('google_oauth')) return ok([{ id: 1, user_email: 'prufa@eldklar.is', refresh_token: 'r', access_token: 'a', expires_at: new Date(Date.now() + 3600e3).toISOString() }]);
    return ok([]);
  }
  UT.push({ url, method: init.method || 'GET', toki: new Headers(init.headers || {}).get('x-hub-toki') });
  if (url.includes('gmail.googleapis.com')) return ok({ labels: [], messages: [] });
  if (url.includes('/drive/v3/files?')) return ok({ files: [{ id: 'abc', name: 'a.pdf' }] });
  if (url.includes('/drive/v3/files/')) return ok({ id: 'abc', name: 'a.pdf', mimeType: 'application/pdf' });
  return ok({});
};

// mailparser er ekki alltaf til í vinnutrénu; hliðsprófið þarf hann ekki.
const Module = require('node:module');
const hlada = Module._load;
Module._load = function (nafn, ...rest) { return nafn === 'mailparser' ? { simpleParser: async () => ({}) } : hlada.call(this, nafn, ...rest); };

const DIR = '../netlify/functions/';
const V = require(DIR + '_vord');
const fall = (n) => require(DIR + n);

function kaka(uid) {
  const gogn = Buffer.from(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + 3600, v: PW })).toString('base64url');
  return 'hub_user=' + encodeURIComponent(gogn + '.' + crypto.createHmac('sha256', LEYND).update(gogn).digest('base64url'));
}
function toki() {
  const m = Math.floor(Date.now() / 60000);
  return m + '.' + crypto.createHmac('sha256', LEYND).update('hub-api|' + m).digest('hex');
}
const ev = (o = {}) => ({ httpMethod: 'GET', headers: {}, queryStringParameters: {}, ...o });
const nytt = () => { UT = []; LOG = []; DB_NIDRI = false; DB_HIK = 0; V._endurstilla(); };
const villa = (r) => { try { return JSON.parse(r.body).error; } catch (_) { return null; } };
const prof = (nafn, f) => test(nafn, async () => { nytt(); await f(); });

const STRONG = ['gmail-ingest', 'gmail-vidhengi-background', 'ms-ingest', 'ms-ingest-background', 'allt-sheet', 'sheet-create', 'mbox-extract-pdfs', 'mbox-extract-pdfs-background', 'dkplus-customer', 'email-send', 'krofu-yfirlit-bru'];

prof('án innskráningar → 401 á öllum ströngu föllunum og ekkert fer út', async () => {
  for (const n of STRONG) {
    for (const httpMethod of ['GET', 'POST']) {
      const r = await fall(n).handler(ev({ httpMethod, body: '{}', queryStringParameters: { days: '3', vidhengi: '1' } }));
      assert.equal(r.statusCode, 401, n + ' ' + httpMethod);
      assert.equal(villa(r), 'LOGIN_REQUIRED', n);
    }
  }
  assert.equal(UT.length, 0);
  assert.ok(LOG.some((l) => l.action === 'hafnad' && l.target === 'gmail-ingest'));
});

prof('fölsuð kaka eða rangur tóki → 401; náist ekki að staðfesta → 502, aldrei opið', async () => {
  const GI = fall('gmail-ingest');
  for (const headers of [{ cookie: 'hub_user=' + 'x'.repeat(40) + '.yyyy' }, { 'x-hub-toki': '123.abc' }]) {
    assert.equal((await GI.handler(ev({ headers }))).statusCode, 401);
  }
  V._endurstilla(); DB_NIDRI = true;
  assert.equal((await GI.handler(ev({ headers: { cookie: kaka(2) } }))).statusCode, 502);
  assert.equal(UT.length, 0);
});

prof('gmail-ingest með köku eða tóka → eins og áður (þurrkeyrsla skilar niðurstöðu)', async () => {
  for (const headers of [{ cookie: kaka(2) }, { 'x-hub-toki': toki() }]) {
    const r = await fall('gmail-ingest').handler(ev({ headers, queryStringParameters: { dry: '1', days: '3' } }));
    assert.equal(r.statusCode, 200, r.body);
    assert.equal(JSON.parse(r.body).dry, true);
  }
  assert.ok(UT.some((u) => u.url.includes('gmail.googleapis.com')));
});

prof('gmail-ingest: ?_hubtoki= (POST-leið appsins) og forspurn appsins virka áfram', async () => {
  const GI = fall('gmail-ingest');
  assert.equal((await GI.handler(ev({ queryStringParameters: { _hubtoki: toki(), dry: '1' } }))).statusCode, 200);
  const o = await GI.handler(ev({ httpMethod: 'OPTIONS', headers: { origin: 'https://slokkvitaeki.netlify.app', 'access-control-request-headers': 'x-hub-toki' } }));
  assert.equal(o.statusCode, 204);
  const h = await GI.handler(ev({ headers: { origin: 'https://slokkvitaeki.netlify.app' } }));
  assert.equal(h.headers['Access-Control-Allow-Origin'], 'https://slokkvitaeki.netlify.app', '401 sést í appinu');
});

prof('áætlaða innsogið (gmail-ingest-background) keyrir án auðkenningar um _innra, eins og áður', async () => {
  const r = await fall('gmail-ingest-background').handler();
  const j = JSON.parse(r.body);
  assert.equal(j.ok, true, r.body);
  assert.ok(j.ran.length >= 2);
});

prof('HUB_VORD_STIG=slokkt slekkur líka strangt hlið (neyðarrofi)', async () => {
  process.env.HUB_VORD_STIG = 'slokkt';
  try { assert.equal((await fall('sheet-create').handler(ev())).statusCode, 405); }
  finally { delete process.env.HUB_VORD_STIG; }
});

prof('dkplus-customer: aðeins Admin', async () => {
  const D = fall('dkplus-customer');
  assert.equal((await D.handler(ev({ headers: { cookie: kaka(2) } }))).statusCode, 403);
  assert.equal((await D.handler(ev({ headers: { 'x-hub-toki': toki() } }))).statusCode, 403);
  assert.equal((await D.handler(ev({ headers: { cookie: kaka(1) } }))).statusCode, 405, 'Admin nær í fallið (GET → 405 eins og áður)');
});

prof('mbox: innskráður ræsir, og innra kallið á -background ber tóka sem hleypir því inn', async () => {
  const r = await fall('mbox-extract-pdfs').handler(ev({ headers: { cookie: kaka(2) }, queryStringParameters: { fileId: 'abc', dry: '1' } }));
  assert.equal(r.statusCode, 202, r.body);
  await new Promise((res) => setTimeout(res, 50));
  const kall = UT.find((u) => u.url.endsWith('/mbox-extract-pdfs-background'));
  assert.ok(kall && kall.toki, 'innra kallið fékk tóka');
  const bg = await fall('mbox-extract-pdfs-background').handler(ev({ httpMethod: 'POST', headers: { 'x-hub-toki': kall.toki }, body: '{}' }));
  assert.equal(bg.statusCode, 400, 'komst inn (jobId vantar)');
});

prof('luna-bridge: möppulisti og niðurhal eftir auðkenni eins og áður', async () => {
  const l = await fall('drive-list').handler(ev({ queryStringParameters: { folder: '1GXs9fVXfl_nU2L8xBy_aDIKdiev8lgIt', limit: '1000' } }));
  assert.equal(l.statusCode, 200, l.body);
  assert.equal(JSON.parse(l.body).files.length, 1);
  const d = await fall('drive-download').handler(ev({ queryStringParameters: { id: '1ApVH4kzbZ4SmwXsLtFqUOn3hotSNECTk' } }));
  assert.equal(d.statusCode, 200, d.body);
});

prof('drive-list?q= krefst innskráningar; innskráður fær það sama og áður', async () => {
  const L = fall('drive-list');
  assert.equal((await L.handler(ev({ queryStringParameters: { q: 'trashed=false' } }))).statusCode, 401);
  assert.equal((await L.handler(ev({ queryStringParameters: { q: 'trashed=false', folder: 'abc' } }))).statusCode, 401);
  assert.equal(UT.length, 0);
  assert.equal((await L.handler(ev({ headers: { cookie: kaka(2) }, queryStringParameters: { q: 'trashed=false' } }))).statusCode, 200);
});

prof('gildi sem eru ekki Drive-auðkenni → 400 og ekkert fer til Google', async () => {
  for (const x of ['a/b', 'a?b', 'a#b', 'a b', "a'b", 'a\\b', '..']) {
    assert.equal((await fall('drive-download').handler(ev({ queryStringParameters: { id: x } }))).statusCode, 400, 'id ' + x);
    assert.equal((await fall('drive-list').handler(ev({ queryStringParameters: { folder: x } }))).statusCode, 400, 'folder ' + x);
  }
  assert.equal(UT.length, 0);
});

prof('_google: Google-slóð með punktalið stöðvast; venjulegar slóðir og aðrar hýsingar óbreyttar', async () => {
  fall('_google');
  for (const s of ['https://www.googleapis.com/drive/v3/files/../x', 'https://www.googleapis.com/drive/v3/files/%2e%2E/x?a=1', 'https://gmail.googleapis.com/gmail/v1/users/me/messages/..\\..\\x']) {
    await assert.rejects(() => fetch(s), /Ógilt auðkenni/, s);
  }
  assert.equal(UT.length, 0);
  for (const s of ['https://www.googleapis.com/drive/v3/files/abc?q=../x', "https://sheets.googleapis.com/v4/spreadsheets/abc/values/Sheet1!A1:append", 'https://example.test/a/../b']) {
    assert.equal((await fetch(s)).status, 200, s);
  }
  assert.equal(UT.length, 3);
});

const resend = () => UT.filter((u) => u.url.startsWith('https://api.resend.com/'));
const bref = JSON.stringify({ from: 'prufa@example.test', to: 'prufa@example.test', subject: 'próf', html: 'x' });

prof('email-send: óinnskráð beiðni sendir ekkert, líka með lykli í meginmáli', async () => {
  const r = await fall('email-send').handler(ev({ httpMethod: 'POST', body: JSON.stringify({ ...JSON.parse(bref), apiKey: 'x', attachments: [{ url: 'https://example.test/a.pdf' }] }) }));
  assert.equal(r.statusCode, 401);
  assert.equal(UT.length, 0);
});

prof('email-send: innskráður eða með tóka → eins og áður (Resend er hermt)', async () => {
  for (const headers of [{ cookie: kaka(2) }, { 'x-hub-toki': toki() }]) {
    const r = await fall('email-send').handler(ev({ httpMethod: 'POST', headers, body: bref }));
    assert.equal(r.statusCode, 200, r.body);
  }
  assert.equal(resend().length, 2);
});

prof('krofu-yfirlit-bru: köka eða tóki → eins og áður', async () => {
  for (const headers of [{ cookie: kaka(2) }, { 'x-hub-toki': toki() }]) {
    const r = await fall('krofu-yfirlit-bru').handler(ev({ headers }));
    assert.equal(r.statusCode, 200, r.body.slice(0, 200));
  }
});

prof('þjónar á sama vef (fjarmal-yfirlit, payday-reikningur-spegla-background) bera tóka sem krofu-yfirlit-bru tekur', async () => {
  await fall('fjarmal-yfirlit').handler(ev({ headers: { host: 'brunaholf.netlify.app' } }));
  await fall('payday-reikningur-spegla-background').handler();
  const koll = UT.filter((u) => u.url === 'https://brunaholf.netlify.app/api/krofu-yfirlit-bru');
  assert.equal(koll.length, 2);
  for (const k of koll) {
    assert.ok(k.toki, 'tóki á kallinu');
    assert.equal((await fall('krofu-yfirlit-bru').handler(ev({ headers: { 'x-hub-toki': k.toki } }))).statusCode, 200);
  }
});

prof('strangt hlið: eitt hik hjá grunninum fellir ekki innskráðan', async () => {
  V._gleymaStillingu();
  DB_HIK = 1;
  const r = await fall('krofu-yfirlit-bru').handler(ev({ headers: { cookie: kaka(2) } }));
  assert.equal(r.statusCode, 200, r.body.slice(0, 200));
  assert.equal(DB_HIK, 0);
});

prof('ms-ingest-background: vörður á meðan áætlun er óskráð, og aðeins þá', async () => {
  const toml = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'netlify.toml'), 'utf8');
  const aaetlad = /^\[functions\."ms-ingest-background"\]/m.test(toml);
  assert.equal(fall('ms-ingest-background').handler._vord === 'ms-ingest-background', !aaetlad);
});

prof('kröfuyfirlit og kerfiskort: 401 án innskráningar, inn með köku starfsmanns eða tóka', async () => {
  for (const n of ['krofur-yfirlit', 'kerfi-kort']) {
    for (const httpMethod of ['GET', 'POST']) {
      const r = await fall(n).handler(ev({ httpMethod, body: '{}' }));
      assert.equal(r.statusCode, 401, n + ' ' + httpMethod);
      assert.equal(villa(r), 'LOGIN_REQUIRED', n);
    }
    for (const headers of [{ cookie: kaka(2) }, { 'x-hub-toki': toki() }]) {
      const r = await fall(n).handler(ev({ headers }));
      assert.notEqual(r.statusCode, 401, n + ' með auðkenni');
    }
  }
});
