import {isExpenseDocument,firmKey} from './gogn.js'
const labels={brunaholf:'Brunahólf',slokkvitaeki:'Slökkvitæki'}
const $=s=>document.querySelector(s)
const limit=4*1024*1024
async function request(action,args={}){
 const r=await fetch('/api/heimdall-drive',{method:'POST',headers:{'Content-Type':'application/json','X-Heimdall':'1'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({action,...args})})
 const result=await r.json().catch(()=>({error:'Engin tenging við Brunahólf.'}))
 if(!r.ok||result.error)throw Error(result.error||'Ekki tókst að tengjast.')
 return result
}
function base64(blob){return new Promise((resolve,reject)=>{const f=new FileReader();f.onload=()=>resolve(f.result.split(',')[1]);f.onerror=()=>reject(f.error);f.readAsDataURL(blob)})}
export function drivePanel({title,btn}){
 return '<section class="panel pane drive">'+title('Google Drive','Cloud')+btn('driveSource','Inntak félags','Cloud','sourceLink')+'<p>Stjórnendur geta sótt skjöl úr Heimdall / Innbox og vistað staðfesta kostnaðarreikninga í bókhaldsmöppu kaupandafélagsins. Hámark 4 MB á skjal.</p><div class="actions wrap">'+btn('driveStatus','Prófa tengingu','RefreshCw')+'<a href="/adgangar.html?next=%2Fheimdall%2F">Innskráning í Brunahólf</a></div><div id="driveStatus"></div></section>'
}
export async function drive(action,el,{d,btn,esc,modal,dialog,get,save,prefs,savePrefs,processFiles,render,flash,nameOf,rows}){
 if(action==='driveSource')return sourceBrowser({btn,esc,modal,dialog,processFiles,rows,flash},/slökkvitæki/i.test(prefs.company)?'slokkvitaeki':'brunaholf')
 const label=$('#driveStatus')
 const status=msg=>{if(label)label.textContent=msg;else flash(msg)}
 el.disabled=true
 try{
 if(action==='driveStatus'||action==='driveCreate'){
  if(action==='driveCreate'&&!confirm('Stofna möppuna Heimdall / Innbox á Google Drive?'))return
  status('Athuga tengingu…')
  const result=await request(action==='driveCreate'?'createInbox':'status')
  const companies=result.output.map(o=>labels[o.key]+' ehf.')
  prefs.companies=[...new Set([...prefs.companies,...companies])]
  await savePrefs()
  label.innerHTML='<p><b>Tenging virk</b> · '+(result.inbox?'Heimdall / Innbox':'Innhólf vantar')+'</p><p>Úttak · '+(result.output.map(o=>esc(o.label)).join(' og ')||'Engin ársmappa fannst')+'</p>'+(result.inbox?btn('driveList','Skoða innhólf','Inbox','primary'):btn('driveCreate','Stofna innhólf','Plus'))
 }else if(action==='driveList'){
  const {files}=await request('list')
  if(!files.length)return flash('Engin skjöl í innhólfi.')
  modal('<h2>Heimdall / Innbox</h2><p>Nýjustu skjölin, allt að 100. Veldu skjal til að lesa á þessu tæki.</p><div class="incoming">'+files.map(f=>btn('driveRead',f.name+(f.large?' · yfir 4 MB':''),'FileText','',f.large?'disabled':'data-key="'+esc(f.id)+'"')).join('')+'</div>')
 }else if(action==='driveRead'){
  const r=await request('read',{id:el.dataset.key})
  const file=new File([Uint8Array.from(atob(r.data),c=>c.charCodeAt(0))],r.name,{type:r.mime})
  dialog.close();await processFiles([file])
 }else if(action==='driveSend'){
  if(!d||d.demo)throw Error('Veldu eigið skjal.')
  const yr=d.date?.slice(0,4)
  const key=firmKey(d.company)
  modal('<h2>Vista afrit á Google Drive</h2><p>Frumritið helst óbreytt. Stjórnandaaðgangur í Brunahólfi er nauðsynlegur.</p>'+btn('driveInbox','Heimdall / Innbox','Inbox','primary')+(isExpenseDocument(d)&&yr?'<p>Veldu bókhaldsmöppu fyrir samþykktan kostnaðarreikning.</p><label>Félag<select id="driveCompany"><option value="">Veldu félag</option>'+Object.keys(labels).filter(k=>k===key).map(k=>'<option value="'+k+'" selected>'+labels[k]+' '+esc(yr)+'</option>').join('')+'</select></label>'+btn('driveOutput','Vista í bókhaldsmöppu','Upload','primary'):'<p>Aðeins staðfestir innkaupareikningar með réttu kaupandafélagi og dagsetningu fara í kostnaðarmöppu. Sölureikninga, skýrslur og óviss skjöl má geyma í innhólfi eða sækja á tæki.</p>')+'<p id="driveStatus" role="status"></p>')
 }else if(action==='driveInbox'||action==='driveOutput'){
  const file=await get('files',d.id)
  if(file.size>limit)throw Error('Hámark í Drive-tengingu er 4 MB. Sæktu skjalið og vistaðu það handvirkt.')
  const output=action==='driveOutput',company=$('#driveCompany')?.value,year=d.date?.slice(0,4)
  if(output&&(!isExpenseDocument(d)||!year||!company||firmKey(d.company)!==company))throw Error('Staðfestu fyrst kostnaðarreikning, dagsetningu og rétt kaupandafélag.')
  const destination=output?'output':'inbox',name=output?nameOf(d):d.original.replace(/[/\\\x00-\x1F]/g,'-').replace(/\.[^.]+$/,'').slice(0,145)+'.'+d.ext
  if(!confirm('Vista '+name+' í '+(output?labels[company]+' '+year:'Heimdall / Innbox')+'?'))return
  status('Vista afrit…')
  const result=await request('upload',{destination,name,company,year,data:await base64(file)})
  dialog.close();flash('Afrit vistað í '+result.folder)
 }
 }catch(e){status(e.message)}finally{el.disabled=false}
}

async function sourceBrowser(ctx,sourceCompany){
 const {btn,esc,modal,dialog,processFiles,rows,flash}=ctx
 modal('<h2>Inntak frá Google Drive</h2><label>Félag<select id="sourceFirm">'+Object.entries(labels).map(([k,t])=>'<option value="'+k+'" '+(k===sourceCompany?'selected':'')+'>'+t+'</option>').join('')+'</select></label><a href="./fjarmal.html?tab=stilla&company='+sourceCompany+'">Stilla möppur</a><div id="sourceBox"></div>')
 $('#sourceFirm').onchange=e=>sourceBrowser(ctx,e.target.value)
 const box=$('#sourceBox')
 const known=new Set(rows.map(d=>d.id)),history=['']
 const active=()=>dialog.open&&box.isConnected
 const notice=message=>{box.textContent=message}
 const page=async pageToken=>request('sourceList',{pageToken,sourceCompany})
 const fail=e=>{
  if(active())box.innerHTML='<p role="alert">'+esc(e.message)+'</p><a href="/adgangar.html?next=%2Fheimdall%2F">Innskráning í Brunahólf</a>'
 }
 async function open(){
  notice('Sæki skráalista af Google Drive…')
  const result=await page(history.at(-1))
  if(!active())return
  const entries=result.files
  box.innerHTML='<p>Veldu skjöl til að lesa og geyma í þessum vafra. Frumrit á Google Drive haldast óbreytt.</p>'+
   '<div class="split"><label class="check"><input type="checkbox" id="allOnPage">Velja síðu</label><small>Síða '+history.length+'</small></div>'+
   '<div class="sourceFiles">'+(entries.map((f,i)=>{
    const seen=known.has(f.hash)
    return '<label><input type="checkbox" value="'+i+'" '+(f.large||seen?'disabled':'')+'><span>'+esc(f.name)+'</span><small>'+(seen?'Lesið':f.large?'Yfir 4 MB':Math.ceil(f.size/1024)+' KB')+'</small></label>'
   }).join('')||'<p>Engin aðgengileg skjöl á þessari síðu.</p>')+'</div>'+
   '<div class="split"><button type="button" class="link" id="prevPage" '+(history.length===1?'disabled':'')+'>Fyrri síða</button><button type="button" class="link" id="nextPage" '+(!result.next?'disabled':'')+'>Næsta síða</button></div>'+
   '<button type="button" class="primary" id="readSome" disabled>Lesa valin</button><button type="button" class="link" id="readAll">Lesa öll ný skjöl í möppunni</button>'
  const inputs=[...box.querySelectorAll('.sourceFiles input:enabled')],all=$('#allOnPage'),some=$('#readSome')
  const selected=()=>inputs.filter(node=>node.checked).map(node=>entries[node.value])
  function update(){
   const n=selected().length
   some.disabled=!n;some.textContent=n?'Lesa valin ('+n+')':'Lesa valin'
   all.disabled=!inputs.length;all.checked=n>0&&n===inputs.length;all.indeterminate=n>0&&n<inputs.length
  }
  for(const node of inputs)node.onchange=update
  all.onchange=()=>{inputs.forEach(node=>node.checked=all.checked);update()}
  update()
  $('#prevPage').onclick=()=>{history.pop();open().catch(fail)}
  $('#nextPage').onclick=()=>{history.push(result.next);open().catch(fail)}
  some.onclick=()=>read({files:selected()}).catch(fail)
  $('#readAll').onclick=()=>{
   if(confirm('Lesa öll ný skjöl fyrir '+labels[sourceCompany]+' á þetta tæki? Stærri skjölum en 4 MB verður sleppt. Haltu glugganum opnum meðan á lestri stendur.'))read().catch(fail)
  }
 }
 async function read(selected){
  let done=0,failed=0,skipped=0
  box.innerHTML='<p id="sourceProgress" role="status"></p>'+btn('close','Stöðva','X','link')
  const info=$('#sourceProgress')
  info.textContent='Sæki skjöl…'
  let result=selected||await page('')
  while(active()){
   for(const file of result.files){
    if(!active())return
    if(file.large||known.has(file.hash)){skipped++;continue}
    info.textContent='Lesið '+done+' · '+file.name
    const r=await request('sourceRead',{id:file.id,sourceCompany})
    if(!active())return
    const input=new File([Uint8Array.from(atob(r.data),c=>c.charCodeAt(0))],r.name,{type:r.mime})
    const count=rows.length
    await processFiles([input],{company:labels[sourceCompany]+' ehf.'})
    if(count!==rows.length){done++;known.add(rows[0].id)}
    else if(!file.hash||rows.some(d=>d.id===file.hash))skipped++
    else failed++
   }
   if(!result.next||!active())break
   result=await page(result.next)
  }
  if(!active())return
  dialog.close();flash('Lesin skjöl · '+done+(skipped?' · Sleppt '+skipped:'')+(failed?' · Mistókst '+failed:''))
 }
 await open().catch(fail)
}
