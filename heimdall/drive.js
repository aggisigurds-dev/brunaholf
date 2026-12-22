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
 return '<section class="panel pane drive">'+title('Google Drive','Cloud')+'<p>Stjórnendur geta sótt skjöl úr Heimdall / Innbox og vistað samþykkt afrit í bókhaldsmöppu félagsins. Hámark 4 MB á skjal.</p><div class="actions wrap">'+btn('driveStatus','Prófa tengingu','RefreshCw')+'<a href="/" target="_blank" rel="noopener">Innskráning í Brunahólf</a></div><div id="driveStatus"></div></section>'
}
export async function drive(action,el,{d,btn,esc,modal,dialog,get,save,prefs,savePrefs,processFiles,render,flash,nameOf}){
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
  const key=Object.keys(labels).find(k=>d.company?.toLowerCase().startsWith(labels[k].toLowerCase()))
  modal('<h2>Vista afrit á Google Drive</h2><p>Frumritið helst óbreytt. Stjórnandaaðgangur í Brunahólfi er nauðsynlegur.</p>'+btn('driveInbox','Heimdall / Innbox','Inbox','primary')+(d.done&&yr?'<p>Veldu bókhaldsmöppu fyrir samþykkt skjal.</p><label>Félag<select id="driveCompany"><option value="">Veldu félag</option>'+Object.keys(labels).map(k=>'<option value="'+k+'" '+(k===key?'selected':'')+'>'+labels[k]+' '+esc(yr)+'</option>').join('')+'</select></label>'+btn('driveOutput','Vista í bókhaldsmöppu','Upload','primary'):'<p>Til að velja bókhaldsmöppu þarf að samþykkja skjalið með dagsetningu.</p>')+'<p id="driveStatus" role="status"></p>')
 }else if(action==='driveInbox'||action==='driveOutput'){
  const file=await get('files',d.id)
  if(file.size>limit)throw Error('Hámark í Drive-tengingu er 4 MB. Sæktu skjalið og vistaðu það handvirkt.')
  const output=action==='driveOutput',company=$('#driveCompany')?.value,year=d.date?.slice(0,4)
  if(output&&(!d.done||!year||!company))throw Error('Veldu félag og dagsetningu.')
  const destination=output?'output':'inbox',name=output?nameOf(d):d.original.replace(/[/\\\x00-\x1F]/g,'-').replace(/\.[^.]+$/,'').slice(0,145)+'.'+d.ext
  if(!confirm('Vista '+name+' í '+(output?labels[company]+' '+year:'Heimdall / Innbox')+'?'))return
  status('Vista afrit…')
  const result=await request('upload',{destination,name,company,year,data:await base64(file)})
  dialog.close();flash('Afrit vistað í '+result.folder)
 }
 }catch(e){status(e.message)}finally{el.disabled=false}
}
