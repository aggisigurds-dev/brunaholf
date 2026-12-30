// efnislisti-lestur-background.js — áætlaður tvíburi efnislisti-lestur.js (áætluð föll fá 403 á HTTP). Skráir í automation_runs.
'use strict';
const { keyra, lysing } = require('./efnislisti-lestur.js');

exports.handler = async () => {
  const started_at = new Date().toISOString();
  let status = 'success', detail;
  try { const u = await keyra(); detail = lysing(u); if (u.villur.length) status = 'error'; } catch (e) { status = 'error'; detail = String(e.message || e); }
  const lykill = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    await fetch(`${process.env.SUPABASE_URL}/rest/v1/automation_runs`, { method: 'POST',
      headers: { apikey: lykill, Authorization: `Bearer ${lykill}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ job_name: 'efnislisti-lestur', status, detail: detail.slice(0, 1000), source: 'schedule', started_at, finished_at: new Date().toISOString() }) });
  } catch (_) { /* skráning má aldrei fella keyrsluna */ }
  return { statusCode: 200, body: detail };
};
