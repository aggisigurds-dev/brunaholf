// reikningar-read.js — Bakendi "Reikningalesari": reads the SENT Slökkvitæki
// invoice PDFs in a Drive folder and extracts, per invoice:
//   Fyrirtækjanafn · Heimilisfang · Kennitala · Reikningsnúmer (R-108285) ·
//   Dagsetning · Heildarupphæð
//
//   GET /api/reikningar-read?folder=ID[&dry=1][&limit=6][&offset=N]
//
// Filename-led: the renamer writes "Fyrirtæki - R NNNNNN - DD.MM.YY.pdf", which
// is the reliable source for company / invoice number / date (the dkPlus PDF
// text interleaves two columns, so content regexes grab the wrong number). PDF
// content gives the customer kt + heildarupphæð, and fills gaps for unrenamed
// "Nóta-…" exports. Kreditreikningar are detected and tagged (doc_type
// 'kreditreikningur' so they don't inflate the reikningur counter). Batched by
// `offset`; non-dry upserts customer_documents. Dedup: drive_file_id, and for a
// new file also the invoice number (_tvitak.js) — a second copy is not inserted.

const pdf = require('pdf-parse');
const { freshAccessToken, json, cors } = require('./_google');
const { sitesForBase, resolveSite, siteWriteAllowed, vidskiptategundSkjals } = require('./_spine');
const KV = require('./_ktvorn');
const { finnaTvitak, stolpaNumer } = require('./_tvitak');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ISSUER_KT = '6005080400';
const DEFAULT_FOLDER = '1FHHX99LRB_9w_LqwHIY57T4l9mLMID7p'; // Reikningar - Invoices (canonical)

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });

  // Customer picker list for the editable Viðskiptavinur match (UI autocomplete).
  if (event.httpMethod === 'GET' && (event.queryStringParameters || {}).customers === '1') {
    // 21.09.2026 (úttekt): Range '0-4999' skilaði aðeins fyrstu 1000 (customers_base er 1.164 raðir) —
    // blaðað 1000 í senn; villa → 502 með skýringu, ekki „200 + tómur listi". order fær id sem jafnteflisbrjót.
    try {
      const customers = [];
      for (let from = 0; ; from += 1000) {
        const r = await fetch(`${SUPABASE_URL}/rest/v1/customers_base?select=id,nafn,kennitala&order=nafn.asc,id.asc`, { headers: sbHeaders({ Range: `${from}-${from + 999}`, 'Range-Unit': 'items' }) });
        if (!r.ok) throw new Error('customers_base: ' + r.status + ' ' + (await r.text()).slice(0, 200));
        const page = await r.json();
        if (!Array.isArray(page)) throw new Error('customers_base: óvænt svar');
        customers.push(...page);
        if (page.length < 1000) break;
      }
      return json(200, { customers });
    } catch (e) { return json(502, { error: String(e.message || e) }); }
  }
  // Manual override of one invoice's customer link (change company / mark wrong).
  if (event.httpMethod === 'POST') {
    let body = {}; try { body = JSON.parse(event.body || '{}'); } catch {}
    if (body.action === 'create') return await createCompany(body);
    if (!body.drive_file_id) return json(400, { error: 'drive_file_id required' });
    const yr = body.year || (body.doc_date ? parseInt(String(body.doc_date).slice(0, 4), 10) : null);
    try {
      const row = {
        customer_base_id: body.customer_base_id || null,
        doc_type: 'reikningur', year: yr, drive_file_id: body.drive_file_id,
        source: 'gdrive', found_by: 'manual',
        amount: body.total || null, invoice_number: body.invoice_number || null,
        doc_date: body.doc_date || null, customer_name: body.customer_name || null,
        notes: (body.customer_base_id ? 'Handvirk tenging' : 'Handvirkt: aftengt') + (body.invoice_number ? (' · ' + body.invoice_number) : ''),
      };
      // vidskiptategund (Pakki 8): handvirka leiðin stimplar líka — sölu-erfð
      // eftir númeri; sett gildi aldrei yfirskrifað.
      try {
        const exT = await fetch(`${SUPABASE_URL}/rest/v1/customer_documents?drive_file_id=eq.${encodeURIComponent(body.drive_file_id)}&select=vidskiptategund&limit=1`, { headers: sbHeaders() });
        const exRows = await exT.json().catch(() => []);
        if (!(Array.isArray(exRows) && exRows[0] && exRows[0].vidskiptategund)) {
          row.vidskiptategund = await vidskiptategundSkjals({ inv: body.invoice_number });
        }
      } catch (_) {}
      await upsertDoc(row);
      return json(200, { ok: true });
    } catch (e) { return json(500, { error: String(e.message || e) }); }
  }

  const p = event.queryStringParameters || {};
  const folder = (p.folder || DEFAULT_FOLDER).trim();
  const dry = p.dry === '1' || p.dry === 'true';
  const limit = Math.min(parseInt(p.limit || '6', 10) || 6, 12);
  const offset = Math.max(parseInt(p.offset || '0', 10) || 0, 0);

  let token;
  try { token = await freshAccessToken(); }
  catch (e) { return json(401, { error: e.message }); }

  const stats = { folder, dry, scanned: 0, indexed: 0, dupSkip: 0, notInvoice: 0, errors: 0, rows: [] };

  try {
    const files = await listPdfs(folder, token);
    stats.total = files.length;
    stats.offset = offset;
    const slice = files.slice(offset, offset + limit);
    for (const f of slice) {
      stats.scanned++;
      try {
        const text = await readPdfText(f.id, token);
        const norm = (text || '').replace(/\s+/g, ' ');

        const fn = parseFilename(f.name);                       // {company,number,date,kredit}
        const kredit = fn.kredit || /kredit\s*reikning|kreditreikning/i.test(norm);
        let kt = customerKt(norm) || customerKtFromName(f.name);
        const base = kt ? await matchBase(kt) : null;

        const invoice_number = fn.number || extractInvoiceNumberText(text);
        const date = fn.date || extractDate(text);
        const year = date ? parseInt(date.slice(0, 4), 10) : extractYear(norm);
        const total = extractTotal(text);
        // Company: the matched customer's canonical name first (so messy file
        // stems like "X_reikn_106883_05-2025" become the real name), then the
        // clean filename segment, then the PDF bill-to block.
        const company = (base && base.nafn) || fn.company || extractCompanyText(text) || '';
        const address = extractAddress(text, f.name, kt);
        // Tengireglan (_spine): staðurinn AÐEINS með sönnun (stimpill / einn staður /
        // heimilisfang úr skráarheiti EÐA PDF-innihaldi) — annars ósnert, aldrei giskað.
        let site = null, fjolstada = false;
        if (base) { try { const stadir = await sitesForBase(base.id); fjolstada = stadir.length > 1; site = resolveSite(f.name, stadir, address); } catch (_) {} }

        // Need at least one real signal to count it as an invoice.
        if (!kt && !invoice_number && !total) { stats.notInvoice++; continue; }

        const row = {
          fileId: f.id, file: f.name,
          company, address, kt: kt ? dash(kt) : '', invoice_number,
          date, total, year, kredit,
          base_id: base ? base.id : null, base_name: base ? base.nafn : null,
          site_id: site ? site.id : null, site_name: site ? site.nafn : null,
        };
        stats.rows.push(row);

        if (!dry) {
          const skrad = await alreadyIndexed(f.id);
          if (skrad) { stats.dupSkip++; }
          else {
            // Ný skrá fyrir reikning sem þegar er skráður undir annarri skrá → ekkert sett inn.
            const til = await finnaTvitak({ url: SUPABASE_URL, headers: sbHeaders(), invoice_number, baseId: base ? base.id : null, amount: total, kredit, date, driveFileId: f.id });
            if (til) { stats.dupSkip++; row.duplicate_of = til.id; continue; }
          }
          const docRow = {
            customer_base_id: base ? base.id : null,
            doc_type: 'reikningur', year, drive_file_id: f.id,  // CHECK allows samningur/uttektarskyrsla/reikningur only; KREDIT is flagged in notes
            source: 'gdrive', found_by: 'code',
            amount: total, invoice_number, doc_date: date, customer_name: company,
            notes: (kredit ? 'KREDIT · ' : '') + (company || cleanStem(f.name)) + (address ? ', ' + address : '')
                 + (kt ? ' · kt ' + dash(kt) : '') + (invoice_number ? ' · ' + invoice_number : '') + (base ? '' : ' · RESOLVE'),
          };
          // fyrirtaeki_id fylgir AÐEINS þegar hann er sannaður OG má skrifast
          // (merge-upsert má aldrei núlla/yfirskrifa stað sem er þegar réttur).
          if (site && await siteWriteAllowed(f.id, site)) docRow.fyrirtaeki_id = site.id;
          // Ný röð hjá fjölstaða-félagi án sönnunar um stað: spurt („vantar stað"), aldrei giskað.
          else if (!skrad && !site && fjolstada) docRow.needs_site = true;
          // vidskiptategund (Pakki 8): stimpluð við innlestur — sala → línur →
          // búðarmappa (folder-inn sem verið er að lesa) → ovisst. Sett gildi
          // á fyrirliggjandi röð er ALDREI yfirskrifað (merge-upsert skrifar
          // hvern sendan dálk, svo dálkurinn er felldur úr þegar gildi er til).
          try {
            const exT = await fetch(`${SUPABASE_URL}/rest/v1/customer_documents?drive_file_id=eq.${encodeURIComponent(f.id)}&select=vidskiptategund&limit=1`, { headers: sbHeaders() });
            const exRows = await exT.json().catch(() => []);
            if (!(Array.isArray(exRows) && exRows[0] && exRows[0].vidskiptategund)) {
              docRow.vidskiptategund = await vidskiptategundSkjals({ inv: invoice_number, text: norm, folderIds: [folder] });
            }
          } catch (_) {}
          await upsertDoc(docRow);
          stats.indexed++;
        }
      } catch (e) { stats.errors++; }
    }
    stats.processed = slice.length;
    stats.nextOffset = (offset + slice.length < files.length) ? offset + slice.length : null;
  } catch (e) {
    return json(500, { error: e.message, stats });
  }
  return json(200, stats);
};

// ── Drive ────────────────────────────────────────────────────────────────────
// Walk the folder TREE (BFS) — the master folder is now organised into <ár>/
// subfolders, so a direct-children-only listing would find nothing.
async function listPdfs(folder, token) {
  const out = [], queue = [folder], seen = new Set();
  while (queue.length) {
    const fid = queue.shift();
    if (seen.has(fid)) continue; seen.add(fid);
    let pageToken = null;
    do {
      const params = new URLSearchParams({
        q: `'${fid.replace(/'/g, "\\'")}' in parents and trashed=false`,
        fields: 'files(id,name,mimeType),nextPageToken',
        pageSize: '200', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', corpora: 'allDrives',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const r = await fetch('https://www.googleapis.com/drive/v3/files?' + params, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error('Drive list ' + r.status + ' ' + (await r.text()).slice(0, 200));
      const d = await r.json();
      for (const f of (d.files || [])) {
        if (f.mimeType === 'application/vnd.google-apps.folder') { queue.push(f.id); continue; }
        if (/pdf$/i.test(f.name) || f.mimeType === 'application/pdf') out.push(f);
      }
      pageToken = d.nextPageToken;
    } while (pageToken);
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'is'));
  return out;
}
async function readPdfText(id, token) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return '';
  const buf = Buffer.from(await r.arrayBuffer());
  const d = await pdf(buf).catch(() => null);
  let text = d ? d.text : '';
  // dkPlus invoices carry a text layer that pdf-parse@1.1.1 cannot decode (it
  // returns empty), so kt/heildarupphæð/heimilisfang came back blank. Fall back
  // to Google Drive's own extractor: copy the PDF into a temporary Google Doc
  // (Drive extracts/OCRs the text), export it as plain text, then delete the
  // temp doc. The existing regexes then parse it normally.
  if ((text || '').replace(/\s/g, '').length < 25) {
    const viaG = await driveExtractText(id, token).catch(() => '');
    if (viaG && viaG.replace(/\s/g, '').length >= 25) text = viaG;
  }
  return text;
}
// Drive-side text extraction fallback (handles PDFs pdf-parse can't read).
async function driveExtractText(id, token) {
  const cp = await fetch('https://www.googleapis.com/drive/v3/files/' + id + '/copy?supportsAllDrives=true&fields=id', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'tmp-ocr-' + id, mimeType: 'application/vnd.google-apps.document' }),
  });
  if (!cp.ok) return '';
  const doc = await cp.json();
  if (!doc || !doc.id) return '';
  let text = '';
  try {
    const ex = await fetch('https://www.googleapis.com/drive/v3/files/' + doc.id + '/export?mimeType=text/plain', { headers: { Authorization: `Bearer ${token}` } });
    if (ex.ok) text = await ex.text();
  } catch (_) {}
  // Best-effort cleanup — don't block the response on the delete.
  fetch('https://www.googleapis.com/drive/v3/files/' + doc.id + '?supportsAllDrives=true', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  return text;
}

// ── Filename (primary) ────────────────────────────────────────────────────────
// "Fyrirtæki - R 108285 - 05.05.26.pdf" → {company, number:'R-108285', date:'2026-05-05'}
function parseFilename(name) {
  const base = cleanStem(name);
  const out = { company: '', number: '', date: '', kredit: /kredit/i.test(base) };
  const segs = base.split(/\s+-\s+/).map(s => s.trim()).filter(Boolean);
  for (const s of segs) {
    if (!out.number && /^R[\s\-_]?\d{4,7}$/i.test(s)) out.number = 'R-' + s.replace(/\D/g, '');
    else if (!out.date && /^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(s)) out.date = isoDate(s);
  }
  // InExchange-style stems carry the number inline: "X_reikn_105530_07-2024".
  if (!out.number) { const m = base.match(/reikn[_\s-]*(\d{4,7})/i); if (m) out.number = 'R-' + m[1]; }
  // Company = first segment, unless it's a raw export stem (Nóta/Kredit/
  // Reikningur), an R-number, a date, or a pure number. Names may legitimately
  // start with a digit ("17.júní Torg", "17 sundlaug") so don't reject those.
  let first = segs[0] || '';
  first = first.replace(/[_\s-]*reikn[_\s-]*\d[\d_\s.-]*(\(\d+\))?$/i, '').trim(); // strip "_reikn_105530_07-2024 (1)" tail
  if (first
      && !/^(nóta|nota|kredit|reikningur)\b/i.test(first)
      && !/^R[\s\-_]?\d{4,7}$/i.test(first)
      && !/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(first)
      && !/^\d{4,}$/.test(first)
      && !/^#/.test(first)) out.company = first;
  return out;
}
function cleanStem(name) { return String(name || '').replace(/\.pdf$/i, '').trim(); }
function isoDate(s) {
  const m = String(s).match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (!m) return '';
  const y = m[3].length === 2 ? '20' + m[3] : m[3];
  return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
}

// ── PDF content (fallback / kt + total) ───────────────────────────────────────
function allKts(s) { const out = []; const re = /\b(\d{6})-?(\d{4})\b/g; let m; while ((m = re.exec(s))) out.push(m[1] + m[2]); return out; }
function customerKt(s) { for (const kt of allKts(s)) if (kt !== ISSUER_KT) return kt; return null; }
function customerKtFromName(name) { for (const kt of allKts(String(name || ''))) if (kt !== ISSUER_KT) return kt; return null; }

// dkPlus numbers are 6 digits (10xxxx). Exclude kt fragments ("531175-2719").
function extractInvoiceNumberText(text) {
  let m = text.match(/Reikningur\s*nr\.?\s*:?\s*(\d{4,7})\b/i);
  if (m) return 'R-' + m[1];
  // „Skilmáli1↵107628" felldi Stólpa-númerin út í leitinni hér að neðan (mælt 16.12.2026: 0 af 250).
  const s = stolpaNumer(text);
  if (s) return 'R-' + s;
  const re = /\b(1\d{5})\b(?!-?\d{4})/g; let x;
  while ((x = re.exec(text))) { const before = text.slice(Math.max(0, x.index - 7), x.index); if (!/\d[-\s]?$/.test(before)) return 'R-' + x[1]; }
  return '';
}
function extractDate(text) {
  let m = text.match(/Dagsetning\s*:?\s*(\d{1,2})\.(\d{1,2})\.(\d{2,4})/i);
  if (!m) m = text.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})\b/);
  if (!m) return '';
  const y = m[3].length === 2 ? '20' + m[3] : m[3];
  return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
}
function extractYear(s) {
  let m = s.match(/\b\d{1,2}\.\d{1,2}\.(\d{2})\b/); if (m) return 2000 + parseInt(m[1], 10);
  m = s.match(/\b(20\d{2})\b/); if (m) return parseInt(m[1], 10);
  return null;
}
// Heildarupphæð m. vsk = talan við „Til greiðslu". Vanti hana: stærsta ISK-sniðna talan (N.NNN, svo númer og kt
// teljist ekki). Stærsta talan eins og sér er röng á afsláttarreikningi (samtalan fyrir afslátt er stærri).
function extractTotal(text) {
  const kw = text.match(/Til\s*greiðslu\s*(?:ISK\s*)?:?\s*(?:kr\.?)?\s*([\d.]{4,})/i);
  if (kw) { const n = parseInt(kw[1].replace(/\./g, ''), 10); if (Number.isFinite(n) && n > 0) return n; }
  let best = 0;
  const re = /\b\d{1,3}(?:\.\d{3})+\b/g; let m;
  while ((m = re.exec(text))) { const n = parseInt(m[0].replace(/\./g, ''), 10); if (n > best) best = n; }
  return best || null;
}
// Bill-to company from the PDF: first letter-bearing line after the issuer block
// and before the customer kt, skipping labels. (Used only when the filename and
// the kt-match both come up empty.)
function extractCompanyText(text) {
  const lines = String(text || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const isIssuer = l => /slökkvitæki|brunakerfi|helluhraun|vsk\s*nr|kt:\s*600508|600508-?0400/i.test(l);
  const isLabel = l => /^(reikningur|kreditreikningur|dagsetning|greiðsl|afh\.?skilm|starfsma|tilvísun|tilvisun|ra[ðd]nr|seljandi|greiðandi|kaupandi|vörunúmer|móttek|samtals|til\s*greiðslu|kt\.?|pósthólf|sími|netfang)/i.test(l);
  let started = false;
  for (const l of lines) {
    if (isIssuer(l)) { started = true; continue; }
    if (!started) continue;
    if (/^reikningur|kreditreikningur/i.test(l)) break;
    if (isLabel(l)) continue;
    if (!/[A-Za-zÁÉÍÓÚÝÆÖÞÐáéíóúýæöþð]/.test(l)) continue;
    if (l.replace(/\D/g, '').length >= 7) continue;
    if (l.length > 60) continue;
    return l.replace(/\s+/g, ' ').trim();
  }
  return '';
}
// Customer address: the postcode/city line in the bill-to block + the street
// line above it. Issuer line identified by "Helluhraun" (NOT by "220
// Hafnarfj…", since customers in Hafnarfjörður share that postcode).
// Customer address. The dkPlus bill-to block reads top-down:
//   Fyrirtæki / Gata / Póstnúmer Bær / Kennitala
// so the most reliable anchor is the CUSTOMER kt line — the address is the
// 1-2 lines directly above it (the issuer's "220 Hafnarfjörður" sits ABOVE
// the issuer kt, never above the customer's). Falls back to a forward-scan
// past the issuer block ("Helluhraun"), then to the filename segment.
// Customer address — layout-agnostic: scan the WHOLE text for
// "Street NN[, ]NNN City" pairs (street word(s) + house number, then postcode
// + city), skipping the issuer's own "Helluhrauni 10 220 Hafnarfjörður". This
// survives both PDF layouts (dkPlus export = separate lines; InExchange =
// "12.07.24 Álfabakka 14 109 Reykjavík" merged inline) because it doesn't
// depend on line order at all.
function extractAddress(text, fileName, custKt) {
  const t = String(text || '');
  const pairRe = /([A-ZÁÉÍÓÚÝÆÖÞÐ][A-Za-zÁÉÍÓÚÝÆÖÞÐáéíóúýæöþð.\-]*(?:[^\S\n]+[A-Za-zÁÉÍÓÚÝÆÖÞÐáéíóúýæöþð.\-]+){0,3}[^\S\n]+\d{1,4}(?:[^\S\n]*[-–][^\S\n]*\d{1,4})?[a-dA-D]?)[,\s]+(\d{3}[^\S\n]+[A-ZÁÉÍÓÚÝÆÖÞÐ][a-záéíóúýæöþð]+(?:bær|borg)?)/g;
  let m;
  while ((m = pairRe.exec(t))) {
    const street = m[1].replace(/\s+/g, ' ').trim();
    const city = m[2].replace(/\s+/g, ' ').trim();
    if (/helluhraun|slökkvitæki|brunakerfi|vsk\s*nr/i.test(street)) continue;   // issuer
    if (/^(reikningur|kreditreikningur|dagsetning|krafa|skilmáli|raðnr|radnr)/i.test(street)) continue;
    return street + ', ' + city;
  }
  // Fallback: a lone "Pósthólf NNNN" + city, anywhere outside the issuer line.
  const pb = t.match(/(Pósthólf\s+\d{1,5})[,\s]+(\d{3}\s+[A-ZÁÉÍÓÚÝÆÖÞÐ][a-záéíóúýæöþð]+)/i);
  if (pb) return pb[1] + ', ' + pb[2];
  // Filename "Company - Address - kt - …"
  const seg = cleanStem(fileName).split(/\s+-\s+/).map(s => s.trim());
  const ktIdx2 = seg.findIndex(p => /^\d{6}-?\d{4}$/.test(p));
  return ktIdx2 >= 2 ? seg[ktIdx2 - 1] : '';
}
const dash = kt => kt.length === 10 ? kt.slice(0, 6) + '-' + kt.slice(6) : kt;

// ── Supabase REST ────────────────────────────────────────────────────────────
function sbHeaders(extra) { return Object.assign({ apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, extra || {}); }
async function alreadyIndexed(driveFileId) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/customer_documents?drive_file_id=eq.${encodeURIComponent(driveFileId)}&select=id&limit=1`, { headers: sbHeaders() });
  const rows = await r.json().catch(() => []);
  return Array.isArray(rows) && rows.length > 0;
}
async function matchBase(kt) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/customers_base?kennitala=eq.${encodeURIComponent(dash(kt))}&select=id,nafn&limit=1`, { headers: sbHeaders() });
  const rows = await r.json().catch(() => []);
  return (Array.isArray(rows) && rows[0]) ? rows[0] : null;
}
// Create a company in the registry from an invoice (customers_base + browsable
// fyrirtaeki, both idempotent on kt), then link the invoice doc to it.
async function createCompany(body) {
  const d = String(body.kt || '').replace(/\D/g, '');
  if (d.length !== 10) return json(400, { error: 'kt required (10 digits)' });
  const ktDash = d.slice(0, 6) + '-' + d.slice(6);
  const nafn = (body.customer_name || body.nafn || '').trim() || null;
  const heimilisfang = (body.address || '').trim() || null;
  let baseId = null;
  try {
    const ex = await fetch(`${SUPABASE_URL}/rest/v1/customers_base?kennitala=eq.${encodeURIComponent(ktDash)}&select=id&limit=1`, { headers: sbHeaders() });
    // 29.10.2026: villa í leitinni var lesin sem „ekkert base á kt" → ný base-röð á kt sem átti þegar röð. Nú er ekkert stofnað.
    if (!ex.ok) return json(502, { error: 'customers_base (kt-leit) ' + ex.status + ' — ekkert stofnað' });
    const rows = await ex.json().catch(() => []); if (Array.isArray(rows) && rows[0]) baseId = rows[0].id;
  } catch (e) { return json(502, { error: 'customers_base (kt-leit): ' + ((e && e.message) || e) + ' — ekkert stofnað' }); }
  if (!baseId) {
    const ins = await fetch(`${SUPABASE_URL}/rest/v1/customers_base`, { method: 'POST', headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify([{ kennitala: ktDash, nafn, heimilisfang, general_notes: 'Stofnað úr Reikningalesara' }]) });
    if (!ins.ok) return json(500, { error: 'customers_base: ' + (await ins.text()).slice(0, 200) });
    const rows = await ins.json().catch(() => []); baseId = (rows[0] && rows[0].id) || null;
  }
  // browsable company (fyrirtaeki) — best-effort, idempotent on kt
  try {
    // 29.10.2026 (Krókur 77): kennitölureglan (_ktvorn.js). Sama hegðun og áður (kt sem á lifandi röð fær enga nýja) en leitin er
    // nú rétt og villa er EKKI lesin sem „ekkert til" — áður: `.json().catch(()=>[])` á villusvar → POST → tvífari.
    const res = await KV.faTilStad({ sb: KV.defaultSb(), kt: ktDash, baseId, thjonusta: false, nyrStadurLeyfdur: false,
      row: { nafn, heimilisfang, customer_base_id: baseId } });
    if (!res.ok) console.warn('[reikningar-read] createCompany fyrirtaeki:', res.error);
    else if (res.hvernig === 'til' && res.row && !res.row.customer_base_id && baseId) {
      await fetch(`${SUPABASE_URL}/rest/v1/fyrirtaeki?id=eq.${res.row.id}`, { method: 'PATCH', headers: sbHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ customer_base_id: baseId }) });
    }
  } catch (e) {}
  // link the invoice itself, if one was passed
  if (body.drive_file_id && baseId) {
    const yr = body.year || (body.doc_date ? parseInt(String(body.doc_date).slice(0, 4), 10) : null);
    try { await upsertDoc({ customer_base_id: baseId, doc_type: 'reikningur', year: yr, drive_file_id: body.drive_file_id, source: 'gdrive', found_by: 'manual', amount: body.total || null, invoice_number: body.invoice_number || null, doc_date: body.doc_date || null, customer_name: nafn, notes: 'Nýtt fyrirtæki stofnað + tengt úr Reikningalesara' + (body.invoice_number ? (' · ' + body.invoice_number) : '') }); } catch (e) {}
  }
  return json(200, { ok: true, base_id: baseId, nafn: nafn || '' });
}
async function upsertDoc(row) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/customer_documents?on_conflict=drive_file_id`, {
    method: 'POST',
    headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify(row),
  });
  if (!r.ok) throw new Error('upsert ' + r.status + ' ' + (await r.text()).slice(0, 200));
}

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'reikningar-read' }); }
