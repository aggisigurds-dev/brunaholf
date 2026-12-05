// bokhald-innholf.js — „Setja inn skjöl“: innhólf bókhaldsins (05.12.2026). Draga, líma (Ctrl+V) eða velja skrár úr
// hvaða tölvu eða síma sem er; listinn sýnir hvað bíður, ✓ þegar tilbúið, „Hreinsa tilbúin“ fjarlægir þau af listanum.
// Takkinn er í flipastikunni (bokhald.js → flipar). Bakendi: /api/bok-innholf.
(function () {
  'use strict';
  if (window.bokInnholf) return;
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const p2 = (n) => String(n).padStart(2, '0');
  const timi = (iso) => { const d = new Date(iso); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const staerd = (n) => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB');
  const kr = (n) => Math.round(n).toLocaleString('de-DE');
  const s = { radir: null, bida: 0, bod: '', skyring: '', felag: {}, sott: 0, breytt: false };
  let yfir = null, upptekid = false;

  async function api(body, qs) {
    const r = await fetch('/api/bok-innholf' + (qs || ''), body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
    return j;
  }

  const talning = () => (s.bida ? ' <b class="bk-ih-tala">' + s.bida + '</b>' : '');
  const takki = () => { setTimeout(uppfaeraTolu, 0); return '<button type="button" class="bk-ih-takki" data-ih="opna" title="Draga, líma eða velja skrár: posaskrá, bankayfirlit, reikninga, myndir">📥 Setja inn skjöl<span class="bk-ih-t">' + talning() + '</span></button>'; };
  function teiknaTolu() { document.querySelectorAll('.bk-ih-t').forEach((e) => { e.innerHTML = talning(); }); }
  async function uppfaeraTolu() {
    teiknaTolu();
    if (Date.now() - s.sott < 60000) return;
    s.sott = Date.now();
    try { const j = await api(); s.radir = j.radir; s.bida = j.bida; teiknaTolu(); } catch (_) {}
  }

  function stilar() {
    if (document.getElementById('bk-ih-css')) return;
    const st = document.createElement('style'); st.id = 'bk-ih-css';
    st.textContent = '.bk-ih-takki{margin-left:auto;min-height:48px;padding:10px 20px;border-radius:10px;border:2px solid #8a6d2f;background:#17140f;color:#f6e7c1;font-family:inherit;font-weight:700;font-size:15px;line-height:1.2;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.18)}'
      + '.bk-ih-takki:hover,.bk-ih-takki.yfir{background:#2b241a}.bk-ih-tala{display:inline-block;margin-left:8px;min-width:22px;padding:2px 7px;border-radius:99px;background:#f6e7c1;color:#17140f;font-size:13px}'
      + '#bk-ih{position:fixed;inset:0;z-index:100000;background:rgba(10,8,5,.6);display:flex;align-items:flex-start;justify-content:center;padding:4vh 10px;overflow:auto;color:#1b1712}'
      + '#bk-ih .ih-g{width:min(760px,100%);background:#fbf9f4;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.4);padding:16px;box-sizing:border-box}'
      + '#bk-ih .ih-h{display:flex;gap:10px;align-items:center;justify-content:space-between}#bk-ih h2{margin:0;font-size:20px;color:#1b1712}'
      + '#bk-ih button,#bk-ih select{min-height:44px;padding:8px 14px;border-radius:8px;border:1px solid #b9ad94;background:#fff;color:#1b1712;font-family:inherit;font-weight:600;font-size:13.5px;line-height:1.2;cursor:pointer}'
      + '#bk-ih button.ih-a{background:#17140f;color:#f6e7c1;border-color:#17140f}#bk-ih button:disabled{opacity:.55;cursor:default}'
      + '#bk-ih .ih-svid{margin:12px 0 8px;border:2px dashed #8a6d2f;border-radius:12px;background:#fff;padding:22px 14px;text-align:center}#bk-ih.dreg .ih-svid{background:#fdf1d3}'
      + '#bk-ih textarea{width:100%;box-sizing:border-box;min-height:44px;padding:10px;border:1px solid #b9ad94;border-radius:8px;font-family:inherit;font-size:13.5px;color:#1b1712;background:#fff}'
      + '#bk-ih .ih-r{display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:10px;border:1px solid #ded5c2;border-radius:10px;background:#fff;margin-top:8px}'
      + '#bk-ih .ih-r.tilbuid{background:#eef6ea;border-color:#9cc08f}#bk-ih .ih-m{font-size:20px;min-width:26px;text-align:center}'
      + '#bk-ih .ih-n{flex:1;min-width:180px;overflow-wrap:anywhere;font-size:13.5px}#bk-ih .ih-n small{display:block;color:#51493c;font-size:12px;margin-top:2px}'
      + '#bk-ih .ih-t{display:flex;gap:6px;flex-wrap:wrap}#bk-ih .ih-bod{min-height:18px;font-size:13px;margin-top:4px}#bk-ih .ih-v{color:#9b1c1c;font-weight:700}'
      + '@media(max-width:560px){#bk-rofi [data-bkfelag]{flex:1 1 150px}.bk-ih-takki{width:100%}#bk-rofi + .rg-controls .rg-tool{min-height:44px}}';
    document.head.appendChild(st);
  }

  function rod(r) {
    const buid = r.stada === 'tilbuid', les = !buid && ['teya', 'banki', 'kort'].includes(r.tegund);
    let t = '<button type="button" data-ih="skoda" data-id="' + r.id + '">Opna</button>';
    if (les) {
      if (r.tegund !== 'teya') t += '<select data-ih-felag="' + r.id + '" aria-label="Félag"><option value="">Veldu félag…</option>' + [['brunaholf', 'Brunahólf'], ['slokkvitaeki', 'Brunahólf Slökkvitæki']].map((f) => '<option value="' + f[0] + '"' + (s.felag[r.id] === f[0] ? ' selected' : '') + '>' + f[1] + '</option>').join('') + '</select>';
      t += '<button type="button" class="ih-a" data-ih="vinna" data-id="' + r.id + '">Lesa inn</button>';
    }
    t += buid ? '<button type="button" data-ih="aftur" data-id="' + r.id + '">Ekki tilbúið</button>' : (les ? '' : '<button type="button" data-ih="buid" data-id="' + r.id + '">✓ Merkja tilbúið</button>');
    t += '<button type="button" data-ih="fjarlaegja" data-id="' + r.id + '" aria-label="Fjarlægja af listanum" title="Fjarlægja af listanum">✕</button>';
    return '<div class="ih-r' + (buid ? ' tilbuid' : '') + '"><span class="ih-m" aria-label="' + (buid ? 'Tilbúið' : 'Á eftir að vinna') + '">' + (buid ? '✅' : '⏳') + '</span><span class="ih-n"><b>' + esc(r.nafn) + '</b>'
      + '<small>' + timi(r.created_at) + ' · ' + staerd(r.staerd) + (r.hofundur ? ' · ' + esc(r.hofundur) : '') + '</small>'
      + (r.nidurstada ? '<small>' + esc(r.nidurstada) + '</small>' : '') + (r.skyring ? '<small>„' + esc(r.skyring) + '“</small>' : '') + '</span><span class="ih-t">' + t + '</span></div>';
  }
  function listi() {
    const h = yfir && yfir.querySelector('#bk-ih-listi'); if (!h) return;
    if (!s.radir) { h.innerHTML = '<p>Sækir…</p>'; return; }
    const bida = s.radir.filter((r) => r.stada === 'bidur'), buin = s.radir.filter((r) => r.stada === 'tilbuid');
    h.innerHTML = '<div class="ih-h" style="margin-top:12px"><b>Á eftir að vinna: ' + bida.length + '</b>' + (buin.length ? '<button type="button" data-ih="hreinsa">Hreinsa tilbúin (' + buin.length + ')</button>' : '') + '</div>'
      + (s.radir.length ? bida.concat(buin).map(rod).join('') : '<p style="color:#51493c">Ekkert í bókhaldsinnhólfinu.</p>')
      + (bida.some((r) => !['teya', 'banki', 'kort'].includes(r.tegund)) ? '<p style="color:#51493c;font-size:12.5px">Reikninga, myndir og annað lesir Claude: skrifaðu „kíktu í bókhaldsinnhólfið“.</p>' : '');
  }
  const bod = (h, villa) => { s.bod = h ? '<span class="' + (villa ? 'ih-v' : '') + '">' + esc(h) + '</span>' : ''; const b = yfir && yfir.querySelector('#bk-ih-bod'); if (b) b.innerHTML = s.bod; };
  async function endurnyja() { const j = await api(); s.radir = j.radir; s.bida = j.bida; s.sott = Date.now(); teiknaTolu(); listi(); }
  async function gera(fn) {
    if (upptekid) return bod('Bíddu augnablik, fyrri aðgerð er enn í gangi.', true);
    upptekid = true;
    try { await fn(); } catch (e) { bod(e.message, true); try { await endurnyja(); } catch (_) {} }
    upptekid = false;
  }

  const setjaInn = (skrar) => gera(async () => {
    const l = Array.from(skrar || []);
    let nyjar = 0, til = 0; const villur = [];
    for (let i = 0; i < l.length; i++) {
      const f = l[i], nafn = f.name || 'mynd.png';
      bod('Hleð upp ' + (i + 1) + ' af ' + l.length + ': ' + nafn + ' …');
      try {
        const u = await api({ action: 'slod', nafn, staerd: f.size });
        const r = await fetch(u.uploadUrl, { method: 'PUT', headers: { 'content-type': f.type || 'application/octet-stream' }, body: f });
        if (!r.ok) throw new Error('upphleðsla mistókst (' + r.status + ')');
        const j = await api({ action: 'skra', path: u.path, nafn, mime: f.type, skyring: s.skyring });
        if (j.til_adur) til++; else nyjar++;
      } catch (e) { villur.push(nafn + ': ' + e.message); }
    }
    await endurnyja();
    if (nyjar) { s.skyring = ''; const t = yfir && yfir.querySelector('#bk-ih-sk'); if (t) t.value = ''; }
    bod([nyjar ? nyjar + ' sett í bókhaldsinnhólfið' : '', til ? til + ' voru þar þegar' : ''].concat(villur).filter(Boolean).join(' · '), villur.length > 0);
  });
  /* Límdur texti verður að skrá, svo hann fari sömu leið. Posagögn þekkjast á hausnum. */
  const texti_skra = (t) => new File([t], /Tegund greiðslu/.test(t.slice(0, 400)) ? 'limd-posaskra.csv' : 'limdur-texti.txt', { type: 'text/plain' });

  async function vinna(id) {
    const r = s.radir.find((x) => x.id === id); if (!r) return;
    const felag = r.tegund === 'teya' ? undefined : s.felag[id];
    if (r.tegund !== 'teya' && !felag) return bod('Veldu félagið fyrir ' + r.nafn + ' fyrst.', true);
    bod('Les ' + r.nafn + ' …');
    const p = await api({ action: 'vinna', id, felag, profa: true });
    const fn = felag === 'brunaholf' ? 'Brunahólf' : 'Brunahólf Slökkvitæki';
    const sp = r.tegund === 'teya' ? 'Lesa inn posaskrá á Brunahólf Slökkvitæki?\n\n' + p.fjoldi + ' færslur\nSamþykkt (nettó): ' + kr(p.netto) + ' kr.\nNýjar: ' + p.nyjar
      : p.kort ? 'Lesa inn kortayfirlit á ' + fn + '?\n\n' + p.kort.map((k) => k.heiti + ': ' + k.fjoldi + ' færslur').join('\n')
        : 'Lesa inn á ' + fn + '?\n\nReikningur ' + p.reikningur + '\n' + p.fjoldi + ' færslur\nInn ' + kr(p.inn) + ' · út ' + kr(p.ut) + (p.kedjubrot ? '\n\nATH: staðan stemmir ekki á ' + p.kedjubrot + ' stöðum.' : '');
    if (!window.confirm(sp)) return bod('Hætt við.');
    bod('Les inn …');
    const j = await api({ action: 'vinna', id, felag });
    s.breytt = true;
    await endurnyja();
    bod(j.nyjar + ' nýjar færslur lesnar inn' + (j.til_adur ? ', ' + j.til_adur + ' voru til áður' : '') + '.');
  }

  function loka() {
    if (yfir) { yfir.remove(); yfir = null; }
    // Hafi eitthvað verið lesið inn er sýnin undir glugganum sótt upp á nýtt.
    if (s.breytt && window.bokFelag) { s.breytt = false; window.bokFelag.endurhlada(); }
  }
  function opna() {
    stilar(); loka(); s.bod = '';
    yfir = document.createElement('div'); yfir.id = 'bk-ih';
    yfir.innerHTML = '<div class="ih-g" role="dialog" aria-modal="true" aria-label="Setja inn skjöl"><div class="ih-h"><h2>📥 Setja inn skjöl</h2><button type="button" data-ih="loka">✕ Loka</button></div>'
      + '<div class="ih-svid"><div style="font-weight:700;font-size:15px">Dragðu skrár hingað eða límdu með Ctrl+V</div><div style="font-size:12.5px;color:#51493c;margin:4px 0 12px">Posaskrá (CSV), bankayfirlit (Excel), reikningar (PDF), myndir, skjáskot eða texti</div>'
      + '<button type="button" class="ih-a" data-ih="velja">Velja skrár</button><input type="file" id="bk-ih-f" multiple hidden></div>'
      + '<textarea id="bk-ih-sk" placeholder="Skýring fyrir næstu skrár (valfrjálst)" aria-label="Skýring">' + esc(s.skyring) + '</textarea>'
      + '<div class="ih-bod" id="bk-ih-bod" aria-live="polite"></div><div id="bk-ih-listi"></div></div>';
    document.body.appendChild(yfir);
    listi();
    endurnyja().catch((e) => bod(e.message, true));
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-ih]');
    if (!b) { if (yfir && e.target === yfir) loka(); return; }
    const a = b.dataset.ih, id = +b.dataset.id;
    if (a === 'opna') return opna();
    if (a === 'loka') return loka();
    if (a === 'velja') return yfir.querySelector('#bk-ih-f').click();
    if (a === 'vinna') return gera(() => vinna(id));
    if (a === 'skoda') {
      const w = window.open('', '_blank');
      return api(null, '?skra=' + id).then((j) => { if (w) { w.opener = null; w.location = j.url; } else window.location.href = j.url; }).catch((err) => { if (w) w.close(); bod(err.message, true); });
    }
    if (a === 'buid' || a === 'aftur') return gera(async () => { await api({ action: 'merkja', id, stada: a === 'buid' ? 'tilbuid' : 'bidur' }); await endurnyja(); bod(''); });
    if (a === 'fjarlaegja') { if (!window.confirm('Fjarlægja skrána af listanum?')) return; return gera(async () => { await api({ action: 'fjarlaegja', id }); await endurnyja(); bod('Fjarlægt af listanum.'); }); }
    if (a === 'hreinsa') return gera(async () => { const j = await api({ action: 'hreinsa' }); await endurnyja(); bod(j.fjoldi + ' tilbúin hreinsuð af listanum.'); });
  });
  document.addEventListener('change', (e) => {
    if (!yfir) return;
    if (e.target.id === 'bk-ih-f') { const l = Array.from(e.target.files || []); e.target.value = ''; if (l.length) setjaInn(l); }
    if (e.target.dataset && e.target.dataset.ihFelag) s.felag[+e.target.dataset.ihFelag] = e.target.value;
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'bk-ih-sk') s.skyring = e.target.value; });
  document.addEventListener('keydown', (e) => { if (yfir && e.key === 'Escape') loka(); });
  // Líming í glugganum: á undan öðrum hlusturum (bankaspjaldið hlustar líka). Texti í innsláttarreit fer sína leið.
  window.addEventListener('paste', (e) => {
    if (!yfir || !e.clipboardData) return;
    e.stopImmediatePropagation();
    const skrar = Array.from(e.clipboardData.files || []);
    if (skrar.length) { e.preventDefault(); return setjaInn(skrar); }
    if (/^(TEXTAREA|INPUT)$/.test((e.target && e.target.tagName) || '')) return;
    const t = e.clipboardData.getData('text/plain');
    if (t && t.trim()) { e.preventDefault(); setjaInn([texti_skra(t)]); }
  }, true);
  // Dregið á gluggann eða beint á takkann. preventDefault svo vafrinn opni aldrei skrána og yfirgefi síðuna.
  const marksvaedi = (e) => (yfir && yfir.contains(e.target) ? yfir : e.target.closest ? e.target.closest('.bk-ih-takki') : null);
  const merkja = (e, a) => { const m = marksvaedi(e); if (!m) return null; m.classList.toggle(m === yfir ? 'dreg' : 'yfir', a); return m; };
  window.addEventListener('dragover', (e) => { if (merkja(e, true)) e.preventDefault(); });
  window.addEventListener('dragleave', (e) => { merkja(e, false); });
  window.addEventListener('drop', (e) => {
    const m = merkja(e, false); if (!m) return;
    e.preventDefault(); e.stopPropagation();
    const skrar = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
    if (m !== yfir) opna();
    if (skrar.length) setjaInn(skrar);
  }, true);

  stilar();
  window.bokInnholf = { takki, opna };
})();
