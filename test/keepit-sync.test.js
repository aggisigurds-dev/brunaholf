// Próf: Keepit-spjöld fylgja innskráðum notanda milli tækja og ekkert tapast (16.12.2026, Verkefnalisti 8d0cbdfa).
// Keyrsla: node --test test/keepit-sync.test.js
//
// „Tæki" = eigið localStorage og spjaldasafn sem keyrir js/keepit-sync.js gegn ALVÖRU falli app-state og alvöru
// innskráningarathugun (_vord.js, undirrituð kaka), með hermdum gagnagrunni. Ekkert fer á netið.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const ROT = path.join(__dirname, '..');
process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

const LEYND = 'prufuleyndarmal-keepit-0123456789';
const PW = '2026-11-01T00:00:00+00:00';
const NOTENDUR = { 1: 'Anna Prófun', 2: 'Bjarni Prófun' };
let KV = {};
const svar = (j, status = 200) => ({ ok: status < 300, status, json: async () => j, text: async () => (j === null ? '' : JSON.stringify(j)) });
const afrit = (v) => JSON.parse(JSON.stringify(v));
globalThis.fetch = async (input, init = {}) => {
  const url = String(input), m = init.method || 'GET';
  if (url.includes('hub_adgangar_stilling')) return svar([{ session_secret: LEYND, pw_changed_at: PW }]);
  const nm = /hub_adgangar\?id=eq\.(\d+)/.exec(url);
  if (nm) return svar(NOTENDUR[nm[1]] ? [{ id: +nm[1], nafn: NOTENDUR[nm[1]], notandanafn: 'p', rola: 'Starfsmaður', virkur: true }] : []);
  if (url.includes('/rest/v1/app_kv?on_conflict=key') && m === 'POST') { const b = JSON.parse(init.body); KV[b.key] = b.value; return svar(null, 201); }
  let t = /app_kv\?key=like\.([^&*]+)\*/.exec(url);
  if (t) { const fyrst = decodeURIComponent(t[1]); return svar(Object.keys(KV).filter((k) => k.startsWith(fyrst)).sort().map((k) => ({ key: k, ts: KV[k].ts, eytt: KV[k].eytt }))); }
  t = /app_kv\?key=in\.\(([^)]*)\)/.exec(url);
  if (t) { const lyklar = t[1].split(',').map((x) => decodeURIComponent(x).replace(/^"|"$/g, '')); return svar(lyklar.filter((k) => KV[k]).map((k) => ({ key: k, value: afrit(KV[k]) }))); }
  t = /app_kv\?key=eq\.([^&]+)/.exec(url);
  if (t) { const k = decodeURIComponent(t[1]); return svar(KV[k] ? [{ value: afrit(KV[k]) }] : []); }
  return svar([]);
};

const AS = require(path.join(ROT, 'netlify', 'functions', 'app-state'));
const SYNC = fs.readFileSync(path.join(ROT, 'js', 'keepit-sync.js'), 'utf8');

function kaka(uid) {
  const gogn = Buffer.from(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + 3600, v: PW })).toString('base64url');
  return 'hub_user=' + gogn + '.' + crypto.createHmac('sha256', LEYND).update(gogn).digest('base64url');
}
const kall = async (uid, method, { q = {}, body } = {}) => {
  const r = await AS.handler({ httpMethod: method, headers: uid ? { cookie: kaka(uid) } : {}, queryStringParameters: q, body: body && JSON.stringify(body) });
  return { status: r.statusCode, j: JSON.parse(r.body || '{}') };
};

let klukka = Date.now();
class Klukka extends Date { static now() { return ++klukka; } }
const SJALFGEFID = { settings: { cols: 4 }, knownTags: [], savedViews: [], dark: false, sort: 'created-desc' };

function taeki(uid = 1, ls = {}, cards = []) {
  const t = { uid, ls, state: { cards, ui: afrit(SJALFGEFID) }, stada: '' };
  const el = { set textContent(v) { t.stada = v; } };
  const ctx = {
    console, Promise, JSON, Math, Date: Klukka, String, Number, Object, Array, Error,
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } },
    window: { addEventListener() {} }, document: { addEventListener() {}, getElementById: () => el, visibilityState: 'visible' },
    setTimeout: () => 1, clearTimeout: () => {},
    fetch: async (url, init = {}) => {
      const u = new URL(url, 'https://brunaholf.test');
      const r = await kall(t.uid, init.method || 'GET', { q: Object.fromEntries(u.searchParams), body: init.body && JSON.parse(init.body) });
      return svar(r.j, r.status);
    },
  };
  vm.runInNewContext(SYNC, ctx);
  t.sync = ctx.window.KeepitSync;
  t.byrja = () => t.sync.byrja({ state: () => t.state, sjalfgefid: SJALFGEFID, teikna: () => {} });
  t.titlar = () => t.state.cards.map((c) => c.title).sort();
  return t;
}
const spjald = (id, title) => ({ id, type: 'note', title, body: '', images: [], updated_at: '2026-01-01 10:00' });

test('spjald úr öðru tæki birtist í hinu; breyting og eyðing fylgja', async () => {
  KV = {};
  const a = taeki(1, {}, [spjald('k_aaaa1', 'í símanum')]), b = taeki(1);
  await a.byrja(); await b.byrja();
  assert.deepEqual(b.titlar(), ['í símanum']);
  assert.match(b.stada, /samstillt/);
  b.state.cards[0].title = 'breytt í tölvunni';
  await b.sync.samstilla(); await a.sync.samstilla();
  assert.deepEqual(a.titlar(), ['breytt í tölvunni']);
  a.state.cards = []; a.sync.eytt(['k_aaaa1']);
  await a.sync.samstilla(); await b.sync.samstilla();
  assert.deepEqual(b.titlar(), []);
  assert.equal(KV['keepit:1:k_aaaa1'].eytt, true);
  assert.equal(KV['keepit:1:k_aaaa1'].card.title, 'breytt í tölvunni', 'innihaldið stendur á þjóninum');
});

test('spjald sem vantar án þess að vera eytt er sótt aftur, aldrei eytt á þjóni', async () => {
  KV = {};
  const a = taeki(1, {}, [spjald('k_bbbb1', 'x')]);
  await a.byrja();
  a.state.cards = [];                                   // t.d. vistun í tækinu sem tókst ekki
  delete a.ls['keepit:sync'];
  const a2 = taeki(1, a.ls, []);
  await a2.byrja();
  assert.deepEqual(a2.titlar(), ['x']);
  assert.equal(KV['keepit:1:k_bbbb1'].eytt, false);
});

test('sama spjaldi breytt á báðum: báðar útgáfur verða til', async () => {
  KV = {};
  const a = taeki(1, {}, [spjald('k_cccc1', 'upphaf')]), b = taeki(1);
  await a.byrja(); await b.byrja();
  a.state.cards[0].title = 'útgáfa A';
  b.state.cards[0].title = 'útgáfa B';
  await a.sync.samstilla(); await b.sync.samstilla(); await a.sync.samstilla();
  assert.deepEqual(b.titlar(), ['útgáfa A (hin útgáfan)', 'útgáfa B']);
  assert.deepEqual(a.titlar(), b.titlar());
});

test('annar notandi í sama vafra fær hvorki né sendir spjöldin; óinnskráður er bara í tækinu', async () => {
  KV = {};
  const a = taeki(1, {}, [spjald('k_dddd1', 'mitt')]);
  await a.byrja();
  const annar = taeki(2, a.ls, a.state.cards);
  await annar.byrja();
  assert.deepEqual(Object.keys(KV).filter((k) => k.startsWith('keepit:2:')), []);
  assert.match(annar.stada, /öðrum notanda/);
  const enginn = taeki(0, {}, [spjald('k_eeee1', 'óinnskráð')]);
  await enginn.byrja();
  assert.match(enginn.stada, /skráðu þig inn/);
  assert.deepEqual(enginn.titlar(), ['óinnskráð']);
  assert.equal((await kall(1, 'POST', { body: { key: 'bh_keepit', notandi: 2, adgerd: 'vista', id: 'k_x', card: {} } })).status, 409);
});

test('nýtt tæki með sjálfgefnar stillingar skrifar ekki yfir stillingar hins', async () => {
  KV = {};
  const a = taeki(1); a.state.ui.settings.cols = 2; a.state.ui.dark = true;
  await a.byrja();
  const b = taeki(1);
  await b.byrja();
  assert.equal(b.state.ui.settings.cols, 2);
  assert.equal(b.state.ui.dark, true);
});
