'use strict';
const test = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const path = require('node:path');
const rot = path.join(__dirname, '..');
// bokhald.js er ES-eining fyrir vafra: lesin sem gagnaslóð með reader.js-innflutningnum (pdf.js) staðgenginn.
const eining = () => {
  const k = fs.readFileSync(path.join(rot, 'heimdall/bokhald.js'), 'utf8')
    .replace(/^import .*reader\.js'$/m, "const pdf=0,pageCanvas=0,displayDate=i=>i?i.split('-').reverse().join('-'):''")
    .replace(/^import .*seljendur\.js'$/m, 'const seljendaStada=0;');
  return import('data:text/javascript;base64,' + Buffer.from(k).toString('base64'));
};
const f = (o) => Object.assign({ id: 1, seljandi: 'Öryggismiðstöð Íslands', tegund: 'reikningur', stada: 'nytt', tvitak_af: null, felag: 'slokkvitaeki', upphaed: 100, gjaldmidill: 'ISK' }, o);

test('leit finnur íslenska stafi án þeirra og öll orð þurfa að passa', async () => {
  const m = await eining(); const l = [f({ reikningsnr: '1027503' }), f({ id: 2, seljandi: 'Þór hf.' })];
  assert.deepEqual(m.sia(l, { leit: 'oryggismidstod' }).map((x) => x.id), [1]);
  assert.deepEqual(m.sia(l, { leit: 'ÖRYGGIS 1027503' }).map((x) => x.id), [1]);
  assert.equal(m.sia(l, { leit: 'öryggis 999' }).length, 0);
  assert.deepEqual(m.sia(l, { leit: 'thor' }).map((x) => x.id), [2]);
});
test('tvítök, hunsuð og okkar reikningar eru falin og aldrei í samtölu', async () => {
  const m = await eining();
  const l = [f(), f({ id: 2, tvitak_af: 1 }), f({ id: 3, stada: 'hunsad' }), f({ id: 4, tegund: 'okkar_reikningur' }), f({ id: 5, tegund: 'kreditreikningur', upphaed: -40 }), f({ id: 6, gjaldmidill: 'USD', upphaed: 10 })];
  assert.deepEqual(m.sia(l).map((x) => x.id), [1, 5, 6]);
  assert.equal(m.sia(l, { allt: true }).length, 6);
  assert.deepEqual(m.samtals(l), { isk: 60, n: 3, erlend: 1 });
});
test('líklegt tvítak: sama kt, númer og upphæð; merkir seinna eintakið en breytir ekki samtölu', async () => {
  const m = await eining(); const o = { seljandi_kt: '4109953369', reikningsnr: '1029807' };
  const l = m.merkjaGrun([f({ id: 9, ...o }), f({ id: 5, ...o }), f({ id: 7, ...o, upphaed: 200 }), f({ id: 8, ...o, tvitak_af: 5 }), f({ id: 10, reikningsnr: '1029807' })]);
  assert.deepEqual(l.filter((x) => x._grunur).map((x) => [x.id, x._grunur]), [[9, 5]]);
  assert.equal(m.stada(l[0])[0], 'Líklegt tvítak'); assert.equal(m.samtals(l).n, 4);
});
test('vegna: staður eða verk án pöntunarnúmera og nafna; handskráð gildi ræður', async () => {
  const m = await eining(); const v = (tilvisun, vegna) => m.vegna({ tilvisun, vegna });
  for (const [t, b] of [['Fiskislóð 41 / pöntun 033085', 'Fiskislóð 41'], ['035510 / v/ Bjöggi', 'Bjöggi'], ['035213 / Vegna Nesdekk', 'Nesdekk'], ['Pöntun 035325; v/ Nesdekk; umbeðið af Brynjar', 'Nesdekk'],
    ['Pöntun 036773; Tilvísun yðar: Bortækni; umbeðið af Brynjar Ísaksson', 'Bortækni'], ['Þjónustupöntun nr. ÞP0840699, Brúarholt 2', 'Brúarholt 2'], ['ÞP0842411 / Helluhraun 10', 'Helluhraun 10'], ['037047', ''], ['P-017280', ''], [null, ''],
    ['V/Austurhrún 3 endurvinnsla', 'Austurhrún 3 endurvinnsla'], ['Vegna: Heklureitur - Sótt: Marias', 'Heklureitur'], ['V: landspítali ub: Lena Huld', 'landspítali'], ['Dalvegur 30 umb lucas', 'Dalvegur 30'], ['v / Gámar', 'Gámar'], ['umb Tommi', ''], ['Umb: Annþór', '']]) assert.equal(v(t), b, String(t));
  assert.equal(v('037047', 'Nesdekk'), 'Nesdekk');
  const l = [f({ id: 1, seljandi: 'Securitas hf' }), f({ id: 2, seljandi: 'Bakvakt ehf' }), f({ id: 3, seljandi: 'BYKO' })];
  assert.deepEqual(m.sia(l, { leit: 'securitas, bakvakt' }).map((x) => x.id), [1, 2]);
});
test('sama „telst með“-regla og í bok-faerslur.js, og skráin er í service worker', () => {
  const api = fs.readFileSync(path.join(rot, 'netlify/functions/bok-faerslur.js'), 'utf8'), kl = fs.readFileSync(path.join(rot, 'heimdall/bokhald.js'), 'utf8');
  const teg = (t) => t.match(/GILD(?:_TEGUND)?\s*=\s*new Set\(\[(.*?)\]\)/)[1].replace(/\s/g, '');
  assert.equal(teg(kl), teg(api));
  assert.match(fs.readFileSync(path.join(rot, 'heimdall/sw.js'), 'utf8'), /'bokhald\.js'/);
  // 28.12.2026 (Agnar: „næstum ómögulegt að breyta“): flokkun má vista héðan, en aðeins með 'breyta' og 'regla' og aldrei því sem stendur á skjalinu.
  assert.doesNotMatch(kl, /method:\s*'(PATCH|DELETE|PUT)'|indexedDB|localStorage/);
  assert.deepEqual([...kl.matchAll(/action:'(\w+)'/g)].map((x) => x[1]).filter((x, i, l) => l.indexOf(x) === i).sort(), ['breyta', 'regla']);
  assert.deepEqual([...new Set([...kl.matchAll(/veljari\(f,'(\w+)'\)|data-breyta="(\w+)"/g)].map((x) => x[1] || x[2]))].sort(), ['felag', 'nota', 'stada', 'undirflokkur', 'vegna']);
});

test('staða eftir seljanda: talið á kennitölu, kortafærslur tengdar á nafni, „þarf ekki“ og innborganir ekki taldar', async () => {
  const k = fs.readFileSync(path.join(rot, 'heimdall/seljendur.js'), 'utf8');
  const m = await import('data:text/javascript;base64,' + Buffer.from(k).toString('base64'));
  const docs = [f({ id: 1, seljandi: 'ELKO ehf.', seljandi_kt: '561000-2630', felag: 'brunaholf' }), f({ id: 2, seljandi: 'ELKO ehf', seljandi_kt: '5610002630', felag: 'brunaholf' })];
  const t = (o) => Object.assign({ felag: 'brunaholf', upphaed: -100, stada_skjals: 'vantar', bokunardagur: '2026-03-01', motadili: '' }, o);
  const r = m.seljendaStada({ skjol: { 1: docs[0] }, faerslur: [
    t({ motadili_kt: '561000-2630', stada_skjals: 'parad', por: { skjol: [1] } }),
    t({ motadili: 'ELKO LINDUM, **-3324' }),
    t({ motadili: 'Elko Vefverslun, **-3324', stada_skjals: 'tillaga', upphaed: -50 }),
    t({ motadili: 'Fjársýsla ríkisins', stada_skjals: 'tharf_ekki' }),
    t({ motadili_kt: '5610002630', upphaed: 500 }),
  ] }, docs);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].kt, r[0].faerslur, r[0].paradar, r[0].tillogur, r[0].vantar, r[0].skjol, r[0].vantarKr], ['5610002630', 3, 1, 1, 1, 2, 150]);
});
