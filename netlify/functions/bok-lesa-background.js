// bok-lesa-background.js — fylgiskjöl beggja félaga → tafla `kostnadur` (02.12.2026, bókhaldskerfið).
//
// Agnar: „taka saman allt til að geta skilað inn virðisaukaskatti og til að gera ársreikninga fyrir
// Slökkvitæki og Brunahólf“. kostnadur-sync les aðeins Gmail eldklar@; hér koma hinar leiðirnar:
//
//   uppruni=pv     viðhengi sem ÞEGAR eru í `postur_vidhengi` (öll fjögur pósthólfin, Thunderbird-möppur með)
//   uppruni=drive  Drive-mappan með bókhaldsreikningum (app_kv['bok_stillingar'].drive_mappa, undirmöppur með)
//
//   POST /.netlify/functions/bok-lesa-background?uppruni=pv|drive|allt&fra=2026-09-01&til=2026-11-15[&max=120][&ids=12,34][&drive_ids=a,b]
//
// Bakgrunnsfall (202 strax, allt að 15 mín). Staðan í app_kv['bok_lesa']. Endurkeyrsla er örugg:
//   · skjal sem er þegar í `kostnadur` (sami uppruni + uppruna_id, eða sama sha256) er ALDREI lesið aftur
//   · innsetning er ignore-duplicates — flokkun og tengingar sem gerðar voru á síðunni yfirskrifast aldrei
//   · sama skjal úr tveimur áttum (seljandi_kt + reikningsnr) fær tvitak_af = id frumraðar, ekki eytt
//   · tímabundin ai_villa (inneign, 429, skema) er lesin aftur; föst skráarvilla (Ógilt PDF o.þ.h.) er ekki
//     reynd aftur og fellir ekki áætlaða keyrslu — villan situr áfram á röðinni
// Engu er eytt og ekkert er endurnefnt í Drive hér — heitið er reiknað í `skraarheiti` og bíður yfirferðar.
'use strict';
const crypto = require('crypto');
const L = require('./_kostnadur-lesa');
const G = require('./_google');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = 'kostnadur';
const PV_BUCKET = 'postur-vidhengi';
const TIMA_HAMARK_MS = 13 * 60 * 1000;
const SAMHLIDA = 4;

// Möppur sem eru EKKI innkaup: okkar eigin sending, sala, tímaskýrslur, tilboð sem við sendum.
const SLEPPA_MOPPU = /^(sent|drafts?|trash|spam)$|(^|\/)(sala|t[ií]mavera|tilbo[dð] send[^/]*|augl[yý]singar)(\/|$)/i;

const sbH = (extra) => Object.assign({ apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }, extra || {});
async function sb(path, opt) {
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, Object.assign({}, opt, { headers: sbH(Object.assign({ 'content-type': 'application/json' }, (opt && opt.headers) || {})) }));
  if (!r.ok) throw new Error('Supabase ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
async function sbAllt(path) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const hluti = await sb(path + (path.includes('?') ? '&' : '?') + 'limit=1000&offset=' + fra);
    ut.push(...(hluti || []));
    if (!hluti || hluti.length < 1000) return ut;
  }
}
async function stada(value) {
  try {
    await sb('app_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: 'bok_lesa', value, updated_at: new Date().toISOString() }) });
  } catch (_) {}
}
async function vista(pathName, buf, mime) {
  const r = await fetch(SUPABASE_URL + '/storage/v1/object/' + BUCKET + '/' + pathName, { method: 'POST', headers: sbH({ 'content-type': mime, 'x-upsert': 'true' }), body: buf });
  if (!r.ok) throw new Error('Storage ' + r.status + ' ' + (await r.text()).slice(0, 200));
}
const slod = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[ðÐ]/g, 'd').replace(/[þÞ]/g, 'th').replace(/[æÆ]/g, 'ae').replace(/[^\w.\-]+/g, '_').slice(-120);
function mimeUr(nafn, mime) {
  const n = String(nafn || '').toLowerCase(), m = String(mime || '').toLowerCase();
  if (m === 'application/pdf' || /\.pdf$/.test(n)) return 'application/pdf';
  if (/^image\/(jpeg|jpg|png|webp)$/.test(m)) return m === 'image/jpg' ? 'image/jpeg' : m;
  if (/\.(jpe?g)$/.test(n)) return 'image/jpeg';
  if (/\.png$/.test(n)) return 'image/png';
  return null;   // annað (xlsx, docx, zip, ics …) er ekki lesið hér
}

/* Endurlestur aðeins á tímabundnum ai_villa (inneign, 429, skema). Fastar skráarvillur
 * (Ógilt PDF o.þ.h.) sitja áfram á röðinni svo þær sjáist, en eru ekki reyndar aftur. */
function skalEndurlesa(r) {
  if (!(r && r.ai_villa && !r.breytt_af && !r.tvitak_af && (r.uppruni === 'pv' || r.uppruni === 'drive') && r.uppruna_id)) return false;
  return !L.erVaranlegVilla(r.ai_villa);
}
function merkjaThegar(til, r) {
  if (r.uppruni === 'pv' && r.uppruna_id) til.pv.add(String(r.uppruna_id));
  if (r.uppruni === 'drive' && r.uppruna_id) til.drive.add(String(r.uppruna_id));
  if (r.sha256) til.sha.add(r.sha256);
  if (r.uppruni === 'postur' && r.message_id) til.gmail.add(r.message_id);
}

/* Hvaða verk eru eftir úr postur_vidhengi. Hrein síun er í veljaPv (prófuð). */
function veljaPv(radir, til, valin) {
  return radir.filter((r) => {
    if (!r.storage_path) return false;
    if (valin && !valin.has(String(r.id))) return false;
    if (!mimeUr(r.filename, r.mime)) return false;
    if (!valin && SLEPPA_MOPPU.test(String(r.folder || ''))) return false;
    if (r.account === 'eldklar@eldklar.is' && r.gmail_msg_id && til.gmail.has(r.gmail_msg_id)) return false;   // kostnadur-sync las skeytið
    if (til.pv.has(String(r.id))) return false;
    if (r.sha256 && til.sha.has(r.sha256)) return false;
    return true;
  });
}

async function listaDrive(token, rot) {
  const ut = [];
  const bid = [{ id: rot, nafn: '' }];
  while (bid.length && ut.length < 5000) {
    const m = bid.shift();
    let pageToken = '';
    do {
      const q = new URLSearchParams({
        q: "'" + m.id + "' in parents and trashed=false", pageSize: '200',
        fields: 'files(id,name,mimeType,size,createdTime,md5Checksum),nextPageToken',
        includeItemsFromAllDrives: 'true', supportsAllDrives: 'true',
      });
      if (pageToken) q.set('pageToken', pageToken);
      const r = await fetch('https://www.googleapis.com/drive/v3/files?' + q, { headers: { Authorization: 'Bearer ' + token } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('Drive ' + r.status + ' ' + JSON.stringify(j.error || j).slice(0, 200));
      for (const f of j.files || []) {
        if (f.mimeType === 'application/vnd.google-apps.folder') bid.push({ id: f.id, nafn: (m.nafn ? m.nafn + '/' : '') + f.name });
        else ut.push({ id: f.id, nafn: f.name, mime: f.mimeType, staerd: +(f.size || 0), mappa: m.nafn, stofnad: f.createdTime });
      }
      pageToken = j.nextPageToken || '';
    } while (pageToken);
  }
  return ut;
}

// Stakar Drive-skrár eftir auðkenni (28.12.2026): innkaupsnótur liggja líka utan bókhaldsmöppunnar.
function veljaDriveIds(gildi) {
  return [...new Set(String(gildi || '').split(',').map((x) => x.trim()).filter((x) => /^[\w-]{20,80}$/.test(x)))];
}
async function saekjaDriveSkrar(token, ids, villur) {
  const ut = [];
  for (const id of ids) {
    const r = await fetch('https://www.googleapis.com/drive/v3/files/' + id + '?supportsAllDrives=true&fields=id,name,mimeType,size,createdTime,trashed', { headers: { Authorization: 'Bearer ' + token } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.trashed) { villur.push('Drive-skrá ' + id + ': ' + (j.trashed ? 'í ruslinu' : r.status)); continue; }
    ut.push({ id: j.id, nafn: j.name, mime: j.mimeType, staerd: +(j.size || 0), mappa: '', stofnad: j.createdTime });
  }
  return ut;
}

async function vinna(verk, fjoldi, fall) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(fjoldi, verk.length) }, async () => {
    while (i < verk.length) { const v = verk[i++]; await fall(v); }
  }));
}

exports.handler = async (event) => {
  // _vord-hliðið er slökkt og ver ekki: fallið kostar AI-lestur, svo stjórnandakakan er staðfest hér.
  if ((await require('./_bok').krefjastStjornanda(event)).svar) return;
  return keyra((event && event.queryStringParameters) || {});
};

// Rökfræðin sjálf — kölluð af HTTP-fallinu (stjórnandi) og af áætlaða tvíburanum bok-lesa-aaetlun-background.
async function keyra(p) {
  const uppruni =['pv', 'drive', 'allt'].includes(p.uppruni) ? p.uppruni : 'allt';
  const fra = L.dagsEda(p.fra) || '2026-01-01';
  const tilD = L.dagsEda(p.til) || '2100-01-01';
  const max = Math.min(Math.max(parseInt(p.max || '120', 10) || 120, 1), 400);
  // ids=12,34 les AÐEINS þau viðhengi (postur_vidhengi.id), líka úr möppum sem annars er sleppt. Fyrir bakfyllingu eldri ára.
  const ids = String(p.ids || '').split(',').map((x) => x.trim()).filter((x) => /^\d{1,9}$/.test(x));
  const valin = p.ids == null ? null : new Set(ids);
  // drive_ids=a,b les AÐEINS þær Drive-skrár, líka utan bókhaldsmöppunnar. Pósturinn er þá ekki lesinn.
  const driveValin = p.drive_ids == null ? null : veljaDriveIds(p.drive_ids);
  const t0 = Date.now();
    const s = { byrjad: new Date().toISOString(), uppruni, fra, til: tilD, fundid: 0, nyjar: 0, tvitok: 0, varanlegar: 0, villur: [], eftir: 0, lokid: null, a_ferd: true };
  if (!SUPABASE_URL || !SUPABASE_KEY) return;
  await stada(s);

  try {
    // Það sem er þegar til — sótt í einu lagi.
    const til = { pv: new Set(), drive: new Set(), sha: new Set(), gmail: new Set(), lyklar: new Map() };
    // Endurlestur (16.12.2026): röð sem fékk ai_villa (t.d. Claude 400 á skemanu 10.–16.12) var aldrei lesin
    // aftur, því innsetningin er ignore-duplicates. Slíkar raðir — sem enginn hefur snert (breytt_af null) —
    // eru valdar aftur hér og AI-reitirnir PATCH-aðir á SÖMU röð. Fastar skráarvillur (21.12.2026) eru
    // undanskildar: þær lagast ekki við að senda sömu bætin aftur til Claude.
    const endur = new Map();   // uppruna_id → kostnadur.id
    for (const r of await sbAllt('kostnadur?select=id,uppruni,uppruna_id,sha256,message_id,account,seljandi_kt,reikningsnr,tvitak_af,ai_villa,breytt_af&order=id')) {
      if (skalEndurlesa(r)) { endur.set(r.uppruni + ':' + r.uppruna_id, r.id); continue; }
      merkjaThegar(til, r);
      const lyk = L.tvitakslykill(r);
      if (lyk && !r.tvitak_af && !til.lyklar.has(lyk)) til.lyklar.set(lyk, r.id);
    }

    const verk = [];
    if (uppruni !== 'drive' && !driveValin) {
      const radir = await sbAllt('postur_vidhengi?select=id,message_id,account,folder,gmail_msg_id,filename,mime,size,storage_path,received_at,sha256'
        + '&received_at=gte.' + fra + '&received_at=lt.' + tilD + '&order=received_at');
      for (const r of veljaPv(radir, til, valin)) verk.push({ teg: 'pv', r });
    }
    if (driveValin || (uppruni !== 'pv' && !valin)) {
      const st = ((await sb('app_kv?select=value&key=eq.bok_stillingar')) || [])[0];
      const cfg = (st && st.value) || {};
      if (!cfg.drive_mappa && !driveValin) s.villur.push('bok_stillingar.drive_mappa vantar í app_kv — Drive ekki lesið');
      else {
        const token = cfg.drive_reikningur ? await G.freshAccessTokenFor(cfg.drive_reikningur) : await G.freshAccessToken();
        for (const f of (driveValin ? await saekjaDriveSkrar(token, driveValin, s.villur) : await listaDrive(token, cfg.drive_mappa))) {
          if (!mimeUr(f.nafn, f.mime) || til.drive.has(f.id) || f.staerd > 20 * 1024 * 1024) continue;
          verk.push({ teg: 'drive', f, token });
        }
      }
    }
    s.fundid = verk.length;
    const lota = verk.slice(0, max);
    await stada(s);

    await vinna(lota, SAMHLIDA, async (v) => {
      if (Date.now() - t0 > TIMA_HAMARK_MS) return;
      const nafn = v.teg === 'pv' ? v.r.filename : v.f.nafn;
      try {
        let buf, row, samhengi, visb;
        if (v.teg === 'pv') {
          const r = v.r;
          const dl = await fetch(SUPABASE_URL + '/storage/v1/object/' + PV_BUCKET + '/' + r.storage_path.split('/').map(encodeURIComponent).join('/'), { headers: sbH() });
          if (!dl.ok) throw new Error('Storage ' + dl.status);
          buf = Buffer.from(await dl.arrayBuffer());
          visb = L.visbendingUr(r.account, r.folder);
          samhengi = 'Pósthólf: ' + r.account + '\nMappa: ' + (r.folder || '');
          row = { account: r.account, message_id: r.message_id || ('pv:' + r.id), attachment_key: 'pv:' + r.id + ':' + r.filename, uppruni: 'pv', uppruna_id: String(r.id),
            skra_nafn: r.filename, mottekid_at: r.received_at, efni: r.folder || null, storage_path: 'pv/' + r.id + '/' + slod(r.filename) };
        } else {
          const f = v.f;
          const dl = await fetch('https://www.googleapis.com/drive/v3/files/' + f.id + '?alt=media&supportsAllDrives=true', { headers: { Authorization: 'Bearer ' + v.token } });
          if (!dl.ok) throw new Error('Drive ' + dl.status);
          buf = Buffer.from(await dl.arrayBuffer());
          visb = L.visbendingUr('', f.mappa);
          samhengi = 'Drive-mappa: ' + (f.mappa || '');
          row = { account: 'drive', message_id: 'drive:' + f.id, attachment_key: f.nafn, uppruni: 'drive', uppruna_id: f.id, drive_file_id: f.id,
            skra_nafn: f.nafn, mottekid_at: f.stofnad, efni: f.mappa || null, storage_path: 'drive/' + f.id + '/' + slod(f.nafn) };
        }
        const mime = mimeUr(nafn, v.teg === 'pv' ? v.r.mime : v.f.mime);
        const undir = L.undirbuaSkjal({ fn: nafn, mime }, buf);
        if (!undir.villa) { buf = undir.buf; row.mime = undir.mime; }
        else row.mime = mime;
        row.staerd = buf.length;
        row.sha256 = crypto.createHash('sha256').update(buf).digest('hex');
        const endurId = endur.get(row.uppruni + ':' + row.uppruna_id);
        if (endurId) {
          // Röð sem féll á AI-lestri: lesa aftur og PATCH-a AÐEINS AI-reitina á sömu röð.
          try {
            if (undir.villa) throw L.varanlegVilla(undir.villa);
            await vista(row.storage_path, buf, row.mime);
            const ai = await L.lesa({ fn: nafn, mime: row.mime }, buf, samhengi);
            const patch = Object.assign(L.radUrAi(ai), { ai: { model: L.MODEL, lesid: new Date().toISOString(), endurlesid: true }, ai_villa: null, felag: L.felagUr(ai, visb), mime: row.mime, staerd: row.staerd, sha256: row.sha256 });
            patch.skraarheiti = L.skraarheiti(patch, row.mime === 'application/pdf' ? 'pdf' : row.mime.split('/')[1]);
            if (L.erHunsad(ai)) patch.stada = 'hunsad';
            const lyk = L.tvitakslykill(patch);
            if (lyk && til.lyklar.has(lyk) && til.lyklar.get(lyk) !== endurId) { patch.tvitak_af = til.lyklar.get(lyk); s.tvitok++; }
            else if (lyk) til.lyklar.set(lyk, endurId);
            await sb('kostnadur?id=eq.' + endurId + '&breytt_af=is.null', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) });
            til.sha.add(row.sha256);
            s.endurlesid = (s.endurlesid || 0) + 1;
          } catch (e) {
            const texti = L.villaTexti(e);
            await sb('kostnadur?id=eq.' + endurId + '&breytt_af=is.null', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ai_villa: texti }) }).catch(() => {});
            if (L.erVaranlegVilla(e) || L.erVaranlegVilla(texti)) { s.varanlegar++; return; }
            throw e;
          }
          return;
        }
        if (til.sha.has(row.sha256)) {
          // Nákvæmlega sama skrá er þegar lesin (annað pósthólf eða Drive) — ekki greitt fyrir annan lestur.
          // Skráð sem tvítak með vísun í frumröðina svo ekkert hverfi þegjandi.
          const [frum] = await sb('kostnadur?select=id&sha256=eq.' + row.sha256 + '&tvitak_af=is.null&order=id&limit=1') || [];
          row.tvitak_af = frum ? frum.id : null; row.stada = 'hunsad'; row.tegund = 'annad'; row.flokkur = 'ekki_kostnadur';
          row.samantekt = 'Sama skrá og röð ' + (frum ? frum.id : '?') + ' (sha256)';
          await sb('kostnadur?on_conflict=message_id,attachment_key', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(row) });
          s.tvitok++; return;
        }
        til.sha.add(row.sha256);
        await vista(row.storage_path, buf, row.mime);
        try {
          if (undir.villa) throw L.varanlegVilla(undir.villa);
          const ai = await L.lesa({ fn: nafn, mime: row.mime }, buf, samhengi);
          Object.assign(row, L.radUrAi(ai), { ai: { model: L.MODEL, lesid: new Date().toISOString() } });
          row.felag = L.felagUr(ai, visb);
          row.skraarheiti = L.skraarheiti(row, row.mime === 'application/pdf' ? 'pdf' : row.mime.split('/')[1]);
          if (L.erHunsad(ai)) row.stada = 'hunsad';
          const lyk = L.tvitakslykill(row);
          if (lyk && til.lyklar.has(lyk)) { row.tvitak_af = til.lyklar.get(lyk); s.tvitok++; }
        } catch (e) {
          row.ai_villa = L.villaTexti(e); row.felag = visb;
          if (L.erVaranlegVilla(e) || L.erVaranlegVilla(row.ai_villa)) s.varanlegar++;
        }
        const ins = await sb('kostnadur?on_conflict=message_id,attachment_key&select=id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify(row) });
        const lyk2 = L.tvitakslykill(row);
        if (lyk2 && !row.tvitak_af && ins && ins[0] && !til.lyklar.has(lyk2)) til.lyklar.set(lyk2, ins[0].id);
        s.nyjar++;
      } catch (e) { s.villur.push(String(nafn).slice(0, 60) + ': ' + String(e.message || e).slice(0, 160)); }
      if ((s.nyjar + s.tvitok) % 8 === 0) await stada(s);
    });
    s.eftir = Math.max(0, verk.length - s.nyjar - s.tvitok - s.villur.length);
  } catch (e) {
    s.villur.push(String(e.message || e).slice(0, 300));
  }
  s.villur = s.villur.slice(0, 40);
  s.a_ferd = false;
  s.lokid = new Date().toISOString();
  await stada(s);
  return s;
}
exports._keyra = keyra;
exports._veljaPv = veljaPv;
exports._veljaDriveIds = veljaDriveIds;
exports._mimeUr = mimeUr;
exports._SLEPPA_MOPPU = SLEPPA_MOPPU;
exports._skalEndurlesa = skalEndurlesa;

// ── Vörður: innskráning (hub_user) eða tóki — sjá _vord.js. Aðeins stjórnandi: fallið kostar AI-lestur. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-lesa-background', stjornandi: true }); }
