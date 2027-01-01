// Ljósin á Skipanaborðinu (01.01.2027). Keyrsla: node --test test/bordljos.test.js
//
// AF HVERJU: ljós sem stendur grænt þegar heimildin brást er verra en ekkert ljós, og ljós sem er alltaf rautt segir ekkert.
// Öll gögn hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'prof';
const L = require('../netlify/functions/_bordljos');
const B = require('../netlify/functions/_bok');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/claude-skipanir.json'), 'utf8'));

const NU = Date.parse('2027-01-01T20:00:00Z');
const fyrir = (dagar, klst = 0) => new Date(NU - dagar * 864e5 - klst * 36e5).toISOString();
const n = (fjoldi, f) => Array.from({ length: fjoldi }, (_, i) => f(i));
const aging = (a, b, c, d) => [['Ógjaldfallið', 9], ['0–30 dagar', a], ['31–90 dagar', b], ['91–365 dagar', c], ['Eldri en ár', d]].map(([bucket, x]) => ({ bucket, n: x, kr: 1 }));
const keyrt = (klst) => [{ finished_at: fyrir(0, klst) }];
// Lyklaskráin (l:…) fylgir alltaf með og má aldrei ráða ljósinu.
const tengt = (stodur, dagar = 1) => ({ services: [...stodur.map((status, i) => ({ id: 'teng' + i, status, profad: fyrir(dagar) })), { id: 'l:vel', status: 'gult' }, { id: 'l:365', status: 'raudt' }] });
const VELAR = ['DESKTOP-M5FO3I6', 'DESKTOP-509MN7M', 'SLÖKKVITÆKI'];

// Allt í lagi: hvert ljós á að vera grænt á þessum gögnum.
const ro = () => ({
  drog: { verk: [{ ws: 'Landsspitalinn', wm: '2026-12', sent: true }, { ws: 'Heklu reitur', wm: '2026-12', sent: true }, { ws: 'Dæmigata 1', wm: '2027-01', sent: false }] },
  lokid: [], krafaSl: [], skuldir: { aging: aging(0, 0, 0, 0) }, rukkun: [], vasinn: [], olesid: [], innholf: [], teya: [], svor: [], akvardanir: [], bord: [], verkefni: [],
  postur: { postar: [] }, ajour: { age_hours: 11.7, stale: false }, villur: [], hradi: { sidur: { sala: { ms: 900, n: 40 } } },
  agentar: { atridi: [{ merki: '🟢' }] }, keyrslur: { 'agenta-samstilling': { sidast: '2026-12-30' } }, lotur: { tolur: { olokid: 0 } }, heilsa: { ok: true, alerts: [] },
  thunderbird: keyrt(0.5), eldklar: keyrt(1), tengingar: tengt(['graent', 'graent', 'graat']), velar: VELAR.map((vel) => ({ vel, at: fyrir(0, 1) })),
});
const ljos = (breytt, nu = NU) => L.reikna({ ...ro(), ...breytt }, nu).verk;

test('þegar ekkert bíður eru öll ljósin græn, og ekkert er mælt með', () => {
  const r = L.reikna(ro(), NU);
  for (const [id, x] of Object.entries(r.verk)) assert.equal(x.litur, 'graenn', id + ': ' + x.texti);
  assert.equal(r.bord.litur, 'graenn');
  assert.deepEqual(L.radlagt(r.verk), []);
});

test('ALDREI falskt grænt: bregðist heimild er hvert ljós sem notar hana ómælt, hin standa', () => {
  for (const h of new Set(Object.values(L.LJOS).flatMap((x) => x.tharf))) {
    for (const gat of [null, undefined, {}, { error: 'x' }, 'strengur']) {
      const r = ljos({ [h]: gat });
      for (const [id, x] of Object.entries(L.LJOS)) {
        if (!x.tharf.includes(h)) assert.equal(r[id].litur, 'graenn', id + ' má ekki falla með ' + h);
        else if (h !== 'keyrslur' || gat == null) assert.equal(r[id].litur, 'omaelt', id + ' með ' + h + ' = ' + JSON.stringify(gat));
      }
    }
  }
  assert.equal(L.reikna({ ...ro(), bord: null }, NU).bord.litur, 'omaelt');
  assert.equal(ljos({ heilsa: { alerts: [], ok: false } }).vakt.litur, 'omaelt', 'heilsan féll en skilaði tómum lista');
  assert.equal(ljos({ hradi: { sidur: {} } }).haegt.litur, 'omaelt', 'engin mæling er ekki hraði');
});

test('hver heimild sem ljós þarf er til, og hver heimild er notuð', () => {
  const tharf = new Set([...Object.values(L.LJOS).flatMap((x) => x.tharf), 'bord']);
  assert.deepEqual([...tharf].sort(), Object.keys(L.HEIMILDIR).sort());
  const ids = D.bord.flatMap((h) => h.verk.map((v) => v.id));
  for (const id of Object.keys(L.LJOS)) assert.ok(ids.includes(id), id + ' er ekki verk á borðinu');
});

test('mánaðaruppgjör: janúar telst ekki enn, desember sést strax og gamall mánuður er rauður', () => {
  const v = (sent, wm = '2026-12') => ({ ws: 'Heklu reitur', wm, sent });
  const f = (verk, dags, lokid = []) => ljos({ drog: { verk }, lokid }, Date.parse(dags + 'T10:00:00Z')).heklureitur;
  assert.equal(f([v(false)], '2027-01-01').litur, 'gulur'); assert.equal(f([v(false)], '2027-01-09').litur, 'appelsinugulur'); assert.equal(f([v(false)], '2027-01-15').litur, 'raudur');
  assert.equal(f([v(true)], '2027-01-15').litur, 'graenn');
  assert.deepEqual(f([v(true), v(false, '2026-10')], '2027-01-02'), { litur: 'raudur', n: 1, texti: 'Október er ósendur' });
  assert.equal(f([v(true, '2026-11')], '2027-01-02').texti, 'Desember er ósendur', 'engin drög fyrir mánuðinn = ógerður');
  assert.equal(f([v(true), { ...v(false, '2026-10'), hidden: true }], '2027-01-02').litur, 'graenn', 'falin drög teljast ekki');
  assert.equal(f([{ ...v(false), hidden: true }], '2027-01-02').litur, 'graenn', 'falinn mánuður er afgreiddur, ekki ógerður');
  assert.equal(f([v(true, '2026-11')], '2027-01-20', [{ ws: 'Heklu reitur', wm: '2026-12' }]).litur, 'graenn', 'rukkaður eða greiddur mánuður er farinn úr drögunum');
  assert.equal(f([v(true, '2026-11')], '2027-01-20', [{ ws: 'Heklu reitur', wm: '2026-12' }]).texti, 'Desember er frágenginn'); assert.equal(f([v(true)], '2027-01-15').texti, 'Desember er sendur');
  assert.equal(f([v(true, '2026-11')], '2027-01-20', [{ ws: 'Annar staður', wm: '2026-12' }, { ws: 'Heklu reitur', wm: '2026-11' }]).litur, 'raudur');
});

test('reikningar: bæði félög talin saman, liturinn fylgir þeim elsta og það sem bíður viljandi telst ekki', () => {
  const r = (sl, verk = []) => ljos({ drog: { verk }, krafaSl: sl }).reikningar;
  assert.deepEqual(r([{ dagar: 3, i_bid: false }], [{ ws: 'Dæmigata 1', wm: '2026-12', sent: false }]), { litur: 'gulur', n: 2, texti: 'Ósent: Brunahólf 1 · Slökkvitæki 1' });
  assert.equal(r([{ dagar: 14, i_bid: false }]).litur, 'appelsinugulur'); assert.equal(r([{ dagar: 45, i_bid: false }]).litur, 'raudur');
  assert.equal(r([{ dagar: 200, i_bid: true }]).litur, 'graenn');
  assert.equal(r([], [{ ws: 'Dæmigata 1', wm: '2026-11', sent: false }]).litur, 'appelsinugulur');
});

test('kostnaður: allt ólesið talið saman í einni setningu', () => {
  const k = (dagar) => ({ created_at: fyrir(dagar) });
  assert.deepEqual(ljos({ vasinn: [k(2), k(25)], olesid: [k(1)], innholf: [] }).kostnadur, { litur: 'raudur', n: 3, texti: 'Ólesið: 2 í Vasanum · 1 reikningur' });
  assert.equal(ljos({ olesid: n(3, () => k(8)) }).kostnadur.litur, 'appelsinugulur');
});

test('kröfur og órukkað: elsti flokkurinn ræður litnum', () => {
  assert.deepEqual([[3, 0, 0, 0], [3, 3, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]].map((a) => ljos({ skuldir: { aging: aging(...a) } }).krofur.litur), ['gulur', 'appelsinugulur', 'raudur', 'raudur']);
  assert.equal(ljos({ skuldir: { aging: aging(1, 0, 0, 0) } }).krofur.texti, '1 gjaldfallin');
  const r = (tag, dagar) => ({ created_at: fyrir(dagar), tags: [tag] });
  assert.equal(ljos({ rukkun: [r('krofur:rukka', 70), r('krofur:kanna', 5)] }).orukkad.litur, 'raudur');
  assert.equal(ljos({ rukkun: [r('krofur:kanna', 400)] }).orukkad.litur, 'appelsinugulur', 'mál sem þarf aðeins að kanna verður aldrei rautt');
});

test('pósturinn: fjöldinn er sá sami og á síðu Anastasiu, en liturinn fylgir þeim sem þarf að svara', () => {
  const p = (flokkur, dagar, svara = true, id = 7) => ({ digest_id: id, flokkur, barst: fyrir(dagar), svara });
  const r = ljos({ postur: { postar: [p('takk_ekkert_svar', 40, false), p('kvortun', 2)] } });
  assert.deepEqual(r.postur, { litur: 'gulur', n: 2, texti: '2 póstar bíða, elsti 2 daga' });
  assert.equal(r.svara.litur, 'graenn');
  const s = ljos({ postur: { postar: [p('hreyfingarlisti', 4, true, 8), p('skyrsla_stadfesting', 9, true, 9)] } });
  assert.equal(s.svara.litur, 'raudur'); assert.equal(s.svara.svar, '9', 'elsta beiðnin er opnuð fyrst'); assert.equal(s.hreyfingarlisti.litur, 'appelsinugulur'); assert.equal(s.hreyfingarlisti.n, 1);
  assert.equal(ljos({ postur: { postar: [p('constructor', 9)] } }).svara.n, 0);
});

test('vaktin: rauð ábending, þögull innlestur, rofin tenging og vél sem samstillir ekki', () => {
  assert.equal(ljos({ heilsa: { ok: false, alerts: ['🔴 a', '🟠 b', '🟠 c'] } }).vakt.texti, '1 alvarleg ábending og 2 minni');
  assert.equal(ljos({ heilsa: { ok: false, alerts: ['🟠 b'] } }).vakt.litur, 'gulur');
  assert.deepEqual([0.5, 3, 12, 30].map((k) => ljos({ thunderbird: keyrt(k) }).innlestur.litur), ['graenn', 'gulur', 'appelsinugulur', 'raudur']);
  assert.equal(ljos({ thunderbird: [] }).innlestur.litur, 'raudur', 'hefur aldrei lesið');
  assert.equal(ljos({ eldklar: keyrt(60) }).innlestur.texti, 'eldklar-pósturinn ekki lesinn í 2 daga');
  assert.equal(ljos({ thunderbird: keyrt(24 * 21 + 1) }).innlestur.texti, 'Thunderbird ekki lesinn í 21 dag');
  const te = (...a) => ljos({ tengingar: tengt(...a) }).tengingar;
  assert.deepEqual(te(['graent', 'raudt', 'gult']), { litur: 'raudur', n: 2, texti: '1 tenging rofin, prófað fyrir 24 klst.' }); assert.deepEqual(te(['graent', 'gult']), { litur: 'gulur', n: 1, texti: '1 tengingu þarf að skoða, prófað fyrir 24 klst.' });
  assert.equal(te(['graent']).texti, 'Allar lifandi, prófað fyrir 24 klst.', 'lyklaskráin ræður engu');
  assert.equal(te(['graent'], 8).litur, 'omaelt', 'vikugamalt próf segir ekkert um daginn í dag'); assert.equal(te([]).litur, 'omaelt');
  const bl = tengt(['graent', 'graent']); bl.services[0].profad = fyrir(90); assert.equal(ljos({ tengingar: bl }).tengingar.litur, 'omaelt', 'eitt nýtt próf gerir hin ekki ný');
  const cl = tengt(['graent']); cl.services.push({ id: 'claude-status', status: 'raudt', profad: fyrir(0) }); assert.equal(ljos({ tengingar: cl }).tengingar.litur, 'graenn', 'bilun hjá Claude er ekki rofin tenging hjá okkur');
  const v = (i, at, ath) => VELAR.map((vel, k) => ({ vel, at: k === i ? at : fyrir(0, 1), athugasemd: k === 0 ? ath : null }));
  assert.equal(ljos({ velar: v(1, fyrir(0, 30)) }).velar.litur, 'gulur', 'slökkt yfir nótt er ekki bilun');
  assert.equal(ljos({ velar: v(1, fyrir(5)) }).velar.texti, 'Skrifstofutölvan: ekkert lífsmark í 5 daga');
  assert.equal(ljos({ velar: v(9).slice(0, 2) }).velar.texti, 'Afgreiðslutölvan: ekkert lífsmark');
  const ss = (k) => 'annað | MasterCenter: Heimatolva=' + fyrir(0, 0.2) + ' Skrifstofutolva=' + fyrir(0, k) + ' Afgreidslutolva=' + fyrir(0, 0.3);
  assert.equal(ljos({ velar: v(9, null, ss(0.5)) }).velar.texti, 'Allar þrjár samstilltar');
  assert.equal(ljos({ velar: v(9, null, ss(20)) }).velar.texti, 'Skrifstofutölvan: ekki samstillt í 20 klst.');
  assert.equal(ljos({ velar: v(1, fyrir(0, 10), ss(24 * 20)) }).velar.texti, 'Skrifstofutölvan: ekki samstillt í 20 daga', 'slökkt núna, en var í gangi án þess að samstilla');
  assert.equal(ljos({ velar: v(1, fyrir(0, 20), ss(20.4)) }).velar.litur, 'graenn', 'samstillti rétt áður en slökkt var á henni');
  const tiu = v(9, null, ss(10)); tiu[0].at = fyrir(0, 10); tiu[1].at = fyrir(0, 10); assert.equal(ljos({ velar: tiu }).velar.texti, 'Allar þrjár með lífsmark', 'enginn hefur sagt frá samstillingu í 10 klst.');
  const thogul = v(9, null, 'MasterCenter: Heimatolva=' + fyrir(0, 40) + ' Skrifstofutolva=' + fyrir(0, 40.2) + ' Afgreidslutolva=' + fyrir(0, 40.3)); thogul[0].at = fyrir(0, 40);
  assert.deepEqual(ljos({ velar: thogul }).velar, { litur: 'gulur', n: 1, texti: 'Heimatölvan: ekkert lífsmark í 40 klst.' }, 'vélin sem segir frá þagnar: hinar eru ekki bilaðar fyrir það');
  assert.equal(ljos({ velar: [] }).velar.litur, 'omaelt');
  assert.equal(ljos({ velar: [v(9, null, ss(0.5))[0]] }).velar.texti, 'Allar þrjár samstilltar', 'samstilling er líka lífsmark vélar sem sendir ekkert sjálf');
  assert.equal(ljos({ velar: v(9, null, 'MasterCenter: fannst ekki') }).velar.texti, 'Heimatölvan: nær ekki í Drive-möppuna');
  assert.equal(L.samstilling([{ at: fyrir(0), athugasemd: 'MasterCenter: rugl' }, { at: fyrir(0) }]), null);
  assert.deepEqual(L.samstilling([{ at: fyrir(3), athugasemd: 'MasterCenter: A=' + fyrir(1) }, { at: fyrir(0), athugasemd: 'x | MasterCenter: A=' + fyrir(0) + ' B=' + fyrir(2) }]), { timar: { A: NU, B: NU - 2 * 864e5 }, sagt: NU });
});

test('hitt: eigin forgangur Agnars, nýjar villur, hægar síður, úreltir agentar og óskráðar lotur', () => {
  const o = (flag, status = 'beidni') => ({ flag, status });
  assert.deepEqual([[o(0)], [o(0), o(2)], [o(3)], [o(3, 'i_yfirferd')]].map((verkefni) => ljos({ verkefni }).verkefni.litur), ['gulur', 'appelsinugulur', 'raudur', 'graenn']);
  const vi = (opnar, nytt) => ljos({ villur: n(opnar, (i) => ({ fyrst_at: fyrir(i < nytt ? 0.5 : 3) })) }).bilad;
  assert.deepEqual([[4, 0], [4, 1], [9, 5]].map(([a, b]) => vi(a, b).litur), ['gulur', 'appelsinugulur', 'raudur']);
  assert.deepEqual([vi(4, 1).texti, vi(4, 2).texti, vi(1, 0).texti], ['4 opnar villur, 1 ný síðasta sólarhring', '4 opnar villur, 2 nýjar síðasta sólarhring', '1 opin villa, engin ný síðasta sólarhring']);
  assert.equal(ljos({ svor: [{ updated_at: fyrir(0) }] }).svorin.texti, '1 svar frá þér óunnið');
  const p = (dagar, svara) => ({ digest_id: 1, flokkur: 'annad', barst: fyrir(dagar), svara });
  assert.equal(ljos({ postur: { postar: [p(21, true)] } }).postur.texti, '1 póstur bíður, elsti 21 dags');
  assert.deepEqual(ljos({ postur: { postar: [p(9, false)] } }).postur, { litur: 'graenn', n: 0, texti: 'Engum pósti ósvarað' }, 'grænt ljós ber enga tölu');
  assert.deepEqual([2900, 3400, 5200, 9000].map((ms) => ljos({ hradi: { sidur: { sala: { ms, n: 9 }, fair: { ms: 99000, n: 2 } } } }).haegt.litur), ['graenn', 'gulur', 'appelsinugulur', 'raudur']);
  assert.deepEqual(ljos({ hradi: { sidur: { sala: { ms: 3359, n: 9 } } } }).haegt, { litur: 'gulur', n: 1, texti: 'Söluborð: 3,4 sek.', svar: 'Söluborð' });
  assert.equal(ljos({ agentar: { atridi: n(40, (i) => ({ merki: i < 6 ? '🔴' : '🟢' })) } }).agentar.texti, '6 af 40 úreltir, yfirferð 2 daga gömul');
  assert.deepEqual([1, 27, 31].map((olokid) => ljos({ lotur: { tolur: { olokid } } }).vikan.litur), ['gulur', 'appelsinugulur', 'raudur']);
  assert.deepEqual([12, 30, 60, 80].map((age_hours) => ljos({ ajour: { age_hours } }).ajour.litur), ['graenn', 'gulur', 'appelsinugulur', 'raudur']);
});

test('peran á Þjónustuborðinu: sömu mál og í Samþykkja; frestað og vinnublöð teljast ekki', () => {
  const m = (o) => ({ created_at: fyrir(3), due_at: null, important: false, snooze_til: null, tags: ['samthykki'], ...o }), b = (bord) => L.reikna({ ...ro(), bord }, NU).bord;
  assert.equal(b([m({ snooze_til: fyrir(-2) }), m({ tags: ['samthykki', 'ham:vinnublod'] })]).n, 0);
  assert.deepEqual(b([m(), m({ created_at: fyrir(0, 1) })]), { litur: 'gulur', n: 2, texti: '1 nýtt í dag' });
  assert.equal(b([m(), m({ important: true })]).litur, 'appelsinugulur'); assert.equal(b([m({ due_at: fyrir(1) })]).litur, 'raudur');
  assert.equal(b([m({ snooze_til: fyrir(1) })]).n, 1, 'frestur sem er liðinn');
});

test('mælt með: það alvarlegasta fyrst, peningar á undan öðru í sama lit, mest fimm, og gult aðeins til uppfyllingar', () => {
  const v = (o) => ({ ...Object.fromEntries(Object.keys(L.LJOS).map((id) => [id, { litur: 'graenn' }])), ...Object.fromEntries(Object.entries(o).map(([id, litur]) => [id, { litur }])) });
  assert.deepEqual(L.radlagt(v({ vikan: 'raudur', krofur: 'gulur', reikningar: 'appelsinugulur', haegt: 'omaelt' })), ['vikan', 'reikningar', 'krofur']);
  assert.deepEqual(L.radlagt(v({ verkefni: 'raudur', reikningar: 'raudur', orukkad: 'raudur', haegt: 'gulur' })), ['reikningar', 'orukkad', 'verkefni']);
  assert.equal(L.radlagt(v(Object.fromEntries(Object.keys(L.LJOS).map((id) => [id, 'raudur'])))).length, 5);
  assert.ok(!L.radlagt(v({ hreyfingarlisti: 'raudur' })).includes('hreyfingarlisti'), 'sama beiðnin er þegar undir svara');
});

test('vaktskráin: aðeins það sem versnaði í appelsínugult eða rautt er frétt; gat er hvorki frétt né núllstilling', async () => {
  const l = (litur) => ({ litur });
  assert.deepEqual(L.versnad({ a: l('graenn'), b: l('raudur'), c: l('gulur'), d: l('omaelt') }, { a: l('gulur'), b: l('raudur'), c: l('raudur'), d: l('raudur'), e: l('raudur') }), ['c']);
  const V = require('../netlify/functions/skipanabord-vakt-background.js'), net = global.fetch, sent = [], prof = [];
  const eldri = [{ timi: 'b', ljos: { vikan: l('omaelt') } }, { timi: 'a', ljos: { vikan: l('gulur') } }, ...n(40, () => ({ timi: 'x', ljos: {} }))];
  const gamlar = { ...L.HEIMILDIR };
  for (const h of Object.keys(L.HEIMILDIR)) L.HEIMILDIR[h] = async () => (h === 'lotur' ? { tolur: { olokid: 40 } } : h === 'heilsa' ? { ok: false, alerts: ['🔴 dæmi'] } : ro()[h]);
  global.fetch = async (u, o) => { if (o && o.method === 'POST') (/kerfisheilsa_probes/.test(o.body) ? prof : sent).push([String(u), JSON.parse(o.body)]); return new Response(JSON.stringify(/app_kv/.test(u) ? [{ value: { keyrslur: eldri } }] : []), { status: 200 }); };
  try {
    assert.equal((await V.handler()).statusCode, 200);
    const [kv, run] = sent; assert.match(kv[0], /\/app_kv\?on_conflict=key$/); assert.match(run[0], /\/automation_runs$/);
    assert.equal(kv[1].key, 'skipanabord_vakt'); assert.equal(kv[1].value.keyrslur.length, 30);
    assert.deepEqual(kv[1].value.keyrslur[0].versnad, ['vikan']); assert.deepEqual(kv[1].value.keyrslur[0].abendingar, ['🔴 dæmi']);
    assert.equal(run[1].job_name, 'skipanabord-vakt'); assert.equal(run[1].status, 'success'); assert.equal(sent.length, 2, 'ekkert annað er skrifað'); assert.equal(prof.length, 1, 'tengingarnar eru prófaðar á hverri vakt');
    global.fetch = async (u, o) => { if (o && o.method === 'POST') (/kerfisheilsa_probes/.test(o.body) ? prof : sent).push([String(u), JSON.parse(o.body)]); return new Response('x', { status: 500 }); };
    assert.equal((await V.handler()).statusCode, 500); assert.equal(sent.length, 3, 'náist gamla skráin ekki er hún aldrei yfirskrifuð'); assert.equal(sent[2][1].status, 'error');
  } finally { global.fetch = net; Object.assign(L.HEIMILDIR, gamlar); }
});

test('söfnun: ein hæg eða biluð heimild tefur hvorki né fellir hinar, og aldrei fleiri en leyft er í einu', async () => {
  let inni = 0, mest = 0;
  const god = async () => { inni++; mest = Math.max(mest, inni); await new Promise((r) => setTimeout(r, 15)); inni--; return [1]; };
  const t0 = Date.now(), r = await L.safna({}, { heimildir: { haeg: () => new Promise(() => {}), bilud: () => { throw new Error('x'); }, a: god, b: god, c: god, d: god }, samtimis: 3, hver: 60, heild: 400 });
  assert.deepEqual(r.brast.sort(), ['bilud', 'haeg']); assert.equal(r.gogn.haeg, null); assert.deepEqual(r.gogn.d, [1]);
  assert.ok(mest <= 3 && Date.now() - t0 < 350);
  const s = await L.safna({}, { heimildir: Object.fromEntries(n(6, (i) => ['h' + i, () => new Promise(() => {})])), samtimis: 1, hver: 100, heild: 250 });
  assert.equal(s.brast.length, 6); assert.ok(s.ms < 400, 'heildartíminn heldur þótt allt hangi');
});

test('fallið: aðeins stjórnandi, aðeins lestur, og svar með gati er ekki geymt', async () => {
  const F = require('../netlify/functions/skipanabord-stada.js'), hlid = B.krefjastStjornanda, gamlar = { ...L.HEIMILDIR }, net = global.fetch, ev = { httpMethod: 'GET', headers: { cookie: 'x=1; hub_user=KAKA' } };
  let sott = 0, brestur = true, kaka = null;
  for (const h of Object.keys(L.HEIMILDIR)) L.HEIMILDIR[h] = async (c) => { sott++; kaka = c.kaka; if (h === 'lotur' && brestur) throw new Error('x'); return ro()[h]; };
  global.fetch = async () => new Response(JSON.stringify([{ value: { keyrslur: [{ timi: '2027-01-01T07:20:00Z', versnad: ['vikan'], abendingar: ['LEYNT'] }] } }]), { status: 200 });
  try {
    for (const k of [401, 403]) { B.krefjastStjornanda = async () => ({ svar: B.json(k, { error: 'x' }) }); assert.equal((await F._innra(ev)).statusCode, k); }
    assert.equal(sott, 0);
    B.krefjastStjornanda = async () => ({ nafn: 'Stjórnandi' }); F._hreinsa();
    assert.equal((await F._innra({ ...ev, httpMethod: 'POST' })).statusCode, 405); assert.equal((await F._innra({ httpMethod: 'GET', headers: {} })).statusCode, 401); assert.equal(sott, 0);
    const r = await F._innra(ev), j = JSON.parse(r.body), fj = Object.keys(L.HEIMILDIR).length;
    assert.equal(r.statusCode, 200); assert.equal(r.headers['cache-control'], 'no-store'); assert.equal(kaka, 'KAKA'); assert.deepEqual(j.brast, ['lotur']); assert.equal(j.verk.vikan.litur, 'omaelt');
    assert.deepEqual(j.vakt, { timi: '2027-01-01T07:20:00Z', versnad: ['vikan'] }); assert.doesNotMatch(r.body, /LEYNT|KAKA/);
    brestur = false; await F._innra(ev); assert.equal(sott, 2 * fj); await F._innra(ev); assert.equal(sott, 2 * fj, 'heilt svar er geymt í mínútu');
  } finally { B.krefjastStjornanda = hlid; Object.assign(L.HEIMILDIR, gamlar); global.fetch = net; F._hreinsa(); }
});

test('svarið ber aðeins tölur og stuttan texta: ekkert nafn, heiti verkstaðar né upphæð úr gögnunum', () => {
  const leynt = { nafn: 'LEYNT', customer_nafn: 'LEYNT', fra: 'LEYNT', efni: 'LEYNT', samtals: 987654, kr: 987654, title: 'LEYNT' };
  const r = L.reikna({ ...ro(), drog: { verk: [{ ...leynt, ws: 'Leynigata 9', wm: '2026-10', sent: false }] }, krafaSl: [{ ...leynt, dagar: 90 }], postur: { postar: [{ ...leynt, digest_id: 3, flokkur: 'hreyfingarlisti', barst: fyrir(9) }] },
    rukkun: [{ ...leynt, created_at: fyrir(90), tags: ['krofur:rukka'] }], bord: [{ ...leynt, created_at: fyrir(9), tags: [] }], heilsa: { ok: false, alerts: ['🔴 LEYNT'] } }, NU);
  assert.doesNotMatch(JSON.stringify(r), /LEYNT|Leynigata|987654/);
  for (const x of Object.values(r.verk)) assert.ok(x.texti.length <= 52, x.texti);
});

test('grunnurinn svarar ekki: engin heimild úr honum skilar tómu, og ekkert ljós verður grænt', async () => {
  const net = global.fetch; global.fetch = async () => new Response('{"message":"niðri"}', { status: 500 });
  try {
    const { gogn } = await L.safna({ kaka: 'x', nu: NU }), { verk, bord } = L.reikna(gogn, NU);
    assert.deepEqual(Object.keys(verk).filter((id) => verk[id].litur !== 'omaelt'), ['vakt']); assert.equal(bord.litur, 'omaelt');
    assert.equal(verk.vakt.litur, 'raudur', 'heilsuvaktin segir sjálf að grunnurinn svari ekki');
  } finally { global.fetch = net; }
});
