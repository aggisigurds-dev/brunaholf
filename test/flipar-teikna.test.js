// Hver flipi hubbsins verður sjálfur að setja efnið á skjáinn ($view): render() hendir skilagildinu.
// 30.12.2026: Verkefnaskrá skilaði '<iframe …>' sem streng og var alltaf auð, án nokkurrar villu.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const rot = path.join(__dirname, '..');
const hub = fs.readdirSync(path.join(rot, 'hub')).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(rot, 'hub', f), 'utf8')).join('\n');

test('ekkert teiknifall flipa skilar HTML-streng í stað þess að setja hann í $view', () => {
  const foll = [...new Set([...hub.matchAll(/if\(t\.id===?'[^']+'\)\s*return (render\w+)\(t\)/g)].map((m) => m[1]))];
  assert.ok(foll.length > 30, 'fann aðeins ' + foll.length + ' flipaföll');
  let skodud = 0;
  for (const f of foll) {
    const i = hub.search(new RegExp('^(async )?function ' + f + '\\(', 'm'));
    if (i < 0) continue;
    const e = hub.indexOf('\n}', i), bolur = hub.slice(i, e < 0 ? undefined : e);
    skodud++;
    assert.match(bolur, /\$view|getElementById\('view'\)/, f + ' snertir aldrei $view');
    assert.doesNotMatch(bolur, /^ {2}return ['"`]</m, f + ' skilar HTML-streng sem enginn notar');
  }
  assert.ok(skodud > 30, 'las aðeins ' + skodud + ' föll');
});
