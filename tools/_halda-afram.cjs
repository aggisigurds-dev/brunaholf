/* _halda-afram.cjs — lota stendur ekki kyrr á spurningu sem svarið er augljóst „já“ við (Agnar 16.11. og 02.12.2026).
 *
 * Mælt 16.11.2026: 19 af 36 umferðum enduðu á spurningu og lotan beið klukkustundum saman. Reglan (FAST UMBOÐ) stóð í
 * CLAUDE.md og dugði ekki. Stop-hookurinn lotu-lok.cjs kallar því á aminning(): endi svarið á leyfisspurningu sem snertir
 * ekkert af því sem Agnar á alltaf sjálfur fær lotan EINA áminningu og heldur áfram. Claude Code setur stop_hook_active á
 * næstu stöðvun, svo sama umferð fær aldrei tvær. Slökkt á vél: BH_HALDA_AFRAM=0. */
'use strict';

const LEYFI = new RegExp('(?<![\\p{L}])(' + [
  'á ég (?:(?:þá|líka|svo|kannski|núna|samt) )?að', 'viltu (?:að ég|líka að ég)', 'vilt þú að ég', 'má ég', 'eigum við að',
  'ætti ég að', 'should i', 'shall i', 'do you want me to', 'want me to', 'would you like me to', 'may i', 'ok to proceed',
].join('|') + ')(?![\\p{L}])', 'iu');

// Það sem Agnar á ALLTAF sjálfur (CLAUDE.md, „Spyrðu ALLTAF fyrst“). Hittist eitthvað af þessu fær spurningin að standa.
const HANS = new RegExp('(?<![\\p{L}])(' + [
  'tölvupóst\\p{L}*', 'póst(?:ur|inn|i|s|a|inum)?(?![\\p{L}])', 'sms', 'send[aiu]\\p{L}*', 'e-?mail', 'kröf[ua]\\p{L}*', 'krafa\\p{L}*',
  'reikning\\p{L}*', 'kredit\\p{L}*', 'endurgrei\\p{L}*', 'greiðsl\\p{L}*', 'payday', 'invoice', 'refund', 'payment',
  'eyð[aiu](?!bl)\\p{L}*', 'eytt', 'delete', 'sameina\\p{L}*', 'sameining\\p{L}*', 'kennit\\p{L}*',
  'verð(?:ið|in|inu|i|s|um|unum|breyt\\p{L}*|skr\\p{L}*|list\\p{L}*|lagn\\p{L}*)?(?![\\p{L}])', 'afsl[áæ]tt\\p{L}*', 'pric(?:e|es|ing)',
  'starfsm\\p{L}*', '(?:úr|í) þjónustu',
].join('|') + ')', 'iu');

const AMINNING = [
  'FAST UMBOÐ (Agnar 16.11.2026): þú endaðir á spurningu og lotan stendur kyrr þar til hann kemur aftur, oft klukkustundum síðar.',
  'Sé svarið augljóst „já“, eða þú getur valið sjálf og það er afturkræft og innan verksins sem hann bað um: gerðu það NÚNA',
  '(veldu það sem þú mæltir með) og segðu í einni línu hvað þú gerðir og hvernig það var prófað.',
  'Snúist spurningin um póst eða SMS út úr húsi, kröfur, reikninga, kredit eða peninga, eyðingu gagna, sameiningu fyrirtækja,',
  'kennitölu eða verð, eða borð annarra starfsmanna, eða sé valið raunverulega hans og verði ekki lesið úr gögnunum:',
  'endurtaktu spurninguna í EINNI línu og hættu. Þessi áminning kemur aðeins einu sinni í umferð.',
].join(' ');

const anKoda = (s) => String(s || '').replace(/```[\s\S]*?(```|$)/g, '\n').replace(/`[^`\n]*`/g, ' ');

/* Skilar { spurning, samhengi } ef svarið ENDAR á spurningu, annars null. */
function lokaspurning(texti) {
  const t = anKoda(texti).replace(/[\s*_"'”“’)\]>]+$/u, '');
  if (!t.endsWith('?')) return null;
  const malsgr = t.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  const sidasta = malsgr[malsgr.length - 1] || '';
  const fra = Math.max(sidasta.lastIndexOf('. ', sidasta.length - 2), sidasta.lastIndexOf('! '), sidasta.lastIndexOf('? ', sidasta.length - 2),
    sidasta.lastIndexOf(': '), sidasta.lastIndexOf('\n'));
  const spurning = sidasta.slice(fra + 1).trim();
  const samhengi = (sidasta.length < 80 && malsgr.length > 1 ? malsgr[malsgr.length - 2] + '\n' : '') + sidasta;
  return { spurning, samhengi: samhengi.slice(-700) };
}

/* 'afram' = leyfisspurning sem lotan á að leysa sjálf · 'hans' = Agnar á hana · null = engin leyfisspurning í lokin. */
function meta(texti) {
  const l = lokaspurning(texti);
  if (!l || !LEYFI.test(l.spurning)) return null;
  return HANS.test(l.samhengi) ? 'hans' : 'afram';
}

/* Úttak Stop-hooksins: JSON sem lætur lotuna halda áfram, eða '' þegar hún má stöðvast. Kastar aldrei. */
function aminning(inn) {
  try {
    if (process.env.BH_HALDA_AFRAM === '0' || !inn || inn.stop_hook_active) return '';
    return meta(inn.last_assistant_message) === 'afram' ? JSON.stringify({ decision: 'block', reason: AMINNING }) : '';
  } catch (_) { return ''; }
}

module.exports = { aminning, meta, lokaspurning };
