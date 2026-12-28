// Ferskleiki banka er mældur per reikning: nýleg kortafærsla má ekki fela að bankareikningurinn sjálfur er eldri.
// Reikningsnúmerin hér eru tilbúningur.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.SUPABASE_URL = 'https://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof';
const dss = require('../netlify/functions/data-sources-status');
const health = require('../netlify/functions/daily-health');

const dagur = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const ut = (iso) => iso.split('-').reverse().join('.');
const A = '0000-26-000111', B = '0000-15-000222', GAMALL = '0000-26-000333', HORFINN = '0000-26-000444', KORT = 'Kort ··5555';
const runa = (reikningur, fra, n) => Array.from({ length: n }, (_, i) => ({ reikningur, bokunardagur: dagur(fra + i) }));
let gogn, skra, koll;
const svar = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j), headers: { get: () => null } });
global.fetch = async (url) => {
  const u = new URL(url);
  if (u.pathname === '/api/data-sources-status') { const r = await dss._innra({ httpMethod: 'GET' }); return svar(JSON.parse(r.body)); }
  const t = u.pathname.split('/').pop(), q = u.searchParams;
  const felag = (q.get('felag') || '').slice(3);
  if (t === 'bank_reikningar') return svar(skra[felag] || []);
  if (t === 'bok_bankafaerslur' && /bokunardagur/.test(q.get('select'))) {
    koll.push(u.search);
    let l = (gogn[felag] || []).slice().sort((a, b) => b.bokunardagur.localeCompare(a.bokunardagur));
    if (q.get('reikningur')) l = l.filter((f) => f.reikningur === q.get('reikningur').slice(3));
    return svar(l.slice(0, Number(q.get('limit') || 1000)));
  }
  return svar([]);
};
const lind = async (key) => { koll = []; const r = await dss._innra({ httpMethod: 'GET' }); return JSON.parse(r.body).sources.find((s) => s.key === key); };
test.beforeEach(() => {
  skra = { brunaholf: [{ numer: A, tegund: 'reikningur' }, { numer: B, tegund: 'reikningur' }, { numer: KORT, tegund: 'kort' }, { numer: GAMALL, tegund: 'reikningur' }] };
  gogn = { brunaholf: [...runa(KORT, 2, 30), ...runa(A, 23, 40), ...runa(B, 22, 15), ...runa(GAMALL, 110, 2)] };
});

test('aldurinn er þess virka reiknings sem er lengst á eftir, ekki nýjustu færslunnar', async () => {
  const s = await lind('bank');
  assert.strictEqual(s.age_days, 23);
  assert.strictEqual(s.newest_real, dagur(23), 'dagsetning og aldur segja það sama');
  assert.strictEqual(s.status, 'stale');
  assert.deepStrictEqual(s.reikningar.map((r) => [r.reikningur, r.age_days, r.virkur]), [
    ['Reikningur ··0111', 23, true], ['Reikningur ··0222', 22, true], ['Kort ··5555', 2, true], ['Reikningur ··0333', 110, false]]);
  assert.strictEqual(s.aukalina.replace(/\u00a0/g, ' '), `Lesið til: Reikningur ··0111 ${ut(dagur(23))} · Reikningur ··0222 ${ut(dagur(22))} · Kort ··5555 ${ut(dagur(2))} — Lítil eða engin hreyfing: Reikningur ··0333 ${ut(dagur(110))}`);
});

test('óhreyfður reikningur litar ekki lindina', async () => {
  gogn.brunaholf = [...runa(A, 1, 40), ...runa(GAMALL, 110, 2)];
  skra.brunaholf = [{ numer: A, tegund: 'reikningur' }, { numer: GAMALL, tegund: 'reikningur' }];
  const s = await lind('bank');
  assert.strictEqual(s.status, 'fresh');
  assert.match(s.aukalina, /Lítil eða engin hreyfing: Reikningur\s··0333/);
});

test('reikningur utan 1000 nýjustu færslnanna er sóttur sér og hverfur ekki', async () => {
  gogn.brunaholf = [...Array.from({ length: 1000 }, (_, i) => ({ reikningur: A, bokunardagur: dagur(i % 90) })), { reikningur: HORFINN, bokunardagur: dagur(200) }];
  skra.brunaholf = [{ numer: A, tegund: 'reikningur' }, { numer: HORFINN, tegund: 'reikningur' }];
  const s = await lind('bank');
  assert.strictEqual(s.reikningar.find((r) => r.reikningur.endsWith('0444')).nyjast, dagur(200));
  assert.strictEqual(koll.filter((k) => k.includes('brunaholf')).length, 2);
});

test('heilt reikningsnúmer fer aldrei í svarið', async () => {
  assert.doesNotMatch(JSON.stringify(await lind('bank')), /0000-/);
});

test('engar færslur: óþekkt staða, ekki fersk', async () => {
  const s = await lind('islandsbanki');
  assert.strictEqual(s.status, 'unknown');
  assert.strictEqual(s.aukalina, null);
});

test('daglega heilsan nefnir reikninginn sem er elstur', async () => {
  const r = JSON.parse((await health._innra({ httpMethod: 'GET', queryStringParameters: { dry: '1' }, headers: {} })).body);
  assert.ok(r.alerts.some((a) => a.startsWith('🔴 Landsbankinn · Brunahólf (Reikningur ··0111) 23 daga gömul')), r.alerts.join('\n'));
});
