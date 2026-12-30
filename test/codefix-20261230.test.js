// Kóðayfirferð 30.12.2026: áramót í þekju, verkstöðum og Tímaveru, síðuskipting með einkvæmri röðun og svör sem voru ekki lesin.
// Allt net er hermt og gögnin tilbúin. Keyrsla: node --test test/codefix-20261230.test.js
'use strict';
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
process.env.SUPABASE_URL = 'https://supabase.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof-lykill';
process.env.HUB_VORD_STIG = 'slokkt';
const F = (n) => require('../netlify/functions/' + n);
const HUB = require('../tools/kljufa-hub.cjs').hubTexti();
const DATE = Date, FETCH = global.fetch;
afterEach(() => { global.Date = DATE; global.fetch = FETCH; });

const frysa = (iso) => { const t = new DATE(iso).getTime(); global.Date = class extends DATE { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } }; };
const svar = (b, ok = true, status = 200) => ({ ok, status, headers: { get: () => null }, json: async () => b, text: async () => JSON.stringify(b) });
// Hermir PostgREST: gogn(slóð) → raðir. Skilar slóðunum sem voru sóttar.
function herma(gogn) {
  const slodir = [];
  global.fetch = async (url, o = {}) => {
    const p = decodeURIComponent(String(url).split('/rest/v1/')[1] || String(url));
    slodir.push(p);
    const fra = Number(String((o.headers || {}).Range || '0').split('-')[0]);
    return svar(fra ? [] : gogn(p) || []);
  };
  return slodir;
}
const lesa = (r) => { assert.equal(r.statusCode, 200, r.body); return JSON.parse(r.body); };
const kalla = (f, q) => (f._innra || f.handler)({ httpMethod: 'GET', headers: {}, queryStringParameters: q || {} });

// Klippir út `function nafn(...) {…}` úr hubbnum og keyrir það með gefnu umhverfi.
function fall(nafn, umhverfi) {
  const leit = new RegExp('(async )?function ' + nafn + '\\(', 'g'), fundir = [...HUB.matchAll(leit)];
  assert.equal(fundir.length, 1, nafn + ' á að vera til einu sinni');
  const i = fundir[0].index;
  let d = 0;
  for (let k = HUB.indexOf('{', HUB.indexOf(')', i)); k < HUB.length; k++) {
    if (HUB[k] === '{') d++;
    else if (HUB[k] === '}' && --d === 0) { const ctx = vm.createContext({ ...umhverfi }); return vm.runInContext('(' + HUB.slice(i, k + 1) + ')', ctx); }
  }
}

// ── 1. Þekjan ──
const parAr = (slodir) => slodir.filter((p) => p.startsWith('v_bundle_coverage')).map((p) => /yr=eq\.(\d+)/.exec(p)[1]).sort();
const parRod = (p) => { const m = /^v_bundle_coverage\?yr=eq\.(\d+)/.exec(p); return m && [{ base_id: +m[1], felag: 'Próf', kt: '', kind: 'uttekt', yr: +m[1], has_report: true, has_invoice: false, stada: 'vantar_reikning' }]; };

test('Veiðin: 2026 er óbreytt í desember og stendur áfram eftir áramót', async () => {
  frysa('2026-12-30T10:00:00');
  let s = herma(parRod), d = lesa(await kalla(F('veidin'), { tolur: '1' }));
  assert.deepEqual(parAr(s), ['2026']);
  assert.equal(d.nuna.bundle_reikn_vantar, 1); assert.deepEqual(d.bundle_ar, { fra: 2026, til: 2026 });
  frysa('2027-01-02T10:00:00');
  s = herma(parRod); d = lesa(await kalla(F('veidin'), { tolur: '1' }));
  assert.deepEqual(parAr(s), ['2026', '2027']);
  assert.equal(d.nuna.bundle_reikn_vantar, 2); assert.deepEqual(d.bundle_ar, { fra: 2026, til: 2027 });
});

test('Fyrirsagnir paranna fylgja árabilinu', () => {
  const VL = require('../js/veidi-listar.js');
  assert.equal(VL.parAr({ bundle_ar: { fra: 2026, til: 2026 } }), '2026');
  assert.equal(VL.parAr({ bundle_ar: { fra: 2026, til: 2027 } }), '2026–2027');
  const u = VL.uppgjor('bundle_reikn_vantar', { nuna: {}, bundle_ar: { fra: 2026, til: 2027 }, listar: { bundle_gloppur: [] } }, 0);
  assert.match(u.skyring, /^Skýrsla 2026–2027 er til/);
  for (const f of ['jarvis.html', 'veidin.html']) assert.match(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /parAr|merkjaParAr/);
});

// ── 2. Verkstaðir ──
const rod = (year, o) => ({ id: year, project_name: 'Verk A', year, billing_status: 'unreviewed', notes: null, drive_folder_url: null, contract_url: null, payday_url: null, invoice_amount: null, invoice_date: null, ...o });
const verkstadir = async (year, statusar) => {
  herma((p) => (p.startsWith('worksite_status') ? statusar : p.startsWith('timavera_entries') ? [{ project: 'Verk A', hours: 5, date: year + '-01-02', employee: 'X' }] : []));
  return lesa(await kalla(F('worksites'), { year: String(year) })).worksites.find((w) => w.project === 'Verk A').status;
};
test('Verkstaðir: slóðirnar erfast yfir áramót en rukkunarstaðan ekki', async () => {
  frysa('2027-01-02T10:00:00');
  const e = rod(2026, { billing_status: 'invoiced', notes: 'n', drive_folder_url: 'D', payday_url: 'P' });
  let s = await verkstadir(2027, [e]);
  assert.deepEqual([s.drive_folder_url, s.payday_url, s.billing_status, s.notes], ['D', 'P', 'unreviewed', null]);
  s = await verkstadir(2027, [e, rod(2027, { billing_status: 'review', payday_url: 'P2' })]);      // rýr ný röð vinnur ekki alla röðina
  assert.deepEqual([s.drive_folder_url, s.payday_url, s.billing_status], ['D', 'P2', 'review']);
  s = await verkstadir(2027, [e, rod(2027, { payday_url: '' })]);                                      // slóð tekin af
  assert.equal(s.payday_url, null);
  s = await verkstadir(2026, [e, rod(2027, { drive_folder_url: 'D2' })]);                             // gamla árið er eins og það var
  assert.deepEqual([s.drive_folder_url, s.billing_status, s.notes], ['D', 'invoiced', 'n']);
});
test('Verkstaðir: slóð sem er tekin af er vistuð sem tóm, ekki null', async () => {
  let sent; global.fetch = async (u, o) => { sent = JSON.parse(o.body); return svar([sent]); };
  await F('worksites')._innra({ httpMethod: 'POST', body: JSON.stringify({ project_name: 'Verk A', year: 2027, payday_url: null, notes: null }) });
  assert.equal(sent.payday_url, ''); assert.equal(sent.notes, null); assert.ok(!('drive_folder_url' in sent));
});

// ── 7. Tímavera ──
const TV = [['2026-12-28', 8, 'Verk A'], ['2026-12-15', 6, 'Verk B'], ['2027-01-04', 4, 'Verk A']].map(([date, hours, project]) => ({ date, hours, project, employee: 'X' }));
const tvGogn = (raðir) => (p) => {
  const m = /^timavera_entries.*date=gte\.([\d-]+)&date=lte\.([\d-]+)/.exec(p);
  return m ? raðir.filter((r) => r.date >= m[1] && r.date <= m[2]) : [];
};
test('Tímavera: vikugrafið nær aftur fyrir áramót, ársölurnar ekki', async () => {
  herma(tvGogn(TV));
  const d = lesa(await kalla(F('timavera'), { year: '2027' }));
  assert.equal(d.summary.total_hours, 4); assert.deepEqual(d.monthly.months, ['01']); assert.equal(d.staff_totals[0].hours, 4);
  assert.deepEqual(d.project_totals.map((p) => p.project), ['Verk A']);
  assert.deepEqual(d.weekly.weeks, ['2026-W51', '2026-W53', '2027-W01']); assert.deepEqual(d.weekly.totals, [6, 8, 4]);
  assert.deepEqual(d.weekly.series.map((x) => x.project), ['Verk A', 'Verk B']); assert.deepEqual(d.weekly.other, [0, 0, 0]);
  assert.equal(d.summary.today_date, '2027-01-04');
});
test('Tímavera: á meðan árið á enga færslu er síðasti skráði dagur í desember', async () => {
  herma(tvGogn(TV.slice(0, 2)));
  const d = lesa(await kalla(F('timavera'), { year: '2027' }));
  assert.equal(d.summary.today_date, '2026-12-28'); assert.equal(d.summary.today_hours, 8); assert.equal(d.summary.total_hours, 0);
});
test('Tímavera: ár með fleiri vikur en glugginn sækir ekkert aukalega', async () => {
  const allt = Array.from({ length: 20 }, (_, i) => ({ date: new DATE(DATE.UTC(2026, 7, 3 + 7 * i)).toISOString().slice(0, 10), hours: 1, project: 'Verk A', employee: 'X' }));
  const s = herma(tvGogn(allt));
  assert.equal(lesa(await kalla(F('timavera'), { year: '2026' })).weekly.weeks.length, 12);
  assert.equal(s.filter((p) => p.startsWith('timavera_entries')).length, 1);
});

// ── 12. Síðuskipting ──
test('síðuskiptir lestrar stórra taflna bera einkvæma röðun', async () => {
  const krofur = [['verkkaupar', { timavera_master: '1', ar: '2026' }], ['unbilled-hours'], ['nlsh-dashboard'], ['starfsmenn-dagar'], ['tekjur-ar'], ['kunnagrunnur'],
    ['krofur-yfirlit'], ['timavera'], ['nlsh-starfsmadur', { starfsmadur: 'X', nafn: 'X' }], ['timavera-dagar'], ['brunakerfi-yfirlit'], ['nlsh-uppgjor', { month: '2026-11' }], ['gata-uppgjor', { month: '2026-11', worksite: 'Heklureitur' }]];
  const STORAR = /^(timavera_entries|ajour_registrations|skr_hub_skraningar|stolpi_reikningar|customer_documents|customers_base|fyrirtaeki|uttaeki)\?/;
  const an = [], sed = new Set();
  for (const [f, q] of krofur) {
    const s = herma(() => []);
    try { await kalla(F(f), q); } catch (_) { /* tóm gögn mega fella útreikninginn; hér eru aðeins slóðirnar mældar */ }
    for (const p of s) if (STORAR.test(p) && !/limit=1\b/.test(p)) { sed.add(f); if (!/order=[^&]*(\bid\.(asc|desc)|reikn_nr\.asc|serial_number\.asc,project_name\.asc,checklist_item\.asc)/.test(p) && !/[?&](id|kennitala)=eq/.test(p)) an.push(f + ': ' + p.slice(0, 90)); }
  }
  assert.deepEqual(an, []);
  assert.deepEqual(krofur.map((k) => k[0]).filter((f) => !sed.has(f)), []);
  for (const f of ['hreinsi-bord', 'relink-docs']) {
    const t = fs.readFileSync(path.join(__dirname, '../netlify/functions', f + '.js'), 'utf8');
    for (const m of t.matchAll(/sbGet\('(customer_documents|fyrirtaeki|customers_base)\?[^']*'\)/g)) assert.match(m[0], /order=id\.asc/);
  }
});

// ── 3.–6., 10., 11.: skjárinn segir aðeins „vistað" þegar þjónninn staðfesti ──
test('„rei"-merkingin skrifar ekki yfir nótu draga', () => {
  const g = fall('rgReiGogn', {});
  const drog = [{ worksite_name: 'Verk A', work_month: '2026-11', notes: 'R-100' }];
  assert.ok(!('notes' in g('Verk A', '2026-11', 'invoiced', drog)));
  assert.ok(!('notes' in g('Verk A', '2026-11', 'invoiced', undefined)), 'drög sem náðust ekki teljast geta verið til');
  assert.match(g('Verk A', '2026-10', 'invoiced', drog).notes, /handvirkt/);
});

test('Tímavera-skjáskot: gamla eyðist aðeins eftir staðfesta vistun', async () => {
  const keyra = async (pdf, eyda = svar({ ok: true })) => {
    const kall = [];
    const f = fall('tvSkipta', { fetch: async (u, o) => { kall.push(o.method); return o.method === 'POST' ? pdf : eyda; } });
    try { return { kall, ut: await f('sb:gamalt', {}) }; } catch (e) { return { kall, villa: e.message }; }
  };
  assert.deepEqual(await keyra(svar({ ok: true, id: 'sb:nytt' })), { kall: ['POST', 'DELETE'], ut: true });
  assert.deepEqual((await keyra(svar({ error: 'féll' }, false, 500))), { kall: ['POST'], villa: 'féll' });
  assert.deepEqual((await keyra(svar({ ok: true, id: 'sb:nytt', recErr: 'óskráð' }))), { kall: ['POST'], villa: 'óskráð' });
  assert.deepEqual((await keyra(svar({ ok: true, id: 'sb:gamalt' }))).kall, ['POST']);
  assert.equal((await keyra(svar({ ok: true, id: 'sb:nytt' }), svar({}, false, 500))).ut, false);
});

test('systkinaverkstaðir sem vistast ekki eru nefndir', async () => {
  const f = fall('vkmSystkini', { fetch: async (u, o) => { const w = JSON.parse(o.body).worksite_name; if (w === 'C') throw new Error('net'); return svar({}, w !== 'B', 500); } });
  assert.deepEqual([...await f([{ worksite_name: 'A' }, { worksite_name: 'B' }, { worksite_name: 'C' }], 'kt', 'gata')], ['B', 'C']);
});

test('Verkstaðir: updateStatus segir til um hvort þjónninn staðfesti, og „bæði árin" fara á líðandi ár', async () => {
  const bod = [], vidv = [];
  const gera = (ok, selectedYear) => fall('updateStatus', { selectedYear, Date, alert: (t) => vidv.push(t), fetch: async (u, o) => { bod.push(JSON.parse(o.body)); return svar({ error: 'nei' }, ok, 400); } });
  assert.equal(await gera(true, 2026)('Verk A', { notes: 'x' }), true);
  assert.equal(await gera(false, 2026)('Verk A', { notes: 'x' }), false);
  assert.match(vidv[0], /Vistaðist ekki: nei/);
  await gera(true, 'combined')('Verk A', {});
  assert.deepEqual(bod.map((b) => b.year), [2026, 2026, new Date().getFullYear()]);
  assert.doesNotMatch(HUB, /^\s*await updateStatus\(/m, 'enginn kallandi hunsar svarið');
});

test('minnispunktur í Kröfu yfirliti er merktur sé hann ekki vistaður', async () => {
  for (const [f, vaent] of [[async () => svar({}), true], [async () => svar({}, false, 502), false], [async () => { throw new Error('net'); }, false]])
    assert.equal(await fall('kyVistaPunkt', { fetch: f })('k', 'n'), vaent);
  assert.match(fall('kyPunktMerki', {})(true), /Ekki vistað/);
});

test('skilaboð á NLSH-síðunni tæmast aðeins eftir staðfest svar', () => {
  const i = HUB.indexOf("box.querySelector('#nl-note-send').onclick"), k = HUB.slice(i, HUB.indexOf('loadNotes();', i));
  assert.ok(i > 0 && k.indexOf('ok=r.ok') > 0 && k.indexOf('if(!ok)') < k.indexOf("('#nl-note-body').value=''"));
});

test('Skýrslu-stöð telur aðeins staðfestar vistanir', async () => {
  const f = fall('batchSave', { setSt() {}, fetch: async (u, o) => { const id = JSON.parse(o.body).id; if (id === 3) throw new Error('net'); return svar({}, id !== 2, 500); } });
  assert.equal(await f([1, 2, 3, 4, 5, 6, 7].map((id) => ({ id, patch: {} }))), 5);
  let t; const st = fall('batchSt', { setSt: (m, c) => { t = [m, c]; } });
  st('Tengdi', 5, 7, ''); assert.match(t[0], /Tengdi 5 af 7/); assert.match(t[1], /red/);
  st('Tengdi', 7, 7, ''); assert.equal(t[0], 'Tengdi 7 skjöl ✓');
});
