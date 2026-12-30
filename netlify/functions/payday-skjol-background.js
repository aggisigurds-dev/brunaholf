// payday-skjol-background.js — afrit af öllum Payday-reikningum Brunahólfs (PDF) og fylgiskjölum þeirra (Efnislistar o.fl.)
// inn í okkar kerfi, tengt greiðandanum (kt) svo þau birtist á viðskiptavinaprófílnum (11.12.2026).
//
// Agnar 11.12.2026: „can you go into payday and get all invoices and fylgiskjöl (Efnislista) for all 2026 for brunaholf"
//                   + „and conect them to viðskiptavinir in brunaholf".
//
//   POST /.netlify/functions/payday-skjol-background?ar=2026[&force=1][&max=N]
//
// Payday API (apidoc.payday.is → Sales → Invoices): GET /invoices/:id/pdf (reikningurinn) og
// GET /invoices/:id/attachment („Returns a zip file with all attachments").
// LES AÐEINS úr Payday. Skrifar aðeins í okkar lokaða bucket `payday-skjol` + töfluna `payday_skjol`.
// Endurkeyrsla er örugg: reikningur sem á þegar röð er ekki sóttur aftur (nema force=1); merkið
// tegund='kannad' segir að fylgiskjöl reikningsins hafi verið sótt (líka þegar þau eru engin).
// Staðan í app_kv['payday_skjol']. Drög (DRAFT) eru ekki reikningar og sleppt.
'use strict';
const crypto = require('crypto');
const zlib = require('zlib');
const pull = require('./payday-pull.js');
const pdf = require('./payday-invoice-pdf.js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = 'payday-skjol';
const TIMA_HAMARK_MS = 13 * 60 * 1000;
const SAMHLIDA = 3;
const sbH = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` };
const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');

async function sb(path, init = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...sbH, 'Content-Type': 'application/json', ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}

function oruggtNafn(n) {
  const s = String(n || 'skjal').split(/[\\/]/).pop();
  const m = s.match(/^(.*?)(\.[A-Za-z0-9]{1,6})?$/);
  const stofn = (m[1] || 'skjal').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[ðÐ]/g, 'd').replace(/[þÞ]/g, 'th').replace(/[æÆ]/g, 'ae')
    .replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'skjal';
  return stofn + ((m[2] || '').toLowerCase());
}
function mimeUr(n) {
  const e = (String(n).match(/\.([a-z0-9]+)$/i) || [])[1] || '';
  return { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xls: 'application/vnd.ms-excel', csv: 'text/csv', txt: 'text/plain', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }[e.toLowerCase()] || 'application/octet-stream';
}

// Lágmarks zip-lesari (geymt + deflate) — Payday skilar fylgiskjölum sem zip. Engin aukasöfn.
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('zip: EOCD fannst ekki');
  const n = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = [];
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('zip: rangur miðskrárhaus');
    const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42);
    const nameBuf = buf.subarray(p + 46, p + 46 + nl);
    const name = (flags & 0x800) ? nameBuf.toString('utf8') : nameBuf.toString('latin1');
    p += 46 + nl + el + cl;
    if (/\/$/.test(name)) continue;
    const lnl = buf.readUInt16LE(lho + 26), lel = buf.readUInt16LE(lho + 28);
    const start = lho + 30 + lnl + lel;
    const comp = buf.subarray(start, start + csize);
    const data = method === 0 ? Buffer.from(comp) : method === 8 ? zlib.inflateRawSync(comp) : null;
    if (!data) throw new Error(`zip: óþekkt þjöppun ${method} (${name})`);
    out.push({ name, data });
  }
  return out;
}

async function hlada(storage_path, buf, mime) {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${encPath(storage_path)}`, {
    method: 'POST', headers: { ...sbH, 'Content-Type': mime, 'x-upsert': 'true' }, body: buf,
  });
  if (!r.ok) throw new Error(`Storage ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
async function skra(row) {
  await sb('payday_skjol?on_conflict=storage_path', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) });
}

async function saekjaFylgiskjol(uuid) {
  const token = await pull.getAccessToken();
  const r = await fetch(`${pull.API_BASE}/invoices/${encodeURIComponent(uuid)}/attachment`, {
    headers: { Authorization: `Bearer ${token}`, 'Api-Version': pull.API_VERSION, Accept: 'application/zip, application/octet-stream, application/json' },
    signal: AbortSignal.timeout(30000),
  });
  if (r.status === 404 || r.status === 204) return [];
  if (!r.ok) throw new Error(`Payday attachment ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) return [];
  const magn = buf.subarray(0, 4).toString('latin1');
  if (magn.startsWith('PK')) return unzip(buf);
  if (magn === '%PDF') return [{ name: 'fylgiskjal.pdf', data: buf }];
  const ct = r.headers.get('content-type') || '';
  if (/json/i.test(ct)) {           // tómt / villa í JSON — engin fylgiskjöl
    const t = buf.toString('utf8').trim();
    if (!t || t === '[]' || t === '{}' || t === 'null') return [];
    throw new Error('Payday attachment JSON: ' + t.slice(0, 200));
  }
  throw new Error(`Payday attachment óþekkt snið (${ct}, ${buf.length} bæti)`);
}

async function vinnaReikning(inv, til, force, s) {
  const tv = String(inv.tilvisun || '').replace(/\.0+$/, '') || inv.payday_uuid.slice(0, 8);
  const ar = String(inv.utgafudagur || inv.gjalddagi || '').slice(0, 4) || 'oth';
  const grunnur = { invoice_id: inv.id, tilvisun: tv, payday_uuid: inv.payday_uuid, kt: inv.kt_greidanda || null, customer_name: inv.customer_name || null,
    utgafudagur: inv.utgafudagur || null };
  // 1) Reikningurinn sjálfur (PDF)
  if (force || !til.reikningur.has(inv.payday_uuid)) {
    try {
      const { buf } = await pdf.saekjaPdfBuffer({ uuid: inv.payday_uuid });
      const storage_path = `${ar}/${tv}/reikningur-${tv}.pdf`;
      await hlada(storage_path, buf, 'application/pdf');
      await skra({ ...grunnur, tegund: 'reikningur', skraarnafn: `reikningur-${tv}.pdf`, mime: 'application/pdf', staerd: buf.length,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'), storage_path, villa: null, saekt_at: new Date().toISOString() });
      s.reikningar++;
    } catch (e) { s.villur.push(`R-${tv} pdf: ${String(e.message || e).slice(0, 160)}`); }
  }
  // 2) Fylgiskjöl (zip)
  if (force || !til.kannad.has(inv.payday_uuid)) {
    try {
      const skjol = await saekjaFylgiskjol(inv.payday_uuid);
      const notud = new Set();
      for (const f of skjol) {
        let nafn = oruggtNafn(f.name); let i = 2;
        while (notud.has(nafn)) nafn = nafn.replace(/(\.[^.]+)?$/, `-${i++}$1`);
        notud.add(nafn);
        const mime = mimeUr(nafn);
        const storage_path = `${ar}/${tv}/fylgiskjol/${nafn}`;
        await hlada(storage_path, f.data, mime);
        await skra({ ...grunnur, tegund: 'fylgiskjal', skraarnafn: String(f.name).split(/[\\/]/).pop(), mime, staerd: f.data.length,
          sha256: crypto.createHash('sha256').update(f.data).digest('hex'), storage_path, villa: null, saekt_at: new Date().toISOString() });
        s.fylgiskjol++;
      }
      await skra({ ...grunnur, tegund: 'kannad', skraarnafn: null, staerd: skjol.length, storage_path: 'kannad:' + inv.payday_uuid, villa: null, saekt_at: new Date().toISOString() });
      if (skjol.length) s.med_fylgiskjol++;
    } catch (e) {
      s.villur.push(`R-${tv} fylgiskjöl: ${String(e.message || e).slice(0, 160)}`);
    }
  }
  s.unnid++;
}

async function vistaStodu(value) {
  await sb('app_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key: 'payday_skjol', value, updated_at: new Date().toISOString() }) }).catch(() => {});
}

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  const ar = /^\d{4}$/.test(String(q.ar || '')) ? String(q.ar) : String(new Date().getFullYear());
  const force = q.force === '1';
  const max = Math.max(1, Math.min(1000, parseInt(q.max, 10) || 1000));
  const t0 = Date.now();
  const s = { ar, byrjad: new Date().toISOString(), lokid: null, fjoldi: 0, unnid: 0, reikningar: 0, fylgiskjol: 0, med_fylgiskjol: 0, villur: [], timi_rann_ut: false };
  try {
    const inv = await sb(`invoices?select=id,tilvisun,kt_greidanda,customer_name,utgafudagur,gjalddagi,status,payday_uuid&source=eq.payday&payday_uuid=not.is.null` +
      `&status=neq.DRAFT&or=(and(utgafudagur.gte.${ar}-01-01,utgafudagur.lte.${ar}-12-31),and(utgafudagur.is.null,gjalddagi.gte.${ar}-01-01,gjalddagi.lte.${ar}-12-31))&order=utgafudagur.asc&limit=2000`);
    const fyrir = await sb(`payday_skjol?select=payday_uuid,tegund&tegund=in.(reikningur,kannad)&limit=10000`);
    const til = { reikningur: new Set(), kannad: new Set() };
    for (const r of fyrir || []) (r.tegund === 'reikningur' ? til.reikningur : til.kannad).add(r.payday_uuid);
    const listi = (inv || []).slice(0, max);
    s.fjoldi = listi.length;
    await vistaStodu(s);
    let i = 0;
    const starfsmadur = async () => {
      while (i < listi.length) {
        if (Date.now() - t0 > TIMA_HAMARK_MS) { s.timi_rann_ut = true; return; }
        const inv1 = listi[i++];
        await vinnaReikning(inv1, til, force, s);
        if (s.unnid % 10 === 0) await vistaStodu(s);
      }
    };
    await Promise.all(Array.from({ length: SAMHLIDA }, starfsmadur));
  } catch (e) { s.villur.push(String(e.message || e).slice(0, 300)); }
  s.lokid = new Date().toISOString();
  await vistaStodu(s);
  return { statusCode: 200, body: JSON.stringify(s) };
};
exports._unzip = unzip;
exports._vinnaReikning = vinnaReikning;
exports._oruggtNafn = oruggtNafn;

// ── Vörður: innskráning (hub_user) eða tóki — sjá _vord.js. Aðeins stjórnandi: fallið sækir öll skjöl ársins. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'payday-skjol-background', stjornandi: true }); }
