// Skotmarkalistarnir á Jarvis (17.12.2026). Keyrsla: node --test test/veidi-listar.test.js
//
// AF HVERJU: fimm kort á Jarvis („Skoðuð en engin skýrsla", „Rukkuð 2026 án skýrslu", „Gleymd félög", „Skýrsla 2026 án
// reiknings", „Reikningur 2026 án skýrslu") opnast nú á læsilegan lista. js/veidi-listar.js býr til raðirnar og ákveður
// ástandið. Reglan sem prófin gæta: lesandinn sér ALDREI tóman lista sem „0" — innskráning þarf, villa og misræmi eru
// sagðar upphátt. Öll gögn hér eru tilbúin (engin kúnnagögn í opnu repói).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const VL = require(path.join(__dirname, '..', 'js', 'veidi-listar.js'));

test('kennitala fær bandstrik; annað en 10 tölustafir birtist óbreytt; dagsetning án tímabeltis', () => {
  assert.strictEqual(VL.snidKt('1234567890'), '123456-7890');
  assert.strictEqual(VL.snidKt('123456-7890'), '123456-7890');
  assert.strictEqual(VL.snidKt(null), '');
  assert.strictEqual(VL.snidKt('999'), '999');
  assert.strictEqual(VL.dagsetning('2026-03-04'), '4.3.2026');
  assert.strictEqual(VL.dagsetning('2026-12-31T23:30:00Z'), '31.12.2026', 'dagurinn má ekki færast vegna tímabeltis');
  assert.strictEqual(VL.dagsetning(null), '');
});

test('íslensk fleirtala: 1, 21, 31 taka eintölu en ekki 11', () => {
  assert.strictEqual(VL.fjoldi(1, 'skýrsla', 'skýrslur'), '1 skýrsla');
  assert.strictEqual(VL.fjoldi(2, 'skýrsla', 'skýrslur'), '2 skýrslur');
  assert.strictEqual(VL.fjoldi(11, 'skýrsla', 'skýrslur'), '11 skýrslur');
  assert.strictEqual(VL.fjoldi(21, 'skýrsla', 'skýrslur'), '21 skýrsla');
  assert.strictEqual(VL.fjoldi(0, 'stað', 'stöðum'), '0 stöðum');
});

test('Skoðuð en engin skýrsla: tæki, síðasta skoðun og hvað vantar — dagsetning í framtíðinni er sögð röng', () => {
  const r = { base_id: 7, nafn: 'Prófunarfélag A ehf.', kennitala: '1234567890', taeki_skodud: 12, sidasta_skodun: '2026-03-14' };
  const lysing = VL.astaedaAmber(r, 2026);
  assert.match(lysing, /Skoðuð 2026: 12 tæki, síðast 14\.3\.2026/);
  assert.match(lysing, /Engin úttektarskýrsla 2026 er á skrá\.$/);
  const rong = VL.astaedaAmber({ taeki_skodud: 1, sidasta_skodun: '4026-01-01' }, 2026);
  assert.match(rong, /Dagsetningin ber árið 4026 og getur ekki staðist/);
  assert.doesNotMatch(lysing, /líklega|kannski/);
  const an = VL.astaedaAmber({ taeki_skodud: null, sidasta_skodun: null }, 2026);
  assert.match(an, /Skoðuð 2026: tæki\./, 'fjöldi og dagsetning vantar → engin tala fundin upp');
});

test('pör: hvað vantar (skýrsla eða reikningur) og reikningsnúmerið ef það er til', () => {
  const vantarRei = { base_id: 3, felag: 'Prófunarfélag B ehf.', kt: '1111111119', kind: 'uttekt', yr: 2026, stada: 'vantar_reikning', n_report: 1, n_invoice: 0, invoice_num: null };
  assert.strictEqual(VL.astaedaPar(vantarRei), 'Úttekt 2026: skýrsla er til en enginn reikningur — hvorki í appinu, í Payday né á skrá.');
  const kreditf = { ...vantarRei, kind: 'brunakerfi', n_invoice: 1, invoice_num: '90001' };
  assert.match(VL.astaedaPar(kreditf), /^Brunakerfi 2026: skýrsla er til en reikningurinn nr\. 90001 er kreditfærður/);
  const fleiriKredit = { ...vantarRei, n_invoice: 2, invoice_num: '90003' };
  assert.match(VL.astaedaPar(fleiriKredit), /en reikningarnir \(2, nýjastur nr\. 90003\) eru kreditfærðir/);
  const margar = { ...vantarRei, n_report: 3 };
  assert.match(VL.astaedaPar(margar), /skýrsla er til \(3 skjöl\) en enginn reikningur/);
  const vantarSky = { base_id: 4, felag: 'Prófunarfélag C ehf.', kt: '2222222229', kind: 'uttekt', yr: 2026, stada: 'vantar_skyrslu', n_invoice: 1, invoice_num: '90002' };
  assert.strictEqual(VL.astaedaPar(vantarSky), 'Úttekt 2026: reikningur nr. 90002 er til en engin skýrsla er á skrá.');
  const an = { ...vantarSky, invoice_num: null };
  assert.match(VL.astaedaPar(an), /reikningsnúmer vantar á skrána/, 'númerið er ekki fundið upp');
  const tveir = { ...vantarSky, n_invoice: 2 };
  assert.match(VL.astaedaPar(tveir), /2 reikningar eru til \(nýjastur nr\. 90002\)/);
});

test('Gleymd félög: ástæðan segir hvaða skjöl eru til og hvers vegna félagið telst gleymt', () => {
  const medStodum = { base_id: 1, nafn: 'Prófunarfélag D', kennitala: '3333333339', skyrslur: 3, samningar: 1, nyjasta_ar: 2024, lifandi_stadir: 2 };
  assert.strictEqual(VL.astaedaGleymd(medStodum),
    'Skjöl á skrá: 3 skýrslur og 1 samningur, nýjast frá 2024. Enginn af 2 stöðum félagsins er merktur „í þjónustu“.');
  const anStadar = { base_id: 2, nafn: 'Prófunarfélag E', skyrslur: 0, samningar: 2, nyjasta_ar: null, lifandi_stadir: 0 };
  assert.strictEqual(VL.astaedaGleymd(anStadar), 'Skjöl á skrá: 2 samningar. Enginn staður er skráður hjá félaginu.');
  const einn = { skyrslur: 1, samningar: 0, nyjasta_ar: 2026, lifandi_stadir: 1 };
  assert.match(VL.astaedaGleymd(einn), /Enginn af 1 stað félagsins/);
});

test('gleymd(): nýjasta skjalaár fyrst, svo flest skjöl, svo nafn; tölur sem streng-gildi verða tölur; ekkert mutað', () => {
  const inn = [
    { base_id: '5', nafn: 'Önnur', kennitala: '5555555559', rekstrarfelag: null, skyrslur: '1', samningar: '0', nyjasta_ar: 2020, lifandi_stadir: '0' },
    { base_id: 6, nafn: 'Ný með mörg', kennitala: '6666666669', rekstrarfelag: 'Hópur', skyrslur: 4, samningar: 0, nyjasta_ar: 2026, lifandi_stadir: 1 },
    { base_id: 7, nafn: 'Ný með fá', kennitala: '7777777779', skyrslur: 1, samningar: 0, nyjasta_ar: 2026, lifandi_stadir: 1 },
    { base_id: 8, nafn: 'Árlaus', kennitala: '8888888889', skyrslur: 0, samningar: 1, nyjasta_ar: null, lifandi_stadir: 0 },
  ];
  const afrit = JSON.stringify(inn);
  const ut = VL.gleymd(inn);
  assert.strictEqual(JSON.stringify(inn), afrit, 'inntakið má ekki breytast');
  assert.deepStrictEqual(ut.map((x) => x.base_id), [6, 7, 5, 8]);
  assert.strictEqual(ut[2].skyrslur, 1);
  assert.strictEqual(typeof ut[2].lifandi_stadir, 'number');
  assert.ok(ut.every((x) => typeof x.astaeda === 'string' && x.astaeda.length > 10));
  assert.deepStrictEqual(Object.keys(ut[0]).sort(),
    ['astaeda', 'base_id', 'kennitala', 'lifandi_stadir', 'nafn', 'nyjasta_ar', 'rekstrarfelag', 'samningar', 'skyrslur']);
  assert.deepStrictEqual(VL.gleymd(null), []);
});

function svarMedListum() {
  return {
    nuna: { dags: '2026-12-17' },
    listar: {
      amber: [{ base_id: 1, nafn: 'Prófunarfélag A', kennitala: '1234567890', taeki_skodud: 5, sidasta_skodun: '2026-02-02' }],
      rukkud_an_skyrslu: [{ site_id: 11, nafn: 'Staður 1', heimilisfang: 'Prófunargata 1', felag: 'Prófunarfélag F' }],
      bundle_gloppur: [
        { base_id: 3, felag: 'Prófunarfélag B', kt: '1111111119', kind: 'uttekt', yr: 2026, stada: 'vantar_reikning' },
        { base_id: 4, felag: 'Prófunarfélag C', kt: '2222222229', kind: 'brunakerfi', yr: 2026, stada: 'vantar_skyrslu', invoice_num: '90002', n_invoice: 1 },
        { base_id: 9, felag: 'Prófunarfélag G', kt: '9999999999', kind: 'uttekt', yr: 2026, stada: 'reikn_payday' },
        { base_id: 10, felag: 'Prófunarfélag H', kt: '1010101010', kind: 'uttekt', yr: 2026, stada: 'klarad' },
      ],
    },
    adgangur: { starfsmadur: true },
  };
}

test('uppgjör: kortin fimm gefa raðir með nafni, kennitölu, ástæðu og réttum tengli', () => {
  const s = svarMedListum();
  const a = VL.uppgjor('amber_felog', s, 1);
  assert.strictEqual(a.stada, 'ok');
  assert.strictEqual(a.radir.length, 1);
  assert.strictEqual(a.radir[0].nafn, 'Prófunarfélag A');
  assert.strictEqual(a.radir[0].kt, '123456-7890');
  assert.match(a.radir[0].astaeda, /5 tæki, síðast 2\.2\.2026/);
  assert.deepStrictEqual(a.radir[0].tengill, { tegund: 'base', id: 1, texti: 'Opna', lysing: 'Opna Kúnna-yfirlit félagsins', url: 'customer.html?base=1' });
  assert.strictEqual(a.athugasemd, '');
  assert.strictEqual(a.tomt, '');

  const r = VL.uppgjor('rukkud_an_skyrslu', s, 1);
  assert.strictEqual(r.radir[0].kt, '', 'sýnin á enga kennitölu fyrir staði — hún er ekki fundin upp');
  assert.strictEqual(r.radir[0].auka, 'Prófunargata 1 · Félag: Prófunarfélag F');
  assert.strictEqual(r.radir[0].tengill.tegund, 'stadur');
  assert.match(r.radir[0].tengill.lysing, /fyrirtækjaprófíl staðarins í Slökkvitæki/);
  assert.strictEqual(r.radir[0].tengill.url, 'https://slokkvitaeki.netlify.app/#company/11');

  const vantarRei = VL.uppgjor('bundle_reikn_vantar', s, 1);
  assert.deepStrictEqual(vantarRei.radir.map((x) => x.nafn), ['Prófunarfélag B'], 'aðeins vantar_reikning, ekki hin pörin');
  assert.match(vantarRei.radir[0].astaeda, /^Úttekt 2026: skýrsla er til en enginn reikningur/);
  const vantarSky = VL.uppgjor('bundle_skyrsla_vantar', s, 1);
  assert.deepStrictEqual(vantarSky.radir.map((x) => x.nafn), ['Prófunarfélag C']);
  assert.match(vantarSky.radir[0].astaeda, /reikningur nr\. 90002 er til en engin skýrsla/);
  assert.strictEqual(vantarSky.samantekt, '1 brunakerfi');
});

test('uppgjör: Gleymd félög — listi fyrir innskráðan, „innskráning" fyrir óinnskráðan, villa þegar lesturinn brást', () => {
  const med = svarMedListum();
  med.listar.gleymd = VL.gleymd([{ base_id: 20, nafn: 'Prófunarfélag Þ', kennitala: '2020202029', skyrslur: 2, samningar: 0, nyjasta_ar: 2026, lifandi_stadir: 0 }]);
  const ok = VL.uppgjor('gleymd_felog', med, 1);
  assert.strictEqual(ok.stada, 'ok');
  assert.strictEqual(ok.radir[0].kt, '202020-2029');
  assert.match(ok.radir[0].astaeda, /2 skýrslur/);
  assert.match(ok.samantekt, /1 með skjal frá 2026 · 1 með skýrslur · 0 aðeins samningar · 1 án nokkurs staðar/);

  const anon = svarMedListum();            // listinn sleppt
  anon.adgangur = { starfsmadur: false, villa: 401 };
  assert.deepStrictEqual(VL.uppgjor('gleymd_felog', anon, 124), { stada: 'innskraning' });
  anon.adgangur = { starfsmadur: false };  // villa vantar → samt innskráning
  assert.strictEqual(VL.uppgjor('gleymd_felog', anon, 124).stada, 'innskraning');

  const hik = svarMedListum();
  hik.adgangur = { starfsmadur: false, villa: 502 };
  const h = VL.uppgjor('gleymd_felog', hik, 124);
  assert.strictEqual(h.stada, 'villa', 'innskráningarþjónusta hæg er ekki „Innskráning þarf"');
  assert.match(h.texti, /staðfesta innskráninguna/);

  const bilun = svarMedListum();
  bilun.villur = { gleymd: 'lestur á v_service_gaps mistókst' };
  const b = VL.uppgjor('gleymd_felog', bilun, 124);
  assert.strictEqual(b.stada, 'villa');
  assert.match(b.texti, /v_service_gaps/);

  const gamalt = svarMedListum();          // þjónn án adgangur-reitsins (eldri útgáfa): hvorki innskráning né listi
  delete gamalt.adgangur;
  assert.strictEqual(VL.uppgjor('gleymd_felog', gamalt, 124).stada, 'villa');
});

test('uppgjör: tómt svar, vantandi listi og misræmi eru sögð upphátt — aldrei tómur listi sem „0"', () => {
  assert.strictEqual(VL.uppgjor('amber_felog', null, 44).stada, 'villa');
  assert.strictEqual(VL.uppgjor('amber_felog', 'rusl', 44).stada, 'villa');
  assert.strictEqual(VL.uppgjor('ekki_til', svarMedListum(), 1).stada, 'villa');
  const ekkiListi = svarMedListum(); delete ekkiListi.listar.amber;
  const v = VL.uppgjor('amber_felog', ekkiListi, 44);
  assert.strictEqual(v.stada, 'villa');
  assert.match(v.texti, /kom ekki með svarinu/);

  const tomt = svarMedListum(); tomt.listar.amber = [];
  const medTolu = VL.uppgjor('amber_felog', tomt, 44);
  assert.strictEqual(medTolu.stada, 'ok');
  assert.deepStrictEqual(medTolu.radir, []);
  assert.match(medTolu.tomt, /kom tómur þótt kortið sýni 44/);
  assert.match(medTolu.athugasemd, /Talan á kortinu er 44 en listinn sýnir 0/);
  const raunverulegtNull = VL.uppgjor('amber_felog', tomt, 0);
  assert.strictEqual(raunverulegtNull.tomt, 'Ekkert eftir á þessu skotmarki.');
  assert.strictEqual(raunverulegtNull.athugasemd, '');

  const misraemi = VL.uppgjor('amber_felog', svarMedListum(), 45);
  assert.strictEqual(misraemi.stada, 'ok');
  assert.match(misraemi.athugasemd, /Talan á kortinu er 45 en listinn sýnir 1/);
});

test('röð án nafns fær merki með númeri í stað tómrar línu; röng gildi í lista brjóta ekkert', () => {
  const s = svarMedListum();
  s.listar.amber = [{ base_id: 42, nafn: null, kennitala: null, taeki_skodud: 1, sidasta_skodun: null }, null, 'x'];
  const u = VL.uppgjor('amber_felog', s, 1);
  assert.strictEqual(u.radir.length, 1);
  assert.strictEqual(u.radir[0].nafn, '(nafn vantar · nr. 42)');
  assert.strictEqual(u.radir[0].kt, '');
  assert.strictEqual(VL.tengillBase(null), null);
  assert.strictEqual(VL.tengillStadur('abc'), null);
});

test('eining í fyrirsögn í réttri tölu: 1 par, 2 pör, 21 par, 11 pör; tómur listi ber enga samantekt', () => {
  const k = VL.KORT.bundle_skyrsla_vantar;
  assert.strictEqual(VL.einingTexti(1, k), 'par');
  assert.strictEqual(VL.einingTexti(2, k), 'pör');
  assert.strictEqual(VL.einingTexti(11, k), 'pör');
  assert.strictEqual(VL.einingTexti(21, k), 'par');
  const s = svarMedListum();
  assert.strictEqual(VL.uppgjor('bundle_skyrsla_vantar', s, 1).eining, 'par');
  assert.strictEqual(VL.uppgjor('bundle_reikn_vantar', s, 1).eining, 'par');
  const tomt = svarMedListum(); tomt.listar.amber = [];
  assert.strictEqual(VL.uppgjor('amber_felog', tomt, 0).samantekt, '', 'engin samantekt úr engu');
});

test('kortin sem eiga lista eru nákvæmlega fimm, og aðeins Gleymd félög krefst innskráningar', () => {
  assert.deepStrictEqual(Object.keys(VL.KORT).sort(),
    ['amber_felog', 'bundle_reikn_vantar', 'bundle_skyrsla_vantar', 'gleymd_felog', 'rukkud_an_skyrslu']);
  const krefst = Object.keys(VL.KORT).filter((k) => VL.KORT[k].krefstInnskraningar);
  assert.deepStrictEqual(krefst, ['gleymd_felog']);
});
