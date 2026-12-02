// bok-lyklar.js — bókhaldslyklastýring (02.12.2026, Agnar: „athuga skattalykla, rsk.is, framtalslykla, og
// setja inn bókhaldslykla stýringu“).
//
//   GET  /api/bok-lyklar                      → { lyklar, framtalslyklar, flokkar, notkun }
//   POST /api/bok-lyklar { action:'vista', lykill:{ numer, heiti, flokkur?, vsk_threp?, vsk_kodi?, framtalslykill?, virkur?, rod?, nota? } }
//   POST /api/bok-lyklar { action:'flytja_inn', texti:'<límdur listi>', profa?:true }   → { nyir, uppfaerdir, hafnad }
//   POST /api/bok-lyklar { action:'virkni', numer, virkur:true|false }
//
// Reglur:
//   · Lykli er ALDREI eytt — hann er gerður óvirkur (rekjanleiki: færsla sem ber lykilinn verður að skiljast áfram).
//   · Númer eru grunnlyklanúmer DK og koma frá bókara eða notanda; kerfið býr aldrei til númer.
//   · Framtalslykill (reitur á RSK 1.04) verður að vera til í `bok_framtalslyklar`.
//   · Innflutningur breytir aðeins heiti (og flokki ef hann fylgir) á lyklum sem eru til — tenging við
//     framtalslykil, VSK-þrep og nótur sem settar voru í stýringunni haldast.
// Aðeins stjórnandi (sjá _bok.krefjastStjornanda — _vord-hliðið er slökkt og ver ekki).
'use strict';
const B = require('./_bok');

async function lesa() {
  const [lyklar, framtal, kost, reglur] = await Promise.all([
    B.sb('bok_lyklar?select=numer,heiti,flokkur,vsk_threp,vsk_kodi,framtalslykill,virkur,rod,nota,stadfest_af,updated_at&order=numer&limit=5000'),
    B.sb('bok_framtalslyklar?select=numer,heiti,kafli,tegund,utgafa,stadfest&order=rod,numer&limit=2000'),
    B.sb('kostnadur?select=lykill&lykill=not.is.null&limit=20000'),
    B.sb('bok_reglur?select=lykill&lykill=not.is.null&virk=is.true&limit=5000'),
  ]);
  const notkun = {};
  const telja = (radir, hvad) => (radir || []).forEach((r) => { const n = (notkun[r.lykill] = notkun[r.lykill] || { skjol: 0, reglur: 0 }); n[hvad]++; });
  telja(kost, 'skjol'); telja(reglur, 'reglur');
  return { lyklar: lyklar || [], framtalslyklar: framtal || [], flokkar: B.FLOKKAR, notkun };
}

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  try {
    if (event.httpMethod === 'GET') return B.json(200, await lesa());
    if (event.httpMethod !== 'POST') return B.json(405, { error: 'Aðferð ekki leyfð' });
    let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (_) { return B.json(400, { error: 'Ógilt JSON' }); }
    const framtal = new Set(((await B.sb('bok_framtalslyklar?select=numer&limit=2000')) || []).map((x) => x.numer));
    const nu = new Date().toISOString();

    if (b.action === 'vista') {
      const y = B.yfirfaraLykil(b.lykill, framtal);
      if (y.villa) return B.json(400, { error: y.villa });
      const rad = Object.assign({}, y.lykill, { stadfest_af: hl.nafn, updated_at: nu });
      const ut = await B.sb('bok_lyklar?on_conflict=numer', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(rad) });
      return B.json(200, { ok: true, lykill: ut && ut[0] });
    }

    if (b.action === 'virkni') {
      const numer = String(b.numer || '');
      if (!/^\d{3,6}$/.test(numer)) return B.json(400, { error: 'numer vantar' });
      const ut = await B.sb('bok_lyklar?numer=eq.' + numer, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ virkur: !!b.virkur, updated_at: nu }) });
      if (!ut || !ut.length) return B.json(404, { error: 'Lykill ' + numer + ' fannst ekki' });
      return B.json(200, { ok: true, lykill: ut[0] });
    }

    if (b.action === 'flytja_inn') {
      const th = B.thattaLista(b.texti);
      const hafnad = th.hafnad.slice();
      const gildir = [];
      for (const l of th.lyklar) {
        const y = B.yfirfaraLykil(l, null);
        if (y.villa) hafnad.push({ texti: l.numer + ' ' + l.heiti, astaeda: y.villa }); else gildir.push(y.lykill);
      }
      const til = new Map(((await B.sb('bok_lyklar?select=numer,heiti,flokkur&limit=5000')) || []).map((x) => [x.numer, x]));
      const nyir = gildir.filter((l) => !til.has(l.numer));
      const breyttir = gildir.filter((l) => til.has(l.numer) && (til.get(l.numer).heiti !== l.heiti || (l.flokkur && til.get(l.numer).flokkur !== l.flokkur)));
      // Skattlyklar í listanum sem eru ekki í framtalslyklaskránni: skráðir sem ÓSTAÐFESTIR (heiti óþekkt) svo
      // tengingin tapist ekki — þeir fá heiti og staðfestingu þegar reitaskrá Skattsins er lesin inn.
      const nyirFramtal = [...new Set(nyir.map((l) => l.framtalslykill).filter((x) => x && !framtal.has(x)))];
      if (!b.profa) {
        if (nyirFramtal.length) {
          await B.sb('bok_framtalslyklar?on_conflict=numer', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
            body: JSON.stringify(nyirFramtal.map((n) => ({ numer: n, heiti: 'Óþekktur reitur (úr innfluttum lyklalista)', stadfest: false, heimild: 'innflutningur lyklalista' }))) });
        }
        if (nyir.length) {
          await B.sb('bok_lyklar', { method: 'POST', headers: { Prefer: 'return=minimal' },
            body: JSON.stringify(nyir.map((l) => ({ numer: l.numer, heiti: l.heiti, flokkur: l.flokkur, vsk_threp: l.vsk_threp, vsk_kodi: l.vsk_kodi, framtalslykill: l.framtalslykill,
              stadfest_af: hl.nafn + ' (innflutningur)', updated_at: nu }))) });
        }
        for (const l of breyttir) {
          const p = { heiti: l.heiti, updated_at: nu };
          if (l.flokkur) p.flokkur = l.flokkur;
          await B.sb('bok_lyklar?numer=eq.' + l.numer, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(p) });
        }
      }
      return B.json(200, { ok: true, profa: !!b.profa, nyir: nyir.length, uppfaerdir: breyttir.length, obreyttir: gildir.length - nyir.length - breyttir.length, nyir_framtalslyklar: nyirFramtal.length, hafnad: hafnad.slice(0, 100) });
    }
    return B.json(400, { error: 'action óþekkt' });
  } catch (e) {
    return B.json(500, { error: String(e.message || e).slice(0, 300) });
  }
};

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-lyklar', stjornandi: true }); }
