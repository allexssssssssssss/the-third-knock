import * as T from 'three';
import {type Kit,type Point,pale,stone,shade,iron,walnut,oak,gold,honey,carmine,green,tau,pi,sin,cos} from './kit';

function arch(k:Kit,x:number,y:number,z:number,r:number,base:number,direction=1){
  const b=k.trim,g=k.brass,sky=k.batch('light_'+y,'sky'),n=k.high?48:24;
  const p=(i:number,radius:number,d=0):Point=>[x+cos(pi*i/n)*radius,y+sin(pi*i/n)*radius,z+d*direction];
  for(let i=0;i<n;i++){
    sky.quad([x,y,z],p(i,r),p(i+1,r),[x,y,z],0x8ca4bd);
    for(const [w,h,d,c] of [[0,.214,.073,stone],[.025,.046,.121,pale],[.071,.017,.127,gold],
      [.178,.057,.132,pale],[-.034,.04,.083,green]]){
      b.quad(p(i,r+w,d),p(i,r+w+h,d),p(i+1,r+w+h,d),p(i+1,r+w,d),c);
      for(const u of [w,w+h])b.quad(p(i,r+u),p(i,r+u,d),p(i+1,r+u,d),p(i+1,r+u),shade);
    }
    g.rod(p(i,r*.36,.044),p(i+1,r*.36,.044),.022,green,.022,5);
  }
  for(let i=1;i<8;i++)g.rod(p(i*n/8,r*.36,.044),p(i*n/8,r,.044),.023,green);
  b.box(x,y,z+direction*.075,r*2+.47,.105,.179,green);
  g.box(x,y+.047,z+direction*.167,r*2+.49,.021,.019,gold);
  b.box(x,y+r+.12,z+direction*.111,.218,.325,.15,pale);
  if(base>=y)return;
  sky.box(x,(base+y)/2,z,2*r,y-base,.026,0x8fa9c7);
  for(const s of [-1,1]){
    b.box(x+s*(r+.105),(base+y)/2,z+direction*.051,.238,y-base,.125,stone);
    b.box(x+s*(r+.045),(base+y)/2,z+direction*.113,.048,y-base,.04,pale);
    b.box(x+s*r,(base+y)/2,z+direction*.08,.087,y-base,.089,green);
  }
  for(let i=-2;i<=2;i++)b.box(x+i*r/3,(base+y)/2,z+direction*.044,i===0?.072:.039,y-base,.088,green);
  for(let i=1;i<=4;i++)b.box(x,base+(y-base)*i/5,z+direction*.052,r*2,.044,.083,green);
  b.box(x,base-.085,z+direction*.082,r*2+.63,.17,.36,pale);
  g.box(x,base-.186,z+direction*.075,r*2+.59,.037,.262,gold);
}

function portal(k:Kit,upper:boolean){
  const a=k.shell,b=k.trim,g=k.brass,w=k.wood;
  const x=upper?1.65:-1.65,y=upper?6.4:0,h=upper?3.53:2.91;
  for(const s of [-1,1]){
    const u=x+s*1.029;
    b.box(u,y+h/2,5.31,.236,h,.228,stone);
    b.box(u,y+h/2,5.177,.119,h,.051,pale);
    g.box(u,y+h/2,5.148,.032,h,.018,gold);
    b.box(u,y+.152,5.258,.33,.304,.326,shade);
    b.box(u,y+h-.095,5.221,.329,.19,.355,pale);
    b.box(u,y+h-.203,5.217,.288,.031,.312,gold);
    w.box(x+s*.926,y+h/2,5.521,.08,h,.38,upper?green:walnut);
    const dx=upper?s*.77:s*.443,z=upper?6.085:5.55;
    const leaf=k.batch((upper?'gallery_':'lobby_')+(s<0?'left':'right'),'wood');
    const paint=upper?green:walnut;
    // Open leaves beyond the reveal, closed oak pair below.
    const az=upper?s*1.227:0;
    leaf.copies=[new T.Matrix4().makeRotationY(az).setPosition(x+dx,y,z)];
    leaf.box(0,h/2,0,.889,h,.094,paint);
    for(const [v,d] of [[.463,.623],[h/2+.167,h-1.548],[h-.322,.39]]){
      leaf.box(0,v,-.053,.652,d,.049,upper?0x203c3b:oak);
      leaf.frame(0,v,-.091,.671,d,.058,.05,paint);
      leaf.frame(0,v,-.107,.606,d-.069,.016,.012,gold);
      leaf.box(0,v,-.08,.53,d-.147,.029,paint);
    }
    leaf.box(-s*.312,1.136,-.117,.079,.326,.036,gold);
    leaf.egg(-s*.31,1.16,-.192,.047,.049,.073,honey);
    leaf.box(0,.076,-.054,.855,.116,.022,0x966434);
  }
  for(const [v,width,d,t,c] of [[.054,2.53,.135,.36,stone],[.165,2.58,.072,.407,pale],
    [.213,2.654,.026,.434,gold],[.274,2.702,.096,.503,pale]]){
    b.box(x,y+h+v,5.34,width,d,t,c);
  }
  if(!upper)a.box(x,y+h/2,5.73,1.85,h,.15,upper?green:walnut);
  if(!upper){
    arch(k,x,3.315,5.321,.893,3.315,-1);
    a.box(x,1.45,5.86,2.29,2.95,.11,shade);
    b.box(x,-.013,5.36,1.832,.049,.571,shade);
  }
}

function gallery(k:Kit){
  const a=k.shell,g=k.brass,b=k.trim;
  const c=k.batch('amaranth_swag','velvet','Lasalle p. 241 describes the colours in the foyer');
  a.box(1.65,6.32,7.02,4.84,.16,3.37,stone);
  a.box(1.65,9.43,8.69,4.91,6.14,.21,pale);
  a.box(1.65,12.31,7.02,4.86,.14,3.37,stone);
  for(const s of [-1,1]){
    a.box(1.65+s*2.32,9.34,7.02,.21,6.13,3.58,pale);
    c.grid(k.high?34:17,k.high?32:16,(u,v)=>{
      const tie=Math.exp(-((v-.36)**2)/.019);
      const fold=cos(tau*(4*u+.11*sin(v*6)));
      c.vertex([1.65+s*(1.83*u+(1-u)*(.38+.67*tie-.24*v)),6.53+4.93*v,8.21+.101*fold*(1-.65*tie)],
        u<.11?0xff811f:carmine,u,v,.83+.26*fold);
    });
    g.cord(t=>[1.65+s*(.89+1.01*t),8.24-.17*sin(t*pi),8.088-.093*sin(t*pi)],.037,honey);
    g.post(1.65+s*.919,7.41,8.014,.094,.38,gold,.026);
    g.rod([1.65+s*.919,7.79,8.014],[1.65+s*.913,8.219,8.083],.017,gold);
  }
  arch(k,1.65,9.88,8.55,1.52,6.91,-1);
  b.box(1.65,11.43,8.251,4,.27,.54,gold);
}

function casework(k:Kit){
  const a=k.shell,b=k.trim,g=k.brass;
  for(const s of [-1,1]){
    a.box(s*3.195,5.8,0,.29,12.61,11.3,pale);
    // Solid returns around separate lower and upper openings.
    a.box(s*2.82,5.8,5.515,.46,12.65,.33,pale);
    a.box(s*.35,5.8,5.515,.7,12.65,.33,pale);
  }
  a.box(-1.645,7.456,5.515,1.89,9.092,.33,pale);
  a.box(1.645,2.95,5.515,1.89,6.9,.33,stone);
  a.box(1.645,10.965,5.515,1.89,2.07,.33,pale);
  a.box(0,5.8,-5.508,6.12,12.67,.316,pale);
  a.box(0,12.088,0,6.27,.236,10.74,0xe6d7be);
  // Opposing plaster panels on the high blank return.
  for(const [x,y,h] of [[-1.55,7.864,5.75],[1.66,2.74,3.76]]){
    b.box(x,y,5.329,1.88,h,.06,0xe3d3bb);
    b.frame(x,y,5.281,1.936,h+.036,.069,.095,stone);
    g.frame(x,y,5.254,1.74,h-.216,.019,.052,0xca9b52);
    const radius=.368;
    for(let j=0;j<12;j++){
      const u=j*pi/6;
      b.egg(x+radius*sin(u),y+radius*cos(u),5.235,.068,.219,.066,pale,-u);
    }
    g.rod([x,y,5.224],[x,y,5.308],.184,gold,.209,24);
  }
  portal(k,false);portal(k,true);
  gallery(k);
  arch(k,0,8.12,-5.313,1.456,4.846);
  // Pilasters and sunk wall panels. The darker stone turns below the capitals.
  for(const s of [-1,1]){
    for(const z of [-5.35,5.35]){
      const x=s*(z<0?2.349:2.822),f=Math.sign(z),bot=z<0?3.2:s<0?0:6.4;
      b.box(x,(bot+11.29)/2,z-f*.064,.391,11.29-bot,.164,0xdfcdb2);
      for(let i=-2;i<=2;i++)b.box(x+i*.059,(bot+12.24)/2,z-f*.152,.023,10.12-bot,.026,0xbda88c);
      for(const [y,w,h,c] of [[bot+.232,.521,.464,stone],[bot+.525,.479,.086,pale],[bot+.596,.462,.056,gold],
        [11.048,.427,.084,gold],[11.185,.536,.155,stone],[11.321,.637,.117,pale]]){
        b.box(x,y,z-f*.094,w,h,.281,c);
      }
    }
    for(let i=-2;i<=2;i++){
      const z=i*2.04,lo=3.2+s*1.6+s*Math.max(-1.6,Math.min(1.6,z*1.6/2.85))+2.08;
      const h=10.69-lo;
      b.box(s*3.031,lo+h/2,z,.047,h,1.61,0xe7d8be);
      for(const [w,d,c] of [[1.647,.043,stone],[1.51,.017,0xc89d53]]){
        for(const f of [-1,1]){
          b.box(s*2.996,lo+h/2,z+f*w/2,.063,h+w-1.61,d,c);
          b.box(s*2.997,lo+h/2+f*(h+w-1.61)/2,z,.061,d,w,c);
        }
      }
    }
    for(const [y,d,h,c] of [[11.57,.1,.3,stone],[11.43,.13,.046,gold],[11.79,.21,.15,pale],
      [11.884,.3,.11,stone],[11.94,.35,.04,gold]]){
      b.box(0,y,s*(5.35-d/2),6.1,h,d,c);
      b.box(s*(3.05-d/2),y,0,d,h,10.53,c);
    }
    for(let j=-12;j<=12;j++)b.box(s*2.89,11.656,j*.413,.157,.113,.174,pale);
  }
  for(const z of [-3.36,0,3.36]){
    for(const s of [-1,1]){
      b.box(s*2.427,11.916,z,.112,.137,3.12,pale);
      g.box(s*2.321,11.937,z,.027,.108,3.01,gold);
      b.box(0,11.91,z+s*1.514,4.85,.122,.129,pale);
    }
    b.rod([0,11.872,z],[0,11.969,z],.442,stone,.523,24);
    g.rod([0,11.858,z],[0,11.877,z],.394,gold,.436,24);
  }
}
export function hall(k:Kit){casework(k)}
