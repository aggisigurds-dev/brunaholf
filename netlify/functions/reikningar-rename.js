// reikningar-rename.js — Bakendi "Endurnefna reikninga": DEEP-SCANS each invoice
// PDF in a Drive folder by its CONTENT (the filenames are useless — "Nóta_7",
// "Stolpi_Invoice_107128", email exports) and proposes / applies the standard
// name  "Fyrirtæki - R NNNNNN - DD.MM.YY.pdf"  ("Kreditreikningur" for credit
// notes). Reuses the same content reader as reikningar-read.js, incl. the
// Google-Drive text fallback for PDFs pdf-parse can't decode.
//
//   GET  /api/reikningar-rename?folder=ID[&limit=4][&offset=N]   → propose names
//   POST /api/reikningar-rename  { items:[{fileId,newName}] }     → rename in Drive
//
// Stórar möppur (10.12.2026 — 1.641 Stólpa-reikningar 2024 hrundu í miðri forskoðun og allt tapaðist,
// því hver lota listaði alla möppuna upp á nýtt, ein mistök stöðvuðu allt og niðurstöðurnar lifðu
// aðeins í minni vafrans):
//   GET  ?list=1&folder=ID                 → { files:[{id,name}] }   möppan listuð EINU SINNI
//   GET  ?progress=1&folder=ID             → { rows }  það sem þegar er skannað (reikningar_rename_log)
//   POST { action:'scan', folder, files:[{id,name}] } → { rows }  ≤6 samhliða, vistað í logginn
//   POST { folder, sort:true, items:[{fileId,newName,flokkur,ar}] } → endurnefnir OG flytur í
//        <mappa>/<ár>/Búðarsala  eða  <ár>/Úttektir/<Slökkvitæki | Brunakerfi>
// Flokkun (Agnar 10.12.2026): úttekt ber alltaf vörulið „Akstur" eða „Skýrslugerð"; brunakerfi ef
// „brunakerfi" eða vörunr. 3xx (300 Akstur / 320 Skýrslugerð); annars verslunarsala. „Staðgreitt
// 999999-9999" er vísbending en ræður ekki.
// Endurnefning/flutningur skráir gamla nafnið og gamla foreldrið (afturkræft) og neitar ef annað
// skjal ber nýja nafnið (TVÍTAK). Engu er eytt.
//
// GET never writes. POST only renames the exact files+names the UI sends.

const pdf = require('pdf-parse');
const { freshAccessToken, json, cors } = require('./_google');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ISSUER_KT = '6005080400';
const DEFAULT_FOLDER = '1FHHX99LRB_9w_LqwHIY57T4l9mLMID7p'; // Reikningar - Invoices (canonical)

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };

  let token;
  try { token = await freshAccessToken(); }
  catch (e) { return json(401, { error: e.message }); }

  // ── APPLY: rename the exact files the UI confirmed ──────────────────────────
  if (event.httpMethod === 'POST') {
    let body = {}; try { body = JSON.parse(event.body || '{}'); } catch {}
    if (body.action === 'trash') {
      const ids = Array.isArray(body.ids) ? body.ids : [];
      let trashed = 0, errors = 0;
      for (const id of ids) {
        try {
          const r = await fetch('https://www.googleapis.com/drive/v3/files/' + id + '?supportsAllDrives=true&fields=id', {
            method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ trashed: true }),   // reversible — goes to Drive trash, not permanent delete
          });
          if (r.ok) trashed++; else errors++;
        } catch (e) { errors++; }
      }
      return json(200, { trashed, errors });
    }
    // Afturkalla: gamla nafnið aftur og skjalið aftur í upphaflegu möppuna (úr logginum). Aðeins skjöl
    // sem þessi mappa (folder) endurnefndi. Tilefni: master-mappan flokkuð fyrir mistök 10.12.2026.
    // Flytja: færa skjöl (ekki möppur) í tiltekna möppu, nafnið óbreytt. Til að sækja skjöl sem lentu í
    // flokkamöppum án þess að logginn næði þeim (10.12.2026). Aldrei eytt.
    if (body.action === 'flytja') {
      const til = String(body.til || '').trim();
      const ids = (Array.isArray(body.fileIds) ? body.fileIds : []).slice(0, 25);
      if (!til || !ids.length) return json(400, { error: 'til og fileIds vantar' });
      const results = [];
      for (const id of ids) {
        try {
          const cur = await fetch('https://www.googleapis.com/drive/v3/files/' + id + '?supportsAllDrives=true&fields=parents,mimeType', { headers: { Authorization: `Bearer ${token}` } });
          const m = await cur.json().catch(() => ({}));
          if (m.mimeType === 'application/vnd.google-apps.folder') { results.push({ fileId: id, ok: false, error: 'mappa' }); continue; }
          const parents = m.parents || [];
          if (parents.includes(til)) { results.push({ fileId: id, ok: true, kyrrt: true }); continue; }
          const r = await fetch('https://www.googleapis.com/drive/v3/files/' + id + '?supportsAllDrives=true&fields=id&addParents=' + encodeURIComponent(til) + (parents.length ? '&removeParents=' + encodeURIComponent(parents.join(',')) : ''), {
            method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' });
          results.push(r.ok ? { fileId: id, ok: true } : { fileId: id, ok: false, error: (await r.text()).slice(0, 120) });
        } catch (e) { results.push({ fileId: id, ok: false, error: String(e.message || e) }); }
      }
      return json(200, { flutt: results.filter(r => r.ok).length, villur: results.filter(r => !r.ok).length, results });
    }
    if (body.action === 'afturkalla') {
      const folder = String(body.folder || '').trim();
      const ids = (Array.isArray(body.fileIds) ? body.fileIds : []).slice(0, 25);
      if (!folder || !ids.length) return json(400, { error: 'folder og fileIds vantar' });
      const lr = await fetch(`${SUPABASE_URL}/rest/v1/reikningar_rename_log?folder=eq.${encodeURIComponent(folder)}&status=eq.renamed&file_id=in.(${ids.map(encodeURIComponent).join(',')})&select=file_id,old_name,new_name,upphafleg_mappa,flutt_i`, { headers: SBH() });
      const rows = lr.ok ? await lr.json() : [];
      const results = [];
      for (const x of rows) {
        try {
          let qs = 'supportsAllDrives=true&fields=id,name,parents';
          const back = String(x.upphafleg_mappa || '').split(',')[0];
          if (x.flutt_i && back) {
            const cur = await fetch('https://www.googleapis.com/drive/v3/files/' + x.file_id + '?supportsAllDrives=true&fields=parents', { headers: { Authorization: `Bearer ${token}` } });
            const parents = ((await cur.json().catch(() => ({}))).parents || []);
            if (!parents.includes(back)) qs += '&addParents=' + encodeURIComponent(back) + (parents.length ? '&removeParents=' + encodeURIComponent(parents.join(',')) : '');
          }
          const r = await fetch('https://www.googleapis.com/drive/v3/files/' + x.file_id + '?' + qs, {
            method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: x.old_name }),
          });
          if (!r.ok) { results.push({ fileId: x.file_id, ok: false, error: (await r.text()).slice(0, 120) }); continue; }
          await logPatch(x.file_id, { status: 'same', new_name: x.old_name, flutt_i: null, error: 'Afturkallað ' + new Date().toISOString().slice(0, 10) + ' (var: ' + String(x.new_name || '').slice(0, 200) + ')' }).catch(() => {});
          results.push({ fileId: x.file_id, ok: true });
        } catch (e) { results.push({ fileId: x.file_id, ok: false, error: String(e.message || e) }); }
      }
      return json(200, { afturkallad: results.filter(r => r.ok).length, villur: results.filter(r => !r.ok).length, results });
    }
    if (body.action === 'scan') {
      const folder = String(body.folder || DEFAULT_FOLDER).trim();
      const files = (Array.isArray(body.files) ? body.files : []).filter(f => f && f.id).slice(0, 6);
      const rows = await Promise.all(files.map(f => withTimeout(analyzeFile({ id: f.id, name: String(f.name || '') }, token), 8000)
        .catch(e => ({ fileId: f.id, oldName: f.name, status: 'error', error: String(e.message || e) }))));
      await logRows(folder, rows).catch(() => {});
      return json(200, { rows: rows.map(({ texti, ...r }) => r) });
    }
    const items = Array.isArray(body.items) ? body.items : [];
    const logFolder = String(body.folder || '').trim();
    const sortInto = body.sort && logFolder ? logFolder : '';
    const folderCache = {};
    let renamed = 0, errors = 0, skipped = 0; const results = [];
    for (const it of items) {
      if (!it || !it.fileId || !it.newName) { continue; }
      try {
        let qs = 'supportsAllDrives=true&fields=id,name,parents', target = '', fromParents = '';
        if (sortInto && FLOKKAR[it.flokkur] && it.ar) {
          if (!folderCache.__rot) folderCache.__rot = await sortRoot(sortInto, token);
          target = await ensurePath(folderCache.__rot, [String(it.ar), ...FLOKKAR[it.flokkur]], token, folderCache);
          const cur = await fetch('https://www.googleapis.com/drive/v3/files/' + it.fileId + '?supportsAllDrives=true&fields=parents', { headers: { Authorization: `Bearer ${token}` } });
          fromParents = ((await cur.json().catch(() => ({}))).parents || []).join(',');
          if (target && !fromParents.split(',').includes(target)) qs += '&addParents=' + encodeURIComponent(target) + (fromParents ? '&removeParents=' + encodeURIComponent(fromParents) : '');
          else target = '';
        }
        // Annað skjal í SÖMU safnmöppu (eða markmöppunni) ber þegar nýja nafnið → ekki endurnefna (TVÍTAK).
        // Eintök í öðrum möppum (t.d. master) skipta ekki máli: Agnar vill 2024-safnið sér (10.12.2026).
        const clash = await nameTaken(it.newName, it.fileId, token, target || '').catch(() => false)
          || (logFolder ? await logClash(logFolder, it.newName, it.fileId).catch(() => false) : false);
        if (clash) {
          skipped++; results.push({ fileId: it.fileId, ok: false, tvitak: true, error: 'Annað skjal í safninu ber þetta nafn' });
          if (logFolder) await logPatch(it.fileId, { status: 'tvitak', error: 'Annað skjal í safninu ber þegar nafnið' }).catch(() => {});
          continue;
        }
        const r = await fetch('https://www.googleapis.com/drive/v3/files/' + it.fileId + '?' + qs, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: it.newName }),
        });
        if (r.ok) {
          renamed++; results.push({ fileId: it.fileId, ok: true, moved: !!target });
          if (logFolder) await logPatch(it.fileId, { status: 'renamed', new_name: it.newName, renamed_at: new Date().toISOString(), error: null,
            ...(target ? { flutt_i: target, upphafleg_mappa: fromParents } : {}) }).catch(() => {});
        }
        else { errors++; results.push({ fileId: it.fileId, ok: false, error: (await r.text()).slice(0, 120) }); }
      } catch (e) { errors++; results.push({ fileId: it.fileId, ok: false, error: String(e.message || e) }); }
    }
    return json(200, { renamed, errors, skipped, results });
  }

  // ── PROPOSE (dry): deep-scan + build the new names ──────────────────────────
  const p = event.queryStringParameters || {};
  const folder = (p.folder || DEFAULT_FOLDER).trim();
  const limit = Math.min(parseInt(p.limit || '4', 10) || 4, 8);
  const offset = Math.max(parseInt(p.offset || '0', 10) || 0, 0);

  if (p.list === '1') {
    try { const files = await listPdfs(folder, token); return json(200, { folder, total: files.length, files: files.map(f => ({ id: f.id, name: f.name })) }); }
    catch (e) { return json(500, { error: e.message }); }
  }
  if (p.progress === '1') {
    try { return json(200, { folder, rows: await readLog(folder) }); }
    catch (e) { return json(500, { error: e.message }); }
  }

  // Find duplicates: byte-identical (same md5) = safe to auto-trash all-but-one;
  // same filename but different content = flagged for manual review only.
  if (p.dedup === '1') {
    const files = await listPdfsMeta(folder, token);
    const byMd5 = {}, byName = {}, byNum = {};
    files.forEach(f => {
      if (f.md5Checksum) (byMd5[f.md5Checksum] = byMd5[f.md5Checksum] || []).push(f);
      (byName[f.name] = byName[f.name] || []).push(f);
      const num = numberFromName(f.name);                                  // R-number from the (renamed) filename
      const ktm = (f.name.match(/\b(\d{6}-\d{4})\b/) || [])[1] || '';      // kt scopes it so numbers can't collide across customers
      if (num) { const key = ktm + '|' + num; (byNum[key] = byNum[key] || []).push(f); }
    });
    const exactGroups = [], trashIds = [];
    Object.values(byMd5).forEach(g => {
      if (g.length > 1) { const trash = g.slice(1); exactGroups.push({ name: g[0].name, keepId: g[0].id, trash: trash.map(x => x.id), count: g.length }); trash.forEach(x => trashIds.push(x.id)); }
    });
    // Same invoice number (+ same kt) but DIFFERENT bytes — re-exported copies of ONE
    // invoice. md5 misses these; this is what "found no duplicates" was missing.
    const numberGroups = [];
    Object.values(byNum).forEach(g => {
      if (g.length < 2) return;
      const sorted = g.slice().sort((a, b) => a.name.localeCompare(b.name, 'is'));
      const trash = sorted.slice(1).filter(x => !trashIds.includes(x.id));
      if (trash.length) { numberGroups.push({ name: sorted[0].name, count: g.length, trash: trash.map(x => x.id) }); trash.forEach(x => trashIds.push(x.id)); }
    });
    const reviewGroups = [];
    Object.keys(byName).forEach(nm => { const g = byName[nm]; if (g.length > 1 && new Set(g.map(x => x.md5Checksum || 'none')).size > 1 && !numberGroups.some(ng => ng.name === nm)) reviewGroups.push({ name: nm, count: g.length }); });
    return json(200, { totalFiles: files.length, exactGroups, numberGroups, trashCount: trashIds.length, trashIds, reviewGroups });
  }

  const stats = { folder, scanned: 0, ready: 0, manual: 0, errors: 0, rows: [] };
  try {
    const files = await listPdfs(folder, token);
    stats.total = files.length;
    const slice = files.slice(offset, offset + limit);
    for (const f of slice) {
      stats.scanned++;
      try {
        const row = await analyzeFile(f, token);
        if (row.status === 'ready' || row.status === 'same') stats.ready++; else stats.manual++;
        stats.rows.push(row);
      } catch (e) { stats.errors++; stats.rows.push({ fileId: f.id, oldName: f.name, status: 'error', error: String(e.message || e) }); }
    }
    stats.nextOffset = (offset + slice.length < files.length) ? offset + slice.length : null;
  } catch (e) {
    return json(500, { error: e.message, stats });
  }
  return json(200, stats);
};

// ── Drive listing + content reader (mirrors reikningar-read.js) ────────────────
// Recurse the folder TREE — the master is now organised into <ár>/ subfolders.
async function listTree(folder, token, fields) {
  const out = [], queue = [folder], seen = new Set();
  while (queue.length) {
    const fid = queue.shift();
    if (seen.has(fid)) continue; seen.add(fid);
    let pageToken = null;
    do {
      const params = new URLSearchParams({
        q: `'${fid.replace(/'/g, "\\'")}' in parents and trashed=false`,
        fields: `files(${fields}),nextPageToken`,
        pageSize: '300', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', corpora: 'allDrives',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const r = await fetch('https://www.googleapis.com/drive/v3/files?' + params, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error('Drive list ' + r.status + ' ' + (await r.text()).slice(0, 150));
      const d = await r.json();
      for (const f of (d.files || [])) {
        if (f.mimeType === 'application/vnd.google-apps.folder') { queue.push(f.id); continue; }
        if (/pdf$/i.test(f.name) || f.mimeType === 'application/pdf') out.push(f);
      }
      pageToken = d.nextPageToken;
    } while (pageToken);
  }
  return out;
}
async function listPdfs(folder, token) {
  const out = await listTree(folder, token, 'id,name,mimeType');
  out.sort((a, b) => a.name.localeCompare(b.name, 'is'));
  return out;
}
async function listPdfsMeta(folder, token) {
  return listTree(folder, token, 'id,name,mimeType,md5Checksum');
}
async function readPdfText(id, token) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return '';
  const buf = Buffer.from(await r.arrayBuffer());
  const d = await pdf(buf).catch(() => null);
  let text = d ? d.text : '';
  if ((text || '').replace(/\s/g, '').length < 25) {
    const viaG = await driveExtractText(id, token).catch(() => '');
    if (viaG && viaG.replace(/\s/g, '').length >= 25) text = viaG;
  }
  return text;
}
async function driveExtractText(id, token) {
  const cp = await fetch('https://www.googleapis.com/drive/v3/files/' + id + '/copy?supportsAllDrives=true&fields=id', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'tmp-ocr-' + id, mimeType: 'application/vnd.google-apps.document' }),
  });
  if (!cp.ok) return '';
  const doc = await cp.json(); if (!doc || !doc.id) return '';
  let text = '';
  try {
    const ex = await fetch('https://www.googleapis.com/drive/v3/files/' + doc.id + '/export?mimeType=text/plain', { headers: { Authorization: `Bearer ${token}` } });
    if (ex.ok) text = await ex.text();
  } catch (_) {}
  fetch('https://www.googleapis.com/drive/v3/files/' + doc.id + '?supportsAllDrives=true', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  return text;
}

// ── Field extraction ──────────────────────────────────────────────────────────
function allKts(s) { const out = []; const re = /\b(\d{6})-?(\d{4})\b/g; let m; while ((m = re.exec(s))) out.push(m[1] + m[2]); return out; }
function customerKt(s) { for (const kt of allKts(s)) if (kt !== ISSUER_KT) return kt; return null; }
function extractInvoiceNumberText(text) {
  let m = text.match(/Reikningur\s*nr\.?\s*:?\s*(\d{4,7})\b/i);
  if (m) return m[1];
  const re = /\b(1\d{5})\b(?!-?\d{4})/g; let x;
  while ((x = re.exec(text))) { const before = text.slice(Math.max(0, x.index - 7), x.index); if (!/\d[-\s]?$/.test(before)) return x[1]; }
  return '';
}
function extractDate(text) {
  let m = text.match(/Dagsetning\s*:?\s*(\d{1,2})\.(\d{1,2})\.(\d{2,4})/i);
  if (!m) m = text.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})\b/);
  if (!m) return '';
  const y = m[3].length === 2 ? '20' + m[3] : m[3];
  return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
}
function extractCompanyText(text) {
  const lines = String(text || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  for (const l of lines) {
    if (/slökkvitæki|brunakerfi|helluhraun|vsk\s*nr|600508/i.test(l)) continue;
    if (/^(reikningur|kreditreikningur|dagsetning|gjalddagi|greiðsl|afh\.?skilm|starfsma|tilvísun|tilvisun|ra[ðd]nr|skilmáli|sími|vörunúmer|samtals|til\s*greiðslu|móttek)/i.test(l)) continue;
    if (!/[A-Za-zÁÉÍÓÚÝÆÖÞÐáéíóúýæöþð]/.test(l)) continue;
    if (l.replace(/\D/g, '').length >= 7) continue;   // skip kt / number lines
    if (l.length > 60) continue;
    return l.replace(/\s+/g, ' ').trim();
  }
  return '';
}
// Heildarupphæð m. vsk = the largest ISK figure (grand total ≥ every line + vsk).
// Handles "Til greiðslu ISK: 46.184" (Stólpi) and "Til greiðslu : 200.404" (Nóta).
function extractTotal(text) {
  const kw = String(text || '').match(/Til\s*greiðslu\s*(?:ISK)?\s*:?\s*(?:kr\.?)?\s*([\d.]{4,})/i);
  let best = 0;
  if (kw) { const n = parseInt(kw[1].replace(/\./g, ''), 10); if (Number.isFinite(n)) best = n; }
  const re = /\b\d{1,3}(?:\.\d{3})+\b/g; let m;
  while ((m = re.exec(text))) { const n = parseInt(m[0].replace(/\./g, ''), 10); if (n > best) best = n; }
  return best || null;
}
function fmtKr(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
const dash = kt => (kt && kt.length === 10) ? kt.slice(0, 6) + '-' + kt.slice(6) : kt;

async function matchBase(kt) {
  if (!kt) return null;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/customers_base?kennitala=eq.${encodeURIComponent(dash(kt))}&select=id,nafn&limit=1`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  });
  const rows = await r.json().catch(() => []);
  return (Array.isArray(rows) && rows[0]) ? rows[0] : null;
}

// ── Filename helpers ──────────────────────────────────────────────────────────
function toDdmmyy(iso) { const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? (m[3] + '.' + m[2] + '.' + m[1].slice(2)) : ''; }
function dateFromName(name) { const m = String(name || '').match(/(20\d{2})[-_]?(\d{2})[-_]?(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; }
// Invoice number straight from the filename when the content can't give it:
// "X_reikn_106883", "Stolpi_Invoice_107128", "Stolpi_CreditNote_107073", "#108285", "R 108250".
function numberFromName(name) {
  // A "<nr>-<nr>" pair in the name (e.g. "Stolpi_2026_108009-108108 - bls 087.pdf", a split page of a
  // multi-invoice bundle named after its RANGE) is never one invoice's number — strip it out first, or
  // the trailing \b(1\d{5})\b fallback below silently grabs the range's end number for every page whose
  // real invoice number isn't in the filename (13.12.2026: 85/100 pages of one bundle wrongly tagged with
  // the range's end number this way, masking which invoices were actually unread).
  const s = String(name || '').replace(/(?<!\d)(\d{5,7})-(\d{5,7})(?!\d)/g, ' ');
  let m = s.match(/(?:reikn|invoice|creditnote|kreditnota)[_\s-]*(\d{4,7})/i); if (m) return m[1];
  m = s.match(/\bR[\s_-]?(\d{5,7})\b/i); if (m) return m[1];
  m = s.match(/#\s*(\d{5,7})\b/); if (m) return m[1];
  m = s.match(/\b(1\d{5})\b/); if (m) return m[1];
  return '';
}
function sanitize(s) { return String(s || '').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 90); }

// ── Skönnun eins skjals (sameiginleg fyrir offset-haminn og scan-haminn) ─────────
// Skjal sem ber þegar staðlaða nafnið er ekki lesið aftur nema til flokkunar (hraðar framhaldi).
const STANDARD_RE = /^.+ - (?:R|Kreditreikningur) \d{4,7} - \d{2}\.\d{2}\.\d{2}(?: - [\d.]+ kr)?\.pdf$/i;
const FLOKKAR = { verslun: ['Búðarsala'], slokkvitaeki: ['Úttektir', 'Slökkvitæki'], brunakerfi: ['Úttektir', 'Brunakerfi'] };
// Úttekt ber alltaf vörulið „Akstur" eða „Skýrslugerð" (Agnar 10.12.2026). Brunakerfi: orðið eða
// vörunúmerin 3xx (315 Ársskoðun brunakerfis · 320 Skýrslugerð · 300 Akstur).
// 12.12.2026: nafn kaupanda (1. lína Stólpa-reiknings, prentað tvisvar) er tekið úr textanum áður en leitað er að
// vöruliðnum — „Akstursþjónustan ehf." og „Krúser, félag áhugamanna um akstur" flokkuðust annars sem úttekt þótt
// reikningurinn bæri aðeins Hleðslu/Yfirferð (búðarsala). 32 raðir leiðréttar í reikningar_rename_log sama dag.
function classify(text) {
  const t0 = String(text || '');
  const nafn = (t0.split('\n')[0] || '').trim();
  const erVorulina = /^(akstur|sk[ýy]rsluger\S*(\s+og\s+vottun)?)\s*$/i.test(nafn);   // 1. lína er vöruliðurinn sjálfur (annað snið) → ekkert tekið út
  const t = nafn.length >= 4 && !erVorulina ? t0.split(nafn).join(' ') : t0;
  const uttekt = /Akstur|Skýrslugerð|Skyrslugerd/i.test(t);
  if (!uttekt) return 'verslun';
  if (/brunakerf|brunaviðvör|\b3[0-4]\d\s+(?:Akstur|Skýrslugerð|Ársskoðun)/i.test(t)) return 'brunakerfi';
  return 'slokkvitaeki';
}
async function analyzeFile(f, token) {
  let text = await readPdfText(f.id, token);
  const kredit = /kredit|creditnote/i.test(f.name) || /kreditreikning|kredit\s*nóta|^\s*Kredit\s*$/im.test(text);
  let kt = customerKt(text);
  let number = extractInvoiceNumberText(text) || numberFromName(f.name);
  let iso = extractDate(text) || dateFromName(f.name);
  let total = extractTotal(text);
  let companyTxt = extractCompanyText(text);
  if (!number) {
    const clean = await driveExtractText(f.id, token).catch(() => '');
    if (clean && clean.replace(/\s/g, '').length >= 25) {
      text = text + '\n' + clean;
      number = extractInvoiceNumberText(clean) || numberFromName(f.name);
      kt = kt || customerKt(clean); iso = iso || extractDate(clean);
      total = total || extractTotal(clean); companyTxt = companyTxt || extractCompanyText(clean);
    }
  }
  const flokkur = text.replace(/\s/g, '').length >= 25 ? classify(text) : '';
  const ar = iso ? parseInt(iso.slice(0, 4), 10) : null;
  const texti = String(text || '').replace(/[ \t]+/g, ' ').trim().slice(0, 6000);   // fyrir innlestur línanna síðar (hleðsluspá)
  if (STANDARD_RE.test(f.name || '')) return { fileId: f.id, oldName: f.name, newName: f.name, status: 'same', flokkur, ar, texti };
  const base = kt ? await matchBase(kt) : null;
  const company = (base && base.nafn) || companyTxt || '';
  const ddmmyy = iso ? toDdmmyy(iso) : '';
  const totalStr = total ? fmtKr(total) : '';
  let newName = '', status = 'manual';
  if (company && number && ddmmyy) {
    const parts = [sanitize(company)];
    if (kt) parts.push(dash(kt));
    parts.push((kredit ? 'Kreditreikningur ' : 'R ') + number);
    parts.push(ddmmyy);
    if (totalStr) parts.push(totalStr + ' kr');
    newName = parts.join(' - ') + '.pdf';
    status = newName === f.name ? 'same' : 'ready';
  }
  return {
    fileId: f.id, oldName: f.name, newName, status, flokkur, ar, texti,
    company, number: number ? ('R-' + number) : '', date: ddmmyy,
    kt: kt ? dash(kt) : '', total: totalStr ? (totalStr + ' kr') : '', kredit,
    missing: [!company ? 'fyrirtæki' : null, !number ? 'reikningsnr' : null, !ddmmyy ? 'dags' : null].filter(Boolean).join(', '),
  };
}
function withTimeout(p, ms) {
  let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error('tímamörk — reynt aftur í næstu umferð')), ms); })]).finally(() => clearTimeout(t));
}
const dq = v => String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
// Er annað (ekki-ruslað) skjal í Drive þegar með þetta nafn?
async function nameTaken(name, fileId, token, parent) {
  if (!parent) return false;
  const params = new URLSearchParams({ q: "'" + dq(parent) + "' in parents and name = '" + dq(name) + "' and trashed = false", fields: 'files(id)', pageSize: '5', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', corpora: 'allDrives' });
  const r = await fetch('https://www.googleapis.com/drive/v3/files?' + params, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return false;
  const d = await r.json();
  return (d.files || []).some(x => x.id !== fileId);
}
// Sé valin mappa sjálf hluti flokkunartrésins (<ár>, Búðarsala, Úttektir, Slökkvitæki, Brunakerfi)
// er farið upp að safnmöppunni. Annars yrði til <ár>/<ár>/Búðarsala (gerðist 10.12.2026 þegar „2024“ var valin).
const TRE_NOFN = new Set(['Búðarsala', 'Úttektir', 'Slökkvitæki', 'Brunakerfi']);
async function sortRoot(folder, token) {
  let id = folder;
  for (let i = 0; i < 4; i++) {
    const r = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?supportsAllDrives=true&fields=name,parents', { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) return id;
    const m = await r.json();
    const nm = String(m.name || '').trim();
    if (!(/^(19|20)\d\d$/.test(nm) || TRE_NOFN.has(nm)) || !(m.parents || [])[0]) return id;
    id = m.parents[0];
  }
  return id;
}
// Finnur eða stofnar <rót>/<a>/<b> (undirmöppur). Aldrei eytt, aldrei endurnefnt.
async function ensurePath(root, names, token, cache) {
  let parent = root;
  for (const nm of names) {
    const key = parent + '/' + nm;
    if (cache[key]) { parent = cache[key]; continue; }
    const params = new URLSearchParams({ q: "'" + dq(parent) + "' in parents and name = '" + dq(nm) + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false", fields: 'files(id)', pageSize: '2', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', corpora: 'allDrives' });
    const r = await fetch('https://www.googleapis.com/drive/v3/files?' + params, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error('Drive mappa ' + r.status);
    let id = ((await r.json()).files || [])[0]?.id;
    if (!id) {
      const c = await fetch('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id', {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nm, mimeType: 'application/vnd.google-apps.folder', parents: [parent] }),
      });
      if (!c.ok) throw new Error('Stofna möppu ' + c.status + ' ' + (await c.text()).slice(0, 120));
      id = (await c.json()).id;
    }
    cache[key] = id; parent = id;
  }
  return parent;
}

// ── reikningar_rename_log: framvinda + saga (gamla nafnið og foreldrið varðveitt) ─────
const SBH = () => ({ apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' });
async function logRows(folder, rows) {
  rows = rows.filter(r => r && r.fileId);
  if (!rows.length) return;
  const ids = rows.map(r => '"' + String(r.fileId).replace(/"/g, '') + '"').join(',');
  const ex = await fetch(`${SUPABASE_URL}/rest/v1/reikningar_rename_log?file_id=in.(${encodeURIComponent(ids)})&select=file_id,old_name,status`, { headers: SBH() });
  const prevArr = await ex.json().catch(() => []);
  const prev = {}; (Array.isArray(prevArr) ? prevArr : []).forEach(x => { prev[x.file_id] = x; });
  const now = new Date().toISOString();
  const body = rows.map(r => {
    const p = prev[r.fileId] || {};
    // Skrá sem þegar var endurnefnd og ber nú staðlaða nafnið heldur stöðunni „renamed".
    const status = (p.status === 'renamed' && r.status === 'same') ? 'renamed' : r.status;
    return {
      file_id: r.fileId, folder, old_name: p.old_name || r.oldName || null, new_name: r.newName || null, status,
      kt: r.kt || null, reikn_nr: r.number || null, dags: r.date || null, upphaed: r.total || null,
      kredit: !!r.kredit, missing: r.missing || null, error: r.error || null,
      flokkur: r.flokkur || null, ar: r.ar || null, ...(r.texti ? { texti: r.texti } : {}), updated_at: now,
    };
  });
  const w = await fetch(`${SUPABASE_URL}/rest/v1/reikningar_rename_log?on_conflict=file_id`, {
    method: 'POST', headers: { ...SBH(), Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(body),
  });
  if (!w.ok) throw new Error('log ' + w.status + ' ' + (await w.text()).slice(0, 150));
}
async function logClash(folder, name, fileId) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/reikningar_rename_log?folder=eq.${encodeURIComponent(folder)}&new_name=eq.${encodeURIComponent(name)}&status=eq.renamed&file_id=neq.${encodeURIComponent(fileId)}&select=file_id&limit=1`, { headers: SBH() });
  const a = await r.json().catch(() => []);
  return Array.isArray(a) && a.length > 0;
}
async function logPatch(fileId, patch) {
  await fetch(`${SUPABASE_URL}/rest/v1/reikningar_rename_log?file_id=eq.${encodeURIComponent(fileId)}`, {
    method: 'PATCH', headers: { ...SBH(), Prefer: 'return=minimal' }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
  });
}
async function readLog(folder) {
  const out = []; const step = 1000;
  for (let from = 0; from < 20000; from += step) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/reikningar_rename_log?folder=eq.${encodeURIComponent(folder)}&select=file_id,old_name,new_name,status,kt,reikn_nr,dags,upphaed,kredit,missing,error,renamed_at,flokkur,ar,flutt_i&order=updated_at.asc`, {
      headers: { ...SBH(), Range: `${from}-${from + step - 1}` },
    });
    if (!r.ok) throw new Error('log ' + r.status + ' ' + (await r.text()).slice(0, 150));
    const a = await r.json(); out.push(...a); if (a.length < step) break;
  }
  return out.map(x => ({
    fileId: x.file_id, oldName: x.old_name, newName: x.new_name, status: x.status, kt: x.kt || '',
    number: x.reikn_nr || '', date: x.dags || '', total: x.upphaed || '', kredit: !!x.kredit,
    missing: x.missing || '', error: x.error || '', renamedAt: x.renamed_at,
    flokkur: x.flokkur || '', ar: x.ar || null, moved: !!x.flutt_i,
  }));
}

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'reikningar-rename' }); }
