'use strict';
/* Prentskjölin þrjú í nýja skjalaútlitinu (30.12.2026): Tímaskýrsla til prentunar (printTimabok), Vinnuskjal (printVinnuskjal) og
   Verðskrá — uppgjör gataverka (printGataDoc). Þau opnast í prentglugga, eru ekki vistuð. Nýja skjalið verður að bera hverja línu og
   tölu sem gamla ber, í sömu röð og með sama gluggatitli (vafrinn leggur hann til sem skráarheiti); bregðist nýja útlitið prentast
   gamla skjalið óbreytt og aðeins EINN gluggi opnast. Öll gögn eru tilbúin. */
const test = require('node:test');
const assert = require('node:assert');
const H = require('./_skjalasnid-hjalp.js');

const FOLL = ['escapeHtml', 'escapeAttr', 'tbkSavedYf', 'snidBhCss', 'snidPrenta', 'snidTimabokPrentSida', 'snidVinnuskjalSida', 'snidGataUppgjorSida', 'printTimabok', 'printVinnuskjal'];
const NAFN = 'Dæmiturninn — 3. hæð', MAN = '2026-11';

// printGataDoc er innra fall í renderGerdReikninga: sótt úr skránni óbreytt ásamt talnasniðinu og mánaðarheitinu sem það notar.
const innra = (() => {
  const a = H.src.indexOf('  function printGataDoc('), b = H.src.indexOf('\n  }', a);
  const lina = (re) => { const m = re.exec(H.src); assert.ok(m, 'fannst ekki í hubbnum: ' + re); return m[0]; };
  assert.ok(a > 0 && b > a, 'printGataDoc fannst ekki í hubbnum');
  return [lina(/const fmt = n => \{ const v = Math\.round[^\n]*/), lina(/const MNAMES = \[[^\n]*/), lina(/const monthLabel = ym => [^\n]*/), H.src.slice(a, b + 4)].join('\n');
})();

// Keyrir prentfall í gervivafra og skilar því sem var skrifað í prentgluggann.
async function keyra(nafn, args, o) {
  o = o || {};
  const { c, villur } = H.samhengi({ foll: FOLL, gamalt: o.gamalt, snid: o.snid });
  const gluggar = [], vidvaranir = [];
  c.window.open = () => { if (o.lokad) { gluggar.push(null); return null; } const g = { skrifad: [], lokad: 0 }; g.document = { write: (t) => g.skrifad.push(t), close: () => g.lokad++ }; gluggar.push(g); return g; };
  c.alert = (t) => vidvaranir.push(t);
  c.localStorage = { getItem: () => null };
  if (o.vistad) c.state.ui.timabok_edits = { [NAFN + '|' + MAN]: { yfirvinna: o.vistad } };
  if (o.kastar) c[o.kastar] = () => { throw new Error('smíðin brást (próf)'); };
  require('vm').runInContext(innra, c);
  await require('vm').runInContext(nafn, c)(...args);
  const g = gluggar.filter(Boolean)[0];
  return { html: g ? g.skrifad.join('') : '', gluggar, vidvaranir, villur, g };
}
const nytt = (html) => /class="sida/.test(html) && !/Times New Roman/.test(html);
const gamalt = (html) => /Times New Roman/.test(html) && !/class="sida/.test(html);
const titill = (html) => H.afkoda((/<title>([\s\S]*?)<\/title>/.exec(html) || [])[1] || '');
// Töflur skjals: [[reitir án auðra], …] á hverja töflu, í skjalaröð
const toflur = (html) => [...String(html).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').matchAll(/<table[^>]*>([\s\S]*?)<\/table>/g)].map((m) => H.trRadir('<body>' + m[1]).map((r) => r.reitir.filter(Boolean)).filter((r) => r.length));
const lag = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const lagTafla = (t) => t.map((r) => r.map(lag));

// ───────────── 1 · Tímaskýrsla til prentunar ─────────────
const TIM = {
  stutt: { rows: H.timar(3, 1), yf: { on: false, thr: 8 } },
  venjulegt: { rows: H.timar(8, 3), yf: { on: false, thr: 8 } },
  yfirvinna: { rows: H.timar(9, 4, true), yf: { on: true, thr: 8 } },
  yfirvinna75: { rows: H.timar(5, 2, true), yf: { on: true, thr: 7.5 } },
  langt: { rows: H.timar(30, 5, true), yf: { on: true, thr: 8 } },
  tomt: { rows: [], yf: { on: false, thr: 8 } },
  framandi: { rows: [{ date: '2026-11-03', employee: 'Žaneta <b>próf</b> & co', time_in: '07:30', time_out: '15:45', hours: 8.25 }, { date: '2026-11-03', employee: 'Anna', time_in: '', time_out: '', hours: 0 }], yf: { on: false, thr: 8 } },
};
for (const [nafn, t] of Object.entries(TIM)) {
  test('Tímaskýrsla til prentunar · ' + nafn + ': sömu línur, dagssamtölur og samantekt og í gamla skjalinu', async () => {
    const g = await keyra('printTimabok', [NAFN, MAN, t.rows, t.yf], { gamalt: true }), n = await keyra('printTimabok', [NAFN, MAN, t.rows, t.yf]);
    assert.ok(gamalt(g.html), 'neyðarrofinn gefur gamla skjalið');
    assert.ok(nytt(n.html), 'nýja skjalið er í skjalasniðinu');
    assert.strictEqual(titill(n.html), titill(g.html), 'gluggatitillinn (skráarheitið í prentglugganum) er óbreyttur');
    const tg = toflur(g.html), tn = toflur(n.html);
    assert.strictEqual(tn.length, 2, 'mæting og samantekt');
    assert.deepStrictEqual(lagTafla(tn[0]), lagTafla(tg[0]), 'mætingartaflan: haus, línur og dagssamtölur');
    assert.deepStrictEqual(lagTafla(tn[1]), lagTafla(tg[1]), 'samantekt á starfsmann');
    // samtalan undir töflunni: sömu heiti og sömu tölur
    const tot = H.an(((/<div class="tb-tot">([\s\S]*?)<\/div>/.exec(g.html) || [])[1] || '').replace(/&nbsp;/g, ' ')).split('·').map((x) => x.trim().split(': '));
    const gi = [...((/<div class="gi bh-gt"[^>]*>([\s\S]*?)<\/div><\/div>/.exec(n.html) || [])[1] + '</div>').matchAll(/<div><span>([\s\S]*?)<\/span><b>([\s\S]*?)<\/b><\/div>/g)].map((m) => [H.afkoda(m[1]), H.afkoda(m[2])]);
    assert.deepStrictEqual(gi, tot, 'samtölur: ' + JSON.stringify(tot));
    const sidan = H.an(n.html);
    for (const s of [NAFN, 'Tímaskýrsla', 'fylgiskjal með reikningi', 'Mæting starfsmanna', 'Samantekt á starfsmann']) assert.ok(sidan.includes(s), 'vantar „' + s + '“');
    const man = (/<div class="tb-ws">[\s\S]*? · ([^<·]*)<\/div>/.exec(g.html) || [])[1];
    assert.ok(man && n.html.includes('<div class="pi" data-d="' + man + '">'), 'mánuðurinn úr gamla hausnum (' + man + ') stendur í pillunni');
  });
}

test('Tímaskýrsla til prentunar: nýjast efst, dagsetning aðeins á fyrstu línu dagsins, yfirvinna úr vistuðu vali þegar hún er ekki gefin', async () => {
  const rows = H.timar(4, 2, true);
  const n = await keyra('printTimabok', [NAFN, MAN, rows, undefined], { vistad: { on: true, thr: 8 } });
  const t = toflur(n.html)[0];
  assert.deepStrictEqual(t[0].map(lag), ['dagsetning', 'starfsmaður', 'inn', 'út', 'dagvinna', 'yfirvinna', 'tímar'], 'yfirvinnudálkarnir koma úr vistaða valinu');
  const dags = t.map((r) => r[0]).filter((x) => /^\d\d\/\d\d\/\d{4}$/.test(x));
  assert.deepStrictEqual(dags, ['04/11/2026', '03/11/2026', '02/11/2026', '01/11/2026']);
  assert.strictEqual(t.filter((r) => /^Samtals \d\d\/\d\d\/\d{4}$/.test(r[0])).length, 4, 'ein samtala á dag');
  assert.ok(/<tr class="bh-ds">/.test(n.html), 'dagssamtalan er merkt');
  const an = await keyra('printTimabok', [NAFN, MAN, rows, undefined]);
  assert.strictEqual(toflur(an.html)[0][0].length, 5, 'án vistaðs vals er engin yfirvinna sýnd');
});

// ───────────── 2 · Vinnuskjal ─────────────
// Efnislistinn kemur sem HTML úr forskoðun ritilsins (#gr-doc). Sama lögun og renderGerdReikninga skrifar; prófið neðst gætir þess.
const kr = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' kr.';
function efnisHtml(o) {
  o = o || {};
  const row = (l, p, m, t) => `<tr><td class="l">${l}</td><td class="p">${p != null ? kr(p) : ''}</td><td class="m">${m}</td><td class="t">${kr(t)}</td></tr>`;
  const efni = (o.efni || [['Akrýlkítti 310 ml', 1450, '12', 17400], ['Steinull 50 mm &amp; band', 3900, '2.50', 9750]]).map((m) => row(...m)).join('');
  const kaupi = o.kaupi === false ? '' : '<div class="gr-doc-cust">Dæmi verktakar ehf.<br>kt. 000000-0000<br>Dæmigata 9, 000 Dæmibær<br>Tilvísun: 0000</div>';
  return `
        <div class="gr-doc-top">
          <img src="data:image/png;base64,AAAA" class="gr-doc-logo" alt="">
          <div class="gr-doc-sub">Verðskrá / tilboð</div>
        </div>
        <div class="gr-doc-meta"><div>${o.dags || '01/11/2026 til 30/11/2026'}</div><div class="gr-doc-ws">${o.ws || 'Dæmiturninn — 3. hæð'}</div>${kaupi}${o.vegna ? '<div class="gr-doc-vegna"><b>Vegna:</b> ' + o.vegna + '</div>' : ''}</div>
        <table class="gr-efni">
          <thead><tr><td></td><td class="p">Án vsk</td><td class="m">Magn</td><td class="t">Samtals</td></tr></thead>
          <tbody>
            ${row('Dagvinna', 9800, '64,00', 627200)}
            ${o.yfirvinna ? row('Yfirvinna', 13500, '7,50', 101250) : ''}
            <tr class="sec"><td colspan="4">Akstur</td></tr>
            ${row('Ekinn km.', 210, 46, 9660)}
            <tr class="sec"><td colspan="4">Efni</td></tr>${efni}
            <tr class="sec"><td colspan="4">Aukagjöld</td></tr>
            ${row('Smáhlutagjald = hanskar, þurrkur o.fl.', 320, '64,00', 20480)}
            ${o.afslattur ? '<tr><td class="l">Afsláttur (7.5%)</td><td class="p"></td><td class="m"></td><td class="t">−51.337 kr.</td></tr>' : ''}
            <tr class="sub"><td colspan="3">Samtals án vsk</td><td class="t">684.490 kr.</td></tr>
            <tr class="sub"><td colspan="3">Vsk (24%)</td><td class="t">164.278 kr.</td></tr>
            <tr class="grand"><td colspan="3">Samtals með vsk${o.fast ? ' <span style="font-size:10px;background:var(--warn-bg);color:var(--warn);padding:1px 5px;border-radius:3px;font-weight:normal">fast verð</span>' : ''}</td><td class="t">848.768 kr.</td></tr>
          </tbody>
        </table>
        `;
}
const VIN = {
  stutt: { efni: efnisHtml(), rows: H.timar(3, 1), yf: { on: false, thr: 8 } },
  venjulegt: { efni: efnisHtml({ yfirvinna: true, vegna: 'Brunaþéttingar í kjallara' }), rows: H.timar(8, 3, true), yf: { on: true, thr: 8 } },
  'fast verð og afsláttur': { efni: efnisHtml({ fast: true, afslattur: true, kaupi: false, dags: 'Nóvember 2026' }), rows: H.timar(12, 2), yf: { on: false, thr: 8 } },
  'tveir dálkar': { efni: efnisHtml(), rows: H.timar(20, 2, true), yf: { on: true, thr: 8 } },
  langt: { efni: efnisHtml({ efni: Array.from({ length: 30 }, (_, i) => ['Efnisliður ' + (i + 1), 1000 + i * 37, String(i + 1), (1000 + i * 37) * (i + 1)]) }), rows: H.timar(30, 5, true), yf: { on: true, thr: 8 } },
  'engir tímar': { efni: efnisHtml(), rows: [], yf: undefined },
};
// Tímatöflurnar (gamla: table.vs-t í 1–3 dálkum · nýja: table.bh-vt) lagðar saman í eina línuröð
const timalinur = (html, kl) => [...html.matchAll(new RegExp('<table class="[^"]*\\b' + kl + '\\b[^"]*"[^>]*>([\\s\\S]*?)</table>', 'g'))].map((m) => H.trRadir('<body>' + m[1]).map((r) => r.reitir.filter(Boolean)).filter((r) => r.length));
for (const [nafn, t] of Object.entries(VIN)) {
  test('Vinnuskjal · ' + nafn + ': sami efnislisti, sömu tímalínur og sömu samtölur og í gamla skjalinu', async () => {
    const g = await keyra('printVinnuskjal', [NAFN, MAN, t.efni, t.rows, t.yf], { gamalt: true }), n = await keyra('printVinnuskjal', [NAFN, MAN, t.efni, t.rows, t.yf]);
    assert.ok(gamalt(g.html) && nytt(n.html));
    assert.strictEqual(titill(n.html), titill(g.html), 'gluggatitillinn er óbreyttur');
    // efnislistinn: hver lína (heiti · án vsk · magn · samtals) og hver kaflafyrirsögn, í sömu röð
    const efG = toflur(g.html)[0], efN = toflur(n.html)[0];
    const linurG = efG.slice(1).filter((r) => !/^(Samtals án vsk|Vsk \(|Samtals með vsk)/.test(r[0]));
    assert.deepStrictEqual(efN.slice(1), linurG, 'línur efnislistans');
    assert.deepStrictEqual(efN[0].slice(-3).map(lag), efG[0].map(lag), 'dálkaheitin');
    const samtG = efG.filter((r) => /^(Samtals án vsk|Vsk \(|Samtals með vsk)/.test(r[0])).map((r) => [r[0].replace(/ fast verð$/, ' (fast verð)'), r[1]]);
    assert.deepStrictEqual(H.saRadir(n.html), samtG, 'samtölur efnislistans');
    // hausinn: tímabil, verkstaður og verkkaupi
    const sidan = H.an(n.html), gamla = H.an(g.html);
    for (const s of ['Vinnuskjal — efnislisti og tímaskýrsla', 'Dæmiturninn — 3. hæð']) assert.ok(sidan.includes(s), 'vantar „' + s + '“');
    const dags = H.afkoda((/<div class="gr-doc-meta"><div>([\s\S]*?)<\/div>/.exec(t.efni))[1]);
    assert.ok(n.html.includes('data-d="' + dags + '"'), 'tímabilið stendur í pillunni');
    for (const s of ['Dæmi verktakar ehf.', 'kt. 000000-0000', 'Dæmigata 9, 000 Dæmibær', 'Tilvísun: 0000', 'Vegna: Brunaþéttingar í kjallara']) assert.strictEqual(sidan.includes(s), gamla.includes(s), '„' + s + '“ stendur þar sem það stóð');
    // tímaskýrslan
    if (!t.rows.length) {
      assert.ok(sidan.includes('Engar tímafærslur skráðar fyrir ' + H.an(g.html).split('Engar tímafærslur skráðar fyrir ')[1].split('.')[0] + '.'), 'sama setning þegar engir tímar eru');
      assert.strictEqual(timalinur(n.html, 'bh-vt').length, 0);
      return;
    }
    const tg = timalinur(g.html, 'vs-t'), tn = timalinur(n.html, 'bh-vt');
    // Dagsetningin stendur á fyrstu línu hvers dags og efst í hverjum dálki; dálkaskiptin eru ekki þau sömu, svo hún er fyllt niður áður en borið er saman.
    const fylla = (radir) => { let d = ''; return radir.map((r) => (/^\d\d\/\d\d\/\d{4}$/.test(r[0]) ? ((d = r[0]), r) : [d].concat(r))); };
    assert.deepStrictEqual(fylla(tn.flatMap((x) => x.slice(1))), fylla(tg.flatMap((x) => x.slice(1))), 'tímalínur í tímaröð');
    for (const x of tn) assert.ok(/^\d\d\/\d\d\/\d{4}$/.test(x[1][0]), 'dagsetning efst í hverjum dálki');
    for (const x of tn) assert.deepStrictEqual(x[0].map(lag), tg[0][0].map(lag), 'haus hverrar tímatöflu');
    assert.deepStrictEqual(lagTafla(timalinur(n.html, 'bh-ve')[0]), lagTafla(timalinur(g.html, 'vs-emp')[0]), 'samantekt á starfsmann');
    const tot = H.an((/<div class="vs-tot">([\s\S]*?)<\/div>/.exec(g.html))[1]);
    const vs = [...(/<div class="bh-vs">([\s\S]*?)<\/div><\/div>/.exec(n.html)[1] + '</div>').matchAll(/<div><span>([\s\S]*?)<\/span><b>([\s\S]*?)<\/b><\/div>/g)].map((m) => H.afkoda(m[1]) + ' ' + H.afkoda(m[2])).join(' · ');
    assert.strictEqual(vs, tot, 'samtala tímanna');
  });
}

test('Vinnuskjal: stuttur tímalisti er ein tafla, langur fer í tvo dálka og mjög langur í fleiri en eitt kort', async () => {
  const fj = async (n) => { const r = await keyra('printVinnuskjal', [NAFN, MAN, efnisHtml(), H.timar(n, 1), { on: false, thr: 8 }]); return { toflur: timalinur(r.html, 'bh-vt').length, kort: (r.html.match(/Tímaskýrsla — mæting starfsmanna/g) || []).length }; };
  assert.deepStrictEqual(await fj(10), { toflur: 1, kort: 1 });
  assert.deepStrictEqual(await fj(10), { toflur: 1, kort: 1 }, '10 línur: ein tafla');
  assert.deepStrictEqual(await fj(11), { toflur: 2, kort: 1 }, 'yfir 10 línur: tveir dálkar, svo skjalið rúmist á einu blaði með löngum efnislista (Agnar 02.09.2026)');
  assert.deepStrictEqual(await fj(30), { toflur: 2, kort: 1 });
  const stort = await keyra('printVinnuskjal', [NAFN, MAN, efnisHtml(), H.timar(30, 5), { on: false, thr: 8 }]);
  assert.ok(timalinur(stort.html, 'bh-vt').length >= 4 && (stort.html.match(/Tímaskýrsla — mæting starfsmanna/g) || []).length >= 2, '150 línur skiptast á kort svo þær komist á síður');
});

test('Vinnuskjal: efnislisti sem ekki tekst að lesa úr forskoðuninni → gamla skjalið prentast og bilunin er skráð', async () => {
  for (const efni of ['', '<div>eitthvað allt annað</div>', efnisHtml().replace('<tr class="grand">', '<tr class="annad">')]) {
    const r = await keyra('printVinnuskjal', [NAFN, MAN, efni, H.timar(3, 1), { on: false, thr: 8 }]);
    assert.ok(gamalt(r.html), 'gamla skjalið');
    assert.strictEqual(r.gluggar.length, 1, 'einn gluggi');
    assert.ok(r.villur.length === 1 && /^skjalasnid_pdf_brast: Vinnuskjal/.test(r.villur[0][0]), JSON.stringify(r.villur));
  }
});

test('Vinnuskjal: forskoðun ritilsins er enn í þeirri lögun sem lesið er úr', () => {
  for (const s of ['<div class="gr-doc-meta"><div>', '<div class="gr-doc-ws">', '<div class="gr-doc-cust">', '<div class="gr-doc-vegna"><b>Vegna:</b> ', '<table class="gr-efni">',
    '<thead><tr><td></td><td class="p">Án vsk</td><td class="m">Magn</td><td class="t">Samtals</td></tr></thead>', '<tr><td class="l">${escapeHtml(l)}</td><td class="p">', '<tr class="sec"><td colspan="4">Efni</td></tr>',
    '<tr class="sub"><td colspan="3">Samtals án vsk</td><td class="t">', '<tr class="grand"><td colspan="3">Samtals með vsk']) assert.ok(H.src.includes(s), 'forskoðunin skrifar ekki lengur: ' + s);
});

// ───────────── 3 · Verðskrá — uppgjör (gataverk) ─────────────
const got = (n) => Array.from({ length: n }, (_, i) => ({ size_label: String(i * 30).padStart(3, '0') + '-' + String(i * 30 + 29).padStart(3, '0') + ' mm', stakar: (i * 7) % 23, rate_an_vsk: 2000 + i * 650, m_vsk: Math.round(((i * 7) % 23) * (2000 + i * 650) * 1.24) }));
const kragi = [40, 55, 75, 110].map((s, i) => ({ size_mm: s, size_label: s + 'mm', rate_an_vsk: 5100 + i * 1300 })), bordi = [40, 75, 160].map((s, i) => ({ size_mm: s, size_label: s + 'mm', rate_an_vsk: 2900 + i * 1700 }));
function gata(nGot, bond) {
  const holes = got(nGot), lines = bond ? [{ band_cat: 'kragi', size_mm: 40, qty: 3 }, { band_cat: 'kragi', size_mm: 110, qty: 1 }, { band_cat: 'bordi', size_mm: 75, qty: 12 }] : [];
  const h = holes.reduce((a, x) => a + x.m_vsk, 0), b = Math.round(lines.reduce((a, l) => a + l.qty * (l.band_cat === 'kragi' ? kragi : bordi).find((r) => r.size_mm === l.size_mm).rate_an_vsk * 1.24, 0));
  return ['Dæmireitur, hús 4', MAN, holes, { holes_m_vsk: h }, { lines, bands_m_vsk: b, total_m_vsk: h + b }, kragi, bordi];
}
const GAT = { 'göt og bönd': gata(7, true), 'aðeins göt': gata(5, false), 'mjög langt': gata(60, true), 'engin göt': gata(0, false) };
for (const [nafn, args] of Object.entries(GAT)) {
  test('Verðskrá — uppgjör · ' + nafn + ': sömu töflur, sömu tölur og sama samtala og í gamla skjalinu', async () => {
    const g = await keyra('printGataDoc', args, { gamalt: true }), n = await keyra('printGataDoc', args);
    assert.ok(gamalt(g.html) && nytt(n.html));
    assert.strictEqual(titill(n.html), titill(g.html), 'gluggatitillinn er óbreyttur');
    const tg = toflur(g.html), tn = toflur(n.html), bond = args[4].bands_m_vsk > 0;
    // gamla: göt (með „Göt samtals" neðst), [kragi], [borði], [bönd samtals] · nýja: göt (með samtölu), [kragi], [borði]; samtölurnar í kassa
    assert.deepStrictEqual(lagTafla(tn[0]), lagTafla(tg[0]), 'gatataflan með samtölu');
    if (bond) { assert.deepStrictEqual(lagTafla(tn[1]), lagTafla(tg[1]), 'eldvarnarkragi'); assert.deepStrictEqual(lagTafla(tn[2]), lagTafla(tg[2]), 'borði / band'); }
    assert.strictEqual(tn.length, bond ? 3 : 1);
    const vaent = (bond ? [tg[3][0]] : []).concat([['Samtals m.vsk', H.an((/<div class="gd-grand"><span>Samtals m\.vsk<\/span><span>([\s\S]*?)<\/span>/.exec(g.html))[1])]]);
    assert.deepStrictEqual(H.saRadir(n.html), vaent, 'samtölukassinn');
    const sidan = H.an(n.html);
    for (const s of ['Verðskrá — uppgjör', 'Dæmireitur, hús 4', 'Brunahólf ehf', 'kláraðir verkþættir', 'Brunalokanir (göt)'].concat(bond ? ['Eldvarnarkragi', 'Eldvarnar borði / band / háþenslukítti'] : [])) assert.ok(sidan.includes(s), 'vantar „' + s + '“');
    assert.strictEqual(sidan.includes('Eldvarnarkragi'), H.an(g.html).includes('Eldvarnarkragi'));
    assert.ok(n.html.includes('data-d="nóv. 2026"'), 'mánuðurinn stendur í pillunni eins og í gamla hausnum');
  });
}

// ───────────── 4 · Prentglugginn og varaleiðin ─────────────
const SKJOL = [['printTimabok', [NAFN, MAN, H.timar(3, 2), { on: false, thr: 8 }], 'snidTimabokPrentSida', 'Tímaskýrsla til prentunar'],
  ['printVinnuskjal', [NAFN, MAN, efnisHtml(), H.timar(3, 2), { on: false, thr: 8 }], 'snidVinnuskjalSida', 'Vinnuskjal'],
  ['printGataDoc', gata(4, true), 'snidGataUppgjorSida', 'Verðskrá — uppgjör']];
for (const [fn, args, sida, hvad] of SKJOL) {
  test(fn + ': skjalið er skrifað einu sinni í einn glugga, raðar sér á síður og prentar þegar letrið er komið', async () => {
    const r = await keyra(fn, args);
    assert.strictEqual(r.gluggar.length, 1); assert.strictEqual(r.g.skrifad.length, 1); assert.strictEqual(r.g.lokad, 1, 'document.close()');
    assert.ok(/^<!DOCTYPE html><html lang="is">/.test(r.html) && /<\/body><\/html>$/.test(r.html));
    assert.strictEqual((r.html.match(/window\.print\(\)/g) || []).length, 1, 'prentað á einum stað');
    assert.ok(r.html.includes('<img src="data:image/'), 'merkið er innfellt');
    assert.strictEqual(r.villur.length, 0);
  });
  test(fn + ' · varaleiðin: snið vantar · neyðarrofi · smíðin kastar → gamla skjalið, einn gluggi', async () => {
    for (const [hvada, o] of [['snið vantar', { snid: false }], ['neyðarrofi', { gamalt: true }], ['smíðin kastar', { kastar: sida }]]) {
      const r = await keyra(fn, args, o);
      assert.ok(gamalt(r.html), hvada + ': gamla skjalið');
      assert.strictEqual(r.gluggar.length, 1, hvada + ': einn gluggi');
      assert.strictEqual(r.villur.length, hvada === 'smíðin kastar' ? 1 : 0, hvada + ': ' + JSON.stringify(r.villur));
      if (hvada === 'smíðin kastar') assert.strictEqual(r.villur[0][0], 'skjalasnid_pdf_brast: ' + hvad);
    }
  });
  test(fn + ': lokaður sprettigluggi → sama viðvörun og áður, einu sinni, og engin önnur tilraun', async () => {
    const r = await keyra(fn, args, { lokad: true });
    assert.deepStrictEqual(r.vidvaranir, ['Leyfðu sprettiglugga til að prenta.']);
    assert.strictEqual(r.gluggar.length, 1);
    assert.strictEqual(r.villur.length, 0, 'lokaður gluggi er ekki útlitsbilun');
  });
}

// Prentskriftan sjálf (síðasta skriftan í skjalinu) keyrð í gervivafra með gerviklukku: hvenær er prentað?
async function prentskrifta(o) {
  o = o || {};
  const r = await keyra('printTimabok', [NAFN, MAN, H.timar(3, 2), { on: false, thr: 8 }]);
  const skr = [...r.html.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1];
  let nu = 0, prentad = 0; const timar = [], hlustarar = [], letur = [];
  const c = require('vm').createContext({ window: { print: () => { prentad++; } }, addEventListener: (g, f) => hlustarar.push([g, f]), setTimeout: (f, ms) => { timar.push({ a: nu + (ms || 0), f }); },
    document: { readyState: o.readyState || 'loading', fonts: { load: (l) => { letur.push(l); if (o.leturKastar) throw new Error('letur'); return o.leturHangir ? new Promise(() => {}) : Promise.resolve([]); } } } });
  require('vm').runInContext(skr, c);
  const orverk = async () => { for (let i = 0; i < 5; i++) await new Promise((res) => setImmediate(res)); };
  const lida = async (til) => { for (;;) { await orverk(); const i = timar.findIndex((x) => x.a <= til); if (i < 0) break; const [x] = timar.splice(i, 1); nu = Math.max(nu, x.a); x.f(); } nu = til; await orverk(); };
  const load = async () => { hlustarar.filter((h) => h[0] === 'load').forEach((h) => h[1]()); await orverk(); };
  return { lida, load, letur, prentad: () => prentad };
}

test('prentskriftan: prentar þegar síðan er hlaðin og letrið komið, og aðeins einu sinni', async () => {
  const s = await prentskrifta();
  await s.lida(1000); assert.strictEqual(s.prentad(), 0, 'ekki prentað áður en síðan er hlaðin');
  await s.load(); assert.strictEqual(s.letur.length, 4, 'fjórar þykktir Poppins sóttar');
  assert.ok(s.letur.every((l) => / 12px Poppins$/.test(l)), JSON.stringify(s.letur));
  await s.lida(1100); assert.strictEqual(s.prentad(), 0, 'röðun síðna fær andrými eftir að letrið kom');
  await s.lida(1400); assert.strictEqual(s.prentad(), 1);
  await s.lida(60000); assert.strictEqual(s.prentad(), 1, 'varatímarnir prenta ekki aftur');
});

test('prentskriftan: prentun stoppar aldrei á letrinu (load kemur ekki · letrið hangir · leturkall kastar · síðan var þegar hlaðin)', async () => {
  // Leturskráin er sótt af netinu. Hangi sú beiðni kviknar load aldrei í prentglugganum: þá er samt prentað, með kerfisletri.
  const a = await prentskrifta();
  await a.lida(3900); assert.strictEqual(a.prentad(), 0);
  await a.lida(4500); assert.strictEqual(a.prentad(), 1, 'load kom aldrei: prentað eftir 4 sekúndur');
  const b = await prentskrifta({ leturHangir: true });
  await b.load(); await b.lida(3000); assert.strictEqual(b.prentad(), 0);
  await b.lida(4500); assert.strictEqual(b.prentad(), 1, 'letrið hangir: prentað eftir 4 sekúndur');
  const c = await prentskrifta({ leturKastar: true });
  await c.load(); await c.lida(500); assert.strictEqual(c.prentad(), 1, 'leturkall kastar: prentað strax');
  const d = await prentskrifta({ readyState: 'complete' });
  await d.lida(500); assert.strictEqual(d.prentad(), 1, 'síðan var þegar hlaðin: ekki beðið eftir load sem kemur ekki aftur');
});
