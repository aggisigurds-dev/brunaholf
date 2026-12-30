// Próf fyrir „endurgerðan reikning" í K.sjalfvirkTenging (_krofu-flokkun.js) — keyrt með `node --test test/krofu-flokkun-endurgerdur.test.js`.
// Drög send í bókun → bókarinn setur þau inn upp á krónu, ógildir með kreditreikningi og gefur út nýjan með breyttri upphæð.
// Gervigögn (kt, nöfn og upphæðir tilbúnar), ekkert fer í lifandi grunn.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../netlify/functions/_krofu-flokkun.js');

const KT = '0101012220';
const NM = 'Prufufélag ehf.';
const pd = (id, nr, st, kr, gjd, extra) => Object.assign({ id, tilvisun: nr, source: 'payday', status: st, kt_greidanda: KT, customer_name: NM, gjalddagi: gjd, upphaed_total: kr }, extra || {});
const drog = (man, kr, extra) => Object.assign({ worksite_name: 'Prufustaður', work_month: man, total_m_vsk: kr, customer_name: NM, kennitala: KT, status: 'draft', payday_invoice_id: null }, extra || {});

function keyra(drafts, invoices) {
  const resolvePayer = K.greidendur({ cwmap: [], pguide: [], invoices });
  return K.sjalfvirkTenging({ drafts, invoices, resolvePayer });
}
const LYKILL = 'draftinv|Prufustaður|2026-11';
// Ógiltur upp á krónu (500), kreditreikningur hans (501), endurgerður 90 % (502).
const keðja = () => [pd(1, '500', 'CANCELLED', 1000000, '2026-11-22'), pd(2, '501', 'CREDIT', -1000000, '2026-11-22'), pd(3, '502', 'PAID', 900000, '2026-11-30')];

test('ógiltur reikningur + kredit + endurgerður reikningur → drögin tengjast endurgerða reikningnum', () => {
  const hit = keyra([drog('2026-11', 1000000)], keðja()).get(LYKILL);
  assert.ok(hit, 'drögin tengd');
  assert.equal(hit.tilvisun, '502');
  assert.deepEqual(hit.endurgerdur, { ogiltur: '500', kredit: '501', mismunur: 100000 });
  assert.equal(hit.haldid_eftir, undefined, 'mismunurinn er ekki öryggisfé');
});

test('Sent í bókun telst ekki lengur ógreitt eftir tenginguna', () => {
  const d = drog('2026-11', 1000000);
  const t = keyra([d], keðja());
  assert.equal(K.erSentIBokun(d, t, { sent: true }), false);
});

test('ógilt og kreditfært án endurgerðar → engin tenging', () => {
  const inv = keðja().slice(0, 2);
  assert.equal(keyra([drog('2026-11', 1000000)], inv).size, 0);
});

test('endurgerði reikningurinn hangir þegar á öðrum drögum (payday_invoice_id) → engin tenging', () => {
  const t = keyra([drog('2026-11', 1000000), drog('2026-10', 900000, { worksite_name: 'Annar staður', payday_invoice_id: 3 })], keðja());
  assert.equal(t.has(LYKILL), false);
});

test('nákvæm SENT-pörun ræður alltaf (regla 1 á undan)', () => {
  const inv = keðja().concat([pd(4, '503', 'SENT', 1000000, '2026-12-05')]);
  const hit = keyra([drog('2026-11', 1000000)], inv).get(LYKILL);
  assert.equal(hit.tilvisun, '503');
  assert.equal(hit.endurgerdur, undefined);
});

test('ógiltur reikningur án kreditpars er ekki akkeri', () => {
  const inv = [pd(1, '500', 'CANCELLED', 1000000, '2026-11-22'), pd(3, '502', 'PAID', 900000, '2026-11-30')];
  assert.equal(keyra([drog('2026-11', 1000000)], inv).size, 0);
});

test('næsta númer á annarri kt, ósent drag eða langt frá upphæðinni → engin tenging', () => {
  const annarKt = keðja(); annarKt[2] = pd(3, '502', 'PAID', 900000, '2026-11-30', { kt_greidanda: '0202023330', customer_name: 'Annað ehf.' });
  assert.equal(keyra([drog('2026-11', 1000000)], annarKt).size, 0, 'önnur kt');
  const ekkiFarid = keðja(); ekkiFarid[2] = pd(3, '502', 'DRAFT', 900000, '2026-11-30');
  assert.equal(keyra([drog('2026-11', 1000000)], ekkiFarid).size, 0, 'Payday-drag');
  const ofLagt = keðja(); ofLagt[2] = pd(3, '502', 'PAID', 300000, '2026-11-30');
  assert.equal(keyra([drog('2026-11', 1000000)], ofLagt).size, 0, '30 % af drögunum');
});

test('ógiltur reikningur eldri en vinnumánuðurinn er ekki akkeri', () => {
  const inv = [pd(1, '500', 'CANCELLED', 1000000, '2026-10-20'), pd(2, '501', 'CREDIT', -1000000, '2026-10-20'), pd(3, '502', 'PAID', 900000, '2026-10-30')];
  assert.equal(keyra([drog('2026-11', 1000000)], inv).size, 0);
});
