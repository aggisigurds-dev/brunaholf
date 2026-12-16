// _krofu-porun.js — „Þetta er reikningurinn" og „↩ Aftengja" í Kröfu yfirliti (16.12.2026). Kallað úr
// krofu-yfirlit-bru.js (POST), á bak við sama stranga hlið og lesturinn.
//
//   POST /api/krofu-yfirlit-bru  { action:'para',     drafts:['draftinv|<verk>|<mánuður>', …], invoice_id, by }
//   POST /api/krofu-yfirlit-bru  { action:'aftengja', drafts:[…], invoice_id, by }
//
// Skrifar AÐEINS í okkar grunn: invoice_drafts.payday_invoice_id og krofur_yfirlit_meta.wf_state (reitirnir `porun` og
// `porun_hafnad`). Ekkert er stofnað, sent eða breytt í Payday, og staða draganna helst óbreytt.
//
//   para      tengir drög (fleiri en eitt = sameinaður reikningur) við Payday-reikning sem er SENT eða PAID. Neitar ef drög
//             eru þegar tengd eða reikningurinn hangir á öðrum drögum.
//   aftengja  handvirk tenging héðan: payday_invoice_id → null. Sjálfvirk pörun (ekkert skrifað): reikningurinn er merktur
//             `porun_hafnad` svo hann parist ekki aftur. Tenging sem var gerð annars staðar er ekki rofin hér.
'use strict';
const K = require('./_krofu-flokkun');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

class Villa extends Error { constructor(status, message) { super(message); this.status = status; } }

async function sb(slod, opts = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${slod}`, {
    method: opts.method || 'GET',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'content-type': 'application/json', ...(opts.prefer ? { Prefer: opts.prefer } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!r.ok) throw new Villa(502, `${slod.split('?')[0]}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json().catch(() => null);
}

function lesaLykil(lykill) {
  const m = /^draftinv\|(.+)\|(\d{4}-\d{2})$/.exec(String(lykill || ''));
  if (!m) throw new Villa(400, 'ógildur draga-lykill');
  return { worksite: m[1], month: m[2] };
}

async function saekjaDrag(lykill) {
  const { worksite, month } = lesaLykil(lykill);
  const [d] = await sb(`invoice_drafts?worksite_name=eq.${encodeURIComponent(worksite)}&work_month=eq.${encodeURIComponent(month)}&select=id,worksite_name,work_month,status,payday_invoice_id,total_m_vsk`);
  if (!d) throw new Villa(404, `drög finnast ekki: ${worksite} ${month}`);
  const [mt] = await sb(`krofur_yfirlit_meta?inv_key=eq.${encodeURIComponent(lykill)}&select=wf_state`);
  const wf = (mt && mt.wf_state) || {};
  return { lykill, d, porun: wf.porun || null, hafnad: (wf.porun_hafnad || []).map(Number) };
}

const merkja = (lykill, patch) => sb('rpc/ky_wf_merge', { method: 'POST', body: { p_inv_key: lykill, p_patch: patch } });
const skrifaTengingu = (id, sia, invoiceId, by) => sb(`invoice_drafts?id=eq.${encodeURIComponent(id)}&payday_invoice_id=${sia}`, {
  method: 'PATCH', prefer: 'return=representation',
  body: { payday_invoice_id: invoiceId, updated_at: new Date().toISOString(), updated_by: ('Kröfu yfirlit · pörun' + (by ? ' · ' + by : '')).slice(0, 80) },
});

async function para(invoiceId, lyklar, by) {
  const [inv] = await sb(`invoices?id=eq.${invoiceId}&select=id,tilvisun,source,status,upphaed_total`);
  if (!inv || inv.source !== 'payday') throw new Villa(404, 'Payday-reikningurinn finnst ekki');
  if (!/^(sent|paid)$/.test(K.lc(inv.status)) || !(+inv.upphaed_total > 0)) throw new Villa(409, `R-${inv.tilvisun} er ekki sendur reikningur (staða ${inv.status})`);
  // Allt sannreynt ÁÐUR en nokkuð er skrifað, svo hálf pörun verði ekki til af fyrirsjáanlegri ástæðu.
  const radir = [];
  for (const l of lyklar) radir.push(await saekjaDrag(l));
  for (const x of radir) {
    if (x.d.payday_invoice_id != null && Number(x.d.payday_invoice_id) !== invoiceId) throw new Villa(409, `${x.d.worksite_name} ${x.d.work_month} er þegar tengt öðrum reikningi`);
    if (['void', 'skipped', 'merged'].includes(String(x.d.status || ''))) throw new Villa(409, `${x.d.worksite_name} ${x.d.work_month} er ekki opið drag`);
  }
  const fyrir = await sb(`invoice_drafts?payday_invoice_id=eq.${invoiceId}&select=id,worksite_name,work_month`);
  const onnur = fyrir.filter((f) => !radir.some((x) => x.d.id === f.id));
  if (onnur.length) throw new Villa(409, `R-${inv.tilvisun} hangir þegar á drögum: ${onnur.map((o) => o.worksite_name + ' ' + o.work_month).join(', ')}`);

  const at = new Date().toISOString();
  for (const x of radir) {
    if (x.d.payday_invoice_id != null) continue;   // þegar tengt þessum reikningi
    const hafnad = x.hafnad.filter((i) => i !== invoiceId);
    // Skráningin fyrst: tenging án skráningar væri ekki afturkallanleg héðan.
    await merkja(x.lykill, { porun: { invoice_id: invoiceId, tilvisun: inv.tilvisun, at, by: by || null }, porun_hafnad: hafnad.length ? hafnad : null });
    const ut = await skrifaTengingu(x.d.id, 'is.null', invoiceId, by);
    if (!ut || !ut.length) throw new Villa(409, `${x.d.worksite_name} ${x.d.work_month} breyttist á meðan — sæktu aftur`);
  }
  return { ok: true, tilvisun: inv.tilvisun, drafts: lyklar };
}

async function aftengja(invoiceId, lyklar, by) {
  const radir = [];
  for (const l of lyklar) radir.push(await saekjaDrag(l));
  for (const x of radir) {
    if (x.d.payday_invoice_id == null) continue;
    if (Number(x.d.payday_invoice_id) !== invoiceId || !x.porun || Number(x.porun.invoice_id) !== invoiceId) {
      throw new Villa(409, `${x.d.worksite_name} ${x.d.work_month}: tengingin var ekki gerð í Kröfu yfirliti og er ekki rofin hér`);
    }
  }
  for (const x of radir) {
    await merkja(x.lykill, { porun: null, porun_hafnad: [...new Set([...x.hafnad, invoiceId])] });
    if (x.d.payday_invoice_id == null) continue;   // sjálfvirk pörun: höfnunin nægir
    const ut = await skrifaTengingu(x.d.id, 'eq.' + invoiceId, null, by);
    if (!ut || !ut.length) throw new Villa(409, `${x.d.worksite_name} ${x.d.work_month} breyttist á meðan — sæktu aftur`);
  }
  return { ok: true, drafts: lyklar };
}

async function adgerd(event) {
  let body; try { body = JSON.parse(event.body || '{}'); } catch (_) { return { status: 400, body: { error: 'bad json' } }; }
  try {
    const invoiceId = Number(body.invoice_id);
    const lyklar = [...new Set(Array.isArray(body.drafts) ? body.drafts.map(String) : [])];
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) throw new Villa(400, 'invoice_id vantar');
    if (!lyklar.length || lyklar.length > 6) throw new Villa(400, 'drafts vantar (1–6)');
    const by = body.by ? String(body.by).slice(0, 40) : null;
    if (body.action === 'para') return { status: 200, body: await para(invoiceId, lyklar, by) };
    if (body.action === 'aftengja') return { status: 200, body: await aftengja(invoiceId, lyklar, by) };
    throw new Villa(400, 'óþekkt aðgerð');
  } catch (e) { return { status: e.status || 502, body: { error: e.message } }; }
}

module.exports = { adgerd };
