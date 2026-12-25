// Kröfu yfirlit sýndi tölu með gulri viðvörun þótt gögnin að baki hefðu ekki lesist (25.12.2026). Nú stendur „ómælt".
// Keyrsla: node --test test/krofu-yfirlit-omaelt.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const H = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const F = fs.readFileSync(path.join(__dirname, '..', 'netlify', 'functions', 'krofu-yfirlit-bru.js'), 'utf8');
const a = H.indexOf('  function kyfOmaelt('), b = H.indexOf('\n  }\n', a);
const omaelt = vm.runInNewContext('(' + H.slice(a, b + 4).trim() + ')');

test('talan víkur þegar taflan sem ræður henni las ekki', () => {
  assert.equal(omaelt('CG-02', ['invoice_drafts']), true);
  assert.equal(omaelt('CG-01', ['invoice_drafts']), false, 'ósend drög breyta ekki ógreiddu');
  for (const cg of ['CG-01', 'CG-02', 'CG-04']) assert.equal(omaelt(cg, ['krofur_yfirlit_meta']), true, cg);
  // drög án kennitölu fá greiðandann úr þessum töflum; án þeirra teljast þegar rukkuð drög aftur með
  for (const cg of ['CG-01', 'CG-02', 'CG-04']) for (const t of ['customer_worksite_map', 'pricing_guide']) assert.equal(omaelt(cg, [t]), true, cg + ' ' + t);
});
test('eðlileg svör og aukagögn breyta engu', () => {
  for (const cg of ['CG-01', 'CG-02', 'CG-03', 'CG-04']) {
    assert.equal(omaelt(cg, []), false); assert.equal(omaelt(cg, undefined), false);
    assert.equal(omaelt(cg, ['bank_transactions', 'bok_bankafaerslur']), false);
  }
});
test('heitin eru þau sömu og fallið skrifar í brast, og öll spjöldin nota regluna', () => {
  for (const t of ['krofur_yfirlit_meta', 'customer_worksite_map', 'pricing_guide', 'invoice_drafts']) assert.ok(F.includes("brast.push('" + t + "')"), t);
  assert.match(H, /kyfOmaelt\(cg,brast\)\?'ómælt':fmtNum\(value\)/);
});
