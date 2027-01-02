import * as T from 'three';
import {SITE,type View} from '../contracts';
import {debrisSupportHeight,GRAVITY_MPS2 as gravity,LAMP_FREEFALL_SEC} from '../kinetics';
import {variation} from '../street/kit';
import {ease} from './math';
import {GlassDrop} from './glassDrop';
import {GlassBed} from './glassBed';

// A local, invented impact response. The same intact fitting is restored
// before a reverse seek and in the suspended opening. Times in seconds
// after first contact, in the experiment's clock or the slowed story shot.
export function contactTime(view:View,experiment:number|null){
 if(experiment!==null)return experiment;
 if(view.fall.lamp<1||view.time<8)return -1;
 if(view.era==='ruin')return 4;
 return (view.time-125.7)*LAMP_FREEFALL_SEC/2.45
}

const sectors=[-2.18,1.04];
function crack(x:number,z:number){
 const a=Math.atan2(x,z);
 return Math.abs(a-sectors[0])<.346?0:Math.abs(a-sectors[1])<.296?1:-1
}
function crumple(p:T.Vector3){
 const r=Math.hypot(p.x,p.z),h=p.y,a=Math.atan2(p.x,p.z);
 const low=ease(2.87,1.02,h);
 const dent=ease(.29,.98,Math.cos(a+.76))*low*ease(.28,1.75,r);
 const fold=1-.32*dent+.032*Math.sin(4*a)*low;
 p.x=p.x*fold-.095*low;
 p.z=p.z*(fold+.067*low);
 p.y=h*.83-.38*dent+.088*low*Math.sin(3*a)*Math.min(1,r);
 return p
}
const unit=new T.Vector3(1,1,1);
export const CROWN_SETTLED=1.6;
export const CROWN_HEIGHT=3.15; // theatre/geometry.ts, crownLocalY
/** One local transform for the bent brass and its five cable sockets.
 * It is sampled in absolute time, including the brief compression stroke. */
export class CrownPose{
 readonly tilt=new T.Matrix4();
 private m=new T.Matrix4();
 crush=0;
 rock=0;
 at(seconds:number){
  const t=Math.min(CROWN_SETTLED,Math.max(0,seconds));
  this.crush=1-(1-Math.min(1,t/.153))**2;
  const rock=this.rock=Math.sin(13.2*t)*Math.exp(-3.7*t)*(1-ease(.92,CROWN_SETTLED,t));
  const lean=ease(0,.36,t)+.43*rock;
  this.tilt.makeRotationZ(.189*lean).multiply(this.m.makeRotationX(-.079*lean));
  this.tilt.setPosition(-.158*lean,.094*Math.abs(rock),.092*lean);
  return this
 }
 socket(target:T.Vector3,x:number,z:number){
  // Above y=2.87 the radial dent in crumple() is zero.
  const top=CROWN_HEIGHT;
  return target.set(x,top+(top*.83-top)*this.crush,z).applyMatrix4(this.tilt)
 }
}
const floor=(x:number,z:number)=>debrisSupportHeight(x,SITE.lamp[2]+z,'roof')-SITE.lampStopBottom;
type Pendant={target:T.Vector3;loose:boolean;axis:T.Vector3;turn:number;size:T.Vector3;drop?:GlassDrop};
const lampOrigin=new T.Vector3(SITE.lamp[0],SITE.lampStopBottom,SITE.lamp[2]);
const absolute=new T.Vector3();
type GlassSet={mesh:T.InstancedMesh;items:Pendant[];source:Float32Array;fallen:Float32Array};

// The brass is a non-indexed Float32 triangle list. All three vertices
// have one face normal. Preserve Three's intermediate Float32 rounding
// before normalization, including the zero normal on degenerate triangles.
function faceNormals(p:Float32Array,n:Float32Array){
 for(let i=0;i<p.length;i+=9){
  const cx=p[i+6]-p[i+3],cy=p[i+7]-p[i+4],cz=p[i+8]-p[i+5];
  const ax=p[i]-p[i+3],ay=p[i+1]-p[i+4],az=p[i+2]-p[i+5];
  const x=Math.fround(cy*az-cz*ay),y=Math.fround(cz*ax-cx*az),z=Math.fround(cx*ay-cy*ax);
  const scale=1/(Math.sqrt(x*x+y*y+z*z)||1);
  n[i]=n[i+3]=n[i+6]=x*scale;
  n[i+1]=n[i+4]=n[i+7]=y*scale;
  n[i+2]=n[i+5]=n[i+8]=z*scale
 }
}

/** Split the outer hoop at two scored joints. Every vertex of each freed
 * length shares a rigid transform. The rest remains on the bent stem. */
export class LampWreck{
 private body:T.Object3D;
 private frame:T.Mesh;
 private original:T.BufferGeometry;
 private folded:T.BufferGeometry;
 private start:T.BufferAttribute;
 private end:Float32Array;
 private sectors=sectors.map(angle=>({
  pivot:new T.Vector3(Math.sin(angle)*1.92,1.27,Math.cos(angle)*1.92),
  vertices:[] as number[],axis:new T.Vector3(Math.cos(angle),0,-Math.sin(angle)),
  matrix:new T.Matrix4(),center:new T.Vector3(),q:new T.Quaternion()
 }));
 private glass:GlassSet[]=[];
 private scattering:T.InstancedMesh;
 private field:GlassDrop[]=[];
 private supports:GlassDrop[]=[];
 private measured=[false,false];
 private queued=[false,false];
 private beds:(GlassBed|undefined)[]=[];
 private next=[0,0];
 private cancelWarm?:()=>void;
 private hall=-1;
 private last=-1;
 private foldedTime=-1;
 private m=new T.Matrix4();
 private p=new T.Vector3();
 private q=new T.Quaternion();
 private rotation=new T.Quaternion();
 private pose=new CrownPose();
 constructor(private theatre:T.Group){
  this.scattering=theatre.getObjectByName('lamp_scattered_crystals') as T.InstancedMesh;
  this.body=theatre.getObjectByName('lamp_body')!;
  this.frame=this.body.getObjectByName('lamp_brass_frame') as T.Mesh;
  this.original=this.frame.geometry;
  this.folded=this.original.clone();
  this.start=this.original.getAttribute('position') as T.BufferAttribute;
  // Keep the flat engraving registered to its hoop after impact. This
  // attribute points to the existing immutable buffer on both versions.
  this.original.setAttribute('lampRest',this.start);
  this.folded.setAttribute('lampRest',this.start);
  const a=this.start;
  this.end=new Float32Array(a.count*3);
  // The lamp generator emits non-indexed triangles. Never split across
  // individual vertices of one triangle, even on the coarse ring.
  for(let i=0;i<a.count;i+=3){
   const x=(a.getX(i)+a.getX(i+1)+a.getX(i+2))/3;
   const z=(a.getZ(i)+a.getZ(i+1)+a.getZ(i+2))/3;
   const y=(a.getY(i)+a.getY(i+1)+a.getY(i+2))/3;
   const group=crack(x,z);
   if(group>=0&&Math.hypot(x,z)>1.77&&y<1.53)this.sectors[group].vertices.push(i,i+1,i+2);
   for(let j=i;j<i+3;j++)crumple(this.p.fromBufferAttribute(a,j)).toArray(this.end,3*j)
  }
  this.folded.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),4.3);
  // Defer the mass profiles and support search until the first impact.
 }
 private prepareGlass(){
  for(const key of ['lamp_crystal_prisms','lamp_gas_globes']){
   const mesh=this.body.getObjectByName(key) as T.InstancedMesh;
   const items:Pendant[]=[];
   // Both poses use the same precision as the live instance attribute.
   // One contiguous copy restores all the pendants when switching sides.
   const source=new Float32Array(mesh.instanceMatrix.array);
   const fallen=new Float32Array(source.length);
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,this.m);
    const start=this.p.setFromMatrixPosition(this.m);
    const {x,y,z}=start,r=Math.hypot(x,z),u=variation(i*7.34+21.3),v=variation(i*76.2+42.4);
    const loose=crack(x,z)>=0&&y<2.52||y<.64||u<(y<1.5?.46:.23);
    const axis=new T.Vector3(.1+u,v-.5,.47-v).normalize();
    const size=new T.Vector3().setFromMatrixScale(this.m);
    const item:Pendant={target:crumple(start.clone()),loose,axis,turn:.52*(v-.5),size};
    if(loose){
     const az=Math.atan2(x,z)+.59*(v-.5),reach=r+.19+1.25*u;
     item.drop=new GlassDrop(mesh.geometry,size,start.add(lampOrigin),
      lampOrigin.x+reach*Math.sin(az),lampOrigin.z+reach*Math.cos(az),
      axis,1.37+3*Math.PI*u,.22+.91*v,az+v*5.31);
     this.supports.push(item.drop)
    }
    items.push(item)
   }
   this.glass.push({mesh,items,source,fallen})
  }
  // The secondary fragments used to be a complete static carpet placed
  // on a single horizontal plane. Launch them from the breaking hoops.
  const scatter=this.scattering;
  for(let i=0;i<scatter.count;i++){
   scatter.getMatrixAt(i,this.m);
   const target=this.p.setFromMatrixPosition(this.m);
   const size=new T.Vector3().setFromMatrixScale(this.m);
   const u=variation(85.3*i+11.7),v=variation(23.1*i+64.1);
   const angle=Math.atan2(target.x,target.z-lampOrigin.z);
   const r=.26+1.36*v;
   const source=new T.Vector3(r*Math.sin(angle),.19+r*.62,r*Math.cos(angle)).add(lampOrigin);
   const axis=new T.Vector3(u-.5,.17-v,.68).normalize();
   const piece=new GlassDrop(scatter.geometry,size,source,target.x,target.z,axis,
    (.5+u)*5.8,.51+v*1.41,angle+u*5.9,.012+.096*u,true);
   this.field.push(piece);this.supports.push(piece)
  }
 }
 apply(view:View,experiment:number|null){
  const seconds=contactTime(view,experiment);
  const t=seconds<=0?-1:Math.min(CROWN_SETTLED,seconds);
  const hall=view.era==='ruin'?1:view.fall.hall;
  this.scattering.visible=t>0;
  const changed=t>0&&this.hall!==hall;
  if(t===this.last&&!changed)return;
  this.last=t;
  if(t<0&&!this.glass.length)return;
  if(changed){
   if(!this.glass.length)this.prepareGlass();
   if(hall<1)this.measure(0);
   if(hall>0)this.measure(1);
   const furnished=hall>0&&hall<1&&(this.theatre.getObjectByName('debret_parterre')||
    this.theatre.parent?.children.some(o=>o.name==='debret_parterre'));
   const total=furnished?this.supports.length:0;
   for(let i=0;i<this.supports.length;i++)this.supports[i].place(hall,total,i);
   this.hall=hall
  }
  // An intact split-screen pass selects the original mesh, leaving the
  // last folded geometry untouched. The glass matrices are shared and
  // must still be restored on *each* switch back to the wreck.
  if(t>0&&this.foldedTime!==t){
   const {crush,rock,tilt}=this.pose.at(t);
   this.foldFrame(t,crush,tilt);
   this.placeGlass(t,crush,rock,tilt);
   this.foldedTime=t
  }else if(changed){
   this.placeGlass(t,this.pose.crush,this.pose.rock,this.pose.tilt)
  }
  this.frame.geometry=t>0?this.folded:this.original;
  for(const {mesh,source,fallen} of this.glass){
   mesh.instanceMatrix.array.set(t>0?fallen:source);
   mesh.instanceMatrix.needsUpdate=true
  }
 }
 /** Sample the unchanged supports in small idle slices before the strike.
  * A seek can consume a partially sampled bed without starting again. */
 plan(hall:0|1){
  if(this.measured[hall]||this.queued[hall])return;
  this.queued[hall]=true;
  this.schedule()
 }
 private schedule(){
  if(this.cancelWarm||!(this.queued[0]||this.queued[1]))return;
  const run=()=>{
   this.cancelWarm=undefined;
   if(!this.glass.length)this.prepareGlass();
   else if(this.queued[0]||this.queued[1])this.measure(this.queued[0]?0:1,performance.now()+2);
   this.schedule()
  };
  if(typeof requestIdleCallback==='function'&&typeof cancelIdleCallback==='function'){
   const id=requestIdleCallback(run,{timeout:210});
   this.cancelWarm=()=>cancelIdleCallback(id)
  }else{
   const id=setTimeout(run,34);
   this.cancelWarm=()=>clearTimeout(id)
  }
 }
 private measure(hall:0|1,deadline?:number){
  if(this.measured[hall])return;
  const bed=this.beds[hall]??=new GlassBed(this.theatre,hall);
  while(this.next[hall]<this.supports.length){
   this.supports[this.next[hall]++].measure(bed,hall);
   if(deadline!==undefined&&performance.now()>=deadline)return
  }
  this.measured[hall]=true;
  this.queued[hall]=false;
  this.beds[hall]=undefined
 }
 private placeGlass(t:number,crush:number,rock:number,tilt:T.Matrix4){
  this.rotation.setFromRotationMatrix(tilt);
  for(let i=0;i<this.field.length;i++){
   this.field[i].matrix(t,this.m,absolute);
   this.scattering.setMatrixAt(i,this.m)
  }
  this.scattering.instanceMatrix.needsUpdate=true;
  for(const {items,source,fallen} of this.glass){
   for(let j=0;j<items.length;j++){
    const {target,drop,turn,axis,size}=items[j];
    if(drop)drop.matrix(t,this.m,lampOrigin);
    else{
     this.p.fromArray(source,16*j+12).lerp(target,crush).applyMatrix4(tilt);
     this.q.copy(this.rotation).multiply(this.swing.setFromAxisAngle(axis,turn*(crush+rock)));
     this.m.compose(this.p,this.q,size)
    }
    this.m.toArray(fallen,16*j)
   }
  }
 }
 private foldFrame(t:number,crush:number,tilt:T.Matrix4){
  const src=this.start,dst=this.folded.getAttribute('position') as T.BufferAttribute;
  const normal=this.folded.getAttribute('normal') as T.BufferAttribute;
  const a=src.array as Float32Array,p=dst.array as Float32Array,m=tilt.elements,end=this.end;
  // The tilt is affine. Keep the multiply/add order of Vector3.applyMatrix4.
  for(let i=0;i<a.length;i+=3){
   const x=a[i]+(end[i]-a[i])*crush;
   const y=a[i+1]+(end[i+1]-a[i+1])*crush;
   const z=a[i+2]+(end[i+2]-a[i+2])*crush;
   p[i]=m[0]*x+m[4]*y+m[8]*z+m[12];
   p[i+1]=m[1]*x+m[5]*y+m[9]*z+m[13];
   p[i+2]=m[2]*x+m[6]*y+m[10]*z+m[14]
  }
  for(let k=0;k<2;k++){
   const {pivot,center,vertices,axis,q,matrix}=this.sectors[k];
   const b=Math.min(t,.79+k*.14);
   center.copy(pivot).multiplyScalar(1+(.48-.16*b)*b);
   const bottom=floor(center.x,center.z)+.19;
   center.y=Math.max(bottom,pivot.y+(.23+.52*k)*b-.5*gravity*b*b);
   q.setFromAxisAngle(axis,(k?1:-1)*Math.min(b*2.77,1.53));
   matrix.compose(center,q,unit);
   for(const j of vertices){
    this.p.fromBufferAttribute(src,j).sub(pivot).applyMatrix4(matrix);
    dst.setXYZ(j,this.p.x,this.p.y,this.p.z)
   }
  }
  faceNormals(p,normal.array as Float32Array);
  dst.needsUpdate=true;normal.needsUpdate=true
 }
 /** All fittings use the same deformation and detach with the same
  * two sectors as the band. Input and output are local to lamp_body. */
 get strikePhase(){return this.last}
 fixture(a:T.Vector3,out:T.Vector3,sectorPoint=a){
  if(this.last<=0)return out.copy(a);
  const {x,y,z}=sectorPoint,k=y<1.53&&Math.hypot(x,z)>1.77?crack(x,z):-1;
  if(k>=0){
   const side=this.sectors[k];return out.copy(a).sub(side.pivot).applyMatrix4(side.matrix)
  }
  crumple(out.copy(a));
  return out.lerp(a,1-this.pose.crush).applyMatrix4(this.pose.tilt)
 }
 private swing=new T.Quaternion();
 dispose(){
  this.cancelWarm?.();this.cancelWarm=undefined;
  this.beds.length=0;
  this.frame.geometry=this.original;
  this.original.deleteAttribute('lampRest');this.folded.deleteAttribute('lampRest');
  this.folded.dispose()
 }
}
