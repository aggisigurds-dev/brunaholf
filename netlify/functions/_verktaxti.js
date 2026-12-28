// _verktaxti.js — tímataxti verks á þjóninum (28.12.2026): reglan í js/taxtar.js + tímasaga verksins úr Tímaveru.
// Tímarnir eru aðeins sóttir þegar hvorki Verðskrá né eldri drög gefa taxta: verk með tíma fyrir T.NY_FRA er eldra verk og fær
// ekki taxta nýrra verka. Bregðist lesturinn fer villan upp, svo drög verða aldrei til á röngum taxta.
const T = require('../../js/taxtar.js');
/** get: fall sem sækir PostgREST-slóð og skilar röðum. */
async function verktaxti(get, ws, pg, drog) {
  const t = T.fyrir(pg, drog);
  if (t.ur !== 'sjalfgefinn' || t.dv !== T.DV) return t;
  const alias = await get(`project_aliases?select=canonical_name,alias&canonical_name=eq.${encodeURIComponent(ws)}`);
  const nofn = [...new Set([ws, ...alias.filter((a) => a.canonical_name === ws).map((a) => a.alias)].filter(Boolean))];
  const listi = nofn.map((n) => '"' + String(n).replace(/(["\\])/g, '\\$1') + '"').join(',');
  const eldri = await get(`timavera_entries?select=date&project=in.(${encodeURIComponent(listi)})&date=gte.2000-01-01&date=lt.${T.NY_FRA}-01&limit=1`);
  return T.fyrir(pg, drog, eldri.map((e) => String(e.date).slice(0, 7)));
}
module.exports = { verktaxti };
