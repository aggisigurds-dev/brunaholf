'use strict'
// Dedicated read-only invoice register. Sales, collections and bank copies never add invoices.
function index(rows, key) {
 const m = new Map()
 for (const r of rows) {
  const k = key(r)
  if (!k) continue
  if (!m.has(k)) m.set(k, [])
  m.get(k).push(r)
 }
 return m
}
const one = a => a?.length === 1 ? a[0] : null
const year = d => String(d||'').slice(0,4)
const docKey = (y, no) => y+'|'+String(no||'').replace(/^[RS]-/i,'')
function documentUrl(d, base) {
 if(!d) return null
 if(d.storage_path && /^https:\/\/[\w-]+\.supabase\.co\/?$/.test(base)){
  const segments=String(d.storage_path).split('/')
  if(segments.every(x=>x&&x!=='.'&&x!=='..'))return base.replace(/\/$/,'')+'/storage/v1/object/public/'+segments.map(encodeURIComponent).join('/')
 }
 if(/^[a-zA-Z0-9_-]{10,180}$/.test(d.drive_file_id||''))return 'https://drive.google.com/file/d/'+d.drive_file_id+'/view'
 return null
}
function bh(rows,attachments){
 const byId=index(attachments,x=>x.invoice_id)
 return rows.filter(x=>x.utgafudagur&&x.source==='payday'&&!['DRAFT','Drög'].includes(x.status)).map(x=>{
  const files=byId.get(x.id)||[]
  const file=files.find(d=>d.tegund==='reikningur')
  const uuid=/^[a-f0-9-]{36}$/i.test(x.payday_uuid||'')
  return {id:'b'+x.id,src:'payday',d:x.utgafudagur,n:x.tilvisun,name:x.customer_name,kt:x.kt_greidanda,status:x.status,
   net:x.hofudstoll,gross:x.upphaed_total,paid:x.greidsla_date,due:x.gjalddagi,
   pdf:file?'/api/payday-skjol?skra='+file.id:uuid?'/api/payday-invoice-pdf?uuid='+x.payday_uuid:null,
   files:files.filter(d=>d.tegund==='fylgiskjal').map(d=>({name:d.skraarnafn,url:'/api/payday-skjol?skra='+d.id}))}
 })
}
// Preserve the registered category. Use the sales origin when it is the only evidence.
function classify(row) {
 const k=row?.vidskiptategund
 if(['uttekt','bud','brunakerfi','slokkvikerfi','vatnsudakerfi'].includes(k))return {cat:k,why:'Skráð tegund sölu'}
 const src=row?.source
 if(['uttekt','brunakerfi','slokkvikerfi','vatnsudakerfi'].includes(src))return {cat:src,why:'Uppruni í Hreyfingarlista'}
 if(['pos','sott','vidbot-brunakerfi'].includes(src))return {cat:'bud',why:'Uppruni á söluborði'}
 return {cat:'oflokkad',why:'Flokkun vantar'}
}
function sl(payday,stolpi,sales,documents,base,types=[],pairs=[]){
 const byNumber=index(types,t=>t.reikn_nr)
 const bySale=index(sales,s=>s.id),byRef=index(sales,s=>s.num)
 const reports=index(pairs,p=>p.solur_id)
 const filesFor=sale=>(reports.get(sale?.id)||[]).filter(p=>p.url).map(p=>({name:p.name,url:p.url}))
 const category=sale=>classify(one(bySale.get(sale?.credit_of))||sale)
 const byPayday=index(sales,x=>x.dk_invoice_id), byDoc=index(documents,x=>docKey(x.year,x.invoice_number))
 const pick=(y,n,amount)=>{
  if(!n||amount==null)return null
  const match=one((byDoc.get(docKey(y,n))||[]).filter(x=>x.amount!=null&&Number(x.amount)===Number(amount)&&x.is_duplicate!==true))
  return documentUrl(match,base)
 }
 const result=payday.filter(x=>x.created_date&&!['DRAFT','Drög'].includes(x.status)).map(x=>{
  const sale=one(byPayday.get(x.payday_id))
  const ref=sale?.num||x.reference
  const original=one(byRef.get(x.reference))
  const sameParty=original&&original.customer_kt&&original.customer_kt===x.kt
  // References are reused on credit notes. Do not link an unrelated original by reference alone.
  const pdf=sale&&sale.num===x.reference&&x.status!=='CREDIT'?
    pick(year(x.created_date),ref,x.amount_total)||( /^R-\d+$/.test(ref)?'https://slokkvitaeki.netlify.app/api/payday-reikningur-pdf?num='+encodeURIComponent(ref):null):null
  return {id:'p'+x.id,src:'payday',...category(sale||(['CANCELLED','CREDIT'].includes(x.status)&&sameParty?original:null)),files:filesFor(sale),link:sale?.id,method:sale?.greitt_med,d:x.created_date,n:x.number,ref:x.reference,name:x.customer_name,kt:x.kt,status:x.status,
   net:x.amount_ex,gross:x.amount_total,due:x.due_date,paid:x.paid_date,claim:sale?.krafa_sent_at||null,pdf}
 })
 for(const x of stolpi){
  if(!x.dags)continue
  const t=one(byNumber.get(x.reikn_nr))
  const cat=t?.tegund_solu==='kerfi'&&t.heimild==='reikningur lesinn'?'brunakerfi':t?.tegund_solu||'oflokkad'
  result.push({cat,why:t?.heimild||'Flokkun vantar',id:'s'+x.reikn_nr,src:'stolpi',n:x.reikn_nr,d:x.dags,name:x.nafn,kt:x.kt10||x.kt,gross:x.upphaed,
   due:x.eindagi,paid:x.greitt_dags,status:x.stada,pdf:pick(year(x.dags),x.reikn_nr,x.upphaed)})
 }
 return result
}
function salesList(sales,rows,ar,pairs){
 const bySale=index(sales,s=>s.id), reports=index(pairs,p=>p.solur_id)
 const issued=index(rows.filter(x=>x.src==='payday'),x=>x.link)
 return sales.filter(x=>x.created_at&&(ar==='oll'||year(x.created_at)===String(ar))&&['final','void'].includes(x.status)).map(s=>{
  const o=one(bySale.get(s.credit_of)),p=one(issued.get(s.id))
  const credited=s.is_credit||s.credit_of!=null
  return {id:'a'+s.id,src:'app',...classify(o||s),n:s.num,ref:p?.n,name:s.customer_nafn,kt:s.customer_kt,method:s.greitt_med,
   gross:s.samtals,net:s.upphaed_an_vsk,d:s.created_at.slice(0,10),claim:s.krafa_sent_at,invoiced:s.invoiced_at,issued:!!s.dk_invoice_id,paid:p?.paid||s.paid_at,due:p?.due,invoiceStatus:p?.status,
   status:s.status==='void'?'CANCELLED':credited?'CREDIT':(s.paid_at||p?.status==='PAID')?'PAID':'final',
   basis:o?.created_at?.slice(0,10)||s.created_at.slice(0,10),valid:s.status==='final'&&o?.status!=='void',
   pdf:p?.pdf||null,files:(reports.get(s.id)||[]).map(r=>({name:r.name,url:r.url}))}
 })
}
async function getReports(all){
 const rel=await all('document_pairs','select=id,solur_id,report_doc_id&solur_id=not.is.null&report_doc_id=not.is.null&order=id.asc')
 const ids=[...new Set(rel.map(r=>Number(r.report_doc_id)).filter(n=>Number.isSafeInteger(n)&&n>0))],docs=new Map()
 for(let i=0;i<ids.length;i+=125){
  const rows=await all('customer_documents','select=id,file_name,storage_path,drive_file_id&id=in.('+ids.slice(i,i+125).join(',')+')&is_duplicate=not.is.true&order=id.asc')
  for(const r of rows)docs.set(r.id,r)
 }
 return rel.map(p=>{const d=docs.get(p.report_doc_id);return {solur_id:p.solur_id,name:d?.file_name||'Fylgiskjal',url:documentUrl(d,process.env.SUPABASE_URL)}}).filter(x=>x.url)
}
async function read(all,firm,ar,base){
 const range=col=>ar==='oll'?'&'+col+'=not.is.null':'&'+col+'=gte.'+ar+'-01-01&'+col+'=lte.'+ar+'-12-31'
 if(firm==='brunaholf'){
  const [rows,files]=await Promise.all([
   all('invoices','select=id,tilvisun,kt_greidanda,customer_name,gjalddagi,upphaed_total,hofudstoll,status,greidsla_date,source,payday_uuid,utgafudagur&source=eq.payday'+range('utgafudagur')+'&order=id.asc'),
   all('payday_skjol','select=id,invoice_id,tegund,skraarnafn&tegund=in.(reikningur,fylgiskjal)&storage_path=not.is.null&order=id.asc').catch(()=>null)
  ])
  return {radir:bh(rows,files||[]),attachmentsFailed:!files}
 }
 if(firm!=='slokkvitaeki')throw Error('Óþekkt félag')
 const [rows,stolpi,sales,docs,types,pairs,mail,declines]=await Promise.all([
  all('payday_invoices_slokk','select=id,payday_id,number,reference,customer_name,kt,amount_ex,amount_total,created_date,due_date,paid_date,status'+range('created_date')+'&order=id.asc'),
  all('stolpi_reikningar','select=reikn_nr,kt,kt10,nafn,dags,eindagi,upphaed,stada,greitt_dags'+range('dags')+'&order=reikn_nr.asc'),
  all('solur','select=id,num,dk_invoice_id,krafa_sent_at,invoiced_at,vidskiptategund,source,customer_nafn,customer_kt,created_at,status,greitt_med,samtals,upphaed_an_vsk,paid_at,credit_of,is_credit&status=in.(final,void)&order=id.asc'),
  all('customer_documents','select=id,year,invoice_number,amount,storage_path,drive_file_id&doc_type=eq.reikningur&is_duplicate=not.is.true'+(ar==='oll'?'&year=gte.2023':'&year=eq.'+ar)+'&order=id.asc').catch(()=>null),
  all('v_stolpi_tegund','select=reikn_nr,tegund_solu,heimild'+range('dags')+'&order=reikn_nr.asc').catch(()=>null),
  getReports(all).catch(()=>null),
  all('app_kv','select=key,stamp:value->>at&key=like.reikningur_sendur:R-*&order=key.asc').catch(()=>null),
  all('app_problems','select=fingerprint,ts&kind=eq.payday_xml_hafnad&order=ts.asc,fingerprint.asc').catch(()=>null)
 ])
 const radir=sl(rows,stolpi,sales,docs||[],base,types||[],pairs||[])
 const sent=new Map((mail||[]).map(x=>[x.key.split(':')[1],x.stamp]))
 const rejected=new Map((declines||[]).map(x=>[String(x.fingerprint||'').split('|')[1],x.ts]))
 for(const row of radir)if(row.link && !['CREDIT','CANCELLED'].includes(row.status)){
  if(Number.isFinite(Date.parse(sent.get(row.ref)))) row.mailAt=sent.get(row.ref)
  row.xmlRejectedAt=rejected.get(String(row.link))
 }
 return {radir,hreyfingar:salesList(sales,radir,ar,pairs||[]),deliveryFailed:!mail||!declines,attachmentsFailed:!docs||!pairs,typesFailed:!types}
}
module.exports={bh,sl,read,classify,salesList}
