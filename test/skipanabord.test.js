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

test('hvert verk er heilt, með einkvæmt id, og {x} er í textanum nákvæmlega þegar spurt er', () => {
  assert.ok(verk.length >= 10);
  assert.equal(new Set(verk.map((v) => v.id)).size, verk.length, 'tvítekið id');
  for (const v of verk) {
    assert.match(v.id, /^[a-z0-9-]+$/);
    assert.ok(v.heiti && v.undir && v.texti, v.id);
    assert.equal(v.texti.includes('{x}'), !!v.spurt, v.id + ': spurt og {x} fylgjast að');
    assert.ok(encodeURIComponent(v.texti).length < 6000, v.id + ': of langur hlekkur');
  }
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
  const t = JSON.stringify(D.bord);
  assert.doesNotMatch(t, /[\w.]+@[\w.]+\.\w+/); assert.doesNotMatch(t, /\d{6}-?\d{4}/); assert.doesNotMatch(t, /\d[\d.]*\s*kr/);
});

test('síðan skrifar ekkert: aðeins lestur, og sendir ekkert sjálf', () => {
  assert.doesNotMatch(SIDA, /method\s*:|Vidmot\.setja|sendBeacon|XMLHttpRequest/);
  assert.match(SIDA, /claude:\/\/code\/new\?q=' \+ encodeURIComponent/);
});

test('Landspítalaskipunin vísar á mánaðarlokin og mánaðarlokin enda á Payday-skrefinu sem Agnar ýtir á', () => {
  assert.match(lesa('.claude/skills/landsspitalinn/SKILL.md'), /gata-manadarlok\/SKILL\.md` frá upphafi/);
  const g = lesa('.claude/skills/gata-manadarlok/SKILL.md');
  assert.match(g, /## Síðasta skrefið: í Payday/); assert.match(g, /retention_pct/); assert.match(g, /gjalddagi_dagur/); assert.match(g, /\*\*Agnar ýtir\.\*\*/);
});
