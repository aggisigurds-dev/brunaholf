// bok-yfirlit.js — árið í mánuðum og VSK-tímabilum fyrir hvort félag (02.12.2026).
//
//   GET  /api/bok-yfirlit?ar=2026   → { ar, felog:{ brunaholf:{manudir[12],timabil[6],samtals}, slokkvitaeki:{…} }, athugasemdir, an_felags }
//   GET  /api/bok-yfirlit?ar=2026&utskattur=2026-09&felag=slokkvitaeki  → { radir[], an_vsk, vsk }  (færslurnar á bak við útskattinn)
//   POST /api/bok-yfirlit { action:'skilad', felag, timabil:'2026-09', utskattur, innskattur }
//        skráir hvað bókari SKILAÐI til Skattsins fyrir tímabilið → mismunurinn við reiknaðar tölur er það sem
//        leiðréttingarskýrsla þyrfti að bera. Báðar tölur tómar = skráningin hreinsuð.
//
// Kerfið skilar engu til Skattsins og leiðréttir ekkert sjálft — það sýnir muninn. Aðeins stjórnandi.
// Heimildir: Slökkvitæki sala = solur (final, ófalið; kredit er neikvætt; kreditnóta á ÓGILDA sölu er úti, því ógilda salan er hvergi
// talin og nótan ein myndi draga frá sölu sem er ekki til — sama regla og _rekstur.js) + stolpi_reikningar (eldra kerfi);
// VSK greitt = færslur á bankareikningum með skýringunni „Virðisaukaskattur“ (bok_bankafaerslur, lesaðeins);
// Brunahólf sala = invoices (source payday; VSK = heild − höfuðstóll); innkaup = v_bok_innkaup + redder_invoices.
'use strict';
const B = require('./_bok');
const Y = require('./_bok-yfirlit');

async function allt(path) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const h = await B.sb(path + (path.includes('?') ? '&' : '?') + 'limit=1000&offset=' + fra);
    ut.push(...(h || []));
    if (!h || h.length < 1000) return ut;
  }
}

// VSK-færslur bankans og hve langt bankagögn hvors félags ná (kortareikningar ná skemur og telja ekki).
async function vskUrBanka(ar) {
  const [radir, ...sidast] = await Promise.all([
    allt('bok_bankafaerslur?select=felag,bokunardagur,upphaed&bokunardagur=gte.' + ar + '-01-01&or=(skyring.ilike.*Virðisaukaskatt*,skyring_greidslu.ilike.*Virðisaukaskatt*)&order=bokunardagur,id'),
    ...Y.FELOG.map((f) => B.sb('bok_bankafaerslur?select=bokunardagur&felag=eq.' + f + '&reikningur=not.like.Kort*&order=bokunardagur.desc&limit=1')),
  ]);
  const bankTil = {};
  Y.FELOG.forEach((f, i) => { bankTil[f] = sidast[i] && sidast[i][0] ? sidast[i][0].bokunardagur : null; });
  return { bank: radir.map((r) => ({ felag: r.felag, d: r.bokunardagur, upphaed: r.upphaed })), bankTil };
}

// Hlekkur á reikninginn sjálfan (PDF úr Payday). Spegillinn ber GUID-ið payday_uuid; payday_invoice_id er tómur á öllum röðum.
const reikningsSlod = (r) => (r.tilvisun ? '/api/payday-invoice-pdf?tilvisun=' + encodeURIComponent(r.tilvisun)
  + (r.payday_uuid ? '&uuid=' + encodeURIComponent(r.payday_uuid) : '') : null);

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  try {
    const p = event.queryStringParameters || {};
    if (event.httpMethod === 'POST') {
      let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (_) { return B.json(400, { error: 'Ógilt JSON' }); }
      if (b.action !== 'skilad') return B.json(400, { error: 'action óþekkt' });
      const y = Y.yfirfaraSkil(b);
      if (y.villa) return B.json(400, { error: y.villa });
      const rad = Object.assign({}, y.rad, { skilad_af: hl.nafn, skilad_at: y.rad.tolur ? new Date().toISOString() : null, updated_at: new Date().toISOString() });
      await B.sb('bok_timabil?on_conflict=felag,timabil', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rad) });
      return B.json(200, { ok: true, rad: y.rad });
    }
    if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });
    const ar = Math.min(Math.max(parseInt(p.ar || String(new Date().getUTCFullYear()), 10) || 2026, 2020), 2100);
    const fra = ar + '-01-01', til = (ar + 1) + '-01-01';
    const [sl, slVoid, stolpi, bh, innkaup, redder, timabil, undirfl, kuf] = await Promise.all([
      // Slökkvitæki: útgáfudagur = invoiced_at, annars created_at (sótt á báðum og síað hér — PostgREST á ekki coalesce í síu)
      allt('solur?select=num,customer_nafn,customer_id,invoiced_at,created_at,upphaed_an_vsk,vsk_upphaed,hidden,credit_of&status=eq.final&or=(invoiced_at.gte.' + fra + ',created_at.gte.' + fra + ')'),
      allt('solur?select=id&status=eq.void'),
      allt('stolpi_reikningar?select=reikn_nr,nafn,dags,upphaed&dags=gte.' + fra + '&dags=lt.' + til),
      allt('invoices?select=tilvisun,customer_name,payday_uuid,utgafudagur,hofudstoll,upphaed_total&source=eq.payday&utgafudagur=gte.' + fra + '&utgafudagur=lt.' + til),
      allt('v_bok_innkaup?select=felag,dags,flokkur,upphaed,upphaed_an_vsk,vsk,vsk_24,vsk_11,seljandi,reikningsnr,stada,innskattur_fradrattarbaer,id&dags=gte.' + fra + '&dags=lt.' + til + '&stada=neq.hunsad&gjaldmidill=eq.ISK'),   // erlendar upphæðir eru ekki krónur — teljast ekki fyrr en gengi er skráð
      allt('redder_invoices?select=invoice_nr,dagsetning,an_vsk,m_vsk&dagsetning=gte.' + fra + '&dagsetning=lt.' + til),
      allt('bok_timabil?select=felag,timabil,stada,tolur&timabil=gte.' + ar + '-01&timabil=lte.' + ar + '-12'),
      allt('bok_undirflokkar?select=id,heiti,yfirflokkur,rod&order=rod'),
      // undirflokkurinn er á kostnadur (sýnin v_bok_innkaup ber hann ekki) — sóttur sér og paraður á id
      allt('kostnadur?select=id,undirflokkur&undirflokkur=not.is.null&dags=gte.' + fra + '&dags=lt.' + til),
    ]);
    const ufAf = new Map(kuf.map((r) => [r.id, r.undirflokkur]));
    const ogild = new Set(slVoid.map((r) => Number(r.id)));
    const salan = {
      sl: Y.anNotuAOgilda(sl.filter((r) => !r.hidden), ogild).map((r) => ({ d: String(r.invoiced_at || r.created_at).slice(0, 10), an_vsk: r.upphaed_an_vsk, vsk: r.vsk_upphaed,
        // 16.12.2026: hlekkurinn opnar reikninginn sjálfan (#sale/<num>), ekki fyrirtækið.
        nr: r.num, nafn: r.customer_nafn, slod: r.num ? 'https://slokkvitaeki.netlify.app/#sale/' + encodeURIComponent(r.num) : null })),
      stolpi: stolpi.map((r) => ({ d: r.dags, upphaed: r.upphaed, nr: r.reikn_nr, nafn: r.nafn })),
      bh: bh.map((r) => ({ d: r.utgafudagur, an_vsk: r.hofudstoll, vsk: (+r.upphaed_total || 0) - (+r.hofudstoll || 0),
        nr: r.tilvisun, nafn: r.customer_name, slod: reikningsSlod(r) })),
    };
    if (p.utskattur) return B.json(200, Y.utskattsfaerslur(salan, String(p.felag || ''), String(p.utskattur)));
    const yfirlit = Y.safna(ar, {
      ...salan,
      innkaup: innkaup.map((r) => ({ felag: r.felag, d: r.dags, flokkur: ufAf.get(r.id) || r.flokkur, an_vsk: r.upphaed_an_vsk != null ? r.upphaed_an_vsk : (+r.upphaed || 0) - (+r.vsk || 0), vsk: r.vsk, vsk_24: r.vsk_24, vsk_11: r.vsk_11, seljandi: r.seljandi, reikningsnr: r.reikningsnr, fradrattur: r.innskattur_fradrattarbaer })),
      redder: redder.map((r) => ({ d: r.dagsetning, nr: r.invoice_nr, flokkur: 'brunathettiefni', an_vsk: r.an_vsk, vsk: (+r.m_vsk || 0) - (+r.an_vsk || 0) })),
      timabil,
    });
    try { const v = await vskUrBanka(ar); Y.bankagreidslur(yfirlit, v.bank, v.bankTil); }
    catch (_) { yfirlit.athugasemdir.push('Náði ekki í VSK-greiðslurnar úr bankanum.'); }
    yfirlit.undirflokkar = undirfl;
    yfirlit.sott = new Date().toISOString();
    return B.json(200, yfirlit);
  } catch (e) {
    return B.json(500, { error: String(e.message || e).slice(0, 300) });
  }
};

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-yfirlit', stjornandi: true }); }
