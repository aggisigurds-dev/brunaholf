#!/usr/bin/env node
/* lotu-lok.cjs — Stop-hook: lotuminnið (charlize_sessions). Agentakerfið 2.0, fasi 4 (04.11.2026).
 *
 * Eftir hvert svar: les NÝJA hluta transcript-skrárinnar og afrita undiragentanna (frá offset), telur svör
 * (prompt Agnars) og skrifaðar staðreyndir (minni.cjs --skra eða POST/insert í charlize_knowledge), og finnur
 * hvað lotan VANN Á. Upsertar svo eina röð í charlize_sessions (session_id = lykill) — aðeins ef eitthvað breyttist.
 *
 * Unnið á, ekki nefnt (24.12.2026, verk af6e3367): áður taldist hver kennitala í lesnum texta og hver agent sem
 * leiðarvísirinn stakk upp á, svo lota fékk tugi falskra og birtist rauð sem „ólokið minni“.
 *   agents_called  undiragent ræstur (Agent/Task) eða agent-skrá hans lesin (.claude/agents/<nafn>.md).
 *   kennitolur     kt sem Agnar skrifaði sjálfur · kt í kúnnaminnisfærslu · kt í verkfærakalli sem nefnir mest
 *                  THAK_KT félög (fleiri = listi, ekki vinna á félagi; skráarlestur og -skrif teljast ekki) · félag sem
 *                  Agnar nefndi (router-log) og er svo nefnt í verkfærakalli. Eigin kt félaganna tveggja teljast aldrei.
 *   Telst EKKI:    svör lotunnar, samantektir, skil undiragenta og tillögur leiðarvísis og síðuvarðar einar og sér.
 *
 *   (hook)  stdin {session_id, transcript_path, cwd, last_assistant_message, stop_hook_active}
 *   --dry   prentar röðina á stdout, skrifar hvorki ástand né í grunninn
 *   --notandi  (í ~/.claude/settings.json) þegir ef verkefnið hefur hookinn sjálft
 *
 * Ástand: ~/.claude/lotu-state/<session_id>.json {v, offset, und, turns, agentar, facts, kt, nefnt, got, started, hash}.
 * Eina stdout í hook-ham er áminningin úr _halda-afram.cjs (02.12.2026: lota sem endar á augljósri leyfisspurningu heldur
 * áfram). Alltaf exit 0, öll netköll með AbortSignal.timeout(2000). */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const G = require('./_lotu-grunnur.cjs');
let HA = null; try { HA = require('./_halda-afram.cjs'); } catch (_) { /* vanti eininguna stöðvast lotan eins og áður */ }

const HAMARK_LESTUR = 32 * 1024 * 1024;   // les mest 32 MB í einu (transcript getur verið 90+ MB)
const HAMARK_UNDIR = 64 * 1024 * 1024;    // afrit undiragenta samtals í einu svari; afgangurinn kemur með næsta svari
const THAK_KT = 12;                       // kall sem nefnir fleiri félög er listi (stærsti hópurinn, Heimaleiga, er 11 kt)
const UTGAFA = 2;                         // reglan um hvað telst unnið á; hækkar þegar hún breytist (sjá uppfaeraAstand)

function lesaNytt(slod, offset) {
  let fd;
  try {
    const st = fs.statSync(slod);
    if (st.size < offset) offset = 0;                 // skráin var endurskrifuð
    let fra = offset, hoppad = false;
    if (st.size - fra > HAMARK_LESTUR) { fra = st.size - HAMARK_LESTUR; hoppad = true; }
    const len = st.size - fra;
    if (len <= 0) return { linur: [], offset: st.size, hoppad };
    const buf = Buffer.alloc(len);
    fd = fs.openSync(slod, 'r');
    fs.readSync(fd, buf, 0, len, fra);
    const sidasta = buf.lastIndexOf(0x0a);
    if (sidasta < 0) return { linur: [], offset: fra, hoppad };
    let texti = buf.subarray(0, sidasta).toString('utf8');
    if (hoppad) texti = texti.slice(texti.indexOf('\n') + 1);   // fyrsta lína hálf
    return { linur: texti.split('\n'), offset: fra + sidasta + 1, hoppad };
  } catch (_) { return { linur: [], offset, hoppad: false }; }
  finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (_) {} }
}

const SKRARTOL = /^(Read|Write|Edit|MultiEdit|NotebookEdit|Grep|Glob)$/;
const LESSKIPUN = /\b(cat|type|Get-Content|gc|sed|head|tail)\b/i;
const AGENTSKRA = /[\\/]?\.claude[\\/]+agents[\\/]+([a-z0-9-]+)\.md\b/gi;

/* „cat > skrá <<'EOF' … EOF“ er skráarskrif eins og Write: textinn (kóði, prófgögn) er ekki vinna á félögunum í honum. */
const anSkraskrifa = cmd => String(cmd || '').replace(/\bcat\b[^\n]*<<-?\s*['"]?(\w+)['"]?[^\n]*\n[\s\S]*?\n\s*\1\b/g, ' ');

/* Agent-skrár sem kallið LES. Skipun sem telur upp fleiri en þrjár er yfirferð á skránum sjálfum, ekki vinna með agent. */
function lesnirAgentar(nafn, i) {
  const t = nafn === 'Read' ? String(i.file_path || '') : /^(Bash|PowerShell)$/.test(nafn) && LESSKIPUN.test(i.command || '') ? i.command : '';
  const ut = [...new Set([...t.matchAll(AGENTSKRA)].map(m => m[1]))];
  return ut.length <= 3 ? ut : [];
}

/* Fjöldi kúnnaminnisfærslna (scope kunni) sem skipunin skrifar; -1 = skrifar ekkert í charlize_knowledge */
function kunniSkrif(cmd) {
  if (/minni\.cjs[^\n]*--skra/.test(cmd)) return /--scope\s+kunni\b/.test(cmd) ? (cmd.match(/--skra/g) || []).length : 0;
  if (/insert\s+into\s+(?:public\.)?charlize_knowledge\b/i.test(cmd)) return (cmd.match(/(?:[(,]|\bselect)\s*'kunni'/gi) || []).length;
  if (/charlize_knowledge/.test(cmd) && /\bPOST\b/.test(cmd)) return /scope['"]?\s*[:=]\s*['"]?kunni\b/i.test(cmd) ? 1 : 0;
  return -1;
}

/* undir = afrit undiragents: aðeins verkfæraköllin telja, og línurnar bera allar isSidechain */
function greinaLinur(linur, undir = false) {
  const ut = { turns: 0, agentar: [], facts: 0, kunni: 0, kt: new Set(), koll: [], fyrstaTs: null };
  for (const l of linur) {
    if (!l || l[0] !== '{') continue;
    let o; try { o = JSON.parse(l); } catch (_) { continue; }
    if (o.type !== 'user' && o.type !== 'assistant') continue;
    if (o.isSidechain && !undir) continue;
    if (!ut.fyrstaTs && o.timestamp) ut.fyrstaTs = o.timestamp;
    const c = o.message && o.message.content;
    if (o.type === 'user') {
      if (undir) continue;
      // raunverulegt prompt: strengur, eða fylki með texta og ENGU tool_result
      let t = null;
      if (typeof c === 'string') { if (!o.isMeta && !/^<(command|local-command|system-reminder)/.test(c)) t = c; }
      else if (Array.isArray(c) && !c.some(b => b.type === 'tool_result') && c.some(b => b.type === 'text')) t = c.map(b => b.text || '').join('\n');
      if (t === null) continue;
      ut.turns++;
      const agnar = !o.isMeta && !o.isCompactSummary && !(o.origin && o.origin.kind && o.origin.kind !== 'human') && !G.erVelskeyti(t);
      if (agnar) for (const kt of G.finnaKt(t)) ut.kt.add(kt);
      continue;
    }
    if (!Array.isArray(c)) continue;
    for (const b of c) {
      if (b.type !== 'tool_use') continue;
      const i = b.input && b.input.command ? { ...b.input, command: anSkraskrifa(b.input.command) } : b.input || {};
      if (b.name === 'Agent' || b.name === 'Task') ut.agentar.push(String(i.subagent_type || i.description || 'general-purpose').slice(0, 60));
      ut.agentar.push(...lesnirAgentar(b.name, i));
      const kunni = kunniSkrif(String(i.command || i.query || ''));
      if (kunni >= 0) { ut.facts += Math.max(1, kunni); ut.kunni += kunni; }
      if (SKRARTOL.test(b.name)) continue;
      const kall = JSON.stringify(i);
      const kts = G.finnaKt(kall);
      if (kunni > 0 || kts.length <= THAK_KT) for (const kt of kts) ut.kt.add(kt);
      ut.koll.push(kall.toLowerCase());
    }
  }
  return ut;
}

/* Afrit undiragentanna: <lota>/subagents/agent-*.jsonl við hlið afritsins. Skil þeirra teljast ekki, vinnan sjálf telur. */
function lesaUndir(slod, und) {
  const dir = path.join(String(slod || '').replace(/\.jsonl$/, ''), 'subagents');
  let skrar = []; try { skrar = fs.readdirSync(dir).filter(f => f.endsWith('.jsonl')); } catch (_) { return []; }
  const ut = []; let eftir = HAMARK_UNDIR;
  for (const f of skrar) {
    let st; try { st = fs.statSync(path.join(dir, f)); } catch (_) { continue; }
    if (st.size === und[f]) continue;
    if (eftir <= 0) break;
    const n = lesaNytt(path.join(dir, f), und[f] || 0);
    eftir -= st.size - (und[f] || 0);
    und[f] = n.offset;
    ut.push(greinaLinur(n.linur, true));
  }
  return ut;
}

/* Orðstofnar sem verða ALLIR að vera í sama verkfærakalli svo félag sem Agnar nefndi teljist unnið á.
 * „Bílabúð Benna - Fiskislóð“ → bílabú, benn. Ekkert nógu langt orð í nafninu → [] (þá dugar aðeins kt). */
const nafnStofnar = nafn => (String(nafn || '').toLowerCase().split(/ - |\(/)[0].match(/[a-z0-9þæöðáéíóúý]{4,}/g) || [])
  .map(w => w.slice(0, Math.max(4, w.length - 2)));

/* Eigin kt félaganna tveggja: þær koma fyrir í allri bókhaldsvinnu og segja ekkert um hvaða kúnna var unnið með. */
let _eigin;
function eiginKt() {
  if (!_eigin) try { _eigin = new Set([...require('../netlify/functions/_bok-banki.js').EIGIN_KT].map(G.ktSnid)); } catch (_) { _eigin = new Set(); }
  return _eigin;
}

/* Ástand frá eldri reglu: hafi hún talið nefnd félög og agenta er afritið lesið aftur frá byrjun. Stærra afrit en
 * HAMARK_LESTUR næst ekki allt í einu, svo þar standa gömlu gildin frekar en að raunveruleg vinna hverfi. */
function uppfaeraAstand(st, staerd) {
  if (st.v !== UTGAFA && st.offset > 0 && staerd > 0 && staerd <= HAMARK_LESTUR) Object.assign(st, { offset: 0, turns: 0, facts: 0, kunniLocal: 0, agentar: [], kt: [] });
  st.v = UTGAFA;
  st.und = st.und || {}; st.nefnt = st.nefnt || [];
  return st;
}

/* Bætir nýjum línum (aðalafrit + undiragentar) og router-röðum lotunnar við ástandið. Hreint fall. */
function sameina(st, g, undir, radir) {
  const allt = [g, ...undir];
  st.turns += g.turns;
  st.started = st.started || g.fyrstaTs || new Date().toISOString();
  const agentar = new Set(st.agentar), kt = new Set(st.kt);
  for (const x of allt) {
    st.facts += x.facts;
    st.kunniLocal = (st.kunniLocal || 0) + x.kunni;
    for (const a of x.agentar) agentar.add(a);
    for (const k of x.kt) kt.add(k);
  }
  const sedGot = new Set(st.got.map(x => x.ts)), nefnt = new Map(st.nefnt);
  for (const r of radir) {
    // Tillaga leiðarvísis ein og sér er ekki vinna: agentar hans teljast ekki, og félagið bíður staðfestingar hér að neðan.
    if (!r.vel && Array.isArray(r.nofn)) (r.kt || []).forEach((k, i) => { if (G.ktLogadili(k) && r.nofn[i]) nefnt.set(k, r.nofn[i]); });
    if (r.gat && !sedGot.has(r.ts)) { st.got.push({ ts: r.ts, ord: (r.ord || []).slice(0, 6) }); sedGot.add(r.ts); }
  }
  for (const [k, nafn] of nefnt) {
    const s = nafnStofnar(nafn);
    if (!kt.has(k) && s.length && allt.some(x => x.koll.some(t => s.every(o => t.includes(o))))) kt.add(k);
  }
  for (const k of eiginKt()) kt.delete(k);
  st.nefnt = [...nefnt].filter(([k]) => !kt.has(k)).slice(-20);
  st.agentar = [...agentar];
  st.kt = [...kt].slice(0, 40);
  st.got = st.got.slice(-30);
  return st;
}

function routerRadir(sid) {
  const f = path.join(G.HEIMA, 'router-log.jsonl');
  try {
    const st = fs.statSync(f);
    const fra = Math.max(0, st.size - 4 * 1024 * 1024);
    const buf = Buffer.alloc(st.size - fra);
    const fd = fs.openSync(f, 'r'); fs.readSync(fd, buf, 0, buf.length, fra); fs.closeSync(fd);
    return buf.toString('utf8').split('\n').filter(l => l.includes(sid)).map(l => { try { return JSON.parse(l); } catch (_) { return null; } })
      .filter(o => o && o.session_id === sid);
  } catch (_) { return []; }
}

const anKoda = s => String(s || '').replace(/```[\s\S]*?(```|$)/g, ' ').replace(/`[^`\n]*`/g, m => m.slice(1, -1)).replace(/\s+/g, ' ').trim().slice(0, 600);

async function keyra(arg = process.argv.slice(2)) {
  const dry = arg.includes('--dry');
  let inn;
  try { inn = JSON.parse(await G.lesaStdin(dry ? 3000 : 2000) || '{}'); } catch (_) { return G.ljuka('', 0); }
  if (!inn.session_id || inn.stop_hook_active) return G.ljuka('', 0);
  const cwd = inn.cwd || process.cwd();
  if (arg.includes('--notandi') && G.verkefniHefur(cwd, 'lotu-lok.cjs', 'lotu-hookar.cjs')) return G.ljuka('', 0);

  const sid = String(inn.session_id);
  const stDir = path.join(G.HEIMA, 'lotu-state');
  const stSkra = path.join(stDir, sid.replace(/[^\w.-]/g, '_') + '.json');
  let st = { offset: 0, turns: 0, agentar: [], facts: 0, kunniLocal: 0, kt: [], got: [], started: null, hash: null };
  try { st = { ...st, ...JSON.parse(fs.readFileSync(stSkra, 'utf8')) }; } catch (_) {}
  let staerd = 0; try { staerd = fs.statSync(inn.transcript_path).size; } catch (_) {}
  uppfaeraAstand(st, staerd);

  const nytt = inn.transcript_path ? lesaNytt(inn.transcript_path, st.offset) : { linur: [], offset: st.offset };
  st.offset = nytt.offset;
  sameina(st, greinaLinur(nytt.linur), lesaUndir(inn.transcript_path, st.und), routerRadir(sid));

  // kunni_skrifad: charlize_knowledge-raðir (scope kunni) á kt lotunnar síðan hún hófst
  let kunni = 0, kunniOruggt = false;
  const k = G.keys();
  if (st.kt.length && k) {
    const r = await G.saekja(`${k.url}/rest/v1/charlize_knowledge?select=id&scope=eq.kunni&kennitala=in.(${st.kt.map(encodeURIComponent).join(',')})&created_at=gte.${encodeURIComponent(st.started)}`,
      { headers: { ...k.h, Prefer: 'count=exact', Range: '0-0' } }, 2000);
    const cr = r.headers && r.headers.get && r.headers.get('content-range');
    if (cr && /\/(\d+)$/.test(cr)) { kunni = +cr.match(/\/(\d+)$/)[1]; kunniOruggt = true; }
    else if (r.ok && Array.isArray(r.json)) { kunni = r.json.length; kunniOruggt = true; }
  }
  // 18.12.2026 (mælt): `anon` hefur ekki SELECT á charlize_knowledge (42501 permission denied) — kallið
  // hér að ofan 401ar ALLTAF og kunni_skrifad mældist 0 á HVERJA einustu lotu, óháð raunveruleikanum
  // (sannreynt gegn #3791-3795/#3335-3337: kunni-raðir voru til, mælingin sagði samt 0 — sjá
  // charlize_knowledge/lærdómur). Ekki leysa með því að grant-a anon SELECT (oryggi-ákvörðun, ekki okkar).
  // Staðbundna taln­ingin úr transcriptinu er lægra mark — aldrei fölsk „ólokið minni" af þessari ástæðu lengur.
  if (!kunniOruggt) kunni = st.kunniLocal || 0;

  const rod = {
    session_id: sid, cwd, repo: G.repoNafn(cwd), machine: os.hostname(),
    last_at: new Date().toISOString(), turns: st.turns, agents_called: st.agentar,
    kennitolur: st.kt, kunni_skrifad: kunni, got: st.got,
    summary: anKoda(inn.last_assistant_message) || null, facts_written: st.facts,
  };
  const { last_at, ...efni } = rod;
  const hash = JSON.stringify(efni);
  const breytt = hash !== st.hash;

  if (dry) {
    return G.ljuka(JSON.stringify({ rod, breytt, lesid: nytt.linur.length + ' línur' + (nytt.hoppad ? ' (hoppað yfir eldri hluta > 32 MB)' : ''), astand: stSkra }, null, 1) + '\n', 0);
  }
  if (breytt && k) {
    const r = await G.saekja(`${k.url}/rest/v1/charlize_sessions?on_conflict=session_id`, {
      method: 'POST', headers: { ...k.h, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rod),
    }, 2000);
    if (r.ok) st.hash = hash;        // misheppnað → reynt aftur í næsta svari
  }
  try { fs.mkdirSync(stDir, { recursive: true }); fs.writeFileSync(stSkra, JSON.stringify(st)); } catch (_) {}
  return G.ljuka(HA ? HA.aminning(inn) : '', 0);
}

module.exports = { keyra, greinaLinur, lesaNytt, lesaUndir, routerRadir, uppfaeraAstand, sameina };
if (require.main === module) keyra().catch(() => G.ljuka('', 0));
