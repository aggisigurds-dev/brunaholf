// Hrá gögn úr Tímaveru (timavera_hratt, 11.12.2026): hvítlistinn, breytingagreiningin, horfnar færslur og hliðið á
// lesfallinu. Samstillingin keyrir hér á móti gervi-Supabase í minni — ekkert fer á net.
const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL = 'https://gervi.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'gervi';
process.env.TIMAVERA_API_KEY = 'tv_gervi';

const kollud = [];
global.fetch = async (url) => { kollud.push(String(url)); throw new Error('óvænt fetch: ' + url); };

const H = require('../netlify/functions/_timavera-hratt.js');
const gogn = require('../netlify/functions/timavera-gogn.js');
const pull = require('../netlify/functions/timavera-pull.js');

const HRATT = (yfir = {}) => ({
  id: 1894574, approved: false, company_id: 1288, has_location: true, total_time: 28800,
  start_time: '2026-08-24T07:29:00+00:00', end_time: '2026-08-24T15:29:00+00:00',
  original_start_time: null, original_end_time: null, original_project_id: null, created_by: 'Employee',
  employee: { id: 7, name: 'prufa', role: 'employee', phone_number: '5550000', last_login: '2026-08-24T07:00:00+00:00' },
  project: { id: 49297, name: 'KELDUR', parent_id: null, description: null },
  work_log_comments: [],
  ...yfir,
});
// Eins og Postgres skilar röðinni: annað tímasnið en Tímavera sendir, og samstillingardálkarnir með.
const GEYMT = (r, yfir = {}) => ({ ...r, inn: r.inn && r.inn.replace('+00:00', 'Z'), dagur: r.inn.slice(0, 10), breytt_sed: null, horfin: null, saga: [], ...yfir });
const NU = '2026-12-11T12:00:00.000Z';
const WIN = { start: '2026-08-24', end: '2026-08-25' };

test('hraRod: allir reitir, og hvorki símanúmer né innskráningartími leka', () => {
  const r = H.hraRod(HRATT({ work_log_comments: [{ comment: 'Gleymdi að stimpla', created: '2026-08-24T16:00:00+00:00', created_by: 'Employee', img_width: null, img_blurhash: null }] }));
  assert.deepStrictEqual(Object.keys(r), ['id', 'starfsmadur', 'starfsmadur_id', 'verk', 'verk_id', 'inn', 'ut', 'sek', 'inn_slegid', 'ut_slegid',
    'upphaflegt_verk_id', 'buid_til_af', 'stadsetning', 'samthykkt', 'athugasemdir']);
  assert.strictEqual(r.id, 1894574);
  assert.strictEqual(r.starfsmadur_id, 7);
  assert.strictEqual(r.verk_id, 49297);
  assert.strictEqual(r.sek, 28800);
  assert.strictEqual(r.athugasemdir[0].texti, 'Gleymdi að stimpla');
  const ut = JSON.stringify(r);
  assert.ok(!ut.includes('5550000') && !ut.includes('last_login') && !ut.includes('07:00:00') && !ut.includes('company_id'));
});

test('hraRod: opin færsla hefur ut = null; ónothæf færsla er null', () => {
  const o = H.hraRod(HRATT({ end_time: null, total_time: null }));
  assert.strictEqual(o.ut, null);
  assert.strictEqual(o.sek, null);
  assert.strictEqual(H.hraRod(null), null);
  assert.strictEqual(H.hraRod(HRATT({ id: null })), null);
  assert.strictEqual(H.hraRod(HRATT({ employee: {} })), null);
  assert.strictEqual(H.hraRod(HRATT({ start_time: 'bull' })), null);
});

test('munur: sami tími á öðru strengjasniði er EKKI breyting', () => {
  const r = H.hraRod(HRATT());
  const m = H.munur(GEYMT(r, { ut: '2026-08-24T15:29:00.000+00:00' }), r);
  assert.deepStrictEqual(m.br, {});
  assert.strictEqual(m.timabreyting, false);
});

test('áætlun: ný færsla skrifast, óbreytt færsla er aðeins stimpluð', () => {
  const a = H.hraRod(HRATT()), b = H.hraRod(HRATT({ id: 2 }));
  const p = H.aaetlun({ sott: [a, b], til: new Map([[a.id, GEYMT(a)]]), win: WIN, nu: NU });
  assert.deepStrictEqual(p.oSnert, [a.id]);
  assert.strictEqual(p.skrifa.length, 1);
  assert.strictEqual(p.skrifa[0].id, 2);
  assert.deepStrictEqual(p.skrifa[0].saga, []);
  assert.strictEqual(p.skrifa[0].breytt_sed, null);
  assert.strictEqual(p.taldir.nyjar, 1);
  assert.strictEqual(p.taldir.osnertar, 1);
});

test('áætlun: útstimplun lengd eftir á (24. ágúst-dæmið) fer í sögu og stimplar breytt_sed', () => {
  const fyrir = H.hraRod(HRATT({ end_time: '2026-08-24T09:14:00+00:00', total_time: 6300 }));
  const eftir = H.hraRod(HRATT({ end_time: '2026-08-24T16:21:00+00:00', total_time: 31920, original_end_time: '2026-08-24T09:14:34+00:00' }));
  const p = H.aaetlun({ sott: [eftir], til: new Map([[fyrir.id, GEYMT(fyrir)]]), win: WIN, nu: NU });
  assert.strictEqual(p.skrifa.length, 1);
  const s = p.skrifa[0];
  assert.strictEqual(s.breytt_sed, NU);
  assert.strictEqual(s.saga.length, 1);
  assert.strictEqual(s.saga[0].sed, NU);
  assert.deepStrictEqual(s.saga[0].br.ut, ['2026-08-24T09:14:00+00:00', '2026-08-24T16:21:00+00:00']);
  assert.deepStrictEqual(s.saga[0].br.sek, [6300, 31920]);
  assert.strictEqual(p.taldir.timabreytingar, 1);
});

test('áætlun: opin færsla sem lokast er EKKI breyting eftir á', () => {
  const opin = H.hraRod(HRATT({ end_time: null, total_time: null }));
  const lokud = H.hraRod(HRATT());
  const p = H.aaetlun({ sott: [lokud], til: new Map([[opin.id, GEYMT(opin)]]), win: WIN, nu: NU });
  assert.strictEqual(p.skrifa[0].breytt_sed, null);
  assert.deepStrictEqual(p.skrifa[0].saga, []);
  assert.strictEqual(p.taldir.timabreytingar, 0);
});

test('áætlun: ný athugasemd fer í sögu en telst ekki tímabreyting', () => {
  const fyrir = H.hraRod(HRATT());
  const eftir = H.hraRod(HRATT({ work_log_comments: [{ comment: 'x', created: '2026-08-27T13:58:00+00:00', created_by: 'Employee' }] }));
  const p = H.aaetlun({ sott: [eftir], til: new Map([[fyrir.id, GEYMT(fyrir, { breytt_sed: '2026-09-01T00:00:00Z' })]]), win: WIN, nu: NU });
  assert.deepStrictEqual(p.skrifa[0].saga[0].br, { athugasemdir: [0, 1] });
  assert.strictEqual(p.skrifa[0].breytt_sed, '2026-09-01T00:00:00Z');
});

test('áætlun: færsla sem Tímavera skilar ekki lengur er merkt horfin, en aðeins innan heilla daga gluggans', () => {
  const a = H.hraRod(HRATT()), b = H.hraRod(HRATT({ id: 2 })), utan = H.hraRod(HRATT({ id: 3, start_time: '2026-08-26T08:00:00+00:00' }));
  const til = new Map([[a.id, GEYMT(a)], [2, GEYMT(b)], [3, GEYMT(utan)]]);
  const p = H.aaetlun({ sott: [a], til, win: WIN, nu: NU });
  assert.deepStrictEqual(p.horfnar, [2]);
  assert.strictEqual(p.stodvad, null);
});

test('áætlun: horfin færsla sem birtist aftur er endurvakin', () => {
  const a = H.hraRod(HRATT());
  const p = H.aaetlun({ sott: [a], til: new Map([[a.id, GEYMT(a, { horfin: '2026-09-01T00:00:00Z' })]]), win: WIN, nu: NU });
  assert.strictEqual(p.skrifa[0].horfin, null);
  assert.strictEqual(p.taldir.endurkomnar, 1);
});

test('áætlun: tómt svar merkir EKKI heilan glugga horfinn (öryggisþak), nema með force', () => {
  const a = H.hraRod(HRATT()), b = H.hraRod(HRATT({ id: 2 }));
  const til = new Map([[a.id, GEYMT(a)], [2, GEYMT(b)]]);
  const p = H.aaetlun({ sott: [], til, win: WIN, nu: NU });
  assert.deepStrictEqual(p.horfnar, []);
  assert.match(p.stodvad, /2 af 2/);
  assert.deepStrictEqual(H.aaetlun({ sott: [], til, win: WIN, nu: NU, force: true }).horfnar.sort(), [2, 1894574].sort());
});

test('áætlun: sagan er skorin við 30 færslur', () => {
  const fyrir = H.hraRod(HRATT());
  const eftir = H.hraRod(HRATT({ total_time: 100 }));
  const gomul = Array.from({ length: 30 }, (_, i) => ({ sed: 'x' + i, br: {} }));
  const p = H.aaetlun({ sott: [eftir], til: new Map([[fyrir.id, GEYMT(fyrir, { saga: gomul })]]), win: WIN, nu: NU });
  assert.strictEqual(p.skrifa[0].saga.length, 30);
  assert.strictEqual(p.skrifa[0].saga[29].sed, NU);
  assert.strictEqual(p.skrifa[0].saga[0].sed, 'x1');
});

// ---- samstilla á móti gervi-Supabase -------------------------------------------------------------------------
function gerviSupabase(upphaf) {
  const tafla = new Map(upphaf.map((r) => [r.id, r]));
  const skrif = [];
  global.fetch = async (url, opt = {}) => {
    const u = String(url);
    if (!u.includes('/rest/v1/timavera_hratt')) throw new Error('óvænt fetch: ' + u);
    const m = (opt.method || 'GET').toUpperCase();
    if (m === 'GET') {
      const idIn = /id=in\.\(([^)]*)\)/.exec(decodeURIComponent(u));
      const radir = idIn ? idIn[1].split(',').map(Number).map((i) => tafla.get(i)).filter(Boolean) : Array.from(tafla.values());
      return { ok: true, json: async () => radir, text: async () => '' };
    }
    const body = JSON.parse(opt.body);
    skrif.push({ m, u, body });
    if (m === 'POST') for (const r of body) tafla.set(r.id, { ...(tafla.get(r.id) || {}), ...r, dagur: r.inn.slice(0, 10) });
    if (m === 'PATCH') for (const i of /id=in\.\(([^)]*)\)/.exec(decodeURIComponent(u))[1].split(',').map(Number)) tafla.set(i, { ...tafla.get(i), ...body });
    return { ok: true, json: async () => [], text: async () => '' };
  };
  return { tafla, skrif };
}

test('samstilla: skrifar nýjar, stimplar óbreyttar og merkir horfnar; engin dálkur utan skemans fer upp', async () => {
  const a = H.hraRod(HRATT()), b = H.hraRod(HRATT({ id: 2 }));
  const { tafla, skrif } = gerviSupabase([GEYMT(a), GEYMT(b)]);
  const ut = await H.samstilla({ logs: [HRATT(), HRATT({ id: 3 })], from: '2026-08-24T00:00:00.000Z', to: '2026-08-26T00:00:00.000Z', win: WIN });
  assert.strictEqual(ut.nyjar, 1);
  assert.strictEqual(ut.osnertar, 1);
  assert.strictEqual(ut.horfnar, 1);
  assert.ok(tafla.get(2).horfin, 'færsla 2 átti að merkjast horfin');
  assert.strictEqual(tafla.get(3).starfsmadur, 'prufa');
  const post = skrif.find((s) => s.m === 'POST');
  assert.ok(post.u.includes('on_conflict=id'));
  for (const k of Object.keys(post.body[0])) assert.ok(!['dagur', 'klst', 'fyrst_sed', 'phone_number'].includes(k), 'dálkur á ekki að fara upp: ' + k);
});

test('samstilla: færsla sem var flutt á annan dag er sótt á auðkenni svo sagan haldist', async () => {
  const gamla = H.hraRod(HRATT({ start_time: '2026-07-01T08:00:00+00:00', end_time: '2026-07-01T16:00:00+00:00' }));
  const { tafla } = gerviSupabase([GEYMT(gamla)]);
  // Gervigrunnurinn skilar öllu í dagaglugganum líka, svo við hermum eftir glugga sem er tómur: fyrsta GET skilar engu.
  const upphaflegt = global.fetch; let fyrsta = true;
  global.fetch = async (url, opt = {}) => {
    if ((opt.method || 'GET') === 'GET' && fyrsta) { fyrsta = false; return { ok: true, json: async () => [], text: async () => '' }; }
    return upphaflegt(url, opt);
  };
  const ut = await H.samstilla({ logs: [HRATT()], from: '2026-08-24T00:00:00.000Z', to: '2026-08-26T00:00:00.000Z', win: WIN });
  assert.strictEqual(ut.nyjar, 0);
  assert.strictEqual(ut.timabreytingar, 1);
  assert.strictEqual(tafla.get(1894574).saga.length, 1);
});

// ---- hlið -----------------------------------------------------------------------------------------------------
test('timavera-gogn án köku: 401 og grunnurinn er aldrei lesinn', async () => {
  kollud.length = 0;
  global.fetch = async (url) => { kollud.push(String(url)); throw new Error('óvænt fetch: ' + url); };
  const svar = await gogn.handler({ httpMethod: 'GET', queryStringParameters: { fra: '2026-11-01', til: '2026-11-30' }, headers: {} });
  assert.strictEqual(svar.statusCode, 401);
  assert.ok(!svar.body.includes('radir'));
  assert.deepStrictEqual(kollud.filter((u) => u.includes('timavera_hratt')), []);
});

test('timavera-gogn: POST er hafnað', async () => {
  assert.strictEqual((await gogn.handler({ httpMethod: 'POST', headers: {}, body: '{}' })).statusCode, 405);
});

test('timavera-gogn: tímabil — sjálfgefið, ógilt og of langt', () => {
  assert.deepStrictEqual(gogn._timabil({}, new Date('2026-12-11T10:00:00Z')), { fra: '2026-11-01', til: '2026-12-11' });
  assert.deepStrictEqual(gogn._timabil({ fra: '2026-01-01', til: '2026-01-31' }), { fra: '2026-01-01', til: '2026-01-31' });
  assert.ok(gogn._timabil({ fra: '2026-13-01', til: '2026-01-31' }).villa);
  assert.ok(gogn._timabil({ fra: "2026-01-01'; drop", til: '2026-01-31' }).villa);
  assert.ok(gogn._timabil({ fra: '2026-02-01', til: '2026-01-31' }).villa);
  assert.ok(gogn._timabil({ fra: '2020-01-01', til: '2026-01-31' }).villa);
});

test('timavera-pull POST action hratt án köku: 401 og Tímavera er aldrei kölluð', async () => {
  kollud.length = 0;
  global.fetch = async (url) => { kollud.push(String(url)); throw new Error('óvænt fetch: ' + url); };
  const svar = await pull.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ action: 'hratt', from: '2026-06-01', to: '2026-07-01' }) });
  assert.strictEqual(svar.statusCode, 401);
  assert.deepStrictEqual(kollud.filter((u) => u.includes('timavera.is') || u.includes('timavera_hratt')), []);
});
