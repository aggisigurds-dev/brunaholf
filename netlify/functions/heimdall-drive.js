'use strict';
// Keep tokens on the server. There is no generic Drive proxy or user-provided folder ID.
const { randomUUID,createHash }=require('node:crypto')
const typeFolder='application/vnd.google-apps.folder'
const types={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg','image/webp':'webp'}
const max=4*1024*1024
const named={brunaholf:'Brunahólf',slokkvitaeki:'Slökkvitæki'}
const json=(code,data)=>({statusCode:code,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'},body:JSON.stringify(data)})
function fail(msg,status=400){throw Object.assign(new Error(msg),{status,publicMessage:msg})}
const quoted=s=>"'"+String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'"
const fields='id,name,mimeType,size,parents,trashed,ownedByMe,shared,sha256Checksum,appProperties'
// From 2026 on cost folders are separated by verified buyer company. Never fall back to the mixed source folders for those years.
// Older years retain the previous naming convention only when there is no structured cost parent.
async function resolveCostFolder(folder,company,year){
 if(!Object.hasOwn(named,company)||!/^20\d\d$/.test(String(year)))fail('Veldu félag og rétt reikningsár.')
 const root=await folder('root','---Master-- reikningar bokhald')
 if(!root)return null
 const cost=await folder(root.id,'Kostnaðarreikningar '+year)
 if(cost)return await folder(cost.id,named[company])||null
 if(Number(year)>=2026)return null
 return await folder(root.id,named[company]+' '+year)||null
}
exports._resolveCostFolder=resolveCostFolder
async function execute(input,token){
 const api=async(path,options={},upload=false)=>{
  const res=await fetch('https://www.googleapis.com/'+(upload?'upload/':'')+'drive/v3/files'+path,{...options,headers:{Authorization:'Bearer '+token,...options.headers},signal:AbortSignal.timeout(12000)})
  if(!res.ok)fail('Google Drive svaraði ekki eins og búist var við. Athugaðu aðganginn.',502)
  return res
 }
 const list=async(parent,condition,limit=2,pageToken)=>{
  const query=new URLSearchParams({q:quoted(parent)+' in parents and trashed = false and '+condition,fields:'nextPageToken,files('+fields+')',pageSize:String(limit),orderBy:'createdTime desc'})
  if(pageToken){
   if(typeof pageToken!=='string'||pageToken.length>4096)fail('Ógilt síðunúmer.')
   query.set('pageToken',pageToken)
  }
  return (await api('?'+query)).json()
 }
 async function folder(parent,name,create=false){
  const found=await list(parent,'mimeType = '+quoted(typeFolder)+' and name = '+quoted(name))
  if(found.nextPageToken||found.files.length>1)fail('Fleiri en ein mappa heitir '+name+'.',409)
  let f=found.files[0]
  if(!f&&create)f=await(await api('?fields='+fields,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,parents:[parent],mimeType:typeFolder})})).json()
  if(f&&(!f.ownedByMe||f.shared))fail('Aðeins má nota ódeildar möppur í eigu tengda reikningsins.',403)
  return f
 }
 // This separate source is pinned in production. Never accept a folder ID from the browser.
 const source=input.action==='sourceList'||input.action==='sourceRead'
 const creating=input.action==='createInbox'
 let box
 if(source){
  const company=input.sourceCompany||'brunaholf'
  if(!Object.hasOwn(named,company))fail('Veldu félag.')
  const [settings]=await require('./_bok').sb('heimdall_settings?select=config&id=eq.1')
  const id=settings?.config?.folders?.[company]?.id||(company==='brunaholf'&&process.env.HEIMDALL_BRUNAHOLF_2026_FOLDER_ID)
  if(!id||!/^[a-zA-Z0-9_-]{10,150}$/.test(id))fail('Bókhaldsmappan er ekki tengd.',503)
  box=await(await api('/'+id+'?fields='+fields)).json()
  if(box.id!==id||box.mimeType!==typeFolder||box.trashed||!box.ownedByMe||box.shared!==false)fail('Ekki er heimilt að lesa úr þessari möppu.',403)
 }else{
  const parent=await folder('root','Heimdall',creating)
  box=parent&&await folder(parent.id,'Innbox',creating)
 }
 const output=(company,year)=>resolveCostFolder(folder,company,year)
 if(input.action==='status'||creating){
  const year=new Date().getUTCFullYear()
  const dirs=await Promise.all(Object.keys(named).map(async k=>{
   try{const f=await output(k,year);return f?{key:k,label:f.name}:null}
   catch(e){if(e.status===403||e.status===409)return null;throw e}
  }))
  return {inbox:!!box,output:dirs.filter(Boolean)}
 }
 if(input.action==='list'||input.action==='sourceList'){
  if(!box)fail('Innhólfið Heimdall / Innbox fannst ekki.',404)
  const files=await list(box.id,'('+Object.keys(types).map(x=>'mimeType = '+quoted(x)).join(' or ')+')',source?20:100,source?input.pageToken:null)
  return {next:files.nextPageToken||'',files:files.files.filter(f=>f.ownedByMe&&f.shared===false&&!f.trashed&&f.parents?.includes(box.id)&&Object.hasOwn(types,f.mimeType)).map(f=>({id:f.id,name:f.name,hash:f.sha256Checksum,size:Number(f.size),large:Number(f.size)>max}))}
 }
 if(input.action==='read'||input.action==='sourceRead'){
  if(!box||typeof input.id!=='string'||!/^[a-zA-Z0-9_-]{10,150}$/.test(input.id))fail('Ógilt skjal.')
  const f=await(await api('/'+input.id+'?fields='+fields)).json()
  if(!f.ownedByMe||f.shared!==false||f.trashed||!f.parents?.includes(box.id)||!Object.hasOwn(types,f.mimeType))fail('Skjal er ekki í valinni möppu.',403)
  if(!Number(f.size)||Number(f.size)>max)fail('Hámark í Drive-tengingu er 4 MB.',413)
  const response=await api('/'+input.id+'?alt=media')
  const bytes=Buffer.from(await response.arrayBuffer())
  if(bytes.length>max)fail('Of stór skrá.',413)
  return {name:f.name,mime:f.mimeType,data:bytes.toString('base64')}
 }
 if(input.action!=='upload')fail('Óþekkt aðgerð.')
 if(typeof input.data!=='string'||input.data.length>Math.ceil(max/3)*4)fail('Hámark í Drive-tengingu er 4 MB.',413)
 const bytes=Buffer.from(input.data,'base64')
 if(bytes.length<8)fail('Óstutt skjal.')
 const kind=bytes.subarray(0,5).toString()==='%PDF-'?'application/pdf':bytes.readUInt16BE(0)===0xffd8?'image/jpeg':bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'image/png':bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'?'image/webp':''
 if(!kind||!bytes.length||bytes.length>max)fail('Óstutt skjal.')
 const name=input.name
 if(typeof name!=='string'||name.length>160||/[\/\\\x00-\x1f]/.test(name)||!name.toLowerCase().endsWith('.'+types[kind]))fail('Ógilt skráarheiti.')
 const dest=input.destination==='inbox'?box:input.destination==='output'?await output(input.company,input.year):null
 if(!dest)fail('Valin mappa fannst ekki fyrir þetta félag og ár.',404)
 const hash=createHash('sha256').update(bytes).digest('hex')
 const matching=await list(dest.id,'(name = '+quoted(name)+" or appProperties has { key='heimdallHash' and value="+quoted(hash)+" })")
 if(matching.files.length)fail('Skráin eða skrá með sama heiti er þegar í möppunni.',409)
 const metadata={name,parents:[dest.id],mimeType:kind,appProperties:{heimdallHash:hash}}
 const b='heimdall-'+randomUUID()
 const body=Buffer.concat([Buffer.from('--'+b+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+b+'\r\nContent-Type: '+kind+'\r\n\r\n'),bytes,Buffer.from('\r\n--'+b+'--\r\n')])
 const saved=await(await api('?uploadType=multipart&fields=id,name,parents,size',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body},true)).json()
 if(!saved.parents?.includes(dest.id)||Number(saved.size)!==bytes.length)fail('Ekki tókst að staðfesta vistun.',502)
 return {name:saved.name,folder:dest.name}
}
exports.handler=async event=>{
 try{
  const h=event.headers||{}
  if(event.httpMethod!=='POST'||h.origin!=='https://brunaholf.netlify.app'||h['x-heimdall']!=='1'||!/^application\/json\b/i.test(h['content-type']||''))return json(403,{error:'Beiðni hafnað.'})
  const {krefjastStjornanda,sb}=require('./_bok')
  const user=await krefjastStjornanda(event)
  if(user.svar)return json(user.svar.statusCode||403,{error:'Skráðu þig inn sem stjórnandi á Brunahólfi og reyndu aftur.'})
  const input=JSON.parse(event.body||'{}')
  const cfg=(await sb('app_kv?select=value&key=eq.bok_stillingar'))[0]?.value||{}
  const G=require('./_google')
  const token=cfg.drive_reikningur?await G.freshAccessTokenFor(cfg.drive_reikningur):await G.freshAccessToken()
  if(!token)fail('Google Drive er ótengt.',503)
  return json(200,await execute(input,token))
 }catch(e){return json(e.publicMessage?e.status:502,{error:e.publicMessage||'Athugaðu Google Drive-tengingu í Brunahólfi.'})}
}
