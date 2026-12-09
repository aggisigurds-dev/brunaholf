// data-sources-status.js — when was each source last imported?
//   GET /api/data-sources-status →
//     { sources: [{key, label, last_import, newest_real, age_days, status, count, ...}],
//       recent_emails: [{subject, from, received_at, account}] }
//
// Returns a freshness report so the dashboard can tell the user
// "Tímavera is 3 days old — re-export from timavera.is" etc.
//
// `last_import`  = when the source was last SYNCED (file import / sync stamp).
// `newest_real`  = the newest REAL data date in the source (e.g. newest workday,
//                  newest Ajour execution date). Freshness/age is based on this
//                  for time-data sources so a re-imported-today file with old
//                  rows is not reported as "fresh".

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });

  // Hvorugur helper má KASTA: þeir keyra allir í einu Promise.all hér að neðan,
  // og eitt fallið kall mátti aldrei fella alla ferskleikaskýrsluna (sama vörn
  // og gömlu try/catch-blokkirnar veittu áður en þetta varð samhliða).
  const get = async (path) => {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` },
      });
      if (!r.ok) return null;
      return await r.json();
    } catch (_) { return null; }
  };
  const head = async (path) => {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        method: 'HEAD',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          'Prefer': 'count=exact',
        },
      });
      // 21.09.2026 (úttekt): bilað kall / ekkert content-range = ÓÞEKKTUR fjöldi (null), ekki „0 færslur".
      // `count` er aðeins sent áfram í svarið hér að neðan (engin reikniaðgerð) — null = „óþekkt".
      if (!r.ok) return null;
      const total = (r.headers.get('content-range') || '').split('/')[1];
      if (total == null || total === '' || total === '*') return null;
      const n = parseInt(total, 10);
      return Number.isFinite(n) ? n : null;
    } catch (_) { return null; }
  };

  const now = Date.now();
  const ageDays = (ts) => ts ? Math.floor((now - new Date(ts).getTime()) / 86400000) : null;
  const statusFor = (age) => age == null ? 'unknown' : age <= 1 ? 'fresh' : age <= 7 ? 'aging' : 'stale';

  // helper: newest REAL data date for a source (the freshest actual record,
  // not the file-import stamp). Returns the first value of `col`.
  const newest = async (table, col) => {
    const r = await get(`${table}?select=${col}&order=${col}.desc.nullslast&limit=1`);
    return r?.[0]?.[col] ?? null;
  };

  // ── ÖLL köllin SAMHLIÐA (09.09.2026 — afkastalagfæring) ────────────────────
  // Áður runnu þau Í RÖÐ: sex gagnalindir × (meta → newest → count) + póstur =
  // 19 Supabase-ferðir hver á eftir annarri ≈ 2,9 s — fyrir svar sem er 3 KB.
  // Netlify rukkar eftir GB-SEKÚNDUM, ekki bætum, svo þetta örsmáa svar var
  // DÝRASTA fallið á síðunni. Ekkert kallanna les niðurstöðu annars, svo þau
  // eiga öll heima í einu Promise.all: kostnaðurinn fer úr 19×RTT í 1×RTT.
  // ⚠️ Bættu nýrri gagnalind við LISTANN hér að neðan — ekki með nýju `await`
  //    fyrir ofan hann, þá er raðkeyrslan komin aftur.
  // 09.12.2026 (Agnar): 'brunaholfehf@gmail.com' (ekkert sótt síðan 18.11) og 'aggi@brunaholf.is'
  // (aldrei tengt) tekin af listanum Í BILI og 'slokkvitaeki@brunaholf.is' sett inn í staðinn.
  // Bættu þeim aftur hér þegar þau tengjast. Stafsetning verður að passa email_digest.account (eq er há-/lágstafanæmt).
  const EXPECTED = [
    'eldklar@eldklar.is', 'Brunaholf@brunaholf.is', 'bokhald@brunaholf.is',
    'slokkvitaeki@brunaholf.is', 'bokhald@eldklar.is',
  ];
  // folder=neq.SENT alls staðar: sendur póstur (SENT-innsog, 2026-07-10) má
  // hvorki skekkja ferskleika innhólfsins né birtast undir „nýjustu póstar".
  const [
    tvMeta, tvReal, tvCount,
    ajLatest, ajReal, ajCount,
    bankLatest, bankReal, bankCount,
    isbLatest, isbReal, isbCount,
    teyaLatest, teyaReal, teyaCount, teyaSkyrsla,
    invLatest, invReal, invCount,
    rdLatest, rdReal, rdCount,
    edLatest, edCount,
    recentRows,
    ...acctRows
  ] = await Promise.all([
    // Tímavera (meta á innlestrar-stimpilinn; raunferskleiki = nýjasti vinnudagur)
    get('timavera_meta?id=eq.1&select=last_import,row_count,source_file'),
    newest('timavera_entries', 'date'),
    head('timavera_entries'),
    // Ajour skráningar
    get('ajour_registrations?select=registration_created_date&order=registration_created_date.desc.nullslast&limit=1'),
    newest('ajour_registrations', 'execution_date'),
    head('ajour_registrations'),
    // Bankar (09.12.2026): lesið úr bok_bankafaerslur — innlestur Bókhalds › Banki (/api/bok-banki).
    // Gamla bank_transactions (landsbanki-ingest-drive) var síðast fyllt 15.06.2026 og er ekki lengur leiðin.
    // Landsbankinn · Brunahólf
    get('bok_bankafaerslur?felag=eq.brunaholf&select=created_at&order=created_at.desc.nullslast&limit=1'),
    get('bok_bankafaerslur?felag=eq.brunaholf&select=bokunardagur&order=bokunardagur.desc.nullslast&limit=1'),
    head('bok_bankafaerslur?felag=eq.brunaholf&select=id'),
    // Íslandsbanki · Slökkvitæki
    get('bok_bankafaerslur?felag=eq.slokkvitaeki&select=created_at&order=created_at.desc.nullslast&limit=1'),
    get('bok_bankafaerslur?felag=eq.slokkvitaeki&select=bokunardagur&order=bokunardagur.desc.nullslast&limit=1'),
    head('bok_bankafaerslur?felag=eq.slokkvitaeki&select=id'),
    // Teya posafærslur (Slökkvitæki) — Bókhald › Teya-uppgjör (/api/bok-teya)
    get('bok_posafaerslur?select=created_at&order=created_at.desc.nullslast&limit=1'),
    get('bok_posafaerslur?select=faersludagur&order=faersludagur.desc.nullslast&limit=1'),
    head('bok_posafaerslur?select=id'),
    // …og nýjasta uppgjörsskýrsla Teya sem var lesin úr póstinum (bok-teya-uppfaera-background, daglega)
    get('bok_teya_skyrslur?select=received_at&order=received_at.desc.nullslast&limit=1'),
    // Reikningar (Payday + Landsbankinn krafnir)
    get('invoices?select=imported_at&order=imported_at.desc.nullslast&limit=1'),
    newest('invoices', 'greidsla_date'),
    head('invoices'),
    // Redder efnisreikningar
    get('redder_invoices?select=imported_at&order=imported_at.desc.nullslast&limit=1'),
    newest('redder_invoices', 'dagsetning'),
    head('redder_invoices'),
    // Email digest
    get('email_digest?select=received_at&folder=neq.SENT&order=received_at.desc.nullslast&limit=1'),
    head('email_digest'),
    // 5 nýjustu póstar
    get('email_digest?select=subject,sender_name,sender_email,received_at,account&folder=neq.SENT&order=received_at.desc.nullslast&limit=5'),
    // …og eitt kall per pósthólf (breiðist út í `acctRows`, sömu röð og EXPECTED)
    ...EXPECTED.map((acct) => get(
      'email_digest?account=eq.' + encodeURIComponent(acct) +
      '&folder=neq.SENT&select=received_at&order=received_at.desc.nullslast&limit=1'
    )),
  ]);

  const tvTs = tvMeta?.[0]?.last_import;                 // last sync (file import)
  // Ajour (18.09.2026): „sótt" sýndi áður registration_created_date — dagsetningu nýjustu
  // SKRÁNINGAR í Ajour, ekki hvenær við sóttum (stóð í „05/30" mánuðum saman). Nú: síðasta
  // vel heppnaða keyrsla ajour-fetch (automation_runs), annars nýjasta imported_at.
  // Óvirkt = síðasta keyrsla biluð EÐA engin vel heppnuð sókn í >80 klst (helgi með
  // slökkta tölvu er ~72 klst og á ekki að kveikja á viðvörun).
  const [ajRuns, ajImp] = await Promise.all([
    get('automation_runs?job_name=eq.ajour-fetch&select=status,detail,source,finished_at&order=finished_at.desc.nullslast&limit=10').catch(() => null),
    get('ajour_registrations?select=imported_at&order=imported_at.desc.nullslast&limit=1').catch(() => null),
  ]);
  const ajLastRun = Array.isArray(ajRuns) ? ajRuns[0] : null;
  const ajLastOk = Array.isArray(ajRuns) ? ajRuns.find((r) => r.status === 'success') : null;
  const ajTs = (ajLastOk && ajLastOk.finished_at) || ajImp?.[0]?.imported_at || null;
  const ajFetchH = ajTs ? (Date.now() - Date.parse(ajTs)) / 3600e3 : null;
  const ajRunFailed = !!(ajLastRun && ajLastRun.status === 'error');
  const ajInactive = ajRunFailed || ajFetchH == null || ajFetchH > 80;
  const ajReason = ajRunFailed ? (ajLastRun.detail || 'Síðasta Ajour-keyrsla bilaði')
    : ajFetchH == null ? 'Ajour hefur aldrei verið sótt'
    : ajFetchH > 80 ? ('Engin Ajour-sókn í ' + Math.round(ajFetchH / 24) + ' daga — er kveikt á tölvunni sem sækir?') : null;
  const bankTs = bankLatest?.[0]?.created_at;
  const bankNy = bankReal?.[0]?.bokunardagur ?? null;
  const isbTs = isbLatest?.[0]?.created_at;
  const isbNy = isbReal?.[0]?.bokunardagur ?? null;
  const teyaTs = teyaLatest?.[0]?.created_at;
  const teyaNy = teyaReal?.[0]?.faersludagur ?? null;
  const teyaSkyrslaTs = teyaSkyrsla?.[0]?.received_at ?? null;
  const dagsIs = (iso) => { const d = String(iso || '').slice(0, 10).split('-'); return d.length === 3 ? `${d[2]}.${d[1]}.${d[0]}` : null; };
  const invTs = invLatest?.[0]?.imported_at;
  // 19.10.2026: „sótt" = síðasta keyrsla Redder-lesarans (luna-bridge redder.js skráir redder-bridge í automation_runs),
  // ekki aðeins nýjasti innlesni reikningur — annars sýndi hubbinn „sótt 16/10" þótt lesarinn keyrði á 30 mín fresti.
  const rdRun = await get('automation_runs?job_name=eq.redder-bridge&status=eq.success&select=finished_at&order=finished_at.desc.nullslast&limit=1').catch(() => null);
  const rdTs = [rdLatest?.[0]?.imported_at, rdRun?.[0]?.finished_at].filter(Boolean).sort().pop() || null;
  const edTs = edLatest?.[0]?.received_at;
  const edReal = edTs; // for email the received_at IS the real data date

  // ----- 5 newest emails (defensive; never breaks the report) -----
  const recent_emails = Array.isArray(recentRows) ? recentRows.map(r => ({
    subject: r.subject || '(án efnis)',
    from: r.sender_name || r.sender_email || '',
    sender_email: r.sender_email || null,
    received_at: r.received_at || null,
    account: r.account || null,
  })) : [];

  // ----- Per-mailbox connection status (reminder of which accounts to connect) -----
  // One entry per EXPECTED business mailbox; status from the newest received_at.
  const email_accounts = EXPECTED.map((acct, i) => {
    const nyjast = acctRows[i]?.[0]?.received_at ?? null;
    const age_days = ageDays(nyjast);
    let status;
    if (nyjast == null) status = 'not_connected';
    else if (age_days <= 2) status = 'fresh';
    else if (age_days <= 14) status = 'aging';
    else status = 'stale';
    return { account: acct, newest: nyjast, age_days, status };
  });

  const sources = [
    {
      key: 'timavera', label: 'Tímavera klst',
      file_hint: 'Tímavera API beintenging (timavera-pull)',
      icon: '⏱',
      // Freshness is based on the newest REAL workday, not the file-import stamp
      // (the file can be re-imported "today" while the newest entry is older).
      last_import: tvTs, newest_real: tvReal,
      age_days: ageDays(tvReal), status: statusFor(ageDays(tvReal)),
      count: tvCount,
      details: tvMeta?.[0]?.source_file ? `Síðasta skrá: ${tvMeta[0].source_file}` : null,
    },
    {
      key: 'ajour', label: 'Ajour skráningar',
      file_hint: 'AjourRegistrationData*.csv',
      icon: '🏗',
      last_import: ajTs, newest_real: ajReal,
      age_days: ageDays(ajReal), status: ajInactive ? 'stale' : (ajFetchH <= 30 ? 'fresh' : 'aging'),
      count: ajCount, details: ajReason,
      inactive: ajInactive, inactive_reason: ajReason,
      last_run: ajLastRun ? { status: ajLastRun.status, source: ajLastRun.source, finished_at: ajLastRun.finished_at } : null,
    },
    {
      // lykillinn 'bank' helst: Stjórnstöð Slökkvitækis (patch 420) les hann fyrir Landsbanka-línuna
      key: 'bank', label: 'Landsbankinn · Brunahólf',
      file_hint: 'Bókhald › Banki — hreyfinga- og kortayfirlit (.xlsx)',
      icon: '🏦',
      last_import: bankTs, newest_real: bankNy,
      age_days: ageDays(bankNy), status: statusFor(ageDays(bankNy)),
      count: bankCount, details: null,
    },
    {
      key: 'islandsbanki', label: 'Íslandsbanki · Slökkvitæki',
      file_hint: 'Bókhald › Banki — hreyfinga- og kortayfirlit',
      icon: '🏦',
      last_import: isbTs, newest_real: isbNy,
      age_days: ageDays(isbNy), status: statusFor(ageDays(isbNy)),
      count: isbCount, details: null,
    },
    {
      key: 'teya', label: 'Teya kortafærslur',
      file_hint: 'Bókhald › Teya-uppgjör — færsluskýrsla (CSV) eða uppgjörspóstar',
      icon: '🏧',
      last_import: teyaTs, newest_real: teyaNy,
      age_days: ageDays(teyaNy), status: statusFor(ageDays(teyaNy)),
      count: teyaCount, details: null,
      // Aukalína á kassanum (aðeins Teya): færslurnar koma úr CSV úr Teya-gáttinni, en uppgjörsskýrslurnar sjálfkrafa úr pósti.
      aukalina: teyaSkyrslaTs ? `Uppgjörsskýrslur úr pósti: nýjast ${dagsIs(teyaSkyrslaTs)} (lesið sjálfkrafa daglega)` : null,
    },
    {
      key: 'invoices', label: 'Payday + krafnir',
      file_hint: 'Sjálfvirk samstilling',
      icon: '💳',
      // status reflects sync freshness (imported_at); newest_real = last payment seen
      last_import: invTs, newest_real: invReal,
      age_days: ageDays(invTs), status: statusFor(ageDays(invTs)),
      count: invCount, details: null,
    },
    {
      key: 'redder', label: 'Redder efnisreikningar',
      file_hint: 'Reikningur-NNNNNN.PDF (Drive)',
      icon: '📦',
      last_import: rdTs, newest_real: rdReal,
      age_days: ageDays(rdReal), status: statusFor(ageDays(rdReal)),
      count: rdCount, details: null,
    },
    {
      key: 'email', label: 'Email digest',
      file_hint: 'Gmail úr skýi (gmail-ingest) + luna-bridge fyrir @brunaholf.is',
      icon: '📧',
      last_import: edTs, newest_real: edReal,
      age_days: ageDays(edReal), status: statusFor(ageDays(edReal)),
      count: edCount, details: null,
    },
  ];

  return json(200, {
    sources,
    recent_emails,
    email_accounts,
    fetched_at: new Date().toISOString(),
  });
};

function cors() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': 'content-type',
  };
}
function json(statusCode, payload) {
  return resp(statusCode, JSON.stringify(payload), { 'content-type': 'application/json', ...cors() });
}
function resp(statusCode, body, headers) { return { statusCode, headers, body }; }

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'data-sources-status' }); }
