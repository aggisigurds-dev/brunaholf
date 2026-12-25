// Próf: klofningur hubbsins (tools/kljufa-hub.cjs). cf048d58 / acef0934, 25.12.2026.
//
// AF HVERJU: index.html var 2,08 MB og vafrinn sótti allan kóðann aftur eftir hverja birtingu. Föllin búa nú í hub/*.js sem
// vafrinn geymir. Hér er varið að (1) skráin haldist lítil, (2) enginn kóði týnist né sé til á tveimur stöðum, (3) prófin sem
// lesa kóða hubbsins lesi hann ALLAN — próf sem finnur ekkert má ekki verða grænt af því.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const K = require('../tools/kljufa-hub.cjs');
const ROT = path.join(__dirname, '..');
const INDEX = fs.readFileSync(path.join(ROT, 'index.html'), 'utf8').replace(/\r\n/g, '\n');

test('hubbinn er heill: hver hub/-skrá hlaðin einu sinni á undan kjarnanum, ekkert fall tvisvar, engin keyrsla á efsta stigi', () => {
  assert.deepEqual(K.athuga(ROT), []);
});

test('index.html er undir 400 KB (vafrinn endursækir hana í hverri opnun)', () => {
  const kb = Buffer.byteLength(INDEX) / 1000;
  assert.ok(kb < 400, `index.html er ${kb.toFixed(0)} KB. Keyrðu: node tools/kljufa-hub.cjs — það færir ný föll í hub/`);
});

test('hubTexti() skilar öllum kóða hubbsins, líka því sem býr í hub/ — annars yrðu hin prófin græn af engu', () => {
  const heilt = K.hubTexti();
  assert.ok(Buffer.byteLength(heilt) > 1.5e6, 'samsettur hub er of lítill: ' + Buffer.byteLength(heilt));
  assert.ok(!heilt.includes('/hub/') && !/\/\*§[\w$]+\*\//.test(heilt), 'klofningsmerki standa eftir í samsettum texta');
  for (const f of K.skrarI(INDEX)) {
    const butar = K.lesaButa(fs.readFileSync(path.join(ROT, 'hub', f), 'utf8'));
    assert.ok(butar.length > 0, 'hub/' + f + ' ber engan //§-bút');
    for (const b of butar) { assert.ok(heilt.includes(b.texti), b.nafn + ' vantar í samsettan texta'); assert.match(b.texti, new RegExp('function\\*? ?' + b.nafn.replace(/\$/g, '\\$') + '\\s*\\('), b.nafn); }
  }
});

test('hub/-skrárnar mega geymast: hausinn er langur, slóðin ber hass og byggingin endurreiknar hann', () => {
  const toml = fs.readFileSync(path.join(ROT, 'netlify.toml'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(toml, /for = "\/hub\/\*"\n  \[headers\.values\]\n    Cache-Control = "public, max-age=31536000"/);
  assert.match(toml, /^\s*command = "node tools\/check-inline-js\.cjs && node tools\/kljufa-hub\.cjs --merkja && /m);
  for (const m of INDEX.matchAll(/<script\b[^>]*src="\/hub\/[^>]*>/g)) {
    assert.match(m[0], /\?v=[0-9a-f]{10}"/); assert.doesNotMatch(m[0], /\b(defer|async)\b/, 'verður að keyra á undan kjarnanum');
  }
});

// ── tólið sjálft á litlum hub í bráðabirgðamöppu ─────────────────────────────────────────────────────────────────────────
const STORT = 'x'.repeat(11000);
const LITIL = '<body>\n<script src="/js/a.js"></script>\n<script>\n/* ====================== STATE & DEFAULTS ===== */\nconst A=1; // hali á A\n// um b\n'
  + 'function b(){ return "$& $1 <\\/script>"; }\nlet C=b\n;/* rétt á undan stóra */\nasync function stora(){ return `' + STORT + '`; }\nfunction d(){} window.d=d;\n\nif(A) window.e=1;\n</script>\n</body>\n';
function mappa(html) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-hub-')); fs.mkdirSync(path.join(d, 'tools'));
  for (const f of ['kljufa-hub.cjs', 'check-inline-js.cjs']) fs.copyFileSync(path.join(ROT, 'tools', f), path.join(d, 'tools', f));
  fs.writeFileSync(path.join(d, 'index.html'), html);
  return { d, les: (f) => fs.readFileSync(path.join(d, f), 'utf8'), skrifa: (f, t) => fs.writeFileSync(path.join(d, f), t), til: (f) => fs.existsSync(path.join(d, f)),
    keyra: (...a) => { const r = spawnSync(process.execPath, [path.join(d, 'tools', a[0]), ...a.slice(1)], { cwd: d, encoding: 'utf8' }); return { kodi: r.status, ut: r.stdout + r.stderr }; } };
}
const klofin = (t) => { const m = mappa(LITIL), r = m.keyra('kljufa-hub.cjs'); if (/acorn fannst ekki/.test(r.ut)) { t.skip('þetta Node ber ekki acorn'); return null; } assert.equal(r.kodi, 0, r.ut); return m; };

test('klýfur, keyrir eins, er endurkeyranlegt og fer aftur saman upp á bæti', (t) => {
  const m = klofin(t); if (!m) return;
  assert.ok(m.til('hub/stora.js') && m.til('hub/sameiginlegt.js'));
  const eftir = m.les('index.html');
  assert.ok(eftir.includes('const A=1; // hali á A') && eftir.includes('window.d=d;') && !eftir.includes(STORT));
  // sama niðurstaða þegar skrifturnar eru keyrðar í röð og þegar allt var ein skrifta
  const vm = require('node:vm');
  const keyra = (kodar) => { const s = { }; s.window = s; const c = vm.createContext(s); for (const k of kodar) vm.runInContext(k, c); return vm.runInContext('JSON.stringify([typeof b, b(), typeof stora, typeof d, d===window.d, window.e, C===b, A])', c); };
  const inni = (h) => [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((x) => x[1]);
  const hub = K.skrarI(eftir).map((f) => m.les('hub/' + f));
  assert.equal(keyra([...hub, inni(eftir).pop()]), keyra(inni(LITIL)));
  assert.match(m.keyra('kljufa-hub.cjs').ut, /^óbreytt/); assert.equal(m.les('index.html'), eftir);
  assert.equal(m.keyra('check-inline-js.cjs').kodi, 0);
  assert.equal(m.keyra('kljufa-hub.cjs', '--saman').kodi, 0); assert.equal(m.les('index.html'), LITIL); assert.ok(!m.til('hub/stora.js'));
});

test('nýtt fall í kjarnanum færist í hub/ við næstu keyrslu og breyting í hub/ fær nýtt ?v=', (t) => {
  const m = klofin(t); if (!m) return;
  m.skrifa('index.html', m.les('index.html').replace('if(A)', 'function nytt(){ return 7; }\nif(A)'));
  assert.match(m.keyra('kljufa-hub.cjs').ut, /^klofið/); assert.match(m.les('hub/sameiginlegt.js'), /function nytt\(\)/);
  const v = () => /stora\.js\?v=(\w+)/.exec(m.les('index.html'))[1], fyrir = v();
  m.skrifa('hub/stora.js', m.les('hub/stora.js').replace('return `x', 'return `y'));
  assert.equal(m.keyra('kljufa-hub.cjs', '--merkja').kodi, 0); assert.notEqual(v(), fyrir);
});

test('byggingin FELLUR á biluðum klofningi: skrá vantar, óhlaðin skrá, fall á tveimur stöðum, keyrsla á efsta stigi, málvilla', (t) => {
  const bila = (f, von) => { const m = klofin(t); if (!m) return; f(m); const r = m.keyra('check-inline-js.cjs'); assert.equal(r.kodi, 1, von + '\n' + r.ut); assert.match(r.ut, von); };
  bila((m) => fs.unlinkSync(path.join(m.d, 'hub', 'stora.js')), /hleður hub\/stora\.js sem er ekki til/);
  bila((m) => m.skrifa('hub/auka.js', '//§ q\nfunction q(){}\n'), /hub\/auka\.js er til en index\.html hleður henni ekki/);
  bila((m) => m.skrifa('index.html', m.les('index.html').replace('if(A)', 'function b(){ return 2; }\nif(A)')), /fallið b er á tveimur stöðum/);
  bila((m) => m.skrifa('hub/stora.js', m.les('hub/stora.js') + 'window.x=stora;\n'), /keyrir kóða á efsta stigi/);
  bila((m) => m.skrifa('hub/stora.js', m.les('hub/stora.js') + 'function (\n'), /hub\/stora\.js/);
});

test('tólið neitar því sem það getur ekki fært án þess að breyta hegðun, og yfirskrifar ekki hub/ úr gamalli skrá', (t) => {
  const neitar = (html, von) => { const m = mappa(html), r = m.keyra('kljufa-hub.cjs'); if (/acorn fannst ekki/.test(r.ut)) return t.skip('þetta Node ber ekki acorn'); assert.notEqual(r.kodi, 0, r.ut); assert.match(r.ut, von); assert.equal(m.les('index.html'), html); };
  neitar(LITIL.replace('if(A)', 'function b(){}\nif(A)'), /skilgreint tvisvar/);
  neitar(LITIL.replace('let C=b\n;', 'let C=b;document.currentScript;'), /currentScript/);
  neitar(LITIL.replace('function d(){} window.d=d;', 'let q=C\nfunction d(){}\n(0,window).d=d;'), /breytti um merkingu/);
  const m = klofin(t); if (!m) return;
  m.skrifa('index.html', LITIL); assert.match(m.keyra('kljufa-hub.cjs').ut, /óklofin en hub\/ er til/); assert.equal(m.les('index.html'), LITIL);
});
