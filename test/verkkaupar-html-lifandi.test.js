// verkkaupar.html (24.12.2026): síðan bar fastan lista frá 19.07.2026. Hún á að sýna lifandi reikninga og tíma, halda handskráðum gögnum,
// og segja „Gögn frá 19.07.2026" þegar lifandi staða næst ekki. Skrifta síðunnar er keyrð í vm með gervi-DOM; svarið er uppdiktað.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'verkkaupar.html'), 'utf8');
const SKRIFTA = [...HTML.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('let DATA='));
const NU = new Date(), AR = NU.getFullYear(), M0 = 1;

function sida(svar, skrif) {
  const el = new Map();
  const stak = (id) => { if (!el.has(id)) el.set(id, { id, innerHTML: '', textContent: '', value: '', hidden: id === 'gamalt', style: {}, classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null }); return el.get(id); };
  const s = { console: { warn() {}, log() {}, error() {} }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, URL, URLSearchParams, Date, Math, JSON, Intl, encodeURIComponent, location: { search: '', href: 'https://x.test/verkkaupar.html' },
    localStorage: { getItem: () => null, setItem() {} }, alert: (t) => skrif.push(['alert', t]), confirm: () => true,
    fetch: async (url, o = {}) => {
      if (o.method && o.method !== 'GET') { skrif.push([o.method, String(url), o.body]); return { ok: true, status: 200, json: async () => ({}), text: async () => '' }; }
      if (String(url).includes('lifandi=1')) { if (!svar) return { ok: false, status: 502 }; return { ok: true, status: 200, json: async () => svar }; }
      return { ok: true, status: 200, json: async () => [], text: async () => '[]' };
    },
    document: { getElementById: stak, querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, createElement: () => stak('nytt'), body: stak('body') } };
  s.window = s; s.self = s; s.kpis = stak('kpis'); s.gamalt = stak('gamalt');
  vm.createContext(s);
  vm.runInContext(SKRIFTA + ';globalThis.__p={data:()=>DATA,totals,unbilledHrs,mState,eftirKr,togglePaid};', s);
  return { s, el, stak };
}
const bida = async (s) => { for (let i = 0; i < 50 && vm.runInContext('BID', s); i++) await new Promise((r) => setImmediate(r)); for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const r = (nr, upphaed, stada, o) => Object.assign({ inv_key: 'payday|' + nr, tilvisun: String(nr), utgafudagur: AR + '-01-05', gjalddagi: AR + '-01-15', eindagi: null, upphaed, stada, annad_ar: false }, o);
const SVAR = {
  ar: AR, generated_at: NU.toISOString(), ogreitt: { n: 2, kr: 186000 },
  greidendur: [
    { kt: '111111-1119', nafn: 'Prófunarfélag', reikningar: [r(1, 124000, 'ogreitt'), r(2, 500000, 'greitt'), r(3, 70000, 'falid'), r(4, 90000, 'merkt')] },
    { kt: null, nafn: 'Félag án kennitölu', reikningar: [r(5, 62000, 'ogreitt', { annad_ar: true, utgafudagur: (AR - 1) + '-11-01' })] },
  ],
  verk: [
    { verk: 'Gata 1', samheiti: [], kt: '111111-1119', kunni: 'Prófunarfélag', flokkur: 'timavinna', klst: 30, manudir: [{ m: M0, klst: 30, eftir: 12, eftir_kr: 120000 }] },
    { verk: 'Gata 2', samheiti: [], kt: null, kunni: null, flokkur: 'utan_verdskrar', klst: 8, manudir: [{ m: M0, klst: 8, eftir: 8, eftir_kr: 80000 }] },
  ],
};

test('útistandandi á síðunni er talan úr svarinu; greitt, merkt og falið telst ekki; greitt frá í sumar sést ekki sem ógreitt', async () => {
  const { s, el } = sida(SVAR, []); await bida(s);
  const D = s.__p.data();
  assert.equal(D.reduce((a, c) => a + s.__p.totals(c).out, 0), SVAR.ogreitt.kr);
  assert.equal(el.get('gamalt').hidden, true);
  assert.match(el.get('sidu-sub').textContent, /öll ár/);
});

test('aðeins tímar sem eru ekki á reikningi teljast eftir; verk án greiðanda fær eigið kort', async () => {
  const { s } = sida(SVAR, []); await bida(s);
  const D = s.__p.data(), a = D.find((c) => c.kt === '111111-1119'), b = D.find((c) => /^Gata 2/.test(c.nafn));
  assert.equal(s.__p.unbilledHrs(a), 12); assert.equal(s.__p.eftirKr(a), 120000);
  assert.ok(b, 'Gata 2 á að sjást'); assert.equal(s.__p.unbilledHrs(b), 8);
});

test('tengiliðir, möppur og póstar úr gamla listanum týnast ekki', async () => {
  const gamli = JSON.parse(vm.runInNewContext('JSON.stringify(' + /let DATA=(\[[\s\S]*?\]);\n/.exec(SKRIFTA)[1] + ')'));
  const { s } = sida(SVAR, []); await bida(s);
  const D = s.__p.data(), tel = (l) => l.reduce((a, c) => a + ((c.emails || []).length) + (c.drive ? 1 : 0) + (c.contact ? 1 : 0), 0);
  assert.ok(tel(gamli) > 100); assert.equal(tel(D), tel(gamli));
});

test('náist lifandi staðan ekki sést borðinn „Gögn frá 19.07.2026" með hlekk á Kröfu yfirlit', async () => {
  const { s, el } = sida(null, []); await bida(s);
  assert.equal(el.get('gamalt').hidden, false);
  assert.match(HTML, /id="gamalt"[^>]*hidden><b>Gögn frá 19\.07\.2026<\/b>[\s\S]{0,300}#krofuyfirlit/);
});

test('✓ merkja greitt skrifar sameiginlega merkið (/api/debtors), svo allar síður segi það sama', async () => {
  const skrif = []; const { s } = sida(SVAR, skrif); await bida(s);
  const a = s.__p.data().find((c) => c.kt === '111111-1119');
  await s.__p.togglePaid(a.kt, a.inv.findIndex((i) => i.tilvisun === '1'));
  assert.deepEqual(skrif.map((x) => [x[0], x[1], JSON.parse(x[2])]), [['POST', '/api/debtors', { action: 'mark', inv_key: 'payday|1', paid: true }]]);
  assert.equal(s.__p.totals(a).out, 0);
});

test('✓ merkja greitt spyr fyrst (númer, nafn og upphæð); sé hætt við er ekkert skrifað', async () => {
  const skrif = [], spurt = []; const { s } = sida(SVAR, skrif); await bida(s); s.confirm = (t) => { spurt.push(t); return false; };
  const a = s.__p.data().find((c) => c.kt === '111111-1119'), nr = a.inv.findIndex((i) => i.tilvisun === '1');
  await s.__p.togglePaid(a.kt, nr);
  assert.equal(skrif.length, 0); assert.equal(a.inv[nr].stada, 'ogreitt'); assert.equal(spurt.length, 1);
  assert.match(spurt[0], /^Reikningur 1 · .+ · [\d.]+ kr/); assert.match(spurt[0], /á neinni síðu/);
});

test('27.12.2026: vistun sem bregst segir frá sér og breytir engu á skjánum', async () => {
  const skrif = []; const { s } = sida(SVAR, skrif); await bida(s);
  const fyrra = s.fetch;
  s.fetch = async (u, o = {}) => (o.method === 'POST' ? { ok: false, status: 401 } : fyrra(u, o));
  const kt = '111111-1119';
  const adur = JSON.stringify(s.__p.data().find((x) => x.kt === kt)._stM || {});
  await vm.runInContext("toggleManad('111111-1119', 1)", s);
  assert.equal(JSON.stringify(s.__p.data().find((x) => x.kt === kt)._stM || {}), adur);
  assert.ok(skrif.some((x) => x[0] === 'alert' && /vistaðist ekki/.test(x[1])));
  s.fetch = async () => ({ ok: true, status: 201 });
  await vm.runInContext("toggleManad('111111-1119', 1)", s);
  assert.notEqual(JSON.stringify(s.__p.data().find((x) => x.kt === kt)._stM), adur);
});

test('27.12.2026: síðurnar tvær senda starfsmannatáknið (töflurnar eru lokaðar óinnskráðum)', () => {
  for (const f of ['verkkaupar.html', 'vidskiptavinir.html']) {
    const h = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), a = h.indexOf('/js/sb-starfstok.js'), b = h.indexOf('supabase-js@2');
    assert.ok(a > 0 && (b < 0 || a < b), f);
  }
});
