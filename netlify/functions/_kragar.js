// _kragar.js — les kragastærð úr Ajour-skráningu (Agnar 04.12.2026).
//
// „við rukkum aukalega í efniskostnað ef það er notast við kraga í Ajour, kanski gleymist að setja þann kostnað
//  inn í efnislistann undir efni."
//
// Kraginn stendur í frjálsum texta skráningarinnar (Subject), skrifaður á marga vegu — mælt 04.12.2026:
// „55 Kragi", „Kragi 82mm", „kragi 090mm", „kragi.75mm/30mm", „Kragi82mm.", „Kraggi 90mm", „110 mm kragi",
// „Stærð gats 110mmKragi 110mm", „Kragi 75mmStarfsmaður 16 …". Á Orkureit er hann líka í flokknum
// („Orkur. Niðurfall með kraga 110+"). Fallið skilar stærðinni í mm, eða null þegar hún verður ekki lesin
// (þá sýnir Efnislistinn textann svo maður meti sjálfur). Engin ágiskun: aðeins tala sem stendur VIÐ orðið kragi.

// Erlendir starfsmenn skrifa á ensku (mælt 04.12.2026: „wraps“, „borðar“) — „collar“ telst líka kragi.
const KRAGI = /krag|collar/i;

function kragaStaerd(subject) {
  const s = String(subject || '').toLowerCase().replace(/\s+/g, ' ');
  if (!KRAGI.test(s)) return null;
  // Tala Á UNDAN orðinu: „55 kragi", „110 mm kragi", „55mm kragi", „110mmkragi"
  let m = s.match(/(?:^|[^\d])(\d{2,3})\s*(?:mm|m)?\.?\s*(?:krag|collar)/);
  // Tala Á EFTIR orðinu: „kragi 82mm", „kragi.75mm/30mm", „kragi82mm", „kraggi 90mm", „kragi. 50mm", „kragi 090mm"
  if (!m) m = s.match(/(?:krag+|collar)[a-zíáéóúýðþæö]*[\s.:]*0?(\d{2,3})(?!\d)/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 20 && n <= 400 ? n : null;
}

// Er skráningin kragi? Texti eða flokkur nefnir kraga.
function erKragi(subject, flokkur) {
  return KRAGI.test(String(subject || '')) || KRAGI.test(String(flokkur || ''));
}

// Verðskrárlína fyrir stærð („Kragi 55mm") eða null ef stærðin er ekki í verðskrá.
function verdskraLina(staerd, materials) {
  if (!staerd) return null;
  const label = `Kragi ${staerd}mm`;
  for (const s of materials || []) for (const it of (s.items || [])) if (it.label === label) return { label, price: it.price };
  return null;
}

// Raðir (Done-skráningar) → { 'verk|YYYY-MM': { stk: { 'Kragi 55mm': {n, price} }, ovist: [{texti, sn}] , alls } }
function flokka(rows, alias, materials) {
  const out = {};
  for (const r of rows || []) {
    if (!erKragi(r.subject, r.category_group)) continue;
    const d = String(r.checked_date || r.execution_date || '');
    if (!/^\d{4}-\d{2}/.test(d)) continue;
    const verk = (alias && alias[r.project_name]) || r.project_name;
    const k = `${verk}|${d.slice(0, 7)}`;
    const o = (out[k] = out[k] || { stk: {}, ovist: [], alls: 0 });
    o.alls++;
    const st = kragaStaerd(r.subject);
    const v = verdskraLina(st, materials);
    if (v) { const x = (o.stk[v.label] = o.stk[v.label] || { n: 0, price: v.price }); x.n++; }
    else o.ovist.push({ texti: [r.subject, r.category_group].filter(Boolean).join(' · ').slice(0, 120), sn: r.serial_number || null, staerd: st });
  }
  return out;
}

module.exports = { kragaStaerd, erKragi, verdskraLina, flokka };
