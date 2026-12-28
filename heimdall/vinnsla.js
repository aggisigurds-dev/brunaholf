(async()=>{
 const q=new URLSearchParams(location.search),v=document.querySelector('#view')
 const tab=q.get('tab'),firm=q.get('company')==='slokkvitaeki'?'slokkvitaeki':'brunaholf'
 const current=new Date().getFullYear(),year=+q.get('year')===current-1?current-1:current
 const back={arid:'vsk',reglur:'stilla',lyklar:'stilla',faerslur:'flokkar',tekjur:'tekjur',banki:'banki'}
 if(!Object.hasOwn(back,tab)){location.replace('./fjarmal.html');return}
 document.querySelector('#return').href='./fjarmal.html?company='+firm+'&year='+year+'&tab='+back[tab]
 try{
  const auth=await fetch('/api/heimdall-admin?brief=1',{cache:'no-store'})
  if([401,403].includes(auth.status)){
   v.innerHTML='<a class="btn" href="/adgangar.html?next='+encodeURIComponent(location.pathname+location.search)+'">Skrá inn sem stjórnandi</a>';return
  }
  window.bokFelag.set(firm)
  await window.renderBokhald({id:'bokhald'},v)
  const open=k=>v.querySelector('[data-syn="'+k+'"]').click()
  if(year!==current){
   open('arid')
   const sel=v.querySelector('#bk-ar-val')
   if(!sel)throw Error()
   sel.value=String(year);sel.dispatchEvent(new Event('change',{bubbles:true}))
   if(tab==='arid')return
  }
  if(tab==='banki'&&/^\d+$/.test(q.get('tx')||''))window.bokBanki.opna({felag:firm,valin:+q.get('tx'),syna:'allt'})
  if(tab==='tekjur')window.bokHragogn?.ar?.(year)
  open(tab)
 }catch{
  v.innerHTML='Ekki tókst að opna verkfærin. <a href="/#bokhald">Opna Bókhald</a>'
 }
})()
