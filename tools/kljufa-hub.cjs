#!/usr/bin/env node
/* tools/kljufa-hub.cjs — klýfur kóða hubbsins úr index.html í ytri skrár undir hub/ og setur hann aftur saman (25.12.2026).
 *
 * AF HVERJU: index.html var 2,08 MB, þar af 1,95 MB eitt inline <script>. HTML er alltaf endurlesið af þjóni, svo síminn
 * sótti allan kóðann aftur í hverri opnun eftir birtingu. Skrár undir /hub/ bera ?v=<efnis-hass> og langt cache-control
 * (netlify.toml): vafrinn sækir aðeins þær sem breyttust.
 *
 * HVAÐ ER FLUTT: AÐEINS fallaskilgreiningar á efsta stigi (`function x(){…}` og `async function x(){…}`). Allt sem KEYRIR —
 * const, let, window.x = …, setInterval, fyrsta render() — stendur óhreyft í kjarnanum í index.html, í sömu röð. Þess vegna er
 * hegðunin sú sama: föll í einni klassískri skriftu eru „hoistuð“, þ.e. til áður en fyrsta línan keyrir, og hub/-skrárnar eru
 * hlaðnar samstillt (ekki defer) rétt á undan kjarnanum.
 *
 * HVERNIG: hvert fall (með athugasemdunum á undan því) fer í búta sem byrja á línunni  //§ nafn  og skilur eftir merkið
 * /*§nafn* / á sínum stað í kjarnanum. Því er klofningurinn afturkræfur UPP Á BÆTI: saman(klofid) === upprunalega skráin.
 *
 *   node tools/kljufa-hub.cjs            klýfur index.html (eða færir ný föll sem bættust í kjarnann). Klofin skrá → engin breyting.
 *   node tools/kljufa-hub.cjs --saman    setur allt aftur í eina index.html og fjarlægir hub/-skrárnar.
 *   node tools/kljufa-hub.cjs --merkja   endurreiknar ?v= á hub/-skránum. Keyrt í Netlify-byggingunni, svo gleymt merki er útilokað.
 *   node tools/kljufa-hub.cjs --athuga   sannreynir (hver skrá hlaðin einu sinni, ekkert fall á tveimur stöðum) og prentar stærðir.
 *   node tools/kljufa-hub.cjs --hvar X   segir í hvaða skrá fallið X er.
 *
 * GÖMUL GREIN sem breytti index.html fyrir klofninginn: á main  `--saman`, commit, `git merge <grein>` (venjuleg sameining á einni
 * skrá), svo `node tools/kljufa-hub.cjs` og commit.
 *
 * Þáttarinn er acorn sem fylgir Node sjálfu (--expose-internals); tólið endurræsir sig með flagginu. --merkja, --athuga, --saman
 * og hubTexti() nota hann EKKI. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

const MAPPA = 'hub';
const SAMEIGINLEGT = 'sameiginlegt';           // öll minni föll í einni skrá
const EIGIN_SKRA = 10 * 1024;                  // fall sem er stærra en þetta fær sína eigin skrá: hub/<nafn>.js
const HAUS = '<script>\n/* ====================== STATE';
const BYRJUN = '<!-- hub:byrjun', ENDIR = '<!-- hub:endir -->\n';
const RE_KAFLI = /<!-- hub:byrjun[\s\S]*?<!-- hub:endir -->\n/;
const RE_TAG = /<script src="\/hub\/([\w$-]+\.js)\?v=([\w-]*)"[^>]*><\/script>\n/g;
const RE_MERKI = /\/\*§([\w$]+)\*\//g;
const RE_BUTUR = /^\/\/§ ([\w$]+)\n/gm;

const lf = (s) => s.replace(/\r\n/g, '\n');
const hass = (s) => crypto.createHash('sha1').update(lf(s), 'utf8').digest('hex').slice(0, 10);
const haus = (skra) => `/* ${MAPPA}/${skra} — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:\n`
  + '   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —\n'
  + '   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */\n';

/** Bútarnir í hub/-skrá: [{nafn, texti}]. Fall sem er bætt við án //§-línu fylgir bútnum á undan. */
function lesaButa(texti) {
  const t = lf(texti), m = [...t.matchAll(RE_BUTUR)];
  return m.map((x, i) => { const b = t.slice(x.index + x[0].length, i + 1 < m.length ? m[i + 1].index : t.length); return { nafn: x[1], texti: b.endsWith('\n') ? b.slice(0, -1) : b }; });
}
const skrarI = (html) => [...lf(html).matchAll(RE_TAG)].map((m) => m[1]);

/** index.html eins og hún var óklofin: hver bútur aftur á sínum stað. Þetta lesa prófin og verðirnir. */
function saman(html, lesaSkra) {
  const h = lf(html); if (!h.includes(BYRJUN)) return h;
  const butar = new Map();
  for (const f of skrarI(h)) for (const b of lesaButa(lesaSkra(f))) { if (butar.has(b.nafn)) throw new Error('fallið ' + b.nafn + ' er í tveimur bútum'); butar.set(b.nafn, b.texti); }
  const notad = new Set();
  let ut = h.replace(RE_KAFLI, '').replace(RE_MERKI, (m, n) => { if (!butar.has(n)) return m; notad.add(n); return butar.get(n); });
  // bútur án merkis í kjarnanum (merkið þurrkaðist út): aftast í kjarnann, svo hann hverfi ekki þegjandi úr textanum
  const eftir = [...butar.keys()].filter((n) => !notad.has(n));
  if (eftir.length) { const a = ut.indexOf(HAUS), e = ut.indexOf('</script>', a); ut = ut.slice(0, e) + eftir.map((n) => butar.get(n) + '\n').join('') + ut.slice(e); }
  return ut;
}
/** Fyrir próf og verði: allur kóði hubbsins sem einn texti. slod = index.html (klofin eða ekki); hub/ er leitað við hlið hennar. */
function hubTexti(slod) {
  const f = slod || path.join(__dirname, '..', 'index.html');
  return saman(fs.readFileSync(f, 'utf8'), (s) => fs.readFileSync(path.join(path.dirname(f), MAPPA, s), 'utf8'));
}

function acorn() { try { return require('internal/deps/acorn/acorn/dist/acorn'); } catch (_) { return null; } }

/** Klýfur óklofna index.html. Skilar { html, skrar: Map(heiti → texti) } eða kastar — skrifar ekkert. */
function kljufa(html, A) {
  const h = lf(html);
  if (h.includes(BYRJUN)) throw new Error('skráin er þegar klofin');
  if (/\/\*§[\w$]+\*\//.test(h) || RE_BUTUR.test(h)) throw new Error('klofningsmerki (§) eru þegar í textanum');
  RE_BUTUR.lastIndex = 0;
  const a = h.indexOf(HAUS); if (a < 0) throw new Error('aðalblokkin (' + HAUS.slice(9) + ' …) fannst ekki');
  if (h.indexOf(HAUS, a + 1) > 0) throw new Error('fleiri en ein aðalblokk');
  const s = a + '<script>'.length, e = h.indexOf('</script>', s), kodi = h.slice(s, e);
  const opt = { ecmaVersion: 'latest', sourceType: 'script' }, ast = A.parse(kodi, opt);
  if (ast.body[0] && ast.body[0].directive) throw new Error('„' + ast.body[0].directive + '“ efst í blokkinni: föllin myndu missa það við flutning');
  if (/document\.currentScript/.test(kodi)) throw new Error('document.currentScript í kóðanum: gæti vísað annað eftir flutning');
  const sed = new Set(), butar = []; let kjarni = '', p = 0;
  ast.body.forEach((n, i) => {
    if (n.type !== 'FunctionDeclaration') return;
    if (sed.has(n.id.name)) throw new Error('fallið ' + n.id.name + ' er skilgreint tvisvar: sú seinni ræður, skoðaðu það fyrst');
    sed.add(n.id.name);
    // athugasemdirnar á undan fylgja fallinu, en það sem stendur á SÖMU línu og síðasta segð verður eftir hjá henni
    const fyrri = i ? ast.body[i - 1].end : 0, nl = kodi.indexOf('\n', fyrri), byrjun = nl >= 0 && nl < n.start ? nl + 1 : n.start;
    kjarni += kodi.slice(p, byrjun) + '/*§' + n.id.name + '*/'; p = n.end;
    butar.push({ nafn: n.id.name, texti: kodi.slice(byrjun, n.end) });
  });
  kjarni += kodi.slice(p);
  // SÖNNUN 1: kjarninn er nákvæmlega sömu segðir og áður, í sömu röð (ver líka gegn línuskilum sem breyta merkingu)
  const segdir = (t, ut) => A.parse(t, opt).body.filter(ut).map((n) => n.type + ' ' + t.slice(n.start, n.end));
  const gamalt = segdir(kodi, (n) => n.type !== 'FunctionDeclaration'), nytt = segdir(kjarni, () => true);
  if (gamalt.length !== nytt.length || gamalt.some((x, i) => x !== nytt[i])) throw new Error('kjarninn breytti um merkingu við flutninginn (línuskil?)');
  // skipting í skrár, í upprunalegri röð
  const skrar = new Map();
  for (const b of butar) {
    const f = (Buffer.byteLength(b.texti) >= EIGIN_SKRA ? b.nafn : SAMEIGINLEGT) + '.js';
    skrar.set(f, (skrar.get(f) || haus(f)) + '//§ ' + b.nafn + '\n' + b.texti + '\n');
  }
  const lagt = new Set(); for (const f of skrar.keys()) { const l = f.toLowerCase(); if (lagt.has(l)) throw new Error('tvær skrár heita það sama án hástafa: ' + f); lagt.add(l); }
  // SÖNNUN 2: hub/-skrárnar bera nákvæmlega sömu föll og ekkert annað
  const gomul = new Map(ast.body.filter((n) => n.type === 'FunctionDeclaration').map((n) => [n.id.name, kodi.slice(n.start, n.end)]));
  let talin = 0;
  for (const [f, t] of skrar) for (const n of A.parse(t, opt).body) {
    if (n.type !== 'FunctionDeclaration' || gomul.get(n.id.name) !== t.slice(n.start, n.end)) throw new Error(f + ': óvænt innihald (' + n.type + ')');
    talin++;
  }
  if (talin !== gomul.size) throw new Error('föllin skiluðu sér ekki öll: ' + talin + ' af ' + gomul.size);
  const ut = h.slice(0, a) + kafli(skrar) + '<script>' + kjarni + h.slice(e);
  // SÖNNUN 3: samsett aftur er skráin sú sama upp á bæti
  if (saman(ut, (f) => skrar.get(f)) !== h) throw new Error('samsetning gefur ekki sömu skrá');
  return { html: ut, skrar, foll: butar.length };
}

/** Kaflinn sem hleður skránum. Náist skrá ekki er síðan opnuð einu sinni aftur; bregðist það líka birtist rönd með hnappi. */
function kafli(skrar) {
  return BYRJUN + ' — föll hubbsins, klofin úr index.html með tools/kljufa-hub.cjs. Þau verða að hlaðast HÉR, á undan kjarnanum (ekki defer). -->\n'
    + '<script>\n'
    + 'function hubVantar(s){ // án þessara falla er síðan hálf — betra að segja frá því en að sýna auðan flipa\n'
    + "  var k='hub_vantar',t=0; try{ t=+sessionStorage.getItem(k)||0; }catch(_){ t=Date.now(); }\n"
    + '  if(Date.now()-t>60000){ try{ sessionStorage.setItem(k,String(Date.now())); location.reload(); return; }catch(_){} }\n'
    + "  if(document.getElementById('hub-vantar')) return; var d=document.createElement('div'); d.id='hub-vantar'; d.setAttribute('role','alert');\n"
    + "  d.style.cssText='position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;background:#fff;color:#161513;border:2px solid #8a3d1e;border-radius:10px;padding:12px 14px;font:600 15px system-ui,sans-serif';\n"
    + "  d.textContent='Hluti síðunnar náðist ekki. '; var b=document.createElement('button'); b.type='button'; b.textContent='Reyna aftur'; b.style.cssText='min-height:44px;padding:0 16px;font:inherit;cursor:pointer';\n"
    + '  b.onclick=function(){ location.reload(); }; d.appendChild(b); document.body.appendChild(d);\n'
    + '}\n</script>\n'
    + [...skrar].map(([f, t]) => `<script src="/${MAPPA}/${f}?v=${hass(t)}" onerror="hubVantar(this)"></script>\n`).join('') + ENDIR;
}

/** Endurreiknar ?v= út frá efni skránna. */
function merkja(html, lesaSkra) { return html.replace(/(<script src="\/hub\/([\w$-]+\.js)\?v=)[\w-]*/g, (m, a, f) => a + hass(lesaSkra(f))); }

/** Villur sem mega ekki fara í loftið: [] ef allt er í lagi. Notað hér og í tools/check-inline-js.cjs (Netlify-byggingin). */
function athuga(rot) {
  const h = lf(fs.readFileSync(path.join(rot, 'index.html'), 'utf8')), m = path.join(rot, MAPPA), v = [];
  const til = fs.existsSync(m) ? fs.readdirSync(m).filter((f) => f.endsWith('.js')).sort() : [], hladnar = skrarI(h);
  if (!h.includes(BYRJUN)) return til.length ? ['hub/ er til en index.html hleður henni ekki (kaflinn hub:byrjun vantar)'] : [];
  for (const f of til) if (!hladnar.includes(f)) v.push('hub/' + f + ' er til en index.html hleður henni ekki');
  for (const f of hladnar) { if (!til.includes(f)) v.push('index.html hleður hub/' + f + ' sem er ekki til'); if (hladnar.filter((x) => x === f).length > 1) v.push('hub/' + f + ' er hlaðin oftar en einu sinni'); }
  const a = h.indexOf(HAUS), kjarni = a < 0 ? '' : h.slice(a, h.indexOf('</script>', a)), eigandi = new Map();
  if (a < 0) v.push('kjarninn fannst ekki í index.html'); else if (h.indexOf(ENDIR) < 0 || h.indexOf(ENDIR) > a) v.push('hub/-skrárnar verða að hlaðast Á UNDAN kjarnanum');
  const re = /^(?:async )?function\*? ?([\w$]+)\s*\(/gm;
  const skra = (t, hvar) => { for (const x of t.matchAll(re)) { if (eigandi.has(x[1])) v.push('fallið ' + x[1] + ' er á tveimur stöðum: ' + eigandi.get(x[1]) + ' og ' + hvar + ' (sú seinni ræður)'); else eigandi.set(x[1], hvar); } };
  const flipar = path.join(rot, 'js', 'tabs'); // handklofnir flipar (js/tabs/bakendi.js) deila sama nafnarými
  for (const f of fs.existsSync(flipar) ? fs.readdirSync(flipar).filter((x) => x.endsWith('.js')) : []) skra(lf(fs.readFileSync(path.join(flipar, f), 'utf8')), 'js/tabs/' + f);
  for (const f of til) {
    const t = lf(fs.readFileSync(path.join(m, f), 'utf8')); skra(t, 'hub/' + f);
    // aðeins skilgreiningar: skráin er keyrð í tómu umhverfi, svo hver segð sem snertir state, window eða document fellur hér
    try { vm.runInNewContext(t, {}, { filename: 'hub/' + f, timeout: 5000 }); } catch (e) { v.push('hub/' + f + ': ' + (e instanceof SyntaxError || e.name === 'SyntaxError' ? 'málvilla' : 'keyrir kóða á efsta stigi') + ' — ' + e.message); }
  }
  skra(kjarni, 'index.html');
  return v;
}

function main() {
  const rot = path.join(__dirname, '..'), arg = process.argv.slice(2), idx = path.join(rot, 'index.html'), mappa = path.join(rot, MAPPA);
  const lesa = (f) => fs.readFileSync(path.join(mappa, f), 'utf8'), kb = (t) => (Buffer.byteLength(t) / 1000).toFixed(0) + ' KB';
  const hreinsa = () => { if (fs.existsSync(mappa)) for (const f of fs.readdirSync(mappa)) if (f.endsWith('.js')) fs.unlinkSync(path.join(mappa, f)); };
  const html = lf(fs.readFileSync(idx, 'utf8'));
  if (arg.includes('--merkja')) { const n = merkja(html, lesa); if (n !== html) fs.writeFileSync(idx, n); console.log('hub: ' + skrarI(n).length + ' skrár merktar' + (n === html ? ' (óbreytt)' : '')); return; }
  if (arg.includes('--saman')) { const t = hubTexti(idx); fs.writeFileSync(idx, t); hreinsa(); console.log('index.html er aftur ein skrá: ' + kb(t)); return; }
  if (arg.includes('--hvar')) {
    const n = arg[arg.indexOf('--hvar') + 1], f = skrarI(html).find((x) => lesaButa(lesa(x)).some((b) => b.nafn === n || new RegExp('^(?:async )?function\\*? ?' + n.replace(/\$/g, '\\$') + '\\s*\\(', 'm').test(b.texti)));
    console.log(f ? 'hub/' + f : new RegExp('\\b' + n + '\\b').test(html) ? 'index.html' : 'fannst ekki'); return;
  }
  if (arg.includes('--athuga')) {
    const v = athuga(rot); for (const x of v) console.log('❌ ' + x);
    if (!v.length) console.log('✅ hub: ' + skrarI(html).length + ' skrár, index.html ' + kb(html)); process.exit(v.length ? 1 : 0);
  }
  const A = acorn();
  if (!A) { // endurræsing með þáttaranum sem fylgir Node
    if (process.execArgv.includes('--expose-internals')) { console.error('acorn fannst ekki í þessu Node (' + process.version + ')'); process.exit(1); }
    process.exit(require('child_process').spawnSync(process.execPath, ['--expose-internals', __filename, ...arg], { stdio: 'inherit' }).status);
  }
  const klofin = html.includes(BYRJUN), eldri = fs.existsSync(mappa) && fs.readdirSync(mappa).some((f) => f.endsWith('.js'));
  if (!klofin && eldri && !arg.includes('--yfirskrifa')) { console.error('index.html er óklofin en hub/ er til: líklega sótt úr gamalli grein. Breytingar í hub/ myndu tapast.\nLestu „GÖMUL GREIN“ efst í tólinu, eða keyrðu með --yfirskrifa ef index.html er sú rétta.'); process.exit(1); }
  const heil = hubTexti(idx), r = kljufa(heil, A);
  if (r.html === html && [...r.skrar].every(([f, t]) => fs.existsSync(path.join(mappa, f)) && lf(lesa(f)) === t)) { console.log('óbreytt: ' + r.foll + ' föll í ' + r.skrar.size + ' skrám, index.html ' + kb(html)); return; }
  fs.mkdirSync(mappa, { recursive: true }); hreinsa();
  for (const [f, t] of r.skrar) fs.writeFileSync(path.join(mappa, f), t);
  fs.writeFileSync(idx, r.html);
  console.log('klofið: ' + r.foll + ' föll í ' + r.skrar.size + ' skrár · index.html ' + kb(heil) + ' → ' + kb(r.html));
}

module.exports = { hubTexti, saman, kljufa, merkja, athuga, lesaButa, skrarI, hass, acorn, MAPPA };
if (require.main === module) { try { main(); } catch (e) { console.error('❌ ' + e.message + ' — ekkert var skrifað'); process.exit(1); } }
