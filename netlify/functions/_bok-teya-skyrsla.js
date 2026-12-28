// _bok-teya-skyrsla.js — uppgjörsskýrslur Teya (PDF sem berast í bókhaldspóstinn) (06.12.2026, Agnar: „innsogs refresh
// takka fyrir teya kortafærslur“). Skýrslurnar bera fjölda og sölu hvers söludags, EKKI stakar færslur: þær segja til
// um hvaða daga vantar í posaskrána (CSV). Engin færsla er nokkurn tímann búin til úr samtölum. Hrein föll, prófuð.
'use strict';

const MAN = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
const tala = (s) => (/^-?\d{1,3}(\.\d{3})*$|^-?\d+$/.test(s) ? Number(s.replace(/\./g, '')) : null);
const dags = (s) => {
  const m = /(\d{1,2})\.\s*([a-záéíóúýðþæö]+)\.?\s+(\d{4})/i.exec(String(s || ''));
  if (!m) return null;
  const i = MAN.findIndex((x) => x.startsWith(m[2].toLowerCase()));
  return i < 0 ? null : m[3] + '-' + String(i + 1).padStart(2, '0') + '-' + m[1].padStart(2, '0');
};

/* PDF-síða → línur þar sem dálkar eru aðskildir með tab. Sjálfgefni lestur pdf-parse límir fjölda og upphæð saman
 * („2“ + „9.466“ → „29.466“), svo raðað er eftir hnitum. Tölurnar sitja 1–2 punktum ofar en heitið í sömu línu. */
async function sida(pg) {
  const items = (await pg.getTextContent()).items.filter((i) => String(i.str).trim()).map((i) => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5] }));
  items.sort((a, b) => b.y - a.y);
  const linur = [];
  for (const i of items) {
    const l = linur[linur.length - 1];
    if (l && l.y - i.y <= 3) l.r.push(i); else linur.push({ y: i.y, r: [i] });
  }
  return linur.map((l) => l.r.sort((a, b) => a.x - b.x).map((i) => i.s).join('\t')).join('\n') + '\n';
}

async function textiUrPdf(buf) {
  const pdf = require('pdf-parse/lib/pdf-parse.js');
  return (await pdf(buf, { pagerender: sida })).text;
}

/* → { manadarleg, greitt_dags, dagar: [{ dags, n, sala }] } eða { villa } */
function lesaSkyrslu(texti) {
  const l = String(texti || '').split('\n').map((x) => x.split('\t').map((r) => r.trim()).filter(Boolean)).filter((x) => x.length);
  const allt = l.map((x) => x.join(' ')).join('\n');
  if (!/Uppgjörs(skýrsla|yfirlit)/.test(allt)) return { villa: 'Þetta er ekki uppgjörsskýrsla frá Teya' };
  if (!/slökkvitæki/i.test(l.slice(0, 8).map((x) => x.join(' ')).join(' '))) return { villa: 'Skýrslan tilheyrir ekki Slökkvitækjum' };
  const byrjun = l.findIndex((x) => /^Eftir kortategund/.test(x[0]));
  if (byrjun < 0) return { villa: 'Sundurliðun eftir kortategund fannst ekki' };
  const dagar = new Map();
  let dagur = null, lokid = null, fjoldi = 0, summa = 0;
  for (let i = byrjun + 1; i < l.length; i++) {
    const r = l[i];
    if (/^Samtals/.test(r[0])) {
      const t = r.slice(1).map(tala).filter((v) => v != null);
      for (let j = i + 1; t.length < 2 && j < i + 12 && l[j]; j++) {
        if (/^Samtals$/.test(l[j][0])) l[j].slice(1).map(tala).filter((v) => v != null).forEach((v) => t.push(v));
      }
      lokid = t.length >= 2 ? t.slice(-2) : null;
      break;
    }
    const d = /dagur,/.test(r[0]) && dags(r[0]);
    if (d) { dagur = d; continue; }
    if (r.length < 2) continue;
    const t = r.slice(1).map(tala);
    if (t.length < 2 || t.some((v) => v == null)) continue;
    if (!dagur) return { villa: 'Færslulína án dagsetningar' };
    const n = t[0], sala = t[t.length - 1];
    const x = dagar.get(dagur) || { dags: dagur, n: 0, sala: 0 };
    x.n += n; x.sala += sala; dagar.set(dagur, x); fjoldi += n; summa += sala;
  }
  if (!dagar.size) return { villa: 'Engir söludagar í skýrslunni' };
  if (!lokid || lokid[0] !== fjoldi || lokid[1] !== summa) return { villa: 'Samtala skýrslunnar stemmir ekki við línurnar; ekkert tekið úr henni' };
  const g = l.findIndex((x) => /^Greitt þann/.test(x[0]));
  return { manadarleg: /Uppgjörsyfirlit/.test(allt), greitt_dags: g >= 0 ? dags((l[g].slice(1).join(' ') + ' ' + (l[g + 1] || []).join(' '))) : null, dagar: [...dagar.values()] };
}

/* Sala hvers söludags samkvæmt skýrslunum. Mánaðaryfirlit ræður þar sem það nær; annars summa dagsskýrslnanna, þar
 * sem sama skýrslan (sami greiðsludagur og sömu tölur) er aðeins talin einu sinni. */
function soludagar(skyrslur) {
  const man = new Map(), dag = new Map();
  for (const s of skyrslur.filter((x) => !x.villa)) {
    for (const d of s.dagar || []) {
      if (s.manadarleg) man.set(d.dags, d);
      else { const m = dag.get(d.dags) || new Map(); m.set((s.greitt_dags || '') + '|' + d.n + '|' + d.sala, d); dag.set(d.dags, m); }
    }
  }
  const ut = new Map();
  for (const [k, m] of dag) ut.set(k, [...m.values()].reduce((a, d) => ({ dags: k, n: a.n + d.n, sala: a.sala + d.sala }), { dags: k, n: 0, sala: 0 }));
  for (const [k, d] of man) ut.set(k, d);
  return ut;
}

/* Ber söludaga skýrslnanna saman við posaskrána. Dagur án skýrslu er óþekktur, aldrei núll, og dagar á undan
 * posaskránni eru ekki bornir saman. */
function bera(skyrslur, posi) {
  const sd = soludagar(skyrslur), pm = new Map();
  let posiFra = null, posiTil = null;
  for (const t of posi) {
    const k = t.faersludagur;
    if (!posiFra || k < posiFra) posiFra = k;
    if (!posiTil || k > posiTil) posiTil = k;
    if (t.teya_stada !== 'SAMÞYKKT' || t.tegund === 'REFUND') continue;
    const x = pm.get(k) || { n: 0, sala: 0 }; x.n++; x.sala += Math.round(+t.upphaed); pm.set(k, x);
  }
  const fravik = [], eftir = [];   // eftir = söludagar sem posaskráin nær ekki til enn: hún er á eftir, ekki röng
  const rod = [...sd.values()].sort((a, b) => a.dags.localeCompare(b.dags));
  const nyjasti = rod.length ? rod[rod.length - 1].dags : null;
  // Aðeins síðustu 90 dagar: eldri skýrslur (fyrir júlí 2026) dagsettu sölu degi síðar og segja ekkert um stöðuna núna.
  const gluggi = nyjasti ? new Date(Date.parse(nyjasti + 'T00:00:00Z') - 90 * 86400000).toISOString().slice(0, 10) : null;
  const fra = posiFra && posiFra > gluggi ? posiFra : gluggi;
  let stemma = 0;
  for (const d of rod) {
    if (d.dags < fra) continue;
    const p = pm.get(d.dags) || { n: 0, sala: 0 };
    if (p.n === d.n && Math.abs(p.sala - d.sala) <= 1) stemma++;
    else (d.dags > posiTil ? eftir : fravik).push({ dags: d.dags, skyrsla_n: d.n, skyrsla: d.sala, posi_n: p.n, posi: p.sala });
  }
  // Skýrslur síðustu 40 daga sem ekki tókst að lesa (t.d. ef Teya breytir sniðinu): sagt á skjánum, aldrei þaggað.
  const sidast = skyrslur.reduce((m, s) => Math.max(m, Date.parse(s.received_at) || 0), 0);
  const olesnar = skyrslur.filter((s) => s.villa && Date.parse(s.received_at) > sidast - 40 * 86400000).length;
  return { nyjasti, posiTil, fra, stemma, fravik, eftir, olesnar };
}

/* Eldri skýrslur (fyrir júlí 2026) dagsettu sölu næsta bankadag: helgarsala kom undir mánudag. Slík sala er þegar í
 * færsluskránni og má ekki teljast aftur: skýrsludagur án posafærslu, með sama fjölda og upphæð og dagarnir næst á undan. */
function thegarTalinn(pm, dags, s) {
  let n = 0, sala = 0;
  for (let k = 1; k <= 5 && n < s.n; k++) {
    const p = pm.get(new Date(Date.parse(dags + 'T00:00:00Z') - k * 86400000).toISOString().slice(0, 10));
    if (p) { n += p.n; sala += p.sala; }
  }
  return n === s.n && Math.abs(sala - s.sala) <= 1;
}

/* Raunkortavelta hvers söludags fyrir yfirlit (samþykktar greiðslur, án endurgreiðslna, eins og skýrslurnar telja).
 * Færsluskráin ræður á dögum á undan nýjasta degi hennar (þeir eru heilir); annars uppgjörsskýrslan. Dagur sem hvorug
 * nær til er ekki í svarinu. `.fra`/`.til` er tímabilið sem Teya-gögnin ná yfir. */
function dagsvelta(skyrslur, posi) {
  const pm = new Map();
  let posiTil = '';
  for (const t of posi || []) {
    const k = t.faersludagur;
    if (k > posiTil) posiTil = k;
    if (t.teya_stada !== 'SAMÞYKKT' || t.tegund === 'REFUND') continue;
    const x = pm.get(k) || { sala: 0, n: 0, heimild: 'posi' }; x.n++; x.sala += Math.round(+t.upphaed); pm.set(k, x);
  }
  const sd = soludagar(skyrslur || []);
  const ut = new Map();
  for (const k of new Set([...pm.keys(), ...sd.keys()])) {
    const p = pm.get(k), s = sd.get(k);
    if (!p && thegarTalinn(pm, k, s)) continue;
    ut.set(k, p && (k < posiTil || !s) ? p : { sala: s.sala, n: s.n, heimild: 'skyrsla' });
  }
  const dagar = [...ut.keys()].sort();
  ut.fra = dagar[0] || null; ut.til = dagar[dagar.length - 1] || null;
  return ut;
}

/* Bætir `teya` (kr eða null) á dagalínur söluyfirlitsins. Kortasala á degi innan Teya-tímabilsins án nokkurrar
 * posafærslu fær 0, svo mismunurinn sjáist; dagur utan tímabilsins er óþekktur (null). Dagur með kortaveltu en enga
 * sölu í appinu bætist við. Raðað nýjast fyrst. */
function medTeya(dagar, velta) {
  const elsti = dagar.reduce((m, r) => (!m || r.date < m ? r.date : m), '');
  const eru = new Set(dagar.map((r) => r.date));
  const aukalega = [...velta.keys()].filter((k) => elsti && k > elsti && !eru.has(k))
    .map((k) => ({ date: k, card: 0, cash: 0, reikningur: 0, n: 0 }));
  return [...dagar, ...aukalega].sort((a, b) => b.date.localeCompare(a.date)).map((r) => {
    const v = velta.get(r.date) || (r.card && velta.fra && r.date >= velta.fra && r.date <= velta.til ? { sala: 0, n: 0, heimild: 'engin' } : null);
    return Object.assign({}, r, { teya: v ? v.sala : null, teya_n: v ? v.n : null, teya_heimild: v ? v.heimild : null });
  });
}

module.exports = { lesaSkyrslu, textiUrPdf, soludagar, bera, sida, dagsvelta, medTeya };
