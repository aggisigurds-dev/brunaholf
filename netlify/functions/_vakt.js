// _vakt.js — samþykkið sem ræsir Verkefnavaktina (10.12.2026, Agnar: „Já, tengdu hana").
//
// AF HVERJU: vaktin vinnur verk hauslaust á tölvu Agnars, svo `assigned_agent='vakt'` eitt og sér ræsir hana aldrei.
// Aðeins innskráður stjórnandi fær skrifað dálkinn
// `verkefnalisti.vakt`, og samþykkið er bundið EFNINU: breytist titill, lýsing, athugasemd, vefur eða skjámynd eftir
// á, passar hash-ið ekki og vaktin tekur verkið ekki.
//
// SAMA FALL er í slokkvitaeki/netlify/functions/_vakt-hash.cjs og luna-bridge/vakt-hash.js. Próf allra þriggja bera
// það við sama fasta gildi — breytist eitt verða hin að fylgja.
'use strict';
const crypto = require('crypto');

function myndir(r) {
  if (Array.isArray(r.request_image_urls) && r.request_image_urls.length) return r.request_image_urls.map(String);
  return r.request_image_url ? [String(r.request_image_url)] : [];
}

function efnisHash(r) {
  const efni = [String(r.title || ''), String(r.description || ''), String(r.feedback || ''), String(r.vefur || ''), myndir(r)];
  return crypto.createHash('sha256').update(JSON.stringify(efni)).digest('hex');
}

const VAKT_VEFIR = ['slokkvitaeki', 'brunaholf'];
const GREIN_RE = /^vakt\/[A-Za-z0-9._\-\/]{1,80}$/;   // aðeins greinar vaktarinnar — aldrei master/main
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = { myndir, efnisHash, VAKT_VEFIR, GREIN_RE, UUID_RE };
