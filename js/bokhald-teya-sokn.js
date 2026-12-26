// bokhald-teya-sokn.js — glugginn á bak við „Sækja Teya færslur“ í Bókhaldi (26.12.2026, Agnar: „Laga þa“).
// Takkinn kallaði áður á ytri sjálfvirkni sem er ekki lengur til (svaraði 400). Nú: 1) opna Teya með réttum dögum,
// 2) velja CSV-skrána, sjá hvað er nýtt og lesa hana inn. Sama leið og „Lesa inn posaskrá“: /api/bok-teya flytja_inn.
// Sjálfvirka sóknin virka daga kl. 12 og 17 er tímasett verk í Claude-appinu á heimavélinni, ekki hér.
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kr = (n) => { const x = Math.round(n || 0); return (x < 0 ? '−' : '') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const dagur = (d) => (d ? String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(0, 4) : '—');
  const iso = (d) => d.toISOString().slice(0, 10);

  // Slóð á Færslur hjá Teya: 3 dagar aftur fyrir nýjustu færslu (hafnaðar og í bið geta breyst), annars 21 dagur.
  // Engin datePreset-færibreyta: Teya skilar villu með datePreset=custom.
  function teyaSlod(nyjast, nu) {
    const idag = nu || new Date();
    const fra = nyjast ? new Date(nyjast + 'T00:00:00Z') : new Date(idag.getTime() - 18 * 864e5);
    fra.setUTCDate(fra.getUTCDate() - 3);
    return 'https://business.teya.com/sales/transactions?dateFrom=' + encodeURIComponent(iso(fra) + 'T00:00:00.000Z') + '&dateTo=' + encodeURIComponent(iso(idag) + 'T23:59:59.999Z');
  }

  async function api(body) {
    const r = await fetch('/api/bok-teya', body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Villa ' + r.status));
    return j;
  }

  function opna(lokid) {
    let d = document.getElementById('bk-teya-gluggi'); if (d) d.remove();
    d = document.createElement('dialog');
    d.id = 'bk-teya-gluggi';
    d.setAttribute('aria-labelledby', 'bk-tg-h');
    d.style.cssText = 'width:min(480px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;border:1px solid #cfc8ba;border-radius:12px;padding:20px;background:#fff;color:#1f1b16;font-size:15px;line-height:1.5';
    const hnappur = 'display:flex;align-items:center;justify-content:center;width:100%;min-height:48px;box-sizing:border-box;border-radius:8px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none;';
    const dokkt = hnappur + 'background:#123a6e;color:#fff;border:1px solid #123a6e;', ljost = hnappur + 'background:#fff;color:#123a6e;border:2px solid #123a6e;';
    d.innerHTML = '<h2 id="bk-tg-h" style="margin:0 0 4px;font-size:19px">Sækja Teya færslur</h2>'
      + '<p id="bk-tg-stada" style="margin:0 0 16px">Athuga hvað er komið …</p>'
      + '<a id="bk-tg-teya" href="' + esc(teyaSlod(null)) + '" target="_blank" rel="noopener noreferrer" style="' + ljost + '">1. Opna færslur hjá Teya</a>'
      + '<p style="margin:6px 0 16px">Ýttu þar á „Sækja“, veldu CSV og „Búa til skrá“. Skráin er svo undir „Saga“.</p>'
      + '<input type="file" id="bk-tg-skra" accept=".csv,text/csv" hidden>'
      + '<button type="button" id="bk-tg-velja" style="' + ljost + '">2. Velja skrána</button>'
      + '<div id="bk-tg-bod" role="status" aria-live="polite" style="margin:12px 0"></div>'
      + '<button type="button" id="bk-tg-inn" hidden style="' + dokkt + '"></button>'
      + '<p style="margin:16px 0 12px;padding-top:12px;border-top:1px solid #e5dfd3">Færslurnar eru líka sóttar sjálfkrafa virka daga kl. 12 og 17, ef kveikt er á heimavélinni og Teya er innskráð í Chrome þar.</p>'
      + '<button type="button" id="bk-tg-loka" style="' + hnappur + 'background:#f4f1ea;color:#1f1b16;border:1px solid #cfc8ba">Loka</button>';
    document.body.appendChild(d);
    const $ = (id) => d.querySelector('#' + id);
    let skra = null, upptekid = false, breytt = false;
    const bod = (t, villa) => { $('bk-tg-bod').innerHTML = t ? '<span style="font-weight:600;color:' + (villa ? '#a32d2d' : '#2f6b1f') + '">' + esc(t) + '</span>' : ''; };
    const inn = (synt, texti) => { const b = $('bk-tg-inn'); b.hidden = !synt; b.style.display = synt ? 'flex' : 'none'; b.textContent = texti || ''; };
    const gera = async (fn) => {
      if (upptekid) return; upptekid = true;
      $('bk-tg-velja').disabled = $('bk-tg-inn').disabled = true;
      try { await fn(); } catch (e) { bod(e.message || String(e), true); }
      upptekid = false; $('bk-tg-velja').disabled = $('bk-tg-inn').disabled = false;
    };
    const stada = async () => {
      try {
        const g = await api(), til = g.yfirlit && g.yfirlit.posiTil;
        $('bk-tg-stada').textContent = til ? 'Komið í kerfið til og með ' + dagur(til) + '.' : 'Engar færslur eru komnar í kerfið.';
        $('bk-tg-teya').href = teyaSlod(til || null);
      } catch (e) { $('bk-tg-stada').textContent = 'Náði ekki að athuga hvað er komið: ' + (e.message || e); }
    };
    inn(false);
    $('bk-tg-loka').onclick = () => d.close();
    $('bk-tg-velja').onclick = () => $('bk-tg-skra').click();
    $('bk-tg-skra').onchange = (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      gera(async () => {
        skra = null; inn(false); bod('Les ' + f.name + ' …');
        const csv = await f.text(), p = await api({ action: 'flytja_inn', csv, nafn: f.name, profa: true });
        const n = p.nyjar + (p.uppfaerdar || 0);
        if (!n) return bod('Allt í skránni er þegar komið (' + p.fjoldi + ' færslur, ' + dagur(p.fra) + ' – ' + dagur(p.til) + ').');
        skra = { csv, nafn: f.name };
        bod(p.nyjar + (p.nyjar === 1 ? ' ný færsla' : ' nýjar færslur') + (p.uppfaerdar ? ', ' + p.uppfaerdar + ' uppfærðar' : '') + '. Skráin nær yfir ' + dagur(p.fra) + ' – ' + dagur(p.til) + ', samþykkt alls ' + kr(p.netto) + ' kr.');
        inn(true, '3. Lesa inn');
      });
    };
    $('bk-tg-inn').onclick = () => gera(async () => {
      if (!skra) return;
      bod('Les inn og para við sölur …');
      const j = await api({ action: 'flytja_inn', csv: skra.csv, nafn: skra.nafn });
      skra = null; breytt = true; inn(false);
      bod('Komið inn: ' + j.nyjar + (j.nyjar === 1 ? ' ný færsla' : ' nýjar færslur') + (j.uppfaerdar ? ', ' + j.uppfaerdar + ' uppfærðar' : '') + '.');
      await stada();
    });
    d.addEventListener('close', () => { d.remove(); if (breytt && lokid) lokid(); });
    d.showModal();
    stada();
  }
  if (typeof window !== 'undefined') window.bokTeyaSokn = { opna };
  if (typeof module !== 'undefined' && module.exports) module.exports = { teyaSlod };
})();
