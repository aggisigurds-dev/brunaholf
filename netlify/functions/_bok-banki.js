// _bok-banki.js — hrein föll bankayfirlita bókhaldsins (03.12.2026, Agnar: „þegar ég set bankayfirlitið inn þá þyrfti
// að koma checkmerki við hverja tölu hvort það sé skjal tengt“). Þáttun á hreyfingayfirliti Landsbankans (xlsx),
// flokkun færslna (á hún yfirleitt að hafa fylgiskjal?) og pörun við fylgiskjöl. Engin net- eða grunnköll hér.
'use strict';

const EIGIN_KT = new Set(['5204172300', '6005080400']);
const KT_FELAGS = { brunaholf: '5204172300', slokkvitaeki: '6005080400' };
const hrein = (s) => (s == null ? null : String(s).replace(/\s+/g, ' ').trim() || null);

/* Dagsetning úr reit: ISO-strengur eða Excel-raðtala (útflutningurinn ber 23:59:52 daginn á undan → námundað). */
function dagur(v) {
  if (typeof v === 'number' && v > 20000) return new Date(Math.round(v - 25569) * 86400000).toISOString().slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  const i = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(v || '').trim());
  return i ? i[3] + '-' + i[2].padStart(2, '0') + '-' + i[1].padStart(2, '0') : null;
}

const HAUS = { 'bókunardagur': 'bokunardagur', 'vaxtadagur': 'vaxtadagur', 'mótaðili': 'motadili', 'kennitala mótaðila': 'motadili_kt', 'skýring': 'skyring',
  'skýring greiðslu': 'skyring_greidslu', 'tilvísun': 'tilvisun', 'tilvísunarnr.': 'tilvisunarnr', 'innlausnarbanki': 'innlausnarbanki', 'upphæð': 'upphaed', 'staða': 'stada' };

/* radir = blaðið sem fylki af fylkjum. Skilar { reikningur, faerslur (elsta fyrst), kedjubrot } eða { villa }.
 * Keðjuprófið: staða fyrri færslu + upphæð = staða þeirrar næstu. Brot þýðir að línur vantar í skrána. */
function lesaYfirlit(radir) {
  const r = radir || [];
  const rn = r.find((x) => x && String(x[0] || '').trim().toLowerCase() === 'reikningur');
  const reikningur = rn ? String(rn[1] || '').trim() : '';
  if (!/^\d{4}-\d{2}-\d{6}$/.test(reikningur)) return { villa: 'Fann ekki reikningsnúmer efst í skránni. Er þetta hreyfingayfirlit úr netbanka Landsbankans?' };
  const hi = r.findIndex((x) => x && String(x[0] || '').trim().toLowerCase() === 'bókunardagur');
  if (hi < 0) return { villa: 'Fann ekki hauslínuna „Bókunardagur“' };
  const dalkur = {}; r[hi].forEach((h, i) => { const k = HAUS[String(h || '').trim().toLowerCase()]; if (k) dalkur[k] = i; });
  for (const k of ['bokunardagur', 'upphaed', 'stada']) if (dalkur[k] == null) return { villa: 'Dálk vantar: ' + k };
  const faerslur = [];
  for (const x of r.slice(hi + 1)) {
    if (!x || x[dalkur.bokunardagur] == null || x[dalkur.bokunardagur] === '') continue;
    const g = (k) => (dalkur[k] == null ? null : x[dalkur[k]]);
    const d = dagur(g('bokunardagur')), u = Math.round(+g('upphaed')), s = Math.round(+g('stada'));
    if (!d || !Number.isFinite(u) || !Number.isFinite(s)) return { villa: 'Ólæsileg lína í yfirlitinu: ' + JSON.stringify(x).slice(0, 120) };
    const kt = String(g('motadili_kt') || '').replace(/\D/g, '');
    faerslur.push({ reikningur, bokunardagur: d, vaxtadagur: dagur(g('vaxtadagur')), motadili: hrein(g('motadili')), motadili_kt: kt.length === 10 ? kt : null,
      skyring: hrein(g('skyring')), skyring_greidslu: hrein(g('skyring_greidslu')), tilvisun: hrein(g('tilvisun')), tilvisunarnr: hrein(g('tilvisunarnr')),
      innlausnarbanki: hrein(g('innlausnarbanki')), upphaed: u, stada: s });
  }
  if (!faerslur.length) return { villa: 'Engar færslur í skránni' };
  // Netbankinn skilar nýjustu efst; snúið svo elsta sé fremst.
  if (faerslur[0].bokunardagur >= faerslur[faerslur.length - 1].bokunardagur) faerslur.reverse();
  let kedjubrot = 0;
  for (let i = 1; i < faerslur.length; i++) if (faerslur[i - 1].stada + faerslur[i].upphaed !== faerslur[i].stada) kedjubrot++;
  faerslur.forEach((f) => { f.lykill = [f.reikningur, f.bokunardagur, f.upphaed, f.stada, f.motadili_kt || '', f.tilvisun || '', f.tilvisunarnr || ''].join('|'); });
  return { reikningur, faerslur, kedjubrot };
}

/* Kortayfirlit Landsbankans (.xlsx). Hvert kort verður „reikningur“ með heitinu „Kort ··1234“; kennitala korthafa er ekki lesin.
 * Færsluauðkenni bankans er lykillinn, svo sama yfirlit má lesa inn aftur. */
const erKortayfirlit = (radir) => (radir || []).some((x) => x && x.includes('Færsluauðkenni') && x.includes('Kortanúmer'));
function kortDagur(v) {
  // Excel-raðtala með klukku: dagurinn er heiltöluhlutinn. Miðnætti kemur sem 23:59:52 daginn á undan.
  if (typeof v === 'number' && v > 20000) return new Date(Math.floor(v - 25569 + 0.00015) * 86400000).toISOString().slice(0, 10);
  return dagur(v);
}
function lesaKortayfirlit(radir) {
  const r = radir || [];
  const hi = r.findIndex((x) => x && x.includes('Færsluauðkenni') && x.includes('Kortanúmer'));
  if (hi < 0) return { villa: 'Fann ekki hauslínu kortayfirlitsins' };
  const d = {}; r[hi].forEach((h, i) => { d[String(h || '').trim()] = i; });
  for (const k of ['Dagsetning', 'Söluaðili eða skýring', 'Upphæð(ISK)', 'Kortanúmer', 'Færsluauðkenni']) if (d[k] == null) return { villa: 'Dálk vantar: ' + k };
  const faerslur = [], kort = new Map();
  for (const x of r.slice(hi + 1)) {
    if (!x || x[d.Dagsetning] == null || x[d.Dagsetning] === '') continue;
    const g = (k) => (d[k] == null ? null : x[d[k]]);
    const dags = kortDagur(g('Dagsetning')), u = Math.round(+g('Upphæð(ISK)')), nr = String(g('Kortanúmer') || '').replace(/\s/g, '').slice(-4), aud = String(g('Færsluauðkenni') || '').trim();
    if (!dags || !Number.isFinite(u) || !/^\d{4}$/.test(nr) || !aud) return { villa: 'Ólæsileg lína í kortayfirlitinu (dagsetning, upphæð, kortanúmer eða færsluauðkenni)' };
    const reikningur = 'Kort ··' + nr, nafn = String(g('Nafn Korthafa') || '').trim().split(/\s+/)[0];
    if (!kort.has(reikningur)) kort.set(reikningur, 'Kort ' + (nafn ? nafn + ' ' : '') + '··' + nr);
    const mynt = String(g('Gjaldmiðill') || 'ISK').trim().toUpperCase() || 'ISK';
    const erl = mynt !== 'ISK' && g('Erlend upphæð') != null && g('Erlend upphæð') !== '' ? Math.round(+g('Erlend upphæð') * 100) / 100 : null;
    const kt = String(g('Kennitala söluaðila') || '').replace(/\D/g, '');
    const soluadili = hrein(g('Söluaðili eða skýring'));
    const ath = hrein(g('Skýring')), erlTexti = erl == null ? null : String(Math.abs(erl)).replace('.', ',') + ' ' + mynt;
    faerslur.push({ reikningur, bokunardagur: dags, vaxtadagur: null, motadili: soluadili, motadili_kt: kt.length === 10 ? kt : null,
      skyring: hrein(g('Söluaðilaflokkun')) || 'Kreditkort', skyring_greidslu: [erlTexti, ath].filter(Boolean).join(' · ') || null, tilvisun: null, tilvisunarnr: aud,
      innlausnarbanki: null, upphaed: u, stada: null, erlend_upphaed: erl, mynt: erl == null ? null : mynt,
      kvittun_i_banka: /^já$/i.test(String(g('Inniheldur viðhengi') || '').trim()), lykill: 'kort|' + aud });
  }
  if (!faerslur.length) return { villa: 'Engar færslur í kortayfirlitinu' };
  faerslur.sort((a, b) => a.bokunardagur.localeCompare(b.bokunardagur));
  return { faerslur, kort: [...kort].map(([numer, heiti]) => {
    const f = faerslur.filter((x) => x.reikningur === numer);
    return { numer, heiti, fjoldi: f.length, fra: f[0].bokunardagur, til: f[f.length - 1].bokunardagur,
      kaup: f.filter((x) => x.upphaed < 0).reduce((s, x) => s + x.upphaed, 0), inn: f.filter((x) => x.upphaed > 0).reduce((s, x) => s + x.upphaed, 0) };
  }) };
}
/* ── Íslandsbanki (06.12.2026) ─────────────────────────────────────────────────────────────────────
 * Annað snið en Landsbankinn. Reikningsyfirlitið hefur ENGA stöðu per línu → staðan er endurreiknuð
 * afturábak frá lokastöðunni („Staða“ efst = staðan eftir nýjustu færslu). Kortayfirlitið hefur ekkert
 * færsluauðkenni → lykillinn er kort+dags+upphæð+mótaðili (+ röð innan samstæðra lína, svo tvær eins
 * færslur sama dag lifi báðar og endurútflutningur sama tímabils gefi sömu lykla; tvítekning ómöguleg). */
function toNum(v) {
  if (typeof v === 'number') return v;
  if (v == null) return NaN;
  let s = String(v).replace(/kr\.?/ig, '').replace(/\s/g, '');
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');       // íslenskt: þúsund '.', aukastafur ','
  else s = s.replace(/\.(?=\d{3}(\D|$))/g, '');                              // þúsundapunktur án aukastafa
  return parseFloat(s.replace(/[^0-9.\-]/g, ''));
}
function dagsTimi(v) {
  if (typeof v === 'number' && v > 20000) { const d = new Date(Math.round((v - 25569) * 86400000)), iso = d.toISOString(); return { dagur: iso.slice(0, 10), ts: iso.slice(0, 19).replace('T', ' ') }; }
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(String(v || '').trim());
  if (!m) return null;
  const dagur = m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  return { dagur, ts: dagur + ' ' + (m[4] ? m[4].padStart(2, '0') + ':' + m[5] + ':' + (m[6] || '00') : '00:00:00') };
}
const isbReitur = (radir, heiti) => { const r = (radir || []).find((x) => x && String(x[0] || '').trim().toLowerCase() === heiti.toLowerCase()); return r ? (r[1] == null ? '' : String(r[1]).trim()) : ''; };
const erIslandsbankiReikn = (radir) => /^reikningseigandi$/i.test(String(((radir || [])[0] || [])[0] || '').trim()) && (radir || []).some((x) => x && String(x[0] || '').trim().toLowerCase() === 'dagsetning og tími');
const erIslandsbankiKort = (radir) => /^eigandi korts$/i.test(String(((radir || [])[0] || [])[0] || '').trim());
function lyklaSetja(faerslur, grunnur) {
  const teljari = new Map();
  faerslur.forEach((f) => { const g = grunnur(f), n = teljari.get(g) || 0; teljari.set(g, n + 1); f.lykill = n ? g + '|' + n : g; });
}

// 25.12.2026: Íslandsbanki skilar tilvísun ýmist „276“ eða „0000276“. Lykillinn skiptist þá og sama færslan kom tvisvar inn.
// Vistaðir lyklar mega ekki breytast (þá tvítækist allt eldra), svo ný færsla tekur upp lykilinn sem er þegar til.
const lykillAnNulla = (l) => { const p = String(l).split('|'); if (p[0] === 'isb' && p[5] != null) p[5] = p[5].replace(/^0+/, ''); return p.join('|'); };
function samlykla(faerslur, tilLyklar) {
  const til = new Map(tilLyklar.map((l) => [lykillAnNulla(l), l]));
  return faerslur.map((f) => { const l = til.get(lykillAnNulla(f.lykill)); return l && l !== f.lykill ? Object.assign({}, f, { lykill: l }) : f; });
}

/* Íslandsbanka-reikningsyfirlit (.xlsx). Haus: Dagsetning og tími · Mótaðili · Kennitala mótaðila · Tilvísun · Textalykill · Upphæð. */
function lesaYfirlitISB(radir) {
  const r = radir || [];
  const reikningur = isbReitur(r, 'Reikningsnúmer');
  if (!/^\d{4}-\d{2}-\d{6}$/.test(reikningur)) return { villa: 'Fann ekki reikningsnúmer efst í Íslandsbanka-yfirlitinu.' };
  const lokastada = Math.round(toNum(isbReitur(r, 'Staða')));
  const hi = r.findIndex((x) => x && String(x[0] || '').trim().toLowerCase() === 'dagsetning og tími');
  if (hi < 0) return { villa: 'Fann ekki hauslínuna „Dagsetning og tími“ í Íslandsbanka-yfirlitinu.' };
  const c = {}; r[hi].forEach((h, i) => { c[String(h || '').trim().toLowerCase()] = i; });
  for (const k of ['dagsetning og tími', 'upphæð']) if (c[k] == null) return { villa: 'Dálk vantar í Íslandsbanka-yfirlitinu: ' + k };
  const g = (x, k) => (c[k] == null ? null : x[c[k]]);
  const faerslur = [];
  for (let ri = hi + 1; ri < r.length; ri++) {
    const x = r[ri]; if (!x) continue;
    const ds = g(x, 'dagsetning og tími'); if (ds == null || ds === '') continue;
    const dt = dagsTimi(ds), u = Math.round(toNum(g(x, 'upphæð')));
    if (!dt || !dt.dagur || !Number.isFinite(u)) return { villa: 'Ólæsileg lína í Íslandsbanka-yfirlitinu: ' + JSON.stringify(x).slice(0, 120) };
    const kt = String(g(x, 'kennitala mótaðila') || '').replace(/\D/g, '');
    faerslur.push({ _ts: dt.ts, _idx: ri, reikningur, bokunardagur: dt.dagur, vaxtadagur: null,
      motadili: hrein(g(x, 'mótaðili')), motadili_kt: kt.length === 10 ? kt : null,
      skyring: hrein(g(x, 'textalykill')), skyring_greidslu: null,
      tilvisun: hrein(g(x, 'tilvísun')), tilvisunarnr: null, innlausnarbanki: null, upphaed: u, stada: null });
  }
  if (!faerslur.length) return { villa: 'Engar færslur í Íslandsbanka-yfirlitinu' };
  faerslur.sort((a, b) => (a._ts < b._ts ? -1 : a._ts > b._ts ? 1 : a._idx - b._idx));
  // Staðan er endurreiknuð afturábak frá lokastöðunni (staðan eftir nýjustu færslu).
  if (Number.isFinite(lokastada)) { let s = lokastada; for (let i = faerslur.length - 1; i >= 0; i--) { faerslur[i].stada = s; s -= faerslur[i].upphaed; } }
  lyklaSetja(faerslur, (f) => ['isb', f.reikningur, f._ts, f.upphaed, f.motadili_kt || '', f.tilvisun || ''].join('|'));
  faerslur.forEach((f) => { delete f._ts; delete f._idx; });
  return { reikningur, banki: 'Íslandsbanki', faerslur, kedjubrot: 0 };
}

/* Íslandsbanka-kortayfirlit (.xlsx). Eitt kort/tímabil per skrá. Haus: Dagsetning · Mótaðili · Tegund · Upphæð í erlendum gjaldmiðli · Upphæð. */
function lesaKortayfirlitISB(radir) {
  const r = radir || [];
  const last4 = isbReitur(r, 'Kortanúmer').replace(/\D/g, '').slice(-4);
  if (!/^\d{4}$/.test(last4)) return { villa: 'Fann ekki kortanúmer í Íslandsbanka-kortayfirlitinu.' };
  const nafn = (isbReitur(r, 'Korthafi') || '').split(/\s+/)[0];
  const reikningur = 'Kort ··' + last4, heiti = 'Kort ' + (nafn ? nafn + ' ' : '') + '··' + last4;
  const hi = r.findIndex((x) => x && String(x[0] || '').trim().toLowerCase() === 'dagsetning' && x.some((v) => /^upphæð$/i.test(String(v || '').trim())));
  if (hi < 0) return { villa: 'Fann ekki hauslínu Íslandsbanka-kortayfirlitsins.' };
  const c = {}; r[hi].forEach((h, i) => { c[String(h || '').trim().toLowerCase()] = i; });
  const g = (x, k) => (c[k] == null ? null : x[c[k]]);
  const faerslur = [];
  for (let ri = hi + 1; ri < r.length; ri++) {
    const x = r[ri]; if (!x) continue;
    const ds = g(x, 'dagsetning'); if (ds == null || ds === '') continue;
    const dt = dagsTimi(ds), u = Math.round(toNum(g(x, 'upphæð')));
    if (!dt || !dt.dagur || !Number.isFinite(u)) return { villa: 'Ólæsileg lína í Íslandsbanka-kortayfirlitinu.' };
    const erlRaw = g(x, 'upphæð í erlendum gjaldmiðli'), erlN = toNum(erlRaw);
    const erl = (erlRaw == null || erlRaw === '' || !Number.isFinite(erlN) || erlN === 0) ? null : Math.round(Math.abs(erlN) * 100) / 100;
    faerslur.push({ _idx: ri, reikningur, bokunardagur: dt.dagur, vaxtadagur: null, motadili: hrein(g(x, 'mótaðili')), motadili_kt: null,
      skyring: hrein(g(x, 'tegund')) || 'Kreditkort', skyring_greidslu: erl != null ? 'Erlend upphæð ' + String(erl).replace('.', ',') : null,
      tilvisun: null, tilvisunarnr: null, innlausnarbanki: null, upphaed: u, stada: null, erlend_upphaed: erl, mynt: null, kvittun_i_banka: false });
  }
  if (!faerslur.length) return { villa: 'Engar færslur í Íslandsbanka-kortayfirlitinu' };
  faerslur.sort((a, b) => a.bokunardagur.localeCompare(b.bokunardagur) || a._idx - b._idx);
  lyklaSetja(faerslur, (f) => ['isb-kort', f.reikningur, f.bokunardagur, f.upphaed, f.motadili || '', f.erlend_upphaed == null ? '' : f.erlend_upphaed].join('|'));
  faerslur.forEach((f) => delete f._idx);
  const kort = [{ numer: reikningur, heiti, fjoldi: faerslur.length, fra: faerslur[0].bokunardagur, til: faerslur[faerslur.length - 1].bokunardagur,
    kaup: faerslur.filter((x) => x.upphaed < 0).reduce((s, x) => s + x.upphaed, 0), inn: faerslur.filter((x) => x.upphaed > 0).reduce((s, x) => s + x.upphaed, 0) }];
  return { banki: 'Íslandsbanki', faerslur, kort };
}

const erKort = (f) => /^Kort /.test(f.reikningur || '');

/* Tvennt sem sést aðeins þegar færslurnar eru skoðaðar saman: bakfærsla á korti (sami söluaðili, sama upphæð, ≤ 7 dagar)
 * og greiðsla af bankareikningi inn á kort (sama upphæð og innborgun á kortinu, ≤ 5 dagar). Hvorugt þarf reikning. */
function merkjaKort(faerslur) {
  faerslur.forEach((f) => { delete f.sertegund; delete f.sertexti; });
  const naest = (a, listi, max) => listi.map((b) => ({ b, d: Math.abs(dagarMilli(a.bokunardagur, b.bokunardagur)) })).filter((x) => !x.b.sertegund && x.d <= max).sort((x, y) => x.d - y.d || x.b.id - y.b.id)[0];
  const kort = faerslur.filter(erKort);
  for (const f of kort.filter((x) => x.upphaed > 0 && x.motadili !== 'Innborgun')) {
    const x = naest(f, kort.filter((y) => y.reikningur === f.reikningur && y.upphaed === -f.upphaed && y.motadili === f.motadili && y.bokunardagur <= f.bokunardagur), 7);   // endurgreiðslan kemur á eftir kaupunum
    if (x) { f.sertegund = x.b.sertegund = 'kort_bakfaert'; }
  }
  const inn = kort.filter((x) => x.upphaed > 0 && /^(innborgun|inneign)$/i.test(x.motadili || ''));
  for (const f of faerslur.filter((x) => !erKort(x) && x.upphaed < 0 && tegundFaerslu(x) === 'kortagreidsla').sort((a, b) => a.bokunardagur.localeCompare(b.bokunardagur) || a.id - b.id)) {
    const x = naest(f, inn.filter((y) => y.felag === f.felag && y.upphaed === -f.upphaed), 5);
    if (!x) continue;
    f.sertegund = 'kort_greitt'; x.b.sertegund = 'kort_innborgun';
    f.sertexti = 'Greiðsla inn á kort: sama upphæð er innborgun á ' + x.b.reikningur + ' ' + x.b.bokunardagur.slice(8) + '.' + x.b.bokunardagur.slice(5, 7) + '. Kaupin eru á kortinu.';
  }
}

/* Tegund færslu: á hún að hafa fylgiskjal ('skjal') eða skýrist hún öðruvísi? */
const TEGUND_HEITI = { skjal: 'Á að hafa fylgiskjal', innborgun: 'Innborgun', millifaersla: 'Milli eigin reikninga og félaga', laun: 'Laun og launatengt',
  skattar: 'Skattar og opinber gjöld', banki: 'Bankakostnaður', kortagreidsla: 'Greiðsla á kreditkort: vantar kortayfirlit og kvittanir', einstaklingur: 'Til einstaklings: þarf skýringu',
  tengt_felag: 'Milli félaganna tveggja: þarf skýringu', skattar_skyra: 'Opinber innheimta: þarf skýringu',
  kort_greitt: 'Greiðsla inn á kort: kaupin eru á kortinu', kort_innborgun: 'Innborgun á kortið', kort_innborgun_oparud: 'Innborgun á kort án greiðslu af reikningi: þarf skýringu', kort_bakfaert: 'Bakfært á kortinu: ef reikningur var gefinn út þarf kreditreikning', kort_endurgreidsla: 'Endurgreiðsla á kort: þarf kreditreikning eða skýringu' };
/* Þessar tegundir parast sjaldan við reikning en mega ALDREI hverfa sem „þarf ekki“ (rýni endurskoðanda 03.12.2026). */
const TARF_SKYRINGU = new Set(['tengt_felag', 'einstaklingur', 'kortagreidsla', 'skattar_skyra', 'kort_endurgreidsla', 'kort_bakfaert', 'kort_innborgun_oparud']);
function tegundFaerslu(f) {
  if (f.sertegund) return f.sertegund;
  if (erKort(f)) {
    if (f.upphaed > 0) return /^(innborgun|inneign)$/i.test(f.motadili || '') ? 'kort_innborgun_oparud' : 'kort_endurgreidsla';   // Íslandsbanki: innborgun á kort heitir „Inneign“
    // Aðeins gjöld kortaútgefandans (enginn söluaðilaflokkur): „vextir“ eða „árgjald“ í nafni verslunar eru kaup.
    return f.skyring === 'Kreditkort' && /árgjald|vextir|vaxtagjald/i.test(f.motadili || '') ? 'banki' : 'skjal';
  }
  const s = (f.skyring || '').toLowerCase(), n = (f.motadili || '').toLowerCase(), kt = f.motadili_kt || '';
  if (/innborgun á greiðslukort/.test(s) || /^(visa|mastercard)$/.test(s) || n === 'kreditkort') return 'kortagreidsla';   // Íslandsbanki: greiðsla/millifærsla af reikningi á kort ber mótaðilann „Kreditkort“ (eða textalykil „Mastercard“/„Visa“ fyrir sjálfvirka uppgjörið)
  const g = (f.skyring_greidslu || '').toLowerCase();
  // Færsla við HITT félagið (tvær kennitölur, tvær VSK-skrár) er ekki millifærsla á milli eigin reikninga.
  if (EIGIN_KT.has(kt) && !/úttekt/.test(s)) return KT_FELAGS[f.felag] && kt !== KT_FELAGS[f.felag] ? 'tengt_felag' : 'millifaersla';
  if (f.upphaed > 0) return 'innborgun';
  if (/^(laun|orlof|greiðslubunki|félagsgjöld|iðgjöld|lífeyrissjóður)$/.test(s) || /lífeyr|stéttarfél|verkalýðs|efling|bandalag háskólam|allianz|versicherung|rafiðnaðarsamband|vélstjóra/.test(n)) return 'laun';
  if (/aðflutningsgj|(^| )toll/.test(s + ' ' + g)) return 'skjal';                       // innflutnings-VSK: tollskjalið þarf
  const opinber = /fjársýsla|ríkissjóðsinnheimtur|^skatturinn|sýslumaðurinn/.test(n);
  if (/sýslumaðurinn/.test(n) || /eftirstöðvar/.test(s) || (opinber && /kostnaður/.test(s) && -f.upphaed > 50000) || (/fjármagnstekj/.test(s + ' ' + g) && -f.upphaed > 100000)) return 'skattar_skyra';
  if (opinber || /skattur|staðgreiðsl|skatts á/.test(s)) return 'skattar';
  if (/innheimtukrafa - kostnaður|færslugjöld|vaxtaleiðrétting|útvextir|yfirdrátt/.test(s) || (kt === '4710080280' && /gjald|þóknun|vext/.test(s))) return 'banki';
  if (kt && +kt.slice(0, 2) <= 31) return /^(laun|orlof)/.test(g) ? 'laun' : /^(reikningur|innheimt)/.test(s) ? 'skjal' : 'einstaklingur';
  return 'skjal';
}

const ORD_SLEPPA = new Set(['ehf', 'ohf', 'hf', 'sf', 'slf', 'the', 'ltd', 'gmbh', 'co']);
const ord = (s) => String(s || '').toLowerCase().replace(/\*\*-?\d+/g, ' ').replace(/[^a-záðéíóúýþæö0-9]+/g, ' ').split(' ').filter((w) => w.length > 2 && !ORD_SLEPPA.has(w) && !/^\d+$/.test(w));
function nafnPassar(a, b) {
  const x = ord(a), y = ord(b);
  return x.some((w) => y.some((v) => v === w || (w.length > 4 && v.length > 4 && (v.startsWith(w) || w.startsWith(v)))));
}
// Skjal skráð á HITT félagið fær aldrei grænt hak af sjálfu sér (tvær kennitölur, tvær VSK-skrár); óþekkt félag telst ekki rangt.
const hittFelagid = (f, k) => !!f.felag && (k.felag === 'brunaholf' || k.felag === 'slokkvitaeki') && k.felag !== f.felag;
const HITT = ' · skjalið er skráð á hitt félagið';
const dagarMilli = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);   // jákvætt: a er á eftir b
const SKJALATEG = new Set(['reikningur', 'kvittun', 'tollskjal', 'kreditreikningur']);
const lifandiSkjal = (k) => SKJALATEG.has(k.tegund) && k.stada !== 'hunsad' && !k.tvitak_af && k.upphaed;
const gildSkjal = (k) => lifandiSkjal(k) && (k.gjaldmidill || 'ISK') === 'ISK';

function reikningsnrIFaerslu(f, k) {
  const nr = String(k.reikningsnr || '').replace(/\D/g, '').replace(/^0+/, '');
  if (nr.length < 4) return false;
  return [f.skyring_greidslu, f.tilvisunarnr, f.tilvisun].some((t) => String(t || '').split(/\D+/).some((h) => h.replace(/^0+/, '') === nr));
}

/* Finnur hlutmengi skjala (2–5) sem leggst upp í upphæðina. Skilar lista af lausnum (mest 2, svo vitað sé hvort hún er ein). */
function summuLausnir(kost, mark) {
  const lausnir = [];
  (function leita(i, valin, s) {
    if (lausnir.length > 1) return;
    if (valin.length >= 2 && Math.abs(s - mark) <= 1) { lausnir.push(valin.slice()); return; }
    if (valin.length >= 5) return;
    for (let j = i; j < kost.length; j++) { valin.push(kost[j]); leita(j + 1, valin, s + +kost[j].upphaed); valin.pop(); }
  })(0, [], 0);
  return lausnir;
}

/* Stemmir lesið skjal við færsluna sem það var hengt á? null = já, annars ástæðan. */
function samraemi(f, k) {
  if (!k || !SKJALATEG.has(k.tegund)) return !k || /Ólesið/.test(k.samantekt || '') ? 'skjalið er ólesið' : 'lesturinn flokkar það ekki sem fylgiskjal';
  if (k.stada === 'hunsad') return 'skjalið er merkt hunsað';
  if (hittFelagid(f, k)) return 'skjalið er skráð á hitt félagið';
  const erl = !!(f.mynt && f.erlend_upphaed), mynt = k.gjaldmidill || 'ISK';
  const mark = mynt === 'ISK' ? Math.abs(+f.upphaed) : erl && mynt === f.mynt ? Math.abs(+f.erlend_upphaed) : null;
  if (mark === null) return 'skjalið er í annarri mynt (' + mynt + ')';
  if (!k.upphaed || Math.abs(Math.abs(+k.upphaed) - mark) > (mynt === 'ISK' ? 1 : 0.015)) return 'upphæð skjalsins stemmir ekki við færsluna';
  if ((+f.upphaed > 0) !== (k.tegund === 'kreditreikningur')) return +f.upphaed > 0 ? 'innborgun þarf kreditreikning' : 'kreditreikningur á útborgun';
  return null;
}

/* Pörun. faerslur: bankafærslur með id; skjol: kostnadur-raðir; handvirkt: [{bank_tx_id, kostnadur_id, stada:'stadfest'|'hafnad'}].
 * Skilar Map(txId → { skjol:[id], hvernig:'stadfest'|'sjalfvirk'|'tillaga', rok }). Hvert skjal er notað einu sinni.
 * 'sjalfvirk' aðeins þegar upphæðin stemmir OG kennitala, reikningsnúmer eða nafn staðfestir; annars 'tillaga'. */
function para(faerslur, skjol, handvirkt) {
  const nidur = new Map(), notud = new Set(), hafnad = new Set();
  const eftirId = new Map(skjol.map((k) => [k.id, k]));
  (handvirkt || []).forEach((p) => {
    if (p.stada === 'hafnad') { hafnad.add(p.bank_tx_id + ':' + p.kostnadur_id); return; }
    if (p.stada !== 'stadfest' || !eftirId.has(p.kostnadur_id)) return;   // 'tillaga' (nýtt, óstaðfest skjal) hér að neðan
    const x = nidur.get(p.bank_tx_id) || { skjol: [], hvernig: 'stadfest', rok: 'Tengt handvirkt' };
    x.skjol.push(p.kostnadur_id); nidur.set(p.bank_tx_id, x); notud.add(p.kostnadur_id);
  });
  const faerslaId = new Map(faerslur.map((f) => [f.id, f]));
  (handvirkt || []).forEach((p) => {
    const k = eftirId.get(p.kostnadur_id), f = faerslaId.get(p.bank_tx_id);
    if (p.stada !== 'tillaga' || !k || !f || (nidur.get(f.id) || {}).hvernig === 'stadfest') return;
    const x = nidur.get(f.id) || { skjol: [], hvernig: 'tillaga', rok: 'Nýtt skjal: ' + (samraemi(f, k) || 'bíður staðfestingar') };
    x.skjol.push(k.id); nidur.set(f.id, x); notud.add(k.id);
  });
  const gild = skjol.filter(gildSkjal);
  const opnar = faerslur.filter((f) => !nidur.has(f.id) && f.upphaed < 0 && !f.handvirk_merking && ['skjal', 'einstaklingur', 'skattar', 'skattar_skyra', 'laun', 'kort_bakfaert'].includes(tegundFaerslu(f)));
  const laus = (f, k) => !notud.has(k.id) && !hafnad.has(f.id + ':' + k.id);
  const innanTima = (f, k, fyrir, eftir) => { if (!k.dags) return false; const d = dagarMilli(f.bokunardagur, k.dags); return d <= fyrir && d >= -eftir; };
  // 0) Mánaðarviðskipti (Redder o.fl.): greiðslan er summa ALLRA reikninga seljandans í einum almanaksmánuði, stundum
  //    auk seðilgjalds. Prófað fyrst: annars tæki stök samsvörun eitt skjalið út úr mánuðinum.
  const manudir = new Map();
  gild.forEach((k) => { if (!k.seljandi_kt || !k.dags) return; const l = k.seljandi_kt + '|' + String(k.dags).slice(0, 7); if (!manudir.has(l)) manudir.set(l, []); manudir.get(l).push(k); });
  for (const f of opnar.slice().sort((a, b) => a.bokunardagur.localeCompare(b.bokunardagur))) {
    if (!f.motadili_kt || erKort(f)) continue;
    const kostir = [];
    for (let aftur = 1; aftur <= 3; aftur++) {
      const d = new Date(Date.UTC(+f.bokunardagur.slice(0, 4), +f.bokunardagur.slice(5, 7) - 1 - aftur, 1)).toISOString().slice(0, 7);
      const hopur = (manudir.get(f.motadili_kt + '|' + d) || []).filter((k) => laus(f, k));
      if (hopur.length < 2) continue;
      const gjald = -f.upphaed - Math.round(hopur.reduce((s, k) => s + +k.upphaed, 0));
      if (gjald >= -2 && gjald <= 500) kostir.push({ hopur, gjald, d });
    }
    if (!kostir.length) continue;
    const v = kostir[0], hitt = v.hopur.some((k) => hittFelagid(f, k));
    nidur.set(f.id, { skjol: v.hopur.map((k) => k.id), hvernig: kostir.length === 1 && !hitt ? 'sjalfvirk' : 'tillaga',
      rok: 'Allir ' + v.hopur.length + ' reikningar seljandans í ' + v.d.slice(5) + '.' + v.d.slice(0, 4) + ' leggjast upp í upphæðina' + (v.gjald > 2 ? ' (+' + v.gjald + ' kr. seðilgjald)' : '') + (hitt ? HITT : '') });
    v.hopur.forEach((k) => notud.add(k.id));
  }
  // 1) Ein færsla ↔ eitt skjal með sömu upphæð. Öll pör stiguð fyrst, bestu úthlutuð fyrst.
  const por = [];
  const eftirUpph = new Map(); gild.forEach((k) => { const u = Math.round(+k.upphaed); if (!eftirUpph.has(u)) eftirUpph.set(u, []); eftirUpph.get(u).push(k); });
  for (const f of opnar) {
    const mark = -f.upphaed;
    for (const u of [mark, mark - 1, mark + 1]) for (const k of eftirUpph.get(u) || []) {
      const kt = !!f.motadili_kt && k.seljandi_kt === f.motadili_kt, nr = reikningsnrIFaerslu(f, k), nafn = nafnPassar(f.motadili, k.seljandi);
      const kk = erKort(f), kort = kk || /debetkort/i.test(f.skyring || ''), erlend = /erlend/i.test(f.skyring || '');
      if (!innanTima(f, k, kk ? (nr ? 60 : kt || nafn ? 14 : 7) : kt || nr ? 150 : kort ? 7 : erlend ? 60 : 60, kk ? 7 : kt || nr ? 45 : kort ? 5 : 30)) continue;
      if (f.motadili_kt && k.seljandi_kt && !kt && !nr) continue;        // báðar kennitölur þekktar og ólíkar → ekki sami aðili
      if (!kt && !nr && !nafn && !kort) continue;
      const d = Math.abs(dagarMilli(f.bokunardagur, k.dags));
      const stig = (nr ? 400 : 0) + (kt ? 300 : 0) + (nafn ? 150 : 0) + (k.felag === f.felag ? 20 : 0) - d - Math.abs(u - mark) * 5;
      // Mánaðarlegar jafnháar greiðslur: án reikningsnúmers má gamall reikningur ekki fá grænt hak (reikningur mánaðarins gæti vantað).
      por.push({ f, k, stig, oruggt: nr || ((kt || nafn) && d <= (kk ? 10 : 60)), rok: [nr && 'reikningsnúmer', kt && 'kennitala', nafn && !kt && 'nafn', 'upphæð'].filter(Boolean).join(' + ') + ', ' + d + ' d. á milli' });
    }
  }
  por.sort((a, b) => b.stig - a.stig);
  for (const p of por) {
    if (nidur.has(p.f.id) || !laus(p.f, p.k)) continue;
    const hitt = hittFelagid(p.f, p.k);
    nidur.set(p.f.id, { skjol: [p.k.id], hvernig: p.oruggt && !hitt ? 'sjalfvirk' : 'tillaga', rok: p.rok + (hitt ? HITT : '') }); notud.add(p.k.id);
  }
  // 1b) Kortakaup í erlendri mynt ↔ skjal í sömu mynt. Upphæðir skjala geta verið námundaðar í heilt, því þarf þá nafnið líka.
  const erlend = [];
  for (const f of opnar) {
    if (nidur.has(f.id) || !f.mynt || !f.erlend_upphaed) continue;
    const mark = Math.abs(+f.erlend_upphaed);
    for (const k of skjol) {
      if (!lifandiSkjal(k) || k.gjaldmidill !== f.mynt || !innanTima(f, k, 10, 5)) continue;
      const nakvaemt = Math.abs(+k.upphaed - mark) < 0.015, namundad = +k.upphaed === Math.round(mark), nafn = nafnPassar(f.motadili, k.seljandi);
      if (!(nakvaemt || (namundad && nafn))) continue;
      const d = Math.abs(dagarMilli(f.bokunardagur, k.dags));
      if (!nafn && d > 2) continue;
      erlend.push({ f, k, d, nafn, stig: (nafn ? 100 : 0) + (nakvaemt ? 50 : 0) - d });
    }
  }
  erlend.sort((a, b) => b.stig - a.stig);
  for (const p of erlend) {
    if (nidur.has(p.f.id) || !laus(p.f, p.k)) continue;
    const hitt = hittFelagid(p.f, p.k);
    nidur.set(p.f.id, { skjol: [p.k.id], hvernig: p.nafn && p.d <= 3 && !hitt ? 'sjalfvirk' : 'tillaga', rok: (p.nafn ? 'nafn + ' : '') + 'upphæð í ' + p.f.mynt + ', ' + p.d + ' d. á milli' + (hitt ? HITT : '') }); notud.add(p.k.id);
  }
  // 2) Ein greiðsla fyrir marga reikninga sama seljanda (innheimtukrafa / millifærsla á mánaðaryfirliti).
  const eftirKt = new Map(); gild.forEach((k) => { if (!k.seljandi_kt) return; if (!eftirKt.has(k.seljandi_kt)) eftirKt.set(k.seljandi_kt, []); eftirKt.get(k.seljandi_kt).push(k); });
  for (const f of opnar.slice().sort((a, b) => a.bokunardagur.localeCompare(b.bokunardagur))) {
    if (nidur.has(f.id) || !f.motadili_kt || erKort(f)) continue;
    const kost = (eftirKt.get(f.motadili_kt) || []).filter((k) => laus(f, k) && innanTima(f, k, 90, 5))
      .sort((a, b) => String(b.dags).localeCompare(String(a.dags))).slice(0, 18);
    if (kost.length < 2) continue;
    const l = summuLausnir(kost, -f.upphaed);
    if (!l.length) continue;
    const hitt = l[0].some((k) => hittFelagid(f, k));
    nidur.set(f.id, { skjol: l[0].map((k) => k.id), hvernig: l.length === 1 && !hitt ? 'sjalfvirk' : 'tillaga', rok: l[0].length + ' reikningar sama seljanda leggjast upp í upphæðina' + (l.length > 1 ? ' (fleiri samsetningar koma til greina)' : '') + (hitt ? HITT : '') });
    l[0].forEach((k) => notud.add(k.id));
  }
  // 3) Sami aðili, upphæðin munar litlu (seðilgjald, vextir) → tillaga.
  for (const f of opnar) {
    if (nidur.has(f.id) || !f.motadili_kt || erKort(f)) continue;
    const k = (eftirKt.get(f.motadili_kt) || []).filter((x) => laus(f, x) && innanTima(f, x, 90, 5))
      .map((x) => ({ x, m: -f.upphaed - Math.round(+x.upphaed) })).filter((y) => y.m >= -500 && y.m <= 1500).sort((a, b) => Math.abs(a.m) - Math.abs(b.m))[0];
    if (k) { nidur.set(f.id, { skjol: [k.x.id], hvernig: 'tillaga', rok: 'Sami aðili, munar ' + k.m + ' kr. (seðilgjald eða vextir?)' + (hittFelagid(f, k.x) ? HITT : '') }); notud.add(k.x.id); }
  }
  // Bakfærð kaup: reikningur sem passar á að sjást, en fær aldrei grænt hak (kreditreikninginn vantar þá líklega).
  for (const f of opnar) {
    const x = nidur.get(f.id);
    if (x && tegundFaerslu(f) === 'kort_bakfaert') { x.hvernig = 'tillaga'; x.rok += ' · kaupin voru bakfærð: vantar kreditreikning?'; }
  }
  return nidur;
}

/* Staða færslu fyrir hakið: 'parad' | 'tillaga' | 'vantar' | 'skyring' | 'tharf_ekki'. */
function stadaFaerslu(f, p) {
  if (p && p.hvernig !== 'tillaga') return 'parad';
  if (f.handvirk_merking === 'tharf_ekki') return 'tharf_ekki';
  if (p) return 'tillaga';
  if (f.handvirk_merking === 'vantar') return 'vantar';
  const t = tegundFaerslu(f);
  return t === 'skjal' ? 'vantar' : TARF_SKYRINGU.has(t) ? 'skyring' : 'tharf_ekki';
}

/* Gögn bankasýnarinnar og Stöðunnar. sb = Supabase-kallið (_bok.sb), gefið inn svo einingin haldist prófanleg. */
const STUTT = 'id,felag,tegund,stada,tvitak_af,seljandi,seljandi_kt,reikningsnr,dags,upphaed,gjaldmidill,samantekt,tilvisun';
async function allt(sb, path) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const h = await sb(path + '&limit=1000&offset=' + fra);
    ut.push(...(h || []));
    if (!h || h.length < 1000) return ut;
  }
}
async function safna(sb, ar) {
  const [reikningar, faerslur, skjol, handvirkt] = await Promise.all([
    sb('bank_reikningar?select=id,felag,banki,numer,heiti,tegund&order=felag,numer'),
    allt(sb, 'bok_bankafaerslur?select=*&bokunardagur=gte.' + ar + '-01-01&bokunardagur=lt.' + (ar + 1) + '-01-01&order=bokunardagur,id'),
    // Skjöl frá hausti árið áður fylgja með: janúargreiðslur eru oft á desemberreikningum.
    allt(sb, 'kostnadur?select=' + STUTT + '&or=(dags.gte.' + (ar - 1) + '-09-01,dags.is.null)&order=id'),
    allt(sb, 'bok_paranir?select=bank_tx_id,kostnadur_id,stada&bank_tx_id=not.is.null&order=id'),
  ]);
  merkjaKort(faerslur);
  const por = para(faerslur, skjol || [], handvirkt);
  const notad = {};
  faerslur.forEach((f) => {
    const p = por.get(f.id) || null;
    f.tegund = tegundFaerslu(f); f.por = p; f.stada_skjals = stadaFaerslu(f, p); delete f.lykill; delete f.sertegund;
    if (p) p.skjol.forEach((id) => { notad[id] = f.id; });
  });
  const skj = {};
  // Skjal sem notandi tengdi sjálfur sést alltaf, hvernig sem lesturinn flokkaði það.
  (skjol || []).forEach((k) => { if (notad[k.id] || (SKJALATEG.has(k.tegund) && k.stada !== 'hunsad' && !k.tvitak_af)) skj[k.id] = Object.assign({}, k, { tx: notad[k.id] || null, tvitak_af: undefined, stada: undefined }); });
  return { ar, reikningar: reikningar || [], faerslur, skjol: skj, tegundir: TEGUND_HEITI };
}

module.exports = { samlykla, samraemi, erKortayfirlit, lesaKortayfirlit, merkjaKort, erKort, dagur, lesaYfirlit, tegundFaerslu, TEGUND_HEITI, nafnPassar, para, stadaFaerslu, summuLausnir, EIGIN_KT, safna,
  erIslandsbankiReikn, erIslandsbankiKort, lesaYfirlitISB, lesaKortayfirlitISB };
