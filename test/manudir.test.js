// Mánuður n mánuðum fyrr er réttur alla daga, líka þann 29., 30. og 31.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { fyrir } = require('../js/manudir.js');

const RaunDate = Date;
const medKlukku = async (iso, f) => {
  global.Date = class extends RaunDate { constructor(...a) { super(...(a.length ? a : [iso])); } static now() { return RaunDate.parse(iso); } };
  try { return await f(); } finally { global.Date = RaunDate; }
};

test('31.12.2026 mínus 1, 2, 3, 6 og 12 mánuðir', () => medKlukku('2026-12-31T12:00:00Z', () => {
  assert.deepStrictEqual([0, 1, 2, 3, 6, 12].map((n) => fyrir(n)), ['2026-12', '2026-11', '2026-10', '2026-09', '2026-06', '2025-12']);
}));

test('allir dagar í tvö ár: n mánuðir til baka er alltaf nákvæmlega n mánuðir', () => {
  const nr = (ym) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7));
  for (let i = 0; i < 731; i++) {
    const d = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
    for (const n of [1, 3, 4]) assert.strictEqual(nr(d) - nr(fyrir(n, d)), n, d + ' mínus ' + n);
  }
});

test('mánuður á undan gjalddaga; ógild dagsetning gefur null', () => {
  assert.strictEqual(fyrir(1, '2026-07-31'), '2026-06');
  assert.strictEqual(fyrir(1, '2026-03-30'), '2026-02');
  assert.strictEqual(fyrir(1, '2026-01-15'), '2025-12');
  assert.strictEqual(fyrir(1, 'rugl'), null);
});

test('reikningspunktar miða við réttan mánuð þann 31.', async () => {
  process.env.SUPABASE_URL = 'https://supabase.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof';
  const slodir = [], gamla = global.fetch;
  global.fetch = async (u) => { slodir.push(decodeURIComponent(String(u))); return { ok: true, status: 200, json: async () => [], text: async () => '[]', headers: { get: () => null } }; };
  try {
    const rp = require('../netlify/functions/reikningspunktar.js');
    await medKlukku('2026-12-31T12:00:00Z', () => (rp._innra || rp.handler)({ httpMethod: 'GET', queryStringParameters: { op: 'stada' }, headers: {} }));
  } finally { global.fetch = gamla; }
  const m = slodir.map((s) => /efnislisti_documents.*work_month=gte\.(\d{4}-\d{2})/.exec(s)).find(Boolean);
  assert.ok(m, 'fallið las ekki efnislistana:\n' + slodir.join('\n'));
  assert.strictEqual(m[1], '2026-08');
});

test('enginn dregur mánuði frá deginum í dag með setMonth án þess að setja daginn á 1.', () => {
  const rot = path.join(__dirname, '..');
  const skrar = ['index.html', ...fs.readdirSync(path.join(rot, 'netlify/functions')).filter((f) => f.endsWith('.js')).map((f) => 'netlify/functions/' + f)];
  for (const f of skrar) {
    const t = f === 'index.html' ? require('../tools/kljufa-hub.cjs').hubTexti() : fs.readFileSync(path.join(rot, f), 'utf8');
    for (const m of t.matchAll(/set(?:UTC)?Month\([^;\n]{0,60}?get(?:UTC)?Month\(\) - /g)) {
      const lina = t.slice(t.lastIndexOf('\n', m.index) + 1, t.indexOf('\n', m.index));
      assert.match(lina, /set(UTC)?Date\(1\)/, f + ': ' + lina.trim().slice(0, 160));
    }
  }
});
