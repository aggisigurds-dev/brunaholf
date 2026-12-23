// hub-adgangar.js — notendaskrá, innskráning og aðgangsstjórn (admin) fyrir stjórnstöðina.
//
//   GET  /api/hub-adgangar              → { setupNeeded, authed, user }            (opið — ber engin leyndarmál)
//   GET  /api/hub-adgangar?listi=1      → starfsmannalisti + stilling              (aðeins Admin)
//   POST /api/hub-adgangar { action }
//        opið:    login {nn,password} · logout · setup {code,password} · gleymt {postfang}
//        Admin:   vista {…notandi} · eyda {id} · opna {id} · breyta_lykilord {nytt} · senda {id}
//
// Agnar 19.10.2026: „geturðu opnað að ég geti stofnað notendur, lykilorð, heimildir". Notandanafn er
// skammstöfun (AS), EITT sameiginlegt lykilorð fyrir alla, Agnar er admin. „Gleymt lykilorð" sendir
// notandanafn + lykilorð á skráð póstfang.
//
// ÁFANGI 1 — hliðar EKKI önnur föll: þetta skrifar aðeins notendaskrána og setur cookie `hub_user`.
// Önnur hub-föll eru enn varin af requireStaff (HUB_STAFF_PASSWORD, fail-open) — að tengja þau við þessa
// innskráningu er sér-ákvörðun Agnars (sjá minni: project-hub-auth-gate).
//
// Töflur (sql/2026-10-19_hub_adgangar.sql): hub_adgangar (notendur) + hub_adgangar_stilling (ein röð:
// lykilorðs-hash, dulritað lykilorð til útsendingar, session-lykill, setup-kóði). RLS á, engar policies →
// aðeins þjónustulykillinn (þetta fall) kemst í þær.
//
// Lykilorðið er geymt tvisvar: scrypt-hash (innskráning) og AES-256-GCM dulritað (aðeins til að geta SENT
// það í „gleymt lykilorð"/„senda aðgang" — það er krafan). Dulritunarlykill = sha256 af þjónustulyklinum
// sem býr aðeins í Netlify-env, ekki í gagnagrunninum. Session-token er undirritað með session_secret
// sem breytist þegar lykilorði er skipt → öll önnur session ógildast.

const crypto = require('crypto');
const P = require('./_portal');
const HeimdallGoogle = require('./_heimdall-google-login');

const COOKIE = 'hub_user';
const TTL = 60 * 60 * 10;               // sjálfgefið: 10 klst
const TTL_ALLTAF = 60 * 60 * 24 * 365;  // „haldast alltaf innskráður": eitt ár (ógildist samt við lykilorðaskipti)
const ttlFor = (st) => (st && st.session_alltaf ? TTL_ALLTAF : TTL);
const ROLUR = ['Admin', 'Starfsmaður', 'Afgreiðsla'];
const FELOG = ['Brunahólf', 'Slökkvitæki'];
// Síðurnar sem hægt er að veita aðgang að. Orðin eru geymd eins og þau birtast í valmyndinni.
const SIDUR = ['Fjármála-yfirlit', 'Kröfu yfirlit', 'Mæting · verkstaðir', 'Efniskostnaður', 'Ajour', 'Vinnubók',
  'Gerð reikninga', 'Viðskiptavinir', 'Skjöl', 'Póstleit', 'TurboPaint', 'J.A.R.V.I.S.'];
// 03.11.2026 (Agnar: „ég þarf að geta merkt við allar síður í kerfinu, ekki bara eitthvað random"): síða er nú LYKILL per app —
//   'slokk:<data-view eða slóð>'  = síða í Slökkvitæki-appinu (listinn er lesinn lifandi úr hliðarstiku appsins)
//   'hub:<flipa-id>'              = flipi í Brunahólfi (listinn kemur úr hub_state, sjá hubKatalog)
//   'slokk:*' / 'hub:*' = allar síður appsins · 'slokk:!' / 'hub:!' = engin síða.
// Enginn lykill fyrir app = engin takmörkun þar (eins og fyrir 03.11), svo ekkert breytist fyrr en admin vistar val.
// Gömlu orðin í SIDUR eru áfram gild (adgangar.html notar þau) en framfylgja engu; Aðgangsstýringin býður þau sem tillögu.
const okSida = (p) => typeof p === 'string' && (SIDUR.includes(p) || /^(slokk|hub):[^\s<>"'`\\]{1,80}$/.test(p));
const MAX_SIDUR = 400;
const HUB_ARFUR = { 'Fjármála-yfirlit': 'hub:fjarmalyfirlit', 'Kröfu yfirlit': 'hub:krofuyfirlit', 'Mæting · verkstaðir': 'hub:tvmaeting',
  'Efniskostnaður': 'hub:efniskostnadur', 'Ajour': 'hub:ajour', 'Vinnubók': 'hub:vinnubok', 'Gerð reikninga': 'hub:gerdreikninga',
  'Viðskiptavinir': 'hub:vidskiptavinir', 'Póstleit': 'hub:postleit', 'TurboPaint': 'hub:turbopaint', 'J.A.R.V.I.S.': 'hub:jarvis' }; // 'Skjöl' á engan flipa
const MAX_MISTOK = 8;
const LAS_MIN = 15;
const SENDA_BIL_MIN = 5;
// Póstur fer alltaf um Brunahólf (gmail-send býr þar) — líka þegar Slökkvitæki-eintak fallsins sendir.
const MAIL_ORIGIN = 'https://brunaholf.netlify.app';
// PÓST-TÓKINN (16.11.2026): gmail-send (brunaholf) hleypir aðeins inn innskráðum eða þjóni með þennan tóka:
//   x-postur-toki: <mínúta>.<HMAC-SHA256(session_secret, 'postur-senda|'+mínúta)>, gildir 10 mín.
// Lykillinn er session_secret úr hub_adgangar_stilling — SAMEIGINLEGUR báðum vefjum (sama röð og innskráningin les).
// EKKI SUPABASE_SERVICE_ROLE_KEY: hann er ólíkur á vefjunum — tóka Slökkvitækis var hafnað í loftinu 16.11.2026 og
// lokunin afturkölluð. Mynta: posturToki() · staðfesta: erPosturToki(event) · GET ?postur_prufa=1 segir hvort tóki í
// haus er gildur á þessum vef (heilsupróf milli vefja, sendir ekkert). Nýir kallendur nota HUB.posturToki().
const POSTUR_HAUS = 'x-postur-toki';
const POSTUR_GILDIR_MIN = 10;
const posturSig = (secret, m) => crypto.createHmac('sha256', String(secret)).update('postur-senda|' + m).digest('hex');
async function posturToki(stillingGefin) {
  const st = stillingGefin || await getStilling().catch(() => null);
  if (!st || !st.session_secret) return '';
  const m = Math.floor(Date.now() / 60000);
  return m + '.' + posturSig(st.session_secret, m);
}
async function erPosturToki(event) {
  const h = (event && event.headers) || {};
  const [mStr, sig] = String(h[POSTUR_HAUS] || '').split('.');
  const m = Number(mStr), nu = Math.floor(Date.now() / 60000);
  if (!Number.isInteger(m) || m < nu - POSTUR_GILDIR_MIN || m > nu + 1 || !/^[0-9a-f]{64}$/.test(sig || '')) return false;
  const st = await getStilling().catch(() => null);
  if (!st || !st.session_secret) return false;
  return crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(posturSig(st.session_secret, m), 'hex'));
}
const URL_HUB = 'https://brunaholf.netlify.app/';
const URL_SLOKK = 'https://slokkvitaeki.netlify.app/';
const hostOf = (event) => String((event.headers && (event.headers.host || event.headers.Host)) || '').toLowerCase();
// Sama fall og sama notendaskrá þjónar báðum vefjum; hliðið (rofinn) er sjálfstætt per vef.
const erSlokk = (event) => hostOf(event).indexOf('slokkvitaeki') > -1;
const gateFor = (st, event) => !!(st && st.pw_hash && (erSlokk(event) ? st.krefjast_slokk : st.krefjast));
const MAIL_ACCOUNT = process.env.HUB_MAIL_ACCOUNT || 'eldklar@eldklar.is';
const MAIL_FROM = process.env.HUB_MAIL_FROM || 'Brunahólf <eldklar@eldklar.is>';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64 = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Buffer.from(s, 'base64'); };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const sameHex = (a, b) => { try { const x = Buffer.from(a, 'hex'), y = Buffer.from(b, 'hex'); return x.length === y.length && crypto.timingSafeEqual(x, y); } catch (_) { return false; } };

// ── dulritun lykilorðs (aðeins svo hægt sé að senda það) ─────────────────────────────────────────────────────────
function encKey() { return crypto.createHash('sha256').update('hub-adgangar-pw|' + (P.SUPABASE_KEY || '')).digest(); }
function encPw(pw) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', encKey(), iv);
  const ct = Buffer.concat([c.update(String(pw), 'utf8'), c.final()]);
  return 'gcm$' + iv.toString('hex') + '$' + c.getAuthTag().toString('hex') + '$' + ct.toString('hex');
}
function decPw(stored) {
  try {
    const [t, iv, tag, ct] = String(stored || '').split('$');
    if (t !== 'gcm') return null;
    const d = crypto.createDecipheriv('aes-256-gcm', encKey(), Buffer.from(iv, 'hex'));
    d.setAuthTag(Buffer.from(tag, 'hex'));
    return Buffer.concat([d.update(Buffer.from(ct, 'hex')), d.final()]).toString('utf8');
  } catch (_) { return null; }
}

// ── gagnagrunnur ─────────────────────────────────────────────────────────────────────────────────────────────────
const enq = encodeURIComponent;
async function jsonOf(r) { try { return await r.json(); } catch (_) { return null; } }
async function getStilling() { const r = await P.sbGet('hub_adgangar_stilling?id=eq.1&select=*&limit=1'); const j = r.ok ? await jsonOf(r) : null; return (j && j[0]) || null; }
async function getUserBy(col, val) { const r = await P.sbGet('hub_adgangar?' + col + '=eq.' + enq(val) + '&select=*&limit=1'); const j = r.ok ? await jsonOf(r) : null; return (j && j[0]) || null; }
async function listUsers() { const r = await P.sbGet('hub_adgangar?select=*&order=id.asc'); return r.ok ? ((await jsonOf(r)) || []) : []; }
async function patchUser(id, body) { const r = await P.sbPatch('hub_adgangar?id=eq.' + Number(id), Object.assign({ updated_at: new Date().toISOString() }, body)); return r.ok ? ((await jsonOf(r)) || [])[0] || null : null; }
async function patchStilling(body) { const r = await P.sbPatch('hub_adgangar_stilling?id=eq.1', Object.assign({ updated_at: new Date().toISOString() }, body)); return r.ok; }
async function delUser(id) {
  const r = await fetch(P.SUPABASE_URL + '/rest/v1/hub_adgangar?id=eq.' + Number(id), { method: 'DELETE', headers: { apikey: P.SUPABASE_KEY, Authorization: 'Bearer ' + P.SUPABASE_KEY } });
  return r.ok;
}

// Flipar Brunahólfs í röð hliðarstikunnar, flokkaðir undir flokkalínurnar (hub_state: tabs = skrá, ui.vidmot.hlidarstika = röð).
async function hubKatalog() {
  try {
    const r = await P.sbGet('app_kv?key=eq.hub_state&select=tabs:value->tabs,rod:value->ui->vidmot->hlidarstika->v->rod&limit=1');
    const row = r.ok ? ((await jsonOf(r)) || [])[0] : null;
    const tabs = (row && Array.isArray(row.tabs)) ? row.tabs : [];
    const rod = (row && Array.isArray(row.rod)) ? row.rod : tabs.map((t) => (t && t.sep ? { id: t.id, sep: t.label || '' } : { id: t && t.id }));
    const skra = new Map(tabs.filter((t) => t && t.id && !t.sep).map((t) => [String(t.id), t]));
    const nafn = (t) => (t.id === 'eydublod' && t.label === 'Eyðublöð') ? 'Staðf. Brunalokana' : String(t.label || t.id);
    const ut = [], sed = new Set(); let hopur = '';
    for (const e of rod) {
      if (!e || !e.id) continue;
      if (e.sep !== undefined) { hopur = String(e.sep || ''); continue; }
      const t = skra.get(String(e.id)); if (!t || sed.has(t.id)) continue;
      sed.add(t.id); ut.push({ k: 'hub:' + t.id, n: nafn(t), h: hopur || 'Fleira', ytri: !!t.url });
    }
    for (const t of skra.values()) if (!sed.has(t.id)) ut.push({ k: 'hub:' + t.id, n: nafn(t), h: 'Utan röðunar', ytri: !!t.url });
    return ut;
  } catch (_) { return []; }
}

// ── session ──────────────────────────────────────────────────────────────────────────────────────────────────────
function signSession(stilling, user) {
  const now = Math.floor(Date.now() / 1000);
  const payload = b64(JSON.stringify({ uid: user.id, nn: user.notandanafn, v: stilling.pw_changed_at || '', iat: now, exp: now + ttlFor(stilling) }));
  const sig = b64(crypto.createHmac('sha256', stilling.session_secret).update(payload).digest());
  return payload + '.' + sig;
}
function cookieFor(token, stilling) { return COOKIE + '=' + enq(token) + '; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=' + ttlFor(stilling); }
const clearCookie = () => COOKIE + '=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0';
async function sessionUser(event, stillingGefin) {
  const token = P.parseCookies(event)[COOKIE];
  if (!token || token.indexOf('.') < 0) return null;
  const stilling = stillingGefin || await getStilling(); // stillingin er sótt einu sinni á beiðni (sparar Supabase-köll)
  if (!stilling || !stilling.pw_hash || !stilling.session_secret) return null;
  const [payload, sig] = token.split('.');
  const expect = crypto.createHmac('sha256', stilling.session_secret).update(payload).digest();
  let given; try { given = unb64(sig); } catch (_) { return null; }
  if (given.length !== expect.length || !crypto.timingSafeEqual(given, expect)) return null;
  let p; try { p = JSON.parse(unb64(payload).toString('utf8')); } catch (_) { return null; }
  if (!p || typeof p.exp !== 'number' || p.exp < Math.floor(Date.now() / 1000)) return null;
  if (String(p.v || '') !== String(stilling.pw_changed_at || '')) return null; // lykilorði skipt → session ógilt
  const user = await getUserBy('id', p.uid);
  if (!user || !user.virkur) return null;
  return { user, stilling };
}
const publicUser = (u) => u && { id: u.id, nafn: u.nafn, nn: u.notandanafn, rola: u.rola, felog: u.felog || [], sidur: u.rola === 'Admin' ? SIDUR : (u.sidur || []) };

// ── hjálp ────────────────────────────────────────────────────────────────────────────────────────────────────────
const normNn = (s) => String(s || '').trim().toUpperCase().replace(/[^A-ZÁÐÉÍÓÚÝÞÆÖ0-9]/g, '').slice(0, 6);
const okMail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '')) && String(s).length <= 120;
function normKt(s) { const d = String(s || '').replace(/\D/g, ''); return d.length === 10 ? d.slice(0, 6) + '-' + d.slice(6) : String(s || '').trim().slice(0, 20); }
function normSimi(s) { const d = String(s || '').replace(/\D/g, ''); return d.length === 7 ? d.slice(0, 3) + ' ' + d.slice(3) : String(s || '').trim().slice(0, 20); }
const strong = (pw) => typeof pw === 'string' && pw.length >= 8 && pw.length <= 72;
async function logA(by, action, target, extra) { try { await P.log({ agent: 'hub-adgangar', action, target, by_who: by, input: extra || null }); } catch (_) { /* aldrei hindra */ } }

async function sendCredentials(event, user, stilling) {
  const pw = decPw(stilling.pw_enc);
  if (!pw) return { ok: false, error: 'Lykilorðið er ekki vistað til útsendingar — settu það aftur undir „Breyta lykilorði".' };
  if (!okMail(user.postfang)) return { ok: false, error: 'Póstfang vantar eða er ógilt.' };
  if (!user.notandanafn) return { ok: false, error: 'Notandanafn vantar.' };
  const felog = user.felog || [];
  const linkar = [];
  if (!felog.length || felog.indexOf('Brunahólf') > -1) linkar.push(['Brunahólf (stjórnstöð)', URL_HUB]);
  if (!felog.length || felog.indexOf('Slökkvitæki') > -1) linkar.push(['Slökkvitæki-appið', URL_SLOKK]);
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1a1714;line-height:1.55">'
    + '<p>Hæ ' + esc((user.nafn || '').split(' ')[0]) + ',</p>'
    + '<p>Hér eru aðgangsupplýsingarnar þínar að Brunahólfi:</p>'
    + '<table style="border-collapse:collapse;margin:12px 0"><tr><td style="padding:6px 14px 6px 0;color:#6b655a">Notandanafn</td><td style="padding:6px 0;font-family:Consolas,monospace;font-size:17px"><b>' + esc(user.notandanafn) + '</b></td></tr>'
    + '<tr><td style="padding:6px 14px 6px 0;color:#6b655a">Lykilorð</td><td style="padding:6px 0;font-family:Consolas,monospace;font-size:17px"><b>' + esc(pw) + '</b></td></tr></table>'
    + '<p>Skráðu þig inn á:</p><ul>' + linkar.map((l) => '<li>' + esc(l[0]) + ': <a href="' + esc(l[1]) + '">' + esc(l[1].replace('https://', '').replace(/\/$/, '')) + '</a></li>').join('') + '</ul>'
    + '<p style="color:#6b655a;font-size:13px">Ekki áframsenda þennan póst. Lykilorðið er sameiginlegt fyrir starfsfólk.</p></div>';
  try {
    const r = await fetch(MAIL_ORIGIN + '/api/gmail-send', {
      method: 'POST', headers: { 'Content-Type': 'application/json', [POSTUR_HAUS]: await posturToki(stilling) },
      body: JSON.stringify({ account: MAIL_ACCOUNT, from: MAIL_FROM, to: [user.postfang], subject: 'Aðgangur að Brunahólfi', html }),
    });
    if (!r.ok) { const t = await r.text().catch(() => ''); return { ok: false, error: 'Póstsending mistókst (' + r.status + ').', detail: t.slice(0, 200) }; }
  } catch (e) { return { ok: false, error: 'Póstsending mistókst: ' + String((e && e.message) || e) }; }
  await patchUser(user.id, { sent_at: new Date().toISOString() });
  return { ok: true };
}

// ── handler ──────────────────────────────────────────────────────────────────────────────────────────────────────
exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: P.secHeaders(), body: '' };
  if (!P.dbReady()) return P.json(500, { error: 'Supabase env vantar' });
  const qs = event.queryStringParameters || {};

  // GET — staða (opið) eða listi (Admin)
  if (event.httpMethod === 'GET') {
    if (qs.postur_prufa === '1') return P.json(200, { postur_toki: await erPosturToki(event) });
    const st0 = await getStilling();
    if (qs.google === 'start' || (typeof qs.state === 'string' && qs.state.startsWith('hmg.'))) {
      return HeimdallGoogle.handle(event, qs, st0, {
        parseCookies: P.parseCookies,
        findUsers: async (email) => {
          const r = await P.sbGet('hub_adgangar?postfang=eq.' + enq(email) + '&select=*&limit=2');
          return r.ok ? await jsonOf(r) : null;
        },
        markLogin: (id) => patchUser(id, {last_login_at: new Date().toISOString()}),
        sessionCookie: (st, user) => cookieFor(signSession(st, user), st)
      });
    }
    const s = await sessionUser(event, st0);
    if (qs.listi === '1') {
      if (!s) return P.json(401, { error: 'Innskráning vantar', need_login: true });
      if (s.user.rola !== 'Admin') return P.json(403, { error: 'Aðeins admin' });
      const users = (await listUsers()).map((u) => ({
        id: u.id, nafn: u.nafn, nn: u.notandanafn || '', nr: u.starfsmannanumer || '', kt: u.kennitala || '', pf: u.postfang || '', sm: u.simi || '',
        felog: u.felog || [], rola: u.rola, sidur: u.sidur || [], virkur: !!u.virkur, sent_at: u.sent_at, last_login_at: u.last_login_at,
        laest: !!(u.laest_til && new Date(u.laest_til) > new Date()),
      }));
      return P.json(200, { users, rolur: ROLUR, felog: FELOG, sidurAll: SIDUR, katalogHub: await hubKatalog(), arfur: HUB_ARFUR, pw_changed_at: s.stilling.pw_changed_at, krefjast: !!s.stilling.krefjast, krefjast_slokk: !!s.stilling.krefjast_slokk, alltaf: !!s.stilling.session_alltaf, me: publicUser(s.user) });
    }
    const st = st0;
    // gate = rofinn „krefjast innskráningar" er kveikt OG uppsetningu er lokið; stjórnstöðin (index.html) sendir þá óinnskráða á adgangar.html
    return P.json(200, { setupNeeded: !!(st && !st.pw_hash && st.setup_hash), configured: !!(st && st.pw_hash), gate: gateFor(st, event), authed: !!s, user: publicUser(s && s.user), heimdallGoogleLogin: !!(st && st.pw_hash && st.session_secret && HeimdallGoogle.hostOK(event) && HeimdallGoogle.config()) });
  }
  if (event.httpMethod !== 'POST') return P.json(405, { error: 'GET eða POST' });

  let body; try { body = JSON.parse(event.body || '{}'); } catch (_) { return P.json(400, { error: 'Ógilt JSON' }); }
  const action = String(body.action || '');

  if (action === 'logout') return P.json(200, { ok: true }, { 'Set-Cookie': clearCookie() });

  // ── opið: innskráning ──
  if (action === 'login') {
    const st = await getStilling();
    if (!st || !st.pw_hash) return P.json(503, { error: 'Innskráning er ekki sett upp enn — admin þarf að ljúka uppsetningu.', setupNeeded: true });
    const nn = normNn(body.nn), pw = String(body.password || '');
    const user = nn ? await getUserBy('notandanafn', nn) : null;
    const lasid = user && user.laest_til && new Date(user.laest_til) > new Date();
    if (lasid) { await sleep(500); return P.json(429, { error: 'Of margar rangar tilraunir. Reyndu aftur eftir nokkrar mínútur.' }); }
    const rett = P.verifyPassword(pw, st.pw_hash); // alltaf keyrt, líka án notanda — jafnar svartíma
    if (!user || !user.virkur || !rett) {
      if (user && user.virkur) {
        const n = (user.mistok || 0) + 1;
        await patchUser(user.id, n >= MAX_MISTOK ? { mistok: 0, laest_til: new Date(Date.now() + LAS_MIN * 60000).toISOString() } : { mistok: n });
      }
      await sleep(400 + Math.floor(Math.random() * 300));
      return P.json(401, { error: 'Rangt notandanafn eða lykilorð.' });
    }
    await patchUser(user.id, { mistok: 0, laest_til: null, last_login_at: new Date().toISOString() });
    return P.json(200, { ok: true, user: publicUser(user) }, { 'Set-Cookie': cookieFor(signSession(st, user), st) });
  }

  // ── opið: fyrsta uppsetning (einnota kóði) ──
  if (action === 'setup') {
    const st = await getStilling();
    if (!st || st.pw_hash || !st.setup_hash) return P.json(409, { error: 'Uppsetningu er þegar lokið.' });
    const ok = sameHex(sha(String(body.code || '').trim().toUpperCase()), st.setup_hash);
    if (!ok) { await sleep(700); return P.json(401, { error: 'Rangur uppsetningarkóði.' }); }
    if (!strong(body.password)) return P.json(400, { error: 'Lykilorðið þarf að vera 8–72 stafir.' });
    const now = new Date().toISOString();
    if (!(await patchStilling({ pw_hash: P.hashPassword(body.password), pw_enc: encPw(body.password), pw_changed_at: now, setup_hash: null }))) return P.json(500, { error: 'Tókst ekki að vista lykilorðið.' });
    const st2 = await getStilling();
    const admin = (await getUserBy('notandanafn', 'AS')) || (await listUsers()).find((u) => u.rola === 'Admin' && u.virkur);
    if (!admin) return P.json(500, { error: 'Enginn admin á skrá.' });
    await logA('setup', 'setup', admin.notandanafn);
    return P.json(200, { ok: true, user: publicUser(admin) }, { 'Set-Cookie': cookieFor(signSession(st2, admin), st2) });
  }

  // ── opið: gleymt lykilorð — svarar ALLTAF eins, hvort sem póstfangið er skráð eða ekki ──
  if (action === 'gleymt') {
    await sleep(500 + Math.floor(Math.random() * 400));
    const pf = String(body.postfang || '').trim().toLowerCase();
    const svar = P.json(200, { ok: true, skilabod: 'Ef póstfangið er skráð sendum við notandanafn og lykilorð þangað.' });
    if (!okMail(pf)) return svar;
    const st = await getStilling();
    if (!st || !st.pw_enc) return svar;
    // eq (ekki ilike): ilike túlkar % og _ sem jókera og leyfði að „l%" fyndi lena@… — póstföng eru geymd í lágstöfum
    const r = await P.sbGet('hub_adgangar?postfang=eq.' + enq(pf) + '&virkur=eq.true&select=*&limit=1');
    const user = r.ok ? ((await jsonOf(r)) || [])[0] : null;
    if (!user || !user.notandanafn) return svar;
    if (user.sent_at && Date.now() - new Date(user.sent_at).getTime() < SENDA_BIL_MIN * 60000) return svar; // ekki oftar en á 5 mín fresti
    await sendCredentials(event, user, st);
    await logA(user.notandanafn, 'gleymt', user.notandanafn);
    return svar;
  }

  // ── héðan: aðeins Admin ──
  const s = await sessionUser(event);
  if (!s) return P.json(401, { error: 'Innskráning vantar', need_login: true });
  if (s.user.rola !== 'Admin') return P.json(403, { error: 'Aðeins admin' });
  const me = s.user.notandanafn || ('#' + s.user.id);

  if (action === 'vista') {
    const nafn = String(body.nafn || '').trim().slice(0, 80);
    if (!nafn) return P.json(400, { error: 'Nafn vantar.' });
    const nn = normNn(body.nn);
    const rola = ROLUR.includes(body.rola) ? body.rola : 'Starfsmaður';
    const pf = String(body.pf || '').trim().toLowerCase();
    if (pf && !okMail(pf)) return P.json(400, { error: 'Póstfangið er ógilt.' });
    const row = {
      nafn, notandanafn: nn || null, starfsmannanumer: String(body.nr || '').trim().slice(0, 12) || null, kennitala: normKt(body.kt) || null,
      postfang: pf || null, simi: normSimi(body.sm) || null,
      felog: (Array.isArray(body.felog) ? body.felog : []).filter((f) => FELOG.includes(f)),
      rola, sidur: rola === 'Admin' ? SIDUR.slice() : (Array.isArray(body.sidur) ? body.sidur : []).filter(okSida).slice(0, MAX_SIDUR),
      virkur: body.virkur !== false,
    };
    const all = await listUsers();
    if (nn && all.some((u) => u.notandanafn === nn && u.id !== Number(body.id))) return P.json(409, { error: 'Notandanafnið ' + nn + ' er þegar í notkun.' });
    const gamall = body.id ? all.find((u) => u.id === Number(body.id)) : null;
    if (body.id && !gamall) return P.json(404, { error: 'Notandi fannst ekki.' });
    // aldrei án admins: síðasti virki admin má hvorki missa hlutverkið né vera gerður óvirkur
    const adminar = all.filter((u) => u.rola === 'Admin' && u.virkur && u.notandanafn);
    if (gamall && gamall.rola === 'Admin' && gamall.virkur && adminar.length === 1 && (row.rola !== 'Admin' || !row.virkur || !row.notandanafn))
      return P.json(409, { error: 'Þetta er síðasti virki admin — gerðu annan admin fyrst.' });
    if (gamall) { const u = await patchUser(gamall.id, row); if (!u) return P.json(500, { error: 'Vistun mistókst.' }); await logA(me, 'uppfaera', row.notandanafn || nafn); return P.json(200, { ok: true, id: u.id }); }
    const r = await P.sbPost('hub_adgangar', row);
    if (!r.ok) return P.json(r.status === 409 ? 409 : 500, { error: r.status === 409 ? 'Notandanafnið er þegar í notkun.' : 'Vistun mistókst.' });
    const nyr = ((await jsonOf(r)) || [])[0];
    await logA(me, 'stofna', row.notandanafn || nafn);
    return P.json(200, { ok: true, id: nyr && nyr.id });
  }

  // Aðeins síðuvalið — snertir enga aðra reiti (Aðgangsstýringin í Slökkvitæki-appinu, 03.11.2026).
  if (action === 'sidur') {
    const u = await getUserBy('id', Number(body.id));
    if (!u) return P.json(404, { error: 'Notandi fannst ekki.' });
    if (u.rola === 'Admin') return P.json(409, { error: 'Admin sér allar síður — ekkert að velja.' });
    const sidur = [...new Set((Array.isArray(body.sidur) ? body.sidur : []).filter(okSida))].slice(0, MAX_SIDUR);
    const nyr = await patchUser(u.id, { sidur });
    if (!nyr) return P.json(500, { error: 'Vistun mistókst.' });
    await logA(me, 'sidur', u.notandanafn || u.nafn, { fjoldi: sidur.length });
    return P.json(200, { ok: true, sidur: nyr.sidur || sidur });
  }

  if (action === 'eyda') {
    const id = Number(body.id);
    if (id === s.user.id) return P.json(409, { error: 'Þú getur ekki eytt eigin aðgangi.' });
    const all = await listUsers(), u = all.find((x) => x.id === id);
    if (!u) return P.json(404, { error: 'Notandi fannst ekki.' });
    if (u.rola === 'Admin' && u.virkur && all.filter((x) => x.rola === 'Admin' && x.virkur).length === 1) return P.json(409, { error: 'Þetta er síðasti virki admin.' });
    if (!(await delUser(id))) return P.json(500, { error: 'Eyðing mistókst.' });
    await logA(me, 'eyda', u.notandanafn || u.nafn);
    return P.json(200, { ok: true });
  }

  if (action === 'krefjast') { // rofinn: krefjast innskráningar þegar stjórnstöðin er opnuð (slökkt sjálfgefið)
    const on = body.on === true, slokk = body.felag === 'slokk'; // sjálfstæður rofi fyrir Slökkvitæki-appið
    if (on && !s.stilling.pw_hash) return P.json(409, { error: 'Lykilorð er ekki sett — ljúktu uppsetningu fyrst.' });
    if (!(await patchStilling(slokk ? { krefjast_slokk: on } : { krefjast: on }))) return P.json(500, { error: 'Vistun mistókst.' });
    await logA(me, (slokk ? 'slokk_' : '') + (on ? 'krefjast_kveikt' : 'krefjast_slokkt'), null);
    return P.json(200, { ok: true, krefjast: on, felag: slokk ? 'slokk' : 'hub' });
  }

  if (action === 'session') { // hversu lengi innskráning varir: alltaf=true → eitt ár, annars 10 klst. Gildir um NÝJAR innskráningar.
    const alltaf = body.alltaf === true;
    if (!(await patchStilling({ session_alltaf: alltaf }))) return P.json(500, { error: 'Vistun mistókst.' });
    await logA(me, alltaf ? 'session_alltaf' : 'session_10klst', null);
    return P.json(200, { ok: true, alltaf });
  }

  if (action === 'opna') { // afléttir lás eftir rangar tilraunir
    const u = await patchUser(Number(body.id), { mistok: 0, laest_til: null });
    return u ? P.json(200, { ok: true }) : P.json(404, { error: 'Notandi fannst ekki.' });
  }

  if (action === 'breyta_lykilord') {
    if (!strong(body.nytt)) return P.json(400, { error: 'Lykilorðið þarf að vera 8–72 stafir.' });
    const now = new Date().toISOString();
    // nýr session-lykill: öll önnur session ógildast um leið
    const nySecret = crypto.randomBytes(32).toString('hex');
    if (!(await patchStilling({ pw_hash: P.hashPassword(body.nytt), pw_enc: encPw(body.nytt), pw_changed_at: now, session_secret: nySecret }))) return P.json(500, { error: 'Vistun mistókst.' });
    const st2 = await getStilling();
    await logA(me, 'breyta_lykilord', null);
    return P.json(200, { ok: true, pw_changed_at: now }, { 'Set-Cookie': cookieFor(signSession(st2, s.user), st2) });
  }

  if (action === 'senda') {
    const u = await getUserBy('id', Number(body.id));
    if (!u) return P.json(404, { error: 'Notandi fannst ekki.' });
    const r = await sendCredentials(event, u, s.stilling);
    if (!r.ok) return P.json(502, { error: r.error });
    await logA(me, 'senda', u.notandanafn || u.nafn);
    return P.json(200, { ok: true });
  }

  return P.json(400, { error: 'Óþekkt aðgerð' });
};

exports._test = { normNn, normKt, normSimi, encPw, decPw, SIDUR, okSida, HUB_ARFUR, hubKatalog };

exports.posturToki = posturToki;
exports.erPosturToki = erPosturToki;
exports.POSTUR_HAUS = POSTUR_HAUS;
