/* payday-senda.js — glugginn á bak við „Krafa send" í Kröfu yfirliti (30.12.2026): stofna drög í Payday, senda kröfu eða
 * merkja röðina aðeins. Öll skoðun og öll skrif eru í /api/payday-senda; hér er ekkert reiknað og ekkert ákveðið.
 *   bhPaydayGluggi({ inv_key, upphaed, kt, titill, skjol, by }) → { merkja:true } | { stofnad:{…} } | null (hætt við)
 */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var kr = function (n) { return Math.round(Number(n) || 0).toLocaleString('de-DE') + ' kr'; };
  async function kalla(body) {
    var r, j;
    try { r = await fetch('/api/payday-senda', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); j = await r.json(); }
    catch (e) { return { error: 'Ekkert svar barst. Reyndu aftur eftir 3 mínútur: þá er fyrst gáð í Payday.' }; }
    return r.ok ? j : { error: (j && j.error) || ('HTTP ' + r.status) };
  }

  window.bhPaydayGluggi = function (o) {
    return new Promise(function (leysa) {
      var gamli = document.getElementById('bh-payday-modal'); if (gamli) gamli.remove();
      var w = document.createElement('div');
      w.id = 'bh-payday-modal';
      var pdf = (o.skjol || []).filter(function (d) { return window.bhBokunSkjol.ending(d) === 'pdf'; });
      var skjol = pdf.map(function (d, i) {
        return '<label class="bp-skjal"><input type="checkbox" data-i="' + i + '"' + (d._hakad === false ? '' : ' checked') + '><span>' + esc(d.title || d.doc_type) + (d._ath ? '<small>Ekki hakað: ' + esc(d._ath) + '</small>' : '') + '</span></label>';
      }).join('') || '<div class="bp-tomt">Ekkert vistað PDF. Búðu það til í Efnislistanum svo sundurliðunin fylgi.</div>';
      w.innerHTML = '<style>'
        + '#bh-payday-modal{position:fixed;inset:0;z-index:100080;background:rgba(10,10,9,.6);display:flex;align-items:center;justify-content:center;padding:14px}'
        + '#bh-payday-modal .bp-k{background:var(--card,#fff);color:var(--ink,#111);border:1px solid var(--line-2,#ccc);border-radius:14px;width:100%;max-width:560px;max-height:92vh;overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.4);font-size:13.5px;line-height:1.4}'
        + '#bh-payday-modal .bp-k>div{padding:12px 18px}#bh-payday-modal .bp-h{border-bottom:1px solid var(--line-2,#ccc)}'
        + '#bh-payday-modal h3{margin:0;font-size:19px}#bh-payday-modal small{display:block;color:var(--muted,#666);font-size:12px}'
        + '#bh-payday-modal .bp-r{display:grid;grid-template-columns:repeat(auto-fit,minmax(138px,1fr));gap:10px}#bh-payday-modal .bp-r label{font-size:12px;color:var(--muted,#666)}'
        + '#bh-payday-modal input[type=date]{width:100%;box-sizing:border-box;height:44px;padding:0 8px;border:1px solid var(--edge,#bbb);border-radius:7px;background:var(--input-bg,#f6f3ec);color:var(--ink,#111);font:inherit}'
        + '#bh-payday-modal .bp-skjal{display:flex;gap:10px;align-items:center;min-height:44px;border-top:1px solid var(--line,#ddd);cursor:pointer;overflow-wrap:anywhere}#bh-payday-modal .bp-skjal input{width:18px;height:18px;flex:none}'
        + '#bh-payday-modal .bp-v{border:1px solid var(--warn,#a65f00);border-radius:9px;padding:9px 12px;margin-top:8px}#bh-payday-modal .bp-tomt{color:var(--warn,#a65f00)}'
        + '#bh-payday-modal summary{cursor:pointer;min-height:32px;line-height:32px;color:var(--muted,#666)}#bh-payday-modal .bp-texti{white-space:pre-line;border-left:3px solid var(--line-2,#ccc);padding-left:10px;overflow-wrap:anywhere}'
        + '#bh-payday-modal .bp-t{display:flex;flex-wrap:wrap;gap:9px}#bh-payday-modal button{flex:1 1 150px;min-height:46px;padding:8px 14px;border:1px solid var(--edge,#bbb);border-radius:8px;background:var(--card,#fff);color:var(--ink,#111);font:inherit;font-weight:700;cursor:pointer}'
        + '#bh-payday-modal button.bp-g{background:#26683f;border-color:#1e5c37;color:#fff}#bh-payday-modal button:disabled{opacity:.5;cursor:default}'
        + '</style><div class="bp-k" role="dialog" aria-modal="true" aria-label="Reikningur í Payday">'
        + '<div class="bp-h"><h3>Reikningur í Payday</h3><small>' + esc(o.titill) + ' · <span class="bp-upph">' + kr(o.upphaed) + '</span></small></div>'
        + '<div class="bp-stada" style="min-height:74px" aria-live="polite">Athuga í Payday…</div>'
        + '<div class="bp-r"><label>Reikningsdagur<input type="date" name="dags"></label><label>Gjalddagi<input type="date" name="gjalddagi"></label><label>Eindagi<input type="date" name="eindagi"></label></div>'
        + '<div><b>Fylgiskjal</b>' + skjol + '</div>'
        + '<div class="bp-t"><button type="button" class="bp-g" data-ham="drog" disabled>Stofna drög í Payday</button><button type="button" data-ham="krafa" disabled>Senda kröfu</button></div>'
        + '<div class="bp-t" style="padding-top:0"><button type="button" data-merkja>Merkja aðeins „Krafa send“</button><button type="button" data-haetta>Hætta við</button></div></div>';
      document.body.appendChild(w);
      var stada = w.querySelector('.bp-stada'), upptekinn = false, svar = null;
      var grunnur = { inv_key: o.inv_key, upphaed: o.upphaed, kt: o.kt || '' };
      var loka = function (v) { if (upptekinn) return; document.removeEventListener('keydown', esk); w.remove(); leysa(v); };
      var esk = function (e) { if (e.key === 'Escape') loka(null); };
      var reitur = function (n) { return w.querySelector('input[name=' + n + ']'); };
      var laesa = function (a) { w.querySelectorAll('button,input').forEach(function (x) { x.disabled = a; }); };
      var villa = function (t) { stada.innerHTML = '<div class="bp-v" role="alert"><b>' + esc(t) + '</b></div>'; };
      document.addEventListener('keydown', esk);
      w.addEventListener('click', function (e) { if (e.target === w) loka(null); });
      w.querySelector('[data-haetta]').onclick = function () { loka(null); };
      w.querySelector('[data-merkja]').onclick = function () { loka({ merkja: true }); };

      kalla(Object.assign({ action: 'athuga' }, grunnur)).then(function (j) {
        if (!w.isConnected) return;
        if (j.error) return villa(j.error);
        svar = j;
        ['dags', 'gjalddagi', 'eindagi'].forEach(function (n) { if (!reitur(n).value) reitur(n).value = j[n]; });
        // Með geymslufé er reikningurinn lægri en drögin: hausinn má þá ekki standa með tölu draganna eina.
        if (j.haldid) w.querySelector('.bp-upph').textContent = 'uppgjör ' + kr(j.drog_total) + ', reikningur ' + kr(j.total);
        stada.innerHTML = '<b>' + esc(j.greidandi) + '</b> · kt. ' + esc(j.kt.slice(0, 6) + '-' + j.kt.slice(6)) + '<br>' + kr(j.net) + ' án vsk · <b>' + kr(j.total) + '</b> með vsk'
          + (j.haldid ? '<br>Uppgjör ' + kr(j.drog_total) + ' að frádregnu ' + String(j.geymslufe_pct).replace('.', ',') + ' % geymslufé, ' + kr(j.haldid) : '')
          + '<br>Tilvísun: ' + esc(j.tilvisun)
          + (j.texti ? '<details' + (j.haldid ? ' open' : '') + '><summary>Texti á reikningnum</summary><div class="bp-texti">' + esc(j.lina) + '\n' + esc(j.texti) + '</div></details>' : '')
          + (j.vidvaranir || []).map(function (v) { return '<div class="bp-v">' + esc(v) + '</div>'; }).join('');
        w.querySelectorAll('[data-ham]').forEach(function (b) { b.disabled = b.getAttribute('data-ham') === 'krafa' && !!j.adeins_drog; });
      });

      w.querySelectorAll('[data-ham]').forEach(function (b) {
        b.onclick = async function () {
          var ham = b.getAttribute('data-ham');
          var valin = Array.from(w.querySelectorAll('.bp-skjal input:checked')).map(function (c) { return pdf[+c.dataset.i].drive_file_id; });
          var leid = [svar.rafraent ? 'rafrænn reikningur' : '', svar.netfang ? 'póstur á ' + svar.netfang : ''].filter(Boolean).join(' og ');
          var spurt = (ham === 'krafa' ? 'Senda ' + kr(svar.total) + ' kröfu á ' + svar.greidandi + '?\n\nKrafan fer strax í bankann' + (leid ? ', ásamt: ' + leid : '') + '. Hún verður ekki afturkölluð héðan.' : '')
            + (ham === 'krafa' && (svar.vidvaranir || []).length ? '\n\nATH: ' + svar.vidvaranir.join('\n') : '')
            + (valin.length ? '' : (ham === 'krafa' ? '\n\n' : '') + 'Ekkert fylgiskjal er valið.' + (ham === 'krafa' ? '' : ' Stofna drögin samt?'));
          if (spurt && !confirm(spurt)) return;
          upptekinn = true; laesa(true); stada.textContent = ham === 'krafa' ? 'Sendi kröfuna…' : 'Stofna drögin…';
          var j = await kalla(Object.assign({ action: 'stofna', ham: ham, dags: reitur('dags').value, gjalddagi: reitur('gjalddagi').value, eindagi: reitur('eindagi').value, skjol: valin, sed: svar.sed || [], by: o.by || null }, grunnur));
          upptekinn = false;
          if (j.error) { laesa(false); if (svar.adeins_drog) w.querySelector('[data-ham=krafa]').disabled = true; return villa(j.error); }
          loka({ stofnad: j });
        };
      });
    });
  };
})();
