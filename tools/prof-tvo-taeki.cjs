#!/usr/bin/env node
/* prof-tvo-taeki.cjs — raunpróf í vafra: vistast það sem maður gerir og fylgir það milli tveggja tækja?
 * (16.12.2026, Verkefnalisti 840ed3ce og 8d0cbdfa.)
 *
 *   node tools/prof-tvo-taeki.cjs            prófar þetta eintak
 *   node tools/prof-tvo-taeki.cjs <slóð>     prófar annað eintak af repóinu (t.d. eldra, á þá að falla)
 *
 * Aðskilin vafrasamhengi (tölva, sími og annar notandi) á staðbundnum þjóni. /api/app-state keyrir ALVÖRU fallið og
 * alvöru kökuathugun gegn hermdum gagnagrunni í minni (prófnotendur, prófkaka); allt út fyrir localhost er stöðvað.
 *
 * 17.12.2026 (verk 840ed3ce) bættist við: svarhjálp (uppkast), sjálfgefin undirskrift (per notandi — annar notandi sér hana aldrei),
 * PDF-sniðmát seljenda og logo reiknings. Bættu nýjum stað við neðst þegar hann fær samstillingu.
 */
'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { ({ chromium } = require(path.join(process.env.USERPROFILE || '', 'luna-bridge', 'node_modules', 'playwright'))); }

const ROT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

// ── hermdur grunnur: hub_state_merge eins og í gagnagrunninum (ui/top per lykil, deep per undirlykil, vidmot eftir ts) ─
const KV = {};
const LEYND = 'prufuleyndarmal-tvo-taeki-012345', PW = '2026-11-01T00:00:00+00:00';
const kaka = (uid) => {
  const g = Buffer.from(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + 3600, v: PW })).toString('base64url');
  return g + '.' + crypto.createHmac('sha256', LEYND).update(g).digest('base64url');
};
globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  const svar = (j, status = 200) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j) });
  if (url.includes('hub_adgangar_stilling')) return svar([{ session_secret: LEYND, pw_changed_at: PW }]);
  const nm = /hub_adgangar\?id=eq\.(\d+)/.exec(url);
  if (nm) return svar([{ id: +nm[1], nafn: 'Prófun ' + nm[1], notandanafn: 'p' + nm[1], rola: 'Starfsmaður', virkur: true }]);
  if (url.endsWith('/rest/v1/rpc/hub_state_merge')) {
    const b = JSON.parse(init.body), cur = KV[b.p_key] || {}, ui = Object.assign({}, cur.ui);
    for (const [k, v] of Object.entries(b.p_ui || {})) { if (v === null) delete ui[k]; else ui[k] = v; }
    for (const [k, v] of Object.entries(b.p_deep || {})) {
      const sub = Object.assign({}, ui[k]);
      for (const [sk, nytt] of Object.entries(v)) {
        if (nytt === null) delete sub[sk];
        else if (!(k === 'vidmot' && sub[sk] && +nytt.ts < +sub[sk].ts)) sub[sk] = nytt;
      }
      ui[k] = sub;
    }
    ui.updated_at = new Date().toISOString();
    KV[b.p_key] = Object.assign({}, cur, b.p_top, { ui });
    return svar(KV[b.p_key]);
  }
  let l = /app_kv\?key=like\.([^&*]+)\*/.exec(url);   // Keepit: listi spjalda
  if (l) { const f = decodeURIComponent(l[1]); return svar(Object.keys(KV).filter((k) => k.startsWith(f)).map((k) => ({ key: k, ts: KV[k].ts, eytt: KV[k].eytt }))); }
  l = /app_kv\?key=in\.\(([^)]*)\)/.exec(url);
  if (l) { const ks = l[1].split(',').map((x) => decodeURIComponent(x).replace(/^"|"$/g, '')); return svar(ks.filter((k) => KV[k]).map((k) => ({ key: k, value: KV[k] }))); }
  const m = /app_kv\?key=eq\.([^&]+)/.exec(url);
  if (m) { const k = decodeURIComponent(m[1]); return svar(KV[k] ? [{ value: KV[k], updated_at: KV[k].ui && KV[k].ui.updated_at }] : []); }
  if (url.includes('app_kv?on_conflict=key')) { const b = JSON.parse(init.body); KV[b.key] = b.value; return svar([b]); }
  return svar([]);
};
const appState = require(path.join(ROT, 'netlify', 'functions', 'app-state.js'));

const TEGUND = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const thjonn = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', async () => {
    const j = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (u.pathname === '/api/app-state') {
      const r = await appState._innra({ httpMethod: req.method, headers: req.headers, queryStringParameters: Object.fromEntries(u.searchParams), body });
      res.writeHead(r.statusCode, r.headers); return res.end(r.body);
    }
    if (u.pathname === '/api/hub-adgangar') return j(200, { ok: true, gate: false, authed: true, user: { id: 10, nafn: 'Prófun', rola: 'Admin' } });
    if (u.pathname === '/api/eydublod') return j(200, { ok: true, docs: [{ id: 'd1', skjal_id: 's1', utgafa: 1, form_id: 'yfirlysing-brunalokana', titill: 'Staðfesting', stadur: 'Vistað skjal 9', dagsetning: '2026-12-01', gogn: { stadur: 'Vistað skjal 9' }, created_at: '2026-12-01T10:00:00Z' }] });
    if (/^\/(api|\.netlify)\//.test(u.pathname)) return j(404, { error: 'ekki í prófinu' });
    let p = path.join(ROT, decodeURIComponent(u.pathname));
    if (!p.startsWith(ROT)) return j(403, {});
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) return j(404, {});
    res.writeHead(200, { 'content-type': TEGUND[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(p).pipe(res);
  });
});

let fallid = 0;
const athuga = (heiti, ok, meira) => { if (!ok) fallid++; console.log((ok ? '  ✓ ' : '  ✗ ') + heiti + (ok || meira === undefined ? '' : '   ← ' + meira)); };

(async () => {
  await new Promise((r) => thjonn.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + thjonn.address().port;
  const browser = await chromium.launch({ headless: true }).catch(() => chromium.launch({ headless: true, channel: 'chrome' }));
  const taeki = async (viewport, uid = 1) => {
    const ctx = await browser.newContext({ viewport });
    await ctx.addCookies([{ name: 'hub_user', value: kaka(uid), url: BASE }]);
    await ctx.route('**/*', (route) => (route.request().url().startsWith(BASE) ? route.continue() : route.abort()));
    const page = await ctx.newPage();
    page.on('dialog', (d) => d.accept().catch(() => {}));
    page.villur = [];
    page.on('pageerror', (e) => page.villur.push(e.message));
    return page;
  };
  const tolva = await taeki({ width: 1280, height: 900 });
  const simi = await taeki({ width: 390, height: 844 });
  // Sama slóð með sama #-hluta er ekki ný hleðsla (Playwright: sama skjal) — þá yrði engin ræsisókn. Fyrst autt, svo slóðin.
  const opna = async (page, slod, veljari) => { if (page.url() === BASE + slod) await page.goto('about:blank'); await page.goto(BASE + slod, { waitUntil: 'load' }); await page.locator(veljari).first().waitFor({ timeout: 20000 }); await page.waitForTimeout(700); };
  const gildi = (page, veljari) => page.locator(veljari).first().inputValue();
  const skrifa = async (page, veljari, texti) => { await page.locator(veljari).first().fill(texti); await page.waitForTimeout(1900); };

  const SIDUR = [
    ['Eyðublað (staðfesting brunalokana)', '/eydublod.html?form=yfirlysing-brunalokana', '#f_stadur'],
    ['Brunakerfisskoðun', '/brunakerfi-skodun.html', '#f_stadur'],
    ['Tilboðssmiðurinn', '/public/tilbod/index.html', '#f-husfelag'],
  ];
  for (const [heiti, slod, veljari] of SIDUR) {
    console.log(heiti);
    await opna(simi, slod, veljari);
    await skrifa(simi, veljari, 'Prófunargata 1');
    await opna(tolva, slod, veljari);
    athuga('byrjað í símanum sést í tölvunni', (await gildi(tolva, veljari)) === 'Prófunargata 1', await gildi(tolva, veljari));
    await skrifa(tolva, veljari, 'Prófunargata 2');
    await opna(simi, slod, veljari);
    athuga('breyting í tölvunni sést í símanum', (await gildi(simi, veljari)) === 'Prófunargata 2', await gildi(simi, veljari));
    await opna(tolva, slod, veljari);
    athuga('helst eftir endurhleðslu', (await gildi(tolva, veljari)) === 'Prófunargata 2', await gildi(tolva, veljari));
  }

  console.log('Vistað skjal opnað meðan drag er óklárað');
  await opna(tolva, SIDUR[0][1], '#f_stadur');
  await skrifa(tolva, '#f_stadur', 'Óklárað verk 7');
  await opna(tolva, '/eydublod.html', '#safnBox');                 // vistuð skjöl eru opnuð af forsíðunni
  await tolva.getByRole('button', { name: /Breyta/ }).first().click();
  await tolva.waitForTimeout(2500);
  athuga('vistaða skjalið opnaðist', (await gildi(tolva, '#f_stadur')) === 'Vistað skjal 9', await gildi(tolva, '#f_stadur'));
  const stika = tolva.locator('#bhDragStika');
  athuga('ókláraða dragið sést í stikunni', (await stika.count()) === 1 && /Óklárað verk 7/.test(await stika.innerText()), (await stika.count()) ? await stika.innerText() : 'engin stika');
  const eyttAThjoni = !JSON.stringify(KV['bh_drog:1']).includes('Óklárað verk 7');
  athuga('ókláraða dragið er enn á þjóninum', !eyttAThjoni);
  await stika.getByRole('button', { name: 'Opna' }).first().click();
  await tolva.waitForTimeout(1900);
  athuga('„Opna" skilar ókláraða draginu í formið', (await gildi(tolva, '#f_stadur')) === 'Óklárað verk 7', await gildi(tolva, '#f_stadur'));

  console.log('Annar notandi');
  const annar = await taeki({ width: 1280, height: 900 }, 2);
  await opna(annar, SIDUR[0][1], '#f_stadur');
  athuga('sér ekki drög hins', (await gildi(annar, '#f_stadur')) === '', await gildi(annar, '#f_stadur'));
  await annar.getByRole('button', { name: /Hreinsa allt|Byrja upp á nýtt|Hreinsa form/ }).first().click().catch(async () => { await annar.evaluate(() => window.resetForm()); });
  await annar.waitForTimeout(1900);
  await opna(simi, SIDUR[0][1], '#f_stadur');
  athuga('„Hreinsa" hjá öðrum eyðir ekki mínu dragi', (await gildi(simi, '#f_stadur')) === 'Óklárað verk 7', await gildi(simi, '#f_stadur'));

  console.log('Hreinsun á eyðublaði');
  await opna(tolva, SIDUR[0][1], '#f_stadur');
  await tolva.getByRole('button', { name: /Hreinsa allt|Byrja upp á nýtt|Hreinsa form/ }).first().click().catch(async () => { await tolva.evaluate(() => window.resetForm()); });
  await tolva.waitForTimeout(1900);
  await opna(simi, SIDUR[0][1], '#f_stadur');
  athuga('hreinsað í tölvunni lifnar ekki við í símanum', (await gildi(simi, '#f_stadur')) === '', await gildi(simi, '#f_stadur'));

  console.log('Keepit (spjöld)');
  const spjold = (page) => page.locator('#mainArea').innerText();
  const opnaKeepit = async (page) => { await opna(page, '/keepit.html', '#cmpTitle'); await page.waitForTimeout(1500); };
  await opnaKeepit(simi);
  await simi.locator('#cmpTitle').fill('Spjald úr símanum');
  await simi.locator('#cmpTitle').click();
  await simi.locator('#cmpSave').click();
  await simi.waitForTimeout(3000);
  await opnaKeepit(tolva);
  athuga('spjald úr símanum sést í tölvunni', (await spjold(tolva)).includes('Spjald úr símanum'), (await spjold(tolva)).slice(0, 120));
  await tolva.locator('[data-act="del"]').first().click();
  await tolva.waitForTimeout(3000);
  await opnaKeepit(simi);
  athuga('eytt í tölvunni hverfur í símanum', !(await spjold(simi)).includes('Spjald úr símanum'), (await spjold(simi)).slice(0, 120));
  athuga('engin JS-villa í Keepit', ![...tolva.villur, ...simi.villur].some((v) => /keepit|KeepitSync|eyttSpjold/i.test(v)), [...tolva.villur, ...simi.villur].join(' | ').slice(0, 200));

  console.log('Svarhjálp (uppkastið í email-helper.html)');
  await opna(simi, '/email-helper.html', '#rough');
  await skrifa(simi, '#rough', 'Já, reikningur sendur í dag');
  await opna(tolva, '/email-helper.html', '#rough');
  athuga('uppkast úr símanum sést í tölvunni', (await gildi(tolva, '#rough')) === 'Já, reikningur sendur í dag', await gildi(tolva, '#rough'));
  await skrifa(tolva, '#rough', 'Já, reikningur sendur í dag — og skýrsla');
  await opna(simi, '/email-helper.html', '#rough');
  athuga('breyting í tölvunni sést í símanum', (await gildi(simi, '#rough')) === 'Já, reikningur sendur í dag — og skýrsla', await gildi(simi, '#rough'));
  await opna(annar, '/email-helper.html', '#rough');
  athuga('annar notandi sér ekki uppkastið', (await gildi(annar, '#rough')) === '', await gildi(annar, '#rough'));

  console.log('Sjálfgefin undirskrift (eyðublað) — per notandi');
  const teikna = async (page) => {
    await page.locator('#sigCanvas').scrollIntoViewIfNeeded();
    const bb = await page.locator('#sigCanvas').boundingBox();
    await page.mouse.move(bb.x + 20, bb.y + 20); await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(bb.x + 20 + i * 12, bb.y + 20 + (i % 2) * 25);
    await page.mouse.up();
    await page.waitForTimeout(500);
  };
  const SIGSLOD = '/eydublod.html?form=yfirlysing-brunalokana';
  await opna(simi, SIGSLOD, '#sigCanvas');
  await teikna(simi);
  await simi.getByRole('button', { name: 'Vista sjálfgefna' }).click();
  await simi.waitForTimeout(1500);
  const vistad = await simi.evaluate(() => localStorage.getItem('bh_undirskrift_sjalfgefin'));
  athuga('undirskriftin er teiknuð og vistuð í símanum', /^data:image\/png/.test(vistad || ''), String(vistad).slice(0, 40));
  await opna(tolva, SIGSLOD, '#sigCanvas');
  await tolva.waitForTimeout(1200);
  const itolvu = await tolva.evaluate(() => ({ ls: localStorage.getItem('bh_undirskrift_sjalfgefin'), sig: typeof values !== 'undefined' ? values.sig : null }));
  athuga('sama undirskrift er komin í tölvuna (án þess að teikna aftur)', itolvu.ls === vistad, String(itolvu.ls).slice(0, 40));
  athuga('og er á nýju eyðublaði þar, ekki fyrirtækisundirskriftin', itolvu.sig === vistad, String(itolvu.sig).slice(0, 50));
  await opna(annar, SIGSLOD, '#sigCanvas');
  await annar.waitForTimeout(1200);
  const hjaAnnar = await annar.evaluate(() => ({ ls: localStorage.getItem('bh_undirskrift_sjalfgefin'), sig: typeof values !== 'undefined' ? values.sig : null }));
  athuga('annar notandi fær hana aldrei', !hjaAnnar.ls && /undirskrift-annthor/.test(hjaAnnar.sig || ''), JSON.stringify({ ls: String(hjaAnnar.ls).slice(0, 30), sig: String(hjaAnnar.sig).slice(0, 50) }));

  console.log('PDF-sniðmát seljenda og logo reiknings (hubbinn)');
  await opna(tolva, '/index.html#dagurinn', '#tabs');
  await tolva.waitForFunction(() => typeof window.saveTemplates === 'function' && window.BhVistun, null, { timeout: 15000 });
  await tolva.evaluate(() => window.saveTemplates({ 'Prófseljandi ehf': { seljandi: 'Prófseljandi ehf', reikningur: 'Reikn. nr' } }));
  await tolva.waitForTimeout(1200);
  await opna(simi, '/index.html#dagurinn', '#tabs');
  await simi.waitForFunction(() => typeof window.hladaSnidmat === 'function', null, { timeout: 15000 });
  await simi.evaluate(() => window.hladaSnidmat(true));
  const sniðmát = await simi.evaluate(() => Object.keys(window.loadTemplates()));
  athuga('sniðmát sem var vistað í tölvunni er komið í símann', sniðmát.includes('Prófseljandi ehf'), JSON.stringify(sniðmát));
  await simi.evaluate(() => { const t = window.loadTemplates(); delete t['Prófseljandi ehf']; window.saveTemplates(t); });
  await simi.waitForTimeout(1200);
  await tolva.evaluate(() => window.hladaSnidmat(true));
  const sniðmátEftir = await tolva.evaluate(() => Object.keys(window.loadTemplates()));
  athuga('eyðing í símanum fylgir í tölvuna', !sniðmátEftir.includes('Prófseljandi ehf'), JSON.stringify(sniðmátEftir));
  await tolva.evaluate(() => window.BhVistun.sameiginlegt.setja('logo_reiknings', 'data:image/png;base64,TESTLOGO'));
  await opna(simi, '/index.html#dagurinn', '#tabs');
  await simi.evaluate(() => window.BhVistun.sameiginlegt.hladaTilLs('logo_reiknings', 'brunaholfReikningurLogo', 1500));
  athuga('logo reiknings úr tölvunni er komið í símann', (await simi.evaluate(() => localStorage.getItem('brunaholfReikningurLogo'))) === 'data:image/png;base64,TESTLOGO');

  console.log('Hubbinn (útlitsvalið Boss / Brunahólf í hausnum)');
  const utlit = (page) => page.evaluate(() => document.body.getAttribute('data-skin') || 'boss');
  await opna(tolva, '/index.html#dagurinn', '#bhSkinToggle');
  await tolva.waitForTimeout(2500);
  const fyrir = await utlit(tolva);
  await tolva.locator('#bhSkinToggle').click();
  await tolva.waitForTimeout(3000);
  const eftir = await utlit(tolva);
  await opna(simi, '/index.html#dagurinn', '#tabs');
  await simi.waitForTimeout(3500);
  const aSima = await utlit(simi);
  athuga('valið í tölvunni gildir líka í símanum', fyrir !== eftir && aSima === eftir, 'fyrir ' + fyrir + ' · tölva ' + eftir + ' · sími ' + aSima);

  const villur = [...tolva.villur, ...simi.villur];
  athuga('engin JS-villa á draga-síðunum', !villur.some((v) => /BhDrog|drog|dragNafn|hreinsaDrog|vikjaDrog|synaDrog|saveBid/i.test(v)), villur.join(' | ').slice(0, 300));
  if (villur.length) console.log('  (aðrar síðuvillur, gögn stöðvuð í prófi: ' + [...new Set(villur)].slice(0, 3).join(' | ').slice(0, 240) + ')');
  await browser.close();
  thjonn.close();
  console.log(fallid ? '\n' + fallid + ' FÉLLU' : '\nALLT STÓÐST');
  process.exit(fallid ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
