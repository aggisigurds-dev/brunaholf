// _bok-bhskra.js — hreinar reglur birgðaskrár Brunahólfs (03.12.2026). Engin netköll.
'use strict';

const tala = (v) => {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  let s = String(v).replace(/\s/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, ''); // „1.200“ er tólf hundruð, eins og skjárinn sýnir það
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};
const texti = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);

function yfirfaraVoru(b) {
  const id = b.id === undefined || b.id === null || b.id === '' ? null : Number(b.id);
  if (id !== null && !(Number.isInteger(id) && id > 0)) return { villa: 'Ógilt id' };
  const a = (k) => Object.prototype.hasOwnProperty.call(b, k);
  const v = {};
  if (!id || a('nafn')) { v.nafn = texti(b.nafn, 200); if (!v.nafn) return { villa: 'Heiti vöru vantar' }; }
  if (a('vorunr')) v.vorunr = texti(b.vorunr, 60) || null;
  if (a('birgi')) v.birgi = texti(b.birgi, 120) || null;
  if (a('eining')) v.eining = texti(b.eining, 12) || 'stk';
  if (a('kostnadarverd')) { const n = tala(b.kostnadarverd); if (n !== null && !(n >= 0)) return { villa: 'Kostnaðarverð á að vera tala' }; v.kostnadarverd = n; }
  if (a('virkt')) v.virkt = !!b.virkt;
  if (!Object.keys(v).length) return { villa: 'Engin breyting' };
  return { id, vara: v };
}

function yfirfaraTalningu(b) {
  const id = Number(b.id), magn = tala(b.magn);
  if (!(Number.isInteger(id) && id > 0)) return { villa: 'id vantar' };
  if (magn === null || !(magn >= 0)) return { villa: 'Talið magn á að vera núll eða hærra' };
  const dags = /^\d{4}-\d{2}-\d{2}$/.test(String(b.dags || '')) ? b.dags : null;
  return { id, magn, dags, athugasemd: texti(b.athugasemd, 200) || null };
}

/* Innkaup eru talin af hreyfingum sem ekki voru afturkallaðar. Verðmæti aðeins af TÖLDUM vörum með kostnaðarverð. */
/* Handvirk hreyfing — innkaup (viðbót á lager, t.d. móttekið efni) eða leiðrétting (+/-). Aðskilin frá
 * talningu, sem setur ALGILT magn. Innkaup á að vera jákvætt; leiðrétting má vera neikvæð. */
function yfirfaraHandvirk(b) {
  const id = Number(b.id), magn = tala(b.magn);
  if (!(Number.isInteger(id) && id > 0)) return { villa: 'id vantar' };
  const tegund = b.tegund === 'leidretting' ? 'leidretting' : 'innkaup';
  if (magn === null || Number.isNaN(magn) || magn === 0) return { villa: 'Magn þarf að vera annað en núll' };
  if (tegund === 'innkaup' && !(magn > 0)) return { villa: 'Innkaupamagn á að vera yfir núlli' };
  const dags = /^\d{4}-\d{2}-\d{2}$/.test(String(b.dags || '')) ? b.dags : null;
  return { id, tegund, magn, dags, athugasemd: texti(b.athugasemd, 200) || null };
}

function samantekt(vorur, hreyfingar) {
  const eftirVoru = new Map();
  hreyfingar.forEach((h) => { if (!eftirVoru.has(h.vara_id)) eftirVoru.set(h.vara_id, []); eftirVoru.get(h.vara_id).push(h); });
  const ut = vorur.map((v) => {
    const h = eftirVoru.get(v.id) || [];
    const inn = h.filter((x) => x.tegund === 'innkaup' && !x.afturkallad_at);
    const verdmaeti = v.birgdir !== null && v.birgdir !== undefined && v.kostnadarverd !== null && v.kostnadarverd !== undefined ? Math.round(+v.birgdir * +v.kostnadarverd) : null;
    return Object.assign({}, v, {
      keypt_magn: inn.reduce((s, x) => s + (+x.magn || 0), 0), keypt_kr: Math.round(inn.reduce((s, x) => s + (+x.magn || 0) * (+x.einingaverd || 0), 0)),
      verdmaeti, hreyfingar: h.slice(0, 20),
    });
  });
  const virkar = ut.filter((v) => v.virkt !== false);
  const metnar = virkar.filter((v) => v.verdmaeti !== null);
  return { vorur: ut, alls: virkar.length, taldar: virkar.filter((v) => v.birgdir !== null && v.birgdir !== undefined).length, metnar: metnar.length, verdmaeti: metnar.length ? metnar.reduce((s, v) => s + v.verdmaeti, 0) : null };
}

module.exports = { yfirfaraVoru, yfirfaraTalningu, yfirfaraHandvirk, samantekt };
