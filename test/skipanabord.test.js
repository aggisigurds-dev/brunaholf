// Skipanaborðið (01.01.2027): data/claude-skipanir.json (bord) + skipanabord.html. Keyrsla: node --test test/skipanabord.test.js
//
// AF HVERJU: takki sem vísar í skipun sem er ekki til alls staðar opnar lotu sem skilur ekki verkið, og enginn sér það fyrr
// en Agnar ýtir. Skráin er líka opin á netinu: engin nöfn, tölur né netföng mega lenda í textunum.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROT = path.join(__dirname, '..');
const lesa = (p) => fs.readFileSync(path.join(ROT, p), 'utf8');
const D = JSON.parse(lesa('data/claude-skipanir.json'));
const SIDA = lesa('skipanabord.html');
const verk = D.bord.flatMap((h) => h.verk);
const HAMARK = Number((SIDA.match(/HAMARK = (\d+)/) || [])[1]);

test('hvert verk er heilt, með einkvæmt id, og {x} er í textanum nákvæmlega þegar spurt er', () => {
  assert.ok(verk.length >= 10);
  assert.equal(new Set(verk.map((v) => v.id)).size, verk.length, 'tvítekið id');
  for (const v of verk) {
    assert.match(v.id, /^[a-z0-9-]+$/);
    assert.ok(v.heiti && v.undir && v.texti, v.id);
    assert.equal(v.texti.includes('{x}'), !!v.spurt, v.id + ': spurt og {x} fylgjast að');
    // Chrome á Windows hendir þegjandi claude://-hlekk yfir 2048 stöfum; svarið við „spurt“ þarf líka að komast fyrir.
    const lengd = ('claude://code/new?q=' + encodeURIComponent(v.texti)).length;
    assert.ok(lengd < (v.spurt ? 1600 : HAMARK), v.id + ': of langur hlekkur (' + lengd + ')');
  }
});

test('viðbætur: einkvæmt id, og hver „med“ á verki vísar í viðbót sem er til', () => {
  const ids = D.vidbaetur.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const m of D.vidbaetur) assert.ok(m.heiti && m.texti && /^[a-z]+$/.test(m.id), m.id);
  for (const v of verk) for (const m of v.med || []) assert.ok(ids.includes(m), v.id + ': ' + m);
});

// Hreinu föllin eru keyrð úr síðunni sjálfri, ekki afrit af þeim.
const H = new Function('SLOD', 'HAMARK', SIDA.slice(SIDA.indexOf('/* hreint:'), SIDA.indexOf('/* hreint endar */')) + ';return { hlekkur, fylla, hreinsaSvar, skipun, fjoldi, postverk, smellur, flisHtml, skipta, geislar, lampi, verst, radHtml, klukkan };')('claude://code/new', HAMARK);
const v = (id) => verk.find((x) => x.id === id);

test('skipunin: öll valin verk, svör og viðbætur, í röðinni sem hakað var', () => {
  assert.equal(H.skipun([{ verk: v('krofur') }, { verk: v('fyrirtaeki'), svar: 'A · „B“ ehf' }], 'finna mynd', ['plan', 'uppgjor']),
    '/skipanabord krofur · fyrirtaeki „A - "B" ehf“ · annað „finna mynd“ · með: plan, uppgjor');
  assert.equal(H.skipun([{ verk: v('krofur') }], '', []), v('krofur').texti);
  assert.equal(H.skipun([{ verk: v('fyrirtaeki'), svar: '$& ehf' }], '', []), v('fyrirtaeki').texti.replace('{x}', () => '$& ehf'));
  assert.equal(H.skipun([{ verk: v('krofur') }], '', ['ryni']), '/skipanabord krofur · með: ryni');
});

test('póstbeiðni: aðeins númerið fer í skipunina, nafn og efni eru óvirk á flísinni', () => {
  const ilt = '<img src=x onerror=alert(1)>"', p = H.postverk({ id: 7, heiti: 'Hreyfingarlisti', fra: ilt, efni: ilt, dagar: 21, drog: true }, v('svara'));
  assert.equal(H.fylla(p, p.svar), '/svara-posti 7'); assert.equal(H.skipun([{ verk: p, svar: p.svar }, { verk: v('krofur') }], '', []), '/skipanabord svara „7“ · krofur');
  const h = H.flisHtml(p, 'p7', ''); assert.ok(!h.includes('<img') && !h.includes('<form') && h.includes('&lt;img') && h.includes('beðið í 21 dag ·'));
  assert.deepEqual([0, 1, 2].map((d) => H.postverk({ dagar: d, efni: '' }, v('svara')).undir), [' · kom í dag', ' · kom í gær', ' · beðið í 2 daga']);
});

test('smellur á flís: sé eitthvað hakað velur hann flísina, annars opnar hann eða spyr', () => {
  assert.equal(H.smellur(v('krofur'), 1), 'haka'); assert.equal(H.smellur(v('fyrirtaeki'), 2), 'haka');
  assert.equal(H.smellur(v('krofur'), 0), 'opna'); assert.equal(H.smellur(v('fyrirtaeki'), 0), 'spyrja'); assert.equal(H.smellur({ spurt: 'x', svar: '7' }, 0), 'opna');
  for (const t of ['if (valin.length) takaMed();', 'if (valin.length) { bakki(); $(\'saman\').focus(); return; }', "if (valin.length) $('saman').click();", 'if (!valin.length) { hefja(t); return; }', 'if (autt.length) {']) assert.ok(SIDA.includes(t.replace(/\\'/g, "'")), t);
});

test('takaMed: öll svör í opnum flísum fylgja, líka þegar þau eru fleiri en eitt (smellurinn kallar aftur í fallið)', () => {
  const kodi = SIDA.match(/function takaMed\(\) \{[\s\S]*?\n  \}/)[0]; let taka;
  const fl = ['a', 'b', 'c', ''].map((t) => ({ t, checked: false, opin: true }));
  const form = (x) => ({ querySelector: () => ({ value: x.t }), closest: () => ({ querySelector: () => x.hak }) });
  fl.forEach((x) => { x.hak = { get checked() { return x.checked; }, click() { x.checked = !x.checked; x.opin = x.checked; taka(); } }; });
  taka = new Function('document', kodi + ';return takaMed')({ querySelectorAll: () => fl.filter((x) => !x.checked && x.opin).map(form) });
  taka(); assert.deepEqual(fl.map((x) => x.checked), [true, true, true, false]);
});

test('öryggissetningarnar standa í textunum', () => {
  const t = (id) => [...verk, ...D.vidbaetur].find((x) => x.id === id).texti;
  for (const id of ['plan', 'prenta', 'tiltekt', 'tolvan']) assert.match(t(id), /Ég bíð eftir já\.“, ekki á spurningu/, id);
  assert.match(t('tiltekt'), /eyddu engu fyrr en ég segi já/); assert.match(t('tiltekt'), /AjourRegistrationData/); assert.match(t('profa'), /Setja í reikning/); assert.match(t('orukkad'), /krofur:kanna/); assert.match(t('orukkad'), /krofur:hent, þær á ekki að rukka/); assert.match(t('orukkad'), /ekkert er sent/);
  const b = lesa('.claude/skills/sameina-og-birta/SKILL.md');
  const rod = ['**Óháð rýni.**', '**Hvað fer út með þessu?**', '**Sameina.**', '**Birta.**'].map((x) => b.indexOf(x));
  assert.ok(rod.every((x, i) => x > (i ? rod[i - 1] : 0)), 'skrefin vantar eða eru í rangri röð: ' + rod); assert.match(b, /git revert --no-commit/);
});

test('hlekkur: of langur texti fer aldrei í slóðina, þá opnast auð lota og textinn er afritaður', () => {
  assert.deepEqual(H.hlekkur('ab'), { langur: false, slod: 'claude://code/new?q=ab' });
  assert.deepEqual(H.hlekkur('þ'.repeat(400)), { langur: true, slod: 'claude://code/new' });
  assert.match(SIDA, /langur && !afritad/);
});

test('fjöldinn beygist rétt', () => { assert.deepEqual([1, 2, 11, 21].map(H.fjoldi), ['Eitt verk valið', '2 verk valin', '11 verk valin', '21 verk valið']); });

test('öll verkin án svars komast í einn hlekk; skill skipanabord sækir textana eftir id', () => {
  const allt = H.skipun(verk.map((x) => ({ verk: { id: x.id } })), '', D.vidbaetur.map((m) => m.id));
  assert.equal(H.hlekkur(allt).langur, false, String(encodeURIComponent(allt).length));
  const s = lesa('.claude/skills/skipanabord/SKILL.md');
  assert.ok(s.includes('data/claude-skipanir.json') && s.includes('vidbaetur'));
});

test('skipanirnar sem borðið vísar í innan þessa repós eru til og virka alls staðar', () => {
  const nofn = ['skipanabord', ...D.i_lotu.map((l) => l.skipun.slice(1))];
  for (const n of nofn) { const s = lesa(`.claude/skills/${n}/SKILL.md`); assert.ok(s.includes('<!-- skipun-alls-stadar -->') && s.includes('name: ' + n), n); }
});

test('skástriksskipun á borðinu er skráð „alls staðar“, og skills þessa repós bera merkið skipun-alls-stadar', () => {
  // 3dJoker, arnold og apex-constructions búa í hinum repóunum (bendlar þaðan); hér er aðeins hægt að sannreyna eigin skills.
  for (const v of verk) {
    const n = (v.texti.match(/^\/([\w-]+)/) || [])[1]; if (!n) continue;
    const skill = path.join('.claude/skills', n, 'SKILL.md');
    if (fs.existsSync(path.join(ROT, skill))) assert.ok(lesa(skill).includes('<!-- skipun-alls-stadar -->'), n + ' virkar ekki úr öðrum möppum');
    for (const s of D.hopar.flatMap((h) => h.skipanir)) if (s.skipun === '/' + n) assert.equal(s.hvar, 'alls staðar', n);
  }
});

test('hver agent og hvert skill sem verk eða viðbót nefnir er til', () => {
  const agentar = new Set(Object.keys(JSON.parse(lesa('netlify/functions/_agent-prompts-all.json')).agents));
  // Skills hinna repóanna eru ekki hér á diski í CI; nýtt nafn fer á listann þegar staðfest er að það sé til þar.
  const onnur = new Set(['3dJoker', 'arnold', 'apex-constructions', 'innretta-3d', 'codefix', 'svara-posti', 'agenta-samstilling', 'lotu-uttekt', 'samthykki-a-bord', 'verkefnalisti']);
  const til = (n) => onnur.has(n) || fs.existsSync(path.join(ROT, '.claude/skills', n, 'SKILL.md'));
  for (const x of [...verk, ...D.vidbaetur]) {
    for (const m of x.texti.matchAll(/Notaðu ([a-z][\w-]*)(?: og ([a-z][\w-]*))?:/g)) for (const n of [m[1], m[2]].filter(Boolean)) assert.ok(agentar.has(n), x.id + ': agentinn ' + n);
    for (const m of x.texti.matchAll(/(?:^\/|skill )([\w-]+)/g)) assert.ok(til(m[1]), x.id + ': skill ' + m[1]);
  }
});

test('póstbeiðnir: fallið skilar aðeins skjalaflokkum, aldrei texta póstsins, netfangi né kennitölu', async () => {
  const F = require('../netlify/functions/skipanabord-postur.js'), nu = Date.parse('2027-01-01T12:00:00Z');
  const grunn = { fra: 'Jón', netfang: 'j@daemi.is', texti: 'LEYNT', barst: '2026-12-29T10:00:00Z', kunni: { nafn: 'Dæmi ehf', kt: '1234567890' }, efni: 'Yfirlit\n  2026' };
  const ut = F.velja({ postar: [{ ...grunn, digest_id: 7, flokkur: 'hreyfingarlisti', drog: { texti: 'LEYNT' } }, { ...grunn, digest_id: 8, flokkur: 'kvortun' }, { ...grunn, digest_id: 9, flokkur: 'constructor' }] }, nu);
  assert.deepEqual(ut, [{ id: 7, flokkur: 'hreyfingarlisti', heiti: 'Hreyfingarlisti', fra: 'Dæmi ehf', efni: 'Yfirlit 2026', dagar: 3, drog: true }]);
  // Almanaksdagar, ekki sólarhringar: póstur frá því kl. 15 í gær „kom í gær“ þótt klukkan sé átta.
  assert.equal(F.velja({ postar: [{ ...grunn, digest_id: 7, flokkur: 'hreyfingarlisti', barst: '2026-12-31T15:00:00Z' }] }, Date.parse('2027-01-01T08:00:00Z'))[0].dagar, 1);
});

test('póstbeiðnir: hliðið ræður. Óinnskráður, útrunninn og almennur starfsmaður fá ekkert og pósturinn er ekki einu sinni sóttur', async () => {
  const B = require('../netlify/functions/_bok'), F = require('../netlify/functions/skipanabord-postur.js'), gamalt = B.krefjastStjornanda, net = global.fetch, kall = [];
  const ev = { httpMethod: 'GET', headers: { cookie: 'a=1; hub_user=KAKA' } };
  global.fetch = async (u, o) => { kall.push([String(u), o.headers.cookie]); return new Response(JSON.stringify({ postar: [] }), { status: 200 }); };
  try {
    for (const k of [401, 403]) { B.krefjastStjornanda = async () => ({ svar: B.json(k, { error: 'x' }) }); assert.equal((await F._innra(ev)).statusCode, k); }
    assert.equal(kall.length, 0);
    B.krefjastStjornanda = async () => ({ nafn: 'Stjórnandi' });
    assert.equal((await F._innra({ ...ev, httpMethod: 'POST' })).statusCode, 405); assert.equal(kall.length, 0);
    assert.equal((await F._innra(ev)).statusCode, 200); assert.equal(kall.length, 1); assert.match(kall[0][0], /\/api\/anastasia$/); assert.equal(kall[0][1], 'hub_user=KAKA');
  } finally { B.krefjastStjornanda = gamalt; global.fetch = net; }
  assert.equal((await F._innra({ httpMethod: 'GET', headers: {} })).statusCode, 401);
});

test('engin persónugögn í opnu skránni: netföng, kennitölur, upphæðir', () => {
  const t = JSON.stringify([D.bord, D.vidbaetur, D.i_lotu]);
  assert.doesNotMatch(t, /[\w.]+@[\w.]+\.\w+/); assert.doesNotMatch(t, /\d{6}-?\d{4}/); assert.doesNotMatch(t, /\d[\d.]*\s*kr/);
});

test('síðan skrifar ekkert: aðeins lestur, og sendir ekkert sjálf', () => {
  assert.doesNotMatch(SIDA, /method\s*:|Vidmot\.setja|sendBeacon|XMLHttpRequest/);
  assert.match(SIDA, /SLOD = 'claude:\/\/code\/new'/); assert.match(SIDA, /SLOD \+ '\?q=' \+ encodeURIComponent/);
  assert.ok(HAMARK > 1000 && HAMARK < 2048);
});

test('Landspítalaskipunin vísar á mánaðarlokin og mánaðarlokin enda á Payday-skrefinu sem Agnar ýtir á', () => {
  assert.match(lesa('.claude/skills/landsspitalinn/SKILL.md'), /gata-manadarlok\/SKILL\.md` frá upphafi/);
  const g = lesa('.claude/skills/gata-manadarlok/SKILL.md');
  assert.match(g, /## Síðasta skrefið: í Payday/); assert.match(g, /retention_pct/); assert.match(g, /gjalddagi_dagur/); assert.match(g, /\*\*Agnar ýtir\.\*\*/);
});

test('flokkarnir skiptast í tvo jafna dálka: hver flokkur einu sinni og upphafleg röð í hvorum dálki', () => {
  const n = D.bord.map((h) => h.verk.length), d = H.skipta(n);
  assert.deepEqual(d.flat().sort((a, b) => a - b), n.map((_, i) => i));
  for (const l of d) assert.deepEqual(l, [...l].sort((a, b) => a - b));
  const summa = d.map((l) => l.reduce((a, i) => a + n[i], 0));
  assert.ok(Math.abs(summa[0] - summa[1]) <= Math.min(...n), 'dálkarnir eru ójafnir: ' + summa);
  assert.deepEqual(H.skipta([3]), [[0], []]);
  assert.deepEqual(H.skipta([]), [[], []]);
});

test('hringurinn: eitt strik á verk, strikin fylla hringinn og skarast ekki; vinstri dálkur vinstra megin, pósturinn neðst', () => {
  for (const [vi, ha, po] of [[14, 16, 0], [14, 16, 3], [14, 16, 20], [1, 1, 1]]) {
    const g = H.geislar(vi, ha, po);
    assert.equal(g.length, vi + ha + po);
    assert.ok(Math.abs(g.reduce((a, x) => a + x[1], 0) - 360) < 1e-6);
    const r = [...g].sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < r.length; i++) assert.ok(r[i][0] - r[i][1] / 2 >= r[i - 1][0] + r[i - 1][1] / 2 - 1e-6, 'strik skarast');
    for (const x of g.slice(0, vi)) assert.ok(x[0] > 180 && x[0] < 360);
    for (const x of g.slice(vi, vi + ha)) assert.ok(x[0] > 0 && x[0] < 180);
    for (const x of g.slice(vi + ha)) assert.ok(Math.abs(x[0] - 180) < 45);
  }
});

test('heiti flokks kemst fyrir á flipa í síma (þrír í röð á 360 px)', () => {
  for (const h of D.bord) assert.ok((h.stutt || h.heiti).length <= 11, h.heiti + ': vantar „stutt“');
});

test('textalitir Agentanetsins lesast: a.m.k. 4,5:1 á öllum flötum borðsins, og enginn ljómi á texta', () => {
  const litur = (n) => (SIDA.match(new RegExp('--' + n + ':(#[0-9a-f]{6})')) || [])[1];
  const L = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const t of ['ink', 'ink2', 'muted', 'acc', 'acc-hi', 'warn', 'bad', 'ok', 'gult', 'appelsina', 'rautt']) for (const b of ['spjald', 'reitur', 'valid']) {
    const k = [L(litur(t)), L(litur(b))].sort((x, y) => y - x);
    assert.ok((k[0] + 0.05) / (k[1] + 0.05) >= 4.5, t + ' á ' + b);
  }
  assert.ok(!SIDA.includes('text-shadow'));
});

test('spurningin er sýnilegt merki reitsins, ekki placeholder sem klippist í síma', () => {
  const h = H.flisHtml({ id: 'x', heiti: 'X', undir: 'u', spurt: 'Nafn eða <kennitala>', texti: 't {svar}' }, 'x', '');
  assert.match(h, /<label for="i-x">Nafn eða &lt;kennitala&gt;<\/label><input id="i-x"/);
  assert.ok(!h.includes('placeholder='));
});

const G = new Function(SIDA.slice(SIDA.indexOf('/* hreint:'), SIDA.indexOf('/* hreint endar */')) + ';return { serflokkar, gptTexti, lotuSlod };')();

test('ChatGPT-sérverk og samval vísa á sömu verk og rekast ekki á Claude-verk', () => {
  const ser = G.serflokkar.flatMap(f => f.verk);
  const ids = new Set(ser.map(v => v.id));
  assert.equal(ser.length, ids.size);
  for (const v of ser) {
    assert.match(v.id, /^gpt-[a-z0-9-]+$/);
    assert.ok(v.heiti && v.undir && v.texti && v.ser && !verk.some(x => x.id === v.id));
  }
  const sett = [...SIDA.matchAll(/data-saman="([^"]+)"/g)];
  assert.ok(sett.length >= 3);
  for (const s of sett) for (const id of s[1].split(' ')) assert.ok(ids.has('gpt-' + id));
});

test('ChatGPT fær heildarlýsingu, innslátt og valdar viðbætur í réttri röð', () => {
  const v = G.serflokkar[0].verk[0];
  const t = G.gptTexti([{verk:v}, {verk:verk.find(x => x.id === 'svara'), svar:'$& og ·'}], 'Athugasemd', D.vidbaetur.filter(x => x.id === 'mynd'));
  assert.ok(t.includes(v.texti) && t.indexOf(v.heiti) < t.indexOf('$& og ·') && t.indexOf('$& og ·') < t.indexOf('Athugasemd'));
  assert.match(t, /Senda mér skjámynd/);
  assert.doesNotMatch(t, /\/skipanabord|\/svara-posti|\{x\}|Birta þegar/);
});

test('ChatGPT-póstverk flytur aðeins númer, aldrei nafn eða efni', () => {
  const v = H.postverk({id:42, fra:'LEYNINAFN', efni:'LEYNIEFNI', heiti:'Yfirlit'}, verk.find(x => x.id === 'svara'));
  const t = G.gptTexti([{verk:v, svar:v.svar}], '', []);
  assert.match(t, /nr\. 42/);
  assert.doesNotMatch(t, /LEYNINAFN|LEYNIEFNI/);
});

test('ChatGPT tekur nýtt spjall eða beina HTTPS-lotuslóð án fyrirspurnar og deilitengla', () => {
  assert.equal(G.lotuSlod(''), 'https://chatgpt.com/');
  for (const slod of ['https://chatgpt.com/c/abc-123', 'https://chatgpt.com/g/g-prufa/c/xyz']) assert.equal(G.lotuSlod(slod), slod);
  for (const slod of ['http://chatgpt.com/c/x','https://chatgpt.com.evil/c/x','https://chatgpt.com/share/x','https://chatgpt.com/c/x?q=privat','javascript:alert(1)']) assert.equal(G.lotuSlod(slod), '');
});

test('ljósin: verk er merkt ljos í skránni nákvæmlega þegar mælir er til, og lampinn á fast sæti frá byrjun', () => {
  const { LJOS, LITIR } = require('../netlify/functions/_bordljos');
  assert.deepEqual(verk.filter((x) => x.ljos).map((x) => x.id).sort(), Object.keys(LJOS).sort());
  assert.match(H.flisHtml(v('krofur'), 'krofur', ''), /<span class="ljos"><\/span>/); assert.match(H.flisHtml(v('svara'), 'svara', ''), /<span class="ljos einn"><\/span><form/);
  assert.doesNotMatch(H.flisHtml(v('arnold'), 'arnold', ''), /ljos/);
  for (const l of [...LITIR, 'omaelt']) { assert.match(H.lampi({ litur: l, n: 3 }), />3<.*class="sr">[A-ZÓ]/); assert.ok(l === 'omaelt' || SIDA.includes('[data-l=' + l + ']{--l:'), l); }
  assert.doesNotMatch(H.lampi({ litur: 'graenn', n: 0 }), />0</);
});

test('ljós flokks: versti liturinn ræður, ómælt felur aldrei rautt og verður aldrei grænt', () => {
  const l = (...x) => H.verst(x.map((litur) => litur && { litur }));
  assert.deepEqual([l(), l(undefined), l('graenn', 'graenn'), l('graenn', 'omaelt'), l('omaelt', 'gulur'), l('gulur', 'raudur', 'appelsinugulur')], ['', '', 'graenn', 'omaelt', 'gulur', 'raudur']);
});

test('mælt með: textinn úr mælingunni er óvirkur, og klukkan þolir rangt gildi', () => {
  const h = H.radHtml('krofur', v('krofur'), { litur: 'raudur', n: 2, texti: '<img src=x onerror=alert(1)>' }, ''); assert.ok(!h.includes('<img') && h.includes('data-rad="krofur"'));
  assert.equal(H.klukkan('rugl'), '');
  const nu = new Date(2027, 0, 1, 20, 0); assert.equal(H.klukkan(new Date(2027, 0, 1, 7, 20), nu), 'kl. 07:20'); assert.equal(H.klukkan(new Date(2026, 11, 20, 7, 20), nu), '20.12. kl. 07:20', 'gömul vakt má ekki líta út eins og vakt dagsins');
});

test('innfelld síða talar aðeins við Slökkvitæki-appið og tekur aðeins við svari þaðan', () => {
  assert.match(SIDA, /APP = 'https:\/\/slokkvitaeki\.netlify\.app'/); assert.match(SIDA, /e\.origin !== APP \|\| e\.source !== window\.parent/);
  for (const m of SIDA.matchAll(/postMessage\([^;]*;/g)) assert.match(m[0], /, APP\);$/);
});
