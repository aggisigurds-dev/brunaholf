// _bok-innholf.js — greinir hvað skrá í innhólfi bókhaldsins er (05.12.2026, Agnar: „takka, glugga, paste capable, sem
// ég get droppað inn csv, skjölum … síðan látið þig lesa úr því“). Hrein föll, prófuð. Ekkert er lesið inn hér.
'use strict';
const T = require('./_bok-teya');
const K = require('./_bok-banki');

const ending = (nafn) => { const m = /\.([a-z0-9]{1,8})$/i.exec(String(nafn || '')); return m ? m[1].toLowerCase() : 'bin'; };
const d = (s) => String(s || '').slice(8, 10) + '.' + String(s || '').slice(5, 7);
const TEYA_HAUS = /Tegund greiðslu/;

function excelRadir(buf) {
  const XLSX = require('xlsx');
  const wb = XLSX.read(buf, { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
}

/* Skilar { tegund: 'teya'|'teya_xlsx'|'banki'|'kort'|'skjal'|'annad', lysing }. Kastar aldrei: óþekkt skrá er 'annad'. */
function greina(nafn, buf) {
  const e = ending(nafn);
  try {
    if (e === 'csv' || e === 'txt') {
      const texti = buf.toString('utf8');
      if (TEYA_HAUS.test(texti.slice(0, 400))) {
        const y = T.lesaCsv(texti, nafn);
        if (y.villa) return { tegund: 'annad', lysing: y.villa };
        const dags = y.faerslur.map((f) => f.faersludagur).sort();
        return { tegund: 'teya', lysing: 'Posaskrá Teya: ' + y.faerslur.length + ' færslur, ' + d(dags[0]) + ' – ' + d(dags[dags.length - 1]) };
      }
      return { tegund: 'annad', lysing: e === 'txt' ? 'Texti' : 'CSV-skrá' };
    }
    if (e === 'xlsx' || e === 'xls') {
      const radir = excelRadir(buf);
      if (radir.slice(0, 5).some((r) => (r || []).some((c) => TEYA_HAUS.test(String(c || ''))))) return { tegund: 'teya_xlsx', lysing: 'Posaskrá Teya á Excel-sniði. Sæktu hana sem CSV til að lesa hana inn.' };
      if (K.erKortayfirlit(radir)) {
        const y = K.lesaKortayfirlit(radir);
        if (!y.villa) return { tegund: 'kort', lysing: 'Kortayfirlit: ' + y.kort.map((k) => k.heiti + ' (' + k.fjoldi + ' færslur)').join(', ') };
      } else {
        const y = K.lesaYfirlit(radir);
        if (!y.villa) return { tegund: 'banki', lysing: 'Bankayfirlit ' + y.reikningur + ': ' + y.faerslur.length + ' færslur' };
      }
      return { tegund: 'annad', lysing: 'Excel-skjal' };
    }
  } catch (_) { return { tegund: 'annad', lysing: 'Skráin las ekki sjálfkrafa' }; }
  if (/^(pdf|jpe?g|png|webp|heic|gif)$/.test(e)) return { tegund: 'skjal', lysing: e === 'pdf' ? 'PDF-skjal' : 'Mynd' };
  return { tegund: 'annad', lysing: 'Skrá (' + e + ')' };
}

module.exports = { greina, ending };
