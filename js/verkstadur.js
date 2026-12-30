/* Verkstaður — mynd, heimilisfang, húsupplýsingar og teikningar per verkstað (Brunahólfs-hubbinn).
 *
 * 02.11.2026 (Agnar, Kröfu yfirlit): „vanti mynd þarna af heimilisfanginu og að það sé hægt að sjá betri upplýsingar og
 * teikningar af verkstaðnum eins og á slökkvitæki company profiles" — og svo: „setja húsnæðin í greiningu þarna, en ekki
 * slökkvitækjagreiningu, heldur aðalega að fá góðar teikningar, eða teikningarnar úr Ajour".
 *
 * Ein vél, tveir staðir: smámynd + gluggi í Kröfu yfirliti, og Viðskiptavinir · Greining (sami panill innfelldur).
 *   window.BhVerkstadur.hlada()               — sækir allar raðir verkstadur_info (smámyndir), málar á staðnum
 *   window.BhVerkstadur.smamynd(ws, titill)   — 84×54 hnappur (sama stærð með/án myndar — ekkert hopp)
 *   window.BhVerkstadur.mala()                — uppfærir smámyndir á staðnum
 *   window.BhVerkstadur.opna(ws, titill)      — gluggi
 *   window.BhVerkstadur.teikna(el, ws, opts)  — panillinn inn í gefinn hnút
 * Gögn: /api/verkstadur (tafla verkstadur_info + ajour_teikningar). Mynd og húsupplýsingar koma úr Slökkvitækja-föllunum
 * (husmynd = Street View/loftmynd, hus-upplysingar = landnr, hæðir, teikningar úr skjalasafni / map.is, landnr = leit) og eru
 * sóttar AÐEINS við smell — aldrei í lykkju. Ajour-teikningarnar setur luna-bridge/ajour-teikningar.js inn.
 */
(function () {
  'use strict';
  if (window.BhVerkstadur) return;
  const SLOKK = 'https://slokkvitaeki.netlify.app';
  // 16.12.2026: föll Slökkvitækis krefjast innskráningar og kakan fylgir ekki milli vefja. Þau eru því sótt um brúna
  // /api/sl-bru á ÞESSUM vef, sem ber kökuna áfram (netlify/functions/sl-bru.js).
  const BRU = '/api/sl-bru?f=';
  const teiknSlod = (u) => { const m = /^(?:https:\/\/slokkvitaeki\.netlify\.app)?\/\.netlify\/functions\/teikn-mynd\?(.+)$/.exec(String(u || '')); return m ? BRU + 'teikn-mynd&' + m[1] : u; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dmy = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const me = () => { try { return (typeof window.bhMe === 'function' ? window.bhMe() : '') || ''; } catch (_) { return ''; } };
  let VSI = (() => { try { return JSON.parse(localStorage.getItem('ky_vsi_cache') || '{}') || {}; } catch (_) { return {}; } })();   // skyndiminni; þjónninn ræður
  const geyma = () => { try { localStorage.setItem('ky_vsi_cache', JSON.stringify(VSI)); } catch (_) {} };

  async function hlada() {
    try {
      const r = await fetch('/api/verkstadur?all=1', { cache: 'no-store' }); if (!r.ok) return;
      const j = await r.json(); const m = {}; for (const x of (j.rows || [])) m[x.worksite_name] = x;
      VSI = m; geyma(); mala();
    } catch (_) {}
  }
  // Supabase-smækkun: ALLTAF resize=contain — width eitt sér SKER myndina (mælt 21.10.2026).
  const smaekka = (u, w) => /\/storage\/v1\/object\/public\//.test(u || '') ? u.replace('/storage/v1/object/public/', '/storage/v1/render/image/public/') + '?width=' + (w || 240) + '&resize=contain' : u;
  const imgMedVaraleid = (u, w) => `<img src="${esc(smaekka(u, w))}" alt="" loading="lazy" onerror="if(!this.dataset.f){this.dataset.f=1;this.src=${esc(JSON.stringify(u))}}">`;
  // Smámynd teikningar úr skjalasafni Reykjavíkur (18.11.2026 — villur #1306–#1427, „Náði ekki í img", 28 raðir á tveimur vikum).
  // RÓTIN: hus-upplysingar skilar `thumb` sem beinni FotoWeb-slóð (…/fotoweb/cache/v2/…<lykill>.jpg) og safnið skiptir um
  // lykilinn á 1–2 dögum. MÆLT 18.11: 12 af 13 geymdum slóðum (frá 02.10 til 16.11) svara 404, aðeins sú frá 17.11 svarar 200.
  // Slóðin var geymd í verkstadur_info.teikningar og sett beint í <img> → auður rammi og ein villuröð per mynd.
  // LAGFÆRING: nota og geyma ENGA FotoWeb-cache-slóð. `infoUrl` er varanlegur permalink; Slökkvitækja-fallið teikn-mynd flettir
  // forskoðuninni upp í hvert sinn (?staerd=N — sama leið og séruppdrættir fengu 05.11.2026) og svarið liggur í varanlegu
  // CDN-minni í ár. Gamlar raðir með dauðu `thumb` lagast því án þess að gögnum sé breytt.
  // Náist myndin samt ekki (safnið niðri) kemur staðgengill í stað brotinnar myndar; tengillinn á blaðið virkar áfram.
  const FOTOWEB_CACHE = /\/fotoweb\/cache\//i;
  const RVK_PERMALINK = /^https:\/\/skjalasafn\.reykjavik\.is\/fotoweb\/archives\/.+\.info$/i;
  const anCacheSlodar = (u) => (u && !FOTOWEB_CACHE.test(String(u))) ? String(u) : null;
  const teiknSmamynd = (t) => {
    const info = String((t && t.infoUrl) || '');
    if (RVK_PERMALINK.test(info)) return BRU + 'teikn-mynd&staerd=400&url=' + encodeURIComponent(info);
    return anCacheSlodar(t && t.thumb) || '';
  };
  const teiknMynd = (t) => {
    const u = teiknSmamynd(t);
    return u
      ? `<img src="${esc(u)}" alt="" loading="lazy" onerror="var s=document.createElement('span');s.className='kyvs-pdf';s.textContent='Mynd vantar';this.replaceWith(s)">`
      : '<span class="kyvs-pdf">PDF</span>';
  };
  const myndUrl = (ws) => (VSI[ws] && VSI[ws].mynd_url) || '';
  const inni = (ws) => myndUrl(ws) ? imgMedVaraleid(myndUrl(ws), 240) : '<span>＋ mynd</span>';
  function smamynd(ws, titill) {
    if (!ws) return '<span class="ky-wsm ky-wsm-tomt" aria-hidden="true"></span>';
    return `<button type="button" class="ky-wsm${myndUrl(ws) ? ' med' : ''}" data-wsm="${esc(ws)}" data-u="${esc(myndUrl(ws))}" title="${esc(titill || ws)} — mynd, heimilisfang og teikningar">${inni(ws)}</button>`;
  }
  // Borði fyrirtækis (02.11.2026, Agnar: „setja það í fyrirtækja bannerinn, og leyfa að ég skipti um mynd"): ein mynd per
  // fyrirtækjaspjald — fyrsti verkstaður þess sem á mynd, annars fyrsti verkstaðurinn. data-wsl geymir alla (flögur í glugganum).
  const bestur = (wsl) => wsl.find((w) => myndUrl(w)) || wsl[0];
  function bordi(wsl, titill) {
    wsl = (wsl || []).filter(Boolean); if (!wsl.length) return '';
    const ws = bestur(wsl);
    return `<button type="button" class="ky-wsm ky-wsb${myndUrl(ws) ? ' med' : ''}" data-wsm="${esc(ws)}" data-wsl="${esc(wsl.join('~'))}" data-u="${esc(myndUrl(ws))}" title="${esc(titill || wsl.join(', '))} — mynd, heimilisfang og teikningar">${myndUrl(ws) ? imgMedVaraleid(myndUrl(ws), 320) : '<span>＋ mynd</span>'}</button>`;
  }
  function mala() {
    document.querySelectorAll('.ky-wsm[data-wsm]').forEach((b) => {
      if (b.dataset.wsl) b.dataset.wsm = bestur(b.dataset.wsl.split('~'));
      const ws = b.dataset.wsm, u = myndUrl(ws);
      if (b.dataset.u === u) return; b.dataset.u = u; b.classList.toggle('med', !!u);
      b.innerHTML = u ? imgMedVaraleid(u, b.dataset.wsl ? 320 : 240) : '<span>＋ mynd</span>';
    });
  }
  // Eigin mynd: skrá, líming (Ctrl+V) eða dregin inn → minnkuð í vafranum (lengsta hlið 1600 px, JPEG) → /api/verkstadur 'mynd'.
  function minnka(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.86).split(',')[1]);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Myndin opnaðist ekki')); };
      img.src = url;
    });
  }
  async function eiginMynd(ws, file) {
    if (!file || !/^image\//.test(file.type || '')) throw new Error('Þetta er ekki mynd');
    const b64 = await minnka(file);
    const d = new Date(), dags = String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear();
    return vista({ action: 'mynd', ws, mynd: { b64, type: 'image/jpeg', heimild: 'handvirkt', texti: 'Eigin mynd' + (me() ? ' · ' + me() : '') + ' · ' + dags } });
  }
  // Tillaga að heimilisfangi úr nafni verkstaðar („Skùlagata 26" → „Skúlagata 26", „Hnjúkamói 9Þorlákshöfn" → „Hnjúkamói 9").
  function tillaga(ws) {
    const s = String(ws || '').normalize('NFC').replace(/[ùû]/g, 'ú').replace(/[òô]/g, 'ó').replace(/[ìî]/g, 'í').replace(/[àâ]/g, 'á').replace(/[èê]/g, 'é').trim();
    const m = /^([A-Za-zÁÐÉÍÓÚÝÞÆÖáðéíóúýþæö .-]+?)\s+(\d{1,4}[A-Za-z]?)(?![\d])/.exec(s);
    return m ? (m[1].trim() + ' ' + m[2]) : '';
  }
  // Landeignaskrá: „Skúlagata 26 (101) - L 101118" → {gata, postnr, landnr}
  async function leit(q) {
    const r = await fetch(BRU + 'landnr&leit=' + encodeURIComponent(q)); const j = await r.json().catch(() => ({}));
    const seen = new Set(), out = [];
    for (const x of (j.results || [])) {
      const m = /^(.+?)\s*\((\d{3})\)\s*-\s*L\s*(\d+)/.exec(String(x.label || '')); if (!m) continue;
      const k = m[1].toLowerCase() + '|' + m[2]; if (seen.has(k)) continue; seen.add(k);
      out.push({ gata: m[1].trim(), postnr: m[2], landnr: m[3] });
    }
    return out;
  }
  async function vista(body) {
    const r = await fetch('/api/verkstadur', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ by: me() }, body)) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.row) throw new Error(j.error || ('HTTP ' + r.status));
    const { teikningar, ...an } = j.row; VSI[j.row.worksite_name] = an; geyma(); mala();
    return j;
  }
  async function saekja(ws, heimilisfang, heimild, nyMynd) {
    const hu = await fetch(BRU + 'hus-upplysingar&heimilisfang=' + encodeURIComponent(heimilisfang)).then((r) => r.json()).catch(() => ({}));
    const e = hu.eign || null;
    const fullt = e && e.label ? (e.label + (e.postnr ? ', ' + e.postnr : '')) : heimilisfang;
    const hm = await fetch(BRU + 'husmynd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: fullt }) }).then((r) => r.json()).catch(() => ({}));
    const res = (hu.results || []).map((t) => ({ filename: t.filename, infoUrl: t.infoUrl, thumb: anCacheSlodar(t.thumb), lysing: t.lysing || '', tegund: t.tegund || '', dags: t.dags || '', haed: t.haed || [], stig: t.stig || [], grunnmynd: !!t.grunnmynd, urelt: !!t.urelt }));
    res.sort((a, b) => (a.urelt - b.urelt) || (b.grunnmynd - a.grunnmynd) || String(b.dags).localeCompare(String(a.dags)));
    const body = { action: 'vista', ws, heimilisfang, heimilisfang_heimild: heimild,
      nytt_heimilisfang: ((VSI[ws] || {}).heimilisfang || '') !== heimilisfang,
      hus: { eign: e, tillogur: hu.tillogur || {}, teikningar: hu.teikningar || {}, heimild: hu.heimild || null },
      teikningar: res.slice(0, 60),
      mynd: hm && hm.ok && hm.image ? { b64: hm.image, type: hm.contentType, heimild: hm.heimild, texti: hm.attribution || '' } : null };
    if ((VSI[ws] || {}).mynd_heimild === 'handvirkt' && !nyMynd) delete body.mynd;   // eigin mynd víkur ekki fyrir götumynd nema beðið sé um það
    return vista(body);
  }

  const nafnAn = (s) => String(s || '').replace(/\.(pdf|jpe?g|png)$/i, '').trim();
  function ajourHtml(a) {
    if (!a) return '';
    const vk = a.verkefni || [], valin = a.valin || [], tk = a.teikningar || [];
    const val = `<select class="kyvs-ajsel" title="Ajour-verkefni verkstaðarins"><option value="">${valin.length ? 'Sjálfvirkt: ' + esc(valin.map((x) => x.project_name).join(', ')) : 'Ekkert Ajour-verkefni fannst — veldu'}</option>${vk.map((x) => `<option value="${esc(x.project_id)}"${a.handvalid === x.project_id ? ' selected' : ''}>${esc(x.project_name)} (${x.n})</option>`).join('')}</select>`;
    const grid = tk.length ? '<div class="kyvs-ajgrid">' + tk.map((t) => `<a class="kyvs-aj" href="${esc(t.mynd_url || '#')}" target="_blank" rel="noopener" title="${esc(nafnAn(t.nafn))}${t.w ? ' · ' + t.w + '×' + t.h : ''}">${t.mynd_url ? imgMedVaraleid(t.mynd_url, 520) : '<span class="kyvs-pdf">Mynd vantar</span>'}<span class="kyvs-tl">${esc(nafnAn(t.nafn) || 'Teikning')}</span><span class="kyvs-td">${valin.length > 1 ? esc(t.project_name) + ' · ' : ''}${t.n_skraningar || 0} skráningar · ${t.n_klarad || 0} kláraðar${t.sidast ? ' · síðast ' + esc(dmy(t.sidast)) : ''}</span></a>`).join('') + '</div>' : '';
    return `<div class="kyvs-th"><span class="kyvs-l">Teikningar úr Ajour</span><span>${tk.length ? tk.length + ' vinnuteikningar' : '<span style="color:var(--muted)">engar</span>'}</span>${val}</div>${grid}`;
  }

  // Brunahólfun (03.11.2026, Agnar: „betri teikningar og upplýsingar um verkstaðina … með meiri áherslu á brunaveggjaleit,
  // brunahólfun og þannig"): verkstaður með slokk_company_id á teikningaborð í Slökkvitæki (teikning_bord) — hér birtast
  // hæðirnar skornar að húsinu (sama skurður og Teikningin) með tölum úr brunahólfuninni: EI-merki úr textalagi aðaluppdrátta,
  // eldveggir og brunahólf sem 3D-vél Teikningar reiknar (hus.brunaholfun = síðasta mæling; borðið sjálft ræður þegar
  // Teikningin hefur vistað eldveggi/hólf). Spjald opnar Teikninguna í Slökkvitæki → 3D → „Brunahólf".
  // Mælingin býr í sér dálki (verkstadur_info.brunaholfun) — „Skrá heimilisfang" skiptir hus út og má ekki þurrka hana.
  // „＋ Stofna teikningaborð" (mál #1464, 11.11.2026, valkostur 1): verkstaður án teikningaborðs fær hnapp sem opnar heiti-reit
  // og „Vista". Vista → /api/verkstadur {action:'stofna_bord'} býr til falið félag í Slökkvitæki (kt Brunahólfs, ekki í þjónustu)
  // og tengir það verkstaðnum (slokk_company_id) — sama snið og Skúlagata 26 (#1910) var sett upp í höndunum. Þjónninn tvítekur
  // aldrei: verkstaður sem á félag fær það aftur, og sama nafn/heimilisfang á kt Brunahólfs endurnýtir röðina.
  function stofnaHtml(ws, v) {
    const heimili = !!(v && v.heimilisfang);
    return `<div class="kyvs-th" data-vs-bord><span class="kyvs-l">Brunahólfun</span><span style="color:var(--muted)">ekkert teikningaborð</span>${heimili
      ? '<button type="button" class="kyvs-btn" data-vs="stofna-bord" title="Býr til falið félag í Slökkvitæki svo Teikningin (hæðir, eldveggir, brunahólf) virki fyrir þennan verkstað">＋ Stofna teikningaborð</button>'
      : '<button type="button" class="kyvs-btn" disabled title="Teikningin sækir hæðirnar eftir heimilisfanginu">＋ Stofna teikningaborð — skráðu heimilisfang fyrst</button>'}</div>
      <div class="kyvs-leit" data-vs-bordform hidden><input type="text" class="kyvs-in" data-vs-bordheiti maxlength="100" value="${esc('Brunahólf - ' + (tillaga(ws) || ws))}" title="Heiti félagsins í Slökkvitæki"><button type="button" class="kyvs-btn" data-vs="vista-bord">Vista</button><button type="button" class="kyvs-btn" data-vs="haetta-bord">Hætta við</button></div>`;
  }
  function brunaholfunHtml(bord, bh) {
    bh = bh || null;
    if (!bord && !bh) return '';
    const haedir = (bord && bord.haedir) || [];
    const snap = (bh && bh.haedir) || [];
    const tala = (h) => { const s = snap.find((x) => x.nafn === h.nafn) || {}; return { ei: s.ei, eld: h.eldveggir > 0 ? h.eldveggir : s.eldveggir, holf: h.holf > 0 ? h.holf : s.holf, hurdir: s.hurdir, ath: s.ath }; };
    const slod = bord ? `${SLOKK}/#company/${bord.company_id}` : '';
    const kort = haedir.map((h) => {
      const f = h.frum || {}, s = h.skurdur || {}, t = tala(h);
      const ok = f.b > 0 && s.w > 0 && s.h > 0;
      const mynd = h.image_url ? `<div class="kyvs-bhm" style="padding-top:${ok ? (s.h / s.w * 100).toFixed(1) : 70}%"><img src="${esc(/teikn-mynd\?/.test(h.image_url) ? teiknSlod(h.image_url) : /^https?:/.test(h.image_url) ? h.image_url : SLOKK + h.image_url)}" alt="" loading="lazy" style="${ok ? `width:${(f.b / s.w * 100).toFixed(2)}%;left:${(-s.x / s.w * 100).toFixed(2)}%;top:${(-s.y / s.h * 100).toFixed(2)}%` : 'width:100%;left:0;top:0'}"></div>` : '<div class="kyvs-bhm"></div>';
      const tolur = t.ei != null ? `<span class="kyvs-bhei">${esc(t.ei)} EI-merki</span> · ${esc(t.eld || 0)} eldveggir · <b>${esc(t.holf || 0)} brunahólf</b>${t.hurdir != null ? ' · ' + esc(t.hurdir) + ' hurðir' : ''}` : `<span style="color:var(--muted)">${esc(t.ath || 'ekki mælt')}</span>`;
      return `<a class="kyvs-bh" href="${esc(slod)}" target="_blank" rel="noopener" title="${esc(h.nafn)} — opna Teikninguna í Slökkvitæki (3D → Brunahólf)">${mynd}<span class="kyvs-tl">${esc(h.nafn)}</span><span class="kyvs-td">${tolur}</span></a>`;
    }).join('');
    const sam = snap.filter((x) => x.ei != null);
    const yfir = sam.length ? `${sam.reduce((a, x) => a + (x.ei || 0), 0)} EI-merki · ${sam.reduce((a, x) => a + (x.holf || 0), 0)} brunahólf á ${sam.length} hæðum${bh.maelt ? ' · mælt ' + esc(dmy(bh.maelt)) : ''}` : (haedir.length ? haedir.length + ' hæðir' : (bord && bord.tomt ? 'Teikningaborð til — engar hæðir enn. Opnaðu Teikninguna, sæktu hæðirnar og vistaðu.' : ''));
    return `<div class="kyvs-th"><span class="kyvs-l">Brunahólfun</span><span>${yfir || '<span style="color:var(--muted)">ekkert teikningaborð</span>'}</span>${slod ? `<a class="kyvs-lk" href="${esc(slod)}" target="_blank" rel="noopener" title="${esc(bh && bh.adferd ? bh.adferd : 'Teikning í Slökkvitæki')}">Opna Teikningu (3D · Brunahólf) ↗</a>` : ''}</div>${kort ? `<div class="kyvs-bhgrid">${kort}</div>` : ''}`;
  }

  async function teikna(el, ws, opts) {
    opts = opts || {};
    el.innerHTML = '<div class="kyvs-st">Sæki…</div>';
    let row = null, aj = null, bord = null;
    try { const r = await fetch('/api/verkstadur?ws=' + encodeURIComponent(ws), { cache: 'no-store' }); const j = await r.json(); row = j.row || null; aj = j.ajour || null; bord = j.bord || null; } catch (_) {}
    const syna = (st) => {
      const v = row || {}, hus = v.hus || {}, e = hus.eign || {}, til = hus.tillogur || {}, tk = hus.teikningar || {}, tl = v.teikningar || [];
      const rvk = e.svfnr === '0000';
      const kort = v.heimilisfang ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((e.label ? e.label + ', ' + (e.postnr || '') : v.heimilisfang) + ' Ísland') : '';
      const flis = [e.landnr ? 'Landnr. L' + esc(e.landnr) : '', til.haedir ? esc(til.haedir) + ' hæðir' : '', til.kjallari === 'yes' ? 'kjallari' : '', til.jardhaed === 'yes' ? 'jarðhæð' : '', til.ris === 'yes' ? 'ris' : '']
        .filter(Boolean).map((x) => `<span class="kyvs-f">${x}</span>`).join('');
      const tHtml = tl.slice(0, 24).map((t) => `<a class="kyvs-tk${t.urelt ? ' urelt' : ''}" href="${esc(t.infoUrl || '#')}" target="_blank" rel="noopener" title="${esc([t.tegund, t.lysing, t.dags].filter(Boolean).join(' · '))}">${teiknMynd(t)}<span class="kyvs-tl">${esc(t.lysing || t.filename || 'Teikning')}</span><span class="kyvs-td">${esc(t.dags ? dmy(t.dags) : '')}${t.urelt ? ' · úrelt' : ''}</span></a>`).join('');
      el.innerHTML = `
        <div class="kyvs-efst${opts.innfellt ? ' innf' : ''}">
          <div class="kyvs-vinstri">
            <div class="kyvs-mynd${v.mynd_url ? '' : ' tom'}" data-vs-drop>${v.mynd_url ? `<img src="${esc(v.mynd_url)}" alt="">` : `<div class="kyvs-engin">${v.heimilisfang ? (v.mynd_heimild === 'engin' ? 'Engin mynd fannst af þessu húsi — settu inn eigin mynd' : 'Mynd ekki sótt enn') : 'Skráðu heimilisfang til að sækja mynd og teikningar — eða settu inn eigin mynd'}</div>`}${v.mynd_texti ? `<span class="kyvs-attr">${esc(v.mynd_texti)}</span>` : ''}</div>
            <div class="kyvs-myndtak"><label class="kyvs-btn" title="Velja mynd úr tölvunni eða símanum">📷 ${v.mynd_url ? 'Skipta um mynd' : 'Setja inn mynd'}<input type="file" accept="image/*" hidden data-vs-skra></label>${v.mynd_heimild === 'handvirkt' && v.heimilisfang ? '<button type="button" class="kyvs-btn" data-vs="gotumynd" title="Sækja götumynd af heimilisfanginu í stað eigin myndar">Nota götumynd</button>' : ''}<span class="kyvs-hint">eða límdu skjáskot (Ctrl+V) / dragðu mynd á reitinn</span></div>
          </div>
          <div class="kyvs-hlid">
            <div class="kyvs-adr"><span class="kyvs-l">Heimilisfang</span><b>${v.heimilisfang ? esc(e.label ? e.label + (e.postnr ? ', ' + e.postnr : '') : v.heimilisfang) : '<span style="color:var(--muted);font-weight:500">óskráð</span>'}</b>${kort ? `<a href="${esc(kort)}" target="_blank" rel="noopener" class="kyvs-lk">Kort ↗</a>` : ''}<button type="button" class="kyvs-btn" data-vs="breyta">✎ ${v.heimilisfang ? 'Breyta' : 'Skrá heimilisfang'}</button></div>
            <div class="kyvs-leit" hidden><input type="text" class="kyvs-in" placeholder="t.d. Skúlagata 26" value="${esc(v.heimilisfang || tillaga(ws))}"><button type="button" class="kyvs-btn" data-vs="leita">Leita</button><div class="kyvs-cand"></div></div>
            ${flis ? `<div class="kyvs-flis">${flis}</div>` : ''}
          </div>
        </div>
        ${(bord || v.brunaholfun) ? brunaholfunHtml(bord, v.brunaholfun) : stofnaHtml(ws, v)}
        ${ajourHtml(aj)}
        ${v.heimilisfang ? `<div class="kyvs-th"><span class="kyvs-l">Teikningar úr ${rvk ? 'skjalasafni' : 'kortasjá'}</span>${tk.fjoldi ? `<span>${tk.gildandi != null ? esc(tk.gildandi) + ' gildandi af ' : ''}${esc(tk.fjoldi)}${tk.grunnmyndir ? ' · ' + esc(tk.grunnmyndir) + ' grunnmyndir' : ''}${hus.heimild ? ' · ' + esc(String(hus.heimild).split(' · ')[0]) : ''}</span>` : '<span style="color:var(--muted)">engar fundust</span>'}${rvk && e.landnr ? `<a class="kyvs-lk" target="_blank" rel="noopener" href="https://skjalasafn.reykjavik.is/fotoweb/archives/5000-A%C3%B0aluppdr%C3%A6ttir/?q=${encodeURIComponent(e.landnr)}">Allar í skjalasafni ↗</a>` : ''}</div>
          ${tHtml ? `<div class="kyvs-tgrid">${tHtml}</div>${tl.length > 24 ? `<div class="kyvs-st">${tl.length - 24} til viðbótar — sjá allar í skjalasafninu/kortasjánni.</div>` : ''}` : ''}` : ''}
        <div class="kyvs-st" data-vs-st>${st || ''}</div>
        <div class="kyvs-fot">${v.heimilisfang ? '<button type="button" class="kyvs-btn" data-vs="aftur" title="Sækja mynd og teikningar aftur">↻ Sækja aftur</button>' : ''}${opts.onLoka ? '<button type="button" class="kyvs-btn" data-vs="loka">Loka</button>' : ''}</div>`;
      const q = (s) => el.querySelector(s);
      if (opts.onLoka) q('[data-vs="loka"]').onclick = opts.onLoka;
      const leitBox = q('.kyvs-leit'), inp = q('.kyvs-in'), cand = q('.kyvs-cand'), $st = q('[data-vs-st]');
      const keyra = async (adr, heimild) => {
        $st.style.color = 'var(--muted)'; $st.textContent = 'Sæki mynd, húsupplýsingar og teikningar fyrir ' + adr + '…';
        el.querySelectorAll('.kyvs-btn').forEach((x) => { x.disabled = true; });
        try { const j = await saekja(ws, adr, heimild); row = j.row; syna(row.mynd_url ? '✓ Vistað' : '✓ Vistað — engin mynd fannst af húsinu'); }
        catch (err) { syna('<span style="color:var(--red)">✗ ' + esc(err.message || err) + '</span>'); }
      };
      const leita = async () => {
        const qq = inp.value.trim(); if (!qq) return;
        cand.innerHTML = '<span class="kyvs-st">Leita í Landeignaskrá…</span>';
        let c = []; try { c = await leit(qq); } catch (_) {}
        // Eitt nákvæmt staðfang (gata + númer, og póstnúmer ef slegið inn) → sótt strax; annars velur notandinn.
        const qg = qq.replace(/,.*$/, '').trim().toLowerCase(), qp = (/,\s*(\d{3})/.exec(qq) || [])[1];
        const nak = c.filter((x) => x.gata.toLowerCase() === qg && (!qp || x.postnr === qp));
        if (nak.length === 1) { keyra(nak[0].gata + ', ' + nak[0].postnr, 'handvirkt'); return; }
        cand.innerHTML = c.length ? c.slice(0, 8).map((x) => `<button type="button" class="kyvs-btn kyvs-c" data-a="${esc(x.gata + ', ' + x.postnr)}">${esc(x.gata)} <span style="color:var(--muted)">(${esc(x.postnr)})</span></button>`).join('') : '<span class="kyvs-st">Ekkert fannst — prófaðu götuheiti og húsnúmer, t.d. „Laugavegur 170".</span>';
        cand.querySelectorAll('.kyvs-c').forEach((x) => { x.onclick = () => keyra(x.dataset.a, 'handvirkt'); });
      };
      q('[data-vs="breyta"]').onclick = () => { leitBox.hidden = !leitBox.hidden; if (!leitBox.hidden) { inp.focus(); inp.select(); } };
      q('[data-vs="leita"]').onclick = leita;
      inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); leita(); } });
      const aft = q('[data-vs="aftur"]'); if (aft) aft.onclick = () => keyra(row.heimilisfang, row.heimilisfang_heimild || 'handvirkt');
      const got = q('[data-vs="gotumynd"]');
      if (got) got.onclick = async () => {
        $st.style.color = 'var(--muted)'; $st.textContent = 'Sæki götumynd…';
        el.querySelectorAll('.kyvs-btn').forEach((x) => { x.disabled = true; });
        try { const j = await saekja(ws, row.heimilisfang, row.heimilisfang_heimild || 'handvirkt', true); row = j.row; syna(row.mynd_url ? '✓ Götumynd sett inn' : '✓ Engin götumynd fannst — eigin mynd fjarlægð'); }
        catch (err) { syna('<span style="color:var(--red)">✗ ' + esc(err.message || err) + '</span>'); }
      };
      const setjaMynd = async (file) => {
        $st.style.color = 'var(--muted)'; $st.textContent = 'Vista mynd…';
        try { const j = await eiginMynd(ws, file); row = Object.assign({}, row || {}, j.row, { teikningar: (row || {}).teikningar }); syna('✓ Mynd vistuð — hún birtist á öllum vélum'); }
        catch (err) { $st.style.color = 'var(--red)'; $st.textContent = '✗ ' + (err.message || err); }
      };
      const skra = q('[data-vs-skra]'); if (skra) skra.onchange = () => { if (skra.files && skra.files[0]) setjaMynd(skra.files[0]); };
      const drop = q('[data-vs-drop]');
      if (drop) {
        drop.addEventListener('dragover', (ev) => { ev.preventDefault(); drop.classList.add('dragar'); });
        drop.addEventListener('dragleave', () => drop.classList.remove('dragar'));
        drop.addEventListener('drop', (ev) => { ev.preventDefault(); drop.classList.remove('dragar'); const f = [...((ev.dataTransfer || {}).files || [])].find((x) => /^image\//.test(x.type)); if (f) setjaMynd(f); });
      }
      // Líming: aðeins meðan panillinn sést og ekki þegar skrifað er í reit (heimilisfangið). Ein hlustun per panil.
      if (!el._limHlustar) {
        el._limHlustar = true;
        const lim = (ev) => {
          if (!el.isConnected) { document.removeEventListener('paste', lim); return; }
          if (!el.offsetParent || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) return;
          const f = [...((ev.clipboardData || {}).items || [])].map((i) => (i.kind === 'file' ? i.getAsFile() : null)).find((x) => x && /^image\//.test(x.type));
          if (f) { ev.preventDefault(); el._setjaMynd(f); }
        };
        document.addEventListener('paste', lim);
      }
      el._setjaMynd = setjaMynd;
      const sb = q('[data-vs="stofna-bord"]'), bform = q('[data-vs-bordform]');
      if (sb && bform) {
        const bheiti = q('[data-vs-bordheiti]');
        sb.onclick = () => { bform.hidden = false; bheiti.focus(); bheiti.select(); };
        q('[data-vs="haetta-bord"]').onclick = () => { bform.hidden = true; };
        const vistaBord = async () => {
          const heiti = bheiti.value.trim(); if (!heiti) { bheiti.focus(); return; }
          $st.style.color = 'var(--muted)'; $st.textContent = 'Stofna teikningaborð…';
          el.querySelectorAll('.kyvs-btn').forEach((x) => { x.disabled = true; });
          try {
            const r = await fetch('/api/verkstadur', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'stofna_bord', ws, heiti, by: me() }) });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || !j.company_id) throw new Error(j.error || ('HTTP ' + r.status));
            // Lesið til baka af þjóninum — borðið birtist aðeins ef verkstaðurinn ber nú félagið.
            const g = await fetch('/api/verkstadur?ws=' + encodeURIComponent(ws), { cache: 'no-store' }); const jg = await g.json();
            row = jg.row || row; aj = jg.ajour || aj; bord = jg.bord || null;
            if (!bord || +bord.company_id !== +j.company_id) throw new Error('vistað, en verkstaðurinn las ekki félagið til baka');
            syna(j.til ? '✓ Verkstaðurinn átti þegar teikningaborð (#' + j.company_id + ')' : '✓ Teikningaborð ' + (j.endurnytt ? 'tengt (félag #' : 'stofnað (félag #') + j.company_id + ') — opnaðu Teikninguna og sæktu hæðirnar');
          } catch (err) { syna('<span style="color:var(--red)">✗ ' + esc(err.message || err) + '</span>'); }
        };
        q('[data-vs="vista-bord"]').onclick = vistaBord;
        bheiti.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); vistaBord(); } if (ev.key === 'Escape') { ev.stopPropagation(); bform.hidden = true; } });
      }
      const ajs = q('.kyvs-ajsel');
      if (ajs) ajs.onchange = async () => {
        $st.style.color = 'var(--muted)'; $st.textContent = 'Vista Ajour-verkefni…';
        try {
          await vista({ action: 'ajour', ws, ajour_project_id: ajs.value || null });
          const r = await fetch('/api/verkstadur?ws=' + encodeURIComponent(ws), { cache: 'no-store' }); const j = await r.json(); row = j.row || row; aj = j.ajour || null; syna('✓ Vistað');
        } catch (err) { $st.style.color = 'var(--red)'; $st.textContent = '✗ ' + (err.message || err); }
      };
      if (!v.heimilisfang) { leitBox.hidden = false; if (inp.value) leita(); else inp.focus(); }
    };
    syna('');
  }

  // opts.wsl: allir verkstaðir fyrirtækisins → flögur í haus gluggans; opts.titill(ws) gefur birtingarheitið.
  function opna(ws, titill, opts) {
    opts = opts || {};
    const wsl = (opts.wsl || []).filter(Boolean);
    const heiti = (w) => (typeof opts.titill === 'function' ? opts.titill(w) : (w === ws ? (titill || w) : w));
    const old = document.getElementById('ky-vs-modal'); if (old) old.remove();
    const w = document.createElement('div'); w.id = 'ky-vs-modal';
    w.style.cssText = 'position:fixed;inset:0;z-index:100080;background:rgba(10,10,9,.55);display:flex;align-items:center;justify-content:center;padding:16px';
    w.innerHTML = `<div class="kyvs"><div class="kyvs-h"><div style="min-width:0"><div class="kyvs-t"></div><div class="kyvs-s">Verkstaður${opts.fyrirtaeki ? ' · ' + esc(opts.fyrirtaeki) : ''}</div>${wsl.length > 1 ? `<div class="kyvs-wsl">${wsl.map((x) => `<button type="button" class="kyvs-btn" data-vs-ws="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}</div><button type="button" class="kyvs-x" title="Loka">×</button></div><div class="kyvs-b"></div></div>`;
    document.body.appendChild(w);
    const close = () => w.remove();
    w.addEventListener('click', (e) => { if (e.target === w) close(); });
    w.querySelector('.kyvs-x').addEventListener('click', close);
    w.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    const syna = (x) => {
      w.querySelector('.kyvs-t').textContent = heiti(x);
      w.querySelectorAll('[data-vs-ws]').forEach((b) => b.classList.toggle('on', b.dataset.vsWs === x));
      teikna(w.querySelector('.kyvs-b'), x, { onLoka: close });
    };
    w.querySelectorAll('[data-vs-ws]').forEach((b) => { b.onclick = () => syna(b.dataset.vsWs); });
    syna(ws);
  }

  // info(ws): röð verkstaðarins úr skyndiminninu (heimilisfang, mynd) — Viðskiptavinir · Staðir & teikningar (03.11.2026)
  window.BhVerkstadur = { hlada, smamynd, bordi, mala, opna, teikna, mynd: myndUrl, tillaga, info: (ws) => VSI[ws] || null, teiknSmamynd };
})();
