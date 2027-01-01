// Fyrirspurnarformið á nýja vefnum. Keyrsla: node --test test/vefur-fyrirspurn.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

process.env.SUPABASE_URL = 'https://grunnur.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'prof';
const { handler, _prof } = require('../netlify/functions/vefur-fyrirspurn.js');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'vefur', 'index.html'), 'utf8');

let kall = [], svor = {};
global.fetch = async (url, init = {}) => {
  kall.push({ url, method: init.method || 'GET', body: init.body });
  const j = (b, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => b });
  if (url.includes('/storage/v1/object/sign/')) return j({ signedURL: '/object/sign/gatt/x?token=t' });
  if (url.includes('/storage/')) return j({}, svor.geymsla !== false);
  if (init.method === 'POST') return j(svor.rod || [{ id: 1 }], svor.vistun !== false);
  return j(svor.talning || []);
};
let nr = 0;
const gott = { thjonusta: 'arsskodun', nafn: 'Prófun ehf.', simi: '555-1234', heimilisfang: 'Prófgata 1', skilabod: 'Tólf tæki', fjoldi: '12', ms: 9000 };
const senda = async (b, h = {}, addr) => {
  kall = [];
  const r = await handler({ httpMethod: 'POST', headers: { origin: 'https://brunaholf.netlify.app', 'x-nf-client-connection-ip': addr || 'ip' + (++nr), ...h }, body: JSON.stringify(b) });
  return { kodi: r.statusCode, ...JSON.parse(r.body) };
};
const innsett = () => kall.filter((k) => k.method === 'POST' && k.url.includes('/rest/'));
test.beforeEach(() => { svor = {}; });

test('gild fyrirspurn verður mál á Master og svarið ber engin gögn', async () => {
  assert.deepStrictEqual(await senda(gott), { kodi: 200, ok: true });
  const m = JSON.parse(innsett()[0].body);
  assert.equal(m.source, 'vefur');
  assert.ok(!('assigned_to' in m));
  assert.match(m.title, /Ársskoðun slökkvitækja — Prófun ehf\., Prófgata 1/);
  assert.match(m.notes, /Fjöldi tækja: 12/);
  // Kranvörnin í grunninum sameinar eða stöðvar mál sem vélar stofna; fyrirspurn frá manneskju má aldrei lenda í henni.
  assert.doesNotMatch(m.created_by, /(claude|^ai$|^ai-|vakt|cron|audit|payday|sjalfv|combo|hunter|postur-|verkdagbok|cowork|gatt-)/i);
});
test('vantar nafn eða leið til að svara: 400 og ekkert vistað', async () => {
  for (const b of [{ ...gott, nafn: ' ' }, { ...gott, simi: '' }, { ...gott, simi: '12' }, { ...gott, netfang: 'ekki netfang' }]) {
    assert.equal((await senda(b)).kodi, 400);
    assert.equal(innsett().length, 0);
  }
});
test('ruslpóstur: falinn reitur eða of hröð útfylling fær ok en vistast ekki', async () => {
  for (const b of [{ ...gott, vefsida: 'http://x' }, { ...gott, ms: 300 }, { ...gott, ms: undefined }]) {
    assert.equal((await senda(b)).ok, true);
    assert.equal(kall.length, 0);
  }
});
test('önnur síða fær 403 og sjötta fyrirspurn frá sömu tölu 429', async () => {
  assert.equal((await senda(gott, { origin: 'https://annad.is' })).kodi, 403);
  for (let i = 0; i < 5; i++) assert.equal((await senda(gott, {}, 'sama')).kodi, 200);
  assert.equal((await senda(gott, {}, 'sama')).kodi, 429);
});
test('klukkustundarþak', async () => {
  svor.talning = Array(40).fill({ id: 1 });
  assert.equal((await senda(gott)).kodi, 429);
  assert.equal(innsett().length, 0);
});
test('villa eða tómt svar úr grunninum heitir aldrei móttekið', async () => {
  svor.vistun = false;
  assert.equal((await senda(gott)).kodi, 502);
  svor = { rod: [] };
  assert.equal((await senda(gott)).kodi, 502);
});
test('skjal: PDF vistast með hlekk, annað er hafnað þótt vafrinn kalli það mynd', async () => {
  const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 prófun skjals').toString('base64');
  assert.equal((await senda({ ...gott, skra: pdf, skra_nafn: 'skýrsla.pdf' })).kodi, 200);
  const m = JSON.parse(innsett()[0].body);
  assert.match(m.attachment_url, /^https:\/\/grunnur\.test\/storage\/v1\/object\/sign\/gatt\//);
  assert.match(m.notes, /Fylgiskjal: skýrsla\.pdf/);
  const f = innsett()[1];
  assert.match(f.url, /thjonustubeidni_files$/);
  assert.deepStrictEqual([JSON.parse(f.body).beidni_id, JSON.parse(f.body).url], [1, m.attachment_url]);
  const html = 'data:image/png;base64,' + Buffer.from('<html><script>1</script></html>').toString('base64');
  assert.equal((await senda({ ...gott, skra: html })).kodi, 400);
  svor.geymsla = false;
  assert.equal((await senda({ ...gott, skra: pdf })).kodi, 502);
});
test('síðan: valið í forminu, hlekkirnir og fallið nota sömu þjónustulykla', () => {
  // Síðan er með tvo vallista síðan 31.12.2026 (erindi og þjónusta); þjónustulyklarnir eru aðeins í fs-thjonusta.
  const listi = (HTML.match(/<select id="fs-thjonusta"[\s\S]*?<\/select>/) || [''])[0];
  const val = [...listi.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepStrictEqual([...val].sort(), Object.keys(_prof.THJONUSTA).sort());
  const hlekkir = [...HTML.matchAll(/data-fyrirspurn="([^"<]+)"/g)].map((m) => m[1]);
  assert.ok(hlekkir.length > 20);
  for (const h of hlekkir) assert.ok(val.includes(h), h);
  // Hver fyrirspurnarhlekkur opnar formið og heldur tölvupósti til vara.
  for (const m of HTML.matchAll(/<a [^>]*href="mailto:[^"]*\?subject=[^>]*>/g)) assert.match(m[0], /data-fyrirspurn=/);
});
