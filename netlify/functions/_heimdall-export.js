'use strict'
// Privileged request only. Each module independently checks the administrator session.
const XLSX=require('xlsx')
const names={brunaholf:'Brunahólf',slokkvitaeki:'Slökkvitæki'}
const months=['Jan','Feb','Mar','Apr','Maí','Jún','Júl','Ágú','Sep','Okt','Nóv','Des']
const status={parad:'Parað',tharf_ekki:'Skjal óþarft',skyring:'Þarf skýringu',tillaga:'Tillaga',vantar:'Vantar skjal'}
const flags=c=>[c?.na?'Á ekki við':c?.kr==null?'Ómælt':'',c?.a?'Áætlun':'',c?.ef?'Efri mörk':'',c?.laegri?'Neðri mörk':'',c?.skyr].filter(Boolean).join(' · ')
const typeSet=new Set(['reikningur','kreditreikningur','kvittun','tollskjal'])
function build(year,company,extras,rep,vat,bank,docs,sales){
 if(!Object.hasOwn(names,company)||[rep,vat,bank,docs,...sales].some(x=>Number(x.ar)!==year)||sales.some(s=>s.felag&&s.felag!==company))throw Error('scope')
 const v=vat.felog[company],lines=rep.rekstur[company].linur,b=rep.efnahagur.felog[company]
 const transactions=bank.faerslur.filter(x=>x.felag===company),receipts=docs.faerslur.filter(x=>x.felag===company&&typeSet.has(x.tegund)&&!x.tvitak_af&&x.stada!=='hunsad')
 const sub=new Map(docs.undirflokkar.map(x=>[x.id,x.heiti]))
 const pairs=x=>(x.por?.skjol||[]).filter(n=>bank.skjol[n]?.felag===company).join(', ')
 const book=XLSX.utils.book_new()
 function sheet(name,headers,rows,widths,format=[],filter=true){
  const values=[headers,...rows].map(row=>row.map(v=>v==null?null:typeof v==='string'?v.slice(0,32000):v))
  const ws=XLSX.utils.aoa_to_sheet(values)
  ws['!cols']=headers.map((x,i)=>({wch:widths[i]||18}))
  ws['!rows']=[{hpt:24}]
  for(let r=1;r<values.length;r++)for(const c of format){
   const cell=ws[XLSX.utils.encode_cell({r,c})]
   if(cell?.t==='n')cell.z='#,##0.00;[Red](#,##0.00);0'
  }
  if(rows.length&&filter)ws['!autofilter']={ref:ws['!ref']}
  XLSX.utils.book_append_sheet(book,ws,name)
 }
 sheet('Yfirlit',['Heimdall · Vinnugögn','Drög til yfirferðar'],[
  ['Félag',names[company]],['Ár',year],['Rekstur til og með',rep.til],['Efnahagur · stöðumynd',rep.efnahagur.dags],
  ['Staða gagnasöfnunar',Object.keys(rep.villur||{}).length?'Gagnagöt í reikningsskilum. Staðfesta þarf forsendur.':'Yfirfara þarf hvort öll gögn ársins hafi borist.'],
  ['Rekstrarreikningur','Tölur í krónum án VSK. Laun og afskriftir vantar. Mæld afkoma er ekki hagnaður.'],
  ['Efnahagur','Síðasta þekkta staða. Staðfesta þarf lokastöður, skuldir og eignir við árslok.'],
  ['VSK','Vinnuyfirlit. Staðfestið skattaflokka, innskatt og fyrri skil.'],
  ['Ómældar fjárhæðir','Auðir reitir og áætlanir þarfnast yfirferðar. Sjá forsendur.'],
  ['Banki','Pörunartillögur eru óstaðfestar. Ekki leggja bankahreyfingar við tekjur eða gjöld.'],
  ['Nýjasta bankafærsla',transactions.reduce((a,x)=>x.bokunardagur>a?x.bokunardagur:a,'')||'Vantar'],
  ['Óafgreiddar bankafærslur',transactions.filter(x=>['tillaga','skyring','vantar'].includes(x.stada_skjals)).length],
  ['Fylgiskjöl',receipts.length],['Viðbætur','Sérstök gögn til yfirferðar. Engin áhrif á upphæðir í hinum blöðunum.'],
  ['Afmörkun','Aðeins gögn merkt félaginu í bókhaldinu. Óúthlutuðum skjölum og skjölum á tæki er sleppt.'],
  ['Sölufærslur','Hreyfingalisti með stöðum og kreditfærslum. Notið rekstrarblaðið fyrir tekjutölur.']
 ],[34,114],[],false)
 sheet('Rekstur',['Rekstrarliður',String(year),...months,'Athugasemd'],lines.map(l=>[l.heiti,l.ar.kr,...months.map((_,i)=>l.manudir[i]?.kr),flags(l.ar)]),[54,...Array(13).fill(18),65],Array.from({length:13},(_,i)=>i+1),false)
 sheet('Forsendur',['Liður','Heimild','Athugasemd',...months],lines.map(l=>[l.heiti,l.heimild,l.skyring,...months.map((_,i)=>l.manudir[i]?flags(l.manudir[i]):'Utan tímabils')]),[50,95,58,...Array(12).fill(25)])
 sheet('Efnahagur',['Flokkur','Stöðuliður','Krónur','Stöðumynd','Athugasemd','Heimild'],[['Eignir',b.eignir],['Skuldir',b.skuldir],['Eigið fé',[b.eigid_fe]]].flatMap(([k,rows])=>rows.map(x=>[k,x.heiti,x.kr,rep.efnahagur.dags,flags(x),x.heimild])),[20,60,22,18,70,75],[2],false)
 sheet('VSK',['Tímabil','Útskattur','Innskattur','Mismunur','Skilað','Frávik','Staða','Greitt úr banka','Mismunur við greitt'],v.timabil.map(x=>[x.heiti,x.utskattur,x.innskattur,x.til_greidslu,x.skilad?.til_greidslu,x.mismunur?.til_greidslu,x.stada,x.greitt,x.mismunur_greitt]),[21],[1,2,3,4,5,7,8])
 sheet('VSK eftir mánuði',['Mánuður','Sala','Innkaup','Útskattur','Innskattur','Mismunur','Útsk. 24%','Útsk. 11%','Útsk. annað','Innsk. 24%','Innsk. 11%','Innsk. annað','Skjöl án VSK'],v.manudir.map((m,i)=>[months[i],m.sala,m.innkaup,m.utskattur,m.innskattur,m.til_greidslu,m.utsk_24,m.utsk_11,m.utsk_annad,m.innsk_24,m.innsk_11,m.innsk_annad,m.skjol_an_vsk]),[],[1,2,3,4,5,6,7,8,9,10,11])
 sheet('Innkaup',['Skjal','Dags.','Seljandi','Kennitala','Reikningsnr.','Tegund','Gjaldmiðill','Án VSK','VSK','Með VSK','Flokkur','Undirflokkur','Lykill','Staða','Frádráttarbær','Athugasemd'],receipts.map(x=>[x.id,x.dags,x.seljandi,x.seljandi_kt,x.reikningsnr,x.tegund,x.gjaldmidill||'ISK',x.upphaed_an_vsk,x.vsk,x.upphaed,x.flokkur,sub.get(x.undirflokkur),x.lykill,x.stada,x.innskattur_fradrattarbaer,x.nota]),[12,15,38,16,21,22,13,17,17,17,21,30,12,18,18,45],[7,8,9])
 sheet('Sala',['Dags.','Tekjudagur','Kaupandi','Kennitala','Númer','Án VSK','Með VSK','Staða','Greitt','Uppruni','Athugasemd'],sales.flatMap(s=>s.radir.filter(x=>x.telst&&(!x.felag||x.felag===company)).map(x=>[x.dags,x.dags_tekna||x.dags,x.vidskiptavinur||x.nafn,x.kt,x.tilvisun||x.num||x.reikn_nr,x.an_vsk??x.an_vsk_aaetlad,x.samtals,x.stada,x.greitt,s.tafla,x.an_vsk_aaetlad!=null?'Áætlað án VSK':x.kredit?'Kreditnóta':''])),[16,16,38,16,24,18,18,18,16,20,28],[5,6])
 sheet('Banki',['Dagur','Reikningur','Mótaðili','Kennitala','Upphæð','Staða skjals','Skjöl','Aðferð','Tilvísun','Skýring','Athugasemd'],transactions.map(x=>[x.bokunardagur,x.reikningur,x.motadili,x.motadili_kt,x.upphaed,status[x.stada_skjals],pairs(x),x.por?.hvernig,x.tilvisun,x.skyring_greidslu||x.skyring,x.nota]),[16,25,40,16,18,22,22,20,25,45,42],[4])
 sheet('Viðbætur',['Tegund','Heiti','Dagsetning','Krónur','Skýring'],extras.map(x=>[x.kind,x.name,x.date,x.amount,x.note]),[24,36,16,19,60],[3])
 return book
}
async function workbook(event,year,company,extras){
 const get=async(fn,params={})=>{
  const res=await fn._innra({...event,httpMethod:'GET',queryStringParameters:{ar:String(year),...params},body:null})
  if(res.statusCode!==200)throw Error('source')
  return JSON.parse(res.body)
 }
 const raw=require('./bok-hragogn')
 const [rep,vat,bank,docs,...sales]=await Promise.all([get(require('./rekstrarreikningur')),get(require('./bok-yfirlit')),get(require('./bok-banki')),get(require('./bok-faerslur')),...(company==='brunaholf'?['reikningar']:['solur','stolpi']).map(tafla=>get(raw,{tafla,felag:company}))])
 const book=build(year,company,extras,rep,vat,bank,docs,sales)
 return {statusCode:200,isBase64Encoded:true,body:XLSX.write(book,{type:'base64',bookType:'xlsx',compression:true}),headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="Heimdall_'+company+'_'+year+'.xlsx"','Cache-Control':'private, no-store'}}
}
module.exports={build,workbook}
