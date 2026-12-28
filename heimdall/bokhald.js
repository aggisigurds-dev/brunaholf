// Bókhaldsskjölin í Heimdalli (23.12.2026). Lesið beint úr /api/bok-faerslur, sömu heimild og Bókhald → Færslur.
// AÐEINS LESTUR: engu er breytt hér og ekkert er vistað í vafranum. Flokkun og úrskurður eiga heima í Bókhaldinu.
import {pdf,pageCanvas,displayDate} from './reader.js'
import {seljendaStada} from './seljendur.js'

const FELOG={slokkvitaeki:'Slökkvitæki',brunaholf:'Brunahólf'}
const TEGUNDIR={reikningur:'Reikningur',kreditreikningur:'Kreditreikningur',kvittun:'Kvittun',tollskjal:'Tollskjal',okkar_reikningur:'Okkar reikningur',tilbod:'Tilboð',yfirlit_lanardrottins:'Yfirlit lánardrottins',teya_yfirlit:'Teya-uppgjör',greidsluselill:'Greiðsluseðill',annad:'Annað'}
const GILD=new Set(['reikningur','kreditreikningur','kvittun','tollskjal'])

// Sama regla og telstMed() í netlify/functions/bok-faerslur.js, svo tölurnar séu þær sömu á báðum stöðum.
export const telstMed=f=>GILD.has(f.tegund)&&f.stada!=='hunsad'&&!f.tvitak_af
// „oryggismidstod“ finnur „Öryggismiðstöð“.
export const fold=s=>String(s??'').toLowerCase().replace(/ð/g,'d').replace(/þ/g,'th').replace(/æ/g,'ae').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
export const leitartexti=f=>fold([f.id,f.seljandi,f.seljandi_kt,f.reikningsnr,f.dags,displayDate(f.dags),f.samantekt,f.tilvisun,f.vorur,f.skra_nafn,f.upphaed,TEGUNDIR[f.tegund]].filter(x=>x!=null).join(' '))
export function sia(list,{leit='',felag='',allt=false}={}){
 const ord=fold(leit).split(/\s+/).filter(Boolean)
 return list.filter(f=>(allt||telstMed(f))&&(!felag||f.felag===felag)&&ord.every(o=>(f._leit??=leitartexti(f)).includes(o)))
}
// Erlendum gjaldmiðlum er aldrei blandað í krónutöluna og aðeins það sem telst með er lagt saman.
export function samtals(list){
 const ut={isk:0,n:0,erlend:0}
 for(const f of list)if(telstMed(f)){ut.n++;if((f.gjaldmidill||'ISK')==='ISK')ut.isk+=Number(f.upphaed)||0;else ut.erlend++}
 return ut
}
// Sami seljandi, númer og upphæð tvisvar meðal þess sem telst með: seinna eintakið er merkt sem líklegt tvítak.
// Aðeins viðvörun. Færslan telst áfram með þar til hún er merkt tvítak í Bókhaldinu.
export function merkjaGrun(list){
 const sed=new Map()
 for(const f of [...list].sort((a,b)=>a.id-b.id)){
  const kt=String(f.seljandi_kt||'').replace(/\D/g,''),nr=String(f.reikningsnr||'').replace(/\s/g,'').toUpperCase()
  if(!telstMed(f)||kt.length!==10||nr.length<3)continue
  const k=[kt,nr,Number(f.upphaed),f.gjaldmidill||'ISK'].join('|')
  if(sed.has(k))f._grunur=sed.get(k);else sed.set(k,f.id)
 }
 return list
}
export const stada=f=>f.tvitak_af?['Tvítak','']:!telstMed(f)?['Telst ekki með','']:f._grunur?['Líklegt tvítak','grunur']:f.stada==='yfirfarid'?['Yfirfarið','ok']:['Óyfirfarið','pending']

const SYNA=100
const s={ar:new Date().getFullYear(),felag:'',allt:false,leit:'',max:SYNA,gogn:null,villa:'',opid:null,syn:'skjol',banki:null,bankiVilla:'',opinn:''}
let el,ctx,beidni=0,opnun=0,slod=''
const kr=(n,g)=>n==null||n===''?'—':Number(n).toLocaleString('de-DE',{maximumFractionDigits:2})+(!g||g==='ISK'?' kr.':' '+g)
const $=q=>el.querySelector(q)

async function saekja(leid,fall='bok-faerslur'){
 const r=await fetch('/api/'+fall+'?'+leid,{credentials:'same-origin',cache:'no-store'})
 const j=await r.json().catch(()=>({}))
 if(r.status===401||r.status===403)throw Object.assign(Error('Skráðu þig inn sem stjórnandi á Brunahólfi til að sjá bókhaldsskjölin.'),{innskraning:true})
 if(!r.ok||j.error)throw Error(j.error||'Bókhaldið svaraði ekki. Reyndu aftur.')
 return j
}
async function hlada(){
 const n=++beidni
 s.gogn=null;s.villa='';s.opid=null;s.banki=null;s.bankiVilla='';teikna()
 try{const j=await saekja('ar='+s.ar);if(n!==beidni)return;merkjaGrun(j.faerslur);s.gogn=j}
 catch(e){if(n!==beidni)return;s.villa=e}
 teikna()
 if(s.syn==='seljendur'&&s.gogn)hladaBanka()
}
async function hladaBanka(){
 if(s.banki)return
 const n=beidni;s.bankiVilla=''
 try{const j=await saekja('ar='+s.ar,'bok-banki');if(n!==beidni)return;s.banki=j}
 catch(e){if(n!==beidni)return;s.bankiVilla=e.message}
 endurteikna()
}
// Stöðustikan: grænt = færslur með skjali, gult = óstaðfest tillaga, autt = vantar.
function seljendur(){
 const {esc}=ctx
 if(s.bankiVilla)return '<div class="zero" role="alert">'+esc(s.bankiVilla)+' <button type="button" class="link" data-bok="banki">Reyna aftur</button></div>'
 if(!s.banki)return '<div class="zero" role="status">Sæki bankafærslur…</div>'
 const ord=fold(s.leit).split(/\s+/).filter(Boolean)
 const list=seljendaStada(s.banki,s.gogn.faerslur.filter(telstMed),s.felag).filter(h=>ord.every(o=>fold(h.nafn+' '+h.kt).includes(o)))
 if(!list.length)return '<div class="zero">Engar útborganir sem þurfa skjal fundust.</div>'
 const n=list.reduce((a,h)=>a+h.faerslur,0),p=list.reduce((a,h)=>a+h.paradar,0),sid=s.banki.faerslur.reduce((a,f)=>f.bokunardagur>a?f.bokunardagur:a,'')
 const sk=s.banki.faerslur.filter(f=>f.upphaed<0&&f.stada_skjals==='skyring'&&(!s.felag||f.felag===s.felag)).length
 return '<p class="bokSum"><b>'+p+'</b> af <b>'+n+'</b> útborgunum eru með skjal · vantar á <b>'+kr(list.reduce((a,h)=>a+h.vantarKr,0))+'</b> · bankinn nær til '+esc(displayDate(sid))+(sk?' · '+sk+' greiðslur sem þurfa aðeins skýringu eru ekki taldar':'')+'</p>'+
 list.slice(0,s.max).map(h=>{const o=s.opinn===h.lykill,pr=x=>(100*x/h.faerslur).toFixed(1)+'%'
  return '<div class="selj"><button type="button" class="seljRod" data-bok="seljandi" data-k="'+esc(h.lykill)+'" aria-expanded="'+o+'"><span class="clip"><b>'+esc(h.nafn)+'</b><small>'+esc(h.kt||'án kennitölu')+'</small></span>'+
  '<span class="stika" aria-hidden="true"><i style="width:'+pr(h.paradar)+'"></i><i class="gul" style="width:'+pr(h.tillogur)+'"></i></span>'+
  '<span class="seljTal"><b>'+h.paradar+' af '+h.faerslur+'</b><small>'+h.skjol+' skjöl</small></span><span class="seljKr">'+(h.vantarKr?kr(h.vantarKr):'✓')+'</span></button>'+
  (o?'<div class="seljOpid">'+(h.opnar.length?h.opnar.map(f=>'<div><span>'+esc(displayDate(f.bokunardagur))+'</span><span>'+esc(FELOG[f.felag]||'')+' · '+esc(f.reikningur||'')+'</span><span>'+(f.stada_skjals==='tillaga'?'tillaga bíður':'vantar skjal')+'</span><b>'+esc(kr(-Number(f.upphaed)))+'</b></div>').join(''):'<div>Allar útborganir eru með skjal.</div>')+
  (h.skjol?'<button type="button" class="link" data-bok="skjolin" data-k="'+esc(h.kt||h.nafn)+'">Sýna skjölin ('+h.skjol+')</button>':'')+'</div>':'')+'</div>'}).join('')+
 (list.length>s.max?'<div class="zero"><button type="button" class="link" data-bok="fleiri">Sýna fleiri ('+(list.length-s.max)+' eftir)</button></div>':'')
}
const flokkur=f=>{const u=(s.gogn?.undirflokkar||[]).find(x=>x.id===f.undirflokkur);return u?u.heiti:'Óflokkað'}

const hreyfingar=f=>FELOG[f.felag]&&telstMed(f)&&s.ar>=new Date().getFullYear()-1&&Number.isInteger(f.id)?'./fjarmal.html?tab=adilar&company='+f.felag+'&year='+s.ar+'#doc:'+f.id:''
function listi(){
 const {esc,ic}=ctx
 if(s.villa)return '<div class="zero" role="alert">'+esc(s.villa.message)+(s.villa.innskraning?' <a href="/adgangar.html?next='+encodeURIComponent('/heimdall/?bokhald='+encodeURIComponent(s.leit))+'">Innskráning</a>':' <button type="button" class="link" data-bok="aftur">Reyna aftur</button>')+'</div>'
 if(!s.gogn)return '<div class="zero" role="status">Sæki bókhaldsskjöl…</div>'
 if(s.syn==='seljendur')return seljendur()
 const list=sia(s.gogn.faerslur,s),t=samtals(list),grunur=list.filter(f=>f._grunur)
 if(!list.length){
  const falin=s.allt?0:sia(s.gogn.faerslur,{...s,allt:true}).length
  return '<div class="zero">'+ic('Inbox',27)+'Engin skjöl fundust.'+(falin?' '+falin+' eru falin (tvítök eða teljast ekki með).':'')+'</div>'
 }
 return '<p class="bokSum"><b>'+t.n+'</b> skjöl teljast með · <b>'+kr(t.isk)+'</b> með VSK'+(t.erlend?' · '+t.erlend+' í erlendri mynt utan samtölu':'')+(list.length>t.n?' · '+(list.length-t.n)+' önnur sýnd':'')+'</p>'+(grunur.length?'<p class="bokSum bokGrunur">Þar af líklega tvítalið: <b>'+grunur.length+'</b> skjöl · <b>'+kr(samtals(grunur).isk)+'</b></p>':'')+
 '<div class="row th"><span>Seljandi</span><span>Reikningsnr.</span><span>Dagsetning</span><span>Með VSK</span><span>Flokkur</span><span>Staða</span></div>'+
 list.slice(0,s.max).map(f=>{const [h,k]=stada(f);return '<button type="button" class="row '+(s.opid?.id===f.id?'selected':'')+'" data-bok="opna" data-id="'+f.id+'"><span class="doc">'+ic('FileText',23)+'<span><b '+(hreyfingar(f)?'class="vendorName" title="Hreyfingar seljanda" data-party="'+hreyfingar(f)+'"':'')+'>'+esc(f.seljandi||f.skra_nafn||'Óþekktur seljandi')+'</b><small>'+esc([TEGUNDIR[f.tegund]||'Ólesið',FELOG[f.felag]].filter(Boolean).join(' · '))+'</small><small class="compactInfo">'+esc([f.reikningsnr?'Nr. '+f.reikningsnr:'',displayDate(f.dags),FELOG[f.felag]].filter(Boolean).join(' · '))+'</small></span></span><span>'+esc(f.reikningsnr||'—')+'</span><span>'+esc(displayDate(f.dags)||'—')+'</span><span>'+esc(kr(f.upphaed,f.gjaldmidill))+'</span><span>'+esc(flokkur(f))+'</span><span><em class="'+k+'">'+h+'</em></span>'+(f.samantekt?'<span class="bokSam">'+esc(f.samantekt)+'</span>':'')+'</button>'}).join('')+
 (list.length>s.max?'<div class="zero"><button type="button" class="link" data-bok="fleiri">Sýna fleiri ('+(list.length-s.max)+' eftir)</button></div>':'')
}
function spjald(){
 const {esc,ic}=ctx,f=s.opid
 if(!f)return ''
 const svaedi=[['Reikningsnr.',f.reikningsnr],['Kennitala',f.seljandi_kt],['Dagsetning',displayDate(f.dags)],['Gjalddagi',displayDate(f.gjalddagi)],['Án VSK',kr(f.upphaed_an_vsk,f.gjaldmidill)],['VSK',kr(f.vsk,f.gjaldmidill)],['Með VSK',kr(f.upphaed,f.gjaldmidill)],['Félag',FELOG[f.felag]],['Flokkur',flokkur(f)],['Staða',stada(f)[0]+(f.tvitak_af?' af nr. '+f.tvitak_af:f._grunur?' af nr. '+f._grunur:'')]]
 const linur=Array.isArray(f.linur)?f.linur:[]
 return '<div class="workspace hasDoc bokOpid"><div id="preview" class="panel"><div class="split"><h2>'+ic('FileText',23)+'Frumrit</h2><button type="button" class="link" data-bok="saekja" disabled>'+ic('Download')+'Sækja skjal</button></div><div id="canvas">Sæki frumrit…</div></div>'+
 '<div class="panel review bokUppl"><div class="split"><h2>'+(hreyfingar(f)?'<a target="_blank" rel="noopener" class="vendorName" title="Hreyfingar seljanda" href="'+hreyfingar(f)+'">'+esc(f.seljandi||f.skra_nafn||'Skjal '+f.id)+' '+ic('ArrowUpRight',16)+'</a>':esc(f.seljandi||f.skra_nafn||'Skjal '+f.id))+'</h2><button type="button" class="icon" data-bok="loka" aria-label="Loka skjali">'+ic('X')+'</button></div>'+
 (f.samantekt?'<p>'+esc(f.samantekt)+'</p>':'')+'<dl>'+svaedi.map(([h,g])=>'<div><dt>'+h+'</dt><dd>'+esc(g||'—')+'</dd></div>').join('')+'</dl>'+
 (linur.length?'<div class="bokLinur"><b>Línur</b>'+linur.map(l=>'<div><span>'+esc([l?.magn!=null&&l.magn!==1?kr(l.magn).replace(' kr.','')+' ×':'',l?.lysing||l?.vorunr||'—'].filter(Boolean).join(' '))+'</span><span>'+esc(kr(l?.upphaed,f.gjaldmidill))+'</span></div>').join('')+'</div>':'')+
 '<small>Skjal nr. '+f.id+' í Bókhaldi. Flokkun er breytt í <a href="/#bokhald" target="_blank" rel="noopener">Bókhaldi</a>.</small></div></div>'
}
function teikna(){
 if(!el?.isConnected)return
 const {esc,ic}=ctx,nu=new Date().getFullYear()
 el.innerHTML='<div id="bokSpjald">'+spjald()+'</div><div class="panel table"><div class="split"><h2>'+ic('BookOpen',23)+'Bókhaldsskjöl</h2><div class="tableTools bokSiur">'+
 '<select data-sia="ar" aria-label="Ár">'+[nu,nu-1,nu-2].map(a=>'<option '+(a===s.ar?'selected':'')+'>'+a+'</option>').join('')+'</select>'+
 '<select data-sia="felag" aria-label="Félag"><option value="">Bæði félög</option>'+Object.entries(FELOG).map(([k,h])=>'<option value="'+k+'" '+(k===s.felag?'selected':'')+'>'+h+'</option>').join('')+'</select>'+
 (s.syn==='skjol'?'<label class="check"><input type="checkbox" data-sia="allt" '+(s.allt?'checked':'')+'>Sýna líka tvítök og það sem telst ekki með</label>':'')+'</div></div>'+
 '<div class="bokSyn">'+[['skjol','Skjöl'],['seljendur','Staða eftir seljanda']].map(([k,h])=>'<button type="button" data-bok="syn" data-k="'+k+'" aria-pressed="'+(s.syn===k)+'">'+h+'</button>').join('')+'</div><div id="bokListi">'+listi()+'</div></div>'
}
const endurteikna=()=>{const l=$('#bokListi');if(l)l.innerHTML=listi()}

async function opna(id){
 const n=++opnun
 s.opid=s.gogn?.faerslur.find(f=>f.id===id);if(!s.opid)return
 synaSpjald();endurteikna();$('#bokSpjald').scrollIntoView({block:'start'})
 const gilt=()=>n===opnun&&s.opid?.id===id&&el.isConnected
 let r
 try{r=await saekja('id='+id)}catch(e){if(gilt())$('#canvas').textContent=e.message;return}
 if(!gilt())return
 s.opid={...s.opid,...r.faersla};synaSpjald()
 const reitur=$('#canvas')
 if(!r.url){reitur.textContent='Frumritið er ekki vistað með þessari færslu.';return}
 try{
  const svar=await fetch(r.url);if(!svar.ok)throw Error()
  const skra=await svar.blob();if(!gilt())return
  if(slod)URL.revokeObjectURL(slod)
  slod=URL.createObjectURL(skra)
  $('[data-bok=saekja]').disabled=false;reitur.textContent=''
  if(skra.type.startsWith('image/')){const m=new Image();m.alt='Frumrit';m.src=slod;reitur.append(m);return}
  const doc=await pdf(skra)
  try{
   for(let i=1;i<=Math.min(12,doc.numPages)&&gilt();i++){const c=await pageCanvas(await doc.getPage(i),1150);if(gilt())reitur.append(c)}
   if(doc.numPages>12&&gilt())reitur.append('Forskoðun sýnir fyrstu 12 síður.')
  }finally{await doc.destroy()}
 }catch{if(gilt())reitur.textContent='Forskoðun tókst ekki.'}
}
const synaSpjald=()=>{$('#bokSpjald').innerHTML=spjald()}

export function leitaBokhald(texti){s.leit=texti;s.max=SYNA;if(el?.isConnected)endurteikna()}
// geyma: sama síða teiknuð aftur (t.d. við hvern staf í leit) sækir ekki gögnin upp á nýtt.
export function bokhaldsSida(reitur,samhengi,geyma=false){
 ctx=samhengi
 if(geyma&&el===reitur)return
 if(el!==reitur){
  el=reitur
  el.addEventListener('click',e=>{
   const b=e.target.closest('[data-bok]');if(!b)return
   const a=b.dataset.bok
   if(a==='opna')opna(Number(b.dataset.id))
   else if(a==='loka'){opnun++;s.opid=null;synaSpjald();endurteikna()}
   else if(a==='fleiri'){s.max+=SYNA;endurteikna()}
   else if(a==='aftur')hlada()
   else if(a==='syn'){s.syn=b.dataset.k;s.max=SYNA;s.opid=null;teikna();if(s.syn==='seljendur'&&s.gogn)hladaBanka()}
   else if(a==='seljandi'){s.opinn=s.opinn===b.dataset.k?'':b.dataset.k;endurteikna()}
   else if(a==='skjolin'){s.syn='skjol';s.max=SYNA;s.leit=b.dataset.k;teikna()}
   else if(a==='banki'){s.bankiVilla='';endurteikna();hladaBanka()}
   else if(a==='saekja'&&slod){const l=document.createElement('a');l.href=slod;l.download=s.opid?.skra_nafn||'skjal-'+s.opid?.id+'.pdf';l.click()}
  })
  el.addEventListener('change',e=>{
   const k=e.target.dataset.sia;if(!k)return
   s.max=SYNA
   if(k==='ar'){s.ar=Number(e.target.value);hlada();return}
   s[k]=k==='allt'?e.target.checked:e.target.value;endurteikna()
  })
 }
 opnun++;s.opid=null
 const p=new URLSearchParams(location.search),id=Number(p.get('skjal')),yr=Number(p.get('ar'))
 if(p.get('syn')==='seljendur')s.syn='seljendur'
 if(id&&Number.isSafeInteger(id)){
  if(yr>=new Date().getFullYear()-2&&yr<=new Date().getFullYear())s.ar=yr
  history.replaceState(null,'','?bokhald='+encodeURIComponent(s.leit))
  hlada().then(()=>{if(el===reitur&&s.gogn)opna(id)})
 }else if(geyma&&s.gogn)teikna()
 else hlada()
}
