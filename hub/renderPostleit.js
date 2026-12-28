/* hub/renderPostleit.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderPostleit

// ── ✉️ Póstleit — leit í tölvupósti allra vinnupósthólfa (18.09.2026) ────────────────────────
// Systir við Drive-leit. Les /api/postleit (email_digest — luna-bridge safnar póstinum úr
// Thunderbird). Aðeins lestur. Persónulega hólfið er ALDREI með (lokað á þjóninum líka).
async function renderPostleit(t){
  const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const LS = 'postleit_val';
  let val = {}; try{ val = vidmotArfur(LS, LS, g => JSON.parse(g)) || {}; }catch(_){ val = {}; }
  const saveVal = () => { try{ if(_J(vidmotLesa(LS, null)) !== _J(val)) vidmotSetja(LS, Object.assign({}, val)); }catch(_){} };   // run() kallar líka — skrifað aðeins ef breytt
  const HOLF = [['','📬 Öll vinnupósthólf'],['eldklar@eldklar.is','eldklar@eldklar.is'],['brunaholf@brunaholf.is','brunaholf@brunaholf.is'],['bokhald@eldklar.is','bokhald@eldklar.is'],['bokhald@brunaholf.is','bokhald@brunaholf.is'],['brunaholfehf@gmail.com','brunaholfehf@gmail.com'],['aggi@brunaholf.is','aggi@brunaholf.is']];
  const BTN = 'padding:8px 14px;border-radius:var(--radius-sm);cursor:pointer;font:inherit;font-size:12.5px;font-weight:600;';
  const INP = 'height:38px;padding:0 12px;border:1px solid var(--line-2);border-radius:var(--radius-sm);background:var(--card);color:var(--ink);font:inherit;font-size:14px;box-sizing:border-box;';
  const p2 = n => String(n).padStart(2,'0');
  const dm = iso => { const d=new Date(iso); if(isNaN(d)) return ''; return p2(d.getDate())+'/'+p2(d.getMonth()+1)+'/'+d.getFullYear()+' '+p2(d.getHours())+':'+p2(d.getMinutes()); };
  const hl = (txt, words) => { let h = esc(txt); for(const w of words){ if(w.length<2) continue; try{ h = h.replace(new RegExp('('+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','gi'), '<mark style="background:#fdf0b8;color:inherit;padding:0 1px;border-radius:2px">$1</mark>'); }catch(_){} } return h; };

  $view.innerHTML = `
    <div style="max-width:980px">
      <div style="font-size:10.5px;font-weight:600;letter-spacing:2.5px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">TÖLVUPÓSTUR</div>
      <h1 style="margin:0 0 4px;font-family:var(--font-display);font-size:30px;font-weight:700;color:var(--ink)">Póstleit</h1>
      <div style="font-size:12px;color:var(--muted);margin-bottom:14px" id="pl-sub">Leitar í pósti allra vinnupósthólfa — efnislína, sendandi, viðtakandi og texti.</div>
      <div style="background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:14px 16px;box-shadow:var(--shadow-sm)">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="pl-q" type="search" placeholder="Leitarorð — t.d. nafn fyrirtækis, reikningsnúmer, heimilisfang…" autocomplete="off" style="${INP}flex:1 1 320px">
          <button id="pl-go" type="button" style="${BTN}border:1px solid var(--navy-dark);background:var(--navy-dark);color:#fff">🔎 Leita</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px">
          <select id="pl-acc" style="${INP}flex:1 1 240px;appearance:auto">${HOLF.map(h=>'<option value="'+esc(h[0])+'">'+esc(h[1])+'</option>').join('')}</select>
          <select id="pl-folder" style="${INP}flex:0 1 170px;appearance:auto"><option value="all">Innhólf + sent</option><option value="inbox">Aðeins innhólf</option><option value="sent">Aðeins sent</option></select>
          <input id="pl-sender" type="text" placeholder="Sendandi (nafn eða netfang)" autocomplete="off" style="${INP}flex:1 1 200px;font-size:12.5px">
        </div>
        <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-top:10px;font-size:12.5px;color:var(--ink-2)">
          <label style="display:flex;align-items:center;gap:6px">Frá <input id="pl-from" type="date" style="${INP}height:34px;font-size:12.5px"></label>
          <label style="display:flex;align-items:center;gap:6px">Til <input id="pl-to" type="date" style="${INP}height:34px;font-size:12.5px"></label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input id="pl-body" type="checkbox" style="width:16px;height:16px"> Leita líka í meginmáli</label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input id="pl-att" type="checkbox" style="width:16px;height:16px"> Aðeins með viðhengi</label>
        </div>
      </div>
      <div style="background:var(--card);border:1px solid var(--line);border-left:4px solid var(--gold);border-radius:var(--radius);padding:14px 16px;box-shadow:var(--shadow-sm);margin-top:12px">
        <div style="font-family:var(--font-display);font-size:16px;font-weight:700;color:var(--ink)">Póstsaga eftir kennitölu</div>
        <div style="font-size:12px;color:var(--muted);margin:2px 0 10px">Stimplaðu inn kennitölu — keyrslan leitar að <b>kennitölunni með og án bandstriks, nafni fyrirtækisins og heimilisfangi</b> í pósti eldklar@eldklar.is og bokhald@eldklar.is.</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="ps-kt" type="text" inputmode="numeric" placeholder="000000-0000" autocomplete="off" style="${INP}flex:0 1 200px;font-family:var(--font-mono)">
          <button id="ps-go" type="button" style="${BTN}border:1px solid var(--navy-dark);background:var(--navy-dark);color:#fff">🔎 Leita að öllu fjórum</button>
          <button id="ps-otengd" type="button" style="${BTN}border:1px solid var(--line-2);background:var(--card);color:var(--ink-2)">📋 Fyrirtæki í þjónustu án póstsögu</button>
        </div>
        <div id="ps-meta" style="font-size:12px;color:var(--muted);margin-top:10px"></div>
        <div id="ps-res" style="margin-top:8px"></div>
      </div>
      <div id="pl-meta" style="font-size:12px;color:var(--muted);margin:12px 2px 6px"></div>
      <div id="pl-res"></div>
      <div id="pl-more" style="text-align:center;margin-top:10px"></div>
    </div>`;

  const $ = id => $view.querySelector(id);
  $('#pl-acc').value = val.account||''; $('#pl-folder').value = val.folder||'all'; $('#pl-body').checked = val.body !== false; $('#pl-att').checked = !!val.att;
  let offset = 0, shown = 0;

  function rowHtml(m, words){
    const sent = m.folder === 'SENT';
    const hver = sent ? ('Til: '+(m.to_addresses||'')) : ((m.sender_name||'')+(m.sender_email?' <'+m.sender_email+'>':''));
    const att = Array.isArray(m.attachment_names) ? m.attachment_names : [];
    const gmail = /@gmail\.com$/i.test(m.account||'') && m.message_id ? 'https://mail.google.com/mail/u/?authuser='+encodeURIComponent(m.account)+'#search/rfc822msgid:'+encodeURIComponent(String(m.message_id).replace(/^<|>$/g,'')) : '';
    return '<details style="border-top:1px solid var(--line)"><summary style="list-style:none;cursor:pointer;padding:10px 16px;display:flex;gap:12px;align-items:flex-start">'
      + '<span style="font-size:17px;flex:0 0 auto;margin-top:1px">'+(sent?'📤':'📩')+'</span>'
      + '<span style="flex:1;min-width:0"><span style="display:block;font-weight:600;color:var(--ink);font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+hl(m.subject||'(án efnis)',words)+(m.has_attachment?' <span title="'+esc(att.join(', '))+'">📎</span>':'')+'</span>'
      + '<span style="display:block;font-size:11.5px;color:var(--ink-2);margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+hl(hver,words)+'</span>'
      + '<span style="display:block;font-size:11.5px;color:var(--muted);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+hl(String(m.snippet||'').slice(0,200),words)+'</span></span>'
      + '<span style="flex:0 0 auto;text-align:right;font-size:11px;color:var(--muted);white-space:nowrap" class="ky-num">'+esc(dm(m.received_at))+'<br><span style="opacity:.8">'+esc(m.account||'')+'</span></span></summary>'
      + '<div style="padding:4px 16px 14px 45px;font-size:12.5px;color:var(--ink-2);line-height:1.55">'
      + (att.length?'<div style="margin-bottom:6px">'+att.map(a=>'<span style="display:inline-block;background:var(--bg-2);border-radius:3px;padding:2px 8px;margin:0 4px 4px 0;font-size:11.5px">📎 '+esc(a)+'</span>').join('')+'</div>':'')
      + '<div style="white-space:pre-wrap;background:var(--bg-2);border-radius:8px;padding:10px 12px;max-height:320px;overflow:auto">'+hl(String(m.body_preview||m.snippet||'(enginn texti vistaður)'),words)+'</div>'
      + (sent?'':'<div style="margin-top:6px;font-size:11.5px;color:var(--muted)">Til: '+esc(m.to_addresses||'—')+'</div>')
      + (gmail?'<div style="margin-top:6px"><a href="'+esc(gmail)+'" target="_blank" rel="noopener" style="color:var(--gold-deep);font-weight:600;text-decoration:none">Opna í Gmail ↗</a></div>':'')
      + '</div></details>';
  }

  async function run(append){
    const res = $('#pl-res'), meta = $('#pl-meta'), more = $('#pl-more');
    const term = $('#pl-q').value.trim();
    val = { account: $('#pl-acc').value, folder: $('#pl-folder').value, body: $('#pl-body').checked, att: $('#pl-att').checked }; saveVal();
    const sender = $('#pl-sender').value.trim(), from = $('#pl-from').value, to = $('#pl-to').value;
    if(!term && !sender && !from && !to && !val.account){ meta.textContent = 'Sláðu inn leitarorð — eða veldu pósthólf, sendanda eða tímabil.'; return; }
    if(!append){ offset = 0; shown = 0; res.innerHTML = ''; }
    meta.textContent = 'Leita…'; more.innerHTML = '';
    try{
      const ps = new URLSearchParams({ q: term, folder: val.folder, limit: '50', offset: String(offset) });
      if(val.account) ps.set('account', val.account); if(sender) ps.set('sender', sender);
      if(from) ps.set('from', from); if(to) ps.set('to', to); if(val.body) ps.set('body','1'); if(val.att) ps.set('att','1');
      const r = await fetch('/api/postleit?'+ps.toString(), {cache:'no-store'}); const d = await r.json();
      if(!r.ok || d.error) throw new Error(d.error || ('HTTP '+r.status));
      const words = term.split(/\s+/).filter(Boolean);
      shown += d.count; offset += d.count;
      meta.innerHTML = '<b>'+shown+(d.more?'+':'')+'</b> '+(shown===1?'póstur':'póstar')+' · '+esc(val.account||'öll vinnupósthólf')+' · nýjast efst';
      if(!shown){ res.innerHTML = '<div style="background:var(--card);border:1px solid var(--line);border-radius:12px;padding:24px;text-align:center;color:var(--muted-2);font-style:italic">Ekkert fannst.'+(val.body?'':' Prófaðu að haka við „Leita líka í meginmáli".')+'</div>'; return; }
      const html = d.rows.map(m=>rowHtml(m,words)).join('');
      if(append){ res.querySelector('._pl-box').insertAdjacentHTML('beforeend', html); }
      else res.innerHTML = '<div class="_pl-box" style="background:var(--card);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;box-shadow:var(--shadow-sm)">'+html+'</div>';
      if(d.more){ more.innerHTML = '<button type="button" id="pl-next" style="'+BTN+'border:1px solid var(--line-2);background:var(--card);color:var(--ink-2)">Sýna næstu 50</button>'; $('#pl-next').addEventListener('click', ()=>run(true)); }
    }catch(e){ meta.textContent=''; res.innerHTML = '<div style="padding:20px;color:var(--red);background:var(--card);border:1px solid var(--red-line);border-radius:12px">'+esc(e.message||String(e))+'</div>'; }
  }
  $('#pl-go').addEventListener('click', ()=>run(false));
  ['#pl-q','#pl-sender'].forEach(id => $(id).addEventListener('keydown', e => { if(e.key==='Enter') run(false); }));
  // ferskleiki: hvenær brúin skilaði síðast pósti
  fetch('/api/data-sources-status',{cache:'no-store'}).then(r=>r.json()).then(d=>{ const s=(d.sources||[]).find(x=>x.key==='email'||x.key==='email_digest'); const sub=$('#pl-sub'); if(s&&s.newest_real&&sub) sub.textContent += ' Nýjasti póstur í safninu: '+dm(s.newest_real)+'.'; }).catch(()=>{});
  // ── Póstsaga eftir kennitölu (fjórir lyklar) + fyrirtæki án tengdrar póstsögu ──
  const LYKILL = l => { const k=String(l||''); const c = /^kt /.test(k) ? ['var(--green-bg)','var(--green)'] : /^nafn/.test(k) ? ['var(--info-bg)','var(--blue)'] : ['var(--warn-bg)','var(--warn)']; return '<span style="display:inline-block;background:'+c[0]+';color:'+c[1]+';border-radius:3px;padding:1px 7px;margin:2px 4px 0 0;font-size:10.5px;font-weight:700">'+esc(k)+'</span>'; };
  async function ktLeit(kt){
    const meta = $('#ps-meta'), res = $('#ps-res'); if(kt!=null) $('#ps-kt').value = kt;
    const v = $('#ps-kt').value.trim(); if(v.replace(/\D/g,'').length!==10){ meta.textContent = 'Kennitala þarf að vera 10 tölustafir.'; return; }
    meta.textContent = 'Leita að öllu fjórum…'; res.innerHTML = '';
    try{
      const r = await fetch('/api/postsaga?kt='+encodeURIComponent(v), {cache:'no-store'}); const d = await r.json();
      if(!r.ok || d.error) throw new Error(d.error||('HTTP '+r.status));
      const fy = d.fyrirtaeki||[];
      meta.innerHTML = '<b>'+d.count+'</b> '+(d.count===1?'póstur':'póstar')+' · leitað að: '+(d.leitad_ad||[]).map(x=>'<span class="ky-num" style="background:var(--bg-2);border-radius:3px;padding:1px 6px;margin-right:4px">'+esc(x)+'</span>').join('')
        + (fy.length?'':' · <span style="color:var(--warn)">kennitalan er ekki á fyrirtækjaskránni — aðeins leitað að kennitölunni sjálfri</span>');
      const stadir = fy.length ? '<div style="font-size:12px;color:var(--ink-2);margin-bottom:8px">'+fy.map(x=>'🏢 <b>'+esc(x.nafn)+'</b>'+(x.heimilisfang?' · '+esc(x.heimilisfang):'')+(x.otengt_med_post?' · <span style="color:var(--warn);font-weight:600">engin tengd póstsaga</span>':'')).join('<br>')+'</div>' : '';
      if(!d.count){ res.innerHTML = stadir+'<div style="padding:16px;text-align:center;color:var(--muted-2);font-style:italic;border:1px dashed var(--line-2);border-radius:8px">Ekkert fannst í pósthólfunum tveimur.</div>'; return; }
      res.innerHTML = stadir+'<div style="border:1px solid var(--line);border-radius:8px;overflow:hidden">'+d.rows.map(m=>{
        const sent = m.folder==='SENT';
        return '<div style="padding:9px 14px;border-top:1px solid var(--line);display:flex;gap:10px;align-items:flex-start"><span style="font-size:16px">'+(sent?'📤':'📩')+'</span>'
          + '<span style="flex:1;min-width:0"><span style="display:block;font-weight:600;font-size:13px;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(m.subject||'(án efnis)')+(m.has_attachment?' 📎':'')+'</span>'
          + '<span style="display:block;font-size:11.5px;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(sent?('Til: '+(m.to_addresses||'')):((m.sender_name||'')+' <'+(m.sender_email||'')+'>'))+'</span>'
          + '<span style="display:block">'+(m.lyklar||[]).map(LYKILL).join('')+'</span></span>'
          + '<span class="ky-num" style="flex:0 0 auto;text-align:right;font-size:11px;color:var(--muted);white-space:nowrap">'+esc(dm(m.received_at))+'<br><span style="opacity:.8">'+esc(m.account||'')+'</span></span></div>';
      }).join('')+'</div>';
    }catch(e){ meta.textContent=''; res.innerHTML = '<div style="padding:14px;color:var(--red);border:1px solid var(--red-line);border-radius:8px">'+esc(e.message||String(e))+'</div>'; }
  }
  async function otengdListi(){
    const meta = $('#ps-meta'), res = $('#ps-res'); meta.textContent = 'Sæki lista…'; res.innerHTML = '';
    try{
      const r = await fetch('/api/postsaga?otengd=1', {cache:'no-store'}); const d = await r.json();
      if(!r.ok || d.error) throw new Error(d.error||('HTTP '+r.status));
      const teikna = () => {
        const rows = (d.rows||[]).filter(x=>x.er_i_thjonustu);   // keyrslan naer adeins til fyrirtaekja i thjonustu (Agnar 18.09.2026)
        meta.innerHTML = '<b>'+rows.length+'</b> fyrirtæki <b>í þjónustu</b> án tengdrar póstsögu sem finnast samt í póstinum · reiknað '+esc(dm(d.reiknad))+' (endurreiknast á hverri nóttu)';
        const TH='padding:7px 10px;text-align:right;font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)', TD='padding:7px 10px;text-align:right;border-top:1px solid var(--line);font-size:12.5px;white-space:nowrap';
        const n = v => v ? '<b style="color:var(--ink)">'+v+'</b>' : '<span style="color:var(--muted-2)">—</span>';
        res.innerHTML = '<div style="border:1px solid var(--line);border-radius:8px;overflow:auto;max-height:520px"><table style="width:100%;border-collapse:collapse" class="ky-num"><thead><tr style="background:var(--tbl-header);position:sticky;top:0"><th style="'+TH+';text-align:left">Fyrirtæki</th><th style="'+TH+'">Kennitala</th><th style="'+TH+'" title="Póstar þar sem kennitalan stendur (með eða án bandstriks) — sterkasta vísbendingin">Kt</th><th style="'+TH+'">Nafn</th><th style="'+TH+'" title="Heimilisfang — veikasta vísbendingin; sama hús getur hýst fleiri">Heimilisf.</th><th style="'+TH+'">Síðast</th><th style="'+TH+'"></th></tr></thead><tbody>'
          + rows.map(x=>'<tr><td style="'+TD+';text-align:left;white-space:normal;font-family:var(--font-body,inherit);font-weight:600;color:var(--ink)">'+esc(x.nafn)+'<div style="font-weight:400;font-size:11px;color:var(--muted)">'+esc(x.heimilisfang||'')+'</div></td><td style="'+TD+'">'+esc(x.kennitala||'')+'</td><td style="'+TD+'">'+n(x.kt_hit)+'</td><td style="'+TD+'">'+n(x.nafn_hit)+'</td><td style="'+TD+'">'+n(x.addr_hit)+'</td><td style="'+TD+';color:var(--muted)">'+esc(dm(x.sidast).slice(0,10))+'</td><td style="'+TD+'"><button type="button" data-ps-kt="'+esc(x.kennitala||'')+'" style="padding:3px 9px;border:1px solid var(--line-2);border-radius:4px;background:var(--card);cursor:pointer;font:inherit;font-size:11.5px;font-weight:600;color:var(--gold-deep)">Skoða</button></td></tr>').join('')
          + '</tbody></table></div>';
        res.querySelectorAll('[data-ps-kt]').forEach(b => b.addEventListener('click', () => ktLeit(b.dataset.psKt)));
      };
      teikna();
    }catch(e){ meta.textContent=''; res.innerHTML = '<div style="padding:14px;color:var(--red);border:1px solid var(--red-line);border-radius:8px">'+esc(e.message||String(e))+'</div>'; }
  }
  $('#ps-go').addEventListener('click', ()=>ktLeit());
  $('#ps-kt').addEventListener('keydown', e => { if(e.key==='Enter') ktLeit(); });
  $('#ps-otengd').addEventListener('click', otengdListi);
  // 16.11.2026: djúptenging úr Viðskiptavinum (Samskipti → „Allur póstur greiðandans"): __bhOpna.postleit_kt keyrir Póstsögu
  // eftir kennitölu, __bhOpna.postleit_q keyrir venjulega leit. Síðubreyta (ekki vafralykill), eytt um leið og hún er lesin.
  let _djupt = false;
  try { const o = window.__bhOpna || {};
    if (o.postleit_kt) { const k = o.postleit_kt; delete o.postleit_kt; _djupt = true; ktLeit(k); setTimeout(()=>{ try{ $('#ps-kt').scrollIntoView({ block:'center' }); }catch(_){} }, 150); }
    else if (o.postleit_q) { $('#pl-q').value = o.postleit_q; delete o.postleit_q; _djupt = true; run(false); }
  } catch(_){}
  setTimeout(()=>{ try{ if(!_djupt) $('#pl-q').focus(); }catch(_){} }, 60);
}
