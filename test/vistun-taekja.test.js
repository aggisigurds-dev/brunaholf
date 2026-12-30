// Próf: sjálfgefin undirskrift (per notandi) og PDF-sniðmát + logo reiknings (sameiginlegt) vistast á ÞJÓNINN og sjást í öðru tæki
// (17.12.2026, Verkefnalisti 840ed3ce). Keyrsla: node --test test/vistun-taekja.test.js
//
// „Tæki" = eigið localStorage sem keyrir js/vistun-taekja.js (og kóðann úr index.html fyrir sniðmátin) gegn ALVÖRU falli app-state og alvöru
// innskráningarathugun (_vord.js, undirrituð kaka), með hermdum gagnagrunni sem sameinar eins og hub_state_merge. Ekkert fer á netið.
//   1. Undirskrift: aðeins ÞINN notandi sér hana (annar notandi í sama vafra/tæki fær hana aldrei), nýjasti ts ræður, ekkert ósótt = ekkert breytt.
//   2. Sniðmát: vistað í einu tæki, til í hinu; eyðing fylgir; gömul staðbundin sniðmát flytjast upp; það sem var breytt á þessari síðu
//      yfirskrifast ekki af þjóni; næst þjónninn ekki er ekkert breytt (tómt svar er ekki staðreynd).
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

const LEYND = 'prufuleyndarmal-vistun-0123456789';
const PW = '2026-11-01T00:00:00+00:00';
const NOTENDUR = { 1: 'Anna Prófun', 2: 'Bjarni Prófun' };
let KV = {};
const jsonb = (v) => Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().reverse().map((k) => [k, jsonb(v[k])])) : v;
const svar = (j, status = 200) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j) });
globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  if (url.includes('hub_adgangar_stilling')) return svar([{ session_secret: LEYND, pw_changed_at: PW }]);
  const nm = /hub_adgangar\?id=eq\.(\d+)/.exec(url);
  if (nm) return svar(NOTENDUR[nm[1]] ? [{ id: +nm[1], nafn: NOTENDUR[nm[1]], notandanafn: 'p', rola: 'Starfsmaður', virkur: true }] : []);
  if (url.endsWith('/rest/v1/rpc/hub_state_merge')) {
    const b = JSON.parse(init.body), cur = KV[b.p_key] || {}, ui = Object.assign({}, cur.ui);
    for (const [k, v] of Object.entries(b.p_ui || {})) { if (v === null) delete ui[k]; else ui[k] = jsonb(v); }
    ui.updated_at = new Date().toISOString();   // alvöru hub_state_merge skrifar þetta í ui (sql/2026-10-19): talning og nöfn mega ekki hrasa á því
    KV[b.p_key] = Object.assign({}, cur, { ui });
    return svar(KV[b.p_key]);
  }
  if (/app_kv\?on_conflict=key/.test(url)) { const b = JSON.parse(init.body); KV[b.key] = b.value; return svar([b]); }
  const kv = /app_kv\?key=eq\.([^&]+)/.exec(url);
  if (kv) { const k = decodeURIComponent(kv[1]); return svar(KV[k] ? [{ value: JSON.parse(JSON.stringify(KV[k])), updated_at: 'x' }] : []); }
  return svar([]);
};
const AS = require(path.join(ROT, 'netlify', 'functions', 'app-state'));
const MODULE = fs.readFileSync(path.join(ROT, 'js', 'vistun-taekja.js'), 'utf8');
const HUB = require('../tools/kljufa-hub.cjs').hubTexti(path.join(ROT, 'index.html'));   // allur kóði hubbsins, líka hub/

function kaka(uid) {
  const gogn = Buffer.from(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + 3600, v: PW })).toString('base64url');
  return 'hub_user=' + gogn + '.' + crypto.createHmac('sha256', LEYND).update(gogn).digest('base64url');
}
const kall = async (uid, method, { q = {}, body, h = {}, hrattBody } = {}) => {
  const r = await AS.handler({ httpMethod: method, headers: Object.assign(uid ? { cookie: kaka(uid) } : {}, h), queryStringParameters: q, body: hrattBody !== undefined ? hrattBody : body && JSON.stringify(body) });
  return { status: r.statusCode, j: JSON.parse(r.body || '{}') };
};
const nytt = () => { KV = {}; };
const nofn = (ui) => Object.keys(ui).filter((k) => k !== 'updated_at').sort();   // updated_at er skrifað af hub_state_merge sjálfu

// ── þjónninn ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
test('bh_notandi: hver notandi á sína röð; óinnskráður fær 403; annar notandi sér aldrei undirskriftina', async () => {
  nytt();
  const hafnad = (s) => s === 401 || s === 403;   // hliðið (_vord, strangt) svarar 401, síðari vörn í notandi() 403 — hvort tveggja neitun
  assert.ok(hafnad((await kall(null, 'GET', { q: { key: 'bh_notandi' } })).status));
  assert.ok(hafnad((await kall(null, 'POST', { body: { key: 'bh_notandi', nafn: 'undirskrift_sjalfgefin', v: 'x', ts: 1 } })).status));
  assert.equal((await kall(1, 'POST', { body: { key: 'bh_notandi', nafn: 'undirskrift_sjalfgefin', v: 'data:anna', ts: 5 } })).status, 200);
  assert.equal((await kall(1, 'GET', { q: { key: 'bh_notandi' } })).j.value.ui.undirskrift_sjalfgefin.v, 'data:anna');
  assert.deepEqual((await kall(2, 'GET', { q: { key: 'bh_notandi' } })).j.value.ui, {}, 'Bjarni sér ekkert frá Önnu');
  assert.ok(KV['bh_notandi:1'] && !KV['bh_notandi:2']);
});

test('bh_notandi: nýjasti tímastimpill ræður (eldra tæki yfirskrifar aldrei nýrra), ólöglegt nafn og of stórt gildi hafnað', async () => {
  nytt();
  await kall(1, 'POST', { body: { key: 'bh_notandi', nafn: 'a', v: 'nytt', ts: 200 } });
  const eldra = await kall(1, 'POST', { body: { key: 'bh_notandi', nafn: 'a', v: 'gamalt', ts: 100 } });
  assert.equal(eldra.status, 200); assert.equal(eldra.j.eldra, true);
  assert.equal(KV['bh_notandi:1'].ui.a.v, 'nytt');
  assert.equal((await kall(1, 'POST', { body: { key: 'bh_notandi', nafn: '../x', v: 1, ts: 1 } })).status, 400);
  assert.equal((await kall(1, 'POST', { body: { key: 'bh_notandi', nafn: 'stor', v: 'x'.repeat(200001), ts: 1 } })).status, 413);
  assert.equal((await kall(1, 'POST', { body: { key: 'bh_notandi', nafn: 'a', ts: 1 } })).status, 400, 'gildi vantar');
});

test('bh_sameiginlegt er leyfður lykill og sameinast eina færslu í einu (patch.ui)', async () => {
  nytt();
  await kall(1, 'POST', { body: { key: 'bh_sameiginlegt', patch: { ui: { 'pdf:Seljandi A': { ts: 1, t: { seljandi: 'A' } } } } } });
  await kall(2, 'POST', { body: { key: 'bh_sameiginlegt', patch: { ui: { 'pdf:Seljandi B': { ts: 2, t: { seljandi: 'B' } } } } } });
  const g = (await kall(1, 'GET', { q: { key: 'bh_sameiginlegt' } })).j.value.ui;
  assert.deepEqual(nofn(g), ['pdf:Seljandi A', 'pdf:Seljandi B']);
});

// ── tæki ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Valkostir: net=false → fetch kastar; skekkja = ms sem klukka tækisins er á undan (neikvætt = á eftir); postStada → allar POST-beiðnir fá þann staðal
// án þess að ná þjóninum; haldaGET → loforð sem GET-svar bíður eftir (svarið er samt tekið saman STRAX); log = allar beiðnir tækisins.
function taeki(uid = 1, ls = {}, { net = true, skekkja = 0 } = {}) {
  const t = { uid, ls, net, skekkja, postStada: 0, haldaGET: null, log: [], skilabod: [] };
  const gluggi = { addEventListener() {} };
  gluggi.self = gluggi.top = gluggi;
  const ctx = {
    console, Promise, JSON, Math, Date: { now: () => Date.now() + t.skekkja }, String, Number, Object, Array, Error, Set,
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
    window: gluggi, document: { getElementById: () => null }, setTimeout, clearTimeout,
    alert: (m) => { t.skilabod.push(String(m)); },
    fetch: async (url, init = {}) => {
      if (!t.net) throw new Error('netið niðri');
      const method = init.method || 'GET';
      t.log.push({ method, body: init.body && JSON.parse(init.body) });
      if (method === 'POST' && t.postStada) return { ok: false, status: t.postStada, json: async () => ({}) };
      const u = new URL(url, 'https://brunaholf.test');
      const r = await kall(t.uid, method, { q: Object.fromEntries(u.searchParams), body: init.body && JSON.parse(init.body) });
      if (method === 'GET' && t.haldaGET) await t.haldaGET;
      return { ok: r.status < 300, status: r.status, json: async () => r.j };
    },
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(MODULE, ctx);
  t.V = ctx.window.BhVistun; t.ctx = ctx;
  return t;
}
const SIG = 'data:image/png;base64,AAAA-undirskrift-Onnu';

test('undirskrift: vistuð í tölvunni → komin í símann þegar hann opnar eyðublaðið (localStorage uppfært), ekki hjá öðrum notanda', async () => {
  nytt();
  const tolva = taeki(1), simi = taeki(1), annar = taeki(2);
  assert.equal(await tolva.V.notandi.setja('undirskrift_sjalfgefin', SIG), true);
  await simi.V.notandi.hladaTilLs('undirskrift_sjalfgefin', 'bh_undirskrift_sjalfgefin', 1500);
  assert.equal(simi.ls.bh_undirskrift_sjalfgefin, SIG);
  await annar.V.notandi.hladaTilLs('undirskrift_sjalfgefin', 'bh_undirskrift_sjalfgefin', 1500);
  assert.equal(annar.ls.bh_undirskrift_sjalfgefin, undefined, 'undirskrift Önnu fer aldrei til Bjarna');
});

test('undirskrift: ekkert á þjóninum → staðbundna gildið stendur og fer EKKI sjálfkrafa upp; þjónn niðri → leysist og breytir engu', async () => {
  nytt();
  const t = taeki(1, { bh_undirskrift_sjalfgefin: 'data:staðbundin' });
  await t.V.notandi.hladaTilLs('undirskrift_sjalfgefin', 'bh_undirskrift_sjalfgefin', 1500);
  assert.equal(t.ls.bh_undirskrift_sjalfgefin, 'data:staðbundin');
  assert.equal(KV['bh_notandi:1'], undefined, 'ekkert skrifað nema notandinn vista');
  const nidri = taeki(1, { bh_undirskrift_sjalfgefin: 'data:staðbundin' }, { net: false });
  await nidri.V.notandi.hladaTilLs('undirskrift_sjalfgefin', 'bh_undirskrift_sjalfgefin', 1500);
  assert.equal(nidri.ls.bh_undirskrift_sjalfgefin, 'data:staðbundin');
  assert.equal(await nidri.V.notandi.setja('undirskrift_sjalfgefin', SIG), false, 'vistun sem tekst ekki segir það (viðmótið varar við)');
});

test('undirskrift: ný undirskrift í öðru tæki yfirskrifar skyndiminnið við næstu opnun', async () => {
  nytt();
  const a = taeki(1), b = taeki(1);
  await a.V.notandi.setja('undirskrift_sjalfgefin', 'data:fyrri');
  await b.V.notandi.hladaTilLs('undirskrift_sjalfgefin', 'bh_undirskrift_sjalfgefin', 1500);
  await new Promise((r) => setTimeout(r, 5));
  await a.V.notandi.setja('undirskrift_sjalfgefin', 'data:seinni');
  const b2 = taeki(1, b.ls);   // ný síðuhleðsla hjá b með sama localStorage
  await b2.V.notandi.hladaTilLs('undirskrift_sjalfgefin', 'bh_undirskrift_sjalfgefin', 1500);
  assert.equal(b2.ls.bh_undirskrift_sjalfgefin, 'data:seinni');
});

// ── sniðmát í hubbnum (kóðinn úr index.html) ────────────────────────────────────────────────────────────────────────────────
function blokk(s, fra, til) { const i = s.indexOf(fra), j = s.indexOf(til, i); assert.ok(i >= 0 && j > i, 'fann ekki ' + fra); return s.slice(i, j); }
function hub(t) {
  const kodi = blokk(HUB, "const TEMPLATE_KEY = 'brunaholf-pdf-templates';", "setTimeout(()=>{ hladaSnidmat(true); }, 2500);");
  const ctx = Object.assign({}, t.ctx, { renderTemplates() {}, document: { getElementById: () => null }, setTimeout: (f) => f && 0 });
  ctx.alert = t.ctx.alert;
  vm.createContext(ctx);
  ctx.window = Object.assign(t.ctx.window, { BhVistun: t.V });
  ctx.BhVistun = t.V;
  vm.runInContext(kodi + ';this.api={loadTemplates,saveTemplates,hladaSnidmat};', ctx);
  return ctx.api;
}
const lota = () => new Promise((r) => setTimeout(r, 30));
const S1 = { seljandi: 'Seljandi A', reikningur: 'nr', dags: 'dags' };

test('sniðmát: vistað í tölvunni, komið í símann; eyðing í símanum fylgir í tölvuna', async () => {
  nytt();
  const tolvaT = taeki(1), simiT = taeki(1);
  const tolva = hub(tolvaT), simi = hub(simiT);
  tolva.saveTemplates({ 'Seljandi A': S1 }); await lota();
  assert.deepEqual(nofn(KV['bh_sameiginlegt'].ui), ['pdf:Seljandi A']);
  assert.equal(await simi.hladaSnidmat(true), true);
  assert.deepEqual(JSON.parse(JSON.stringify(simi.loadTemplates())), { 'Seljandi A': S1 });
  const t = simi.loadTemplates(); delete t['Seljandi A']; simi.saveTemplates(t); await lota();
  assert.equal(KV['bh_sameiginlegt'].ui['pdf:Seljandi A'].t, null, 'eyðing er tómt gildi, ekki horfin röð');
  assert.equal(await tolva.hladaSnidmat(true), true);
  assert.deepEqual(JSON.parse(JSON.stringify(tolva.loadTemplates())), {});
});

test('sniðmát: gömul staðbundin sniðmát (fyrir samstillingu) flytjast upp og sjást í hinu tækinu', async () => {
  nytt();
  const gomul = { 'Gamall seljandi': { seljandi: 'Gamall seljandi', reikningur: 'x' } };
  const aT = taeki(1, { 'brunaholf-pdf-templates': JSON.stringify(gomul) }), bT = taeki(1);
  const a = hub(aT), b = hub(bT);
  await a.hladaSnidmat(true); await lota();
  assert.ok(KV['bh_sameiginlegt'].ui['pdf:Gamall seljandi']);
  await b.hladaSnidmat(true);
  assert.deepEqual(JSON.parse(JSON.stringify(b.loadTemplates())), gomul);
});

test('sniðmát: nafn sem var breytt á þessari síðu er ekki yfirskrifað af (eldra) svari þjónsins; þjónn niðri breytir engu', async () => {
  nytt();
  const aT = taeki(1), bT = taeki(1);
  const a = hub(aT), b = hub(bT);
  a.saveTemplates({ 'S': { seljandi: 'S', v: 1 } }); await lota();
  await b.hladaSnidmat(true);
  const nyttB = Object.assign({}, b.loadTemplates(), { 'S': { seljandi: 'S', v: 2 } });
  // b breytir en þjónninn á enn v:1 þar til vistunin er komin — hladaSnidmat má ekki afturkalla breytinguna
  b.saveTemplates(nyttB);
  await b.hladaSnidmat(true);
  assert.equal(b.loadTemplates()['S'].v, 2);
  await lota();
  await a.hladaSnidmat(true);
  assert.equal(a.loadTemplates()['S'].v, 2, 'og breytingin komst á þjóninn');
  const nidri = hub(taeki(1, { 'brunaholf-pdf-templates': JSON.stringify({ X: { seljandi: 'X' } }) }, { net: false }));
  assert.equal(await nidri.hladaSnidmat(true), false);
  assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(nidri.loadTemplates()))), ['X'], 'þjónn niðri: ekkert fjarlægt');
});

test('logo reiknings: vistað í einu tæki → í skyndiminni hins (sameiginlegt, ekki per notandi)', async () => {
  nytt();
  const a = taeki(1), b = taeki(2);
  assert.equal(await a.V.sameiginlegt.setja('logo_reiknings', 'data:image/png;base64,LOGO'), true);
  await b.V.sameiginlegt.hladaTilLs('logo_reiknings', 'brunaholfReikningurLogo', 1500);
  assert.equal(b.ls.brunaholfReikningurLogo, 'data:image/png;base64,LOGO');
});

test('síðurnar tengdar: eydublod.html, email-helper.html og index.html hlaða skriftuna, og engin vistun á „aðeins í þessum vafra" stendur eftir', () => {
  const ey = fs.readFileSync(path.join(ROT, 'eydublod.html'), 'utf8'), em = fs.readFileSync(path.join(ROT, 'email-helper.html'), 'utf8');
  assert.ok(/vistun-taekja\.js/.test(ey) && /vistun-taekja\.js/.test(HUB));
  assert.ok(/BhVistun\.notandi\.setja\('undirskrift_sjalfgefin'/.test(ey) && /BhVistun\.notandi\.hladaTilLs\('undirskrift_sjalfgefin'/.test(ey));
  assert.ok(/drog\.js/.test(em) && /BhDrog\.samstilla\(DRAG, LS_SH\)/.test(em) && /BhDrog\.breytt\(DRAG, LS_SH\)/.test(em));
  assert.ok(!/Logo vistað \(í þessum vafra\)/.test(HUB));
});

// ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
// ÓHÁÐ RÝNI 17.12.2026 — þrjú atriði sem fundust. Hvert próf hér FELLUR á kóðanum áður en þau voru löguð (VERK_ROT=<gamla tréð>).
//   1. [BLOCKER] bh_sameiginlegt var ekki strangt: óinnskráður gat lesið og SKIPT ÚT allri röðinni (þ.m.t. logo á reikningum viðskiptavina).
//   2. Gagnatap: misheppnuð vistun hvarf við endurhleðslu (þjónninn yfirskrifaði localStorage); `eldra` taldist árangur; engin villa; POST á hverri hleðslu.
//   3. Tímastimpill: klukka á undan læsti nafni; sameiginlegu færslurnar báru engan samanburð á þjóninum.
// ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
const VORD = require(path.join(ROT, 'netlify', 'functions', '_vord'));
const HUBBRU = fs.readFileSync(path.join(ROT, 'js', 'hub-bru.js'), 'utf8');
const SAM = 'bh_sameiginlegt';
const patch = (ui) => ({ key: SAM, patch: { ui } });
const LOGO_GILT = 'data:image/png;base64,iVBORw0KGgo=';
const POST = (uid, body, h) => kall(uid, 'POST', { body, h });
const stor = () => JSON.stringify(KV);

// ── 1. strangt hlið og aðeins nefndar færslur ───────────────────────────────────────────────────────────────────────────────
test('bh_sameiginlegt STRANGT: óinnskráður (engin kaka, rusl-kaka, rangur tóki) fær 401 á lestur og skrif — og ekkert er skrifað', async () => {
  nytt();
  await POST(1, patch({ logo_reiknings: { ts: 1, t: LOGO_GILT } }));
  const fyrir = stor();
  const ovirkt = [{}, { cookie: 'hub_user=rusl.rusl' }, { 'x-hub-toki': '1.' + 'a'.repeat(64) }];
  for (const h of ovirkt) {
    assert.equal((await kall(null, 'GET', { q: { key: SAM }, h })).status, 401, 'lestur óinnskráðs: ' + JSON.stringify(h));
    assert.equal((await POST(null, patch({ 'pdf:Illt': { ts: 9, t: { seljandi: 'x' } } }), h)).status, 401, 'skrif óinnskráðs');
    assert.equal((await POST(null, { key: SAM, value: { ui: { logo_reiknings: { ts: 9, t: 'x' } } } }, h)).status, 401, 'heil-röð-skrif óinnskráðs');
  }
  assert.equal(stor(), fyrir, 'röðin er óbreytt');
});

test('bh_sameiginlegt: gildur tóki (innfelld síða) og innskráður starfsmaður komast inn', async () => {
  nytt();
  const toki = await VORD.myntaToki();
  assert.ok(toki, 'tóki fékkst');
  assert.equal((await POST(null, patch({ 'pdf:Tóki': { ts: 5, t: { seljandi: 'T' } } }), { 'x-hub-toki': toki })).status, 200);
  assert.equal((await kall(null, 'GET', { q: { key: SAM }, h: { 'x-hub-toki': toki } })).status, 200);
  assert.equal((await POST(2, patch({ 'pdf:Kaka': { ts: 6, t: { seljandi: 'K' } } }))).status, 200);
  assert.deepEqual(nofn(KV[SAM].ui), ['pdf:Kaka', 'pdf:Tóki']);
});

test('bh_sameiginlegt: skrif sem skipta út allri röðinni (value), patch.top/deep og annað en patch.ui → 400, röðin óbreytt', async () => {
  nytt();
  await POST(1, patch({ 'pdf:A': { ts: 1, t: { seljandi: 'A' } } }));
  const fyrir = stor();
  const slaem = [
    { key: SAM, value: { ui: { logo_reiknings: { ts: 9, t: 'x' } } } },
    { key: SAM, value: {} },
    { key: SAM, value: null },
    { key: SAM, patch: { ui: { 'pdf:B': { ts: 2, t: { s: 1 } } }, top: { ui: {} } } },
    { key: SAM, patch: { ui: { 'pdf:B': { ts: 2, t: { s: 1 } } }, deep: { ui: { 'pdf:A': null } } } },
    { key: SAM, patch: { deep: { ui: { 'pdf:A': null } } } },
    { key: SAM, patch: { top: { x: 1 } } },
    { key: SAM, patch: {} },
    { key: SAM, patch: { ui: {} } },
    { key: SAM, patch: { ui: [1] } },
    { key: SAM, patch: { ui: { 'pdf:B': null } } },          // null = hörð eyðing í hub_state_merge: eyðing er t:null, ekki null
    { key: SAM, patch: { ui: { 'pdf:B': { ts: 1 } } } },      // t vantar
    { key: SAM, patch: { ui: { 'pdf:B': 'x' } } },
  ];
  for (const b of slaem) { const r = await POST(1, b); assert.equal(r.status, 400, JSON.stringify(b).slice(0, 80)); }
  assert.equal(stor(), fyrir);
  assert.equal((await kall(1, 'POST', { hrattBody: '[1]' })).status, 400);
});

test('bh_sameiginlegt: aðeins nöfn pdf:* og logo_reiknings; ein slæm færsla fellir alla beiðnina (ekkert hálfskrifað)', async () => {
  nytt();
  const slaem = ['evil', '__proto__', 'constructor', 'updated_at', 'pdf', 'pdf:', 'PDF:A', 'logo', 'logo_reiknings2', 'xlogo_reiknings', 'pdf:' + 'x'.repeat(101),
    'pdf:a\nb', 'pdf:a\u0000b', '../x', 'bh_drog:1', 'ui'];
  for (const n of slaem) {
    const ui = JSON.parse('{"pdf:Gott":{"ts":1,"t":{"seljandi":"G"}},' + JSON.stringify(n) + ':{"ts":1,"t":{"s":1}}}');   // JSON.parse: „__proto__" verður eiginn lykill
    const r = await kall(1, 'POST', { hrattBody: JSON.stringify({ key: SAM, patch: { ui } }) });
    assert.equal(r.status, 400, 'nafn hafnað: ' + JSON.stringify(n));
  }
  assert.equal(KV[SAM], undefined, 'ekkert skrifað, ekki heldur góða færslan í sömu beiðni');
  const goð = ['pdf:Seljandi ehf. — Ísland', 'pdf:' + 'x'.repeat(100), 'logo_reiknings'];
  for (const n of goð) assert.equal((await POST(1, patch({ [n]: { ts: 1, t: n === 'logo_reiknings' ? LOGO_GILT : { s: 1 } } }))).status, 200, n.slice(0, 20));
});

test('bh_sameiginlegt: stærðarþök — sniðmát, logo, fjöldi í beiðni, fjöldi í röðinni, stór beiðni; logo þarf að vera mynd', async () => {
  nytt();
  assert.equal((await POST(1, patch({ 'pdf:Stort': { ts: 1, t: { a: 'x'.repeat(20001) } } }))).status, 413, 'sniðmát yfir þaki');
  assert.equal((await POST(1, patch({ 'pdf:Ok': { ts: 1, t: { a: 'x'.repeat(19000) } } }))).status, 200, 'sniðmát undir þaki');
  assert.equal((await POST(1, patch({ logo_reiknings: { ts: 1, t: 'data:image/png;base64,' + 'A'.repeat(600000) } }))).status, 413, 'logo yfir þaki');
  for (const t of ['javascript:alert(1)', 'data:text/html;base64,PHNjcmlwdD4=', 'data:image/svg+xml;base64,PHN2Zz4=', 'https://illt.example/x.png', 42, { a: 1 }, '']) {
    assert.equal((await POST(1, patch({ logo_reiknings: { ts: 1, t } }))).status, 400, 'logo ekki mynd: ' + JSON.stringify(t).slice(0, 40));
  }
  assert.equal((await POST(1, patch({ 'pdf:H': { ts: 1, t: 'strengur' } }))).status, 400, 'sniðmát þarf að vera hlutur');
  assert.equal((await POST(1, patch({ 'pdf:H': { ts: 1, t: [1] } }))).status, 400);
  const margir = {}; for (let i = 0; i < 21; i++) margir['pdf:m' + i] = { ts: 1, t: { s: i } };
  assert.equal((await POST(1, patch(margir))).status, 400, '21 nöfn í einni beiðni');
  assert.equal((await kall(1, 'POST', { hrattBody: JSON.stringify(patch({ 'pdf:X': { ts: 1, t: { a: 'x'.repeat(1100000) } } })) })).status, 413, 'beiðni yfir 1 MB');
  nytt();
  for (let i = 0; i < 200; i++) assert.equal((await POST(1, patch({ ['pdf:n' + i]: { ts: 1, t: { s: i } } }))).status, 200, 'færsla ' + i);
  assert.equal((await POST(1, patch({ 'pdf:n200': { ts: 1, t: { s: 1 } } }))).status, 413, 'færsla númer 201 (updated_at telst ekki með)');
  assert.equal((await POST(1, patch({ 'pdf:n7': { ts: 5, t: { s: 'uppfært' } } }))).status, 200, 'núverandi færsla má alltaf uppfæra');
  assert.equal(KV[SAM].ui['pdf:n7'].t.s, 'uppfært');
  nytt();   // röðin öll: mörg stór sniðmát nálgast 1,5 MB þakið
  for (let i = 0; i < 78; i++) assert.equal((await POST(1, patch({ ['pdf:s' + i]: { ts: 1, t: { a: 'x'.repeat(19000) } } }))).status, 200, 'stórt sniðmát ' + i);
  assert.equal((await POST(1, patch({ 'pdf:s78': { ts: 1, t: { a: 'x'.repeat(19000) } } }))).status, 413, 'röðin full (yfir 1,5 MB)');
  assert.equal((await POST(1, patch({ 'pdf:s3': { ts: 9, t: { a: 'y'.repeat(19000) } } }))).status, 200, 'núverandi færslu má enn skipta út í fullri röð');
});

test('bh_notandi: nöfn per notanda eru takmörkuð (30), updated_at fráteknað, röðin öll takmörkuð; núverandi nafn má alltaf uppfæra', async () => {
  nytt();
  const v = (nafn, g, ts = 1) => kall(1, 'POST', { body: { key: 'bh_notandi', nafn, v: g, ts } });
  for (let i = 0; i < 30; i++) assert.equal((await v('nafn' + i, 'x')).status, 200, 'nafn ' + i);
  assert.equal((await v('nafn30', 'x')).status, 413, '31. nafnið');
  assert.equal((await v('nafn3', 'uppfært', 2)).status, 200);
  assert.equal(KV['bh_notandi:1'].ui.nafn3.v, 'uppfært');
  nytt();
  assert.equal((await v('updated_at', 'x')).status, 400, 'updated_at er fráteknað (hub_state_merge skrifar það)');
  for (let i = 0; i < 5; i++) assert.equal((await v('stor' + i, 'x'.repeat(190000))).status, 200);
  assert.equal((await v('stor5', 'x'.repeat(190000))).status, 413, 'röðin yfir 1 MB');
});

test('app-state: POST með meginmál null/fylki er 400 (áður TypeError → 502)', async () => {
  nytt();
  for (const hrattBody of ['null', '[1]', '"x"', '42']) assert.equal((await kall(1, 'POST', { hrattBody })).status, 400, hrattBody);
});

// ── 3. tímastimplar ─────────────────────────────────────────────────────────────────────────────────────────────────────────
test('bh_notandi: klukka á undan læsir ekki nafninu — ts er aldrei geymt framar en klukka þjónsins', async () => {
  nytt();
  const framtid = Date.now() + 10 * 86400000;
  const a = await kall(1, 'POST', { body: { key: 'bh_notandi', nafn: 'undirskrift', v: 'frá-hraðri-klukku', ts: framtid } });
  assert.equal(a.status, 200); assert.ok(!a.j.eldra);
  assert.ok(KV['bh_notandi:1'].ui.undirskrift.ts <= Date.now(), 'geymt ts er ekki í framtíðinni');
  for (const ts of [Infinity, 'x', -5, 0, null]) {
    const r = await kall(1, 'POST', { body: { key: 'bh_notandi', nafn: 'b', v: 'x', ts } });
    assert.ok(r.status === 200 && KV['bh_notandi:1'].ui.b.ts <= Date.now() && KV['bh_notandi:1'].ui.b.ts > 0, 'ólöglegt ts → núna: ' + ts);
  }
  const b = await kall(1, 'POST', { body: { key: 'bh_notandi', nafn: 'undirskrift', v: 'lögmæt-seinni-vistun', ts: Date.now() + 5 } });
  assert.equal(b.status, 200); assert.ok(!b.j.eldra, 'lögmæt vistun komst að');
  assert.equal(KV['bh_notandi:1'].ui.undirskrift.v, 'lögmæt-seinni-vistun');
});

test('bh_sameiginlegt: nýjasti ts ræður PER FÆRSLU á þjóninum — stöðnuð vistun yfirskrifar aldrei nýrra; klukka á undan læsir ekki', async () => {
  nytt();
  const nu = Date.now();
  assert.equal((await POST(1, patch({ 'pdf:S': { ts: nu - 1000, t: { v: 'nytt' } }, 'pdf:T': { ts: nu - 5000, t: { v: 'T1' } } }))).status, 200);
  // eldra tæki (breytti fyrir klukkutíma) sendir S (stöðnuð) og T (nýrri en það sem er á þjóninum) saman
  const r = await POST(2, patch({ 'pdf:S': { ts: nu - 3600000, t: { v: 'gamalt' } }, 'pdf:T': { ts: nu - 100, t: { v: 'T2' } } }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.j.eldra, ['pdf:S']);
  assert.equal(r.j.gildandi['pdf:S'].t.v, 'nytt');
  assert.equal(KV[SAM].ui['pdf:S'].t.v, 'nytt', 'stöðnuð færsla yfirskrifaði ekki');
  assert.equal(KV[SAM].ui['pdf:T'].t.v, 'T2', 'hin færslan í sömu beiðni komst að');
  const ollEldri = await POST(2, patch({ 'pdf:S': { ts: nu - 7200000, t: { v: 'enn-eldra' } } }));
  assert.equal(ollEldri.status, 200); assert.deepEqual(ollEldri.j.eldra, ['pdf:S']); assert.equal(KV[SAM].ui['pdf:S'].t.v, 'nytt');
  // sama ts er endursending sömu breytingar: leyfð (idempotent)
  assert.equal((await POST(1, patch({ 'pdf:S': { ts: nu - 1000, t: { v: 'nytt' } } }))).j.eldra, undefined);
  // eyðingarmerki lýtur sama samanburði
  const eyda = await POST(2, patch({ 'pdf:S': { ts: nu - 9000000, t: null } }));
  assert.deepEqual(eyda.j.eldra, ['pdf:S']); assert.equal(KV[SAM].ui['pdf:S'].t.v, 'nytt');
  // klukka á undan: geymt ts ≤ núna og næsta lögmæta vistun kemst að
  await POST(1, patch({ 'pdf:F': { ts: nu + 10 * 86400000, t: { v: 'hröð-klukka' } } }));
  assert.ok(KV[SAM].ui['pdf:F'].ts <= Date.now());
  const seinna = await POST(2, patch({ 'pdf:F': { ts: Date.now() + 3, t: { v: 'lögmætt' } } }));
  assert.equal(seinna.j.eldra, undefined); assert.equal(KV[SAM].ui['pdf:F'].t.v, 'lögmætt');
  // engir aukalyklar úr beiðninni komast í röðina
  await POST(1, patch({ 'pdf:G': { ts: nu, t: { v: 1 }, aukalykill: 'x' } }));
  assert.deepEqual(Object.keys(KV[SAM].ui['pdf:G']).sort(), ['t', 'ts']);
});

// ── 2. gagnatap í tækinu ────────────────────────────────────────────────────────────────────────────────────────────────────
test('setja skilar false þegar þjónninn svarar eldra (undirskrift og sniðmát) — ekki talið árangur', async () => {
  nytt();
  const a = taeki(1), hae = taeki(1, {}, { skekkja: -3600000 });   // hae: klukka klukkutíma á eftir
  assert.equal(await a.V.notandi.setja('undirskrift_sjalfgefin', 'data:ny'), true);
  const r = await hae.V.notandi.setjaNanar('undirskrift_sjalfgefin', 'data:gomul');
  assert.deepEqual([r.ok, r.astaeda], [false, 'eldra']);
  assert.equal(await hae.V.notandi.setja('undirskrift_sjalfgefin', 'data:gomul'), false);
  assert.equal(KV['bh_notandi:1'].ui.undirskrift_sjalfgefin.v, 'data:ny');
  assert.equal(await a.V.sameiginlegt.setja('pdf:S', { v: 1 }), true);
  const r2 = await hae.V.sameiginlegt.setjaNanar('pdf:S', { v: 'gamalt' });
  assert.deepEqual([r2.ok, r2.astaeda], [false, 'eldra']);
  assert.equal(KV[SAM].ui['pdf:S'].t.v, 1);
  assert.equal(await a.V.sameiginlegt.setja('pdf:S', { v: 2 }), true, 'rétt klukka: kemst að');
});

test('undirskrift: misheppnuð vistun glatast EKKI við endurhleðslu — þjónninn yfirskrifar hana ekki, hún fer upp þegar bakslagið er liðið', async () => {
  nytt();
  const annad = taeki(1);
  await annad.V.notandi.setja('undirskrift_sjalfgefin', 'data:gomul-af-þjóni');
  const ls = { bh_undirskrift_sjalfgefin: 'data:NY-vistud-her' };   // eyðublaðið skrifar localStorage fyrst, svo setja
  const t = taeki(1, ls, { net: false });
  assert.equal(await t.V.notandi.setja('undirskrift_sjalfgefin', 'data:NY-vistud-her'), false);
  assert.ok(Object.keys(JSON.parse(ls['bh_vistun_ohreint:bh_notandi'])).includes('undirskrift_sjalfgefin'), 'merkt óvistað');
  // endurhleðsla með netið komið aftur
  const eftir = taeki(1, ls);
  await eftir.V.notandi.hladaTilLs('undirskrift_sjalfgefin', 'bh_undirskrift_sjalfgefin', 1500);
  assert.equal(ls.bh_undirskrift_sjalfgefin, 'data:NY-vistud-her', 'staðbundna breytingin stendur');
  assert.equal(KV['bh_notandi:1'].ui.undirskrift_sjalfgefin.v, 'data:gomul-af-þjóni', 'bakslag: ekkert sent strax');
  assert.equal(eftir.log.filter((x) => x.method === 'POST').length, 0);
  // bakslagið liðið (tvær mínútur): sama breyting fer upp með SÖMU ts
  const seinna = taeki(1, ls, { skekkja: 120000 });
  await seinna.V.notandi.hladaTilLs('undirskrift_sjalfgefin', 'bh_undirskrift_sjalfgefin', 1500);
  assert.equal(KV['bh_notandi:1'].ui.undirskrift_sjalfgefin.v, 'data:NY-vistud-her');
  assert.equal(ls.bh_undirskrift_sjalfgefin, 'data:NY-vistud-her');
  assert.equal(ls['bh_vistun_ohreint:bh_notandi'], undefined, 'merkið hreinsað þegar þjónninn tók við');
  // og nú ræður þjónninn aftur
  const b = taeki(1); await b.V.notandi.setja('undirskrift_sjalfgefin', 'data:FRA-ODRU-TAEKI');
  const eftirAftur = taeki(1, ls, { skekkja: 240000 });
  await eftirAftur.V.notandi.hladaTilLs('undirskrift_sjalfgefin', 'bh_undirskrift_sjalfgefin', 1500);
  assert.equal(ls.bh_undirskrift_sjalfgefin, 'data:FRA-ODRU-TAEKI');
});

test('undirskrift: óvistuð breyting sem þjónninn telur úrelta (eldra) víkur fyrir nýrra gildi á þjóninum', async () => {
  nytt();
  const ls = { bh_undirskrift_sjalfgefin: 'data:mín-breyting' };
  const slow = taeki(1, ls, { net: false, skekkja: -3600000 });
  await slow.V.notandi.setja('undirskrift_sjalfgefin', 'data:mín-breyting');   // mistekst (net niðri) — breytingin er klukkutíma gömul þegar hún kemst upp
  await taeki(1).V.notandi.setja('undirskrift_sjalfgefin', 'data:nýrra-úr-öðru-tæki');
  const eftir = taeki(1, ls, { skekkja: 7200000, net: true });
  await eftir.V.notandi.hladaTilLs('undirskrift_sjalfgefin', 'bh_undirskrift_sjalfgefin', 1500);
  assert.equal(KV['bh_notandi:1'].ui.undirskrift_sjalfgefin.v, 'data:nýrra-úr-öðru-tæki', 'eldri breyting yfirskrifaði ekki nýrra');
  assert.equal(ls.bh_undirskrift_sjalfgefin, 'data:nýrra-úr-öðru-tæki', 'úrelt breyting vék fyrir gildi þjónsins');
  assert.equal(ls['bh_vistun_ohreint:bh_notandi'], undefined);
});

test('undirskrift: svar þjónsins sem var tekið saman ÁÐUR en vistun fór af stað yfirskrifar ekki nýju vistunina', async () => {
  nytt();
  await taeki(1).V.notandi.setja('undirskrift_sjalfgefin', 'data:GAMALT');
  await new Promise((r) => setTimeout(r, 5));
  const ls = {};
  const t = taeki(1, ls);
  let sleppa; t.haldaGET = new Promise((r) => { sleppa = r; });
  const hleDa = t.V.notandi.hladaTilLs('undirskrift_sjalfgefin', 'bh_undirskrift_sjalfgefin', 1500);   // GET fer af stað og bíður (svarið er GAMALT)
  await new Promise((r) => setTimeout(r, 20));
  ls.bh_undirskrift_sjalfgefin = 'data:NYTT-vistað-á-meðan';
  assert.equal(await t.V.notandi.setja('undirskrift_sjalfgefin', 'data:NYTT-vistað-á-meðan'), true);   // vistað og merkið hreinsað
  sleppa();
  await hleDa;
  assert.equal(ls.bh_undirskrift_sjalfgefin, 'data:NYTT-vistað-á-meðan');
});

test('sniðmát: misheppnuð vistun glatast EKKI við endurhleðslu; villa sýnd; fer upp þegar bakslagið er liðið; eyðing sem mistókst stendur líka', async () => {
  nytt();
  const d0 = hub(taeki(1));
  await d0.saveTemplates({ S: { seljandi: 'S', v: 1 }, E: { seljandi: 'E', v: 1 } }); await lota();
  assert.equal(KV[SAM].ui['pdf:S'].t.v, 1);
  const ls = {};
  const eitt = taeki(1, ls); const d1 = hub(eitt);
  await d1.hladaSnidmat(true);
  assert.equal(d1.loadTemplates().S.v, 1);
  eitt.net = false;
  const nyttSet = d1.loadTemplates(); nyttSet.S = { seljandi: 'S', v: 2 }; delete nyttSet.E;
  assert.equal(await d1.saveTemplates(nyttSet), false, 'saveTemplates skilar false þegar vistun mistekst');
  assert.equal(eitt.skilabod.length, 1, 'villa sýnd notandanum');
  assert.match(eitt.skilabod[0], /EKKI/);
  // endurhleðsla (ný síða, sama localStorage, netið komið)
  const t2 = taeki(1, ls); const d2 = hub(t2);
  await d2.hladaSnidmat(true);
  assert.equal(d2.loadTemplates().S.v, 2, 'breytingin hvarf ekki (áður: yfirskrifuð með v:1 af þjóninum)');
  assert.equal(d2.loadTemplates().E, undefined, 'eyðingin hvarf ekki aftur');
  assert.equal(t2.log.filter((x) => x.method === 'POST').length, 0, 'bakslag: ekki sent strax aftur');
  assert.equal(KV[SAM].ui['pdf:S'].t.v, 1);
  // bakslagið liðið: breytingin fer upp, þjónninn og tækið eru jöfn
  const t3 = taeki(1, ls, { skekkja: 120000 }); const d3 = hub(t3);
  await d3.hladaSnidmat(true);
  await lota();
  assert.equal(KV[SAM].ui['pdf:S'].t.v, 2);
  assert.equal(KV[SAM].ui['pdf:E'].t, null, 'eyðing fylgdi með');
  assert.equal(ls['bh_vistun_ohreint:bh_sameiginlegt'], undefined);
  // annað tæki sér breytinguna
  const d4 = hub(taeki(1)); await d4.hladaSnidmat(true);
  assert.deepEqual(JSON.parse(JSON.stringify(d4.loadTemplates())), { S: { seljandi: 'S', v: 2 } });
});

test('sniðmát: breytt úr eldra tæki (klukka á eftir) → saveTemplates sýnir villu og skilar false; á endanum ræður nýrra gildið á þjóninum', async () => {
  nytt();
  const a = hub(taeki(1));
  await a.saveTemplates({ S: { seljandi: 'S', v: 'nytt' } });
  const ls = {};
  const slowT = taeki(1, ls, { skekkja: -3600000 }); const slow = hub(slowT);
  slowT.ls['brunaholf-pdf-templates'] = JSON.stringify({ S: { seljandi: 'S', v: 'gamalt' } });
  assert.equal(await slow.saveTemplates({ S: { seljandi: 'S', v: 'gamalt-breytt' } }), false);
  assert.match(slowT.skilabod[0], /nýrra í öðru tæki/);
  assert.equal(KV[SAM].ui['pdf:S'].t.v, 'nytt');
  // næsta hleðsla: breytingin er úrelt (þjónninn svarar eldra aftur) og nýrra gildið ræður
  const t2 = taeki(1, ls, { skekkja: 7200000 }); const d2 = hub(t2);
  await d2.hladaSnidmat(true);
  assert.equal(d2.loadTemplates().S.v, 'nytt');
  const ok = taeki(1); const d = hub(ok);
  assert.equal(await d.saveTemplates({ S: { seljandi: 'S', v: 'enn-nýrra' } }), true);
  assert.deepEqual(ok.skilabod, [], 'engin villa þegar vistun tekst');
});

test('sniðmát: vistun sem þjónninn hafnar sífellt er EKKI send aftur á hverri síðuhleðslu (bakslag), en reynd aftur þegar það er liðið', async () => {
  nytt();
  const gomul = { 'Gamall seljandi': { seljandi: 'Gamall seljandi', reikningur: 'x' } };
  const ls = { 'brunaholf-pdf-templates': JSON.stringify(gomul) };
  let postar = 0;
  for (let i = 0; i < 6; i++) {
    const t = taeki(1, ls); t.postStada = 500;
    await hub(t).hladaSnidmat(true); await lota();
    postar += t.log.filter((x) => x.method === 'POST').length;
  }
  assert.equal(postar, 1, 'sex síðuhleðslur → eitt POST (áður: eitt á hverri)');
  assert.ok(JSON.parse(ls['brunaholf-pdf-templates'])['Gamall seljandi'], 'sniðmátið er enn staðbundið');
  // varanleg höfnun (400/413: sama gildi verður aldrei samþykkt) → ekki reynt í 30 daga
  nytt();
  const ls2 = { 'brunaholf-pdf-templates': JSON.stringify(gomul) };
  const stort = taeki(1, ls2); stort.postStada = 413; await hub(stort).hladaSnidmat(true); await lota();
  const seinna = taeki(1, ls2, { skekkja: 7 * 86400000 }); await hub(seinna).hladaSnidmat(true); await lota();
  assert.equal(seinna.log.filter((x) => x.method === 'POST').length, 0, '413 er ekki endurtekið eftir viku');
  // bakslagið liðið og þjónninn kominn í lag → fer upp
  nytt();
  const ls3 = { 'brunaholf-pdf-templates': JSON.stringify(gomul) };
  const bilad = taeki(1, ls3); bilad.postStada = 500; await hub(bilad).hladaSnidmat(true); await lota();
  const gott = taeki(1, ls3, { skekkja: 120000 }); await hub(gott).hladaSnidmat(true); await lota();
  assert.deepEqual(nofn(KV[SAM].ui), ['pdf:Gamall seljandi']);
});

test('sniðmát: þjónninn ræður samt þegar ekkert er óvistað (breyting úr öðru tæki og eyðing sjást)', async () => {
  nytt();
  const a = hub(taeki(1)), bT = taeki(1), b = hub(bT);
  await a.saveTemplates({ X: { seljandi: 'X', v: 1 } });
  await b.hladaSnidmat(true);
  await new Promise((r) => setTimeout(r, 5));
  await a.saveTemplates({ X: { seljandi: 'X', v: 2 } });
  await b.hladaSnidmat(true);
  assert.equal(b.loadTemplates().X.v, 2);
  await a.saveTemplates({});
  await b.hladaSnidmat(true);
  assert.deepEqual(JSON.parse(JSON.stringify(b.loadTemplates())), {});
});

test('logo reiknings: vistun sem mistekst glatast ekki við endurhleðslu; vistun með fullu localStorage sendir ekki gamla gildið síðar', async () => {
  nytt();
  const gamalt = 'data:image/png;base64,R0FNQUxU', nyja = 'data:image/png;base64,TllKQQ==';
  await taeki(1).V.sameiginlegt.setja('logo_reiknings', gamalt);
  await new Promise((r) => setTimeout(r, 5));
  const ls = { brunaholfReikningurLogo: nyja };
  const t = taeki(1, ls, { net: false });
  assert.equal(await t.V.sameiginlegt.setja('logo_reiknings', nyja), false);
  const eftir = taeki(1, ls);
  await eftir.V.sameiginlegt.hladaTilLs('logo_reiknings', 'brunaholfReikningurLogo', 1500);
  assert.equal(ls.brunaholfReikningurLogo, nyja);
  // localStorage fullt hjá kallanda (ekkiMerkja): ekkert merki, svo flutta sendir aldrei úrelt staðbundið gildi yfir þjóninn
  const ls2 = {}; const fullt = taeki(1, ls2, { net: false });
  assert.equal(await fullt.V.sameiginlegt.setja('logo_reiknings', nyja, true), false);
  assert.equal(ls2['bh_vistun_ohreint:bh_sameiginlegt'], undefined);
});

// ── innfelld síða í appinu: tókinn kemur úr hub-bru.js ──────────────────────────────────────────────────────────────────────
function innfellt({ svara = true } = {}) {
  const APP = 'https://slokkvitaeki.netlify.app';
  const ls = {}, hlustar = [], beidnir = [];
  const ctx = {
    console, Promise, JSON, Math, Date, String, Number, Object, Array, Error, Set, URL, Headers, setImmediate, clearTimeout,
    setTimeout: svara ? setTimeout : (f) => { setImmediate(f); return 1; },   // án svars frá appinu bíður hub-bru.js í 6 s — hér strax
    location: { origin: 'https://brunaholf.netlify.app', href: 'https://brunaholf.netlify.app/?embed=1', search: '?embed=1', ancestorOrigins: [APP] },
    document: { referrer: '' },
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
    addEventListener(t, f) { if (t === 'message') hlustar.push(f); },
    fetch: async (url, init = {}) => {
      const u = new URL(String(url), 'https://brunaholf.netlify.app');
      const h = Object.fromEntries(new Headers(init.headers || {}).entries());   // engin kaka: kakan fylgir ekki innfelldri síðu
      beidnir.push({ url: String(url), toki: h['x-hub-toki'] || null });
      const r = await AS.handler({ httpMethod: init.method || 'GET', headers: h, queryStringParameters: Object.fromEntries(u.searchParams), body: init.body });
      return { ok: r.statusCode < 300, status: r.statusCode, json: async () => JSON.parse(r.body || '{}') };
    },
  };
  ctx.window = ctx; ctx.self = ctx; ctx.top = {};
  ctx.parent = { postMessage(d) { if (!svara) return; VORD.myntaToki().then((toki) => setImmediate(() => hlustar.forEach((f) => f({ origin: APP, source: ctx.parent, data: { type: 'hub-toki-svar', id: d.id, toki, gildir_ms: 600000 } })))); } };
  vm.createContext(ctx);
  vm.runInContext(HUBBRU, ctx);
  vm.runInContext(MODULE, ctx);
  return { V: ctx.window.BhVistun, ls, beidnir };
}
test('innfelld síða: hub-bru.js fær tóka frá appinu og lögmæt vistun (sniðmát og logo) kemst í gegnum STRANGA hliðið; án tóka er hún hafnað', async () => {
  nytt();
  const t = innfellt();
  assert.equal(await t.V.sameiginlegt.setja('pdf:Innfellt', { seljandi: 'I' }), true);
  assert.equal(await t.V.sameiginlegt.setja('logo_reiknings', LOGO_GILT), true);
  assert.ok(t.beidnir.length >= 2 && t.beidnir.every((b) => /^\d+\.[0-9a-f]{64}$/.test(b.toki || '')), 'x-hub-toki á hverju kalli');
  assert.deepEqual(nofn(KV[SAM].ui), ['logo_reiknings', 'pdf:Innfellt']);
  assert.deepEqual(await t.V.sameiginlegt.lesa('pdf:Innfellt'), { seljandi: 'I' });
  const an = innfellt({ svara: false });
  assert.equal(await an.V.sameiginlegt.setja('pdf:Illt', { seljandi: 'x' }), false, 'appið svarar ekki → enginn tóki → 401');
  assert.equal(an.beidnir[0].toki, null);
  assert.equal(KV[SAM].ui['pdf:Illt'], undefined);
});

test('index.html: hub-bru.js (tókinn) er hlaðin á undan vistun-taekja.js og saveTemplates/hladaSnidmat nota merkingar og villu', () => {
  assert.ok(HUB.indexOf('/js/hub-bru.js') > 0 && HUB.indexOf('/js/hub-bru.js') < HUB.indexOf('/js/vistun-taekja.js'));
  assert.ok(!/_tmplBreytt/.test(HUB), 'minnisbundna _tmplBreytt (týnist við endurhleðslu) er farin');
  assert.ok(/BhVistun\.sameiginlegt\.setjaNanar\('pdf:'/.test(HUB) && /V\.flutta\(/.test(HUB) && /V\.varid\(/.test(HUB));
});

// ── Röð sem er ekki til enn er ekki villa (30.12.2026) ──────────────────────────────────────────────────────────────────────
// Mælt 30.12.2026: hver síða hubbsins fékk 404 á GET /api/app-state?key=bh_sameiginlegt. Röðin verður fyrst til þegar einhver vistar sniðmát
// eða logo, en hubbinn les hana 2,5 s eftir hverja hleðslu (hladaSnidmat). Tóm röð svarar nú 200 með tómu gildi, eins og bh_notandi og bh_drog.
// hub_state VERÐUR áfram að svara 404: samstilling hubbsins les 404 sem „þjónninn á ekkert enn" (_serverHasRecord = false).
test('bh_sameiginlegt: röðin er ekki til enn → 200 með tómu gildi (ekki 404), lestur býr ekki til röð; óinnskráður fær áfram 401', async () => {
  nytt();
  const r = await kall(1, 'GET', { q: { key: SAM } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.j.value, { ui: {} });
  assert.equal(r.j.updated_at, null);
  assert.equal(KV[SAM], undefined, 'lestur býr ekki til röð');
  assert.equal((await kall(null, 'GET', { q: { key: SAM } })).status, 401, 'hliðið stendur þótt röðin sé ekki til');
  assert.equal((await kall(null, 'GET', { q: { key: SAM }, h: { cookie: 'hub_user=rusl.rusl' } })).status, 401, 'rusl-kaka');
  const toki = await VORD.myntaToki();
  assert.equal((await kall(null, 'GET', { q: { key: SAM }, h: { 'x-hub-toki': toki } })).status, 200, 'innfelld síða með gildan tóka');
});

test('app-state: aðrir lyklar svara áfram 404 þegar röðin er ekki til (samstilling hub_state les 404 sem „þjónninn á ekkert enn")', async () => {
  nytt();
  for (const key of ['hub_state', 'ky_settings', 'maeting_notur', 'multitool_settings', 'timavera_gogn_syn', 'kvittanir_templates']) {
    assert.equal((await kall(1, 'GET', { q: { key } })).status, 404, key);
  }
  assert.equal((await kall(1, 'GET', { q: { key: 'ekki_til' } })).status, 400, 'óþekktur lykill');
  assert.ok(/status === 404[\s\S]{0,200}_serverHasRecord = false/.test(HUB), 'hubbinn treystir á 404 fyrir hub_state');
});

// Sama staða á flipanum Skýrslur: röðin cg_reports verður fyrst til þegar notandi vistar skýrslu (mælt 30.12.2026: engin röð, 404 við hverja
// teikningu flipans). Eini lesandinn (renderSkyrslur) tekur aðeins við fylki með innihaldi, svo tómt fylki breytir engu hjá honum.
test('cg_reports: röðin er ekki til enn → 200 með tómu fylki (ekki 404), ekkert skrifað; lesandinn tekur aðeins fylki með innihaldi', async () => {
  nytt();
  const r = await kall(1, 'GET', { q: { key: 'cg_reports' } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.j, { value: [], updated_at: null });
  assert.equal(KV.cg_reports, undefined, 'lestur býr ekki til röð');
  assert.ok(/app-state\?key=cg_reports[\s\S]{0,160}Array\.isArray\(j\.value\) && j\.value\.length/.test(HUB), 'renderSkyrslur hunsar tómt gildi');
  // vistuð röð skilar sér óbreytt
  await kall(1, 'POST', { body: { key: 'cg_reports', value: [{ name: 'Prófun', ids: ['CG-01'] }] } });
  assert.deepEqual((await kall(1, 'GET', { q: { key: 'cg_reports' } })).j.value, [{ name: 'Prófun', ids: ['CG-01'] }]);
});

test('venjuleg hleðsla hubbsins á tómum þjóni: lestur sniðmáta og logos fær ekkert 404 og breytir engu', async () => {
  nytt();
  const t = taeki(1), stodur = [];
  const saekja = t.ctx.fetch;
  t.ctx.fetch = async (...a) => { const r = await saekja(...a); stodur.push(r.status); return r; };
  assert.equal(await hub(t).hladaSnidmat(true), false, 'ekkert á þjóninum → ekkert breytist');
  await t.V.sameiginlegt.hladaTilLs('logo_reiknings', 'brunaholfReikningurLogo', 1500);
  assert.ok(stodur.length >= 1, 'hubbinn las röðina');
  assert.deepEqual(stodur.filter((s) => s !== 200), [], 'allar beiðnir svöruðu 200');
  assert.equal(JSON.stringify(await t.V.sameiginlegt.kort()), '{}');   // hluturinn er smíðaður í vm-samhenginu: borinn saman sem texti
  assert.equal(KV[SAM], undefined, 'ekkert skrifað á þjóninn');
  assert.deepEqual(t.ls, {}, 'ekkert skrifað í vafrann');
});

test('vafrinn þolir áfram eldri þjón sem svarar 404 á tóma röð: tómt, ekki villa', async () => {
  nytt();
  const t = taeki(1);
  t.ctx.fetch = async () => ({ ok: false, status: 404, json: async () => ({ error: 'Not found' }) });
  assert.equal(JSON.stringify(await t.V.sameiginlegt.kort()), '{}', '404 = ekkert vistað enn (null væri „náðist ekki“)');
  assert.equal(await t.V.sameiginlegt.lesa('logo_reiknings'), null);
});
