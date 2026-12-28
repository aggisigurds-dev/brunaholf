// rekstrarreikningur.js — Rekstrar- og efnahagsreikningur hvors félags úr raunverulegum gögnum (verk a6b632f1, 17.12.2026).
//
//   GET /api/rekstrarreikningur?ar=2026
//     → { ar, idag, til, timabil[], rekstur:{ slokkvitaeki, brunaholf }, efnahagur, fersk, villur, sott }
//
// AÐEINS LESTUR — ekkert er skrifað, engin forsenda er vistuð. Reglurnar búa í _rekstrarreikningur.js (prófaðar í
// test/rekstrarreikningur.test.js); hér er aðeins sótt. Hver heimild sem bregst verður ÓMÆLD með ástæðu (`villur`), aldrei 0.
// Aðgangur: eins og Bókhald og Rekstrarskýrslan — aðeins innskráður stjórnandi (hub_user, rola Admin): 401/403 annars.
'use strict';
const B = require('./_bok');
const M = require('./_rekstrarreikningur');

const FRESTUR_MS = 7000;           // Netlify drepur fallið eftir 10 s: ein heimild sem hangir má ekki fella allt
const medFresti = (p, ms) => new Promise((res, hafna) => {
  const t = setTimeout(() => hafna(new Error('svaraði ekki innan ' + ms + ' ms')), ms);
  Promise.resolve(p).then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); hafna(e); });
});

// Síðuskipt sókn. `path` VERÐUR að bera order= sem gefur fasta röð.
async function allt(path) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const sida = await B.sb(path, { headers: { Range: `${fra}-${fra + 999}`, 'Range-Unit': 'items' } });
    ut.push(...(sida || []));
    if (!sida || sida.length < 1000) return ut;
  }
}
const eitt = async (path) => { const r = await B.sb(path + '&limit=1'); return (r && r[0]) || null; };

// Kröfu yfirlit Brunahólfs: sama fall og síðan notar (ein skilgreining á ógreiddu), kallað í sama ferli án nets.
async function krofurBrunaholfs() {
  const K = require('./krofu-yfirlit-bru');
  if (typeof K._innra !== 'function') throw new Error('Kröfu yfirlit er ekki aðgengilegt innra');
  const r = await K._innra({ httpMethod: 'GET', headers: {}, queryStringParameters: {} });
  if (!r || r.statusCode !== 200) throw new Error('Kröfu yfirlit svaraði ' + (r && r.statusCode));
  const j = JSON.parse(r.body);
  if (!j || !j.tier1 || !Number.isFinite(Number(j.tier1.total))) throw new Error('óvænt snið');
  if ((j.brast || []).length) throw new Error('Kröfu yfirlit las ekki ' + j.brast.join(', '));
  return { kr_m_vsk: Math.round(j.tier1.total), n: Number(j.tier1.n) || 0, osent_kr: j.tier2 ? Math.round(Number(j.tier2.total) || 0) : null, osent_n: j.tier2 ? Number(j.tier2.n) || 0 : null, generated_at: j.generated_at || null, warnings: Array.isArray(j.warnings) ? j.warnings.slice(0, 4).map((w) => String(w).slice(0, 140)) : [] };
}

async function saekja(ar, idag) {
  const villur = {};
  const til = idag.slice(0, 4) === String(ar) ? idag : `${ar}-12-31`;
  const fra = `${ar}-01-01`, fraTs = `${fra}T00:00:00Z`;
  const saf = async (nafn, f) => { try { return await medFresti(f(), FRESTUR_MS); } catch (e) { villur[nafn] = String((e && e.message) || e).slice(0, 160); return null; } };
  const [solur, voidRadir, vorur, stolpi, stolpiOpid, paydayBh, kostnadur, paydaySl, bank, bankSl, bankBh, bhVorur, paranir, krofurBh, osendarSl] = await Promise.all([
    saf('solur', () => allt(`solur?select=id,num,status,is_credit,credit_of,greitt_med,upphaed_an_vsk,samtals,created_at,paid_at,krafa_sent_at,invoiced_at,dk_invoice_id,hidden,linur&status=in.(final,void)&created_at=gte.${fraTs}&order=id.asc`)),
    saf('voidIds', () => allt('solur?select=id&status=eq.void&order=id.asc')),
    saf('vorur', () => allt('vorur?select=id,nafn,flokkur,virkt,birgdir,kostnadarverd,kostnadarverd_heimild,kostnadarverd_aaetlun&order=id.asc')),
    saf('stolpi', () => allt(`stolpi_reikningar?select=dags,upphaed&dags=gte.${fra}&dags=lte.${til}&order=dags.asc,reikn_nr.asc,upphaed.asc`)),
    saf('stolpiOpid', () => allt('stolpi_reikningar?select=opid_upphaed&stada=eq.opid_vid_yfirtoku&order=reikn_nr.asc')),
    saf('paydayBh', () => allt(`invoices?select=tilvisun,status,source,utgafudagur,gjalddagi,hofudstoll,upphaed_total&source=eq.payday&status=in.(PAID,SENT,CANCELLED,CREDIT,DRAFT)&or=(utgafudagur.gte.${fra},and(utgafudagur.is.null,gjalddagi.gte.${fra}))&order=id.asc`)),
    saf('kostnadur', () => allt(`v_bok_innkaup?select=id,felag,dags,flokkur,tegund,upphaed,upphaed_an_vsk,gjaldmidill,stada,bank_tx_id&or=(dags.gte.${fra},dags.is.null)&order=id.asc`)),
    saf('paydaySl', () => allt('payday_invoices_slokk?select=number,reference,status,created_date,amount_ex,amount_total,updated_at&order=id.asc')),
    saf('bank', () => allt('bok_bankafaerslur?select=id,felag,reikningur,bokunardagur,upphaed,stada&order=id.asc')),
    saf('bankGamaltSl', () => eitt('bank_transactions?select=trans_date&company=eq.slokkvitaeki&order=trans_date.desc')),
    saf('bankGamaltBh', () => eitt('bank_transactions?select=trans_date&company=eq.brunaholf&order=trans_date.desc')),
    saf('bhVorur', () => allt('bh_vorur?select=id,birgdir,kostnadarverd,talid_at&order=id.asc')),
    saf('paranir', () => allt('bok_paranir?select=id,kostnadur_id&stada=in.(stadfest,tillaga)&kostnadur_id=not.is.null&order=id.asc')),
    saf('krofurBh', krofurBrunaholfs),
    saf('osendarSl', () => allt('v_krafa_ekki_send_adgerd?select=num,samtals&order=num.asc')),
  ]);
  // Kreditnóta miðast við FRUMSÖLUNA: frumsölur sem eru eldri en lesturinn (nóta í ár á sölu síðasta árs) eru sóttar sér.
  let frumsolur = [];
  if (Array.isArray(solur)) {
    const hef = new Set(solur.map((r) => Number(r.id)));
    const vantar = [...new Set(solur.filter((r) => r.credit_of != null).map((r) => Number(r.credit_of)).filter((id) => Number.isInteger(id) && id > 0 && !hef.has(id)))];
    const sott = await saf('frumsolur', async () => { const ut = []; for (let i = 0; i < vantar.length; i += 150) ut.push(...await allt(`solur?select=id,created_at&id=in.(${vantar.slice(i, i + 150).join(',')})&order=id.asc`)); return ut; });
    frumsolur = sott || [];
  }
  const opid = Array.isArray(stolpiOpid) ? { n: stolpiOpid.length, kr: stolpiOpid.reduce((s, r) => s + (Number(r.opid_upphaed) || 0), 0) } : null;
  const nyjast = (rows, k) => (Array.isArray(rows) ? rows.reduce((m, r) => { const d = r[k] ? String(r[k]).slice(0, 10) : ''; return d > m ? d : m; }, '') || null : null);
  const g = {
    solur, voidIds: Array.isArray(voidRadir) ? voidRadir.map((r) => r.id) : [], frumsolur, vorur, stolpi, stolpiOpid: opid, paydayBh, kostnadur, paydaySl, bank, bhVorur, krofurBh, osendarSl,
    bankGamalt: { slokkvitaeki: bankSl && bankSl.trans_date ? String(bankSl.trans_date).slice(0, 10) : null, brunaholf: bankBh && bankBh.trans_date ? String(bankBh.trans_date).slice(0, 10) : null },
    skuldaskyring: Array.isArray(kostnadur) && Array.isArray(paranir) ? M.skuldaskyring(kostnadur, paranir.map((p) => p.kostnadur_id), idag) : null,
    villur,
  };
  g.fersk = {
    solur_nyjast: Array.isArray(solur) ? nyjast(solur, 'created_at') : null,
    payday_slokk_uppfaert: Array.isArray(paydaySl) ? paydaySl.reduce((m, r) => (r.updated_at && String(r.updated_at) > m ? String(r.updated_at) : m), '') || null : null,
    payday_bh_nyjasta_utgafa: nyjast(paydayBh, 'utgafudagur'),
    kostnadur_nyjast: nyjast(kostnadur, 'dags'),
    stolpi_nyjast: nyjast(stolpi, 'dags'),
    kroufur_bh_sott: krofurBh ? krofurBh.generated_at : null,
  };
  return g;
}

async function innra(event) {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðeins GET — síðan er lesaðeins' });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return B.json(500, { error: 'Supabase vantar' });
  const idag = new Date().toISOString().slice(0, 10);
  const nuAr = Number(idag.slice(0, 4));
  const p = event.queryStringParameters || {};
  const ar = p.ar == null || p.ar === '' ? nuAr : Number(p.ar);
  if (!/^\d{4}$/.test(String(ar)) || ar < nuAr - 2 || ar > nuAr) return B.json(400, { error: 'Ár utan bils (þetta ár og tvö síðustu)' });   // nuAr − 2 er samanburðarár síðasta árs (Heimdall)
  try {
    const g = await saekja(ar, idag);
    const ut = M.rekstrarreikningur(ar, idag, g);
    return B.json(200, Object.assign(ut, { villur: g.villur, sott: new Date().toISOString(), notandi: hl.nafn }));
  } catch (e) {
    // Hrátexti úr Supabase fer aldrei í vafrann — aðeins í fallaskrána.
    console.error('[rekstrarreikningur]', e && e.message);
    return B.json(502, { error: 'Gögn náðust ekki — reyndu aftur eftir smá stund' });
  }
}
exports.handler = innra;

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf (aðeins Admin) er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'rekstrarreikningur', stjornandi: true }); }
