// bok-lesa-aaetlun-background.js — fylgiskjöl úr öllum pósthólfum + Drive lesin SJÁLFKRAFA í `kostnadur` (16.12.2026).
//
// Agnar 16.12.2026: „láta ískraft póstana fara … á einn stað og lesast síðan inn í kerfið sem kostnaður".
// bok-lesa-background var aðeins keyrt handvirkt (02.12 og 03.12), svo reikningar sem komu eftir það — m.a.
// Ískraft-reikningarnir á bokhald@eldklar.is — lágu ólesnir í postur_vidhengi. Þessi tvíburi keyrir sömu
// rökfræði tvisvar á dag: aðeins skjöl sem eru EKKI þegar í `kostnadur` (sami uppruni + id, eða sama sha256),
// auk endurlesturs á röðum sem féllu á tímabundnum AI-lestri og enginn hefur snert. Fastar skráarvillur
// (ógilt PDF, skemmd mynd) eru ekki reyndar aftur og merkja ekki keyrsluna sem error. Engu er eytt, ekkert sent.
//
// Áætluð föll fá 403 á HTTP, svo áætlunin situr hér og bok-lesa-background er áfram handvirkt (stjórnandi).
// Skráir í automation_runs (job_name bok-lesa). Stöðuna má líka sjá í app_kv['bok_lesa'].
'use strict';
const base = require('./bok-lesa-background.js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DAGAR_AFTUR = 45;

async function logRun(status, detail, started_at) {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/automation_runs`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ job_name: 'bok-lesa', status, detail: String(detail || '').slice(0, 1000), source: 'schedule', started_at, finished_at: new Date().toISOString() }),
    });
  } catch (_) { /* skráning má aldrei fella keyrsluna */ }
}

exports.handler = async () => {
  const started_at = new Date().toISOString();
  if (!SUPABASE_URL || !SUPABASE_KEY) return { statusCode: 500, body: 'env vantar' };
  const fra = new Date(Date.now() - DAGAR_AFTUR * 864e5).toISOString().slice(0, 10);
  try {
    const s = await base._keyra({ uppruni: 'allt', fra, max: '150' });
    const villa = !s || (s.villur || []).length > 0;
    await logRun(villa ? 'error' : 'ok', JSON.stringify({ fundid: s && s.fundid, nyjar: s && s.nyjar, endurlesid: s && s.endurlesid, tvitok: s && s.tvitok, varanlegar: s && s.varanlegar, villur: s && (s.villur || []).slice(0, 5) }), started_at);
  } catch (e) {
    await logRun('error', String(e.message || e), started_at);
  }
  return { statusCode: 200, body: 'ok' };
};
