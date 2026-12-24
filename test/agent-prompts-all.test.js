// Textarnir sem „Spyrja agent“ les (netlify/functions/_agent-prompts-all.json). Keyrsla: node --test test/agent-prompts-all.test.js
// AF HVERJU (24.12.2026): skráasmiðurinn uppfærði aðeins þrjá agenta, svo vefurinn stóð á sjö vikna gömlum textum og vissi ekki af 18.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = path.join(__dirname, '..');
const { hreinsa } = require('../tools/agent-prompt.cjs');

test('skráasmiðurinn endurnýjar ALLA agentana, ekki aðeins þá sem svardrög nota', () => {
  assert.match(fs.readFileSync(path.join(R, 'tools', 'build-agents-registry.cjs'), 'utf8'), /ap\.skrifaAll\(\)/);
});

test('hver agent þessa repós á texta og lýsingu á vefnum', () => {
  const a = require('../netlify/functions/_agent-prompts-all.json').agents;
  for (const f of fs.readdirSync(path.join(R, '.claude', 'agents')).filter((x) => x.endsWith('.md'))) {
    const x = a[f.slice(0, -3)]; assert.ok(x && x.texti.length > 200 && x.lysing.length > 20, f + ' vantar: keyrðu node tools/agent-prompt.cjs');
  }
});

test('Windows-línuskil fela ekki hausinn', () => {
  const r = hreinsa('---\r\nname: a\r\ndescription: Lýsing hér\r\n---\r\nMeginmál\r\n');
  assert.equal(r.meta.description, 'Lýsing hér'); assert.equal(r.texti, 'Meginmál');
});
