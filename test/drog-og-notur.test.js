// Próf: óvistuð drög og nótur týnast ekki milli tækja (16.12.2026, Verkefnalisti 8d0cbdfa og 840ed3ce).
// Keyrsla: node --test test/drog-og-notur.test.js
//
// Tvö „tæki" = tvö aðskilin localStorage sem keyra sama js/drog.js gegn sama fall app-state (alvöru kóðinn), með hermdum
// gagnagrunni sem sameinar eins og hub_state_merge gerir (lykill fyrir lykil í value.ui; mælt með SQL 16.12.2026).
// Ekkert fer á netið og ekkert í lifandi gögn. VERK_ROT=<slóð> keyrir nótu- og skrifleiðaprófin á annarri útgáfu.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const ROT = process.env.VERK_ROT || path.join(__dirname, '..');
process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

// ── hermdur grunnur ─────────────────────────────────────────────────────────
const KV = {}, SKRIF = [];
let ROD = {};
const svar = (j, status = 200) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j) });
globalThis.fetch = async (input, init = {}) => {
  const url = String(input), m = init.method || 'GET';
  if (url.endsWith('/rest/v1/rpc/hub_state_merge')) {
    const b = JSON.parse(init.body);
    const cur = KV[b.p_key] || {};
    cur.ui = Object.assign({}, cur.ui, JSON.parse(JSON.stringify(b.p_ui)));
    KV[b.p_key] = cur;
    return svar(cur);
  }
  const kv = /app_kv\?key=eq\.([^&]+)/.exec(url);
  if (kv) { const k = decodeURIComponent(kv[1]); return svar(KV[k] ? [{ value: KV[k], updated_at: 'x' }] : []); }
  if (/\/rest\/v1\/fyrirtaeki\?|\/rest\/v1\/invoice_drafts\?/.test(url)) {
    if (m === 'PATCH') { const b = JSON.parse(init.body); SKRIF.push(b); Object.assign(ROD, b); return svar([ROD]); }
    return svar([ROD]);
  }
  return svar([]);
};

const AS = require(path.join(ROT, 'netlify', 'functions', 'app-state'));

// Eitt „tæki": eigið localStorage og eigin teljarar, sami þjónn.
function taeki() {
  const ls = {}, teljarar = [];
  const ctx = {
    console, Promise, JSON, Math, Date, String, Object,
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
    window: { addEventListener() {} }, document: { addEventListener() {}, visibilityState: 'visible' },
    setTimeout: (f) => { teljarar.push(f); return teljarar.length; }, clearTimeout: (i) => { if (i) teljarar[i - 1] = null; },
    fetch: async (url, init = {}) => {
      const u = new URL(url, 'https://brunaholf.test');
      const r = await AS._innra({ httpMethod: init.method || 'GET', headers: {}, queryStringParameters: Object.fromEntries(u.searchParams), body: init.body });
      return { ok: r.statusCode < 300, status: r.statusCode, json: async () => JSON.parse(r.body) };
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'drog.js'), 'utf8'), ctx);
  const D = ctx.window.BhDrog;
  const bida = async () => { for (let i = 0; i < teljarar.length; i++) { const f = teljarar[i]; teljarar[i] = null; if (f) f(); } for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
  return { D, ls, bida, skrifa: (nafn, lykill, v) => { ls[lykill] = JSON.stringify(v); D.breytt(nafn, lykill); }, lesa: (l) => (l in ls ? JSON.parse(ls[l]) : null) };
}
const bidaAdeins = () => new Promise((r) => setTimeout(r, 3));

test('byrjað í símanum, opnað í tölvunni: drögin koma með', async () => {
  const simi = taeki(), tolva = taeki();
  simi.skrifa('eydublad:lokun', 'bh_eydublad_lokun', { values: { stadur: 'Próf 1' } });
  await simi.bida();
  assert.equal(await tolva.D.samstilla('eydublad:lokun', 'bh_eydublad_lokun'), true);
  assert.deepEqual(tolva.lesa('bh_eydublad_lokun'), { values: { stadur: 'Próf 1' } });
  assert.equal(await tolva.D.samstilla('eydublad:lokun', 'bh_eydublad_lokun'), false, 'ekkert nýtt í annað sinn');
});

test('tvö drög skrifuð samtímis úr sitt hvoru tækinu haldast bæði', async () => {
  const a = taeki(), b = taeki();
  a.skrifa('tilbod', 'brunaholf-tilbod-v1', { husfelag: 'Próf A' });
  b.skrifa('brunakerfi_skodun', 'brunakerfi_skodun_drog_v1', { f: { f_stadur: 'Próf B' } });
  await Promise.all([a.bida(), b.bida()]);
  const c = taeki();
  assert.equal(await c.D.samstilla('tilbod', 'brunaholf-tilbod-v1'), true);
  assert.equal(await c.D.samstilla('brunakerfi_skodun', 'brunakerfi_skodun_drog_v1'), true);
  assert.equal(c.lesa('brunaholf-tilbod-v1').husfelag, 'Próf A');
  assert.equal(c.lesa('brunakerfi_skodun_drog_v1').f.f_stadur, 'Próf B');
});

test('nýrra ræður, hitt geymist í _fyrra; það sem verið er að skrifa hér víkur aldrei', async () => {
  const a = taeki(), b = taeki();
  a.skrifa('eydublad:x', 'lx', { v: 'gamalt' }); await a.bida();
  await b.D.samstilla('eydublad:x', 'lx');
  await bidaAdeins();
  a.skrifa('eydublad:x', 'lx', { v: 'nýtt úr A' }); await a.bida();
  assert.equal(await b.D.samstilla('eydublad:x', 'lx'), true);
  assert.equal(b.lesa('lx').v, 'nýtt úr A');
  assert.equal(b.lesa('lx_fyrra').v, 'gamalt');
  await bidaAdeins();
  b.D.snert('lx');                                   // notandinn byrjaður að skrifa í B
  a.ls.lx__ts = '1';                                 // og þjónninn með eldra eintak
  assert.equal(await b.D.samstilla('eydublad:x', 'lx'), false);
  assert.equal(b.lesa('lx').v, 'nýtt úr A');
});

test('hreinsað í einu tæki: gamalt eintak í hinu lifnar ekki við', async () => {
  const a = taeki(), b = taeki();
  a.skrifa('eydublad:y', 'ly', { v: 1 }); await a.bida();
  await b.D.samstilla('eydublad:y', 'ly');
  await bidaAdeins();
  a.D.hreinsa('eydublad:y', 'ly'); await a.bida();
  assert.equal(await b.D.samstilla('eydublad:y', 'ly'), true);
  assert.equal(b.ls.ly, undefined);
  await b.bida();
  assert.equal(await taeki().D.samstilla('eydublad:y', 'ly'), false);
  assert.equal(KV.bh_drog.ui['eydublad:y'].g, null);
});

test('drag frá því fyrir breytinguna (án tímastimpils) fer upp; nái þjónninn ekki í það reynir næsta opnun aftur', async () => {
  const a = taeki();
  a.ls.lz = JSON.stringify({ v: 'gamall vafri' });
  assert.equal(await a.D.samstilla('eydublad:z', 'lz'), false);
  await a.bida();
  assert.equal(KV.bh_drog.ui['eydublad:z'].g.v, 'gamall vafri');
});

test('drögin eru á ströngu hliði: óinnskráð fær 401 á bh_drog, hinir lyklarnir óbreyttir', async () => {
  const gamli = globalThis.fetch;
  globalThis.fetch = async (u) => (String(u).includes('hub_adgangar_stilling') ? svar([{ session_secret: crypto.randomBytes(24).toString('hex'), pw_changed_at: 'x' }]) : svar([]));
  try {
    const ev = (o) => Object.assign({ httpMethod: 'GET', headers: {}, queryStringParameters: {} }, o);
    assert.equal((await AS.handler(ev({ queryStringParameters: { key: 'bh_drog' } }))).statusCode, 401);
    assert.equal((await AS.handler(ev({ httpMethod: 'POST', body: JSON.stringify({ key: 'bh_drog', patch: { ui: {} } }) }))).statusCode, 401);
    assert.notEqual((await AS.handler(ev({ queryStringParameters: { key: 'hub_state' } }))).statusCode, 401);
  } finally { globalThis.fetch = gamli; }
});

test('kúnna-nóta: lína sem annað tæki bætti við hverfur ekki þegar gamall texti er vistaður', async () => {
  const R = require(path.join(ROT, 'netlify', 'functions', 'reikningspunktar'));
  const kalla = async (b) => { SKRIF.length = 0; const r = await R._innra({ httpMethod: 'POST', headers: {}, queryStringParameters: {}, body: JSON.stringify(b) }); return JSON.parse(r.body); };
  for (const [action, reitur, auka] of [['kunni_nota', 'athugasemdir', { nafn: 'Próf ehf' }], ['verk_nota', 'notes', { worksite_name: 'Próf', work_month: '2026-11' }]]) {
    ROD = { [reitur]: 'Lykill hjá húsverði\nBætt við í símanum' };
    const j = await kalla(Object.assign({ action, [reitur]: 'Lykill hjá húsverði\nSkrifað í tölvunni', adur: 'Lykill hjá húsverði' }, auka));
    assert.equal(j[reitur], 'Lykill hjá húsverði\nSkrifað í tölvunni\nBætt við í símanum', action);
    assert.equal(SKRIF[0][reitur], j[reitur]);
    // ekkert gerðist annars staðar: textinn fer eins og hann er, líka strikun og tæming
    ROD = { [reitur]: 'a\nb' };
    assert.equal((await kalla(Object.assign({ action, [reitur]: 'a', adur: 'a\nb' }, auka)))[reitur], 'a');
    ROD = { [reitur]: 'a' };
    assert.equal((await kalla(Object.assign({ action, [reitur]: '', adur: 'a' }, auka)))[reitur], '');
  }
});

test('föll sem breyta app_settings sameina reiti, skrifa aldrei allt skjalið til baka', () => {
  const dir = path.join(ROT, 'netlify', 'functions');
  for (const f of ['skyrsla-bunadur.js', 'brunakerfi-gather.js']) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.doesNotMatch(s, /app_settings\?id=eq\.1`,\s*\{\s*method:\s*'PATCH'/, f);
    assert.doesNotMatch(s, /JSON\.stringify\(\{\s*(id:\s*1,\s*)?settings\b/, f);
    assert.match(s, /rpc\/app_settings_merge/, f);
  }
});
