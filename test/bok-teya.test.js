// Posafærslur Teya (05.12.2026). Gögnin hér eru tilbúin.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../netlify/functions/_bok-teya');

const haus = '﻿Tegund greiðslu,Dagsetning,Tími,Heiti samnings,Greiðslumáti,Nafn posa,Auðkenni tækis,Staða,Upphæð';
const l = (teg, d, t, stada, u, s) => [teg, d, t, s || 'Prufu Slökkvitæki ehf', 'TERMINAL', 'Posi', 'abc', stada, u].join(',');

test('CSV: höfnuð og samþykkt á sömu sekúndu eru tvær færslur; endurtekin lína ein; annar samningur hafnað', () => {
  const y = T.lesaCsv([haus, l('PAYMENT', '2026-06-01', '10:00:00', 'HAFNAÐ', 500), l('PAYMENT', '2026-06-01', '10:00:00', 'SAMÞYKKT', 500), l('PAYMENT', '2026-06-01', '10:00:00', 'SAMÞYKKT', 500)].join('\r\n'), 'x.csv');
  assert.strictEqual(y.faerslur.length, 2);
  assert.match(T.lesaCsv([haus, l('PAYMENT', '2026-06-01', '10:00:00', 'SAMÞYKKT', 500, 'Annað ehf')].join('\n')).villa, /samningi/);
  assert.match(T.lesaCsv('a,b\n1,2').villa, /Færsluskýrsla/);
});

const t = (id, d, timi, u, o) => Object.assign({ id, tegund: 'PAYMENT', faersludagur: d, timi, upphaed: u, teya_stada: 'SAMÞYKKT', stada: 'nytt' }, o);
const s = (id, at, u, o) => Object.assign({ id, num: 'S-' + id, samtals: u, status: 'final', greitt_med: 'kort', paid_at: at }, o);

test('pörun: 1:1 eftir nálægasta tíma; hafnað telst ekki; langt bil og annar greiðslumáti verða aðeins tillaga', () => {
  const teya = [t('a', '2026-06-01', '10:00:00', 500), t('b', '2026-06-01', '11:00:00', 500), t('c', '2026-06-01', '11:00:00', 500, { teya_stada: 'HAFNAÐ' }),
    t('d', '2026-06-05', '09:00:00', 900), t('e', '2026-06-10', '09:00:00', 700)];
  const solur = [s(1, '2026-06-01T11:01:00Z', 500), s(2, '2026-06-01T10:02:00Z', 500), s(3, '2026-06-03T09:00:00Z', 900), s(4, '2026-06-10T09:05:00Z', 700, { greitt_med: 'greitt_sidar' })];
  const p = T.para(teya, solur);
  assert.deepStrictEqual([p.get('a').sala.id, p.get('b').sala.id, p.get('a').stada], [2, 1, 'parad']);
  assert.ok(!p.has('c'));
  assert.strictEqual(p.get('d').stada, 'tillaga');
  assert.strictEqual(p.get('e').stada, 'tillaga'); assert.match(p.get('e').nota, /ekki kort/);
});

test('endurgreiðsla parast við kreditsölu; önnur upphæð á sömu mínútum verður tillaga; ógild sala aldrei', () => {
  const teya = [t('r', '2026-06-01', '12:00:00', 400, { tegund: 'REFUND' }), t('m', '2026-06-02', '12:00:00', 1000), t('v', '2026-06-03', '12:00:00', 300)];
  const p = T.para(teya, [s(1, '2026-06-01T12:01:00Z', -400), s(2, '2026-06-02T12:05:00Z', 1200), s(3, '2026-06-03T12:00:00Z', 300, { status: 'void' })]);
  assert.strictEqual(p.get('r').stada, 'parad'); assert.strictEqual(p.get('m').stada, 'tillaga'); assert.match(p.get('m').nota, /önnur upphæð/); assert.ok(!p.has('v'));
});

test('ákvörðun notanda stendur; aðeins breyttar raðir skrifaðar; sölur utan posatímabils ekki taldar óstaðfestar', () => {
  const teya = [t('a', '2026-06-01', '10:00:00', 500, { stada: 'stadfest', matched_sala_id: '9' }), t('h', '2026-06-01', '10:00:00', 800, { stada: 'hunsad' }), t('b', '2026-06-02', '10:00:00', 500)];
  const solur = [s(9, '2026-06-02T10:00:00Z', 500), s(8, '2026-06-01T10:00:00Z', 800), s(7, '2026-07-01T10:00:00Z', 100)];
  assert.deepStrictEqual(T.breytingar(teya, solur), []);
  const y = T.yfirlit(teya, solur);
  assert.deepStrictEqual(y.solur_an.map((x) => x.id), [8]);
  assert.strictEqual(y.manudir[0].posi, 1800); assert.strictEqual(y.manudir[0].stadfest, 500);
});
