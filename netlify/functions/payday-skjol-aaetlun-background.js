// payday-skjol-aaetlun-background.js — Payday-afritin sótt SJÁLFKRAFA á ~2 vikna fresti (12.12.2026).
//
// Agnar 12.12.2026: „Mátt setja á 2v fresti". Keyrir sömu rökfræði og payday-skjol-background (reikningur-PDF +
// fylgiskjöl, t.d. Efnislisti, í payday_skjol / bucket payday-skjol). Án force: aðeins reikningar sem hafa ekki
// verið sóttir áður, svo keyrslan er stutt og skaðlaus. Í janúar er fyrra ár líka keyrt (desember-reikningar).
//
// Áætluð föll fá 403 á HTTP, svo áætlunin situr á þessum tvíbura og payday-skjol-background er áfram handvirkt.
// Cron hefur ekki „á 2 vikna fresti": 1. og 15. hvers mánaðar (netlify.toml). Skráir í automation_runs
// (job_name payday-skjol). LES úr Payday, skrifar aðeins í okkar Storage/töflu. Engu er eytt.
'use strict';
const base = require('./payday-skjol-background.js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function logRun(status, detail, started_at) {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/automation_runs`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ job_name: 'payday-skjol', status, detail: String(detail || '').slice(0, 1000), source: 'schedule', started_at, finished_at: new Date().toISOString() }),
    });
  } catch (_) { /* skráning má aldrei fella keyrsluna */ }
}

function arin(nu) {
  const ar = nu.getUTCFullYear();
  return nu.getUTCMonth() === 0 ? [ar - 1, ar] : [ar];
}

exports.handler = async () => {
  const started_at = new Date().toISOString();
  if (!SUPABASE_URL || !SUPABASE_KEY) return { statusCode: 500, body: 'env vantar' };
  const nidurstodur = [];
  let villa = false;
  for (const ar of arin(new Date())) {
    try {
      const svar = await (base._innra || base.handler)({ httpMethod: 'POST', headers: {}, body: null, queryStringParameters: { ar: String(ar) } });
      const s = JSON.parse(svar.body || '{}');
      if ((s.villur || []).length || s.timi_rann_ut) villa = true;
      nidurstodur.push(`${ar}: ${s.unnid || 0}/${s.fjoldi || 0} unnir, ${s.reikningar || 0} reikn., ${s.fylgiskjol || 0} fylgiskj.` +
        (s.villur && s.villur.length ? `, ${s.villur.length} villur: ${s.villur[0]}` : '') + (s.timi_rann_ut ? ', tími rann út' : ''));
    } catch (e) {
      villa = true;
      nidurstodur.push(`${ar}: ${String(e.message || e).slice(0, 300)}`);
    }
  }
  await logRun(villa ? 'error' : 'success', nidurstodur.join(' · '), started_at);
  return { statusCode: 200, body: JSON.stringify({ ok: !villa, nidurstodur }) };
};
exports._arin = arin;
