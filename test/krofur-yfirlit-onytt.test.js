// Próf: „Ókláraðar ársskoðanir“ í Kröfu yfirliti telja hvorki úrelt né ónýt tæki (16.12.2026). Tilbúin gögn.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

test('útrunnin tæki: aðeins tæki í notkun', async () => {
  const upphaflegt = globalThis.fetch;
  const svar = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j), headers: { get: () => null } });
  const taeki = ['active', 'ok', 'urelt', 'onytt'].map((status, i) => ({ client: 'Prófun ehf', next_insp: '2020-01-0' + (i + 1), last_insp: null, status }));
  globalThis.fetch = async (url) => svar(String(url).includes('/rest/v1/uttaeki?') ? taeki : []);
  try {
    const H = require('../netlify/functions/krofur-yfirlit');
    const r = await H._innra({ httpMethod: 'GET', queryStringParameters: { year: '2026' }, headers: {} });
    const j = JSON.parse(r.body);
    assert.equal(j.slokk.inspections.overdue_equip, 2);
    assert.equal(j.slokk.inspections.companies[0].overdue_equip, 2);
  } finally { globalThis.fetch = upphaflegt; }
});
