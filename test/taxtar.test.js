// Próf: sjálfgefinn tímataxti (28.12.2026) — js/taxtar.js. Ný verk 10.951 / 16.426, eldri verk halda sínum taxta.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../js/taxtar.js');
const drag = (work_month, dv, ev, status = 'draft') => ({ work_month, rate_dagvinna: dv, rate_eftirvinna: ev, status });

test('nýtt verk: 10.951 og 50% ofan á í yfirvinnu', () => {
  assert.deepEqual(T.fyrir(null, []), { dv: 10951, ev: 16426, ur: 'sjalfgefinn' });
  assert.equal(T.yfirvinna(T.DV), T.EV);
  assert.equal(T.fyrir({ dagvinna_rate: null }, [drag('2026-12', null, null)]).dv, 10951, 'nýtt drag án taxta er nýtt verk');
});
test('Verðskrá ræður alltaf', () => {
  assert.deepEqual(T.fyrir({ dagvinna_rate: '9951', eftirvinna_rate: '14927' }, [drag('2026-12', 10951, 16426)]), { dv: 9951, ev: 14927, ur: 'verdskra' });
  assert.equal(T.fyrir({ dagvinna_rate: 12000 }, []).ev, 18000, 'vanti yfirvinnu er hún 50% ofan á');
});
test('eldra verk utan Verðskrár heldur taxta síðustu draga', () => {
  assert.deepEqual(T.fyrir(null, [drag('2026-08', 10300, 15450), drag('2026-11', '9951', '14927')]), { dv: 9951, ev: 14927, ur: 'fyrri_drog' });
  assert.equal(T.fyrir(null, [drag('2026-11', 9000, 13500, 'void'), drag('2026-10', 9951, 14927)]).dv, 9951, 'ógilt drag telst ekki');
});
test('eldra verk sem á aðeins drög án taxta fer á 9.951, ekki taxta nýrra verka', () => {
  assert.deepEqual(T.fyrir({ dagvinna_rate: null }, [drag('2026-06', null, null, 'invoiced')]), { dv: 9951, ev: 14927, ur: 'sjalfgefinn' });
});
test('verk án draga: tímar fyrir des. 2026 þýða eldra verk', () => {
  assert.equal(T.fyrir(null, [], ['2025-06', '2026-12']).dv, 9951);
  assert.equal(T.fyrir(null, [], ['2026-12', '2027-01']).dv, 10951);
});
test('fastarnir í index.html eru þeir sömu og reglan hlaðin á undan þeim', () => {
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.equal(Number(/RG_DEFAULT_RATE_DV = (\d+)/.exec(h)[1]), T.DV);
  assert.equal(Number(/RG_DEFAULT_RATE_EV = (\d+)/.exec(h)[1]), T.EV);
  const s = h.indexOf('/js/taxtar.js'); assert.ok(s > 0 && s < h.indexOf('RG_DEFAULT_RATE_DV'));
});
