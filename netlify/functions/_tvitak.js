// _tvitak.js — er sami reikningurinn þegar skráður undir ANNARRI Drive-skrá? (16.12.2026)
// doc-index og reikningar-read tvítöldu aðeins á drive_file_id, svo afrit sama reiknings í annarri möppu varð ný röð.
//
// Sami reikningur = sama númer og sama kredit-staða, hvorki kúnni né upphæð stangast á, og a.m.k. annað tveggja
// staðfestir (sami kúnni EÐA sama upphæð). Stangist þau á er röðin skráð eins og áður: rangt lesið númer má ekki
// láta raunverulegan reikning hverfa.

const nrAf = (s) => { const m = String(s || '').match(/\d{4,7}/); return m ? m[0] : ''; };
const erKredit = (r) => /kredit/i.test(String(r.notes || '')) || /kredit/i.test(String(r.file_name || ''));

function samiReikningur(til, { baseId, amount, kredit, date }) {
  if (erKredit(til) !== !!kredit) return false;
  const bA = til.customer_base_id, aA = til.amount == null ? null : Number(til.amount);
  const bB = baseId == null ? null : baseId, aB = amount == null ? null : Number(amount);
  if (bA != null && bB != null && String(bA) !== String(bB)) return false;
  // Eldri raðir bera sumar upphæðina fyrir afslátt: sama númer, sami kúnni og sami útgáfudagur er sami reikningurinn.
  if (bA != null && bB != null && date && til.doc_date && String(til.doc_date).slice(0, 10) === date) return true;
  if (aA != null && aB != null && aA !== aB) return false;
  return (bA != null && bB != null) || (aA != null && aB != null);
}

// Stólpa-útprentun hefur hvorki R-númer né „Reikningur nr": númerið (10xxxx/11xxxx) stendur eitt sér. Án þess var
// tvítakaleitinni sleppt og hvert eintak varð ný röð. Kt, upphæðir (með punkti) og „S-10xxxx" tilvísanir teljast ekki;
// tvö ólík númer = ekkert númer.
function stolpaNumer(text) {
  const t = String(text || '');
  if (!/VSK\s*nr\.?\s*:?\s*98107/i.test(t)) return null;
  const nr = new Set(t.match(/(?<![\d.,\-])1[01]\d{4}(?![\d.,\-])/g) || []);
  return nr.size === 1 ? [...nr][0] : null;
}

// Skilar elstu röðinni sem er sami reikningurinn, annars null. Bregðist leitin KASTAR hún: ekkert er skráð
// í blindni, skráin er lesin aftur í næstu keyrslu.
async function finnaTvitak({ url, headers, invoice_number, baseId, amount, kredit, date, driveFileId }) {
  const nr = nrAf(invoice_number);
  if (!nr) return null;
  const listi = encodeURIComponent(`("R-${nr}","${nr}")`);
  const r = await fetch(`${url}/rest/v1/customer_documents?doc_type=eq.reikningur&invoice_number=in.${listi}`
    + '&select=id,drive_file_id,customer_base_id,amount,doc_date,notes,file_name&order=id.asc&limit=50', { headers });
  if (!r.ok) throw new Error('tvítakaleit ' + r.status);
  const radir = await r.json();
  return radir.find((x) => x.drive_file_id !== driveFileId && samiReikningur(x, { baseId, amount, kredit, date })) || null;
}

module.exports = { nrAf, stolpaNumer, samiReikningur, finnaTvitak };
