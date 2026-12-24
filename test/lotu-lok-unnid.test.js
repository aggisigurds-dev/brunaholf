// Lives outside netlify/functions/ on purpose — see nlsh-section-map.test.js.
//
// Verk af6e3367 (24.12.2026): lota fékk í charlize_sessions hverja kennitölu sem kom fyrir í lesnum texta og hvern agent
// sem leiðarvísirinn stakk upp á, og birtist rauð sem „ólokið minni“ þótt hún hefði aðeins lesið. tools/lotu-lok.cjs
// skráir nú það sem lotan VANN Á. Hookurinn er keyrður eins og Claude Code keyrir hann, með tilbúinni heimamöppu.
//
// Keyrsla: node --test test/lotu-lok-unnid.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const G = require('../tools/_lotu-grunnur.cjs');

const HOOK = path.join(__dirname, '..', 'tools', 'lotu-lok.cjs');
const ROUTER = path.join(__dirname, '..', 'tools', 'router.cjs');
const SID = 'prof-unnid-a';
// Tilbúnar kennitölur með réttri vartölu en „31. febrúar“, svo ekkert félag getur átt þær
const KT = [];
for (let i = 10; KT.length < 40; i++) for (let v = 0; v < 10; v++) { const k = `7102${i}-00${v}0`; if (G.ktGild(k)) KT.push(k); }

const ts = i => new Date(Date.UTC(2026, 11, 1, 10, 0, i)).toISOString();
const agnar = (t, o) => ({ type: 'user', origin: { kind: 'human' }, message: { role: 'user', content: t }, timestamp: ts(1), ...o });
const kall = (name, input, o) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't', name, input }] }, timestamp: ts(2), ...o });
const lesid = t => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', content: t }] }, timestamp: ts(3) });
const svar = t => ({ type: 'assistant', message: { content: [{ type: 'text', text: t }] }, timestamp: ts(4) });
const sql = q => kall('mcp__supabase__execute_sql', { query: q });
const leidarv = o => ({ ts: ts(1), session_id: SID, cwd: 'x', ord: [], agentar: [], kt: [], nofn: [], vel: false, gat: false, ...o });
const linur = a => a.map(x => JSON.stringify(x)).join('\n') + '\n';

function heimili({ afrit = [], undir = {}, log = [], astand } = {}) {
  const heima = fs.mkdtempSync(path.join(os.tmpdir(), 'lotu-lok-'));
  const cl = path.join(heima, '.claude'), slod = path.join(heima, 'afrit', SID + '.jsonl');
  fs.mkdirSync(path.join(cl, 'lotu-state'), { recursive: true });
  fs.mkdirSync(path.join(heima, 'afrit', SID, 'subagents'), { recursive: true });
  fs.writeFileSync(slod, linur(afrit));
  for (const [n, l] of Object.entries(undir)) fs.writeFileSync(path.join(heima, 'afrit', SID, 'subagents', `agent-${n}.jsonl`), linur(l.map(x => ({ ...x, isSidechain: true }))));
  if (log.length) fs.writeFileSync(path.join(cl, 'router-log.jsonl'), linur(log));
  const stSkra = path.join(cl, 'lotu-state', SID + '.json');
  if (astand) fs.writeFileSync(stSkra, JSON.stringify({ ...astand, offset: fs.statSync(slod).size }));
  return { heima, slod, stSkra };
}
function keyra(h, { arg = [], env = {}, hook = HOOK, stdin = {} } = {}) {
  return new Promise(res => {
    const p = spawn(process.execPath, [hook, ...arg], { cwd: h.heima, env: { ...process.env, USERPROFILE: h.heima, HOME: h.heima,
      SL_REPO: path.join(h.heima, 'tomt'), SUPABASE_URL: '', SUPABASE_ANON_KEY: '', SUPABASE_KEY: '', ...env } });
    let ut = ''; p.stdout.on('data', d => { ut += d; });
    p.on('close', kodi => res({ kodi, ut }));
    p.stdin.end(JSON.stringify({ session_id: SID, cwd: h.heima, transcript_path: h.slod, last_assistant_message: 'Lagað.', ...stdin }));
  });
}
async function rod(o) {
  const h = heimili(o);
  try { const r = await keyra(h, { arg: ['--dry'] }); assert.equal(r.kodi, 0); return JSON.parse(r.ut).rod; }
  finally { fs.rmSync(h.heima, { recursive: true, force: true }); }
}

test('lota sem las, ræddi og fékk tillögur fær hvorki kennitölur né agenta', async () => {
  const r = await rod({
    afrit: [agnar('hvernig á hliðarstikan að vera skipulögð?'), kall('Read', { file_path: 'C:/x/listi.md' }), lesid(`Félög: ${KT.slice(0, 20).join(', ')}`),
      svar(`Ég las um ${KT[0]} og ${KT[1]}.`),
      agnar(`<task-notification><result>Yfirfór ${KT[2]}</result></task-notification>`, { origin: { kind: 'task-notification' } }),
      agnar(`Samantekt: rætt um ${KT[3]}`, { isCompactSummary: true }),
      kall('Write', { file_path: 'C:/x/prof.js', content: `const kt = '${KT[4]}'` }),
      kall('Bash', { command: `cat > prof.js <<'EOF'\nconst kt = '${KT[5]}'; // .claude/agents/rukkari.md\nEOF\nnode prof.js` }),
      sql(`select * from fyrirtaeki where kennitala in (${KT.slice(0, 20).map(k => `'${k}'`).join(',')})`)],
    log: [leidarv({ agentar: ['rukkari', 'postur', 'bokari'], kt: [KT[6]], nofn: ['Grjótsteypan ehf'] }),
      { ts: ts(2), session_id: SID, tegund: 'sida', skra: 'index.html', agentar: ['framendi', 'joker'], kt: [] }],
  });
  assert.deepEqual(r.kennitolur, []);
  assert.deepEqual(r.agents_called, []);
  assert.equal(r.turns, 3);
});

test('vinna á fyrirtæki sést áfram: fyrirspurn, orð Agnars, kúnnaminni, hópur og undiragent', async () => {
  const hopur = KT.slice(10, 21);   // 11 kennitölur eins og stærsti hópurinn
  const r = await rod({
    afrit: [agnar(`kíktu á ${KT[0]}`), sql(`select charlize_yfirlit('${KT[1]}')`), sql(`select * from solur where customer_kt in ('${hopur.join("','")}')`),
      sql(`insert into charlize_knowledge (scope, topic, fact, kennitala) values\n${KT.slice(22, 36).map(k => `('kunni','saga','Prófun','${k}')`).join(',\n')}`),
      kall('Agent', { subagent_type: 'sala-reikningar', prompt: 'x' })],
    undir: { b1: [kall('Bash', { command: 'cat C:/p/slokkvitaeki/.claude/agents/natalie.md' }), sql(`select 1 from uttaeki where kt='${KT[37]}'`), lesid(KT[38])] },
  });
  assert.deepEqual([...r.kennitolur].sort(), [KT[0], KT[1], ...hopur, ...KT.slice(22, 36), KT[37]].sort());
  assert.deepEqual([...r.agents_called].sort(), ['natalie', 'sala-reikningar']);
  assert.equal(r.kunni_skrifad, 14);   // fyrir 24.12.2026: 0, því talningin þekkti ekki values ('kunni', …)
});

test('félag sem Agnar nefndi telst þegar það sést í verkfærakalli, annars ekki', async () => {
  const log = [leidarv({ kt: [KT[0]], nofn: ['Grjótsteypan ehf - Bakki'] })];
  const spurt = agnar('hvað skuldar Grjótsteypan?');
  assert.deepEqual((await rod({ afrit: [spurt, sql("select * from solur where customer_nafn ilike '%grjótsteyp%'")], log })).kennitolur, [KT[0]]);
  assert.deepEqual((await rod({ afrit: [spurt, svar('Grjótsteypan skuldar ekkert.')], log })).kennitolur, []);
  const vel = [{ ...log[0], vel: true }];
  assert.deepEqual((await rod({ afrit: [spurt, sql("select '%grjótsteyp%'")], log: vel })).kennitolur, []);
});

test('leiðarvísirinn skráir nöfn félaganna í sömu röð og kt og merkir skeyti sem vélin sendi', async () => {
  const h = heimili();
  try {
    fs.mkdirSync(path.join(h.heima, 'data'));
    fs.writeFileSync(path.join(h.heima, 'data', 'agents-registry.json'), JSON.stringify({ list: [], pages: [] }));
    fs.writeFileSync(path.join(h.heima, 'data', 'felog.json'), JSON.stringify({ felog: [[KT[0], 'Grjótsteypan ehf'], [KT[1], 'Hraunkotsbær ehf']] }));
    const leid = prompt => keyra(h, { hook: ROUTER, stdin: { prompt } });
    await leid('hvað skuldar Grjótsteypan og hvað var gert í Hraunkotsbæ?');
    await leid('<task-notification><result>yfirfór Grjótsteypu í morgun</result></task-notification>');
    const [a, b] = fs.readFileSync(path.join(h.heima, '.claude', 'router-log.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
    assert.deepEqual(Object.fromEntries(a.kt.map((k, i) => [k, a.nofn[i]])), { [KT[0]]: 'Grjótsteypan ehf', [KT[1]]: 'Hraunkotsbær ehf' });
    assert.deepEqual([a.vel, b.vel, b.nofn], [false, true, ['Grjótsteypan ehf']]);
  } finally { fs.rmSync(h.heima, { recursive: true, force: true }); }
});

test('ástand frá gömlu reglunni er endurreiknað úr afritinu án tvítalningar', async () => {
  const r = await rod({ afrit: [agnar('lagaðu síðuna'), lesid(KT[0]), sql(`select charlize_yfirlit('${KT[1]}')`)],
    astand: { turns: 1, agentar: ['rukkari', 'postur'], facts: 0, kunniLocal: 0, kt: [KT[0], KT[1]], got: [{ ts: ts(1), ord: [] }], started: ts(1), hash: null } });
  assert.deepEqual(r.kennitolur, [KT[1]]);
  assert.deepEqual(r.agents_called, []);
  assert.equal(r.turns, 1);
  assert.equal(r.got.length, 1);
});

test('netið niðri: exit 0, ástand vistað og sama röð send næst; dálkarnir eru óbreyttir', async () => {
  const h = heimili({ afrit: [agnar(`kíktu á ${KT[0]}`)] });
  const sent = [];
  const thjonn = http.createServer((q, s) => {
    let b = ''; q.on('data', d => { b += d; }); q.on('end', () => { if (q.method === 'POST') sent.push(JSON.parse(b)); s.statusCode = q.method === 'POST' ? 201 : 401; s.end(''); });
  });
  try {
    const lokad = await keyra(h, { env: { SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_ANON_KEY: 'x' } });
    assert.deepEqual([lokad.kodi, lokad.ut], [0, '']);
    assert.equal(JSON.parse(fs.readFileSync(h.stSkra, 'utf8')).hash, null);
    await new Promise(r => thjonn.listen(0, '127.0.0.1', r));
    const env = { SUPABASE_URL: `http://127.0.0.1:${thjonn.address().port}`, SUPABASE_ANON_KEY: 'x' };
    assert.equal((await keyra(h, { env })).kodi, 0);
    assert.equal((await keyra(h, { env })).kodi, 0);   // ekkert breytt → engin önnur sending
    assert.equal(sent.length, 1);
    assert.deepEqual([sent[0].turns, sent[0].kennitolur], [1, [KT[0]]]);
    assert.deepEqual(Object.keys(sent[0]).sort(), ['agents_called', 'cwd', 'facts_written', 'got', 'kennitolur', 'kunni_skrifad', 'last_at',
      'machine', 'repo', 'session_id', 'summary', 'turns']);   // óþekktur dálkur felldi alla röðina í PostgREST
  } finally { thjonn.close(); fs.rmSync(h.heima, { recursive: true, force: true }); }
});
