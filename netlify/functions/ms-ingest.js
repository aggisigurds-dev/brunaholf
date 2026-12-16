// ms-ingest.js — pull a Microsoft 365 mailbox straight from Microsoft Graph
// (cloud) into email_digest. The Microsoft twin of gmail-ingest.js.
//
//   GET /api/ms-ingest?account=<email>&days=N&dry=1[&folder=sent]
//
// Instead of reading Thunderbird mbox files on a Windows desktop (luna-bridge),
// this asks Microsoft Graph for recent Inbox/Sent messages of a shared/licensed
// mailbox and upserts the SAME email_digest record shape (same columns, same
// dedupe key `message_id` = internetMessageId, same is_question heuristic). This
// lets the hub stop depending on the desktop Thunderbird bridge for the
// @brunaholf.is Microsoft 365 mailboxes — slokkvitaeki@brunaholf.is first.
//
// ── Auth: app-only (client credentials), no interactive OAuth ─────────────────
// A Microsoft Entra (Azure AD) app registration with the APPLICATION permission
// `Mail.Read` (admin-consented once by Agnar) lets this run unattended — no
// refresh token to expire. Env vars (set in Netlify, NEVER committed):
//   MS_TENANT_ID      the brunaholf.is tenant id (GUID) or domain
//   MS_CLIENT_ID      the app registration's Application (client) id
//   MS_CLIENT_SECRET  a client secret value from the app registration
//   MS_MAILBOX        (optional) default mailbox — defaults to slokkvitaeki@brunaholf.is
// Admin consent on app-only Mail.Read grants tenant-wide mailbox read; scope it
// to just this mailbox with an Exchange Application Access Policy (see setup).
//
// Parameters:
//   account  mailbox to pull (default MS_MAILBOX). Must be an @brunaholf.is box.
//   days     look-back window (default 10, max 400).
//   folder   'sent' pulls Sent Items (rows folder='SENT', is_question=false);
//            default = inbox.
//   dry=1    preview only — counts + sample subjects, writes NOTHING.
//
// ⚠️ ENGIN gervigreind, ENGIN Claude-tókn — hrein Graph API → Supabase upsert
// (dedupe á message_id). Kostar aðeins Netlify-keyrslu + Graph-kvóta.

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const MS_TENANT = process.env.MS_TENANT_ID;
const MS_CLIENT = process.env.MS_CLIENT_ID;
const MS_SECRET = process.env.MS_CLIENT_SECRET;
const DEFAULT_MAILBOX = (process.env.MS_MAILBOX || 'slokkvitaeki@brunaholf.is').trim();
const BATCH = 200;
const GRAPH = 'https://graph.microsoft.com/v1.0';

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
  };
}
function json(statusCode, payload) {
  return { statusCode, headers: { ...cors(), 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
}

// ── Question/skip heuristics — ported verbatim from gmail-ingest.js ───────────
const NOREPLY_PATTERN = /(no[-_.]?reply|donotreply|do[-_.]not[-_.]reply|notifications?@|mailer[-_.]daemon|postmaster|automated|account[-_.]?security)/i;
const QUESTION_WORDS = /\b(question|inquiry|ask|help|how can|could you|would you|spurning|fyrirspurn|spurnt|spurð|spyrja|hjálp|hvernig|hvort|hvenær|hvar|hvers vegna)\b/i;
const SKIP_SUBJECT = /(unsubscribe|subscription|newsletter|password reset|verify your|two-step|two factor|2fa code|verification code|kvittun|reikning frá|invoice from|order confirmation|shipping)/i;

function looksLikeQuestion({ subject, bodyText, fromAddr }) {
  const subj = (subject || '').trim();
  const subjLower = subj.toLowerCase();
  const body = (bodyText || '').slice(0, 1500);
  if (NOREPLY_PATTERN.test(fromAddr || '')) return false;
  if (SKIP_SUBJECT.test(subjLower)) return false;
  if (subj.includes('?')) return true;
  if (QUESTION_WORDS.test(subjLower)) return true;
  if (body.includes('?') && body.length > 30) return true;
  return false;
}

function snippetOf(text) {
  if (!text) return '';
  return text
    .replace(/^\s*>.*$/gm, '')
    .replace(/\r?\n[ \t]*\r?\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

// Graph recipient[] → "a@x.is, b@y.is"
function recipientsStr(list) {
  if (!Array.isArray(list)) return null;
  const s = list.map((r) => (r && r.emailAddress && (r.emailAddress.address || r.emailAddress.name)) || '')
    .filter(Boolean).join(', ');
  return s || null;
}

// Graph app-only access token (client credentials). Fetched per run — token
// lives ~1h and runs are infrequent, so no caching layer is needed.
async function graphToken() {
  if (!MS_TENANT || !MS_CLIENT || !MS_SECRET) {
    throw new Error('Microsoft env vantar (MS_TENANT_ID / MS_CLIENT_ID / MS_CLIENT_SECRET). Sjá haus ms-ingest.js.');
  }
  const body = new URLSearchParams({
    client_id: MS_CLIENT,
    client_secret: MS_SECRET,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });
  const r = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(MS_TENANT)}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    throw new Error(`Microsoft token ${r.status}: ${(j.error_description || j.error || JSON.stringify(j)).toString().slice(0, 300)}`);
  }
  return j.access_token;
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });

  const p = event.queryStringParameters || {};
  const dry = p.dry === '1' || p.dry === 'true';
  const days = Math.min(Math.max(parseInt(p.days || '10', 10) || 10, 1), 400);
  const account = (p.account || DEFAULT_MAILBOX).trim();
  const sentFolder = (p.folder || '').trim().toLowerCase() === 'sent';
  const folderPath = sentFolder ? 'sentitems' : 'inbox';

  if (!/@brunaholf\.is$/i.test(account)) {
    return json(400, { error: `ms-ingest les aðeins @brunaholf.is hólf (Microsoft 365). Fékk: ${account}` });
  }

  let token;
  try { token = await graphToken(); }
  catch (e) { return json(401, { error: String(e.message || e) }); }

  const sinceIso = new Date(Date.now() - days * 86400000).toISOString();

  try {
    // List recent messages of the folder, newest first, since the window start.
    // Prefer header asks Graph for a plain-text body (no HTML stripping needed).
    const select = 'id,internetMessageId,conversationId,subject,from,sender,toRecipients,receivedDateTime,bodyPreview,hasAttachment,hasAttachments,body';
    const first = `${GRAPH}/users/${encodeURIComponent(account)}/mailFolders/${folderPath}/messages`
      + `?$select=${encodeURIComponent(select)}`
      + `&$filter=${encodeURIComponent('receivedDateTime ge ' + sinceIso)}`
      + `&$orderby=${encodeURIComponent('receivedDateTime desc')}`
      + `&$top=50`;

    const msgs = [];
    let next = first;
    let guard = 0;
    while (next && guard++ < 40) {
      const r = await fetch(next, {
        headers: {
          Authorization: `Bearer ${token}`,
          Prefer: 'outlook.body-content-type="text"',
        },
      });
      if (!r.ok) return json(r.status, { error: `Graph list ${r.status}: ${(await r.text()).slice(0, 300)}` });
      const j = await r.json();
      (j.value || []).forEach((m) => msgs.push(m));
      next = j['@odata.nextLink'] || '';
    }

    const records = msgs.map((m) => {
      const from = (m.from && m.from.emailAddress) || (m.sender && m.sender.emailAddress) || {};
      const fromAddr = (from.address || '').toLowerCase() || null;
      const fromName = from.name || null;
      const bodyText = (m.body && typeof m.body.content === 'string') ? m.body.content : (m.bodyPreview || '');
      const snippetText = snippetOf(m.bodyPreview || bodyText);
      const receivedAt = m.receivedDateTime ? new Date(m.receivedDateTime).toISOString() : null;
      const messageId = (m.internetMessageId || '').trim() || `ms:${account}/${m.id}`;
      const hasAtt = (m.hasAttachments === true) || (m.hasAttachment === true);
      return {
        message_id: messageId,
        thread_id: m.conversationId || null,
        account,
        folder: sentFolder ? 'SENT' : 'INBOX',
        sender_name: fromName,
        sender_email: fromAddr,
        to_addresses: recipientsStr(m.toRecipients),
        subject: m.subject || '',
        snippet: snippetText,
        body_preview: String(bodyText || snippetText).slice(0, 4000),
        is_question: sentFolder ? false : looksLikeQuestion({ subject: m.subject, bodyText, fromAddr }),
        has_attachment: hasAtt,
        attachment_names: [],
        received_at: receivedAt,
        source_path: 'ms-graph-api',
        source_offset: null,
      };
    });

    if (dry) {
      return json(200, {
        ok: true, dry: true, account, days, folder: sentFolder ? 'SENT' : 'INBOX',
        listed: msgs.length, mapped: records.length,
        questions: records.filter((r) => r.is_question).length,
        with_attachment: records.filter((r) => r.has_attachment).length,
        samples: records.slice(0, 8).map((r) => ({
          subject: r.subject || '(án efnis)',
          from: r.sender_name || r.sender_email || '',
          received_at: r.received_at,
          is_question: r.is_question,
        })),
        note: 'Prufa — ekkert vistað í email_digest.',
      });
    }

    // How many are NEW? Ask before writing so silence looks like silence
    // (same reasoning as gmail-ingest.js — a 3-day window re-sends the same rows).
    let fyrir = new Set();
    try {
      const idListi = records.map((r) => r.message_id).filter(Boolean);
      for (let i = 0; i < idListi.length; i += 50) {
        const u = new URL(`${SUPABASE_URL}/rest/v1/email_digest`);
        u.searchParams.set('select', 'message_id');
        u.searchParams.set('message_id', 'in.(' + idListi.slice(i, i + 50).map((v) => JSON.stringify(String(v))).join(',') + ')');
        const q = await fetch(u, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
        if (!q.ok) throw new Error('talning ' + q.status);
        (await q.json()).forEach((r) => fyrir.add(r.message_id));
      }
    } catch (_) { fyrir = null; }
    const nyir = fyrir ? records.filter((r) => !fyrir.has(r.message_id)).length : null;

    let upserted = 0;
    for (let i = 0; i < records.length; i += BATCH) {
      const slice = records.slice(i, i + BATCH);
      if (!slice.length) break;
      const u = await fetch(`${SUPABASE_URL}/rest/v1/email_digest?on_conflict=message_id`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(slice),
      });
      if (!u.ok) throw new Error(`Upsert ${u.status}: ${(await u.text()).slice(0, 300)}`);
      upserted += slice.length;
    }

    return json(200, {
      ok: true, account, days, folder: sentFolder ? 'SENT' : 'INBOX',
      listed: msgs.length, mapped: records.length, upserted, nyir,
      questions: records.filter((r) => r.is_question).length,
    });
  } catch (e) {
    return json(500, { error: String(e.message || e) });
  }
};

// ── Vörður (_vord.js): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki), annars 401 — sami skrifari og
//    gmail-ingest (STRANGT). ms-ingest-background kallar _innra beint. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'ms-ingest', krefst: true }); }
