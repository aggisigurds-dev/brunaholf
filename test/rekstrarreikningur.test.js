// Próf: rekstrar- og efnahagsreikningur (netlify/functions/_rekstrarreikningur.js + rekstrarreikningur.js), verk a6b632f1, 17.12.2026.
// ALLAR TÖLUR HÉR ERU TILBÚNAR (engin raunnöfn, engar raunupphæðir). Reglurnar eru prófaðar á tilbúnum röðum; fallið sjálft á gervi-PostgREST.
// Ekkert fer í lifandi grunn og ekkert er skrifað.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.SUPABASE_URL = 'https://gervi.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'gervilykill';
// _vord.js geymir fetch eins og hann er þegar hann er hlaðinn — því er stöðugur milliliður settur FYRST og gervið er sett undir hann.
let gerviFetch = async () => { throw new Error('ekkert gervi-fetch virkt: prófið má ekki fara í net'); };
globalThis.fetch = (...a) => gerviFetch(...a);
const R = require('../netlify/functions/_rekstur.js');
const M = require('../netlify/functions/_rekstrarreikningur.js');

const per = M.timabilAr(2026, '2026-07-15');          // JAN..JÚL, júlí hálfur
const sala = (id, d, upph, extra) => Object.assign({ id, num: 'R-' + id, status: 'final', is_credit: false, credit_of: null, greitt_med: 'kort', upphaed_an_vsk: upph,
  samtals: Math.round(upph * 1.24), created_at: d + 'T10:00:00Z', paid_at: null, krafa_sent_at: null, linur: [] }, extra || {});
const kredit = (id, d, upph, af, extra) => sala(id, d, -Math.abs(upph), Object.assign({ is_credit: true, credit_of: af }, extra || {}));

// ---------------------------------------------------------------- tímabil
test('tímabil: líðandi ár til dags (júlí hálfur) og heilt ár', () => {
  assert.equal(per.length, 7);
  assert.deepEqual(per.map((p) => p.n), ['JAN', 'FEB', 'MAR', 'APR', 'MAÍ', 'JÚN', 'JÚL']);
  assert.equal(per[6].til, '2026-07-15');
  assert.equal(per[6].heill, false);
  assert.equal(per[5].til, '2026-06-30');
  assert.equal(per[5].heill, true);
  const heilt = M.timabilAr(2025, '2025-12-31');
  assert.equal(heilt.length, 12);
  assert.equal(heilt[1].til, '2025-02-28');
  assert.equal(M.timabilAr(2028, '2028-12-31')[1].til, '2028-02-29', 'hlaupár');
  assert.equal(M.timabilAr(2026, '2026-01-03').length, 1);
});

// ---------------------------------------------------------------- tekjur Slökkvitækis (appið)
const solur = [
  sala(1, '2026-05-10', 1000),
  sala(2, '2026-05-20', 500),
  sala(3, '2026-06-02', 2000),
  kredit(4, '2026-06-15', 300, 1),                                     // nóta í júní á sölu úr maí → telst í MAÍ (dagur frumsölunnar)
  sala(5, '2026-06-05', 700, { status: 'void' }),                       // ógild: telst aldrei
  kredit(6, '2026-06-06', 700, 5),                                      // nóta á ógilda sölu: úti
  sala(7, '2026-06-07', 900, { status: 'drog' }),                       // drög: telja ekki (og eru ekki sótt)
  sala(8, '2026-07-03', 800),
];
const g1 = { solur: solur.filter((s) => s.status !== 'drog'), voidIds: [5], frumsolur: [], vorur: [] };

test('tekjur appsins: kreditnóta á mánuði frumsölunnar, ógild sala og nóta á hana úti, drög ekki talin', () => {
  const t = M.tekjurSlokkvitaekiApp(per, g1);
  assert.deepEqual(t.map((c) => c.kr), [null, null, null, null, 1200, 2000, 800]);
  assert.ok(t.slice(0, 4).every((c) => c.na === true), 'fyrir 04.05.2026 „á ekki við“, ekki 0');
});

test('tekjur appsins = Σ gildra sala (sama val og R.slokkvitaeki) — ein skilgreining', () => {
  const eftirManudi = {};
  for (const { s, dags } of M.gildarSolur(g1)) eftirManudi[dags.slice(0, 7)] = (eftirManudi[dags.slice(0, 7)] || 0) + s.upphaed_an_vsk;
  const r = R.slokkvitaeki(per, { ...g1, verkbeidnir: [], verklidur: [], uttektir: [], paydaySl: [] });
  per.forEach((p, i) => assert.equal(r.tekjur[i], eftirManudi[p.k] || 0, p.k));
});

test('tekjur appsins: nóta á frumsölu sem er utan lesturs fylgir frumsölunni (frumsolur)', () => {
  const t = M.tekjurSlokkvitaekiApp(per, { solur: [sala(1, '2026-06-01', 1000), kredit(2, '2026-07-02', 200, 90)], voidIds: [], frumsolur: [{ id: 90, created_at: '2026-05-25T09:00:00Z' }], vorur: [] });
  assert.equal(t[4].kr, -200, 'nótan á maí');
  assert.equal(t[5].kr, 1000);
  assert.equal(t[6].kr, 0);
});

test('tekjur appsins: tómur eða brostinn lestur er ÓMÆLT, aldrei 0', () => {
  const tomt = M.tekjurSlokkvitaekiApp(per, { solur: [], vorur: [] });
  assert.equal(tomt[4].kr, null);
  assert.ok(!tomt[4].na && /skilaði engu/.test(tomt[4].skyr));
  const brast = M.tekjurSlokkvitaekiApp(per, { solur: null, villur: { solur: 'timeout' } });
  assert.equal(brast[5].kr, null);
  assert.match(brast[5].skyr, /timeout/);
  assert.equal(brast[0].na, true, 'mánuður fyrir appið er enn „á ekki við“');
});

// ---------------------------------------------------------------- Stólpi
test('Stólpi: upphæð m. vsk ÷ 1,24, reiknuð frá 2025 en merkt áætluð fyrir eldri ár; kreditröð neikvæð; mánuðir utan gagna „á ekki við“', () => {
  const rows = [{ dags: '2026-02-10', upphaed: 1240 }, { dags: '2026-02-11', upphaed: 620 }, { dags: '2026-02-12', upphaed: -124 }, { dags: '2026-05-06', upphaed: 2480 }];
  const t = M.tekjurStolpi(per, rows);
  assert.equal(t[1].kr, Math.round((1240 + 620 - 124) / 1.24));
  assert.equal(t[1].a, undefined, '2026 er borið saman við reikningana sjálfa');
  const g24 = M.tekjurStolpi(M.timabilAr(2024, '2026-12-25'), [{ dags: '2024-03-10', upphaed: 1240 }, { dags: '2024-12-02', upphaed: 1240 }]);
  assert.equal(g24[2].kr, 1000);
  assert.equal(g24[2].a, true, '2024 er að mestu ólesið → áfram áætlað');
  assert.equal(t[4].kr, 2000);
  assert.equal(t[5].na, true);
  assert.equal(t[6].na, true);
  assert.equal(M.tekjurStolpi(per, null)[0].kr, null, 'lestur brást → ómælt');
});

test('tekjur samtals = app + Stólpi; ár með hluta merkt, aldrei núll þar sem ekkert er mælt', () => {
  const r = M.reksturFelags('slokkvitaeki', per, { ...g1, stolpi: [{ dags: '2026-05-05', upphaed: 1240 }, { dags: '2026-03-02', upphaed: 2480 }], kostnadur: [] });
  const tek = r.linur.find((l) => l.id === 'tekjur');
  // Stólpa-raðir eru frá 02.03. til 05.05. í þessu prófi: janúar og febrúar eru utan gagna („á ekki við“), apríl innan bils án raða (mæld 0)
  assert.deepEqual(tek.manudir.map((c) => c.kr), [null, null, 2000, 0, 1000 + 1200, 2000, 800]);
  assert.equal(tek.manudir[0].na, true);
  assert.equal(tek.manudir[2].a, undefined, 'mars er eingöngu Stólpi: reiknað, ekki áætlað');
  assert.equal(tek.manudir[4].a, undefined, 'maí er með Stólpa-hluta: reiknað, ekki áætlað');
  assert.equal(tek.manudir[5].a, undefined, 'júní er eingöngu app → ekki áætlað');
  assert.equal(tek.ar.kr, 2000 + 2200 + 2000 + 800);
  assert.equal(tek.ar.a, undefined);
});

// ---------------------------------------------------------------- tekjur Brunahólfs
const inv = (tilv, st, utg, hof, extra) => Object.assign({ tilvisun: tilv, status: st, source: 'payday', utgafudagur: utg, gjalddagi: null, hofudstoll: hof }, extra || {});
test('Brunahólf: PAID og SENT telja eftir útgáfudegi; CANCELLED, CREDIT og drög ekki; spegill úr öðru kerfi ekki', () => {
  const rows = [
    inv('1', 'PAID', '2026-03-05', 1000), inv('2', 'SENT', '2026-03-28', 500), inv('3', 'PAID', '2026-04-01', 700),
    inv('4', 'CANCELLED', '2026-03-10', 900), inv('5', 'CREDIT', '2026-03-10', -900),            // ógilt og kredit jafnast út
    inv('6', 'PAID', '2026-03-11', 900),                                                          // endurútgáfan telst
    inv('7', 'DRAFT', '2026-03-12', 4000),
    inv('8', 'Ógreidd', '2026-03-12', 3000, { source: 'landsbankinn_krafnir' }),
    inv('9', 'PAID', null, 250, { gjalddagi: '2026-04-20' }),                                   // útgáfudag vantar → gjalddagi
  ];
  const t = M.tekjurBrunaholf(per, rows);
  assert.equal(t.tekjur[2].kr, 1000 + 500 + 900);
  assert.equal(t.tekjur[3].kr, 700 + 250);
  assert.equal(t.tekjur[0].kr, 0, 'janúar: lesturinn er heill og engin röð → mæld 0 í mánuði með gögnum');
  assert.equal(t.an_utgafudags, 1);
  assert.equal(t.kreditmunur, 0, 'CANCELLED + CREDIT = 0');
  assert.equal(t.drog, 1);
  assert.equal(M.tekjurBrunaholf(per, [inv('5', 'CREDIT', '2026-03-10', -900)]).kreditmunur, -900, 'kredit án ógilds reiknings sést');
});
test('Brunahólf: tómur eða brostinn lestur er ómælt', () => {
  assert.equal(M.tekjurBrunaholf(per, []).tekjur[0].kr, null);
  assert.equal(M.tekjurBrunaholf(per, null, 'RLS').tekjur[0].kr, null);
  assert.match(M.tekjurBrunaholf(per, null, 'RLS').tekjur[0].skyr, /RLS/);
});

// ---------------------------------------------------------------- vörunotkun
const vorur = [
  { id: 1, nafn: 'Slökkvitæki 6 kg', flokkur: 'Slökkvitæki', virkt: true, kostnadarverd: 5000, kostnadarverd_heimild: 'Birgir X reikningur 1', kostnadarverd_aaetlun: null, birgdir: 3 },
  { id: 2, nafn: 'Skilti', flokkur: 'Skilti, ljós og miðar', virkt: true, kostnadarverd: 200, kostnadarverd_heimild: null, kostnadarverd_aaetlun: 'Áætlað 13.12.2026: meðalverð flokks', birgdir: 100 },
  { id: 3, nafn: 'Festing', flokkur: 'Slökkvitækjafestingar', virkt: true, kostnadarverd: 100, kostnadarverd_heimild: null, kostnadarverd_aaetlun: null, birgdir: 10 },
  { id: 4, nafn: 'Hlutur án verðs', flokkur: 'Varahlutir', virkt: true, kostnadarverd: null, birgdir: 7 },
  { id: 5, nafn: 'Yfirferð', flokkur: 'Þjónusta', virkt: true, kostnadarverd: null, birgdir: 21987 },
];
const linaVor = (pid, q, v) => ({ product_id: pid, qty: q, unit_price_ex_vat: v, desc: 'x' });
const solurLinur = [
  sala(1, '2026-05-10', 1000, { linur: [linaVor(1, 2, 9000), linaVor(2, 10, 500), linaVor(5, 1, 3000), { desc: 'Frjáls lína', qty: 1, unit_price_ex_vat: 1000 }] }),
  sala(2, '2026-05-20', 500),
  sala(3, '2026-06-02', 2000, { linur: [linaVor(3, 4, 300), linaVor(4, 2, 800)] }),
  kredit(4, '2026-06-15', 300, 1, { linur: [linaVor(1, -1, 9000)] }),
  sala(8, '2026-07-03', 800),
];
test('vörunotkun: magn × kostnaðarverð, kreditnóta dregur frá í mánuði frumsölunnar, merki fyrir áætlað og ótengt', () => {
  const v = M.vorunotkun(per, { solur: solurLinur, voidIds: [], frumsolur: [], vorur });
  assert.equal(v.frumur[4].kr, 2 * 5000 + 10 * 200 - 5000, 'maí: 12.000 − nótan 5.000');
  assert.equal(v.frumur[4].a, true, '200 kr. er áætlað verð');
  assert.equal(v.frumur[4].laegri, true, 'ein lína nær ekki í vöruskrá');
  assert.match(v.frumur[4].skyr, /1 sölulínur ná ekki í vöruskrá/);
  assert.equal(v.frumur[5].kr, 400, 'júní: aðeins festingin (heimild óskráð) — varan án verðs ekki talin');
  assert.equal(v.frumur[5].a, true, 'heimild óskráð telst áætlað');
  assert.equal(v.frumur[5].laegri, true, 'vara á línu án kostnaðarverðs');
  assert.equal(v.frumur[6].kr, 0, 'júlí: salan hefur engar línur — mæld 0, engin merki');
  assert.equal(v.frumur[6].a, undefined);
  assert.equal(v.frumur[0].kr, null, 'janúar: engar sölulínur (Stólpi) → ómælt');
  assert.match(v.frumur[0].skyr, /Stólpa/);
  assert.equal(v.sundurlidun[4].skrad, 10000 - 5000);
  assert.equal(v.sundurlidun[4].aaetlad, 2000);
});
test('vörunotkun: Þjónusta telst ekki vara; enginn lestur → ómælt', () => {
  const v = M.vorunotkun(per, { solur: [sala(1, '2026-05-10', 100, { linur: [linaVor(5, 3, 1000)] })], voidIds: [], vorur });
  assert.equal(v.frumur[4].kr, 0);
  assert.equal(v.frumur[4].laegri, undefined);
  assert.equal(v.sundurlidun[4].thjonusta_kr, 3000);
  assert.equal(M.vorunotkun(per, { solur: null, vorur }).frumur[5].kr, null);
  assert.equal(M.vorunotkun(per, { solur: [sala(1, '2026-05-10', 1)], vorur: [] }).frumur[5].kr, null);
});
test('kostnaðarverð vöru: flokkun', () => {
  assert.equal(M.kostnadarflokkur({ kostnadarverd: 0 }), 'vantar');
  assert.equal(M.kostnadarflokkur({ kostnadarverd: null }), 'vantar');
  assert.equal(M.kostnadarflokkur({ kostnadarverd: 10, kostnadarverd_aaetlun: 'Áætlað', kostnadarverd_heimild: 'x' }), 'aaetlad', 'ágiskun merkt sigrar heimild');
  assert.equal(M.kostnadarflokkur({ kostnadarverd: 10, kostnadarverd_heimild: 'x' }), 'skrad');
  assert.equal(M.kostnadarflokkur({ kostnadarverd: 10 }), 'oskrad');
});

// ---------------------------------------------------------------- kostnaður
const k = (id, felag, dags, flokkur, an, extra) => Object.assign({ id, felag, dags, flokkur, tegund: 'reikningur', upphaed: an == null ? 124 : Math.round(an * 1.24), upphaed_an_vsk: an, gjaldmidill: 'ISK', stada: 'nytt' }, extra || {});
const kostnadarRadir = [
  k(1, 'slokkvitaeki', '2026-05-03', 'rekstur', 1000),
  k(2, 'slokkvitaeki', '2026-05-09', 'rekstur', 500),
  k(3, 'slokkvitaeki', '2026-05-12', 'lager', 4000),                               // birgðir: utan kostnaðar hjá Slökkvitæki
  k(4, 'slokkvitaeki', '2026-05-15', 'verk', 300, { tegund: 'kreditreikningur', upphaed_an_vsk: -300, upphaed: -372 }),
  k(5, 'slokkvitaeki', '2026-05-16', 'rekstur', 999, { stada: 'hunsad' }),
  k(6, 'slokkvitaeki', '2026-05-17', 'ekki_kostnadur', 888),
  k(7, 'slokkvitaeki', '2026-05-18', 'rekstur', 777, { gjaldmidill: 'USD' }),
  k(8, 'slokkvitaeki', '2026-05-19', 'rekstur', null),                              // enginn upphæð án vsk
  k(9, null, '2026-05-20', 'rekstur', 123),                                         // félag óþekkt
  k(10, 'brunaholf', '2026-05-21', 'lager', 250),
  k(11, 'brunaholf', '2026-06-01', 'efni', 400),
  k(12, 'slokkvitaeki', '2026-06-02', 'frumlegt_nytt', 60),                         // óþekktur flokkur → Óflokkað
  k(13, 'slokkvitaeki', null, 'rekstur', 5),                                        // dagsetning vantar
];
test('kostnaður: flokkar, lager utan kostnaðar hjá Slökkvitæki en inni hjá Brunahólfi, undanskilið talið og sýnt', () => {
  const s = M.kostnadur(per, kostnadarRadir, 'slokkvitaeki');
  const fl = (id) => s.flokkar.find((f) => f.id === id);
  assert.equal(fl('rekstur').manudir[4].kr, 1500);
  assert.equal(fl('verk').manudir[4].kr, -300, 'kreditreikningur dregur frá');
  assert.equal(fl('_ofl').manudir[5].kr, 60);
  assert.equal(s.flokkar.find((f) => f.id === 'lager'), undefined, 'lager er ekki kostnaðarlína hjá Slökkvitæki');
  assert.equal(s.lager_minni[4].kr, 4000);
  assert.equal(s.samtals[4].kr, 1500 - 300);
  assert.equal(s.samtals[4].laegri, true);
  assert.match(s.samtals[4].skyr, /1 skjöl án upphæðar án vsk/);
  assert.match(s.samtals[4].skyr, /1 skjöl í erlendum gjaldmiðli/);
  assert.deepEqual([s.diag.ekki_kostnadur_n, s.diag.an_felags_n, s.diag.an_dags_n, s.diag.erlend_n, s.diag.an_vsk_n], [1, 1, 1, 1, 1]);
  const b = M.kostnadur(per, kostnadarRadir, 'brunaholf');
  assert.equal(b.flokkar.find((f) => f.id === 'lager').manudir[4].kr, 250);
  assert.equal(b.samtals[4].kr, 250);
  assert.equal(b.samtals[5].kr, 400);
  assert.equal(b.lager_minni, null);
});
test('kostnaður: lestur brást → ómælt, ekki 0', () => {
  const s = M.kostnadur(per, null, 'brunaholf', 'timeout');
  assert.equal(s.samtals[4].kr, null);
  assert.match(s.samtals[4].skyr, /timeout/);
});

// ---------------------------------------------------------------- hólfareikningur
test('ár: summa mældra mánaða, hluti merktur þegar mánuð vantar, „á ekki við“ telst ekki sem vantar', () => {
  const a = M.arHola([{ kr: null, na: true }, { kr: 100 }, { kr: 50, a: true }, { kr: null, skyr: 'x' }]);
  assert.equal(a.kr, 150);
  assert.equal(a.a, true);
  assert.deepEqual(a.hluti, { maelt: 2, alls: 3 });
  const heil = M.arHola([{ kr: null, na: true }, { kr: 10 }, { kr: 20 }]);
  assert.equal(heil.hluti, undefined);
  assert.equal(M.arHola([{ kr: null, skyr: 'a' }, { kr: null, skyr: 'b' }]).kr, null, 'ekkert mælt → ómælt, ekki 0');
  assert.equal(M.arHola([{ kr: null, na: true }]).na, true);
});

test('rekstrarreikningur Slökkvitækis: framlegð, afkoma og HAGNAÐUR ómældur (laun og afskriftir vantar)', () => {
  const g = { ...g1, solur: solurLinur, vorur, voidIds: [], stolpi: [], kostnadur: kostnadarRadir, villur: {} };
  const r = M.reksturFelags('slokkvitaeki', per, g);
  const l = (id) => r.linur.find((x) => x.id === id);
  assert.equal(l('tekjur').manudir[4].kr, 1200);
  assert.equal(l('vorunotkun').manudir[4].kr, 7000);
  assert.equal(l('framlegd').manudir[4].kr, 1200 - 7000);
  assert.equal(l('framlegd').manudir[4].ef, true, 'vörunotkun er lægri mörk → framlegð efri mörk');
  assert.equal(l('afkoma_maeld').manudir[4].kr, 1200 - 7000 - 1200);
  assert.equal(l('afkoma_maeld').manudir[4].ef, true);
  assert.equal(l('afkoma_maeld').manudir[0].kr, null, 'janúar: vörunotkun ómæld → afkoma ómæld, ekki 0');
  for (const id of ['laun', 'afskriftir', 'hagnadur']) {
    assert.ok(l(id).manudir.every((c) => c.kr === null && c.skyr), id + ' ómælt alla mánuði');
    assert.equal(l(id).ar.kr, null);
  }
  assert.ok(l('afkoma_maeld').ar.hluti, 'árið er aðeins hluti: janúar–apríl ómældir');
  assert.ok(l('tekjur').heimild && l('vorunotkun').heimild && l('annar_kostnadur').heimild, 'hver lína ber heimild');
});

test('rekstrarreikningur Brunahólfs: vörunotkun „á ekki við“, afkoma = tekjur − kostnaður, hagnaður ómældur', () => {
  const rows = [inv('1', 'PAID', '2026-06-04', 5000), inv('2', 'CANCELLED', '2026-06-05', 800), inv('3', 'CREDIT', '2026-06-05', -800)];
  const r = M.reksturFelags('brunaholf', per, { paydayBh: rows, kostnadur: kostnadarRadir, villur: {} });
  const l = (id) => r.linur.find((x) => x.id === id);
  assert.equal(l('tekjur').manudir[5].kr, 5000);
  assert.ok(l('vorunotkun').manudir.every((c) => c.na === true));
  assert.equal(l('afkoma_maeld').manudir[5].kr, 5000 - 400);
  assert.equal(l('hagnadur').ar.kr, null);
  assert.equal(r.diag.kreditmunur, 0);
});

// ---------------------------------------------------------------- kröfur Slökkvitækis (Payday-spegill)
const pd = (nr, ref, st, d, ex, extra) => Object.assign({ number: String(nr), reference: ref, status: st, created_date: d, amount_ex: ex, amount_total: Math.round(ex * 1.24) }, extra || {});
test('kröfur: SENT telst, kreditfærð/ógild sala ekki, endurútgáfa einu sinni, kreditfærð án endurútgáfu sýnd', () => {
  const payday = [
    pd(10, 'R-1', 'SENT', '2026-10-01', 1000),
    pd(11, 'R-2', 'SENT', '2026-10-02', 2000),                       // salan kreditfærð í appinu → telst ekki
    pd(12, 'R-3', 'SENT', '2026-10-03', 3000),                       // salan ógild → telst ekki
    pd(20, 'R-4', 'CANCELLED', '2026-10-04', 400), pd(21, 'R-4', 'CREDIT', '2026-10-04', -400), pd(22, 'R-4', 'SENT', '2026-10-05', 450),   // endurútgáfa
    pd(23, 'R-5', 'CANCELLED', '2026-10-06', 600), pd(24, 'R-5', 'CREDIT', '2026-10-06', -600), pd(25, 'R-5', 'PAID', '2026-10-07', 600),   // endurútgáfa, greidd
    pd(26, 'R-6', 'CANCELLED', '2026-10-08', 700), pd(27, 'R-6', 'CREDIT', '2026-10-08', -700),                                           // engin endurútgáfa
    pd(28, 'R-7', 'PAID', '2026-10-09', 800),
  ];
  const s = [
    { id: 1, num: 'R-1', status: 'final' }, { id: 2, num: 'R-2', status: 'final' }, { id: 3, num: 'R-3', status: 'void' }, { id: 4, num: 'R-4', status: 'final' },
    { id: 90, num: 'R-90', status: 'final', is_credit: true, credit_of: 2 },
  ];
  const o = M.krofurSlokkvitaeki(payday, s);
  assert.equal(o.opnar_n, 2, 'R-1 og endurútgáfan R-4');
  assert.equal(o.opnar_an_vsk, 1000 + 450);
  assert.equal(o.opnar_m_vsk, Math.round(1000 * 1.24) + Math.round(450 * 1.24));
  assert.equal(o.utilokad_ogild_n, 2);
  assert.equal(o.endurutgafur_n, 2);
  assert.equal(o.kreditfaerdar_an_endurutgafu_n, 1);
  assert.equal(o.kreditfaerdar_an_endurutgafu_an_vsk, 700);
  assert.equal(M.krofurSlokkvitaeki(null, s), null);
});
test('ósendar kröfur: raðir sýnarinnar taldar og lagðar saman; náist hún ekki er talan ómæld, ekki núll', () => {
  assert.deepEqual(M.osendarSlokkvitaeki([{ num: 'R-1', samtals: '124' }, { num: 'R-2', samtals: 1000 }]), { n: 2, m_vsk: 1124 });
  assert.deepEqual(M.osendarSlokkvitaeki([]), { n: 0, m_vsk: 0 });
  assert.equal(M.osendarSlokkvitaeki(null), null);
});

// ---------------------------------------------------------------- birgðir og bankar
test('birgðir Slökkvitækis: Þjónusta er ekki lager, áætlað verð merkt, lager án verðs talinn en ekki sem núll', () => {
  const b = M.birgdirSlokkvitaeki(vorur);
  assert.equal(b.kr, 3 * 5000 + 100 * 200 + 10 * 100);
  assert.equal(b.a, true);
  assert.equal(b.laegri, true);
  assert.deepEqual([b.sundurlidun.skrad, b.sundurlidun.aaetlad, b.sundurlidun.oskrad, b.sundurlidun.an_verds_n, b.sundurlidun.an_verds_stk], [15000, 20000, 1000, 1, 7]);
  assert.match(b.skyr, /1 vörur \(7 stk\.\) á lager án kostnaðarverðs/);
  const nei = M.birgdirSlokkvitaeki([{ id: 1, flokkur: 'Slökkvitæki', birgdir: -4, kostnadarverd: 100 }, { id: 2, flokkur: 'Slökkvitæki', birgdir: 2, kostnadarverd: 100, kostnadarverd_heimild: 'x' }]);
  assert.equal(nei.kr, 200);
  assert.match(nei.skyr, /neikvæða birgðastöðu/);
  assert.equal(M.birgdirSlokkvitaeki([]).kr, null);
  assert.equal(M.birgdirSlokkvitaeki(null).kr, null);
});
test('birgðir Brunahólfs: ótalin skrá = ómælt (0 í skrá þýðir ekki „ekkert á lager“)', () => {
  const o = M.birgdirBrunaholf([{ id: 1, birgdir: 0, kostnadarverd: null, talid_at: null }, { id: 2, birgdir: 0, talid_at: null }]);
  assert.equal(o.kr, null);
  assert.match(o.skyr, /enga talningu/);
  const t = M.birgdirBrunaholf([{ id: 1, birgdir: 4, kostnadarverd: 10, talid_at: '2026-12-01T00:00:00Z' }, { id: 2, birgdir: 3, kostnadarverd: null, talid_at: '2026-12-01T00:00:00Z' }]);
  assert.equal(t.kr, 40);
  assert.equal(t.laegri, true);
});
test('bankastaða: síðasta færsla hvers reiknings, kort ómæld, reikningsnúmer hulin, keðjupróf, neikvæð staða = yfirdráttur', () => {
  const rows = [
    { id: 1, felag: 'slokkvitaeki', reikningur: '0001-26-123456', bokunardagur: '2026-12-01', upphaed: 100, stada: 1100 },
    { id: 2, felag: 'slokkvitaeki', reikningur: '0001-26-123456', bokunardagur: '2026-12-02', upphaed: -50, stada: 1050 },
    { id: 3, felag: 'slokkvitaeki', reikningur: '0001-26-123456', bokunardagur: '2026-12-02', upphaed: -50, stada: 1000 },     // sama dag: id ræður
    { id: 4, felag: 'slokkvitaeki', reikningur: '0002-14-654321', bokunardagur: '2026-11-01', upphaed: -500, stada: -500 },
    { id: 5, felag: 'slokkvitaeki', reikningur: 'Kort ··9999', bokunardagur: '2026-12-03', upphaed: -10, stada: null },
    { id: 6, felag: 'brunaholf', reikningur: '0009-00-111111', bokunardagur: '2026-12-02', upphaed: 5, stada: 777 },
  ];
  const b = M.bankastada(rows, 'slokkvitaeki');
  const r = (x) => b.find((y) => y.reikningur === x);
  assert.equal(r('··3456').stada, 1000);
  assert.equal(r('··3456').sidasta_dags, '2026-12-02');
  assert.equal(r('··3456').kedjubrot_sidustu_25, 0);
  assert.equal(r('··4321').stada, -500);
  assert.equal(r('Kort ··9999').kort, true);
  assert.equal(r('Kort ··9999').stada, null);
  assert.ok(!JSON.stringify(b).includes('123456'), 'reikningsnúmer eru hulin nema síðustu fjórir stafir');
  const brot = M.bankastada([{ id: 1, felag: 'brunaholf', reikningur: '0009-00-111111', bokunardagur: '2026-12-01', upphaed: 5, stada: 100 }, { id: 2, felag: 'brunaholf', reikningur: '0009-00-111111', bokunardagur: '2026-12-02', upphaed: 5, stada: 999 }], 'brunaholf');
  assert.equal(brot[0].kedjubrot_sidustu_25, 1, 'stöðukeðjan hangir ekki saman → sýnt');
});
test('skuldir: viðskiptaskuld ómæld með þekju pörunar í ástæðunni', () => {
  const rows = [
    { id: 1, felag: 'slokkvitaeki', tegund: 'reikningur', dags: '2026-12-01', stada: 'nytt', bank_tx_id: null },
    { id: 2, felag: 'brunaholf', tegund: 'reikningur', dags: '2026-11-20', stada: 'nytt', bank_tx_id: 55 },
    { id: 3, felag: 'brunaholf', tegund: 'reikningur', dags: '2026-11-21', stada: 'nytt', bank_tx_id: null },
    { id: 4, felag: 'brunaholf', tegund: 'reikningur', dags: '2026-01-01', stada: 'nytt', bank_tx_id: null },      // utan 120 daga
    { id: 5, felag: 'brunaholf', tegund: 'kvittun', dags: '2026-12-01', stada: 'nytt', bank_tx_id: null },
  ];
  assert.match(M.skuldaskyring(rows, [3], '2026-12-17'), /aðeins 2 af 3 reikningum/);
  assert.match(M.skuldaskyring([], [], '2026-12-17'), /engir innkaupareikningar/);
});

// ---------------------------------------------------------------- heildarsvar
test('heildarsvar: laun, afskriftir, hagnaður, skuldir og eigið fé eru ómæld með ástæðu; engin ómæld lína er 0', () => {
  const g = { ...g1, solur: solurLinur, vorur, osendarSl: [{ num: 'R-90', samtals: 5000 }], stolpi: [], paydayBh: [inv('1', 'PAID', '2026-06-04', 5000)], kostnadur: kostnadarRadir, paydaySl: [pd(10, 'R-77', 'SENT', '2026-10-01', 1000)],
    bank: [{ id: 1, felag: 'slokkvitaeki', reikningur: '0001-26-123456', bokunardagur: '2026-12-02', upphaed: 1, stada: 1000 }, { id: 2, felag: 'brunaholf', reikningur: '0001-26-999999', bokunardagur: '2026-12-01', upphaed: 1, stada: -4 }],
    bankGamalt: { slokkvitaeki: '2026-05-15', brunaholf: '2026-06-15' }, bhVorur: [{ id: 1, birgdir: 0, talid_at: null }], krofurBh: { kr_m_vsk: 12400, n: 3, osent_kr: 500, osent_n: 1, warnings: ['meta lestur mistókst'] },
    stolpiOpid: { n: 4, kr: 900 }, skuldaskyring: 'ómælt: x', villur: {} };
  const out = M.rekstrarreikningur(2026, '2026-12-17', g);
  assert.equal(out.timabil.length, 13, '12 mánuðir + árið');
  assert.equal(out.timabil[12].k, 'ar');
  for (const f of ['slokkvitaeki', 'brunaholf']) {
    for (const id of ['laun', 'afskriftir', 'hagnadur']) {
      const l = out.rekstur[f].linur.find((x) => x.id === id);
      assert.ok(l.manudir.every((c) => c.kr === null && c.skyr), `${f}.${id}`);
    }
    const e = out.efnahagur.felog[f];
    assert.equal(e.eigid_fe.kr, null);
    for (const s of e.skuldir.filter((x) => x.id !== 'yfirdrattur')) assert.equal(s.kr, null, `${f}.${s.id} ómælt`);
    assert.ok(e.eignir.every((x) => x.heimild), 'hver eign ber heimild');
    assert.equal(e.eignir_samtals.hluti, true);
  }
  const sl = out.efnahagur.felog.slokkvitaeki, bh = out.efnahagur.felog.brunaholf;
  assert.equal(sl.eignir.find((x) => x.id === 'krofur').kr, Math.round(1000 * 1.24));
  assert.equal(sl.eignir.find((x) => x.id === 'handbaert_fe').kr, 1000);
  assert.equal(bh.eignir.find((x) => x.id === 'krofur').kr, 12400);
  assert.match(bh.eignir.find((x) => x.id === 'krofur').skyr, /viðvaranir frá Kröfu yfirliti: meta lestur mistókst/);
  assert.equal(bh.eignir.find((x) => x.id === 'birgdir').kr, null, 'birgðir Brunahólfs ótaldar → ómælt');
  assert.equal(bh.eignir.find((x) => x.id === 'handbaert_fe').kr, 0, 'aðeins neikvæð staða: handbært fé er mælt 0 og neikvæða staðan er yfirdráttur í skuldum');
  assert.equal(bh.skuldir.find((x) => x.id === 'yfirdrattur').kr, 4);
  assert.match(out.efnahagur.bankaathugasemd, /15\.05\.2026/, 'gamla bankataflan endar — dagsetning sýnd');
  assert.match(out.efnahagur.bankaathugasemd, /15\.06\.2026/);
  assert.deepEqual(out.efnahagur.til_vidmidunar.map((x) => x.id).sort(), ['osendar_krofur', 'osent', 'stolpi_opid']);
});

// ---------------------------------------------------------------- fallið: aðgangur, lesaðeins, bilun einnar heimildar
const LEYND = 'leynd-session-lykill';
const PW = '2026-10-19T12:00:00Z';
function toki(uid, leynd = LEYND) {
  const gogn = Buffer.from(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + 3600, v: PW })).toString('base64url');
  return gogn + '.' + crypto.createHmac('sha256', leynd).update(gogn).digest('base64url');
}
const IDAG = new Date().toISOString().slice(0, 10);
const AR = Number(IDAG.slice(0, 4));
const SOLUDAGUR = AR === 2026 ? '2026-09-10' : `${AR}-01-01`;   // 1. janúar er aldrei í framtíðinni (01.01.2027: 10.02. féll við áramót)
function gervi(opt = {}) {
  const notendur = { 1: { id: 1, nafn: 'Stjórnandi A', rola: 'Admin', virkur: true }, 2: { id: 2, nafn: 'Starfsmaður B', rola: 'Starfsmaður', virkur: true } };
  const kall = [];
  const f = async (url, init = {}) => {
    const u = new URL(url);
    const t = u.pathname.replace('/rest/v1/', '');
    kall.push({ t, metod: (init.method || 'GET').toUpperCase() });
    const svar = (j, status = 200) => ({ ok: status < 400, status, json: async () => j, text: async () => JSON.stringify(j) });
    if (opt.bila && opt.bila === t) return svar({ message: 'boom' }, 500);
    if (t === 'hub_adgangar_stilling') return svar([{ session_secret: LEYND, pw_changed_at: PW }]);
    if (t === 'hub_adgangar') { const id = (u.searchParams.get('id') || '').replace('eq.', ''); return svar(notendur[id] ? [notendur[id]] : []); }
    if (t === 'solur') {
      if ((u.searchParams.get('status') || '') === 'eq.void') return svar([]);
      if ((u.searchParams.get('id') || '').startsWith('in.')) return svar([]);
      return svar([sala(1, SOLUDAGUR, 1234, { linur: [linaVor(1, 2, 700)] })]);
    }
    if (t === 'vorur') return svar(vorur);
    if (t === 'v_bok_innkaup') return svar([k(1, 'slokkvitaeki', SOLUDAGUR, 'rekstur', 100), k(2, 'brunaholf', SOLUDAGUR, 'efni', 40)]);
    if (t === 'invoices') return svar([inv('1', 'PAID', SOLUDAGUR, 5000)]);
    if (t === 'payday_invoices_slokk') return svar([pd(10, 'R-77', 'SENT', SOLUDAGUR, 100)]);
    if (t === 'bok_bankafaerslur') return svar([{ id: 1, felag: 'slokkvitaeki', reikningur: '0001-26-123456', bokunardagur: IDAG, upphaed: 1, stada: 4321 }]);
    if (t === 'bank_transactions') return svar([{ trans_date: '2026-05-15' }]);
    if (t === 'bh_vorur') return svar([{ id: 1, birgdir: 0, talid_at: null }]);
    return svar([]);
  };
  f.kall = kall;
  return f;
}
async function kalla(ev, opt) {
  const fyrri = gerviFetch;
  const f = gervi(opt);
  gerviFetch = f;
  try { const r = await require('../netlify/functions/rekstrarreikningur.js').handler(ev); return { status: r.statusCode, body: JSON.parse(r.body), kall: f.kall }; }
  finally { gerviFetch = fyrri; }
}
const ev = (t, qs, metod) => ({ httpMethod: metod || 'GET', headers: t ? { cookie: 'hub_user=' + encodeURIComponent(t) } : {}, queryStringParameters: qs || {} });

test('fallið: óinnskráður og fölsuð undirritun fá 401, starfsmaður 403, POST óinnskráðs 401', async () => {
  assert.equal((await kalla(ev())).status, 401);
  assert.equal((await kalla(ev(toki(1, 'röng')))).status, 401);
  assert.equal((await kalla(ev(toki(2)))).status, 403);
  assert.equal((await kalla(ev(null, {}, 'POST'))).status, 401);
});
test('fallið: stjórnandi fær 200, ár utan bils 400, POST 405 — og ekkert er skrifað (aðeins GET á grunn)', async () => {
  const ok = await kalla(ev(toki(1)));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.ar, AR);
  assert.equal(ok.body.timabil[ok.body.timabil.length - 1].k, 'ar');
  const sl = ok.body.rekstur.slokkvitaeki.linur;
  assert.equal(sl.find((l) => l.id === 'tekjur').ar.kr, 1234);
  assert.equal(sl.find((l) => l.id === 'vorunotkun').ar.kr, 2 * 5000);
  assert.equal(ok.body.rekstur.brunaholf.linur.find((l) => l.id === 'tekjur').ar.kr, 5000);
  assert.equal(ok.body.efnahagur.felog.slokkvitaeki.eignir.find((e) => e.id === 'handbaert_fe').kr, 4321);
  assert.equal(ok.body.efnahagur.felog.slokkvitaeki.eignir.find((e) => e.id === 'krofur').kr, Math.round(100 * 1.24));
  assert.deepEqual(ok.body.villur, {});
  assert.deepEqual(ok.kall.filter((c) => c.metod !== 'GET'), [], 'engin skrif');
  assert.equal((await kalla(ev(toki(1), { ar: String(AR + 1) }))).status, 400);
  assert.equal((await kalla(ev(toki(1), { ar: String(AR - 3) }))).status, 400);
  assert.equal((await kalla(ev(toki(1), { ar: String(AR - 2) }))).status, 200, 'samanburðarár síðasta árs');
  assert.equal((await kalla(ev(toki(1), { ar: 'x' }))).status, 400);
  assert.equal((await kalla(ev(toki(1), {}, 'POST'))).status, 405);
});
test('fallið: ein heimild bregst → hún verður ómælt með ástæðu, hitt stendur, aldrei 0', async () => {
  const r = await kalla(ev(toki(1)), { bila: 'payday_invoices_slokk' });
  assert.equal(r.status, 200);
  assert.ok(r.body.villur.paydaySl);
  const krofur = r.body.efnahagur.felog.slokkvitaeki.eignir.find((e) => e.id === 'krofur');
  assert.equal(krofur.kr, null);
  assert.match(krofur.skyr, /Payday-spegillinn/);
  assert.equal(r.body.rekstur.slokkvitaeki.linur.find((l) => l.id === 'tekjur').ar.kr, 1234, 'tekjur standa');
  const b = await kalla(ev(toki(1)), { bila: 'invoices' });
  assert.equal(b.body.rekstur.brunaholf.linur.find((l) => l.id === 'tekjur').ar.kr, null, 'Brunahólf-tekjur ómældar, ekki 0');
  assert.match(b.body.rekstur.brunaholf.linur.find((l) => l.id === 'tekjur').manudir[0].skyr, /brást/);
});

// ---------------------------------------------------------------- m. vsk við hlið án vsk (Agnar 23.12.2026: hetjukassar m. vsk)
test('tekjur m. vsk: Stólpi nákvæm upphæð, app = samtals; á-ekki-við mánuðir null; árið = summa', () => {
  const r = M.reksturFelags('slokkvitaeki', per, { ...g1, stolpi: [{ dags: '2026-05-05', upphaed: 1240 }, { dags: '2026-03-02', upphaed: 2480 }], kostnadur: [] });
  const tek = r.linur.find((l) => l.id === 'tekjur'), app = r.linur.find((l) => l.id === 'tekjur_app');
  assert.equal(tek.mvsk.manudir[0], null, 'janúar á ekki við');
  assert.equal(tek.mvsk.manudir[2], 2480, 'mars: Stólpi m. vsk óbreytt (ekki ÷ 1,24)');
  assert.equal(tek.mvsk.manudir[4], 1240 + app.mvsk.manudir[4]);
  assert.equal(tek.mvsk.ar, tek.mvsk.manudir.reduce((a, v) => a + (v || 0), 0));
  assert.ok(tek.mvsk.ar > tek.ar.kr, 'm. vsk er hærri en án vsk');
});
test('tekjur m. vsk Brunahólfs: upphaed_total; vanti hún í mánuði er árið ómælt (null), aldrei hálf summa', () => {
  const g = { ...g1, stolpi: [], kostnadur: [], paydayBh: [inv('1', 'PAID', '2026-06-04', 5000, { upphaed_total: 6200 }), inv('2', 'SENT', '2026-07-02', 1000, { upphaed_total: 1240 })] };
  const tek = M.reksturFelags('brunaholf', per, g).linur.find((l) => l.id === 'tekjur');
  assert.equal(tek.mvsk.manudir[5], 6200);
  assert.equal(tek.mvsk.ar, 7440);
  const g2 = { ...g, paydayBh: [inv('1', 'PAID', '2026-06-04', 5000, { upphaed_total: 6200 }), inv('2', 'SENT', '2026-07-02', 1000)] };
  const t2 = M.reksturFelags('brunaholf', per, g2).linur.find((l) => l.id === 'tekjur');
  assert.equal(t2.mvsk.manudir[6], null);
  assert.equal(t2.mvsk.ar, null);
});

test('m. vsk: heilt ár fyrir appið (2025) = Stólpi m. vsk, ekki null', () => {
  const p25 = M.timabilAr(2025, '2026-12-24');
  const rows = [{ dags: '2025-03-10', upphaed: 2480 }, { dags: '2025-11-02', upphaed: 1240 }];
  const r = M.reksturFelags('slokkvitaeki', p25, { solur: [], voidIds: [], frumsolur: [], vorur: [], stolpi: rows, kostnadur: [], villur: {} });
  const tek = r.linur.find((l) => l.id === 'tekjur');
  assert.equal(tek.mvsk.ar, 3720);
});
