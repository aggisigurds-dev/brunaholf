// Próf: Rekstrarskýrslan (netlify/functions/_rekstur.js + rekstrarskyrsla.js), 18.11.2026.
// Reiknireglurnar eru prófaðar á tilbúnum röðum; fallið sjálft á gervi-PostgREST. Ekkert fer í lifandi grunn.
// Raunmæling 18.11.2026: allar 22 talnaraðir fyrir 17.11.2026 stemmdu við SQL á sömu gögnum (sjá commit-skilaboð).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.SUPABASE_URL = 'https://gervi.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'gervilykill';
const R = require('../netlify/functions/_rekstur.js');

const per = (d) => R.timabil(d).map((p) => `${p.k}:${p.fra}..${p.til}`);

test('tímabilin sjö: þriðjudagur í miðjum mánuði', () => {
  assert.deepEqual(per('2026-11-17'), [
    'dag:2026-11-17..2026-11-17', 'vika:2026-11-16..2026-11-17', 'svika:2026-11-09..2026-11-15', 'man:2026-11-01..2026-11-17',
    'm1:2026-10-01..2026-10-31', 'm2:2026-09-01..2026-09-30', 'm3:2026-08-01..2026-08-31']);
  const h = R.timabil('2026-11-17').map((p) => p.heiti.n);
  assert.deepEqual(h, ['17.11', 'VIKAN', 'SÍÐASTA VIKA', 'NÓVEMBER', 'OKTÓBER', 'SEPTEMBER', 'ÁGÚST']);
});

test('tímabilin: mánudagur, sunnudagur og áramót', () => {
  assert.equal(per('2026-11-16')[1], 'vika:2026-11-16..2026-11-16');
  assert.equal(per('2026-11-22')[1], 'vika:2026-11-16..2026-11-22');
  assert.equal(per('2026-11-22')[2], 'svika:2026-11-09..2026-11-15');
  assert.deepEqual(per('2027-01-05').slice(3), ['man:2027-01-01..2027-01-05', 'm1:2026-12-01..2026-12-31', 'm2:2026-11-01..2026-11-30', 'm3:2026-10-01..2026-10-31']);
  assert.equal(per('2028-03-10')[5], 'm2:2028-01-01..2028-01-31');
  assert.equal(per('2028-03-10')[4], 'm1:2028-02-01..2028-02-29'); // hlaupár
  assert.equal(R.fyrstiDagur('2026-11-17'), '2026-08-01');
});

test('sölulína → vara: product_id, nafn úr úttektarlínu, rusl', () => {
  const kort = R.vorurKort([{ id: 5, nafn: 'Léttvatn 6 kg. AB Slökkvitæki', flokkur: 'Slökkvitæki', virkt: true }, { id: 9, nafn: 'Eldvarnateppi', flokkur: 'Teppi', virkt: true }]);
  assert.equal(R.solulinaVara({ product_id: 5 }, kort).id, 5);
  assert.equal(R.solulinaVara({ product_id: '', desc: 'Nýtt · Léttvatn 6 kg. AB Slökkvitæki · −20% afsl.' }, kort).id, 5);
  assert.equal(R.solulinaVara({ desc: 'Vara · Eldvarnateppi' }, kort).id, 9);
  assert.equal(R.solulinaVara({ product_id: 'x1', desc: 'Eldvarnateppi' }, kort), null);
  assert.equal(R.solulinaVara({ desc: 'Yfirferð · Léttvatn 6 kg. AB Slökkvitæki' }, kort), null);
  assert.equal(R.solulinaMagn({ qty: '3' }), 3);
  assert.equal(R.solulinaMagn({ qty: -2 }), -2);
  assert.equal(R.solulinaMagn({ qty: 'tvö' }), 0);
});

test('Slökkvitæki: tekjuregla, verslun eftir greiðsludegi, krafa, ný tæki, verkstæði', () => {
  const p = R.timabil('2026-11-17');
  const s = R.slokkvitaeki(p, {
    voidIds: [100],
    vorur: [{ id: 5, nafn: 'CO₂ 5 kg. Slökkvitæki', flokkur: 'Slökkvitæki', virkt: true }],
    solur: [
      { id: 1, status: 'final', greitt_med: 'kort', upphaed_an_vsk: 1000, created_at: '2026-11-16T10:00:00Z', paid_at: '2026-11-17T09:00:00Z', linur: [{ product_id: 5, qty: 2 }] },
      { id: 2, status: 'final', greitt_med: 'reikningur', upphaed_an_vsk: 5000, created_at: '2026-11-17T11:00:00Z', krafa_sent_at: '2026-11-17T12:00:00Z', linur: [] },
      { id: 3, status: 'final', is_credit: true, credit_of: 100, greitt_med: 'reikningur', upphaed_an_vsk: -700, created_at: '2026-11-17T12:00:00Z' },
      { id: 4, status: 'final', is_credit: true, credit_of: 2, greitt_med: 'reikningur', upphaed_an_vsk: -500, created_at: '2026-11-17T13:00:00Z' },
      { id: 5, status: 'void', greitt_med: 'kort', upphaed_an_vsk: 9999, created_at: '2026-11-17T10:00:00Z', krafa_sent_at: '2026-11-17T10:00:00Z' },
      { id: 6, status: 'drog', greitt_med: 'reikningur', upphaed_an_vsk: 400, created_at: '2026-11-17T10:00:00Z' },
    ],
    verkbeidnir: [
      { id: 10, status: 'received', created_at: '2026-11-17T08:00:00Z' },
      { id: 11, status: 'ready', created_at: '2026-11-10T08:00:00Z' },
      { id: 12, status: 'collected', created_at: '2026-11-03T08:00:00Z', pickup: '2026-11-17' },
      { id: 13, status: 'eytt', created_at: '2026-11-17T08:00:00Z' },
    ],
    verklidur: [{ job_id: 10 }, { job_id: 10 }, { job_id: 11 }, { job_id: 12 }, { job_id: 12, status: 'eytt' }, { job_id: 13 }],
    uttektir: [{ doc_date: '2026-11-17' }, { doc_date: '2026-11-17', is_duplicate: true }],
    paydaySl: [{ status: 'PAID', paid_date: '2026-11-17', amount_ex: 8000 }, { status: 'CREDIT', paid_date: '2026-11-17', amount_ex: 99 }],
  });
  assert.equal(s.tekjur[0], 5000 - 500, 'kredit á ógilda sölu (id 3) úti, kredit á lifandi sölu dregið frá');
  assert.equal(s.tekjur[1], 1000 + 4500);
  assert.equal(s.verslun[0], 1000, 'kortasala stofnuð 16.11 en greidd 17.11 telst 17.11');
  assert.equal(s.krafa[0], 5000);
  assert.equal(s.reikn[0], 1, 'kreditnóta er ekki reikningur');
  assert.equal(s.sent[0], 5000, 'ógild sala telst ekki send');
  assert.equal(s.ny[1], 2);
  assert.deepEqual(s.verkstaedi, { nu: 2, bida: 1 });
  assert.equal(s.inn[0], 2, 'eydd verkbeiðni telst ekki');
  assert.equal(s.ut[0], 1, 'eytt tæki telst ekki');
  assert.equal(s.uttekt[0], 1);
  assert.equal(s.greitt[0], 8000);
  assert.equal(s.greittN[0], 1);
});

test('Brunahólf: rukkanlegir tímar, taxti, NLSH-afrit, studull, Heklureitur, bókun, greitt', () => {
  const p = R.timabil('2026-11-17');
  const done = (project_name, serial_number, category_group, execution_date) => ({ project_name, serial_number, category_group, execution_date, registration_status: 'Done' });
  const b = R.brunaholf(p, {
    pricing: [{ worksite_name: 'Orkureitur', dagvinna_rate: 10500, effective_from: '2026-01-01' }, { worksite_name: 'orkureitur ', dagvinna_rate: 9000, effective_from: '2025-01-01' }],
    timavera: [
      { date: '2026-11-17', hours: 8, project: 'Orkureitur' },
      { date: '2026-11-17', hours: 2, project: 'Tindasel' },
      { date: '2026-11-17', hours: 5, project: 'Brunahólf almennt' },
      { date: '2026-11-17', hours: 6, project: 'Landsspitalinn' },
      { date: '2026-11-17', hours: 4, project: 'Veikindi' },
    ],
    ajour: [
      done('NLSH 5-6. hæð', 'A1', 'Plast Ø20-34', '2026-11-17'),
      done('NLSH 5-6. hæð', 'A2', 'Plast Ø20-34', '2026-11-17'),
      done('NLSH 5-6. hæð', 'A2', 'Plast Ø20-34', '2026-11-17'), // sama gat, önnur gátlistalína
      done('NLSH 5-6. hæð', 'G1', 'Gólf Ø160-200', '2026-11-17'),
      done('NLSH 5-6. hæð · gatakort', 'A1', 'Plast Ø20-34', '2026-11-17'), // afrit, sleppt
      done('Heklureitur', 'H1', 'Gat Ø1210-1300', '2026-11-17'),
      { ...done('Heklureitur', 'H2', 'Gat Ø0-31', null), checked_date: '2026-11-17' }, // engin execution_date → ekki í Heklu-uppgjöri
      { ...done('Skúlagata 26', 'S1', 'Gat Ø0-31', '2026-11-17'), registration_status: 'Published' },
    ],
    holeRates: [
      { scope: 'generic', size_min_mm: 1210, size_max_mm: 1259, rate_an_vsk: 50000 },
      { scope: 'heklureitur', size_min_mm: 1210, size_max_mm: 1259, rate_an_vsk: 60000 },
      { scope: 'generic', size_min_mm: 0, size_max_mm: 31, rate_an_vsk: 2900 },
    ],
    drog: [{ worksite_name: 'Orkureitur', work_month: '2026-10', total_m_vsk: 124000 }],
    sentMeta: [{ inv_key: 'draftinv|Orkureitur|2026-10', sent: true, sent_at: '2026-11-17T10:00:00Z' }, { inv_key: 'timavera|X|2026-10', sent: true, sent_at: '2026-11-17T10:00:00Z' }],
    paydayBh: [{ status: 'PAID', greidsla_date: '2026-11-17', hofudstoll: 100000 }],
  });
  assert.equal(b.klst[0], 10, 'almennt, veikindi og gata-verk (Landspítalinn) eru ekki rukkanlegir tímar');
  assert.equal(b.tima[0], 8 * 10500 + 2 * 9951, 'nýjasti taxti verkstaðar, annars 9.951');
  assert.equal(b.got[0], 5, 'stök göt: A1, A2, G1 (NLSH), H1, H2 — afritið og óklárað úti');
  assert.equal(b.lshG[0], 3);
  // plast: 2 stakar × 0,5 × 7.166 ; gólf 1.2: 1 × 56.224 (heilt) → án vsk
  assert.equal(Math.round(b.lshV[0]), Math.round((2 * 0.5 * 7166 + 56224) / 1.24));
  assert.equal(b.hekG[0], 1, 'aðeins Gat*-raðir með execution_date');
  assert.equal(b.hekV[0], 60000, 'eigin verðskrá Heklureits gengur fyrir generic');
  assert.equal(b.bokun[0], 100000, 'drög m. vsk ÷ 1,24; aðrir lyklar en draftinv ekki taldir');
  assert.equal(b.bokunN[0], 1);
  assert.equal(b.greitt[0], 100000);
  assert.equal(b.virdi[0], b.tima[0] + b.lshV[0] + b.hekV[0]);
});

test('skýrslan: dagleg röð 30 daga og samanburður vikudaga', () => {
  const s = R.skyrsla('2026-11-17', {
    solur: [{ id: 1, status: 'final', greitt_med: 'kort', upphaed_an_vsk: 300, created_at: '2026-11-17T10:00:00Z' },
      { id: 2, status: 'final', greitt_med: 'kort', upphaed_an_vsk: 200, created_at: '2026-11-10T10:00:00Z' }],
    timavera: [{ date: '2026-11-16', hours: 1, project: 'Tindasel' }],
  });
  assert.equal(s.rod.length, 30);
  assert.equal(s.rod[29].d, '2026-11-17');
  assert.equal(s.rod[0].d, '2026-10-19');
  assert.deepEqual(s.samanburdur.dag.nu, { sl: 300, bh: 0 });
  assert.deepEqual(s.samanburdur.dag.fyrr, { sl: 200, bh: 0 });
  assert.equal(s.samanburdur.dag.merki, 'þri. 10.11');
  assert.deepEqual(s.samanburdur.vika.nu, { sl: 300, bh: 9951 });
  assert.equal(s.badir.tekjur[0], 300);
});

test('ajourNyjast: sami dagur og talan — afrit og hrátt execution_date ráða ekki', () => {
  assert.equal(R.ajourDags({ project_name: 'NLSH 5-6. hæð', registration_status: 'Done', execution_date: '2026-10-30', checked_date: '2026-11-23' }), '2026-11-23');
  assert.equal(R.ajourDags({ project_name: 'Heklureitur', registration_status: 'Done', execution_date: '2026-11-12', checked_date: '2026-11-20' }), '2026-11-12');
  assert.equal(R.ajourDags({ project_name: 'NLSH 5-6. hæð · gatakort', registration_status: 'Done', execution_date: '2026-11-30' }), null);
  assert.equal(R.ajourDags({ project_name: 'NLSH 5-6. hæð', registration_status: 'Published', checked_date: '2026-11-24' }), null);
  assert.equal(R.ajourNyjast([
    { project_name: 'NLSH 5-6. hæð · gatakort', registration_status: 'Done', execution_date: '2026-11-30', checked_date: '2026-11-30' },
    { project_name: 'NLSH 5-6. hæð', registration_status: 'Done', execution_date: null, checked_date: '2026-11-23' },
    { project_name: 'Heklureitur', registration_status: 'Done', execution_date: '2026-11-12', checked_date: '2026-11-20' },
  ]), '2026-11-23');
  assert.equal(R.ajourNyjast([]), null);
});

// ---- fallið: aðgangur ----
const LEYND = 'leynd-session-lykill';
const PW = '2026-10-19T12:00:00Z';
function toki(uid, leynd = LEYND) {
  const gogn = Buffer.from(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + 3600, v: PW })).toString('base64url');
  return gogn + '.' + crypto.createHmac('sha256', leynd).update(gogn).digest('base64url');
}
function gervi() {
  const notendur = { 1: { id: 1, nafn: 'Agnar S', rola: 'Admin', virkur: true }, 2: { id: 2, nafn: 'Starfs M', rola: 'Starfsmaður', virkur: true } };
  return async (url) => {
    const u = new URL(url);
    const t = u.pathname.replace('/rest/v1/', '');
    const svar = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
    if (t === 'hub_adgangar_stilling') return svar([{ session_secret: LEYND, pw_changed_at: PW }]);
    if (t === 'hub_adgangar') { const id = (u.searchParams.get('id') || '').replace('eq.', ''); return svar(notendur[id] ? [notendur[id]] : []); }
    if (t === 'solur' && (u.searchParams.get('status') || '') === '') return svar([{ id: 1, status: 'final', greitt_med: 'kort', upphaed_an_vsk: 1234, created_at: '2026-11-17T10:00:00Z' }]);
    return svar([]);
  };
}
async function kalla(ev) {
  const fyrri = global.fetch;
  global.fetch = gervi();
  try { const r = await require('../netlify/functions/rekstrarskyrsla.js').handler(ev); return { status: r.statusCode, body: JSON.parse(r.body) }; }
  finally { global.fetch = fyrri; }
}
const ev = (t, qs) => ({ httpMethod: 'GET', headers: t ? { cookie: 'hub_user=' + encodeURIComponent(t) } : {}, queryStringParameters: qs || {} });

test('fallið: óinnskráður og fölsuð undirritun fá 401, starfsmaður 403, stjórnandi 200', async () => {
  assert.equal((await kalla(ev())).status, 401);
  assert.equal((await kalla(ev(toki(1, 'röng')))).status, 401);
  assert.equal((await kalla(ev(toki(2)))).status, 403);
  const ok = await kalla(ev(toki(1), { dagur: '2026-11-17' }));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.dagur, '2026-11-17');
  assert.equal(ok.body.sl.tekjur[0], 1234);
  assert.equal(ok.body.timabil.length, 7);
});

test('fallið: aðeins GET og dagur innan bils', async () => {
  const r = await require('../netlify/functions/rekstrarskyrsla.js').handler({ httpMethod: 'POST', headers: {} });
  assert.equal(r.statusCode, 405);
  assert.equal((await kalla(ev(toki(1), { dagur: '2099-01-01' }))).status, 400);
  assert.equal((await kalla(ev(toki(1), { dagur: '2026-04-30' }))).status, 400);
  assert.equal((await kalla(ev(toki(1), { dagur: '2026-06-31' }))).status, 400, 'ómögulegur dagur');
  assert.equal((await kalla(ev(toki(1), { dagur: '2026-13-01' }))).status, 400, 'ómögulegur mánuður');
});

test('rýni 18.11: kredit án is_credit á ógilda sölu, NLSH eftir checked_date, tóm serial', () => {
  const p = R.timabil('2026-11-17');
  const s = R.slokkvitaeki(p, {
    voidIds: [100],
    solur: [
      { id: 1, status: 'final', greitt_med: 'reikningur', upphaed_an_vsk: 5000, created_at: '2026-11-17T11:00:00Z' },
      { id: 2, status: 'final', credit_of: 100, greitt_med: 'reikningur', upphaed_an_vsk: -700, created_at: '2026-11-17T12:00:00Z' },
    ],
  });
  assert.equal(s.tekjur[0], 5000, 'röð sem vísar á ógilda sölu er úti þótt is_credit vanti (_tekjur.cjs)');
  const nl = (serial_number, category_group, execution_date, checked_date) =>
    ({ project_name: 'NLSH 5-6. hæð', serial_number, category_group, execution_date, checked_date, registration_status: 'Done' });
  const b = R.brunaholf(p, {
    ajour: [
      nl('A1', 'Plast Ø20-34', '2026-10-30', '2026-11-03'), // framkvæmt í okt., yfirfarið í nóv. → nóvember
      nl('A2', ' Plast Ø20-34 ', '2026-11-03', null),        // ekkert checked_date → execution_date; flokkur snyrtur
      nl('', 'Plast Ø20-34', '2026-11-03', null),            // tómt serial → ekki talið
    ],
  });
  assert.equal(b.lshG[3], 2, 'nóvember: A1 (eftir checked_date) og A2');
  assert.equal(b.lshG[4], 0, 'október: ekkert');
  assert.equal(Math.round(b.lshV[3]), Math.round(2 * 0.5 * 7166 / 1.24));
});

// ---- 22.11.2026: kreditnótur miðast við dagsetningu FRUMSÖLUNNAR (Agnar: „0 fellur bara út“) ----
test('kredit í öðrum mánuði en frumsala: nettó 0 í mánuði frumsölunnar og 0 í mánuði nótunnar (tekjur, ný tæki, verslun)', () => {
  const p = R.timabil('2026-11-17');   // m1 = október, man = nóvember
  const vorur = [{ id: 5, nafn: 'CO₂ 5 kg. Slökkvitæki', flokkur: 'Slökkvitæki', virkt: true }];
  const s = R.slokkvitaeki(p, {
    vorur,
    solur: [
      { id: 1, status: 'final', greitt_med: 'kort', upphaed_an_vsk: 1000, created_at: '2026-10-20T10:00:00Z', paid_at: '2026-10-21T10:00:00Z', linur: [{ product_id: 5, qty: 2 }] },
      { id: 2, status: 'final', is_credit: true, credit_of: 1, greitt_med: 'kort', upphaed_an_vsk: -1000, created_at: '2026-11-05T10:00:00Z', paid_at: '2026-11-05T10:00:00Z', linur: [{ product_id: 5, qty: -2 }] },
    ],
  });
  assert.equal(s.tekjur[4], 0, 'október (frumsalan): salan og nótan jafnast út');
  assert.equal(s.tekjur[3], 0, 'nóvember (nótan): ekkert');
  assert.equal(s.ny[4], 0); assert.equal(s.ny[3], 0, 'ný tæki fylgja frumsölunni líka');
  assert.equal(s.verslun[4], 0); assert.equal(s.verslun[3], 0, 'verslun: nótan á greiðsludag frumsölunnar');
  assert.equal(s.kreditAnFrumsolu, 0);
});

test('hluta-kredit: mismunurinn er eftir í mánuði frumsölunnar; frumsala sótt sér (g.frumsolur) þegar hún er fyrir gluggann', () => {
  const p = R.timabil('2026-11-17');
  const a = R.slokkvitaeki(p, {
    solur: [
      { id: 1, status: 'final', greitt_med: 'reikningur', upphaed_an_vsk: 1000, created_at: '2026-10-20T10:00:00Z' },
      { id: 2, status: 'final', credit_of: 1, greitt_med: 'reikningur', upphaed_an_vsk: -300, created_at: '2026-11-05T10:00:00Z' },
    ],
  });
  assert.equal(a.tekjur[4], 700, 'október: 1000 − 300'); assert.equal(a.tekjur[3], 0);
  // frumsalan er ekki í lestrinum (fyrir gluggann) en kemur úr g.frumsolur → nótan fer samt á mánuð frumsölunnar (ágúst = m3)
  const b = R.slokkvitaeki(p, {
    solur: [{ id: 2, status: 'final', credit_of: 99, greitt_med: 'reikningur', upphaed_an_vsk: -300, created_at: '2026-11-05T10:00:00Z' }],
    frumsolur: [{ id: 99, created_at: '2026-08-14T10:00:00Z', paid_at: null }],
  });
  assert.equal(b.tekjur[6], -300, 'ágúst'); assert.equal(b.tekjur[3], 0, 'ekki í mánuði nótunnar'); assert.equal(b.kreditAnFrumsolu, 0);
});

test('kredit án frumsölu: eigin dagur og talin í kreditAnFrumsolu (aldrei þögult); kredit á bakfærða sölu er úti og ekki talin', () => {
  const p = R.timabil('2026-11-17');
  const s = R.slokkvitaeki(p, {
    voidIds: [50],
    solur: [
      { id: 2, status: 'final', is_credit: true, greitt_med: 'reikningur', upphaed_an_vsk: -200, created_at: '2026-11-05T10:00:00Z' },      // is_credit án credit_of
      { id: 3, status: 'final', credit_of: 777, greitt_med: 'reikningur', upphaed_an_vsk: -100, created_at: '2026-11-06T10:00:00Z' },          // frumsala finnst ekki
      { id: 4, status: 'final', credit_of: 50, greitt_med: 'reikningur', upphaed_an_vsk: -900, created_at: '2026-11-07T10:00:00Z' },           // bakfærð frumsala
    ],
  });
  assert.equal(s.tekjur[3], -300, 'eigin dagur: −200 −100; −900 (bakfært) úti');
  assert.equal(s.kreditAnFrumsolu, 2);
});

// ---- „Hvernig gengur reksturinn?“: sjö tímabil og innheimta ----
test('manudir: sex heilir mánuðir á undan + líðandi mánuður til dags, líka yfir áramót og hlaupár', () => {
  const t = R.manudir('2026-11-22').map((p) => `${p.fra}..${p.til}`);
  assert.deepEqual(t, ['2026-05-01..2026-05-31', '2026-06-01..2026-06-30', '2026-07-01..2026-07-31', '2026-08-01..2026-08-31', '2026-09-01..2026-09-30', '2026-10-01..2026-10-31', '2026-11-01..2026-11-22']);
  assert.equal(R.manudir('2028-03-10')[5].til, '2028-02-29');
  assert.equal(R.manudir('2027-01-05')[0].fra, '2026-07-01');
  assert.equal(R.manudir('2026-11-22').length, 7);
});

test('innheimta: hlutfall = greitt ÷ (greitt + gjaldfallið), handmerkt greitt innan 120 d telst, miðgildi greiðsludaga síðustu 90 d', () => {
  const idag = '2026-11-22';
  const inv = (tilv, status, utg, gj, gr, kr) => ({ tilvisun: tilv, status, utgafudagur: utg, gjalddagi: gj, greidsla_date: gr, hofudstoll: kr });
  const radir = [
    inv('1', 'PAID', '2026-10-01', '2026-10-15', '2026-10-11', 800),     // 10 d
    inv('2', 'PAID', '2026-10-05', '2026-10-19', '2026-10-25', 100),     // 20 d
    inv('3', 'PAID', '2026-10-06', '2026-10-20', '2026-10-09', 100),     // 3 d
    inv('4', 'SENT', '2026-10-10', '2026-10-24', null, 100),             // gjaldfallinn, 29 d → ekki yfir 45
    inv('5', 'SENT', '2026-08-01', '2026-08-15', null, 50),              // gjaldfallinn, yfir 45 d
    inv('6', 'SENT', '2026-11-18', '2026-12-02', null, 700),             // ekki fallinn
    inv('7', 'SENT', '2026-10-02', '2026-10-16', null, 300),             // handmerktur greiddur 13.10 → greiddur
    inv('8', 'CANCELLED', '2026-10-02', '2026-10-16', null, 9999),       // telst hvorki
    inv('9', 'PAID', '2026-05-01', '2026-05-15', '2026-05-20', 5000),    // fyrir gluggann (frá 30.06)
  ];
  const hand = [{ inv_key: 'payday|7', paid: true, paid_at: '2026-10-13T08:00:00Z' }, { inv_key: 'payday|4', paid_at: '2027-01-01T00:00:00Z' }, { inv_key: 'payday|5', paid: false, hidden: true }];
  const i = R.innheimta(radir, hand, idag, '2026-06-30');
  assert.equal(i.greitt_kr, 800 + 100 + 100 + 300); assert.equal(i.greitt_n, 4); assert.equal(i.hand_n, 1);
  assert.equal(i.gjaldfallid_kr, 100); assert.equal(i.gjaldfallid_n, 1); assert.equal(i.yfir45_kr, 0, 'reikningur 5 er FALINN í Kröfu yfirliti → ekki gjaldfallinn (sama mengi og „Ógreitt núna“)'); assert.equal(i.falid_n, 1);
  assert.equal(i.ogreitt_kr, 800, 'gjaldfallið (100) + ekki fallið (700)');
  assert.equal(i.hlutfall, Math.round(1000 * 1300 / 1400) / 10);
  assert.equal(i.hradi_n, 4); assert.equal(i.hradi_midgildi, 10.5, 'miðgildi af 3, 10, 11 (handmerkt 13.10 − 02.10) og 20 dögum');
  // allt tómt → hlutfall og hraði eru null (ómælt), ekki 0
  const t = R.innheimta([], [], idag, '2026-06-30');
  assert.equal(t.hlutfall, null); assert.equal(t.hradi_midgildi, null);
});

test('rekstur-manudir: 401/403/405, stjórnandi fær sjö mánuði og innheimtu; innheimta ómæld ef lesturinn skilar engu', async () => {
  const fyrri = global.fetch;
  const grunn = gervi();
  global.fetch = async (url) => {
    const u = new URL(url);
    const t = u.pathname.replace('/rest/v1/', '');
    const svar = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
    if (t === 'timavera_entries' && (u.searchParams.get('select') || '').includes('hours')) return svar([{ date: new Date().toISOString().slice(0, 10), hours: 8, project: 'Verk A' }]);
    if (t === 'invoices' && u.searchParams.get('status') === 'in.(PAID,SENT)') return svar([{ tilvisun: '1', status: 'PAID', utgafudagur: '2026-10-01', gjalddagi: '2026-10-15', greidsla_date: '2026-10-11', hofudstoll: 1000 }]);
    if (t === 'invoices' && u.searchParams.get('status') === 'eq.PAID') return svar([{ status: 'PAID', greidsla_date: '2026-10-11', hofudstoll: 1000 }]);
    if (t === 'skr_hub_skraningar' && (u.searchParams.get('select') || '').includes('project_name')) return svar([{ project_name: 'Heklureitur', serial_number: 'A1', category_group: 'Gat Ø20-34', execution_date: '2026-10-11', checked_date: null, registration_status: 'Done' }]);
    return grunn(url);
  };
  try {
    const RM = require('../netlify/functions/rekstur-manudir.js');
    assert.equal((await RM.handler({ httpMethod: 'GET', headers: {} })).statusCode, 401);
    assert.equal((await RM.handler(ev(toki(2)))).statusCode, 403);
    assert.equal((await RM.handler({ httpMethod: 'POST', headers: {} })).statusCode, 405);
    const r = await RM.handler(ev(toki(1)));
    assert.equal(r.statusCode, 200);
    const j = JSON.parse(r.body);
    assert.equal(j.man.length, 7); assert.equal(j.man[6].til, j.idag);
    assert.equal(j.man[6].unnid > 0, true, 'tímar í tímaskýrslu skila Unnið (líðandi mánuður)');
    assert.equal(j.innheimta.greitt_kr, 1000); assert.equal(j.innheimta.hlutfall, 100);
    // lesturinn skilar engu → fallið BREGST með ástæðu (502) í stað þess að gefa 0 — SL-hliðin segir þá „ómælt“ (rýni 22.11)
    global.fetch = grunn;
    const r2 = await RM.handler(ev(toki(1)));
    assert.equal(r2.statusCode, 502); assert.match(JSON.parse(r2.body).villa, /Tímaveru-lesturinn skilaði engu/);
    // Tímavera til en Payday-greiðslur ekki → líka ómælt
    global.fetch = async (url) => { const u = new URL(url); const t = u.pathname.replace('/rest/v1/', ''); if (t === 'timavera_entries' && (u.searchParams.get('select') || '').includes('hours')) return { ok: true, status: 200, json: async () => [{ date: '2026-11-10', hours: 8, project: 'Verk A' }], text: async () => '[]' }; if (t === 'skr_hub_skraningar' && (u.searchParams.get('select') || '').includes('project_name')) return { ok: true, status: 200, json: async () => [{ project_name: 'Heklureitur', serial_number: 'A1', category_group: 'Gat Ø20-34', execution_date: '2026-10-11', registration_status: 'Done' }], text: async () => '[]' }; return grunn(url); };
    const r3 = await RM.handler(ev(toki(1)));
    assert.equal(r3.statusCode, 502); assert.match(JSON.parse(r3.body).villa, /Greiðslulesturinn skilaði engu/);
  } finally { global.fetch = fyrri; }
});

test('kredit með annan greitt_med en frumsalan: greiðslumáti FRUMSÖLUNNAR ræður (verslun jafnast út)', () => {
  const p = R.timabil('2026-11-17');
  const s = R.slokkvitaeki(p, { solur: [
    { id: 1, status: 'final', greitt_med: 'kort', upphaed_an_vsk: 1000, created_at: '2026-10-20T10:00:00Z', paid_at: '2026-10-20T10:00:00Z' },
    { id: 2, status: 'final', credit_of: 1, greitt_med: 'reikningur', upphaed_an_vsk: -1000, created_at: '2026-11-05T10:00:00Z' },
  ] });
  assert.equal(s.verslun[4], 0, 'október: salan (kort) og nótan (skráð á reikning) jafnast út í versluninni'); assert.equal(s.tekjur[4], 0);
});

test('ferskleiki Ajour: nýjast er dagurinn sem talan notar, ekki execution_date á afritinu', async () => {
  const fyrri = global.fetch;
  const svar = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
  global.fetch = async (url) => {
    const u = new URL(url);
    const t = u.pathname.replace('/rest/v1/', '');
    const sel = u.searchParams.get('select') || '';
    if (t === 'skr_hub_skraningar' && sel.includes('project_name')) return svar([
      { project_name: 'NLSH 5-6. hæð · gatakort', serial_number: 'X', category_group: 'Plast Ø20-34', execution_date: '2026-11-30', checked_date: '2026-11-30', registration_status: 'Done' },
      { project_name: 'NLSH 5-6. hæð', serial_number: 'A', category_group: 'Plast Ø20-34', execution_date: null, checked_date: '2026-11-23', registration_status: 'Done' },
      { project_name: 'Heklureitur', serial_number: 'H', category_group: 'Gat Ø20-34', execution_date: '2026-11-12', checked_date: null, registration_status: 'Done' },
    ]);
    if (t === 'skr_hub_skraningar' && sel === 'imported_at') return svar([{ imported_at: '2026-11-23T21:12:11Z' }]);
    return svar([]);
  };
  try {
    const RS = require('../netlify/functions/rekstrarskyrsla.js');
    const r = await RS._saekja('2026-11-24');
    assert.equal(r.ferskleiki.ajour.nyjast, '2026-11-23');
    assert.equal(r.ferskleiki.ajour.innlestur, '2026-11-23T21:12:11Z');
  } finally { global.fetch = fyrri; }
});

test('saekja(bhAdeins): SL-töflur eru EKKI sóttar (lat) — bilun í þeim fellir ekki Brunahólfshlutann', async () => {
  const fyrri = global.fetch; const sott = [];
  global.fetch = async (url) => {
    const t = new URL(url).pathname.replace('/rest/v1/', ''); sott.push(t);
    if (['solur', 'vorur', 'verkbeidnir', 'verklidur', 'customer_documents', 'payday_invoices_slokk', 'invoice_drafts'].includes(t)) return { ok: false, status: 500, text: async () => 'boom', json: async () => ({}) };
    return { ok: true, status: 200, json: async () => [], text: async () => '[]' };
  };
  try {
    const RS = require('../netlify/functions/rekstrarskyrsla.js');
    const r = await RS._saekja('2026-11-17', { fra: '2026-05-01', bhAdeins: true });
    assert.ok(r.gogn && Array.isArray(r.gogn.timavera));
    for (const t of ['solur', 'vorur', 'verkbeidnir', 'verklidur', 'customer_documents', 'payday_invoices_slokk', 'invoice_drafts']) assert.equal(sott.includes(t), false, t + ' sleppt');
  } finally { global.fetch = fyrri; }
});

test('saekja: Ajour-síðurnar eru sóttar samhliða og skila sömu röðum í sömu röð og síða fyrir síðu', async () => {
  const fyrri = global.fetch;
  const N = 2345;
  const allar = Array.from({ length: N }, (_, i) => ({ project_name: 'NLSH 5-6. hæð', serial_number: 'A' + i, category_group: 'Plast Ø20-34', execution_date: null, checked_date: '2026-11-23', registration_status: 'Done' }));
  const keyra = async (talning) => {
    let inni = 0, mest = 0;
    global.fetch = async (url, init = {}) => {
      const u = new URL(url);
      const ajour = u.pathname.endsWith('/skr_hub_skraningar') && (u.searchParams.get('select') || '').includes('project_name');
      if (ajour && init.method === 'HEAD') return { ok: talning, status: talning ? 206 : 500, headers: { get: () => (talning ? '0-0/' + N : null) } };
      if (!ajour) return { ok: true, status: 200, json: async () => [], text: async () => '[]' };
      const [a, b] = String(init.headers.Range).split('-').map(Number);
      inni += 1; mest = Math.max(mest, inni);
      await new Promise((r) => setTimeout(r, a === 0 ? 20 : 2));   // fyrsta síðan svarar síðust
      inni -= 1;
      return { ok: true, status: 200, json: async () => allar.slice(a, b + 1), text: async () => '' };
    };
    const RS = require('../netlify/functions/rekstrarskyrsla.js');
    const r = await RS._saekja('2026-11-24', { fra: '2026-05-01', bhAdeins: true });
    return { radir: r.gogn.ajour, mest };
  };
  try {
    const hratt = await keyra(true), haegt = await keyra(false);
    assert.equal(hratt.mest, 3, 'þrjár síður í einu'); assert.equal(haegt.mest, 1, 'bregðist talningin er sótt í röð');
    assert.deepEqual(hratt.radir, allar); assert.deepEqual(haegt.radir, allar);
  } finally { global.fetch = fyrri; }
});

// ---- Tekjuliðir Slökkvitækis (fasi 3, 22.11.2026): þunnt gegnumstreymi á slokkvitaeki /api/tekjulidir ----
test('tekjulidir: aðeins stjórnandi (401/403/405), kaka áfram (aðeins hub_user), 200 gegnum, SL-villa/óvænt snið/net → 502 með ástæðu (aldrei tölur)', async () => {
  const fyrri = global.fetch; const grunn = gervi(); const sott = [];
  const flokkar = Array.from({ length: 15 }, (_, i) => ({ id: String(i + 1).padStart(2, '0'), heiti: 'F' + i, man: {}, samtals: 0, topp: [] }));
  let hamur = 'ok';
  global.fetch = async (url, init = {}) => {
    const u = new URL(url);
    if (u.hostname.includes('slokkvitaeki')) {
      sott.push({ slod: u.pathname, kaka: (init.headers || {}).cookie, signal: !!init.signal });
      if (hamur === 'net') throw new Error('net niðri');
      if (hamur === 'lokad') return { ok: false, status: 401, json: async () => ({ error: 'Innskráning starfsmanns vantar' }) };
      if (hamur === 'tomt') return { ok: false, status: 503, json: async () => ({ error: 'Tekjuliðir ómældir — vörulistalesturinn skilaði engu' }) };
      if (hamur === 'snid') return { ok: true, status: 200, json: async () => ({ flokkar: [] }) };
      return { ok: true, status: 200, json: async () => ({ manudir: ['2026-10', '2026-11'], flokkar, samtals: 123, stemmir: true }) };
    }
    return grunn(url, init);
  };
  try {
    const TLF = require('../netlify/functions/tekjulidir.js');
    assert.equal((await TLF.handler({ httpMethod: 'GET', headers: {} })).statusCode, 401);
    assert.equal((await TLF.handler(ev(toki(2)))).statusCode, 403);
    assert.equal((await TLF.handler({ httpMethod: 'POST', headers: {} })).statusCode, 405);
    assert.equal(sott.length, 0, 'ekkert kall á slokkvitaeki án stjórnanda');
    const t = toki(1);
    const r = await TLF.handler({ httpMethod: 'GET', headers: { cookie: 'annad=1; hub_user=' + encodeURIComponent(t) + '; fleira=2' }, queryStringParameters: {} });
    assert.equal(r.statusCode, 200); const j = JSON.parse(r.body); assert.equal(j.flokkar.length, 15); assert.equal(j.samtals, 123);
    assert.equal(sott[0].slod, '/api/tekjulidir'); assert.equal(sott[0].kaka, 'hub_user=' + encodeURIComponent(t), 'aðeins hub_user fer áfram'); assert.equal(sott[0].signal, true, '8 s tímamörk');
    for (const [h, vaent] of [['lokad', /svaraði 401/], ['tomt', /vörulistalesturinn skilaði engu/], ['snid', /óvænt snið/], ['net', /náðist ekki/]]) {
      hamur = h;
      const x = await TLF.handler({ httpMethod: 'GET', headers: { cookie: 'hub_user=' + encodeURIComponent(t) }, queryStringParameters: {} });
      assert.equal(x.statusCode, 502, h); assert.match(JSON.parse(x.body).villa, vaent, h); assert.equal(JSON.parse(x.body).flokkar, undefined, h + ': engar tölur');
    }
  } finally { global.fetch = fyrri; }
});

test('rekstrarskyrsla.html: tekjuliðakaflinn, tenglarnir og hnappurinn í Fjármála-yfirliti eru til; kaflinn er innan #efni (aðeins stjórnandi) og lesinn úr /api/tekjulidir', () => {
  const fs = require('node:fs'), path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'rekstrarskyrsla.html'), 'utf8');
  const efni = html.slice(html.indexOf('<div id="efni"'), html.indexOf('</main>'));
  assert.match(efni, /<section[^>]*id="tekjulidir"/, 'kaflinn er innan #efni');
  assert.match(html, /\/api\/tekjulidir/); assert.match(html, /location\.hash/); assert.match(html, /href="\/#fjarmalyfirlit"[^>]*>← Fjármála-yfirlit/); assert.match(html, /href="\/#krofuyfirlit"[^>]*>Kröfu yfirlit/);
  assert.match(html, /window\.RekstrarTekjulidir\.hlada\(\)/, 'teikna() ræsir kaflann');
  assert.match(html, /overflow-x:\s*auto/, 'taflan skrunar lárétt innan kassa');
  const fj = fs.readFileSync(path.join(__dirname, '..', 'fjarmalyfirlit.html'), 'utf8');
  assert.match(fj, /<a class="boss-btn[^"]*" href="\/rekstur#tekjulidir" target="_top"[^>]*>📊 Tekjuliðir<\/a>/);
});

test('rekstur-yfirlit (Fjármála-yfirlit): gegnumstreymi á slokkvitaeki — aðeins stjórnandi, kaka áfram, bilun → 502 með ástæðu; síðan ræsir það eftir render og sýnir „ómælt“ við bilun', async () => {
  const fyrri = global.fetch; const grunn = gervi(); const sott = []; let hamur = 'ok';
  global.fetch = async (url, init = {}) => {
    const u = new URL(url);
    if (u.hostname.includes('slokkvitaeki')) {
      sott.push({ slod: u.pathname, kaka: (init.headers || {}).cookie, signal: !!init.signal });
      if (hamur === 'net') throw new Error('net niðri');
      if (hamur === 'snid') return { ok: true, status: 200, json: async () => ({ x: 1 }) };
      return { ok: true, status: 200, json: async () => ({ slokkvitaeki: { man: [], setning: { setning: 'Nóvember til dags: unnið 2,10 m' } }, brunaholf: { man: [] } }) };
    }
    return grunn(url, init);
  };
  try {
    const RY = require('../netlify/functions/rekstur-yfirlit.js');
    assert.equal((await RY.handler({ httpMethod: 'GET', headers: {} })).statusCode, 401);
    assert.equal((await RY.handler(ev(toki(2)))).statusCode, 403);
    assert.equal(sott.length, 0);
    const t = toki(1);
    const r = await RY.handler({ httpMethod: 'GET', headers: { cookie: 'a=1; hub_user=' + encodeURIComponent(t) }, queryStringParameters: {} });
    assert.equal(r.statusCode, 200); assert.equal(sott[0].slod, '/api/rekstur-yfirlit'); assert.equal(sott[0].kaka, 'hub_user=' + encodeURIComponent(t)); assert.equal(sott[0].signal, true);
    for (const [h, vaent] of [['snid', /óvænt snið/], ['net', /náðist ekki/]]) {
      hamur = h; const x = await RY.handler({ httpMethod: 'GET', headers: { cookie: 'hub_user=' + encodeURIComponent(t) }, queryStringParameters: {} });
      assert.equal(x.statusCode, 502, h); assert.match(JSON.parse(x.body).villa, vaent, h);
    }
  } finally { global.fetch = fyrri; }
  const fs = require('node:fs'), path = require('node:path');
  const fj = fs.readFileSync(path.join(__dirname, '..', 'fjarmalyfirlit.html'), 'utf8');
  assert.match(fj, /id="fy-rekstur"/); assert.match(fj, /fetch\('\/api\/rekstur-yfirlit'/); assert.match(fj, /render\(d, nlsh, Date\.now\(\)\);\s*fyReksturHlada\(\);/);
  assert.match(fj, /ómælt — '\+esc/, 'ómælt með ástæðu'); assert.match(fj, /félögin aldrei lögð saman/);
});

// ---- Árið (11.12.2026, Agnar: „tekjurnar í ár og síðasta ár") ----
test('arid: mánuðir til dags + árið = summa mánaðanna; Stólpi í sér röð (÷ 1,24), aldrei í sl.tekjur', () => {
  const g = {
    solur: [
      { id: 1, status: 'final', greitt_med: 'kort', upphaed_an_vsk: 1000, created_at: '2026-05-10T10:00:00Z' },
      { id: 2, status: 'final', greitt_med: 'reikningur', upphaed_an_vsk: 500, created_at: '2026-12-01T10:00:00Z' },
      { id: 3, status: 'final', is_credit: true, credit_of: 1, upphaed_an_vsk: -200, created_at: '2027-01-03T10:00:00Z' },   // fylgir frumsölu (maí)
    ],
    voidIds: [], stolpi: [{ dags: '2026-02-03', upphaed: 1240 }, { dags: '2026-05-05', upphaed: -124 }],
    timavera: [{ date: '2026-03-04', hours: 2, project: 'Smáraturn' }], pricing: [{ worksite_name: 'Smáraturn', dagvinna_rate: 10000, effective_from: null }],
    ajour: [], holeRates: [],
  };
  const a = R.arid(2026, '2026-12-11', g);
  assert.equal(a.timabil.length, 13);
  assert.equal(a.timabil[11].til, '2026-12-11');
  assert.equal(a.timabil[11].heiti.n, 'DES');
  assert.equal(a.timabil[12].k, 'ar');
  assert.equal(a.sl.tekjur[4], 800, 'kredit á næsta ári dregst frá í mánuði frumsölu');
  assert.equal(a.sl.tekjur[12], 1300);
  assert.equal(a.sl.stolpi[1], 1000);
  assert.equal(a.sl.stolpi[4], -100);
  assert.equal(a.sl.stolpi[12], 900);
  assert.equal(a.sl.samtals[12], 2200);
  assert.equal(a.bh.klst[2], 2);
  assert.equal(a.bh.tima[12], 20000);
  assert.equal(a.badir.tekjur[12], 22200);
  for (const k of ['tekjur', 'stolpi']) assert.equal(a.sl[k][12], a.sl[k].slice(0, 12).reduce((x, y) => x + y, 0));
  // liðið ár: tólf heilir mánuðir, febrúar hlaupárs
  const f = R.arid(2028, '2028-12-31', { solur: [], voidIds: [], timavera: [], pricing: [], ajour: [], holeRates: [] });
  assert.equal(f.timabil.length, 13);
  assert.equal(f.timabil[1].til, '2028-02-29');
  assert.equal(f.timabil[12].heiti.s, 'allt árið');
});

test('fallið ?ar=: aðeins þetta ár og síðasta ár; stjórnandi fær árið með fyrirvörum', async () => {
  const nu = Number(new Date().toISOString().slice(0, 4));
  assert.equal((await kalla(ev(toki(2), { ar: String(nu) }))).status, 403);
  assert.equal((await kalla(ev(toki(1), { ar: String(nu - 2) }))).status, 400);
  assert.equal((await kalla(ev(toki(1), { ar: String(nu + 1) }))).status, 400);
  assert.equal((await kalla(ev(toki(1), { ar: 'abcd' }))).status, 400);
  const r = await kalla(ev(toki(1), { ar: String(nu - 1) }));
  assert.equal(r.status, 200);
  assert.equal(r.body.arsham, true);
  assert.equal(r.body.til, (nu - 1) + '-12-31');
  assert.equal(r.body.timabil.length, 13);
  assert.ok(r.body.fyrirvarar.some((t) => /1,24/.test(t)));
});

// ── Með vsk (13.12.2026, Agnar: „breyta öllu á rekstrarsíðunni í tekjur með vsk“) ────────────────────────────────────────────────
// Síðan margfaldar hverja krónutölu með 1,24 á EINUM stað (window.RekstrarVsk); föllin skila áfram án vsk. Fjöldi/klst./stk. óbreytt.
function rekstrarVsk() {
  const fs = require('fs'), path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'rekstrarskyrsla.html'), 'utf8');
  const m = /<script>\s*\/\/ MEÐ VSK[\s\S]*?<\/script>/.exec(html);
  assert.ok(m, 'RekstrarVsk-blokkin er í síðunni');
  const win = {};
  new Function('window', m[0].replace(/^<script>/, '').replace(/<\/script>$/, ''))(win);
  return { V: win.RekstrarVsk, html };
}
test('RekstrarVsk: krónur × 1,24, fjöldi og klst. óbreytt, aldrei margfaldað tvisvar', () => {
  const { V, html } = rekstrarVsk();
  const g = { sl: { tekjur: [100, 0, 0, 0, 0, 0, 0], verslun: [50], krafa: [10], sent: [10], greitt: [5], ny: [3], reikn: [2], sentN: [1], greittN: [1], inn: [4], ut: [2], uttekt: [7], verkstaedi: { nu: 9, bida: 1 } },
    bh: { klst: [8.5], tima: [1000], got: [12], lshG: [4], lshV: [200], hekG: [2], hekV: [300], bokun: [400], bokunN: [1], greitt: [500], greittN: [2], virdi: [1500] },
    badir: { tekjur: [1600], inn: [555] }, rod: [{ d: '2026-12-01', sl: 100, bh: 1000 }],
    samanburdur: { dag: { nu: { sl: 100, bh: 1000 }, fyrr: { sl: 50, bh: 0 }, merki: 'x' } } };
  V.dagur(g); V.dagur(g);                                                   // seinna kallið má engu breyta
  assert.deepEqual([g.sl.tekjur[0], g.sl.verslun[0], g.sl.krafa[0], g.sl.sent[0], g.sl.greitt[0]], [124, 62, 12, 12, 6]);
  assert.deepEqual([g.sl.ny[0], g.sl.reikn[0], g.sl.sentN[0], g.sl.greittN[0], g.sl.inn[0], g.sl.ut[0], g.sl.uttekt[0], g.sl.verkstaedi.nu], [3, 2, 1, 1, 4, 2, 7, 9], 'fjöldi óbreyttur');
  assert.deepEqual([g.bh.tima[0], g.bh.lshV[0], g.bh.hekV[0], g.bh.bokun[0], g.bh.greitt[0], g.bh.virdi[0]], [1240, 248, 372, 496, 620, 1860]);
  assert.deepEqual([g.bh.klst[0], g.bh.got[0], g.bh.lshG[0], g.bh.hekG[0], g.bh.bokunN[0], g.bh.greittN[0]], [8.5, 12, 4, 2, 1, 2], 'klst. og fjöldi óbreytt');
  assert.deepEqual([g.badir.tekjur[0], g.badir.inn[0], g.rod[0].sl, g.rod[0].bh, g.samanburdur.dag.nu.bh, g.samanburdur.dag.fyrr.sl], [1984, 688, 124, 1240, 1240, 62]);

  const a = { arsham: true, sl: { tekjur: [0, 1000], stolpi: [806, 0], samtals: [806, 1000] }, bh: { klst: [1, 2], tima: [10, 20], got: [1, 1], lshG: [1, 1], lshV: [1, 2], hekG: [0, 0], hekV: [0, 0], virdi: [11, 22] },
    badir: { tekjur: [817, 1022] }, fyrirvarar: ['Stólpi geymir aðeins heildarupphæð með vsk. Upphæð án vsk er áætluð sem upphæð ÷ 1,24.', 'annað'] };
  V.ar(a); V.ar(a);
  assert.deepEqual(a.sl.stolpi, [999, 0], 'Stólpi: (upphæð ÷ 1,24) × 1,24 = upphæðin (± 1 kr.)');
  assert.deepEqual([a.sl.tekjur[1], a.sl.samtals[0], a.bh.tima[1], a.bh.virdi[1], a.badir.tekjur[1], a.bh.klst[1]], [1240, 999, 25, 27, 1267, 2]);
  assert.equal(a.fyrirvarar.length, 3);
  assert.ok(/með 24 % vsk/.test(a.fyrirvarar[0]) && !a.fyrirvarar.some((t) => /áætluð sem upphæð ÷ 1,24/.test(t)));

  const t = { flokkar: [{ id: '01', stk: 5, man: { '2026-05': 100 }, samtals: 100, i_vinnslu: 0, fyrir_yfirtoku: 10, topp: [{ heiti: 'x', stk: 2, kr: 50, man: { '2026-05': 40 }, stk_man: { '2026-05': 2 }, i_vinnslu: 0, fyrir_yfirtoku: 10 }] }],
    hopar: [{ heiti: 'h', flokkar: ['01'], man: { '2026-05': 100 }, samtals: 100, i_vinnslu: 0, fyrir_yfirtoku: 10 }],
    solutegundir: [{ heiti: 's', man: { '2026-05': 100 }, samtals: 100, i_vinnslu: 0, fyrir_yfirtoku: 10 }],
    samtals_man: { '2026-05': 100 }, samtals: 100, i_vinnslu: 0, fyrir_yfirtoku: 10, heild: 110, heild_solur: 110, stemmir: true, kredit_an_frumsolu: 2, manudir: ['2026-05'] };
  V.tekjulidirSl(t); V.tekjulidirSl(t);
  assert.deepEqual([t.flokkar[0].man['2026-05'], t.flokkar[0].samtals, t.flokkar[0].fyrir_yfirtoku, t.flokkar[0].topp[0].kr, t.hopar[0].man['2026-05'], t.solutegundir[0].samtals, t.samtals_man['2026-05'], t.heild, t.heild_solur], [124, 124, 12, 62, 124, 124, 124, 136, 136]);
  assert.deepEqual([t.flokkar[0].stk, t.flokkar[0].topp[0].stk, t.kredit_an_frumsolu], [5, 2, 2], 'stk og fjöldi óbreytt');
  // 16.12.2026: línur í topp bera mánuði — krónurnar fá vsk (einu sinni), stykkin ekki
  const tl = t.flokkar[0].topp[0];
  assert.deepEqual([tl.man['2026-05'], tl.fyrir_yfirtoku, tl.i_vinnslu, tl.stk_man['2026-05']], [50, 12, 0, 2], 'man og fyrir_yfirtoku × 1,24 (tvíkall breytir engu), stk_man óbreytt');

  const M = '2026-11';
  const b = { verkstadir: [{ verk: 'A', unnid: { [M]: 100 }, klst: { [M]: 4 }, got: { [M]: 3 }, hlutir: { tima: { [M]: 60 }, got: { [M]: 40 } }, reikningsfaert: { [M]: 50 }, greitt: { [M]: 25 }, ogreitt: { [M]: 25 }, taxti: 9951 }],
    an_verkstadar: { reikningsfaert: { [M]: 10 }, greitt: { [M]: 0 }, ogreitt: { [M]: 10 }, n_reikningar: 1 },
    samtals: { unnid: { [M]: 100 }, reikningsfaert: { [M]: 60 }, greitt: { [M]: 25 }, ogreitt: { [M]: 35 }, ogefid: { [M]: 40 } },
    klst: { [M]: 4 }, got: { [M]: 3 }, onnur_got: { [M]: 1 }, eldra_ogreitt_kr: 1000, eldra_ogreitt_n: 2 };
  V.tekjulidirBh(b); V.tekjulidirBh(b);
  const v = b.verkstadir[0];
  assert.deepEqual([v.unnid[M], v.hlutir.tima[M], v.hlutir.got[M], v.reikningsfaert[M], v.greitt[M], v.ogreitt[M], b.an_verkstadar.reikningsfaert[M], b.samtals.unnid[M], b.samtals.ogefid[M], b.eldra_ogreitt_kr], [124, 74, 50, 62, 31, 31, 12, 124, 50, 1240]);
  assert.deepEqual([v.klst[M], v.got[M], v.taxti, b.klst[M], b.got[M], b.onnur_got[M], b.eldra_ogreitt_n, b.an_verkstadar.n_reikningar], [4, 3, 9951, 4, 3, 1, 2, 1], 'klst., stk., taxti og fjöldi óbreytt');

  // hver sókn fer gegnum RekstrarVsk og síðan segir „með vsk“ — engin fyrirsögn má lengur segja „án vsk“
  assert.ok(html.includes('window.RekstrarVsk.tekjulidirSl(j)') && html.includes('window.RekstrarVsk.tekjulidirBh(j)') && html.includes('window.RekstrarVsk.ar(j) : window.RekstrarVsk.dagur(j)'));
  assert.ok(html.includes('allar fjárhæðir í kr. með vsk'));
  assert.ok(!/Fjárhæðir í kr\. án vsk/.test(html) && !/· án vsk ·/.test(html));
});

// ── Sölutegundir (13.12.2026, Agnar: „skiptinguna milli úttekta og búðarsölu fyrir bæði 2025 og 2026“) ──────────────────────────
test('arid: úttektir · kerfi · búðarsala · óflokkað leggjast upp í sl.samtals í hverjum dálki; kredit fylgir tegund frumsölu', () => {
  const g = {
    solur: [
      { id: 1, status: 'final', vidskiptategund: 'uttekt', upphaed_an_vsk: 1000, created_at: '2026-05-10T10:00:00Z' },
      { id: 2, status: 'final', vidskiptategund: 'bud', upphaed_an_vsk: 500, created_at: '2026-05-11T10:00:00Z' },
      { id: 3, status: 'final', vidskiptategund: 'brunakerfi', upphaed_an_vsk: 300, created_at: '2026-06-01T10:00:00Z' },
      { id: 4, status: 'final', vidskiptategund: 'vatnsudakerfi', upphaed_an_vsk: 200, created_at: '2026-06-02T10:00:00Z' },
      { id: 5, status: 'final', vidskiptategund: 'ovisst', upphaed_an_vsk: 50, created_at: '2026-06-03T10:00:00Z' },
      { id: 6, status: 'final', vidskiptategund: null, upphaed_an_vsk: 25, created_at: '2026-06-04T10:00:00Z' },
      { id: 7, status: 'final', is_credit: true, credit_of: 1, vidskiptategund: 'bud', upphaed_an_vsk: -400, created_at: '2026-07-01T10:00:00Z' },   // nótan ber ranga tegund: frumsalan ræður (úttekt, maí)
      { id: 8, status: 'void', vidskiptategund: 'uttekt', upphaed_an_vsk: 9999, created_at: '2026-05-12T10:00:00Z' },
    ],
    voidIds: [8],
    stolpi: [
      { dags: '2026-02-03', upphaed: 1240, tegund_solu: 'uttekt' }, { dags: '2026-02-04', upphaed: 620, tegund_solu: 'bud' },
      { dags: '2026-02-05', upphaed: 124, tegund_solu: 'kerfi' }, { dags: '2026-02-06', upphaed: 248, tegund_solu: 'oflokkad' },
      { dags: '2026-03-01', upphaed: 372 },                                    // sýnin brást (engin tegund): óflokkað, heildin samt rétt
      { dags: '2026-03-02', upphaed: -124, tegund_solu: 'uttekt' },           // kreditnóta í Stólpa: neikvæð í sinni tegund
      { dags: '2026-04-01', upphaed: 1000, tegund_solu: 'bud' }, { dags: '2026-04-02', upphaed: 1000, tegund_solu: 'bud' }, { dags: '2026-04-03', upphaed: 1000, tegund_solu: 'uttekt' },
    ],
    timavera: [], pricing: [], ajour: [], holeRates: [],
  };
  const a = R.arid(2026, '2026-12-11', g), t = a.sl.tegundir;
  assert.deepEqual(Object.keys(t), ['uttekt', 'kerfi', 'bud', 'oflokkad']);
  assert.deepEqual([t.uttekt[1], t.bud[1], t.kerfi[1], t.oflokkad[1]], [1000, 500, 100, 200], 'febrúar: Stólpi ÷ 1,24 eftir tegund');
  assert.deepEqual([t.oflokkad[2], t.uttekt[2]], [300, -100], 'mars: röð án tegundar er óflokkuð; kredit neikvætt');
  assert.deepEqual([t.uttekt[4], t.bud[4]], [600, 500], 'maí: nótan dregst frá úttektinni sem hún bakfærir; ógild sala er úti');
  assert.deepEqual([t.kerfi[5], t.oflokkad[5]], [500, 75], 'júní: brunakerfi + úðakerfi = kerfi; ovisst og null = óflokkað');
  a.sl.samtals.forEach((heild, i) => assert.equal(t.uttekt[i] + t.kerfi[i] + t.bud[i] + t.oflokkad[i], heild, 'dálkur ' + i + ' leggst upp'));
  // apríl: 3 × 806,45 = 2.419 — rúnun per tegund gæfi 1.613 + 806 = 2.419 hér, en heildin ræður alltaf
  assert.equal(a.sl.samtals[3], 2419); assert.equal(t.bud[3] + t.uttekt[3], 2419);
  assert.equal(a.sl.stolpi_oflokkad_n, 2);
  assert.equal(t.uttekt[12], 1000 - 100 + 806 + 600, 'árið');
  // jafna(): afgangurinn fer á stærsta hlutann
  assert.deepEqual(R.jafna([0.4, 0.4, 0.4], 1), [1, 0, 0]);
  assert.deepEqual(R.jafna([10.5, 2.5, -3.5], 10), [10, 3, -3], 'rúnnað 11 + 3 − 3 = 11, einn of mikið → dregst af stærsta hlutanum');
  assert.equal(R.solutegund('slokkvikerfi'), 'kerfi'); assert.equal(R.solutegund('annad'), 'oflokkad');
  // dagsskýrslan ber ekki tegund (sækir ekki sölutegund)
  const d = R.skyrsla('2026-06-05', Object.assign({}, g, { vorur: [], verkbeidnir: [], verklidur: [], uttektir: [], paydaySl: [], sentMeta: [], drog: [], paydayBh: [] }));
  assert.equal(d.sl.tegund, undefined);
});

test('RekstrarVsk.ar: sölutegundir með vsk leggjast upp í sl.samtals upp á krónu', () => {
  const { V, html } = rekstrarVsk();
  const a = { arsham: true, sl: { tekjur: [0, 0], stolpi: [301, 301], samtals: [301, 301], tegundir: { uttekt: [101, 101], kerfi: [0, 0], bud: [101, 101], oflokkad: [99, 99] }, stolpi_oflokkad_n: 3 },
    bh: { klst: [0, 0], tima: [0, 0], got: [0, 0], lshG: [0, 0], lshV: [0, 0], hekG: [0, 0], hekV: [0, 0], virdi: [0, 0] }, badir: { tekjur: [301, 301] }, fyrirvarar: [] };
  V.ar(a); V.ar(a);
  // 301 × 1,24 = 373 · hlutarnir 125 + 125 + 123 = 373 (án jöfnunar líka), og fjöldinn er ekki margfaldaður
  assert.equal(a.sl.samtals[0], 373);
  assert.equal(a.sl.tegundir.uttekt[0] + a.sl.tegundir.kerfi[0] + a.sl.tegundir.bud[0] + a.sl.tegundir.oflokkad[0], 373);
  const b = { arsham: true, sl: { tekjur: [0], stolpi: [3], samtals: [3], tegundir: { uttekt: [1], kerfi: [1], bud: [1], oflokkad: [0] } }, bh: {}, badir: { tekjur: [3] }, fyrirvarar: [] };
  V.ar(b);                                                                   // 3 × 1,24 = 4 en 1 + 1 + 1 = 3 → afgangurinn á stærsta hlutann
  assert.equal(b.sl.samtals[0], 4);
  assert.equal(b.sl.tegundir.uttekt[0] + b.sl.tegundir.kerfi[0] + b.sl.tegundir.bud[0] + b.sl.tegundir.oflokkad[0], 4);
  assert.equal(a.sl.stolpi_oflokkad_n, 3);
  assert.ok(html.includes("rod('Búðarsala'") && html.includes("rod('Úttektir'") && html.includes('v_stolpi_tegund') === false, 'síðan sýnir raðirnar; sýnin er aðeins lesin á þjóni');
  assert.ok(fs0.readFileSync(path0.join(__dirname, '..', 'netlify', 'functions', 'rekstrarskyrsla.js'), 'utf8').includes("allt('v_stolpi_tegund'"));
});
const fs0 = require('fs'), path0 = require('path');

test('Tekjuliðir: línur í nánari sundurliðun birta stykki og krónur per mánuð (16.12.2026)', () => {
  const fs = require('node:fs'), path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'rekstrarskyrsla.html'), 'utf8');
  assert.ok(html.includes('tl-nanar-skrun') && html.includes('stk_man') && html.includes('tl-mstk'), 'mánaðadálkar í nánar-röð');
  assert.ok(/reitir\(x, \['kr', 'man', 'i_vinnslu', 'fyrir_yfirtoku'\]\)/.test(html), 'vsk á mánuði línunnar');
  assert.ok(!/reitir\(x, \['kr', 'man', 'i_vinnslu', 'fyrir_yfirtoku', 'stk_man'\]\)/.test(html), 'stk_man fær aldrei vsk');
});
