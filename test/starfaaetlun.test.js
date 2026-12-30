// Mörkin í _starfaaetlun.js fylgja netlify.toml og dagleg heilsa lætur vita þegar starf stoppar, og aðeins þá.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

process.env.SUPABASE_URL = 'https://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof';
const { STORF, hamark } = require('../netlify/functions/_starfaaetlun');
const health = require('../netlify/functions/daily-health');
const { skra } = require('../netlify/functions/_keyrsluskra');

const ROT = path.join(__dirname, '..');
const SL = [process.env.SL_REPO, path.join(ROT, '..', 'slokkvitaeki')].filter(Boolean).find((p) => fs.existsSync(path.join(p, 'netlify.toml')));
const aaetlanir = (rot) => {
  const ut = {}; let fall = null;
  for (const l of fs.readFileSync(path.join(rot, 'netlify.toml'), 'utf8').split(/\r?\n/)) {
    const f = /^\s*\[(.+)\]\s*$/.exec(l); if (f) { fall = (/^functions\."(.+)"$/.exec(f[1]) || [])[1] || null; continue; }
    const s = /^\s*schedule\s*=\s*"([^"]+)"/.exec(l); if (s && fall) ut[fall] = s[1];
  }
  return ut;
};
// Keyrslutímar cron-áætlunar (mínúta, stund, dagur, mánuður, vikudagur) yfir 400 daga, í klst.
const reitur = (r, lo, hi) => { const s = new Set(); for (const b of r.split(',')) { const [svid, skref] = b.split('/'); const [a, c] = svid === '*' ? [lo, hi] : svid.split('-').map(Number); for (let i = a; i <= (c === undefined ? (skref ? hi : a) : c); i += Number(skref || 1)) s.add(i); } return s; };
const timar = (cron) => {
  const [m, h, d, man, v] = cron.split(/\s+/), M = reitur(m, 0, 59), H = reitur(h, 0, 23), D = reitur(d, 1, 31), MA = reitur(man, 1, 12), V = reitur(v, 0, 6), ut = [];
  for (let i = 0; i < 400; i++) {
    const dt = new Date(Date.UTC(2026, 0, 1 + i));
    if (!D.has(dt.getUTCDate()) || !MA.has(dt.getUTCMonth() + 1) || !V.has(dt.getUTCDay())) continue;
    for (const x of H) for (const y of M) ut.push(i * 24 + x + y / 60);
  }
  return ut.sort((a, b) => a - b);
};
const lengsta = (t) => t.slice(1).reduce((x, y, i) => Math.max(x, y - t[i]), 0);

function athuga(rot, lykill) {
  const a = aaetlanir(rot);
  assert.ok(Object.keys(a).length > 5, 'las netlify.toml');
  for (const [fall, cron] of Object.entries(a)) {
    const e = Object.entries(STORF).find(([, s]) => s[lykill] === fall);
    assert.ok(e, fall + ' er með áætlun en vantar í _starfaaetlun.js');
    const [nafn, s] = e, bil = lengsta(timar(cron));
    // Sé árangur aðeins skráður á `skrad` klst. fresti lengist bilið milli lína um það.
    const vaent = s.skrad ? Math.max(bil, s.skrad) + (bil > 1 ? s.skrad : 0) : bil;
    assert.ok(s.max > vaent - (s.skrad && bil > 1 ? 1 : 0), `${nafn}: mörkin ${s.max} klst eru ekki lengri en eðlilegt bil ${vaent} — falskar viðvaranir`);
    assert.ok(s.max <= Math.max(vaent + 1, vaent * 2.6), `${nafn}: mörkin ${s.max} klst eru of rúm fyrir bilið ${vaent} — stopp sæist of seint`);
  }
  for (const [nafn, s] of Object.entries(STORF)) if (s[lykill]) assert.ok(a[s[lykill]], nafn + ' vísar á áætlun sem er ekki í netlify.toml');
}
test('brunaholf: hvert áætlað starf á mörk sem fylgja netlify.toml', () => athuga(ROT, 'bh'));
test('slokkvitaeki: hvert áætlað starf á mörk sem fylgja netlify.toml', { skip: !SL && 'slokkvitaeki er ekki við hliðina' }, () => athuga(SL, 'sl'));

test('daglegt starf sem sleppir úr morgni sést samdægurs kl. 07:10', () => {
  const t = 7 + 10 / 60;
  for (const [nafn, s] of Object.entries(STORF)) {
    if (!s.bh || s.skrad || !(s.max > 24 && s.max < 25)) continue;
    const kl = timar(aaetlanir(ROT)[s.bh])[0];
    const aldurEdlilegur = kl <= t ? t - kl : t + 24 - kl;
    assert.ok(aldurEdlilegur < s.max, nafn);
    if (kl < t - 0.3) assert.ok(aldurEdlilegur + 24 > s.max, nafn + ' sæist ekki sama morgun');
  }
});

test('SQL-skráin setur hvert starf með mörk á vaktlistann', () => {
  const sql = fs.readFileSync(path.join(ROT, 'sql/2026-12-24_automation_jobs_vaktlisti.sql'), 'utf8');
  const adur = ['ajour-fetch', 'ajour-nlsh', 'ajour-teikningar', 'ajour-yfirlit', 'felag-endurlestur', 'gmail-ingest', 'luna-bridge', 'payday-pull', 'payday-skjol', 'skra-stada', 'storage-backup', 'timavera-pull'];
  for (const n of Object.keys(STORF)) assert.ok(adur.includes(n) || sql.includes(`  ('${n}'`), n + ' vantar á vaktlistann');
});

// ── dagleg heilsa (?dry=1) á uppgerðum gögnum ──
const fyrir = (klst) => new Date(Date.now() - klst * 3600e3).toISOString();
const rod = (klst, status = 'success', o = {}) => ({ status, detail: null, source: 'netlify', finished_at: fyrir(klst), ...o });
let storf, keyrslur, lindir, brestur;
const svar = (j, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => j, text: async () => JSON.stringify(j), headers: { get: () => null } });
let skrif = [];
global.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.pathname === '/api/data-sources-status') return svar({ sources: lindir });
  if (u.pathname.endsWith('/automation_jobs')) return svar(storf);
  if (u.pathname.endsWith('/automation_runs')) {
    if (init.method === 'POST') { skrif.push(JSON.parse(init.body)); return svar([]); }
    const n = u.searchParams.get('job_name').replace('eq.', '');
    return brestur === n ? svar({}, false) : svar(keyrslur[n] || []);
  }
  throw new Error('óvænt kall ' + url);
};
const dry = async (o) => {
  ({ storf, keyrslur, lindir = [], brestur = null } = o);
  const r = JSON.parse((await health._innra({ httpMethod: 'GET', queryStringParameters: { dry: '1' }, headers: {} })).body);
  return r.alerts;
};
const starf = (name, schedule = 'Daglega', created_at = fyrir(24 * 90)) => ({ name, label: name, schedule, enabled: true, created_at });

test('eðlileg staða er hljóð: hálfsmánaðarlegt, handvirkt og nýskráð starf valda ekki viðvörun', async () => {
  const a = await dry({
    storf: [starf('payday-skjol'), starf('ajour-nlsh', 'handvirkt'), starf('felag-endurlestur', 'Handvirkt'), starf('trio-cron', 'Daglega', fyrir(3)), starf('timavera-pull'), starf('storage-backup'), starf('ajour-teikningar')],
    keyrslur: { 'payday-skjol': [rod(24 * 9)], 'timavera-pull': [rod(2.9)], 'storage-backup': [rod(2)], 'ajour-teikningar': [rod(23.7)] },
  });
  assert.deepStrictEqual(a, ['✅ Allt í lagi']);
});

test('raunverulegt stopp þagnar ekki: hvert starf með sín mörk', async () => {
  const a = await dry({
    storf: [starf('timavera-pull'), starf('payday-pull'), starf('storage-backup'), starf('payday-skjol'), starf('trio-cron'), starf('nytt-starf')],
    keyrslur: { 'timavera-pull': [rod(7)], 'payday-pull': [rod(24.1)], 'storage-backup': [rod(26)], 'payday-skjol': [rod(24 * 18)] },
  });
  assert.deepStrictEqual(a, ['🟠 timavera-pull — engin keyrsla í 7 klst', '🟠 payday-pull — engin keyrsla í 24 klst', '🟠 storage-backup — engin keyrsla í 26 klst',
    '🟠 payday-skjol — engin keyrsla í 18 daga', '🟠 trio-cron — aldrei keyrt', '🟠 nytt-starf — aldrei keyrt']);
});

test('villa sést alltaf, líka í handvirku starfi, og „warn" sést með skýringu', async () => {
  const a = await dry({
    storf: [starf('ajour-nlsh', 'handvirkt'), starf('storage-backup')],
    keyrslur: { 'ajour-nlsh': [rod(400, 'error', { detail: 'innskráning útrunnin' })], 'storage-backup': [rod(2, 'warn', { detail: 'Afritað 900 skjöl (0 villur, 1200 eftir)' })] },
  });
  assert.match(a[0], /^🔴 ajour-nlsh villa: innskráning útrunnin/);
  assert.match(a.join('\n'), /🟠 storage-backup: Afritað 900 skjöl \(0 villur, 1200 eftir\)/);
});

test('bregðist lestur keyrslna er það sagt, ekki „aldrei keyrt"', async () => {
  const a = await dry({ storf: [starf('payday-pull')], keyrslur: {}, brestur: 'payday-pull' });
  assert.deepStrictEqual(a, ['🟠 payday-pull — náði ekki að lesa keyrslurnar']);
});

test('óþekkt starf fær dagleg mörk', () => {
  assert.strictEqual(hamark({ name: 'eitthvad', schedule: 'Daglega' }), 24.25);
  assert.strictEqual(hamark({ name: 'eitthvad', schedule: 'Handvirkt' }), null);
});

test('keyrsluskráin: árangur á 6 klst. fresti, villa alltaf, og fyrsta heppnaða keyrsla eftir villu', async () => {
  const prof = async (sidasta, status) => { skrif = []; keyrslur = { x: sidasta }; brestur = null; await skra('x', { status, sjaldan: 6 }); return skrif.length; };
  assert.strictEqual(await prof([rod(1)], 'success'), 0);
  assert.strictEqual(await prof([rod(6.1)], 'success'), 1);
  assert.strictEqual(await prof([], 'success'), 1);
  assert.strictEqual(await prof([rod(1, 'error')], 'success'), 1);
  assert.strictEqual(await prof([rod(1)], 'error'), 1);
});
