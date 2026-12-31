// Orthographic projection and a small depth-buffer renderer. Runs on demand without WebGL.
import {building,points} from './model.js?v=20261231b';
export function makeRenderer(atlas){
  const mesh=building();
  if(atlas && atlas.length!==mesh.height*2048)atlas=null;
  let depth, pixels, dims;
  // Diffusion around warm lamps on the finished frame, at one quarter scale.
  function glow(w,h){
    const stride=Math.ceil(w/4)+12;
    const field=new Float32Array(stride*(Math.ceil(h/4)+12));
    const blur=new Float32Array(field.length);
    for(let j=0;j<dims;j++){
      const rgb=pixels[j];
      if((rgb&255)<239 || (rgb>>8&255)<196)continue;
      const k=(((j/w)>>>2)+6)*stride+((j%w)>>>2)+6;
      field[k]+=1;
    }
    const weights=[1,.92,.7,.44,.24,.1,.035];
    for(let i=6;i<field.length-6;i++){
      if(!field[i])continue;
      for(let d=-6;d<=6;d++)blur[i+d]+=field[i]*weights[Math.abs(d)];
    }
    field.fill(0);
    for(let i=6*stride;i<field.length-6*stride;i++){
      if(!blur[i])continue;
      for(let d=-6;d<=6;d++)field[i+d*stride]+=blur[i]*weights[Math.abs(d)];
    }
    for(let j=0;j<dims;j++){
      const rgb=pixels[j];
      if(!rgb)continue;
      const x=(j%w)/4,y=((j/w)|0)/4;
      const k=((y|0)+6)*stride+(x|0)+6;
      if(!(field[k]+field[k+1]+field[k+stride]+field[k+stride+1]))continue;
      const u=x%1,v=y%1;
      const b=Math.min(86,((1-u)*field[k]+u*field[k+1])*(1-v)+((1-u)*field[k+stride]+u*field[k+stride+1])*v);
      pixels[j]=0xff000000|Math.min(255,(rgb&255)+b*.79)|
        Math.min(255,(rgb>>8&255)+b*.49)<<8|Math.min(255,(rgb>>16&255)+b*.18)<<16;
    }
  }
  return function render(w,h,yaw,level,preview=false){
    const tilt=level ? .41 : .221;
    const s=Math.sin(yaw),c=Math.cos(yaw),st=Math.sin(tilt),ct=Math.cos(tilt);
    const center=level?(level-1)*3.24+1.51:4.68;
    const scale=Math.min(w/(level ? 16.5 : 20.1),h/(level ? 9.3 : 14.95));
    function project([x,y,z],u=0,v=0){
      const d=x*s-y*c;
      return [w*.5+scale*(x*c+y*s),h*.5+scale*(d*st-(z-center)*ct),scale*(d*ct+(z-center)*st),u,v];
    }
    if(dims!==w*h){
      dims=w*h;depth=new Float32Array(dims);pixels=new Uint32Array(dims);
    }
    depth.fill(-1e6);pixels.fill(0);
    // Interpolate depth from the triangle plane along horizontal spans.
    for(const t of mesh){
      if(level && (t.floor!==level||t.ceiling))continue;
      const tile=atlas&&t.tile;
      let a=project(t.a),b=project(t.b,1,t.second?1:0),d=project(t.c,t.fourth?1:0,1);
      if(a[1]>b[1])[a,b]=[b,a];
      if(a[1]>d[1])[a,d]=[d,a];
      if(b[1]>d[1])[b,d]=[d,b];
      const y0=Math.max(0,Math.ceil(a[1])),y1=Math.min(h,Math.ceil(d[1]));
      if(y0>=y1)continue;
      const dx=d[0]-a[0],dy=d[1]-a[1],dz=d[2]-a[2];
      const across=(b[0]-a[0])*dy-(b[1]-a[1])*dx;
      if(Math.abs(across)<.00001)continue;
      const step=((b[2]-a[2])*dy-(b[1]-a[1])*dz)/across;
      const du=tile?((b[3]-a[3])*dy-(b[1]-a[1])*(d[3]-a[3]))/across:0;
      const dv=tile?((b[4]-a[4])*dy-(b[1]-a[1])*(d[4]-a[4]))/across:0;
      const k=t.col,l=t.lit;
      const color=0xff000000|Math.min(255,(k>>16)*l)|Math.min(255,(k>>8&255)*l)<<8|Math.min(255,(k&255)*l+(1-l)*32)<<16;
      for(let y=y0;y<y1;y++){
        const u=(y-a[1])/dy;
        const left=a[0]+u*dx;
        const right=y<b[1]?a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]):b[0]+(d[0]-b[0])*(y-b[1])/(d[1]-b[1]);
        const x0=Math.max(0,Math.ceil(Math.min(left,right))),x1=Math.min(w,Math.ceil(Math.max(left,right)));
        let z=a[2]+dz*u+step*(x0-left);
        for(let j=y*w+x0,end=y*w+x1;j<end;j++,z+=step){
          if(z<=depth[j])continue;
          depth[j]=z;
          if(!tile){pixels[j]=color;continue}
          const off=j-y*w-left;
          const tx=tile.x+tile.w*(a[3]+(d[3]-a[3])*u+off*du);
          const ty=tile.y+tile.h*(a[4]+(d[4]-a[4])*u+off*dv);
          if(preview){pixels[j]=atlas[(ty|0)*2048+(tx|0)];continue}
          const ix=(tx-.5)|0,iy=(ty-.5)|0;
          const fx=tx-.5-ix,fy=ty-.5-iy,i=iy*2048+ix;
          const c1=atlas[i],c2=atlas[i+1],c3=atlas[i+2048],c4=atlas[i+2049];
          const p=(1-fx)*(1-fy),q=fx*(1-fy),r=(1-fx)*fy,v=fx*fy;
          pixels[j]=0xff000000|((c1&255)*p+(c2&255)*q+(c3&255)*r+(c4&255)*v)|
            (((c1>>8&255)*p+(c2>>8&255)*q+(c3>>8&255)*r+(c4>>8&255)*v)<<8)|
            (((c1>>16&255)*p+(c2>>16&255)*q+(c3>>16&255)*r+(c4>>16&255)*v)<<16);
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
        const f=1-ao*(atlas ? .024 : .043);
        pixels[j]=0xff000000|((rgb&255)*f)|((rgb>>8&255)*f)<<8|((rgb>>16&255)*(.84*f+.16))<<16;
      }
    }
    if(!preview&&atlas)glow(w,h);
    const anchors=points.map(([x,y,z,fl])=>{
      if(level && fl!==level)return null;
      const [px,py]=project([x,y,z]);
      return [px/w,py/h];
    });
    return {data:new Uint8ClampedArray(pixels.buffer),anchors};
  }
}
