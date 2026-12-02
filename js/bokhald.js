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
      '.bk-virkt{border-color:var(--gold-deep)!important;color:var(--gold-deep)!important;font-weight:600!important}',
      '.bk-skrun{overflow-x:auto}.bk-ar{border-collapse:collapse;width:100%;font-size:12.5px;font-variant-numeric:tabular-nums}',
      '.bk-ar th,.bk-ar td{padding:6px 9px;border-bottom:1px solid var(--line,var(--border));text-align:right;white-space:nowrap}',
      '.bk-ar thead th{font-size:11px;letter-spacing:.5px;color:var(--muted);font-weight:600}',
      '.bk-ar th[scope=row],.bk-ar thead th:first-child{text-align:left;position:sticky;left:0;background:var(--card,#fff);z-index:1;font-weight:400}',
      '.bk-ar tr.bk-adal th,.bk-ar tr.bk-adal td{font-weight:600}.bk-ar tr.bk-und th,.bk-ar tr.bk-und td{color:var(--muted)}',
      '.bk-ar tr.bk-smell{cursor:pointer}.bk-ar .bk-sam{font-weight:600;border-left:1px solid var(--line,var(--border))}',
      '.bk-ar .bk-tom{color:var(--muted)}.bk-ar .bk-neg{color:#a32d2d}.bk-ar .bk-mis{color:#a32d2d;font-weight:600}',
      '.bk-st{color:#8f6a1c;font-weight:600;margin-left:2px;cursor:help}',
      '.bk-inn{width:104px;box-sizing:border-box;padding:5px 7px;font:inherit;font-size:12.5px;text-align:right;border:1px solid var(--line,var(--border));border-radius:6px;background:var(--card,#fff);color:var(--text)}',
      '.bk-tb .bk-bod{margin-top:2px;font-size:11.5px}.bk-h2{font-size:15px;font-weight:600;margin:22px 0 4px}',
      '.bk-ath{font-size:12.5px;color:var(--muted);margin:14px 0 0;padding-left:18px;line-height:1.6}',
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
  const ar = { syn: 'arid', felag: 'slokkvitaeki', ar: new Date().getFullYear(), gogn: null, opid: {}, bod: {} };
  const FELOG = [['slokkvitaeki', 'Brunahólf Slökkvitæki'], ['brunaholf', 'Brunahólf']];
  const FLOKKAHEITI = { verkstaedi: 'Verkstæði', verk: 'Verk', lager: 'Lager', efni: 'Efni', rekstur: 'Rekstur', bill: 'Bíll', hugbunadur: 'Hugbúnaður', annad: 'Annað' };
  // Eigin þúsundaskil: toLocaleString('is-IS') fellur á ensku (kommur) í vöfrum án íslenskra staðfærslugagna.
  const kr = (n) => { const x = Math.round(n || 0); return (x < 0 ? '−' : '') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const flipar = (virkur) => '<div class="rg-controls" style="margin-bottom:12px" role="tablist">'
    + [['arid', 'Árið'], ['lyklar', 'Bókhaldslyklar']].map((f) => '<button class="rg-tool' + (f[0] === virkur ? ' bk-virkt' : '') + '" role="tab" aria-selected="' + (f[0] === virkur) + '" data-syn="' + f[0] + '">' + f[1] + '</button>').join('') + '</div>';

  function arsTafla() {
    const f = ar.gogn.felog[ar.felag], nu = new Date(), M = f.manudir;
    const lidinn = (i) => ar.gogn.ar < nu.getFullYear() || (ar.gogn.ar === nu.getFullYear() && i <= nu.getMonth());
    const lina = (heiti, gildi, o) => {
      o = o || {};
      const tolur = M.map((m, i) => gildi(m, i));
      const mest = Math.max(1, ...tolur.map((x) => Math.abs(x || 0)));
      return '<tr class="' + (o.kl || '') + '"' + (o.attr || '') + '><th scope="row">' + heiti + '</th>'
        + tolur.map((x, i) => {
          if (!lidinn(i)) return '<td class="bk-tom">—</td>';
          const br = o.sula === false ? 0 : Math.round(Math.abs(x || 0) / mest * 100);
          return '<td' + (br ? ' style="background:linear-gradient(to right,rgba(143,106,28,.16) ' + br + '%,transparent ' + br + '%)"' : '') + (x < 0 ? ' class="bk-neg"' : '') + '>' + kr(x) + (o.merki ? o.merki(M[i]) : '') + '</td>';
        }).join('')
        + '<td class="bk-sam">' + (o.samtals === false ? '' : kr(tolur.reduce((s, x, i) => s + (lidinn(i) ? (x || 0) : 0), 0))) + '</td></tr>';
    };
    const flokkar = {}; M.forEach((m) => Object.keys(m.flokkar).forEach((k) => { flokkar[k] = 1; }));
    let h = '<table class="bk-ar"><thead><tr><th scope="col">' + ar.gogn.ar + '</th>' + M.map((m) => '<th scope="col">' + esc(m.heiti) + '</th>').join('') + '<th scope="col">Samtals</th></tr></thead><tbody>';
    h += lina('Tekjur án VSK', (m) => m.sala, { kl: 'bk-adal', merki: (m) => (m.sala_ur_stolpa ? '<span class="bk-st" title="Úr Stólpa (eldra kerfi): VSK áætlaður 24/124">*</span>' : '') });
    h += lina('Útskattur', (m) => m.utskattur);
    h += lina('<span class="bk-or">' + (ar.opid.innkaup ? '▾' : '▸') + '</span> Innkaup án VSK', (m) => m.innkaup, { kl: 'bk-adal bk-smell', attr: ' data-opna="innkaup"' });
    if (ar.opid.innkaup) Object.keys(flokkar).sort().forEach((k) => { h += lina('&nbsp;&nbsp;&nbsp;' + esc(FLOKKAHEITI[k] || k), (m) => (m.flokkar[k] ? m.flokkar[k].an_vsk : 0), { kl: 'bk-und' }); });
    h += lina('Innskattur (lesin skjöl)', (m) => m.innskattur, { merki: (m) => (m.skjol_an_vsk ? '<span class="bk-st" title="' + m.skjol_an_vsk + ' skjöl án lesins VSK">!</span>' : '') });
    h += lina('VSK til greiðslu (reiknað)', (m) => m.til_greidslu, { kl: 'bk-adal', sula: false });
    h += lina('Innkaupaskjöl', (m) => m.skjol, { kl: 'bk-und', sula: false });
    h += lina('Sölureikningar', (m) => m.solufjoldi, { kl: 'bk-und', sula: false });
    return h + '</tbody></table>';
  }
  function timabilaTafla() {
    const f = ar.gogn.felog[ar.felag];
    const mis = (x) => (x == null ? '<td class="bk-tom">—</td>' : '<td class="' + (x === 0 ? '' : 'bk-mis') + '">' + (x > 0 ? '+' : '') + kr(x) + '</td>');
    return '<table class="bk-ar bk-tb"><thead><tr><th scope="col">VSK-tímabil</th><th scope="col">Útskattur reiknaður</th><th scope="col">Innskattur reiknaður</th><th scope="col">Til greiðslu reiknað</th>'
      + '<th scope="col">Útskattur skilað</th><th scope="col">Innskattur skilað</th><th scope="col">Mismunur útsk.</th><th scope="col">Mismunur innsk.</th><th scope="col">Leiðrétting til greiðslu</th><th scope="col"></th></tr></thead><tbody>'
      + f.timabil.map((t) => '<tr data-tb="' + esc(t.timabil) + '"><th scope="row">' + esc(t.heiti) + '</th><td>' + kr(t.utskattur) + '</td><td>' + kr(t.innskattur) + '</td><td>' + kr(t.til_greidslu) + '</td>'
        + '<td><input type="text" inputmode="numeric" class="bk-inn" data-reit="utskattur" aria-label="Útskattur skilað ' + esc(t.heiti) + '" value="' + (t.skilad ? kr(t.skilad.utskattur) : '') + '"></td>'
        + '<td><input type="text" inputmode="numeric" class="bk-inn" data-reit="innskattur" aria-label="Innskattur skilað ' + esc(t.heiti) + '" value="' + (t.skilad ? kr(t.skilad.innskattur) : '') + '"></td>'
        + mis(t.mismunur && t.mismunur.utskattur) + mis(t.mismunur && t.mismunur.innskattur) + mis(t.mismunur && t.mismunur.til_greidslu)
        + '<td><button class="rg-tool" data-vista-tb="' + esc(t.timabil) + '">Vista</button><div class="bk-bod">' + (ar.bod[t.timabil] || '') + '</div></td></tr>').join('')
      + '</tbody></table>';
  }
  function teiknaAr() {
    const host = view.querySelector('#bk-ar-host'); if (!host) return;
    const f = ar.gogn.felog[ar.felag];
    host.innerHTML = '<div class="bk-kort bk-skrun">' + arsTafla() + '</div>'
      + '<h2 class="bk-h2">VSK-tímabil: reiknað á móti skiluðu</h2>'
      + '<div class="rg-sub" style="margin-bottom:8px">Sláðu inn það sem var skilað til Skattsins fyrir hvert tímabil. Mismunurinn er það sem leiðréttingarskýrsla þyrfti að bera. Kerfið skilar engu sjálft.</div>'
      + '<div class="bk-kort bk-skrun">' + timabilaTafla() + '</div>'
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
      + '<div class="rg-sub">Hvort félag fyrir sig: tvær kennitölur, tvær VSK-skrár. Súlan í hverjum reit sýnir mánuðinn á móti stærsta mánuði línunnar.</div></div>'
      + '<div class="rg-controls">' + FELOG.map((x) => '<button class="rg-tool' + (x[0] === ar.felag ? ' bk-virkt' : '') + '" data-felag="' + x[0] + '" aria-pressed="' + (x[0] === ar.felag) + '">' + x[1] + '</button>').join('')
      + '<select id="bk-ar-val" aria-label="Ár" style="padding:6px 8px;font-size:12px;border:1px solid var(--border);border-radius:6px">' + [0, 1].map((d) => { const a = new Date().getFullYear() - d; return '<option' + (a === ar.ar ? ' selected' : '') + '>' + a + '</option>'; }).join('') + '</select></div></div>'
      + '<div id="bk-ar-host"><div class="bk-kort"><div class="bk-tomt">Sækir árið…</div></div></div></div>';
    try { if (!ar.gogn || ar.gogn.ar !== ar.ar) await saekjaAr(); teiknaAr(); }
    catch (err) { const h = view.querySelector('#bk-ar-host'); if (h) h.innerHTML = '<div class="bk-kort"><div class="bk-tomt bk-villa">' + esc(err.message || err) + '</div></div>'; const m = view.querySelector('#bk-meta'); if (m) m.textContent = ''; }
  }
  async function smelltAr(e) {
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

  window.renderBokhald = async function (t, $view) {
    view = $view || document.getElementById('view');
    if (!view.__bkHlustar) {
      view.__bkHlustar = true;
      view.addEventListener('click', (e) => {
        const s = e.target.closest('[data-syn]');
        if (s && view.contains(s)) { ar.syn = s.dataset.syn; return window.renderBokhald(t, view); }
        if (view.querySelector('#bk-listi')) smellt(e); else if (view.querySelector('#bk-ar-host')) smelltAr(e);
      });
      view.addEventListener('input', (e) => { if (e.target.id === 'bk-leit') { st.leit = e.target.value; teiknaLista(); } });
      view.addEventListener('change', (e) => {
        if (e.target.id === 'bk-ovirkir') { st.syna_ovirka = e.target.checked; teiknaLista(); }
        if (e.target.id === 'bk-ar-val') { ar.ar = +e.target.value; ar.gogn = null; ar.bod = {}; synaAr(); }
      });
    }
    return ar.syn === 'lyklar' ? synaLykla() : synaAr();
  };

  // 02.12.2026: skráin er `defer` og hleðst EFTIR fyrstu teikningu hubbsins. Sé flipinn opnaður beint
  // (/#bokhald eða síðast opni flipinn) stóð biðtextinn „Bókhald hleðst…“ fastur, því ekkert teiknaði aftur.
  try {
    const v = document.getElementById('view');
    if (v && /Bókhald hleðst/.test(v.textContent || '') && !v.querySelector('#bk-ar-host,#bk-listi')) window.renderBokhald({ id: 'bokhald' }, v);
  } catch (_) {}
})();
