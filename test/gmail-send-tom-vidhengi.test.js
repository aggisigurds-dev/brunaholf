// Próf: gmail-send stöðvar aðeins það sem er ÖRUGGLEGA tómt (16.12.2026, Verkefnalisti b364f595).
// Keyrsla: node --test test/gmail-send-tom-vidhengi.test.js
//
// AF HVERJU: 02.11.2026 fór þjónustusamningur út sem auð A4-síða. Fyrsta vörnin (46e585b) var tekin til baka sama dag:
// hún stöðvaði lögmætar sendingar (tools/test-gmail-attachment-guard.cjs, Office með lykilorði). Það sem má aldrei bila:
//   1. auð síða úr okkar teikningu, 0 bæti, villusíða sem .pdf og læsiskrá Office fara ekki, og villan nefnir skjalið;
//   2. ALLT sem vafi leikur á fer óhindrað.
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

// Heilt PDF í sniði jsPDF með einum innihaldsstraumi (þjöppuðum eða ekki).
function pdf(innihald, { thjappa = false, framleidandi = 'jsPDF 4.2.1', aukalega = '' } = {}) {
  const gogn = thjappa ? zlib.deflateSync(Buffer.from(innihald, 'latin1')) : Buffer.from(innihald, 'latin1');
  return Buffer.concat([
    Buffer.from('%PDF-1.3\n3 0 obj\n<</Type /Page ' + aukalega + '/Contents 4 0 R>>\nendobj\n4 0 obj\n<<' + (thjappa ? '/Filter /FlateDecode ' : '') + '/Length ' + gogn.length + '>>\nstream\n', 'latin1'),
    gogn, Buffer.from('\nendstream\nendobj\n8 0 obj\n<<\n/Producer (' + framleidandi + ')\n>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'latin1'),
  ]);
}
const AUTT = '0.5670000000000001 w\n0 G';                        // nákvæmlega það sem auð jsPDF-síða ber
const TEXTI = 'BT\n/F1 16 Tf\n28 800 Td\n(Samningur) Tj\nET';
const b64 = (b) => Buffer.from(b).toString('base64');

const senda = async (attachments, auka = {}) => {
  SEND.length = 0;
  const r = await F.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ account: 'prufa@eldklar.is', to: ['vidtakandi@example.test'], subject: 'Próf', html: '<p>x</p>', attachments, ...auka }) });
  return { status: r.statusCode, j: JSON.parse(r.body), send: SEND.length };
};

for (const [hvad, a] of [
  ['auð PDF-síða úr jsPDF', { filename: 'Samningur.pdf', content: b64(pdf(AUTT)) }],
  ['auð þjöppuð PDF-síða úr jsPDF', { filename: 'Samningur.pdf', content: b64(pdf(AUTT, { thjappa: true })) }],
  ['læsiskrá Office', { filename: '~$samningur.docx', content: b64(Buffer.alloc(162, 1)) }],
  ['villusvar vistað sem PDF', { filename: 'Skýrsla.pdf', content: b64('{"statusCode":"404","error":"not_found"}') }],
  ['villusíða vistuð sem PDF', { filename: 'Skýrsla.pdf', content: b64('<!DOCTYPE html><html><body>404</body></html>') }],
]) {
  test(hvad + ' → 422, ekkert sent, skjalið nefnt', async () => {
    const r = await senda([a]);
    assert.strictEqual(r.status, 422);
    assert.strictEqual(r.j.error, 'ATTACHMENTS_FAILED');
    assert.ok(r.j.message.includes(a.filename), r.j.message);
    assert.strictEqual(r.send, 0);
  });
}

test('tóm skrá af slóð (0 bæti) → 422', async () => {
  SKRA = new ArrayBuffer(0);
  const r = await senda([{ filename: 'Reikningur.pdf', url: 'https://skra.test/a.pdf' }]);
  assert.strictEqual(r.status, 422);
  assert.strictEqual(r.send, 0);
});

test('eitt heilt og eitt autt → ekkert fer', async () => {
  const r = await senda([{ filename: 'heilt.pdf', content: b64(pdf(TEXTI, { thjappa: true })) }, { filename: 'autt.pdf', content: b64(pdf(AUTT)) }]);
  assert.strictEqual(r.status, 422);
  assert.ok(r.j.message.includes('autt.pdf') && !r.j.message.includes('heilt.pdf:'), r.j.message);
  assert.strictEqual(r.send, 0);
});

test('í vafatilviki fer pósturinn', async () => {
  for (const [hvad, atts] of [
    ['heilt jsPDF', [{ filename: 'a.pdf', content: b64(pdf(TEXTI)) }]],
    ['autt PDF frá öðrum en jsPDF', [{ filename: 'a.pdf', content: b64(pdf(AUTT, { framleidandi: 'Payday' })) }]],
    ['stubbur sem heitir .pdf', [{ filename: 'a.pdf', content: b64('PDFDATA') }]],
    ['lítið PDF án strauma', [{ filename: 'a.pdf', content: b64('%PDF-1.4\n%%EOF') }]],
    ['Office með lykilorði (OLE, ekki PK)', [{ filename: 'laun.xlsx', content: b64(Buffer.from('d0cf11e0a1b11ae1', 'hex')) }, { filename: 'samningur.docx', content: b64(Buffer.from('d0cf11e0a1b11ae1', 'hex')) }]],
    ['null-færsla með heilu skjali', [null, { filename: 'a.pdf', content: b64(pdf(TEXTI)) }]],
    ['mynd og csv', [{ filename: 'mynd.png', content: b64(Buffer.from('89504e470d0a1a0a', 'hex')) }, { filename: 'listi.csv', content: b64('a;b\n') }]],
    ['engin viðhengi', []],
  ]) {
    const r = await senda(atts);
    assert.strictEqual(r.status, 200, hvad + ': ' + JSON.stringify(r.j));
    assert.strictEqual(r.send, 1, hvad);
  }
});

test('það sem ekki er hægt að meta telst ekki tómt: dulritað, mynd, óþekkt sía', () => {
  assert.strictEqual(tomtVidhengi('x.pdf', pdf(AUTT, { aukalega: '/Encrypt 9 0 R ' })), null);
  assert.strictEqual(tomtVidhengi('x.pdf', pdf(AUTT, { aukalega: '/Subtype /Image ' })), null);
  assert.strictEqual(tomtVidhengi('x.pdf', Buffer.from(pdf(AUTT).toString('latin1').replace('<</Length', '<</Filter /LZWDecode /Length'), 'latin1')), null);
});
