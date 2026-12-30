/* bokun-skjol.js — hvaða skjöl „🏦 Senda í bókun" býður og hakar (16.12.2026).
 *
 * Agnar 16.12.2026: „Fullllt af röngum pdf ennþá, sérstaklega milli kerfa". Mælt sama dag á efnislisti_documents: af 95
 * (verkstaður, mánuður) með skjöl bauð glugginn eitthvað rangt í 61: Payday-reikninginn sjálfan sem „Efnislista" í 12,
 * fleiri en eina útgáfu Efnislistans hakaða í 11 og skrá sem er ekki PDF (xlsx, ods) með endingunni .pdf í 44.
 *
 * REGLURNAR
 *  - Payday-reikningur (payday_reikningur) er aldrei viðhengi: hann er þegar til. Glugginn sýnir hann sem viðvörun.
 *  - Efnislistinn sem hubbinn smíðar fer í EINNI útgáfu: aðalskjalið ⭐ ef það er þannig skjal, annars sú nýjasta.
 *  - Tímaskýrslan er ekki hökuð þegar samsetta skjalið (Efnislisti + Tímaskýrsla) sem er valið er jafnnýtt eða nýrra.
 *  - Sama upphlaðna skjalið og aðalskjalið (nafnið eins, „(1)" eða „[45]" frátalið) er ekki hakað.
 *  - Ekkert er falið nema nákvæm tvítök: það sem er ekki hakað stendur í listanum með skýringu og má haka.
 * Hrein föll, ekkert net og enginn skrif. Próf: test/bokun-skjol.test.js.
 */
(function () {
  'use strict';
  var SMIDAD = ['efnislisti_pdf', 'efnislisti_timabok_pdf'];
  var ENDING = /\.(pdf|xlsx|xls|ods|docx|doc|png|jpe?g|webp|gif|heic|txt|csv)$/i;

  var nyrstFremst = function (a, b) { return String(b.added_at || '').localeCompare(String(a.added_at || '')); };
  var stofnNafns = function (titill) {
    return String(titill || '').normalize('NFC').toLowerCase().trim()
      .replace(ENDING, '').replace(/(\s*(\(\d+\)|\[\d+\]))+$/, '').replace(/\s+/g, ' ').trim();
  };

  // Rétt ending: úr titlinum, annars úr geymsluslóðinni, annars pdf (smíðuðu skjölin).
  function ending(d) {
    var m = String((d && d.title) || '').trim().match(ENDING)
      || String((d && (d.storage_path || d.public_url)) || '').split('?')[0].match(ENDING);
    return m ? m[1].toLowerCase() : 'pdf';
  }
  function vidhengiNafn(d) {
    var t = String((d && d.title) || (d && d.doc_type === 'timabok_pdf' ? 'Tímaskýrsla' : 'Efnislisti')).trim();
    return t.replace(ENDING, '') + '.' + ending(d);
  }

  /** docs = allar efnislisti_documents-raðir (verkstaður, mánuður).
   *  Skilar { skjol: [afrit með _hakad og _ath, í birtingarröð], reikningar: [Payday-reikningar sem eru þegar til] }. */
  function velja(docs) {
    var allt = (docs || []).filter(function (d) { return d && d.drive_file_id && d.doc_type !== 'innra'; });
    var reikningar = allt.filter(function (d) { return d.doc_type === 'payday_reikningur'; }).sort(nyrstFremst);

    // Sama skjal vistað oft (sama tegund og titill): aðeins nýjasta eintakið, aðalskjalið gengur fyrir.
    var sed = new Map();
    allt.filter(function (d) { return d.doc_type !== 'payday_reikningur'; }).sort(nyrstFremst).forEach(function (d) {
      var k = d.doc_type + '|' + String(d.title || '').trim().toLowerCase();
      var f = sed.get(k);
      if (!f || (d.is_primary && !f.is_primary)) sed.set(k, d);
    });
    var listi = Array.from(sed.values()).sort(nyrstFremst);

    var adal = listi.find(function (d) { return d.is_primary; }) || null;
    var smidud = listi.filter(function (d) { return SMIDAD.indexOf(d.doc_type) >= 0; });
    var valinn = (adal && SMIDAD.indexOf(adal.doc_type) >= 0) ? adal : (smidud[0] || null);
    var nyjastaTima = listi.find(function (d) { return d.doc_type === 'timabok_pdf'; }) || null;

    var ut = listi.map(function (d) {
      var ath = '';
      if (d === adal) ath = '';
      else if (d.doc_type === 'invoice') ath = 'merkt sem reikningur';
      else if (SMIDAD.indexOf(d.doc_type) >= 0) {
        if (d !== valinn) ath = String(d.added_at || '') > String(valinn.added_at || '') ? 'önnur útgáfa, ekki aðalskjalið' : 'eldri útgáfa';
      } else if (d.doc_type === 'timabok_pdf') {
        if (d !== nyjastaTima) ath = 'eldri útgáfa';
        else if (valinn && valinn.doc_type === 'efnislisti_timabok_pdf' && String(d.added_at || '') <= String(valinn.added_at || '')) ath = 'tímaskýrslan er í samsetta skjalinu';
      } else if (adal && stofnNafns(d.title) === stofnNafns(adal.title)) ath = 'sama skjal og aðalskjalið';
      return Object.assign({}, d, { _hakad: !ath, _ath: ath });
    });
    ut.sort(function (a, b) { return (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0) || (b._hakad ? 1 : 0) - (a._hakad ? 1 : 0); });
    return { skjol: ut, reikningar: reikningar };
  }

  var api = { velja: velja, vidhengiNafn: vidhengiNafn, ending: ending };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.bhBokunSkjol = api;
})();
