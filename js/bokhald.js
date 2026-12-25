// bokhald.js — flipinn „Bókhald“ í hub-inum (02.12.2026).
// Fyrsti hluti: BÓKHALDSLYKLASTÝRING — lyklar (grunnlyklanúmer DK) flokkaðir eins og rekstrarreikningur og
// efnahagur, hver lykill tengdur framtalslykli (reit á RSK 1.04), VSK-þrepi og flokki. Allt opnast/lokast,
// lykill opnast í spjaldi til hliðar. Gögn: /api/bok-lyklar (aðeins stjórnandi). Lykli er aldrei eytt.
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const OFL = '__oflokkad';
  const st = { gogn: null, valinn: null, leit: '', lokad: {}, syna_ovirka: false, innfl: false, bod: '' };
  let view = null;

  /* Hausinn á forskoðuninni á að stoppa NEÐAN við fastan efsta borða hubbsins; annars fer lokatakkinn undir hann. */
  function hausTopp() {
    const tb = document.querySelector('header.topbar'), c = tb && getComputedStyle(tb);
    const h = c && (c.position === 'sticky' || c.position === 'fixed') ? tb.offsetHeight : 0;
    document.documentElement.style.setProperty('--bk-haus-topp', h + 'px');
  }
  window.bkHausTopp = hausTopp;
  window.addEventListener('resize', hausTopp);
  function stilar() {
    hausTopp();
    if (document.getElementById('bk-stilar')) return;
    const s = document.createElement('style');
    s.id = 'bk-stilar';
    s.textContent = [
      '.bk-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(280px,1fr);gap:16px;align-items:start}',
      '@media(max-width:820px){.bk-grid{grid-template-columns:minmax(0,1fr)}}',
      '.bk-kort{background:var(--card,#fff);border:1px solid var(--line,var(--border));border-radius:var(--radius,8px);overflow:hidden}',
      '.bk-r{display:flex;align-items:center;gap:8px;padding:7px 10px;border-bottom:1px solid var(--line,var(--border));font-size:13px;cursor:pointer;min-height:36px}',
      '.bk-r:last-child{border-bottom:0}.bk-r:hover{background:rgba(127,127,127,.08)}',
      '.bk-fl{font-weight:600;background:rgba(127,127,127,.06)}.bk-hl{font-weight:600;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:var(--gold-deep);cursor:default;background:transparent}',
      '.bk-hl:hover{background:transparent}',
      '.bk-l{padding-left:30px}.bk-nr{font-variant-numeric:tabular-nums;font-weight:600;min-width:52px}',
      '.bk-h{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.bk-m{font-size:11px;padding:1px 7px;border-radius:10px;border:1px solid var(--line,var(--border));color:var(--muted);white-space:nowrap}',
      '.bk-m.vantar{border-color:#b8860b;color:#7a5a12}.bk-ov{opacity:.5}.bk-val{outline:2px solid var(--gold-deep);outline-offset:-2px}',
      '.bk-or{display:inline-block;width:14px;color:var(--muted)}',
      '.bk-sp{padding:14px}.bk-sp label{display:block;font-size:11px;color:var(--muted);margin:10px 0 3px;letter-spacing:.5px}',
      '.bk-sp input[type=text],.bk-sp select,.bk-sp textarea{width:100%;box-sizing:border-box;padding:7px 9px;font:inherit;font-size:13px;border:1px solid var(--line,var(--border));border-radius:6px;background:var(--card,#fff);color:var(--text)}',
      '.bk-sp textarea{min-height:60px;resize:vertical}.bk-takkar{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}',
      '#bk-fs-skjal,#bk-bk-spjald{overflow:visible}.bk-haus{position:sticky;top:var(--bk-haus-topp,0px);z-index:5;display:flex;justify-content:space-between;gap:8px;align-items:center;margin:-14px -14px 10px;padding:9px 10px 9px 14px;background:var(--card,#fff);border-bottom:1px solid var(--line,var(--border));border-radius:var(--radius,8px) var(--radius,8px) 0 0}',
      '.bk-haus-t{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bk-haus-k{display:flex;gap:6px;flex-shrink:0}.bk-x{min-width:44px;min-height:40px;justify-content:center}',
      '.bk-vegna{margin:0 0 10px;padding:8px 10px;border-left:3px solid var(--gold-deep);background:rgba(127,127,127,.08);font-size:13px;overflow-wrap:anywhere}.bk-vegna b{margin-right:6px}',
      '.bk-bod{font-size:12.5px;margin-top:10px}.bk-villa{color:#a32d2d}.bk-ok{color:#2f6b1f}',
      '.bk-tomt{padding:22px 16px;color:var(--muted);font-size:13px;line-height:1.6}',
      '.bk-virkt{border-color:var(--gold-deep)!important;color:var(--gold-deep)!important;font-weight:600!important}',
      '#bk-teya-saekja{margin-left:auto;min-height:36px;font-weight:700}#bk-teya-saekja:disabled{opacity:.65;cursor:wait}',
      '#bk-teya-saekja-bod{margin:0;max-width:320px;line-height:1.35}',
      '.bk-skrun{overflow-x:auto}.bk-ar{border-collapse:collapse;width:100%;font-size:12.5px;font-variant-numeric:tabular-nums}',
      '.bk-ar th,.bk-ar td{padding:6px 9px;border-bottom:1px solid var(--line,var(--border));text-align:right;white-space:nowrap}',
      '.bk-ar thead th{font-size:11px;letter-spacing:.5px;color:var(--muted);font-weight:600}',
      '.bk-ar th[scope=row],.bk-ar thead th:first-child{text-align:left;position:sticky;left:0;background:var(--card,#fff);z-index:1;font-weight:400}',
      '.bk-ar tr.bk-adal th,.bk-ar tr.bk-adal td{font-weight:600}.bk-ar tr.bk-und th,.bk-ar tr.bk-und td{color:var(--muted)}',
      '.bk-ar tr.bk-smell{cursor:pointer}.bk-ar .bk-sam{font-weight:600;border-left:1px solid var(--line,var(--border))}',
      '.bk-ar .bk-tom{color:var(--muted)}.bk-ar .bk-neg{color:#a32d2d}.bk-ar .bk-mis{color:#a32d2d;font-weight:600}',
      '.bk-st{color:#7a5a12;font-weight:600;margin-left:2px;cursor:help}',
      '.bk-inn{width:104px;box-sizing:border-box;padding:5px 7px;font:inherit;font-size:12.5px;text-align:right;border:1px solid var(--line,var(--border));border-radius:6px;background:var(--card,#fff);color:var(--text)}',
      '.bk-tb .bk-bod{margin-top:2px;font-size:11.5px}.bk-h2{font-size:15px;font-weight:600;margin:22px 0 4px}',
      '.bk-ath{font-size:12.5px;color:var(--muted);margin:14px 0 0;padding-left:18px;line-height:1.6}',
      '.bk-vsk-simi{display:none;font-size:13px;line-height:1.5;margin:0 0 8px;padding-left:18px}@media(max-width:900px){.bk-vsk-simi{display:block}}',
      '.bk-grid-fs{grid-template-columns:minmax(0,1.25fr) minmax(320px,1fr)}@media(max-width:900px){.bk-grid-fs{grid-template-columns:minmax(0,1fr)}}',
      '.bk-fs td.bk-vinstri{text-align:left;max-width:220px;overflow:hidden;text-overflow:ellipsis}.bk-fs .bk-m{margin-right:4px}',
      '.bk-fs tr.bk-smell:hover td,.bk-fs tr.bk-smell:hover th{background:rgba(127,127,127,.08)}.bk-fs tr.bk-valrod td,.bk-fs tr.bk-valrod th{background:rgba(143,106,28,.14)}',
      '.bk-fs tfoot td,.bk-fs tfoot th{border-top:2px solid var(--line,var(--border));border-bottom:0}',
      '.bk-pdf{width:100%;height:460px;border:1px solid var(--line,var(--border));border-radius:6px;margin:10px 0;background:#fff}.bk-mynd{max-width:100%;border-radius:6px;margin:10px 0}',
      '.bk-k{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:3px 0}.bk-k span:first-child{color:var(--muted);white-space:nowrap}.bk-k span:last-child{text-align:right}',
      // 08.12.2026 — skýrari „lestur" á tengdum/leituðum fylgiskjölum (skjalLina í bokhald-banki.js)
      '.bk-slina{padding:9px 0;border-bottom:1px solid var(--line,var(--border))}.bk-slina:last-child{border-bottom:0}',
      '.bk-slina-h{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}',
      '.bk-slina-t{min-width:0;font-size:13.5px;line-height:1.3;color:var(--text)}.bk-slina-t b{font-weight:600}',
      '.bk-slina-nr{margin-left:7px;font-size:12px;color:var(--muted)}',
      '.bk-slina-tk{display:flex;gap:6px;flex-shrink:0;white-space:nowrap;flex-wrap:wrap;justify-content:flex-end}',
      '.bk-slina-meta{display:flex;align-items:center;gap:6px 12px;flex-wrap:wrap;margin-top:3px;font-size:12.5px;color:var(--muted)}',
      '.bk-slina-upph{font-weight:600;color:var(--text)}',
      '.bk-slina-flag{font-size:11px;padding:1px 7px;border-radius:99px;background:rgba(127,127,127,.14);color:var(--muted)}',
      '.bk-slina-lys{margin-top:5px;font-size:12.5px;color:var(--text);line-height:1.45}',
      '.bk-slina-vegna{margin-top:5px;font-size:12.5px;color:var(--text);padding:5px 9px;border-left:3px solid var(--gold-deep,#b8860b);background:rgba(127,127,127,.07);border-radius:0 5px 5px 0}.bk-slina-vegna b{color:var(--muted);font-weight:600;margin-right:6px;font-size:11px;text-transform:uppercase;letter-spacing:.04em}',
      '.bk-val2{padding:6px 8px;font-size:12px;border:1px solid var(--border);border-radius:6px;background:var(--card,#fff);color:var(--text)}',
      '.bk-tengill{text-decoration:underline dotted;cursor:pointer}td[data-fman],td[data-uman]{cursor:pointer}',
      '#bk-fs-skil{cursor:col-resize;border-radius:5px;background:var(--line,var(--border));align-self:stretch;min-height:120px;touch-action:none}#bk-fs-skil:hover,#bk-fs-skil:focus{background:var(--gold-deep);outline:0}',
      '.bk-grid-fs{gap:6px}@media(max-width:900px){#bk-fs-skil{display:none!important}}.bk-fs td.bk-lysing{max-width:340px;color:var(--text)}',
      '.bk-reglubar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12.5px;padding:8px 12px;margin-bottom:10px;border:1px dashed var(--gold-deep);border-radius:8px}',
      '.bk-grid-fs.bk-ein{grid-template-columns:minmax(0,1fr)}.bk-xlhost{max-height:72vh;overflow:auto}',
      '.bk-xl{font-size:12px;border-collapse:separate;border-spacing:0}.bk-xl th,.bk-xl td{padding:4px 7px;border-right:1px solid var(--line,var(--border));border-bottom:1px solid var(--line,var(--border))}',
      '.bk-xl thead th{position:sticky;top:0;z-index:3;background:var(--bg-2,#efece4);color:var(--text);text-align:center;font-weight:600}.bk-xl thead tr.bk-stafir th{font-weight:400;color:var(--muted);font-size:11px;padding:2px 7px}',
      '.bk-xl thead tr:nth-child(2) th{top:21px}.bk-xl tbody th[scope=row],.bk-xl thead th:first-child,.bk-xl tfoot th:first-child{position:sticky;left:0;z-index:2;background:var(--bg-2,#efece4);color:var(--muted);text-align:center;min-width:34px;font-weight:400}',
      '.bk-xl thead th:first-child{z-index:4}.bk-xl td.bk-breyta{cursor:cell}.bk-xl td.bk-breyta:hover,.bk-xl td.bk-breyta:focus{outline:2px solid var(--gold-deep);outline-offset:-2px}',
      '.bk-reitval{font:inherit;font-size:12px;max-width:260px;padding:1px 2px;border:0;background:var(--card,#fff);color:var(--text)}',
    ].join('\n');
    document.head.appendChild(s);
  }

  async function kalla(body) {
    const r = await fetch('/api/bok-lyklar', body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
    return j;
  }
  async function saekja() { st.gogn = await kalla(); }

  function synilegir() {
    const q = st.leit.trim().toLowerCase();
    return (st.gogn.lyklar || []).filter((l) => (st.syna_ovirka || l.virkur !== false) && (!q || l.numer.indexOf(q) === 0 || String(l.heiti).toLowerCase().indexOf(q) >= 0));
  }

  function teiknaLista() {
    const g = st.gogn, lyklar = synilegir();
    const framtal = {}; (g.framtalslyklar || []).forEach((f) => { framtal[f.numer] = f; });
    const hopar = {}; lyklar.forEach((l) => { (hopar[l.flokkur || OFL] = hopar[l.flokkur || OFL] || []).push(l); });
    const radLykils = (l) => {
      const n = (g.notkun || {})[l.numer];
      return '<div class="bk-r bk-l' + (l.virkur === false ? ' bk-ov' : '') + (st.valinn === l.numer ? ' bk-val' : '') + '" data-lykill="' + esc(l.numer) + '">'
        + '<span class="bk-nr">' + esc(l.numer) + '</span><span class="bk-h" title="' + esc(l.heiti) + '">' + esc(l.heiti) + '</span>'
        + (l.vsk_threp == null && !l.vsk_kodi ? '' : '<span class="bk-m">VSK ' + esc([l.vsk_kodi, l.vsk_threp == null ? null : l.vsk_threp + ' %'].filter(Boolean).join(' · ')) + '</span>')
        + (l.framtalslykill ? '<span class="bk-m" title="' + esc((framtal[l.framtalslykill] || {}).heiti || '') + '">RSK ' + esc(l.framtalslykill) + '</span>' : '<span class="bk-m vantar">Framtalslykil vantar</span>')
        + (n ? '<span class="bk-m" title="Skjöl og reglur sem nota lykilinn">' + (n.skjol + n.reglur) + ' í notkun</span>' : '')
        + (l.virkur === false ? '<span class="bk-m">Óvirkur</span>' : '') + '</div>';
    };
    const hopur = (id, heiti) => {
      const rad = hopar[id]; if (!rad) return '';
      const lok = !!st.lokad[id];
      return '<div class="bk-r bk-fl" data-hopur="' + esc(id) + '"><span class="bk-or">' + (lok ? '▸' : '▾') + '</span><span class="bk-h">' + esc(heiti) + '</span><span class="bk-m">' + rad.length + '</span></div>'
        + (lok ? '' : rad.map(radLykils).join(''));
    };
    let html = '';
    ['rekstur', 'efnahagur'].forEach((hluti) => {
      const inni = g.flokkar.filter((f) => f.hluti === hluti).map((f) => hopur(f.id, f.heiti)).join('');
      if (inni) html += '<div class="bk-r bk-hl">' + (hluti === 'rekstur' ? 'Rekstrarreikningur' : 'Efnahagsreikningur') + '</div>' + inni;
    });
    html += hopur(OFL, 'Óflokkaðir lyklar');
    if (!(g.lyklar || []).length) {
      html = '<div class="bk-tomt"><b>Engir bókhaldslyklar skráðir enn.</b><br>Límdu inn lyklalistann úr DK með „Flytja inn lista“ (ein lína á lykil: númer og heiti), eða stofnaðu lykil með „Nýr lykill“. Kerfið býr aldrei til lykilnúmer sjálft.</div>';
    } else if (!lyklar.length) html = '<div class="bk-tomt">Enginn lykill passar við leitina.</div>';
    view.querySelector('#bk-listi').innerHTML = html;
    const alls = (g.lyklar || []).length, an = (g.lyklar || []).filter((l) => l.virkur !== false && !l.framtalslykill).length, ofl = (g.lyklar || []).filter((l) => l.virkur !== false && !l.flokkur).length;
    view.querySelector('#bk-meta').textContent = alls + ' lyklar · ' + ofl + ' óflokkaðir · ' + an + ' án framtalslykils · ' + (g.framtalslyklar || []).length + ' framtalslyklar RSK';
  }

  function teiknaSpjald() {
    const g = st.gogn, host = view.querySelector('#bk-spjald');
    if (st.innfl) {
      host.innerHTML = '<div class="bk-sp"><div style="font-weight:600">Flytja inn lyklalista</div>'
        + '<div class="rg-sub">Ein lína á lykil: <b>númer</b> og <b>heiti</b>, aðskilin með tab, semíkommu eða bili (afritað beint úr DK eða Excel). Lyklar sem eru til fá aðeins nýtt heiti — tengingar haldast.</div>'
        + '<label for="bk-texti">Listi</label><textarea id="bk-texti" style="min-height:180px" placeholder="1000&#9;Seldar vörur"></textarea>'
        + '<div class="bk-takkar"><button class="rg-tool" id="bk-profa">Prófa</button><button class="rg-tool" id="bk-flytja">Flytja inn</button><button class="rg-tool" id="bk-haetta">Hætta við</button></div>'
        + '<div class="bk-bod" id="bk-bod">' + st.bod + '</div></div>';
      return;
    }
    const nyr = st.valinn === '+';
    const l = nyr ? { numer: '', heiti: '', virkur: true } : (g.lyklar || []).find((x) => x.numer === st.valinn);
    if (!l) { host.innerHTML = '<div class="bk-tomt">Veldu lykil til að sjá og breyta: heiti, flokkur, VSK-þrep og framtalslykill (reitur á skattframtali rekstraraðila, RSK 1.04).</div>'; return; }
    const val = (a, b) => (String(a == null ? '' : a) === String(b) ? ' selected' : '');
    const kaflar = {}; (g.framtalslyklar || []).forEach((f) => { (kaflar[f.kafli || 'Annað'] = kaflar[f.kafli || 'Annað'] || []).push(f); });
    const frOpt = Object.keys(kaflar).map((k) => '<optgroup label="' + esc(k) + '">' + kaflar[k].map((f) => '<option value="' + esc(f.numer) + '"' + val(l.framtalslykill, f.numer) + '>' + esc(f.numer + ' — ' + f.heiti) + (f.stadfest ? '' : ' (óstaðfest)') + '</option>').join('') + '</optgroup>').join('');
    const n = (g.notkun || {})[l.numer];
    host.innerHTML = '<div class="bk-sp"><div style="font-weight:600">' + (nyr ? 'Nýr lykill' : 'Lykill ' + esc(l.numer)) + '</div>'
      + '<label for="bk-numer">Lykilnúmer (DK)</label><input type="text" id="bk-numer" inputmode="numeric" value="' + esc(l.numer) + '"' + (nyr ? '' : ' disabled') + ' placeholder="4330">'
      + '<label for="bk-heiti">Heiti</label><input type="text" id="bk-heiti" value="' + esc(l.heiti) + '" placeholder="Bifreiðakostnaður">'
      + '<label for="bk-flokkur">Flokkur í rekstrar- eða efnahagsreikningi</label><select id="bk-flokkur"><option value="">Óflokkað</option>'
      + g.flokkar.map((f) => '<option value="' + esc(f.id) + '"' + val(l.flokkur, f.id) + '>' + esc((f.hluti === 'rekstur' ? 'Rekstur · ' : 'Efnahagur · ') + f.heiti) + '</option>').join('') + '</select>'
      + '<label for="bk-vsk">Sjálfgefið VSK-þrep</label><select id="bk-vsk"><option value="">Ekkert</option><option value="24"' + val(l.vsk_threp, 24) + '>24 %</option><option value="11"' + val(l.vsk_threp, 11) + '>11 %</option><option value="0"' + val(l.vsk_threp, 0) + '>0 % / undanþegið</option></select>'
      + '<label for="bk-vskkodi">VSK-kóði (t.d. U2 = sala efra þrep, I1 = innkaup neðra þrep)</label><input type="text" id="bk-vskkodi" value="' + esc(l.vsk_kodi || '') + '" placeholder="U2" maxlength="2">'
      + '<label for="bk-framtal">Framtalslykill / skattlykill (RSK 1.04)</label><select id="bk-framtal"><option value="">Ótengt</option>' + frOpt + '</select>'
      + (!(g.framtalslyklar || []).length ? '<div class="rg-sub">Framtalslyklar Skattsins eru ekki komnir í skrána enn.</div>' : '')
      + '<label for="bk-nota">Athugasemd</label><textarea id="bk-nota">' + esc(l.nota || '') + '</textarea>'
      + (n ? '<div class="rg-sub">Í notkun: ' + n.skjol + ' skjöl, ' + n.reglur + ' innlestrarreglur.</div>' : '')
      + (l.stadfest_af ? '<div class="rg-sub">Síðast vistað af: ' + esc(l.stadfest_af) + '</div>' : '')
      + '<div class="bk-takkar"><button class="rg-tool" id="bk-vista">Vista</button>'
      + (nyr ? '' : '<button class="rg-tool" id="bk-virkni">' + (l.virkur === false ? 'Gera virkan' : 'Gera óvirkan') + '</button>')
      + '<button class="rg-tool" id="bk-loka">Loka</button></div><div class="bk-bod" id="bk-bod">' + st.bod + '</div></div>';
  }
  function teikna() { teiknaLista(); teiknaSpjald(); }
  const bod = (texti, villa) => { st.bod = '<span class="' + (villa ? 'bk-villa' : 'bk-ok') + '">' + esc(texti) + '</span>'; const b = view.querySelector('#bk-bod'); if (b) b.innerHTML = st.bod; };

  async function smellt(e) {
    const t = e.target.closest('[data-hopur],[data-lykill],button'); if (!t || !view.contains(t)) return;
    try {
      if (t.dataset.hopur) { st.lokad[t.dataset.hopur] = !st.lokad[t.dataset.hopur]; return teiknaLista(); }
      if (t.dataset.lykill) { st.valinn = t.dataset.lykill; st.innfl = false; st.bod = ''; return teikna(); }
      const id = t.id;
      if (id === 'bk-opna' || id === 'bk-lokaollu') { st.lokad = {}; if (id === 'bk-lokaollu') st.gogn.flokkar.concat([{ id: OFL }]).forEach((f) => { st.lokad[f.id] = true; }); return teiknaLista(); }
      if (id === 'bk-nyr') { st.valinn = '+'; st.innfl = false; st.bod = ''; return teiknaSpjald(); }
      if (id === 'bk-innfl') { st.innfl = true; st.bod = ''; return teiknaSpjald(); }
      if (id === 'bk-loka' || id === 'bk-haetta') { st.valinn = null; st.innfl = false; st.bod = ''; return teikna(); }
      if (id === 'bk-vista') {
        const lykill = { numer: view.querySelector('#bk-numer').value.trim(), heiti: view.querySelector('#bk-heiti').value, flokkur: view.querySelector('#bk-flokkur').value || null,
          vsk_threp: view.querySelector('#bk-vsk').value, vsk_kodi: view.querySelector('#bk-vskkodi').value, framtalslykill: view.querySelector('#bk-framtal').value || null, nota: view.querySelector('#bk-nota').value };
        const til = (st.gogn.lyklar || []).find((x) => x.numer === lykill.numer);
        if (st.valinn === '+' && til) return bod('Lykill ' + lykill.numer + ' er þegar til. Opnaðu hann til að breyta.', true);
        if (til) lykill.virkur = til.virkur;
        t.disabled = true;
        const j = await kalla({ action: 'vista', lykill });
        await saekja(); st.valinn = j.lykill.numer; st.bod = '<span class="bk-ok">Vistað</span>'; return teikna();
      }
      if (id === 'bk-virkni') {
        const l = st.gogn.lyklar.find((x) => x.numer === st.valinn);
        await kalla({ action: 'virkni', numer: l.numer, virkur: l.virkur === false });
        await saekja(); st.bod = '<span class="bk-ok">' + (l.virkur === false ? 'Lykill virkur' : 'Lykill óvirkur') + '</span>'; return teikna();
      }
      if (id === 'bk-profa' || id === 'bk-flytja') {
        const texti = view.querySelector('#bk-texti').value;
        if (!texti.trim()) return bod('Límdu listann inn fyrst.', true);
        t.disabled = true;
        const j = await kalla({ action: 'flytja_inn', texti, profa: id === 'bk-profa' });
        const sam = j.nyir + ' nýir, ' + j.uppfaerdir + ' með nýtt heiti, ' + j.obreyttir + ' óbreyttir' + (j.nyir_framtalslyklar ? ', ' + j.nyir_framtalslyklar + ' nýir skattlyklar (óstaðfestir)' : '') + (j.hafnad.length ? ', ' + j.hafnad.length + ' línum hafnað' : '');
        const haf = j.hafnad.slice(0, 8).map((h) => '<div class="bk-villa">' + esc((h.lina ? 'Lína ' + h.lina + ': ' : '') + h.texti + ' — ' + h.astaeda) + '</div>').join('');
        st.bod = '<span class="bk-ok">' + esc((j.profa ? 'Prófun: ' : 'Flutt inn: ') + sam) + '</span>' + haf;
        if (!j.profa) { await saekja(); teiknaLista(); }
        view.querySelector('#bk-bod').innerHTML = st.bod; t.disabled = false; return;
      }
    } catch (err) { bod(err.message || String(err), true); if (t.tagName === 'BUTTON') t.disabled = false; }
  }

  async function synaLykla() {
    stilar();
    view.innerHTML = '<div class="rg-wrap">' + flipar('lyklar') + '<div class="rg-header"><div>'
      + '<div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">Bókhald · lyklastýring</div>'
      + '<h1 class="rg-h1">Bókhaldslyklar <span class="rg-sub" id="bk-meta">Sækir…</span></h1>'
      + '<div class="rg-sub">Grunnlyklar DK, flokkaðir í rekstrar- og efnahagsreikning og tengdir reitum skattframtals (RSK 1.04). Sama lyklaskrá fyrir bæði félög.</div></div>'
      + '<div class="rg-controls"><input type="search" id="bk-leit" placeholder="Leita að númeri eða heiti" aria-label="Leita að lykli" style="padding:6px 10px;font-size:12px;border:1px solid var(--border);border-radius:6px;min-width:190px">'
      + '<label style="font-size:12px;display:inline-flex;gap:5px;align-items:center"><input type="checkbox" id="bk-ovirkir"> Sýna óvirka</label>'
      + '<button class="rg-tool" id="bk-opna">Opna allt</button><button class="rg-tool" id="bk-lokaollu">Loka öllu</button>'
      + '<button class="rg-tool" id="bk-nyr">Nýr lykill</button><button class="rg-tool" id="bk-innfl">Flytja inn lista</button></div></div>'
      + '<div class="bk-grid"><div class="bk-kort" id="bk-listi"><div class="bk-tomt">Sækir lykla…</div></div><div class="bk-kort" id="bk-spjald"></div></div></div>';
    try { await saekja(); if (view.querySelector('#bk-listi')) teikna(); }
    catch (err) {
      const l = view.querySelector('#bk-listi');
      if (l) l.innerHTML = '<div class="bk-tomt bk-villa">' + esc(err.message || err) + '</div>';
      const m = view.querySelector('#bk-meta'); if (m) m.textContent = '';
    }
  }

  // ── Árið: allir mánuðir hlið við hlið + VSK-tímabil (reiknað · skilað · mismunur) ────────────────────
  const ar = { syn: 'stada', felag: 'brunaholf', ar: new Date().getFullYear(), gogn: null, opid: {}, bod: {} };
  const FELOG = [['slokkvitaeki', 'Brunahólf Slökkvitæki'], ['brunaholf', 'Brunahólf']];
  const FLOKKAHEITI = { verkstaedi: 'Verkstæði', verk: 'Verk', lager: 'Lager', efni: 'Efni', rekstur: 'Rekstur', bill: 'Bíll', hugbunadur: 'Hugbúnaður', annad: 'Annað' };
  // Eigin þúsundaskil: toLocaleString('is-IS') fellur á ensku (kommur) í vöfrum án íslenskra staðfærslugagna.
  const kr = (n) => { const x = Math.round(n || 0); return (x < 0 ? '−' : '') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  // Félagsrofinn efst (05.12.2026, Agnar: „auglýsara hvaða gögn eru í brunahólf eða slökkvitæki“). ar.felag er eina valið.
  const ROFI = [['brunaholf', 'Brunahólf', 'kt. 520417-2300', 'var(--bk-bh,#17140f)', 'var(--bk-bh-t,#f6e7c1)'], ['slokkvitaeki', 'Brunahólf Slökkvitæki', 'kt. 600508-0400', '#9b1c1c', '#ffffff']];
  const rofaNota = (virkur) => (virkur === 'reglur' || virkur === 'lyklar' ? 'Þessi flipi gildir fyrir bæði félög' : virkur === 'faerslur' && fs.felag === 'ovist' ? 'Listinn sýnir núna færslur þar sem félag er óvíst' : '');
  const rofi = (virkur) => { const v = ROFI.find((x) => x[0] === ar.felag) || ROFI[0];
    return '<div id="bk-rofi" style="display:flex;gap:10px;flex-wrap:wrap;align-items:stretch;margin-bottom:10px;padding-bottom:10px;border-bottom:5px solid ' + v[3] + '">'
      + '<div role="group" aria-label="Félag" style="display:flex;gap:8px;flex-wrap:wrap">' + ROFI.map((x) => { const on = x[0] === ar.felag;
        return '<button type="button" data-bkfelag="' + x[0] + '" aria-pressed="' + on + '" style="min-height:48px;padding:7px 12px;border-radius:10px;cursor:pointer;font-family:inherit;text-align:left;border:2px solid ' + x[3] + ';background:' + (on ? x[3] : '#fff') + ';color:' + (on ? x[4] : x[3]) + '"><span style="display:block;font-size:16px;font-weight:700">' + (on ? '● ' : '○ ') + x[1] + '</span><span style="display:block;font-size:11.5px">' + x[2] + '</span></button>'; }).join('') + '</div>'
      + (rofaNota(virkur) ? '<span style="align-self:center;font-size:13px;font-weight:700;color:#7a4b00">' + rofaNota(virkur) + '</span>' : '')
      + (window.bokInnholf ? window.bokInnholf.takki() : '') + (window.bokDeiling ? window.bokDeiling.takki() : '') + (window.bokTekjur ? window.bokTekjur.html(ar.felag) : '') + '</div>'; };
  const teiknaRofa = () => { const e = view && view.querySelector('#bk-rofi'); if (e) e.outerHTML = rofi(ar.syn); };
  const veljaFelag = (f) => { if (!ROFI.some((x) => x[0] === f)) return; ar.felag = f; ar.bod = {}; fs.felag = null; fs.seljandi = ''; fs.valin = null; fs.skjal = null; };
  const endurhlada = () => { ar.gogn = null; ar.bod = {}; fs.gogn = null; if (window.bokBanki) window.bokBanki.hreinsa(); if (window.bokTeya) window.bokTeya.hreinsa(); if (window.bokHragogn) window.bokHragogn.hreinsa(); if (view && view.querySelector('#bk-rofi')) window.renderBokhald({ id: 'bokhald' }, view); };
  window.bokFelag = { get: () => ar.felag, set: veljaFelag, endurhlada };
  const skilabod = (virkur, texti, takki) => { view.innerHTML = '<div class="rg-wrap">' + flipar(virkur) + '<div class="bk-kort" style="padding:18px"><div style="margin-bottom:12px">' + texti + '</div>' + takki + '</div></div>'; };

  const teyaSokn = { busy: false, bod: '' };
  const teyaSaekjaHtml = () => '<button type="button" class="rg-tool" id="bk-teya-saekja" data-bk-teya-saekja="1" title="Keyrir sjálfvirka sókn á Teya posafærslum"' + (teyaSokn.busy ? ' disabled' : '') + '>🔄 Sækja Teya færslur</button>'
    + '<span id="bk-teya-saekja-bod" class="bk-bod" role="status" aria-live="polite">' + teyaSokn.bod + '</span>';
  const teiknaTeyaSaekja = () => {
    const b = view && view.querySelector('#bk-teya-saekja'), s = view && view.querySelector('#bk-teya-saekja-bod');
    if (b) b.disabled = teyaSokn.busy;
    if (s) s.innerHTML = teyaSokn.bod;
  };
  async function saekjaTeyaFaerslur() {
    if (teyaSokn.busy) return;
    teyaSokn.busy = true;
    teyaSokn.bod = 'Ræsi sjálfvirka sókn á Teya posafærslum…';
    teiknaTeyaSaekja();
    try {
      const r = await fetch('/api/bok-teya', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'saekja_faerslur' }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || ('Villa ' + r.status));
      teyaSokn.bod = '<span class="bk-ok">Sjálfvirk sókn á Teya færslum er ræst. Nýjar færslur birtast hér innan skamms.</span>';
    } catch (e) {
      teyaSokn.bod = '<span class="bk-villa">' + esc(e.message || e) + '</span>';
    }
    teyaSokn.busy = false;
    teiknaTeyaSaekja();
  }

  const flipar = (virkur) => rofi(virkur) + '<div class="rg-controls" style="margin-bottom:12px" role="tablist">'
    + [['stada', 'Staða'], ['tekjur', 'Tekjur'], ['hragogn', 'Hrágögn'], ['arid', 'VSK-árið'], ['faerslur', 'Fylgiskjöl'], ['banki', 'Banki'], ['posi', 'Posi (Teya)'], ['birgdir', 'Efnisbirgðir'], ['reglur', 'Reglur'], ['lyklar', 'Bókhaldslyklar']].map((f) => '<button class="rg-tool' + (f[0] === virkur ? ' bk-virkt' : '') + '" role="tab" aria-selected="' + (f[0] === virkur) + '" data-syn="' + f[0] + '">' + f[1] + '</button>').join('')
    + teyaSaekjaHtml() + '</div>';

  function arsTafla() {
    const f = ar.gogn.felog[ar.felag], nu = new Date(), M = f.manudir;
    const lidinn = (i) => ar.gogn.ar < nu.getFullYear() || (ar.gogn.ar === nu.getFullYear() && i <= nu.getMonth());
    const lina = (heiti, gildi, o) => {
      o = o || {};
      const tolur = M.map((m, i) => gildi(m, i));
      return '<tr class="' + (o.kl || '') + '"' + (o.attr || '') + '><th scope="row">' + heiti + '</th>'
        + tolur.map((x, i) => {
          if (!lidinn(i)) return '<td class="bk-tom">—</td>';
          // Súlurnar í reitunum voru teknar út 02.12.2026 (Agnar: „taka burtu brúnu línurnar, frekar ruglandi“).
          return '<td' + (x < 0 ? ' class="bk-neg"' : '')
            + (o.faerslur ? ' data-fman="' + String(i + 1).padStart(2, '0') + '" title="Sjá skjölin í ' + esc(M[i].heiti) + '"' : '') + (o.utsk ? ' data-uman="' + esc(M[i].man) + '" title="Sjá sölurnar í ' + esc(M[i].heiti) + '"' : '') + '>' + (o.faerslur || o.utsk ? '<span class="bk-tengill">' + kr(x) + '</span>' : kr(x)) + (o.merki ? o.merki(M[i]) : '') + '</td>';
        }).join('')
        + '<td class="bk-sam">' + (o.samtals === false ? '' : kr(tolur.reduce((s, x, i) => s + (lidinn(i) ? (x || 0) : 0), 0))) + '</td></tr>';
    };
    const flokkar = {}; M.forEach((m) => Object.keys(m.flokkar).forEach((k) => { flokkar[k] = 1; }));
    const ufHeiti = {}, ufRod = {}; (ar.gogn.undirflokkar || []).forEach((u) => { ufHeiti[u.id] = u.heiti; ufRod[u.id] = u.rod; });
    let h = '<table class="bk-ar"><thead><tr><th scope="col">' + ar.gogn.ar + '</th>' + M.map((m) => '<th scope="col">' + esc(m.heiti) + '</th>').join('') + '<th scope="col">Samtals</th></tr></thead><tbody>';
    h += lina('Tekjur án VSK', (m) => m.sala, { kl: 'bk-adal', merki: (m) => (m.sala_ur_stolpa ? '<span class="bk-st" title="Úr Stólpa (eldra kerfi): VSK áætlaður 24/124">*</span>' : '') });
    h += lina('Útskattur', (m) => m.utskattur, { utsk: true });
    // Sundurliðun eftir VSK-þrepi, aðeins þegar annað en 24 % kemur við sögu.
    const threpLinur = (kl, heiti24, heiti11, annad) => {
      const s = f.samtals; if (!s[kl + '_11'] && !s[kl + '_annad']) return '';
      return lina('&nbsp;&nbsp;&nbsp;' + heiti24, (m) => m[kl + '_24'], { kl: 'bk-und', sula: false })
        + (s[kl + '_11'] ? lina('&nbsp;&nbsp;&nbsp;' + heiti11, (m) => m[kl + '_11'], { kl: 'bk-und', sula: false }) : '')
        + (s[kl + '_annad'] ? lina('&nbsp;&nbsp;&nbsp;' + annad, (m) => m[kl + '_annad'], { kl: 'bk-und', sula: false }) : '');
    };
    h += threpLinur('utsk', 'þar af 24 %', 'þar af 11 %', 'þar af blandað / annað þrep');
    h += lina('<span class="bk-or">' + (ar.opid.innkaup ? '▾' : '▸') + '</span> Innkaup án VSK', (m) => m.innkaup, { kl: 'bk-adal bk-smell', attr: ' data-opna="innkaup"' });
    if (ar.opid.innkaup) Object.keys(flokkar).sort((a, b) => (ufRod[a] || 999) - (ufRod[b] || 999) || a.localeCompare(b)).forEach((k) => { h += lina('&nbsp;&nbsp;&nbsp;' + esc(ufHeiti[k] || FLOKKAHEITI[k] || k), (m) => (m.flokkar[k] ? m.flokkar[k].an_vsk : 0), { kl: 'bk-und' }); });
    h += lina('Innskattur (lesin skjöl)', (m) => m.innskattur, { faerslur: true, merki: (m) => (m.skjol_an_vsk ? '<span class="bk-st" title="' + m.skjol_an_vsk + ' skjöl án lesins VSK">!</span>' : '') });
    h += threpLinur('innsk', 'þar af 24 %', 'þar af 11 %', 'þar af ósundurliðað á skjali');
    h += lina('VSK til greiðslu (reiknað)', (m) => m.til_greidslu, { kl: 'bk-adal', sula: false });
    if (f.samtals.innskattur_hafnad) h += lina('Innskattur sem fæst ekki (úrskurðað)', (m) => m.innskattur_hafnad || 0, { kl: 'bk-und', sula: false });
    h += lina('Innkaupaskjöl', (m) => m.skjol, { kl: 'bk-und', sula: false, faerslur: true });
    h += lina('Sölureikningar', (m) => m.solufjoldi, { kl: 'bk-und', sula: false });
    return h + '</tbody></table>';
  }
  const threpUndir = (t, kl) => [['_11', '11 %'], ['_annad', kl === 'utsk' ? 'annað' : 'ósundurl.']].map(([k, h]) => (t[kl + k] ? '<div class="rg-sub">' + h + ': ' + kr(t[kl + k]) + '</div>' : '')).join('');
  // Það sem vantar til að VSK-tölurnar séu heilar: skjöl án lesins VSK og skjöl sem hafa ekkert félag.
  function vantarLina() {
    const f = ar.gogn.felog[ar.felag], nvsk = f.samtals.skjol_an_vsk || 0, nfel = ar.gogn.an_felags || 0;
    if (!nvsk && !nfel) return '';
    return '<div class="rg-sub" style="margin:8px 0">Vantar: '
      + (nvsk ? '<button type="button" class="rg-tool" data-fvantar="vsk">' + nvsk + ' skjöl án lesins VSK — sjá</button> ' : '')
      + (nfel ? '<button type="button" class="rg-tool" data-fvantar="felag">' + nfel + ' skjöl án félags — sjá</button>' : '') + '</div>';
  }
  async function synaUtskatt(man) {
    const host = view.querySelector('#bk-utsk-host'); if (!host) return;
    host.innerHTML = '<div class="bk-kort"><div class="bk-tomt">Sækir sölurnar…</div></div>';
    try {
      const r = await fetch('/api/bok-yfirlit?ar=' + man.slice(0, 4) + '&utskattur=' + man + '&felag=' + ar.felag);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
      host.innerHTML = '<h2 class="bk-h2">Útskattur ' + esc(man.slice(5) + '/' + man.slice(0, 4)) + ': ' + j.radir.length + ' færslur</h2><div class="bk-kort bk-skrun"><table class="bk-ar bk-fs"><thead><tr><th scope="col">Dags.</th><th scope="col">Nr.</th><th scope="col">Viðskiptavinur</th><th scope="col">Uppruni</th><th scope="col">Án VSK</th><th scope="col">VSK</th></tr></thead><tbody>'
        + j.radir.map((x) => '<tr><td class="bk-vinstri">' + dagur(x.dags) + '</td><td class="bk-vinstri">' + (x.slod ? '<a href="' + esc(x.slod) + '" target="_blank" rel="noopener">' + esc(x.nr || 'opna') + '</a>' : esc(x.nr)) + '</td><td class="bk-vinstri">' + esc(x.nafn) + '</td><td class="bk-vinstri">' + esc(x.uppruni) + '</td><td>' + kr(x.an_vsk) + '</td><td>' + kr(x.vsk) + '</td></tr>').join('')
        + '</tbody><tfoot><tr class="bk-adal"><th scope="row" colspan="4" style="text-align:left">Samtals</th><td>' + kr(j.an_vsk) + '</td><td>' + kr(j.vsk) + '</td></tr></tfoot></table></div>';
      host.scrollIntoView({ block: 'nearest' });
    } catch (err) { host.innerHTML = '<div class="bk-kort"><div class="bk-tomt bk-villa">' + esc(err.message || err) + '</div></div>'; }
  }
  function timabilaTafla() {
    const f = ar.gogn.felog[ar.felag];
    const mis = (x) => (x == null ? '<td class="bk-tom">—</td>' : '<td class="' + (x === 0 ? '' : 'bk-mis') + '">' + (x > 0 ? '+' : '') + kr(x) + '</td>');
    // Greitt í banka: það sem fór til Ríkissjóðs merkt „Virðisaukaskattur“, á gjalddaga tímabilsins.
    const greitt = (t) => (t.greitt == null ? '<td class="bk-tom">—</td>' : t.greitt === 0 ? '<td class="bk-mis">engin greiðsla fundin</td>' : '<td>' + kr(t.greitt) + '<div class="rg-sub">' + (t.greitt_dags || []).map(dagur).join(', ') + '</div></td>');
    return '<table class="bk-ar bk-tb"><thead><tr><th scope="col">VSK-tímabil</th><th scope="col">Útskattur reiknaður</th><th scope="col">Innskattur reiknaður</th><th scope="col">Til greiðslu reiknað</th><th scope="col">Greitt í banka</th><th scope="col">Reiknað − greitt</th>'
      + '<th scope="col">Útskattur skilað</th><th scope="col">Innskattur skilað</th><th scope="col">Mismunur útsk.</th><th scope="col">Mismunur innsk.</th><th scope="col">Leiðrétting til greiðslu</th><th scope="col"></th></tr></thead><tbody>'
      + f.timabil.map((t) => '<tr data-tb="' + esc(t.timabil) + '"><th scope="row">' + esc(t.heiti) + '</th><td>' + kr(t.utskattur) + threpUndir(t, 'utsk') + '</td><td>' + kr(t.innskattur) + threpUndir(t, 'innsk') + '</td><td>' + kr(t.til_greidslu) + '</td>' + greitt(t) + mis(t.mismunur_greitt)
        + '<td><input type="text" inputmode="numeric" class="bk-inn" data-reit="utskattur" aria-label="Útskattur skilað ' + esc(t.heiti) + '" value="' + (t.skilad ? kr(t.skilad.utskattur) : '') + '"></td>'
        + '<td><input type="text" inputmode="numeric" class="bk-inn" data-reit="innskattur" aria-label="Innskattur skilað ' + esc(t.heiti) + '" value="' + (t.skilad ? kr(t.skilad.innskattur) : '') + '"></td>'
        + mis(t.mismunur && t.mismunur.utskattur) + mis(t.mismunur && t.mismunur.innskattur) + mis(t.mismunur && t.mismunur.til_greidslu)
        + '<td><button class="rg-tool" data-vista-tb="' + esc(t.timabil) + '">Vista</button><div class="bk-bod">' + (ar.bod[t.timabil] || '') + '</div></td></tr>').join('')
      + '</tbody></table>';
  }
  // Í síma eru greiðsludálkarnir langt til hægri í töflunni: sama niðurstaða í línum fyrir ofan hana.
  const greittListi = () => { const R = ar.gogn.felog[ar.felag].timabil.filter((t) => t.greitt != null); return R.length ? '<ul class="bk-vsk-simi">' + R.map((t) => '<li><b>' + esc(t.heiti) + '</b>: reiknað ' + kr(t.til_greidslu) + ' · ' + (t.greitt === 0 ? '<span class="bk-villa">engin greiðsla fundin</span>' : 'greitt ' + kr(t.greitt)) + '</li>').join('') + '</ul>' : ''; };
  function teiknaAr() {
    const host = view.querySelector('#bk-ar-host'); if (!host) return;
    const f = ar.gogn.felog[ar.felag];
    host.innerHTML = '<div class="bk-kort bk-skrun">' + arsTafla() + '</div>' + vantarLina() + '<div id="bk-utsk-host"></div>'
      + '<h2 class="bk-h2">VSK-tímabil: reiknað á móti skiluðu</h2>'
      + '<div class="rg-sub" style="margin-bottom:8px">Sláðu inn það sem var skilað til Skattsins fyrir hvert tímabil. Mismunurinn er það sem leiðréttingarskýrsla þyrfti að bera. Kerfið skilar engu sjálft.</div>'
      + greittListi() + '<div class="bk-kort bk-skrun">' + timabilaTafla() + '</div>'
      + ((f.endurgreidslur || []).length ? '<div class="rg-sub" style="margin-top:6px">Endurgreiðslur VSK frá Ríkissjóði á árinu: ' + f.endurgreidslur.map((e) => dagur(e.dags) + ' ' + kr(e.upphaed)).join(' · ') + '</div>' : '')
      + '<ul class="bk-ath"><li>Innskattur nær aðeins yfir skjöl sem kerfið hefur lesið (' + kr(f.samtals.skjol) + ' á árinu). Ólesin skjöl og laun vantar, svo afkoma er ekki sýnd.</li>'
      + (ar.gogn.athugasemdir || []).map((a) => '<li>' + esc(a) + '</li>').join('') + '</ul>';
    view.querySelector('#bk-meta').textContent = 'Tekjur án VSK ' + kr(f.samtals.sala) + ' · útskattur ' + kr(f.samtals.utskattur) + ' · innskattur lesinn ' + kr(f.samtals.innskattur);
  }
  async function saekjaAr() {
    const r = await fetch('/api/bok-yfirlit?ar=' + ar.ar);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
    ar.gogn = j;
  }
  async function synaAr() {
    stilar();
    view.innerHTML = '<div class="rg-wrap">' + flipar('arid') + '<div class="rg-header"><div>'
      + '<div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">Bókhald · árið í mánuðum</div>'
      + '<h1 class="rg-h1">' + esc((FELOG.find((x) => x[0] === ar.felag) || [])[1]) + ' ' + ar.ar + ' <span class="rg-sub" id="bk-meta">Sækir…</span></h1>'
      + '<div class="rg-sub">Hvort félag fyrir sig: tvær kennitölur, tvær VSK-skrár. Smelltu á tölu í línunum Innskattur eða Innkaupaskjöl til að sjá skjölin á bak við hana.</div></div>'
      + '<div class="rg-controls">'
      + '<select id="bk-ar-val" aria-label="Ár" style="padding:6px 8px;font-size:12px;border:1px solid var(--border);border-radius:6px">' + [0, 1].map((d) => { const a = new Date().getFullYear() - d; return '<option' + (a === ar.ar ? ' selected' : '') + '>' + a + '</option>'; }).join('') + '</select></div></div>'
      + '<div id="bk-ar-host"><div class="bk-kort"><div class="bk-tomt">Sækir árið…</div></div></div></div>';
    try { if (!ar.gogn || ar.gogn.ar !== ar.ar) await saekjaAr(); teiknaAr(); }
    catch (err) { const h = view.querySelector('#bk-ar-host'); if (h) h.innerHTML = '<div class="bk-kort"><div class="bk-tomt bk-villa">' + esc(err.message || err) + '</div></div>'; const m = view.querySelector('#bk-meta'); if (m) m.textContent = ''; }
  }
  async function smelltAr(e) {
    const um = e.target.closest('[data-uman]'); if (um) return synaUtskatt(um.dataset.uman);
    const fv = e.target.closest('[data-fvantar]');
    if (fv) { const felagslaus = fv.dataset.fvantar === 'felag'; Object.assign(fs, { man: '', felag: felagslaus ? 'ovist' : null, syna: felagslaus ? 'gild' : 'anvsk', seljandi: '', flokkur: '', undirflokkur: '', lykill: '', vara: '', leit: '', valin: null, skjal: null }); ar.syn = 'faerslur'; return window.renderBokhald({ id: 'bokhald' }, view); }
    const t = e.target.closest('[data-felag],[data-opna],[data-vista-tb]'); if (!t) return;
    if (t.dataset.felag) { ar.felag = t.dataset.felag; ar.bod = {}; return synaAr(); }
    if (t.dataset.opna) { ar.opid[t.dataset.opna] = !ar.opid[t.dataset.opna]; return teiknaAr(); }
    const tb = t.dataset.vistaTb, rod = t.closest('tr');
    const gildi = (reit) => rod.querySelector('[data-reit="' + reit + '"]').value;
    t.disabled = true;
    try {
      const r = await fetch('/api/bok-yfirlit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'skilad', felag: ar.felag, timabil: tb, utskattur: gildi('utskattur'), innskattur: gildi('innskattur') }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
      ar.bod = {}; ar.bod[tb] = '<span class="bk-ok">' + (j.rad.tolur ? 'Vistað' : 'Hreinsað') + '</span>';
      await saekjaAr(); teiknaAr();
    } catch (err) { ar.bod[tb] = '<span class="bk-villa">' + esc(err.message || err) + '</span>'; rod.querySelector('.bk-bod').innerHTML = ar.bod[tb]; t.disabled = false; }
  }

  // ── Færslur: hvert fylgiskjal fyrir sig, skjalið í forskoðun til hliðar ──────────────────────────────
  const fs = { gogn: null, felag: null, man: '', syna: 'gild', leit: '', seljandi: '', flokkur: '', undirflokkur: '', lykill: '', vara: '', reglubod: '', hlutfall: null, valin: null, skjal: null, bod: '' };
  const GILD = { reikningur: 1, kreditreikningur: 1, kvittun: 1, tollskjal: 1 };
  const TEGUNDIR = { reikningur: 'Reikningur', kreditreikningur: 'Kreditreikningur', kvittun: 'Kvittun', tollskjal: 'Tollskjal', teya_yfirlit: 'Teya-uppgjör', kortayfirlit: 'Kortayfirlit',
    yfirlit_lanardrottins: 'Yfirlit lánardrottins', greidsluselill: 'Greiðsluseðill', okkar_reikningur: 'Okkar reikningur', tilbod: 'Tilboð', annad: 'Annað' };
  const FLOKKAR_F = Object.assign({ ekki_kostnadur: 'Ekki kostnaður' }, FLOKKAHEITI);
  const dagur = (d) => (d ? String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(0, 4) : '—');
  const fsFelag = () => fs.felag || ar.felag;
  const erGild = (f) => GILD[f.tegund] && f.stada !== 'hunsad' && !f.tvitak_af;
  // Sami seljandi undir mörgum rithætti („Ískraft ehf.“ / „Ískraft (Húsasmiðjan)“) er einn seljandi: kennitalan ræður.
  const seljLykill = (f) => f.seljandi_kt || String(f.seljandi || f.skra_nafn || '').toLowerCase().replace(/\b(ehf|hf|slf|sf)\b\.?/g, '').replace(/[^a-z0-9áéíóúýðþæö]+/g, ' ').trim();
  // Flokkur = yfirflokkur undirflokksins (t.d. „Vörunotkun og efni“); undirflokkurinn er sá sem fær bókhaldslykil síðar.
  const ufAf = (id) => ((fs.gogn && fs.gogn.undirflokkar) || []).find((u) => u.id === id);
  const yfirfl = (f) => { const u = ufAf(f.undirflokkur); return u ? u.yfirflokkur : 'Óflokkað'; };
  const undirfl = (f) => { const u = ufAf(f.undirflokkur); return u ? u.heiti : ''; };
  /* an = sía sem á EKKI að beita (til að telja kosti í þeim vallista út frá hinum síunum). */
  function fsSia(an) {
    const q = fs.leit.trim().toLowerCase(), fel = fsFelag(), v = (fs.vara || '').trim().toLowerCase();
    return (fs.gogn.faerslur || []).filter((f) => {
      if (fel === 'ovist' ? !!f.felag : f.felag !== fel) return false;
      const d = String(f.dags || f.mottekid_at || '');
      if (fs.man && d.slice(5, 7) !== fs.man) return false;
      if (fs.syna === 'gild' && !erGild(f)) return false;
      if (fs.syna === 'ourskurdad' && !(erGild(f) && f.innskattur_fradrattarbaer == null && (f.vsk || 0) !== 0)) return false;
      if (fs.syna === 'tvitok' && !f.tvitak_af) return false;
      if (fs.syna === 'anvegna' && !(erGild(f) && !f.tilvisun && !f.nota)) return false;
      if (fs.syna === 'anvsk' && !(erGild(f) && f.vsk == null)) return false;
      if (fs.syna === 'hunsad' && (erGild(f) || f.tvitak_af)) return false;
      if (q && [f.seljandi, f.reikningsnr, f.samantekt, f.kaupandi, f.tilvisun, f.nota].join(' ').toLowerCase().indexOf(q) < 0) return false;
      if (v && [f.vorur, f.samantekt].join(' ').toLowerCase().indexOf(v) < 0) return false;
      if (an !== 'seljandi' && fs.seljandi && seljLykill(f) !== fs.seljandi) return false;
      if (an !== 'flokkur' && fs.flokkur && yfirfl(f) !== fs.flokkur) return false;
      if (an !== 'undirflokkur' && fs.undirflokkur && (f.undirflokkur || '-') !== fs.undirflokkur) return false;
      if (an !== 'lykill' && fs.lykill && (fs.lykill === '-' ? !!f.lykill : f.lykill !== fs.lykill)) return false;
      return true;
    });
  }
  function fyllaSiur() {
    const fylla = (id, an, lykill, heiti, nu, allt) => {
      const el = view.querySelector(id); if (!el) return;
      const m = new Map();
      fsSia(an).forEach((f) => { const k = lykill(f); if (k == null) return; const x = m.get(k) || { n: 0, h: heiti(f, k) }; x.n++; m.set(k, x); });
      const kostir = [...m.entries()].sort((a, b) => (an === 'seljandi' ? String(a[1].h).localeCompare(String(b[1].h), 'is') : b[1].n - a[1].n));
      el.innerHTML = '<option value="">' + allt + '</option>' + kostir.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(nu) ? ' selected' : '') + '>' + esc(o[1].h) + ' (' + o[1].n + ')</option>').join('');
    };
    fylla('#bk-fs-seljandi', 'seljandi', seljLykill, (f) => f.seljandi || f.skra_nafn || '—', fs.seljandi, 'Allir seljendur');
    fylla('#bk-fs-flokkur', 'flokkur', yfirfl, (f, k) => k, fs.flokkur, 'Allir flokkar');
    fylla('#bk-fs-undirflokkur', 'undirflokkur', (f) => f.undirflokkur || '-', (f, k) => (k === '-' ? 'Án undirflokks' : undirfl(f) || k), fs.undirflokkur, 'Allir undirflokkar');
    const lh = {}; (fs.gogn.lyklar || []).forEach((l) => { lh[l.numer] = l.numer + ' ' + l.heiti; });
    fylla('#bk-fs-lykill', 'lykill', (f) => f.lykill || '-', (f, k) => (k === '-' ? 'Án lykils' : lh[k] || k), fs.lykill, 'Allir lyklar');
    const d = view.querySelector('#bk-fs-drive');
    if (d) { if (fs.gogn.drive_mappa) { d.href = 'https://drive.google.com/drive/folders/' + encodeURIComponent(fs.gogn.drive_mappa); d.style.display = ''; } else d.style.display = 'none'; }
  }
  /* Reglustika: þegar síað er á seljanda og/eða vöru má gera síuna að reglu — „þessi seljandi + þessi vara → þessi undirflokkur“,
   * eða án seljanda: „þessi vara hjá öllum seljendum“. Reglan gildir líka um skjöl sem berast síðar. */
  function teiknaReglubar(rad) {
    const host = view.querySelector('#bk-fs-reglubar'); if (!host) return;
    const vara = (fs.vara || '').trim();
    if (!fs.seljandi && vara.length < 2) { host.innerHTML = fs.reglubod ? '<div class="bk-reglubar">' + fs.reglubod + '</div>' : ''; return; }
    const allar = fs.gogn.faerslur || [];
    const sj = fs.seljandi ? allar.find((f) => seljLykill(f) === fs.seljandi) : null;
    const medKt = sj && sj.seljandi_kt;
    // Reglan gildir um BÆÐI félög og alla mánuði, svo talan er talin yfir allt árið, ekki aðeins það sem sían sýnir.
    const vl = vara.toLowerCase();
    const nar = allar.filter((f) => !f.tvitak_af && f.stada !== 'hunsad' && (!fs.seljandi || seljLykill(f) === fs.seljandi) && (vl.length < 2 || [f.vorur, f.samantekt].join(' ').toLowerCase().indexOf(vl) >= 0)).length;
    const lysing = (fs.seljandi ? esc(sj ? sj.seljandi : 'valinn seljandi') : 'allir seljendur') + (vara.length >= 2 ? ' + vara sem inniheldur „' + esc(vara) + '“' : '');
    host.innerHTML = '<div class="bk-reglubar"><span><b>Regla:</b> ' + lysing + ' <span class="rg-sub">(' + nar + ' skjöl á árinu passa, bæði félög · ' + rad.length + ' í listanum)</span></span>'
      + (fs.seljandi && !medKt ? '<span class="bk-villa">Seljandinn hefur enga kennitölu á skjölunum; reglan getur aðeins notað vörutextann.</span>' : '')
      + '<select id="bk-fs-regla-uf" aria-label="Undirflokkur sem reglan setur" class="bk-val2" style="max-width:300px"><option value="">Veldu undirflokk …</option>'
      + (fs.gogn.undirflokkar || []).map((u) => '<option value="' + esc(u.id) + '">' + esc(u.yfirflokkur + ' · ' + u.heiti) + '</option>').join('') + '</select>'
      + '<button class="rg-tool" id="bk-fs-regla-vista">Vista reglu</button><button class="rg-tool" data-syn="reglur">Sjá allar reglur</button>'
      + '<span id="bk-fs-regla-bod">' + (fs.reglubod || '') + '</span></div>';
  }
  async function vistaReglu(t) {
    const uf = view.querySelector('#bk-fs-regla-uf').value, bod = view.querySelector('#bk-fs-regla-bod');
    if (!uf) { bod.innerHTML = '<span class="bk-villa">Veldu undirflokk fyrst.</span>'; return; }
    const sj = fs.seljandi ? (fs.gogn.faerslur || []).find((f) => seljLykill(f) === fs.seljandi) : null;
    const vara = (fs.vara || '').trim();
    t.disabled = true;
    try {
      const res = await fetch('/api/bok-faerslur', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'regla', seljandi_kt: sj && sj.seljandi_kt ? sj.seljandi_kt : null, seljandi: sj ? sj.seljandi : '', texti: vara.length >= 2 ? vara : null, undirflokkur: uf }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || ('Villa ' + res.status));
      fs.reglubod = '<span class="bk-ok">Regla vistuð' + (typeof j.breytt === 'number' ? ': ' + j.breytt + ' skjöl færð í nýjan undirflokk' : '') + '.</span>';
      ar.gogn = null; st.reglur = null;
      await saekjaFaerslur(); teiknaFaerslur();
    } catch (err) { bod.innerHTML = '<span class="bk-villa">' + esc(err.message || err) + '</span>'; t.disabled = false; }
  }
  // ── Reglur: yfirlit yfir allar innlestrarreglur ──
  async function synaReglur() {
    stilar();
    view.innerHTML = '<div class="rg-wrap">' + flipar('reglur') + '<div class="rg-header"><div>'
      + '<div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">Bókhald · innlestrarreglur</div>'
      + '<h1 class="rg-h1">Reglur</h1><div class="rg-sub" id="bk-meta">Sækir…</div>'
      + '<div class="rg-sub">Regla setur undirflokk á skjöl eftir seljanda og/eða vöruheiti. Sértækasta reglan vinnur: seljandi + vara, svo vara hjá öllum seljendum, svo seljandi einn. Nýja reglu býrðu til í Færslum með því að sía á seljanda eða vöru. Hér breytirðu undirflokki reglu beint (fellilistinn) eða eyðir henni — skjöl endurflokkast strax. Handvirkt val á skjali er aldrei yfirskrifað.</div></div></div>'
      + '<div class="bk-kort bk-skrun" id="bk-rg-listi"><div class="bk-tomt">Sækir reglur…</div></div></div>';
    try {
      if (!st.reglur) { const r = await fetch('/api/bok-faerslur?reglur=1'); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || ('Villa ' + r.status)); st.reglur = j.reglur; }
      if (!fs.gogn || fs.gogn.ar !== ar.ar) await saekjaFaerslur();
      teiknaReglur();
    } catch (err) { const h = view.querySelector('#bk-rg-listi'); if (h) h.innerHTML = '<div class="bk-tomt bk-villa">' + esc(err.message || err) + '</div>'; }
  }
  function teiknaReglur() {
    const host = view.querySelector('#bk-rg-listi'); if (!host) return;
    const uf = {}; (fs.gogn.undirflokkar || []).forEach((u) => { uf[u.id] = u.yfirflokkur + ' · ' + u.heiti; });
    const fjoldi = {}; (fs.gogn.faerslur || []).forEach((f) => { const m = /^regla:(\d+)$/.exec(f.undirflokkur_ur || ''); if (m) fjoldi[m[1]] = (fjoldi[m[1]] || 0) + 1; });
    const R = st.reglur || [];
    const gerd = (r) => ((r.seljandi_kt || r.seljandi_nafn) && r.texti ? 'Seljandi + vara' : r.texti ? 'Vara, allir seljendur' : 'Seljandi');
    const ufVal = (r) => '<select class="bk-val2" data-regla-uf="' + r.id + '" aria-label="Undirflokkur sem reglan setur" style="max-width:280px">'
      + (fs.gogn.undirflokkar || []).map((u) => '<option value="' + esc(u.id) + '"' + (u.id === r.undirflokkur ? ' selected' : '') + '>' + esc(u.yfirflokkur + ' · ' + u.heiti) + '</option>').join('')
      + ((uf[r.undirflokkur] || r.undirflokkur === undefined) ? '' : '<option value="' + esc(r.undirflokkur) + '" selected>' + esc(r.undirflokkur) + ' (óþekktur)</option>') + '</select>';
    host.innerHTML = !R.length ? '<div class="bk-tomt">Engar reglur enn.</div>'
      : '<table class="bk-ar bk-fs bk-xl"><thead><tr><th scope="col">#</th><th scope="col">Regla</th><th scope="col">Gerð</th><th scope="col">Vörutexti</th><th scope="col">Undirflokkur</th><th scope="col">Skjöl ' + ar.ar + '</th><th scope="col">Staða</th><th scope="col">Aðgerðir</th></tr></thead><tbody>'
      + R.map((r, i) => '<tr class="' + (r.virk ? '' : 'bk-und') + '"><th scope="row">' + (i + 1) + '</th><td class="bk-vinstri">' + esc(r.heiti || '') + '</td><td class="bk-vinstri">' + gerd(r) + '</td><td class="bk-vinstri">' + esc(r.texti || '') + '</td>'
        + '<td class="bk-vinstri">' + ufVal(r) + '</td><td>' + (fjoldi[r.id] || 0) + '</td><td class="bk-vinstri">' + (r.virk ? 'Virk' : 'Óvirk') + '</td>'
        + '<td class="bk-vinstri"><button class="rg-tool" data-regla-virk="' + r.id + '" data-nu="' + (r.virk ? 1 : 0) + '">' + (r.virk ? 'Gera óvirka' : 'Virkja') + '</button> '
        + '<button class="rg-tool bk-neg" data-regla-eyda="' + r.id + '" data-heiti="' + esc(r.heiti || '') + '">Eyða</button></td></tr>').join('') + '</tbody></table>';
    view.querySelector('#bk-meta').textContent = R.length + ' reglur · ' + R.filter((r) => r.virk).length + ' virkar';
  }
  async function reglaAdgerd(body, elt, stadf) {
    if (stadf && !window.confirm(stadf)) return;
    if (elt) elt.disabled = true;
    try {
      const res = await fetch('/api/bok-faerslur', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || ('Villa ' + res.status));
      st.reglur = null; fs.gogn = null; ar.gogn = null; await synaReglur();
      const m = view.querySelector('#bk-meta');
      if (m && typeof j.breytt === 'number') m.innerHTML += ' <span class="bk-ok">· ' + j.breytt + ' skjöl endurflokkuð</span>';
    } catch (err) { const m = view.querySelector('#bk-meta'); if (m) m.innerHTML = '<span class="bk-villa">' + esc(err.message || err) + '</span>'; if (elt) elt.disabled = false; }
  }
  function smelltReglur(e) {
    const v = e.target.closest('[data-regla-virk]');
    if (v) return reglaAdgerd({ action: 'regla_virk', id: +v.dataset.reglaVirk, virk: v.dataset.nu !== '1' }, v);
    const d = e.target.closest('[data-regla-eyda]');
    if (d) return reglaAdgerd({ action: 'regla_eyda', id: +d.dataset.reglaEyda }, d, 'Eyða reglunni „' + (d.dataset.heiti || '') + '“? Skjöl sem hún flokkaði fá næstu reglu sem á við, eða verða óflokkuð.');
  }
  function breytaReglu(sel) {
    return reglaAdgerd({ action: 'regla_breyta', id: +sel.dataset.reglaUf, undirflokkur: sel.value }, sel);
  }
  function teiknaFaerslur() {
    const host = view.querySelector('#bk-fs-listi'); if (!host) return;
    fyllaSiur();
    const rad = fsSia();
    const isk = rad.filter((f) => (f.gjaldmidill || 'ISK') === 'ISK');
    const sum = (k) => isk.reduce((s, f) => s + (+f[k] || 0), 0);
    const merki = (f) => (f.tvitak_af ? '<span class="bk-m vantar">Tvítak</span>' : '')
      + (f.stada === 'hunsad' ? '<span class="bk-m">Telst ekki með</span>' : '')
      + (f.innskattur_fradrattarbaer === false ? '<span class="bk-m vantar">Enginn innskattur</span>' : '')
      + (f.innskattur_fradrattarbaer === true ? '<span class="bk-m">Innskattur samþykktur</span>' : '')
      + (f.stada === 'yfirfarid' ? '<span class="bk-m">Yfirfarið</span>' : '')
      + (!f.dags ? '<span class="bk-m vantar">Án dagsetningar</span>' : '')
      + ((f.gjaldmidill || 'ISK') !== 'ISK' ? '<span class="bk-m">' + esc(f.gjaldmidill) + '</span>' : '');
    // Töflureiknis-snið (Agnar 02.12.2026: „helst hafa excel layout bara þarna inná“): dálkabókstafir og línunúmer,
    // rúðunet, röðun með smelli á dálkhaus, og reitirnir Flokkur / Lykill / Innskattur breytast með smelli í reitinn.
    const DALKAR = [['dags', 'Dags.'], ['seljandi', 'Seljandi'], ['reikningsnr', 'Reikn.nr.'], ['samantekt', 'Hvað er þetta'], ['tilvisun', 'Vegna'], ['tegund', 'Tegund'], ['_yfirfl', 'Flokkur'], ['_undirfl', 'Undirflokkur'], ['lykill', 'Lykill'],
      ['upphaed_an_vsk', 'Án VSK'], ['vsk', 'VSK'], ['upphaed', 'Með VSK'], ['innskattur_fradrattarbaer', 'Innskattur'], ['', 'Merki']];
    const r0 = fs.rod || { k: 'dags', att: -1 };
    const gildi = (f, k) => (k === 'innskattur_fradrattarbaer' ? (f[k] === true ? 2 : f[k] === false ? 0 : 1) : k === '_yfirfl' ? yfirfl(f) : k === '_undirfl' ? undirfl(f) : f[k]);
    rad.sort((a, b) => {
      let x = gildi(a, r0.k), y = gildi(b, r0.k);
      const tx = x == null || x === '', ty = y == null || y === '';
      if (tx || ty) return tx && ty ? b.id - a.id : tx ? 1 : -1;            // tómir reitir alltaf neðst
      if (typeof x === 'string') { x = x.toLowerCase(); y = String(y).toLowerCase(); }
      return x < y ? -r0.att : x > y ? r0.att : b.id - a.id;
    });
    const innsk = (f) => (f.innskattur_fradrattarbaer === true ? 'Já' : f.innskattur_fradrattarbaer === false ? 'Nei' : '');
    const tala = (v, neg) => '<td' + (neg ? ' class="bk-neg"' : '') + '>' + (v == null ? '' : kr(v)) + '</td>';
    host.innerHTML = !rad.length ? '<div class="bk-tomt">Engin skjöl passa við valið.</div>'
      : '<table class="bk-ar bk-fs bk-xl"><thead><tr class="bk-stafir"><th></th>' + DALKAR.map((d, i) => '<th>' + String.fromCharCode(65 + i) + '</th>').join('') + '</tr>'
      + '<tr><th scope="col">#</th>' + DALKAR.map((d) => '<th scope="col"' + (d[0] ? ' data-rod="' + d[0] + '" class="bk-smell" title="Raða eftir dálki"' : '') + '>' + d[1] + (d[0] && r0.k === d[0] ? (r0.att < 0 ? ' ▾' : ' ▴') : '') + '</th>').join('') + '</tr></thead><tbody>'
      + rad.slice(0, 600).map((f, i) => '<tr class="' + (fs.valin === f.id ? 'bk-valrod' : '') + (erGild(f) ? '' : ' bk-und') + '" data-rod-id="' + f.id + '"><th scope="row" class="bk-smell" data-faersla="' + f.id + '" tabindex="0" title="Opna skjalið til hliðar">' + (i + 1) + '</th>'
        + '<td class="bk-vinstri bk-smell" data-faersla="' + f.id + '">' + dagur(f.dags) + '</td>'
        + '<td class="bk-vinstri bk-smell" data-faersla="' + f.id + '" title="' + esc(f.samantekt || '') + '">' + esc(f.seljandi || f.skra_nafn || '') + '</td><td class="bk-vinstri bk-smell" data-faersla="' + f.id + '">' + esc(f.reikningsnr || '') + '</td>'
        + '<td class="bk-vinstri bk-lysing bk-smell" data-faersla="' + f.id + '" title="' + esc(f.samantekt || '') + '">' + esc(f.samantekt || '') + '</td>'
        + '<td class="bk-vinstri bk-lysing bk-smell" data-faersla="' + f.id + '" title="' + esc(f.tilvisun || '') + '">' + esc(f.tilvisun || '') + '</td>'
        + '<td class="bk-vinstri">' + esc(TEGUNDIR[f.tegund] || f.tegund || '') + '</td>'
        + '<td class="bk-vinstri">' + esc(GILD[f.tegund] ? yfirfl(f) : '') + '</td>'
        + '<td class="bk-vinstri bk-breyta' + (f.undirflokkur === 'til_urskurdar' ? ' bk-neg' : '') + '" data-breyta="undirflokkur" data-id="' + f.id + '" tabindex="0">' + esc(undirfl(f)) + '</td>'
        + '<td class="bk-vinstri bk-breyta" data-breyta="lykill" data-id="' + f.id + '" tabindex="0">' + esc(f.lykill || '') + '</td>'
        + tala(f.upphaed_an_vsk, f.upphaed_an_vsk < 0) + tala(f.vsk, f.vsk < 0) + tala(f.upphaed, f.upphaed < 0)
        + '<td class="bk-vinstri bk-breyta' + (f.innskattur_fradrattarbaer === false ? ' bk-neg' : '') + '" data-breyta="innskattur_fradrattarbaer" data-id="' + f.id + '" tabindex="0">' + innsk(f) + '</td>'
        + '<td class="bk-vinstri">' + merki(f) + '</td></tr>').join('')
      + '</tbody><tfoot><tr class="bk-adal"><th></th><th scope="row" colspan="9" style="text-align:left">' + rad.length + ' skjöl' + (rad.length > 600 ? ' (600 fyrstu sýnd)' : '') + (isk.length < rad.length ? ' · erlendar upphæðir ekki í samtölu' : '') + '</th><td>' + kr(sum('upphaed_an_vsk')) + '</td><td>' + kr(sum('vsk')) + '</td><td>' + kr(sum('upphaed')) + '</td><td colspan="2"></td></tr></tfoot></table>';
    teiknaReglubar(rad);
    const m = view.querySelector('#bk-meta'); if (m) m.textContent = rad.length + ' skjöl · ' + kr(sum('upphaed')) + ' kr. með VSK · VSK ' + kr(sum('vsk'));
  }
  /* Skilin milli töflu og skjals: hlutfall töflunnar af breiddinni (0,2–0,8), munað milli heimsókna. Á mjóum skjá staflast þetta. */
  function setjaSkil() {
    const grind = view.querySelector('#bk-fs-grind'); if (!grind) return;
    if (!fs.valin || window.innerWidth <= 900) { grind.style.gridTemplateColumns = ''; return; }
    if (fs.hlutfall == null) { let v = NaN; try { const w = typeof vidmotLesa === 'function' ? vidmotLesa('bk_fs_hlutfall', null) : null; v = parseFloat(w != null ? w : localStorage.getItem('bk_fs_hlutfall')); } catch (_) {} fs.hlutfall = v >= 0.2 && v <= 0.8 ? v : 0.5; }
    grind.style.gridTemplateColumns = 'minmax(0,' + fs.hlutfall.toFixed(3) + 'fr) 10px minmax(0,' + (1 - fs.hlutfall).toFixed(3) + 'fr)';
  }
  function vistaSkil() { try { if (typeof vidmotSetja === 'function') vidmotSetja('bk_fs_hlutfall', +fs.hlutfall.toFixed(3)); } catch (_) {} }   // regla 15.10.2026: eins á öllum vélum
  function dragaSkil(e) {
    const grind = view.querySelector('#bk-fs-grind'); if (!grind) return;
    e.preventDefault();
    const kassi = grind.getBoundingClientRect(), hlif = document.createElement('div');
    hlif.style.cssText = 'position:fixed;inset:0;z-index:9999;cursor:col-resize';   // yfir PDF-rammanum, annars gleypir hann músina
    document.body.appendChild(hlif);
    const faera = (ev) => { fs.hlutfall = Math.min(0.8, Math.max(0.2, (ev.clientX - kassi.left) / kassi.width)); setjaSkil(); };
    const sleppa = () => { hlif.remove(); window.removeEventListener('pointermove', faera); window.removeEventListener('pointerup', sleppa); vistaSkil(); };
    window.addEventListener('pointermove', faera); window.addEventListener('pointerup', sleppa);
  }
  function teiknaSkjal() {
    const host = view.querySelector('#bk-fs-skjal'); if (!host) return;
    const s = fs.skjal;
    hausTopp();
    // Taflan fær alla breiddina þar til skjal er valið; þá opnast skjalið til hliðar.
    const grind = view.querySelector('#bk-fs-grind'); if (grind) grind.classList.toggle('bk-ein', !fs.valin);
    host.style.display = fs.valin ? '' : 'none';
    const skil = view.querySelector('#bk-fs-skil'); if (skil) skil.style.display = fs.valin ? '' : 'none';
    setjaSkil();
    if (!fs.valin) { host.innerHTML = ''; return; }
    if (!s) { host.innerHTML = '<div class="bk-tomt">Sækir skjalið…</div>'; return; }
    if (s.villa) { host.innerHTML = '<div class="bk-tomt bk-villa">' + esc(s.villa) + '</div>'; return; }
    const f = s.faersla, val = (a, b) => (String(a == null ? '' : a) === String(b) ? ' selected' : '');
    const lina = (h, v) => '<div class="bk-k"><span>' + h + '</span><span>' + v + '</span></div>';
    const mynd = /^image\//.test(f.mime || '');
    host.innerHTML = '<div class="bk-sp">'
      + '<div class="bk-haus"><div class="bk-haus-t">' + esc(f.seljandi || f.skra_nafn || 'Skjal') + (f.reikningsnr ? ' · ' + esc(f.reikningsnr) : '') + '</div>'
      + '<div class="bk-haus-k">' + (s.url ? '<a class="rg-tool" href="' + esc(s.url) + '" target="_blank" rel="noopener">Opna skjal</a>' : '') + '<button class="rg-tool bk-x" data-bk-loka-fs title="Loka forskoðun" aria-label="Loka forskoðun">✕</button></div></div>'
      + '<div class="bk-vegna"><b>Vegna:</b>' + (f.tilvisun ? esc(f.tilvisun) : '<span class="rg-sub">ekkert lesið af skjalinu</span>') + '</div>'
      + (s.url ? (mynd ? '<img class="bk-mynd" src="' + esc(s.url) + '" alt="Skjalið ' + esc(f.skra_nafn || '') + '">' : '<iframe class="bk-pdf" src="' + esc(s.url) + '#toolbar=0&view=FitH" title="Skjalið ' + esc(f.skra_nafn || '') + '"></iframe>')
        : '<div class="bk-tomt">Frumskjalið fannst ekki í geymslunni.</div>')
      + (f.tvitak_af ? '<div class="bk-bod bk-villa">Tvítak: sama skjal og færsla ' + f.tvitak_af + (s.frumrod ? ' (' + esc(s.frumrod.seljandi || '') + ' ' + esc(s.frumrod.reikningsnr || '') + ', ' + dagur(s.frumrod.dags) + ')' : '') + '. Telst ekki með.</div>' : '')
      + (f.ai_villa ? '<div class="bk-bod bk-villa">Lestur mistókst: ' + esc(f.ai_villa) + '</div>' : '')
      + lina('Tegund', esc(TEGUNDIR[f.tegund] || f.tegund || '—')) + lina('Útgáfudagur', dagur(f.dags)) + lina('Gjalddagi', dagur(f.gjalddagi))
      + lina('Seljandi', esc(f.seljandi || '—') + (f.seljandi_kt ? ' · kt. ' + esc(f.seljandi_kt.slice(0, 6) + '-' + f.seljandi_kt.slice(6)) : '')) + lina('VSK-nr. seljanda', esc(f.seljandi_vsknr || '—'))
      + lina('Stílað á', esc(f.kaupandi || '—')) + lina('Án VSK', f.upphaed_an_vsk == null ? '—' : kr(f.upphaed_an_vsk)) + lina('VSK', f.vsk == null ? '—' : kr(f.vsk) + (f.vsk_11 ? ' (þar af 11 %: ' + kr(f.vsk_11) + ')' : ''))
      + lina('Með VSK', (f.upphaed == null ? '—' : kr(f.upphaed)) + ((f.gjaldmidill || 'ISK') !== 'ISK' ? ' ' + esc(f.gjaldmidill) : ''))
      + lina('Barst', dagur(f.mottekid_at) + ' · ' + esc(f.account || '') + (f.efni ? ' · ' + esc(f.efni) : ''))
      + (f.samantekt ? '<div class="rg-sub" style="margin:8px 0">' + esc(f.samantekt) + '</div>' : '')
      + (f.tegund === 'reikningur' || f.tegund === 'kvittun' ? '<div data-bk-bg></div>' : '')
      + ((f.linur || []).length ? '<details open class="bk-vl"><summary class="rg-sub" style="cursor:pointer">Vörulínur eins og á skjalinu (' + f.linur.length + ')</summary><table class="bk-ar" style="font-size:12px"><tbody>'
        + f.linur.map((l) => '<tr><td class="bk-vinstri" style="white-space:normal">' + esc(l.lysing || '') + (l.vorunr ? ' <span class="rg-sub">' + esc(l.vorunr) + '</span>' : '') + '</td><td>' + (l.magn == null ? '' : esc(l.magn)) + '</td><td>' + (l.upphaed == null ? '' : kr(l.upphaed)) + '</td></tr>').join('') + '</tbody></table></details>' : '')
      + '<label for="bk-f-felag">Félag</label><select id="bk-f-felag"><option value="">Óvíst</option>' + FELOG.map((x) => '<option value="' + x[0] + '"' + val(f.felag, x[0]) + '>' + x[1] + '</option>').join('') + '</select>'
      + '<label for="bk-f-stada">Staða</label><select id="bk-f-stada"><option value="nytt"' + val(f.stada, 'nytt') + '>Nýtt</option><option value="yfirfarid"' + val(f.stada, 'yfirfarid') + '>Yfirfarið</option><option value="hunsad"' + val(f.stada, 'hunsad') + '>Telst ekki með</option></select>'
      + '<label for="bk-f-undirfl">Flokkur og undirflokkur</label><select id="bk-f-undirfl"><option value="">Enginn</option>' + (fs.gogn.undirflokkar || []).map((u) => '<option value="' + esc(u.id) + '"' + val(f.undirflokkur, u.id) + '>' + esc(u.yfirflokkur + ' · ' + u.heiti) + '</option>').join('') + '</select>'
      + '<label for="bk-f-lykill">Bókhaldslykill</label><select id="bk-f-lykill"><option value="">Enginn</option>' + (fs.gogn.lyklar || []).map((l) => '<option value="' + esc(l.numer) + '"' + val(f.lykill, l.numer) + '>' + esc(l.numer + ' ' + l.heiti) + '</option>').join('') + '</select>'
      + '<label for="bk-f-innsk">Innskattur frádráttarbær</label><select id="bk-f-innsk"><option value="">Óákveðið</option><option value="ja"' + (f.innskattur_fradrattarbaer === true ? ' selected' : '') + '>Já</option><option value="nei"' + (f.innskattur_fradrattarbaer === false ? ' selected' : '') + '>Nei (einkaúttekt, fólksbíll, risna, gjafakort …)</option></select>'
      + '<label for="bk-f-nota">Athugasemd</label><textarea id="bk-f-nota">' + esc(f.nota || '') + '</textarea>'
      + '<div class="bk-takkar"><button class="rg-tool" id="bk-f-vista">Vista úrskurð</button><button class="rg-tool" id="bk-f-loka">Loka</button></div>'
      + (f.breytt_af ? '<div class="rg-sub">Síðast breytt af: ' + esc(f.breytt_af) + '</div>' : '') + '<div class="bk-bod" id="bk-f-bod">' + fs.bod + '</div></div>';
    const bg = host.querySelector('[data-bk-bg]');
    if (bg && window.bokBirgdir) window.bokBirgdir.setja(bg, f.id);
  }
  async function saekjaFaerslur() {
    const r = await fetch('/api/bok-faerslur?ar=' + ar.ar);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
    fs.gogn = j;
  }
  async function veljaFaerslu(id) {
    fs.valin = id; fs.skjal = null; fs.bod = ''; teiknaFaerslur(); teiknaSkjal();
    try {
      const r = await fetch('/api/bok-faerslur?id=' + id);
      const j = await r.json().catch(() => ({}));
      if (fs.valin !== id) return;
      fs.skjal = r.ok ? j : { villa: j.error || ('Villa ' + r.status) };
    } catch (err) { if (fs.valin === id) fs.skjal = { villa: err.message || String(err) }; }
    teiknaSkjal();
  }
  async function synaFaerslur() {
    stilar();
    const fel = fsFelag();
    view.innerHTML = '<div class="rg-wrap">' + flipar('faerslur') + '<div class="rg-header"><div>'
      + '<div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">Bókhald · færslur</div>'
      + '<h1 class="rg-h1">Fylgiskjöl ' + ar.ar + '</h1><div class="rg-sub" id="bk-meta">Sækir…</div></div>'
      + '<div class="rg-controls"><select id="bk-fs-felag" aria-label="Félag" class="bk-val2">' + FELOG.map((x) => '<option value="' + x[0] + '"' + (x[0] === fel ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '<option value="ovist"' + (fel === 'ovist' ? ' selected' : '') + '>Án félags</option></select>'
      + '<select id="bk-fs-man" aria-label="Mánuður" class="bk-val2"><option value="">Allt árið</option>' + ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'].map((h, i) => { const v = String(i + 1).padStart(2, '0'); return '<option value="' + v + '"' + (fs.man === v ? ' selected' : '') + '>' + h + '</option>'; }).join('') + '</select>'
      + '<select id="bk-fs-syna" aria-label="Hvað á að sýna" class="bk-val2">' + [['gild', 'Reikningar sem teljast með'], ['ourskurdad', 'Innskattur óúrskurðaður'], ['anvegna', 'Án „vegna“'], ['anvsk', 'Án lesins VSK'], ['tvitok', 'Tvítök'], ['hunsad', 'Telst ekki með (yfirlit, tilboð …)'], ['allt', 'Allt']].map((x) => '<option value="' + x[0] + '"' + (fs.syna === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select>'
      + '<input type="search" id="bk-fs-leit" placeholder="Leita: seljandi, númer, vegna, texti" aria-label="Leita í færslum" value="' + esc(fs.leit) + '" class="bk-val2" style="min-width:190px">'
      + '<input type="search" id="bk-fs-vara" placeholder="Vara: heiti eða vörunúmer" aria-label="Sía eftir vöru" value="' + esc(fs.vara || '') + '" class="bk-val2" style="min-width:190px">'
      + '<select id="bk-fs-seljandi" aria-label="Seljandi" class="bk-val2" style="max-width:220px"><option value="">Allir seljendur</option></select>'
      + '<select id="bk-fs-flokkur" aria-label="Flokkur" class="bk-val2"><option value="">Allir flokkar</option></select>'
      + '<select id="bk-fs-undirflokkur" aria-label="Undirflokkur" class="bk-val2" style="max-width:240px"><option value="">Allir undirflokkar</option></select>'
      + '<select id="bk-fs-lykill" aria-label="Bókhaldslykill (undirflokkur)" class="bk-val2" style="max-width:220px"><option value="">Allir lyklar</option></select>'
      + '<button class="rg-tool" id="bk-fs-hreinsa" title="Hreinsa allar síur">Hreinsa síur</button>'
      + '<a class="rg-tool" id="bk-fs-drive" target="_blank" rel="noopener" style="display:none" title="Drive-mappan með bókhaldsreikningum">Drive-mappan</a>'
      + '<button class="rg-tool" id="bk-fs-xlsx" title="Allar færslur ársins sem Excel-skjal (.xlsx), eitt blað á félag">Sækja Excel</button></div></div>'
      + '<div id="bk-fs-reglubar"></div>'
      + '<div class="bk-grid bk-grid-fs" id="bk-fs-grind"><div class="bk-kort bk-skrun bk-xlhost" id="bk-fs-listi"><div class="bk-tomt">Sækir færslur…</div></div>'
      + '<div id="bk-fs-skil" role="separator" aria-orientation="vertical" aria-label="Dragðu til að breyta breidd töflu og skjals" tabindex="0" title="Dragðu til hægri eða vinstri"></div>'
      + '<div class="bk-kort" id="bk-fs-skjal"></div></div></div>';
    try { if (!fs.gogn || fs.gogn.ar !== ar.ar) await saekjaFaerslur(); teiknaFaerslur(); teiknaSkjal(); }
    catch (err) { const h = view.querySelector('#bk-fs-listi'); if (h) h.innerHTML = '<div class="bk-tomt bk-villa">' + esc(err.message || err) + '</div>'; const m = view.querySelector('#bk-meta'); if (m) m.textContent = ''; }
  }
  /* Reitur í töflunni verður að vallista við smell (eins og að breyta reit í töflureikni); val vistast strax. */
  function breytaReit(td) {
    if (td.querySelector('select')) return;
    const id = +td.dataset.id, k = td.dataset.breyta, f = fs.gogn.faerslur.find((x) => x.id === id); if (!f) return;
    const kostir = k === 'undirflokkur' ? [['', 'Enginn']].concat((fs.gogn.undirflokkar || []).map((u) => [u.id, u.yfirflokkur + ' · ' + u.heiti]))
      : k === 'flokkur' ? (fs.gogn.flokkar || []).map((x) => [x, FLOKKAR_F[x] || x])
      : k === 'lykill' ? [['', 'Enginn']].concat((fs.gogn.lyklar || []).map((l) => [l.numer, l.numer + ' ' + l.heiti]))
        : [['', 'Óákveðið'], ['ja', 'Já'], ['nei', 'Nei']];
    const nu = k === 'innskattur_fradrattarbaer' ? (f[k] === true ? 'ja' : f[k] === false ? 'nei' : '') : (f[k] || '');
    td.innerHTML = '<select class="bk-reitval" aria-label="Breyta reit">' + kostir.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(nu) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
    const sel = td.querySelector('select'); sel.focus();
    let buid = false;
    const loka = () => { if (!buid) { buid = true; teiknaFaerslur(); } };
    sel.addEventListener('blur', loka);
    sel.addEventListener('change', async () => {
      const v = sel.value, body = { action: 'breyta', id };
      body[k] = k === 'innskattur_fradrattarbaer' ? (v === 'ja' ? true : v === 'nei' ? false : null) : (v || null);
      buid = true; sel.disabled = true;
      try {
        const res = await fetch('/api/bok-faerslur', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || ('Villa ' + res.status));
        const i = fs.gogn.faerslur.findIndex((x) => x.id === id); if (i >= 0) fs.gogn.faerslur[i] = j.faersla;
        if (fs.skjal && fs.skjal.faersla && fs.skjal.faersla.id === id) { Object.assign(fs.skjal.faersla, j.faersla); teiknaSkjal(); }
        ar.gogn = null;
      } catch (err) { const m = view.querySelector('#bk-meta'); if (m) m.innerHTML = '<span class="bk-villa">' + esc(err.message || err) + '</span>'; }
      teiknaFaerslur();
    });
  }
  async function smelltFaerslur(e) {
    const hd = e.target.closest('[data-rod]');
    if (hd) { const k = hd.dataset.rod, r0 = fs.rod || { k: 'dags', att: -1 }; fs.rod = { k, att: r0.k === k ? -r0.att : (k === 'dags' || /upphaed|vsk/.test(k) ? -1 : 1) }; return teiknaFaerslur(); }
    const br = e.target.closest('[data-breyta]');
    if (br) return breytaReit(br);
    if (e.target.closest('#bk-fs-regla-vista')) return vistaReglu(e.target.closest('#bk-fs-regla-vista'));
    if (e.target.closest('#bk-fs-hreinsa')) { fs.seljandi = ''; fs.vara = ''; fs.reglubod = ''; fs.flokkur = ''; fs.undirflokkur = ''; fs.lykill = ''; fs.leit = ''; fs.man = ''; fs.syna = 'gild'; return synaFaerslur(); }
    if (e.target.closest('#bk-fs-xlsx')) { window.location.href = '/api/bok-faerslur?ar=' + ar.ar + '&snid=xlsx'; return; }
    const r = e.target.closest('[data-faersla]');
    if (r) return veljaFaerslu(+r.dataset.faersla);
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'bk-f-loka' || t.hasAttribute('data-bk-loka-fs')) { fs.valin = null; fs.skjal = null; teiknaFaerslur(); return teiknaSkjal(); }
    if (t.id !== 'bk-f-vista') return;
    const g = (id) => view.querySelector(id).value, innsk = g('#bk-f-innsk');
    t.disabled = true;
    try {
      const res = await fetch('/api/bok-faerslur', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'breyta', id: fs.valin, felag: g('#bk-f-felag') || null, stada: g('#bk-f-stada'),
        undirflokkur: g('#bk-f-undirfl') || null, lykill: g('#bk-f-lykill') || null, innskattur_fradrattarbaer: innsk === 'ja' ? true : innsk === 'nei' ? false : null, nota: g('#bk-f-nota') }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || ('Villa ' + res.status));
      const i = fs.gogn.faerslur.findIndex((x) => x.id === j.faersla.id); if (i >= 0) fs.gogn.faerslur[i] = j.faersla;
      Object.assign(fs.skjal.faersla, j.faersla); fs.bod = '<span class="bk-ok">Vistað</span>'; ar.gogn = null;
      teiknaFaerslur(); teiknaSkjal();
    } catch (err) { fs.bod = '<span class="bk-villa">' + esc(err.message || err) + '</span>'; const b = view.querySelector('#bk-f-bod'); if (b) b.innerHTML = fs.bod; t.disabled = false; }
  }

  window.renderBokhald = async function (t, $view) {
    view = $view || document.getElementById('view');
    if (!view.__bkHlustar) {
      view.__bkHlustar = true;
      view.addEventListener('click', (e) => {
        const teya = e.target.closest('[data-bk-teya-saekja]');
        if (teya && view.contains(teya)) { e.preventDefault(); return saekjaTeyaFaerslur(); }
        const r = e.target.closest('[data-bkfelag]');
        if (r && view.contains(r)) { veljaFelag(r.dataset.bkfelag); return window.renderBokhald(t, view); }
        const s = e.target.closest('[data-syn]');
        if (s && view.contains(s)) { ar.syn = s.dataset.syn; return window.renderBokhald(t, view); }
        const fm = e.target.closest('[data-fman]');
        if (fm && view.contains(fm)) { fs.man = fm.dataset.fman; fs.felag = null; fs.syna = 'gild'; fs.valin = null; fs.skjal = null; ar.syn = 'faerslur'; return window.renderBokhald(t, view); }
        if (view.querySelector('#bk-listi')) smellt(e); else if (view.querySelector('#bk-rg-listi')) smelltReglur(e); else if (view.querySelector('#bk-fs-listi')) smelltFaerslur(e); else if (view.querySelector('#bk-ar-host')) smelltAr(e);
      });
      view.addEventListener('pointerdown', (e) => { if (e.target.id === 'bk-fs-skil') dragaSkil(e); });
      view.addEventListener('keydown', (e) => {
        if (e.target.id === 'bk-fs-skil' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          fs.hlutfall = Math.min(0.8, Math.max(0.2, (fs.hlutfall || 0.5) + (e.key === 'ArrowLeft' ? -0.04 : 0.04))); setjaSkil();
          vistaSkil();
          return;
        }
        if (e.key !== 'Enter' || !e.target.dataset) return;
        if (e.target.dataset.breyta) breytaReit(e.target); else if (e.target.dataset.faersla) veljaFaerslu(+e.target.dataset.faersla);
      });
      view.addEventListener('input', (e) => {
        if (e.target.id === 'bk-leit') { st.leit = e.target.value; teiknaLista(); }
        if (e.target.id === 'bk-fs-leit') { fs.leit = e.target.value; teiknaFaerslur(); }
        if (e.target.id === 'bk-fs-vara') { fs.vara = e.target.value; teiknaFaerslur(); }
      });
      view.addEventListener('change', (e) => {
        if (e.target.dataset && e.target.dataset.reglaUf) return breytaReglu(e.target);
        if (e.target.id === 'bk-ovirkir') { st.syna_ovirka = e.target.checked; teiknaLista(); }
        if (e.target.id === 'bk-ar-val') { ar.ar = +e.target.value; ar.gogn = null; ar.bod = {}; synaAr(); }
        if (e.target.id === 'bk-fs-felag') { fs.seljandi = ''; fs.felag = e.target.value; if (e.target.value !== 'ovist') ar.felag = e.target.value; teiknaRofa(); teiknaFaerslur(); }
        if (e.target.id === 'bk-fs-man') { fs.man = e.target.value; teiknaFaerslur(); }
        if (e.target.id === 'bk-fs-syna') { fs.syna = e.target.value; teiknaFaerslur(); }
        if (e.target.id === 'bk-fs-seljandi') { fs.seljandi = e.target.value; teiknaFaerslur(); }
        if (e.target.id === 'bk-fs-flokkur') { fs.flokkur = e.target.value; fs.undirflokkur = ''; teiknaFaerslur(); }
        if (e.target.id === 'bk-fs-undirflokkur') { fs.undirflokkur = e.target.value; teiknaFaerslur(); }
        if (e.target.id === 'bk-fs-lykill') { fs.lykill = e.target.value; teiknaFaerslur(); }
      });
    }
    if (ar.syn === 'stada') {
      stilar();
      if (window.bokStada) return window.bokStada.syna(view, flipar('stada'), ar.ar, { ar: (y) => { ar.ar = y; ar.gogn = null; ar.bod = {}; }, banki: (o) => { if (window.bokBanki) window.bokBanki.opna(o); ar.syn = 'banki'; window.renderBokhald(t, view); } });
      view.innerHTML = '<div class="rg-wrap">' + flipar('stada') + '<div class="bk-tomt">Stöðusýnin hlóðst ekki. Endurhlaðaðu síðuna.</div></div>'; return;
    }
    // Tekjur + Hrágögn (19.12.2026): sömu tölur og Rekstrarskýrslan og hver röð úr frumheimildinni (bokhald-hragogn.js)
    if (ar.syn === 'tekjur' || ar.syn === 'hragogn') {
      stilar();
      if (window.bokHragogn) return window.bokHragogn[ar.syn](view, flipar(ar.syn), ar.felag);
      view.innerHTML = '<div class="rg-wrap">' + flipar(ar.syn) + '<div class="bk-tomt">Sýnin hlóðst ekki. Endurhlaðaðu síðuna.</div></div>'; return;
    }
    if (ar.syn === 'birgdir') {
      stilar();
      if (ar.felag !== 'brunaholf') return skilabod('birgdir', 'Þetta er birgðaskrá <b>Brunahólfs</b>. Vörur og birgðir Slökkvitækja eru í Slökkvitæki-appinu.', '<button class="rg-tool" data-bkfelag="brunaholf">Skipta yfir á Brunahólf</button>');
      if (window.bhSkra) return window.bhSkra.syna(view, flipar('birgdir'));
      view.innerHTML = '<div class="rg-wrap">' + flipar('birgdir') + '<div class="bk-tomt">Birgðasýnin hlóðst ekki. Endurhlaðaðu síðuna.</div></div>'; return;
    }
    if (ar.syn === 'posi') {
      stilar();
      if (ar.felag !== 'slokkvitaeki') return skilabod('posi', 'Posinn tilheyrir <b>Brunahólfi Slökkvitækjum</b>. Brunahólf hefur engin posagögn.', '<button class="rg-tool" data-bkfelag="slokkvitaeki">Skipta yfir á Slökkvitæki</button>');
      if (window.bokTeya) return window.bokTeya.syna(view, flipar('posi'));
      view.innerHTML = '<div class="rg-wrap">' + flipar('posi') + '<div class="bk-tomt">Posasýnin hlóðst ekki. Endurhlaðaðu síðuna.</div></div>'; return;
    }
    if (ar.syn === 'banki') {
      stilar();
      if (window.bokBanki) { window.bokBanki.hreinsa(); return window.bokBanki.syna(view, flipar('banki'), ar.ar); }
      view.innerHTML = '<div class="rg-wrap">' + flipar('banki') + '<div class="bk-tomt">Bankasýnin hlóðst ekki. Endurhlaðaðu síðuna.</div></div>'; return;
    }
    return ar.syn === 'lyklar' ? synaLykla() : ar.syn === 'faerslur' ? synaFaerslur() : ar.syn === 'reglur' ? synaReglur() : synaAr();
  };

  // 02.12.2026: skráin er `defer` og hleðst EFTIR fyrstu teikningu hubbsins. Sé flipinn opnaður beint
  // (/#bokhald eða síðast opni flipinn) stóð biðtextinn „Bókhald hleðst…“ fastur, því ekkert teiknaði aftur.
  try {
    const v = document.getElementById('view');
    if (v && /Bókhald hleðst/.test(v.textContent || '') && !v.querySelector('#bk-bh-host,#bk-st-host,#bk-ar-host,#bk-listi,#bk-fs-listi,#bk-rg-listi,#bk-ty,#bk-hg')) window.renderBokhald({ id: 'bokhald' }, v);
  } catch (_) {}
})();
