// kostnadur-sync-background.js — viðhengi úr pósti eldklar@eldklar.is → tafla `kostnadur` (27.09.2026, Agnar:
// „síða í Slökkvitæki sem les viðhengin úr póstinum sjálfkrafa og flokkar þau … sumt eru reikningar á
// verkstæðið, sumt á verk … sækja allt síðasta mánuðinn frá eldklar@eldklar.is").
//
//   GET/POST /.netlify/functions/kostnadur-sync-background?days=31[&max=80]
//
// Bakgrunnsfall (Netlify: nafnið endar á -background → 202 strax, keyrir allt að 15 mín).
// Staðan er skrifuð í app_kv['kostnadur_sync'] svo síðan geti sýnt hana.
//
// Skref fyrir hvert skeyti:
//   1. Gmail (format=full — `format=metadata` sem gmail-ingest notar skilar EKKI hlutatrénu, þess vegna
//      stendur has_attachment=false á nær öllum eldklar-póstum í email_digest).
//   2. Hvert viðhengi (PDF, mynd, CSV) er sótt, vistað í lokaða bucketinn `kostnadur` og lesið af Claude
//      með skema-þvinguðu JSON (output_config.format). Undirskriftarmyndir og smámyndir eru hunsaðar.
//   3. Ný röð í `kostnadur` — AÐEINS ef hún er ekki til (ignore-duplicates): endurkeyrsla yfirskrifar
//      aldrei tengingar/flokkun sem gerð var á síðunni.
// Eigin sendingar (from:eldklar@eldklar.is) eru útilokaðar í Gmail-fyrirspurninni: það eru sölureikningar
// OKKAR, ekki kostnaður. Framsendingar frá brunaholf@ koma með.

const { freshAccessTokenFor } = require('./_google');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANTHROPIC = process.env.ANTHROPIC_API_KEY || '';
const ACCOUNT = 'eldklar@eldklar.is';
const BUCKET = 'kostnadur';
const TIMA_HAMARK_MS = 13 * 60 * 1000;   // skilur eftir svigrúm innan 15 mín hámarks Netlify
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

const sbH = (extra) => Object.assign({ apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }, extra || {});
async function sb(path, opt) {
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, Object.assign({}, opt, { headers: sbH(Object.assign({ 'content-type': 'application/json' }, (opt && opt.headers) || {})) }));
  if (!r.ok) throw new Error('Supabase ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
async function stada(value) {
  try {
    await sb('app_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: 'kostnadur_sync', value, updated_at: new Date().toISOString() }) });
  } catch (_) {}
}

// ── Gmail ────────────────────────────────────────────────────────────────────
// 28.09.2026: 3 mánaða söfnun rakst á „Units per minute per user" (403/429) — 20–40 skeyti féllu í hverri
// keyrslu og þurfti að keyra aftur og aftur. Kvótinn er á mínútu, svo beðið er og reynt aftur (15 s, 30 s, 45 s)
// í stað þess að sleppa skeytinu. Aðrar villur falla strax eins og áður.
const bida = (ms) => new Promise((res) => setTimeout(res, ms));
async function gget(token, path) {
  for (let tilraun = 0; ; tilraun++) {
    const r = await fetch(GMAIL + path, { headers: { Authorization: 'Bearer ' + token } });
    if (r.ok) return r.json();
    const texti = (await r.text()).slice(0, 400);
    const kvoti = r.status === 429 || (r.status === 403 && /quota|rate ?limit/i.test(texti));
    if (kvoti && tilraun < 3) { await bida(15000 * (tilraun + 1)); continue; }
    throw new Error('Gmail ' + r.status + ' ' + texti.slice(0, 200));
  }
}
async function listaSkeyti(token, days) {
  const q = encodeURIComponent('has:attachment newer_than:' + days + 'd -from:' + ACCOUNT);
  const ids = [];
  let pageToken = '';
  do {
    const j = await gget(token, '/messages?maxResults=100&q=' + q + (pageToken ? '&pageToken=' + pageToken : ''));
    (j.messages || []).forEach((m) => ids.push(m.id));
    pageToken = j.nextPageToken || '';
  } while (pageToken && ids.length < 1000);
  return ids;
}
const haus = (payload, nafn) => {
  const h = ((payload && payload.headers) || []).find((x) => String(x.name).toLowerCase() === nafn.toLowerCase());
  return h ? h.value : '';
};
function parseFra(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { nafn: m[1].trim() || null, email: m[2].trim().toLowerCase() };
  return { nafn: null, email: s.includes('@') ? s.toLowerCase() : null };
}
// Viðhengi sem skipta máli: PDF, myndir (nema smámyndir/undirskriftir) og CSV (t.d. Teya-útdrættir).
function vidhengi(payload) {
  const out = [];
  let nr = 0;
  (function walk(p) {
    if (!p) return;
    const fn = (p.filename || '').trim();
    if (fn && p.body && p.body.attachmentId) {
      nr++;
      const mime = String(p.mimeType || '').toLowerCase();
      const staerd = +(p.body.size || 0);
      const cid = (p.headers || []).some((h) => String(h.name).toLowerCase() === 'content-id');
      const pdf = mime === 'application/pdf' || /\.pdf$/i.test(fn);
      const mynd = /^image\/(jpeg|jpg|png|webp)$/.test(mime);
      const csv = mime === 'text/csv' || /\.csv$/i.test(fn);
      const smamynd = mynd && (staerd < 25000 || (cid && staerd < 120000));   // lógó og undirskriftir
      if ((pdf || mynd || csv) && !smamynd && staerd < 20 * 1024 * 1024) {
        out.push({ key: nr + ':' + fn, fn, mime: pdf ? 'application/pdf' : csv ? 'text/csv' : mime, staerd, attId: p.body.attachmentId });
      }
    }
    (p.parts || []).forEach(walk);
  })(payload);
  return out;
}
async function saekjaVidhengi(token, msgId, attId) {
  const j = await gget(token, '/messages/' + msgId + '/attachments/' + attId);
  return Buffer.from(String(j.data || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}
async function vista(pathName, buf, mime) {
  const r = await fetch(SUPABASE_URL + '/storage/v1/object/' + BUCKET + '/' + pathName, {
    method: 'POST', headers: sbH({ 'content-type': mime, 'x-upsert': 'true' }), body: buf,
  });
  if (!r.ok) throw new Error('Storage ' + r.status + ' ' + (await r.text()).slice(0, 200));
}

// ── Claude ───────────────────────────────────────────────────────────────────
// 02.12.2026: lesturinn sjálfur (snið, kerfisboð, kall) er í _kostnadur-lesa.js — sami lestur og
// bok-lesa-background.js notar fyrir hin pósthólfin og Drive, svo skjal lesist eins hvaðan sem það kemur.
const L = require('./_kostnadur-lesa');
const MODEL = L.MODEL;
const lesa = (att, buf, efni, fra) => L.lesa(att, buf, 'Efnislína póstsins: ' + (efni || '') + '\nSendandi: ' + (fra || ''));
const VISB = L.visbendingUr(ACCOUNT, '');

exports.handler = async (event) => {
  const p = (event && event.queryStringParameters) || {};
  const days = Math.min(Math.max(parseInt(p.days || '31', 10) || 31, 1), 400);
  const max = Math.min(Math.max(parseInt(p.max || '80', 10) || 80, 1), 300);
  const t0 = Date.now();
  const s = { byrjad: new Date().toISOString(), days, skeyti: 0, vidhengi: 0, nyjar: 0, thegar: 0, villur: [], lokid: null, a_ferd: true };
  if (!SUPABASE_URL || !SUPABASE_KEY) return;
  if (!ANTHROPIC) { s.villur.push('ANTHROPIC_API_KEY vantar í Netlify'); s.a_ferd = false; s.lokid = new Date().toISOString(); await stada(s); return; }
  await stada(s);

  // ── ENDURLESTUR Á MISHEPPNUÐUM LESTRI (30.09.2026) ────────────────────────
  // Agnar: „upphæðin kemur allavega ekki inn hjá öryggismiðstöðinni."
  // Lesturinn féll á `Claude 400: Your credit balance is too low` — 13 skjöl,
  // þar á meðal 9 alvöru reikningar: Öryggismiðstöðin 1027503, Sölureikningur
  // S-034796, Reikningur-0000002..7.
  //
  // EN VERRA: innsetningin neðar notar `resolution=ignore-duplicates`, svo röð
  // sem ER komin er ALDREI snert aftur. Skjöl sem féllu á inneign hefðu því
  // staðið föst að eilífu — líka eftir að fyllt væri á. Þessi umferð tekur
  // raðir sem bera ai_villa og les þær upp á nýtt.
  //
  // VÖRN: AÐEINS raðir þar sem breytt_af IS NULL — enginn hefur snert þær
  // handvirkt. Flokkur, tenging á verk og nótur sem einhver skráði eru því
  // aldrei yfirskrifaðar, og PATCH snertir eingöngu AI-reitina.
  try {
    const endurMax = Math.min(Math.max(parseInt(p.endur || '20', 10) || 20, 0), 100);
    if (endurMax > 0) {
      const rr = await sb('kostnadur?select=id,storage_path,skra_nafn,mime,efni,sendandi,sendandi_email,ai_villa&ai_villa=not.is.null&breytt_af=is.null&order=id.desc&limit=' + endurMax);
      // 02.12.2026: sb() skilar þáttuðu JSON, ekki Response — `rr.ok` var alltaf undefined og
      // endurlesturinn las því ALDREI neitt (raðir með ai_villa stóðu fastar).
      const radir = Array.isArray(rr) ? rr : [];
      s.endurlesid = 0; s.endur_mistokst = 0;
      for (const rad of radir) {
        if (Date.now() - t0 > TIMA_HAMARK_MS) break;
        if (!rad.storage_path) continue;
        if (L.erVaranlegVilla(rad.ai_villa)) continue;   // föst skráarvilla — ekki reyna aftur, villan situr á röðinni
        try {
          const dl = await fetch(SUPABASE_URL + '/storage/v1/object/' + BUCKET + '/' + rad.storage_path, { headers: sbH() });
          if (!dl.ok) throw new Error('Storage ' + dl.status);
          let buf = Buffer.from(await dl.arrayBuffer());
          const undir = L.undirbuaSkjal({ fn: rad.skra_nafn, mime: rad.mime }, buf);
          if (undir.villa) throw L.varanlegVilla(undir.villa);
          buf = undir.buf;
          const ai = await lesa({ fn: rad.skra_nafn, mime: undir.mime }, buf, rad.efni || '', (rad.sendandi || '') + ' <' + (rad.sendandi_email || '') + '>');
          const patch = Object.assign(L.radUrAi(ai), { ai: { model: MODEL, lesid: new Date().toISOString(), endurlesid: true }, ai_villa: null, felag: L.felagUr(ai, VISB) });
          if (L.erHunsad(ai)) patch.stada = 'hunsad';
          await sb('kostnadur?id=eq.' + rad.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) });
          s.endurlesid++;
        } catch (e) {
          s.endur_mistokst++;
          // Villan er skráð AFTUR svo næsta keyrsla reyni áfram — hún hverfur ekki þegjandi.
          await sb('kostnadur?id=eq.' + rad.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ai_villa: L.villaTexti(e) }) });
        }
      }
      if (s.endurlesid || s.endur_mistokst) await stada(s);
    }
  } catch (e) { s.villur.push('endurlestur: ' + String(e.message || e).slice(0, 200)); }

  try {
    const token = await freshAccessTokenFor(ACCOUNT);
    const ids = await listaSkeyti(token, days);
    s.skeyti = ids.length;
    // Það sem er þegar lesið — sótt í einu lagi og borið saman við skeytin.
    const til = new Set();
    for (let i = 0; i < ids.length; i += 150) {
      const hluti = ids.slice(i, i + 150).map((x) => '"' + x + '"').join(',');
      const rows = await sb('kostnadur?select=message_id,attachment_key&message_id=in.(' + hluti + ')');
      (rows || []).forEach((r) => til.add(r.message_id + '|' + r.attachment_key));
    }
    let unnid = 0;
    for (const id of ids) {
      if (Date.now() - t0 > TIMA_HAMARK_MS || unnid >= max) { s.villur.push('Hámarki náð í þessari keyrslu — keyrðu aftur til að klára'); break; }
      let msg;
      try { msg = await gget(token, '/messages/' + id + '?format=full'); }
      catch (e) { s.villur.push(id + ': ' + e.message); continue; }
      const efni = haus(msg.payload, 'Subject');
      const fra = parseFra(haus(msg.payload, 'From'));
      const mottekid = msg.internalDate ? new Date(+msg.internalDate).toISOString() : null;
      for (const att of vidhengi(msg.payload)) {
        s.vidhengi++;
        if (til.has(id + '|' + att.key)) { s.thegar++; continue; }
        if (Date.now() - t0 > TIMA_HAMARK_MS || unnid >= max) break;
        unnid++;
        const row = {
          account: ACCOUNT, message_id: id, attachment_key: att.key, skra_nafn: att.fn, mime: att.mime, staerd: att.staerd,
          sendandi: fra.nafn, sendandi_email: fra.email, efni, mottekid_at: mottekid,
        };
        try {
          let buf = await saekjaVidhengi(token, id, att.attId);
          const undir = L.undirbuaSkjal(att, buf);
          if (!undir.villa) { buf = undir.buf; row.mime = undir.mime; row.staerd = buf.length; }
          const pathName = id + '/' + att.key.replace(/[^\w.\-]+/g, '_');
          await vista(pathName, buf, row.mime);
          row.storage_path = pathName;
          try {
            if (undir.villa) throw L.varanlegVilla(undir.villa);
            const ai = await lesa({ fn: att.fn, mime: row.mime }, buf, efni, (fra.nafn || '') + ' <' + (fra.email || '') + '>');
            Object.assign(row, L.radUrAi(ai), { ai: { model: MODEL, lesid: new Date().toISOString() }, felag: L.felagUr(ai, VISB) });
            if (L.erHunsad(ai)) row.stada = 'hunsad';
          } catch (e) { row.ai_villa = L.villaTexti(e); }
          await sb('kostnadur?on_conflict=message_id,attachment_key', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(row) });
          s.nyjar++;
        } catch (e) { s.villur.push((att.fn || id) + ': ' + String(e.message || e).slice(0, 200)); }
        if (s.nyjar % 5 === 0) await stada(s);
      }
    }
  } catch (e) {
    s.villur.push(String(e.message || e).slice(0, 300));
  }
  s.villur = s.villur.slice(0, 40);
  s.a_ferd = false;
  s.lokid = new Date().toISOString();
  await stada(s);
};

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'kostnadur-sync-background' }); }
