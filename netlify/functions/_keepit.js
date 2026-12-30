// _keepit.js — Keepit-spjöld fylgja innskráðum notanda milli tækja (16.12.2026, Verkefnalisti 8d0cbdfa).
//
// Kallað úr app-state.js (key 'bh_keepit'). EIN RÖÐ PER SPJALD Í HVERJUM NOTANDA: app_kv 'keepit:<uid>:<spjald>' =
// { ts, eytt, card }. Spjöld bera myndir (data-URL) og eru persónuleg: notandinn er lesinn úr undirritaðri köku,
// aldrei úr beiðninni, og app_kv er aðeins lesanleg þjóninum. Eyðing er mjúk — innihaldið stendur í röðinni.
'use strict';

const AUDKENNI = /^[a-z0-9_-]{1,60}$/i;
const HAMARK = 4.5e6;   // Netlify tekur mest ~6 MB beiðni

const fast = (v) => Array.isArray(v) ? '[' + v.map(fast).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + fast(v[k])).join(',') + '}'
    : JSON.stringify(v === undefined ? null : v);

// Skilar [status, meginmál]
async function keepit(event, hver) {
  if (!hver || !hver.uid) return [403, { error: 'ENGINN_NOTANDI', message: 'Spjöldin fylgja innskráðum notanda.' }];
  const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
  const fyrst = 'keepit:' + hver.uid + ':';
  const lesa = async (q) => {
    const r = await fetch(`${URL_}/rest/v1/app_kv?${q}`, { headers: H });
    if (!r.ok) throw new Error('app_kv ' + r.status);
    return r.json();
  };
  const skrifa = async (id, value) => {
    const r = await fetch(`${URL_}/rest/v1/app_kv?on_conflict=key`, { method: 'POST',
      headers: Object.assign({ Prefer: 'resolution=merge-duplicates,return=minimal' }, H),
      body: JSON.stringify({ key: fyrst + id, value, updated_at: new Date().toISOString() }) });
    if (!r.ok) throw new Error('app_kv ' + r.status);
  };
  try {
    if (event.httpMethod === 'GET') {
      const ids = String((event.queryStringParameters || {}).ids || '').split(',').filter((i) => AUDKENNI.test(i)).slice(0, 10);
      if (ids.length) {
        const radir = await lesa('key=in.(' + ids.map((i) => encodeURIComponent('"' + fyrst + i + '"')).join(',') + ')&select=key,value');
        const spjold = {};
        for (const r of radir) spjold[r.key.slice(fyrst.length)] = r.value;
        return [200, { notandi: hver.uid, spjold }];
      }
      const radir = await lesa('key=like.' + encodeURIComponent(fyrst) + '*&select=key,ts:value->ts,eytt:value->eytt&order=key&limit=1000');
      return [200, { notandi: hver.uid, listi: radir.map((r) => ({ id: r.key.slice(fyrst.length), ts: Number(r.ts) || 0, eytt: r.eytt === true })) }];
    }
    if (event.httpMethod !== 'POST') return [405, { error: 'Method not allowed' }];
    let b;
    try { b = JSON.parse(event.body || '{}'); } catch { return [400, { error: 'Invalid JSON' }]; }
    // Síða sem var opnuð fyrir annan notanda má ekki skrifa hans spjöld í safn þess sem nú er innskráður.
    if (Number(b.notandi) !== hver.uid) return [409, { error: 'ANNAR_NOTANDI' }];
    const id = String(b.id || '');
    if (!AUDKENNI.test(id)) return [400, { error: 'id vantar' }];
    const ts = Number(b.ts) || Date.now();
    const cur = ((await lesa('key=eq.' + encodeURIComponent(fyrst + id) + '&select=value'))[0] || {}).value || null;
    if (b.adgerd === 'eyda') {
      await skrifa(id, { ts, eytt: true, card: cur ? cur.card : null });
      return [200, { ok: true }];
    }
    if (b.adgerd !== 'vista' || !b.card || typeof b.card !== 'object') return [400, { error: 'Óþekkt aðgerð' }];
    if (JSON.stringify(b.card).length > HAMARK) return [413, { error: 'Of stórt spjald' }];
    // Sýnir, merki og stillingar: hver fyrri útgáfa (og það sem stóð í tækinu áður en sameinað var) er geymd, 10 síðustu.
    if (id === '_ui') {
      const fyrri = ((cur && cur.fyrri) || []).slice();
      if (cur && cur.card && fast(cur.card) !== fast(b.card)) fyrri.push({ ts: cur.ts, card: cur.card });
      if (b.fyrri) fyrri.push({ ts, card: b.fyrri, urTaeki: true });
      await skrifa(id, { ts, eytt: false, card: b.card, fyrri: fyrri.slice(-10) });
      return [200, { ok: true }];
    }
    // Skrifað yfir útgáfu sem tækið hafði ekki séð: hún fer til baka svo appið geymi hana sem sérstakt spjald.
    const arekstur = cur && !cur.eytt && cur.card && Number(cur.ts) !== Number(b.base || 0) && fast(cur.card) !== fast(b.card) ? cur.card : null;
    await skrifa(id, { ts, eytt: false, card: b.card });
    return [200, arekstur ? { ok: true, arekstur } : { ok: true }];
  } catch (e) {
    return [502, { error: String((e && e.message) || e).slice(0, 200) }];
  }
}

module.exports = { keepit };
