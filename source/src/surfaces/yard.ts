import * as T from 'three';
import {bindScan} from './scans';
import {Assembly,identify,release} from '../finish/assembly';
import type {XYZ} from '../contracts';
import type {Shot} from '../director/camera';
import {ease} from '../director/math';

// Only the first street insert. The plan and the later fire inspection use
// the original survey camera. The feed advances 1.60 m along this dolly.
export function yardShot(d:number,mask:number):Shot{
 return {pos:[-10.6+.63*d,34.55-.43*d,5.85-d],look:[-.25,.75,-26.3],
  roll:0,mask,fov:51.5,exterior:true}
}

// Temporary work, not part of the thermal model. The street's floor is
// 0.032, with the stage at the rear (z=-57.60 .. -33). The foundation
// courses, carpenters' trestles and temporary lifting gear are conjecture.
export class Yard {
 readonly root=new T.Group();
 private layout=new T.Group();
 private inside=new T.Group();
 private supply=new T.Group();
 private decks:T.InstancedMesh[]=[];
 private rig=new T.Group();
 constructor(high:boolean){
  const rough=new T.MeshStandardMaterial({roughness:.88});
  const soil=new Assembly(),peg=new Assembly(),bed=new Assembly();
  const yard=new Assembly(),trades=new Assembly(),bank=new Assembly();
  const poles=new Assembly(),lines=new Assembly();
  const walnut=0x623e24,hemp=0xb48958,heart=0x935b33,pine=0xd89a5d,cut=0xeaba80;
  const earth=0x704d34,foot=0x39251b,white=0xe7d5b5,iron=0x372d22;
  const palette=[0xd6ad83,0xe2c49a,0xdeb993,0xb99a79,0xc4a279];
  let key=72337;
  const rand=()=>((key=Math.imul(1664525,key)+1013904223>>>0)/4294967296);
  const pick=()=>palette[Math.floor(rand()*palette.length)];
  const pi=Math.PI;
  this.root.name='carpenters_yard';this.root.visible=false;
  this.root.add(this.layout,this.inside,this.supply,this.rig);
  const flat=(dst:Assembly,a:XYZ,b:XYZ,w:number,h:number,c:number)=>{
   const dx=b[0]-a[0],dz=b[2]-a[2];
   dst.box((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,w,h,Math.hypot(dx,dz),c,0,Math.atan2(dx,dz))
  };
  // Ashlar beds rest in dark furrows with a narrow chalk reference.
  const footing=(a:XYZ,b:XYZ,w:number,step:number)=>{
   const [x,,z]=a,dx=b[0]-x,dz=b[2]-z,n=Math.max(1,Math.round(Math.hypot(dx,dz)/step));
   flat(soil,[x,.065,z],[b[0],.065,b[2]],w+.61,.05,foot);
   const pathPoint=(t:number,y:number):XYZ=>[x+dx*t,y,z+dz*t];
   for(let i=0;i<n;i++){
    if(rand()<.089)continue;
    const h=.24+.09*rand(),s=.014+.034*rand();
    flat(bed,pathPoint((i+s)/n,h),pathPoint((i+1-s)/n,h),w*.96,2*h-.08,pick())
   }
   peg.link(pathPoint(0,.86),pathPoint(1,.86),.061,.061,white);
   for(const at of [a,b])peg.box(at[0],.559,at[2],.131,1.04,.131,heart)
  };
  // The first row and the rear gallery spring from the same horseshoe.
  // Radial boards locate the later columns and expose the future void.
  const curve=(i:number,r:number,y:number):XYZ=>{
   const u=i*.5*pi/10;return [r*Math.sin(u),y,-22.39+r*.935*Math.cos(u)]
  };
  for(let i=-10;i<10;i++){
   const a=curve(i,10.72,0),b=curve(i+1,10.72,0);
   footing(a,b,.68,1.82);
   soil.link(curve(i,7.97,.075),curve(i+1,7.97,.075),.128,.128,white);
   bed.link(curve(i,8.14,.17),curve(i,10.44,.17),.208,.208,walnut)
  }
  for(const s of [-1,1]){
   footing([s*10.72,0,-22.39],[s*9.71,0,-32.9],.68,1.42);
   footing([s*14.24,0,-6.6],[s*14.24,0,-57.28],.72,1.28);
   for(let i=0;i<6;i++){
    const z=-35.73-i*3.77;
    soil.box(s*6.84,.06,z,12.91,.055,.74,earth);
    for(let j=0;j<4;j++){
     const x=s*(1.48+j*3.51);
     bed.box(x,.22,z,.96,.42,.81,pick());
     peg.box(x,.78,z,.31,.83,.32,heart);
     peg.box(x,1.21,z,.312,.042,.321,cut)
    }
    if(i<5)for(const x of [s*3.82,s*10.96])peg.box(x,.61,z-1.8,.17,1.17,.17,heart)
   }
   for(const z of [-6.75,-33,-57.27]){
    footing([0,0,z],[s*14.24,0,z],.72,1.24);
   }
   for(let i=0;i<10;i++)peg.box(3*s,.09,-7.74-i*2.14,.136,.085,1.47,white)
  }
  bed.box(0,.122,-31.67,18.9,.144,.49,heart);
  bed.box(0,.21,-31.67,18.86,.035,.124,white);
  // Rip marks in the soil, offcuts, stone tailings and uneven cart tracks.
  for(let i=0;i<(high?390:146);i++){
   const x=rand()*29-14.5,z=-1.5-rand()*58;
   const l=.16+rand()**3*2.64;
   soil.box(x,.039+rand()*.018,z,.08+rand()*.28,.023,l,rand()<.6?0x69472e:0x7e5638,0,(rand()-.5)*.16)
  }
  for(const s of [-1,1])for(const x of [1.14,1.41,11.31,11.61]){
   for(let i=0;i<10;i++){
    const z=-3.42-2.937*i;
    soil.box(s*x,.081,z,.112,.016,2.37+rand()*.68,earth,0,rand()*.043)
   }
  }
  // A stack stands clear of either working gangway. Bearers and paired
  // chocks leave a gap beneath for lifting. Long members run with the lot.
  const stack=(a:Assembly,x:number,z:number,l:number,y:number,layers:number,wide=5)=>{
   a.box(x,y+.015,z,wide*.341+.34,.035,l+.32,foot);
   for(const dir of [-1,1])a.box(x,y+.113,z+dir*l*.37,wide*.34+.3,.211,.27,walnut);
   for(let j=0;j<layers;j++)for(let i=0;i<wide;i++){
    const xx=x+(i-(wide-1)*.5)*.341;
    const len=l*(.966+rand()*.054),zz=z+(rand()-.5)*.32;
    const yy=y+.355+j*.279;
    a.box(xx,yy,zz,.321,.258,len,rand()<.56?heart:0xb17b45);
    a.box(xx,yy,zz+.5*len,.311,.245,.013,cut)
   }
  };
  for(const s of [-1,1]){
   stack(yard,s*18.54,-10.65,12,.043,6);
   stack(yard,s*21.86,-15.9,8.1,.052,3,6);
   stack(yard,s*19.13,-41.65,16,.043,5,7);
   stack(bed,s*8.76,-9.02,3.6,.048,3,6);
   stack(bed,s*5.78,-21.68,6.54,.058,3,4);
   for(let j=0;j<3;j++)for(let i=0;i<15;i++){
    const x=s*(17.72+(i%3)*1.33),z=-20.17-Math.floor(i/3)*1.06;
    if(rand()<j*.24)continue;
    yard.box(x,.31+j*.54,z,1.28,.52,.98,pick(),0,(rand()-.5)*.05)
   }
   for(let i=0;i<58;i++){
    const x=s*(17.2+rand()*5.46),z=-25.76-rand()*4.8;
    const k=.15+rand()*.48;
    yard.box(x,.055+k*.43,z,k,k*.69,k*1.53,pick(),rand()*.36,rand()*pi,rand()*.6)
   }
  }
  // Pair of temporary sheer legs, lashings and suspended baulk. The legs
  // carry their own raking stays. No machine or foundation in the fire run.
  const crane=(A:Assembly,x:number,z:number,h:number,side:number)=>{
   const head:XYZ=[x+side*1.41,h,z];
   for(const d of [-1,1]){
    A.link([x,.095,z+d*2.3],head,.32,.32,heart);
    A.link([x+side*.42,.3*h,z+d*1.64],[x,.11,z+d*4.33],.173,.163,walnut);
    A.link(head,[x-side*3.91,.1,z+d*3.36],.054,.054,hemp)
   }
   A.box(x+side*1.26,h*.902,z,.52,.23,.99,iron);
   A.box(x+side*1.41,h-.53,z,.51,.5,.53,pine);
   A.box(x+side*1.41,h*.51,z,.077,h*.82,.071,hemp);
   A.box(x+side*1.41,h*.217,z,.38,.36,.42,walnut);
   A.box(x+side*1.41,h*.094,z,.38,.358,5.87,heart);
   for(const d of [-1,1])A.link([x+side*1.41,h*.104,z+d*1.69],[x+side*1.41,h*.213,z],.074,.074,hemp)
  };
  crane(bed,-5.7,-39.26,9.5,1);crane(bed,4.82,-14.47,7.51,-1);
  crane(yard,-19.5,-31.82,12,1);crane(yard,19.5,-50.69,10,-1);
  // The same setting-out marks become the edge of the boxes in the next
  // aerial insert. Galleries grow in lifts, following the outside walls.
  const post=(i:number,top:number):XYZ=>curve(i,10.15,top);
  for(let i=-10;i<10;i++){
   const p0=post(i,.486),p1=post(i+1,.486);
   poles.link(p0,post(i,18.12),.31,.29,walnut);
   for(let j=0;j<4;j++){
    const y=3.86+j*3.87;
    const a=post(i,y),b=post(i+1,y);
    bank.link(a,b,.37,.29,heart);
    bank.link(a,curve(i,12.86,y),.194,.216,walnut);
    bank.link(post(i,y-1.61),curve(i,11.95,y),.19,.18,pine);
    bank.link(post(i,y+.96),post(i+1,y+.96),.086,.093,pine);
    for(let k=0;k<(high?6:3);k++){
     const r=10.47+(high?.36:.72)*k;
     flat(bank,curve(i,r,y+.21),curve(i+1,r,y+.21),high?.32:.676,.119,k%2?0xbc8150:0x956239)
    }
   }
   poles.link(p0,p1,.25,.25,heart)
  }
  poles.link(post(10,.486),post(10,18.12),.31,.29,walnut);
  // Floor sleepers and trap frame in the stage house.
  for(let i=0;i<44;i++){
   const z=-33.92-.517*i;
   trades.box(0,.681,z,25.98,.233,.29,i%3?heart:pine);
   if(i<21)for(const side of [-1,1])trades.box(side*7.87,.85,z,10.08,.106,.456,pine)
  }
  for(const side of [-1,1]){
   stack(trades,side*5.71,-21.32,7,.498,3);
   for(const x of [3.17,7.706]){
    const bankX=side*x;
    for(const z of [-51.21,-42.6,-35.36]){
     poles.box(bankX,10.65,z,.186,20.31,.229,walnut);
     poles.link([bankX,.68,z-2.47],[bankX,5.07,z],.153,.159,heart)
    }
    for(let j=0;j<4;j++)lines.box(bankX,4.6+j*4.67,-43.32,.35,.233,19.95,pine)
   }
   if(side>0)for(let j=0;j<8;j++){
    const y=1.14+2.55*j;
    lines.box(0,y,-47.6,18.62,.155,.213,heart)
   }
  }
  for(let j=0;j<8;j++){
   const x=8.92-2.45*j;
   lines.box(x,10.05,-47.6,.143,18.92,.198,walnut);
   lines.link([x,1.51,-47.59],[x+1.45,8.13,-47.59],.143,.154,pine)
  }
  for(const s of [-1,1]){
   const row=s*9.53;
   for(const z of [-31.74,-29.59,-27.48,-25.36,-23.15]){
    poles.box(row,9.35,z,.32,17.72,.32,heart);
    for(let j=0;j<4;j++)bank.box(row,3.85+3.87*j,z,.34,.32,2.24,pine)
   }
   crane(trades,s*1.94,-36.21,11.97,s)
  }
  // Travelling beam above the temporary stage. Suspended rather than
  // balanced on the cutaway skin; the posts are outside the truss line.
  for(const s of [-1,1]){
   for(const d of [-1,1])lines.link([s*10.68,.64,-30.14+d*2.96],[s*10.68,27.77,-30.14],.251,.272,heart);
   lines.link([s*10.68,21.63,-30.14],[s*6.08,27.23,-30.14],.203,.22,pine);
   lines.link([s*10.68,27.4,-30.14],[s*10.68,.59,-19.33],.067,.069,hemp);
   lines.box(s*10.68,26.8,-30.14,.46,.47,.58,iron)
  }
  lines.box(0,27.26,-30.14,22.2,.41,.332,heart);
  for(const s of [-1,1]){
   lines.box(s*5.6,27.04,-30.14,.67,.83,.552,iron);
   lines.box(s*5.6,23.82,-30.14,.072,6.05,.072,hemp)
  }
  lines.box(0,20.94,-30.14,18.24,.38,.372,pine);
  const batch=(group:T.Group,arr:Assembly,name:string)=>{
   const part=arr.build('yard_'+name,rough);group.add(part);return part
  };
  // Keep the mineral scan below the exposed setting out lines. The
  // existing unbuilt_site disappears with this first course.
  const dirt=new T.MeshStandardMaterial({roughness:.98,color:0xf9f3e9});
  dirt.map=bindScan(dirt,'yardClay').value;
  const base=new T.PlaneGeometry(29.9,60),uv=base.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*2.95,uv.getY(i)*6.02);
  const clay=new T.Mesh(base,dirt);clay.name='yard_excavated_clay';
  clay.rotation.x=-Math.PI/2;clay.position.set(0,.052,-31);
  clay.receiveShadow=true;this.layout.add(clay);
  batch(this.layout,soil,'furrows');batch(this.layout,bed,'courses');batch(this.layout,peg,'set_out');
  batch(this.supply,yard,'stock');batch(this.inside,trades,'deck');
  this.decks.push(batch(this.inside,poles,'standards'),batch(this.inside,bank,'ramp'));
  batch(this.rig,lines,'temporary_hoist');
  identify(this.root,'Conjectural 1821 builder’s yard. The apron, hall and stage follow the street model.')
 }
 apply(t:number,progress:number){
  this.root.visible=t>=25.06&&t<26.13||t>=32.46&&t<36.93;
  if(!this.root.visible)return;
  this.layout.visible=progress<.081;
  this.inside.visible=progress>.29&&progress<.813;
  this.supply.visible=progress<.897;
  this.rig.visible=progress>.395&&progress<.683;
  const y=.66+.34*ease(.426,.602,progress);
  for(const d of this.decks){d.scale.y=y;d.position.y=.48*(1-y)}
 }
 dispose(){release(this.root)}
}
