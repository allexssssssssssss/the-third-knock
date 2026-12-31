import * as T from 'three';
import type {Quality,View} from '../contracts';
import {identify} from '../finish/assembly';
import type {ReleaseTimes} from './fracture';
import {planBays,type Bay} from './tierFallMotion';
import {TierWood} from './tierFallWood';

const pt=new T.Vector3(),mat=new T.Matrix4();
function nearest(bays:Bay[],x:number,z:number,top:boolean){
 let best=Infinity,found=bays[0];
 for(const bay of bays){
  if(bay.top!==top)continue;
  const d=(bay.front.x-x)**2+(bay.front.z-z)**2;
  if(d<best){best=d;found=bay}
 }
 return found
}

type Patch={start:number;end:number;pose:T.Matrix4};
/** The theatre batches its upper surfaces by material. Keep the authored
 * scallops, UVs, cornices and full-height loge partitions. Only our private
 * copies of positions and normals move, always from the untouched original. */
class Surface{
 readonly mesh:T.Mesh;
 readonly visible:boolean;
 private patches:Patch[]=[];
 private position:T.BufferAttribute;
 private normal:T.BufferAttribute;
 constructor(readonly source:T.Mesh,bays:Bay[]){
  this.visible=source.visible;
  const g=source.geometry.clone();
  this.mesh=new T.Mesh(g,source.material);this.mesh.name='tier_'+source.name;
  this.mesh.frustumCulled=false;
  this.position=(g.getAttribute('position') as T.BufferAttribute).setUsage(T.DynamicDrawUsage);
  this.normal=(g.getAttribute('normal') as T.BufferAttribute).setUsage(T.DynamicDrawUsage);
  const p=this.position;
  for(let i=0;i<p.count;){
   // Both ribbons and decks have six vertices per chord. The only taller
   // pieces in these three meshes are the solid 36-vertex partitions.
   let count=6,x=0,z=0,lo=Infinity,hi=-Infinity;
   for(let j=0;j<count;j++){
    const y=p.getY(i+j);lo=Math.min(lo,y);hi=Math.max(hi,y);
    x+=p.getX(i+j);z+=p.getZ(i+j);
    if(hi-lo>1.5)count=36
   }
   const bay=nearest(bays,x/count,z/count,lo>=12.26);
   let pose=bay.rail.pose;
   if(count===36)pose=bay.divider;
   else if(lo>15.5)pose=bay.soffit;
   else if(hi===lo&&(Math.abs(lo-9.32)<.01||Math.abs(lo-12.28)<.01||Math.abs(lo-12.42)<.01))pose=bay.deck;
   if(pose===bay.rail.pose){
    bay.rail.measure(p,i,i+count);
    if(source.name==='hall_upper_ivory'){
     const dx=(x/count-p.getX(i))*2,dz=(z/count-p.getZ(i))*2;
     let yaw=Math.atan2(-dz,dx);
     if(dx*bay.normal.z-dz*bay.normal.x<0)yaw+=Math.PI;
     bay.rim.push({mid:new T.Vector3(x/count,lo,z/count),yaw,length:Math.hypot(dx,dz)})
    }
   }
   const prev=this.patches.at(-1);
   if(prev?.pose===pose)prev.end=i+count;
   else this.patches.push({start:i,end:i+count,pose});
   i+=count
  }
 }
 apply(){
  const p=this.source.geometry.getAttribute('position'),n=this.source.geometry.getAttribute('normal');
  for(const {start,end,pose} of this.patches){
   for(let i=start;i<end;i++){
    pt.fromBufferAttribute(p,i).applyMatrix4(pose);
    this.position.setXYZ(i,pt.x,pt.y,pt.z);
    pt.fromBufferAttribute(n,i).transformDirection(pose);
    this.normal.setXYZ(i,pt.x,pt.y,pt.z)
   }
  }
  this.position.needsUpdate=this.normal.needsUpdate=true
 }
}

/** Instances in auditorium.ts are in floor order. CutPassages has already
 * removed the ones across the doors. Keep its exact lower prefix on the
 * original parent throughout, without rewriting a single instance matrix. */
class Fittings{
 readonly mesh:T.InstancedMesh;
 private items:{base:T.Matrix4;pose:T.Matrix4}[]=[];
 private count:number;
 constructor(readonly source:T.InstancedMesh,bays:Bay[]){
  this.count=source.count;
  for(let i=0;i<this.count;i++){
   source.getMatrixAt(i,mat);
   const {x,y,z}=pt.setFromMatrixPosition(mat);
   if(y<9.3)continue;
   const swag=source.name==='hall_box_swags';
   const bay=nearest(bays,x,z,swag||y>12.3);
   const member=source.name==='hall_bay_ornaments'?bay.rail:bay.column;
   const pose=swag?bay.deck:member.pose;
   if(!swag)member.measure(source.geometry.getAttribute('position'),0,undefined,mat);
   this.items.push({base:mat.clone(),pose})
  }
  // Keep the cloth's original bay even when the upper tier falls through
  // a different row of the heat field. The moving copies start at index 0.
  const textile=source.name==='hall_box_swags';
  const geo=textile?source.geometry.clone():source.geometry;
  if(textile){
   const anchors=new Float32Array(this.count*3);
   for(let i=0;i<this.count;i++){
    source.getMatrixAt(i,mat);
    const e=mat.elements;
    anchors[i*3]=e[14]; // centre Z
    anchors[i*3+1]=e[2]; // local X projected along the row
    anchors[i*3+2]=(e[12]<0?-1:1)*e[13] // signed mounting height
   }
   source.geometry.setAttribute('clothBay',new T.InstancedBufferAttribute(anchors,3));
   const upper=anchors.slice(3*(this.count-this.items.length));
   geo.setAttribute('clothBay',new T.InstancedBufferAttribute(upper,3))
  }
  this.mesh=new T.InstancedMesh(geo,source.material,this.items.length);
  this.mesh.name='tier_'+source.name;
  this.mesh.frustumCulled=false;this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 }
 select(active:boolean){this.source.count=this.count-(active?this.items.length:0)}
 apply(){
  for(let i=0;i<this.items.length;i++){
   const {pose,base}=this.items[i];
   this.mesh.setMatrixAt(i,mat.multiplyMatrices(pose,base))
  }
  this.mesh.instanceMatrix.needsUpdate=true
 }
}

/** The construction-phase frame also reappears during collapse. Its upper
 * courses must not stand upright through the falling boxes. Filter a copy
 * of the current index so the cut passage geometry underneath is preserved. */
function lowerFrame(source:T.Mesh){
 const g=source.geometry.clone(),p=g.getAttribute('position'),index=g.index?.array;
 const out:number[]=[];
 for(let i=0;i<(index?.length??p.count);i+=3){
  const a=index?.[i]??i,b=index?.[i+1]??i+1,c=index?.[i+2]??i+2;
  if(Math.min(p.getY(a),p.getY(b),p.getY(c))<9.24||
    (p.getY(a)>11.5&&p.getY(a)<11.7&&p.getX(a)>9.1&&p.getZ(a)<7))out.push(a,b,c)
 }
 g.setIndex(out);
 const mesh=new T.Mesh(g,source.material);mesh.name='tier_frame_below';return mesh
}

export class TierFall {
 readonly root=new T.Group();
 private bays:Bay[];
 private surfaces:Surface[]=[];
 private fittings:Fittings[]=[];
 private frame:T.Mesh;
 private frameVisible:boolean;
 private lower:T.Mesh;
 private wood:TierWood;
 private last=-1;
 constructor(theatre:T.Group,quality:Quality){
  this.root.name='loge_failure';this.root.visible=false;
  const bays=this.bays=planBays(quality);
  for(const name of ['hall_upper_ivory','hall_upper_velvet','hall_upper_gilt']){
   const source=theatre.getObjectByName(name);
   if(source instanceof T.Mesh)this.surfaces.push(new Surface(source,bays))
  }
  for(const name of ['hall_bay_ornaments','hall_columns','hall_sconce_brackets','hall_sconce_globes','hall_box_swags']){
   this.fittings.push(new Fittings(theatre.getObjectByName(name) as T.InstancedMesh,bays))
  }
  this.frame=theatre.getObjectByName('hall_timber_ribs') as T.Mesh;
  this.frameVisible=this.frame.visible;
  this.lower=lowerFrame(this.frame);
  this.wood=new TierWood(bays,quality);
  for(const b of bays){b.rail.fit();b.column.fit()}
  for(const part of [...this.surfaces,...this.fittings])this.root.add(part.mesh);
  this.root.add(this.lower,this.wood.mesh);
  identify(this.root,'Staged response to hall loss. Loge bearings, failure sequence, fragments and landings are conjectural.');
  this.lower.userData={evidence:'estimate',basis:'Debret-Donnet-1821. Lower timber courses of the reconstructed auditorium.'}
 }
 private select(active:boolean){
  this.root.visible=active;
  for(const part of this.surfaces)part.source.visible=!active&&part.visible;
  this.frame.visible=!active&&this.frameVisible;
  for(const part of this.fittings)part.select(active)
 }
 apply(v:View,times:ReleaseTimes){
  const t=times.hall;
  const active=t>0&&(v.era==='ruin'||v.era==='night'&&v.time>=8&&v.build>=.55);
  this.select(active);
  if(!active)return;
  this.lower.visible=this.frameVisible&&!!this.frame.parent?.visible;
  const phase=Math.min(8,t);
  if(this.last===phase)return;
  this.last=phase;
  for(const bay of this.bays)bay.apply(phase);
  for(const surface of this.surfaces)surface.apply();
  for(const item of this.fittings)item.apply();
  this.wood.apply(phase)
 }
 dispose(){
  this.select(false);this.root.removeFromParent();
  for(const part of this.surfaces)part.mesh.geometry.dispose();
  for(const part of this.fittings){
   if(part.mesh.geometry!==part.source.geometry){
    part.mesh.geometry.dispose();
    part.source.geometry.deleteAttribute('clothBay')
   }
   part.mesh.dispose()
  }
  this.lower.geometry.dispose();this.wood.dispose()
 }
}
