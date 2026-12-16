/* vidbot-regla.js — EIN regla um viðbótartíma á samreikningi (16.12.2026, Agnar: „Ef bætist við þá á að vera hægt að
   sameina það inn líka"). Lesendur: index.html (Kröfu yfirlit, window.BhVidbot), netlify/functions/invoice-drafts.js og
   drog-timar.js (require). UMD eins og js/tima-flokkar.js. Hækka ?v= í index.html við breytingu.

   Viðbótartímar = Tímaveru-tímar verkstaðar í mánuði sem er á samreikningi og ekkert drag hefur tekið:
     - mánuður sem rann inn í samreikning (status merged), eða samreikningsmánuðurinn sjálfur (merged_from);
     - óhreyfðum samreikningi er bætt við; sé hann farinn (Payday, bókun, reikningsfærður, fast verð) er honum ALDREI
       breytt og viðbótin fer í nýtt ósent drag „<verkstaður> · viðbót" (source vidbot). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BhVidbot = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MIN_KLST = 0.5;   // sami þröskuldur og „Tími eftir" í Kröfu yfirliti
  const RE = / · viðbót(?: \d+)?$/;
  const MANUDIR = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  const num = (v) => Number(v) || 0;
  const r2 = (n) => Math.round(n * 100) / 100;

  const nafn = (ws, n) => ws + ' · viðbót' + (n > 1 ? ' ' + n : '');
  const grunnur = (heiti) => (RE.test(String(heiti || '')) ? String(heiti).replace(RE, '') : null);
  const erSamreikningur = (d) => !!d && Array.isArray(d.merged_from) && d.merged_from.length > 0;
  const aSamreikningi = (d) => !!d && (String(d.status || '') === 'merged' || erSamreikningur(d));
  const klst = (d) => num(d.hours_dagvinna) + num(d.hours_eftirvinna);
  // Eigin tímar mánaðarins í röðinni: samreikningur ber líka tíma mánaðanna sem runnu inn í hann.
  const eiginKlst = (d) => r2(klst(d) - (d.merged_from || []).reduce((a, x) => a + num(x && x.hours), 0));
  const vidmid = (d) => (d.timavera_klst_vid_vistun == null || d.timavera_klst_vid_vistun === '' ? null : Number(d.timavera_klst_vid_vistun));
  const vidbotardrog = (drog, ws, manudur) =>
    (drog || []).filter((d) => d.work_month === manudur && grunnur(d.worksite_name) === ws && String(d.status || '') !== 'void');

  /* Klst mánaðarins sem eru þegar teknar: röðin sjálf (það hærra af eigin tímum og Tímaveru við vistun) + viðbótardrögin.
   * Viðmið viðbótardraganna (Tímavera þegar þau urðu til) heldur þótt tímunum í þeim sé breytt í höndunum. */
  function talid(drog, rod) {
    const vb = vidbotardrog(drog, rod.worksite_name, rod.work_month);
    const grunn = Math.max(eiginKlst(rod), vidmid(rod) || 0) + vb.reduce((a, d) => a + eiginKlst(d), 0);
    return r2(Math.max(grunn, ...vb.map((d) => vidmid(d) || 0)));
  }

  // Keðjan frá mánuðinum upp í samreikninginn: [mánaðarröðin, …, samreikningurinn] (eftir merged_into).
  function kedja(drog, ws, manudur) {
    const finna = (m) => (drog || []).find((d) => d.worksite_name === ws && d.work_month === m);
    const ut = [], sed = new Set();
    for (let r = finna(manudur); r && !sed.has(r.work_month); r = r.merged_into ? finna(r.merged_into) : null) { ut.push(r); sed.add(r.work_month); }
    return ut;
  }
  const manudirSamr = (s) => [...new Set([...(s.merged_from || []).map((x) => x.work_month), s.work_month])].sort();
  // Allir mánuðir sem samreikningurinn ber, líka þeir sem runnu fyrst inn í undir-samreikning.
  function allirManudir(drog, s) {
    const finna = (m) => (drog || []).find((d) => d.worksite_name === s.worksite_name && d.work_month === m);
    const ut = new Set(), bid = [s];
    while (bid.length) {
      const r = bid.pop();
      if (ut.has(r.work_month)) continue;
      ut.add(r.work_month);
      for (const x of r.merged_from || []) bid.push(finna(x.work_month) || { work_month: x.work_month });
    }
    return [...ut].sort();
  }

  /* Nýir tímar per mánuð samreikningsins: Tímavera mánaðarins − það sem hann hefur tekið, en SAMANLAGT aldrei meira en
   * Tímavera ALLRA mánaða samreikningsins − klst hans og viðbótardraga hans. Tímar færast milli mánaða innan
   * samreiknings (allt tímabilið sótt á hann og vistað), og mánaðarsamanburðurinn einn rukkaði þá aftur.
   * tv(mánuður) → { total, net }. Þakinu er úthlutað nýjasta mánuði fyrst. */
  function nyirTimar(drog, samr, tv) {
    const ws = samr.worksite_name, manudir = allirManudir(drog, samr), T = (m) => tv(m) || {};
    const tekid = klst(samr) + manudir.reduce((a, m) => a + vidbotardrog(drog, ws, m).reduce((b, d) => b + eiginKlst(d), 0), 0);
    let thak = r2(Math.max(0, manudir.reduce((a, m) => a + num(T(m).net), 0) - tekid));
    const ut = {};
    for (const m of manudir.slice().reverse()) {
      const rod = (drog || []).find((d) => d.worksite_name === ws && d.work_month === m);
      const per = rod ? r2(num(vidmid(rod) == null ? T(m).net : T(m).total) - talid(drog, rod)) : 0;
      ut[m] = r2(Math.max(0, Math.min(per, thak)));
      if (ut[m] >= MIN_KLST) thak = r2(thak - ut[m]);
    }
    return ut;
  }
  const manadaHeiti = (manudir) => {
    const h = manudir.map((m) => MANUDIR[Number(String(m).slice(5)) - 1] || m);
    return (h.length > 1 ? h.slice(0, -1).join(', ') + ' og ' + h[h.length - 1] : h[0] || '') + ' ' + String(manudir[manudir.length - 1] || '').slice(0, 4);
  };

  /* Af hverju má EKKI breyta þessu dragi — null = má. merki = krofur_yfirlit_meta-röðin (draftinv|ws|mánuður),
   * tengdur = Kröfu yfirlit hefur parað dragið við Payday-reikning. Svarið klárar setninguna „Samreikningurinn er …". */
  function laest(d, merki, tengdur) {
    if (!d) return 'ekki til';
    const st = String(d.status || 'draft'), m = merki || {};
    if (d.payday_invoice_id != null || tengdur) return 'kominn í Payday';
    if (st === 'invoiced' || st === 'sent') return 'reikningsfærður';
    if (m.done) return 'merktur „Krafa send"';
    if (m.sent) return 'sendur í bókun';
    if (m.paid) return 'merktur greiddur';
    if (st !== 'draft' && st !== 'overdue') return 'í stöðunni „' + st + '"';
    if (num(d.fixed_total) > 0) return 'með samið fast verð';
    return null;
  }

  /* Áætlunin um viðbót eins mánaðar — hreint fall, ekkert lesið og ekkert skrifað (test/vidbot-sameining.test.js).
   *   drog: invoice_drafts verkstaðarins og viðbótardrög hans · tv: { 'ÁÁÁÁ-MM': { total, net, ev } } allir mánuðir samreikningsins
   *   pg: Verðskrárröðin · merki(d) → meta-röð dragsins · tengdur(d) → Payday-pörun · dagar: raðaðar dagsetningar mánaðarins
   * Skilar mode 'inn' (bætist í samreikninginn) | 'nytt' (nýtt/opið viðbótardrag) | 'ekkert', ásamt breytingar/ny. */
  function aetlun({ ws, manudur, drog, tv, pg, merki, tengdur, dagar }) {
    const P = pg || {}, M = merki || (() => null), T = tengdur || (() => false);
    const kd = kedja(drog, ws, manudur);
    const rod = kd[0], samr = kd[kd.length - 1];
    if (!aSamreikningi(rod)) return { mode: 'ekkert', nyir_klst: 0, astaeda: 'Mánuðurinn er ekki á samreikningi.' };
    const nyir = nyirTimar(drog, samr, (m) => tv[m])[manudur] || 0;
    const tvM = tv[manudur] || {};
    if (!(nyir >= MIN_KLST)) return { mode: 'ekkert', nyir_klst: Math.max(0, nyir), astaeda: 'Engir nýir tímar — þeir eru þegar taldir.' };

    // Yfirvinna aðeins ef samningsbundin eða samreikningurinn ber hana þegar (sama regla og drog-timar).
    const eiginEv = num(rod.hours_eftirvinna) - (drog || []).filter((d) => d.worksite_name === ws && d.merged_into === manudur).reduce((a, d) => a + num(d.hours_eftirvinna), 0);
    const medYfirvinnu = P.yfirvinna_samningur === true || num(samr.hours_eftirvinna) > 0;
    const ev = medYfirvinnu ? r2(Math.max(0, Math.min(nyir, num(tvM.ev) - eiginEv))) : 0;
    const dv = r2(nyir - ev);
    const dvR = num(samr.rate_dagvinna) || num(P.dagvinna_rate) || 9951;
    const evR = num(samr.rate_eftirvinna) || num(P.eftirvinna_rate) || 14927;
    const sma = num(samr.smahlutagjald) > 0 ? Math.round((P.smahlutagjald_per_h == null ? 137 : num(P.smahlutagjald_per_h)) * nyir) : 0;
    const disc = Math.max(0, Math.min(100, num(samr.discount_pct)));
    const net = Math.round((dv * dvR + ev * evR + sma) * (1 - disc / 100));
    const vskF = num(samr.net_an_vsk) > 0 ? num(samr.vsk_amount) / num(samr.net_an_vsk) : (num(P.vsk_pct) || 24) / 100;
    const vsk = Math.round(net * vskF);
    const baeta = (d) => {
      const n = Math.round(num(d.net_an_vsk) + net), v = Math.round(n * vskF);
      return { hours_dagvinna: r2(num(d.hours_dagvinna) + dv), hours_eftirvinna: r2(num(d.hours_eftirvinna) + ev),
        smahlutagjald: num(d.smahlutagjald) + sma, net_an_vsk: n, vsk_amount: v, total_m_vsk: n + v };
    };
    // Tímaskýrslan nær yfir period_from–period_to: nýjar færslur utan tímabilsins mega ekki detta út af henni.
    const timabil = (d) => {
      const p = {}, fyrst = (dagar || [])[0], sidast = (dagar || [])[(dagar || []).length - 1];
      if (d.period_from && fyrst && fyrst < String(d.period_from).slice(0, 10)) p.period_from = fyrst;
      if (d.period_to && sidast && sidast > String(d.period_to).slice(0, 10)) p.period_to = sidast;
      return p;
    };

    const lock = laest(samr, M(samr), T(samr));
    const manudir = manudirSamr(samr);
    const ut = {
      mode: lock ? 'nytt' : 'inn', astaeda: lock, manudur, nyir_klst: nyir, dv, ev, taxti: dvR, taxti_ev: evR, smahlutir: sma,
      vidbot_m_vsk: net + vsk, afslattur_pct: disc, falinn: !!(M(samr) || {}).hidden, stadfest: !!(M(samr) || {}).confirmed,
      samreikningur: { work_month: samr.work_month, manudir, total: num(samr.total_m_vsk) },
      breytingar: [], ny: null,
    };

    if (!lock) {
      ut.breytingar = kd.map((d, i) => {
        const eftir = baeta(d);
        if (i === 0) {
          eftir.timavera_klst_vid_vistun = num(tvM.total);
          // Viðbót í samreikningsmánuðinum sjálfum fer líka í myndina sem „Aftengja" endurheimtir.
          if (erSamreikningur(d) && d.merge_snapshot) eftir.merge_snapshot = Object.assign({}, d.merge_snapshot, baeta(d.merge_snapshot));
        } else {
          eftir.merged_from = d.merged_from.map((x) => (x.work_month !== kd[i - 1].work_month ? x : Object.assign({}, x,
            { hours: r2(num(x.hours) + nyir), net_an_vsk: num(x.net_an_vsk) + net, total_m_vsk: num(x.total_m_vsk) + net + vsk })));
        }
        if (i === kd.length - 1) Object.assign(eftir, timabil(d));
        return { rod: d, eftir };
      });
      const top = ut.breytingar[ut.breytingar.length - 1];
      ut.drag = { worksite_name: ws, work_month: samr.work_month, total_adur: num(samr.total_m_vsk), total_eftir: top.eftir.total_m_vsk, nytt: false };
      ut.vidbot_m_vsk = top.eftir.total_m_vsk - num(samr.total_m_vsk);
      return ut;
    }

    const vb = vidbotardrog(drog, ws, manudur);
    const opid = vb.find((d) => !laest(d, M(d), T(d)));
    if (opid) {
      const eftir = Object.assign(baeta(opid), { timavera_klst_vid_vistun: num(tvM.total) });
      ut.breytingar = [{ rod: opid, eftir }];
      ut.drag = { worksite_name: opid.worksite_name, work_month: manudur, total_adur: num(opid.total_m_vsk), total_eftir: eftir.total_m_vsk, nytt: false };
      return ut;
    }
    let n = 1;
    while ((drog || []).some((d) => d.worksite_name === nafn(ws, n) && d.work_month === manudur)) n++;
    ut.ny = {
      worksite_name: nafn(ws, n), work_month: manudur, source: 'vidbot', status: 'draft',
      customer_name: samr.customer_name || null, kennitala: samr.kennitala || null, heimilisfang: samr.heimilisfang || null,
      netfang: samr.netfang || null, tilvisun: samr.tilvisun || null,
      hours_dagvinna: dv, hours_eftirvinna: ev, rate_dagvinna: dvR, rate_eftirvinna: evR,
      akstur_km: 0, akstur_ferdir: 0, akstur_gjald: 0, smahlutagjald: sma, stadfesting: 0, materials_jsonb: [], materials_total: 0,
      discount_pct: disc, net_an_vsk: net, vsk_amount: vsk, total_m_vsk: net + vsk, timavera_klst_vid_vistun: num(tvM.total),
      notes: 'Viðbót við reikning fyrir ' + manadaHeiti(manudir) + ': vinna sem var skráð eftir að hann var gerður.',
    };
    ut.drag = { worksite_name: ut.ny.worksite_name, work_month: manudur, total_adur: 0, total_eftir: net + vsk, nytt: true };
    return ut;
  }

  return { MIN_KLST, nafn, grunnur, erSamreikningur, aSamreikningi, eiginKlst, vidbotardrog, talid, kedja, manudirSamr, allirManudir, nyirTimar, manadaHeiti, laest, aetlun };
});
