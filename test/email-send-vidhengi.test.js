// Próf: email-send sendir aldrei póst þegar viðhengi vantar eða er tómt (24.12.2026). Resend og skrár eru hermdar.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.RESEND_API_KEY = 'gervi';
const F = require('../netlify/functions/email-send');
let sent = 0;
globalThis.fetch = async (u) => {
  u = String(u);
  if (u.includes('api.resend.com')) { sent++; return { ok: true, status: 200, text: async () => '{"id":"1"}' }; }
  if (u.endsWith('/vantar.pdf')) return { ok: false, status: 404 };
  return { ok: true, status: 200, arrayBuffer: async () => (u.endsWith('/tom.pdf') ? new ArrayBuffer(0) : Buffer.from('PDFDATA')) };
};
const senda = async (attachments) => {
  sent = 0;
  const r = await F._innra({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ from: 'a@x.test', to: 'b@x.test', subject: 'p', html: 'x', attachments }) });
  return { s: r.statusCode, t: r.body, sent };
};
const heil = { filename: 'heil.pdf', url: 'https://skra.test/heil.pdf' };
for (const [hvad, a] of [['næst ekki', { filename: 'vantar.pdf', url: 'https://skra.test/vantar.pdf' }], ['er 0 bæti', { filename: 'tom.pdf', url: 'https://skra.test/tom.pdf' }], ['ber ekkert innihald', { filename: 'ekkert.pdf' }]]) {
  test('eitt af tveimur ' + hvad + ' → ekkert sent og skjalið nefnt', async () => {
    const r = await senda([heil, a]);
    assert.strictEqual(r.s, 502); assert.strictEqual(r.sent, 0); assert.ok(r.t.includes(a.filename) && !r.t.includes('heil.pdf:'), r.t);
  });
}
test('heil viðhengi, og póstur án viðhengja, fara', async () => {
  for (const a of [[heil], [heil, { filename: 'b.csv', content: 'YTti' }], [], undefined]) { const r = await senda(a); assert.strictEqual(r.s, 200, r.t); assert.strictEqual(r.sent, 1); }
});
