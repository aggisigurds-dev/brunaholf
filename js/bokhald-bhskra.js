/* Bókhald · Birgðir: birgðaskrá Brunahólfs (03.12.2026). Notar /api/bok-bhskra. window.bhSkra.syna(view, flipar). */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kr = (v) => (v == null ? '—' : Number(v).toLocaleString('de-DE', { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 }));
  const talan = (v) => (v == null ? 'ótalið' : Number(v).toLocaleString('de-DE', { maximumFractionDigits: 3 }));
  const dagur = (d) => (d ? String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(0, 4) : '—');
  const s = { g: null, leit: '', opin: null, ny: false, bod: '', upptekid: false, faldu0: true };
  const hefurHreyfingu = (v) => v.birgdir != null || (Number(v.keypt_magn) || 0) !== 0;
  let host = null;

  function stilar() {
    if (document.getElementById('bk-bh-stilar')) return;
    const e = document.createElement('style'); e.id = 'bk-bh-stilar';
    e.textContent = [
      '#bk-bh-host .bh-r{border-bottom:1px solid var(--line,var(--border))}#bk-bh-host .bh-r:last-child{border-bottom:0}',
      '#bk-bh-host .bh-h{display:flex;gap:10px;align-items:center;justify-content:space-between;width:100%;text-align:left;background:transparent;border:0;color:var(--text);font:inherit;font-size:13px;padding:10px 12px;min-height:44px;cursor:pointer}',
      '#bk-bh-host .bh-h:hover{background:rgba(127,127,127,.08)}#bk-bh-host .bh-n{min-width:0;overflow-wrap:anywhere}#bk-bh-host .bh-t{white-space:nowrap;text-align:right;font-variant-numeric:tabular-nums}',
      '#bk-bh-host .bh-o{padding:4px 12px 14px;display:grid;gap:8px;font-size:13px}#bk-bh-host .bh-f{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end}',
      '#bk-bh-host .bh-f label{display:grid;gap:3px;font-size:11px;color:var(--muted);flex:1 1 130px;min-width:0}',
      '#bk-bh-host input{box-sizing:border-box;width:100%;min-height:40px;padding:7px 9px;font:inherit;font-size:13px;border:1px solid var(--line,var(--border));border-radius:6px;background:var(--card,#fff);color:var(--text)}',
      '#bk-bh-host .rg-tool{min-height:40px}',
    ].join('\n');
    document.head.appendChild(e);
  }
  const reitur = (heiti, nafn, gildi, tegund) => '<label>' + heiti + '<input data-bh-r="' + nafn + '"' + (tegund ? ' inputmode="' + tegund + '"' : '') + ' value="' + esc(gildi == null ? '' : gildi) + '"></label>';

  function vara(v) {
    const opin = s.opin === v.id;
    let h = '<div class="bh-r" data-id="' + v.id + '"><button class="bh-h" data-bh="opna" aria-expanded="' + opin + '"><span class="bh-n"><b>' + esc(v.nafn) + '</b><br><span class="rg-sub">' + esc([v.vorunr, v.birgi].filter(Boolean).join(' · ')) + (v.virkt === false ? ' · falin' : '') + '</span></span>'
      + '<span class="bh-t">' + (v.birgdir == null ? 'Lager: ' : 'Talið + innkeypt: ') + talan(v.birgdir) + (v.birgdir == null ? '' : ' ' + esc(v.eining)) + '<br><span class="rg-sub">' + kr(v.kostnadarverd) + ' kr./' + esc(v.eining) + '</span></span></button>';
    if (opin) {
      h += '<div class="bh-o"><div class="rg-sub">Keypt skv. færðum reikningum: ' + talan(v.keypt_magn) + ' ' + esc(v.eining) + ' fyrir ' + kr(v.keypt_kr) + ' kr. án VSK' + (v.verdmaeti != null ? ' · viðmiðunarverð ' + kr(v.verdmaeti) + ' kr.' : '') + (v.talid_at ? ' · talið ' + dagur(v.talid_at) : '') + '</div>'
        + '<div class="bh-f" data-bh-form="talning">' + reitur('Talið magn (algilt)', 'magn', '', 'decimal') + reitur('Athugasemd', 'athugasemd', '') + '<button class="rg-tool" data-bh="talning">Skrá talningu</button></div>'
        + '<div class="bh-f" data-bh-form="handvirk">' + reitur('Bæta á lager handvirkt (+/−)', 'magn', '', 'decimal') + reitur('Tilefni', 'athugasemd', '') + '<button class="rg-tool" data-bh="innkaup">Skrá innkaup</button><button class="rg-tool" data-bh="leidretting">Leiðrétting</button></div>'
        + '<div class="bh-f" data-bh-form="vara">' + reitur('Heiti', 'nafn', v.nafn) + reitur('Eining', 'eining', v.eining) + reitur('Kostnaðarverð án VSK', 'kostnadarverd', v.kostnadarverd == null ? '' : String(v.kostnadarverd).replace('.', ','), 'decimal') + '<button class="rg-tool" data-bh="vista">Vista</button><button class="rg-tool" data-bh="fela">' + (v.virkt === false ? 'Sýna aftur' : 'Fela') + '</button></div>'
        + ((v.hreyfingar || []).length ? '<table class="bk-ar" style="font-size:12px"><tbody>' + v.hreyfingar.map((m) => '<tr' + (m.afturkallad_at ? ' style="opacity:.5;text-decoration:line-through"' : '') + '><td class="bk-vinstri">' + dagur(m.dags) + '</td><td class="bk-vinstri">' + (m.tegund === 'talning' ? 'Talning' : m.tegund === 'uttekt' ? 'Úttekt í verk' : m.tegund === 'leidretting' ? 'Leiðrétting' : 'Innkaup') + '</td><td>' + talan(m.magn) + '</td><td class="bk-vinstri" style="white-space:normal">' + esc(m.tilvisun || m.athugasemd || '') + '</td></tr>').join('') + '</tbody></table>' : '') + '</div>';
    }
    return h + '</div>';
  }
  function listi() {
    const el = host && host.querySelector('#bh-listi'); if (!el || !s.g) return;
    const q = s.leit.trim().toLowerCase();
    let r = s.g.vorur.filter((v) => !q || [v.nafn, v.vorunr, v.birgi].join(' ').toLowerCase().indexOf(q) >= 0);
    if (s.faldu0) r = r.filter(hefurHreyfingu);
    const tomt = q ? 'Engin vara passar við leitina.'
      : (s.faldu0 && s.g.vorur.length)
        ? 'Engin vara með hreyfingu enn. Vörur birtast hér um leið og lagerlína af reikningi Brunahólfs er færð í birgðir (flipinn Færslur), talin, eða skráð handvirkt. <button class="rg-tool" data-bh="synaallt" style="margin-top:8px">Sýna allan efnislistann (' + s.g.vorur.length + ')</button>'
        : 'Skráin er tóm og tilbúin. Vörur bætast við þegar lagerlína af reikningi Brunahólfs er færð í birgðir (flipinn Færslur), eða með „+ Ný vara“.';
    el.innerHTML = r.length ? r.slice(0, 300).map(vara).join('') + (r.length > 300 ? '<div class="bk-tomt">300 fyrstu sýndar. Þrengdu leitina.</div>' : '')
      : '<div class="bk-tomt">' + tomt + '</div>';
  }
  function teikna() {
    if (!host) return;
    const g = s.g;
    const y = host.querySelector('#bh-yfir'), n = host.querySelector('#bh-ny'), b = host.querySelector('#bh-bod');
    if (y) y.textContent = g ? g.alls + ' vörur · ' + g.taldar + ' taldar' + (g.alls > g.taldar ? ', ' + (g.alls - g.taldar) + ' ótaldar' : '') + ' · viðmiðunarverð talinna ' + (g.verdmaeti == null ? '—' : kr(g.verdmaeti) + ' kr. án VSK') : 'Sækir…';
    if (n) n.innerHTML = s.ny ? '<div class="bk-kort bh-o" style="padding:12px;margin-bottom:10px"><div class="bh-f" data-bh-form="ny">' + reitur('Heiti', 'nafn', '') + reitur('Vörunúmer', 'vorunr', '') + reitur('Birgi', 'birgi', '') + reitur('Eining', 'eining', 'stk') + reitur('Kostnaðarverð án VSK', 'kostnadarverd', '', 'decimal') + '<button class="rg-tool" data-bh="stofna">Stofna</button></div></div>' : '';
    if (b) b.innerHTML = s.bod;
    listi();
  }
  async function kalla(body) {
    const r = await fetch('/api/bok-bhskra', body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
    return j;
  }
  async function senda(body, ok) {
    if (s.upptekid) return; s.upptekid = true;
    try { s.g = await kalla(body); s.bod = '<span class="bk-ok">' + ok + '</span>'; if (body && body.action === 'vara' && !body.id) s.ny = false; teikna(); }
    catch (e) { s.bod = '<span class="bk-villa">' + esc(e.message || e) + '</span>'; const b = host && host.querySelector('#bh-bod'); if (b) b.innerHTML = s.bod; } // innslátturinn stendur
    s.upptekid = false;
  }
  function smellur(e) {
    const t = e.target.closest('[data-bh]'); if (!t) return;
    e.stopPropagation();
    const a = t.dataset.bh, r = t.closest('[data-id]'), id = r ? +r.dataset.id : null;
    const lesa = () => { const o = {}; t.closest('[data-bh-form]').querySelectorAll('[data-bh-r]').forEach((i) => { o[i.dataset.bhR] = i.value; }); return o; };
    if (a === 'ny') { s.ny = !s.ny; s.bod = ''; return teikna(); }
    if (a === 'synaallt') { s.faldu0 = false; const cb = host.querySelector('#bh-faldu0'); if (cb) cb.checked = false; return listi(); }
    if (a === 'opna') { s.opin = s.opin === id ? null : id; s.bod = ''; return teikna(); }
    if (a === 'stofna') return senda(Object.assign({ action: 'vara' }, lesa()), 'Vara stofnuð');
    if (a === 'vista') return senda(Object.assign({ action: 'vara', id }, lesa()), 'Vistað');
    if (a === 'fela') { const v = s.g.vorur.find((x) => x.id === id); return senda({ action: 'vara', id, virkt: v.virkt === false }, 'Vistað'); }
    if (a === 'talning') return senda(Object.assign({ action: 'talning', id }, lesa()), 'Talning skráð');
    if (a === 'innkaup') return senda(Object.assign({ action: 'handvirk', id, tegund: 'innkaup' }, lesa()), 'Innkaup skráð');
    if (a === 'leidretting') return senda(Object.assign({ action: 'handvirk', id, tegund: 'leidretting' }, lesa()), 'Leiðrétting skráð');
  }

  async function syna(view, flipar) {
    stilar();
    view.innerHTML = '<div class="rg-wrap">' + flipar + '<div id="bk-bh-host"><div class="rg-header"><div>'
      + '<div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">Bókhald · efnisbirgðir</div>'
      + '<h1 class="rg-h1">Efnisbirgðir Brunahólfs</h1><div class="rg-sub" id="bh-yfir">Sækir…</div></div>'
      + '<div class="rg-controls"><input type="search" id="bh-leit" placeholder="Leita: heiti, vörunúmer, birgi" aria-label="Leita í efnisbirgðum" value="' + esc(s.leit) + '" style="min-width:220px;width:auto"><label class="rg-sub" style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap"><input type="checkbox" id="bh-faldu0"' + (s.faldu0 ? ' checked' : '') + '> Fela hreyfingarlausar</label><button class="rg-tool" data-bh="ny">+ Ný vara</button></div></div>'
      + '<div class="rg-sub" style="margin-bottom:10px">Aðalefni Brunahólfs, aðskilið frá vörulista Slökkvitækis. <b>Inn</b>: færðir reikningar Brunahólfs (flipinn Færslur), eða handvirkt hér (innkaup/talning). <b>Út</b>: efni á Efnislista dregst sjálfkrafa af lager þegar krafan er frágengin (send). Lagerstaða verður ekki tala fyrr en vara er talin — talan hér er ekki birgðamat í ársreikning, það byggir á talningu við árslok.</div>'
      + '<div class="bk-bod" id="bh-bod" role="status"></div><div id="bh-ny"></div><div class="bk-kort" id="bh-listi"><div class="bk-tomt">Sækir birgðaskrá…</div></div></div></div>';
    host = view.querySelector('#bk-bh-host');
    host.addEventListener('click', smellur);
    host.addEventListener('input', (e) => { if (e.target.id === 'bh-leit') { s.leit = e.target.value; listi(); } });
    host.addEventListener('change', (e) => { if (e.target.id === 'bh-faldu0') { s.faldu0 = e.target.checked; listi(); } });
    s.bod = ''; teikna();
    try { s.g = await kalla(); teikna(); }
    catch (e) { const l = host.querySelector('#bh-listi'); if (l) l.innerHTML = '<div class="bk-tomt bk-villa">' + esc(e.message || e) + '</div>'; }
  }
  window.bhSkra = { syna };
})();
