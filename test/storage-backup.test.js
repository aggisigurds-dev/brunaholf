// storage-backup-background: gengur skjalaföturnar, afritar hvert skjal einu sinni, nokkur í einu, og fyllir ekki Drive.
'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL = 'https://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof';
const google = require.resolve('../netlify/functions/_google');
let taknNr = 0;
require.cache[google] = { id: google, filename: google, loaded: true, exports: { freshAccessToken: async () => 'takn' + (++taknNr) } };
const fn = require('../netlify/functions/storage-backup-background');

// Sýndarklukka: biðin líður strax, en telur.
let nuna = 0, bidin = 0;
if (fn._prof) { fn._prof.klukka.nu = () => nuna; fn._prof.klukka.sofa = async (ms) => { nuna += ms; bidin += ms; await null; }; }

const GB = 1024 ** 3;
const svar = (j, status = 200, h = {}) => ({ ok: status < 300, status, headers: { get: (k) => h[k] || null }, json: async () => j, text: async () => JSON.stringify(j), arrayBuffer: async () => new ArrayBuffer(10) });
const GRUNN = {
  samningar: { '': [{ name: '12', id: null }], '12': [{ name: '1_samningur.pdf', id: 'a', metadata: { size: 10 } }, { name: 'undirskrift.png', id: 'b', metadata: { size: 10 } }] },
  kostnadur: { '': [{ name: 'kvittun.jpg', id: 'c', metadata: { size: 10 } }, { name: '.emptyFolderPlaceholder', id: 'd', metadata: { size: 0 } }] }
};
let s;
const nullstilla = (o) => { s = Object.assign({ fotur: GRUNN, flatt: null, laust: 20 * GB, adur: [], hladid: [], skrad: [], keyrslur: [], kall: [], iGangi: 0, mest: 0, upphledsla: null, skraning: null, afritLes: 200, timi: 0 }, o); nuna = 0; bidin = 0; };
global.fetch = async (url, init = {}) => {
  const u = String(url), adferd = init.method || 'GET';
  s.kall.push(adferd + ' ' + u);
  if (u.includes('/storage/v1/object/list-v2/')) {
    const f = s.flatt && s.flatt[u.split('/list-v2/')[1]];
    if (!f) return svar({}, 404);
    const b = JSON.parse(init.body), fra = Number(b.cursor || 0);
    return svar({ objects: f.slice(fra, fra + 2), folders: [], hasNext: fra + 2 < f.length, nextCursor: String(fra + 2) });
  }
  if (u.includes('/storage/v1/object/list/')) { const f = s.fotur[u.split('/list/')[1]]; return f === null ? svar({}, 544) : svar((f || {})[JSON.parse(init.body).prefix] || []); }
  if (u.includes('/storage/v1/object/')) return svar({});
  if (u.includes('/rest/v1/app_settings')) return svar([{ settings: {} }]);
  if (u.includes('/rest/v1/efnislisti_documents')) return svar([]);
  if (u.includes('/rest/v1/storage_backup_log')) {
    if (adferd === 'POST') { if (s.skraning) { const r = s.skraning(); if (r) return svar({}, r); } s.skrad.push(JSON.parse(init.body)); return svar([]); }
    return s.afritLes === 200 ? svar(u.includes('offset=0') ? s.adur : []) : svar({ message: 'timeout' }, s.afritLes);
  }
  if (u.includes('/rest/v1/automation_runs')) { s.keyrslur.push(JSON.parse(init.body)); return svar([]); }
  if (u.includes('/drive/v3/about')) return s.laust == null ? svar({}, 403) : svar({ storageQuota: { limit: String(100 * GB), usage: String(100 * GB - s.laust) } });
  if (u.includes('/upload/drive/v3/files')) {
    s.iGangi++; s.mest = Math.max(s.mest, s.iGangi);
    await new Promise((r) => setImmediate(r));
    s.iGangi--; nuna += s.timi;
    const neitun = s.upphledsla && s.upphledsla(init);
    if (neitun) return neitun;
    s.hladid.push(Buffer.from(init.body).toString('utf8'));
    return svar({ id: 'drive' + s.hladid.length });
  }
  if (u.includes('/drive/v3/files')) { await new Promise((r) => setImmediate(r)); return svar(adferd === 'POST' ? { id: 'mappa' } : { files: [] }); }
  throw new Error('óvænt kall ' + u);
};
const keyra = async (o, qp = {}) => { nullstilla(o); return JSON.parse((await fn.handler({ queryStringParameters: qp })).body); };
const slodir = () => s.skrad.map((x) => x.bucket + '/' + x.path);
const margar = (n) => Array.from({ length: n }, (_, i) => ({ name: 'k' + i + '.pdf', id: 'x' + i, updated_at: '2026-12-01T00:00:' + String(i % 60).padStart(2, '0'), metadata: { size: 10 } }));

test('nóg pláss: allar skjalaföturnar, engar undirskriftamyndir, kvittanir á undan samningum', async () => {
  const r = await keyra({});
  assert.strictEqual(r.backed_up, 2);
  assert.deepStrictEqual(slodir(), ['kostnadur/kvittun.jpg', 'samningar/12/1_samningur.pdf']);
  assert.match(s.hladid[0], /image\/jpeg/);
  assert.strictEqual(s.keyrslur[0].status, 'success');
});

test('þegar afritað er ekkert hlaðið upp aftur', async () => {
  const r = await keyra({ adur: [{ bucket: 'samningar', path: '12/1_samningur.pdf' }, { bucket: 'kostnadur', path: 'kvittun.jpg' }] });
  assert.strictEqual(r.backed_up, 0);
  assert.strictEqual(s.hladid.length, 0);
  assert.strictEqual(s.keyrslur[0].status, 'success');
});

test('lítið eða óþekkt pláss: aðeins grunnföturnar og það er sagt frá', async () => {
  for (const laust of [1 * GB, null]) {
    const r = await keyra({ laust });
    assert.strictEqual(r.backed_up, 1);
    assert.deepStrictEqual(s.skrad.map((x) => x.bucket), ['samningar']);
    assert.strictEqual(s.keyrslur[0].status, 'error');
    assert.match(s.keyrslur[0].detail, /1 bíða vegna pláss/);
  }
});

test('röðin: kostnadur, payday-skjol, samningar, hinar — nýjasta skráin fremst í hverri', async () => {
  const f = (n, d) => ({ name: n, id: n, updated_at: d, metadata: { size: 10 } });
  await keyra({ fotur: {
    vasinn: { '': [f('v.pdf', '2026-12-20')] }, samningar: { '': [f('s.pdf', '2026-12-24')] },
    'payday-skjol': { '': [f('p.pdf', '2026-01-01')] },
    kostnadur: { '': [f('gomul.pdf', '2025-01-01'), f('ny.pdf', '2026-12-23'), f('mid.pdf', '2026-06-01')] },
  } });
  assert.deepStrictEqual(slodir(), ['kostnadur/ny.pdf', 'kostnadur/mid.pdf', 'kostnadur/gomul.pdf', 'payday-skjol/p.pdf', 'samningar/s.pdf', 'vasinn/v.pdf']);
});

test('sex skrár í einu, ein mappa per fötu og hver skrá aðeins einu sinni', async () => {
  const r = await keyra({ fotur: { kostnadur: { '': margar(40) } } });
  assert.strictEqual(r.backed_up, 40);
  assert.strictEqual(new Set(slodir()).size, 40);
  assert.strictEqual(s.mest, 6);
  assert.strictEqual(s.kall.filter((k) => k.startsWith('POST https://www.googleapis.com/drive/v3/files')).length, 2, 'rótin og kostnadur');
  assert.ok(!s.kall.some((k) => /^(DELETE|PATCH|PUT)/.test(k)), 'engu eytt eða breytt');
});

test('tíminn klárast: hætt fyrir 15 mínútur og staðan er „warn", ekki græn', async () => {
  const r = await keyra({ fotur: { kostnadur: { '': margar(100) } }, timi: 15000 });
  assert.ok(r.backed_up > 6 && r.backed_up < 100, 'afritað ' + r.backed_up);
  assert.ok(nuna < 15 * 60000, 'lauk á ' + nuna / 60000 + ' mín');
  assert.strictEqual(r.remaining, 100 - r.backed_up);
  assert.strictEqual(s.keyrslur[0].status, 'warn');
  assert.match(s.keyrslur[0].detail, new RegExp('\\(0 villur, ' + r.remaining + ' eftir\\).*eftir: kostnadur ' + r.remaining));
});

test('prufukeyrsla með skrár sem bíða er ekki græn og hleður engu upp', async () => {
  const r = await keyra({}, { dry: '1' });
  assert.strictEqual(r.pending, 2);
  assert.strictEqual(s.keyrslur[0].status, 'warn');
  assert.strictEqual(s.hladid.length, 0);
});

test('Drive hafnar vegna hraða: beðið og reynt aftur, ekkert tapast', async () => {
  let n = 0;
  const r = await keyra({ fotur: { kostnadur: { '': margar(12) } }, upphledsla: () => (++n <= 3 ? svar({ error: { errors: [{ reason: 'userRateLimitExceeded' }] } }, n === 1 ? 429 : 403, n === 1 ? { 'retry-after': '20' } : {}) : null) });
  assert.strictEqual(r.backed_up, 12);
  assert.strictEqual(r.failed, 0);
  assert.ok(bidin >= 20000, 'beðið í ' + bidin + ' ms');
  assert.strictEqual(s.keyrslur[0].status, 'success');
});

test('Drive hafnar áfram eða er fullt: hætt strax, sagt frá, staðan er villa', async () => {
  const hradi = await keyra({ fotur: { kostnadur: { '': margar(50) } }, upphledsla: () => svar({ error: { errors: [{ reason: 'rateLimitExceeded' }] } }, 403) });
  assert.strictEqual(hradi.backed_up, 0);
  assert.ok(hradi.failed <= 6);
  assert.strictEqual(s.keyrslur[0].status, 'error');
  assert.match(s.keyrslur[0].detail, /Drive hafnar vegna hraða/);
  const fullt = await keyra({ fotur: { kostnadur: { '': margar(50) } }, upphledsla: () => svar({ error: { errors: [{ reason: 'storageQuotaExceeded' }] } }, 403) });
  assert.ok(fullt.failed <= 6);
  assert.match(s.keyrslur[0].detail, /Drive er fullt/);
});

test('útrunnið takn er endurnýjað í miðri keyrslu', async () => {
  let gamalt = null;
  const r = await keyra({ fotur: { kostnadur: { '': margar(8) } }, upphledsla: (i) => { gamalt = gamalt || i.headers.Authorization; return i.headers.Authorization === gamalt ? svar({}, 401) : null; } });
  assert.strictEqual(r.backed_up, 8);
  assert.strictEqual(r.failed, 0);
});

test('náist ekki að lesa hvað er þegar afritað er engu hlaðið upp', async () => {
  const r = await keyra({ afritLes: 500 });
  assert.match(r.error, /þegar afritað/);
  assert.strictEqual(s.hladid.length, 0);
  assert.strictEqual(s.keyrslur[0].status, 'error');
});

test('bregðist skráningin tvisvar er það villa, ekki þögn', async () => {
  const r = await keyra({ skraning: () => 500 });
  assert.strictEqual(r.backed_up, 0);
  assert.strictEqual(s.keyrslur[0].status, 'error');
  assert.match(s.keyrslur[0].detail, /skráningin brást 500/);
});

test('flati listinn er notaður þegar hann svarar rétt, annars möppugangan', async () => {
  const flatt = { kostnadur: ['2026/a.pdf', '2026/b.pdf', 'c.pdf', '2026/.emptyFolderPlaceholder'].map((key, i) => ({ key, name: key, id: 'f' + i, updated_at: '2026-12-0' + (9 - i), metadata: { size: 10 } })) };
  const r = await keyra({ flatt });
  assert.strictEqual(r.backed_up, 4, 'þrjár úr flata listanum og samningurinn úr möppugöngunni');
  assert.deepStrictEqual(slodir(), ['kostnadur/2026/a.pdf', 'kostnadur/2026/b.pdf', 'kostnadur/c.pdf', 'samningar/12/1_samningur.pdf']);
  assert.ok(!s.kall.some((k) => k.endsWith('/list/kostnadur')));
  await keyra({ flatt: { kostnadur: [{ id: 'c' }] } });   // engin slóð í svarinu → ekki treyst, og það sést
  assert.match(s.keyrslur[0].detail, /hæg listun: .*kostnadur \(óvænt snið\)/);
  assert.deepStrictEqual(slodir(), ['kostnadur/kvittun.jpg', 'samningar/12/1_samningur.pdf']);
});

// Raunverulegt svar Storage (mælt 30.12.2026) ber slóðina í `name` og hefur engan `key`. Gamla prófið notaði uppdiktað snið og var grænt.
test('raunverulegt snið list-v2 (aðeins name) er lesið án möppugöngu', async () => {
  const flatt = { kostnadur: ['2026/a.pdf', '2026/b.pdf', 'c.pdf'].map((name, i) => ({ id: 'f' + i, name, updated_at: '2026-12-01', created_at: '2026-12-01', metadata: { size: 10 }, version: 'v', archived_at: null })) };
  const r = await keyra({ flatt });
  assert.strictEqual(r.backed_up, 4);
  assert.ok(!s.kall.some((k) => k.endsWith('/list/kostnadur')), 'möppugangan má ekki keyra');
  assert.doesNotMatch(s.keyrslur[0].detail, /kostnadur \(/);
});

test('sé geymslan í vanda er fötunni sleppt, ekki gengin möppu fyrir möppu', async () => {
  const fyrir = global.fetch;
  for (const st of [429, 544]) {
    global.fetch = async (u, i) => (String(u).endsWith('/list-v2/kostnadur') ? (s.kall.push('POST ' + u), svar({}, st)) : fyrir(u, i));
    try {
      await keyra({});
      assert.ok(!s.kall.some((k) => k.endsWith('/list/kostnadur')), 'engin möppuganga eftir ' + st);
      assert.strictEqual(s.keyrslur[0].status, 'error');
      assert.match(s.keyrslur[0].detail, new RegExp('náði ekki að lista: kostnadur \\(list ' + st));
    } finally { global.fetch = fyrir; }
  }
});

test('flati listinn eins og geymslan svarar í raun (30.12.2026): slóðin er í „name", enginn „key"', async () => {
  const flatt = { kostnadur: ['2026/a.pdf', '2026/b.pdf', 'c.pdf'].map((name, i) => ({ name, id: 'f' + i, updated_at: '2026-12-0' + (9 - i), metadata: { size: 10 } })) };
  const r = await keyra({ flatt });
  assert.strictEqual(r.backed_up, 4);
  assert.deepStrictEqual(slodir(), ['kostnadur/2026/a.pdf', 'kostnadur/2026/b.pdf', 'kostnadur/c.pdf', 'samningar/12/1_samningur.pdf']);
  assert.ok(!s.kall.some((k) => k.endsWith('/list/kostnadur')), 'engin möppuganga');
});

test('laust pláss í Drive stendur í keyrsluskránni þótt allt gangi', async () => {
  await keyra({ laust: 20 * GB });
  assert.strictEqual(s.keyrslur[0].status, 'success');
  assert.match(s.keyrslur[0].detail, /laust í Drive: 20\.0 GB/);
  await keyra({ laust: null });
  assert.match(s.keyrslur[0].detail, /laust í Drive: óþekkt/);
});

// ── Stóru frumgagnaföturnar (30.12.2026): postur-vidhengi og skraning ──
const stor = (n, forskeyti) => margar(n).map((x) => ({ ...x, name: forskeyti + x.name, metadata: { size: 16 * 1024 ** 2 } }));   // 64 skrár = 1 GB
const MED_STORUM = { ...GRUNN, 'postur-vidhengi': { '': stor(32, 'v') }, skraning: { '': stor(160, 's') }, turbopaint: { '': stor(2, 't') } };
const fjoldi = () => s.skrad.reduce((o, x) => ({ ...o, [x.bucket]: (o[x.bucket] || 0) + 1 }), {});

test('viðhengi úr pósti og Skráning fara með, aftast, en TurboPaint ekki', async () => {
  await keyra({ fotur: MED_STORUM, laust: 20 * GB });
  assert.deepStrictEqual(fjoldi(), { kostnadur: 1, samningar: 1, 'postur-vidhengi': 32, skraning: 160 });
  assert.deepStrictEqual([...new Set(s.skrad.map((x) => x.bucket))].slice(-2), ['postur-vidhengi', 'skraning']);
  assert.strictEqual(s.keyrslur[0].status, 'success');
  assert.ok(!s.kall.some((k) => k.includes('turbopaint')));
});

test('stóru föturnar bíða nema tvöföld stærð þess sem eftir er sé laus; hinar afritast eins og áður', async () => {
  const r = await keyra({ fotur: MED_STORUM, laust: 5.9 * GB });          // 3 GB bíða → 6 GB þarf
  assert.deepStrictEqual(fjoldi(), { kostnadur: 1, samningar: 1 });
  assert.strictEqual(r.remaining, 192);
  assert.strictEqual(s.keyrslur[0].status, 'error');
  assert.match(s.keyrslur[0].detail, /eftir: postur-vidhengi 32, skraning 160 · 192 bíða vegna pláss í Drive · laust í Drive: 5\.9 GB/);
  await keyra({ fotur: MED_STORUM, laust: null });
  assert.deepStrictEqual(fjoldi(), { samningar: 1 }, 'óþekkt pláss: aðeins grunnföturnar');
  // Það sem er komið telst ekki með: þegar aðeins hálft GB er eftir dugar sama pláss.
  await keyra({ fotur: MED_STORUM, laust: 5.9 * GB, adur: stor(160, 's').map((x) => ({ bucket: 'skraning', path: x.name })) });
  assert.deepStrictEqual(fjoldi(), { kostnadur: 1, samningar: 1, 'postur-vidhengi': 32 });
});

test('náist ekki að lista eina fötu halda hinar áfram og það er sagt frá', async () => {
  await keyra({ fotur: { ...MED_STORUM, skraning: null }, laust: 20 * GB });
  assert.deepStrictEqual(fjoldi(), { kostnadur: 1, samningar: 1, 'postur-vidhengi': 32 });
  assert.strictEqual(s.keyrslur[0].status, 'error');
  assert.match(s.keyrslur[0].detail, /náði ekki að lista: skraning \(list 544\)/);
});

// ── Slóðin í lýsingu Drive-skrárinnar (30.12.2026): endurheimt á að ganga þótt storage_backup_log tapist ──
const MD5 = '0123456789abcdef0123456789abcdef';
const lysigogn = () => s.hladid.map((b) => JSON.parse(b.split('\r\n\r\n')[1].split('\r\n--')[0]));
const einSkra = (name, eTag) => ({ kostnadur: [{ name, id: 'x', updated_at: '2026-12-01', metadata: { size: 10, ...(eTag ? { eTag } : {}) } }] });

test('lýsing nýrrar skrár ber fötu, fulla slóð með sérstöfum óbreyttum og md5 þegar það er þekkt', async () => {
  const slod = '2026/þjónusta „æ" & 50% #1/12_reikningur \\ 😀.pdf';
  await keyra({ fotur: {}, flatt: einSkra(slod, '"' + MD5 + '"') });
  assert.strictEqual(lysigogn()[0].description, 'kostnadur/' + slod + ' md5:' + MD5);
  assert.strictEqual(lysigogn()[0].name, 'reikningur \\ 😀.pdf', 'nafnið er óbreytt');
  for (const eTag of [undefined, '"' + MD5 + '-3"']) {      // ekkert md5, eða fjölhluta-merki sem er ekki md5
    await keyra({ fotur: {}, flatt: einSkra('a.pdf', eTag) });
    assert.strictEqual(lysigogn()[0].description, 'kostnadur/a.pdf');
  }
});

test('of löng slóð er stytt, md5 heldur sér og upphleðslan gengur', async () => {
  const r = await keyra({ fotur: {}, flatt: einSkra('😀'.repeat(3000) + '/a.pdf', '"' + MD5 + '"') });
  assert.strictEqual(r.backed_up, 1);
  assert.strictEqual(r.failed, 0);
  const d = lysigogn()[0].description;
  assert.ok([...d].length <= 1040, 'lengd ' + [...d].length);
  assert.match(d, new RegExp('^kostnadur/(😀)+… md5:' + MD5 + '$', 'u'));
});

test('lýsingin kostar ekkert aukakall og hreyfir ekki skrár sem eru komnar', async () => {
  await keyra({ fotur: { kostnadur: { '': margar(10) } }, adur: [{ bucket: 'kostnadur', path: 'k0.pdf' }] });
  assert.strictEqual(lysigogn().length, 9);
  assert.ok(lysigogn().every((m) => /^kostnadur\/k[1-9]\.pdf$/.test(m.description)));
  const kall = (re) => s.kall.filter((k) => re.test(k)).length;
  assert.strictEqual(kall(/^GET .*\/storage\/v1\/object\/kostnadur\//), 9);
  assert.strictEqual(kall(/^POST .*\/upload\/drive/), 9);
  assert.strictEqual(kall(/^POST .*storage_backup_log/), 9);
  assert.strictEqual(kall(/googleapis/), 9 + 5, 'plássið, tvær möppur (leit og stofnun) og ein upphleðsla á skrá');
  assert.ok(!s.kall.some((k) => /^(DELETE|PATCH|PUT)/.test(k)));
});
