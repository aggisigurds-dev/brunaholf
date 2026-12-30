// „Sækja Teya færslur“ (js/bokhald-teya-sokn.js): slóðin á Teya og að takkinn kalli ekki lengur á ytri webhook.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const rot = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const { teyaSlod } = require('../js/bokhald-teya-sokn.js');

test('teyaSlod: 3 dagar aftur fyrir nýjustu færslu, til dagsins í dag, án datePreset', () => {
  const u = new URL(teyaSlod('2026-12-23', new Date('2026-12-26T15:00:00Z')));
  assert.equal(u.origin + u.pathname, 'https://business.teya.com/sales/transactions');
  assert.equal(u.searchParams.get('dateFrom'), '2026-12-20T00:00:00.000Z');
  assert.equal(u.searchParams.get('dateTo'), '2026-12-26T23:59:59.999Z');
  assert.equal(u.searchParams.has('datePreset'), false);
  assert.equal(new URL(teyaSlod(null, new Date('2026-12-26T15:00:00Z'))).searchParams.get('dateFrom'), '2026-12-05T00:00:00.000Z');
});

test('takkinn opnar gluggann og ekkert kallar á gamla webhookinn', () => {
  assert.match(rot('js/bokhald.js'), /bokTeyaSokn\.opna\(endurhlada\)/);
  const html = rot('index.html');
  assert.ok(html.indexOf('/js/bokhald-teya-sokn.js') > 0 && html.indexOf('/js/bokhald-teya-sokn.js') < html.indexOf('/js/bokhald.js?'));
  for (const f of ['js/bokhald.js', 'js/bokhald-teya-sokn.js', 'netlify/functions/bok-teya.js']) assert.doesNotMatch(rot(f), /saekja_faerslur|TEYA_PICKUP/);
});
