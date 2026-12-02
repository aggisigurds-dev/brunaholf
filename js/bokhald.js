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

  function stilar() {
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
      '.bk-m.vantar{border-color:#b8860b;color:#8f6a1c}.bk-ov{opacity:.5}.bk-val{outline:2px solid var(--gold-deep);outline-offset:-2px}',
      '.bk-or{display:inline-block;width:14px;color:var(--muted)}',
      '.bk-sp{padding:14px}.bk-sp label{display:block;font-size:11px;color:var(--muted);margin:10px 0 3px;letter-spacing:.5px}',
      '.bk-sp input[type=text],.bk-sp select,.bk-sp textarea{width:100%;box-sizing:border-box;padding:7px 9px;font:inherit;font-size:13px;border:1px solid var(--line,var(--border));border-radius:6px;background:var(--card,#fff);color:var(--text)}',
      '.bk-sp textarea{min-height:60px;resize:vertical}.bk-takkar{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}',
      '.bk-bod{font-size:12.5px;margin-top:10px}.bk-villa{color:#a32d2d}.bk-ok{color:#2f6b1f}',
      '.bk-tomt{padding:22px 16px;color:var(--muted);font-size:13px;line-height:1.6}',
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
        + (l.vsk_threp == null ? '' : '<span class="bk-m">VSK ' + esc(l.vsk_threp) + ' %</span>')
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
      + '<label for="bk-framtal">Framtalslykill (RSK 1.04)</label><select id="bk-framtal"><option value="">Ótengt</option>' + frOpt + '</select>'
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
          vsk_threp: view.querySelector('#bk-vsk').value, framtalslykill: view.querySelector('#bk-framtal').value || null, nota: view.querySelector('#bk-nota').value };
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
        const sam = j.nyir + ' nýir, ' + j.uppfaerdir + ' með nýtt heiti, ' + j.obreyttir + ' óbreyttir' + (j.hafnad.length ? ', ' + j.hafnad.length + ' línum hafnað' : '');
        const haf = j.hafnad.slice(0, 8).map((h) => '<div class="bk-villa">' + esc((h.lina ? 'Lína ' + h.lina + ': ' : '') + h.texti + ' — ' + h.astaeda) + '</div>').join('');
        st.bod = '<span class="bk-ok">' + esc((j.profa ? 'Prófun: ' : 'Flutt inn: ') + sam) + '</span>' + haf;
        if (!j.profa) { await saekja(); teiknaLista(); }
        view.querySelector('#bk-bod').innerHTML = st.bod; t.disabled = false; return;
      }
    } catch (err) { bod(err.message || String(err), true); if (t.tagName === 'BUTTON') t.disabled = false; }
  }

  window.renderBokhald = async function (t, $view) {
    view = $view || document.getElementById('view');
    stilar();
    view.innerHTML = '<div class="rg-wrap"><div class="rg-header"><div>'
      + '<div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">Bókhald · lyklastýring</div>'
      + '<h1 class="rg-h1">Bókhaldslyklar <span class="rg-sub" id="bk-meta">Sækir…</span></h1>'
      + '<div class="rg-sub">Grunnlyklar DK, flokkaðir í rekstrar- og efnahagsreikning og tengdir reitum skattframtals (RSK 1.04). Sama lyklaskrá fyrir bæði félög.</div></div>'
      + '<div class="rg-controls"><input type="search" id="bk-leit" placeholder="Leita að númeri eða heiti" aria-label="Leita að lykli" style="padding:6px 10px;font-size:12px;border:1px solid var(--border);border-radius:6px;min-width:190px">'
      + '<label style="font-size:12px;display:inline-flex;gap:5px;align-items:center"><input type="checkbox" id="bk-ovirkir"> Sýna óvirka</label>'
      + '<button class="rg-tool" id="bk-opna">Opna allt</button><button class="rg-tool" id="bk-lokaollu">Loka öllu</button>'
      + '<button class="rg-tool" id="bk-nyr">Nýr lykill</button><button class="rg-tool" id="bk-innfl">Flytja inn lista</button></div></div>'
      + '<div class="bk-grid"><div class="bk-kort" id="bk-listi"><div class="bk-tomt">Sækir lykla…</div></div><div class="bk-kort" id="bk-spjald"></div></div></div>';
    if (!view.__bkHlustar) {
      view.__bkHlustar = true;
      view.addEventListener('click', (e) => { if (view.querySelector('#bk-listi')) smellt(e); });
      view.addEventListener('input', (e) => { if (e.target.id === 'bk-leit') { st.leit = e.target.value; teiknaLista(); } });
      view.addEventListener('change', (e) => { if (e.target.id === 'bk-ovirkir') { st.syna_ovirka = e.target.checked; teiknaLista(); } });
    }
    try { await saekja(); if (view.querySelector('#bk-listi')) teikna(); }
    catch (err) {
      const l = view.querySelector('#bk-listi');
      if (l) l.innerHTML = '<div class="bk-tomt bk-villa">' + esc(err.message || err) + '</div>';
      const m = view.querySelector('#bk-meta'); if (m) m.textContent = '';
    }
  };
})();
