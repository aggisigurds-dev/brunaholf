// _vidhengi-tomt.js — er viðhengið ÖRUGGLEGA tómt? (16.12.2026, Verkefnalisti b364f595: „einhver sendi tóm skjöl úr svörum")
//
// AF HVERJU: 02.11.2026 fékk kúnni þjónustusamning sem var auð A4-síða (um 3 KB, engin mynd og enginn texti) og varð að
// biðja um nýjan. Vafra-verðir sjá ekki allar leiðir: viðhengi kemur líka sem Drive-skrá eða slóð sem gmail-send sækir
// sjálft, svo það er skoðað þar, rétt áður en pósturinn fer.
//
// REGLAN: Í VAFATILVIKI FER PÓSTURINN. Lögmæt sending sem stöðvast er verri en ein óstöðvuð. Aðeins þetta stöðvast:
//   · 0 bæti;
//   · læsiskrá Office (~$…, undir 1000 bætum);
//   · villusíða eða villusvar vistað sem .pdf;
//   · auð síða úr OKKAR PDF-teikningu (jsPDF, líka html2pdf): skráin heil, engin mynd og ekkert sem teiknar.
// PDF frá öðrum (Payday, dk, banki), dulritað, þjappað á annan hátt, Office með lykilorði og allt annað fer óhindrað.
'use strict';
const zlib = require('zlib');

// Virkjar sem setja eitthvað á blað: texti (Tj TJ ' "), myndir/form (Do, BI), skuggi (sh), fylltar/dregnar slóðir.
const TEIKNAR = /(?:^|[\s\)\]>])(?:Tj|TJ|Do|BI|sh|f\*|B\*|b\*|f|F|S|s|B|b|'|")(?=[\s\(\[<\/]|$)/;

// true AÐEINS ef þetta er heilt jsPDF-skjal með að minnsta kosti einum lesnum straumi og EKKERT teiknar neitt.
function autJsPdf(buf) {
  const s = buf.toString('latin1');
  if (!/\/Producer\s*\(jsPDF /.test(s) || !/%%EOF/.test(s.slice(-1024)) || !/\/Type\s*\/Page\b/.test(s)) return false;
  if (/\/Encrypt\b/.test(s) || /\/Subtype\s*\/Image\b/.test(s)) return false;
  let pos = 0, lesnir = 0;
  for (;;) {
    const i = s.indexOf('stream', pos);
    if (i < 0) return lesnir > 0;
    pos = i + 6;
    const eftir = s[i + 6] === '\r' && s[i + 7] === '\n' ? 8 : s[i + 6] === '\n' ? 7 : 0;
    if (!eftir || !/>>\s*$/.test(s.slice(Math.max(0, i - 8), i))) continue;   // orðið „stream" inni í texta
    const j = s.indexOf('endstream', i + eftir);
    if (j < 0) return false;                                                    // óvenjulegt — metum ekki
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
    lesnir++;
  }
}

// → ástæða á íslensku ef skjalið er örugglega tómt, annars null (= senda).
function tomtVidhengi(filename, content) {
  const nafn = String(filename || '');
  const buf = Buffer.isBuffer(content) ? content
    : Buffer.from(String(content || '').replace(/^data:[^,]*,/, ''), 'base64');
  if (!buf.length) return 'skráin er 0 bæti';
  if (/(^|[\\/])~\$/.test(nafn) && buf.length < 1000) return 'þetta er læsiskrá Office (~$…), ekki skjalið sjálft';
  if (!buf.subarray(0, 1024).includes('%PDF-')) {
    const villusida = /\.pdf$/i.test(nafn) && /^\s*(<!doctype html|<html[\s>]|\{\s*"(error|statusCode|message)")/i.test(buf.toString('latin1', 0, 200));
    return villusida ? 'skráin heitir .pdf en er villusíða, ekki skjal' : null;
  }
  return autJsPdf(buf) ? 'PDF-skjalið er auð síða' : null;
}

module.exports = { tomtVidhengi, autJsPdf };
