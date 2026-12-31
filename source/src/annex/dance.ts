import * as T from 'three';
import {register} from './register';
import {type Kit,type Point,tag,gold,oak,iron,green,shade,pale,stone,walnut,noise,sin,cos,tau} from './kit';
import {windowBay,portal,chandelier} from './common';

function barre(k:Kit){
  const {X,Z,slope,detail:b,metal:g}=k;
  const height=(z:number)=>1.04+z*slope;
  for(const s of [-1,1]){
    const x=s*(X-.274);
    b.rod([x,height(-3.4),-3.4],[x,height(3.42),3.42],.042,oak);
    b.rod([x,height(3.42),3.42],[s*1.28,height(3.42),3.42],.042,oak);
    b.rod([x,height(-3.4),-3.4],[s*3.91,height(-3.4),-3.4],.042,oak);
    for(const z of [-3.4,3.42])b.egg(x,height(z),z,.059,.059,.059,gold);
    for(let i=-3;i<=3;i++){
      const z=i*1.09,y=height(z);
      g.rod([x,y-.042,z],[x+s*.244,y-.231,z],.021,iron);
      g.rod([x,y-.042,z],[x+s*.244,y-.042,z],.021,iron);
      g.box(x+s*.212,y-.144,z,.034,.31,.072,gold);
      g.rod([x+s*.212,y-.147,z-.032],[x+s*.212,y-.147,z+.032],.025,iron);
      g.rod([x,y,z-.028],[x,y,z+.028],.051,gold);
    }
    for(const dx of [1.48,3.2,4.46]){
      g.rod([s*dx,height(3.42)-.037,3.42],[s*dx,height(3.42)-.22,Z],.024,iron);
      g.rod([s*dx,height(3.42)-.038,3.42],[s*dx,height(3.42)-.038,Z],.019,gold);
    }
  }
}

function musicStand(k:Kit){
  const b=k.detail,g=k.metal,x=-3.46,z=-1.53,y=z*k.slope;
  for(let j=0;j<3;j++){
    const dx=.32*cos(tau*j/3),dz=.32*sin(tau*j/3);
    b.cord(t=>[x+dx*t,y+.251-.224*t+k.slope*dz*t+.025*sin(t*tau),z+dz*t],
      .021,iron,12,k.high?8:5);
    b.cord(t=>[x+dx*.66*t,y+.162-.093*t+k.slope*dz*t*.66-.043*sin(t*3.1416),z+dz*t*.66],
      .009,iron,8,4);
    g.post(x+dx,y+.008+k.slope*dz,z+dz,.035,.033,gold,.028,8);
  }
  b.post(x,y+.141,z,.035,.692,walnut,.027);
  b.post(x,y+.816,z,.021,.254,iron);
  for(const [h,r,d] of [[.141,.042,.028],[.266,.048,.021],[.322,.036,.008],[.761,.034,.011],
    [.784,.038,.008],[.812,.042,.051],[.865,.037,.012],[1.02,.033,.028]]){
    g.post(x,y+h,z,r,d,gold,r*.94,12);
  }
  g.rod([x,y+.843,z],[x+.094,y+.843,z],.01,iron);
  g.egg(x+.093,y+.843,z,.014,.033,.011,gold,.45);
  b.rod([x-.194,1.171,z-.041],[x+.194,1.171,z-.041],.016,iron);
  b.rod([x-.174,1.171,z-.041],[x,y+.973,z],.012,iron);
  b.rod([x+.174,1.171,z-.041],[x,y+.973,z],.012,iron);
  b.box(x,1.185,z,.614,.401,.041,walnut,-.39);
  b.box(x,1.017,z+.109,.686,.042,.127,oak,-.39);
  b.box(x,1.021,z+.163,.681,.015,.018,walnut,-.39);
  g.box(x,1.032,z+.161,.683,.003,.012,gold,-.39);
  register(k,x,z);
  // Invented shallow tray of crushed resin. It stays inside the tripod
  // clearance and follows the same pitch as the floorboards.
  const rx=x-.31,rz=z+.355,pitch=-Math.atan(k.slope);
  b.box(rx,rz*k.slope+.007,rz,.252,.014,.179,walnut,pitch);
  b.box(rx,rz*k.slope+.017,rz,.221,.012,.153,0xddbb7c,pitch);
  for(const s of [-1,1]){
    b.box(rx+s*.12,rz*k.slope+.022,rz,.013,.043,.173,oak,pitch);
    const u=rz+s*.083;
    b.box(rx,u*k.slope+.019,u,.247,.038,.013,oak,pitch);
  }
  for(let i=0;i<43;i++){
    const loose=i>=29;
    const u=rx+(loose?.17+.11*noise(i+500):(noise(117+i)-.5)*.194);
    const v=rz+(noise(309+i)-.5)*(loose?.227:.127);
    const r=(.002+.016*noise(727+i))*(loose?.231:1);
    b.post(u,v*k.slope+(loose?.0008:.022),v,r,1.12*r,[0xd8aa61,0xe7bf73,0xb87233][i%3],r*.52,5);
  }
  const v=1.84;
  for(const i of [-1,1])for(const j of [-1,1]){
    const foot=v+j*.67;
    b.post(-4.21+.204*i,k.slope*foot,foot,.034,.45,walnut,.051);
  }
  b.box(-4.21,.492,v,.55,.096,1.576,oak,-Math.atan(k.slope));
  const wrap=k.batch('practice_shawl','velvet','Folded wrap on a bench, invented');
  wrap.grid(16,16,(u,v)=>{
    const z=1.31+.671*u,x=-4.46+.57*Math.min(1,1.63*v);
    wrap.vertex([x+.014*sin(u*27),.53+k.slope*z+.039*cos(u*26)-.83*Math.max(0,v-.6),z],
      u>.9?0xf2c681:0x275772);
  });
}

function glass(k:Kit){
  const {X,Z,H}=k,y=-Z*k.slope,top=3.63,w=3.81,z=-Z;
  const rim=k.batch('mirror_aperture','plaster','Lasalle p. 241, floor-height mirror. Framing inferred');
  // The opaque jambs and header crop the virtual room in depth. The floor
  // meets the glass at the exact plane of symmetry. No render target.
  for(const s of [-1,1]){
    rim.box(s*(X+w)/2,H/2-.08,z-.154,X-w,H+.16,.308,green);
    rim.box(s*(w+.104),(top+y)/2,z+.063,.208,top-y,.141,walnut);
    for(const off of [.018,.183])rim.box(s*(w+off),(top+y)/2,z+.146,.031,top-y,.043,gold);
  }
  rim.box(0,(H+top)/2,z-.154,w*2,H-top,.308,stone);
  rim.box(0,top+.083,z+.068,2*w+.544,.166,.181,walnut);
  rim.box(0,top+.014,z+.172,2*w+.467,.024,.052,gold);
  rim.box(0,top+.202,z+.061,2*w+.69,.077,.27,stone);
  const face=k.batch('silver','silver','Composite mirror plates, patina inferred');
  face.quad([-w,y,z],[w,y,z],[w,top,z],[-w,top,z],0x8db6bd);
  for(let i=-1;i<=1;i++)rim.box(i*w*.5,(top+y)/2,z+.008,.011,top-y,.014,shade);
  const chips=[0,1,2].map(j=>k.batch('lost_silver_'+j,'chips','Fractured silvering exposing the backing'));
  // Convex glass cells clipped by the bisectors of irregularly spaced
  // seeds. The same crack is shared by both neighbours. Under the holes
  // the timber laths continue horizontally across cell boundaries.
  const sites=Array.from({length:112},(_,i)=>[w*(2*noise(5+i)-1),y+(top-y)*noise(451+i)]);
  for(const [j,[u,v]] of sites.entries()){
    let poly:Point[]=[[-w,y,z+.022],[w,y,z+.022],[w,top,z+.022],[-w,top,z+.022]];
    for(const [x0,y0] of sites){
      const distance=(p:Point)=>(p[0]-(u+x0)/2)*(x0-u)+(p[1]-(v+y0)/2)*(y0-v);
      const next:Point[]=[];
      for(let i=0;i<poly.length;i++){
        const a=poly[i],b=poly[(i+1)%poly.length],da=distance(a),db=distance(b);
        if(da<=0)next.push(a);
        if((da<=0)!==(db<=0)){
          const t=da/(da-db);
          next.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]]);
        }
      }
      poly=next;
    }
    const reach=1/(1+.49*((u-2.61)**2+(v-2.51)**2))+.63/(1+(u+2.83)**2+(v-2.7)**2);
    const rank=reach+.48*noise(j*23)+.175*v;
    if(rank<.58)continue;
    const part=chips[rank>1.35?0:rank>1.06?1:2];
    const base=part.xyz.length/3;
    if(rank>.91){
      for(const p of poly)part.vertex(p,0x65503c);
      for(let i=1;i+1<poly.length;i++)part.idx.push(base,base+i,base+i+1);
    }
    for(let i=0;i<poly.length;i++){
      const p=poly[i],q=poly[(i+1)%poly.length];
      if(rank>.91||i%3!==1)part.rod(p,q,.005,0xbfcbd2,.0015,4);
    }
  }
  const shards=k.batch('mirror_shards','chips','Scattered glass at the foot of the mirror');
  for(let i=0;i<95;i++){
    const u=7.3*noise(i)-3.65,v=z+.14+noise(i+54)*.81;
    const point=(x:number,z:number):Point=>[x,z*k.slope+.013,z];
    shards.quad(point(u,v),point(u+.09,v+.031),point(u+.074,v+.116*noise(i)),point(u-.02,v+.087),
      i%3?0x89a4ac:0xecdfbb);
  }
  for(const b of [rim,face,...chips,shards]){
    const o=k.pivot(b);k.root.add(o);
    if(b===face)o.renderOrder=2;
    if(b===shards||chips.includes(b)){
      const min=b===shards?.36:.29+chips.indexOf(b)*.25;
      k.steps.push(s=>{o.visible=s.collapse>=min});
    }
  }
}

export function dance(k:Kit){
  const {X,Z,H,architecture:a,detail:b,metal:g}=k;
  a.box(0,H+.104,0,2*X,.208,2*Z,pale);
  for(const s of [-1,1]){
    windowBay(k,s*3.15,2.11,3.36,1.31);
    for(const [lo,hi] of [[1.04,2.095],[4.205,X]])a.box(s*(lo+hi)/2,H/2,Z+.18,hi-lo,H,.36,stone);
    for(let i=0;i<7;i++){
      const z=(i-3)*1.082;
      b.box(s*(X-.017),.53,z,.063,1.34,1.071,green);
      b.box(s*(X-.018),2.56,z,.066,2.63,1.075,0xe9dfc7);
      for(const dz of [-.449,.449])b.box(s*(X-.069),2.52,z+dz,.042,2.18,.013,stone);
      for(const y of [1.43,3.61])b.box(s*(X-.069),y,z,.042,.015,.904,stone);
    }
    g.box(s*(X-.064),1.218,0,.082,.053,2*Z,gold);
    b.box(s*(X-.068),.091,0,.105,.183,2*Z,walnut,-Math.atan(k.slope));
    for(const v of [-2.12,1.92]){
      g.box(s*(X-.184),2.43,v,.37,.047,.072,gold);
      g.post(s*(X-.35),2.411,v,.089,.066,oak);
      k.lit.egg(s*(X-.35),2.62,v,.106,.167,.106,pale);
    }
    b.box(s*2.39,H-.067,0,.16,.134,Z*2,stone);
  }
  portal(k,0,1,2.08,2.91);
  const y=k.slope*Z;
  b.box(0,y-.08,Z+1.4,3.41,.16,2.8,shade);
  b.box(0,1.87,Z+2.83,3.41,3.74,.14,green);
  b.frame(0,1.64,Z+2.72,2.45,2.84,.095,.091,stone);
  for(const s of [-1,1])b.box(1.58*s,1.764,Z+1.4,.223,3.54,2.81,shade);
  chandelier(k,0,.26,1.16,.412);
  barre(k);musicStand(k);glass(k);
  k.views=[
    {pos:[3.50,1.61,2.97],look:[-.95,1.50,-2.14],fov:64},
    {pos:[2.57,1.34,-1.89],look:[-2.89,1.41,-3.77],fov:53},
    {pos:[0,1.59,3.62],look:[.12,1.72,-3.79],fov:60}
  ];
}

export function reflect(k:Kit){
  const virtual=new T.Group();
  virtual.name='virtual_room';tag(virtual,'Geometric image across the plane z = -3.8');
  virtual.position.z=-2*k.Z;virtual.scale.z=-1;k.root.add(virtual);
  for(const source of k.main.children){
    const copy=source.clone(false);copy.name='image_'+source.name;
    copy.userData={basis:'Reflected '+source.name,evidence:'invented'};
    virtual.add(copy);
    k.steps.push(()=>{
      copy.visible=source.visible;copy.position.copy(source.position);
      copy.quaternion.copy(source.quaternion);copy.scale.copy(source.scale);
    });
  }
}
