// Breytingasaga Tímaveru (?saga=1, 28.11.2026): fellur LOKAÐ án innskráðs stjórnanda og sendir aðeins hvítlistann út.
// Hráa svarið úr Tímaveru ber símanúmer og innskráningartíma starfsmanns; hvorugt má fara í gegn. Ekkert fer á net.
const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL = 'https://gervi.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'gervi';
process.env.TIMAVERA_API_KEY = 'tv_gervi';

const kollud = [];
global.fetch = async (url) => { kollud.push(String(url)); throw new Error('óvænt fetch: ' + url); };

const fall = require('../netlify/functions/timavera-pull.js');

const HRATT = {
  id: 1894574, approved: false, company_id: 1288, has_location: true, total_time: 31020,
  start_time: '2026-07-29T08:01:00+00:00', end_time: '2026-07-29T16:38:00+00:00',
  original_start_time: '2026-07-29T16:37:40.776580+00:00', original_end_time: '2026-07-29T16:38:34.994523+00:00',
  original_project_id: null, created_by: 'Employee',
  employee: { id: 7, name: 'Prufa Prufudóttir', role: 'employee', phone_number: '5550000', last_login: '2026-07-29T07:00:00+00:00' },
  project: { id: 49297, name: 'KELDUR', parent_id: null, description: null },
  work_log_comments: [{ comment: 'Gleymdi að stimpla inn', created: '2026-07-29T16:38:32+00:00', created_by: 'Employee', img_width: null, img_height: null, img_blurhash: null }],
};

test('saga=1 án köku: 401 og Tímavera er aldrei kölluð', async () => {
  kollud.length = 0;
  const svar = await fall.handler({ httpMethod: 'GET', queryStringParameters: { saga: '1', from: '2026-07-01', to: '2026-07-31' }, headers: {} });
  assert.strictEqual(svar.statusCode, 401);
  assert.ok(!svar.body.includes('faerslur'));
  assert.deepStrictEqual(kollud.filter((u) => u.includes('timavera')), []);
});

test('saga=1 með ógildri köku: 401', async () => {
  kollud.length = 0;
  const svar = await fall.handler({ httpMethod: 'GET', queryStringParameters: { saga: '1' }, headers: { cookie: 'hub_user=' + 'x'.repeat(40) } });
  assert.strictEqual(svar.statusCode, 401);
  assert.deepStrictEqual(kollud.filter((u) => u.includes('timavera')), []);
});

test('sagaRod: stimplar og athugasemd fara út, símanúmer og innskráningartími ekki', () => {
  const r = fall._sagaRod(HRATT);
  assert.strictEqual(r.starfsmadur, 'Prufa Prufudóttir');
  assert.strictEqual(r.verk, 'KELDUR');
  assert.strictEqual(r.inn, '2026-07-29T08:01:00+00:00');
  assert.strictEqual(r.inn_slegid, '2026-07-29T16:37:40.776580+00:00');
  assert.strictEqual(r.ut_slegid, '2026-07-29T16:38:34.994523+00:00');
  assert.strictEqual(r.buid_til_af, 'Employee');
  assert.strictEqual(r.stadsetning, true);
  assert.strictEqual(r.sek, 31020);
  assert.deepStrictEqual(r.athugasemdir, [{ texti: 'Gleymdi að stimpla inn', skrad: '2026-07-29T16:38:32+00:00', af: 'Employee', mynd: false }]);
  const ut = JSON.stringify(r);
  assert.ok(!ut.includes('5550000'), 'símanúmer lak út');
  assert.ok(!ut.includes('last_login') && !ut.includes('07:00:00'), 'innskráningartími lak út');
  assert.ok(!ut.includes('company_id'));
});

test('sagaRod: opin færsla og ónýt færsla', () => {
  const opin = fall._sagaRod(Object.assign({}, HRATT, { end_time: null, total_time: null, original_end_time: null, has_location: false, work_log_comments: null }));
  assert.strictEqual(opin.ut, null);
  assert.strictEqual(opin.sek, null);
  assert.strictEqual(opin.stadsetning, false);
  assert.deepStrictEqual(opin.athugasemdir, []);
  assert.strictEqual(fall._sagaRod(null), null);
  assert.strictEqual(fall._sagaRod({ start_time: '2026-07-29T08:00:00Z', employee: {} }), null);
});
