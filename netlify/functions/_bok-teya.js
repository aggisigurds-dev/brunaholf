// _bok-teya.js — posafærslur Teya (verslun Slökkvitækja): lestur CSV „Færsluskýrsla“ og pörun við sölur (05.12.2026,
// Agnar: „svo slökkvitæki SALA page geti matchað og staðfest hvað er greitt með korti“). Hrein föll, prófuð.
// Skýrslan hefur hvorki færslunúmer, kortanúmer né reikningsvísun: aðeins upphæð og tími tengja færslu við sölu.
// Teya staðfestir kortapening sem sölurnar telja þegar — aldrei viðbótartekjur. Engu í `solur` er breytt.
'use strict';

const HAUS = ['Tegund greiðslu', 'Dagsetning', 'Tími', 'Heiti samnings', 'Greiðslumáti', 'Nafn posa', 'Auðkenni tækis', 'Staða', 'Upphæð'];

function reitir(lina) {
  const ut = []; let r = '', g = false;
  for (let i = 0; i < lina.length; i++) {
    const c = lina[i];
    if (g) { if (c === '"' && lina[i + 1] === '"') { r += '"'; i++; } else if (c === '"') g = false; else r += c; }
    else if (c === '"') g = true; else if (c === ',') { ut.push(r); r = ''; } else r += c;
  }
  ut.push(r); return ut;
}

const lykill = (r) => [r.faersludagur, r.timi, r.audkenni_taekis, r.tegund, Math.round(+r.upphaed), r.teya_stada].join('|');

function lesaCsv(texti, skra) {
  const l = String(texti || '').replace(/^﻿/, '').split(/\r?\n/).filter((x) => x.trim());
  if (!l.length) return { villa: 'Skráin er tóm' };
  const h = reitir(l[0]).map((x) => x.trim()), d = HAUS.map((n) => h.indexOf(n));
  if (d.some((i) => i < 0)) return { villa: 'Þetta er ekki „Færsluskýrsla“ frá Teya (CSV). Dálka vantar: ' + HAUS.filter((n, i) => d[i] < 0).join(', ') };
  const faerslur = [], lyklar = new Set();
  for (let i = 1; i < l.length; i++) {
    const v = reitir(l[i]), g = d.map((j) => String(v[j] == null ? '' : v[j]).trim());
    const [tegund, dags, timi, samningur, mati, posi, taeki, stada, upph] = g;
    if (!/^(PAYMENT|REFUND)$/.test(tegund) || !/^\d{4}-\d{2}-\d{2}$/.test(dags) || !/^\d{2}:\d{2}:\d{2}$/.test(timi) || !/^\d+$/.test(upph)) return { villa: 'Lína ' + (i + 1) + ' er á óþekktu sniði. Ekkert var lesið inn.' };
    if (!/slökkvitæki/i.test(samningur)) return { villa: 'Lína ' + (i + 1) + ' tilheyrir öðrum samningi en Slökkvitækjum. Ekkert var lesið inn.' };
    const r = { tegund, faersludagur: dags, timi, heiti_samnings: samningur, greidslumati: mati, nafn_posa: posi || null, audkenni_taekis: taeki, teya_stada: stada, upphaed: +upph, skra: skra || null, raw: { lina: l[i] } };
    r.dedupe_key = lykill(r);
    if (lyklar.has(r.dedupe_key)) continue;
    lyklar.add(r.dedupe_key); faerslur.push(r);
  }
  if (!faerslur.length) return { villa: 'Engar færslur í skránni' };
  return { faerslur };
}

const samthykkt = (t) => t.teya_stada === 'SAMÞYKKT';
const merkt = (t) => (t.tegund === 'REFUND' ? -1 : 1) * +t.upphaed;
const timiT = (t) => Date.parse(t.faersludagur + 'T' + String(t.timi).slice(0, 8) + 'Z');   // Ísland = UTC
const timiS = (s) => Date.parse(s.paid_at || s.created_at);
const mati = (s) => String(s.paid_method || s.greitt_med || '').toLowerCase().trim();
const kortasala = (s) => s.status === 'final' && mati(s) === 'kort' && Math.round(+s.samtals) !== 0;
const KLST = 3600000, DAGUR = 86400000;
const bil = (ms) => (ms < 90 * 60000 ? Math.round(ms / 60000) + ' mín.' : ms < 2 * DAGUR ? Math.round(ms / KLST) + ' klst.' : Math.round(ms / DAGUR) + ' daga');
const kr = (n) => Math.round(n).toLocaleString('de-DE') + ' kr.';

/* Pörun 1:1. Staðfestar og hunsaðar færslur eru ákvörðun notanda og eru ekki hreyfðar.
 * Skilar Map(teya.id → { stada:'parad'|'tillaga', sala, nota }). */
function para(teya, solur) {
  const nidur = new Map(), notud = new Set();
  teya.forEach((t) => { if (t.stada === 'stadfest' && t.matched_sala_id) notud.add(String(t.matched_sala_id)); });
  const opnar = teya.filter((t) => samthykkt(t) && t.stada !== 'stadfest' && t.stada !== 'hunsad');
  const kort = solur.filter(kortasala), adrar = solur.filter((s) => s.status === 'final' && mati(s) !== 'kort' && Math.round(+s.samtals) !== 0);
  const umferd = (listi, passar, max, stada, nota) => {
    const por = [];
    for (const t of opnar) {
      if (nidur.has(t.id)) continue;
      for (const s of listi) {
        if (notud.has(String(s.id))) continue;
        const dt = Math.abs(timiS(s) - timiT(t));
        if (dt <= max && passar(t, s)) por.push({ t, s, dt });
      }
    }
    por.sort((a, b) => a.dt - b.dt || a.t.id.localeCompare(b.t.id));
    for (const p of por) {
      if (nidur.has(p.t.id) || notud.has(String(p.s.id))) continue;
      nidur.set(p.t.id, { stada, sala: p.s, nota: nota(p.t, p.s, p.dt) }); notud.add(String(p.s.id));
    }
  };
  const sama = (t, s) => Math.abs(merkt(t) - +s.samtals) <= 1;
  umferd(kort, sama, 3 * KLST, 'parad', (t, s, dt) => 'sama upphæð, ' + bil(dt) + ' á milli');
  umferd(kort, sama, 4 * DAGUR, 'tillaga', (t, s, dt) => 'sama upphæð en ' + bil(dt) + ' á milli');
  umferd(adrar, sama, 3 * KLST, 'tillaga', (t, s, dt) => 'salan er skráð „' + (mati(s) || 'óskráð') + '“, ekki kort (' + bil(dt) + ' á milli)');
  umferd(kort, (t, s) => Math.sign(merkt(t)) === Math.sign(+s.samtals), 20 * 60000, 'tillaga', (t, s, dt) => 'önnur upphæð: posinn ' + kr(merkt(t)) + ', salan ' + kr(+s.samtals) + ' (' + bil(dt) + ' á milli)');
  return nidur;
}

/* Raðirnar sem þarf að skrifa aftur eftir nýja pörun (aðeins þær sem breytast). */
function breytingar(teya, solur) {
  const p = para(teya, solur), ut = [];
  for (const t of teya) {
    if (t.stada === 'stadfest' || t.stada === 'hunsad') continue;
    const x = p.get(t.id);
    const ny = { stada: x ? x.stada : 'nytt', matched_sala_id: x ? String(x.sala.id) : null, matched_ref: x ? x.sala.num || null : null, nota: x ? x.nota : null };
    if (Object.keys(ny).some((k) => (t[k] || null) !== ny[k])) ut.push(Object.assign({}, t, ny, { updated_at: new Date().toISOString() }));
  }
  return ut;
}

/* Samantekt fyrir skjáinn. Sölur eru aðeins bornar saman innan tímabilsins sem posagögnin ná yfir, og posafærslur
 * aðeins frá fyrstu kortasölu kerfisins (eldri færslur eiga sér enga sölu að finna). */
function yfirlit(teya, solur) {
  const kort = solur.filter(kortasala);
  const dagur = (ms) => new Date(ms).toISOString().slice(0, 10);
  const posiFra = teya.reduce((m, t) => (!m || t.faersludagur < m ? t.faersludagur : m), null);
  const posiTil = teya.reduce((m, t) => (!m || t.faersludagur > m ? t.faersludagur : m), null);
  const kerfiFra = kort.reduce((m, s) => { const d = dagur(timiS(s)); return !m || d < m ? d : m; }, null);
  const notud = new Set(teya.filter((t) => (t.stada === 'parad' || t.stada === 'stadfest') && t.matched_sala_id).map((t) => String(t.matched_sala_id)));
  const iBili = (s) => { const d = dagur(timiS(s)); return !!posiFra && d >= posiFra && d <= posiTil; };
  const solurAn = kort.filter((s) => iBili(s) && !notud.has(String(s.id))).sort((a, b) => timiS(b) - timiS(a));
  const manudir = {};
  const m = (k) => manudir[k] || (manudir[k] = { man: k, posi: 0, posi_n: 0, kerfi: 0, kerfi_n: 0, stadfest: 0, an_solu: 0 });
  for (const t of teya.filter(samthykkt)) {
    const x = m(t.faersludagur.slice(0, 7)); x.posi += merkt(t); x.posi_n++;
    if (t.stada === 'parad' || t.stada === 'stadfest') x.stadfest += merkt(t);
    else if (kerfiFra && t.faersludagur >= kerfiFra) x.an_solu += merkt(t);
  }
  for (const s of kort.filter(iBili)) { const x = m(dagur(timiS(s)).slice(0, 7)); x.kerfi += +s.samtals; x.kerfi_n++; }
  return { posiFra, posiTil, kerfiFra, solur_an: solurAn, manudir: Object.values(manudir).sort((a, b) => a.man.localeCompare(b.man)) };
}

module.exports = { lesaCsv, lykill, para, breytingar, yfirlit, kortasala, merkt, samthykkt };
