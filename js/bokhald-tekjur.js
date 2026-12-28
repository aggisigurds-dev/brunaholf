// bokhald-tekjur.js — samantektarglugginn efst í Bókhaldi (05.12.2026, Agnar: „tekjur ársins, tekjur síðasta mánaðar og
// uppsafnað í þessum mánuði“). Fylgir félagsrofanum. Tölurnar úr /api/bok-tekjur (sama regla og „Tekjur í beinni“).
(function () {
  'use strict';
  if (window.bokTekjur) return;
  const MAN = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  const heiti = (m) => { const h = MAN[+String(m).slice(5, 7) - 1] || ''; return h.charAt(0).toUpperCase() + h.slice(1); };
  const kr = (n) => (n == null ? '—' : (n < 0 ? '−' : '') + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
  const vsk = (n) => (n == null ? null : n * 1.24); // 21.12.2026 (Agnar: "hafa þarna með vsk") — /api/bok-tekjur skilar án vsk, margfaldað hér við birtingu eina, sama mynstur og RekstrarVsk á rekstrarskyrsla.html.
  const m = (n) => (n == null ? '—' : (n / 1e6).toFixed(Math.abs(n) < 1e7 ? 2 : 1).replace('.', ',') + ' m');
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let gogn = null, sott = 0, villa = '', bid = null, felag = 'brunaholf';

  const reitur = (titill, tala, undir) => '<div style="flex:1 1 104px;min-width:0;padding:9px 10px;border-radius:10px;background:#fff;border:1px solid var(--bk-lina,#ded5c2);color:var(--bk-texti,#1b1712)">'
    + '<div style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.6px;color:#51493c">' + titill + '</div>'
    + '<div style="font-size:clamp(19px,5.4vw,24px);font-weight:700;font-variant-numeric:tabular-nums" title="' + (tala == null ? 'ómælt' : kr(tala) + ' kr.') + '">' + m(tala) + '</div>'
    + '<div style="font-size:12px;color:#51493c">' + undir + '</div></div>';

  function innihald() {
    if (!gogn) return '<div style="font-size:13px;padding:6px 0">' + (villa ? esc(villa) + ' <button type="button" data-tk="aftur" style="min-height:44px;padding:8px 14px;cursor:pointer">Reyna aftur</button>' : 'Sæki tekjurnar…') + '</div>';
    const x = gogn.felog[felag], ar = String(x.manudur).slice(0, 4), sl = felag === 'slokkvitaeki';
    // Mánuðirnir: stóra talan er UNNIÐ (regla Agnars 21.11: tekjur teljast þegar verkið er unnið); reikningsfært/söluskráð undir.
    const rf = sl ? 'söluskráð' : 'reikningsfært';
    const manudur = (titill, unnid, bokad) => (unnid == null ? reitur(titill, vsk(bokad), rf + ' · unnið ómælt') : reitur(titill, vsk(unnid), (sl ? 'unnið' : 'unnið (áætlað)') + ' · ' + rf + ' ' + m(vsk(bokad))));
    return '<div style="display:flex;gap:8px;flex-wrap:wrap">'
      + reitur('Tekjur ' + ar, vsk(x.ar), rf + (sl && x.ar_fra > ar + '-01' ? ' frá yfirtöku í ' + heiti(x.ar_fra).toLowerCase() : ' það sem af er ári'))
      + manudur(heiti(x.fyrri_man), x.unnid_fyrri, x.fyrri)
      + manudur(heiti(x.manudur) + ' til dags', x.unnid_nuna, x.nuna) + '</div>'
      + '<div style="font-size:11.5px;color:#51493c;margin-top:4px">Með VSK (' + kr(x.ar) + ' kr. án vsk) · grunntölur sömu og „Tekjur í beinni“' + (sl ? ' · flipinn „Árið“ sýnir allt almanaksárið, líka eldra sölukerfið' : '') + (x.omaelt ? ' · ' + esc(x.omaelt) : '') + '</div>';
  }
  const teikna = () => document.querySelectorAll('#bk-tekjur').forEach((e) => { e.innerHTML = innihald(); });
  function saekja() {
    if (bid || (gogn && Date.now() - sott < 5 * 60000)) return;
    villa = '';
    bid = fetch('/api/bok-tekjur').then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
      gogn = j; sott = Date.now();
    }).catch((e) => { gogn = null; villa = e.message; }).then(() => { bid = null; teikna(); });
  }
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-tk="aftur"]')) { saekja(); teikna(); } });
  window.bokTekjur = {
    html: (f) => { felag = f; setTimeout(() => { if (!villa) saekja(); }, 0); return '<div id="bk-tekjur" style="flex:1 0 100%;min-width:0">' + innihald() + '</div>'; },
  };
})();
