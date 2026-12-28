/* hub/renderDriveLeit.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderDriveLeit

// ── 🔎 Drive-leit — leit í Google Drive, valfrjálst innan ákveðinnar möppu (18.09.2026) ─────
// Ósk Agnars: „leitargluggi sem leitar í Google Drive … ef mig langar að leita í ákveðnu folderi".
// Möppurnar sem hann vistar búa í state.ui.drive_leit_moppur (map id → {name,url}) — map-lykill,
// sameinast per möppu milli vélanna (sjá _buildPatch). Síðasta val (mappa/rofar) er útlitsval
// þessa vafra og býr í localStorage.
async function renderDriveLeit(t){
  const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const LS = 'drive_leit_val';
  let val = {}; try{ val = vidmotArfur(LS, LS, g => JSON.parse(g)) || {}; }catch(_){ val = {}; }
  const saveVal = () => { try{ if(_J(vidmotLesa(LS, null)) !== _J(val)) vidmotSetja(LS, Object.assign({}, val)); }catch(_){} };   // run() kallar líka — skrifað aðeins ef breytt
  const moppur = () => (state.ui && state.ui.drive_leit_moppur) || {};
  const fid = s => { const x=String(s||'').trim(); const m=x.match(/\/folders\/([A-Za-z0-9_-]{10,})/)||x.match(/[?&]id=([A-Za-z0-9_-]{10,})/); return m?m[1]:(/^[A-Za-z0-9_-]{10,}$/.test(x)?x:''); };
  const BTN = 'padding:8px 14px;border-radius:var(--radius-sm);cursor:pointer;font:inherit;font-size:12.5px;font-weight:600;';
  const INP = 'height:38px;padding:0 12px;border:1px solid var(--line-2);border-radius:var(--radius-sm);background:var(--card);color:var(--ink);font:inherit;font-size:14px;box-sizing:border-box;';
  const ICON = m => /folder/.test(m)?'📁':/spreadsheet|excel|sheet/.test(m)?'📊':/pdf/.test(m)?'📕':/document|word/.test(m)?'📄':/image/.test(m)?'🖼️':/presentation/.test(m)?'📽️':/zip|compressed/.test(m)?'🗜️':'📎';
  const dm = iso => { const d=new Date(iso); if(isNaN(d)) return ''; const p=n=>String(n).padStart(2,'0'); return p(d.getDate())+'/'+p(d.getMonth()+1)+'/'+d.getFullYear(); };
  const kb = n => n==null?'':(n>1048576?(Math.round(n/104857.6)/10).toLocaleString('is-IS')+' MB':Math.max(1,Math.round(n/1024)).toLocaleString('is-IS')+' KB');

  $view.innerHTML = `
    <div style="max-width:980px">
      <div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">GOOGLE DRIVE</div>
      <h1 style="margin:0 0 4px;font-family:var(--font-display);font-size:30px;font-weight:700;color:var(--ink)">Drive-leit</h1>
      <div style="font-size:12px;color:var(--muted);margin-bottom:14px">Leitar í Drive tengda Google-reikningsins — alls staðar, eða aðeins í möppunni sem þú velur.</div>
      <div style="background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:14px 16px;box-shadow:var(--shadow-sm)">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="dl-q" type="search" placeholder="Leitarorð — heiti skjals (eða innihald)…" autocomplete="off" style="${INP}flex:1 1 320px">
          <button id="dl-go" type="button" style="${BTN}border:1px solid var(--navy-dark);background:var(--navy-dark);color:#fff">🔎 Leita</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px">
          <select id="dl-folder" style="${INP}flex:1 1 260px;appearance:auto"></select>
          <input id="dl-url" type="text" placeholder="…eða límdu slóð á möppu úr Drive" autocomplete="off" style="${INP}flex:1 1 260px;font-size:12.5px">
          <button id="dl-savef" type="button" title="Vista möppuna í listann (sést á öllum tölvum)" style="${BTN}border:1px solid var(--line-2);background:var(--card);color:var(--ink-2)">＋ Vista möppu</button>
          <button id="dl-delf" type="button" title="Taka völdu möppuna af listanum (skjölin í Drive eru ósnert)" style="${BTN}border:1px solid var(--line-2);background:var(--card);color:var(--muted)">− Af lista</button>
        </div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:10px;font-size:12.5px;color:var(--ink-2)">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input id="dl-deep" type="checkbox" style="width:16px;height:16px"> Líka í undirmöppum</label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input id="dl-content" type="checkbox" style="width:16px;height:16px"> Leita líka í innihaldi skjala</label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input id="dl-folders" type="checkbox" style="width:16px;height:16px"> Sýna möppur í niðurstöðum</label>
        </div>
      </div>
      <div id="dl-meta" style="font-size:12px;color:var(--muted);margin:12px 2px 6px"></div>
      <div id="dl-res"></div>
    </div>`;

  const $ = id => $view.querySelector(id);
  const sel = $('#dl-folder'), url = $('#dl-url'), q = $('#dl-q');
  function paintFolders(){
    const m = moppur(); const ids = Object.keys(m).sort((a,b)=>String(m[a].name||'').localeCompare(String(m[b].name||''),'is'));
    sel.innerHTML = '<option value="">🌐 Allt Drive</option>' + ids.map(id=>'<option value="'+esc(id)+'">📁 '+esc(m[id].name||id)+'</option>').join('');
    if(val.folder && m[val.folder]) sel.value = val.folder;
  }
  paintFolders();
  $('#dl-deep').checked = val.deep !== false; $('#dl-content').checked = !!val.content; $('#dl-folders').checked = !!val.folders;

  const valinMappa = () => fid(url.value) || sel.value || '';
  async function run(){
    const folder = valinMappa(), term = q.value.trim();
    const res = $('#dl-res'), meta = $('#dl-meta');
    if(!term && !folder){ meta.textContent = 'Sláðu inn leitarorð — eða veldu möppu til að sjá það nýjasta í henni.'; return; }
    val = { folder: sel.value||'', deep: $('#dl-deep').checked, content: $('#dl-content').checked, folders: $('#dl-folders').checked }; saveVal();
    meta.textContent = folder && val.deep ? 'Leita… (geng í gegnum undirmöppurnar, getur tekið nokkrar sekúndur)' : 'Leita…';
    res.innerHTML = '';
    try{
      const ps = new URLSearchParams({ q: term, limit: '100' });
      if(folder){ ps.set('folder', folder); if(val.deep) ps.set('deep','1'); }
      if(val.content) ps.set('content','1'); if(val.folders) ps.set('folders','1');
      const r = await fetch('/api/drive-files-search?'+ps.toString(), {cache:'no-store'}); const d = await r.json();
      if(!r.ok || d.error) throw new Error(d.error || ('HTTP '+r.status));
      const n = (d.files||[]).length;
      meta.innerHTML = '<b>'+n+'</b> '+(n===1?'niðurstaða':'niðurstöður')+(n>=100?' (fyrstu 100 — þrengdu leitina)':'')
        + (d.folder ? ' í <b>'+esc(d.folder.name)+'</b>'+(d.deep?' og '+((d.folders_searched||1)-1)+' undirmöppum':'') : ' í öllu Drive')
        + (d.truncated ? ' · <span style="color:var(--warn)">mappan á fleiri en 400 undirmöppur — ekki allar skoðaðar</span>' : '');
      // mappa sem var límd inn og fannst → bjóða nafnið í „Vista möppu"
      if(d.folder && fid(url.value)) url.dataset.nafn = d.folder.name;
      if(!n){ res.innerHTML = '<div style="background:var(--card);border:1px solid var(--line);border-radius:12px;padding:24px;text-align:center;color:var(--muted-2);font-style:italic">Ekkert fannst.'+(val.content?'':' Prófaðu að haka við „Leita líka í innihaldi skjala".')+'</div>'; return; }
      res.innerHTML = '<div style="background:var(--card);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;box-shadow:var(--shadow-sm)">'
        + d.files.map(f => '<a href="'+esc(f.web_link||('https://drive.google.com/open?id='+f.id))+'" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:12px;padding:10px 16px;border-top:1px solid var(--line);text-decoration:none;color:inherit">'
            + '<span style="font-size:20px;flex:0 0 auto">'+ICON(String(f.mime||''))+'</span>'
            + '<span style="flex:1;min-width:0"><span style="display:block;font-weight:600;color:var(--ink);font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(f.name)+'</span>'
            + '<span style="display:block;font-size:11.5px;color:var(--muted);margin-top:1px">'+(f.folder_name?'📁 '+esc(f.folder_name)+' · ':'')+esc(dm(f.modified))+(f.size!=null?' · '+esc(kb(f.size)):'')+'</span></span>'
            + '<span style="flex:0 0 auto;color:var(--gold-deep);font-weight:600;font-size:12px">Opna ↗</span></a>').join('')
        + '</div>';
    }catch(e){
      meta.textContent = '';
      res.innerHTML = '<div style="padding:20px;color:var(--red);background:var(--card);border:1px solid var(--red-line);border-radius:12px">'+esc(e.message||String(e))+(/(401|invalid_grant|reauth|token)/i.test(String(e.message))?' — Google-tengingin þarf endurnýjun (Bakendi → Google).':'')+'</div>';
    }
  }
  $('#dl-go').addEventListener('click', run);
  q.addEventListener('keydown', e => { if(e.key==='Enter') run(); });
  url.addEventListener('keydown', e => { if(e.key==='Enter') run(); });
  sel.addEventListener('change', () => { url.value=''; val.folder = sel.value; saveVal(); if(sel.value || q.value.trim()) run(); });
  $('#dl-savef').addEventListener('click', async () => {
    const id = fid(url.value); if(!id){ alert('Límdu fyrst slóð á möppuna úr Drive í reitinn (…/folders/…).'); return; }
    let nafn = url.dataset.nafn || '';
    if(!nafn){ try{ const r = await fetch('/api/drive-files-search?'+new URLSearchParams({q:'',folder:id,limit:'1'}),{cache:'no-store'}); const d = await r.json(); if(!r.ok||d.error) throw new Error(d.error||r.status); nafn = (d.folder&&d.folder.name)||''; }catch(e){ alert('Gat ekki opnað möppuna: '+(e.message||e)); return; } }
    const heiti = prompt('Heiti möppunnar í listanum:', nafn || 'Mappa'); if(heiti==null) return;
    state.ui.drive_leit_moppur = Object.assign({}, moppur(), { [id]: { name: String(heiti).trim() || nafn || id, url: 'https://drive.google.com/drive/folders/'+id } });
    save(); val.folder = id; saveVal(); url.value=''; delete url.dataset.nafn; paintFolders(); sel.value = id;
  });
  $('#dl-delf').addEventListener('click', () => {
    const id = sel.value; if(!id) return; const m = Object.assign({}, moppur()); delete m[id]; state.ui.drive_leit_moppur = m; save(); val.folder=''; saveVal(); paintFolders();
  });
  setTimeout(()=>{ try{ q.focus(); }catch(_){} }, 60);
}
