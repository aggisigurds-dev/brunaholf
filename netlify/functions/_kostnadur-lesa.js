// _kostnadur-lesa.js — deilt: Claude les eitt fylgiskjal (PDF / mynd / CSV) í fast JSON-snið.
//
// Notað af kostnadur-sync-background.js (Gmail eldklar@) og bok-lesa-background.js (öll pósthólf úr
// `postur_vidhengi` + Drive-mappan með bókhaldsreikningum). Eitt snið, einn lestur — svo sama skjalið
// lesist eins hvaðan sem það kemur (02.12.2026, bókhaldskerfið: undirbúningur fyrir VSK og ársreikning).
//
// Hrein föll (felagUr, skraarheiti, tvitakslykill, radUrAi) eru prófuð í test/kostnadur-lesa.test.js.
'use strict';

const ANTHROPIC = process.env.ANTHROPIC_API_KEY || '';
const MODEL = process.env.KOSTNADUR_MODEL || 'claude-opus-5';

// Félögin tvö — tvær kennitölur, tvær VSK-skrár, aldrei blandað (endurskodandi.md).
const FELOG = {
  brunaholf: { nafn: 'Brunahólf ehf.', kt: '5204172300' },
  slokkvitaeki: { nafn: 'Brunahólf Slökkvitæki ehf.', kt: '6005080400' },
};
const KT_FELAG = { 5204172300: 'brunaholf', 6005080400: 'slokkvitaeki' };

const nullable = (t) => ({ anyOf: [{ type: t }, { type: 'null' }] });
// Claude-API leyfir mest 16 reiti með union-tegund (anyOf / type-fylki) í json_schema. Skemað var með 21 og
// HVER lestur féll frá ~10.12.2026 (Claude 400 „too many parameters with union types“) — reikningar lentu
// tómir í kostnaði. Aukareitir sem mega vanta eru því venjulegir strengir (tómur strengur = sést ekki) og
// radUrAi breytir '' í null. 21 → 13. Bættu ekki við nullable-reit án þess að telja (próf í test/).
const strengur = { type: 'string' };
const SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    tegund: { type: 'string', enum: ['reikningur', 'kreditreikningur', 'kvittun', 'tollskjal', 'teya_yfirlit', 'kortayfirlit', 'yfirlit_lanardrottins', 'greidsluselill', 'okkar_reikningur', 'tilbod', 'annad'] },
    flokkur: { type: 'string', enum: ['verkstaedi', 'verk', 'lager', 'efni', 'rekstur', 'bill', 'hugbunadur', 'annad', 'ekki_kostnadur'] },
    seljandi: nullable('string'),
    seljandi_kt: nullable('string'),
    seljandi_vsknr: strengur,
    kaupandi: strengur,
    kaupandi_kt: strengur,
    reikningsnr: nullable('string'),
    dags: nullable('string'),
    gjalddagi: nullable('string'),
    upphaed: nullable('number'),
    upphaed_an_vsk: nullable('number'),
    vsk: nullable('number'),
    vsk_24: nullable('number'),
    vsk_11: nullable('number'),
    gjaldmidill: strengur,
    tilvisun: strengur,
    samantekt: { type: 'string' },
    vissa: { type: 'number' },
    linur: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        properties: { lysing: { type: 'string' }, vorunr: strengur, magn: nullable('number'), einingarverd: nullable('number'), upphaed: nullable('number'), dags: strengur, kort: strengur },
        required: ['lysing', 'vorunr', 'magn', 'einingarverd', 'upphaed', 'dags', 'kort'],
      },
    },
  },
  required: ['tegund', 'flokkur', 'seljandi', 'seljandi_kt', 'seljandi_vsknr', 'kaupandi', 'kaupandi_kt', 'reikningsnr', 'dags', 'gjalddagi',
    'upphaed', 'upphaed_an_vsk', 'vsk', 'vsk_24', 'vsk_11', 'gjaldmidill', 'tilvisun', 'samantekt', 'vissa', 'linur'],
};

const SYSTEM =
  'Þú lest fylgiskjöl fyrir bókhald tveggja íslenskra einkahlutafélaga: Brunahólf ehf. (kt. 520417-2300, ' +
  'brunaþéttingar/eldvarnir í byggingum) og dótturfélagið Brunahólf Slökkvitæki ehf. (kt. 600508-0400, áður ' +
  'Slökkvitæki ehf.: þjónusta við slökkvitæki, brunaslöngur og reykskynjara, verkstæði og vörusala). ' +
  'Dragðu út gögnin nákvæmlega eins og þau standa á skjalinu og flokkaðu það.\n' +
  'tegund: reikningur (reikningur frá birgi/seljanda á annað félagið), kreditreikningur (kredit frá birgi — ' +
  'upphæðir NEIKVÆÐAR), kvittun, tollskjal (tollskýrsla, skuldfærslutilkynning eða greiðsluskjal tollyfirvalda ' +
  'vegna innflutnings — vsk = aðflutnings-VSK eins og hann stendur á skjalinu; á FLUTNINGSREIKNINGI frá Eimskip/' +
  'Samskipum er tegundin reikningur og útlögð aðflutningsgjöld eru EKKI vsk reikningsins), teya_yfirlit (uppgjör frá Teya — færslur í linur), kortayfirlit, ' +
  'yfirlit_lanardrottins (hreyfinga-/stöðuyfirlit frá birgi, ekki reikningur), greidsluselill, okkar_reikningur ' +
  '(reikningur sem annað félagið OKKAR gaf út — við erum seljandinn), tilbod, annad.\n' +
  'flokkur: verkstaedi (rekstrarvörur/varahlutir/áfyllingarefni fyrir verkstæðið), verk (kostnaður á ákveðið ' +
  'verk eða viðskiptavin — verknúmer, heimilisfang eða kúnni nefndur), lager (vörur til endursölu: slökkvitæki, ' +
  'reykskynjarar, slöngur, skilti), efni (brunaþéttiefni og annað efni í verk), rekstur (sími, húsnæði, ' +
  'tryggingar, bókhald, gjöld, flutningur), bill (eldsneyti, viðgerðir, dekk), hugbunadur (áskriftir), annad, ' +
  'ekki_kostnadur (okkar eigin reikningar, auglýsingar, yfirlit, skjöl sem eru ekki kostnaður).\n' +
  'kaupandi / kaupandi_kt = sá sem reikningurinn er stílaður Á (viðtakandi). seljandi_vsknr = VSK-númer ' +
  'seljanda ef það stendur á skjalinu. Upphæðir í krónum sem tölur án þúsundaskila (12.400 kr → 12400). ' +
  'upphaed = heildarupphæð MEÐ VSK; upphaed_an_vsk = samtals án VSK; vsk = VSK alls; vsk_24 og vsk_11 = ' +
  'VSK í hvoru þrepi ef sundurliðað (annars null). Dagsetningar sem YYYY-MM-DD (dags = útgáfudagur ' +
  'reiknings). Kennitölur sem 10 tölustafir án bandstriks. tilvisun = verknúmer, pöntunarnúmer, ' +
  'heimilisfang eða nafn sem skjalið nefnir (tómur strengur ef ekkert). linur = vörulínur reiknings (vorunr = ' +
  'vörunúmer seljanda ef það sést), eða færslur á Teya-/kortayfirliti (dags + upphaed + kort). samantekt = ' +
  'ein stutt setning á íslensku. vissa = 0–1 hversu viss þú ert um lesturinn. Notaðu null þegar gildi ' +
  'sést ekki (í reitum sem leyfa ekki null: tómur strengur) — aldrei giska á tölur, kennitölur eða númer.';

async function lesa(att, buf, samhengi) {
  if (!ANTHROPIC) throw new Error('ANTHROPIC_API_KEY vantar í Netlify');
  let blokk;
  if (att.mime === 'application/pdf') blokk = { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') } };
  else if (att.mime === 'text/csv') blokk = { type: 'text', text: 'CSV-SKRÁ (' + att.fn + '):\n' + buf.toString('utf8').slice(0, 60000) };
  else blokk = { type: 'image', source: { type: 'base64', media_type: att.mime === 'image/jpg' ? 'image/jpeg' : att.mime, data: buf.toString('base64') } };
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json', 'x-api-key': ANTHROPIC, 'anthropic-version': '2023-06-01',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
    },
    body: JSON.stringify({
      model: MODEL, max_tokens: 12000, system: SYSTEM,
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: [blokk, { type: 'text', text: 'Skráarheiti: ' + att.fn + '\n' + (samhengi || '') }] }],
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Claude ' + r.status + ': ' + JSON.stringify(j.error || j).slice(0, 240));
  if (j.stop_reason === 'refusal') throw new Error('Claude hafnaði skjalinu' + (j.stop_details && j.stop_details.category ? ' (' + j.stop_details.category + ')' : ''));
  if (j.stop_reason === 'max_tokens') throw new Error('Svarið klipptist (max_tokens)');
  const text = (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  return JSON.parse(text);
}

const dagsEda = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? s : null);
const tala = (v) => (v == null || v === '' || isNaN(+v) ? null : Math.round(+v));
const kt = (s) => { const d = String(s || '').replace(/\D/g, ''); return d.length === 10 ? d : null; };

/* Hvoru félaginu tilheyrir skjalið? Skjalið sjálft ræður (kennitala kaupanda; á okkar eigin reikningi
 * kennitala seljanda); annars vísbending úr uppruna (pósthólf / mappa). null = óvíst — aldrei giskað. */
function felagUr(ai, visbending) {
  const k = kt(ai && ai.kaupandi_kt);
  if (k && KT_FELAG[k]) return KT_FELAG[k];
  const s = kt(ai && ai.seljandi_kt);
  if (s && KT_FELAG[s]) return KT_FELAG[s];
  return visbending === 'brunaholf' || visbending === 'slokkvitaeki' ? visbending : null;
}
/* Vísbending um félag úr pósthólfi og möppu. Mappan „Slökkvitæki/…“ í Brunahólfs-hólfinu vinnur. */
function visbendingUr(account, mappa) {
  const m = String(mappa || '').toLowerCase();
  if (/sl[oö]kkvit/.test(m)) return 'slokkvitaeki';
  if (/brunah[oó]lf/.test(m)) return 'brunaholf';
  const a = String(account || '').toLowerCase();
  // slokkvitaeki@brunaholf.is er pósthólf Slökkvitækja á Brunahólfs-léninu (fannst við leit í öllum hólfum 02.12.2026).
  if (/@eldklar\.is$/.test(a) || /^sl[oö]kkvit[^@]*@/.test(a)) return 'slokkvitaeki';
  if (/@brunaholf\.is$/.test(a)) return 'brunaholf';
  return null;
}

// Línureitir sem eru strengir í skemanu: '' (sést ekki) → null, svo línurnar líti út eins og áður.
const tomtNull = (l) => Object.assign({}, l, { vorunr: (l && l.vorunr) || null, dags: (l && l.dags) || null, kort: (l && l.kort) || null });

/* AI-svar → reitir í `kostnadur`. Snertir AÐEINS það sem lesið er úr skjalinu. */
function radUrAi(ai) {
  const r = {
    tegund: ai.tegund, flokkur: ai.flokkur, seljandi: ai.seljandi, seljandi_kt: kt(ai.seljandi_kt),
    seljandi_vsknr: ai.seljandi_vsknr ? String(ai.seljandi_vsknr).replace(/\D/g, '') || null : null,
    kaupandi: ai.kaupandi || null, kaupandi_kt: kt(ai.kaupandi_kt),
    reikningsnr: ai.reikningsnr, dags: dagsEda(ai.dags), gjalddagi: dagsEda(ai.gjalddagi),
    upphaed: tala(ai.upphaed), upphaed_an_vsk: tala(ai.upphaed_an_vsk), vsk: tala(ai.vsk),
    vsk_24: tala(ai.vsk_24), vsk_11: tala(ai.vsk_11), gjaldmidill: ai.gjaldmidill || 'ISK',
    linur: Array.isArray(ai.linur) ? ai.linur.slice(0, 300).map(tomtNull) : [], samantekt: ai.samantekt, tilvisun: ai.tilvisun || null,
    ai_vissa: typeof ai.vissa === 'number' ? ai.vissa : null,
  };
  return r;
}
const erHunsad = (ai) => ai.flokkur === 'ekki_kostnadur' || ai.tegund === 'okkar_reikningur';

/* Sama skjal úr tveimur áttum (póstur + Drive, eða tvö pósthólf) = sami lykill. null = ekki hægt að bera saman. */
function tvitakslykill(r) {
  const s = kt(r.seljandi_kt);
  const nr = String(r.reikningsnr || '').replace(/[^0-9a-z]/gi, '').toLowerCase();
  if (!s || !nr) return null;
  return s + '|' + nr;
}

const ISL = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ý: 'y', ð: 'd', þ: 'th', æ: 'ae', ö: 'o', Á: 'A', É: 'E', Í: 'I', Ó: 'O', Ú: 'U', Ý: 'Y', Ð: 'D', Þ: 'Th', Æ: 'Ae', Ö: 'O' };
const hreint = (s) => String(s || '').replace(/[áéíóúýðþæöÁÉÍÓÚÝÐÞÆÖ]/g, (c) => ISL[c]).normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\b(ehf|hf|slf|sf|ohf)\b\.?/gi, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/* Skráarheiti Agnars (02.12.2026): dagsetning _ reikningsnúmer _ fyrirtæki _ kennitala _ upphæð með VSK.
 * null ef eitthvað af þessu fimm vantar — skrá er aldrei endurnefnd á hálfum gögnum. */
function skraarheiti(r, ending) {
  const d = dagsEda(r.dags), nr = hreint(r.reikningsnr), nafn = hreint(r.seljandi).slice(0, 40), k = kt(r.seljandi_kt), u = tala(r.upphaed);
  if (!d || !nr || !nafn || !k || u == null) return null;
  return [d, nr, nafn, k.slice(0, 6) + '-' + k.slice(6), u].join('_') + '.' + (String(ending || 'pdf').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'pdf');
}

module.exports = { MODEL, SCHEMA, SYSTEM, FELOG, KT_FELAG, lesa, dagsEda, tala, kt, felagUr, visbendingUr, radUrAi, erHunsad, tvitakslykill, skraarheiti };
