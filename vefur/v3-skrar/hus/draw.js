// Orthographic projection and a small depth-buffer renderer. Runs on demand without WebGL.
import {building,points} from './model.js';
export function makeRenderer(){
  const mesh=building();
  let depth, pixels, dims;
  return function render(w,h,yaw,level,preview=false){
    const tilt=level ? .41 : .221;
    const s=Math.sin(yaw),c=Math.cos(yaw),st=Math.sin(tilt),ct=Math.cos(tilt);
    const center=level?(level-1)*3.24+1.51:4.68;
    const scale=Math.min(w/(level ? 16.5 : 20.1),h/(level ? 9.3 : 14.95));
    function project([x,y,z]){
      const d=x*s-y*c;
      return [w*.5+scale*(x*c+y*s),h*.5+scale*(d*st-(z-center)*ct),scale*(d*ct+(z-center)*st)];
    }
    if(dims!==w*h){
      dims=w*h;depth=new Float32Array(dims);pixels=new Uint32Array(dims);
    }
    depth.fill(-1e6);pixels.fill(0);
    // Interpolate depth from the triangle plane along horizontal spans.
    for(const t of mesh){
      if(level && t.floor!==level)continue;
      let a=project(t.a),b=project(t.b),d=project(t.c);
      if(a[1]>b[1])[a,b]=[b,a];
      if(a[1]>d[1])[a,d]=[d,a];
      if(b[1]>d[1])[b,d]=[d,b];
      const y0=Math.max(0,Math.ceil(a[1])),y1=Math.min(h,Math.ceil(d[1]));
      if(y0>=y1)continue;
      const dx=d[0]-a[0],dy=d[1]-a[1],dz=d[2]-a[2];
      const across=(b[0]-a[0])*dy-(b[1]-a[1])*dx;
      if(Math.abs(across)<.00001)continue;
      const step=((b[2]-a[2])*dy-(b[1]-a[1])*dz)/across;
      const k=t.col,l=t.lit;
      const color=0xff000000|Math.min(255,(k>>16)*l)|Math.min(255,(k>>8&255)*l)<<8|Math.min(255,(k&255)*l+(1-l)*32)<<16;
      for(let y=y0;y<y1;y++){
        const u=(y-a[1])/dy;
        const left=a[0]+u*dx;
        const right=y<b[1]?a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]):b[0]+(d[0]-b[0])*(y-b[1])/(d[1]-b[1]);
        const x0=Math.max(0,Math.ceil(Math.min(left,right))),x1=Math.min(w,Math.ceil(Math.max(left,right)));
        let z=a[2]+dz*u+step*(x0-left);
        for(let j=y*w+x0,end=y*w+x1;j<end;j++,z+=step){
          if(z>depth[j]){depth[j]=z;pixels[j]=color}
        }
      }
    }
    if(!preview){
      // Depth-based ambient contact shadows at two radii.
      const offsets=[];
      for(const r of [.105,.34]){
        for(let i=0;i<8;i++){
          const t=i*Math.PI/4;
          offsets.push(Math.round(Math.cos(t)*scale*r)+w*Math.round(Math.sin(t)*scale*r));
        }
      }
      for(let j=0;j<dims;j++){
        const rgb=pixels[j];
        if(!rgb)continue;
        let ao=0;
        for(let i=0;i<16;i++){
          const dz=(depth[j+offsets[i]]-depth[j])/scale;
          if(dz>(i<8?.05:.17)&&dz<1.7)ao+=1-dz*.48;
        }
        // Local overhead washes, recesses and reflected light on the floors.
        const dz=(h*.5-((j/w)|0))/scale;
        const z=dz*ct+depth[j]*st/scale+center;
        const d=depth[j]*ct/scale-dz*st;
        const x=(j%w-w*.5)/scale*c+d*s, y=(j%w-w*.5)/scale*s-d*c;
        const t=z%3.24;
        const indoor=z>=0 && z<9.48 && Math.abs(x)<7.01 && Math.abs(y)<2.4;
        let f=1-ao*.042, heat=0;
        if(indoor){
          const beam=Math.cos(2.45*x+.5)*.5+.5;
          const ceiling=Math.max(0,(t-2.38)*1.53);
          heat=(.42+beam*.58)*Math.max(0,.72+.14*y+ceiling*.65);
          f*=.95-.09*Math.max(0,y-1.03)-.14*ceiling+.07*beam;
        }
        const hot=heat*26;
        pixels[j]=0xff000000|Math.min(255,(rgb&255)*f+hot)|Math.min(255,(rgb>>8&255)*f+hot*.49)<<8|Math.min(255,(rgb>>16&255)*(.84*f+.16))<<16;
      }
    }
    const anchors=points.map(([x,y,z,fl])=>{
      if(level && fl!==level)return null;
      const [px,py]=project([x,y,z]);
      return [px/w,py/h];
    });
    return {data:new Uint8ClampedArray(pixels.buffer),anchors};
  }
}
