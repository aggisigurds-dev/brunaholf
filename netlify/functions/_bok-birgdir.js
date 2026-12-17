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

/* Stærðir úr heiti: „6 kg" og „6 ltr" eru sama stærð á slökkvitæki, „750 ml" = 0,75 l, „150x300" mál skiltis. */
function staerdir(s) {
  const t = String(s || '').toLowerCase(), ut = new Map();
  const baeta = (k, v) => { if (!ut.has(k)) ut.set(k, new Set()); ut.get(k).add(v); };
  for (const m of t.matchAll(/(\d+)\s*x\s*(\d+)/g)) baeta('mal', m[1] + 'x' + m[2]);
  for (const m of t.matchAll(/(\d+(?:[.,]\d+)?)\s*(kg|ltr|lítrar|lítra|lítr|ml|mm|volt|ah|l|v)(?![a-záðéíóúýþæö0-9])/g)) {
    const n = parseFloat(m[1].replace(',', '.'));
    if (m[2] === 'mm') baeta('mm', n);
    else if (m[2] === 'v' || m[2] === 'volt') baeta('v', n);
    else if (m[2] === 'ah') baeta('ah', n);
    else baeta('magn', m[2] === 'ml' ? n / 1000 : n);
  }
  return ut;
}
/* true = sama tegund stærðar á báðum og engin sameiginleg tala → ekki sama varan. */
function staerdirStangast(a, b) {
  for (const [k, v] of a) { const w = b.get(k); if (w && ![...v].some((x) => w.has(x))) return true; }
  return false;
}
const staerdSameiginleg = (a, b) => [...a].some(([k, v]) => { const w = b.get(k); return !!w && [...v].some((x) => w.has(x)); });

/* Líklegar vörur eftir heiti. Aðeins tillaga: ekkert er valið sjálfkrafa út frá nafni. */
function likar(lysing, vorur, n) {
  const a = new Set(ord(lysing));
  if (!a.size) return [];
  const sa = staerdir(lysing);
  return (vorur || []).filter((v) => !staerdirStangast(sa, staerdir(v.nafn))).map((v) => {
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

/* ── Tillaga um flokkun og vöru ─────────────────────────────────────────────────────────────────────────────────
 * Reglur birgdastjori-agentsins: (a) kostnaður, (b) endursöluvara á lager, (c) keypt í verk. AÐEINS tillaga með
 * ástæðu: ekkert er valið, vistað eða fært fyrr en maður samþykkir. Ekkert sem styður úrskurð → engin tillaga. */
// „afsl." inni í heiti vöru (afsláttur á línunni) er ekki gjaldlína; aðeins lína sem BYRJAR á afslætti.
const GJALDLINA = /færslugjald|seðilgjald|sléttun|^\s*afsl|flutning|sendingar(kostnað|gjald)|póstburð|akstur|vinna\b|útkall|leiga|þjónustugjald|úrvinnslugjald|umsýslu|tollskýrsl|vátrygg|bank charge|freight|shipping|fob fee/i;
const EKKI_VARA = new Set(['stk', 'með', 'fyrir', 'sett', 'pakka', 'afsl', 'afsláttur', 'nýtt']);
const ADGERDAFLOKKUR = { rekstur: 'rekstur', bill: 'bíll', hugbunadur: 'hugbúnaður', verkstaedi: 'verkstæði', skrifstofa: 'skrifstofa' };
const HEIMILISFANG = /[a-záðéíóúýþæö]{2,}(vegur|vegi|gata|götu|stræti|braut|höfði|höfða|holt|hraun|tún|túni|múli|múla|bakki|bakka|ás|hlíð|brekka|brekku|vellir|völlum|garður|garði)\s+\d+/i;
const EKKI_LAGERVARA = ['Þjónusta', 'Vinna og akstur', 'Leiga'];

const stofn = (w) => w.replace(/^flúorfr.*/, 'flúorlaust');
// „CO₂ 5 kg. Slökkvitæki", „Kolsýrutæki" og „koldíoxíð" eru sama efnið.
const samheiti = (s) => String(s || '').toLowerCase().replace(/co[₂2]/g, ' kolsýra ').replace(/kolsýrutæki/g, ' kolsýra slökkvitæki ').replace(/koldíoxíð/g, ' kolsýra ');
const voruord = (s) => ord(samheiti(s).replace(/\d+(?:[.,]\d+)?\s*(kg|ltr|ml|mm|l|v)\b/g, ' ')).map(stofn).filter((w) => !EKKI_VARA.has(w) && !/^\d+$/.test(w));
// Fylgihlutur, merking eða þjónusta er aðeins lögð til nefni línan hann sjálf: „5 kg kolsýrutæki" er ekki „slanga fyrir 5 kg".
const FYLGIHLUTUR = ['slanga', 'horn', 'krani', 'standur', 'sökkull', 'límplati', 'miði', 'miðar', 'skilti', 'festing', 'festiól', 'sía', 'botn', 'millistykki', 'þéttihringur', 'pinni', 'innsigli', 'stútur', 'skápur', 'hosuklemma', 'þrif', 'förgun', 'álhimna'];
const fylgirOvart = (voruheiti, lysing) => FYLGIHLUTUR.some((h) => samheiti(voruheiti).includes(h) && !samheiti(lysing).includes(h)) 
  || (/vatnsúð/i.test(lysing) && !/vatnsúð/i.test(voruheiti)) || (samheiti(lysing).includes('kolsýra') && !samheiti(voruheiti).includes('kolsýra'));
const sama = (x, y) => x === y || (Math.min(x.length, y.length) >= 5 && (x.includes(y) || y.includes(x)));

/* Sterk og EIN besta samsvörun eftir heiti og stærð, annars null. Sjaldgæf orð vega þyngst: „slökkvitæki" er í
 * tugum heita, „flúorlaust" í einu. */
function besta(lysing, vorur) {
  const lo = [...new Set(voruord(lysing))];
  if (!lo.length) return null;
  const skra = (vorur || []).filter((v) => !EKKI_LAGERVARA.includes(v.flokkur)).map((v) => ({ v, o: [...new Set(voruord(v.nafn))], s: staerdir(v.nafn) }));
  const tidni = new Map();
  const vaegi = (w) => { if (!tidni.has(w)) tidni.set(w, skra.filter((p) => p.o.some((x) => sama(x, w))).length); return tidni.get(w) ? 1 / tidni.get(w) : 0; };
  const sl = staerdir(lysing);
  const summa = (a) => a.reduce((s, w) => s + vaegi(w), 0);
  const allsL = summa(lo);
  const stig = skra.filter((p) => !staerdirStangast(sl, p.s) && !fylgirOvart(p.v.nafn, lysing)).map((p) => {
    const hitt = p.o.filter((w) => lo.some((x) => sama(x, w))), linaHitt = lo.filter((x) => p.o.some((w) => sama(x, w)));
    if (!hitt.length) return null;
    const st = staerdSameiginleg(sl, p.s);
    return { id: p.v.id, fjoldi: hitt.length, st, stig: 0.5 * summa(linaHitt) / allsL + 0.5 * summa(hitt) / summa(p.o) + (st ? 0.2 : 0) + (p.v.virkt === false ? -0.05 : 0) };
  }).filter(Boolean).sort((a, b) => b.stig - a.stig);
  const [a, b] = stig;
  if (!a || a.stig < 0.65 || !(a.st || a.fjoldi >= 2) || (b && a.stig - b.stig < 0.1)) return null;
  return a.id;
}

/* linur = linuListi(…) · saga = fyrri flokkaðar línur sama seljanda (nýjast fyrst). Skilar línunum með `tillaga`. */
function tillogur(f, linur, vorur, saga) {
  const til = new Set((vorur || []).map((v) => v.id));
  const bh = f.felag === 'brunaholf';
  const fyrri = new Map();
  for (const x of saga || []) { const k = minnisLykill(x.vorunr, x.lysing); if (x.flokkun && !fyrri.has(k)) fyrri.set(k, x); }
  const verkSkjal = f.flokkur === 'verk' || !!f.verkbeidni_id;
  const lagerSkjal = f.flokkur === 'lager' || f.undirflokkur === 'vorur_endursala';

  return linur.map((l) => {
    if (l.faert_at) return l;
    const h = fyrri.get(minnisLykill(l.vorunr, l.lysing));
    const birgisvara = bh && l.vorunr && f.seljandi_kt ? (vorur || []).find((v) => v.birgi_kt === f.seljandi_kt && String(v.vorunr || '').trim().toLowerCase() === String(l.vorunr).trim().toLowerCase()) : null;
    const eftirHeiti = l.lysing && !GJALDLINA.test(l.lysing) ? besta(l.lysing, vorur) : null;
    let vara = null, varaAstaeda = null;
    if (l.munad) { vara = l.munad; varaAstaeda = 'sama vara tengd áður hjá þessum seljanda'; }
    else if (birgisvara) { vara = birgisvara.id; varaAstaeda = 'sama vörunúmer birgis'; }
    else if (eftirHeiti) { vara = eftirHeiti; varaAstaeda = 'heiti og stærð passa'; }

    let t = null;
    const nidurstada = (flokkun, vissa, astaeda) => ({ flokkun, vissa, astaeda });
    if (l.flokkun) t = null;                                                   // vistuð eða úr korti: ekkert að leggja til
    else if (GJALDLINA.test(l.lysing || '')) t = nidurstada('kostnadur', 'há', 'gjald eða þjónusta, ekki vara');
    else if (h) t = nidurstada(h.flokkun, 'há', 'sama lína frá sama seljanda áður');
    else if (verkSkjal) t = nidurstada('verk', 'há', 'skjalið er merkt verki');
    else if (HEIMILISFANG.test(String(f.tilvisun || '').replace(/helluhrauni?\s*10/gi, ''))) t = nidurstada('verk', 'veik', 'heimilisfang í tilvísun reikningsins'); // okkar eigið hús er ekki verk
    else if (vara && !ADGERDAFLOKKUR[f.flokkur]) t = nidurstada('lager', lagerSkjal ? 'há' : 'veik', 'varan er í birgðaskránni');
    else if (lagerSkjal) t = nidurstada('lager', 'veik', 'skjalið er flokkað sem vörur til endursölu');
    else if (ADGERDAFLOKKUR[f.flokkur]) t = nidurstada('kostnadur', 'veik', 'skjalið er flokkað sem ' + ADGERDAFLOKKUR[f.flokkur]);
    else if (f.flokkur === 'efni' && !bh) t = nidurstada('kostnadur', 'veik', 'efni til eigin nota');

    // Vara aðeins þar sem hún skiptir máli: lagerlína (tillaga eða val) sem hefur enga vöru.
    const lager = (t ? t.flokkun : l.flokkun) === 'lager';
    const bydaVoru = lager && !l.vara_id && !l.ny_vara && vara && til.has(vara);
    if (bydaVoru) t = Object.assign(t || { flokkun: null }, { vara_id: vara, vara_astaeda: varaAstaeda });
    return Object.assign({}, l, { tillaga: t });
  });
}

module.exports = { FLOKKANIR, HANDLINA, vskGrunnur, faerAstaeda, likar, staerdir, besta, tillogur, linuListi, yfirfaraLinur, linaVantar };
