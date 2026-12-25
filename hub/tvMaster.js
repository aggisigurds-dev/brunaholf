/* hub/tvMaster.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ tvMaster
function tvMaster(ar){
  const box = document.getElementById('tvm-card'); if (!box) return;
  if (!document.getElementById('tvm-css')) {
    const st = document.createElement('style'); st.id = 'tvm-css';
    st.textContent = `
      .tvm-heild{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:8px 0 10px}
      .tvm-k{border:1px solid var(--line,#e6e1d6);border-radius:8px;padding:8px 10px;background:var(--card,transparent)}
      .tvm-k .l{font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
      .tvm-k .v{font-size:19px;font-weight:700;font-variant-numeric:tabular-nums;margin-top:2px}
      .tvm-k .x{font-size:11px;color:var(--muted);margin-top:2px}
      .tvm-k.ok .v{color:#2f7a4a}.tvm-k.warn .v{color:#b5522a}
      .tvm-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 10px}
      .tvm-chip{border:1px solid var(--line,#d8d2c4);background:transparent;border-radius:999px;padding:4px 11px;font:inherit;font-size:12px;cursor:pointer;color:inherit}
      .tvm-chip.on{background:#1b1e24;color:#fff;border-color:#1b1e24}
      .tvm-bar input{margin-left:auto;font:inherit;font-size:13px;padding:5px 9px;border:1px solid var(--line,#d8d2c4);border-radius:6px;min-width:190px;background:var(--card,#fff);color:inherit}
      .tvm-grid{display:grid;grid-template-columns:minmax(250px,330px) minmax(0,1fr);gap:14px;align-items:start}
      .tvm-list{max-height:640px;overflow:auto;border:1px solid var(--line,#e6e1d6);border-radius:8px}
      .tvm-row{display:grid;grid-template-columns:1fr auto;gap:1px 8px;padding:8px 10px;border-bottom:1px solid var(--line,#eee);cursor:pointer;font-size:13px}
      .tvm-row:hover{background:rgba(127,127,127,.07)}.tvm-row.on{background:rgba(180,127,30,.13);box-shadow:inset 3px 0 0 #b47f1e}
      .tvm-row small{color:var(--muted);font-size:11px}
      .tvm-b{font-size:11px;padding:1px 7px;border-radius:999px;white-space:nowrap;justify-self:end;align-self:center}
      .tvm-ok{background:#e7f4ec;color:#2f7a4a}.tvm-warn{background:#fdf1ea;color:#b5522a}.tvm-info{background:#eef2f8;color:#465b80}.tvm-mut{background:rgba(127,127,127,.12);color:var(--muted)}
      .tvm-dh{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}
      .tvm-dh h3{margin:0;font-size:19px}
      .tvm-nav{border:1px solid var(--line,#d8d2c4);background:transparent;border-radius:6px;padding:3px 10px;cursor:pointer;font:inherit;color:inherit}
      .tvm-link{font-size:12px;cursor:pointer;text-decoration:underline;color:inherit;background:none;border:0;padding:0}
      .tvm-t{width:100%;border-collapse:collapse;font-size:13px;margin:0 0 12px}
      .tvm-t th,.tvm-t td{padding:5px 8px;border-bottom:1px solid var(--line,#ece7dc);text-align:left;vertical-align:top}
      .tvm-t th{font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600}
      .tvm-t .n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
      .tvm-t td.ok{color:#2f7a4a;white-space:nowrap}.tvm-t td.warn{color:#b5522a;white-space:nowrap}
      .tvm-h4{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin:12px 0 4px}
      @media(max-width:900px){.tvm-grid{grid-template-columns:1fr}.tvm-list{max-height:300px}.tvm-bar input{margin-left:0;flex:1}}`;
    document.head.appendChild(st);
  }
  const fm = n => { const x = Math.round(Number(n) || 0); return (x < 0 ? '-' : '') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const fk = n => String(Math.round((Number(n) || 0) * 10) / 10).replace('.', ',');
  const fd = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + '.' + m[1] : '—'; };
  const fmo = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})/); return m ? ['jan','feb','mar','apr','maí','jún','júl','ágú','sep','okt','nóv','des'][+m[2] - 1] + ' ' + m[1] : (s || ''); };
  const esc = s => escapeHtml(String(s == null ? '' : s));
  const STADA = { draft: 'drög', invoiced: 'reikningsfært', skipped: 'sleppt', void: 'ógilt', merged: 'sameinað', overdue: 'gjaldfallið', sent: 'sent' };
  const W = (window.__tvm = window.__tvm || { leit: '', val: null, gogn: {} });
  // 13.12.2026: flokkasían er sameiginleg síðunni allri (state.ui.timavera_sia, síuröndin efst) — js/tima-flokkar.js.
  const TF = window.BhTimaFlokkar, FL = TF ? TF.HEITI : {};
  W.ar = ar;
  // 16.12.2026 (Agnar: „sjá ofarlega heildar tíma á nýjustu verkin frá Tímaveru og síðan hvað við höfum rukkað marga tíma"): tímavinnuverk með
  // tíma í þessum eða síðasta mánuði, nýjustu fyrst. Rukkað = tímar drög sem eru á reikningi; eftir = Tímavera − rukkað − ósend drög.
  const nyjustuHtml = V => {
    const nu = new Date(), mk = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const sidastiM = mk(new Date(nu.getFullYear(), nu.getMonth() - 1, 1));
    const L = V.filter(v => v.tegund === 'timavinna' && (v.manudir || []).some(m => m.manudur >= sidastiM)).map(v => {
      const dr = (v.drog || []).filter(d => !d.sameinad), a = dr.filter(d => d.stada === 'invoiced' || d.a_reikningi);
      const rukkad = a.reduce((s, d) => s + d.klst, 0), osent = dr.filter(d => d.osent).reduce((s, d) => s + d.klst, 0);
      return { v, rukkad, osent, eftir: v.klst - rukkad - osent, fyrst: ((v.manudir || [])[0] || {}).manudur || '',
        antima: Math.max(0, (v.reikningar || []).length - a.filter(d => d.klst > 0).length) };
    }).sort((x, y) => String(y.fyrst).localeCompare(String(x.fyrst)) || y.v.klst - x.v.klst).slice(0, 15);
    if (!L.length) return '';
    const rod = x => '<tr data-tvm-v="' + esc(x.v.verk) + '" style="cursor:pointer"><td><b>' + esc(x.v.verk) + '</b><br><small>' + esc(x.v.kunni || 'greiðandi óskráður') + '</small></td><td>' + fmo(x.fyrst)
      + '</td><td class="n">' + fk(x.v.klst) + '</td><td class="n">' + fk(x.rukkad) + '</td><td class="n">' + (x.osent ? fk(x.osent) : '—') + '</td>'
      + '<td class="n' + (x.eftir > 0.5 ? ' warn' : '') + '">' + (x.eftir > 0.5 ? '<b>' + fk(x.eftir) + '</b>' : x.eftir < -0.5 ? '<span title="Drögin eru með fleiri tíma en Tímavera sýnir">+' + fk(-x.eftir) + ' umfram</span>' : '0') + '</td><td><small>'
      + [x.v.utan_verdskrar ? '⚠ vantar í verðskrá' : '', x.antima ? x.antima + ' reikn. án tímaskráningar' : ''].filter(Boolean).join(' · ') + '</small></td></tr>';
    return '<div class="tvm-h4">Nýjustu verkin — tímar og hvað er rukkað (' + ar + ')</div><div style="overflow-x:auto"><table class="tvm-t"><thead><tr><th>Verk</th><th>Byrjaði</th><th class="n">Tímavera klst</th><th class="n">Rukkað klst</th><th class="n">Í ósendum drögum</th><th class="n">Eftir að rukka</th><th></th></tr></thead><tbody>'
      + L.map(rod).join('') + '</tbody></table></div>';
  };
  const teikna = () => {
    const D = W.gogn[ar];
    if (!D) return;
    if (D.villa) { box.innerHTML = '<div class="tv-card-head"><div class="tv-card-title">Master yfirlit — öll verk ' + ar + '</div></div><div style="color:var(--red)">Villa: ' + esc(D.villa) + '</div>'; return; }
    const H = D.heild || {}, V = D.verk || [];
    const SIA = tvSia();
    const q = W.leit.trim().toLowerCase();
    const iFlokki = v => !SIA.flokkar.length || !v.flokkur || SIA.flokkar.includes(v.flokkur);
    const syn = V.filter(v => iFlokki(v) && (!q || (v.verk + ' ' + (v.kunni || '')).toLowerCase().includes(q)));
    if (!syn.some(v => v.verk === W.val)) W.val = syn.length ? syn[0].verk : null;
    const merki = v => {
      if (v.ogreitt > 0) return '<span class="tvm-b tvm-warn">⚠ ógreitt ' + fm(v.ogreitt) + '</span>';
      if (v.tegund === 'timavinna' && v.klst > 0 && !v.reikningsfaert && !v.osent_drog) return (v.drog || []).some(d => d.stada === 'invoiced')
        ? '<span class="tvm-b tvm-info">reikningsfært skv. drögum</span>' : '<span class="tvm-b tvm-warn">⚠ ekkert sent</span>';
      if (v.osent_drog > 0) return '<span class="tvm-b tvm-info">drög ' + fm(v.osent_drog) + '</span>';
      if (v.reikningsfaert > 0) return '<span class="tvm-b tvm-ok">✓ greitt</span>';
      return '<span class="tvm-b tvm-mut">' + (v.tegund === 'innra' ? 'innra' : v.tegund === 'fastur' ? 'fast verk' : '—') + '</span>';
    };
    const rows = syn.map(v => '<div class="tvm-row' + (v.verk === W.val ? ' on' : '') + '" data-tvm-v="' + esc(v.verk) + '"><b>' + esc(v.verk) + '</b>' + merki(v)
      + '<small>' + esc(v.kunni || (v.tegund === 'innra' ? (FL[v.flokkur] || 'innra verk') : v.utan_verdskrar ? 'utan verðskrár · sjálfgefinn taxti' : 'greiðandi óskráður')) + '</small><small style="justify-self:end">' + fk(v.klst) + ' klst · ' + fm(v.reikningsfaert) + ' kr</small></div>').join('')
      || '<div style="padding:12px" class="tv-card-sub">Ekkert verk passar.</div>';
    const v = syn.find(x => x.verk === W.val);
    let det = '<div class="tv-card-sub">Veldu verk til vinstri.</div>';
    if (v) {
      const i = syn.indexOf(v);
      const dm = {}; for (const d of (v.drog || [])) (dm[d.manudur] = dm[d.manudur] || []).push(d);
      const man = [...new Set([...(v.manudir || []).map(m => m.manudur), ...Object.keys(dm)])].sort();
      const klstM = {}; for (const m of (v.manudir || [])) klstM[m.manudur] = m.klst;
      const mRows = man.map(m => '<tr><td>' + fmo(m) + '</td><td class="n">' + (klstM[m] ? fk(klstM[m]) : '—') + '</td><td>'
        + ((dm[m] || []).map(d => esc(STADA[d.stada] || d.stada) + (d.upphaed > 1 ? ' · ' + fm(d.upphaed) + ' kr' : '') + (d.klst ? ' · ' + fk(d.klst) + ' klst' : '')
            + (d.osent ? ' <b style="color:#465b80">· ósent</b>' : d.a_reikningi ? ' <small>· á reikningi</small>' : (d.stada === 'draft' || d.stada === 'overdue') ? ' <small>· eldri en síðasti reikningur</small>' : '')).join('<br>') || '<span style="color:#b5522a">engin drög</span>') + '</td></tr>').join('');
      const greittCell = r => r.banki ? '<td class="ok">✓ banki ' + fd(r.banki) + '</td>' : r.greitt ? '<td class="ok">✓ Payday' + (r.payday_greitt ? ' ' + fd(r.payday_greitt) : '') + '</td>' : '<td class="warn">⚠ ógreitt' + (r.gjalddagi ? ' (gjd. ' + fd(r.gjalddagi) + ')' : '') + '</td>';
      const rRows = (v.reikningar || []).map(r => '<tr><td>' + esc(r.nr) + '</td><td>' + fd(r.dags) + '</td><td class="n">' + fm(r.upphaed) + '</td>' + greittCell(r)
        + '<td><a href="/api/payday-invoice-pdf?tilvisun=' + encodeURIComponent(r.nr) + '" target="_blank" rel="noopener" style="text-decoration:none">📄</a></td></tr>').join('');
      const sRows = (v.starfsmenn || []).map(s => '<tr><td>' + esc(s.nafn) + '</td><td class="n">' + fk(s.klst) + '</td></tr>').join('');
      const k = (cls, l, val, x) => '<div class="tvm-k ' + cls + '"><div class="l">' + l + '</div><div class="v">' + val + '</div>' + (x ? '<div class="x">' + x + '</div>' : '') + '</div>';
      det = '<div class="tvm-dh"><button type="button" class="tvm-nav" data-tvm-nav="-1"' + (i <= 0 ? ' disabled' : '') + '>◀</button>'
        + '<button type="button" class="tvm-nav" data-tvm-nav="1"' + (i >= syn.length - 1 ? ' disabled' : '') + '>▶</button>'
        + '<h3>' + esc(v.verk) + '</h3><span class="tv-card-sub">' + (i + 1) + ' / ' + syn.length + '</span></div>'
        + '<div class="tv-card-sub" style="margin-bottom:6px">' + (v.kunni ? 'Greiðandi: <button type="button" class="tvm-link" data-tvm-kunni="' + esc(v.kunni) + '">' + esc(v.kunni) + ' ↗</button>' : 'Greiðandi óskráður') + ' · ' + (FL[v.flokkur] ? FL[v.flokkur].toLowerCase() : v.tegund === 'timavinna' ? 'tímavinna' : v.tegund === 'fastur' ? 'fast verk (ekki tímavinna)' : 'innra verk') + (v.utan_verdskrar ? ' (sjálfgefinn taxti — skráðu verkið í verðskrá)' : '') + ' · taxti ' + fm(v.taxti) + ' kr/klst</div>'
        + '<div class="tvm-heild">'
        + k('', 'Tímar ' + ar, fk(v.klst) + ' klst', v.faerslur + ' færslur')
        + k('', 'Virði á taxta', fm(v.virdi) + ' kr', 'án vsk')
        + k('', 'Sent (reikningar)', fm(v.reikningsfaert) + ' kr', (v.reikningar || []).length + ' reikn. m/vsk')
        + k('ok', 'Greitt', fm(v.greitt) + ' kr', 'Payday + banki')
        + k(v.ogreitt > 0 ? 'warn' : '', 'Ógreitt', fm(v.ogreitt) + ' kr', '')
        + k('', 'Ósend drög', fm(v.osent_drog) + ' kr', '') + '</div>'
        + '<div class="tvm-h4">Per mánuður — tímar og drög</div>'
        + (mRows ? '<table class="tvm-t"><thead><tr><th>Mánuður</th><th class="n">Tímavera</th><th>Drög / staða</th></tr></thead><tbody>' + mRows + '</tbody></table>' : '<div class="tv-card-sub">Engir tímar.</div>')
        + '<div class="tvm-h4">Sendir reikningar ' + ar + '</div>'
        + (rRows ? '<table class="tvm-t"><thead><tr><th>Nr.</th><th>Útgefinn</th><th class="n">Upphæð</th><th>Greitt</th><th></th></tr></thead><tbody>' + rRows + '</tbody></table>' : '<div class="tv-card-sub" style="margin-bottom:10px">Enginn sendur reikningur paraður við þetta verk.</div>')
        + '<details><summary class="tvm-h4" style="cursor:pointer">Starfsmenn (' + (v.starfsmenn || []).length + ')</summary><table class="tvm-t"><tbody>' + sRows + '</tbody></table></details>';
    }
    box.innerHTML = '<div class="tv-card-head"><div class="tv-card-title">Master yfirlit — öll verk ' + ar + '</div>'
      + '<div class="tv-card-sub">Tímavera × það sem er sent · greitt = Payday eða banki' + (H.banki_til ? ' (banki til ' + fd(H.banki_til) + ')' : '') + ' · smelltu á verk eða flettu með ◀ ▶</div></div>'
      + '<div class="tvm-heild">'
      + '<div class="tvm-k"><div class="l">Tímar alls</div><div class="v">' + fk(H.klst) + ' klst</div><div class="x">' + fk(H.klst_timavinna) + ' klst í tímavinnu</div></div>'
      + '<div class="tvm-k"><div class="l">Virði tímavinnu</div><div class="v">' + fm(H.virdi_timavinna) + ' kr</div><div class="x">tímar × taxti, án vsk</div></div>'
      + '<div class="tvm-k"><div class="l">Sent (reikningar)</div><div class="v">' + fm(H.reikningsfaert) + ' kr</div><div class="x">m/vsk · ' + (H.opadir_n ? H.opadir_n + ' óparaðir við verk' : 'allir paraðir') + '</div></div>'
      + '<div class="tvm-k ok"><div class="l">Greitt</div><div class="v">' + fm(H.greitt) + ' kr</div></div>'
      + '<div class="tvm-k ' + (H.ogreitt > 0 ? 'warn' : '') + '"><div class="l">Ógreitt</div><div class="v">' + fm(H.ogreitt) + ' kr</div></div>'
      + '<div class="tvm-k"><div class="l">Ósend drög</div><div class="v">' + fm(H.osent_drog) + ' kr</div></div></div>'
      + nyjustuHtml(V)
      + '<div class="tvm-bar"><span class="tv-card-sub">' + syn.length + ' af ' + V.length + ' verkum' + (SIA.flokkar.length ? ' · flokkasían efst gildir (' + SIA.flokkar.map(k => FL[k] || k).join(', ') + ')' : ' · öll verk') + ' · starfsmannssían gildir ekki hér</span>'
      + '<input type="search" placeholder="🔍 Leita að verki eða greiðanda" value="' + esc(W.leit) + '" data-tvm-leit></div>'
      + '<div class="tvm-grid"><div class="tvm-list">' + rows + '</div><div class="tvm-detail">' + det + '</div></div>';
    const inp = box.querySelector('[data-tvm-leit]');
    inp.addEventListener('input', () => { W.leit = inp.value; const pos = inp.selectionStart; teikna(); const n = box.querySelector('[data-tvm-leit]'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {} });
  };
  if (!box.__tvm) {
    box.__tvm = true;
    box.addEventListener('click', e => {
      const r = e.target.closest('[data-tvm-v]'); if (r) { W.val = r.dataset.tvmV; teikna(); return; }
      const n = e.target.closest('[data-tvm-nav]'); if (n) { const rs = [...box.querySelectorAll('[data-tvm-v]')].map(x => x.dataset.tvmV); const i = rs.indexOf(W.val) + Number(n.dataset.tvmNav); if (rs[i]) { W.val = rs[i]; teikna(); const on = box.querySelector('.tvm-row.on'); if (on) on.scrollIntoView({ block: 'nearest' }); } return; }
      const kk = e.target.closest('[data-tvm-kunni]'); if (kk) { const o = (window.__bhOpna = window.__bhOpna || {}); o.nafn = kk.dataset.tvmKunni; o.vk_kt = ''; try { window.state.ui.activeTab = 'vidskiptavinir'; save({ nav: true }); render(); } catch (_) { location.hash = '#vidskiptavinir'; } }
    });
  }
  if (W.gogn[ar]) { teikna(); return; }
  box.innerHTML = '<div class="tv-card-head"><div class="tv-card-title">Master yfirlit — öll verk ' + ar + '</div><div class="tv-card-sub">Sæki…</div></div>';
  fetch('/api/verkkaupar?timavera_master=1&ar=' + ar, { cache: 'no-store' }).then(r => r.json().then(j => ({ ok: r.ok, j })))
    .then(({ ok, j }) => { W.gogn[ar] = ok && j && j.verk ? j : { villa: (j && j.error) || 'Náði ekki í gögn' }; if (W.ar === ar) teikna(); })
    .catch(e => { W.gogn[ar] = { villa: String(e.message || e) }; if (W.ar === ar) teikna(); });
}
