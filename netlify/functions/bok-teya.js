// bok-teya.js — posafærslur Teya í bókhaldi Slökkvitækja (05.12.2026).
//
//   GET  /api/bok-teya                                   → { faerslur, solur (paraðar), yfirlit }   (skrifar ekkert)
//   POST { action:'flytja_inn', csv, nafn, profa? }       „Færsluskýrsla“ Teya (CSV); endurtekinn innlestur tvítelur aldrei
//   POST { action:'para' }                                parar aftur (t.d. eftir að sölur hafa verið leiðréttar)
//   POST { action:'uppfaera', framhald? }                 sækir nýjar uppgjörsskýrslur Teya í bókhaldspóstinn, les þær
//                                                         og parar aftur; { eftir } > 0 → kalla aftur með framhald:true
//   POST { action:'merkja', id, stada:'stadfest'|'hunsad'|'nytt' }
//   POST { action:'saekja_faerslur' }                      ræsir ytri sjálfvirkni sem sækir Færsluskýrslu Teya (CSV)
//                                                         gegnum TEYA_PICKUP_WEBHOOK_URL + TEYA_PICKUP_WEBHOOK_SECRET
//
// Skrifar AÐEINS í bok_posafaerslur og bok_teya_skyrslur (uppfaera vistar auk þess viðhengi skýrslupóstanna í
// postur_vidhengi). `solur` er lesin, aldrei breytt. Aðeins stjórnandi. saekja_faerslur skrifar ekkert hér —
// webhookinn sér um sóknina og nýjar færslur birtast þegar CSV-inn hefur verið lesinn inn.
'use strict';
const B = require('./_bok');
const T = require('./_bok-teya');
const SK = require('./_bok-teya-skyrsla');
const HOLF = 'bokhald@eldklar.is';

const allt = async (path) => {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const h = await B.sb(path + '&limit=1000&offset=' + fra);
    ut.push(...(h || []));
    if (!h || h.length < 1000) return ut;
  }
};
const teyaRadir = () => allt('bok_posafaerslur?select=*&order=faersludagur.desc,timi.desc,id');
const solurAllar = () => allt('solur?select=id,num,customer_nafn,samtals,status,greitt_med,paid_method,paid_at,created_at,is_credit&status=eq.final&order=id');
const skrifa = async (radir, on, resolution) => {
  let n = 0;
  for (let i = 0; i < radir.length; i += 400) {
    const r = await B.sb('bok_posafaerslur?on_conflict=' + on + '&select=id', { method: 'POST', headers: { Prefer: 'resolution=' + resolution + ',return=representation' }, body: JSON.stringify(radir.slice(i, i + 400)) });
    n += (r || []).length;
  }
  return n;
};

async function paraAftur() {
  const [teya, solur] = await Promise.all([teyaRadir(), solurAllar()]);
  const br = T.breytingar(teya, solur);
  if (br.length) await skrifa(br, 'id', 'merge-duplicates');
  return br.length;
}

const skyrslurLesnar = () => allt('bok_teya_skyrslur?select=*&order=vidhengi_id');

/* Skýrslupóstur Teya sóttur beint í Gmail bókhaldshólfsins. Leitað er í öllu pósthólfinu (líka ruslinu): póstarnir
 * hverfa úr innhólfinu eftir lestur, svo venjulega innsogið (in:inbox) missir af sumum. Aðeins viðhengin eru vistuð;
 * engu skeyti er breytt og email_digest er ósnert. Bilun er sögð, aldrei þögguð. */
async function saekjaPost() {
  try {
    const token = await require('./_google').freshAccessTokenFor(HOLF);
    const gm = async (slod) => {
      const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/' + slod, { headers: { Authorization: 'Bearer ' + token } });
      if (!r.ok) throw new Error('Gmail svaraði ' + r.status);
      return r.json();
    };
    const listi = (await gm('messages?' + new URLSearchParams({ q: 'from:reporting@teya.com newer_than:40d has:attachment', maxResults: '100', includeSpamTrash: 'true' }))).messages || [];
    const skeyti = [];
    for (let i = 0; i < listi.length; i += 8) {
      skeyti.push(...await Promise.all(listi.slice(i, i + 8).map(async (m) => {
        const d = await gm('messages/' + m.id + '?format=full');
        const h = ((d.payload && d.payload.headers) || []).find((x) => String(x.name).toLowerCase() === 'message-id');
        return { gmailMsgId: m.id, messageId: (h && String(h.value).trim()) || 'gmail:' + HOLF + '/' + m.id, folder: 'INBOX', receivedAt: new Date(+d.internalDate).toISOString(), payload: d.payload };
      })));
    }
    const v = await require('./_postur-vidhengi').vistaVidhengi(token, HOLF, skeyti, { conc: 6 });
    return { fannst: listi.length, sott: v.sott, villa: v.villur ? String(v.villulisti[0] || 'viðhengi sóttust ekki').slice(0, 200) : null };
  } catch (e) {
    return { villa: String(e.message || e).slice(0, 200) };
  }
}

async function uppfaera(b) {
  const byrjun = Date.now();
  const postur = b.framhald ? {} : await saekjaPost();
  const [vidh, til] = await Promise.all([
    allt('postur_vidhengi?select=id,storage_path,received_at&account=eq.' + HOLF + '&filename=ilike.Teya_settlement_report*&order=received_at.desc,id.desc'),
    skyrslurLesnar(),
  ]);
  const lesid = new Set(til.map((x) => +x.vidhengi_id));
  const bida = vidh.filter((v) => v.storage_path && !lesid.has(+v.id));
  let nyjar = 0, mistokst = 0, i = 0;
  for (; i < bida.length && Date.now() - byrjun < 7000; i++) {
    const v = bida[i];
    const r = await fetch(process.env.SUPABASE_URL + '/storage/v1/object/postur-vidhengi/' + String(v.storage_path).split('/').map(encodeURIComponent).join('/'), { headers: B.sbH() });
    if (!r.ok) { mistokst++; continue; }
    let y; try { y = SK.lesaSkyrslu(await SK.textiUrPdf(Buffer.from(await r.arrayBuffer()))); } catch (e) { y = { villa: 'PDF-skráin las ekki' }; }
    await B.sb('bok_teya_skyrslur?on_conflict=vidhengi_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ vidhengi_id: v.id, received_at: v.received_at, manadarleg: !!y.manadarleg, greitt_dags: y.greitt_dags || null, dagar: y.dagar || [], villa: y.villa || null }) });
    if (!y.villa) nyjar++;
  }
  const eftir = bida.length - i;
  const parad = eftir ? 0 : await paraAftur();
  return B.json(200, { ok: true, nyjar, eftir, mistokst, parad, posturVilla: postur.villa || null, postar: postur.fannst == null ? null : postur.fannst, sott: postur.sott || 0 });
}

async function flytjaInn(b) {
  const y = T.lesaCsv(b.csv, String(b.nafn || '').slice(0, 160));
  if (y.villa) return B.json(400, { error: y.villa });
  const til = await teyaRadir();
  const lyklar = new Set(til.map((t) => t.dedupe_key));
  const nyjar = y.faerslur.filter((f) => !lyklar.has(f.dedupe_key));
  // Færsla sem var „Í BIÐ“ og hefur nú fengið niðurstöðu: sama röð uppfærð, ekki ný.
  const bid = new Map(til.filter((t) => t.teya_stada === 'Í BIÐ').map((t) => [T.lykill(Object.assign({}, t, { timi: String(t.timi).slice(0, 8), teya_stada: '' })), t]));
  const uppfaera = [], baeta = [];
  for (const f of nyjar) {
    const g = f.teya_stada !== 'Í BIÐ' && bid.get(T.lykill(Object.assign({}, f, { teya_stada: '' })));
    if (g) uppfaera.push([g.id, f]); else baeta.push(f);
  }
  const dags = y.faerslur.map((f) => f.faersludagur).sort();
  const svar = { fjoldi: y.faerslur.length, fra: dags[0], til: dags[dags.length - 1], samthykkt: y.faerslur.filter(T.samthykkt).length, netto: y.faerslur.filter(T.samthykkt).reduce((s, f) => s + T.merkt(f), 0) };
  if (b.profa) return B.json(200, Object.assign({ ok: true, profa: true, nyjar: baeta.length, uppfaerdar: uppfaera.length }, svar));
  for (const [id, f] of uppfaera) await B.sb('bok_posafaerslur?id=eq.' + id, { method: 'PATCH', body: JSON.stringify(Object.assign({ updated_at: new Date().toISOString() }, f)) });
  const n = baeta.length ? await skrifa(baeta, 'dedupe_key', 'ignore-duplicates') : 0;
  const parad = await paraAftur();
  return B.json(200, Object.assign({ ok: true, nyjar: n, uppfaerdar: uppfaera.length, til_adur: y.faerslur.length - n - uppfaera.length, parad }, svar));
}

exports.flytjaInn = flytjaInn;   // notað af bok-innholf (aðgangsstýringin er þar)
exports.uppfaera = uppfaera;     // notað af bok-teya-uppfaera-background (áætluð keyrsla; enginn vafri, engin kaka)

/* On-demand sókn á Færsluskýrslu Teya: kallar á ytri webhook. Leyndarmálin fara ALDREI í svarið eða vafrann. */
async function saekjaFaerslur(nafn) {
  const url = String(process.env.TEYA_PICKUP_WEBHOOK_URL || '').trim();
  const secret = String(process.env.TEYA_PICKUP_WEBHOOK_SECRET || '').trim();
  if (!url) return B.json(503, { error: 'TEYA_PICKUP_WEBHOOK_URL vantar í Netlify env' });
  if (!secret) return B.json(503, { error: 'TEYA_PICKUP_WEBHOOK_SECRET vantar í Netlify env' });
  let parsed;
  try { parsed = new URL(url); } catch (_) { return B.json(503, { error: 'TEYA_PICKUP_WEBHOOK_URL er ógild slóð' }); }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return B.json(503, { error: 'TEYA_PICKUP_WEBHOOK_URL verður að vera http eða https' });
  const body = { source: 'brunaholf', triggered_by: String(nafn || 'óþekktur').slice(0, 120), requested_at: new Date().toISOString() };
  let r;
  try {
    r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + secret },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(9000),
    });
  } catch (e) {
    return B.json(502, { error: 'Náði ekki í Teya-sóknina: ' + String(e.message || e).slice(0, 180) });
  }
  if (r.status < 200 || r.status >= 300) return B.json(502, { error: 'Teya-sóknin svaraði ' + r.status });
  return B.json(200, { ok: true });
}
exports.saekjaFaerslur = saekjaFaerslur;

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  try {
    if (event.httpMethod === 'POST') {
      let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (_) { return B.json(400, { error: 'Ógilt JSON' }); }
      if (b.action === 'flytja_inn') return await flytjaInn(b);
      if (b.action === 'para') return B.json(200, { ok: true, breytt: await paraAftur() });
      if (b.action === 'uppfaera') return await uppfaera(b);
      if (b.action === 'saekja_faerslur') return await saekjaFaerslur(hl.nafn);
      // 09.12.2026: „Hvað var þetta?" úr Bókhaldi — sama reitur og Hreyfingarlisti Slökkvitækja skrifar (starfs_nota).
      if (b.action === 'athugasemd') {
        const id = String(b.id || '');
        if (!/^[0-9a-f-]{36}$/.test(id)) return B.json(400, { error: 'id ógilt' });
        const texti = String(b.texti == null ? '' : b.texti).trim().slice(0, 500);
        const r = await B.sb('bok_posafaerslur?id=eq.' + id + '&select=id,starfs_nota,starfs_nota_af,starfs_nota_tima', { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ starfs_nota: texti || null, starfs_nota_af: hl.nafn || null }) });
        if (!r || !r.length) return B.json(404, { error: 'Færsla fannst ekki' });
        return B.json(200, { ok: true, faersla: r[0] });
      }
      if (b.action === 'merkja') {
        const id = String(b.id || '');
        if (!/^[0-9a-f-]{36}$/.test(id) || !['stadfest', 'hunsad', 'nytt'].includes(b.stada)) return B.json(400, { error: 'id eða staða ógild' });
        const [t] = (await B.sb('bok_posafaerslur?select=id,matched_sala_id&id=eq.' + id)) || [];
        if (!t) return B.json(404, { error: 'Færsla fannst ekki' });
        if (b.stada === 'stadfest' && !t.matched_sala_id) return B.json(400, { error: 'Engin sala er tengd færslunni' });
        const br = { stada: b.stada, updated_at: new Date().toISOString() };
        if (b.stada !== 'stadfest') Object.assign(br, { matched_sala_id: null, matched_ref: null, nota: b.stada === 'hunsad' ? 'Merkt: ekki tengja (' + hl.nafn + ')' : null });
        await B.sb('bok_posafaerslur?id=eq.' + id, { method: 'PATCH', body: JSON.stringify(br) });
        await paraAftur();
        return B.json(200, { ok: true });
      }
      return B.json(400, { error: 'action óþekkt' });
    }
    if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });
    const [teya, solur, skyrslur] = await Promise.all([teyaRadir(), solurAllar(), skyrslurLesnar().catch(() => null)]);
    const y = T.yfirlit(teya, solur);
    const stutt = (s) => ({ id: s.id, num: s.num, nafn: s.customer_nafn, samtals: +s.samtals, mati: s.paid_method || s.greitt_med, timi: s.paid_at || s.created_at });
    const tengdar = new Set(teya.map((t) => String(t.matched_sala_id || '')));
    const solurT = {}; solur.filter((s) => tengdar.has(String(s.id))).forEach((s) => { solurT[s.id] = stutt(s); });
    y.solur_an = y.solur_an.map(stutt);
    return B.json(200, { faerslur: teya.map((t) => ({ id: t.id, tegund: t.tegund, dags: t.faersludagur, timi: String(t.timi).slice(0, 5), posi: t.nafn_posa || t.audkenni_taekis, teya: t.teya_stada, upphaed: +t.upphaed, stada: t.stada, sala: t.matched_sala_id, nota: t.nota, starfs_nota: t.starfs_nota || null, starfs_nota_af: t.starfs_nota_af || null })), solur: solurT, yfirlit: y, skyrslur: skyrslur && SK.bera(skyrslur, teya) });
  } catch (e) {
    return B.json(500, { error: String(e.message || e).slice(0, 300) });
  }
};

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{
  const _V = require('./_vord');
  exports._innra = exports.handler;
  const vafid = _V.vafinn(exports.handler, { fall: 'bok-teya', stjornandi: true });
  // 09.12.2026 (Agnar: „refresh button í bókhald við teya match"): „Para aftur" úr Hreyfingarlista Slökkvitækja eftir að
  // gleymd sala er skráð. Pörunin endurreiknar AÐEINS hvaða posafærsla á við hvaða sölu — engin upphæð, sala eða peningur
  // breytist og staðfestingar/höfnun notanda standa — svo innskráður starfsmaður (kaka eða tóki appsins) má keyra hana,
  // ekki aðeins stjórnandi. Tókinn er staðfestur HÉR, áður en vafinn fjarlægir _hubtoki úr slóðinni. Appið sendir
  // text/plain (einföld beiðni, engin forspurn) og fær CORS-haus á svarið.
  const APP = 'https://slokkvitaeki.netlify.app';
  const medCors = (event, r) => {
    const h = (event && event.headers) || {};
    if ((h.origin || h.Origin) === APP) r.headers = Object.assign({}, r.headers, { 'Access-Control-Allow-Origin': APP, Vary: 'Origin' });
    return r;
  };
  exports.handler = async (event, context, callback) => {
    if (event && event.httpMethod === 'POST') {
      let b0 = null; try { b0 = JSON.parse(event.body || '{}'); } catch (_) { b0 = null; }
      if (b0 && b0.action === 'para') {
        const h = await _V.hver(event);
        if (h.villa) return medCors(event, B.json(h.villa === 502 || h.villa === 503 ? h.villa : 401, { error: 'Innskráning vantar' }));
        try { return medCors(event, B.json(200, { ok: true, breytt: await paraAftur() })); }
        catch (e) { return medCors(event, B.json(500, { error: String(e.message || e).slice(0, 300) })); }
      }
    }
    return vafid(event, context, callback);
  };
}
