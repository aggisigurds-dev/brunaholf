// Próf: innlestur reikningaskjala (doc-index, reikningar-read) skráir ekki sama reikninginn aftur undir annarri
// Drive-skrá. Gerviþjónn hermir Drive og PostgREST — ekkert fer í lifandi grunn eða á Drive.
'use strict';
process.env.SUPABASE_URL = 'http://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');
// pdf-parse stubbað: PDF-lesturinn sjálfur er ekki til prófs (og uppsett útgáfa utan Netlify getur verið önnur).
const _load = Module._load;
Module._load = function (req, ...rest) { return req === 'pdf-parse' ? async () => ({ text: PDF_TEXTI }) : _load.call(this, req, ...rest); };
const T = require('../netlify/functions/_tvitak.js');
const DI = require('../netlify/functions/doc-index.js');
const RR = require('../netlify/functions/reikningar-read.js');

let PDF_TEXTI = 'Slökkvitæki ehf kt. 600508-0400 Kaupandi kt. 111111-2229 Reikningur nr. 105001 Dagsetning 05.05.2026 Til greiðslu 12.400';
let skraar = [], skjol = [], skrif = [];

global.fetch = async (url, o = {}) => {
  const u = new URL(String(url)), method = o.method || 'GET';
  const svar = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => JSON.stringify(d),
    arrayBuffer: async () => new TextEncoder().encode('ekki pdf').buffer, headers: { get: () => null } });
  if (u.hostname === 'www.googleapis.com') {
    if (u.pathname === '/drive/v3/files') return svar({ files: skraar });
    return svar(null);
  }
  const tafla = u.pathname.split('/').pop(), p = u.searchParams;
  if (tafla === 'google_oauth') return svar([{ user_email: 'x@x.is', access_token: 't', refresh_token: 'r', expires_at: '2099-01-01T00:00:00Z' }]);
  if (tafla === 'customers_base') return svar([{ id: 7, nafn: 'Félag' }]);
  if (tafla === 'customer_documents') {
    if (method !== 'GET') { const rod = JSON.parse(o.body); skrif.push({ method, rod }); skjol.push(Object.assign({ id: 900 + skjol.length }, rod)); return svar(null); }
    let r = skjol;
    const fid = p.get('drive_file_id'), nr = p.get('invoice_number');
    if (fid) r = r.filter((x) => 'eq.' + x.drive_file_id === fid);
    if (nr) r = r.filter((x) => nr.slice(4, -1).split(',').map((s) => s.replace(/"/g, '')).includes(x.invoice_number));
    return svar(r);
  }
  return svar([]);
};

const gamalt = () => ({ id: 1, drive_file_id: 'gamla', doc_type: 'reikningur', invoice_number: 'R-105001', customer_base_id: 7, amount: 12400, notes: 'Félag - R 105001' });
const skra = (id, name) => ({ id, name, mimeType: 'application/pdf' });
const keyra = async (mod) => {
  const r = await mod._innra({ httpMethod: 'GET', queryStringParameters: { folder: 'mappa' } });
  assert.equal(r.statusCode, 200, r.body);
  return JSON.parse(r.body);
};

test('sami reikningur: sama númer og kredit-staða, ekkert stangast á og eitthvað staðfestir', () => {
  const til = gamalt();
  assert.equal(T.samiReikningur(til, { baseId: 7, amount: 12400, kredit: false }), true);
  assert.equal(T.samiReikningur(til, { baseId: 7, amount: null, kredit: false }), true);
  assert.equal(T.samiReikningur(til, { baseId: null, amount: 12400, kredit: false }), true);
  assert.equal(T.samiReikningur(til, { baseId: 8, amount: 12400, kredit: false }), false);
  assert.equal(T.samiReikningur(til, { baseId: 7, amount: 99, kredit: false }), false);
  assert.equal(T.samiReikningur(til, { baseId: 7, amount: 12400, kredit: true }), false);
  assert.equal(T.samiReikningur(til, { baseId: null, amount: null, kredit: false }), false);   // númerið eitt dugar ekki
});

for (const [heiti, mod] of [['doc-index', DI], ['reikningar-read', RR]]) {
  test(`${heiti}: annað eintak af skráðum reikningi er ekki sett inn`, async () => {
    skraar = [skra('nyja', 'Félag - R 105001 - 05.05.26.pdf')]; skjol = [gamalt()]; skrif = [];
    const d = await keyra(mod);
    assert.equal(skrif.length, 0);
    assert.equal(d.dupSkip, 1);
  });
  test(`${heiti}: tvö eintök sama nýja reikningsins í sömu keyrslu gefa eina röð`, async () => {
    skraar = [skra('a', 'Félag - R 105001 - 05.05.26.pdf'), skra('b', 'Félag - R 105001 - 05.05.26 (1).pdf')]; skjol = []; skrif = [];
    await keyra(mod);
    assert.equal(skrif.length, 1);
    assert.equal(skrif[0].rod.invoice_number, 'R-105001');
  });
}

test('sami dagur og sami kúnni: eldri röð með upphæð fyrir afslátt er sami reikningurinn', () => {
  const til = Object.assign(gamalt(), { amount: 14000, doc_date: '2026-05-05' });
  assert.equal(T.samiReikningur(til, { baseId: 7, amount: 12400, kredit: false, date: '2026-05-05' }), true);
  assert.equal(T.samiReikningur(til, { baseId: 7, amount: 12400, kredit: false, date: '2026-05-06' }), false);
  assert.equal(T.samiReikningur(til, { baseId: 8, amount: 12400, kredit: false, date: '2026-05-05' }), false);
  assert.equal(T.samiReikningur(til, { baseId: 7, amount: 12400, kredit: true, date: '2026-05-05' }), false);
});

// Stólpa-útprentun: ekkert R-númer í skráarheiti og ekkert „Reikningur nr" í textanum.
const STOLPI = 'Félag kt. 111111-2229 05.05.26 Skilmáli1 105001 Slökkvitæki ehf VSK nr. 98107 Til greiðslu : 12.400 Samtals fyrir Vsk.: 14.000';
for (const [heiti, mod] of [['doc-index', DI], ['reikningar-read', RR]]) {
  test(`${heiti}: annað eintak Stólpa-útprentunar er ekki sett inn`, async () => {
    const adur = PDF_TEXTI;
    PDF_TEXTI = STOLPI;
    try {
      skraar = [skra('st', 'stolpi - bls 001.pdf')]; skjol = [gamalt()]; skrif = [];
      const d = await keyra(mod);
      assert.equal(skrif.length, 0);
      assert.equal(d.dupSkip, 1);
    } finally { PDF_TEXTI = adur; }
  });
}
