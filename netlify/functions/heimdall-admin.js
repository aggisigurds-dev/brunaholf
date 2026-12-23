'use strict'
const B=require('./_bok')
const firms={brunaholf:'Brunahólf',slokkvitaeki:'Slökkvitæki'}
const ok=k=>Object.hasOwn(firms,k)
function fail(msg,status=400){throw Object.assign(new Error(msg),{msg,status})}
async function settings(){
 const [s]=await B.sb('heimdall_settings?id=eq.1&select=version,config,updated_at')
 if(!s)fail('Stillingar vantar.',503)
 return s
}
async function folder(id,firm){
 if(!/^[a-zA-Z0-9_-]{10,150}$/.test(id))fail('Ógild Drive-slóð.')
 const G=require('./_google')
 const cfg=(await B.sb('app_kv?select=value&key=eq.bok_stillingar'))[0]?.value||{}
 const token=cfg.drive_reikningur?await G.freshAccessTokenFor(cfg.drive_reikningur):await G.freshAccessToken()
 const reply=await fetch('https://www.googleapis.com/drive/v3/files/'+id+'?fields=id,name,mimeType,ownedByMe,shared,trashed',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(9000)})
 const f=reply.ok?await reply.json():null
 if(!f||f.id!==id||f.mimeType!=='application/vnd.google-apps.folder'||!f.ownedByMe||f.shared!==false||f.trashed)fail('Veldu ódeilda möppu á tengda reikningnum fyrir '+firms[firm]+'.')
 return {id,name:f.name}
}
async function update(b,who){
 const before=await settings(),c=before.config
 if(b.version!==before.version)fail('Stillingar breyttust á öðru tæki. Endurhlaðið síðunni.',409)
 if(b.action==='settings'){
  if(!ok(b.company))fail('Veldu félag.')
  const pattern=String(b.pattern||'').trim()
  if(pattern.length>122||pattern&&!/\{(birgir|numer|iso|dagsetning)\}/.test(pattern)||/[<>:"/\\|?*\x00-\x1F]/.test(pattern)||/[{}]/.test(pattern.replace(/\{(?:birgir|numer|iso|dagsetning|kennitala|upphaed|kort|tegund|flokkur)\}/g,'')))fail('Athugaðu snið skráarheitis og breytur.')
  const folders={}
  for(const k of Object.keys(firms)){
   const id=String(b.folders?.[k]||'').trim()
   if(id)folders[k]=c.folders?.[k]?.id===id?c.folders[k]:await folder(id,k)
  }
  if(folders.slokkvitaeki&&folders.slokkvitaeki.id===(folders.brunaholf?.id||process.env.HEIMDALL_BRUNAHOLF_2026_FOLDER_ID))fail('Félög þurfa aðskildar möppur.')
  Object.assign(c,{folders,company:b.company,pattern,learn:b.learn===true})
 }else if(b.action==='adjustments'){
  if(!ok(b.company)||!Number.isInteger(b.year)||b.year<2025||b.year>new Date().getUTCFullYear()||!Array.isArray(b.rows)||b.rows.length>200)fail('Athugaðu félag, ár og fjölda lína.')
  c.adjustments||={}
  c.adjustments[b.company]||={}
  c.adjustments[b.company][b.year]=b.rows.map(x=>{
   if(!['Upphafsstaða','Eign','Skuld','Eigið fé','Afskriftir','Leiðrétting'].includes(x.kind)||!String(x.name||'').trim()||!Number.isSafeInteger(x.amount)||!/^20\d\d-\d\d-\d\d$/.test(x.date)||!x.date.startsWith(b.year+'-')||!Number.isFinite(Date.parse(x.date))||new Date(x.date).toISOString().slice(0,10)!==x.date)fail('Athugaðu heiti, dagsetningu og fjárhæð í heilum krónum.')
   return {kind:x.kind,name:String(x.name).trim().slice(0,100),amount:x.amount,date:x.date,note:String(x.note||'').slice(0,300)}
  })
 }else fail('Óþekkt aðgerð.')
 const [result]=await B.sb('heimdall_settings?id=eq.1&version=eq.'+before.version+'&select=version,config,updated_at',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({version:before.version+1,config:c,updated_at:new Date().toISOString(),updated_by:who})})
 if(!result)fail('Stillingar breyttust. Endurhlaðið síðunni.',409)
 return result
}
exports.handler=async event=>{
 try{
  const auth=await B.krefjastStjornanda(event)
  if(auth.svar)return auth.svar
  const p=event.queryStringParameters||{},h=event.headers||{}
  if(event.httpMethod==='GET'){
   const s=await settings()
   if(p.export==='xlsx'){
    const year=Number(p.year)
    if(!ok(p.company)||!Number.isInteger(year)||year<new Date().getUTCFullYear()-1||year>new Date().getUTCFullYear())fail('Ógilt félag eða ár.')
    return await require('./_heimdall-export').workbook(event,year,p.company,s.config.adjustments?.[p.company]?.[year]||[])
   }
   if(p.brief==='1')return B.json(200,{company:s.config.company,learn:s.config.learn,pattern:s.config.pattern,folders:Object.fromEntries(Object.entries(s.config.folders||{}).map(([k,f])=>[k,f.name]))})
   return B.json(200,s)
  }
  if(event.httpMethod!=='POST'||h.origin!=='https://brunaholf.netlify.app'||h['x-heimdall']!=='1'||!/^application\/json\b/i.test(h['content-type']||''))return B.json(403,{error:'Beiðni hafnað.'})
  return B.json(200,await update(JSON.parse(event.body||'{}'),auth.nafn))
 }catch(e){return B.json(e.msg?e.status:502,{error:e.msg||'Ekki náðist í öll gögn. Prófaðu aftur.'})}
}
