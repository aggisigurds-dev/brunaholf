// _gata-drog.js — Heklureits-drög fylgja Ajour sjálf (04.12.2026).
//
// Agnar 04.12.2026: „Heklureitur á ekki að festast í drafts, heldur telja sjálfkrafa þann mánuðinn."
//
// Keyrt af drog-timar-background (á 2 tíma fresti) og GET/POST /api/drog-timar.
//   UPPFÆRSLA: hver ÓSEND Heklureits-drög, óháð aldri, fá magn eftir kláruðum götum mánaðarins í Ajour (_gata-magn.js).
//              Handvirkar leiðréttingar á magni og staðfestingarhakið haldast. Send, reikningsfærð, samreiknuð,
//              Payday-tengd, 🔒-merkt drög og drög með aðra liði en göt eru ósnert.
//   STOFNUN:   líðandi og síðasti mánuður fá drög þegar kláruð göt eru til og engin röð er til fyrir mánuðinn.
//              Eytt drag er munað (app_kv gata_drog_stofnud) og stofnast ekki aftur.
// Enginn reikningur er stofnaður eða sendur — aðeins invoice_drafts.

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const K = require('./_krofu-flokkun');
const G = require('./_gata-magn');
const gataUppgjor = require('./gata-uppgjor');

const VERK = { drag: 'Heklu reitur', gata: 'Heklureitur', re: /^heklu\s*reit(ur)?$/i };
const MINNI = 'gata_drog_stofnud';

async function sb(path, o = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: o.method || 'GET',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', ...(o.prefer ? { Prefer: o.prefer } : {}) },
    body: o.body ? JSON.stringify(o.body) : undefined,
  });
  if (!r.ok) throw new Error(`${path.split('?')[0]}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
async function sbAll(path) {   // slóðin ber order=id.asc
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, Range: `${fra}-${fra + 999}`, 'Range-Unit': 'items' } });
    if (!r.ok) throw new Error(`${path.split('?')[0]}: ${r.status} ${(await r.text()).slice(0, 200)}`);
    const sida = await r.json();
    ut.push(...sida);
    if (sida.length < 1000) return ut;
  }
}
const inLista = (g) => encodeURIComponent(`(${g.map((x) => `"${String(x).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',')})`);
const skrifaMinni = (minni) => sb(`app_kv?on_conflict=key`, { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: { key: MINNI, value: [...minni], updated_at: new Date().toISOString() } });

async function uppgjor(month) {
  const svar = await (gataUppgjor._innra || gataUppgjor.handler)({ httpMethod: 'GET', queryStringParameters: { worksite: VERK.gata, month, klarad: '1' } });
  const j = JSON.parse(svar.body || '{}');
  if (svar.statusCode !== 200) throw new Error('gata-uppgjor: ' + (j.error || svar.statusCode));
  return j;
}

// [síðasti mánuður, líðandi mánuður] (Ísland = UTC)
function manudir(now) {
  const ym = (x) => `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`;
  return [ym(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))), ym(now)];
}

async function keyraGata(opts) {
  const dry = !!(opts && opts.dry);
  const now = (opts && opts.now) || new Date();
  const ut = { dry, stofnud: 0, uppfaerd: 0, obreytt: 0, sleppt: 0, villur: 0, linur: [] };
  const [alltDrog, invoices, cwmap, pguide] = await Promise.all([
    sbAll('invoice_drafts?select=*&order=id.asc'),
    sbAll('invoices?select=id,tilvisun,kt_greidanda,customer_name,gjalddagi,upphaed_total,status,source&order=id.asc'),
    sb('customer_worksite_map?select=customer_name,worksite_name,kt_greidanda,confidence,tilvisun,retention_pct'),
    sb('pricing_guide?select=*').catch(() => []),
  ]);
  const resolvePayer = K.greidendur({ cwmap, pguide, invoices });
  const tenging = K.sjalfvirkTenging({ drafts: alltDrog, invoices, resolvePayer });
  const verksins = alltDrog.filter((d) => VERK.re.test(String(d.worksite_name || '').trim()))
    .sort((a, b) => String(a.work_month).localeCompare(String(b.work_month)));
  const opin = verksins.filter((d) => ['draft', 'overdue'].includes(d.status) && d.payday_invoice_id == null);
  const vantar = manudir(now).filter((m) => !verksins.some((d) => d.work_month === m));
  const lyklar = [...opin.map((d) => K.draftKey(d)), ...vantar.map((m) => `draftinv|${VERK.drag}|${m}`)];
  const meta = lyklar.length ? await sb(`krofur_yfirlit_meta?select=inv_key,sent,done,hidden,confirmed,wf_state&inv_key=in.${inLista(lyklar)}`) : [];
  const metaBy = new Map(meta.map((m) => [m.inv_key, m]));

  for (const d of opin) {
    const lina = { id: d.id, ws: d.worksite_name, m: d.work_month };
    try {
      let astaeda = G.frosid(d, metaBy.get(K.draftKey(d)));
      if (!astaeda && tenging.has(K.draftKey(d))) astaeda = 'tengt Payday-reikningi';
      if (astaeda) { ut.sleppt++; ut.linur.push({ ...lina, sleppt: astaeda }); continue; }
      const u = await uppgjor(d.work_month);
      if (G.tomtSvar(d, u)) throw new Error('Ajour skilaði engum kláruðum götum — drögin látin standa');
      const s = G.sameina(d, u);
      const gotAdur = G.gatLinur(d).reduce((a, m) => a + (Number(m.qty) || 0), 0);
      if (!G.breytt(d, s)) { ut.obreytt++; ut.linur.push({ ...lina, got: s.got, total: s.total, obreytt: true }); continue; }
      Object.assign(lina, { got_adur: gotAdur, got: s.got, total_adur: Number(d.total_m_vsk) || 0, total: s.total });
      if ((u.unmapped || []).length) lina.an_verds = u.unmapped;
      if (!dry) {
        // Skilyrt skrif: vistaði manneskja eða sendi á meðan, þá skrifast ekkert og næsta keyrsla les upp á nýtt.
        const skrifad = await sb(`invoice_drafts?id=eq.${encodeURIComponent(d.id)}&status=eq.${encodeURIComponent(d.status)}&payday_invoice_id=is.null&updated_at=${d.updated_at ? 'eq.' + encodeURIComponent(d.updated_at) : 'is.null'}`, {
          method: 'PATCH', prefer: 'return=representation',
          body: { materials_jsonb: s.linur, net_an_vsk: s.net, vsk_amount: s.vsk, total_m_vsk: s.total, fixed_total: s.total || null,
            updated_at: new Date().toISOString(), updated_by: 'drog-timar (göt sjálfvirkt úr Ajour)' },
        });
        if (!Array.isArray(skrifad) || !skrifad.length) { ut.sleppt++; ut.linur.push({ ...lina, sleppt: 'breytt á sama tíma' }); continue; }
      }
      ut.uppfaerd++; ut.linur.push(lina);
    } catch (e) { ut.villur++; ut.linur.push({ ...lina, villa: String(e.message || e) }); }
  }

  if (!vantar.length) return ut;
  let minni;
  try { const r = await sb(`app_kv?select=value&key=eq.${MINNI}`); minni = new Set(Array.isArray(r[0] && r[0].value) ? r[0].value : []); }
  catch (e) { ut.villur++; ut.linur.push({ villa: 'stofnun sleppt — minnið (app_kv) náðist ekki að lesa: ' + String(e.message || e) }); return ut; }
  const fyrri = [...verksins].reverse().find((d) => d.customer_name) || null;
  const payer = resolvePayer(VERK.drag);

  for (const m of vantar) {
    const mk = `${VERK.drag}|${m}`;
    const lina = { ws: VERK.drag, m };
    try {
      if (minni.has(mk)) { ut.sleppt++; ut.linur.push({ ...lina, sleppt: 'stofnað áður (eytt síðan?) — ekki stofnað aftur' }); continue; }
      if (metaBy.has(`draftinv|${mk}`)) { ut.sleppt++; ut.linur.push({ ...lina, sleppt: 'merkt í Kröfu yfirliti (draftinv)' }); continue; }
      const u = await uppgjor(m);
      const s = G.sameina(null, u);
      if (!(s.total > 0)) continue;              // engin kláruð göt — ekkert að telja enn
      const customer = (fyrri && fyrri.customer_name) || (payer && payer.customer) || null;
      if (!customer) { ut.sleppt++; ut.linur.push({ ...lina, sleppt: 'enginn greiðandi' }); continue; }
      Object.assign(lina, { got: s.got, total: s.total, greidandi: customer });
      if (!dry) {
        minni.add(mk); await skrifaMinni(minni);   // minnið FYRST: eytt drag má aldrei lifna við
        let inn;
        try {
          inn = await sb('invoice_drafts?on_conflict=worksite_name,work_month', {
            method: 'POST', prefer: 'resolution=ignore-duplicates,return=representation',
            body: { worksite_name: VERK.drag, work_month: m, source: 'ajour', status: 'draft', customer_name: customer,
              kennitala: (fyrri && fyrri.kennitala) || null, heimilisfang: (fyrri && fyrri.heimilisfang) || null,
              netfang: (fyrri && fyrri.netfang) || null, tilvisun: (payer && payer.tilvisun) || null,
              hours_dagvinna: 0, hours_eftirvinna: 0, rate_dagvinna: 0, rate_eftirvinna: 0, akstur_km: 0, akstur_ferdir: 0, akstur_gjald: 0,
              smahlutagjald: 0, stadfesting: 0, materials_jsonb: s.linur, materials_total: 0, discount_pct: 0,
              net_an_vsk: s.net, vsk_amount: s.vsk, total_m_vsk: s.total, fixed_total: s.total,
              updated_at: new Date().toISOString(), updated_by: 'drog-timar (göt stofnað úr Ajour)' },
          });
        } catch (e) { minni.delete(mk); await skrifaMinni(minni).catch(() => {}); throw e; }
        if (!Array.isArray(inn) || !inn.length) { ut.sleppt++; ut.linur.push({ ...lina, sleppt: 'drög urðu til á sama tíma' }); continue; }
        lina.id = inn[0].id;
      }
      lina.stofnad = true; ut.stofnud++; ut.linur.push(lina);
    } catch (e) { ut.villur++; ut.linur.push({ ...lina, villa: String(e.message || e) }); }
  }
  return ut;
}

module.exports = { keyraGata, manudir };
