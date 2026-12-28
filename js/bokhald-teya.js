// bokhald-teya.js — sýnin „Posi (Teya)“ í Bókhaldsflipanum (05.12.2026, Agnar: posalistinn úr verslun Slökkvitækja í sér
// flipa og pörun við sölurnar). Gögn: /api/bok-teya (aðeins stjórnandi). Engri sölu er breytt héðan.
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kr = (n) => { const x = Math.round(n || 0); return (x < 0 ? '−' : '') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const dagur = (d) => (d ? String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(0, 4) : '—');
  const klukka = (t) => String(t || '').slice(11, 16);
  const MAN = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  const SIUR = [['an', 'Posafærslur án sölu'], ['solur', 'Kortasölur án posafærslu'], ['tillaga', 'Tillögur'], ['parad', 'Staðfestar'], ['hitt', 'Hafnað, í bið og ekki tengt'], ['allt', 'Allar posafærslur']];
  const s = { gogn: null, syna: 'tillaga', man: '', bod: '', sidur: 1 };
  let view = null, hausar = '';

  async function api(body) {
    const r = await fetch('/api/bok-teya', body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
    return j;
  }
  const flokkur = (t) => {
    if (t.teya !== 'SAMÞYKKT' || t.stada === 'hunsad') return 'hitt';
    if (t.stada === 'parad' || t.stada === 'stadfest') return 'parad';
    if (t.stada === 'tillaga') return 'tillaga';
    const f = s.gogn.yfirlit.kerfiFra;
    return f && t.dags >= f ? 'an' : 'eldri';
  };
  const iMan = (d) => !s.man || String(d).slice(0, 7) === s.man;
  const radir = () => s.gogn.faerslur.filter((t) => iMan(t.dags) && (s.syna === 'allt' || flokkur(t) === s.syna));
  const solurAn = () => s.gogn.yfirlit.solur_an.filter((x) => iMan(x.timi));
  const summa = (l, f) => l.reduce((a, x) => a + f(x), 0);
  const merkt = (t) => (t.tegund === 'REFUND' ? -1 : 1) * t.upphaed;

  function samantekt() {
    const l = s.gogn.faerslur.filter((t) => iMan(t.dags)), af = (k) => l.filter((t) => flokkur(t) === k);
    const kassi = (k, heiti, n, upph, litur) => '<button class="rg-tool" data-ty="sia" data-v="' + k + '" aria-pressed="' + (s.syna === k) + '" style="display:block;text-align:left;min-width:170px;min-height:64px;padding:9px 12px;border-left:4px solid ' + litur + (s.syna === k ? ';outline:2px solid var(--gold-deep)' : '') + '"><span style="display:block;font-size:11px;color:var(--muted)">' + heiti + '</span><b style="font-size:17px">' + kr(upph) + ' kr.</b><span style="display:block;font-size:11px;color:var(--muted)">' + n + ' færslur</span></button>';
    const t = (k, heiti, litur) => { const x = af(k); return kassi(k, heiti, x.length, summa(x, merkt), litur); };
    const an = solurAn();
    return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' + t('parad', 'Staðfest: posi = sala', '#2f6b1f') + t('tillaga', 'Tillögur til yfirferðar', '#8f6a1c')
      + t('an', 'Posi tók við, engin sala fannst', '#a32d2d') + kassi('solur', 'Kortasala skráð, ekkert í posa', an.length, summa(an, (x) => x.samtals), '#6d3f8c') + '</div>';
  }

  const TEYA_SLOD = 'https://business.teya.com';
  function skyrslukassi() {
    const k = s.gogn.skyrslur;
    if (!k) return '<div class="bk-kort bk-villa" style="padding:10px 12px;margin-bottom:10px">Náði ekki í uppgjörsskýrslur Teya.</div>';
    const rod = (h, litur) => '<div class="bk-kort" style="padding:10px 12px;margin-bottom:10px;border-left:4px solid ' + litur + ';font-size:13px">' + h + '</div>';
    const fjoldi = (n, ein, fleiri) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? ein : fleiri);
    const olesid = k.olesnar ? '<div class="bk-villa" style="margin-top:4px">' + fjoldi(k.olesnar, 'skýrsla', 'skýrslur') + ' síðustu 40 daga tókst ekki að lesa. Biddu Claude að skoða.</div>' : '';
    if (!k.nyjasti) return rod('Engar uppgjörsskýrslur lesnar enn. Smelltu á „Sækja nýtt frá Teya“.' + olesid, '#8f6a1c');
    const linur = (l) => l.slice(0, 12).map((f) => '<div style="font-variant-numeric:tabular-nums">' + dagur(f.dags) + ': skýrslan ' + fjoldi(f.skyrsla_n, 'sala', 'sölur') + ', ' + kr(f.skyrsla) + ' kr.' + (f.dags > k.posiTil ? '' : ' · posaskráin ' + f.posi_n + ', ' + kr(f.posi) + ' kr.') + '</div>').join('')
      + (l.length > 12 ? '<div>… og ' + fjoldi(l.length - 12, 'dagur', 'dagar') + ' til viðbótar</div>' : '');
    const eftir = k.eftir || [], rangir = k.fravik;
    let h = '<b>Uppgjörsskýrslur Teya (úr bókhaldspóstinum) ná til söludags ' + dagur(k.nyjasti) + '.</b> Posaskráin nær til ' + dagur(k.posiTil) + '.';
    if (!rangir.length) h += '<div style="margin-top:4px">✓ ' + (k.stemma === 1 ? '1 söludagur' : 'Allir ' + fjoldi(k.stemma, 'söludagur', 'söludagar')) + ' frá ' + dagur(k.fra) + ' í posaskránni ' + (k.stemma % 10 === 1 && k.stemma % 100 !== 11 ? 'stemmir' : 'stemma') + ' við skýrslurnar.</div>';
    else h += '<div class="bk-villa" style="margin:6px 0 2px">' + fjoldi(rangir.length, 'söludagur stemmir', 'söludagar stemma') + ' ekki (' + k.stemma + ' í lagi):</div>' + linur(rangir.slice().reverse());
    if (eftir.length) h += '<div style="margin:6px 0 2px;font-weight:600">Posaskráin er á eftir: ' + fjoldi(eftir.reduce((a, f) => a + f.skyrsla_n, 0), 'sala', 'sölur') + ', ' + kr(eftir.reduce((a, f) => a + f.skyrsla, 0)) + ' kr. vantar.</div>' + linur(eftir);
    const vantar = rangir.concat(eftir).map((f) => f.dags).sort()[0];
    if (vantar) h += '<div style="margin-top:6px">Stakar færslur koma aðeins úr Færsluskýrslunni (CSV): <a href="' + TEYA_SLOD + '" target="_blank" rel="noopener" style="display:inline-block;padding:12px 4px">opna Teya</a>, sæktu hana frá ' + dagur(vantar) + ' og lestu hana inn hér.</div>';
    return rod(h + olesid, rangir.length || k.olesnar ? '#a32d2d' : eftir.length ? '#8f6a1c' : '#2f6b1f');
  }

  function manadaTafla() {
    const m = s.gogn.yfirlit.manudir;
    if (!m.length) return '';
    return '<details class="bk-kort" style="margin-bottom:10px"><summary style="padding:11px 12px;cursor:pointer;min-height:44px;box-sizing:border-box">Mánuður fyrir mánuð: posinn og sölukerfið</summary><div style="overflow-x:auto"><table class="rg-table" style="width:100%;font-size:13px;border-collapse:collapse"><thead><tr>'
      + ['Mánuður', 'Posi (samþykkt, nettó)', 'Kortasölur í kerfi', 'Mismunur', 'Staðfest', 'Posi án sölu'].map((h, i) => '<th style="padding:6px 10px;text-align:' + (i ? 'right' : 'left') + '">' + h + '</th>').join('') + '</tr></thead><tbody>'
      + m.map((x) => {
        const fyrir = !s.gogn.yfirlit.kerfiFra || x.man < s.gogn.yfirlit.kerfiFra.slice(0, 7);
        const c = (v) => '<td style="padding:6px 10px;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums">' + v + '</td>';
        return '<tr style="border-top:1px solid var(--line,var(--border))"><th style="padding:6px 10px;text-align:left;font-weight:500">' + MAN[+x.man.slice(5) - 1] + ' ' + x.man.slice(0, 4) + '</th>' + c(kr(x.posi)) + c(fyrir ? '—' : kr(x.kerfi)) + c(fyrir ? '—' : kr(x.posi - x.kerfi)) + c(kr(x.stadfest)) + c(fyrir ? '—' : kr(x.an_solu)) + '</tr>';
      }).join('') + '</tbody></table></div></details>';
  }

  // 05.12.2026 (Agnar: „merkt við báðum megin með litlu grænu checkmark sem staðfestir tengingu“): sama ✓ birtist á
  // sölunni í Bókhaldsyfirliti Slökkvitækja (552 + 11 þar).
  const haki = (t) => { const tit = (t.stada === 'stadfest' ? 'Staðfest' : 'Pöruð sjálfkrafa') + ' við söluna í Slökkvitækjum'; return '<span title="' + tit + '" aria-label="' + tit + '" style="color:#2f6b1f;font-weight:800;margin-right:5px">✓</span>'; };
  const takki = (a, id, h) => '<button class="rg-tool" data-ty="' + a + '" data-id="' + id + '" style="min-height:44px">' + h + '</button>';
  function lina(t) {
    const sala = t.sala && s.gogn.solur[t.sala], f = flokkur(t);
    return '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:8px 10px;border-bottom:1px solid var(--line,var(--border));font-size:13px">'
      + '<span style="min-width:122px;font-variant-numeric:tabular-nums">' + dagur(t.dags) + ' ' + t.timi + '</span><b style="min-width:92px;text-align:right;font-variant-numeric:tabular-nums">' + kr(merkt(t)) + ' kr.</b>'
      + '<span style="flex:1;min-width:200px">' + (t.teya !== 'SAMÞYKKT' ? '<span class="bk-villa">' + esc(t.teya) + ' (ekki peningur)</span>' : sala ? (f === 'parad' ? haki(t) : '') + esc((sala.num || 'sala ' + sala.id) + ' · ' + (sala.nafn || '—') + ' · ' + kr(sala.samtals) + ' kr. kl. ' + klukka(sala.timi)) : f === 'eldri' ? '<span style="color:var(--muted)">Eldri en sölukerfið</span>' : '<span style="color:var(--muted)">Engin sala tengd</span>')
      + (t.nota ? '<span style="display:block;color:var(--muted);font-size:11.5px">' + esc(t.nota) + '</span>' : '')
      // 09.12.2026: athugasemd starfsfólks úr Hreyfingarlista Slökkvitækja („hvað var þetta?") — skrifuð þar, lesin hér.
      + (t.starfs_nota ? '<span style="display:block;font-size:12px;margin-top:2px">📝 „' + esc(t.starfs_nota) + '“ <i style="color:var(--muted)">— ' + esc(t.starfs_nota_af || '') + '</i></span>' : '') + '</span>'
      + (f === 'tillaga' ? takki('stadfest', t.id, 'Staðfesta') + takki('hunsad', t.id, 'Ekki rétt') : f === 'parad' ? takki('hunsad', t.id, 'Ekki rétt') : t.stada === 'hunsad' ? takki('nytt', t.id, 'Para aftur') : '')
      // 09.12.2026 (Agnar: „sama merkjast í bókhald teya"): sama „Hvað var þetta?" og í Hreyfingarlista Slökkvitækja.
      + (f === 'an' || t.starfs_nota ? takki('nota', t.id, t.starfs_nota ? '📝 Breyta athugasemd' : '📝 Hvað var þetta?') : '') + '</div>';
  }
  const solulina = (x) => '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:10px;border-bottom:1px solid var(--line,var(--border));font-size:13px"><span style="min-width:122px">' + dagur(x.timi) + ' ' + klukka(x.timi) + '</span><b style="min-width:92px;text-align:right">' + kr(x.samtals) + ' kr.</b><span style="flex:1;min-width:200px">' + esc((x.num || 'sala ' + x.id) + ' · ' + (x.nafn || '—')) + '</span></div>';

  function teikna() {
    const h = view.querySelector('#bk-ty'); if (!h) return;
    const g = s.gogn;
    const meta = view.querySelector('#bk-ty-meta');
    if (meta) meta.textContent = g.faerslur.length ? 'Posagögn ' + dagur(g.yfirlit.posiFra) + ' – ' + dagur(g.yfirlit.posiTil) + ' · ' + g.faerslur.length + ' færslur' + (g.yfirlit.kerfiFra ? ' · sölukerfið frá ' + dagur(g.yfirlit.kerfiFra) : '') : 'Engin posagögn lesin inn enn.';
    if (!g.faerslur.length) { h.innerHTML = skyrslukassi() + '<div class="bk-tomt">Sæktu „Færsluskýrslu“ sem CSV á business.teya.com (Sala → Færslur → Sækja) og smelltu á „Lesa inn posaskrá“.</div>'; return; }
    const sol = s.syna === 'solur', l = sol ? solurAn() : radir(), n = 100 * s.sidur;
    h.innerHTML = skyrslukassi() + samantekt() + manadaTafla() + '<div class="bk-kort">' + (l.length ? l.slice(0, n).map(sol ? solulina : lina).join('') : '<div class="bk-tomt">Ekkert í þessum flokki.</div>')
      + (l.length > n ? '<div style="padding:10px;text-align:center">' + takki('meira', '', 'Sýna fleiri (' + (l.length - n) + ' eftir)') + '</div>' : '') + '</div>';
  }
  function skel() {
    const man = s.gogn ? s.gogn.yfirlit.manudir.map((x) => x.man).reverse() : [];
    view.innerHTML = '<div class="rg-wrap">' + hausar + '<div class="rg-header"><div><div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">Bókhald · Brunahólf Slökkvitæki</div>'
      + '<h1 class="rg-h1">Posi (Teya)</h1><div class="rg-sub" id="bk-ty-meta">Sækir…</div></div><div class="rg-controls">'
      + '<select id="bk-ty-man" aria-label="Mánuður" class="bk-val2"><option value="">Allt tímabilið</option>' + man.map((m) => '<option value="' + m + '"' + (m === s.man ? ' selected' : '') + '>' + MAN[+m.slice(5) - 1] + ' ' + m.slice(0, 4) + '</option>').join('') + '</select>'
      + '<select id="bk-ty-syna" aria-label="Hvað á að sýna" class="bk-val2">' + SIUR.map((x) => '<option value="' + x[0] + '"' + (x[0] === s.syna ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select>'
      + '<button class="rg-tool" data-ty="uppfaera" style="min-height:44px;font-weight:700;border-width:2px" title="Sækir nýjustu uppgjörsskýrslur Teya í bókhaldspóstinn og parar aftur við sölurnar">🔄 Sækja nýtt frá Teya</button><input type="file" id="bk-ty-skra" accept=".csv,text/csv" style="display:none"><button class="rg-tool" data-ty="innfl" style="min-height:44px">Lesa inn posaskrá</button><button class="rg-tool" data-ty="para" style="min-height:44px" title="Keyra pörunina aftur eftir að sölur hafa verið leiðréttar">Para aftur</button></div></div>'
      + '<div class="bk-bod" id="bk-ty-bod">' + s.bod + '</div><div id="bk-ty"></div></div>';
  }
  const bod = (h) => { s.bod = h; const b = view.querySelector('#bk-ty-bod'); if (b) b.innerHTML = h; };
  async function endurnyja() { s.gogn = await api(); if (!view.querySelector('#bk-ty')) return; skel(); teikna(); }

  let upptekid = false;
  async function gera(fn) { if (upptekid) return; upptekid = true; try { await fn(); } catch (e) { bod('<span class="bk-villa">' + esc(e.message) + '</span>'); } upptekid = false; }
  const innlestur = (skra) => gera(async () => {
    bod('Les ' + esc(skra.name) + ' …');
    const csv = await skra.text();
    const p = await api({ action: 'flytja_inn', csv, nafn: skra.name, profa: true });
    if (!window.confirm('Lesa inn posaskrá á Brunahólf Slökkvitæki?\n\n' + p.fjoldi + ' færslur, ' + dagur(p.fra) + ' – ' + dagur(p.til) + '\nSamþykkt (nettó): ' + kr(p.netto) + ' kr.\nNýjar: ' + p.nyjar + (p.uppfaerdar ? ', uppfærðar: ' + p.uppfaerdar : ''))) return bod('Hætt við.');
    bod('Les inn og para …');
    const j = await api({ action: 'flytja_inn', csv, nafn: skra.name });
    s.bod = '<span class="bk-ok">' + j.nyjar + ' nýjar færslur lesnar inn' + (j.til_adur ? ', ' + j.til_adur + ' voru til áður' : '') + '. Pörun uppfærð.</span>';
    await endurnyja();
  });

  const saekja = () => gera(async () => {
    bod('Sæki uppgjörsskýrslur Teya í bókhaldspóstinn …');
    let j = await api({ action: 'uppfaera' }), nyjar = j.nyjar, mistokst = j.mistokst;
    const posturVilla = j.posturVilla, postar = j.postar;
    for (let i = 0; j.eftir && i < 40; i++) {
      bod('Les skýrslur … ' + j.eftir + ' eftir');
      j = await api({ action: 'uppfaera', framhald: true }); nyjar += j.nyjar; mistokst += j.mistokst;
    }
    const nu = new Date().toLocaleTimeString('is-IS', { hour: '2-digit', minute: '2-digit' });
    s.bod = (posturVilla ? '<span class="bk-villa">Náði ekki í póstinn (' + esc(posturVilla) + '). Staðan hér byggir á skýrslum sem voru komnar.</span> ' : '')
      + '<span class="bk-ok">Uppfært kl. ' + nu + ': ' + (postar != null ? postar + ' skýrslupóstar síðustu 40 daga, ' : '') + (nyjar ? nyjar + ' nýjar skýrslur lesnar' : 'engin ný skýrsla') + (j.parad ? ', ' + j.parad + ' breytingar á pörun' : '') + '.</span>'
      + (mistokst || j.eftir ? ' <span class="bk-villa">' + (mistokst + j.eftir) + ' skrár náðust ekki; reyndu aftur.</span>' : '');
    await endurnyja();
  });

  async function syna($view, flipar) {
    view = $view; hausar = flipar;
    if (!view.__bkTeya) {
      view.__bkTeya = true;
      view.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ty]'); if (!b || !view.querySelector('#bk-ty')) return;
        const a = b.dataset.ty;
        if (a === 'innfl') return view.querySelector('#bk-ty-skra').click();
        if (a === 'uppfaera') return saekja();
        if (a === 'sia') { s.syna = b.dataset.v; s.sidur = 1; const sel = view.querySelector('#bk-ty-syna'); if (sel) sel.value = s.syna; return teikna(); }
        if (a === 'meira') { s.sidur++; return teikna(); }
        if (a === 'para') return gera(async () => { bod('Para …'); const j = await api({ action: 'para' }); s.bod = '<span class="bk-ok">Pörun uppfærð (' + j.breytt + ' breytingar).</span>'; await endurnyja(); });
        if (a === 'nota') {
          const t = s.gogn && s.gogn.faerslur.find((x) => x.id === b.dataset.id); if (!t) return;
          const texti = window.prompt('Hvað var þessi kortagreiðsla?\n\nPosinn tók við ' + kr(merkt(t)) + ' kr. ' + dagur(t.dags) + ' kl. ' + t.timi + ' en engin sala fannst.\n(Tómt = eyða athugasemd. Sést líka í Hreyfingarlista Slökkvitækja.)', t.starfs_nota || '');
          if (texti == null) return;
          return gera(async () => { await api({ action: 'athugasemd', id: t.id, texti }); s.bod = '<span class="bk-ok">Athugasemd vistuð.</span>'; await endurnyja(); });
        }
        gera(async () => { await api({ action: 'merkja', id: b.dataset.id, stada: a }); await endurnyja(); });
      });
      view.addEventListener('change', (e) => {
        if (!view.querySelector('#bk-ty')) return;
        if (e.target.id === 'bk-ty-skra') { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) innlestur(f); return; }
        if (e.target.id === 'bk-ty-man') { s.man = e.target.value; s.sidur = 1; teikna(); }
        if (e.target.id === 'bk-ty-syna') { s.syna = e.target.value; s.sidur = 1; teikna(); }
      });
    }
    s.bod = ''; skel();
    try { await endurnyja(); } catch (e) { const h = view.querySelector('#bk-ty'); if (h) h.innerHTML = '<div class="bk-tomt bk-villa">' + esc(e.message) + '</div>'; }
  }
  window.bokTeya = { hreinsa: () => { s.gogn = null; }, syna };
})();
