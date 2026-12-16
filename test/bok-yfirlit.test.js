// Bókhald — ársyfirlit (02.12.2026): hrein samantekt í _bok-yfirlit.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Y = require('../netlify/functions/_bok-yfirlit');

const grunnur = () => ({
  sl: [{ d: '2026-09-03', an_vsk: 1000, vsk: 240 }, { d: '2026-09-20', an_vsk: -200, vsk: -48 }, { d: '2026-10-01', an_vsk: 500, vsk: 120 }, { d: '2025-12-31', an_vsk: 9999, vsk: 2400 }],
  stolpi: [{ d: '2026-01-15', upphaed: 1240 }],
  bh: [{ d: '2026-09-30', an_vsk: 10000, vsk: 2400 }],
  innkaup: [
    { felag: 'slokkvitaeki', d: '2026-09-10', flokkur: 'lager', an_vsk: 400, vsk: 96, seljandi: 'Birgir ehf', reikningsnr: 'A1' },
    { felag: 'slokkvitaeki', d: '2026-10-10', flokkur: 'bill', an_vsk: 100, vsk: null, seljandi: 'Verkstæði', reikningsnr: 'B2' },
    { felag: 'brunaholf', d: '2026-09-11', flokkur: 'efni', an_vsk: 300, vsk: 72, seljandi: 'Redder ehf', reikningsnr: '0144020' },
    { felag: null, d: '2026-09-12', flokkur: 'annad', an_vsk: 50, vsk: 12, seljandi: 'X', reikningsnr: '9' },
  ],
  redder: [{ d: '2026-09-11', nr: '144020', an_vsk: 300, vsk: 72 }, { d: '2026-09-24', nr: '0145123', an_vsk: 1000, vsk: 240 }],
  timabil: [{ felag: 'slokkvitaeki', timabil: '2026-09', stada: 'skilad', tolur: { utskattur: 300, innskattur: 50 } }],
});

test('12 mánuðir og 6 tímabil per félag, engin samtala beggja félaga', () => {
  const y = Y.safna(2026, grunnur());
  assert.deepStrictEqual(Object.keys(y.felog).sort(), ['brunaholf', 'slokkvitaeki']);
  for (const f of Y.FELOG) { assert.strictEqual(y.felog[f].manudir.length, 12); assert.strictEqual(y.felog[f].timabil.length, 6); }
  assert.strictEqual(y.felog.slokkvitaeki.timabil[4].heiti, 'sep–okt');
  assert.ok(!('samtals' in y));
});
test('sala: kredit dregst frá í sínum mánuði, annað ár telst ekki', () => {
  const sl = Y.safna(2026, grunnur()).felog.slokkvitaeki;
  assert.strictEqual(sl.manudir[8].sala, 800); assert.strictEqual(sl.manudir[8].utskattur, 192); assert.strictEqual(sl.manudir[8].solufjoldi, 2);
  assert.strictEqual(sl.manudir[9].sala, 500);
  assert.strictEqual(sl.manudir[11].sala, 0);
});
test('Stólpi: VSK áætlaður 24/124, upphæðin merkt og athugasemd fylgir', () => {
  const y = Y.safna(2026, grunnur());
  const jan = y.felog.slokkvitaeki.manudir[0];
  assert.strictEqual(jan.sala, 1000); assert.strictEqual(jan.utskattur, 240); assert.strictEqual(jan.sala_ur_stolpa, 1000);
  assert.ok(y.athugasemdir.some((a) => /Stólpa/.test(a) && /áætlaður/.test(a)));
});
test('innkaup: flokkar, skjöl án VSK talin, félagslaus skjöl teljast hvergi', () => {
  const y = Y.safna(2026, grunnur());
  const sl = y.felog.slokkvitaeki;
  assert.strictEqual(sl.manudir[8].innkaup, 400); assert.strictEqual(sl.manudir[8].innskattur, 96); assert.deepStrictEqual(sl.manudir[8].flokkar.lager, { an_vsk: 400, vsk: 96, n: 1 });
  assert.strictEqual(sl.manudir[9].skjol_an_vsk, 1); assert.strictEqual(sl.manudir[9].innskattur, 0);
  assert.ok(y.athugasemdir.some((a) => /án félags/.test(a)));
  const allt = Y.FELOG.reduce((s, f) => s + y.felog[f].samtals.innkaup, 0);
  assert.strictEqual(allt, 400 + 100 + 300 + 1000, 'félagslausa skjalið (50) er hvergi talið');
});
test('Redder: reikningur sem er líka lesinn úr pósti telst einu sinni (núll fremst skipta ekki máli)', () => {
  const bh = Y.safna(2026, grunnur()).felog.brunaholf;
  assert.strictEqual(bh.manudir[8].skjol, 2); assert.strictEqual(bh.manudir[8].innkaup, 1300); assert.strictEqual(bh.manudir[8].innskattur, 312);
});
test('tímabil: reiknað, skilað og mismunur = það sem leiðrétting þyrfti að bera', () => {
  const t = Y.safna(2026, grunnur()).felog.slokkvitaeki.timabil[4];
  assert.strictEqual(t.utskattur, 312); assert.strictEqual(t.innskattur, 96); assert.strictEqual(t.til_greidslu, 216);
  assert.deepStrictEqual(t.skilad, { utskattur: 300, innskattur: 50, til_greidslu: 250 });
  assert.deepStrictEqual(t.mismunur, { utskattur: 12, innskattur: 46, til_greidslu: -34 });
  assert.strictEqual(t.stada, 'skilad');
});
test('tímabil án skráðra skila: enginn mismunur — aldrei giskað á hvað var skilað', () => {
  const y = Y.safna(2026, grunnur());
  assert.strictEqual(y.felog.brunaholf.timabil[4].skilad, null); assert.strictEqual(y.felog.brunaholf.timabil[4].mismunur, null);
  assert.strictEqual(y.felog.slokkvitaeki.timabil[0].mismunur, null);
});
test('samtals ársins = summa mánaða', () => {
  const sl = Y.safna(2026, grunnur()).felog.slokkvitaeki;
  assert.strictEqual(sl.samtals.sala, 1000 + 800 + 500); assert.strictEqual(sl.samtals.utskattur, 240 + 192 + 120);
  assert.strictEqual(sl.samtals.til_greidslu, sl.samtals.utskattur - sl.samtals.innskattur);
});

test('yfirfaraSkil: gilt, íslensk þúsundaskil, hreinsun og villur', () => {
  assert.deepStrictEqual(Y.yfirfaraSkil({ felag: 'brunaholf', timabil: '2026-09', utskattur: '4.951.397', innskattur: '300865 kr' }, 2026).rad,
    { felag: 'brunaholf', timabil: '2026-09', tolur: { utskattur: 4951397, innskattur: 300865 }, stada: 'skilad' });
  assert.deepStrictEqual(Y.yfirfaraSkil({ felag: 'brunaholf', timabil: '2026-09', utskattur: '', innskattur: null }).rad, { felag: 'brunaholf', timabil: '2026-09', tolur: null, stada: 'opid' });
  assert.match(Y.yfirfaraSkil({ felag: 'baedi', timabil: '2026-09', utskattur: 1, innskattur: 1 }).villa, /Félag/);
  assert.match(Y.yfirfaraSkil({ felag: 'brunaholf', timabil: '2026-10', utskattur: 1, innskattur: 1 }).villa, /Tímabil/);
  assert.match(Y.yfirfaraSkil({ felag: 'brunaholf', timabil: '2026-09', utskattur: 'abc', innskattur: 1 }).villa, /tölur/);
  assert.match(Y.yfirfaraSkil({ felag: 'brunaholf', timabil: '2026-09', utskattur: 5, innskattur: '' }).villa, /tölur/);
  assert.match(Y.yfirfaraSkil({ felag: 'brunaholf', timabil: '2025-09', utskattur: 1, innskattur: 1 }, 2026).villa, /utan ársins/);
});

// ── 13.12.2026 (yfirferð endurskoðanda): nóta á ógilda sölu, rúnun Stólpa og mánaðabil athugasemdarinnar ──
test('kreditnóta á ógilda sölu fellur út; nóta á gilda sölu og venjuleg sala standa', () => {
  const radir = [{ id: 1, credit_of: null, upphaed_an_vsk: 1000 }, { id: 2, credit_of: 90, upphaed_an_vsk: -500 }, { id: 3, credit_of: 91, upphaed_an_vsk: -300 }];
  const ut = Y.anNotuAOgilda(radir, new Set([90]));
  assert.deepStrictEqual(ut.map((r) => r.id), [1, 3]);
  assert.deepStrictEqual(Y.anNotuAOgilda(radir, new Set()).length, 3);
  assert.deepStrictEqual(Y.anNotuAOgilda(null, new Set([1])), []);
});
test('Stólpi: mánuðurinn er rúnnaður, ekki hver reikningur; athugasemdin nefnir mánuðina sem gögnin ná yfir', () => {
  // 3 × 1.000 kr. með vsk: 806,45 hver → mánuðurinn 2.419 (rúnun per röð gæfi 2.418)
  const g = { stolpi: [{ d: '2025-03-01', upphaed: 1000 }, { d: '2025-03-02', upphaed: 1000 }, { d: '2025-03-03', upphaed: 1000 }, { d: '2025-12-30', upphaed: 1240 }] };
  const y = Y.safna(2025, g), sl = y.felog.slokkvitaeki;
  assert.strictEqual(sl.manudir[2].sala, 2419); assert.strictEqual(sl.manudir[2].sala_ur_stolpa, 2419); assert.strictEqual(sl.manudir[2].utskattur, 581);
  assert.strictEqual(sl.manudir[11].sala, 1000);
  assert.ok(y.athugasemdir.some((a) => /Slökkvitæki mar–des: 4 reikningar úr Stólpa/.test(a)), y.athugasemdir.join(' | '));
  const y2 = Y.safna(2026, { stolpi: [{ d: '2026-01-15', upphaed: 1240 }] });
  assert.ok(y2.athugasemdir.some((a) => /Slökkvitæki jan: 1 reikningar/.test(a)));
});

// ── 16.12.2026: VSK-þrep og færslurnar á bak við útskattinn ──
test('VSK-þrep: 24 %, 11 % og blandað aðgreind og leggjast saman í heildartöluna; ósundurliðaður innskattur sér', () => {
  const g = {
    bh: [{ d: '2026-09-01', an_vsk: 1000, vsk: 240 }, { d: '2026-09-02', an_vsk: 1000, vsk: 110 }, { d: '2026-09-03', an_vsk: 1000, vsk: 180 }],
    innkaup: [{ felag: 'brunaholf', d: '2026-09-05', an_vsk: 100, vsk: 35, vsk_24: 24, vsk_11: 11, reikningsnr: '1' }, { felag: 'brunaholf', d: '2026-10-05', an_vsk: 100, vsk: 24, reikningsnr: '2' }],
  };
  const bh = Y.safna(2026, g).felog.brunaholf;
  const m = bh.manudir[8];
  assert.deepStrictEqual([m.utsk_24, m.utsk_11, m.utsk_annad, m.utskattur], [240, 110, 180, 530]);
  assert.deepStrictEqual([m.innsk_24, m.innsk_11, m.innsk_annad, m.innskattur], [24, 11, 0, 35]);
  assert.strictEqual(bh.manudir[9].innsk_annad, 24);
  assert.deepStrictEqual([bh.timabil[4].utsk_11, bh.timabil[4].innsk_annad, bh.samtals.utsk_24], [110, 24, 240]);
});
test('færslurnar á bak við útskattinn leggjast saman í sömu tölu og mánuðurinn', () => {
  const g = grunnur(), y = Y.safna(2026, g);
  const sep = Y.utskattsfaerslur(g, 'slokkvitaeki', '2026-09');
  assert.strictEqual(sep.radir.length, 2);
  assert.strictEqual(sep.vsk, y.felog.slokkvitaeki.manudir[8].utskattur);
  assert.strictEqual(Y.utskattsfaerslur(g, 'slokkvitaeki', '2026-01').vsk, y.felog.slokkvitaeki.manudir[0].utskattur);   // Stólpi með
  assert.strictEqual(Y.utskattsfaerslur(g, 'brunaholf', '2026-09').vsk, 2400);
  assert.deepStrictEqual(Y.utskattsfaerslur(g, 'baedi', '2026-09').radir, []);
  assert.strictEqual(y.an_felags, 1);
});

// ── VSK greitt í banka (16.12.2026, verk e75441a1) ──────────────────────────
test('gjalddagi VSK-tímabils er 5. dagur annars mánaðar eftir lok þess', () => {
  assert.equal(Y.gjalddagi('2026-01'), '2026-04-05');
  assert.equal(Y.gjalddagi('2026-09'), '2026-12-05');
  assert.equal(Y.gjalddagi('2026-11'), '2027-02-05');
});

test('bankagreiðslur raðast á tímabil; engin greiðsla er sögð aðeins þegar bankagögnin ná fram yfir gjalddaga', () => {
  const y = Y.safna(2026, grunnur());
  Y.bankagreidslur(y, [
    { felag: 'brunaholf', d: '2026-02-05', upphaed: -500 },    // nóv–des árið á undan: fer hvergi
    { felag: 'brunaholf', d: '2026-04-07', upphaed: -900 },
    { felag: 'brunaholf', d: '2026-06-05', upphaed: -700 },
    { felag: 'brunaholf', d: '2026-09-16', upphaed: 800 },     // endurgreiðsla: sér, ekki frádregin tímabili
    { felag: 'slokkvitaeki', d: '2026-10-04', upphaed: -250 },
  ], { brunaholf: '2026-12-02', slokkvitaeki: '2026-12-20' });
  const bh = y.felog.brunaholf.timabil;
  assert.deepStrictEqual(bh.map((t) => t.greitt), [900, 700, 0, 0, null, null], 'jan–feb, mar–apr, ófundin maí–ágú, sep–okt ekki komin');
  assert.deepStrictEqual(bh[0].greitt_dags, ['2026-04-07']);
  assert.equal(bh[4].mismunur_greitt, null);
  assert.equal(bh[0].mismunur_greitt, bh[0].til_greidslu - 900);
  assert.deepStrictEqual(y.felog.brunaholf.endurgreidslur, [{ dags: '2026-09-16', upphaed: 800 }]);
  const sl = y.felog.slokkvitaeki.timabil;
  assert.equal(sl[3].greitt, 250);
  assert.equal(sl[4].greitt, 0, 'sep–okt: gjalddagi 5.12, gögnin ná til 20.12');
});
