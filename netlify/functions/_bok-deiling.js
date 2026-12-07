// _bok-deiling.js — hrein föll fyrir deilingartengla bókhaldsins (07.12.2026): tóki, yfirferð, gildi, skjalareitir, CSV.
// Tengill = eitt félag + eitt tímabil + gildistími. Hann gefur lesaðgang að fylgiskjölum þess félags og engu öðru.
'use strict';
const crypto = require('crypto');

const FELOG = { brunaholf: 'Brunahólf ehf.', slokkvitaeki: 'Brunahólf Slökkvitæki ehf.' };
const KT = { brunaholf: '520417-2300', slokkvitaeki: '600508-0400' };
// Sömu skjöl og „telst með“ í færslulistanum (bok-faerslur.js): gild tegund, ekki hunsað, ekki tvítak.
const GILD_TEGUND = ['reikningur', 'kreditreikningur', 'kvittun', 'tollskjal'];
const TEGUND_HEITI = { reikningur: 'Reikningur', kreditreikningur: 'Kreditreikningur', kvittun: 'Kvittun', tollskjal: 'Tollskjal' };
const TOKI_SNID = /^[A-Za-z0-9_-]{43}$/;
const DAGS = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAGAR_GILDI = 90;

const nyrToki = () => crypto.randomBytes(32).toString('base64url');   // 43 stafir
const erDagsetning = (s) => DAGS.test(String(s || '')) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const erToki = (t) => TOKI_SNID.test(String(t || ''));

/* Yfirferð á beiðni um nýjan tengil. Skilar { rad } til að setja í töfluna eða { villa }. */
function yfirfaraNyjan(b, nu) {
  const inn = b || {};
  if (!FELOG[inn.felag]) return { villa: 'Veldu félag: brunaholf eða slokkvitaeki' };
  if (!erDagsetning(inn.fra) || !erDagsetning(inn.til)) return { villa: 'Tímabilið vantar (frá og til, ÁÁÁÁ-MM-DD)' };
  if (inn.til < inn.fra) return { villa: '„til“ má ekki vera á undan „frá“' };
  if (inn.til > '2100-12-31' || inn.fra < '2015-01-01') return { villa: 'Tímabilið er utan marka' };
  if ((Date.parse(inn.til) - Date.parse(inn.fra)) / 864e5 > 800) return { villa: 'Tímabilið er lengra en tvö ár' };
  const dagar = inn.dagar == null || inn.dagar === '' ? 30 : parseInt(inn.dagar, 10);
  if (!Number.isInteger(dagar) || dagar < 1 || dagar > MAX_DAGAR_GILDI) return { villa: 'Gildistími á að vera 1–' + MAX_DAGAR_GILDI + ' dagar' };
  const heiti = String(inn.heiti == null ? '' : inn.heiti).replace(/\s+/g, ' ').trim().slice(0, 80) || null;
  return { rad: { token: nyrToki(), felag: inn.felag, fra: inn.fra, til: inn.til, heiti, rennur_ut: new Date(nu + dagar * 864e5).toISOString() } };
}

/* 'virkur' | 'runninn_ut' | 'afturkallad' */
function stada(r, nu) {
  if (r.afturkallad_at) return 'afturkallad';
  return Date.parse(r.rennur_ut) <= nu ? 'runninn_ut' : 'virkur';
}

/* PostgREST-sía sem velur skjölin sem tengillinn nær til. Skjal án dagsetningar fylgir móttökudegi (eins og færslulistinn). */
function sia(r) {
  const eftir = new Date(Date.parse(r.til + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
  return 'felag=eq.' + r.felag + '&tegund=in.(' + GILD_TEGUND.join(',') + ')&stada=neq.hunsad&tvitak_af=is.null'
    + '&or=(and(dags.gte.' + r.fra + ',dags.lte.' + r.til + '),and(dags.is.null,mottekid_at.gte.' + r.fra + ',mottekid_at.lt.' + eftir + '))';
}

const hreinnTexti = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const talaEda = (v) => (v == null || v === '' || isNaN(+v) ? null : +v);

/* Það sem bókari sér um eitt skjal — ekkert innra (pósthólf, athugasemdir, AI-reitir, geymslu-slóðir). */
function skjalReitur(f, hefurSkra) {
  return {
    id: f.id, dags: f.dags || null, seljandi: hreinnTexti(f.seljandi, 80), kt: hreinnTexti(f.seljandi_kt, 12), nr: hreinnTexti(f.reikningsnr, 40),
    // Upphæð án VSK vantar á sum skjöl: þá er hún reiknuð (með − VSK), sama regla og „Árið“ notar.
    tegund: TEGUND_HEITI[f.tegund] || hreinnTexti(f.tegund, 20), an_vsk: talaEda(f.upphaed_an_vsk) != null ? talaEda(f.upphaed_an_vsk) : (talaEda(f.upphaed) != null && talaEda(f.vsk) != null ? Math.round((+f.upphaed - +f.vsk) * 100) / 100 : null), vsk: talaEda(f.vsk), med_vsk: talaEda(f.upphaed),
    mynt: f.gjaldmidill || 'ISK', hvad: hreinnTexti(f.samantekt, 160), skra: !!hefurSkra,
  };
}

/* Skráarheiti við niðurhal: dagsetning_seljandi_númer.ending — bara ASCII og öruggir stafir. */
function skraarheiti(f, endir) {
  const asc = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ð/gi, 'd').replace(/þ/gi, 'th').replace(/æ/gi, 'ae').replace(/ö/gi, 'o')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
  const e = /^[a-z0-9]{2,5}$/i.test(endir || '') ? endir.toLowerCase() : 'pdf';
  return [f.dags || 'ondagsett', asc(f.seljandi), asc(f.reikningsnr), 'nr' + f.id].filter(Boolean).join('_') + '.' + e;
}

// Texti úr pósti má ekki verða Excel-formúla: reitur sem byrjar á = + - @ eða tab fær ' fyrir framan (nema hrein tala, t.d. -1234,5).
const csvReitur = (v) => {
  let s = v == null ? '' : String(v);
  if (/^[=+@\t\r-]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = "'" + s;
  return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const tala = (n) => (n == null ? '' : String(n).replace('.', ','));
function csv(skjol) {
  const haus = ['Nr.', 'Dags.', 'Seljandi', 'Kt. seljanda', 'Reikn.nr.', 'Tegund', 'Án VSK', 'VSK', 'Með VSK', 'Mynt', 'Hvað er þetta', 'Skjal í kerfinu'];
  const linur = skjol.map((s) => [s.id, s.dags || '', s.seljandi, s.kt, s.nr, s.tegund, tala(s.an_vsk), tala(s.vsk), tala(s.med_vsk), s.mynt, s.hvad, s.skra ? 'já' : 'nei']);
  return '﻿' + [haus].concat(linur).map((l) => l.map(csvReitur).join(';')).join('\r\n') + '\r\n';
}

module.exports = { FELOG, KT, GILD_TEGUND, TEGUND_HEITI, nyrToki, erToki, erDagsetning, yfirfaraNyjan, stada, sia, skjalReitur, skraarheiti, csv, MAX_DAGAR_GILDI };
