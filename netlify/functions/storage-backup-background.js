// storage-backup-background.js — append-only backup of Supabase document PDFs
// into a Google Drive backup folder, so the úttektarskýrslur + reikningar (and
// Efnislisti/Tímaskýrsla PDFs) are never held in a single unbacked store.
//
// WHY: new úttekt reports/invoices are stored canonically in Supabase Storage
// (samningar bucket via slokkvitaeki patch 233; efnislisti-pdf via pdf-store).
// This mirrors each NEW object to Drive exactly once (never moves/renames — so
// no dead-link risk), giving a durable second copy the office can also browse.
//
// Trigger: scheduled daily (netlify.toml) OR manual GET
//   /.netlify/functions/storage-backup-background  (background → returns 202)
//   ?dry=1  → do NOT upload; just log to automation_runs how many are pending.
//
// 16.12.2026 (verk a56fdd5f): skjalaföturnar eru gengnar í heild (Storage list), ekki aðeins slóðirnar sem
// grunnurinn vísar á. Slóðirnar úr grunninum fylgja áfram með svo dauðir vísar sjáist. Undirskriftamyndir í
// samningar eru ekki afritaðar. Stóru mynda- og gagnasöfnin (turbopaint, skraning, work3d, reference-images,
// postur-vidhengi) eru ekki hér: þau þurfa ákvörðun um pláss.
// Drive deilir kvóta með Gmail: viðbótarföturnar eru aðeins afritaðar meðan meira en VARASJODUR er laus.
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY + Google OAuth via _google.js.

const { freshAccessToken } = require('./_google');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const ROOT_FOLDER_NAME = 'Slökkvitæki – skjöl backup';
const GRUNNFOTUR = ['samningar', 'efnislisti-pdf'];          // alltaf, eins og áður
const VIDBOTARFOTUR = ['kostnadur', 'verkbord-files', 'verkstadir', 'verkefnalisti', 'vasinn', 'payday-skjol',
  'verkdagbok', 'eydublod', 'gatt', 'skjaladropp', 'skjalarinn', 'thjonustubeidni-attachments'];
const VARASJODUR = 5 * 1024 ** 3;   // bæti í Drive sem verða að standa laus
const MAX_PER_RUN = 1500;           // safety cap per invocation
const FRESTUR_MS = 12 * 60 * 1000;  // bakgrunnsfall fær 15 mín

const sb = (path, opts = {}) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
  ...opts,
  headers: {
    apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json', ...(opts.headers || {}),
  },
});

exports.handler = async (event) => {
  const qp = event.queryStringParameters || {};
  const dry = qp.dry === '1' || qp.dry === 'true';
  const started = new Date().toISOString();
  const t0 = Date.now();
  try {
    if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('Supabase env vantar');

    // 1) Gather doc paths: the DB references plus everything in the document buckets.
    const listavillur = [];
    const wanted = await gatherWantedPaths(listavillur);    // [{bucket, path}]
    // 2) Subtract what's already backed up.
    const done = await loadBackedUpKeys();                  // Set('bucket\npath')
    const pending = wanted.filter(w => !done.has(w.bucket + '\n' + w.path));

    if (dry) {
      await logRun(listavillur.length ? 'error' : 'success', `DRY: ${pending.length} pending af ${wanted.length} skjölum` + (listavillur.length ? ' · náði ekki að lista: ' + listavillur.join(' ; ') : ''), started);
      return { statusCode: 200, body: JSON.stringify({ ok: true, dry: true, wanted: wanted.length, pending: pending.length }) };
    }
    if (!pending.length) {
      await logRun(listavillur.length ? 'error' : 'success', `Ekkert nýtt — ${wanted.length} skjöl þegar afrituð` + (listavillur.length ? ' · náði ekki að lista: ' + listavillur.join(' ; ') : ''), started);
      return { statusCode: 200, body: JSON.stringify({ ok: true, backed_up: 0, total: wanted.length }) };
    }

    // 3) Drive: ensure root + per-bucket subfolders.
    const token = await freshAccessToken();
    const rootId = await ensureFolder(token, ROOT_FOLDER_NAME, null);
    const folderFor = {};
    let laust = await drivePlass(token);   // null = óþekkt → aðeins grunnföturnar
    let plassStopp = 0;

    // 4) Copy each pending object: download from Supabase → upload to Drive → log.
    // 16.11.2026: keyrslan sagði aðeins „6 villur" hverja nótt frá 11.11 og enginn vissi hvaða skrár. Þær voru sex
    // viðhengisfærslur sem vísuðu á skrá sem er ekki lengur í geymslu (dauð slóð) — ekki bilun í afrituninni. Nú er
    // „finnst ekki í geymslu" talið sér og slóðirnar skrifaðar í keyrsluskrána, og raunveruleg villa ber skilaboðin sín.
    let ok = 0, fail = 0;
    const vantar = [], villur = [];
    for (const item of pending.slice(0, MAX_PER_RUN)) {
      if (Date.now() - t0 > FRESTUR_MS) break;
      if (!GRUNNFOTUR.includes(item.bucket) && !(laust != null && laust - (item.size || 0) > VARASJODUR)) { plassStopp++; continue; }
      try {
        const d = await downloadObject(item.bucket, item.path);
        if (d.vantar) { vantar.push(item.bucket + '/' + item.path); continue; }
        if (!d.bytes) { fail++; villur.push(item.bucket + '/' + item.path + ' (sókn ' + d.status + ')'); continue; }
        const bytes = d.bytes;
        const name = (item.path.split('/').pop() || 'skjal').replace(/^\d+_/, '');
        if (!folderFor[item.bucket]) folderFor[item.bucket] = await ensureFolder(token, item.bucket, rootId);
        const driveId = await uploadToDrive(token, folderFor[item.bucket], name, bytes, item.path);
        await sb('storage_backup_log', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ bucket: item.bucket, path: item.path, drive_file_id: driveId, size_bytes: bytes.length, backed_up_at: new Date().toISOString() }),
        });
        ok++;
        if (laust != null) laust -= bytes.length;
      } catch (e) { fail++; villur.push(item.bucket + '/' + item.path + ' (' + String((e && e.message) || e).slice(0, 120) + ')'); }
    }

    const remaining = pending.length - ok - vantar.length;
    const stutt = l => l.slice(0, 8).join(' ; ') + (l.length > 8 ? ' ; +' + (l.length - 8) + ' til viðbótar' : '');
    let detail = `Afritað ${ok} skjöl í Drive (${fail} villur, ${remaining} eftir)`;
    if (vantar.length) detail += ` · ${vantar.length} skráð á fyrirtæki en finnast EKKI í geymslu (dauð slóð — laga færsluna, ekki afritunina): ${stutt(vantar)}`;
    if (villur.length) detail += ` · villur: ${stutt(villur)}`;
    if (plassStopp) detail += ` · ${plassStopp} bíða vegna pláss í Drive (${laust == null ? 'staðan óþekkt' : (laust / 1024 ** 3).toFixed(1) + ' GB laus'})`;
    if (listavillur.length) detail += ` · náði ekki að lista: ${listavillur.join(' ; ')}`;
    await logRun((fail || vantar.length || plassStopp || listavillur.length) ? 'error' : 'success', detail, started);
    return { statusCode: 200, body: JSON.stringify({ ok: true, backed_up: ok, failed: fail, missing: vantar.length, remaining, total: wanted.length }) };
  } catch (e) {
    await logRun('error', String(e.message || e), started).catch(() => {});
    return { statusCode: 500, body: JSON.stringify({ error: String(e.message || e) }) };
  }
};

// ── enumerate doc paths ─────────────────────────────────────────────────────
async function gatherWantedPaths(listavillur = []) {
  const out = [];
  // samningar — company_attachments lives in the app_settings blob (id=1).
  try {
    const r = await sb('app_settings?id=eq.1&select=settings');
    const rows = await r.json();
    const ca = rows[0] && rows[0].settings && rows[0].settings.company_attachments;
    if (ca && typeof ca === 'object') {
      Object.values(ca).forEach(list => {
        if (Array.isArray(list)) list.forEach(a => {
          if (a && a.path && !/\.(png|jpg|jpeg)$/i.test(a.path)) out.push({ bucket: 'samningar', path: a.path });
        });
      });
    }
  } catch (_) {}
  // efnislisti-pdf — efnislisti_documents.storage_path (skip Drive-hosted rows).
  try {
    let from = 0; const page = 1000;
    while (true) {
      const r = await sb(`efnislisti_documents?storage_path=not.is.null&select=storage_path&limit=${page}&offset=${from}`);
      const rows = await r.json();
      if (!Array.isArray(rows) || !rows.length) break;
      rows.forEach(x => { if (x.storage_path) out.push({ bucket: 'efnislisti-pdf', path: x.storage_path }); });
      if (rows.length < page) break;
      from += page;
    }
  } catch (_) {}
  // Allt sem liggur í skjalafötunum (grunnslóðirnar hér að ofan haldast, líka þær sem vísa á skrá sem er horfin).
  for (const bucket of [...GRUNNFOTUR, ...VIDBOTARFOTUR]) {
    try {
      for (const f of await listaFotu(bucket)) {
        if (bucket === 'samningar' && /\.(png|jpg|jpeg)$/i.test(f.path)) continue;
        out.push({ bucket, path: f.path, size: f.size });
      }
    } catch (e) { listavillur.push(bucket + ' (' + String((e && e.message) || e).slice(0, 100) + ')'); }
  }
  // de-dup within the wanted list (stærðin úr listanum fylgir), grunnföturnar fremst
  const byKey = new Map();
  for (const w of out) { const k = w.bucket + '\n' + w.path; byKey.set(k, Object.assign(byKey.get(k) || {}, w)); }
  const rod = (w) => (GRUNNFOTUR.includes(w.bucket) ? 0 : 1);
  return [...byKey.values()].sort((a, b) => rod(a) - rod(b));
}

// Allar skrár í fötu, möppu fyrir möppu (möppur koma með id = null). 8 listanir samtímis.
async function listaFotu(bucket) {
  const skrar = [], moppur = [''];
  const lista = async (prefix) => {
    for (let offset = 0; ; offset += 1000) {
      const r = await fetch(`${SUPABASE_URL}/storage/v1/object/list/${bucket}`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
      });
      if (!r.ok) throw new Error('list ' + r.status);
      const rows = await r.json();
      for (const x of rows) {
        const path = prefix ? prefix + '/' + x.name : x.name;
        if (x.id === null) moppur.push(path);
        else if (x.name !== '.emptyFolderPlaceholder') skrar.push({ path, size: Number(x.metadata && x.metadata.size) || 0 });
      }
      if (rows.length < 1000) break;
    }
  };
  while (moppur.length) await Promise.all(moppur.splice(0, 8).map(lista));
  return skrar;
}

// Laust pláss í Drive í bætum. Infinity = ótakmarkað, null = náðist ekki að lesa.
async function drivePlass(token) {
  try {
    const r = await fetch('https://www.googleapis.com/drive/v3/about?fields=storageQuota', { headers: { Authorization: `Bearer ${token}` } });
    const q = r.ok ? (await r.json()).storageQuota : null;
    if (!q) return null;
    return q.limit ? Number(q.limit) - Number(q.usage || 0) : Infinity;
  } catch (_) { return null; }
}

async function loadBackedUpKeys() {
  const set = new Set();
  let from = 0; const page = 1000;
  while (true) {
    const r = await sb(`storage_backup_log?select=bucket,path&order=bucket,path&limit=${page}&offset=${from}`);
    const rows = await r.json().catch(() => []);
    if (!Array.isArray(rows) || !rows.length) break;
    rows.forEach(x => set.add(x.bucket + '\n' + x.path));
    if (rows.length < page) break;
    from += page;
  }
  return set;
}

async function downloadObject(bucket, path) {
  const url = `${SUPABASE_URL}/storage/v1/object/${bucket}/` + path.split('/').map(encodeURIComponent).join('/');
  const r = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
  // Supabase Storage svarar 400 („Object not found") eða 404 þegar skráin er ekki til — það er dauð slóð, ekki bilun.
  if (!r.ok) {
    let txt = ''; try { txt = await r.text(); } catch (_) {}
    const vantar = r.status === 404 || (r.status === 400 && /not.?found/i.test(txt));
    return { bytes: null, vantar, status: r.status };
  }
  return { bytes: Buffer.from(await r.arrayBuffer()), vantar: false, status: r.status };
}

// ── Drive helpers (mirror efnislisti-pdf.js) ────────────────────────────────
async function ensureFolder(token, name, parentId) {
  const parentClause = parentId ? ` and '${parentId}' in parents` : '';
  const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${name.replace(/'/g, "\\'")}' and trashed=false${parentClause}`);
  const find = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } });
  const fj = await find.json();
  if (fj.files && fj.files[0]) return fj.files[0].id;
  const meta = { name, mimeType: 'application/vnd.google-apps.folder' };
  if (parentId) meta.parents = [parentId];
  const mk = await fetch('https://www.googleapis.com/drive/v3/files?fields=id&supportsAllDrives=true', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(meta),
  });
  const mj = await mk.json();
  if (!mj.id) throw new Error('Drive folder create failed: ' + JSON.stringify(mj).slice(0, 200));
  return mj.id;
}

async function uploadToDrive(token, folderId, fileName, buf, path) {
  const ending = (/\.([a-z0-9]+)$/i.exec(path) || [])[1];
  const mime = ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    csv: 'text/csv', txt: 'text/plain' })[String(ending || 'pdf').toLowerCase()] || 'application/octet-stream';
  const boundary = 'bh_' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name: fileName, parents: [folderId], mimeType: mime });
  const pre = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
    `--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`, 'utf8');
  const post = Buffer.from(`\r\n--${boundary}--`, 'utf8');
  const multipart = Buffer.concat([pre, buf, post]);
  const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id',
    { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}`, 'Content-Length': String(multipart.length) }, body: multipart });
  const j = await r.json();
  if (!j.id) throw new Error('Drive upload failed: ' + JSON.stringify(j).slice(0, 200));
  return j.id;
}

async function logRun(status, detail, started) {
  return sb('automation_runs', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ job_name: 'storage-backup', status, detail, source: 'netlify', started_at: started }),
  }).catch(() => {});
}
