/* Raunmyndahúsið: teiknaðir rammar (Blender) í stað líkans í vafra.
   Rammarnir eru í raun/<breidd>/, staðsetning merkjanna á hverjum ramma í raun/merki.js (reiknuð af Blender, aldrei handsett).
   allt = allt húsið, h0–h3 = stakar hæðir, naer = nærmynd af hverjum búnaði. Endingin -m er sami rammi þegar rafmagnið er farið af. */
import {SJON,UNDIR} from './raun/merki.js?v=20270102e';

const UTG='?v=20270102e';
const hus=document.getElementById('hus');
const finna=v=>hus.querySelector(v), allt=v=>[...hus.querySelectorAll(v)];
const gluggi=finna('.hus-viewport'), strigi=finna('canvas'), ctx=strigi.getContext('2d');
const naer=new Image(); naer.className='hus-naermynd'; naer.alt='';
const merki=allt('.hus-pin').map(el=>({el,nr:+el.textContent}));
// Merki á búnaði uppi við loft hanga niður. Á stakri hæð er loftið farið og þá stendur reykskynjarinn (11) einn: þar fer merkið upp.
const hengja=()=>merki.forEach(m=>m.el.classList.toggle('hus-undir',UNDIR.includes(m.nr)&&(sjon==='allt'||m.nr!==11)));
const kort=allt('.hus-card'), haedir=allt('.hus-levels button'), flettir=allt('.hus-pager button'), snuar=allt('.hus-tools button');
const auga=finna('.hus-eye'), naerTakki=finna('.hus-naer'), rafTakki=finna('.hus-rafmagn');
const RADIR=['allt','h0','h1','h2','h3'];
const kyrrt=matchMedia('(prefers-reduced-motion:reduce)');
// Breidd strigans er föst: sími fær litla settið, tölva það stóra.
const B=gluggi.clientWidth*Math.min(2,devicePixelRatio||1)>860?1400:900, H=Math.round(B/1.25);
strigi.width=B; strigi.height=H;

let sjon='allt', valid=1, stada=SJON.allt.upphaf, synd=null, myrkt=false, naerri=false, grip=null, hreyfing=0, lota=0;
const geymsla=new Map();
function mynd(nafn){
  if(!geymsla.has(nafn)){
    const i=new Image(); i.decoding='async'; i.src=new URL(`./raun/${B}/${nafn}.webp${UTG}`,import.meta.url).href;
    const g={i,tilbuin:false,lof:null};
    g.lof=i.decode().then(()=>{g.tilbuin=true;return i},()=>{geymsla.delete(nafn);return null});
    geymsla.set(nafn,g);
  }
  return geymsla.get(nafn);
}
const nafn=(s,n,m=myrkt)=>`${s}-${String(n).padStart(2,'0')}${m?'-m':''}`;
const radir=()=>SJON[sjon].rammar, sidasti=()=>radir().length-1;
const klemma=x=>Math.max(0,Math.min(sidasti(),x));
const punktur=(nr,n=Math.round(stada))=>radir()[n][nr];
const synileg=()=>merki.filter(m=>sjon==='allt'||radir()[0][m.nr]).map(m=>m.nr);

/* ---- teikning ---- */
function setja(i,gegn=1){
  const h=Math.round(B*i.naturalHeight/i.naturalWidth);
  ctx.globalAlpha=gegn; ctx.drawImage(i,0,Math.round((H-h)/2),B,h); ctx.globalAlpha=1;
}
function teiknaMerki(){
  const n=Math.round(stada), hl=SJON[sjon].hlutfall;               // hæðarmyndir eru lægri en striginn og sitja í miðju
  for(const {el,nr} of merki){
    const p=punktur(nr,n); el.hidden=!p||!p[2];
    if(el.hidden)continue;
    el.style.left=p[0]*100+'%'; el.style.top=(.5+(p[1]-.5)*1.25/hl)*100+'%';
  }
  snuar[0].disabled=naerri||stada<=0; snuar[2].disabled=naerri||stada>=sidasti();
}
/* Næsti rammi sem er kominn er sýndur strax og sá rétti um leið og hann berst. */
function teikna(mjukt=0){
  const n=Math.round(stada), rett=mynd(nafn(sjon,n)), minLota=++lota;
  teiknaMerki();
  let i=rett.tilbuin?rett.i:null;
  if(!i&&!mjukt)for(let k=1;k<=sidasti()&&!i;k++)for(const q of [n-k,n+k]){const g=geymsla.get(nafn(sjon,q)); if(g&&g.tilbuin){i=g.i;break}}
  if(i&&!mjukt){ctx.clearRect(0,0,B,H);setja(i);synd=i}
  if(!rett.tilbuin||mjukt)return rett.lof.then(ny=>{
    if(!ny||minLota!==lota)return;
    const fra=synd; synd=ny;
    if(!mjukt||!fra||kyrrt.matches){ctx.clearRect(0,0,B,H);setja(ny);return}
    return new Promise(buid=>{
      const t0=performance.now();
      (function skref(t){
        if(minLota!==lota)return buid();
        const k=Math.min(1,Math.max(0,(t-t0)/mjukt));
        ctx.clearRect(0,0,B,H); setja(fra,1-k*k); ctx.globalCompositeOperation='lighter'; setja(ny,k*k); ctx.globalCompositeOperation='source-over';
        k<1?requestAnimationFrame(skref):buid();
      })(t0);
    });
  });
}
function forhlada(){ const n=Math.round(stada); for(const k of [1,-1,2,-2,3,-3])if(n+k>=0&&n+k<=sidasti())mynd(nafn(sjon,n+k)) }

/* ---- snúningur ---- */
function snua(mark,ms=420){
  mark=klemma(mark); cancelAnimationFrame(hreyfing);
  if(kyrrt.matches){stada=mark;teikna();forhlada();return Promise.resolve()}
  const fra=stada,t0=performance.now();
  return new Promise(buid=>{
    hreyfing=requestAnimationFrame(function skref(t){
      const k=Math.min(1,Math.max(0,(t-t0)/ms)),e=k<.5?2*k*k:1-(2-2*k)**2/2; stada=fra+(mark-fra)*e; teikna();
      if(k<1)hreyfing=requestAnimationFrame(skref); else{stada=Math.round(mark);teikna();forhlada();buid()}
    });
  });
}
function skrida(hradi){                                            // húsið rennur áfram eftir snögga sveiflu
  cancelAnimationFrame(hreyfing);
  if(kyrrt.matches||Math.abs(hradi)<.004)return snua(Math.round(stada),140);
  let t0=performance.now();
  hreyfing=requestAnimationFrame(function skref(t){
    const dt=Math.min(40,t-t0); t0=t; stada=klemma(stada+hradi*dt); hradi*=Math.exp(-dt/170); teikna();
    if(Math.abs(hradi)>.003&&stada>0&&stada<sidasti())hreyfing=requestAnimationFrame(skref); else snua(Math.round(stada),140);
  });
}

/* Listi yfir alla þjónustuliði í hliðardálki tölvunnar: sama val og merkin á húsinu. */
const listi=document.createElement('div'); listi.className='hus-listi'; listi.setAttribute('role','group'); listi.setAttribute('aria-label','Allir þjónustuliðir í húsinu');
const linur=merki.map(({el,nr})=>{
  const b=document.createElement('button'),n=document.createElement('b'); b.type='button'; n.textContent=nr; n.setAttribute('aria-hidden','true');
  b.append(n,finna(`#hus-kort-${nr} h3`).textContent); b.setAttribute('aria-controls','hus-kort-'+nr); b.addEventListener('click',()=>velja(nr)); listi.append(b); return {b,nr};
});

/* ---- val ---- */
function synaKort(nr){
  const listi_=synileg(); valid=listi_.includes(nr)?nr:listi_[0];
  kort.forEach(k=>k.hidden=k.id!=='hus-kort-'+valid);
  merki.forEach(m=>m.el.setAttribute('aria-pressed',String(m.nr===valid)));
  linur.forEach(({b,nr})=>{b.hidden=!listi_.includes(nr);b.setAttribute('aria-pressed',String(nr===valid))});
  finna('.hus-pager span').textContent=`${listi_.indexOf(valid)+1} af ${listi_.length}`;
}
/* Sé búnaðurinn í hvarfi snýst húsið að honum. */
function aftur(){
  const p=punktur(valid,Math.round(stada)); if(p&&p[2])return Promise.resolve();
  const n=radir().map((r,i)=>[r[valid]&&r[valid][2],Math.abs(i-stada),i]).filter(x=>x[0]).sort((a,b)=>a[1]-b[1])[0];
  return n?snua(n[2]):Promise.resolve();
}
function velja(nr){ synaKort(nr); return naerri?synaNaer():aftur() }

/* ---- nærmynd ---- */
async function synaNaer(){
  const nr=valid,g=mynd(nafn('naer',nr)); naerri=true; if(merki.some(m=>m.el===document.activeElement))naerTakki.focus({preventScroll:true}); hus.classList.add('hus-naerri'); uppfaera();
  const p=punktur(nr)||[.5,.5], x=p[0]*100, y=(.5+(p[1]-.5)*1.25/SJON[sjon].hlutfall)*100;
  strigi.style.transformOrigin=`${x}% ${y}%`; teiknaMerki();
  const i=await g.lof; if(!naerri||valid!==nr)return; if(!i)return lokaNaer();      // berist nærmyndin ekki fer húsið aftur í heild
  naer.src=i.src; naer.style.transformOrigin=`${x}% ${y}%`; hus.classList.add('hus-naer-komin');
}
function lokaNaer(){ if(!naerri)return; naerri=false; hus.classList.remove('hus-naerri','hus-naer-komin'); uppfaera(); teikna(); aftur() }
function uppfaera(){
  naerTakki.setAttribute('aria-pressed',String(naerri)); naerTakki.lastElementChild.textContent=naerri?'Til baka':'Skoða nánar';
  rafTakki.setAttribute('aria-pressed',String(myrkt)); rafTakki.lastElementChild.textContent=myrkt?'Kveikja aftur':'Taka rafmagnið af';
}

/* ---- rafmagnið fer af: neyðarlýsingin stendur ein eftir ---- */
async function rafmagn(){
  if(naerri){naerri=false;hus.classList.remove('hus-naerri','hus-naer-komin')}
  rafTakki.disabled=true; myrkt=!myrkt; uppfaera();
  const ny=await mynd(nafn(sjon,Math.round(stada))).lof, gamla=synd;
  if(ny&&gamla&&myrkt&&!kyrrt.matches)for(const [i,ms] of [[ny,70],[gamla,90],[ny,60],[gamla,130]]){ctx.clearRect(0,0,B,H);setja(i);await new Promise(r=>setTimeout(r,ms))}
  hus.classList.toggle('hus-myrkt',myrkt); rafTakki.disabled=false;
  if(myrkt&&synileg().includes(4))synaKort(4);
  await teikna(myrkt?0:380); forhlada();
}

/* ---- takkar: tengdir þegar fyrsti ramminn er kominn. Fram að því getur gamla húsið enn tekið við sömu hnöppum. ---- */
function tengja(){
  strigi.after(naer); finna('.hus-pager').before(listi); hengja();
  auga.addEventListener('click',()=>{const falin=hus.classList.toggle('hus-clean'); auga.title=falin?'Sýna númer':'Fela númer'; auga.setAttribute('aria-label',auga.title)});
  haedir.forEach((b,i)=>b.addEventListener('click',()=>{
    if(naerri){naerri=false;hus.classList.remove('hus-naerri','hus-naer-komin');uppfaera()}
    cancelAnimationFrame(hreyfing);
    const hlutur=stada/sidasti(); haedir.forEach((x,j)=>x.setAttribute('aria-pressed',String(i===j)));
    sjon=RADIR[i]; hengja(); stada=Math.round(hlutur*sidasti()); synaKort(valid); teikna(300).then(()=>{aftur();forhlada()});
  }));
  merki.forEach(({el,nr})=>el.addEventListener('click',()=>nr===valid?synaNaer():velja(nr)));
  flettir.forEach((b,i)=>b.addEventListener('click',()=>{const l=synileg(); velja(l[(l.indexOf(valid)+(i?1:-1)+l.length)%l.length])}));
  snuar.forEach((b,i)=>b.addEventListener('click',()=>{if(naerri)lokaNaer(); const sk=sjon==='allt'?4:2; snua(i===1?SJON[sjon].upphaf:Math.round(stada)+(i-1)*sk)}));
  naerTakki.addEventListener('click',()=>naerri?lokaNaer():synaNaer());
  rafTakki.addEventListener('click',rafmagn);
  hus.addEventListener('keydown',e=>{if(e.key==='Escape'&&naerri){lokaNaer();naerTakki.focus()}});

  // Lóðrétt skrun og klípa haldast á valdi vafrans; lárétt strok snýr húsinu.
  gluggi.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||naerri||e.target.closest('button'))return;
    cancelAnimationFrame(hreyfing); grip={id:e.pointerId,x:e.clientX,fra:stada,sidast:stada,t:e.timeStamp,hradi:0};
    gluggi.setPointerCapture(e.pointerId); gluggi.classList.add('hus-moving'); forhlada();
  });
  gluggi.addEventListener('pointermove',e=>{
    if(!grip||e.pointerId!==grip.id)return;
    stada=klemma(grip.fra+(grip.x-e.clientX)/gluggi.clientWidth*sidasti()*1.5);
    const dt=e.timeStamp-grip.t; if(dt>0){grip.hradi=.6*grip.hradi+.4*(stada-grip.sidast)/dt; grip.sidast=stada; grip.t=e.timeStamp}
    requestAnimationFrame(()=>grip&&teikna());
  });
  function sleppa(e){
    if(!grip||grip.id!==e.pointerId)return;
    const h=e.type==='pointerup'&&e.timeStamp-grip.t<70?grip.hradi:0; grip=null; gluggi.classList.remove('hus-moving'); skrida(h);
  }
  for(const t of ['pointerup','pointercancel','lostpointercapture'])gluggi.addEventListener(t,sleppa);
}

/* ---- ræsing: fyrsti ramminn þegar nálgast er húsið, lítil sveifla þegar það sést ---- */
async function raesa(){
  const still=getComputedStyle(hus).getPropertyValue('--hus-raun');   // tómt ef raun.css barst ekki
  if(!ctx||!still||!await mynd(nafn(sjon,stada)).lof)return false;
  synaKort(1); await teikna(); tengja(); hus.classList.add('hus-ready');
  new IntersectionObserver(async(f,o)=>{
    if(!f.some(x=>x.isIntersecting))return; o.disconnect(); forhlada();
    if(kyrrt.matches||navigator.connection?.saveData)return;
    const u=SJON.allt.upphaf; await Promise.all([1,2,3].flatMap(k=>[u+k,u-k]).filter(n=>n<=sidasti()).map(n=>mynd(nafn('allt',n)).lof));
    if(grip||naerri||sjon!=='allt'||stada!==u)return;
    await snua(u-3,900); if(!grip&&!naerri&&sjon==='allt'&&Math.round(stada)===u-3)await snua(u,900);
  },{threshold:.45}).observe(gluggi);
  return true;
}
/* Satt þegar húsið er komið upp, ósatt (eða villa) ef það næst ekki. Þá ræsir val.js gamla húsið. */
export const tilbuid=new Promise((ja,nei)=>{
  new IntersectionObserver((f,o)=>{if(f.some(x=>x.isIntersecting)){o.disconnect();raesa().then(ja,nei)}},{rootMargin:'850px'}).observe(hus);
});
