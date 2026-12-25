// Próf: vafri sem hefur aldrei séð stöðu þjónsins má ekki senda sjálfgefna flipa, hnappa eða layout yfir þá vistuðu (25.12.2026).
// Keyrsla: node --test test/hub-state-lokun.test.js
//
// Samstillingarkóðinn er tekinn óbreyttur úr index.html og keyrður gegn hermdum þjóni sem sameinar eins og hub_state_merge.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const HUB = require('../tools/kljufa-hub.cjs').hubTexti(path.join(process.env.VERK_ROT || path.join(__dirname, '..'), 'index.html'));   // allur kóði hubbsins, líka hub/
const fra = HUB.indexOf('let _syncTimer = null;'), til = HUB.indexOf('function setSyncBadge(mode)');
assert.ok(fra > 0 && til > fra, 'samstillingarkaflinn fannst í index.html');
const KODI = HUB.slice(fra, til);

const afrit = (v) => JSON.parse(JSON.stringify(v));
const SJALFGEFID = () => ({ tabs: [{ id: 'a', label: 'A' }], buttons: [{ id: 'nr' + Math.random(), label: 'Sjálfgefinn' }], bakendiLinks: [], ui: { layout: 'sidebar', appsScriptUrl: '' } });
const VISTAD = () => ({ tabs: [{ id: 'a', label: 'Nafnið mitt' }, { id: 'b', label: 'Eigin flipi' }], buttons: [{ id: 'x1', label: 'Minn hnappur' }], bakendiLinks: [],
  ui: { layout: 'compact', layout_ts: 5, appsScriptUrl: 'https://vistad', vidmot: { sia: { v: 'gamalt', ts: 100 } } } });

function thjonn(value) {
  const t = { value, bilad: false, hangir: false, postar: [] };
  t.fetch = async (url, init = {}) => {
    const post = init.method === 'POST';
    if (post) t.postar.push(JSON.parse(init.body));
    if (t.hangir) return new Promise(() => {});
    if (t.bilad) return { ok: false, status: 500, json: async () => ({}) };
    if (!post) return t.value ? { ok: true, status: 200, json: async () => ({ value: afrit(t.value) }) } : { ok: false, status: 404, json: async () => ({}) };
    const b = JSON.parse(init.body);
    if (!b.patch) t.value = afrit(b.value);
    else {
      const ui = Object.assign({}, t.value && t.value.ui);
      for (const [k, v] of Object.entries(b.patch.ui || {})) { if (v === null) delete ui[k]; else ui[k] = v; }
      for (const [k, m] of Object.entries(b.patch.deep || {})) {
        ui[k] = Object.assign({}, ui[k]);
        for (const [sk, v] of Object.entries(m)) { if (v === null) delete ui[k][sk]; else if (!(k === 'vidmot' && ui[k][sk] && v.ts < ui[k][sk].ts)) ui[k][sk] = v; }
      }
      t.value = Object.assign({}, t.value, b.patch.top, { ui });
    }
    return { ok: true, status: 200, json: async () => ({ value: afrit(t.value) }) };
  };
  return t;
}
function vafri(th, ls = {}) {
  const hl = {}, timar = [];
  const ctx = {
    console, JSON, Math, Date, Promise, Set, Map, Object, Array, String, Number, Error, STORAGE_KEY: 'hub',
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } },
    window: { addEventListener: (n, f) => { hl[n] = f; } }, document: { visibilityState: 'visible', addEventListener() {} },
    setTimeout: (f, ms) => { timar.push({ f, ms }); return timar.length; }, clearTimeout: (n) => { if (n && timar[n - 1]) timar[n - 1].f = null; }, setInterval: () => 1,
    fetch: th.fetch, ensureNewTabs() {}, renderTabs() {}, renderActive() {}, applyDeepLinkTab() {}, setSyncBadge: (m) => { ctx.merki = m; },
    state: ls.hub ? JSON.parse(ls.hub) : SJALFGEFID(),
  };
  vm.createContext(ctx);
  vm.runInContext(KODI, ctx);
  const bid = () => new Promise((r) => setTimeout(r, 5));
  return { ctx, ls, timar, bid, loka: () => hl.pagehide(), saekja: () => vm.runInContext('syncFromServer()', ctx), senda: () => vm.runInContext('syncToServer()', ctx),
    smella: (k, v) => { ctx.save = () => {}; vm.runInContext(`vidmotSetja(${JSON.stringify(k)}, ${JSON.stringify(v)})`, ctx); },
    async timi() { const t = timar.splice(0).filter((x) => x.f); for (const x of t) await x.f(); await bid(); return t.map((x) => x.ms); } };
}

for (const [heiti, bilun] of [['svarið barst aldrei', 'hangir'], ['lesturinn féll', 'bilad']]) {
  test('nýr vafri lokar síðunni og ' + heiti + ': ekkert fer upp, vistuðu fliparnir haldast', async () => {
    const th = thjonn(VISTAD()); th[bilun] = true;
    const v = vafri(th); v.saekja(); await v.bid(); v.loka(); await v.bid();
    assert.deepEqual(th.postar, []); assert.deepEqual(th.value, VISTAD());
  });
}
test('nýr vafri vistar áður en staðan næst: sótt er fyrst, sjálfgefið fer aldrei yfir vistað', async () => {
  const th = thjonn(VISTAD()); const v = vafri(th);
  await v.senda(); await v.timi();
  for (const p of th.postar) assert.ok(p.patch && !p.patch.top.tabs && !p.patch.top.buttons && !('layout' in p.patch.ui), 'sjálfgefið sent: ' + JSON.stringify(p));
  assert.equal(th.value.buttons[0].label, 'Minn hnappur'); assert.equal(th.value.tabs.length, 2);
  assert.equal(v.ctx.state.tabs[0].label, 'Nafnið mitt'); assert.equal(v.ctx.state.ui.layout, 'compact');
});
test('val sem smellt er á áður en staðan næst glatast ekki: það fer eitt upp við lokun', async () => {
  const th = thjonn(VISTAD()); const v = vafri(th);
  v.smella('sia', 'nytt'); v.loka(); await v.bid();
  assert.equal(th.postar.length, 1); assert.deepEqual(Object.keys(th.postar[0].patch.deep), ['vidmot']);
  assert.deepEqual(th.postar[0].patch.top, {}); assert.deepEqual(th.postar[0].patch.ui, {});
  assert.equal(th.value.ui.vidmot.sia.v, 'nytt'); assert.equal(th.value.buttons[0].label, 'Minn hnappur');
});
test('þjónninn niðri: reynt aftur með vaxandi bið og svo tekið við stöðunni', async () => {
  const th = thjonn(VISTAD()); th.bilad = true; const v = vafri(th);
  await v.senda(); assert.equal(v.ctx.merki, 'offline');
  assert.deepEqual(await v.timi(), [2000]); th.bilad = false; assert.deepEqual(await v.timi(), [4000]);
  assert.equal(v.ctx.state.tabs[0].label, 'Nafnið mitt'); assert.equal(v.ctx.merki, 'synced'); assert.equal(th.value.tabs.length, 2);
});
test('vél sem þekkir stöðuna sendir áfram sína breytingu við lokun, og aðeins hana', async () => {
  const th = thjonn(VISTAD()); const v = vafri(th); await v.saekja();
  v.ctx.state.tabs[1].label = 'Endurnefndur'; v.loka(); await v.bid();
  assert.deepEqual(Object.keys(th.postar[0].patch.top), ['tabs']); assert.equal(th.value.tabs[1].label, 'Endurnefndur');
  // Endurhleðsla: skyndimyndin lifir í localStorage, svo ósend breyting fer upp þótt lesturinn falli.
  v.ls.hub = JSON.stringify(Object.assign(afrit(v.ctx.state), { buttons: [{ id: 'x1', label: 'Nýtt heiti' }] }));
  const v2 = vafri(th, v.ls); v2.loka(); await v2.bid();
  assert.equal(th.value.buttons[0].label, 'Nýtt heiti');
});
test('tómur þjónn (404): fyrsta vélin leggur til grunninn eins og áður', async () => {
  const th = thjonn(null); const v = vafri(th); await v.saekja(); await v.timi();
  assert.equal(th.value.tabs[0].label, 'A'); assert.equal(th.value.ui.layout, 'sidebar');
});
