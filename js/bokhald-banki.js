// bokhald-banki.js — sýnin „Banki“ í Bókhaldsflipanum (03.12.2026, Agnar: „þegar ég set bankayfirlitið inn þyrfti að
// koma checkmerki við hverja tölu hvort það sé skjal tengt, og ég geti séð það í preview glugga til hliðar“).
// Gögn: /api/bok-banki (aðeins stjórnandi). Skjalið til hliðar kemur úr /api/bok-faerslur?id=.
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kr = (n) => { const x = Math.round(n || 0); return (x < 0 ? '−' : '') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const dagur = (d) => (d ? String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(0, 4) : '—');
  const FELOG = [['brunaholf', 'Brunahólf'], ['slokkvitaeki', 'Brunahólf Slökkvitæki']];
  const MAN = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  const MERKI = { parad: ['✓', 'Skjal tengt', '#2f6b1f'], tillaga: ['?', 'Tillaga, óstaðfest', '#8f6a1c'], vantar: ['✗', 'Vantar skjal', '#a32d2d'], skyring: ['!', 'Þarf skýringu eða yfirlit', '#6d3f8c'], tharf_ekki: ['–', 'Þarf ekki reikning', '#888'] };
  const s = { ar: new Date().getFullYear(), gogn: null, felag: 'brunaholf', reikningur: '', man: '', syna: 'vantar', leit: '', valin: null, skjal: null, bod: '', innflbod: '' };
  let view = null, hausar = '';

  async function api(url, body) {
    const r = await fetch(url, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
    return j;
  }
  async function saekja() { s.gogn = await api('/api/bok-banki?ar=' + s.ar); }

  function grunnur() { return ((s.gogn && s.gogn.faerslur) || []).filter((f) => f.felag === s.felag && iVali(f) && (!s.man || f.bokunardagur.slice(5, 7) === s.man)); }
  function sia() {
    const q = s.leit.trim().toLowerCase();
    return grunnur().filter((f) => {
      if (['vantar', 'tillaga', 'parad', 'skyring'].includes(s.syna) && f.stada_skjals !== s.syna) return false;
      if (s.syna === 'ut' && f.upphaed >= 0) return false;
      if (s.syna === 'inn' && f.upphaed <= 0) return false;
      return !q || [f.motadili, f.motadili_kt, f.skyring, f.skyring_greidslu, f.nota, heitiReikn(f.reikningur), String(Math.abs(f.upphaed)), kr(Math.abs(f.upphaed))].join(' ').toLowerCase().indexOf(q) >= 0;
    }).sort((a, b) => b.bokunardagur.localeCompare(a.bokunardagur) || b.id - a.id);
  }

  const reikningarFelags = () => ((s.gogn && s.gogn.reikningar) || []).filter((r) => r.felag === s.felag && s.gogn.faerslur.some((f) => f.reikningur === r.numer));
  const erKort = (numer) => /^Kort /.test(numer || '');
  const iVali = (f) => !s.reikningur || (s.reikningur === 'BANKI' ? !erKort(f.reikningur) : s.reikningur === 'KORT' ? erKort(f.reikningur) : f.reikningur === s.reikningur);
  const heitiReikn = (numer) => { const r = ((s.gogn && s.gogn.reikningar) || []).find((x) => x.numer === numer); return (r && r.heiti) || numer; };
  /* Eitt spjald á hvern bankareikning (Agnar 03.12.2026: „skipt milli bankareikninga“). Staðan er sú sem bankinn skráði á
   * síðustu færslu tímabilsins; færslurnar koma elstu fyrst úr fallinu. */
  function teiknaReikninga() {
    const host = view.querySelector('#bk-bk-reikningar'); if (!host || !s.gogn) return;
    const listi = reikningarFelags();
    const tolur = listi.map((r) => {
      const allar = s.gogn.faerslur.filter((f) => f.felag === s.felag && f.reikningur === r.numer);
      const sidasta = allar.filter((f) => !s.man || f.bokunardagur.slice(5, 7) <= s.man).pop();
      const timabil = allar.filter((f) => !s.man || f.bokunardagur.slice(5, 7) === s.man);
      const kaup = -timabil.filter((f) => f.upphaed < 0 && f.tegund !== 'kort_bakfaert').reduce((a, f) => a + f.upphaed, 0);
      return { numer: r.numer, heiti: r.heiti, kort: erKort(r.numer), sidasta, kaup, n: timabil.length, vantar: timabil.filter((f) => f.stada_skjals === 'vantar').length };
    });
    const spjald = (v, titill, stada, undir) => '<button class="rg-tool" data-bk-reikn="' + esc(v) + '" aria-pressed="' + (s.reikningur === v) + '" style="display:block;flex:0 0 auto;text-align:left;padding:8px 12px;line-height:1.4;min-width:176px'
      + (s.reikningur === v ? ';outline:2px solid var(--gold-deep,#8f6a1c);background:rgba(143,106,28,.10)' : '') + '"><span style="display:block;font-weight:700">' + titill + '</span><span style="display:block;font-size:16px;font-variant-numeric:tabular-nums">' + stada + '</span><span style="display:block;font-size:11.5px;color:var(--muted)">' + undir + '</span></button>';
    const samtals = (l, k) => l.reduce((a, t) => a + t[k], 0);
    const undir = (l) => samtals(l, 'n') + ' færslur · ' + samtals(l, 'vantar') + ' vantar skjal';
    const hopur = (heiti, spjold) => '<div role="group" aria-label="' + heiti + '" style="margin-bottom:8px"><div class="rg-sub" style="font-weight:600;margin-bottom:3px">' + heiti + '</div><div class="bk-bk-rod" style="display:flex;gap:8px;overflow-x:auto;padding:3px">' + spjold + '</div></div>';
    const bankar = tolur.filter((t) => !t.kort), kort = tolur.filter((t) => t.kort);
    const stadaAlls = bankar.reduce((a, t) => a + (t.sidasta ? t.sidasta.stada : 0), 0);
    host.innerHTML = !listi.length ? '' : (bankar.length ? hopur('Reikningar', (kort.length ? spjald('', 'Allt saman', undir(tolur).split(' · ')[1], samtals(tolur, 'n') + ' færslur, reikningar og kort') : '')
      + (bankar.length > 1 ? spjald(kort.length ? 'BANKI' : '', 'Allir reikningar', kr(stadaAlls) + ' kr.', undir(bankar)) : '')
      + bankar.map((t) => spjald(t.numer, esc(t.heiti || t.numer), t.sidasta ? kr(t.sidasta.stada) + ' kr.' : '—', (t.sidasta ? 'staða ' + dagur(t.sidasta.bokunardagur) + ' · ' : '') + undir([t]))).join('')) : '')
      + (kort.length ? hopur('Kreditkort', (kort.length > 1 ? spjald('KORT', 'Öll kort', 'kaup ' + kr(samtals(kort, 'kaup')) + ' kr.', undir(kort)) : '')
        + kort.map((t) => spjald(t.numer, esc(t.heiti || t.numer), 'kaup ' + kr(t.kaup) + ' kr.', (t.sidasta ? 'til ' + dagur(t.sidasta.bokunardagur) + ' · ' : '') + undir([t]))).join('')) : '');
    // Valda spjaldið á að sjást þótt röðin sé skrunuð.
    host.querySelectorAll('.bk-bk-rod').forEach((r) => { const v = r.querySelector('[aria-pressed="true"]'); if (v) r.scrollLeft = v.offsetLeft - r.offsetLeft - 3; });
    const meta = view.querySelector('#bk-meta');
    if (meta) meta.textContent = !listi.length ? 'Ekkert yfirlit lesið inn enn' : s.reikningur === 'BANKI' ? 'Bankareikningarnir saman' : s.reikningur === 'KORT' ? 'Öll kreditkortin saman' : s.reikningur ? heitiReikn(s.reikningur) : bankar.length + ' reikningar og ' + kort.length + ' kort';
  }
  function veljaReikning(numer) {
    s.reikningur = numer;
    const f = s.valin && s.gogn.faerslur.find((x) => x.id === s.valin);
    if (f && !iVali(f)) { s.valin = null; s.skjal = null; }
    allt();
  }

  function teiknaYfirlit() {
    const host = view.querySelector('#bk-bk-yfirlit'); if (!host) return;
    const g = grunnur(), t = {};
    g.forEach((f) => { const x = t[f.stada_skjals] || (t[f.stada_skjals] = { n: 0, kr: 0 }); x.n++; x.kr += f.upphaed < 0 ? -f.upphaed : 0; });
    // „Á að hafa skjal“ = parað + tillaga + vantar; hlutfallið segir hve langt bókhaldið er komið.
    const alls = ['parad', 'tillaga', 'vantar'].reduce((a, k) => a + (t[k] ? t[k].kr : 0), 0);
    const still = (v) => 'class="rg-tool" style="text-align:left;padding:8px 12px;line-height:1.5' + (s.syna === v ? ';outline:2px solid var(--gold-deep,#8f6a1c)' : '') + '"';
    const kassi = (k) => '<button ' + still(k) + ' data-bk-syna="' + k + '" aria-pressed="' + (s.syna === k) + '"><span style="color:' + MERKI[k][2] + ';font-weight:700">' + MERKI[k][0] + '</span> ' + MERKI[k][1]
      + '<br><b>' + (t[k] ? t[k].n : 0) + '</b> færslur' + (k === 'tharf_ekki' ? '' : ' · ' + kr(t[k] ? t[k].kr : 0) + ' kr.') + '</button>';
    host.innerHTML = g.length ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' + kassi('vantar') + kassi('skyring') + kassi('tillaga') + kassi('parad')
      + '<button ' + still('allt') + ' data-bk-syna="allt">Allar færslur<br><b>' + g.length + '</b>' + (alls ? ' · skjal fyrir ' + Math.round(100 * (t.parad ? t.parad.kr : 0) / alls) + ' % útgjalda' : '') + '</button></div>' : '';
  }

  function teiknaLista() {
    const host = view.querySelector('#bk-bk-listi'); if (!host || !s.gogn) return;
    const rad = sia(), sk = s.gogn.skjol || {};
    const blandad = !s.reikningur || s.reikningur === 'BANKI' || s.reikningur === 'KORT';
    const kvittun = (f) => (f.kvittun_i_banka && !f.por ? ' <span class="bk-m" title="Landsbankinn skráir viðhengi á færsluna">kvittun í netbanka</span>' : '');
    const stutt = (f) => (f.por ? f.por.skjol.map((id) => { const k = sk[id]; return k ? (k.seljandi || '') + (k.reikningsnr ? ' ' + k.reikningsnr : '') : 'skjal ' + id; }).join(' + ') : (f.stada_skjals === 'tharf_ekki' || f.stada_skjals === 'skyring' ? s.gogn.tegundir[f.tegund] || '' : ''));
    host.innerHTML = !s.gogn.faerslur.some((f) => f.felag === s.felag) ? '<div class="bk-tomt">Ekkert bankayfirlit hefur verið lesið inn fyrir þetta félag. Notaðu „Lesa inn yfirlit“ hér að ofan.</div>'
      : !rad.length ? '<div class="bk-tomt">Engar færslur passa við valið.</div>'
        : '<table class="bk-ar bk-fs bk-xl"><thead><tr><th scope="col">Hak</th><th scope="col">Dags.</th>' + (blandad ? '<th scope="col">Reikn. / kort</th>' : '') + '<th scope="col">Mótaðili</th><th scope="col">Skýring</th><th scope="col">Upphæð</th><th scope="col">Fylgiskjal / skýring</th></tr></thead><tbody>'
          + rad.slice(0, 700).map((f) => { const m = MERKI[f.stada_skjals]; return '<tr class="bk-smell' + (s.valin === f.id ? ' bk-valrod' : '') + '" data-tx="' + f.id + '" tabindex="0">'
            + '<th scope="row" title="' + m[1] + '" aria-label="' + m[1] + '" style="color:' + m[2] + ';font-weight:700;font-size:15px;text-align:center">' + m[0] + '</th><td class="bk-vinstri">' + dagur(f.bokunardagur) + '</td>'
            + (blandad ? '<td class="bk-vinstri">' + esc(erKort(f.reikningur) ? heitiReikn(f.reikningur).replace(/^Kort /, '') : f.reikningur.slice(5)) + '</td>' : '') + '<td class="bk-vinstri">' + esc(f.motadili || '—') + '</td><td class="bk-vinstri">' + esc(f.skyring || '') + (f.skyring_greidslu ? ' · ' + esc(f.skyring_greidslu) : '') + '</td>'
            + '<td' + (f.upphaed < 0 ? ' class="bk-neg"' : '') + '>' + kr(f.upphaed) + '</td><td class="bk-vinstri bk-lysing">' + esc(stutt(f)) + kvittun(f) + (f.nota ? ' <span class="bk-m">' + esc(f.nota) + '</span>' : '') + '</td></tr>'; }).join('')
          + '</tbody><tfoot><tr class="bk-adal"><th></th><th scope="row" colspan="' + (blandad ? 4 : 3) + '" style="text-align:left">' + rad.length + ' færslur' + (rad.length > 700 ? ' (700 fyrstu sýndar)' : '') + '</th><td>' + kr(rad.reduce((a, f) => a + f.upphaed, 0)) + '</td><td></td></tr></tfoot></table>';
  }

  /* Skjöl sem koma til greina fyrir færsluna: sami aðili eða svipuð upphæð, nálægt í tíma, og ekki þegar tengd. */
  function kandidatar(f, q) {
    const allir = Object.values(s.gogn.skjol || {}), mark = Math.abs(f.upphaed), t = (q || '').trim().toLowerCase();
    const bil = (k) => (k.dags ? Math.abs(Date.parse(f.bokunardagur) - Date.parse(k.dags)) / 86400000 : 999);
    const erl = f.mynt ? Math.abs(f.erlend_upphaed) : null;
    return allir.filter((k) => !k.tx).map((k) => {
      if (t) return [k.seljandi, k.reikningsnr, k.samantekt, k.tilvisun, String(Math.round(k.upphaed))].join(' ').toLowerCase().indexOf(t) >= 0 ? { k, stig: 1000 - bil(k) } : null;
      const sama = erl != null && k.gjaldmidill === f.mynt;
      const kt = f.motadili_kt && k.seljandi_kt === f.motadili_kt, munur = sama ? Math.abs(k.upphaed - erl) : (k.gjaldmidill || 'ISK') === 'ISK' ? Math.abs(Math.round(k.upphaed) - mark) : 1e9;
      if (!kt && !(munur <= Math.max(sama ? 1 : 2, mark * (sama ? 0 : 0.01)) && bil(k) <= 60)) return null;
      return { k, stig: (kt ? 500 : 0) + (munur <= 1 ? 300 : 0) - bil(k) - Math.min(munur / 1000, 100) };
    }).filter(Boolean).sort((a, b) => b.stig - a.stig).slice(0, 12).map((x) => x.k);
  }
  // 08.12.2026 (Agnar: „gera skipulagninguna á lestrinum fallegri og skýrari sett upp"): var ein grá runa
  // (seljandi+nr <br> dags · upphæð · samantekt <br> Vegna). Núna skýrar línur: nafn+nr | takkar efst,
  // svo dags · upphæð, lýsingin sér, og „Vegna" sem afmörkuð ræma.
  const skjalLina = (k, takkar) => {
    const upph = (k.gjaldmidill || 'ISK') === 'ISK' ? kr(k.upphaed) + ' kr.' : String(k.upphaed).replace('.', ',') + ' ' + esc(k.gjaldmidill);
    return '<div class="bk-slina">'
      + '<div class="bk-slina-h"><div class="bk-slina-t"><b>' + esc(k.seljandi || '—') + '</b>' + (k.reikningsnr ? '<span class="bk-slina-nr">' + esc(k.reikningsnr) + '</span>' : '') + '</div>'
      + '<div class="bk-slina-tk">' + takkar + '</div></div>'
      + '<div class="bk-slina-meta"><span class="bk-slina-dags">' + dagur(k.dags) + '</span><span class="bk-slina-upph">' + upph + '</span>'
      + (k.felag && k.felag !== s.felag ? '<span class="bk-slina-flag">skráð á hitt félagið</span>' : '') + '</div>'
      + (k.samantekt ? '<div class="bk-slina-lys">' + esc(k.samantekt) + '</div>' : '')
      + (k.tilvisun ? '<div class="bk-slina-vegna"><b>Vegna</b>' + esc(k.tilvisun) + '</div>' : '')
      + '</div>';
  };

  function teiknaSpjald() {
    const host = view.querySelector('#bk-bk-spjald'), grind = view.querySelector('#bk-bk-grind'); if (!host || !s.gogn) return;
    const f = s.valin && s.gogn.faerslur.find((x) => x.id === s.valin);
    host.style.display = f ? '' : 'none'; grind.classList.toggle('bk-ein', !f);
    if (window.bkHausTopp) window.bkHausTopp();
    if (!f) { host.innerHTML = ''; return; }
    const lina = (h, v) => (v ? '<div class="bk-k"><span>' + h + '</span><span>' + esc(v) + '</span></div>' : '');
    const sk = s.gogn.skjol || {}, tengd = f.por ? f.por.skjol.map((id) => sk[id]).filter(Boolean) : [];
    const sj = s.skjal;
    host.innerHTML = '<div class="bk-sp"><div class="bk-haus"><div class="bk-haus-t">' + esc(f.motadili || f.skyring || 'Færsla') + ' · ' + kr(f.upphaed) + ' kr.</div><div class="bk-haus-k"><button class="rg-tool bk-x" data-bk="loka" title="Loka forskoðun" aria-label="Loka forskoðun">✕</button></div></div>'
      + tengd.filter((k) => k.tilvisun).map((k) => '<div class="bk-vegna"><b>Vegna:</b>' + esc(k.tilvisun) + (tengd.length > 1 ? ' <span class="rg-sub">' + esc(k.reikningsnr || '') + '</span>' : '') + '</div>').join('')
      + lina(erKort(f.reikningur) ? 'Dagsetning' : 'Bókunardagur', dagur(f.bokunardagur)) + lina(erKort(f.reikningur) ? 'Kort' : 'Reikningur', heitiReikn(f.reikningur)) + lina('Kennitala', f.motadili_kt) + lina('Skýring', f.skyring) + lina('Skýring greiðslu', f.skyring_greidslu) + lina(erKort(f.reikningur) ? 'Færsluauðkenni' : 'Tilvísunarnr.', f.tilvisunarnr) + lina('Tegund', f.sertexti || s.gogn.tegundir[f.tegund]) + lina('Kvittun', f.kvittun_i_banka ? 'Landsbankinn skráir viðhengi á færsluna í netbankanum' : '')
      + (f.por ? '<div class="bk-h2">' + (f.por.hvernig === 'tillaga' ? 'Tillaga (óstaðfest)' : 'Tengd fylgiskjöl') + '</div><div class="rg-sub">' + esc(f.por.rok) + '</div>'
        + tengd.map((k) => skjalLina(k, '<button class="rg-tool" data-bk="skoda" data-id="' + k.id + '">Skoða</button> '
          + (f.por.hvernig === 'stadfest' ? '' : '<button class="rg-tool" data-bk="tengja" data-id="' + k.id + '">Staðfesta</button> ') + '<button class="rg-tool" data-bk="hafna" data-id="' + k.id + '">Ekki rétt</button>')).join('') : '')
      + (sj ? (sj.villa ? '<div class="bk-bod bk-villa">' + esc(sj.villa) + '</div>' : sj.url ? '<div style="text-align:right;margin-top:6px"><a class="rg-tool" href="' + esc(sj.url) + '" target="_blank" rel="noopener">Opna skjal</a></div>'
        + (/^image\//.test((sj.faersla && sj.faersla.mime) || '') ? '<img class="bk-mynd" style="max-width:100%" src="' + esc(sj.url) + '" alt="Fylgiskjal">' : '<iframe class="bk-pdf" src="' + esc(sj.url) + '#toolbar=0&view=FitH" title="Fylgiskjal"></iframe>') : '<div class="bk-tomt">Frumskjalið fannst ekki í geymslunni.</div>') : '')
      + '<div id="bk-bk-drop" style="border:1px dashed var(--line,var(--border));border-radius:8px;padding:10px;margin-top:10px;text-align:center"><button class="rg-tool" data-bk="nyskjal" style="min-height:44px">Setja nýtt skjal á færsluna</button>'
      + '<div class="rg-sub" style="margin-top:4px">PDF eða mynd: velja, taka mynd, draga hingað eða líma (Ctrl+V)</div><input type="file" id="bk-bk-nyskjal" accept="application/pdf,image/jpeg,image/png,image/webp" style="display:none"></div>'
      + '<details' + (f.por || f.stada_skjals === 'tharf_ekki' ? '' : ' open') + '><summary class="bk-h2" style="cursor:pointer">Tengja annað skjal</summary>'
      + '<input type="search" id="bk-bk-skjalaleit" placeholder="Leita í ótengdum skjölum: seljandi, númer, upphæð" aria-label="Leita að fylgiskjali" class="bk-val2" style="width:100%;box-sizing:border-box;margin:6px 0">'
      + '<div id="bk-bk-kand"></div></details>'
      + '<label for="bk-bk-nota" style="display:block;margin-top:8px">Athugasemd</label><textarea id="bk-bk-nota" style="width:100%;box-sizing:border-box">' + esc(f.nota || '') + '</textarea>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' + (f.handvirk_merking === 'tharf_ekki' ? '<button class="rg-tool" data-bk="merkja" data-m="">Hætta við „þarf ekki“</button>' : f.stada_skjals === 'tharf_ekki' ? '<button class="rg-tool" data-bk="merkja" data-m="vantar">Á að hafa reikning</button>' : '<button class="rg-tool" data-bk="merkja" data-m="tharf_ekki">' + (f.stada_skjals === 'skyring' ? 'Skýrt, þarf ekki reikning' : 'Þarf ekki reikning') + '</button>')
      + '<button class="rg-tool" data-bk="nota">Vista athugasemd</button></div><div class="bk-bod">' + s.bod + '</div></div>';
    teiknaKand('');
  }
  function teiknaKand(q) {
    const host = view.querySelector('#bk-bk-kand'); if (!host) return;
    const f = s.gogn.faerslur.find((x) => x.id === s.valin); if (!f) return;
    const k = kandidatar(f, q);
    host.innerHTML = k.length ? k.map((x) => skjalLina(x, '<button class="rg-tool" data-bk="skoda" data-id="' + x.id + '">Skoða</button> <button class="rg-tool" data-bk="tengja" data-id="' + x.id + '">Tengja</button>')).join('')
      : '<div class="bk-tomt">' + (q ? 'Ekkert ótengt skjal passar við leitina.' : 'Ekkert líklegt skjal fannst. Leitaðu að ofan.') + '</div>';
  }
  async function skoda(id) {
    const tx = s.valin; let sj;
    try { sj = await api('/api/bok-faerslur?id=' + id); } catch (e) { sj = { villa: e.message }; }
    if (s.valin !== tx) return;
    s.skjal = sj; teiknaSpjald();
  }
  async function velja(id) {
    s.valin = id; s.skjal = null; s.bod = ''; teiknaLista(); teiknaSpjald();
    // Á síma stendur spjaldið undir listanum; án þessa sæist ekki að neitt hefði gerst.
    if (window.innerWidth <= 900) { const sp = view.querySelector('#bk-bk-spjald'); if (sp) sp.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    const f = s.gogn.faerslur.find((x) => x.id === id);
    if (f && f.por) await skoda(f.por.skjol[0]);
  }
  function allt() { teiknaReikninga(); teiknaYfirlit(); teiknaLista(); teiknaSpjald(); }

  let hledur = false;
  /* Nýtt skjal beint á valda færslu: skráin fer beint í geymsluna, tengist strax og er lesin á eftir. */
  async function setjaSkjal(skra) {
    const tx = s.valin; if (!tx || !skra || hledur) return;
    const segja = (h) => { if (s.valin !== tx) return; s.bod = h; const b = view.querySelector('#bk-bk-spjald .bk-bod:last-child'); if (b) b.innerHTML = h; };
    const ext = ({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[skra.type];
    if (!ext) return segja('<span class="bk-villa">Aðeins PDF, jpg, png eða webp.</span>');
    if (skra.size > 15e6) return segja('<span class="bk-villa">Skráin er stærri en 15 MB.</span>');
    hledur = true;
    try {
      segja('Hleð upp …');
      const u = await api('/api/bok-banki', { action: 'skjal_slod', tx, ext });
      const r = await fetch(u.uploadUrl, { method: 'PUT', headers: { 'content-type': u.mime }, body: skra });
      if (!r.ok) throw new Error('Upphleðsla mistókst (' + r.status + ')');
      const j = await api('/api/bok-banki', { action: 'skjal_skra', tx, path: u.path, nafn: skra.name || 'mynd.' + ext });
      await saekja();
      s.bod = '<span class="bk-ok">' + (j.til_adur ? (j.athuga ? 'Skjalið var til áður. Það stendur sem tillaga: ' + esc(j.athuga) + '.' : 'Þetta skjal var þegar til og er nú tengt.') : j.lestur ? 'Skjalið er komið inn sem tillaga. Lesturinn tekur um mínútu og setur grænt hak ef það stemmir; opnaðu síðuna aftur.' : 'Skjalið er komið inn sem tillaga en lesturinn fór ekki af stað. Hlaðið sama skjali aftur eða staðfestu handvirkt.') + '</span>';
      if (s.valin === tx) { s.skjal = null; allt(); await skoda(j.id); } else allt();
    } catch (e) { segja('<span class="bk-villa">' + esc(e.message) + '</span>'); }
    hledur = false;
  }

  async function innlestur(skra) {
    const syna = (h) => { s.innflbod = h; const bod = view.querySelector('#bk-bk-innfl'); if (bod) bod.innerHTML = h; };
    try {
      syna('Les ' + esc(skra.name) + ' …');
      const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(new Error('Gat ekki lesið skrána')); r.readAsDataURL(skra); });
      const p = await api('/api/bok-banki', { action: 'flytja_inn', felag: s.felag, skra_b64: b64, profa: true });
      const fn = FELOG.find((x) => x[0] === s.felag)[1];
      if (p.kort) {
        if (!window.confirm('Lesa inn kortayfirlit á ' + fn + '?\n\n' + p.kort.map((k) => k.heiti + ': ' + k.fjoldi + ' færslur, ' + dagur(k.fra) + ' – ' + dagur(k.til) + ', kaup ' + kr(-k.kaup)).join('\n'))) return syna('Hætt við.');
        const jk = await api('/api/bok-banki', { action: 'flytja_inn', felag: s.felag, skra_b64: b64 });
        s.gogn = null; s.innflbod = '<span class="bk-ok">' + esc(jk.kort.map((k) => k.heiti).join(', ')) + ': ' + jk.nyjar + ' nýjar færslur lesnar inn' + (jk.til_adur ? ', ' + jk.til_adur + ' voru til áður' : '') + '.</span>';
        return await synaBanka(view, hausar);
      }
      if (!window.confirm('Lesa inn á ' + fn + '?\n\nReikningur ' + p.reikningur + '\n' + p.fjoldi + ' færslur, ' + dagur(p.fra) + ' – ' + dagur(p.til) + '\nInn ' + kr(p.inn) + ' · út ' + kr(p.ut) + ' · lokastaða ' + kr(p.lokastada) + (p.kedjubrot ? '\n\nATH: staðan stemmir ekki á ' + p.kedjubrot + ' stöðum — línur gætu vantað.' : ''))) return syna('Hætt við.');
      const j = await api('/api/bok-banki', { action: 'flytja_inn', felag: s.felag, skra_b64: b64 });
      s.gogn = null; s.innflbod = '<span class="bk-ok">' + esc(j.reikningur) + ': ' + j.nyjar + ' nýjar færslur lesnar inn' + (j.til_adur ? ', ' + j.til_adur + ' voru til áður' : '') + '.</span>';
      await synaBanka(view, hausar);
    } catch (e) { syna('<span class="bk-villa">' + esc(e.message) + '</span>'); }
  }

  async function smellt(e) {
    if (!s.gogn) return;
    const rk = e.target.closest('[data-bk-reikn]');
    if (rk) return veljaReikning(rk.dataset.bkReikn);
    const sy = e.target.closest('[data-bk-syna]');
    if (sy) { s.syna = sy.dataset.bkSyna; const v = view.querySelector('#bk-bk-syna'); if (v) v.value = s.syna; teiknaYfirlit(); return teiknaLista(); }
    const t = e.target.closest('[data-bk]');
    if (t) {
      const a = t.dataset.bk;
      if (a === 'loka') { s.valin = null; s.skjal = null; return allt(); }
      if (a === 'xlsx') { window.location.href = '/api/bok-banki?ar=' + s.ar + '&snid=xlsx'; return; }
      if (a === 'innfl') return view.querySelector('#bk-bk-skra').click();
      if (a === 'nyskjal') return view.querySelector('#bk-bk-nyskjal').click();
      if (a === 'skoda') return skoda(+t.dataset.id);
      const nota = view.querySelector('#bk-bk-nota').value, f = s.gogn.faerslur.find((x) => x.id === s.valin);
      const body = a === 'merkja' ? { action: 'merkja', tx: s.valin, merking: t.dataset.m || null, nota }
        : a === 'nota' ? { action: 'merkja', tx: s.valin, merking: f.handvirk_merking, nota }
          : { action: a, tx: s.valin, kostnadur_id: +t.dataset.id };
      t.disabled = true;
      try { await api('/api/bok-banki', body); await saekja(); s.bod = '<span class="bk-ok">Vistað</span>'; s.skjal = null; allt(); }
      catch (err) { s.bod = '<span class="bk-villa">' + esc(err.message) + '</span>'; teiknaSpjald(); }
      return;
    }
    const r = e.target.closest('[data-tx]');
    if (r) return velja(+r.dataset.tx);
  }

  function skel() {
    const val = (a, b) => (a === b ? ' selected' : '');
    view.innerHTML = '<div class="rg-wrap">' + hausar + '<div class="rg-header"><div><div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">Bókhald · banki</div>'
      + '<h1 class="rg-h1">Bankayfirlit ' + s.ar + '</h1><div class="rg-sub" id="bk-meta">Sækir…</div></div><div class="rg-controls">'
      + '<select id="bk-bk-ar" aria-label="Ár" class="bk-val2">' + [0, 1].map((d) => { const a = new Date().getFullYear() - d; return '<option' + val(s.ar, a) + '>' + a + '</option>'; }).join('') + '</select>'
      + '<select id="bk-bk-man" aria-label="Mánuður" class="bk-val2"><option value="">Allt árið</option>' + MAN.map((h, i) => { const v = String(i + 1).padStart(2, '0'); return '<option value="' + v + '"' + val(s.man, v) + '>' + h + '</option>'; }).join('') + '</select>'
      + '<select id="bk-bk-syna" aria-label="Hvað á að sýna" class="bk-val2">' + [['vantar', 'Vantar skjal'], ['skyring', 'Þarf skýringu'], ['tillaga', 'Tillögur'], ['parad', 'Skjal tengt'], ['ut', 'Allar útborganir'], ['inn', 'Innborganir'], ['allt', 'Allt']].map((x) => '<option value="' + x[0] + '"' + val(s.syna, x[0]) + '>' + x[1] + '</option>').join('') + '</select>'
      + '<input type="search" id="bk-bk-leit" placeholder="Leita: mótaðili, skýring, upphæð" aria-label="Leita í bankafærslum" class="bk-val2" style="min-width:200px" value="' + esc(s.leit) + '">'
      + '<input type="file" id="bk-bk-skra" accept=".xlsx" style="display:none"><button class="rg-tool" data-bk="innfl" title="Reiknings- eða kortayfirlit úr netbanka Landsbankans (.xlsx); fer á félagið sem er valið">Lesa inn yfirlit</button>'
      + '<button class="rg-tool" data-bk="xlsx" title="Færslur sem vantar skjal, sem Excel-skjal">Sækja „vantar“ í Excel</button></div></div>'
      + '<div class="bk-bod" id="bk-bk-innfl">' + s.innflbod + '</div><div id="bk-bk-reikningar"></div><div id="bk-bk-yfirlit"></div>'
      + '<div class="bk-grid bk-grid-fs bk-ein" id="bk-bk-grind"><div class="bk-kort bk-skrun bk-xlhost" id="bk-bk-listi"><div class="bk-tomt">Sækir bankafærslur…</div></div><div class="bk-kort" id="bk-bk-spjald" style="display:none"></div></div></div>';
  }

  async function synaBanka($view, flipar, arid) {
    view = $view; hausar = flipar;
    if (arid && arid !== s.ar) { s.ar = arid; s.gogn = null; s.valin = null; }
    if (!view.__bkBanki) {
      view.__bkBanki = true;
      const minn = () => !!view.querySelector('#bk-bk-listi');
      view.addEventListener('click', (e) => { if (minn() && !e.target.closest('[data-syn]')) smellt(e); });
      view.addEventListener('keydown', (e) => { if (minn() && e.key === 'Enter' && e.target.dataset && e.target.dataset.tx) velja(+e.target.dataset.tx); });
      // Dregið eða límt skjal fer á færsluna sem er opin.
      view.addEventListener('dragover', (e) => { if (minn() && s.valin && e.target.closest('#bk-bk-spjald')) e.preventDefault(); });
      view.addEventListener('drop', (e) => { if (!(minn() && s.valin && e.target.closest('#bk-bk-spjald'))) return; e.preventDefault(); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) setjaSkjal(f); });
      document.addEventListener('paste', (e) => { if (!(minn() && s.valin && view.offsetParent)) return; const f = e.clipboardData && e.clipboardData.files && e.clipboardData.files[0]; if (f) { e.preventDefault(); setjaSkjal(f); } });
      view.addEventListener('input', (e) => {
        if (e.target.id === 'bk-bk-leit') { s.leit = e.target.value; teiknaLista(); }
        if (e.target.id === 'bk-bk-skjalaleit') teiknaKand(e.target.value);
      });
      view.addEventListener('change', (e) => {
        const id = e.target.id;
        if (id === 'bk-bk-nyskjal') { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) setjaSkjal(f); return; }
        if (id === 'bk-bk-skra') { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) innlestur(f); return; }
        if (id === 'bk-bk-ar') { s.ar = +e.target.value; s.gogn = null; s.valin = null; s.reikningur = ''; s.innflbod = ''; return synaBanka(view, hausar); }
        if (id === 'bk-bk-man') { s.man = e.target.value; allt(); }
        if (id === 'bk-bk-syna') { s.syna = e.target.value; teiknaYfirlit(); teiknaLista(); }
      });
    }
    const valid = window.bokFelag && window.bokFelag.get();
    if (valid && valid !== s.felag) { s.felag = valid; s.reikningur = ''; s.valin = null; s.skjal = null; s.innflbod = ''; }
    skel();
    try { if (!s.gogn) { await saekja(); if (!view.querySelector('#bk-bk-listi')) return; skel(); } allt(); }
    catch (err) { const h = view.querySelector('#bk-bk-listi'); if (h) h.innerHTML = '<div class="bk-tomt bk-villa">' + esc(err.message) + '</div>'; }
  }
  /* Opnað úr Stöðunni með síu (félag, mánuður, staða eða leit). */
  const opna = (o) => { if (o && o.felag && window.bokFelag) window.bokFelag.set(o.felag); Object.assign(s, { reikningur: '', man: '', leit: '', syna: 'vantar', valin: null, skjal: null, innflbod: '' }, o); };
  window.bokBanki = { syna: synaBanka, opna, hreinsa: () => { s.gogn = null; } };
})();
