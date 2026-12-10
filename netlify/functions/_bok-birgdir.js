// _bok-birgdir.js — hreinar reglur birgðaniðurbrotsins (03.12.2026). Engin netköll hér.
//
// Þrennt skiptir máli:
//  1. Einingaverð = línuupphæð ÷ magn. `einingarverd` á skjalinu er oft verð FYRIR afslátt.
//  2. Sum skjöl hafa línur án VSK, önnur með. Það er mælt á hverju skjali; stemmi hvorugt er ekkert lagt til.
//  3. Tvær aðskildar birgðaskrár: vorur (Slökkvitæki) og bh_vorur (Brunahólf). Auðkennin fara í sinn reitinn
//     hvort (vara_id / bh_vara_id) og blandast aldrei.
'use strict';

const FLOKKANIR = ['lager', 'kostnadur', 'verk'];
const HANDLINA = 1000; // handbættar línur byrja hér, svo þær rekist aldrei á línur skjalsins

const tala = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null : +v);
const aura = (v) => Math.round(v * 100) / 100;
const linurSkjals = (f) => (Array.isArray(f && f.linur) ? f.linur : []);

function vskGrunnur(f) {
  const l = linurSkjals(f);
  if (!l.length) return { grunnur: 'engar', studull: null, summa: 0 };
  const summa = aura(l.reduce((s, x) => s + (tala(x && x.upphaed) || 0), 0));
  const an = tala(f.upphaed_an_vsk), med = tala(f.upphaed);
  const naerri = (a) => a !== null && a !== 0 && Math.abs(summa - a) <= Math.max(2, Math.abs(a) * 0.005);
  if (naerri(an)) return { grunnur: 'an', studull: 1, summa };
  if (naerri(med) && an) return { grunnur: 'med', studull: an / med, summa };
  return { grunnur: 'stemmir_ekki', studull: null, summa };
}

/* Af hverju má EKKI færa þetta skjal í birgðir? null = það má. */
function faerAstaeda(f) {
  if (!f.felag) return 'Veldu fyrst félag á skjalinu.';
  if (f.felag !== 'slokkvitaeki' && f.felag !== 'brunaholf') return 'Óþekkt félag.';
  if (f.tvitak_af) return 'Skjalið er tvítak og færist ekki í birgðir.';
  if (f.stada === 'hunsad') return 'Skjalið telst ekki með og færist ekki í birgðir.';
  if (f.tegund !== 'reikningur' && f.tegund !== 'kvittun') return 'Aðeins reikningar og kvittanir færast í birgðir.';
  if ((f.gjaldmidill || 'ISK') !== 'ISK') return 'Erlendir reikningar fara um Innflutning, þar sem gengi og aðflutningsgjöld reiknast.';
  return null;
}

const ord = (s) => String(s || '').toLowerCase().split(/[^0-9a-záðéíóúýþæö]+/).filter((o) => o.length >= 3);
/* Líklegar vörur eftir heiti. Aðeins tillaga: ekkert er valið sjálfkrafa út frá nafni. */
function likar(lysing, vorur, n) {
  const a = new Set(ord(lysing));
  if (!a.size) return [];
  return (vorur || []).map((v) => {
    const b = new Set(ord(v.nafn));
    let sam = 0; b.forEach((o) => { if (a.has(o)) sam++; });
    return { id: v.id, stig: b.size ? sam / Math.min(a.size, b.size) : 0, sam };
  }).filter((x) => x.sam > 0 && x.stig >= 0.34).sort((x, y) => y.stig - x.stig || y.sam - x.sam).slice(0, n || 4).map((x) => x.id);
}

const minnisLykill = (vorunr, lysing) => (vorunr ? 'nr:' + String(vorunr).trim().toLowerCase() : 't:' + String(lysing || '').trim().toLowerCase().replace(/\s+/g, ' '));

/* Línur skjalsins + handbættar, með vistuðum úrskurðum. munad = fyrri tengingar sama seljanda (nýjast fyrst).
 * kort = bok_birgja_vara fyrir seljandann (vörunúmer→flokkun/vara/undirflokkur/stuðull); forflokkar óvistaðar línur. */
function linuListi(f, vistadar, munad, vorur, kort) {
  const g = vskGrunnur(f);
  const eftirNr = new Map((vistadar || []).map((v) => [v.lina_nr, v]));
  const minni = new Map();
  (munad || []).forEach((m) => { const k = minnisLykill(m.vorunr, m.lysing); if (m.vara_id && !minni.has(k)) minni.set(k, m.vara_id); });
  const til = new Set((vorur || []).map((v) => v.id));
  const kortMap = new Map((kort || []).map((k) => ['nr:' + String(k.vorunr || '').trim().toLowerCase(), k]));
  const bh = f.felag === 'brunaholf';
  const kt = /^\d{10}$/.test(String(f.seljandi_kt || ''));
  const ein = (nr, grunnl, v, handbaett) => {
    const faert = !!(v && v.faert_at);
    const magn = faert || handbaett ? tala(v.magn) : tala(grunnl.magn);
    const upp = faert || handbaett ? tala(v.upphaed_an_vsk) : (g.studull !== null && tala(grunnl.upphaed) !== null ? aura(tala(grunnl.upphaed) * g.studull) : null);
    const lysing = (handbaett ? v.lysing : grunnl.lysing) || '', vorunr = (handbaett ? v.vorunr : grunnl.vorunr) || null;
    const m = minni.get(minnisLykill(vorunr, lysing));
    const kr = vorunr ? kortMap.get('nr:' + String(vorunr).trim().toLowerCase()) : null;
    const flokkun = (v && v.flokkun) || (kr ? kr.flokkun : null); // vistuð flokkun ræður; annars kortið
    return {
      nr, id: v ? v.id : null, handbaett, lysing, vorunr, magn, upphaed_an_vsk: upp,
      a_skjali: handbaett ? null : tala(grunnl.upphaed),
      einingaverd: magn > 0 && upp !== null ? aura(upp / magn) : null,
      flokkun, vara_id: (v && (bh ? v.bh_vara_id : v.vara_id)) || (kr && flokkun === 'lager' && bh ? kr.bh_vara_id : null) || null, ny_vara: !!(v && v.ny_vara),
      undirflokkur_tillaga: !v && kr && kr.flokkun === 'kostnadur' ? (kr.undirflokkur || null) : null,
      ur_korti: !!(kr && !v), kort_studull: kr ? tala(kr.studull) : null,
      sjalfvirk: bh && kt && !!vorunr, // varan finnst eða stofnast eftir vörunúmeri birgis við færslu
      uppfaera_kaupverd: !!(v && v.uppfaera_kaupverd), byrja_fra_null: !!(v && v.byrja_fra_null),
      faert_at: (v && v.faert_at) || null, faert_af: (v && v.faert_af) || null, faert_i: faert ? (v.bh_hreyfing_id ? 'brunaholf' : 'slokkvitaeki') : null,
      munad: m && til.has(m) ? m : null, likar: likar(lysing, vorur),
    };
  };
  const ut = linurSkjals(f).map((l, i) => ein(i, l || {}, eftirNr.get(i), false));
  (vistadar || []).filter((v) => v.lina_nr >= HANDLINA).sort((a, b) => a.lina_nr - b.lina_nr).forEach((v) => ut.push(ein(v.lina_nr, {}, v, true)));
  return ut;
}

/* Yfirfer innsenda úrskurði. Magn og upphæð lína SKJALSINS koma alltaf af skjalinu, aldrei úr vafranum.
 * Skilar { radir } (til vistunar í bok_birgdalinur) eða { villa }. Færðar línur eru ekki snertar. */
function yfirfaraLinur(f, innsendar, vistadar, vorur) {
  if (!Array.isArray(innsendar) || !innsendar.length) return { villa: 'Engar línur sendar' };
  if (innsendar.length > 300) return { villa: 'Of margar línur' };
  const nuna = new Map(linuListi(f, vistadar, [], vorur).map((l) => [l.nr, l]));
  const til = new Set((vorur || []).map((v) => v.id));
  const radir = [], sed = new Set();
  for (const x of innsendar) {
    const nr = Number(x && x.nr);
    if (!Number.isInteger(nr) || nr < 0 || sed.has(nr)) return { villa: 'Ógilt línunúmer' };
    sed.add(nr);
    const l = nuna.get(nr);
    if (l && l.faert_at) continue;
    if (!l && nr < HANDLINA) return { villa: 'Línan er ekki á skjalinu' };
    const handbaett = nr >= HANDLINA;
    const flokkun = x.flokkun || null;
    if (flokkun && !FLOKKANIR.includes(flokkun)) return { villa: 'Flokkun á að vera lager, kostnadur eða verk' };
    const vara = flokkun === 'lager' && !x.ny_vara && x.vara_id ? Number(x.vara_id) : null;
    if (vara && !til.has(vara)) return { villa: 'Varan er ekki til í birgðaskrá félagsins' };
    let magn, upp, lysing, vorunr;
    if (handbaett) {
      lysing = String(x.lysing || '').trim().slice(0, 200); magn = tala(x.magn); upp = tala(x.upphaed_an_vsk); vorunr = String(x.vorunr || '').trim().slice(0, 60) || null;
      if (!lysing || !(magn > 0) || !(upp > 0)) return { villa: 'Handbætt lína þarf lýsingu, magn og upphæð án VSK' };
    } else { lysing = l.lysing.slice(0, 200); magn = l.magn; upp = l.upphaed_an_vsk; vorunr = l.vorunr; }
    radir.push({
      kostnadur_id: f.id, lina_nr: nr, seljandi_kt: f.seljandi_kt || null, vorunr, lysing, magn, upphaed_an_vsk: upp, flokkun,
      ...(f.felag === 'brunaholf' ? { bh_vara_id: vara } : { vara_id: vara }), ny_vara: flokkun === 'lager' && !!x.ny_vara,
      uppfaera_kaupverd: flokkun === 'lager' && !!x.uppfaera_kaupverd, byrja_fra_null: flokkun === 'lager' && !!x.byrja_fra_null,
    });
  }
  return { radir };
}

/* Er vistuð lína tilbúin til færslu? Skilar texta með því sem vantar, annars null. */
function linaVantar(l, felag) {
  if (l.flokkun !== 'lager') return 'ekki merkt sem lagervara';
  if (!l.vara_id && !l.ny_vara && !l.sjalfvirk) return 'vöru vantar';
  if (!(l.magn > 0)) return 'magn vantar';
  if (felag !== 'brunaholf' && l.magn !== Math.trunc(l.magn)) return 'magn þarf að vera heil tala';
  if (!(l.upphaed_an_vsk > 0)) return 'upphæð án VSK er óþekkt';
  return null;
}

module.exports = { FLOKKANIR, HANDLINA, vskGrunnur, faerAstaeda, likar, linuListi, yfirfaraLinur, linaVantar };
