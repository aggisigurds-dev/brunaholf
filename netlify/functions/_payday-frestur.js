// _payday-frestur — greiðslufrestur á SENDRI kröfu í Payday: nýr eindagi (31.12.2026).
//
// Agnar 31.12.2026: „vill að það sé möguleiki að fá aðstoð þegar ég er ekki við tölvu … færa gjalddaga, veita frest".
// Payday-vefurinn krefst lykilorðs hans og lota má ekki skrá sig þar inn. API-ið á aðgerðina „Payment extension":
//   PUT /invoices/:id  { status:'SENT', claimFinalDueDate:'YYYY-MM-DD' }      (apidoc.payday.is, Update Invoice)
// Gjalddaga sends reiknings er EKKI hægt að færa um API-ið; aðeins eindagi kröfunnar færist.
//
// SAMA SKRÁ í báðum repóum (slokkvitaeki: _payday-frestur.cjs, brunaholf: _payday-frestur.js). Hrein rökfræði og engin env: fallið sem krefst hennar
// leggur til payday(), finna() og skra(). Breytist reglan hér, breyttu henni á báðum stöðum.
//
// ÞRJÁR VARNIR gegn röngum reikningi og röngum degi:
//   1. 'athuga' les aðeins og segir hvað myndi breytast. Svarið ber reikningur.id: notaðu það í 'veita' (ein uppfletting, engin leit).
//   2. 'veita' krefst þess að kallandi endurtaki númer OG upphæð úr forskoðuninni (stadfest_nr, stadfest_upphaed).
//   3. Reikningurinn er lesinn aftur úr Payday rétt fyrir skrifin og aftur á eftir; svarið ber það sem Payday geymir.
'use strict';

const HAMARK_DAGAR = 90;

const dagur = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s ? s : null);
const dags = (v) => (v ? dagur(String(v).slice(0, 10)) : null);
const baetaDogum = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const isl = (d) => (d ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}` : 'enginn');
// Íslenskur dagur: fallið keyrir á UTC og Ísland er á UTC allt árið.
const idagNu = () => new Date().toISOString().slice(0, 10);

class Villa extends Error { constructor(status, message, gate) { super(message); this.status = status; this.gate = gate || null; } }

function lysa(inv) {
  const c = (inv && (inv.customer || inv.payor)) || {};
  return {
    id: inv.id, nr: inv.number == null ? null : String(inv.number), stada: String(inv.status || '').toUpperCase(),
    nafn: String(c.name || '').slice(0, 120), kt: String(c.ssn || '').replace(/\D/g, ''),
    upphaed: Math.round(Number(inv.amountIncludingVat) || 0),
    tilvisun: inv.reference == null ? null : String(inv.reference).slice(0, 80),
    reikningsdagur: dags(inv.invoiceDate), gjalddagi: dags(inv.dueDate),
    // Hafi frestur verið veittur áður geymir Payday hann í claimFinalDueDate; annars gildir eindagi reikningsins.
    eindagi: dags(inv.claimFinalDueDate) || dags(inv.finalDueDate),
  };
}

const STADA_SKYRING = {
  PAID: 'Reikningurinn er þegar greiddur.',
  CANCELLED: 'Reikningurinn hefur verið felldur niður.',
  CREDIT: 'Þetta er kreditreikningur.',
  DRAFT: 'Þetta eru drög sem hafa ekki verið send. Dagsetningum draga er breytt í Payday.',
};

// Dæmir hvort veita megi frestinn. Skilar { ma, stoppar[], vidvaranir[], reikningur, nyr_eindagi }.
function daema(inv, nyrEindagi, idag) {
  if (!inv || !inv.id) return { ma: false, stoppar: ['Reikningurinn fannst ekki í Payday.'], vidvaranir: [], reikningur: null, nyr_eindagi: null };
  const r = lysa(inv), stoppar = [], vidvaranir = [];
  const nyr = dagur(nyrEindagi);
  if (r.stada !== 'SENT') stoppar.push(STADA_SKYRING[r.stada] || `Staða reikningsins er ${r.stada || 'óþekkt'}; frestur er aðeins veittur á senda, ógreidda kröfu.`);
  if (inv.claimCancelled === true || inv.claimCancelledDate) stoppar.push('Krafan í bankanum hefur verið felld niður. Þá er enginn eindagi til að færa.');
  if (inv.paidDate) stoppar.push('Payday skráir greiðsludag á reikninginn.');
  if (!nyr) stoppar.push('Nýjan eindaga vantar eða hann er ógildur (ÁÁÁÁ-MM-DD).');
  else {
    if (nyr < idag) stoppar.push('Nýi eindaginn er liðinn.');
    if (r.eindagi && nyr <= r.eindagi) stoppar.push(`Nýi eindaginn (${isl(nyr)}) er ekki seinni en núverandi eindagi (${isl(r.eindagi)}). Frestur lengir aðeins.`);
    if (nyr > baetaDogum(idag, HAMARK_DAGAR)) stoppar.push(`Fresturinn nær meira en ${HAMARK_DAGAR} daga fram í tímann.`);
  }
  // Engin krafa = enginn eindagi í banka að færa. Stopp en ekki viðvörun: óvíst er hvað Payday gerir við PUT á kröfulausum reikningi.
  if (!inv.claimCreated && inv.createClaim !== true) stoppar.push('Payday sýnir ekki að krafa hafi verið stofnuð í banka á þessum reikningi. Þá er enginn eindagi í banka til að færa.');
  if (r.eindagi && r.eindagi < idag) vidvaranir.push(`Eindaginn (${isl(r.eindagi)}) er liðinn. Dráttarvextir og gjöld sem þegar hafa fallið á standa.`);
  return { ma: !stoppar.length, stoppar, vidvaranir, reikningur: r, nyr_eindagi: nyr };
}

// Kallandinn endurtekur númer og upphæð úr forskoðuninni: rangt auðkenni eða annar reikningur stöðvast hér.
function stadfest(r, body) {
  const nr = String(body.stadfest_nr == null ? '' : body.stadfest_nr).trim();
  const hra = body.stadfest_upphaed;
  const upph = (typeof hra === 'number' || (typeof hra === 'string' && /^\d+([.,]\d+)?$/.test(hra.trim()))) ? Number(String(hra).replace(',', '.')) : NaN;
  if (!nr || nr !== r.nr) return `Staðfesting stemmir ekki: reikningurinn er nr. ${r.nr}, en stadfest_nr er „${nr || 'tómt'}".`;
  if (!Number.isFinite(upph) || Math.round(upph) !== r.upphaed) return `Staðfesting stemmir ekki: upphæð reikningsins er ${r.upphaed} kr, en stadfest_upphaed er „${body.stadfest_upphaed == null ? 'tómt' : body.stadfest_upphaed}".`;
  return null;
}

// Finnur reikninginn BEINT í Payday (spegillinn í grunninum er aðeins sóttur tvisvar á dag og getur verið á eftir).
//   body.id  = kenni reikningsins í Payday (uuid)
//   body.nr  = númer reikningsins í Payday (talan efst á reikningnum)
//   body.num = tilvísun reikningsins, t.d. R-000123 hjá Slökkvitækjum
// Nýjustu reikningarnir koma fyrst, svo nýlegur reikningur finnst á fyrstu síðu.
const MEST_SIDUR = 15;
async function finnaIPayday(payday, body) {
  if (body.id) { const id = String(body.id).trim(); if (!/^[0-9a-f-]{16,64}$/i.test(id)) throw new Villa(400, 'id er ekki gilt Payday-kenni'); return id; }
  const nr = String(body.nr == null ? '' : body.nr).replace(/\D/g, '');
  const num = String(body.num == null ? '' : body.num).trim().toUpperCase();
  if (!nr && !num) throw new Villa(400, 'Númer reikningsins vantar (nr, num eða id).');
  const passar = (i) => (nr ? String(i.number == null ? '' : i.number) === nr : String(i.reference == null ? '' : i.reference).trim().toUpperCase() === num);
  const fundnir = [];
  for (let page = 1; page <= MEST_SIDUR; page++) {
    const r = await payday(`/invoices?perpage=100&page=${page}&orderBy=number&order=desc`);
    const j = r.ok ? await r.json().catch(() => null) : null;
    const a = Array.isArray(j) ? j : j && (j.invoices || j.data || j.items);
    if (!Array.isArray(a)) throw new Villa(502, `Náði ekki að leita í Payday (${r.status}). Ekkert var breytt.`, 'payday');
    fundnir.push(...a.filter(passar));
    // Númer er einkvæmt: hætta strax. Tilvísun getur átt felldan reikning og endurútgefinn, svo þar er lesið til enda.
    if ((nr && fundnir.length) || a.length < 100) break;
    if (page === MEST_SIDUR && !fundnir.length) throw new Villa(502, 'Reikningurinn fannst ekki á fyrstu síðum Payday. Gefðu upp kenni hans (id).', 'payday');
  }
  const gildir = fundnir.filter((i) => !/^credit/i.test(String(i.status || '')));
  const sendir = gildir.filter((i) => /^sent$/i.test(String(i.status || '')));
  if (sendir.length > 1) throw new Villa(409, `Fleiri en einn sendur reikningur ber þessa tilvísun (nr. ${sendir.map((i) => i.number).join(', ')}). Gefðu upp númerið.`, 'margir');
  const valinn = sendir[0] || gildir[0] || null;
  return valinn ? valinn.id : null;
}

// deps: { felag, payday(slod, opts) → Response, skra(rod), finna?(body) → payday-id (sjálfgefið: finnaIPayday) }
function smida(deps) {
  const lesa = async (id) => {
    const r = await deps.payday('/invoices/' + encodeURIComponent(id));
    if (r.status === 404) return null;
    if (!r.ok) throw new Villa(502, `Náði ekki að lesa reikninginn úr Payday (${r.status}). Ekkert var breytt.`, 'payday');
    const j = await r.json().catch(() => null);
    if (!j || !j.id) throw new Villa(502, 'Payday skilaði ekki reikningi. Ekkert var breytt.', 'payday');
    return j;
  };

  async function keyra(body, hver) {
    const action = body && body.action;
    if (action !== 'athuga' && action !== 'veita') throw new Villa(400, 'action vantar: athuga eða veita');
    const id = await (deps.finna ? deps.finna(body) : finnaIPayday(deps.payday, body));
    if (!id) throw new Villa(404, 'Reikningurinn fannst ekki. Gefðu upp númer reikningsins í Payday.', 'fannst_ekki');
    const idag = (deps.idag || idagNu)();
    const inv = await lesa(id);
    const d = daema(inv, body.eindagi, idag);
    if (action === 'athuga') return { ok: true, breytt: false, felag: deps.felag, ...d };

    if (!d.ma) throw new Villa(409, d.stoppar.join(' '), 'stoppar');
    const ost = stadfest(d.reikningur, body);
    if (ost) throw new Villa(409, ost, 'stadfesting');

    const grunn = { felag: deps.felag, target: d.reikningur.nr, by_who: String(hver || 'óþekktur').slice(0, 40),
      input: { id, nr: d.reikningur.nr, upphaed: d.reikningur.upphaed, eindagi_fyrir: d.reikningur.eindagi, eindagi_nyr: d.nyr_eindagi, astaeda: String(body.astaeda || '').slice(0, 300) || null } };
    // Skráð ÁÐUR en skrifað er: tapist svarið sést tilraunin samt.
    try { await deps.skra({ ...grunn, action: 'tilraun', status: 'ok', output: null }); }
    catch (_) { throw new Villa(502, 'Náði ekki að skrá tilraunina í atburðaskrána, svo fresturinn var EKKI sendur í Payday. Reyndu aftur.', 'skraning'); }

    let r;
    try { r = await deps.payday('/invoices/' + encodeURIComponent(id), { method: 'PUT', body: { status: 'SENT', claimFinalDueDate: d.nyr_eindagi } }); }
    catch (e) {
      await deps.skra({ ...grunn, action: 'veita', status: 'ovist', output: { villa: String(e && e.message || e).slice(0, 200) } }).catch(() => {});
      throw new Villa(502, 'Sambandið við Payday slitnaði í miðri breytingu. ÓVÍST hvort fresturinn tók gildi: keyrðu athuga aftur áður en þú reynir á ný.', 'ovist');
    }
    if (!r.ok) {
      const txt = (await r.text().catch(() => '')).slice(0, 300);
      const ovist = r.status >= 500;
      await deps.skra({ ...grunn, action: 'veita', status: ovist ? 'ovist' : 'hafnad', output: { http: r.status, svar: txt } }).catch(() => {});
      throw new Villa(502, ovist
        ? `Payday svaraði ${r.status}. ÓVÍST hvort fresturinn tók gildi: keyrðu athuga aftur áður en þú reynir á ný.`
        : `Payday hafnaði frestinum (${r.status}): ${txt || 'engin skýring'}. Ekkert breyttist.`, ovist ? 'ovist' : 'hafnad');
    }
    // Lesið aftur: svarið ber það sem Payday geymir, ekki það sem við báðum um.
    let eftir = null;
    try { eftir = lysa(await lesa(id)); } catch (_) { /* skrifin tókust; endurlesturinn einn brást */ }
    const stadfestIPayday = !!(eftir && eftir.eindagi === d.nyr_eindagi && eftir.stada === 'SENT');
    await deps.skra({ ...grunn, action: 'veita', status: stadfestIPayday ? 'ok' : 'ostadfest', output: { eindagi_eftir: eftir && eftir.eindagi } }).catch(() => {});
    return {
      // breytt er null (ÓVÍST) þar til endurlestur úr Payday sýnir nýja eindagann. Segðu aldrei „tókst" á null.
      ok: true, breytt: stadfestIPayday ? true : null, felag: deps.felag, stadfest_i_payday: stadfestIPayday,
      fyrir: d.reikningur, eftir, nyr_eindagi: d.nyr_eindagi, vidvaranir: d.vidvaranir,
      ath: stadfestIPayday ? null : 'ÓVÍST: Payday svaraði 200 en endurlestur sýnir ekki nýja eindagann á sendum reikningi. Keyrðu athuga aftur eða gáðu í Payday.',
    };
  }
  return { keyra };
}

module.exports = { daema, stadfest, lysa, smida, finnaIPayday, Villa, HAMARK_DAGAR };
