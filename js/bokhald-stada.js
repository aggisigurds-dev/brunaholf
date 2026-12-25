// bokhald-stada.js — sýnin „Staða“ í Bókhaldsflipanum (03.12.2026, Agnar: „dashboard með ganginn: hve mörg tengd, hvað
// sé lesið, hvenær bankaupplýsingar, Redder sótt hlutfall, Húsasmiðju-yfirlit sækja, heildarhlutfall tilbúið“).
// Gögn: /api/bok-stada (aðeins stjórnandi). Smellir opna Banka-sýnina síaða.
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kr = (n) => { const x = Math.round(n || 0); return (x < 0 ? '−' : '') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const dagur = (d) => (d ? String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(0, 4) : '—');
  const hl = (p) => (p == null ? '—' : p + ' %');
  const MAN = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  const KASSAR = [['vantar', '✗', 'Vantar skjal', '#a32d2d'], ['skyring', '!', 'Þarf skýringu', '#6d3f8c'], ['tillaga', '?', 'Tillögur', '#7a5a12'], ['parad', '✓', 'Skjal tengt', '#2f6b1f']];
  const s = { ar: new Date().getFullYear(), gogn: null, allir: {} };
  let view = null, hausar = '', krokar = {};

  const sula = (p, h) => '<span aria-hidden="true" style="display:block;height:' + (h || 10) + 'px;border-radius:6px;background:rgba(128,128,128,.22);overflow:hidden"><span style="display:block;height:100%;width:' + (p || 0) + '%;background:#2f6b1f"></span></span>';
  const banka = (felag, o, innihald, still, titill) => '<button class="rg-tool" data-st-banki="' + esc(JSON.stringify(Object.assign({ felag }, o))) + '"' + (titill ? ' title="' + esc(titill) + '"' : '') + ' style="' + (still || '') + '">' + innihald + '</button>';
  const hluti = (titill, innihald) => '<h2 style="font-size:15px;margin:18px 0 8px">' + titill + '</h2>' + innihald;

  const valid = () => (window.bokFelag ? window.bokFelag.get() : 'brunaholf');
  const rammi = (f) => 'flex:1 1 360px;padding:14px;min-width:0' + (f.felag === valid() ? ';border:3px solid ' + (f.felag === 'brunaholf' ? 'var(--bk-bh,#17140f)' : '#9b1c1c') : ';border:1px solid var(--line,var(--border))');
  function spjald(f) {
    const t = f.stada;
    if (!f.faerslur_n) {
      return '<div class="bk-kort" style="' + rammi(f) + '"><div style="font-weight:700">' + esc(f.heiti) + '</div><div style="font-size:34px;font-weight:700">—</div>'
        + '<div>Ekkert bankayfirlit hefur verið lesið inn fyrir ' + s.ar + '. Hlutfallið verður ekki mælt fyrr en það kemur.</div></div>';
    }
    const kortin = f.reikningar.some((r) => /^Kort/.test(r.numer));
    const ekki = kortin ? (f.kort.n ? '<b>Kort:</b> ' + f.kort.n + ' greiðslur inn á kort (' + kr(f.kort.kr) + ' kr.) stemma ekki við neitt innlesið kortayfirlit.' : '')
      : '<b>Sést ekki enn:</b> engin kortayfirlit hafa verið lesin inn' + (f.kort.n ? ' (' + f.kort.n + ' greiðslur inn á kort, ' + kr(f.kort.kr) + ' kr., bíða sundurliðunar)' : '') + '.';
    return '<div class="bk-kort" style="' + rammi(f) + '"><div style="font-weight:700">' + esc(f.heiti) + '</div>'
      + '<div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap"><span style="font-size:34px;font-weight:700;font-variant-numeric:tabular-nums">' + hl(t.pct_kr) + '</span><span>tilbúið, eftir upphæð</span></div>' + sula(t.pct_kr)
      + '<div class="rg-sub" style="margin:6px 0 10px">' + t.parad.n + ' af ' + t.alls.n + ' útborgunum (' + hl(t.pct_n) + ') · ' + kr(t.parad.kr) + ' af ' + kr(t.alls.kr) + ' kr. á innlesnum bankareikningum. '
      + 'Án skýringafærslnanna eru skjöl tengd ' + hl(t.tengd_pct_kr) + '. Handstaðfestar: ' + t.stadfest_n + '; hitt er parað sjálfvirkt og óyfirfarið. Kassarnir telja útborganir; í Banka-listanum sjást líka innborganir sem þarf að skýra.</div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px">'
      + KASSAR.map((k) => banka(f.felag, { syna: k[0] }, '<span style="color:' + k[3] + ';font-weight:700">' + k[1] + '</span> ' + k[2] + '<br><b>' + t[k[0]].n + '</b> · ' + kr(t[k[0]].kr) + ' kr.', 'display:block;text-align:left;padding:8px 10px;line-height:1.5;white-space:normal', 'Opna í Banka')).join('') + '</div>'
      + (ekki ? '<div style="margin-top:10px;font-size:13px">' + ekki + '</div>' : '') + '</div>';
  }

  function bankagogn(f) {
    if (!f.reikningar.length) return '';
    return '<div class="bk-kort bk-skrun"><table class="bk-ar bk-fs bk-xl"><thead><tr><th scope="col">Reikningur</th><th scope="col">Færslur frá</th><th scope="col">Til</th><th scope="col">Lesið inn</th><th scope="col">Færslur</th><th scope="col">Tilbúið</th></tr></thead><tbody>'
      + f.reikningar.map((r) => '<tr><th scope="row" style="text-align:left">' + esc(r.heiti || r.numer) + '</th><td class="bk-vinstri">' + dagur(r.fra) + '</td><td class="bk-vinstri">' + dagur(r.til) + '</td><td class="bk-vinstri">' + dagur(r.flutt) + '</td><td>' + r.n + '</td><td>' + hl(r.pct_kr) + '</td></tr>').join('')
      + '</tbody></table></div>';
  }

  // VSK-tímabilið sem er næst í gjalddaga: tveir mánuðir, gjalddagi 5. dags annars mánaðar á eftir, eða næsti virki dagur
  // beri hann upp á helgi eða almennan frídag (24. gr. laga nr. 50/1988). Var harðkóðað september–október 2026.
  const paskar = (y) => {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    return Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1);
  };
  function vskGjalddagi(ar, sidariMan) {
    const D = 864e5, d0 = new Date(Date.UTC(ar, sidariMan + 1, 5)), y = d0.getUTCFullYear(), p = paskar(y);
    const agust = new Date(Date.UTC(y, 7, 1)), verslun = Date.UTC(y, 7, 1 + (8 - agust.getUTCDay()) % 7);
    const fri = new Set([p - 3 * D, p - 2 * D, p + D, verslun]);
    let t = d0.getTime();
    while ([0, 6].includes(new Date(t).getUTCDay()) || fri.has(t)) t += D;
    return new Date(t).toISOString().slice(0, 10);
  }
  function vskTimabil(nu) {
    const idag = nu.getFullYear() + '-' + String(nu.getMonth() + 1).padStart(2, '0') + '-' + String(nu.getDate()).padStart(2, '0');
    for (let i = 0, ar = nu.getFullYear() - 1, m = 11; i < 8; i++) {
      const g = vskGjalddagi(ar, m + 1);
      if (g >= idag) return { ar, man: [m, m + 1].map((x) => String(x).padStart(2, '0')), gjalddagi: g };
      m += 2; if (m > 11) { m = 1; ar++; }
    }
    return null;
  }

  function manudir(f) {
    const V = vskTimabil(new Date()), vskAr = V && V.ar === s.ar;
    return '<div class="bk-kort" style="padding:10px 12px">' + f.manudir.map((m) => {
      const vsk = vskAr && V.man.includes(m.man);
      return banka(f.felag, { man: m.man, syna: m.vantar_n ? 'vantar' : 'allt' },
        '<span style="flex:0 0 120px;text-align:left">' + MAN[+m.man - 1] + (vsk ? ' <b>· VSK</b>' : '') + '</span>'
        + '<span style="flex:1 1 80px">' + sula(m.pct_kr) + '</span><span style="flex:0 0 46px;text-align:right;font-weight:700">' + hl(m.pct_kr) + '</span>'
        + '<span style="flex:0 1 210px;text-align:right;font-size:12px">' + (m.alls_n ? m.vantar_n + ' vantar · ' + m.skyring_n + ' skýra · ' + m.tillaga_n + ' tillögur' : 'engar færslur') + '</span>',
        'display:flex;flex-wrap:wrap;gap:8px;align-items:center;width:100%;box-sizing:border-box;margin:3px 0;padding:7px 8px' + (vsk ? ';outline:2px solid var(--gold-deep,#7a5a12)' : ''), 'Opna mánuðinn í Banka');
    }).join('') + (vskAr ? '<div class="rg-sub" style="margin-top:6px">VSK = tímabilið ' + V.man.map((x) => MAN[+x - 1]).join('–') + ', gjalddagi ' + V.gjalddagi.split('-').reverse().map(Number).join('.') + '.</div>' : '') + '</div>';
  }

  function birgjar(f) {
    if (!f.birgjar.length) return '';
    const allir = s.allir[f.felag], listi = allir ? f.birgjar : f.birgjar.slice(0, 15);
    return hluti('Sækja yfirlit og reikninga · ' + esc(f.heiti), '<div class="rg-sub" style="margin-bottom:6px">Fyrirtæki sem fengu greitt án þess að skjal sé tengt, stærsta upphæðin fyrst.</div>'
      + '<div class="bk-kort bk-skrun"><table class="bk-ar bk-fs bk-xl"><thead><tr><th scope="col">Birgir</th><th scope="col">Vantar</th><th scope="col">Upphæð</th><th scope="col">Aðgerð</th><th scope="col">Með skjali</th><th scope="col">Tímabil</th></tr></thead><tbody>'
      + listi.map((b) => '<tr><th scope="row" style="text-align:left">' + esc(b.nafn) + '</th><td>' + b.vantar_n + '</td><td>' + kr(b.vantar_kr) + '</td><td class="bk-vinstri" style="white-space:nowrap">'
        + banka(f.felag, { syna: 'vantar', leit: b.kt }, 'Sjá færslur') + (b.url ? ' <a class="rg-tool" href="' + esc(b.url) + '" target="_blank" rel="noopener noreferrer">Opna vef birgis</a>' : '') + '</td><td>' + b.parad_n + ' af ' + b.alls_n + '</td>'
        + '<td class="bk-vinstri">' + dagur(b.fra) + (b.til !== b.fra ? ' – ' + dagur(b.til) : '') + '</td></tr>').join('')
      + '</tbody></table></div>' + (f.birgjar.length > 15 ? '<button class="rg-tool" data-st-allir="' + f.felag + '" style="margin-top:6px">' + (allir ? 'Sýna 15 stærstu' : 'Sýna alla ' + f.birgjar.length) + '</button>' : ''));
  }

  function lestur(g) {
    const i = g.innlestur; if (!i) return '';
    const p = i.posthus || {}, r = i.redder || {};
    const lina = (h, v, undir) => '<div style="display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid var(--line,var(--border))"><span>' + h + (undir ? '<span class="rg-sub" style="display:block">' + undir + '</span>' : '') + '</span><b style="white-space:nowrap;font-variant-numeric:tabular-nums">' + v + '</b></div>';
    const kassi = (titill, innihald) => '<div class="bk-kort" style="flex:1 1 320px;padding:12px 14px;min-width:0"><div style="font-weight:700;margin-bottom:4px">' + titill + '</div>' + innihald + '</div>';
    const felagsheiti = (x) => (x === 'brunaholf' ? 'Brunahólf' : x === 'slokkvitaeki' ? 'Brunahólf Slökkvitæki' : 'Félag óvíst');
    return hluti('Hvað er búið að lesa', '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:stretch">'
      + kassi('PDF-viðhengi úr pósti ' + g.ar, lina('Lesin', ((p.lesid || 0) + (p.sama_nafn || 0)) + ' af ' + (p.alls || 0), 'hver skrá talin einu sinni' + (p.sama_nafn ? ' (' + p.sama_nafn + ' metnar lesnar af sama skráarheiti)' : '') + ' · síðast lesið ' + dagur(p.sidast_lesid) + ' · síðast barst ' + dagur(p.sidast_barst))
        + lina('Ólesin sem líta út eins og reikningur', p.olesid_liklegt || 0, 'ágiskun út frá skráarheiti')
        + lina('Ólesin úr sendum möppum', p.olesid_sent || 0, 'viðhengi sem við sendum')
        + lina('Önnur ólesin', p.olesid_annad || 0, 'eftir er að flokka hvað þetta er'))
      + kassi('Redder ' + g.ar, lina('Skráðir Redder-reikningar lesnir', (r.lesid || 0) + ' af ' + (r.skrad || 0), 'nýjasti ' + dagur(r.sidast))
        + g.felog.filter((f) => f.redder.alls.n).map((f) => lina('Redder-greiðslur með skjali · ' + esc(f.heiti), f.redder.parad.n + ' af ' + f.redder.alls.n, kr(f.redder.parad.kr) + ' af ' + kr(f.redder.alls.kr) + ' kr. (' + hl(f.redder.pct_kr) + ')')).join(''))
      + kassi('Fylgiskjöl í kerfinu ' + g.ar, (i.skjol || []).map((x) => lina(felagsheiti(x.felag), x.n, 'reikningar og kvittanir, tvítök ekki talin · síðast lesið ' + dagur(x.sidast))).join(''))
      + '</div>');
  }

  function teikna() {
    const host = view.querySelector('#bk-st-host'), g = s.gogn; if (!host || !g) return;
    const med = g.felog.filter((f) => f.faerslur_n && f.felag === valid());   // sundurliðunin fylgir rofanum efst
    host.innerHTML = '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:stretch">' + g.felog.map(spjald).join('') + '</div>'
      + med.map((f) => hluti('Mánuðir · ' + esc(f.heiti), manudir(f)) + hluti('Bankaupplýsingar · ' + esc(f.heiti), bankagogn(f))).join('')
      + med.map(birgjar).join('') + lestur(g);
  }

  function skel() {
    view.innerHTML = '<div class="rg-wrap">' + hausar + '<div class="rg-header"><div><div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">Bókhald · staða</div>'
      + '<h1 class="rg-h1">Gangurinn ' + s.ar + '</h1><div class="rg-sub">Tilbúið = útborgun sem þarf skjal eða skýringu og hefur tengt skjal. Félögin eru aldrei lögð saman.</div></div><div class="rg-controls">'
      + '<select id="bk-st-ar" aria-label="Ár" class="bk-val2">' + [0, 1].map((d) => { const a = new Date().getFullYear() - d; return '<option' + (a === s.ar ? ' selected' : '') + '>' + a + '</option>'; }).join('') + '</select></div></div>'
      + '<div id="bk-st-host"><div class="bk-tomt">Sækir stöðuna…</div></div></div>';
  }

  async function syna($view, flipar, arid, k) {
    view = $view; hausar = flipar; krokar = k || {};
    if (arid) s.ar = arid;
    s.gogn = null;
    if (!view.__bkStada) {
      view.__bkStada = true;
      view.addEventListener('click', (e) => {
        if (!view.querySelector('#bk-st-host')) return;
        const b = e.target.closest('[data-st-banki]');
        if (b) return krokar.banki && krokar.banki(JSON.parse(b.dataset.stBanki));
        const a = e.target.closest('[data-st-allir]');
        if (a) { s.allir[a.dataset.stAllir] = !s.allir[a.dataset.stAllir]; teikna(); }
      });
      view.addEventListener('change', (e) => { if (e.target.id === 'bk-st-ar') { const y = +e.target.value; if (krokar.ar) krokar.ar(y); syna(view, hausar, y, krokar); } });
    }
    skel();
    const bedid = s.ar;
    try {
      const r = await fetch('/api/bok-stada?ar=' + bedid);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
      if (bedid !== s.ar || !view.querySelector('#bk-st-host')) return;
      s.gogn = j; teikna();
    } catch (err) { const h = view.querySelector('#bk-st-host'); if (h) h.innerHTML = '<div class="bk-tomt bk-villa">' + esc(err.message) + '</div>'; }
  }
  window.bokStada = { syna, _vskTimabil: vskTimabil };
})();
