// krofu-pakki.js — „📑 PDF-pakki til yfirferðar“ úr Kröfu yfirliti (Agnar 19.12.2026: „hakað við nokkrar kröfur svo efnislistinn og
// tímablaðið komi fyrir hvert í eitt pdf skjal sem ég get downloadað … svo ég geti sent það til yfirmanns svo hann geti farið yfir og
// gefið mér staðfestingu“).
//
//   POST /api/krofu-pakki   { krofur: [{ ws, wm, kunni?, upphaed?, klst? }, …] }      (ws = verkstaður, wm = 'YYYY-MM')
//     → { ok, base64, filename, pageCount, bytes, krofur: [{ ws, wm, bls_fra, bls_til, efnislisti, timaskyrsla, vantar:[…] }] }
//
// Pakkinn er EITT PDF: forsíða (listi yfir kröfurnar með blaðsíðutali, „Samþykkt“-reit við hverja og línu fyrir staðfestingu yfirmanns)
// og svo, fyrir hverja kröfu í þeirri röð sem hakað var: Efnislistinn og Tímaskýrslan.
//
// HVAÐA SKJÖL: sömu reglur og „Senda í bókun“ — js/bokun-skjol.js (velja): ein útgáfa Efnislistans (aðalskjalið ⭐ ef það er til,
// annars samsetta skjalið Efnislisti + Tímaskýrsla, annars Efnislisti einn og sér) og Tímaskýrslan nema hún sé þegar í samsetta skjalinu.
// Payday-reikningur er aldrei með, ekki heldur innri viðhengi. Skrá sem er ekki PDF (xlsx, ods, mynd) fer ekki í pakkann; hún stendur
// á forsíðunni sem „vantar“ svo yfirmaðurinn sjái að eitthvað vantar í stað þess að halda að allt sé með.
//
// AÐEINS LESTUR: ekkert er skrifað í grunninn og ekkert er sent. Aðgangur: innskráður starfsmaður (hub_user-kakan). Niðurstaðan fer
// beint til notandans sem base64 (Netlify-svar mest 6 MB, því þak á 4,3 MB af PDF); ekkert er geymt á þjóninum.

const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const V = require('./_vord');
const G = require('./_google');
const BS = require('../../js/bokun-skjol.js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SB_BUCKET = 'efnislisti-pdf';
const MEST_KROFUR = 12;                   // forsíðan tekur 12 raðir ásamt staðfestingarreitnum
const MEST_BAETI_SKJAL = 10 * 1024 * 1024;
const MEST_PAKKI = 4.3 * 1024 * 1024;      // base64 bætir við ~33 % og Netlify-svar má ekki fara yfir 6 MB

const svar = (status, body) => ({
  statusCode: status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  body: JSON.stringify(body),
});

const MAN = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
function manudurTxt(wm) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(wm || ''));
  if (!m || +m[2] < 1 || +m[2] > 12) return String(wm || '');
  const n = MAN[+m[2] - 1];
  return n.charAt(0).toUpperCase() + n.slice(1) + ' ' + m[1];
}
const kr = (n) => (Math.round(Number(n) || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' kr';
const klstTxt = (n) => (Math.round((Number(n) || 0) * 100) / 100).toString().replace('.', ',');
const dagsTxt = (d) => d.toISOString().slice(0, 10).split('-').reverse().join('.');

// ── hreinsun og velja skjöl (hrein föll — prófuð í test/krofu-pakki.test.js) ──────────────────────────────────────────────
function hreinsaKrofur(hrattIn) {
  if (!Array.isArray(hrattIn) || !hrattIn.length) return { villa: 'Hakaðu við að minnsta kosti eina kröfu.' };
  if (hrattIn.length > MEST_KROFUR) return { villa: 'Mest ' + MEST_KROFUR + ' kröfur í einum pakka — þú valdir ' + hrattIn.length + '.' };
  const sed = new Set(), ut = [];
  for (const k of hrattIn) {
    const ws = String((k && k.ws) || '').trim(), wm = String((k && k.wm) || '').trim();
    const kunni = String((k && k.kunni) || '').trim().slice(0, 80), nr = String((k && k.nr) || '').trim().slice(0, 24);
    // 19.12.2026: hvaða krafa sem er má vera með. Krafa sem á hvorki verkstað né vinnumánuð (t.d. Payday-krafa án drags) fær enga
    // skjalaleit — hún stendur á forsíðunni með „VANTAR“ — en verður að bera eitthvað til að þekkja hana á (nafn eða R-númer).
    if (ws.length > 120 || (wm && !/^\d{4}-(0[1-9]|1[0-2])$/.test(wm))) return { villa: 'Ógild krafa (' + ws.slice(0, 40) + ' ' + wm.slice(0, 10) + ').' };
    if (!ws && !wm && !kunni && !nr) return { villa: 'Krafa án nafns, verkstaðar og mánaðar.' };
    const gilt = !!(ws && wm);
    if (gilt) {
      if (sed.has(ws + '|' + wm)) continue;           // sama verk og mánuður tvisvar → einu sinni
      sed.add(ws + '|' + wm);
    }
    const tala = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);
    ut.push({ ws, wm, kunni, nr, upphaed: tala(k && k.upphaed), klst: tala(k && k.klst) });
  }
  return { krofur: ut };
}

// docs = efnislisti_documents-raðir (verkstaður, mánuður). → { efn, tima, timaIEfn, vantar:[…] }
function veljaSkjol(docs) {
  const v = BS.velja(docs || []);
  const hak = v.skjol.filter((d) => d._hakad);
  const erPdf = (d) => BS.ending(d) === 'pdf';
  const adal = hak.find((d) => d.is_primary && d.doc_type !== 'timabok_pdf' && erPdf(d));
  const samsett = hak.find((d) => d.doc_type === 'efnislisti_timabok_pdf' && erPdf(d));
  const einn = hak.find((d) => (d.doc_type === 'efnislisti_pdf' || d.doc_type === 'efnislisti') && erPdf(d));
  const efn = adal || samsett || einn || null;
  const tima = hak.find((d) => d.doc_type === 'timabok_pdf' && erPdf(d)) || null;
  const timaIEfn = !!(efn && efn.doc_type === 'efnislisti_timabok_pdf');
  const vantar = [];
  if (!efn) {
    const ekkiPdf = hak.find((d) => d.doc_type !== 'timabok_pdf' && !erPdf(d));
    vantar.push(ekkiPdf ? 'Efnislistinn er ' + BS.ending(ekkiPdf).toUpperCase() + '-skjal, ekki PDF — fylgir ekki' : 'Enginn Efnislisti vistaður');
  }
  if (!tima && !timaIEfn) vantar.push('Engin Tímaskýrsla vistuð');
  return { efn, tima: timaIEfn ? null : tima, timaIEfn, vantar };
}

// ── sækja bæti skjals: Supabase-hýst (sb:) eða Drive ─────────────────────────────────────────────────────────────────────
async function baetiUrSb(rawPath) {
  const path = String(rawPath || '').split('?')[0].replace(/^\/+/, '');
  if (!path || path.includes('..')) throw new Error('ógild sb-slóð');
  const enc = path.split('/').map((s) => encodeURIComponent(s)).join('/');
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${SB_BUCKET}/${enc}`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
  if (!r.ok) throw new Error('geymsla ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}
async function baetiUrDrive(id) {
  if (!/^[\w-]{10,}$/.test(id)) throw new Error('ógilt Drive-id');
  const token = await G.freshAccessToken();
  const r = await fetch('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media&supportsAllDrives=true', { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) throw new Error('Drive ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}
async function saekjaBaeti(d) {
  const id = String((d && d.drive_file_id) || '');
  const b = id.startsWith('sb:') ? await baetiUrSb(id.slice(3)) : await baetiUrDrive(id);
  if (b.length > MEST_BAETI_SKJAL) throw new Error('skjalið er stærra en 10 MB');
  return b;
}

async function lesaSkjol(ws, wm) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/efnislisti_documents?worksite_name=eq.${encodeURIComponent(ws)}&work_month=eq.${encodeURIComponent(wm)}&select=*&order=added_at.desc.nullslast`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  });
  if (!r.ok) throw new Error('efnislisti_documents ' + r.status);
  return r.json();
}

// ── forsíðan ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Helvetica í pdf-lib er WinAnsi: öll íslensku stafirnir (á é í ó ú ý ð þ æ ö) eru þar; annað (✓, →, emoji) verður „?“.
function heilt(font, s) {
  let ut = '';
  for (const ch of String(s == null ? '' : s)) { try { font.encodeText(ch); ut += ch; } catch (_) { ut += '?'; } }
  return ut;
}
function styttaTil(font, s, stærd, breidd) {
  let t = heilt(font, s);
  if (font.widthOfTextAtSize(t, stærd) <= breidd) return t;
  while (t.length > 1 && font.widthOfTextAtSize(t + '…', stærd) > breidd) t = t.slice(0, -1);
  return t.replace(/\s+$/, '') + '...';
}

// Önnur lína kröfunnar á forsíðunni: R-númer · verkstaður · mánuður — aðeins það sem er til (krafa án drags hefur kannski bara R-númerið).
function undirtexti(l) {
  const hlutar = [l.nr ? 'Krafa ' + l.nr : null, l.ws || null, l.wm ? manudurTxt(l.wm) : null].filter(Boolean);
  return hlutar.join(' · ') || '(engar upplýsingar um verk)';
}

async function teiknaForsidu(out, linur, ctx) {
  const f = await out.embedFont(StandardFonts.Helvetica), fb = await out.embedFont(StandardFonts.HelveticaBold);
  const sida = out.insertPage(0, [595.28, 841.89]);
  const W = 595.28, H = 841.89, M = 44;
  const blek = rgb(0.08, 0.1, 0.16), grar = rgb(0.4, 0.4, 0.42), lina = rgb(0.78, 0.76, 0.7), gull = rgb(0.62, 0.45, 0.1);
  const t = (s, x, y, o) => sida.drawText(heilt((o && o.feitt) ? fb : f, s), { x, y, size: (o && o.stærd) || 10, font: (o && o.feitt) ? fb : f, color: (o && o.litur) || blek });

  t('Brunahólf ehf.', M, H - 52, { feitt: true, stærd: 11, litur: gull });
  t('Efnislistar og tímaskýrslur til yfirferðar', M, H - 80, { feitt: true, stærd: 20 });
  // Hver lína er sýnd afrúnnuð (kr()), svo samtalan er summa afrúnnuðu talnanna — annars munar 1 kr á forsíðunni
  // og línunum (20.12.2026: 198.269,35 + 168.190 + 104.608,38 sýndist 471.068 en línurnar gáfu 471.067).
  const samtals = linur.reduce((a, l) => a + Math.round(Number(l.upphaed) || 0), 0);
  const haveUpph = linur.some((l) => l.upphaed != null);
  t('Útbúið ' + dagsTxt(ctx.nu) + ' · ' + linur.length + (linur.length === 1 ? ' krafa' : ' kröfur') + ' · ' + ctx.alls + ' blaðsíður' + (haveUpph ? ' · samtals ' + kr(samtals) + ' m/vsk' : ''), M, H - 100, { stærd: 10, litur: grar });
  sida.drawLine({ start: { x: M, y: H - 112 }, end: { x: W - M, y: H - 112 }, thickness: 1, color: lina });

  // Dálkar: nr, kúnni/verk, klst, upphæð, blaðsíður, samþykkt
  const X = { nr: M, nafn: M + 22, klst: 318, upph: 392, bls: 458, sam: W - M - 14 };
  const yH = H - 130;
  t('#', X.nr, yH, { feitt: true, stærd: 8.5, litur: grar }); t('Krafa', X.nafn, yH, { feitt: true, stærd: 8.5, litur: grar });
  t('Klst.', X.klst, yH, { feitt: true, stærd: 8.5, litur: grar }); t('Upphæð m/vsk', X.upph, yH, { feitt: true, stærd: 8.5, litur: grar });
  t('Bls.', X.bls, yH, { feitt: true, stærd: 8.5, litur: grar }); t('Samþykkt', X.sam - 34, yH, { feitt: true, stærd: 8.5, litur: grar });
  const radH = Math.min(46, Math.floor(504 / Math.max(1, linur.length)));
  let y = yH - 14;
  linur.forEach((l, i) => {
    sida.drawLine({ start: { x: M, y: y + 10 }, end: { x: W - M, y: y + 10 }, thickness: 0.5, color: lina });
    t(String(i + 1), X.nr, y - 4, { stærd: 10, litur: grar });
    t(styttaTil(fb, l.kunni || l.ws || l.nr, 10.5, X.klst - X.nafn - 8), X.nafn, y - 4, { feitt: true, stærd: 10.5 });
    t(styttaTil(f, undirtexti(l), 9, X.klst - X.nafn - 8), X.nafn, y - 16, { stærd: 9, litur: grar });
    const fylgir = [l.efnislisti ? 'Efnislisti' : null, l.timaskyrsla ? 'Tímaskýrsla' : null, l.timaIEfn ? 'Tímaskýrsla (í sama skjali)' : null].filter(Boolean).join(' + ');
    t(styttaTil(f, l.vantar.length ? 'VANTAR: ' + l.vantar.join('; ') : 'Fylgir: ' + fylgir, 8, X.klst - X.nafn - 8), X.nafn, y - 27, { stærd: 8, litur: l.vantar.length ? rgb(0.72, 0.16, 0.12) : grar, feitt: !!l.vantar.length });
    if (l.klst != null) t(klstTxt(l.klst), X.klst, y - 4, { stærd: 10 });
    if (l.upphaed != null) t(kr(l.upphaed), X.upph, y - 4, { stærd: 10 });
    t(l.bls_fra ? (l.bls_fra === l.bls_til ? String(l.bls_fra) : l.bls_fra + '–' + l.bls_til) : '—', X.bls, y - 4, { stærd: 10 });
    sida.drawRectangle({ x: X.sam, y: y - 7, width: 13, height: 13, borderWidth: 1, borderColor: blek });
    y -= radH;
  });
  sida.drawLine({ start: { x: M, y: y + 10 }, end: { x: W - M, y: y + 10 }, thickness: 0.5, color: lina });

  // Staðfesting yfirmanns
  const yS = Math.min(y - 30, 190);
  t('Staðfesting yfirmanns', M, yS, { feitt: true, stærd: 12 });
  t('Yfirfarið og samþykkt það sem merkt er hér að ofan.', M, yS - 15, { stærd: 9, litur: grar });
  sida.drawLine({ start: { x: M, y: yS - 52 }, end: { x: M + 230, y: yS - 52 }, thickness: 0.8, color: blek }); t('Nafn og undirskrift', M, yS - 63, { stærd: 8, litur: grar });
  sida.drawLine({ start: { x: M + 262, y: yS - 52 }, end: { x: W - M, y: yS - 52 }, thickness: 0.8, color: blek }); t('Dagsetning', M + 262, yS - 63, { stærd: 8, litur: grar });
  t('Athugasemdir:', M, yS - 88, { stærd: 9, litur: grar });
  sida.drawLine({ start: { x: M + 62, y: yS - 90 }, end: { x: W - M, y: yS - 90 }, thickness: 0.5, color: lina });
  sida.drawLine({ start: { x: M, y: yS - 112 }, end: { x: W - M, y: yS - 112 }, thickness: 0.5, color: lina });
}

// ── samsetningin: forsíðan fremst, svo skjöl hverrar kröfu í röð ─────────────────────────────────────────────────────────────
// deps = { lesaSkjol(ws, wm), saekjaBaeti(doc) } — sprautað inn svo prófið noti engin net.
async function byggjaPakka(krofur, deps, nu) {
  const out = await PDFDocument.create();
  const linur = [];
  // Allt sótt samhliða; samsetningin sjálf í röð.
  const sott = await Promise.all(krofur.map(async (k) => {
    // Engin skjalaleit án verkstaðar OG mánaðar (Efnislisti og Tímaskýrsla eru geymd undir þeim).
    if (!k.ws || !k.wm) {
      return { k, v: { efn: null, tima: null, timaIEfn: false, vantar: [k.ws ? 'Enginn vinnumánuður tengdur við kröfuna — Efnislisti og Tímaskýrsla finnast ekki' : 'Krafan er ekki tengd verkstað og mánuði — Efnislisti og Tímaskýrsla finnast ekki'] } };
    }
    try {
      const docs = await deps.lesaSkjol(k.ws, k.wm);
      const v = veljaSkjol(docs);
      const [efnB, timaB] = await Promise.all([
        v.efn ? deps.saekjaBaeti(v.efn).catch((e) => ({ villa: String((e && e.message) || e) })) : null,
        v.tima ? deps.saekjaBaeti(v.tima).catch((e) => ({ villa: String((e && e.message) || e) })) : null,
      ]);
      return { k, v, efnB, timaB };
    } catch (e) { return { k, v: { efn: null, tima: null, timaIEfn: false, vantar: [] }, villa: String((e && e.message) || e) }; }
  }));

  let bls = 2;                                          // blaðsíða 1 er forsíðan
  for (const s of sott) {
    const lina = { ws: s.k.ws, wm: s.k.wm, kunni: s.k.kunni, nr: s.k.nr || '', upphaed: s.k.upphaed, klst: s.k.klst, vantar: [].concat(s.v.vantar), efnislisti: null, timaskyrsla: null, timaIEfn: false, bls_fra: 0, bls_til: 0 };
    if (s.villa) lina.vantar.push('Gat ekki lesið skjöl: ' + s.villa.slice(0, 80));
    const baeta = async (bytes, nafn, lykill) => {
      if (!bytes) return;
      if (bytes.villa) { lina.vantar.push(nafn + ' náðist ekki (' + bytes.villa.slice(0, 60) + ')'); return; }
      try {
        const d = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const sidur = await out.copyPages(d, d.getPageIndices());
        if (!sidur.length) { lina.vantar.push(nafn + ' er tómt'); return; }
        sidur.forEach((p) => out.addPage(p));
        if (!lina.bls_fra) lina.bls_fra = bls;
        bls += sidur.length; lina.bls_til = bls - 1;
        lina[lykill] = true;
      } catch (e) { lina.vantar.push(nafn + ' er ekki lesanleg PDF'); }
    };
    await baeta(s.efnB, 'Efnislisti', 'efnislisti');
    await baeta(s.timaB, 'Tímaskýrsla', 'timaskyrsla');
    lina.timaIEfn = !!(s.v.timaIEfn && lina.efnislisti);
    // „Vantar“ sem varð til áður en skjalið reyndist ólesanlegt stendur áfram; Tímaskýrsla í sama skjali er ekki „vantar“.
    linur.push(lina);
  }
  const efniSidur = bls - 2;                              // blaðsíður skjalanna sjálfra, án forsíðu
  if (efniSidur < 1) return { tomt: true, linur };
  await teiknaForsidu(out, linur, { nu: nu || new Date(), alls: efniSidur + 1 });
  // insertPage(0) ýtti öllu um eina blaðsíðu — forsíðan er blaðsíða 1 og bls_fra/bls_til töldu frá 2, svo þau standast.
  const bytes = Buffer.from(await out.save());
  return { bytes, pageCount: out.getPageCount(), linur };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return svar(405, { error: 'Aðeins POST' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return svar(500, { error: 'Supabase env vantar' });
  const hv = await V.hver(event);
  if (!hv || hv.villa) return svar(hv && (hv.villa === 502 || hv.villa === 503) ? hv.villa : 401, { error: 'Innskráning' });

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (_) { return svar(400, { error: 'Ógilt JSON' }); }
  const h = hreinsaKrofur(body.krofur);
  if (h.villa) return svar(400, { error: h.villa });

  try {
    const nu = new Date();
    const r = await byggjaPakka(h.krofur, { lesaSkjol, saekjaBaeti }, nu);
    const yfirlit = (r.linur || []).map((l) => ({ ws: l.ws, wm: l.wm, nr: l.nr || '', kunni: l.kunni || '', bls_fra: l.bls_fra, bls_til: l.bls_til, efnislisti: l.efnislisti, timaskyrsla: l.timaskyrsla || l.timaIEfn, vantar: l.vantar }));
    if (r.tomt) return svar(422, { ok: false, error: 'Ekkert skjal fannst á völdum kröfum (Efnislisti eða Tímaskýrsla sem PDF).', krofur: yfirlit });
    if (r.bytes.length > MEST_PAKKI) return svar(413, { ok: false, error: 'Pakkinn er ' + (Math.round(r.bytes.length / 1048576 * 10) / 10) + ' MB — of stór til að sækja í einu. Veldu færri kröfur.', krofur: yfirlit });
    return svar(200, {
      ok: true, base64: r.bytes.toString('base64'), bytes: r.bytes.length, pageCount: r.pageCount,
      filename: 'Kroufur-til-yfirferdar-' + nu.toISOString().slice(0, 10) + '.pdf', krofur: yfirlit,
    });
  } catch (e) {
    return svar(502, { error: String((e && e.message) || e).slice(0, 200) });
  }
};

exports._ = { hreinsaKrofur, veljaSkjol, byggjaPakka, manudurTxt, undirtexti, kr, MEST_KROFUR };
