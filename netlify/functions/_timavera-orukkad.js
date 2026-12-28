// _timavera-orukkad.js — „Gangurinn“: hrá Tímavera (timavera_hratt) borin saman við drög og reikninga, per verk og mánuð.
// Agnar 17.12.2026: „búa til analyser úr hráu Tímaveru-innsoginu fyrir allt 2026 og sjá hvort eitthvað sé órukkað“.
//
// HREIN föll (engin netköll) — verkkaupar.js sækir gögnin og kallar á greina(); prófað í test/timavera-orukkad.test.js.
// Aðeins MÆLT: hver tala kemur úr gögnunum, engar ágiskanir um ástæður (athugasemdir lýsa því sem sést).
//
// Hugtök (klst, per verk og mánuð; rukkad+drog+samreiknad+orukkad+igangi = klst):
//   rukkad     — á drögum sem eru á sendum Payday-reikningi (status invoiced, payday_invoice_id, eða sjálfvirk tenging)
//   drog       — á ósendum drögum
//   samreiknad — mánuður sem samreikningur (merged_from) eða síðari mánuður með umfram-tíma tók með
//   orukkad    — unnið en hvorki á drögum né reikningi
//   igangi     — núverandi mánuður sem enn má bæta við
//   umfram     — rukkað meira en Tímavera ársins sýnir í mánuðinum (ekki hluti af klst)
// Drög bera tíma í hours_dagvinna+hours_eftirvinna og sá reitur er ekki alltaf réttur (0 á reikningsfærðum drögum, uppblásinn á
// gömlum) — því er VIRÐIÐ borið saman líka: rukkað virði (reikningar/drög án vsk) á móti klst × taxta. Vanti klst á drög en virðið
// nær virði unninna tíma (fast verð o.fl.) er úrskurðurinn „thar_athugun“, aldrei „orukkad“.

'use strict';
const TF = require('../../js/tima-flokkar.js');
const K = require('./_krofu-flokkun');

const MAN = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
const manNafn = (m) => MAN[Number(String(m).slice(5, 7)) - 1] || String(m);
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const punktar = (s) => String(s).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const isl = (n) => { const t = r1(n).toFixed(1); const [a, b] = t.split('.'); return punktar(a) + (b === '0' ? '' : ',' + b); };
const krona = (n) => punktar(String(Math.round(Number(n) || 0)));
const ANNAD = ['fastur', 'veikindi', 'yfirbygging', 'slokkvitaeki'];
const RODUN = { orukkad: 0, thar_athugun: 1, igangi: 2, i_drogum: 3, allt_rukkad: 4 };

function erReikningsfaert(d, notadirDrog, tengdarLykl) {
  return String(d.status || '') === 'invoiced' || d.payday_invoice_id != null
    || (notadirDrog && notadirDrog.has(d)) || (tengdarLykl && tengdarLykl.has(K.draftKey(d)));
}
const drogTimar = (d) => (Number(d.hours_dagvinna) || 0) + (Number(d.hours_eftirvinna) || 0);
// Sleppt drög sem athugasemd segir vera rukkuð á tilteknum reikningi („sleppt. Janúartímar stemma í fylgiskjali R-362 (PAID …)“,
// „tvítak af drögum 121 … reikningsfært R-291. Ekki rukkað aftur“) — yfirferð 16.–17.12.2026. Skilar reikningsnúmerinu eða null.
function dekktAfNotu(notes) {
  const s = String(notes || '');
  const m = s.match(/R-\d{3,}/);
  return m && /(rukk|reikningsfært|stemm|innan tíma|PAID|greitt)/i.test(s) ? m[0] : null;
}
// Launavirði reikningsfærðra draga án efnis, aksturs og gjalda (kr án vsk) — svarar til klst á taxta þegar tímareiturinn er rangur.
function launaVirdi(d) {
  const n = (v) => Number(v) || 0;
  return Math.max(0, n(d.net_an_vsk) - n(d.materials_total) - n(d.akstur_gjald) - n(d.smahlutagjald) - n(d.stadfesting));
}

// ÁRAMÓT (24.12.2026): samreikningur getur borið tíma beggja ára (2026-12 sameinaður í 2027-01). Hluti draganna sem tilheyrir árinu:
// { timar, hlutfall } — hlutfallið skiptir líka virði draganna, svo sömu tímar og sama upphæð teljist aldrei bæði árin.
const mfTimar = (d) => (Array.isArray(d.merged_from) ? d.merged_from : []).filter((x) => x && x.work_month).map((x) => ({ m: String(x.work_month), h: Number(x.hours) || 0 }));
function hluturArs(d, ar) {
  const iAri = (m) => String(m || '').startsWith(ar + '-');
  const born = mfTimar(d), utan = born.filter((x) => !iAri(x.m)).reduce((a, x) => a + x.h, 0), inni = born.filter((x) => iAri(x.m)).reduce((a, x) => a + x.h, 0);
  const eigin = Math.max(0, drogTimar(d) - utan - inni), her = iAri(d.work_month);
  const timar = her && !utan ? drogTimar(d) : (her ? eigin : 0) + inni, alls = eigin + utan + inni;
  return { timar, hlutfall: her && !utan ? 1 : alls > 0 ? timar / alls : (her ? 1 : 0) };
}
// Reikningar ársins per verk: reikningur fylgir tímum draganna sem hann varð til úr (dragFyrir: id reiknings → drög), ekki útgáfudeginum;
// án draga ræður útgáfudagurinn. `hlutur` < 1 = reikningurinn nær yfir áramót. Fleiri en ein drög á sama reikningi vega eftir virði.
function reikningarArsins(byWs, ar, dragFyrir) {
  const ut = {};
  for (const ws of Object.keys(byWs || {})) for (const x of byWs[ws]) {
    const dr = (dragFyrir && dragFyrir.get(String(x.id))) || [];
    const vaegi = (d) => Number(d.net_an_vsk) || 1, alls = dr.reduce((a, d) => a + vaegi(d), 0);
    const hlutur = dr.length ? dr.reduce((a, d) => a + vaegi(d) * hluturArs(d, ar).hlutfall, 0) / alls : (String(x.dags || '').startsWith(ar + '-') ? 1 : 0);
    if (hlutur > 0) (ut[ws] = ut[ws] || []).push(Object.assign({}, x, { hlutur }));
  }
  return ut;
}

function greina(o) {
  const ar = Number(o.ar);
  const nuManudur = o.nuManudur || null;
  const aliasMap = o.aliasMap || {}, known = o.known || new Set(), rate = o.rate || {}, kunni = o.kunni || {};
  const byWs = o.byWs || {}, notadirDrog = o.notadirDrog || new Set(), tengdarLykl = o.tengdarLykl || new Set();
  const manudir = Array.from({ length: 12 }, (_, i) => ar + '-' + String(i + 1).padStart(2, '0'));

  // ---- 1. Hrá Tímavera → klst per verk og mánuð ---------------------------------------------------------------------
  const gagnastada = { faerslur: 0, fyrsti_dagur: null, sidasti_dagur: null, opnar: 0, horfnar: 0, sidast_sott: null };
  const annad = { fastur: 0, veikindi: 0, yfirbygging: 0, slokkvitaeki: 0 };
  const verkRaw = new Map();   // ws → { flokkur, m: {mánuður: klst} }
  let klstAlls = 0;
  for (const r of o.rawRows || []) {
    gagnastada.faerslur++;
    const dagur = String(r.dagur || '').slice(0, 10);
    if (dagur) {
      if (!gagnastada.fyrsti_dagur || dagur < gagnastada.fyrsti_dagur) gagnastada.fyrsti_dagur = dagur;
      if (!gagnastada.sidasti_dagur || dagur > gagnastada.sidasti_dagur) gagnastada.sidasti_dagur = dagur;
    }
    if (r.sidast_sed && (!gagnastada.sidast_sott || String(r.sidast_sed) > gagnastada.sidast_sott)) gagnastada.sidast_sott = String(r.sidast_sed);
    if (r.horfin) { gagnastada.horfnar++; continue; }
    if (r.ut == null) { gagnastada.opnar++; continue; }
    const h = Number(r.klst) || 0;
    if (!(h > 0)) continue;
    klstAlls += h;
    const verk = String(r.verk || '').trim();
    const flokkur = TF.flokka(verk, { known, aliasMap });
    if (ANNAD.indexOf(flokkur) >= 0) { annad[flokkur] += h; continue; }
    const ws = aliasMap[verk] || verk || '(ekkert verk)';
    const o2 = verkRaw.get(ws) || { flokkur, m: {} };
    const m = dagur.slice(0, 7);
    o2.m[m] = (o2.m[m] || 0) + h;
    verkRaw.set(ws, o2);
  }

  // ---- 2. Drög ársins per verk (líka móðurdrög á næsta ári sem tóku mánuði þessa árs með) ----------------------------
  const drogBy = new Map();
  for (const d of o.drafts || []) {
    if (!d.worksite_name || !(String(d.work_month || '').startsWith(ar + '-') || mfTimar(d).some((x) => x.m.startsWith(ar + '-')))) continue;
    const ws = aliasMap[d.worksite_name] || d.worksite_name;
    if (!drogBy.has(ws)) drogBy.set(ws, []);
    drogBy.get(ws).push(d);
  }

  // ---- 3. Verk fyrir verk ---------------------------------------------------------------------------------------------
  const verk = [];
  for (const [ws, info] of verkRaw) {
    const dr = drogBy.get(ws) || [];
    const taxti = Number(rate[ws]) > 0 ? Number(rate[ws]) : TF.SJALFGEFINN_TAXTI;
    const cov = {};
    for (const m of manudir) cov[m] = { ruk: 0, dr: 0, sam: 0, sleppt: 0, fjoldi: 0, utanTima: false, afleitt: 0, afleittKr: 0, foreldri: null, skra: null, virdiKlst: 0, virdiKr: 0 };
    let invDrogNet = 0, osentNet = 0, fastVerd = null;
    for (const d of dr) {
      const m = String(d.work_month), c = cov[m], hlutfall = hluturArs(d, ar).hlutfall;
      const st = String(d.status || ''), h = drogTimar(d), net = (Number(d.net_an_vsk) || 0) * hlutfall;
      if (!c) {   // móðurdrög á öðru ári: aðeins mánuðir þessa árs og þeirra hluti af virðinu
        if (st === 'void' || st === 'skipped' || st === 'merged' || d.merged_into) continue;
        const onInv = erReikningsfaert(d, notadirDrog, tengdarLykl);
        if (onInv) invDrogNet += net; else osentNet += net;
        for (const x of mfTimar(d)) { const cm = cov[x.m]; if (!cm) continue; if (onInv) cm.sam += x.h; else cm.dr += x.h; cm.foreldri = m; }
        continue;
      }
      if (Number(d.fixed_total) > 0) fastVerd = Math.max(fastVerd || 0, Number(d.fixed_total));
      if (st === 'void' || st === 'skipped') { c.sleppt += h; c.fjoldi++; if (!c.skra) c.skra = dekktAfNotu(d.notes); continue; }
      if (d.merged_into || st === 'merged') { c.fjoldi++; continue; }   // barn samreiknings: tímarnir eru á móðurdrögunum
      c.fjoldi++;
      const onInv = erReikningsfaert(d, notadirDrog, tengdarLykl);
      const mf = Array.isArray(d.merged_from) ? d.merged_from : [];
      const barnaTimar = mf.reduce((a, x) => a + (Number(x && x.hours) || 0), 0);
      let eigin = Math.max(0, h - barnaTimar);
      if (onInv) {
        // Reikningsfærð drög án tíma (tímareiturinn er 0): virði þeirra á taxta svarar til klst — talið, merkt í athugasemd.
        if (!(h > 0) && net > 0) { const af = net / taxti; eigin = af; c.afleitt += af; c.afleittKr += net; }
        if (!(h > 0)) c.utanTima = true;
        c.ruk += eigin; invDrogNet += net;
        const lv = launaVirdi(d) * hlutfall; c.virdiKr += lv; c.virdiKlst += lv / taxti;
      }
      else { c.dr += eigin; osentNet += net; }
      for (const x of mf) {
        const cm = x && cov[x.work_month]; if (!cm) continue;
        const ch = Number(x.hours) || 0;
        if (onInv) cm.sam += ch; else cm.dr += ch;
        cm.foreldri = m;
      }
    }

    // Mánuður fyrir mánuð, elsti fyrst: umfram í síðari mánuði tekur með sér eldri ótekna tíma (Grímsbær jan+feb → mars).
    const cells = {}, pending = [], tekid = {};
    let umframAlls = 0;
    for (const m of manudir) {
      const r = info.m[m] || 0, c = cov[m];
      const covered = c.ruk + c.sam + c.dr;
      const tol = Math.max(1, 0.03 * r);
      const cell = { klst: r, rukkad: 0, drog: 0, samreiknad: 0, orukkad: 0, igangi: 0, umfram: 0, athugasemd: null };
      let rem = r;
      const t1 = Math.min(rem, c.ruk); cell.rukkad = t1; rem -= t1;
      const t2 = Math.min(rem, c.sam); cell.samreiknad = t2; rem -= t2;
      const t3 = Math.min(rem, c.dr); cell.drog = t3; rem -= t3;
      // Tímar sem eru ekki á drögum en: (a) sleppt drög segja þá rukkaða á tilteknum reikningi, eða (b) launavirði reikningsfærðra draga nær
      // virði unninna tíma (tímareiturinn er rangur, virðið rétt) — talið rukkað, með skýringu í athugasemd.
      if (r > 0 && rem > 0.05 && c.skra) { cell.samreiknad += rem; rem = 0; cell._skra = c.skra; }
      else if (r > 0 && rem > 0.05 && c.virdiKlst >= 0.9 * r) { cell.rukkad += rem; rem = 0; cell._virdi = true; }
      if (r > 0 && rem > 0) {
        if (covered > 0 && rem <= tol) {
          // innan vikmarka: bæta við stærsta hlutann svo mánuðurinn stemmi
          const k = cell.rukkad >= cell.drog && cell.rukkad >= cell.samreiknad ? 'rukkad' : (cell.drog >= cell.samreiknad ? 'drog' : 'samreiknad');
          cell[k] += rem; rem = 0;
        } else pending.push({ m, h: rem, cell });
      }
      const raunCov = covered - c.afleitt;   // umfram telst aðeins úr raunverulegum tímum, ekki afleiddum úr virði
      const yfirRaun = Math.max(0, raunCov - r), yfirVirdi = Math.max(0, c.virdiKlst - r);   // virðisumframið (t.d. fast verð) tekur líka með eldri mánuði en telst ekki „umfram tímar“
      if (Math.max(yfirRaun, yfirVirdi) > tol) {
        let s = Math.max(yfirRaun, yfirVirdi);
        while (s > 0.05 && pending.length) {
          const p = pending[0], take = Math.min(s, p.h);
          p.cell.samreiknad += take; p.h -= take; s -= take;
          (tekid[m] = tekid[m] || []).push({ m: p.m, h: take });
          if (p.h <= 0.05) pending.shift();
        }
        const afgangur = yfirRaun > tol ? Math.min(s, yfirRaun) : 0;
        cell.umfram = afgangur; umframAlls += afgangur;
      }
      cell._cov = c;
      cells[m] = cell;
    }
    for (const p of pending) {
      if (p.h <= 0.05) continue;
      if (nuManudur && p.m === nuManudur) p.cell.igangi += p.h; else p.cell.orukkad += p.h;
    }

    // Athugasemdir (mæld atriði)
    const athugasemdir = [];
    const mansDagar = {};
    const out = {};
    for (const m of manudir) {
      const cell = cells[m], c = cell._cov;
      delete cell._cov;
      const nt = [];
      if ((cell.orukkad > 0.05 || cell.igangi > 0.05) && !c.fjoldi) nt.push(cell.igangi > 0.05 ? 'Engin drög til enn.' : 'Engin drög til fyrir mánuðinn.');
      if (cell._skra) nt.push('Drög mánaðarins eru merkt „sleppt“ og athugasemd á þeim segir tímana rukkaða á reikningi ' + cell._skra + '.');
      else if (c.sleppt > 0 || (cell.klst > 0 && dr.some((d) => d.work_month === m && ['skipped', 'void'].indexOf(String(d.status)) >= 0))) nt.push('Drög mánaðarins eru merkt „sleppt“.');
      if (cell._virdi) nt.push('Reikningsfærð drög: launavirði þeirra (' + krona(c.virdiKr) + ' kr án vsk) svarar til ' + isl(c.virdiKlst) + ' klst á taxta, tímareiturinn sýnir færri.');
      delete cell._skra; delete cell._virdi;
      if (c.utanTima) nt.push(c.afleitt > 0 ? 'Drög reikningsfærð án tíma; virði þeirra (' + krona(c.afleittKr) + ' kr án vsk, getur innifalið efni) svarar til ' + isl(c.afleitt) + ' klst á taxta.' : 'Drög merkt reikningsfærð en tímareitur þeirra er 0.');
      if (c.foreldri && cell.samreiknad > 0.05) nt.push('Tekið með í samreikningi fyrir ' + manNafn(c.foreldri) + (c.foreldri.startsWith(ar + '-') ? '' : ' ' + c.foreldri.slice(0, 4)) + '.');
      if (cell.umfram > 0.05) nt.push('Rukkað er ' + isl(cell.umfram) + ' klst meira en Tímavera ' + ar + ' sýnir í mánuðinum.');
      if (tekid[m] && tekid[m].length) nt.push('Tók með ' + tekid[m].map((x) => manNafn(x.m)).join(' og ') + ' (' + isl(tekid[m].reduce((a, x) => a + x.h, 0)) + ' klst).');
      for (const k of ['klst', 'rukkad', 'drog', 'samreiknad', 'orukkad', 'igangi', 'umfram']) cell[k] = r1(cell[k]);
      cell.athugasemd = nt.length ? nt.join(' ') : null;
      const eit = ['rukkad', 'drog', 'samreiknad', 'orukkad', 'igangi'].filter((k) => cell[k] > 0.05);
      cell.stada = cell.orukkad > 0.05 ? 'orukkad'
        : cell.igangi > 0.05 ? 'igangi'
          : eit.length === 1 ? eit[0]
            : (eit.length === 2 && eit.indexOf('samreiknad') >= 0 && eit.indexOf('rukkad') >= 0) ? 'rukkad'
              : 'blanda';
      if (cell.klst > 0) out[m] = cell;
      if (cell.orukkad > 0.05) athugasemdir.push(manNafn(m) + ': ' + isl(cell.orukkad) + ' klst eru hvorki á drögum né reikningi.' + (cell.athugasemd ? ' ' + cell.athugasemd : ''));
      else if (cell.igangi > 0.05) athugasemdir.push(manNafn(m) + ' er í gangi: ' + isl(cell.igangi) + ' klst eru ekki á drögum enn.' + (cell.athugasemd && /Engin drög til enn/.test(cell.athugasemd) ? ' Engin drög til.' : ''));
      if (cell.umfram > 0.05 && cell.klst > 0) mansDagar[m] = cell.umfram;
    }
    for (const m of Object.keys(tekid)) {
      athugasemdir.push(tekid[m].map((x) => manNafn(x.m)).join(' og ') + ' tekin með í reikningi fyrir ' + manNafn(m) + ' (' + isl(tekid[m].reduce((a, x) => a + x.h, 0)) + ' klst).');
    }
    for (const m of Object.keys(mansDagar)) athugasemdir.push('Rukkað er ' + isl(mansDagar[m]) + ' klst meira en Tímavera ' + ar + ' sýnir í ' + manNafn(m) + '.');

    const sum = (k) => r1(Object.values(out).reduce((a, x) => a + x[k], 0));
    const klst = sum('klst'), rukkad = sum('rukkad'), drog = sum('drog'), samreiknad = sum('samreiknad'), orukkad = sum('orukkad'), igangi = sum('igangi');
    const unnidNet = Math.round(klst * taxti);
    const rein = byWs[ws] || [];
    const invNet = Math.round(rein.reduce((a, x) => a + (Number(x.upphaed) || 0) * (x.hlutur == null ? 1 : x.hlutur), 0) / 1.24);
    const rukkadNet = Math.max(invNet, Math.round(invDrogNet));
    const drogNet = Math.round(osentNet);
    const hlutfall = unnidNet > 0 ? Math.round(((rukkadNet + drogNet) / unnidNet) * 100) / 100 : null;
    const virdiNaer = hlutfall != null && hlutfall >= 0.9;
    const totTol = Math.max(1, 0.02 * klst);
    let urskurdur;
    if (orukkad > totTol) urskurdur = virdiNaer ? 'thar_athugun' : 'orukkad';
    else if (igangi > totTol) urskurdur = 'igangi';
    else if (drog > 0.5) urskurdur = 'i_drogum';
    else urskurdur = 'allt_rukkad';
    if (urskurdur === 'thar_athugun') athugasemdir.push('Tímar vantar á drög (' + isl(orukkad) + ' klst) en rukkað virði er ' + Math.round(hlutfall * 100) + ' % af virði unninna tíma (' + krona(rukkadNet + drogNet) + ' af ' + krona(unnidNet) + ' kr án vsk). Reikningar geta innifalið efni og eldri tíma, svo þetta staðfestir ekki að tímarnir séu rukkaðir.');
    if (urskurdur === 'orukkad' && hlutfall != null) athugasemdir.push('Rukkað og í drögum samtals ' + krona(rukkadNet + drogNet) + ' kr án vsk á móti ' + krona(unnidNet) + ' kr virði unninna tíma (' + Math.round(hlutfall * 100) + ' %).');
    if (fastVerd) athugasemdir.push('Föst upphæð er á drögum: ' + krona(fastVerd) + ' kr.');

    verk.push({
      verk: ws, kunni: kunni[ws] || null, flokkur: info.flokkur, taxti, urskurdur,
      klst, rukkad, drog, samreiknad, orukkad, igangi, umfram: r1(umframAlls),
      virdi: { unnid_net: unnidNet, rukkad_net: rukkadNet, drog_net: drogNet, hlutfall },
      fast_verd: fastVerd,
      reikningar: rein.map((x) => ({ nr: x.nr, dags: x.dags, upphaed: x.upphaed, greitt: !!x.greitt, hlutur: x.hlutur == null ? 1 : Math.round(x.hlutur * 1000) / 1000 })),
      manudir: out, athugasemdir,
    });
  }
  verk.sort((a, b) => (RODUN[a.urskurdur] - RODUN[b.urskurdur]) || (b.orukkad - a.orukkad) || (b.klst - a.klst));

  // ---- 4. Heild ---------------------------------------------------------------------------------------------------
  const S = (f) => verk.reduce((a, x) => a + f(x), 0);
  const heild = {
    klst_alls: r1(klstAlls), klst_reikningshaeft: r1(S((x) => x.klst)),
    klst_annad: { fastur: r1(annad.fastur), veikindi: r1(annad.veikindi), yfirbygging: r1(annad.yfirbygging), slokkvitaeki: r1(annad.slokkvitaeki) },
    rukkad: r1(S((x) => x.rukkad)), drog: r1(S((x) => x.drog)), samreiknad: r1(S((x) => x.samreiknad)),
    orukkad: r1(S((x) => x.orukkad)), igangi: r1(S((x) => x.igangi)), umfram: r1(S((x) => x.umfram)),
    virdi_unnid_net: S((x) => x.virdi.unnid_net), virdi_rukkad_net: S((x) => x.virdi.rukkad_net), virdi_drog_net: S((x) => x.virdi.drog_net),
    virdi_orukkad_net: Math.round(S((x) => (x.urskurdur === 'orukkad' ? x.orukkad * x.taxti : 0))),
    virdi_athugun_net: Math.round(S((x) => (x.urskurdur === 'thar_athugun' ? x.orukkad * x.taxti : 0))),
    verk_n: verk.length, verk_orukkad_n: verk.filter((x) => x.urskurdur === 'orukkad').length,
    verk_athugun_n: verk.filter((x) => x.urskurdur === 'thar_athugun').length,
  };
  const manudirSamtals = manudir.map((m) => {
    const t = { manudur: m, klst: 0, rukkad: 0, drog: 0, samreiknad: 0, orukkad: 0, igangi: 0 };
    for (const x of verk) { const c = x.manudir[m]; if (!c) continue; for (const k of Object.keys(t)) if (k !== 'manudur') t[k] += c[k]; }
    for (const k of Object.keys(t)) if (k !== 'manudur') t[k] = r1(t[k]);
    return t;
  });
  return {
    ar, nu_manudur: nuManudur, manudir, gagnastada, heild, manudir_samtals: manudirSamtals, verk,
    annad: ANNAD.map((k) => ({ flokkur: k, heiti: TF.HEITI[k], klst: r1(annad[k]) })),
  };
}

module.exports = { greina, erReikningsfaert, manNafn, hluturArs, reikningarArsins };
