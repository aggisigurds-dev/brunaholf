// bokhald-hragogn.js — flipar „Tekjur“ og „Hrágögn“ í Bókhaldinu (19.12.2026, Agnar: „allar tölur eru út um allt … sjá í eitt
// skiptið fyrir öll hvað tekjurnar eru komnar í fyrir slökkvitæki … og með því frá stólpa jan–maí … töflur með hrátölum,
// eins og bankafærslurnar, teya færslurnar, tekju reikningskráningar … samræmt við rekstrarskýrslu“).
//
// Tekjur  = SÖMU tölur og Rekstrarskýrslan (/api/rekstrarskyrsla?ar=) + brú frá Hreyfingarlistanum + stemmir-lína.
// Hrágögn = hver röð úr frumheimildinni (/api/bok-hragogn), með „telst í tekjum já/nei + af hverju“, summu og Excel/CSV.
// Aðeins lestur. Félögunum er aldrei slegið saman: allt fylgir félagsrofanum.
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kr = (n) => { const x = Math.round(n || 0); return (x < 0 ? '−' : '') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const m = (n) => (Math.round((n || 0) / 100000) / 10).toFixed(1).replace('.', ',') + ' m';
  const dagur = (d) => (d ? String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(0, 4) : '');
  const MAN = ['jan', 'feb', 'mar', 'apr', 'maí', 'jún', 'júl', 'ágú', 'sep', 'okt', 'nóv', 'des'];
  const MANL = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  const nuAr = new Date().getFullYear();
  const s = { ar: nuAr, rs: {}, hg: {}, tafla: { slokkvitaeki: 'solur', brunaholf: 'reikningar' }, man: '', leit: '', sia: 'allt', synd: 300, bod: '', teg: '' };
  // sölutegundir (sama skipting og Rekstrarskýrslan: _rekstur.js solutegund) — 19.12.2026, Agnar: „hvað það er stór hluti í
  // úttektir slökkvitækja, úttektir brunakerfis, búðarsala … filter takka“
  const TEG = [['uttekt', 'Úttektir slökkvitækja'], ['kerfi', 'Úttektir kerfa', 'brunakerfi, úðakerfi, slökkvikerfi'], ['bud', 'Búðarsala', 'söluborð og sölur án úttektar'], ['oflokkad', 'Óflokkað', 'tegund ekki skráð']];
  const tegundAf = (vt) => { const v = String(vt || ''); if (v === 'uttekt' || v === 'bud' || v === 'kerfi') return v; if (v === 'brunakerfi' || v === 'vatnsudakerfi' || v === 'slokkvikerfi') return 'kerfi'; return 'oflokkad'; };
  const pr = (a, b) => (b ? (Math.round(a / b * 1000) / 10).toFixed(1).replace('.', ',') : '0') + ' %';
  let view = null, hausar = '', felag = 'slokkvitaeki', ham = 'tekjur';

  async function saekja(url) {
    const r = await fetch(url, { credentials: 'same-origin' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || j.villa || ('Villa ' + r.status));
    return j;
  }
  const rs = (ar) => s.rs[ar] || (s.rs[ar] = saekja('/api/rekstrarskyrsla?ar=' + ar).catch((e) => { delete s.rs[ar]; throw e; }));
  const hg = (tafla, ar, f) => { const k = tafla + '|' + ar + '|' + (f || ''); return s.hg[k] || (s.hg[k] = saekja('/api/bok-hragogn?tafla=' + tafla + '&ar=' + ar + (f ? '&felag=' + f : '')).catch((e) => { delete s.hg[k]; throw e; })); };

  function stilar() {
    if (document.getElementById('bk-hg-stilar')) return;
    const e = document.createElement('style'); e.id = 'bk-hg-stilar';
    e.textContent = [
      '.hg-skrun{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--line,#ddd);border-radius:8px;background:#fff}',
      '.hg-t{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}',
      '.hg-t th,.hg-t td{padding:6px 8px;border-bottom:1px solid #eee;white-space:nowrap;text-align:right}',
      '.hg-t th:first-child,.hg-t td.hg-v{text-align:left}',
      '.hg-t thead th{position:sticky;top:0;background:#f4f1ea;font-weight:700;z-index:1}',
      '.hg-t tr.hg-alls td,.hg-t tr.hg-alls th{font-weight:800;background:#fbf7ee;border-top:2px solid #c9b98f}',
      '.hg-t tr.hg-undir th{font-weight:400;padding-left:20px;color:#555}',
      '.hg-t tr.hg-nei td{color:#8a8a8a}',
      '.hg-t td.hg-tx{text-align:left;white-space:normal;min-width:160px}',
      '.hg-t td.hg-skjol{text-align:left;white-space:normal;min-width:90px}',
      '.hg-t td.hg-skjol a{margin-right:6px}',
      '.hg-merki{display:inline-block;padding:1px 7px;border-radius:9px;font-size:11.5px;font-weight:700}',
      '.hg-ja{background:#e3f1dc;color:#2f6b1f}.hg-neim{background:#f3e6e6;color:#8a2020}',
      '.hg-box{background:#fff;border:1px solid var(--line,#ddd);border-radius:8px;padding:12px 14px;margin:10px 0;line-height:1.55;font-size:14px}',
      '.hg-bru{width:100%;max-width:640px;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:14px}',
      '.hg-bru td{padding:4px 6px;border-bottom:1px solid #f0ece2}.hg-bru td:last-child{text-align:right;white-space:nowrap}',
      '.hg-bru tr.hg-alls td{font-weight:800;border-top:2px solid #c9b98f}',
      '.hg-ok{color:#2f6b1f;font-weight:800}.hg-villa{color:#a32d2d;font-weight:800}',
      '.hg-stik{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}',
      '.hg-stik select,.hg-stik input{min-height:44px;font-size:15px;padding:4px 8px;border:1px solid #bbb;border-radius:8px;font-family:inherit}',
      '.hg-kort{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}',
      '.hg-kort>div{flex:1 1 150px;background:#fff;border:1px solid var(--line,#ddd);border-radius:8px;padding:8px 12px}',
      '.hg-teg{flex:1 1 150px;text-align:left;background:#fff;border:2px solid var(--line,#ddd);border-radius:8px;padding:8px 12px;cursor:pointer;font-family:inherit;min-height:64px}',
      '.hg-teg[aria-pressed="true"]{border-color:#9b1c1c;background:#fdf2f2}',
      '.hg-teg b{display:block;font-size:20px;font-variant-numeric:tabular-nums}.hg-teg span{display:block;font-size:12px;color:#555}',
      '.hg-kort b{display:block;font-size:20px;font-variant-numeric:tabular-nums}.hg-kort span{font-size:12px;color:#555}',
    ].join('');
    document.head.appendChild(e);
  }
  const arVal = () => '<label style="font-weight:700">Ár <select id="hg-ar">' + [nuAr, nuAr - 1].map((y) => '<option value="' + y + '"' + (y === s.ar ? ' selected' : '') + '>' + y + (y === nuAr ? ' (í ár)' : '') + '</option>').join('') + '</select></label>';
  const ramma = (innra) => { view.innerHTML = '<div class="rg-wrap" id="bk-hg">' + hausar + innra + '</div>'; };
  const hledst = (t) => ramma('<div class="bk-tomt">' + (t || 'Sæki tölur…') + '</div>');
  const villa = (e) => ramma('<div class="bk-tomt" role="alert">Tölurnar náðust ekki: ' + esc(e.message || e) + '<br><button class="rg-tool" data-hg="aftur">Reyna aftur</button></div>');

  // ── TEKJUR ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  function mTafla(g, radir) {
    const per = g.timabil || [];
    const h = '<thead><tr><th scope="col">' + g.ar + '</th>' + per.map((p, i) => '<th scope="col">' + (i < 12 ? MAN[i] : 'Árið') + '</th>').join('') + '</tr></thead>';
    const b = radir.map((r) => '<tr class="' + (r.kl || '') + '"><th scope="row">' + r.heiti + '</th>' + per.map((_, i) => '<td>' + (r.a && r.a[i] ? (r.snid ? r.snid(r.a[i]) : kr(r.a[i])) : '—') + '</td>').join('') + '</tr>').join('');
    return '<div class="hg-skrun"><table class="hg-t">' + h + '<tbody>' + b + '</tbody></table></div>';
  }

  async function synaLeit() {
    ham = 'leit';
    ramma('<div id="ht-root">Sæki sölureikninga…</div>');
    const host = view.querySelector('#ht-root');
    const firm = felag, year = s.ar;
    try {
      const {mount} = await import('/js/bokhald-tekjuleit.js');
      if (!host.isConnected) return;
      await mount({host, firm, year, classic:true, go(next) {
        if (next === 'sala') return;
        if (next === 'tekjur') return synaTekjur();
        location.href='/heimdall/fjarmal.html?company='+firm+'&year='+year+'&tab='+next;
      }});
    } catch(e) { if(host.isConnected) villa(e); }
  }

  async function synaTekjur() {
    ham = 'tekjur';
    hledst('Sæki tekjur ' + s.ar + ' úr Rekstrarskýrslunni…');
    let g, sol = null;
    try {
      g = await rs(s.ar);
      if (felag === 'slokkvitaeki') sol = await hg('solur', s.ar).catch(() => null);
    } catch (e) { return villa(e); }
    if (ham !== 'tekjur') return;
    const stik = '<div class="hg-stik"><button class="rg-tool" data-hg="leit">Sölureikningar</button>' + arVal() + '<a class="rg-tool" href="/rekstrarskyrsla.html" target="_blank" rel="noopener">Opna Rekstrarskýrsluna →</a><button class="rg-tool" data-hg="hragogn">Sjá hverja röð (Hrágögn) →</button></div>';
    if (felag === 'brunaholf') return ramma(stik + bhTekjur(g));
    const sl = g.sl, A = 12, T = sl.tegundir || {};
    const iAr = sl.samtals[A], app = sl.tekjur[A], st = sl.stolpi[A];
    let html = stik
      + '<div class="hg-kort"><div><span>Slökkvitæki ' + g.ar + ' alls, án vsk</span><b>' + m(iAr) + '</b><span>' + kr(iAr) + ' kr.</span></div>'
      + '<div><span>Úr appinu (frá 04.05.2026)</span><b>' + m(app) + '</b><span>' + kr(app) + ' kr.</span></div>'
      + (st ? '<div><span>Úr Stólpa (eldra kerfið)</span><b>' + m(st) + '</b><span>' + kr(st) + ' kr. · áætlað án vsk</span></div>' : '') + '</div>'
      + '<div class="hg-kafli" style="font-weight:800;margin:12px 0 2px">Skipting tekna ' + g.ar + ' · smelltu til að sía</div>'
      + '<div class="hg-kort" role="group" aria-label="Sía eftir tegund">'
      + '<button type="button" class="hg-teg" data-hg-teg="" aria-pressed="' + (!s.teg) + '"><span>Allt</span><b>' + m(iAr) + '</b><span>100 %</span></button>'
      + TEG.filter((x) => x[0] !== 'oflokkad' || (T.oflokkad && T.oflokkad[A])).map((x) => { const v = (T[x[0]] || [])[A] || 0;
        return '<button type="button" class="hg-teg" data-hg-teg="' + x[0] + '" aria-pressed="' + (s.teg === x[0]) + '" title="' + esc(x[2] || x[1]) + '"><span>' + x[1] + '</span><b>' + pr(v, iAr) + '</b><span>' + kr(v) + ' kr.</span></button>'; }).join('') + '</div>'
      + (s.teg ? (() => { const x = TEG.find((y) => y[0] === s.teg) || TEG[0], a = T[s.teg] || [];
          return mTafla(g, [
            { heiti: x[1] + ' (án vsk)', a: a, kl: 'hg-alls' },
            { heiti: 'hlutfall af tekjum mánaðarins', a: a.map((v, i) => (sl.samtals[i] ? v / sl.samtals[i] : 0)), snid: (v) => pr(v, 1), kl: 'hg-undir' },
            { heiti: 'Allar tekjur til samanburðar', a: sl.samtals, kl: 'hg-undir' },
          ]) + '<div style="font-size:13px;color:#555;margin-top:4px">' + esc(x[2] ? x[1] + ': ' + x[2] + '. ' : '') + 'Stólpi er flokkaður eftir línum reikningsins (Akstur eða Skýrslugerð = úttekt). <button class="rg-tool" data-hg="tegund-hragogn">Sjá sölurnar →</button></div>'; })()
        : mTafla(g, [
        { heiti: 'Stólpi (áætlað án vsk)', a: sl.stolpi },
        { heiti: 'Appið', a: sl.tekjur },
        { heiti: 'Samtals án vsk', a: sl.samtals, kl: 'hg-alls' },
        { heiti: 'þar af úttektir slökkvitækja', a: T.uttekt, kl: 'hg-undir' },
        { heiti: 'þar af úttektir kerfa', a: T.kerfi, kl: 'hg-undir' },
        { heiti: 'þar af búðarsala', a: T.bud, kl: 'hg-undir' },
        { heiti: 'þar af óflokkað', a: T.oflokkad, kl: 'hg-undir' },
      ]));
    if (sol) html += bru(sol, app);
    html += '<div class="hg-box"><b>Hvaða tala er hvað?</b><br>'
      + '• <b>Þessi tafla</b> = Rekstrarskýrslan, upp á krónu: lokaðar sölur án vsk, dagsettar á söludegi. Kreditnóta fylgir mánuði sölunnar sem hún leiðréttir, svo liðnir mánuðir geta breyst.<br>'
      + '• <b>Hreyfingarlistinn</b> í appinu sýnir upphæðir <b>með vsk</b> og dregur frá kreditnótur á sölur sem eru þegar bakfærðar. Brúin hér að ofan sýnir muninn línu fyrir línu.<br>'
      + '• <b>Árið-flipinn</b> er VSK-grunnurinn: dagsett eftir útgáfudegi reiknings og kreditnóta á eigin degi, eins og VSK-lögin krefjast. Þar víkja mánuðirnir frá þessari töflu, en ekki skal „samræma“ þá.<br>'
      + '• <b>Stólpi</b> geymir aðeins upphæð með vsk, svo „án vsk“ er áætlun (÷ 1,24).'
      + (g.fyrirvarar && g.fyrirvarar.length ? '<details style="margin-top:6px"><summary>Allir fyrirvarar Rekstrarskýrslunnar</summary><ul>' + g.fyrirvarar.map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul></details>' : '') + '</div>';
    ramma(html);
  }

  function bru(sol, app) {
    const b = sol.bru, ok = sol.tekjur === app;
    const l = (t, v, kl) => '<tr' + (kl ? ' class="' + kl + '"' : '') + '><td>' + t + '</td><td>' + kr(v) + ' kr.</td></tr>';
    return '<div class="hg-box"><b>Frá Hreyfingarlistanum að tekjunum</b> (appið, ' + sol.ar + ')<table class="hg-bru">'
      + l('Sölur á Hreyfingarlista, með vsk (' + b.n_solur + ' sölur)', b.solur_mvsk)
      + l('Kreditfært, með vsk (' + b.n_kredit + ' nótur)', b.kredit_mvsk)
      + l('Nettó á Hreyfingarlista, með vsk', b.netto_mvsk, 'hg-alls')
      + l('− virðisaukaskattur', -b.vsk)
      + l('= Nettó án vsk', b.netto_an, 'hg-alls')
      + (b.ogild_kredit_an ? l('+ bakfærðar kreditnótur sem listinn dregur samt frá', b.ogild_kredit_an) : '')
      + (b.kredit_a_ogilda_an ? l('+ kreditnótur á sölur sem eru þegar bakfærðar (dregnar tvisvar frá)', b.kredit_a_ogilda_an) : '')
      + (b.annad_ar_an ? l('+ kreditnótur á sölur annars árs', b.annad_ar_an) : '')
      + (b.oskyrt ? l('Óskýrt', b.oskyrt) : '')
      + l('= Tekjur úr appinu án vsk', b.tekjur, 'hg-alls')
      + '</table><div style="margin-top:6px">' + (ok ? '<span class="hg-ok">✓ Stemmir</span> við Rekstrarskýrsluna upp á krónu (' + kr(app) + ' kr.).'
        : '<span class="hg-villa">✗ Munar ' + kr(sol.tekjur - app) + ' kr.</span> á hrátöflunni og Rekstrarskýrslunni. Láttu Claude vita.') + '</div></div>';
  }

  function bhTekjur(g) {
    const b = g.bh, A = 12;
    return '<div class="hg-kort"><div><span>Áunnið virði Brunahólfs ' + g.ar + ', með vsk</span><b>' + m(b.virdi[A]) + '</b><span>' + kr(b.virdi[A]) + ' kr. · tímar + göt</span></div>'
      + '<div><span>Rukkanlegir tímar</span><b>' + kr(b.klst[A]) + ' klst.</b><span>úr Tímaveru</span></div></div>'
      + mTafla(g, [
        { heiti: 'Rukkanlegir tímar (klst.)', a: b.klst, snid: (x) => String(x).replace('.', ',') },
        { heiti: 'Virði tíma', a: b.tima },
        { heiti: 'Landspítalinn · virði', a: b.lshV },
        { heiti: 'Heklureitur · virði', a: b.hekV },
        { heiti: 'Áunnið virði', a: b.virdi, kl: 'hg-alls' },
      ])
      + '<div class="hg-box">Sama tafla og Brunahólfs-hlutinn í Rekstrarskýrslunni: unnin vinna metin á taxta, með vsk. Útgefnir reikningar (Payday) eru í <b>Hrágögn → Reikningar</b>, tímarnir sjálfir í <a href="/#timaveragogn">Tímavera (hrágögn)</a> og VSK-grunnurinn í <b>VSK-árið</b>.</div>';
  }

  // ── HRÁGÖGN ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
  const TOFLUR = {
    slokkvitaeki: [['solur', 'Sölur úr appinu'], ['stolpi', 'Stólpi (eldra kerfið)'], ['teya', 'Teya posafærslur'], ['reikningar', 'Reikningar (Payday)'], ['banki', 'Bankafærslur']],
    brunaholf: [['reikningar', 'Reikningar (Payday)'], ['banki', 'Bankafærslur']],
  };
  // dálkar: [lykill, heiti, gerð]  gerð: kr | d (dagur) | tx (langur texti) | telst
  const DALKAR = {
    solur: [['num', 'Nr.'], ['dags', 'Dags.', 'd'], ['dags_tekna', 'Telst á dag', 'd'], ['vidskiptavinur', 'Viðskiptavinur', 'tx'], ['kt', 'Kt.'], ['tegund', 'Tegund'], ['greitt_med', 'Greitt með'],
      ['stada', 'Staða'], ['kredit_af', 'Kredit á'], ['an_vsk', 'Án vsk', 'kr'], ['vsk', 'Vsk', 'kr'], ['samtals', 'Með vsk', 'kr'], ['greitt', 'Greitt', 'd'], ['krafa_send', 'Krafa send', 'd'],
      ['pdf_url', 'Reikningur', 'skjol'], ['fylgiskjol', 'Fylgiskjal', 'skjol'], ['telst', 'Í tekjum', 'telst']],
    stolpi: [['reikn_nr', 'Nr.'], ['dags', 'Dags.', 'd'], ['nafn', 'Viðskiptavinur', 'tx'], ['kt', 'Kt.'], ['tegund', 'Tegund'], ['tegund_solu', 'Sölutegund'], ['samtals', 'Með vsk', 'kr'], ['an_vsk_aaetlad', 'Án vsk (áætlað)', 'kr'], ['stada', 'Staða'], ['greitt', 'Greitt', 'd']],
    teya: [['dags', 'Dags.', 'd'], ['timi', 'Kl.'], ['tegund', 'Tegund'], ['greidslumati', 'Kort'], ['posi', 'Posi'], ['upphaed', 'Upphæð', 'kr'], ['stada', 'Pörun'], ['parad_vid', 'Sala'], ['nota', 'Athugasemd', 'tx']],
    banki: [['dags', 'Bókað', 'd'], ['reikningur', 'Reikningur'], ['motadili', 'Mótaðili', 'tx'], ['kt', 'Kt.'], ['skyring', 'Skýring', 'tx'], ['tilvisun', 'Tilvísun'], ['upphaed', 'Upphæð', 'kr'], ['stada', 'Staða reiknings', 'kr']],
    reikningar: [['tilvisun', 'Tilvísun'], ['dags', 'Útgefinn', 'd'], ['gjalddagi', 'Gjalddagi', 'd'], ['vidskiptavinur', 'Viðskiptavinur', 'tx'], ['kt', 'Kt.'], ['an_vsk', 'Án vsk', 'kr'], ['samtals', 'Með vsk', 'kr'], ['stada', 'Staða'], ['greitt', 'Greitt', 'd'], ['uppruni', 'Uppruni'],
      ['pdf_url', 'Reikningur', 'skjol'], ['fylgiskjol', 'Fylgiskjal', 'skjol'], ['telst', 'Í tekjum', 'telst']],
  };
  const SUMMA = { solur: 'an_vsk', stolpi: 'an_vsk_aaetlad', teya: 'upphaed', banki: 'upphaed', reikningar: 'an_vsk' };
  const HAFA_TELST = { solur: 1, reikningar: 1 };
  let gogn = null;

  async function synaHragogn() {
    const tafla = s.tafla[felag];
    hledst('Sæki ' + (TOFLUR[felag].find((t) => t[0] === tafla) || [, ''])[1].toLowerCase() + ' ' + s.ar + '…');
    try { gogn = await hg(tafla, s.ar, (tafla === 'banki' || tafla === 'reikningar') ? felag : ''); } catch (e) { return villa(e); }
    if (ham !== 'hragogn') return;
    teiknaHragogn();
  }
  const dagsRadar = (r) => r.dags_tekna && r.telst ? r.dags_tekna : r.dags;
  function sigtad() {
    const q = s.leit.trim().toLowerCase(), tafla = s.tafla[felag];
    return (gogn.radir || []).filter((r) => {
      if (s.man && String(dagsRadar(r) || '').slice(5, 7) !== s.man) return false;
      if (HAFA_TELST[tafla] && s.sia === 'ja' && !r.telst) return false;
      if (HAFA_TELST[tafla] && s.sia === 'nei' && r.telst) return false;
      if (s.teg && (tafla === 'solur' || tafla === 'stolpi') && tegundAf(tafla === 'solur' ? r.tegund : r.tegund_solu) !== s.teg) return false;
      if (tafla === 'teya' && s.sia === 'oparad' && r.stada !== 'Óparað') return false;
      if (tafla === 'banki' && s.sia === 'inn' && !(r.upphaed > 0)) return false;
      if (tafla === 'banki' && s.sia === 'ut' && !(r.upphaed < 0)) return false;
      return !q || JSON.stringify(r).toLowerCase().indexOf(q) >= 0;
    });
  }
  function teiknaHragogn() {
    const tafla = s.tafla[felag], D = DALKAR[tafla], radir = sigtad(), sk = SUMMA[tafla];
    const aTelst = HAFA_TELST[tafla] && s.sia !== 'nei';
    const sum = Math.round(radir.reduce((a, r) => a + (aTelst && !r.telst ? 0 : (r[sk] || 0)), 0));
    const siur = HAFA_TELST[tafla] ? [['allt', 'Allar raðir'], ['ja', 'Telst í tekjum'], ['nei', 'Telst ekki (með ástæðu)']]
      : tafla === 'teya' ? [['allt', 'Allar færslur'], ['oparad', 'Óparaðar']] : tafla === 'banki' ? [['allt', 'Allar færslur'], ['inn', 'Inn'], ['ut', 'Út']] : [['allt', 'Allar raðir']];
    if (!siur.some((x) => x[0] === s.sia)) s.sia = 'allt';
    const valTafla = '<div class="rg-controls" role="tablist" aria-label="Tafla" style="margin:6px 0">' + TOFLUR[felag].map((t) => '<button class="rg-tool' + (t[0] === tafla ? ' bk-virkt' : '') + '" role="tab" aria-selected="' + (t[0] === tafla) + '" data-hg-tafla="' + t[0] + '">' + t[1] + '</button>').join('') + (felag === 'brunaholf' ? '<a class="rg-tool" href="/#timaveragogn">Tímavera (hrágögn) →</a>' : '') + '</div>';
    const stik = '<div class="hg-stik">' + arVal()
      + '<label>Mánuður <select id="hg-man"><option value="">Allt árið</option>' + MANL.map((n, i) => { const v = String(i + 1).padStart(2, '0'); return '<option value="' + v + '"' + (s.man === v ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></label>'
      + (siur.length > 1 ? '<label>Sýna <select id="hg-sia">' + siur.map((x) => '<option value="' + x[0] + '"' + (s.sia === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label>' : '')
      + (tafla === 'solur' || tafla === 'stolpi' ? '<label>Tegund <select id="hg-teg"><option value="">Allar</option>' + TEG.map((x) => '<option value="' + x[0] + '"' + (s.teg === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label>' : '')
      + '<input id="hg-leit" type="search" placeholder="Leita (nafn, kt, nr, upphæð)" value="' + esc(s.leit) + '" style="flex:1 1 200px">'
      + '<button class="rg-tool" data-hg="csv">⬇ Excel (CSV)</button></div>';
    const skyr = tafla === 'solur' ? 'Hver sala í appinu sem var stofnuð á árinu eða leiðréttir sölu ársins. „Í tekjum“ fylgir reglu Rekstrarskýrslunnar; summan er aðeins af raðum sem teljast.'
      : tafla === 'stolpi' ? 'Sölureikningar úr Stólpa. Upphæð án vsk er áætluð (÷ 1,24). Appið tók við 04.05.2026; Rekstrarskýrslan telur alla Stólpareikninga ársins.'
      : tafla === 'teya' ? 'Hver færsla í posanum. Þetta eru GREIÐSLUR, ekki tekjur: kortasalan sjálf er í „Sölur úr appinu“. Endurgreiðslur eru með mínus. Færslur fyrir 04.05.2026 eru frá fyrri rekstri.'
      : tafla === 'banki' ? 'Allar færslur á bankareikningum og kortum félagsins eins og þær komu af yfirlitinu. Innborganir eru greiðslur (kröfur, Teya-uppgjör, millifærslur), ekki tekjur.'
      : tafla === 'reikningar' && felag === 'slokkvitaeki' ? 'Sölureikningar Slökkvitækja úr Payday-speglinum payday_invoices_slokk. Speglinum er ekki treyst einum; tekjur félagsins eru í „Sölur úr appinu“.'
      : 'Sölureikningar Brunahólfs. Aðeins Payday-reikningar teljast; afrit krafna úr Landsbankanum eru sömu reikningar og teljast ekki aftur.';
    const synilegar = radir.slice(0, s.synd);
    const oruggSlod = (u) => { const s = String(u || ''); return /^(https?:\/\/|\/)/.test(s) ? s : ''; };
    const hlekkur = (url, texti) => { const s = oruggSlod(url); return s ? '<a href="' + esc(s) + '" target="_blank" rel="noopener">' + esc(texti) + '</a>' : ''; };
    const reitur = (r, d) => {
      const v = r[d[0]];
      if (d[2] === 'kr') return '<td>' + (v == null || v === '' ? '' : kr(v)) + '</td>';
      if (d[2] === 'd') return '<td>' + dagur(v) + '</td>';
      if (d[2] === 'telst') return '<td class="hg-tx">' + (r.telst ? '<span class="hg-merki hg-ja">Já</span>' : '<span class="hg-merki hg-neim">Nei</span> ' + esc(r.astaeda)) + '</td>';
      if (d[2] === 'tx') return '<td class="hg-tx">' + esc(v) + '</td>';
      if (d[2] === 'skjol') {
        if (d[0] === 'pdf_url') return '<td class="hg-skjol">' + (hlekkur(v, 'PDF') || '—') + '</td>';
        const listi = Array.isArray(v) ? v : [];
        return '<td class="hg-skjol">' + (listi.map((x) => hlekkur(x && x.url, (x && x.nafn) || 'Fylgiskjal')).filter(Boolean).join(' ') || '—') + '</td>';
      }
      return '<td class="hg-v">' + esc(v === true ? 'já' : v === false ? '' : v) + '</td>';
    };
    const kl = (r) => (HAFA_TELST[tafla] && !r.telst) || (tafla === 'teya' && r.fyrir_yfirtoku) ? ' class="hg-nei"' : '';
    const summuLina = '<tr class="hg-alls">' + D.map((d, i) => i === 0 ? '<td class="hg-v">Samtals (' + radir.length + ')</td>' : d[0] === sk ? '<td>' + kr(sum) + '</td>' : '<td></td>').join('') + '</tr>';
    ramma(valTafla + stik + '<div style="font-size:13px;color:#555;margin:4px 0 8px">' + skyr + '</div>'
      + '<div class="hg-kort"><div><span>Raðir</span><b>' + radir.length + '</b><span>af ' + (gogn.radir || []).length + ' á árinu</span></div><div><span>' + (aTelst ? 'Summa sem telst í tekjum' : HAFA_TELST[tafla] ? 'Summa raða sem teljast ekki' : 'Summa') + '</span><b>' + kr(sum) + ' kr.</b><span>' + (D.find((d) => d[0] === sk) || [, ''])[1] + '</span></div></div>'
      + '<div class="hg-skrun" style="max-height:70vh"><table class="hg-t"><thead><tr>' + D.map((d) => '<th scope="col">' + d[1] + '</th>').join('') + '</tr></thead><tbody>'
      + summuLina + synilegar.map((r) => '<tr' + kl(r) + '>' + D.map((d) => reitur(r, d)).join('') + '</tr>').join('') + '</tbody></table></div>'
      + (radir.length > s.synd ? '<button class="rg-tool" data-hg="fleiri" style="margin-top:8px">Sýna fleiri (' + (radir.length - s.synd) + ' eftir)</button>' : ''));
  }

  function csv() {
    const tafla = s.tafla[felag], D = DALKAR[tafla], radir = sigtad();
    const reitur = (v) => { const t = v == null ? '' : typeof v === 'boolean' ? (v ? 'já' : 'nei') : String(v); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const skjalTexti = (d, r) => d[0] === 'pdf_url' ? (r.pdf_url ? 'Já' : 'Nei') : ((r.fylgiskjol || []).map((x) => x && x.nafn).filter(Boolean).join(', ') || 'Nei');
    const dalkar = D.concat(HAFA_TELST[tafla] ? [['astaeda', 'Ástæða']] : []);
    const linur = [dalkar.map((d) => d[1]).join(';')].concat(radir.map((r) => dalkar.map((d) => reitur(d[2] === 'telst' ? r.telst : d[2] === 'skjol' ? skjalTexti(d, r) : r[d[0]])).join(';')));
    const blob = new Blob(['\ufeff' + linur.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = (felag === 'brunaholf' ? 'brunaholf' : 'slokkvitaeki') + '_' + tafla + '_' + s.ar + (s.man ? '-' + s.man : '') + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ── atburðir ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
  function tengja() {
    if (view._hgTengt) return; view._hgTengt = true;
    view.addEventListener('click', (e) => {
      if (!view.querySelector('#bk-hg')) return;
      const t = e.target.closest('[data-hg],[data-hg-tafla],[data-hg-teg]'); if (!t) return;
      if (t.dataset.hgTeg != null) { s.teg = t.dataset.hgTeg; return synaTekjur(); }
      if (t.dataset.hgTafla) { s.tafla[felag] = t.dataset.hgTafla; s.sia = 'allt'; s.synd = 300; return synaHragogn(); }
      const k = t.dataset.hg;
      if (k === 'leit' || (k === 'aftur' && ham === 'leit')) return synaLeit();
      if (k === 'aftur') return ham === 'tekjur' ? synaTekjur() : synaHragogn();
      if (k === 'csv') return csv();
      if (k === 'tegund-hragogn') { s.tafla[felag] = 'solur'; s.sia = 'ja'; const sv = view.querySelector('[data-syn="hragogn"]'); if (sv) sv.click(); return; }
      if (k === 'fleiri') { s.synd += 500; return teiknaHragogn(); }
      if (k === 'hragogn' && window.bokFelag) { const sv = view.querySelector('[data-syn="hragogn"]'); if (sv) sv.click(); }
    });
    view.addEventListener('change', (e) => {
      if (!view.querySelector('#bk-hg')) return;
      if (e.target.id === 'hg-ar') { s.ar = +e.target.value; s.synd = 300; return ham === 'tekjur' ? synaTekjur() : synaHragogn(); }
      if (e.target.id === 'hg-man') { s.man = e.target.value; s.synd = 300; return teiknaHragogn(); }
      if (e.target.id === 'hg-teg') { s.teg = e.target.value; s.synd = 300; return teiknaHragogn(); }
      if (e.target.id === 'hg-sia') { s.sia = e.target.value; s.synd = 300; return teiknaHragogn(); }
    });
    let bid = 0;
    view.addEventListener('input', (e) => {
      if (e.target.id !== 'hg-leit' || !view.querySelector('#bk-hg')) return;
      s.leit = e.target.value; clearTimeout(bid);
      bid = setTimeout(() => { const pos = e.target.selectionStart; teiknaHragogn(); const i = view.querySelector('#hg-leit'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (_) {} } }, 250);
    });
  }

  window.bokHragogn = {
    ar(y) { if (y === nuAr || y === nuAr-1) s.ar = y; },
    tekjur(v, h, f) {
      view = v; hausar = h; felag = f; stilar(); tengja();
      return location.pathname.endsWith('/heimdall/vinnsla.html') && new URLSearchParams(location.search).get('summary') === '1' ? synaTekjur() : synaLeit();
    },
    hragogn(v, h, f) { view = v; hausar = h; felag = f; ham = 'hragogn'; stilar(); tengja(); return synaHragogn(); },
    hreinsa() { s.rs = {}; s.hg = {}; },
  };
})();
