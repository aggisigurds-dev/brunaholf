// _efnislisti-lestur.js — les efni og tíma úr fylgiskjali Brunahólfsreiknings (Efnislisti, NLSH-uppgjör, gatastærðatalning; PDF eða xlsx).
// Lína gildir aðeins þegar einingaverð × magn = samtala línunnar, og skjalið aðeins þegar summa línanna stemmir við reikninginn
// (án eða með VSK, 5 % geymslufé, eða 5/10/15/20 % afsláttur). Annars skilar velja() null og ekkert er birt (Agnar 30.12.2026).
'use strict';

const STAERD = /(\d{3,4})-(\d{3,4}) mm/, STAERD_HEIL = /^\d{3,4}-\d{3,4} mm$/;
// Listaverð eldvarnarborða: sumar talningar hafa borðana í vinstri dálki þar sem kragarnir eru annars.
const BORDAR = { 2652: '32mm', 3126: '40mm', 3576: '55mm', 4215: '63mm', 4692: '75mm', 4860: '82mm', 5616: '90mm', 6162: '110mm', 8220: '125mm', 9874: '160mm', 15776: '200mm' };
const TIMAR = /^(Dagvinna|Yfirvinna|Eftirvinna|Næturvinna|Helgarvinna|Viðgerð\/þétting|Verkstjórn|Skjölun)/;

function tala(c) {
  c = String(c).replace(/−/g, '-').replace(/["\s]|kr\.?|klst|stk|m$/g, '');
  if (!/^-?\d[\d.,]*$/.test(c)) return null;
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(c)) return Number(c.replace(/[.,]/g, ''));
  if (c.includes(',') && c.includes('.')) c = c.lastIndexOf('.') > c.lastIndexOf(',') ? c.replace(/,/g, '') : c.replace(/\./g, '').replace(',', '.');
  const n = Number(c.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

// Textabútar síðu → raðir af reitum eftir hnitum.
function radir(butar) {
  const o = butar.filter((b) => b.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const ut = []; let r = [], y = null;
  for (const b of o) {
    if (y !== null && Math.abs(b.y - y) > Math.max(2, b.h * 0.35)) { ut.push(r); r = []; y = null; }
    r.push(b); if (y === null) y = b.y;
  }
  if (r.length) ut.push(r);
  return ut.map((q) => {
    q.sort((a, b) => a.x - b.x);
    const reitir = []; let sidast = null;
    for (const b of q) {
      const bil = sidast ? b.x - (sidast.x + sidast.w) : 0;
      if (sidast && bil < Math.max(3.5, b.h * 0.6)) reitir[reitir.length - 1] += (bil > b.h * 0.12 || /\s$/.test(sidast.s) || /^\s/.test(b.s) ? ' ' : '') + b.s.trim();
      else reitir.push(b.s.trim());
      sidast = b;
    }
    return reitir.map((x) => x.replace(/\s+/g, ' ').trim());
  });
}

async function pdfRadir(buf) {
  const pdf = require('pdf-parse/lib/pdf-parse.js');
  const sidur = [];
  await pdf(buf, { pagerender: async (page) => {
    const t = await page.getTextContent({ normalizeWhitespace: true, disableCombineTextItems: true });
    const nr = sidur.length; sidur.push([]);
    sidur[nr] = radir(t.items.map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.hypot(i.transform[2], i.transform[3]) || i.height || 8 })));
    return '';
  } });
  return sidur.flatMap((s, nr) => s.map((r) => [nr, r]));
}

const gat = (s) => { const m = String(s).match(STAERD); return m ? `Göt Ø${+m[1]}-${+m[2]} mm` : null; };

function hreinsa(l) {
  l = l.normalize('NFC').replace(/[\u0000-\u001f\u00ad\u200b-\u200f\ufeff]/g, '');
  if (/^\s*(\S\s+){6,}/.test(l)) l = l.trim().split(/\s{2,}/).map((o) => o.replace(/\s/g, '')).join(' ');   // gisinn texti: „P l a s t“
  if (/[A-ZÁÐÉÍÓÚÝÞÆÖ]{4}/.test(l) && !/[a-záðéíóúýþæö]{2}/.test(l)) l = l.slice(0, 1) + l.slice(1).toLowerCase();
  l = l.replace(/[░▒▓]+/g, '').replace(/(^|\s)(stk\.?|plata|líter)(?=\s|$)/g, ' ').trim()
    .replace(/^\d\.\d+\s*|Beðnir að vinna.*|Bara \d.*$/g, '').replace('Eldvaranr', 'Eldvarnar').replace('Dagvinna Eldvarnatæknir', 'Dagvinna')
    .replace(/st[áåa]lr[oö]r/g, 'stálrör').replace('loftsstokkar', 'loftstokkar').replace(/\s*=\s*hanskar.*|\s*\(hanskar.*?\)/, '')
    .replace(/\s+—\s+lengdarmetri/, ' (m)').replace(/^Ø?0(?=\d\d-)/, 'Ø').replace(/(\d) \d\.\d+ (?=\D)/, '$1 ').replace(/ [\d,.]+ [\d,.]+$/, '')
    .replace(/^Brunalokanir á stærðum Ø0*(\d+-\d+)$/, 'Göt Ø$1 mm').replace(/Golf\//g, 'Gólf/').replace('kostnađur', 'kostnaður')
    .replace(/ þriðja aðila \d+$/, ' þriðja aðila').replace(/^ekinn km\.?/i, 'Akstur (km)').replace(/^Brunatækniráðgjafi$/, 'Dagvinna brunatækniráðgjafa')
    .replace(/55mm (Rúlla|m)$/, (_, e) => (e === 'm' ? '55mm (m)' : '55mm')).replace(/ ~\d+$| \(\d+$/, '').replace(/\s+/g, ' ').replace(/^[\s|-]+|[\s|-]+$/g, '');
  return l.slice(0, 1).toUpperCase() + l.slice(1);
}

// raðir [síða, reitir] → [{ lysing, magn, samtals }]
function lesaRadir(R) {
  const allt = R.map(([, c]) => c.join(' ')).join('\n'), L = [];
  const talning = /Gatastærð|RAFMAGN/.test(allt), nlsh = allt.includes('verkþættir');
  const baeta = (lysing, magn, samtals) => L.push({ lysing, magn, samtals });
  if (talning) {
    const p0 = Math.min(...R.filter(([, c]) => /Gatastærð|RAFMAGN/.test(c.join(' '))).map(([p]) => p));
    const haegri = { gat: [], bond: [] }; let hamur = '';
    for (const [p, c] of R) {
      if (p < p0) continue;
      const j = c.join(' ');
      if (/Gatastærðir|RAFMAGN/.test(j)) { hamur = 'gat'; continue; }
      if (/Bönd.*Kragar/.test(j)) { hamur = 'bond'; continue; }
      const u = c.map(tala).filter((x) => x !== null);
      let heiti = null;
      if (hamur === 'gat') {
        const st = c.filter((x) => STAERD_HEIL.test(x));
        if (st.length === 2) haegri.gat.push(st[1]);
        if (st.length && c[0] === st[0]) heiti = gat(st[0]);
        else if (!st.length && u.length >= 2 && /kr/.test(j) && !/Samtals/.test(j)) heiti = haegri.gat.length ? gat(haegri.gat.shift()) : '?';
      } else if (hamur === 'bond') {
        const st = c.filter((x) => /^\d+mm$/.test(x));
        if (st.length === 2) haegri.bond.push(st[1]);
        if (st.length && c[0] === st[0]) heiti = 'Eldvarnarkragi ' + st[0];
        else if (!st.length && u.length >= 2 && u[0] > 1000 && !/Samtals/.test(j)) heiti = 'Eldvarnarborði/kítti ' + (haegri.bond.shift() || '?');
        if (heiti && BORDAR[u[0]]) heiti = 'Eldvarnarborði/kítti ' + BORDAR[u[0]];
        if (heiti && u[0] === 9300) heiti = 'Línuþéttingar';
      }
      if (heiti && u.length >= 3 && u[2] > 0) baeta(heiti, Math.abs(u[0] * u[1] * 1.24 - u[2]) <= 2 ? u[1] : null, u[2]);
    }
    return L;
  }
  let fyrri = '';
  for (const [, c] of R) {
    const j = c.join(' '), n = c.map(tala), v = n.map((x, i) => [i, x]).filter(([, x]) => x !== null);
    if (!v.length) { fyrri = j; continue; }
    const heiti = c.filter((x, i) => n[i] === null && !/^([\s"kr.,–-]*|Klst\.|Stk\.|[\d. ]+)$/.test(x)).join(' ').trim();
    if (/samtals|vsk|þar af|alls|dagsetning|^kt|tímagjald/.test(heiti.toLowerCase())) { fyrri = ''; continue; }
    const T = v[v.length - 1][1];
    if (nlsh) {
      if (v.length >= 5 && T && heiti) {
        const verd = v.slice(0, 4).map(([, x]) => x).find((x) => x > 5000);
        const q = verd ? v.slice(0, -2).reverse().find(([, x]) => x && Math.abs(verd * x - T) <= Math.max(3, verd * 0.0515)) : null;
        if (q) {
          let a = /Ø|0\d\d-|raufa|kraga|Rafm/i.test(heiti) ? heiti : fyrri + ' ' + heiti, m = q[1];
          if (j.includes('2.11')) { a = 'Frágangur raufa m. stokkum (m)'; m = Math.round(T / verd * 100) / 100; }
          if (/^2\.2 /.test(j)) a = 'Ø35-50 plaströr m. eldvarnarkraga';
          baeta(a, m, T);
        }
      }
    } else if (v.length >= 3 && T > 0) {
      let magn = null;
      for (let a = 0; a < v.length - 1 && magn === null; a++) for (let b = v.length - 2; b >= 0; b--) {
        const U = v[a][1], Q = v[b][1];
        if (a !== b && U >= 100 && U > Q && Q > 0 && Math.abs(U * Q - T) <= Math.max(2, U * 0.0051)) { magn = Q; break; }
      }
      if (magn !== null) baeta(heiti, magn, T);
    }
    fyrri = j;
  }
  return L;
}

function lesaXlsx(buf) {
  const X = require('xlsx'), wb = X.read(buf, { type: 'buffer' }), L = [];
  for (const [sida, er] of [['Gatastærðir', 'gat'], ['Bönd - Kragar', 'bond']]) {
    if (!wb.Sheets[sida]) continue;
    for (const r of X.utils.sheet_to_json(wb.Sheets[sida], { header: 1, raw: true, defval: null })) r.forEach((x, i) => {
      if (typeof x !== 'string' || !(STAERD_HEIL.test(x.trim()) || /^\d+ ?mm$/.test(x.trim()))) return;
      const t = [];
      for (const y of r.slice(i + 1, i + 12)) { if (typeof y === 'string') break; if (y !== null) t.push(y); }
      if (t.length < 3 || !t[1] || !t[2]) return;
      const vinstri = !r.slice(0, i).some((z) => typeof z === 'string' && z.includes('mm'));
      L.push({ lysing: er === 'gat' ? gat(x) : (vinstri ? 'Eldvarnarkragi ' : 'Eldvarnarborði/kítti ') + x.trim(), magn: t[1], samtals: t[2] });
    });
  }
  return L;
}

async function lesaSkjal(buf, nafn) {
  if (buf.subarray(0, 4).toString('latin1') === '%PDF') return lesaRadir(await pdfRadir(buf));
  return /\.xlsx?$/i.test(nafn || '') ? lesaXlsx(buf) : [];
}

const HLUTFOLL = [['=', 1], ['með VSK', 1.24], ['með VSK − 5 % geymslufé', 1.24 / 0.95], ...[5, 10, 15, 20].map((p) => [`−${p} % afsláttur`, 1 / (1 - p / 100)])];

// Fyrsta skjalið sem stemmir við upphæð reikningsins án VSK; null ef ekkert gerir það eða lína er ólesin.
function velja(skjol, an_vsk) {
  const h = Number(an_vsk);
  if (!(h > 0)) return null;
  for (const L of skjol) {
    if (!L.length || L.some((l) => !(Math.abs(l.magn) > 0) || !l.lysing || l.lysing.includes('?'))) continue;
    const summa = L.reduce((a, l) => a + l.samtals, 0);
    const hit = HLUTFOLL.find(([, k]) => Math.abs(summa - h * k) <= Math.max(15, h * 0.0003));
    if (!hit) continue;
    return { hvernig: hit[0], linur: L.map((l) => {
      const lysing = hreinsa(l.lysing), magn = /^(Smáhlutagjald|Staðfesting)/.test(lysing) ? 1 : Math.round(l.magn * 100) / 100;
      return TIMAR.test(lysing) ? { lysing, magn, eining: 'klst' } : { lysing, magn };
    }) };
  }
  return null;
}

module.exports = { tala, radir, lesaRadir, lesaSkjal, velja, hreinsa };
