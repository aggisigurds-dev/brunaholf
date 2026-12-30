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
// samningar eru ekki afritaðar. turbopaint, work3d og reference-images eru ekki hér (turbopaint má endurgera).
// 30.12.2026: postur-vidhengi og skraning (um 5,4 GB af frumgögnum) bættust við, aftast. Þær eru aðeins afritaðar þegar
// tvöföld stærð þess sem eftir er af þeim er laus í Drive; annars bíða þær og keyrsluskráin segir frá.
// Drive deilir kvóta með Gmail: viðbótarföturnar eru aðeins afritaðar meðan meira en VARASJODUR er laus.
//
// 24.12.2026: ein skrá í einu náði um 190 skrám á nóttu; 6.150 biðu og keyrslan sagðist græn. Nú eru SAMHLIDA skrár teknar
// í einu, kvittanir og reikningar fremst og nýjustu skrárnar á undan, og staðan er „warn" meðan eitthvað bíður. Hafni
// Drive vegna hraða bíða allir og reyna aftur. Afritið er aðeins aukið: hér er engu eytt, hvorki í Drive né Storage.
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY + Google OAuth via _google.js.

const { freshAccessToken } = require('./_google');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const ROOT_FOLDER_NAME = 'Slökkvitæki – skjöl backup';
const GRUNNFOTUR = ['samningar', 'efnislisti-pdf'];          // alltaf, eins og áður
const STORFOTUR = ['postur-vidhengi', 'skraning'];
const VIDBOTARFOTUR = ['kostnadur', 'verkbord-files', 'verkstadir', 'verkefnalisti', 'vasinn', 'payday-skjol',
  'verkdagbok', 'eydublod', 'gatt', 'skjaladropp', 'skjalarinn', 'thjonustubeidni-attachments', ...STORFOTUR];
const FOTUROD = ['kostnadur', 'payday-skjol', 'samningar', 'efnislisti-pdf'];   // þessar fyrst, svo hinar
const VARASJODUR = 5 * 1024 ** 3;     // bæti í Drive sem verða að standa laus
const MAX_PER_RUN = 3000;             // safety cap per invocation
const SAMHLIDA = 6;                   // skrár í einu
const MINNI_HAMARK = 96 * 1024 ** 2;  // samanlögð stærð skráa í vinnslu; stærri skrá er tekin ein
const FRESTUR_MS = 12 * 60 * 1000;    // bakgrunnsfall fær 15 mín: engin ný skrá eftir þetta
const ENDIR_MS = 14 * 60 * 1000;      // og ekkert kall lifir lengur en þetta
const TILRAUNIR = 6;                  // á hvert Drive-kall sem er hafnað vegna hraða
const klukka = { nu: () => Date.now(), sofa: (ms) => new Promise((r) => setTimeout(r, ms)) };   // skipt út í prófum
exports._prof = { klukka };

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
  const t0 = klukka.nu();
  try {
    if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('Supabase env vantar');

    // 1) Gather doc paths: the DB references plus everything in the document buckets.
    const listavillur = [];
    haegar.length = 0;
    const wanted = await gatherWantedPaths(listavillur);    // [{bucket, path, size, breytt}]
    // 2) Subtract what's already backed up.
    const done = await loadBackedUpKeys();                  // Set('bucket\npath')
    const pending = wanted.filter(w => !done.has(lykill(w)));
    const listar = (listavillur.length ? ' · náði ekki að lista: ' + listavillur.join(' ; ') : '')
      + (haegar.length ? ' · hæg listun: ' + haegar.join(' ; ') : '');

    if (dry) {
      await logRun(listavillur.length ? 'error' : pending.length ? 'warn' : 'success', `DRY: ${pending.length} pending af ${wanted.length} skjölum` + listar, started);
      return { statusCode: 200, body: JSON.stringify({ ok: true, dry: true, wanted: wanted.length, pending: pending.length }) };
    }
    if (!pending.length) {
      await logRun(listavillur.length ? 'error' : 'success', `Ekkert nýtt — ${wanted.length} skjöl þegar afrituð` + listar, started);
      return { statusCode: 200, body: JSON.stringify({ ok: true, backed_up: 0, total: wanted.length }) };
    }

    // 3) Drive: ensure root + per-bucket subfolders.
    const drive = drivetenging(await freshAccessToken(), t0 + ENDIR_MS);
    const rootId = await ensureFolder(drive, ROOT_FOLDER_NAME, null);
    const moppur = {};   // ein sókn per fötu, annars yrðu til tvær möppur þegar tvær skrár byrja samtímis
    const mappa = (bucket) => moppur[bucket] || (moppur[bucket] = ensureFolder(drive, bucket, rootId).catch((e) => { delete moppur[bucket]; throw e; }));
    let laust = await drivePlass(drive);   // null = óþekkt → aðeins grunnföturnar
    const storEftir = pending.reduce((n, w) => n + (STORFOTUR.includes(w.bucket) ? w.size || 0 : 0), 0);
    const storBida = !(laust != null && laust >= 2 * storEftir);

    // 4) Copy each pending object: download from Supabase → upload to Drive → log.
    // 16.11.2026: keyrslan sagði aðeins „6 villur" hverja nótt frá 11.11 og enginn vissi hvaða skrár. Þær voru sex
    // viðhengisfærslur sem vísuðu á skrá sem er ekki lengur í geymslu (dauð slóð) — ekki bilun í afrituninni. Nú er
    // „finnst ekki í geymslu" talið sér og slóðirnar skrifaðar í keyrsluskrána, og raunveruleg villa ber skilaboðin sín.
    let fail = 0, plassStopp = 0, haett = '', naest = 0, iVinnslu = 0;
    const lokid = new Set(), vantar = [], villur = [];
    const bidrod = pending.slice(0, MAX_PER_RUN);

    const afrita = async (item) => {
      const slod = item.bucket + '/' + item.path;
      const d = await downloadObject(item.bucket, item.path, drive.eftir(60000));
      if (d.vantar) { vantar.push(slod); return; }
      if (!d.bytes) { fail++; villur.push(slod + ' (sókn ' + d.status + ')'); return; }
      const name = (item.path.split('/').pop() || 'skjal').replace(/^\d+_/, '');
      const driveId = await uploadToDrive(drive, await mappa(item.bucket), name, d.bytes, item.path, lysing(item));
      if (laust != null) laust -= d.bytes.length;
      await skraAfrit({ bucket: item.bucket, path: item.path, drive_file_id: driveId, size_bytes: d.bytes.length, backed_up_at: new Date().toISOString() });
      lokid.add(lykill(item));
    };
    const vinnumadur = async () => {
      while (naest < bidrod.length && !haett && klukka.nu() - t0 <= FRESTUR_MS) {
        const item = bidrod[naest], staerd = item.size || 0;
        if (iVinnslu && iVinnslu + staerd > MINNI_HAMARK) { await klukka.sofa(200); continue; }
        naest++;
        if (!GRUNNFOTUR.includes(item.bucket) && !(laust != null && laust - iVinnslu - staerd > VARASJODUR)) { plassStopp++; continue; }
        if (storBida && STORFOTUR.includes(item.bucket)) { plassStopp++; continue; }
        iVinnslu += staerd;
        try { await afrita(item); } catch (e) {
          if (e && e.haetta) haett = haett || e.haetta;
          fail++; villur.push(item.bucket + '/' + item.path + ' (' + String((e && e.message) || e).slice(0, 120) + ')');
        } finally { iVinnslu -= staerd; }
      }
    };
    await Promise.all(Array.from({ length: SAMHLIDA }, vinnumadur));

    const ok = lokid.size;
    const remaining = pending.length - ok - vantar.length;
    const stutt = l => l.slice(0, 8).join(' ; ') + (l.length > 8 ? ' ; +' + (l.length - 8) + ' til viðbótar' : '');
    let detail = `Afritað ${ok} skjöl í Drive (${fail} villur, ${remaining} eftir)`;
    if (remaining) {
      const dautt = new Set(vantar), fotur = {};
      for (const w of pending) if (!lokid.has(lykill(w)) && !dautt.has(w.bucket + '/' + w.path)) fotur[w.bucket] = (fotur[w.bucket] || 0) + 1;
      detail += ' · eftir: ' + Object.entries(fotur).map(([b, n]) => b + ' ' + n).join(', ');
    }
    if (haett) detail += ` · hætt fyrr: ${haett}`;
    if (vantar.length) detail += ` · ${vantar.length} skráð á fyrirtæki en finnast EKKI í geymslu (dauð slóð — laga færsluna, ekki afritunina): ${stutt(vantar)}`;
    if (villur.length) detail += ` · villur: ${stutt(villur)}`;
    if (plassStopp) detail += ` · ${plassStopp} bíða vegna pláss í Drive`;
    detail += ` · laust í Drive: ${laust == null ? 'óþekkt' : laust === Infinity ? 'ótakmarkað' : (laust / 1024 ** 3).toFixed(1) + ' GB'}`;
    detail += listar;
    // „warn" = keyrslan gekk en eitthvað bíður næstu keyrslu. Grænt aðeins þegar allt er afritað.
    const stada = (fail || vantar.length || plassStopp || listavillur.length) ? 'error' : remaining > 0 ? 'warn' : 'success';
    await logRun(stada, detail, started);
    return { statusCode: 200, body: JSON.stringify({ ok: true, backed_up: ok, failed: fail, missing: vantar.length, remaining, total: wanted.length }) };
  } catch (e) {
    await logRun('error', String(e.message || e), started).catch(() => {});
    return { statusCode: 500, body: JSON.stringify({ error: String(e.message || e) }) };
  }
};

const lykill = (w) => w.bucket + '\n' + w.path;

// Lýsing Drive-skrárinnar: „<fata>/<slóð> md5:<md5>". Afritið segir þá sjálft hvaðan skráin kom þótt storage_backup_log tapist.
const LYSING_HAMARK = 1000;           // stafir af slóð; lengsta slóðin er 192 (mælt 30.12.2026)
function lysing(w) {
  const slod = [...(w.bucket + '/' + w.path)];
  return (slod.length > LYSING_HAMARK ? slod.slice(0, LYSING_HAMARK).join('') + '…' : slod.join('')) + (w.md5 ? ' md5:' + w.md5 : '');
}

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
        out.push({ bucket, path: f.path, size: f.size, breytt: f.breytt, md5: f.md5 });
      }
    } catch (e) { listavillur.push(bucket + ' (' + String((e && e.message) || e).slice(0, 100) + ')'); }
  }
  // de-dup within the wanted list (stærð og dagsetning úr listanum fylgja). Röðin: FOTUROD, svo hinar; nýjasta skráin fremst.
  const byKey = new Map();
  for (const w of out) { const k = lykill(w); byKey.set(k, Object.assign(byKey.get(k) || {}, w)); }
  const rodin = [...new Set([...FOTUROD, ...GRUNNFOTUR, ...VIDBOTARFOTUR])];
  return [...byKey.values()].sort((a, b) => rodin.indexOf(a.bucket) - rodin.indexOf(b.bucket)
    || String(b.breytt || '').localeCompare(String(a.breytt || '')));
}

const skra = (path, x) => ({ path, size: Number(x.metadata && x.metadata.size) || 0, breytt: x.updated_at || x.created_at || '',
  md5: (/^"?([0-9a-f]{32})"?$/.exec((x.metadata && x.metadata.eTag) || '') || [])[1] });   // eTag er md5 nema skráin hafi komið í hlutum
const erGervi = (path) => /(^|\/)\.emptyFolderPlaceholder$/.test(path);
const listakall = async (slod, body) => {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${slod}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw Object.assign(new Error('list ' + r.status), { status: r.status });
  return r.json();
};

// Allar skrár í fötu. Flati listinn (list-v2) er ~1.000 skrár í kalli; möppugangan var eitt kall per möppu, um 5.000 köll og
// 4 mínútur af keyrslunni. Svari flati listinn ekki eins og hann á að gera, eða sé hann tómur, er gengið möppu fyrir möppu.
// 30.12.2026: Storage skilar slóðinni í `name`, ekki `key`. Hverju svari var því hafnað þegjandi og möppugangan keyrð
// þrisvar á nóttu (~4.500 köll); 30.12 kl. 01:05 fraus gagnagrunnurinn undir henni. Nú sést í keyrsluskránni ef gangan er
// notuð, og sé geymslan sjálf í vanda (429, 5xx, tímafall) er fötunni sleppt í stað þess að bæta þúsundum kalla á hana.
const slodHlutar = (x) => (typeof x.key === 'string' ? x.key : x.name);
const iVanda = (e) => !!e && (e.status === 429 || e.status >= 500 || e.name === 'TimeoutError' || e.name === 'AbortError');
const haegar = [];   // fötur sem þurfti að ganga möppu fyrir möppu í þessari keyrslu
async function listaFotu(bucket) {
  try {
    const skrar = [];
    for (let cursor; ;) {
      const j = await listakall('list-v2/' + bucket, { prefix: '', limit: 1000, with_delimiter: false, ...(cursor ? { cursor } : {}) });
      if (!j || !Array.isArray(j.objects) || j.objects.some((x) => typeof slodHlutar(x) !== 'string')) throw new Error('óvænt snið');
      for (const x of j.objects) if (!erGervi(slodHlutar(x))) skrar.push(skra(slodHlutar(x), x));
      if (!j.hasNext) break;
      if (!j.nextCursor || j.nextCursor === cursor) throw new Error('bendil vantar');
      cursor = j.nextCursor;
    }
    if (skrar.length) return skrar;
  } catch (e) {
    if (iVanda(e)) throw e;
    haegar.push(bucket + ' (' + String((e && e.message) || e).slice(0, 60) + ')');
  }
  return gangaMoppur(bucket);
}

// Möppu fyrir möppu (möppur koma með id = null). 8 listanir samtímis.
async function gangaMoppur(bucket) {
  const skrar = [], moppur = [''];
  const lista = async (prefix) => {
    for (let offset = 0; ; offset += 1000) {
      const rows = await listakall('list/' + bucket, { prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } });
      for (const x of rows) {
        const path = prefix ? prefix + '/' + x.name : x.name;
        if (x.id === null) moppur.push(path);
        else if (!erGervi(path)) skrar.push(skra(path, x));
      }
      if (rows.length < 1000) break;
    }
  };
  while (moppur.length) await Promise.all(moppur.splice(0, 8).map(lista));
  return skrar;
}

// Laust pláss í Drive í bætum. Infinity = ótakmarkað, null = náðist ekki að lesa.
async function drivePlass(drive) {
  try {
    const q = (await drive.json('https://www.googleapis.com/drive/v3/about?fields=storageQuota')).storageQuota;
    if (!q) return null;
    return q.limit ? Number(q.limit) - Number(q.usage || 0) : Infinity;
  } catch (_) { return null; }
}

// Bregðist lesturinn stoppar keyrslan: hálfur listi yfir það sem er þegar afritað myndi hlaða sömu skránum upp aftur.
async function loadBackedUpKeys() {
  const set = new Set();
  let from = 0; const page = 1000;
  while (true) {
    const r = await sb(`storage_backup_log?select=bucket,path&order=bucket,path&limit=${page}&offset=${from}`);
    const rows = r.ok ? await r.json() : null;
    if (!Array.isArray(rows)) throw new Error('Náði ekki að lesa hvað er þegar afritað (' + r.status + ')');
    rows.forEach(x => set.add(lykill(x)));
    if (rows.length < page) break;
    from += page;
  }
  return set;
}

// Skrá í Drive sem er ekki skráð hér yrði afrituð aftur næstu nótt, svo skráningin fær tvær tilraunir og bilun hennar er villa.
async function skraAfrit(rod) {
  for (let t = 1; ; t++) {
    const r = await sb('storage_backup_log', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rod) }).catch(() => null);
    if (r && r.ok) return;
    if (t === 2) throw new Error('komið í Drive en skráningin brást ' + (r ? r.status : ''));
    await klukka.sofa(1000);
  }
}

async function downloadObject(bucket, path, frestur) {
  const url = `${SUPABASE_URL}/storage/v1/object/${bucket}/` + path.split('/').map(encodeURIComponent).join('/');
  const r = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, signal: AbortSignal.timeout(frestur) });
  // Supabase Storage svarar 400 („Object not found") eða 404 þegar skráin er ekki til — það er dauð slóð, ekki bilun.
  if (!r.ok) {
    let txt = ''; try { txt = await r.text(); } catch (_) {}
    const vantar = r.status === 404 || (r.status === 400 && /not.?found/i.test(txt));
    return { bytes: null, vantar, status: r.status };
  }
  return { bytes: Buffer.from(await r.arrayBuffer()), vantar: false, status: r.status };
}

// ── Drive helpers (mirror efnislisti-pdf.js) ────────────────────────────────
// Eitt lyklasett og ein sameiginleg bið fyrir alla: hafni Drive einum vegna hraða bíða hinir líka.
function drivetenging(token, endir) {
  let bidTil = 0;
  const eftir = (ms) => {
    const t = Math.min(ms, endir - klukka.nu());
    if (t < 1000) throw new Error('tíminn búinn');
    return t;
  };
  const json = async (url, init = {}, frestur = 30000) => {
    let endurnyjad = false;
    for (let t = 1; ; t++) {
      while (bidTil > klukka.nu()) await klukka.sofa(Math.min(bidTil - klukka.nu(), eftir(120000)) + Math.floor(Math.random() * 300));
      const r = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(eftir(frestur)) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) return j;
      const texti = JSON.stringify(j).slice(0, 400);
      if (r.status === 401 && !endurnyjad) { endurnyjad = true; token = await freshAccessToken(); continue; }
      const villa = new Error('Drive ' + r.status + ': ' + texti.slice(0, 160));
      if (/storageQuotaExceeded/.test(texti)) { villa.haetta = 'Drive er fullt'; throw villa; }
      const hradi = r.status === 429 || (r.status === 403 && /rateLimitExceeded/i.test(texti));
      if (!hradi && r.status < 500) throw villa;
      if (t >= TILRAUNIR) { if (hradi) villa.haetta = 'Drive hafnar vegna hraða'; throw villa; }
      const bedid = Number(r.headers && r.headers.get && r.headers.get('retry-after')) * 1000 || 0;
      bidTil = Math.max(bidTil, klukka.nu() + Math.max(bedid, 1000 * 2 ** t));
    }
  };
  return { json, eftir };
}

async function ensureFolder(drive, name, parentId) {
  const parentClause = parentId ? ` and '${parentId}' in parents` : '';
  const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${name.replace(/'/g, "\\'")}' and trashed=false${parentClause}`);
  const fj = await drive.json(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive&supportsAllDrives=true&includeItemsFromAllDrives=true`);
  if (fj.files && fj.files[0]) return fj.files[0].id;
  const meta = { name, mimeType: 'application/vnd.google-apps.folder' };
  if (parentId) meta.parents = [parentId];
  const mj = await drive.json('https://www.googleapis.com/drive/v3/files?fields=id&supportsAllDrives=true', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta),
  });
  if (!mj.id) throw new Error('Drive folder create failed: ' + JSON.stringify(mj).slice(0, 200));
  return mj.id;
}

async function uploadToDrive(drive, folderId, fileName, buf, path, description) {
  const ending = (/\.([a-z0-9]+)$/i.exec(path) || [])[1];
  const mime = ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    csv: 'text/csv', txt: 'text/plain' })[String(ending || 'pdf').toLowerCase()] || 'application/octet-stream';
  const boundary = 'bh_' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name: fileName, parents: [folderId], mimeType: mime, description });
  const pre = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
    `--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`, 'utf8');
  const post = Buffer.from(`\r\n--${boundary}--`, 'utf8');
  const multipart = Buffer.concat([pre, buf, post]);
  const j = await drive.json('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id',
    { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}`, 'Content-Length': String(multipart.length) }, body: multipart }, 90000);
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
