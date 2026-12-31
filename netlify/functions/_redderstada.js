// _redderstada.js — er Redder í takt? (31.12.2026)
//
// Áður réð aldur nýjasta reikningsins einn og daglega heilsan sagði „🔴 Redder 16 daga gömul — uppfæra" þótt allir reikningar væru
// inni: Redder hafði einfaldlega engan sent. Nú er pósturinn („Sölureikningur NNNNNN" frá redder.is) borinn við redder_invoices.
//   ólesinn reikningur eldri en 36 klst → stale, og númerið er nefnt
//   lesarinn (luna-bridge, 30 mín fresti) hefur ekki keyrt → aldur síðustu keyrslu ræður
//   annars fresh, sama hve langt er síðan Redder sendi reikning
'use strict';

const FRESTUR_MS = 36 * 3600e3;
const numer = (s) => { const m = /\d{5,}/.exec(String(s || '')); return m ? m[0].replace(/^0+/, '') : null; };

// postar: [{subject, received_at}] · reikningar: [{invoice_nr}] · null í öðru hvoru = lestur brást → null (gamla reglan ræður)
function olesnir(postar, reikningar, nu = Date.now()) {
  if (!Array.isArray(postar) || !Array.isArray(reikningar)) return null;
  const inni = new Set(reikningar.map((r) => numer(r.invoice_nr)).filter(Boolean));
  const ut = new Set();
  for (const p of postar) {
    const n = numer(p.subject);
    if (n && !inni.has(n) && nu - Date.parse(p.received_at) > FRESTUR_MS) ut.add(n);
  }
  return [...ut].sort();
}

function redderStada({ postar, reikningar, aldurLesara, aldurReiknings, statusFor, nu }) {
  const o = olesnir(postar, reikningar, nu);
  if (o == null) return { status: statusFor(aldurReiknings), olesnir: null };
  if (o.length) return { status: 'stale', olesnir: o };
  return { status: statusFor(aldurLesara), olesnir: [] };
}

module.exports = { olesnir, redderStada };
