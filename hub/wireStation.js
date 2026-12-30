/* hub/wireStation.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ wireStation

// ── Skýrslu-stöð (report → site matching board) — wiring shared by Bakendi + Skýrslu-stöð flipi.
// Extracted from renderBakendi so renderSkyrslustod (einangraður flipi, embed-hæfur) getur endurnýtt
// nákvæmlega sama borð. Notar aðeins global (escapeHtml, fetch, location.hash) — engar renderBakendi-locals.
function wireStation(){
    const $co = document.getElementById('bk-st-company');
    const $reload = document.getElementById('bk-st-reload');
    const $search = document.getElementById('bk-st-search');
    const $st = document.getElementById('bk-st-status');
    const $board = document.getElementById('bk-st-board');
    if (!$co || !$board) return;
    let LOCS = [], DOCS = [], COMPANY = null, GLOBAL = null;
    const esc = s => escapeHtml(String(s == null ? '' : s));
    const rerender = () => { if (GLOBAL) renderGlobal(); else renderBoard(); };
    const setSt = (m, c) => { $st.textContent = m || ''; $st.style.color = c || 'var(--muted)'; };

    // ── Leit í fyrirtækjavalinu (2026-09-02, ósk Agnars) ──────────────────────
    // Innbyggt <select> með ~600 færslum er ónothæft á síma: valgluggi símans er
    // hrein skrunlist ÁN leitar. Reiturinn síar því OPTIONS-in sjálf — sama
    // native-fellivalið, bara stutt. Ekkert nýtt viðmót að læra.
    //
    // Samanburður er BRODDLAUS: „husfelagid" á að finna „Húsfélagið". NFD strípar
    // brodda af á/é/í/ó/ú/ý og tvípunkt af ö — en ð/þ/æ eru SJÁLFSTÆÐIR bókstafir
    // sem NFD leysir ekki upp, svo þeir þurfa sína eigin vörpun. Kennitalan er
    // borin saman tölustaf-hrein svo bæði „5501" og „550169-0159" finni félagið.
    const fold = s => String(s == null ? '' : s).normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ð/gi, 'd').replace(/þ/gi, 'th').replace(/æ/gi, 'ae').replace(/ø/gi, 'o')
      .toLowerCase();
    let COMPANIES = [];

    function companyLabel(c){
      const left = c.docs - c.reviewed;
      return esc(c.nafn) + ' — ' + c.docs + ' skjöl'
        + (left ? (' · ' + left + ' óstaðfest') : ' · ✓')
        + (c.unmatched ? (' · ' + c.unmatched + ' ótengd') : '')
        + (c.needs_site ? (' · 🏷 ' + c.needs_site + ' vantar stað') : '');
    }
    // Öll orð verða að finnast (í hvaða röð sem er) — „endur reykja" finnur
    // „Endurvinnslan Reykjavík". Kennitölu-leit krefst ≥3 tölustafa svo stakur
    // stafur í nafni breytist ekki í kt-leit.
    function matchCompanies(q){
      const terms = fold(q).split(/\s+/).filter(Boolean);
      if (!terms.length) return COMPANIES.slice();
      const digits = String(q).replace(/\D/g, '');
      return COMPANIES.filter(c => {
        const hay = fold(c.nafn);
        if (terms.every(t => hay.includes(t))) return true;
        const kt = String(c.kennitala || '').replace(/\D/g, '');
        return digits.length >= 3 && kt.includes(digits);
      });
    }
    // Endurteiknar fellivalið. Valið fyrirtæki HELDUR SÉR ef það passar enn við
    // síuna — innsláttur í leitina má ekki henda út borðinu sem þegar er opið
    // (innerHTML-skrif núllstilla value þegjandi).
    function paintCompanies(){
      const q = $search ? $search.value.trim() : '';
      const hits = matchCompanies(q);
      const keep = $co.value;
      // Það sem BORÐIÐ sýnir verður að vera valið í fellivalinu. Detti opna
      // félagið út úr síunni er því haldið eftir, fremst og merkt 📂 — annars
      // stendur „ekkert passar" í valinu meðan borðið undir sýnir fyrirtæki.
      const pinned = (keep && !hits.some(c => String(c.base_id) === String(keep)))
        ? COMPANIES.filter(c => String(c.base_id) === String(keep)) : [];
      const head = !q
        ? '<option value="">— veldu fyrirtæki (' + COMPANIES.length + ') —</option>'
        : (hits.length
            ? '<option value="">— ' + hits.length + ' af ' + COMPANIES.length + ' fyrirtækjum —</option>'
            : '<option value="">— ekkert fyrirtæki passar við „' + esc(q) + '" —</option>');
      const opt = (c, pre) => '<option value="' + c.base_id + '">' + (pre || '') + companyLabel(c) + '</option>';
      $co.innerHTML = head + pinned.map(c => opt(c, '📂 ')).join('') + hits.map(c => opt(c)).join('');
      if (keep && (pinned.length || hits.some(c => String(c.base_id) === String(keep)))) $co.value = keep;
      return hits;
    }

    async function loadCompanies(){
      setSt('Sæki fyrirtæki…');
      try {
        const r = await fetch('/api/match-station');
        const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
        COMPANIES = d.companies || [];
        paintCompanies();
        setSt(COMPANIES.length + ' fyrirtæki í þjónustu', 'var(--green)');
        // Deep-link from slökkvitæki: /#bakendi/<base_id> preselects that company.
        const want = (location.hash || '').replace(/^#\/?/, '').split('/')[1];
        if (want && COMPANIES.some(c => String(c.base_id) === String(want))) { $co.value = want; loadBoard(want); }
      } catch (e) { setSt('Villa: ' + e.message, 'var(--red)'); }
    }

    async function loadBoard(baseId){
      if (!baseId) { $board.innerHTML = ''; setSt(''); return; }
      setSt('Sæki skjöl…'); $board.innerHTML = '<div style="color:var(--muted);font-size:13px;padding:10px">…</div>';
      try {
        const r = await fetch('/api/match-station?base=' + encodeURIComponent(baseId));
        const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
        LOCS = d.locations || []; DOCS = d.docs || []; COMPANY = d.company;
        renderBoard();
        setSt(DOCS.length + ' skjöl · ' + LOCS.length + ' staðir', 'var(--green)');
      } catch (e) { setSt('Villa: ' + e.message, 'var(--red)'); $board.innerHTML = ''; }
    }

    function locOptions(sel){
      return '<option value="">—</option>' + LOCS.map(l =>
        '<option value="' + l.id + '"' + (String(l.id) === String(sel) ? ' selected' : '') + '>'
        + esc(l.heimilisfang || l.nafn) + '</option>').join('');
    }
    // ── Skjal-tegund (2026-08-24, Agnar): eitt fellival á Teg-dálknum setur BÆÐI
    // doc_type OG vidskiptategund — leysir af hólmi 🔥-hakið og reikninga-hakreitina.
    // Sjálfvirka valið má yfirskrifa handvirkt í hverri röð (skýrsla · reikningur ·
    // þjónustusamningur, hvort sem er slökkvitækja- eða brunakerfis-megin).
    var TEG_OPTS = [
      { v:'us-uttekt', t:'🧯 Slökkvitækjaþjónustu skýrsla',    dt:'uttektarskyrsla', vt:'uttekt' },
      { v:'sk-bruna',  t:'🔥 Brunakerfisskýrsla',              dt:'brunakerfi',      vt:'brunakerfi' },
      { v:'rk-uttekt', t:'🧾 Slökkvitækjaþjónustu reikningur', dt:'reikningur',      vt:'uttekt' },
      { v:'rk-bruna',  t:'🧾 Brunakerfis reikningur',          dt:'reikningur',      vt:'brunakerfi' },
      { v:'rk-uda',    t:'💦 Úðaslökkvikerfis reikningur',     dt:'reikningur',      vt:'vatnsudakerfi' },   // 28.11.2026 (Agnar): nýr flokkur, sami lykill og stadur_kerfi
      { v:'rk-bud',    t:'🏪 Walk-in sala (búð)',              dt:'reikningur',      vt:'bud' },
      { v:'sa-uttekt', t:'📜 Þjónustusamningur — slökkvitæki', dt:'samningur',       vt:'uttekt' },
      { v:'sa-bruna',  t:'📜 Þjónustusamningur — brunakerfi',  dt:'samningur',       vt:'brunakerfi' },
    ];
    var TEG_MAP = {}; TEG_OPTS.forEach(function(o){ TEG_MAP[o.v] = o; });
    function tegVal(d){
      var dt = d.doc_type, vt = d.vidskiptategund || '';
      if (dt === 'reikningur') return vt === 'brunakerfi' ? 'rk-bruna' : vt === 'vatnsudakerfi' ? 'rk-uda' : (vt === 'bud' ? 'rk-bud' : (vt === 'uttekt' ? 'rk-uttekt' : ''));
      if (dt === 'samningur')  return vt === 'brunakerfi' ? 'sa-bruna' : (vt === 'uttekt' ? 'sa-uttekt' : '');
      if (dt === 'brunakerfi') return 'sk-bruna';
      if (dt === 'uttektarskyrsla') return 'us-uttekt';
      return '';   // óþekkt / óflokkað → placeholder sem biður um val
    }
    function tegSelect(d){
      var cur = tegVal(d);
      var opts = '<option value="" disabled' + (cur === '' ? ' selected' : '') + '>— Velja —</option>'
        + TEG_OPTS.map(function(o){ return '<option value="' + o.v + '"' + (o.v === cur ? ' selected' : '') + '>' + o.t + '</option>'; }).join('');
      return '<select class="st-teg-sel" title="Tegund skjals — yfirskrifa sjálfvirka valið" style="max-width:210px;padding:4px 6px;border:1px solid var(--edge);border-radius:6px;font:inherit;font-size:11.5px;background:#fff">' + opts + '</select>';
    }
    function docRow(d){
      const sHigh = !d.fyrirtaeki_id && d.suggest_loc_id && d.suggest_conf === 'high';
      const sLow  = !d.fyrirtaeki_id && d.suggest_loc_id && d.suggest_conf === 'low';
      const suggested = sHigh || sLow;
      const selVal = d.fyrirtaeki_id || (suggested ? d.suggest_loc_id : '');
      const locStyle = 'min-width:170px;padding:4px 6px;border:' + (sLow ? '1px dashed var(--muted-2)' : '1px solid ' + (sHigh ? 'var(--gold-400)' : 'var(--edge)')) + ';border-radius:6px;font:inherit;font-size:12px' + (sHigh ? ';background:var(--warn-bg)' : (sLow ? ';background:var(--tbl-header)' : ''));
      const cell = 'padding:6px 8px';
      return '<tr data-id="' + d.id + '" style="border-top:1px solid var(--bg-2)' + (d.reviewed ? ';background:var(--green-bg)' : '') + '">'
        + '<td data-label="Skjal" style="' + cell + ';white-space:nowrap">' + (d.view_url
            ? '<a href="' + d.view_url + '" target="_blank" rel="noopener" class="btn" style="padding:3px 8px;text-decoration:none">📄 Opna</a>'
            : '<span style="color:var(--edge)">engin skrá</span>') + '</td>'
        + '<td data-label="Skrá" class="st-stack" style="' + cell + ';font-size:12px;color:' + (d.mangled ? 'var(--warn)' : 'var(--ink-2)') + '"><span class="st-fname" title="' + esc(d.filename) + '">' + (d.mangled ? '⚠ ' : '') + esc(d.filename) + '</span>'
          + (d.needs_site ? ' <span style="display:inline-block;padding:1px 7px;border-radius:99px;background:var(--red-bg);color:var(--red-dark);font-size:10.5px;font-weight:700" title="Multitool: fjölstaða-kt án staðar-sönnunar (vegna-lína/heimilisfang/#stimpill fannst ekki) — veldu stað hér og merkið hreinsast.">🏷 vantar stað</span>' : '') + '</td>'
        + '<td data-label="Tegund" style="' + cell + ';text-align:center">' + tegSelect(d) + '</td>'
        + '<td data-label="Ár" style="' + cell + '"><input class="st-year" value="' + esc(d.year) + '" style="width:60px;padding:4px 6px;border:1px solid var(--edge);border-radius:6px;font:inherit;font-size:12px"></td>'
        + '<td data-label="Staður" style="' + cell + '"><select class="st-loc" style="' + locStyle + '">' + locOptions(selVal) + '</select>'
          + (sHigh ? ' <span style="font-size:10.5px;color:var(--warn)" title="Sjálfvirk tillaga (heimilisfang passar)">tillaga</span>'
             : (sLow ? ' <span style="font-size:10.5px;color:var(--muted)" title="Veik tillaga út frá nafni — opnaðu PDF og staðfestu">tillaga?</span>' : '')) + '</td>'
        + '<td data-label="Tvítak" style="' + cell + ';text-align:center"><input type="checkbox" class="st-dup"' + (d.is_duplicate ? ' checked' : '') + ' title="Tvítak"></td>'
        + '<td data-label="Staðfest" style="' + cell + ';text-align:center;white-space:nowrap"><input type="checkbox" class="st-rev"' + (d.reviewed ? ' checked' : '') + ' title="Staðfest"> <button class="st-del" type="button" title="Fjarlægja skráningu (PDF helst í Drive)" style="border:0;background:none;cursor:pointer;color:var(--edge);font-size:13px;padding:0 2px">🗑</button></td>'
        + '</tr>';
    }
    const THEAD = '<thead><tr style="background:var(--tbl-header);color:var(--ink-2);font-size:11px;text-transform:uppercase;letter-spacing:.03em">'
      + '<th style="padding:7px 8px;text-align:left">PDF</th><th style="padding:7px 8px;text-align:left">Skrá (nafn — getur verið rangt)</th>'
      + '<th style="padding:7px 8px;text-align:left">Tegund</th><th style="padding:7px 8px;text-align:left">Ár</th>'
      + '<th style="padding:7px 8px;text-align:left">Staður</th><th style="padding:7px 8px">Tvítak</th><th style="padding:7px 8px">Staðfest</th></tr></thead>';
    // Reikningar og skýrslur nota nú SAMA haus — Tegund-fellivalið á Teg-dálknum
    // ber bæði doc_type og vidskiptategund, svo sér-dálkur fyrir reikninga þarf ekki.
    const THEAD_INV = THEAD;
    function sectionHtml(title, docs, thead){
      if (!docs.length) return '';
      return '<div style="margin:16px 0 6px;font-weight:700;font-size:12.5px;color:var(--ink-2)">' + title + ' (' + docs.length + ')</div>'
        + '<div style="overflow:auto;border:1px solid var(--line);border-radius:10px"><table style="width:100%;border-collapse:collapse;font-size:13px">'
        + (thead || THEAD) + '<tbody>' + docs.map(docRow).join('') + '</tbody></table></div>';
    }
    // ── Pör: staður + ár á að eiga BÆÐI úttektarskýrslu og reikning (Agnar 04.09.2026).
    // Skjöl án staðar eða árs geta ekki parast — þau fara efst sem „óflokkað" svo
    // þau gleymist ekki. Tvítök eru talin sér og trufla ekki pörunina.
    const POR = () => (state.ui && state.ui.st_view) === 'por';
    const POR_ONLY = () => !!(state.ui && state.ui.st_por_only);
    function locLabel(id){
      const l = LOCS.find(x => String(x.id) === String(id));
      return l ? (l.heimilisfang || l.nafn || ('staður ' + id)) : '';
    }
    // Hólf með öllum frambjóðendum: sá sem er valinn (radio) er skjal ársins.
    // Sjálfgefið val = þegar staðfest skjal, annars fyrsta sem er ekki tvítak.
    function docCell(list, key, side){
      if (!list.length) return '<span style="color:var(--red);font-weight:600">vantar</span>';
      const pick = list.find(d => d.reviewed && !d.is_duplicate) || list.find(d => !d.is_duplicate) || list[0];
      return '<div class="por-cell' + (list.length === 1 ? ' single' : '') + '">' + list.map(d =>
        '<label class="por-cand" data-id="' + d.id + '">'
        + '<input type="radio" name="por-' + esc(key) + '-' + side + '" value="' + d.id + '"' + (d === pick ? ' checked' : '') + ' title="Þetta er skjal ársins">'
        + (d.view_url
            ? '<a href="' + d.view_url + '" target="_blank" rel="noopener" class="btn" style="padding:2px 7px;font-size:11px;text-decoration:none">📄</a>'
            : '<span style="color:var(--edge);font-size:11px">engin skrá</span>')
        + '<span class="fn" title="' + esc(d.filename) + '">' + esc(d.filename) + '</span>'
        + (d.reviewed ? '<span title="Staðfest" style="color:var(--green)">✓</span>' : '')
        + (d.is_duplicate ? '<span title="Merkt tvítak" style="color:var(--warn)">⧉</span>' : '')
        + '</label>').join('') + '</div>';
    }
    function porGroups(){
      const g = new Map();
      for (const d of DOCS) {
        const key = (d.fyrirtaeki_id || '—') + '|' + (d.year || '—');
        let x = g.get(key);
        if (!x) g.set(key, x = { loc: d.fyrirtaeki_id || null, year: d.year || null, rep: [], inv: [], dups: 0 });
        if (d.is_duplicate) x.dups++;
        (d.doc_type === 'reikningur' ? x.inv : x.rep).push(d);
      }
      const rows = [...g.values()].map(x => {
        const oflokkad = !x.loc || !x.year;
        const heilt = !oflokkad && x.rep.length > 0 && x.inv.length > 0;
        const ok = d => d.reviewed && !d.is_duplicate;
        const stadfest = heilt && x.rep.some(ok) && x.inv.some(ok);
        return Object.assign(x, { oflokkad, heilt, stadfest, key: (x.loc || 'x') + '-' + (x.year || 'x'), stadur: x.loc ? locLabel(x.loc) : '' });
      });
      rows.sort((a, b) => (a.oflokkad === b.oflokkad ? 0 : a.oflokkad ? -1 : 1)
        || String(a.stadur).localeCompare(String(b.stadur), 'is')
        || String(b.year || '').localeCompare(String(a.year || '')));
      return rows;
    }
    function porHtml(){
      const all = porGroups();
      const rows = POR_ONLY() ? all.filter(r => !r.heilt || !r.stadfest) : all;   // ólokið = vantar hlið EÐA óstaðfest
      const nHeil = all.filter(r => r.stadfest).length;
      const nOstadfest = all.filter(r => r.heilt && !r.stadfest).length;
      const nVantar = all.filter(r => !r.heilt && !r.oflokkad).length;
      const nOfl = all.filter(r => r.oflokkad).length;
      const sum = '<span id="bk-st-por-sum-src" hidden>' + nHeil + '|' + nOstadfest + '|' + nVantar + '|' + nOfl + '</span>';
      if (!rows.length) return sum + '<div style="color:var(--muted);font-size:13px;padding:14px">' + (POR_ONLY() ? 'Allt parað og staðfest. 🎉' : 'Engin skjöl.') + '</div>';
      const th = '<thead><tr style="background:var(--tbl-header);color:var(--ink-2);font-size:11px;text-transform:uppercase;letter-spacing:.03em">'
        + '<th style="padding:7px 8px;text-align:left">Staður</th><th style="padding:7px 8px;text-align:left">Ár</th>'
        + '<th style="padding:7px 8px;text-align:left">📄 Úttektarskýrsla</th><th style="padding:7px 8px;text-align:left">🧾 Reikningur</th>'
        + '<th style="padding:7px 8px;text-align:left">Staða</th><th style="padding:7px 8px;text-align:left"></th></tr></thead>';
      const chip = (txt, bg, col) => '<span style="display:inline-block;padding:2px 9px;border-radius:99px;background:' + bg + ';color:' + col + ';font-size:11px;font-weight:700;white-space:nowrap">' + txt + '</span>';
      const body = rows.map(r => {
        const stada = r.oflokkad ? chip('óflokkað — vantar ' + (!r.loc && !r.year ? 'stað og ár' : (!r.loc ? 'stað' : 'ár')), 'var(--red-bg)', 'var(--red-dark)')
          : r.stadfest ? chip('✓ staðfest par', 'var(--green-bg)', 'var(--green)')
          : r.heilt ? chip('par — óstaðfest', 'var(--bg-2)', 'var(--ink-2)')
          : chip('vantar ' + (r.inv.length ? 'skýrslu' : 'reikning'), 'var(--warn-bg)', 'var(--warn)');
        const btn = r.heilt
          ? '<button type="button" class="btn por-ok" data-key="' + esc(r.key) + '" style="padding:4px 10px;font-size:12px;white-space:nowrap"' + (r.stadfest ? '' : ' data-primary="1"') + '>' + (r.stadfest ? '↻ Staðfesta aftur' : '✓ Staðfesta par') + '</button>'
          : '<span style="font-size:11px;color:var(--muted-2)">—</span>';
        return '<tr data-por="' + esc(r.key) + '" style="border-top:1px solid var(--bg-2)' + (r.stadfest ? '' : ';background:var(--warn-bg)') + '">'
          + '<td style="padding:6px 8px;font-weight:600">' + (r.stadur ? esc(r.stadur) : '<span style="color:var(--muted-2)">— enginn staður —</span>') + '</td>'
          + '<td style="padding:6px 8px;white-space:nowrap">' + (r.year ? esc(r.year) : '<span style="color:var(--muted-2)">—</span>') + '</td>'
          + '<td style="padding:6px 8px">' + docCell(r.rep, r.key, 'rep') + '</td>'
          + '<td style="padding:6px 8px">' + docCell(r.inv, r.key, 'inv') + '</td>'
          + '<td style="padding:6px 8px">' + stada + (r.dups ? ' <span style="font-size:11px;color:var(--warn)" title="Merkt tvítök í hópnum">⧉ ' + r.dups + '</span>' : '') + '</td>'
          + '<td style="padding:6px 8px">' + btn + '</td></tr>';
      }).join('');
      return sum + '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px">' + th + '<tbody>' + body + '</tbody></table></div>';
    }
    function renderBoard(){
      if (!COMPANY) { $board.innerHTML = ''; return; }
      const unmatched = DOCS.filter(d => !d.fyrirtaeki_id && !d.is_duplicate).length;
      const nConnect = DOCS.filter(d => !d.fyrirtaeki_id && d.suggest_loc_id && d.suggest_conf === 'high').length;
      const nConfirm = DOCS.filter(d => d.fyrirtaeki_id && !d.reviewed).length;
      const head = '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 8px">'
        + '<strong style="font-size:14px">' + esc(COMPANY.nafn) + '</strong>'
        + '<span style="font-size:12px;color:var(--muted)">' + esc(COMPANY.kennitala) + '</span>'
        + (unmatched ? ('<span style="font-size:12px;color:var(--warn)">· ' + unmatched + ' ótengd</span>') : '')
        + '<span style="margin-left:auto"></span>'
        + (nConnect ? '<button id="bk-st-connect" class="btn primary" style="padding:4px 10px;font-size:12px" title="Tengja allar gular tillögur">🔗 Tengja öll augljós (' + nConnect + ')</button>' : '')
        + (nConfirm ? '<button id="bk-st-confirm" class="btn" style="padding:4px 10px;font-size:12px" title="Merkja öll tengd skjöl staðfest">✓ Staðfesta öll tengd (' + nConfirm + ')</button>' : '')
        + '<button id="bk-st-consolidate" class="btn" style="padding:4px 10px;font-size:12px" title="Endurtengja augljós skjöl við réttan stað (yfirskrifar óstaðfestar tengingar) og merkja tvítök: ein ársskýrsla per staður+ár; reikningar aðeins tvítök ef sama R-númer. Rekstrarfélög: hver staður sér. Forsýn fyrst; ekkert eytt.">🧹 Sameina í eitt per ár</button>'
        + '<button id="bk-st-reread" class="btn" style="padding:4px 10px;font-size:12px" title="Les hvert PDF félagsins úr Drive (innihald, ekki skráarheiti), leiðréttir ár/tegund/stað (aðeins með sönnun: stimpill · einn staður · heimilisfang · staðar-nafn) og uppfærir búnaðar-facts nýjustu skýrslu hvers staðar">🔁 Endurlesa öll skjöl (innihald)</button>'
        + '<button id="bk-st-addsite" class="btn" style="padding:4px 10px;font-size:12px">➕ Nýr staður</button></div>'
        + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 10px">'
        +   '<span style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)">Sýn</span>'
        +   '<button id="bk-st-view-listi" class="btn' + (POR() ? '' : ' primary') + '" style="padding:4px 10px;font-size:12px" title="Skýrslur og reikningar í sitt hvorum lista">📋 Listi</button>'
        +   '<button id="bk-st-view-por" class="btn' + (POR() ? ' primary' : '') + '" style="padding:4px 10px;font-size:12px" title="Skýrsla + reikningur hlið við hlið, eitt par per stað og ár">🔗 Pör</button>'
        +   (POR() ? '<label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--ink-2);cursor:pointer"><input type="checkbox" id="bk-st-por-only"' + (POR_ONLY() ? ' checked' : '') + '> Aðeins ólokið</label>' : '')
        +   (POR() ? '<span id="bk-st-por-sum" style="font-size:12px;color:var(--muted)"></span>' : '')
        + '</div>'
        + '<div id="bk-st-reread-out"></div>';
      if (!DOCS.length) { $board.innerHTML = head + '<div style="color:var(--muted);font-size:13px;padding:10px">Engin skjöl.</div>'; wireHead(); return; }
      // Keep the two document kinds apart so reports and invoices never get mixed up.
      const reports = DOCS.filter(d => d.doc_type !== 'reikningur');
      const invoices = DOCS.filter(d => d.doc_type === 'reikningur');
      $board.innerHTML = head + (POR() ? porHtml() : (sectionHtml('📄 Úttektarskýrslur', reports) + sectionHtml('🧾 Reikningar', invoices, THEAD_INV)));
      wireHead();
    }
    function wireHead(){
      const a = document.getElementById('bk-st-addsite'); if (a) a.addEventListener('click', addSite);
      const c = document.getElementById('bk-st-connect'); if (c) c.addEventListener('click', connectObvious);
      const f = document.getElementById('bk-st-confirm'); if (f) f.addEventListener('click', confirmLinked);
      const g = document.getElementById('bk-st-consolidate'); if (g) g.addEventListener('click', consolidateCo);
      const rr = document.getElementById('bk-st-reread'); if (rr) rr.addEventListener('click', rereadFelag);
      const setView = v => { state.ui = state.ui || {}; state.ui.st_view = v; save(); rerender(); };
      const vl = document.getElementById('bk-st-view-listi'); if (vl) vl.addEventListener('click', () => setView('listi'));
      const vp = document.getElementById('bk-st-view-por'); if (vp) vp.addEventListener('click', () => setView('por'));
      const po = document.getElementById('bk-st-por-only');
      if (po) po.addEventListener('change', () => { state.ui = state.ui || {}; state.ui.st_por_only = po.checked; save(); rerender(); });
      document.querySelectorAll('#bk-st-board .por-ok').forEach(b => b.addEventListener('click', async () => {
        const tr = b.closest('tr'); if (!tr) return;
        const valid = [], hin = [];
        ['rep', 'inv'].forEach((side, i) => {
          const cell = tr.children[2 + i];
          const sel = cell.querySelector('input[type=radio]:checked');
          cell.querySelectorAll('.por-cand').forEach(c => {
            const id = c.getAttribute('data-id');
            if (sel && String(sel.value) === String(id)) valid.push(id); else hin.push(id);
          });
        });
        if (valid.length < 2) { setSt('Veldu bæði skýrslu og reikning', 'var(--warn)'); return; }
        b.disabled = true; const old = b.textContent; b.textContent = '⏳ Vista…';
        try {
          for (const id of valid) { await save(id, { reviewed: true, is_duplicate: false }); const d = DOCS.find(x => String(x.id) === String(id)); if (d) { d.reviewed = true; d.is_duplicate = false; } }
          for (const id of hin) { await save(id, { is_duplicate: true }); const d = DOCS.find(x => String(x.id) === String(id)); if (d) d.is_duplicate = true; }
          setSt('✓ Par staðfest' + (hin.length ? ' · ' + hin.length + ' aukaeintök merkt tvítök' : ''), 'var(--green)');
          rerender();
        } catch (e) { setSt('Villa: ' + (e.message || e), 'var(--red)'); b.disabled = false; b.textContent = old; }
      }));
      const src = document.getElementById('bk-st-por-sum-src'), out = document.getElementById('bk-st-por-sum');
      if (src && out) { const p = src.textContent.split('|'); out.textContent = p[0] + ' staðfest · ' + p[1] + ' óstaðfest · ' + p[2] + ' vantar hlið · ' + p[3] + ' óflokkuð'; }
    }
    // 🔁 Endurlesa öll skjöl félagsins úr INNIHALDI (felag-endurlestur) — lykkjar
    // batchað með lifandi log-línum + teljara; framvinda vistuð per base í
    // localStorage svo endur-smellur heldur áfram þar sem frá var horfið
    // (sama mynstur og scanUttektRename / bh_uttekt_progress).
    async function rereadFelag(){
      if (!COMPANY) return;
      const btn = document.getElementById('bk-st-reread'); if (btn) btn.disabled = true;
      const $out = document.getElementById('bk-st-reread-out');
      const PROG_KEY = 'bh_felag_endurlestur';
      const acc = { read: 0, updated: 0, oviss: 0, errors: 0, facts: 0, total: 0 };
      let offset = 0;
      try {
        const saved = JSON.parse(localStorage.getItem(PROG_KEY) || 'null');
        if (saved && String(saved.base) === String(COMPANY.id) && typeof saved.offset === 'number') { offset = saved.offset; Object.assign(acc, saved.acc || {}); }
      } catch (_) {}
      $out.innerHTML = '<div id="bk-rr-count" style="font-size:12.5px;font-weight:600;color:var(--ink-2);margin:6px 0"></div>'
        + '<div id="bk-rr-log" style="max-height:220px;overflow:auto;font-size:11.5px;font-family:ui-monospace,monospace;color:var(--ink-2);border:1px solid var(--line);border-radius:8px;padding:6px 8px;margin-bottom:8px"></div>';
      const $log = document.getElementById('bk-rr-log');
      const $count = document.getElementById('bk-rr-count');
      const updCount = () => { $count.textContent = 'Lesið ' + acc.read + (acc.total ? '/' + acc.total : '') + ' · leiðrétt ' + acc.updated + ' · óviss ' + acc.oviss + ' · villur ' + acc.errors + ' · facts ' + acc.facts; };
      const logLine = (html) => { const div = document.createElement('div'); div.innerHTML = html; $log.appendChild(div); while ($log.children.length > 200) $log.removeChild($log.firstChild); $log.scrollTop = $log.scrollHeight; };
      if (offset > 0) logLine('<span style="color:var(--blue-deep)">↻ Held áfram frá skjali ' + (offset + 1) + '…</span>');
      const VIA = { stamp: '#stimpill', single: 'einn staður', addr: 'heimilisfang', name: 'staðar-nafn' };
      updCount();
      let guard = 0;
      do {
        setSt('Endurles… ' + acc.read + (acc.total ? '/' + acc.total : '') + ' skjöl');
        let d = null;
        for (let attempt = 0; attempt < 2 && !d; attempt++) {
          try {
            const r = await fetch('/api/felag-endurlestur?base=' + encodeURIComponent(COMPANY.id) + '&offset=' + offset + '&limit=2&apply=1');
            const j = await r.json(); if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
            d = j;
          } catch (e) { if (attempt === 1) { acc.errors++; logLine('<span style="color:var(--red)">✗ lota féll (offset ' + offset + '): ' + escapeHtml(String(e.message || e)) + '</span>'); offset += 2; } }
        }
        if (!d) { localStorage.setItem(PROG_KEY, JSON.stringify({ base: COMPANY.id, offset, acc })); continue; }
        acc.total = d.total || acc.total;
        (d.rows || []).forEach(row => {
          acc.read++;
          const ch = row.changed || {};
          const chTxt = Object.keys(ch).map(k => k + (ch[k].via ? ' (' + (VIA[ch[k].via] || ch[k].via) + ')' : '') + ': ' + (ch[k].from == null ? '—' : ch[k].from) + '→' + ch[k].to).join(' · ');
          if (row.verdict === 'villa') { acc.errors++; logLine('<span style="color:var(--red)">✗ villa</span> ' + escapeHtml(row.file || '') + ' — ' + escapeHtml(row.error || '')); }
          else if (row.verdict === 'óviss') { acc.oviss++; logLine('<span style="color:var(--warn)">? óviss</span> ' + escapeHtml(row.file || '') + (row.readable === false ? ' <span style="color:var(--muted-2)">(ólesanlegt PDF)</span>' : '')); }
          else {
            if (chTxt) acc.updated++;
            logLine((chTxt ? '<span style="color:var(--green)">✓ ' : '<span style="color:var(--muted)">· ') + escapeHtml(row.verdict) + '</span> '
              + escapeHtml(row.file || '') + (row.site ? ' <span style="color:var(--blue-deep)">→ ' + escapeHtml(row.site) + (row.via ? ' (' + (VIA[row.via] || row.via) + ')' : '') + '</span>' : '')
              + (chTxt ? ' <b>' + escapeHtml(chTxt) + '</b>' : ' <span style="color:var(--muted-2)">(óbreytt)</span>'));
          }
        });
        acc.facts += d.facts_updated || 0;
        updCount();
        offset = d.nextOffset;
        if (offset != null) localStorage.setItem(PROG_KEY, JSON.stringify({ base: COMPANY.id, offset, acc }));
        else localStorage.removeItem(PROG_KEY);
      } while (offset != null && ++guard < 2000);
      setSt((offset == null ? '✓ Endurlestri lokið. ' : '⏸ Stöðvað — smelltu aftur til að halda áfram. ')
        + acc.updated + ' leiðrétt · ' + acc.oviss + ' óviss · ' + acc.errors + ' villur · ' + acc.facts + ' búnaðar-facts', offset == null ? 'var(--green)' : 'var(--warn)');
      if (btn) btn.disabled = false;
      if (offset == null) await loadBoard(COMPANY.id);
    }
    async function consolidateCo(){
      if (!COMPANY) return;
      setSt('Reikna forsýn…');
      try {
        const r = await fetch('/api/match-station?consolidate=1&overwrite=1&base=' + encodeURIComponent(COMPANY.id));
        const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
        if (!d.relink_count && !d.dup_count) { setSt('Ekkert að sameina — þegar eitt eintak per stað/ár ✓', 'var(--green)'); return; }
        if (!confirm('Sameina „' + COMPANY.nafn + '" (' + d.sites + ' staðir):\n\n'
          + '• Endurtengja ' + d.relink_count + ' skjöl við réttan stað\n'
          + '   (yfirskrifar gamlar ÓSTAÐFESTAR tengingar; staðfestar halda sér)\n'
          + '• Merkja ' + d.dup_count + ' skjöl sem tvítök\n'
          + '   (afturkræft — ekkert eytt; hver staður er sér, ólíkir staðir aldrei sameinaðir)\n\nHalda áfram?')) { setSt(''); return; }
        setSt('Sameina…');
        const a = await fetch('/api/match-station', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'consolidate', base_id: COMPANY.id, overwrite: true }) });
        const ad = await a.json(); if (!a.ok) throw new Error(ad.error || a.status);
        await loadBoard(COMPANY.id);
        setSt('Endurtengdi ' + ad.relinked + ' · merkti ' + ad.duped + ' tvítök ✓ — yfirfaraðu', 'var(--green)');
      } catch (e) { setSt('Villa: ' + e.message, 'var(--red)'); }
    }
    async function batchSave(items){
      setSt('Vista ' + items.length + '…');
      let ok = 0;   // aðeins staðfest svör teljast vistuð
      for (let i = 0; i < items.length; i += 6)
        ok += (await Promise.all(items.slice(i, i + 6).map(it => fetch('/api/match-station', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.assign({ action: 'save', id: it.id }, it.patch)) }).then(r => r.ok, () => false)))).filter(Boolean).length;
      return ok;
    }
    function batchSt(sogn, ok, alls, vidbot){
      if (ok === alls) setSt(sogn + ' ' + alls + ' skjöl ✓' + vidbot, 'var(--green)');
      else setSt(sogn + ' ' + ok + ' af ' + alls + ' skjölum — ' + (alls - ok) + ' vistuðust ekki, reyndu aftur', 'var(--red)');
    }
    async function connectObvious(){
      if (!COMPANY) return;
      const items = DOCS.filter(d => !d.fyrirtaeki_id && d.suggest_loc_id && d.suggest_conf === 'high').map(d => ({ id: d.id, patch: { fyrirtaeki_id: d.suggest_loc_id } }));
      if (!items.length) return;
      try { const ok = await batchSave(items); await loadBoard(COMPANY.id); batchSt('Tengdi', ok, items.length, ' — yfirfaraðu og staðfestu'); }
      catch (e) { setSt('Villa: ' + e.message, 'var(--red)'); }
    }
    async function confirmLinked(){
      if (!COMPANY) return;
      const items = DOCS.filter(d => d.fyrirtaeki_id && !d.reviewed).map(d => ({ id: d.id, patch: { reviewed: true } }));
      if (!items.length) return;
      try { const ok = await batchSave(items); await loadBoard(COMPANY.id); batchSt('Staðfesti', ok, items.length, ''); }
      catch (e) { setSt('Villa: ' + e.message, 'var(--red)'); }
    }

    async function save(id, patch){
      try {
        const r = await fetch('/api/match-station', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.assign({ action: 'save', id }, patch)) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
        setSt('Vistað ✓', 'var(--green)');
      } catch (e) { setSt('Villa við vistun: ' + e.message, 'var(--red)'); }
    }
    $board.addEventListener('change', (e) => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return;
      const id = tr.getAttribute('data-id');
      const patch = {
        fyrirtaeki_id: tr.querySelector('.st-loc').value || null,
        year: tr.querySelector('.st-year').value || null,
        is_duplicate: tr.querySelector('.st-dup').checked,
        reviewed: tr.querySelector('.st-rev').checked,
      };
      // Tegund-fellivalið (2026-08-24, Agnar): eitt val á Teg-dálknum setur BÆÐI
      // doc_type OG vidskiptategund. Aðeins þegar fellivalið sjálft breytist (ekki
      // við ár/stað/tvítak/staðfest-breytingu) svo tegundin haggist aldrei óvart.
      if (e.target.classList && e.target.classList.contains('st-teg-sel')) {
        const m = TEG_MAP[e.target.value];
        if (m) { patch.doc_type = m.dt; patch.vidskiptategund = m.vt; }
      }
      const d = DOCS.find(x => String(x.id) === String(id));
      if (d) Object.assign(d, patch);
      tr.style.transition = 'background .15s';            // flash so it's obvious it saved (no button needed)
      tr.style.background = 'var(--blue-bg)';
      setTimeout(() => { tr.style.background = patch.reviewed ? 'var(--green-bg)' : ''; }, 450);
      save(id, patch);
    });
    $board.addEventListener('click', async (e) => {
      const del = e.target.closest('.st-del'); if (!del) return;
      const tr = del.closest('tr[data-id]'); if (!tr) return;
      const id = tr.getAttribute('data-id');
      if (!confirm('Fjarlægja þessa skráningu af listanum?\n(PDF-ið helst í Google Drive)')) return;
      try {
        const r = await fetch('/api/match-station', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete', id }) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
        DOCS = DOCS.filter(x => String(x.id) !== String(id)); rerender(); setSt('Fjarlægt ✓', 'var(--green)');
      } catch (e) { setSt('Villa: ' + e.message, 'var(--red)'); }
    });

    // ── Global worklists: ALL unmatched / ALL dups across every company ────────
    const THEAD_G = '<thead><tr style="background:var(--tbl-header);color:var(--ink-2);font-size:11px;text-transform:uppercase;letter-spacing:.03em">'
      + '<th style="padding:7px 8px;text-align:left">PDF</th><th style="padding:7px 8px;text-align:left">Fyrirtæki</th>'
      + '<th style="padding:7px 8px;text-align:left">Skrá</th><th style="padding:7px 8px">Teg</th><th style="padding:7px 8px;text-align:left">Ár</th>'
      + '<th style="padding:7px 8px;text-align:left">Staður</th><th style="padding:7px 8px">Tvítak</th><th style="padding:7px 8px">Staðfest</th></tr></thead>';
    function gLocOptions(d){
      const sel = d.fyrirtaeki_id || '';
      return '<option value="">—</option>' + (d.sites || []).map(l =>
        '<option value="' + l.id + '"' + (String(l.id) === String(sel) ? ' selected' : '') + '>' + esc(l.heimilisfang || l.nafn) + '</option>').join('');
    }
    function gRow(d){
      const cell = 'padding:6px 8px';
      const warn = d.multi_site ? ' <span title="rekstrarfélag — margir staðir; opnaðu PDF og staðfestu réttan" style="color:var(--warn);font-weight:600">⚠ ' + d.sites.length + '</span>' : '';
      return '<tr data-id="' + d.id + '" style="border-top:1px solid var(--bg-2)' + (d.reviewed ? ';background:var(--green-bg)' : '') + '">'
        + '<td data-label="Skjal" style="' + cell + ';white-space:nowrap">' + (d.view_url
            ? '<a href="' + d.view_url + '" target="_blank" rel="noopener" class="btn" style="padding:3px 8px;text-decoration:none">📄 Opna</a>'
            : '<span style="color:var(--edge)">engin skrá</span>') + '</td>'
        + '<td data-label="Fyrirtæki" class="st-stack" style="' + cell + ';font-size:12px"><div style="font-weight:600;color:var(--ink)">' + esc(d.base_nafn) + warn + '</div><div style="color:var(--muted-2);font-size:11px;font-family:monospace">' + esc(d.kennitala || '') + '</div></td>'
        + '<td data-label="Skrá" class="st-stack" style="' + cell + ';font-size:12px;color:var(--ink-2)"><span class="st-fname" title="' + esc(d.filename) + '">' + esc(d.filename) + '</span></td>'
        + '<td data-label="Tegund" style="' + cell + ';text-align:center">' + tegSelect(d) + '</td>'
        + '<td data-label="Ár" style="' + cell + '"><input class="st-year" value="' + esc(d.year) + '" style="width:56px;padding:4px 6px;border:1px solid var(--edge);border-radius:6px;font:inherit;font-size:12px"></td>'
        + '<td data-label="Staður" style="' + cell + '"><select class="st-loc" style="min-width:170px;padding:4px 6px;border:1px solid var(--edge);border-radius:6px;font:inherit;font-size:12px">' + gLocOptions(d) + '</select></td>'
        + '<td data-label="Tvítak" style="' + cell + ';text-align:center"><input type="checkbox" class="st-dup"' + (d.is_duplicate ? ' checked' : '') + ' title="Tvítak"></td>'
        + '<td data-label="Staðfest" style="' + cell + ';text-align:center;white-space:nowrap"><input type="checkbox" class="st-rev"' + (d.reviewed ? ' checked' : '') + ' title="Staðfest"> <button class="st-del" type="button" title="Fjarlægja skráningu (PDF helst í Drive)" style="border:0;background:none;cursor:pointer;color:var(--edge);font-size:13px;padding:0 2px">🗑</button></td>'
        + '</tr>';
    }
    function renderGlobal(){
      const isDup = GLOBAL === 'dups';
      const title = isDup ? '📑 Öll flögguð tvítök' : '🌍 Allar ótengdar skýrslur/reikningar';
      const note = isDup
        ? 'Hakaðu AF „Tvítak" til að af-flagga · 🗑 fjarlægir skráninguna (PDF helst í Drive). Ólíkir staðir rekstrarfélags eru EKKI tvítök.'
        : 'Veldu stað í fellilistanum (aðeins staðir viðkomandi fyrirtækis birtast). ⚠ = rekstrarfélag með marga staði → opnaðu PDF og staðfestu réttan stað.';
      const head = '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 4px">'
        + '<strong style="font-size:14px">' + title + '</strong>'
        + '<span style="font-size:12px;color:var(--muted)">' + DOCS.length + ' skjöl · þvert á öll fyrirtæki</span>'
        + '<span style="margin-left:auto"></span>'
        + '<button id="bk-st-back" class="btn" style="padding:4px 10px;font-size:12px">← Til baka</button></div>'
        + '<div style="font-size:12px;color:var(--muted);margin:0 0 8px">' + note + '</div>';
      const secG = (t, docs) => !docs.length ? '' :
        '<div style="margin:16px 0 6px;font-weight:700;font-size:12.5px;color:var(--ink-2)">' + t + ' (' + docs.length + ')</div>'
        + '<div style="overflow:auto;border:1px solid var(--line);border-radius:10px"><table style="width:100%;border-collapse:collapse;font-size:13px">'
        + THEAD_G + '<tbody>' + docs.map(gRow).join('') + '</tbody></table></div>';
      if (!DOCS.length) { $board.innerHTML = head + '<div style="color:var(--green);font-size:13px;padding:10px">Ekkert ' + (isDup ? 'flaggað sem tvítak' : 'ótengt') + ' — allt í lagi ✓</div>'; }
      else {
        const reports = DOCS.filter(d => d.doc_type !== 'reikningur');
        const invoices = DOCS.filter(d => d.doc_type === 'reikningur');
        $board.innerHTML = head + secG('📄 Úttektarskýrslur', reports) + secG('🧾 Reikningar', invoices);
      }
      const b = document.getElementById('bk-st-back'); if (b) b.addEventListener('click', () => { GLOBAL = null; $board.innerHTML = ''; setSt(''); if ($co.value) loadBoard($co.value); });
    }
    async function loadGlobal(scope){
      GLOBAL = scope; COMPANY = null; $co.value = '';
      setSt('Sæki ' + (scope === 'dups' ? 'tvítök' : 'ótengd') + '…'); $board.innerHTML = '<div style="color:var(--muted);font-size:13px;padding:10px">…</div>';
      try {
        const r = await fetch('/api/match-station?scope=' + scope);
        const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
        DOCS = d.docs || []; renderGlobal();
        setSt(d.count + ' skjöl', 'var(--green)');
      } catch (e) { setSt('Villa: ' + e.message, 'var(--red)'); $board.innerHTML = ''; }
    }

    async function addSite(){
      if (!COMPANY) return;
      const nafn = prompt('Nafn nýs staðar (t.d. „Pizzan Hverafold"):'); if (!nafn) return;
      const heim = prompt('Heimilisfang (t.d. „Hverafold 1-3, 112 Reykjavík"):') || '';
      setSt('Bæti við stað…');
      try {
        const r = await fetch('/api/match-station', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'add-site', base_id: COMPANY.id, nafn, heimilisfang: heim }) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
        await loadBoard(COMPANY.id); setSt(d.existed ? 'Staðurinn var þegar til (' + (d.astaeda === 'heimilisfang' ? 'sama heimilisfang' : 'sama nafn') + ') — notaði hann og setti í þjónustu ✓' : 'Staður bætt við ✓', 'var(--green)');
      } catch (e) { setSt('Villa: ' + e.message, 'var(--red)'); }
    }

    $co.addEventListener('change', () => { GLOBAL = null; loadBoard($co.value); });
    if ($search) {
      let searchT = null;
      // Passi nákvæmlega EITT fyrirtæki er það valið og borðið sótt strax — það
      // sparar smell í feltvinnu. Skilyrðið „annað en það sem er þegar valið"
      // heldur hverjum innslegnum staf frá því að kalla á netið aftur.
      const pick = (c) => { $co.value = String(c.base_id); GLOBAL = null; loadBoard($co.value); };
      $search.addEventListener('input', () => {
        clearTimeout(searchT);
        searchT = setTimeout(() => {
          const hits = paintCompanies();
          if (hits.length === 1 && String($co.value) !== String(hits[0].base_id)) pick(hits[0]);
        }, 220);
      });
      $search.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault(); clearTimeout(searchT);
        const hits = paintCompanies();
        if (hits.length) { pick(hits[0]); $search.blur(); }
      });
    }
    $reload.addEventListener('click', () => GLOBAL ? loadGlobal(GLOBAL) : ($co.value ? loadBoard($co.value) : loadCompanies()));
    const $allUn = document.getElementById('bk-st-all-unmatched'); if ($allUn) $allUn.addEventListener('click', () => loadGlobal('unmatched'));
    const $allDup = document.getElementById('bk-st-all-dups'); if ($allDup) $allDup.addEventListener('click', () => loadGlobal('dups'));
    loadCompanies();
}
