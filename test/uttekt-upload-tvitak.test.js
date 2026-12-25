// uttekt-upload: skýrsluröð merkt tvítak er aldrei valin og yfirskrifuð (24.12.2026, sama regla og 168 og payday-push í Slökkvitæki).
// Keyrir raunverulega fallið með hermdu neti. Ekkert fer út. Gervigögn.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

process.env.SUPABASE_URL = 'https://db.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof';
const GOOGLE = require.resolve('../netlify/functions/_google.js');
require.cache[GOOGLE] = { id: GOOGLE, filename: GOOGLE, loaded: true, exports: { freshAccessToken: async () => 'tok' } };
const fall = require(path.join('..', 'netlify', 'functions', 'uttekt-upload.js'));

// `radir` = það sem er í customer_documents. Hermirinn síar og raðar eftir slóðinni eins og PostgREST.
async function keyra(radir, { beidni = {}, stadir = [] } = {}) {
  const skrif = [];
  const upprunalegt = global.fetch;
  const svar = (g, status = 200) => ({ ok: status < 300, status, json: async () => g, text: async () => JSON.stringify(g), headers: { get: () => null } });
  global.fetch = async (slod, o = {}) => {
    const u = new URL(String(slod));
    const adf = (o.method || 'GET').toUpperCase();
    if (u.host === 'www.googleapis.com') return adf === 'GET' ? svar({ files: [] }) : svar({ id: 'ny-skra' });
    if (u.pathname.endsWith('/customers_base')) return svar([{ id: 5 }]);
    if (u.pathname.endsWith('/fyrirtaeki')) return svar(stadir.map((s) => ({ customer_base_id: 5, ...s })));
    if (u.pathname.endsWith('/customer_documents')) {
      if (adf !== 'GET') { skrif.push({ adf, id: (u.searchParams.get('id') || '').replace('eq.', ''), g: JSON.parse(o.body) }); return svar([{ id: 777 }], adf === 'POST' ? 201 : 200); }
      if (u.searchParams.get('drive_file_id')) return svar([]);
      let r = radir.slice();
      if (u.searchParams.get('or') === '(is_duplicate.is.null,is_duplicate.eq.false)') r = r.filter((x) => !x.is_duplicate);
      if (u.searchParams.get('order') === 'created_at.desc') r.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
      return svar(r.slice(0, 1));
    }
    throw new Error('óvænt kall: ' + adf + ' ' + u);
  };
  try {
    const r = await fall._innra({ httpMethod: 'POST', body: JSON.stringify({ kt: '1111111119', company: 'Prófun ehf', year: 2026, fyrirtaeki_id: 9, pdf_base64: Buffer.from('%PDF-1.4 prof').toString('base64'), ...beidni }) });
    return { kodi: r.statusCode, skrif };
  } finally { global.fetch = upprunalegt; }
}

test('tvítak er fremst í töflunni: gilda röðin er uppfærð, ekki tvítakið', async () => {
  const { kodi, skrif } = await keyra([{ id: 1, is_duplicate: true, created_at: '2026-12-01' }, { id: 2, is_duplicate: false, created_at: '2026-06-01' }]);
  assert.equal(kodi, 200);
  assert.deepEqual(skrif.map((s) => [s.adf, s.id]), [['PATCH', '2']]);
});

test('aðeins tvítak er til: ný röð verður til og tvítakið er ósnert', async () => {
  const { skrif } = await keyra([{ id: 1, is_duplicate: true, created_at: '2026-12-01' }]);
  assert.deepEqual(skrif.map((s) => s.adf), ['POST']);
  assert.equal(skrif[0].g.fyrirtaeki_id, 9);
});

test('tvær gildar raðir: sú nýjasta er uppfærð, eins og í 168', async () => {
  const { skrif } = await keyra([{ id: 3, is_duplicate: null, created_at: '2026-01-01' }, { id: 4, is_duplicate: null, created_at: '2026-10-01' }]);
  assert.deepEqual(skrif.map((s) => s.id), ['4']);
});

// 25.12.2026: `fyrirtaekiId` var `const`, svo staðurinn sem fannst komst aldrei í breytuna (TypeError sem catch gleypti)
// og skýrslan vistaðist án staðar. Leitin hafði því aldrei virkað.
const STADIR = [{ id: 31, nafn: 'Prófun A', heimilisfang: 'Prófgata 4' }, { id: 32, nafn: 'Prófun B', heimilisfang: 'Reynsluvegur 12' }];
test('skýrsla án staðar: heimilisfangið finnur rétta staðinn', async () => {
  const { kodi, skrif } = await keyra([], { stadir: STADIR, beidni: { fyrirtaeki_id: null, address: 'Reynsluvegur 12' } });
  assert.equal(kodi, 200);
  assert.equal(skrif[0].g.fyrirtaeki_id, 32);
});
test('skýrsla án staðar og heimilisfangið passar hvergi: ekkert giskað', async () => {
  const { skrif } = await keyra([], { stadir: STADIR, beidni: { fyrirtaeki_id: null, address: 'Annarsstaðar 7' } });
  assert.ok(skrif[0].g.fyrirtaeki_id == null);
});
