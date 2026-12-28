// „Á leiðinni inn“: reglan er á EINUM stað (netlify/functions/_leidinni.cjs), sama skrá í slokkvitaeki og brunaholf (verk ea2565bb).
// Þetta próf er líka eins í báðum repóum. Uppdiktaðar tölur. Keyrsla: node --test test/leidinni.test.*
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const SKRA = path.join(__dirname, '..', 'netlify', 'functions', '_leidinni.cjs');
const L = require(SKRA);

test('eintakið er óbreytt: breytirðu reglunni þarf SAMA skrá að fara í bæði repóin og nýtt fingrafar í bæði prófin', () => {
  const f = crypto.createHash('sha256').update(fs.readFileSync(SKRA, 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 16);
  assert.strictEqual(f, '9a783daa83061f3e');
});

test('Slökkvitæki: greitt, kreditfært, drög í Payday, á bið og ógilt telst ekki með', () => {
  const s = [
    { id: 1, num: 'R-1', samtals: '1000.4', status: 'final', dk_invoice_id: 'a' }, { id: 2, num: 'R-2', samtals: 2000.4, status: 'final', dk_invoice_id: 'b' },
    { id: 3, num: 'R-3', samtals: 9, status: 'final', dk_invoice_id: 'c', paid_at: '2026-12-01' }, { id: 4, num: 'R-4', samtals: 50, status: 'final', dk_invoice_id: 'd' },
    { id: 5, num: 'R-5', samtals: -50, status: 'final', is_credit: true, credit_of: 4 }, { id: 6, num: 'R-6', samtals: 300, status: 'final' }, { id: 7, num: 'R-7', samtals: 70, status: 'final' },
    { id: 8, num: 'R-8', samtals: 1, status: 'void' }, { id: 9, num: 'R-9', samtals: 1, status: 'drog' }, { id: 10, num: 'R-10', samtals: 1, status: 'final', krafa_sent_at: '2026-12-01' },
  ];
  const r = L.sl(s, { drogIds: new Set(['b']), maSenda: new Set(['R-6']) }), n = (l) => l.map((x) => x.num).join();
  assert.deepStrictEqual([n(r.ogreitt), n(r.drog_payday), n(r.osent), n(r.osent_bid)], ['R-1', 'R-2', 'R-6', 'R-7']);
  const an = L.sl(s); assert.deepStrictEqual([n(an.ogreitt), n(an.osent), n(an.osent_bid)], ['R-1,R-2', 'R-6,R-7', '']);
  assert.strictEqual(L.summa(an.ogreitt, (x) => x.samtals), 3001, 'summa fyrst, námundað einu sinni');
});

test('Brunahólf: drög líðandi mánaðar eru í Áunnið, ekki í Ósent; falið og klárað hvergi', () => {
  const ky = { tier1: { debtors: [{ invoices: [{ amount: 5 }, { amount: 6, done: true }] }] }, tier2: { debtors: [{ invoices: [{ amount: 1, work_month: '2026-11' }, { amount: 2, work_month: '2026-12' }, { amount: 3 }, { amount: 4, hidden: true }] }] } };
  const u = (r) => [r.ogreitt, r.drog_fyrri, r.drog_nuna].map((l) => l.map((i) => i.amount).join());
  assert.deepStrictEqual(u(L.bh(ky, '2026-12')), ['5', '1,3', '2']);
  assert.deepStrictEqual(u(L.bh(ky, '2027-01')), ['5', '1,2,3', '']);
  assert.deepStrictEqual(u(L.bh(null, '2026-12')), ['', '', '']);
});

test('Ósent Brunahólfs = CG-02, nema talan vanti, sé úr fyrri mánuði eða lægri en drögin', () => {
  const cg = (v, d = '2026-12-05') => L.cg([{ id: 'CG-02', value: v, updated_at: d }], 'CG-02', '2026-12');
  assert.deepStrictEqual(L.osentBh(350, cg('770')), { kr: 770, vinna_an_draga_kr: 420, heimild: 'cg02' });
  for (const [c, h] of [[null, 'drog-vantar'], [cg('770', '2026-11-30'), 'drog-fyrri-manudur'], [cg('100'), 'drog-eldri-tala']]) assert.deepStrictEqual(L.osentBh(350, c), { kr: 350, vinna_an_draga_kr: null, heimild: h });
  assert.strictEqual(cg(null), null, 'tóm tala er ómæld, ekki 0');
});

test('Ósótt tæki: verð verkbeiðninnar, annars jafn hlutur af sölunni', () => {
  const s = new Map([['R-1', 900]]);
  assert.strictEqual(L.verkKr({ num: 'R-1-V1', verd: '250' }, { 'R-1': 3 }, s), 250);
  assert.strictEqual(L.verkKr({ num: 'R-1-V2', verd: null }, { 'R-1': 3 }, s), 300);
  assert.strictEqual(L.verkKr({ num: 'R-9' }, {}, s), 0);
});

test('heildin: liður sem vantar er nefndur, aldrei talinn sem 0 í þögn', () => {
  assert.deepStrictEqual(L.samtals({ sl_ogreitt: 1, sl_osent: 2, bh_ogreitt: 3, bh_osent: 4, bh_aunnid: 5, osott: 0 }), { kr: 15, vantar: [] });
  assert.deepStrictEqual(L.samtals({ sl_ogreitt: 1, sl_osent: 2, bh_ogreitt: 3, bh_osent: 4, bh_aunnid: null, osott: 6 }), { kr: 16, vantar: ['bh_aunnid'] });
});
