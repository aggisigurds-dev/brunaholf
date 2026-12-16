// storage-backup-background: gengur skjalaföturnar, afritar hvert skjal einu sinni og fyllir ekki Drive.
'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL = 'https://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof';
const google = require.resolve('../netlify/functions/_google');
require.cache[google] = { id: google, filename: google, loaded: true, exports: { freshAccessToken: async () => 'takn' } };
const fn = require('../netlify/functions/storage-backup-background');

const GB = 1024 ** 3;
const svar = (j, status = 200) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j), arrayBuffer: async () => new ArrayBuffer(10) });
const FOTUR = {
  samningar: { '': [{ name: '12', id: null }], '12': [{ name: '1_samningur.pdf', id: 'a', metadata: { size: 10 } }, { name: 'undirskrift.png', id: 'b', metadata: { size: 10 } }] },
  kostnadur: { '': [{ name: 'kvittun.jpg', id: 'c', metadata: { size: 10 } }, { name: '.emptyFolderPlaceholder', id: 'd', metadata: { size: 0 } }] }
};
let laust, hladid, skrad, keyrslur, aBak;
global.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes('/storage/v1/object/list/')) {
    const fata = u.split('/list/')[1];
    return svar((FOTUR[fata] || {})[JSON.parse(init.body).prefix] || []);
  }
  if (u.includes('/storage/v1/object/')) return svar({});
  if (u.includes('/rest/v1/app_settings')) return svar([{ settings: {} }]);
  if (u.includes('/rest/v1/efnislisti_documents')) return svar([]);
  if (u.includes('/rest/v1/storage_backup_log')) {
    if (init.method === 'POST') { skrad.push(JSON.parse(init.body)); return svar([]); }
    return svar(u.includes('offset=0') ? aBak : []);
  }
  if (u.includes('/rest/v1/automation_runs')) { keyrslur.push(JSON.parse(init.body)); return svar([]); }
  if (u.includes('/drive/v3/about')) return laust == null ? svar({}, 403) : svar({ storageQuota: { limit: String(100 * GB), usage: String(100 * GB - laust) } });
  if (u.includes('/upload/drive/v3/files')) { hladid.push(Buffer.from(init.body).toString('utf8')); return svar({ id: 'drive' + hladid.length }); }
  if (u.includes('/drive/v3/files')) return svar(init.method === 'POST' ? { id: 'mappa' } : { files: [] });
  throw new Error('óvænt kall ' + u);
};
const keyra = async (pl, adur = []) => {
  laust = pl; hladid = []; skrad = []; keyrslur = []; aBak = adur;
  return JSON.parse((await fn.handler({ queryStringParameters: {} })).body);
};

test('nóg pláss: allar skjalaföturnar, engar undirskriftamyndir, grunnföturnar fremst', async () => {
  const r = await keyra(20 * GB);
  assert.strictEqual(r.backed_up, 2);
  assert.deepStrictEqual(skrad.map((x) => x.bucket + '/' + x.path), ['samningar/12/1_samningur.pdf', 'kostnadur/kvittun.jpg']);
  assert.match(hladid[1], /image\/jpeg/);
  assert.strictEqual(keyrslur[0].status, 'success');
});

test('þegar afritað er ekkert hlaðið upp aftur', async () => {
  const r = await keyra(20 * GB, [{ bucket: 'samningar', path: '12/1_samningur.pdf' }, { bucket: 'kostnadur', path: 'kvittun.jpg' }]);
  assert.strictEqual(r.backed_up, 0);
  assert.strictEqual(hladid.length, 0);
});

test('lítið eða óþekkt pláss: aðeins grunnföturnar og það er sagt frá', async () => {
  for (const pl of [1 * GB, null]) {
    const r = await keyra(pl);
    assert.strictEqual(r.backed_up, 1);
    assert.deepStrictEqual(skrad.map((x) => x.bucket), ['samningar']);
    assert.strictEqual(keyrslur[0].status, 'error');
    assert.match(keyrslur[0].detail, /1 bíða vegna pláss/);
  }
});
