import {installButton,androidApp,saveBlob} from './uppsetning.js'
import {drive,drivePanel} from './drive.js'
import {bokhaldsSida,leitaBokhald} from './bokhald.js'
import icons from './icons.js'
import {firmKey,firms,isExpenseDocument} from './gogn.js'
let shared={}
const invoiceLink=()=>'<a class="financeLink" href="./fjarmal.html?tab=sala'+(firmKey(prefs.company)?'&company='+firmKey(prefs.company):'')+'">'+ic('FileText',20)+' Sölureikningar '+ic('ArrowRight',16)+'</a>'
const compareLink=()=>'<a class="financeLink" href="./samanburdur.html">'+ic('BookOpen',20)+' Tekjusamanburður ára '+ic('ArrowRight',16)+'</a>'
const finance=()=>compareLink()+invoiceLink()+'<a class="financeLink" href="./fjarmal.html'+(firmKey(prefs.company)?'?company='+firmKey(prefs.company):'')+'">'+ic('BookOpen',20)+' Fjármál '+ic('ArrowRight',16)+'</a>'
function partyLink(d){
 const firm=firmKey(d.company),year=Number(d.date?.slice(0,4)),now=new Date().getFullYear()
 return !d.demo&&isExpenseDocument(d)&&firm&&(year===now||year===now-1)?'./fjarmal.html?tab=adilar&company='+firm+'&year='+year+'#local:'+encodeURIComponent(d.id):''
}
import {kinds,categories,documentClasses,pattern,filename,migrateNaming,currentPattern,safeName,extract,pdf,pageCanvas,money,readDate,displayDate} from './reader.js'
const $=s=>document.querySelector(s)
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const ic=(name,n=20)=>'<svg width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>'
const btn=(action,title,icon='',cls='',attrs='')=>'<button type="button" class="'+cls+'" data-act="'+action+'" '+attrs+'>'+(icon?ic(icon):'')+esc(title)+'</button>'
const opt=(list,x)=>list.map(n=>'<option '+(x===n?'selected':'')+'>'+esc(n)+'</option>').join('')
const fmt=n=>n===''||n==null?'—':Number(n).toLocaleString('de-DE')+' kr.'
const nice=d=>displayDate(d)||'—'
const title=(s,icon)=>'<h2>'+ic(icon,23)+esc(s)+'</h2>'
const pages={home:['Yfirlit','House'],bokhald:['Bókhald','BookOpen'],inbox:['Innhólf skjala','Inbox'],review:['Yfirferðarlisti','ListChecks'],naming:['Reglur og skráarheiti','Layers'],learn:['Þjálfun skjalalesara','BrainCircuit'],archive:['Skjalasafn','Archive'],settings:['Stillingar','Settings']}
let view='home',query='',docFilter='',rows=[],sel=null,show=false,busy=false,rereading=false,prefs,db,timer,dragTimer
const queue=[],current=()=>rows.find(d=>d.id===sel),dialog=$('#dialog')
const flash=msg=>{const el=$('#notice');el.textContent=msg;el.hidden=false;clearTimeout(timer);timer=setTimeout(()=>el.hidden=true,4800)}
const run=f=>Promise.resolve().then(f).catch(e=>{if(e.name==='AbortError')return;console.error(e);flash(e.name==='QuotaExceededError'?'Geymslan er full. Sæktu skjöl og losaðu pláss.':e.message||'Aðgerð mistókst.')})
const request=indexedDB.open('heimdall1',1)
request.onupgradeneeded=()=>['docs','files','config'].forEach(s=>request.result.createObjectStore(s))
const ready=new Promise((ok,bad)=>{request.onsuccess=()=>{db=request.result;ok()};request.onerror=()=>bad(request.error)})
function store(s,mode,action){return new Promise((ok,bad)=>{const tx=db.transaction(s,mode),r=action(tx.objectStore(s));tx.oncomplete=()=>ok(r?.result);tx.onabort=()=>bad(tx.error||new Error('Vistun mistókst.'))})}
const get=(s,id)=>store(s,'readonly',a=>a.get(id)),put=(s,id,v)=>store(s,'readwrite',a=>a.put(v,id)),save=d=>put('docs',d.id,d),savePrefs=()=>put('config','prefs',prefs)
function record(d,f){return new Promise((ok,bad)=>{const tx=db.transaction(['files','docs'],'readwrite');for(const [k,v] of [['files',f],['docs',d]]){const s=tx.objectStore(k);if(f)s.put(v,d.id);else s.delete(d.id)}tx.oncomplete=ok;tx.onabort=()=>bad(tx.error)})}
function modal(content){dialog.innerHTML='<div class="dialogInner">'+btn('close','','X','icon close','aria-label="Loka"')+content+'</div>';dialog.showModal()}
function navigate(v,leit=''){
 view=v;query=leit;docFilter='';show=false;document.body.classList.remove('opened')
 sel=v==='home'&&!matchMedia('(max-width:960px)').matches?rows.find(d=>!d.done)?.id:null
 if(['review','archive','inbox'].includes(v))sel=filtered()[0]?.id||null
 render();window.scrollTo(0,0)
}
function nav(){
 $('#side').innerHTML='<button class="brand" data-go="home"><img src="./icon-192.png" alt=""><strong>HEIMDALL</strong><small>Snjöll skjalavinnsla</small></button><nav>'+Object.entries(pages).map(([k,[l,i]])=>'<button data-go="'+k+'" class="'+(view===k?'active':'')+'">'+ic(i,21)+l+'</button>').join('')+'</nav>'+finance()+'<div class="foot"><i></i> Skjalalesari virkur</div>'
 $('#bar').innerHTML='<button class="mobileBrand" data-act="menu">'+ic('Menu')+'<img width="36" src="./icon-192.png" alt="">HEIMDALL</button><h1>'+ic(pages[view][1],23)+pages[view][0]+'</h1><label class="search">'+ic('Search',18)+'<input type="search" id="search" placeholder="Leita í skjölum…" value="'+esc(query)+'" aria-label="Leita í skjölum"></label>'+btn('company',prefs.company||'Velja félag','Building2','company')+btn('settings','','Settings','icon','aria-label="Stillingar"')
 $('#mobile').innerHTML=[['home','Heim'],['bokhald','Bókhald'],['inbox','Skjöl'],['review','Yfirferð'],['settings','Stillingar']].map(([k,l])=>'<button data-go="'+k+'" class="'+(view===k?'active':'')+'">'+ic(pages[k][1],22)+l+'</button>').join('')
}
function portal(){
 return '<div class="intake"><div class="portal" id="drop"><div class="glow"></div><div class="call"><h2>Dragðu skjöl<br>inn í Heimdall</h2>'+btn('pick','Velja skrár','FileUp','primary')+'<small>PDF, JPG og PNG</small></div></div><div class="phoneActions"><h2>Bæta við skjölum</h2>'+btn('pick','Velja skrár','FolderOpen','primary')+btn('camera','Taka mynd','Camera')+btn('photos','Myndasafn','Images')+'</div></div>'
}
const nameOf=d=>d.custom||filename(d,prefs.pattern)
async function restoreNaming(){
 if(migrateNaming(prefs,rows))await savePrefs()
}
const keyOf=d=>d.signature||d.kt||d.vendor?.trim().toLowerCase()
const classOf=d=>Object.hasOwn(documentClasses,d.docClass)?d.docClass:'review'
const classOptions=d=>Object.entries(documentClasses).map(([key,label])=>'<option value="'+key+'" '+(key===classOf(d)?'selected':'')+'>'+esc(label)+'</option>').join('')
const input=(k,l,v,attrs='')=>'<label>'+l+'<input name="'+k+'" value="'+esc(v)+'" '+attrs+'></label>'
function editor(d){
 if(!d)return '<section class="panel emptyReview">'+title('Yfirferð skjals','SquarePen')+'<div class="blank">'+ic('ScanLine',47)+'<h3>Tilbúið fyrir innlestur</h3><p>Veldu skjal eða dragðu það inn í gáttina. Hér geturðu yfirfarið upplýsingarnar og skráarheitið.</p>'+btn('demo','Prófa sýnireikning','FileText')+'</div></section>'
 return '<form class="panel review" id="edit"><div class="split">'+title('Yfirferð skjals','SquarePen')+btn('preview',show?'Gátt':'Skoða',show?'House':'Eye','link')+'</div><div class="fields">'+
 '<label class="docClassField">Skjalaflokkur<select name="docClass">'+classOptions(d)+'</select></label><div class="classification '+(classOf(d)==='review'?'needsReview':'identified')+'"><small>'+esc(d.classificationManual?(classOf(d)==='review'?'Handvirk yfirferð · óstaðfest':'Handvirkt staðfest'):d.classificationReason||'Eldra eða ólesið skjal; veldu flokk eftir yfirferð.')+'</small>'+(d.companyHint&&!d.detectedCompany?'<small>Inntaksfélag: '+esc(d.companyHint)+' (ekki staðfest á skjalinu)</small>':'')+'</div>'+
 input('vendor','Útgefandi / seljandi',d.vendor,'maxlength="80"')+input('no','Reiknings- eða skjalnr.',d.no,'maxlength="45"')+
 '<label>Tegund<select name="kind">'+opt(kinds,d.kind)+'</select></label>'+input('amount','Upphæð m. VSK (kr.)',d.amount,'inputmode="decimal" placeholder="Upphæð"')+
 input('date','Dagsetning',displayDate(d.date),'placeholder="DD-MM-YYYY" maxlength="10"')+input('card','Síðustu 4 á korti',d.card,'inputmode="numeric" pattern="[0-9]{4}" autocomplete="off" maxlength="4" placeholder="—"')+
 input('kt','Kennitala útgefanda',d.kt,'inputmode="numeric" placeholder="000000-0000" maxlength="11"')+
 input('recipient','Viðtakandi / kaupandi',d.recipient,'maxlength="80"')+input('recipientKt','Kennitala viðtakanda',d.recipientKt,'inputmode="numeric" placeholder="000000-0000" maxlength="11"')+
 '<label>Kostnaðarflokkur (aðeins innkaup)<select name="category">'+opt(categories,d.category)+'</select></label><label>Félag<select name="company"><option value="">Veldu félag</option>'+opt([...new Set([...prefs.companies,d.company].filter(Boolean))],d.company)+'</select></label><button type="button" class="link reread" data-act="reread">'+ic('RefreshCw',16)+'Lesa aftur</button></div>'+
 (partyLink(d)?'<a class="partyNav" target="_blank" rel="noopener" href="'+partyLink(d)+'">'+ic('BookOpen',16)+' Hreyfingar seljanda '+ic('ArrowUpRight',14)+'</a>':'')+
 '<div class="nameEditor"><div class="split"><label for="newFileName">Nýtt skráarheiti</label>'+btn('autoName','Sjálfvirkt','RotateCcw','link',d.custom?'':'hidden')+'</div><textarea id="newFileName" name="name" rows="2" maxlength="150" required spellcheck="false" autocapitalize="off" autocomplete="off">'+esc(nameOf(d))+'</textarea></div>'+
 '<div class="split"><label class="check"><input type="checkbox" name="learn" '+(d.demo||classOf(d)!=='expense'||shared.learn===false?'':'checked')+'>Læra af leiðréttingum</label>'+btn('raw',d.demo?'Sýnishorn':d.method||'Texti','ScanLine','link')+'</div>'+
 (d.warning?'<small class="warning">'+esc(d.warning)+'</small>':'')+
 '<div class="actions"><button class="primary" type="submit">'+ic('Check')+(classOf(d)==='review'?'Vista til yfirferðar':d.done?'Vista breytingar':'Samþykkja')+'</button>'+(d.demo?'':btn('driveSend','','Cloud','icon','aria-label="Vista afrit á Google Drive" title="Vista afrit á Google Drive"'))+btn('download','','Download','icon','aria-label="Sækja skjal" title="Sækja skjal"')+btn('delete','','Trash2','icon','aria-label="Fjarlægja úr Heimdalli"')+'</div></form>'
}
function stats(){
 const r=rows.filter(d=>!d.demo),td=new Date().toDateString()
 return '<div class="stats">'+[['FileText','Öll skjöl',r.length,'inbox'],['TriangleAlert','Til yfirferðar',r.filter(d=>!d.done||classOf(d)==='review').length,'review'],['CheckCheck','Unnin í dag',r.filter(d=>d.done&&new Date(d.done).toDateString()===td).length,'archive'],['BrainCircuit','Birgjasnið',Object.keys(prefs.rules).length,'learn']].map(([i,l,n,k])=>'<button data-go="'+k+'">'+ic(i,31)+'<span>'+l+'<b>'+n+'</b></span></button>').join('')+'</div>'
}
function filtered(){
 return rows.filter(d=>(view!=='review'||!d.done||classOf(d)==='review')&&(view!=='archive'||d.done)&&(!docFilter||classOf(d)===docFilter)&&(!query||[d.original,d.vendor,d.recipient,d.recipientKt,d.no,d.kt,d.date,displayDate(d.date),d.card,d.company,d.category,d.kind,documentClasses[classOf(d)],nameOf(d)].join(' ').toLowerCase().includes(query.toLowerCase())))
}
function table(){
 const list=filtered(),home=view==='home'&&!query&&!docFilter
 return '<div class="panel table"><div class="split">'+title(query?'Leitarniðurstöður':home?'Nýleg skjöl':pages[view][0],'FileText')+'<div class="tableTools"><select id="docFilter" aria-label="Sía skjalaflokk"><option value="">Allir skjalaflokkar</option>'+Object.entries(documentClasses).map(([k,label])=>'<option value="'+k+'" '+(k===docFilter?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select>'+btn('driveSource','Google Drive','Cloud','sourceLink')+(query?btn('bokLeit','Leita í Bókhaldi','BookOpen','sourceLink'):'')+(home?btn('all','Sjá öll skjöl','ArrowRight','link more'):btn('pick','Bæta við','Plus','link'))+'</div></div>'+
 (list.length?'<div class="row th"><span>Seljandi</span><span>Reikningsnr.</span><span>Dagsetning</span><span>Með VSK</span><span>Kort</span><span>Staða</span></div>'+
 list.slice(0,home?7:list.length).map(d=>'<button class="row '+(d.id===sel?'selected':'')+'" data-row="'+d.id+'"><span class="doc">'+ic('FileText',23)+'<span><b '+(partyLink(d)?'class="vendorName" data-party="'+partyLink(d)+'" title="Hreyfingar seljanda"':'')+'>'+esc(d.vendor||d.original)+'</b><small>'+esc(d.demo?'Sýnishorn':[documentClasses[classOf(d)],d.company].filter(Boolean).join(' · '))+'</small><small class="compactInfo">'+esc([d.no?'Nr. '+d.no:'',d.date?nice(d.date):'',d.card?'•••• '+d.card:''].filter(Boolean).join(' · '))+'</small></span></span><span>'+esc(d.no||'—')+'</span><span>'+esc(nice(d.date))+'</span><span>'+esc(fmt(d.amount))+'</span><span>'+esc(d.card?'•••• '+d.card:'—')+'</span><span><em class="'+(d.done&&classOf(d)!=='review'?'ok':'pending')+'">'+(d.done&&classOf(d)!=='review'?'Samþykkt':'Til yfirferðar')+'</em></span></button>').join(''):
 '<div class="zero">'+ic('Inbox',27)+(query?(view==='review'?'Engin skjöl fundust.':'Ekkert innsent skjal passar við leitina. Bókhaldið er hér að neðan.'):view==='archive'?'Engin samþykkt skjöl. Bókhaldið er hér að neðan.':view==='review'?'Engin skjöl bíða yfirferðar.':'Hér birtast skjölin sem þú dregur inn. Reikningar úr pósti og Drive eru '+(home?btn('bokLeit','í Bókhaldi','','link'):'í listanum hér að neðan.')+(home?btn('demo','Prófa sýnireikning','FileText','link phoneDemo'):''))+'</div>')+'</div>'
}
const previewBox=()=>'<div id="preview" class="panel"><div class="split">'+title('Frumrit','FileText')+btn('pick','Ný skjöl','FileUp','link')+'</div><div id="canvas"></div></div>'
// Bókhaldið sést líka hér: annars lítur síðan út fyrir að vera tóm þótt reikningarnir séu í kerfinu (28.12.2026).
const bokHer=()=>['inbox','archive'].includes(view)||view==='home'&&!!query
function bokUndir(){const e=$('#bokhald');if(!e)return;e.hidden=!bokHer();if(!e.hidden){leitaBokhald(query);bokhaldsSida(e,{esc,ic,flash},true)}}
function render(){
 nav()
 if(view==='bokhald'){$('#page').innerHTML='<div class="financeMobile">'+finance()+'</div><div id="bokhald"></div>';leitaBokhald(query);bokhaldsSida($('#bokhald'),{esc,ic,flash});return}
 const d=current()
 $('#page').innerHTML=['home','review','archive','inbox'].includes(view)?
 (view==='home'?'<div class="appTools">'+finance()+installButton(ic('Smartphone',17))+'</div>':'')+((view==='home'||d?'<div class="workspace '+(d?'hasDoc':'')+'">'+(show&&d?previewBox():portal())+editor(d)+'</div>':'')+(view==='home'?stats():'')+'<div id="results">'+table()+'</div><div id="bokhald" hidden></div>'):settings()
 bokUndir()
 if(show&&d&&$('#canvas'))run(()=>preview(d))
 if(view==='naming')previewName()
 if(view==='settings')dirDisplay()
}
async function preview(d){
 const target=$('#canvas'),f=await get('files',d.id)
 try{
 if(d.ext==='pdf'){
 const doc=await pdf(f)
 try{for(let i=1;i<=Math.min(12,doc.numPages)&&target.isConnected;i++)target.append(await pageCanvas(await doc.getPage(i),1150))}finally{await doc.destroy()}
 if(doc.numPages>12)target.append('Forskoðun sýnir fyrstu 12 síður.')
 } else {const im=new Image();im.alt='Frumrit';im.src=URL.createObjectURL(f);im.onload=()=>URL.revokeObjectURL(im.src);target.append(im)}
 }catch{target.textContent='Forskoðun tókst ekki. Þú getur sótt frumritið.'}
}

function settings(){
 const hero='<div class="heroSmall"><h2>'+esc(pages[view][0])+'</h2></div>'
 if(view==='naming')return hero+'<form class="panel pane" id="nameForm">'+title('Sjálfvirk nafngjöf','FileText')+input('pattern','Snið skráarheitis',prefs.pattern,'required maxlength="122"')+
 '<div class="actions wrap">'+['dagsetning','numer','birgir','kennitala','upphaed','kort','tegund','flokkur','iso'].map(t=>btn('token',t,'Plus','','data-key="'+t+'"')).join('')+'</div><p id="sampleName"></p><div class="actions">'+btn('reset','Sjálfgefið','RotateCcw')+'<button class="primary">Vista snið</button></div></form>'
 if(view==='learn')return hero+'<div class="panel pane">'+title('Birgjasnið','BrainCircuit')+'<p>Þegar „Læra af leiðréttingum“ er valið man Heimdall kostnaðarflokk staðfestra innkaupareikninga frá sama birgi á þessu tæki. Skjalaflokkur og aðilar eru alltaf lesnir af hverju skjali.</p>'+
 (Object.entries(prefs.rules).map(([key,r])=>'<div class="rule split"><span><b>'+esc(r.vendor)+'</b> · '+esc(r.kind)+' · '+esc(r.category)+'</span>'+btn('forget','Gleyma','Trash2','','data-key="'+esc(key)+'"')+'</div>').join('')||'<p>Engin birgjasnið enn.</p>')+'</div>'
 return hero+'<div class="settingCols"><section class="panel pane">'+title('Möppur og skjöl','HardDrive')+'<p>Skjöl og birgjasnið eru geymd í þessum vafra. Sæktu afrit áður en þú hreinsar vafragögn.</p>'+btn('company',prefs.company||'Velja félag','Building2')+
 ('showDirectoryPicker' in window?'<p>Veldu möppur á tölvunni eða í samstilltu Google Drive. Frumrit haldast óbreytt.</p><div class="actions wrap">'+btn('inputDir','Lesa úr möppu','FolderInput')+btn('outputDir','Velja úttaksmöppu','ArrowDownToLine')+'</div><div id="dirInfo"></div>':'<p>Veldu Google Drive í skráavalinu ef það er tengt við tækið þitt.</p>'+btn('pick','Velja skrár','FolderOpen'))+btn('csv','Sækja yfirlit (CSV)','Download')+'</section>'+
 '<section class="panel pane">'+title('Heimdall í tækinu þínu','Monitor')+(installButton(ic('Download'))||'<p>Heimdall er opið sem app.</p>')+btn('demo','Prófa sýnireikning','FileText')+'</section>'+drivePanel({title,btn})+'</div>'
}
function dirDisplay(){get('config','dir').then(v=>{const el=$('#dirInfo');if(el&&v)el.innerHTML='<p>Úttaksmappa · '+esc(v.name)+'</p>'+btn('unsetDir','Nota niðurhal í staðinn','X','link')})}
async function download(d){
 const f=await get('files',d.id),name=nameOf(d),folder=await get('config','dir')
 if(folder&&!d.demo){
  if(await folder.requestPermission({mode:'readwrite'})!=='granted')throw Error('Skrifheimild vantar í úttaksmöppu.')
  try{await folder.getFileHandle(name);throw Error('Skrá með sama heiti er til. Veldu annað heiti.')}catch(e){if(e.name!=='NotFoundError')throw e}
  const dest=await folder.getFileHandle(name,{create:true}),stream=await dest.createWritable();await stream.write(f);await stream.close();flash('Vistað í '+folder.name);return
 }
 exportBlob(f,name)
}
function exportBlob(f,name){saveBlob(f,name)}
function progress(msg){const p=$('#progress');p.hidden=!msg;p.textContent=msg}
async function processFiles(list,extra={}){
 const files=Array.from(list)
 if(!files.length)return
 if(rereading)throw Error('Bíddu eftir að lestri lýkur.')
 queue.push(...files.map(f=>({f,extra})))
 if(busy)return
 busy=true
 let first,dupes=0,bad=0,added=0
 try{
 while(queue.length){
 const {f,extra}=queue.shift();progress('Les '+f.name+' · '+(queue.length+1)+' eftir')
 if(!f.size||f.size>25*1024*1024){bad++;continue}
 const bytes=new Uint8Array(await f.slice(0,12).arrayBuffer())
 const ext=bytes[0]===255&&bytes[1]===216?'jpg':bytes[0]===137&&bytes[1]===80?'png':String.fromCharCode(...bytes.slice(0,4))==='%PDF'?'pdf':String.fromCharCode(...bytes.slice(8,12))==='WEBP'?'webp':null
 if(!ext){bad++;continue}
 const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')
 if(rows.some(d=>d.id===id)){dupes++;first??=id;continue}
 let values
 try{values=await extract(f,progress,ext)}catch{values={vendor:'',no:'',kt:'',date:'',amount:'',kind:'Annað',category:'Óflokkað',raw:'',warning:'Lestur tókst ekki. Fylltu inn reitina handvirkt.'}}
 const d={id,original:f.name,created:Date.now(),ext,...values,...extra,companyHint:extra.company||'',company:values.detectedCompany||'',docClass:values.docClass||'review'}
 if(!values.docClass)d.classificationReason='Lesa þarf skjalið og staðfesta tegund og félag.'
 if(d.partial)d.warning='Aðeins fyrstu 12 síður voru lesnar.'
 if(d.kt&&rows.some(r=>r.kt===d.kt&&r.no&&r.no===d.no))d.warning='Sama reikningsnúmer og kennitala finnast þegar í safninu.'
 d.signature=keyOf(d)
 if(!d.demo&&d.docClass==='expense'&&d.signature&&Object.hasOwn(prefs.rules,d.signature)){
  const learned=prefs.rules[d.signature];if(learned.category&&categories.includes(learned.category))d.category=learned.category;
 } // Never learn service class, issuer or direction from supplier preferences.
 await record(d,f);rows.unshift(d);added++;first??=id
 }
 }finally{busy=false;progress('');view='home';query='';sel=first||sel;show=false;render();window.scrollTo(0,0)}
 if(dupes||bad)flash([dupes?'Tvíteknum skjölum sleppt: '+dupes:'',bad?'Óstudd eða of stór skjöl: '+bad+' (hámark 25 MB).':''].filter(Boolean).join(' · '))
 else if(added)flash(added===1?'Skjalið er tilbúið til yfirferðar.':added+' skjöl bíða yfirferðar.')
}
function demo(){
 const c=document.createElement('canvas');c.width=1300;c.height=1550;const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.fillStyle='#15234b'
 ;['Dæmi ehf.','Kennitala: 000000-0000','Reikningur nr. 10482','Dagsetning: 22.12.2026','Pappír og prentun','Samtals: 53.816 kr.','SÝNISHORN'].forEach((s,i)=>{g.font='46px Arial';g.fillText(s,90,150+i*165)})
 c.toBlob(b=>run(()=>processFiles([new File([b],'Synishorn.png',{type:b.type})],{demo:true})))
}
function editable(el){
 const o=Object.fromEntries(new FormData(el)),d=current()
 const {vendor,kt,no,kind,category,company,card,recipient,recipientKt}=o,date=readDate(o.date)
 const docClass=Object.hasOwn(documentClasses,o.docClass)?o.docClass:'review'
 const manual=docClass!==classOf(d)||company!==d.company||vendor.trim()!==d.vendor||kt.replace(/\D/g,'')!==String(d.kt||'')||recipient.trim()!==String(d.recipient||'')||recipientKt.replace(/\D/g,'')!==String(d.recipientKt||'')
 const out={...d,vendor:vendor.trim(),kt:kt.replace(/\D/g,''),no:no.trim(),date,card,kind,category,company,recipient:recipient.trim(),recipientKt:recipientKt.replace(/\D/g,''),docClass,classificationManual:!!(d.classificationManual||manual),amount:money(o.amount)}
 if(el.dataset.custom==='1')out.custom=safeName(o.name.trim().replace(/\.(pdf|jpg|jpeg|png|webp)$/i,''),d.ext)
 if(el.dataset.custom==='0')out.custom=''
 out.manualName=!!out.custom
 return out
}
function previewName(){
 const e=$('#sampleName');if(e)e.textContent=filename({date:'2026-08-17',kt:'1234567890',vendor:'Dæmi ehf',amount:'54163',no:'R-000123',card:'1234',kind:'Reikningur',category:'Efni',ext:'pdf'},$('#nameForm input').value)
}
document.addEventListener('change',e=>{if(e.target.id==='docFilter'){docFilter=e.target.value;$('#results').innerHTML=table()}})
document.addEventListener('input',e=>{
 const f=e.target.form
 if(e.target.id==='search'){
 const text=e.target.value
 if(view==='bokhald'){query=text;leitaBokhald(text);return}
 if(!$('#results')){navigate('inbox');$('#search').focus();$('#search').value=text}
 query=text;$('#results').innerHTML=table();bokUndir()
 }
 if(f?.id==='edit'){
 f.dataset.dirty='1'
 if(e.target.name==='name'){
  f.dataset.custom='1'
  f.querySelector('[data-act=autoName]').hidden=false
 }
 const d=editable(f)
 if(e.target.name==='docClass'){
  f.querySelector('button[type=submit]').innerHTML=ic('Check')+(d.docClass==='review'?'Vista til yfirferðar':current().done?'Vista breytingar':'Samþykkja')
  if(d.docClass!=='expense')f.elements.learn.checked=false
 }
 if(!d.custom)f.elements.namedItem('name').value=nameOf(d)
 }
 if(f?.id==='nameForm')previewName()
})
document.addEventListener('submit',e=>{
 e.preventDefault()
 const f=e.target
 run(async()=>{
 if(f.id==='edit'){
 const d=editable(f)
 if(f.elements.date.value.trim()&&!d.date)throw Error('Notaðu gilda dagsetningu á sniðinu DD-MM-YYYY.')
 if(d.docClass!=='review'&&!d.vendor||d.kt&&d.kt.length!==10||d.recipientKt&&d.recipientKt.length!==10||f.elements.amount.value&&!d.amount)throw Error('Athugaðu útgefanda, kennitölur og upphæð.')
 if(d.docClass!=='review'&&!firmKey(d.company))throw Error('Staðfestu hvaða félagi skjalið tilheyrir áður en því er lokið.')
 if(d.docClass==='expense'&&!isExpenseDocument({...d,done:true}))throw Error('Kostnaðarreikningur þarf utanaðkomandi útgefanda og rétt kaupandafélag. Athugaðu útgefanda og tegund.')
 const k=keyOf(d)
 if(d.docClass==='expense'&&f.elements.learn.checked&&k&&!d.demo){prefs.rules[k]={vendor:d.vendor,category:d.category,kind:d.kind};await savePrefs()}
 d.done=d.docClass==='review'?null:Date.now();await save(d);Object.assign(current(),d);render();flash(d.done?'Samþykkt og vistað á tækinu.':'Vistað til yfirferðar.')
 }else if(f.id==='nameForm'){prefs.customPattern=true;prefs.pattern=f.elements.pattern.value;await savePrefs();flash('Skráarheiti uppfærð.');render()}
 else if(f.id==='companyForm'){
 const n=f.elements.firm.value.trim()
 if(!n)return
 if(!prefs.companies.includes(n))prefs.companies.push(n)
 prefs.customCompany=true;prefs.company=n;await savePrefs();dialog.close()
 // The top-level company is navigation context, never the company on the open document.
 const s=$('#edit select[name=company]');if(s){if(!Array.from(s.options).some(o=>o.value===n))s.add(new Option(n,n));nav()}else render()
 }
 })
})
async function act(action,el){
 const d=current()
 if(action==='driveSource'&&busy)throw Error('Bíddu eftir að lestri lýkur.')
 if(action==='driveSend'&&d?.done&&$('#edit')?.dataset.dirty)throw Error('Vistaðu breytingar áður en þú sendir skjalið.')
 if(action.startsWith('drive'))return drive(action,el,{d,btn,esc,modal,dialog,get,save,prefs,savePrefs,processFiles,render,flash,nameOf,rows})
 switch(action){
 case 'autoName':{
 const form=el.form
 form.dataset.custom='0';form.dataset.dirty='1'
 form.elements.namedItem('name').value=nameOf(editable(form))
 el.hidden=true
 break}
 case 'pick':$('#files').click();break
 case 'camera':$('#camera').click();break
 case 'photos':$('#photos').click();break
 case 'menu':document.body.classList.toggle('opened');break
 case 'settings':navigate('settings');break
 case 'all':navigate('inbox');break
 case 'bokLeit':navigate('bokhald',query);break
 case 'company':modal('<form id="companyForm" class="pane">'+title('Félag','Building2')+'<label>Veldu eða skráðu félag<input required name="firm" list="companies" maxlength="72" value="'+esc(prefs.company)+'"></label><datalist id="companies">'+opt(prefs.companies,prefs.company)+'</datalist><button class="primary">Vista</button></form>');break
 case 'close':dialog.close();break
 case 'preview':{
 show=!show
 const old=$('.workspace').firstElementChild
 old.outerHTML=show?previewBox():portal()
 if(show)run(()=>preview(d))
 el.outerHTML=btn('preview',show?'Gátt':'Skoða',show?'House':'Eye','link')
 $('.workspace').scrollIntoView({block:'start'});break}
 case 'reread':{
 if(busy||!d)return
 if(!confirm('Lesa frumritið aftur? Nýr lestur kemur í stað lesinna reita. Handvirk skjalaflokkun og aðilar haldast; skjalið fer aftur í yfirferð.'))return
 busy=rereading=true;el.disabled=true
 try{
 const file=await get('files',d.id),fields=await extract(file,progress,d.ext)
 const fresh={id:d.id,created:d.created,original:d.original,ext:d.ext,demo:d.demo,companyHint:d.companyHint||'',...fields,company:fields.detectedCompany||'',docClass:fields.docClass||'review'}
 if(d.classificationManual)Object.assign(fresh,{docClass:d.docClass,company:d.company,vendor:d.vendor,kt:d.kt,recipient:d.recipient,recipientKt:d.recipientKt,classificationManual:true,kind:d.kind,category:d.category});
 fresh.signature=keyOf(fresh)
 if(fields.partial)fresh.warning='Aðeins fyrstu 12 síður voru lesnar.'
 await save(fresh);rows[rows.findIndex(r=>r.id===d.id)]=fresh
 view='home';sel=d.id;show=true;render();flash('Skjalið er tilbúið til yfirferðar.')
 }finally{busy=rereading=false;el.disabled=false;progress('')}
 break}
 case 'raw':modal(title('Lesinn texti','ScanLine')+'<pre>'+esc(d.raw||'Enginn texti fannst.')+'</pre>');break
 case 'demo':demo();break
 case 'download':await download(editable($('#edit')));break
 case 'delete':modal(title('Fjarlægja skjal?','Trash2')+'<p>'+esc(d.original)+'</p><p>Þetta fjarlægir eintakið sem Heimdall geymir á tækinu.</p>'+btn('remove','Fjarlægja','Trash2','danger'));break
 case 'remove':await record(d,null);rows=rows.filter(r=>r.id!==d.id);dialog.close();navigate(view);break
 case 'token':{const f=$('#nameForm input');f.value+=(f.value?(f.value.includes('_')?'_':' - '):'')+'{'+el.dataset.key+'}';previewName();break}
 case 'reset':$('#nameForm input').value=pattern;previewName();break
 case 'forget':delete prefs.rules[el.dataset.key];await savePrefs();render();break

 case 'inputDir':{const dir=await showDirectoryPicker(),files=[];for await(const h of dir.values())if(h.kind==='file'&&/\.(pdf|png|jpe?g|webp)$/i.test(h.name))files.push(await h.getFile());if(!files.length)return flash('Engin skjöl fundust í möppunni.');if(confirm('Lesa '+files.length+' skjöl úr möppunni '+dir.name+'?'))await processFiles(files);break}
 case 'outputDir':{const dir=await showDirectoryPicker({mode:'readwrite'});await put('config','dir',dir);dirDisplay();break}
 case 'unsetDir':await put('config','dir',null);render();break
 case 'csv':{
 const data=[['Skrá','Útgefandi','Kennitala útgefanda','Viðtakandi','Kennitala viðtakanda','Félag','Skjalaflokkur','Reikningsnúmer','Dagsetning','Flokkur','Upphæð með VSK','Síðustu 4 á korti','Staða'],...rows.filter(d=>!d.demo).map(d=>[nameOf(d),d.vendor,d.kt,d.recipient,d.recipientKt,d.company,documentClasses[classOf(d)],d.no,displayDate(d.date),d.category,d.amount,d.card?'•••• '+d.card:'',d.done&&classOf(d)!=='review'?'Samþykkt':'Til yfirferðar'])]
 const quote=s=>'"'+String(s??'').replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"'
 exportBlob(new Blob(['\uFEFF'+data.map(r=>r.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'Heimdall.csv');break}
 }
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button')
 if(!el){if(e.target.id==='veil')document.body.classList.remove('opened');else if(e.target.closest('#drop'))$('#files').click();return}
 if(el.dataset.go){navigate(el.dataset.go);return}
 if(el.dataset.row){sel=el.dataset.row;show=true;render();$('.workspace')?.scrollIntoView({block:'start'});return}
 if(el.dataset.act)run(()=>act(el.dataset.act,el))
})
for(const node of document.querySelectorAll('body>input[type=file]'))node.onchange=()=>{const files=[...node.files];node.value='';run(()=>processFiles(files))}

window.addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('drag');clearTimeout(dragTimer);dragTimer=setTimeout(()=>document.body.classList.remove('drag'),300)})
window.addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('drag');const fs=[...e.dataTransfer.files];run(()=>processFiles(fs))})
async function init(){
 await ready;prefs=await get('config','prefs')||{companies:[],company:'',pattern,rules:{}}
 rows=(await store('docs','readonly',a=>a.getAll())).sort((a,b)=>b.created-a.created)
 await restoreNaming()
 prefs.companies=[...new Set([...prefs.companies,'Brunahólf ehf.','Slökkvitæki ehf.'])]
 try{
  const r=await fetch('/api/heimdall-admin?brief=1',{cache:'no-store',signal:AbortSignal.timeout(2300)})
  if(r.ok)shared=await r.json()
  if(shared.pattern&&!prefs.customPattern&&(!prefs.pattern||prefs.pattern===pattern||prefs.pattern===prefs.sharedPattern)){
   prefs.pattern=currentPattern(shared.pattern);prefs.sharedPattern=prefs.pattern
  }else if(!shared.pattern&&prefs.sharedPattern===prefs.pattern&&!prefs.customPattern)prefs.pattern=pattern
  if(Object.hasOwn(firms,shared.company)&&!prefs.customCompany&&(!prefs.company||prefs.company===prefs.sharedCompany)){
   prefs.company=firms[shared.company]+' ehf.';prefs.sharedCompany=prefs.company
  }
 }catch{}
 const qs=new URLSearchParams(location.search)
 if(qs.has('bokhald'))navigate('bokhald',qs.get('bokhald'));else navigate('home')
 if(qs.has('local')&&rows.some(d=>d.id===qs.get('local'))){sel=qs.get('local');show=true;render()}

 if(androidApp&&qs.has('receive')){
  const action=document.createElement('button');action.className='primary receive';action.textContent='Lesa inn deild skjöl'
  action.onclick=()=>{
   $('#files').addEventListener('change',()=>{action.remove();history.replaceState(null,'','./')},{once:true})
   $('#files').click()
  }
  $('#page').prepend(action)
 }
 if(qs.has('invalid'))flash('Veldu allt að 30 PDF eða myndir, mest 25 MB hver skrá.')
 if(/^[a-f0-9-]{36}$/.test(qs.get('share'))){
 const c=await caches.open('heimdall-incoming'),path=new URL('incoming/'+qs.get('share')+'/',location.href).href
 const keys=(await c.keys()).filter(r=>r.url.startsWith(path))
 const fs=await Promise.all(keys.map(async k=>{const r=await c.match(k);return new File([await r.blob()],decodeURIComponent(r.headers.get('x-file')),{type:r.headers.get('content-type')})}))
 await processFiles(fs);for(const k of keys)await c.delete(k);history.replaceState(null,'','./')
 }
}
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-party]')
 if(!t)return
 e.stopPropagation();if(androidApp)location.href=t.dataset.party;else window.open(t.dataset.party,'_blank','noopener')
},true)
run(init)
