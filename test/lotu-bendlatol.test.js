// lotu-byrjun: bendlar agentanna eru skrifaðir með útgáfu aðalgreinar, ekki þeirri sem liggur í (eldri) möppu.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { bendlatol } = require('../tools/lotu-byrjun.cjs');

function mappa() {
  const rot = fs.mkdtempSync(path.join(os.tmpdir(), 'bendlatol-'));
  fs.mkdirSync(path.join(rot, 'tools'));
  fs.writeFileSync(path.join(rot, 'tools', 'agenta-bendlar.cjs'), "module.exports={samstilla:()=>'gamla'};");
  return rot;
}

test('útgáfa aðalgreinar ræður þótt mappan geymi eldri útgáfu', () => {
  const rot = mappa();
  const t = bendlatol(rot, () => "module.exports={samstilla:()=>'nyja '+require('path').basename(require('path').dirname(__dirname))};");
  assert.equal(t.samstilla(), 'nyja ' + path.basename(rot), '__dirname er mappan í repóinu');
});

test('finnist aðalgreinin ekki, eða er hún biluð, ræður útgáfan í möppunni', () => {
  assert.equal(bendlatol(mappa(), () => { throw new Error('engin grein'); }).samstilla(), 'gamla');
  assert.equal(bendlatol(mappa(), () => 'þetta er ekki js (').samstilla(), 'gamla');
  assert.equal(bendlatol(mappa(), () => 'module.exports={};').samstilla(), 'gamla');
});
