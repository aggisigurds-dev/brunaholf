import {saveBlob,installButton,androidApp} from './uppsetning.js'
import icons from './icons.js'
import {currentPattern} from './reader.js'
import {vegna} from './bokhald.js'
function lastFirm(){try{return localStorage.getItem('heimdall.fjarmal.felag')}catch{return ''}}
function rememberFirm(f){try{localStorage.setItem('heimdall.fjarmal.felag',f)}catch{};window.BhVistun?.notandi.setja('heimdall_fjarmal_felag',f)}   // valið fylgir notandanum milli tækja; localStorage er skyndiminnið
import {firms,months,fullMonths,fmt,date,notes,ktFormat,firmKey,cleanDocs,curr,movements,localDocs,searchKey} from './gogn.js'
import '/js/bokhald-deiling.js'

Object.assign(icons,{
 Bars:'<path d="M3 3v18h18M8 15v-5m5 5V5m5 10v-3"/>',
 Bank:'<path d="m2 8 10-5 10 5v1H2zM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20"/>',
 Trend:'<path d="m2 17 7-7 4 4 9-9m-6 0h6v6"/>',
 People:'<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2m1-17a4 4 0 0 1 0 7m2 4q3 1 3 6"/>',
 VAT:'<path d="M5 19 19 5"/><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/>',
 Print:'<path d="M6 9V3h12v6M6 17H2V9h20v8h-4M6 14h12v7H6z"/>',
 Sort:'<path d="M7 4v16m-4-4 4 4 4-4m6 4V4m4 4-4-4-4 4"/>',
 Calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18"/>'
})
const $=s=>document.querySelector(s)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const ic=(i,n=19)=>`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[i]}</svg>`
const button=(a,t,i='',cls='',extra='')=>`<button type="button" class="${cls}" data-act="${esc(a)}" ${extra}>${i?ic(i):''}${t}</button>`
const tool=(a,i,t,extra='')=>button(a,'',i,'tool',`title="${t}" aria-label="${t}" ${extra}`)
const opt=(obj,v)=>Object.entries(obj).map(([k,t])=>`<option value="${esc(k)}" ${String(v)===k?'selected':''}>${esc(t)}</option>`).join('')
const select=(k,o,v,l,i='')=>`<label class="select">${i?ic(i,17):''}<select aria-label="${l}" data-filter="${k}">${opt(o,v)}</select>${ic('ChevronDown',15)}</label>`
const kr=n=>fmt(n,' kr.')
const empty=(t='Engar færslur fundust')=>`<div class="empty">${ic('Inbox',29)} ${t}</div>`
const hint=(t,warning=false)=>`<div class="hint ${warning?'warn':''}">${ic(warning?'TriangleAlert':'Info',17)}<span>${t}</span></div>`
const badge=(t,c='')=>`<span class="badge ${c}">${esc(t)}</span>`
const register={sala:['Sölureikningar','FileText'],hreyfingar:['Hreyfingarlisti','ListChecks'],krofur:['Kröfuyfirlit','FileCheck2'],tekjur:['Tekjur og staða','Bars']}
const labels={...register,ar:['Ársreikningur','BookOpen'],rekstur:['Rekstrarreikningur','Trend'],efnahagur:['Efnahagsreikningur','Bank'],vsk:['VSK-yfirlit','VAT'],adilar:['Viðskiptaaðilar','People'],banki:['Bankahreyfingar','Bars'],flokkar:['Flokkar','Layers'],skil:['Endurskoðandi','ShieldCheck'],stilla:['Stjórnborð','SlidersHorizontal']}
const status={parad:'Parað',tillaga:'Tillaga',vantar:'Vantar skjal',skyring:'Þarf skýringu',tharf_ekki:'Skjal óþarft'}
const now=new Date().getFullYear(),params=new URLSearchParams(location.search)
let tab=Object.hasOwn(labels,params.get('tab'))?params.get('tab'):'ar'
if(!Object.hasOwn(firms,params.get('company')))await window.BhVistun?.notandi.hladaTilLs('heimdall_fjarmal_felag','heimdall.fjarmal.felag',800)
let firm=Object.hasOwn(firms,params.get('company'))?params.get('company'):(Object.hasOwn(firms,lastFirm())?lastFirm():'brunaholf')
let year=Number(params.get('year'))===now-1?now-1:now
let state={},cache={},model={},token=0,selected=null,focusRef=location.hash.slice(1),timeout,upload
const filters=()=>state[tab]??={q:'',month:'',page:0,kind:'',sort:'',sub:'',find:'',subsort:'',limit:40}
const navUrl=t=>`?tab=${t}&company=${firm}&year=${year}`+(t==='sala'&&state.register?.archive?'&archive='+state.register.archive:'')
const archiveYear=x=>x==='oll'||(+x>=2021&&+x<now-1&&Number.isInteger(+x))?x:''
if(tab==='sala')state.register={archive:archiveYear(params.get('archive'))}
const manage=(t,text,tx='')=>`<a class="btn" href="./vinnsla.html?tab=${t}&company=${firm}&year=${year}${tx?'&tx='+encodeURIComponent(tx):''}">${ic('SquarePen',16)}${text}</a>`
window.bokFelag={get:()=>firm}
function toast(msg){
 const box=$('#toast');box.textContent=msg;box.hidden=false;clearTimeout(timeout);timeout=setTimeout(()=>box.hidden=true,4500)
}
function nav(){
 const section=(name,keys)=>`<small>${name}</small>`+keys.split(' ').map(k=>`<a href="${navUrl(k)}" data-tab="${k}" ${k===tab?'aria-current="page"':''}>${ic(labels[k][1])}${labels[k][0]}</a>`).join('')
 $('#nav').innerHTML=`<a class="logo" href="./"><img src="./icon-192.png" alt=""><span>HEIMDALL<em>Fjármál</em></span></a><nav>${section('Sala og staða',firm==='slokkvitaeki'?'sala hreyfingar krofur tekjur':'sala krofur tekjur')}${section('Uppgjör','ar rekstur efnahagur vsk')}${section('Bókhald','adilar banki flokkar')}${section('Umsjón','skil stilla')}</nav>${installButton(ic('Smartphone'))}<a class="back" href="./">${ic('ArrowLeft')} Skjalagátt</a>`
 const years={[now]:now,[now-1]:now-1}
 if(tab==='sala'){
  for(let y=now-2;y>=2021;y--)years[y]=y
  years.oll='Öll ár'
 }
 $('#top').innerHTML=`${tool('menu','Menu','Valmynd')}<span class="crumb">${ic('ShieldCheck')} Heimdall ${ic('ChevronRight',14)} <b>${labels[tab][0]}</b></span><span class="grow"></span>${select('firm',firms,firm,'Félag','Building2')}${select('year',years,tab==='sala'&&state.register?.archive||year,'Reikningsár','Calendar')}${tool('refresh','RefreshCw','Uppfæra gögn')}${tool('print','Print','Prenta eða vista PDF')}${Object.hasOwn(register,tab)?'':button('export','<span>Sækja Excel</span>','Download','primary','aria-label="Sækja Excel"')}`
 document.title=labels[tab][0]+' · '+firms[firm]+' · Heimdall'
}
const content=$('#content'),dlg=$('#dialog')
function modal(title,body){
 dlg.innerHTML=`<div class="line"><h2>${esc(title)}</h2>${tool('close','X','Loka')}</div>${body}`
 if(!dlg.open)dlg.showModal()
}
async function api(path,data){
 const r=await fetch('/api/'+path,{cache:'no-store',credentials:'same-origin',...(data?{method:'POST',headers:{'Content-Type':'application/json','X-Heimdall':'1'},body:JSON.stringify(data)}:{})})
 if(r.status===401||r.status===403)throw Object.assign(Error('Innskráning stjórnanda er nauðsynleg.'),{auth:true})
 const x=await r.json().catch(()=>null)
 if(!x||!r.ok)throw Error(x?.error||'Ekki náðist samband við bókhald.')
 return x
}
async function render(){
 const n=++token
 if(firm!=='slokkvitaeki'&&tab==='hreyfingar'){tab='sala';history.replaceState({tab,firm,year},'',navUrl(tab))}
 if(model.scope!==firm+year){content.replaceChildren();model={}}
 nav();document.body.classList.remove('menu');$('#veil').hidden=true
 if(Object.hasOwn(register,tab)){
  const host=document.createElement('div')
  content.inert=false;content.replaceChildren(host)
  try{
   const {mount}=await import('/js/bokhald-tekjuleit.js')
   if(n===token)await mount({host,firm,year,mode:tab,state:state.register??={},go,party:id=>{
    if(!/^\d{10}$/.test(id))return
    selected='kt:'+id;focusRef=''
    state.adilar={q:id,exact:id,month:'',page:0,kind:'',sort:'',sub:'',find:'',subsort:'',limit:40}
    go('adilar')
   }})
  }catch{host.innerHTML=hint('Ekki tókst að opna söluyfirlit. '+button('refresh','Reyna aftur','','link'),true)}
  return
 }
 const needs={ar:'rep prev vat bank docs',rekstur:'rep',efnahagur:'rep',vsk:'vat',flokkar:'docs',banki:'bank',adilar:'docs bank local sales',skil:'admin rep vat bank docs',stilla:'admin'}[tab].split(' ')
 const paths={rep:'rekstrarreikningur',vat:'bok-yfirlit',bank:'bok-banki',docs:'bok-faerslur',admin:'heimdall-admin'}
 const names={prev:'fyrra ár',rep:'reikningsskil',vat:'VSK',bank:'banki',docs:'fylgiskjöl',admin:'stillingar',local:'skjöl á tæki',sales:'sölureikningar'}
 const tasks=needs.map(key=>{
  if(key==='local')return cache.local??=localDocs()
  if(key==='sales'){
   const parts=firm==='brunaholf'?['reikningar']:['solur','stolpi']
   return cache.sales??=Promise.all(parts.map(t=>api(`bok-hragogn?ar=${year}&tafla=${t}&felag=${firm}`))).then(list=>Object.assign(list.flatMap(x=>x.radir||[]),{linurVantar:list.some(x=>x.linur_vantar)}))
  }
  if(key==='prev')return cache.prev??=(year>=now-1?api('rekstrarreikningur?ar='+(year-1)):Promise.resolve(null))
  return cache[key]??=api(paths[key]+'?ar='+year)
 })
 const wait=setTimeout(()=>{if(n===token)content.innerHTML=`<div class="loading"><h1>${labels[tab][0]}</h1><p>Sæki gögn fyrir ${firms[firm]}…</p><div></div><div></div></div>`},80)
 content.inert=true
 const out=await Promise.allSettled(tasks);clearTimeout(wait)
 if(n!==token)return
 content.inert=false
 const data={},errors=[];let auth=false
 out.forEach((v,i)=>{const k=needs[i];if(v.status==='fulfilled')data[k]=v.value;else{delete cache[k];errors.push(names[k]);auth||=!!v.reason.auth}})
 const login='/adgangar.html?next='+encodeURIComponent(location.pathname+location.search+location.hash)
 let warning=auth?hint(`Stjórnandaaðgang þarf til að lesa bókhaldið. <a href="${login}">Skrá inn</a>`,true):errors.length?hint('Ekki náðist í öll gögn · '+errors.join(', ')+'. '+button('refresh','Reyna aftur','','link'),true):''
 if(Object.keys(data.rep?.villur||{}).length)warning+=hint('Hluta af gögnum vantar í reikningsskil. Skoðaðu skýringar við einstaka liði.',true)
 if(data.sales?.linurVantar)warning+=hint('Ekki náðist í vörulínur allra sölureikninga. '+button('refresh','Reyna aftur','','link'),true)
 const docs=data.docs?cleanDocs(data.docs.faerslur,firm):null
 const bank=data.bank?.faerslur.filter(x=>x.felag===firm)
 const local=(data.local||[]).filter(x=>firmKey(x.company)===firm&&String(x.date||'').startsWith(year+'-'))
 model={...data,scope:firm+year,auth,warning,docs,bank,raw:data,vat:data.vat?.felog?.[firm],lines:data.rep?.rekstur?.[firm]?.linur,prevRev:data.prev?.rekstur?.[firm]?.linur?.find(x=>x.id==='tekjur'),balance:data.rep?.efnahagur?.felog?.[firm]}
 if(tab==='adilar'){
  if(Array.isArray(data.sales))data.sales=data.sales.filter(x=>!x.felag||x.felag===firm)
  model.parties=movements({docs:docs||[],bank,local,sales:data.sales})
  if(focusRef){
   const g=model.parties.links.get(focusRef)
   selected=g?.k||null
   if(!g)model.warning+=hint('Færslan tengdist ekki viðskiptaaðila á þessu ári. Athugaðu félag og dagsetningu.',true)
   focusRef=''
  }
 }
 paint(true)
}
function paint(motion=false){
 const active=document.activeElement,field=active?.dataset.query,cursor=field?active.selectionStart:null
 const scroll=$('.parties')?.scrollTop??(filters().scroll||0)
 const required={rekstur:'lines',efnahagur:'balance',vsk:'vat',banki:'bank',flokkar:'docs',stilla:'admin'}[tab]
 const title=`<div class="heading"><div><div class="eyebrow">${firms[firm]} · ${year}</div><h1>${labels[tab][0]}</h1></div>${tab==='skil'?badge('Vinnugögn','amber'):''}</div>`
 const body=model.auth&&tab!=='adilar'?'<div class="hero"><div class="eyebrow">HEIMDALL · FJÁRMÁL</div><h1>Velkomin í Heimdall</h1><div class="heroFoot"><a class="btn primary" href="/adgangar.html?next='+encodeURIComponent(location.pathname+location.search)+'">'+ic('LogIn')+' Skrá inn</a></div></div>':required&&!model[required]?empty('Gögn ekki tiltæk'):{ar:annual,rekstur:income,efnahagur:assets,vsk:vat,banki:ledger,adilar:contacts,flokkar:categories,skil:handoff,stilla:settings}[tab]()
 content.innerHTML=`<div class="sheet ${motion?'enter':''}">${tab==='ar'?'':title}${model.warning}${body}</div>`
 if(field){const f=$('[data-query="'+field+'"]');if(f){f.focus({preventScroll:true});f.setSelectionRange(cursor,cursor)}}
 if($('.parties'))$('.parties').scrollTop=scroll||filters().scroll||0
}
const head=(t,act='')=>`<div class="line"><h2>${t}</h2>${act}</div>`
const jump=(t,title='Skoða')=>button('go:'+t,title+ic('ArrowRight',15),'','link')
const line=id=>model.lines?.find(x=>x.id===id)
const unresolved=x=>['vantar','skyring','tillaga'].includes(x.stada_skjals)
const estimate=c=>c?.a||c?.ef||c?.laegri
const figure=c=>c?.kr==null?'—':(c.ef?'≤ ':c.laegri?'≥ ':c.a?'≈ ':'')+fmt(c.kr)
function metrics(items){
 return '<div class="metrics card">'+items.map(([name,value,sub,go,icon])=>`<button data-act="go:${go}"><span>${ic(icon,17)}${name}</span><strong>${value}</strong><small>${sub}</small></button>`).join('')+'</div>'
}
function annual(){
 const {rep,bank,vat,docs}=model,rev=line('tekjur'),profit=line('afkoma_maeld'),due=vat?.samtals?.til_greidslu
 const period=rep?.til?'1. janúar – '+date(rep.til):'Reikningsár '+year
 const pending=bank?.filter(unresolved).length
 return `<div class="hero"><div class="eyebrow">${firms[firm]} ehf. &nbsp; / &nbsp; Reikningsskil</div><h1>Ársreikningur ${year}</h1><div class="heroFoot">${badge('Drög')}<span>${period}</span></div></div>
 ${metrics([['Tekjur',rev?.mvsk?.ar!=null?fmt(rev.mvsk.ar):figure(rev?.ar),rev?.mvsk?.ar!=null?'Með VSK · kr. &nbsp;<span class="sub">án VSK '+figure(rev.ar)+'</span>':estimate(rev?.ar)?'Áætlun án VSK · kr.':'Án VSK · kr.','rekstur','Trend'],['Mæld afkoma',figure(profit?.ar),'Fyrir laun og afskriftir · kr.','rekstur','Bars'],['VSK-mismunur',fmt(due),'Útskattur − innskattur · kr.','vsk','VAT'],['Til yfirferðar',fmt(pending),'Bankafærslur','banki','ListChecks']])}
 <div class="columns"><section class="card">${head('Mánaðarlegar tekjur',jump('rekstur','Rekstur'))}${chart(rev)}</section>
 <section class="card">${head('Afstemming',jump('banki','Banki'))}${reconcile(bank)}</section></div>
 <div class="columns"><section class="card">${head('Rekstraryfirlit',jump('rekstur','Sundurliðun'))}${model.lines?model.lines.filter(l=>l.rod==='samtals'||l.id==='kostnadur').map(l=>summaryRow(l.heiti,figure(l.ar),l.id==='afkoma_maeld')).join(''):empty('Rekstur ekki tiltækur')}<small>Fjárhæðir í krónum. Mæld afkoma er ekki endanlegur hagnaður.</small></section>
 <section class="card">${head('Undirbúningur',jump('skil','Uppgjör'))}${checks(docs,vat)}</section></div>`
}
function summaryRow(k,v,hi=false){return `<div class="summary ${hi?'hi':''}"><span>${esc(k)}</span><b>${esc(v)}</b></div>`}
function chart(rev){
 if(!rev?.manudir?.some(x=>x.kr!=null))return empty('Engar tekjutölur tiltækar')
 // Agnar 23.12.2026: tekjur sýndar m. VSK, án VSK smátt; fyrra ár (2025) sem ljósar súlur til samanburðar
 const gross=rev.mvsk?.manudir?.some(x=>x!=null),val=i=>gross?rev.mvsk.manudir[i]:rev.manudir[i]?.kr
 const prev=model.prevRev,pg=prev?.mvsk?.manudir?.some(x=>x!=null),pval=i=>prev?(pg&&gross?prev.mvsk.manudir[i]:prev.manudir[i]?.kr):null
 const v=months.map((_,i)=>val(i)||0),pv=months.map((_,i)=>pval(i)||0),max=Math.max(0,...v,...pv),min=Math.min(0,...v),span=max-min||1,zero=100*(-min)/span
 const lbl=i=>{const c=rev.manudir[i],g=gross?rev.mvsk.manudir[i]:null,p=pval(i);return fullMonths[i]+' · '+(g!=null?fmt(g)+' kr. m. VSK ('+figure(c)+' án)':figure(c)+' kr.')+(p!=null?' · '+(year-1)+': '+fmt(p)+' kr.':'')}
 const py=year-1,ptot=prev?(pg&&gross?prev.mvsk.ar:prev.ar?.kr):null
 return `<small>Tekjur ${gross?'með':'án'} VSK · kr. &nbsp; ${rev.ar?.a?'≈ Að hluta áætlaðar án VSK':''}${prev?` &nbsp; <span class="legend"><i></i>${year}</span><span class="legend prev"><i></i>${py}</span>`:''}</small><div class="chart" style="--base:${zero}%">${months.map((m,i)=>{
  const c=rev.manudir[i],num=val(i),h=num==null?0:100*Math.abs(num)/span,p=pval(i),ph=p==null?0:100*Math.abs(p)/span
  return `<button data-act="month:${i}" ${c?'':'disabled'} aria-label="${lbl(i)}">${p!=null&&p>0?`<span class="bar prev" style="height:${ph}%;bottom:${zero}%"></span>`:''}<span class="bar ${prev?'cur':''}" style="height:${h}%;bottom:${num<0?zero-h:zero}%;--i:${i}" data-negative="${num<0}"></span><span class="tip">${lbl(i)}</span><em>${m}</em>${num==null?'<i>–</i>':''}</button>`
 }).join('')}</div><div class="summary hi"><span>Tekjur ársins ${year}</span><b>${gross&&rev.mvsk.ar!=null?fmt(rev.mvsk.ar)+' kr. <small>án VSK '+figure(rev.ar)+'</small>':figure(rev.ar)+' kr.'}</b></div>${prev?`<div class="summary"><span>Tekjur ${py}</span><b>${ptot!=null?fmt(ptot)+' kr.'+(pg&&gross?' <small>án VSK '+figure(prev.ar)+'</small>':''):'—'}</b></div>`:''}`
}
function reconcile(bank){
 if(!bank?.length)return empty(bank?'Engar bankafærslur':'Bankagögn vantar')+jump('banki','Skoða banka')
 const count=k=>bank.filter(x=>x.stada_skjals===k).length,percent=100*(1-bank.filter(unresolved).length/bank.length)
 return `<div class="gauge"><div class="ring" style="--pct:${percent}%"><b title="Parað eða skjal óþarft">${Math.floor(percent+1e-7)}%</b></div><div><strong>${fmt(bank.length)}</strong><small>bankafærslur alls</small><small>${fmt(bank.length-bank.filter(unresolved).length)} afgreiddar</small></div></div>
 ${['parad','tharf_ekki','tillaga','vantar','skyring'].map(k=>`<button class="stat" data-act="status:${k}"><i class="${k}"></i>${status[k]}<b>${fmt(count(k))}</b>${ic('ChevronRight',14)}</button>`).join('')}`
}
function checks(docs,vat){
 const rows=[['banki','Bankafærslur til yfirferðar',model.bank?.filter(unresolved).length],['flokkar','Óflokkuð skjöl',docs?.filter(x=>!x.flokkur&&!x.undirflokkur).length],['vsk','Skjöl án VSK-upplýsinga',vat?.samtals?.skjol_an_vsk],['efnahagur','Ómældir efnahagsliðir',model.balance?[...model.balance.eignir,...model.balance.skuldir,model.balance.eigid_fe].filter(x=>x?.kr==null).length:null]]
 return rows.map(([k,t,n])=>`<button class="stat check" data-act="go:${k}">${ic(labels[k][1],16)}${t}${badge(fmt(n),n==null?'':n?'amber':'green')}${ic('ChevronRight',15)}</button>`).join('')
}
const monthSelect=(n=12)=>select('month',{'':'Allt árið',...Object.fromEntries(fullMonths.slice(0,n).map((m,i)=>['m'+i,m]))},filters().month,'Mánuður','Calendar')
const monthOk=(d,f=filters())=>!f.month||Number(String(d).slice(5,7))===Number(f.month.slice(1))+1
const details=(t,sub)=>`<details><summary>${esc(t)} ${ic('Info',14)}</summary><p>${esc(sub)}</p></details>`
function income(){
 const {lines,rep}=model,m=filters().month,i=Number(m.slice(1))
 return `<div class="line actions">${monthSelect(lines[0]?.manudir.length)}${jump('sala','Sölureikningar')}</div>
 <div class="card">${head('Rekstur án VSK',badge('Krónur'))}
 <div class="financial ${m?'compare':''}"><div class="frow captions"><span>Rekstrarliður</span>${m?'<span>'+fullMonths[i]+'</span>':''}<span>Árið ${year}</span></div>
 ${lines.map(l=>{
 const c=m?l.manudir[i]:l.ar
 const explain=[notes(c),l.skyring,l.heimild].filter(Boolean).join(' · ')
 return `<div class="frow ${l.rod}">${details(l.heiti,explain)}${m?'<b>'+figure(c)+'</b>':''}<b>${figure(l.ar)}</b></div>`
 }).join('')}</div>
 <p class="muted">Til og með ${date(rep.til)} · ≈ Áætlun &nbsp; ≤ Efri mörk &nbsp; ≥ Neðri mörk &nbsp; — Ómælt eða á ekki við</p></div>
 ${hint('Laun og afskriftir vantar í grunninn. Hagnaður liggur því ekki fyrir. Opnaðu einstakan lið til að sjá forsendur.')}`
}
function assets(){
 const {balance:b,rep}=model
 const side=(name,rows)=>`<section class="card">${head(name,badge('Krónur'))}${rows.map(r=>`<div class="frow">${details(r.heiti,[notes(r),r.heimild].filter(Boolean).join(' · '))}<b>${figure(r)}</b></div>`).join('')}</section>`
 return hint('Staða við síðustu gagnasöfnun · '+date(rep.efnahagur.dags)+'. Þetta er stöðumynd og getur verið frá öðrum degi en áramótum '+year+'.',true)+
 `<div class="halves">${side('Eignir',b.eignir)}${side('Skuldir og eigið fé',[...b.skuldir,b.eigid_fe])}</div>
 <section class="card">${head('Mældar eignir',jump('skil','Skrá viðbótargögn'))}${summaryRow('Þekktar fjárhæðir',kr(b.eignir_samtals?.maeldar_n?b.eignir_samtals.kr:null),true)}
 <p>Ómældir liðir birtast með striki. Viðbótargögn fyrir endurskoðanda eru sýnd sér í Excel.</p></section>`
}
function vat(){
 const {timabil,samtals:s,manudir}=model.vat
 return metrics([['Útskattur',fmt(s.utskattur),'Sala · kr.','vsk','ArrowUpFromLine'],['Innskattur',fmt(s.innskattur),'Innkaup · kr.','vsk','ArrowDownToLine'],['VSK-mismunur',fmt(s.til_greidslu),'Fyrir greiddan VSK · kr.','vsk','VAT'],['Án VSK-upplýsinga',fmt(s.skjol_an_vsk),'Fylgiskjöl','flokkar','Files']])+
 `<section class="card">${head('Uppgjörstímabil',manage('arid','Yfirfara skil'))}<small>Vinnuyfirlit í krónum · Veldu tímabil til að sjá mánuði og skattþrep.</small>
 <div class="vrow captions"><span>Tímabil</span><span>Útskattur</span><span>Innskattur</span><span>Mismunur</span></div>
 ${timabil.map((t,i)=>`<details class="vat"><summary class="vrow"><span>${ic('ChevronRight',15)}${esc(t.heiti)} ${badge(t.skilad?'Skilað':'Opið',t.skilad?'green':'')}</span><b>${fmt(t.utskattur)}</b><b>${fmt(t.innskattur)}</b><b>${fmt(t.til_greidslu)}</b></summary>
 <div class="halves">${manudir.slice(2*i,2*i+2).map((m,j)=>`<div><h3>${fullMonths[2*i+j]}</h3>${['utsk','innsk'].map(k=>['24','11','annad'].map(v=>summaryRow((k==='utsk'?'Útskattur':'Innskattur')+' · '+(v==='annad'?'Annað':v+'%'),fmt(m[k+'_'+v]))).join('')).join('')}</div>`).join('')}</div>
 ${summaryRow('Greitt samkvæmt banka',kr(t.greitt))}${summaryRow('Áætlaður mismunur við greiðslu',kr(t.mismunur_greitt))}${t.skilad?summaryRow('Skilað',kr(t.skilad.til_greidslu))+summaryRow('Frávik',kr(t.mismunur?.til_greidslu)):''}</details>`).join('')}
 </section>${hint('Tölur byggja á skráðum gögnum félagsins. Yfirfara þarf flokkun, frádrátt og innsend skil fyrir uppgjör.')}`
}
const search=(text,key='q')=>`<label class="search">${ic('Search',17)}<input type="search" placeholder="${text}" aria-label="${text}" data-query="${key}" value="${esc(filters()[key])}"></label>`
const sorting=(o,k='sort')=>select(k,o,filters()[k],'Röðun','Sort')
const reset=()=>tool('reset','RotateCcw','Hreinsa síur')
const ordering={'':'Nýjast fyrst',old:'Elst fyrst',high:'Hæst fyrst',low:'Lægst fyrst'}
const sorted=(arr,k)=>arr.sort((a,b)=>['high','low'].includes(k)?(a.amount==null)-(b.amount==null)||(k==='high'?-1:1)*(a.amount-b.amount):(k==='old'?1:-1)*String(a.date||'').localeCompare(b.date||''))
const find=(query,...parts)=>!query||searchKey(parts.join(' ')).includes(searchKey(query))
function pages(list,html){
 const f=filters(),count=list.length,n=40
 if(!count)return empty()
 const p=f.page=Math.min(f.page,Math.ceil(count/n)-1)
 return list.slice(p*n,p*n+n).map(html).join('')+`<div class="pager"><small>${p*n+1}–${Math.min(count,p*n+n)} af ${fmt(count)}</small>${tool('prev','ChevronLeft','Fyrri síða',p?'':'disabled')}${tool('next','ChevronRight','Næsta síða',count>(p+1)*n?'':'disabled')}</div>`
}
const docLink=(id,t,other=false,yr=year)=>`<a class="link" href="${other?'./?local='+encodeURIComponent(id):'./?bokhald=&ar='+Number(yr)+'&skjal='+encodeURIComponent(id)}" target="_blank" rel="noopener">${esc(t)} ${ic('ArrowUpRight',14)}</a>`
const catNames={verkstaedi:'Verkstæði',verk:'Verk',lager:'Lager',efni:'Efni',rekstur:'Rekstur',bill:'Bifreiðar',hugbunadur:'Hugbúnaður',annad:'Annað',ekki_kostnadur:'Utan kostnaðar'}
function categories(){
 const f=filters(),groups=new Map(),sub=new Map(model.raw.docs.undirflokkar?.map(u=>[u.id,u.heiti]))
 for(const x of model.docs){
  const main=catNames[x.flokkur]||x.flokkur||'Óflokkað',name=sub.get(x.undirflokkur)||main
  if(f.classFilter==='missing'&&(x.flokkur||x.undirflokkur)||f.classFilter==='vat'&&x.vsk!=null)continue
  if(!monthOk(x.dags)||f.kind&&f.kind!==curr(x)||!find(f.q,name,main,x.seljandi,x.reikningsnr,x.lykill,x.seljandi_kt))continue
  const k=JSON.stringify([x.undirflokkur,main,curr(x)])
  if(!groups.has(k))groups.set(k,{name,main,currency:curr(x),rows:[],vsk:0,amount:0})
  const group=groups.get(k);group.rows.push(x)
  for(const [key,prop] of [['amount','upphaed'],['vsk','vsk']])group[key]=group[key]==null||x[prop]==null?null:group[key]+Number(x[prop])
 }
 const list=model.groups=[...groups.values()].sort((a,b)=>f.sort==='name'?a.name.localeCompare(b.name,'is'):f.sort==='count'?b.rows.length-a.rows.length:(b.amount??-Infinity)-(a.amount??-Infinity))
 const currencies=Object.fromEntries(model.docs.map(x=>[curr(x),curr(x)]))
 return `<div class="line actions">${manage('faerslur','Flokka skjöl')}${manage('lyklar','Bókhaldslyklar')}</div>
 <div class="card">${head('Innkaup eftir flokkum',badge(list.length+' flokkar'))}
 <div class="filters">${search('Flokkur, seljandi eða númer…')}${select('classFilter',{'':'Allir flokkar',missing:'Óflokkað',vat:'VSK vantar'},f.classFilter,'Sía skjöl')}${monthSelect()}${select('kind',{'':'Allir gjaldmiðlar',...currencies},f.kind,'Gjaldmiðill')}${sorting({'':'Hæst fyrst',count:'Flest skjöl',name:'Stafrófsröð'})}${reset()}</div>
 <div class="crow captions"><span>Flokkur</span><span>Skjöl</span><span>VSK á skjölum</span><span>Með VSK</span></div>
 ${list.map((g,i)=>`<button class="crow" data-act="group:${i}"><span>${ic('FolderOpen')}<span>${esc(g.name)}<small>${esc(g.name===g.main?g.currency:g.main+' · '+g.currency)}</small></span></span><span>${g.rows.length}</span><span>${fmt(g.vsk)}</span><b>${fmt(g.amount)} ${ic('ChevronRight',16)}</b></button>`).join('')||empty()}
 <p class="muted">VSK á skjölum getur verið annar en frádráttarbær innskattur. Strik merkir að upphæð vantar á eitt eða fleiri skjöl.</p></div>`
}
function groupOpen(g){
 modal(g.name,`<p>${esc(g.main)} · ${esc(g.currency)} · ${g.rows.length} skjöl</p>`+g.rows.slice().sort((a,b)=>String(b.dags).localeCompare(a.dags)).map(x=>`<div class="summary"><span>${docLink(x.id,x.seljandi||'Fylgiskjal')}<small>${date(x.dags)} · ${esc(x.reikningsnr)}</small></span><b>${fmt(x.upphaed)}</b></div>`).join(''))
}
function ledger(){
 const f=filters(),raw=model.raw.bank
 const records=model.bank.filter(x=>monthOk(x.bokunardagur)&&(!f.kind||(f.kind==='todo'?unresolved(x):x.stada_skjals===f.kind))&&(!f.sub||f.sub===x.reikningur)&&find(f.q,x.motadili,x.motadili_kt,x.skyring,x.skyring_greidslu,x.tilvisun,x.upphaed,raw.tegundir[x.tegund])).map(x=>({x,date:x.bokunardagur,amount:x.upphaed}))
 const list=sorted(records,f.sort),accts=Object.fromEntries(model.bank.filter(x=>x.reikningur).map(x=>[x.reikningur,x.reikningur]))
 const toReview=model.bank.filter(unresolved).length,latest=model.bank.reduce((s,x)=>s>x.bokunardagur?s:x.bokunardagur,'')
 return `<div class="actions line"><small>${latest?'Nýjasta færsla · '+date(latest):''}</small><div class="actions">${manage('banki','Afstemma')}${button('upload','Lesa inn yfirlit','FileUp','primary')}</div></div>
 <div class="card">${head('Bankafærslur',badge(fmt(toReview)+' til yfirferðar',toReview?'amber':'green'))}
 <div class="filters">${search('Nafn, upphæð eða skýring…')}${monthSelect()}${select('kind',{'':'Allar stöður',todo:'Til yfirferðar',...status},f.kind,'Staða')}${select('sub',{'':'Allir reikningar',...accts},f.sub,'Bankareikningur')}${sorting(ordering)}${reset()}</div>
 <div class="line result"><small>${fmt(list.length)} færslur</small><b>Nettó · ${kr(list.length?list.reduce((s,x)=>s+Number(x.amount),0):null)}</b></div>
 <div class="brow captions"><span>Dagsetning</span><span>Mótaðili og skýring</span><span>Staða</span><span>Upphæð</span></div>
 ${pages(list,({x,amount,date:d})=>`<button class="brow" data-act="tx:${esc(x.id)}"><span>${date(d)}</span><span class="clip"><b>${esc(x.motadili||x.skyring||'Bankafærsla')}</b><small>${esc(x.skyring_greidslu||raw.tegundir[x.tegund])}</small></span>${badge(status[x.stada_skjals]||'Óvíst',x.stada_skjals==='parad'?'green':unresolved(x)?'amber':'')}<b class="${amount>0?'pos':''}">${kr(amount)}</b></button>`)}
 </div>`
}
function transaction(id){
 const x=model.bank.find(x=>String(x.id)===id),raw=model.raw.bank
 if(!x)return
 const links=(x.por?.skjol||[]).map(n=>raw.skjol[n]).filter(doc=>doc?.felag===firm)
 modal(x.motadili||'Bankafærsla',badge(status[x.stada_skjals])+summaryRow(date(x.bokunardagur),kr(x.upphaed))+summaryRow('Reikningur',x.reikningur)+summaryRow('Skýring',x.skyring_greidslu||x.skyring)+summaryRow('Tilvísun',x.tilvisun||'—')+
 (links.length?`<h3>${x.stada_skjals==='tillaga'?'Möguleg pörun':'Tengd skjöl'}</h3>`+links.map(y=>`<div class="summary">${docLink(y.id,[y.seljandi,y.reikningsnr].join(' '),false,y.dags?.slice(0,4)||year)}<b>${fmt(y.upphaed)}</b></div>`).join(''):'')+
 `<p>${esc(x.por?.rok)}</p><div class="actions">${manage('banki','Afstemma',id)}${x.motadili||x.motadili_kt?button('party:'+id,'Hreyfingar','People','primary'):''}</div>`)
}
const initials=g=>esc(g.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase())
function contacts(){
 const f=filters(),list=model.parties.list.filter(g=>(!f.exact||f.exact===g.id)&&(!f.kind||g[f.kind])&&(!f.q||g.search.includes(searchKey(f.q))||g.id&&g.id.includes(f.q.replace(/[ -]/g,''))))
 if(f.sort==='count')list.sort((a,b)=>b.rows.length-a.rows.length)
 if(f.sort==='recent')list.sort((a,b)=>String(b.rows[0].date).localeCompare(a.rows[0].date))
 const g=list.find(x=>x.k===selected)||list[0]
 model.list=list
 const n=Math.max(f.limit,list.indexOf(g)+1)
 return `<section class="card people ${selected&&g?'show-detail':''}"><div class="directory">
 <div class="line"><h2>Aðilar</h2>${badge(fmt(list.length))}</div>
 ${search('Nafn eða kennitala…')}
 <div class="filters">${select('kind',{'':'Allir',sales:'Kaupendur',purchases:'Birgjar',bank:'Með bankafærslur'},f.kind,'Tegund aðila')}${sorting({'':'A–Ö',count:'Flestar',recent:'Nýjast'})}${reset()}</div>
 <div class="parties">${list.slice(0,n).map((x,i)=>`<button data-act="select:${i}" aria-pressed="${x===g}"><span class="avatar">${initials(x)}</span><span class="clip">${esc(x.name)}<small>${ktFormat(x.id)}</small></span><small>${x.rows.length}</small>${ic('ChevronRight',15)}</button>`).join('')||empty('Enginn aðili fannst')}${list.length>n?button('more','Sýna fleiri','Plus','link'):''}</div></div>
 <div class="detail">${g?party(g):empty('Veldu viðskiptaaðila')}</div></section>
 <small>Reikningar og greiðslur eru sýnd sér. Skjöl á þessu tæki teljast ekki í uppgjör fyrr en þau eru komin í bókhaldið.</small>`
}
function party(g){
 const f=filters()
 const rows=g.rows.filter(x=>(!f.sub||x.type===f.sub)&&monthOk(x.date)&&find(f.find,x.no,x.amount,x.label,x.date,date(x.date),x.note,x.goods,x.vegna,x.tilvisun))
 sorted(rows,f.subsort)
 const total=type=>{
  const a=rows.filter(x=>x.type===type&&!x.voided&&(!x.currency||x.currency==='ISK'))
  return kr(a.length&&a.every(x=>x.amount!=null&&x.amount!=='')?a.reduce((s,x)=>s+Number(x.amount),0):null)
 }
 return `${button('all','Allir aðilar','ArrowLeft','link go-back')}
 <div class="identity"><span class="avatar">${initials(g)}</span><div><h2>${esc(g.name)}</h2><small>${ktFormat(g.id)} · ${g.rows.length} færslur</small>${g.id&&g.id!=='9999999999'?button('invoices:'+g.id,'Sölureikningar','FileText','link'):''}</div></div>
 ${!g.id||g.rows.some(x=>!x.kt)?hint(g.ambiguous?'Fleiri en ein kennitala ber þetta nafn. Ómerktar færslur eru sýndar sér.':'Hluti færslna er tengdur eftir nafni. Yfirfarðu tenginguna.',true):''}
 <div class="totals">${['Sala','Kaup','Banki'].map(t=>`<div><small>${t==='Banki'?'Banki · nettó':t+' m. VSK'}</small><b>${total(t)}</b></div>`).join('')}</div>
 ${head('Hreyfingar',badge(fmt(rows.length)))}<div class="filters">${search('Númer, upphæð eða skýring…','find')}${monthSelect()}${select('sub',{'':'Allar tegundir',Kaup:'Kaup',Sala:'Sala',Banki:'Banki'},f.sub,'Tegund hreyfingar')}${sorting(ordering,'subsort')}${tool('clearMoves','RotateCcw','Hreinsa hreyfingasíur')}</div>
 <div class="brow move captions"><span>Dagur</span><span>Númer</span><span>Skýring</span><span>Tegund</span><span>Upphæð</span></div>
 ${pages(rows,x=>{
  const title=x.no?'Nr. '+x.no:x.label
  const pdf=x.pdf&&/^\/(?:api\/payday-skjol|api\/payday-invoice-pdf)\?|^https:\/\/(?:drive\.google\.com|[a-z0-9]+\.supabase\.co)\//.test(x.pdf)
  const main=pdf?'<a href="'+esc(x.pdf)+'" class="link" target="_blank" rel="noopener noreferrer">'+esc(title)+' '+ic('ArrowUpRight',14)+'</a>':x.doc?docLink(x.doc,title):x.local?docLink(x.local,title,true):x.tx?button('tx:'+x.tx,esc(title),'','link'):esc(title)
  return `<div class="brow move"><span>${date(x.date)}</span><span class="clip"><b>${main}</b><small title="${esc(x.label)}">${esc(x.paid?'Greitt '+date(x.paid):x.label)}</small></span><span class="note" title="${esc(x.goods||x.note)}">${x.note?`<span>${esc(x.note)}</span>`:''}${vegna(x)?`<small>Vegna: ${esc(vegna(x))}</small>`:''}</span>${badge(x.type,x.type==='Sala'?'green':x.type==='Banki'?'slate':'')}<b>${fmt(x.amount,x.currency&&x.currency!=='ISK'?' '+esc(x.currency):' kr.')}</b></div>`
 })}
 <small>Samtölur miðast við síur og íslenskar krónur. Bakfærð sala í Payday er undanskilin.</small>`
}
const kinds=['Upphafsstaða','Eign','Skuld','Eigið fé','Afskriftir','Leiðrétting']
const extras=()=>model.admin?.config.adjustments?.[firm]?.[year]||[]
function handoff(){
 return `<div class="columns"><section class="card pack">${head('Gögn til yfirferðar',badge(String(year)))}
 <p>Excel-skráin inniheldur gögn fyrir ${firms[firm]} eingöngu. Þar eru rekstur, efnahagur, VSK, bankafærslur, fylgiskjalalisti, viðskipti og viðbótargögn.</p>
 <div class="actions">${button('export','Sækja uppgjör','Download','primary')}${button('print','Prenta ársuppgjör','Print')}</div>
 <hr><h3>Frumrit reikninga</h3><p>Veldu félag og tímabil í deilingarglugganum. Þú getur sjálfur sent tímabundinn lesaðgang að fylgiskjölum og afturkallað hann.</p><button data-dl="opna">${ic('Link')} Deila fylgiskjölum</button></section>
 <section class="card">${head('Yfirferð')}${checks(model.docs,model.vat)}<p>Staðfestu að allar dagsetningar og reikningar ársins séu með áður en þú sendir gögnin.</p></section></div>
 <section class="card">${head('Viðbótargögn',model.admin?button('extra','Bæta við','Plus'):'')}
 <small>Upphafsstaða, eignir, skuldir og skýringar fara á sérblað í Excel. Þær breyta ekki bókuðum tölum.</small>
 ${model.admin?extras().map((x,i)=>`<button class="crow" data-act="extra:${i}"><span>${esc(x.name)}</span><span>${date(x.date)}</span><span>${esc(x.kind)}</span><b>${kr(x.amount)} ${ic('Pencil',15)}</b></button>`).join('')||empty('Engar viðbótarfærslur'):empty('Viðbótargögn ekki tiltæk')}</section>`
}
function editExtra(i){
 const x=extras()[i]||{kind:kinds[0],date:year+'-01-01'}
 modal(i<0?'Viðbótarfærsla':'Breyta færslu',`<form id="extra" data-index="${i}">
 <p>${firms[firm]} · ${year}</p><label>Tegund<select name="kind">${opt(Object.fromEntries(kinds.map(k=>[k,k])),x.kind)}</select></label>
 <label>Heiti<input required name="name" maxlength="100" value="${esc(x.name)}"></label>
 <label>Dagsetning<input required type="date" min="${year}-01-01" max="${year}-12-31" name="date" value="${esc(x.date)}"></label>
 <label>Fjárhæð í krónum<input required name="amount" type="number" step="1" value="${esc(x.amount)}"></label>
 <label>Skýring<textarea name="note" maxlength="300">${esc(x.note)}</textarea></label>
 <div class="actions"><button class="primary">Vista viðbót</button>${i<0?'':button('remove:'+i,'Fjarlægja','Trash2')}</div><p role="alert"></p></form>`)
}
function settings(){
 const c=model.admin.config
 return `<div class="columns"><form class="card" id="settings">${head('Sameiginlegar stillingar',badge('Stjórnandi'))}
 <label>Sjálfgefið félag í skjalagátt<select name="company">${opt(firms,c.company||firm)}</select></label>
 <label>Snið skráarheitis<input name="pattern" maxlength="122" value="${esc(currentPattern(c.pattern))}" placeholder="{birgir} - {kennitala} - {numer} - {dagsetning} - {upphaed}"></label>
 <small>Veldu breytur til að bæta við sniðið. Persónulegt snið hefur forgang.</small>
 <div class="tokens">${['birgir','dagsetning','numer','upphaed','kort','kennitala','flokkur','tegund','iso'].map(t=>button('insert:'+t,'{'+t+'}')).join('')}</div>
 <label class="inline"><input type="checkbox" name="learn" ${c.learn===false?'':'checked'}>Læra af leiðréttingum á þessu tæki</label><hr>
 <h3>Inntak frá Google Drive</h3><p>Notaðu ódeilda möppu á tengda reikningnum fyrir hvort félag. Auður reitur fyrir Brunahólf notar núverandi 2026-möppu.</p>
 ${Object.entries(firms).map(([k,t])=>`<label>${t} ${esc(c.folders?.[k]?.name||'')}<input name="${k}" placeholder="Slóð að möppu eða auðkenni" value="${esc(c.folders?.[k]?.id||'')}"></label>`).join('')}
 <button class="primary">${ic('Check')} Vista stillingar</button><p role="alert"></p></form>
 <div class="stack"><section class="card">${head('Bókhaldsverkfæri')}<p>Reglur og bókhaldslyklar gilda fyrir bæði félög.</p>
 ${[['reglur','Flokkunarreglur'],['lyklar','Bókhaldslyklar'],['faerslur','Breyta fylgiskjölum'],['banki','Pörun og skýringar'],['arid','VSK-skil']].map(([k,t])=>manage(k,t)).join('')}</section>
 <section class="card">${head('Skjalagátt')}<p>Veldu úttaksmöppu og breyttu birgjasniðum í skjalagátt á viðkomandi tæki.</p><a class="btn" href="./">${ic('FolderOpen')} Opna skjalagátt</a></section></div></div>`
}
function previewBank(){
 modal('Lesa inn bankayfirlit',`<p>${firms[firm]} · Excel-yfirlit frá Landsbankanum eða Íslandsbanka. Hámark 4 MB.</p><label class="file">${ic('FileUp',30)} Velja XLSX-skrá<input type="file" id="bankFile" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label><div id="test"></div>`)
}
async function inspect(file){
 if(!file)return
 const box=$('#test')
 upload=null
 if(!/.xlsx$/i.test(file.name)||file.size>4000000){box.textContent='Veldu XLSX-skrá að hámarki 4 MB.';return}
 $('#bankFile').disabled=true;box.textContent='Les skrá fyrir forskoðun…'
 try{
  const base64=await new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=bad;r.readAsDataURL(file)})
  const b={action:'flytja_inn',felag:firm,skra_b64:base64}
  const p=await api('bok-banki',{...b,profa:true})
  if(!box.isConnected||!dlg.open)return
  if(!p.profa||p.felag!==firm)throw Error('Forskoðun tókst ekki.')
  upload=b
  box.innerHTML=`<h3>Forskoðun · ${firms[firm]}</h3>${summaryRow('Færslur',fmt(p.fjoldi))}${p.kort?summaryRow('Kort',p.kort.map(x=>x.numer).join(', ')):summaryRow('Reikningur',p.reikningur)+summaryRow('Tímabil',date(p.fra)+' – '+date(p.til))+summaryRow('Inn',kr(p.inn))+summaryRow('Út',kr(p.ut))}
  ${p.kedjubrot?.length||Number(p.kedjubrot)>0?hint('Misræmi fannst í stöðu bankareiknings. Yfirfarðu yfirlitið.',true):''}
  ${hint('Staðfesting flytur allar færslur skrárinnar inn á '+firms[firm]+', óháð ársvali. Tvítekningum er sleppt.')}${button('commit','Staðfesta innflutning','Check','primary')}<p role="alert"></p>`
 }catch(e){box.textContent=e.message}finally{if(box.isConnected)$('#bankFile').disabled=false}
}
async function saveConfig(payload){
 const s=await api('heimdall-admin',{...payload,version:model.admin.version})
 cache.admin=Promise.resolve(s);model.admin=s
 if(dlg.open)dlg.close()
 paint();toast('Vistað í Heimdalli')
}
document.addEventListener('submit',async e=>{
 const form=e.target
 if(!['settings','extra'].includes(form.id))return
 e.preventDefault()
 const fields=Object.fromEntries(new FormData(form)),submit=form.querySelector('button.primary')
 submit.disabled=true
 try{
  if(form.id==='extra'){
   const rows=extras().slice(),i=+form.dataset.index
   rows[i<0?rows.length:i]={...fields,amount:Number(fields.amount)}
   await saveConfig({action:'adjustments',company:firm,year,rows})
  }else{
   const id=v=>v.match(/\/folders\/([\w-]+)/)?.[1]||v.trim()
   await saveConfig({action:'settings',company:fields.company,pattern:fields.pattern,learn:!!fields.learn,folders:{brunaholf:id(fields.brunaholf),slokkvitaeki:id(fields.slokkvitaeki)}})
  }
 }catch(err){form.querySelector('[role=alert]').textContent=err.message}
 finally{submit.disabled=false}
})
function menu(open){document.body.classList.toggle('menu',open);$('#veil').hidden=!open}
function go(t,record=true){
 if(!Object.hasOwn(labels,t))return
 if(dlg.open)dlg.close()
 tab=t
 if(record)history.pushState({tab,firm,year},'',navUrl(tab))
 window.scrollTo(0,0)
 render()
}
function clearMoves(){Object.assign(filters(),{month:'',sub:'',find:'',subsort:'',page:0})}
function clearFilters(){delete state[tab];selected=null;paint()}
async function download(el){
 const c=firm,y=year
 el.disabled=true;toast('Tek saman gögn fyrir '+firms[c]+'…')
 try{
  const r=await fetch(`/api/heimdall-admin?export=xlsx&company=${c}&year=${y}`,{cache:'no-store'})
  if(!r.ok||!r.headers.get('content-type')?.includes('spreadsheetml'))throw Error((await r.json().catch(()=>null))?.error||'Útflutningur mistókst.')
  saveBlob(await r.blob(),'Heimdall_'+c+'_'+y+'.xlsx');toast('Excel · '+firms[c]+' '+y)
 }finally{el.disabled=false}
}
async function act(el){
 const [a,v]=el.dataset.act.split(':'),f=filters()
 switch(a){
 case 'menu':return menu(true)
 case 'close':return dlg.close()
 case 'refresh':cache={};if(state.register)state.register.cache={};return render()
 case 'print':return tab==='skil'?printAnnual():androidApp?window.prompt('Heimdall.Print',''):window.print()
 case 'export':return download(el)
 case 'go':
  if(v==='banki'&&(el.classList.contains('check')||tab==='ar'&&el.closest('.metrics')))state.banki={...filtersForBank(),kind:'todo'}
  if(v==='flokkar'&&el.classList.contains('check'))state.flokkar={...filtersForBank(),classFilter:'missing'}
  if(v==='flokkar'&&tab==='vsk')state.flokkar={...filtersForBank(),classFilter:'vat'}
  return go(v)
 case 'month':state.rekstur={month:'m'+v};return go('rekstur')
 case 'status':state.banki={...filtersForBank(),kind:v};return go('banki')
 case 'reset':return clearFilters()
 case 'prev':case 'next':f.page+=a==='prev'?-1:1;paint(true);$('.filters')?.scrollIntoView({block:'start'});return
 case 'group':return groupOpen(model.groups[+v])
 case 'tx':return transaction(v)
 case 'invoices':
  if(!/^\d{10}$/.test(v))return
  state.register??={};state.register.archive='';state.register.person=v
  return go('sala')
 case 'party':delete state.adilar;focusRef='tx:'+v;return go('adilar')
 case 'more':f.limit=Math.max(f.limit,model.list.findIndex(x=>x.k===selected)+1)+80;return paint()
 case 'select':
  selected=model.list[+v].k;f.scroll=$('.parties')?.scrollTop||0;clearMoves()
  if(matchMedia('(max-width:820px)').matches){history.pushState({tab,firm,year,detail:true},'',navUrl(tab));window.scrollTo(0,0)}
  paint();$('.detail').classList.add('enter');return
 case 'all':if(f.exact){delete f.exact;f.q=''}if(history.state?.detail){history.back();return}selected=null;paint();return
 case 'clearMoves':clearMoves();return paint()
 case 'upload':return previewBank()
 case 'commit':{
  if(!upload||upload.felag!==firm)return
  el.disabled=true;$('#bankFile').disabled=true
  try{
   const p=await api('bok-banki',upload)
   dlg.close();toast(fmt(p.nyjar)+' nýjar færslur · '+fmt(p.til_adur)+' þegar skráðar');cache={};await render()
  }catch(e){el.disabled=false;const box=$('#test [role=alert]');if(box)box.textContent=e.message}
  return
 }
 case 'insert':{
  const p=$('#settings [name=pattern]');p.value+=(p.value&&!p.value.endsWith('_')&&!p.value.endsWith(' - ')?(p.value.includes('_')?'_':' - '):'')+'{'+v+'}';p.focus();return
 }
 case 'extra':return editExtra(v==null?-1:+v)
 case 'remove':{
  if(!confirm('Fjarlægja þessa viðbótarfærslu úr gögnum til endurskoðanda?'))return
  el.disabled=true
  try{await saveConfig({action:'adjustments',company:firm,year,rows:extras().filter((_,i)=>i!==+v)})}
  catch(e){el.disabled=false;$('#extra [role=alert]').textContent=e.message}
 }
 }
}
const filtersForBank=()=>({month:'',sub:'',sort:'',q:'',page:0})
document.addEventListener('click',e=>{
 if(e.target===$('#veil'))return menu(false)
 const link=e.target.closest('[data-tab]'),btn=e.target.closest('[data-act]')
 if(link&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();go(link.dataset.tab)}
 if(btn)act(btn).catch(err=>toast(err.message))
})
document.addEventListener('input',e=>{
 const k=e.target.dataset.query
 if(!k)return
 const f=filters();f[k]=e.target.value;f.page=0
 if(k==='q'){delete f.exact;selected=null;f.limit=40;f.scroll=0;if($('.parties'))$('.parties').scrollTop=0}
 paint()
})
document.addEventListener('change',e=>{
 if(e.target.id==='bankFile')return inspect(e.target.files[0])
 const k=e.target.dataset.filter,v=e.target.value
 if(!k)return
 if(k==='firm'||k==='year'){
  if(k==='year'&&tab==='sala'&&archiveYear(v)){
   state.register??={}
   state.register.archive=v
   if(state.register.sala)Object.assign(state.register.sala,{source:'',month:'',status:'active',page:0,cat:'all'})
   return go('sala')
  }
  if(k==='firm'){firm=v;rememberFirm(firm)}else year=+v
  const archive=k==='firm'?state.register?.archive:undefined
  state={register:{archive}};selected=null;focusRef='';cache={};return go(tab)
 }
 const f=filters();f[k]=v;f.page=0
 if(tab==='adilar'&&['kind','sort'].includes(k)){selected=null;f.limit=40;f.scroll=0;$('.parties').scrollTop=0}
 paint()
})
window.addEventListener('popstate',e=>{
 const s=e.state
 if(!s)return
 if(firm!==s.firm||year!==s.year){firm=s.firm;year=s.year;state={};selected=null;cache={}}
 if(s.tab==='sala'){state.register??={};state.register.archive=archiveYear(new URLSearchParams(location.search).get('archive'))}
 if(s.tab==='adilar'&&!s.detail&&matchMedia('(max-width:820px)').matches)selected=null
 go(s.tab,false)
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)})
dlg.addEventListener('close',()=>{upload=null;dlg.innerHTML=''})
history.replaceState({tab,firm,year},'',location.href)
render()

function printAnnual(){
 const {lines,rep,vat,balance,bank,docs}=model
 if(!lines||!vat||!balance||!bank||!docs||!model.admin){toast('Sæktu öll gögn áður en þú prentar uppgjörið.');return}
 const paper=document.createElement('article')
 paper.id='annual-paper'
 const page=(title,number,body)=>`<section><header><img src="./icon-192.png" width="42" alt=""> HEIMDALL &nbsp; / &nbsp; ${firms[firm]} · ${year}<span>Drög · ${number}</span></header><h1>${title}</h1>${body}</section>`
 const note='<p>Fjárhæðir í krónum · ≈ Áætlun &nbsp; ≤ Efri mörk &nbsp; ≥ Neðri mörk &nbsp; — Ómælt eða á ekki við</p>'
 const pos=rows=>rows.map(r=>summaryRow(r.heiti,figure(r))).join('')
 const pending=bank.filter(unresolved).length
 paper.innerHTML=page('Rekstrarreikningur',1,`<p>1. janúar – ${date(rep.til)} · Án VSK</p>${model.warning}${lines.map(l=>summaryRow(l.heiti,figure(l.ar),l.rod==='samtals')).join('')}${note}
 ${hint('Mæld afkoma er fyrir laun og afskriftir. Endanlegur hagnaður liggur ekki fyrir.')}`)+
 page('Efnahagsreikningur',2,`<p>Stöðumynd · ${date(rep.efnahagur.dags)} · Staðfesta þarf stöður um áramót.</p><h2>Eignir</h2>${pos(balance.eignir)}<h2>Skuldir og eigið fé</h2>${pos([...balance.skuldir,balance.eigid_fe])}${note}
 <h2>Afstemming</h2>${summaryRow('Bankafærslur alls',fmt(bank.length))}${summaryRow('Þar af til yfirferðar',fmt(pending))}${summaryRow('Óflokkuð fylgiskjöl',fmt(docs.filter(x=>!x.flokkur&&!x.undirflokkur).length))}`)+
 page('Mánaðaryfirlit og VSK',3,`<div class="vrow captions"><span>Mánuður</span><span>Tekjur án VSK</span><span>Útskattur</span><span>Innskattur</span></div>
 ${months.map((m,i)=>`<div class="vrow"><span>${fullMonths[i]}</span><b>${figure(line('tekjur')?.manudir[i])}</b><b>${fmt(vat.manudir[i]?.utskattur)}</b><b>${fmt(vat.manudir[i]?.innskattur)}</b></div>`).join('')}
 <h2>Uppgjörstímabil</h2><div class="vrow captions"><span>Tímabil</span><span>Mismunur VSK</span><span>Skilað</span><span>Greitt (banki)</span></div>
 ${vat.timabil.map(t=>`<div class="vrow"><span>${esc(t.heiti)}</span><b>${fmt(t.til_greidslu)}</b><b>${fmt(t.skilad?.til_greidslu)}</b><b>${fmt(t.greitt)}</b></div>`).join('')}${note}
 <p>Drög til yfirferðar. Staðfestið umfang gagnanna, flokkun og frádrátt fyrir skil.</p>`)+
 (extras().length?page('Viðbótargögn',4,`<p>Skýringar fyrir endurskoðanda. Þær hafa ekki áhrif á samtölur uppgjörsins.</p>`+extras().map(x=>`<div class="memo">${summaryRow(date(x.date)+' · '+x.kind+' · '+x.name,kr(x.amount))}<small>${esc(x.note)}</small></div>`).join('')):'')
 document.querySelector('#annual-paper')?.remove()
 document.body.append(paper)
 window.addEventListener('afterprint',()=>paper.remove(),{once:true})
 if(androidApp)window.prompt('Heimdall.Print','');else window.print()
}
