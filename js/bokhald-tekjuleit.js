// Heimdall • read-only sales register, shared by Fjármál and Bókhald.
import icons from '/heimdall/icons.js'
import {fullMonths,firms,searchKey} from '/heimdall/gogn.js'
async function saveBlob(blob,name){
 if(location.pathname.startsWith('/heimdall/'))return (await import('/heimdall/uppsetning.js')).saveBlob(blob,name)
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
const style=document.createElement('link')
style.rel='stylesheet';style.href='/js/bokhald-tekjuleit.css';document.head.appendChild(style)
const paths={uttekt:'M9 9a4 4 0 0 1 8 0v12H9zM9 11h8M9 17h8M13 5V2l6 1M13 5 7 3M10 6Q4 6 4 14v3',
 bud:'M4 10v11h16V10M2 9l2-6h16l2 6a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0ZM9 21v-7h6v7',
 brunakerfi:'M5 17h14l-1.5-3V9a5.5 5.5 0 0 0-11 0v5L5 17ZM10 20q2 3 4 0M2 10q0-4 2-6m18 6q0-4-2-6'}
const icon=(k,n=17)=>`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[k]?'<path d="'+paths[k]+'"/>':icons[k]||icons.Layers}</svg>`
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=new Intl.NumberFormat('de-DE',{maximumFractionDigits:0})
const num=x=>x==null?'—':fmt.format(x),money=x=>x==null?'—':num(x)+' kr.'
const date=d=>d?String(d).slice(0,10).split('-').reverse().join('-'):'—'
const kt=x=>/^(?!0{10}|9{10})\d{10}$/.test(String(x||'').replace(/\D/g,''))?String(x).replace(/\D/g,''):''
const displayKt=x=>kt(x)?kt(x).replace(/(\d{6})(\d{4})/,'$1-$2'):''
const fold=x=>searchKey(x).replace(/\s/g,'')
const sum=rows=>rows.some(x=>x.gross==null)?null:rows.reduce((n,x)=>n+Number(x.gross),0)
const titles={sala:'Sölureikningar',hreyfingar:'Hreyfingarlisti',krofur:'Kröfuyfirlit',tekjur:'Tekjur og staða'}
const cats={all:'Allt',uttekt:'Slökkvitækjaúttektir',bud:'Sala úr verslun',brunakerfi:'Brunakerfisúttektir',slokkvikerfi:'Slökkvikerfi',vatnsudakerfi:'Vatnsúðakerfi',kerfi:'Önnur kerfi',oflokkad:'Óflokkað'}
const col={all:'FileText',oflokkad:'AlertCircle',paid:'CheckCheck',sent:'FileUp',late:'AlertCircle',unsent:'Inbox',open:'FileText'}
const origins={payday:'Payday',stolpi:'Stólpi',app:'Söluborð',bank:'Banki'}
const methods={kort:'Kort',reidufe:'Reiðufé',greitt_sidar:'Greitt síðar',reikningur:'Reikningur'}
const issuedFlag=f=>['paid','sent','late','historic'].includes(f)
const revenueMethods={kort:'Kort',reidufe:'Reiðufé',reikningur:'Reikningsviðskipti',greitt_sidar:'Greitt síðar',annad:'Annar / óþekktur máti',stolpi:'Stólpi · máti óstaðfestur'}
const netSum=rows=>rows.some(x=>x.net==null||x.net===''||!Number.isFinite(Number(x.net)))?null:rows.reduce((n,x)=>n+Number(x.net),0)
const labels={paid:'Greitt',sent:'Útgefið',late:'Gjalddagi liðinn',open:'Ógreitt',unsent:'Ósent',historic:'Opið við yfirfærslu',credit:'Kredit',void:'Bakfært',final:'Afgreitt',unknown:'Óstaðfest'}
const today=new Date().toISOString().slice(0,10)
// Compare year-to-date with the same day last year, including leap-day clamping.
function previousCutoff(year){
 if(Number(year)!==Number(today.slice(0,4)))return null
 const y=Number(year)-1,m=Number(today.slice(5,7)),d=Number(today.slice(8,10))
 return y+'-'+String(m).padStart(2,'0')+'-'+String(Math.min(d,new Date(Date.UTC(y,m,0)).getUTCDate())).padStart(2,'0')
}
const flag=x=>{
 if(['CANCELLED','kreditfaert'].includes(x.status))return 'void'
 if(['CREDIT','kreditreikningur'].includes(x.status))return 'credit'
 if(x.status==='opid_vid_yfirtoku')return 'historic'
 if(['PAID','greitt'].includes(x.status)||x.paid)return 'paid'
 if(x.status==='SENT')return x.due&&x.due<today?'late':'sent'
 if(x.status==='final')return 'final'
 return 'unknown'
}
const button=(key,t,cls='',attrs='')=>`<button type="button" class="${cls}" data-ht="${esc(key)}" ${attrs}>${t}</button>`
const link=(href,t)=>`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${t} ${icon('ArrowUpRight',15)}</a>`
const select=(k,opts,val,l)=>`<select aria-label="${l}" data-hs="${k}">${Object.entries(opts).map(([v,t])=>`<option value="${esc(v)}" ${String(val)===v?'selected':''}>${esc(t)}</option>`).join('')}</select>`
const warn=t=>`<div class="ht-note">${icon('Info')}<span>${t}</span></div>`
async function read(url){
 const r=await fetch('/api/'+url,{cache:'no-store',credentials:'same-origin'})
 if([401,403].includes(r.status))throw Object.assign(Error('Skráðu þig inn sem stjórnandi.'),{auth:true})
 if(!r.ok)throw Error('Ekki tókst að sækja öll gögn.')
 return r.json()
}
const initial=()=>({q:'',cat:'all',status:'active',month:'',source:'',delivery:'',sort:'d',dir:-1,page:0,person:''})
const oldSl='https://slokkvitaeki.netlify.app/#'
const source=(sl,m)=>m==='hreyfingar'?link(oldSl+'hreyfingarlisti','Hreyfingarlisti Slökkvitækja'):m==='krofur'?link(sl?oldSl+'krofu-yfirlit':'/#krofuyfirlit','Opna eldra kröfuyfirlit'):''
function claims(sl,data,bh){
 if(!sl){
  const issued=new Map(data.radir.map(r=>[r.id,r]))
  return bh.rows.concat(bh.onnur_ar||[]).filter(r=>!r.excluded&&!r.hidden).map(r=>{
   const orig=issued.get('b'+r.id)
   return {...orig,id:'b'+r.id,n:r.tilvisun,src:orig?.src||(r.source==='payday'?'payday':'bank'),name:r.customer_name,kt:r.kt,
    gross:r.amount,net:r.amount_override!=null?null:orig?.net,d:r.gjalddagi,due:r.gjalddagi,issue:orig?.d,paid:r.bank_date||r.greidsla_date,
    flag:r.paid?'paid':r.overdue?'late':'open',proof:r.paid_manual?'Handvirk staðfesting':r.bank_paid?'Pöruð bankafærsla':r.paid_status?'Greiðslustaða reiknings':'',adjusted:r.amount_override!=null}
  })
 }
 const issued=new Map(data.radir.filter(x=>x.link).map(r=>['a'+r.link,r]))
 return data.hreyfingar.filter(x=>!['CREDIT','CANCELLED'].includes(x.status)&&!['CANCELLED','CREDIT'].includes(x.invoiceStatus)&&(x.method==='reikningur'||x.claim||x.issued)).map(x=>{
  const inv=issued.get(x.id)
  const f=x.status==='PAID'?'paid':!x.claim&&!x.issued&&!x.invoiced?'unsent':inv?.status==='SENT'?(flag(inv)==='late'?'late':'open'):'unknown'
  return {...x,flag:f,mailAt:inv?.mailAt,xmlRejectedAt:inv?.xmlRejectedAt}
 })
}
export async function mount({host,firm,year,mode='sala',state={},go,party,classic=false}){
 const sl=firm==='slokkvitaeki',mov=mode==='hreyfingar',debt=mode==='krofur',revenue=mode==='tekjur'
 if(mode==='sala'&&state.person){state.sala={...initial(),person:state.person,status:'all'};delete state.person}
 const f=state[mode]??=initial(),period=mode==='sala'&&(classic?f.period:state.archive)||year
 const scope=firm+':'+period
 const cache=state.cache??={}
 const cached=(key,url)=>cache[key]??=read(url).catch(e=>{delete cache[key];throw e})
 const load=()=>cached(scope,'bok-hragogn?tafla=utgefnir&felag='+firm+'&ar='+period)
 const rerun=()=>mount({host,firm,year,mode,state,go,party,classic})
 const seq=host.htSeq=(host.htSeq||0)+1
 const active=()=>host.isConnected&&seq===host.htSeq
 const tabs=Object.keys(titles).filter(t=>sl||t!=='hreyfingar')
 const mast=`<div class="ht-mast"><div><small>${firms[firm]} <i>·</i> ${period==='oll'?'Öll ár':period}</small><h1>${titles[mode]}</h1></div><div class="ht-links">${source(sl,mode)}${classic?link('/heimdall/fjarmal.html?tab=sala&company='+firm+'&year='+year,'Heimdall'):''}</div></div>
 <div class="ht-tabs">${tabs.map(t=>button('nav:'+t,titles[t],'',t===mode?'aria-current="page"':'')).join('')}</div>`
 host.className='ht';host.innerHTML=mast+'<div class="ht-loading">Sæki gögn…</div>'
 host.onclick=e=>{
  const k=e.target.closest('[data-ht]')?.dataset.ht
  if(k?.startsWith('nav:'))go(k.slice(4))
  if(k==='retry'){state.cache={};rerun()}
 }
 try{
  if(revenue){
   const pc=previousCutoff(year)
   const [rep,live,data,prev,bh]=await Promise.all([cached('rep'+year+':'+firm,'rekstrarskyrsla?ar='+year+'&greitt='+firm+(sl?'&sundur=1':'')).catch(()=>null),cached('live','fjarmal-yfirlit').catch(()=>null),load(),pc?cached('compare:'+pc,'rekstrarskyrsla?ar='+(Number(year)-1)+'&til='+pc).catch(()=>null):null,sl?null:cached('bh'+year,'krofur-yfirlit?year='+year).catch(()=>null)])
   if(active())report({host,mast,rep,live,data,prev,bh,sl,firm,year,state,go,pc})
   return
  }
  const [data,bh]=await Promise.all([load(),debt&&!sl?cached('bh'+year,'krofur-yfirlit?year='+year):null])
  if(!active())return
  if(data.felag!==firm||String(data.ar)!==String(period)||!Array.isArray(data.radir))throw Error()
  const raw=debt?claims(sl,data,bh):mov?data.hreyfingar:data.radir
  const rows=raw.map(x=>{
   const cat=Object.hasOwn(cats,x.cat)?x.cat:'oflokkad'
   return {...x,cat,flag:x.flag||flag(x),match:[x.name,x.kt,x.n,x.ref,x.gross,date(x.d),cats[cat]].map(fold).join('|')}
  })
  list({host,mast,rows,sl,firm,mode,f,year,period,state,go,party,rerun,classic,mov,debt,data,bh})
 }catch(err){
  if(!active())return
  host.innerHTML=mast+warn(err.auth?`Stjórnandaaðgang þarf til að lesa bókhaldið. <a href="/adgangar.html?next=${encodeURIComponent(location.pathname+location.search+location.hash)}">Skrá inn</a>`:'Ekki tókst að sækja allt yfirlitið. '+button('retry','Reyna aftur'))
 }
}

function list({host,mast,rows,sl,firm,mode,f,year,period,state,go,party,rerun,classic,mov,debt,data,bh}){
 const months={'':'Allir mánuðir',...Object.fromEntries(fullMonths.map((m,i)=>['m'+String(i+1).padStart(2,'0'),m]))}
 const reg=mode==='sala',dateHeading=debt&&!sl?'Gjalddagi':mov||debt?'Söludagur':'Útgáfa'
 const statuses={...(reg?{issued:'Gildir útgefnir (tekjuyfirlit)'}:{}),active:debt?'Allar kröfur':mov?'Virkar sölur':'Gildir reikningar',...(!debt?{all:'Með kredit og bakfærslum'}:{}),...Object.fromEntries(Object.entries(labels).filter(([k])=>rows.some(r=>r.flag===k)))}
 const sources={'':'Allar heimildir',...Object.fromEntries(Object.entries(origins).filter(([k])=>rows.some(r=>r.src===k)))}
 const periods={'oll':'Öll ár'}
 for(let y=new Date().getFullYear();y>=2021;y--)periods['y'+y]=String(y)
 const typeOptions=Object.entries(cats).filter(([k])=>k==='all'||['uttekt','bud','brunakerfi'].includes(k)||rows.some(x=>x.cat===k))
 const subtitle=debt?(sl?'Eftir söludegi · Reikningsviðskipti úr Hreyfingarlista':'Eftir gjalddaga · Sýnilegar kröfur með leiðréttingum úr kröfuyfirliti'):mov?'Sölur úr appinu · Kort, reiðufé og reikningar':sl?'Útgefnir reikningar úr Payday og Stólpa':'Útgefnir reikningar úr Payday'
 const messages=[
  data.attachmentsFailed&&'Hluti fylgiskjala náðist ekki.',
  data.deliveryFailed&&reg&&'Sendingarsaga er ófullkomin.',
  data.typesFailed&&reg&&'Flokkun úr Stólpa náðist ekki.',
  bh?.warnings?.length&&'Athugasemdir fylgja kröfuyfirlitinu. Athugaðu frumgögn.'
 ].filter(Boolean)
 const statusLine=()=>`<div class="ht-filters">
  <label>${icon('Search',19)}<input type="search" aria-label="Leita í færslum" placeholder="Nafn, kt., númer eða upphæð…" value="${esc(f.q)}"></label>
  ${reg&&classic?select('period',periods,period==='oll'?'oll':'y'+period,'Ár í leit'):''}
  ${select('month',months,f.month?'m'+f.month:'','Mánuður')+select('status',statuses,f.status,'Staða')}
  ${Object.keys(sources).length>2?select('source',sources,f.source,'Uppruni'):''}
  ${sl&&reg?select('delivery',{'':'Allar sendingar',claim:'Krafa send',mail:'Póstur skráður',xml:'Höfnun XML skráð'},f.delivery,'Sendingarsaga'):''}
  ${mov?select('method',{'':'Allir greiðslumátar',...methods},f.method||'','Greiðslumáti'):''}
  ${button('clear',icon('RotateCcw'),'ht-icon','aria-label="Hreinsa síur" title="Hreinsa síur"')}
 </div>`
 const size=40
 const coll=new Intl.Collator('is',{numeric:true,sensitivity:'base'})
 let result=[]
 function reset(){
  host.innerHTML=mast+messages.map(warn).join('')+`<div class="ht-cards" role="group" aria-label="Flokkun"></div>
 <div class="ht-box">${statusLine()}<div class="ht-results"></div></div>
 <div class="ht-foot">${reg&&sl?'„Opið við yfirfærslu“ er söguleg staða í Stólpa. Staðfesting á móttöku liggur ekki fyrir. ':''}${reg&&!sl?'Bankafrit reikninga eru undanskilin. ':''}${mov?'Sölur geta einnig birst í reikningalistanum. ':''}${source(sl,reg&&sl?'hreyfingar':reg?'krofur':'')}</div><dialog class="ht-dialog"></dialog>`
  update()
 }
 function update(){
  const q=fold(f.q)
  const base=rows.filter(r=>(!q||r.match.includes(q))&&(!f.month||r.d?.slice(5,7)===f.month)&&(!f.source||f.source===r.src)&&
   (!f.person||kt(r.kt)===f.person)&&(!f.method||r.method===f.method)&&
   (!f.delivery||({claim:r.claim,xml:r.xmlRejectedAt,mail:r.mailAt})[f.delivery])&&
   (f.status==='issued'?issuedFlag(r.flag):f.status==='active'?!['void','credit'].includes(r.flag):f.status==='all'||f.status===r.flag))
  const group=r=>sl?r.cat:r.flag
  const cards=sl?typeOptions:[['all','Allt'],...Object.entries(labels).filter(([k])=>rows.some(r=>r.flag===k)&&(!['credit','void'].includes(k)||base.some(r=>r.flag===k)))]
  if(!cards.some(([k])=>f.cat===k))f.cat='all'
  host.querySelector('.ht-cards').innerHTML=cards.map(([k,t])=>{
   const subset=k==='all'?base:base.filter(r=>group(r)===k)
   return button('cat:'+k,`<span>${icon(col[k]||k,19)} ${t}</span><strong>${num(subset.length)}</strong><small>${money(sum(subset))}</small>`,'ht-tile ht-'+k,'aria-pressed="'+(f.cat===k)+'"')
  }).join('')
  result=f.cat==='all'?base:base.filter(r=>group(r)===f.cat)
  result.sort((a,b)=>f.dir*((f.sort==='gross'?Number(a.gross)-Number(b.gross):coll.compare(a[f.sort]??'',b[f.sort]??''))||coll.compare(a.n,b.n)||coll.compare(a.id,b.id)))
  f.page=Math.min(f.page,Math.max(0,Math.ceil(result.length/size)-1))
  const start=f.page*size
  const sort=(k,t)=>button('sort:'+k,t+(k===f.sort?f.dir<0?' ↓':' ↑':''))
  const grid=`<div class="ht-grid ht-head">${sort('d',dateHeading)}${sort('n',mov||debt&&sl?'Sala':'Reikningur')}${sort('name','Viðskiptavinur')}${sl?sort('cat','Flokkur'):sort('due','Gjalddagi')}${sort('flag','Staða')}${sort('gross','Með VSK')}<span></span></div>`
  const body=result.slice(start,start+size).map((r,i)=>{
   const extra=mov?methods[r.method]||r.method:debt&&sl?(r.claim?'Krafa send':r.issued?'Útgefið':''):origins[r.src]
   return button('row:'+(start+i),`<span class="ht-date">${date(r.d)}<small>${esc(extra)}</small></span>
   <span class="ht-number">${esc(r.n||'—')}<small>${esc(r.ref||'')}</small></span>
   <span class="ht-customer">${esc(r.name||'Óskráður viðskiptavinur')}<small>${esc(displayKt(r.kt))}${r.files?.length?' · '+icon('Files',14)+' '+r.files.length:''}</small></span>
   ${sl?`<span class="ht-pill ht-${r.cat}">${icon(col[r.cat]||r.cat,15)}${cats[r.cat]}</span>`:`<span class="ht-dd">${date(r.due)}</span>`}
   <span class="ht-badge ht-${r.flag}">${labels[r.flag]}</span><strong>${money(r.gross)}<small>${r.net==null?'Án VSK: óstaðfest':money(r.net)+' án VSK'}</small></strong>${icon('ChevronRight',16)}`,'ht-grid ht-row')
  }).join('')
  const total=sum(result), exceptional=result.some(x=>['void','credit'].includes(x.flag))
  host.querySelector('.ht-results').innerHTML=`<div class="ht-meta"><span><b>${num(result.length)} færslur</b> · ${exceptional?'Með leiðréttingum · ':''}${money(total)} með VSK<small>${subtitle}</small></span>
  ${f.person?button('clear',esc(displayKt(f.person))+icon('X',15)):''}
  ${select('order',{'d-':'Nýjast fyrst','d+':'Elst fyrst','gross-':'Hæst fyrst','gross+':'Lægst fyrst','name+':'Nafn A–Ö','n-':'Númer ↓','cat+':'Flokkur','flag+':'Staða'},f.sort+(f.dir===1?'+':'-'),'Röðun')}
  ${button('csv',icon('Download')+' CSV','',result.length?'':'disabled')}</div>
  ${result.length?grid+body:`<div class="ht-empty">${icon('Inbox',31)} Engar færslur fundust. ${button('clear','Hreinsa síur')}</div>`}
  ${result.length>size?`<div class="ht-page">${button('prev',icon('ChevronLeft')+' Fyrri','',start?'':'disabled')} ${start+1}–${Math.min(result.length,start+size)} af ${num(result.length)} ${button('next','Næsta '+icon('ChevronRight'),'',start+size<result.length?'':'disabled')}</div>`:''}`
 }
 host.oninput=e=>{if(e.target.type==='search'){f.q=e.target.value;f.person='';f.page=0;update()}}
 host.onchange=e=>{
  const k=e.target.dataset.hs,v=e.target.value
  if(!k)return
  f.page=0
  if(k==='period'){f.period=v==='oll'?v:+v.slice(1);f.status='active';f.cat='all';f.source='';return rerun()}
  if(k==='order'){f.sort=v.slice(0,-1);f.dir=v.endsWith('-')?-1:1}
  else f[k]=k==='month'?v.slice(1):v
  if(k==='status'&&!sl)f.cat='all'
  update()
 }
 const route=host.onclick
 host.onclick=e=>{
  const el=e.target.closest('[data-ht]')
  if(!el)return
  const [act,v]=el.dataset.ht.split(':')
  const dlg=host.querySelector('dialog')
  if(act==='nav')return route(e)
  if(act==='clear'){Object.assign(f,initial(),{method:''});return reset()}
  if(act==='csv')return csv(result,mode,firm,period,sl,dateHeading,f)
  if(act==='row')return detail(dlg,result[+v],sl,mode,dateHeading,party&&String(period)===String(year))
  if(act==='close')return dlg.close()
  if(act==='party'&&party){
   const x=result.find(r=>r.id===dlg.dataset.row)
   dlg.close();return party(kt(x.kt))
  }
  if(act==='person'){
   const x=result.find(r=>r.id===dlg.dataset.row)
   dlg.close()
   const filter={...initial(),person:kt(x.kt),q:kt(x.kt)?'':x.name,status:'all',period}
   if(reg){Object.assign(f,filter);reset();return}
   state.archive='';state.sala=filter;return go('sala')
  }
  if(act==='related'){
   const x=result.find(r=>r.id===dlg.dataset.row)
   dlg.close()
   if(v==='sala')state.archive=''
   state[v]={...initial(),q:mov||debt&&sl?x.n:x.ref||x.n,status:v==='krofur'?'active':'all',period:v==='sala'?period:undefined}
   return go(v)
  }
  if(act==='prev'||act==='next'){f.page+=act==='next'?1:-1;update();host.querySelector('.ht-meta').scrollIntoView({block:'center'});return}
  if(act==='cat')f.cat=f.cat===v?'all':v
  if(act==='sort'){f.dir=f.sort===v?-f.dir:['d','gross','n'].includes(v)?-1:1;f.sort=v}
  f.page=0;update()
 }
 reset()
}
function detail(dlg,r,sl,mode,dateHeading,canVisit){
 const line=(k,v)=>v!=null&&v!==''?`<div><span>${k}</span><b>${esc(v)}</b></div>`:''
 const app=r.src==='app'
 const invoice=app?r.ref:r.n
 const canJump=sl&&r.link&&r.d?.slice(0,4)===(new URLSearchParams(location.search).get('year')||String(new Date().getFullYear()))
 dlg.dataset.row=r.id
 dlg.innerHTML=`<div class="ht-close"><small>${esc(origins[r.src])} · ${esc(r.n)}</small>${button('close',icon('X'),'ht-icon','aria-label="Loka"')}</div>
 <h2>${esc(r.name||'Óskráður viðskiptavinur')}</h2><small>${esc(displayKt(r.kt))}</small>
 <div class="ht-balance"><strong>${money(r.gross)}</strong><span class="ht-badge ht-${r.flag}">${labels[r.flag]}</span></div>
 <div class="ht-lines">
 ${line('Reikningur',invoice)}${line('Tilvísun',app?r.n:r.ref)}${line(dateHeading,date(r.d))}${r.issue?line('Útgáfa',date(r.issue)):''}
 ${r.due&&dateHeading!=='Gjalddagi'?line(r.src==='stolpi'?'Eindagi':'Gjalddagi',date(r.due)):''}
 ${line('Greiðslumáti',methods[r.method]||r.method)}${r.net!=null?line('Án VSK',money(r.net))+line('VSK',r.gross!=null?money(r.gross-r.net):''):''}
 ${sl?line('Flokkur',cats[r.cat])+line('Heimild flokkunar',r.why):''}
 ${r.claim?line('Krafa send',date(r.claim)):''}${r.mailAt?line('Póstsending skráð',date(r.mailAt)):''}${r.xmlRejectedAt?line('Höfnun XML skráð',date(r.xmlRejectedAt)):''}
 ${r.paid?line('Greiðsla',date(r.paid)):''}${line('Staðfesting',r.proof)}${r.adjusted?line('Upphæð','Leiðrétt í kröfuyfirliti'):''}
 </div>
 ${r.flag==='historic'?warn('Staðan miðast við yfirfærslu úr Stólpa. Núverandi skuld er óstaðfest.'):''}
 ${r.claim||r.mailAt||r.xmlRejectedAt?warn('Sendingarsaga staðfestir ekki móttöku hjá viðtakanda.'):''}
 <div class="ht-files">${r.pdf?link(r.pdf,icon('FileText')+' Opna reikning'):'<small>Enginn staðfestur tengill á reikningsskjal.</small>'}
 ${(r.files||[]).map(d=>link(d.url,icon('Files')+' '+esc(d.name||'Fylgiskjal'))).join('')}</div>
 <div class="ht-links">${kt(r.kt)||r.name?button('person',icon('Search')+' Reikningar viðskiptavinar'):''}
 ${canVisit&&kt(r.kt)?button('party',icon('BookOpen')+' Hreyfingar aðila'):''}
 ${app&&r.ref?button('related:sala','Finna reikning'):''}${canJump?button('related:hreyfingar','Finna sölu'):''}
 ${source(sl,mode==='hreyfingar'?'hreyfingar':'krofur')}</div>`
 dlg.showModal()
}
function csv(rows,mode,firm,year,sl,dateHeading,f={}){
 const cell=v=>'"'+(typeof v==='number'?v:String(v??'').replace(/^[\s]*[=+@-]/,s=>"'"+s)).toString().replace(/"/g,'""')+'"'
 const csv=[[dateHeading,'Númer','Tilvísun','Viðskiptavinur','Kennitala','Flokkur','Heimild','Staða','Greiðslumáti','Án VSK','Með VSK','Krafa send','Greiðsla'],
 ...rows.map(x=>[date(x.d),x.n,x.ref,x.name,displayKt(x.kt),sl?cats[x.cat]:'',origins[x.src],labels[x.flag],methods[x.method]||x.method,x.net,x.gross,x.claim?date(x.claim):'',x.paid?date(x.paid):''])]
 saveBlob(new Blob(['\ufeff'+csv.map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'Heimdall_'+firm+'_'+mode+'_'+year+(f.month?'_'+f.month:'')+(f.method?'_'+f.method:'')+'.csv')
}

function report({host,mast,rep,live,data,prev,bh,sl,firm,year,state,go,pc}){
 const current=live?.leidinni?.[sl?'sl':'bh']
 const series=sl?rep?.sl?.samtals:rep?.bh?.virdi
 const grossSeries=sl?rep?.sl?.samtals_mvsk:rep?.bh?.virdi_mvsk
 // The annual API appends k=ar immediately after the months elapsed, not at index 12.
 const periods=Array.isArray(rep?.timabil)?rep.timabil:[]
 const byPeriod=new Map(periods.map((p,i)=>[p.k,Array.isArray(series)?series[i]:null]))
 const grossByPeriod=new Map(periods.map((p,i)=>[p.k,Array.isArray(grossSeries)?grossSeries[i]:null]))
 const annual=byPeriod.get('ar'),annualGross=grossByPeriod.get('ar')
 const cutoff=/^\d{4}-\d{2}-\d{2}$/.test(rep?.til||'')?rep.til:null
 const elapsed=i=>Number(year)<Number(today.slice(0,4))||Number(year)===Number(today.slice(0,4))&&i+1<=Number(today.slice(5,7))
 const issued=data.radir.filter(x=>issuedFlag(flag(x)))
 const sales=sl&&Array.isArray(rep?.sl?.faerslur)?rep.sl.faerslur:null
 const rowsByMonth=fullMonths.map((_,i)=>issued.filter(x=>Number(x.d?.slice(5,7))===i+1))
 const amounts=rowsByMonth.map((rows,i)=>rows.length||elapsed(i)?sum(rows):null)
 const nets=rowsByMonth.map((rows,i)=>rows.length||elapsed(i)?netSum(rows):null)
 const payments=rep?.greitt?.felag===firm&&Array.isArray(rep.greitt.radir)?rep.greitt.radir:null
 const paidByMonth=fullMonths.map((_,i)=>payments&&elapsed(i)?payments.filter(x=>Number(x.d?.slice(5,7))===i+1):null)
 const paidGross=payments?sum(payments):null,paidNet=payments?netSum(payments):null
 const prior=pc&&prev?.til===pc?prev:null
 const priorSeries=sl?prior?.sl?.samtals:prior?.bh?.virdi,priorGrossSeries=sl?prior?.sl?.samtals_mvsk:prior?.bh?.virdi_mvsk
 const priorPeriods=Array.isArray(prior?.timabil)?prior.timabil:[]
 const priorGross=new Map(priorPeriods.map((p,i)=>[p.k,priorGrossSeries?.[i]])),priorNet=new Map(priorPeriods.map((p,i)=>[p.k,priorSeries?.[i]]))
 const ratio=(now,old)=>now!=null&&old!=null&&old>0?(now-old)*100/old:null
 const percent=(now,old)=>{const p=ratio(now,old);return p==null?'—':(p>0?'+':'')+p.toLocaleString('is-IS',{maximumFractionDigits:1})+'%'}
 const changeClass=(now,old)=>{const p=ratio(now,old);return p==null?'':p<0?'ht-down':p>0?'ht-up':''}
 const lateRows=sl&&Array.isArray(data.hreyfingar)?claims(true,data,null).filter(r=>r.flag==='late'):null
 const overdue=sl?(lateRows?sum(lateRows):null):bh?.summary?.overdue??null
 const overdueN=sl?lateRows?.length:bh?.summary?.overdue_count
 const snapshot=live?.bru_osent_ky
 const unbilled=!sl&&snapshot?.heimild==='kroufu-yfirlit-cg02'?snapshot.vinna_an_draga_kr??null:null
 const liveOld=!sl&&snapshot?.updated_at&&Date.now()-Date.parse(snapshot.updated_at)>86400000
 const legacy=sl?oldSl+'krofu-yfirlit':'/#krofuyfirlit'
 const title=sl?'Tekjur':'Áunnið virði (áætlað)'
 const netLine=x=>`<small style="display:block;font-size:.78em;font-weight:400;opacity:.8">${x==null?'Án VSK: óstaðfest':money(x)+' án VSK'}</small>`
 const dual=(gross,net,estimate=false)=>`<span style="display:inline-block"><b>${money(gross)}</b><small style="display:block;font-size:.78em;font-weight:400;opacity:.8">${gross==null?'Með VSK: óstaðfest':estimate?'Áætlað með 24% VSK':'Með VSK'}</small>${netLine(net)}</span>`
 const item=(key,t,gross,net,n,estimate=false)=>button(key,`<small>${t}</small><strong>${money(gross)}</strong><small>${gross==null?'Með VSK: óstaðfest':estimate?'Áætlað með 24% VSK':'Með VSK'}</small>${netLine(net)}<small>${n} ${icon('ArrowRight',14)}</small>`,'ht-stat')
 const revenueCard=sales?item('revenue:all',title,annualGross,annual,cutoff?'Til '+date(cutoff)+' · Sjá færslur':'Sjá færslur'):item('nav:rekstur',title,annualGross,annual,cutoff?'Til '+date(cutoff)+' · Rekstrarreikningur':'Rekstrarreikningur',!sl)
 const breakdown=sales?'<div class="ht-box ht-revenue"><div class="ht-meta"><h2>Tekjur eftir greiðslumáta</h2>'+button('revenue:all','Allar sölufærslur '+icon('ArrowRight'))+'</div><div class="ht-cards">'+Object.entries(revenueMethods).map(([key,label])=>{
  const subset=sales.filter(r=>r.method===key)
  return item('revenue:'+key,label,sum(subset),netSum(subset),num(subset.length)+' færslur')
 }).join('')+'</div><div class="ht-foot">Eftir söludegi, kreditnótur á dag frumsölu. Greiðslumáti er skráður sölumáti, ekki staðfest bankainnborgun. Stólpi er sér og án VSK áætlað. Rúnun getur valdið krónu fráviki milli samtalna.</div></div>':''
 const month=(m,i)=>`<div class="ht-month ht-month-flow"><b>${m}</b>
 <div class="ht-month-cell"><small class="ht-mobile-label">${title}</small>${sales&&byPeriod.has('a'+(i+1))?button('revenue:m'+(i+1),dual(grossByPeriod.get('a'+(i+1)),byPeriod.get('a'+(i+1)))+' '+icon('ChevronRight',16),'','aria-label="Sjá sölufærslur í '+m.toLowerCase()+'"'):dual(grossByPeriod.get('a'+(i+1)),byPeriod.get('a'+(i+1)),!sl)}</div>
 <div class="ht-month-cell"><small class="ht-mobile-label">Reikningsfært</small>${button('m:'+i,dual(amounts[i],nets[i])+' '+icon('ChevronRight',16),'','aria-label="Sjá reikninga í '+m.toLowerCase()+'"'+(amounts[i]===null&&!elapsed(i)?' disabled':''))}</div>
 <div class="ht-month-cell"><small class="ht-mobile-label">Greitt · Payday</small>${paidByMonth[i]?button('paid:m'+(i+1),dual(sum(paidByMonth[i]),netSum(paidByMonth[i]))+' '+icon('ChevronRight',16),'','aria-label="Sjá greidda reikninga í '+m.toLowerCase()+'"'):dual(null,null)}</div></div>`
 const stageTitle=sl?'Sala / tekjur':'Unnið'
 const paymentCard=payments?item('paid:all','Innheimt · Payday',paidGross,paidNet,num(payments.length)+' greiddir reikningar'):item('nav:banki','Innheimt · Payday',null,null,'Greiðslugögn óstaðfest · Bankahreyfingar')
 const maxTrend=Math.max(1,...[...grossByPeriod,...priorGross].filter(([k])=>k!=='ar').map(([,v])=>Math.abs(v||0)))
 const hasNegative=[...grossByPeriod,...priorGross].some(([k,v])=>k!=='ar'&&v<0)
 const bar=(v,cls,label)=>v==null?`<i class="ht-trend-missing" title="${esc(label)}: óstaðfest"></i>`:`<i class="ht-trend-bar ${cls} ${v<0?'ht-neg':''}" style="--bar:${Math.max(v===0?0:1,Math.abs(v)*100/maxTrend)}%" title="${esc(label)}: ${money(v)}"></i>`
 const trend=`<section class="ht-box ht-overview-section"><div class="ht-section-head"><div><small>03 · Þróun</small><h2>Samanburður við fyrra ár</h2></div><span class="ht-chip">${pc?'Sama tímabil':'Fyrra ár ótiltækt'}</span></div>
 <div class="ht-year-compare"><div><small>${year}${cutoff?' til '+date(cutoff):''}</small>${dual(annualGross,annual,!sl)}</div><div><small>${Number(year)-1}${pc?' til '+date(pc):''}</small>${dual(priorGross.get('ar'),priorNet.get('ar'),!sl)}</div><div><small>Breyting með VSK</small><strong class="${changeClass(annualGross,priorGross.get('ar'))}">${percent(annualGross,priorGross.get('ar'))}</strong><small>Sama tímabil</small></div></div>
 <div class="ht-trend-legend"><span><i></i>${year}</span><span><i></i>${Number(year)-1}</span><small>${title} með VSK · ${!sl?'áætlun':'sala'}</small></div>
 <div class="ht-trend-scroll"><div class="ht-trend ${hasNegative?'ht-signed':''}">${fullMonths.map((m,i)=>{const k='a'+(i+1),n=grossByPeriod.get(k),p=priorGross.get(k);return button('trend:m'+(i+1),`<span class="ht-trend-bars">${bar(p,'ht-prior',String(Number(year)-1))}${bar(n,'ht-now',String(year))}</span><b>${m.slice(0,3)}</b><small class="${changeClass(n,p)}">${percent(n,p)}</small>`,'ht-trend-month','aria-label="'+esc(m)+': '+money(n)+' á móti '+money(p)+'"')}).join('')}</div></div>
 <div class="ht-section-note">${prior?'Líðandi mánuður er borinn saman við sama dag í fyrra; eldri mánuðir í heild. Prósenta er ómæld þegar fyrra ár er núll eða vantar.':'Samanburðargögn vantar fyrir þetta ár. Engin prósenta er áætluð.'} ${sl?'Stólpi án VSK er áætlaður.':'Unnið virði er áætlað; mismunandi skráningar og taxtar geta haft áhrif.'+(prior&&Number(year)-1===2025?' Ajour-gögn ná aðeins aftur til 12.03.2025.':'')}</div></section>`
 const action=(label,description,value,count,href,key,tone='')=>`<div class="ht-action ${tone}"><div><b>${label}</b><small>${description}</small></div><div class="ht-action-money">${dual(value,null)}${count!=null?'<small>'+num(count)+' færslur</small>':''}</div>${href?link(href,'Skoða'):button(key,'Skoða '+icon('ChevronRight',15))}</div>`
 const actions=`<section class="ht-box ht-overview-section"><div class="ht-section-head"><div><small>02 · Eftirlit</small><h2>Frávik og aðgerðir</h2></div><span class="ht-chip">Lesaðgangur</span></div>
 ${action('Óreikningsfærð vinna',sl?'Ekki staðfest í þessu yfirliti':'Liðnir mánuðir · vinna án draga'+(liveOld?' · eldri staða':''),unbilled,null,legacy,null,'ht-action-warm')}
 ${action('Ósendar kröfur','Núverandi staða · öll ár',current?.osent,current?.osent_n,legacy,null,'ht-action-warm')}
 ${action('Vanskil',sl?'Gjalddagi liðinn · sölur ársins':'Gjalddagi liðinn · öll ár'+(bh?.warnings?.length?' · athuga gögn':''),overdue,overdueN,null,'exception:late','ht-action-danger')}
 ${action('Ógreitt','Núverandi staða · öll ár',current?.ogreitt,current?.ogreitt_n,legacy,null)}
 <div class="ht-section-note">Óreikningsfærð vinna getur þegar verið inni í ósendum kröfum. Liðirnir eru ekki lagðir saman. Nettó er óstaðfest ef frumgögn vantar.</div></section>`
 host.innerHTML=mast+`<section class="ht-box ht-overview-section ht-flow-shell"><div class="ht-section-head"><div><small>01 · Flæði fjármála</small><h2>${stageTitle} → reikningsfært → innheimt</h2></div><span class="ht-chip">${year}</span></div><div class="ht-flow">
 ${revenueCard}${item('invoices','Gildir reikningar',sum(issued),netSum(issued),num(issued.length)+' reikningar')}${paymentCard}</div>
 <div class="ht-section-note">Þrír ólíkir mælikvarðar: ${sl?'söludagur':'vinnudagur'}, útgáfudagur og greiðsludagur. Óreikningsfærð vinna er ekki mismunur þessara þriggja talna. Innheimt hér eru aðeins greiddir reikningar samkvæmt Payday, ekki staðfestar bankahreyfingar eða öll staðgreiðsla.</div></section>
 ${!current||live?.leidinni?.ofullkomid||current?.aunnid_gamalt?warn('Núverandi fjármálastaða er ófullkomin eða gömul. Athugaðu fjármálayfirlitið.'):''}
 ${!Array.isArray(series)||!byPeriod.has('ar')?warn('Rekstrarskýrsla náðist ekki eða tímabil vantar.'):''}
 ${sl&&!sales?warn('Sundurliðun sölufærslna er ekki tiltæk.'):''}
 ${actions}
 ${trend}
 ${breakdown}
 <div class="ht-box"><div class="ht-meta"><h2>Mánaðaryfirlit ${year}${cutoff?' · til '+date(cutoff):''}</h2>${button('invoices','Allir reikningar '+icon('ArrowRight'))}</div>
 <div class="ht-month ht-month-flow ht-caption"><span>Mánuður</span><span>${title}</span><span>Reikningsfært</span><span>Greitt · Payday</span></div>
 ${fullMonths.map(month).join('')}</div>
 <div class="ht-foot">${sl?'Tekjur úr rekstrarskýrslu innihalda einnig staðgreiðslusölu. Fjárhæðir án VSK úr Stólpa eru áætlaðar.':'Áunnið virði miðast við unna tíma og göt. Upphæð með VSK er áætlun með 24% VSK en ekki útgefin sala. Reikningarnir eru sér mælikvarði.'} Nettó ógreiddra og ósendra krafna er óstaðfest í þessari samantekt. Reikningar miðast við útgáfudag. Smelltu á fjárhæð til að sjá reikninga mánaðarins.</div>
 <div class="ht-links">${button('nav:ar','Ársreikningur')+button('nav:vsk','VSK-yfirlit')+button('nav:banki','Bankahreyfingar')}
 ${link('./vinnsla.html?tab=tekjur&summary=1&company='+firm+'&year='+year,'Sundurliðun tekna')}
 ${link('/#rekstrarskyrsla','Rekstrarskýrsla')}${link('/#fjarmalyfirlit','Fjármálayfirlit')}</div><dialog class="ht-dialog ht-revenue-dialog"></dialog>`
 let drill=[],drillPage=0,drillKey='',drillTitle='',drillType='revenue'
 const dialog=()=>host.querySelector('.ht-revenue-dialog')
 function renderDrill(){
  const dlg=dialog(), start=drillPage*40
  dlg.innerHTML=`<div class="ht-close"><small>${drillType==='paid'?'Greitt samkvæmt Payday':'Tekjur'} · ${year}</small>${button('drill-close',icon('X'),'ht-icon','aria-label="Loka"')}</div><h2>${esc(drillTitle)}</h2><div class="ht-balance">${dual(sum(drill),netSum(drill))}<span>${num(drill.length)} færslur</span></div>
  <div class="ht-links">${button('drill-csv',icon('Download')+' CSV','',drill.length?'':'disabled')}</div>
  <div class="ht-lines">${drill.slice(start,start+40).map(r=>`<div><span>${date(r.d)} · ${esc(r.n)}<small>${drillType==='paid'?'Payday · greitt':esc(revenueMethods[r.method]||r.method)}${r.credit?' · Kredit':''}</small></span><b>${money(r.gross)}${netLine(r.net)}</b></div>`).join('')||'<div>Engar færslur</div>'}</div>
  ${drill.length>40?`<div class="ht-page">${button('drill-prev','Fyrri','',start?'':'disabled')} ${start+1}–${Math.min(start+40,drill.length)} af ${num(drill.length)} ${button('drill-next','Næsta','',start+40<drill.length?'':'disabled')}</div>`:''}
  <small>${drillType==='paid'?'Greiðsludagur samkvæmt Payday. Bankastaðfesting er ekki hluti af þessum lista.':'Tekjuskrá, ekki bankahreyfingar. Upphæð án VSK úr Stólpa er áætluð.'}</small>`
  if(!dlg.open)dlg.showModal()
 }
 const handler=host.onclick
 host.onclick=e=>{
  const k=e.target.closest('[data-ht]')?.dataset.ht
  if(k?.startsWith('revenue:')&&sales){
   drillType='revenue';drillKey=k.slice(8);const m=/^m(\d+)$/.exec(drillKey)
   drill=sales.filter(r=>drillKey==='all'||(m?Number(r.d?.slice(5,7))===Number(m[1]):r.method===drillKey)).sort((a,b)=>String(b.d).localeCompare(String(a.d)))
   drillTitle=m?fullMonths[Number(m[1])-1]:revenueMethods[drillKey]||'Allar sölufærslur';drillPage=0;renderDrill();return
  }
  if(k?.startsWith('paid:')&&payments){
   drillType='paid';drillKey=k.slice(5);const m=/^m(\d+)$/.exec(drillKey)
   drill=payments.filter(r=>!m||Number(r.d?.slice(5,7))===Number(m[1])).sort((a,b)=>String(b.d).localeCompare(String(a.d)))
   drillTitle=m?'Greitt · '+fullMonths[Number(m[1])-1]:'Greiddir reikningar';drillPage=0;renderDrill();return
  }
  if(k?.startsWith('trend:m')){
   const i=Number(k.slice(7)),key='a'+i,dlg=dialog(),n=grossByPeriod.get(key),p=priorGross.get(key)
   dlg.innerHTML=`<div class="ht-close"><small>Mánaðarsamanburður</small>${button('drill-close',icon('X'),'ht-icon','aria-label="Loka"')}</div><h2>${fullMonths[i-1]}</h2><div class="ht-year-compare"><div><small>${year}</small>${dual(n,byPeriod.get(key),!sl)}</div><div><small>${Number(year)-1}</small>${dual(p,priorNet.get(key),!sl)}</div><div><small>Breyting með VSK</small><strong class="${changeClass(n,p)}">${percent(n,p)}</strong></div></div><small>${pc?'Líðandi mánuður borinn saman við sama dag í fyrra.':'Samanburður er óstaðfestur.'}</small>`
   if(!dlg.open)dlg.showModal();return
  }
  if(k==='exception:late'){state.krofur={...initial(),status:'late'};return go('krofur')}
  if(k==='drill-close')return dialog().close()
  if(k==='drill-prev'||k==='drill-next'){drillPage+=k==='drill-next'?1:-1;renderDrill();dialog().scrollTop=0;return}
  if(k==='drill-csv'&&drillType==='paid')return csv(drill.map(r=>({...r,flag:'paid',method:'Payday'})),'greitt',firm,year,sl,'Greiðsludagur',{month:drillKey})
  if(k==='drill-csv')return csv(drill.map(r=>({...r,method:revenueMethods[r.method],flag:r.credit?'credit':r.src==='app'?'final':'unknown'})), 'tekjur',firm,year,sl,'Tekjudagur',{method:drillKey})
  if(k==='invoices'||k?.startsWith('m:')){
   state.archive='';state.sala={...initial(),status:'issued',period:year,month:k==='invoices'?'':String(Number(k.slice(2))+1).padStart(2,'0')}
   return go('sala')
  }
  handler(e)
 }
}
