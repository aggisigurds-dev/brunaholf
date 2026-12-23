// _bok-skjal.js — nýtt fylgiskjal beint á banka- eða kortafærslu (05.12.2026, Agnar: „tengt réttu skjölin inn við hvert“).
// Skráin fer í fötuna `kostnadur`, verður röð í `kostnadur` og tengist færslunni strax; lesturinn keyrir á eftir í
// bok-skjal-lesa-background. Sama skrá er aldrei skráð tvisvar (sha256).
'use strict';
const crypto = require('crypto');
const K = require('./_bok-banki');
const BUCKET = 'kostnadur';
const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const ending = (s) => { const e = String(s || '').toLowerCase().split('.').pop(); return MIME[e] ? e : null; };
const rettSlod = (path, tx) => new RegExp('^banki/' + tx + '/\\d{10,16}\\.(pdf|jpe?g|png|webp)$').test(String(path || ''));
const geymsla = (B, slod, opt) => fetch(process.env.SUPABASE_URL + '/storage/v1/' + slod, Object.assign({}, opt, { headers: B.sbH((opt && opt.headers) || {}) }));

/* Röðin áður en skjalið er lesið: gildin koma af færslunni og það stendur í samantektinni, VSK er autt. Tegundin er
 * 'annad' þar til lesturinn hefur flokkað það, svo ólesin skrá telst hvergi sem innkaup. */
function nyRod(f, b, sha, buf) {
  const e = ending(b.path), erl = f.mynt && f.erlend_upphaed;
  return { account: 'banki', message_id: 'banki:' + f.id, attachment_key: sha, uppruni: 'banki', uppruna_id: String(f.id), sha256: sha, storage_path: b.path,
    skra_nafn: String(b.nafn || 'skjal.' + e).slice(0, 160), mime: MIME[e], staerd: buf.length, felag: f.felag, tegund: 'annad', stada: 'nytt',
    seljandi: f.motadili, seljandi_kt: f.motadili_kt, dags: f.bokunardagur, upphaed: erl ? Math.abs(+f.erlend_upphaed) : Math.abs(+f.upphaed), gjaldmidill: erl ? f.mynt : 'ISK',
    samantekt: 'Hlaðið upp á færslu. Ólesið: seljandi, dagsetning og upphæð eru tekin af færslunni.' };
}

async function tengja(B, f, kid, upphaed, hver, stada) {
  const [er] = (await B.sb('bok_paranir?select=id,stada&bank_tx_id=eq.' + f.id + '&kostnadur_id=eq.' + kid)) || [];
  if (er && er.stada === 'stadfest') return;   // ákvörðun sem er komin er aldrei lækkuð
  const rod = { felag: f.felag, bank_tx_id: f.id, kostnadur_id: kid, upphaed, stada, stadfest_af: stada === 'stadfest' ? hver : null, updated_at: new Date().toISOString() };
  await B.sb('bok_paranir' + (er ? '?id=eq.' + er.id : ''), { method: er ? 'PATCH' : 'POST', body: JSON.stringify(rod) });
}

async function slod(B, f, b) {
  const e = ending('x.' + String(b.ext || ''));
  if (!e) return B.json(400, { error: 'Aðeins PDF eða mynd (jpg, png, webp)' });
  const path = 'banki/' + f.id + '/' + Date.now() + '.' + e;
  const r = await geymsla(B, 'object/upload/sign/' + BUCKET + '/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });   // tómur búkur með JSON-haus fær höfnun frá Storage
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !(j.signedURL || j.url)) return B.json(502, { error: 'Gat ekki útbúið upphleðslu' });
  return B.json(200, { uploadUrl: process.env.SUPABASE_URL + '/storage/v1' + (j.signedURL || j.url), path, mime: MIME[e] });
}

async function skra(B, f, b, hver, event) {
  if (!rettSlod(b.path, f.id)) return B.json(400, { error: 'Ógild slóð skjals' });
  const r = await geymsla(B, 'object/' + BUCKET + '/' + b.path);
  if (!r.ok) return B.json(400, { error: 'Skráin skilaði sér ekki í geymsluna' });
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length || buf.length > 15e6) return B.json(400, { error: 'Skráin er tóm eða stærri en 15 MB' });
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const dalkar = 'id,upphaed,tvitak_af,felag,tegund,stada,gjaldmidill,samantekt,uppruni,uppruna_id,ai';
  let [til] = (await B.sb('kostnadur?select=' + dalkar + '&sha256=eq.' + sha + '&order=id&limit=1')) || [];
  if (til && til.tvitak_af) [til] = (await B.sb('kostnadur?select=' + dalkar + '&id=eq.' + til.tvitak_af)) || [];
  if (til && !(til.uppruni === 'banki' && !til.ai)) {
    // Skjalið er til. Grænt hak aðeins ef það stemmir og hangir ekki þegar á annarri færslu.
    const annars = (await B.sb('bok_paranir?select=id&kostnadur_id=eq.' + til.id + '&stada=eq.stadfest&bank_tx_id=neq.' + f.id + '&limit=1')) || [];
    const astaeda = annars.length ? 'sama skjal er þegar tengt annarri færslu' : K.samraemi(f, til);
    await tengja(B, f, til.id, til.upphaed, hver, astaeda ? 'tillaga' : 'stadfest');
    return B.json(200, { ok: true, id: til.id, til_adur: true, athuga: astaeda });
  }
  let ny = til;   // ólesin röð úr fyrri tilraun: lesturinn er ræstur aftur
  if (!ny) [ny] = await B.sb('kostnadur?select=id,upphaed', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(nyRod(f, b, sha, buf)) });
  await tengja(B, f, ny.id, ny.upphaed, hver, 'tillaga');
  let lestur = false;
  try {
    const h = event.headers || {};
    const k = await fetch((process.env.URL || 'https://brunaholf.netlify.app') + '/.netlify/functions/bok-skjal-lesa-background?id=' + ny.id, { method: 'POST', headers: { cookie: h.cookie || h.Cookie || '', 'x-hub-toki': '' } });   // tómur tóki: annars gengur þjóns-tóki _vord fyrir kökunni → 403
    lestur = k.status === 202 || k.ok;
  } catch (_) {}
  return B.json(200, { ok: true, id: ny.id, lestur });
}

module.exports = { slod, skra, nyRod, rettSlod, ending, tengja, MIME, BUCKET };
