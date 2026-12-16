// Próf: Drög-stöðin athugar netfang reiknings og Payday-skráningu greiðanda (plan 006).
// Keyrsla: node --test test/drogstod-gatlisti.test.js
// Öll gögn tilbúin (Próf ehf, kt 0101010101, a@b.is); fetch hermt, ekkert fer á netið og ekkert er skrifað.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

const G = require(path.join(__dirname, '..', 'netlify', 'functions', '_drogstod-gatlisti'));

// ── hrein föll ──────────────────────────────────────────────────────────────
test('1. netfang úr customer_info.invoice_email (nafn, hástafaóháð)', () => {
  const u = G.uppflettingar({ info: [{ customer_name: 'Próf ehf', invoice_email: 'a@b.is' }] });
  assert.deepEqual(G.greidandaAthuganir({ customer: 'PRÓF EHF', kt: '', ws: 'x' }, u), { netfang: true, payday: false });
});

test('2. netfang úr Payday; kt með bandstriki passar ssn', () => {
  const u = G.uppflettingar({ payday: [{ ssn: '0101010101', netfang: 'a@b.is' }] });
  assert.deepEqual(G.greidandaAthuganir({ customer: 'Annað', kt: '010101-0101', ws: 'x' }, u), { netfang: true, payday: true });
});

test('3. netfang úr customer_worksite_map fyrir verkstaðinn', () => {
  const u = G.uppflettingar({ cwmap: [{ worksite_name: 'Prófvegur 1', netfang: 'a@b.is' }] });
  assert.deepEqual(G.greidandaAthuganir({ customer: 'Próf ehf', kt: '0101010101', ws: 'prófvegur 1' }, u), { netfang: true, payday: false });
});

test('4. ekkert af þessu → bæði false; tóm kt → payday false', () => {
  const u = G.uppflettingar({ info: [{ customer_name: 'Annað ehf', invoice_email: 'a@b.is' }], payday: [{ ssn: '0101010101', netfang: 'a@b.is' }] });
  assert.deepEqual(G.greidandaAthuganir({ customer: 'Próf ehf', kt: '0202020202', ws: 'y' }, u), { netfang: false, payday: false });
  assert.equal(G.greidandaAthuganir({ customer: 'Próf ehf', kt: '', ws: 'y' }, u).payday, false);
});

test('5. Payday-röð með tómt netfang → payday true, netfang false', () => {
  const u = G.uppflettingar({ payday: [{ ssn: '0101010101', netfang: '  ' }] });
  assert.deepEqual(G.greidandaAthuganir({ customer: 'Próf ehf', kt: '0101010101', ws: 'y' }, u), { netfang: false, payday: true });
});

// ── endapunkturinn ──────────────────────────────────────────────────────────
const mAgo = (n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const WM = mAgo(1);
const svar = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
let TAFLUR = {};
globalThis.fetch = async (input) => {
  const url = String(input);
  const m = /\/rest\/v1\/([a-z_]+)\?/.exec(url);
  const off = Number((/offset=(\d+)/.exec(url) || [])[1] || 0);
  if (!m || off > 0) return svar([]);
  return svar(TAFLUR[m[1]] || []);
};
const R = require(path.join(__dirname, '..', 'netlify', 'functions', 'reikningspunktar'));
const stada = async () => JSON.parse((await R._innra({ httpMethod: 'GET', headers: {}, queryStringParameters: { op: 'stada' } })).body);
const drog = (ws, nafn, kt) => ({ worksite_name: ws, work_month: WM, status: 'draft', source: 'hub', total_m_vsk: 1000, fixed_total: 0, customer_name: nafn, kennitala: kt, hours_dagvinna: 5, hours_eftirvinna: 0, materials_total: 0, notes: '', updated_at: new Date().toISOString() });

test('6. tvö drög: netfang og Payday mæld rétt, ready false hjá því seinna', async () => {
  TAFLUR = {
    invoice_drafts: [drog('Vegur A', 'Próf ehf', '0101010101'), drog('Vegur B', 'Hitt ehf', '0303030303')],
    customer_info: [{ customer_name: 'Annað ehf', invoice_email: 'a@b.is' }],
    payday_vidskiptavinir: [{ ssn: '0101010101', netfang: 'a@b.is' }],
  };
  const s = await stada();
  const a = s.verk.find((v) => v.ws === 'Vegur A'), b = s.verk.find((v) => v.ws === 'Vegur B');
  assert.equal(a.checks.netfang, true); assert.equal(a.checks.payday, true);
  assert.equal(b.checks.netfang, false); assert.equal(b.checks.payday, false);
  assert.equal(b.ready, false);
  assert.deepEqual(s.omaeld_athuganir, []);
});

test('7. tómur Payday-lestur → athuganir ómældar og ekki í checks', async () => {
  TAFLUR = {
    invoice_drafts: [drog('Vegur A', 'Próf ehf', '0101010101')],
    customer_info: [{ customer_name: 'Annað ehf', invoice_email: 'a@b.is' }],
    payday_vidskiptavinir: [],
  };
  const s = await stada();
  assert.ok(s.omaeld_athuganir.includes('payday') && s.omaeld_athuganir.includes('netfang'));
  for (const v of s.verk) { assert.equal('payday' in v.checks, false); assert.equal('netfang' in v.checks, false); }
});

test('8. svarið inniheldur aldrei netfang', async () => {
  TAFLUR = {
    invoice_drafts: [drog('Vegur A', 'Próf ehf', '0101010101')],
    customer_info: [{ customer_name: 'Próf ehf', invoice_email: 'a@b.is' }],
    payday_vidskiptavinir: [{ ssn: '0101010101', netfang: 'a@b.is' }],
    customer_worksite_map: [{ worksite_name: 'Vegur A', customer_name: 'Próf ehf', netfang: 'a@b.is' }],
  };
  const s = await stada();
  assert.equal(JSON.stringify(s).includes('@'), false);
});
