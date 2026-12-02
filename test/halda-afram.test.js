// Próf: lota stendur ekki kyrr á spurningu sem svarið er augljóst „já“ við — tools/_halda-afram.cjs + lotu-lok.cjs.
// Keyrsla: node --test test/halda-afram.test.js
//
// AF HVERJU: 16.11.2026 enduðu 19 af 36 umferðum á spurningu og loturnar biðu klukkustundum saman; reglan í CLAUDE.md
// dugði ekki. Stop-hookurinn gefur nú EINA áminningu og lotan heldur áfram. Það sem má ALDREI bila:
//   1. spurning um það sem Agnar á alltaf sjálfur (póstur, kröfur, reikningar, peningar, eyðing, verð, starfsmenn) STENDUR;
//   2. sama umferð fær aldrei tvær áminningar (stop_hook_active), svo engin lykkja verður til;
//   3. svar sem endar ekki á leyfisspurningu er látið í friði;
//   4. hookurinn fellur aldrei og skrifar aðeins gilt JSON eða ekkert.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROT = path.resolve(__dirname, '..');
const HA = require(path.join(ROT, 'tools', '_halda-afram.cjs'));

const AFRAM = [
  'Skref 1 er búið og prófað. Á ég að halda áfram með næsta skref?',
  'Lagfæringin er tilbúin á greininni.\n\nMá ég birta lagfæringuna?',
  'Viltu að ég taki saman lista yfir þetta?',
  'Tests pass. Should I run the full suite now?',
  'Á ég að setja þessar 12 síður á tillögustærð, allar 12 eða aðeins þær sjö sem þú festir ekki?',
  'Þetta er komið.\n\n**Á ég þá að laga hinar tvær síðurnar líka?**',
  'Do you want me to refactor the other two callers as well?',
];
const HANS = [
  'Svarið er tilbúið sem drög. Á ég að senda póstinn á kúnnann?',
  'Reikningurinn er tilbúinn. Á ég að stofna kröfuna í Payday?',
  'Á ég að eyða gömlu röðunum?',
  'Á ég að breyta verðinu í 4.900 kr?',
  'Á ég að setja Blásala-verðin upp sem drög að tilboði, án þess að senda neitt?',
  'Þetta snertir borð Andra.\n\nÁ ég að breyta stillingum starfsmannsins?',
  'Krafan er ósend og netfangið vantar.\n\nÁ ég að halda áfram?',
  'Should I delete the old backup tables?',
  'Á ég að taka félagið úr þjónustu?',
];
const EKKERT = [
  'Búið: lagfæringin er birt og prófuð á lifandi síðu.',
  'Á ég að halda áfram? Nei, ég hélt bara áfram og þetta er komið.',
  'Hvaða lit viltu á hausinn?',
  'Dæmi um skipun:\n```\necho "Á ég að halda áfram?"\n```',
  '',
];

test('leyfisspurning sem lotan á að leysa sjálf fær áminningu', () => {
  for (const t of AFRAM) assert.equal(HA.meta(t), 'afram', t);
});

test('spurning um það sem Agnar á alltaf sjálfur stendur', () => {
  for (const t of HANS) assert.equal(HA.meta(t), 'hans', t);
});

test('svar sem endar ekki á leyfisspurningu er látið í friði', () => {
  for (const t of EKKERT) assert.equal(HA.meta(t), null, t);
  assert.equal(HA.meta(undefined), null);
});

test('áminningin er gilt Stop-hook JSON og kemur aðeins einu sinni í umferð', () => {
  const ut = HA.aminning({ last_assistant_message: AFRAM[0] });
  const j = JSON.parse(ut);
  assert.equal(j.decision, 'block');
  assert.match(j.reason, /FAST UMBOÐ/);
  assert.match(j.reason, /póst eða SMS/);
  assert.equal(HA.aminning({ last_assistant_message: AFRAM[0], stop_hook_active: true }), '');
  assert.equal(HA.aminning({ last_assistant_message: HANS[0] }), '');
  assert.equal(HA.aminning(null), '');
});

test('BH_HALDA_AFRAM=0 slekkur á vélinni', () => {
  const adur = process.env.BH_HALDA_AFRAM;
  process.env.BH_HALDA_AFRAM = '0';
  try { assert.equal(HA.aminning({ last_assistant_message: AFRAM[0] }), ''); }
  finally { if (adur === undefined) delete process.env.BH_HALDA_AFRAM; else process.env.BH_HALDA_AFRAM = adur; }
});

// Hookurinn sjálfur, eins og Claude Code keyrir hann: stdin-JSON inn, stdout út. Heimamappa og Supabase á prófgildum.
function keyraHook(stdin, env = {}) {
  const heima = fs.mkdtempSync(path.join(os.tmpdir(), 'halda-afram-'));
  const r = spawnSync(process.execPath, [path.join(ROT, 'tools', 'lotu-lok.cjs')], {
    input: JSON.stringify(stdin), encoding: 'utf8', timeout: 20000, cwd: heima,
    env: Object.assign({}, process.env, { USERPROFILE: heima, HOME: heima, SL_REPO: path.join(heima, 'tomt'), SUPABASE_URL: '',
      SUPABASE_ANON_KEY: '', SUPABASE_KEY: '' }, env),
  });
  fs.rmSync(heima, { recursive: true, force: true });
  return r;
}

test('lotu-lok.cjs: áminning á stdout, exit 0, og þögn í öllum hinum tilvikunum', () => {
  const grunnur = { session_id: 'prof-halda-afram', cwd: os.tmpdir() };
  const a = keyraHook({ ...grunnur, last_assistant_message: AFRAM[0] });
  assert.equal(a.status, 0, a.stderr);
  assert.equal(JSON.parse(a.stdout).decision, 'block');

  for (const inn of [
    { ...grunnur, last_assistant_message: AFRAM[0], stop_hook_active: true },
    { ...grunnur, last_assistant_message: HANS[0] },
    { ...grunnur, last_assistant_message: EKKERT[0] },
  ]) {
    const r = keyraHook(inn);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '');
  }
  const af = keyraHook({ ...grunnur, last_assistant_message: AFRAM[0] }, { BH_HALDA_AFRAM: '0' });
  assert.equal(af.stdout, '');
});
