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
const H = new Function('SLOD', 'HAMARK', SIDA.slice(SIDA.indexOf('/* hreint:'), SIDA.indexOf('/* hreint endar */')) + ';return { hlekkur, fylla, hreinsaSvar, skipun, fjoldi };')('claude://code/new', HAMARK);
const v = (id) => verk.find((x) => x.id === id);

test('skipunin: öll valin verk, svör og viðbætur, í röðinni sem hakað var', () => {
  assert.equal(H.skipun([{ verk: v('krofur') }, { verk: v('fyrirtaeki'), svar: 'A · „B“ ehf' }], 'finna mynd', ['plan', 'uppgjor']),
    '/skipanabord krofur · fyrirtaeki „A - "B" ehf“ · annað „finna mynd“ · með: plan, uppgjor');
  assert.equal(H.skipun([{ verk: v('krofur') }], '', []), v('krofur').texti);
  assert.equal(H.skipun([{ verk: v('fyrirtaeki'), svar: '$& ehf' }], '', []), v('fyrirtaeki').texti.replace('{x}', () => '$& ehf'));
  assert.equal(H.skipun([{ verk: v('krofur') }], '', ['ryni']), '/skipanabord krofur · með: ryni');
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
  const onnur = new Set(['3dJoker', 'arnold', 'apex-constructions', 'codefix', 'svara-posti', 'agenta-samstilling', 'lotu-uttekt', 'samthykki-a-bord', 'verkefnalisti']);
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
