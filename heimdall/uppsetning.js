// Reuse the same web app identity on all three pages.
const standalone=matchMedia('(display-mode: standalone)')
export const androidApp=/HeimdallAndroid\//.test(navigator.userAgent)
const inApp=()=>androidApp||standalone.matches||navigator.standalone
let promptEvent,known=false
export function installButton(icon=''){
 return inApp()?'':'<button type="button" class="setjaApp" data-install>'+icon+'<span>'+(known?'Opna app':'Setja upp app')+'</span></button>'
}
function update(){
 document.querySelectorAll('[data-install]').forEach(el=>{el.hidden=!!inApp();el.querySelector('span').textContent=known?'Opna app':'Setja upp app'})
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;known=false;update()})
window.addEventListener('appinstalled',()=>{known=true;promptEvent=null;update()})
standalone.addEventListener('change',update)
if(!inApp()&&navigator.getInstalledRelatedApps)navigator.getInstalledRelatedApps().then(apps=>{
 known=apps.some(app=>app.platform==='webapp'&&(app.id===location.origin+'/heimdall/'||app.url===location.origin+'/heimdall/app.webmanifest'));update()
}).catch(()=>{})
function guide(){
 const d=document.createElement('dialog')
 d.className='installation'
 const android=/Android/i.test(navigator.userAgent)
 d.innerHTML='<div class="dialogInner"><h2>Heimdall sem app</h2><p>'+(android?'Í Chrome skaltu velja ⋮ → Bæta við heimaskjá → Setja upp. Athugaðu að nafnið sé Heimdall. Ef Chrome sýnir að forritið sé þegar uppsett getur verið að hann finni Brunahólf. Þá geturðu notað sérstaka Android-útgáfu Heimdalls.':/iPhone|iPad/.test(navigator.userAgent)?'Veldu Deila í Safari og síðan Bæta við heimaskjá.':'Veldu uppsetningartáknið í veffangastiku Chrome eða Edge. Ef appið er þegar uppsett skaltu velja Opna í Heimdalli.')+'</p><div class="actions">'+(document.fullscreenEnabled?'<button type="button" class="primary" id="fullView">Opna á öllum skjánum</button>':'')+'<button type="button" id="closeHelp">Loka</button></div></div>'
 document.body.append(d);d.onclose=()=>d.remove()
 d.querySelector('#closeHelp').onclick=()=>d.close()
 const full=d.querySelector('#fullView')
 if(full)full.onclick=()=>{d.close();document.documentElement.requestFullscreen().catch(()=>{})}
 d.showModal()
}
document.addEventListener('click',async e=>{
 if(!e.target.closest('[data-install]'))return
 e.preventDefault()
 try{
  if(typeof navigator.install==='function'){await navigator.install();known=true;update();return}
  if(promptEvent){
   const p=promptEvent;promptEvent=null;await p.prompt()
   if((await p.userChoice).outcome==='accepted')known=true
   update();return
  }
 }catch(err){if(err.name==='AbortError')return}
 guide()
})
// The Android shell accepts only same-origin blob URLs and always uses a system save dialog.
export function saveBlob(blob,name){
 const href=URL.createObjectURL(blob)
 if(androidApp&&window.prompt('Heimdall.Save',JSON.stringify({href,name,type:blob.type}))==='ok')return
 const a=document.createElement('a');a.href=href;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(href),60000)
}
if(androidApp){
 document.addEventListener('click',e=>{
  const a=e.target.closest('a[download]')
  if(a?.href?.startsWith('blob:')&&window.prompt('Heimdall.Save',JSON.stringify({href:a.href,name:a.download}))==='ok')e.preventDefault()
 },true)
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{})
