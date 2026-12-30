// Framendalagfæringar 24.12.2026: íslenskt talnasnið, Reikningagerð í síma, lifandi forsíða, ártöl og takkarnir í hausnum.
// Föllin eru lesin beint úr skránum svo prófið mæli kóðann sem er borinn fram. Keyrsla: node --test test/framendi-20261224.test.js
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROT = path.join(__dirname, '..');
const les = (f) => fs.readFileSync(path.join(ROT, f), 'utf8');
const INDEX = require('../tools/kljufa-hub.cjs').hubTexti(),   // allur kóði hubbsins, líka hub/
  THEME = les('css/theme.css');

// Klippir út `function nafn(...) { … }` með því að telja slaufur.
function fall(kodi, nafn) {
  const i = kodi.indexOf('function ' + nafn + '(');
  assert.ok(i >= 0, 'fallið ' + nafn + ' finnst ekki');
  let d = 0, j = kodi.indexOf('{', i + kodi.slice(i).indexOf(')'));
  for (let k = j; k < kodi.length; k++) { if (kodi[k] === '{') d++; else if (kodi[k] === '}' && --d === 0) return kodi.slice(i, k + 1); }
  throw new Error('fallið ' + nafn + ' lokast ekki');
}
// Date sem er frosin á gefnum tíma, líka fyrir skrár sem eru hlaðnar í vm.
function klukka(iso) {
  const t = new Date(iso).getTime();
  return class extends Date { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } };
}
const JAN27 = '2027-01-02T10:00:00', DES26 = '2026-12-24T10:00:00';

// ── h1 ──
test('talnasniðið hleðst á undan öllum öðrum skriftum á hverri síðu hubbsins', () => {
  const sidur = fs.readdirSync(ROT).filter((f) => f.endsWith('.html') && f !== '404.html');
  const an = [];
  for (const f of sidur) {
    const s = les(f), i = s.indexOf('/js/islenskt-snid.js');
    const fyrsta = [...s.matchAll(/<script\b[^>]*>/g)].find((m) => !/villuvakt\.js|islenskt-snid\.js/.test(m[0]));
    if (i < 0 || (fyrsta && fyrsta.index < i)) an.push(f);
  }
  assert.deepEqual(an, []);
});

test('NLSH-lokatala: reiturinn sýnir kommu og sama tala les sig til baka', () => {
  const s = les('js/nlsh-stada.js');
  const ctx = vm.createContext({});
  vm.runInContext(fall(s, 'innTala') + ';' + fall(s, 'lokGildi'), ctx);
  for (const v of [216.63, 197.5, 0, 1234, 1234.5]) {
    ctx.v = v;
    assert.equal(vm.runInContext('lokGildi({ value: innTala(v) })', ctx), v);
  }
  assert.match(s, /value="\$\{innTala\(/);
});

test('klst í Kröfu yfirliti er ekki snúið úr kommu í punkt eftir á', () => {
  assert.doesNotMatch(INDEX, /const kl = v =>[^\n]*toLocaleString\('is-IS'\)\.replace\('\.', ','\)/);
});

// ── h2 ──
test('tímabilsvalið í Reikningagerð: sömu gildi, texti úr sama mánaðalista og hausarnir', () => {
  const sel = INDEX.match(/<select id="rg-window"[\s\S]*?<\/select>/)[0];
  const gildi = [...sel.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...gildi].sort(), ['12', '6', '8', 'ytd']);
  assert.doesNotMatch(sel, /Okt|Maí/);
  for (const [nu, vaent] of [[DES26, ['2026-05', '2026-12']], [JAN27, ['2026-06', '2027-01']]]) {
    const ctx = vm.createContext({ Date: klukka(nu), $win: { value: '8' } });
    vm.runInContext(fall(INDEX, 'buildMonthList') + ';' + fall(INDEX, 'monthLabel'), ctx);
    const m = vm.runInContext("buildMonthList('8')", ctx);
    assert.deepEqual([m[0], m[m.length - 1], m.length], [...vaent, 8]);
    assert.equal(vm.runInContext("buildMonthList('ytd').length", ctx), nu === JAN27 ? 1 : 12);
  }
});

test('Reikningagerð skrunar í eigin kassa með nafnadálkinn límdan', () => {
  assert.match(INDEX, /#rg-grid-host\{[^}]*overflow-x:auto/);
  assert.match(INDEX, /\.rg-col-name\{[^}]*position:sticky;left:0/);
});

// ── h3 ──
test('forsíðan: ófengin tala er „ómælt", aldrei 0', () => {
  const ctx = vm.createContext({});
  vm.runInContext(fall(INDEX, 'yfTala'), ctx);
  const f = (x) => { ctx.x = x; return vm.runInContext('yfTala(x)', ctx); };
  for (const x of [null, undefined, '', NaN, 'villa']) assert.equal(f(x), 'ómælt');
  assert.equal(f(0), '0');
  assert.equal(f(75), '75');
});

test('forsíðan: drög mánaðarins sleppa sendum, sameinuðum og öðrum mánuðum', () => {
  const ctx = vm.createContext({});
  vm.runInContext(INDEX.match(/const YF_MAN = [^\n]*/)[0] + '\n' + fall(INDEX, 'yfDrog'), ctx);
  ctx.rows = [
    { status: 'draft', work_month: '2027-01' }, { status: 'draft', work_month: '2026-12' }, { status: 'overdue', work_month: '2026-12' },
    { status: 'draft', work_month: '2026-12', payday_invoice_id: 'x' }, { status: 'draft', work_month: '2027-01', merged_into: 3 },
    { status: 'sent', work_month: '2027-01' }, { status: 'draft', work_month: '2026-04' },
  ];
  ctx.nu = new Date(2027, 0, 2);
  const d = vm.runInContext('yfDrog(rows, nu)', ctx);
  assert.deepEqual([d.manNafn, d.nuna.length, d.fyrriNafn, d.sidast.length], ['janúar', 1, 'desember', 2]);
});

test('forsíðan ber ekki lengur fastar tölur frá apríl', () => {
  const s = fall(INDEX, 'renderYfirlit');
  assert.doesNotMatch(s, /Apríl reikningar|68 (úttektir|á eftir|bíða)|Bokhald forwarding/);
  assert.match(s, /\/api\/veidin\?tolur=uttektir/);
  assert.doesNotMatch(s, /[^a-zA-Z_]nu\.getFullYear/, 'breytan heitir nuna í renderYfirlit');
});

// ── b4 ──
test('lykiltölur standa í 2 dálkum í síma', () => {
  const simi = THEME.slice(THEME.indexOf('@media(max-width:560px){\n  .kyf-cards'.replace('\n', THEME.includes('\r\n') ? '\r\n' : '\n')));
  assert.match(simi.slice(0, 200), /\.kyf-cards\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.doesNotMatch(THEME, /\.kyf-cards\{grid-template-columns:1fr\}/);
  for (const f of ['index.html', 'nlsh.html']) assert.match(f === 'index.html' ? INDEX : les(f), /max-width:560px\)\{\.nl-cards\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

// ── b7 ──
test('📷 og + eru í hausnum, til einu sinni hvor og fljóta ekki yfir efninu', () => {
  const haus = INDEX.match(/<header class="topbar">[\s\S]*?<\/header>/)[0];
  for (const id of ['fab', 'fabSs']) {
    assert.match(haus, new RegExp('id="' + id + '"'));
    assert.equal(INDEX.split('id="' + id + '"').length, 2);
  }
  assert.doesNotMatch(INDEX, /\.fab(-screenshot)?\{\s*position:fixed/);
  assert.match(INDEX, /\$fab\.onclick/);
  assert.match(INDEX, /getElementById\('fabSs'\)\.onclick/);
});

// ── h4: klukkan á 02.01.2027 ──
function hladaFall(skra, nu, svor) {
  const slodir = [];
  const m = { exports: {} };
  const ctx = vm.createContext({
    module: m, exports: m.exports, console, URLSearchParams, Date: klukka(nu), Map, Set,
    process: { env: { SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_ROLE_KEY: 'k', HUB_VORD_STIG: 'slokkt' } },
    require: (n) => (/_vord/.test(n) ? { vafinn: (h) => h } : require(n.startsWith('.') ? path.join(ROT, 'netlify/functions', n) : n)),
    fetch: async (u) => { const s = decodeURIComponent(String(u)); slodir.push(s); const r = svor(s); return { ok: r !== null, status: r === null ? 400 : 200, headers: new Headers({ 'content-range': '0-0/0' }), json: async () => r || [], text: async () => 'dálkur er ekki til' }; },
  });
  vm.runInContext(les('netlify/functions/' + skra), ctx);
  const h = m.exports._innra || m.exports.handler;
  return { slodir, kall: async (q) => { const r = await h({ httpMethod: 'GET', headers: {}, queryStringParameters: q }); return { kodi: r.statusCode, body: JSON.parse(r.body) }; } };
}

test('kerfi-kort: órukkuð skýrsla 2026 stendur áfram eftir áramót og 2027 bætist við', async () => {
  const svor = (s) => {
    if (s.includes('v_kerfi_kort?select=id,kennitala')) return [];
    if (s.includes('v_kerfi_kort')) return [{ id: 1, r26: 1, i26: 0, n_unlinked: 0 }, { id: 3, r26: 0, i26: 0, n_unlinked: 0 }];
    if (s.includes('vidskiptategund=eq.bud')) return [];
    if (s.includes('customer_documents')) return [
      { customer_base_id: 1, doc_type: 'uttektarskyrsla', year: 2026 }, { customer_base_id: 2, doc_type: 'uttektarskyrsla', year: 2026 },
      { customer_base_id: 3, doc_type: 'uttektarskyrsla', year: 2027 }, { customer_base_id: 4, doc_type: 'uttektarskyrsla', year: 2026 }, { customer_base_id: 4, doc_type: 'reikningur', year: 2026 }];
    if (s.includes('customers_base')) return [1, 2, 3, 4].map((id) => ({ id, kennitala: String(id).repeat(10) }));
    if (s.includes('solur')) return [{ customer_kt: '2222222222', created_at: '2027-01-02T09:00:00Z' }];   // desemberskoðun rukkuð í janúar
    return [];
  };
  const { kall } = hladaFall('kerfi-kort.js', JAN27, svor);
  const t = (await kall({ tobill: '1' })).body;
  assert.deepEqual([...t.ids].sort(), [1, 3]);
  assert.deepEqual(t.ar, { 1: [2026], 3: [2027] });
  const k = (await kall({})).body.customers;
  assert.deepEqual(k.map((c) => [c.r26, c.r27, c.i27]), [[1, 0, 0], [0, 1, 0]]);
});

test('doc-matrix: sjálfgefna tímabilið nær til ársins í ár', async () => {
  const { kall } = hladaFall('doc-matrix.js', JAN27, () => []);
  assert.deepEqual((await kall({})).body.years, [2023, 2024, 2025, 2026, 2027]);
  assert.deepEqual((await kall({ from: '2025', to: '2026' })).body.years, [2025, 2026]);
  assert.match(les('customer.html'), /doc-matrix\?from=2023&to=' \+ new Date\(\)\.getFullYear\(\)/);
});

test('veidin ?tolur=uttektir: óskoðaðir 2026 halda tölu og ártali eftir áramót', async () => {
  const s = les('netlify/functions/veidin.js');
  for (const [rod, vaent] of [[{ i_arsskodun: 589, buid_2026: 514, eftir_2026: 75 }, { ar: 2026, i_arsskodun: 589, buid: 514, eftir: 75 }],
    [{ ar: 2027, i_arsskodun: 589, buid_2026: 0, eftir_2026: 589 }, { ar: 2027, i_arsskodun: 589, buid: 0, eftir: 589 }],
    [{}, { ar: 2026, i_arsskodun: null, buid: null, eftir: null }]]) {
    const ctx = vm.createContext({ Date: klukka(JAN27), sbGet: async () => [rod], json: (k, b) => b });
    vm.runInContext('async ' + fall(s, 'uttektirHamur'), ctx);
    assert.deepEqual({ ...(await vm.runInContext('uttektirHamur()', ctx)) }, vaent);
  }
});

test('Jarvis-listarnir fylgja ári svarsins, ekki föstu 2026', () => {
  const m = { exports: {} };
  vm.runInContext(les('js/veidi-listar.js'), vm.createContext({ module: m, Date: klukka(JAN27) }));
  const VL = m.exports;
  const u = VL.uppgjor('rukkud_an_skyrslu', { nuna: { dags: '2027-01-02' }, listar: { rukkud_an_skyrslu: [{ site_id: 1, nafn: 'A' }] } }, 1);
  assert.match(u.radir[0].astaeda, /^Reikningur 2027 .* úttektarskýrsla 2027\.$/);
  assert.match(VL.astaedaPar({ kind: 'uttekt', yr: 2026, stada: 'vantar_reikning', n_report: 1 }), /^Úttekt 2026:/);
});

test('VSK-línan í bókhaldsstöðunni sýnir næsta gjalddaga', () => {
  const w = {};
  vm.runInContext(les('js/bokhald-stada.js'), vm.createContext({ window: w, document: {} }));
  const f = (a, m, d) => { const v = w.bokStada._vskTimabil(new Date(a, m - 1, d)); return [v.ar, v.man.join(), v.gjalddagi]; };
  assert.deepEqual(f(2026, 12, 7), [2026, '09,10', '2026-12-07']);   // var harðkóðað svona
  assert.deepEqual(f(2026, 12, 24), [2026, '11,12', '2027-02-05']);
  assert.deepEqual(f(2027, 1, 2), [2026, '11,12', '2027-02-05']);
  assert.deepEqual(f(2027, 2, 6), [2027, '01,02', '2027-04-05']);
  assert.deepEqual(f(2026, 4, 1), [2026, '01,02', '2026-04-07']);    // 5.4.2026 er páskadagur
});

test('tækjalisti úr skýrslu skrifar ekki yfir staði sem voru skoðaðir 2026 eða síðar', () => {
  const s = les('netlify/functions/skyrsla-bunadur.js');
  const skil = s.match(/return ([^\n]*last_year_inspected[^\n]*);/)[1];
  const f = (a) => vm.runInNewContext(skil, { a });
  assert.deepEqual([{}, { last_year_inspected: 2025 }, { last_year_inspected: 2026 }, { field_inspected_year: 2027 }].map(f), [true, true, false, false]);
});

test('engin föst 2026-ártöl eftir á síðunum sem voru lagaðar', () => {
  assert.doesNotMatch(les('multitool.html'), /NEW_CO_YEARS = \[2025, 2026\]/);
  assert.doesNotMatch(INDEX, /gr_month = '2026-05'|klst árið 2026'\],/);
  assert.doesNotMatch(les('kerfiskort.html'), /<th>2025<\/th><th>2026<\/th>/);
});
