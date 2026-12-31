// Dimensions in metres. X along the facade, Y into the building, Z upwards.
export const points = [
  [-2.35,-.68,8.78,3], [3.25,-1.48,8.75,3],
  [-3.85,-.85,4.67,2], [1.63,-1.56,5.63,2], [6.64,-1.76,4.37,2],
  [-5.27,-1.57,1.12,1], [.37,-1.06,1.42,1]
];

export function building() {
  const triangles = [];
  let floor=0, ceiling=false, seed=62373;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function tri(a,b,c,col,lit=1){
    triangles.push({a,b,c,col,lit,floor,ceiling});
  }
  function quad(a,b,c,d,col,lit=1){
    tri(a,b,c,col,lit);
    triangles[triangles.length-1].fourth=d;
    tri(a,c,d,col,lit);
    triangles[triangles.length-1].second=true;
  }
  const tau=2*Math.PI;
  const white=0xf7f9fb,wall=0xe1e8eb, metal=0x829bb1, dark=0x243444, ink=0x112b40,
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
    cyl(x,y,z,.165*size,.43*size,0xd5d1c9,12,.25*size);
    cyl(x,y,z+.43*size,.21*size,.02,0x3e2a20,8);
    for(let i=0;i<31;i++){
      const a=i*2.4,d=(.12+rnd()*.35)*size;
      const X=d*Math.cos(a),Y=d*Math.sin(a),h=(.82+rnd()*.61)*size;
      const p=[x+X*.48,y+Y*.48,z+h-.22*size];
      const t=[x+X,y+Y,z+h-.28*d];
      const k=[0x568643,0x98b94f,0x40784b,0x377052][i%4];
      pipe([x,y,z+.4*size],p,.014*size,k,3);
      const l=[p[0]-Y*.22,p[1]+X*.22,p[2]+.13*size];
      const r=[p[0]+Y*.22,p[1]-X*.22,p[2]+.13*size];
      tri(p,l,t,k,1);tri(p,t,r,k,.68);
    }
  }
  function tree(x,y,h){
    box(x,y,.02,1.24,1.2,.3,0x475660);box(x,y,.32,1.13,1.09,.04,0x36382b);
    cyl(x,y,.36,.065,h*.67,0x705337,7,.026);
    for(let i=0;i<18;i++){
      const a=i*2.4,radius=(.26+rnd()*.33)*(1-.025*i);
      const dx=x+Math.cos(a)*radius,dy=y+Math.sin(a)*radius,z=h*(.4+i*.036);
      pipe([x,y,z-h*.25],[dx,dy,z],.031,0x695035,4,.012);
      const base=.29+rnd()*.20;
      for(let j=0;j<123;j++){
        const angle=rnd()*tau, r=base*Math.sqrt(rnd()),v=(rnd()-.45)*.88;
        const u=dx+r*Math.cos(angle),w=dy+r*Math.sin(angle);
        const Z=z+v,L=.054+rnd()*.136;
        const k=[0x153530,0x316047,0x536f39,0x466431,0x8c9d49][Math.floor(rnd()*4+(v>.1?1:0))];
        tri([u-L*.5,w,Z],[u+L*.5,w+L*.32,Z+L*.39],[u,w-L*.44,Z+L],k,.56+rnd()*.6+v*.38);
      }
    }
  }
  function chair(x,y,z,dir,c){
    box(x,y,z+.39,.55,.55,.105,c);
    for(const side of [-1,1]){
      box(x+.27*side,y,z+.625,.045,.39,.052,dark);
      box(x+.27*side,y+.13*dir,z+.425,.032,.045,.2,metal);
    }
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
    // Low continuous accent along the stair handrail
    if(floor<3)for(let i=0;i<9;i++)box(5.16,-1.292+i*.29,z+.135+i*.18,1,.018,.023,light);
    // Recessed tracks and edge reveals
    for (const x of [-7.08,7.08]){
      box(x,-2.546,z,.32,.106,3,ink);
      box(x+.08,-2.605,z+.04,.027,.022,2.93,silver);
      for(let j=0;j<6;j++)box(x+.21*Math.sign(x),1.47+j*.168,z,.125,.084,3,wood);
    }
    ceiling=true;
    for(const x of [-5.49,-1.73,1.94,5.76]){
      box(x,-2.65,z+2.917,2.84,.082,.057,light);
    }
    box(0,-2.64,z+2.975,14.5,.093,.055,ink);
    ceiling=false;
    // Shadow gaps, stone skirtings, trim and recessed lighting
    box(0,-2.672,z-.175,14.73,.035,.048,0x38465b);
    box(0,-2.678,z-.075,14.75,.03,.019,white);
    for(const x of [-6.95,-4.47,-2.16,0,2.16,4.47,6.95])box(x,-2.676,z-.154,.018,.031,.15,metal);
    for(const x of [-7.06,7.06])for(const y of [-1.9,-.9,.1,1.1]){
      box(x,y,z+1,.25,.044,.065,metal);
    }
    box(0,2.235,z+.048,14.1,.13,.18,dark);
    for(const x of [-7.08,4.47,7.08])box(x,-2.38,z,.23,.23,3,white);
    ceiling=true;
    for(const x of [-5.5,-3.74,-.94,1.77,3.65,5.74]){
      box(x,-2.31,z+2.91,1.19,.21,.09,0x4a525b);
      box(x,-2.32,z+2.875,1.14,.22,.066,light);
      box(x,.63,z+2.86,1.58,.21,.088,white);
      box(x,.53,z+2.85,1.55,.04,.052,light);
    }
    ceiling=false;
    if(floor<3)stairs(z);
    if(floor===1){
      for(let i=0;i<14;i++)box(-6.83,-1.58+i*.16,.04,.25,.091,2.94,wood);
      for(const x of [-4.25,1.1]){
        box(x,1.97,.045,.22,.32,2.93,dark);
        box(x,1.785,.14,.062,.055,2.72,light);
      }
      for(const x of [2.18,3.51])box(x,1.53,.62,.38,.17,.31,0xc28e5a);
      for(let j=0;j<4;j++)box(-4.85,-1.64,.48+j*.026,.14,.009,.012,ink);
      // Reception, hose reel cabinet and extinguisher.
      slats(-1.58,1.99,z,5.13,2.99);
      box(-1.67,.16,.035,3.93,1,.94,white);box(-1.67,.16,.975,4.04,1.05,.105,wood);
      box(-1.67,-.35,.22,3.6,.025,.046,light);
      box(-1.67,-.352,.25,3.63,.03,.65,0xc7ad8f);
      for(let i=0;i<31;i++)box(-3.41+i*.116,-.38,.254,.084,.041,.64,wood);
      box(-1.67,-.366,.91,3.7,.03,.032,gold);
      ceiling=true;
      for(const x of [-2.24,-1.59,-.94]){
        cyl(x,.15,2.35,.012,.65,dark,5);
        cyl(x,.15,2.12,.132,.23,gold,10,.055);
        cyl(x,.15,2.095,.118,.034,light,10);
      }
      ceiling=false;
      box(2.94,1,.054,3.19,2.82,.025,0xb69971);
      for(const x of [1.86,3.94])box(x,1.35,.1,.14,1.09,.61,0x365163);
      for(let i=0;i<3;i++)box(2.35+i*.46,.06,.55,.29,.38,.043,i===2?0x43624f:white);
      plant(3.49,.03,.56,.38);
      box(-1.55,.21,1.16,.76,.09,.44,dark);box(-1.56,.21,1.08,.12,.09,.11,metal);
      plant(-3.2,.13,1.08,.53);plant(3.91,-1.47,0,1.17);
      box(-5.47,-.97,.02,2.24,.3,2.99,wall);
      box(-5.77,-1.23,.71,1.01,.24,1.17,red);
      box(-5.77,-1.36,1.76,.37,.025,.072,white);
      box(-5.3,-1.38,1.2,.048,.036,.18,silver);
      box(-5.46,-1.15,1.99,.39,.041,.42,red);
      box(-5.46,-1.18,2.12,.23,.02,.065,white);
      for(const h of [.461,.509,.563])box(-4.85,-1.63,h,.173,.012,.019,dark);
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
        box(2.28+i*.69,1.31,.17,.667,1.03,.38,0x476275);
        box(2.28+i*.69,1.76,.52,.667,.24,.61,0x506d82);
      }
      table(2.85,.04,-.27,1.59,.68);
    }
    if(floor===2){
      for(let i=0;i<12;i++)box(-6.86,-1.67+i*.16,z+.035,.25,.103,2.92,wood);
      for(const x of [-6.1,-5.1]){
        box(x,.894,z+.836,.47,.193,.028,dark);
        box(x,1.117,z+1.12,.49,.013,.034,white);
      }
      for(let j=0;j<7;j++)box(-1.25+j*.23,2.026,z+1.22,.148,.012,.29+.39*Math.abs(Math.sin(j)),j%3?0x77b9c7:0xff9966);
      // Offices and landing.
      table(-5.54,1.12,z,2.29,.83);
      for(let i=0;i<2;i++){
        const x=-6.07+i*1.09;
        chair(x,.18,z,-1,dark);box(x,1.18,z+.92,.82,.08,.52,ink);
        box(x,1.13,z+.96,.74,.02,.44,0x66afc7);box(x,1.2,z+.81,.08,.11,.2,dark);
      }
      box(-3.85,-.55,z,1.99,.23,3,wall);door(-3.85,-.74,z,0xbb8656);
      slats(-2.62,.69,z,.48,2.99);plant(-2.33,-1.51,z,.91);
      table(-.44,.5,z,2.78,.94);
      box(-.44,.44,z+.038,3.42,2.82,.015,0x696c70);
      for(const x of [-1.31,.36]){
        box(x,.43,z+.83,.41,.29,.021,silver);
        box(x,.57,z+.84,.41,.025,.244,ink);
        box(x,.55,z+.86,.379,.012,.208,0x66afc7);
        cyl(x-.28,.31,z+.83,.055,.147,white,8);
      }
      ceiling=true;
      box(-.51,.5,z+2.47,2.49,.083,.08,dark);
      box(-.51,.5,z+2.433,2.45,.078,.04,light);
      for(const x of [-1.56,.53])cyl(x,.5,z+2.54,.011,.46,ink,4);
      ceiling=false;
      for(const dx of [-1.28,-.45,.38])for(const dy of [1,-1])chair(dx,.5+dy*.85,z,dy,0x384552);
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
      // Cable ladder, pipe brackets and additional mechanical plant detail
      for(let i=0;i<15;i++)box(-6.46+i*.263,-.77,z+2.805,.043,.52,.054,silver);
      for(let j=0;j<2;j++){
        box(-4.57,-.525-j*.49,z+2.79,4.09,.047,.077,dark);
        for(const x of [-6.21,-4.77,-3.32])box(x,-.54-j*.46,z+1.62,.044,.055,1.38,silver);
      }
      for(let j=0;j<4;j++){
        const x=j+0.34;
        for(let i=0;i<3;i++)box(x-.1+i*.127,1.474,z+1.36,.066,.05,.073,i===1?0x91ff97:red);
        box(x+.29,1.47,z+.85,.044,.11,.29,dark);
      }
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
        pipe([x,.22,z+.83],[x,.22,z+1.25],.033,silver);
        pipe([x,.2,z+1.28],[x,.12,z+1.28],.127,ink,14);
        pipe([x,.11,z+1.28],[x,.09,z+1.28],.096,white,14);
        pipe([x,.076,z+1.28],[x-.04,.076,z+1.334],.011,dark,4);
        box(x,.08,z+.62,.21,.06,.081,gold);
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
        for(const a of [.19,.76,1.61,1.8])cyl(x,.52,z+a,.457,.062,silver,16);
        box(x,.071,z+1.19,.31,.067,.19,white);
        cyl(x,.52,z,.44,1.95,0x4a819c);cyl(x,.52,z+1.95,.44,.19,silver,12,.18);
        cyl(x,.52,z+2.1,.097,.49,red);pipe([x,.52,z+2.59],[x,-1.48,z+2.59],.075,red);
      }
    }
  }
  floor=4;
  box(0,0,9.48,14.95,5.59,.24,white);
  box(0,0,9.72,14.58,5.22,.11,dark);
  box(0,0,9.83,14.15,4.84,.07,0x536374);
  for(const y of [-2.52,2.52]){
    box(0,y,9.81,14.54,.13,.21,silver);
    box(0,y,10.02,14.64,.19,.035,white);
  }
  for(const x of [-7.19,7.19])box(x,0,9.81,.15,4.94,.24,wall);
  for(const x of [-2.74,-.43]){
    box(x,-.52,9.9,.24,.64,.133,dark);
    for(const y of [-.69,-.35])cyl(x,y,9.9,.079,.21,silver);
  }
  for(const y of [-.69,-.35])pipe([-2.84,y,10.05],[-.38,y,10.05],.077,silver);
  for(const x of [-4.89,-3.21]){
    for(let j=0;j<5;j++)box(x,-.26,9.99+j*.068,1.29,.031,.031,dark);
  }
  for(let i=0;i<2;i++){
    const x=-4.89+1.68*i;
    box(x,.53,9.9,1.51,1.55,.58,wall);
    cyl(x,.53,10.48,.59,.041,ink,18);
    for(let j=-3;j<=3;j++)box(x,.53+j*.138,10.53,Math.sqrt(1-j*j/17)*1.1,.047,.03,metal);
  }
  for(let i=0;i<5;i++)for(let j=0;j<2;j++){
    box(.32+i*1.15,-.77+j*1.6,9.92,1.12,1.54,.09,silver);
    box(.32+i*1.15,-.77+j*1.6,10.01,1.06,1.48,.04,0x203756);
    box(.32+i*1.15,-.77+j*1.6,10.05,.024,1.48,.01,metal);
    for(let k=-2;k<=2;k++)box(.32+i*1.15,-.77+j*1.6+k*.25,10.05,1.07,.014,.012,0x8195a2);
  }
  // Deterministic per-surface atlas shared with the light baker.
  let tile;
  const tiles=[];
  for(const t of triangles){
    if(t.second){t.tile=tile;continue}
    if(!t.fourth && t.floor===0 && t.lit!==.86 && t.lit!==1.03)continue;
    const size=(a,b)=>Math.max(2,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])*28-.00001));
    const w=size(t.a,t.b),h=size(t.a,t.fourth||t.c);
    if(!t.fourth && w<5 && h<5)continue;
    tile={w,h};
    t.tile=tile;
    tiles.push(tile);
  }
  let x=0,y=0,row=0;
  for(const t of tiles.sort((a,b)=>b.h-a.h)){
    if(x+t.w+2>2048){x=0;y+=row;row=0}
    t.x=x+1;t.y=y+1;
    row=Math.max(row,t.h+2);
    x+=t.w+2;
  }
  triangles.height=y+row;
  return triangles;
}
