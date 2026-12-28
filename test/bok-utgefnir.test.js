'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {read,bh,sl,classify,salesList}=require('../netlify/functions/_bok-utgefnir')
const day='2026-10-09',base='https://example.supabase.co'
const sale={id:3,num:'R-000033',dk_invoice_id:'invoice',customer_kt:'4000100000',status:'final',source:'pos',vidskiptategund:'uttekt',created_at:day,samtals:124}
const inv={id:4,payday_id:'invoice',reference:sale.num,kt:sale.customer_kt,number:'4003',created_date:day,amount_total:124,status:'PAID'}
const doc={year:2026,invoice_number:'000033',amount:124,storage_path:'docs/demo test.pdf'}
test('Company scope, no bank duplicates, no drafts, attachments tied by ID',async()=>{
 const row={id:1,source:'payday',utgafudagur:day,tilvisun:'347',status:'SENT'}
 const out=bh([row,{...row,source:'bank'},{...row,status:'DRAFT'}],[
  {invoice_id:1,id:2,tegund:'reikningur'},{invoice_id:1,id:3,tegund:'fylgiskjal'},{invoice_id:5,id:4,tegund:'fylgiskjal'}])
 assert.equal(out.length,1)
 assert.equal(out[0].pdf,'/api/payday-skjol?skra=2')
 assert.equal(out[0].files.length,1)
 const seen=[]
 await read(async t=>{seen.push(t);return []},'brunaholf',2026,base)
 assert.deepEqual(seen,['invoices','payday_skjol'])
 await assert.rejects(read(async()=>[],'foreign',2026,base))
})
test('Item classification wins over the checkout origin and unknown remains explicit',()=>{
 assert.equal(classify(sale).cat,'uttekt')
 assert.equal(classify({source:'pos',vidskiptategund:'brunakerfi'}).cat,'brunakerfi')
 assert.equal(classify({source:'pos'}).cat,'bud')
 assert.equal(classify({source:'other'}).cat,'oflokkad')
})
test('App and Payday stay separate. Credit references cannot point at original PDF.',()=>{
 const credit={...inv,id:5,payday_id:'credit',status:'CREDIT'}
 const rows=sl([inv,credit,{...inv,status:'DRAFT'}],[],[sale],[doc],base)
 assert.equal(rows.length,2)
 assert.equal(rows[0].pdf,base+'/storage/v1/object/public/docs/demo%20test.pdf')
 assert.equal(rows[1].pdf,null)
 assert.equal(rows[1].link,undefined)
 assert.equal(sl([inv],[],[sale,{...sale,id:7}],[doc],base)[0].pdf,null)
 const app=salesList([sale,{...sale,id:42,status:'draft'},{...sale,id:43,created_at:'2025-02-01'}],rows,2026,[])
 assert.equal(app.length,1)
 assert.equal(app[0].ref,'4003')
 assert.equal(app[0].status,'PAID')
})
test('Stólpi documents require one match, no extrapolated tax or current debt',()=>{
 const old={reikn_nr:doc.invoice_number,dags:day,upphaed:124,stada:'opid_vid_yfirtoku'}
 const rows=sl([],[old],[],[doc,doc],base,[{reikn_nr:old.reikn_nr,tegund_solu:'kerfi',heimild:'reikningur lesinn'}])
 assert.equal(rows[0].cat,'brunakerfi')
 assert.equal(rows[0].pdf,null)
 assert.equal(rows[0].net,undefined)
 assert.equal(rows[0].status,'opid_vid_yfirtoku')
})
test('No partial totals on a main-source failure. Delivery logs return only dates',async()=>{
 const sources={solur:[sale],payday_invoices_slokk:[inv],app_kv:[{key:'reikningur_sendur:'+sale.num,stamp:day}],app_problems:[{fingerprint:'payday_xml_hafnad|3',ts:day,detail:'sensitive'}]}
 const get=async t=>sources[t]||[]
 const result=await read(get,'slokkvitaeki','oll',base)
 assert.equal(result.radir[0].mailAt,day)
 assert.equal(result.radir[0].xmlRejectedAt,day)
 assert.equal(JSON.stringify(result).includes('sensitive'),false)
 await assert.rejects(read(async t=>{if(t==='stolpi_reikningar')throw Error('missing');return get(t)},'slokkvitaeki',2026,base))
})
test('A request without the admin session cannot access the register',async()=>{
 const {handler}=require('../netlify/functions/bok-hragogn')
 const res=await handler({headers:{},httpMethod:'GET',queryStringParameters:{tafla:'utgefnir',felag:'brunaholf',ar:'2026'}})
 assert.ok([401,403].includes(res.statusCode))
})
