// gatakort-kredit.js — krónurnar á bak við „Ekki brunaveggur“-valið á Apex-gatakortinu (11.12.2026).
//
//   GET /api/gatakort-kredit?verk=11  →  sjá _gatakort-kredit.js reikna(): kredit eftir reikningi og stærð, göt sem voru rukkuð
//                                        sem vinna og efni (fyrir 10.02.2026), opin göt, listi raðnúmera.
//
// Aðgangur: innskráður stjórnandi (hub_user-kakan, sama hlið og bok-föllin). Kortið sjálft er opið og ber aldrei verð;
// verðin eru aðeins hér. Fallið LES eingöngu (skr_verk, skr_skraningar, skr_flokkar, skr_teikningar, hole_size_rates, app_kv).
// Ekkert kredit er stofnað héðan.
'use strict';

const B = require('./_bok');
const K = require('./_gatakort-kredit');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðeins GET' });
  const st = await B.krefjastStjornanda(event); if (st.svar) return st.svar;
  const verkId = Number((event.queryStringParameters || {}).verk || 11);
  if (!Number.isInteger(verkId) || verkId < 1) return B.json(400, { error: 'verk vantar' });
  try {
    const [verk] = await B.sb(`skr_verk?id=eq.${verkId}&select=id,heiti,stillingar`);
    if (!verk) return B.json(404, { error: 'Verk finnst ekki' });
    const ekkiBv = verk.stillingar && verk.stillingar.ekkiBv;
    if (!ekkiBv) return B.json(404, { error: 'Þetta verk hefur ekkert „Ekki brunaveggur“-val' });
    const [flokkar, teikn, ratesHr, kv] = await Promise.all([
      B.sb(`skr_flokkar?select=id,heiti&or=(verk_id.eq.${verkId},verk_id.is.null)`),
      B.sb(`skr_teikningar?verk_id=eq.${verkId}&select=id,heiti`),
      B.sb('hole_size_rates?scope=eq.heklureitur&category=eq.hole&select=size_min_mm,size_max_mm,rate_an_vsk&order=size_min_mm'),
      B.sb(`app_kv?key=eq.gatakort_kredit_${verkId === 11 ? 'heklureitur' : verkId}&select=value`),   // reglur verksins: lokað fyrir anon, ekki í opna repóinu
    ]);
    const reglur = kv && kv[0] && kv[0].value;
    if (!reglur) return B.json(404, { error: 'Reglur kreditsins (reikningatímabil og verðskrár) vantar fyrir þetta verk' });
    const fl = new Map(flokkar.map((f) => [f.id, f.heiti])), tk = new Map(teikn.map((t) => [t.id, t.heiti]));
    const rows = [];
    for (let i = 0; ; i += 1000) {
      const p = await B.sb(`skr_skraningar?verk_id=eq.${verkId}&eytt=eq.false&select=radnr,ajour_serial,teikning_id,flokkur_id,stada,framkvaemt_til&order=id&offset=${i}&limit=1000`);
      rows.push(...p); if (p.length < 1000) break;
    }
    const skr = rows.map((r) => ({ nr: r.ajour_serial ?? r.radnr, stada: r.stada, dags: r.framkvaemt_til ? String(r.framkvaemt_til).slice(0, 10) : null, flokkur: fl.get(r.flokkur_id) || null, teikning: tk.get(r.teikning_id) || null }));
    const rates = ratesHr.map((r) => ({ min: Number(r.size_min_mm), max: Number(r.size_max_mm), verd: Number(r.rate_an_vsk) }));
    const nidurstada = K.reikna(skr, ekkiBv, rates, reglur);
    const blod = {}; const eftirNr = new Map(skr.map((s) => [s.nr, s]));
    for (const x of nidurstada.kredit.linur) for (const n of x.nr) { const t = (eftirNr.get(n) || {}).teikning || '?'; blod[t] = (blod[t] || 0) + 1; }
    return B.json(200, { verk: { id: verk.id, heiti: verk.heiti }, reiknad: new Date().toISOString(), ...nidurstada, kredit_eftir_bladi: blod });
  } catch (e) {
    return B.json(502, { error: String(e.message || e).slice(0, 300) });
  }
};
