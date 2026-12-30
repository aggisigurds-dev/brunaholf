/* hub/skjalasnid.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ skjalasnid
// === SKJALASNIÐ Brunahólfs — 30.12.2026 ===
// Agnar: „fyndu kanski öll skjöl, skjalagerð í kerfinu og samræmdu útlitið á þeim öllum" · „Jú ég held að það megi bara keyra í gegn að
// setja þetta á allt". EITT ÚTLIT á öll skjöl: útlit Heildarsamningsins (dökkblár haus með merki og pillu, appelsínugul lína, yfirskrift
// og titill, hvít kort með appelsínugulri brún, Poppins, dökkbláir töfluhausar).
//
// Sniðið er flutt úr Slökkvitæki-appinu (js/patches/604-skjalasnid.js + útlit og PDF-teiknari 602) og STENDUR EITT hér: merkið, stílarnir,
// letrið, einingarnar, snida() og teiknarinn eru öll í þessu eina falli. Ekkert er sótt úr hinu appinu. Kóðinn er sá sami og þar nema þar
// sem FRÁVIK er nefnt í athugasemd. Vörður hubbsins leyfir aðeins fallaskilgreiningar í hub/, svo einingin er EITT fall sem smíðar sig í
// fyrsta kalli:  const S = skjalasnid();  (sama eintak eftir það, líka sem window.Skjalasnid). Síður utan hubbsins hlaða þessa skrá með
// venjulegu skriftumerki og kalla á sama fall. (Slóðin er ekki skrifuð hér: test/kljufa-hub leitar að henni í samsettum texta.)
//
// SMÍÐI:    S.sida({...}) → ein síða · S.skjal({ titill, sidur, css }) → heilt HTML-skjal sem stillir sig sjálft.
// PRENTUN:  S.prenta(hvad, smida) → skjalið í prentglugga, prentað þegar letrið er komið. false → kallarinn prentar gamla útlitið.
//           `css` = stílar sem aðeins þetta skjal þarf (forskeyti á klösum, t.d. `.bh-`), svo sniðið sjálft haldist lítið.
// EININGAR: kort · adilar · tafla · reitir · samtolur · texti · listi · hakalisti · undirskrift · myndreitur · athugasemd · les.
// SNIÐA:    snida(d) keyrir INNI í skjalinu (forskoðun, prentgluggi, PDF-rammi): þéttir, og komist efnið ekki á blaðið færast heil kort
//           á næstu síðu og löng tafla skiptist á línumörkum með hausinn endurtekinn. Má keyra aftur.
// PDF:      pdf(html) / pdfBlob(html): mynd af hverri síðu + ósýnilegt textalag yfir, svo leita megi í skjalinu og lesarar lesi það.
// LANGSNIÐ: sida({ ls: true }) → A4 á hlið, alla leið: stílar (@page ls), snida (síðuhæðin er blaðsins) og PDF (blaðstefna per síðu).
// TEXTALAG: hver textahnútur verður bútur á sínum stað (töflureitur = bútur með eigin x), og bútar í SÖMU línu (töflulína, samtölulína,
//           reitapar) fá nákvæmlega sama y. Á því byggja lesararnir netlify/functions/_efnislisti-lestur.js (reitir eftir hnitum) og
//           efnislisti-amount.js (línur). Síða með lesTexti: true ber AÐEINS lestextann (les('…'), data-les="1") í textalaginu.
// NEYÐARROFI: viðmótsvalið `skjalasnid_gamalt` = true (á þjóni: state.ui.vidmot í hub_state; vidmotSetja('skjalasnid_gamalt', true) í
//           hubbnum, Vidmot.setja á öðrum síðum) → öll skjöl í gamla útlitinu. Bregðist teikningin fer skjalið líka út í því gamla:
//           hver smiður heldur sínum gamla teiknara til vara og skráir bilunina með villa() (Villuvakt → /api/villur).
// Skrifar ekkert og sendir ekkert.
function skjalasnid(){
  if (window.Skjalasnid) return window.Skjalasnid;

  // ───────────────────────────── útlitið (úr 602) ─────────────────────────────
  const LOGO = 'data:image/webp;base64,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';
  const LETUR = 'https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap';
  const HAK = '<svg class="hak" viewBox="0 0 16 16"><rect width="16" height="16" rx="4.5" fill="#ff6702"/><path d="M4.3 8.4l2.5 2.5 4.9-5.5" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // --k: þéttleiki (0 = samþykkta sniðið frá 28.12.2026, hærra = rýmra) · --z: stærð þegar fátt er á blaðinu. snida() velur bæði.
  const CSS = '@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    'body{font:400 12px/1.35 Poppins,system-ui,sans-serif;color:#0b1c3d;background:#e9f0fa}h1,h2,h3,p,ul{margin:0}' +
    '.sida{--k:0;--z:1;width:210mm;height:296.8mm;margin:0 auto;display:flex;flex-direction:column;overflow:hidden;background:#e9f0fa;break-after:page}.sida:last-child{break-after:auto}' +
    'header{height:66px;flex:none;padding:0 40px;display:flex;align-items:center;justify-content:space-between;color:#fff;background:linear-gradient(180deg,#12396c,#0b2851 55%,#081e41);border-bottom:4px solid #ff6702}' +
    '.m{display:flex;align-items:center;gap:14px}.m img{display:block;height:44px;margin-left:-8px}.m span{border-left:1px solid rgba(255,255,255,.28);padding-left:14px;font-size:15px;font-weight:500;color:#dbe6f6}' +
    '.pi{border:1px solid rgba(255,138,31,.65);background:rgba(255,103,2,.16);color:#ffd9c0;border-radius:6px;padding:4px 12px;font-weight:600;font-size:12px;letter-spacing:.06em}' +
    '.ti{flex:none;background:#fff;border-bottom:1px solid #cdd9ea;padding:9px 40px 9px;display:flex;justify-content:space-between;align-items:flex-end}' +
    '.eb{font-weight:600;font-size:11.5px;letter-spacing:.14em;text-transform:uppercase;color:#b34105}h1{font-size:27px;line-height:1.15;font-weight:700;letter-spacing:-.01em}' +
    'main{flex:1;min-height:0;padding:calc(9px + 7px*var(--k)) 40px 9px;display:flex;flex-direction:column;gap:calc(7px + 7px*var(--k))}main>*{flex:none;zoom:var(--z)}.buid main>.un{margin-top:auto}' +
    '.kort,.ad>div{background:#fff;border:1px solid #cdd9ea;border-top:4px solid #ff6702;border-radius:8px;box-shadow:0 1px 3px rgba(8,30,65,.07)}' +
    '.ad{display:flex;gap:12px}.ad>div{flex:1;min-width:0;padding:calc(8px + 4px*var(--k)) 16px calc(9px + 4px*var(--k));overflow-wrap:anywhere}.ad b{display:block;font-size:15px;font-weight:700;line-height:1.3}.ad span{color:#3d4f70}' +
    '.kh{display:flex;align-items:center;gap:11px;background:#f6faff;border-bottom:1px solid #e3ebf6;border-radius:5px 5px 0 0;padding:calc(6px + 2px*var(--k)) 16px}' +
    '.kh i{font-style:normal;font-weight:600;font-size:12px;color:#fff;background:linear-gradient(180deg,#12396c,#092248);border-bottom:2px solid #ff6702;border-radius:5px;padding:2px 9px 1px;white-space:nowrap}.kh h2{font-size:15.5px;font-weight:700}' +
    '.tv{padding:8px 16px 12px}.tv p{margin-bottom:7px;color:#26385b;white-space:pre-line}.tveir{display:grid;grid-template-columns:1.17fr 1fr;grid-auto-flow:column}.tveir h3{grid-column:1/-1}' +
    '.hr{display:grid;gap:10px}.fl+.hr{margin-top:10px}.n2,.n4{grid-template-columns:1.17fr 1fr}.n3{grid-template-columns:1.2fr 1fr 1.27fr}.n5,.n6{grid-template-columns:repeat(3,1fr)}' +
    '.fl{border:1px solid #d6e0ef;border-radius:7px;overflow:hidden;padding-bottom:4px;align-content:start}' +
    'h3{display:flex;align-items:center;gap:9px;margin-bottom:4px;padding:6px 12px;font-size:13.5px;font-weight:600;color:#fff;background:linear-gradient(180deg,#12396c,#0a244a)}h3 svg{flex:none;width:17px;height:17px;fill:none;stroke:#ff8a1f;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '.li{display:flex;gap:10px;padding:calc(2.4px + 4px*var(--k)) 12px;align-items:flex-start}.li>div{min-width:0;overflow-wrap:anywhere}.hak{flex:none;width:15px;height:15px;margin-top:1px}.li b{display:block;font-weight:600;font-size:12.5px;line-height:1.3}.li span{display:block;color:#4a5b7a;line-height:1.25}' +
    '.ab{display:grid;grid-template-columns:432px 1fr;padding:calc(8px + 5px*var(--k)) 0 calc(10px + 5px*var(--k))}.ab>div{padding:0 4px 0 16px;min-width:0}.ab>div+div{border-left:1px solid #e3ebf6}ul{padding-left:14px;color:#26385b;letter-spacing:-.02em}li{margin-bottom:calc(3px*max(var(--k),0))}li::marker{color:#ff6702}' +
    '.drog{padding:7px 12px;border:2px solid #c62828;border-radius:8px;background:#fdecea;color:#8a1c1c;font-weight:600;font-size:12px}.gi{display:grid;padding:calc(8px + 5px*var(--k)) 0 calc(10px + 5px*var(--k))}.gi>div{padding:0 22px 0 16px}.gi4>div{padding:0 14px 0 14px}.gi>div+div{border-left:1px solid #e3ebf6}.gi span{color:#4a5b7a;display:block}.gi b{font-weight:600;font-size:13.5px}.gi .fs{white-space:nowrap}.gi em{font-style:normal;color:#4a5b7a;font-size:12px}' +
    '.vs{padding:calc(8px + 5px*var(--k)) 16px calc(10px + 5px*var(--k));color:#26385b}.vs p{white-space:pre-line;overflow-wrap:anywhere}.vs p+*,.vs .va+*{margin-top:6px}.va{display:flex;gap:26px}.va span{color:#4a5b7a;display:block}.va b{font-weight:600;font-size:13.5px;color:#0b1c3d}' +
    '.vr{columns:2;column-gap:26px}.vr div{display:flex;gap:10px;justify-content:space-between;break-inside:avoid;border-bottom:1px solid #e3ebf6;padding:2.5px 0}.vr div>*{min-width:0;overflow-wrap:anywhere}.vr b{font-weight:600;color:#0b1c3d;text-align:right}.vr .vh{color:#b34105;font-weight:600;border-bottom-color:#ff6702}' +
    '.un{background:#fff;border:1px solid #cdd9ea;border-radius:8px;padding:calc(56px + 8px*var(--k)) 16px calc(9px + 5px*var(--k))}.un .l{display:flex;gap:36px}.un .l>div{flex:1;min-width:0;overflow-wrap:anywhere;border-top:1.5px solid #0b1c3d;padding-top:4px;color:#4a5b7a}.un .l b{display:block;color:#0b1c3d;font-weight:600;font-size:13px}' +
    '.us{position:relative}.us img{position:absolute;left:0;bottom:calc(100% - 3px);height:54px;width:auto}.st{margin-top:8px;display:flex;align-items:center;gap:10px;background:#f6faff;border:1px solid #d6e0ef;border-radius:7px;padding:6px 12px}.st i{flex:none;width:15px;height:15px;background:#fff;border:1.5px solid #0b2851;border-radius:4px}.st b{font-weight:600}' +
    'footer{flex:none;height:12px;background:linear-gradient(180deg,#0b2851,#081e41);border-top:3px solid #ff6702}.autt{display:inline-block;min-width:110px;border-bottom:1px solid #4a5b7a}' +
    '@media screen{.sida+.sida{margin-top:14px}}@media print{body{zoom:1!important}}';
  // FRÁVIK (langsnið): A4 á hlið. Nefnd síða (@page ls) svo prentun snúi blaðinu; hæðin 0,2 mm undir blaðhæð eins og á skammsniðinu.
  const LS = '@page ls{size:A4 landscape;margin:0}.sida.ls{page:ls;width:297mm;height:209.8mm}';

  // ───────────────────────────── neyðarrofi og villuskráning ─────────────────────────────
  // FRÁVIK: í 604 er rofinn app_settings.skjalasnid.gamalt. Hér er hann viðmótsvalið `skjalasnid_gamalt` (á þjóni, eins á öllum vélum):
  // vidmotLesa í hubbnum, Vidmot.lesa á síðum utan hans. Villa í lestri slekkur EKKI á sniðinu (sjálfgefið kveikt).
  const gamalt = () => {
    try { if (typeof vidmotLesa === 'function') return vidmotLesa('skjalasnid_gamalt', false) === true; } catch (_) { return false; }
    try { if (window.Vidmot && window.Vidmot.lesa) return window.Vidmot.lesa('skjalasnid_gamalt', false) === true; } catch (_) {}
    return false;
  };
  const virkt = () => !gamalt();
  // Bilun í nýju teikningunni: skráð þar sem hubbinn skráir villur (js/villuvakt.js → /api/villur). Stoppar aldrei kallarann.
  const villa = (hvad, e) => {
    try { console.warn('[skjalasnid] ' + hvad + ': nýja útlitið brást, gamla leiðin tekur við', e); } catch (_) {}
    try { if (window.Villuvakt && window.Villuvakt.skra) window.Villuvakt.skra('skjalasnid_pdf_brast: ' + hvad, e); } catch (_) {}
  };

  // ───────────────────────────── einingarnar (úr 604) ─────────────────────────────
  // Viðbót við stíla 602: töflur, reitir, samtölur, lestexti. Sömu litir og mál.
  const VID = [
    '.th{font-size:11.5px;color:#4a5b7a;text-align:right;line-height:1.4;max-width:48%}.th b{display:block;color:#0b1c3d;font-weight:600;font-size:13.5px}',
    '.kx{margin-left:auto;color:#4a5b7a;font-size:11.5px;white-space:nowrap}',
    '.inn{padding:calc(7px + 3px*var(--k)) 16px calc(7px + 3px*var(--k));color:#26385b}',
    '.tx{padding:calc(8px + 4px*var(--k)) 16px calc(10px + 4px*var(--k));color:#26385b;white-space:pre-line;overflow-wrap:anywhere}',
    '.tf{width:100%;border-collapse:collapse}',
    '.tf th{font-weight:600;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;text-align:left;color:#fff;background:linear-gradient(180deg,#12396c,#0a244a);padding:calc(5px + 2px*var(--k)) 16px}',
    '.tf td{padding:calc(3.6px + 3.4px*var(--k)) 16px;border-bottom:1px solid #e3ebf6;color:#26385b;vertical-align:top}.tf tbody tr:last-child td{border-bottom:0}',
    '.tf .r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.tf .c{text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums}',
    '.tf td b,.tf td.f{color:#0b1c3d;font-weight:600}.tf td small{color:#6b7a95;font-size:11px}',
    '.tf .fy td{padding-top:calc(7px + 3px*var(--k));color:#b34105;font-weight:600;font-size:11px;letter-spacing:.12em;text-transform:uppercase;border-bottom:1px solid #ff6702}',
    '.tf.tt th,.tf.tt td{padding-left:8px;padding-right:8px}.tf.tt th:first-child,.tf.tt td:first-child{padding-left:16px}.tf.tt th:last-child,.tf.tt td:last-child{padding-right:16px}',
    '.tf .da td{color:#9aa6ba}.tf .al td{border-top:1.5px solid #0b2851;border-bottom:0;font-weight:600;color:#0b1c3d;background:#f6faff}.tf .al td .sx{font-size:15px;font-weight:700}',
    '.tf .hak{vertical-align:-3px;margin-right:6px;width:14px;height:14px}.ek{color:#c62828;font-weight:600}',
    '.sa{display:flex;justify-content:flex-end;padding:calc(8px + 4px*var(--k)) 16px calc(12px + 4px*var(--k));border-top:1px solid #e3ebf6}.sa>div{width:310px}',
    '.sa .r{display:flex;justify-content:space-between;gap:24px;padding:2.5px 0;color:#4a5b7a}.sa .r b{color:#0b1c3d;font-weight:600;font-variant-numeric:tabular-nums}',
    '.sa .alls{margin-top:7px;padding:8px 14px;border-radius:7px;color:#dbe6f6;font-weight:500;background:linear-gradient(180deg,#12396c,#092248);border-bottom:3px solid #ff6702;align-items:center}.sa .alls b{color:#fff;font-size:19px;font-weight:700}',
    '.gr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 28px;padding:calc(5px + 3px*var(--k)) 16px calc(9px + 3px*var(--k))}.gr.e{grid-template-columns:1fr}',
    '.gr>div{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #e3ebf6;padding:calc(3px + 2.6px*var(--k)) 0}.gr span{color:#4a5b7a}.gr b{font-weight:600;text-align:right;overflow-wrap:anywhere}',
    '.tvo{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}',
    '.vi{margin:0 16px calc(9px + 3px*var(--k));background:#f6faff;border:1px solid #d6e0ef;border-radius:7px;padding:7px 12px;color:#3d4f70;font-size:11.5px;line-height:1.45}.vi b{display:block;color:#0b1c3d;font-weight:600}',
    '.ns{display:flex;align-items:center;gap:14px;padding:calc(9px + 4px*var(--k)) 16px}.ns span{color:#4a5b7a}.ns b{font-size:17px;font-weight:700;letter-spacing:.03em}',
    '.sm{padding:0 16px calc(9px + 3px*var(--k));font-size:10.5px;line-height:1.45;color:#4a5b7a}',
    '.at{font-size:10.5px;color:#4a5b7a;text-align:center;line-height:1.5}.buid main>.at{margin-top:auto}.buid main>.un+.at,.buid main>.at+.un{margin-top:0}',
    '.un.th2{padding-top:calc(22px + 6px*var(--k))}.un .l>div.e{flex:0 0 46%}.un.v b{font-size:14px}',
    '.kr{display:inline-block;border-radius:6px;padding:1px 9px;font-weight:600;font-size:11.5px;color:#8a1c1c;background:#fdecea;border:1px solid #f1b5b0}',
    '.mr{display:flex;align-items:center;justify-content:center;border:1.5px dashed #b9c8de;border-radius:7px;background:#f6faff;color:#6b7a95;font-size:11.5px}',
    '.ul{padding:calc(7px + 3px*var(--k)) 16px calc(9px + 3px*var(--k)) 32px}',
    '.pi:empty{display:none}',
    // Lestextinn: ósýnilegur á blaðinu, stendur þar sem hann er skrifaður og tekur ekkert pláss. !important: reglur eins og `.ad span{color}` og
    // `.gr span` eru sértækari en `.les` ein og lituðu hann (sást sem smátt letur ofan í kortinu í fyrstu prufu 30.12.2026).
    '.les{position:absolute!important;white-space:pre!important;color:transparent!important;font:400 6px/1.3 Poppins,system-ui,sans-serif!important;display:block!important;margin:0!important;padding:0!important;border:0!important;background:none!important;pointer-events:none;user-select:none;letter-spacing:0!important;text-transform:none!important}'
  ].join('');
  const css = () => CSS + LS + VID;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const thus = n => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const kr = n => (n < 0 ? '−' : '') + thus(n) + ' kr';
  const hakSvg = () => HAK;
  // FRÁVIK: í 604 ber VID_OKKUR kennitölu, heimili og síma Slökkvitækis. Skjöl Brunahólfs bera sín gögn sjálf, svo listinn er tómur hér.
  const VID_OKKUR = [];

  // Lestexti fyrir textalag PDF-skjalsins. Fylki → hver strengur á sinni línu.
  const les = t => { const l = (Array.isArray(t) ? t : [t]).map(x => String(x == null ? '' : x)).filter(x => x.trim()); return l.length ? '<span class="les">' + l.map(esc).join('\n') + '</span>' : ''; };

  // Kortin eru númeruð frá 1 í hverju skjali: kalla á nytt() á undan hverju skjali (smíðin er samfelld, engin bið á milli).
  let nr = 0;
  const nytt = () => { nr = 0; };
  // Tómt heiti = kort án hauss (t.d. frjáls texti sem á enga fyrirsögn í skjalinu); það fær ekkert númer.
  // FRÁVIK: o.heil → klasinn „heil kort": síðuskiptingin (skipta í snida) klýfur aðeins einingar sem byrja á „kort", svo þetta kort flyst heilt.
  const kort = (heiti, inn, o) => { o = o || {}; const kl = o.heil ? 'heil kort' : 'kort'; if (!heiti) return '<div class="' + kl + '">' + inn + '</div>'; return '<div class="' + kl + '"><div class="kh">' + (o.nr === false ? '' : '<i>' + (++nr) + '</i> ') + '<h2>' + esc(heiti) + '</h2>' + (o.haegri ? '<span class="kx">' + o.haegri + '</span>' : '') + '</div>' + inn + '</div>'; };
  // Aðilakortin tvö efst: { eb, nafn, linur: [], les: [] }
  // b má vanta: þá stendur eitt kort (t.d. sérverð, þar sem aðeins viðskiptavinurinn er nefndur).
  const adilar = (a, b) => '<div class="ad">' + [a, b].filter(Boolean).map(x => '<div>' + les(x.les || '') + '<div class="eb">' + esc(x.eb) + '</div><b>' + esc(x.nafn) + '</b><span>' + (x.linur || []).filter(Boolean).map(esc).join('<br>') + '</span></div>').join('') + '</div>';
  // hausar: 'Heiti' | ['Heiti', 'r'|'c'] · radir: [reitir] | { fy: 'Flokkur' } | { kl: 'da'|'al', c: [reitir] } · reitur: 'texti' | { h: '<html>' }
  const tafla = (hausar, radir, o) => {
    o = o || {}; const kl = hausar.map(h => Array.isArray(h) ? h[1] : ''), br = o.breiddir || [];
    const reitur = (c, i) => '<td' + (kl[i] ? ' class="' + kl[i] + '"' : '') + '>' + (c && c.h != null ? c.h : esc(c)) + '</td>';
    return '<table class="tf' + (o.kl ? ' ' + o.kl : '') + '">' + (br.length ? '<colgroup>' + br.map(b => '<col' + (b ? ' style="width:' + b + '"' : '') + '>').join('') + '</colgroup>' : '') +
      '<thead><tr>' + hausar.map((h, i) => '<th' + (kl[i] ? ' class="' + kl[i] + '"' : '') + '>' + esc(Array.isArray(h) ? h[0] : h) + '</th>').join('') + '</tr></thead><tbody>' +
      radir.map(r => r.fy ? '<tr class="fy"><td colspan="' + hausar.length + '">' + esc(r.fy) + '</td></tr>' : '<tr' + (r.kl ? ' class="' + r.kl + '"' : '') + '>' + (r.c || r).map(reitur).join('') + '</tr>').join('') + '</tbody></table>';
  };
  const reitir = (por, einn) => '<div class="gr' + (einn ? ' e' : '') + '">' + por.map(p => '<div><span>' + esc(p[0]) + '</span><b>' + esc(p[1]) + '</b></div>').join('') + '</div>';
  const samtolur = l => '<div class="sa"><div>' + l.slice(0, -1).map(s => '<div class="r"><span>' + esc(s[0]) + '</span><b>' + esc(s[1]) + '</b></div>').join('') + '<div class="r alls"><span>' + esc(l[l.length - 1][0]) + '</span><b>' + esc(l[l.length - 1][1]) + '</b></div></div></div>';
  const texti = t => '<div class="tx">' + esc(t) + '</div>';
  const listi = l => '<ul class="ul">' + l.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
  const hakalisti = l => '<div style="padding:4px 4px 6px">' + l.map(x => '<div class="li">' + hakSvg() + '<div><b>' + esc(x.heiti) + '</b>' + (x.lysing ? '<span>' + esc(x.lysing) + '</span>' : '') + '</div></div>').join('') + '</div>';
  // Undirskriftarlínur: { texti, nafn, mynd: 'data:image/…' | '', les: [], nafnLes: true }
  const undirskrift = l => '<div class="un"><div class="l">' + l.map(u => { const m = /^data:image\//.test(String(u.mynd || '')) ? u.mynd : '';
    return '<div' + (m ? ' class="us"' : '') + '>' + (m ? '<img src="' + m + '" alt="Undirskrift">' : '') + les(u.les || '') + esc(u.texti) + (u.nafn ? ' <b' + (u.nafnLes ? ' data-les="1"' : '') + '>' + esc(u.nafn) + '</b>' : '') + '</div>'; }).join('') + '</div></div>';
  const myndreitur = (t, h) => '<div class="mr" style="height:' + (h || 150) + 'px">' + esc(t || 'Mynd') + '</div>';
  // Neðanmálstexti. Fylki = fleiri línur í EINUM reit (tveir reitir í röð fengju báðir margin-top:auto og slitnuðu í sundur).
  const athugasemd = t => '<div class="at">' + (Array.isArray(t) ? t : [t]).filter(Boolean).map(esc).join('<br>') + '</div>';
  const ilagi = () => ({ h: hakSvg() + 'Já' }), hak = () => ({ h: hakSvg().replace('class="hak"', 'class="hak" style="margin:0"') }), strik = { h: '–' };

  // Ein síða. { heiti, felag: 'bh'|'sl', ls (true = langsnið, A4 á hlið), pilla, eb, titill, haegri (HTML), efni (HTML), k (0–1, loft milli hluta),
  // buid (false = undirskrift ekki ýtt neðst), lesTexti (true = aðeins lestextinn fer í textalag PDF-skjalsins) }
  // FRÁVIK: felag er 'bh' sjálfgefið (hausinn ber aðeins Brunahólfs-merkið); 'sl' bætir nafni Slökkvitækis við eins og í 604.
  const sida = o => {
    const k = o.k == null ? 1 : o.k;
    return '<div class="sida' + (o.ls ? ' ls' : '') + '" data-k="' + k + '" data-buid="' + (o.buid === false ? 0 : 1) + '"' + (o.lesTexti ? ' data-pdf-texti="les"' : '') + ' data-heiti="' + esc(o.heiti || o.titill) + '" style="--k:' + k + '">' +
      '<header><div class="m"><img src="' + LOGO + '" alt="Brunahólf">' + (o.felag === 'sl' ? '<span>Slökkvitæki ehf.</span>' : '') + '</div><div class="pi" data-d="' + esc(o.pilla || '') + '">' + esc(o.pilla || '') + '</div></header>' +
      '<div class="ti"><div><div class="eb">' + esc(o.eb) + '</div><h1>' + esc(o.titill) + '</h1></div>' + (o.haegri ? '<div class="th">' + o.haegri + '</div>' : '') + '</div><main>' + (o.efni || '') + '</main><footer></footer></div>';
  };

  // Keyrir INNI í skjalinu (líka í prent- og PDF-ramma): verður að vera sjálfbært fall. Má keyra aftur. Skilar fjölda síðna.
  // FRÁVIK frá 604: aðeins síðasta línan fyrir `return` (skjár mjórri en blaðið: langsnið miðast við 1123 px í stað 794).
  function snida(d) {
    var w = d.defaultView; d.body.style.zoom = '';
    function oll(sel) { return [].slice.call(d.querySelectorAll(sel)); }
    // 1) Fyrri skipting tekin til baka: framhaldssíður renna inn í síðuna á undan og framhaldskort inn í kortið á undan.
    oll('.sida[data-frh]').forEach(function (s) { var f = s.previousElementSibling.querySelector('main'), m = s.querySelector('main'); while (m.firstChild) f.appendChild(m.firstChild); s.parentNode.removeChild(s); });
    oll('.kort[data-frh]').forEach(function (f) {
      var u = f.previousElementSibling, ub = u && u.querySelector('table.tf>tbody'), ft = f.querySelector('table.tf'), fb = ft && ft.querySelector('tbody');
      if (ub && fb) { while (fb.firstChild) ub.appendChild(fb.firstChild); while (ft.nextSibling) u.appendChild(ft.nextSibling); }
      f.parentNode.removeChild(f);
    });
    function setja(s, k, z) { s.style.setProperty('--k', k); s.style.setProperty('--z', z); }
    function laust(s) {
      var m = s.querySelector('main'), c = m.children, b = -1e9, j; if (!c.length) return 1;
      for (j = 0; j < c.length; j++) b = Math.max(b, c[j].getBoundingClientRect().bottom);
      return m.getBoundingClientRect().bottom - parseFloat(w.getComputedStyle(m).paddingBottom) - b + 0.5;
    }
    // hæsta gildi á bilinu sem kemst fyrir; null ef ekki einu sinni lægsta gildið gerir það
    function haest(s, lagt, hatt, stilla) {
      stilla(lagt); if (laust(s) < 0) return null;
      var a = lagt, b = hatt, n, c; stilla(b); if (laust(s) >= 0) return b;
      for (n = 0; n < 9; n++) { c = (a + b) / 2; stilla(c); if (laust(s) >= 0) a = c; else b = c; }
      stilla(a); return a;
    }
    // loftið minnkar fyrst; muni litlu minnkar letrið um mest 10 %
    function fylla(s, kmax, zmin) {
      if (haest(s, 0, kmax, function (x) { setja(s, x.toFixed(3), 1); }) !== null) return true;
      return haest(s, zmin, 1, function (z) { setja(s, 0, z.toFixed(3)); }) !== null;
    }
    // Kort með töflu skiptist á línumörkum: hausinn endurtekinn á næstu síðu, og það sem stendur undir töflunni (samtölur) fylgir síðustu línunum.
    function skipta(s, e, nm) {
      var t = null, kh = null, j, tb, f, ft, fb, h;
      if (!e || e.className.indexOf('kort') !== 0) return false;
      for (j = 0; j < e.children.length; j++) { if (e.children[j].tagName === 'TABLE' && /\btf\b/.test(e.children[j].className)) t = e.children[j]; if (e.children[j].className === 'kh') kh = e.children[j]; }
      tb = t && t.querySelector('tbody'); if (!tb || tb.rows.length < 2) return false;
      f = e.cloneNode(false); f.setAttribute('data-frh', '1');
      if (kh) { kh = kh.cloneNode(true); h = kh.querySelector('h2'); if (h && !/, framhald$/.test(h.textContent)) h.textContent += ', framhald'; f.appendChild(kh); }   // einu sinni, líka þegar framhaldskort skiptist aftur
      ft = t.cloneNode(false); for (j = 0; j < t.children.length; j++) if (t.children[j].tagName !== 'TBODY') ft.appendChild(t.children[j].cloneNode(true));
      fb = d.createElement('tbody'); ft.appendChild(fb); f.appendChild(ft);
      while (t.nextSibling) f.appendChild(t.nextSibling);
      nm.insertBefore(f, nm.firstChild);
      while (laust(s) < 0 && tb.rows.length > 1) fb.insertBefore(tb.rows[tb.rows.length - 1], fb.firstChild);
      if (!fb.rows.length) fb.insertBefore(tb.rows[tb.rows.length - 1], fb.firstChild);                                          // tafla á næstu síðu er aldrei tóm
      while (tb.rows.length > 1 && tb.rows[tb.rows.length - 1].className === 'fy') fb.insertBefore(tb.rows[tb.rows.length - 1], fb.firstChild);   // flokkshaus stendur aldrei einn neðst
      if (laust(s) >= 0 && tb.rows.length && tb.rows[tb.rows.length - 1].className !== 'fy') return true;
      while (fb.firstChild) tb.appendChild(fb.firstChild); while (ft.nextSibling) e.appendChild(ft.nextSibling); nm.removeChild(f); return false;
    }
    oll('.sida').forEach(function (s0) {
      var kmax = parseFloat(s0.getAttribute('data-k')), bu = s0.getAttribute('data-buid') !== '0', allar = [s0], n, s, m, ny, nm, e, einn, c, bara;
      if (isNaN(kmax)) kmax = 1;
      s0.classList.remove('buid');
      if (!fylla(s0, kmax, 0.9)) {
        for (n = 0; n < allar.length && allar.length < 40; n++) {
          s = allar[n]; m = s.querySelector('main'); ny = nm = null; setja(s, Math.min(kmax, 0.3).toFixed(3), 1);
          while (laust(s) < 0) {
            einn = m.children.length < 2; e = m.lastElementChild;
            if (!ny) {
              ny = s0.cloneNode(true); ny.setAttribute('data-frh', '1'); ny.classList.remove('buid'); c = ny.querySelector('.ti'); if (c) c.parentNode.removeChild(c);
              nm = ny.querySelector('main'); while (nm.firstChild) nm.removeChild(nm.firstChild); s.parentNode.insertBefore(ny, s.nextSibling); allar.push(ny);
            }
            if (skipta(s, e, nm)) break;
            if (einn) break;
            nm.insertBefore(e, nm.firstChild);
          }
          if (ny && !nm.children.length) { ny.parentNode.removeChild(ny); allar.pop(); ny = nm = null; }
          // undirskrift og neðanmálstexti standa aldrei ein á síðu
          if (nm && m.children.length > 1) { bara = true; for (c = 0; c < nm.children.length; c++) if (!/^(un|at|st)\b/.test(nm.children[c].className)) bara = false; if (bara) nm.insertBefore(m.lastElementChild, nm.firstChild); }
          if (!fylla(s, kmax, 0.9)) haest(s, 0.5, 0.9, function (z) { setja(s, 0, z.toFixed(3)); });   // eitt kort hærra en heil síða: letrið minnkar frekar en að texti klippist
        }
      }
      if (bu) allar[allar.length - 1].classList.add('buid');
      // Kemst efnið samt ekki fyrir (eitt kort stærra en heil síða) er síðan merkt: PDF-smiðurinn neitar þá frekar en að klippa texta þegjandi.
      allar.forEach(function (s) { if (laust(s) < 0) s.setAttribute('data-of', '1'); else s.removeAttribute('data-of'); });
    });
    var allar = oll('.sida');
    allar.forEach(function (s, j) {
      var p = s.querySelector('header .pi'), d0 = p && p.getAttribute('data-d'); if (!p || d0 == null) return;
      p.textContent = allar.length > 1 ? (d0 ? d0 + ' · síða ' : 'Síða ') + (j + 1) + ' af ' + allar.length : d0;
    });
    var bm = d.querySelector('.sida.ls') ? 1123 : 794;
    if (w.innerWidth && w.innerWidth < bm - 14 && w.matchMedia && w.matchMedia('screen').matches) d.body.style.zoom = String(w.innerWidth / bm);
    return allar.length;
  }

  // Heilt skjal: { titill, sidur: [sida(...), …], css: 'aukastílar þessa skjals' }. Stýritákn (t.d. línuskil úr Word) og hálf tákn eru ólögleg í SVG og felldu PDF-teikninguna.
  const skjal = o => {
    const letur = String(LETUR).replace(/&/g, '&amp;');
    // Letrið má aldrei stöðva skriftuna (30.12.2026). Venjulegt stílblað á undan skriftu stöðvar hana þar til það er komið: svari letrið seint
    // skiptist skjalið þá ekki á síður og langur listi klippist þegjandi við blaðbrún. media="print" gerir stílblaðið óháð skriftunni, onload
    // kveikir á því á skjá. Skriftan mælir strax og aftur þegar letrið er komið (f); load endurtekur hvort tveggja. Rammi sem leyfir ekki
    // skriftur fær þá kerfisletur á skjá (hann skipti hvort eð er ekki á síður); allir skoðarar kerfisins leyfa skriftur.
    const t = '<!DOCTYPE html><html lang="is"><head><meta charset="utf-8"><title>' + esc(o.titill || '') + '</title><link href="' + letur + '" rel="stylesheet" media="print" onload="this.media=\'all\'"><style>' + css() + (o.css || '') + '</style></head><body>' +
      (o.sidur || []).join('') +
      '<script>(function(){var s=' + snida.toString() + ',m=function(){s(document)},f=function(){m();try{Promise.all(["400","500","600","700"].map(function(w){return document.fonts.load(w+" 12px Poppins","Þjónusta")})).then(m,m)}catch(e){}};f();addEventListener("load",f)})()<\/script></body></html>';
    return t.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ' ').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
  };

  // ───────────────────────────── prentgluggi ─────────────────────────────
  // FRÁVIK frá 604 (þar opnar hver smiður sinn glugga): EIN prentleið fyrir skjöl sem eru prentuð en ekki vistuð. smida(S) skilar HTML úr
  // skjal(). Skjalið er smíðað ÁÐUR en glugginn opnast, svo aldrei opnast tveir. Skilar true þegar prentglugginn tók við skjalinu; false →
  // kallarinn prentar gamla útlitið sitt óbreytt (neyðarrofinn er á, eða smíðin kastaði eða skilaði tómu: þá er bilunin skráð með villa()).
  // Loki vafrinn sprettiglugganum er það ekki útlitsbilun: viðvörun og true, nema kallarinn eigi prentleið sem þarf engan glugga
  // (anGlugga = true): þá false og hann notar hana.
  // Prentað er þegar síðan er hlaðin og Poppins komið (annars prentast kerfisletur og síðuskiptin miðast við rangar hæðir), 150 ms síðar
  // svo röðun síðna ljúki. Leturskráin er sótt af netinu: hangi sú beiðni kviknar load aldrei, og þá er prentað samt eftir 4 sekúndur.
  const prenta = (hvad, smida, anGlugga) => {
    let html = null;
    try {
      if (!virkt()) return false;
      nytt();
      html = smida(window.Skjalasnid);
      if (!html || typeof html !== 'string' || html.indexOf('</body></html>') < 0) throw new Error('Skjalið kom tómt úr smíðinni.');
    } catch (e) { villa(hvad, e); return false; }
    const win = window.open('', '_blank');
    if (!win) { if (anGlugga) return false; alert('Leyfðu sprettiglugga til að prenta.'); return true; }
    const skrifta = '<script>(function(){var b=0,p=function(){if(b)return;b=1;setTimeout(function(){window.print()},150)},f=function(){try{Promise.all(["400","500","600","700"].map(function(w){return document.fonts.load(w+" 12px Poppins","Þjónusta")})).then(p,p)}catch(e){p()}};if(document.readyState==="complete")f();else addEventListener("load",f);setTimeout(p,4000)})()<\/script>';
    win.document.write(html.replace('</body></html>', () => skrifta + '</body></html>'));
    win.document.close();
    return true;
  };

  // ───────────────────────────── PDF (teiknari 602) ─────────────────────────────
  // Skjalið sjálft er teiknað (SVG foreignObject → mynd) svo PDF-ið er eins og blaðið á skjánum, og ósýnilegur texti lagður yfir svo leita megi
  // í því, afrita og LESA það. Leturskrár verða að vera innfelldar: mynd úr SVG sækir ekkert af netinu.
  // FRÁVIK: upplausn og JPEG-gæði síðumyndarinnar (í 604: 2,5 og 0,88). Mælt 30.12.2026 í Chromium, KB á síðu
  // (venjulegur efnislisti · síða full af efnislínum · síða full af tímafærslum):
  //   3/0,92 = 575 · 2,5/0,88 = 398 · 494 · 2/0,90 = 302 · 375 · 466 · 2/0,85 = 261 · 321 · 397 · 2/0,80 = 235 · 288 · 354.
  // Valið 2/0,80: venjuleg síða vel undir 300 KB og þéttsetin tafla um 300–350 KB; letrið (líka smáa letrið) er skarpt í 400 dpi
  // nærmynd. Undir skala 2 (192 dpi) mýkist letrið á prenti, og undir 0,80 fer að sjást suð við stafina.
  const PDF = { skali: 2, gaedi: 0.8 };
  let leturP = null, jspdfP = null;
  const b64 = blob => new Promise((ok, nei) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = nei; r.readAsDataURL(blob); });
  const leturInnfellt = () => {
    if (leturP) return leturP;
    leturP = (async () => {
      const r = await fetch(LETUR); if (!r.ok) throw new Error('letur ' + r.status);
      const blokkir = (await r.text()).split('@font-face').slice(1).filter(b => /U\+0000|U\+0100/.test(b)).map(b => '@font-face' + b.slice(0, b.indexOf('}') + 1));
      return (await Promise.all(blokkir.map(async b => {
        const m = /url\(([^)]+)\)/.exec(b), s = await fetch(m[1].replace(/["']/g, '')); if (!s.ok) throw new Error('letur ' + s.status);
        return b.replace(m[1], await b64(await s.blob()));
      }))).join('');
    })().catch(e => { leturP = null; console.warn('[skjalasnid] letrið náðist ekki, kerfisletur notað', e); return ''; });
    return leturP;
  };
  const jspdf = () => {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve();
    // FRÁVIK: eigi síðan sinn hleðara (hubbinn: jsPDF + autotable af cdnjs; eyðublöðin: eintakið í repóinu) er hann notaður. Gamli
    // teiknarinn (varaleiðin) þarf autotable; sækti sniðið jsPDF sjálft á undan honum sæi hleðari hubbsins „jsPDF er til", sleppti
    // viðbótinni og varaleiðin félli á doc.autoTable (mælt í vafra 30.12.2026).
    if (typeof loadJsPdf === 'function') return Promise.resolve().then(() => loadJsPdf()).then(() => { if (!(window.jspdf && window.jspdf.jsPDF)) throw new Error('Gat ekki hlaðið PDF-einingunni.'); });
    if (jspdfP) return jspdfP;
    jspdfP = new Promise((ok, nei) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; s.onload = () => ok(); s.onerror = () => { jspdfP = null; nei(new Error('Gat ekki hlaðið PDF-einingunni.')); }; document.head.appendChild(s); });
    return jspdfP;
  };
  // Texti sem lendir utan við blaðið eða kortið sitt: hann sæist hvorki á prenti né í PDF. Skilar bútunum.
  const klippt = d => {
    const ut = [];
    d.querySelectorAll('.sida').forEach(s => {
      const haegri = s.getBoundingClientRect().right, nedst = s.querySelector('footer').getBoundingClientRect().top, g = d.createTreeWalker(s.querySelector('main'), 4); let t;
      while ((t = g.nextNode())) {
        if (!t.nodeValue.trim() || t.parentElement.closest('.les')) continue;
        const k = (t.parentElement.closest('.fl,.kort,.un,.ad>div,.drog') || s).getBoundingClientRect().right, r = d.createRange(); r.selectNodeContents(t);
        if ([].some.call(r.getClientRects(), q => q.bottom > nedst + 1 || q.right > Math.min(k, haegri) + 1)) ut.push(t.nodeValue.trim().slice(0, 60));
      }
    });
    return ut;
  };
  // FRÁVIK (textalag): textalagið er letrað með Helvetica (WinAnsi = cp1252), eins og gömlu jsPDF-skjölin. Allt sem cp1252 á stendur
  // ÓBREYTT (íslenskir stafir, – — „ “ … • € Š Ž …), svo lesarar fái sömu stafi úr nýja skjalinu og því gamla. Stafir utan þess
  // (− Ł Č ₂ …) eru umritaðir í næsta staf sem til er, annað verður „?" í stað rusls (í 602 aðeins – og ₂). Myndin sýnir alltaf rétta stafinn.
  const CP1252 = '\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178';
  const SER = { '\u0142': 'l', '\u0141': 'L', '\u0111': 'd', '\u0110': 'D', '\u0131': 'i', '\u2082': '2', '\u2212': '-', '\u2010': '-', '\u2011': '-', '\u2012': '-', '\u2015': '-', '\u201F': '"', '\u201B': "'" };
  const umrita = t => String(t).replace(/\u00A0|\u202F|\u2009/g, ' ')
    .replace(/[^\u0020-\u007E\u00A1-\u00FF]/g, c => { if (CP1252.indexOf(c) >= 0) return c; if (SER[c] != null) return SER[c]; const g = c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return /^[\u0020-\u007E\u00A1-\u00FF]+$/.test(g) ? g : '?'; });
  // FRÁVIK (línusmelling): bútar í sömu línu fá nákvæmlega sama y í textalaginu þótt letrið sé misstórt (12 px heiti og 19 px upphæð í
  // „Samtals með vsk"). Lesari sem tekur textann línu fyrir línu fær þá heiti og upphæð í SÖMU línu, eins og í gamla skjalinu.
  const LINA = 'tr,.sa .r,.gr>div,[data-lina]';
  // FRÁVIK (stærð, 30.12.2026): síða úr flötum litum og texta er geymd sem PNG með litaspjaldi (mest 128 litir) í stað JPEG: um helmingi minni
  // og textinn skarpari, svo PDF-pakki Kröfu yfirlits (12 kröfur, mest 4,3 MB) rúmi skjölin. Tekur ImageData, skilar PNG-bætum. Skilar null
  // þegar litirnir komast ekki í spjaldið (ljósmynd, teikning með litum) eða vafrinn á ekki CompressionStream: kallarinn notar þá JPEG.
  async function pngLitir(m) {
    if (typeof CompressionStream !== 'function') return null;
    const w = m.width, h = m.height, d = m.data, N = w * h, MEST = 128, fj = new Uint32Array(262144), r = new Uint32Array(262144), g = new Uint32Array(262144), b = new Uint32Array(262144);
    for (let i = 0, j = 0; i < N; i++, j += 4) { const k = (d[j] >> 2) << 12 | (d[j + 1] >> 2) << 6 | d[j + 2] >> 2; fj[k]++; r[k] += d[j]; g[k] += d[j + 1]; b[k] += d[j + 2]; }
    const hopar = []; for (let k = 0; k < 262144; k++) if (fj[k]) hopar.push([Math.round(r[k] / fj[k]), Math.round(g[k] / fj[k]), Math.round(b[k] / fj[k]), fj[k], k]);
    hopar.sort((x, y) => y[3] - x[3]);
    // Algengustu litirnir fyrst, en aldrei tveir nær hvor öðrum en þröskuldurinn: þannig kemst sjaldgæfur litur (rauður texti, hak) líka í spjaldið.
    const fjar = (x, y) => (x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2, spjald = [], i6 = new Set(), algengir = hopar.slice(0, 6000);
    for (const T of [2500, 900, 300, 60, 1]) for (const c of algengir) { if (spjald.length >= MEST) break; if (T > 60 && c[3] < 20) break; if (!i6.has(c[4]) && spjald.every(s => fjar(s, c) >= T)) { spjald.push(c); i6.add(c[4]); } }
    const upp = new Uint8Array(262144); let langt = 0;
    for (const c of hopar) { let best = 0, m2 = Infinity; for (let s = 0; s < spjald.length; s++) { const f = fjar(spjald[s], c); if (f < m2) { m2 = f; best = s; if (!f) break; } } upp[c[4]] = best; if (m2 > 600) langt += c[3]; }
    if (langt > N * 0.003) return null;
    const hratt = new Uint8Array((w + 1) * h);
    for (let y = 0, j = 0; y < h; y++) for (let x = 0, u = y * (w + 1) + 1; x < w; x++, j += 4) hratt[u + x] = upp[(d[j] >> 2) << 12 | (d[j + 1] >> 2) << 6 | d[j + 2] >> 2];
    const idat = new Uint8Array(await new Response(new Blob([hratt]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    const tafl = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; tafl[n] = c >>> 0; }
    const butur = (heiti, gogn) => { const u = new Uint8Array(12 + gogn.length), v = new DataView(u.buffer); v.setUint32(0, gogn.length); for (let i = 0; i < 4; i++) u[4 + i] = heiti.charCodeAt(i); u.set(gogn, 8);
      let c = 0xFFFFFFFF; for (let i = 4; i < 8 + gogn.length; i++) c = tafl[(c ^ u[i]) & 255] ^ (c >>> 8); v.setUint32(8 + gogn.length, (c ^ 0xFFFFFFFF) >>> 0); return u; };
    const ih = new Uint8Array(13), iv = new DataView(ih.buffer); iv.setUint32(0, w); iv.setUint32(4, h); ih[8] = 8; ih[9] = 3;
    const pl = new Uint8Array(spjald.length * 3); spjald.forEach((c, i) => { pl[i * 3] = c[0]; pl[i * 3 + 1] = c[1]; pl[i * 3 + 2] = c[2]; });
    const hlutar = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), butur('IHDR', ih), butur('PLTE', pl), butur('IDAT', idat), butur('IEND', new Uint8Array(0))];
    const ut = new Uint8Array(hlutar.reduce((a, x) => a + x.length, 0)); let u = 0; for (const x of hlutar) { ut.set(x, u); u += x.length; }
    return ut;
  }
  // `o`: { hvad: 'Skjalið', tom: villutexti, skali, gaedi }. Síða með data-pdf-texti="les" fær AÐEINS lestextann (.les, [data-les]) í textalagið;
  // það sem er merkt data-pdf="nei" fer aldrei í það. FRÁVIK (langsnið): síða með klasann ls er teiknuð 1123 × 794 og fær blað á hlið.
  async function pdfAfSkjali(d, o) {
    o = o || {};
    const stilar = [].map.call(d.querySelectorAll('style'), s => s.textContent).join('\n').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const sidur = [].slice.call(d.querySelectorAll('.sida')), S = o.skali || PDF.skali, mm = 210 / 793.7, erLs = s => /(^|\s)ls(\s|$)/.test(s.className);
    if (!sidur.length || sidur.some(x => !x.querySelector('main').children.length)) throw new Error(o.tom || 'Síða í skjalinu er tóm.');
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: erLs(sidur[0]) ? 'landscape' : 'portrait', compress: true });
    doc.setProperties({ title: d.title, author: 'Brunahólf ehf.' });
    for (let i = 0; i < sidur.length; i++) {
      const ls = erLs(sidur[i]), B = ls ? 1123 : 794, H = ls ? 794 : 1123;
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + B * S + '" height="' + H * S + '" viewBox="0 0 ' + B + ' ' + H + '"><foreignObject x="0" y="0" width="' + B + '" height="' + H + '"><body xmlns="http://www.w3.org/1999/xhtml"><style>' + stilar + '</style>' + new XMLSerializer().serializeToString(sidur[i]) + '</body></foreignObject></svg>';
      const mynd = new Image(); mynd.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await mynd.decode();
      await new Promise(ok => setTimeout(ok, 120));   // innfellt letur í SVG-mynd er tilbúið rétt á eftir decode()
      const cv = document.createElement('canvas'); cv.width = B * S; cv.height = H * S; const cx = cv.getContext('2d');
      cx.fillStyle = '#e9f0fa'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(mynd, 0, 0, cv.width, cv.height);
      const px = cx.getImageData(400 * S, 30 * S, 1, 1).data;   // hausinn er dökkblár: annað þýðir að ekkert teiknaðist
      if (!(px[0] < 60 && px[2] > 40 && px[2] < 140)) throw new Error((o.hvad || 'Skjalið') + ' teiknaðist autt. Endurhladdu síðuna og reyndu aftur.');
      if (i) doc.addPage('a4', ls ? 'landscape' : 'portrait');
      let png = null; try { png = await pngLitir(cx.getImageData(0, 0, cv.width, cv.height)); } catch (_) { png = null; }
      const jpg = () => cv.toDataURL('image/jpeg', o.gaedi || PDF.gaedi);
      png ? doc.addImage(png, 'PNG', 0, 0, ls ? 297 : 210, ls ? 210 : 297, undefined, 'FAST') : doc.addImage(jpg(), 'JPEG', 0, 0, ls ? 297 : 210, ls ? 210 : 297, undefined, 'FAST');
      const fra = sidur[i].getBoundingClientRect(), gongu = d.createTreeWalker(sidur[i], 4), les = sidur[i].getAttribute('data-pdf-texti') === 'les', iLinu = new Map(); let n;
      while ((n = gongu.nextNode())) {
        const t = n.nodeValue; if (!t.trim()) continue;
        if (les ? !n.parentElement.closest('.les,[data-les]') : n.parentElement.closest('[data-pdf="nei"]')) continue;
        // FRÁVIK frá 604: undir zoom (--z < 1) er fontSize ózoomuð en hnitin zoomuð (mælt í Chromium 30.12.2026); leturstærðin er því margfölduð með virku zoom.
        const st = d.defaultView.getComputedStyle(n.parentElement), px0 = (parseFloat(st.fontSize) || 12) * (n.parentElement.currentCSSZoom || 1), re = /\S+/g; let m, lina = null; const linur = [];
        while ((m = re.exec(t))) {
          const g = d.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); const r = g.getClientRects()[0]; if (!r) continue;
          if (lina && Math.abs(lina.y - r.bottom) < 3) lina.t += ' ' + m[0]; else linur.push(lina = { t: m[0], x: r.left, y: r.bottom });
        }
        const rod = les ? null : n.parentElement.closest(LINA); let ys = rod ? iLinu.get(rod) : null;
        if (rod && !ys) iLinu.set(rod, ys = []);
        doc.setFontSize(px0 * 0.75);
        linur.forEach(l => {
          let y = l.y - fra.top - px0 * 0.3;
          if (ys) { const f = ys.filter(v => Math.abs(v - y) < 6)[0]; if (f == null) ys.push(y); else y = f; }
          doc.text(umrita(l.t), (l.x - fra.left) * mm, y * mm, { renderingMode: 'invisible' });
        });
      }
    }
    return String(doc.output('datauristring')).split(',')[1];
  }
  // Hver skrifta fyrir sig (og <noscript>): efni sem stæði á milli tveggja skrifta má ekki hverfa.
  const anSkrifta = t => String(t).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<noscript>[\s\S]*?<\/noscript>/gi, '');
  // Skjalið í földum ramma í blaðbreidd (794 px, langsnið 1123 px), sniðið, og `fn(d)` fær það. Efni sem kemst ekki á blaðið stöðvar smíðina.
  async function iRamma(txt, fn) {
    const letur = await leturInnfellt(), ls = /class="sida ls"/.test(txt);
    const fr = document.createElement('iframe');
    fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1; fr.style.cssText = 'position:fixed;left:-9000px;top:0;width:' + (ls ? 1123 : 794) + 'px;height:' + (ls ? 794 : 1123) + 'px;border:0';
    try {
      await new Promise((ok, nei) => { fr.onload = ok; setTimeout(() => nei(new Error('Skjalið hlóðst ekki.')), 15000); fr.srcdoc = anSkrifta(txt).replace(/<link [^>]*>/, () => '<style>' + letur + '</style>'); document.body.appendChild(fr); });
      const d = fr.contentDocument;
      try { await Promise.all(['400', '500', '600', '700'].map(w => d.fonts.load(w + ' 12px Poppins', 'Þjónusta'))); } catch (_) {}
      snida(d);
      if (d.querySelector('.sida[data-of]')) throw new Error('Efnið kemst ekki á blaðið: eitt kort er stærra en heil síða.');
      // FRÁVIK: peningaskjöl mega ekki missa texta þegjandi út fyrir kort eða blað (of breið tafla). Þá kastar smíðin og gamla leiðin tekur við.
      const kl = klippt(d); if (kl.length) throw new Error('Texti lendir utan við blaðið: „' + kl[0] + '“');
      return await fn(d);
    } finally { fr.remove(); }
  }
  // Skilar base64 (án data:-forskeytis).
  async function pdf(html, o) {
    await jspdf();
    return iRamma(html, d => pdfAfSkjali(d, Object.assign({ hvad: 'Skjalið', tom: 'Síða í skjalinu er tóm.' }, PDF, o)));
  }
  async function pdfBlob(html, o) {
    const s = atob(await window.Skjalasnid.pdf(html, o)), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new Blob([u], { type: 'application/pdf' });
  }

  window.Skjalasnid = { virkt, villa, css, esc, thus, kr, les, nytt, kort, adilar, tafla, reitir, samtolur, texti, listi, hakalisti, undirskrift, myndreitur, athugasemd, ilagi, hak, strik, VID_OKKUR,
    sida, skjal, prenta, snida, anSkrifta, iRamma, klippt, umrita, pngLitir, PDF, LOGO, pdf, pdfBlob };
  return window.Skjalasnid;
}
