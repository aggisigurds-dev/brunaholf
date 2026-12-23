'use strict';
const test = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const path = require('node:path');
const rot = path.join(__dirname, '..');
// bokhald.js er ES-eining fyrir vafra: lesin sem gagnaslóð með reader.js-innflutningnum (pdf.js) staðgenginn.
const eining = () => {
  const k = fs.readFileSync(path.join(rot, 'heimdall/bokhald.js'), 'utf8')
    .replace(/^import .*reader\.js'$/m, "const pdf=0,pageCanvas=0,displayDate=i=>i?i.split('-').reverse().join('-'):''");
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
test('sama „telst með“-regla og í bok-faerslur.js, og skráin er í service worker', () => {
  const api = fs.readFileSync(path.join(rot, 'netlify/functions/bok-faerslur.js'), 'utf8'), kl = fs.readFileSync(path.join(rot, 'heimdall/bokhald.js'), 'utf8');
  const teg = (t) => t.match(/GILD(?:_TEGUND)?\s*=\s*new Set\(\[(.*?)\]\)/)[1].replace(/\s/g, '');
  assert.equal(teg(kl), teg(api));
  assert.match(fs.readFileSync(path.join(rot, 'heimdall/sw.js'), 'utf8'), /'bokhald\.js'/);
  assert.doesNotMatch(kl, /method:\s*'(POST|PATCH|DELETE)'|indexedDB|localStorage/);
});
