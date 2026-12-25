// Próf: hæg load()-föll hrynja ekki þegar notandinn fer af síðunni á meðan beðið er (16.12.2026, villa #8, Verkefnalisti f19c0503).
// Keyrsla: node --test test/villa8-farinn.test.js
//
// AF HVERJU: villa #8 — „Cannot set properties of null (setting 'innerHTML')" sem unhandledrejection, síðast 14.12.2026 á
// #vinnubok. Staflinn benti á load() á Deginum: verkstaðakallið var enn í gangi þegar notandinn skipti um síðu og
// #dg-mail var horfið. Sama mynstur er á fleiri síðum og villur-taflan safnar þeim öllum á eina línu.
// Það sem má aldrei bila: ekkert þessara falla kastar þegar hólfin hverfa á meðan beðið er.
// VERK_INDEX=<slóð> keyrir prófið á annarri útgáfu af index.html (t.d. origin/main fyrir lagfæringu — á þá að falla).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = require('../tools/kljufa-hub.cjs').hubTexti(process.env.VERK_INDEX || path.join(__dirname, '..', 'index.html'));   // allur kóði hubbsins, líka hub/

// Klippir út fallið sem hefst á `haus` (leitað frá `eftir`) og endar á fyrsta `}` með sama inndrætti.
function fall(haus, eftir) {
  const a = eftir ? SRC.indexOf(eftir) : 0;
  assert.ok(a >= 0, eftir + ' finnst');
  const i = SRC.indexOf(haus, a);
  assert.ok(i >= 0, haus + ' finnst');
  const inndr = SRC.slice(SRC.lastIndexOf('\n', i) + 1, i).replace(/\S.*$/, '');
  const j = SRC.indexOf('\n' + inndr + '}\n', i);
  return SRC.slice(i, j + inndr.length + 2);
}

// Hermd síða: hólf eru til þar til `farinn` verður satt (notandinn fór) — þá finnst ekkert og gömlu hólfin eru aftengd.
function sida() {
  const s = { farinn: false };
  const hlutur = () => ({
    innerHTML: '', textContent: '', value: '', style: {}, disabled: false, onclick: null, oninput: null,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, appendChild() {}, insertAdjacentElement() {}, remove() {},
    querySelector() { return s.farinn ? null : hlutur(); }, querySelectorAll() { return []; },
    get isConnected() { return !s.farinn; },
  });
  const hlutir = {};
  const finna = id => (s.farinn ? null : (hlutir[id] = hlutir[id] || hlutur()));
  s.hlutur = finna;
  s.document = { getElementById: finna, querySelector: finna, querySelectorAll: () => [], createElement: hlutur, body: hlutur() };
  s.$view = { querySelector: finna, querySelectorAll: () => [] };
  return s;
}

const svar = (json, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => json });

function umhverfi(s, auka) {
  return Object.assign({
    document: s.document, $view: s.$view, console, Promise, Error, TypeError, Math, Date, JSON, String, Number, Array, Object,
    Set, Map, URLSearchParams, encodeURIComponent, window: {},
    esc: x => String(x), escapeHtml: x => String(x), escapeAttr: x => String(x), num: x => String(x), kr: x => String(x),
    card: () => '', balCol: () => '', monthLabelStatic: x => String(x),
    renderAll() {}, renderSummary() {}, renderChips() {}, renderActions() {}, renderList() {},
  }, auka);
}

async function keyra(s, ctx, kodi, nafn, args = []) {
  vm.runInNewContext(kodi + '\nthis.__f = ' + nafn + ';', ctx);
  await assert.doesNotReject(async () => ctx.__f(...args));
  assert.strictEqual(s.farinn, true, 'prófið verður að hafa náð kallinu þar sem notandinn fer');
}

test('Dagurinn: notandinn fer meðan verkstaðakallið er í gangi → engin villa (staflinn á #8)', async () => {
  const s = sida();
  const ctx = umhverfi(s, {
    $meta: s.hlutur('dg-meta'), $refresh: s.hlutur('dg-refresh'), goTab() {}, teiknaYfirlit() {},
    fmtDate: x => String(x), relTime: x => String(x), relDays: x => String(x),
    fetch: async url => {
      if (url.startsWith('/api/worksites')) { s.farinn = true; return svar({ summary: {} }); }
      if (url.startsWith('/api/data-sources-status')) return svar({ sources: [], recent_emails: [], email_accounts: [] });
      return svar({}, false);
    },
  });
  await keyra(s, ctx, fall("async function load(){\n    $meta.textContent = 'Sækir…';"), 'load');
});

for (const [nafn, haus, meta, slod] of [
  ['Tímavera', "async function load(force){\n", 'tv-meta', '/api/timavera?'],
  ['Þjónustuver pósta', "async function load(){\n", 'sp-meta', '/api/email-tasks?'],
  ['Verkstaðir', "async function load(force){\n", 'ws-meta', '/api/worksites?'],
  ['Samkeppni', "async function load(force){\n", 'cmp-meta', '/api/competitors'],
]) {
  // Fallið er fundið á eina staðnum þar sem það skrifar „Sækir…" í sitt meta-hólf (beint eða um breytu).
  const kodi = () => {
    const merki = SRC.indexOf("getElementById('" + meta + "')");
    assert.ok(merki > 0, meta + ' finnst');
    const i = SRC.lastIndexOf('  ' + haus, merki);
    assert.ok(i > 0, 'load() fyrir ' + meta);
    const j = SRC.indexOf('\n  }\n', i);
    return SRC.slice(i, j + 4);
  };
  const ctxFyrir = (s, fetch) => umhverfi(s, {
    fetch, $refresh: s.hlutur('refresh'), selectedYear: 2026, filterStatus: 'all', qVal: '', lastData: null,
    tvSia: () => ({ flokkar: [], starfsmadur: '' }),
  });
  test(nafn + ': notandinn fer meðan beðið er og svarið er villa → engin villa', async () => {
    const s = sida();
    const ctx = ctxFyrir(s, async url => { assert.ok(url.startsWith(slod), url); s.farinn = true; return svar({ error: 'nei' }, false); });
    await keyra(s, ctx, kodi(), 'load', [false]);
  });
  test(nafn + ': notandinn fer og netið bregst → engin villa', async () => {
    const s = sida();
    const ctx = ctxFyrir(s, async () => { s.farinn = true; throw new Error('net niðri'); });
    if (meta === 'sp-meta' || meta === 'ws-meta') {   // þessi tvö hafa ekkert catch: netvillan sjálf fer upp, ekki null-villa
      vm.runInNewContext(kodi() + '\nthis.__f = load;', ctx); await assert.rejects(() => ctx.__f([false]), /net niðri/); return;
    }
    await keyra(s, ctx, kodi(), 'load', [false]);
  });
}

test('Hreyfingar: notandinn fer meðan beðið er → engin villa', async () => {
  const s = sida();
  const ctx = umhverfi(s, { fetch: async () => { s.farinn = true; return svar({ totals: {}, customers: [], generated_at: '2026-12-16T00:00:00Z' }); } });
  await keyra(s, ctx, fall('async function load(){', "const ySel=document.getElementById('hy-year');\n    try{ const saved"), 'load');
});

test('Skuldunautar: notandinn fer meðan beðið er → engin villa', async () => {
  const s = sida();
  const ctx = umhverfi(s, { fetch: async () => { s.farinn = true; return svar({ totals: {}, aging: [], vintages: [], debtors: [], generated_at: '2026-12-16T00:00:00Z' }); } });
  await keyra(s, ctx, fall("async function load(){\n    const meta=document.getElementById('sk-meta')"), 'load');
});

test('Punktar og stöður: notandinn fer meðan beðið er → teikna() ekki kallað og engin villa', async () => {
  const s = sida();
  let teiknad = 0;
  const ctx = umhverfi(s, {
    api: async () => { s.farinn = true; return {}; }, NOTES: [], STADA: null, TENG: null, sel: null, finnaSel: () => null,
    teikna() { teiknad++; s.$view.querySelector('#ds-inn').innerHTML = 'x'; },
  });
  await keyra(s, ctx, fall("async function load(){\n    try{\n      const [n, s, tg]"), 'load');
  assert.strictEqual(teiknad, 0);
});

for (const [hvad, fetchSvar] of [['svarið er autt', () => svar({ rows: [] })], ['netið bregst', () => { throw new Error('net niðri'); }]]) {
  test('Redder-glugginn: lokaður meðan beðið er og ' + hvad + ' → engin villa', async () => {
    const s = sida();
    const ctx = umhverfi(s, {
      bhWorksiteNames: async () => [], openModal() {}, closeModal() {},
      fetch: async () => { s.farinn = true; return fetchSvar(); },
    });
    await keyra(s, ctx, fall('async function rgOpenEfniEditor('), 'rgOpenEfniEditor', ['Verk', '2026-11']);
  });
}

// Forsíðan (Yfirlit): mætingin kemur eftir að síðan er teiknuð. Fallið er samstillt svo keðjan sjálf er klippt út og keyrð;
// hver höfnun sem sleppur úr henni fellir prófið.
const maetingKedja = () => {
  const i = SRC.indexOf("    fetch('/api/timavera-dagar?days=3'", SRC.indexOf('function renderYfirlit('));
  assert.ok(i > 0, 'mætingarsóknin á Yfirliti finnst');
  const endi = "\n      });\n";
  const j = SRC.indexOf(endi, SRC.indexOf('}).catch(', i));
  return SRC.slice(i, j + endi.length).replace('fetch(', 'this.__p = fetch(');
};
for (const [hvad, fetchSvar] of [
  ['svarið kemur', () => svar({ days: [{ date: '2026-12-16', staff: [{ employee: 'Prófari', in: '08:00', hours: 4, projects: [{ project: 'Verk' }] }] }] })],
  ['svarið er autt', () => svar({ days: [] })],
  ['netið bregst', () => { throw new Error('net niðri'); }],
]) {
  test('Yfirlit: notandinn fer meðan mætingin er á leiðinni og ' + hvad + ' → engin villa', async () => {
    const s = sida();
    const ctx = umhverfi(s, { fetch: async () => { s.farinn = true; return fetchSvar(); } });
    vm.runInNewContext(maetingKedja(), ctx);
    await assert.doesNotReject(() => ctx.__p);
    assert.strictEqual(s.farinn, true);
  });
}
test('Yfirlit: sitji notandinn kyrr teiknast mætingin og villan sést í bandinu', async () => {
  for (const [fetchSvar, vaenta] of [
    [() => svar({ days: [{ date: '2026-12-16', staff: [{ employee: 'Prófari', in: '08:00', hours: 4, projects: [{ project: 'Verk' }] }] }] }), /Prófari/],
    [() => { throw new Error('net niðri'); }, /Tókst ekki/],
  ]) {
    const s = sida();
    const ctx = umhverfi(s, { fetch: async () => fetchSvar() });
    vm.runInNewContext(maetingKedja(), ctx);
    await ctx.__p;
    assert.match(s.hlutur('yf-maeting-list').innerHTML, vaenta);
  }
});
