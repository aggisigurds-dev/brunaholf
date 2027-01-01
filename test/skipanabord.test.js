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

test('öll verkin í einu komast í einn hlekk: skipunin ber aðeins id, skill skipanabord sækir textana', () => {
  const allt = '/skipanabord ' + verk.map((v) => v.id).join(' · ') + ' · með: ' + D.vidbaetur.map((m) => m.id).join(', ');
  assert.ok(('claude://code/new?q=' + encodeURIComponent(allt)).length < HAMARK);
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
