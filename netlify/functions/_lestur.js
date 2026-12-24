// _lestur.js — lestur sem má reyna aftur (24.12.2026). Notað af krofu-yfirlit-bru.js og fjarmal-yfirlit.js.
//
// Lestur sem brást einu sinni undir álagi gaf tugmilljónum of háa kröfutölu (20.12.2026). Reynt er tvisvar bregðist netið eða svari
// hinn endinn 408, 429 eða 5xx. Villa í fyrirspurninni sjálfri (annað 4xx) er ekki endurtekin: hún svarar eins aftur.
// AÐEINS fyrir GET: skrif mega aldrei fara tvisvar.
'use strict';
async function saekjaTvisvar(url, opt) {
  for (let i = 1; ; i++) {
    let r = null, villa = null;
    try { r = await fetch(url, opt); } catch (e) { villa = e; }
    if (r && (r.ok || i > 1 || !(r.status >= 500 || r.status === 408 || r.status === 429))) return r;
    if (villa && i > 1) throw villa;
    await new Promise((ok) => setTimeout(ok, 250));
  }
}
module.exports = { saekjaTvisvar };
