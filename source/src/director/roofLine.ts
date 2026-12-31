import * as T from 'three';
import {Shop,variation} from '../street/kit';
import {strip,roofs,pose,placeStrip,openingAt,type Strip} from './roofMotion';
import {RoofReflect,BreakFace} from './roofReflect';
import {RoofScatter} from './roofScatter';
import {frameJoint,framePose,tearStrength,tie,type FrameJoint} from './roofFrame';
import type {StreetReading} from './streetTime';
import type {Quality} from '../contracts';
import {clamp,ease} from './math';

const covers=['stage','hall'] as const;
// Split end grain and two lighter tool faces catch the light from below.
// Local X follows the grain. The irregular ends stay inside the span.
export function splitTimber(){
 const k=new Shop('low'),b=k.cut('split_oak');
 type V=[number,number,number];
 const edges=[[-.5,-.5],[.1,-.5],[.5,-.5],[.5,.5],[-.12,.5],[-.5,.5]];
 const point=(i:number,s:number):V=>{
  const [y,z]=edges[i];
  return [s*(.5-(i===1||i===4?.047:.018*variation(i*8+21*s))),y,z]
 };
 const faces=[0xa78f75,0xcdad8d,0x978371,0xf0d0a8,0xc5b3a3,0xb69a7e];
 for(let i=0;i<6;i++){
  const j=(i+1)%6;
  b.quad(point(i,-1),point(j,-1),point(j,1),point(i,1),faces[i]);
  for(const s of [-1,1]){
   const centre:V=[.44*s,0,0];
   b.triangle(centre,point(s<0?j:i,s),point(s<0?i:j,s),i%2?0xeac9a1:0xd19a61)
  }
 }
 const g=b.geometry();k.finish();return g
}

type Bar={inner:boolean;pose:T.Matrix4;tint:number;end:boolean;face:BreakFace};
type Frame={joint:FrameJoint;bars:Bar[]};
function members(joint:FrameJoint):Frame{
 const {step,rise,cut,fixed,seed}=joint,bars:Bar[]=[];
 const beam=(x:number,y:number,u:number,v:number,h:number,w:number,inner:boolean,tint:number,end=false,z=0)=>{
  const len=Math.hypot(u-x,v-y),ca=(u-x)/len,sa=(v-y)/len;
  const face=end?BreakFace.Fibre:fixed||Math.abs(x-u)<.001?BreakFace.Web:
   Math.abs(x-cut)<.001?BreakFace.Left:Math.abs(u-cut)<.001?BreakFace.Right:BreakFace.Web;
  bars.push({inner,tint,end,face,pose:new T.Matrix4().set(
   u-x,-sa*h,0,(u+x)/2,v-y,ca*h,0,(v+y)/2,0,0,w,z,0,0,0,1)})
 };
 const y0=rise*step/5;
 for(const inner of [false,true]){
  const x=inner?cut:0,y=inner?y0:0,u=inner?tie:cut,v=inner?rise:y0;
  beam(x,0,u,0,.424,.372,inner,0x9e7252);
  beam(x,y,u,v,.36,.345,inner,0xc59262);
  // Sharp webs only become exposed as the two ends pull apart.
  if(!fixed)for(let i=0;i<5;i++){
   const sign=inner?-1:1;
   const a=variation(682*seed+i*37+sign);
   const pin=i<3?0:y0,offset=(i%3-1)*.114,tip=sign*(.24+.72*a);
   const top=pin>0?tip*rise/tie:0;
   beam(cut-.14*sign,pin+offset,cut+tip,pin+offset+top+.35*(a-.5),.034+.048*a,.062,inner,0xe5b77c,true,(a-.5)*.28)
  }
 }
 for(let i=1;i<=5;i++){
  const x=tie*i/5,y=rise*i/5;
  beam(x,0,x,y,i===5?.295:.232,.23,i>step,0xa78464);
  if(i>1)beam(x-tie/5,0,x,y,.204,.184,i>step,0xbe9565);
  // Short bearing plates sit proud of the face.
  beam(x-.24,0,x+.08,0,.48,.419,i>step,0x64564a)
 }
 return {joint,bars}
}
type Panel=T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
function cladding(q:Quality){
 const k=new Shop(q),b=k.cut('slate','roof');
 b.box(0,-.037,0,1,.078,.998,0x483327);
 const n=k.high?13:8;
 for(let j=0;j<n;j++){
  const x=j/n-.5,x1=(j+1)/n-.5;
  const count=k.high?2:1;
  for(let i=0;i<count;i++){
   const shift=k.high?(j%2?.12:-.14):0;
   const a=i/count-.497+(i?shift:0),z=(i+1)/count-.503+(i+1<count?shift:0);
   const col=[0x4a535b,0x505761,0x555c66,0x555f67,0x475360][(i*5+j*7+j*j+i)%5];
   const h=.035+.007*variation(j*71+i);
   b.quad([x,h,a],[x,h,z],[x1,.011,z],[x1,.011,a],col);
   if(k.high)b.quad([x,.003,a],[x,.003,z],[x,h,z],[x,h,a],0x252c34)
  }
 }
 // Rafters below the slate bed remain visible in the opened section.
 b.box(0,-.152,.302,.999,.168,.096,0x785038);
 if(k.high)for(const x of [-.435,-.196,.072,.317])b.box(x,-.1,0,.029,.066,.999,0x9f7847);
 const g=b.geometry();k.finish();return g
}
function repeated(name:string,n:number,g:T.BufferGeometry,metal:number,rough:number,vertexColors=false):Panel{
 const a=new T.InstancedMesh(g,new T.MeshStandardMaterial({metalness:metal,roughness:rough,vertexColors,side:T.DoubleSide}),n);
 a.name=name;a.userData={evidence:'invented',basis:'Procedural roof failure, two independent support clocks'};
 a.frustumCulled=false;a.castShadow=a.receiveShadow=true;
 a.instanceMatrix.setUsage(T.DynamicDrawUsage);a.setColorAt(0,new T.Color(0xffffff));
 a.instanceColor!.setUsage(T.DynamicDrawUsage);
 return a
}
export class RoofLine{
 readonly root=new T.Group();
 private patches:Strip[]=[];
 private beams:Frame[]=[];
 private cover:Panel;
 private iron:Panel;
 private timber:Panel;
 private reflect:RoofReflect;
 private scatter:RoofScatter;
 private normal=pose();
 private mat=new T.Matrix4();
 private ink=new T.Color();
 private replacement:T.Object3D[]=[];
 constructor(quality:Quality,house:T.Group){
  this.root.name='roof_reconstruction';
  const n=quality==='high'?32:16;
  for(const cover of covers){
   for(const name of ['pitched_roof','sunken_laths','tied_trusses']){
    const o=house.getObjectByName(cover+'_'+name);
    if(!o)throw Error('Missing roof '+cover+' '+name);this.replacement.push(o)
   }
   for(const side of [-1,1]){
    for(let i=0;i<n;i++)for(let j=0;j<4;j++)this.patches.push(strip(cover,side,i,j,n));
    for(let i=0;i<9;i++)this.beams.push(members(frameJoint(cover,side,i)))
   }
  }
  this.cover=repeated('slates_and_rafters',this.patches.length,cladding(quality),.157,.636,true);
  this.iron=repeated('lead_ridge_caps',this.patches.length,new T.BoxGeometry(),.47,.42);
  this.timber=repeated('separate_truss_halves',this.beams.reduce((sum,b)=>sum+b.bars.length,0),splitTimber(),.023,.92,true);
  this.scatter=new RoofScatter(quality,this.timber.geometry);
  this.reflect=new RoofReflect(this.timber,this.cover);
  this.root.add(this.cover,this.iron,this.timber,this.scatter.boards,this.scatter.flakes)
 }
 private box(group:Panel,i:number,x:number,y:number,z:number,angle:number,twist:number,
             side:number,length:number,h:number,w:number){
  const co=Math.cos(angle),si=Math.sin(angle),c=Math.cos(twist),s=Math.sin(twist);
  this.mat.set(-side*length*co,side*h*c*si,-side*w*s*si,x,
                      length*si,h*c*co,-w*s*co,y,
                      0,-side*h*s,-side*w*c,z,0,0,0,1);
  group.setMatrixAt(i,this.mat);
  group.setColorAt(i,this.ink)
 }
 private heel=new T.Matrix4();
 private crown=new T.Matrix4();
 private truss(b:Frame,t:number,i:number,scar:number,light:number,strain:number){
  const {joint:j,bars}=b;
  framePose(j,t,false,this.heel,strain);framePose(j,t,true,this.crown,strain);
  const broken=tearStrength(j,t);
  const opening=j.cover==='hall'?openingAt(t,j.cover,j.z,j.side):0;
  for(const a of bars){
   if(a.end&&broken===0)continue;
   this.mat.multiplyMatrices(a.inner?this.crown:this.heel,a.pose);
   if(a.end){
    this.mat.elements[0]*=broken;this.mat.elements[1]*=broken;this.mat.elements[2]*=broken
   }
   const tone=1.15-(a.end?.36:.66)*scar+(j.seed-.5)*.27;
   this.ink.set(a.tint).multiplyScalar(tone);
   const hot=light*(.39+.63*j.lean)*(a.end?1.5:.6);
   this.ink.r+=hot*.56;this.ink.g+=hot*.136;this.ink.b+=hot*.034;
   this.reflect.set(this.reflect.members,i,opening*(j.fixed?.16:broken),a.face,j.seed);
   this.timber.setMatrixAt(i,this.mat);this.timber.setColorAt(i++,this.ink)
  }
  return i
 }
 apply(s:StreetReading){
  const {timber,cover,iron,normal:r}=this;
  // During hoisting keep the G8 assembly. Roof skins have not started
  // before all nine frames are on their bearings.
  this.root.visible=s.build>=.691;
  if(!this.root.visible)return;
  for(const o of this.replacement)o.visible=false;
  this.scatter.apply(s);
  this.reflect.begin(s);
  let panels=0,caps=0,bars=0;
  for(const b of this.beams){
   const j=b.joint,k=j.cover,t=s.release[k],hot=s.embers[k]*ease(.03,1.05,t-j.delay);
   bars=this.truss(b,t,bars,s.soot[k==='hall'?'roof':'stage'],hot,s.strain[k])
  }
  for(const p of this.patches){
   if(s.build<.691+p.bay*.009)continue;
   const time=s.release[p.cover];
   placeStrip(p,time,r,s.strain[p.cover]);
   const {side,length,depth,seed}=p;
   const ca=Math.cos(r.angle),sa=Math.sin(r.angle);
   const soot=s.soot[p.cover==='hall'?'roof':'stage'];
   // Exterior slate stays legible while the hot layer is trapped below.
   const stain=clamp((.24+.44*r.fracture)*soot+.24*r.fracture+.07*seed);
   const glow=(.59*s.heat[p.cover]+.41*s.embers[p.cover])*ease(.025,.31,time-p.delay+.22);
   const tint=1.15+.17*seed-stain;
   this.ink.setRGB(tint+glow*(1.57+seed),tint+.16*glow,tint);
   const open=p.cover==='hall'?r.fracture*openingAt(time,p.cover,p.z,side):0;
   this.reflect.set(this.reflect.sheets,panels,open,BreakFace.Slate,seed);
   this.box(cover,panels++,r.x,r.y,r.z,r.angle,r.twist,side,length,1,depth);
   if(p.ridge&&side===-1){
    const x=r.x-side*ca*length*.5+side*sa*.103,y=r.y+sa*length*.5+ca*.103;
    this.ink.set(0x54636e).multiplyScalar(.94-.77*stain);
    this.box(iron,caps++,x,y,r.z,r.angle*.28,r.twist,side,.418,.232,depth*.994)
   }
   if(Math.round((roofs[p.cover].start-p.z)/depth-.5)%4===0){
    this.ink.set(0x485a64).multiplyScalar(1-.85*stain);
    this.box(iron,caps++,r.x+side*sa*.053,r.y+ca*.053,r.z,r.angle,r.twist,side,length,.061,.074)
   }
  }
  cover.count=panels;iron.count=caps;timber.count=bars;
  this.reflect.end();
  for(const member of [cover,iron,timber]){
   member.instanceMatrix.needsUpdate=true;member.instanceColor!.needsUpdate=true
  }
 }
 dispose(){
  this.scatter.dispose();
  for(const group of [this.cover,this.timber,this.iron]){
   group.dispose();group.geometry.dispose();group.material.dispose()
  }
  this.root.clear()
 }
}
