// Próf: gmail-send neitar að senda tómt eða ónýtt viðhengi (16.12.2026, Verkefnalisti b364f595).
// Keyrsla: node --test test/gmail-send-tom-vidhengi.test.js
//
// AF HVERJU: 02.11.2026 fór þjónustusamningur út sem auð A4-síða (um 3 KB). Það sem má aldrei bila: auð síða, 0 bæta
// skrá, villusíða í stað PDF og læsiskrá Office fara ekki, villan nefnir skjalið, og heil skjöl fara eins og áður.
// Ekkert er sent: Google og Supabase eru hermd í fetch.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const zlib = require('node:zlib');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

const SEND = [];
let SKRA = null;            // svarið við url-viðhengi
globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  if (url.includes('gmail.googleapis.com')) { SEND.push(init.body); return { ok: true, status: 200, json: async () => ({ id: 'm1', threadId: 't1' }) }; }
  if (url.startsWith('https://skra.test/')) return { ok: true, status: 200, arrayBuffer: async () => SKRA };
  return { ok: true, status: 201, json: async () => [] };
};
const gp = require.resolve('../netlify/functions/_google');
require.cache[gp] = { id: gp, filename: gp, loaded: true, exports: {
  freshAccessTokenFor: async () => 'gervi', freshAccessToken: async () => 'gervi', listConnectedAccounts: async () => [],
  json: (statusCode, o) => ({ statusCode, body: JSON.stringify(o) }), cors: () => ({}),
} };
const hp = require.resolve('../netlify/functions/hub-adgangar');
require.cache[hp] = { id: hp, filename: hp, loaded: true, exports: { erPosturToki: async () => true } };
const F = require('../netlify/functions/gmail-send');
const { tomtVidhengi } = require('../netlify/functions/_vidhengi-tomt');

// Lágmarks-PDF með einum innihaldsstraumi (þjöppuðum eða ekki).
function pdf(innihald, thjappa) {
  const gogn = thjappa ? zlib.deflateSync(Buffer.from(innihald, 'latin1')) : Buffer.from(innihald, 'latin1');
  return Buffer.concat([
    Buffer.from('%PDF-1.3\n1 0 obj\n<</Type /Page /Contents 2 0 R>>\nendobj\n2 0 obj\n<<' + (thjappa ? '/Filter /FlateDecode ' : '') + '/Length ' + gogn.length + '>>\nstream\n', 'latin1'),
    gogn, Buffer.from('\nendstream\nendobj\ntrailer\n<<>>\n%%EOF\n', 'latin1'),
  ]);
}
const AUTT = '0.5670000000000001 w\n0 G';                        // nákvæmlega það sem auð jsPDF-síða ber
const TEXTI = 'BT\n/F1 16 Tf\n28 800 Td\n(Samningur) Tj\nET';

const senda = async (attachments, auka = {}) => {
  SEND.length = 0;
  const r = await F.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ account: 'prufa@eldklar.is', to: ['vidtakandi@example.test'], subject: 'Próf', html: '<p>x</p>', attachments, ...auka }) });
  return { status: r.statusCode, j: JSON.parse(r.body), send: SEND.length };
};

for (const [hvad, a] of [
  ['auð PDF-síða', { filename: 'Samningur.pdf', content: pdf(AUTT, false).toString('base64') }],
  ['auð þjöppuð PDF-síða', { filename: 'Samningur.pdf', content: pdf(AUTT, true).toString('base64') }],
  ['læsiskrá Office', { filename: '~$samningur.docx', content: Buffer.alloc(162, 1).toString('base64') }],
  ['villusíða í stað PDF', { filename: 'Skýrsla.pdf', content: Buffer.from('{"statusCode":"404","error":"not_found"}').toString('base64') }],
]) {
  test(hvad + ' → 422, ekkert sent, skjalið nefnt', async () => {
    const r = await senda([a]);
    assert.strictEqual(r.status, 422);
    assert.strictEqual(r.j.error, 'ATTACHMENT_EMPTY');
    assert.ok(r.j.message.includes(a.filename), r.j.message);
    assert.strictEqual(r.send, 0);
  });
}

test('tóm skrá af slóð (0 bæti) → 422, líka með allowPartial', async () => {
  SKRA = new ArrayBuffer(0);
  const r = await senda([{ filename: 'Reikningur.pdf', url: 'https://skra.test/a.pdf' }], { allowPartial: true });
  assert.strictEqual(r.status, 422);
  assert.strictEqual(r.send, 0);
});

test('eitt heilt og eitt autt → ekkert fer, aðeins það auða nefnt', async () => {
  const r = await senda([{ filename: 'heilt.pdf', content: pdf(TEXTI, true).toString('base64') }, { filename: 'autt.pdf', content: pdf(AUTT, false).toString('base64') }]);
  assert.strictEqual(r.status, 422);
  assert.deepStrictEqual(r.j.empty, ['autt.pdf']);
  assert.strictEqual(r.send, 0);
});

test('heil skjöl og póstur án viðhengja fara eins og áður', async () => {
  for (const atts of [
    [{ filename: 'a.pdf', content: pdf(TEXTI, false).toString('base64') }],
    [{ filename: 'b.pdf', content: pdf(TEXTI, true).toString('base64') }],
    [{ filename: 'mynd.png', content: Buffer.from('89504e470d0a1a0a', 'hex').toString('base64') }],
    [{ filename: 'listi.csv', content: Buffer.from('a;b\n').toString('base64') }],
    [],
  ]) {
    const r = await senda(atts);
    assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    assert.strictEqual(r.send, 1);
  }
});

test('það sem ekki er hægt að meta fer í gegn: dulritað, mynd, óþekkt sía', () => {
  const med = (auki) => Buffer.from(pdf(AUTT, false).toString('latin1').replace('<</Type /Page', '<<' + auki + ' /Type /Page'), 'latin1');
  assert.strictEqual(tomtVidhengi('x.pdf', med('/Encrypt 9 0 R')), null);
  assert.strictEqual(tomtVidhengi('x.pdf', med('/Subtype /Image')), null);
  assert.strictEqual(tomtVidhengi('x.pdf', Buffer.from(pdf(AUTT, false).toString('latin1').replace('<</Length', '<</Filter /LZWDecode /Length'), 'latin1')), null);
});
