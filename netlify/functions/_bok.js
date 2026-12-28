// _bok.js — deilt fyrir bókhaldsföllin (bok-*.js): Supabase-köll, stjórnandahlið og hrein lyklaföll.
//
// HLIÐIÐ: _vord.vafinn er SLÖKKT (SLOKKT = true síðan 17.11.2026) og hleypir öllu í gegn. Bókhaldsgögn
// (lyklar, birgjar, bankafærslur) mega ekki standa opin á netinu, svo bok-föllin staðfesta SJÁLF undirrituðu
// hub_user-kökuna með _vord.hver() og krefjast stjórnanda. Sama aðferð og daily-health.js / timavera-pull.js.
'use strict';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const json = (code, body) => ({ statusCode: code, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, body: JSON.stringify(body) });
const sbH = (extra) => Object.assign({ apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }, extra || {});
async function sb(path, opt) {
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, Object.assign({}, opt, { headers: sbH(Object.assign({ 'content-type': 'application/json' }, (opt && opt.headers) || {})) }));
  if (!r.ok) throw new Error('Supabase ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/* Skilar { nafn } fyrir innskráðan stjórnanda, annars { svar } (401/403/502) sem fallið skilar óbreyttu. */
async function krefjastStjornanda(event) {
  const h = await require('./_vord').hver(event);
  if (h.villa) return { svar: json(h.villa === 502 || h.villa === 503 ? h.villa : 401, { error: 'Innskráning vantar' }) };
  if (!h.stjornandi) return { svar: json(403, { error: 'Aðeins stjórnandi' }) };
  return { nafn: h.nafn };
}

// ── Lyklar ───────────────────────────────────────────────────────────────────────────────────────────
// Flokkarnir raða lyklum í rekstrarreikning og efnahag. Röðin hér er röðin á skjánum.
const FLOKKAR = [
  { id: 'tekjur', heiti: 'Rekstrartekjur', hluti: 'rekstur' },
  { id: 'vorunotkun', heiti: 'Vörunotkun og aðkeypt efni', hluti: 'rekstur' },
  { id: 'laun', heiti: 'Laun og launatengd gjöld', hluti: 'rekstur' },
  { id: 'annar_rekstrarkostnadur', heiti: 'Annar rekstrarkostnaður', hluti: 'rekstur' },
  { id: 'afskriftir', heiti: 'Afskriftir', hluti: 'rekstur' },
  { id: 'fjarmagnslidir', heiti: 'Fjármunatekjur og fjármagnsgjöld', hluti: 'rekstur' },
  { id: 'skattar', heiti: 'Skattar', hluti: 'rekstur' },
  { id: 'fastafjarmunir', heiti: 'Fastafjármunir', hluti: 'efnahagur' },
  { id: 'veltufjarmunir', heiti: 'Veltufjármunir', hluti: 'efnahagur' },
  { id: 'eigid_fe', heiti: 'Eigið fé', hluti: 'efnahagur' },
  { id: 'langtimaskuldir', heiti: 'Langtímaskuldir', hluti: 'efnahagur' },
  { id: 'skammtimaskuldir', heiti: 'Skammtímaskuldir', hluti: 'efnahagur' },
  { id: 'vsk', heiti: 'Virðisaukaskattur (uppgjörslyklar)', hluti: 'efnahagur' },
];
const FLOKKA_ID = new Set(FLOKKAR.map((f) => f.id));
const VSK_THREP = [24, 11, 0];

/* Yfirfer einn lykil. Skilar { lykill } hreinsaðan eða { villa }. framtal = Set af gildum framtalslyklum
 * (null = ekki athugað). Númerið er ALDREI búið til hér — það kemur úr DK-lista bókara eða frá notanda. */
function yfirfaraLykil(inn, framtal) {
  const l = inn || {};
  const numer = String(l.numer == null ? '' : l.numer).trim();
  if (!/^\d{3,6}$/.test(numer)) return { villa: 'Lykilnúmer á að vera 3–6 tölustafir (fékk „' + numer.slice(0, 20) + '“)' };
  const heiti = String(l.heiti == null ? '' : l.heiti).replace(/\s+/g, ' ').trim();
  if (!heiti) return { villa: 'Heiti vantar á lykil ' + numer };
  if (heiti.length > 120) return { villa: 'Heiti lykils ' + numer + ' er lengra en 120 stafir' };
  const flokkur = l.flokkur == null || l.flokkur === '' ? null : String(l.flokkur);
  if (flokkur && !FLOKKA_ID.has(flokkur)) return { villa: 'Óþekktur flokkur „' + flokkur + '“ á lykli ' + numer };
  let vsk = null;
  if (!(l.vsk_threp == null || l.vsk_threp === '')) {
    vsk = +String(l.vsk_threp).replace(',', '.').replace('%', '');
    if (!VSK_THREP.includes(vsk)) return { villa: 'VSK-þrep lykils ' + numer + ' á að vera 24, 11, 0 eða autt' };
  }
  const fl = l.framtalslykill == null || String(l.framtalslykill).trim() === '' ? null : String(l.framtalslykill).trim();
  if (fl && framtal && !framtal.has(fl)) return { villa: 'Framtalslykill „' + fl + '“ er ekki í skránni (lykill ' + numer + ')' };
  // VSK-kóði að hætti bókhaldskerfa (U = útskattur, I = innskattur + tala, t.d. U2 = sala í efra þrepi).
  const kodi = l.vsk_kodi == null || String(l.vsk_kodi).trim() === '' ? null : String(l.vsk_kodi).trim().toUpperCase();
  if (kodi && !/^[UI]\d$/.test(kodi)) return { villa: 'VSK-kóði lykils ' + numer + ' á að vera U eða I og ein tala (t.d. U2, I1)' };
  return { lykill: {
    numer, heiti, flokkur, vsk_threp: vsk, vsk_kodi: kodi, framtalslykill: fl,
    virkur: l.virkur == null ? true : !!l.virkur,
    rod: l.rod == null || l.rod === '' || isNaN(+l.rod) ? null : Math.round(+l.rod),
    nota: l.nota ? String(l.nota).slice(0, 400) : null,
  } };
}

/* Límdur lyklalisti (úr DK-útflutningi eða Excel): ein lína per lykil, „númer<skil>heiti[<skil>flokkur]“ þar
 * sem skil eru tab, semíkomma eða 2+ bil. Fleiri dálkar (VSK-kóði, %, skattlykill) mega fylgja með tab eða
 * semíkommu. Hauslínur, yfirlyklar án heitis og tómar línur detta út. Skilar { lyklar, hafnad }. */
function thattaLista(texti) {
  const lyklar = [], hafnad = [], sed = new Set();
  String(texti || '').split(/\r?\n/).forEach((lina, i) => {
    const hrein = lina.replace(/^﻿/, '').trim();
    if (!hrein) return;
    const m = hrein.match(/^"?(\d{3,6})"?\s*(?:\t|;|,|\s{2,}|\s[-–]\s|\s)\s*(.+)$/);
    if (!m) { if (/\d/.test(hrein)) hafnad.push({ lina: i + 1, texti: hrein.slice(0, 80), astaeda: 'ekki „númer heiti“' }); return; }
    const hlutar = m[2].split(/\t|;/).map((x) => x.replace(/^"|"$/g, '').trim());
    const heiti = hlutar[0];
    if (!heiti) { hafnad.push({ lina: i + 1, texti: hrein.slice(0, 80), astaeda: 'heiti vantar' }); return; }
    if (sed.has(m[1])) { hafnad.push({ lina: i + 1, texti: hrein.slice(0, 80), astaeda: 'númer tvítekið í listanum' }); return; }
    sed.add(m[1]);
    // Aukadálkar (tab/semíkomma) þekkjast á sniði, óháð röð: flokkur, VSK-kóði (U2/I1), VSK-% (24/11/0) og
    // skattlykill = framtalslykill (fjögurra stafa reitur á RSK 1.04), eins og í lyklalista Reglu og DK.
    const l = { numer: m[1], heiti, flokkur: null };
    hlutar.slice(1).forEach((h) => {
      if (!h) return;
      if (FLOKKA_ID.has(h)) l.flokkur = h;
      else if (/^[UIui]\d$/.test(h)) l.vsk_kodi = h.toUpperCase();
      else if (/^(24|11|0)([.,]0+)?\s*%?$/.test(h)) l.vsk_threp = parseInt(h, 10);
      else if (/^\d{4}$/.test(h)) l.framtalslykill = h;
    });
    lyklar.push(l);
  });
  return { lyklar, hafnad };
}

// ── Færslur (fylgiskjöl) ─────────────────────────────────────────────────────────────────────────────
const KOSTN_FLOKKAR = ['verkstaedi', 'verk', 'lager', 'efni', 'rekstur', 'bill', 'hugbunadur', 'annad', 'ekki_kostnadur'];
const KOSTN_STODUR = ['nytt', 'yfirfarid', 'hunsad'];
/* Úrskurður á einu fylgiskjali. Aðeins flokkun og merkingar — ALDREI það sem stendur á skjalinu sjálfu
 * (seljandi, númer, dagsetning, upphæðir): því er ekki breytt hér. Skilar { breyting } með þeim reitum sem
 * komu inn, eða { villa }. lyklar = Set af gildum lykilnúmerum (null = ekki athugað). */
function yfirfaraBreytingu(b, lyklar, undirflokkar) {
  const inn = b || {}, ut = {};
  const id = parseInt(inn.id, 10);
  if (!Number.isInteger(id) || id < 1) return { villa: 'id vantar' };
  const a = (k) => Object.prototype.hasOwnProperty.call(inn, k);
  if (a('felag')) {
    if (!(inn.felag == null || inn.felag === '' || inn.felag === 'brunaholf' || inn.felag === 'slokkvitaeki')) return { villa: 'Félag á að vera brunaholf, slokkvitaeki eða autt' };
    ut.felag = inn.felag || null;
  }
  if (a('stada')) { if (!KOSTN_STODUR.includes(inn.stada)) return { villa: 'Staða á að vera nytt, yfirfarid eða hunsad' }; ut.stada = inn.stada; }
  if (a('flokkur')) { if (!KOSTN_FLOKKAR.includes(inn.flokkur)) return { villa: 'Óþekktur flokkur' }; ut.flokkur = inn.flokkur; }
  if (a('undirflokkur')) {
    const u = inn.undirflokkur == null || inn.undirflokkur === '' ? null : String(inn.undirflokkur);
    if (u && !/^[a-z0-9_]{2,40}$/.test(u)) return { villa: 'Ógildur undirflokkur' };
    if (u && undirflokkar && !undirflokkar.has(u)) return { villa: 'Undirflokkur „' + u + '“ er ekki til' };
    ut.undirflokkur = u;
  }
  if (a('lykill')) {
    const l = inn.lykill == null || inn.lykill === '' ? null : String(inn.lykill).trim();
    if (l && !/^\d{3,6}$/.test(l)) return { villa: 'Lykilnúmer á að vera 3–6 tölustafir' };
    if (l && lyklar && !lyklar.has(l)) return { villa: 'Lykill ' + l + ' er ekki í lyklaskránni' };
    ut.lykill = l;
  }
  if (a('innskattur_fradrattarbaer')) {
    const v = inn.innskattur_fradrattarbaer;
    if (!(v === true || v === false || v == null || v === '')) return { villa: 'Innskattur frádráttarbær á að vera já, nei eða óákveðið' };
    ut.innskattur_fradrattarbaer = v === true ? true : v === false ? false : null;
  }
  if (a('nota')) ut.nota = inn.nota ? String(inn.nota).slice(0, 600) : null;
  // Verk eða staður sem kaupin eru vegna. Tómt = lesið úr tilvisun, sem er af skjalinu og breytist aldrei.
  if (a('vegna')) ut.vegna = String(inn.vegna == null ? '' : inn.vegna).replace(/\s+/g, ' ').trim().slice(0, 160) || null;
  if (!Object.keys(ut).length) return { villa: 'Engin breyting' };
  return { id, breyting: ut };
}

/* Innlestrarregla: seljandi (kennitala) og/eða texti sem á að finnast í vörulínum eða samantekt → undirflokkur.
 * Sértækasta reglan vinnur: seljandi + texti (rod 20) > texti hjá öllum seljendum (30) > seljandi einn (40) > upphafsreglur (50).
 * Skilar { regla } eða { villa }. */
function yfirfaraReglu(b, undirflokkar) {
  const inn = b || {};
  const kt = String(inn.seljandi_kt == null ? '' : inn.seljandi_kt).replace(/\D/g, '');
  if (kt && kt.length !== 10) return { villa: 'Kennitala seljanda á að vera 10 tölustafir' };
  const texti = String(inn.texti == null ? '' : inn.texti).replace(/[%_\\]/g, ' ').replace(/\s+/g, ' ').trim();
  if (texti && texti.length < 2) return { villa: 'Vörutexti þarf að vera minnst 2 stafir' };
  if (texti.length > 80) return { villa: 'Vörutexti má mest vera 80 stafir' };
  if (!kt && !texti) return { villa: 'Regla þarf seljanda, vörutexta eða hvort tveggja' };
  const uf = String(inn.undirflokkur || '');
  if (!/^[a-z0-9_]{2,40}$/.test(uf) || (undirflokkar && !undirflokkar.has(uf))) return { villa: 'Veldu undirflokk sem reglan setur á skjölin' };
  const nafn = String(inn.seljandi || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const heiti = String(inn.heiti || '').trim().slice(0, 100) || [nafn || (kt ? 'kt. ' + kt : 'Allir seljendur'), texti ? '„' + texti + '“' : ''].filter(Boolean).join(' · ');
  return { regla: { heiti, seljandi_kt: kt || null, texti: texti || null, undirflokkur: uf, rod: kt && texti ? 20 : texti ? 30 : 40, virk: true } };
}

module.exports = { json, sb, sbH, krefjastStjornanda, FLOKKAR, FLOKKA_ID, VSK_THREP, yfirfaraLykil, thattaLista, KOSTN_FLOKKAR, KOSTN_STODUR, yfirfaraBreytingu, yfirfaraReglu };
