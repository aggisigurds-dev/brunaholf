// Yfirlitið efst á Viðskiptavinum (_vk-nytt.js): reglurnar mældar án netkalla.
const test = require('node:test');
const assert = require('node:assert');
const N = require('../netlify/functions/_vk-nytt');

const IDAG = '2026-11-16';
const wsOwner = { 'Tindasel The farm': 'Deluxe Lodges ehf.', 'Landsspitalinn': 'ÞG verktakar ehf.', 'Áland 6': 'Landspítali' };

test('verk: nýtt verk efst, innri verk sleppt, klst og menn talin síðustu 14 daga', () => {
  const timar = [
    { date: '2026-11-16', hours: 8, employee: 'A', project: 'Sidumuli 21' },
    { date: '2026-11-10', hours: 7.5, employee: 'B', project: 'Sidumuli 21' },
    { date: '2026-11-14', hours: 8, employee: 'A', project: 'Landsspitalinn' },
    { date: '2026-10-20', hours: 8, employee: 'A', project: 'Landsspitalinn' },          // utan 14 daga
    { date: '2026-11-12', hours: 8, employee: 'C', project: '!!! Brunahólf Veikindi / Sick Leave' },
    { date: '2026-11-13', hours: 6, employee: 'C', project: 'Slökkvitæki ehf' },
    { date: '2026-10-13', hours: 26.7, employee: 'D', project: 'NESDEKK' },               // nýtt en engin vinna síðustu 14 daga
  ];
  const v = N.verkYfirlit({ timar, eldriVerk: ['Landsspitalinn'], wsOwner, verdskra: ['Landsspitalinn'], osentVerk: { 'Sidumuli 21': 1470729 }, idag: IDAG });
  assert.deepStrictEqual(v.map((x) => x.verkstadur), ['Sidumuli 21', 'NESDEKK', 'Landsspitalinn']);
  const s = v[0];
  assert.strictEqual(s.nytt, true); assert.strictEqual(s.klst_14, 15.5); assert.strictEqual(s.menn, 2);
  assert.strictEqual(s.greidandi, null); assert.strictEqual(s.osent, 1470729); assert.strictEqual(s.fyrst, '2026-11-10');
  assert.strictEqual(v[1].sidast, null); assert.strictEqual(v[1].klst_45, 26.7);
  const l = v[2];
  assert.strictEqual(l.nytt, false); assert.strictEqual(l.klst_14, 8); assert.strictEqual(l.greidandi, 'ÞG verktakar ehf.'); assert.strictEqual(l.verdskra, true);
});

test('verk: gamalt verk án vinnu síðustu 14 daga birtist ekki', () => {
  const v = N.verkYfirlit({ timar: [{ date: '2026-10-20', hours: 8, employee: 'A', project: 'Heklu reitur' }], eldriVerk: ['Heklu reitur'], wsOwner, idag: IDAG });
  assert.strictEqual(v.length, 0);
});

test('netfangaskrá: nákvæmt netfang, einkalén og sameiginlegt lén', () => {
  const s = N.netfangaskra([
    { netfang: 'reynir@javerk.is', nafn: 'JÁVERK ehf.' },
    { netfang: 'oskar@aos.is, kjartan@proark.is', nafn: 'Hótel Lóa ehf.' },
    { netfang: 'geir@aos.is', nafn: 'Krókur 77 ehf.' },
    { netfang: 'martimehf@gmail.com', nafn: 'Martim ehf.' },
  ]);
  assert.strictEqual(s.finna('Reynir@Javerk.is'), 'JÁVERK ehf.');
  assert.strictEqual(s.finna('bokhald@javerk.is'), 'JÁVERK ehf.');          // lén sem einn greiðandi á
  assert.strictEqual(s.finna('nyr@aos.is'), null);                           // lén sem tveir greiðendur nota — ekki giskað
  assert.strictEqual(s.finna('oskar@aos.is'), 'Hótel Lóa ehf.');            // nákvæmt netfang gildir áfram
  assert.strictEqual(s.finna('einhver@gmail.com'), null);                    // almennt lén segir ekkert
  assert.strictEqual(s.finna('martimehf@gmail.com'), 'Martim ehf.');
});

test('samskipti: aðeins póstur sem tengist skráðum greiðanda eða verkstað; sami þráður talinn einu sinni', () => {
  const skra = N.netfangaskra([{ netfang: 'einarvald@landspitali.is', nafn: 'Landspítali' }, { netfang: 'reynir@javerk.is', nafn: 'JÁVERK ehf.' }]);
  const postur = [
    { id: 1, folder: 'INBOX', account: 'Brunaholf@brunaholf.is', sender_name: 'Einar', sender_email: 'einarvald@landspitali.is', subject: 'Framhald FV', received_at: '2026-11-16T10:12:00+00:00' },
    { id: 2, folder: 'INBOX', sender_email: 'einarvald@landspitali.is', subject: 'RE: Framhald FV', received_at: '2026-11-15T09:00:00+00:00' },
    { id: 3, folder: 'INBOX', sender_name: 'Nova', sender_email: 'frettir@nova.is', subject: 'Græjaðu pakkana', received_at: '2026-11-15T09:00:00+00:00' },
    { id: 4, folder: 'SENT', sender_email: 'brunaholf@brunaholf.is', to_addresses: '"Reynir" <reynir@javerk.is>', subject: 'Efnislisti', received_at: '2026-11-14T09:00:00+00:00' },
    { id: 5, folder: 'INBOX', sender_email: 'logi@gmail.com', subject: 'Verkið á Tindasel The farm', received_at: '2026-11-13T09:00:00+00:00' },
    { id: 6, folder: 'INBOX', sender_email: 'einarvald@landspitali.is', subject: 'Gamalt', received_at: '2026-10-01T09:00:00+00:00' },
    { id: 7, folder: 'INBOX', sender_email: 'agnar@brunaholf.is', subject: 'Áframsent: Framhald', received_at: '2026-11-16T11:00:00+00:00' },
  ];
  const r = N.samskiptaYfirlit({ postur, skra, verkstadir: Object.keys(wsOwner), wsOwner, idag: IDAG });
  assert.deepStrictEqual(r.map((x) => x.id), [1, 4, 5]);
  assert.strictEqual(r[0].fjoldi, 2); assert.strictEqual(r[0].greidandi, 'Landspítali'); assert.strictEqual(r[0].att, 'inn'); assert.strictEqual(r[0].kl, '10:12');
  assert.strictEqual(r[1].att, 'ut'); assert.strictEqual(r[1].greidandi, 'JÁVERK ehf.'); assert.strictEqual(r[1].netfang, 'reynir@javerk.is');
  assert.strictEqual(r[2].verkstadur, 'Tindasel The farm'); assert.strictEqual(r[2].greidandi, 'Deluxe Lodges ehf.');
});

test('samskipti: almennt verkheiti tengir engan og sjálfvirk svör birtast ekki', () => {
  const skra = N.netfangaskra([{ netfang: 'einarvald@landspitali.is', nafn: 'Landspítali' }]);
  const eig = { 'Brunaþéttingar': 'Hótel Lóa ehf.', 'Bugðufljót 9': 'Karína ehf.' };
  const postur = [
    { id: 1, folder: 'INBOX', sender_email: 'gunnar@byko.is', subject: 'RE: Brunaþéttingar', received_at: '2026-11-09T13:37:00+00:00' },
    { id: 2, folder: 'INBOX', sender_email: 'einarvald@landspitali.is', subject: 'Automatic reply: E og G í Fossvoni', received_at: '2026-11-10T08:57:00+00:00' },
    { id: 3, folder: 'SENT', sender_email: 'brunaholf@brunaholf.is', to_addresses: 'einarvald@landspitali.is', subject: 'Accepted: E og G í Fossvoni', received_at: '2026-11-10T08:57:00+00:00' },
    { id: 4, folder: 'SENT', sender_email: 'brunaholf@brunaholf.is', to_addresses: 'einhver@simnet.is', subject: 'Bugðufljót 9', received_at: '2026-11-09T10:01:00+00:00' },
    { id: 5, folder: 'INBOX', sender_email: 'einarvald@landspitali.is', subject: 'Fs: E og G í Fossvoni', received_at: '2026-11-08T08:00:00+00:00' },
    { id: 6, folder: 'INBOX', sender_email: 'einarvald@landspitali.is', subject: 'E og G í Fossvoni', received_at: '2026-11-06T08:10:00+00:00' },
  ];
  const r = N.samskiptaYfirlit({ postur, skra, verkstadir: Object.keys(eig), wsOwner: eig, idag: IDAG });
  assert.deepStrictEqual(r.map((x) => x.id), [4, 5]);
  assert.strictEqual(r[0].greidandi, 'Karína ehf.'); assert.strictEqual(r[1].fjoldi, 2);
});

test('götumynstur: beygingar finnast, óskyldur texti með húsnúmerinu aftar ekki', () => {
  // ilike → regex: * = hvað sem er, _ = einn stafur
  const passar = (mynstur, texti) => mynstur.some((p) => new RegExp('^' + p.replace(/[.+?^${}|[\]\\]/g, '\\$&').replace(/\*/g, '[\\s\\S]*').replace(/_/g, '[\\s\\S]') + '$', 'i').test(texti));
  const s = N.gotuMynstur('Sidumuli 21');
  assert.strictEqual(s.length, 3);
  assert.ok(passar(s, 'Síðumúli 21'));
  assert.ok(passar(s, 'Re: Síðumúla 21 verslun 1. hæð'));
  assert.ok(!passar(s, 'Sæll, mig vantar Co2 refill á 4 tæki, kem 21. nóvember'));
  assert.ok(!passar(s, 'Staðfesting móttöku: sending nr 4 af 21'));
  const g = N.gotuMynstur('Grensásvegur 10');
  assert.ok(passar(g, 'Verk á Grensásvegi 10')); assert.ok(passar(g, 'Grensásvegur 10')); assert.ok(passar(g, 'við Grensásveg 10'));
  assert.ok(!passar(g, 'Grensásvegur 12 og svo 10 stk'));
  assert.strictEqual(N.gotuMynstur('Tindasel The farm'), null);
  assert.strictEqual(N.gotuMynstur('NESDEKK'), null);
});

test('kröfur: greiðsla og send krafa síðustu 14 daga, nafn skráðs greiðanda eftir kennitölu', () => {
  const reikningar = [
    { tilvisun: '387', customer_name: 'Framkvæmdafélagið Laugavegur ehf.', kt_greidanda: '680921-2020', upphaed_total: 4798428, utgafudagur: '2026-10-31', gjalddagi: '2026-10-31', greidsla_date: '2026-11-16', flokkur: 'greitt' },
    { tilvisun: '390', customer_name: 'Payday-nafn', kt_greidanda: '701292-4809', upphaed_total: 500000, utgafudagur: '2026-11-09', gjalddagi: '2026-11-24', greidsla_date: null, flokkur: 'ogreitt' },
    { tilvisun: '300', customer_name: 'Gamall', kt_greidanda: '', upphaed_total: 100, utgafudagur: '2026-09-01', greidsla_date: '2026-09-20', flokkur: 'greitt' },
  ];
  const r = N.krofuYfirlit({ reikningar, nafnFyrirKt: (kt) => (kt === '701292-4809' ? 'JÁVERK ehf.' : null), idag: IDAG });
  assert.deepStrictEqual(r.map((x) => [x.teg, x.nr, x.greidandi]), [['greidd', '387', 'Framkvæmdafélagið Laugavegur ehf.'], ['send', '390', 'JÁVERK ehf.']]);
});

test('smida: talning stemmir við línurnar', () => {
  const ut = N.smida({
    idag: IDAG,
    timar: [{ date: '2026-11-16', hours: 8, employee: 'A', project: 'Sidumuli 21' }, { date: '2026-11-15', hours: 4, employee: 'A', project: 'Landsspitalinn' }],
    eldriVerk: ['Landsspitalinn'], wsOwner, verdskra: [], osentVerk: {},
    netfong: [{ netfang: 'einarvald@landspitali.is', nafn: 'Landspítali' }],
    postur: [{ id: 1, folder: 'INBOX', sender_email: 'einarvald@landspitali.is', subject: 'Framhald FV', received_at: '2026-11-16T10:00:00+00:00' }],
    reikningar: [{ tilvisun: '387', customer_name: 'X', upphaed_total: 1000, greidsla_date: '2026-11-16', utgafudagur: '2026-10-01', flokkur: 'greitt' }],
    faerslur: [{ id: 9, kind: 'beidni', worksite_name: 'Landsspitalinn', author: 'Andri', item_label: 'Teikningar', note: '3. hæð', status: 'new', created_at: '2026-11-15T08:00:00Z' },
      { id: 8, kind: 'verk', worksite_name: 'Nýtt hús', author: 'Hákon', note: 'gamalt', status: 'new', created_at: '2026-09-01T08:00:00Z' }],
  });
  assert.strictEqual(ut.talning.verk_i_gangi, 2); assert.strictEqual(ut.talning.klst_14, 12);
  assert.strictEqual(ut.talning.ny_verk, 1); assert.strictEqual(ut.talning.verk_an_greidanda, 1);
  assert.strictEqual(ut.talning.samskipti_7, 1); assert.strictEqual(ut.talning.greitt_14, 1000); assert.strictEqual(ut.talning.greitt_14_n, 1);
  assert.strictEqual(ut.talning.beidnir_opnar, 1); assert.strictEqual(ut.beidnir[0].greidandi, 'ÞG verktakar ehf.');
  assert.strictEqual(ut.beidnir[0].texti, 'Teikningar — 3. hæð');
});

test('vantarADrog: aðeins heiti tómra reita', () => {
  assert.deepStrictEqual(N.vantarADrog({ customer_name: 'Rafís ehf.', kennitala: '690506-2030', heimilisfang: '' }), ['heimilisfang']);
  assert.deepStrictEqual(N.vantarADrog({ customer_name: null, kennitala: null, heimilisfang: null }), ['greiðandi', 'kennitala', 'heimilisfang']);
  assert.deepStrictEqual(N.vantarADrog({ customer_name: 'X', kennitala: '1', heimilisfang: 'Gata 1' }), []);
});

test('greidandaGat: netfang, Payday, taxti og misræmi heimilisfangs', () => {
  // Allt til: netfang aðeins í Payday, taxti í verðskrá, sama heimilisfang þrátt fyrir beygingu og kommu.
  const gott = N.greidandaGat({ kt: '680923-0510', info: { heimilisfang: 'Vesturvör 30B, 200 Kópavogi' },
    payday: { netfang: 'x@y.is', heimilisfang: 'Vesturvör 30B', postnr: '200', baer: 'Kópavogi' },
    worksites: [{ worksite_name: 'Tindasel The farm', dagvinna_rate: 10951 }], map: [],
    drog: [{ worksite_name: 'Tindasel The farm', work_month: '2026-11', heimilisfang: 'Vesturvör 30B, 200 Kópavogur', vantar: [] }] });
  assert.strictEqual(gott.i_lagi, true);
  // Ekki í Payday, ekkert netfang, verkið ekki í verðskrá.
  const nes = N.greidandaGat({ kt: '420296-2079', info: {}, payday: null, worksites: [], map: [{ worksite_name: 'NESDEKK', netfang: '' }],
    drog: [{ worksite_name: 'NESDEKK', work_month: '2026-10', heimilisfang: 'Krókhálsi 9, 110 Reykjavík', vantar: [] }] });
  assert.deepStrictEqual([nes.kennitala, nes.netfang, nes.payday, nes.heimilisfang, nes.i_lagi], [true, false, false, true, false]);
  assert.deepStrictEqual(nes.taxta_vantar, ['NESDEKK']);
  // Netfang á kortinu dugar; Ajour-verk þarf ekki tímataxta; misræmi heimilisfangs og tómir reitir á drögum sjást.
  const kr = N.greidandaGat({ kt: '490517-1620', info: { invoice_email: '' }, payday: { netfang: '', heimilisfang: 'Borgartúni 30', postnr: '105', baer: 'Reykjavík' },
    worksites: [{ worksite_name: 'Heklu reitur', source: 'ajour' }], map: [{ worksite_name: 'Gullslètta 18', netfang: 'a@b.is' }],
    drog: [{ worksite_name: 'Gullslètta 18', work_month: '2026-10', heimilisfang: 'Suðurlandsbraut 4, 108 Reykjavík', vantar: [] },
      { worksite_name: 'Heklu reitur', work_month: '2026-11', heimilisfang: '', vantar: ['heimilisfang'] }] });
  assert.strictEqual(kr.netfang, true);
  assert.deepStrictEqual(kr.taxta_vantar, ['Gullslètta 18']);
  assert.deepStrictEqual(kr.heimilisfang_misraemi.map((x) => x.verk), ['Gullslètta 18']);
  assert.deepStrictEqual(kr.drog_vantar, [{ verk: 'Heklu reitur', manudur: '2026-11', vantar: ['heimilisfang'] }]);
});

// ---------- tilbodsTillogur (verkefnapípan): tilbúin gögn, enginn raunverulegur póstur ----------
const BH = 'Brunaholf@brunaholf.is', SL = 'slokkvitaeki@brunaholf.is';
const pst = (id, account, sender, to, subject, received_at) => ({ id, account, sender_name: null, sender_email: sender, to_addresses: to, subject, received_at });

test('tilbodsTillogur: nýjasti póstur frá okkur → tilbod_sent, ekki ósvarað', () => {
  const t = N.tilbodsTillogur([
    pst(2, BH, BH, 'kunni@daemi.is', 'Sv: Tilboð í brunaþéttingar', '2026-12-10T10:00:00Z'),
    pst(1, BH, 'kunni@daemi.is', BH, 'Tilboð í brunaþéttingar', '2026-12-09T10:00:00Z'),
  ]);
  assert.strictEqual(t.length, 1);
  assert.strictEqual(t[0].stada, 'tilbod_sent');
  assert.strictEqual(t[0].osvarad, false);
  assert.strictEqual(t[0].fjoldi, 2);
});

test('tilbodsTillogur: nýjasti póstur frá mótaðila → i_vidraedum', () => {
  const t = N.tilbodsTillogur([
    pst(2, BH, 'kunni@daemi.is', BH, 'Re: Tilboð í brunaþéttingar', '2026-12-11T10:00:00Z'),
    pst(1, BH, BH, 'kunni@daemi.is', 'Tilboð í brunaþéttingar', '2026-12-09T10:00:00Z'),
  ]);
  assert.strictEqual(t.length, 1);
  assert.strictEqual(t[0].stada, 'i_vidraedum');
  assert.strictEqual(t[0].osvarad, false);
});

test('tilbodsTillogur: ósvarað útboð í Brunahólfs-hólfi → fyrirspurn, osvarad', () => {
  const t = N.tilbodsTillogur([pst(1, BH, 'kunni@daemi.is', BH, 'Útboð: brunavarnir í skóla', '2026-12-11T10:00:00Z')]);
  assert.strictEqual(t.length, 1);
  assert.strictEqual(t[0].stada, 'fyrirspurn');
  assert.strictEqual(t[0].osvarad, true);
});

test('tilbodsTillogur: auglýsing og útboð aðeins í Slökkvitækis-hólfi detta út', () => {
  const t = N.tilbodsTillogur([
    pst(1, BH, 'kunni@daemi.is', BH, 'Tilboð mánaðarins', '2026-12-11T10:00:00Z'),
    pst(2, SL, 'kunni@daemi.is', SL, 'Útboð: brunavarnir í skóla', '2026-12-10T10:00:00Z'),
  ]);
  assert.deepStrictEqual(t, []);
});

test('tilbodsTillogur: skráð þegar, Re:/Sv: sameinast, hamark, sjálfgildi', () => {
  const post = [
    pst(3, BH, BH, 'kunni@daemi.is', 'Sv: Re: Tilboð í brunaþéttingar', '2026-12-12T10:00:00Z'),
    pst(2, BH, BH, 'kunni@daemi.is', 'Tilboð í lagnaleiðir', '2026-12-11T10:00:00Z'),
    pst(1, BH, 'kunni@daemi.is', BH, 'tilboð í brunaþéttingar', '2026-12-10T10:00:00Z'),
  ];
  assert.strictEqual(N.tilbodsTillogur(post).length, 2);                       // án annars viðfangs kastar ekki
  assert.strictEqual(N.tilbodsTillogur(post)[0].fjoldi, 2);                    // forskeyti sameina þráð
  assert.strictEqual(N.tilbodsTillogur(post, { hamark: 1 }).length, 1);
  const eftir = N.tilbodsTillogur(post, { skrad: new Set(['mail:tilboð í brunaþéttingar']) });
  assert.deepStrictEqual(eftir.map((x) => x.efni), ['Tilboð í lagnaleiðir']);
});

test('tilbodsTillogur: þak 5 á ósvarað, svaraðir þræðir komast alltaf með', () => {
  const post = [];
  for (let i = 1; i <= 7; i++) post.push(pst(i, BH, 'kunni@daemi.is', BH, 'Útboð númer ' + i, '2026-12-1' + (i % 10) + 'T10:00:00Z'));
  post.push(pst(20, BH, BH, 'kunni@daemi.is', 'Tilboð A', '2026-11-01T10:00:00Z'));
  post.push(pst(21, BH, BH, 'kunni@daemi.is', 'Tilboð B', '2026-11-02T10:00:00Z'));
  const t = N.tilbodsTillogur(post, { kunniNetfangs: new Map(), hamark: 15 });
  assert.strictEqual(t.filter((x) => x.osvarad).length, 5);
  assert.strictEqual(t.filter((x) => !x.osvarad).length, 2);
});
