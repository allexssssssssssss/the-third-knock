import {Kit,type Batch,type Point,pale,stone,shade,walnut,oak,iron,gold,honey,green,pi,sin,cos,tau} from './kit';

export function floor(k:Kit){
  const {X,Z,H,slope}=k;
  const b=k.batch('pavement','floor',slope?'Lasalle p. 241, slope estimated':'Inferred flooring and inlay');
  const pitch=k.place==='dance'?3.2:2.7;
  b.grid(1,1,(u,v)=>{
    const x=(2*u-1)*X,z=(1-2*v)*Z;
    b.vertex([x,slope*z,z],0xffffff,x/pitch,z/pitch);
  });
  const a=k.architecture;
  for(const s of [-1,1]){
    a.box(s*(X+.155),H/2-.1,0,.31,H+.24,2*Z+.6,pale);
    for(const [off,w,c] of [[.14,.27,walnut],[.33,.075,oak],[.39,.02,gold]]){
      a.box(s*(X-off),.004,0,w,.007,Z*2,c,-Math.atan(slope));
      a.box(0,.004+slope*s*(Z-off),s*(Z-off),2*(X-.30),.007,w,c,-Math.atan(slope));
    }
    for(const [y,d,h,c] of [[H-.4,.10,.30,stone],[H-.54,.13,.046,gold],
      [H-.18,.21,.15,pale],[H-.086,.30,.11,stone],[H-.03,.35,.04,gold]]){
      a.box(0,y,s*(Z-d/2),2*X,h,d,c);a.box(s*(X-d/2),y,0,d,h,2*(Z-.35),c);
    }
  }
}

export function portal(k:Kit,x:number,dir:number,width:number,h:number,working=true){
  const z=k.Z*dir,y=z*k.slope,w=width/2,d=k.detail;
  const foyer=k.place==='foyer',f=foyer?green:walnut;
  k.architecture.box(x,y+(h+k.H-y)/2,z+dir*.18,width,k.H-y-h,.36,pale);
  d.box(x,y+h+.14,z-dir*.041,width+.57,.28,.21,stone);
  d.box(x,y+h+.30,z-dir*.091,width+.78,.085,.28,pale);
  d.box(x,y+h+.24,z-dir*.19,width+.67,.03,.045,gold);
  for(const side of [-1,1]){
    const jamb=x+side*(w+.11);
    d.box(jamb,y+h/2,z-dir*.045,.22,h,.21,stone);
    d.box(jamb,y+h/2,z-dir*.153,.09,h,.019,pale);
    d.box(jamb,y+h/2,z-dir*.17,.022,h,.02,gold);
    d.box(jamb,y+.14,z-dir*.067,.31,.28,.29,shade);
    d.box(jamb,y+h-.08,z-dir*.067,.31,.16,.30,pale);
  }
  if(!working)return;
  const id=k.ports.length;
  k.ports.push({center:[x,y+h/2,z],width,height:h,normal:[0,0,dir]});
  for(const side of [-1,1]){
    const b=k.batch('leaf_'+id+'_'+side,'wood','Paired outward swinging door with latch, inferred');
    const cx=-side*w/2;
    b.box(cx,h/2,0,w-.003,h-.018,.078,f);
    // A planted stop bridges the meeting edges, including rounding at
    // the seam when the batched buffers are converted to Float32.
    if(side===-1)b.box(w-.004,h/2,-dir*.052,.046,h-.025,.028,foyer?stone:oak);
    for(const face of [-1,1]){
      for(const [cy,ph] of [[.20,.29],[.668,.555]]){
        b.box(cx,h*cy,face*.044,w-.30,h*ph-.11,.026,foyer?0x507072:oak);
        b.frame(cx,h*cy,face*.061,w-.21,h*ph,.054,.056,foyer?stone:0xb57942);
        b.frame(cx,h*cy,face*.07,w-.319,h*ph-.112,.016,.018,gold);
      }
      const u=-side*(w-.126);
      b.box(u,1.075,face*.05,.091,.355,.026,gold);
      b.rod([u,1.12,face*.058],[u,1.12,face*.148],.025,honey);
      b.rod([u,1.12,face*.14],[u+side*.174,1.12,face*.14],.02,gold,.032);
      b.box(u,1,face*.07,.019,.052,.016,iron);
    }
    for(const t of [.12,.51,.88]){
      b.post(0,h*t-.084,0,.035,.168,gold);
      b.box(-side*.05,h*t,dir*.045,.105,.063,.022,iron);
    }
    b.box(-side*(w-.04),1.08,0,.08,.122,.09,honey);
    const leaf=k.pivot(b);
    leaf.position.set(x+side*w,y,z+dir*.075);
    Object.assign(leaf.userData,{port:id,side});
    k.steps.push(s=>{leaf.rotation.y=side*dir*s.door*pi/2});
  }
}

export function passage(k:Kit,dir:number,depth=3.4){
  const {Z,H,X,slope,architecture:a,detail:b}=k,y=dir*Z*slope;
  const z=dir*(Z+depth/2),end=dir*(Z+depth);
  a.box(0,y-.08,z,2*X,.16,depth,shade);
  a.box(0,H,z,2*X,.18,depth,stone);
  a.box(0,H/2,end,2*X,H,.28,0x847266);
  for(const s of [-1,1])a.box(s*X,H/2,z,.18,H,depth,stone);
  const n=k.place==='dance'?1:5;
  for(let i=-n;i<=n;i++){
    const x=i*3.32;
    b.frame(x,1.62,end-dir*.165,2.85,2.89,.087,.12,stone);
    b.box(x,1.48,end-dir*.158,2.46,2.86,.032,walnut);
    for(const s of [-1,1])b.frame(x+s*.59,1.72,end-dir*.219,.91,1.88,.027,.062,oak);
    b.box(x+1.59,1.62,end-dir*.34,.24,3.28,.26,pale);
    k.lit.egg(x+1.59,2.55,end-dir*.57,.10,.18,.1,honey);
    b.box(x+1.59,2.37,end-dir*.48,.14,.06,.32,iron);
  }
}

// Three concentric orders of turned bases and an incised capital.
export function column(k:Kit,x:number,z:number,h:number,r:number){
  const b=k.detail,g=k.metal,n=k.high?20:10;
  b.box(x,.115,z,r*2.65,.23,r*2.65,shade);
  b.post(x,.23,z,r*1.24,.121,stone,r*1.05,n);
  g.post(x,.351,z,r*1.09,.068,gold,r*1.09,n);
  b.post(x,.419,z,r,h-1.10,pale,r*.83,n);
  b.post(x,h-.681,z,r*.86,.14,stone,r*.89,n);
  g.post(x,h-.541,z,r*.94,.052,gold,r*.94,n);
  b.post(x,h-.489,z,r*.89,.29,pale,r*1.34,n);
  b.box(x,h-.099,z,r*2.8,.20,r*2.8,stone);
  if(k.high)for(let i=0;i<12;i++){
    const a=i*tau/12,dx=r*sin(a),dz=r*cos(a);
    b.rod([x+dx*.964,.476,z+dz*.964],[x+dx*.808,h-.74,z+dz*.808],r*.053,0xe5d8bf,r*.045,5);
    g.egg(x+dx*1.086,h-.294,z+dz*1.086,r*.116,.113,r*.116,gold);
  }
}

export function windowBay(k:Kit,x:number,w:number,top:number,sill:number){
  const {Z:z,H,architecture:a,detail:b}=k;
  a.box(x,(H+top)/2,z+.18,w,H-top,.36,pale);
  a.box(x,(sill-.12)/2,z+.18,w,sill+.12,.36,stone);
  b.box(x,sill,z+.063,w+.23,.11,.59,pale);
  const h=top-sill;
  b.frame(x,sill+h/2,z+.127,w-.082,h-.08,.082,.14,walnut);
  for(let i=-1;i<=1;i++)b.box(x+i*w/4,sill+h/2,z+.12,i?.033:.073,h,.11,walnut);
  for(let j=1;j<6;j++)b.box(x,sill+h*j/6,z+.115,w,j===4?.072:.034,.115,walnut);
  b.box(x,sill-.21,z+.60,w+.56,.26,.67,shade);
  for(let i=0;i<12;i++){
    const u=x+(i-5.5)*w/12;
    b.post(u,sill-.11,z+.81,.015,.78,iron,.015,5);
  }
  b.box(x,sill+.67,z+.81,w,.04,.075,iron);
  // The wide sky cards must sit behind the dance corridor's far wall.
  // Otherwise their inner edges appear in the open doorway in the mirror.
  k.sky.box(x,H*.5,z+(k.place==='dance'?3.08:2.7),w+3,H+1,.11,0x304569);
  for(let i=-1;i<=1;i++){
    const v=x+i*w*.42,roof=sill+.72+.54*cos(x*3+i);
    b.box(v,roof/2,z+2.35,w*.415,roof,.41,0x394251);
    b.box(v,roof,z+2.35,w*.411,.34,.47,iron,.37);
    b.box(v+.25,roof+.21,z+2.38,.117,.57,.13,shade);
  }
}

export function chandelier(k:Kit,x:number,z:number,drop:number,r:number,parts?:Batch[]){
  const [g,l]=parts??[k.metal,k.lit],y=k.H-drop,n=k.high?10:6;
  g.post(x,y,z,.03,drop,gold);g.post(x,k.H-.096,z,r*.35,.10,gold,r*.49);
  g.post(x,y-.15,z,r*.21,.29,gold,r*.08);
  g.egg(x,y-.23,z,.072,.134,.072,honey);
  for(const [rad,off] of [[.48,.87],[1,.26],[.66,.04]]){
    g.cord(t=>[x+r*rad*cos(tau*t),y+off*r,z+r*rad*sin(tau*t)],.029,gold,3*n);
  }
  for(let i=0;i<n;i++){
    const a=tau*i/n,dx=r*cos(a),dz=r*sin(a);
    const p=(f:number,j:number):Point=>[x+dx*f,y+r*j,z+dz*f];
    g.cord(t=>p(t*1.19,.049+.28*t-.22*sin(t*pi)),.021,gold,7);
    g.cord(t=>p(.12+.88*t,1.36-1.10*t-.14*sin(pi*t)),.013,honey,6,4);
    const [u,v,w]=p(1.19,.33);
    g.post(u,v-.02,w,.045,.07,gold,.087);
    l.egg(u,v+.135,w,.071,.109,.071,honey);
    if(k.high)for(let j=0;j<3;j++)g.egg(...p(1,.19-.1*j),.028,.063,.028,0xffecd1);
  }
}
