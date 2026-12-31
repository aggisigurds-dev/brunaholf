// payday-senda.js — drög í Kröfu yfirliti → reikningur í Payday Brunahólfs (30.12.2026, Agnar: „geturðu reynt að tengja
// payday inn á brunaholf líka"). Áður sló bókarinn hvern reikning inn eftir pósti („Senda í bókun").
//
//   POST /api/payday-senda  { action:'athuga', inv_key, upphaed, kt }
//        → les aðeins: greiðandi, upphæð, dagsetningar, hvað fer hvert, viðvaranir og það sem stöðvar. Stofnar ekkert.
//   POST /api/payday-senda  { action:'stofna', ham:'drog'|'krafa', inv_key, upphaed, kt, dags, gjalddagi, eindagi, skjol:[drive_file_id], by }
//        drog  = DRAFT í Payday. Ekkert fer til viðskiptavinarins; reikningurinn er kláraður í Payday.
//        krafa = SENT: krafa í banka, rafrænn reikningur og póstur eftir stillingum viðskiptavinarins í Payday.
//
// Sniðið er það sem bókarinn notar (mælt á R-384 til R-408): EIN lína „Útseld vinna og efni" án vsk, tilvísun = tilvísun
// greiðanda eða verkstaðurinn, texti „Sjá sundurliðun í fylgiskjölum / Vegna …", dagsett á mánaðarlok verksins.
//
// TVÍRUKKUN er hættan: bókarinn getur verið búinn að skrá sama mánuð. Því er (1) drögin tekin frá í app_kv (einkvæmur lykill),
// (2) gáð BEINT í Payday að sama greiðanda og sömu upphæð frá upphafi verkmánaðar, og (3) óvíst svar (tenging slitnar, 5xx)
// losar ekki frátektina, svo næsta tilraun gáir fyrst. Náist ekki að gá fer ekkert.
//
// GEYMSLUFÉ (31.12.2026, Landspítalinn): sé hlutfall skráð á verkstaðinn (customer_worksite_map.retention_pct) er það dregið frá
// drögunum og reikningurinn er mismunurinn, eins og bókarinn gerði (R-370, 376, 388, 403). Drögin sjálf breytast ekki. Eftir
// undirbua() eru `net` og `total` upphæð REIKNINGSINS; `drog_total` er upphæð draganna. Óskráð geymslufé stöðvar kröfu (haldidEftir).
'use strict';
const pull = require('./payday-pull.js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const FRATEKT_MS = 3 * 60 * 1000;
const LINA = 'Útseld vinna og efni', LINA_GEYMSLUFE = 'Vinna';   // hvor um sig eins og bókarinn skrifar hana
const MANUDIR = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];

class Villa extends Error { constructor(status, message, gate) { super(message); this.status = status; this.gate = gate; } }
const tolur = (s) => String(s == null ? '' : s).replace(/\D/g, '');
const kr = (n) => Math.round(Number(n) || 0).toLocaleString('de-DE') + ' kr';
const dagur = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s ? s : null);
const baetaDogum = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const manadarlok = (m) => { const [a, b] = m.split('-').map(Number); return new Date(Date.UTC(a, b, 0)).toISOString().slice(0, 10); };
const ogilt = (s) => /^(cancel|credit)/i.test(String(s || ''));

async function sb(slod, opts = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${slod}`, {
    method: opts.method || 'GET',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'content-type': 'application/json', ...(opts.prefer ? { Prefer: opts.prefer } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!r.ok) throw Object.assign(new Villa(502, `Gagnagrunnur: ${slod.split('?')[0]} ${r.status}`), { http: r.status });
  return r.json().catch(() => null);
}

async function payday(slod, opts = {}) {
  const token = await pull.getAccessToken();
  const haus = { Accept: 'application/json', Authorization: `Bearer ${token}`, 'Api-Version': pull.API_VERSION };
  const form = opts.body && typeof FormData !== 'undefined' && opts.body instanceof FormData;
  if (opts.body && !form) haus['Content-Type'] = 'application/json';
  return fetch(pull.API_BASE + slod, { method: opts.method || 'GET', headers: haus, body: opts.body ? (form ? opts.body : JSON.stringify(opts.body)) : undefined, signal: AbortSignal.timeout(opts.frestur || 15000) });
}

function lesaLykil(lykill) {
  const m = /^draftinv\|(.+)\|(\d{4}-(?:0[1-9]|1[0-2]))$/.exec(String(lykill || ''));
  if (!m) throw new Villa(400, 'Aðeins drög úr Gerð reikninga fara í Payday héðan');
  return { worksite: m[1], month: m[2] };
}

// Hrein föll (prófuð sér) ────────────────────────────────────────────────────────────────────────────────────────────
/** Almenna reglan (Agnar 31.12.2026): gjalddagi 7 dögum eftir reikningsdag eða sendingu, hvort sem er síðar, og eindagi 3 dögum þar á eftir.
 *  Skilmálar verkstaðarins (customer_worksite_map): gjalddagi_dagur = dagur í mánuðinum á eftir verkinu, eindagi_dagar = dagar þar
 *  á eftir. Landspítalinn er 20. og 3 (Agnar 31.12.2026). Sé sá dagur liðinn gildir dagurinn í dag. */
function dagsetningar(month, idag, { gjalddagi_dagur: dagurinn, eindagi_dagar: dagar } = {}) {
  const dags = manadarlok(month);
  const skrad = dagurinn ? baetaDogum(dags, Number(dagurinn)) : baetaDogum(dags > idag ? dags : idag, 7);
  const gjalddagi = skrad > idag ? skrad : idag;
  return { dags, gjalddagi, eindagi: baetaDogum(gjalddagi, dagar == null ? 3 : Number(dagar)) };
}

/** Hvað stöðvar drögin, áður en Payday er spurt. Skilar kt greiðanda. */
function metaDrog({ d, meta, kort, upphaed, kt }) {
  if (d.payday_invoice_id != null) throw new Villa(409, 'Drögin hanga þegar á Payday-reikningi', 'tengt');
  if (d.merged_into || ['void', 'skipped', 'merged', 'invoiced'].includes(String(d.status || ''))) throw new Villa(409, 'Þetta eru ekki opin drög (sameinuð, felld eða þegar reikningsfærð)', 'stada');
  if (meta && (meta.paid || meta.done)) throw new Villa(409, 'Röðin er þegar merkt ' + (meta.paid ? 'greidd' : 'send'), 'stada');
  const pct = [...new Set((kort || []).map((k) => Number(k.retention_pct) || 0).filter((x) => x > 0))];
  if (pct.length > 1 || pct[0] > 10 || (!pct.length && /landssp[ií]tal|nlsh/i.test(d.worksite_name))) {
    throw new Villa(409, 'Geymslufé dregst af þessu verki en hlutfallið er ' + (pct.length ? 'óljóst (' + pct.join(' og ') + ' %)' : 'ekki skráð') + '. Reikninginn þarf að gera í Payday.', 'geymslufe');
  }
  const net = Math.round((Number(d.net_an_vsk) || 0) * 100) / 100, total = Math.round(Number(d.total_m_vsk) || 0);
  if (!(net > 0) || !(total > 0)) throw new Villa(409, 'Drögin bera enga upphæð', 'upphaed');
  if (Math.abs(net * 1.24 - total) > 1.5) throw new Villa(409, `Upphæðirnar stemma ekki: ${kr(net)} án vsk gera ${kr(net * 1.24)}, drögin segja ${kr(total)}. Vistaðu Efnislistann aftur.`, 'upphaed');
  if (meta && meta.amount_override != null && Math.abs(Number(meta.amount_override) - total) > 1) throw new Villa(409, 'Upphæðinni var breytt handvirkt á röðinni og hún stemmir ekki við drögin', 'upphaed');
  if (Math.abs(Number(upphaed) - total) > 1 || !Number.isFinite(Number(upphaed))) throw new Villa(409, `Drögin hafa breyst: þau eru nú ${kr(total)}. Endurhladdu síðuna.`, 'breytt');
  const kts = [...new Set([tolur(d.kennitala), ...(kort || []).map((k) => tolur(k.kt_greidanda))].filter((x) => x.length === 10))];
  if (!kts.length) throw new Villa(409, 'Kennitölu greiðanda vantar. Settu hana á með ✎ Greiðandi.', 'kt');
  if (kts.length > 1 || (tolur(kt) && tolur(kt) !== kts[0])) throw new Villa(409, 'Drögin og verkstaðurinn bera ekki sömu kennitölu greiðanda. Lagaðu hana með ✎ Greiðandi.', 'kt');
  return { ...reikningsupphaed({ net, total }, pct[0] || 0), kt: kts[0] };
}

/** Drög → upphæð reiknings. Haldið er eftir af heildinni með vsk og hún ræður: net er leitt af henni. */
function reikningsupphaed({ net, total }, pct) {
  if (!pct) return { net, total, drog_total: total, haldid: 0, pct: 0 };
  const haldid = Math.round(total * pct / 100), upph = total - haldid, n = Math.round(upph / 1.24);
  if (Math.abs(n * 1.24 - upph) > 1) throw new Villa(409, 'Reikningsupphæðin stemmir ekki eftir geymslufé', 'upphaed');
  return { net: n, total: upph, drog_total: total, haldid, pct };
}

const norm = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, '');
/** Reikningar í Payday sem gætu verið sami reikningur.
 *  sami   = sami greiðandi og ein af upphæðunum (heildin, einn mánaða samreiknings, fyrri tilraun með óvíst svar): stöðvar.
 *  skyldir = sami greiðandi EÐA sama verk, hver sem greiðandinn er: notandinn þarf að hafa séð þá. */
function finnaTvitak(listi, { kt, upphaedir, tilvisun, worksite }) {
  const lifandi = (listi || []).filter((i) => i && !ogilt(i.status) && Number(i.amountIncludingVat) > 0);
  const sama = (i) => tolur((i.customer || {}).ssn) === kt;
  const heiti = [tilvisun, worksite].filter(Boolean).map(norm);
  const sami = lifandi.find((i) => sama(i) && upphaedir.some((u) => Math.abs(Number(i.amountIncludingVat) - u) <= 2)) || null;
  return { sami, skyldir: lifandi.filter((i) => i !== sami && (sama(i) || heiti.includes(norm(i.reference)))) };
}
/** Mánuðirnir sem drögin ná yfir (samreikningur ber upprunamánuðina í merged_from). */
const manudirDraga = (d) => [...new Set([d.work_month, ...(Array.isArray(d.merged_from) ? d.merged_from : []).map((x) => x && x.work_month)].filter((m) => /^\d{4}-\d{2}$/.test(String(m || ''))))].sort();

/** Textinn á reikningnum. Glugginn sýnir hann óbreyttan áður en ýtt er. */
function texti({ tilvisun, worksite, total, drog_total, haldid, pct, manudir }) {
  if (!haldid) return 'Sjá sundurliðun í fylgiskjölum\nVegna ' + [tilvisun, worksite].filter((x, i, a) => x && a.indexOf(x) === i).join(', ');
  const t = (n) => kr(n).replace(' kr', ''), m = manudir.map((x) => MANUDIR[Number(x.slice(5)) - 1] + ' ' + x.slice(0, 4)).join(', ');
  return `Sjá sundurliðun í fylgiskjölum\nVegna ${tilvisun || worksite}, ${m}\n${String(pct).replace('.', ',')} % geymslufé dregst frá uppgjörinu:\n${t(drog_total)} - ${t(haldid)} = ${kr(total)} með vsk`;
}

function smidaReikning(u) {
  const { net, vidskiptavinur, tilvisun, worksite, ham, dags, gjalddagi, eindagi } = u;
  const krafa = ham === 'krafa';
  return {
    customer: { id: vidskiptavinur.id },
    description: texti(u),
    reference: tilvisun || worksite,
    invoiceDate: dags, dueDate: gjalddagi, finalDueDate: eindagi, currencyCode: 'ISK',
    status: krafa ? 'SENT' : 'DRAFT',
    createClaim: true,
    createElectronicInvoice: krafa && vidskiptavinur.rafraent,
    sendEmail: krafa && !!vidskiptavinur.netfang,
    lines: [{ description: u.haldid ? LINA_GEYMSLUFE : LINA, quantity: 1, unitPriceExcludingVat: net, vatPercentage: 24, discountPercentage: 0 }],
  };
}

// Payday: lestur ─────────────────────────────────────────────────────────────────────────────────────────────────────
async function sidur(slod, lykill, mest) {
  const ut = [];
  for (let page = 1; page <= mest; page++) {
    const r = await payday(`${slod}${slod.includes('?') ? '&' : '?'}perpage=100&page=${page}`);
    const j = r.ok ? await r.json().catch(() => null) : null;
    const a = Array.isArray(j) ? j : j && (j[lykill] || j.data || j.items);
    if (!Array.isArray(a)) throw new Villa(502, 'Náði ekki að gá í Payday (' + r.status + '). Ekkert var stofnað, reyndu aftur.', 'payday');
    ut.push(...a);
    if (a.length < 100) return ut;
  }
  throw new Villa(502, 'Náði ekki að fara yfir allan listann í Payday. Ekkert var stofnað.', 'payday');
}

const mota = (c) => ({ id: c.id, nafn: c.name || '', netfang: String(c.email || '').trim(), rafraent: c.sendElectronicInvoices === true });
async function finnaVidskiptavin(kt) {
  const [v] = await sb(`payday_vidskiptavinir?ssn=eq.${kt}&select=payday_id`);
  if (v && v.payday_id) {
    const r = await payday('/customers/' + encodeURIComponent(v.payday_id));
    const c = r.ok ? await r.json().catch(() => null) : null;
    if (c && c.id && tolur(c.ssn) === kt) return mota(c);
  }
  const c = (await sidur('/customers', 'customers', 10)).find((x) => tolur(x.ssn) === kt && !x.archived);
  return c ? mota(c) : null;
}
async function stofnaVidskiptavin(kt, d) {
  const r = await payday('/customers', { method: 'POST', body: { ssn: kt, name: d.customer_name || undefined, email: String(d.netfang || '').split(/[,;]/)[0].trim() || undefined, language: 'is' } });
  const c = await r.json().catch(() => null);
  if (!r.ok || !c || !c.id) throw new Villa(502, 'Payday gat ekki stofnað viðskiptavininn (' + r.status + '). Enginn reikningur var stofnaður.', 'payday');
  if (tolur(c.ssn) !== kt) throw new Villa(502, 'Payday skilaði viðskiptavini með aðra kennitölu. Enginn reikningur var stofnaður.', 'payday');
  return mota(c);
}

async function undirbua(body) {
  const { worksite, month } = lesaLykil(body.inv_key);
  const e = encodeURIComponent;
  const [[d], [meta], kort] = await Promise.all([
    sb(`invoice_drafts?worksite_name=eq.${e(worksite)}&work_month=eq.${e(month)}&select=*`),
    sb(`krofur_yfirlit_meta?inv_key=eq.${e(body.inv_key)}&select=*`),
    sb(`customer_worksite_map?worksite_name=eq.${e(worksite)}&select=kt_greidanda,tilvisun,retention_pct,gjalddagi_dagur,eindagi_dagar`),
  ]);
  if (!d) throw new Villa(404, `Drög finnast ekki: ${worksite} ${month}`);
  const upph = metaDrog({ d, meta, kort, upphaed: body.upphaed, kt: body.kt });
  const tilvisun = String(d.tilvisun || '').trim() || String(((kort || []).find((k) => k.tilvisun) || {}).tilvisun || '').trim() || null;
  return { d, meta: meta || null, worksite, month, ...upph, tilvisun, skilmalar: (kort || []).find((k) => k.gjalddagi_dagur) || {}, manudir: manudirDraga(d) };
}

/** Er reikningurinn þegar til? Spyr Payday sjálft, ekki spegilinn. Skilar { skyldir, fyrri }; fyrri = reikningur úr eigin
 *  tilraun sem fékk óvíst svar: hann er til og á aðeins eftir að merkja röðina. */
async function gaIPayday(u) {
  // Önnur drög sama verkstaðar sem fóru héðan og ná yfir sama mánuð (samreikningur sem var tekinn sundur eða settur saman eftir á).
  const forskeyti = `draftinv|${u.worksite}|`;
  const farin = (await sb('krofur_yfirlit_meta?wf_state->payday=not.is.null&select=inv_key,wf_state')).filter((m) => {
    if (!String(m.inv_key).startsWith(forskeyti)) return false;
    const manudur = m.inv_key.slice(forskeyti.length);
    return [manudur, ...((m.wf_state.payday || {}).manudir || [])].some((x) => u.manudir.includes(x));
  });
  for (const m of farin) {
    const p = m.wf_state.payday || {};
    if (!p.id) continue;
    const r = await payday('/invoices/' + encodeURIComponent(p.id));
    if (r.status === 404) continue;
    const i = r.ok ? await r.json().catch(() => null) : null;
    if (!i) throw new Villa(502, 'Náði ekki að gá í Payday (' + r.status + '). Ekkert var stofnað, reyndu aftur.', 'payday');
    if (!ogilt(i.status)) throw new Villa(409, `${m.inv_key.slice(forskeyti.length)} er þegar í Payday (${i.number ? 'R-' + i.number : 'drög'}).`, 'til');
  }
  const tilraun = (u.meta && u.meta.wf_state && u.meta.wf_state.payday_tilraun) || null;
  const fra = [u.manudir[0] + '-01', (tilraun && tilraun.dags) || '9'].sort()[0];
  // Drög eru líka sótt án dagsetningar: óstaðfest er hvort Payday sýnir þau í listanum þegar síað er á reikningsdag.
  const [dagsett, ogreidd] = await Promise.all([sidur(`/invoices?dateFrom=${fra}`, 'invoices', 10), sidur('/invoices?excludeStatus=PAID', 'invoices', 10)]);
  const listi = [...new Map([...dagsett, ...ogreidd.filter((i) => /^draft/i.test(String((i && i.status) || '')))].map((i) => [i.id, i])).values()];
  if (tilraun) {
    const fyrri = finnaTvitak(listi, { kt: tilraun.kt, upphaedir: [Number(tilraun.upphaed)], tilvisun: null, worksite: null }).sami;
    if (fyrri && norm(fyrri.reference) === norm(tilraun.tilvisun)) return { skyldir: [], fyrri };
  }
  const hlutar = (Array.isArray(u.d.merged_from) ? u.d.merged_from : []).map((x) => Number(x && x.total_m_vsk)).filter((x) => x > 0);
  // Með geymslufé gæti bókarinn hafa skrifað hvora upphæðina sem er, fyrir frádrátt eða eftir.
  const eftirHald = u.pct ? hlutar.map((x) => x - Math.round(x * u.pct / 100)) : [];
  const t = finnaTvitak(listi, { ...u, upphaedir: [u.total, u.drog_total, ...hlutar, ...eftirHald] });
  if (t.sami) {
    const hluti = [u.total, u.drog_total].every((x) => Math.abs(Number(t.sami.amountIncludingVat) - x) > 2);
    throw new Villa(409, `${hluti ? 'Einn mánuður samreikningsins' : 'Reikningur á sama greiðanda og sömu upphæð'} er þegar til í Payday: ${heitiReiknings(t.sami)}. Ekkert var stofnað.`, 'til');
  }
  return { skyldir: t.skyldir, fyrri: null };
}

/** Var síðasti reikningur verksins lægri en drögin hans? Þá er haldið eftir af verkinu (Tindasel 90 %) þótt það sé óskráð.
 *  Sé geymslufé skráð (pct) á hann að hafa verið nákvæmlega svo mikið lægri; annað hlutfall er spurning, ekki krafa. */
async function haldidEftir(worksite, pct) {
  const drog = await sb(`invoice_drafts?worksite_name=eq.${encodeURIComponent(worksite)}&payday_invoice_id=not.is.null&merged_into=is.null&total_m_vsk=gt.0&select=payday_invoice_id,total_m_vsk,work_month&order=work_month.desc`);
  if (!drog || !drog.length) return null;
  const id = drog[0].payday_invoice_id;
  const [i] = await sb(`invoices?id=eq.${encodeURIComponent(id)}&select=tilvisun,upphaed_total`);
  const summa = drog.filter((x) => x.payday_invoice_id === id).reduce((t, x) => t + Number(x.total_m_vsk), 0);
  const hlutfall = i ? Number(i.upphaed_total) / summa : 1;
  const segja = `Síðasti reikningur verksins (R-${i ? i.tilvisun : ''}) var ${Math.round(hlutfall * 100)} % af drögunum`;
  if (pct) return Math.abs(hlutfall - (1 - pct / 100)) > 0.005 ? `${segja}, en skráð geymslufé er ${pct} %. Hvort er rétt?` : null;
  return hlutfall > 0 && hlutfall < 0.98 ? `${segja}. Er haldið eftir af þessu verki?` : null;
}

const heitiReiknings = (i) => (i.number ? 'R-' + i.number : 'drög') + (/^draft/i.test(String(i.status || '')) ? ' (ósent)' : '');

async function athuga(body) {
  const u = await undirbua(body);
  const [vidskiptavinur, { skyldir, fyrri }, eftir] = await Promise.all([finnaVidskiptavin(u.kt), gaIPayday(u), haldidEftir(u.worksite, u.pct)]);
  const vidvaranir = [];
  if (fyrri) vidvaranir.push(`Fyrri tilraun tókst: ${heitiReiknings(fyrri)} er í Payday (${kr(fyrri.amountIncludingVat)}). Ýttu á annan hvorn takkann til að merkja röðina; ekkert nýtt verður stofnað.`);
  if (eftir) vidvaranir.push(eftir + ' Héðan er aðeins hægt að stofna drög.');
  if (u.meta && u.meta.sent) vidvaranir.push('Skjölin fóru í bókun ' + String(u.meta.sent_at || '').slice(0, 10).split('-').reverse().join('.') + '. Láttu bókarann vita, annars gæti hann skráð sama reikning.');
  if (!(u.meta && u.meta.wf_state && u.meta.wf_state.confirmed)) vidvaranir.push('Röðin er ekki merkt Staðfest.');
  for (const i of skyldir) vidvaranir.push(`Þegar í Payday: ${heitiReiknings(i)}, ${kr(i.amountIncludingVat)}, ${(i.customer || {}).name || ''}${i.reference ? ' · ' + i.reference : ''}. Er það sami reikningur?`);
  if (!vidskiptavinur) vidvaranir.push('Greiðandinn er ekki til í Payday og verður stofnaður.');
  if (!(vidskiptavinur ? vidskiptavinur.netfang : u.d.netfang)) vidvaranir.push('Ekkert netfang er skráð: krafan færi í bankann en enginn póstur með reikningnum.');
  return {
    ok: true, greidandi: (vidskiptavinur && vidskiptavinur.nafn) || u.d.customer_name, kt: u.kt, net: u.net, total: u.total, drog_total: u.drog_total, haldid: u.haldid, geymslufe_pct: u.pct,
    lina: u.haldid ? LINA_GEYMSLUFE : LINA, texti: texti(u),
    tilvisun: u.tilvisun || u.worksite, netfang: vidskiptavinur ? vidskiptavinur.netfang : String(u.d.netfang || ''), rafraent: !!(vidskiptavinur && vidskiptavinur.rafraent),
    vidvaranir, sed: skyldir.map((i) => i.id), adeins_drog: !!eftir, ...dagsetningar(u.month, new Date().toISOString().slice(0, 10), u.skilmalar),
  };
}

// Fylgiskjöl: Payday skjalfestir aðeins `attachment1`, svo fleiri en eitt PDF eru sameinuð í eitt.
async function saekjaFylgiskjal(u, idar) {
  if (!idar.length) return null;
  const e = encodeURIComponent;
  const til = await sb(`efnislisti_documents?worksite_name=eq.${e(u.worksite)}&work_month=eq.${e(u.month)}&select=drive_file_id,doc_type,title`);
  const skjal = require('./skjal.js');
  const pdf = [];
  for (const id of idar) {
    const s = (til || []).find((x) => x.drive_file_id === id);
    if (!s || ['innra', 'payday_reikningur'].includes(s.doc_type)) throw new Villa(400, 'Skjalið tilheyrir ekki þessum drögum eða má ekki fara út', 'skjal');
    const r = await skjal._innra({ httpMethod: 'GET', queryStringParameters: { id }, headers: {} });
    const b = r && r.statusCode === 200 ? Buffer.from(r.body, 'base64') : null;
    if (!b || b.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Villa(502, `Náði ekki í skjalið „${s.title || 'skjal'}" sem PDF. Ekkert var stofnað.`, 'skjal');
    pdf.push(b);
  }
  let bytes = pdf[0];
  if (pdf.length > 1) {
    const { PDFDocument } = require('pdf-lib');
    const ut = await PDFDocument.create();
    for (const b of pdf) { const inn = await PDFDocument.load(b); for (const s of await ut.copyPages(inn, inn.getPageIndices())) ut.addPage(s); }
    bytes = Buffer.from(await ut.save());
  }
  return { bytes, nafn: `${u.worksite} - Efnislisti - ${u.month}.pdf`.replace(/[\\/:*?"<>|]/g, '-') };
}

// Frátekt: app_kv.key er einkvæmur, svo aðeins ein vél fær röðina. Eldri en 3 mín = tilraun sem dó; hún er yfirtekin og þá er gáð í Payday.
const fratektLykill = (u) => 'payday_senda|' + u.d.id;
async function takaFra(u, by) {
  const at = new Date().toISOString(), value = { at, by: by || null };
  try { await sb('app_kv', { method: 'POST', prefer: 'return=minimal', body: { key: fratektLykill(u), value, updated_at: at } }); return; }
  catch (e) { if (e.http !== 409) throw e; }
  const r = await sb(`app_kv?key=eq.${encodeURIComponent(fratektLykill(u))}&updated_at=lt.${encodeURIComponent(new Date(Date.now() - FRATEKT_MS).toISOString())}`, { method: 'PATCH', prefer: 'return=representation', body: { value, updated_at: at } });
  if (!r || !r.length) throw new Villa(409, 'Þessi reikningur er þegar í vinnslu (eða svar vantaði frá Payday). Reyndu aftur eftir 3 mínútur.', 'fratekid');
}
const losa = (u) => sb(`app_kv?key=eq.${encodeURIComponent(fratektLykill(u))}`, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {});

async function senda(reikningur, fylgiskjal) {
  const ovist = (t) => Object.assign(new Villa(502, `Óvíst hvort reikningurinn varð til (${t}). Reyndu aftur eftir 3 mínútur: þá er fyrst gáð í Payday.`, 'ovist'), { ovist: true });
  let r, txt;
  // Tókinn er sóttur á undan: bregðist hann er víst að ekkert fór.
  await pull.getAccessToken();
  try {
    let body = reikningur;
    if (fylgiskjal) {
      body = new FormData();
      body.append('data', JSON.stringify(reikningur));
      body.append('attachment1', new Blob([fylgiskjal.bytes], { type: 'application/pdf' }), fylgiskjal.nafn);
    }
    r = await payday('/invoices', { method: 'POST', body, frestur: 20000 });
    txt = await r.text();
  } catch (e) { throw ovist('tengingin slitnaði'); }
  if (r.status >= 500 || r.status === 408) throw ovist('Payday svaraði ' + r.status);
  if (!r.ok) throw Object.assign(new Villa(502, `Payday hafnaði reikningnum (${r.status}): ${txt.slice(0, 300)}`, 'hafnad'), { txt });
  let j = null; try { j = JSON.parse(txt); } catch (_) { /* neðar */ }
  if (!j || !j.id) throw ovist('svarið var ólæsilegt');
  return j;
}

const merkja = (lykill, patch) => sb('rpc/ky_wf_merge', { method: 'POST', body: { p_inv_key: lykill, p_patch: patch } });
/** „Sent í bókun" læsir upphæðinni (drog-timar) og röðin bíður pörunar við Payday-reikninginn. */
async function merkjaRod(lykill, skra) {
  for (let i = 0; i < 3; i++) {
    try {
      await merkja(lykill, { payday: skra, payday_tilraun: null });
      await sb(`krofur_yfirlit_meta?inv_key=eq.${encodeURIComponent(lykill)}`, { method: 'PATCH', prefer: 'return=minimal', body: { sent: true, sent_at: skra.at, sent_by: skra.by, updated_at: skra.at } });
      return true;
    } catch (_) { await new Promise((k) => setTimeout(k, 300 * (i + 1))); }
  }
  return false;
}

async function stofna(body) {
  const ham = body.ham === 'krafa' ? 'krafa' : body.ham === 'drog' ? 'drog' : null;
  if (!ham) throw new Villa(400, 'ham vantar (drog eða krafa)');
  const dags = dagur(body.dags), gjalddagi = dagur(body.gjalddagi), eindagi = dagur(body.eindagi);
  if (!dags || !gjalddagi || !eindagi) throw new Villa(400, 'Dagsetningu vantar eða hún er ógild');
  if (gjalddagi < dags || eindagi < gjalddagi) throw new Villa(400, 'Röð dagsetninga er röng: reikningsdagur, gjalddagi, eindagi');
  if (eindagi < new Date().toISOString().slice(0, 10)) throw new Villa(400, 'Eindaginn er liðinn');
  const by = body.by ? String(body.by).slice(0, 40) : null;
  const idar = [...new Set(Array.isArray(body.skjol) ? body.skjol.map(String) : [])];
  if (idar.length > 6) throw new Villa(400, 'Mest 6 skjöl');

  let u = await undirbua(body);
  if (dags < u.manudir[0] + '-01') throw new Villa(400, 'Reikningsdagurinn er á undan verkinu sjálfu');
  await takaFra(u, by);
  let losaMa = true;
  try {
    // Allt lesið og gáð aftur EFTIR frátekt: drögin geta hafa breyst og önnur vél verið rétt búin að stofna.
    u = await undirbua(body);
    const { skyldir, fyrri } = await gaIPayday(u);
    if (fyrri) {
      const drog = /^draft/i.test(String(fyrri.status || ''));
      const merkt = await merkjaRod(body.inv_key, { id: fyrri.id, nr: fyrri.number || null, stada: drog ? 'DRAFT' : 'SENT', upphaed: Math.round(Number(fyrri.amountIncludingVat)), manudir: u.manudir, at: new Date().toISOString(), by });
      return { ok: true, var_til: true, ham: drog ? 'drog' : 'krafa', nr: fyrri.number || null, id: fyrri.id, merkt, ath: `Reikningurinn var þegar til frá fyrri tilraun (${kr(fyrri.amountIncludingVat)}). Ekkert nýtt var stofnað.` };
    }
    const sed = new Set((Array.isArray(body.sed) ? body.sed : []).map(String));
    const nyr = skyldir.find((i) => !sed.has(String(i.id)));
    if (nyr) throw new Villa(409, `Í Payday er kominn reikningur sem þú hefur ekki séð: ${heitiReiknings(nyr)}, ${kr(nyr.amountIncludingVat)}. Lokaðu glugganum og opnaðu hann aftur.`, 'skyldir');
    if (ham === 'krafa') { const eftir = await haldidEftir(u.worksite, u.pct); if (eftir) throw new Villa(409, eftir + ' Stofnaðu drög og lagaðu upphæðina í Payday.', 'geymslufe'); }
    const fylgiskjal = await saekjaFylgiskjal(u, idar);
    const vidskiptavinur = (await finnaVidskiptavin(u.kt)) || (await stofnaVidskiptavin(u.kt, u.d));
    const reikningur = smidaReikning({ ...u, vidskiptavinur, ham, dags, gjalddagi, eindagi });
    // Skráð ÁÐUR en reikningurinn er stofnaður: tapist svarið finnst hann aftur þótt drögin breytist á meðan. Bregðist skráningin fer ekkert.
    await merkja(body.inv_key, { payday_tilraun: { kt: u.kt, upphaed: u.total, tilvisun: reikningur.reference, dags, at: new Date().toISOString() } });
    let ut, anRafraens = false;
    try { ut = await senda(reikningur, fylgiskjal); }
    catch (e) {
      // Móttakandinn tekur ekki við rafrænum reikningi: Payday hafnar öllu. Sent án hans, krafan og pósturinn standa.
      if (e.ovist || !reikningur.createElectronicInvoice || !/electronic invoice/i.test(e.txt || '')) throw e;
      reikningur.createElectronicInvoice = false; anRafraens = true;
      ut = await senda(reikningur, fylgiskjal);
    }
    losaMa = false;   // héðan í frá er reikningurinn til
    const skra = { id: ut.id, nr: ut.number || null, stada: ham === 'krafa' ? 'SENT' : 'DRAFT', upphaed: u.total, manudir: u.manudir, at: new Date().toISOString(), by };
    const merkt = await merkjaRod(body.inv_key, skra);
    if (merkt) losaMa = true;
    return {
      ok: true, ham, nr: skra.nr, id: skra.id, merkt, an_rafraens: anRafraens, fylgiskjal: !!fylgiskjal,
      netfang: reikningur.sendEmail ? vidskiptavinur.netfang : null, rafraent: reikningur.createElectronicInvoice,
      ath: merkt ? null : 'Reikningurinn er kominn í Payday en röðin merktist ekki hér. Ekki stofna hann aftur.',
    };
  } catch (e) {
    if (e.ovist) losaMa = false;
    else if (e.gate === 'hafnad') await merkja(body.inv_key, { payday_tilraun: null }).catch(() => {});   // víst að ekkert varð til
    throw e;
  } finally { if (losaMa) await losa(u); }
}

const svar = (s, b) => ({ statusCode: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, body: JSON.stringify(b) });
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return svar(405, { error: 'POST aðeins' });
  if (!SUPABASE_URL || !SUPABASE_KEY) return svar(500, { error: 'Supabase env vantar' });
  // Neyðarrofi varðarins opnar öll föll; þetta stofnar kröfur og lokast þá í staðinn.
  if (require('./_vord').SLOKKT) return svar(503, { error: 'Innskráningarvörðurinn er óvirkur, svo ekki er hægt að stofna reikninga héðan' });
  let body; try { body = JSON.parse(event.body || '{}'); } catch (_) { return svar(400, { error: 'Ógilt JSON' }); }
  try {
    if (body.action === 'athuga') return svar(200, await athuga(body));
    if (body.action === 'stofna') return svar(200, await stofna(body));
    return svar(400, { error: 'óþekkt aðgerð' });
  } catch (e) { return svar(e.status || 502, { error: String(e.message || e).slice(0, 500), gate: e.gate || null }); }
};
exports.dagsetningar = dagsetningar;
exports.reikningsupphaed = reikningsupphaed;

// ── Vörður: STRANGT. Fallið stofnar reikninga, svo óinnskráður fær 401 (sjá _vord.js) ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'payday-senda', krefst: true }); }
