// bok-innholf.js — innhólf bókhaldsins (05.12.2026): skrár og límdur texti úr hvaða tölvu sem er.
//
//   GET  /api/bok-innholf                    → { radir, bida }
//   GET  /api/bok-innholf?skra=<id>          → { url }  (undirrituð slóð í 5 mín; &texti=1 skilar líka textanum)
//   POST { action:'slod', nafn, staerd }     → undirrituð upphleðsluslóð í lokuðu fötuna `kostnadur` (innholf/…)
//   POST { action:'skra', path, nafn, skyring? }   skráir upphlaðna skrá og greinir hana; sama skrá aldrei tvisvar
//   POST { action:'vinna', id, profa?, felag? }    les posa-, banka- eða kortaskrá inn með innlestrinum sem fyrir er; PDF/mynd fer í `kostnadur` og er lesin
//   POST { action:'merkja', id, stada:'tilbuid'|'bidur', nidurstada? }
//   POST { action:'fjarlaegja', id }  ·  { action:'hreinsa' }   mjúk fjarlæging (deleted_at). Engu er eytt.
//
// Aðeins stjórnandi. Taflan bok_innholf og fatan eru lokaðar vafralyklinum.
'use strict';
const crypto = require('crypto');
const B = require('./_bok');
const I = require('./_bok-innholf');

const BUCKET = 'kostnadur';
const HAMARK = 25 * 1024 * 1024;
const SLOD = /^innholf\/\d{10,16}-[0-9a-f]{12}\.[a-z0-9]{1,8}$/;
const geymsla = (slod, opt) => fetch(process.env.SUPABASE_URL + '/storage/v1/' + slod, Object.assign({}, opt, { headers: B.sbH((opt && opt.headers) || {}) }));
const nuna = () => new Date().toISOString();
const patch = (id, br) => B.sb('bok_innholf?id=eq.' + id, { method: 'PATCH', body: JSON.stringify(br) });

async function ein(id) {
  const n = parseInt(id, 10);
  if (!n) return null;
  const [r] = (await B.sb('bok_innholf?select=*&deleted_at=is.null&id=eq.' + n)) || [];
  return r || null;
}
async function saekja(path) {
  const r = await geymsla('object/' + BUCKET + '/' + path);
  if (!r.ok) throw new Error('Skráin fannst ekki í geymslunni');
  return Buffer.from(await r.arrayBuffer());
}

async function skra(b, hver) {
  if (!SLOD.test(String(b.path || ''))) return B.json(400, { error: 'Ógild slóð skrár' });
  const buf = await saekja(b.path);
  if (!buf.length || buf.length > HAMARK) return B.json(400, { error: 'Skráin er tóm eða stærri en 25 MB' });
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const [til] = (await B.sb('bok_innholf?select=id,stada&deleted_at=is.null&sha256=eq.' + sha)) || [];
  if (til) return B.json(200, { ok: true, id: til.id, til_adur: true, stada: til.stada });
  const nafn = String(b.nafn || 'skra').slice(0, 160);
  const g = I.greina(nafn, buf);
  const [ny] = await B.sb('bok_innholf?select=id', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({
    nafn, mime: String(b.mime || '').slice(0, 120) || null, staerd: buf.length, storage_path: b.path, sha256: sha,
    skyring: b.skyring ? String(b.skyring).slice(0, 600) : null, tegund: g.tegund, nidurstada: g.lysing, hofundur: hver }) });
  return B.json(200, { ok: true, id: ny.id, tegund: g.tegund });
}

// PDF eða mynd sem á enga bankafærslu enn (23.12.2026, Agnar: „finndu vantandi reikninga í póstinum“): verður röð í
// `kostnadur` og bok-skjal-lesa-background les hana. Sama skrá er aldrei skráð tvisvar (sha256).
async function lesaSkjal(r, b, hver, event) {
  const SKJ = require('./_bok-skjal');
  const e = SKJ.ending(r.storage_path);
  if (!e) return B.json(400, { error: 'Aðeins PDF eða mynd (jpg, png, webp)' });
  let [til] = (await B.sb('kostnadur?select=id,ai&sha256=eq.' + r.sha256 + '&order=id&limit=1')) || [];
  const var_til = !!til;
  if (!til) [til] = await B.sb('kostnadur?select=id,ai', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({
    account: 'innholf', message_id: 'innholf:' + r.id, attachment_key: r.sha256, uppruni: 'innholf', uppruna_id: String(r.id), sha256: r.sha256,
    storage_path: r.storage_path, skra_nafn: r.nafn, mime: SKJ.MIME[e], staerd: r.staerd, tegund: 'annad', stada: 'nytt',
    felag: ['brunaholf', 'slokkvitaeki'].includes(b.felag) ? b.felag : null, samantekt: 'Úr innhólfinu, ólesið.' }) });
  if (!til.ai) {
    const h = (event && event.headers) || {};
    await fetch((process.env.URL || 'https://brunaholf.netlify.app') + '/.netlify/functions/bok-skjal-lesa-background?id=' + til.id, { method: 'POST', headers: { cookie: h.cookie || h.Cookie || '', 'x-hub-toki': '' } });   // tómur tóki: annars gengur þjóns-tóki _vord fyrir kökunni → 403
  }
  await patch(r.id, { stada: 'tilbuid', lokid_at: nuna(), lokid_af: hver, nidurstada: (var_til ? 'Var þegar til sem skjal ' : 'Skráð sem skjal ') + til.id });
  return B.json(200, { ok: true, id: til.id, til_adur: var_til });
}

async function vinna(b, hver, event) {
  const r = await ein(b.id);
  if (!r) return B.json(404, { error: 'Skráin fannst ekki' });
  if (r.tegund === 'skjal') return await lesaSkjal(r, b, hver, event);
  if (!['teya', 'banki', 'kort'].includes(r.tegund)) return B.json(400, { error: 'Þessi skrá les ekki sjálfkrafa inn. Biddu Claude að lesa hana.' });
  const buf = await saekja(r.storage_path);
  const svar = r.tegund === 'teya'
    ? await require('./bok-teya').flytjaInn({ csv: buf.toString('utf8'), nafn: r.nafn, profa: !!b.profa })
    : await require('./bok-banki').flytjaInn({ felag: b.felag, skra_b64: buf.toString('base64'), profa: !!b.profa }, hver);
  if (svar.statusCode === 200 && !b.profa) {
    const j = JSON.parse(svar.body);
    const hvert = r.tegund === 'teya' ? 'posann (Slökkvitæki)' : (b.felag === 'brunaholf' ? 'Brunahólf' : 'Brunahólf Slökkvitæki');
    await patch(r.id, { stada: 'tilbuid', lokid_at: nuna(), lokid_af: hver, nidurstada: 'Lesið inn á ' + hvert + ': ' + j.nyjar + ' nýjar færslur' + (j.til_adur ? ', ' + j.til_adur + ' voru til áður' : '') });
  }
  return svar;
}

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  try {
    if (event.httpMethod === 'POST') {
      let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (_) { return B.json(400, { error: 'Ógilt JSON' }); }
      if (b.action === 'slod') {
        if (!(+b.staerd > 0) || +b.staerd > HAMARK) return B.json(400, { error: 'Skráin er tóm eða stærri en 25 MB' });
        const path = 'innholf/' + Date.now() + '-' + crypto.randomBytes(6).toString('hex') + '.' + I.ending(b.nafn);
        const r = await geymsla('object/upload/sign/' + BUCKET + '/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });   // tómur búkur með JSON-haus fær höfnun frá Storage
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !(j.signedURL || j.url)) return B.json(502, { error: 'Gat ekki útbúið upphleðslu' });
        return B.json(200, { uploadUrl: process.env.SUPABASE_URL + '/storage/v1' + (j.signedURL || j.url), path });
      }
      if (b.action === 'skra') return await skra(b, hl.nafn);
      if (b.action === 'vinna') return await vinna(b, hl.nafn, event);
      if (b.action === 'hreinsa') {
        const h = await B.sb('bok_innholf?deleted_at=is.null&stada=eq.tilbuid&select=id', { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ deleted_at: nuna() }) });
        return B.json(200, { ok: true, fjoldi: (h || []).length });
      }
      if (b.action === 'merkja' || b.action === 'fjarlaegja') {
        const r = await ein(b.id);
        if (!r) return B.json(404, { error: 'Skráin fannst ekki' });
        if (b.action === 'fjarlaegja') { await patch(r.id, { deleted_at: nuna() }); return B.json(200, { ok: true }); }
        if (!['tilbuid', 'bidur'].includes(b.stada)) return B.json(400, { error: 'stada ógild' });
        const br = b.stada === 'tilbuid' ? { stada: 'tilbuid', lokid_at: nuna(), lokid_af: hl.nafn } : { stada: 'bidur', lokid_at: null, lokid_af: null };
        if (b.nidurstada) br.nidurstada = String(b.nidurstada).slice(0, 600);
        await patch(r.id, br);
        return B.json(200, { ok: true });
      }
      return B.json(400, { error: 'action óþekkt' });
    }
    if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });
    const p = event.queryStringParameters || {};
    if (p.skra) {
      const r = await ein(p.skra);
      if (!r) return B.json(404, { error: 'Skráin fannst ekki' });
      const s = await geymsla('object/sign/' + BUCKET + '/' + r.storage_path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ expiresIn: 300 }) });
      const j = await s.json().catch(() => ({}));
      if (!s.ok || !j.signedURL) return B.json(502, { error: 'Gat ekki opnað skrána' });
      const ut = { url: process.env.SUPABASE_URL + '/storage/v1' + j.signedURL, nafn: r.nafn };
      if (p.texti && /\.(csv|txt|json|md)$/i.test(r.nafn)) ut.texti = (await saekja(r.storage_path)).toString('utf8').slice(0, 200000);
      return B.json(200, ut);
    }
    const radir = (await B.sb('bok_innholf?select=id,created_at,nafn,mime,staerd,skyring,tegund,stada,nidurstada,hofundur,lokid_at,lokid_af&deleted_at=is.null&order=created_at.desc,id.desc&limit=200')) || [];
    return B.json(200, { radir, bida: radir.filter((r) => r.stada === 'bidur').length });
  } catch (e) {
    return B.json(500, { error: String(e.message || e).slice(0, 300) });
  }
};

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-innholf', stjornandi: true }); }
