'use strict';
/* Sameiginleg hjálp fyrir prófin á nýja skjalaútlitinu (test/skjalasnid-*.test.js). Ekki próf sjálft (nafnið endar ekki á .test.js).
   - samhengi(): föll hubbsins hlaðin í vm úr hubTexti(), með uppgerðar-jsPDF sem SKRÁIR hvað gamli teiknarinn skrifar og uppgerðar-fetch
     sem grípur kallið á /api/pdf-store. Þannig er nýja skjalið borið saman við það gamla á sömu gögnum.
   - HTML-hjálp: texti skjals, töfluraðir, og raðirnar eins og lesarinn (_efnislisti-lestur.js) fær þær úr textalagi PDF-skjalsins.
   Öll gögn í prófunum eru tilbúin (Dæmi ehf., kt 000000-0000). */
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { hubTexti } = require('../tools/kljufa-hub.cjs');

const src = hubTexti();
const SNID = fs.readFileSync(path.join(__dirname, '..', 'hub', 'skjalasnid.js'), 'utf8');

// Fall úr hubbnum: frá „function nafn(“ að fyrstu línu sem er aðeins „}“.
const fall = (n) => {
  const m0 = new RegExp('^(?:async )?function ' + n.replace(/\$/g, '\\$') + '\\(', 'm').exec(src);
  assert.ok(m0, n + ' fannst ekki í hubbnum');
  const m = /\r?\n\}/.exec(src.slice(m0.index));
  return src.slice(m0.index, m0.index + m.index + m[0].length);
};
// Fasti úr kjarnanum (ein lína): „const _pkr = …;“
const fasti = (n) => { const m = new RegExp('^const ' + n.replace(/\$/g, '\\$') + ' = .*$', 'm').exec(src); assert.ok(m, 'fastinn ' + n + ' fannst ekki'); return m[0]; };

// Uppgerðar-jsPDF: skráir hvern texta og hverja töflu sem gamli teiknarinn býr til.
function gerviJsPdf(skra) {
  return function GerviDoc(o) {
    const d = { opts: o, textar: [], toflur: [], bls: 1, lastAutoTable: { finalY: 300 } };
    const ls = o && o.orientation === 'landscape';
    d.internal = { pageSize: { getWidth: () => (ls ? 841.89 : 595.28), getHeight: () => (ls ? 595.28 : 841.89) } };
    d.text = (t, x, y) => { (Array.isArray(t) ? t : [t]).forEach((s) => d.textar.push({ t: String(s), x, y, bls: d.bls })); };
    const reitur = (c) => (c && typeof c === 'object' ? String(c.content == null ? '' : c.content) : String(c == null ? '' : c));
    d.autoTable = (t) => { const fylki = (f) => Array.from(f || [], (r) => Array.from(r, reitur));   // Array.from: fylki úr vm-samhenginu bera aðra frumgerð og falla á deepStrictEqual
      d.toflur.push({ bls: d.bls, head: fylki(t.head), body: fylki(t.body), foot: fylki(t.foot) }); };
    d.addPage = () => { d.bls++; };
    d.getTextWidth = (t) => String(t).length * 5;
    d.splitTextToSize = (t) => [String(t)];
    d.output = () => 'data:application/pdf;base64,R0FNQUxU';   // „GAMALT“
    for (const n of ['setDrawColor', 'setLineWidth', 'line', 'rect', 'setFont', 'setFontSize', 'setTextColor', 'setFillColor', 'addImage', 'addFileToVFS', 'addFont', 'setProperties']) d[n] = () => {};
    if (skra) skra.push(d);
    return d;
  };
}

/* Samhengi með föllum hubbsins.
   o.foll        nöfn falla sem prófið þarf (auk þeirra sem alltaf eru hlaðin)
   o.snid        false → hub/skjalasnid.js er EKKI hlaðin (sniðið vantar)
   o.gamalt      true → neyðarrofinn er á (vidmotLesa('skjalasnid_gamalt') === true)
   o.pdf         fall sem kemur í stað S.pdf (t.d. skilar base64 eða kastar)
   o.svar        svarið frá /api/pdf-store (sjálfgefið { ok, public_url })                                                         */
function samhengi(o) {
  o = o || {};
  const skjol = [], kall = [], villur = [], teljari = { loadJsPdf: 0, pdf: 0 };
  const window = { Villuvakt: { skra: (s, e) => villur.push([s, e && e.message]) } };
  const c = {
    window, document: {}, console: { log() {}, warn() {}, error() {} }, setTimeout, Promise, JSON, Math, Date, Object, Array, String, Number, Set, Map,
    state: { ui: {} },
    vidmotLesa: (l, d) => (l === 'skjalasnid_gamalt' && o.gamalt ? true : d),
    loadJsPdf: async () => { teljari.loadJsPdf++; return { jsPDF: gerviJsPdf(skjol) }; },
    bhLogoDataUrl: async () => 'data:image/png;base64,AAAA',
    bhPdfPlayfair: async () => false,
    fetch: async (slod, k) => { kall.push({ slod, k, body: JSON.parse(k.body) }); const s = o.svar || { ok: true, id: 7, public_url: 'https://daemi.test/skjal.pdf' }; return { ok: s.ok !== false, status: s.status || 200, json: async () => s }; },
  };
  vm.createContext(c);
  const nofn = ['bhLogoFmt', 'bhPdfHaus', 'bhPdfMerki', 'bhPdfTitill', 'bhSavePdfToSupabase', 'bhPdfName', 'monthLabelFull', 'monthLabelStatic', 'tbkYfSplit', 'tbkRowSplit', 'tbkThrTxt'].concat(o.foll || []);
  const kodi = ['_pkr', '_phr', 'BH_PDF_L', 'BH_PDF_HEAD', 'BH_PDF_BODY'].map(fasti).join('\n') + '\n' + [...new Set(nofn)].map(fall).join('\n');
  vm.runInContext(kodi, c);
  // const-fastar lifa ekki á samhenginu sjálfu: sækja þá sem prófin nota
  c._pkr = vm.runInContext('_pkr', c); c._phr = vm.runInContext('_phr', c);
  if (o.snid !== false) {
    vm.runInContext(SNID, c);
    const S = c.skjalasnid();
    S.pdf = async (html, opts) => { teljari.pdf++; c.sidastaHtml = html; c.sidustuOpts = opts; if (o.pdf) return o.pdf(html, opts); return 'TllUVA=='; };   // „NYTT“
  }
  return { c, skjol, kall, villur, teljari };
}

// ───────────── HTML-hjálp ─────────────
const afkoda = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
// Meginmál skjals án stíla og skrifta
const bolur = (html) => String(html).replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<head[\s\S]*?<\/head>/i, '');
// Sýnilegur texti, bil þjöppuð
const an = (html) => afkoda(bolur(html).replace(/<br\s*\/?>/gi, ' ').replace(/<\/(td|th|div|h1|h2|b|span|small|li|p|tr)>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const reitatexti = (h) => afkoda(h.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
// Töfluraðir: [{ kl, reitir: [texti, …] }] í skjalaröð (thead, tbody og tfoot)
function trRadir(html) {
  const ut = [];
  for (const m of bolur(html).matchAll(/<tr([^>]*)>([\s\S]*?)<\/tr>/g)) {
    const kl = (/class="([^"]*)"/.exec(m[1]) || [])[1] || '';
    ut.push({ kl, reitir: [...m[2].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((x) => reitatexti(x[1])) });
  }
  return ut;
}
// Töflur skjalsins hver fyrir sig: [{ kl, haus: [texti, …], bolur: [{ kl, reitir }] }]
function toflur(html) {
  return [...bolur(html).matchAll(/<table class="([^"]*)">([\s\S]*?)<\/table>/g)].map((m) => {
    const haus = (/<thead>([\s\S]*?)<\/thead>/.exec(m[2]) || ['', ''])[1], bol = (/<tbody>([\s\S]*?)<\/tbody>/.exec(m[2]) || ['', ''])[1];
    return { kl: m[1], haus: trRadir('<body>' + haus).flatMap((r) => r.reitir), bolur: trRadir('<body>' + bol) };
  });
}
// Samtölulínur: [[heiti, gildi], …]
const saRadir = (html) => [...bolur(html).matchAll(/<div class="r(?: alls)?"><span>([\s\S]*?)<\/span><b>([\s\S]*?)<\/b><\/div>/g)].map((m) => [reitatexti(m[1]), reitatexti(m[2])]);
/* Raðirnar eins og lesarinn fær þær úr textalaginu: [síða, [reitir]]. Hver töflulína og samtölulína er ein röð (bútar hennar fá sama y í
   textalaginu) og tómir reitir hverfa, eins og í PDF. Haus, titill og aðilakort koma á undan, hvert á sinni línu. */
function lesaraRadir(html) {
  const R = [];
  bolur(html).split('<div class="sida').slice(1).forEach((s, nr) => {
    for (const m of s.matchAll(/<div class="(?:pi|eb)"[^>]*>([\s\S]*?)<\/div>|<h1>([\s\S]*?)<\/h1>|<h2>([\s\S]*?)<\/h2>/g)) { const t = reitatexti(m[1] || m[2] || m[3] || ''); if (t) R.push([nr, [t]]); }
    for (const m of s.matchAll(/<div class="ad">([\s\S]*?)<\/div><div class="kort/g)) for (const b of m[1].matchAll(/<b>([\s\S]*?)<\/b><span>([\s\S]*?)<\/span>/g)) { R.push([nr, [reitatexti(b[1])].filter(Boolean)]); b[2].split(/<br>/).forEach((l) => R.push([nr, [reitatexti(l)].filter(Boolean)])); }
    for (const r of trRadir('<body>' + s)) R.push([nr, r.reitir.filter(Boolean)]);
    for (const r of saRadir('<body>' + s)) R.push([nr, r]);
  });
  return R.filter(([, c]) => c.length);
}
// Raðir gamla skjalsins eins og lesarinn fær þær: töflulínur + textar sem deila y
function gamlarLesaraRadir(doc) {
  const R = [];
  const eftirY = new Map();
  for (const t of doc.textar) { const k = t.bls + '|' + Math.round(t.y * 10); if (!eftirY.has(k)) eftirY.set(k, []); eftirY.get(k).push(t); }
  for (const l of eftirY.values()) R.push([l[0].bls - 1, l.sort((a, b) => a.x - b.x).map((t) => t.t.trim()).filter(Boolean)]);
  for (const t of doc.toflur) for (const r of [...t.head, ...t.body, ...t.foot]) R.push([t.bls - 1, r.map((x) => x.trim()).filter(Boolean)]);
  return R.filter(([, c]) => c.length);
}
// Hver texti sem gamla skjalið ber (textar + töflureitir), bil þjöppuð
const gamlirTextar = (doc) => [...doc.textar.map((t) => t.t), ...doc.toflur.flatMap((t) => [...t.head, ...t.body, ...t.foot].flat())].map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);

// ───────────── tilbúin gögn ─────────────
// Sama lögun og grPdfData() í hub/renderGerdReikninga.js skilar (c = útreikningur ritilsins). Tölurnar eru tilbúnar; prófin bera
// aðeins saman hvað skjölin SÝNA, þau reikna ekkert sjálf.
const RATE = { km: 190, ferd: 6500, vsk: 24, sma: 275, stadf: 25000 };
const reikna = (c) => {
  const x = Object.assign({ dvH: 0, dvR: 12900, evH: 0, evR: 18900, km: 0, fr: 0, gj: 0, stadf: 0, sma: 0, matLines: [], discPct: 0, fixed: 0 }, c);
  x.dvAmt = Math.round(x.dvH * x.dvR); x.evAmt = Math.round(x.evH * x.evR); x.kmAmt = Math.round(x.km * 190); x.frAmt = Math.round(x.fr * 6500); x.gjAmt = x.gj;
  x.matSum = x.matLines.reduce((a, m) => a + m.total, 0);
  x.net0 = x.dvAmt + x.evAmt + x.kmAmt + x.frAmt + x.gjAmt + x.matSum + x.sma + x.stadf;
  x.disc = Math.round(x.net0 * x.discPct / 100); x.net = x.net0 - x.disc; x.vsk = Math.round(x.net * 0.24); x.total = x.net + x.vsk;
  x.displayTotal = x.fixed > 0 ? x.fixed : x.total;
  return x;
};
// Tímafærslur: nDagar dagar × nMenn starfsmenn; yfir = annar hver langur dagur (10,5 klst)
const NOFN = ['jón dæmason', 'anna prófsdóttir', 'łukasz przykładowy', 'karl-jóhann prófsson', 'þórdís dæmadóttir'];
const timar = (nDagar, nMenn, yfir) => { const r = []; for (let d = 0; d < nDagar; d++) for (let m = 0; m < nMenn; m++) { const h = yfir && (d + m) % 3 === 0 ? 10.5 : 8; r.push({ date: '2026-11-' + String(1 + (d % 30)).padStart(2, '0'), employee: NOFN[m % NOFN.length], time_in: '08:00', time_out: h > 8 ? '18:30' : '16:00', hours: h }); } return r; };

module.exports = { src, fall, fasti, samhengi, gerviJsPdf, an, trRadir, toflur, saRadir, lesaraRadir, gamlarLesaraRadir, gamlirTextar, afkoda, RATE, reikna, timar };
