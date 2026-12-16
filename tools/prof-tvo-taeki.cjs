#!/usr/bin/env node
/* prof-tvo-taeki.cjs — raunpróf í vafra: vistast það sem maður gerir og fylgir það milli tveggja tækja?
 * (16.12.2026, Verkefnalisti 840ed3ce og 8d0cbdfa.)
 *
 *   node tools/prof-tvo-taeki.cjs            prófar þetta eintak
 *   node tools/prof-tvo-taeki.cjs <slóð>     prófar annað eintak af repóinu (t.d. eldra, á þá að falla)
 *
 * Tvö aðskilin vafrasamhengi (tölva og sími) á staðbundnum þjóni. /api/app-state keyrir ALVÖRU fallið gegn hermdum
 * gagnagrunni í minni; allt annað út fyrir localhost er stöðvað. Ekkert snertir lifandi gögn og engin innskráning þarf.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { ({ chromium } = require(path.join(process.env.USERPROFILE || '', 'luna-bridge', 'node_modules', 'playwright'))); }

const ROT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
process.env.SUPABASE_URL = 'https://x.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';

// ── hermdur grunnur: hub_state_merge eins og í gagnagrunninum (ui/top per lykil, deep per undirlykil, vidmot eftir ts) ─
const KV = {};
globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  const svar = (j, status = 200) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j) });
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
    if (u.pathname === '/api/eydublod') return j(200, { ok: true, docs: [] });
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
  const taeki = async (viewport) => {
    const ctx = await browser.newContext({ viewport });
    await ctx.route('**/*', (route) => (route.request().url().startsWith(BASE) ? route.continue() : route.abort()));
    const page = await ctx.newPage();
    page.on('dialog', (d) => d.accept().catch(() => {}));
    page.villur = [];
    page.on('pageerror', (e) => page.villur.push(e.message));
    return page;
  };
  const tolva = await taeki({ width: 1280, height: 900 });
  const simi = await taeki({ width: 390, height: 844 });
  const opna = async (page, slod, veljari) => { await page.goto(BASE + slod, { waitUntil: 'load' }); await page.locator(veljari).first().waitFor({ timeout: 20000 }); await page.waitForTimeout(700); };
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

  console.log('Hreinsun á eyðublaði');
  await opna(tolva, SIDUR[0][1], '#f_stadur');
  await tolva.getByRole('button', { name: /Hreinsa allt|Byrja upp á nýtt|Hreinsa form/ }).first().click().catch(async () => { await tolva.evaluate(() => window.resetForm()); });
  await tolva.waitForTimeout(1900);
  await opna(simi, SIDUR[0][1], '#f_stadur');
  athuga('hreinsað í tölvunni lifnar ekki við í símanum', (await gildi(simi, '#f_stadur')) === '', await gildi(simi, '#f_stadur'));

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
  athuga('engin JS-villa á draga-síðunum', !villur.some((v) => /BhDrog|drog|dragNafn|hreinsaDrog/.test(v)), villur.join(' | ').slice(0, 300));
  if (villur.length) console.log('  (aðrar síðuvillur, gögn stöðvuð í prófi: ' + [...new Set(villur)].slice(0, 3).join(' | ').slice(0, 240) + ')');
  await browser.close();
  thjonn.close();
  console.log(fallid ? '\n' + fallid + ' FÉLLU' : '\nALLT STÓÐST');
  process.exit(fallid ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
