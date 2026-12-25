/* hub/efKostnadarYfirlit.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ efKostnadarYfirlit
// Handskráðir kostnaðarreikningar — „Redder-form" fyrir aðra birgja (Agnar 06.09.2026: „vantar
// einhvers konar Redder form skráningu"). Formið sjálft býr í körfu punktsins í Drög-stöð
// (js/ds-karfa.js, 🧾 Kostnaðarreikningar); hér er yfirlitið yfir þá alla + „Skrá nýjan".
async function efKostnadarYfirlit(){
  const host = document.getElementById('ef-kost-host'); if(!host) return;
  const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = n => Math.round(n||0).toLocaleString('is-IS').replace(/,/g,'.');
  const dmy = iso => { const m = String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : '—'; };
  const post = async body => { const r = await fetch('/api/reikningspunktar', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(body) }); const j = await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.error||('HTTP '+r.status)); return j; };
  const opna = id => { try{ sessionStorage.setItem('ds_open_karfa', String(id)); }catch(_){} location.hash = '#drogstod'; };
  const LSK = 'ef_kost_afsl';
  let afslDef = 0; try{ afslDef = Number(vidmotArfur(LSK, LSK) || 0) || 0; }catch(_){}   // sjálfgefinn afsláttur % — val, eins á öllum vélum

  // ── Droppsvæðið (Agnar 06.09.2026: „væri flott að geta droppað svona kostnaðarreikningum og valið
  //    fyrirtæki … sem yrði síðan lesið inn af tólunum … svo það verður bara listi … geymist á Supabase")
  //    Hver skrá → Supabase Storage (pdf-store, innra) → punktur í Drög-stöð með 🧾-færslu → AI les
  //    birgi, nr., dags., afslátt og línur (lesa_kostnad). Listinn hér að neðan er ÚR punktunum.
  host.innerHTML = '<div class="wc-card" style="margin-top:14px">'
    + '<h3 style="margin:0 0 6px">📥 Droppa kostnaðarreikningi <span style="font-weight:400;color:var(--muted);font-size:12px">— PDF eða mynd af birgjareikningi sem á að endurrukka; vistast á Supabase og lesist inn</span></h3>'
    + '<div id="ef-drop" style="border:2px dashed var(--edge);border-radius:12px;padding:18px;text-align:center;background:var(--input-bg);cursor:pointer">'
    + '<div style="font-size:26px">🧾</div><div style="font-weight:600">Dragðu skrár hingað eða smelltu til að velja</div>'
    + '<div style="font-size:11.5px;color:var(--muted);margin-top:4px">PDF, mynd eða skjáskot · margar í einu · ≤ 4 MB hver</div>'
    + '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px"><button type="button" class="rg-tool" id="ef-kost-pick" style="min-height:44px;padding:0 16px">📁 Velja skrá</button><button type="button" class="rg-tool" id="ef-kost-snap" style="min-height:44px;padding:0 16px" title="Opnar myndavélina — mynd af reikningnum lesist eins og PDF">📷 Mynda reikning</button></div></div>'
    + '<input type="file" id="ef-kost-file" accept="image/*,application/pdf" multiple hidden>'
    + '<input type="file" id="ef-kost-cam" accept="image/*" capture="environment" hidden>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px">'
    + '<label style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12.5px;flex:2 1 260px;min-width:0">Fyrirtæki til endurrukkunar <input list="ef-kunnar" id="ef-kost-kunni" placeholder="Kúnni (Slökkvitæki)…" style="flex:1 1 180px;min-width:0;max-width:100%;height:34px;padding:0 8px;border:1px solid var(--edge);border-radius:6px;background:#fff;font:inherit"></label>'
    + '<label style="display:flex;gap:6px;align-items:center;font-size:12.5px">Afsl. okkar % <input id="ef-kost-afsl" inputmode="decimal" value="'+esc(afslDef||'')+'" placeholder="t.d. 30" style="width:64px;height:34px;padding:0 8px;border:1px solid var(--edge);border-radius:6px;background:#fff;font:inherit;text-align:right"></label>'
    + '<label style="display:flex;gap:6px;align-items:center;font-size:12.5px"><input type="checkbox" id="ef-kost-ai" checked> Lesa inn sjálfkrafa (AI)</label>'
    + '</div><datalist id="ef-kunnar"></datalist><div id="ef-kost-log" style="margin-top:8px;font-size:12px;line-height:1.6"></div></div>'
    + '<div id="ef-kost-list"><div class="wc-card" style="margin-top:14px"><h3>🧾 Kostnaðarreikningar annarra birgja</h3><div style="color:var(--muted);font-size:12px">Sækir…</div></div></div>';

  // Kúnnalistinn (Slökkvitæki) — sami og Drög-stöð notar
  let KIDS = {};
  try{ const r = await fetch('/api/reikningspunktar?op=stada'); if(r.ok){ const st = await r.json(); KIDS = (st&&st.kunnaIds)||{}; document.getElementById('ef-kunnar').innerHTML = ((st&&st.kunnalisti)||[]).map(n=>'<option value="'+esc(n)+'">').join(''); } }catch(_){}

  // 17.11.2026 (villur #763, Verkefnalisti f19c0503): kallið hér á undan er beðið eftir — hafi notandinn farið af síðunni
  // eru hólfin horfin og drop.onclick kastaði „Cannot set properties of null" (7×). Þá ekkert að teikna.
  if (!host.isConnected || !document.getElementById('ef-drop')) return;
  const drop = document.getElementById('ef-drop'), file = document.getElementById('ef-kost-file'), log = document.getElementById('ef-kost-log');
  const logLine = (html) => { const d = document.createElement('div'); d.innerHTML = html; log.appendChild(d); return d; };
  drop.onclick = e => { if (e.target.closest('button')) return; file.click(); };
  const cam = document.getElementById('ef-kost-cam');
  document.getElementById('ef-kost-pick').onclick = e => { e.stopPropagation(); file.click(); };
  document.getElementById('ef-kost-snap').onclick = e => { e.stopPropagation(); cam.click(); };
  cam.addEventListener('change', e => { const fs = [...(e.target.files||[])]; e.target.value = ''; if(fs.length) skraSkrar(fs); });
  ['dragenter','dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.style.borderColor = 'var(--gold-deep)'; drop.style.background = '#fff'; }));
  ['dragleave','drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.style.borderColor = 'var(--edge)'; drop.style.background = 'var(--input-bg)'; }));
  drop.addEventListener('drop', e => { const fs = e.dataTransfer && e.dataTransfer.files; if(fs && fs.length) skraSkrar([...fs]); });
  file.addEventListener('change', e => { const fs = [...(e.target.files||[])]; e.target.value = ''; if(fs.length) skraSkrar(fs); });
  document.getElementById('ef-kost-afsl').addEventListener('change', e => { try{ vidmotSetja(LSK, Number(String(e.target.value).replace(',','.'))||0); }catch(_){} });

  async function skraSkrar(files){
    const kunni = (document.getElementById('ef-kost-kunni').value||'').trim();
    const afsl = Number(String(document.getElementById('ef-kost-afsl').value||'0').replace(',','.'))||0;
    const ai = document.getElementById('ef-kost-ai').checked;
    const d = new Date(); const ym = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); const today = d.toISOString().slice(0,10);
    if(!kunni && !confirm('Ekkert fyrirtæki valið — skrá samt? (Þú getur valið kúnnann á punktinum í Drög-stöð.)')) return;
    for(const f of files){
      if(f.size > 4*1024*1024){ logLine('⚠ '+esc(f.name)+' — stærri en 4 MB, sleppt'); continue; }
      const line = logLine('⏳ '+esc(f.name)+' — hleð upp…');
      try{
        const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
        const up = await fetch('/api/pdf-store', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ fileName: f.name, contentBase64: b64, mimeType: f.type, worksite_name: 'Drög-stöð', work_month: ym, doc_type: 'innra' }) });
        const uj = await up.json().catch(()=>({})); if(!up.ok) throw new Error(uj.error||('upphleðsla HTTP '+up.status));
        const pdf = { drive_file_id: uj.id, title: f.name, url: uj.public_url };
        line.textContent = '⏳ '+f.name+' — bý til punkt…';
        const add = await post({ action:'add', raw: '🧾 Kostnaðarreikningur — '+f.name+(kunni?' — '+kunni:''), felag:'slokkvitaeki', source:'mynd', author:(typeof bhMe==='function'?bhMe():'')||null, worksite_name: kunni||undefined, attachments:[pdf] });
        const row = add.row; if(!row) throw new Error('punktur varð ekki til');
        const kid = 'k'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
        await post({ action:'karfa', id: row.id, worksite_name: kunni||undefined, karfa: { lines:[], kostnadur:[{ id: kid, birgir:'', nr:'', dags: today, afsl_pct: afsl, pdf, lines:[] }], discount_pct:0, athugasemd:'', auto:false } });
        let res = null;
        if(ai){
          line.textContent = '⏳ '+f.name+' — les reikninginn…';
          const t0 = Date.now();
          try{ res = await post({ action:'lesa_kostnad', id: row.id, kid }); }
          catch(e){
            // Netlify-gáttin gefst upp eftir ~26 s (504) en fallið klárar lesturinn — sækjum punktinn aftur.
            res = { ok:false, error: e.message||String(e) };
            for(let i=0;i<4 && !res.ok;i++){
              await new Promise(r=>setTimeout(r,6000));
              try{ const g = await fetch('/api/reikningspunktar?id='+row.id); const gj = await g.json(); const inv = ((gj.row&&gj.row.karfa&&gj.row.karfa.kostnadur)||[]).find(x=>x.id===kid);
                if(inv && inv.ai && inv.ai.at && new Date(inv.ai.at).getTime() >= t0 - 5000){ res = { ok:true, birgir: inv.birgir, nr: inv.nr, linur: (inv.lines||[]).length, afsl_pct: inv.afsl_pct, kredit: inv.kredit, afhending: inv.ai.afhending }; }
              }catch(_){}
            }
          }
        }
        const st = res && res.ok ? '✓ lesið: '+(res.birgir||'birgir óþekktur')+(res.nr?' nr. '+res.nr:'')+' · '+(res.linur||0)+' lín'+(res.linur===1?'a':'ur')+(res.afsl_pct?' · afsl. '+res.afsl_pct+'%':'') : (res ? '⚠ ekki lesið sjálfkrafa ('+esc(res.error||res.reason||'')+') — skráðu línurnar á punktinum' : 'vistað — línur skráðar á punktinum');
        line.innerHTML = '✓ '+esc(f.name)+' → punktur #'+row.id+(kunni?' · '+esc(kunni):'')+' · '+st+' <button type="button" class="rg-tool" data-kost-open="'+row.id+'" style="padding:2px 8px;font-size:11px">Opna</button>';
        line.querySelector('[data-kost-open]').onclick = () => opna(row.id);
      }catch(e){ line.textContent = '✗ '+f.name+' — '+(e.message||e); }
    }
    listi();
  }

  async function listi(){
    const lh = document.getElementById('ef-kost-list'); if(!lh) return;
    let rows = [];
    try{ const r = await fetch('/api/reikningspunktar?op=kostnadur'); if(!r.ok) throw new Error('HTTP '+r.status); rows = (await r.json()).rows||[]; }
    catch(e){ lh.innerHTML = '<div class="wc-card" style="margin-top:14px"><h3>🧾 Kostnaðarreikningar annarra birgja</h3><div style="color:var(--red);font-size:12px">Villa: '+esc(e.message||e)+'</div></div>'; return; }
    const innk = rows.reduce((a,r)=>a+(r.innkaup_an_vsk||0),0), sala = rows.reduce((a,r)=>a+(r.endurkrafa_an_vsk||0),0);
    const bh = rows.filter(r=>r.bokhald_at).length;
    lh.innerHTML = '<div class="wc-card" style="margin-top:14px">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0">🧾 Kostnaðarreikningar annarra birgja <span style="font-weight:400;color:var(--muted);font-size:12px">— endurrukkaðir á fullu listaverði · '+rows.length+' skráðir · '+bh+' komnir í bókhald</span></h3>'
      + '<button type="button" class="rg-tool" id="ef-kost-ny" title="Býr til punkt í Drög-stöð með tómum kostnaðarreikningi — til að handskrá án PDF">＋ Handskrá</button></div>'
      + (rows.length ? '<div style="overflow:auto;margin-top:8px"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr style="color:var(--muted-2);font-weight:600;text-align:left">'
        + '<th style="padding:5px 6px">Kúnni</th><th style="padding:5px 6px">Birgir</th><th style="padding:5px 6px">Nr.</th><th style="padding:5px 6px">Dags</th><th style="padding:5px 6px;text-align:right">Innkaup án vsk</th><th style="padding:5px 6px;text-align:right">Endurkrafa án vsk</th><th style="padding:5px 6px;text-align:right">Framlegð</th><th style="padding:5px 6px">Staða</th><th style="padding:5px 6px">Bókhald</th><th></th></tr></thead><tbody>'
        + rows.map(r => { const fl = (r.endurkrafa_an_vsk||0)-(r.innkaup_an_vsk||0); return '<tr style="border-top:1px solid var(--border)">'
          + '<td style="padding:4px 6px;font-weight:600">'+esc(r.kunni||'(án kúnna)')+(KIDS[r.kunni]?' '+slProfilChip(KIDS[r.kunni], ''):'')+'</td><td style="padding:4px 6px">'+esc(r.birgir||'—')+(r.pdf&&r.pdf.url?' <a href="'+esc(r.pdf.url)+'" target="_blank" rel="noopener" title="'+esc(r.pdf.title||'PDF')+'">📎</a>':'')+'</td><td style="padding:4px 6px;font-family:JetBrains Mono,monospace">'+esc(r.nr||'—')+'</td><td style="padding:4px 6px">'+esc(dmy(r.dags))+'</td>'
          + '<td style="padding:4px 6px;text-align:right">'+fmt(r.innkaup_an_vsk)+'</td><td style="padding:4px 6px;text-align:right;font-weight:600">'+fmt(r.endurkrafa_an_vsk)+'</td><td style="padding:4px 6px;text-align:right;color:'+(fl>=0?'var(--green)':'var(--red)')+'">'+fmt(fl)+(r.endurkrafa_an_vsk?' ('+Math.round(fl/r.endurkrafa_an_vsk*100)+'%)':'')+'</td>'
          + '<td style="padding:4px 6px">'+(r.kredit?'↩ kredit · ':'')+(r.sent_at?'↗ send í söluborð':r.status==='notad'?'✓ notað':r.linur?'bíður · '+r.linur+' lín'+(r.linur===1?'a':'ur'):'⚠ engar línur')+(r.afhending?' <span style="color:var(--muted)" title="Afhendingarstaður á reikningnum">📍 '+esc(r.afhending)+'</span>':'')+'</td>'
          + '<td style="padding:4px 6px"><button type="button" class="rg-tool" data-kost-bh="'+esc(r.punktur)+'|'+esc(r.id)+'|'+(r.bokhald_at?'0':'1')+'" style="padding:2px 8px;font-size:11px" title="'+(r.bokhald_at?'Komið í bókhald '+esc(dmy(r.bokhald_at))+' — smelltu til að afmerkja':'Merkja sem komið í bókhald')+'">'+(r.bokhald_at?'📚 '+esc(dmy(r.bokhald_at)):'📚 Í bókhald')+'</button></td>'
          + '<td style="padding:4px 6px"><button type="button" class="rg-tool" data-kost-open="'+esc(r.punktur)+'" style="padding:2px 8px;font-size:11px">Opna #'+esc(r.punktur)+'</button></td></tr>'; }).join('')
        + '</tbody><tfoot><tr style="border-top:2px solid var(--ink);font-weight:700"><td style="padding:5px 6px" colspan="4">Samtals '+rows.length+' reikning'+(rows.length===1?'ur':'ar')+'</td><td style="padding:5px 6px;text-align:right">'+fmt(innk)+'</td><td style="padding:5px 6px;text-align:right">'+fmt(sala)+'</td><td style="padding:5px 6px;text-align:right">'+fmt(sala-innk)+'</td><td colspan="3"></td></tr></tfoot></table></div>'
        : '<div style="color:var(--muted);font-size:12px;margin-top:8px">Engir enn. Droppaðu PDF hér að ofan — eða „＋ Handskrá" fyrir reikning án skjals.</div>')
      + '</div>';
    lh.querySelectorAll('[data-kost-open]').forEach(b => b.onclick = () => opna(b.dataset.kostOpen));
    lh.querySelectorAll('[data-kost-bh]').forEach(b => b.onclick = async () => {
      const [pid, kid, on] = b.dataset.kostBh.split('|'); b.disabled = true;
      try{ await post({ action:'kost_set', id: Number(pid), kid, patch: { bokhald_at: on==='1' ? new Date().toISOString() : null, bokhald_by: (typeof bhMe==='function'?bhMe():'')||null } }); listi(); }
      catch(e){ alert('Tókst ekki: '+(e.message||e)); b.disabled = false; }
    });
    const ny = lh.querySelector('#ef-kost-ny');
    if (ny) ny.onclick = async () => {
      ny.disabled = true;
      try{
        const kunni = (document.getElementById('ef-kost-kunni').value||'').trim();
        const j = await post({ action:'add', raw:'🧾 Kostnaðarreikningur — endurrukkun'+(kunni?' — '+kunni:''), felag:'slokkvitaeki', source:'hub', author:(typeof bhMe==='function'?bhMe():'')||null, worksite_name: kunni||undefined });
        try{ sessionStorage.setItem('ds_open_kost', '1'); }catch(_){}
        opna(j.row.id);
      }catch(e){ alert('Tókst ekki að búa til punkt: '+(e.message||e)); ny.disabled = false; }
    };
  }
  listi();
}
