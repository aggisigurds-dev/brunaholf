// Próf: óvistuð drög og nótur týnast ekki milli tækja (16.12.2026, Verkefnalisti 8d0cbdfa og 840ed3ce).
// Keyrsla: node --test test/drog-og-notur.test.js
//
// „Tæki" = eigið localStorage sem keyrir js/drog.js gegn ALVÖRU falli app-state og alvöru innskráningarathugun
// (_vord.js, undirrituð kaka), með hermdum gagnagrunni sem sameinar eins og hub_state_merge og endurraðar lyklum eins
// og jsonb. Ekkert fer á netið og ekkert í lifandi gögn. VERK_ROT=<slóð> keyrir prófin gegn öðru eintaki.
//
// Þrír gallar sem yfirlestur fann í fyrstu útgáfu (1d56d3b) og mega aldrei koma aftur:
//   1. eitt drag per eyðublað fyrir ALLA: „Hreinsa" eins eyddi drags annars og undirskrift fylgdi á milli;
//   2. eldri drög án samstillingarsögu: tækið sem opnaði fyrst vann og hitt dragið hvarf þar sem ekkert las það;
//   3. að opna vistað skjal eyddi ókláruðu dragi á þjóni.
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
const LEYND = 'prufuleyndarmal-drog-0123456789';
const JWT_LEYND = 'prufuleyndarmal-supabase-0123456789';
delete process.env.SUPABASE_JWT_SECRET;
const PW = '2026-11-01T00:00:00+00:00';
const NOTENDUR = { 1: 'Anna Prófun', 2: 'Bjarni Prófun' };
let KV = {}, SKRIF = [], ROD = {};
// jsonb geymir ekki röð lykla: hermirinn raðar þeim upp á nýtt.
const jsonb = (v) => Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().reverse().map((k) => [k, jsonb(v[k])])) : v;
const svar = (j, status = 200) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j) });
globalThis.fetch = async (input, init = {}) => {
  const url = String(input), m = init.method || 'GET';
  if (url.includes('hub_adgangar_stilling')) return svar([{ session_secret: LEYND, pw_changed_at: PW }]);
  const nm = /hub_adgangar\?id=eq\.(\d+)/.exec(url);
  if (nm) return svar(NOTENDUR[nm[1]] ? [{ id: +nm[1], nafn: NOTENDUR[nm[1]], notandanafn: 'p', rola: 'Starfsmaður', virkur: true }] : []);
  // Supabase sannreynir starfsmannatáknið (leyndarmálið er aðeins hjá Supabase og Slökkvitæki).
  if (url.includes('/rest/v1/app_settings?select=id&limit=0')) {
    const [h, p, sig] = String((init.headers || {}).Authorization || '').replace(/^Bearer /, '').split('.');
    return crypto.createHmac('sha256', JWT_LEYND).update(h + '.' + p).digest('base64url') === sig ? svar([]) : svar({ message: 'JWT' }, 401);
  }
  if (url.endsWith('/rest/v1/rpc/hub_state_merge')) {
    const b = JSON.parse(init.body), cur = KV[b.p_key] || {};
    cur.ui = Object.assign({}, cur.ui, jsonb(b.p_ui));
    KV[b.p_key] = cur;
    return svar(cur);
  }
  const kv = /app_kv\?key=eq\.([^&]+)/.exec(url);
  if (kv) { const k = decodeURIComponent(kv[1]); return svar(KV[k] ? [{ value: JSON.parse(JSON.stringify(KV[k])), updated_at: 'x' }] : []); }
  if (/\/rest\/v1\/fyrirtaeki\?|\/rest\/v1\/invoice_drafts\?/.test(url)) {
    if (m === 'PATCH') { const b = JSON.parse(init.body); SKRIF.push(b); Object.assign(ROD, b); return svar([ROD]); }
    return svar([ROD]);
  }
  return svar([]);
};

const AS = require(path.join(ROT, 'netlify', 'functions', 'app-state'));
const DROG = fs.readFileSync(path.join(ROT, 'js', 'drog.js'), 'utf8');

function kaka(uid) {
  const gogn = Buffer.from(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + 3600, v: PW })).toString('base64url');
  return 'hub_user=' + gogn + '.' + crypto.createHmac('sha256', LEYND).update(gogn).digest('base64url');
}
const kall = async (uid, method, { q = {}, body, headers = {} } = {}) => {
  const r = await AS.handler({ httpMethod: method, headers: Object.assign(uid ? { cookie: kaka(uid) } : {}, headers), queryStringParameters: q, body: body && JSON.stringify(body) });
  return { status: r.statusCode, j: JSON.parse(r.body || '{}') };
};

// Sameiginleg, stranghækkandi klukka: tvö hermitæki mega aldrei fá sama millisekúndu-stimpil (prófið flökti, 17 af 40).
let klukka = Date.now();
class Klukka extends Date { static now() { return ++klukka; } }

// Eitt „tæki": localStorage, teljarar og innskráður notandi. `net: false` = þjónninn næst ekki.
function taeki(uid = 1, ls = {}, { sbToki } = {}) {
  const teljarar = [];
  const t = { uid, ls, net: true };
  const gluggi = { addEventListener() {}, confirm: () => true };
  gluggi.self = gluggi.top = gluggi;
  // Innfelld í appinu: annar toppgluggi, engin kaka; hub-bru.js bætir tíma-tóka og appið gefur starfsmannatákn.
  if (sbToki !== undefined) { gluggi.top = {}; gluggi.__sbToki = async () => sbToki; t.uid = null; }
  const ctx = {
    console, Promise, JSON, Math, Date: Klukka, String, Number, Object, Array, Error,
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
    window: gluggi, document: { addEventListener() {}, getElementById: () => null, visibilityState: 'visible' },
    setTimeout: (f) => { teljarar.push(f); return teljarar.length; }, clearTimeout: (i) => { if (i) teljarar[i - 1] = null; },
    fetch: async (url, init = {}) => {
      if (!t.net) throw new Error('netið niðri');
      const u = new URL(url, 'https://brunaholf.test');
      const headers = Object.assign({}, init.headers, sbToki !== undefined ? { 'x-hub-toki': hubToki() } : {});
      const r = await kall(t.uid, init.method || 'GET', { q: Object.fromEntries(u.searchParams), body: init.body && JSON.parse(init.body), headers });
      return { ok: r.status < 300, status: r.status, json: async () => r.j };
    },
  };
  vm.runInNewContext(DROG, ctx);
  t.D = ctx.window.BhDrog;
  t.bida = async () => { for (let i = 0; i < teljarar.length; i++) { const f = teljarar[i]; teljarar[i] = null; if (f) f(); for (let k = 0; k < 40; k++) await new Promise((r) => setImmediate(r)); } };
  t.skrifa = (nafn, lykill, v) => { ls[lykill] = JSON.stringify(v); t.D.breytt(nafn, lykill); };
  t.lesa = (l) => (l in ls ? JSON.parse(ls[l]) : null);
  t.opna = async (nafn, lykill) => { const s = await t.D.samstilla(nafn, lykill); await t.bida(); return s; };
  t.geymd = (nafn, lykill) => JSON.parse(JSON.stringify(t.D.listi(nafn, lykill).map((x) => x.g)));   // úr vm-heiminum
  return t;
}
const hubToki = () => { const m = Math.floor(Date.now() / 60000); return m + '.' + crypto.createHmac('sha256', LEYND).update('hub-api|' + m).digest('hex'); };
function starfstoki(uid, { exp = 3600, leynd = JWT_LEYND, rola = 'Starfsmaður' } = {}) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const d = b({ alg: 'HS256', typ: 'JWT' }) + '.' + b({ aud: 'authenticated', role: 'authenticated', sub: 'hub:' + uid, rola, exp: Math.floor(Date.now() / 1000) + exp });
  return d + '.' + crypto.createHmac('sha256', leynd).update(d).digest('base64url');
}
const nytt = () => { KV = {}; };
const rod = (uid) => (KV['bh_drog:' + uid] || { ui: {} }).ui;
const N = 'eydublad:lokun', L = 'bh_eydublad_lokun';
const drag = (stadur, sig = 'data:undirskrift-' + stadur) => ({ values: { stadur, sig }, autoOn: {}, skjalId: '', utgafa: 0 });

// ── grunnvirknin ────────────────────────────────────────────────────────────
test('byrjað í símanum, opnað í tölvunni: drögin koma með og ekkert verður tvítekið', async () => {
  nytt();
  const simi = taeki(), tolva = taeki();
  simi.skrifa(N, L, drag('Prófunargata 1'));
  await simi.bida();
  assert.equal((await tolva.opna(N, L)).breytt, true);
  assert.equal(tolva.lesa(L).values.stadur, 'Prófunargata 1');
  // jsonb endurraðar lyklum: það má ekki líta út eins og breyting
  assert.equal((await tolva.opna(N, L)).breytt, false);
  assert.equal((await simi.opna(N, L)).breytt, false);
  assert.deepEqual(Object.keys(rod(1)), [N]);
  assert.equal(simi.geymd(N, L).length + tolva.geymd(N, L).length, 0);
});

test('breytt í tölvunni eftir samstillingu: síminn fær það nýja án geymds afrits', async () => {
  nytt();
  const simi = taeki(), tolva = taeki();
  simi.skrifa(N, L, drag('Gata 1')); await simi.bida();
  await tolva.opna(N, L);
  tolva.skrifa(N, L, drag('Gata 2')); await tolva.bida();
  assert.equal((await simi.opna(N, L)).breytt, true);
  assert.equal(simi.lesa(L).values.stadur, 'Gata 2');
  assert.deepEqual(Object.keys(rod(1)), [N]);
});

// ── galli 1: per notanda ────────────────────────────────────────────────────
test('galli 1: drög eru per notanda — „Hreinsa" hjá einum snertir ekki drag annars og undirskrift fylgir ekki á milli', async () => {
  nytt();
  const anna = taeki(1), bjarni = taeki(2);
  anna.skrifa(N, L, drag('Önnugata', 'data:undirskrift-Onnu')); await anna.bida();
  assert.equal((await bjarni.opna(N, L)).breytt, false);
  assert.equal(bjarni.lesa(L), null, 'Bjarni sér ekki drög Önnu');
  bjarni.skrifa(N, L, drag('Bjarnavegur', 'data:undirskrift-Bjarna')); await bjarni.bida();
  bjarni.D.hreinsa(N, L); await bjarni.bida();
  assert.equal(rod(1)[N].g.values.stadur, 'Önnugata');
  assert.equal(rod(1)[N].g.values.sig, 'data:undirskrift-Onnu');
  assert.equal(rod(2)[N].g, null);
  assert.ok(!JSON.stringify(rod(2)).includes('Onnu'));
  const annaSimi = taeki(1);
  await annaSimi.opna(N, L);
  assert.equal(annaSimi.lesa(L).values.stadur, 'Önnugata');
});

test('galli 1: þjónninn velur röðina eftir kökunni, ekki eftir beiðninni', async () => {
  nytt();
  const anna = taeki(1); anna.skrifa(N, L, drag('Önnugata')); await anna.bida();
  assert.equal((await kall(2, 'GET', { q: { key: 'bh_drog:1' } })).status, 400);
  assert.equal((await kall(2, 'POST', { body: { key: 'bh_drog:1', value: {} } })).status, 400);
  assert.equal((await kall(null, 'GET', { q: { key: 'bh_drog' } })).status, 401);
  const m = Math.floor(Date.now() / 60000);
  const toki = m + '.' + crypto.createHmac('sha256', LEYND).update('hub-api|' + m).digest('hex');
  assert.equal((await kall(null, 'GET', { q: { key: 'bh_drog' }, headers: { 'x-hub-toki': toki } })).status, 403, 'tóki segir ekki hver notandinn er');
  // síða opnuð fyrir Önnu, Bjarni nú innskráður í vafranum: skrifið fer hvergi
  const r = await kall(2, 'POST', { body: { key: 'bh_drog', adgerd: 'vista', notandi: 1, nafn: N, g: drag('x'), ts: 5 } });
  assert.equal(r.status, 409);
  assert.equal(rod(2)[N], undefined);
  assert.equal((await kall(1, 'GET', { q: { key: 'hub_state' } })).status === 401, false);
});

test('galli 1: tveir notendur í sama vafra — drög hins víkja til hliðar og koma aftur til eigandans', async () => {
  nytt();
  const ls = {};
  const anna = taeki(1, ls);
  await anna.opna(N, L);
  anna.skrifa(N, L, drag('Önnugata')); await anna.bida();
  const bjarni = taeki(2, ls);                       // sami vafri, annar innskráður
  assert.equal((await bjarni.opna(N, L)).breytt, true);
  assert.equal(bjarni.lesa(L), null);
  assert.equal(rod(2)[N], undefined, 'drag Önnu fer ekki í röð Bjarna');
  const anna2 = taeki(1, ls);
  await anna2.opna(N, L);
  assert.equal(anna2.lesa(L).values.stadur, 'Önnugata');
});

// ── galli 2: eldri drög og árekstrar ────────────────────────────────────────
for (const [fyrst, sidan] of [['tölva', 'sími'], ['sími', 'tölva']]) {
  test('galli 2: eldri drög á báðum tækjum, ' + fyrst + ' opnar fyrst — hvorugt glatast og bæði sjást', async () => {
    nytt();
    const t = { 'tölva': taeki(1, { [L]: JSON.stringify(drag('Gamalt í tölvu')) }), 'sími': taeki(1, { [L]: JSON.stringify(drag('Nýrra í síma')) }) };
    const a = t[fyrst], b = t[sidan];
    await a.opna(N, L);
    await b.opna(N, L);
    const allt = () => JSON.stringify(rod(1));
    assert.ok(allt().includes('Gamalt í tölvu') && allt().includes('Nýrra í síma'), 'bæði á þjóni');
    // tækið sem opnaði síðar heldur sínu og sér hitt
    assert.equal(b.lesa(L).values.stadur, b === t['sími'] ? 'Nýrra í síma' : 'Gamalt í tölvu');
    assert.equal(b.geymd(N, L).length, 1);
    // það sem opnaði fyrst sér líka bæði við næstu opnun
    await a.opna(N, L);
    const sed = [a.lesa(L).values.stadur, ...a.geymd(N, L).map((g) => g.values.stadur)].sort();
    assert.deepEqual(sed, ['Gamalt í tölvu', 'Nýrra í síma']);
  });
}

test('galli 2: breytt á báðum tækjum án samstillingar — báðar útgáfur haldast; „Opna" skiptir og „Henda" eitt eyðir', async () => {
  nytt();
  const simi = taeki(), tolva = taeki();
  simi.skrifa(N, L, drag('Byrjun')); await simi.bida();
  await tolva.opna(N, L);
  simi.net = false; simi.skrifa(N, L, drag('Skrifað í síma án nets')); await simi.bida();
  tolva.skrifa(N, L, drag('Skrifað í tölvu')); await tolva.bida();
  simi.net = true;
  await simi.opna(N, L);
  assert.equal(simi.lesa(L).values.stadur, 'Skrifað í síma án nets');
  assert.deepEqual(simi.geymd(N, L).map((g) => g.values.stadur), ['Skrifað í tölvu']);
  const id = simi.D.listi(N, L)[0].id;
  assert.equal(await simi.D.opnaGeymt(N, L, id), true);
  assert.equal(simi.lesa(L).values.stadur, 'Skrifað í tölvu');
  assert.deepEqual(simi.geymd(N, L).map((g) => g.values.stadur), ['Skrifað í síma án nets']);
  await simi.D.henda(N, L, simi.D.listi(N, L)[0].id);
  assert.equal(simi.geymd(N, L).length, 0);
});

test('það sem verið er að skrifa víkur aldrei þótt nýrra berist á meðan', async () => {
  nytt();
  const a = taeki(), b = taeki();
  a.skrifa(N, L, drag('Eitt')); await a.bida(); await b.opna(N, L);
  a.skrifa(N, L, drag('Tvö')); await a.bida();
  b.D.snert(L);                                       // notandinn byrjaður að skrifa í B
  assert.equal((await b.opna(N, L)).breytt, false);
  assert.equal(b.lesa(L).values.stadur, 'Eitt');
  b.skrifa(N, L, drag('Eitt og meira')); await b.bida();
  assert.ok(JSON.stringify(rod(1)).includes('Tvö'), 'hitt geymt, ekki yfirskrifað');
});

test('hreinsað í einu tæki: óbreytt eintak í hinu lifnar ekki við; óséð drag annars tækis eyðist ekki', async () => {
  nytt();
  const a = taeki(), b = taeki();
  a.skrifa(N, L, drag('Eitt')); await a.bida(); await b.opna(N, L);
  a.D.hreinsa(N, L); await a.bida();
  assert.equal((await b.opna(N, L)).breytt, true);
  assert.equal(b.lesa(L), null);
  // b skrifar nýtt sem a hefur ekki séð; „Hreinsa" í a má ekki eyða því
  b.skrifa(N, L, drag('Óséð í a')); await b.bida();
  a.D.hreinsa(N, L); await a.bida();
  assert.ok(JSON.stringify(rod(1)).includes('Óséð í a'));
});

// ── galli 3: vistað skjal opnað ─────────────────────────────────────────────
test('galli 3: að opna vistað skjal eyðir ekki ókláruðu dragi — það er á þjóni, sést strax og opnast aftur', async () => {
  nytt();
  const simi = taeki();
  await simi.opna(N, L);
  simi.skrifa(N, L, drag('Óklárað verk')); await simi.bida();
  simi.D.vikja(N, L);                                 // eydublod.applySaved
  assert.deepEqual(simi.geymd(N, L).map((g) => g.values.stadur), ['Óklárað verk'], 'sést strax í stikunni');
  await simi.bida();
  assert.ok(Object.values(rod(1)).some((x) => x.g && x.g.values.stadur === 'Óklárað verk'), 'ekki eytt á þjóni');
  // breytt í opnaða skjalinu: það verður dragið, hið ókláraða stendur í geymslu (einu sinni)
  simi.skrifa(N, L, drag('Vistaða skjalið, lagað')); await simi.bida();
  const tolva = taeki();
  await tolva.opna(N, L);
  assert.equal(tolva.lesa(L).values.stadur, 'Vistaða skjalið, lagað');
  assert.deepEqual(tolva.geymd(N, L).map((g) => g.values.stadur), ['Óklárað verk']);
});

test('galli 3: skjal opnað án breytinga — ókláraða dragið kemur aftur; án nets geymist það hér og fer upp síðar', async () => {
  nytt();
  const a = taeki();
  await a.opna(N, L);
  a.skrifa(N, L, drag('Óklárað')); await a.bida();
  a.D.vikja(N, L); await a.bida();
  await a.opna(N, L);
  assert.equal(a.lesa(L).values.stadur, 'Óklárað');

  nytt();
  const b = taeki();
  b.net = false;
  b.ls[L] = JSON.stringify(drag('Aðeins í tækinu')); b.D.snert(L);
  b.D.vikja(N, L); await b.bida();
  assert.deepEqual(b.geymd(N, L).map((g) => g.values.stadur), ['Aðeins í tækinu']);
  b.net = true;
  await b.opna(N, L);
  assert.ok(JSON.stringify(rod(1)).includes('Aðeins í tækinu'));
});

test('galli 3: skjal sem er þegar í safninu verður ekki að „geymdu dragi"', async () => {
  nytt();
  const a = taeki();
  await a.opna(N, L);
  a.skrifa(N, L, drag('Vistað í safn')); await a.bida();
  a.D.vikja(N, L, { geyma: false }); await a.bida();
  a.skrifa(N, L, drag('Næsta skjal')); await a.bida();
  assert.equal(a.geymd(N, L).length, 0);
  assert.deepEqual(Object.keys(rod(1)), [N]);
});

test('galli 3: eydublod.html notar víkja þegar skjal er opnað, aldrei hreinsun', () => {
  const s = fs.readFileSync(path.join(ROT, 'eydublod.html'), 'utf8');
  const fall = s.slice(s.indexOf('function applySaved(d){'), s.indexOf('async function eydaSkjali'));
  assert.match(fall, /vikjaDrog\(form\.id\)/);
  assert.doesNotMatch(fall, /hreinsaDrog|removeItem/);
});

// ── nótur og stillingaskjalið ───────────────────────────────────────────────
test('kúnna-nóta: lína sem annað tæki bætti við hverfur ekki þegar gamall texti er vistaður', async () => {
  const R = require(path.join(ROT, 'netlify', 'functions', 'reikningspunktar'));
  const kalla = async (b) => { SKRIF.length = 0; const r = await R._innra({ httpMethod: 'POST', headers: {}, queryStringParameters: {}, body: JSON.stringify(b) }); return JSON.parse(r.body); };
  for (const [action, reitur, auka] of [['kunni_nota', 'athugasemdir', { nafn: 'Próf ehf' }], ['verk_nota', 'notes', { worksite_name: 'Próf', work_month: '2026-11' }]]) {
    ROD = { [reitur]: 'Lykill hjá húsverði\nBætt við í símanum' };
    const j = await kalla(Object.assign({ action, [reitur]: 'Lykill hjá húsverði\nSkrifað í tölvunni', adur: 'Lykill hjá húsverði' }, auka));
    assert.equal(j[reitur], 'Lykill hjá húsverði\nSkrifað í tölvunni\nBætt við í símanum', action);
    assert.equal(SKRIF[0][reitur], j[reitur]);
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

// ── innfelld síða í Slökkvitæki-appinu (16.12.2026) ─────────────────────────
test('innfelld í appinu: drögin fylgja notandanum í tölvuna og til baka, þótt kakan fylgi ekki', async () => {
  nytt();
  const simi = taeki(1, {}, { sbToki: starfstoki(2) }), tolva = taeki(2);
  await simi.opna(N, L);
  simi.skrifa(N, L, drag('Úr appinu')); await simi.bida();
  assert.equal(rod(2)[N].g.values.stadur, 'Úr appinu', 'röð notandans sem táknið nefnir');
  assert.equal((await tolva.opna(N, L)).breytt, true);
  assert.equal(tolva.lesa(L).values.stadur, 'Úr appinu');
  tolva.skrifa(N, L, drag('Haldið áfram í tölvu')); await tolva.bida();
  assert.equal((await simi.opna(N, L)).breytt, true);
  assert.equal(simi.lesa(L).values.stadur, 'Haldið áfram í tölvu');
});

test('innfelld: falsað, útrunnið eða ógilt tákn og óþekktur notandi opna ekki neitt', async () => {
  nytt();
  const gildur = starfstoki(1);
  const [h, p, sig] = gildur.split('.');
  const annarSub = h + '.' + Buffer.from(JSON.stringify(Object.assign(JSON.parse(Buffer.from(p, 'base64url')), { sub: 'hub:2' }))).toString('base64url') + '.' + sig;
  const med = (tok) => kall(null, 'GET', { q: { key: 'bh_drog' }, headers: { 'x-hub-toki': hubToki(), 'x-hub-sb': tok } });
  assert.equal((await med(gildur)).status, 200);
  for (const [hvad, tok] of [['falsaður notandi', annarSub], ['röng undirskrift', starfstoki(1, { leynd: 'annad' })], ['útrunnið', starfstoki(1, { exp: -60 })],
    ['óþekkt hlutverk', starfstoki(1, { rola: 'Gestur' })], ['notandi ekki til', starfstoki(99)], ['rusl', 'a.b.c'], ['ekkert', '']]) {
    assert.equal((await med(tok)).status, 403, hvad);
  }
  // táknið eitt dugar ekki framhjá hliðinu (tíma-tóki eða kaka áfram krafin)
  assert.equal((await kall(null, 'GET', { q: { key: 'bh_drog' }, headers: { 'x-hub-sb': gildur } })).status, 401);
});

test('síðurnar með drög hlaða sb-starfstok.js á undan drog.js', () => {
  for (const f of ['eydublod.html', 'brunakerfi-skodun.html', 'public/tilbod/index.html']) {
    const h = fs.readFileSync(path.join(ROT, f), 'utf8');
    assert.ok(h.indexOf('/js/sb-starfstok.js') > 0 && h.indexOf('/js/sb-starfstok.js') < h.indexOf('/js/drog.js'), f);
  }
});
