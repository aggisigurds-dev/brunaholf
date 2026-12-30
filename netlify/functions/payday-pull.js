// payday-pull.js — pull invoices from Payday's REST API (api.payday.is) using
// OAuth2 client_credentials, and upsert them into the `invoices` table
// alongside the existing xlsx-from-Drive path (payday-ingest-drive.js).
//
// Same upsert key as the xlsx path: `(tilvisun, source='payday')` — so the
// two are interchangeable and re-running is idempotent. NEVER writes
// `worksite_match` (curated by hand in the hub).
//
//   GET /api/payday-pull
//     → real run: token → fetch all pages → map → upsert; logs to
//       automation_runs(job_name='payday-pull').
//
//   GET /api/payday-pull?probe=1
//     → only verifies auth and fetches page 1 raw, no upsert, no DB write.
//       Use this first to confirm credentials + inspect field names.
//
//   GET /api/payday-pull?dry=1
//     → fetches + maps to invoice rows, returns the rows, NO upsert.
//
//   Optional query: ?since=YYYY-MM-DD&until=YYYY-MM-DD&pageSize=N
//     since/until → applied as a date filter on the Payday list endpoint
//                   (sent as ISO strings; Payday accepts a date range).
//
// Env vars (set in Netlify, NOT committed):
//   PAYDAY_CLIENT_ID        — Payday API ClientID  (from Stillingar → Samþættingar → PaydayAPI)
//   PAYDAY_CLIENT_SECRET    — Payday API ClientSecret
//   PAYDAY_API_BASE         — default 'https://api.payday.is'
//   PAYDAY_TOKEN_PATH       — default '/api/v1/oauth/token'
//   PAYDAY_INVOICES_PATH    — default '/api/v1/invoices'
//   SUPABASE_URL            — already set
//   SUPABASE_SERVICE_ROLE_KEY — already set
//
// Token caching: the access_token is cached in `app_kv` under
// key='payday_oauth' so warm starts skip the auth roundtrip until expiry.

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const CLIENT_ID = process.env.PAYDAY_CLIENT_ID;
const CLIENT_SECRET = process.env.PAYDAY_CLIENT_SECRET;
const API_BASE = (process.env.PAYDAY_API_BASE || 'https://api.payday.is').replace(/\/+$/, '');
const TOKEN_PATH = process.env.PAYDAY_TOKEN_PATH || '/auth/token';
const INVOICES_PATH = process.env.PAYDAY_INVOICES_PATH || '/invoices';
const API_VERSION = process.env.PAYDAY_API_VERSION || 'alpha';

const JOB_NAME = 'payday-pull';
const BATCH = 200;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };
  if (event.httpMethod !== 'GET') return json(405, { error: 'GET only' });

  if (!CLIENT_ID || !CLIENT_SECRET) {
    return json(500, { error: 'PAYDAY_CLIENT_ID / PAYDAY_CLIENT_SECRET vantar í Netlify env vars.' });
  }
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return json(500, { error: 'Supabase env vantar.' });
  }

  const p = event.queryStringParameters || {};
  const isProbe = p.probe === '1' || p.probe === 'true';
  const isDry = p.dry === '1' || p.dry === 'true';
  const pageSize = clampInt(p.pageSize, 100, 1, 500);
  const since = isoDate(p.since);
  const until = isoDate(p.until);

  const startedAt = new Date().toISOString();
  try {
    const token = await getAccessToken();
    if (isProbe) {
      const firstPage = await fetchInvoicesPage(token, 1, pageSize, since, until);
      return json(200, {
        ok: true, probe: true, token_obtained: true,
        token_base: API_BASE, token_path: TOKEN_PATH, invoices_path: INVOICES_PATH,
        first_page: firstPage,
        note: 'Skoðaðu data-strúktúrinn í `first_page` til að staðfesta field-nöfn áður en raunkeyrt er.',
      });
    }

    // Fetch all pages
    const allRaw = [];
    let page = 1, totalPages = 1;
    while (page <= totalPages) {
      const r = await fetchInvoicesPage(token, page, pageSize, since, until);
      const items = extractItems(r);
      allRaw.push(...items);
      const meta = extractPagingMeta(r, page, pageSize, items.length);
      totalPages = meta.totalPages;
      page++;
      if (page > 200) break; // safety
    }

    const invoices = allRaw.map(mapInvoice).filter(x => x && x.tilvisun);

    if (isDry) {
      return json(200, {
        ok: true, dry: true,
        fetched_raw: allRaw.length, mapped: invoices.length,
        sample: invoices.slice(0, 3),
        all: invoices,
      });
    }

    let upserted = 0;
    const now = new Date().toISOString();
    for (let i = 0; i < invoices.length; i += BATCH) {
      const slice = invoices.slice(i, i + BATCH).map(r => ({ ...r, source: 'payday', imported_at: now }));
      const u = await fetch(`${SUPABASE_URL}/rest/v1/invoices?on_conflict=tilvisun,source`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(slice),
      });
      if (!u.ok) throw new Error('Upsert ' + u.status + ': ' + (await u.text()).slice(0, 240));
      upserted += slice.length;
    }

    // 03.11.2026: greiðendaskráin (heimilisfang/netfang/sími sem reikningarnir fara á) → payday_vidskiptavinir, sem
    // Viðskiptavinir-prófíllinn sýnir sem „Í Payday". Nýjasta útgáfa hvers greiðanda (customer.edited) ræður. Villa hér
    // fellir EKKI reikninga-keyrsluna — hún er aðeins skráð í detail.
    let greidendur = 0, greidVilla = '';
    try {
      const by = new Map();
      for (const raw of allRaw) {
        const c = (raw && raw.customer) || {};
        const ssn = String(c.ssn || '').replace(/\D/g, '');
        if (!ssn) continue;
        const e = by.get(ssn);
        if (e && String(e.breytt || '') >= String(c.edited || '')) continue;
        by.set(ssn, { ssn, payday_id: c.id || null, nafn: c.name || null, heimilisfang: c.address || null, postnr: c.zipCode || null, baer: c.city || null,
          netfang: c.email || null, simi: c.phone || null, tengilidur: c.contact || null,
          gjalddagi_dagar: c.dueDateDefaultDaysAfter == null ? null : +c.dueDateDefaultDaysAfter, breytt: c.edited || null, updated_at: now });
      }
      if (by.size) {
        const g = await fetch(`${SUPABASE_URL}/rest/v1/payday_vidskiptavinir?on_conflict=ssn`, {
          method: 'POST',
          headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify([...by.values()]),
        });
        if (g.ok) greidendur = by.size; else greidVilla = ' · greiðendur ✗ ' + g.status;
      }
    } catch (e) { greidVilla = ' · greiðendur ✗ ' + String(e.message || e).slice(0, 80); }

    // 30.12.2026: vörulínur reikninganna (hvað var selt) → payday_linur, sem Heimdall → Viðskiptaaðilar sýnir. Sér sókn á eftir
    // reikningunum svo villa hér felli hvorki þá né upphæðirnar. Sjálfgefið síðustu 45 dagar; ?linurFra=2025-01-01 fyllir eldra.
    let linur = 0, linuVilla = '';
    try {
      const fra = isoDate(p.linurFra) || new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10);
      const med = [];
      for (let s = 1; s <= 50; s++) {
        const items = extractItems(await fetchInvoicesPage(token, s, 100, fra, until, 'lines'));
        med.push(...items);
        if (items.length < 100) break;
      }
      const radir = new Map();
      for (const raw of med) {
        const r = mapInvoice(raw);
        if (r && r.tilvisun && Array.isArray(raw.lines)) radir.set(r.tilvisun, { tilvisun: r.tilvisun, payday_uuid: r.payday_uuid, linur: mapLinur(raw.lines), verk: mapVerk(raw), updated_at: now });
      }
      if (med.length && !radir.size) throw new Error('engar línur í svari Payday');
      if (radir.size) {
        const g = await fetch(`${SUPABASE_URL}/rest/v1/payday_linur?on_conflict=tilvisun`, {
          method: 'POST',
          headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify([...radir.values()]),
        });
        if (g.ok) linur = radir.size; else linuVilla = ' · línur ✗ ' + g.status;
      }
    } catch (e) { linuVilla = ' · línur ✗ ' + String(e.message || e).slice(0, 80); }

    await logRun({
      status: 'success',
      detail: `${invoices.length} reikningar · ${upserted} upsert · ${greidendur} greiðendur${greidVilla} · línur á ${linur}${linuVilla}`,
      started_at: startedAt,
    }).catch(()=>{});

    return json(200, {
      ok: true,
      api_base: API_BASE,
      fetched_raw: allRaw.length, invoices: invoices.length, upserted, linur, linuVilla: linuVilla || null,
      since: since || null, until: until || null,
    });
  } catch (e) {
    const msg = String(e.message || e).slice(0, 500);
    await logRun({
      status: 'error', detail: msg, started_at: startedAt,
    }).catch(()=>{});
    return json(500, { error: msg });
  }
};

// ---- OAuth2 client_credentials ----------------------------------------------

async function getAccessToken() {
  const cached = await readCachedToken();
  if (cached && cached.access_token && cached.exp_ts && cached.exp_ts > Date.now() + 30_000) {
    return cached.access_token;
  }
  // Payday API auth: POST /auth/token  JSON body { clientId, clientSecret }
  // Headers MUST include Api-Version (verified from apidoc.payday.is collection).
  const tokenUrl = API_BASE + TOKEN_PATH;
  const r = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Api-Version': API_VERSION,
    },
    body: JSON.stringify({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }),
    // 21.09.2026 (úttekt): 15 s þak á Payday-köll — hangandi API má ekki halda fallinu þar til Netlify drepur
    // það þegjandi. Mælt: heil keyrsla tekur mest ~4 s. AbortError lendir í catch handlersins (skráð + JSON 500).
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    const txt = (await r.text()).slice(0, 300);
    throw new Error(`Payday token ${r.status} ${tokenUrl}: ${txt}`);
  }
  const tok = await r.json();
  const access = tok.accessToken || tok.access_token || tok.token;
  if (!access) throw new Error('Payday token vantar í svar: ' + JSON.stringify(tok).slice(0, 200));
  const expSec = Number(tok.expiresIn || tok.expires_in || 86400);
  const exp_ts = Date.now() + (expSec * 1000) - 60_000;
  await writeCachedToken({ access_token: access, exp_ts }).catch(()=>{});
  return access;
}

async function readCachedToken() {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_kv?key=eq.payday_oauth&select=value`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    });
    if (!r.ok) return null;
    const rows = await r.json();
    if (!rows.length) return null;
    return rows[0].value || null;
  } catch (_) { return null; }
}
async function writeCachedToken(value) {
  return fetch(`${SUPABASE_URL}/rest/v1/app_kv?on_conflict=key`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({ key: 'payday_oauth', value, updated_at: new Date().toISOString() }),
  });
}

// ---- Fetch + map ------------------------------------------------------------

async function fetchInvoicesPage(token, page, pageSize, since, until, include) {
  const params = new URLSearchParams();
  // Payday uses perpage + page (verified from apidoc collection).
  params.set('perpage', String(pageSize));
  params.set('page', String(page));
  if (since) params.set('dateFrom', since);
  if (until) params.set('dateTo', until);
  if (include) params.set('include', include);
  const url = API_BASE + INVOICES_PATH + '?' + params.toString();
  const r = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'Api-Version': API_VERSION,
    },
    // 21.09.2026 (úttekt): 15 s þak per síðu (sjá getAccessToken) — AbortError lendir í catch handlersins.
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    const txt = (await r.text()).slice(0, 300);
    throw new Error(`Payday invoices ${r.status}: ${txt}`);
  }
  return r.json();
}

function extractItems(resp) {
  if (Array.isArray(resp)) return resp;
  return resp.data || resp.items || resp.invoices || resp.results || resp.records || [];
}
function extractPagingMeta(resp, page, pageSize, gotCount) {
  // Try several shapes; fall back to "stop when page returns < pageSize".
  const total = Number(
    resp.total ?? resp.totalCount ?? resp.totalItems ?? resp.count
    ?? (resp.meta && (resp.meta.total ?? resp.meta.totalCount))
    ?? NaN
  );
  if (isFinite(total) && total > 0) {
    return { totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }
  const tp = Number(resp.totalPages ?? resp.pageCount ?? (resp.meta && resp.meta.totalPages) ?? NaN);
  if (isFinite(tp) && tp > 0) return { totalPages: tp };
  // Heuristic: if we got fewer than a full page, we're done.
  if (gotCount < pageSize) return { totalPages: page };
  return { totalPages: page + 1 }; // keep paging until we run out
}

function mapLinur(lines) {
  return [...lines].sort((a, b) => (a.position || 0) - (b.position || 0))
    .map((l) => ({ lysing: String(l.description || '').trim(), ath: String(l.comment || '').trim(), magn: Number(l.quantity) || 0 }))
    .filter((l) => l.lysing || l.ath);
}

// Verkið sem reikningurinn er fyrir: „Vegna …“ í lýsingu Payday, annars tilvísunin. Aðeins texti til birtingar, aldrei auðkenni.
function mapVerk(raw) {
  const m = String(raw.description || '').match(/^[ \t]*Vegna[ \t]+(.+)$/im);
  return (m ? m[1] : String(raw.reference || '')).trim().slice(0, 200) || null;
}

function mapInvoice(raw) {
  if (!raw || typeof raw !== 'object') return null;
  // Try a wide range of field names — Payday's exact shape varies and we want
  // this to work without per-deploy tweaks. Inspect raw via ?probe=1 first.
  // ⚠️ 'reference'/'tilvisun' MEGA EKKI vera í þessari keðju.
  // Þau eru FRJÁLS TEXTI („Landsspítalinn", „Húsaleiga/húsgjöld") en ekki
  // auðkenni — og `tilvisun` er upsert-lykillinn. Reikningur sem er sóttur
  // ÁÐUR en Payday gefur honum númer datt því niður í reference og vistaðist
  // sem t.d. „Landsspítalinn"; þegar hann fékk svo númerið 352 varð til ÖNNUR
  // röð og sú gamla sat eftir ógreidd að eilífu. Kröfuyfirlitið las gömlu
  // röðina og sýndi 10.044.433 kr sem ógreiddar þótt Payday segði Greitt
  // (Agnar 28.08). Númerslaus reikningur fær nú stöðugt auðkenni af Payday-id
  // í staðinn, svo hann rekist aldrei á tilvísunartexta.
  const pdId = pickStr(raw, 'id', 'invoiceId', 'invoice_id', 'uuid', 'guid');
  let number = pickStr(raw, 'number', 'invoiceNumber', 'invoice_number', 'no', 'nr');
  if (!number && pdId) number = 'PD-' + pdId;
  if (!number) return null;

  const customer = raw.customer || raw.client || raw.recipient || {};
  const name = pickStr(customer, 'name', 'fullName', 'companyName')
            || pickStr(raw, 'customerName', 'clientName', 'customer_name', 'recipientName');
  const kt = pickStr(customer, 'kennitala', 'ssn', 'nationalId', 'idNumber')
          || pickStr(raw, 'kennitala', 'ssn', 'customerSsn');

  // Payday real shape: amountExcludingVat / amountIncludingVat / paidDate / invoiceDate.
  const exVat = num(pickRaw(raw, 'amountExcludingVat', 'amount', 'subtotal', 'amountExVat', 'amount_ex_vat', 'totalExcludingTax', 'totalExVat', 'netAmount'));
  const incVat = num(pickRaw(raw, 'amountIncludingVat', 'amountWithTax', 'amount_with_tax', 'total', 'totalIncludingTax', 'totalAmount', 'grossAmount'));

  const dueDate = isoDate(pickRaw(raw, 'dueDate', 'due_date', 'gjalddagi'));
  const finalDue = isoDate(pickRaw(raw, 'finalDueDate', 'final_due_date', 'eindagi', 'claimFinalDueDate'));
  const paidAt = isoDate(pickRaw(raw, 'paidDate', 'paidAt', 'paid_at', 'paymentDate', 'payment_date', 'greidsla', 'greidsla_date'));
  const invoiceDate = isoDate(pickRaw(raw, 'invoiceDate', 'invoice_date', 'utgafudagur', 'issueDate', 'date'));

  const status = pickStr(raw, 'status', 'state', 'paymentStatus', 'staða');

  return {
    tilvisun: String(number).trim(),
    // Stöðugt Payday-auðkenni. Dálkurinn var til en ALDREI fylltur (359/359
    // NULL, staðfest 28.08) — án hans er ekki hægt að para röð við reikning
    // þegar tilvisun breytist. Þetta er undirstaðan undir að færa
    // upsert-lykilinn af tilvisun yfir á payday_invoice_id.
    payday_invoice_id: /^[0-9]+$/.test(String(pdId||'')) ? Number(pdId) : null,
    // 16.10.2026: Payday-id er GUID, ekki tala — payday_invoice_id var því alltaf NULL (0/383).
    // payday_uuid ber GUID-ið svo /api/payday-invoice-pdf geti sótt PDF-ið (GET /invoices/{id}/pdf).
    payday_uuid: /^[0-9a-f-]{32,36}$/i.test(String(pdId||'')) ? String(pdId) : null,
    customer_name: name || null,
    kt_greidanda: fmtKt(kt),
    hofudstoll: Math.round(exVat || 0),
    upphaed_total: Math.round(incVat || (exVat ? exVat * 1.24 : 0)),
    gjalddagi: dueDate,
    eindagi: finalDue,
    greidsla_date: paidAt,
    utgafudagur: invoiceDate,
    status: status ? String(status).trim() : null,
  };
}

// ---- Automation logging -----------------------------------------------------

async function logRun({ status, detail, started_at }) {
  await fetch(`${SUPABASE_URL}/rest/v1/automation_runs`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json', Prefer: 'return=minimal',
    },
    body: JSON.stringify([{
      job_name: JOB_NAME, status, detail: detail || null,
      source: 'netlify', started_at, finished_at: new Date().toISOString(),
    }]),
  });
}

// ---- Helpers ----------------------------------------------------------------

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}
function json(code, body) {
  return { statusCode: code, headers: { 'Content-Type': 'application/json', ...cors() }, body: JSON.stringify(body) };
}
function clampInt(v, def, lo, hi) {
  const n = parseInt(v, 10); if (!isFinite(n)) return def;
  return Math.max(lo, Math.min(hi, n));
}
function pickStr(o, ...keys) {
  if (!o) return null;
  for (const k of keys) {
    const v = o[k];
    if (v != null && String(v).trim() !== '') return String(v).trim();
  }
  return null;
}
function pickRaw(o, ...keys) {
  if (!o) return null;
  for (const k of keys) if (o[k] != null && o[k] !== '') return o[k];
  return null;
}
function num(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v;
  const n = Number(String(v).replace(/[\s.]/g, '').replace(/,/g, '.'));
  return isFinite(n) ? n : 0;
}
function fmtKt(v) {
  if (v == null) return null;
  const d = String(v).replace(/\D/g, '');
  return d.length >= 10 ? d.slice(0, 6) + '-' + d.slice(6, 10) : (d || null);
}
function isoDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) {
    const pad = n => String(n).padStart(2, '0');
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    const pad = n => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  return null;
}

// 16.10.2026: payday-invoice-pdf.js endurnýtir tókann (sama app_kv-skyndiminni) og slóðirnar.
exports.getAccessToken = getAccessToken;
exports.mapVerk = mapVerk;
exports.mapLinur = mapLinur;
exports.API_BASE = API_BASE;
exports.API_VERSION = API_VERSION;

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'payday-pull' }); }
