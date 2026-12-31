// Dimensions in metres. X along the facade, Y into the building, Z upwards.
export const points = [
  [-2.35,-.68,8.78,3], [3.25,-1.48,8.75,3],
  [-3.85,-.85,4.67,2], [1.63,-1.56,5.63,2], [6.64,-1.76,4.37,2],
  [-5.27,-1.57,1.12,1], [.37,-1.06,1.42,1]
];

export function building() {
  const triangles = [];
  let floor=0, seed=62373;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function tri(a,b,c,col,lit=1){
    triangles.push({a,b,c,col,lit,floor});
  }
  function quad(a,b,c,d,col,lit=1){
    tri(a,b,c,col,lit);tri(a,c,d,col,lit);
  }
  const tau=2*Math.PI;
  const white=0xf7f9fb,wall=0xe1e8eb, metal=0x829bb1, dark=0x233e56, ink=0x112b40,
    wood=0xe6ad71, light=0xfff2bf, red=0xf13b27, silver=0xb8cbd6, gold=0xe0a24b;
  // Centre on x,y. z is the bottom face.
  function box(x,y,z,w,d,h,k){
    const p=[x-w/2,y-d/2,z],q=[x+w/2,y-d/2,z],r=[x+w/2,y+d/2,z],s=[x-w/2,y+d/2,z];
    const up=([u,v])=>[u,v,z+h],a=up(p),b=up(q),c=up(r),e=up(s);
    quad(a,b,c,e,k,1.06);
    quad(p,q,b,a,k,.93);quad(q,r,c,b,k,.69);quad(s,p,a,e,k,.81);quad(r,s,e,c,k,.75);
    quad(p,s,r,q,k,.54);
  }
  function pipe(a,b,r,col,n=10,tip=r){
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],l=Math.hypot(x,y,z),xy=Math.hypot(x,y);
    const u=xy?[-y/xy,x/xy,0]:[1,0,0],v=[-z*u[1]/l,z*u[0]/l,xy/l];
    let p,q;
    for(let i=0;i<=n;i++){
      const t=i*tau/n,dir=u.map((d,j)=>d*Math.cos(t)+v[j]*Math.sin(t));
      const g=a.map((d,j)=>d+r*dir[j]),h=b.map((d,j)=>d+tip*dir[j]);
      if(i){
        quad(p,g,h,q,col,.78+.27*(-.42*dir[0]-.53*dir[1]+.73*dir[2]));
        tri(a,g,p,col,.86);tri(b,q,h,col,1.03);
      }
      p=g;q=h;
    }
  }
  function cyl(x,y,z,r,h,c,n=12,end=r){pipe([x,y,z],[x,y,z+h],r,c,n,end)}
  function rails(x,y,z,X,Y,Z){
    for(let i=0;i<=4;i++)cyl(x+(X-x)*i/4,y+(Y-y)*i/4,z+(Z-z)*i/4,.025,.88,metal,5);
    for(const h of [.44,.88])pipe([x,y,z+h],[X,Y,Z+h],h>.5?.045:.016,h>.5?dark:silver,6);
  }
  function plant(x,y,z,size=1){
    cyl(x,y,z,.17*size,.43*size,white,8,.25*size);
    cyl(x,y,z+.43*size,.21*size,.02,dark,8);
    for(let i=0;i<12;i++){
      const a=i*2.4,d=(.14+rnd()*.24)*size;
      const p=[x+d*Math.cos(a),y+d*Math.sin(a),z+(.72+rnd()*.66)*size];
      pipe([x,y,z+.4*size],p,.068*size,[0x37806e,0x77ac71,0x4f9875][i%3],4,.014);
    }
  }
  function tree(x,y,h){
    box(x,y,.02,1.14,1.14,.32,metal);box(x,y,.34,1,1,.04,0x354649);
    cyl(x,y,.36,.092,h*.68,0x79573d,7,.045);
    for(let i=0;i<5;i++){
      const a=i*2.4,dx=x+Math.cos(a)*.33,dy=y+Math.sin(a)*.33,z=h*(.54+i*.09);
      pipe([x,y,h*.35],[dx,dy,z],.035,0x67513c,5);
      const r=.36+rnd()*.25, k=[0x266450,0x36806e,0x51906b,0x679767,0x7bad77][i];
      cyl(dx,dy,z-r*.82,r*.42,r*.90,k,6,r);
      cyl(dx,dy,z+r*.08,r,r*1.1,k,6,r*.26);
    }
  }
  function chair(x,y,z,dir,c){
    box(x,y,z+.39,.55,.55,.105,c);
    box(x,y+dir*.248,z+.47,.55,.086,.5,c);
    cyl(x,y,z,.048,.4,metal,6);box(x,y,z+.02,.52,.09,.05,dark);box(x,y,z+.02,.09,.52,.05,dark);
  }
  function table(x,y,z,w,d){
    box(x,y,z+.72,w,d,.1,wood);
    for(const dx of [-1,1])box(x+dx*(w/2-.27),y,z,.11,d-.14,.72,dark);
  }
  function door(x,y,z,col){
    box(x,y,z,1.32,.19,2.2,ink);box(x,y-.11,z+.04,1.15,.05,2.07,col);
    box(x-.19,y-.14,z+.86,.32,.02,.99,silver);
    box(x-.19,y-.16,z+.91,.24,.02,.88,0x3e6174);
    box(x+.36,y-.17,z+.9,.23,.09,.05,white);
    box(x+.36,y-.18,z+1.99,.28,.08,.1,silver);
  }
  function slats(x,y,z,w,h){
    box(x,y,z,w,.18,h,0x956144);
    for(let j=.08;j<w;j+=.16)box(x+j-w/2,y-.11,z,.11,.08,h,wood);
  }
  function windows(z){
    for(let j=0;j<14;j++){
      const x=j-6.5;
      box(x,2.42,z+.34,.973,.055,2.42,[0x5b849b,0x719aad,0x6290aa,0x456c83][j%4]);
      box(x-.49,2.38,z+.14,.065,.14,2.87,dark);
      box(x,2.37,z+2.1,1,.08,.053,dark);
      box(x,2.36,z+.24,1,.18,.13,silver);
      box(x,2.38,z+2.74,1,.22,.22,wall);
    }
    // Recessed facade with vertical fins on either end.
    for(const side of [-1,1]){
      for(let j=0;j<5;j++){
        const y=j-1.98;
        box(side*7.07,y,z,.1,1,3, j===0||j===4?wall:0x41708f);
        box(side*7.16,y-.48,z,.25,.095,3,dark);
        box(side*7.2,y-.48,z,.24,.051,3,white);
        if(j>0&&j<4){
          box(side*7.14,y,z+.21,.07,.91,.04,0xa9e1f4);
          box(side*7.14,y,z+2.42,.07,.91,.055,0x97b4ca);
          box(side*7.14,y-.32,z+.28,.03,.055,2.08,0x6998ab);
        }
      }
    }
  }
  function stairs(z){
    box(4.49,.75,z,.16,3.58,3,wall);
    box(5.77,1.88,z+1.46,2.5,1.12,.16,wall);
    for(let i=0;i<9;i++){
      box(5.16,-1.13+i*.29,z+i*.18,1.13,.31,.18,silver);
      box(6.37,1.19-i*.29,z+1.62+i*.18,1.12,.31,.18,white);
      box(6.37,1.05-i*.29,z+1.76+i*.18,1.12,.045,.04,dark);
    }
    rails(4.65,-1.2,z+.17,4.65,1.25,z+1.62);
    rails(5.85,1.25,z+1.79,5.85,-1.16,z+3.2);
    cyl(6.61,-1.76,z,.102,3.26,red);
    for(const h of [.27,1.01,1.32,2.65])cyl(6.61,-1.76,z+h,.135,.07,silver);
    pipe([6.61,-1.76,z+1.11],[6.28,-1.76,z+1.11],.11,red);
    pipe([6.28,-1.76,z+1.11],[6.28,-2.01,z+1.11],.12,gold);
    pipe([6.28,-1.98,z+1.11],[6.28,-2.05,z+1.11],.09,ink);
    cyl(6.28,-1.76,z+1.22,.033,.14,silver);cyl(6.28,-1.76,z+1.36,.135,.04,red);
    box(6.62,-1.77,z+2.13,.43,.05,.39,red);box(6.62,-1.8,z+2.19,.28,.02,.085,white);
  }
  // Landscaped plinth and entrance steps.
  box(0,0,-.64,17.94,7.86,.35,ink);box(0,0,-.29,18,7.91,.055,0x76acbe);
  box(0,0,-.24,18.12,8,.23,metal);
  for(let j=0;j<18;j++)for(const y of [-3.46,-2.45,3.46])box(j-8.5,y,-.025,.982,.98,.04,silver);
  for(const x of [-8.05,8.05])box(x,0,-.02,1.85,6,.03,0x547f70);
  tree(-8.13,-1.94,3.06);tree(-8.12,1.59,4.1);tree(8.12,1.67,3.66);tree(8.16,-2.31,2.41);
  for(let i=0;i<3;i++)box(1.49,-4.15+i*.23,-.47+i*.16,4,.24,.16,wall);
  for(const x of [-6.5,-3.16,4.42,6.56]){cyl(x,-3.59,.02,.072,.45,dark,7);cyl(x,-3.59,.47,.077,.11,light,7)}
  for(floor=1;floor<=3;floor++){
    const z=(floor-1)*3.24;
    // Leave the stairwell open between storeys.
    function slab(w,d,base,h,k){
      if(floor===1){box(0,0,base,w,d,h,k);return}
      box((-w/2+4.54)/2,0,base,w/2+4.54,d,h,k);
      box((w/2+6.94)/2,0,base,w/2-6.94,d,h,k);
      box(5.74,(-d/2-1.29)/2,base,2.4,d/2-1.29,h,k);
      box(5.74,(d/2+2.37)/2,base,2.4,d/2-2.37,h,k);
    }
    slab(14.75,5.32,z-.24,.24,white);
    slab(14.2,5.02,z,.035,floor===1?0xd8d5ca:floor===2?0xb7c8ce:0x95abb7);
    box(0,-2.58,z-.24,14.84,.2,.055,dark);
    windows(z);
    for(const x of [-7.08,4.47,7.08])box(x,-2.38,z,.23,.23,3,white);
    for(const x of [-5.5,-3.74,-.94,1.77,3.65,5.74]){
      box(x,-2.34,z+2.946,.65,.18,.05,light);
      box(x,.63,z+2.86,1.58,.21,.088,white);
      box(x,.53,z+2.85,1.55,.04,.052,light);
    }
    if(floor<3)stairs(z);
    if(floor===1){
      // Reception, hose reel cabinet and extinguisher.
      slats(-1.58,1.99,z,5.13,2.99);
      box(-1.67,.16,.035,3.93,1,.94,white);box(-1.67,.16,.975,4.04,1.05,.105,wood);
      box(-1.67,-.35,.22,3.6,.025,.046,light);
      box(-1.55,.21,1.16,.76,.09,.44,dark);box(-1.56,.21,1.08,.12,.09,.11,metal);
      plant(-3.2,.13,1.08,.53);plant(3.91,-1.47,0,1.17);
      box(-5.47,-.97,.02,2.24,.3,2.99,wall);
      box(-5.77,-1.23,.71,1.01,.24,1.17,red);
      pipe([-5.77,-1.36,1.29],[-5.77,-1.39,1.29],.417,ink,20);
      pipe([-5.77,-1.4,1.29],[-5.77,-1.44,1.29],.334,red,20);
      pipe([-5.77,-1.45,1.29],[-5.77,-1.49,1.29],.066,silver);
      cyl(-4.85,-1.44,.11,.188,.71,red);cyl(-4.85,-1.44,.82,.188,.14,red,10,.081);
      cyl(-4.85,-1.44,.45,.19,.19,white);box(-4.82,-1.44,.98,.33,.1,.07,dark);
      pipe([-4.98,-1.49,.9],[-5.09,-1.5,.32],.033,ink,6);
      box(.36,-.77,0,.99,.29,3,wall);
      box(.36,-.97,1.06,.8,.15,.79,red);box(.36,-1.06,1.19,.64,.04,.53,ink);
      box(.31,-1.09,1.47,.4,.04,.15,0x5ce0f2);
      for(let j=0;j<4;j++)box(.13+.13*j,-1.1,1.28,.06,.03,.07,j===1?0x91ff97:light);
      for(let i=0;i<3;i++){
        box(2.28+i*.69,1.31,.17,.667,1.03,.38,0x237384);
        box(2.28+i*.69,1.76,.52,.667,.24,.61,0x368c96);
      }
      table(2.85,.04,-.27,1.59,.68);
    }
    if(floor===2){
      // Offices and landing.
      table(-5.54,1.12,z,2.29,.83);
      for(let i=0;i<2;i++){
        const x=-6.07+i*1.09;
        chair(x,.18,z,-1,dark);box(x,1.18,z+.92,.82,.08,.52,ink);
        box(x,1.13,z+.96,.74,.02,.44,0x66afc7);box(x,1.2,z+.81,.08,.11,.2,dark);
      }
      box(-3.85,-.55,z,1.99,.23,3,wall);door(-3.85,-.74,z,0xb65f39);
      slats(-2.62,.69,z,.48,2.99);plant(-2.33,-1.51,z,.91);
      table(-.44,.5,z,2.78,.94);
      for(const dx of [-1.28,-.45,.38])for(const dy of [1,-1])chair(dx,.5+dy*.85,z,dy,0x2c637e);
      box(-.39,2.16,z+.93,2.56,.12,1.37,dark);box(-.39,2.08,z+1,2.39,.06,1.22,0x488399);
      plant(-.53,.64,z+.82,.38);
      box(1.65,-1.36,z+2.18,1.42,.34,.83,wall);
      for(const x of [1.01,2.29]) box(x,-1.4,z,.1,.26,2.24,dark);
      box(1.65,-1.56,z+2.32,.93,.13,.43,0x039161);
      box(1.39,-1.64,z+2.39,.16,.02,.28,white);
      box(1.79,-1.64,z+2.505,.38,.023,.047,white);
      for(const d of [-1,1])pipe([1.99,-1.66,z+2.53],[1.83,-1.66,z+2.53+d*.12],.029,white,4);
      box(3.35,.62,z,1.94,.19,3,wall);door(3.35,.44,z,0x527184);
      plant(3.96,-1.28,z,.91);
    }
    if(floor===3){
      // Mechanical plant, sealed service penetrations and sprinkler branch.
      box(-2.35,.26,z,.31,4.44,3,wall);
      for(const [h,k,r] of [[2.42,metal,.18],[1.98,red,.104],[1.62,0x407aad,.086]]){
        pipe([-6.68,-.75,z+h],[-.45,-.75,z+h],r,k);
        for(const x of [-2.57,-2.13]){
          pipe([x-.092,-.75,z+h],[x+.092,-.75,z+h],r+.108,0xcd4128);
        }
        for(const x of [-5.7,-3.5,-1.21])pipe([x,-.75,z+h],[x+.07,-.75,z+h],r+.025,silver);
        cyl(-6.62,-.75,z,r,h,k);
      }
      for(let j=0;j<2;j++){
        const x=-5.55+j*1.53;
        box(x,.86,z,1.31,1.75,1.94,metal);box(x,-.04,z+.12,1.18,.12,1.65,silver);
        for(let l=0;l<9;l++)box(x,-.12,z+.25+l*.112,.98,.05,.055,dark);
      }
      box(1.91,1.87,z+.25,4.25,.31,1.99,wall);
      for(const x of [.33,1.33,2.33,3.33]){box(x,1.64,z+.32,.87,.17,1.8,silver);box(x,1.52,z+1.65,.51,.1,.18,dark)}
      for(const [h,k,r] of [[2.42,metal,.18],[1.98,red,.104],[1.62,0x407aad,.086]]){
        pipe([-.45,-.75,z+h],[-.45,1.74,z+h],r,k);
        cyl(-.45,1.74,z,r,h,k);
      }
      pipe([-.39,-1.48,z+2.59],[6.62,-1.48,z+2.59],.079,red);
      cyl(6.61,-1.76,z,.1,2.59,red);
      pipe([6.61,-1.76,z+2.59],[6.61,-1.48,z+2.59],.1,red);
      box(4.49,.55,z,.16,3.72,3,wall);
      rails(4.58,-1.3,z,5.63,-1.3,z);
      for(const x of [.28,3.25,6.22])cyl(x,-1.48,z+2.59,.026,.41,silver,5);
      for(let i=0;i<3;i++){
        const x=.55+i*1.17;
        box(x,.59,z,.89,.95,.84,dark);
        box(x,.06,z+.06,.76,.12,.68,metal);
        for(let j=0;j<4;j++)box(x,-.03,z+.22+j*.082,.54,.04,.04,ink);
        cyl(x,.56,z+.84,.081,.36,red);
        pipe([x,.56,z+1.2],[x,1.55,z+1.2],.081,red);
      }
      for(const x of [.28,1.78,3.25,4.74,6.25]){
        cyl(x,-1.48,z+2.35,.045,.32,red);cyl(x,-1.48,z+2.29,.116,.085,gold);
        cyl(x,-1.48,z+2.17,.025,.12,red);cyl(x,-1.48,z+2.13,.093,.047,silver);
      }
      for(const x of [5.16,6.31]){
        cyl(x,.52,z,.44,1.95,0x4a819c);cyl(x,.52,z+1.95,.44,.19,silver,12,.18);
        cyl(x,.52,z+2.1,.097,.49,red);pipe([x,.52,z+2.59],[x,-1.48,z+2.59],.075,red);
      }
    }
  }
  floor=4;
  box(0,0,9.48,14.95,5.59,.24,white);
  box(0,0,9.72,14.58,5.22,.11,dark);
  box(0,0,9.83,14.15,4.84,.07,metal);
  for(let i=0;i<2;i++){
    const x=-4.89+1.68*i;
    box(x,.53,9.9,1.51,1.55,.58,wall);
    cyl(x,.53,10.48,.59,.041,ink,18);
    for(let j=-3;j<=3;j++)box(x,.53+j*.138,10.53,Math.sqrt(1-j*j/17)*1.1,.047,.03,metal);
  }
  for(let i=0;i<5;i++)for(let j=0;j<2;j++){
    box(.32+i*1.15,-.77+j*1.6,9.92,1.12,1.54,.09,silver);
    box(.32+i*1.15,-.77+j*1.6,10.01,1.06,1.48,.04,0x254766);
    box(.32+i*1.15,-.77+j*1.6,10.05,.024,1.48,.01,metal);
  }
  return triangles;
}
