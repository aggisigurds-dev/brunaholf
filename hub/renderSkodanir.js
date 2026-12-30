/* hub/renderSkodanir.js — kóði hubbsins, fluttur úr index.html (tools/kljufa-hub.cjs). Hlaðin á undan kjarnanum í index.html:
   hér mega AÐEINS vera fallaskilgreiningar, ekkert má keyra á efsta stigi (state er ekki til enn). Línan „//§ nafn“ byrjar hvert fall —
   láttu hana standa. ?v= í index.html er endurreiknað sjálfkrafa í birtingu. */
//§ renderSkodanir

/* ── Skoðanir ────────────────────────────────────────────────────────────
 * Aggi's viewer for remote ársskoðun submissions. Reads /api/skoda?list=1,
 * shows a list of received submissions; click → modal with full form_data +
 * customer signature. „📨 Senda link" creates a new invite + copies URL.
 * Pairs with /skoda.html (public fill page) + /api/skoda (backend).
 */
function renderSkodanir(t){
  const card='background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px 18px;box-shadow:0 1px 2px rgba(15,23,42,.04);margin-bottom:14px';
  const btn='padding:10px 14px;border:1px solid var(--edge);background:#fff;border-radius:8px;font-size:13.5px;cursor:pointer;font-weight:600';
  const btnPrimary='padding:10px 16px;border:none;background:var(--ink);color:#fff;border-radius:8px;font-size:13.5px;cursor:pointer;font-weight:700';
  const inp='padding:9px 11px;border:1px solid var(--edge);border-radius:8px;font:inherit;font-size:13.5px;width:100%';

  $view.innerHTML = `
    <div style="${card}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div>
          <div style="font-size:18px;font-weight:750">📋 Skoðanir — móttekið frá starfsmönnum</div>
          <div style="color:var(--muted);font-size:13px;margin-top:2px">Tokenized fyllingar‐tenglar fyrir ársskoðun brunakerfa.</div>
        </div>
        <div style="display:flex;gap:8px">
          <button id="skodNew" style="${btnPrimary}">📨 Senda nýjan link</button>
          <button id="skodReload" style="${btn}">↻ Endurnýja</button>
        </div>
      </div>
    </div>

    <div style="${card}" id="skodNewBox" style="display:none"></div>

    <div style="${card}">
      <div id="skodListBox" style="font-size:14px;color:var(--muted)">Hleður…</div>
    </div>

    <div id="skodModalBox"></div>
  `;

  const $list = $view.querySelector('#skodListBox');
  const $newBox = $view.querySelector('#skodNewBox');
  const $modal = $view.querySelector('#skodModalBox');

  function escH(s){
    return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function fmtTs(s){
    if(!s) return '—';
    try{ const d=new Date(s); return d.toLocaleString('is-IS'); }catch(_){ return s; }
  }

  async function load(){
    $list.textContent='Hleður…';
    try{
      const r = await fetch('/api/skoda?list=1');
      const j = await r.json();
      if(!r.ok){ $list.textContent='Villa: '+(j.error||r.status); return; }
      renderList(j.submissions||[]);
    }catch(e){
      $list.textContent='Netvilla: '+(e.message||e);
    }
  }

  function renderList(rows){
    if(!rows.length){
      $list.innerHTML='<div style="text-align:center;padding:30px;color:var(--muted)">Engar skoðanir mótteknar enn. Smelltu „📨 Senda nýjan link" til að senda fyrsta tengilinn.</div>';
      return;
    }
    $list.innerHTML = `
      <div style="overflow-x:auto;-webkit-overflow-scrolling:touch"><table style="width:100%;border-collapse:collapse;font-size:13.5px">
        <thead>
          <tr style="background:var(--tbl-header);text-align:left">
            <th style="padding:8px 10px;border-bottom:1px solid var(--line)">Móttekið</th>
            <th style="padding:8px 10px;border-bottom:1px solid var(--line)">Verkkaupi</th>
            <th style="padding:8px 10px;border-bottom:1px solid var(--line)">Kt</th>
            <th style="padding:8px 10px;border-bottom:1px solid var(--line)">Heimilisfang</th>
            <th style="padding:8px 10px;border-bottom:1px solid var(--line)">Skilað af</th>
            <th style="padding:8px 10px;border-bottom:1px solid var(--line);text-align:right">Aðgerðir</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r=>{
            const inv = r.invite||{};
            return `
              <tr data-id="${escH(r.id)}" style="border-bottom:1px solid var(--bg-2)">
                <td style="padding:8px 10px">${escH(fmtTs(r.submitted_at))}</td>
                <td style="padding:8px 10px;font-weight:600">${escH(inv.verkkaupi||'—')}</td>
                <td style="padding:8px 10px;color:var(--muted)">${escH(inv.kennitala||'—')}</td>
                <td style="padding:8px 10px;color:var(--muted)">${escH(inv.heimilisfang||'—')}</td>
                <td style="padding:8px 10px;color:var(--muted)">${escH(r.submitter_name||'—')}</td>
                <td style="padding:8px 10px;text-align:right;white-space:nowrap">
                  <button class="skodView" data-id="${escH(r.id)}" style="${btn};padding:6px 10px;font-size:12.5px">🔍 Skoða</button>
                  <button class="skodMail" data-id="${escH(r.id)}" style="${btn};padding:6px 10px;font-size:12.5px">✉️ Pósta</button>
                </td>
              </tr>`;
          }).join('')}
        </tbody>
      </table></div>
    `;
    $list.querySelectorAll('.skodView').forEach(b=>{
      b.onclick = () => openSubmission(b.getAttribute('data-id'));
    });
    $list.querySelectorAll('.skodMail').forEach(b=>{
      b.onclick = () => emailSubmission(b.getAttribute('data-id'));
    });
  }

  async function openSubmission(id){
    $modal.innerHTML = `<div style="position:fixed;inset:0;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;z-index:1000;padding:20px">
      <div style="background:#fff;border-radius:14px;max-width:880px;width:100%;max-height:90vh;overflow:auto;padding:24px">
        <div id="skodModalBody">Hleður…</div>
      </div>
    </div>`;
    $modal.querySelector('div').onclick=(e)=>{ if(e.target===$modal.querySelector('div')) $modal.innerHTML=''; };
    try{
      const r = await fetch('/api/skoda?submission='+encodeURIComponent(id));
      const j = await r.json();
      if(!r.ok){ $modal.querySelector('#skodModalBody').textContent='Villa: '+(j.error||r.status); return; }
      renderSubmission(j.submission);
    }catch(e){
      $modal.querySelector('#skodModalBody').textContent='Netvilla: '+(e.message||e);
    }
  }

  function renderSubmission(s){
    const inv = s.invite || {};
    const fields = (s.form_data && s.form_data.fields) || {};
    const checks = (s.form_data && s.form_data.checks) || {};
    const ROW_LABELS = {
      a1:'Analog gildi lesin og yfirfarin á stjórnstöð', a2:'Skynjarar prófaðir frá stöð',
      a3:'Lampaprófun', a4:'Bilun ef skynjararás er rofin', a5:'Bilun ef aðvörunarrás er rofin',
      a6:'Bilun frá aðalaflgjafa ath.', a7:'Bilun frá varaaflgjafa ath.',
      a8:'Hleðsluspenna og straumnotkun mæld', a9:'Prófun útganga',
      a10:'Merkingar, þjónustubók og yfirlitsmynd í lagi', a11:'Rafhlöður (merking/dagsetning)',
      b1:'Reykskynjarar prófaðir með gasi', b2:'Hitaskynjarar prófaðir með hitagjafa',
      b3:'Prófun á öllum handboðum', b4:'Bilun þegar skynjari er fjarlægður',
      b5:'Gaumljós athuguð', b6:'Bjöllur (hljóðprófun)', b7:'Hurðaseglar',
      b8:'Textar lesnir saman við númer og staðsetn.',
      b9:'Stýribúnaður (loftræsting, reyklúgur, sprinkler o.fl.)',
      c1:'Athuga hvort textar og boð skili sér',
      c2:'Merking á þjónustubók og yfirlitsmynd í lagi',
      d1:'Skilar brunaboð sér frá hverri rás', d2:'Skila bilunarboð sér',
      d3:'Skynjari tekinn úr sökkli', d4:'Ath útkallsleiðbeiningar og tengiliði',
    };
    const stateBadge = (st) => {
      if (st==='ok')  return '<span style="background:var(--green-bg);color:var(--green);font-weight:700;padding:2px 8px;border-radius:5px">✓ Í lagi</span>';
      if (st==='bad') return '<span style="background:var(--red-bg);color:var(--red-dark);font-weight:700;padding:2px 8px;border-radius:5px">✗ Ólagi</span>';
      return '<span style="color:var(--muted-2)">—</span>';
    };
    $modal.querySelector('#skodModalBody').innerHTML = `
      <style>@media print { #skodPrintHide { display:none !important; } }</style>
      <div id="skodPrintHide" style="display:flex;justify-content:space-between;gap:10px;margin-bottom:16px">
        <div style="font-size:18px;font-weight:750">Skoðun · ${escH(inv.verkkaupi||'')}</div>
        <div style="display:flex;gap:6px">
          <button id="skodPrenta" style="${btn}">🖨 Prenta / PDF</button>
          <button onclick="document.getElementById('skodModalBox').innerHTML=''" style="${btn}">Loka</button>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;background:var(--tbl-header);padding:12px;border-radius:8px;font-size:13.5px;margin-bottom:14px">
        <div><b>Verkkaupi:</b> ${escH(inv.verkkaupi||'—')}</div>
        <div><b>Kennitala:</b> ${escH(inv.kennitala||'—')}</div>
        <div><b>Heimilisfang:</b> ${escH(inv.heimilisfang||'—')}</div>
        <div><b>Póstnr:</b> ${escH(inv.postnumer||'—')}</div>
        <div><b>Tengiliður:</b> ${escH(inv.tengilidur||'—')}</div>
        <div><b>Sími:</b> ${escH(inv.simi||'—')}</div>
        <div><b>Dags:</b> ${escH(fields.dagsetning||'—')}</div>
        <div><b>Prófun:</b> ${escH(fields.profunarsvid||'—')}</div>
        <div><b>Tegund kerfis:</b> ${escH(fields.tegund_kerfis||'—')}</div>
        <div><b>Næsta skoðun:</b> ${escH(fields.naesta_skodun||'—')}</div>
        <div><b>Prófun framkv. af:</b> ${escH(fields.profun_af||'—')}</div>
        <div><b>Móttekið:</b> ${escH(fmtTs(s.submitted_at))}</div>
      </div>
      <div style="overflow-x:auto;-webkit-overflow-scrolling:touch"><table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:14px">
        <thead><tr style="background:var(--bg-2);text-align:left">
          <th style="padding:6px 8px;border-bottom:1px solid var(--line)">Heiti</th>
          <th style="padding:6px 8px;border-bottom:1px solid var(--line);width:120px">Niðurstaða</th>
          <th style="padding:6px 8px;border-bottom:1px solid var(--line)">Athugasemd</th>
        </tr></thead>
        <tbody>
          ${Object.keys(ROW_LABELS).map(k=>{
            const c = checks[k] || {};
            return `<tr style="border-bottom:1px solid var(--bg-2)">
              <td style="padding:5px 8px">${escH(ROW_LABELS[k])}</td>
              <td style="padding:5px 8px">${stateBadge(c.state)}</td>
              <td style="padding:5px 8px;color:var(--ink-2)">${escH(c.note||'')}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table></div>
      ${fields.athugasemdir ? `<div style="margin-bottom:14px"><b>Athugasemdir:</b><br><div style="border:1px solid var(--line);padding:10px;border-radius:6px;white-space:pre-wrap;margin-top:4px">${escH(fields.athugasemdir)}</div></div>` : ''}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:18px">
        <div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:4px;font-weight:600">Undirritun verkkaupa</div>
          ${s.signature_customer ? `<img src="${escH(s.signature_customer)}" style="max-width:100%;max-height:120px;border:1px solid var(--line);border-radius:6px;background:#fff">` : '<div style="color:var(--muted-2);font-style:italic">— ekki undirritað —</div>'}
        </div>
        <div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:4px;font-weight:600">Skilað af</div>
          <div>${escH(s.submitter_name||'—')}</div>
          <div style="color:var(--muted);font-size:12px">${escH(s.submitter_email||'')}</div>
        </div>
      </div>
    `;
    // Prenttakkinn (30.12.2026): skoðunin prentast sem sérskjal í nýja skjalaútlitinu. Bregðist það, eða loki vafrinn sprettiglugganum,
    // prentast glugginn sjálfur eins og áður (window.print), svo prentunin stoppar aldrei á útlitinu.
    const pb = $modal.querySelector('#skodPrenta');
    if(pb) pb.onclick = () => {
      let nytt = false;
      try { nytt = snidPrenta('Brunakerfi skoðun', S => S.skjal({ titill:'Brunakerfi skoðun — '+(inv.verkkaupi||''), sidur:[snidSkodunSida(S, s, ROW_LABELS, fmtTs(s.submitted_at))], css:snidBhCss() }), true); } catch(_){}
      if(!nytt) window.print();
    };
  }

  async function emailSubmission(id){
    // Open a draft mailto with a summary link. Real Gmail-draft + PDF is future work.
    try{
      const r = await fetch('/api/skoda?submission='+encodeURIComponent(id));
      const j = await r.json();
      if(!r.ok){ alert('Villa: '+(j.error||r.status)); return; }
      const s = j.submission;
      const inv = s.invite || {};
      const subj = encodeURIComponent('Brunakerfi skoðun — ' + (inv.verkkaupi||''));
      const body = encodeURIComponent('Móttekið ' + fmtTs(s.submitted_at) +
        '\\nVerkkaupi: ' + (inv.verkkaupi||'') +
        '\\nKt: ' + (inv.kennitala||'') +
        '\\nHeimilisfang: ' + (inv.heimilisfang||'') +
        '\\n\\nOpnaðu skoðanir-flipa á hub-num til að sjá fulla skýrslu og prenta PDF.');
      window.location.href = 'mailto:?subject=' + subj + '&body=' + body;
    }catch(e){ alert('Netvilla: '+(e.message||e)); }
  }

  function showNewForm(){
    $newBox.style.display='block';
    $newBox.innerHTML = `
      <div style="font-size:15px;font-weight:700;margin-bottom:10px">📨 Senda nýjan skoðunar‐link</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div><label style="display:block;font-size:12px;color:var(--muted);margin-bottom:3px">Verkkaupi *</label><input id="ni_verkkaupi" style="${inp}" placeholder="t.d. Bílabúð Benna"></div>
        <div><label style="display:block;font-size:12px;color:var(--muted);margin-bottom:3px">Kennitala</label><input id="ni_kennitala" style="${inp}" placeholder="000000-0000"></div>
        <div><label style="display:block;font-size:12px;color:var(--muted);margin-bottom:3px">Heimilisfang</label><input id="ni_heimilisfang" style="${inp}" placeholder="t.d. Krókháls 41"></div>
        <div><label style="display:block;font-size:12px;color:var(--muted);margin-bottom:3px">Póstnúmer</label><input id="ni_postnr" style="${inp}" placeholder="t.d. 110"></div>
        <div><label style="display:block;font-size:12px;color:var(--muted);margin-bottom:3px">Tengiliður</label><input id="ni_tengilidur" style="${inp}"></div>
        <div><label style="display:block;font-size:12px;color:var(--muted);margin-bottom:3px">Sími</label><input id="ni_simi" style="${inp}"></div>
      </div>
      <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end">
        <button id="niCancel" style="${btn}">Hætta við</button>
        <button id="niCreate" style="${btnPrimary}">Búa til link</button>
      </div>
      <div id="niResult"></div>
    `;
    $newBox.querySelector('#niCancel').onclick=()=>{ $newBox.style.display='none'; $newBox.innerHTML=''; };
    $newBox.querySelector('#niCreate').onclick=createInvite;
  }

  async function createInvite(){
    const v = id => $newBox.querySelector('#ni_'+id)?.value.trim() || '';
    const verkkaupi = v('verkkaupi');
    if(!verkkaupi){ alert('Verkkaupi vantar'); return; }
    const body = {
      action: 'invite',
      verkkaupi,
      kennitala: v('kennitala'),
      heimilisfang: v('heimilisfang'),
      postnumer: v('postnr'),
      tengilidur: v('tengilidur'),
      simi: v('simi'),
    };
    try{
      const r = await fetch('/api/skoda', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify(body),
      });
      const j = await r.json();
      if(!r.ok){ alert('Villa: '+(j.error||r.status)); return; }
      const url = j.url;
      const out = $newBox.querySelector('#niResult');
      out.innerHTML = `
        <div style="margin-top:14px;padding:12px;background:var(--green-bg);border:1px solid var(--green-line);border-radius:8px">
          <div style="font-weight:700;margin-bottom:6px">✅ Tengill tilbúinn</div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <input value="${escH(url)}" readonly style="${inp};font-family:monospace;font-size:12px;flex:1;min-width:240px" id="niUrl">
            <button id="niCopy" style="${btn}">📋 Afrita</button>
            <button id="niMail" style="${btn}">✉️ Opna Gmail</button>
          </div>
          <div style="color:var(--ink-2);font-size:12px;margin-top:8px">Tengillinn gildir í 14 daga og virkar bara einu sinni.</div>
        </div>`;
      out.querySelector('#niCopy').onclick=()=>{
        out.querySelector('#niUrl').select();
        navigator.clipboard?.writeText(url);
        out.querySelector('#niCopy').textContent='Afritað ✓';
      };
      out.querySelector('#niMail').onclick=()=>{
        const subj=encodeURIComponent('Brunakerfi skoðun — '+verkkaupi);
        const txt=encodeURIComponent('Sæll/sæl,\\n\\nHér er tengill til að fylla út árlega skoðun á brunakerfinu hjá '+verkkaupi+':\\n\\n'+url+'\\n\\nGildir í 14 daga.\\n\\nKveðja,\\nSlökkvitæki ehf');
        window.location.href='mailto:?subject='+subj+'&body='+txt;
      };
    }catch(e){ alert('Netvilla: '+(e.message||e)); }
  }

  $view.querySelector('#skodNew').onclick = showNewForm;
  $view.querySelector('#skodReload').onclick = load;
  load();
}
