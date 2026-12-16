// Jarvis-mælar (VL 5f88bd4b): biðstofan telur aldur atburðarins og hver sía innan hinna; skýjalotur eru ekki vélar.
// Gerviþjónn hermir PostgREST — ekkert fer í lifandi grunn.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
delete process.env.HUB_STAFF_PASSWORD;
const test = require('node:test');
const assert = require('node:assert/strict');
const CS = require('../netlify/functions/charlize-stada.js');
const VH = require('../netlify/functions/vel-heartbeat.js');

let GOGN = {};
global.fetch = async (url, opts = {}) => {
  assert.equal(String(opts.method || 'GET').toUpperCase(), 'GET', 'prófið má aðeins lesa');
  const u = new URL(url);
  let rows = GOGN[u.pathname.split('/').pop()] || [];
  const off = Number(u.searchParams.get('offset') || 0);
  rows = rows.slice(off);
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => rows, text: async () => '' };
};

const nu = new Date().toISOString();
const atridi = (id, o) => Object.assign({ id, scope: 'kunni', topic: 'reikningar', fact: 'f', detail: '', agent: 'postur', created_at: nu, source_path: null }, o);

test('biðstofa: „nýtt“ er dagur póstsins, og hver sía telur innan hinna', async () => {
  GOGN = {
    charlize_inbox: [
      atridi(1, { source_path: 'postur:1111111119:5' }),                 // skráð í dag, pósturinn frá 2022 → eldra
      atridi(2, { source_path: 'postur:1111111119:6,5' }),               // nýjasti pósturinn ræður → nýtt
      atridi(3, { topic: 'tengilidir' }),                                // enginn póstur → skráningardagur → nýtt
    ],
    email_digest: [{ id: 5, received_at: '2022-12-29T10:00:00Z' }, { id: 6, received_at: nu }],
  };
  const d = JSON.parse((await CS._innra({ httpMethod: 'GET', queryStringParameters: { op: 'inbox', aldur: 'nytt' } })).body);
  assert.equal(d.pending, 2);
  assert.equal(d.alls, 3);
  assert.deepEqual(d.per_aldur, { nytt: 2, eldra: 1 });                    // aldurs-takkarnir hunsa eigin síu
  assert.deepEqual(d.per_flokkur, { peningar: 1, tengilidir: 1 });         // flokkarnir telja aðeins „nýtt“
  assert.deepEqual(d.per_scope, { kunni: 2 });
  assert.equal(d.rows.find((r) => r.id === 2).atburdur, nu);
});

test('vélar: skýjalotur (Linux-mappa) teljast ekki, Windows-vél úr lotu telst', async () => {
  GOGN = {
    vel_heartbeat: [{ vel: 'A', at: nu }],
    charlize_sessions: [{ machine: 'B', last_at: nu, cwd: 'C:\\Users\\x' }, { machine: 'vm', last_at: nu, cwd: '/home/x' }, { machine: 'cursor', last_at: nu, cwd: '/agent' }],
  };
  const d = JSON.parse((await VH.handler({ httpMethod: 'GET', headers: {} })).body);
  assert.deepEqual(d.velar.map((v) => v.vel).sort(), ['A', 'B']);
});
