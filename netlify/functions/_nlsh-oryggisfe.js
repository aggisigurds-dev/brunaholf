// _nlsh-oryggisfe.js — NLSH: uppsafnað öryggisfé sem verktakinn heldur eftir.
//
//   Haldið eftir í mánuði = uppgjör mánaðarins (sendur, frosinn efnislisti: summa upphaed_man)
//                           − það sem var rukkað fyrir mánuðinn í Payday (m. vsk).
//
// Pörun mánaðar við reikning, í þessari röð — engin upphæð er slegin inn:
//   1. drög mánaðarins hanga á reikningnum (invoice_drafts.payday_invoice_id),
//   2. reglurnar úr Kröfu yfirliti (_krofu-flokkun.sjalfvirkTenging: upp á krónu á 100 %, 95 % eða 90 %,
//      eða endurgerður reikningur eftir kredit) á upphæð uppgjörsins,
//   3. sömu reglur á upphæð draga mánaðarins (reikningurinn var gerður af drögunum).
// Mánuður sem parast ekki er ÓMÆLDUR (haldid = null) og telst hvorki sem 0 né inn í samtöluna.
'use strict';
const K = require('./_krofu-flokkun.js');

const HALD = [5, 10];                 // % sem reikningur má vera lægri en uppgjörið (sama og K.greidendur)
const VIKMORK = 100;                  // kr — námundun: innan þessa telst munurinn slétt 0 % eða 5 %
const SLEPPT = new Set(['void', 'skipped', 'merged']);

const dagsetning = (r) => String(r.utgafudagur || r.gjalddagi || '').slice(0, 10);

function manadaBil(fra, til) {
  const ut = [];
  for (let d = new Date(Date.UTC(+fra.slice(0, 4), +fra.slice(5, 7) - 1, 1)); ; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const m = d.toISOString().slice(0, 7);
    if (m > til || ut.length > 240) return ut;
    ut.push(m);
  }
}

function oryggisfe({ lokRows, drafts, invoices, fyrsti }) {
  const uppgjor = new Map();
  for (const r of lokRows || []) if (r.fryst_at) uppgjor.set(r.month, (uppgjor.get(r.month) || 0) + (Number(r.upphaed_man) || 0));
  const sidasti = [...uppgjor.keys()].sort().pop();
  const manudir = sidasti ? manadaBil(fyrsti, sidasti) : [];

  const lifandi = (invoices || []).filter((r) => K.lc(r.source) === 'payday' && /^(sent|paid)$/.test(K.lc(r.status)) && (Number(r.upphaed_total) || 0) > 0);
  const eftirId = new Map(lifandi.map((r) => [String(r.id), r]));
  const dr = (drafts || []).filter((d) => !SLEPPT.has(String(d.status || '')) && !d.merged_into);

  // Greiðandinn: kennitalan á drögum verksins og á reikningunum sem þau hanga á.
  const kts = new Set();
  for (const d of dr) {
    if (K.digits(d.kennitala)) kts.add(K.digits(d.kennitala));
    const r = eftirId.get(String(d.payday_invoice_id));
    if (r && K.digits(r.kt_greidanda)) kts.add(K.digits(r.kt_greidanda));
  }

  // 1. Tenging draganna.
  const paranir = new Map();                        // mánuður → Payday-raðir
  for (const d of dr) {
    const r = eftirId.get(String(d.payday_invoice_id));
    if (!r || !uppgjor.has(d.work_month)) continue;
    const rodir = paranir.get(d.work_month) || [];
    if (!rodir.includes(r)) rodir.push(r);
    paranir.set(d.work_month, rodir);
  }

  // 2. og 3. Upphæðarpörun — fyrst á uppgjörið, svo á drögin. Þegar paraðir reikningar eru fráteknir.
  // Kröfu yfirlits reglan leyfir hvaða seinni dagsetningu sem er; hér þarf reikningurinn að vera dagsettur í mánuðinum
  // sjálfum (fyrri umferð) eða þeim næsta, annars gæti gamall óparaður mánuður gripið reikning mun seinni mánaðar.
  const dragUpph = new Map();
  for (const d of dr) if ((Number(d.total_m_vsk) || 0) > 0 && !dragUpph.has(d.work_month)) dragUpph.set(d.work_month, Number(d.total_m_vsk));
  for (const gluggi of [1, 2]) {
    for (const upph of [uppgjor, dragUpph]) {
      for (const kt of kts) {
        const greidandans = (invoices || []).filter((r) => K.digits(r.kt_greidanda) === kt);
        for (const m of manudir) {
          if (paranir.has(m) || !uppgjor.has(m) || !(upph.get(m) > 0)) continue;
          const sidastiDagur = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + gluggi, 0)).toISOString().slice(0, 10);
          const tenging = K.sjalfvirkTenging({
            drafts: [...[...paranir.values()].flat().map((r) => ({ payday_invoice_id: r.id })), { worksite_name: 'nlsh', work_month: m, total_m_vsk: upph.get(m), kennitala: kt }],
            invoices: greidandans.filter((r) => dagsetning(r) <= sidastiDagur),
            resolvePayer: () => ({ kt, hald: HALD }),
          });
          const r = tenging.values().next().value;
          if (r) paranir.set(m, [r]);
        }
      }
    }
  }

  // Sami reikningur á tveimur mánuðum → hvorugur verður reiknaður (teldist annars tvisvar).
  const fjoldi = new Map();
  for (const rodir of paranir.values()) for (const r of rodir) fjoldi.set(String(r.id), (fjoldi.get(String(r.id)) || 0) + 1);

  const linur = manudir.map((month) => {
    const U = uppgjor.has(month) ? Math.round(uppgjor.get(month)) : null;
    const rodir = paranir.get(month) || [];
    const grunnur = { month, uppgjor: U, rukkad: null, haldid: null, hlutfall: null, fravik: false, reikningar: rodir.map((r) => String(r.tilvisun || r.id)),
      drog: dr.filter((d) => d.work_month === month).map((d) => d.id), astaeda: null };
    if (U == null) return { ...grunnur, astaeda: 'enginn sendur efnislisti' };
    if (!rodir.length) return { ...grunnur, astaeda: 'enginn Payday-reikningur parast við upphæðina' };
    if (rodir.some((r) => fjoldi.get(String(r.id)) > 1)) return { ...grunnur, astaeda: 'sami reikningur hangir á fleiri en einum mánuði' };
    const rukkad = Math.round(rodir.reduce((a, r) => a + Number(r.upphaed_total), 0));
    const haldid = U - rukkad;
    const slett = Math.abs(haldid) <= VIKMORK || Math.abs(haldid - U * 0.05) <= VIKMORK;
    return { ...grunnur, rukkad, haldid, hlutfall: U ? Math.round(haldid / U * 1000) / 10 : null, fravik: !slett };
  });

  const maeldir = linur.filter((l) => l.haldid != null);
  const notad = new Set([...paranir.values()].flat().map((r) => String(r.id)));
  const oparadir = lifandi
    .filter((r) => kts.has(K.digits(r.kt_greidanda)) && !notad.has(String(r.id)) && dagsetning(r) >= fyrsti)
    .map((r) => String(r.tilvisun || r.id)).sort();
  return {
    // Aðeins mánuðir þar sem munurinn er slétt 0 eða 5 % teljast öryggisfé. Annar munur er óskýrður (t.d. janúar 2026:
    // um 61 %) og má aldrei leggjast í töluna sem Agnar gæti vitnað í við verktakann; hann er sýndur sér.
    samtals: maeldir.some((l) => !l.fravik) ? maeldir.filter((l) => !l.fravik).reduce((a, l) => a + l.haldid, 0) : null,
    fravik_samtals: maeldir.filter((l) => l.fravik).reduce((a, l) => a + l.haldid, 0),
    maeldir: maeldir.map((l) => l.month),
    omaeldir: linur.filter((l) => l.haldid == null).map((l) => l.month),
    oparadir,
    manudir: linur,
  };
}

module.exports = { oryggisfe };
