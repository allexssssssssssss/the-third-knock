import * as T from 'three';
import type {Quality,XYZ} from '../contracts';
import {makeWater} from './spray';
import {streamReach} from './streetHeat';

type Stream={start:readonly number[];target:readonly number[]};
const bend=(s:Stream,i:number)=>.125*9.81*Math.pow(i===2?1.22:1.55,2);
export function arcPoint(s:Stream,i:number,u:number):XYZ{
 const a=s.start,b=s.target;
 return [a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])+4*bend(s,i)*u*(1-u),a[2]+u*(b[2]-a[2])]
}

function describe(s:Stream,i:number){
 const origin=new T.Vector3().fromArray(s.start);
 // B and C in p(u) = start + B u + C u². The vertical acceleration is -g.
 const b=new T.Vector3().fromArray(s.target).sub(origin);
 const c=-4*bend(s,i),seconds=Math.sqrt(-2*c/9.81);
 b.y-=c;
 const bounds=new T.Box3().setFromPoints([origin,new T.Vector3().fromArray(s.target)]);
 const apex=-b.y/(2*c);
 if(apex>0&&apex<1)bounds.expandByPoint(new T.Vector3(...arcPoint(s,i,apex)));
 return {origin,b,c,bounds,seconds};
}

type Arc=ReturnType<typeof describe>;
type Pose={geometry:T.BufferGeometry;matrix:T.Matrix4;start:number;count:number;hits:T.Vector4[];wet:T.Vector4[]};
const clear=(v:T.Vector4)=>v.set(0,0,0,2); // u > 1 means free flight, no impact.

/** Only the G8 street has solid surfaces in these paths. Ignore nearby
 * crew, hose interiors, lights, smoke and screen-aligned fire effects.
 * A detached illustration has no implicit target and cannot throw spray. */
class SurfaceProbe{
 readonly hits:T.Vector4[];
 readonly wet:T.Vector4[];
 private poses=new WeakMap<T.Mesh,Pose[]>();
 private tri=new T.Triangle();
 private normal=new T.Vector3();
 private point=new T.Vector3();
 private corner=new T.Vector3();
 private box=new T.Box3();
 private face=new T.Box3();
 private matrix=new T.Matrix4();
 private inverse=new T.Matrix4();
 constructor(private arcs:Arc[]){
  this.hits=arcs.map(()=>clear(new T.Vector4()));
  this.wet=arcs.map(()=>new T.Vector4(0,0,0,0));
 }
 sample(water:T.Group){
  this.hits.forEach(clear);
  this.wet.forEach(v=>v.set(0,0,0,0));
  if(!water.visible)return;
  const street=water.parent?.children.find(m=>m.name==='rue_le_peletier');
  if(!street?.visible)return;
  water.updateWorldMatrix(true,false);
  this.inverse.copy(water.matrixWorld).invert();
  // createStreet.apply already updated this hierarchy, including packed
  // instances. Compare their actual matrices, not the frame/update count.
  street.traverseVisible(o=>{
   if(!(o instanceof T.Mesh)||o.parent===water||o.material.visible===false)return;
   const many=o instanceof T.InstancedMesh;
   let slots=this.poses.get(o);
   if(!slots){slots=[];this.poses.set(o,slots)}
   const {start,count}=o.geometry.drawRange;
   for(let k=0;k<(many?o.count:1);k++){
    if(many){
     o.getMatrixAt(k,this.matrix);
     this.matrix.premultiply(o.matrixWorld);
    }else this.matrix.copy(o.matrixWorld);
    this.matrix.premultiply(this.inverse);
    let slot=slots[k];
    if(!slot||slot.geometry!==o.geometry||slot.start!==start||slot.count!==count||!slot.matrix.equals(this.matrix)){
     slot=slots[k]={geometry:o.geometry,matrix:this.matrix.clone(),start,count,
      hits:this.arcs.map(()=>clear(new T.Vector4())),wet:this.arcs.map(()=>new T.Vector4(0,0,0,0))};
     this.scan(slot);
    }
    for(let j=0;j<this.hits.length;j++)if(slot.hits[j].w<this.hits[j].w){
     this.hits[j].copy(slot.hits[j]);this.wet[j].copy(slot.wet[j]);
    }
   }
  });
 }
 // A wet trail may only cover the hit stone. For G8's vertical box
 // faces verify that the neighbour covers the other half of the same
 // rectangle. Separate triangles and bevels can only shed droplets.
 private wetWindow(extent:T.Vector4,k:number,start:number,end:number,
  vertex:(v:T.Vector3,k:number)=>T.Vector3){
  extent.set(0,0,0,0);
  const {normal:n,face,point:p,corner}=this;
  if(Math.max(Math.abs(n.x),Math.abs(n.z))<.999999)return;
  const x=Math.abs(n.z)>.999999?'x':'z';
  const {min,max}=face;
  const corners=(index:number)=>{
   let mask=0;
   for(let j=0;j<3;j++){
    const v=vertex(corner,index+j);
    if(!face.containsPoint(v)||(v[x]!==min[x]&&v[x]!==max[x])||(v.y!==min.y&&v.y!==max.y))return 0;
    mask|=1<<(Number(v.y===max.y)*2+Number(v[x]===max[x]));
   }
   return mask;
  };
  const current=corners(k);
  for(const next of [k-3,k+3]){
   if(next<start||next+2>=end)continue;
   const other=corners(next),shared=current&other;
   // Four corners, and either of the two diagonals in common.
   if((current|other)!==15||(shared!==0b0110&&shared!==0b1001))continue;
   extent.set(Math.max(-.84,min[x]-p[x]),Math.max(-1.77,min.y-p.y),
    Math.min(.84,max[x]-p[x]),Math.min(.84,max.y-p.y));
   return;
  }
 }
 private scan({geometry:g,matrix,start,count,hits,wet}:Pose){
  if(!g.boundingBox)g.computeBoundingBox();
  this.box.copy(g.boundingBox!).applyMatrix4(matrix);
  const pos=g.attributes.position,index=g.index;
  const end=Math.min(start+count,index?index.count:pos.count);
  const vertex=(v:T.Vector3,k:number)=>v.fromBufferAttribute(pos,index?index.getX(k):k).applyMatrix4(matrix);
  const {tri,normal:n,point:p}=this;
  for(let j=0;j<this.arcs.length;j++){
   const {origin,b,c,bounds}=this.arcs[j],first=hits[j];
   if(!this.box.intersectsBox(bounds))continue;
   for(let k=start;k+2<end;k+=3){
    vertex(tri.a,k);vertex(tri.b,k+1);vertex(tri.c,k+2);
    this.face.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c);
    if(!this.face.intersectsBox(bounds))continue;
    tri.getNormal(n);
    // Intersect the continuous arc with the plane, then test both roots
    // against the triangle. A chord approximation misses narrow mouldings.
    const a=c*n.y,d=n.dot(b),e=n.dot(origin)-n.dot(tri.a),disc=d*d-4*a*e;
    if(disc<0)continue;
    const linear=Math.abs(a)<1e-10;
    if(linear&&Math.abs(d)<1e-10)continue;
    for(let sign=-1;sign<=(linear?-1:1);sign+=2){
     const u=linear?-e/d:(-d+sign*Math.sqrt(disc))/(2*a);
     if(u<=0||u>1||u>=first.w)continue;
     p.copy(origin).addScaledVector(b,u);p.y+=c*u*u;
     if(!tri.containsPoint(p))continue;
     const facing=d+2*a*u>0?-1:1;
     first.set(facing*n.x,facing*n.y,facing*n.z,u);
     this.wetWindow(wet[j],k,start,end,vertex);
    }
   }
  }
 }
}

/** G8 trajectories and absolute city pressure only. No tank, fire, clock
 * or simulation state is advanced by drawing either half of the split. */
export class Streams{
 readonly root=new T.Group();
 private probe:SurfaceProbe;
 private water:ReturnType<typeof makeWater>;
 private done=false;
 constructor(routes:readonly Stream[],quality:Quality){
  const arcs=routes.map(describe);
  this.probe=new SurfaceProbe(arcs);
  this.water=makeWater(arcs.map(({origin,b,seconds},i)=>({
   mouth:new T.Vector4(origin.x,origin.y,origin.z,i===2?.026:.031),
   motion:new T.Vector4(b.x/seconds,b.y/seconds,b.z/seconds,seconds)
  })),this.probe.hits,this.probe.wet,quality);
  this.root.add(this.water.liquid,this.water.drops,this.water.runoff);
  this.root.traverse(o=>{o.name='water_'+o.type;o.userData={evidence:'invented',basis:'Illustrative streams, after the street engraving of 1873'}});
  this.root.visible=false;
 }
 // Same impact vectors as the water shader. Never solve a second trajectory
 // for the small plume, or let it diverge while scrubbing the comparison.
 get impacts():readonly T.Vector4[]{return this.probe.hits}
 get reach():number{return this.water.uniforms.reach.value}
 apply(power:number,t:number){
  if(this.done)return;
  this.root.visible=power>.01;
  this.probe.sample(this.root);
  this.water.uniforms.phase.value=t;
  this.water.uniforms.live.value=power;
  // Coherent reach in seconds of free flight. Approximate the valve
  // opening until half-service, then invert the eased pressure ramp
  // (.41 s at half service, 1.60 s at full). No remembered start time.
  this.water.uniforms.reach.value=streamReach(power);
 }
 dispose(){
  if(this.done)return;
  this.done=true;
  for(const part of [this.water.liquid,this.water.drops,this.water.runoff]){
   part.geometry.dispose();part.material.dispose();
  }
  this.root.visible=false;this.root.removeFromParent();this.root.clear();
 }
}
