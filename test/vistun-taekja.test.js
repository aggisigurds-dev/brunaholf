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
const HUB = fs.readFileSync(path.join(ROT, 'index.html'), 'utf8');

function kaka(uid) {
  const gogn = Buffer.from(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + 3600, v: PW })).toString('base64url');
  return 'hub_user=' + gogn + '.' + crypto.createHmac('sha256', LEYND).update(gogn).digest('base64url');
}
const kall = async (uid, method, { q = {}, body } = {}) => {
  const r = await AS.handler({ httpMethod: method, headers: uid ? { cookie: kaka(uid) } : {}, queryStringParameters: q, body: body && JSON.stringify(body) });
  return { status: r.statusCode, j: JSON.parse(r.body || '{}') };
};
const nytt = () => { KV = {}; };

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
  assert.deepEqual(Object.keys(g).sort(), ['pdf:Seljandi A', 'pdf:Seljandi B']);
});

// ── tæki ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function taeki(uid = 1, ls = {}, { net = true } = {}) {
  const t = { uid, ls, net };
  const gluggi = { addEventListener() {} };
  gluggi.self = gluggi.top = gluggi;
  const ctx = {
    console, Promise, JSON, Math, Date, String, Number, Object, Array, Error, Set,
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
    window: gluggi, document: { getElementById: () => null }, setTimeout, clearTimeout,
    fetch: async (url, init = {}) => {
      if (!t.net) throw new Error('netið niðri');
      const u = new URL(url, 'https://brunaholf.test');
      const r = await kall(t.uid, init.method || 'GET', { q: Object.fromEntries(u.searchParams), body: init.body && JSON.parse(init.body) });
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
  assert.deepEqual(Object.keys(KV['bh_sameiginlegt'].ui), ['pdf:Seljandi A']);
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
