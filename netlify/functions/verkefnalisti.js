// verkefnalisti.js — backend fyrir Brunahólf verkefnalista (Claude task board).
// GET  /api/verkefnalisti                 → { tasks:[…] }
// POST /api/verkefnalisti { action:'add', title, description?, request_image_b64? }
//                                            → adds a new beidni
// POST /api/verkefnalisti { action:'update', id, status?, claude_notes?,
//                            result_image_b64?, request_image_b64? }
//                                            → updates an existing row
// POST /api/verkefnalisti { action:'delete', id }
// POST /api/verkefnalisti { action:'hefja', id, vefur? } | { action:'haetta', id } | { action:'samthykkja_vakt', id }
//     → Verkefnavaktin. AÐEINS innskráður stjórnandi (kaka hub_user) — sjá _vakt.js.
//
// Service-role only (writes RLS-protected rows). Screenshots upload to the
// public `verkefnalisti` bucket; URLs are saved on the row.

const VAKT = require('./_vakt');
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = 'verkefnalisti';
const MAX_IMG_BYTES = 8 * 1024 * 1024;   // 8 MB per screenshot — generous
// Vefur (29.10.2026, verk 809627e5): dálkurinn `vefur` kemur með sql/2026-10-29_verkefnalisti_vefur.sql.
// Tekinn með í add/update AÐEINS ef kallandi sendir hann — svo ekkert breytist meðan migration er ókeyrð.
const VEFIR = ['brunaholf', 'slokkvitaeki', 'sameiginlegt'];

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const json = (status, body) => ({
  statusCode: status,
  headers: { 'Content-Type': 'application/json', ...corsHeaders },
  body: JSON.stringify(body),
});

async function sb(path, init = {}) {
  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    ...(init.headers || {}),
  };
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers });
}

// Talning REIKNUÐ Í SQL: HEAD + `count=exact` skilar aðeins „Content-Range: */395",
// engum röðum — og sker aldrei við 1000 eins og raðalestur gerir.
// null = talningin brást (aldrei 0 sem staðreynd).
async function telja(path) {
  try {
    const r = await sb(path, { method: 'HEAD', headers: { Prefer: 'count=exact' } });
    if (!r.ok) return null;
    const n = parseInt(String(r.headers.get('content-range') || '').split('/')[1], 10);
    return Number.isFinite(n) ? n : null;
  } catch (_) { return null; }
}

// Allar raðir fyrirspurnar, síða fyrir síðu. Bregðist ein síða er VILLA betri en hálfur listi sem lítur út fyrir að vera heill.
async function lesaOll(path, sida = 500) {
  const ut = [];
  for (let fra = 0; ; fra += sida) {
    const r = await sb(path, { headers: { Range: `${fra}-${fra + sida - 1}`, 'Range-Unit': 'items' } });
    if (!r.ok) throw new Error('verkefnalisti: las ekki síðu frá ' + fra + ' (' + r.status + ')');
    const radir = await r.json();
    ut.push(...radir);
    if (radir.length < sida) return ut;
  }
}

function decodeImageB64(b64) {
  if (!b64) return null;
  let s = String(b64);
  const m = s.match(/^data:(image\/(png|jpeg|jpg|webp|gif));base64,(.+)$/i);
  let mime = 'image/png';
  if (m) { mime = m[1].toLowerCase(); s = m[3]; }
  const buf = Buffer.from(s, 'base64');
  if (buf.length === 0) return null;
  if (buf.length > MAX_IMG_BYTES) throw new Error('Screenshot too large (max 8 MB)');
  const ext = mime.split('/')[1].replace('jpeg', 'jpg');
  return { buf, mime, ext };
}

async function uploadImage(b64, prefix) {
  const dec = decodeImageB64(b64);
  if (!dec) return null;
  const key = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${dec.ext}`;
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${key}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': dec.mime,
      'x-upsert': 'true',
    },
    body: dec.buf,
  });
  if (!r.ok) {
    const err = await r.text();
    throw new Error(`Storage upload ${r.status}: ${err.slice(0, 160)}`);
  }
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${key}`;
}

// Margar skjámyndir í einu (2026-07-09): hlaðið upp í röð, skilar url-fylki.
async function uploadImages(arr, prefix) {
  const urls = [];
  for (const b64 of (arr || [])) {
    const u = await uploadImage(b64, prefix);
    if (u) urls.push(u);
  }
  return urls;
}

// ── Verkefnavaktin (10.12.2026) — samþykkið og birtingin ─────────────────────────────────────────────────────────
async function lesaEitt(path) {
  const r = await sb(path);
  if (!r.ok) throw new Error('lestur ' + r.status + ': ' + (await r.text()).slice(0, 160));
  return (await r.json())[0] || null;
}
async function skrifaRod(path, patch) {
  const r = await sb(path, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) });
  if (!r.ok) throw new Error('skrif ' + r.status + ': ' + (await r.text()).slice(0, 160));
  return (await r.json())[0] || null;
}

async function vaktAdgerd(event, action, body) {
  const h = await require('./_vord').hver(event);
  if (h.villa) return json(h.villa, h.villa === 401
    ? { error: 'Innskráningu vantar', innskraning: true }
    : { error: 'Næ ekki að staðfesta innskráninguna — reyndu aftur' });
  if (!h.stjornandi) return json(403, { error: 'Aðeins stjórnandi getur ræst vaktina' });

  const id = String(body.id || '').trim();
  if (!VAKT.UUID_RE.test(id)) return json(400, { error: 'id vantar' });
  const t = await lesaEitt(`verkefnalisti?id=eq.${id}&select=id,title,description,feedback,vefur,status,assigned_agent,request_image_url,request_image_urls,vakt&limit=1`);
  if (!t) return json(404, { error: 'Verkið fannst ekki' });
  const nu = new Date().toISOString();

  if (action === 'hefja') {
    if (t.status === 'klarad' || t.status === 'sleppt') return json(409, { error: 'Verkið er lokað — opnaðu það aftur fyrst' });
    if (t.status === 'i_vinnu' && t.assigned_agent === 'vakt' && t.vakt) return json(409, { error: 'Vaktin er þegar að vinna verkið' });
    const vefur = VAKT.VAKT_VEFIR.includes(body.vefur) ? body.vefur : t.vefur;
    if (!VAKT.VAKT_VEFIR.includes(vefur)) return json(400, { error: 'Veldu vef', veljaVef: true });
    const vakt = { hash: VAKT.efnisHash({ ...t, vefur }), af: h.nafn, at: nu };
    const task = await skrifaRod(`verkefnalisti?id=eq.${id}`, { status: 'beidni', assigned_agent: 'vakt', vefur, vakt });
    return json(200, { ok: true, task });
  }

  if (action === 'haetta') {
    if (t.status !== 'beidni') return json(409, { error: 'Vaktin er þegar byrjuð eða búin' });
    const task = await skrifaRod(`verkefnalisti?id=eq.${id}&status=eq.beidni`, { vakt: null, assigned_agent: null });
    if (!task) return json(409, { error: 'Vaktin er þegar byrjuð' });
    return json(200, { ok: true, task });
  }

  // samthykkja_vakt: „✓ Samþykkja og birta" — verkefna-sameina.js sameinar greinina og birtir.
  if (t.status !== 'i_yfirferd' || !t.vakt || !VAKT.GREIN_RE.test(String(t.vakt.grein || ''))) {
    return json(409, { error: 'Ekkert frá vaktinni bíður birtingar á þessu verki' });
  }
  const igangi = await lesaEitt(`automation_triggers?select=id&workflow=eq.verkefna-sameina&gogn->>verk_id=eq.${id}&status=in.(bida,pending,running)&limit=1`);
  if (igangi) return json(200, { ok: true, thegar: true });
  const task = await skrifaRod(`verkefnalisti?id=eq.${id}`, { vakt: { ...t.vakt, sameina: { af: h.nafn, at: nu, grein: t.vakt.grein } } });
  const afg = await lesaEitt(`afgreidsla?select=id&lykill=eq.${encodeURIComponent('sameina:' + id)}&limit=1`);
  const r = await sb('automation_triggers', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({
    workflow: 'verkefna-sameina', status: 'bida', requested_by: ('verkefnalisti:' + h.nafn).slice(0, 120),
    gogn: { verk_id: id, grein: t.vakt.grein, vefur: t.vefur, afgreidsla_id: afg ? afg.id : null },
  }) });
  if (!r.ok) return json(502, { error: 'Náði ekki að setja birtinguna í gang (' + r.status + ')' });
  // Sama verk á ekki að bíða áfram á Þjónustuborðinu.
  if (afg) await skrifaRod(`afgreidsla?id=eq.${afg.id}&stada=eq.tilbuid`, { stada: 'framkvaemt', framkvaemt_at: nu, framkvaemt_af: h.nafn }).catch(() => {});
  return json(200, { ok: true, task });
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: corsHeaders, body: '' };
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env vars missing' });

  try {
    if (event.httpMethod === 'GET') {
      const q = event.queryStringParameters || {};

      // ?tolur=1 — AÐEINS talning. Fyrir Jarvis og önnur yfirlit sem sýna þrjár
      // tölur og þurfa aldrei lýsingarnar.
      //
      // Af hverju (09.09.2026): fulla svarið er ~982 KB og tekur 2,5 s af því
      // `select=*` dregur description, claude_notes, feedback og myndaslóðir fyrir
      // 500 raðir. Jarvis sótti það á fimm mínútna fresti til að birta „383 verk".
      // Agnar var að eyða ~10$ á dag í Netlify og hubburinn hafði krassað tvisvar.
      // Þessi hamur sækir tvo örsmáa dálka og skilar innan við 1 KB.
      //
      // 10.09.2026: talningin sjálf fer nú fram Í SQL. Fyrri útgáfan las
      // `limit=2000` og taldi í JS — en PostgREST sker ÞÖGULT við 1000 raðir og
      // skilar samt HTTP 200, svo „alls" hefði staðnæmst við 1000 án viðvörunar
      // um leið og listinn færi yfir það (395 raðir í dag). HEAD + count=exact
      // skilar aðeins hausnum, engum röðum, og sker aldrei.
      if (q.tolur) {
        const STODUR = ['beidni', 'i_vinnu', 'i_yfirferd', 'klarad', 'sleppt'];
        const [alls, ...perStodu] = await Promise.all([
          telja('verkefnalisti?select=id'),
          ...STODUR.map((s) => telja('verkefnalisti?select=id&status=eq.' + s)),
        ]);
        if (alls == null || perStodu.some((n) => n == null)) {
          return json(502, { error: 'talning mistókst' });
        }
        const eftirStodu = {};
        STODUR.forEach((s, i) => { if (perStodu[i]) eftirStodu[s] = perStodu[i]; });
        // Staða utan listans (t.d. NULL eða eldra heiti) má ekki hverfa úr heildinni.
        const thekkt = perStodu.reduce((a, n) => a + n, 0);
        if (alls > thekkt) eftirStodu.annad = alls - thekkt;

        // Sundurliðun beiðna eftir flokki/merki: aðeins beidni-raðir, tveir örsmáir
        // dálkar, BLAÐSÍÐUFLETT svo 1000-raða þakið bíti aldrei.
        const eftirFlokki = {}, eftirMerki = {};
        for (let fra = 0; ; fra += 1000) {
          const r = await sb('verkefnalisti?select=flag,category&status=eq.beidni&order=id.asc',
            { headers: { Range: `${fra}-${fra + 999}`, 'Range-Unit': 'items' } });
          if (!r.ok) return json(r.status, { error: await r.text() });
          const sida = await r.json();
          for (const t of sida) {
            eftirFlokki[t.category || 'allt'] = (eftirFlokki[t.category || 'allt'] || 0) + 1;
            eftirMerki[t.flag || 0] = (eftirMerki[t.flag || 0] || 0) + 1;
          }
          if (sida.length < 1000) break;
        }
        return json(200, {
          alls,
          eftir_stodu: eftirStodu,
          opin: (eftirStodu.beidni || 0) + (eftirStodu.i_vinnu || 0) + (eftirStodu.i_yfirferd || 0),
          beidni_eftir_flokki: eftirFlokki,
          beidni_eftir_merki: eftirMerki,
        });
      }

      // ?stimpill=1 — fjöldi og nýjasta breyting, ein smá röð. Opin síða spyr um þetta á 45 s fresti og sækir listann
      // (1,7 MB) aðeins þegar eitthvað breyttist (25.12.2026).
      if (q.stimpill) {
        const r = await sb('verkefnalisti?select=updated_at&order=updated_at.desc.nullslast&limit=1', { headers: { Prefer: 'count=exact' } });
        if (!r.ok) return json(r.status, { error: await r.text() });
        const n = String(r.headers.get('content-range') || '').split('/')[1] || '?';
        return json(200, { stimpill: n + '|' + (((await r.json())[0] || {}).updated_at || '') });
      }

      // Röðun: staða → forgangs-merki (rautt=3 efst) → handvirk röð (priority) → nýjast.
      // Liturinn er þannig aðal-forgangurinn; drag fínstillir innan sama litar.
      //
      // ?slim=1 — borðið sjálft án þungu textadálkanna (description, claude_notes,
      // feedback, myndir). Notað þegar aðeins þarf að teikna listann.
      const dalkar = q.slim
        ? 'id,title,status,category,flag,priority,assigned_agent,vakt,created_at,updated_at,completed_at'
        : '*';
      // BLAÐSÍÐUFLETT (25.12.2026): hér stóð limit=500. Listinn var orðinn 727 verk, svo öll „sleppt" og elstu
      // kláruðu verkin hurfu þegjandi úr listanum og leitinni. id í lok röðunar: annars gæti röð lent á tveimur síðum.
      // ?an_sleppt=1: borðið sýnir aldrei slepptu verkin, svo það sækir þau ekki heldur.
      const tasks = await lesaOll('verkefnalisti?select=' + dalkar + (q.an_sleppt ? '&status=neq.sleppt' : '') +
        '&order=status.asc,flag.desc,priority.desc,created_at.desc,id.asc');
      return json(200, { tasks });
    }

    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

    let body;
    try { body = JSON.parse(event.body || '{}'); }
    catch (_) { return json(400, { error: 'Ógilt JSON í body' }); }
    const action = body.action;

    if (action === 'hefja' || action === 'haetta' || action === 'samthykkja_vakt') return await vaktAdgerd(event, action, body);

    if (action === 'add') {
      const title = String(body.title || '').trim();
      if (!title) return json(400, { error: 'title vantar' });
      // request_images_b64 (fylki) er nýja sniðið; staka request_image_b64
      // heldur áfram að virka (t.d. eldri köll frá Claude).
      const b64s = Array.isArray(body.request_images_b64) ? body.request_images_b64
                 : (body.request_image_b64 ? [body.request_image_b64] : []);
      let reqUrls = [];
      try { reqUrls = await uploadImages(b64s, 'request'); }
      catch (e) { return json(400, { error: e.message }); }
      const row = {
        title,
        description: body.description ? String(body.description).trim() : null,
        request_image_url: reqUrls[0] || null,
        request_image_urls: reqUrls.length ? reqUrls : null,
        status: 'beidni',
        priority: Number.isFinite(body.priority) ? body.priority : 1,
        category: body.category ? String(body.category).trim() : 'allt',
      };
      if (VEFIR.includes(body.vefur)) row.vefur = body.vefur;
      const r = await sb('verkefnalisti', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(row),
      });
      if (!r.ok) return json(r.status, { error: await r.text() });
      const [created] = await r.json();
      return json(200, { ok: true, task: created });
    }

    if (action === 'update') {
      const id = String(body.id || '').trim();
      if (!id) return json(400, { error: 'id vantar' });
      const patch = { updated_at: new Date().toISOString() };
      if (body.status) {
        const ok = ['beidni', 'i_vinnu', 'i_yfirferd', 'klarad', 'sleppt'];
        if (!ok.includes(body.status)) return json(400, { error: 'ógild staða' });
        patch.status = body.status;
        if (body.status === 'klarad') patch.completed_at = new Date().toISOString();
        // Opnað aftur, sleppt eða klárað: gamla samþykkið til vaktarinnar má ekki lifa (annars tæki hún verkið aftur).
        if (body.status === 'beidni' || body.status === 'sleppt' || body.status === 'klarad') patch.vakt = null;
      }
      if (typeof body.title === 'string') patch.title = body.title.trim();
      if (typeof body.description === 'string') patch.description = body.description.trim();
      if (typeof body.claude_notes === 'string') patch.claude_notes = body.claude_notes.trim();
      // Athugasemd frá Agnari (t.d. við „↶ Aftur í vinnu" úr yfirferð) — BÆTIST
      // við með tímastimpli svo eldri athugasemdir glatist ekki; agentinn les
      // feedback-dálkinn þegar verkið kemur aftur í vinnu.
      if (typeof body.feedback === 'string' && body.feedback.trim()) {
        const cur = await sb(`verkefnalisti?id=eq.${encodeURIComponent(id)}&select=feedback`);
        const [row0] = cur.ok ? await cur.json() : [];
        const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
        const line = '[' + stamp + '] ' + body.feedback.trim();
        patch.feedback = (row0 && row0.feedback ? row0.feedback + '\n' : '') + line;
      }
      if (typeof body.priority === 'number') patch.priority = body.priority;
      // forgangs-merki: 0=grátt 1=grænt 2=gult 3=rautt (hringrás í UI)
      if (typeof body.flag === 'number') patch.flag = ((body.flag % 4) + 4) % 4;
      if (typeof body.category === 'string') patch.category = body.category.trim();
      if (VEFIR.includes(body.vefur)) patch.vefur = body.vefur;
      if (typeof body.assigned_agent === 'string') patch.assigned_agent = body.assigned_agent.trim();
      try {
        if (body.result_image_b64) {
          patch.result_image_url = await uploadImage(body.result_image_b64, 'result');
        }
        if (body.request_image_b64) {
          patch.request_image_url = await uploadImage(body.request_image_b64, 'request');
        }
        // Ritill: beint sett mynd-fylki (fjarlæging) og/eða nýjum myndum bætt við.
        let urls = null;
        if (Array.isArray(body.request_image_urls)) {
          urls = body.request_image_urls.map(String).filter(Boolean);
        }
        if (Array.isArray(body.add_request_images_b64) && body.add_request_images_b64.length) {
          if (urls === null) {
            const cur = await sb(`verkefnalisti?id=eq.${encodeURIComponent(id)}&select=request_image_url,request_image_urls`);
            const [row0] = cur.ok ? await cur.json() : [];
            urls = Array.isArray(row0 && row0.request_image_urls) ? row0.request_image_urls.slice()
                 : (row0 && row0.request_image_url ? [row0.request_image_url] : []);
          }
          urls = urls.concat(await uploadImages(body.add_request_images_b64, 'request'));
        }
        if (urls !== null) {
          patch.request_image_urls = urls.length ? urls : null;
          patch.request_image_url = urls[0] || null;   // eldri lesarar nota stöku slóðina
        }
      } catch (e) { return json(400, { error: e.message }); }
      const r = await sb(`verkefnalisti?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(patch),
      });
      if (!r.ok) return json(r.status, { error: await r.text() });
      const [updated] = await r.json();
      return json(200, { ok: true, task: updated });
    }

    if (action === 'delete') {
      const id = String(body.id || '').trim();
      if (!id) return json(400, { error: 'id vantar' });
      const r = await sb(`verkefnalisti?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!r.ok) return json(r.status, { error: await r.text() });
      return json(200, { ok: true });
    }

    if (action === 'reorder') {
      // Body: { ids: ["uuid1","uuid2",…] } in the new top-to-bottom order.
      // We rewrite priorities so the first id in the list ranks highest. Use
      // descending integers (N, N-1, …, 1) so a future insert with priority=1
      // lands at the bottom unless the user reorders it.
      const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
      if (!ids.length) return json(400, { error: 'ids vantar' });
      const N = ids.length;
      const updates = ids.map((id, i) => ({ id, priority: N - i, updated_at: new Date().toISOString() }));
      // PostgREST batch-upsert via POST with merge-duplicates
      const r = await sb('verkefnalisti?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(updates),
      });
      if (!r.ok) return json(r.status, { error: await r.text() });
      return json(200, { ok: true, reordered: ids.length });
    }

    return json(400, { error: 'unknown action' });
  } catch (e) {
    return json(500, { error: String(e.message || e) });
  }
};

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'verkefnalisti' }); }
