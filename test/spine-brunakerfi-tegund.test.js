// Tegund skjals úr texta (_spine.vidskiptategundSkjals): ársskoðun brunakerfis er brunakerfi, ekki slökkvitækjaúttekt (24.12.2026).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.SUPABASE_URL = 'https://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof';
const { vidskiptategundSkjals } = require('../netlify/functions/_spine');

test('texti með ársskoðun brunakerfis gefur brunakerfi, annað er óbreytt', async () => {
  const t = (text) => vidskiptategundSkjals({ text });
  assert.equal(await t('Ársskoðun brunaviðvörunarkerfis\nSkýrslugerð\nAkstur'), 'brunakerfi');
  assert.equal(await t('Ársskoðun á brunakerfi\nSkýrslugerð\nAkstur'), 'brunakerfi');
  assert.equal(await t('Yfirferð léttvatn\nSkýrslugerð\nAkstur'), 'uttekt');
  assert.equal(await t('Ársskoðun slökkvitækja\nSkýrslugerð\nAkstur'), 'uttekt');
  assert.equal(await t('Yfirferð Duft 6 kg'), 'bud');
});
