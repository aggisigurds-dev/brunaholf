// vefur-fyrirspurn.js — fyrirspurnarformið á nýja vefnum (vefur/): fyrirspurn gests verður mál á Þjónustuborðinu.
//
// POST /api/vefur-fyrirspurn { thjonusta, nafn, simi, netfang, heimilisfang, skilabod, fjoldi, husnaedi, skra, skra_nafn, vefsida, ms }
//   → { ok: true }                 málið er komið á borðið (óúthlutað = Master, eins og erindi úr þjónustugáttinni)
//   → { error }                    400 vantar eða ógilt · 403 röng síða · 429 of margar · 502 vistun brást
//
// ENGINN PÓSTUR FER ÚT. Gesturinn sér staðfestingu á síðunni og starfsmaður svarar honum sjálfur.
//
// AÐGANGUR. Opið öllum gestum, svo hér er aðeins skrifað og aldrei lesið til baka: svarið ber hvorki númer málsins né gögn.
// Vörn gegn ruslpósti: falinn reitur (vefsida) og of hröð útfylling fá „ok“ án þess að neitt vistist, mest 5 á IP-tölu á 10 mín.
// og mest 40 fyrirspurnir alls á klukkustund.
//
// SKJAL. Ein mynd eða PDF, mest 4 MB. Gerðin er lesin af fyrstu bætunum, ekki af því sem vafrinn segir. Skjalið fer í einkahólfið
// `gatt` undir vefur-fyrirspurnir/ og undirritaður hlekkur á það í thjonustubeidni_files, sem borðið sýnir undir „Fylgiskjöl“.

const crypto = require('crypto');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const UPPRUNI = ['https://brunaholf.netlify.app', 'https://www.brunaholf.is', 'https://brunaholf.is'];
const BUCKET = 'gatt';
const MAX_SKRA = 4 * 1024 * 1024;
const HLEKKUR_SEK = 365 * 24 * 3600;
const MIN_MS = 2500;            // enginn fyllir formið út á skemmri tíma
const MAX_IP = 5, IP_MS = 600e3, MAX_KLST = 40;

// Sömu lyklar og í vefur/v3-skrar/site/fyrirspurn.js. brunaholf: true = verk Brunahólfs ehf., annars Slökkvitækja.
const THJONUSTA = {
  arsskodun: { heiti: 'Ársskoðun slökkvitækja' },
  slokkvitaeki: { heiti: 'Slökkvitæki' },
  brunathettingar: { heiti: 'Brunaþéttingar', brunaholf: true },
  brunakerfi: { heiti: 'Brunaviðvörunarkerfi' },
  vatnsudakerfi: { heiti: 'Vatnsúðakerfi' },
  eldhuskerfi: { heiti: 'Slökkvikerfi í eldhúsi' },
  neydarlysing: { heiti: 'Neyðarlýsing' },
  stigleidslur: { heiti: 'Stigleiðslur' },
  brunaslongur: { heiti: 'Brunaslöngur' },
  reyklosun: { heiti: 'Reyklosun og reyklúgur' },
  ryming: { heiti: 'Rýmingaráætlun' },
  hurdir: { heiti: 'Eldvarnarhurðir', brunaholf: true },
  hafar: { heiti: 'Eldhúsháfar og útsog' },
  urbaetur: { heiti: 'Úrbætur eftir eldvarnaúttekt', brunaholf: true },
  samningur: { heiti: 'Þjónustusamningur' },
  gatt: { heiti: 'Kynning á þjónustugátt' },
  malun: { heiti: 'Eldvarnamálun', brunaholf: true },
  klaedning: { heiti: 'Brunavarnaklæðningar', brunaholf: true },
  holfun: { heiti: 'Brunahólfun', brunaholf: true },
  radgjof: { heiti: 'Eldvarnaráðgjöf', brunaholf: true },
  onnurkerfi: { heiti: 'Önnur slökkvikerfi' },
  skodun: { heiti: 'Skoðanir og úttektir' },
  annad: { heiti: 'Annað' },
};

const ip = {};      // talning innan sama ferlis; heildarþakið í grunninum grípur það sem sleppur hér

function hausar(event) {
  const o = (event.headers && (event.headers.origin || event.headers.Origin)) || '';
  const h = {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type',
  };
  if (UPPRUNI.includes(o)) h['Access-Control-Allow-Origin'] = o;
  return h;
}
const svar = (event, status, body) => ({ statusCode: status, headers: hausar(event), body: JSON.stringify(body) });

const lina = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const texti = (v, max) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').trim().slice(0, max);

/** Les reitina. Skilar { villa } eða { g } með hreinsuðum gildum. */
function lesa(b) {
  const g = {
    thjonusta: Object.prototype.hasOwnProperty.call(THJONUSTA, String(b.thjonusta)) ? String(b.thjonusta) : 'annad',
    nafn: lina(b.nafn, 100), simi: lina(b.simi, 30), netfang: lina(b.netfang, 120), heimilisfang: lina(b.heimilisfang, 160),
    fjoldi: lina(b.fjoldi, 20), husnaedi: lina(b.husnaedi, 60), skilabod: texti(b.skilabod, 3000),
  };
  if (!g.nafn) return { villa: 'Skrifaðu nafnið þitt.' };
  if (!g.simi && !g.netfang) return { villa: 'Skrifaðu símanúmer eða netfang svo við getum svarað þér.' };
  if (g.simi && g.simi.replace(/\D/g, '').length < 7) return { villa: 'Símanúmerið virðist ekki rétt.' };
  if (g.netfang && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(g.netfang)) return { villa: 'Netfangið virðist ekki rétt.' };
  return { g };
}

/** Gerð skjals eftir fyrstu bætunum: jpg, png, webp eða pdf. Annað er null. */
function gerd(buf) {
  if (buf.length > 12) {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ['image/jpeg', 'jpg'];
    if (buf.slice(0, 8).toString('hex') === '89504e470d0a1a0a') return ['image/png', 'png'];
    if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return ['image/webp', 'webp'];
    if (buf.slice(0, 5).toString('latin1') === '%PDF-') return ['application/pdf', 'pdf'];
  }
  return null;
}
function lesaSkra(s) {
  const m = /^data:[a-z0-9.+\/-]*;base64,([A-Za-z0-9+\/=]+)$/i.exec(String(s));
  const buf = m ? Buffer.from(m[1], 'base64') : null;
  if (!buf || !buf.length || buf.length > MAX_SKRA) return null;
  const t = gerd(buf);
  return t ? { buf, mime: t[0], ext: t[1] } : null;
}

/** Málið eins og það fer á Þjónustuborðið. */
function mal(g, skjal) {
  const t = THJONUSTA[g.thjonusta];
  const upplys = [
    ['Þjónusta', t.heiti], ['Félag', t.brunaholf ? 'Brunahólf ehf.' : 'Brunahólf Slökkvitæki ehf.'],
    ['Nafn', g.nafn], ['Sími', g.simi], ['Netfang', g.netfang], ['Heimilisfang', g.heimilisfang],
    ['Húsnæði', g.husnaedi], ['Fjöldi tækja', g.fjoldi], ['Fylgiskjal', skjal && skjal.nafn],
  ].filter((x) => x[1]).map((x) => x[0] + ': ' + x[1]).join('\n');
  const row = {
    customer_nafn: g.nafn,
    title: 'Fyrirspurn af vefnum: ' + t.heiti + ' — ' + g.nafn + (g.heimilisfang ? ', ' + g.heimilisfang : ''),
    summary: (g.skilabod || t.heiti).split('\n')[0].slice(0, 200) + ' · ' + (g.simi || g.netfang),
    notes: (g.skilabod ? g.skilabod + '\n\n' : '') + upplys,
    source: 'vefur', type: 'annad', flokkur: 'thjonusta', status: 'nytt', priority: 'venjulegur', created_by: 'vefsíðan',
    tags: ['vefur', 'fyrirspurn', 'thjonusta:' + g.thjonusta].concat(t.brunaholf ? ['brunaholf'] : []),
  };
  if (skjal) {
    row.attachment_count = 1;
    row.attachment_url = skjal.slod;
    row.attachment_name = skjal.nafn;
    if (skjal.mynd) row.myndir = [{ path: skjal.path, w: null, h: null, at: new Date().toISOString() }];
  }
  return row;
}

const LYKLAR = () => ({ apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` });
const sb = (path, init = {}) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...LYKLAR(), 'Content-Type': 'application/json', ...(init.headers || {}) } });

async function geymaSkra(s, nafn) {
  const path = `vefur-fyrirspurnir/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${s.ext}`;
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, { method: 'POST', headers: { ...LYKLAR(), 'Content-Type': s.mime, 'x-upsert': 'false' }, body: s.buf });
  if (!r.ok) return null;
  const u = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/${BUCKET}/${path}`, { method: 'POST', headers: { ...LYKLAR(), 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: HLEKKUR_SEK }) });
  if (!u.ok) return null;
  const j = await u.json();
  return j && j.signedURL ? { path, slod: `${SUPABASE_URL}/storage/v1${j.signedURL}`, nafn: lina(nafn, 80) || 'Skjal', mynd: s.mime !== 'application/pdf', mime: s.mime, staerd: s.buf.length } : null;
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: hausar(event), body: '' };
  if (event.httpMethod !== 'POST') return svar(event, 405, { error: 'Aðeins POST.' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return svar(event, 503, { error: 'Formið er ekki tengt.' });
  const h = event.headers || {};
  if (!UPPRUNI.includes(h.origin || h.Origin || '')) return svar(event, 403, { error: 'Ekki leyft héðan.' });
  let b;
  try { b = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || ''); } catch (_) { b = null; }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return svar(event, 400, { error: 'Ógild beiðni.' });

  if (lina(b.vefsida, 200) || !(Number(b.ms) >= MIN_MS)) return svar(event, 200, { ok: true });
  const { villa, g } = lesa(b);
  if (villa) return svar(event, 400, { error: villa });

  const addr = String(h['x-nf-client-connection-ip'] || h['x-forwarded-for'] || 'x').split(',')[0].trim();
  const nu = Date.now();
  ip[addr] = (ip[addr] || []).filter((t) => nu - t < IP_MS);
  if (ip[addr].length >= MAX_IP) return svar(event, 429, { error: 'Of margar fyrirspurnir í einu. Reyndu aftur eftir nokkrar mínútur eða hringdu í okkur.' });

  try {
    const sidan = encodeURIComponent(new Date(nu - 3600e3).toISOString());
    const cr = await sb(`thjonustubeidni?source=eq.vefur&created_at=gte.${sidan}&select=id&limit=${MAX_KLST}`);
    if (cr.ok && (await cr.json()).length >= MAX_KLST) return svar(event, 429, { error: 'Formið er upptekið í augnablikinu. Hringdu í okkur eða reyndu aftur síðar.' });

    let skjal = null;
    if (b.skra) {
      const s = lesaSkra(b.skra);
      if (!s) return svar(event, 400, { error: 'Skjalið þarf að vera mynd eða PDF, mest 4 MB.' });
      skjal = await geymaSkra(s, b.skra_nafn);
      if (!skjal) return svar(event, 502, { error: 'Ekki tókst að senda skjalið. Reyndu aftur eða sendu fyrirspurnina án þess.' });
    }
    const r = await sb('thjonustubeidni', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(mal(g, skjal)) });
    // Kranvörnin í grunninum getur stöðvað röð án villu og skilar þá tómum lista: það má aldrei heita móttekið.
    const vistad = r.ok ? await r.json() : null;
    if (!Array.isArray(vistad) || !vistad.length) {
      console.error('vefur-fyrirspurn: vistun brást', r.status);
      return svar(event, 502, { error: 'Ekki tókst að senda fyrirspurnina. Reyndu aftur eða hringdu í okkur.' });
    }
    ip[addr].push(nu);
    if (skjal) {
      // Málið er komið inn: bregðist þessi röð er fyrirspurnin samt móttekin og hlekkurinn stendur í attachment_url.
      const fr = await sb('thjonustubeidni_files', { method: 'POST', body: JSON.stringify({ beidni_id: vistad[0].id, name: skjal.nafn, url: skjal.slod, size: skjal.staerd, mime_type: skjal.mime }) }).catch(() => null);
      if (!fr || !fr.ok) console.error('vefur-fyrirspurn: fylgiskjal náðist ekki á málið', vistad[0].id);
    }
    return svar(event, 200, { ok: true });
  } catch (e) {
    console.error('vefur-fyrirspurn:', (e && e.message) || e);
    return svar(event, 502, { error: 'Ekki tókst að senda fyrirspurnina. Reyndu aftur eða hringdu í okkur.' });
  }
};

exports._prof = { lesa, mal, gerd, lesaSkra, THJONUSTA };
