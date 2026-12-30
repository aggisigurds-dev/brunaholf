// Kragar úr Ajour → Efnislisti (04.12.2026). Textarnir eru raunverulegir rithættir úr ajour_registrations.
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../netlify/functions/_kragar.js');
const MATERIALS = require('../js/gr-materials.js');

test('stærð lesin úr rithættum sem sjást í Ajour', () => {
  const T = {
    '55 Kragi': 55, '110 mm kragi': 110, '55mm Kragi': 55, '110mm kragi': 110, 'Kragi 82mm': 82,
    'kragi 090mm': 90, 'kragi.75mm/30mm': 75, 'kragi.90mmx30': 90, 'Kragi82mm.': 82, 'Kraggi 90mm': 90,
    'kragi  90mm': 90, 'Kragi. 50mm': 50, 'kragi 110m': 110, 'kragi 110 mm': 110, '125 kragi': 125,
    'Kragi 110mm(Borði var nú þegar)': 110, 'Kragi 63mmBorði (var nú þegar)': 63,
    'Stærð gats 110mmKragi 110mm': 110, 'Kragi 75mmStarfsmaður 16 og 182x 50mm þettull': 75,
    'kragi 82mm akríl starfsmaður 1': 82, 'Kragi 90mmStærð gats 90mm': 90,
    'collar 110mm': 110, '2 x 55mm collar': 55, 'Collar 90': 90,
  };
  for (const [s, v] of Object.entries(T)) assert.equal(K.kragaStaerd(s), v, s);
});

test('engin ágiskun: stærðarlaus eða óljós texti gefur null', () => {
  for (const s of ['Bæta við kraga', 'Kragi', '1100mm4 Kragar', 'Gat 110mm', '', null, 'kragi 1100mm']) assert.equal(K.kragaStaerd(s), null, String(s));
});

test('verðskrárlína aðeins fyrir stærð sem er í verðskrá', () => {
  assert.deepEqual(K.verdskraLina(55, MATERIALS), { label: 'Kragi 55mm', price: 3308 });
  assert.equal(K.verdskraLina(50, MATERIALS), null);
  assert.equal(K.verdskraLina(null, MATERIALS), null);
});

test('flokka: verk um alias, mánuður af hakdegi, óþekkt stærð fer í ovist', () => {
  const rows = [
    { serial_number: '1', project_name: 'Fjarðargata NÝTT', subject: '55 Kragi', category_group: 'Gat Ø 032-059', checked_date: '2026-03-02', execution_date: '2026-02-27' },
    { serial_number: '2', project_name: 'Fjarðargata NÝTT', subject: 'Kragi 55mm', category_group: 'Gat Ø 032-059', checked_date: null, execution_date: '2026-03-10' },
    { serial_number: '3', project_name: 'Fjarðargata NÝTT', subject: 'Bæta við kraga', category_group: 'Gat Ø 060-109', checked_date: '2026-03-11' },
    { serial_number: '4', project_name: 'Orkureitur', subject: null, category_group: 'Orkur. Niðurfall með kraga 110+', execution_date: '2026-03-01' },
    { serial_number: '5', project_name: 'Orkureitur', subject: 'Gat 50', category_group: 'Gat Ø 032-059', execution_date: '2026-03-01' },
    { serial_number: '6', project_name: 'Orkureitur', subject: 'Kragi 82mm', category_group: 'x', checked_date: null, execution_date: null },
  ];
  const out = K.flokka(rows, { 'Fjarðargata NÝTT': 'Fjarðagata' }, MATERIALS);
  assert.deepEqual(Object.keys(out).sort(), ['Fjarðagata|2026-03', 'Orkureitur|2026-03']);
  assert.deepEqual(out['Fjarðagata|2026-03'].stk, { 'Kragi 55mm': { n: 2, price: 3308 } });
  assert.equal(out['Fjarðagata|2026-03'].ovist.length, 1);
  assert.equal(out['Fjarðagata|2026-03'].alls, 3);
  assert.equal(out['Orkureitur|2026-03'].alls, 1);           // „Gat 50" er ekki kragi; dagsetningarlaus röð sleppt
  assert.match(out['Orkureitur|2026-03'].ovist[0].texti, /Niðurfall með kraga 110\+/);
});
