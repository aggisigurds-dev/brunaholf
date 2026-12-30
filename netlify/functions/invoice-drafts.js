// invoice-drafts.js — Prebuilt next-invoice drafts.
//
//   GET  /api/invoice-drafts                          → all rows
//   GET  /api/invoice-drafts?worksite=NAME            → for one worksite
//   GET  /api/invoice-drafts?status=overdue,draft     → filter by status (comma list)
//   POST /api/invoice-drafts                          body { worksite_name, work_month, status, ...} → upsert
//
// invoice_drafts schema (from migration in PR #5):
//   worksite_name, work_month, customer_name, source,
//   hours_dagvinna, hours_eftirvinna, rate_dagvinna, rate_eftirvinna,
//   akstur_km, akstur_ferdir, smahlutagjald, stadfesting,
//   materials_jsonb, materials_total,
//   net_an_vsk, vsk_amount, total_m_vsk,
//   status (draft|overdue|sent|skipped|invoiced),
//   payday_invoice_id, notes, created_at, updated_at, updated_by

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });

  if (event.httpMethod === 'GET') {
    const q = event.queryStringParameters || {};
    // Forskoðun á viðbótartímum samreiknings (16.12.2026) — GET skrifar ekkert; notandinn staðfestir áður en POST-að er.
    if (q.vidbot) return sameinaVidbot({ worksite_name: q.worksite, work_month: q.work_month }, true);
    const params = ['select=*', 'order=total_m_vsk.desc.nullslast'];
    if (q.worksite) params.push(`worksite_name=eq.${encodeURIComponent(q.worksite)}`);
    if (q.status)   params.push(`status=in.(${q.status.split(',').map(encodeURIComponent).join(',')})`);
    const r = await fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?${params.join('&')}`, {
      headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` },
    });
    if (!r.ok) return json(r.status, { error: (await r.text()).slice(0, 300) });
    const rows = await r.json();
    // Quick summary by status
    const summary = { count: rows.length, by_status: {}, total_m_vsk: 0 };
    for (const r of rows) {
      summary.total_m_vsk += Number(r.total_m_vsk || 0);
      summary.by_status[r.status] = (summary.by_status[r.status] || 0) + Number(r.total_m_vsk || 0);
    }
    return json(200, { rows, summary });
  }

  if (event.httpMethod === 'POST') {
    let body;
    try { body = JSON.parse(event.body || '{}'); }
    catch { return json(400, { error: 'Invalid JSON' }); }
    // Samreikningur milli mánaða (Agnar 03.09.2026) — reiknað SERVER-megin úr röðunum
    // sjálfum svo tvær vélar geti ekki sent ósamhljóða tölur.
    if (body.action === 'merge') return mergeMonths(body);
    if (body.action === 'unmerge') return unmergeMonths(body);
    if (body.action === 'sameina_vidbot') return sameinaVidbot(body, false);
    // 16.11.2026: „＋ Stofna drög" / „🔗 Sameina" á Tími eftir-röðum í Kröfu yfirliti — drög úr Tímaveru fyrir verk + mánuði,
    // reiknað server-megin með sömu reglu og sjálfvirka stofnunin (drog-timar.js stofnaHandvirkt). Snertir aldrei drög sem eru til.
    if (body.action === 'stofna_ur_timaveru') {
      try {
        const ut = await require('./drog-timar').stofnaHandvirkt({ worksite: body.worksite_name, months: body.months, by: body.updated_by });
        return json(ut.status || 200, ut.status ? { error: ut.error } : ut);
      } catch (e) { return json(502, { error: String(e.message || e) }); }
    }
    if (!body.worksite_name || !body.work_month) return json(400, { error: 'worksite_name + work_month required' });

    const allowed = [
      'worksite_name', 'work_month', 'customer_name', 'source',
      'hours_dagvinna', 'hours_eftirvinna', 'rate_dagvinna', 'rate_eftirvinna',
      'akstur_km', 'akstur_ferdir', 'akstur_gjald', 'smahlutagjald', 'stadfesting',
      'materials_jsonb', 'materials_total',
      'net_an_vsk', 'vsk_amount', 'total_m_vsk',
      'status', 'payday_invoice_id', 'notes', 'updated_by',
      'kennitala', 'heimilisfang',
      // 09.09.2026: netfang verkkaupa - reiturinn i Efnislista-ritlinum (#gr-email)
      'netfang',
      // 12.10.2026: tilvísun á reikninginn (Payday reference, t.d. 21727 hjá LSH) — #gr-tilv
      'tilvisun',
      // 05.10.2026: Tímaveru-tímar mánaðarins við vistun — Kröfu yfirlit telur nýja tíma frá þessu marki
      'timavera_klst_vid_vistun',
      // 2026-07-08 (afsláttar-úttekt): persist the Gerð Reikninga discount so
      // a saved draft reprints correctly on any device — it used to be
      // reconstructed from the CURRENT UI state (state.ui.gr_discount), so a
      // changed/unsyncced pct printed a sheet that didn't add up.
      'discount_pct',
      // 2026-08-08 (fast verð): samningaverð þegar verð er samið beint (t.d. 1.250.000 kr).
      // Yfirristir útreiknað verð í Efnislista — geymist og prentast rétt á öllum tækjum.
      'fixed_total',
      // 2026-08-08 (yfirferðar-flæði): skrifstofan flaggar drög til yfirferðar
      // hjá yfirmanni (yfirferd.html / The Big Boss app); hann vistar + staðfestir.
      'review_requested', 'review_requested_at', 'review_requested_by',
      'review_confirmed_at', 'review_confirmed_by',
      // 2026-09-03 (samreikningur milli mánaða): tímabil verksins þegar það spannar
      // mánaðamót; merged_from/merged_into/merge_snapshot eru sett af merge/unmerge.
      'period_from', 'period_to',
    ];
    const payload = { updated_at: new Date().toISOString() };
    for (const k of allowed) if (body[k] !== undefined) payload[k] = body[k];

    // PATCH fyrst ef röðin er til: upsert-INSERT myndar heila nýja tuple-röð og
    // NOT NULL-tékkin keyra á henni ÁÐUR en conflict-uppfærslan tekur við — svo
    // hlutauppfærsla án `source` (👔 yfirferðar-togglinn, yfirferd.html vistun)
    // féll á 23502 þótt röðin ætti gilt source-gildi nú þegar.
    // ⚠️ AUÐKENNI DRAGSINS ER `id`, ALDREI NAFNIÐ (09.09.2026 — gagnatap í rauntíma).
    //
    // Áður var sían eingöngu worksite_name+work_month. worksite_name er RITANLEGUR
    // reitur í ritlinum (#gr-ws). Breyttist hann um einn staf — innsláttarvilla,
    // rangur reitur, eða verkkaupanafn sem lenti í verkstaðarreitnum — þá hitti
    // PATCH-ið ENGA röð og féll í gegn á INSERT. Ný röð varð til; gamla dragið sat
    // óbreytt eftir. Notandinn kom til baka, sá gömlu tölurnar og hélt að vistunin
    // hefði glatast. Hún hafði það ekki — hún fór á rangan stað, þögult.
    //
    // Verst: útgáfuvörnin hér að neðan notaði SÖMU síu, svo hún fletti upp í röngu
    // röðinni, fann ekkert og skilaði engu 409. Vörnin sem átti að grípa þetta þagði.
    //
    // Raundæmi (Agnar var að senda reikninga með yfirmanni sínum):
    //   drag 299  austurstrònd                    -> fékk aldrei breytinguna
    //   drag 322  "Veislan - Veitingaeldhús ehf."  <- nýtt tvítak, nafn í röngum reit
    //             customer_name = "4212202040"        og kennitalan í nafnreitnum
    //
    // Nú: sé `id` sent frá ritlinum ræður það. Endurnefning endurnefnir þá í stað
    // þess að klofna. Nafn-sían er aðeins notuð þegar ekkert id er til (ný drög og
    // eldri kallendur eins og reikningspunktar.js).
    const filter = body.id
      ? `id=eq.${encodeURIComponent(body.id)}`
      : `worksite_name=eq.${encodeURIComponent(body.worksite_name)}&work_month=eq.${encodeURIComponent(body.work_month)}`;
    // 06.09.2026: útgáfu-vörn — expected_updated_at (eintakið sem ritillinn opnaði). Sé röðin yngri á
    // þjóninum hefur önnur vél breytt henni: 409 með núverandi röð, ritillinn spyr. force=true sleppir.
    const vaenta = (body.expected_updated_at && !body.force) ? String(body.expected_updated_at) : null;
    if (vaenta) {
      const cr = await fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?${filter}&select=updated_at,updated_by,worksite_name,work_month,total_m_vsk`, { headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` } });
      const cur = cr.ok ? await cr.json() : [];
      if (cur.length && cur[0].updated_at && new Date(cur[0].updated_at).getTime() > new Date(vaenta).getTime() + 1000) return json(409, { conflict: true, current: cur[0] });
    }
    const pr = await fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?${filter}`, {
      method: 'PATCH',
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation',
      },
      body: JSON.stringify(payload),
    });
    if (!pr.ok) return json(pr.status, { error: (await pr.text()).slice(0, 300) });
    const patched = await pr.json();
    if (patched.length) return json(200, patched[0]);

    // Hingað kemst kallið aðeins ef ENGIN röð fannst til að uppfæra.
    // Með `id` þýðir það að röðinni hafi verið eytt á meðan ritillinn var opinn.
    // Reglan „ALLTAF LEYFA VISTUN" (CLAUDE.md) bannar að stöðva vistun, svo við
    // búum til nýja röð — en segjum frá því í svarinu (`endurstofnad`) svo
    // ritillinn geti sagt notandanum það í stað þess að klofna þögult eins og áður.
    const endurstofnad = !!body.id;
    if (endurstofnad) {
      console.warn('[invoice-drafts] id=' + body.id + ' fannst ekki — stofna nýtt drag fyrir ' +
        JSON.stringify(body.worksite_name) + '/' + body.work_month);
    }

    const r = await fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?on_conflict=worksite_name,work_month`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify(payload),
    });
    if (!r.ok) return json(r.status, { error: (await r.text()).slice(0, 300) });
    const arr = await r.json();
    return json(200, Object.assign({}, arr[0] || { ok: true }, endurstofnad ? { endurstofnad: true } : {}));
  }

  if (event.httpMethod === 'DELETE') {
    const q = event.queryStringParameters || {};
    if (!q.worksite || !q.work_month) return json(400, { error: 'worksite + work_month required' });
    const r = await fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?worksite_name=eq.${encodeURIComponent(q.worksite)}&work_month=eq.${encodeURIComponent(q.work_month)}`, {
      method: 'DELETE',
      headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}`, 'Prefer': 'return=minimal' },
    });
    if (!r.ok) return json(r.status, { error: (await r.text()).slice(0, 300) });
    return json(200, { ok: true, deleted: { worksite_name: q.worksite, work_month: q.work_month } });
  }

  return json(405, { error: 'Method not allowed' });
};

/* ── Samreikningur milli mánaða (Agnar 03.09.2026) ───────────────────────────
 * Verk sem spannar mánaðamót (t.d. Skúlagata 26, 13.08.–03.09.2026) á að fara á
 * EINN reikning. Samreikningurinn er drög SEINNI mánaðarins (ákvörðun Agnars: „í
 * seinni mánuðinum") — engin ný röð og ekkert nýtt flæði gegnum PDF/kröfur.
 * Fyrri mánuðirnir fá status='merged' + merged_into og eru ALDREI eyddir.
 *
 * Upphæðir: net samreiknings = Σ net mánaðanna − staðfestingin sem var tvítalin.
 * Það er rétt óháð töxtum, því hvert `net_an_vsk` er þegar innbyrðis rétt (akstur,
 * efni, afsláttur talið með). Reitirnir sjálfir (klst, km, efni, gjöld) leggjast
 * saman svo Efnislista-ritillinn reikni sömu tölu þegar hann opnar drögin.
 */
const MERGE_SUM = ['hours_dagvinna', 'hours_eftirvinna', 'akstur_km', 'akstur_ferdir', 'akstur_gjald', 'smahlutagjald', 'materials_total'];
const MERGE_SNAP = MERGE_SUM.concat(['stadfesting', 'materials_jsonb', 'net_an_vsk', 'vsk_amount', 'total_m_vsk', 'notes', 'status']);

async function sbRows(qs) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${qs}`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
  if (!r.ok) throw new Error((await r.text()).slice(0, 200));
  return r.json();
}
async function sbPatchRows(filter, patch) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?${filter}`, {
    method: 'PATCH',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify(patch),
  });
  if (!r.ok) throw new Error((await r.text()).slice(0, 200));
  return r.json();
}
const nz = (v) => Number(v) || 0;
const inList = (arr) => arr.map((m) => `"${String(m).replace(/"/g, '')}"`).join(',');

// 30.12.2026: drög sem fóru beint í Payday (payday-senda.js) mega hvorki sameinast né taka sundur: mánuðurinn yrði stofnanlegur aftur.
async function farinIPayday(ws, months) {
  const r = await Promise.all(months.map((m) => sbRows(`krofur_yfirlit_meta?inv_key=eq.${encodeURIComponent('draftinv|' + ws + '|' + m)}&select=wf_state`)));
  const i = r.findIndex((x) => x[0] && x[0].wf_state && (x[0].wf_state.payday || x[0].wf_state.payday_tilraun));
  return i < 0 ? null : json(409, { error: months[i] + ' er kominn í Payday héðan. Mánuðunum verður ekki breytt eftir það.' });
}

async function mergeMonths(body) {
  const ws = String(body.worksite_name || '').trim();
  const months = [...new Set((body.months || []).map((m) => String(m).trim()).filter((m) => /^\d{4}-\d{2}$/.test(m)))].sort();
  if (!ws || months.length < 2) return json(400, { error: 'worksite_name og a.m.k. tveir mánuðir (months) þarf' });
  const stadfOnce = body.stadf_once !== false;

  let rows;
  try { rows = await sbRows(`invoice_drafts?worksite_name=eq.${encodeURIComponent(ws)}&work_month=in.(${inList(months)})&select=*`); }
  catch (e) { return json(502, { error: e.message }); }
  if (rows.length !== months.length) return json(404, { error: 'Fann ekki drög fyrir alla mánuðina' });
  try { const farinn = await farinIPayday(ws, months); if (farinn) return farinn; } catch (e) { return json(502, { error: e.message }); }

  const locked = rows.filter((r) => ['invoiced', 'sent', 'merged'].includes(String(r.status || '')));
  if (locked.length) return json(409, { error: 'Þessir mánuðir eru læstir (reikningur gerður eða þegar sameinaðir): ' + locked.map((r) => r.work_month).join(', ') });
  const fixed = rows.filter((r) => r.fixed_total != null && Number(r.fixed_total) > 0);
  if (fixed.length) return json(409, { error: 'Fast verð er sett á ' + fixed.map((r) => r.work_month).join(', ') + ' — taktu það af áður en mánuðirnir eru sameinaðir.' });

  const target = rows.reduce((a, b) => (a.work_month > b.work_month ? a : b));   // seinni mánuðurinn
  const sources = rows.filter((r) => r.work_month !== target.work_month);

  const patch = { updated_at: new Date().toISOString(), updated_by: body.updated_by || 'samreikningur' };
  for (const f of MERGE_SUM) patch[f] = rows.reduce((s, r) => s + nz(r[f]), 0);
  patch.materials_jsonb = rows.flatMap((r) => (Array.isArray(r.materials_jsonb) ? r.materials_jsonb : []));
  const stadfSum = rows.reduce((s, r) => s + nz(r.stadfesting), 0);
  const stadfOne = Math.max(...rows.map((r) => nz(r.stadfesting)));
  patch.stadfesting = stadfOnce ? stadfOne : stadfSum;
  const netSum = rows.reduce((s, r) => s + nz(r.net_an_vsk), 0);
  patch.net_an_vsk = Math.round((netSum - (stadfOnce ? stadfSum - stadfOne : 0)) * 100) / 100;
  const vskFactor = nz(target.net_an_vsk) > 0 ? nz(target.vsk_amount) / nz(target.net_an_vsk) : 0.24;
  patch.vsk_amount = Math.round(patch.net_an_vsk * vskFactor);
  patch.total_m_vsk = Math.round((patch.net_an_vsk + patch.vsk_amount) * 100) / 100;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(body.period_from || ''))) patch.period_from = body.period_from;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(body.period_to || ''))) patch.period_to = body.period_to;
  patch.customer_name = target.customer_name || (sources.find((r) => r.customer_name) || {}).customer_name || null;
  patch.merge_snapshot = MERGE_SNAP.reduce((o, f) => { o[f] = target[f]; return o; }, { period_from: target.period_from, period_to: target.period_to });
  patch.merged_from = sources.map((r) => ({ work_month: r.work_month, hours: nz(r.hours_dagvinna) + nz(r.hours_eftirvinna), stadfesting: nz(r.stadfesting), net_an_vsk: nz(r.net_an_vsk), total_m_vsk: nz(r.total_m_vsk) }));
  patch.merged_into = null;
  const mLabel = months.join(' + ');
  const noteLine = 'Samreikningur ' + mLabel + (patch.period_from ? ' (' + patch.period_from + ' – ' + patch.period_to + ')' : '');
  patch.notes = [String(target.notes || '').trim(), noteLine].filter(Boolean).join('\n');

  try {
    const saved = await sbPatchRows(`worksite_name=eq.${encodeURIComponent(ws)}&work_month=eq.${encodeURIComponent(target.work_month)}`, patch);
    await sbPatchRows(`worksite_name=eq.${encodeURIComponent(ws)}&work_month=in.(${inList(sources.map((r) => r.work_month))})`,
      { status: 'merged', merged_into: target.work_month, updated_at: new Date().toISOString(), updated_by: body.updated_by || 'samreikningur' });
    return json(200, { ok: true, combined: saved[0] || null, target_month: target.work_month, merged: sources.map((r) => r.work_month), saved_stadfesting: stadfOnce ? stadfSum - stadfOne : 0 });
  } catch (e) { return json(502, { error: e.message }); }
}

async function unmergeMonths(body) {
  const ws = String(body.worksite_name || '').trim();
  const month = String(body.work_month || '').trim();          // mánuður samreikningsins
  if (!ws || !/^\d{4}-\d{2}$/.test(month)) return json(400, { error: 'worksite_name + work_month þarf' });
  let rows;
  try { rows = await sbRows(`invoice_drafts?worksite_name=eq.${encodeURIComponent(ws)}&work_month=eq.${encodeURIComponent(month)}&select=*`); }
  catch (e) { return json(502, { error: e.message }); }
  const t = rows[0];
  if (!t) return json(404, { error: 'Fann ekki drögin' });
  if (!t.merge_snapshot) return json(409, { error: 'Þessi drög eru ekki samreikningur' });
  try { const farinn = await farinIPayday(ws, [month]); if (farinn) return farinn; } catch (e) { return json(502, { error: e.message }); }

  const snap = t.merge_snapshot || {};
  const patch = { updated_at: new Date().toISOString(), updated_by: body.updated_by || 'samreikningur', merged_from: null, merge_snapshot: null, period_from: null, period_to: null };
  for (const f of MERGE_SNAP) patch[f] = snap[f] !== undefined ? snap[f] : null;
  if (snap.period_from !== undefined) patch.period_from = snap.period_from;
  if (snap.period_to !== undefined) patch.period_to = snap.period_to;
  if (!patch.status) patch.status = 'draft';
  try {
    const saved = await sbPatchRows(`worksite_name=eq.${encodeURIComponent(ws)}&work_month=eq.${encodeURIComponent(month)}`, patch);
    const back = await sbPatchRows(`worksite_name=eq.${encodeURIComponent(ws)}&merged_into=eq.${encodeURIComponent(month)}`,
      { status: 'draft', merged_into: null, updated_at: new Date().toISOString(), updated_by: body.updated_by || 'samreikningur' });
    return json(200, { ok: true, restored: saved[0] || null, months_back: (back || []).map((r) => r.work_month) });
  } catch (e) { return json(502, { error: e.message }); }
}

/* ── Viðbótartímar samreiknings (16.12.2026, Agnar: „Ef bætist við þá á að vera hægt að sameina það inn líka") ──
 * Reglan býr í js/vidbot-regla.js (sama og Kröfu yfirlit notar). Óhreyfður samreikningur fær tímana inn í sig; sé hann
 * farinn (Payday, bókun, reikningsfærður, fast verð) er honum ekki breytt og viðbótin fer í nýtt ósent drag.
 * Skrif aðeins eftir staðfestingu: kallandinn sendir mode + klst sem notandinn sá; beri þeim ekki saman → 409. */
async function sameinaVidbot(body, forskodun) {
  const VB = require('../../js/vidbot-regla.js');
  const K = require('./_krofu-flokkun');
  const timabok = require('./timabok');
  const ws = String(body.worksite_name || '').trim();
  const manudur = String(body.work_month || '').trim();
  if (!ws || !/^\d{4}-\d{2}$/.test(manudur)) return json(400, { error: 'worksite_name + work_month þarf' });
  if (K.GATA.test(ws) || VB.grunnur(ws)) return json(409, { error: 'Aðeins tímaverk á samreikningi fá viðbótartíma sameinaða.' });

  let plan, drog, linan = null;   // meta-röð sjálfrar viðbótarlínunnar í Kröfu yfirliti
  try {
    const [allt, pgRows, cwmap, invoices] = await Promise.all([
      sbAllRows('invoice_drafts?select=*&order=id.asc'),
      sbRows('pricing_guide?select=*').catch(() => []),
      sbRows('customer_worksite_map?select=customer_name,worksite_name,kt_greidanda,confidence,tilvisun,retention_pct'),
      sbAllRows('invoices?select=id,tilvisun,kt_greidanda,customer_name,gjalddagi,upphaed_total,status,source&order=id.asc'),
    ]);
    drog = allt.filter((d) => d.worksite_name === ws || VB.grunnur(d.worksite_name) === ws);
    const linuLykill = `timavera-vidbot|${ws}|${manudur}`;
    const lyklar = drog.map((d) => K.draftKey(d)).concat(linuLykill);
    const meta = await sbRows('krofur_yfirlit_meta?select=inv_key,hidden,paid,confirmed,sent,done&inv_key=in.'
      + encodeURIComponent('(' + lyklar.map((k) => `"${k.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',') + ')'));
    const metaBy = new Map(meta.map((m) => [m.inv_key, m]));
    linan = metaBy.get(linuLykill) || null;
    const tenging = K.sjalfvirkTenging({ drafts: allt, invoices, resolvePayer: K.greidendur({ cwmap, pguide: pgRows, invoices }) });
    // Tímavera ALLRA mánaða samreikningsins (þakið þarf þá alla). Hver mánuður SJÁLFUR (from/to): month= á
    // samreikningsmánuði myndi spanna allt tímabil samreikningsins.
    const kd = VB.kedja(drog, ws, manudur);
    const manudir = [...new Set([manudur].concat(kd.length ? VB.allirManudir(drog, kd[kd.length - 1]) : []))];
    const timabaekur = Object.fromEntries(await Promise.all(manudir.map(async (man) => {
      const [y, m] = man.split('-').map(Number);
      const svar = await (timabok._innra || timabok.handler)({ httpMethod: 'GET', queryStringParameters: {
        worksite: ws, from: `${man}-01`, to: `${man}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}` } });
      const tb = JSON.parse(svar.body || '{}');
      if (svar.statusCode !== 200) throw new Error('timabok: ' + (tb.error || svar.statusCode));
      return [man, tb];
    })));
    plan = VB.aetlun({
      ws, manudur, drog, pg: pgRows.find((p) => p.worksite_name === ws) || null,
      tv: Object.fromEntries(manudir.map((man) => {
        const tb = timabaekur[man], t = tb.totals || {};
        return [man, { total: nz(t.hours), net: nz(t.net), ev: nz((tb.split || {}).hours_eftirvinna) }];
      })),
      dagar: [...new Set((timabaekur[manudur].rows || []).map((r) => r.date).filter(Boolean))].sort(),
      merki: (d) => metaBy.get(K.draftKey(d)) || null,
      tengdur: (d) => tenging.has(K.draftKey(d)),
    });
  } catch (e) { return json(502, { error: String(e.message || e) }); }

  const { breytingar = [], ny = null, ...syn } = plan;
  // Hafi línan sjálf þegar farið í bókun / verið merkt send gæti hún verið rukkuð — glugginn varar við.
  if (linan && (linan.sent || linan.done)) syn.linan_merkt = linan.done ? 'Krafa send' : 'Sent í bókun';
  if (forskodun) return json(200, syn);
  if (plan.mode === 'ekkert') return json(409, { error: plan.astaeda, aetlun: syn });
  if (plan.mode !== body.mode || !(Math.abs(nz(body.klst) - plan.nyir_klst) <= 0.02)) {
    return json(409, { error: 'Staðan breyttist eftir forskoðun — yfirfarðu aftur.', breytt: true, aetlun: syn });
  }

  const stimpill = { updated_at: new Date().toISOString(), updated_by: (body.updated_by ? String(body.updated_by).slice(0, 40) + ' · ' : '')
    + 'viðbót ' + plan.nyir_klst + ' klst (' + manudur + ')' };
  const gerdar = [];
  try {
    if (ny) {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/invoice_drafts?on_conflict=worksite_name,work_month`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' },
        body: JSON.stringify(Object.assign({}, ny, stimpill)),
      });
      if (!r.ok) throw new Error((await r.text()).slice(0, 200));
      const inn = await r.json();
      if (!inn.length) return json(409, { error: 'Viðbótardragið var stofnað rétt í þessu — yfirfarðu aftur.', breytt: true });
      return json(200, Object.assign({ ok: true, drag_id: inn[0].id }, syn));
    }
    // Mánaðarröðin fyrst. Sían á updated_at er lás: tvísmellur eða önnur vél hittir enga röð og ekkert bætist tvisvar.
    for (const b of breytingar) {
      const sia = `id=eq.${encodeURIComponent(b.rod.id)}&updated_at=` + (b.rod.updated_at ? 'eq.' + encodeURIComponent(b.rod.updated_at) : 'is.null');
      const ut = await sbPatchRows(sia, Object.assign({}, b.eftir, stimpill));
      if (!ut.length) {
        await afturkalla(gerdar);
        return json(409, { error: 'Drögin breyttust á annarri vél — yfirfarðu aftur.', breytt: true });
      }
      gerdar.push(b);
    }
    return json(200, Object.assign({ ok: true }, syn));
  } catch (e) {
    const eftirStandandi = await afturkalla(gerdar);
    return json(502, { error: String(e.message || e) + (eftirStandandi.length ? ' — ATHUGA drög ' + eftirStandandi.join(', ') + ': viðbótin stendur þar ein.' : '') });
  }

  // Hálfnuð sameining má ekki standa: fyrri gildi sett til baka. Skilar id-um sem tókst ekki að laga.
  async function afturkalla(listi) {
    const eftir = [];
    for (const b of listi) {
      const fyrri = { updated_at: new Date().toISOString(), updated_by: b.rod.updated_by || null };
      for (const k of Object.keys(b.eftir)) fyrri[k] = b.rod[k] === undefined ? null : b.rod[k];
      try { await sbPatchRows(`id=eq.${encodeURIComponent(b.rod.id)}`, fyrri); } catch (_) { eftir.push(b.rod.id); }
    }
    return eftir;
  }
}

async function sbAllRows(path) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, Range: `${fra}-${fra + 999}`, 'Range-Unit': 'items' } });
    if (!r.ok) throw new Error((await r.text()).slice(0, 200));
    const sida = await r.json();
    ut.push(...sida);
    if (sida.length < 1000) return ut;
  }
}

function cors() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
    'access-control-allow-headers': 'content-type',
  };
}
function json(statusCode, payload) {
  return resp(statusCode, JSON.stringify(payload), { 'content-type': 'application/json', ...cors() });
}
function resp(statusCode, body, headers) { return { statusCode, headers, body }; }

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'invoice-drafts' }); }
