// charlize-stada.js — staða Charlize-minnisins fyrir Jarvis „Minnið“-spjaldið og biðstofuna (fasi 5, 04.11.2026).
//
//   GET  /api/charlize-stada                     → { knowledge:{active,superseded,wrong,per_scope,per_agent},
//                                                    inbox:{pending,per_scope,per_agent}, kunni:{faerslur,felog,af}, generated }
//   GET  /api/charlize-stada?op=inbox&limit=40&scope=kunni&agent=postur&flokkur=postsvar&aldur=nytt
//                                                → { rows:[{…,flokkur,aldur}], pending, per_flokkur, per_aldur }
//   POST /api/charlize-stada { action:'samthykkja', id }        → rpc charlize_approve(id) → { ok, knowledge_id }
//   POST /api/charlize-stada { action:'hafna', id, note? }      → charlize_inbox.status='rejected' (+review_note) → { ok }
//
// Skrif aðeins með starfsmanna-session OG frá sama vef (Origin), sama regla og agent-notes. Hvert skrif er
// skráð í agent_logs (agent 'jarvis'). Aldrei skrifað beint í charlize_knowledge héðan — aðeins um
// charlize_approve, sem er sama leið og SQL-samþykktin í skillinu charlize.

const P = require('./_portal');

const ORIGIN_OK = /^https:\/\/([a-z0-9-]+--)?brunaholf\.netlify\.app$/;
const LOCAL_OK = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const ID_RE = /^[\w.-]{1,40}$/;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (!P.dbReady()) return P.json(500, { error: 'Supabase env missing' });
  const g = P.requireStaff(event); if (g) return g;
  try {
    if (event.httpMethod === 'POST') return await skrifa(event);
    if (event.httpMethod !== 'GET') return P.json(405, { error: 'Method not allowed' });
    const q = event.queryStringParameters || {};
    if (q.op === 'inbox') return await inbox(q);
    if (q.op === 'kunni') return await kunniListi(q);   // 04.11.2026: Agentanetið → „Kúnnaminni“ opnar lista félaga
    return await stada();
  } catch (e) {
    return P.json(500, { error: e.message || String(e) });
  }
};

/* Félög með kúnnaminni: kt → fjöldi staðreynda, efni, síðast. Nöfn fær vafrinn úr data/felog.json (stöðuskrá). */
async function kunniListi(q) {
  const rows = await all('charlize_knowledge?select=kennitala,topic,updated_at&scope=eq.kunni&status=eq.active&kennitala=not.is.null&limit=10000');
  const m = new Map();
  for (const r of rows) {
    const e = m.get(r.kennitala) || { kt: r.kennitala, n: 0, efni: {}, sidast: null };
    e.n++; if (r.topic) e.efni[r.topic] = (e.efni[r.topic] || 0) + 1; if (!e.sidast || r.updated_at > e.sidast) e.sidast = r.updated_at;
    m.set(r.kennitala, e);
  }
  // Nöfn og „án minnis“ úr customers_base (lögaðilar: kt byrjar á 4–7 — einstaklingar aldrei í listanum, sbr. Charlize-regluna).
  const logadili = kt => /^[4-7]/.test(String(kt || ''));
  const nafn = new Map();
  try {
    // all() flettir sjálf. Áður var eigið offset líka í slóðinni og all() bætti sínu við, svo sömu fyrstu 1000 raðirnar komu
    // fimm sinnum og „án minnis“ stóð í 817 í stað 975 (mælt 10.12.2026).
    const cb = await all('customers_base?select=kennitala,nafn&kennitala=not.is.null');
    for (const r of cb) if (r.kennitala && logadili(r.kennitala) && !nafn.has(r.kennitala)) nafn.set(r.kennitala, r.nafn);
  } catch (_) {}
  const felog = [...m.values()].filter(e => logadili(e.kt)).map(e => Object.assign(e, { nafn: nafn.get(e.kt) || null }))
    .sort((a, b) => (b.sidast || '').localeCompare(a.sidast || '')).slice(0, Math.min(2000, parseInt(q.limit, 10) || 500));
  const an = [...nafn.entries()].filter(([kt]) => !m.has(kt)).map(([kt, n]) => ({ kt, nafn: n })).sort((a, b) => String(a.nafn || '').localeCompare(String(b.nafn || ''), 'is'));
  return P.json(200, { ok: true, felog, alls: felog.length, an, vidskiptavinir: nafn.size });
}
// PostgREST skilar mest 1000 röðum í kalli, hvað sem `limit` segir. Mælt 10.11.2026: `limit=10000` á charlize_knowledge
// skilaði 1000 af 2.168, svo „Minnið“ taldi innan við helming minnisins og sagði það án fyrirvara. `limit` í kallinu er
// því HEILDARÞAK (ekkert limit = allt) og síðurnar eru sóttar 1000 í senn með fastri röð, svo engin röð falli milli síðna.
const SIDA = 1000;
async function all(qs) {
  const m = /[?&]limit=(\d+)/.exec(qs);
  const thak = m ? parseInt(m[1], 10) : Infinity;
  let grunn = qs.replace(/([?&])limit=\d+&?/, '$1').replace(/[?&]$/, '');
  if (!/[?&]order=/.test(grunn)) grunn += '&order=id';
  const ut = [];
  while (ut.length < thak) {
    const n = Math.min(SIDA, thak - ut.length);
    const r = await P.sbGet(`${grunn}&limit=${n}&offset=${ut.length}`);
    if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()).slice(0, 200));
    const sida = await r.json();
    ut.push(...sida);
    if (sida.length < n) break;
  }
  return ut;
}
function tally(rows, key) { const o = {}; for (const r of rows) { const k = r[key] || '—'; o[k] = (o[k] || 0) + 1; } return Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1])); }

/* ── Flokkun biðstofunnar (07.11.2026) ────────────────────────────────────────────────────────
   Agnar: „gera fleiri flokka, eldra flokkur, nýtt, mikilvægast, eftir að svara póstum,
   kerfisspurningar." Röð með 488 kandídötum er ólesanleg; fimm flokkar gera hana að fimm
   lesanlegum bunkum. Flokkurinn er REIKNAÐUR úr efninu við hvert kall — ekki geymdur dálkur —
   svo hann fylgi orðalaginu og engin færsla festist í röngum flokki eftir á.
   Aðferðin var MÆLD á 488 kandídötum 07.11.2026. Fyrsta tilraunin flokkaði eingöngu eftir
   orðalagi og skildi 219 (45 %) eftir í „Annað“ — bunki sem er jafn ólesanlegur og röðin sjálf.
   Því ræður `topic`, sem framleiðandinn setur þegar, meginflokkuninni, og orðalagið lyftir
   aðeins því sem er aðkallandi upp í „Mikilvægast“. Þá verða bunkarnir níu og „Annað“ 28.
   Röðin skiptir máli: fyrsta regla sem passar ræður. */
const BRYNT = /kvört|kvart|vanskil|ógreidd|innheimt|lögfræ|slökkvilið|eldvarnaeftirlit|úttektarskyld|hætta á|öryggisatrið|tjón|bilun|virkar ekki|ónothæf/i;
const AF_TOPIC = { loford: 'postsvar', reikningar: 'peningar', tengilidir: 'tengilidir', thjonusta: 'thjonusta', adgengi: 'adgengi', vandamal: 'vandamal' };
function flokka(r) {
  if ((r.scope || '') !== 'kunni') return 'kerfi';
  if (BRYNT.test((r.fact || '') + ' ' + (r.detail || ''))) return 'mikilvaegast';
  return AF_TOPIC[r.topic] || 'annad';
}
// Aldursásinn er sjálfstæður: sama færsla er bæði í efnisflokki og í „nýtt“ eða „eldra“.
// Aldurinn er ATBURÐARINS (dagur póstsins), ekki skráningardagur póst-agentsins: hann grefur upp margra ára
// gamlan póst, svo „Nýtt (7 dagar)“ sagði 1.370 þegar atriðin voru 27 (mælt 16.11.2026).
function aldur(r) { return (Date.now() - new Date(r.atburdur || r.created_at).getTime()) < 7 * 864e5 ? 'nytt' : 'eldra'; }

// source_path „postur:<kt>:<id,id,…>“ → r.atburdur = dagur nýjasta póstsins. Náist það ekki gildir skráningardagur.
async function dagsetjaAtburdi(radir) {
  const ids = (r) => { const m = /^postur:[^:]*:([\d,\s]+)$/.exec(r.source_path || ''); return m ? m[1].split(',').map(Number).filter((n) => n > 0) : []; };
  const oll = [...new Set(radir.flatMap(ids))];
  const dags = new Map();
  try {
    for (let i = 0; i < oll.length; i += 200) {
      (await all(`email_digest?select=id,received_at&id=in.(${oll.slice(i, i + 200).join(',')})`)).forEach((e) => dags.set(e.id, e.received_at));
    }
  } catch (_) { return; }
  for (const r of radir) r.atburdur = ids(r).map((id) => dags.get(id)).filter(Boolean).sort().pop() || null;
}

async function stada() {
  const [kn, ib, skra, stadir, thj] = await Promise.all([
    all('charlize_knowledge?select=scope,status,agent,kennitala&limit=10000'),
    all('charlize_inbox?select=scope,agent&status=eq.pending&limit=10000'),
    all('customers_base?select=kennitala&kennitala=not.is.null'),
    all('fyrirtaeki?select=id,kennitala,er_i_thjonustu&deleted_at=is.null').catch(() => null),
    all('thjonusta?select=fyrirtaeki_id&i_thjonustu=eq.true').catch(() => null),
  ]);
  const active = kn.filter(r => r.status === 'active');
  const kunni = active.filter(r => r.scope === 'kunni');
  // „Kúnnaminni X / Y“: bæði talin yfir SAMA mengið, lögaðila (kt 4–7) í viðskiptavinaskránni. Áður (10.12.2026: „195 / 1285“)
  // taldi teljarinn líka kennitölur utan skrár og nefnarinn alla skrána með einstaklingum, sem fá aldrei kúnnaminni.
  const tolustafir = kt => String(kt || '').replace(/\D/g, '');
  const logadilar = new Set(skra.map(r => tolustafir(r.kennitala)).filter(kt => /^[4-7]\d{9}$/.test(kt)));
  const minniKt = new Set(kunni.map(r => tolustafir(r.kennitala)));
  const medMinni = new Set([...minniKt].filter(kt => logadilar.has(kt)));
  // 23.12.2026: um helmingur skrárinnar er ekki í þjónustu (gamlir og stakir kaupendur) og fær aldrei kúnnaminni. Þekjan sem segir
  // hvað er eftir er því líka talin yfir lögaðila með stað í þjónustu, í hvaða kerfi sem er. null = ómælt (lesturinn brást).
  let iThjonustu = null;
  if (stadir && thj) {
    const virkir = new Set(thj.map(t => t.fyrirtaeki_id));
    const kts = new Set(stadir.filter(f => f.er_i_thjonustu === true || virkir.has(f.id)).map(f => tolustafir(f.kennitala)).filter(kt => /^[4-7]\d{9}$/.test(kt)));
    iThjonustu = { felog: [...kts].filter(kt => minniKt.has(kt)).length, af: kts.size };
  }
  return P.json(200, {
    generated: new Date().toISOString(),
    knowledge: { active: active.length, superseded: kn.filter(r => r.status === 'superseded').length, wrong: kn.filter(r => r.status === 'wrong').length,
      per_scope: tally(active, 'scope'), per_agent: tally(active, 'agent') },
    inbox: { pending: ib.length, per_scope: tally(ib, 'scope'), per_agent: tally(ib, 'agent') },
    kunni: { faerslur: kunni.length, felog: medMinni.size, af: logadilar.size, i_thjonustu: iThjonustu },
  });
}

async function inbox(q) {
  const lim = Math.min(200, Math.max(1, parseInt(q.limit, 10) || 40));
  // Flokkurinn er reiknaður, ekki dálkur, svo PostgREST getur hvorki síað né talið hann: biðröðin
  // er sótt í heilu lagi (þak 2000) og flokkuð hér. Þannig eru teljararnir á flipunum réttir —
  // ekki „40 af þeim sem komust í þetta kall“, sem væri mælitæki sem lýgur.
  const rodin = await all('charlize_inbox?select=id,scope,topic,fact,detail,kennitala,agent,confidence,source_path,created_at,review_note&status=eq.pending&order=created_at.desc,id.desc&limit=2000');
  await dagsetjaAtburdi(rodin);
  rodin.forEach((r) => { r.flokkur = flokka(r); r.aldur = aldur(r); });
  // Hver sía telur aðeins innan HINNA síanna, svo talan á takkanum sé það sem smellurinn sýnir.
  const valin = (k) => (q[k] && ID_RE.test(q[k]) ? q[k] : '');
  const sia = (sleppa) => rodin.filter((r) => ['scope', 'agent', 'flokkur', 'aldur'].every((k) => k === sleppa || !valin(k) || r[k] === valin(k)));
  const allir = rodin.filter((r) => ['scope', 'agent'].every((k) => !valin(k) || r[k] === valin(k)));
  const valdir = sia(null);
  // Færsla sem ber review_note (snert áður) efst, svo nýjasta fyrst — sama röð og áður.
  valdir.sort((a, b) => (b.review_note ? 1 : 0) - (a.review_note ? 1 : 0) || String(b.created_at).localeCompare(String(a.created_at)) || b.id - a.id);
  return P.json(200, {
    rows: valdir.slice(0, lim),
    pending: valdir.length,
    alls: allir.length,
    per_flokkur: tally(sia('flokkur'), 'flokkur'),
    per_aldur: tally(sia('aldur'), 'aldur'),
    per_scope: tally(sia('scope'), 'scope'),
  });
}

async function skrifa(event) {
  const origin = String((event.headers && (event.headers.origin || event.headers.Origin)) || '');
  if (origin && !ORIGIN_OK.test(origin) && !LOCAL_OK.test(origin)) return P.json(403, { error: 'Skrif aðeins leyfð frá brunaholf.netlify.app' });
  let b; try { b = JSON.parse(event.body || '{}'); } catch { return P.json(400, { error: 'Invalid JSON' }); }
  const id = Number(b.id);
  if (!Number.isInteger(id) || id <= 0) return P.json(400, { error: 'id vantar' });
  const by = String(b.by_who || 'jarvis.html').slice(0, 60);
  const t0 = Date.now();
  if (b.action === 'samthykkja') {
    const r = await P.sbPost('rpc/charlize_approve', { inbox_id: id });
    const txt = await r.text();
    if (!r.ok) {
      await P.log({ agent: 'jarvis', action: 'charlize_samthykkja', target: String(id), status: 'villa', output: txt.slice(0, 300), by_who: by });
      return P.json(409, { error: 'charlize_approve: ' + txt.slice(0, 200) });
    }
    const kid = Number(txt) || null;
    await P.log({ agent: 'jarvis', action: 'charlize_samthykkja', target: String(id), output: { knowledge_id: kid }, duration_ms: Date.now() - t0, by_who: by });
    return P.json(200, { ok: true, knowledge_id: kid });
  }
  if (b.action === 'hafna') {
    const note = b.note ? String(b.note).slice(0, 500) : null;
    const r = await P.sbPatch(`charlize_inbox?id=eq.${id}&status=eq.pending`, { status: 'rejected', review_note: note });
    if (!r.ok) return P.json(502, { error: 'hafna: ' + r.status + ' ' + (await r.text()).slice(0, 200) });
    const rows = await r.json().catch(() => []);
    if (!rows.length) return P.json(409, { error: 'Færslan er ekki til eða ekki pending' });
    await P.log({ agent: 'jarvis', action: 'charlize_hafna', target: String(id), output: { note }, duration_ms: Date.now() - t0, by_who: by, status: 'hafnad' });
    return P.json(200, { ok: true });
  }
  return P.json(400, { error: 'Óþekkt aðgerð (samthykkja | hafna)' });
}

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'charlize-stada' }); }
