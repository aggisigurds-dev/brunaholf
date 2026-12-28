// „Hver er ég“ í hubbnum: valið nafn ræður, annars innskráningin (verk 6d43937e).
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const kodi = fs.readFileSync(path.join(__dirname, '..', 'hub', 'sameiginlegt.js'), 'utf8');
const fall = /function bhMe\(\)\{[\s\S]*?\n\}catch\(_\)\{ return ''; \} \}/.exec(kodi)[0];
const me = (valid, adg) => new Function('localStorage', 'window', fall + '; return bhMe();')({ getItem: () => valid }, { __hubAdgangur: adg });
const inni = (nafn) => ({ authed: true, user: { nafn } });
test('valið nafn á vélinni ræður', () => assert.strictEqual(me('Aggi', inni('Annþór Próf')), 'Aggi'));
test('ekkert valið: innskráningin ræður, með sömu gælunöfnum og verkefnaskráin', () => {
  assert.strictEqual(me(null, inni('Agnar Próf')), 'Aggi'); assert.strictEqual(me('', inni('Annþór Próf')), 'Anni'); assert.strictEqual(me(null, inni('Camilla Próf')), 'Camilla');
});
test('lota, óinnskráð vél og vantandi svar skila tómu', () => {
  for (const a of [inni('Lota (Claude)'), inni('Claude'), { authed: false, user: null }, {}, undefined]) assert.strictEqual(me(null, a), '');
});
