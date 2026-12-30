'use strict';
// Svar við vistun má ekki endurteikna reitinn undan þeim sem er að skrifa (30.12.2026).
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const k = fs.readFileSync(path.join(__dirname, '../heimdall/bokhald.js'), 'utf8').replace(/\r\n/g, '\n');
const fall = k.match(/function endurteiknaUppl\(\)\{[\s\S]*?\n\}/)[0];
function uppsetning() {
  const reitur = { matches: (q) => q === 'input[data-breyta]', addEventListener: (t, f) => { reitur[t] = f; } };
  const u = { innerHTML: 'gamalt', contains: (x) => x === reitur };
  const c = { $: () => u, s: { opid: { id: 1 }, vistar: 0 }, document: { activeElement: null }, setTimeout: (f) => f(), uppl: () => 'nýtt' };
  vm.createContext(c); vm.runInContext(fall, c);
  return { c, u, reitur };
}
test('teiknað strax þegar enginn er að skrifa', () => { const { c, u } = uppsetning(); c.endurteiknaUppl(); assert.equal(u.innerHTML, 'nýtt'); });
test('reitur í ritun stendur; teiknað þegar farið er úr honum', () => {
  const { c, u, reitur } = uppsetning(); c.document.activeElement = reitur; c.endurteiknaUppl(); c.endurteiknaUppl();
  assert.equal(u.innerHTML, 'gamalt');
  c.document.activeElement = null; reitur.blur(); assert.equal(u.innerHTML, 'nýtt');
});
test('ekki teiknað á meðan önnur vistun er í gangi (ný gildi eru ekki komin)', () => {
  const { c, u } = uppsetning(); c.s.vistar = 1; c.endurteiknaUppl(); assert.equal(u.innerHTML, 'gamalt');
  assert.match(k, /s\.vistar=\(s\.vistar\|\|0\)\+1/); assert.match(k, /s\.vistar--\n if\(el\?\.isConnected\)\{endurteiknaUppl\(\)/);
});
