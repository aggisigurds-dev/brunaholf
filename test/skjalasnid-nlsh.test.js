'use strict';
/* Efnislisti · NLSH (mánaðaruppgjörið, liggjandi A4) í nýja skjalaútlitinu (30.12.2026).
   Nýja skjalið verður að bera hvern verklið, hvern dálk og hverja tölu sem gamli teiknarinn (drawNlshEfnislistiPage) ber, í sömu röð og
   með sama talnasniði, í báðum hömum (fyrri mánuðir aðeins heilar · stakar og heilar); lesarinn (_efnislisti-lestur.js, NLSH-greinin)
   verður að fá sömu línur úr því; vistunin er sama kallið á /api/pdf-store (aldrei yfirskrifað); og bregðist nýja útlitið tekur gamli
   teiknarinn við. Öll gögn eru tilbúin: heiti verkliða eru almenn lýsing á lögnum, verð og fjöldi eru tilbúin. */
const test = require('node:test');
const assert = require('node:assert');
const H = require('./_skjalasnid-hjalp.js');
const L = require('../netlify/functions/_efnislisti-lestur.js');

const FOLL = ['snidPdfVista', 'snidBhCss', 'snidNlshSida', 'nlshSkipting', 'drawNlshEfnislistiPage', 'buildAndSaveNlshEfnislistiPdf'];
const MAN = '2026-12', NAFN = 'Dæmispítalinn';
const MAN_IS = ['Janúar', 'Febrúar', 'Mars', 'Apríl', 'Maí', 'Júní', 'Júlí', 'Ágúst', 'September', 'Október', 'Nóvember', 'Desember'];
const manNafn = (ym) => { const [y, m] = String(ym).split('-'); return MAN_IS[+m - 1] + ' ' + String(y).slice(2); };   // eins og kallarinn í hubbnum sendir
const TILVIK = {
  'einn mánuður': { M: H.nlshLikan(1), o: { manNafn, baraHeilar: true } },
  'sex mánuðir · aðeins heilar': { M: H.nlshLikan(6), o: { manNafn, baraHeilar: true } },
  'sex mánuðir · stakar og heilar': { M: H.nlshLikan(6), o: { manNafn, baraHeilar: false } },
  'einn mánuður · stakar og heilar': { M: H.nlshLikan(1), o: { manNafn } },
  'þrettán mánuðir · aðeins heilar': { M: H.nlshLikan(13), o: { manNafn, baraHeilar: true } },
  'þrettán mánuðir · stakar og heilar': { M: H.nlshLikan(13), o: { manNafn } },
  'stórar tölur': { M: H.nlshLikan(6, { stort: true }), o: { manNafn, baraHeilar: true } },
  'stórar tölur · stakar og heilar': { M: H.nlshLikan(6, { stort: true }), o: { manNafn } },
  'engar lokanir í mánuðinum': { M: H.nlshLikan(4, { tomt: true }), o: { manNafn, baraHeilar: true } },
  'án mánaðarheitis (o vantar)': { M: H.nlshLikan(3), o: undefined },
};
const lag = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();

function badar(tilvik) {
  const { c } = H.samhengi({ foll: FOLL });
  const Doc = H.gerviJsPdf();
  const doc = new Doc({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  c.drawNlshEfnislistiPage(doc, MAN, tilvik.M, Object.assign({}, tilvik.o || {}, { logo: 'data:image/png;base64,AAAA' }));
  const S = c.skjalasnid();
  const html = S.skjal({ titill: 'Efnislisti', sidur: [c.snidNlshSida(S, MAN, tilvik.M, tilvik.o)], css: c.snidBhCss() });
  return { doc, html, c };
}

for (const [nafn, tilvik] of Object.entries(TILVIK)) {
  test('NLSH · ' + nafn + ': sömu verkliðir, dálkar og tölur og í gamla skjalinu, í sömu röð', () => {
    const { doc, html } = badar(tilvik);
    const nytt = lag(H.an(html));
    for (const t of H.gamlirTextar(doc)) assert.ok(nytt.includes(lag(t)), 'vantar í nýja skjalið: „' + t + '“');
    const T = H.toflur(html);
    assert.strictEqual(T.length, 1, 'ein tafla');
    const gomul = doc.toflur[0], linur = T[0].bolur;
    // verkliðirnir: hver lína gamla skjalsins reit fyrir reit, í sömu röð
    assert.deepStrictEqual(linur.filter((r) => !/^(s|a)$/.test(r.kl)).map((r) => r.reitir), gomul.body);
    // samtalslínan og skiptingin í göt og raufar
    assert.deepStrictEqual(linur.filter((r) => /^(s|a)$/.test(r.kl)).map((r) => r.reitir), gomul.foot);
    assert.deepStrictEqual(linur.filter((r) => /^(s|a)$/.test(r.kl)).map((r) => r.kl), ['s', 'a', 'a']);
    assert.deepStrictEqual(linur.slice(-3).map((r) => r.reitir[1]), ['Samtals Verk + Metrar', 'þar af göt (stk)', 'þar af raufar (m)'], 'samtölurnar standa neðst í töflunni');
    // hausinn: sömu dálkaheiti í sömu röð, línu fyrir línu
    assert.deepStrictEqual(T[0].haus.map(lag), gomul.head.flat().map(lag));
    assert.strictEqual((/<thead>([\s\S]*?)<\/thead>/.exec(html)[1].match(/<tr>/g) || []).length, gomul.head.length, 'jafnmargar hauslínur');
    // jafnmargir reitir í hverri línu og dálkarnir eru
    const n = gomul.body[0].length;
    assert.ok(linur.every((r) => r.reitir.length === n), 'hver lína ber ' + n + ' reiti');
    assert.strictEqual((/<colgroup>([\s\S]*?)<\/colgroup>/.exec(html)[1].match(/<col/g) || []).length, n, 'dálkabreidd fyrir hvern dálk');
    // samtölukassinn: sömu orð og tölur
    const med = doc.textar.find((t) => /^Upphæð í .* með vsk$/.test(t.t)), kr = doc.textar[doc.textar.indexOf(med) + 2].t, an = doc.textar[doc.textar.findIndex((t) => t.t === 'án vsk') + 1].t;
    assert.deepStrictEqual(H.saRadir(html), [['án vsk', an], [med.t, kr + ' kr']]);
  });
}

test('NLSH: haus, heiti, dagsetning og félagið; blaðið liggur', () => {
  const { html, doc } = badar(TILVIK['sex mánuðir · aðeins heilar']);
  assert.ok(html.includes('<div class="sida ls"'), 'langsnið');
  assert.ok(html.includes('<div class="pi" data-d="31/12/2026">'), 'síðasti dagur mánaðarins í pillunni');
  assert.ok(html.includes('<div class="eb">Landsspítalinn · 5.–6. hæð · Samtals kláraðir verkþættir per mánuð</div><h1>Nýi Landsspítalinn Hringbraut</h1>'));
  assert.ok(html.includes('<div class="th"><b>Brunahólf ehf</b>Uppgjör desember 2026</div>'));
  assert.ok(doc.textar.some((t) => t.t === 'Uppgjör desember 2026') && doc.textar.some((t) => t.t === '31/12/2026'), 'forsenda: sömu textar í gamla hausnum');
  assert.ok(html.includes('data-buid="0"'));
  assert.ok(!/Slökkvitæki/.test(H.an(html)));
  // febrúar: síðasti dagurinn er reiknaður eins og í gamla teiknaranum
  const { c } = H.samhengi({ foll: FOLL });
  const S = c.skjalasnid(), M = H.nlshLikan(2);
  assert.ok(S.skjal({ sidur: [c.snidNlshSida(S, '2027-02', M, { manNafn })] }).includes('data-d="28/02/2027"'));
});

test('NLSH: valinn mánuður, hópaskil og auðir reitir', () => {
  const { html } = badar(TILVIK['sex mánuðir · aðeins heilar']);
  assert.ok(/<th class="g nu" colspan="2">DESEMBER 26<\/th>/.test(html), 'valinn mánuður í haus, með heitinu sem kallarinn sendir');
  assert.ok(/<th class="g" colspan="5">HEILAR LOKANIR PER MÁNUÐ<\/th>/.test(html));
  const tr = [...html.matchAll(/<tr( class="hp")?><td class="l"><b>([^<]*)<\/b>/g)].map((m) => [m[2], !!m[1]]);
  assert.deepStrictEqual(tr.filter((x) => x[1]).map((x) => x[0]), ['1.1', '3.1'], 'þykk lína þar sem verkhópur skiptir (2.x · 1.x · 3.x)');
  assert.ok(html.includes('<td class="t">–</td>'), 'strik í auðum mánaðarreit');
  // stakar og heilar: þriggja lína haus og tveir dálkar á hvern fyrri mánuð
  const b = badar(TILVIK['sex mánuðir · stakar og heilar']).html;
  assert.ok(/<th class="g" colspan="10">LOKANIR PER MÁNUÐ<\/th>/.test(b) && /<th class="g nu" colspan="2" rowspan="2">DESEMBER 26<\/th>/.test(b));
  assert.ok(/<th class="su mi" colspan="2">Júl 26<\/th>/.test(b));
  // enginn fyrri mánuður: mánaðahópurinn hverfur, eins og í gamla skjalinu
  assert.ok(!/LOKANIR PER MÁNUÐ/.test(badar(TILVIK['einn mánuður']).html));
  // án manNafn stendur mánuðurinn eins og hann er skrifaður (sjálfgefið í gamla teiknaranum)
  assert.ok(/<th class="g nu" colspan="2" rowspan="2">2026-12<\/th>/.test(badar(TILVIK['án mánaðarheitis (o vantar)']).html));
});

test('NLSH: taflan kemst á blaðið þótt mánuðirnir séu margir (letur og dálkar minnka saman)', () => {
  const f = (t) => Number((/<table class="tf bh-nl" style="--f:([\d.]+)"/.exec(badar(TILVIK[t]).html) || [])[1]);
  assert.strictEqual(f('sex mánuðir · aðeins heilar'), 1, 'venjulegt uppgjör er í fullri stærð');
  assert.strictEqual(f('einn mánuður'), 1);
  for (const t of ['þrettán mánuðir · aðeins heilar', 'sex mánuðir · stakar og heilar', 'þrettán mánuðir · stakar og heilar']) assert.ok(f(t) < 1 && f(t) >= 0.5, t + ': --f = ' + f(t));
  // breiddirnar leggjast aldrei saman í meira en kortið rúmar (1041 px á liggjandi blaði) að frádregnu plássi heitisins
  for (const t of Object.keys(TILVIK)) {
    const h = badar(TILVIK[t]).html, br = [...(/<colgroup>([\s\S]*?)<\/colgroup>/.exec(h)[1]).matchAll(/<col(?: style="width:([\d.]+)px")?>/g)].map((m) => (m[1] ? Number(m[1]) : 0));
    assert.strictEqual(br.filter((x) => !x).length, 1, t + ': aðeins heitisdálkurinn er sveigjanlegur');
    assert.ok(br.reduce((a, x) => a + x, 0) <= 1041 - 195 * f(t), t + ': fastir dálkar ' + br.reduce((a, x) => a + x, 0) + ' px');
  }
  const { c } = H.samhengi({ foll: FOLL });
  assert.ok(/\.tf\.bh-nl/.test(c.snidBhCss()) && /var\(--f\)/.test(c.snidBhCss()));
});

test('NLSH: hver dálkur er nógu breiður fyrir breiðustu töluna í honum (stórar tölur renna ekki saman)', () => {
  // Mælt í Chromium 30.12.2026 (Poppins 10,5 px, jafnbreiðir tölustafir): tölustafur 6,1–6,25 px, punktur og komma 2,1–2,75 px.
  const breidd = (s) => [...s].reduce((a, k) => a + (/\d/.test(k) ? 6.25 : /[.,]/.test(k) ? 2.75 : 0), 0);
  for (const t of Object.keys(TILVIK)) {
    const h = badar(TILVIK[t]).html, f = Number(/style="--f:([\d.]+)"/.exec(h)[1]);
    const br = [...(/<colgroup>([\s\S]*?)<\/colgroup>/.exec(h)[1]).matchAll(/<col(?: style="width:([\d.]+)px")?>/g)].map((m) => (m[1] ? Number(m[1]) : 0));
    const radir = H.trRadir(/<tbody>([\s\S]*?)<\/tbody>/.exec(h)[1]);
    assert.ok(radir.length >= 14, t + ': raðir lesnar úr töflunni');
    for (const r of radir) r.reitir.forEach((reitur, i) => {
      if (i < 2 || !/\d/.test(reitur)) return;   // verknúmer og heiti eru ekki tölur
      assert.ok(br[i] / f >= breidd(reitur) + 8, t + ': dálkur ' + (i + 1) + ' er ' + (br[i] / f).toFixed(1) + ' px en „' + reitur + '“ þarf ' + (breidd(reitur) + 8).toFixed(1));
    });
  }
});

test('NLSH: lesarinn les sömu línur úr nýja skjalinu og því gamla, og þær stemma við upphæð mánaðarins', () => {
  for (const [nafn, tilvik] of Object.entries(TILVIK)) {
    const { doc, html } = badar(tilvik);
    const gamalt = L.lesaRadir(H.gamlarLesaraRadir(doc)), nytt = L.lesaRadir(H.lesaraRadir(html));
    assert.deepStrictEqual(nytt, gamalt, nafn);
    const an_vsk = Math.round(tilvik.M.T.um / 1.24);
    assert.deepStrictEqual(L.velja([nytt], an_vsk), L.velja([gamalt], an_vsk), nafn);
    if (tilvik.M.T.um > 0) {
      assert.strictEqual(nytt.length, tilvik.M.rows.filter((r) => r.um).length, nafn + ': ein lína á hvern verklið sem rukkast í mánuðinum');
      assert.strictEqual(L.velja([nytt], an_vsk).hvernig, 'með VSK', nafn);
    } else assert.deepStrictEqual(nytt, [], nafn);
  }
  // lesarinn þekkir skjalið á orðinu „verkþættir“ í yfirskriftinni
  assert.ok(H.lesaraRadir(badar(TILVIK['einn mánuður']).html).some(([, c]) => c.join(' ').includes('verkþættir')));
});

// ── vistunin ──
const M6 = H.nlshLikan(6), O = { manNafn, manLang: (x) => x, baraHeilar: true };
const VAENT = { fileName: 'Dæmispítalinn - Efnislisti - Desember 2026.pdf', worksite_name: NAFN, work_month: MAN, doc_type: 'efnislisti_pdf', overwrite: false };

test('NLSH vistað í nýja útlitinu: sama kall á /api/pdf-store og áður, aldrei yfirskrifað', async () => {
  const s = H.samhengi({ foll: FOLL });
  const svar = await s.c.buildAndSaveNlshEfnislistiPdf(NAFN, MAN, M6, O);
  assert.deepStrictEqual(s.kall.map((k) => k.body), [Object.assign({ fileName: VAENT.fileName, contentBase64: 'TllUVA==' }, VAENT)]);
  assert.deepStrictEqual(Object.keys(s.kall[0].body), ['fileName', 'contentBase64', 'worksite_name', 'work_month', 'doc_type', 'overwrite']);
  assert.strictEqual(s.kall[0].slod, '/api/pdf-store');
  assert.strictEqual(s.teljari.loadJsPdf, 0, 'gamli teiknarinn fer ekki af stað');
  assert.strictEqual(svar.webViewLink, 'https://daemi.test/skjal.pdf');
  assert.strictEqual(svar.downloadUrl, 'https://daemi.test/skjal.pdf');
  assert.ok(s.c.sidastaHtml.includes('<div class="sida ls"') && s.c.sidastaHtml.includes('DESEMBER 26'));
  assert.strictEqual((s.c.sidastaHtml.match(/<div class="sida/g) || []).length, 1);
  assert.strictEqual(s.c.sidustuOpts.hvad, 'Efnislisti NLSH');
  // o má vanta, eins og í gamla fallinu
  const u = H.samhengi({ foll: FOLL });
  await u.c.buildAndSaveNlshEfnislistiPdf(NAFN, MAN, M6);
  assert.strictEqual(u.kall.length, 1);
});

test('NLSH · varaleiðin: snið vantar · neyðarrofi · teikning kastar · tómt PDF → gamla liggjandi skjalið, sama kall', async () => {
  for (const [hvad, o, villur] of [['snið vantar', { snid: false }, 0], ['neyðarrofi', { gamalt: true }, 0], ['teikning kastar', { pdf: async () => { throw new Error('klippt'); } }, 1], ['tómt PDF', { pdf: async () => '' }, 1]]) {
    const s = H.samhengi(Object.assign({ foll: FOLL }, o));
    const svar = await s.c.buildAndSaveNlshEfnislistiPdf(NAFN, MAN, M6, O);
    assert.deepStrictEqual(s.kall.map((k) => k.body), [Object.assign({ fileName: VAENT.fileName, contentBase64: 'R0FNQUxU' }, VAENT)], hvad + ': eitt kall, gamla skjalið');
    assert.strictEqual(s.teljari.loadJsPdf, 1, hvad);
    assert.strictEqual(s.villur.length, villur, hvad + ': skráðar bilanir');
    assert.strictEqual(s.skjol[0].opts.orientation, 'landscape', hvad + ': gamla skjalið liggur');
    assert.ok(s.skjol[0].toflur.length === 1 && s.skjol[0].textar.some((t) => t.t === 'Nýi Landsspítalinn Hringbraut'), hvad + ': gamli teiknarinn teiknaði');
    assert.strictEqual(svar.webViewLink, 'https://daemi.test/skjal.pdf');
  }
  const t = H.samhengi({ foll: FOLL, pdf: async () => { throw new Error('klippt'); } });
  await t.c.buildAndSaveNlshEfnislistiPdf(NAFN, MAN, M6, O);
  assert.deepStrictEqual(t.villur, [['skjalasnid_pdf_brast: Efnislisti NLSH', 'klippt']]);
});

test('NLSH: villa í vistun kastar áfram og vistar ekki tvisvar', async () => {
  const s = H.samhengi({ foll: FOLL, svar: { ok: false, status: 500, error: 'geymsla full' } });
  await assert.rejects(() => s.c.buildAndSaveNlshEfnislistiPdf(NAFN, MAN, M6, O), /geymsla full/);
  assert.strictEqual(s.kall.length, 1, 'gamla leiðin reynir ekki aftur þegar vistunin sjálf brást');
  assert.strictEqual(s.teljari.loadJsPdf, 0);
});
