'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const XLSX=require('xlsx')
const {build}=require('../netlify/functions/_heimdall-export')
const load=()=>import('data:text/javascript;base64,'+fs.readFileSync(path.join(__dirname,'../heimdall/gogn.js')).toString('base64'))
test('Kennitala hefur forgang, óljós nöfn, eigin skjalasafn og skil milli félaga',async()=>{
 const {cleanDocs,movements,firmKey,fmt}=await load()
 assert.equal(firmKey('Slökkvitæki ehf.'),'slokkvitaeki')
 assert.equal(firmKey('Brunahólf ehf.'),'brunaholf')
 assert.equal(fmt(null),'—')
 const doc={tegund:'reikningur',felag:'brunaholf',id:1,seljandi:'Sýni ehf.',seljandi_kt:'111111-1111',dags:'2026-12-01',reikningsnr:'012',upphaed:200}
 const docs=cleanDocs([doc,{...doc,id:2,seljandi_kt:'2222222222'},{...doc,id:3,felag:'slokkvitaeki'},{...doc,id:4,tvitak_af:1},{...doc,id:5,stada:'hunsad'}],'brunaholf')
 assert.equal(docs.length,2)
 // Local copy is an explicitly reviewed expense; unclassified local records must not enter purchases.
 const local=[{id:'a',kt:'1111111111',no:'12',date:doc.dags,amount:'200',vendor:'Sýni',done:1,docClass:'expense',kind:'Reikningur',company:'Brunahólf ehf.',recipient:'Brunahólf ehf.',recipientKt:'5204172300'}]
 const {links,list}=movements({docs,local,bank:[{id:8,motadili:'Sýni ehf.'},{id:9,motadili:'Sýni',motadili_kt:'1111111111'}]})
 assert.equal(list.length,3)
 assert.equal(links.get('doc:1'),links.get('local:a'))
 assert.equal(links.get('doc:1').rows.length,2)
 assert.equal(links.get('tx:8').ambiguous,true)
 assert.notEqual(links.get('doc:1'),links.get('doc:2'))
})
test('Hreyfing ber innlesna skýringu reikningsins; vörulínur eru varaleið',async()=>{
 const {movements}=await load()
 const doc={tegund:'reikningur',id:1,seljandi:'Sýni ehf.',seljandi_kt:'1111111111',dags:'2026-12-02',reikningsnr:'1',upphaed:200}
 const {list}=movements({docs:[{...doc,samantekt:'Þrjú sýnistæki',vorur:'99 Sýnistæki',tilvisun:'Prófgata'},{...doc,id:2,dags:'2026-12-01',vorur:'99 Sýnistæki',vegna:'Verk A',tilvisun:'Prófgata'},{...doc,id:3,dags:'2026-11-01'}]})
 assert.deepEqual(list[0].rows.map(x=>[x.note,x.vegna,x.tilvisun]),[['Þrjú sýnistæki','','Prófgata'],['99 Sýnistæki','Verk A','Prófgata'],['','','']])
})
test('Excel heldur félögum aðskildum og flytur hvorki falin skjöl né formúlur',()=>{
 const firms=['brunaholf','slokkvitaeki']
 const ar=2026,all=func=>Object.fromEntries(firms.map(c=>[c,func(c)]))
 const rep={ar,rekstur:all(c=>({linur:[{heiti:c,ar:{kr:null},manudir:[]}]})),efnahagur:{dags:'2026-12-23',felog:all(c=>({eignir:[],skuldir:[],eigid_fe:{heiti:c,kr:null}}))}}
 const vat={ar,felog:all(c=>({timabil:[{heiti:c}],manudir:[]}))}
 const bank={ar,skjol:{},faerslur:firms.map(felag=>({felag,motadili:felag,upphaed:1}))}
 const docs={ar,undirflokkar:[],faerslur:firms.flatMap(felag=>[{felag,tegund:'reikningur',seljandi:felag,nota:'=1+1'},{felag,tegund:'kvittun',seljandi:'FALIÐ',tvitak_af:1}])}
 for(const company of firms){
  const sales=[{ar,felag:company,radir:[{telst:true,vidskiptavinur:company}]}]
  const wb=build(ar,company,[],rep,vat,bank,docs,sales)
  const copy=XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer'})
  const body=JSON.stringify(copy.Sheets)
  assert.equal(copy.SheetNames.length,10)
  assert.ok(body.includes(company))
  assert.ok(!body.includes(firms.find(x=>x!==company)))
  assert.ok(!body.includes('FALIÐ'))
  assert.equal(copy.Sheets.Innkaup.P2.t,'s')
  assert.equal(copy.Sheets.Innkaup.P2.f,undefined)
  assert.equal(copy.Sheets.Rekstur.B2,undefined)
  assert.throws(()=>build(ar,company,[],rep,vat,bank,docs,[{ar,felag:firms.find(x=>x!==company),radir:[]}]))
 }
})
test('Heimdall hafnar óheimilum lestri, fölsuðum uppruna og úreltum skrifum',async()=>{
 const B=require('../netlify/functions/_bok')
 const {handler}=require('../netlify/functions/heimdall-admin')
 const original={...B}
 const input={httpMethod:'POST',headers:{origin:'https://brunaholf.netlify.app','x-heimdall':'1','content-type':'application/json'},body:JSON.stringify({action:'settings',company:'brunaholf',version:2})}
 const calls=[]
 try{
  B.krefjastStjornanda=async()=>({svar:B.json(401,{})})
  assert.equal((await handler({httpMethod:'GET'})).statusCode,401)
  B.krefjastStjornanda=async()=>({nafn:'test'})
  B.sb=async(p,opts)=>{calls.push(opts?.method||'GET');return [{config:{},version:3}]}
  assert.equal((await handler({...input,headers:{...input.headers,origin:'https://invalid.example'}})).statusCode,403)
  assert.equal((await handler(input)).statusCode,409)
  assert.deepEqual(calls,['GET'])
 }finally{Object.assign(B,original)}
})
