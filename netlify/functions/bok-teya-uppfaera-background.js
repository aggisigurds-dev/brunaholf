// bok-teya-uppfaera-background.js — Teya-uppgjörsskýrslur lesnar SJÁLFKRAFA (09.12.2026).
//
// Teya sendir „Uppgjörsskýrsluna þína" (PDF) á bokhald@eldklar.is hvern virkan dag um kl. 12:45. Áður las aðeins
// takkinn „Uppfæra" í Bókhald › Teya-uppgjör þær inn, svo skýrslur 07.–09.12 sátu ólesnar í pósthólfinu.
// Þetta fall keyrir NÁKVÆMLEGA sömu rökfræði (bok-teya.js → uppfaera) á áætlun, án innskráningar í Teya:
//   sækir skýrslupóstana í Gmail bókhaldshólfsins → vistar viðhengin → les PDF í bok_teya_skyrslur → parar aftur.
// Einstakar kortafærslur (bok_posafaerslur) koma EKKI úr þessum PDF-um; þær koma úr CSV-færsluskýrslu Teya-gáttarinnar.
//
// Áætluð föll fá 403 á HTTP, svo áætlunin situr á þessum -background tvíbura (sama mynstur og payday-pull-background).
// Skráir hverja keyrslu í automation_runs (job_name bok-teya-uppfaera). Engu er eytt; `solur` er aldrei breytt.
'use strict';
const T = require('./bok-teya.js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function logRun(status, detail, started_at) {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/automation_runs`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ job_name: 'bok-teya-uppfaera', status, detail: String(detail || '').slice(0, 1000), source: 'schedule', started_at, finished_at: new Date().toISOString() }),
    });
  } catch (_) { /* skráning má aldrei fella keyrsluna */ }
}

exports.handler = async () => {
  const started_at = new Date().toISOString();
  if (!SUPABASE_URL || !SUPABASE_KEY) return { statusCode: 500, body: 'env vantar' };
  const samtals = { nyjar: 0, mistokst: 0, parad: 0, umferdir: 0, postar: null, posturVilla: null };
  try {
    // uppfaera() les í 7 sek. lotum (hannað fyrir 10 sek. HTTP-fall); haldið áfram með framhald meðan eitthvað bíður.
    let b = { action: 'uppfaera' };
    for (let i = 0; i < 25; i++) {
      const svar = await T.uppfaera(b);
      const j = JSON.parse(svar.body || '{}');
      if (svar.statusCode !== 200 || !j.ok) throw new Error('uppfaera svaraði ' + svar.statusCode + ': ' + String(svar.body || '').slice(0, 200));
      samtals.umferdir++;
      samtals.nyjar += j.nyjar || 0;
      samtals.mistokst += j.mistokst || 0;
      samtals.parad += j.parad || 0;
      if (i === 0) { samtals.postar = j.postar; samtals.posturVilla = j.posturVilla; }
      if (!j.eftir) break;
      b = { action: 'uppfaera', framhald: true };
    }
    const lysing = `nýjar skýrslur ${samtals.nyjar} · póstar fundust ${samtals.postar ?? '?'} · parað ${samtals.parad}` +
      (samtals.mistokst ? ` · mistókst ${samtals.mistokst}` : '') + (samtals.posturVilla ? ` · póstvilla: ${samtals.posturVilla}` : '');
    await logRun(samtals.posturVilla || samtals.mistokst ? 'error' : 'success', lysing, started_at);
    return { statusCode: 200, body: JSON.stringify(samtals) };
  } catch (e) {
    await logRun('error', String(e.message || e), started_at);
    return { statusCode: 500, body: String(e.message || e).slice(0, 300) };
  }
};
