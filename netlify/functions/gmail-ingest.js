// gmail-ingest.js — pull Gmail straight from Google (cloud) into email_digest.
//
//   GET /api/gmail-ingest?account=<email>&days=N&dry=1[&folder=sent]
//
// The cloud twin of luna-bridge/bridge.js: instead of reading Thunderbird mbox
// files on the Windows desktop, it asks the Gmail API for recent INBOX messages
// and upserts the SAME email_digest record shape (same columns, same dedupe key
// `message_id`, same is_question heuristic). This lets the hub stop depending on
// the desktop bridge for Google mailboxes — eldklar@eldklar.is first.
//
// Parameters:
//   account  the connected Google mailbox to pull (e.g. eldklar@eldklar.is).
//            Optional — defaults to whatever account is connected. If given it
//            MUST match the connected account (see the single-account note below).
//   days     look-back window for `newer_than:Nd` (default 10, max 400).
//   folder   'sent' pulls the SENT mailbox instead of the inbox: the Gmail
//            query becomes `in:sent newer_than:Nd` and rows are written with
//            folder='SENT', is_question=false (our own replies are never
//            inbound questions). Default (param omitted) = inbox, unchanged.
//   dry=1    preview only — returns counts + a few sample subjects, writes NOTHING.
//   vidhengi=1  (05.11.2026) sækir líka viðhengin sjálf í bucket postur-vidhengi + töfluna
//            postur_vidhengi (sjá _postur-vidhengi.js: inline-myndum sleppt, hámark 20 MB,
//            tvítök hunsuð). Innsogið sjálft fellur aldrei þótt viðhengi bregðist.
//   q        aukaleit sem bætist aftan við Gmail-spurninguna (bakfylling: „has:attachment
//            (samningur OR þjónustusamningur …)“). Með q má days ná 1100 (3 ár).
//
// ── Single-account note ──────────────────────────────────────────────────────
// The shared OAuth helper (_google.js) stores exactly ONE token row (id=1) and
// `freshAccessToken()` always returns that account's token. So this endpoint can
// only pull the account that is currently connected via /api/google-auth. To pull
// eldklar@eldklar.is from the cloud, connect Google AS eldklar@eldklar.is. The
// `account` guard below makes a mismatch loud rather than silently pulling the
// wrong mailbox. Multi-account (a token row per email) is a separate, larger task.

const { freshAccessToken, loadTokens, freshAccessTokenFor, loadTokensFor, json, cors } = require('./_google');
const { vistaVidhengi } = require('./_postur-vidhengi');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BATCH = 200;

// ── Question/skip heuristics — ported verbatim from luna-bridge/bridge.js ─────
const NOREPLY_PATTERN = /(no[-_.]?reply|donotreply|do[-_.]not[-_.]reply|notifications?@|mailer[-_.]daemon|postmaster|automated|account[-_.]?security)/i;
const QUESTION_WORDS = /\b(question|inquiry|ask|help|how can|could you|would you|spurning|fyrirspurn|spurnt|spurð|spyrja|hjálp|hvernig|hvort|hvenær|hvar|hvers vegna)\b/i;
const SKIP_SUBJECT = /(unsubscribe|subscription|newsletter|password reset|verify your|two-step|two factor|2fa code|verification code|kvittun|reikning frá|invoice from|order confirmation|shipping)/i;

// Same shape/logic as bridge.js looksLikeQuestion, but fed the fields we get
// from the Gmail API (subject, snippet/body text, from address) instead of a
// mailparser object.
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
    .replace(/^\s*>.*$/gm, '')           // drop quoted lines
    .replace(/\r?\n[ \t]*\r?\n/g, '\n')  // collapse blank paragraphs
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

// "Name <addr@x>" → { name, address }
function parseAddress(raw) {
  const s = (raw || '').trim();
  if (!s) return { name: null, address: null };
  const m = s.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) {
    const name = m[1].trim();
    return { name: name || null, address: (m[2] || '').trim().toLowerCase() || null };
  }
  if (s.includes('@')) return { name: null, address: s.toLowerCase() };
  return { name: s, address: null };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });

  const p = event.queryStringParameters || {};
  const dry = p.dry === '1' || p.dry === 'true';
  // 2026-07-17: hámark hækkað 90 → 400 svo Stólpa-tímabilið (feb–mars 2026)
  // náist í sögulegri sókn; venjuleg keyrsla notar áfram fáa daga.
  // 05.11.2026: með aukaleit (q) má glugginn ná 1100 daga (bakfylling samninga 3 ár aftur).
  const extraQ = String(p.q || '').replace(/[\r\n]/g, ' ').trim().slice(0, 300);
  const vidhengi = p.vidhengi === '1' || p.vidhengi === 'true';
  const days = Math.min(Math.max(parseInt(p.days || '10', 10) || 10, 1), extraQ ? 1100 : 400);
  const wantAccount = (p.account || '').trim();
  // folder=sent → pull the SENT mailbox (rows get folder='SENT', is_question=false).
  const sentFolder = (p.folder || '').trim().toLowerCase() === 'sent';

  // ── Get a token for the requested Google account ───────────────────────────
  // 2026-07-17 fjölreikningar: sé `account` gefið er FYRST leitað að eigin
  // token-röð fyrir það netfang (google_oauth keyed á user_email) — svo hvaða
  // tengt pósthólf sem er er sótt beint. Fallback: aðal-reikningurinn (id=1)
  // með gamla 409-verðinum ef netfangið passar ekki.
  let token, connected;
  if (wantAccount) {
    const own = await loadTokensFor(wantAccount).catch(() => null);
    if (own && own.refresh_token) {
      try {
        token = await freshAccessTokenFor(wantAccount);
        connected = own.user_email;
      } catch (e) {
        return json(401, { error: e.message });
      }
    }
  }
  if (!token) {
    try {
      token = await freshAccessToken();
      const t = await loadTokens();
      connected = (t && t.user_email) || null;
    } catch (e) {
      return json(401, { error: e.message });
    }
    // Single-account guard for the primary row: a mismatch is loud, with the
    // multi-account fix in the message.
    if (wantAccount && connected &&
        wantAccount.toLowerCase() !== connected.toLowerCase()) {
      return json(409, {
        error: `Tengt pósthólf er ${connected}, ekki ${wantAccount}. ` +
          `Tengdu ${wantAccount} sem AUKAREIKNING: opnaðu /api/google-auth?account=${encodeURIComponent(wantAccount)} ` +
          `og skráðu þig inn sem það netfang — aðal-tengingin (Drive) helst óbreytt.`,
        connected, requested: wantAccount,
      });
    }
  }
  // The mailbox label we tag rows with: prefer the connected identity, fall back
  // to the requested account string (so the row is attributable even if the
  // userinfo email wasn't stored).
  const account = connected || wantAccount || 'me';
  // Agnar 11.09.2026 („já eyða öllu tengt aggisigurds@gmail.com"): persónulega pósthólfið er utan innsogs —
  // líka þegar það kemur inn sem aðal-tengingin (id=1), sem er áfram notuð fyrir Drive og Sheets.
  // Gagnagrunnurinn hafnar því líka (trigger trg_utiloka_personulegt_postholf á email_digest).
  if (/^aggisigurds@gmail\.com$/i.test(String(account))) {
    return json(403, { error: 'Persónulega pósthólfið (aggisigurds@gmail.com) er útilokað frá innsogi. Aðal-tengingin er áfram notuð fyrir Drive og Sheets.' });
  }

  try {
    // 0) MERKIN. Gmail skilar `labelIds` med hverju skeyti (lika i format=metadata),
    // en thau eru audkenni - `Label_8371` segir engum neitt og brotnar ef merki er
    // endurnefnt. Skrain er sott EINU SINNI per keyrslu og aukenni vorpud i nofn.
    //
    // Bilun her ma ALDREI fella innsogid: merki eru viðbót, posturinn er adalatridid.
    // Tha verdur `labels` null og fyrri gildi standa (upsert skrifar ekki yfir med
    // undefined... en thad GERIR thad med null, svo vid sleppum reitnum alveg).
    let merkjaNofn = null;
    try {
      const lr = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/labels',
        { headers: { Authorization: `Bearer ${token}` } });
      if (lr.ok) {
        merkjaNofn = {};
        ((await lr.json()).labels || []).forEach(l => { if (l.id) merkjaNofn[l.id] = l.name || l.id; });
      }
    } catch (_) { merkjaNofn = null; }

    // 1) list recent message ids (inbox by default, sent mail with folder=sent)
    const q = `in:${sentFolder ? 'sent' : 'inbox'} newer_than:${days}d${extraQ ? ' ' + extraQ : ''}`;
    const ids = [];
    let pageToken = '';
    let guard = 0;
    do {
      const params = new URLSearchParams({ q, maxResults: '100' });
      if (pageToken) params.set('pageToken', pageToken);
      const lr = await fetch(
        'https://gmail.googleapis.com/gmail/v1/users/me/messages?' + params,
        { headers: { Authorization: `Bearer ${token}` } });
      if (!lr.ok) return json(lr.status, { error: `Gmail list ${lr.status}: ${(await lr.text()).slice(0, 300)}` });
      const list = await lr.json();
      (list.messages || []).forEach(m => ids.push(m.id));
      pageToken = list.nextPageToken || '';
    } while (pageToken && ++guard < 30);

    // 1b) 05.11.2026: format=metadata skilar EKKI hlutatrénu (parts), svo attachment_names var alltaf tómt
    // um API-leiðina (þurrkeyrsla 05.11: 55 skeyti með has:attachment → with_attachment 0). Gmail er látið
    // segja hvaða skeyti bera viðhengi (sama leit + has:attachment); þau fá svo hlutatréð sótt sér (fields-
    // skorið, engin body.data) — aðeins þegar vidhengi=1, annars óbreytt hegðun.
    const medVidhengi = new Set();
    if (vidhengi) {
      let pt = ''; let g2 = 0;
      do {
        const params = new URLSearchParams({ q: q + ' has:attachment', maxResults: '100' });
        if (pt) params.set('pageToken', pt);
        const lr = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?' + params, { headers: { Authorization: `Bearer ${token}` } });
        if (!lr.ok) break;
        const list = await lr.json();
        (list.messages || []).forEach(m => medVidhengi.add(m.id));
        pt = list.nextPageToken || '';
      } while (pt && ++g2 < 30);
    }
    const PARTS = 'filename,mimeType,body(size,attachmentId),headers';
    const FIELDS = `payload(${PARTS},parts(${PARTS},parts(${PARTS},parts(${PARTS}))))`;

    // 2) fetch each message (metadata headers + internalDate + snippet)
    const records = [];
    // 05.11.2026: hlutatré skeyta með viðhengi, geymt til hliðar (email_digest-röðin má ekki bera auka-dálka)
    const skeytiMedVidhengi = [];
    let errors = 0;
    // modest concurrency so we stay inside the function time budget
    const CONC = 8;
    for (let i = 0; i < ids.length; i += CONC) {
      const chunk = ids.slice(i, i + CONC);
      const got = await Promise.all(chunk.map(async (id) => {
        try {
          const r = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}` +
            `?format=metadata&metadataHeaders=Subject&metadataHeaders=From` +
            `&metadataHeaders=To&metadataHeaders=Date&metadataHeaders=Message-Id`,
            { headers: { Authorization: `Bearer ${token}` } });
          if (!r.ok) return null;
          const m = await r.json();
          const hh = {};
          (m.payload?.headers || []).forEach(h => { hh[h.name.toLowerCase()] = h.value; });

          const from = parseAddress(hh.from || '');
          // Gmail already HTML-unescapes the snippet; it's the best body text we
          // have without pulling the full body.
          const snippetText = decodeEntities(m.snippet || '');

          // received_at: prefer internalDate (epoch ms), fall back to Date header.
          let receivedAt = null;
          if (m.internalDate) {
            const ms = parseInt(m.internalDate, 10);
            if (Number.isFinite(ms)) receivedAt = new Date(ms).toISOString();
          }
          if (!receivedAt && hh.date) {
            const d = new Date(hh.date);
            if (!isNaN(d.getTime())) receivedAt = d.toISOString();
          }

          // has_attachment: hlutatréð kemur EKKI með format=metadata (sjá 1b) — sótt sér fyrir skeyti
          // sem Gmail segir bera viðhengi; án vidhengi=1 er gamla (tóma) hegðunin óbreytt.
          let payloadTre = m.payload;
          if (vidhengi && medVidhengi.has(id)) {
            try {
              const fr = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full&fields=${encodeURIComponent(FIELDS)}`,
                { headers: { Authorization: `Bearer ${token}` } });
              if (fr.ok) payloadTre = (await fr.json()).payload || m.payload;
            } catch (_) { /* hlutatré er viðbót — skeytið sjálft fer samt inn */ }
          }
          const attachment_names = collectAttachmentNames(payloadTre);

          // 27.11.2026 (Agnar: „Ég vil geta svarað nýjum póstum samdægurs og fengið hjálp við það"): body_preview var
          // aðeins Gmail-brotið (~200 stafir), svo póstdrögin (postur-jafnodum) sáu hálfa setningu og báðu kúnnann
          // um það sem hann var búinn að skrifa. Innkominn póstur fær nú allan textann (texti/plain, annars html án
          // merkja), upp í 4.000 stafi. Bregðist það stendur brotið eins og áður. Sendur póstur óbreyttur.
          let heillTexti = '';
          if (!sentFolder) {
            try {
              const fr = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full&fields=${encodeURIComponent(TEXTA_FIELDS)}`,
                { headers: { Authorization: `Bearer ${token}` } });
              if (fr.ok) heillTexti = textiUrPayload((await fr.json()).payload);
            } catch (_) { /* brotið dugar */ }
          }

          // INBOX/SENT/UNREAD eru skilin eftir - `folder` ber tha stadreynd thegar,
          // og UNREAD segir bara hvort EINHVER hafi opnad postinn i Gmail.
          const merki = merkjaNofn
            ? (m.labelIds || []).map(id => merkjaNofn[id] || id)
                .filter(n => !/^(INBOX|SENT|UNREAD|DRAFT)$/.test(n))
            : null;

          const messageId = (hh['message-id'] || '').trim() || `gmail:${account}/${id}`;
          if (vidhengi && attachment_names.length) {
            skeytiMedVidhengi.push({ gmailMsgId: id, messageId, folder: sentFolder ? 'SENT' : 'INBOX', receivedAt, payload: payloadTre });
          }
          return {
            // dedupe key — RFC822 Message-Id header, fall back to the gmail id.
            message_id: messageId,
            // 19.09.2026 — ÞRÁÐURINN. Gmail skilar `threadId` með hverju skeyti og
            // hefur alltaf gert; hann fór beint í ruslið hér. Án hans var spurningin
            // „svöruðum við þessu?" ágiskun: útsendur póstur tengdist félagi eftir
            // netfangi viðtakanda, en netfang umsjónaraðila þjónar mörgum félögum,
            // svo svörin voru felld og Þjónustuver sagði „Vantar svar" hjá fólki sem
            // var búið að fá svar. Með þræðinum er það staðreynd, ekki líkindamat.
            thread_id: m.threadId || null,
            // Adeins thegar merkjaskrain fekkst. Vaeri null skrifad her myndi ein
            // mistokin kollun thurrka ut merki sem thegar voru komin i tofluna.
            ...(merki ? { labels: merki } : {}),
            account,
            folder: sentFolder ? 'SENT' : 'INBOX',
            sender_name: from.name,
            sender_email: from.address,
            to_addresses: hh.to || null,
            subject: hh.subject || '',
            snippet: snippetOf(snippetText),
            body_preview: (heillTexti.length > snippetText.length ? heillTexti : snippetText).slice(0, 4000),
            is_question: sentFolder ? false : looksLikeQuestion({
              subject: hh.subject, bodyText: snippetText, fromAddr: from.address,
            }),
            has_attachment: attachment_names.length > 0,
            attachment_names,
            received_at: receivedAt,
            source_path: 'gmail-api',
            source_offset: null,
          };
        } catch (_) { return null; }
      }));
      got.forEach(rec => { if (rec) records.push(rec); else errors++; });
    }

    // 3) dry-run → preview, no writes
    if (dry) {
      return json(200, {
        ok: true, dry: true, account, days, folder: sentFolder ? 'SENT' : 'INBOX',
        listed: ids.length, mapped: records.length, errors,
        questions: records.filter(r => r.is_question).length,
        with_attachment: records.filter(r => r.has_attachment).length,
        gmail_has_attachment: vidhengi ? medVidhengi.size : undefined,
        vidhengi_nofn: vidhengi ? records.flatMap(r => r.attachment_names).slice(0, 30) : undefined,
        samples: records.slice(0, 8).map(r => ({
          subject: r.subject || '(án efnis)',
          from: r.sender_name || r.sender_email || '',
          received_at: r.received_at,
          thread_id: r.thread_id,
          is_question: r.is_question,
          labels: r.labels || null,
        })),
        // Hvada merki eru raunverulega i notkun i thessu holfi, og hve oft.
        merki_i_notkun: (() => {
          const t = {};
          records.forEach(r => (r.labels || []).forEach(n => { t[n] = (t[n] || 0) + 1; }));
          return Object.entries(t).sort((a, b) => b[1] - a[1]).map(([n, c]) => n + referl(c));
        })(),
        note: 'Prufa — ekkert vistað í email_digest.',
      });
    }

    // 4) upsert in batches — exactly like bridge.js upsert() (on_conflict=message_id)
    // 19.09.2026 — HVE MARGIR ERU NÝIR? `upserted` telur raðir sem voru SENDAR,
    // ekki raðir sem breyttust, og glugginn er 3 dagar. Sömu póstarnir fóru því
    // inn tólf sinnum á dag og automation_runs sagði „16 upserted" þótt enginn
    // nýr póstur hefði borist. Talan leit út eins og vinna. Hér er spurt hverjir
    // séu þegar til ÁÐUR en skrifað er, svo þögn líti út eins og þögn.
    let fyrir = new Set();
    try {
      const idListi = records.map(r => r.message_id).filter(Boolean);
      // 50 í senn: Message-ID er ~60 stafir og 200 saman gefa 12 kB slóð.
      // URLSearchParams sér um kóðunina — að kóða listann í heilu lagi myndi
      // kóða kommurnar sem aðskilja gildin og eyðileggja fyrirspurnina.
      for (let i = 0; i < idListi.length; i += 50) {
        const u = new URL(`${SUPABASE_URL}/rest/v1/email_digest`);
        u.searchParams.set('select', 'message_id');
        u.searchParams.set('message_id', 'in.(' +
          idListi.slice(i, i + 50).map(v => JSON.stringify(String(v))).join(',') + ')');
        const q = await fetch(u, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
        if (!q.ok) throw new Error('talning ' + q.status);
        (await q.json()).forEach(r => fyrir.add(r.message_id));
      }
    } catch (_) { fyrir = null; }   // talning má aldrei fella innsogið
    const nyir = fyrir ? records.filter(r => !fyrir.has(r.message_id)).length : null;
    let upserted = 0;
    for (let i = 0; i < records.length; i += BATCH) {
      const slice = records.slice(i, i + BATCH);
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

    // 5) viðhengin sjálf (vidhengi=1) — eftir upsert svo message_id sé til; bilun hér fellir aldrei innsogið
    let vidh = null;
    if (vidhengi) {
      try { vidh = await vistaVidhengi(token, account, skeytiMedVidhengi); }
      catch (e) { vidh = { villa: String(e.message || e) }; }
    }

    return json(200, {
      ok: true, account, days, folder: sentFolder ? 'SENT' : 'INBOX', q: extraQ || undefined,
      listed: ids.length, mapped: records.length, upserted, nyir, errors,
      questions: records.filter(r => r.is_question).length,
      ...(vidh ? { vidhengi: vidh } : {}),
    });
  } catch (e) {
    return json(500, { error: String(e.message || e) });
  }
};

function referl(n) { return ' \u00d7' + n; }

// Walk the Gmail payload part tree for parts that carry a filename.
function collectAttachmentNames(payload) {
  const names = [];
  const walk = (part) => {
    if (!part) return;
    if (part.filename && part.filename.trim()) names.push(part.filename.trim());
    (part.parts || []).forEach(walk);
  };
  walk(payload);
  return names;
}

// Gmail snippets come HTML-entity-encoded (&amp; &#39; …). Decode the few that matter.
// 27.11.2026: allur texti skeytis úr Gmail-payload (format=full). text/plain fremst, annars html án merkja.
const TEXTA_FIELDS = 'payload(mimeType,body/data,parts(mimeType,body/data,parts(mimeType,body/data,parts(mimeType,body/data))))';
function textiUrPayload(p) {
  let plain = '', html = '';
  const b64 = (d) => Buffer.from(String(d).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  const ganga = (x) => {
    if (!x) return;
    const d = x.body && x.body.data;
    if (d && x.mimeType === 'text/plain' && !plain) plain = b64(d);
    else if (d && x.mimeType === 'text/html' && !html) html = b64(d);
    (x.parts || []).forEach(ganga);
  };
  ganga(p);
  let t = plain || html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li)>/gi, '\n').replace(/<[^>]+>/g, ' ');
  t = decodeEntities(t).replace(/&nbsp;/g, ' ');
  return t.replace(/\r/g, '').replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
module.exports._textiUrPayload = textiUrPayload;

function decodeEntities(s) {
  return (s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => {
      const code = parseInt(n, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : _;
    });
}

// ── Vörður: innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki), annars 401 — fallið skrifar í email_digest og
//    viðhengjageymsluna (STRANGT, sjá _vord.js). -background tvíburarnir kalla _innra beint. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'gmail-ingest', krefst: true }); }
