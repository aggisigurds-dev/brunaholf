// /api/bok-birgdir GET (VL 63eedfea): línurnar bera tillögu um flokkun og vöru, og lesturinn skrifar ekkert.
// Gervigrunnur og gervivörður — ekkert fer í lifandi gögn.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const vord = require.resolve('../netlify/functions/_vord');
require.cache[vord] = { id: vord, filename: vord, loaded: true, exports: { hver: async () => ({ stjornandi: true, nafn: 'Próf' }), vafinn: (h) => h } };
const B = require('../netlify/functions/bok-birgdir.js');

test('GET: tillaga fylgir línunum, fyrri úrskurður seljandans ræður og ekkert er skrifað', async () => {
  const slodir = [];
  global.fetch = async (url, opts = {}) => {
    assert.equal(String(opts.method || 'GET').toUpperCase(), 'GET', 'lesturinn má ekkert skrifa: ' + url);
    const u = new URL(url), t = u.pathname.split('/').pop();
    slodir.push(t + u.search);
    let rows = [];
    if (t === 'kostnadur') rows = [{ id: 5, felag: 'slokkvitaeki', tegund: 'reikningur', stada: 'nytt', gjaldmidill: 'ISK', seljandi_kt: '4501001234', flokkur: 'lager', upphaed: 1240, upphaed_an_vsk: 1000,
      linur: [{ lysing: 'Reykskynjari Zorro stakur (-35%)', magn: 10, upphaed: 900 }, { lysing: 'Sléttun reiknings', magn: 1, upphaed: 100 }, { lysing: 'Stálþráður', magn: 1, upphaed: 0 }] }];
    else if (t === 'vorur') rows = [{ id: 3, nafn: 'Reykskynjari Zorro stakur', flokkur: 'Skynjarar' }];
    else if (t === 'bok_birgdalinur' && u.searchParams.get('flokkun')) rows = [{ vorunr: null, lysing: 'Stálþráður', flokkun: 'verk' }];
    return { ok: true, status: 200, text: async () => JSON.stringify(rows), json: async () => rows, headers: { get: () => null } };
  };
  const r = await B.handler({ httpMethod: 'GET', queryStringParameters: { id: '5' }, headers: {} });
  assert.equal(r.statusCode, 200, r.body);
  const [a, b, c] = JSON.parse(r.body).linur;
  assert.deepEqual([a.tillaga.flokkun, a.tillaga.vara_id, a.flokkun, a.vara_id], ['lager', 3, null, null]);
  assert.equal(b.tillaga.flokkun, 'kostnadur');
  assert.deepEqual([c.tillaga.flokkun, c.tillaga.astaeda], ['verk', 'sama lína frá sama seljanda áður']);
  assert.ok(slodir.some((s) => s.startsWith('bok_birgdalinur') && s.includes('kostnadur_id=neq.5')));
});
