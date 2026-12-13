// Lives outside netlify/functions/ on purpose — see nlsh-section-map.test.js.
//
// SAMSKIPTI Á VIÐSKIPTAVINAPRÓFÍL (13.12.2026): auglýsing sem send er á tugi fyrirtækja í einu er ekki samskipti
// viðskiptavinarins, þótt netfang þess sé í viðtakendalistanum. Allt annað á að sjást áfram.
// Gögnin eru tilbúin (engin raunveruleg nöfn eða netföng).
//
// Keyrsla: node --test test/verkkaupar-fjoldapostur.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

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

const LEYND = 'prufuleyndarmal-fjoldapostur-0123456789';
const PW = '2026-11-01T00:00:00+00:00';
const gogn = Buffer.from(JSON.stringify({ uid: 1, exp: Math.floor(Date.now() / 1000) + 3600, v: PW })).toString('base64url');
const KAKA = 'hub_user=' + encodeURIComponent(gogn + '.' + crypto.createHmac('sha256', LEYND).update(gogn).digest('base64url'));
let STADFESTING = 'i_lagi';

const ALLIR = [...new Map([...BEINT, ...VIDTAK].map((m) => [m.id, m])).values()].sort((a, b) => b.received_at.localeCompare(a.received_at));

global.fetch = async (url) => {
  const u = new URL(url), tafla = u.pathname.split('/').pop();
  const svar = (body, status = 200) => ({ ok: status < 300, status, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(body)), text: async () => JSON.stringify(body) });
  if (tafla === 'hub_adgangar_stilling') return svar([{ session_secret: LEYND, pw_changed_at: PW }]);
  if (tafla === 'hub_adgangar') return svar([{ id: 1, nafn: 'Prufa', notandanafn: 'prufa', rola: 'Admin', virkur: true }]);
  if (tafla === 'email_digest') {
    const idir = u.searchParams.get('id');
    if (!idir) return svar(ALLIR);
    if (STADFESTING === 'bilad') return svar({ message: 'statement timeout' }, 500);
    assert.ok(!/to_addresses/.test(u.searchParams.get('or')), 'staðfestingin spyr ekki um viðtakendur');
    return svar(BEINT.filter((m) => idir.includes(String(m.id))).map((m) => ({ id: m.id })));
  }
  if (tafla === 'customer_info') return svar([{ customer_name: 'Prufa ehf.', contact_email: 'a@vidsk.test' }]);
  if (tafla === 'pricing_guide') return svar([{ customer_name: 'Prufa ehf.', worksite_name: 'Prufugata 7', kennitala: '0000000000', dagvinna_rate: 9951 }]);
  return svar([]);
};

const sottur = async () => JSON.parse((await handler({ httpMethod: 'GET', headers: { cookie: KAKA }, body: null, queryStringParameters: { name: 'Prufa ehf.' } })).body);

test('fjöldapóstur sem aðeins nær viðskiptavininum í viðtakendalista sést ekki; annað stendur í sömu röð', async () => {
  STADFESTING = 'i_lagi';
  const d = await sottur();
  assert.equal(d.postur_lokad, false);
  assert.deepEqual(d.samskipti.map((m) => m.id), [3, 4, 1, 5]);
});

test('bregðist staðfestingarfyrirspurnin hverfur enginn póstur', async () => {
  STADFESTING = 'bilad';
  const d = await sottur();
  assert.deepEqual(d.samskipti.map((m) => m.id), [2, 3, 4, 1, 5]);
});
