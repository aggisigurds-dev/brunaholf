/* krofu-pakki.js — vafra-hlið „📑 PDF-pakki til yfirferðar“ í Kröfu yfirliti (19.12.2026).
 *
 * Agnar: „hakað við nokkrar kröfur svo efnislistinn og tímablaðið komi fyrir hvert í eitt pdf skjal sem ég get downloadað í einu
 * skjali svo ég geti sent það til yfirmanns svo hann geti farið yfir og gefið mér staðfestingu“.
 * Smíðin sjálf er á þjóninum (netlify/functions/krofu-pakki.js, POST /api/krofu-pakki). Hér: kallið, niðurhalið, „Deila“ á símum
 * og textinn sem lýsir niðurstöðunni (hvað fylgdi og hvað vantar). Hrein föll prófuð í test/krofu-pakki-vafri.test.js.
 */
(function () {
  'use strict';

  var MAN = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  function manudur(wm) {
    var m = /^(\d{4})-(\d{2})$/.exec(String(wm || ''));
    if (!m || +m[2] < 1 || +m[2] > 12) return String(wm || '');
    return MAN[+m[2] - 1] + ' ' + m[1];
  }
  function mb(bytes) { return bytes < 1048576 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (Math.round(bytes / 104857.6) / 10).toString().replace('.', ',') + ' MB'; }

  /** Svar þjónsins → { yfirskrift, vantar:[{krafa, hvad}] } — textinn sem sést í stikunni eftir niðurhal. */
  /** Heiti kröfu í „Vantar“-listanum: R-númer · verkstaður · mánuður — aðeins það sem er til (krafa án drags hefur kannski bara kúnnann). */
  function krafaTxt(x) {
    var h = [x.nr ? 'Krafa ' + x.nr : null, x.ws || null, x.wm ? manudur(x.wm) : null].filter(Boolean);
    return h.join(' · ') || x.kunni || 'Krafa';
  }
  function samantekt(res) {
    var k = (res && res.krofur) || [];
    var med = k.filter(function (x) { return x.bls_fra; }).length;
    var vantar = [];
    k.forEach(function (x) { (x.vantar || []).forEach(function (v) { vantar.push({ krafa: krafaTxt(x), hvad: v }); }); });
    var y = med + (med === 1 ? ' krafa' : ' kröfur') + ' · ' + (res.pageCount || 0) + ' blaðsíður' + (res.bytes ? ' · ' + mb(res.bytes) : '');
    return { yfirskrift: y, vantar: vantar };
  }

  /** items: [{ ws, wm, kunni, nr, upphaed, klst }] (ws/wm mega vanta) í þeirri röð sem hakað var. → { ok, blob, filename, pageCount, bytes, krofur } | { ok:false, villa, krofur } */
  async function saekja(items) {
    var r;
    try {
      r = await fetch('/api/krofu-pakki', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ krofur: items }) });
    } catch (e) { return { ok: false, villa: 'Náði ekki sambandi við þjóninn — reyndu aftur.', krofur: [] }; }
    var j = null;
    try { j = await r.json(); } catch (_) { /* tímamörk skila stundum HTML */ }
    if (r.status === 401) return { ok: false, villa: 'Þú ert ekki innskráð(ur) — endurhlaðið síðuna og skráðu þig inn.', krofur: [] };
    if (!r.ok || !j || !j.ok) {
      var tm = (r.status === 502 || r.status === 504) && !j;
      return { ok: false, villa: (j && j.error) || (tm ? 'Þjónninn var of lengi að smíða pakkann — veldu færri kröfur og reyndu aftur.' : 'Villa ' + r.status), krofur: (j && j.krofur) || [] };
    }
    var bin = atob(j.base64), buf = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return { ok: true, blob: new Blob([buf], { type: 'application/pdf' }), filename: j.filename, pageCount: j.pageCount, bytes: j.bytes, krofur: j.krofur || [] };
  }

  function nidurhal(blob, filename) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename || 'kroufur.pdf'; a.rel = 'noopener'; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 30000);
  }
  function skraSem(blob, filename) { try { return new File([blob], filename || 'kroufur.pdf', { type: 'application/pdf' }); } catch (_) { return null; } }
  function geturDeilt(blob, filename) {
    try { var f = skraSem(blob, filename); return !!(f && navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); } catch (_) { return false; }
  }
  async function deila(blob, filename) {
    var f = skraSem(blob, filename);
    try { await navigator.share({ files: [f], title: 'Kröfur til yfirferðar', text: 'Efnislistar og tímaskýrslur til yfirferðar — forsíðan er staðfestingarblað.' }); return true; }
    catch (e) { return !!(e && e.name === 'AbortError'); }   // hætt við = ekki villa
  }

  var api = { samantekt: samantekt, krafaTxt: krafaTxt, manudur: manudur, saekja: saekja, nidurhal: nidurhal, geturDeilt: geturDeilt, deila: deila };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.bhKrofuPakki = api;
})();
