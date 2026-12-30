export const firms={brunaholf:'Brunahólf',slokkvitaeki:'Slökkvitæki'}
export const months=['Jan','Feb','Mar','Apr','Maí','Jún','Júl','Ágú','Sep','Okt','Nóv','Des']
export const fullMonths='Janúar Febrúar Mars Apríl Maí Júní Júlí Ágúst September Október Nóvember Desember'.split(' ')
export const registered=d=>/^(?!0000000000)\d{10}$/.test(String(d||'').replace(/\D/g,''))?String(d).replace(/\D/g,''):''
export const key=s=>String(s||'').normalize('NFC').toLowerCase().replace(/\./g,'').replace(/[^\p{L}\d&]+/gu,' ').trim()
export const searchKey=s=>key(s).replace(/ð/g,'d').replace(/þ/g,'th').replace(/æ/g,'ae').normalize('NFD').replace(/\p{M}/gu,'')
export const ktFormat=s=>s?s.slice(0,6)+'-'+s.slice(6):'Kennitala vantar'
export const firmKey=s=>({'brunaholf':'brunaholf','slokkvitæki':'slokkvitaeki','slokkvitaeki':'slokkvitaeki','brunaholf slokkvitaeki':'slokkvitaeki'})[searchKey(s).replace(/ ehf$/,'')]||''
// These are documents approved on the device, not the booked purchases register.
export function isExpenseDocument(d){
 if(!d)return false
 const firm=firmKey(d.company),buyer=registered(d.recipientKt),issuer=registered(d.kt)
 const ids={brunaholf:'5204172300',slokkvitaeki:'6005080400'}
 return !!(d?.done&&d.docClass==='expense'&&firm&&['Reikningur','Kreditreikningur','Kvittun'].includes(d.kind)&&!Object.values(ids).includes(issuer)&&!firmKey(d.vendor)&&
 (!buyer||buyer===ids[firm])&&(!firmKey(d.recipient)||firmKey(d.recipient)===firm)&&
 (!String(d.recipient||'').trim()||firmKey(d.recipient)===firm||buyer===ids[firm]))
}
export const cleanDocs=(rows,firm)=>rows.filter(f=>f.felag===firm&&!f.tvitak_af&&f.stada!=='hunsad'&&['reikningur','kreditreikningur','kvittun','tollskjal'].includes(f.tegund))
export const fmt=(v,suffix='')=>v==null||v===''||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString('de-DE',{maximumFractionDigits:2})+suffix
export const date=v=>/^\d{4}-\d{2}-\d{2}/.test(String(v))?String(v).slice(0,10).split('-').reverse().join('-'):'—'
export const curr=f=>f.gjaldmidill||'ISK'
export const notes=c=>!c?'Gögn vantar':[c.na?'Á ekki við':c.kr==null?'Ómælt':'',c.a?'Áætlun':'',c.ef?'Efri mörk':'',c.laegri?'Neðri mörk':'',c.skyr||''].filter(Boolean).join(' · ')
export const newest=(a,b)=>(b.date||'').localeCompare(a.date||'')
export function movements({docs=[],sales=[],bank=[],local=[]}){
 const groups=new Map(),byName=new Map(),links=new Map(),items=[]
 const signature=(no,date,value)=>[String(no||'').replace(/^0+(?=\d)/,''),date,Number(value)].join('|')
 const index=new Map()
 for(const f of docs){
  const x={type:'Kaup',name:f.seljandi,kt:f.seljandi_kt,date:f.dags,no:f.reikningsnr,amount:f.upphaed,currency:curr(f),doc:f.id,note:f.samantekt||f.vorur||'',goods:f.vorur||'',vegna:f.vegna||'',tilvisun:f.tilvisun||'',label:f.tegund==='kreditreikningur'?'Kreditreikningur':f.tegund==='kvittun'?'Kvittun':'Reikningur'}
  const k=signature(x.no,x.date,x.amount)
  if(!index.has(k))index.set(k,[])
  index.get(k).push(x);items.push(x)
 }
 for(const d of local){
  if(d.demo||!isExpenseDocument(d))continue
  const k=signature(d.no,d.date,d.amount),kt=registered(d.kt)
  const found=d.no&&d.date&&index.get(k)?.find(x=>x.currency==='ISK'&&(kt&&registered(x.kt)?kt===registered(x.kt):key(d.vendor)&&key(x.name)===key(d.vendor)))
  if(found){found.local=d.id;continue}
  items.push({type:'Kaup',name:d.vendor,kt:d.kt,date:d.date,no:d.no,amount:d.amount,currency:'ISK',local:d.id,label:'Á tækinu · '+(d.kind||'Skjal')})
 }
 for(const r of sales){
  if(!r.telst)continue
  items.push({type:'Sala',name:r.vidskiptavinur||r.nafn,kt:r.kt,date:r.dags,no:r.num||r.tilvisun||r.reikn_nr,amount:r.samtals,note:r.vorur||'',goods:r.vorur||'',vegna:r.verkstadur||'',pdf:r.pdf_url,voided:['CANCELLED','CREDIT','VOID'].includes(String(r.stada).toUpperCase())&&r.uppruni==='payday',label:r.kredit?'Kreditnóta':r.stada||'Sala',paid:r.greitt,due:r.gjalddagi})
 }
 for(const r of bank)items.push({type:'Banki',name:r.motadili,kt:r.motadili_kt,date:r.bokunardagur,no:r.tilvisun||r.tilvisunarnr,amount:r.upphaed,label:r.skyring_greidslu||r.skyring||'Bankafærsla',tx:r.id,pair:r.por})
 for(const x of items){
  x.kt=registered(x.kt);x.normal=key(x.name)
  if(!x.kt||!x.normal)continue
  if(!byName.has(x.normal))byName.set(x.normal,new Set())
  byName.get(x.normal).add(x.kt)
 }
 for(const x of items){
  if(!x.kt&&!x.normal)continue
  const known=byName.get(x.normal)
  const id=x.kt||(known?.size===1?[...known][0]:'')
  const k=id?'kt:'+id:'name:'+x.normal
  if(!groups.has(k))groups.set(k,{id,k,name:'',aliases:new Set(),rows:[],ambiguous:!id&&known?.size>1})
  const g=groups.get(k),score=(x.type==='Banki'?0:2)+(x.kt?1:0)
  if(x.name&&(!g.name||score>g.score)){g.name=x.name;g.score=score}
  g.aliases.add(searchKey(x.name));g.rows.push(x)
  if(x.doc)links.set('doc:'+x.doc,g)
  if(x.local)links.set('local:'+x.local,g)
  if(x.tx)links.set('tx:'+x.tx,g)
 }
 const list=[...groups.values()]
 for(const g of list){
  g.name||=ktFormat(g.id);g.rows.sort(newest)
  g.search=searchKey([...g.aliases,g.id,ktFormat(g.id)].join(' '))
  g.purchases=g.rows.filter(x=>x.type==='Kaup').length
  g.sales=g.rows.filter(x=>x.type==='Sala').length
  g.bank=g.rows.length-g.purchases-g.sales
 }
 list.sort((a,b)=>a.name.localeCompare(b.name,'is'))
 return {list,links}
}
export async function localDocs(){
 const db=await new Promise((ok,bad)=>{
  const r=indexedDB.open('heimdall1')
  r.onupgradeneeded=()=>r.transaction.abort()
  r.onerror=()=>bad(r.error);r.onsuccess=()=>ok(r.result)
 }).catch(()=>null)
 if(!db)return []
 try{return await new Promise((ok,bad)=>{
  const r=db.transaction('docs','readonly').objectStore('docs').getAll()
  r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)
 })}finally{db.close()}
}
