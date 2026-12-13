// Lives outside netlify/functions/ on purpose — see nlsh-section-map.test.js.
//
// SAMSKIPTI Á VIÐSKIPTAVINAPRÓFÍL (13.12.2026): auglýsing sem send er á tugi fyrirtækja í einu er ekki samskipti
// viðskiptavinarins, þótt netfang þess sé í viðtakendalistanum. Allt annað á að sjást áfram.
// Gögnin eru tilbúin (engin raunveruleg nöfn eða netföng).
//
// Keyrsla: node --test test/verkkaupar-fjoldapostur.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
delete process.env.HUB_STAFF_PASSWORD;

const { handler } = require('../netlify/functions/verkkaupar');

const margir = (n) => Array.from({ length: n }, (_, i) => 'f' + i + '@annad.test').concat('a@vidsk.test').join(', ');
const postur = (id, sender_email, fjoldi, dags) => ({ id, sender_email, sender_name: 'S' + id, subject: 'Efni ' + id, to_addresses: margir(fjoldi - 1), received_at: dags + 'T10:00:00+00:00' });

const BEINT = [postur(1, 'x@thridji.test', 1, '2026-12-01'), postur(5, 'y@thridji.test', 60, '2026-11-30')];   // nefna verkstaðinn
const VIDTAK = [
  postur(2, 'auglysing@rusl.test', 50, '2026-12-08'),     // fjöldapóstur → hverfur
  postur(3, 'arkitekt@stofa.test', 11, '2026-12-05'),     // venjulegur póstur frá þriðja aðila → stendur
  postur(4, 'okkar@brunaholf.is', 40, '2026-12-04'),      // okkar eigin fjöldapóstur → stendur
  postur(5, 'y@thridji.test', 60, '2026-11-30'),          // fjöldapóstur sem nefnir verkstaðinn → stendur
];

global.fetch = async (url) => {
  const u = new URL(url), tafla = u.pathname.split('/').pop();
  const svar = (body, status = 200) => ({ ok: status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
  if (tafla === 'email_digest') {
    const rod = /to_addresses\.ilike/.test(u.searchParams.get('or') || '') ? VIDTAK : BEINT;
    return svar(JSON.parse(JSON.stringify(rod)));
  }
  if (tafla === 'customer_info') return svar([{ customer_name: 'Prufa ehf.', contact_email: 'a@vidsk.test' }]);
  if (tafla === 'pricing_guide') return svar([{ customer_name: 'Prufa ehf.', worksite_name: 'Prufugata 7', kennitala: '0000000000', dagvinna_rate: 9951 }]);
  return svar([]);
};

test('fjöldapóstur sem aðeins nær viðskiptavininum í viðtakendalista sést ekki; annað stendur, nýjast fyrst', async () => {
  const r = await handler({ httpMethod: 'GET', headers: {}, body: null, queryStringParameters: { name: 'Prufa ehf.' } });
  const d = JSON.parse(r.body);
  assert.deepEqual(d.samskipti.map((m) => m.id), [3, 4, 1, 5]);
  assert.equal(d.postur_lokad, true);
  assert.ok(d.samskipti.filter((m) => m.id !== 1 && m.id !== 5).every((m) => m.to_addresses === undefined), 'viðtakendur fara ekki út án innskráningar');
});
