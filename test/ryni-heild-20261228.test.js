// Heildarrýni 28.12.2026: dauðir hnappar sem mega ekki koma aftur. Keyrsla: node --test test/ryni-heild-20261228.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const les = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');

test('multitool: „Bæta möppu“ kallar á fall sem er til', () => {
  const s = les('multitool.html');
  assert.ok(!/\baddFolder\(/.test(s));
  assert.match(s, /add\.onclick=openPickerSave;/);
  assert.match(s, /function openPickerSave\(\)/);
});

test('printSavedInvoice er á efsta stigi og prentar drög án hjálpar frá Tilbúnum reikningum', async () => {
  let skjal = '';
  const w = { state: { ui: {} }, bhLogoDataUrl: async () => '', console, alert: (m) => { throw new Error(m); } };
  w.window = w; w.open = () => ({ document: { write: (h) => { skjal += h; }, close() {} } });
  vm.createContext(w); vm.runInContext(les('hub/renderTilbunirReikningar.js'), w);
  assert.equal(typeof w.printSavedInvoice, 'function');
  await w.printSavedInvoice({ worksite_name: 'Prófunarstaður', work_month: '2026-11', hours_dagvinna: 2, rate_dagvinna: 10000, net_an_vsk: 20000, vsk_amount: 4800, total_m_vsk: 24800,
    materials_jsonb: [{ label: 'Efni', qty: 1, price: 0, total: 0 }] });
  assert.ok(skjal.includes('Prófunarstaður')); assert.ok(skjal.includes('nóv. 2026')); assert.ok(skjal.includes('24.800 kr.'));
  assert.match(les('hub/renderGerdReikninga.js'), /if\(d\) printSavedInvoice\(d\)/);
});
