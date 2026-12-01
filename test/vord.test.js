// Lives outside netlify/functions/ on purpose — see nlsh-section-map.test.js.
//
// VÖRÐURINN (_vord.js). Lifandi stig frá 01.12.2026 er SKRÁNING (fail-open):
//   1. án köku og án tóka → fallið keyrir og agent_logs fær 'myndi_hafna';
//   2. gölluð kaka eða tóki → sama, 'myndi_hafna', beiðnin fer samt í gegn;
//   3. gild kaka eða gildur tóki (haus EÐA ?_hubtoki=) → inn, engin 'myndi_hafna', _hubtoki berst ekki inn í fallið;
//   4. grunnur niðri, hangir eða hub_vord='lokad' → inn ('ekki_stadfest' ef auðkenni var lagt fram);
//   5. HUB_VORD_STIG=slokkt → engin skráning (neyðarafköllun);
//   6. eigin föll sem kalla hvert á annað fá tókann; önnur hýsing fær hann aldrei.
// Keyrsla: node --test test/vord.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
process.env.HUB_VORD_FRESTUR_MS = '200';   // tímaþak varðarins stytt í prófinu (2000 í loftinu)
delete process.env.HUB_STAFF_PASSWORD;

const LEYND = 'prufuleyndarmal-vord-0123456789';
const PW = '2026-11-01T00:00:00+00:00';
let STILLING, NOTENDUR, HAMUR, LOG, UTKOLL, DB_NIDRI;
function nytt() {
  STILLING = [{ session_secret: LEYND, pw_changed_at: PW }];
  NOTENDUR = { 1: { id: 1, nafn: 'Prufa Stjóri', notandanafn: 'ps', rola: 'Admin', virkur: true },
    2: { id: 2, nafn: 'Prufa Starfs', notandanafn: 'pst', rola: 'Starfsmaður', virkur: true },
    3: { id: 3, nafn: 'Hætt', notandanafn: 'h', rola: 'Starfsmaður', virkur: false } };
  HAMUR = { hamur: 'lokad' }; LOG = []; UTKOLL = []; DB_NIDRI = false; HAMUR_BILAR = false; HANGIR = false; NOTANDALEIT = 0;
}
let HAMUR_BILAR = false, HANGIR = false, NOTANDALEIT = 0;
nytt();
const ok = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
globalThis.fetch = async (input, init = {}) => {
  const url = String(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (url.startsWith('https://x.test/rest/v1/')) {
    const p = url.slice('https://x.test/rest/v1/'.length);
    // Skráning má ekki hanga með grunninum — annars sést ekki hvað hefði verið hafnað.
    if (p.startsWith('agent_logs')) { LOG.push(JSON.parse(init.body)); return ok([]); }
    if (HANGIR) {
      // Hangir þar til vörðurinn aborts (tímaþak). Loforð sem aldrei leysist lætur node:test hætta.
      await new Promise((resolve) => {
        const sig = init && init.signal;
        const done = () => resolve();
        if (sig) {
          if (sig.aborted) return done();
          sig.addEventListener('abort', done, { once: true });
        }
        setTimeout(done, 10000);
      });
      return { ok: false, status: 500, json: async () => ({}), text: async () => '' };
    }
    if (DB_NIDRI) return { ok: false, status: 500, json: async () => ({}), text: async () => '' };
    if (p.startsWith('hub_adgangar_stilling')) return ok(STILLING);
    if (p.startsWith('hub_adgangar?id=eq.')) { NOTANDALEIT++; const id = Number(p.match(/id=eq\.(\d+)/)[1]); return ok(NOTENDUR[id] ? [NOTENDUR[id]] : []); }
    if (p.startsWith('app_kv?key=eq.hub_vord')) {
      if (HAMUR_BILAR) return { ok: false, status: 503, json: async () => ({}), text: async () => '' };
      return ok(HAMUR === undefined ? [] : [{ value: HAMUR }]);
    }
    return ok([]);
  }
  const h = new Headers(init.headers || {});
  UTKOLL.push({ url, toki: h.get('x-hub-toki') });
  return ok({ url });
};

const V = require('../netlify/functions/_vord');

function kaka(uid, { exp = Math.floor(Date.now() / 1000) + 3600, v = PW, leynd = LEYND } = {}) {
  const gogn = Buffer.from(JSON.stringify({ uid, exp, v })).toString('base64url');
  const sig = crypto.createHmac('sha256', leynd).update(gogn).digest('base64url');
  return 'hub_user=' + encodeURIComponent(gogn + '.' + sig);
}
function toki(minAftur = 0, leynd = LEYND) {
  const m = Math.floor(Date.now() / 60000) - minAftur;
  return m + '.' + crypto.createHmac('sha256', leynd).update('hub-api|' + m).digest('hex');
}
function vafid(st) {
  const kallad = [];
  const h = V.vafinn(async (e) => { kallad.push(e); return { statusCode: 200, body: JSON.stringify({ gogn: true }) }; }, { fall: 'prufufall', ...(st || {}) });
  return { h, kallad };
}
const ev = (o = {}) => ({ httpMethod: 'GET', headers: {}, queryStringParameters: {}, ...o });
const fyrir = (t) => test(t[0], async () => { nytt(); V._endurstilla(); delete process.env.HUB_VORD_STIG; await t[1](); });
// Próf sem eru ÓHÁÐ stiginu keyra alltaf: forspurn appsins (plástur 514 treystir á hana) og tókinn í innri köllum.
const alltaf = (t) => test(t[0], async () => { nytt(); V._endurstilla(); delete process.env.HUB_VORD_STIG; await t[1](); });

test('stig: sjálfgefið er skraning og óinnskráð beiðni er skráð, ekki stöðvuð; slokkt sleppir skráningu', async () => {
  nytt(); V._endurstilla();
  delete process.env.HUB_VORD_STIG;
  assert.equal(V.stig(), 'skraning');
  assert.equal(V.SLOKKT, false);
  const r = await V.hlid(ev(), { fall: 'prufufall' });
  assert.equal(r, null, 'skraning stöðvar ekki');
  assert.equal(LOG.at(-1).action, 'myndi_hafna');
  assert.equal(LOG.at(-1).output.hefur_koku, false);
  assert.equal(LOG.at(-1).output.hefur_toka, false);
  process.env.HUB_VORD_STIG = 'slokkt';
  try {
    assert.equal(V.stig(), 'slokkt');
    assert.equal(V.SLOKKT, true);
    const n = LOG.length;
    assert.equal(await V.hlid(ev(), { fall: 'prufufall' }), null);
    assert.equal(LOG.length, n, 'slokkt skráir ekki');
  } finally { delete process.env.HUB_VORD_STIG; }
  assert.equal(V.hafnad(401, ev()).statusCode, 401);
});

fyrir(['án innskráningar → fallið keyrir og óauðkennd beiðni er skráð myndi_hafna', async () => {
  const { h, kallad } = vafid();
  const r = await h(ev());
  assert.equal(r.statusCode, 200);
  assert.equal(JSON.parse(r.body).gogn, true);
  assert.equal(kallad.length, 1);
  assert.equal(LOG.at(-1).action, 'myndi_hafna');
  assert.equal(LOG.at(-1).output.villa, 401);
}]);
fyrir(['gild kaka → fallið keyrir og er ekki skráð sem myndi_hafna; starfsmaður (ekki Admin) kemst inn', async () => {
  const { h, kallad } = vafid();
  assert.equal((await h(ev({ headers: { cookie: kaka(2) } }))).statusCode, 200);
  assert.equal(kallad.length, 1);
  assert.equal(LOG.some(l => l.action === 'myndi_hafna'), false);
}]);
fyrir(['fölsuð / útrunnin / gömul kaka og óvirkur notandi → inn en skráð myndi_hafna', async () => {
  const { h, kallad } = vafid();
  for (const c of [kaka(1, { leynd: 'rangt-leyndarmal-xxxxxxxx' }), kaka(1, { exp: 1000 }), kaka(1, { v: 'gamalt' }), kaka(3), kaka(99), 'hub_user=stutt']) {
    assert.equal((await h(ev({ headers: { cookie: c } }))).statusCode, 200, c.slice(0, 30));
  }
  assert.equal(kallad.length, 6);
  assert.ok(LOG.filter(l => l.action === 'myndi_hafna').length >= 1);
}]);
fyrir(['gildur tóki í haus eða ?_hubtoki= → inn; _hubtoki berst ekki inn í fallið', async () => {
  const { h, kallad } = vafid();
  assert.equal((await h(ev({ headers: { 'x-hub-toki': toki() } }))).statusCode, 200);
  const r = await h(ev({ queryStringParameters: { _hubtoki: toki(3), worksite: 'A' }, rawQuery: `_hubtoki=${toki(3)}&worksite=A` }));
  assert.equal(r.statusCode, 200);
  assert.deepEqual(kallad[1].queryStringParameters, { worksite: 'A' });
  assert.equal(kallad[1].rawQuery, 'worksite=A');
  assert.ok(LOG.some(l => l.action === 'inn' && l.output.via === 'toki'));
}]);
fyrir(['rangur, gamall (11 mín) eða framtíðar-tóki → inn en skráð myndi_hafna', async () => {
  const { h, kallad } = vafid();
  for (const t of [toki(0, 'annad-leyndarmal'), toki(11), toki(-5), '123.abc', 'rusl']) {
    assert.equal((await h(ev({ headers: { 'x-hub-toki': t } }))).statusCode, 200, t);
  }
  assert.equal(kallad.length, 5);
  assert.ok(LOG.some(l => l.action === 'myndi_hafna' && l.output.hefur_toka === true));
}]);
fyrir(['innskráning ekki sett upp eða gagnagrunnur niðri → inn og ekki_stadfest (aldrei lokað)', async () => {
  const { h, kallad } = vafid();
  STILLING = [];
  assert.equal((await h(ev({ headers: { cookie: kaka(1) } }))).statusCode, 200);
  assert.equal(LOG.at(-1).action, 'ekki_stadfest');
  assert.equal(kallad.length, 1);
  V._endurstilla(); HAMUR = { hamur: 'lokad' }; STILLING = [{ session_secret: LEYND, pw_changed_at: PW }];
  DB_NIDRI = true;
  const r = await h(ev({ headers: { cookie: kaka(1) } }));
  assert.equal(r.statusCode, 200);
  assert.equal(LOG.at(-1).action, 'ekki_stadfest');
  assert.equal(kallad.length, 2);
}]);
fyrir(['app_kv hub_vord lokad/lokud er hunsað — óinnskráð beiðni keyrir samt', async () => {
  const { h, kallad } = vafid();
  HAMUR = { hamur: 'lokad' };
  assert.equal((await h(ev())).statusCode, 200);
  HAMUR = { hamur: 'lokad', opin: ['annad'] };
  assert.equal((await h(ev())).statusCode, 200);
  HAMUR = { hamur: 'skraning', lokud: ['prufufall'] };
  assert.equal((await h(ev())).statusCode, 200);
  assert.equal(kallad.length, 3);
  assert.ok(LOG.every(l => l.action === 'myndi_hafna'));
}]);
fyrir(['hamurFyrir helst til en hliðið les hann ekki — lokad í app_kv lokar ekki beiðni', async () => {
  const { h, kallad } = vafid();
  HAMUR_BILAR = true;
  assert.equal(await V.hamurFyrir('prufufall'), 'skraning');
  HAMUR_BILAR = false; HAMUR = { hamur: 'lokad' }; V._endurstilla();
  assert.equal(await V.hamurFyrir('prufufall'), 'lokad');
  assert.equal((await h(ev({ headers: { cookie: kaka(1) } }))).statusCode, 200, 'hliðið hunsar lokad');
  assert.equal(kallad.length, 1);
  assert.equal(LOG.some(l => l.action === 'myndi_hafna'), false);
  V._rennaUt(); HAMUR = undefined;
  assert.equal(await V.hamurFyrir('prufufall'), 'lokad', 'síðasti þekkti hamur helst í hamurFyrir');
  assert.ok(LOG.some(l => l.action === 'hamur_vantar'));
  assert.equal((await h(ev())).statusCode, 200, 'hliðið lokar samt ekki');
}]);
fyrir(['Supabase HANGIR: innskráð beiðni kemst inn innan þaks; óinnskráð bíður ekki eftir grunni; myntun tóka gefst upp', async () => {
  const { h, kallad } = vafid();
  const thak = 5 * V.FRESTUR_MS;
  HAMUR = { hamur: 'lokad' };
  V._gleymaStillingu(); HANGIR = true;
  let t0 = Date.now();
  let r = await h(ev({ headers: { cookie: kaka(1) } }));
  assert.equal(r.statusCode, 200, 'innskráður kemst inn þó grunnurinn hangi');
  assert.equal(kallad.length, 1);
  assert.equal(LOG.at(-1).action, 'ekki_stadfest');
  assert.ok(Date.now() - t0 < thak, 'kaka tafðist ' + (Date.now() - t0) + ' ms');
  V._endurstilla(); HANGIR = true;
  t0 = Date.now();
  assert.equal((await h(ev())).statusCode, 200);
  assert.ok(Date.now() - t0 < V.FRESTUR_MS, 'óinnskráð beiðni má ekki bíða eftir hangandi grunni, var ' + (Date.now() - t0));
  assert.equal(LOG.at(-1).action, 'myndi_hafna');
  t0 = Date.now();
  assert.equal(await V.myntaToki(), '');
  assert.ok(Date.now() - t0 < 2 * V.FRESTUR_MS + 100);
  HANGIR = false;
}]);
fyrir(['OPTIONS fer alltaf í gegn; opidEf hleypir kúnnaslóð í gegn án skráningar', async () => {
  const { h, kallad } = vafid({ opidEf: (e) => !!(e.queryStringParameters || {}).token });
  assert.equal((await h(ev({ httpMethod: 'OPTIONS' }))).statusCode, 200);
  assert.equal((await h(ev({ queryStringParameters: { token: 'abc' } }))).statusCode, 200);
  assert.equal(LOG.some(l => l.action === 'myndi_hafna'), false);
  assert.equal((await h(ev({ queryStringParameters: { list: '1' } }))).statusCode, 200);
  assert.equal(LOG.at(-1).action, 'myndi_hafna');
  assert.equal(kallad.length, 3);
}]);
fyrir(['stjornandi: starfsmaður og tóki skráð sem 403 en komast inn; Admin-kaka óskráð', async () => {
  const { h, kallad } = vafid({ stjornandi: true });
  assert.equal((await h(ev({ headers: { cookie: kaka(2) } }))).statusCode, 200);
  assert.equal(LOG.at(-1).action, 'myndi_hafna');
  assert.equal(LOG.at(-1).output.villa, 403);
  const n = LOG.length;
  assert.equal((await h(ev({ headers: { cookie: kaka(1) } }))).statusCode, 200);
  assert.equal(LOG.length, n, 'Admin er ekki skráður myndi_hafna');
  V._endurstilla();
  assert.equal((await h(ev({ headers: { 'x-hub-toki': toki() } }))).statusCode, 200);
  assert.equal(LOG.at(-1).action, 'myndi_hafna');
  assert.equal(LOG.at(-1).output.villa, 403);
  assert.equal(kallad.length, 3);
}]);
alltaf(['forspurn appsins með x-hub-toki fær 204 frá verðinum; annar uppruni/aðrir hausar → fallið svarar sjálft', async () => {
  const { h, kallad } = vafid();
  const APP = 'https://slokkvitaeki.netlify.app';
  const r = await h(ev({ httpMethod: 'OPTIONS', headers: { origin: APP, 'access-control-request-headers': 'content-type, x-hub-toki' } }));
  assert.equal(r.statusCode, 204);
  assert.equal(r.headers['Access-Control-Allow-Origin'], APP);
  assert.match(r.headers['Access-Control-Allow-Headers'], /x-hub-toki/);
  assert.equal(kallad.length, 0);
  assert.equal((await h(ev({ httpMethod: 'OPTIONS', headers: { origin: 'https://illt.example', 'access-control-request-headers': 'x-hub-toki' } }))).statusCode, 200);
  assert.equal((await h(ev({ httpMethod: 'OPTIONS', headers: { origin: APP, 'access-control-request-headers': 'content-type' } }))).statusCode, 200);
  assert.equal(kallad.length, 2);
}]);
fyrir(['skjal-tóki kúnnagáttarinnar: opnar AÐEINS sitt skjal og aðeins stutta stund', async () => {
  const st = (id, exp = Math.floor(Date.now() / 1000) + 600, leynd = LEYND) => exp + '.' + crypto.createHmac('sha256', leynd).update('skjal|' + id + '|' + exp).digest('hex');
  const { h, kallad } = vafid({ opidEf: (e) => { const q = (e && e.queryStringParameters) || {}; return !!(q.id && q.st) && V.erGildurSkjalToki(q.id, q.st); } });
  assert.equal((await h(ev({ queryStringParameters: { id: 'drive-1', st: st('drive-1') } }))).statusCode, 200);
  assert.equal(LOG.some(l => l.action === 'myndi_hafna'), false, 'gilt skjal-tóki er ekki skráð sem höfnun');
  for (const [q, af] of [
    [{ id: 'drive-2', st: st('drive-1') }, 'annað skjal'],
    [{ id: 'drive-1', st: st('drive-1', Math.floor(Date.now() / 1000) - 5) }, 'útrunninn'],
    [{ id: 'drive-1', st: st('drive-1', Math.floor(Date.now() / 1000) + 3600) }, 'of langur gildistími'],
    [{ id: 'drive-1', st: st('drive-1', undefined, 'rangt-leyndarmal') }, 'rangur lykill'],
  ]) {
    assert.equal((await h(ev({ queryStringParameters: q }))).statusCode, 200, af);
  }
  assert.ok(LOG.some(l => l.action === 'myndi_hafna'), 'ógilt skjal-tóki yrði hafnað');
  assert.equal(kallad.length, 5);
}]);
fyrir(['notandaleitin er í skyndiminni (60 s): sama kaka tvisvar → ein leit', async () => {
  const { h } = vafid();
  await h(ev({ headers: { cookie: kaka(2) } }));
  await h(ev({ headers: { cookie: kaka(2) } }));
  assert.equal(NOTANDALEIT, 1);
}]);
fyrir(['hafnad() til Slökkvitækis-appsins ber CORS-haus; aðrir uppruni ekki', async () => {
  assert.equal(V.hafnad(401, ev({ headers: { origin: 'https://slokkvitaeki.netlify.app' } })).headers['Access-Control-Allow-Origin'], 'https://slokkvitaeki.netlify.app');
  assert.equal(V.hafnad(401, ev({ headers: { origin: 'https://illt.example' } })).headers['Access-Control-Allow-Origin'], undefined);
}]);
alltaf(['innri köll: fetch á eigin /api/ og /.netlify/functions/ fær tókann; önnur hýsing ALDREI', async () => {
  await fetch('https://brunaholf.netlify.app/api/worksites?x=1');
  await fetch('https://brunaholf.netlify.app/.netlify/functions/debtors', { method: 'POST', headers: { 'content-type': 'application/json' } });
  await fetch('https://illt.example/api/worksites');
  await fetch('https://brunaholf.netlify.app/index.html');
  assert.ok(UTKOLL[0].toki && await V.erGildurToki(UTKOLL[0].toki));
  assert.ok(UTKOLL[1].toki);
  assert.equal(UTKOLL[2].toki, null);
  assert.equal(UTKOLL[3].toki, null);
}]);

// ── ÖLL vafin föll: 401-prófið er sleppt á skráningarstigi. Það keyrði öll föllin í alvöru
// þegar hliðið hleypti í gegn (CI 17.11) og hékk. Það vaknar þegar höfnun er tengd af ásetningi.
const DIR = path.join(__dirname, '..', 'netlify', 'functions');
const vafin = fs.readdirSync(DIR).filter(f => f.endsWith('.js') && !f.startsWith('_'))
  .filter(f => /require\('\.\/_vord'\)/.test(fs.readFileSync(path.join(DIR, f), 'utf8')));
const SLEPPA_401 = 'skráningarstig hafnar ekki — allsherjarpróf á 401 vaknar þegar höfnun er tengd';
test(`öll vafin föll (${vafin.length}) svara 401 óinnskráð og flytja út óvarinn _innra`, { skip: SLEPPA_401 }, async () => {
  nytt(); V._endurstilla();
  const ekkiHladid = [], opin = [];
  for (const f of vafin) {
    let m;
    try { m = require(path.join(DIR, f)); } catch (e) { ekkiHladid.push(f + ': ' + String(e.message).slice(0, 60)); continue; }
    assert.equal(m.handler._vord, f.replace(/\.js$/, ''), f + ' er ekki vafið með réttu nafni');
    assert.equal(typeof m._innra, 'function', f + ' vantar _innra');
    const fyrirUt = UTKOLL.length;
    for (const method of ['GET', 'POST']) {
      const r = await m.handler(ev({ httpMethod: method, body: '{}' }));
      if (!r || r.statusCode !== 401) opin.push(f + ' ' + method + ' → ' + (r && r.statusCode));
    }
    assert.equal(UTKOLL.length, fyrirUt, f + ' kallaði út á netið óinnskráð');
  }
  assert.deepEqual(opin, []);
  // Föll sem þurfa pakka sem eru ekki í vinnutrénu eru sögð hér, ekki falin
  if (ekkiHladid.length) console.log('# ekki hlaðið (vantar pakka):', ekkiHladid.join(' · '));
  assert.ok(ekkiHladid.length <= 10, 'of mörg föll hlóðust ekki: ' + ekkiHladid.length);
});
// Bein innri köll (require) fara framhjá HTTP og bera hvorki köku né tóka: þau VERÐA að nota _innra, annars stöðvar
// vörðurinn t.d. áætlaða heilsuvakt eða póstinnsog þegar lokað er (daily-health-background, gmail-ingest-background — CI 17.11).
test('ekkert fall kallar beint á vafinn handler (aðeins um _innra)', () => {
  const vafinNofn = new Set(vafin.map(f => f.replace(/\.js$/, '')));
  const brot = [];
  for (const f of fs.readdirSync(DIR).filter(x => x.endsWith('.js'))) {
    const s = fs.readFileSync(path.join(DIR, f), 'utf8');
    for (const m of s.matchAll(/\{([^}]*)\}\s*=\s*require\(\s*['"]\.\/([\w-]+?)(?:\.js)?['"]\s*\)/g)) {
      if (vafinNofn.has(m[2]) && /\bhandler\b/.test(m[1])) brot.push(`${f}: {…handler…} = require('./${m[2]}')`);
    }
    for (const m of s.matchAll(/require\(\s*['"]\.\/([\w-]+?)(?:\.js)?['"]\s*\)\s*\.handler/g)) if (vafinNofn.has(m[1])) brot.push(`${f}: require('./${m[1]}').handler`);
    for (const m of s.matchAll(/(?:const|let|var)\s+(\w+)\s*=\s*require\(\s*['"]\.\/([\w-]+?)(?:\.js)?['"]\s*\)/g)) {
      if (!vafinNofn.has(m[2])) continue;
      const v = m[1];
      const allt = (s.match(new RegExp('\\b' + v + '\\.handler\\b', 'g')) || []).length;
      const varid = (s.match(new RegExp('\\b' + v + '\\._innra\\s*\\|\\|\\s*' + v + '\\.handler\\b', 'g')) || []).length;
      if (allt > varid) brot.push(`${f}: ${v}.handler (${m[2]}) án _innra`);
    }
  }
  assert.deepEqual(brot, []);
});
test('póstur, verkefnalisti og gagnastaða: óauðkenndur, kaka og tóki komast inn; óauðkenndur er skráður', async () => {
  nytt(); V._endurstilla();
  const einingar = [
    ['inbox', require('../netlify/functions/inbox'), ev()],
    ['postleit', require('../netlify/functions/postleit'), ev({ queryStringParameters: { q: 'samningur' } })],
    ['verkefnalisti', require('../netlify/functions/verkefnalisti'), ev()],
    ['data-sources-status', require('../netlify/functions/data-sources-status'), ev()],
  ];
  for (const [nafn, m, e] of einingar) {
    LOG.length = 0; V._endurstilla();
    const r = await m.handler(e);
    const body = JSON.parse(r.body || '{}');
    assert.notEqual(body.error, 'LOGIN_REQUIRED', nafn + ' ' + r.statusCode);
    assert.equal(LOG.at(-1) && LOG.at(-1).action, 'myndi_hafna', nafn + ' ' + JSON.stringify(LOG.at(-1)));
    assert.equal(LOG.at(-1).target, nafn);
  }
  const inbox = einingar[0][1];
  const postleit = einingar[1][1];
  LOG.length = 0; V._endurstilla();
  const medKoku = await inbox.handler(ev({ headers: { cookie: kaka(2) } }));
  assert.equal(medKoku.statusCode, 200);
  assert.equal(LOG.some(l => l.action === 'myndi_hafna'), false, 'gild kaka á inbox');
  LOG.length = 0; V._endurstilla();
  const medToka = await postleit.handler(ev({
    headers: { 'x-hub-toki': toki() },
    queryStringParameters: { q: 'póstur' },
  }));
  assert.notEqual(JSON.parse(medToka.body || '{}').error, 'LOGIN_REQUIRED');
  assert.ok(LOG.some(l => l.action === 'inn' && l.target === 'postleit' && l.output.via === 'toki'));
});

test('ESM-fallið timavera-maeting er vafið og svarar 401 óinnskráð', { skip: SLEPPA_401 }, async () => {
  nytt(); V._endurstilla();
  const m = await import(require('node:url').pathToFileURL(path.join(DIR, 'timavera-maeting.js')).href);
  assert.equal(m.handler._vord, 'timavera-maeting');
  const fyrirUt = UTKOLL.length;
  assert.equal((await m.handler(ev())).statusCode, 401);
  assert.equal(UTKOLL.length, fyrirUt);
});
