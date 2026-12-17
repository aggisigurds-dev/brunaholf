// 17.12.2026 — „Gangurinn“: hrá Tímavera borin saman við drög og reikninga (_timavera-orukkad.js). Öll gögn UPPDIKTUÐ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { greina } = require('../netlify/functions/_timavera-orukkad');

const raw = (verk, dagur, klst, extra) => Object.assign({ verk, dagur, klst, ut: dagur + 'T16:00:00Z', horfin: null, sidast_sed: '2026-12-17T10:00:00Z' }, extra || {});
const draft = (ws, m, st, h, extra) => Object.assign({ id: Math.random(), worksite_name: ws, work_month: m, status: st, hours_dagvinna: h, hours_eftirvinna: 0, net_an_vsk: Math.round(h * 9951), total_m_vsk: Math.round(h * 9951 * 1.24), payday_invoice_id: null, merged_into: null, merged_from: null, fixed_total: null }, extra || {});
const base = (o) => Object.assign({ ar: 2026, nuManudur: '2026-12', known: new Set(['Verk A', 'Verk B', 'Verk C', 'Verk D']), rawRows: [], drafts: [], byWs: {} }, o);
const verkAf = (res, n) => res.verk.find((x) => x.verk === n);

test('allt á sendum reikningi → allt_rukkad', () => {
  const r = greina(base({ rawRows: [raw('Verk A', '2026-01-10', 60), raw('Verk A', '2026-01-20', 40)], drafts: [draft('Verk A', '2026-01', 'invoiced', 100)] }));
  const v = verkAf(r, 'Verk A');
  assert.equal(v.urskurdur, 'allt_rukkad');
  assert.equal(v.klst, 100); assert.equal(v.rukkad, 100); assert.equal(v.orukkad, 0);
  assert.equal(v.manudir['2026-01'].stada, 'rukkad');
});

test('ósend drög → i_drogum, ekki órukkað', () => {
  const r = greina(base({ rawRows: [raw('Verk A', '2026-02-10', 50)], drafts: [draft('Verk A', '2026-02', 'draft', 50)] }));
  const v = verkAf(r, 'Verk A');
  assert.equal(v.urskurdur, 'i_drogum'); assert.equal(v.drog, 50); assert.equal(v.orukkad, 0);
});

test('engin drög í liðnum mánuði og ekkert rukkað virði → orukkad með athugasemd', () => {
  const r = greina(base({ rawRows: [raw('Verk A', '2026-03-05', 20)] }));
  const v = verkAf(r, 'Verk A');
  assert.equal(v.urskurdur, 'orukkad'); assert.equal(v.orukkad, 20);
  assert.match(v.manudir['2026-03'].athugasemd, /Engin drög/);
  assert.equal(r.heild.verk_orukkad_n, 1);
  assert.equal(r.heild.virdi_orukkad_net, Math.round(20 * 9951));
});

test('núverandi mánuður án drög → igangi, aldrei órukkað', () => {
  const r = greina(base({ rawRows: [raw('Verk B', '2026-12-02', 7.5)] }));
  const v = verkAf(r, 'Verk B');
  assert.equal(v.urskurdur, 'igangi'); assert.equal(v.igangi, 7.5); assert.equal(v.orukkad, 0);
  assert.equal(v.manudir['2026-12'].stada, 'igangi');
});

test('umfram í síðari mánuði tekur með sleppta eldri mánuði (jan+feb → mars)', () => {
  const r = greina(base({
    rawRows: [raw('Verk C', '2026-01-10', 21.8), raw('Verk C', '2026-02-10', 12), raw('Verk C', '2026-03-10', 69.8)],
    drafts: [draft('Verk C', '2026-01', 'skipped', 21.8), draft('Verk C', '2026-02', 'skipped', 12), draft('Verk C', '2026-03', 'invoiced', 103.6)],
  }));
  const v = verkAf(r, 'Verk C');
  assert.equal(v.orukkad, 0); assert.equal(v.urskurdur, 'allt_rukkad');
  assert.equal(v.manudir['2026-01'].stada, 'samreiknad'); assert.equal(v.manudir['2026-02'].stada, 'samreiknad');
  assert.ok(v.athugasemdir.some((t) => /janúar og febrúar tekin með í reikningi fyrir mars \(33,8 klst\)/.test(t)), v.athugasemdir.join(' | '));
  assert.equal(v.umfram, 0);
});

test('samreikningur (merged_from) á ósendum drögum telst í drögum í báðum mánuðum', () => {
  const foreldri = draft('Verk D', '2026-12', 'draft', 102.2, { merged_from: [{ work_month: '2026-11', hours: 34.33 }] });
  const barn = draft('Verk D', '2026-11', 'merged', 34.3, { merged_into: '2026-12' });
  const r = greina(base({ rawRows: [raw('Verk D', '2026-11-20', 34.3), raw('Verk D', '2026-12-03', 67.9)], drafts: [foreldri, barn] }));
  const v = verkAf(r, 'Verk D');
  assert.equal(v.drog, 102.2); assert.equal(v.orukkad, 0);
  assert.equal(v.manudir['2026-11'].stada, 'drog'); assert.equal(v.manudir['2026-12'].stada, 'drog');
});

test('samreikningur á sendum reikningi → nóvember samreiknaður', () => {
  const foreldri = draft('Verk D', '2026-12', 'invoiced', 102.2, { merged_from: [{ work_month: '2026-11', hours: 34.33 }] });
  const barn = draft('Verk D', '2026-11', 'merged', 34.3, { merged_into: '2026-12' });
  const r = greina(base({ rawRows: [raw('Verk D', '2026-11-20', 34.3), raw('Verk D', '2026-12-03', 67.9)], drafts: [foreldri, barn] }));
  const v = verkAf(r, 'Verk D');
  assert.equal(v.manudir['2026-11'].stada, 'samreiknad'); assert.equal(v.samreiknad, 34.3);
  assert.match(v.manudir['2026-11'].athugasemd, /samreikningi fyrir desember/);
});

test('reikningsfærð drög án tíma: virðið á taxta telst sem klst og er merkt í athugasemd', () => {
  // 100 klst unnar, drög reikningsfærð með 0 klst en 1,1 m.kr. án vsk (≈110 klst á taxta 9.951)
  const d = draft('Verk A', '2026-04', 'invoiced', 0, { net_an_vsk: 1100000, fixed_total: 1100000 });
  const r = greina(base({ rawRows: [raw('Verk A', '2026-04-08', 100)], drafts: [d] }));
  const v = verkAf(r, 'Verk A');
  assert.equal(v.urskurdur, 'allt_rukkad'); assert.equal(v.fast_verd, 1100000); assert.equal(v.orukkad, 0);
  assert.match(v.manudir['2026-04'].athugasemd, /reikningsfærð án tíma; virði þeirra \(1\.100\.000 kr/);
  assert.equal(v.umfram, 0, 'afleiddir tímar mynda ekki umfram');
});

test('reikningsfærð drög án tíma og lítið virði → órukkað að hluta, ekki allt_rukkad', () => {
  const d = draft('Verk A', '2026-04', 'invoiced', 0, { net_an_vsk: 199020 });   // ≈ 20 klst
  const r = greina(base({ rawRows: [raw('Verk A', '2026-04-08', 100)], drafts: [d] }));
  const v = verkAf(r, 'Verk A');
  assert.equal(v.urskurdur, 'orukkad'); assert.equal(v.rukkad, 20); assert.equal(v.orukkad, 80);
});

test('tímar vantar á drög en reikningar á verkið ná virðinu → thar_athugun (aldrei órukkað)', () => {
  const byWs = { 'Verk A': [{ id: 1, nr: '300', dags: '2026-04-30', upphaed: 1240000, greitt: true }] };   // 1,0 m.kr. án vsk ≈ virði 100 klst
  const r = greina(base({ rawRows: [raw('Verk A', '2026-04-08', 100)], drafts: [draft('Verk A', '2026-04', 'invoiced', 20)], byWs }));
  const v = verkAf(r, 'Verk A');
  assert.equal(v.urskurdur, 'thar_athugun'); assert.equal(v.orukkad, 80);
  assert.equal(r.heild.virdi_orukkad_net, 0); assert.ok(r.heild.virdi_athugun_net > 0);
  assert.equal(v.reikningar.length, 1);
  assert.ok(v.athugasemdir.some((t) => /staðfestir ekki/.test(t)));
});

test('rukkað meira en Tímavera sýnir → umfram (ekki órukkað)', () => {
  const r = greina(base({ rawRows: [raw('Verk A', '2026-05-10', 50)], drafts: [draft('Verk A', '2026-05', 'invoiced', 80)] }));
  const v = verkAf(r, 'Verk A');
  assert.equal(v.umfram, 30); assert.equal(v.urskurdur, 'allt_rukkad'); assert.equal(v.klst, 50);
  assert.match(v.manudir['2026-05'].athugasemd, /30 klst meira/);
});

test('föst verk, veikindi, yfirbygging og Slökkvitæki eru ekki í verkalistanum heldur í annad', () => {
  const r = greina(base({ rawRows: [raw('Landsspitalinn', '2026-02-02', 100), raw('!!! Brunahólf Veikindi / Sick Leave', '2026-02-03', 8), raw('Brunahólf almennt', '2026-02-03', 4), raw('Slökkvitæki ehf', '2026-02-04', 6), raw('Verk A', '2026-02-05', 5)] }));
  assert.equal(r.verk.length, 1);
  assert.equal(r.heild.klst_annad.fastur, 100); assert.equal(r.heild.klst_annad.veikindi, 8);
  assert.equal(r.heild.klst_annad.yfirbygging, 4); assert.equal(r.heild.klst_annad.slokkvitaeki, 6);
  assert.equal(r.heild.klst_alls, 123); assert.equal(r.heild.klst_reikningshaeft, 5);
});

test('horfnar og opnar færslur teljast ekki með en birtast í gagnastöðu', () => {
  const r = greina(base({ rawRows: [raw('Verk A', '2026-06-01', 10), raw('Verk A', '2026-06-02', 10, { horfin: '2026-06-03T00:00:00Z' }), raw('Verk A', '2026-06-03', 0, { ut: null })] }));
  assert.equal(verkAf(r, 'Verk A').klst, 10);
  assert.equal(r.gagnastada.horfnar, 1); assert.equal(r.gagnastada.opnar, 1); assert.equal(r.gagnastada.faerslur, 3);
  assert.equal(r.gagnastada.sidasti_dagur, '2026-06-03');
});

test('alias sameinar verknöfn, mánaðarsamtölur stemma við verkin', () => {
  const r = greina(base({ aliasMap: { 'Verk A gamalt': 'Verk A' }, rawRows: [raw('Verk A', '2026-07-01', 10), raw('Verk A gamalt', '2026-07-02', 5), raw('Verk B', '2026-07-02', 3)], drafts: [draft('Verk A', '2026-07', 'invoiced', 15)] }));
  assert.equal(verkAf(r, 'Verk A').klst, 15);
  const jul = r.manudir_samtals.find((x) => x.manudur === '2026-07');
  assert.equal(jul.klst, 18); assert.equal(jul.rukkad, 15); assert.equal(jul.igangi + jul.orukkad, 3);
  assert.equal(r.manudir.length, 12);
});

test('röðun: órukkað fyrst, allt rukkað síðast', () => {
  const r = greina(base({ rawRows: [raw('Verk A', '2026-01-10', 10), raw('Verk B', '2026-01-10', 10), raw('Verk C', '2026-01-10', 10)], drafts: [draft('Verk A', '2026-01', 'invoiced', 10), draft('Verk C', '2026-01', 'draft', 10)] }));
  assert.deepEqual(r.verk.map((x) => x.urskurdur), ['orukkad', 'i_drogum', 'allt_rukkad']);
});
