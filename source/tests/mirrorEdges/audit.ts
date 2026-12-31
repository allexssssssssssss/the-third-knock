import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Mesh,Vector3 as V,Triangle,Box3,Raycaster, type BufferGeometry} from 'three';
import {NIGHT,LAST_TICK,FPS,type Quality} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {galleryAt} from '../../src/sim/galleries';
import {traces,positionTrace,readTrace} from '../../src/annexTrace';
import {traceMoment} from '../../src/traceMoment';
import {Walk} from '../../src/app/walk';
import {createAnnex} from '../../src/annex';
import {clean} from '../../src/annex/kit';
import {createMirrorEdges} from '../../src/mirrorEdges';

const count=(g:BufferGeometry)=>g.index!.count/3;
function digest(gs:BufferGeometry[]){
 const hash=createHash('sha256');
 for(const g of gs)for(const a of [...Object.values(g.attributes),g.index!])
  hash.update(new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength));
 return hash.digest('hex')
}
function inspect(gs:BufferGeometry[],original:BufferGeometry[]){
 const heights:number[]=[],gap:number[]=[];
 const faces:{p:V[],n:V,box:Box3}[]=[];
 let minArea=Infinity;
 for(const [j,g] of gs.entries()){
  const pos=g.attributes.position,old=original[j];
  assert.deepEqual(Object.keys(g.attributes).sort(),Object.keys(old.attributes).sort());
  for(const [name,a] of Object.entries(g.attributes)){
   const b=old.attributes[name];
   assert.equal(a.array.constructor,b.array.constructor);
   assert.equal(a.itemSize,b.itemSize);assert.equal(a.normalized,b.normalized);
   assert.equal(a.count,pos.count);assert.ok(a.array.every(Number.isFinite))
  }
  const idx=g.index!;
  assert.equal(idx.array.constructor,old.index!.array.constructor);
  assert.equal(idx.count%3,0);
  for(let i=0;i<idx.count;i+=3){
   const p=[0,1,2].map(k=>{
    const id=idx.getX(i+k);assert.ok(id>=0&&id<pos.count);
    const v=new V().fromBufferAttribute(pos,id);
    if(j===3){
     heights.push(v.y-.022*v.z);assert.ok(v.z> -3.39&&v.z< -2&&Math.abs(v.x)<3.81)
    }else{
     assert.ok(Math.abs(v.x)<3.81&&v.y<3.63&&v.y>-.0836&&v.z> -3.8&&v.z< -3.75,JSON.stringify(v));
     gap.push(v.z+3.8)
    }
    return v
   });
   const box=new Box3().setFromPoints(p);
   if(j!==3)for(const x of [-1.905,0,1.905])
    assert.ok(box.max.x<x-.0055||box.min.x>x+.0055,JSON.stringify(p));
   const t=new Triangle(p[0],p[1],p[2]);
   minArea=Math.min(minArea,t.getArea());
   faces.push({p,n:t.getNormal(new V()),box})
  }
 }
 assert.ok(minArea>1e-10);
 assert.ok(Math.min(...heights)>.00099&&Math.max(...heights)<.00601);
 // Separating axes on common planes. Shared vertices and edges are legal.
 let pairs=0;
 for(const [i,a] of faces.entries())for(let j=0;j<i;j++){
  const b=faces[j];
  if(!a.box.intersectsBox(b.box)||Math.abs(a.n.dot(b.n))<1-1e-10||
   b.p.some(v=>Math.abs(a.n.dot(v)-a.n.dot(a.p[0]))>1e-7))continue;
  pairs++;
  const separate=(p:V[])=>p.some((v,k)=>{
   const axis=p[(k+1)%3].clone().sub(v).cross(a.n).normalize();
   const x=a.p.map(u=>u.dot(axis)),y=b.p.map(u=>u.dot(axis));
   return Math.min(Math.max(...x),Math.max(...y))-Math.max(Math.min(...x),Math.min(...y))<=1e-7
  });
  assert.ok(separate(a.p)||separate(b.p),JSON.stringify([i,j,a.p,b.p]))
 }
 return {minArea,parquetClearanceM:[Math.min(...heights),Math.max(...heights)],glassClearanceM:Math.min(...gap),coplanarCandidates:pairs,overlaps:0}
}
const trace=traces.find(t=>t.id==='dance-mirror')!;
export function audit(q:Quality){
 const room=createAnnex('dance',q),root=room.root;
 const mesh=(name:string)=>root.getObjectByName(name) as Mesh;
 const nodes=['lost_silver_0','lost_silver_1','lost_silver_2','mirror_shards'].map(mesh);
 const old=nodes.map(m=>m.geometry),origHash=digest(old);
 const visible=()=>{const out:Mesh[]=[];root.traverseVisible(o=>{if(o instanceof Mesh)out.push(o)});return out};
 const stamp=()=>visible().map(m=>[m.id,m.geometry.id,m.matrixWorld.toArray()]);
 const before=stamp(),pre=digest(visible().map(m=>m.geometry));
 const snapshot=()=>{
  const result:unknown[]=[];
  root.traverse(o=>result.push([o.id,o.parent?.id,o.name,o.userData.evidence,o.renderOrder,o.matrix.toArray(),
   o instanceof Mesh?[o.material.id,o.material.map?.id,o.material.onBeforeCompile,nodes.includes(o)?null:o.geometry.id]:null]));
  return JSON.stringify(result,(k,v)=>typeof v==='function'?String(v):v)
 };
 const tree=snapshot();
 const handle=createMirrorEdges(root,q);
 assert.equal(handle===createMirrorEdges(root,q),true);
 assert.equal(snapshot(),tree);
 assert.deepEqual(stamp(),before);
 const gs=nodes.map(m=>m.geometry);
 const geometry=inspect(gs,old),hash=digest(gs);
 const total=(a:BufferGeometry[])=>a.reduce((s,g)=>s+count(g),0);
 assert.ok(total(gs)-total(old)<=(q==='high'?4000:1800));
 const entry=new V(...new Walk('dance',true).shot.pos);
 const eyes=[entry,...[.2,-1.7,-2.97].map(z=>new V(2.37,1.61+.022*z,z))];
 const ray=new Raycaster();
 let markerRays=0,maxError=0,rimRays=0;
 const levels=[.29,.54,.79,.36];
 function check(collapse:number){
  assert.deepEqual(nodes.map(m=>m.visible),levels.map(l=>collapse>=l));
  const all=visible();
  const target=new V(2.61,2.51,collapse>=.29?-3.778:-3.8);
  for(const eye of eyes){
   ray.set(eye,target.clone().sub(eye).normalize());
   const hit=ray.intersectObjects(all,false)[0];
   assert.equal(hit?.object.name,collapse>=.29?'lost_silver_0':'silver',JSON.stringify({eye,collapse,got:hit?.object.name}));
   assert.ok(hit.face!.normal.z>.999999);
   maxError=Math.max(maxError,hit.point.distanceTo(target));
   assert.ok(maxError<3e-7,String(maxError));markerRays++
  }
 }
 const sequence=[0,1,0,1,...[.29,.36,.54,.79].flatMap(x=>[x-1e-8,x]),1];
 for(const collapse of sequence){
  room.apply({...clean,collapse});check(collapse);
  if(!collapse)assert.deepEqual(stamp(),before)
 }
 for(const x of [-3.9,-1.905,0,1.905,3.9])for(const y of [.12,.8,1.35,1.93,2.51,3.15,3.5]){
  const target=new V(x,y,Math.abs(x)>3.81?-3.6665:-3.785);
  for(const eye of [entry,new V(x,1.6,-2.35)]){
   ray.set(eye,target.clone().sub(eye).normalize());
   const hit=ray.intersectObjects([mesh('mirror_aperture'),mesh('silver'),...nodes,mesh('virtual_room')],true)[0];
   assert.equal(hit.object.name,'mirror_aperture',JSON.stringify({eye,x,y,hit:hit.object.name}));rimRays++
  }
 }
 const runs=[simulate(NIGHT),simulate({...NIGHT,work:'hire',fabric:'treated'})].map((run,i)=>{
  const cost=run.estimate.cost;
  assert.equal(cost,i?62:10);
  const moment=traceMoment(trace.id,run,'en')!;
  const thresholds=levels.map(()=>-1);
  for(let t=0;t<=LAST_TICK;t++){
   const c=galleryAt(run,'dance',t).collapse;
   levels.forEach((v,j)=>{if(c>=v&&thresholds[j]<0)thresholds[j]=t});
   const p=positionTrace(trace,run,t);
   assert.ok(p.x===2.61&&p.y===2.51&&Math.abs(p.z-(c>=.29?-3.778:-3.8))<1e-9)
  }
  assert.equal(thresholds[0],i?-1:moment.tick);
  assert.ok(thresholds.every(n=>i?n===-1:n>0));
  const ticks=[0,moment.start,moment.tick-1,moment.tick,moment.end,...thresholds.filter(t=>t>0).flatMap(t=>[t-1,t]),LAST_TICK,0,LAST_TICK];
  for(const t of ticks){
   const state=galleryAt(run,'dance',t);
   room.apply({...clean,...state,time:t/FPS});check(state.collapse)
  }
  const en=readTrace(trace.id,run,'en'),ru=readTrace(trace.id,run,'ru');
  assert.match(en,i?/kept/:/lost its silvering/);assert.ok(ru.length>10);
  return {cost,thresholds,moment,ticks,en,ru}
 });
 room.apply(clean);assert.deepEqual(stamp(),before);assert.equal(snapshot(),tree);
 assert.equal(digest(visible().map(m=>m.geometry)),pre);
 let freed=0,originalFreed=0;
 gs.forEach(g=>g.addEventListener('dispose',()=>freed++));
 old.forEach(g=>g.addEventListener('dispose',()=>originalFreed++));
 const matches=(a:BufferGeometry[])=>nodes.every((m,j)=>m.geometry===a[j]);
 handle.apply(false);assert.ok(matches(old));handle.apply(true);assert.ok(matches(gs));
 assert.equal(digest(gs),hash);
 handle.dispose();handle.dispose();handle.apply(true);
 assert.ok(matches(old));assert.equal(freed,4);assert.equal(originalFreed,0);
 const again=createMirrorEdges(root,q);
 assert.equal(digest(nodes.map(m=>m.geometry)),hash);
 again.dispose();assert.ok(matches(old));assert.equal(digest(old),origHash);
 room.dispose();assert.equal(originalFreed,4);
 return {quality:q,names:nodes.map(n=>n.name),original:old.map(count),replacement:gs.map(count),delta:total(gs)-total(old),
  geometry,hash,pre,unchangedBeforeFire:true,freed,eyes,markerRays,maxError,rimRays,sequence,levels,runs}
}
