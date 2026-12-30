// efnislisti-lestur.js — efni og tímar úr Efnislista á nýjum Brunahólfsreikningum, sjálfkrafa (30.12.2026).
//
// Agnar 30.12.2026: „Já, lesa sjálfkrafa. Les nýja reikninga frá nr. 409 og birtir aðeins þá sem stemma við upphæð".
// Reikningar til og með 408 voru lesnir í höndunum og eru aldrei skrifaðir héðan.
//
//   POST /api/efnislisti-lestur                 → sama keyrsla og áætlunin (efnislisti-lestur-background, 07:45 og 15:45)
//   POST /api/efnislisti-lestur?prufa=<númer>   → les skjöl eins reiknings og skilar línunum; skrifar ekkert
//
// Gangur: nýr reikningur án efnislista → fylgiskjöl sótt úr Payday (aðeins lesið þar) → lesin → borin við upphæð án VSK
// → payday_linur.efnislisti, sem bok-hragogn.js birtir. Stemmi skjal ekki er því sleppt, númerið skráð í automation_runs og
// app_kv['efnislisti_lestur'], og aðeins lesið aftur ef nýtt skjal bætist við.
'use strict';
const L = require('./_efnislisti-lestur.js');

const FRA_NUMERI = 409, DAGAR = 120, ENDURSKODA_DAGA = 21;
const KV = 'efnislisti_lestur', BUCKET = 'payday-skjol';
const haus = () => ({ apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' });
const dagur = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

async function sb(slod, init = {}) {
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${slod}`, { ...init, headers: { ...haus(), ...(init.headers || {}) }, signal: AbortSignal.timeout(20000) });
  const t = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
async function saekjaSkjal(slod) {
  const r = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/${BUCKET}/${slod.split('/').map(encodeURIComponent).join('/')}`, { headers: haus(), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`Skjal ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
async function lesa(skjol, an_vsk) {
  const lesin = [], villur = [];
  for (const s of skjol) {
    try { lesin.push(await L.lesaSkjal(await saekjaSkjal(s.storage_path), s.skraarnafn)); } catch (e) { villur.push(String(e.message || e).slice(0, 120)); }
  }
  return { val: L.velja(lesin, an_vsk), villur };
}
const fylgiskjol = (numer) => sb(`payday_skjol?select=id,tilvisun,skraarnafn,storage_path&tegund=eq.fylgiskjal&tilvisun=in.(${numer.join(',')})&order=id.asc`);

async function keyra() {
  const ut = { nyir: 0, lesnir: [], stemma_ekki: [], an_skjals: [], villur: [] };
  const allir = await sb('invoices?select=id,tilvisun,kt_greidanda,customer_name,utgafudagur,gjalddagi,hofudstoll,payday_uuid&source=eq.payday&payday_uuid=not.is.null&status=not.in.(DRAFT,CREDIT)'
    + `&hofudstoll=gt.0&utgafudagur=gte.${dagur(DAGAR)}&order=utgafudagur.desc,id.desc&limit=500`);
  const nyir = (allir || []).filter((i) => /^\d+$/.test(i.tilvisun) && Number(i.tilvisun) >= FRA_NUMERI);
  if (!nyir.length) return ut;
  const numer = nyir.map((i) => i.tilvisun);
  const [til, kannad, kv] = await Promise.all([
    sb(`payday_linur?select=tilvisun&efnislisti=not.is.null&tilvisun=in.(${numer.join(',')})`),
    sb(`payday_skjol?select=payday_uuid,tegund&tegund=in.(reikningur,kannad)&tilvisun=in.(${numer.join(',')})`),
    sb(`app_kv?select=value&key=eq.${KV}`),
  ]);
  const komid = new Set(til.map((r) => r.tilvisun)), eftir = nyir.filter((i) => !komid.has(i.tilvisun));
  ut.nyir = eftir.length;
  if (!eftir.length) return ut;

  // 1) Fylgiskjöl sem vantar. Reikningur án skjals er skoðaður aftur í þrjár vikur: skjalið getur bæst við eftir á.
  const medSkjal = new Set((await fylgiskjol(numer)).map((s) => s.tilvisun));
  const sott = { reikningur: new Set(), kannad: new Set() };
  for (const r of kannad) sott[r.tegund].add(r.payday_uuid);
  for (const i of eftir) if (!medSkjal.has(i.tilvisun) && i.utgafudagur >= dagur(ENDURSKODA_DAGA)) sott.kannad.delete(i.payday_uuid);
  const s = { reikningar: 0, fylgiskjol: 0, med_fylgiskjol: 0, unnid: 0, villur: ut.villur };
  const { _vinnaReikning } = require('./payday-skjol-background.js');
  for (const i of eftir) if (!sott.kannad.has(i.payday_uuid)) await _vinnaReikning(i, sott, false, s);

  // 2) Lesið, borið við upphæð og vistað.
  const skjol = await fylgiskjol(numer), fyrri = (kv[0] && kv[0].value && kv[0].value.stemma_ekki) || {}, nu = {};
  for (const i of eftir) {
    const t = i.tilvisun, min = skjol.filter((x) => x.tilvisun === t);
    if (!min.length) { ut.an_skjals.push(t); continue; }
    const audkenni = min.map((x) => x.id).join(',') + ':' + i.hofudstoll;
    if (fyrri[t] === audkenni) { nu[t] = audkenni; ut.stemma_ekki.push(t); continue; }
    try {
      const { val, villur } = await lesa(min, i.hofudstoll);
      if (val) {
        const r = await sb(`payday_linur?tilvisun=eq.${t}&efnislisti=is.null`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ efnislisti: val.linur }) });
        if (r.length) ut.lesnir.push(t); else ut.villur.push(`${t}: reikningslínur ekki komnar`);
      } else if (villur.length) ut.villur.push(`${t}: ${villur[0]}`);
      else { nu[t] = audkenni; ut.stemma_ekki.push(t); }
    } catch (e) { ut.villur.push(`${t}: ${String(e.message || e).slice(0, 160)}`); }
  }
  await sb('app_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: KV, value: { stemma_ekki: nu }, updated_at: new Date().toISOString() }) });
  return ut;
}

const lysing = (u) => `${u.nyir} án efnislista · lesnir: ${u.lesnir.join(', ') || 'engir'} · stemma ekki: ${u.stemma_ekki.join(', ') || 'engir'} · án skjals: ${u.an_skjals.length}`
  + (u.villur.length ? ` · ${u.villur.length} villur: ${u.villur[0]}` : '');

const svar = (kodi, o) => ({ statusCode: kodi, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(o) });
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return svar(405, { error: 'POST' });
  const prufa = (event.queryStringParameters || {}).prufa;
  try {
    if (prufa === undefined) return svar(200, await keyra());
    if (!/^\d{1,6}$/.test(prufa)) return svar(400, { error: 'prufa: reikningsnúmer' });
    const [i] = await sb(`invoices?select=tilvisun,hofudstoll&source=eq.payday&tilvisun=eq.${prufa}&limit=1`);
    if (!i) return svar(404, { error: 'Reikningur fannst ekki' });
    const skjol = await fylgiskjol([prufa]);
    return svar(200, { prufa, skjol: skjol.length, ...(await lesa(skjol, i.hofudstoll)) });
  } catch (e) { return svar(500, { error: String(e.message || e).slice(0, 300) }); }
};
exports.keyra = keyra; exports.lysing = lysing;

// ── Vörður: innskráning (hub_user) eða tóki — sjá _vord.js. Aðeins stjórnandi: skrifar í reikningsgögn. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'efnislisti-lestur', stjornandi: true, krefst: true }); }
