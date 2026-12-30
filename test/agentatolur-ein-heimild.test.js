// Fjöldi agenta og skills á Jarvis kemur úr EINNI skrá (28.12.2026). Keyrsla: node --test test/agentatolur-ein-heimild.test.js
// Áður: miðjan 58 · 76, spjaldið 53 · 49, Claude-skipanir 55 skills og bakfallið „26 á diski".
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const R = path.join(__dirname, '..'), les = (s) => fs.readFileSync(path.join(R, s), 'utf8');
const J = les('jarvis.html'), kafli = J.slice(J.indexOf('function sfrMerki'), J.indexOf('async function saekjaSerfraedingar'));

function teikna(stada, skra) {
  const el = {}; const ctx = { window: { innerWidth: 1200, AGENTS_REGISTRY: skra }, document: { getElementById: (id) => (el[id] = el[id] || { innerHTML: '' }) } };
  vm.runInNewContext('var SFR_HLUTVERK={},SFR_ROD=[],SFR_TAKN={},SFR_MERKI_KLASI={};' + kafli + ';teiknaSerfraedinga(J)', Object.assign(ctx, { J: stada }));
  return { tel: el['sfr-teljari'].innerHTML, efni: el['sfr-efni'].innerHTML };
}
const skra = (() => { const c = { window: {} }; vm.runInNewContext(les('js/agents-registry.js'), c); return c.window.AGENTS_REGISTRY; })();
const stada = JSON.parse(les('data/agentar-stada.json'));

test('haus spjaldsins sýnir sömu tölu og agentaskráin', () => {
  assert.match(teikna(stada, skra).tel, new RegExp('^' + skra.agents + ' agentar · ' + skra.skills + ' skills'));
});
test('hver agent og skill úr skránni sést á spjaldinu, líka þau sem eru ekki mæld', () => {
  const { efni } = teikna(stada, skra);
  const maeld = new Set(stada.atridi.map((a) => a.tegund + ':' + a.nafn));
  const utan = skra.list.filter((e) => !maeld.has(e.type + ':' + e.name));
  assert.ok(utan.length > 0);
  for (const e of utan) assert.ok(efni.includes('<span class="sfr-n">' + e.name + '</span>'), e.name + ' vantar');
});
test('vanti agentaskrána heldur spjaldið sinni eigin talningu', () => {
  assert.match(teikna(stada, undefined).tel, /^\d+ agentar · \d+ skills/);
});
test('engin handskrifuð tala stendur eftir', () => {
  assert.doesNotMatch(J, /\d+ á diski/);
  assert.doesNotMatch(les('js/agentanet.js'), /skills til viðbótar/);
});
test('smíðin mælir stöðuna í sömu keyrslu', () => assert.match(les('tools/build-agents-registry.cjs'), /audit-agentar\.cjs'\), '--json'/));
