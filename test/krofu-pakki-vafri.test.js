// Vafra-hlið „📑 PDF-pakki til yfirferðar“ (19.12.2026): textinn eftir niðurhal, kallið á þjóninn (gervi-fetch) og tengingin í Kröfu yfirliti.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const K = require('../js/krofu-pakki.js');
const idx = require('../tools/kljufa-hub.cjs').hubTexti();   // allur kóði hubbsins, líka hub/

test('samantekt: fjöldi krafna sem fengu síður, blaðsíður, stærð — og hvað vantar per krafa', () => {
  const s = K.samantekt({ pageCount: 7, bytes: 1572864, krofur: [
    { ws: 'Heklu reitur', wm: '2026-11', bls_fra: 2, bls_til: 5, vantar: [] },
    { ws: 'Fjarðagata 13-15', wm: '2026-02', bls_fra: 0, bls_til: 0, vantar: ['Enginn Efnislisti vistaður', 'Engin Tímaskýrsla vistuð'] },
    { ws: 'Nesvellir 4', wm: '2026-09', bls_fra: 6, bls_til: 7, vantar: [] },
  ] });
  assert.strictEqual(s.yfirskrift, '2 kröfur · 7 blaðsíður · 1,5 MB');
  assert.deepStrictEqual(s.vantar, [
    { krafa: 'Fjarðagata 13-15 · febrúar 2026', hvad: 'Enginn Efnislisti vistaður' },
    { krafa: 'Fjarðagata 13-15 · febrúar 2026', hvad: 'Engin Tímaskýrsla vistuð' },
  ]);
  assert.strictEqual(K.samantekt({ pageCount: 3, krofur: [{ ws: 'A', wm: '2026-01', bls_fra: 2, bls_til: 3, vantar: [] }] }).yfirskrift, '1 krafa · 3 blaðsíður');
  assert.strictEqual(K.samantekt({ pageCount: 4, bytes: 40646, krofur: [{ ws: 'A', wm: '2026-01', bls_fra: 2, bls_til: 4, vantar: [] }] }).yfirskrift, '1 krafa · 4 blaðsíður · 40 KB');   // ekki „0 MB“
});

test('saekja: sendir kröfurnar í réttri röð, skilar Blob úr base64 og lætur villur þjónsins ná til notandans', async () => {
  let sent = null;
  const pdf = Buffer.from('%PDF-1.4 prufa');
  global.fetch = async (url, o) => {
    sent = { url, o };
    return { ok: true, status: 200, json: async () => ({ ok: true, base64: pdf.toString('base64'), filename: 'Kroufur-til-yfirferdar-2026-12-19.pdf', pageCount: 3, bytes: pdf.length, krofur: [] }) };
  };
  const items = [{ ws: 'B', wm: '2026-11', kunni: 'K', upphaed: 5, klst: 1 }, { ws: 'A', wm: '2026-10' }];
  const r = await K.saekja(items);
  assert.strictEqual(sent.url, '/api/krofu-pakki');
  assert.strictEqual(sent.o.method, 'POST');
  assert.deepStrictEqual(JSON.parse(sent.o.body).krofur.map((x) => x.ws), ['B', 'A']);           // röðin sem hakað var
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.filename, 'Kroufur-til-yfirferdar-2026-12-19.pdf');
  assert.strictEqual(Buffer.from(await r.blob.arrayBuffer()).toString(), '%PDF-1.4 prufa');
  assert.strictEqual(r.blob.type, 'application/pdf');

  global.fetch = async () => ({ ok: false, status: 413, json: async () => ({ ok: false, error: 'Pakkinn er 5 MB — of stór.', krofur: [{ ws: 'B' }] }) });
  const stor = await K.saekja(items);
  assert.strictEqual(stor.ok, false); assert.match(stor.villa, /of stór/); assert.strictEqual(stor.krofur.length, 1);

  global.fetch = async () => ({ ok: false, status: 401, json: async () => ({ error: 'Innskráning' }) });
  assert.match((await K.saekja(items)).villa, /innskráð/);

  global.fetch = async () => ({ ok: false, status: 504, json: async () => { throw new Error('html'); } });
  assert.match((await K.saekja(items)).villa, /of lengi/);

  global.fetch = async () => { throw new Error('net'); };
  assert.match((await K.saekja(items)).villa, /sambandi/);
});

// ── tengingin í index.html (kóðinn býr í lokun Kröfu yfirlits og verður ekki keyrður án vafra — svo hér er athugað að hann sé allur tengdur) ──
test('index.html: skriftan er hlaðin, stikan er í skelinni og hakreitir eru bæði á röðum og fyrirtækjaspjöldum', () => {
  assert.match(idx, /<script src="\/js\/krofu-pakki\.js\?v=[^"]+" defer><\/script>/);
  assert.match(idx, /<div class="kyf-pk-bar"/);
  assert.match(idx, /class="kyf-pk-chk"/);
  assert.match(idx, /class="kyf-pk-co"/);
  assert.match(idx, /const PK = window\.bhKrofuPakki;/);
  assert.match(idx, /PK\.saekja\(/);
  assert.match(idx, /PK\.nidurhal\(/);
  // hakið er teiknað í röðinni sjálfri, á undan sameina-hakinu
  assert.ok(idx.indexOf('${pakkiHak(') > 0 && idx.indexOf('${pakkiHak(') < idx.indexOf("${t2chk||''}<span class=\"ky-caret2\">"));
});

test('index.html: HVER röð fær hakreit (Agnar 19.12: „leyfðu mér að haka við hvað sem er“) — líka Payday-kröfur og kröfur án verkstaðar/mánaðar', () => {
  const m = /function pakkiHaegt\(inv\)\{([^}]*)\}/.exec(idx);
  assert.ok(m, 'pakkiHaegt vantar');
  assert.match(m[1], /inv\.inv_key/);
  for (const bann of ['inv.worksite', 'inv.work_month', 'inv.vidbot', 'inv._hidden']) assert.ok(!m[1].includes(bann), 'pakkiHaegt má ekki útiloka á ' + bann);
  // pakkiHak má ekki lengur sía á þrep (áður aðeins 2 og 3 — Payday-kröfur þrepsins 1 fengu engan reit)
  const i = idx.indexOf('function pakkiHak(inv, tier){');
  assert.ok(i > 0); assert.ok(!/tier===2/.test(idx.slice(i, i + 200)), 'pakkiHak síar enn á þrep');
  // fyrirtækjahakið tekur þrep 1 með
  assert.match(idx, /\$\{pakkiCoHak\(\[\.\.\.\(\(c\.t\[1\]\|\|\{\}\)\.invoices\|\|\[\]\)/);
});

test('index.html: Payday-krafa fær verkstað+mánuð úr dröginu sem hangir á henni (pakki_skjol); án þess fer hún með sem „VANTAR“', () => {
  const i = idx.indexOf('function pakkiSkjol(iv)');
  assert.ok(i > 0);
  const f = idx.slice(i, i + 600);
  assert.match(f, /iv\.worksite && iv\.work_month/); assert.match(f, /iv\.pakki_skjol/);
  assert.match(idx, /items\.push\(\{ ws:p\.ws, wm:p\.wm,/);
  const bru = fs.readFileSync(path.join(__dirname, '..', 'netlify', 'functions', 'krofu-yfirlit-bru.js'), 'utf8');
  assert.match(bru, /pakki_skjol: skjolEftirPayday\.get\(String\(r\.id\)\)/);
  assert.match(bru, /baetaSkjol\(hit\.id, d\.worksite_name, d\.work_month\)/);
});

test('samantekt: krafa án verkstaðar/mánaðar nefnist á R-númeri eða kúnna í „Vantar“-listanum', () => {
  assert.strictEqual(K.krafaTxt({ nr: 'R-404', ws: '', wm: '', kunni: 'Jáverk' }), 'Krafa R-404');
  assert.strictEqual(K.krafaTxt({ ws: '', wm: '', kunni: 'Jáverk' }), 'Jáverk');
  assert.strictEqual(K.krafaTxt({ ws: 'Nesvellir 4', wm: '2026-09' }), 'Nesvellir 4 · september 2026');
  const s = K.samantekt({ pageCount: 0, krofur: [{ nr: 'R-404', ws: '', wm: '', bls_fra: 0, vantar: ['Krafan er ekki tengd verkstað og mánuði'] }] });
  assert.deepStrictEqual(s.vantar, [{ krafa: 'Krafa R-404', hvad: 'Krafan er ekki tengd verkstað og mánuði' }]);
});

test('theme.css: stikan er sýnileg aðeins þegar hakað er og fylgir sameina-stikunni í útliti', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'theme.css'), 'utf8');
  assert.match(css, /\.kyf-pk-bar\{display:none;position:sticky;bottom:12px/);
  assert.match(css, /\.kyf-pk-chk/);
});

test('index.html: pakkiFinna leitar í ÖLLUM þrepum — líka tier1, þar sem drög sem bíða pörunar við Payday-kröfu (bidur_porun) búa', () => {
  const i = idx.indexOf('function pakkiFinna(key)');
  assert.ok(i > 0);
  const f = idx.slice(i, i + 500);
  for (const bag of ['state.data.tier1', 'state.data.tier2', 'state.tier3']) assert.ok(f.includes(bag), 'vantar ' + bag);
});

test('index.html: stikan er EFTIR listanum í skelinni (sticky bottom hverfur ef hún er ofan við listann)', () => {
  const lista = idx.indexOf('<div class="kyf-list"></div>');
  const stika = idx.indexOf('<div class="kyf-pk-bar"');
  assert.ok(lista > 0 && stika > lista, 'stikan á að koma á eftir kyf-list');
});
