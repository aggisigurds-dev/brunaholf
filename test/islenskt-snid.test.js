// js/islenskt-snid.js — íslenskt snið þar sem vafrinn kann ekki íslensku (24.12.2026).
// Node kann íslensku (fullt ICU), Chrome ekki. „Vafri án íslensku" er því hermdur: köll á 'is-IS' falla í
// ensku eins og mælt var í Chrome 159, og útkoman er borin saman við íslenskuna sem Node kann sjálft.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const KODI = fs.readFileSync(path.join(__dirname, '../js/islenskt-snid.js'), 'utf8');
const DAGS = fs.readFileSync(path.join(__dirname, '../js/dags-snid.js'), 'utf8');
const AN_ISLENSKU = `(() => {
  const is = (l) => /^is(-|$)/i.test(String(Array.isArray(l) ? l[0] : l)), en = (l) => (is(l) ? 'en-US' : l);
  for (const T of [Number, BigInt, Date]) for (const n of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
    const r = T.prototype[n]; if (r) T.prototype[n] = function (l, o) { return r.call(this, en(l), o); };
  }
  for (const n of ['NumberFormat', 'DateTimeFormat']) {
    const R = Intl[n]; const N = function (l, o) { return new R(en(l), o); };
    N.prototype = R.prototype; N.supportedLocalesOf = (l) => R.supportedLocalesOf([].concat(l).filter((x) => !is(x)));
    Intl[n] = N;
  }
})();`;
const vafri = ({ islenska = false, snid = true, dags = false } = {}) => {
  const c = vm.createContext({ console });
  vm.runInContext('globalThis.window = globalThis;' + (islenska ? '' : AN_ISLENSKU) + (snid ? KODI : '') + (dags ? DAGS : ''), c);
  return (s) => vm.runInContext(s, c);
};
const bil = (s) => String(s).replace(/[\u00a0\u202f]/g, ' ');

test('hermirinn er eins og Chrome: án skrárinnar kemur enskt snið', () => {
  const v = vafri({ snid: false });
  assert.equal(v("(23837).toLocaleString('is-IS')"), '23,837');
  assert.equal(v("new Intl.NumberFormat('is-IS').format(1234567.8)"), '1,234,567.8');
  assert.equal(v("new Date(0).toLocaleDateString('is-IS',{month:'long',timeZone:'UTC'})"), 'January');
});

test('vafri sem kann íslensku: skráin snertir ekkert', () => {
  const v = vafri({ islenska: true, snid: false });
  v('globalThis.f = [Number.prototype.toLocaleString, BigInt.prototype.toLocaleString, Intl.NumberFormat, Intl.DateTimeFormat, Date.prototype.toLocaleString, Date.prototype.toLocaleDateString, Date.prototype.toLocaleTimeString];');
  v(KODI);
  assert.equal(v('[Number.prototype.toLocaleString, BigInt.prototype.toLocaleString, Intl.NumberFormat, Intl.DateTimeFormat, Date.prototype.toLocaleString, Date.prototype.toLocaleDateString, Date.prototype.toLocaleTimeString].every((x, i) => x === f[i])'), true);
  assert.equal(v("(1234567.8).toLocaleString('is-IS')"), '1.234.567,8');
});

test('tölur: nákvæmlega sama og vafri með íslensku', () => {
  const v = vafri();
  const tolur = [0, -0, 7.5, 0.125, 999, 1000, 23837, 108423258.5, 1234567.891, -1234.5, -0.004, 1e15, 0.1 + 0.2, 2.5, 1.005, NaN, Infinity];
  const kostir = [undefined, {}, { minimumFractionDigits: 2, maximumFractionDigits: 2 }, { maximumFractionDigits: 0 }, { minimumFractionDigits: 1, maximumFractionDigits: 2 },
    { maximumFractionDigits: 4 }, { useGrouping: false }, { minimumIntegerDigits: 2 }, { maximumSignificantDigits: 3 }, { signDisplay: 'exceptZero' },
    { style: 'percent' }, { style: 'percent', maximumFractionDigits: 1 }, { style: 'percent', minimumFractionDigits: 2 },
    { style: 'currency', currency: 'ISK' }, { style: 'currency', currency: 'ISK', currencyDisplay: 'code' }, { style: 'currency', currency: 'EUR' },
    { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 }, { style: 'unit', unit: 'kilogram' }];
  for (const n of tolur) for (const o of kostir) {
    const aettlad = bil(n.toLocaleString('is-IS', o)), k = `(${Object.is(n, -0) ? '-0' : n}, ${JSON.stringify(o)})`;
    assert.equal(bil(v(`(${Object.is(n, -0) ? '-0' : n}).toLocaleString('is-IS', ${JSON.stringify(o)})`)), aettlad, 'toLocaleString ' + k);
    assert.equal(bil(v(`new Intl.NumberFormat('is-IS', ${JSON.stringify(o)}).format(${Object.is(n, -0) ? '-0' : n})`)), aettlad, 'NumberFormat ' + k);
  }
  assert.equal(v("(23837).toLocaleString('is-IS')"), '23.837');
  assert.equal(v("(1234567.8).toLocaleString('is')"), '1.234.567,8');
  assert.equal(v("(1234).toLocaleString(['is-IS','en-US'])"), '1.234');
  assert.equal(v("(12345678901234567890n).toLocaleString('is-IS')"), '12.345.678.901.234.567.890');
  assert.equal(v("[1234.5, 10000].toLocaleString('is-IS')"), '1.234,5,10.000');
});

test('Intl.NumberFormat heldur eiginleikum sínum', () => {
  const v = vafri();
  assert.equal(v("new Intl.NumberFormat('is-IS') instanceof Intl.NumberFormat"), true);
  assert.equal(v("Intl.NumberFormat('is-IS').format(1234)"), '1.234');
  assert.equal(v("const {format} = new Intl.NumberFormat('is-IS',{style:'percent'}); [0.5,1].map(format).join('|')"), '50%|100%');
  assert.equal(v("new Intl.NumberFormat('is-IS').resolvedOptions().locale"), 'is-IS');
  assert.equal(v("new Intl.NumberFormat('is-IS').formatToParts(1234.5).map(p=>p.type).join()"), 'integer,group,integer,decimal,fraction');
  assert.throws(() => v("(1).toLocaleString('is-IS',{style:'currency'})"), /currency/i);
});

test('önnur mál, köll án máls og óþekktir valkostir fara óbreytt í gegn', () => {
  const v = vafri(), an = vafri({ snid: false });
  for (const k of ["(1234.5).toLocaleString('en-US')", "(1234.5).toLocaleString('de-DE')", '(1234.5).toLocaleString()', "(1234.5).toLocaleString(['en-GB','is-IS'])",
    "(1234567).toLocaleString('is-IS',{notation:'compact'})", "new Date(0).toLocaleDateString('en-GB',{timeZone:'UTC'})", "new Date(0).toLocaleDateString('de-DE',{month:'long',timeZone:'UTC'})",
    "new Date(NaN).toLocaleDateString('is-IS')", "new Date(0).toLocaleDateString('is-IS',{era:'long',timeZone:'UTC'})"]) assert.equal(v(k), an(k), k);
  assert.throws(() => v("new Date(0).toLocaleDateString('is-IS',{timeStyle:'short'})"), /timeStyle/);
});

const KOSTIR_D = [undefined, { day: '2-digit', month: '2-digit' }, { day: '2-digit', month: '2-digit', year: 'numeric' }, { day: 'numeric', month: 'numeric', year: 'numeric' },
  { month: 'short', day: 'numeric' }, { day: 'numeric', month: 'long' }, { day: 'numeric', month: 'long', year: 'numeric' }, { day: 'numeric', month: 'short', year: 'numeric' },
  { weekday: 'long', day: 'numeric', month: 'long' }, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, { weekday: 'short', day: 'numeric', month: 'short' },
  { weekday: 'long' }, { weekday: 'short' }, { weekday: 'narrow' }, { weekday: 'short', day: 'numeric' }, { month: 'long' }, { month: 'short' }, { month: 'narrow' }, { month: 'long', year: 'numeric' }, { month: 'short', year: '2-digit' },
  { hour: '2-digit', minute: '2-digit' }, { hour: '2-digit', minute: '2-digit', second: '2-digit' }, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' },
  { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
  { hour: 'numeric' }, { hour: 'numeric', minute: '2-digit', hour12: true }, { year: 'numeric' }];
const STILAR = [{ dateStyle: 'full' }, { dateStyle: 'long' }, { dateStyle: 'medium' }, { dateStyle: 'short' }, { dateStyle: 'medium', timeStyle: 'short' }, { dateStyle: 'medium', timeStyle: 'medium' },
  { dateStyle: 'long', timeStyle: 'short' }, { dateStyle: 'short', timeStyle: 'short' }];

test('dagsetningar: sama og vafri með íslensku, alla mánuði og daga, tímabelti heldur', () => {
  const v = vafri();
  const dagar = [...Array(12)].map((_, i) => Date.UTC(2026, i, 3 + i, 7 + i, 5, 9)).concat([Date.UTC(2026, 11, 24, 23, 30), Date.UTC(2027, 0, 2, 0, 0, 0)]);
  const bera = (nafn, t, o) => assert.equal(bil(v(`new Date(${t}).${nafn}('is-IS', ${JSON.stringify(o)})`)), bil(new Date(t)[nafn]('is-IS', o)), nafn + ' ' + JSON.stringify(o) + ' ' + new Date(t).toISOString());
  for (const t of dagar) for (const tz of ['UTC', 'Atlantic/Reykjavik', 'America/New_York', 'Asia/Tokyo']) {
    for (const o of KOSTIR_D) for (const nafn of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) bera(nafn, t, { ...o, timeZone: tz });
    for (const o of STILAR) {
      bera('toLocaleString', t, { ...o, timeZone: tz });
      assert.equal(bil(v(`new Intl.DateTimeFormat('is-IS', ${JSON.stringify({ ...o, timeZone: tz })}).format(${t})`)), bil(new Intl.DateTimeFormat('is-IS', { ...o, timeZone: tz }).format(t)));
    }
  }
  assert.equal(v("new Date(Date.UTC(2026,11,24)).toLocaleDateString('is-IS',{timeZone:'UTC'})"), '24.12.2026');
  assert.equal(v("new Date(2026,11,24,16,5,9).toLocaleString('is-IS')"), '24.12.2026, 16:05:09');
});

test('dags-snid.js ræður áfram DD/MM/YYYY, í hvorri röðinni sem er', () => {
  const v = vafri({ dags: true });
  assert.equal(v("new Date(2026,11,24,16,5).toLocaleDateString('is-IS')"), '24/12/2026');
  assert.equal(v("new Date(2026,11,24,16,5).toLocaleString('is-IS')"), '24/12/2026, 16:05');
  assert.equal(v("new Date(2026,11,24,16,5).toLocaleString('is-IS',{dateStyle:'medium',timeStyle:'short'})"), '24. des. 2026, 16:05');
  assert.equal(v("(23837).toLocaleString('is-IS')"), '23.837');
  const u = vafri({ snid: false, dags: true }); u(KODI);
  assert.equal(u("new Date(2026,11,24).toLocaleDateString('is-IS')"), '24/12/2026');
  assert.equal(u("(23837).toLocaleString('is-IS')"), '23.837');
});
