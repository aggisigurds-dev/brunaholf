// _kostnadur-lesa.js — deilt: Claude les eitt fylgiskjal (PDF / mynd / CSV) í fast JSON-snið.
//
// Notað af kostnadur-sync-background.js (Gmail eldklar@) og bok-lesa-background.js (öll pósthólf úr
// `postur_vidhengi` + Drive-mappan með bókhaldsreikningum). Eitt snið, einn lestur — svo sama skjalið
// lesist eins hvaðan sem það kemur (02.12.2026, bókhaldskerfið: undirbúningur fyrir VSK og ársreikning).
//
// Hrein föll (felagUr, skraarheiti, tvitakslykill, radUrAi, undirbuaSkjal, erVaranlegVilla) eru prófuð í test/kostnadur-lesa.test.js.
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
  'reiknings). reikningsnr = númer reikningsins sjálfs hjá seljanda („Reikningsnr.“, „Reikningur nr.“, „Reikningur“ + númer, ' +
  '„Invoice no.“), skrifað nákvæmlega eins og það stendur; standi ekkert reikningsnúmer á skjalinu er gildið null. ALDREI banka- eða greiðslunúmer: ekki ' +
  'bankareikningur, kröfunúmer, seðilnúmer, tilvísunarnúmer greiðslu, heimildarnúmer, kortanúmer eða strikamerki, og ekki ' +
  'afhendingar-, pöntunar-, skjala- eða viðskiptamannanúmer. Standi bæði reikningsnúmer og kvittunarnúmer á skjalinu ræður reikningsnúmerið. ' +
  'Kennitölur sem 10 tölustafir án bandstriks. tilvisun = verknúmer, pöntunarnúmer, ' +
  'heimilisfang eða nafn sem skjalið nefnir (tómur strengur ef ekkert). linur = vörulínur reiknings (vorunr = ' +
  'vörunúmer seljanda ef það sést), eða færslur á Teya-/kortayfirliti (dags + upphaed + kort). samantekt = ' +
  'ein stutt setning á íslensku. vissa = 0–1 hversu viss þú ert um lesturinn. Notaðu null þegar gildi ' +
  'sést ekki (í reitum sem leyfa ekki null: tómur strengur) — aldrei giska á tölur, kennitölur eða númer.';

// Fastar villur (ógilt PDF, skemmd mynd, óstutt snið) eiga EKKI að fara aftur í Claude og EKKI að
// endast í endalausum endurlestri. Forskeytið er það sem bok-lesa / kostnadur-sync þekkja.
const VARANLEG_FORSKEYTI = /^(Ógilt PDF:|Ógild mynd:|Óstutt skráarsnið:|Tóm skrá:)/;

function varanlegVilla(skilabod) {
  const e = new Error(String(skilabod || 'Ógilt PDF: óþekkt villa'));
  e.varanleg = true;
  return e;
}
function erVaranlegVilla(villa) {
  if (villa && villa.varanleg) return true;
  return VARANLEG_FORSKEYTI.test(String((villa && villa.message) || villa || ''));
}
function villaTexti(e) {
  return String((e && e.message) || e || '').slice(0, 400);
}

function bufAf(buf) {
  if (Buffer.isBuffer(buf)) return buf;
  if (buf instanceof Uint8Array) return Buffer.from(buf);
  return Buffer.from(buf || []);
}
/* sleppa UTF-8 BOM og bili/línuskilum fremst — Anthropic krefst þess að PDF byrji á %PDF. */
function hreinsaHaus(buf) {
  let b = bufAf(buf);
  if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) b = b.subarray(3);
  let i = 0;
  while (i < b.length && (b[i] === 0x09 || b[i] === 0x0a || b[i] === 0x0d || b[i] === 0x20)) i++;
  return i ? b.subarray(i) : b;
}
function erPdf(buf) {
  const b = hreinsaHaus(buf);
  return b.length >= 4 && b.subarray(0, 4).toString('latin1') === '%PDF';
}
function klippaPdf(buf) {
  const b = bufAf(buf);
  const eof = b.lastIndexOf(Buffer.from('%%EOF'));
  if (eof < 0) return b;
  let end = eof + 5;
  if (b[end] === 0x0d) end++;
  if (b[end] === 0x0a) end++;
  return b.subarray(0, end);
}
/* Drive/póstur vistar stundum MIME-hjúp (multipart/form-data) með .pdf-endingu.
 * kostnadur #1585 (Sýn PB14791292) var nákvæmlega þannig: fyrstu bætin voru
 * `------=_Part_…` en gilt %PDF-1.4 sat inni í hlutanum. */
function pdfUrMime(buf) {
  const b = bufAf(buf);
  const haus = b.subarray(0, Math.min(b.length, 800)).toString('latin1');
  if (!(b.subarray(0, 2).toString('latin1') === '--' || /Content-Type:\s*(multipart\/|application\/pdf)/i.test(haus))) return null;
  const pdfAt = b.indexOf(Buffer.from('%PDF'));
  if (pdfAt >= 0) return klippaPdf(b.subarray(pdfAt));
  if (!/Content-Transfer-Encoding:\s*base64/i.test(haus)) return null;
  const skil = b.indexOf(Buffer.from('\r\n\r\n'));
  const skil2 = skil < 0 ? b.indexOf(Buffer.from('\n\n')) : skil;
  if (skil2 < 0) return null;
  const body = b.subarray(skil2 + (skil >= 0 ? 4 : 2)).toString('latin1').replace(/[^A-Za-z0-9+/=]/g, '');
  if (!body) return null;
  try {
    const decoded = Buffer.from(body, 'base64');
    return erPdf(decoded) ? klippaPdf(hreinsaHaus(decoded)) : null;
  } catch (_) { return null; }
}
function pdfUrBuf(buf) {
  const b = hreinsaHaus(buf);
  if (b.length >= 4 && b.subarray(0, 4).toString('latin1') === '%PDF') return b;
  return pdfUrMime(b);
}
function erJpeg(b) { return b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff; }
function erPng(b) { return b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a; }
function erWebp(b) { return b.length >= 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'; }
function myndUrBuf(buf, mime) {
  const b = hreinsaHaus(buf);
  if (mime === 'image/jpeg' || mime === 'image/jpg') return erJpeg(b) ? b : null;
  if (mime === 'image/png') return erPng(b) ? b : null;
  if (mime === 'image/webp') return erWebp(b) ? b : null;
  return null;
}

/* Undirbýr bætin áður en þau fara til Claude. Skilar { buf, mime } eða { villa }. */
function undirbuaSkjal(att, buf) {
  const mime = att && att.mime;
  const b = bufAf(buf);
  if (!b.length) return { villa: 'Tóm skrá: ekkert innihald til að lesa' };
  if (mime === 'application/pdf') {
    const pdf = pdfUrBuf(b);
    if (!pdf) return { villa: 'Ógilt PDF: skráin byrjar ekki á %PDF (villusíða, MIME-hjúpur án PDF eða skemmd skrá með .pdf-endingu)' };
    return { buf: pdf, mime: 'application/pdf' };
  }
  if (mime === 'text/csv') return { buf: b, mime };
  if (/^image\/(jpeg|jpg|png|webp)$/.test(String(mime || ''))) {
    const mynd = myndUrBuf(b, mime);
    if (!mynd) return { villa: 'Ógild mynd: skráin passar ekki við ' + mime };
    return { buf: mynd, mime: mime === 'image/jpg' ? 'image/jpeg' : mime };
  }
  return { villa: 'Óstutt skráarsnið: ' + (mime || 'óþekkt') };
}

function claudeSkraVilla(status, skilabod, mime) {
  if (status !== 400) return false;
  const s = String(skilabod || '');
  if (/credit balance|union types|json_schema|api[_ ]?key|invalid x-api-key/i.test(s)) return false;
  if (mime === 'application/pdf') return /pdf|%PDF|media_processing/i.test(s);
  if (/^image\//.test(String(mime || ''))) return /image|media_processing|could not process/i.test(s);
  return false;
}

async function lesa(att, buf, samhengi) {
  const undir = undirbuaSkjal(att, buf);
  if (undir.villa) throw varanlegVilla(undir.villa);
  if (!ANTHROPIC) throw new Error('ANTHROPIC_API_KEY vantar í Netlify');
  buf = undir.buf;
  const mime = undir.mime;
  let blokk;
  if (mime === 'application/pdf') blokk = { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') } };
  else if (mime === 'text/csv') blokk = { type: 'text', text: 'CSV-SKRÁ (' + att.fn + '):\n' + buf.toString('utf8').slice(0, 60000) };
  else blokk = { type: 'image', source: { type: 'base64', media_type: mime, data: buf.toString('base64') } };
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
  if (!r.ok) {
    const msg = 'Claude ' + r.status + ': ' + JSON.stringify(j.error || j).slice(0, 240);
    if (claudeSkraVilla(r.status, msg, mime)) throw varanlegVilla((mime === 'application/pdf' ? 'Ógilt PDF: ' : 'Ógild mynd: ') + msg);
    throw new Error(msg);
  }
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

module.exports = { MODEL, SCHEMA, SYSTEM, FELOG, KT_FELAG, lesa, dagsEda, tala, kt, felagUr, visbendingUr, radUrAi, erHunsad, tvitakslykill, skraarheiti, erPdf, pdfUrBuf, undirbuaSkjal, erVaranlegVilla, varanlegVilla, villaTexti };
