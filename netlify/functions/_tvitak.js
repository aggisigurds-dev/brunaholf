// _tvitak.js — er sami reikningurinn þegar skráður undir ANNARRI Drive-skrá? (16.12.2026)
// doc-index og reikningar-read tvítöldu aðeins á drive_file_id, svo afrit sama reiknings í annarri möppu varð ný röð.
//
// Sami reikningur = sama númer og sama kredit-staða, hvorki kúnni né upphæð stangast á, og a.m.k. annað tveggja
// staðfestir (sami kúnni EÐA sama upphæð). Stangist þau á er röðin skráð eins og áður: rangt lesið númer má ekki
// láta raunverulegan reikning hverfa.

const nrAf = (s) => { const m = String(s || '').match(/\d{4,7}/); return m ? m[0] : ''; };
const erKredit = (r) => /kredit/i.test(String(r.notes || '')) || /kredit/i.test(String(r.file_name || ''));

function samiReikningur(til, { baseId, amount, kredit }) {
  if (erKredit(til) !== !!kredit) return false;
  const bA = til.customer_base_id, aA = til.amount == null ? null : Number(til.amount);
  const bB = baseId == null ? null : baseId, aB = amount == null ? null : Number(amount);
  if (bA != null && bB != null && String(bA) !== String(bB)) return false;
  if (aA != null && aB != null && aA !== aB) return false;
  return (bA != null && bB != null) || (aA != null && aB != null);
}

// Skilar elstu röðinni sem er sami reikningurinn, annars null. Bregðist leitin KASTAR hún: ekkert er skráð
// í blindni, skráin er lesin aftur í næstu keyrslu.
async function finnaTvitak({ url, headers, invoice_number, baseId, amount, kredit, driveFileId }) {
  const nr = nrAf(invoice_number);
  if (!nr) return null;
  const listi = encodeURIComponent(`("R-${nr}","${nr}")`);
  const r = await fetch(`${url}/rest/v1/customer_documents?doc_type=eq.reikningur&invoice_number=in.${listi}`
    + '&select=id,drive_file_id,customer_base_id,amount,notes,file_name&order=id.asc&limit=50', { headers });
  if (!r.ok) throw new Error('tvítakaleit ' + r.status);
  const radir = await r.json();
  return radir.find((x) => x.drive_file_id !== driveFileId && samiReikningur(x, { baseId, amount, kredit })) || null;
}

module.exports = { nrAf, samiReikningur, finnaTvitak };
