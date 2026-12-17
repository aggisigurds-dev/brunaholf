/* Bókhald · birgðaniðurbrot í forskoðun fylgiskjals (03.12.2026). Notar /api/bok-birgdir.
 * window.bokBirgdir.setja(element, kostnadurId) fyllir reit í hliðarspjaldinu. Ekkert færist í birgðir
 * nema með takkanum „Færa í birgðir“ og staðfestingu. */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kr = (v) => (v == null ? '—' : Number(v).toLocaleString('de-DE', { maximumFractionDigits: 0 }));
  const verdEin = (v) => (v == null ? '—' : Number(v).toLocaleString('de-DE', { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 }));
  const talan = (v) => (v == null ? '?' : Number(v).toLocaleString('de-DE', { maximumFractionDigits: 3 }));
  const dagur = (d) => (d ? String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(0, 4) : '');
  const HEITI = { lager: 'Lagervara (til endursölu)', kostnadur: 'Kostnaður', verk: 'Keypt í verk (endurrukkun)' };
  const stada = {}; // id → { g: svar þjóns, ny: handbættar óvistaðar, bod, oviss: óvistaðar breytingar }

  function stilar() {
    if (document.getElementById('bk-bg-stilar')) return;
    const s = document.createElement('style'); s.id = 'bk-bg-stilar';
    s.textContent = [
      '.bk-bg{margin:12px 0;border:1px solid var(--line,var(--border));border-radius:var(--radius,8px);padding:10px;font-size:13px}',
      '.bk-bg label.bk-hak{display:flex;gap:8px;align-items:center;font-size:13px;color:var(--text);margin:0;letter-spacing:0;min-height:32px;cursor:pointer}',
      '.bk-bg label.bk-hak input{width:18px;height:18px;flex-shrink:0}',
      '.bk-bg select,.bk-bg input[type=text],.bk-bg input[type=number]{width:100%;box-sizing:border-box;padding:7px 8px;min-height:36px;font:inherit;font-size:13px;border:1px solid var(--line,var(--border));border-radius:6px;background:var(--card,#fff);color:var(--text)}',
      '.bk-bl{border-top:1px solid var(--line,var(--border));padding:9px 0;display:grid;gap:6px;min-width:0}.bk-bl-h{overflow-wrap:anywhere;font-weight:600}',
      '.bk-bl-v{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:6px}@media(max-width:560px){.bk-bl-v{grid-template-columns:minmax(0,1fr)}}',
      '.bk-bl-nyr{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr);gap:6px}',
      '.bk-bg .bk-takkar{margin-top:8px}.bk-bg .bk-ath{margin:6px 0;color:var(--muted)}.bk-bg .bk-ath.bk-vid{color:#8f6a1c}.bk-bg .bk-fært{color:#2f6b1f}',
      '.bk-till{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-left:3px solid var(--line,var(--border));padding:2px 0 2px 8px;overflow-wrap:anywhere}.bk-till>span{flex:1 1 180px;min-width:0}',
    ].join('\n');
    document.head.appendChild(s);
  }

  function voruval(g, l, valin) {
    const valkostur = (v) => '<option value="' + v.id + '"' + (valin === String(v.id) ? ' selected' : '') + '>' + esc(v.nafn) + (v.virkt === false ? ' (falin)' : '') + '</option>';
    const eftir = new Map(g.vorur.map((v) => [v.id, v]));
    const efst = [l.munad].concat(l.likar).filter((x, i, a) => x && a.indexOf(x) === i).map((x) => eftir.get(x)).filter(Boolean);
    const bh = g.felag === 'brunaholf';
    return '<select data-bg-f="vara" aria-label="Vara í birgðaskrá"><option value="">' + (bh && l.sjalfvirk ? 'Eftir vörunúmeri birgis (finnst eða stofnast)' : '— veldu vöru —') + '</option><option value="ny"' + (valin === 'ny' ? ' selected' : '') + '>' + (bh ? '➕ Ný vara í birgðaskrá Brunahólfs' : '➕ Ný vara (falin á Sölu þar til verðlögð)') + '</option>'
      + (efst.length ? '<optgroup label="Líklegar">' + efst.map(valkostur).join('') + '</optgroup>' : '')
      + '<optgroup label="Allar vörur">' + g.vorur.filter((v) => !efst.includes(v)).map(valkostur).join('') + '</optgroup></select>';
  }

  const tilbuin = (l) => !l.faert_at && l.flokkun === 'lager' && !!(l.vara_id || l.ny_vara || l.sjalfvirk);

  /* Tillaga þjónsins (flokkun og vara). Ekkert er valið fyrr en smellt er á „Nota", og ekkert vistast fyrr en
   * „Vista flokkun" eða „Færa í birgðir". */
  const nyttIFlokkun = (l) => !!(l.tillaga && l.tillaga.flokkun && !l.flokkun);
  const nyttIVoru = (l) => !!(l.tillaga && l.tillaga.vara_id && !l.vara_id && !l.ny_vara && (l.flokkun || l.tillaga.flokkun) === 'lager');
  const hefurTillogu = (l) => !l.faert_at && (nyttIFlokkun(l) || nyttIVoru(l));
  function notaTillogu(l) {
    if (!hefurTillogu(l)) return false;
    if (nyttIFlokkun(l)) l.flokkun = l.tillaga.flokkun;
    if (nyttIVoru(l)) l.vara_id = l.tillaga.vara_id;
    return true;
  }
  const orugg = (l) => hefurTillogu(l) && (!nyttIFlokkun(l) || l.tillaga.vissa === 'há');
  function tillagaHtml(g, l) {
    if (!hefurTillogu(l)) return '';
    const t = l.tillaga, hlutar = [];
    if (nyttIFlokkun(l)) hlutar.push('<b>' + esc(HEITI[t.flokkun]) + '</b>' + (t.vissa === 'há' ? '' : ' (óviss)') + ' — ' + esc(t.astaeda));
    if (nyttIVoru(l)) hlutar.push('vara <b>' + esc((g.vorur.find((v) => v.id === t.vara_id) || {}).nafn || '') + '</b> — ' + esc(t.vara_astaeda));
    return '<div class="bk-till"><span>Tillaga: ' + hlutar.join(' · ') + '</span><button class="rg-tool" data-bg="tillaga">Nota</button></div>';
  }
  function linaHtml(g, l) {
    const verd = talan(l.magn) + ' stk × ' + verdEin(l.einingaverd) + ' = ' + kr(l.upphaed_an_vsk) + ' kr. án VSK';
    const haus = '<div class="bk-bl-h">' + esc(l.lysing || 'Lína') + (l.vorunr ? ' <span class="rg-sub">' + esc(l.vorunr) + '</span>' : '') + (l.handbaett ? ' <span class="bk-m">handbætt</span>' : '') + (l.ur_korti ? ' <span class="bk-m" title="Forflokkað eftir vörunúmeri úr efniskorti birgja">úr korti</span>' : '') + '</div><div class="rg-sub">' + verd + '</div>';
    const vara = l.vara_id && (!l.faert_at || l.faert_i === g.felag) ? g.vorur.find((v) => v.id === l.vara_id) : null;
    if (l.faert_at) return '<div class="bk-bl" data-nr="' + l.nr + '">' + haus + '<div class="bk-fært">✓ Fært í birgðir ' + dagur(l.faert_at) + (vara ? ' · ' + esc(vara.nafn) + ' · lager nú ' + (vara.birgdir == null ? 'ótalinn' : talan(vara.birgdir)) : '') + '</div><div><button class="rg-tool" data-bg="afturkalla" data-lina="' + l.id + '">Afturkalla</button></div></div>';
    const birgdahaft = !g.astaeda;
    let val = '';
    if (l.flokkun === 'lager' && birgdahaft) {
      const valin = l.ny_vara && !l.vara_id ? 'ny' : l.vara_id ? String(l.vara_id) : '';
      val = voruval(g, l, valin);
    }
    let auka = '';
    if (l.flokkun === 'lager' && birgdahaft) {
      if (vara) {
        auka = '<div class="rg-sub">Lager nú: ' + (vara.birgdir == null ? 'ótalinn' : talan(vara.birgdir)) + ' · kaupverð nú: ' + (vara.kostnadarverd == null ? 'vantar (sett í ' + verdEin(l.einingaverd) + ')' : verdEin(vara.kostnadarverd)) + '</div>'
          + (vara.kostnadarverd != null ? '<label class="bk-hak"><input type="checkbox" data-bg-f="kaupverd"' + (l.uppfaera_kaupverd ? ' checked' : '') + '> Uppfæra kaupverð í ' + verdEin(l.einingaverd) + ' kr.</label>' : '')
          + (vara.birgdir == null ? '<label class="bk-hak"><input type="checkbox" data-bg-f="franull"' + (l.byrja_fra_null ? ' checked' : '') + '> Ekkert var til fyrir (lagerinn verður ' + talan(l.magn) + ')</label>' : '');
      } else if (l.ny_vara) auka = '<label class="bk-hak"><input type="checkbox" data-bg-f="franull"' + (l.byrja_fra_null ? ' checked' : '') + '> Ekkert var til fyrir (lagerinn verður ' + talan(l.magn) + ')</label>';
      if (!l.vara_id && !l.ny_vara && l.munad) auka += '<div class="rg-sub">Síðast tengt við: ' + esc((g.vorur.find((v) => v.id === l.munad) || {}).nafn || '') + ' <button class="rg-tool" data-bg="munad">Nota</button></div>';
    }
    return '<div class="bk-bl" data-nr="' + l.nr + '">' + haus + '<div class="bk-bl-v"><select data-bg-f="flokkun" aria-label="Flokkun línu"><option value="">Óflokkað</option>'
      + Object.keys(HEITI).map((k) => '<option value="' + k + '"' + (l.flokkun === k ? ' selected' : '') + '>' + HEITI[k] + '</option>').join('') + '</select>' + (val || '<span></span>') + '</div>' + tillagaHtml(g, l) + auka + '</div>';
  }

  function teikna(el) {
    const id = +el.dataset.bgId, s = stada[id];
    if (!s || !s.g) { el.innerHTML = '<div class="bk-ath' + (s && s.bod ? ' bk-villa' : '') + '">' + ((s && s.bod) || 'Sækir línur…') + '</div>'; return; }
    const g = s.g;
    let h = '<label class="bk-hak"><input type="checkbox" data-bg-f="rofi"' + (g.kveikt ? ' checked' : '') + '> <b>Uppfærir birgðastöðu</b> (brjóta niður í línur)</label>'
      + (g.hefur_kt ? '<label class="bk-hak"><input type="checkbox" data-bg-f="birgir"' + (g.kveikt_birgir ? ' checked' : '') + '> Alltaf á reikningum frá þessum birgi</label>' : '');
    if (!g.kveikt) {
      const n = g.linur.filter((l) => !l.faert_at && (l.flokkun || (l.tillaga && l.tillaga.flokkun)) === 'lager').length;
      if (n) h += '<div class="bk-ath">Tillaga: ' + n + (n === 1 ? ' lína lítur' : ' línur líta') + ' út eins og lagervara. Hakaðu við til að skoða.</div>';
    }
    if (g.kveikt) {
      const gr = g.grunnur.grunnur;
      if (g.astaeda) h += '<div class="bk-ath bk-vid">' + esc(g.astaeda) + '</div>';
      else if (g.felag === 'brunaholf') h += '<div class="bk-ath">Færist í birgðaskrá Brunahólfs. Magn á lager verður ekki tala fyrr en varan hefur verið talin (flipinn Birgðir). Reikningur dagsettur fyrir síðustu talningu bætist ekki við magnið.</div>';
      if (gr === 'med') h += '<div class="bk-ath">Línurnar eru með VSK á skjalinu; hér eru þær án VSK.</div>';
      if (gr === 'stemmir_ekki') h += '<div class="bk-ath bk-vid">Lesnu línurnar (' + kr(g.grunnur.summa) + ' kr.) stemma ekki við upphæð skjalsins (' + kr(g.upphaed_an_vsk) + ' kr. án VSK). Engin birgðafærsla er lögð til á þeim.</div>';
      if (gr === 'engar') h += '<div class="bk-ath">Engar vörulínur voru lesnar af skjalinu. Bættu þeim við hér fyrir neðan.</div>';
      const opnar = g.linur.filter((l) => !l.faert_at);
      if (opnar.length > 1) h += '<div class="bk-takkar"><span class="rg-sub" style="align-self:center">Merkja allar:</span><button class="rg-tool" data-bg="allar" data-fl="lager">Lager</button><button class="rg-tool" data-bg="allar" data-fl="kostnadur">Kostnaður</button><button class="rg-tool" data-bg="allar" data-fl="verk">Verk</button></div>';
      const oruggar = g.linur.filter(orugg).length;
      if (oruggar > 1) h += '<div class="bk-takkar"><button class="rg-tool" data-bg="tillogur">Nota öruggar tillögur (' + oruggar + ')</button></div>';
      h += g.linur.map((l) => linaHtml(g, l)).join('');
      h += s.ny.map((n, i) => '<div class="bk-bl" data-ny="' + i + '"><div class="bk-bl-nyr"><input type="text" data-bg-n="lysing" placeholder="Lýsing" aria-label="Lýsing" value="' + esc(n.lysing) + '"><input type="number" data-bg-n="magn" placeholder="Magn" aria-label="Magn" step="any" min="0" value="' + esc(n.magn) + '"><input type="number" data-bg-n="upphaed_an_vsk" placeholder="Kr. án VSK" aria-label="Upphæð án VSK" step="any" min="0" value="' + esc(n.upphaed_an_vsk) + '"></div></div>').join('');
      const bida = g.linur.filter(tilbuin).length;
      h += '<div class="bk-takkar"><button class="rg-tool" data-bg="nylina">+ Lína</button><button class="rg-tool" data-bg="vista">Vista flokkun' + (s.oviss ? ' •' : '') + '</button>'
        + (!g.astaeda ? '<button class="rg-tool" data-bg="faera"' + (bida ? '' : ' disabled') + '>Færa í birgðir (' + bida + ')</button>' : '') + '</div>';
    }
    h += '<div class="bk-bod" role="status">' + s.bod + '</div>';
    el.innerHTML = h;
    const d = el.parentNode && el.parentNode.querySelector('details.bk-vl');
    if (d && g.kveikt && !el.dataset.lokad) { d.open = false; el.dataset.lokad = '1'; }
  }
  const allirReitir = (id) => document.querySelectorAll('.bk-bg[data-bg-id="' + id + '"]');
  const teiknaAlla = (id) => allirReitir(id).forEach(teikna);

  async function kalla(id, body) {
    const r = await fetch('/api/bok-birgdir' + (body ? '' : '?id=' + id), body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ id }, body)) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
    return j;
  }
  const innsendar = (s) => s.g.linur.filter((l) => !l.faert_at).map((l) => ({ nr: l.nr, flokkun: l.flokkun, vara_id: l.vara_id, ny_vara: l.ny_vara, uppfaera_kaupverd: l.uppfaera_kaupverd, byrja_fra_null: l.byrja_fra_null, lysing: l.lysing, vorunr: l.vorunr, magn: l.magn, upphaed_an_vsk: l.upphaed_an_vsk }))
    .concat(s.ny.filter((n) => n.lysing || n.magn || n.upphaed_an_vsk).map((n, i) => ({ nr: Math.max(999, ...s.g.linur.map((l) => l.nr)) + 1 + i, lysing: n.lysing, magn: n.magn, upphaed_an_vsk: n.upphaed_an_vsk, flokkun: null })));
  const vistaLinur = async (id, s) => { const l = innsendar(s); if (l.length) { s.g = await kalla(id, { action: 'vista', linur: l }); s.ny = []; s.oviss = false; } };

  async function adgerd(id, f) {
    const s = stada[id]; if (!s || s.upptekid) return;
    s.upptekid = true; s.bod = 'Augnablik…'; teiknaAlla(id);
    try { s.bod = (await f(s)) || ''; } catch (e) { s.bod = '<span class="bk-villa">' + esc(e.message || e) + '</span>'; }
    s.upptekid = false; teiknaAlla(id);
  }

  function smellur(e) {
    e.stopPropagation();
    const el = e.currentTarget, id = +el.dataset.bgId, t = e.target.closest('[data-bg]'), s = stada[id];
    if (!t || !s || !s.g) return;
    const a = t.dataset.bg;
    if (a === 'nylina') { s.ny.push({ lysing: '', magn: '', upphaed_an_vsk: '' }); return teikna(el); }
    if (a === 'allar') { s.g.linur.forEach((l) => { if (!l.faert_at) l.flokkun = t.dataset.fl; }); s.oviss = true; return teikna(el); }
    if (a === 'tillaga') { if (notaTillogu(s.g.linur.find((x) => x.nr === +t.closest('[data-nr]').dataset.nr))) s.oviss = true; return teikna(el); }
    if (a === 'tillogur') { s.g.linur.filter(orugg).forEach(notaTillogu); s.oviss = true; return teikna(el); }
    if (a === 'munad') { const l = s.g.linur.find((x) => x.nr === +t.closest('[data-nr]').dataset.nr); l.vara_id = l.munad; l.ny_vara = false; s.oviss = true; return teikna(el); }
    if (a === 'vista') return adgerd(id, async () => { await vistaLinur(id, s); return '<span class="bk-ok">Vistað</span>'; });
    if (a === 'faera') {
      const n = s.g.linur.filter(tilbuin).length;
      if (!window.confirm('Færa ' + n + (n === 1 ? ' línu' : ' línur') + ' í birgðaskrá ' + (s.g.felag === 'brunaholf' ? 'Brunahólfs' : 'Slökkvitækis') + '?\nLagerstaða og eftir atvikum kaupverð vörunnar breytast. Hægt er að afturkalla.')) return;
      return adgerd(id, async () => {
        await vistaLinur(id, s);
        const j = await kalla(id, { action: 'faera' }); s.g = j;
        const ok = j.nidurstada.filter((x) => x.ok).length, villur = j.nidurstada.filter((x) => !x.ok);
        return '<span class="bk-ok">' + ok + ' færð í birgðir</span>' + (villur.length ? '<br><span class="bk-villa">' + villur.map((x) => esc('Lína ' + (x.nr + 1) + ': ' + x.villa)).join('<br>') + '</span>' : '');
      });
    }
    if (a === 'afturkalla') {
      if (!window.confirm('Afturkalla þessa birgðafærslu?')) return;
      return adgerd(id, async () => { const j = await kalla(id, { action: 'afturkalla', lina_id: +t.dataset.lina }); s.g = j; const x = j.afturkallad || {}; return '<span class="bk-ok">Afturkallað</span>' + (x.birgdir_til_baka === false ? '<br>Birgðum hafði verið breytt síðan; þær standa óbreyttar.' : '') + (x.kaupverd_til_baka === false ? '<br>Kaupverði hafði verið breytt síðan; það stendur óbreytt.' : ''); });
    }
  }
  function breyting(e) {
    e.stopPropagation();
    const el = e.currentTarget, id = +el.dataset.bgId, t = e.target, s = stada[id];
    if (!s || !s.g) return;
    const f = t.dataset.bgF;
    if (f === 'rofi') return adgerd(id, async () => { s.g = await kalla(id, { action: 'rofi', gildi: t.checked }); return ''; });
    if (f === 'birgir') return adgerd(id, async () => { s.g = await kalla(id, { action: 'rofi', gildi: t.checked, birgir: true }); return ''; });
    const lr = t.closest('[data-nr]'); if (!lr || !f) return;
    const l = s.g.linur.find((x) => x.nr === +lr.dataset.nr);
    if (f === 'flokkun') l.flokkun = t.value || null;
    if (f === 'vara') { l.ny_vara = t.value === 'ny'; l.vara_id = t.value && t.value !== 'ny' ? +t.value : null; l.uppfaera_kaupverd = false; l.byrja_fra_null = false; }
    if (f === 'kaupverd') l.uppfaera_kaupverd = t.checked;
    if (f === 'franull') l.byrja_fra_null = t.checked;
    s.oviss = true; s.bod = ''; teikna(el);
  }
  function innslattur(e) {
    const r = e.target.closest('[data-ny]'), k = e.target.dataset.bgN; if (!r || !k) return;
    e.stopPropagation();
    const s = stada[+e.currentTarget.dataset.bgId]; s.ny[+r.dataset.ny][k] = e.target.value; s.oviss = true;
  }

  async function setja(el, id) {
    stilar();
    el.className = 'bk-bg'; el.dataset.bgId = id;
    el.addEventListener('click', smellur); el.addEventListener('change', breyting); el.addEventListener('input', innslattur);
    // Óvistaðar breytingar lifa endurteiknun spjaldsins; annars er sótt ferskt.
    if (stada[id] && stada[id].g && (stada[id].oviss || stada[id].upptekid || Date.now() - stada[id].kl < 5000)) return teikna(el);
    stada[id] = { g: null, ny: [], bod: '' }; teikna(el);
    try { stada[id].g = await kalla(id); stada[id].kl = Date.now(); if ((stada[id].g.linur || []).some((l) => l.ur_korti)) stada[id].oviss = true; } catch (e) { stada[id].bod = esc(e.message || e); }
    teiknaAlla(id);
  }
  window.bokBirgdir = { setja };
})();
