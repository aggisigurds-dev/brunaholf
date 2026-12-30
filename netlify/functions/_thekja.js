'use strict';
// Þekja skýrslu og reiknings per félag og ár (Jarvis „Pör", Veiðin). Grunnurinn er v_bundle_coverage, sem sér aðeins
// app-sölur, Payday og skýrslur með customer_base_id. Mælt 17.12.2026: 132 af 144 „vantar reikning" áttu reikning á skrá
// (customer_documents, Stólpi/Drive), skýrslur án customer_base_id (brunakerfi_skyrslur og staðtengd skjöl) sáust ekki
// fullkreditfærð sala er enginn reikningur og afturkölluð Payday-krafa (CANCELLED/CREDIT) ekki heldur.

const tolur = (s) => String(s || '').replace(/\D/g, '');
const fjarhaed = (n) => Math.abs(Number(n) || 0);
const bunkar = (a, n) => { const out = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; };

// Reikningur er úttekt aðeins með Akstri eða Skýrslugerð, annars búðarsala (regla 16.12.2026). Línulaus reikningur telur:
// innihaldið er óþekkt en reikningurinn er til.
const UTTEKTARLINA = /akstur|sk[ýy]rslug/i;
const BRUNAKERFISLINA = /brunakerf|brunaviðv/i;

function leidretta(radir, g) {
  const kreditad = new Map();
  for (const k of g.kredit || []) kreditad.set(k.credit_of, (kreditad.get(k.credit_of) || 0) + fjarhaed(k.samtals));
  const onyt = (s) => s.is_credit || (kreditad.has(s.id) && kreditad.get(s.id) >= fjarhaed(s.samtals) - 1);

  const solur = new Map();                                   // kt|tegund → sölur ársins
  const onytNumer = new Set();
  for (const s of g.solur || []) {
    const k = tolur(s.customer_kt) + '|' + s.source;
    if (!solur.has(k)) solur.set(k, []);
    solur.get(k).push(s);
    if (onyt(s) && s.num != null) onytNumer.add(String(s.num));
  }
  const linur = new Map();
  for (const l of g.linur || []) {
    if (!linur.has(l.reikningur_nr)) linur.set(l.reikningur_nr, []);
    linur.get(l.reikningur_nr).push(String(l.lysing || ''));
  }
  const skjol = new Map();                                   // base_id → gildir reikningar á skrá
  for (const d of g.skjol || []) {
    if (d.is_duplicate || d.stolpi_stada === 'kreditfaert' || d.stolpi_stada === 'kreditreikningur') continue;
    if (d.amount != null && Number(d.amount) <= 0) continue;
    if (d.invoice_number != null && onytNumer.has(String(d.invoice_number))) continue;
    if (!skjol.has(d.customer_base_id)) skjol.set(d.customer_base_id, []);
    skjol.get(d.customer_base_id).push(d);
  }
  const passar = (d, kind) => {
    const l = linur.get(d.invoice_number);
    return !l || l.some((t) => (kind === 'brunakerfi' ? BRUNAKERFISLINA : UTTEKTARLINA).test(t));
  };
  // Skýrslur sem sýnin sér ekki af því þær eru tengdar staðnum en ekki félaginu: 'base_id|tegund'.
  const skyrslur = new Set((g.skyrslur || []).map((x) => x.base_id + '|' + x.kind));
  const payday = new Set((g.payday || []).map((p) => tolur(p.kt)));
  const til = new Set((radir || []).map((r) => r.base_id + '|' + r.kind));
  const felog = new Map((g.felog || []).map((f) => [f.id, f]));
  const allarRadir = (radir || []).slice();
  for (const k of skyrslur) {                                // skýrsla án nokkurrar raðar: órukkuð heimsókn sem hvergi sást
    if (til.has(k)) continue;
    const [id, kind] = k.split('|'), base_id = Number(id);
    const systir = (radir || []).find((r) => r.base_id === base_id), f = felog.get(base_id) || {};
    allarRadir.push(Object.assign({ felag: f.nafn || null, kt: f.kennitala || null, rekstrarfelag: f.rekstrarfelag || null, yr: g.ar },
      systir || {}, { base_id, kind, has_report: true, has_invoice: false, stada: 'vantar_reikning' }));
  }

  const ut = [];
  for (const r of allarRadir) {
    const s = solur.get(tolur(r.kt) + '|' + r.kind) || [];
    const hefurSkyrslu = !!r.has_report || skyrslur.has(r.base_id + '|' + r.kind);
    const hefurSolu = !!r.has_invoice && !(s.length && s.every(onyt));
    const iPayday = tolur(r.kt).length === 10 && payday.has(tolur(r.kt));
    // Payday-raðirnar standa í sínum flokki; reikningur á skrá bjargar aðeins röð sem annars teldist órukkuð.
    const aSkra = !hefurSolu && hefurSkyrslu && !iPayday && (skjol.get(r.base_id) || []).some((d) => passar(d, r.kind));
    let stada;
    if (hefurSkyrslu && (hefurSolu || aSkra)) stada = 'klarad';
    else if (hefurSkyrslu) stada = iPayday ? 'reikn_payday' : 'vantar_reikning';
    else if (hefurSolu) stada = 'vantar_skyrslu';
    else continue;                                           // eini reikningurinn kreditfærður og engin skýrsla: ekkert par
    ut.push(Object.assign({}, r, { has_report: hefurSkyrslu, has_invoice: hefurSolu || aSkra, billed_payday: iPayday, reikningur_a_skra: aSkra, stada }));
  }
  return ut;
}

// saekja(path) → ALLAR raðir PostgREST-fyrirspurnar (fallið flettir sjálft í 1000-raða síðum).
async function allar(saekja, slod) {
  const ut = [];
  for (let fra = 0; fra < 50000; fra += 1000) {
    const sida = await saekja(`${slod}&limit=1000&offset=${fra}`);
    ut.push(...(sida || []));
    if (!sida || sida.length < 1000) break;
  }
  return ut;
}

async function thekja(saekja, ar) {
  const [radir, solur, kredit, skjol, bkr, lausar, payday] = await Promise.all([
    allar(saekja, `v_bundle_coverage?yr=eq.${ar}&select=*&order=base_id.asc,kind.asc`),
    allar(saekja, `solur?status=eq.final&source=in.(uttekt,brunakerfi)&created_at=gte.${ar}-01-01&created_at=lt.${ar + 1}-01-01&select=id,num,customer_kt,source,samtals,is_credit&order=id.asc`),
    allar(saekja, 'solur?status=eq.final&is_credit=is.true&credit_of=not.is.null&select=credit_of,samtals&order=id.asc'),
    allar(saekja, `customer_documents?doc_type=eq.reikningur&year=eq.${ar}&customer_base_id=not.is.null&select=customer_base_id,invoice_number,amount,stolpi_stada,is_duplicate&order=id.asc`),
    allar(saekja, `brunakerfi_skyrslur?year=eq.${ar}&status=eq.final&select=customer_base_id,fyrirtaeki_id&order=id.asc`),
    allar(saekja, `customer_documents?doc_type=in.(uttektarskyrsla,brunakerfi)&year=eq.${ar}&customer_base_id=is.null&fyrirtaeki_id=not.is.null&is_duplicate=not.is.true&select=fyrirtaeki_id,doc_type&order=id.asc`),
    allar(saekja, `payday_invoices_slokk?status=not.in.(CANCELLED,CREDIT)&created_date=gte.${ar}-01-01&created_date=lt.${ar + 1}-01-01&select=kt&order=id.asc`),
  ]);

  const an = [...new Set(bkr.filter((b) => !b.customer_base_id).concat(lausar).map((b) => b.fyrirtaeki_id).filter(Boolean))];
  const stadir = an.length ? await allar(saekja, `fyrirtaeki?id=in.(${an.join(',')})&select=id,customer_base_id&order=id.asc`) : [];
  const stadBase = new Map(stadir.map((f) => [f.id, f.customer_base_id]));
  const skyrslur = bkr.map((b) => ({ base_id: b.customer_base_id || stadBase.get(b.fyrirtaeki_id), kind: 'brunakerfi' }))
    .concat(lausar.map((d) => ({ base_id: stadBase.get(d.fyrirtaeki_id), kind: d.doc_type === 'brunakerfi' ? 'brunakerfi' : 'uttekt' })))
    .filter((x) => x.base_id);

  // Nöfn þeirra félaga sem sýnin á enga röð fyrir.
  const iSyn = new Set(radir.map((r) => r.base_id));
  const nyir = [...new Set(skyrslur.map((x) => x.base_id).filter((id) => !iSyn.has(id)))];
  const felog = nyir.length ? await allar(saekja, `customers_base?id=in.(${nyir.join(',')})&select=id,nafn,kennitala,rekstrarfelag&order=id.asc`) : [];

  // Línurnar aðeins fyrir félögin sem gætu átt reikning á skrá.
  const kreditadar = new Set(kredit.map((k) => k.credit_of));
  const kreditKt = new Set(solur.filter((s) => kreditadar.has(s.id)).map((s) => tolur(s.customer_kt)));
  const vantar = new Set(radir.filter((r) => r.stada === 'vantar_reikning' || r.kind === 'brunakerfi' || kreditKt.has(tolur(r.kt))).map((r) => r.base_id)
    .concat(skyrslur.map((x) => x.base_id)));
  const numer = [...new Set(skjol.filter((d) => vantar.has(d.customer_base_id) && d.invoice_number).map((d) => String(d.invoice_number)))];
  const linur = (await Promise.all(bunkar(numer, 40).map((b) => allar(saekja,
    `reikningslinur?reikningur_nr=in.(${encodeURIComponent(b.map((n) => '"' + n.replace(/["\\]/g, '') + '"').join(','))})&select=reikningur_nr,lysing&order=id.asc`)))).flat();

  return leidretta(radir, { ar, solur, kredit, skjol, linur, skyrslur, felog, payday });
}

// ÁRAMÓT (30.12.2026): órukkuð skýrsla hættir ekki að vera órukkuð 1. janúar. Hvert ár frá RUKK_FRA (sama ár og biðröðin í kerfi-kort.js)
// er talið sér og raðirnar lagðar saman; hver röð ber sitt ár í `yr`.
const RUKK_FRA = 2026;
const arabil = (til) => ({ fra: RUKK_FRA, til: Math.max(RUKK_FRA, Number(til) || RUKK_FRA) });
async function thekjaFra(saekja, til) {
  const { fra, til: sidast } = arabil(til), ar = [];
  for (let y = fra; y <= sidast; y++) ar.push(y);
  return (await Promise.all(ar.map((y) => thekja(saekja, y)))).flat();
}

module.exports = { leidretta, thekja, thekjaFra, arabil, RUKK_FRA };
