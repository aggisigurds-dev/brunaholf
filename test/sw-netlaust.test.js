// 25.12.2026 (verk 11536bfc): „Ekkert netsamband“-síðan í sw.js. Það sem má ALDREI bila: sw.js geymir ekkert og skilar svari netsins
// óbreyttu, svo enginn festist á gamalli útgáfu (39ba6001 og 78e4020c segja hvers vegna). Síðan birtist aðeins þegar síðuhleðsla bregst.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const KODI = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

function thradur({ fetch, addRoutes = true } = {}) {
  const hlust = {}, kall = { eytt: [], claim: 0, leidir: null };
  const banna = (n) => () => { throw new Error('sw.js má ekki nota caches.' + n); };
  const self = { addEventListener: (t, f) => { hlust[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => { kall.claim++; } }, registration: { navigationPreload: { enable: () => { throw new Error('forsókn tvöfaldar GET á föll og skrár'); } } } };
  const ctx = { self, URL, Promise, console, Response, fetch: fetch || (async () => { throw new TypeError('Failed to fetch'); }),
    caches: { keys: async () => ['gamalt'], delete: async (k) => { kall.eytt.push(k); return true; }, open: banna('open'), match: banna('match') } };
  vm.createContext(ctx); vm.runInContext(KODI, ctx);
  const keyra = async (t, e = {}) => { const bid = []; hlust[t]({ waitUntil: (p) => bid.push(p), ...(addRoutes ? { addRoutes: async (r) => { kall.leidir = r; } } : {}), ...e }); await Promise.all(bid); };
  const saekja = (url, r = {}) => { let svar; hlust.fetch({ request: { url: 'https://x.test' + url, method: 'GET', mode: 'navigate', destination: 'document', ...r }, respondWith: (p) => { svar = p; } }); return svar; };
  return { kall, keyra, saekja };
}

test('ekkert er geymt: Cache Storage er aðeins tæmt, aldrei opnað', async () => {
  assert.doesNotMatch(KODI, /caches\.(open|match)|\.put\(|\.addAll\(|indexedDB/);
  // Forsókn kveikt = tvær beiðnir á hvert fall, skrá og iframe sem er opnað beint (mælt 25.12.2026).
  assert.doesNotMatch(KODI, /navigationPreload\.enable|preloadResponse/);
  for (const addRoutes of [true, false]) {
    const t = thradur({ addRoutes }); await t.keyra('install'); await t.keyra('activate');
    assert.deepEqual(t.kall.eytt, ['gamalt']); assert.equal(t.kall.claim, 1);
  }
});

test('allt nema síðuhleðslur fer beint á netið', async () => {
  const t = thradur(); await t.keyra('install');
  assert.deepEqual(JSON.parse(JSON.stringify(t.kall.leidir)), ['cors', 'no-cors', 'same-origin'].map((requestMode) => ({ condition: { requestMode }, source: 'network' })));
  for (const [u, r] of [['/build.json', { mode: 'cors', destination: '' }], ['/js/a.js?v=1', { mode: 'no-cors', destination: 'script' }], ['/api/x', {}], ['/.netlify/functions/x', {}], ['/skjal.pdf', {}], ['/', { method: 'POST' }], ['/', { destination: 'iframe' }]]) {
    assert.equal(t.saekja(u, r), undefined, u + ' ' + JSON.stringify(r));
  }
});

test('með neti skilar síðuhleðsla SAMA svarhlut og netið gaf, líka villum þjónsins', async () => {
  for (const status of [200, 404, 500]) {
    const svar = new Response('app', { status }); let sott = 0;
    const t = thradur({ fetch: async () => { sott++; return svar; } });
    for (const u of ['/', '/pwa/', '/app/fjarmal/', '/gatt/', '/skoda.html']) assert.equal(await t.saekja(u), svar, u);
    assert.equal(sott, 5, 'ein beiðni á hverja síðuhleðslu');
  }
});

test('án nets birtist síðan: 503, no-store, á íslensku og án utanaðkomandi skráa', async () => {
  {
    const r = await thradur().saekja('/pwa/');
    assert.equal(r.status, 503); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.match(r.headers.get('content-type'), /text\/html/);
    const h = await r.text();
    assert.match(h, /<html lang="is">/); assert.match(h, /Ekkert netsamband/); assert.match(h, /Reyna aftur/);
    assert.doesNotMatch(h, /(?:src|href)=|url\(|@import/);
  }
});

// Skriftan á síðunni, keyrð með gerviklukku.
async function sidan({ svarar, onLine = false, geymsla = true }) {
  const h = await (await thradur().saekja('/')).text(); const js = h.match(/<script>([\s\S]*?)<\/script>/)[1];
  const st = { nu: 1e12, endur: 0, bidir: [], geymt: {} }; const stok = { stada: {}, titill: {}, aftur: { addEventListener: (_, f) => { stok.smella = f; } } }; const hl = {};
  const ctx = { navigator: { onLine }, location: { reload: () => { st.endur++; } }, addEventListener: (t, f) => { hl[t] = f; }, document: { hidden: false, getElementById: (i) => stok[i], addEventListener: (t, f) => { hl[t] = f; } },
    sessionStorage: geymsla ? { getItem: (k) => st.geymt[k] || null, setItem: (k, v) => { st.geymt[k] = v; } } : { getItem() { throw new Error('lokað'); }, setItem() { throw new Error('lokað'); } },
    Date: { now: () => st.nu }, JSON, Math, setTimeout: (f, ms) => { st.bidir.push([f, ms]); return st.bidir.length; }, clearTimeout: () => { st.bidir.length = 0; }, fetch: async (u, o) => { assert.match(u, /^\/build\.json\?t=/); assert.equal(o.cache, 'no-store'); if (!svarar()) throw new TypeError('net'); return {}; } };
  vm.createContext(ctx); const hlada = () => { st.bidir.length = 0; vm.runInContext(js, ctx); };
  const tif = async () => { const [f, ms] = st.bidir.pop(); st.nu += ms; f(); await new Promise((g) => setImmediate(g)); return ms; };
  hlada(); return { st, stok, hl, hlada, tif, ctx };
}

test('síðan reynir sjálf aftur og endurhleður aðeins þegar þjónninn svarar', async () => {
  let net = false; const s = await sidan({ svarar: () => net });
  assert.deepEqual([await s.tif(), await s.tif(), await s.tif(), await s.tif(), await s.tif()], [5000, 10000, 20000, 30000, 30000]); assert.equal(s.st.endur, 0);
  net = true; s.hl.online(); await new Promise((g) => setImmediate(g)); assert.equal(s.st.endur, 1);
});

test('endurhleðslulykkja er útilokuð: þrisvar á tveimur mínútum, svo aðeins takkinn', async () => {
  const s = await sidan({ svarar: () => true, onLine: true }); assert.equal(s.stok.titill.textContent, 'Næ ekki sambandi');
  for (let i = 0; i < 6; i++) { if (i) s.hlada(); await s.tif(); }
  assert.equal(s.st.endur, 3); assert.match(s.stok.stada.textContent, /Reyna aftur/);
  s.stok.smella(); assert.equal(s.st.endur, 4, 'takkinn virkar alltaf');
  s.st.nu += 121000; s.hlada(); await s.tif(); assert.equal(s.st.endur, 5, 'opnast aftur eftir tvær mínútur');
  const l = await sidan({ svarar: () => true, geymsla: false }); await l.tif(); assert.equal(l.st.endur, 0, 'án geymslu er engin sjálfvirk endurhleðsla');
});
