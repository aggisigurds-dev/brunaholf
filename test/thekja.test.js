// Jarvis-mælarnir „Vantar reikning / Vantar skýrslu" (VL 5f88bd4b): reikningur á skrá telur, kreditfært og afturkallað ekki.
// Gervigögn — ekkert fer í lifandi grunn.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { leidretta, thekja } = require('../netlify/functions/_thekja.js');

const rod = (base_id, o) => Object.assign({ base_id, kt: String(5000000000 + base_id), kind: 'uttekt', has_report: true, has_invoice: false, billed_payday: false, stada: 'vantar_reikning' }, o);
const sala = (id, base_id, o) => Object.assign({ id, num: 'R-' + id, customer_kt: String(5000000000 + base_id), source: 'uttekt', samtals: '1000', is_credit: false }, o);
const skjal = (customer_base_id, invoice_number, o) => Object.assign({ customer_base_id, invoice_number, amount: 1000, stolpi_stada: null, is_duplicate: false }, o);
const stada = (ut) => Object.fromEntries(ut.map((r) => [r.base_id + (r.kind === 'uttekt' ? '' : ':' + r.kind), r.stada]));

test('reikningur á skrá klárar parið; búðarsala, kreditfært og tvítak gera það ekki', () => {
  const ut = leidretta([rod(1), rod(2), rod(3), rod(4), rod(5), rod(6, { kind: 'brunakerfi' }), rod(7, { kind: 'brunakerfi' })], {
    skjol: [
      skjal(1, 'R-1'),                                        // Akstur á reikningnum
      skjal(2, 'R-2'),                                        // aðeins vörur → búðarsala
      skjal(3, 'R-3'),                                        // línulaus: reikningurinn er til
      skjal(4, 'R-4', { stolpi_stada: 'kreditfaert' }),
      skjal(5, 'R-5', { is_duplicate: true }),
      skjal(6, 'R-6'), skjal(7, 'R-7'),
    ],
    linur: [
      { reikningur_nr: 'R-1', lysing: 'Akstur' }, { reikningur_nr: 'R-2', lysing: 'Slökkvitæki 6 ltr.' },
      { reikningur_nr: 'R-6', lysing: 'Ársskoðun brunakerfis' }, { reikningur_nr: 'R-7', lysing: 'Skýrslugerð' },
    ],
  });
  assert.deepEqual(stada(ut), { 1: 'klarad', 2: 'vantar_reikning', 3: 'klarad', 4: 'vantar_reikning', 5: 'vantar_reikning',
    '6:brunakerfi': 'klarad', '7:brunakerfi': 'vantar_reikning' });
  assert.equal(ut[0].reikningur_a_skra, true);
});

test('fullkreditfærð sala er enginn reikningur: ekkert par án skýrslu, vantar reikning með skýrslu', () => {
  const ut = leidretta([
    rod(1, { has_report: false, has_invoice: true, stada: 'vantar_skyrslu' }),
    rod(2, { has_invoice: true, stada: 'klarad' }),
    rod(3, { has_invoice: true, stada: 'klarad' }),          // kreditfærð OG endurgerð → gildir áfram
    rod(4, { has_report: false, has_invoice: true, stada: 'vantar_skyrslu' }),
  ], {
    solur: [sala(11, 1), sala(12, 2), sala(13, 3), sala(14, 3), sala(15, 4)],
    kredit: [{ credit_of: 11, samtals: '-1000' }, { credit_of: 12, samtals: '-1000' }, { credit_of: 13, samtals: '-1000' }],
    skjol: [skjal(2, 'R-12')],                                 // skjalið ER kreditfærði reikningurinn
  });
  assert.deepEqual(stada(ut), { 2: 'vantar_reikning', 3: 'klarad', 4: 'vantar_skyrslu' });
});

test('Payday stendur sér; skýrsla tengd staðnum telur og birtist þótt sýnin eigi enga röð', () => {
  const ut = leidretta([
    rod(1, { billed_payday: true, stada: 'reikn_payday' }),
    rod(2, { billed_payday: true, stada: 'reikn_payday' }),   // aðeins CANCELLED/CREDIT í Payday → ekki í lifandi listanum
    rod(3, { kind: 'brunakerfi', has_report: false, has_invoice: true, stada: 'vantar_skyrslu' }),
  ], {
    ar: 2026,
    payday: [{ kt: '500000-0001' }],
    skyrslur: [{ base_id: 3, kind: 'brunakerfi' }, { base_id: 9, kind: 'brunakerfi' }],
    felog: [{ id: 9, nafn: 'Próf hf.', kennitala: '5000000009' }],
  });
  assert.deepEqual(stada(ut), { 1: 'reikn_payday', 2: 'vantar_reikning', '3:brunakerfi': 'klarad', '9:brunakerfi': 'vantar_reikning' });
  assert.equal(ut.find((r) => r.base_id === 9).felag, 'Próf hf.');
});

test('thekja sækir allar síður og leiðréttir', async () => {
  const slodir = [];
  const saekja = async (p) => {
    slodir.push(p);
    const off = Number(new URLSearchParams(p.split('?')[1]).get('offset'));
    if (p.startsWith('v_bundle_coverage')) return off === 0 ? Array.from({ length: 1000 }, (_, i) => rod(i + 1)) : [rod(1001)];
    if (p.startsWith('customer_documents?doc_type=eq.reikningur')) return [skjal(1001, 'R-9')];
    return [];
  };
  const ut = await thekja(saekja, 2026);
  assert.equal(ut.length, 1001);
  assert.equal(ut.find((r) => r.base_id === 1001).stada, 'klarad');
  assert.ok(slodir.some((p) => p.startsWith('reikningslinur?reikningur_nr=in.(')));
});
