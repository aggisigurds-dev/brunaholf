// bok-birgdir.js — /api/bok-birgdir: innkaupareikningur brotinn niður í línur og færður í birgðaskrá félagsins
// á skjalinu (Slökkvitæki: vorur · Brunahólf: bh_vorur). Vafrinn velur aldrei skrána.
// Aðeins stjórnandi. Ekkert færist nema með sérstakri 'faera' aðgerð; hver færsla er afturkræf (03.12.2026).
//   GET  ?id=<kostnadur.id>                         → rofinn, línurnar, tillögur og vörulistinn
//   POST { action:'rofi', id, gildi, birgir? }      → kveikja/slökkva á skjalinu (birgir:true = muna fyrir birginn)
//   POST { action:'vista', id, linur:[…] }          → vista flokkun og vörutengingar
//   POST { action:'faera', id }                     → færa vistaðar lagerlínur í birgðir
//   POST { action:'afturkalla', id, lina_id }       → taka eina færslu til baka
'use strict';
const B = require('./_bok');
const R = require('./_bok-birgdir');

const SKJAL = 'id,felag,tegund,stada,tvitak_af,gjaldmidill,seljandi,seljandi_kt,reikningsnr,dags,upphaed,upphaed_an_vsk,linur,uppfaerir_birgdir,flokkur,undirflokkur,tilvisun,verkbeidni_id';
const heilt = (v) => (/^\d{1,12}$/.test(String(v)) ? Number(v) : 0);
const post = (path, body, prefer) => B.sb(path, { method: 'POST', headers: prefer ? { Prefer: prefer } : {}, body: JSON.stringify(body) });
const patch = (path, body) => B.sb(path, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });

async function safna(id) {
  const [f] = (await B.sb('kostnadur?id=eq.' + id + '&select=' + SKJAL)) || [];
  if (!f) return null;
  const kt = /^\d{10}$/.test(String(f.seljandi_kt || '')) ? f.seljandi_kt : null;
  const bh = f.felag === 'brunaholf', dalkur = bh ? 'bh_vara_id' : 'vara_id';
  const [vistadar, vorur, birgir, munad, kort, saga] = await Promise.all([
    B.sb('bok_birgdalinur?kostnadur_id=eq.' + id + '&select=*&order=lina_nr&limit=500'),
    bh ? B.sb('bh_vorur?select=id,nafn,birgdir,kostnadarverd,virkt,vorunr,birgi_kt&order=nafn&limit=2000')
      : f.felag === 'slokkvitaeki' ? B.sb('vorur?select=id,nafn,birgdir,kostnadarverd,virkt,dk_vorunr,flokkur&order=nafn&limit=1000') : [],
    kt ? B.sb('bok_birgjar?kt=eq.' + kt + '&select=kt,uppfaerir_birgdir') : [],
    kt ? B.sb('bok_birgdalinur?seljandi_kt=eq.' + kt + '&' + dalkur + '=not.is.null&select=vorunr,lysing,' + dalkur + '&order=updated_at.desc&limit=500') : [],
    (bh && kt) ? B.sb('bok_birgja_vara?seljandi_kt=eq.' + kt + '&virkt=is.true&select=vorunr,flokkun,bh_vara_id,undirflokkur,studull') : [],
    // Fyrri úrskurðir sama seljanda á ÖÐRUM skjölum — grunnur tillögunnar (aðeins lesið).
    kt ? B.sb('bok_birgdalinur?seljandi_kt=eq.' + kt + '&kostnadur_id=neq.' + id + '&flokkun=not.is.null&select=vorunr,lysing,flokkun&order=updated_at.desc&limit=500') : [],
  ]);
  const b = (birgir || [])[0] || null;
  return { f, kt, vistadar: vistadar || [], vorur: vorur || [], birgir: b, kort: kort || [], saga: saga || [], munad: (munad || []).map((m) => ({ vorunr: m.vorunr, lysing: m.lysing, vara_id: m[dalkur] })) };
}

function svar(g) {
  const { f } = g;
  const astaeda = R.faerAstaeda(f);
  const birgir = !!(g.birgir && g.birgir.uppfaerir_birgdir);
  return {
    id: f.id, felag: f.felag, kveikt: f.uppfaerir_birgdir === null || f.uppfaerir_birgdir === undefined ? birgir : !!f.uppfaerir_birgdir,
    kveikt_skjal: f.uppfaerir_birgdir, kveikt_birgir: birgir, hefur_kt: !!g.kt,
    grunnur: R.vskGrunnur(f), upphaed_an_vsk: f.upphaed_an_vsk, astaeda,
    linur: R.tillogur(f, R.linuListi(f, g.vistadar, g.munad, g.vorur, g.kort), g.vorur, g.saga),
    vorur: g.vorur,
  };
}

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  try {
    if (event.httpMethod === 'GET') {
      const id = heilt((event.queryStringParameters || {}).id);
      if (!id) return B.json(400, { error: 'id vantar' });
      const g = await safna(id);
      return g ? B.json(200, svar(g)) : B.json(404, { error: 'Færsla fannst ekki' });
    }
    if (event.httpMethod !== 'POST') return B.json(405, { error: 'Aðferð ekki leyfð' });
    let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (_) { return B.json(400, { error: 'Ógilt JSON' }); }
    const id = heilt(b.id);
    if (!id) return B.json(400, { error: 'id vantar' });
    const g = await safna(id);
    if (!g) return B.json(404, { error: 'Færsla fannst ekki' });
    const nu = () => new Date().toISOString();
    const aftur = async (vidbot) => B.json(200, Object.assign({ ok: true }, svar(await safna(id)), vidbot || {}));

    if (b.action === 'rofi') {
      if (!(b.gildi === true || b.gildi === false || b.gildi === null)) return B.json(400, { error: 'gildi á að vera true, false eða null' });
      if (b.birgir === true) {
        if (!g.kt) return B.json(400, { error: 'Kennitölu seljanda vantar á skjalið' });
        const til = await patch('bok_birgjar?kt=eq.' + g.kt, { uppfaerir_birgdir: !!b.gildi, updated_at: nu() });
        if (!til || !til.length) await post('bok_birgjar', { kt: g.kt, nafn: g.f.seljandi || g.kt, uppfaerir_birgdir: !!b.gildi });
        await patch('kostnadur?id=eq.' + id, { uppfaerir_birgdir: null }); // skjalið fylgir þá birginum
      } else await patch('kostnadur?id=eq.' + id, { uppfaerir_birgdir: b.gildi });
      return aftur();
    }
    if (b.action === 'vista') {
      const y = R.yfirfaraLinur(g.f, b.linur, g.vistadar, g.vorur);
      if (y.villa) return B.json(400, { error: y.villa });
      if (y.radir.length) await post('bok_birgdalinur?on_conflict=kostnadur_id,lina_nr', y.radir.map((r) => Object.assign(r, { updated_at: nu() })), 'resolution=merge-duplicates');
      return aftur({ vistad: y.radir.length });
    }
    if (b.action === 'faera') {
      const astaeda = R.faerAstaeda(g.f);
      if (astaeda) return B.json(400, { error: astaeda });
      if (!svar(g).kveikt) return B.json(400, { error: 'Skjalið er ekki stillt til að uppfæra birgðastöðu' });
      const nidurstada = [];
      for (const l of R.linuListi(g.f, g.vistadar, [], g.vorur, g.kort)) {
        if (!l.id || l.faert_at || l.flokkun !== 'lager') continue;
        const vantar = R.linaVantar(l, g.f.felag);
        if (vantar) { nidurstada.push({ nr: l.nr, ok: false, villa: vantar }); continue; }
        try {
          // Magn og upphæð endurreiknuð af skjalinu rétt fyrir færslu.
          await patch('bok_birgdalinur?id=eq.' + l.id + '&faert_at=is.null', { magn: l.magn, upphaed_an_vsk: l.upphaed_an_vsk });
          const r = await post(g.f.felag === 'brunaholf' ? 'rpc/bok_faera_bh_linu' : 'rpc/bok_faera_birgdalinu', { p_id: l.id, p_hver: hl.nafn });
          nidurstada.push(Object.assign({ nr: l.nr, ok: true }, r));
        } catch (e) { nidurstada.push({ nr: l.nr, ok: false, villa: villutexti(e) }); }
      }
      if (!nidurstada.length) return B.json(400, { error: 'Engin vistuð lagerlína bíður færslu' });
      return aftur({ nidurstada });
    }
    if (b.action === 'afturkalla') {
      const lina = g.vistadar.find((v) => v.id === heilt(b.lina_id));
      if (!lina) return B.json(404, { error: 'Línan fannst ekki á þessu skjali' });
      // Afturköllun fylgir því HVAR línan var færð, þótt félaginu á skjalinu hafi verið breytt síðan.
      try { return aftur({ afturkallad: await post(lina.bh_hreyfing_id ? 'rpc/bok_afturkalla_bh_linu' : 'rpc/bok_afturkalla_birgdalinu', { p_id: lina.id, p_hver: hl.nafn }) }); }
      catch (e) { return B.json(409, { error: villutexti(e) }); }
    }
    return B.json(400, { error: 'action óþekkt' });
  } catch (e) {
    return B.json(500, { error: villutexti(e) });
  }
};
function villutexti(e) {
  const s = String((e && e.message) || e);
  const m = s.match(/"message":"((?:[^"\\]|\\.)*)"/);
  return (m ? m[1] : s).slice(0, 300);
}

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-birgdir', stjornandi: true }); }
