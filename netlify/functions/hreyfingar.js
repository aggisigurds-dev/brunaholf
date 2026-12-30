// hreyfingar.js — Hreyfingaryfirlit (customer account-movements / statement).
//
//   GET /api/hreyfingar[?ar=2026]
//     → { generated_at, today, ar, totals, customers[] }
//     ar valfrjálst: movements utan ársins síast frá (date = útgáfudagur/greiðsludagur/
//     bankadagur); hver viðskiptavinur fær opening_balance (staða við áramót, reiknuð af
//     ÖLLUM eldri hreyfingum, óháð síu) svo árslistinn byrji á réttum upphafsstað.
//
// ONE running account statement per customer that matches the accounting ledger
// (Payday / Viðskiptakröfur). All amounts are MEÐ VSK (`upphaed_total`).
//
//   • DEBET  = invoices issued in Payday (+ manual rows). Positive = reikningur;
//              negative = kreditnóta (Kreditreikningur). A Kreditfærður is the
//              positive twin that the kreditnóta reverses (net 0).
//   • KREDIT = Payday-registered payments (status Greitt/Greidd) on greidsla_date.
//   • STAÐA  = Σdebet − Σkredit  ==  Σ ógreiddir reikningar (m.vsk), sama tala og Skuldunautar.
//              24.12.2026: hvað telst ógreitt kemur úr K.utistandandi (_krofu-flokkun.js). Reikningur sem er
//              falinn í Kröfu yfirliti sést áfram, en fær eigin mótfærslu (via 'falid') í stað þess að hanga inni
//              í stöðunni; sama gildir um „✓ Greitt“ ('handvirkt') og greiðslu sem fannst í banka ('bankatenging').
//
// Dagsetning hverrar reikningslínu er ÚTGÁFUDAGUR, ekki gjalddagi (13.12.2026 —
// sbr. reference_invoices_landsbankinn_spegill: gjalddagi færir des.-reikninga yfir
// á næsta ár og skekkir ártalið/mánuðinn). gjalddagi/greidsla_date eru varaleið þegar
// útgáfudagur vantar (gömul handskráð röð).
//
// Bank inflows (`bok_bankafaerslur`, felag='brunaholf', matched by kt) eru MIXED inn
// í sama lista til upplýsinga en breyta EKKI stöðu (AR-staðan miðast við reikningsstöðu).
// 13.12.2026: skipt úr gömlu `bank_transactions` (dó út 15.06.2026, og bar ENGA
// félags-síu — gat lekið Slökkvitækis-færslum inn í Brunahólfs-yfirlitið) yfir í
// `bok_bankafaerslur`, sem er lifandi heimildin núna (sjá project_email_body_backfill/
// project_brunaholf_uppgjor_20261211 minni).

const K = require('./_krofu-flokkun');
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const digits = (s) => String(s || '').replace(/\D/g, '');
const lc = (s) => String(s || '').trim().toLowerCase();
// Status vocabulary is MIXED: Payday-API rows are English UPPERCASE
// (PAID/SENT/CANCELLED/CREDIT/DRAFT); Landsbanki + manual rows are Icelandic
// (Greidd/Ógreidd/Greitt/Drög). Match by substring so BOTH are handled — an
// exact-string match silently broke this page (PAID → un-credited → staða blew
// up to gross invoiced). Keep these in sync with debtors.js + krofur-yfirlit.js.
const isDraft = (st) => /draft|dr[öo]g/i.test(st);
// NB the „ó/o" negation prefix: „ógreitt/ógreidd" = UNPAID, must NOT match paid.
const isPaid = (st) => K.erGreiddStada(st);   // sama próf og allar peningasíður (UNPAID og hlutagreitt er ekki greitt)
const isCancelled = (st) => /cancel|afturk|felld|[óo]gild/i.test(st); // CANCELLED / afturkallað
const isCredit = (st, amt) => /credit|kredit/i.test(st) || amt < 0;  // CREDIT / kreditnóta
const INV_SOURCES = new Set(['payday', 'tekjur_sheet_manual']);
const amountOf = (r) => (+r.upphaed_total || +r.hofudstoll || 0); // m.vsk preferred

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return resp(204, '', cors());
  if (!SUPABASE_URL || !SUPABASE_KEY) return json(500, { error: 'Supabase env missing' });
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });

  const q = event.queryStringParameters || {};
  const ar = /^\d{4}$/.test(String(q.ar || '')) ? String(q.ar) : null;

  let invoices, bank;
  try {
    invoices = await fetchAll('invoices',
      'select=id,tilvisun,kt_greidanda,customer_name,utgafudagur,gjalddagi,hofudstoll,upphaed_total,status,greidsla_date,source');
    bank = await fetchAll('bok_bankafaerslur',
      'select=id,motadili,motadili_kt,upphaed,bokunardagur,skyring,skyring_greidslu,tilvisunarnr&felag=eq.brunaholf&upphaed=gt.0');
  } catch (e) { return json(502, { error: e.message }); }
  // 15.12.2026 (Agnar: „ósamræmi á hreyfingarlista"): handvirkt „✓ Greitt" úr Kröfu yfirliti (krofur_yfirlit_meta.paid) ræður líka hér —
  // sama regla og Kröfu yfirlit, Skuldunautar (debtors.js) og Hreyfingarlisti verkkaupa. Án þess sýndi þessi listi reikning sem ógreiddan
  // (Payday segir SENT) meðan Hreyfingarlistinn á verkkaupa sýndi hann greiddan, og staðan á sama fyrirtæki var tvær tölur.
  // Lestur má bregðast: þá gildir Payday-staðan ein og sér, eins og áður.
  // 24.12.2026: líka `hidden`. Skuldunautar telja falda ekki, en hér héngu þeir inni (10.140.380 á móti 5.969.053 sama dag).
  const [meta, eldriBanki] = await Promise.all([
    fetchAll('krofur_yfirlit_meta', 'select=inv_key,paid,hidden&or=(paid.is.true,hidden.is.true)').catch(() => []),
    fetchAll('bank_transactions', 'select=trans_date,amount,text,description,kt_counterparty&amount=gt.0').catch(() => []),
  ]);
  const falid = new Set(meta.filter((x) => x.hidden && !x.paid).map((x) => x.inv_key));
  const U = K.utistandandi({ invoices, uppgert: new Set(meta.map((x) => x.inv_key)), bok: bank, bank: eldriBanki });

  const today = new Date().toISOString().slice(0, 10);
  const cust = new Map(); // kt -> { kt, names{}, mv:[] }
  const pick = (kt, name) => {
    let c = cust.get(kt);
    if (!c) cust.set(kt, c = { kt, names: {}, mv: [] });
    const n = (name || '').trim();
    if (n) c.names[n] = (c.names[n] || 0) + 1;
    return c;
  };
  const refOf = (r) => (r.tilvisun ? String(r.tilvisun).replace(/\.0$/, '') : ('#' + r.id));

  // ---- invoices → debits + Payday-paid credits (m.vsk) ----
  // Skip Landsbanki kröfur as DEBITS (they are the bank-claim twin of a Payday
  // invoice — same money, would double-bill); their cash shows via bank inflows.
  for (const r of invoices) {
    if (!INV_SOURCES.has(lc(r.source)) || U.tvifarar.has(K.invKey(r))) continue;   // handskráð röð sem er sami reikningur og Payday-röðin
    const st = lc(r.status);
    if (isDraft(st)) continue;
    const kt = digits(r.kt_greidanda); if (!kt) continue;
    const amt = amountOf(r); if (!amt) continue;
    const c = pick(kt, r.customer_name);
    // A CANCELLED invoice and its CREDIT note are equal-and-opposite twins that
    // net to 0 in the balance; we keep both as debit/credit rows (so staða stays
    // correct) but flag `cancelled` so it doesn't inflate gross_invoiced.
    const credit = isCredit(st, amt);
    const cancelled = isCancelled(st);
    const kind = credit ? (amt < 0 ? 'kreditnota' : 'kreditfaersla') : 'reikningur';
    // 16.10.2026 (Agnar: „opna reikningana úr hreyfingarlistanum"): src=payday → viðmótið gerir röðina að hlekk á /api/payday-invoice-pdf.
    // 13.12.2026: útgáfudagur ræður (ekki gjalddagi — sjá haus-athugasemd).
    c.mv.push({ date: r.utgafudagur || r.gjalddagi || r.greidsla_date || null, kind, ref: refOf(r), delta: amt, via: null, text: null, cancelled, src: lc(r.source) || null });
    if (isPaid(st) && amt > 0) {
      c.mv.push({ date: r.greidsla_date || r.utgafudagur || r.gjalddagi || null, kind: 'greidsla', ref: refOf(r), delta: -amt, via: 'payday', text: null, src: lc(r.source) || null });
    } else if (amt > 0 && !credit && !cancelled) {
      // Payday segir enn ógreitt en krafan er ekki útistandandi: mótfærsla með skýringu, svo reikningurinn sjáist og staðan stemmi við Skuldunauta.
      // Greiðsludagur handmerktra er óþekktur: sama varaleið og Hreyfingarlisti verkkaupa (gjalddagi). Kreditfærður fær enga: kreditnótan er mótfærslan.
      const s = U.stada.get(r.id) || {}, enn = 'Payday segir enn ' + (r.status || 'ógreitt');
      const dags = r.greidsla_date || r.gjalddagi || r.utgafudagur || null;
      const mot = s.tegund === 'uppgert' && falid.has(K.invKey(r)) ? { date: dags, via: 'falid', text: 'Falinn í Kröfu yfirliti, ekki talinn útistandandi — ' + enn }
        : s.tegund === 'uppgert' ? { date: dags, via: 'handvirkt', text: 'Merkt greitt handvirkt — ' + enn }
        : s.tegund === 'bank' ? { date: s.banki.date || dags, via: 'bankatenging', text: 'Greiðsla fannst í banka — ' + enn } : null;
      if (mot) c.mv.push({ kind: 'greidsla', ref: refOf(r), delta: -amt, src: lc(r.source) || null, ...mot });
    }
  }

  // ---- bank inflows → informational rows mixed into the ledger ----
  let unmatchedInflow = 0;
  for (const b of bank) {
    const kt = digits(b.motadili_kt);
    const amt = +b.upphaed || 0; if (!amt) continue;
    if (!kt || !cust.has(kt)) { unmatchedInflow += amt; continue; }
    cust.get(kt).mv.push({ date: b.bokunardagur || null, kind: 'banki', ref: null, delta: -amt, via: 'banki', text: b.skyring_greidslu || b.skyring || '' });
  }

  const ym = (d) => (d ? String(d).slice(0, 7) : null);
  const yearOf = (d) => (d ? String(d).slice(0, 4) : null);
  const customers = [];
  let allBalanceToday = 0, inneign = 0;
  const erFalid = (m) => m.via === 'falid';   // mótfærsla falins reiknings: heldur stöðunni réttri en er EKKI greiðsla (24.12.2026)
  for (const c of cust.values()) {
    let best = '', bestN = -1;
    for (const [n, k] of Object.entries(c.names)) if (k > bestN) { best = n; bestN = k; }
    const mvAll = c.mv.filter(m => m.date).sort((a, b) =>
      a.date < b.date ? -1 : a.date > b.date ? 1 : (b.delta - a.delta));
    if (!mvAll.length) continue;

    // Keyrt yfir ALLT (óháð ?ar=) svo m.balance á hverri röð og lokastaðan í DAG séu alltaf réttar.
    let invCumAll = 0, payCumAll = 0;
    for (const m of mvAll) {
      if (m.kind === 'greidsla') payCumAll += -m.delta;
      else if (m.kind !== 'banki') invCumAll += m.delta;
      m.balance = Math.round(invCumAll - payCumAll);
    }
    const balanceToday = Math.round(invCumAll - payCumAll);
    // Inneign = kreditnóta án reiknings í skránni. Eigi kúnninn líka falda, ógreidda reikninga er hún aðeins það sem stendur út af þeim.
    const falidAlls = Math.round(mvAll.filter(erFalid).reduce((s, m) => s - m.delta, 0));
    inneign += Math.max(0, -(balanceToday + falidAlls));
    allBalanceToday += balanceToday;   // heildarskuld ALLRA fyrirtækja — talið ÁÐUR en ársían fellir einhver þeirra burt

    // ?ar=ÁÁÁÁ: aðeins hreyfingar þess árs birtast; opening_balance = staðan sem fylgdi inn í árið.
    const mvYear = ar ? mvAll.filter(m => yearOf(m.date) === ar) : mvAll;
    if (!mvYear.length) continue;   // ekkert hjá þessu fyrirtæki þetta ár — balance þess er samt talið að ofan
    let openingInv = 0, openingPay = 0, openingFalid = 0;
    if (ar) for (const m of mvAll) { if (yearOf(m.date) >= ar) break; if (m.kind === 'greidsla') { openingPay += -m.delta; if (erFalid(m)) openingFalid += -m.delta; } else if (m.kind !== 'banki') openingInv += m.delta; }
    const opening_balance = Math.round(openingInv - openingPay);

    // staða = Σinvoiced − Σpaid (Payday), AÐEINS innan valda árs (eða alls ef ekkert ár valið); bank rows upplýsing.
    let invCum = 0, payCum = 0, bankCum = 0, grossInv = 0, credited = 0, falidCum = 0;
    const monthsMap = {};
    for (const m of mvYear) {
      if (m.kind === 'banki') {
        bankCum += -m.delta;            // tally only — does not change staða
      } else if (m.kind === 'greidsla') {
        payCum += -m.delta;
        if (erFalid(m)) falidCum += -m.delta;
      } else {
        invCum += m.delta;
        if (m.delta >= 0 && m.kind === 'reikningur' && !m.cancelled) grossInv += m.delta;
        if (m.delta < 0) credited += -m.delta;
      }
      const k = ym(m.date); const mo = monthsMap[k] || (monthsMap[k] = { ym: k });
      mo.cum_invoiced = Math.round(openingInv + invCum);
      mo.cum_paid = Math.round(openingPay - openingFalid + payCum - falidCum);
    }
    const months = Object.values(monthsMap).sort((a, b) => a.ym < b.ym ? -1 : 1);

    customers.push({
      kt: c.kt, name: best || ('kt ' + c.kt),
      opening_balance,
      invoiced: Math.round(invCum), gross_invoiced: Math.round(grossInv),
      credited: Math.round(credited), paid: Math.round(payCum - falidCum),
      falid_kr: Math.round(falidCum), falid_n: mvYear.filter(erFalid).length, falid_alls: falidAlls,   // faldir í Kröfu yfirliti: hvorki greiddir né taldir útistandandi
      bank_paid: Math.round(bankCum),
      balance: Math.round(opening_balance + invCum - payCum),   // staða í lok valds árs (= balance_today þegar ar = yfirstandandi/vantar)
      balance_today: balanceToday,                              // raunveruleg staða núna, óháð ?ar=
      n_invoices: mvYear.filter(m => m.kind === 'reikningur').length,
      n_payments: mvYear.filter(m => m.kind === 'greidsla' && !erFalid(m)).length,
      n_bank: mvYear.filter(m => m.kind === 'banki').length,
      first_date: mvYear[0].date, last_date: mvYear[mvYear.length - 1].date,
      months, movements: mvYear,
    });
  }

  customers.sort((a, b) => b.balance_today - a.balance_today || b.gross_invoiced - a.gross_invoiced);

  const totals = {
    customer_count: customers.length,
    invoiced: customers.reduce((s, c) => s + c.invoiced, 0),
    paid: customers.reduce((s, c) => s + c.paid, 0),
    bank_paid: customers.reduce((s, c) => s + c.bank_paid, 0),
    balance: Math.round(allBalanceToday),   // heildarstaða í DAG, YFIR ÖLL FYRIRTÆKI — óháð ?ar= (líka þau sem ársían felur úr listanum)
    falid_kr: customers.reduce((s, c) => s + c.falid_kr, 0), falid_n: customers.reduce((s, c) => s + c.falid_n, 0),
    ogreitt: Math.round(U.kr), ogreitt_n: U.n,   // sama tala og /api/debtors
    inneign: Math.round(inneign),
    unmatched_inflow: Math.round(unmatchedInflow),
  };

  return json(200, {
    generated_at: new Date().toISOString(), today, ar, totals, customers,
    note: 'Staða = ógreiddir reikningar (m.vsk), sama regla og Skuldunautar: reikningur sem er falinn eða merktur greiddur í Kröfu yfirliti fær eigin mótfærslu. Bankainnborganir eru sýndar með í listanum til upplýsinga en breyta EKKI stöðu (séu þær ekki enn skráðar greiddar í Payday er það merki um að uppfæra þurfi stöðuna).'
      + (ar ? ' Síað á ' + ar + ' — opening_balance er staðan sem fylgdi inn í árið; balance er staðan í lok þess (eða í dag ef árið er yfirstandandi); balance_today er alltaf raunveruleg staða núna.' : ''),
  });
};

async function fetchAll(table, qs) {
  const out = []; let from = 0;
  for (;;) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${qs}`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`,
        Range: `${from}-${from + 999}`, 'Range-Unit': 'items' },
    });
    if (!r.ok) throw new Error(`${table}: ${r.status} ${(await r.text()).slice(0, 200)}`);
    const page = await r.json();
    out.push(...page);
    if (page.length < 1000) break;
    from += 1000;
  }
  return out;
}
function cors() { return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type' }; }
function json(s, p) { return resp(s, JSON.stringify(p), { 'content-type': 'application/json', ...cors() }); }
function resp(statusCode, body, headers) { return { statusCode, headers, body }; }

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'hreyfingar' }); }
