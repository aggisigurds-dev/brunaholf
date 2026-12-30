// bokhald-deiling.js — „Deila með bókara“ (07.12.2026, Agnar: „link sem ég get sent á bókarann … hún getur downloadað
// skjölunum“). Takki í félagsrofanum opnar glugga: veldu tímabil → tengill sem Agnar afritar og sendir sjálfur.
// Tengillinn gefur lesaðgang að fylgiskjölum EINS félags á því tímabili (bokari.html). Bakendi: /api/bok-deiling.
(function () {
  'use strict';
  if (window.bokDeiling) return;
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const dagur = (d) => (d ? String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(0, 4) : '');
  const FELOG = { brunaholf: 'Brunahólf', slokkvitaeki: 'Brunahólf Slökkvitæki' };
  const STODUR = { virkur: ['Virkur', '#2f6b1f'], runninn_ut: ['Runninn út', '#7a4b00'], afturkallad: ['Afturkallaður', '#9b1c1c'] };
  const s = { tenglar: null, bod: '', nyr: null, upptekid: false, opid: null, stadfesta: null, felag: 'brunaholf', fra: '', til: '', heiti: '', dagar: 30 };

  async function api(body) {
    const r = await fetch('/api/bok-deiling', body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
    return j;
  }
  const takki = () => '<button type="button" class="bk-dl-takki" data-dl="opna" title="Búa til tengil sem bókari getur opnað: fylgiskjöl eins félags, les-aðgangur">🔗 Deila með bókara</button>';

  function stilar() {
    if (document.getElementById('bk-dl-css')) return;
    const st = document.createElement('style'); st.id = 'bk-dl-css';
    st.textContent = '.bk-dl-takki{min-height:48px;padding:10px 18px;border-radius:10px;border:2px solid #8a6d2f;background:#fff;color:#17140f;font-family:inherit;font-weight:700;font-size:15px;line-height:1.2;cursor:pointer}'
      + '.bk-dl-takki:hover{background:#f6e7c1}'
      + '#bk-dl{position:fixed;inset:0;z-index:100001;background:rgba(10,8,5,.6);display:flex;align-items:flex-start;justify-content:center;padding:4vh 10px;overflow:auto;color:#1b1712}'
      + '#bk-dl .dl-g{width:min(720px,100%);background:#fbf9f4;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.4);padding:16px;box-sizing:border-box}'
      + '#bk-dl h2{margin:0;font-size:20px;color:#1b1712}#bk-dl h3{margin:16px 0 6px;font-size:15px}#bk-dl .dl-h{display:flex;gap:10px;align-items:center;justify-content:space-between}'
      + '#bk-dl label{display:block;font-size:13px;font-weight:600;margin:8px 0 3px}#bk-dl .dl-r{display:flex;gap:10px;flex-wrap:wrap}#bk-dl .dl-r>div{flex:1 1 150px}'
      + '#bk-dl input,#bk-dl select{width:100%;box-sizing:border-box;min-height:44px;padding:8px 10px;border:1px solid #b9ad94;border-radius:8px;font-family:inherit;font-size:14px;color:#1b1712;background:#fff}'
      + '#bk-dl button{min-height:44px;padding:8px 14px;border-radius:8px;border:1px solid #b9ad94;background:#fff;color:#1b1712;font-family:inherit;font-weight:600;font-size:13.5px;line-height:1.2;cursor:pointer}'
      + '#bk-dl button.dl-a{background:#17140f;color:#f6e7c1;border-color:#17140f}#bk-dl button:disabled{opacity:.55;cursor:default}'
      + '#bk-dl .dl-nytt{margin-top:12px;padding:12px;border:2px solid #2f6b1f;border-radius:10px;background:#eef6ea}#bk-dl .dl-nytt input{font-size:13px}'
      + '#bk-dl .dl-t{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px;border:1px solid #ded5c2;border-radius:10px;background:#fff;margin-top:8px}'
      + '#bk-dl .dl-t .dl-n{flex:1;min-width:190px;font-size:13.5px}#bk-dl .dl-t small{display:block;color:#51493c;font-size:12px;margin-top:2px}'
      + '@media(max-width:560px){.bk-dl-takki{width:100%}#bk-dl .dl-g{padding:12px}}'
      + '#bk-dl .dl-bod{min-height:18px;font-size:13px;margin-top:6px}#bk-dl .dl-v{color:#9b1c1c;font-weight:700}#bk-dl .dl-skyr{font-size:12.5px;color:#51493c;margin-top:8px}';
    document.head.appendChild(st);
  }

  function forgefa() {
    const nu = new Date(), ar = nu.getFullYear(), p2 = (n) => String(n).padStart(2, '0');
    if (!s.fra) { s.fra = ar + '-01-01'; s.til = ar + '-' + p2(nu.getMonth() + 1) + '-' + p2(nu.getDate()); }
  }
  function tenglaListi() {
    if (!s.tenglar) return '<div class="dl-skyr">Sæki tengla…</div>';
    if (!s.tenglar.length) return '<div class="dl-skyr">Enginn tengill hefur verið búinn til.</div>';
    return s.tenglar.map((t) => { const st = STODUR[t.stada] || [t.stada, '#51493c'];
      return '<div class="dl-t"><div class="dl-n"><b>' + esc(t.heiti || FELOG[t.felag]) + '</b> <span style="color:' + st[1] + ';font-weight:700">' + st[0] + '</span>'
        + '<small>' + esc(FELOG[t.felag]) + ' · ' + dagur(t.fra) + ' til ' + dagur(t.til) + ' · gildir til ' + dagur(String(t.rennur_ut).slice(0, 10)) + '</small>'
        + '<small>Skoðað ' + (t.skodanir || 0) + ' sinnum · ' + (t.sott_skjol || 0) + ' skjöl sótt' + (t.skodad_at ? ' · síðast ' + dagur(String(t.skodad_at).slice(0, 10)) : '') + '</small></div>'
        + (t.stada === 'virkur' ? '<button type="button" data-dl="afrita" data-id="' + t.id + '">Afrita tengil</button>'
          + (s.stadfesta === t.id ? '<button type="button" class="dl-a" data-dl="afturkalla-ja" data-id="' + t.id + '">Já, afturkalla</button><button type="button" data-dl="afturkalla-nei">Hætta við</button>' : '<button type="button" data-dl="afturkalla" data-id="' + t.id + '">Afturkalla</button>') : '')
        + (s.opid === t.id ? '<input type="text" readonly class="dl-slod" value="' + esc(t.slod) + '" style="flex:1 1 100%" aria-label="Tengill">' : '') + '</div>'; }).join('');
  }
  function teikna() {
    const g = document.getElementById('bk-dl'); if (!g) return;
    if (document.getElementById('bk-dl-felag')) les();   // það sem var slegið inn glatast ekki þótt glugginn teiknist upp á ný
    forgefa();
    const nyr = s.nyr ? '<div class="dl-nytt"><b>Tengillinn er tilbúinn.</b> Afritaðu hann og sendu bókaranum sjálfur (tölvupóstur, skilaboð).'
      + '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><input type="text" readonly id="bk-dl-slod" value="' + esc(s.nyr.slod) + '" style="flex:1 1 260px" aria-label="Tengill fyrir bókara"><button type="button" class="dl-a" data-dl="afrita-nyjan">Afrita</button></div></div>' : '';
    g.querySelector('.dl-g').innerHTML = '<div class="dl-h"><h2>Deila með bókara</h2><button type="button" data-dl="loka" aria-label="Loka">✕</button></div>'
      + '<div class="dl-skyr">Bókarinn sér fylgiskjöl <b>eins félags</b> á því tímabili sem þú velur (reikninga, kvittanir, tollskjöl) og getur opnað og sótt hvert skjal. Hún sér ekkert annað og getur engu breytt. Tengilinn má afturkalla hvenær sem er.</div>'
      + '<div class="dl-r"><div><label for="bk-dl-felag">Félag</label><select id="bk-dl-felag">' + Object.keys(FELOG).map((k) => '<option value="' + k + '"' + (k === s.felag ? ' selected' : '') + '>' + FELOG[k] + '</option>').join('') + '</select></div>'
      + '<div><label for="bk-dl-fra">Frá</label><input type="date" id="bk-dl-fra" value="' + esc(s.fra) + '"></div>'
      + '<div><label for="bk-dl-til">Til</label><input type="date" id="bk-dl-til" value="' + esc(s.til) + '"></div></div>'
      + '<div class="dl-r"><div style="flex:2 1 240px"><label for="bk-dl-heiti">Heiti (aðeins fyrir þig)</label><input type="text" id="bk-dl-heiti" maxlength="80" placeholder="t.d. Camilla – sep–okt 2026" value="' + esc(s.heiti) + '"></div>'
      + '<div><label for="bk-dl-dagar">Gildir í (dagar)</label><input type="number" id="bk-dl-dagar" min="1" max="90" value="' + esc(s.dagar) + '"></div></div>'
      + '<div style="margin-top:12px"><button type="button" class="dl-a" data-dl="bua"' + (s.upptekid ? ' disabled' : '') + '>Búa til tengil</button></div>'
      + '<div class="dl-bod" aria-live="polite">' + s.bod + '</div>' + nyr
      + '<h3>Tenglar sem eru til</h3>' + tenglaListi();
  }
  async function hlada() { try { s.tenglar = (await api()).tenglar; } catch (e) { s.tenglar = []; s.bod = '<span class="dl-v">' + esc(e.message) + '</span>'; } teikna(); }
  function opna() {
    stilar(); s.nyr = null; s.bod = ''; s.felag = (window.bokFelag && window.bokFelag.get && window.bokFelag.get()) || s.felag;
    if (document.getElementById('bk-dl')) return;
    const g = document.createElement('div'); g.id = 'bk-dl'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.innerHTML = '<div class="dl-g"></div>';
    document.body.appendChild(g); teikna(); hlada();
  }
  const loka = () => { const g = document.getElementById('bk-dl'); if (g) g.remove(); };
  async function afrita(slod) {
    try { await navigator.clipboard.writeText(slod); s.bod = '<b style="color:#2f6b1f">Tengillinn er afritaður.</b>'; }
    catch (_) { const i = document.getElementById('bk-dl-slod'); if (i) { i.focus(); i.select(); } s.bod = 'Veldu tengilinn og afritaðu hann (Ctrl+C).'; }
    const b = document.querySelector('#bk-dl .dl-bod'); if (b) b.innerHTML = s.bod;
  }
  function les() { s.felag = document.getElementById('bk-dl-felag').value; s.fra = document.getElementById('bk-dl-fra').value; s.til = document.getElementById('bk-dl-til').value; s.heiti = document.getElementById('bk-dl-heiti').value; s.dagar = document.getElementById('bk-dl-dagar').value; }

  document.addEventListener('click', async (e) => {
    const t = e.target.closest && e.target.closest('[data-dl]');
    if (!t) { if (e.target.id === 'bk-dl') loka(); return; }
    const a = t.dataset.dl;
    if (a === 'opna') return opna();
    if (a === 'loka') return loka();
    if (a === 'afrita-nyjan') return afrita(s.nyr.slod);
    if (a === 'afrita') {
      const x = (s.tenglar || []).find((y) => String(y.id) === t.dataset.id); if (!x) return;
      s.opid = x.id; teikna();   // slóðin birtist líka í reit svo hægt sé að afrita með höndunum þótt klippiborðið sé lokað (innfelld síða)
      const i = document.querySelector('#bk-dl .dl-slod'); if (i) { i.focus(); i.select(); }
      return afrita(x.slod);
    }
    if (a === 'afturkalla') { s.stadfesta = +t.dataset.id; return teikna(); }
    if (a === 'afturkalla-nei') { s.stadfesta = null; return teikna(); }
    if (a === 'bua') {
      les(); s.upptekid = true; s.bod = 'Bý til tengil…'; s.nyr = null; teikna();
      try { const j = await api({ action: 'buatil', felag: s.felag, fra: s.fra, til: s.til, heiti: s.heiti, dagar: s.dagar }); s.nyr = j.tengill; s.bod = ''; s.tenglar = null; hlada(); }
      catch (err) { s.bod = '<span class="dl-v">' + esc(err.message) + '</span>'; }
      s.upptekid = false; return teikna();
    }
    if (a === 'afturkalla-ja') {
      s.stadfesta = null;
      try { await api({ action: 'afturkalla', id: +t.dataset.id }); s.bod = 'Tengillinn er afturkallaður. Bókarinn kemst ekki lengur inn með honum.'; s.nyr = null; s.opid = null; await hlada(); }
      catch (err) { s.bod = '<span class="dl-v">' + esc(err.message) + '</span>'; teikna(); }
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') loka(); });
  window.bokDeiling = { takki };
})();
