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
  t.byrja = () => t.sync.byrja({ state: () => t.state, sjalfgefid: SJALFGEFID, teikna: () => !t.full });   // full = safnið kemst ekki í geymslu tækisins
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

const HTML = fs.readFileSync(path.join(ROT, 'keepit.html'), 'utf8').replace(/\r\n/g, '\n');
const fall = (heiti) => { const i = HTML.indexOf('function ' + heiti + '('); assert.ok(i > 0, 'keepit.html skilgreinir ' + heiti);
  const lok = HTML.slice(i).match(/^function [^\n]*\}$|^function [\s\S]*?\n\}$/m); return lok[0]; };

test('fyrsta samstilling sameinar sýnir, merki og stillingar og geymir það sem fyrir var', async () => {
  KV = {};
  const simi = taeki(1), tolva = taeki(1);
  simi.state.ui.savedViews = [{ id: 'v_simi', name: 'úr símanum' }]; simi.state.ui.knownTags = ['sími']; simi.state.ui.settings.cols = 2;
  tolva.state.ui.savedViews = [{ id: 'v_tolva', name: 'úr tölvunni' }]; tolva.state.ui.knownTags = ['tölva']; tolva.state.ui.sort = 'title';
  await simi.byrja();                       // síminn fyrst
  await tolva.byrja(); await simi.sync.samstilla();
  for (const t of [tolva, simi]) {
    assert.deepEqual(t.state.ui.savedViews.map((v) => v.id).sort(), ['v_simi', 'v_tolva']);
    assert.deepEqual([...t.state.ui.knownTags].sort(), ['sími', 'tölva']);
    assert.equal(t.state.ui.settings.cols, 2);
    assert.equal(t.state.ui.sort, 'title', 'valið gildi gengur framar sjálfgefnu');
  }
  assert.match(tolva.ls['keepit:ui-afrit'], /v_tolva/);
  assert.ok(KV['keepit:1:_ui'].fyrri.some((f) => f.urTaeki && f.card.savedViews[0].id === 'v_tolva'), 'afrit á þjóninum');
});

test('samstillt tæki bæta hvort sinni sýn við: báðar standa; eyðing sýnar fylgir', async () => {
  KV = {};
  const a = taeki(1), b = taeki(1);
  a.state.ui.savedViews = [{ id: 'v0', name: 'grunnur' }];
  await a.byrja(); await b.byrja();
  a.state.ui.savedViews.push({ id: 'va', name: 'A' });
  b.state.ui.savedViews.push({ id: 'vb', name: 'B' });
  await a.sync.samstilla(); await b.sync.samstilla(); await a.sync.samstilla();
  const ids = (t) => Array.from(t.state.ui.savedViews, (v) => v.id).sort();
  assert.deepEqual(ids(a), ['v0', 'va', 'vb']);
  assert.deepEqual(ids(b), ['v0', 'va', 'vb']);
  a.state.ui.savedViews = a.state.ui.savedViews.filter((v) => v.id !== 'v0');
  await a.sync.samstilla(); await b.sync.samstilla();
  assert.deepEqual(ids(b), ['va', 'vb']);
});

test('full geymsla tækisins: samstillt engu að síður og gamalt eintak skrifar ekki yfir eftir endurhleðslu', async () => {
  KV = {};
  const a = taeki(1, {}, [spjald('k_full1', 'fyrst'), spjald('k_full2', 'hitt')]);
  await a.byrja();
  const iGeymslu = afrit(a.state.cards);    // það sem komst síðast í localStorage
  a.full = true;
  a.state.cards[0].title = 'breytt eftir að geymslan fylltist';
  a.state.cards.splice(1, 1); a.sync.eytt(['k_full2']);
  a.sync.vistad(false);
  await a.sync.samstilla();
  assert.equal(KV['keepit:1:k_full1'].card.title, 'breytt eftir að geymslan fylltist');
  assert.match(a.stada, /geymsla tækisins er full/);
  const eftir = taeki(1, a.ls, afrit(iGeymslu));   // endurhleðsla: gamla safnið
  await eftir.byrja();
  assert.equal(KV['keepit:1:k_full1'].card.title, 'breytt eftir að geymslan fylltist');
  assert.equal(KV['keepit:1:k_full2'].eytt, true, 'eytt spjald lifnar ekki við');
  assert.deepEqual(eftir.titlar(), ['breytt eftir að geymslan fylltist']);
});

test('keepit.html: save() samstillir líka þegar localStorage er fullt', () => {
  const kollud = [];
  const ctx = { LS_KEY: 'keepit:v1', state: { cards: [] }, JSON, window: {}, KeepitSync: { vistad: (ok) => kollud.push(ok) },
    localStorage: { setItem: () => { throw new Error('QuotaExceededError'); } } };
  ctx.window.KeepitSync = ctx.KeepitSync;
  vm.runInNewContext(fall('geymaSafn') + '\n' + fall('save') + '\nsave();', ctx);
  assert.deepEqual(kollud, [false]);
});

test('keepit.html: „Eyða öllu" segir að eyðingin nái til allra tækja áður en eytt er', () => {
  for (const [samstillt, re] of [[true, /ÖLLUM tækjunum/], [false, /í þessu tæki/]]) {
    const spurt = [];
    const ctx = { window: { KeepitSync: {} }, KeepitSync: { samstillt: () => samstillt }, confirm: (t) => { spurt.push(t); return true; } };
    ctx.window.KeepitSync = ctx.KeepitSync;
    assert.equal(vm.runInNewContext(fall('erSamstillt') + '\n' + fall('stadfestaEydaOllu') + '\nstadfestaEydaOllu();', ctx), true);
    assert.match(spurt[0], re);
    assert.equal(spurt.length, 2);
  }
  assert.doesNotMatch(HTML, /confirm\('Þetta eyðir ÖLLU\.'\)/);
  assert.equal(HTML.split('if(stadfestaEydaOllu()){').length, 3, 'báðar leiðirnar nota staðfestinguna');
});
