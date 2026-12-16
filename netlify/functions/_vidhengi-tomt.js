// _vidhengi-tomt.js — er viðhengið tómt eða ónýtt? (16.12.2026, Verkefnalisti b364f595: „einhver sendi tóm skjöl úr svörum")
//
// AF HVERJU: 02.11.2026 fékk kúnni þjónustusamning sem var auð A4-síða (um 3 KB, engin mynd og enginn texti) og varð að
// biðja um nýjan. Vafra-verðir sjá ekki allar leiðir: viðhengi kemur líka sem Drive-skrá eða slóð sem gmail-send sækir
// sjálft. Hér er allt skoðað á einum stað, rétt áður en pósturinn fer.
//
// Reglan er varfærin: neitað er AÐEINS því sem er örugglega ónýtt. Það sem ekki er hægt að meta (dulritað PDF, óþekkt
// þjöppun, óþekkt skráarsnið) fer í gegn. Auð hvít MYND í PDF greinist ekki hér.
'use strict';
const zlib = require('zlib');

// Virkjar sem setja eitthvað á blað: texti (Tj TJ ' "), myndir/form (Do, BI), skuggi (sh), fylltar/dregnar slóðir.
const TEIKNAR = /(?:^|[\s\)\]>])(?:Tj|TJ|Do|BI|sh|f\*|B\*|b\*|f|F|S|s|B|b|'|")(?=[\s\(\[<\/]|$)/;

// true aðeins ef EKKERT í PDF-inu teiknar neitt; false ef eitthvað teiknar eða ekki er hægt að meta það.
function pdfAudur(buf) {
  const s = buf.toString('latin1');
  if (/\/Encrypt\b/.test(s)) return false;
  if (/\/Subtype\s*\/Image\b/.test(s)) return false;
  let pos = 0;
  for (;;) {
    const i = s.indexOf('stream', pos);
    if (i < 0) return true;
    pos = i + 6;
    const eftir = s[i + 6] === '\r' && s[i + 7] === '\n' ? 8 : s[i + 6] === '\n' ? 7 : 0;
    if (!eftir || !/>>\s*$/.test(s.slice(Math.max(0, i - 8), i))) continue;   // orðið „stream" inni í texta
    const j = s.indexOf('endstream', i + eftir);
    if (j < 0) return false;                                                    // klippt eða óvenjulegt — metum ekki
    pos = j + 9;
    const haus = s.slice(Math.max(s.lastIndexOf(' obj', i), 0), i);
    let gogn = buf.subarray(i + eftir, j);
    const sia = (haus.match(/\/Filter\s*(\[[^\]]*\]|\/\w+)/) || [])[1] || '';
    const siur = sia.match(/\/\w+/g) || [];
    if (siur.length > 1 || (siur.length === 1 && siur[0] !== '/FlateDecode')) return false;
    if (siur.length) {
      try { gogn = zlib.inflateSync(gogn, { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: 20 * 1024 * 1024 }); }
      catch (_) { return false; }
    }
    if (TEIKNAR.test(gogn.toString('latin1'))) return false;
  }
}

// → ástæða á íslensku ef viðhengið má ekki fara, annars null.
function tomtVidhengi(filename, content) {
  const nafn = String(filename || '');
  const buf = Buffer.isBuffer(content) ? content
    : Buffer.from(String(content || '').replace(/^data:[^,]*,/, ''), 'base64');
  const n = buf.length;
  if (!n) return 'skráin er 0 bæti';
  if (/(^|[\\/])~\$/.test(nafn)) return 'þetta er læsiskrá Office (~$…), ekki skjalið sjálft';
  if (/\.(docx|xlsx|pptx)$/i.test(nafn)) {
    return n < 1000 || buf.toString('latin1', 0, 2) !== 'PK' ? 'Office-skjalið er ónýtt (' + n + ' bæti)' : null;
  }
  const erPdf = buf.subarray(0, 1024).includes('%PDF-');
  if (!erPdf) {
    if (!/\.pdf$/i.test(nafn)) return null;
    if (n < 1000 || /^\s*[<{]/.test(buf.toString('latin1', 0, 64))) return 'skráin heitir .pdf en er ekki PDF-skjal (' + n + ' bæti)';
    return null;
  }
  return pdfAudur(buf) ? 'PDF-skjalið er auð síða (' + n + ' bæti)' : null;
}

module.exports = { tomtVidhengi, pdfAudur };
