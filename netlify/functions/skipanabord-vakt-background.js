// skipanabord-vakt-background.js — ÁÆTLAÐ (netlify.toml, kl. 07:20 og 21:20). Morgun- og kvöldvakt Skipanaborðsins (01.01.2027).
//
// Agnar 01.01.2027: „eitthvað af þessu scheduled yfirferðum, morgun kvöld, að þeir skilji eftir í log, og ef alvarlegt myndi
// koma ljós og ég geti þá beðið þig um að fara yfir þetta almennilega“.
// Vaktin mælir öll ljósin, ber þau saman við síðustu vakt og skilur eftir færslu í app_kv.skipanabord_vakt (30 síðustu):
// litina, hvað versnaði og ábendingar heilsuvaktarinnar í heilu lagi. Borðið sýnir hvað versnaði, og verkið „Morgun- og
// kvöldvaktin“ lætur lotu lesa færsluna. Sendir ekkert og breytir engu öðru. Pósturinn er ekki með: hann krefst innskráningar.
// Keyrslan sjálf fer í automation_runs (skipanabord-vakt), svo heilsuvaktin kl. 07:10 sjái ef hún hættir.
'use strict';
const L = require('./_bordljos');
const { skra } = require('./_keyrsluskra');

const GEYMDAR = 30;

// Sama próf og takkinn „Prófa allt“ á Kerfisheilsu: fæst aðgangslykill hjá Google og Payday, svarar Tímavera? Aðeins lestur. Án þess vissi
// enginn að tenging væri rofin fyrr en gögnin hættu að berast. Bregðist prófið sjálft segir tengingaljósið til um aldur síðustu prófunar.
const profaTengingar = () => L.innra(() => require('./kerfisheilsa'), { test: '1' }).catch((e) => console.warn('[skipanabord-vakt] tengingar', String((e && e.message) || e).slice(0, 160)));

async function vakta(nu) {
  const safn = await L.safna({ kaka: null, nu }, { hver: 25000, heild: 120000, samtimis: 4 });
  const { verk, bord } = L.reikna(safn.gogn, nu), log = await L.lesaLog(), ljos = { ...verk, bord };
  // Síðasta færsla þar sem ljósið mældist: eitt gat má hvorki fela það sem versnaði né búa til frétt.
  const adur = {};
  for (const k of log) for (const id of Object.keys(k.ljos || {})) if (!adur[id] && k.ljos[id].litur !== 'omaelt') adur[id] = k.ljos[id];
  const faersla = { timi: new Date(nu).toISOString(), ljos, versnad: L.versnad(adur, ljos), abendingar: ((safn.gogn.heilsa || {}).alerts || []).slice(0, 20), brast: safn.brast };
  return { faersla, keyrslur: [faersla, ...log].slice(0, GEYMDAR) };
}

exports.handler = async () => {
  const started_at = new Date().toISOString();
  try {
    await profaTengingar();
    const { faersla, keyrslur } = await vakta(Date.now());
    await L.sb('app_kv?on_conflict=key', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: L.LOG, value: { keyrslur }, updated_at: faersla.timi }) });
    const t = (litur) => Object.values(faersla.ljos).filter((x) => x.litur === litur).length;
    await skra('skipanabord-vakt', { started_at, detail: [t('raudur') + ' rauð', t('appelsinugulur') + ' appelsínugul', t('omaelt') + ' ómæld', faersla.versnad.length ? 'versnaði: ' + faersla.versnad.join(', ') : 'ekkert versnaði'].join(' · ') });
    return { statusCode: 200, body: '' };
  } catch (e) {
    await skra('skipanabord-vakt', { status: 'error', started_at, detail: String((e && e.message) || e) });
    return { statusCode: 500, body: '' };
  }
};
exports.vakta = vakta;
