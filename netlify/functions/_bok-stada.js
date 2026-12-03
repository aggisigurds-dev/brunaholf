// _bok-stada.js — reiknar „Stöðu“ bókhaldsins (03.12.2026, Agnar: „einhverskonar dashboard með ganginn“).
// Hreint fall: sömu bankafærslur og Banki-sýnin, svo tölurnar geti ekki rekist á. Félögin eru ALDREI lögð saman.
'use strict';

const FELOG = [['brunaholf', 'Brunahólf', 1], ['slokkvitaeki', 'Brunahólf Slökkvitæki', 5]]; // þriðja: fyrsti mánuður 2026 (yfirtaka í maí)
const STODUR = ['parad', 'tillaga', 'vantar', 'skyring'];
const REDDER_KT = '4307181500';

const pct = (a, b) => (b ? Math.round((100 * a) / b) : null); // ekkert til að mæla = null, aldrei 0 % eða 100 %
const tom = () => ({ n: 0, kr: 0 });
const baeta = (x, kr) => { x.n++; x.kr += kr; };

/* „Tilbúið“ = útborgun sem þarf skjal eða skýringu og hefur tengt skjal. Færslur sem þarfnast skýringar teljast EKKI
 * tilbúnar. „Skjöl tengd“ er þrengra hlutfallið sem Banki-sýnin sýnir (án skýringafærslnanna). */
function summa(faerslur) {
  const t = { alls: tom(), parad: tom(), tillaga: tom(), vantar: tom(), skyring: tom(), stadfest_n: 0 };
  for (const f of faerslur) {
    if (!(f.upphaed < 0) || !STODUR.includes(f.stada_skjals)) continue;
    const kr = -f.upphaed;
    baeta(t.alls, kr); baeta(t[f.stada_skjals], kr);
    if (f.stada_skjals === 'parad' && f.por && f.por.hvernig === 'stadfest') t.stadfest_n++;
  }
  t.pct_kr = pct(t.parad.kr, t.alls.kr);
  t.pct_n = pct(t.parad.n, t.alls.n);
  t.tengd_pct_kr = pct(t.parad.kr, t.alls.kr - t.skyring.kr);
  return t;
}

const erFyrirtaeki = (kt) => /^[4-7]\d{9}$/.test(String(kt || ''));

/* Birgjar sem eiga greiðslur án skjals. Aðeins lögaðilar og færslur sem eiga að hafa reikning: einstaklingar og laun
 * komast aldrei á listann. */
function birgjalisti(faerslur, birgjar) {
  const slod = {};
  (birgjar || []).forEach((b) => { if (b.kt && /^https:\/\//.test(b.gatt_url || '')) slod[b.kt] = b.gatt_url; });
  const h = {};
  for (const f of faerslur) {
    if (!(f.upphaed < 0) || f.tegund !== 'skjal' || !erFyrirtaeki(f.motadili_kt) || !STODUR.includes(f.stada_skjals)) continue;
    const x = h[f.motadili_kt] || (h[f.motadili_kt] = { kt: f.motadili_kt, nafn: f.motadili || f.motadili_kt, alls_n: 0, parad_n: 0, tillaga_n: 0, vantar_n: 0, vantar_kr: 0, fra: null, til: null, url: slod[f.motadili_kt] || null });
    x.alls_n++;
    if (f.stada_skjals === 'parad') x.parad_n++;
    if (f.stada_skjals === 'tillaga') x.tillaga_n++;
    if (f.stada_skjals === 'vantar') {
      x.vantar_n++; x.vantar_kr += -f.upphaed;
      if (!x.fra || f.bokunardagur < x.fra) x.fra = f.bokunardagur;
      if (!x.til || f.bokunardagur > x.til) x.til = f.bokunardagur;
    }
  }
  return Object.values(h).filter((x) => x.vantar_n).sort((a, b) => b.vantar_kr - a.vantar_kr);
}

function reikna(o) {
  const ar = o.ar, nu = o.nu || new Date();
  const sidasti = ar < nu.getUTCFullYear() ? 12 : ar > nu.getUTCFullYear() ? 0 : nu.getUTCMonth() + 1;
  const felog = FELOG.map(([felag, heiti, fyrsti]) => {
    const F = (o.faerslur || []).filter((f) => f.felag === felag);
    const reikningar = (o.reikningar || []).filter((r) => r.felag === felag).map((r) => {
      const rf = F.filter((f) => f.reikningur === r.numer);
      const dagar = rf.map((f) => f.bokunardagur).sort();
      const flutt = rf.map((f) => f.created_at || '').sort().pop() || null;
      const s = summa(rf);
      return { numer: r.numer, heiti: r.heiti || null, n: rf.length, fra: dagar[0] || null, til: dagar[dagar.length - 1] || null, flutt, pct_kr: s.pct_kr, vantar_n: s.vantar.n };
    });
    const manudir = [];
    for (let m = ar === 2026 ? fyrsti : 1; m <= sidasti; m++) {
      const man = String(m).padStart(2, '0');
      const s = summa(F.filter((f) => f.bokunardagur.slice(5, 7) === man));
      manudir.push({ man, pct_kr: s.pct_kr, alls_n: s.alls.n, parad_n: s.parad.n, vantar_n: s.vantar.n, skyring_n: s.skyring.n, tillaga_n: s.tillaga.n });
    }
    const kort = tom();
    F.forEach((f) => { if (f.tegund === 'kortagreidsla' && f.upphaed < 0) baeta(kort, -f.upphaed); });
    const rd = summa(F.filter((f) => f.motadili_kt === REDDER_KT));
    return { felag, heiti, faerslur_n: F.length, stada: summa(F), reikningar, manudir, kort, redder: { alls: rd.alls, parad: rd.parad, pct_kr: rd.pct_kr }, birgjar: birgjalisti(F, o.birgjar) };
  });
  return { ar, felog, innlestur: o.innlestur || null };
}

module.exports = { reikna, summa, birgjalisti };
