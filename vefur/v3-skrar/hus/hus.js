import {makeRenderer} from './draw.js?v=20261231b';
import {points} from './model.js?v=20261231b';

const root=document.getElementById('hus');
const viewport=root.querySelector('.hus-viewport');
const canvas=viewport.querySelector('canvas');
const ctx=canvas.getContext('2d');
const pins=[...viewport.querySelectorAll('.hus-pin')];
const cards=[...root.querySelectorAll('.hus-card')];
const levels=[...root.querySelectorAll('.hus-levels button')];
const pager=root.querySelectorAll('.hus-pager button');
const turns=root.querySelectorAll('.hus-tools button');
const eye=root.querySelector('.hus-eye');
eye.addEventListener('click',()=>{
  const clean=root.classList.toggle('hus-clean');
  eye.title=clean?'Sýna númer':'Fela númer';
  eye.setAttribute('aria-label',eye.title);
});
const initial=.38, limit=.64;
let yaw=initial,level=0,selected=0,drag=null,frame=0,settle,renderer;
const clamp=x=>Math.max(-limit,Math.min(limit,x));
const visible=()=>pins.map((_,i)=>i).filter(i=>!level||points[i][3]===level);

function showCard(i){
  const choices=visible();
  selected=choices.includes(i)?i:choices[0];
  cards.forEach((el,j)=>{
    el.hidden=j!==selected;
    pins[j].setAttribute('aria-pressed',String(j===selected));
  });
  root.querySelector('.hus-pager span').textContent=(choices.indexOf(selected)+1)+' af '+choices.length;
}

function paint(quick=false){
  const width=viewport.clientWidth,height=viewport.clientHeight;
  if(!width||!height)return;
  if(!renderer)return;
  const scale=quick?Math.min(1,620/width):Math.min(2,1320/width,Math.sqrt(1200000/(width*height)));
  const w=Math.round(width*scale),h=Math.round(height*scale);
  const {data,anchors}=renderer(w,h,yaw,level,quick);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  ctx.putImageData(new ImageData(data,w,h),0,0);
  pins.forEach((el,i)=>{
    const point=anchors[i];
    el.hidden=!point;
    if(!point)return;
    el.style.left=point[0]*100+'%';
    el.style.top=point[1]*100+'%';
  });
  turns[0].disabled=yaw<=-limit;
  turns[2].disabled=yaw>=limit;
  root.classList.add('hus-ready');
}

function redraw(){
  if(frame)return;
  frame=requestAnimationFrame(()=>{
    frame=0;paint(true);
    clearTimeout(settle);
    settle=setTimeout(()=>paint(),125);
  });
}

function chooseFloor(n){
  level=n;
  levels.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));
  showCard(selected);
  redraw();
}
levels.forEach((b,i)=>b.addEventListener('click',()=>chooseFloor(i)));
pins.forEach((p,i)=>p.addEventListener('click',()=>showCard(i)));
pager.forEach((b,i)=>b.addEventListener('click',()=>{
  const choices=visible();
  showCard(choices[(choices.indexOf(selected)+(i?1:-1)+choices.length)%choices.length]);
}));
turns.forEach((b,i)=>b.addEventListener('click',()=>{
  yaw=i===1?initial:clamp(yaw+(i-1)*.24);
  redraw();
}));

// Keep vertical touch scrolling and pinch zoom native.
viewport.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||e.target.closest('button'))return;
  drag={id:e.pointerId,x:e.clientX,start:yaw};
  viewport.setPointerCapture(e.pointerId);
  viewport.classList.add('hus-moving');
});
viewport.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  yaw=clamp(drag.start+(drag.x-e.clientX)*2.65/viewport.clientWidth);
  redraw();
});
function release(e){
  if(drag&&drag.id===e.pointerId){
    drag=null;viewport.classList.remove('hus-moving');
  }
}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(ev,release);
// The texture contains material, soft shadows and light for each face. Load only near the house.
async function start(){
  let atlas;
  try{
    const image=new Image();
    image.src=new URL('./light.webp?v=20261231b',import.meta.url).href;
    await image.decode();
    const buffer=document.createElement('canvas');
    const w=buffer.width=image.naturalWidth, h=buffer.height=image.naturalHeight;
    const input=buffer.getContext('2d',{willReadFrequently:true});
    input.drawImage(image,0,0);
    atlas=new Uint32Array(input.getImageData(0,0,w,h).data.buffer);
    buffer.width=buffer.height=1;
  }catch{
    // Retain a functional flat-shaded model if the texture is unavailable.
  }
  renderer=makeRenderer(atlas);
  showCard(0);
  redraw();
  if('ResizeObserver' in window)new ResizeObserver(redraw).observe(viewport);
  else window.addEventListener('resize',redraw);
}
if(ctx&&'IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
    if(entries.some(e=>e.isIntersecting)){observer.disconnect();start()}
  },{rootMargin:'850px'});
  observer.observe(root);
}else if(ctx)start();
