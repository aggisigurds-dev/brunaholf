// Bókhaldskerfið (02.12.2026): hreinu föllin í _kostnadur-lesa.js og síun bok-lesa-background.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../netlify/functions/_kostnadur-lesa');
const B = require('../netlify/functions/bok-lesa-background');

test('félag ræðst af kennitölu kaupanda, ekki af pósthólfinu', () => {
  assert.strictEqual(L.felagUr({ kaupandi_kt: '600508-0400' }, 'brunaholf'), 'slokkvitaeki');
  assert.strictEqual(L.felagUr({ kaupandi_kt: '5204172300' }, 'slokkvitaeki'), 'brunaholf');
});
test('okkar eigin reikningur: kennitala seljanda segir til um félagið', () => {
  assert.strictEqual(L.felagUr({ kaupandi_kt: '1234567890', seljandi_kt: '6005080400' }, null), 'slokkvitaeki');
});
test('óþekkt kennitala og engin vísbending → null, aldrei giskað', () => {
  assert.strictEqual(L.felagUr({ kaupandi_kt: null, seljandi_kt: '4702070810' }, null), null);
  assert.strictEqual(L.felagUr({}, 'eitthvad'), null);
});
test('vísbending: mappan „Slökkvitæki/…“ í Brunahólfs-hólfinu vinnur', () => {
  assert.strictEqual(L.visbendingUr('Brunaholf@brunaholf.is', 'Slökkvitæki/Innkaup'), 'slokkvitaeki');
  assert.strictEqual(L.visbendingUr('bokhald@brunaholf.is', 'INBOX/Reikninga - 2026'), 'brunaholf');
  assert.strictEqual(L.visbendingUr('bokhald@eldklar.is', 'INBOX'), 'slokkvitaeki');
  assert.strictEqual(L.visbendingUr('slokkvitaeki@brunaholf.is', 'INBOX'), 'slokkvitaeki');
  assert.strictEqual(L.visbendingUr('brunaholfehf@gmail.com', 'INBOX'), null, 'óþekkt lén: skjalið sjálft (kennitala kaupanda) ræður');
  assert.strictEqual(L.visbendingUr('', 'Brunahólf 2026'), 'brunaholf');
  assert.strictEqual(L.visbendingUr('', ''), null);
});

test('skráarheiti: dagsetning_reikningsnr_fyrirtæki_kennitala_upphæð', () => {
  const r = { dags: '2026-11-23', reikningsnr: 'Srk9510586', seljandi: 'Ískraft ehf.', seljandi_kt: '1234567890', upphaed: 48211.4 };
  assert.strictEqual(L.skraarheiti(r, 'pdf'), '2026-11-23_Srk9510586_Iskraft_123456-7890_48211.pdf');
});
test('skráarheiti: íslenskir stafir og félagsform hreinsuð', () => {
  const r = { dags: '2026-09-25', reikningsnr: 'S-035882', seljandi: 'Ólafur Gíslason & Co hf', seljandi_kt: '1234567890', upphaed: 41599 };
  assert.strictEqual(L.skraarheiti(r), '2026-09-25_S-035882_Olafur-Gislason-Co_123456-7890_41599.pdf');
});
test('skráarheiti: vanti eitt af fimm → null (aldrei endurnefnt á hálfum gögnum)', () => {
  const heilt = { dags: '2026-09-25', reikningsnr: '1', seljandi: 'X', seljandi_kt: '1234567890', upphaed: 1 };
  for (const k of Object.keys(heilt)) assert.strictEqual(L.skraarheiti(Object.assign({}, heilt, { [k]: null })), null, k);
  assert.strictEqual(L.skraarheiti(Object.assign({}, heilt, { upphaed: 0 })), '2026-09-25_1_X_123456-7890_0.pdf');
});

test('tvítakslykill: sami seljandi + sama reikningsnúmer, óháð bandstrikum og hástöfum', () => {
  const a = L.tvitakslykill({ seljandi_kt: '123456-7890', reikningsnr: 'SRK-951 0586' });
  const b = L.tvitakslykill({ seljandi_kt: '1234567890', reikningsnr: 'srk9510586' });
  assert.ok(a); assert.strictEqual(a, b);
  assert.notStrictEqual(a, L.tvitakslykill({ seljandi_kt: '0987654321', reikningsnr: 'srk9510586' }), 'sama númer hjá öðrum birgi er ekki tvítak');
});
test('tvítakslykill: án kennitölu eða númers → null (ekki borið saman)', () => {
  assert.strictEqual(L.tvitakslykill({ seljandi_kt: null, reikningsnr: '1' }), null);
  assert.strictEqual(L.tvitakslykill({ seljandi_kt: '1234567890', reikningsnr: '' }), null);
});

test('radUrAi: tölur rúnnaðar, kennitölur 10 stafir, ógild dagsetning → null', () => {
  const r = L.radUrAi({ tegund: 'reikningur', flokkur: 'lager', seljandi: 'X', seljandi_kt: '123456-7890', seljandi_vsknr: 'VSK 12345',
    kaupandi: 'Y', kaupandi_kt: '600508-0400', reikningsnr: '7', dags: '23.11.2026', gjalddagi: '2026-12-10', upphaed: 1240.4, upphaed_an_vsk: 1000.3,
    vsk: 240.1, vsk_24: 240.1, vsk_11: null, gjaldmidill: null, tilvisun: null, samantekt: 's', vissa: 0.9, linur: [] });
  assert.strictEqual(r.seljandi_kt, '1234567890'); assert.strictEqual(r.kaupandi_kt, '6005080400'); assert.strictEqual(r.seljandi_vsknr, '12345');
  assert.strictEqual(r.dags, null); assert.strictEqual(r.gjalddagi, '2026-12-10');
  assert.strictEqual(r.upphaed, 1240); assert.strictEqual(r.vsk, 240); assert.strictEqual(r.vsk_11, null); assert.strictEqual(r.gjaldmidill, 'ISK');
});

test('veljaPv: sleppir sölu-, sendi- og tímaveru-möppum, skjölum sem eru þegar lesin og óstuddum skrám', () => {
  const til = { pv: new Set(['5']), sha: new Set(['abc']), gmail: new Set(['g1']) };
  const r = (o) => Object.assign({ id: 1, account: 'bokhald@brunaholf.is', folder: 'INBOX/Reikninga - 2026', filename: 'a.pdf', mime: 'application/pdf', storage_path: 'x/a.pdf', sha256: 'n', gmail_msg_id: null }, o);
  const ut = B._veljaPv([
    r({ id: 1 }),
    r({ id: 2, folder: 'INBOX/Sala' }),
    r({ id: 3, folder: 'SENT', account: 'eldklar@eldklar.is' }),
    r({ id: 4, folder: 'INBOX/Tímavera' }),
    r({ id: 5 }),
    r({ id: 6, sha256: 'abc' }),
    r({ id: 7, account: 'eldklar@eldklar.is', folder: 'INBOX', gmail_msg_id: 'g1' }),
    r({ id: 8, filename: 'yfirlit.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    r({ id: 9, storage_path: '' }),
    r({ id: 10, folder: 'Tilboð send-1/NLSH K2-H4' }),
    r({ id: 11, folder: 'INBOX/Redder ehf', filename: 'mynd.JPG', mime: 'application/octet-stream' }),
  ], til).map((x) => x.id);
  assert.deepStrictEqual(ut, [1, 11]);
});

// 16.12.2026: Claude-API hafnar json_schema með fleiri en 16 union-reitum (anyOf / type-fylki). Skemað var
// með 21 og hver lestur féll 10.–16.12. Þetta próf stöðvar að einhver bæti nullable-reit við yfir þakið.
test('SCHEMA: mest 16 reitir með union-tegund (Claude-API þak)', () => {
  const L2 = require('../netlify/functions/_kostnadur-lesa');
  let n = 0;
  const tel = (o) => { for (const v of Object.values(o.properties || {})) { if (v.anyOf || Array.isArray(v.type)) n++; if (v.type === 'array' && v.items) tel(v.items); } };
  tel(L2.SCHEMA);
  assert.ok(n <= 16, 'union-reitir: ' + n);
});

test('radUrAi: tómir strengir verða null (kaupandi, tilvisun, línureitir)', () => {
  const L2 = require('../netlify/functions/_kostnadur-lesa');
  const r = L2.radUrAi({ tegund: 'reikningur', flokkur: 'efni', seljandi: 'Ískraft', seljandi_kt: '551211-0290', seljandi_vsknr: '', kaupandi: '', kaupandi_kt: '',
    reikningsnr: 'Srk1', dags: '2026-12-16', gjalddagi: null, upphaed: 1240, upphaed_an_vsk: 1000, vsk: 240, vsk_24: null, vsk_11: null, gjaldmidill: '', tilvisun: '',
    samantekt: 'x', vissa: 0.9, linur: [{ lysing: 'kapall', vorunr: '', magn: 1, einingarverd: 1000, upphaed: 1000, dags: '', kort: '' }] });
  assert.equal(r.kaupandi, null); assert.equal(r.tilvisun, null); assert.equal(r.seljandi_vsknr, null); assert.equal(r.kaupandi_kt, null);
  assert.equal(r.gjaldmidill, 'ISK'); assert.equal(r.seljandi_kt, '5512110290');
  assert.equal(r.linur[0].vorunr, null); assert.equal(r.linur[0].dags, null); assert.equal(r.linur[0].kort, null); assert.equal(r.linur[0].lysing, 'kapall');
});
