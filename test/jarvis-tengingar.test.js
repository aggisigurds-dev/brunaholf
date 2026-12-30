// Próf: mælarnir efst á Jarvis og Tengingar-spjaldið telja eftir einni reglu. Keyrir sakja() og teiknaTengingar()
// úr jarvis.html í vm með gervisíðu — ekkert net.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'jarvis.html'), 'utf8').replace(/\r\n/g, '\n');
// fall á efsta stigi: frá „function nafn(" að fyrstu „}" í dálki 0
const fall = (nafn) => { const m = HTML.match(new RegExp('^(async )?function ' + nafn + '\\([\\s\\S]*?^\\}', 'm')); return m ? m[0] : ''; };

test('„Tengingar í lagi" efst og haus spjaldsins sýna sömu brotatölu', async () => {
  const einingar = {};
  const el = (id) => einingar[id] || (einingar[id] = { innerHTML: '', textContent: '', style: {} });
  const s = (id, status, hopur) => ({ id, heiti: id, status, hopur: hopur || 'Þjónustur' });
  const services = [s('a', 'graent'), s('b', 'graent'), s('c', 'gult'), s('d', 'graat'), s('e', 'graent', 'Ferskleiki gagna'),
    s('mail:aggisigurds@gmail.com', 'graent', 'Pósthólf')];
  const umhverfi = vm.createContext({
    document: { getElementById: (id) => el(id) }, $: (q) => el(q.slice(1)), Date, Math, String, Object, Array, console,
    synilegt: () => true, esc: (x) => String(x), stika: (nafn, gildi) => `${nafn}=${gildi};`, VELAR: [], baetaStraum: (t, k) => { if (k === 'hae') einingar.villa = t; },
    soek: async (u) => (u === '/api/kerfisheilsa' ? { counts: { graent: 4, gult: 1, raudt: 0, graat: 1 }, services } : null),
  });
  vm.runInContext('const TG_OPIN = {}; const TG_ROD = { raudt:0, gult:1, graent:2, graat:3 };\n'
    + ['tgTimi', 'tgTalning', 'tgVirkar', 'tgTalid', 'teiknaTengingar', 'sakja'].map(fall).join('\n'), umhverfi);
  await vm.runInContext('sakja()', umhverfi);
  assert.equal(einingar.villa, undefined);
  const efst = /Tengingar í lagi=(\d+\/\d+)/.exec(el('vitals').innerHTML);
  assert.ok(efst, 'mælirinn teiknaðist ekki: ' + el('vitals').innerHTML);
  assert.equal(el('tg-uppf').textContent.split(' ')[0], '3/4');   // grátt og persónulega hólfið utan talningar
  assert.equal(efst[1], '3/4');
});
