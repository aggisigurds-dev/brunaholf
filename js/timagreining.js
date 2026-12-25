/* Tímagreining (flipinn `timagreining`, 13.12.2026)
 * Agnar 13.12.2026: „alllt tímaveru greiningardótið er þar innnaní [Viðskiptavinum], það á að vera sér page, Tímagreiningin".
 * Öll Tímavera valins árs (allir starfsmenn, öll verk), nýting (reikningshæft hlutfall, veikindi, yfirbygging, vinna fyrir
 * Slökkvitæki ehf) per starfsmann og mánuð, „Gleymt að rukka?", „Rukkað vs Tímavera per verkstað" og frávik.
 * Gögn: /api/timavera-pull?saga=1 (lifandi Tímavera, Admin) og /api/verkkaupar?rukkad_timar=1&ar=. Aðeins lestur.
 * Flokkun verka: js/tima-flokkar.js (window.BhTimaFlokkar — EIN regla fyrir allar síður, plans/002).
 * 13.12.2026 (Agnar: „yfirleitt sami tímataxtinn allstaðar"): verk utan verðskrár teljast tímavinna á sjálfgefnum taxta og
 * koma með í „Gleymt að rukka?", merkt „utan verðskrár".
 * 13.12.2026, kvöld (Agnar: „vil síðan geta flett á milli verka sem eru í vinnslu eða stemma ekki og að geta leiðrétt. Og
 * merkt í lagi"): panill „🔁 Yfirferð" flettir (◀▶) gegnum frávikin úr „Gleymt að rukka?" og „Rukkað vs Tímavera", með
 * athugasemd og merkingu í_vinnslu/í_lagi. Vistað í Supabase (timagreining_meta, /api/timagreining-meta) — ekki
 * localStorage, svo yfirferðin er eins á öllum vélum. Breytir ENGU í undirliggjandi Tímaveru/drögum/reikningum — merkt
 * „í lagi" tekur frávikið úr „opið"-tölunni en röðin sést áfram, grámáluð.
 * Val notandans (ár, síur) vistast í state.ui (timagreining_ar, timagreining_sia) — eins á öllum vélum (regla 15.10.2026).
 * Tímavera-samantekt hvers greiðanda er áfram í prófílnum hans (Viðskiptavinir → Tímar).
 * 13.12.2026, kvöld #2 (Agnar: „gera öflugt samantektarborð efst. Reynum síðan að stemma allt af"): panill „🎯 Staða
 * ársins" efst — heildartímar, reikningshæft %, stöplarit flokka, og badge + beinir hnappar á opin verk (stekkur í
 * Yfirferð og opnar réttu röðina). Óháð síunum — sýnir alltaf allt árið. Sama kvöld fór greiningin yfir öll fráviku
 * ársins: Stangarhyl 3 og 3A (maí+júní) reyndist þegar rukkað með reikningi 367/40893 (ALVA, greitt 15.09) — merkt í
 * lagi. Eftir standa tvö ný, óskráð verk sem þurfa verð frá Agnari: Hyrjarhöfði 3 (102 klst, tengiliður sts.is/KJ
 * Hönnun) og Álhella 7 (7,5 klst, líklega Norðnorðvestur ehf.). Sjá nóturnar á þeim í „🔁 Yfirferð". */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kr = n => { const x = Math.round(Number(n) || 0); return (x < 0 ? '-' : '') + String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const klst = n => String(Math.round((Number(n) || 0) * 10) / 10).replace('.', ',');
  const dags = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : (s || ''); };
  const manTxt = m => m.slice(5) + '/' + m.slice(0, 4);
  const r1 = n => Math.round(n * 10) / 10;
  const DAGTHAK = 13;                 // klst/mann/dag sem telst frávik (líklega gleymt að stimpla út)
  const VIDMID_REIKNINGSHAEFT = 60;   // % — undir þessu verður flísin appelsínugul (viðmið, ekki regla; breyta hér)
  const VIDMID_STARFSMADUR = 50;      // % — starfsmaður með ≥ 40 klst og lægra hlutfall fær ábendingarlit
  const STUTT = { timavinna: 'Tímav.', utan_verdskrar: 'Utan verðskr.', fastur: 'Föst', veikindi: 'Veik.', yfirbygging: 'Yfirb.', slokkvitaeki: 'Slökkvit.' };

  const CSS = `
    .tg-wrap{max-width:1380px;margin:0 auto;padding:16px 16px 48px}
    .tg-top{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:0 0 6px}
    .tg-top h1{margin:0;font-size:30px}
    .tg-top select{font:inherit;font-size:14px;padding:6px 10px;border:1px solid var(--line,#d8d2c4);border-radius:6px;background:#fff;min-height:36px}
    .tg-sub{font-family:var(--font-mono,ui-monospace,monospace);font-size:12px;color:var(--muted);margin:0 0 14px}
    .tg-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:0 0 16px}
    .tg-kpis .boss-kpi{padding:10px 12px}
    .tg-kpis .k-label{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
    .tg-kpis .k-num{font-family:var(--font-display,Georgia,serif);font-size:24px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink);margin-top:2px}
    .tg-kpis .k-sub{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted);margin-top:2px}
    .tg-kpis .warn .k-num{color:var(--red,#b5522a)}.tg-kpis .ok .k-num{color:var(--green,#2f7a4a)}
    .tg-kpi-group{margin:0 0 12px}
    .tg-kpi-group .tg-kpis{margin:0}
    .tg-kpi-group-l{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin:0 0 6px}
    .tg-panel{margin:0 0 16px;overflow:hidden}
    .tg-panel-primary{border-top:4px solid var(--gold-deep,#7a5a12)}
    .tg-panel-primary .tg-h{font-size:19px}
    .tg-body{padding:12px 18px 16px}
    .tg-h{display:flex;align-items:baseline;gap:10px;margin:0;font-family:var(--font-display,Georgia,serif);font-size:16px;font-weight:700}
    .tg-h small{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;font-weight:500;color:var(--muted);margin-left:auto}
    .tg-muted{color:var(--muted);font-size:12px;margin:0 0 8px}
    .tg-tbl{width:100%;border-collapse:collapse;font-size:13px}
    .tg-tbl th,.tg-tbl td{padding:5px 8px;border-bottom:1px solid var(--line,#ece7dc);text-align:left;vertical-align:top}
    .tg-tbl th{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600;position:sticky;top:0;background:var(--card,#fff)}
    .tg-tbl td.n,.tg-tbl th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
    .tg-tbl tr.vantar td{background:var(--red-bg,#fdf1ea)}.tg-tbl tr.yfir td{background:var(--warn-bg,#fff8e6)}
    .tg-tbl tr.i-lagi td{background:transparent;opacity:.55}
    .tg-tbl tr.samtals td{font-weight:700;border-top:2px solid var(--line,#d8d2c4)}
    .tg-tbl tr.fleiri{display:none}.tg-tbl.allar tr.fleiri{display:table-row}
    .tg-scroll{max-height:520px;overflow:auto;position:relative}
    .tg-scroll-hint{display:none;font-size:11px;color:var(--muted);margin:0 0 6px}
    @media(max-width:700px){.tg-scroll-hint{display:block}}
    .tg-filters{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px;align-items:center;padding:10px 12px;border:1px solid var(--line,#e6e1d6);border-radius:8px;background:var(--card,#fff)}
    .tg-filters b{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-right:4px}
    .tg-filters select{font:inherit;font-size:13px;padding:6px 8px;border:1px solid var(--line,#d8d2c4);border-radius:6px;background:#fff;max-width:280px;min-height:36px}
    .tg-scope{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;padding:3px 9px;border-radius:999px;border:1px solid var(--line,#e6e1d6);color:var(--muted);background:transparent;flex-basis:100%}
    .tg-scope.on{border-color:var(--gold-deep,#7a5a12);color:var(--gold-deep,#7a5a12);background:var(--info-bg,#fbf4e3)}
    .tg-btn{border:1px solid var(--edge,#c9c2b3);background:#fff;border-radius:4px;padding:6px 12px;font:inherit;font-size:12.5px;cursor:pointer;color:var(--ink-2,#4a463f);min-height:36px}
    .tg-btn:hover{border-color:var(--gold-600,#a8801f)}
    .tg-btn.ok{border-color:var(--green,#2f7a4a);color:var(--green,#2f7a4a)}
    .tg-sumline{font-size:13px;margin:0 0 8px}
    .tg-ok{color:var(--green,#2f7a4a);font-weight:700}
    .tg-merki{font-size:11px;padding:1px 6px;border-radius:999px;background:var(--blue-bg,#eef2f8);color:var(--blue-deep,#465b80);white-space:nowrap;cursor:help}
    .tg-status{font-size:11px;padding:1px 7px;border-radius:999px;white-space:nowrap;cursor:help}
    .tg-status-ov{background:var(--red-bg,#fdf1ea);color:var(--red,#b5522a)}.tg-status-lagi{background:var(--green-bg,#e7f4ec);color:var(--green,#2f7a4a)}
    .tg-yf-chips{display:flex;gap:6px;margin:0 0 10px;flex-wrap:wrap}
    .tg-yf-chip{border:1px solid var(--line,#d8d2c4);background:transparent;border-radius:999px;padding:4px 12px;font:inherit;font-size:12px;cursor:pointer;color:inherit}
    .tg-yf-chip.on{background:var(--ink,#1b1e24);color:#fff;border-color:var(--ink,#1b1e24)}
    .tg-yf-grid{display:grid;grid-template-columns:minmax(220px,300px) minmax(0,1fr);gap:14px;align-items:start}
    .tg-yf-list{max-height:460px;overflow:auto;border:1px solid var(--line,#e6e1d6);border-radius:8px}
    .tg-yf-row{display:grid;grid-template-columns:1fr auto;gap:1px 8px;padding:8px 10px;border-bottom:1px solid var(--line,#eee);cursor:pointer;font-size:13px}
    .tg-yf-row:hover{background:rgba(127,127,127,.07)}
    .tg-yf-row.on{background:rgba(184,137,46,.13);box-shadow:inset 3px 0 0 var(--accent,#b47f1e)}
    .tg-yf-row small{color:var(--muted);font-size:11px;justify-self:end}
    .tg-yf-dh{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
    .tg-yf-dh h3{margin:0;font-size:16px}
    .tg-yf-nav{border:1px solid var(--line,#d8d2c4);background:transparent;border-radius:6px;padding:3px 10px;cursor:pointer;font:inherit;color:inherit;min-height:36px;min-width:44px}
    .tg-yf-note{width:100%;min-height:70px;font:inherit;font-size:13px;padding:8px;border:1px solid var(--line,#d8d2c4);border-radius:6px;resize:vertical;box-sizing:border-box;margin:8px 0}
    .tg-yf-meta{font-size:11px;color:var(--muted);margin:0 0 6px}
    .tg-dash{margin:0 0 18px}
    .tg-dash-tag{font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);border:1px solid var(--line,#e6e1d6);border-radius:999px;padding:2px 9px;margin-left:4px}
    .tg-dash-top{display:flex;flex-wrap:wrap;align-items:center;gap:22px;margin:2px 0 12px}
    .tg-dash-n{font-family:var(--font-display,Georgia,serif);font-size:34px;font-weight:700;line-height:1;color:var(--ink)}
    .tg-dash-l{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-top:3px}
    .tg-dash-hero.warn .tg-dash-n{color:var(--red,#b5522a)}.tg-dash-hero.ok .tg-dash-n{color:var(--green,#2f7a4a)}
    .tg-dash-badge{margin-left:auto;font-size:13px;font-weight:700;padding:7px 16px;border-radius:999px;white-space:nowrap}
    .tg-dash-badge{background:var(--paper-2,#f3f0e8);color:var(--muted,#5b6270)}.tg-dash-badge.warn{background:var(--red-bg,#fdf1ea);color:var(--red,#b5522a)}.tg-dash-badge.ok{background:var(--green-bg,#e7f4ec);color:var(--green,#2f7a4a)}
    .tg-dash-bar{display:flex;height:16px;border-radius:8px;overflow:hidden;background:#eee;margin-bottom:8px}
    .tg-dash-bar>div{transition:flex-basis .2s}
    .tg-dash-legend{display:flex;flex-wrap:wrap;gap:14px;font-size:11px;color:var(--muted);margin-bottom:12px}
    .tg-dash-legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;vertical-align:middle}
    .tg-dash-opin{font-size:13px;display:flex;flex-wrap:wrap;gap:7px;align-items:center}
    .tg-dash-opin b{margin-right:2px}
    .tg-dash-hopar{margin-top:8px}.tg-dash-hopar .tg-yf-chip{border-color:color-mix(in srgb,#b47f1e 50%,#fff);color:#7a5410}
    .tg-yf-chip.tv{border-style:dashed}.tg-yf-chip.tv.on{background:#7a5410;border-color:#7a5410;border-style:solid;color:#fff}
    .tg-hopsk{font-size:11.5px;color:var(--muted,#5b6270);display:block;margin-top:2px}
    .tg-dash-opin .tg-yf-chip{border-color:color-mix(in srgb,var(--red,#b5522a) 45%,#fff);color:var(--red,#b5522a)}
    .tg-det{margin:0}
    .tg-det>summary{cursor:pointer;font-size:13px;font-weight:600;color:var(--ink-2,#4a463f);padding:4px 0;list-style:revert}
    .tg-det>summary:focus-visible{outline:2px solid var(--gold-deep,#7a5a12);outline-offset:2px}
    .tg-det[open]>summary{margin-bottom:10px}
    .tg-btn:focus-visible,.tg-yf-nav:focus-visible,.tg-yf-chip:focus-visible,.tg-top select:focus-visible,.tg-filters select:focus-visible{outline:2px solid var(--gold-deep,#7a5a12);outline-offset:2px}
    .tg-vf-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,420px);gap:14px;align-items:start;margin-top:8px}
    .tg-vf-side{position:sticky;top:8px;max-height:calc(100vh - 24px);overflow:auto;border:1px solid var(--line,#e6e1d6);border-radius:8px;padding:10px 12px;background:var(--card,#fff)}
    .tg-vf-m{border:1px solid var(--line,#e6e1d6);border-radius:8px;margin:0 0 8px;background:var(--card,#fff);overflow:hidden}
    .tg-vf-m>summary,.tg-vf-d>summary{cursor:pointer;display:flex;flex-wrap:wrap;align-items:baseline;gap:3px 12px;list-style:revert;min-height:44px;box-sizing:border-box}
    .tg-vf-m>summary{padding:11px 12px;font-size:15px}
    .tg-vf-m>summary b{font-family:var(--font-display,Georgia,serif);font-size:16px}
    .tg-vf-m[open]>summary{border-bottom:1px solid var(--line,#ece7dc);background:rgba(127,127,127,.04)}
    .tg-vf-d{border-bottom:1px solid var(--line,#ece7dc)}.tg-vf-d:last-child{border-bottom:0}
    .tg-vf-d>summary{padding:9px 12px 9px 24px;font-size:13.5px}
    .tg-vf-d[open]>summary{background:rgba(127,127,127,.06)}
    .tg-vf-d [data-tgv-rows]{padding:2px 12px 10px 24px;overflow-x:auto}
    .tg-vf-tolur{font-family:var(--font-mono,ui-monospace,monospace);font-size:12px;color:var(--muted)}
    .tg-vf-tbl td{vertical-align:middle}
    .tg-vf-tbl tr.on td{background:var(--info-bg,#fbf4e3)}
    .tg-vf-verk{border:0;background:none;padding:4px 0;font:inherit;color:var(--blue-deep,#2c4a7a);cursor:pointer;text-align:left;text-decoration:underline;text-decoration-color:rgba(44,74,122,.35);text-underline-offset:2px;min-height:32px}
    .tg-vf-verk:hover{text-decoration-color:currentColor}
    .tg-vf-sel{font-size:11.5px;padding:1px 8px;border-radius:999px;background:var(--info-bg,#fbf4e3);color:var(--gold-deep,#7a5a12);font-weight:600}
    .tg-vf-frav{font-size:11.5px;color:var(--red,#b5522a)}
    .tg-vf-gangi{font-size:11px;padding:1px 6px;border-radius:999px;background:var(--warn-bg,#fff8e6);color:#7a4f00}
    .tg-vf-st{display:inline-block;font-size:12px;font-weight:600;padding:2px 9px;border-radius:999px;line-height:1.45}
    .tg-vf-st.ok{background:var(--green-bg,#e7f4ec);color:var(--green,#2f7a4a)}
    .tg-vf-st.vantar{background:var(--red-bg,#fdf1ea);color:var(--red,#b5522a)}
    .tg-vf-st.igangi{background:var(--warn-bg,#fff8e6);color:#7a4f00}
    .tg-vf-st.grat{background:#f0eee9;color:#5f5a50}
    .tg-vf-rautt{color:var(--red,#b5522a)}
    .tg-vf-sh{display:flex;align-items:flex-start;gap:8px;justify-content:space-between;margin:0 0 8px}
    .tg-vf-sh h3{margin:0;font-size:17px;font-family:var(--font-display,Georgia,serif)}
    .tg-vf-sum{font-size:12.5px;margin:0 0 8px;line-height:1.6}
    .tg-vf-mrow{padding:9px 0;border-top:1px solid var(--line,#ece7dc);font-size:13px}
    .tg-vf-mrow .hd{display:flex;justify-content:space-between;gap:8px;font-weight:700;font-variant-numeric:tabular-nums}
    .tg-vf-efn{color:var(--ink-2,#4a463f);margin:3px 0 5px;font-variant-numeric:tabular-nums}
    .tg-vf-efnb{border:1px solid var(--edge,#c9c2b3);background:#fff;border-radius:4px;padding:3px 9px;font:inherit;font-size:12px;cursor:pointer;min-height:32px;margin-left:4px;color:var(--ink-2,#4a463f)}
    .tg-vf-sub{font-size:11.5px;color:var(--muted);margin-top:4px;line-height:1.45}
    .tg-vf-ath{font-size:12px;margin-top:10px;padding-top:8px;border-top:1px solid var(--line,#ece7dc)}
    .tg-vf-ath ul{margin:4px 0 0;padding-left:18px}.tg-vf-ath li{margin:2px 0}
    .tg-vf-vl>summary{cursor:pointer;font-size:13px;padding:4px 0 8px;list-style:revert}
    .tg-vf-vlist{display:flex;flex-direction:column}
    .tg-vf-vrow{display:grid;grid-template-columns:1fr auto;gap:3px 8px;text-align:left;border:0;border-top:1px solid var(--line,#ece7dc);background:none;padding:8px 4px;font:inherit;font-size:13px;cursor:pointer;color:inherit;min-height:44px}
    .tg-vf-vrow:hover{background:rgba(127,127,127,.07)}
    .tg-vf-vrow small{color:var(--muted);font-variant-numeric:tabular-nums}
    .tg-vf-vrow .tg-vf-st{grid-column:1/-1;justify-self:start;font-size:11px;padding:1px 8px}
    .tg-vf-verk:focus-visible,.tg-vf-vrow:focus-visible,.tg-vf-efnb:focus-visible,.tg-vf-m>summary:focus-visible,.tg-vf-d>summary:focus-visible{outline:2px solid var(--gold-deep,#7a5a12);outline-offset:2px}
    @media(max-width:900px){.tg-vf-grid{grid-template-columns:1fr}.tg-vf-side{order:-1;position:static;max-height:none}}
    @media(max-width:700px){.tg-vf-d>summary,.tg-vf-d [data-tgv-rows]{padding-left:12px}.tg-vf-m>summary{font-size:14px}}
    .tg-fy-wrap{overflow:auto;max-height:620px;position:relative;border:1px solid var(--line,#e6e1d6);border-radius:8px;background:var(--card,#fff)}
    .tg-fy{border-collapse:separate;border-spacing:0;font-size:12.5px;min-width:100%}
    .tg-fy th,.tg-fy td{padding:4px 7px;border-bottom:1px solid var(--line,#ece7dc);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;vertical-align:top;background:var(--card,#fff)}
    .tg-fy th{position:sticky;top:0;z-index:2;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600}
    .tg-fy th:first-child,.tg-fy td:first-child{position:sticky;left:0;z-index:1;text-align:left;white-space:normal;min-width:148px;max-width:190px;box-shadow:1px 0 0 var(--line,#e6e1d6)}
    .tg-fy th:first-child{z-index:3}
    .tg-fy td:first-child small{display:block;font-size:11px;color:var(--muted);line-height:1.3}
    .tg-fy td .f-tv{display:block;font-weight:700}
    .tg-fy td .f-rk{display:block;font-size:11.5px;color:var(--ink-2,#4a463f)}
    .tg-fy td small{font-size:10.5px;color:var(--muted);margin-left:3px}
    .tg-fy td .f-mk{font-style:normal;font-size:10px;margin-right:3px}
    .tg-fy td.f-tomt{color:#8a8576;text-align:center}
    .tg-fy td.f-vantar{background:var(--red-bg,#fdf1ea);color:#8a3a18}
    .tg-fy td.f-drog{background:var(--warn-bg,#fff8e6);color:#5e3f00}
    .tg-fy td.f-sam{background:var(--blue-bg,#eef2f8)}
    .tg-fy td.f-igangi{background:#f0eee9}
    .tg-fy td.f-umfram{box-shadow:inset 0 0 0 2px var(--blue-deep,#465b80)}
    .tg-fy tr.samtals td{font-weight:700;border-bottom:2px solid var(--line,#d8d2c4)}
    .tg-fy td.f-sum,.tg-fy th.f-sum{border-left:2px solid var(--line,#d8d2c4)}
    .tg-fy-lykill{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:11.5px;color:var(--muted);margin:8px 0 0}
    .tg-fy-lykill span{display:inline-flex;align-items:center;gap:5px}
    .tg-fy-lykill i{display:inline-block;width:12px;height:12px;border-radius:3px;border:1px solid var(--line,#d8d2c4)}
    @media(max-width:700px){.tg-fy{font-size:12px}.tg-fy th,.tg-fy td{padding:4px 5px}.tg-fy th:first-child,.tg-fy td:first-child{min-width:100px;max-width:112px}.tg-fy td:first-child small{font-size:10.5px}.tg-fy .tg-vf-verk{font-size:12.5px;line-height:1.25}}
    @media(prefers-reduced-motion:reduce){.tg-dash-bar>div{transition:none}}
    @media(max-width:700px){.tg-dash-n{font-size:26px}.tg-dash-top{gap:14px}.tg-dash-badge{margin-left:0}}
    @media(max-width:900px){.tg-yf-grid{grid-template-columns:1fr}.tg-yf-list{max-height:260px}}
    @media(max-width:700px){.tg-top h1{font-size:24px}.tg-body{padding:10px 10px 14px}.tg-tbl{font-size:12px}.tg-tbl th,.tg-tbl td{padding:4px 5px}.tg-filters select{max-width:100%;flex:1 1 140px}}
  `;

  // `state`/`save`/`bhMe` eru efst í index.html: sameiginlegt global-umfang skriftanna, EKKI endilega á window — lesin með nafni.
  /* global state, save, bhMe */
  const ui = () => { try { return (typeof state !== 'undefined' && state && state.ui) || null; } catch (_) { return null; } };
  const vista = (lykill, gildi) => { try { const u = ui(); if (!u) return; u[lykill] = gildi; if (typeof save === 'function') save(); } catch (_) {} };
  const hverErVid = () => { try { return typeof bhMe === 'function' ? bhMe() : ''; } catch (_) { return ''; } };

  // ---- Vinnufærslur eins og í Tímaveru (18.12.2026) — hrein föll, prófuð í test/timagreining-vinnufaerslur.test.js ----
  // Agnar 18.12.2026 (skjáskot af Vinnufærslum app.timavera.is): „ég vill líka bara sjá hana sirka svona, sem er bara collapsað
  // niður á mánuðu, þá per dag. og ýtt á eitthvað fyrirtækið og séð það svona default tímar per mánuð og efnislista til hliðar
  // sem dekkar þann tíma eða dekkar ekki".
  const MAN = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  const VIKA = ['sun.', 'mán.', 'þri.', 'mið.', 'fim.', 'fös.', 'lau.'];
  const manNafn = m => { const n = MAN[Number(String(m).slice(5, 7)) - 1]; return n ? n.charAt(0).toUpperCase() + n.slice(1) + ' ' + String(m).slice(0, 4) : String(m); };
  const dagTxt = d => { const t = new Date(String(d) + 'T12:00:00Z'); return isNaN(t) ? String(d) : VIKA[t.getUTCDay()] + ' ' + String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.'; };
  // Klukkan úr ISO-tíma Tímaveru (UTC = íslenskur tími) — sneitt úr strengnum, ekki Date, svo tímabelti vafrans skipti engu.
  const hm = s => { const m = String(s || '').match(/T(\d{2}):(\d{2})/); return m ? m[1] + ':' + m[2] : ''; };

  // Færslur (og opnar færslur, „í gangi") → mánuðir → dagar, nýjast efst. Opnar færslur sjást en teljast ekki í klst.
  function hopaFaerslur(rows, opnar) {
    const M = new Map();
    const man = m => { if (!M.has(m)) M.set(m, { m, klst: 0, n: 0, opnar: 0, menn: new Set(), D: new Map() }); return M.get(m); };
    const dag = (o, d) => { if (!o.D.has(d)) o.D.set(d, { d, klst: 0, n: 0, opnar: 0, menn: new Map(), faerslur: [] }); return o.D.get(d); };
    for (const r of rows || []) {
      const d = String(r.date || ''), m = d.slice(0, 7); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      const o = man(m), x = dag(o, d), h = Number(r.hours) || 0;
      o.klst += h; o.n++; o.menn.add(r.employee); x.klst += h; x.n++; x.menn.set(r.employee, (x.menn.get(r.employee) || 0) + h); x.faerslur.push(r);
    }
    for (const r of opnar || []) {
      const d = String(r.date || ''), m = d.slice(0, 7); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      const o = man(m), x = dag(o, d); o.opnar++; x.opnar++; x.faerslur.push(Object.assign({ opin: true }, r));
    }
    return [...M.values()].sort((a, b) => b.m.localeCompare(a.m)).map(o => ({
      manudur: o.m, klst: r1(o.klst), n: o.n, opnar: o.opnar, starfsmenn: o.menn.size,
      dagar: [...o.D.values()].sort((a, b) => b.d.localeCompare(a.d)).map(x => ({
        dagur: x.d, klst: r1(x.klst), n: x.n, opnar: x.opnar, starfsmenn: x.menn.size,
        fravik: [...x.menn.entries()].filter(([, h]) => h > DAGTHAK).map(([e, h]) => ({ starfsmadur: e, klst: r1(h) })),
        faerslur: x.faerslur.slice().sort((a, b) => String(a.inn || '').localeCompare(String(b.inn || '')) || String(a.employee).localeCompare(String(b.employee), 'is')),
      })),
    }));
  }

  // Staða mánaðar fyrir verk: dekkar efnislistinn (drögin) tímana eða ekki? Úrskurðurinn kemur ÓBREYTTUR úr Gangverkinu
  // (/api/verkkaupar?timavera_orukkad=1, _timavera-orukkad.js) — EIN regla; hér er aðeins orðalagið. Tímareitur draga er
  // ekki borinn beint saman við Tímaveru (hann er 0 á reikningsfærðum drögum og uppblásinn á gömlum — sjá _timavera-orukkad.js).
  // urskurdur = úrskurður Gangverksins fyrir VERKIÐ: „thar_athugun" (vantar tíma á drög en rukkað virði nær virði tímanna) → gult, ekki rautt.
  // Einn flokkari fyrir verk-spjaldið OG „Gleymt að rukka?" (18.12.2026): hopur = orukkad | tvisynt | igangi | ok.
  // Rautt („Dekkar ekki") AÐEINS þegar Gangverkið úrskurðar verkið órukkað. Ef verkið er „þarf athugun" eða tímarnir eru innan
  // vikmarka Gangverksins (mest 1 klst eða 2 % af tímum verksins) er mánuðurinn tvísýnn, gulur.
  function stadaManadar(cell, urskurdur) {
    if (!cell) return null;
    const k = n => klst(n) + ' klst';
    const umfram = cell.umfram > 0.05 ? ' · ' + k(cell.umfram) + ' umfram' : '';
    const sub = cell.athugasemd || '';
    if (cell.orukkad > 0.05 && urskurdur === 'thar_athugun') return { cls: 'igangi', hopur: 'tvisynt', txt: '? Þarf athugun — ' + k(cell.orukkad) + ' ekki á efnislista, en rukkað virði verksins nær tímunum', sub };
    if (cell.orukkad > 0.05 && urskurdur && urskurdur !== 'orukkad') return { cls: 'igangi', hopur: 'tvisynt', txt: '? Tvísýnt — ' + k(cell.orukkad) + ' ekki á efnislista, en innan vikmarka verksins', sub };
    if (cell.orukkad > 0.05) return { cls: 'vantar', hopur: 'orukkad', txt: '⚠ Dekkar ekki — ' + k(cell.orukkad) + ' vantar á efnislista', sub };
    if (cell.igangi > 0.05) return { cls: 'igangi', hopur: 'igangi', txt: '◔ Í gangi — ' + k(cell.igangi) + ' ekki á efnislista enn', sub };
    const p = [];
    if (cell.rukkad > 0.05) p.push('rukkað ' + k(cell.rukkad));
    if (cell.samreiknad > 0.05) p.push('samreiknað ' + k(cell.samreiknad));
    if (cell.drog > 0.05) p.push('á efnislista, ósent ' + k(cell.drog));
    return { cls: 'ok', hopur: 'ok', txt: '✓ Dekkar' + (p.length ? ' — ' + p.join(' · ') : '') + umfram, sub };
  }
  // „Gleymt að rukka?" á reglu Gangverksins (18.12.2026). Agnar: „mátt hafa allt svona tvísýnt í sér filter. Sést ekki með hinum
  // filternum. Þarf að ýta sér". Hver liður lendir í EINUM hópi, sama og verk-spjaldið sýnir (stadaManadar):
  //   orukkad — Gangverkið úrskurðar verkið órukkað (aðallistinn; aðeins hann telst í „opin verk")
  //   tvisynt — „þarf athugun", innan vikmarka, EÐA gamla reglan (mánuður án virkra draga) flaggar en Gangverkið telur dekkað
  //   igangi  — núverandi mánuður, ekki á efnislista enn
  // or = /api/verkkaupar?timavera_orukkad=1 · gamlaG = rukkunarGreining().gleymt · gamlaC = .cmp síað með CMP_VIDMID.
  // Lyklar eru þeir sömu og Yfirferðin hefur alltaf notað (ar|g|verk|mán. og ar|c|verk), svo „í lagi" og athugasemdir haldast.
  function flokkaGleymt(or, gamlaG, gamlaC, ar) {
    const ut = [], lyklar = new Set();
    const verkin = (or && Array.isArray(or.verk)) ? or.verk : [];
    const gv = new Map(verkin.map(v => [v.verk, v]));
    const pct = v => (v.virdi && v.virdi.hlutfall != null ? Math.round(v.virdi.hlutfall * 100) + ' %' : null);
    for (const v of verkin) {
      const taxti = Number(v.taxti) || 0, utan = v.flokkur === 'utan_verdskrar';
      for (const m of Object.keys(v.manudir || {}).sort()) {
        const c = v.manudir[m], st = stadaManadar(c, v.urskurdur);
        if (!st || st.hopur === 'ok') continue;
        const h = st.hopur === 'igangi' ? c.igangi : c.orukkad, lykill = ar + '|g|' + v.verk + '|' + m;
        lyklar.add(lykill);
        ut.push({ tegund: 'g', lykill, ws: v.verk, m, klst: r1(h), kr: Math.round(h * taxti), hopur: st.hopur, hvad: st.txt, nanar: st.sub, utan, gamla: false });
      }
      if (v.orukkad > 0.05) {
        const lykill = ar + '|c|' + v.verk; lyklar.add(lykill);
        const hopur = v.urskurdur === 'orukkad' ? 'orukkad' : 'tvisynt';
        const hvad = v.urskurdur === 'orukkad' ? 'Órukkað — ' + klst(v.orukkad) + ' klst hvorki á efnislista né reikningi'
          : v.urskurdur === 'thar_athugun' ? 'Þarf athugun — ' + klst(v.orukkad) + ' klst ekki á efnislista, en rukkað virði verksins er ' + (pct(v) || 'nálægt') + ' af virði unninna tíma'
          : 'Innan vikmarka — ' + klst(v.orukkad) + ' klst af ' + klst(v.klst) + ' ekki á efnislista';
        ut.push({ tegund: 'c', lykill, ws: v.verk, m: null, klst: r1(v.orukkad), kr: Math.round(v.orukkad * taxti), hopur, hvad, nanar: '', utan, gamla: false,
          tv: v.klst, rk: r1((Number(v.rukkad) || 0) + (Number(v.samreiknad) || 0)), dr: Number(v.drog) || 0 });
      }
    }
    for (const x of gamlaG || []) {
      const lykill = ar + '|g|' + x.ws + '|' + x.m; if (lyklar.has(lykill)) continue;
      const v = gv.get(x.ws), c = v && v.manudir ? v.manudir[x.m] : null, st = c ? stadaManadar(c, v.urskurdur) : null;
      const seinna = x.seinna ? ' · rukkað síðar? reikn. ' + String(x.seinna.nr || '') : '';
      ut.push({ tegund: 'g', lykill, ws: x.ws, m: x.m, klst: r1(x.h), kr: Math.round(Number(x.kr) || 0), hopur: 'tvisynt', gamla: true, utan: !!x.utan,
        hvad: 'Gamla reglan: ' + (/sleppt/.test(String(x.hvad)) ? 'drög mánaðarins sleppt' : 'engin drög í mánuðinum') + seinna
          + (st ? ' — Gangverkið: ' + st.txt.replace(/^✓ /, '') : ' — ekki í Gangverkinu'), nanar: (c && c.athugasemd) || '' });
    }
    for (const r of gamlaC || []) {
      const lykill = ar + '|c|' + r.ws; if (lyklar.has(lykill)) continue;
      const v = gv.get(r.ws);
      ut.push({ tegund: 'c', lykill, ws: r.ws, m: null, klst: r1(r.vantar), kr: null, hopur: v && v.urskurdur === 'igangi' ? 'igangi' : 'tvisynt', gamla: true, utan: !!r.utan, tv: r.tv, rk: r.rk, dr: r.dr, nanar: '',
        hvad: 'Gamla reglan: ' + klst(r.vantar) + ' klst í mánuðum án draga — Gangverkið: ' + (v ? (URSK[v.urskurdur] || ['', v.urskurdur])[1].replace(/^[✓⚠?◔] /, '') : 'ekki í Gangverkinu') });
    }
    const rod = { orukkad: 0, tvisynt: 1, igangi: 2 };
    return ut.sort((a, b) => (rod[a.hopur] - rod[b.hopur]) || ((a.tegund === 'c') - (b.tegund === 'c')) || ((b.kr || 0) - (a.kr || 0)) || (b.klst - a.klst));
  }
  const HOPAR = { orukkad: 'Órukkað', tvisynt: 'Tvísýnt', igangi: 'Í gangi' };
  const URSK = { orukkad: ['vantar', '⚠ órukkað'], thar_athugun: ['igangi', '? þarf athugun'], igangi: ['igangi', '◔ í gangi'], i_drogum: ['ok', '✓ í drögum'], allt_rukkad: ['ok', '✓ rukkað'] };
  const DROG_STADA = { invoiced: 'á reikningi', draft: 'drög, ósent', overdue: 'drög, ósent', sent: 'sent', skipped: 'sleppt', void: 'ógilt', merged: 'sameinað' };

  async function saekjaTimaveru(ar) {
    const C = (window.__tvAr2 = window.__tvAr2 || {});
    if (C[ar]) return C[ar];
    const nu = new Date().toISOString(), lok = (ar + 1) + '-01-01T00:00:00.000Z';
    const from = ar + '-01-01T00:00:00.000Z', to = lok < nu ? lok : nu;
    let j;
    try {
      const r = await fetch('/api/timavera-pull?saga=1&from=' + from + '&to=' + encodeURIComponent(to), { cache: 'no-store' });
      if (!r.ok) return null; j = await r.json(); if (!j || !Array.isArray(j.faerslur)) return null;
    } catch (_) { return null; }
    const rows = [], opnar = []; let h = 0;
    for (const f of j.faerslur) {
      const date = String(f.inn || '').slice(0, 10); if (date.slice(0, 4) !== String(ar)) continue;
      const hrs = (Number(f.sek) || 0) / 3600;
      if (!(hrs > 0)) { if (!f.ut) opnar.push({ date, employee: f.starfsmadur || '—', verk: f.verk || '', inn: hm(f.inn), ut: '', hours: 0 }); continue; }
      rows.push({ date, employee: f.starfsmadur || '—', verk: f.verk || '', hours: hrs, inn: hm(f.inn), ut: hm(f.ut) }); h += hrs;
    }
    rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return (C[ar] = { rows, opnar, hours: r1(h), n: rows.length });
  }
  // Gangverkið (staða per verk og mánuð) + Master (drögin/efnislistarnir per mánuð og reikningar) — sótt í bakgrunni, einu sinni á ár.
  function saekjaGang(ar) {
    const C = (window.__tgGang = window.__tgGang || {});
    if (C[ar]) return C[ar];
    const naa = q => fetch('/api/verkkaupar?' + q + '=1&ar=' + ar, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    return (C[ar] = Promise.all([naa('timavera_orukkad'), naa('timavera_master')]).then(([or, ma]) => {
      if (!or && !ma) { delete C[ar]; return null; }
      return { or: or && Array.isArray(or.verk) ? or : null, ma: ma && Array.isArray(ma.verk) ? ma : null };
    }));
  }
  async function saekjaRukkad(ar) {
    const C = (window.__tvRukkadAr = window.__tvRukkadAr || {});
    if (C[ar] !== undefined) return C[ar];
    try { const r = await fetch('/api/verkkaupar?rukkad_timar=1&ar=' + ar, { cache: 'no-store' }); C[ar] = r.ok ? await r.json() : null; }
    catch (_) { C[ar] = null; }
    return C[ar];
  }
  async function saekjaMeta(ar) {
    try {
      const r = await fetch('/api/timagreining-meta?ar=' + ar, { cache: 'no-store' });
      if (!r.ok) return [];
      const j = await r.json(); return Array.isArray(j.rows) ? j.rows : [];
    } catch (_) { return []; }
  }

  // Rukkað vs Tímavera: (verkstaður, mánuður) með unna tíma en engin drög → „Gleymt að rukka?"; per verkstað samanburður.
  // Aðeins tímavinna (líka utan verðskrár, á sjálfgefnum taxta); föst verk, veikindi, yfirbygging og Slökkvitæki-vinna undanskilin.
  function rukkunarGreining(rows, j, fl, TF) {
    const inv = j.invoiced || {}, drf = j.drafted || {}, rate = j.rateByWs || {}, alias = j.aliasMap || {};
    const dM = {}; for (const w in (j.draftMonths || {})) dM[w] = new Set(j.draftMonths[w]);
    const skipM = {}; for (const w in (j.skipMonths || {})) skipM[w] = new Set(j.skipMonths[w]);
    const rof = ws => Number(rate[ws]) || TF.SJALFGEFINN_TAXTI;
    const tvWsM = {}, tvWs = {}, utan = new Set();
    for (const x of rows) {
      const f = fl(x.verk); if (TF.TIMAVINNA.indexOf(f) < 0) continue;
      const ws = alias[x.verk] || x.verk || '(ekkert verk)';
      if (f === 'utan_verdskrar') utan.add(ws);
      const m = (x.date || '').slice(0, 7); if (!/^\d{4}-\d{2}$/.test(m)) continue;
      tvWsM[ws + '|' + m] = (tvWsM[ws + '|' + m] || 0) + x.hours; tvWs[ws] = (tvWs[ws] || 0) + x.hours;
    }
    const gleymt = [];
    for (const k in tvWsM) {
      const i = k.lastIndexOf('|'), ws = k.slice(0, i), m = k.slice(i + 1), h = tvWsM[k];
      if (h < 2 || (dM[ws] && dM[ws].has(m))) continue;
      // rukkað SÍÐAR á Payday-reikningi á þennan verkstað? (drög sleppt en rukkað sér)
      const seinna = ((j.invoicesByWs || {})[ws] || []).find(v => String(v.dags || '') >= m + '-01') || null;
      gleymt.push({ ws, m, h: r1(h), kr: Math.round(h * rof(ws)), seinna, utan: utan.has(ws), hvad: (skipM[ws] && skipM[ws].has(m)) ? 'drög sleppt (skipped)' : 'engin drög gerð' });
    }
    gleymt.sort((a, b) => (!!a.seinna - !!b.seinna) || (b.kr - a.kr));
    const allWs = new Set([...Object.keys(tvWs), ...[...Object.keys(inv), ...Object.keys(drf)].filter(w => TF.TIMAVINNA.indexOf(fl(w)) >= 0)]);
    const cmp = [...allWs].map(ws => {
      let v = 0;
      for (const k in tvWsM) { const i = k.lastIndexOf('|'); if (k.slice(0, i) !== ws) continue; const m = k.slice(i + 1); if (!(dM[ws] && dM[ws].has(m))) v += tvWsM[k]; }
      return { ws, tv: r1(tvWs[ws] || 0), rk: r1(inv[ws] || 0), dr: r1(drf[ws] || 0), vantar: r1(v), utan: utan.has(ws) };
    }).filter(r => r.tv > 0 || r.rk > 0 || r.dr > 0).sort((a, b) => b.vantar - a.vantar);
    return { gleymt, opin: gleymt.filter(x => !x.seinna), cmp };
  }

  function fravik(fr) {
    const pd = new Map();
    for (const r of fr) { const k = r.employee + '|' + r.date; const o = pd.get(k) || { employee: r.employee, date: r.date, hours: 0, verk: new Set() }; o.hours += r.hours; o.verk.add(r.verk); pd.set(k, o); }
    return [...pd.values()].filter(o => o.hours > DAGTHAK).sort((a, b) => b.hours - a.hours);
  }

  // ===== Fyrirtæki × mánuðir (18.12.2026, Agnar: „raða 2026 fyrirtækjunum upp … fyrirtækin í row. Tímavera per mánuð og rukkaðir tímar
  // per mánuð … til að finna misræmið“). Hrein föll: tölurnar eru þær sömu og í Gangverkinu (/api/verkkaupar?timavera_orukkad=1) —
  // mánaðarreitur: klst (Tímavera), rukkad, samreiknad (rukkað með öðrum mánuði), drog (á efnislista, ósent), igangi, orukkad, umfram
  // (rukkað meira en Tímavera sýnir). Ekkert er reiknað upp á nýtt hér og ekkert skrifað. Frávik = órukkað, drög ósend eða rukkað umfram.
  const FY_MAN = ['jan', 'feb', 'mar', 'apr', 'maí', 'jún', 'júl', 'ágú', 'sep', 'okt', 'nóv', 'des'];
  const FY_HAMIR = ['bad', 'tv', 'rk', 'frav'];
  const FY_M = 0.05;
  function fylkiReitur(c) {
    if (!c) return null;
    const n = x => Number(x) || 0;
    const f = { tv: n(c.klst), rk: n(c.rukkad), sam: n(c.samreiknad), dr: n(c.drog), ig: n(c.igangi), ork: n(c.orukkad), umf: n(c.umfram), cls: '', mk: '' };
    if (f.ork > FY_M) { f.cls = 'f-vantar'; f.mk = '⚠'; }
    else if (f.dr > FY_M) { f.cls = 'f-drog'; f.mk = '✎'; }
    else if (f.umf > FY_M) { f.cls = 'f-umfram'; f.mk = '＋'; }
    else if (f.ig > FY_M) { f.cls = 'f-igangi'; f.mk = '◔'; }
    else if (f.sam > FY_M) { f.cls = 'f-sam'; f.mk = '↔'; }
    f.frav = f.cls === 'f-vantar' || f.cls === 'f-drog' || f.cls === 'f-umfram';
    const p = ['Tímavera ' + klst(f.tv) + ' klst', 'rukkað ' + klst(f.rk)];
    if (f.sam > FY_M) p.push('samreiknað ' + klst(f.sam) + ' (rukkað með öðrum mánuði)');
    if (f.dr > FY_M) p.push('drög ' + klst(f.dr) + ' (á efnislista, ósent)');
    if (f.ig > FY_M) p.push('í gangi ' + klst(f.ig));
    if (f.ork > FY_M) p.push('órukkað ' + klst(f.ork));
    if (f.umf > FY_M) p.push('rukkað umfram Tímaveru ' + klst(f.umf));
    f.titill = p.join(' · ') + (c.athugasemd ? ' — ' + c.athugasemd : '');
    return f;
  }
  function fylkiRodir(or) {
    const mans = Array.isArray(or && or.manudir) ? or.manudir.slice() : [];
    const rodir = ((or && or.verk) || []).map(v => {
      const cells = {}; let frav = false, ork = 0;
      for (const m of mans) { const f = fylkiReitur(v.manudir && v.manudir[m]); if (f) { cells[m] = f; if (f.frav) frav = true; ork += f.ork; } }
      if (v.urskurdur === 'orukkad' || v.urskurdur === 'thar_athugun') frav = true;
      return { verk: v.verk || '(ekkert verk)', kunni: v.kunni || '', urskurdur: v.urskurdur || '', tv: Number(v.klst) || 0, rk: Number(v.rukkad) || 0, sam: Number(v.samreiknad) || 0, ork: Math.max(Number(v.orukkad) || 0, ork), frav, cells };
    });
    rodir.sort((a, b) => b.ork - a.ork || (b.frav - a.frav) || b.tv - a.tv);
    return { mans, rodir };
  }
  function fylkiHtml(or, o) {
    o = o || {};
    const hamur = FY_HAMIR.indexOf(o.hamur) >= 0 ? o.hamur : 'bad';
    const { mans, rodir } = fylkiRodir(or);
    const fravN = rodir.filter(r => r.frav).length;
    const sjaRodir = o.frav ? rodir.filter(r => r.frav) : rodir;
    const reitur = (f, sum) => {
      if (!f) return '<td class="f-tomt">·</td>';
      const tv = klst(f.tv), rk = klst(f.rk) + (f.sam > FY_M ? '<small>+' + klst(f.sam) + '</small>' : '');
      const cls = (hamur === 'frav' && !f.frav ? '' : f.cls) + (sum ? ' f-sum' : '');
      let inn;
      if (hamur === 'tv') inn = tv;
      else if (hamur === 'rk') inn = rk;
      else if (hamur === 'frav') inn = f.ork > FY_M ? '−' + klst(f.ork) : f.dr > FY_M ? 'drög ' + klst(f.dr) : f.umf > FY_M ? '+' + klst(f.umf) : '·';
      else inn = '<span class="f-tv">' + tv + '</span><span class="f-rk">' + rk + '</span>';
      const mk = f.mk && hamur !== 'frav' && !sum ? '<i class="f-mk" aria-hidden="true">' + f.mk + '</i>' : '';
      return '<td class="' + cls.trim() + '"' + (f.titill ? ' title="' + esc(f.titill) + '"' : '') + '>' + mk + inn + '</td>';
    };
    const lagt = rs => {   // samtölur í sama sniði og reitur
      const t = { tv: 0, rk: 0, sam: 0, dr: 0, ig: 0, ork: 0, umf: 0, cls: '', mk: '', frav: true, titill: '' };
      for (const r of rs) for (const k of ['tv', 'rk', 'sam', 'dr', 'ig', 'ork', 'umf']) t[k] += r[k];
      return t;
    };
    const mHaus = mans.map(m => '<th title="' + esc(m) + '">' + FY_MAN[Number(String(m).slice(5, 7)) - 1] + '</th>').join('');
    const tot = mans.map(m => lagt(sjaRodir.map(r => r.cells[m]).filter(Boolean)));
    const allt = lagt(tot);
    const samtals = '<tr class="samtals"><td>Samtals' + (o.frav ? ' (síað)' : '') + '</td>' + tot.map(f => reitur(f)).join('') + reitur(allt, true) + '</tr>';
    const lina = r => {
      const heild = lagt(Object.keys(r.cells).map(m => r.cells[m]));   // sama summa og í reitunum, svo línan og samtalan stemmi
      const u = URSK[r.urskurdur];
      return '<tr><td><button type="button" class="tg-vf-verk" data-tgv-verk="' + esc(r.verk) + '" title="Sjá færslur ' + esc(r.verk) + ' í Vinnufærslum">' + esc(r.verk) + '</button>'
        + '<small>' + esc(r.kunni || '—') + (u && r.frav ? ' · ' + esc(u[1]) : '') + '</small></td>'
        + mans.map(m => reitur(r.cells[m])).join('') + reitur(heild, true) + '</tr>';
    };
    const html = '<div class="tg-fy-wrap" tabindex="0" role="region" aria-label="Tímavera og rukkaðir tímar per verkstað og mánuð"><table class="tg-fy"><thead><tr><th>Fyrirtæki / verkstaður</th>' + mHaus + '<th class="f-sum">Allt árið</th></tr></thead><tbody>'
      + samtals + sjaRodir.map(lina).join('') + '</tbody></table></div>';
    return { html, n: sjaRodir.length, alls: rodir.length, fravN };
  }

  // Hrá Tímavera-gögn (19.12.2026, Agnar: „tengdu hráa tímaveru linkinn inn á Tímagreiningu“). Síðan timavera-gogn.html er hub-flipinn
  // „timaveragogn“; hún les val úr slóðinni (t, fra, til, vk) og slóðin vinnur gegn vistuðu vali. Hrein fyrirspurn, prófuð í test/timagreining-hra-hlekkur.test.js.
  // verk = heiti eins og Tímavera skráir þau (r.verk), ekki samræmda heitið — síðan ber saman við hráu heitin.
  function hraSlod(ar, nuAr, verk) {
    const q = [];
    if (Number(ar) === Number(nuAr)) q.push('t=arid');
    else q.push('t=val', 'fra=' + ar + '-01-01', 'til=' + ar + '-12-31');
    const vk = [...new Set((verk || []).filter(v => typeof v === 'string' && v && v !== '(ekkert verk)'))].map(v => v.replace(/\|/g, ' '));
    if (vk.length) q.push('vk=' + vk.map(encodeURIComponent).join('%7C'));
    return q.join('&');
  }
  function opnaHra(slod) {
    try {
      const u = ui(); if (!u) return false;
      window.__tvgSlod = slod || '';              // renderTimaveraGogn (index.html) les hana einu sinni
      u.activeTab = 'timaveragogn';
      if (typeof save === 'function') save();
      if (typeof window.render === 'function') window.render();
      return true;
    } catch (_) { return false; }
  }

  function panel(nr, titill, undir, efni, cls) {
    return '<section class="boss-panel tg-panel' + (cls ? ' ' + cls : '') + '"><div class="boss-panel-head"><span class="boss-plate">' + nr + '</span><h2 class="tg-h">' + titill + (undir ? '<small>' + undir + '</small>' : '') + '</h2></div><div class="tg-body">' + efni + '</div></section>';
  }
  const kpi = (cls, l, v, sub) => '<div class="boss-kpi ' + cls + '"><div class="k-label">' + esc(l) + '</div><div class="k-num">' + v + '</div><div class="k-sub">' + sub + '</div></div>';
  const CMP_VIDMID = (r) => r.vantar > Math.max(8, r.tv * 0.05);

  async function render(el) {
    if (!document.getElementById('tg-css')) { const s = document.createElement('style'); s.id = 'tg-css'; s.textContent = CSS; document.head.appendChild(s); }
    const TF = window.BhTimaFlokkar;
    if (!TF) { el.innerHTML = '<div style="padding:24px;color:var(--muted)">Flokkunin hleðst ekki (js/tima-flokkar.js). Endurhlaðið síðuna.</div>'; return; }
    const nuAr = new Date().getFullYear();
    const u = ui() || {};
    let ar = Number(u.timagreining_ar) || nuAr; if (ar > nuAr || ar < nuAr - 2) ar = nuAr;
    const arVal = '<select data-tg-ar aria-label="Ár">' + [nuAr, nuAr - 1, nuAr - 2].map(y => '<option value="' + y + '"' + (y === ar ? ' selected' : '') + '>' + y + '</option>').join('') + '</select>';
    el.innerHTML = '<div class="tg-wrap"><div class="tg-top"><h1 class="boss-h1">Tímagreining ' + ar + '</h1>' + arVal
      + '<button type="button" class="tg-btn tg-hra" data-tg-hra title="Allar færslur ársins úr Tímaveru, hráar: stimplanir, breytingasaga og athugasemdir">🗃 Hrá Tímavera-gögn</button></div>'
      + '<div class="tg-sub">Öll Tímavera ársins — allir starfsmenn, öll verk — flokkuð og borin saman við það sem var rukkað. Tímar einstaks greiðanda: Viðskiptavinir → greiðandi → Tímar.</div>'
      + '<div id="tg-efni"><div class="tg-muted">Sæki alla Tímaveru ' + ar + ', rukkaða tíma og yfirferð…</div></div></div>';
    el.querySelector('[data-tg-ar]').addEventListener('change', e => { vista('timagreining_ar', Number(e.target.value) || nuAr); render(el); });
    el.querySelector('[data-tg-hra]').addEventListener('click', () => opnaHra(hraSlod(ar, nuAr, [])));
    const box = el.querySelector('#tg-efni');
    const [data, rk, metaRows] = await Promise.all([saekjaTimaveru(ar), saekjaRukkad(ar), saekjaMeta(ar)]);
    if (!box.isConnected) return;
    if (!data) { box.innerHTML = '<div class="tg-muted">Náði ekki í lifandi Tímaveru. Hún er læst við Admin-innskráningu — skráðu þig inn sem stjórnandi og reyndu aftur.</div>'; return; }
    const known = new Set(rk ? rk.knownWs || [] : []), aliasMap = rk ? rk.aliasMap || {} : {};
    const flCache = new Map();
    const fl = v => { if (!flCache.has(v)) flCache.set(v, TF.flokka(v, { known, aliasMap })); return flCache.get(v); };
    const rows = data.rows.map(r => Object.assign({}, r, { flokkur: fl(r.verk) }));
    const G = rk ? rukkunarGreining(rows, rk, fl, TF) : null;

    // ---- Yfirferð: metaMap (Supabase, timagreining_meta) + sameinaður listi úr „Gleymt" og „Rukkað vs Tímavera" ----
    const metaMap = new Map(metaRows.map(r => [r.lykill, r]));
    const metaOf = lykill => metaMap.get(lykill) || { stada: 'i_vinnslu', nota: '', by: null, at: null };
    let gang;   // Gangverkið + Master: undefined = sæki, null = náðist ekki
    // 18.12.2026: listinn kemur úr Gangverkinu (flokkaGleymt). null = enn að sækja, false = náðist ekki — ALDREI fallið aftur á gömlu regluna.
    function byggjaYfirferd() {
      if (gang === undefined) return null;
      if (!gang || !gang.or) return false;
      return flokkaGleymt(gang.or, G ? G.gleymt : [], G ? G.cmp.filter(CMP_VIDMID) : [], ar).map(it => {
        const mt = metaOf(it.lykill);
        return Object.assign(it, { titill: it.ws + ' · ' + (it.m ? manTxt(it.m) : 'allt árið (samtals)'), stada: mt.stada, nota: mt.nota || '', by: mt.by, at: mt.at });
      });
    }
    async function setMeta(lykill, patch) {
      const cur = metaOf(lykill);
      metaMap.set(lykill, Object.assign({}, cur, patch, { lykill }));
      renderAlt();
      try {
        const n = metaOf(lykill);
        const r = await fetch('/api/timagreining-meta', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ lykill, ar, stada: n.stada, nota: n.nota, by: hverErVid() }) });
        if (r.ok) { const j = await r.json(); if (j && j.meta) { metaMap.set(lykill, j.meta); renderAlt(); } }
      } catch (_) { /* vistað staðbundið þótt netið klikki — sést aftur eftir endurhleðslu ef það tókst ekki */ }
    }

    // ---- Síur (gilda um flísar, nýtingu, mánuði, færslur og frávik) ----
    const verkList = [...new Set(rows.map(r => r.verk).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'is'));
    const empList = [...new Set(rows.map(r => r.employee).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'is'));
    const monthList = [...new Set(rows.map(r => (r.date || '').slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();
    const flN = {}; for (const r of rows) flN[r.flokkur] = (flN[r.flokkur] || 0) + 1;
    const sia = '<div class="tg-filters"><b>Síur</b>'
      + '<select data-tg="verk" aria-label="Verk eða flokkur"><option value="all">Öll verk (' + verkList.length + ')</option>'
        + '<option value="r:reikn">Reikningshæft (tímavinna + föst verk)</option>'
        + '<optgroup label="Flokkar">' + TF.ROD.filter(k => flN[k]).map(k => '<option value="f:' + k + '">' + esc(TF.HEITI[k]) + '</option>').join('') + '</optgroup>'
        + '<optgroup label="Verk">' + verkList.map(v => '<option value="v:' + esc(v) + '">' + esc(v) + '</option>').join('') + '</optgroup></select>'
      + '<select data-tg="emp" aria-label="Starfsmaður"><option value="all">Allir starfsmenn (' + empList.length + ')</option>' + empList.map(e => '<option value="' + esc(e) + '">' + esc(e) + '</option>').join('') + '</select>'
      + '<select data-tg="month" aria-label="Mánuður"><option value="all">Allir mánuðir</option>' + monthList.map(m => '<option value="' + m + '">' + manTxt(m) + '</option>').join('') + '</select>'
      + '<button type="button" class="tg-btn" data-tg-hreinsa>Hreinsa</button><span class="tg-muted" data-tg-siad style="margin:0"></span></div>';

    // 18.12.2026: hráa færslutaflan (100 raðir í einni bunu) vék fyrir „Vinnufærslum" efst — mánuður → dagur → færslur, eins og Tímavera.
    // 18.12.2026: „Fyrirtæki × mánuðir“ efst (Agnar bað um það; það sat ~4.000 px niðri á síma) — fyrirtæki í línum, mánuðir í dálkum.
    box.innerHTML = '<div data-tg-dash></div>' + '<div data-tg-fylki></div>' + sia + '<div data-tg-vinna></div>' + '<div data-tg-kpis></div>'
      + '<div data-tg-yfirlit id="tg-yfirferd-anchor"></div>'
      + '<div data-tg-nyting></div>'
      + '<div data-tg-cmp></div>'
      + panel('06', 'Dagafrávik', 'síurnar gilda', '<details class="tg-det"><summary>Sýna daga yfir ' + DAGTHAK + ' klst á mann</summary><div data-tg-fravik></div></details>');

    const fyrri = u.timagreining_sia || {};
    const gilt = (v, leyfd) => (v && leyfd.indexOf(v) >= 0 ? v : 'all');
    let fVerk = gilt(fyrri.verk, ['r:reikn', ...TF.ROD.map(k => 'f:' + k), ...verkList.map(v => 'v:' + v)]);
    let fEmp = gilt(fyrri.emp, empList), fMon = gilt(fyrri.man, monthList);
    const selV = box.querySelector('[data-tg="verk"]'), selE = box.querySelector('[data-tg="emp"]'), selM = box.querySelector('[data-tg="month"]');
    selV.value = fVerk; selE.value = fEmp; selM.value = fMon;
    const dashEl = box.querySelector('[data-tg-dash]'), kpiEl = box.querySelector('[data-tg-kpis]'), yfirlitEl = box.querySelector('[data-tg-yfirlit]'), nyEl = box.querySelector('[data-tg-nyting]'), cmpEl = box.querySelector('[data-tg-cmp]');
    const fylkiEl = box.querySelector('[data-tg-fylki]');
    const fravikEl = box.querySelector('[data-tg-fravik]'), siadEl = box.querySelector('[data-tg-siad]'), vinnaEl = box.querySelector('[data-tg-vinna]');
    const flDalkar = TF.ROD.filter(k => flN[k]);
    const GSTATE = { opinLen: null, klst: 0, kr: 0 };   // null = sæki, -1 = náðist ekki

    // ===== 🎯 Staða ársins — samantektarborð efst, óháð síunum (13.12.2026, kvöld #2) =====
    const SALL = TF.samantekt(rows, { known, aliasMap });   // allt árið, aldrei síað — dashboard sýnir heildarmyndina
    const DASH_SEGS = [
      { k: 'timavinna', l: 'Tímavinna', c: '#2f7a4a' }, { k: 'utan_verdskrar', l: 'Tímav. utan verðskrár', c: '#7fbd92' },
      { k: 'fastur', l: 'Föst verk', c: '#465b80' }, { k: 'veikindi', l: 'Veikindi', c: '#b5522a' },
      { k: 'yfirbygging', l: 'Yfirbygging', c: '#b47f1e' }, { k: 'slokkvitaeki', l: 'Fyrir Slökkvitæki ehf', c: '#8a8f98' },
    ];
    function renderDashboard() {
      const H = SALL.heild, F = H.flokkar, alls = H.klst || 0;
      const pctOf = k => alls > 0 ? Math.round((F[k] || 0) / alls * 100) : 0;
      const barHtml = DASH_SEGS.filter(s => F[s.k] > 0).map(s => '<div style="flex:' + F[s.k] + ' 0 0;background:' + s.c + '" title="' + esc(s.l) + ' — ' + klst(F[s.k]) + ' klst (' + pctOf(s.k) + ' %)"></div>').join('');
      const legend = DASH_SEGS.filter(s => F[s.k] > 0).map(s => '<span><i style="background:' + s.c + '"></i>' + esc(s.l) + ' · ' + klst(F[s.k]) + ' klst (' + pctOf(s.k) + ' %)</span>').join('');

      // Opin verk = ÓRUKKAÐ samkvæmt Gangverkinu (18.12.2026), grúppað eftir verkstað, ekki merkt í lagi. Tvísýnt og Í gangi
      // teljast EKKI með — þau sjást aðeins þegar ýtt er á þeirra hnapp. c-liðurinn er ársheild sama verks og g-liðirnir: tvítelja ekki.
      const YF = byggjaYfirferd();
      const hlada = YF === null, villa = YF === false, L = YF || [];
      const opin = L.filter(it => it.hopur === 'orukkad' && it.stada !== 'i_lagi');
      const cByWs = new Map(opin.filter(it => it.tegund === 'c').map(it => [it.ws, it]));
      const gByWs = new Map();
      for (const it of opin) { if (it.tegund !== 'g') continue; const o = gByWs.get(it.ws) || { klst: 0, kr: 0, lykill: it.lykill }; o.klst += it.klst; o.kr += (it.kr || 0); gByWs.set(it.ws, o); }
      const byWs = new Map();
      for (const [ws, c] of cByWs) byWs.set(ws, { ws, klst: c.klst, kr: (gByWs.get(ws) || {}).kr || c.kr || 0, lykill: c.lykill });
      for (const [ws, g] of gByWs) if (!byWs.has(ws)) byWs.set(ws, { ws, klst: g.klst, kr: g.kr, lykill: g.lykill });
      const opnirWs = [...byWs.values()].sort((a, b) => b.klst - a.klst);
      const samtalsKr = opnirWs.reduce((a, x) => a + x.kr, 0);
      const hopVerk = h => { const ws = new Set(), o = { n: 0, klst: 0 }; for (const it of L) if (it.hopur === h && it.tegund === 'g') { ws.add(it.ws); o.klst += it.klst; } o.n = ws.size; o.klst = r1(o.klst); return o; };
      const TV = hopVerk('tvisynt'), IG = hopVerk('igangi');
      const hopTakki = (h, o) => o.n ? '<button type="button" class="tg-yf-chip tg-dash-hop" data-tgd-hop="' + h + '" title="Opna í Yfirferð hér fyrir neðan — sést ekki með órukkuðu">' + HOPAR[h] + ' (' + o.n + ' verk · ' + klst(o.klst) + ' klst) →</button>' : '';
      const stada = hlada ? '<div class="tg-dash-badge">Sæki Gangverkið…</div>'
        : villa ? '<div class="tg-dash-badge warn" title="/api/verkkaupar?timavera_orukkad=1 svaraði ekki.">Gangverkið náðist ekki</div>'
        : opnirWs.length
          ? '<div class="tg-dash-badge warn" title="Verk sem Gangverkið úrskurðar órukkuð og eru ekki merkt í lagi — sjá „Þarf athygli" hér fyrir neðan.">⚠ ' + opnirWs.length + ' verk órukkuð</div>'
          : '<div class="tg-dash-badge ok" title="Gangverkið finnur engin órukkuð verk. Tvísýnt og Í gangi eru sér — ýttu á hnappana til að sjá þau.">✓ Ekkert órukkað</div>';
      const opinN = hlada ? '…' : villa ? '—' : String(opnirWs.length);
      dashEl.innerHTML = '<section class="boss-panel tg-panel tg-dash"><div class="tg-body">'
        + '<div class="tg-h" style="margin-bottom:10px">Staða ársins ' + ar + '<span class="tg-dash-tag" title="Þetta svæði sýnir alltaf allt árið, óháð síunum hér fyrir neðan.">Árið í heild · ósíað</span></div>'
        + '<div class="tg-dash-top">'
        + '<div class="tg-dash-hero"><div class="tg-dash-n">' + klst(alls) + '</div><div class="tg-dash-l">klst skráð í ár</div></div>'
        + '<div class="tg-dash-hero' + (H.reikningshaeft_pct < VIDMID_REIKNINGSHAEFT ? ' warn' : ' ok') + '"><div class="tg-dash-n">' + H.reikningshaeft_pct + ' %</div><div class="tg-dash-l">reikningshæft</div></div>'
        + '<div class="tg-dash-hero' + (hlada || villa ? '' : opnirWs.length ? ' warn' : ' ok') + '" title="Órukkuð verk samkvæmt Gangverkinu. Tvísýnt og Í gangi teljast ekki með."><div class="tg-dash-n">' + opinN + '</div><div class="tg-dash-l">opin verk' + (opnirWs.length ? ' · ' + klst(opnirWs.reduce((a, x) => a + x.klst, 0)) + ' klst' : '') + '</div></div>'
        + stada + '</div>'
        + '<div class="tg-dash-bar">' + barHtml + '</div>'
        + '<div class="tg-dash-legend">' + legend + '</div>'
        + (hlada ? '<div class="tg-muted">Sæki úrskurð Gangverksins…</div>'
          : villa ? '<div class="tg-muted">Úrskurður Gangverksins náðist ekki — opin verk eru ekki talin. Endurhlaðið síðuna.</div>'
          : opnirWs.length ? '<div class="tg-dash-opin"><b>Þarf athygli:</b>' + opnirWs.map(o => '<button type="button" class="tg-yf-chip" data-tgd-goto="' + esc(o.lykill) + '" title="Opna í Yfirferð hér fyrir neðan">' + esc(o.ws) + ' · ' + klst(o.klst) + ' klst' + (o.kr ? ' · ≈ ' + kr(o.kr) + ' kr' : '') + ' →</button>').join('') + (samtalsKr ? '<span class="tg-muted">≈ ' + kr(samtalsKr) + ' kr samtals</span>' : '') + '</div>'
          : '<div class="tg-ok">✓ Ekkert órukkað samkvæmt Gangverkinu — allt ýmist á reikningi, í drögum eða merkt í lagi.</div>')
        + (TV.n || IG.n ? '<div class="tg-dash-opin tg-dash-hopar"><span class="tg-muted">Sér, ýttu til að sjá:</span>' + hopTakki('tvisynt', TV) + hopTakki('igangi', IG) + '</div>' : '')
        + '</div></section>';
      if (!dashEl.__tgd) {
        dashEl.__tgd = true;
        dashEl.addEventListener('click', e => {
          const h = e.target.closest('[data-tgd-hop]'), b = e.target.closest('[data-tgd-goto]'); if (!b && !h) return;
          if (h) { yfSia = h.dataset.tgdHop === 'igangi' ? 'ig' : 'tv'; gSia = yfSia; yfVal = null; } else { yfVal = b.dataset.tgdGoto; yfSia = 'ov'; }
          renderYfirlit();
          const anchor = document.getElementById('tg-yfirferd-anchor'); if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    }

    // ===== Panill 01 (Gleymt) + 02 (Yfirferð) — meta-háð, óháð síunum =====
    let yfVal = null, yfSia = 'ov';   // ov = í vinnslu, lg = í lagi, allt (öll ÓRUKKUÐ) · tv = tvísýnt · ig = í gangi — tv/ig sjást AÐEINS sér
    let gSia = 'ov';                   // panill 01: ov = órukkað · tv = tvísýnt · ig = í gangi. Hvorugt vistað.
    const badge = st => st === 'i_lagi' ? '<span class="tg-status tg-status-lagi" title="Staðfest í lagi — skýring liggur fyrir eða rukkað með öðrum hætti. Tekið úr „opið"-tölunni en sést áfram hér.">✓ í lagi</span>' : '<span class="tg-status tg-status-ov" title="Óstaðfest frávik — bíður yfirferðar.">í vinnslu</span>';
    const toggleBtn = (it, cls) => '<button type="button" class="' + (cls || 'tg-btn') + '" data-tgm-toggle="' + esc(it.lykill) + '" data-tgm-stada="' + (it.stada === 'i_lagi' ? 'i_vinnslu' : 'i_lagi') + '">'
      + (it.stada === 'i_lagi' ? '↺ Aftur í vinnslu' : '✓ Merkja í lagi') + '</button>';
    const HOP_SIA = { tv: 'tvisynt', ig: 'igangi' };

    function renderYfirlit() {
      const YF = byggjaYfirferd();
      if (!YF) {
        GSTATE.opinLen = YF === null ? null : -1; GSTATE.klst = 0; GSTATE.kr = 0;
        const t = YF === null ? '<div class="tg-muted">Sæki úrskurð Gangverksins…</div>' : '<div class="tg-muted">Úrskurður Gangverksins náðist ekki (/api/verkkaupar?timavera_orukkad=1). Ekkert er sýnt frekar en að sýna gömlu regluna — endurhlaðið síðuna.</div>';
        yfirlitEl.innerHTML = panel('01', 'Gleymt að rukka?', '', t) + panel('02', 'Yfirferð — fletta milli frávika', '', t, 'tg-panel-primary');
        return;
      }
      const meginn = YF.filter(it => it.hopur === 'orukkad');
      const opin = meginn.filter(it => it.tegund === 'g' && it.stada !== 'i_lagi');
      GSTATE.opinLen = opin.length; GSTATE.klst = r1(opin.reduce((a, x) => a + x.klst, 0)); GSTATE.kr = opin.reduce((a, x) => a + (x.kr || 0), 0);
      const lagiN = meginn.filter(it => it.stada === 'i_lagi').length;
      const hopN = h => YF.filter(it => it.hopur === h).length;
      const gN = h => YF.filter(it => it.hopur === h && it.tegund === 'g').length;

      // -- Panill 01: Gleymt að rukka? — Gangverkið ræður; tvísýnt og í gangi aðeins þegar ýtt er á þeirra hnapp --
      const gHop = gSia === 'ov' ? 'orukkad' : HOP_SIA[gSia];
      const gItems = YF.filter(it => it.tegund === 'g' && it.hopur === gHop);
      const gChip = (val, l, n, cls) => '<button type="button" class="tg-yf-chip' + (cls ? ' ' + cls : '') + (gSia === val ? ' on' : '') + '" data-tgg-sia="' + val + '">' + l + ' (' + n + ')</button>';
      const tom = { orukkad: '✓ Ekkert órukkað — Gangverkið finnur enga mánuði þar sem tímar eru hvorki á efnislista né reikningi.', tvisynt: '✓ Ekkert tvísýnt.', igangi: '✓ Ekkert í gangi.' };
      const gHtml = '<div class="tg-muted">Sama regla og verk-spjaldið í Vinnufærslum (Gangverkið): mánuður er <b>órukkaður</b> þegar tímarnir eru hvorki á efnislista (drögum) né reikningi. <b>Tvísýnt</b> = vantar á efnislista en rukkað virði verksins nær tímunum („þarf athugun"), innan vikmarka verksins (mest 1 klst eða 2 % af tímum þess), eða gamla reglan (mánuður án draga) flaggar en Gangverkið telur mánuðinn dekkaðan. <b>Í gangi</b> = núverandi mánuður. ≈ Virði = tímar × taxti verksins (án vsk). „Merkja í lagi" tekur röðina úr tölunni en hún sést áfram.</div>'
        + '<div class="tg-yf-chips">' + gChip('ov', 'Órukkað', gN('orukkad')) + gChip('tv', 'Tvísýnt', gN('tvisynt'), 'tv') + gChip('ig', 'Í gangi', gN('igangi'), 'tv') + '</div>'
        + (gItems.length ? '<div class="tg-scroll"><table class="tg-tbl"><thead><tr><th>Verkstaður</th><th>Mánuður</th><th class="n">Klst</th><th class="n">≈ Virði</th><th>Hvað segir Gangverkið</th><th>Staða</th></tr></thead><tbody>'
            + gItems.map(x => '<tr class="' + (x.stada === 'i_lagi' ? 'i-lagi' : x.hopur === 'orukkad' ? 'vantar' : 'yfir') + '"><td>' + esc(x.ws) + (x.utan ? ' <span class="tg-merki" title="Verk án skráðs verðs í verðskránni.">utan verðskrár</span>' : '') + '</td><td>' + manTxt(x.m) + '</td><td class="n">' + klst(x.klst) + '</td><td class="n">' + (x.kr ? kr(x.kr) + ' kr' : '—') + '</td><td>'
              + esc(x.hvad) + (x.nanar ? '<span class="tg-hopsk">' + esc(x.nanar) + '</span>' : '') + '</td><td>' + badge(x.stada) + ' ' + toggleBtn(x) + '</td></tr>').join('')
            + '</tbody></table></div>' : '<div class="tg-ok">' + tom[gHop] + '</div>');

      // -- Panill 02: Yfirferð — fletta milli frávika; Tvísýnt / Í gangi eru sér síur, aldrei í „Öll" --
      const hopYF = HOP_SIA[yfSia] ? YF.filter(it => it.hopur === HOP_SIA[yfSia])
        : (yfSia === 'allt' ? meginn : meginn.filter(it => it.stada === (yfSia === 'lg' ? 'i_lagi' : 'i_vinnslu')));
      const sidudYF = hopYF.slice().sort((a, b) => (a.stada === 'i_lagi') - (b.stada === 'i_lagi') || (b.klst || 0) - (a.klst || 0));
      if (!sidudYF.some(it => it.lykill === yfVal)) yfVal = sidudYF.length ? sidudYF[0].lykill : null;
      const it = sidudYF.find(x => x.lykill === yfVal) || null;
      const i = it ? sidudYF.indexOf(it) : -1;
      const chip = (val, l, n, cls) => '<button type="button" class="tg-yf-chip' + (cls ? ' ' + cls : '') + (yfSia === val ? ' on' : '') + '" data-tgy-sia="' + val + '">' + l + ' (' + n + ')</button>';
      const listRows = sidudYF.map(x => '<div class="tg-yf-row' + (x.lykill === yfVal ? ' on' : '') + '" data-tgy-v="' + esc(x.lykill) + '"><b>' + esc(x.titill) + '</b>' + badge(x.stada) + '<small>' + klst(x.klst) + ' klst' + (x.kr ? ' · ≈ ' + kr(x.kr) + ' kr' : '') + '</small></div>').join('')
        || '<div class="tg-muted" style="padding:12px">Ekkert í þessum flokki.</div>';
      let det = '<div class="tg-muted">Veldu frávik til vinstri.</div>';
      if (it) {
        det = '<div class="tg-yf-dh"><button type="button" class="tg-yf-nav" data-tgy-nav="-1"' + (i <= 0 ? ' disabled' : '') + '>◀</button>'
          + '<button type="button" class="tg-yf-nav" data-tgy-nav="1"' + (i >= sidudYF.length - 1 ? ' disabled' : '') + '>▶</button>'
          + '<h3>' + esc(it.titill) + '</h3><span class="tg-muted">' + (i + 1) + ' / ' + sidudYF.length + '</span></div>'
          + '<div class="tg-yf-meta">' + (it.utan ? 'utan verðskrár · ' : '') + klst(it.klst) + ' klst' + (it.kr ? ' · ≈ ' + kr(it.kr) + ' kr' : '') + ' · ' + esc(it.hvad)
            + (it.tegund === 'c' && it.tv != null ? ' · samtals árið: Tímavera ' + klst(it.tv) + ' · Rukkað ' + klst(it.rk) + ' · Drög ' + klst(it.dr) : '')
            + (it.nanar ? '<span class="tg-hopsk">' + esc(it.nanar) + '</span>' : '') + '</div>'
          + '<div>' + badge(it.stada) + (it.by ? ' <span class="tg-muted">· síðast ' + esc(it.by) + (it.at ? ' ' + dags(it.at) : '') + '</span>' : '') + '</div>'
          + '<label class="tg-muted" style="display:block;margin-top:8px">Leiðrétting / athugasemd</label>'
          + '<textarea class="tg-yf-note" data-tgy-note placeholder="Hvað var gert, af hverju stemmir þetta ekki, hvað vantar…">' + esc(it.nota) + '</textarea>'
          + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="tg-btn" data-tgy-vista="' + esc(it.lykill) + '">Vista athugasemd</button>' + toggleBtn(it, 'tg-btn ok') + '</div>';
      }
      const yfirferdHtml = '<div class="tg-yf-chips">' + chip('ov', 'Í vinnslu', meginn.length - lagiN) + chip('lg', 'Í lagi', lagiN) + chip('allt', 'Öll', meginn.length)
        + chip('tv', 'Tvísýnt', hopN('tvisynt'), 'tv') + chip('ig', 'Í gangi', hopN('igangi'), 'tv') + '</div>'
        + '<div class="tg-yf-grid"><div class="tg-yf-list">' + listRows + '</div><div>' + det + '</div></div>';

      yfirlitEl.innerHTML = panel('01', 'Gleymt að rukka?', GSTATE.opinLen ? GSTATE.opinLen + ' órukkaðir mánuðir · ' + klst(GSTATE.klst) + ' klst · allt árið' : 'ekkert órukkað · allt árið', gHtml)
        + panel('02', 'Yfirferð — fletta milli frávika', meginn.length + ' órukkuð · ' + lagiN + ' í lagi · ' + hopN('tvisynt') + ' tvísýn', '<div class="tg-muted">Sami listi og „Gleymt að rukka?", eitt í einu (mánuðir og ársheild hvers verks). Í vinnslu / Í lagi / Öll ná aðeins yfir órukkað; Tvísýnt og Í gangi eru sér síur. Merktu „í lagi" þegar skýring liggur fyrir eða það er rukkað með öðrum hætti.</div>' + yfirferdHtml, 'tg-panel-primary');

      if (!yfirlitEl.__tgy) {
        yfirlitEl.__tgy = true;
        yfirlitEl.addEventListener('click', e => {
          const gs = e.target.closest('[data-tgg-sia]'); if (gs) { gSia = gs.dataset.tggSia; renderYfirlit(); return; }
          const c = e.target.closest('[data-tgy-sia]'); if (c) { yfSia = c.dataset.tgySia; renderYfirlit(); teikna(); return; }
          const v = e.target.closest('[data-tgy-v]'); if (v) { yfVal = v.dataset.tgyV; renderYfirlit(); teikna(); return; }
          const n = e.target.closest('[data-tgy-nav]'); if (n) { const ks = [...yfirlitEl.querySelectorAll('[data-tgy-v]')].map(x => x.dataset.tgyV); const idx = ks.indexOf(yfVal) + Number(n.dataset.tgyNav); if (ks[idx]) { yfVal = ks[idx]; renderYfirlit(); teikna(); const on = yfirlitEl.querySelector('.tg-yf-row.on'); if (on) on.scrollIntoView({ block: 'nearest' }); } return; }
          const sv = e.target.closest('[data-tgy-vista]'); if (sv) { const ta = yfirlitEl.querySelector('[data-tgy-note]'); setMeta(sv.dataset.tgyVista, { nota: ta ? ta.value : '' }); return; }
          const tg = e.target.closest('[data-tgm-toggle]'); if (tg) { setMeta(tg.dataset.tgmToggle, { stada: tg.dataset.tgmStada }); return; }
        });
      }
    }

    // ===== Panill 05: Rukkað vs Tímavera per verkstað — meta-háð (staða-dálkur), óháð síunum =====
    // ===== Panill 05: Rukkað vs Tímavera per verkstað — tölur Gangverksins (18.12.2026), óháð síunum =====
    function renderCmp() {
      const YF = byggjaYfirferd();
      let cHtml, haus = '';
      if (YF === null) cHtml = '<div class="tg-muted">Sæki úrskurð Gangverksins…</div>';
      else if (YF === false) cHtml = '<div class="tg-muted">Úrskurður Gangverksins náðist ekki (/api/verkkaupar?timavera_orukkad=1).</div>';
      else {
        const cByWs = new Map(YF.filter(it => it.tegund === 'c').map(it => [it.ws, it]));
        const verkin = gang.or.verk.slice().sort((x, y) => (Number(y.orukkad) || 0) - (Number(x.orukkad) || 0) || (Number(y.klst) || 0) - (Number(x.klst) || 0));
        haus = verkin.length + ' verkstaðir · allt árið';
        const tala = n => (Number(n) || 0) > 0.05 ? klst(n) : '—';
        cHtml = '<div class="tg-muted">Tölur Gangverksins, sama og verk-spjaldið og „Gleymt að rukka?": Tímavera = unnir tímar · Rukkað = á reikningi · Samreiknað = rukkað með öðrum mánuði · Drög = á efnislista, ósent · Í gangi = núverandi mánuður · Órukkað = hvorki á efnislista né reikningi. Rautt aðeins þegar Gangverkið úrskurðar verkið órukkað; tvísýn verk sjást undir „Tvísýnt" í Yfirferð.</div>'
          + '<div class="tg-scroll"><table class="tg-tbl"><thead><tr><th>Verkstaður</th><th class="n">Tímavera</th><th class="n">Rukkað</th><th class="n">Samreiknað</th><th class="n">Drög</th><th class="n">Í gangi</th><th class="n">Órukkað</th><th>Úrskurður</th><th>Staða</th></tr></thead><tbody>'
          + verkin.map(v => { const c0 = cByWs.get(v.verk), it = c0 && c0.hopur === 'orukkad' ? c0 : null, u = URSK[v.urskurdur] || ['', v.urskurdur || ''];   // tvísýnt litast ekki hér — það sést aðeins undir „Tvísýnt"
            const cls = it ? (it.stada === 'i_lagi' ? 'i-lagi' : 'vantar') : '';
            return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + esc(v.verk) + (v.flokkur === 'utan_verdskrar' ? ' <span class="tg-merki" title="Verk án skráðs verðs í verðskránni.">utan verðskrár</span>' : '') + '</td><td class="n">' + klst(v.klst) + '</td><td class="n">' + tala(v.rukkad) + '</td><td class="n">' + tala(v.samreiknad) + '</td><td class="n">' + tala(v.drog) + '</td><td class="n">' + tala(v.igangi) + '</td><td class="n">' + tala(v.orukkad) + '</td><td><span class="tg-vf-st ' + u[0] + '">' + esc(u[1]) + '</span></td><td>' + (it ? badge(it.stada) + ' ' + toggleBtn(it) : '—') + '</td></tr>'; }).join('')
          + '</tbody></table></div>';
      }
      cmpEl.innerHTML = panel('05', 'Rukkað vs Tímavera per verkstað', haus, cHtml);
      if (!cmpEl.__tgc) { cmpEl.__tgc = true; cmpEl.addEventListener('click', e => { const tg = e.target.closest('[data-tgm-toggle]'); if (tg) setMeta(tg.dataset.tgmToggle, { stada: tg.dataset.tgmStada }); }); }
    }

    // ===== Fyrirtæki × mánuðir (18.12.2026) — Tímavera og rukkaðir tímar í fylki, óháð síunum; val vistast á þjón (regla 15.10.2026) =====
    const fyFyrri = u.timagreining_fylki || {};
    let fyHamur = FY_HAMIR.indexOf(fyFyrri.hamur) >= 0 ? fyFyrri.hamur : 'bad', fyFrav = !!fyFyrri.frav;
    const FY_HEITI = { bad: 'Tímavera + rukkað', tv: 'Aðeins Tímavera', rk: 'Aðeins rukkað', frav: 'Aðeins frávik' };
    function renderFylki() {
      let efni, haus = '';
      if (gang === undefined) efni = '<div class="tg-muted">Sæki tölur Gangverksins…</div>';
      else if (!gang || !gang.or) efni = '<div class="tg-muted">Tölur Gangverksins náðust ekki (/api/verkkaupar?timavera_orukkad=1).</div>';
      else {
        const F = fylkiHtml(gang.or, { hamur: fyHamur, frav: fyFrav });
        haus = F.alls + ' verk · ' + F.fravN + ' með frávik';
        efni = '<div class="tg-muted"><b>Efri tala = Tímavera, neðri tala = rukkaðir tímar</b> (<small>+x</small> = rukkað með öðrum mánuði). Smelltu á verkstað til að sjá færslur hans; haltu á reit til að sjá sundurliðun.</div>'
          + '<div class="tg-yf-chips" role="group" aria-label="Hvað á að sýna">'
          + FY_HAMIR.map(k => '<button type="button" class="tg-yf-chip' + (fyHamur === k ? ' on' : '') + '" data-tgf-hamur="' + k + '" aria-pressed="' + (fyHamur === k) + '">' + FY_HEITI[k] + '</button>').join('')
          + '<button type="button" class="tg-yf-chip tv' + (fyFrav ? ' on' : '') + '" data-tgf-frav aria-pressed="' + fyFrav + '">Aðeins verk með frávik (' + F.fravN + ')</button></div>'
          + '<div class="tg-scroll-hint">↔ skrunaðu til hliðar til að sjá alla mánuðina</div>'
          + F.html
          + '<div class="tg-muted" style="margin:8px 0 0">Aðeins reikningshæf tímavinna. Föst verk (Landspítali o.fl.), veikindi, yfirbygging og Slökkvitæki-vinna eru ekki hér.</div>'
          + '<div class="tg-fy-lykill"><span><i style="background:var(--red-bg,#fdf1ea)"></i>⚠ órukkað</span><span><i style="background:var(--warn-bg,#fff8e6)"></i>✎ drög á efnislista, ósend</span>'
          + '<span><i style="box-shadow:inset 0 0 0 2px var(--blue-deep,#465b80)"></i>＋ rukkað meira en Tímavera sýnir</span><span><i style="background:var(--blue-bg,#eef2f8)"></i>↔ rukkað með öðrum mánuði</span><span><i style="background:#f0eee9"></i>◔ í gangi</span></div>';
      }
      const w0 = fylkiEl.querySelector('.tg-fy-wrap'), sl = w0 ? w0.scrollLeft : 0, st = w0 ? w0.scrollTop : 0;   // skrunstaðan lifir endurteikningu (stöðugt viðmót)
      fylkiEl.innerHTML = panel('FM', 'Fyrirtæki × mánuðir', haus, efni, 'tg-panel-primary');
      const w1 = fylkiEl.querySelector('.tg-fy-wrap'); if (w1) { w1.scrollLeft = sl; w1.scrollTop = st; }
      if (!fylkiEl.__tgf) {
        fylkiEl.__tgf = true;
        fylkiEl.addEventListener('click', e => {
          const h = e.target.closest('[data-tgf-hamur]');
          if (h) { fyHamur = h.dataset.tgfHamur; vista('timagreining_fylki', { hamur: fyHamur, frav: fyFrav }); renderFylki(); return; }
          if (e.target.closest('[data-tgf-frav]')) { fyFrav = !fyFrav; vista('timagreining_fylki', { hamur: fyHamur, frav: fyFrav }); renderFylki(); return; }
          const v = e.target.closest('[data-tgv-verk]');
          if (v) { vfSel = v.dataset.tgvVerk; teiknaVinnu(); vinnaEl.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
        });
      }
    }

    // ===== Panill 03 (Nýting) + 04 (Per mánuð) + 06 (Færslur/frávik) — síu-háð =====
    const siaLista = listi => {
      let fr = listi;
      if (fVerk === 'r:reikn') fr = fr.filter(r => TF.REIKNINGSHAEFT.indexOf(r.flokkur) >= 0);
      else if (fVerk.indexOf('f:') === 0) { const k = fVerk.slice(2); fr = fr.filter(r => r.flokkur === k); }
      else if (fVerk.indexOf('v:') === 0) { const v = fVerk.slice(2); fr = fr.filter(r => r.verk === v); }
      if (fEmp !== 'all') fr = fr.filter(r => r.employee === fEmp);
      if (fMon !== 'all') fr = fr.filter(r => (r.date || '').slice(0, 7) === fMon);
      return fr;
    };

    // ===== Vinnufærslur (18.12.2026) — mánuður → dagur → færslur eins og Tímavera, og verk-spjald til hliðar =====
    // Smellt á verk → tímar verksins per mánuð (allt árið, óháð síum) og efnislistinn (drögin) við hliðina: dekkar hann tímana eða
    // ekki? Úrskurðurinn kemur úr Gangverkinu (stadaManadar); drögin og reikningarnir úr Master-yfirlitinu. Aðeins lestur —
    // „📝 Opna" opnar efnislistann sjálfan (grOpenWorksite, sama og Kröfu yfirlit). Opnir mánuðir/dagar og valið verk eru EKKI vistuð.
    const canon = v => aliasMap[v] || v || '(ekkert verk)';
    const opnar = (data.opnar || []).map(r => Object.assign({}, r, { flokkur: fl(r.verk) }));
    const ANNAD = ['fastur', 'veikindi', 'yfirbygging', 'slokkvitaeki'];
    const opnirMan = new Set(), opnirDag = new Set();
    let vfHopar = [], vfSel = null, vfInit = false, vfHaus = '';
    const breitt = () => (window.matchMedia ? window.matchMedia('(min-width: 901px)').matches : true);
    const selHra = faerslur => faerslur.reduce((a, x) => a + (!x.opin && canon(x.verk) === vfSel ? x.hours : 0), 0);
    const selKlst = faerslur => r1(selHra(faerslur));
    const ft = (n, et, ft2) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? et : ft2);   // 1 færsla, 21 færsla, 11 færslur
    const faerslaRod = x => {
      const cv = canon(x.verk);
      return '<tr' + (vfSel && cv === vfSel ? ' class="on"' : '') + '><td>' + esc(x.employee) + '</td>'
        + '<td><button type="button" class="tg-vf-verk" data-tgv-verk="' + esc(cv) + '" title="Tímar per mánuð og efnislisti fyrir ' + esc(cv) + '">' + esc(x.verk || '(ekkert verk)') + '</button></td>'
        + '<td class="n">' + esc(x.inn || '') + '</td><td class="n">' + (x.opin ? '<span class="tg-vf-gangi">í gangi</span>' : esc(x.ut || '')) + '</td>'
        + '<td class="n">' + (x.opin ? '—' : klst(x.hours)) + '</td></tr>';
    };
    const dagHtml = D => '<table class="tg-tbl tg-vf-tbl"><thead><tr><th>Starfsmaður</th><th>Verk</th><th class="n">Inn</th><th class="n">Út</th><th class="n">Klst</th></tr></thead><tbody>'
      + D.faerslur.map(faerslaRod).join('') + '</tbody></table>';
    const dagarHtml = M => M.dagar.map(D => {
      const sk = vfSel ? selKlst(D.faerslur) : 0, op = opnirDag.has(D.dagur);
      return '<details class="tg-vf-d" data-tgv-d="' + D.dagur + '"' + (op ? ' open' : '') + '><summary><b>' + esc(dagTxt(D.dagur)) + '</b>'
        + '<span class="tg-vf-tolur">' + klst(D.klst) + ' klst · ' + ft(D.n, 'færsla', 'færslur') + ' · ' + D.starfsmenn + ' starfsm.' + (D.opnar ? ' · ' + D.opnar + ' í gangi' : '') + '</span>'
        + (sk ? '<span class="tg-vf-sel">' + esc(vfSel) + ' ' + klst(sk) + ' klst</span>' : '')
        + (D.fravik.length ? '<span class="tg-vf-frav" title="' + esc(D.fravik.map(f => f.starfsmadur + ' ' + klst(f.klst) + ' klst').join(', ') + ' — yfir ' + DAGTHAK + ' klst á dag, oftast gleymt að stimpla út') + '">⚠ ' + D.fravik.map(f => esc(f.starfsmadur) + ' ' + klst(f.klst)).join(', ') + '</span>' : '')
        + '</summary><div data-tgv-rows>' + (op ? dagHtml(D) : '') + '</div></details>';
    }).join('');
    const manHtml = M => {
      const sk = vfSel ? r1(M.dagar.reduce((a, D) => a + selHra(D.faerslur), 0)) : 0, op = opnirMan.has(M.manudur);
      return '<details class="tg-vf-m" data-tgv-m="' + M.manudur + '"' + (op ? ' open' : '') + '><summary><b>' + esc(manNafn(M.manudur)) + '</b>'
        + '<span class="tg-vf-tolur">' + klst(M.klst) + ' klst · ' + ft(M.n, 'færsla', 'færslur') + ' · ' + ft(M.dagar.length, 'dagur', 'dagar') + ' · ' + M.starfsmenn + ' starfsm.' + (M.opnar ? ' · ' + M.opnar + ' í gangi' : '') + '</span>'
        + (sk ? '<span class="tg-vf-sel">' + esc(vfSel) + ' ' + klst(sk) + ' klst</span>' : '')
        + '</summary><div data-tgv-dagar>' + (op ? dagarHtml(M) : '') + '</div></details>';
    };
    const merkiVerks = c => {
      const v = gang && gang.or ? gang.or.verk.find(x => x.verk === c) : null;
      if (v && URSK[v.urskurdur]) return '<span class="tg-vf-st ' + URSK[v.urskurdur][0] + '">' + URSK[v.urskurdur][1] + '</span>';
      const f = fl(c);
      return ANNAD.indexOf(f) >= 0 ? '<span class="tg-vf-st grat">' + esc(TF.HEITI[f] || f) + '</span>' : '';
    };
    function hlidHtml() {
      if (!vfSel) {
        const by = new Map();
        for (const M of vfHopar) for (const D of M.dagar) for (const x of D.faerslur) if (!x.opin) { const c = canon(x.verk); by.set(c, (by.get(c) || 0) + x.hours); }
        const listi = [...by.entries()].sort((a, b) => b[1] - a[1]);
        return '<details class="tg-vf-vl"' + (breitt() ? ' open' : '') + '><summary><b>Verk</b> <span class="tg-muted">· ' + listi.length + ' í úrvalinu — smelltu til að sjá tíma per mánuð og efnislista</span></summary>'
          + (gang === undefined ? '<div class="tg-muted" style="margin:6px 0">Sæki stöðu efnislista…</div>' : '')
          + '<div class="tg-vf-vlist">' + listi.map(([c, h]) => '<button type="button" class="tg-vf-vrow" data-tgv-verk="' + esc(c) + '"><span>' + esc(c) + '</span><small>' + klst(h) + ' klst</small>' + merkiVerks(c) + '</button>').join('') + '</div></details>';
      }
      const G1 = gang && gang.or ? gang.or.verk.find(v => v.verk === vfSel) : null;
      const M1 = gang && gang.ma ? gang.ma.verk.find(v => v.verk === vfSel) : null;
      const lifandi = {};   // allt árið, óháð síum — spjaldið sýnir verkið allt
      for (const r of rows) if (canon(r.verk) === vfSel) { const m = r.date.slice(0, 7); lifandi[m] = (lifandi[m] || 0) + r.hours; }
      const drogM = {};
      for (const d of (M1 && M1.drog) || []) (drogM[d.manudur] = drogM[d.manudur] || []).push(d);
      const mans = [...new Set([...Object.keys(lifandi), ...Object.keys((G1 && G1.manudir) || {}), ...Object.keys(drogM)])].filter(m => m.slice(0, 4) === String(ar)).sort().reverse();
      const f = fl(vfSel), annad = !G1 && ANNAD.indexOf(f) >= 0;
      const kunni = (G1 && G1.kunni) || (M1 && M1.kunni) || '';
      let h = '<div class="tg-vf-sh"><div><h3>' + esc(vfSel) + '</h3>' + (kunni ? '<div class="tg-muted" style="margin:2px 0 0">' + esc(kunni) + '</div>' : '') + '</div>'
        + '<span style="display:flex;gap:6px;flex-shrink:0"><button type="button" class="tg-yf-nav" data-tgv-hra title="Hráar færslur þessa verks ' + ar + ' úr Tímaveru (stimplanir, breytingasaga, athugasemdir)">🗃 Hrá gögn</button>'
        + '<button type="button" class="tg-yf-nav" data-tgv-loka aria-label="Loka verkinu" title="Aftur í lista verka">✕</button></span></div>';
      if (G1) h += '<div class="tg-vf-sum">' + (URSK[G1.urskurdur] ? '<span class="tg-vf-st ' + URSK[G1.urskurdur][0] + '">' + URSK[G1.urskurdur][1] + '</span> ' : '')
        + '<b>' + klst(G1.klst) + '</b> klst í Tímaveru ' + ar + ' · rukkað ' + klst(G1.rukkad + G1.samreiknad) + ' · á efnislista, ósent ' + klst(G1.drog)
        + (G1.orukkad > 0.05 ? ' · <b class="tg-vf-rautt">vantar ' + klst(G1.orukkad) + '</b>' : '') + (G1.igangi > 0.05 ? ' · í gangi ' + klst(G1.igangi) : '') + '</div>';
      else if (annad) h += '<div class="tg-vf-sum"><span class="tg-vf-st grat">' + esc(TF.HEITI[f] || f) + '</span> ' + (f === 'fastur' ? 'Föst verk/einingaverð — ekki rukkað eftir Tímaveru-tímum.' : 'Ekki reikningshæft — engin krafa um efnislista.') + '</div>';
      else if (gang === undefined) h += '<div class="tg-muted">Sæki stöðu efnislista…</div>';
      else if (gang === null) h += '<div class="tg-muted">Staða efnislista náðist ekki (/api/verkkaupar?timavera_orukkad=1). Tímarnir hér fyrir neðan eru samt réttir.</div>';
      for (const m of mans) {
        const cell = G1 && G1.manudir ? G1.manudir[m] : null, st = stadaManadar(cell, G1 && G1.urskurdur), lv = r1(lifandi[m] || 0), dr = drogM[m] || [];
        const efn = dr.length
          ? dr.map(d => klst(d.klst) + ' klst · ' + kr(d.upphaed) + ' kr · ' + esc(d.sameinad ? 'sameinað' : (d.a_reikningi || d.stada === 'invoiced' || d.payday_nr) ? 'á reikningi' + (d.payday_nr ? ' R-' + d.payday_nr : '') : (DROG_STADA[d.stada] || d.stada || ''))).join('<br>')
          : (gang === undefined ? '…' : 'enginn efnislisti');
        h += '<div class="tg-vf-mrow"><div class="hd"><span>' + esc(manNafn(m)) + '</span><span>' + klst(lv) + ' klst</span></div>'
          + (annad && !dr.length ? '' : '<div class="tg-vf-efn"><span class="tg-muted">Efnislisti:</span> ' + efn
            + (dr.length ? ' <button type="button" class="tg-vf-efnb" data-tgv-efn="' + m + '" data-tgv-efnws="' + esc(((dr.find(d => ['skipped', 'void'].indexOf(d.stada) < 0) || dr[0]).ws) || vfSel) + '" title="Opna efnislista ' + esc(vfSel) + ' fyrir ' + esc(manNafn(m)) + '">📝 Opna</button>' : '') + '</div>')
          + (st ? '<span class="tg-vf-st ' + st.cls + '">' + esc(st.txt) + '</span>' + (st.sub ? '<div class="tg-vf-sub">' + esc(st.sub) + '</div>' : '')
            : annad ? '' : (gang && lv > 0 ? '<span class="tg-vf-st grat">Ekki í Gangverkinu</span>' : ''))
          + (cell && Math.abs(cell.klst - lv) > 0.1 ? '<div class="tg-vf-sub">Úrskurðurinn miðar við ' + klst(cell.klst) + ' klst úr Tímaveru-innsoginu (listinn sýnir lifandi Tímaveru).</div>' : '')
          + '</div>';
      }
      if (!mans.length) h += '<div class="tg-muted">Engir tímar á verkinu ' + ar + '.</div>';
      if (G1 && G1.athugasemdir && G1.athugasemdir.length) h += '<div class="tg-vf-ath"><b>Athugasemdir</b><ul>' + G1.athugasemdir.map(a => '<li>' + esc(a) + '</li>').join('') + '</ul></div>';
      const rein = (G1 && G1.reikningar) || (M1 && M1.reikningar) || [];
      if (rein.length) h += '<div class="tg-vf-ath"><b>Reikningar ' + ar + '</b><ul>' + rein.map(x => '<li>R-' + esc(String(x.nr || '').replace(/^R-/, '')) + ' · ' + dags(x.dags) + ' · ' + kr(x.upphaed) + ' kr · ' + (x.greitt ? '<span class="tg-ok">greitt</span>' : 'ógreitt') + '</li>').join('') + '</ul></div>';
      return h;
    }
    function teiknaVinnu() {
      if (!vinnaEl.isConnected) return;
      vinnaEl.innerHTML = panel('TV', 'Vinnufærslur', vfHaus,
        '<div class="tg-muted">Eins og Vinnufærslur í Tímaveru: mánuður → dagur → færslur, nýjast efst. Smelltu á <b>verk</b> til að sjá tíma þess per mánuð og hvort efnislistinn dekkar þá. Síurnar gilda um listann.</div>'
        + '<div class="tg-vf-grid"><div class="tg-vf-list">' + (vfHopar.length ? vfHopar.map(manHtml).join('') : '<div class="tg-muted">Engar færslur í úrvalinu.</div>') + '</div>'
        + '<aside class="tg-vf-side" data-tgv-side aria-live="polite">' + hlidHtml() + '</aside></div>', 'tg-panel-primary');
    }
    vinnaEl.addEventListener('toggle', e => {
      const d = e.target; if (!d || d.tagName !== 'DETAILS') return;
      if (d.dataset.tgvM) {
        const m = d.dataset.tgvM; if (!d.open) { opnirMan.delete(m); return; }
        opnirMan.add(m); const c = d.querySelector(':scope > [data-tgv-dagar]'); const M = vfHopar.find(x => x.manudur === m);
        if (c && M && !c.childElementCount) c.innerHTML = dagarHtml(M);
      } else if (d.dataset.tgvD) {
        const k = d.dataset.tgvD; if (!d.open) { opnirDag.delete(k); return; }
        opnirDag.add(k); const c = d.querySelector(':scope > [data-tgv-rows]'); const M = vfHopar.find(x => x.manudur === k.slice(0, 7)); const D = M && M.dagar.find(x => x.dagur === k);
        if (c && D && !c.childElementCount) c.innerHTML = dagHtml(D);
      }
    }, true);
    vinnaEl.addEventListener('click', e => {
      const v = e.target.closest('[data-tgv-verk]');
      if (v) {
        vfSel = v.dataset.tgvVerk; teiknaVinnu();
        if (!breitt()) { const s = vinnaEl.querySelector('[data-tgv-side]'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
        return;
      }
      if (e.target.closest('[data-tgv-hra]') && vfSel) {
        // Hráa síðan ber saman við heitin eins og Tímavera skráir þau, ekki samræmda heitið — safna öllum hráum heitum verksins.
        const hrar = [...new Set(rows.filter(r => canon(r.verk) === vfSel).map(r => r.verk))];
        opnaHra(hraSlod(ar, nuAr, hrar.length ? hrar : [vfSel])); return;
      }
      if (e.target.closest('[data-tgv-loka]')) { vfSel = null; teiknaVinnu(); return; }
      const ef = e.target.closest('[data-tgv-efn]');
      if (ef && vfSel && typeof window.grOpenWorksite === 'function') window.grOpenWorksite(ef.dataset.tgvEfnws || vfSel, ef.dataset.tgvEfn);
    });

    const teikna = () => {
      const fr = siaLista(rows);
      const sad = fVerk !== 'all' || fEmp !== 'all' || fMon !== 'all';
      vfHopar = hopaFaerslur(fr, siaLista(opnar));
      if (!vfInit) { vfInit = true; if (vfHopar[0]) opnirMan.add(vfHopar[0].manudur); }
      { let hh = 0; for (const r of fr) hh += r.hours; vfHaus = fr.length + ' færslur · ' + klst(hh) + ' klst' + (sad ? ' · síað' : ' · allt árið'); }
      teiknaVinnu();
      const umfang = selV.options[selV.selectedIndex].text + ' · ' + selE.options[selE.selectedIndex].text + ' · ' + selM.options[selM.selectedIndex].text;
      siadEl.innerHTML = '<span class="tg-scope' + (sad ? ' on' : '') + '">' + esc(umfang) + '</span>'
        + (sad ? ' <span class="tg-muted">gildir um flísarnar, nýtingu, mánuði og færslur hér fyrir neðan — „Gleymt að rukka?", „Yfirferð" og „Rukkað vs Tímavera" sýna alltaf allt árið, óháð þessu.</span>' : '');
      const S = TF.samantekt(fr, { known, aliasMap });
      const H = S.heild, F = H.flokkar, alls = H.klst || 0, hlut = k => (alls > 0 ? Math.round((F[k] || 0) / alls * 100) : 0);
      const starfsmenn = new Set(fr.map(r => r.employee)).size;
      const langir = fravik(fr);

      // Flísar — þrjú hópuð svæði svo augað sjái samtals / sundurliðun / ábendingar hvert fyrir sig (ekki 9 jafnþung box í einni röð)
      const grp = (l, inner) => '<div class="tg-kpi-group"><div class="tg-kpi-group-l">' + esc(l) + '</div><div class="tg-kpis">' + inner + '</div></div>';
      kpiEl.innerHTML = grp('Samtals' + (sad ? ' · þetta úrval' : ' · árið'),
          kpi('', 'Tímar ' + ar + (sad ? ' (síað)' : ''), klst(alls) + ' klst', fr.length + ' færslur · ' + starfsmenn + ' starfsmenn')
          + kpi(H.reikningshaeft_pct < VIDMID_REIKNINGSHAEFT ? 'warn' : 'ok', 'Reikningshæft', H.reikningshaeft_pct + ' %', klst(H.reikningshaeft_klst) + ' klst · tímavinna + föst verk'))
        + grp('Eftir flokki',
          kpi('', TF.HEITI.timavinna, klst((F.timavinna || 0) + (F.utan_verdskrar || 0)) + ' klst', (F.utan_verdskrar ? klst(F.utan_verdskrar) + ' klst utan verðskrár' : 'allt í verðskrá'))
          + kpi('', TF.HEITI.fastur, klst(F.fastur) + ' klst', hlut('fastur') + ' % · Landspítali, Heklureitur, Dalvegur')
          + kpi('', TF.HEITI.veikindi, klst(F.veikindi) + ' klst', hlut('veikindi') + ' % af tímum')
          + kpi('', TF.HEITI.yfirbygging, klst(F.yfirbygging) + ' klst', hlut('yfirbygging') + ' % · almennt, heimavinna')
          + kpi('', TF.HEITI.slokkvitaeki, klst(F.slokkvitaeki) + ' klst', hlut('slokkvitaeki') + ' % af tímum'))
        + grp('Þarf athygli',
          (GSTATE.opinLen === null ? kpi('', 'Gleymt að rukka?', '…', 'sæki úrskurð Gangverksins') : GSTATE.opinLen < 0 ? kpi('', 'Gleymt að rukka?', '—', 'Gangverkið náðist ekki') : kpi(GSTATE.opinLen ? 'warn' : 'ok', 'Gleymt að rukka?', GSTATE.opinLen ? '≈ ' + kr(GSTATE.kr) + ' kr' : '✓ ekkert', GSTATE.opinLen ? GSTATE.opinLen + ' órukkaðir mánuðir · ' + klst(GSTATE.klst) + ' klst · allt árið' : 'ekkert órukkað samkvæmt Gangverkinu · tvísýnt er sér'))
          + kpi(langir.length ? 'warn' : 'ok', 'Frávik', String(langir.length), 'dagar yfir ' + DAGTHAK + ' klst á mann'));

      // 03 Nýting per starfsmann + 04 Per mánuð
      const flHaus = flDalkar.map(k => '<th class="n" title="' + esc(TF.HEITI[k]) + '">' + esc(STUTT[k] || k) + '</th>').join('');
      const flSellur = o => flDalkar.map(k => '<td class="n">' + (o[k] ? klst(o[k]) : '—') + '</td>').join('');
      const stRows = S.starfsmenn.map(s => '<tr' + (s.klst >= 40 && s.reikningshaeft_pct < VIDMID_STARFSMADUR ? ' class="vantar"' : '') + '><td>' + esc(s.nafn) + '</td><td class="n">' + klst(s.klst) + '</td><td class="n">' + s.dagar + '</td><td class="n">' + klst(s.dagar ? s.klst / s.dagar : 0) + '</td><td class="n">' + s.reikningshaeft_pct + ' %</td><td class="n">' + (s.veikindadagar || '—') + '</td>' + flSellur(s.flokkar) + '</tr>').join('');
      const mnRows = S.manudir.map(m => '<tr><td>' + manTxt(m.manudur) + '</td><td class="n">' + klst(m.klst) + '</td><td class="n">' + m.reikningshaeft_pct + ' %</td>' + flSellur(m.flokkar) + '</tr>').join('')
        + (S.manudir.length > 1 ? '<tr class="samtals"><td>Samtals</td><td class="n">' + klst(alls) + '</td><td class="n">' + H.reikningshaeft_pct + ' %</td>' + flSellur(F) + '</tr>' : '');
      nyEl.innerHTML = panel('03', 'Nýting per starfsmann', S.starfsmenn.length + ' starfsmenn' + (sad ? ' · síað' : ''),
          '<div class="tg-muted">Reikningshæft = tímavinna (líka utan verðskrár) + föst verk. Veikindadagar = dagar með veikindafærslu. Appelsínugul lína = minnst 40 klst og undir ' + VIDMID_STARFSMADUR + ' % reikningshæft (ábending, ekki dómur).</div>'
          + (stRows ? (flDalkar.length ? '<div class="tg-scroll-hint">↔ skrunaðu til hliðar til að sjá alla flokkadálkana</div>' : '') + '<div class="tg-scroll"><table class="tg-tbl"><thead><tr><th>Starfsmaður</th><th class="n">Klst</th><th class="n">Dagar</th><th class="n">Klst/dag</th><th class="n">Reikn.hæft</th><th class="n">Veik.dagar</th>' + flHaus + '</tr></thead><tbody>' + stRows + '</tbody></table></div>' : '<div class="tg-muted">Engar færslur í úrvalinu.</div>'))
        + panel('04', 'Per mánuð', S.manudir.length + ' mánuðir' + (sad ? ' · síað' : ''),
          mnRows ? '<div class="tg-scroll"><table class="tg-tbl"><thead><tr><th>Mánuður</th><th class="n">Klst</th><th class="n">Reikn.hæft</th>' + flHaus + '</tr></thead><tbody>' + mnRows + '</tbody></table></div>' : '<div class="tg-muted">Engar færslur í úrvalinu.</div>');

      // 06 Dagafrávik (færslurnar sjálfar eru í „Vinnufærslum" efst)
      fravikEl.innerHTML = langir.length
        ? '<h3 class="tg-h" style="font-size:14px;margin:4px 0 4px">⚠ Frávik — ' + langir.length + ' dag' + (langir.length === 1 ? 'ur' : 'ar') + ' yfir ' + DAGTHAK + ' klst á mann</h3>'
          + '<div class="tg-muted">Oftast gleymt að stimpla út eða tvískráning — athugaðu í Tímaveru.</div>'
          + '<div class="tg-scroll" style="max-height:320px;margin-bottom:14px"><table class="tg-tbl"><thead><tr><th>Dags.</th><th>Starfsmaður</th><th>Verk</th><th class="n">Klst/dag</th></tr></thead><tbody>'
          + langir.map(o => '<tr class="vantar"><td>' + dags(o.date) + '</td><td>' + esc(o.employee) + '</td><td>' + esc([...o.verk].join(', ')) + '</td><td class="n">' + klst(o.hours) + '</td></tr>').join('')
          + '</tbody></table></div>'
        : '<div class="tg-ok" style="margin:0 0 10px">✓ Enginn dagur yfir ' + DAGTHAK + ' klst á mann í þessu úrvali.</div>';
    };

    function renderAlt() { renderYfirlit(); renderDashboard(); try { renderFylki(); } catch (e) { if (window.console) console.error('Fyrirtæki × mánuðir:', e); } renderCmp(); teikna(); }

    const geyma = () => vista('timagreining_sia', { verk: fVerk, emp: fEmp, man: fMon });
    selV.addEventListener('change', e => { fVerk = e.target.value; geyma(); teikna(); });
    selE.addEventListener('change', e => { fEmp = e.target.value; geyma(); teikna(); });
    selM.addEventListener('change', e => { fMon = e.target.value; geyma(); teikna(); });
    box.querySelector('[data-tg-hreinsa]').addEventListener('click', () => {
      fVerk = fEmp = fMon = 'all'; selV.value = selE.value = selM.value = 'all'; geyma(); teikna();
    });
    renderAlt();
    // Staða efnislista (Gangverkið + Master) í bakgrunni — síðan bíður ekki eftir henni.
    saekjaGang(ar).then(g => { gang = g || null; if (box.isConnected) renderAlt(); });
  }

  window.BhTimagreining = { render, _: { hopaFaerslur, stadaManadar, flokkaGleymt, manNafn, dagTxt, hm, fylkiHtml, fylkiReitur, fylkiRodir, hraSlod } };
})();
