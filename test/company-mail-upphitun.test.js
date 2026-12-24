// company-mail: áætlaða upphitunin reiknar og geymir svarið; notandinn fær alltaf geymda svarið.
'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL = 'https://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof';

const KEY = 'company_mail_v2_365';
let kv, lesnir, skrad = [], keyrslur = [];
const svar = (j, hausar) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j),
  headers: { get: (n) => (hausar || {})[String(n).toLowerCase()] || null } });
global.fetch = async (url, init = {}) => {
  const u = new URL(url);
  const slod = u.pathname.replace('/rest/v1/', '');
  if (slod === 'app_kv') {
    if ((init.method || 'GET') === 'POST') { for (const r of JSON.parse(init.body)) kv[r.key] = r.value; return svar([]); }
    const k = (u.searchParams.get('key') || '').replace('eq.', '');
    return svar(kv[k] ? [{ value: kv[k] }] : []);
  }
  if (slod === 'automation_runs') {
    if (init.method === 'POST') { skrad.push(JSON.parse(init.body)); return svar([]); }
    return svar(keyrslur);
  }
  lesnir.push(slod);
  if (slod === 'fyrirtaeki') return svar([{ id: 1, nafn: 'Prófun', kennitala: '0000000000', netfang: 'hus@example.is', customer_base_id: 10 }]);
  if (slod === 'email_digest') return svar([{ sender_email: 'hus@example.is', subject: 'Fyrirspurn', folder: 'INBOX', received_at: new Date().toISOString() }], { 'content-range': '0-0/1' });
  if (slod.startsWith('rpc/')) return svar({ ids: [], detail: {} });
  return svar([]);
};

const cm = require('../netlify/functions/company-mail');
const upphitun = require('../netlify/functions/company-mail-upphitun-background');
const sækja = async (qs) => JSON.parse((await cm._innra({ httpMethod: 'GET', queryStringParameters: qs || {} })).body);
const gamalt = (klst) => ({ t: Date.now() - klst * 3600000, payload: { byId: {}, histIds: [], merki: 'geymt' } });

test('upphitunin reiknar og skrifar skyndiminnið, þótt ferskt svar sé til', async () => {
  kv = { [KEY]: gamalt(0) }; lesnir = [];
  const r = await upphitun.handler();
  assert.strictEqual(r.statusCode, 200);
  assert.ok(lesnir.includes('email_digest'), 'reiknaði ekki');
  assert.ok(kv[KEY].payload.byId[1], 'nýtt svar ekki vistað');
  assert.deepStrictEqual(skrad.map((x) => x.status), ['success'], 'árangur er skráður svo stopp sjáist');
  keyrslur = [{ status: 'success', finished_at: new Date(Date.now() - 3600e3).toISOString() }];
  await upphitun.handler();
  assert.strictEqual(skrad.length, 1, 'en ekki í hverri keyrslu (68 á dag)');
});

test('notandinn fær geymda svarið strax þótt það sé eldra en 15 mín (nóttin)', async () => {
  kv = { [KEY]: gamalt(8) }; lesnir = [];
  const j = await sækja();
  assert.strictEqual(j.merki, 'geymt');
  assert.strictEqual(j.stale, true);
  assert.deepStrictEqual(lesnir, []);
});

test('eldra en 10 klst (upphitunin dottin niður), ?fresh=1 eða annar gluggi: reiknað eins og áður', async () => {
  for (const [klst, qs] of [[11, {}], [0, { fresh: '1' }]]) {
    kv = { [KEY]: gamalt(klst) }; lesnir = [];
    const j = await sækja(qs);
    assert.ok(lesnir.includes('email_digest'));
    assert.strictEqual(j.merki, undefined);
  }
  kv = { company_mail_v2_30: gamalt(1) }; lesnir = [];
  assert.strictEqual((await sækja({ days: '30' })).merki, undefined);
});

test('bilun í upphituninni skráist í automation_runs', async () => {
  const upphaflegt = global.fetch;
  const skrad = [];
  global.fetch = async (url, init = {}) => {
    if (String(url).includes('/automation_runs')) { skrad.push(JSON.parse(init.body)); return svar([]); }
    if (String(url).includes('/fyrirtaeki')) return { ok: false, status: 500, text: async () => 'bilun', json: async () => ({}), headers: { get: () => null } };
    return upphaflegt(url, init);
  };
  try {
    kv = {}; lesnir = [];
    const r = await upphitun.handler();
    assert.strictEqual(r.statusCode, 500);
    assert.strictEqual(skrad[0].job_name, 'company-mail-upphitun');
    assert.strictEqual(skrad[0].status, 'error');
  } finally { global.fetch = upphaflegt; }
});
