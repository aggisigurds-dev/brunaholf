// Bókhald — færslulisti (02.12.2026): úrskurður á fylgiskjali og áhrif hans á ársyfirlitið.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const B = require('../netlify/functions/_bok');
const Y = require('../netlify/functions/_bok-yfirlit');

test('yfirfaraBreytingu: aðeins flokkun og úrskurður — það sem stendur á skjalinu breytist aldrei', () => {
  const y = B.yfirfaraBreytingu({ id: '12', felag: 'brunaholf', stada: 'yfirfarid', flokkur: 'bill', lykill: '4330', innskattur_fradrattarbaer: false, nota: 'Fólksbíll',
    seljandi: 'Annað nafn', upphaed: 1, vsk: 1, dags: '2026-01-01', reikningsnr: 'X', tvitak_af: null }, new Set(['4330']));
  assert.strictEqual(y.id, 12);
  assert.deepStrictEqual(y.breyting, { felag: 'brunaholf', stada: 'yfirfarid', flokkur: 'bill', lykill: '4330', innskattur_fradrattarbaer: false, nota: 'Fólksbíll' });
});
test('yfirfaraBreytingu: aðeins reitir sem komu inn eru í breytingunni', () => {
  assert.deepStrictEqual(B.yfirfaraBreytingu({ id: 5, innskattur_fradrattarbaer: null }).breyting, { innskattur_fradrattarbaer: null });
  assert.deepStrictEqual(B.yfirfaraBreytingu({ id: 5, lykill: '' }).breyting, { lykill: null });
  assert.deepStrictEqual(B.yfirfaraBreytingu({ id: 5, felag: '' }).breyting, { felag: null });
});
test('yfirfaraBreytingu: villur', () => {
  assert.match(B.yfirfaraBreytingu({ felag: 'brunaholf' }).villa, /id vantar/);
  assert.match(B.yfirfaraBreytingu({ id: 1 }).villa, /Engin breyting/);
  assert.match(B.yfirfaraBreytingu({ id: 1, felag: 'baedi' }).villa, /Félag/);
  assert.match(B.yfirfaraBreytingu({ id: 1, stada: 'eytt' }).villa, /Staða/);
  assert.match(B.yfirfaraBreytingu({ id: 1, flokkur: 'einka' }).villa, /flokkur/);
  assert.match(B.yfirfaraBreytingu({ id: 1, lykill: '9999' }, new Set(['4330'])).villa, /ekki í lyklaskránni/);
  assert.match(B.yfirfaraBreytingu({ id: 1, lykill: 'abc' }).villa, /tölustafir/);
  assert.match(B.yfirfaraBreytingu({ id: 1, innskattur_fradrattarbaer: 'kannski' }).villa, /Innskattur/);
});

test('ársyfirlit: úrskurðað „enginn innskattur“ → kostnaður telst, VSK-inn ekki', () => {
  const g = { innkaup: [
    { felag: 'brunaholf', d: '2026-09-05', flokkur: 'annad', an_vsk: 403038, vsk: 96729, seljandi: 'X', reikningsnr: '1', fradrattur: false },
    { felag: 'brunaholf', d: '2026-09-06', flokkur: 'efni', an_vsk: 1000, vsk: 240, seljandi: 'Y', reikningsnr: '2', fradrattur: true },
    { felag: 'brunaholf', d: '2026-09-07', flokkur: 'efni', an_vsk: 500, vsk: 120, seljandi: 'Z', reikningsnr: '3', fradrattur: null },
  ] };
  const bh = Y.safna(2026, g).felog.brunaholf;
  assert.strictEqual(bh.manudir[8].innkaup, 404538);
  assert.strictEqual(bh.manudir[8].innskattur, 360, 'aðeins samþykktur og óúrskurðaður innskattur');
  assert.strictEqual(bh.manudir[8].innskattur_hafnad, 96729);
  assert.strictEqual(bh.timabil[4].innskattur, 360);
  assert.strictEqual(bh.samtals.innskattur_hafnad, 96729);
});

test('yfirfaraBreytingu: undirflokkur verður að vera til; tómt hreinsar', () => {
  const uf = new Set(['bilar', 'til_urskurdar']);
  assert.deepStrictEqual(B.yfirfaraBreytingu({ id: 3, undirflokkur: 'bilar' }, null, uf).breyting, { undirflokkur: 'bilar' });
  assert.deepStrictEqual(B.yfirfaraBreytingu({ id: 3, undirflokkur: '' }, null, uf).breyting, { undirflokkur: null });
  assert.match(B.yfirfaraBreytingu({ id: 3, undirflokkur: 'einka' }, null, uf).villa, /ekki til/);
  assert.match(B.yfirfaraBreytingu({ id: 3, undirflokkur: 'Bílar og ökutæki' }, null, uf).villa, /Ógildur/);
});
