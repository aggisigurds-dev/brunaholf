// Tímaskýrslan á að komast á eitt blað þegar hún getur það, og samantektin á starfsmann má aldrei klofna milli blaða.
// Agnar 28.12.2026: 16 raðir og 4 starfsmenn, síðasti starfsmaðurinn datt einn á nýtt blað.
// jsPDF er ekki háð repósins, svo prófið notar uppgerðarskjal sem reiknar hæðir eins og autoTable (letur × 1,15 + bil).
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const { hubTexti } = require('../tools/kljufa-hub.cjs');

const src = hubTexti();
const fall = (n) => {
  const a = src.indexOf('function ' + n + '(');
  assert.ok(a >= 0, n + ' fannst ekki');
  // Fallið endar á fyrstu línu sem er aðeins „}“.
  const m = /\r?\n\}/.exec(src.slice(a));
  return src.slice(a, a + m.index + m[0].length);
};

function teikna(nRadir, nStarfsmenn, yfCfg) {
  const H = 841.89;
  const ut = { bls: 1, toflur: [] };
  const doc = {
    internal: { pageSize: { getWidth: () => 595.28, getHeight: () => H } },
    addPage() { ut.bls++; },
    autoTable(o) {
      const hæð = (st) => st.fontSize * 1.15 + st.cellPadding.top + st.cellPadding.bottom;
      const nedst = H - o.margin.bottom;
      const byrjar = ut.bls;
      let y = o.startY + hæð(o.headStyles);
      for (let i = 0; i < o.body.length; i++) {
        if (y + hæð(o.bodyStyles) > nedst) { ut.bls++; y = 40 + hæð(o.headStyles); }
        y += hæð(o.bodyStyles);
      }
      ut.toflur.push({ byrjar, endar: ut.bls, letur: o.bodyStyles.fontSize, bil: o.bodyStyles.cellPadding.top });
      doc.lastAutoTable = { finalY: y };
    },
  };
  for (const n of ['setDrawColor', 'setLineWidth', 'line', 'setFont', 'setFontSize', 'setTextColor', 'text']) doc[n] = () => {};
  const c = {
    BH_PDF_L: 54, _phr: String, tbkSavedYf: () => null, monthLabelStatic: String,
    BH_PDF_HEAD: { fontSize: 6.5, cellPadding: { top: 0, bottom: 7 } },
    BH_PDF_BODY: { fontSize: 9, cellPadding: { top: 9, bottom: 9 } },
    bhPdfHaus() {}, bhPdfMerki() {}, bhPdfTitill: (_d, _t, y) => y,
  };
  vm.createContext(c);
  vm.runInContext(['tbkYfSplit', 'tbkRowSplit', 'tbkThrTxt', 'drawTimabokPage'].map(fall).join('\n'), c);
  const rows = Array.from({ length: nRadir }, (_, i) => ({
    date: '2026-12-' + String(1 + (Math.floor(i / nStarfsmenn) % 28)).padStart(2, '0'),
    employee: 'starfsmadur ' + (i % nStarfsmenn), time_in: '08:00', time_out: '18:00', hours: 10,
  }));
  c.drawTimabokPage(doc, null, 'Prófverk', '2026-12', rows, yfCfg || { on: false, thr: 8 });
  return ut;
}

test('16 raðir og 4 starfsmenn (Rauðhella 11) komast á eitt blað', () => {
  assert.strictEqual(teikna(16, 4).bls, 1);
});

test('27 raðir með yfirvinnudálkum komast á eitt blað með læsilegu letri', () => {
  const u = teikna(27, 2, { on: true, thr: 8 });
  assert.strictEqual(u.bls, 1);
  assert.ok(u.toflur.every((t) => t.letur >= 8));
});

test('fáar raðir halda fullu línubili', () => {
  const u = teikna(3, 2);
  assert.strictEqual(u.toflur[0].bil, 8.5);
  assert.strictEqual(u.toflur[0].letur, 9);
});

test('samantektin klofnar aldrei milli blaða, hver sem fjöldi raða er', () => {
  for (let n = 1; n <= 90; n++) for (const e of [1, 4, 8]) for (const on of [false, true]) {
    const s = teikna(n, e, { on, thr: 8 }).toflur[1];
    assert.strictEqual(s.byrjar, s.endar, `${n} raðir, ${e} starfsmenn, yfirvinna ${on}`);
  }
});
